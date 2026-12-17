/**
 * The ambient glance: every 3 to 6 seconds the eyes look off, hold, and come
 * back. Bible section 01 A, "Blink and glance"; blink was built, this is the
 * other half.
 *
 * Only the schedule lives here. Berry.tsx steps the clock inside the rAF loop
 * it already runs and writes two custom properties on a transition, never per
 * frame; the eye travel itself is a CSS transition in bloom-motion.css.
 *
 * DETERMINISTIC ON PURPOSE, for the reason the blink clock is: a capture has
 * to be reproducible, so the irregularity comes from a tiny linear
 * congruential generator with a fixed seed rather than from Math.random.
 *
 * Pure data, no react, no DOM, same contract as the siblings.
 */

import { GLANCE } from "./bloomMotion";

export const GLANCE_SEED = 0x5bd1e995;

export interface GlanceClock {
  readonly seed: number;
  /** Absolute time of the next transition, in the caller's clock (rAF ms). */
  readonly nextAt: number;
  /** True while the eyes are off to one side. */
  readonly looking: boolean;
  /** Where the eyes are, -1 to 1 times GLANCE.maxLook. (0, 0) while not looking. */
  readonly x: number;
  readonly y: number;
}

/** One LCG step, returning the next seed and a roll in [0, 1). */
function roll(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}

/**
 * How often a glance comes and how long it lasts. GLANCE (3 to 6 s apart,
 * held 0.9 s) is the default and what the boot loader's berry uses; a game
 * berry passes its own (VIVID_GAZE in bloomVivid.ts).
 */
export interface GlanceTiming {
  readonly gapMinMs: number;
  readonly gapMaxMs: number;
  readonly moveMs: number;
  readonly holdMs: number;
  /** When given, each hold is rolled anywhere from holdMs to this, so the rhythm is uneven. */
  readonly holdMaxMs?: number;
}

function gapFrom(r: number, timing: GlanceTiming): number {
  return timing.gapMinMs + r * (timing.gapMaxMs - timing.gapMinMs);
}

/** A fresh clock: eyes ahead, the first glance one gap from `now`. */
export function startGlance(now: number, seed: number = GLANCE_SEED, timing: GlanceTiming = GLANCE): GlanceClock {
  const [s, r] = roll(seed);
  return { seed: s, nextAt: now + gapFrom(r, timing), looking: false, x: 0, y: 0 };
}

/**
 * Advance the clock to `now`. Returns the SAME object when nothing is due, so
 * the caller can compare by identity and skip the style write.
 *
 * Looking off: mostly sideways, a little up or down, never less than
 * `minReach` of the allowed travel so a glance at 40px is a visible glance
 * rather than a twitch.
 * The hold counts from the start of the move, so the eyes rest off to the side
 * for `holdMs` after a `moveMs` travel.
 */
export function stepGlance(clock: GlanceClock, now: number, timing: GlanceTiming = GLANCE): GlanceClock {
  if (now < clock.nextAt) return clock;
  if (clock.looking) {
    const [s, r] = roll(clock.seed);
    return { seed: s, nextAt: now + gapFrom(r, timing), looking: false, x: 0, y: 0 };
  }
  const [s1, side] = roll(clock.seed);
  const [s2, reach] = roll(s1);
  const [s3, tip] = roll(s2);
  const x = (side < 0.5 ? -1 : 1) * (GLANCE.minReach + reach * (1 - GLANCE.minReach)) * GLANCE.maxLook;
  const y = (tip - 0.5) * GLANCE.maxLook * 0.6;
  // An uneven hold when the timing asks for one, rolled from the same draw as the reach so the seed sequence is unchanged.
  const hold = timing.holdMaxMs === undefined ? timing.holdMs : timing.holdMs + reach * (timing.holdMaxMs - timing.holdMs);
  return { seed: s3, nextAt: now + timing.moveMs + hold, looking: true, x, y };
}

/**
 * One frame of the glance as Berry runs it. `free` is "an ambient behaviour is
 * playing and no lookAt is set"; `wasFree` is the same flag from the previous
 * frame.
 *
 * - Held (a reaction is playing, or the caller set lookAt): eyes come home at
 *   once and the clock otherwise waits, so a glance never pulls the face off
 *   the moment a reaction reports.
 * - The frame it turns free again: a fresh gap from now, so the next glance
 *   waits a full 3 to 6s after a hop lands rather than firing on a deadline
 *   that ran out while held.
 * - Free: the plain schedule.
 *
 * Same identity contract as stepGlance: an unchanged clock comes back as the
 * same object.
 */
export function frameGlance(prior: GlanceClock, now: number, free: boolean, wasFree: boolean, timing: GlanceTiming = GLANCE): GlanceClock {
  if (!free) return prior.looking ? startGlance(now, prior.seed, timing) : prior;
  if (!wasFree) return startGlance(now, prior.seed, timing);
  return stepGlance(prior, now, timing);
}
