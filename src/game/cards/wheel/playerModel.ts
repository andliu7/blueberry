/**
 * The mechanism player's clock, as pure data (PLAN.md piece C).
 *
 * The renderer owns no clock (render/contract.ts): it draws whatever `progress`
 * it is handed. This file turns one number, `t` in milliseconds along the whole
 * mechanism, into "step i at progress p", and holds every control as a pure
 * function of (timeline, state). The React side only runs requestAnimationFrame
 * and calls `tick`. That split is why scrubbing costs nothing: a scrub is
 * `seek`, and the drawing follows.
 *
 * Each step is one segment: the animation (progress 0 to 1) and then a hold on
 * the finished state so a student can read it. A step whose intermediate has
 * resonance forms holds longer, because the forms appear under the canvas at
 * the end of that step.
 *
 * A mechanism whose starting species has resonance forms (the Wittig ylide)
 * gets a lead before step 1: the clock sits on step 1's from-state while the
 * forms card is read. Resonance is never played as a step, because forms do
 * not turn into each other over time.
 */

import { PHASE } from "./skeletalScene";

/** One step's animation at 1x: arrows and electrons on a still frame, then the atoms move (skeletalScene PHASE). */
export const ANIM_MS = 3200;
/** The lead before step 1 when the starting species has resonance forms to read. */
export const LEAD_MS = 3000;
/** The pause on a finished step before the next one starts. */
export const HOLD_MS = 800;
/** The pause after a step whose result has resonance forms to read. */
export const RESONANCE_HOLD_MS = 2600;
/** Every speed the player offers (owner, 16 Dec 2026: at least 0.25x to 1.5x; 2x kept). The choice is remembered in settings/playerSpeed.ts. */
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;
/**
 * The highlight beat before a step's arrows draw, in the sandbox trainer only: the atoms that react are numbered,
 * the target carbon turns yellow, then the step plays. The wheel builds its timeline with no beat, so its timing
 * does not move.
 */
export const PRE_MS = 900;
export type Speed = (typeof SPEEDS)[number];

export interface Segment {
  readonly start: number;
  /** Milliseconds of highlight beat at the front of the segment, before the animation. Absent means none. */
  readonly pre?: number;
  readonly anim: number;
  readonly hold: number;
}

export interface Timeline {
  /** Milliseconds before step 1 starts (0, or LEAD_MS when there are start forms). */
  readonly lead: number;
  readonly segments: readonly Segment[];
  readonly total: number;
}

export interface PlayerState {
  /** Milliseconds along the timeline, 0..total. */
  readonly t: number;
  readonly playing: boolean;
  /** Where play stops by itself (after a single-step move), or null to run to the end. */
  readonly stopAt: number | null;
  readonly speed: Speed;
}

export interface Frame {
  readonly index: number;
  /** 0 = the step's `from` state, 1 = its `to` state. */
  readonly progress: number;
}

/** True when a step's result has more than one form to show. */
export function hasResonance(step: { readonly resonance?: readonly unknown[] }): boolean {
  return (step.resonance?.length ?? 0) > 1;
}

export function buildTimeline(steps: readonly { readonly resonance?: readonly unknown[]; readonly holdMs?: number }[], lead = 0, pre = 0): Timeline {
  const segments: Segment[] = [];
  let start = lead;
  for (const step of steps) {
    const hold = step.holdMs ?? (hasResonance(step) ? RESONANCE_HOLD_MS : HOLD_MS);
    segments.push(pre > 0 ? { start, pre, anim: ANIM_MS, hold } : { start, anim: ANIM_MS, hold });
    start += pre + ANIM_MS + hold;
  }
  return { lead, segments, total: start };
}

function preOf(s: Segment): number {
  return s.pre ?? 0;
}

/** How far through step i's highlight beat time t is, 0 to 1, or null outside the beat. */
export function preAt(tl: Timeline, t: number): number | null {
  const { index } = frameAt(tl, t);
  const s = tl.segments[index];
  if (s === undefined || preOf(s) <= 0) return null;
  const local = t - s.start;
  if (local < 0 || local >= preOf(s)) return null;
  return local / preOf(s);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** The step and progress drawn at time t. The very end shows the last step finished. */
export function frameAt(tl: Timeline, t: number): Frame {
  const n = tl.segments.length;
  if (n === 0) return { index: 0, progress: 0 };
  const tt = clamp(t, 0, tl.total);
  for (let i = 0; i < n; i += 1) {
    const s = tl.segments[i]!;
    if (tt < s.start + preOf(s) + s.anim + s.hold || i === n - 1) {
      return { index: i, progress: clamp((tt - s.start - preOf(s)) / s.anim, 0, 1) };
    }
  }
  return { index: n - 1, progress: 1 };
}

/** True while the clock is in the lead before step 1 (the start forms card). */
export function inLead(tl: Timeline, t: number): boolean {
  return tl.lead > 0 && t < tl.lead;
}

/**
 * Reduced motion: never a tween. Mid-step shows the still frame (every arrow drawn on the from-state,
 * nothing moved), a finished step its end state. The lead shows the from-state with no arrows.
 */
export function displayProgress(progress: number, reducedMotion: boolean, lead = false): number {
  if (lead) return 0;
  if (!reducedMotion) return progress;
  return progress >= 1 ? 1 : PHASE.still;
}

export function initialPlayer(reducedMotion: boolean, speed: Speed = 1): PlayerState {
  // Reduced motion starts still: the student moves on with Next, nothing changes by itself.
  return { t: 0, playing: !reducedMotion, stopAt: null, speed };
}

/** Advance the clock by real milliseconds. Stops at stopAt or at the end. */
export function tick(tl: Timeline, s: PlayerState, dtMs: number): PlayerState {
  if (!s.playing) return s;
  const limit = s.stopAt ?? tl.total;
  const t = s.t + Math.max(0, dtMs) * s.speed;
  if (t >= limit) return { ...s, t: limit, playing: false, stopAt: null };
  return { ...s, t };
}

function endOfAnim(tl: Timeline, i: number): number {
  const seg = tl.segments[i];
  return seg === undefined ? 0 : seg.start + preOf(seg) + seg.anim;
}

/** The moment step k (counted from 1) has finished; 0 is the very start. */
export function endOfStep(tl: Timeline, k: number): number {
  return k <= 0 ? 0 : endOfAnim(tl, Math.min(k, tl.segments.length) - 1);
}

export function togglePlay(tl: Timeline, s: PlayerState): PlayerState {
  if (s.playing) return { ...s, playing: false, stopAt: null };
  // At the end, Play starts over.
  const t = s.t >= tl.total ? 0 : s.t;
  return { ...s, t, playing: true, stopAt: null };
}

/** Jump to step i and play just that step, stopping on its finished state. */
export function goToStep(tl: Timeline, s: PlayerState, i: number): PlayerState {
  const n = tl.segments.length;
  if (n === 0) return s;
  const k = clamp(Math.round(i), 0, n - 1);
  return { ...s, t: tl.segments[k]!.start, playing: true, stopAt: endOfAnim(tl, k) };
}

export function nextStep(tl: Timeline, s: PlayerState): PlayerState {
  const n = tl.segments.length;
  if (n === 0) return s;
  const { index } = frameAt(tl, s.t);
  if (index >= n - 1) return { ...s, t: endOfAnim(tl, n - 1), playing: false, stopAt: null };
  return goToStep(tl, s, index + 1);
}

export function prevStep(tl: Timeline, s: PlayerState): PlayerState {
  if (tl.segments.length === 0) return s;
  const { index, progress } = frameAt(tl, s.t);
  // Well into a step: replay it. At its start: go back one.
  if (progress > 0.3 || index === 0) return goToStep(tl, s, index);
  return goToStep(tl, s, index - 1);
}

/** The scrubber: a drag pauses and shows exactly that moment. */
export function seek(tl: Timeline, s: PlayerState, t: number): PlayerState {
  return { ...s, t: clamp(t, 0, tl.total), playing: false, stopAt: null };
}

export function setSpeed(s: PlayerState, speed: Speed): PlayerState {
  return { ...s, speed };
}
