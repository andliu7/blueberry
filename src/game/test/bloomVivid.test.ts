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
  swapBlinks,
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
import { blinkNow, cueExplore, lookHoldMs, startBlink, startExplore, stepBlink, stepExplore, type LookTarget } from "../mascot/bloomExplorer";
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
      ["arrive", "dizzy", "flinch", "hello", "hint", "hop", "leave", "poke", "poke2", "rest", "spin", "think", "triumph", "twist", "wave"].sort(),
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
    expect(VIVID.dizzy.durationMs).toBeLessThanOrEqual(3000);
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

  it("duck before the wave: 6 percent wide, 9 percent short, the face blank for four frames, the arm out before the eyes are back", () => {
    const low = sampleVivid("wave", f(5));
    expect(low.sx).toBeCloseTo(1.06, 2);
    expect(low.sy).toBeCloseTo(0.91, 2);
    expect(low.y).toBeLessThan(-0.1);
    // Eyes off the face (more than half a body down) from frame 3 to frame 7.
    for (const frame of [3, 4, 5, 6, 7]) expect(sampleVivid("wave", f(frame)).eyeY).toBeGreaterThanOrEqual(0.5);
    // The arm springs out at the bottom of the duck: nothing, then a stub, an elastic overshoot, full length.
    expect(sampleVivid("wave", f(4)).hand).toBe(0);
    expect(sampleVivid("wave", f(4) + f(1)).hand).toBeCloseTo(0.35, 2);
    expect(sampleVivid("wave", f(4) + f(2)).hand).toBeCloseTo(1.08, 2);
    expect(sampleVivid("wave", f(4) + f(3)).hand).toBeCloseTo(1, 2);
    expect(sampleVivid("wave", f(7)).eyeY).toBeGreaterThanOrEqual(0.5);
    expect(sampleVivid("wave", f(10)).eyeY).toBeLessThan(0.05);
  });

  it("wave: three swings 0.42 s apart, a 5 degree counter lean, eyes toward the arm, then a hop of a tenth", () => {
    const run = frames("wave");
    // The low points of the swing, where the arm touches the body (the follow-through's settle is not one).
    const lows = run.filter((s, i) => i > 0 && i < run.length - 1 && s.hand === 1 && s.handDeg < 25 && s.handDeg < run[i - 1]!.handDeg && s.handDeg <= run[i + 1]!.handDeg);
    expect(lows).toHaveLength(3);
    expect(lows[1]!.t - lows[0]!.t).toBeGreaterThan(400);
    expect(lows[1]!.t - lows[0]!.t).toBeLessThan(440);
    expect(Math.max(...run.map((s) => s.lean))).toBeCloseTo(5, 0);
    expect(Math.max(...run.map((s) => s.x))).toBeCloseTo(0.07, 2);
    expect(Math.max(...run.map((s) => s.eyeX))).toBeCloseTo(0.1, 2);
    expect(Math.max(...run.map((s) => s.y))).toBeCloseTo(0.11, 2);
    expect(run.some((s) => s.eyes === "shut")).toBe(true);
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
    expect(overAt[1]).toBeGreaterThanOrEqual(366);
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
    // The happy face is on from the first frame to the end of the turn and well past it.
    for (let t = 0; t <= VIVID.spin.bodyDoneMs; t += FRAME_MS) expect(sampleVivid("spin", t, 160).eyes, `at ${Math.round(t)} ms`).toBe("arch");
    expect(VIVID.spin.sparkles).toEqual({ atMs: f(2), count: 6, driftMs: 560 });
    expect(Math.max(...frames("spin").map((s) => s.y))).toBeCloseTo(0.17, 2);
    expect(Math.min(...frames("spin").map((s) => s.x))).toBeCloseTo(-0.2, 2);
  });

  it("flinch: a small squash, a look down held 600 ms, then plain open eyes, never the blush smile", () => {
    const run = frames("flinch");
    const squash = Math.min(...run.map((s) => s.sy));
    expect(squash).toBeGreaterThanOrEqual(0.85);
    expect(squash).toBeLessThanOrEqual(0.9);
    expect(sampleVivid("flinch", 0).eyes).toBe("down");
    expect(sampleVivid("flinch", 599).eyes).toBe("down");
    expect(sampleVivid("flinch", 640).eyes).toBe("down");
    const faces = VIVID.flinch.eyes.map(([, eyes]) => eyes);
    expect(faces).toEqual(["down", "open", null]);
    expect(VIVID.flinch.eyes[1]![0]).toBeGreaterThanOrEqual(600);
    expect(VIVID.flinch.eyes[1]![0]).toBeLessThanOrEqual(720);
    // Nothing negative outlasts a second.
    expect(VIVID.flinch.durationMs).toBeLessThanOrEqual(1000);
    // The face lifts back over about 100 ms, not in one frame.
    expect(sampleVivid("flinch", 700).eyeY).toBeGreaterThan(0);
    expect(sampleVivid("flinch", 700).eyeY).toBeLessThan(0.09);
  });

  it("hint: no squash after the badge's jolt, a 6 percent even swell, up in five frames and down slower", () => {
    for (const s of frames("hint").filter((s) => s.t >= 100 && s.t <= VIVID.hint.bodyDoneMs)) expect(s.sx).toBeCloseTo(s.sy, 5);
    const up = sampleVivid("hint", f(5));
    expect(up.sx).toBeCloseTo(1.06, 2);
    expect(up.y).toBeCloseTo(0.19, 2);
    expect(VIVID.hint.bodyDoneMs - f(7)).toBeGreaterThan(f(5));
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

  it("poke: 17 percent wide and 19 percent short on frame 2, knocked 0.08 sideways, rebound 9 percent tall, done by frame 11", () => {
    const hit = sampleVivid("poke", f(2));
    expect(hit.sx).toBeCloseTo(1.17, 2);
    expect(hit.sy).toBeCloseTo(0.81, 2);
    expect(hit.x).toBeCloseTo(-0.08, 2);
    // The rebound dies away: 6 percent tall, 2 percent short, rest. No held pose.
    expect(sampleVivid("poke", f(5)).sy).toBeCloseTo(1.06, 2);
    expect(sampleVivid("poke", f(8)).sy).toBeCloseTo(0.98, 2);
    expect(sampleVivid("poke", f(6)).sy).not.toBeCloseTo(sampleVivid("poke", f(7)).sy, 3);
    expect(VIVID.poke.bodyDoneMs).toBe(f(11));
    expect(sampleVivid("poke", 0).eyes).toBe("squeeze");
    expect(sampleVivid("poke2", 0).eyes).toBe("grumpy");
    expect(sampleVivid("poke2", 0).status).toBe("huff");
  });

  it("dizzy: spirals one frame after the squash bottoms out, a 6 degree wobble of about 1.2 a second that dies to about half, then a smile", () => {
    expect(sampleVivid("dizzy", f(2)).eyes).toBe("grumpy");
    expect(sampleVivid("dizzy", f(3)).eyes).toBe("spiral");
    // The body springs back to its own size by frame 4 and stays there (round 4: no swell).
    expect(sampleVivid("dizzy", f(4)).sx).toBeCloseTo(1, 5);
    const run = frames("dizzy").filter((s) => s.eyes === "spiral");
    const peaks = run.filter((s, i) => i > 0 && i < run.length - 1 && s.lean > run[i - 1]!.lean && s.lean >= run[i + 1]!.lean && s.lean > 1);
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    expect(peaks[0]!.lean).toBeGreaterThan(5);
    expect(peaks[0]!.lean).toBeLessThanOrEqual(6);
    // 1.1 to 1.3 wobbles a second.
    expect(peaks[1]!.t - peaks[0]!.t).toBeGreaterThanOrEqual(1000 / 1.3);
    expect(peaks[1]!.t - peaks[0]!.t).toBeLessThanOrEqual(1000 / 1.1);
    const lastPeak = peaks[peaks.length - 1]!;
    expect(lastPeak.lean).toBeLessThan(peaks[0]!.lean * 0.65);
    expect(sampleVivid("dizzy", 2500 + VIVID_COLOUR.faceLagMs).eyes).toBe("arch");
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

  it("resting breathes slowly: 6 percent of its height every 3.2 s with a slow sway, at least 1.5 px on a small berry", () => {
    const breath = VIVID.rest.breath!;
    expect(breath.periodMs).toBe(3200);
    const heights = Array.from({ length: 61 }, (_, i) => sampleVivid("rest", breath.fromMs + i * 50).sy);
    expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(0.06, 2);
    // About 7 px at the top of a 160 px berry, where round 3's 3 percent was barely seen.
    expect((Math.max(...heights) - Math.min(...heights)) * bodyPxFor(160)).toBeGreaterThanOrEqual(6);
    const small = Array.from({ length: 61 }, (_, i) => sampleVivid("rest", breath.fromMs + i * 50, 36).sy);
    expect((Math.max(...small) - Math.min(...small)) * bodyPxFor(36)).toBeGreaterThanOrEqual(VIVID_SMALL.breathFloorPx - 0.01);
    // It starts from the settled pose, with no jump.
    expect(sampleVivid("rest", breath.fromMs + 1).sy).toBeCloseTo(sampleVivid("rest", breath.fromMs).sy, 3);
  });

  it("leave: a goodbye wave, then a duck with a squash, then a 560 ms flight up to the top bar's size", () => {
    // The arm out over three frames, one 0.42 s wave and its follow-through, two frames back in.
    const bye = f(3) + 420 + f(3) + f(2);
    expect(sampleVivid("leave", bye + f(4)).sx).toBeCloseTo(1.13, 2);
    expect(sampleVivid("leave", bye + f(4)).y).toBeLessThan(0);
    const end = VIVID.leave.durationMs;
    expect(sampleVivid("leave", end).opacity).toBe(0);
    // It ends at the top bar berry's size (36 of 160 px), not at a speck.
    expect(sampleVivid("leave", end).sx).toBeGreaterThan(0.2);
    expect(sampleVivid("leave", end).sx).toBeLessThan(0.26);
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
          const peak = Math.max(...run.map((s) => Math.abs(s[channel]))) * body;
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
    // The 36 px hop, flinch and poke in screen pixels.
    const hop = Math.max(...Array.from({ length: 30 }, (_, i) => sampleVivid("hop", i * 20, 36).y)) * bodyPxFor(36);
    expect(hop).toBeGreaterThanOrEqual(6 - 0.05);
    const flinch = Math.min(...Array.from({ length: 30 }, (_, i) => sampleVivid("flinch", i * 10, 36).sy));
    expect(flinch).toBeLessThanOrEqual(0.805);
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
    // Round 7: it runs about a third past where it is going and settles back, both ways.
    const followRun = Array.from({ length: 60 }, (_, i) => gazeFollowAt(0, 1, VIVID_GAZE.followDelayMs + (VIVID_GAZE.followMs * i) / 59));
    expect(Math.max(...followRun)).toBeGreaterThan(1.25);
    expect(Math.max(...followRun)).toBeLessThan(1.4);
    expect(Math.max(...followRun) * VIVID_GAZE.leanDeg).toBeCloseTo(6, 0);
    const homeRun = Array.from({ length: 60 }, (_, i) => gazeFollowAt(1, 0, VIVID_GAZE.followDelayMs + (VIVID_GAZE.followMs * i) / 59));
    expect(Math.min(...homeRun)).toBeLessThan(-0.25);
    expect(homeRun[59]).toBeCloseTo(0, 5);
    // Round 6: 3 to 6 degrees, and a 1 to 2 px shift at every size.
    expect(VIVID_GAZE.leanDeg).toBeGreaterThanOrEqual(3);
    expect(VIVID_GAZE.leanDeg).toBeLessThanOrEqual(6);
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

  it("a face that changes as the colour leaves lands in the middle of the fade (round 4)", () => {
    expect(VIVID_COLOUR.faceLagMs).toBe(VIVID_COLOUR.outMs / 2);
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      for (const end of colourEnds(name)) {
        for (const [at] of VIVID[name].eyes) {
          if (at < end || at > end + VIVID_COLOUR.outMs) continue;
          checked += 1;
          expect(at - end, `${name} face at ${at}`).toBe(VIVID_COLOUR.outMs / 2);
          // And the badge has just gone at that moment, so a mark never outlives its face.
          expect(sampleVivid(name, at).badge, `${name} badge at the face change`).toBeLessThanOrEqual(0.001);
          expect(sampleVivid(name, at - 20).badge, `${name} badge just before`).toBeGreaterThan(0);
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(7);
    // The flinch's face lifts after the amber starts to leave, not with it.
    expect(VIVID.flinch.eyes[1]![0]).toBe(600 + VIVID_COLOUR.faceLagMs);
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

  it("the spin turns only the face and crown, at a steady pace, and never under 64 px", () => {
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
    for (const size of [36, 48, 63]) {
      for (const name of VIVID_REACTIONS) {
        for (const s of reelFrames(name, size)) expect(Math.abs(s.spin), `${name} at ${size} px`).toBe(0);
      }
    }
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
    // The colour wash and the glow are not in the drawing at all, so nothing turns them.
    expect(mark).not.toMatch(/vivid-tint|vivid-glow/);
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

  it("the wave rocks the body with every stroke, about 5 degrees, the outline and face with it", () => {
    const run = frames("wave");
    const strokes = run.filter((s, i) => i > 0 && i < run.length - 1 && s.hand === 1 && s.handDeg < 25 && s.handDeg < run[i - 1]!.handDeg && s.handDeg <= run[i + 1]!.handDeg);
    expect(strokes).toHaveLength(3);
    for (const s of strokes) {
      // At the bottom of each stroke the body is leaned toward the arm.
      expect(s.lean).toBeGreaterThanOrEqual(4);
      expect(s.lean).toBeLessThanOrEqual(6);
      expect(s.skew).toBeGreaterThan(2);
      expect(s.lean + s.tilt).toBeGreaterThanOrEqual(8);
    }
    // And it swings back between strokes.
    expect(Math.min(...run.map((s) => s.lean))).toBeLessThanOrEqual(-3);
  });

  it("dizzy wobbles: the body, the face and the outline tip together, dying away", () => {
    const spell = frames("dizzy").filter((s) => s.eyes === "spiral");
    expect(Math.max(...spell.map((s) => s.tilt))).toBeGreaterThan(6);
    expect(Math.max(...spell.map((s) => s.skew))).toBeGreaterThan(3);
    expect(Math.min(...spell.map((s) => s.skew))).toBeLessThan(-2);
    const early = Math.max(...spell.filter((s) => s.t < 900).map((s) => Math.abs(s.lean)));
    const late = Math.max(...spell.filter((s) => s.t > 1800).map((s) => Math.abs(s.lean)));
    expect(late).toBeLessThan(early * 0.75);
  });

  it("leave says goodbye for about half a second (happy eyes and one wave of the arm) before it goes", () => {
    // Round 7: open eyes for the stroke down, the smile from the stroke back up.
    expect(sampleVivid("leave", 0).eyes).toBe("open");
    expect(sampleVivid("leave", f(3) + 210).eyes).toBe("arch");
    const bye = frames("leave").filter((s) => s.t <= f(3) + 420 + f(3) + f(2));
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
    expect(berry).toMatch(/writeUnsquash\(node, writtenRef\.current, bodyScale\(pose, breathe, sample\)\)/);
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

  it("the spin picks up, turns at one steady readable pace, and lands in a 1.10/0.90 squash with a frame in between", () => {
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
    // The landing: round as it touches, one frame part way, then 1.10/0.90.
    const touch = sampleVivid("spin", 940);
    expect(touch.y).toBeCloseTo(0, 5);
    expect(touch.sx).toBeCloseTo(1, 2);
    const between = sampleVivid("spin", 973);
    expect(between.sx).toBeGreaterThan(1.03);
    expect(between.sx).toBeLessThan(1.08);
    const land = sampleVivid("spin", 1007);
    expect(land.sx).toBeCloseTo(1.1, 2);
    expect(land.sy).toBeCloseTo(0.9, 2);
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

  it("the second poke hits harder than the first: a 1.25/0.75 squash, a 15 px knock, a shudder", () => {
    const one = liveFrames("poke", 160);
    const two = liveFrames("poke2", 160);
    expect(Math.min(...two.map((s) => s.sy))).toBeLessThanOrEqual(0.76);
    expect(Math.max(...two.map((s) => s.sx))).toBeGreaterThanOrEqual(1.24);
    expect(Math.min(...two.map((s) => s.sy))).toBeLessThan(Math.min(...one.map((s) => s.sy)) - 0.04);
    const knock = (run: typeof one, size: number) => Math.max(...run.map((s) => Math.abs(s.x))) * bodyPxFor(size);
    expect(knock(two, 160)).toBeGreaterThanOrEqual(14.5);
    expect(knock(two, 160)).toBeGreaterThan(knock(one, 160) * 1.4);
    // Still further than the first on the 36 px berry, where both would otherwise sit on the 6 px floor.
    expect(knock(liveFrames("poke2", 36), 36)).toBeGreaterThan(knock(liveFrames("poke", 36), 36) + 2);
    // The shudder: the sideways motion turns back at least four times before the body settles.
    const xs = two.filter((s) => s.t <= VIVID.poke2.bodyDoneMs).map((s) => s.x);
    let turns = 0;
    for (let i = 2; i < xs.length; i++) if ((xs[i]! - xs[i - 1]!) * (xs[i - 1]! - xs[i - 2]!) < 0) turns += 1;
    expect(turns).toBeGreaterThanOrEqual(4);
    // The mark lands with the face on the first frame.
    expect(sampleVivid("poke2", 0).eyes).toBe("grumpy");
    expect(sampleVivid("poke2", 0).status).toBe("huff");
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
      return name !== "leave" && (spec.holdEnd || spec.durationMs - spec.bodyDoneMs >= 300);
    });
    expect(holds).toEqual(expect.arrayContaining(["poke", "poke2", "hint", "think", "rest", "hop", "flinch"]));
    for (const name of holds) {
      const spec = VIVID[name];
      expect(spec.breath, `${name} breathes`).toBeDefined();
      const from = spec.bodyDoneMs;
      const until = spec.holdEnd ? from + 3000 : spec.durationMs;
      for (const size of [160, 36]) {
        const heights: number[] = [];
        for (let t = from; t <= until; t += 1000 / 60) heights.push(sampleVivid(name, t, size).sy);
        const px = (Math.max(...heights) - Math.min(...heights)) * bodyPxFor(size);
        expect(px, `${name} at ${size} px`).toBeGreaterThanOrEqual(name === "rest" && size === 160 ? 6 : 1.4);
      }
    }
    // The held breath only ever grows the body (an inhale), so it never squashes a settled pose.
    expect(VIVID_HOLD.depth).toBeGreaterThanOrEqual(0.02);
    expect(VIVID_HOLD.swayDeg).toBeGreaterThanOrEqual(1);
    // Thinking is still breathing long after it started.
    const late = Array.from({ length: 90 }, (_, i) => sampleVivid("think", 5000 + i * 20).sy);
    expect(Math.max(...late) - Math.min(...late)).toBeGreaterThan(0.02);
  });

  it("leaving flies to the top bar along an arc over 500 to 700 ms, shrinking to its size there, never in two frames", () => {
    const run = liveFrames("leave", 160);
    const shrinkStart = run.find((s, i) => i > 0 && s.sx < run[i - 1]!.sx && s.t > 300)!.t;
    const gone = VIVID.leave.durationMs;
    expect(sampleVivid("leave", gone).opacity).toBe(0);
    expect(gone - shrinkStart).toBeGreaterThanOrEqual(500);
    expect(gone - shrinkStart).toBeLessThanOrEqual(700);
    const sxAt = (t: number) => sampleVivid("leave", t).sx;
    // Round 7: it goes somewhere. Up at least a body and a half and across to the left, toward the top bar's corner.
    const last = sampleVivid("leave", gone, 160);
    expect(last.y * bodyPxFor(160)).toBeGreaterThanOrEqual(150);
    expect(last.x * bodyPxFor(160)).toBeLessThanOrEqual(-40);
    // An arc: half way through, it has done most of the climb but little of the crossing.
    const half = sampleVivid("leave", (shrinkStart + gone) / 2, 160);
    expect(half.y / last.y).toBeGreaterThan(0.75);
    expect(half.x / last.x).toBeLessThan(0.6);
    // Still visible for most of the flight: it fades only at the very end.
    expect(sampleVivid("leave", gone - 140).opacity).toBe(1);
    // In the top bar, where it already lives, the flight is a short 14 px.
    expect(sampleVivid("leave", gone, 36).y * bodyPxFor(36)).toBeCloseTo(14, 1);
    // At 30 frames a second, no frame loses more than a quarter of the size.
    for (let t = shrinkStart; t < gone; t += FRAME_MS) expect(sxAt(t) - sxAt(t + FRAME_MS), `at ${Math.round(t)} ms`).toBeLessThan(0.25);
    // Round 6: it flies up toward the top bar as it goes, most of a body (round 5's 23 px still read as melting in place, critic).
    const rise = (sampleVivid("leave", gone, 160).y - Math.min(...run.map((s) => s.y))) * bodyPxFor(160);
    expect(sampleVivid("leave", gone, 160).y * bodyPxFor(160)).toBeGreaterThanOrEqual(60);
    expect(rise).toBeGreaterThan(70);
  });

  it("dizzy keeps its own size through the whole daze", () => {
    for (const s of liveFrames("dizzy").filter((s) => s.eyes === "spiral")) {
      if (s.t < f(4) || s.t > VIVID.dizzy.bodyDoneMs) continue;
      expect(s.sx, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 3);
      expect(s.sy, `at ${Math.round(s.t)} ms`).toBeCloseTo(1, 3);
    }
  });

  it("the wave goes from shut eyes straight to the happy arches, with no open-eye frame between, and its hop squashes", () => {
    const faces = VIVID.wave.eyes.map(([, eyes]) => eyes);
    const shut = faces.indexOf("shut");
    expect(faces[shut + 1]).toBe("arch");
    // Live, frame by frame: once the eyes shut they never show open again.
    const run = liveFrames("wave");
    const firstShut = run.findIndex((s) => s.eyes === "shut");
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
    // The twist: two whole-body swings of 25 degrees each way, four sign changes, in about 400 ms.
    expect(Math.max(...twist.map((s) => s.lean))).toBeGreaterThanOrEqual(24);
    expect(Math.min(...twist.map((s) => s.lean))).toBeLessThanOrEqual(-24);
    const swinging = twist.filter((s) => Math.abs(s.lean) > 10);
    let flips = 0;
    for (let i = 1; i < swinging.length; i++) if (Math.sign(swinging[i]!.lean) !== Math.sign(swinging[i - 1]!.lean)) flips += 1;
    expect(flips).toBeGreaterThanOrEqual(3);
    expect(swinging[swinging.length - 1]!.t - swinging[0]!.t).toBeLessThanOrEqual(450);
    // The top of the body moves 10 px or more each way: a size nobody misses in the top bar.
    expect(leanPx(Math.max(...twist.map((s) => s.lean)), 36)).toBeGreaterThan(10);
    // The hop: a squash to 0.80 and a 6 px hop, with the body nearly upright.
    expect(Math.min(...hop.map((s) => s.sy))).toBeLessThanOrEqual(0.805);
    expect(Math.max(...hop.map((s) => Math.abs(s.lean)))).toBeLessThan(10);
    // The twist never squashes like the hop (only the tick's 4 percent jolt), and lifts half as high.
    expect(Math.min(...twist.map((s) => s.sy))).toBeGreaterThanOrEqual(0.95);
    expect(Math.max(...twist.map((s) => s.y)) * bodyPxFor(36)).toBeLessThan(Math.max(...hop.map((s) => s.y)) * bodyPxFor(36) - 2);
    // No face turned against the body and no skewed outline: the frames the critic read as a glitch are gone.
    expect(Math.max(...twist.map((s) => Math.abs(s.tilt)))).toBe(0);
    expect(Math.max(...twist.map((s) => Math.abs(s.skew)))).toBe(0);
    expect(VIVID.twist.squashes).not.toBe(true);
  });

  it("every hold has one visible secondary motion, at least the floor on the 36 px berry", () => {
    const holds = VIVID_REACTIONS.filter((name) => {
      const spec = VIVID[name];
      return name !== "leave" && (spec.holdEnd || spec.durationMs - spec.bodyDoneMs >= 300);
    });
    expect(holds).toEqual(expect.arrayContaining(["poke", "poke2", "think", "hop", "rest", "hint", "flinch", "triumph", "twist", "dizzy"]));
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
        expect(px, `${name} at ${size} px`).toBeGreaterThanOrEqual(size < 64 ? VIVID_SMALL.beatFloorPx - 0.01 : 1);
      }
    }
    expect(VIVID_SMALL.beatFloorPx).toBeGreaterThanOrEqual(1);
    // The ones the critic named, each with its own kind of beat.
    expect(VIVID.poke.beats?.[0]?.kind).toBe("wobble");
    expect(VIVID_HOLD_BEAT.settle.deg).toBe(3);
    expect(VIVID.poke2.beats?.[0]?.kind).toBe("pulse");
    expect(VIVID_HOLD_BEAT.pulse.scale).toBeCloseTo(1.3, 5);
    expect(VIVID_HOLD_BEAT.pulse.cycles).toBe(2);
    expect(VIVID.think.beats?.[0]?.kind).toBe("look");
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

  it("the spin turns the body too: a 15 degree lean and a 1.08/0.94 stretch into the turn, with the face on the whole way", () => {
    const run = live("spin");
    const turning = run.filter((s) => s.t >= 330 && s.t <= 560);
    // Lean into the turn of at least 12 degrees (round 4: 5.6), with the badge jolt's lean on top.
    expect(Math.max(...turning.map((s) => s.lean))).toBeGreaterThanOrEqual(12);
    for (const s of turning) {
      expect(s.sx, `at ${Math.round(s.t)} ms`).toBeGreaterThanOrEqual(1.06);
      expect(s.sy, `at ${Math.round(s.t)} ms`).toBeLessThanOrEqual(0.96);
    }
    // Round 6: the face turns flat with the body and is never hidden (round 5 showed a plain ball for seven frames, critic).
    for (const name of ["spin", "triumph"] as const) {
      for (const s of live(name)) expect(s.eyes, `${name} at ${Math.round(s.t)} ms`).not.toBe("away");
      for (const s of live(name, 36)) expect(s.eyes).not.toBe("away");
      for (let t = 0; t <= VIVID[name].durationMs; t += 33) expect(sampleVividStill(name, t).eyes).not.toBe("away");
    }
    expect(sampleVivid("spin", 450).eyes).toBe("arch");
  });

  it("at 36 px the gaze moves the eyes 6.5 units like every size, with a 5 degree lean, and dizzy shows crosses and sways 10 degrees", () => {
    const small = gazeUnitsAt(36);
    expect(small.pupil + small.face).toBeCloseTo(VIVID_GAZE.travelUnits, 5);
    expect(((small.face + small.pupil) * 36) / 64).toBeGreaterThanOrEqual(3.5);
    expect(VIVID_GAZE.leanDeg).toBe(4.5);
    expect(gazeUnitsAt(160).face + gazeUnitsAt(160).pupil).toBeCloseTo(VIVID_GAZE.travelUnits, 5);
    // Dizzy at 36 px: crosses where a large berry has spirals, and a 10 degree sway.
    const dizzy = live("dizzy", 36);
    expect(dizzy.some((s) => s.eyes === "cross")).toBe(true);
    expect(dizzy.some((s) => s.eyes === "spiral")).toBe(false);
    expect(live("dizzy", 160).some((s) => s.eyes === "spiral")).toBe(true);
    expect(Math.max(...dizzy.map((s) => s.lean))).toBeGreaterThanOrEqual(9.5);
    expect(sampleVividStill("dizzy", 1000, 36).eyes).toBe("cross");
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
    expect(hello.durationMs).toBeLessThanOrEqual(1200);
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
    expect(Math.max(...run.map((s) => s.lean))).toBeGreaterThanOrEqual(3);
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
    // Round 7: the widest size is the default at every size, widened to 8.2 by 14.8 (width over height 0.55; the reel's is 0.58).
    expect(VIVID_FACE.size).toBe("xlarge");
    const chosen = eyeGeometry();
    expect(chosen.w).toBeCloseTo(8.2, 5);
    expect(chosen.h).toBeCloseTo(14.8, 5);
    expect(chosen.w / chosen.h).toBeGreaterThanOrEqual(0.53);
    expect(chosen.w / chosen.h).toBeLessThanOrEqual(0.58);
    // Solid at 36 px: each eye is at least 4 px across there, and the gap between them at least 4 px.
    expect((chosen.w * 36) / 64).toBeGreaterThanOrEqual(4);
    expect(((chosen.R - chosen.L - chosen.w) * 36) / 64).toBeGreaterThanOrEqual(4);
    for (const size of ["medium", "large", "xlarge"] as const) {
      const g = eyeGeometry(size);
      expect(g.h / base.eyeH, size).toBeGreaterThanOrEqual(1.4);
      expect(g.h / base.eyeH, size).toBeLessThanOrEqual(1.85);
      expect(g.w / base.eyeW, size).toBeGreaterThanOrEqual(1.2);
      // Still tall rounded capsules, clearly taller than wide.
      expect(g.h / g.w, size).toBeGreaterThanOrEqual(1.75);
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
      // The two dizzy spirals (each reaching 4 k from its centre) never touch.
      expect(g.R - g.L, size).toBeGreaterThanOrEqual(8 * g.k);
    }
    // The bigger eyes still read as the reel's: they sit close (about a third of the width apart, one eye's width between them) and a little high of the middle.
    const big = eyeGeometry();
    expect((big.R - big.L) / BODY).toBeLessThanOrEqual(0.36);
    expect(big.R - big.L - big.w).toBeGreaterThanOrEqual(big.w * 0.9);
    const mark = readFileSync(new URL("../mascot/BlueberryMark.tsx", import.meta.url), "utf8");
    // A capsule: a rectangle whose corners are half its width, so the ends are fully round.
    expect(mark).toMatch(/<rect x=\{cx - w \/ 2\} y=\{Y - h \/ 2\} width=\{w\} height=\{h\} rx=\{w \/ 2\}/);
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
    expect(gazeBody(1, 56).leanDeg).toBeGreaterThanOrEqual(3);
    expect(gazeBody(1, 56).leanDeg).toBeLessThanOrEqual(6);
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

  it("explores on its own (round 7): no fixed order, half the looks chained, holds of 0.4 to 2.5 s, all eight directions, real places", () => {
    const { looks, until, homeMs, longestHome } = simulate(10);
    // About half the looks go straight on from another look instead of from the student.
    const chained = looks.filter((l) => l.chained).length / looks.length;
    expect(chained).toBeGreaterThan(0.38);
    expect(chained).toBeLessThan(0.62);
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
    expect(homeMs / until).toBeGreaterThan(0.15);
    expect(homeMs / until).toBeLessThan(0.45);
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

  it("the body is never a statue (round 7): a 3 to 4 s breath of 1.5 percent and a slow drift, off under every reduced motion switch", () => {
    expect(VIVID_LIFE.breathMs).toBeGreaterThanOrEqual(3000);
    expect(VIVID_LIFE.breathMs).toBeLessThanOrEqual(4000);
    expect(VIVID_LIFE.breath).toBeCloseTo(0.015, 5);
    expect(VIVID_LIFE.driftDeg).toBeLessThan(1);
    // On the 36 px berry the breath still moves the top of the body most of a pixel.
    expect(VIVID_LIFE.breathSmall * 2 * bodyPxFor(36)).toBeGreaterThanOrEqual(1.2);
    // The breath: taller and narrower, then shorter and wider, the same amount each way, and the drift under it.
    const quarter = VIVID_LIFE.breathMs / 4;
    expect(lifeAt(quarter, false).sy).toBeCloseTo(1 + VIVID_LIFE.breath, 5);
    expect(lifeAt(quarter, false).sx).toBeCloseTo(1 - VIVID_LIFE.breath / 2, 5);
    expect(lifeAt(3 * quarter, false).sy).toBeCloseTo(1 - VIVID_LIFE.breath, 5);
    expect(lifeAt(quarter, true).sy).toBeCloseTo(1 + VIVID_LIFE.breathSmall, 5);
    expect(lifeAt(VIVID_LIFE.driftMs / 4, false).deg).toBeCloseTo(VIVID_LIFE.driftDeg, 5);
    expect(lifeAt(0, false)).toEqual({ sx: 1, sy: 1, deg: 0 });
    // It is never still for a second: inside any one second the top of the 160 px body travels a visible part of a pixel, or the lean changes.
    for (let from = 0; from < 60000; from += 500) {
      const heights: number[] = [];
      const leans: number[] = [];
      for (let t = from; t <= from + 1000; t += VIVID_LIFE.stepMs) {
        heights.push(lifeAt(t, false).sy * bodyPxFor(160));
        leans.push(lifeAt(t, false).deg);
      }
      const travelled = Math.max(...heights) - Math.min(...heights) + (Math.max(...leans) - Math.min(...leans));
      expect(travelled, `from ${from} ms`).toBeGreaterThan(0.3);
    }
    const css = readFileSync(new URL("../mascot/bloom-vivid.css", import.meta.url), "utf8");
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    // The loop writes it on the layer inside the berry, at most every stepMs (20 a second), never on the boot loader's berry.
    expect(VIVID_LIFE.stepMs).toBeGreaterThanOrEqual(40);
    expect(berry).toMatch(/const lifeLayer = onLoader \? null : /);
    expect(berry).toMatch(/else if \(now - lifeWrittenAt >= VIVID_LIFE\.stepMs\)/);
    expect(berry).toMatch(/lifeLayer\.style\.transform = `rotate\(/);
    // It pivots at the feet.
    expect(css).toMatch(/\.berry-origin:not\(#boot \.berry-origin\) \.berry-stack \{\s*transform-origin: 50% 89%/);
    // Off with motion reduced: the app's switch clears it in the loop, the loop does not run at all under the
    // system setting or the gallery's switch, and the stylesheet holds the layer still under all three.
    expect(berry).toMatch(/if \(appStill\) \{\s*if \(lifeShown\) \{\s*lifeShown = false;\s*lifeLayer\.style\.removeProperty\("transform"\)/);
    expect(css).toMatch(/\.berry-origin\[data-motion="still"\] \.berry-stack,\s*html\[data-motion="reduced"\] \.berry-origin \.berry-stack \{\s*transform: none !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.berry-origin \.berry-stack \{\s*transform: none !important/);
    // The poke never freezes after the bounce: a jiggle of the body and a tremble of the eyes for the next 700 ms.
    const jiggle = VIVID.poke.beats?.find((b) => b.kind === "jiggle");
    expect(jiggle).toBeDefined();
    let still = 0;
    let longestStill = 0;
    let before = sampleVivid("poke", VIVID.poke.bodyDoneMs, 160);
    for (let t = VIVID.poke.bodyDoneMs + FRAME_MS; t <= VIVID.poke.durationMs - 100; t += FRAME_MS) {
      const s = sampleVivid("poke", t, 160);
      const moved = Math.abs(s.sx - before.sx) * bodyPxFor(160) > 0.25 || Math.abs(s.eyeX - before.eyeX) * bodyPxFor(160) > 0.25 || Math.abs(s.lean - before.lean) > 0.25;
      still = moved ? 0 : still + FRAME_MS;
      longestStill = Math.max(longestStill, still);
      before = s;
    }
    expect(longestStill).toBeLessThanOrEqual(100);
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
    expect(longest).toBeLessThanOrEqual(VIVID_BLINK.closeMs + 1000 / 60 + 1);
    // Round 7: never over 120 ms, even with that frame.
    expect(longest).toBeLessThanOrEqual(120);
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
    expect(VIVID_ARM.length / BODY).toBeGreaterThanOrEqual(0.25);
    expect(VIVID_ARM.length / BODY).toBeLessThanOrEqual(0.31);
    // Round 7: the capsule about 15 percent of the body thick (it was 11.5 drawn, 7 to 8 measured), the round hand 25 to 27 percent across.
    expect(VIVID_ARM.thick / BODY).toBeGreaterThanOrEqual(0.15);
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
      expect(Math.max(...swing), name).toBeGreaterThan(VIVID_ARM.high + 3);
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
    expect(berry).toMatch(/rx=\{VIVID_ARM\.thick \/ 2\}/);
    expect(berry).not.toMatch(/berry-vivid-leaf/);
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

  it("no one-frame face swap at the end of a reaction: the old face gives way inside a blink", () => {
    let checked = 0;
    for (const name of VIVID_REACTIONS) {
      let before: (typeof VIVID)[VividReaction]["eyes"][number][1] = null;
      for (const [at, eyes] of VIVID[name].eyes) {
        if (swapBlinks(before, eyes)) {
          checked += 1;
          // Shut on the very frame the face changes and the next, half open on the third.
          expect(reactionLidAt(name, at), `${name} at ${at}`).toBe("shut");
          expect(reactionLidAt(name, at + f(1)), `${name} at ${at}`).toBe("shut");
          expect(reactionLidAt(name, at + f(2)), `${name} at ${at}`).toBe("half");
        }
        before = eyes;
      }
    }
    // The poke, the second poke, the hop, the twist, the spin, lesson complete, dizzy's smile and its end, arrive, the wave, hello.
    expect(checked).toBeGreaterThanOrEqual(10);
    expect(swapBlinks("arch", null)).toBe(true);
    expect(swapBlinks("spiral", "arch")).toBe(true);
    expect(swapBlinks("open", "arch")).toBe(false);
    // The live berry blinks through any face change, even one the table did not plan (a reaction cut short).
    const berry = readFileSync(new URL("../mascot/Berry.tsx", import.meta.url), "utf8");
    expect(berry).toMatch(/if \(swapBlinks\(lastFace, face\)\) blinker = blinkNow\(blinker, now\);/);
  });

  it("the dead holds are filled, thinking looks up and blinks, and rest is awake: open eyes, a breath, a slow look", () => {
    // The holds the critic timed (poke 0.94 s, hop 0.53 s, lesson complete 0.83 s, thinking 1.6 s): never 270 ms without a change.
    const holds: [VividReaction, number, number][] = [["poke", f(11), 1150], ["hop", f(19), 1100], ["triumph", f(33), 1800], ["think", 400, 3000]];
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
