/**
 * Bloom's vivid reactions (mascot/bloomVivid.ts): the timing table held to the
 * numbers measured off the reference reel, and the mapping from real events to
 * reactions. Pure node tests; nothing here needs a browser.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHANNEL_REST,
  FRAME_MS,
  POKE,
  POKE_START,
  SPIN_STREAK,
  STATUS_LOOK,
  VIVID,
  VIVID_ARM,
  VIVID_BADGE_JOLT,
  VIVID_BLINK,
  VIVID_CHANNELS,
  VIVID_COLOUR,
  VIVID_EYES,
  VIVID_EXPLORE,
  VIVID_FACE,
  VIVID_GAZE,
  VIVID_HOLD,
  VIVID_HOLD_BEAT,
  VIVID_IDLE,
  VIVID_LIFE,
  VIVID_REACTIONS,
  VIVID_RETRIGGER_MS,
  VIVID_SMALL,
  asideCandidates,
  blendVivid,
  badgePxFor,
  directionOf,
  octantOf,
  GAZE_OCTANTS,
  eyeGeometry,
  reactionLidAt,
  faceIsTurned,
  turnFaceAt,
  TURN_FACE_GONE_DEG,
  faceSquare,
  gazeSpring,
  middleHold,
  slowBlinkMs,
  TURN_FACE_ALONE_DEG,
  blinkSheetTimes,
  blinkPhaseAt,
  bodyPxFor,
  channelAt,
  colourAt,
  gazeBody,
  gazeFollowAt,
  gazeToward,
  gazeUnitsAt,
  dayKey,
  helloScreenKey,
  holdBeatAt,
  leanInAt,
  needsHello,
  pickExplore,
  eyesAt,
  spiralPath,
  faceLookAt,
  VIVID_FACE_FADE_MS,
  VIVID_FACE_LOOK,
  FEET_TO_MIDDLE_BW,
  isFirstOpenToday,
  lidAt,
  pokeStep,
  reactionAtSize,
  sampleVivid,
  sampleVividStill,
  lifeAt,
  sheetTimes,
  statusForMood,
  swapTimes,
  vividForBehaviour,
  vividForEvent,
  vividForOutcome,
  type GazeDirection,
  type GazeOctant,
  type VividLid,
  type VividReaction,
} from "../mascot/bloomVivid";
import { deferBlink, blinkNow, cueExplore, lookHoldMs, planLook, rememberSpot, spotAllowed, startBlink, startExplore, stepBlink, stepExplore, type LookSpot, type LookTarget } from "../mascot/bloomExplorer";
import { reactionFor } from "../mascot/berryReaction";

/** n reel frames in ms, the way the table counts them. */
const f = (n: number) => Math.round(n * FRAME_MS);

/** Every frame of a reaction, 60 a second, the rate the live loop samples at. */
function frames(name: VividReaction) {
  const out = [];
  for (let t = 0; t <= VIVID[name].durationMs; t += 1000 / 60) out.push({ t, ...sampleVivid(name, t) });
  return out;
}

describe("the table is well formed", () => {
  it("lists every reaction the brief asks for", () => {
    expect([...VIVID_REACTIONS].sort()).toEqual(
      ["arrive", "dizzy", "flinch", "hello", "hint", "hop", "leave", "nod", "poke", "poke2", "rest", "spin", "think", "triumph", "twist", "wave"].sort(),
    );
  });

  it("starts every channel at time 0 with keys in ascending order, inside the duration", () => {
    for (const name of VIVID_REACTIONS) {
      const spec = VIVID[name];
      for (const channel of VIVID_CHANNELS) {
        const keys = spec.tracks[channel];
        if (keys === undefined) continue;
        expect(keys[0]?.[0], `${name}.${channel} first key`).toBe(0);
        for (let i = 1; i < keys.length; i++) {
          expect(keys[i]![0], `${name}.${channel} key ${i}`).toBeGreaterThanOrEqual(keys[i - 1]![0]);
        }
        expect(keys[keys.length - 1]![0], `${name}.${channel} last key`).toBeLessThanOrEqual(spec.durationMs);
      }
      expect(spec.bodyDoneMs).toBeLessThanOrEqual(spec.durationMs);
    }
  });

  it("ends every one-shot at rest with the eyes and the colour handed back, so nothing snaps afterwards", () => {
    for (const name of VIVID_REACTIONS) {
      const spec = VIVID[name];
      if (spec.holdEnd) continue;
      const end = sampleVivid(name, spec.durationMs);
      for (const channel of VIVID_CHANNELS) {
        if (channel === "handDeg") continue; // the leaf's angle is invisible once the leaf is away
        expect(end[channel], `${name}.${channel} at the end`).toBeCloseTo(CHANNEL_REST[channel], 5);
      }
      expect(end.eyes, `${name} eyes at the end`).toBeNull();
      expect(end.status, `${name} status at the end`).toBe("none");
      // And the body is already at rest when bodyDoneMs says it is.
      const settled = sampleVivid(name, spec.bodyDoneMs);
      for (const channel of ["sx", "sy", "x", "y", "lean", "spin"] as const) {
        expect(settled[channel], `${name}.${channel} at bodyDoneMs`).toBeCloseTo(CHANNEL_REST[channel], 5);
      }
    }
  });

  it("only names eye shapes and statuses that exist", () => {
    for (const name of VIVID_REACTIONS) {
      for (const [, eyes] of VIVID[name].eyes) if (eyes !== null) expect(VIVID_EYES).toContain(eyes);
      for (const [, status] of VIVID[name].status) expect(Object.keys(STATUS_LOOK)).toContain(status);
    }
  });

  it("is short: nothing but the dizzy spell and the wave runs past two seconds", () => {
    for (const name of VIVID_REACTIONS) {
      if (name === "dizzy" || name === "wave") continue;
      expect(VIVID[name].durationMs, name).toBeLessThanOrEqual(2000);
      // Leaving is the one long exit: its flight to the top bar takes 560 ms on its own (round 7).
      expect(VIVID[name].bodyDoneMs, name).toBeLessThanOrEqual(name === "leave" ? 1400 : 1200);
    }
    // Round 11: the recovery smile is held 450 ms (it was a 250 ms stopover), so dizzy runs a little over three seconds.
    expect(VIVID.dizzy.durationMs).toBeLessThanOrEqual(3200);
  });

  it("never rings twice: after its last squash no reaction but the dizzy sway crosses rest more than once", () => {
    for (const name of VIVID_REACTIONS) {
      if (name === "dizzy" || name === "wave") continue;
      // Up to when the body is done: after that the held breath (an inhale only) is life, not ringing.
      const run = frames(name).filter((s) => s.t <= VIVID[name].bodyDoneMs).map((s) => s.sy);
      // Count how many times the height crosses 1 on the way out of the reaction's final extreme.
      let last = 0;
      for (let i = 0; i < run.length; i++) if (Math.abs(run[i]! - 1) > 0.05) last = i;
      let crossings = 0;
      for (let i = last + 1; i < run.length; i++) {
        if ((run[i - 1]! - 1) * (run[i]! - 1) < 0) crossings += 1;
      }
      expect(crossings, name).toBeLessThanOrEqual(1);
    }
  });
});

describe("the numbers are the reference's", () => {
  it("pop in: grows in three frames, overshoots 7 to 11 percent, settles within four frames of the peak", () => {
    const run = frames("arrive");
    const peak = run.reduce((a, b) => (b.sx > a.sx ? b : a));
    expect(peak.sx).toBeGreaterThanOrEqual(1.07);
    expect(peak.sx).toBeLessThanOrEqual(1.115);
    expect(peak.t).toBeLessThanOrEqual(f(8));
    expect(sampleVivid("arrive", 0).sx).toBeLessThan(0.2);
    expect(sampleVivid("arrive", f(3)).sx).toBeGreaterThan(0.9);
    expect(sampleVivid("arrive", peak.t + f(6)).sx).toBeCloseTo(1, 2);
    // The greeting smile lands on the overshoot (about 300 ms), not after the body is home, and holds nine frames (round 7: 300 ms, past the reel's 270).
    expect(sampleVivid("arrive", f(9) - 1).eyes).toBe("open");
    expect(sampleVivid("arrive", f(9)).eyes).toBe("arch");
    expect(f(9)).toBeLessThan(VIVID.arrive.bodyDoneMs);
    expect(VIVID.arrive.durationMs - f(9)).toBe(f(9));
  });

  it("blink (round 7): one squashed frame, one shut, open on the third, 67 ms like the reel's; about 15 a minute", () => {
    // 70 to 100 ms from the first squashed frame to the first open one: 2 to 3 frames.
    expect(VIVID_BLINK.closeMs).toBeGreaterThanOrEqual(60);
    expect(VIVID_BLINK.closeMs).toBeLessThanOrEqual(67);
    // Drawn at 60 frames a second it is shut for four frames and open on the fifth: 67 ms on screen.
    expect(blinkPhaseAt(50)).toBe("shut");
    expect(blinkPhaseAt(4000 / 60)).toBe("open");
    expect(blinkPhaseAt(0)).toBe("half");
    expect(blinkPhaseAt(f(1))).toBe("shut");
    expect(blinkPhaseAt(f(2))).toBe("open");
    expect(VIVID_BLINK.closeMs).toBe(64);
    expect(lidAt(-1)).toBe(1);
    expect(lidAt(f(1))).toBe(VIVID_BLINK.shutScale);
    expect(lidAt(f(3))).toBe(1);
    // An average gap of 4 s is 15 a minute, inside the 12 to 18 asked for.
    const mean = (VIVID_BLINK.minGapMs + VIVID_BLINK.maxGapMs) / 2;
    expect(60000 / mean).toBeGreaterThanOrEqual(12);
    expect(60000 / mean).toBeLessThanOrEqual(18);
    expect(blinkSheetTimes()).toHaveLength(10);
  });

  it("idle: the half-pixel breath and lean are cut; life between reactions is the gaze", () => {
    expect(VIVID_IDLE.swayScale).toBe(0);
    expect(VIVID_IDLE.breatheScale).toBe(0);
  });

  it("duck before the wave: 6 percent wide, 9 percent short, the face blank at the bottom, the arm out before the eyes are back", () => {
    const low = sampleVivid("wave", f(5));
    expect(low.sx).toBeCloseTo(1.06, 2);
    expect(low.sy).toBeCloseTo(0.91, 2);
    expect(low.y).toBeLessThan(-0.1);
    // Eyes off the face (more than half a body down) from frame 3 to frame 6, the bottom of the duck.
    // Round 9: they come back up with the body from frame 7 (round 8 kept them down a frame longer and then jumped them, critic).
    for (const frame of [3, 4, 5, 6]) expect(sampleVivid("wave", f(frame)).eyeY).toBeGreaterThanOrEqual(0.5);
    // The arm springs out at the bottom of the duck: nothing, then a stub, an elastic overshoot, full length.
    expect(sampleVivid("wave", f(4)).hand).toBe(0);
    expect(sampleVivid("wave", f(4) + f(1)).hand).toBeCloseTo(0.35, 2);
    expect(sampleVivid("wave", f(4) + f(2)).hand).toBeCloseTo(1.08, 2);
    expect(sampleVivid("wave", f(4) + f(3)).hand).toBeCloseTo(1, 2);
    // The arm is at full length (frame 7) while the eyes are still well down the face.
    expect(sampleVivid("wave", f(7)).eyeY).toBeGreaterThanOrEqual(0.25);
    expect(sampleVivid("wave", f(10)).eyeY).toBeLessThan(0.05);
  });

  it("wave: three swings 0.42 s apart, a body that stays on its spot, eyes toward the arm, then a hop of a tenth", () => {
    const run = frames("wave");
    // The low points of the swing, where the arm touches the body (the follow-through's settle is not one).
    const lows = run.filter((s, i) => i > 0 && i < run.length - 1 && s.hand === 1 && s.handDeg < 25 && s.handDeg < run[i - 1]!.handDeg && s.handDeg <= run[i + 1]!.handDeg);
    expect(lows).toHaveLength(3);
    expect(lows[1]!.t - lows[0]!.t).toBeGreaterThan(400);
    expect(lows[1]!.t - lows[0]!.t).toBeLessThan(440);
    // Round 9: the body no longer slides or leans 5 degrees with each stroke (critic: 20 px of drift).
    expect(Math.max(...run.map((s) => Math.abs(s.lean)))).toBeLessThanOrEqual(2);
    expect(Math.max(...run.map((s) => Math.abs(s.x)))).toBe(0);
    expect(Math.max(...run.map((s) => s.eyeX))).toBeCloseTo(0.1, 2);
    expect(Math.max(...run.map((s) => s.y))).toBeCloseTo(0.11, 2);
    // Round 11: one closed-eye shape for the whole smile, the happy arches (it showed two in a row, critic).
    expect(run.some((s) => s.eyes === "shut")).toBe(false);
    expect(run.some((s) => s.eyes === "arch")).toBe(true);
  });

  it("hop: 0.28 of a body height (round 5), smile eyes from the first frame until the colour goes", () => {
    const run = frames("hop");
    expect(Math.max(...run.map((s) => s.y))).toBeCloseTo(0.28, 2);
    expect(sampleVivid("hop", 0).eyes).toBe("arch");
    expect(sampleVivid("hop", 0).status).toBe("right");
    expect(sampleVivid("hop", 1100).eyes).toBe("arch");
    expect(sampleVivid("hop", 1200 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs).eyes).toBeNull();
    // The crouch is about 1.10/0.90 (round 4, critic), with the tick's jolt inside it, and nothing goes deeper.
    const crouch = sampleVivid("hop", f(2));
    expect(crouch.sx).toBeGreaterThanOrEqual(1.09);
    expect(crouch.sy).toBeLessThanOrEqual(0.91);
    expect(Math.min(...run.map((s) => s.sy))).toBeGreaterThanOrEqual(0.89);
  });

  it("spin (round 7): a two frame wind-up of 12 to 15 degrees, upright to upright in 450 to 500 ms, past upright, settled in 120 ms, with six stars", () => {
    const keys = VIVID.spin.tracks.spin!;
    const raw = (t: number) => channelAt(keys, t, 0);
    // The wind-up: the wrong way first, at least 10 degrees inside 130 ms.
    const back = Math.min(...Array.from({ length: 14 }, (_, i) => raw(i * 10)));
    expect(back).toBeLessThanOrEqual(-10);
    // The turn: from the bottom of the wind-up to the overshoot in about 450 ms.
    const windAt = keys.find((k) => k[1] < 0)![0];
    const overAt = keys.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(overAt[1]).toBeGreaterThanOrEqual(364);
    expect(overAt[1]).toBeLessThanOrEqual(375);
    expect(overAt[0] - windAt).toBeGreaterThanOrEqual(540);
    expect(overAt[0] - windAt).toBeLessThanOrEqual(600);
    // The wind-up tilt is two frames, starting after one still frame.
    expect(windAt).toBe(f(3));
    expect(raw(f(1))).toBe(0);
    // Upright to upright (the turn the eye times): 450 to 500 ms. Round 6 did it in about 330.
    let upAt = 0;
    let roundAt = 0;
    for (let t = windAt; t <= overAt[0]; t += 1) {
      if (upAt === 0 && raw(t) >= 0) upAt = t;
      if (roundAt === 0 && raw(t) >= 360) roundAt = t;
    }
    expect(roundAt - upAt).toBeGreaterThanOrEqual(450);
    expect(roundAt - upAt).toBeLessThanOrEqual(500);
    // The settle: back to exactly upright within 120 ms of the overshoot.
    expect(keys[keys.length - 1]![1]).toBe(360);
    expect(keys[keys.length - 1]![0] - overAt[0]).toBeLessThanOrEqual(120);
    // Slow at both ends, fast in the middle.
    const mid = (overAt[0] + windAt) / 2;
    const fast = raw(mid + 20) - raw(mid - 20);
    const slow = raw(windAt + 40) - raw(windAt);
    expect(fast).toBeGreaterThan(slow * 3);
    // Round 11: open eyes through the turn (two solid ovals turn cleanly; the arches read as hooks sideways,
    // critic), and the happy arches from the frame it comes upright to well past the end of the turn.
    const uprightAt = keys.find((k) => k[1] === 352)![0];
    for (let t = 0; t < uprightAt - f(1); t += FRAME_MS) expect(sampleVivid("spin", t, 160).eyes, `at ${Math.round(t)} ms`).toBe("open");
    for (let t = uprightAt; t <= VIVID.spin.durationMs - VIVID_COLOUR.outMs; t += FRAME_MS) expect(sampleVivid("spin", t, 160).eyes, `at ${Math.round(t)} ms`).toBe("arch");
    // No arch is ever drawn more than a frame's turn from upright.
    for (let t = 0; t <= VIVID.spin.durationMs; t += 1000 / 60) {
      const s = sampleVivid("spin", t, 160);
      if (s.eyes === "arch") expect(Math.min(s.spin, 360 - s.spin), `at ${Math.round(t)} ms`).toBeLessThanOrEqual(34);
    }
    expect(VIVID.spin.sparkles).toEqual({ atMs: f(2), count: 6, driftMs: 560 });
    expect(Math.max(...frames("spin").map((s) => s.y))).toBeCloseTo(0.17, 2);
    expect(Math.min(...frames("spin").map((s) => s.x))).toBeCloseTo(-0.2, 2);
  });

  it("flinch: a slight dip, a shake of the head, a look down held past 600 ms, a sad face, then plain open eyes, never the blush smile", () => {
    const run = frames("flinch");
    const squash = Math.min(...run.map((s) => s.sy));
    expect(squash).toBeCloseTo(0.94, 2);
    // Owner, 25 Dec: a slight head down and a shake. The face crosses the middle at least three times, each swing smaller.
    const sides = [6, 9, 12, 15].map((n) => sampleVivid("flinch", f(n)).eyeX);
    expect(sides.map(Math.sign)).toEqual([-1, 1, -1, 1]);
    expect(Math.abs(sides[3]!)).toBeLessThan(Math.abs(sides[2]!));
    expect(Math.abs(sides[2]!)).toBeLessThan(Math.abs(sides[1]!));
    // The head is down for the whole shake.
    for (const n of [6, 9, 12, 15]) expect(sampleVivid("flinch", f(n)).eyeY).toBeGreaterThanOrEqual(0.09);
    expect(sampleVivid("flinch", 0).eyes).toBe("down");
    // Round 9: the look down wears the sad face (brows, a mouth turned down). Round 10: from the frame of the hit.
    expect(sampleVivid("flinch", f(1)).eyes).toBe("sad");
    expect(sampleVivid("flinch", 599).eyes).toBe("sad");
    expect(sampleVivid("flinch", 640).eyes).toBe("sad");
    const faces = VIVID.flinch.eyes.map(([, eyes]) => eyes);
    expect(faces).toEqual(["down", "sad", "down", "open", null]);
    // Round 10: the brows stay until the peach has gone, 180 ms after it starts to leave at 600.
    expect(VIVID.flinch.eyes[2]![0]).toBe(600 + VIVID_COLOUR.outMs);
    expect(sampleVivid("flinch", VIVID.flinch.eyes[2]![0] - 10).colour).toBeLessThan(0.06);
    // Nothing negative outlasts a second.
    expect(VIVID.flinch.durationMs).toBeLessThanOrEqual(1000);
    // The face lifts back over about 100 ms, not in one frame.
    expect(sampleVivid("flinch", 840).eyeY).toBeGreaterThan(0);
    expect(sampleVivid("flinch", 840).eyeY).toBeLessThan(0.09);
  });

  it("hint: no squash after the badge's jolt, a 6 percent even swell, up in five frames and down slower", () => {
    for (const s of frames("hint").filter((s) => s.t >= 100 && s.t <= VIVID.hint.bodyDoneMs)) expect(s.sx).toBeCloseTo(s.sy, 5);
    // Round 8: the badge's bump comes first, and the swell starts as it lands (frame 5) and tops out five frames later.
    expect(sampleVivid("hint", f(5)).sx).toBeCloseTo(1, 2);
    const up = sampleVivid("hint", f(10));
    expect(up.sx).toBeCloseTo(1.06, 2);
    expect(up.y).toBeCloseTo(0.14, 2);
    expect(VIVID.hint.bodyDoneMs - f(12)).toBeGreaterThan(f(5));
  });

  it("lesson complete: a crouch held to the launch, a stretch, a full turn, a 1.15 landing squash", () => {
    const crouch = sampleVivid("triumph", f(5));
    expect(crouch.sx).toBeCloseTo(1.14, 2);
    expect(crouch.sy).toBeCloseTo(0.87, 2);
    // Round 5: still crouched on the frame it leaves the ground (round 4 went round a frame early, critic).
    const off = sampleVivid("triumph", f(8));
    expect(off.sx).toBeGreaterThanOrEqual(1.1);
    expect(off.y).toBeGreaterThan(0);
    // The stretch: thin and tall on the way up.
    const launch = sampleVivid("triumph", f(9));
    expect(launch.sx).toBeCloseTo(0.9, 2);
    expect(launch.sy).toBeCloseTo(1.16, 2);
    expect(off.eyes).toBe("arch");
    const run = frames("triumph");
    expect(Math.max(...run.map((s) => s.y))).toBeGreaterThan(0.6);
    // Touching down: round for one frame, then the squash.
    const touch = sampleVivid("triumph", f(25));
    expect(touch.y).toBeCloseTo(0, 5);
    expect(touch.sy / touch.sx).toBeCloseTo(1, 2);
    // The landing squash is as deep as the crouch, and holds two frames.
    const land = sampleVivid("triumph", f(26));
    expect(land.sx).toBeCloseTo(1.15, 2);
    expect(land.sy).toBeCloseTo(0.85, 2);
    expect(sampleVivid("triumph", f(27)).sx).toBeGreaterThanOrEqual(1.13);
    // After the landing the height only climbs back: it never passes rest before the body is done.
    const after = run.filter((s) => s.t >= f(26) && s.t <= VIVID.triumph.bodyDoneMs).map((s) => s.sy);
    expect(Math.max(...after)).toBeLessThanOrEqual(1.0001);
  });

  it("poke (round 10): one hit of about 1.2 wide by 0.78 tall on frames 1 and 2, knocked 0.08 sideways, one small stretch back, home by frame 7", () => {
    const first = sampleVivid("poke", f(1));
    expect(first.sx).toBeCloseTo(1.2, 2);
    expect(first.sy).toBeCloseTo(0.78, 2);
    const hit = sampleVivid("poke", f(2));
    expect(hit.sx).toBeCloseTo(1.19, 2);
    expect(hit.sy).toBeCloseTo(0.79, 2);
    expect(hit.x).toBeCloseTo(-0.08, 2);
    // One small stretch on the way back (3 percent tall), then home. No second bounce.
    expect(sampleVivid("poke", f(4)).sy).toBeCloseTo(1.03, 2);
    expect(VIVID.poke.bodyDoneMs).toBe(f(7));
    // And then it holds, with no wobble, slide, lean or tremble (round 10), on one slow breath in (round 11:
    // dead still for 770 ms can read as frozen). The breath only ever makes the body a little taller, by at
    // most 2 percent at 160 px, and never changes it by more than 0.3 percent in a frame.
    for (const size of [160, 36]) {
      let before = sampleVivid("poke", f(7), size);
      for (let t = f(7); t <= VIVID.poke.durationMs; t += 1000 / 60) {
        const s = sampleVivid("poke", t, size);
        expect(s.sy, `${size} px at ${Math.round(t)} ms`).toBeGreaterThanOrEqual(1 - 1e-9);
        expect(s.sx, `${size} px at ${Math.round(t)} ms`).toBeLessThanOrEqual(1 + 1e-9);
        if (size === 160) expect(s.sy).toBeLessThanOrEqual(1.0201);
        expect(Math.abs(s.sy - before.sy), `${size} px step at ${Math.round(t)} ms`).toBeLessThanOrEqual(0.003);
        expect(s.x).toBeCloseTo(0, 9);
        expect(s.lean).toBeCloseTo(0, 9);
        expect(s.eyeX).toBe(0);
        before = s;
      }
    }
    expect(VIVID.poke.beats).toBeUndefined();
    expect(VIVID.poke.breath?.swayDeg).toBe(0);
    expect(Math.max(...frames("poke").map((s) => s.sy))).toBeGreaterThan(1.01);
    // Round 8: the face lands on the frame the squash does (frame 1), not on a round body the frame before.
    expect(sampleVivid("poke", 0).eyes).toBeNull();
    expect(sampleVivid("poke", f(1)).eyes).toBe("squeeze");
    expect(sampleVivid("poke2", 0).eyes).toBeNull();
    expect(sampleVivid("poke2", f(1)).eyes).toBe("grumpy");
    expect(sampleVivid("poke2", f(1)).status).toBe("huff");
  });

  it("dizzy: spirals one frame after the squash bottoms out, a small long wobble of about 1.2 a second (round 11: 5 degrees at the eyes), then a smile", () => {
    expect(sampleVivid("dizzy", f(2)).eyes).toBe("grumpy");
    expect(sampleVivid("dizzy", f(3)).eyes).toBe("spiral");
    // The body springs back to its own size by frame 4 and stays there (round 4: no swell).
    expect(sampleVivid("dizzy", f(4)).sx).toBeCloseTo(1, 5);
    const run = frames("dizzy").filter((s) => s.eyes === "spiral");
    const peaks = run.filter((s, i) => i > 0 && i < run.length - 1 && s.lean > run[i - 1]!.lean && s.lean >= run[i + 1]!.lean && s.lean > 1);
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    // Round 11: small and long. The eyes (the body's lean plus the face's own tip) swing about 5 degrees each
    // way, where they swung 12.6 and died away (critic).
    expect(peaks[0]!.lean + peaks[0]!.tilt).toBeGreaterThan(4.4);
    expect(peaks[0]!.lean + peaks[0]!.tilt).toBeLessThanOrEqual(5.2);
    // 1.1 to 1.3 wobbles a second.
    expect(peaks[1]!.t - peaks[0]!.t).toBeGreaterThanOrEqual(1000 / 1.3);
    expect(peaks[1]!.t - peaks[0]!.t).toBeLessThanOrEqual(1000 / 1.1);
    const lastPeak = peaks[peaks.length - 1]!;
    // It hardly fades: the last sway is still over 70 percent of the first.
    expect(lastPeak.lean).toBeLessThan(peaks[0]!.lean);
    expect(lastPeak.lean).toBeGreaterThan(peaks[0]!.lean * 0.7);
    expect(sampleVivid("dizzy", 2500 + VIVID_COLOUR.faceLagMs).eyes).toBe("arch");
    // The recovery smile is held at least 400 ms (round 11: 250 ms read as a stopover).
    expect(VIVID.dizzy.durationMs - (2500 + VIVID_COLOUR.faceLagMs)).toBeGreaterThanOrEqual(400);
    // The same at 36 px: no bigger sway there any more.
    const smallSway = Math.max(...Array.from({ length: 150 }, (_, i) => { const s = sampleVivid("dizzy", 100 + i * (1000 / 60), 36); return Math.abs(s.lean + s.tilt); }));
    expect(smallSway).toBeLessThanOrEqual(5.6);
    // The wobble is over; only the recovering breath's slow sway is starting.
    expect(Math.abs(sampleVivid("dizzy", 2500 + f(1)).lean)).toBeLessThan(0.05);
  });

  it("thinking and resting stop the idle pose and the glance, and carry only their slow held breath", () => {
    expect(STATUS_LOOK.think.still).toBe(true);
    // Three dots, never two: two dots beside two eyes read as a second face.
    expect(STATUS_LOOK.think.badge).toBe("dots");
    expect(STATUS_LOOK.think.blinks).toBe(true);
    expect(VIVID.think.tracks).toEqual({});
    expect(VIVID.think.badgeJolt).toBe(true);
    expect(VIVID.think.holdEnd).toBe(true);
    expect(STATUS_LOOK.rest.still).toBe(true);
    // Round 6: resting is awake, with open eyes that blink.
    expect(STATUS_LOOK.rest.blinks).toBe(true);
    expect(sampleVivid("rest", 500).eyes).toBe("open");
  });

  it("resting breathes slowly: 8 percent of its height (round 8) every 3.2 s with a slow sway, at least 1.5 px on a small berry", () => {
    const breath = VIVID.rest.breath!;
    expect(breath.periodMs).toBe(3200);
    const heights = Array.from({ length: 61 }, (_, i) => sampleVivid("rest", breath.fromMs + i * 50).sy);
    expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(0.08, 2);
    // About 7 px at the top of a 160 px berry, where round 3's 3 percent was barely seen.
    expect((Math.max(...heights) - Math.min(...heights)) * bodyPxFor(160)).toBeGreaterThanOrEqual(6);
    const small = Array.from({ length: 61 }, (_, i) => sampleVivid("rest", breath.fromMs + i * 50, 36).sy);
    expect((Math.max(...small) - Math.min(...small)) * bodyPxFor(36)).toBeGreaterThanOrEqual(VIVID_SMALL.breathFloorPx - 0.01);
    // It starts from the settled pose, with no jump.
    expect(sampleVivid("rest", breath.fromMs + 1).sy).toBeCloseTo(sampleVivid("rest", breath.fromMs).sy, 3);
  });

  it("leave (round 11): a goodbye wave, a duck that starts as the wave ends, then up and only up until it is gone, at full strength", () => {
    // The arm out over three frames and one 0.42 s wave; the duck starts on the frame the wave's last stroke ends.
    const bye = f(3) + 420;
    expect(sampleVivid("leave", bye + f(4)).sx).toBeCloseTo(1.13, 2);
    // No still hold between the wave and the duck: on every frame from the start of the wave to the flight, something of the body moves.
    for (let t = f(3); t < bye + f(4); t += FRAME_MS) {
      const a = sampleVivid("leave", t, 160);
      const b = sampleVivid("leave", t + FRAME_MS, 160);
      const moved = Math.abs(a.sx - b.sx) + Math.abs(a.sy - b.sy) + Math.abs(a.y - b.y) + Math.abs(a.lean - b.lean) / 10 + Math.abs(a.skew - b.skew) / 10;
      expect(moved, `at ${Math.round(t)} ms`).toBeGreaterThan(0.001);
    }
    // The arm tucks away while the body is already ducking, and is gone at the bottom of the duck.
    expect(sampleVivid("leave", bye + f(1)).hand).toBe(1);
    expect(sampleVivid("leave", bye + f(4)).hand).toBeLessThan(0.05);
    const end = VIVID.leave.durationMs;
    // It is at full strength on every frame until the last, and by then it is too small to see: no fade in mid-air.
    for (let t = 0; t < end; t += 1000 / 60) expect(sampleVivid("leave", t).opacity, `at ${Math.round(t)} ms`).toBe(1);
    expect(sampleVivid("leave", end).opacity).toBe(0);
    expect(sampleVivid("leave", end).sx).toBeLessThanOrEqual(0.02);
    expect(sampleVivid("leave", end - 17, 160).sx * bodyPxFor(160)).toBeLessThan(4);
    // One direction (round 11; round 10 dived 0.63 of a body back down and rolled 13 degrees, critic). On every
    // frame of the whole reaction, at both sizes: the middle of the body never comes down, never goes back to
    // the right once it has set off, never grows once it is shrinking, and never rolls.
    for (const size of [160, 36]) {
      // Where the middle of the body is: the height the berry is drawn at, less what shrinking about its feet sinks it.
      const middle = (s: { readonly y: number; readonly sy: number }) => s.y + (s.sy - 1) * FEET_TO_MIDDLE_BW;
      let before = sampleVivid("leave", 0, size);
      for (let t = 1000 / 60; t <= end - 1; t += 1000 / 60) {
        const s = sampleVivid("leave", t, size);
        if (t > bye + f(4)) {
          expect(middle(s), `${size} px middle at ${Math.round(t)} ms`).toBeGreaterThanOrEqual(middle(before) - 1e-6);
          expect(s.x, `${size} px across at ${Math.round(t)} ms`).toBeLessThanOrEqual(before.x + 1e-9);
          expect(s.lean).toBe(0);
        }
        if (t > bye + f(6) + 17) expect(s.sy, `${size} px size at ${Math.round(t)} ms`).toBeLessThanOrEqual(before.sy + 1e-9);
        before = s;
      }
      // It is still climbing as it vanishes: the last five frames rise by a visible amount, not a crawl.
      const late = sampleVivid("leave", end - 84, size);
      const last = sampleVivid("leave", end - 1, size);
      expect((middle(last) - middle(late)) * bodyPxFor(size), `${size} px`).toBeGreaterThan(size === 160 ? 8 : 1);
    }
    // How far the middle rises: about 1.3 bodies on a large berry, 14 px on a small one.
    const top160 = sampleVivid("leave", end - 1, 160);
    expect(top160.y + (top160.sy - 1) * FEET_TO_MIDDLE_BW).toBeGreaterThan(1.1);
    expect(VIVID.leave.holdEnd).toBe(true);
  });
});

describe("round 2: what the critic called worse than nothing is gone", () => {
  /** Every reaction a missed answer can play, by any route. */
  const afterAMiss = [
    vividForOutcome("wrong", { correctRun: 0, missRun: 1 }),
    vividForOutcome("wrongAgain", { correctRun: 0, missRun: 2 }),
    vividForOutcome("wrongAgain", { correctRun: 0, missRun: 3 }),
    vividForBehaviour("squash", "sad"),
  ].filter((name): name is VividReaction => name !== null);

  it("no smile with closed eyes or a blush, ever, after a miss", () => {
    expect(afterAMiss.length).toBeGreaterThan(0);
    for (const name of afterAMiss) {
      for (const [, eyes] of VIVID[name].eyes) {
        expect(["arch", "shut", "spiral"], `${name} shows ${eyes}`).not.toContain(eyes);
      }
    }
  });

  it("small berries: every move at least 6 px, a squash to 0.80 under 64 px, and no stars", () => {
    for (const size of [36, 48, 96, 160]) {
      const body = bodyPxFor(size);
      for (const name of VIVID_REACTIONS) {
        // What a berry of this size actually plays (a small one hops where a large one spins).
        const spec = VIVID[reactionAtSize(name, size)];
        const run = [];
        for (let t = 0; t <= spec.durationMs; t += 1000 / 60) run.push(sampleVivid(name, t, size));
        // And every key's own moment, so a one-frame squash is never stepped over.
        for (const keys of Object.values(spec.tracks)) for (const [at] of keys ?? []) run.push(sampleVivid(name, at, size));
        for (const channel of ["x", "y"] as const) {
          if (spec.tracks[channel] === undefined) continue;
          // A twist on the spot is slid and lifted by exactly what its lean moves its middle (round 8); that is not travel.
          // And a body that shrinks about its middle (leaving, round 11) is lifted by what the shrink would sink it; not travel either.
          const about = spec.shrinkAboutMiddleFromMs;
          const shrinkLift = (s: { readonly sy: number }) => (channel === "y" && about !== undefined ? Math.max(0, channelAt(spec.tracks.sy, about, 1) - s.sy) * FEET_TO_MIDDLE_BW : 0);
          const held = (s: { readonly lean: number; readonly sy: number }) => (spec.leanAboutMiddle === true ? middleHold(s.lean)[channel] : 0) + shrinkLift(s);
          const peak = Math.max(...run.map((s) => Math.abs(s[channel] - held(s)))) * body;
          // A reaction with its own small-berry height (the hop's 6 px, the twist's small 3 px lift) goes exactly that high.
          if (channel === "y" && spec.smallLiftPx !== undefined && size < VIVID_SMALL.belowPx) {
            expect(peak, `${name}.y at ${size} px`).toBeCloseTo(spec.smallLiftPx, 1);
            continue;
          }
          expect(peak, `${name}.${channel} at ${size} px`).toBeGreaterThanOrEqual(VIVID_SMALL.travelFloorPx - 0.05);
        }
        if (spec.squashes === true && size < VIVID_SMALL.belowPx) {
          expect(Math.min(...run.map((s) => s.sy)), `${name} squash at ${size} px`).toBeLessThanOrEqual(VIVID_SMALL.squashFloor + 0.005);
        }
      }
    }
    // The 36 px hop in screen pixels.
    const hop = Math.max(...Array.from({ length: 30 }, (_, i) => sampleVivid("hop", i * 20, 36).y)) * bodyPxFor(36);
    expect(hop).toBeGreaterThanOrEqual(6 - 0.05);
    // A large berry is drawn exactly as the table says.
    expect(sampleVivid("poke", f(2), 160).sy).toBeCloseTo(sampleVivid("poke", f(2)).sy, 5);
    expect(VIVID_SMALL.sparklesFromPx).toBe(64);
    // Round 7: on the 36 px berry the badge, ring and all, is at most 35 percent of the body (it was half of it).
    expect(badgePxFor(36) + 1).toBeLessThanOrEqual(bodyPxFor(36) * 0.35);
    expect(badgePxFor(36)).toBeGreaterThanOrEqual(VIVID_SMALL.badgeMinPx);
    expect(badgePxFor(160)).toBeCloseTo(160 * 0.21, 5);
  });

  it("a reaction that cuts in eases from the pose it found over about 80 ms, the spin the short way round", () => {
    expect(VIVID_RETRIGGER_MS).toBeGreaterThanOrEqual(60);
    expect(VIVID_RETRIGGER_MS).toBeLessThanOrEqual(120);
    // The two round 1 teleports: a spin caught at 103 degrees, a jump caught 0.58 of a body up.
    const midSpin = { ...sampleVivid("spin", 300), spin: 103 };
    const freshSpin = sampleVivid("spin", 1000 / 60);
    expect(blendVivid(midSpin, freshSpin, 0).spin).toBeCloseTo(103, 5);
    let lastSpin = 103;
    for (let i = 1; i <= 5; i++) {
      const now = blendVivid(midSpin, freshSpin, i / 5).spin;
      expect(Math.abs(now - lastSpin), "no frame of the blend turns more than 40 degrees").toBeLessThan(40);
      lastSpin = now;
    }
    const midAir = { ...sampleVivid("triumph", f(20)), y: 0.58 };
    const freshHop = sampleVivid("hop", 0);
    expect(blendVivid(midAir, freshHop, 0).y).toBeCloseTo(0.58, 5);
    expect(blendVivid(midAir, freshHop, 0.25).y).toBeGreaterThan(0.2);
    expect(blendVivid(midAir, freshHop, 1).y).toBeCloseTo(freshHop.y, 5);
    // Short way round: 350 to 10 passes through 0, never 180.
    const wrap = blendVivid({ ...freshSpin, spin: 350 }, { ...freshSpin, spin: 10 }, 0.5).spin;
    expect(Math.abs(((wrap % 360) + 360) % 360 - 0) < 15 || Math.abs(wrap - 360) < 15).toBe(true);
    // The face is the new reaction's from the first frame.
    expect(blendVivid(midAir, freshHop, 0).eyes).toBe("arch");
  });

  it("the gaze: eyes lead, the body follows after a beat, and it looks at real things", () => {
    expect(gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs)).toBe(0);
    expect(gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs + VIVID_GAZE.followMs)).toBe(1);
    // Round 7: it runs past where it is going and settles back, both ways. Round 11: by about a seventh, was a third.
    const followRun = Array.from({ length: 60 }, (_, i) => gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs + (VIVID_GAZE.followMs * i) / 59));
    expect(Math.max(...followRun)).toBeGreaterThan(1.1);
    expect(Math.max(...followRun)).toBeLessThan(1.2);
    const homeRun = Array.from({ length: 60 }, (_, i) => gazeFollowAt(1, 0, VIVID_GAZE.followDelayMs + (VIVID_GAZE.followMs * i) / 59));
    expect(Math.min(...homeRun)).toBeLessThan(-0.1);
    expect(homeRun[59]).toBeCloseTo(0, 5);
    // Round 11: a 2 degree lean (round 6 to 10: 4.5), and a 1 to 2 px shift at every size. A lean changes how
    // big the berry measures on screen, and the bigger, quicker follow was most of the "pops" in the idle breath.
    expect(VIVID_GAZE.leanDeg).toBeGreaterThanOrEqual(1.5);
    expect(VIVID_GAZE.leanDeg).toBeLessThanOrEqual(2.5);
    // However far the eyes jump and whatever the roll, the body never turns faster than a fifth of a degree in a frame.
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      for (const [from, to] of [[0, 1], [-1, 1], [1, -0.4], [0.3, 0]] as const) {
        const spring = gazeSpring(Math.abs(to - from), roll);
        let fastest = 0;
        for (let ms = 0; ms < VIVID_GAZE.followDelayMs + spring.ms; ms += 1000 / 60) {
          fastest = Math.max(fastest, Math.abs(gazeFollowAt(from, to, ms + 1000 / 60, spring) - gazeFollowAt(from, to, ms, spring)) * VIVID_GAZE.leanDeg);
        }
        expect(fastest, `${from} to ${to}, roll ${roll}`).toBeLessThanOrEqual(0.2);
      }
    }
    for (const size of [36, 56, 160]) {
      expect(gazeBody(1, size).xPx).toBeGreaterThanOrEqual(1);
      expect(gazeBody(1, size).xPx).toBeLessThanOrEqual(2);
    }
    // Toward the pointer: to the right and down, a full look long whatever the direction.
    const look = gazeToward(200, 60)!;
    expect(look.x).toBeGreaterThan(0.9);
    expect(look.y).toBeGreaterThan(0);
    expect(gazeToward(0, 0)).toBeNull();
    expect(VIVID_EXPLORE.places.map((p) => p.selector).join(" ")).toMatch(/data-answer-tray/);
  });
});

describe("round 3: colours fade out, the light holds, the body rocks", () => {
  /** Every reel frame of a reaction (33 ms apart), the way the critic steps a contact sheet. */
  function reelFrames(name: VividReaction, sizePx?: number) {
    const out = [];
    for (let t = 0; t <= VIVID[name].durationMs; t += FRAME_MS) out.push({ t, ...sampleVivid(name, t, sizePx) });
    return out;
  }
  /** Each place in a reaction where a coloured status hands over to none. */
  function colourEnds(name: VividReaction): number[] {
    const swaps = VIVID[name].status;
    return swaps.filter(([, status], i) => status === "none" && i > 0 && STATUS_LOOK[swaps[i - 1]![1]].tint).map(([at]) => at);
  }

  it("every coloured state fades out over about 180 ms, never in one frame, and is gone before the reaction ends", () => {
    expect(VIVID_COLOUR.outMs).toBeGreaterThanOrEqual(150);
    expect(VIVID_COLOUR.outMs).toBeLessThanOrEqual(220);
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      for (const end of colourEnds(name)) {
        checked += 1;
        expect(end + VIVID_COLOUR.outMs, `${name} colour gone by the end`).toBeLessThanOrEqual(VIVID[name].durationMs);
        // Half way through the fade the colour is half there, and still named.
        const mid = colourAt(name, end + VIVID_COLOUR.outMs / 2);
        expect(mid.status, name).not.toBe("none");
        expect(mid.level, name).toBeGreaterThan(0.35);
        expect(mid.level, name).toBeLessThan(0.65);
        expect(colourAt(name, end + VIVID_COLOUR.outMs).level, name).toBe(0);
      }
      // And frame to frame, no colour ever drops by more than a fifth.
      const run = reelFrames(name);
      for (let i = 1; i < run.length; i++) {
        expect(run[i - 1]!.colour - run[i]!.colour, `${name} at ${Math.round(run[i]!.t)} ms`).toBeLessThan(0.2);
      }
    }
    // The four the critic named: flinch, spin, hint, dizzy (and the hop, pokes and lesson complete).
    expect(checked).toBeGreaterThanOrEqual(8);
  });

  it("a face that changes as the colour leaves waits until the colour has gone (round 10; the middle of the fade before)", () => {
    expect(VIVID_COLOUR.faceLagMs).toBe(VIVID_COLOUR.outMs);
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      for (const end of colourEnds(name)) {
        for (const [at] of VIVID[name].eyes) {
          if (at < end || at > end + VIVID_COLOUR.outMs) continue;
          checked += 1;
          expect(at - end, `${name} face at ${at}`).toBe(VIVID_COLOUR.outMs);
          // The tint is under 0.05 by the time the face changes (the critic's line), and gone on the frame it does.
          expect(sampleVivid(name, at - 8).colour, `${name} colour just before the face change`).toBeLessThan(0.05);
          expect(sampleVivid(name, at).colour, `${name} colour at the face change`).toBe(0);
          // And the badge has just gone at that moment, so a mark never outlives its face.
          expect(sampleVivid(name, at).badge, `${name} badge at the face change`).toBeLessThanOrEqual(0.001);
          expect(sampleVivid(name, at - 20).badge, `${name} badge just before`).toBeGreaterThan(0);
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(7);
    // The flinch's face lifts after the amber starts to leave, not with it.
    expect(VIVID.flinch.eyes[2]![0]).toBe(600 + VIVID_COLOUR.faceLagMs);
  });

  it("colours rise over 200 ms, as one rise across two coloured statuses in a row", () => {
    expect(colourAt("hop", 0).level).toBe(0);
    expect(colourAt("hop", 100).level).toBeCloseTo(0.5, 2);
    expect(colourAt("hop", VIVID_COLOUR.inMs).level).toBe(1);
    // Dizzy goes huff then dizzy: the rise carries on, it does not restart.
    expect(colourAt("dizzy", f(3)).level).toBeGreaterThan(colourAt("dizzy", f(2)).level);
    // Thinking holds at full colour once it is up.
    expect(sampleVivid("think", 5000).colour).toBe(1);
  });

  it("the spin turns only the face and crown, at a steady pace; under 64 px only lesson complete turns (round 10)", () => {
    const keys = VIVID.spin.tracks.spin!;
    const windAt = keys.find((k) => k[1] < 0)![0];
    const over = keys.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(over[0] - windAt).toBeGreaterThanOrEqual(540);
    expect(over[0] - windAt).toBeLessThanOrEqual(600);
    // At 30 frames a second no frame turns more than 28 degrees (round 6 peaked at 36 and smeared the smile; the reel turns 24).
    for (let t = 0; t < VIVID.spin.durationMs; t += FRAME_MS) {
      expect(Math.abs(channelAt(keys, t + FRAME_MS, 0) - channelAt(keys, t, 0)), `at ${Math.round(t)} ms`).toBeLessThan(28);
    }
    // Small berries: the spin is the twist with the same colour, and nothing ever turns a full turn.
    expect(reactionAtSize("spin", 36)).toBe("twist");
    expect(reactionAtSize("spin", 63)).toBe("twist");
    expect(reactionAtSize("spin", 64)).toBe("spin");
    for (const size of [36, 48, 56, 63]) {
      for (const name of VIVID_REACTIONS) {
        if (name === "triumph") continue;
        for (const s of reelFrames(name, size)) expect(Math.abs(s.spin), `${name} at ${size} px`).toBe(0);
      }
      // Round 10: lesson complete turns a whole turn at every size (the lesson's own berry is 56 px and never saw it).
      const turn = Array.from({ length: 120 }, (_, i) => sampleVivid("triumph", (i * 1000) / 60, size).spin);
      expect(Math.max(...turn), `triumph at ${size} px`).toBeGreaterThan(330);
      expect(turn.some((a) => a > 150 && a < 210), `triumph upside down at ${size} px`).toBe(true);
      expect(turn[turn.length - 1]).toBe(0);
    }
    expect(VIVID.triumph.smallSpin).toBe(true);
    expect(sampleVivid("spin", 0, 36).status).toBe("right");
    expect(sampleVivid("spin", 0, 36).eyes).toBe("arch");
  });

  it("no shading or highlight sits in the turning layer", () => {
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    // Everything inside the turning layer of the body (from the crown to the end of the costume).
    const start = mark.indexOf("<TurnLayer on={vivid}>\n      <g fill=") >= 0 ? mark.indexOf("<TurnLayer on={vivid}>\n      <g fill=") : mark.indexOf("<TurnLayer on={vivid}>\r\n      <g fill=");
    const inside = mark.slice(start, mark.indexOf("</TurnLayer>", start));
    expect(start).toBeGreaterThan(0);
    // The body's gradient and the white shine on it are outside.
    expect(inside).not.toContain("url(#${berryId})");
    expect(inside).not.toContain('cx="19" cy="26"');
    // Round 8: the colour wash is in the drawing, straight after the body and its shine and before the
    // turning layer, so the crown and the face are on top of it and nothing turns it. The glow is not in the drawing at all.
    expect(inside).not.toMatch(/vivid-tint|vivid-glow/);
    const tintAt = mark.indexOf('<circle className="berry-vivid-tint"');
    expect(tintAt).toBeGreaterThan(mark.indexOf('cx="19" cy="26" rx="6"'));
    expect(tintAt).toBeLessThan(start);
    expect(mark).not.toMatch(/vivid-glow/);
  });

  it("hop and lesson complete: round at the top of the jump, and a round frame at take off and at landing", () => {
    for (const name of ["hop", "twist"] as const) {
      const run = reelFrames(name);
      const top = run.reduce((a, b) => (b.y > a.y ? b : a));
      expect(top.sy / top.sx, `${name} at the top`).toBeGreaterThan(0.98);
      expect(top.sy / top.sx, `${name} at the top`).toBeLessThan(1.02);
      // Never from a stretch straight to a squash, or back, between two reel frames.
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1]!.sy / run[i - 1]!.sx;
        const b = run[i]!.sy / run[i]!.sx;
        expect(a > 1.03 && b < 0.97, `${name} stretch to squash at ${Math.round(run[i]!.t)} ms`).toBe(false);
        expect(a < 0.97 && b > 1.03, `${name} squash to stretch at ${Math.round(run[i]!.t)} ms`).toBe(false);
      }
    }
    // Lesson complete: round at the top, and never from a stretch straight to a squash (its crouch now goes straight into the launch stretch, as the critic asked).
    const triumph = reelFrames("triumph");
    const top = triumph.reduce((a, b) => (b.y > a.y ? b : a));
    expect(top.sy / top.sx).toBeGreaterThan(0.98);
    expect(top.sy / top.sx).toBeLessThan(1.02);
    for (let i = 1; i < triumph.length; i++) {
      const a = triumph[i - 1]!.sy / triumph[i - 1]!.sx;
      const b = triumph[i]!.sy / triumph[i]!.sx;
      expect(a > 1.03 && b < 0.97, `triumph stretch to squash at ${Math.round(triumph[i]!.t)} ms`).toBe(false);
    }
    // The hop crouches before it leaves the ground.
    expect(sampleVivid("hop", f(2)).sy).toBeLessThan(0.96);
    expect(sampleVivid("hop", f(2)).y).toBe(0);
  });

  it("the lesson-complete crouch never freezes longer than 80 ms", () => {
    const run = reelFrames("triumph").filter((s) => s.t <= f(8));
    let still = 0;
    let longest = 0;
    for (let i = 1; i < run.length; i++) {
      const moved = Math.abs(run[i]!.sy - run[i - 1]!.sy) > 0.004 || Math.abs(run[i]!.sx - run[i - 1]!.sx) > 0.004 || Math.abs(run[i]!.y - run[i - 1]!.y) > 0.001;
      still = moved ? 0 : still + FRAME_MS;
      longest = Math.max(longest, still);
    }
    expect(longest).toBeLessThanOrEqual(80);
  });

  it("the wave answers every stroke with a small bob and lean, and stays on its spot (round 9)", () => {
    const run = frames("wave");
    const strokes = run.filter((s, i) => i > 0 && i < run.length - 1 && s.hand === 1 && s.handDeg < 25 && s.handDeg < run[i - 1]!.handDeg && s.handDeg <= run[i + 1]!.handDeg);
    expect(strokes).toHaveLength(3);
    for (const s of strokes) {
      // At the bottom of each stroke the body is leaned a little toward the arm, and dipped.
      // Round 9: 1.5 degrees and a bob, where it leaned 5 degrees, slid 0.07 of a width and sheared (critic: 20 px of drift).
      expect(s.lean).toBeGreaterThanOrEqual(1);
      expect(s.lean).toBeLessThanOrEqual(2);
      expect(s.y).toBeLessThan(-0.015);
      expect(s.skew).toBe(0);
      // Round 8: the face no longer tips further than the body (it slanted on every stroke, critic).
      expect(s.tilt).toBe(0);
    }
    // And it swings back between strokes.
    expect(Math.min(...run.map((s) => s.lean))).toBeLessThanOrEqual(-1);
  });

  it("dizzy wobbles: the body, the face and the outline tip together, dying away", () => {
    const spell = frames("dizzy").filter((s) => s.eyes === "spiral");
    // Round 11: a small, long wobble. The face tips further than the body and the outline leans with it, as before.
    expect(Math.max(...spell.map((s) => s.tilt))).toBeGreaterThan(Math.max(...spell.map((s) => s.lean)));
    expect(Math.max(...spell.map((s) => s.tilt))).toBeLessThan(3.2);
    expect(Math.max(...spell.map((s) => s.skew))).toBeGreaterThan(1.2);
    expect(Math.min(...spell.map((s) => s.skew))).toBeLessThan(-1);
    const early = Math.max(...spell.filter((s) => s.t < 900).map((s) => Math.abs(s.lean)));
    const late = Math.max(...spell.filter((s) => s.t > 1800).map((s) => Math.abs(s.lean)));
    expect(late).toBeLessThan(early);
    expect(late).toBeGreaterThan(early * 0.7);
  });

  it("leave says goodbye for about half a second (happy eyes and one wave of the arm) before it goes", () => {
    // Round 7: open eyes for the stroke down, the smile from the stroke back up.
    expect(sampleVivid("leave", 0).eyes).toBe("open");
    expect(sampleVivid("leave", f(3) + 210).eyes).toBe("arch");
    const bye = frames("leave").filter((s) => s.t <= f(3) + 420);
    expect(Math.max(...bye.map((s) => s.hand))).toBeGreaterThanOrEqual(1);
    const angles = bye.filter((s) => s.hand >= 1).map((s) => s.handDeg);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(15);
    // Nothing shrinks during the goodbye.
    for (const s of bye) expect(s.sx).toBeGreaterThanOrEqual(1);
    expect(Math.max(...bye.map((s) => s.lean))).toBeGreaterThan(2);
  });

  it("the look moves the eyes 10 to 15 percent of the body (round 6); the boot loader keeps its own glance", () => {
    // The eyes' travel is the face's slide plus the eyes' own, from the table.
    expect(VIVID_GAZE.faceUnits + VIVID_GAZE.pupilUnits).toBeCloseTo(VIVID_GAZE.travelUnits, 5);
    expect(VIVID_GAZE.travelUnits / 46).toBeGreaterThanOrEqual(0.1);
    expect(VIVID_GAZE.travelUnits / 46).toBeLessThanOrEqual(0.15);
    // A game berry runs the explorer; the boot loader keeps the old glance on its old timings.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/stepExplore\(explore, now, free/);
    expect(berry).toMatch(/frameGlance\(prior, now, free, wasFree, GLANCE\)/);
  });

  it("badges never squash with the body, and on a small berry sit off the face", () => {
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    // The badge is scaled by the inverse of the body's stretch, which the berry writes every frame it changes.
    expect(css).toMatch(/\.berry-vivid-badge \{[^}]*scale: calc\(var\(--vivid-unsquash-x, 1\) \* var\(--vivid-mark, 1\)\) calc\(var\(--vivid-unsquash-y, 1\) \* var\(--vivid-mark, 1\)\)/);
    expect(berry).toMatch(/const stretch = bodyScale\(pose, breathe, sample\);\s*writeUnsquash\(node, writtenRef\.current, stretch\)/);
    // Small berries: above and to the right, just outside the body's outline.
    const rule = /\[data-vivid-small\] \.berry-vivid-badge,[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    const left = Number(/left: (-?[\d.]+)%/.exec(rule)?.[1]);
    const top = Number(/top: (-?[\d.]+)%/.exec(rule)?.[1]);
    expect(berry).toMatch(/data-vivid-small=\{sizePx < VIVID_SMALL\.belowPx/);
    // At 36 px the 8 px disc is about a fifth of the box. Its centre must be
    // further from the body's centre (50, 53.1) than the body's edge (35.9)
    // plus its own radius, so no part of it covers the body.
    const disc = (VIVID_SMALL.badgeMinPx / 36) * 100;
    const cx = left + disc / 2;
    const cy = top + disc / 2;
    expect(Math.hypot(cx - 50, cy - 53.1)).toBeGreaterThanOrEqual(35.9 + disc / 2);
    expect(cx).toBeGreaterThan(50);
    expect(cy).toBeLessThan(53.1);
    // The hint's eyes look up at the badge on whichever side it is.
    expect(sampleVivid("hint", 500).eyeX).toBeLessThan(0);
    expect(sampleVivid("hint", 500, 36).eyeX).toBeGreaterThan(0);
  });

  it("reduced motion keeps the faces, colours and badges, and drops every tilt, skew and spin", () => {
    for (const name of VIVID_REACTIONS) {
      for (let t = 0; t <= VIVID[name].durationMs; t += 50) {
        const still = sampleVividStill(name, t);
        for (const channel of ["tilt", "skew", "spin", "lean", "x", "y", "mark"] as const) expect(still[channel]).toBe(CHANNEL_REST[channel]);
        // The same faces, except that nothing turns, so the face never goes round the back.
        expect(still.eyes).toBe(eyesAt(name, t, false, false));
        expect(still.eyes).not.toBe("away");
      }
    }
    // While a colour leaves, the still berry keeps its name at strength 0, so its own short fade runs.
    const end = colourEnds("flinch")[0]!;
    expect(sampleVividStill("flinch", end + 10).status).toBe("wrong");
    expect(sampleVividStill("flinch", end + 10).colour).toBe(0);
    expect(sampleVividStill("flinch", 100).colour).toBe(1);
    expect(swapTimes("flinch")).toContain(end + VIVID_COLOUR.outMs);
  });
});

describe("round 4: gaze you can see, an eased spin, escalation, held life, soft exits", () => {
  /** Every live frame (60 a second) of a reaction at a size, the clock the berry runs on. */
  function liveFrames(name: VividReaction, sizePx?: number, untilMs = VIVID[name].durationMs) {
    const out = [];
    for (let t = 0; t <= untilMs; t += 1000 / 60) out.push({ t, ...sampleVivid(name, t, sizePx) });
    return out;
  }

  it("the eyes travel 10 to 15 percent of the body at a full look at every size (round 6), and lead the body by 80 to 150 ms", () => {
    const px = (size: number) => {
      const u = gazeUnitsAt(size);
      return ((u.face + u.pupil) * size) / 64;
    };
    for (const size of [36, 56, 96, 160]) {
      expect(px(size) / bodyPxFor(size)).toBeGreaterThanOrEqual(0.1);
      expect(px(size) / bodyPxFor(size)).toBeLessThanOrEqual(0.15);
    }
    expect(px(36)).toBeGreaterThanOrEqual(3);
    // The body sets off 80 to 150 ms after the eyes.
    expect(VIVID_GAZE.followDelayMs).toBeGreaterThanOrEqual(80);
    expect(VIVID_GAZE.followDelayMs).toBeLessThanOrEqual(150);
    // The berry writes these numbers for its size, and the stylesheet reads them.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/gazeUnitsAt\(sizePx\)/);
    expect(berry).toMatch(/--bloom-glance-lead", `\$\{VIVID_GAZE\.faceDelayMs\}ms`/);
    const motion = readFileSync(new URL("../mascot/bloom-motion.css", import.meta.url), "utf8");
    expect(motion).toMatch(/var\(--bloom-look-x\) \* var\(--bloom-gaze-face, 1\.4px\)/);
    expect(motion).toMatch(/var\(--bloom-look-x\) \* var\(--bloom-gaze-pupil, 2\.2px\)/);
  });

  it("the spin picks up, turns at one steady readable pace, and comes down as the turn settles with no late squash (round 11)", () => {
    const keys = VIVID.spin.tracks.spin!;
    const turned = (t: number) => channelAt(keys, t + FRAME_MS, 0) - channelAt(keys, t, 0);
    // Round 7: the reel turns a steady 24 degrees a frame. Ours holds 24 to 28 through the body of the turn
    // (round 4's ease peaked at 36 in the middle, which smeared the face, critic round 6).
    for (let t = 200; t <= 560; t += FRAME_MS) {
      expect(turned(t), `at ${Math.round(t)} ms`).toBeGreaterThanOrEqual(24);
      expect(turned(t), `at ${Math.round(t)} ms`).toBeLessThanOrEqual(28);
    }
    // It picks up out of the wind-up rather than starting at full speed, and slows into the overshoot.
    expect(turned(100)).toBeLessThan(18);
    expect(turned(670)).toBeLessThan(0);
    // Round 11: it is down and home within a frame of the turn settling. It used to hang and then land in a
    // 1.10/0.90 squash 170 ms after the turn had finished, which read as a second move (critic: 1130 to 1213 ms live).
    const settledAt = keys[keys.length - 1]![0];
    expect(VIVID.spin.bodyDoneMs - settledAt).toBeLessThanOrEqual(f(1));
    expect(sampleVivid("spin", VIVID.spin.bodyDoneMs).y).toBeCloseTo(0, 5);
    // From the end of the wind-up's crouch to the end, the body is its own shape but for the slow held breath:
    // never wider than it should be, and never more than 3 percent taller.
    for (let t = 340; t <= VIVID.spin.durationMs; t += 1000 / 60) {
      const s = sampleVivid("spin", t);
      expect(s.sx, `at ${Math.round(t)} ms`).toBeLessThanOrEqual(1.001);
      expect(s.sy, `at ${Math.round(t)} ms`).toBeGreaterThanOrEqual(0.999);
      expect(s.sy, `at ${Math.round(t)} ms`).toBeLessThanOrEqual(1.031);
    }
    // And the height only ever falls once it has topped out: no second lift.
    const fall = Array.from({ length: 40 }, (_, i) => sampleVivid("spin", 520 + i * (1000 / 60)).y);
    for (let i = 1; i < fall.length; i++) expect(fall[i]!).toBeLessThanOrEqual(fall[i - 1]! + 1e-9);
  });

  it("the badge turns with the face in a spin, on a large berry only", () => {
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(css).toMatch(/\.berry-vivid-badge-turn \{[^}]*transform-origin: 50% 53\.1%;[^}]*rotate: calc\(var\(--vivid-spin, 0\) \* 1deg\)/);
    expect(css).toMatch(/\[data-vivid-small\] \.berry-vivid-badge-turn \{\s*rotate: none/);
    // The badge sits inside the turning layer.
    expect(berry).toMatch(/<span className="berry-vivid-badge-turn" aria-hidden>\s*<span className="berry-vivid-badge">/);
  });

  it("a small berry's streak never turns a full turn and keeps the hop's colour and face (its rhythm is held in round 5)", () => {
    const twist = liveFrames("spin", 36);
    expect(Math.max(...twist.map((s) => Math.abs(s.spin)))).toBe(0);
    // The same green, tick and smile as the hop.
    expect(twist[0]!.status).toBe("right");
    expect(twist[0]!.eyes).toBe("arch");
  });

  it("the second poke hits harder than the first: a deeper squash (0.75, round 10), a 15 px knock, and one clean way home", () => {
    const one = liveFrames("poke", 160);
    const two = liveFrames("poke2", 160);
    // Round 10: the first poke is the reel's hit now (0.78), so the second goes to 0.75 and 1.22 wide, for two frames.
    expect(Math.min(...two.map((s) => s.sy))).toBeLessThanOrEqual(0.76);
    expect(Math.min(...two.map((s) => s.sy))).toBeGreaterThanOrEqual(0.74);
    expect(Math.max(...two.map((s) => s.sx))).toBeLessThanOrEqual(1.23);
    expect(Math.min(...two.map((s) => s.sy))).toBeLessThan(Math.min(...one.map((s) => s.sy)) - 0.02);
    const knock = (run: typeof one, size: number) => Math.max(...run.map((s) => Math.abs(s.x))) * bodyPxFor(size);
    expect(knock(two, 160)).toBeGreaterThanOrEqual(14.5);
    expect(knock(two, 160)).toBeGreaterThan(knock(one, 160) * 1.4);
    // Still further than the first on the 36 px berry, where both would otherwise sit on the 6 px floor.
    expect(knock(liveFrames("poke2", 36), 36)).toBeGreaterThan(knock(liveFrames("poke", 36), 36) + 2);
    // Round 10: no shudder. The knock goes out once and comes home once (it runs a hair past and settles), and
    // on a 160 px berry it never moves backwards by more than a pixel: the critic measured a 4.6 px jerk.
    const at60 = (name: VividReaction, size: number) => Array.from({ length: Math.ceil((VIVID[name].durationMs * 60) / 1000) + 1 }, (_, i) => ({ t: (i * 1000) / 60, ...sampleVivid(name, (i * 1000) / 60, size) }));
    const xs = at60("poke2", 160).filter((s) => s.t >= f(3)).map((s) => s.x * bodyPxFor(160));
    let turns = 0;
    for (let i = 2; i < xs.length; i++) if ((xs[i]! - xs[i - 1]!) * (xs[i - 1]! - xs[i - 2]!) < 0) turns += 1;
    expect(turns).toBeLessThanOrEqual(1);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!, `step ${i}`).toBeGreaterThan(-1);
    const leans = at60("poke2", 160).filter((s) => s.t >= f(3) && s.t <= VIVID.poke2.bodyDoneMs).map((s) => s.lean);
    for (let i = 1; i < leans.length; i++) expect(Math.abs(leans[i]! - leans[i - 1]!), `lean step ${i}`).toBeLessThan(2.5);
    // The mark lands with the face, on the frame the squash does.
    expect(sampleVivid("poke2", f(1)).eyes).toBe("grumpy");
    expect(sampleVivid("poke2", f(1)).status).toBe("huff");
  });

  it("the body answers every badge as it lands: a squash of 3.5 percent or more, and a lean toward it where the body is free", () => {
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      const spec = VIVID[name];
      let before: string | null = null;
      for (const [at, status] of spec.status) {
        const badge = STATUS_LOOK[status].badge;
        if (badge !== null && badge !== before) {
          for (const size of [160, 36]) {
            checked += 1;
            const near = liveFrames(name, size, Math.min(spec.durationMs, at + 250)).filter((s) => s.t >= at);
            const squash = Math.max(...near.filter((s) => s.t <= at + 150).map((s) => Math.abs(s.sx - 1)));
            expect(squash, `${name} at ${size} px: squash when ${status} lands`).toBeGreaterThanOrEqual(0.035);
            if (spec.badgeJolt === true) {
              // Toward the left shoulder on a large berry, toward the top right on a small one.
              const toward = size < 64 ? 1 : -1;
              expect(Math.max(...near.map((s) => s.lean * toward)), `${name} at ${size} px: lean toward the badge`).toBeGreaterThanOrEqual(2.5);
            }
          }
        }
        before = badge;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(12);
    expect(VIVID_BADGE_JOLT.doneMs).toBeLessThanOrEqual(400);
  });

  it("no held state sits dead still: a visible breath under every hold, at 160 px and at 36 px", () => {
    // Each reaction that holds a face for 300 ms or more after its body settles.
    const holds = VIVID_REACTIONS.filter((name) => {
      const spec = VIVID[name];
      // Round 11: the first poke is in again. It still hits once with no wobble, but one slow breath runs under its wince.
      return name !== "leave" && (spec.holdEnd || spec.durationMs - spec.bodyDoneMs >= 300);
    });
    expect(holds).toEqual(expect.arrayContaining(["poke", "poke2", "hint", "think", "rest", "hop", "spin"]));
    for (const name of holds) {
      const spec = VIVID[name];
      expect(spec.breath, `${name} breathes`).toBeDefined();
      const from = spec.bodyDoneMs;
      const until = spec.holdEnd ? from + 3000 : spec.durationMs;
      for (const size of [160, 36]) {
        const heights: number[] = [];
        for (let t = from; t <= until; t += 1000 / 60) heights.push(sampleVivid(name, t, size).sy);
        const px = (Math.max(...heights) - Math.min(...heights)) * bodyPxFor(size);
        // Round 11: a short hold takes the part of one slow breath it has time for, so the least is under a pixel
        // on the 36 px berry (a third of a pixel for the hop's half second). It used to take one quick whole
        // breath, which changed the 36 px berry's height by half a percent a frame.
        expect(px, `${name} at ${size} px`).toBeGreaterThanOrEqual(name === "rest" && size === 160 ? 6 : size === 160 ? 1.4 : 0.33);
        // And no held breath changes the height by more than 0.3 percent in a frame, at either size. (Not where a
        // badge's pulse is the beat, which is a small huff of the body on purpose: the second poke, and the twist
        // a small berry plays for the spin.)
        if (name === "poke2" || name === "twist" || reactionAtSize(name, size) !== name) continue;
        for (let i = 1; i < heights.length; i++) expect(Math.abs(heights[i]! - heights[i - 1]!), `${name} at ${size} px, frame ${i}`).toBeLessThanOrEqual(0.003);
      }
    }
    // The held breath only ever grows the body (an inhale), so it never squashes a settled pose.
    expect(VIVID_HOLD.depth).toBeGreaterThanOrEqual(0.02);
    // Round 11: a slow sway of about half a degree, so with the one 2 degree settle a held pose never tilts far.
    expect(VIVID_HOLD.swayDeg).toBeGreaterThanOrEqual(0.5);
    expect(VIVID_HOLD.swayDeg).toBeLessThanOrEqual(1);
    // Thinking is still breathing long after it started.
    const late = Array.from({ length: 90 }, (_, i) => sampleVivid("think", 5000 + i * 20).sy);
    expect(Math.max(...late) - Math.min(...late)).toBeGreaterThan(0.02);
  });

  it("leaving flies toward the top bar along an arc over 450 to 700 ms, never shrinking in two frames", () => {
    const run = liveFrames("leave", 160);
    const shrinkStart = run.find((s, i) => i > 0 && s.sx < run[i - 1]!.sx && s.t > 300)!.t;
    const gone = VIVID.leave.durationMs;
    expect(sampleVivid("leave", gone).opacity).toBe(0);
    expect(gone - shrinkStart).toBeGreaterThanOrEqual(450);
    expect(gone - shrinkStart).toBeLessThanOrEqual(700);
    const sxAt = (t: number) => sampleVivid("leave", t).sx;
    // Round 7: it goes somewhere. Round 11: the middle of the body rises well over a body (it shrinks about its
    // middle now, so the height drawn is the middle's own) and crosses to the left, toward the top bar's corner.
    const middle = (s: { readonly y: number; readonly sy: number }) => s.y + (s.sy - 1) * FEET_TO_MIDDLE_BW;
    const last = sampleVivid("leave", gone - 1, 160);
    expect(middle(last) * bodyPxFor(160)).toBeGreaterThanOrEqual(125);
    expect(last.x * bodyPxFor(160)).toBeLessThanOrEqual(-40);
    // An arc: half way through the flight it has done more of the climb than of the crossing.
    const half = sampleVivid("leave", (shrinkStart + gone) / 2, 160);
    expect(half.x / last.x).toBeLessThan(middle(half) / middle(last));
    // At full strength right up to its last frame: it does not fade in mid-air.
    expect(sampleVivid("leave", gone - 20).opacity).toBe(1);
    // In the top bar, where it already lives, the middle of the body rises a short 14 px.
    const small = sampleVivid("leave", gone - 1, 36);
    expect(middle(small) * bodyPxFor(36)).toBeGreaterThanOrEqual(13.5);
    expect(middle(small) * bodyPxFor(36)).toBeLessThanOrEqual(16);
    // At 30 frames a second, no frame loses more than a quarter of the size.
    for (let t = shrinkStart; t < gone; t += FRAME_MS) expect(sxAt(t) - sxAt(t + FRAME_MS), `at ${Math.round(t)} ms`).toBeLessThan(0.25);
  });

  it("dizzy keeps its own size through the whole daze", () => {
    for (const s of liveFrames("dizzy").filter((s) => s.eyes === "spiral")) {
      if (s.t < f(4) || s.t > VIVID.dizzy.bodyDoneMs) continue;
      expect(s.sx, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 3);
      expect(s.sy, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 3);
    }
  });

  it("the wave smiles with one closed-eye shape (round 11), with no open-eye frame once it has, and its hop squashes", () => {
    // Round 11: the happy arches and nothing else. It used to shut the eyes and then swap to the arches 280 ms
    // later, two closed-eye glyphs in a row for one mood (critic).
    const faces = VIVID.wave.eyes.map(([, eyes]) => eyes);
    expect(faces).toEqual(["open", "arch", null]);
    // Live, frame by frame: once the eyes smile they never show open again.
    const run = liveFrames("wave");
    const firstShut = run.findIndex((s) => s.eyes === "arch");
    expect(run.slice(firstShut).some((s) => s.eyes === "open")).toBe(false);
    // The closing hop: a crouch before it leaves and a squash when it lands.
    const hop = run.filter((s) => s.t >= VIVID.wave.durationMs - 700);
    expect(Math.min(...hop.map((s) => s.sy))).toBeLessThanOrEqual(0.93);
    const landing = hop.filter((s) => s.t > hop.find((h) => h.y > 0.1)!.t);
    expect(Math.min(...landing.map((s) => s.sy))).toBeLessThanOrEqual(0.93);
  });

  it("pop in settles smoothly: no held overshoot, and no frame drops more than 3 percent", () => {
    const run = liveFrames("arrive");
    const peakAt = run.reduce((a, b) => (b.sx > a.sx ? b : a)).t;
    const after = run.filter((s) => s.t >= peakAt);
    for (let i = 1; i < after.length; i++) expect(after[i - 1]!.sx - after[i]!.sx, `at ${Math.round(after[i]!.t)} ms`).toBeLessThan(0.03 / 2);
    // Never flat for more than two live frames on the way down.
    let flat = 0;
    let longest = 0;
    for (let i = 1; i < after.length && after[i]!.sx > 1.005; i++) {
      flat = Math.abs(after[i]!.sx - after[i - 1]!.sx) < 0.0005 ? flat + 1 : 0;
      longest = Math.max(longest, flat);
    }
    expect(longest).toBeLessThanOrEqual(2);
  });
});

describe("round 5: a twist of its own, holds that move, a body that turns, a berry that explores", () => {
  /** Every live frame (60 a second) of a reaction at a size. */
  function live(name: VividReaction, sizePx?: number, untilMs = VIVID[name].durationMs) {
    const out = [];
    for (let t = 0; t <= untilMs; t += 1000 / 60) out.push({ t, ...sampleVivid(name, t, sizePx) });
    return out;
  }
  /** How far the top of a body of this size moves when it leans by this many degrees about its feet. */
  const leanPx = (deg: number, size: number) => bodyPxFor(size) * Math.sin((Math.abs(deg) * Math.PI) / 180);

  it("at 36 px the streak twist and the hop have different rhythms: swings against a squash and hop", () => {
    const twist = live("spin", 36);
    const hop = live("hop", 36);
    // The twist (round 9): out 20 degrees, across to 20 the other way, back to 12, upright, in about 670 ms.
    // Round 8 swung 25 degrees four times in 400 ms, which strobed at 30 frames a second (critic).
    expect(Math.max(...twist.map((s) => s.lean))).toBeGreaterThanOrEqual(19);
    expect(Math.min(...twist.map((s) => s.lean))).toBeLessThanOrEqual(-19);
    const swinging = twist.filter((s) => Math.abs(s.lean) > 8);
    let flips = 0;
    for (let i = 1; i < swinging.length; i++) if (Math.sign(swinging[i]!.lean) !== Math.sign(swinging[i - 1]!.lean)) flips += 1;
    expect(flips).toBe(2);
    expect(swinging[swinging.length - 1]!.t - swinging[0]!.t).toBeLessThanOrEqual(600);
    // The top of the body moves 8 px or more each way: a size nobody misses in the top bar.
    expect(leanPx(Math.max(...twist.map((s) => s.lean)), 36)).toBeGreaterThan(8);
    // The hop: a squash to 0.80 and a 6 px hop, with the body nearly upright.
    expect(Math.min(...hop.map((s) => s.sy))).toBeLessThanOrEqual(0.805);
    expect(Math.max(...hop.map((s) => Math.abs(s.lean)))).toBeLessThan(10);
    // The twist never squashes like the hop (only the tick's 4 percent jolt), and lifts half as high.
    expect(Math.min(...twist.map((s) => s.sy))).toBeGreaterThanOrEqual(0.95);
    const twistRise = Math.max(...twist.map((s) => s.y - middleHold(s.lean).y));
    expect(twistRise * bodyPxFor(36)).toBeLessThan(Math.max(...hop.map((s) => s.y)) * bodyPxFor(36) - 2);
    // No face turned against the body and no skewed outline: the frames the critic read as a glitch are gone.
    expect(Math.max(...twist.map((s) => Math.abs(s.tilt)))).toBe(0);
    expect(Math.max(...twist.map((s) => Math.abs(s.skew)))).toBe(0);
    expect(VIVID.twist.squashes).not.toBe(true);
  });

  it("every hold has one visible secondary motion, at least the floor on the 36 px berry", () => {
    const holds = VIVID_REACTIONS.filter((name) => {
      const spec = VIVID[name];
      // Not the first poke: nothing but one slow breath moves under its wince (rounds 10 and 11).
      return name !== "leave" && name !== "poke" && (spec.holdEnd || spec.durationMs - spec.bodyDoneMs >= 300);
    });
    expect(holds).toEqual(expect.arrayContaining(["poke2", "think", "hop", "rest", "hint", "triumph", "twist", "dizzy", "spin"]));
    for (const name of holds) {
      const spec = VIVID[name];
      expect(spec.beats, `${name} has a beat`).toBeDefined();
      const until = spec.holdEnd ? spec.bodyDoneMs + 3000 : spec.durationMs;
      for (const size of [36, 160]) {
        let px = 0;
        for (let t = spec.bodyDoneMs; t <= until; t += 1000 / 60) {
          const b = holdBeatAt(name, t, size);
          px = Math.max(
            px,
            leanPx(b.lean, size),
            (Math.abs(b.eyeX) * 46 * size) / 64,
            (Math.abs(b.eyeY) * 46 * size) / 64,
            (b.mark - 1) * badgePxFor(size),
            b.squash * bodyPxFor(size),
          );
        }
        // Round 11: the hint's one beat is the 2 degree settle, which is never grown past 2 degrees, so on a
        // small berry it is what 2 degrees moves and not the usual floor.
        const floor = name === "hint" ? Math.min(VIVID_SMALL.beatFloorPx, leanPx(2, size)) : VIVID_SMALL.beatFloorPx;
        expect(px, `${name} at ${size} px`).toBeGreaterThanOrEqual(size < 64 ? floor - 0.01 : 1);
      }
    }
    // Round 11: after a landing there is one settle of 2 degrees and no more (the hop wiggled 4 degrees to
    // 1128 ms, lesson complete 3.9 degrees past 1.7 s, the hint 3.5 degrees to 1.4 s, critic). From the frame
    // the body is home to the end, at both sizes, the tilt never passes 2.7 degrees (the settle and the breath's
    // half degree of sway), and it crosses upright at most twice.
    for (const name of ["hop", "hint", "triumph", "spin", "flinch"] as const) {
      for (const size of [160, 36]) {
        const tail: number[] = [];
        for (let t = VIVID[name].bodyDoneMs; t <= VIVID[name].durationMs; t += 1000 / 60) tail.push(sampleVivid(name, t, size).lean);
        expect(Math.max(...tail.map(Math.abs)), `${name} at ${size} px`).toBeLessThanOrEqual(2.7);
        // Past half a second after it is home, only the slow sway is left: under a degree.
        const late = tail.slice(30);
        if (late.length > 0) expect(Math.max(...late.map(Math.abs)), `${name} late at ${size} px`).toBeLessThanOrEqual(1);
      }
    }
    for (const name of ["hop", "hint", "triumph"] as const) {
      const wobbles = VIVID[name].beats!.filter((b) => b.kind === "wobble");
      expect(wobbles).toHaveLength(1);
      expect(wobbles[0]).toMatchObject({ deg: 2, cycles: 1 });
    }
    expect(VIVID_SMALL.beatFloorPx).toBeGreaterThanOrEqual(1);
    // The ones the critic named, each with its own kind of beat.
    // (Round 10: the first poke has no beat. It holds still after the hit.)
    expect(VIVID.poke.beats).toBeUndefined();
    expect(VIVID_HOLD_BEAT.settle.deg).toBe(2);
    expect(VIVID.poke2.beats?.[0]?.kind).toBe("pulse");
    expect(VIVID_HOLD_BEAT.pulse.scale).toBeCloseTo(1.3, 5);
    expect(VIVID_HOLD_BEAT.pulse.cycles).toBe(2);
    expect(VIVID.think.beats?.[0]?.kind).toBe("ponder");
    // Round 6: resting looks slowly round with open eyes instead of nodding off.
    expect(VIVID.rest.beats?.[0]?.kind).toBe("look");
    // The anger marks really pulse twice in the live sample.
    const marks = live("poke2").map((s) => s.mark);
    let pulses = 0;
    for (let i = 1; i < marks.length; i++) if (marks[i - 1]! < 1.15 && marks[i]! >= 1.15) pulses += 1;
    expect(pulses).toBe(2);
    // Thinking keeps looking around long after it started.
    const late = Array.from({ length: 60 }, (_, i) => sampleVivid("think", 6000 + i * 50, 36).eyeX);
    expect((Math.max(...late) - Math.min(...late)) * 46 * (36 / 64)).toBeGreaterThan(2);
    // Rest's breath is at least 1.03 tall at the large size, and a visible pixel and a half at 36 px.
    const rest = Array.from({ length: 61 }, (_, i) => sampleVivid("rest", 500 + i * 50).sy);
    expect(Math.max(...rest) - Math.min(...rest)).toBeGreaterThanOrEqual(0.03);
    // None of it under reduced motion.
    for (const name of holds) for (let t = 0; t <= VIVID[name].durationMs; t += 100) expect(sampleVividStill(name, t).mark).toBe(1);
  });

  it("the spin turns the body too: a 12 degree lean into the turn, a body that keeps its shape, with the face on the whole way", () => {
    const run = live("spin");
    const turning = run.filter((s) => s.t >= 330 && s.t <= 540);
    // Lean into the turn of about 12 degrees (round 4: 5.6; rounds 5 to 10: 15, which with the turn's own
    // overshoot put the eyes 23 degrees past upright as it stopped, critic).
    expect(Math.max(...turning.map((s) => s.lean))).toBeGreaterThanOrEqual(11.5);
    expect(Math.max(...run.map((s) => s.lean))).toBeLessThanOrEqual(12.5);
    // As the turn stops, the face is never more than 12 degrees past upright, lean and all.
    for (const s of run.filter((s) => s.t >= 640)) expect(Math.abs(s.lean + (s.spin > 180 ? s.spin - 360 : s.spin)), `at ${Math.round(s.t)} ms`).toBeLessThanOrEqual(12);
    // Round 9: the body is its own shape all through the turn (round 8 held it 1.08 by 0.94, and the outline wobbled, critic).
    for (const s of turning) {
      expect(s.sx, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 2);
      expect(s.sy, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 2);
    }
    // Round 6: the face turns flat with the body and is never hidden (round 5 showed a plain ball for seven frames, critic).
    for (const name of ["spin", "triumph"] as const) {
      for (const s of live(name)) expect(s.eyes, `${name} at ${Math.round(s.t)} ms`).not.toBe("away");
      for (const s of live(name, 36)) expect(s.eyes).not.toBe("away");
      for (let t = 0; t <= VIVID[name].durationMs; t += 33) expect(sampleVividStill(name, t).eyes).not.toBe("away");
    }
    // Round 11: open eyes in the middle of the turn, the smile once it is upright.
    expect(sampleVivid("spin", 450).eyes).toBe("open");
    expect(sampleVivid("spin", 700).eyes).toBe("arch");
  });

  it("at 36 px the gaze moves the eyes 6.5 units like every size, with a 2 degree lean, and dizzy shows its spiral face and sways as a large berry does", () => {
    const small = gazeUnitsAt(36);
    expect(small.pupil + small.face).toBeCloseTo(VIVID_GAZE.travelUnits, 5);
    expect(((small.face + small.pupil) * 36) / 64).toBeGreaterThanOrEqual(3.5);
    expect(VIVID_GAZE.leanDeg).toBe(2);
    expect(gazeUnitsAt(160).face + gazeUnitsAt(160).pupil).toBeCloseTo(VIVID_GAZE.travelUnits, 5);
    // Round 10: up and down the eyes go about 6 px on a 160 px berry (they went 14 up and 10 down, onto the mouth line, critic).
    const tall = gazeUnitsAt(160);
    const upPx = ((tall.faceY + tall.pupilY) * 160) / 64;
    expect(upPx).toBeGreaterThanOrEqual(5);
    expect(upPx).toBeLessThanOrEqual(6.5);
    expect(upPx * VIVID_GAZE.downScale).toBeLessThan(upPx);
    const berrySource = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berrySource).toMatch(/--bloom-gaze-face-y", `\$\{units\.faceY\.toFixed\(3\)\}px`/);
    expect(berrySource).toMatch(/--bloom-gaze-pupil-y", `\$\{units\.pupilY\.toFixed\(3\)\}px`/);
    // Dizzy at 36 px: the spiral face, as on a large berry (round 9; crosses until round 8). Round 11: the same
    // small sway as a large berry (it swayed 10 degrees, 15.6 at the eyes, critic).
    const dizzy = live("dizzy", 36);
    expect(dizzy.some((s) => s.eyes === "spiral")).toBe(true);
    expect(dizzy.some((s) => s.eyes === "cross")).toBe(false);
    expect(live("dizzy", 160).some((s) => s.eyes === "spiral")).toBe(true);
    expect(Math.max(...dizzy.map((s) => s.lean))).toBeLessThanOrEqual(2.4);
    expect(Math.max(...dizzy.map((s) => s.lean))).toBeGreaterThanOrEqual(2);
    expect(sampleVividStill("dizzy", 1000, 36).eyes).toBe("spiral");
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    expect(mark).toMatch(/className="bb-eye-cross"/);
  });

  it("the large hop rises 30 to 35 px with a three-frame crouch and a three-frame landing; the 36 px hop stays 6 px", () => {
    const rise = Math.max(...live("hop", 160).map((s) => s.y)) * bodyPxFor(160);
    expect(rise).toBeGreaterThanOrEqual(30);
    expect(rise).toBeLessThanOrEqual(35);
    // More than the poke's knock.
    expect(rise).toBeGreaterThan(Math.max(...live("poke", 160).map((s) => Math.abs(s.x))) * bodyPxFor(160));
    for (const n of [1, 2, 3]) {
      const s = sampleVivid("hop", f(n));
      expect(s.sx, `crouch frame ${n}`).toBeGreaterThanOrEqual(1.05);
      expect(s.y).toBe(0);
    }
    for (const n of [14, 15, 16]) expect(sampleVivid("hop", f(n)).sy, `landing frame ${n}`).toBeLessThanOrEqual(0.94);
    expect(Math.max(...live("hop", 36).map((s) => s.y)) * bodyPxFor(36)).toBeCloseTo(6, 1);
  });

  it("leave goes up toward the bar, the arm swings the reel's 20 degrees (wider at 36 px), and lesson complete crouches to the launch", () => {
    expect(sampleVivid("leave", VIVID.leave.durationMs, 36).y * bodyPxFor(36)).toBeGreaterThanOrEqual(5.95);
    const swing = live("wave").filter((s) => s.hand === 1 && s.t < 1300).map((s) => s.handDeg);
    expect(Math.max(...swing) - Math.min(...swing)).toBeGreaterThanOrEqual(19.5);
    const small = live("wave", 36).filter((s) => s.hand === 1 && s.t < 1300).map((s) => s.handDeg);
    expect(Math.max(...small) - Math.min(...small)).toBeGreaterThanOrEqual(35);
    // Crouched on the frame before the launch stretch, and the landing as deep as the crouch.
    expect(sampleVivid("triumph", f(8)).sy).toBeLessThanOrEqual(0.9);
    expect(sampleVivid("triumph", f(9)).sy).toBeGreaterThan(1.1);
    expect(sampleVivid("triumph", f(26)).sx).toBeGreaterThanOrEqual(1.149);
    // Live at 60 a second it is still at least 1.14 on the frames either side.
    expect(Math.max(...live("triumph").filter((s) => s.t > f(24)).map((s) => s.sx))).toBeGreaterThanOrEqual(1.14);
  });

  it("explores the page: real places, something new first, an uneven rhythm", () => {
    const names = VIVID_EXPLORE.places.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["question", "options", "check", "progress", "tray"]));
    // Uneven: the gap and the hold are each rolled across a wide range (round 6: 1.5 to 3 s, held 0.4 to 1.2 s).
    expect(VIVID_EXPLORE.gapMaxMs / VIVID_EXPLORE.gapMinMs).toBeGreaterThanOrEqual(2);
    expect(VIVID_EXPLORE.holdMaxMs / VIVID_EXPLORE.holdMs).toBeGreaterThanOrEqual(2);
    // Round 7: a look is held 0.4 to 2.5 s, and after a reaction the first look comes within a second and a half.
    expect(VIVID_EXPLORE.holdMs).toBe(400);
    expect(VIVID_EXPLORE.holdMaxMs).toBe(2500);
    expect(VIVID_EXPLORE.gapMaxMs).toBeLessThanOrEqual(1500);
    // Something new on the page is looked at first.
    const c = (place: string, seen: boolean, weight = 1) => ({ place, seen, weight });
    expect(pickExplore([c("question", true), c("tray", false)], 0, null)).toBe(1);
    // Never the same kind twice running when there is another, and the weights decide the rest.
    for (let r = 0; r < 1; r += 0.05) expect(pickExplore([c("question", true), c("options", true)], r, "question")).toBe(1);
    expect(pickExplore([c("question", true, 3), c("progress", true, 1)], 0.1, null)).toBe(0);
    expect(pickExplore([c("question", true, 3), c("progress", true, 1)], 0.9, null)).toBe(1);
    expect(pickExplore([], 0.5, null)).toBe(-1);
    // The eyes carry it: the body follows only a few degrees, a couple of pixels at 36 px.
    expect(leanPx(VIVID_GAZE.leanDeg, 36)).toBeLessThan(3);
  });

  it("anticipates the student: eyes to a pointed option, to Check after a pick, a lean in when Check is pressed, still while typing", () => {
    expect(VIVID_EXPLORE.pickToCheckMs).toBeLessThanOrEqual(400);
    expect(VIVID_EXPLORE.leanInDeg).toBeGreaterThanOrEqual(2);
    expect(VIVID_EXPLORE.leanInDeg).toBeLessThanOrEqual(4);
    expect(leanInAt(0)).toBe(0);
    expect(leanInAt(VIVID_EXPLORE.leanInMs)).toBe(1);
    expect(leanInAt(VIVID_EXPLORE.leanInMaxMs)).toBe(0);
    expect(VIVID_EXPLORE.quietMs).toBeGreaterThanOrEqual(2000);
    expect(VIVID_EXPLORE.quietOn).toMatch(/textarea/);
    expect(VIVID_EXPLORE.quietOn).toMatch(/canvas/);
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    // The listeners: pointing, pressing, picking, typing, all passive, all removed again.
    for (const event of ["pointerover", "pointerdown", "click", "keydown"]) {
      expect(berry).toMatch(new RegExp(`document\\.addEventListener\\("${event}"`));
      expect(berry).toMatch(new RegExp(`document\\.removeEventListener\\("${event}"`));
    }
    // Quiet takes the berry out of the free state, so its eyes come home and it holds still.
    expect(berry).toMatch(/const free = [^;]*!quiet;/);
    // The lean in ends when the grade's reaction starts.
    expect(berry).toMatch(/if \(run !== null\) leanInSince = null;/);
  });

  it("says hello once per screen per visit, a short wave that reads at 36 px; the big wave stays once a day", () => {
    const hello = VIVID.hello;
    // Round 10: the arm grows out over five frames (it popped in three), so the whole hello is two frames longer.
    expect(hello.durationMs).toBeLessThanOrEqual(1270);
    const grow = [1, 2, 3, 4, 5].map((frame) => sampleVivid("hello", f(frame)).hand);
    expect(grow[0]).toBeGreaterThan(0);
    expect(grow[0]).toBeLessThanOrEqual(0.25);
    expect(grow[1]).toBeLessThanOrEqual(0.55);
    expect(grow[2]).toBeLessThan(0.9);
    expect(grow[4]).toBe(1);
    const run = live("hello", 36);
    const arm = run.filter((s) => s.hand === 1).map((s) => s.handDeg);
    expect(Math.max(...arm) - Math.min(...arm)).toBeGreaterThanOrEqual(35);
    // Round 7: eyes open for the first two strokes, looking at its own hand; the smile only on the last.
    expect(run[0]!.eyes).toBe("open");
    const strokes = run.filter((s) => s.hand === 1);
    const openShare = strokes.filter((s) => s.eyes === "open").length / strokes.length;
    expect(openShare).toBeGreaterThan(0.5);
    expect(strokes.some((s) => s.eyes === "arch")).toBe(true);
    expect(sampleVivid("hello", 300).eyeX).toBeGreaterThan(0.05);
    // Round 9: a small lean with each stroke, 2 degrees, so the body stays on its spot (it rocked 4 and sheared, and its width wobbled).
    expect(Math.max(...run.map((s) => s.lean))).toBeGreaterThanOrEqual(1.5);
    expect(Math.max(...run.map((s) => Math.abs(s.lean)))).toBeLessThanOrEqual(2.5);
    expect(Math.max(...run.map((s) => Math.abs(s.skew)))).toBe(0);
    // No duck and no hop: it never holds up the screen.
    expect(Math.min(...run.map((s) => s.y))).toBe(0);
    expect(vividForEvent("screenOpen")).toBe("hello");
    expect(vividForEvent("firstOpenToday")).toBe("wave");
    // One per screen: the key ignores the address's options.
    expect(helloScreenKey("#/app/lesson/u1?beat=3")).toBe("#/app/lesson/u1");
    expect(needsHello(["#/app/lesson/u1"], "#/app/lesson/u1")).toBe(false);
    expect(needsHello(["#/app/home"], "#/app/lesson/u1")).toBe(true);
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/if \(free && claimHello\(\)\) startVivid\("hello", false\)/);
  });

  it("open eyes are the default: a happy game berry keeps its eyes open between reactions", () => {
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.berry-origin:not\(\[data-eyes\]\):not\(#boot \.berry-origin\) \.berry-stack \.bb-eyes\[data-mood="happy"\] \.bb-eye-open \{\s*opacity: 1/);
  });
});

describe("round 6: the reel's eyes, eyes that explore in the open, a real arm, no faceless frames", () => {
  const BODY = 2 * VIVID_FACE.body.r;

  it("the game berry's eyes: the reel's tall capsules, made larger and wider at the owner's word, every size inside the face", () => {
    // The owner: "much larger and a bit wider" than the reel-sized eye. That outranks the reel's 7 by 19 percent.
    const base = VIVID_FACE.reelSized;
    // Round 8: the widest size is the default at every size, widened again to 9.6 by 14.8: width over height 0.65,
    // a wider shape than the reel's 0.58 and not only a bigger one (round 7's 0.55 was the reel's pill, larger).
    expect(VIVID_FACE.size).toBe("xlarge");
    const chosen = eyeGeometry();
    expect(chosen.w).toBeCloseTo(9.6, 5);
    expect(chosen.h).toBeCloseTo(14.8, 5);
    expect(chosen.w / chosen.h).toBeGreaterThanOrEqual(0.63);
    expect(chosen.w / chosen.h).toBeLessThanOrEqual(0.7);
    // Solid at 36 px: each eye is at least 4 px across there, and the gap between them at least 4 px.
    expect((chosen.w * 36) / 64).toBeGreaterThanOrEqual(4);
    expect(((chosen.R - chosen.L - chosen.w) * 36) / 64).toBeGreaterThanOrEqual(4);
    for (const size of ["medium", "large", "xlarge"] as const) {
      const g = eyeGeometry(size);
      expect(g.h / base.eyeH, size).toBeGreaterThanOrEqual(1.4);
      expect(g.h / base.eyeH, size).toBeLessThanOrEqual(1.85);
      expect(g.w / base.eyeW, size).toBeGreaterThanOrEqual(1.2);
      // Still tall rounded capsules, clearly taller than wide.
      expect(g.h / g.w, size).toBeGreaterThanOrEqual(1.5);
      // Centred on the face.
      expect((g.L + g.R) / 2).toBe(VIVID_FACE.body.cx);
      // Below the crown (its lobes end about 22.5 units down) and above the smile, even with the eyes' own share of a look down.
      expect(g.Y - g.h / 2, size).toBeGreaterThan(23);
      expect(g.Y + g.h / 2 + VIVID_GAZE.pupilUnits * VIVID_GAZE.downScale, size).toBeLessThan(VIVID_FACE.mouthTop);
      // Inside the body at a full look sideways or up.
      const edgeX = g.L - g.w / 2 - VIVID_GAZE.travelUnits;
      const topY = g.Y - g.h / 2;
      expect(Math.hypot(edgeX - VIVID_FACE.body.cx, topY - VIVID_FACE.body.cy), size).toBeLessThan(VIVID_FACE.body.r - 1);
      expect(g.Y - g.h / 2 - VIVID_GAZE.travelUnits, size).toBeGreaterThan(VIVID_FACE.body.cy - VIVID_FACE.body.r + 2);
      // The two dizzy spirals never touch, at either cut: each reaches its radius and half its line from its centre.
      expect(g.R - g.L, size).toBeGreaterThan(2 * VIVID_FACE.spiral.radius + VIVID_FACE.spiral.stroke + 3);
    }
    // The small cut is wider since round 10 (so its line can be 1.2 px at 36 px). It is sized for the eyes a game
    // berry wears; the two narrower sizes are only ever drawn in the gallery's side by side, at 64 px and up.
    expect(eyeGeometry().R - eyeGeometry().L).toBeGreaterThan(2 * VIVID_FACE.spiral.small.ring + VIVID_FACE.spiral.small.stroke + 3);
    // The bigger eyes still read as the reel's: they sit close (about a third of the width apart, one eye's width between them) and a little high of the middle.
    const big = eyeGeometry();
    // (Round 8: the wider eye moves the centres to 38 percent of the width apart, with most of an eye's width still between them.)
    expect((big.R - big.L) / BODY).toBeLessThanOrEqual(0.39);
    expect(big.R - big.L - big.w).toBeGreaterThanOrEqual(big.w * 0.8);
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    // A capsule: a rectangle whose corners are half its width, so the ends are fully round.
    expect(mark).toMatch(/<rect x=\{cx - w \/ 2\} y=\{Y - h \/ 2\} width=\{w\} height=\{h\} rx=\{w \/ 2\}/);
    // Round 11 (the owner: "a little reflection in his eyes", a brown and orange gradient, to match the berry
    // on the site; then, of a first try with an iris and a pupil, "looks wrong"): one solid pill, dark for
    // most of its height with a warm glow along the bottom edge, and a white glint top left, never centred.
    const look = VIVID_FACE.eye;
    expect(mark).toMatch(/fill=\{`url\(#\$\{irisId\}\)`\}/);
    expect(mark).not.toMatch(/bb-eye-core/);
    expect(mark).toMatch(/className="bb-eye-glint"/);
    expect(look.stops[0]![0]).toBe(0);
    expect(look.stops[look.stops.length - 1]![0]).toBe(1);
    // Dark to at least 60 percent of the way down: the warm part is the lower third or so.
    expect(look.glowFrom).toBeGreaterThanOrEqual(0.6);
    expect(look.stops.find(([at]) => at === look.glowFrom)).toBeDefined();
    // The glint: up and to the left, clear of the middle, inside the pill, and 1.5 px or more across at 36 px.
    expect(look.glintLeft).toBeGreaterThanOrEqual(0.12);
    expect(look.glintUp).toBeGreaterThanOrEqual(0.15);
    expect(look.glintLeft + look.glintR).toBeLessThan(0.5);
    expect((big.w * look.glintR * 2 * 36) / 64).toBeGreaterThanOrEqual(1.5);
    // The second glint is lower right at about a third of the size.
    expect(look.glint2R / look.glintR).toBeGreaterThan(0.25);
    expect(look.glint2R / look.glintR).toBeLessThan(0.4);
    expect(look.glint2Right).toBeGreaterThan(0);
    expect(look.glint2Down).toBeGreaterThan(0);
    const vividCss = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    // The glints stay with the light while the pill looks around, and under 48 px the eye is the plain pill and one glint.
    expect(vividCss).toMatch(/svg\[data-face="reel"\] \.bb-eye-open > \.bb-eye-glint \{\s*translate: none;/);
    expect(vividCss).toMatch(/\.berry-origin\[data-eye-plain\] \.berry-stack svg\[data-face="reel"\] \.bb-eye-open > rect \{\s*fill: #0b0b14;/);
    expect(vividCss).toMatch(/\[data-eye-plain\] \.berry-stack svg\[data-face="reel"\] \.bb-eye-open > \.bb-eye-glint--small \{\s*display: none;/);
    expect(look.plainBelowPx).toBe(48);
    const berrySrc = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berrySrc).toMatch(/data-eye-plain=\{sizePx < VIVID_FACE\.eye\.plainBelowPx \? "" : undefined\}/);
    // Every eye shape and the blink's dash are built from the chosen size on the same two centres.
    expect(mark).toMatch(/const \{ L, R, Y, w, h, k \} = eyeGeometry\(size\)/);
    for (const name of ["bb-eye-dash", "bb-eye-shut", "bb-eye-squeeze", "bb-eye-grumpy", "bb-eye-spiral", "bb-eye-cross"]) expect(mark).toMatch(new RegExp(`className="${name}"`));
    // The boot loader keeps its classic face; every other game berry draws the reel's.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/face=\{onBoot \? "classic" : "reel"\}/);
    expect(mark).toMatch(/const reel = vivid && face === "reel";/);
  });

  it("a look moves the eyes 10 to 15 percent of the body, the same in all four directions, with the eyes open", () => {
    const travel = (look: { x: number; y: number }) => Math.hypot(look.x, look.y) * VIVID_GAZE.travelUnits;
    const dirs: [GazeDirection, number, number][] = [["left", -300, 0], ["right", 300, 0], ["up", 0, -300], ["down", 0, 300], ["right", 200, 200]];
    for (const [dir, dx, dy] of dirs) {
      const look = gazeToward(dx, dy)!;
      expect(directionOf(look)).toBe(dir);
      expect(travel(look) / BODY, `${dir}`).toBeGreaterThanOrEqual(0.1);
      expect(travel(look) / BODY, `${dir}`).toBeLessThanOrEqual(0.15);
    }
    // A look down never lands the eyes on the smile: the eye's foot stays above the mouth's ends.
    // The eyes move against the smile only by their own share, less than the gap between an eye's foot and the smile.
    for (const size of ["medium", "large", "xlarge"] as const) {
      const g = eyeGeometry(size);
      expect(VIVID_GAZE.pupilUnits * VIVID_GAZE.downScale, size).toBeLessThan(VIVID_FACE.mouthTop - (g.Y + g.h / 2));
    }
    // The move is a saccade: 60 to 100 ms, and the stylesheet reads it from the berry.
    expect(VIVID_GAZE.moveMs).toBeGreaterThanOrEqual(60);
    expect(VIVID_GAZE.moveMs).toBeLessThanOrEqual(100);
    expect(VIVID_EXPLORE.moveMs).toBe(VIVID_GAZE.moveMs);
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/--bloom-glance-move", `\$\{VIVID_GAZE\.moveMs\}ms`/);
    expect(berry).toMatch(/--bloom-gaze-pupil-y/);
    const motion = readFileSync(new URL("../mascot/bloom-motion.css", import.meta.url), "utf8");
    expect(motion).toMatch(/var\(--bloom-look-y\) \* var\(--bloom-gaze-pupil-y, 1\.6px\)/);
    // The body follows 80 to 150 ms later with 3 to 6 degrees and 1 to 2 px.
    expect(gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs)).toBe(0);
    expect(gazeBody(1, 56).leanDeg).toBeGreaterThanOrEqual(1.5);
    expect(gazeBody(1, 56).leanDeg).toBeLessThanOrEqual(2.5);
    expect(Math.abs(gazeBody(0, 56, -1).yPx)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(gazeBody(0, 56, -1).yPx)).toBeLessThanOrEqual(2);
  });

  /**
   * Ten minutes of the live berry's two clocks on the lesson screen the critic
   * measured: the berry at the left of the column, the options and Check to
   * its right and below, the progress bar up and to the right. Run exactly as
   * Berry.tsx runs them, 60 frames a second.
   */
  function simulate(minutes: number, seed?: number) {
    const places = [
      { name: "options", look: gazeToward(236, 314)!, weight: 3 },
      { name: "check", look: gazeToward(16, 514)!, weight: 1.5 },
      { name: "progress", look: gazeToward(263, -110)!, weight: 1.5 },
    ];
    let last: string | null = null;
    const choose = (roll: number, recent: readonly GazeOctant[]): LookTarget | null => {
      const found = places.map((p) => ({ ...p, dir: octantOf(p.look), kind: "place" as const }));
      const all = [...found, ...asideCandidates(found.map((p) => p.dir), recent).map((a) => ({ name: `aside-${a.dir}`, look: a.look, weight: VIVID_EXPLORE.asideWeight, dir: a.dir, kind: "aside" as const }))];
      const i = pickExplore(all.map((c) => ({ place: c.name, weight: c.weight, seen: true, dir: c.dir })), roll, last, recent);
      const c = all[i]!;
      last = c.name;
      return { ...c.look, kind: c.kind, label: c.name };
    };
    let explore = seed === undefined ? startExplore(0) : startExplore(0, seed);
    let blink = startBlink(0);
    const looks: { t: number; x: number; y: number; kind: string; label: string; heldMs: number; blink: boolean; chained: boolean }[] = [];
    const lids: VividLid[] = [];
    const blinkStarts: number[] = [];
    const until = minutes * 60000;
    let prevLid: VividLid = "open";
    // How long the eyes sit on the student in all, and the longest single stay.
    let homeMs = 0;
    let homeRun = 0;
    let longestHome = 0;
    const step = 1000 / 60;
    for (let now = 0; now <= until; now += step) {
      const next = stepExplore(explore, now, true, choose);
      if (next !== explore) {
        // The eyes moved: the look they were on (if any) is over.
        const open = looks[looks.length - 1];
        if (open !== undefined && open.heldMs < 0) open.heldMs = now - open.t - VIVID_EXPLORE.moveMs;
        if (next.looks !== explore.looks) {
          looks.push({ t: now, x: next.x, y: next.y, kind: next.kind, label: next.label, heldMs: -1, blink: next.blink, chained: next.chained !== explore.chained });
          if (next.blink) blink = blinkNow(blink, now);
        }
      }
      explore = next;
      if (explore.x === 0 && explore.y === 0) {
        homeMs += step;
        homeRun += step;
        longestHome = Math.max(longestHome, homeRun);
      } else homeRun = 0;
      const stepped = stepBlink(blink, now, true);
      blink = stepped.clock;
      if (stepped.lid !== "open" && prevLid === "open") blinkStarts.push(now);
      prevLid = stepped.lid;
      lids.push(stepped.lid);
    }
    return { looks: looks.filter((l) => l.heldMs >= 0), lids, blinkStarts, until, homeMs, longestHome };
  }

  it("explores on its own (round 8): no fixed order, three looks in four chained, holds of 0.4 to 2.5 s, all eight directions, real places", () => {
    const { looks, until, homeMs, longestHome } = simulate(10);
    // Three looks in four go straight on from another look instead of from the student (a half, in round 7).
    const chained = looks.filter((l) => l.chained).length / looks.length;
    expect(chained).toBeGreaterThan(0.65);
    expect(chained).toBeLessThan(0.85);
    // Every hold is 0.4 to 2.5 s (a live frame of slack), short ones commoner, long ones present.
    for (const look of looks) {
      expect(look.heldMs).toBeGreaterThanOrEqual(VIVID_EXPLORE.holdMs - 1);
      expect(look.heldMs).toBeLessThanOrEqual(VIVID_EXPLORE.holdMaxMs + 1000 / 60 + 1);
    }
    expect(looks.filter((l) => l.heldMs < 900).length).toBeGreaterThan(looks.length * 0.3);
    expect(looks.filter((l) => l.heldMs > 1800).length).toBeGreaterThan(looks.length * 0.08);
    expect(lookHoldMs(0)).toBe(400);
    expect(lookHoldMs(1)).toBe(2500);
    // The eyes are on the student for a third of the time or so, not the 60 percent round 6 measured, and never for long.
    // (Round 8: about a fifth of the time, now that fewer looks come home.)
    expect(homeMs / until).toBeGreaterThan(0.08);
    expect(homeMs / until).toBeLessThan(0.3);
    expect(longestHome).toBeLessThanOrEqual(VIVID_EXPLORE.homeMaxMs + VIVID_EXPLORE.gapMaxMs);
    // All eight directions, though every real place on this screen is right of the berry or below it, and all within the first minute.
    expect(new Set(looks.map((l) => octantOf(l))).size).toBe(8);
    expect(new Set(looks.filter((l) => l.t < 60000).map((l) => octantOf(l))).size).toBe(8);
    expect([...GAZE_OCTANTS].sort()).toEqual(["down", "down-left", "down-right", "left", "right", "up", "up-left", "up-right"]);
    expect(octantOf({ x: 1, y: 0 })).toBe("right");
    expect(octantOf({ x: -0.7, y: -0.7 })).toBe("up-left");
    expect(octantOf(gazeToward(100, 100)!)).toBe("down-right");
    // A good share of the looks are at real things on the page: the options, Check, the progress bar.
    const real = looks.filter((l) => l.kind === "place");
    expect(real.length).toBeGreaterThan(looks.length * 0.3);
    expect(new Set(real.map((l) => l.label))).toEqual(new Set(["options", "check", "progress"]));
    // No fixed sequence. Round 6 repeated the same 4 or 8 looks every 10 s: here no stretch of 40 looks
    // repeats on any period up to 12, and never the same direction twice running.
    const order = looks.map((l) => l.label);
    for (let start = 0; start + 40 <= Math.min(order.length, 200); start += 20) {
      for (let period = 1; period <= 12; period++) {
        let same = 0;
        for (let i = start + period; i < start + 40; i++) if (order[i] === order[i - period]) same += 1;
        expect(same / (40 - period), `period ${period} from look ${start}`).toBeLessThan(0.6);
      }
    }
    for (let i = 1; i < looks.length; i++) expect(octantOf(looks[i]!) === octantOf(looks[i - 1]!), `look ${i}`).toBe(false);
    // And another starting number gives another minute: the live berry starts from a new one each time.
    const other = simulate(1, 12345).looks.map((l) => l.label).slice(0, 12);
    expect(other).not.toEqual(order.slice(0, 12));
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/startExplore\(now, \(Math\.random\(\) \* 4294967296\) >>> 0\)/);
    // The pointer is one place among the others, not the only thing looked at while it moves.
    expect(berry).toMatch(/place: "pointer", weight: VIVID_EXPLORE\.pointerWeight/);
    // A look the student caused is held, then the schedule carries on from it (to another look or home).
    const cued = cueExplore(startExplore(0), 100, { x: 0.5, y: 0.5 }, "options");
    expect(cued.nextAt).toBe(100 + VIVID_EXPLORE.moveMs + VIVID_EXPLORE.cueHoldMs);
    expect(cued.kind).toBe("cue");
  });

  it("the body is never a statue: a breath of 2.5 percent (round 8) about every 3.6 s and a slow drift, off under every reduced motion switch", () => {
    expect(VIVID_LIFE.breathMs).toBeGreaterThanOrEqual(3000);
    expect(VIVID_LIFE.breathMs).toBeLessThanOrEqual(4000);
    expect(VIVID_LIFE.breath).toBeCloseTo(0.025, 5);
    expect(VIVID_LIFE.driftDeg).toBeLessThan(1);
    // On the 36 px berry the breath still moves the top of the body most of a pixel.
    expect(VIVID_LIFE.breathSmall * 2 * bodyPxFor(36)).toBeGreaterThanOrEqual(1.2);
    // The breath: taller and narrower, then shorter and wider, the same amount each way, and the drift under it.
    // (Round 8: no breath is exactly the table's depth or length any more, so these are read off a minute of it.)
    const minute = Array.from({ length: 1200 }, (_, i) => lifeAt(i * 50, false));
    const deepest = Math.max(...minute.map((l) => l.sy)) - 1;
    expect(deepest).toBeGreaterThanOrEqual(VIVID_LIFE.breath);
    expect(deepest).toBeLessThanOrEqual(VIVID_LIFE.breath * (1 + VIVID_LIFE.depthVary) + 1e-9);
    expect(1 - Math.min(...minute.map((l) => l.sy))).toBeGreaterThanOrEqual(VIVID_LIFE.breath);
    // Taller means narrower by half as much, on every frame.
    for (const l of minute) expect(1 - l.sx).toBeCloseTo((l.sy - 1) / 2, 9);
    const smallDeepest = Math.max(...Array.from({ length: 1200 }, (_, i) => lifeAt(i * 50, true).sy)) - 1;
    expect(smallDeepest).toBeGreaterThanOrEqual(VIVID_LIFE.breathSmall);
    expect(lifeAt(VIVID_LIFE.driftMs / 4, false).deg).toBeCloseTo(VIVID_LIFE.driftDeg, 5);
    expect(lifeAt(0, false)).toEqual({ sx: 1, sy: 1, deg: 0 });
    // It is never still for a second: inside any one second the top of the 160 px body travels a visible part of a pixel, or the lean changes.
    for (let from = 0; from < 60000; from += 500) {
      const heights: number[] = [];
      const leans: number[] = [];
      for (let t = from; t <= from + 1000; t += 50) {
        heights.push(lifeAt(t, false).sy * bodyPxFor(160));
        leans.push(lifeAt(t, false).deg);
      }
      const travelled = Math.max(...heights) - Math.min(...heights) + (Math.max(...leans) - Math.min(...leans));
      expect(travelled, `from ${from} ms`).toBeGreaterThan(0.3);
    }
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    // The loop writes it on the layer inside the berry, never on the boot loader's berry. Round 11: on every
    // frame (twenty times a second moved the body a quarter of a percent at each write, and a late frame two or
    // three times that: the pops the critic measured), and one write never moves it more than a quarter of a percent.
    expect(VIVID_LIFE.stepMs).toBe(0);
    expect(VIVID_LIFE.maxStep).toBeLessThanOrEqual(0.003);
    expect(berry).toMatch(/lifeSy = near\(lifeSy, 1 \+ \(life\.sy - 1\) \* ease, VIVID_LIFE\.maxStep\)/);
    // At 60 frames a second the breath itself never changes the height by more than 0.3 percent a frame, at either size.
    for (const small of [false, true]) {
      for (let t = 0; t < 60000; t += 1000 / 60) expect(Math.abs(lifeAt(t + 1000 / 60, small).sy - lifeAt(t, small).sy)).toBeLessThanOrEqual(0.003);
    }
    expect(berry).toMatch(/const lifeLayer = onLoader \? null : /);
    expect(berry).toMatch(/else if \(!underBoot && now - lifeWrittenAt >= VIVID_LIFE\.stepMs\)/);
    // Round 10: it eases in from rest, so a berry never starts part way through a breath.
    expect(VIVID_LIFE.easeInMs).toBeGreaterThanOrEqual(400);
    expect(berry).toMatch(/\(now - lifeSince\) \/ VIVID_LIFE\.easeInMs/);
    expect(berry).toMatch(/const text = `rotate\(\$\{lifeDeg\.toFixed\(2\)\}deg\) scale\(/);
    expect(berry).toMatch(/lifeLayer\.style\.transform = text;/);
    // It pivots at the feet.
    expect(css).toMatch(/\.berry-origin:not\(#boot \.berry-origin\) \.berry-stack \{\s*transform-origin: 50% 89%/);
    // Off with motion reduced: the app's switch clears it in the loop, the loop does not run at all under the
    // system setting or the gallery's switch, and the stylesheet holds the layer still under all three.
    expect(berry).toMatch(/if \(appStill\) \{\s*if \(lifeShown\) \{\s*lifeShown = false;[\s\S]{0,160}?lifeLayer\.style\.removeProperty\("transform"\)/);
    expect(css).toMatch(/\.berry-origin\[data-motion="still"\] \.berry-stack,\s*html\[data-motion="reduced"\] \.berry-origin \.berry-stack \{\s*transform: none !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.berry-origin \.berry-stack \{\s*transform: none !important/);
    // Round 10: after its one hit the poke has no wobble on purpose (the jiggle that ran here read as a buzz, critic).
    expect(VIVID.poke.beats).toBeUndefined();
  });

  it("blinks 12 to 18 times a minute, each 2 to 3 frames shut-ish, with the odd double, and separate from the looks", () => {
    const { looks, lids, blinkStarts, until } = simulate(10);
    const perMinute = blinkStarts.length / (until / 60000);
    expect(perMinute).toBeGreaterThanOrEqual(12);
    expect(perMinute).toBeLessThanOrEqual(18);
    // Every closure is 70 to 100 ms from first squashed frame to open: never the 175 to 560 ms round 5 showed.
    let run = 0;
    let longest = 0;
    for (const lid of lids) {
      run = lid === "open" ? 0 : run + 1000 / 60;
      longest = Math.max(longest, run);
    }
    // (Counted in live frames, so allow the one frame the 60 a second clock can straddle.)
    // Round 8: most are the quick blink (67 ms), and now and then one is a slow blink of 150 to 250 ms. Never longer.
    expect(longest).toBeLessThanOrEqual(VIVID_BLINK.slowMaxMs + 1000 / 60 + 1);
    const lengths: number[] = [];
    let length = 0;
    for (const lid of lids) {
      if (lid !== "open") length += 1000 / 60;
      else if (length > 0) {
        lengths.push(length);
        length = 0;
      }
    }
    const quick = lengths.filter((ms) => ms <= VIVID_BLINK.closeMs + 1000 / 60 + 1).length;
    const slow = lengths.filter((ms) => ms >= VIVID_BLINK.slowMinMs - 1).length;
    // Every blink is one or the other, with nothing in between.
    expect(quick + slow).toBe(lengths.length);
    expect(slow / lengths.length).toBeGreaterThan(0.06);
    expect(slow / lengths.length).toBeLessThan(0.3);
    expect(slowBlinkMs(0)).toBe(150);
    expect(slowBlinkMs(0.999)).toBeLessThanOrEqual(250);
    // A slow blink has a squashed frame going in and one coming out, with the dashes between.
    expect(blinkPhaseAt(10, 200)).toBe("half");
    expect(blinkPhaseAt(100, 200)).toBe("shut");
    expect(blinkPhaseAt(190, 200)).toBe("half");
    expect(blinkPhaseAt(200, 200)).toBe("open");
    // Some doubles: two blinks inside 400 ms.
    const doubles = blinkStarts.filter((t, i) => i > 0 && t - blinkStarts[i - 1]! < 400).length;
    expect(doubles).toBeGreaterThan(0);
    expect(doubles / blinkStarts.length).toBeLessThan(0.25);
    // At most one look in four brings a blink; the rest move with the eyes open the whole way.
    const withBlink = looks.filter((l) => blinkStarts.some((t) => t >= l.t - 1 && t <= l.t + VIVID_EXPLORE.moveMs)).length;
    expect(withBlink / looks.length).toBeLessThanOrEqual(0.25);
    expect(VIVID_EXPLORE.blinkWithLook).toBeLessThanOrEqual(0.25);
    // And never two looks running.
    for (let i = 1; i < looks.length; i++) expect(looks[i]!.blink && looks[i - 1]!.blink).toBe(false);
  });

  it("the arm is the reel's mass (round 7), springs out over three frames, waves on a 0.42 s swing with a follow-through, and tucks in over two", () => {
    // Round 11: longer (0.41 of the body, was 0.30) and slimmer (0.135, was 0.16), so there is enough arm for its bend to show.
    expect(VIVID_ARM.length / BODY).toBeGreaterThanOrEqual(0.3);
    expect(VIVID_ARM.length / BODY).toBeLessThanOrEqual(0.42);
    expect(VIVID_ARM.length / VIVID_ARM.thick).toBeGreaterThanOrEqual(3);
    // Round 7: the capsule about 15 percent of the body thick (it was 11.5 drawn, 7 to 8 measured), the round hand 25 to 27 percent across.
    expect(VIVID_ARM.thick / BODY).toBeGreaterThanOrEqual(0.13);
    expect(VIVID_ARM.thick / BODY).toBeLessThanOrEqual(0.17);
    expect((2 * VIVID_ARM.farR) / BODY).toBeGreaterThanOrEqual(0.25);
    expect((2 * VIVID_ARM.farR) / BODY).toBeLessThanOrEqual(0.27);
    // At 36 px the capsule is at least 3 px thick.
    expect((VIVID_ARM.thick * 36) / 64).toBeGreaterThanOrEqual(3);
    // It grows from the body's side, not from inside the face.
    expect(VIVID_ARM.pivotX).toBeGreaterThanOrEqual(VIVID_FACE.body.cx + VIVID_FACE.body.r);
    for (const name of ["wave", "hello", "leave"] as const) {
      const run = frames(name);
      const out = run.findIndex((s) => s.hand > 0);
      const full = run.findIndex((s) => s.hand >= 1);
      // Out to full in 3 frames or less (60 a second: 6 samples), with an overshoot past 1.
      expect((run[full]!.t - run[out]!.t) / FRAME_MS, name).toBeLessThanOrEqual(3);
      expect(Math.max(...run.map((s) => s.hand)), name).toBeGreaterThan(1.05);
      // Tucked away within two frames of starting to go.
      const lastFull = run.map((s) => s.hand >= 0.999).lastIndexOf(true);
      const gone = run.findIndex((s, i) => i > lastFull && s.hand === 0);
      // Two reel frames, plus one live frame of sampling either side.
      expect((run[gone]!.t - run[lastFull]!.t - 1000 / 60) / FRAME_MS, name).toBeLessThanOrEqual(2.05);
      // The swing is the reel's: 15 to 35 degrees above level, and the follow-through carries it past the top.
      const swing = run.filter((s) => s.hand >= 1).map((s) => s.handDeg);
      expect(Math.min(...swing), name).toBeCloseTo(VIVID_ARM.low, 0);
      // (Leaving tucks its arm away early, part way into the softer follow-through of round 11.)
      expect(Math.max(...swing), name).toBeGreaterThan(VIVID_ARM.high + (name === "leave" ? 1 : 3));
    }
    // The wave's low points, where the arm touches the body, are 0.40 to 0.43 s apart.
    const run = frames("wave");
    const lows = run.filter((s, i) => i > 0 && i < run.length - 1 && s.hand === 1 && s.handDeg < 25 && s.handDeg < run[i - 1]!.handDeg && s.handDeg <= run[i + 1]!.handDeg);
    for (let i = 1; i < lows.length; i++) {
      expect(lows[i]!.t - lows[i - 1]!.t).toBeGreaterThanOrEqual(400);
      expect(lows[i]!.t - lows[i - 1]!.t).toBeLessThanOrEqual(430);
    }
    // Drawn as a real vector capsule in the berry's own space, not the leaf.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/className="berry-vivid-arm" viewBox="0 0 64 64"/);
    expect(berry).not.toMatch(/berry-vivid-leaf/);
    // Round 11 (the owner: "it should be a wavier motion"): the arm bends. It is three pieces drawn as one
    // curve, and each follows the one before it a moment later and swings wider, so the wave travels down it.
    expect(berry).toMatch(/for \(const deg of \[handDeg, handMid, handTip\]\)/);
    expect(berry).toMatch(/<path data-part="body" stroke=\{`url\(#\$\{armGradientId\}-near\)`\}/);
    expect(VIVID_ARM.tipLagMs).toBeGreaterThan(VIVID_ARM.midLagMs);
    expect(VIVID_ARM.tipGain).toBeGreaterThan(VIVID_ARM.midGain);
    expect(VIVID_ARM.midGain).toBeGreaterThan(1);
    // A quarter of a swing behind, give or take: the tip lags the shoulder by 80 to 130 ms on the 420 ms swing.
    expect(VIVID_ARM.tipLagMs).toBeGreaterThanOrEqual(80);
    expect(VIVID_ARM.tipLagMs).toBeLessThanOrEqual(130);
    for (const name of ["wave", "hello"] as const) {
      const waving = frames(name).filter((s) => s.hand >= 1);
      // The arm really bends: at some moment the tip points 12 degrees or more away from the shoulder, both ways.
      const bend = waving.map((s) => s.handTip - s.handDeg);
      expect(Math.max(...bend), name).toBeGreaterThanOrEqual(12);
      expect(Math.min(...bend), name).toBeLessThanOrEqual(-12);
      // The hand lags the shoulder: the tip reaches its lowest point after the shoulder reaches its own.
      const lowOf = (key: "handDeg" | "handTip") => waving.reduce((a, b) => (b[key] < a[key] ? b : a)).t;
      const firstLow = (key: "handDeg" | "handTip") => waving.find((s, i) => i > 0 && i < waving.length - 1 && s[key] < waving[i - 1]![key] && s[key] <= waving[i + 1]![key])!.t;
      expect(firstLow("handTip") - firstLow("handDeg"), name).toBeGreaterThanOrEqual(80);
      expect(lowOf("handTip")).toBeGreaterThan(0);
      // And it never whips: no piece turns more than 9 degrees in a frame at 60 a second.
      const all = frames(name);
      for (let i = 1; i < all.length; i++) {
        if (all[i]!.hand <= 0 || all[i - 1]!.hand <= 0) continue;
        expect(Math.abs(all[i]!.handTip - all[i - 1]!.handTip), `${name} tip at ${Math.round(all[i]!.t)} ms`).toBeLessThanOrEqual(9);
      }
    }
    // Nothing of it with motion reduced: the arm is not drawn there at all.
    expect(sampleVividStill("wave", 600).handTip).toBe(0);
  });

  it("the face is never hidden for more than two frames, and no blink lasts longer than three", () => {
    for (const name of VIVID_REACTIONS) {
      for (const size of [36, 160]) {
        let hidden = 0;
        let shut = 0;
        const end = VIVID[name].durationMs + 300;
        for (let t = 0; t <= end; t += FRAME_MS) {
          const s = sampleVivid(name, t, size);
          hidden = s.eyes === "away" ? hidden + 1 : 0;
          shut = s.lid !== "open" ? shut + 1 : 0;
          expect(hidden, `${name} at ${size} px, ${Math.round(t)} ms`).toBeLessThanOrEqual(2);
          expect(shut, `${name} at ${size} px, ${Math.round(t)} ms`).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it("a face change is a cut (round 8): no blink hides it, at the end of a reaction or anywhere in one", () => {
    // Rounds 6 and 7 shut the eyes for two frames and half opened them for one at every change from a held
    // face to open eyes. The critic found the same three or four sleepy frames at the end of every reaction.
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      const asked = VIVID[name].blinks ?? [];
      for (const [at] of VIVID[name].eyes) {
        // Open lids on the frame the face changes and the three after it, unless the reaction itself asks for a blink just then.
        if (asked.some((blinkAt) => blinkAt >= at - 100 && blinkAt <= at + 200)) continue;
        checked += 1;
        for (let n = 0; n <= 3; n++) expect(reactionLidAt(name, at + f(n)), `${name} at ${at} + ${n} frames`).toBe("open");
      }
      // And past its end, where the old exit blink used to run on.
      for (let n = 0; n <= 4; n++) expect(sampleVivid(name, VIVID[name].durationMs + f(n), 160).lid, `${name} after its end`).toBe("open");
    }
    expect(checked).toBeGreaterThanOrEqual(20);
    // The only lids a reaction closes are the blinks it asks for by time.
    for (const name of VIVID_REACTIONS) {
      const asked = VIVID[name].blinks ?? [];
      for (let t = 0; t <= VIVID[name].durationMs + 400; t += 10) {
        if (reactionLidAt(name, t) !== "open") expect(asked.some((at) => t >= at && t < at + VIVID_BLINK.closeMs), `${name} at ${t}`).toBe(true);
      }
    }
    // The live berry does not blink through a face change either.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).not.toMatch(/swapBlinks/);
    expect(readFileSync(new URL("../mascot/bloomVivid.ts", import.meta.url), "utf8")).not.toMatch(/swapLidAt|swapShutMs/);
  });

  it("the dead holds are filled, thinking looks up and blinks, and rest is awake: open eyes, a breath, a slow look", () => {
    // The holds the critic timed (poke 0.94 s, hop 0.53 s, lesson complete 0.83 s, thinking 1.6 s): never 270 ms without a change.
    const holds: [VividReaction, number, number][] = [["poke", f(11), 620], ["poke2", f(11), 950], ["hop", f(19), 1100], ["triumph", f(33), 1800], ["think", 400, 3000]];
    for (const [name, from, to] of holds) {
      let still = 0;
      let prev = sampleVivid(name, from, 160);
      for (let t = from + FRAME_MS; t <= to; t += FRAME_MS) {
        const s = sampleVivid(name, t, 160);
        const moved = Math.abs(s.eyeX - prev.eyeX) * bodyPxFor(160) > 0.15 || Math.abs(s.eyeY - prev.eyeY) * bodyPxFor(160) > 0.15 || Math.abs(s.lean - prev.lean) > 0.08 || Math.abs(s.sy - prev.sy) > 0.0008;
        still = moved ? 0 : still + FRAME_MS;
        expect(still, `${name} at ${Math.round(t)} ms`).toBeLessThan(270);
        prev = s;
      }
    }
    // Thinking looks up and to the side, and blinks soon after it settles.
    const up = Array.from({ length: 120 }, (_, i) => sampleVivid("think", 500 + i * 25).eyeY);
    expect(Math.min(...up) * BODY).toBeLessThan(-2);
    expect(Array.from({ length: 40 }, (_, i) => reactionLidAt("think", 600 + i * 10)).some((lid) => lid !== "open")).toBe(true);
    // Rest: open eyes the whole time, blinking, breathing and looking slowly round.
    for (let t = 0; t <= 8000; t += 100) expect(sampleVivid("rest", t).eyes).toBe("open");
    expect(STATUS_LOOK.rest.blinks).toBe(true);
    const breath = Array.from({ length: 70 }, (_, i) => sampleVivid("rest", 600 + i * 50, 36).sy);
    expect((Math.max(...breath) - Math.min(...breath)) * bodyPxFor(36)).toBeGreaterThanOrEqual(VIVID_SMALL.breathFloorPx - 0.01);
    const drift = Array.from({ length: 140 }, (_, i) => sampleVivid("rest", 600 + i * 50).eyeX);
    expect((Math.max(...drift) - Math.min(...drift)) * BODY).toBeGreaterThan(3);
  });

  it("under reduced motion: eye swaps and colours only, no blink, no travel, and no exploring", () => {
    for (const name of VIVID_REACTIONS) {
      for (let t = 0; t <= VIVID[name].durationMs; t += 50) {
        const s = sampleVividStill(name, t, 56);
        expect(s.lid).toBe("open");
        expect(s.hand).toBe(0);
        expect(s.eyeX).toBe(0);
        expect(s.lean).toBe(0);
      }
    }
    // The loop that runs the explorer does not run at all with motion reduced.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/if \(reducedMotion\) \{/);
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    expect(css).toMatch(/html\[data-motion="reduced"\] \.berry-origin \.berry-vivid-arm \{\s*display: none/);
  });
});

describe("round 8: a face that stays square, tints under it, cuts not blinks, no metronomes, a poke that reads in one frame", () => {
  const BODY = 2 * VIVID_FACE.body.r;
  /** A 2 by 2 matrix as CSS writes one: [a, b, c, d], where x' = a x + c y and y' = b x + d y. */
  type M = readonly [number, number, number, number];
  const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3]];
  const rot = (deg: number): M => {
    const r = (deg * Math.PI) / 180;
    return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r)];
  };
  const scale = (x: number, y: number): M => [x, 0, 0, y];
  const skewX = (deg: number): M => [1, 0, Math.tan((deg * Math.PI) / 180), 1];
  const ID: M = [1, 0, 0, 1];
  /** A CSS transform list, as the berry writes it, as one matrix. */
  function parse(list: string | null): M {
    let m: M = ID;
    for (const [, fn, args] of (list ?? "").matchAll(/(rotate|scale|skewX)\(([^)]*)\)/g)) {
      const n = (args ?? "").split(",").map((v) => parseFloat(v));
      m = mul(m, fn === "rotate" ? rot(n[0]!) : fn === "skewX" ? skewX(n[0]!) : scale(n[0]!, n[1] ?? n[0]!));
    }
    return m;
  }
  /** How far from square the face is drawn: 0 when its two axes are still at right angles (a turn and a squash only). */
  function shear(lean: number, skew: number, sx: number, sy: number, turn: number, fix: string | null): number {
    // The berry leans, leans like a jelly and squashes; the face turns inside that; the fix sits inside the turn.
    const net = mul(mul(mul(mul(rot(lean), skewX(-skew)), scale(sx, sy)), rot(turn)), parse(fix));
    const [a, b, c, d] = net;
    return Math.abs(a * c + b * d) / (Math.hypot(a, b) * Math.hypot(c, d));
  }

  it("the face turns and leans as one rigid piece: never sheared in a spin, never slanted in a lean", () => {
    // Nothing to undo at rest, in a plain squash, or in a turn inside a round body.
    expect(faceSquare(0, 0, 1, 1)).toBeNull();
    expect(faceSquare(0, 0, 1.15, 0.85)).toBeNull();
    expect(faceSquare(120, 0, 1, 1)).toBeNull();
    // A turn inside a stretched body, and a jelly lean, are both undone.
    expect(faceSquare(120, 0, 1.08, 0.94)).not.toBeNull();
    expect(faceSquare(0, 4, 1, 1)).not.toBeNull();
    // With the fix the face is a turn and a squash along its own up and down, whatever the body does.
    for (const [turn, skew, sx, sy] of [[90, 0, 1.08, 0.94], [200, 3, 1.1, 0.9], [0, 4, 1, 1], [-14, -3, 1.05, 0.94], [45, 0, 0.9, 1.16]] as const) {
      const fix = faceSquare(turn, skew, sx, sy);
      expect(shear(5, skew, sx, sy, turn, fix)).toBeLessThan(0.002);
      const net = mul(mul(mul(mul(rot(5), skewX(-skew)), scale(sx, sy)), rot(turn)), parse(fix));
      const want = mul(mul(rot(5), rot(turn)), scale(sx, sy));
      for (let i = 0; i < 4; i++) expect(net[i]!).toBeCloseTo(want[i]!, 3);
    }
    // Every frame of every reaction that turns or leans like a jelly, at 160 px: square with the fix.
    // Without it the spin and the waves were visibly sheared, which is what the critic saw.
    let worstWithout = 0;
    for (const name of ["spin", "triumph", "wave", "hello", "leave", "dizzy"] as const) {
      for (let t = 0; t <= VIVID[name].durationMs; t += 1000 / 60) {
        const s = sampleVivid(name, t, 160);
        const turn = s.spin + s.tilt;
        expect(shear(s.lean, s.skew, s.sx, s.sy, turn, faceSquare(turn, s.skew, s.sx, s.sy)), `${name} at ${Math.round(t)} ms`).toBeLessThan(0.004);
        worstWithout = Math.max(worstWithout, shear(s.lean, s.skew, s.sx, s.sy, turn, null));
      }
    }
    expect(worstWithout).toBeGreaterThan(0.05);
    // The waves no longer tip the face further than the body.
    for (const name of ["wave", "hello", "leave"] as const) expect(VIVID[name].tracks.tilt).toBeUndefined();
    // The berry writes it on the face's own layer, only when it changes, and not at all with motion reduced.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    expect(berry).toMatch(/writeFaceSquare\(node, writtenRef\.current, appStill \? null : sample, stretch\)/);
    expect(berry).toMatch(/if \(fix === written\.faceFix\) return;/);
    expect(mark).toMatch(/<SquareFace on=\{vivid\}>\s*<g className="bb-eyes"/);
    expect(css).toMatch(/\.berry-origin \.bb-face-square \{\s*transform-box: view-box;\s*transform-origin: 32px 34px;\s*transform: var\(--vivid-face-fix, none\)/);
    expect(css).toMatch(/html\[data-motion="reduced"\] \.berry-origin \.bb-face-square \{\s*transform: none/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.berry-origin \.bb-face-square \{\s*transform: none/);
  });

  it("in a full turn the face is its two eyes alone: open ovals while it is well round (round 11), the mouth and blush off, and clear space between the arches", () => {
    const g = eyeGeometry();
    const arcHalf = g.w * VIVID_FACE.arcHalf.ofEye + VIVID_FACE.arcHalf.plus;
    // At least 3.5 units of clear space between the two arches' strokes (round 7: about 1.2, and they ran together).
    const stroke = 2.2 * Math.sqrt(g.k);
    expect(g.R - g.L - 2 * arcHalf - stroke).toBeGreaterThanOrEqual(3.5);
    expect(faceIsTurned(0)).toBe(false);
    expect(faceIsTurned(-14)).toBe(false);
    expect(faceIsTurned(8)).toBe(false);
    expect(faceIsTurned(TURN_FACE_ALONE_DEG + 1)).toBe(true);
    expect(faceIsTurned(180)).toBe(true);
    expect(faceIsTurned(359 - TURN_FACE_ALONE_DEG)).toBe(true);
    // The spin: on every frame the face is well round it shows its open eyes, which turn cleanly (round 11: the
    // arches turned into hooks and squiggles there, critic); the last frame or two before upright may already smile.
    const spin = Array.from({ length: 86 }, (_, i) => sampleVivid("spin", (i * 1000) / 60, 160));
    expect(spin.some((s) => faceIsTurned(s.spin))).toBe(true);
    for (const s of spin) if (faceIsTurned(s.spin) && Math.min(s.spin, 360 - s.spin) > 34) expect(s.eyes).toBe("open");
    expect(faceIsTurned(sampleVivid("spin", 100, 160).spin)).toBe(false);
    // A small berry's streak reaction never turns, so it never loses its mouth.
    for (let t = 0; t <= 1200; t += 20) expect(faceIsTurned(sampleVivid("spin", t, 36).spin)).toBe(false);
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    // Round 10: the mouth and blush fade out and in over two frames each, by the angle; they popped in one frame before.
    expect(turnFaceAt(0)).toBe(1);
    expect(turnFaceAt(TURN_FACE_ALONE_DEG)).toBe(1);
    expect(turnFaceAt(-14)).toBe(1);
    expect(turnFaceAt(TURN_FACE_GONE_DEG)).toBe(0);
    expect(turnFaceAt(180)).toBe(0);
    expect(turnFaceAt(360 - TURN_FACE_ALONE_DEG)).toBe(1);
    expect(turnFaceAt((TURN_FACE_ALONE_DEG + TURN_FACE_GONE_DEG) / 2)).toBeCloseTo(0.5, 5);
    const strengths = Array.from({ length: 43 }, (_, i) => turnFaceAt(sampleVivid("spin", i * FRAME_MS, 160).spin));
    // At 30 frames a second there is at least one frame part way, going out and coming back, and no frame drops more than two thirds.
    expect(strengths.filter((v) => v > 0.05 && v < 0.95).length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < strengths.length; i++) expect(Math.abs(strengths[i]! - strengths[i - 1]!), `frame ${i}`).toBeLessThanOrEqual(0.67);
    expect(css).toMatch(/\.berry-origin\[data-turning\] \.berry-stack \.bb-eyes \.bb-smile \{\s*opacity: var\(--vivid-turn-face, 0\)/);
    expect(css).toMatch(/\.berry-origin\[data-turning\] \.berry-stack \.bb-eyes \.bb-blush \{\s*opacity: calc\(0\.45 \* var\(--vivid-turn-face, 0\)\)/);
    // The badge rides round with the face but its mark stays upright: it turns back by the same angle.
    expect(css).toMatch(/\.berry-origin:not\(\[data-vivid-small\]\) \.berry-vivid-badge \{\s*rotate: calc\(var\(--vivid-spin, 0\) \* -1deg\)/);
  });

  it("at 36 px the streak twist turns on the spot: the middle of the body never slides", () => {
    expect(VIVID.twist.leanAboutMiddle).toBe(true);
    const body = bodyPxFor(36);
    let widest = 0;
    for (let t = 0; t <= VIVID.twist.durationMs; t += 1000 / 60) {
      const s = sampleVivid("spin", t, 36);
      const lean = (s.lean * Math.PI) / 180;
      // Where the middle of the body is, sideways, in screen px: the slide, plus what the lean about the feet moves it.
      const feetToMiddle = (0.9 - 34 / 64) * 36;
      const middle = s.x * body + Math.sin(lean) * feetToMiddle;
      widest = Math.max(widest, Math.abs(middle));
    }
    // Round 7 swung it about 5.6 px each way (the critic saw a 20 px slide in a 3x zoom).
    expect(widest).toBeLessThan(0.05);
    expect(middleHold(0)).toEqual({ x: -0, y: 0 });
    expect(middleHold(25).x * body).toBeCloseTo(-Math.sin((25 * Math.PI) / 180) * (0.9 - 34 / 64) * 36, 5);
  });

  it("the tints are under the face, and the warm ones are light, not paint", () => {
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    // No layer over the berry any more.
    expect(berry).not.toMatch(/<span className="berry-vivid-tint"/);
    // In the drawing: after the body, before the crown, the eyes, the blush and the mouth.
    const tintAt = mark.indexOf('<circle className="berry-vivid-tint"');
    expect(tintAt).toBeGreaterThan(mark.indexOf('<circle cx="32" cy="34" r="23" fill={`url(#${berryId})`} />'));
    for (const later of ['<g fill={`url(#${calyxId})`}', '<g className="bb-eyes"', 'className="bb-blush"', 'className="bb-smile"']) expect(mark.indexOf(later), later).toBeGreaterThan(tintAt);
    // The hint's amber and the wrong answer's peach add light to the blue instead of mixing with it.
    expect(css).toMatch(/\[data-vivid-status="hint"\] \.berry-vivid-tint,\s*\.berry-origin\[data-vivid-status="wrong"\] \.berry-vivid-tint \{\s*mix-blend-mode: screen/);
  });

  it("looking around has no loop: one hold in four or fewer back at the student, no spot more than twice in 30 s, looks that chain", () => {
    // A lesson screen as the berry sees it: four options and a tray to its lower right, Check below, the bar above.
    const things = [
      { name: "options", dx: 180, dy: 260, w: 200, h: 56 },
      { name: "options", dx: 420, dy: 260, w: 200, h: 56 },
      { name: "options", dx: 180, dy: 340, w: 200, h: 56 },
      { name: "options", dx: 420, dy: 340, w: 200, h: 56 },
      { name: "tray", dx: 300, dy: 520, w: 480, h: 70 },
      { name: "check", dx: 16, dy: 600, w: 160, h: 48 },
      { name: "progress", dx: 263, dy: -110, w: 420, h: 10 },
    ];
    function run(minutes: number, seed: number) {
      let spots: LookSpot[] = [];
      let last: string | null = null;
      let now = 0;
      // The same planner the live berry calls (bloomExplorer.ts, planLook), with the same memory around it.
      const choose = (roll: number, recent: readonly GazeOctant[]): LookTarget | null => {
        const chosen = planLook(things.map((p) => ({ place: p.name, weight: 3, seen: true, dx: p.dx, dy: p.dy, w: p.w, h: p.h })), roll, recent, last, spots, now);
        if (chosen === null) return null;
        last = chosen.label;
        spots = rememberSpot(spots, chosen, now);
        return chosen;
      };
      let explore = startExplore(0, seed);
      const holds: { t: number; x: number; y: number; label: string }[] = [];
      for (now = 0; now <= minutes * 60000; now += 1000 / 60) {
        const next = stepExplore(explore, now, true, choose);
        if (next !== explore && (next.x !== explore.x || next.y !== explore.y)) holds.push({ t: now, x: next.x, y: next.y, label: next.label });
        explore = next;
      }
      return { holds, explore };
    }
    for (const seed of [1, 99, 0x2f6b1d35]) {
      const { holds, explore } = run(5, seed);
      // Back at the student: a quarter of the holds at most (round 7: 37 to 42 percent).
      const home = holds.filter((h) => h.x === 0 && h.y === 0).length;
      expect(home / holds.length, `seed ${seed}`).toBeLessThanOrEqual(0.25);
      expect(home).toBeGreaterThan(0);
      // Never away, centre, away, centre: between two stays with the student there are always two looks or more.
      const homes = holds.map((h, i) => (h.x === 0 && h.y === 0 ? i : -1)).filter((i) => i >= 0);
      for (let k = 1; k < homes.length; k++) expect(homes[k]! - homes[k - 1]!, `seed ${seed}, home ${k}`).toBeGreaterThanOrEqual(VIVID_EXPLORE.looksBeforeHome + 1);
      // The same spot at most twice in any thirty seconds (round 7: the answer tray six times).
      const away = holds.filter((h) => h.x !== 0 || h.y !== 0);
      for (let i = 0; i < away.length; i++) {
        // (Counted to the end of each earlier look, as someone watching any thirty seconds would see it.)
        const same = away.filter((h, k) => k <= i && away[i]!.t - h.t < 30000 + VIVID_EXPLORE.holdMaxMs && Math.hypot(h.x - away[i]!.x, h.y - away[i]!.y) < VIVID_EXPLORE.spotGrain).length;
        expect(same, `seed ${seed}, look ${i}`).toBeLessThanOrEqual(VIVID_EXPLORE.spotMax);
      }
      // Most looks lead straight to another look.
      expect(explore.chained / explore.looks).toBeGreaterThan(0.65);
      // And it is still the page it looks at: all four kinds of real thing, a good share of the looks, at many different points.
      expect(new Set(away.map((h) => h.label).filter((label) => !label.startsWith("aside-")))).toEqual(new Set(["options", "tray", "check", "progress"]));
      expect(away.filter((h) => !h.label.startsWith("aside-")).length).toBeGreaterThan(away.length * 0.3);
      expect(new Set(away.map((h) => `${h.x.toFixed(2)},${h.y.toFixed(2)}`)).size).toBeGreaterThan(away.length * 0.7);
    }
    expect(VIVID_EXPLORE.chainChance).toBeGreaterThanOrEqual(0.7);
    expect(VIVID_EXPLORE.spotMax).toBe(2);
    expect(VIVID_EXPLORE.spotWindowMs).toBeGreaterThanOrEqual(30000 + VIVID_EXPLORE.holdMaxMs);
    // The live berry does the same: a place inside each thing, the spot memory, and the measuring still out of the frame.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/const chosen = planLook\(things, roll, recent, lastPlace, spots, now\);/);
    expect(berry).toMatch(/spots = rememberSpot\(spots, chosen, now\);/);
    // A spot with its two looks is left out; a third look needs there to be nowhere else at all.
    const twice: LookSpot[] = [{ x: 0.6, y: 0.5, at: 1000 }, { x: 0.62, y: 0.52, at: 9000 }];
    expect(spotAllowed(twice, { x: 0.61, y: 0.5 }, 20000)).toBe(false);
    expect(spotAllowed(twice, { x: 0.61, y: 0.5 }, 1000 + VIVID_EXPLORE.spotWindowMs)).toBe(true);
    expect(spotAllowed(twice, { x: -0.6, y: 0.5 }, 20000)).toBe(true);
    // No layout is read inside the look itself: the boxes come from the idle-time measure.
    const lookTarget = berry.slice(berry.indexOf("const lookTarget = "), berry.indexOf("const tick = "));
    expect(lookTarget).not.toMatch(/getBoundingClientRect|querySelector|offsetWidth|getComputedStyle/);
  });

  it("every follow of the body has its own spring: longer and with more swing for a bigger look", () => {
    const small = gazeSpring(0.15, 0.5);
    const full = gazeSpring(1, 0.5);
    const across = gazeSpring(2, 0.5);
    expect(small.ms).toBeLessThan(full.ms);
    expect(full.ms).toBeLessThan(across.ms);
    expect(small.ms).toBeGreaterThanOrEqual(VIVID_GAZE.followShortMs);
    expect(across.ms).toBeLessThanOrEqual(VIVID_GAZE.followLongMs);
    // A small look barely runs past (round 7 ran a third past a look of any size); a full one does.
    expect(small.overshoot - 1).toBeLessThan(0.1);
    expect(full.overshoot - 1).toBeGreaterThan(0.1);
    expect(full.overshoot - 1).toBeLessThanOrEqual((VIVID_GAZE.followOvershoot - 1) * (1 + VIVID_GAZE.followVary) + 0.001);
    // The roll makes two looks of the same size differ, by up to a quarter either way.
    expect(gazeSpring(1, 0).ms).toBeLessThan(gazeSpring(1, 0.99).ms);
    expect(gazeSpring(1, 0.99).ms / gazeSpring(1, 0).ms).toBeGreaterThan(1.5);
    const kinds = new Set<string>();
    for (let i = 0; i < 14; i++) {
      const spring = gazeSpring(0.2 + ((i * 0.37) % 1.6), (i * 0.618) % 1);
      kinds.add(`${Math.round(spring.ms / 20)}:${spring.overshoot.toFixed(2)}`);
    }
    // Fourteen looks, at least ten different springs (round 7: 13 of 14 the same).
    expect(kinds.size).toBeGreaterThanOrEqual(10);
    // The follow still waits for the eyes, runs past by the spring's own amount, and ends on the look.
    let peak = 0;
    for (let ms = 0; ms <= 2000; ms += 5) peak = Math.max(peak, gazeFollowAt(0, 1, ms, across));
    expect(peak).toBeCloseTo(across.overshoot, 2);
    expect(gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs - 1, across)).toBe(0);
    expect(gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs + across.ms, across)).toBeCloseTo(1, 5);
    // And slower than round 7's 0.18 s to nine tenths, for a full look.
    let reached = 0;
    for (let ms = 5; ms <= 2000 && reached === 0; ms += 5) if (gazeFollowAt(0, 1, ms, across) >= 0.9) reached = ms;
    expect(reached).toBeGreaterThan(350);
    // A small look gets there sooner than a big one, so no two leans share a tempo.
    let reachedSmall = 0;
    for (let ms = 5; ms <= 2000 && reachedSmall === 0; ms += 5) if (gazeFollowAt(0, 1, ms, small) >= 0.9) reachedSmall = ms;
    expect(reachedSmall).toBeGreaterThan(200);
    expect(reachedSmall).toBeLessThan(reached - 100);
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/followSpring = gazeSpring\(Math\.abs\(pendingLook\.x - followTo\), pendingLook\.roll\);/);
    expect(berry).toMatch(/followSpringY = gazeSpring\(Math\.abs\(pendingLook\.y - followToY\), pendingLook\.roll\);/);
  });

  it("the breath is not a metronome: 3.0 to 4.5 s a breath, 2.5 percent each way at 160 px", () => {
    // The moments the body passes its own height on the way up, over five minutes.
    const ups: number[] = [];
    let before = lifeAt(0, false).sy;
    for (let t = 10; t <= 300000; t += 10) {
      const sy = lifeAt(t, false).sy;
      if (before < 1 && sy >= 1) ups.push(t);
      before = sy;
    }
    const periods = ups.slice(1).map((t, i) => t - ups[i]!);
    expect(periods.length).toBeGreaterThan(70);
    expect(Math.min(...periods)).toBeGreaterThanOrEqual(2850);
    expect(Math.max(...periods)).toBeLessThanOrEqual(4650);
    // Plus or minus a fifth around 3.6 s: the shortest and longest are well over a second apart.
    expect(Math.max(...periods) - Math.min(...periods)).toBeGreaterThan(1100);
    const mean = periods.reduce((a, b) => a + b, 0) / periods.length;
    expect(mean).toBeGreaterThan(3400);
    expect(mean).toBeLessThan(3800);
    // About 3 px each way at the top of the 160 px body, where round 7's 1.7 px could not be seen.
    expect(VIVID_LIFE.breath * bodyPxFor(160)).toBeGreaterThanOrEqual(2.8);
    expect(VIVID_LIFE.breathVary).toBeCloseTo(0.2, 5);
  });

  it("when a look brings a blink, the lids go first and the eyes move as they open", () => {
    expect(VIVID_EXPLORE.blinkLeadMs).toBe(VIVID_BLINK.closeMs);
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/if \(blinkLed\) blinker = blinkNow\(blinker, now\);/);
    expect(berry).toMatch(/at: blinkLed \? now \+ VIVID_EXPLORE\.blinkLeadMs : now/);
    expect(berry).toMatch(/if \(pendingLook !== null && now >= pendingLook\.at\) \{/);
  });

  it("a poke reads in one frame: the face on the squash frame, held to 900 ms, a squash with no tilt, and anger with its own mark", () => {
    // The squeeze is up from the squash frame, then the eyes are simply open.
    // Round 9: it is held to about 900 ms (round 8's half second was a flicker beside the reel's, critic).
    const faces = VIVID.poke.eyes;
    expect(faces[0]).toEqual([f(1), "squeeze"]);
    // Round 11: open eyes for five frames while the mouth eases back, then the face is handed back.
    expect(faces[1]![1]).toBe("open");
    expect(faces[1]![0]).toBeGreaterThanOrEqual(900);
    expect(faces[1]![0]).toBeLessThanOrEqual(1000);
    expect(faces[2]![1]).toBeNull();
    expect(sampleVivid("poke", f(1)).sy).toBeLessThan(0.8);
    expect(VIVID.poke.durationMs).toBeLessThanOrEqual(1200);
    // Round 9: no recoil. The first poke is a squash, 3 degrees of tilt at the very most; the second still recoils.
    for (const size of [160, 36]) for (let t = 0; t <= VIVID.poke.durationMs; t += 1000 / 60) expect(Math.abs(sampleVivid("poke", t, size).lean), `${size} px at ${Math.round(t)} ms`).toBeLessThanOrEqual(3);
    expect(VIVID.poke.upright).toBe(true);
    expect(sampleVivid("poke2", f(2)).lean).toBeLessThanOrEqual(-8);
    // Anger: 75 percent of its height at the deepest, at 160 px, a touch harder than the first poke's 78 (round 10).
    const deepest = Math.min(...Array.from({ length: 60 }, (_, i) => sampleVivid("poke2", (i * 1000) / 60, 160).sy));
    expect(deepest).toBeGreaterThanOrEqual(0.74);
    expect(deepest).toBeLessThanOrEqual(0.78);
    // The cross face stays until its colour has gone, then open eyes (round 11: no half-closed beat).
    const crossOff = VIVID.poke2.eyes.find(([, eyes]) => eyes === "open")![0];
    expect(sampleVivid("poke2", crossOff - 8, 160).colour).toBeLessThan(0.05);
    expect(sampleVivid("poke2", crossOff - 8, 160).eyes).toBe("grumpy");
    // The anger mark is the four-cornered vein, not three slashes.
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    const huff = /\[data-vivid-status="huff"\] \.berry-vivid-badge::after \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(huff).not.toMatch(/linear-gradient/);
    for (const corner of ["M4 9.2Q9.2 9.2 9.2 4", "M14.8 4Q14.8 9.2 20 9.2", "M20 14.8Q14.8 14.8 14.8 20", "M9.2 20Q9.2 14.8 4 14.8"]) expect(huff.split(corner).length - 1, corner).toBe(2);
    // The dizzy spirals: 17 to 21 percent of the body across, stroke included, with clear space between the two.
    const g = eyeGeometry();
    const across = 2 * VIVID_FACE.spiral.radius + VIVID_FACE.spiral.stroke;
    expect(across / BODY).toBeGreaterThanOrEqual(0.17);
    expect(across / BODY).toBeLessThanOrEqual(0.21);
    expect(g.R - g.L - across).toBeGreaterThanOrEqual(g.w * 0.8);
    // And dizzy recovers in two cuts: spirals to the smile, the smile to open eyes.
    expect(VIVID.dizzy.eyes.map(([, eyes]) => eyes)).toEqual(["grumpy", "spiral", "arch", null]);
  });

  it("the extras: a content face, a bump when a badge lands, and a thinking look up and aside", () => {
    // Round 11: one closed-eye shape per mood. Lesson complete and the wave smile with the happy arches and
    // nothing else (round 8 closed each into a second closed-eye shape, and the critic saw two glyphs for one mood).
    const triumph = VIVID.triumph.eyes.map(([, eyes]) => eyes);
    expect(triumph).toEqual(["open", "arch", null]);
    for (const name of VIVID_REACTIONS) {
      const closed = new Set(VIVID[name].eyes.map(([, eyes]) => eyes).filter((eyes) => eyes === "arch" || eyes === "shut"));
      expect(closed.size, name).toBeLessThanOrEqual(1);
    }
    // The bump: the body is lifted two frames after the hint's badge lands, before its own rise has begun, and is down again by frame 5.
    expect(sampleVivid("hint", 67, 160).y).toBeGreaterThanOrEqual(0.06);
    expect(channelAt(VIVID.hint.tracks.y, 67, 0)).toBe(0);
    expect(sampleVivid("hint", 167, 160).y).toBeLessThan(0.005);
    expect(sampleVivid("think", 67, 160).y).toBeGreaterThanOrEqual(0.06);
    // At least 2 px on the 36 px berry.
    expect(sampleVivid("think", 67, 36).y * bodyPxFor(36)).toBeGreaterThanOrEqual(VIVID_BADGE_JOLT.liftFloorPx - 0.01);
    // The tick lands in a crouch or a wind-up, which is its own answer: no extra bump there.
    for (const n of [1, 2, 3]) expect(sampleVivid("hop", f(n), 160).y).toBe(0);
    // Thinking: up and aside by a third of a second (round 7: dead centre for a second), held, then the other side, still up.
    const at = (ms: number) => sampleVivid("think", ms, 160);
    expect(at(300).eyeY * BODY).toBeLessThanOrEqual(-3);
    expect(Math.abs(at(300).eyeX) * BODY).toBeGreaterThanOrEqual(4);
    expect(at(1300).eyeX).toBeCloseTo(at(500).eyeX, 5);
    const period = VIVID_HOLD_BEAT.ponder.periodMs;
    expect(Math.sign(at(f(4) + period / 2 + 300).eyeX)).toBe(-Math.sign(at(500).eyeX));
    expect(at(f(4) + period / 2 + 50).eyeY * BODY).toBeLessThanOrEqual(-3);
    // Round 11: thinking asks for one blink, once it has settled, and no second one with the change of side.
    // With the berry's own blink clock running as well, two used to land 184 ms apart (critic).
    expect(VIVID.think.blinks).toHaveLength(1);
    const cross = f(4) + period / 2;
    expect(reactionLidAt("think", cross - 30)).toBe("open");
    expect(reactionLidAt("think", VIVID.think.blinks![0]! + 40)).not.toBe("open");
    // Not with motion reduced.
    expect(sampleVividStill("think", 800, 160).eyeX).toBe(0);
  });
});

describe("sampling", () => {
  it("holds the first key before it and the last key after it", () => {
    const keys = [[0, 2], [100, 4, "linear"]] as const;
    expect(channelAt(keys, -5, 9)).toBe(2);
    expect(channelAt(keys, 50, 9)).toBe(3);
    expect(channelAt(keys, 500, 9)).toBe(4);
    expect(channelAt(undefined, 50, 9)).toBe(9);
  });

  it("a step key holds the old value until its own frame", () => {
    const keys = [[0, 1], [100, 5, "step"]] as const;
    expect(channelAt(keys, 99, 0)).toBe(1);
    expect(channelAt(keys, 100, 0)).toBe(5);
  });

  it("reduced motion keeps the eyes and the colour and drops everything that travels", () => {
    for (const name of VIVID_REACTIONS) {
      for (const t of swapTimes(name)) {
        const still = sampleVividStill(name, t);
        const full = sampleVivid(name, t);
        // The same face, except that a face that turns away in a spin stays the face before it.
        expect(still.eyes).toBe(full.eyes === "away" ? eyesAt(name, t, false, false) : full.eyes);
        expect(still.status).toBe(full.status);
        for (const channel of ["sx", "sy", "x", "y", "lean", "spin", "tilt", "skew", "hand", "eyeX", "eyeY"] as const) {
          expect(still[channel], `${name}.${channel} at ${t}`).toBe(CHANNEL_REST[channel]);
        }
      }
    }
    expect(sampleVividStill("leave", VIVID.leave.durationMs).opacity).toBe(0);
    expect(sampleVividStill("arrive", 0).opacity).toBe(1);
  });

  it("a contact sheet steps one frame at a time from 0 to past the end", () => {
    const times = sheetTimes("poke");
    expect(times[0]).toBe(0);
    expect(times[1]).toBe(33);
    expect(times[times.length - 1]).toBeGreaterThanOrEqual(VIVID.poke.durationMs);
  });
});

describe("events map to reactions", () => {
  it("each real event has one reaction", () => {
    expect(vividForEvent("arrive")).toBe("arrive");
    expect(vividForEvent("firstOpenToday")).toBe("wave");
    expect(vividForEvent("idleOnQuestion")).toBe("think");
    expect(vividForEvent("answerRight")).toBe("hop");
    expect(vividForEvent("answerWrong")).toBe("flinch");
    expect(vividForEvent("hintUsed")).toBe("hint");
    expect(vividForEvent("lessonComplete")).toBe("triumph");
    expect(vividForEvent("longIdle")).toBe("rest");
    expect(vividForEvent("leave")).toBe("leave");
  });

  it("a streak of three or more turns the hop into the spin", () => {
    expect(SPIN_STREAK).toBe(3);
    expect(vividForEvent("answerRight", { correctRun: 2 })).toBe("hop");
    expect(vividForEvent("answerRight", { correctRun: 3 })).toBe("spin");
    expect(vividForEvent("answerRight", { correctRun: 7 })).toBe("spin");
  });

  it("graded answers: right hops or spins, wrong flinches, a second miss offers the hint, a near miss stays a lean", () => {
    expect(vividForOutcome("correct", { correctRun: 1, missRun: 0 })).toBe("hop");
    expect(vividForOutcome("correct", { correctRun: 3, missRun: 0 })).toBe("spin");
    expect(vividForOutcome("wrong", { correctRun: 0, missRun: 1 })).toBe("flinch");
    expect(vividForOutcome("wrongAgain", { correctRun: 0, missRun: 2 })).toBe("hint");
    expect(vividForOutcome("wrongAgain", { correctRun: 0, missRun: 3 })).toBe("flinch");
    expect(vividForOutcome("nearMiss", { correctRun: 0, missRun: 0 })).toBeNull();
    // It agrees with the older table on when the hint is offered.
    expect(reactionFor("wrongAgain", { correctRun: 0, missRun: 2 }).hint).toBe(true);
    expect(reactionFor("wrongAgain", { correctRun: 0, missRun: 3 }).hint).toBe(false);
  });

  it("the behaviours screens already ask for reach the new reactions", () => {
    expect(vividForBehaviour("bounce", undefined)).toBe("hop");
    expect(vividForBehaviour("celebrate", "cheer")).toBe("triumph");
    expect(vividForBehaviour("wave", "happy")).toBe("wave");
    expect(vividForBehaviour("peek", undefined)).toBe("arrive");
    expect(vividForBehaviour("sigh", "sleepy")).toBe("rest");
    expect(vividForBehaviour("squash", "sad")).toBe("flinch");
    expect(vividForBehaviour("squash", "happy")).toBeNull();
    for (const kept of ["idle", "leanIn", "stressed", "drag", "sleepy", "wideEyed"]) expect(vividForBehaviour(kept, undefined)).toBeNull();
  });

  it("only a thinking mood carries a status of its own", () => {
    expect(statusForMood("thinking")).toBe("think");
    for (const mood of ["curious", "happy", "sad", "focused", "sleepy"]) expect(statusForMood(mood)).toBe("none");
  });
});

describe("the poke", () => {
  it("one tap pokes, a second within a second huffs, a third is dizzy", () => {
    const a = pokeStep(POKE_START, 1000);
    expect(a.reaction).toBe("poke");
    const b = pokeStep(a.state, 1600);
    expect(b.reaction).toBe("poke2");
    const c = pokeStep(b.state, 2200);
    expect(c.reaction).toBe("dizzy");
  });

  it("slow taps never add up", () => {
    let state = POKE_START;
    for (const at of [0, 1500, 3000, 4500]) {
      const step = pokeStep(state, at);
      expect(step.reaction).toBe("poke");
      state = step.state;
    }
  });

  it("ignores taps while dizzy, then starts over", () => {
    let state = POKE_START;
    for (const at of [0, 500, 1000]) state = pokeStep(state, at).state;
    expect(pokeStep(state, 1500).reaction).toBeNull();
    expect(pokeStep(state, 1000 + POKE.cooldownMs - 1).reaction).toBeNull();
    expect(pokeStep(state, 1000 + POKE.cooldownMs).reaction).toBe("poke");
  });
});

describe("the first open of the day", () => {
  it("greets once per calendar day", () => {
    const morning = new Date(2026, 11, 14, 9, 0).getTime();
    const evening = new Date(2026, 11, 14, 22, 0).getTime();
    const tomorrow = new Date(2026, 11, 15, 0, 5).getTime();
    expect(isFirstOpenToday(null, morning)).toBe(true);
    expect(isFirstOpenToday(dayKey(morning), evening)).toBe(false);
    expect(isFirstOpenToday(dayKey(morning), tomorrow)).toBe(true);
    expect(dayKey(morning)).toBe("2026-12-14");
  });
});

describe("the wiring", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

  it("Berry samples the table inside its one loop and never opens a second one", () => {
    const berry = read("../mascot/Berry.tsx");
    expect(berry).toMatch(/sampleVivid\(run\.name, now - run\.startedAt, sizePx\)/);
    expect(berry.match(/requestAnimationFrame\(tick\)/g)!.length).toBeGreaterThanOrEqual(2);
    expect(berry).not.toMatch(/\.animate\(/);
    // Off screen it stops, and it reads the app's own reduced motion switch as well as the prop.
    expect(berry).toMatch(/IntersectionObserver/);
    expect(berry).toMatch(/dataset\.motion === "reduced"/);
  });

  it("the light, the shine and the colour wash stay fixed while the face turns", () => {
    const berry = read("../mascot/Berry.tsx");
    const mark = read("../mascot/BlueberryMark.tsx");
    const css = read("../mascot/bloom-vivid.css");
    // The element's own transform never carries the spin.
    expect(berry).not.toMatch(/rotate\(\$\{vivid\.spin/);
    expect(berry).toMatch(/--vivid-spin/);
    // In the drawing, the body circle and its shine come before the turning layer.
    const body = mark.indexOf('<circle cx="32" cy="34" r="23" fill={`url(#${berryId})`} />');
    const shine = mark.indexOf('<ellipse cx="19" cy="26"');
    const turn = mark.indexOf("<TurnLayer on={vivid}>\n      <g fill=");
    expect(body).toBeGreaterThan(0);
    expect(shine).toBeGreaterThan(body);
    expect(turn === -1 ? mark.indexOf("<TurnLayer on={vivid}>\r\n      <g fill=") : turn).toBeGreaterThan(shine);
    expect(css).toMatch(/\.bb-turn \{[^}]*rotate: calc\(var\(--vivid-spin, 0\) \* 1deg\)/);
    // And the stars are not drawn on a small berry.
    expect(berry).toMatch(/sizePx >= VIVID_SMALL\.sparklesFromPx/);
    // The badge's floor is 14 px.
    expect(css).toMatch(/max\(14px, calc\(var\(--berry-size, 96px\) \* 0\.21\)\)/);
  });

  it("the berry eases a cut-in reaction from the pose it found, and starts a reaction one frame in", () => {
    const berry = read("../mascot/Berry.tsx");
    expect(berry).toMatch(/blendVivid\(run\.from, sample, into \/ VIVID_RETRIGGER_MS\)/);
    expect(berry).toMatch(/run\.startedAt = now - FRAME_BUDGET_MS/);
  });

  it("the poke starts on press, and the click after it does not poke twice", () => {
    const hook = read("../mascot/useBloomVivid.ts");
    expect(hook).toMatch(/onPointerDown: \(\) => \{\s*pressedAtRef\.current = performance\.now\(\);\s*poke\(\);/);
    expect(hook).toMatch(/if \(!claimed\) poke\(\)/);
  });

  it("the answer hook hands the grade's reaction to the berry", () => {
    const hook = read("../mascot/useBerryReactions.ts");
    expect(hook).toMatch(/vividForOutcome\(outcome, run\)/);
    expect(hook).toMatch(/vivid: vivid\.name, vividKey: vivid\.key/);
  });

  it("the path berry greets and takes pokes on its existing button", () => {
    const path = read("../tabs/pathway/PathMascot.tsx");
    expect(path).toMatch(/useBloomVivid\(\{ greet: true \}\)/);
    expect(path).toMatch(/\{\.\.\.lively\.pokeHandlers\}/);
    expect(path).toMatch(/aria-label="Bloom, your blueberry\. Say hi"/);
  });

  it("the stylesheet stills every moving part under all three reduced motion switches", () => {
    const css = read("../mascot/bloom-vivid.css");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/html\[data-motion="reduced"\]/);
    expect(css).toMatch(/\[data-motion="still"\]/);
    // Only opacity and transform are ever animated.
    for (const block of css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})+\s*\}/g) ?? []) {
      const props = [...block.matchAll(/^\s{4}([a-z-]+):/gm)].map((m) => m[1]);
      for (const prop of props) expect(["opacity", "transform"]).toContain(prop);
    }
  });

  it("the gallery has a route title", () => {
    expect(read("../../lib/useDocumentTitle.ts")).toMatch(/"app\/gallery\/bloom-motion": "Bloom in motion"/);
  });
});

describe("round 9: one spiral, a poke that holds, a miss that reads as a miss, a wave on its spot, calm-downs", () => {
  const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
  const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
  /** Every frame the live loop would draw, 60 a second, at a size. */
  const at60 = (name: VividReaction, size: number) => {
    const out = [];
    for (let t = 0; t <= VIVID[name].durationMs; t += 1000 / 60) out.push({ t, ...sampleVivid(name, t, size) });
    return out;
  };

  it("dizzy is one face at every size: mirrored spirals of 1.5 turns from 64 px, a ring round a dot under it (round 11), lines of 1.2 px or more, and no anger mark", () => {
    // The same eye shape at 36 px and at 160 px on every frame: no crosses anywhere.
    for (let t = 0; t <= VIVID.dizzy.durationMs; t += 1000 / 60) {
      expect(sampleVivid("dizzy", t, 36).eyes, `at ${Math.round(t)} ms`).toBe(sampleVivid("dizzy", t, 160).eyes);
      expect(sampleVivid("dizzy", t, 36).eyes).not.toBe("cross");
    }
    for (const [, eyes] of Object.values(VIVID).flatMap((spec) => spec.eyes)) expect(eyes).not.toBe("cross");
    // Round 10: one and a half turns at both cuts, and the line is at least 1.2 px on screen wherever each is drawn
    // (round 9's lines were 0.42 px and 0.68 px at 36 px, and the eyes were grey smudges there, critic).
    const { turns, radius, stroke, turnMs, small } = VIVID_FACE.spiral;
    expect(turns).toBe(1.5);
    expect((small.stroke * 36) / 64).toBeGreaterThanOrEqual(1.2);
    expect((small.stroke * 56) / 64).toBeGreaterThanOrEqual(1.2);
    expect((stroke * 64) / 64).toBeGreaterThanOrEqual(1.2);
    expect((stroke * 160) / 64).toBeGreaterThanOrEqual(3);
    // The gap between turns is nearly as wide as the line or wider, so the heavier line does not fill it in.
    expect(radius / turns - stroke).toBeGreaterThanOrEqual(stroke * 0.9);
    // Round 11: under 64 px the eye is one clean glyph, a ring round a dot. A spiral three pixels across came out
    // as two different letters, "6 G" (critic). The space between the dot and the ring is a screen pixel at 36 px.
    expect(((small.ring - small.stroke / 2 - small.dot) * 36) / 64).toBeGreaterThanOrEqual(1);
    expect((small.dot * 2 * 36) / 64).toBeGreaterThanOrEqual(1.2);
    // Both cuts stay inside the face's window.
    const eyesAt = eyeGeometry();

    expect((eyesAt.R - eyesAt.L) / 2 + small.ring + small.stroke / 2).toBeLessThan(21);
    // The path really winds that many turns out to that radius, from the centre.
    const points = spiralPath(10, 20, turns, radius).split(/[ML]/).filter(Boolean).map((p) => p.trim().split(" ").map(Number));
    expect(points[0]).toEqual([10, 20]);
    const last = points[points.length - 1]!;
    expect(Math.hypot(last[0]! - 10, last[1]! - 20)).toBeCloseTo(radius, 1);
    let swept = 0;
    for (let i = 2; i < points.length; i++) {
      const a = Math.atan2(points[i - 1]![1]! - 20, points[i - 1]![0]! - 10);
      const b = Math.atan2(points[i]![1]! - 20, points[i]![0]! - 10);
      swept += ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    }
    expect(Math.abs(swept / (Math.PI * 2) - turns)).toBeLessThan(0.1);
    // One turn every 830 ms, the sway's own period, in the table and in the stylesheet.
    expect(turnMs).toBe(830);
    expect(css).toMatch(/\.bb-eye-spiral > path \{\s*animation: bloom-vivid-turn 830ms linear infinite;/);
    // Each size shows exactly one of the two cuts, and both are drawn by the same function.
    expect(css).toMatch(/\[data-eyes="spiral"\]:not\(\[data-vivid-small\]\) \.berry-stack svg\[data-face="reel"\] \.bb-eye-spiral--full/);
    expect(css).toMatch(/\[data-eyes="spiral"\]\[data-vivid-small\] \.berry-stack svg\[data-face="reel"\] \.bb-eye-spiral--small/);
    // The large cut is two spirals, the second the mirror image of the first; the small cut is circles, not a path.
    expect(mark.split("spiralPath(").length - 1).toBe(2);
    expect(mark).toMatch(/spiralPath\(R, Y, swirl\.turns, swirl\.radius, true\)/);
    const mirrored = spiralPath(10, 20, turns, radius, true).split(/[ML]/).filter(Boolean).map((p) => p.trim().split(" ").map(Number));
    points.forEach((p, i) => {
      expect(mirrored[i]![0]).toBeCloseTo(20 - p[0]!, 1);
      expect(mirrored[i]![1]).toBeCloseTo(p[1]!, 5);
    });
    expect(css).toMatch(/svg\[data-face="reel"\] \.bb-eye-spiral > path:last-child \{\s*animation-direction: reverse;/);
    expect(mark).toMatch(/<circle cx=\{L\} cy=\{Y\} r=\{swirl\.small\.ring\} \/>/);
    // No anger mark, not even for a frame: the status is dizzy's from the first frame it has one.
    for (const size of [36, 160]) for (const s of at60("dizzy", size)) expect(s.status, `${size} px at ${Math.round(s.t)} ms`).not.toBe("huff");
    expect(VIVID.dizzy.status.map(([, status]) => status)).toEqual(["dizzy", "none"]);
  });

  it("the poke holds its face until its glow has gone (round 10), hits once, and does not tilt", () => {
    // The squeeze: from the squash frame to 1000 ms, on every frame between.
    for (let t = f(1); t < 995; t += 1000 / 60) expect(sampleVivid("poke", t, 160).eyes, `at ${Math.round(t)} ms`).toBe("squeeze");
    // Round 11: then open eyes for five frames while the mouth eases back to its smile, and the face is handed back.
    expect(sampleVivid("poke", 1001, 160).eyes).toBe("open");
    expect(sampleVivid("poke", VIVID.poke.durationMs, 160).eyes).toBeNull();
    // The glow: at full strength from 200 ms to 820 ms, then fading, gone by 1000.
    for (let t = 200; t <= 820; t += 1000 / 60) expect(sampleVivid("poke", t, 160).colour, `at ${Math.round(t)} ms`).toBe(1);
    expect(sampleVivid("poke", 910, 160).colour).toBeCloseTo(0.5, 1);
    expect(sampleVivid("poke", 1000, 160).colour).toBe(0);
    // The eyes never open while any tint worth the name is left: under 0.05 on the last frame of the squeeze.
    for (const s of at60("poke", 160)) if (s.eyes !== "squeeze" && s.t > 100) expect(s.colour, `at ${Math.round(s.t)} ms`).toBeLessThan(0.05);
    // The squash is the reel's hit: about 78 percent of its height, 20 percent wider.
    expect(Math.min(...at60("poke", 160).map((s) => s.sy))).toBeCloseTo(0.78, 2);
    expect(Math.max(...at60("poke", 160).map((s) => s.sx))).toBeCloseTo(1.2, 2);
    // Tilt: 3 degrees at the most, the whole way through, at both sizes.
    for (const size of [36, 160]) expect(Math.max(...at60("poke", size).map((s) => Math.abs(s.lean))), `${size} px`).toBeLessThanOrEqual(3);
    // The loop takes the look's leftover lean away for a reaction marked upright.
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/VIVID\[run\.name\]\.upright === true/);
    // And a poke that cuts in on another keeps that one's face until its own lands: no open eyes between the squeeze and the cross face.
    expect(berry).toMatch(/now - run\.startedAt < firstFaceAt\) sample = \{ \.\.\.sample, eyes: run\.from\.eyes \}/);
  });

  it("a wrong answer wears a sad face from the frame of the hit (33 ms) until its colour has gone (780 ms), and does not smile until the eyes are back up", () => {
    const run = at60("flinch", 160);
    for (const s of run) {
      if (s.t >= 34 && s.t < 780) expect(s.eyes, `at ${Math.round(s.t)} ms`).toBe("sad");
      // The brows never leave while any tint worth the name is left.
      if (s.t > 100 && s.eyes !== "sad") expect(s.colour, `colour at ${Math.round(s.t)} ms`).toBeLessThan(0.05);
      // No smiling face (open eyes, arches) while the eyes are still cast down.
      if (s.eyeY > 0.005) expect(["down", "sad"], `at ${Math.round(s.t)} ms`).toContain(s.eyes);
      expect(s.eyes).not.toBe("arch");
    }
    // The eyes are still down through the sad face, and are up when the open face lands.
    expect(sampleVivid("flinch", 400, 160).eyeY).toBeGreaterThanOrEqual(0.09);
    const openAt = VIVID.flinch.eyes.find(([, eyes]) => eyes === "open")![0];
    expect(openAt).toBeGreaterThanOrEqual(767);
    expect(channelAt(VIVID.flinch.tracks.eyeY, openAt, 0)).toBe(0);
    // The drawing: brows with their inner ends the higher ones, shown only for the sad face; a mouth turned down; a flat one while looking down.
    expect(mark).toMatch(/className="bb-eye-brow"/);
    expect(VIVID_FACE.brow.rise).toBeGreaterThan(1.5);
    expect(css).toMatch(/\[data-eyes="sad"\] \.berry-stack \.bb-eye-brow \{\s*opacity: 1;/);
    expect(/\[data-eyes="sad"\] \.berry-stack \.bb-eyes \.bb-smile \{\s*transform: scaleY\((-?[\d.]+)\)/.exec(css)?.[1]).toBe("-0.5");
    expect(Number(/\[data-eyes="down"\] \.berry-stack \.bb-eyes \.bb-smile,[^{]*\{\s*transform: scaleY\(([\d.]+)\)/.exec(css)?.[1])).toBeLessThanOrEqual(0.15);
    // The brows stay under the crown (its lobes end about 22.5 units down) once the face has bowed.
    const g = eyeGeometry();
    const browTop = g.Y - g.h / 2 - VIVID_FACE.brow.above - VIVID_FACE.brow.rise / 2 + 0.09 * 46;
    expect(browTop).toBeGreaterThan(22.5);
    // With motion reduced the sad face still shows: it is a face swap, not a move.
    expect(sampleVividStill("flinch", 400, 160).eyes).toBe("sad");
  });

  it("the duck-wave keeps its eyes with the body and stays within 4 px of its spot", () => {
    // Coming up out of the duck (frames 6 to 10) the eyes move a step on every frame the body rises
    // (7, 8 and 9) and settle on the next: no frame where the body rises and they stay, and no jump.
    const eyeY = [6, 7, 8, 9, 10].map((frame) => sampleVivid("wave", f(frame), 160).eyeY);
    const bodyY = [6, 7, 8, 9, 10].map((frame) => sampleVivid("wave", f(frame), 160).y);
    for (let i = 1; i < eyeY.length; i++) {
      const step = eyeY[i - 1]! - eyeY[i]!;
      expect(step, `frame ${6 + i}`).toBeGreaterThan(0.1);
      // The first step up is partly out of sight (the eyes start right off the face since round 10), so it may be longer.
      expect(step, `frame ${6 + i}`).toBeLessThanOrEqual(i === 1 ? 0.27 : 0.2);
      if (i < 4) expect(bodyY[i]! - bodyY[i - 1]!, `body, frame ${6 + i}`).toBeGreaterThan(0);
    }
    // Round 10: while the duck is held (frames 3 to 6) the eyes are wholly outside the face's window, so nothing of
    // them shows on the body's bottom edge. Their tops are below the window's lowest point under each eye.
    {
      const g = eyeGeometry();
      const windowR = Number(/const FACE_WINDOW_R = ([\d.]+);/.exec(mark)?.[1]);
      expect(windowR).toBeGreaterThanOrEqual(20);
      expect(windowR).toBeLessThan(VIVID_FACE.body.r - 1);
      const windowBottomUnderEye = VIVID_FACE.body.cy + Math.sqrt(windowR * windowR - (g.R - VIVID_FACE.body.cx - g.w / 2) ** 2);
      for (const frame of [3, 4, 5, 6]) {
        const eyeTop = g.Y - g.h / 2 + sampleVivid("wave", f(frame), 160).eyeY * 46;
        expect(eyeTop, `frame ${frame}`).toBeGreaterThan(windowBottomUnderEye);
      }
      // And the arm does not start to show until they are gone.
      expect(sampleVivid("wave", f(3), 160).hand).toBe(0);
      expect(mark).toMatch(/<FaceWindow clipId=\{faceClipId\} \/>/);
    }
    // Sideways: the middle of a 160 px body is never more than 4 px from its spot, slide and lean together,
    // and never moves more than 4 px in one 33 ms frame.
    const px = (s: { readonly x: number; readonly lean: number; readonly skew: number }) =>
      (s.x + Math.sin((s.lean * Math.PI) / 180) * FEET_TO_MIDDLE_BW + Math.tan((s.skew * Math.PI) / 180) * FEET_TO_MIDDLE_BW) * 160;
    const run = at60("wave", 222);
    for (const s of run) expect(Math.abs(px(s)), `at ${Math.round(s.t)} ms`).toBeLessThanOrEqual(4);
    for (let i = 2; i < run.length; i++) expect(Math.abs(px(run[i]!) - px(run[i - 2]!)), `step at ${Math.round(run[i]!.t)} ms`).toBeLessThan(4);
    // The eyes drift to the hand over four frames, not in one jump.
    const eyeX = Array.from({ length: 20 }, (_, i) => sampleVivid("wave", f(i), 160).eyeX);
    for (let i = 1; i < eyeX.length; i++) expect(Math.abs(eyeX[i]! - eyeX[i - 1]!)).toBeLessThanOrEqual(0.04);
  });

  it("the pop-in is on screen on its first drawn frame", () => {
    // The loop draws a reaction's first frame one frame in (Berry.tsx). There it is at least a third of its size and well over half strength.
    const first = sampleVivid("arrive", 1000 / 60, 160);
    expect(first.opacity).toBeGreaterThanOrEqual(0.65);
    expect(first.sx).toBeGreaterThanOrEqual(0.3);
    expect(sampleVivid("arrive", f(1), 160).opacity).toBe(1);
  });

  it("anger goes straight back to open eyes (round 11), and its mouth eases from the frown to the smile over three to six frames", () => {
    const faces = VIVID.poke2.eyes;
    // Round 11: no half-closed beat. Those five deadpan frames were the worst frame set of round 10 (critic).
    expect(faces.map(([, eyes]) => eyes)).toEqual(["grumpy", "open", null]);
    for (const name of VIVID_REACTIONS) expect(VIVID[name].eyes.map(([, eyes]) => eyes), name).not.toContain("lidded");
    const calmFrames = (faces[2]![0] - faces[1]![0]) / FRAME_MS;
    expect(calmFrames).toBeGreaterThanOrEqual(3);
    expect(calmFrames).toBeLessThanOrEqual(6.1);
    expect(VIVID.poke2.durationMs).toBeGreaterThanOrEqual(faces[2]![0]);
    // Never straight to a smile: the mouth is still a frown on the frame the eyes open, flat about two frames
    // later, and a small smile by the end.
    expect(sampleVivid("poke2", faces[1]![0], 160).mouth!).toBeLessThan(-0.4);
    expect(sampleVivid("poke2", faces[2]![0] - 1, 160).mouth!).toBeGreaterThan(0.7);
    // The half-closed shape is still drawn by the stylesheet for anything that asks for it later.
    expect(css).toMatch(/\[data-eyes="lidded"\] \.berry-stack \.bb-eyes \.bb-eye-open \{[^}]*transform: scaleY\(0\.5\)/);
    expect(VIVID_EYES).toEqual(expect.arrayContaining(["sad", "lidded"]));
    // The anger mark has gone by the time the half-closed eyes land.
    expect(sampleVivid("poke2", faces[1]![0], 160).badge).toBeLessThanOrEqual(0.001);
  });

  it("the small berry's twist never swings more than 12 degrees in a frame, and each swing takes four frames or more", () => {
    const keys = VIVID.twist.tracks.lean!;
    for (let i = 1; i < keys.length; i++) expect(keys[i]![0] - keys[i - 1]![0], `swing ${i}`).toBeGreaterThanOrEqual(4 * FRAME_MS - 1);
    let fastest = 0;
    for (let t = FRAME_MS; t <= VIVID.twist.durationMs; t += 1000 / 60) fastest = Math.max(fastest, Math.abs(sampleVivid("spin", t, 36).lean - sampleVivid("spin", t - FRAME_MS, 36).lean));
    expect(fastest).toBeLessThanOrEqual(12);
    // Still a dance: 19 degrees or more each way.
    const leans = at60("spin", 36).map((s) => s.lean);
    expect(Math.max(...leans)).toBeGreaterThanOrEqual(19);
    expect(Math.min(...leans)).toBeLessThanOrEqual(-19);
  });

  it("the spin's body keeps its shape from the wind-up to the fall, so the outline does not wobble", () => {
    for (const s of at60("spin", 160)) {
      if (s.t < 330 || s.t > 840) continue;
      expect(Math.abs(s.sx - 1), `at ${Math.round(s.t)} ms`).toBeLessThanOrEqual(0.005);
      expect(Math.abs(s.sy - 1), `at ${Math.round(s.t)} ms`).toBeLessThanOrEqual(0.005);
    }
    // The crouch before it is kept. Round 11: there is no landing squash after it (it came 170 ms after the turn
    // had settled and read as a second move, critic), so nothing after 900 ms is shorter than the body's own shape.
    expect(sampleVivid("spin", 130, 160).sy).toBeLessThan(0.96);
    expect(Math.min(...at60("spin", 160).filter((s) => s.t > 900).map((s) => s.sy))).toBeGreaterThanOrEqual(0.999);
  });

  it("a locked-in guess gets a nod: small, quick, a smile, and no colour or badge", () => {
    expect(vividForEvent("guessLocked")).toBe("nod");
    const run = at60("nod", 56);
    expect(VIVID.nod.durationMs).toBeLessThanOrEqual(700);
    expect(VIVID.nod.status).toEqual([]);
    for (const s of run) {
      expect(s.status).toBe("none");
      expect(s.x).toBe(0);
      expect(s.lean).toBe(0);
    }
    // It shows: the body dips 2 px or more on the lesson's 56 px berry, and the face bows 2.5 px or more.
    expect((1 - Math.min(...run.map((s) => s.sy))) * bodyPxFor(56)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...run.map((s) => s.eyeY)) * bodyPxFor(56)).toBeGreaterThanOrEqual(2.5);
    expect(run.some((s) => s.eyes === "arch")).toBe(true);
    // The lesson's start sheet asks for it when the guess is locked.
    const preview = readFileSync(new URL("../beats/LessonPreview.tsx", import.meta.url), "utf8");
    expect(preview).toMatch(/vivid=\{phase === "answered" \? "nod" : undefined\}/);
  });
});

describe("round 11: one flight to the slot, blinks that keep out of the way, faces that ease, nothing after the landing", () => {
  const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");

  it("the loader's berry flies to the lesson's berry in one curve that never stops, and squashes once", () => {
    const page = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
    // No peak keyframe any more: that was where it eased to a stop and hung on the blank ground (critic, round 10).
    expect(page).not.toMatch(/offset: 0\.42/);
    expect(page).toMatch(/FLY_MS = 560/);
    // The curve is aimed at the real berry's own measured middle and size, and ends coming down onto it from above.
    expect(page).toMatch(/var t = body\(target\), s = t\.d \/ home\.b\.d;/);
    expect(page).toMatch(/p2y = y - high/);
    expect(page).toMatch(/keys\[N\]\.transform = end \+ ' rotate\(0deg\)';/);
    // How far along the curve it is at each moment: the pick-up, then one steady speed to the end.
    expect(page).toMatch(/u = q < 0\.4 \? q \* q \/ 0\.64 : \(2 \* q - 0\.4\) \/ 1\.6/);
    const along = (q: number) => (q < 0.4 ? (q * q) / 0.64 : (2 * q - 0.4) / 1.6);
    expect(along(0)).toBe(0);
    expect(along(1)).toBeCloseTo(1, 9);
    // It never stops on the way: from a seventh of the way through the time, every 28th of the flight moves it on
    // by at least half of its average pace, and it is still at full pace on the last one, as it lands.
    for (let i = 4; i < 28; i++) expect(along((i + 1) / 28) - along(i / 28), `piece ${i}`).toBeGreaterThanOrEqual(0.5 / 28);
    expect(along(1) - along(27 / 28)).toBeCloseTo(1.25 / 28, 5);
    // It shrinks early (a power under 1 of how far along it is), so it is small by the time it is over the page.
    expect(page).toMatch(/Math\.pow\(s \/ k0, Math\.pow\(u, 0\.6\)\)/);
    // One squash on landing and straight back: no stretch after it.
    expect(page).toMatch(/\[\{ transform: 'scale\(1\.14, 0\.84\)' \}, \{ transform: 'none' \}\]/);
    expect(page).not.toMatch(/scale\(0\.96, 1\.05\)/);
    // Reduced motion still only fades.
    expect(page).toMatch(/if \(reduced\) \{ el\.offsetWidth; fade\(\); return; \}/);
  });

  it("no blink starts in a passing reaction, for 1.2 s after it, or within 1.5 s of the last one, and a put-off blink waits a rolled time", () => {
    expect(VIVID_BLINK.afterReactionMs).toBeGreaterThanOrEqual(1200);
    expect(VIVID_BLINK.minApartMs).toBeGreaterThanOrEqual(1500);
    expect(VIVID_BLINK.doubleChance).toBe(0);
    // A blink due before the window ends is moved past it, by a different wait each time.
    const due = startBlink(0, 12345);
    const moved = deferBlink(due, 5000);
    expect(moved.at).toBeGreaterThanOrEqual(5000);
    expect(moved.at).toBeLessThanOrEqual(5000 + VIVID_BLINK.deferMaxMs);
    const waits = new Set<number>();
    let clock = due;
    for (let i = 0; i < 12; i++) {
      clock = deferBlink({ ...clock, at: 0 }, 5000);
      waits.add(Math.round(clock.at));
    }
    expect(waits.size).toBeGreaterThanOrEqual(10);
    // One due late enough is left alone, and one that has begun is left to finish.
    expect(deferBlink({ ...due, at: 9000 }, 5000).at).toBe(9000);
    expect(deferBlink({ ...due, at: 100, began: true }, 5000).at).toBe(100);
    // The clock alone never blinks twice inside a second and a half: ten minutes of it, frame by frame.
    let c = startBlink(0, 777);
    let was: VividLid = "open";
    const starts: number[] = [];
    for (let now = 0; now < 600000; now += 1000 / 60) {
      const step = stepBlink(c, now, true);
      c = step.clock;
      if (step.lid !== "open" && was === "open") starts.push(now);
      was = step.lid;
    }
    expect(starts.length).toBeGreaterThan(90);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!, `blink ${i}`).toBeGreaterThanOrEqual(VIVID_BLINK.minApartMs);
    // The loop: a reaction that comes and goes holds the lids, the wait runs from its end, a blink a held pose
    // asks for is left out when the lids have blinked lately, and a blink with a look obeys the same windows.
    expect(berry).toMatch(/const passing = run !== null && !VIVID\[run\.name\]\.holdEnd;/);
    expect(berry).toMatch(/if \(passing\) \{\s*lidsQuietUntil = now \+ VIVID_BLINK\.afterReactionMs;/);
    expect(berry).toMatch(/const blinkNotBefore = Math\.max\(lidsQuietUntil, lastBlinkEndAt \+ VIVID_BLINK\.minApartMs\);\s*if \(now < blinkNotBefore\) blinker = deferBlink\(blinker, blinkNotBefore\);/);
    expect(berry).toMatch(/const eyesFree = !passing && /);
    expect(berry).toMatch(/ownBlink = lastLid === "open" && now - lastBlinkEndAt >= VIVID_BLINK\.minApartMs \? "drawn" : "skipped";/);
    expect(berry).toMatch(/const blinkLed = next\.blink && next\.looks !== explore\.looks && now >= blinkNotBefore;/);
    expect(berry).toMatch(/if \(lidNow === "open"\) lastBlinkEndAt = now;/);
    // Thinking asks for one blink only, and every held pose's own blinks are a second and a half apart or more.
    for (const name of VIVID_REACTIONS) {
      const asked = VIVID[name].blinks ?? [];
      for (let i = 1; i < asked.length; i++) expect(asked[i]! - asked[i - 1]!, name).toBeGreaterThanOrEqual(VIVID_BLINK.minApartMs);
      if (asked.length > 0) expect(VIVID[name].holdEnd, name).toBe(true);
    }
  });

  it("the mouth and the blush ease from one face to the next over about 130 ms, and the blush is gone before a face is handed back", () => {
    expect(VIVID_FACE_FADE_MS).toBeGreaterThanOrEqual(100);
    expect(VIVID_FACE_FADE_MS).toBeLessThanOrEqual(150);
    for (const name of VIVID_REACTIONS) {
      for (const size of [160, 36]) {
        const played = reactionAtSize(name, size);
        let before = sampleVivid(name, 0, size);
        for (let t = 1000 / 60; t <= VIVID[played].durationMs; t += 1000 / 60) {
          const s = sampleVivid(name, t, size);
          if (s.mouth !== null && before.mouth !== null) {
            // No frame moves the mouth more than a third of the way from a full frown to a full smile, or the
            // blush by more than a fifth of full strength.
            expect(Math.abs(s.mouth - before.mouth), `${name} mouth at ${size} px, ${Math.round(t)} ms`).toBeLessThanOrEqual(0.36);
            expect(Math.abs(s.blush - before.blush), `${name} blush at ${size} px, ${Math.round(t)} ms`).toBeLessThanOrEqual(0.2);
          }
          // The frame a face is handed back, its blush had already gone.
          if (s.mouth === null && before.mouth !== null) expect(before.blush, `${name} at ${size} px: blush left at hand back`).toBeLessThanOrEqual(0.07);
          before = s;
        }
      }
    }
    // A miss: the frown is flat about two frames after the brows go, and a smile only after that. Never a frown
    // to a smile in one frame (critic: 0.867 to 0.900 s).
    // (The third face of the miss is the one where the brows go and the eyes start to lift.)
    const brows = VIVID.flinch.eyes[2]!;
    expect(brows[1]).toBe("down");
    expect(sampleVivid("flinch", brows[0] - 1).mouth!).toBeLessThan(-0.45);
    expect(Math.abs(sampleVivid("flinch", brows[0] + 80).mouth!)).toBeLessThan(0.2);
    expect(sampleVivid("flinch", VIVID.flinch.durationMs - 1).mouth!).toBeGreaterThan(0.6);
    // Each face's own mouth and blush are reached once its ease is over.
    expect(faceLookAt("hop", 400)).toEqual(VIVID_FACE_LOOK.arch);
    expect(faceLookAt("dizzy", 1000)!.blush).toBeCloseTo(1, 5);
    expect(faceLookAt("hop", VIVID.hop.durationMs)).toBeNull();
    // With motion reduced the faces swap whole, as before: the stylesheet's own rules draw them.
    for (const name of VIVID_REACTIONS) expect(sampleVividStill(name, 300).mouth).toBeNull();
    // The loop writes the three numbers on the mouth and the blush themselves, only when a reaction face is up.
    expect(berry).toMatch(/mouths: Array\.from\(node\.querySelectorAll<SVGElement>\("\.berry-stack \.bb-smile"\)\)/);
    expect(berry).toMatch(/putOn\(parts\.mouths, "--vivid-mouth", tall\.toFixed\(2\)\);/);
    expect(berry).toMatch(/putOn\(parts\.blushes, "--vivid-blush", blush\.toFixed\(2\)\);/);
    expect(berry).toMatch(/delete node\.dataset\.mouth;/);
    expect(css).toMatch(/\.berry-origin\[data-mouth\] \.berry-stack \.bb-eyes \.bb-smile \{\s*transform: scale\(var\(--vivid-mouth-x, 1\), var\(--vivid-mouth, 1\)\);\s*transition: none;/);
    expect(css).toMatch(/\.berry-origin\[data-mouth\] \.berry-stack \.bb-eyes \.bb-blush \{\s*opacity: var\(--vivid-blush, 0\);/);
    for (const name of ["--vivid-mouth", "--vivid-mouth-x", "--vivid-blush"]) expect(css).toMatch(new RegExp(`@property ${name} \\{\\s*syntax: "<number>";\\s*inherits: false;`));
    // The colour, the glow and the badge fade over 100 to 200 ms and never in a frame: at 60 frames a second no
    // frame takes off more than a tenth of the colour.
    expect(VIVID_COLOUR.outMs).toBeGreaterThanOrEqual(100);
    for (const name of VIVID_REACTIONS) {
      let before = sampleVivid(name, 0, 160);
      for (let t = 1000 / 60; t <= VIVID[name].durationMs; t += 1000 / 60) {
        const s = sampleVivid(name, t, 160);
        expect(before.colour - s.colour, `${name} colour at ${Math.round(t)} ms`).toBeLessThanOrEqual(0.1);
        expect(before.badge - s.badge, `${name} badge at ${Math.round(t)} ms`).toBeLessThanOrEqual(0.1);
        before = s;
      }
    }
  });

  it("the status tint turns with the face in a spin, and holds still with motion reduced", () => {
    expect(css).toMatch(/\.berry-vivid-tint \{[^}]*transform-origin: 32px 34px;[^}]*rotate: calc\(var\(--vivid-spin, 0\) \* 1deg\);/);
    expect(berry).toMatch(/querySelectorAll<SVGElement \| HTMLElement>\("\.bb-turn, \.berry-vivid-tint, \.berry-vivid-badge-turn, \.berry-vivid-badge"\)/);
    expect(css).toMatch(/\.berry-origin\[data-motion="still"\] \.berry-vivid-tint,/);
    expect(css).toMatch(/html\[data-motion="reduced"\] \.berry-origin \.berry-vivid-tint,/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.berry-origin \.berry-vivid-tint,\s*\.berry-origin \.berry-vivid-badge-turn,/);
  });
});
