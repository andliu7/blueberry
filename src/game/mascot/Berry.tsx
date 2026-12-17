/**
 * The berry on screen: the flat mark, driven by the imported behaviour machine.
 *
 * Mood and behaviour compose, per docs/DESIGN-TOKENS.md. The page asks for a
 * BEHAVIOUR on a game event (correct resolves to bounce, wrong to squash, a
 * milestone to celebrate) and the face follows from the behaviour's own `mood`
 * when it names one, else from the `mood` prop. Nothing here wires an event to
 * a mood directly; that is the rule in CLAUDE.md and the whole reason the two
 * axes were kept apart in the sibling repo.
 *
 * HOW IT RUNS. berryBehaviour.ts only samples poses; it owns no clock. This
 * component runs the clock: one requestAnimationFrame loop (a ref holds the
 * frame id so unmount can cancel it) blends the previous pose toward the
 * current behaviour's pose over `blendMs`, then writes the result as a CSS
 * transform. A transform is a compositor-only property, so the berry animates
 * without triggering layout on the page around it.
 *
 * Event behaviours return to `idle` when they finish; the `returnTo` field on
 * the config says so and this loop honours it. A new behaviour arriving mid
 * flight retargets the blend rather than queueing, which is the machine's
 * "interruptible" guarantee: feedback never waits behind a finishing hop.
 *
 * Under prefers-reduced-motion the loop does not start and the berry holds the
 * rest pose with the requested mood, which is the representative static frame
 * the tokens document asks for: the face still says what happened.
 *
 * THE THIRD AND FOURTH AXES, added 2026-08-27 for docs/MASCOT.md.
 *
 * `state` is what the berry is MADE OF, and `costume` is what it is wearing.
 * Neither one is allowed to grow this loop. There is still exactly one rAF, it
 * still writes exactly one transform, and it gained exactly two terms: the
 * state's `liftExtra` folds into the pose's own lift, and `jitterPx` adds a
 * sub-pixel positional wobble. Everything else a state does is declarative CSS
 * on the elements below, keyed off `data-state` and a handful of custom
 * properties, which is why adding a state costs no frames.
 *
 * Two of those CSS effects are not transforms and that is deliberate: `darken`
 * is a filter and the halo is a border. Both are set ONCE when the state
 * changes and never animated, so neither is on the per-frame path the 60fps
 * budget measures. The rule the budget actually needs is that nothing which
 * runs every frame touches layout or paint, and nothing here does.
 *
 * `swayOverride` is honoured by scaling the pose's tilt, not by rewriting the
 * keyframes. When a state does not override (every state but `aromatic`), the
 * scale is 1 and the motion is bit for bit what it was before this prop
 * existed, which is the point: an aromatic berry stops leaning and no other
 * berry changes at all.
 *
 * `recoverMs` is on the shape and is deliberately NOT a timer in here. A state
 * belongs to whatever put the berry in it, and a component that cleared its own
 * props would fight its owner. The caller reads `STATE_SHAPE[state].recoverMs`
 * and clears the state; the gallery does exactly that as the worked example.
 *
 * THE 3D UPGRADE IS NOT HERE. The sibling repo's blueberry-bot-3d.tsx is 725
 * lines over three, @react-three/fiber, motion/react and a heart burst
 * component. Importing it means importing motion, which this app does not
 * carry yet; that is a Phase 5 human gate question (the webfont and motion
 * payload decision noted in theme.css), so the flat mark stands alone for now
 * and the upgrade is one lazy import away when the owner wants it.
 *
 * THE LOOK, added 2026-10-24 for documentation/BLOOM-STATES-SPEC.md.
 *
 * The eyes now point where the mood says (`MoodShape.lookX/lookY`, defined
 * since the start and read by nothing until now), or where `lookAt` says when
 * the caller passes one. On top of that, while an ambient behaviour runs and no
 * `lookAt` is set, a seeded glance (berryGlance.ts) looks off every 3 to 6s and
 * back. The loop stays one rAF writing one transform: the glance is two custom
 * properties written only when the clock flips, and the travel is a CSS
 * transition in bloom-motion.css.
 *
 * THE VIVID REACTIONS, added 2026-12-14. Short, decisive reactions tied to real
 * events (bloomVivid.ts holds every number). They ride the same single loop:
 * while one plays, the loop asks `sampleVivid` for the body, the eyes and the
 * status colour at this moment, folds the body into the one transform it
 * already writes, and writes an attribute only on the frame a face or colour
 * changes. A screen can ask for one by name (`vivid` plus `vividKey`), and the
 * behaviours screens already ask for (bounce, celebrate, wave, peek, sigh) are
 * routed to their new reaction by `vividForBehaviour`, so no screen had to be
 * rewritten. The loop also stops while the berry is scrolled off screen.
 *
 * ROUND 2, 15 Dec 2026, after a blind critic compared round 1 with the reel.
 * - The size is passed to the sampler, so a 36 px berry's hop and knock are
 *   never under 6 px and its squash reaches 0.80 (bloomVivid.ts, VIVID_SMALL).
 * - A spin no longer turns the whole element. The loop writes the angle as a
 *   custom property and only the crown, the face and the costume turn
 *   (BlueberryMark.tsx); the body's light, shine and the colour wash stay put.
 * - A reaction that starts while another is moving eases from the pose it is
 *   in over 80 ms instead of jumping (blendVivid).
 * - A reaction's first drawn frame is already one frame in, so a poke shows
 *   on the very next frame after the press.
 * - Between reactions the eyes look at things (the pointer, the answer tray)
 *   and the body follows a moment later (VIVID_GAZE). The idle breath and
 *   lean are cut, apart from the boot loader's berry.
 *
 * ROUND 3, 15 Dec 2026, after the critic's second pass.
 * - The status colour fades out over 180 ms instead of vanishing in a frame.
 *   The sampler says how strong it is; the loop writes that strength, and
 *   also fades out a colour that is cut off by anything else (a held
 *   thinking pose cleared, a new reaction, the mood changing).
 * - The body can lean like a jelly (a skew about its feet), and the face and
 *   crown can tip on their own, so a round body visibly rocks in the wave,
 *   the dizzy spell and the goodbye.
 * - The badge is drawn at its own size whatever the body's squash, and on a
 *   small berry it sits above and to the right, off the face.
 * - A small berry plays a hop where a large one spins.
 *
 * ROUND 7, 15 Dec 2026, after the critic's sixth pass (3 wins, 9 ties, 2 losses).
 * - The loop also writes a slow breath and drift on the layer inside the
 *   berry, twenty times a second, so the body is never a statue between
 *   looks (bloomVivid.ts, VIVID_LIFE). Not with motion reduced.
 * - The explorer has no fixed order: eight directions, a new starting number
 *   for its dice each time the berry appears, looks that lead straight to
 *   other looks, and the pointer as one place among the others.
 * - The body's follow runs a third past where it is going and settles back.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import "./bloom-motion.css";
import "./bloom-vivid.css";
import {
  STATUS_LOOK,
  VIVID,
  VIVID_BLEND_MS,
  VIVID_COLOUR,
  VIVID_EXPLORE,
  VIVID_GAZE,
  VIVID_IDLE,
  VIVID_LIFE,
  VIVID_RETRIGGER_MS,
  VIVID_SMALL,
  badgeLevel,
  VIVID_ARM,
  asideCandidates,
  blendVivid,
  blinkPhaseAt,
  octantOf,
  helloScreenKey,
  swapBlinks,
  leanInAt,
  lifeAt,
  needsHello,
  pickExplore,
  gazeUnitsAt,
  gazeBody,
  gazeFollowAt,
  gazeToward,
  reactionAtSize,
  sampleVivid,
  sampleVividStill,
  statusForMood,
  swapTimes,
  vividForBehaviour,
  type EyeSize,
  type GazeOctant,
  type VividEyes,
  type VividLid,
  type VividReaction,
  type VividSample,
  type VividStatus,
} from "./bloomVivid";
import {
  BEHAVIOURS,
  MODIFIERS,
  blendPose,
  poseAt,
  type BerryBehaviour,
  type SampledPose,
} from "./berryBehaviour";
import { resolveLook, type BerryLook, type BerryMood } from "./berryMood";
import { frameGlance, startGlance, type GlanceClock } from "./berryGlance";
import { blinkNow, cueExplore, startBlink, startExplore, stepBlink, stepExplore, type BlinkClock as VividBlinkClock, type ExploreClock, type LookTarget } from "./bloomExplorer";
import { GLANCE } from "./bloomMotion";
import {
  STATE_LABEL,
  STATE_SHAPE,
  composeStateAndMood,
  type BerryState,
  type StateShape,
} from "./berryState";
import type { BerryCostume } from "./berryCostume";
import { loadStateStyles } from "./berryStateStyles";
import { BlueberryMark } from "./BlueberryMark";
import { clamp01 } from "@/lib/helpers";

const REST: SampledPose = { scaleY: 1, scaleX: 1, scaleZ: 1, lift: 0, tilt: 0, pitch: 0 };

function transformFor(
  pose: SampledPose,
  breathe: number,
  sizePx: number,
  shape: StateShape,
  jitterX: number,
  jitterY: number,
  vivid: VividSample | null = null,
  follow: { readonly leanDeg: number; readonly xPx: number; readonly yPx?: number } = NO_FOLLOW,
): string {
  // lift is in body radii; the mark's body radius is 23 of 64 viewBox units.
  const liftPx = -(pose.lift + shape.liftExtra) * sizePx * (23 / 64);
  const scaleY = pose.scaleY * (1 + breathe);
  const scaleX = pose.scaleX * (1 - breathe * 0.5);
  // A state that pins sway scales the lean to match. null leaves it untouched.
  const tiltScale = shape.swayOverride === null ? 1 : clamp01(shape.swayOverride);
  // The body following the eyes in a gaze adds a little lean and shift.
  const tiltDeg = pose.tilt * 57.3 * tiltScale + follow.leanDeg;
  jitterX += follow.xPx;
  // A look up lifts the body a little, a look down lowers it (screen y grows downward).
  jitterY += follow.yPx ?? 0;
  if (vivid === null) {
    return (
      `translate(${jitterX.toFixed(2)}px, ${(liftPx + jitterY).toFixed(2)}px)` +
      ` rotate(${tiltDeg.toFixed(2)}deg)` +
      ` scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`
    );
  }
  // A vivid reaction multiplies and adds onto the pose above. Its distances
  // are in body widths and heights; the body is 46 of the drawing's 64 units.
  const bodyPx = sizePx * BODY_FRACTION;
  const x = jitterX + vivid.x * bodyPx;
  const y = liftPx + jitterY - vivid.y * bodyPx;
  // No spin here: a spin turns only the face and crown, inside the drawing,
  // so the body's light and the colour wash stay fixed on screen. The skew
  // leans the outline about the feet; a skew to the left by its angle puts
  // the top to the right, which is what a positive skew in the table means.
  return (
    `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)` +
    ` rotate(${(tiltDeg + vivid.lean).toFixed(2)}deg)` +
    (vivid.skew === 0 ? "" : ` skewX(${(-vivid.skew).toFixed(2)}deg)`) +
    ` scale(${(scaleX * vivid.sx).toFixed(4)}, ${(scaleY * vivid.sy).toFixed(4)})`
  );
}

/**
 * How much the body is stretched across and up on this frame, all causes
 * together. The badge is scaled by the inverse, so a squash never flattens
 * it (critic, round 2: the tick went oval on a 36 px landing).
 */
function bodyScale(pose: SampledPose, breathe: number, vivid: VividSample | null): { readonly x: number; readonly y: number } {
  return {
    x: pose.scaleX * (1 - breathe * 0.5) * (vivid?.sx ?? 1),
    y: pose.scaleY * (1 + breathe) * (vivid?.sy ?? 1),
  };
}

/** Put the inverse of the body's stretch on the element for the badge to read. Written only when it changes. */
function writeUnsquash(node: HTMLElement, written: Written, scale: { readonly x: number; readonly y: number }): void {
  // With no badge showing there is nothing to keep round, so the numbers stay
  // put. Writing them on every frame of a held breath made the browser
  // restyle the whole drawing each frame for a badge that was not there.
  const status = node.dataset.vividStatus as VividStatus | undefined;
  const badgeShown = status !== undefined && STATUS_LOOK[status].badge !== null;
  const ux = !badgeShown || scale.x === 0 ? 1 : 1 / scale.x;
  const uy = !badgeShown || scale.y === 0 ? 1 : 1 / scale.y;
  if (Math.abs(ux - written.unsquashX) < 0.0005 && Math.abs(uy - written.unsquashY) < 0.0005) return;
  written.unsquashX = ux;
  written.unsquashY = uy;
  node.style.setProperty("--vivid-unsquash-x", ux.toFixed(4));
  node.style.setProperty("--vivid-unsquash-y", uy.toFixed(4));
}

/**
 * The colour a still sample shows (reduced motion, or a frozen gallery
 * frame): the reaction's own when it has one, else the one the mood carries
 * (thinking), at full strength.
 */
function colourOf(sample: VividSample | null, baseStatus: VividStatus): ShownColour {
  if (sample !== null && sample.status !== "none") return { status: sample.status, level: sample.colour, badge: sample.badge };
  const level = STATUS_LOOK[baseStatus].tint ? 1 : 0;
  return { status: baseStatus, level, badge: level };
}

/** The status colour as it is drawn: which status, how strongly, and how strongly its badge shows (0 to 1 each). */
interface ShownColour {
  readonly status: VividStatus;
  readonly level: number;
  readonly badge: number;
}

/** The body circle's width as a fraction of the berry's box (46 of 64 drawing units). */
const BODY_FRACTION = 46 / 64;
/** No gaze follow: the body stands where the pose puts it. */
const NO_FOLLOW = { leanDeg: 0, xPx: 0, yPx: 0 } as const;

/** No jitter: one shared object, so a still berry makes no garbage for it. */
const NO_NOISE = { x: 0, y: 0 } as const;

/** A frame that takes longer than this is a stall, not a slow frame (three frames at 60 a second). */
const STALL_MS = 50;
/** What a frame is expected to take, the part of a stalled frame that still counts as time passing. */
const FRAME_BUDGET_MS = 1000 / 60;

/** One vivid reaction in flight. */
interface VividRun {
  readonly name: VividReaction;
  /** The loop's clock when it began. -1 until the loop has seen its first frame of it. */
  startedAt: number;
  /** True when it came from a behaviour name rather than the `vivid` prop, so the behaviour's chain carries on after it. */
  readonly mapped: boolean;
  /** The body as it was when this reaction cut in on another one still moving, to ease from. null when it started from rest. */
  readonly from: VividSample | null;
}

/** What the loop last wrote to the element, so it only writes again when something changes. */
interface Written {
  eyes: VividEyes | null;
  status: VividStatus;
  eyeX: number;
  eyeY: number;
  opacity: number;
  hand: number;
  handDeg: number;
  spin: number;
  /** The badge's own size, 1 is normal (a pulse while a face is held). */
  mark: number;
  /** How strongly the status colour shows, 0 to 1. */
  level: number;
  /** How strongly the badge shows, 0 to 1. */
  badge: number;
  /** The inverse of the body's stretch, which the badge is scaled by. */
  unsquashX: number;
  unsquashY: number;
}

const NOTHING_WRITTEN = (): Written => ({ eyes: null, status: "none", eyeX: 0, eyeY: 0, opacity: 1, hand: 0, handDeg: 0, spin: 0, mark: 1, level: -1, badge: -1, unsquashX: 1, unsquashY: 1 });

/**
 * Put a reaction's face, colour, eye offset, arm and stars onto the element.
 * Shared by the loop, the reduced motion clock and a frozen gallery frame, so
 * all three draw a sample the same way. Each write is skipped when the value
 * has not changed, which is most frames.
 */
function writeVivid(
  node: HTMLElement,
  arm: Element | null,
  written: Written,
  sample: VividSample | null,
  colour: ShownColour,
): VividStatus {
  const eyes = sample?.eyes ?? null;
  if (eyes !== written.eyes) {
    written.eyes = eyes;
    if (eyes === null) delete node.dataset.eyes;
    else node.dataset.eyes = eyes;
  }
  const status = colour.status;
  if (status !== written.status) {
    written.status = status;
    if (status === "none") delete node.dataset.vividStatus;
    else node.dataset.vividStatus = status;
  }
  // The colour's strength: the tint, the glow and the badge all read it.
  const level = Math.round(Math.max(0, Math.min(1, colour.level)) * 1000) / 1000;
  if (level !== written.level) {
    written.level = level;
    node.style.setProperty("--vivid-level", level.toFixed(3));
  }
  // The badge's own strength: it leaves over the first half of the colour's
  // fade, so it is gone when the face changes back (bloomVivid.ts, badgeLevel).
  const badge = Math.round(Math.max(0, Math.min(1, colour.badge)) * 1000) / 1000;
  if (badge !== written.badge) {
    written.badge = badge;
    node.style.setProperty("--vivid-badge-level", badge.toFixed(3));
  }
  const eyeX = sample?.eyeX ?? 0;
  const eyeY = sample?.eyeY ?? 0;
  if (eyeX !== written.eyeX || eyeY !== written.eyeY) {
    written.eyeX = eyeX;
    written.eyeY = eyeY;
    node.style.setProperty("--vivid-eye-x", eyeX.toFixed(3));
    node.style.setProperty("--vivid-eye-y", eyeY.toFixed(3));
  }
  const opacity = sample?.opacity ?? 1;
  if (opacity !== written.opacity) {
    written.opacity = opacity;
    if (opacity === 1) node.style.removeProperty("opacity");
    else node.style.opacity = opacity.toFixed(3);
  }
  const hand = sample?.hand ?? 0;
  const handDeg = sample?.handDeg ?? 0;
  if (arm instanceof SVGSVGElement && (hand !== written.hand || handDeg !== written.handDeg)) {
    written.hand = hand;
    written.handDeg = handDeg;
    writeArm(arm, hand, handDeg);
  }
  // The badge's pulse while a face is held: its size, which the stylesheet multiplies into the badge's scale.
  const mark = Math.round((sample?.mark ?? 1) * 1000) / 1000;
  if (mark !== written.mark) {
    written.mark = mark;
    if (mark === 1) node.style.removeProperty("--vivid-mark");
    else node.style.setProperty("--vivid-mark", mark.toFixed(3));
  }
  // The face and crown turn by the spin plus their own small tilt.
  const spin = (sample?.spin ?? 0) + (sample?.tilt ?? 0);
  if (spin !== written.spin) {
    written.spin = spin;
    // The angle the face and crown turn to. Only that inner layer reads it,
    // so the stars, the light and the colour wash never turn.
    if (spin === 0) node.style.removeProperty("--vivid-spin");
    else node.style.setProperty("--vivid-spin", spin.toFixed(2));
  }
  return status;
}

/**
 * Pose the two parts of the waving arm (VIVID_ARM) for one frame. `hand` is
 * how far it is out (0 tucked away, a little over 1 at the elastic pop) and
 * `handDeg` its angle above level. The capsule grows along its length from
 * its pivot at the body's side, and is a little thinner while it is a stub,
 * so it reads as something growing out of the body rather than appearing.
 * The round hand on the other side pops a beat ahead of it, hugging the body
 * at first and moving out as it reaches full size, and bobs with the swing.
 */
function writeArm(arm: SVGSVGElement, hand: number, handDeg: number): void {
  const near = arm.querySelector<SVGGElement>(".berry-arm-near");
  const far = arm.querySelector<SVGGElement>(".berry-arm-far");
  const { pivotX, pivotY, farX, farY, farR, farOut, farBob, high, low } = VIVID_ARM;
  if (near !== null) {
    const thick = hand <= 0 ? 0 : Math.min(1, 0.6 + 0.4 * hand);
    near.style.transformOrigin = `${pivotX}px ${pivotY}px`;
    near.style.transform = hand <= 0 ? "scale(0)" : `rotate(${(-handDeg).toFixed(1)}deg) scale(${hand.toFixed(3)}, ${thick.toFixed(3)})`;
  }
  if (far !== null) {
    const grow = Math.max(0, Math.min(1, hand * 1.7));
    const out = Math.max(0, Math.min(1, (hand - 0.35) / 0.65)) * farOut;
    // The bob follows the swing: up a little as the arm swings high, down as it swings low.
    const bob = ((handDeg - (high + low) / 2) / (high - low)) * farBob;
    far.style.transformOrigin = `${farX + farR}px ${farY}px`;
    far.style.transform = grow <= 0 ? "scale(0)" : `translate(${(-out).toFixed(2)}px, ${(-bob).toFixed(2)}px) scale(${grow.toFixed(3)})`;
  }
}

/**
 * True the first time a screen asks for its hello this visit, and from then
 * on false, so only one berry on a screen waves and only once. The list
 * lives in the tab's session storage; when storage is blocked it lives in
 * this module, which lasts as long as the page.
 */
const helloDone: string[] = [];
function claimHello(): boolean {
  const screen = helloScreenKey(window.location.hash);
  let done: string[] = helloDone;
  try {
    const stored = window.sessionStorage.getItem(VIVID_EXPLORE.helloStorageKey);
    if (stored !== null) done = JSON.parse(stored) as string[];
  } catch {
    // Storage blocked or unreadable: the module's own list stands in.
  }
  if (!needsHello(done, screen)) return false;
  const next = [...done, screen];
  helloDone.push(screen);
  try {
    window.sessionStorage.setItem(VIVID_EXPLORE.helloStorageKey, JSON.stringify(next));
  } catch {
    // Nothing to do: the module's list still stops a second wave this visit.
  }
  return true;
}

/** The six spokes the stars fly along, in degrees. Uneven on purpose, so the ring does not look stamped. */
const STAR_SPOKES = [-152, -98, -38, 22, 74, 141];
const STAR_PATH = "M12 0 C12.8 7 17 11.2 24 12 C17 12.8 12.8 17 12 24 C11.2 17 7 12.8 0 12 C7 11.2 11.2 7 12 0 Z";

/**
 * Deterministic wobble. Two sines at incommensurate frequencies never repeat on
 * a period an eye can spot, and unlike Math.random they produce the same frame
 * for the same clock, so a capture of a carbocation is reproducible.
 */
function jitterAt(now: number): { x: number; y: number } {
  return {
    x: Math.sin(now * 0.031) * Math.sin(now * 0.0117),
    y: Math.sin(now * 0.027 + 1.7) * Math.sin(now * 0.0143),
  };
}

/** Sparks and smoke are a fixed handful of CSS animated dots, never a particle engine. */
const PARTICLES = [0, 1, 2, 3];

/* ------------------------------------------------------------------ blink -- */

/**
 * The blink, which berryBehaviour has always described and nothing has ever
 * drawn.
 *
 * `MODIFIERS.blink` carries closeMs, an irregular gap and a double chance, and
 * it sat unread while the mark held its eyes open forever. A blind judge read
 * the pathway's Bloom as "sitting in the corner as a static logo", which is
 * exactly what a face with no eyelids is. The lid itself is CSS (see the blink
 * block in mascot.css); this is only the clock, and it runs inside the rAF loop
 * that is already there rather than adding a timer of its own.
 *
 * DETERMINISTIC ON PURPOSE. A capture has to be reproducible, and Math.random
 * would make every frame burst a different face. A tiny linear congruential
 * generator gives the irregularity the modifier asks for and gives the same
 * sequence every run, which is the same reason jitterAt is two sines rather
 * than noise.
 */
const BLINK_SEED = 0x9e3779b9;
/**
 * How long after the berry appears the first blink lands.
 *
 * Inside the first second, and deliberately shorter than the modifier's own
 * minimum gap: arriving on a screen and holding a dead stare for three seconds
 * is the thing being fixed, and a person entering a room blinks sooner than
 * their resting rate. Every gap after this one is the modifier's.
 */
const FIRST_BLINK_MS = 820;
/** The pause inside a double blink. People blink twice in a row surprisingly often. */
const DOUBLE_GAP_MS = 190;

interface BlinkClock {
  seed: number;
  /** When the lid next closes, and when it opens again. Absolute rAF times. */
  closeAt: number;
  openAt: number;
  closed: boolean;
  /** True while the second half of a double is still owed. */
  owed: boolean;
}

export interface BerryProps {
  /** An explicit mood wins over the behaviour's own. Omit it to let the behaviour decide. */
  readonly mood?: BerryMood | undefined;
  /** The behaviour to play. Changing it retargets the blend mid flight. */
  readonly behaviour?: BerryBehaviour;
  /** A counter the caller bumps to replay the same event behaviour twice in a row. */
  readonly behaviourKey?: number;
  /** What the berry is made of. See berryState.ts and docs/MASCOT.md. */
  readonly state?: BerryState;
  /** What it is wearing. Cosmetic; it never affects mood, behaviour or state. */
  readonly costume?: BerryCostume;
  /**
   * 0 to 1, the Charge meter. Only read when `state` is `charged`: it drives the
   * halo's thickness, and 0 renders it flat grey rather than removing it,
   * because an empty meter still has to be visibly a meter.
   */
  readonly chargeLevel?: number;
  /**
   * Behaviours to play AFTER `behaviour` finishes, in order. This is how
   * "squash then bounce" and "bounce x n" are expressed without a new
   * keyframe track: each entry replays an existing event behaviour, and each
   * successive entry is scaled up a little (see GAIN_STEP) so a combo reads as
   * escalating rather than as a loop. Only event and reactive behaviours with
   * a `returnTo` can be chained from; an ambient one never finishes.
   */
  readonly chain?: readonly BerryBehaviour[];
  /**
   * The berry is mid task. Cosmetic, read only by the lab coat: goggles come
   * down over the eyes while working and sit on the forehead when idle.
   */
  readonly working?: boolean;
  /** Bump to fire three sparkles around the head. 0 draws none. */
  readonly sparkleKey?: number;
  /** Bump to fire the brighter puff that clears a charred berry. 0 draws none. */
  readonly flashKey?: number;
  /**
   * Where to look, -1 to 1 on each axis (positive x is its right, positive y
   * is down). Wins over the mood's own look and pauses the ambient glance.
   * (0, 0) is "at the user". Omit it to let the mood and the glance decide.
   */
  readonly lookAt?: BerryLook | undefined;
  /**
   * A vivid reaction to play now (bloomVivid.ts), replacing whatever reaction
   * is in flight. Bump `vividKey` to play it, or the same one again. Passing
   * undefined with a new key clears a held one (thinking, resting, gone).
   */
  readonly vivid?: VividReaction | undefined;
  readonly vividKey?: number;
  /**
   * Gallery only: draw `vivid` frozen at this many ms into it, with no clock
   * running at all. A contact sheet is a grid of these. With no `vivid` it is
   * the idle berry, and the time is how far into a blink it is.
   */
  readonly frozenAtMs?: number | undefined;
  readonly reducedMotion: boolean;
  readonly sizePx?: number;
  readonly className?: string;
  /** Gallery only: draw the game face's eyes at another of the sizes the owner is choosing between (VIVID_FACE.sizes). */
  readonly eyeSize?: EyeSize;
}

/**
 * How much each chained repeat grows. The third bounce of a combo is 1.4x the
 * first in lift and squash; capped so an eight combo does not leave the card.
 */
const GAIN_STEP = 0.2;
const GAIN_MAX = 1.6;

const NO_CHAIN: readonly BerryBehaviour[] = [];

/** A pose scaled about rest, so a repeat can be bigger without new keyframes. */
function gained(pose: SampledPose, gain: number): SampledPose {
  if (gain === 1) return pose;
  return {
    scaleY: 1 + (pose.scaleY - 1) * gain,
    scaleX: 1 + (pose.scaleX - 1) * gain,
    scaleZ: 1 + (pose.scaleZ - 1) * gain,
    lift: pose.lift * gain,
    tilt: pose.tilt * gain,
    pitch: pose.pitch * gain,
  };
}

const SPARKLES = [0, 1, 2];

export function Berry({
  mood,
  behaviour = "idle",
  behaviourKey = 0,
  state = "neutral",
  costume,
  chargeLevel,
  chain = NO_CHAIN,
  working = false,
  sparkleKey = 0,
  flashKey = 0,
  lookAt,
  vivid,
  vividKey = 0,
  frozenAtMs,
  reducedMotion,
  sizePx = 96,
  className = "",
  eyeSize,
}: BerryProps) {
  const nodeRef = useRef<HTMLDivElement>(null);
  // The vivid reaction in flight, what was last written for it, and the two
  // extra elements it moves (the waving arm and the stars' holder).
  const vividRef = useRef<VividRun | null>(null);
  const writtenRef = useRef<Written>(NOTHING_WRITTEN());
  const armRef = useRef<SVGSVGElement>(null);
  // The arm's colour, its own per berry, for the same reason the mark's ids are (BlueberryMark.tsx).
  const armGradientId = `bb-arm${useId()}`;
  // True for the boot loader's berry, which keeps the classic face; found before the first paint.
  const [onBoot, setOnBoot] = useState(false);
  useLayoutEffect(() => {
    setOnBoot(nodeRef.current?.closest("#boot") != null);
  }, []);
  // The body as the loop last drew it, so a reaction that cuts in can ease from there.
  const lastSampleRef = useRef<VividSample | null>(null);
  // The size, for the sampler, read by functions that outlive a render.
  const sizeRef = useRef(sizePx);
  sizeRef.current = sizePx;
  // Which reaction's stars and arm are drawn, and a counter that remounts
  // them so the stars' animation restarts. State, because it changes what
  // React renders; it changes once per reaction, never per frame.
  const [fx, setFx] = useState<{ readonly name: VividReaction; readonly key: number } | null>(null);
  const fxCountRef = useRef(0);
  // The reduced motion clock's timers, and the latest props the loop reads.
  const stillTimersRef = useRef<number[]>([]);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const frozen = frozenAtMs !== undefined;
  const frameRef = useRef<number | null>(null);
  // The blend's "from" pose and when the current behaviour started. Refs, not
  // state: they change 60 times a second and must never cause a React render.
  const fromPoseRef = useRef<SampledPose>(REST);
  const startedAtRef = useRef<number>(0);
  const currentRef = useRef<BerryBehaviour>(behaviour);
  const lastPoseRef = useRef<SampledPose>(REST);
  // What is still to play after the current behaviour, and how many repeats
  // deep we are (the escalation index). Refs for the same reason as above.
  const queueRef = useRef<BerryBehaviour[]>([]);
  const gainIndexRef = useRef(0);
  const blinkRef = useRef<BlinkClock>({ seed: BLINK_SEED, closeAt: 0, openAt: 0, closed: false, owed: false });
  const chainRef = useRef(chain);
  chainRef.current = chain;
  // Null until the loop starts, so the first glance counts from the first frame.
  const glanceRef = useRef<GlanceClock | null>(null);
  // Read by the loop without restarting it; the same trick as chainRef above.
  const lookAtRef = useRef(lookAt);
  lookAtRef.current = lookAt;

  // The mood the caller asked for, and the status it carries with no reaction
  // playing (thinking is the only one). Refs, so the loop reads the latest.
  const moodRef = useRef<BerryMood | undefined>(mood);
  moodRef.current = mood;
  const baseStatusRef = useRef<VividStatus>("none");

  /** Draw one still sample: the face and the colour, nothing that travels. */
  const drawStill = (name: VividReaction | null, tMs: number) => {
    const node = nodeRef.current;
    if (node === null) return;
    const sample = name === null ? null : sampleVividStill(name, tMs, sizeRef.current);
    const colour = colourOf(sample, baseStatusRef.current);
    const was = writtenRef.current.status;
    if (colour.status === "none" && STATUS_LOOK[was].tint && writtenRef.current.level > 0) {
      // A colour cut off (a held pose cleared): keep its name with the
      // strength at 0, so the stylesheet's short fade can take it out, and
      // drop the name once the fade is over.
      writeVivid(node, null, writtenRef.current, sample, { status: was, level: 0, badge: 0 });
      stillTimersRef.current.push(
        window.setTimeout(() => {
          if (writtenRef.current.level === 0) writeVivid(node, null, writtenRef.current, sample, colourOf(sample, baseStatusRef.current));
        }, VIVID_COLOUR.outMs),
      );
      return;
    }
    writeVivid(node, null, writtenRef.current, sample, colour);
  };

  /** Begin a reaction. The loop picks it up on its next frame; with motion reduced, timers walk its face changes instead. */
  const startVivid = (asked: VividReaction, mapped: boolean) => {
    // A small berry plays a hop where a large one spins.
    const name = reactionAtSize(asked, sizeRef.current);
    // Cutting in on a reaction still in flight: remember where the body is, so the new one eases from there.
    const from = vividRef.current !== null ? lastSampleRef.current : null;
    vividRef.current = { name, startedAt: -1, mapped, from };
    const spec = VIVID[name];
    if (spec.sparkles !== undefined || spec.tracks.hand !== undefined) {
      fxCountRef.current += 1;
      setFx({ name, key: fxCountRef.current });
    } else {
      setFx(null);
    }
    for (const id of stillTimersRef.current) window.clearTimeout(id);
    stillTimersRef.current = [];
    if (!reducedRef.current) return;
    // Reduced motion: no loop is running, so wake only on the frames the
    // eyes or the colour change, and hand the face back at the end.
    for (const at of swapTimes(name)) {
      const last = at >= spec.durationMs;
      stillTimersRef.current.push(
        window.setTimeout(() => {
          if (last && !spec.holdEnd) {
            vividRef.current = null;
            drawStill(null, 0);
          } else {
            drawStill(name, at);
          }
        }, at),
      );
    }
  };

  /** End whatever reaction is in flight and give the face back to the mood. */
  const stopVivid = () => {
    vividRef.current = null;
    lastSampleRef.current = null;
    setFx(null);
    for (const id of stillTimersRef.current) window.clearTimeout(id);
    stillTimersRef.current = [];
    if (reducedRef.current) drawStill(null, 0);
  };

  const shape = STATE_SHAPE[state];
  // A ref so the loop sees the current state without being torn down and
  // restarted every time the state changes, which would drop the blend.
  const shapeRef = useRef<StateShape>(shape);

  useEffect(() => {
    // A new pace (solvated's slow motion) restarts the idle clock from the
    // current pose; scaling the old elapsed time would jump it to a new phase.
    if ((shape.pace ?? 1) !== (shapeRef.current.pace ?? 1) && BEHAVIOURS[currentRef.current].family === "ambient") {
      fromPoseRef.current = lastPoseRef.current;
      startedAtRef.current = performance.now();
    }
    shapeRef.current = shape;
  }, [shape]);

  // The four lazy chemical states fetch their stylesheet on first use (berryStateStyles.ts).
  useEffect(() => {
    loadStateStyles(state);
  }, [state]);

  useEffect(() => {
    // Retarget: the pose we are leaving from is wherever we are right now.
    fromPoseRef.current = lastPoseRef.current;
    startedAtRef.current = performance.now();
    currentRef.current = behaviour;
    // A new event replaces whatever was queued: feedback never waits behind
    // the tail of the last combo.
    queueRef.current = [...chainRef.current];
    gainIndexRef.current = 0;
    // A behaviour that has a vivid reaction plays that instead of its old pose
    // track. One that has none leaves a reaction asked for by name alone (the
    // settle after a miss must not cut the smile a flinch ends on), but it
    // does end a reaction the previous behaviour started.
    // A reaction asked for by name is never cut short by one a behaviour maps
    // to: a poke that starts on the press keeps playing when the click that
    // follows asks for a hop.
    const mapped = vividForBehaviour(behaviour, moodRef.current);
    const namedInFlight = vividRef.current !== null && !vividRef.current.mapped;
    if (mapped !== null && !namedInFlight) startVivid(mapped, true);
    else if (vividRef.current?.mapped === true) stopVivid();
  }, [behaviour, behaviourKey]);

  // A reaction asked for by name. A layout effect, so it is in place before
  // the next frame is drawn (a poke on press must not wait a frame). It runs
  // before the behaviour effect above, so when a screen changes both in one
  // render the named one is already in flight and the mapped one leaves it.
  useLayoutEffect(() => {
    if (frozen) return;
    if (vivid !== undefined) {
      fromPoseRef.current = lastPoseRef.current;
      queueRef.current = [];
      startVivid(vivid, false);
    } else if (vividRef.current !== null && !vividRef.current.mapped) {
      stopVivid();
    }
  }, [vivid, vividKey, frozen]);

  // How far the eyes travel in a look at this size (bloomVivid.ts, VIVID_GAZE),
  // and the face layer's short wait behind the eyes. Written on the element so
  // the stylesheet reads them. The boot loader's berry keeps the stylesheet's
  // own smaller numbers and its older timing.
  useEffect(() => {
    const node = nodeRef.current;
    if (node === null || node.closest("#boot") !== null) return;
    const units = gazeUnitsAt(sizePx);
    node.style.setProperty("--bloom-gaze-face", `${units.face.toFixed(3)}px`);
    node.style.setProperty("--bloom-gaze-pupil", `${units.pupil.toFixed(3)}px`);
    // Up and down as far as sideways (round 6; the old 1 and 1.6 units were the critic's invisible vertical look).
    node.style.setProperty("--bloom-gaze-face-y", `${units.face.toFixed(3)}px`);
    node.style.setProperty("--bloom-gaze-pupil-y", `${units.pupil.toFixed(3)}px`);
    node.style.setProperty("--bloom-glance-move", `${VIVID_GAZE.moveMs}ms`);
    node.style.setProperty("--bloom-glance-lead", `${VIVID_GAZE.faceDelayMs}ms`);
  }, [sizePx]);

  // The timers of the reduced motion clock must not outlive the berry.
  useEffect(
    () => () => {
      for (const id of stillTimersRef.current) window.clearTimeout(id);
    },
    [],
  );

  useEffect(() => {
    if (nodeRef.current !== null && frozenAtMs !== undefined) {
      // A frozen gallery frame: one sample, drawn once, no clock. The CSS
      // animations (the colour fading up, the badge popping, the stars) are
      // held at the same moment by a negative delay, which is how a paused
      // animation is told where it is.
      const node = nodeRef.current;
      const played = vivid === undefined ? undefined : reactionAtSize(vivid, sizePx);
      const sample = played === undefined ? null : reducedMotion ? sampleVividStill(played, frozenAtMs, sizePx) : sampleVivid(played, frozenAtMs, sizePx);
      node.style.transform = transformFor(REST, 0, sizePx, shapeRef.current, 0, 0, sample);
      // A gallery cell can be reused for another reaction, so wipe what the
      // last one wrote before drawing this one; otherwise its badge lingers.
      delete node.dataset.eyes;
      delete node.dataset.vividStatus;
      node.style.removeProperty("--vivid-spin");
      node.style.removeProperty("--vivid-mark");
      node.style.removeProperty("--vivid-unsquash-x");
      node.style.removeProperty("--vivid-unsquash-y");
      node.style.removeProperty("opacity");
      writtenRef.current = NOTHING_WRITTEN();
      const colour = colourOf(sample, baseStatusRef.current);
      writeVivid(node, armRef.current, writtenRef.current, sample, colour);
      writeUnsquash(node, writtenRef.current, bodyScale(REST, 0, sample));
      // How long the status showing has been up, for the badge's pop: from
      // the key that put it up, not the key that started its fade.
      let statusSince = 0;
      if (played !== undefined) {
        let before: VividStatus = "none";
        for (const [at, status] of VIVID[played].status) {
          if (at <= frozenAtMs && status === colour.status && before !== status) statusSince = at;
          before = status;
        }
      }
      node.style.setProperty("--vivid-freeze", `${-(frozenAtMs - statusSince)}ms`);
      node.style.setProperty("--vivid-star-freeze", `${-frozenAtMs}ms`);
      // The lids at that moment: the idle berry part way through an ordinary
      // blink, or a reaction's own blink (one it asks for, or the one that hides
      // a face change). The same frames the live berry draws.
      const lid: VividLid = reducedMotion ? "open" : vivid === undefined ? blinkPhaseAt(frozenAtMs) : (sample?.lid ?? "open");
      if (lid === "open") delete node.dataset.blink;
      else node.dataset.blink = lid === "shut" ? "closed" : "half";
      return;
    }
    if (reducedMotion) {
      // The representative static frame: rest pose, but the state's own lift
      // still applies, so a protonated berry still floats fractionally higher.
      if (nodeRef.current) {
        nodeRef.current.style.transform = transformFor(REST, 0, sizePx, shapeRef.current, 0, 0);
        // Eyes open, and no blink attribute at all, so the lid CSS never
        // applies: a settled frame is a face holding one expression.
        delete nodeRef.current.dataset.blink;
        nodeRef.current.style.removeProperty("--berry-glance-x");
        nodeRef.current.style.removeProperty("--berry-glance-y");
      }
      return;
    }
    // While the boot loader covers the screen (html[data-boot]) nobody can see
    // this berry, and measured on a throttled phone its per-frame work cost
    // about 1.4 s of main thread during boot. Draw one frame so it has its
    // size, then only keep the loop alive until the loader is gone. The berry
    // the Loader portals INTO the boot layer is the one on screen, so it never
    // pauses (pausing it froze the loader's blink).
    let drawn = false;
    let covered = false;
    // Last frame's "glance is free" flag, local to this run of the loop.
    let wasFree = true;
    // Breathing time, advanced each frame at the state's pace, so a pace
    // change slows the breath without jumping its phase.
    let breathMs = 0;
    let lastNow: number | null = null;
    const onLoader = nodeRef.current?.closest("#boot") != null;
    // The boot loader's berry is not part of the vivid pass: it keeps the
    // blink rate and the idle lean it has always had. A game berry blinks on
    // its own clock (bloomExplorer.ts).
    const blinkSpec = MODIFIERS.blink;
    // Never animate off screen. The observer flips this, and a berry that
    // scrolls back into view restarts its own loop.
    let onScreen = true;
    // When the last frame ran, for spotting a stalled one. Null before the first.
    let lastTickAt: number | null = null;
    // The gaze: where the body's follow is heading, where it started, and when the eyes moved (sideways and up or down).
    let followFrom = 0;
    let followTo = 0;
    let followSince = 0;
    let follow = 0;
    let followFromY = 0;
    let followToY = 0;
    let followY = 0;
    // A game berry's two clocks between reactions (bloomExplorer.ts): where it looks and when it blinks.
    // Null until the first frame, so they count from it. The face last drawn, to blink through a face change.
    let explore: ExploreClock | null = null;
    let blinker: VividBlinkClock | null = null;
    let lastFace: VividEyes | null = null;
    let lastLid: VividLid = "open";
    // The body's transform as last written, so an unchanged frame writes nothing.
    let lastTransform = "";
    // The breath and drift (VIVID_LIFE): the layer they are written on, when
    // they were last written, and where in the breath this berry started, so
    // two berries on one screen do not breathe in step.
    const lifeLayer = onLoader ? null : (nodeRef.current?.querySelector<HTMLElement>(".berry-stack") ?? null);
    let lifeWrittenAt = -Infinity;
    let lifeShown = false;
    const lifePhase = Math.random() * VIVID_LIFE.breathMs * VIVID_LIFE.driftMs;
    const lifeSmall = sizePx < VIVID_SMALL.belowPx;
    // The status colour as last drawn, a colour still fading out after
    // whatever showed it stopped, and when the mood's own status last changed.
    let shown: { status: VividStatus; level: number; badge: number; at: number } = { status: "none", level: 0, badge: 0, at: 0 };
    let base: VividStatus = baseStatusRef.current;
    let baseSince = -Infinity;
    // Where the pointer last was, and when. One passive listener per berry.
    let pointer: { x: number; y: number; at: number } | null = null;
    const onPointer = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY, at: performance.now() };
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    // Exploring, for a game berry: the things it has already looked at, the
    // kind of place it looked at last, a look the student caused (pointing at
    // or picking an option, pressing Check), the quiet while they type or
    // draw, the lean in after Check, and the hello wave's moment.
    const seen = new WeakSet<Element>();
    let lastPlace: string | null = null;
    let cue: Element | null = null;
    let checkAt: number | null = null;
    let quietUntil = -Infinity;
    let leanInSince: number | null = null;
    let leanSide = 1;
    let helloAt: number | null = null;
    const elementOf = (target: EventTarget | null): Element | null => (target instanceof Element ? target : null);
    /** The eyes' look toward the middle of an element, or null when it has no size or is the berry itself. */
    const towardElement = (node: HTMLElement, el: Element): { x: number; y: number } | null => {
      if (node.contains(el)) return null;
      const box = node.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return null;
      return gazeToward(r.left + r.width / 2 - (box.left + box.width / 2), r.top + r.height / 2 - (box.top + box.height / 2));
    };
    // Pointing at an option, or pressing one: the eyes go there on the next frame.
    const onOver = (event: PointerEvent) => {
      const option = elementOf(event.target)?.closest(VIVID_EXPLORE.options);
      if (option != null) cue = option;
    };
    const onDown = (event: PointerEvent) => {
      const target = elementOf(event.target);
      if (target === null) return;
      const now = performance.now();
      // Drawing or typing: go quiet.
      if (target.closest(VIVID_EXPLORE.quietOn) !== null) {
        quietUntil = now + VIVID_EXPLORE.quietMs;
        return;
      }
      const check = target.closest(VIVID_EXPLORE.check);
      if (check !== null) {
        // Pressing Check: look at it and lean in toward it until the grade arrives.
        cue = check;
        leanInSince = now;
        const node = nodeRef.current;
        if (node !== null) {
          const a = node.getBoundingClientRect();
          const b = check.getBoundingClientRect();
          leanSide = b.left + b.width / 2 >= a.left + a.width / 2 ? 1 : -1;
        }
        return;
      }
      const option = target.closest(VIVID_EXPLORE.options);
      if (option !== null) cue = option;
    };
    // Picking an option (a tap or the keyboard): a moment later the eyes go to the Check button.
    const onClick = (event: MouseEvent) => {
      if (elementOf(event.target)?.closest(VIVID_EXPLORE.options) != null) checkAt = performance.now() + VIVID_EXPLORE.pickToCheckMs;
    };
    // Typing in a field: go quiet.
    const onKey = (event: KeyboardEvent) => {
      if (elementOf(event.target)?.closest(VIVID_EXPLORE.quietOn) != null) quietUntil = performance.now() + VIVID_EXPLORE.quietMs;
    };
    if (!onLoader) {
      document.addEventListener("pointerover", onOver, { passive: true, capture: true });
      document.addEventListener("pointerdown", onDown, { passive: true, capture: true });
      document.addEventListener("click", onClick, { passive: true, capture: true });
      document.addEventListener("keydown", onKey, { passive: true, capture: true });
    }
    /**
     * Something worth looking at, for the explorer: the pointer if it moved
     * lately, else one of the page's places (VIVID_EXPLORE.places), something
     * new first, never the same kind twice running when there is a choice,
     * and a direction not looked in lately first. Where no place lies in a
     * direction (a berry at the left of the page has nothing to its left), a
     * glance off that way is a candidate too. null for nothing.
     */
    /**
     * Where the page's places are from the berry. Measuring them (a page query
     * and a box read per place) never runs inside an animation frame: it is
     * done in the browser's idle time a little before a look is due, and kept
     * until the page scrolls, resizes or changes screen. A look that falls due
     * before the measure has landed waits for it, a frame or two at most.
     * (A profiler caught the frame-time version at up to 10 ms on a lesson.)
     */
    type Place = { el: Element | null; place: string; weight: number; look: { x: number; y: number }; dir: GazeOctant; kind: "place" | "aside" };
    type Measured = { readonly cx: number; readonly cy: number; readonly found: Place[] };
    let places: Measured | null = null;
    let measureAsked = false;
    let measureTimer: number | null = null;
    let measureIdle: number | null = null;
    const idle = window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const dropPlaces = () => {
      places = null;
    };
    const measurePlaces = (node: HTMLElement): Measured => {
      const box = node.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const found: Place[] = [];
      for (const place of VIVID_EXPLORE.places) {
        for (const el of document.querySelectorAll(place.selector)) {
          if (node.contains(el) || found.length >= 24) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
          const look = gazeToward(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
          if (look === null) continue;
          found.push({ el, place: place.name, weight: place.weight, look, dir: octantOf(look), kind: "place" });
        }
      }
      return { cx, cy, found };
    };
    /** Ask for the places to be measured in idle time (at most once at a time), after `delayMs`. */
    const askMeasure = (delayMs: number) => {
      if (measureAsked || onLoader) return;
      measureAsked = true;
      const run = () => {
        measureIdle = null;
        measureAsked = false;
        const node = nodeRef.current;
        if (node !== null) places = measurePlaces(node);
      };
      measureTimer = window.setTimeout(() => {
        measureTimer = null;
        if (idle.requestIdleCallback !== undefined) measureIdle = idle.requestIdleCallback(run, { timeout: 250 });
        else run();
      }, Math.max(0, delayMs));
    };
    window.addEventListener("resize", dropPlaces, { passive: true });
    window.addEventListener("scroll", dropPlaces, { passive: true, capture: true });
    window.addEventListener("hashchange", dropPlaces);
    const lookTarget = (measured: Measured, roll: number, recent: readonly GazeOctant[]): LookTarget | null => {
      const found = [...measured.found];
      // The pointer, if it moved lately, is one more place: a likely one, but not the only one (round 6 stared at it).
      if (pointer !== null && performance.now() - pointer.at < VIVID_GAZE.pointerFreshMs) {
        const pointerLook = gazeToward(pointer.x - measured.cx, pointer.y - measured.cy);
        if (pointerLook !== null) found.push({ el: null, place: "pointer", weight: VIVID_EXPLORE.pointerWeight, look: pointerLook, dir: octantOf(pointerLook), kind: "place" });
      }
      // A second number out of the same roll, for how far an aside reaches: between asideReachMin and a whole look.
      const second = (roll * 97.13) % 1;
      const reach = VIVID_EXPLORE.asideReachMin + (1 - VIVID_EXPLORE.asideReachMin) * second;
      for (const aside of asideCandidates(found.map((c) => c.dir), recent)) {
        found.push({ el: null, place: `aside-${aside.dir}`, weight: VIVID_EXPLORE.asideWeight, look: { x: aside.look.x * reach, y: aside.look.y * reach }, dir: aside.dir, kind: "aside" });
      }
      const pick = pickExplore(
        found.map((c) => ({ place: c.place, weight: c.weight, seen: c.el === null || seen.has(c.el), dir: c.dir })),
        roll,
        lastPlace,
        recent,
      );
      const chosen = found[pick];
      if (chosen === undefined) return null;
      // Every element of the same kind counts as seen, so a set of options is one new thing, not four.
      for (const c of found) if (c.place === chosen.place && c.el !== null) seen.add(c.el);
      lastPlace = chosen.place;
      return { ...chosen.look, kind: chosen.kind, label: chosen.place };
    };
    const tick = (now: number) => {
      const node = nodeRef.current;
      if (node === null) return;
      if (drawn && !onLoader && document.documentElement.hasAttribute("data-boot")) {
        covered = true;
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      if (covered) {
        // Blend from the frozen pose, as any new behaviour does, so nothing snaps.
        covered = false;
        fromPoseRef.current = lastPoseRef.current;
        startedAtRef.current = now;
      }
      drawn = true;
      // A look coming up: have the places measured in idle time before it is due.
      if (!onLoader && explore !== null && places === null) askMeasure(explore.nextAt - now - 400);
      const name = currentRef.current;
      const config = BEHAVIOURS[name];
      const live = shapeRef.current;
      // The idle clock runs at the state's pace; a reaction always runs at full speed.
      const pace = config.family === "ambient" ? (live.pace ?? 1) : 1;

      // The vivid reaction, if one is in flight. The app's own reduced motion
      // switch is read here each frame (it is one attribute on the html
      // element), because unlike the prop it can flip without a render.
      const appStill = document.documentElement.dataset.motion === "reduced";
      let run = vividRef.current;
      // A stalled frame must not eat a reaction's beats. The event that fires
      // a reaction often makes the screen re-render too, and a slow render
      // lands right on the squash, which is the two frames that matter most.
      // So when a frame arrives late, the reaction's clock is held back by the
      // lost time: it plays a little late rather than skipping ahead.
      const sinceLast = lastTickAt === null ? 0 : now - lastTickAt;
      lastTickAt = now;
      if (run !== null) {
        // The first frame drawn is already one frame in, so the change shows
        // on the very next frame after the event rather than the one after.
        if (run.startedAt < 0) run.startedAt = now - FRAME_BUDGET_MS;
        else if (sinceLast > STALL_MS) run.startedAt += sinceLast - FRAME_BUDGET_MS;
        const spec = VIVID[run.name];
        if (now - run.startedAt >= spec.durationMs && !spec.holdEnd) {
          // Finished. Hand back to the behaviour underneath: the next one in
          // its chain, or wherever it says it returns to, or itself if it holds.
          const next = run.mapped ? queueRef.current.shift() : undefined;
          vividRef.current = null;
          fromPoseRef.current = REST;
          startedAtRef.current = now;
          currentRef.current = next ?? config.returnTo ?? name;
          gainIndexRef.current = 0;
          const follow = vividForBehaviour(currentRef.current, moodRef.current);
          if (next !== undefined && follow !== null) {
            startVivid(follow, true);
            if (vividRef.current !== null) (vividRef.current as VividRun).startedAt = now;
          }
          run = vividRef.current;
        }
      }
      let sample =
        run === null ? null : appStill ? sampleVividStill(run.name, now - run.startedAt, sizePx) : sampleVivid(run.name, now - run.startedAt, sizePx);
      // Cut in on another reaction: ease from where the body was over 80 ms.
      if (sample !== null && run !== null && run.from !== null && !appStill) {
        const into = now - run.startedAt;
        if (into < VIVID_RETRIGGER_MS) sample = blendVivid(run.from, sample, into / VIVID_RETRIGGER_MS);
      }
      lastSampleRef.current = sample;
      // The colour. A reaction's own colour comes with its strength from the
      // table, and the mood's (thinking) rises over the same fade in. Then one
      // rule: the colour on screen never falls faster than a full fade out
      // (180 ms from full to nothing). So a colour that stops for any other
      // reason (a held pose cleared, a new reaction cutting in, the mood
      // changing) keeps its name and fades instead of vanishing.
      if (baseStatusRef.current !== base) {
        base = baseStatusRef.current;
        baseSince = now;
      }
      const baseLevel = STATUS_LOOK[base].tint ? Math.min(1, (now - baseSince) / VIVID_COLOUR.inMs) : 0;
      const want =
        sample !== null && sample.status !== "none"
          ? { status: sample.status, level: sample.colour, badge: sample.badge }
          : { status: base, level: baseLevel, badge: badgeLevel(baseLevel, false) };
      const fading = shown.level - (now - shown.at) / VIVID_COLOUR.outMs;
      if (fading > want.level && STATUS_LOOK[shown.status].tint) {
        // A colour cut off part way: it fades, and its badge leaves over the first half of that fade.
        shown = { status: STATUS_LOOK[want.status].tint ? want.status : shown.status, level: fading, badge: badgeLevel(fading, true), at: now };
      } else {
        shown = { status: want.status, level: want.level, badge: want.badge, at: now };
      }
      const status = writeVivid(node, armRef.current, writtenRef.current, sample, shown);
      const holdStill = STATUS_LOOK[status].still || appStill;

      const elapsed = (now - startedAtRef.current) * pace;

      let progress: number;
      if (config.family === "ambient") {
        progress = (elapsed % config.durationMs) / config.durationMs;
      } else {
        progress = Math.min(1, elapsed / config.durationMs);
      }
      const gain = Math.min(GAIN_MAX, 1 + GAIN_STEP * gainIndexRef.current);
      let target = gained(poseAt(name, progress), gain);
      let blend = Math.min(1, elapsed / Math.max(1, config.blendMs));
      if (run !== null || holdStill) {
        // A reaction owns the body (or the status says hold still): the old
        // pose melts to rest in two frames and the reaction's numbers do the rest.
        target = REST;
        blend = run === null ? blend : Math.min(1, (now - run.startedAt) / VIVID_BLEND_MS);
      } else if (name === "idle" && !onLoader) {
        // Still: the idle lean is cut. See VIVID_IDLE.
        // Only a new object when there is a lean to cut, to keep the per-frame garbage down.
        if (target.tilt !== 0) target = { ...target, tilt: target.tilt * VIVID_IDLE.swayScale };
      }
      // Once the blend is done the pose is the target itself: no new object each frame.
      const pose = blend >= 1 ? target : blendPose(fromPoseRef.current, target, blend);
      lastPoseRef.current = pose;

      const damped = (MODIFIERS.breathing.dampedBy as readonly string[]).includes(name) ? 0.3 : 1;
      breathMs += (now - (lastNow ?? now)) * (live.pace ?? 1);
      lastNow = now;
      const breathe =
        run !== null || holdStill
          ? 0
          : Math.sin((breathMs / MODIFIERS.breathing.periodMs) * Math.PI * 2) *
            (MODIFIERS.breathing.amplitude / 2) *
            damped *
            // The boot loader keeps its breath; every other berry is still between reactions.
            (onLoader ? 1 : VIVID_IDLE.breatheScale);

      const amplitude = live.jitterPx * (sizePx / 96);
      const noise = amplitude === 0 ? NO_NOISE : jitterAt(now);
      // The body follows the eyes a moment after a look (never on the loader, never with motion reduced).
      follow = onLoader || appStill ? 0 : gazeFollowAt(followFrom, followTo, now - followSince);
      followY = onLoader || appStill ? 0 : gazeFollowAt(followFromY, followToY, now - followSince);
      // The lean in after Check, until the grade's reaction starts (or it gives up waiting).
      if (run !== null) leanInSince = null;
      const leanIn = leanInSince === null || onLoader || appStill ? 0 : leanInAt(now - leanInSince);
      const followBody = follow === 0 && followY === 0 ? NO_FOLLOW : gazeBody(follow, sizePx, followY);
      const transform = transformFor(
        pose,
        breathe,
        sizePx,
        live,
        noise.x * amplitude,
        noise.y * amplitude,
        sample,
        leanIn === 0 ? followBody : { leanDeg: followBody.leanDeg + leanIn * VIVID_EXPLORE.leanInDeg * leanSide, xPx: followBody.xPx, yPx: followBody.yPx },
      );
      // Written only when it changed: a berry holding still costs the page no style work.
      if (transform !== lastTransform) {
        lastTransform = transform;
        node.style.transform = transform;
      }
      writeUnsquash(node, writtenRef.current, bodyScale(pose, breathe, sample));

      // The breath and drift under everything, twenty times a second (VIVID_LIFE). Not with motion reduced.
      if (lifeLayer !== null) {
        if (appStill) {
          if (lifeShown) {
            lifeShown = false;
            lifeLayer.style.removeProperty("transform");
          }
        } else if (now - lifeWrittenAt >= VIVID_LIFE.stepMs) {
          lifeWrittenAt = now;
          lifeShown = true;
          const life = lifeAt(now + lifePhase, lifeSmall);
          // A state that pins the sway (an aromatic berry does not lean) pins the drift with it.
          const drift = live.swayOverride === null ? life.deg : life.deg * clamp01(live.swayOverride);
          lifeLayer.style.transform = `rotate(${drift.toFixed(2)}deg) scale(${life.sx.toFixed(4)}, ${life.sy.toFixed(4)})`;
        }
      }

      // Typing or drawing keeps it still, eyes home, so it never pulls attention from the work.
      const quiet = now < quietUntil;
      const free = config.family === "ambient" && lookAtRef.current === undefined && run === null && !holdStill && !quiet;
      if (onLoader) {
        // The boot loader's berry: its own blink and its own glance, exactly as before round 6.
        // The lid, on its own clock. One attribute write per transition, never
        // per frame, so nothing here touches style on a frame that does not blink.
        const lid = blinkRef.current;
        if (lid.closeAt === 0) {
          lid.closeAt = now + FIRST_BLINK_MS;
          lid.openAt = lid.closeAt + blinkSpec.closeMs;
          node.dataset.blink = "open";
        }
        // No blink while a reaction is showing a face that is not open eyes, or
        // while the status says the eyes are busy (resting, dizzy). A blink that
        // came due in the meantime lands as soon as the eyes are free again.
        const face = sample?.eyes ?? null;
        const lidsFree = (face === null || face === "open" || face === "down") && STATUS_LOOK[status].blinks;
        if (!lid.closed && now >= lid.closeAt && lidsFree) {
          lid.closed = true;
          lid.openAt = now + blinkSpec.closeMs;
          node.dataset.blink = "closed";
        } else if (lid.closed && now >= lid.openAt) {
          lid.closed = false;
          node.dataset.blink = "open";
          lid.seed = (Math.imul(lid.seed, 1664525) + 1013904223) >>> 0;
          const roll = lid.seed / 4294967296;
          if (lid.owed) {
            lid.owed = false;
            lid.closeAt = now + blinkSpec.minGapMs + roll * (blinkSpec.maxGapMs - blinkSpec.minGapMs);
          } else if (roll < blinkSpec.doubleChance) {
            lid.owed = true;
            lid.closeAt = now + DOUBLE_GAP_MS;
          } else {
            lid.closeAt = now + blinkSpec.minGapMs + roll * (blinkSpec.maxGapMs - blinkSpec.minGapMs);
          }
          lid.openAt = lid.closeAt + blinkSpec.closeMs;
        }

        // The glance, on its own clock and only while nothing else is going on:
        // a glance mid-reaction would pull the face off the moment it reports.
        const prior = glanceRef.current ?? startGlance(now, undefined, GLANCE);
        // Not free: eyes come home. The frame it turns free again starts a fresh
        // gap, so the next look waits a whole gap after a hop lands.
        const glance = frameGlance(prior, now, free, wasFree, GLANCE);
        if (glance !== glanceRef.current) {
          // The body sets off after the eyes, from wherever its follow is now.
          followFrom = follow;
          followTo = 0;
          followSince = now;
          glanceRef.current = glance;
          node.style.setProperty("--berry-glance-x", glance.x.toFixed(3));
          node.style.setProperty("--berry-glance-y", glance.y.toFixed(3));
        }

      } else {
        // A game berry (bloomExplorer.ts). First the explorer: looks at real
        // places and off to the sides, each held 0.4 to 2.5 s, about half of
        // them leading straight to another look and the rest back to the
        // student for a moment, with the eyes open the whole way.
        // Each berry starts its dice somewhere new, so no two visits (and no two berries) look around in the same order.
        if (explore === null) explore = startExplore(now, (Math.random() * 4294967296) >>> 0);
        if (blinker === null) blinker = startBlink(now, (Math.random() * 4294967296) >>> 0);
        // A look that is due before its places are measured waits a frame or two for them.
        const waiting = free && now >= explore.nextAt && places === null;
        const measured = places;
        let next = waiting ? explore : stepExplore(explore, now, free, (roll, recent) => (measured === null ? null : lookTarget(measured, roll, recent)));
        // A look the student caused (pointing, picking, Check) wins over the schedule, at once.
        if (checkAt !== null && now >= checkAt) {
          checkAt = null;
          const check = document.querySelector(VIVID_EXPLORE.check);
          if (check !== null) cue = check;
        }
        if (cue !== null) {
          const toward = free ? towardElement(node, cue) : null;
          const label = cue.closest(VIVID_EXPLORE.check) !== null ? "check" : "options";
          cue = null;
          if (toward !== null) next = cueExplore(next, now, toward, label);
        }
        if (next !== explore) {
          const moved = next.x !== explore.x || next.y !== explore.y;
          // Only now and then does a look bring a blink with it (VIVID_EXPLORE.blinkWithLook).
          if (next.blink && next.looks !== explore.looks) blinker = blinkNow(blinker, now);
          // A look was taken: measure afresh for the next one, since the page may have changed (a new question, a tray).
          if (next.looks !== explore.looks) places = null;
          explore = next;
          if (moved) {
            // The body sets off after the eyes, from wherever its follow is now.
            followFrom = follow;
            followFromY = followY;
            followTo = next.x;
            followToY = next.y;
            followSince = now;
            node.style.setProperty("--berry-glance-x", next.x.toFixed(3));
            node.style.setProperty("--berry-glance-y", next.y.toFixed(3));
            node.dataset.look = next.label;
          }
        }
        // Then the lids: the reaction's own blink if it has one (one it asks
        // for, or the one that hides a face change), else the blink clock. A
        // face change the table does not know about (a reaction cut short, the
        // last frame of one) still goes through a blink: the new face shows
        // first on a shut frame, never beside the old one.
        const face = sample?.eyes ?? null;
        if (swapBlinks(lastFace, face)) blinker = blinkNow(blinker, now);
        lastFace = face;
        const eyesFree = (face === null || face === "open" || face === "down") && STATUS_LOOK[status].blinks;
        const stepped = stepBlink(blinker, now, eyesFree);
        blinker = stepped.clock;
        const own = sample?.lid ?? "open";
        const lidNow: VividLid = own !== "open" ? own : stepped.lid;
        if (lidNow !== lastLid) {
          lastLid = lidNow;
          node.dataset.blink = lidNow === "shut" ? "closed" : lidNow;
        }
      }
      wasFree = free;

      // The hello wave, once per screen per visit, a moment after the berry first draws, if nothing else is going on.
      if (!onLoader && helloAt === null) helloAt = now + VIVID_EXPLORE.helloDelayMs;
      else if (helloAt !== null && helloAt > 0 && now >= helloAt) {
        helloAt = 0;
        if (free && claimHello()) startVivid("hello", false);
      }

      // A finished reactive or event behaviour returns where its config says.
      // While a vivid reaction owns the body the behaviour under it waits.
      if (run === null && config.family !== "ambient" && progress >= 1 && config.returnTo !== undefined) {
        fromPoseRef.current = pose;
        startedAtRef.current = now;
        const next = queueRef.current.shift();
        if (next === undefined) {
          currentRef.current = config.returnTo;
          gainIndexRef.current = 0;
        } else {
          currentRef.current = next;
          gainIndexRef.current += 1;
          // The next link of a chain may itself be a vivid reaction (the hop after a dip).
          const follow = vividForBehaviour(next, moodRef.current);
          if (follow !== null) startVivid(follow, true);
        }
      }
      frameRef.current = onScreen ? requestAnimationFrame(tick) : null;
    };
    frameRef.current = requestAnimationFrame(tick);
    const watched = nodeRef.current;
    const observer =
      typeof IntersectionObserver === "undefined" || watched === null
        ? null
        : new IntersectionObserver((entries) => {
            const seen = entries[entries.length - 1]?.isIntersecting ?? true;
            const was = onScreen;
            onScreen = seen;
            if (seen && !was && frameRef.current === null) frameRef.current = requestAnimationFrame(tick);
          });
    if (observer !== null && watched !== null) observer.observe(watched);
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", dropPlaces);
      window.removeEventListener("scroll", dropPlaces, { capture: true });
      window.removeEventListener("hashchange", dropPlaces);
      if (measureTimer !== null) window.clearTimeout(measureTimer);
      if (measureIdle !== null) idle.cancelIdleCallback?.(measureIdle);
      if (!onLoader) {
        document.removeEventListener("pointerover", onOver, { capture: true });
        document.removeEventListener("pointerdown", onDown, { capture: true });
        document.removeEventListener("click", onClick, { capture: true });
        document.removeEventListener("keydown", onKey, { capture: true });
      }
      observer?.disconnect();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      // The lid clock is rebuilt by whoever restarts the loop, so a berry that
      // comes back from reduced motion opens on a fresh first blink rather than
      // on a deadline that expired while it was still.
      blinkRef.current = { seed: BLINK_SEED, closeAt: 0, openAt: 0, closed: false, owed: false };
      glanceRef.current = null;
      // A game berry's lids open again, so a berry that stops mid blink is not left with its eyes shut.
      if (!onLoader && watched !== null) delete watched.dataset.blink;
      // And it stands at its own size, not part way through a breath.
      lifeLayer?.style.removeProperty("transform");
    };
    // `vivid` only matters to this effect when a frame is frozen; a live reaction must not restart the loop.
  }, [reducedMotion, sizePx, frozen, frozenAtMs, frozen ? vivid : undefined]);

  // An EXPLICIT mood wins over the behaviour's own; the behaviour's mood is
  // the default for callers that pass none. docs/MASCOT.md's tables compose
  // moods the behaviour does not imply (thinking + leanIn, curious + leanIn,
  // sad + stressed), and those rows are unreachable if the behaviour always
  // has the last word. A caller that wants the old behaviour passes no mood.
  const impliedMood: BerryMood =
    mood ?? (BEHAVIOURS[behaviour].mood as BerryMood | undefined) ?? "curious";
  const composed = composeStateAndMood(state, impliedMood);

  // `charged` is the one state whose halo is data rather than a constant: the
  // caller's meter reading replaces the shape's default, and 0 is a real value.
  const haloStrength =
    state === "charged" && chargeLevel !== undefined ? clamp01(chargeLevel) : shape.haloStrength;

  const look = resolveLook(impliedMood, lookAt);

  // The status the mood carries by itself. With motion reduced no loop is
  // running to notice it, so it is drawn here, once, when it changes.
  const baseStatus = statusForMood(impliedMood);
  baseStatusRef.current = baseStatus;
  useEffect(() => {
    if (!reducedMotion || frozen || nodeRef.current === null) return;
    const run = vividRef.current;
    if (run === null) drawStill(null, 0);
  }, [baseStatus, reducedMotion, frozen]);

  // Which reaction's stars and arm to draw: the frozen one, or the one in flight.
  const fxName = frozen ? vivid : fx?.name;
  const fxSpec = fxName === undefined ? undefined : VIVID[fxName];
  // No stars on a small berry: at 36 px they were one or two pixel specks.
  const stars = sizePx >= VIVID_SMALL.sparklesFromPx ? fxSpec?.sparkles : undefined;

  const vars = {
    "--berry-look-x": look.x.toFixed(3),
    "--berry-look-y": look.y.toFixed(3),
    width: sizePx,
    height: sizePx,
    "--berry-size": `${sizePx}px`,
    "--berry-halo": haloStrength,
    "--berry-blush": composed.blush,
    "--berry-darken": shape.darken,
  } as CSSProperties;

  const face = (
    <BlueberryMark
      eyes
      mood={impliedMood}
      costume={costume}
      goggles={working ? "down" : "up"}
      vivid
      face={onBoot ? "classic" : "reel"}
      eyeSize={eyeSize}
      className="h-full w-full drop-shadow-md"
    />
  );

  return (
    <div
      ref={nodeRef}
      className={`berry-origin ${className}`}
      style={vars}
      data-state={state}
      data-halo={shape.haloKind}
      data-ghosts={shape.ghostCount}
      // Only a state that contributes blush takes the blush over from the mood
      // CSS, so every mood the shell already renders is untouched.
      data-blush={shape.blush > 0 ? "state" : undefined}
      // Prop-driven, so a still pose shows even where the media query does not apply.
      data-motion={reducedMotion ? "still" : undefined}
      // A frozen gallery frame holds its CSS animations where the frame says.
      data-vivid-frozen={frozen ? "" : undefined}
      // A small berry puts its badge above and to the right, off its face.
      data-vivid-small={sizePx < VIVID_SMALL.belowPx ? "" : undefined}
      // The character is Bloom; Blueberry is the product (documentation/MASCOT.md).
      aria-label={`Bloom, looking ${impliedMood}${STATE_LABEL[state]}`}
      role="img"
    >
      {shape.haloKind !== "none" ? <span className="berry-halo" aria-hidden /> : null}
      {shape.haloKind === "unpaired" ? (
        <svg className="berry-fishhook" viewBox="0 0 100 100" aria-hidden focusable="false">
          <path className="berry-fishhook-arc" pathLength={60} d="M 85 9 C 100 6 108 18 102 34" />
          <path className="berry-fishhook-barb" d="M 102 34 L 109.7 27.6" />
          <circle className="berry-fishhook-target" cx="100" cy="40" r="5" />
        </svg>
      ) : null}

      {/* The status glow, behind everything. */}
      <span className="berry-vivid-glow" aria-hidden />

      <span className="berry-stack">
        {shape.split ? (
          <>
            <span className="berry-half berry-half--l">{face}</span>
            <span className="berry-half berry-half--r">{face}</span>
          </>
        ) : (
          <span className="berry-face">{face}</span>
        )}
        {shape.ghostCount === 2 ? <span className="berry-ghost">{face}</span> : null}
        {/* The status tint, over the body's bottom third. */}
        <span className="berry-vivid-tint" aria-hidden />
      </span>

      {/* The waving arm and the small round hand, in front of the body, drawn in
          the berry's own 64 unit space so they are as crisp as the body. */}
      {fxSpec?.tracks.hand !== undefined ? (
        <svg ref={armRef} className="berry-vivid-arm" viewBox="0 0 64 64" aria-hidden focusable="false">
          <defs>
            <linearGradient id={armGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8fb0ff" />
              <stop offset="45%" stopColor="#4a76ea" />
              <stop offset="100%" stopColor="#2f58cf" />
            </linearGradient>
          </defs>
          <g className="berry-arm-far">
            <circle cx={VIVID_ARM.farX} cy={VIVID_ARM.farY} r={VIVID_ARM.farR} fill={`url(#${armGradientId})`} stroke="#a9c2ff" strokeOpacity="0.55" strokeWidth="0.5" />
            {/* The same soft light as the body's, top left. */}
            <ellipse cx={VIVID_ARM.farX - VIVID_ARM.farR * 0.3} cy={VIVID_ARM.farY - VIVID_ARM.farR * 0.38} rx={VIVID_ARM.farR * 0.36} ry={VIVID_ARM.farR * 0.24} fill="#ffffff" opacity="0.3" />
          </g>
          <g className="berry-arm-near">
            <rect
              x={VIVID_ARM.pivotX}
              y={VIVID_ARM.pivotY - VIVID_ARM.thick / 2}
              width={VIVID_ARM.length}
              height={VIVID_ARM.thick}
              rx={VIVID_ARM.thick / 2}
              fill={`url(#${armGradientId})`}
              stroke="#a9c2ff"
              strokeOpacity="0.55"
              strokeWidth="0.5"
            />
            {/* A soft light along the top edge, as on the body. */}
            <path
              d={`M${VIVID_ARM.pivotX + 3.2} ${VIVID_ARM.pivotY - VIVID_ARM.thick * 0.22} H${VIVID_ARM.pivotX + VIVID_ARM.length - 3.4}`}
              stroke="#e3ecff"
              strokeWidth="1.3"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>
        </svg>
      ) : null}

      {/* The status badge. What it shows is drawn by the stylesheet from the status.
          The outer layer covers the whole berry and turns about the body's centre
          by the face's angle, so in a spin the badge goes round with the face. */}
      <span className="berry-vivid-badge-turn" aria-hidden>
        <span className="berry-vivid-badge">
          {/* Three dots, shown only while thinking, pulsing in turn. */}
          <i className="berry-vivid-dot" />
          <i className="berry-vivid-dot" />
          <i className="berry-vivid-dot" />
        </span>
      </span>

      {/* The stars of a spin or a lesson finished. Keyed so each reaction restarts them. */}
      {stars !== undefined ? (
        <span
          className="berry-vivid-stars"
          key={`v${fx?.key ?? 0}`}
          style={{ "--vivid-star-at": `${stars.atMs}ms`, "--vivid-star-ms": `${stars.driftMs}ms` } as CSSProperties}
          aria-hidden
        >
          {STAR_SPOKES.slice(0, stars.count).map((spoke) => (
            <svg key={spoke} className="berry-vivid-star" viewBox="0 0 24 24" style={{ "--a": `${spoke}deg` } as CSSProperties}>
              <path d={STAR_PATH} />
            </svg>
          ))}
        </span>
      ) : null}

      {shape.sparkRate > 0 ? (
        <span className="berry-sparks" aria-hidden>
          {PARTICLES.map((index) => (
            <span key={index} className="berry-spark" data-i={index} />
          ))}
        </span>
      ) : null}

      {shape.smokeRate > 0 ? (
        <span className="berry-smoke" aria-hidden>
          {PARTICLES.map((index) => (
            <span key={index} className="berry-puff" data-i={index} />
          ))}
        </span>
      ) : null}

      {shape.badge !== null ? (
        <span className="berry-badge" aria-hidden>
          {shape.badge}
        </span>
      ) : null}

      {/* Three sparkles, keyed so a second correct answer restarts them. Four
          point stars drawn once each, animated on opacity and transform only. */}
      {sparkleKey > 0 && stars === undefined ? (
        <span className="berry-sparkles" key={`s${sparkleKey}`} aria-hidden>
          {SPARKLES.map((index) => (
            <svg key={index} className="berry-sparkle" data-i={index} viewBox="0 0 24 24">
              <path d="M12 0 C12.8 7 17 11.2 24 12 C17 12.8 12.8 17 12 24 C11.2 17 7 12.8 0 12 C7 11.2 11.2 7 12 0 Z" />
            </svg>
          ))}
        </span>
      ) : null}

      {/* The brighter puff: one ring that swells and fades, clearing a char. */}
      {flashKey > 0 ? <span className="berry-flash" key={`f${flashKey}`} aria-hidden /> : null}
    </div>
  );
}
