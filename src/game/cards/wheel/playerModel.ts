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
export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Segment {
  readonly start: number;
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

export function buildTimeline(steps: readonly { readonly resonance?: readonly unknown[] }[], lead = 0): Timeline {
  const segments: Segment[] = [];
  let start = lead;
  for (const step of steps) {
    const hold = hasResonance(step) ? RESONANCE_HOLD_MS : HOLD_MS;
    segments.push({ start, anim: ANIM_MS, hold });
    start += ANIM_MS + hold;
  }
  return { lead, segments, total: start };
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
    if (tt < s.start + s.anim + s.hold || i === n - 1) {
      return { index: i, progress: clamp((tt - s.start) / s.anim, 0, 1) };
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

export function initialPlayer(reducedMotion: boolean): PlayerState {
  // Reduced motion starts still: the student moves on with Next, nothing changes by itself.
  return { t: 0, playing: !reducedMotion, stopAt: null, speed: 1 };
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
  return seg === undefined ? 0 : seg.start + seg.anim;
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
