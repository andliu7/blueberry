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
 *
 * ROUND 8, 16 Dec 2026, after the critic's seventh pass (2 wins, 4 ties, 6 losses).
 * - The face stays square. The loop writes one more value, only on the frames
 *   it is needed: the transform that undoes the body's stretch and jelly lean
 *   for the face alone (bloomVivid.ts, faceSquare), so a face turning inside a
 *   stretched body, or sitting on a leaning one, is never sheared.
 * - The status tint is drawn inside the berry's drawing, under the crown and
 *   the face (BlueberryMark.tsx), not as a layer over them.
 * - No blink hides a face change any more. A reaction's faces are cuts.
 * - The explorer keeps a short memory of where it has looked (no spot more
 *   than twice in thirty seconds), looks somewhere inside a thing and not
 *   always at its middle, and when a look brings a blink the lids go first and
 *   the eyes move as they open. Each follow of the body has its own spring.
 *
 * ROUND 9, 17 Dec 2026, after the critic's eighth pass (3 wins, 7 ties, 4 losses).
 * - A poke stands upright: the lean left over from the last look is dropped
 *   on the frame of the hit, so the hit is a squash and nothing else.
 * - Everything else this round is in the timing table and the drawing: one
 *   spiral at every size, a sad face for a miss, a breath out after the cross
 *   face, a wave that stays on its spot, a slower twist, and a nod.
 *
 * ROUND 10, 17 Dec 2026, after the critic's ninth pass (0 wins, 8 ties, 6 losses).
 * - The numbers a reaction changes every frame (the eyes' slide, the colour's
 *   strength, the badge's size, the turn) are written on the one or two
 *   elements that read them, not on the berry's outer element. Written there,
 *   every element inside the berry was restyled on every frame of a reaction
 *   (about 150 elements a frame for the gallery's pair, 14 to 20 ms of style
 *   work on a loaded machine); now it is a handful.
 * - The drawing is remembered between renders, so the render a reaction
 *   causes no longer rebuilds the whole face on the frame it fires.
 * - A berry under the boot loader stands exactly at rest until the loader
 *   lifts, so the loader's berry can land on it to the pixel; its breath
 *   eases in afterwards, and its hello wave waits a beat after the landing.
 * - The mouth and blush fade through a turn instead of popping.
 *
 * ROUND 11, 17 Dec 2026, after the critic's tenth pass (3 wins, 7 ties, 4 losses).
 * - Blinks keep out of a reaction's way. None starts while a reaction that
 *   comes and goes is playing, for 1.2 s after it ends, or within 1.5 s of
 *   the last blink; one that falls due then is put off by a rolled wait
 *   (bloomExplorer.ts, deferBlink). A blink a held pose asks for (thinking)
 *   is left out when the clock has just blinked.
 * - The mouth and the blush ease from one face to the next. The loop writes
 *   the mouth's shape and the blush's strength from the timing table on the
 *   frames they change (bloomVivid.ts, faceLookAt), on those two elements.
 * - The breath and drift are written every frame, and never move the body
 *   more than a quarter of a percent in one write, however late the frame.
 * - The status tint turns with the face in a spin.
 */

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./bloom-motion.css";
import "./bloom-vivid.css";
import {
  STATUS_LOOK,
  VIVID,
  VIVID_BLEND_MS,
  VIVID_BLINK,
  VIVID_COLOUR,
  VIVID_EXPLORE,
  VIVID_FACE,
  VIVID_GAZE,
  VIVID_IDLE,
  VIVID_LIFE,
  VIVID_RETRIGGER_MS,
  VIVID_SMALL,
  badgeLevel,
  VIVID_ARM,
  blendVivid,
  blinkPhaseAt,
  helloScreenKey,
  faceSquare,
  gazeSpring,
  leanInAt,
  lifeAt,
  needsHello,
  gazeUnitsAt,
  gazeBody,
  gazeFollowAt,
  gazeToward,
  reactionAtSize,
  sampleVivid,
  sampleVividStill,
  statusForMood,
  swapTimes,
  turnFaceAt,
  vividForBehaviour,
  type EyeSize,
  type GazeOctant,
  type GazeSpring,
  type VividEyes,
  type VividLid,
  type VividReaction,
  type VividSample,
  type VividStatus,
} from "./bloomVivid";
import { POKE_START, pokeStep, type PokeState } from "./bloomVivid";
import { BLOOM_TAP } from "@/lib/bloomTap";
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
import {
  blinkNow,
  cueExplore,
  deferBlink,
  planLook,
  rememberSpot,
  startBlink,
  startExplore,
  stepBlink,
  stepExplore,
  type BlinkClock as VividBlinkClock,
  type ExploreClock,
  type LookSpot,
  type LookThing,
  type LookTarget,
} from "./bloomExplorer";
import { GLANCE } from "./bloomMotion";
import {
  STATE_LABEL,
  STATE_SHAPE,
  composeStateAndMood,
  type BerryState,
  type StateShape,
} from "./berryState";
import type { BerryCostume } from "./berryCostume";
import { hatFits, useWornHat, type BloomHat } from "./bloomHats";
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
  const parts = partsFor(node, written);
  if (Math.abs(ux - written.unsquashX) < 0.0005 && Math.abs(uy - written.unsquashY) < 0.0005) return;
  written.unsquashX = ux;
  written.unsquashY = uy;
  // Only the badge reads these, so they are written on the badge.
  parts.badge?.style.setProperty("--vivid-unsquash-x", ux.toFixed(4));
  parts.badge?.style.setProperty("--vivid-unsquash-y", uy.toFixed(4));
}

/**
 * Keep the face square on this frame (bloomVivid.ts, faceSquare): write the
 * transform that undoes the body's stretch and jelly lean for the face, or
 * take it away. Written only when it changes, and on nearly every frame
 * there is nothing to undo, so it costs nothing between reactions.
 */
function writeFaceSquare(node: HTMLElement, written: Written, sample: VividSample | null, scale: { readonly x: number; readonly y: number }): void {
  const fix = sample === null ? null : faceSquare(sample.spin + sample.tilt, sample.skew, scale.x, scale.y);
  const parts = partsFor(node, written);
  if (fix === written.faceFix) return;
  written.faceFix = fix;
  putOn(parts.squares, "--vivid-face-fix", fix);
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
  handTip: number;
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
  /** The transform that keeps the face square (faceSquare), null when none is written, undefined when not known. */
  faceFix: string | null | undefined;
  /** True while the face is well round in a full turn, and is drawn as its two eyes alone. */
  turning: boolean;
  /** How strongly the mouth and blush show in a turn, 0 to 1 (turnFaceAt). */
  turnFace: number;
  /** The mouth's height and width and the blush's strength as last written, or a null mouth when the mood's own are showing. */
  mouth: number | null;
  mouthX: number;
  blush: number;
  /** The elements the numbers are written on, or null when they must be found again (after a render). */
  parts: BerryParts | null;
}

const NOTHING_WRITTEN = (): Written => ({ eyes: null, status: "none", eyeX: 0, eyeY: 0, opacity: 1, hand: 0, handDeg: 0, handTip: 0, spin: 0, mark: 1, level: -1, badge: -1, unsquashX: 1, unsquashY: 1, faceFix: null, turning: false, turnFace: 1, mouth: null, mouthX: 1, blush: 0, parts: null });

/**
 * The elements inside a berry that read the numbers a reaction changes from
 * frame to frame (round 10). Each number is written on the element that uses
 * it. They used to be written on the berry's outer element, and because a
 * custom property is handed down to everything inside, every element of the
 * drawing was restyled on every frame a reaction ran.
 *
 * Found with one query per kind after a render, never inside a frame's hot
 * path twice: a render can replace the drawing (a state that splits the
 * berry in two draws the face twice), so the list is dropped on each render
 * and found again on the next write. Finding them reads no layout.
 */
interface BerryParts {
  /** The face groups: the eyes' slide and the turn's fade are read here. One per copy of the drawing. */
  readonly faces: readonly SVGElement[];
  /** The colour wash inside each drawing, and the glow behind the body. */
  readonly washes: readonly (SVGElement | HTMLElement)[];
  /** The badge. */
  readonly badge: HTMLElement | null;
  /** Everything that turns in a spin: the face and crown layer of each drawing, the badge's layer, and the badge itself (which turns back). */
  readonly turns: readonly (SVGElement | HTMLElement)[];
  /** The layer that keeps each face square. */
  readonly squares: readonly SVGElement[];
  /** The mouths and the blushes, which ease from one face to the next. */
  readonly mouths: readonly SVGElement[];
  readonly blushes: readonly SVGElement[];
}

function findParts(node: HTMLElement): BerryParts {
  const badge = node.querySelector<HTMLElement>(".berry-vivid-badge");
  return {
    faces: Array.from(node.querySelectorAll<SVGElement>(".berry-stack .bb-eyes")),
    washes: Array.from(node.querySelectorAll<SVGElement | HTMLElement>(".berry-vivid-tint, .berry-vivid-glow")),
    badge,
    // The status tint turns with the face too (round 11), so the colour stays under the chin all the way round.
    turns: Array.from(node.querySelectorAll<SVGElement | HTMLElement>(".bb-turn, .berry-vivid-tint, .berry-vivid-badge-turn, .berry-vivid-badge")),
    squares: Array.from(node.querySelectorAll<SVGElement>(".bb-face-square")),
    mouths: Array.from(node.querySelectorAll<SVGElement>(".berry-stack .bb-smile")),
    blushes: Array.from(node.querySelectorAll<SVGElement>(".berry-stack .bb-blush")),
  };
}

/** The berry's parts, found again if a render has happened since they were last found. Then every number is owed a fresh write. */
function partsFor(node: HTMLElement, written: Written): BerryParts {
  if (written.parts === null) {
    written.parts = findParts(node);
    written.level = -1;
    written.badge = -1;
    written.eyeX = NaN;
    written.eyeY = NaN;
    written.mark = NaN;
    written.spin = NaN;
    written.unsquashX = NaN;
    written.unsquashY = NaN;
    written.turnFace = NaN;
    written.faceFix = undefined;
    if (written.mouth !== null) written.mouth = NaN;
    written.mouthX = NaN;
    written.blush = NaN;
  }
  return written.parts;
}

/** Write one custom property on each of a few elements, or take it away with null. */
function putOn(elements: readonly (SVGElement | HTMLElement)[], name: string, value: string | null): void {
  for (const el of elements) {
    if (value === null) el.style.removeProperty(name);
    else el.style.setProperty(name, value);
  }
}

/** Take every number a reaction wrote off a berry's parts, for a gallery cell about to draw something else. */
function wipeParts(node: HTMLElement): void {
  const parts = findParts(node);
  for (const name of ["--vivid-eye-x", "--vivid-eye-y", "--vivid-turn-face"]) putOn(parts.faces, name, null);
  putOn(parts.washes, "--vivid-level", null);
  putOn(parts.turns, "--vivid-spin", null);
  putOn(parts.squares, "--vivid-face-fix", null);
  for (const name of ["--vivid-mouth", "--vivid-mouth-x"]) putOn(parts.mouths, name, null);
  putOn(parts.blushes, "--vivid-blush", null);
  if (parts.badge !== null) for (const name of ["--vivid-badge-level", "--vivid-unsquash-x", "--vivid-unsquash-y", "--vivid-mark"]) parts.badge.style.removeProperty(name);
}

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
  const parts = partsFor(node, written);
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
    putOn(parts.washes, "--vivid-level", level.toFixed(3));
  }
  // The badge's own strength: it leaves over the first half of the colour's
  // fade, so it is gone when the face changes back (bloomVivid.ts, badgeLevel).
  const badge = Math.round(Math.max(0, Math.min(1, colour.badge)) * 1000) / 1000;
  if (badge !== written.badge) {
    written.badge = badge;
    parts.badge?.style.setProperty("--vivid-badge-level", badge.toFixed(3));
  }
  const eyeX = sample?.eyeX ?? 0;
  const eyeY = sample?.eyeY ?? 0;
  if (eyeX !== written.eyeX || eyeY !== written.eyeY) {
    written.eyeX = eyeX;
    written.eyeY = eyeY;
    putOn(parts.faces, "--vivid-eye-x", eyeX.toFixed(3));
    putOn(parts.faces, "--vivid-eye-y", eyeY.toFixed(3));
  }
  // The mouth and the blush, eased from one face to the next (bloomVivid.ts, faceLookAt). With no
  // reaction face up, or with motion reduced, the attribute comes off and the stylesheet's own
  // faces stand.
  const mouth = sample?.mouth ?? null;
  if (mouth === null || sample === null) {
    if (written.mouth !== null) {
      written.mouth = null;
      delete node.dataset.mouth;
    }
  } else {
    const tall = Math.round(mouth * 100) / 100;
    const wide = Math.round(sample.mouthX * 100) / 100;
    const blush = Math.round(sample.blush * 100) / 100;
    if (written.mouth === null) node.dataset.mouth = "";
    if (tall !== written.mouth || wide !== written.mouthX) {
      written.mouth = tall;
      written.mouthX = wide;
      putOn(parts.mouths, "--vivid-mouth", tall.toFixed(2));
      putOn(parts.mouths, "--vivid-mouth-x", wide.toFixed(2));
    }
    if (blush !== written.blush) {
      written.blush = blush;
      putOn(parts.blushes, "--vivid-blush", blush.toFixed(2));
    }
  }
  const opacity = sample?.opacity ?? 1;
  if (opacity !== written.opacity) {
    written.opacity = opacity;
    if (opacity === 1) node.style.removeProperty("opacity");
    else node.style.opacity = opacity.toFixed(3);
  }
  const hand = sample?.hand ?? 0;
  const handDeg = sample?.handDeg ?? 0;
  const handTip = sample?.handTip ?? 0;
  if (arm instanceof SVGSVGElement && (hand !== written.hand || handDeg !== written.handDeg || handTip !== written.handTip)) {
    written.hand = hand;
    written.handDeg = handDeg;
    written.handTip = handTip;
    writeArm(arm, hand, handDeg, sample?.handMid ?? handDeg, handTip);
  }
  // The badge's pulse while a face is held: its size, which the stylesheet multiplies into the badge's scale.
  const mark = Math.round((sample?.mark ?? 1) * 1000) / 1000;
  if (mark !== written.mark) {
    written.mark = mark;
    if (mark === 1) parts.badge?.style.removeProperty("--vivid-mark");
    else parts.badge?.style.setProperty("--vivid-mark", mark.toFixed(3));
  }
  // The face and crown turn by the spin plus their own small tilt.
  const spin = (sample?.spin ?? 0) + (sample?.tilt ?? 0);
  if (spin !== written.spin) {
    written.spin = spin;
    // The angle the face and crown turn to. Only the turning layers read it
    // (and the badge, which turns back to stay upright), so the stars, the
    // light and the colour wash never turn.
    putOn(parts.turns, "--vivid-spin", spin === 0 ? null : spin.toFixed(2));
    // Well round in a full turn, the face is its two eyes and nothing else:
    // three marks tumbling together read as a scribble, two arches read as a
    // face turning. The mouth and blush fade out as it goes round and back in
    // as it comes upright (turnFaceAt); the stylesheet reads the strength.
    const turnFace = Math.round(turnFaceAt(sample?.spin ?? 0) * 100) / 100;
    if (turnFace !== written.turnFace) {
      written.turnFace = turnFace;
      putOn(parts.faces, "--vivid-turn-face", turnFace === 1 ? null : turnFace.toFixed(2));
    }
    const turning = turnFace < 1;
    if (turning !== written.turning) {
      written.turning = turning;
      if (turning) node.dataset.turning = "";
      else delete node.dataset.turning;
    }
  }
  return status;
}

/**
 * Pose the two parts of the waving arm (VIVID_ARM) for one frame. `hand` is
 * how far it is out (0 tucked away, a little over 1 at the elastic pop).
 * `handDeg`, `handMid` and `handTip` are the angles above level of its three
 * pieces, shoulder to tip (round 11): each piece follows the one before it a
 * moment later, so the arm bends and the wave travels down it. The three are
 * drawn as one smooth curve under a round-ended line, which grows along its
 * length from the body's side and is a little thinner while it is a stub, so
 * it reads as something growing out of the body rather than appearing.
 * The round hand on the other side pops a beat ahead of it, hugging the body
 * at first and moving out as it reaches full size, and bobs with the swing.
 * Three attribute writes on three paths; nothing is read.
 */
function writeArm(arm: SVGSVGElement, hand: number, handDeg: number, handMid: number, handTip: number): void {
  const near = arm.querySelector<SVGGElement>(".berry-arm-near");
  const far = arm.querySelector<SVGGElement>(".berry-arm-far");
  const { pivotX, pivotY, farX, farY, farR, farOut, farBob, high, low, length, thick } = VIVID_ARM;
  if (near !== null) {
    if (hand <= 0) {
      near.style.transform = "scale(0)";
    } else {
      const wide = thick * Math.min(1, 0.6 + 0.4 * hand);
      // The line's round ends reach half its width past each end, so the curve itself is that much shorter.
      const piece = Math.max(0.01, (length * hand - wide) / 3);
      const rad = Math.PI / 180;
      let x = pivotX + (wide / 2) * Math.cos(handDeg * rad);
      let y = pivotY - (wide / 2) * Math.sin(handDeg * rad);
      const points: [number, number][] = [[x, y]];
      for (const deg of [handDeg, handMid, handTip]) {
        x += piece * Math.cos(deg * rad);
        y -= piece * Math.sin(deg * rad);
        points.push([x, y]);
      }
      // A smooth curve through the three pieces: straight to the middle of the first, round each joint, straight out of the last.
      const p = (i: number) => `${(points[i]?.[0] ?? 0).toFixed(2)} ${(points[i]?.[1] ?? 0).toFixed(2)}`;
      const mid = (i: number) => `${(((points[i]?.[0] ?? 0) + (points[i + 1]?.[0] ?? 0)) / 2).toFixed(2)} ${(((points[i]?.[1] ?? 0) + (points[i + 1]?.[1] ?? 0)) / 2).toFixed(2)}`;
      const d = `M${p(0)} L${mid(0)} Q${p(1)} ${mid(1)} Q${p(2)} ${mid(2)} L${p(3)}`;
      near.style.transform = "none";
      for (const path of near.querySelectorAll("path")) {
        path.setAttribute("d", d);
        if (path.dataset.part === "rim") path.setAttribute("stroke-width", (wide + 1).toFixed(2));
        else if (path.dataset.part === "body") path.setAttribute("stroke-width", wide.toFixed(2));
      }
    }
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
  /** The hat to draw. Omit it for the one the student wears (bloomHats.ts); null for none. */
  readonly hat?: BloomHat | null;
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
  /** Lips pursed, for a whistle: the smile becomes a small round mouth (BlueberryMark.tsx). */
  readonly pursed?: boolean;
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
  hat,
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
  pursed = false,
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
  // A render may have replaced the drawing, so the elements the loop writes on are found again
  // on its next write. First among the effects, so anything written later in this same commit
  // already lands on the new elements.
  useLayoutEffect(() => {
    writtenRef.current.parts = null;
  });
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

  // A tap on the berry, on any screen (lib/bloomTap.ts sends it): the squash,
  // a huff on the second quick one, dizzy on the third. The function is kept in
  // a ref so the listener is added once and always runs the latest one.
  const pokesRef = useRef<PokeState>(POKE_START);
  const tapRef = useRef<() => void>(() => undefined);
  tapRef.current = () => {
    const step = pokeStep(pokesRef.current, performance.now());
    pokesRef.current = step.state;
    if (step.reaction === null) return;
    fromPoseRef.current = lastPoseRef.current;
    queueRef.current = [];
    startVivid(step.reaction, false);
  };
  useEffect(() => {
    const node = nodeRef.current;
    if (node === null || frozen) return undefined;
    const onTap = () => tapRef.current();
    node.addEventListener(BLOOM_TAP, onTap);
    return () => node.removeEventListener(BLOOM_TAP, onTap);
  }, [frozen]);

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
    // Up and down is a smaller move than sideways (round 10: as far as sideways put the eyes on the mouth line, critic).
    node.style.setProperty("--bloom-gaze-face-y", `${units.faceY.toFixed(3)}px`);
    node.style.setProperty("--bloom-gaze-pupil-y", `${units.pupilY.toFixed(3)}px`);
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
      delete node.dataset.mouth;
      delete node.dataset.vividStatus;
      wipeParts(node);
      delete node.dataset.turning;
      node.style.removeProperty("opacity");
      writtenRef.current = NOTHING_WRITTEN();
      const colour = colourOf(sample, baseStatusRef.current);
      writeVivid(node, armRef.current, writtenRef.current, sample, colour);
      writeUnsquash(node, writtenRef.current, bodyScale(REST, 0, sample));
      writeFaceSquare(node, writtenRef.current, reducedMotion ? null : sample, bodyScale(REST, 0, sample));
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
      // blink, or a blink the reaction asks for. The same frames the live berry draws.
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
    // The boot layer this berry is inside, when it is the loader's own berry.
    const bootLayer = nodeRef.current?.closest("#boot") ?? null;
    const onLoader = bootLayer !== null;
    // True from the frame the loader's berry is carried to the screen's own berry (index.html marks
    // the boot layer). From then on it stands at rest, so it lands on the real one to the pixel.
    let carried = false;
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
    // This follow's own springs (how long, how far past): new ones for every look, one for the
    // lean (sized to how far the eyes went sideways) and one for the rise or sink (how far up or down).
    let followSpring: GazeSpring | undefined;
    let followSpringY: GazeSpring | undefined;
    // Where the eyes have rested lately, so no spot is looked at more than twice in thirty seconds.
    let spots: LookSpot[] = [];
    // A look that came with a blink: the lids go first, and the eyes move when this falls due.
    let pendingLook: { readonly x: number; readonly y: number; readonly label: string; readonly at: number; readonly roll: number } | null = null;
    // A game berry's two clocks between reactions (bloomExplorer.ts): where it looks and when it blinks.
    // Null until the first frame, so they count from it.
    let explore: ExploreClock | null = null;
    let blinker: VividBlinkClock | null = null;
    let lastLid: VividLid = "open";
    // When blinks may start again after a reaction, when the last blink ended, and whether the blink
    // a held pose is asking for right now is being drawn or left out (round 11).
    let lidsQuietUntil = -Infinity;
    let lastBlinkEndAt = -Infinity;
    let ownBlink: "none" | "drawn" | "skipped" = "none";
    // The body's transform as last written, so an unchanged frame writes nothing.
    let lastTransform = "";
    // The breath and drift (VIVID_LIFE): the layer they are written on, when
    // they were last written, and where in the breath this berry started, so
    // two berries on one screen do not breathe in step.
    const lifeLayer = onLoader ? null : (nodeRef.current?.querySelector<HTMLElement>(".berry-stack") ?? null);
    let lifeWrittenAt = -Infinity;
    let lifeShown = false;
    // The breath and drift as last written, so one write never moves the body far (VIVID_LIFE.maxStep).
    let lifeSx = 1;
    let lifeSy = 1;
    let lifeDeg = 0;
    let lifeText = "";
    // When the breath began, so it eases in from rest over its first moments. Null until it has.
    let lifeSince: number | null = null;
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
    /** A real thing on the page: its kind and weight, and its middle from the berry's and its size, in screen px. */
    type Place = { readonly el: Element; readonly place: string; readonly weight: number; readonly dx: number; readonly dy: number; readonly w: number; readonly h: number };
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
          found.push({ el, place: place.name, weight: place.weight, dx: r.left + r.width / 2 - cx, dy: r.top + r.height / 2 - cy, w: r.width, h: r.height });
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
      const now = performance.now();
      // The page's things as measured in idle time (no layout is read here), each with whether its kind has been looked at.
      const things: LookThing[] = measured.found.map((c) => ({ place: c.place, weight: c.weight, seen: seen.has(c.el), dx: c.dx, dy: c.dy, w: c.w, h: c.h }));
      // The pointer, if it moved lately, is one more place: a likely one, but not the only one (round 6 stared at it).
      if (pointer !== null && now - pointer.at < VIVID_GAZE.pointerFreshMs) {
        things.push({ place: "pointer", weight: VIVID_EXPLORE.pointerWeight, seen: true, dx: pointer.x - measured.cx, dy: pointer.y - measured.cy, w: 0, h: 0 });
      }
      // Where to look (bloomExplorer.ts, planLook): somewhere inside a thing, or a glance aside, and no spot more than twice in thirty seconds.
      const chosen = planLook(things, roll, recent, lastPlace, spots, now);
      if (chosen === null) return null;
      // Every element of the same kind counts as seen, so a set of options is one new thing, not four.
      for (const c of measured.found) if (c.place === chosen.label) seen.add(c.el);
      lastPlace = chosen.label;
      spots = rememberSpot(spots, chosen, now);
      return { x: chosen.x, y: chosen.y, kind: chosen.kind, label: chosen.label };
    };
    const tick = (now: number) => {
      const node = nodeRef.current;
      if (node === null) return;
      // One attribute read on the html element; no layout.
      const underBoot = !onLoader && document.documentElement.hasAttribute("data-boot");
      if (drawn && underBoot) {
        covered = true;
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      if (covered) {
        // Blend from the frozen pose, as any new behaviour does, so nothing snaps.
        covered = false;
        fromPoseRef.current = lastPoseRef.current;
        startedAtRef.current = now;
        // The loader's berry has just landed on this one. Its hello waits a beat after the landing
        // (round 10: it fired on the landing frame, and the arms seemed to appear with the swap).
        if (helloAt !== null && helloAt > 0) helloAt = now + VIVID_EXPLORE.helloAfterBootMs;
      }
      if (onLoader && !carried && bootLayer.hasAttribute("data-carried")) {
        // The flight has begun: melt whatever pose the idle had into rest.
        carried = true;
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
      // A reaction that cuts in on another keeps that one's face until its own first face lands, a
      // frame or two later (round 9). A second poke used to show open eyes for a frame between the
      // squeeze and the cross face, and a third for up to three between the cross face and the spirals.
      if (sample !== null && run !== null && run.from !== null && sample.eyes === null && run.from.eyes !== null) {
        const firstFaceAt = VIVID[run.name].eyes[0]?.[0] ?? 0;
        if (now - run.startedAt < firstFaceAt) sample = { ...sample, eyes: run.from.eyes };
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
      if (run !== null || holdStill || carried) {
        // A reaction owns the body (or the status says hold still, or the loader's berry is in
        // flight): the old pose melts to rest in two frames and the reaction's numbers do the rest.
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
        run !== null || holdStill || carried
          ? 0
          : Math.sin((breathMs / MODIFIERS.breathing.periodMs) * Math.PI * 2) *
            (MODIFIERS.breathing.amplitude / 2) *
            damped *
            // The boot loader keeps its breath; every other berry is still between reactions.
            (onLoader ? 1 : VIVID_IDLE.breatheScale);

      const amplitude = live.jitterPx * (sizePx / 96);
      const noise = amplitude === 0 ? NO_NOISE : jitterAt(now);
      // The body follows the eyes a moment after a look (never on the loader, never with motion reduced).
      follow = onLoader || appStill ? 0 : gazeFollowAt(followFrom, followTo, now - followSince, followSpring);
      followY = onLoader || appStill ? 0 : gazeFollowAt(followFromY, followToY, now - followSince, followSpringY);
      // The lean in after Check, until the grade's reaction starts (or it gives up waiting).
      if (run !== null) leanInSince = null;
      const leanIn = leanInSince === null || onLoader || appStill ? 0 : leanInAt(now - leanInSince);
      let followBody = follow === 0 && followY === 0 ? NO_FOLLOW : gazeBody(follow, sizePx, followY);
      // A poke is a squash and nothing else (round 9): whatever lean the body had from following the
      // eyes is dropped on the frame of the hit, where the squash hides it, and stays off until it is
      // over. (Eased out over three frames it was still on screen with the squash: 4.8 degrees measured.)
      if (run !== null && followBody.leanDeg !== 0 && VIVID[run.name].upright === true) {
        followBody = { leanDeg: 0, xPx: followBody.xPx, yPx: followBody.yPx };
      }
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
      const stretch = bodyScale(pose, breathe, sample);
      writeUnsquash(node, writtenRef.current, stretch);
      // The face stays square whatever the body does around it. Nothing to undo with motion reduced: nothing travels.
      writeFaceSquare(node, writtenRef.current, appStill ? null : sample, stretch);

      // The breath and drift under everything, twenty times a second (VIVID_LIFE). Not with motion reduced.
      if (lifeLayer !== null) {
        if (appStill) {
          if (lifeShown) {
            lifeShown = false;
            lifeSx = 1;
            lifeSy = 1;
            lifeDeg = 0;
            lifeText = "";
            lifeLayer.style.removeProperty("transform");
          }
        } else if (!underBoot && now - lifeWrittenAt >= VIVID_LIFE.stepMs) {
          // Not under the boot loader: there the berry stands exactly at rest, so the loader's berry
          // lands on it to the pixel. The breath then eases in from rest, never starting part way through.
          if (lifeSince === null) lifeSince = now;
          lifeWrittenAt = now;
          lifeShown = true;
          const life = lifeAt(now + lifePhase, lifeSmall);
          const into = Math.min(1, (now - lifeSince) / VIVID_LIFE.easeInMs);
          const ease = into * into * (3 - 2 * into);
          // A state that pins the sway (an aromatic berry does not lean) pins the drift with it.
          const drift = (live.swayOverride === null ? life.deg : life.deg * clamp01(live.swayOverride)) * ease;
          // Never far in one write (round 11): a frame that arrives late does not make the body jump to
          // where the breath has got to; it catches up over the next few frames.
          const near = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));
          lifeSx = near(lifeSx, 1 + (life.sx - 1) * ease, VIVID_LIFE.maxStep);
          lifeSy = near(lifeSy, 1 + (life.sy - 1) * ease, VIVID_LIFE.maxStep);
          lifeDeg = near(lifeDeg, drift, VIVID_LIFE.maxTurn);
          const text = `rotate(${lifeDeg.toFixed(2)}deg) scale(${lifeSx.toFixed(4)}, ${lifeSy.toFixed(4)})`;
          if (text !== lifeText) {
            lifeText = text;
            lifeLayer.style.transform = text;
          }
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
          followSpring = undefined;
          followSpringY = undefined;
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
        // Blinks keep out of a reaction's way (round 11). While a reaction that comes and goes is
        // playing, and for a while after it ends, no blink starts; nor within a second and a half
        // of the last one. A blink that falls due in that time is put off by a rolled wait, so it
        // never lands on the first free frame (critic: 31 to 34 ms after a spin, a poke, the wave).
        // A held pose (thinking, resting) is not a passing reaction: it blinks as usual.
        const passing = run !== null && !VIVID[run.name].holdEnd;
        if (passing) {
          lidsQuietUntil = now + VIVID_BLINK.afterReactionMs;
          // A blink caught half way by a reaction is dropped, not finished over the reaction's face.
          if (blinker.began) blinker = { ...blinker, began: false };
        }
        const blinkNotBefore = Math.max(lidsQuietUntil, lastBlinkEndAt + VIVID_BLINK.minApartMs);
        if (now < blinkNotBefore) blinker = deferBlink(blinker, blinkNotBefore);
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
          // Then the lids go first and the eyes move as they open, as the reel's do.
          const blinkLed = next.blink && next.looks !== explore.looks && now >= blinkNotBefore;
          if (blinkLed) blinker = blinkNow(blinker, now);
          // A look was taken: measure afresh for the next one, since the page may have changed (a new question, a tray).
          if (next.looks !== explore.looks) places = null;
          explore = next;
          // One number per look, out of the explorer's own dice, for this follow's spring.
          if (moved) pendingLook = { x: next.x, y: next.y, label: next.label, at: blinkLed ? now + VIVID_EXPLORE.blinkLeadMs : now, roll: (next.seed >>> 8) / 16777216 };
        }
        if (pendingLook !== null && now >= pendingLook.at) {
          // The body sets off after the eyes, from wherever its follow is now, on springs sized to how
          // far the eyes just went: a small sideways move gets a short lean that barely swings past, a
          // look right across the face a slower one with a real swing.
          followSpring = gazeSpring(Math.abs(pendingLook.x - followTo), pendingLook.roll);
          followSpringY = gazeSpring(Math.abs(pendingLook.y - followToY), pendingLook.roll);
          followFrom = follow;
          followFromY = followY;
          followTo = pendingLook.x;
          followToY = pendingLook.y;
          followSince = now;
          node.style.setProperty("--berry-glance-x", pendingLook.x.toFixed(3));
          node.style.setProperty("--berry-glance-y", pendingLook.y.toFixed(3));
          node.dataset.look = pendingLook.label;
          pendingLook = null;
        }
        // Then the lids: a blink the reaction asks for, else the blink clock.
        // A face change is a cut, on one frame; no blink hides it (round 8).
        const face = sample?.eyes ?? null;
        const eyesFree = !passing && (face === null || face === "open" || face === "down") && STATUS_LOOK[status].blinks;
        // A blink the held pose asks for is drawn only if the lids are open and have been for a
        // second and a half; otherwise it is left out whole (thinking used to blink twice 184 ms apart).
        const asked = sample?.lid ?? "open";
        if (asked === "open") ownBlink = "none";
        else if (ownBlink === "none") ownBlink = lastLid === "open" && now - lastBlinkEndAt >= VIVID_BLINK.minApartMs ? "drawn" : "skipped";
        const own: VividLid = ownBlink === "drawn" ? asked : "open";
        const stepped = stepBlink(blinker, now, eyesFree && own === "open");
        blinker = stepped.clock;
        const lidNow: VividLid = own !== "open" ? own : passing ? "open" : stepped.lid;
        if (lidNow !== lastLid) {
          if (lidNow === "open") lastBlinkEndAt = now;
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

  const worn = useWornHat();
  const shownHat = (!onBoot && hatFits(costume, state) ? (hat === undefined ? worn : hat) : null) ?? undefined;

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

  // The drawing, remembered between renders (round 10). It only depends on these seven things, and
  // a reaction changes none of them, so the render a reaction causes hands React the same drawing
  // back and none of its eighty-odd elements are compared again on the frame the reaction fires.
  const face = useMemo(
    () => (
      <BlueberryMark
        eyes
        mood={impliedMood}
        costume={costume}
        hat={shownHat}
        goggles={working ? "down" : "up"}
        vivid
        face={onBoot ? "classic" : "reel"}
        eyeSize={eyeSize}
        pursed={pursed}
        className="h-full w-full drop-shadow-md"
      />
    ),
    [impliedMood, costume, shownHat, working, onBoot, eyeSize, pursed],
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
      // A very small berry's eye is the plain dark pill and one glint: no warm glow, no second glint.
      data-eye-plain={sizePx < VIVID_FACE.eye.plainBelowPx ? "" : undefined}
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
        {/* Resonance has a contributor on each side of the hybrid (mascot.css). */}
        {state === "resonance" ? <span className="berry-ghost berry-ghost--right">{face}</span> : null}
        {/* The status tint is inside the drawing now, under the crown and the face (BlueberryMark.tsx). */}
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
            {/* The arm's own blue, laid across the space it swings in, lighter above: a bending line has no box of its own to shade by. */}
            <linearGradient id={`${armGradientId}-near`} gradientUnits="userSpaceOnUse" x1="0" y1={VIVID_ARM.pivotY - 17} x2="0" y2={VIVID_ARM.pivotY + 5}>
              <stop offset="0%" stopColor="#8fb0ff" />
              <stop offset="50%" stopColor="#4a76ea" />
              <stop offset="100%" stopColor="#2f58cf" />
            </linearGradient>
          </defs>
          <g className="berry-arm-far">
            <circle cx={VIVID_ARM.farX} cy={VIVID_ARM.farY} r={VIVID_ARM.farR} fill={`url(#${armGradientId})`} stroke="#a9c2ff" strokeOpacity="0.55" strokeWidth="0.5" />
            {/* The same soft light as the body's, top left. */}
            <ellipse cx={VIVID_ARM.farX - VIVID_ARM.farR * 0.3} cy={VIVID_ARM.farY - VIVID_ARM.farR * 0.38} rx={VIVID_ARM.farR * 0.36} ry={VIVID_ARM.farR * 0.24} fill="#ffffff" opacity="0.3" />
          </g>
          {/* The arm (round 11): one curve drawn three times over, a pale rim, the blue itself, and a
              soft light along its upper side. The loop writes the curve each frame, so the arm bends. */}
          <g className="berry-arm-near" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path data-part="rim" stroke="#a9c2ff" strokeOpacity="0.55" strokeWidth={VIVID_ARM.thick + 1} />
            <path data-part="body" stroke={`url(#${armGradientId}-near)`} strokeWidth={VIVID_ARM.thick} />
            <path data-part="light" stroke="#e3ecff" strokeWidth="1.3" opacity="0.5" transform={`translate(-0.4 ${(-VIVID_ARM.thick * 0.24).toFixed(2)})`} />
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
