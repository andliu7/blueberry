/**
 * The pure half of Bloom's progression beats (BLOOM-STATES-SPEC.md, section C):
 * when each beat lands and how big the streak flame is. The two level-change
 * rules live apart in levelChange.ts, because the Hud is on the #/app first
 * paint and must not pull this file (and its constants) in with them.
 *
 * Same contract as berryBehaviour.ts and its siblings: pure data and numbers,
 * no react, no DOM, so every timing the components draw can be tested here.
 * The numbers themselves come from bloomMotion.ts; nothing below types a
 * duration of its own except where it is derived from those.
 */

import { EVOLVING, LESSON_COMPLETE, LEVEL_UP, STREAK_FLAME } from "../bloomMotion";

/* ------------------------------------------------------------- the streak -- */

/**
 * How big the flame behind Bloom is drawn for a streak of `days`. 1 at day
 * one, growing by a fixed step every time the streak doubles, capped at 1.6 so
 * a long streak never pushes the flame off the card. A restarted streak is day
 * one again and simply gets the day-one flame: no loss is drawn (conflict 2).
 */
export function flameScaleFor(days: number): number {
  const d = Number.isFinite(days) ? Math.max(1, days) : 1;
  return Math.min(STREAK_FLAME.max, 1 + STREAK_FLAME.perDoubling * Math.log2(d));
}

/* -------------------------------------------------------------- level up -- */

/** When each beat of the easter egg starts, in ms from the overlay opening. */
export interface EvolvingBeats {
  readonly silhouetteAt: number;
  readonly flashAt: number;
  readonly revealAt: number;
  /** The caption is on screen and the joke is over. Always under EVOLVING.maxTotalMs. */
  readonly doneAt: number;
}

/** How long the reveal holds before the level up itself starts. Inside the 2400ms cap. */
const REVEAL_HOLD_MS = 900;

export function evolvingBeats(): EvolvingBeats {
  const silhouetteAt = EVOLVING.darkMs;
  const flashAt = silhouetteAt + EVOLVING.silhouetteMs;
  const revealAt = flashAt + EVOLVING.flashMs;
  return { silhouetteAt, flashAt, revealAt, doneAt: Math.min(EVOLVING.maxTotalMs - 1, revealAt + REVEAL_HOLD_MS) };
}

/** The level up's own beats, from the moment it starts: dip, grow and back, ring, badge roll. */
export function levelUpBeats(): { readonly growAt: number; readonly badgeAt: number; readonly doneAt: number } {
  const growAt = LEVEL_UP.dipMs;
  // The badge rolls as the grow peaks, so the new number lands on the biggest frame.
  const badgeAt = growAt + Math.round(LEVEL_UP.growMs / 2) - Math.round(LEVEL_UP.badgeRollMs / 2);
  const doneAt = Math.max(growAt + LEVEL_UP.growMs, LEVEL_UP.ringMs);
  return { growAt, badgeAt, doneAt };
}

/* -------------------------------------------------------- lesson complete -- */

/** When the i-th stat tile pops in, in ms from the screen opening. */
export function tileAt(index: number): number {
  return LESSON_COMPLETE.tilesFromMs + Math.max(0, index) * LESSON_COMPLETE.tileStaggerMs;
}

/* ----------------------------------------------------------------- counts -- */

/**
 * A counter's shown value `elapsed` ms into a count-up of `durationMs`, eased
 * out so it slows into the final number. Whole numbers only, never past
 * `value`, and the final value from the last frame on (and under reduced
 * motion, where the caller passes elapsed = durationMs).
 */
export function countUpAt(value: number, elapsed: number, durationMs: number): number {
  if (value <= 0) return Math.max(0, Math.round(value));
  if (durationMs <= 0 || elapsed >= durationMs) return value;
  if (elapsed <= 0) return 0;
  const t = elapsed / durationMs;
  const eased = 1 - (1 - t) ** 3;
  return Math.min(value, Math.floor(value * eased));
}

/* --------------------------------------------------------------- confetti -- */

export interface CelebrationPiece {
  /** Where it lands across the stage, -0.5 (left edge) to 0.5 (right edge), from the centre. */
  readonly x: number;
  /** How high it rises first, a negative fraction of the stage height. */
  readonly peakY: number;
  /** Where it ends, a positive fraction of the stage height below the start. */
  readonly fallY: number;
  readonly spin: number;
  readonly delayMs: number;
  /** Index into the five confetti colours in bloom-progression.css. */
  readonly colour: number;
}

export const CELEBRATION_COLOURS = 5;

/**
 * A deterministic burst for the lesson and unit screens, the same pieces every
 * time (like Berry's blink) so a capture is reproducible. Wider than the combo
 * burst in berryReaction.ts, which is held near a 40px berry: this one is the
 * width of the card and its delays spread over `spreadMs`, so a 40-piece unit
 * burst reads as a shower rather than one pop.
 */
export function celebrationConfetti(count: number, spreadMs = 300): readonly CelebrationPiece[] {
  let seed = 0x6d2b79f5;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = Math.max(0, Math.floor(count));
  return Array.from({ length: n }, (_, i): CelebrationPiece => {
    // Evenly across the width with a little wobble, so no gap opens in the middle.
    const lane = n <= 1 ? 0 : i / (n - 1) - 0.5;
    return {
      x: Math.max(-0.5, Math.min(0.5, lane + (roll() - 0.5) * 0.08)),
      peakY: -(0.2 + roll() * 0.35),
      fallY: 0.55 + roll() * 0.4,
      spin: Math.round((roll() - 0.5) * 900),
      delayMs: Math.round(roll() * spreadMs),
      colour: i % CELEBRATION_COLOURS,
    };
  });
}

/** One piece of the lesson-end confetti. Positions are percents of the screen. */
export interface PartyPiece {
  readonly x0: number;
  readonly y0: number;
  /** The top of its flight. */
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly spin: number;
  readonly delayMs: number;
  readonly colour: number;
  /** 0 a strip, 1 a dot, 2 a square, 3 a pair of dots (a lone pair). */
  readonly shape: number;
}

export const PARTY_COLOURS = 6;

/**
 * The lesson-end confetti, in waves: a burst out from Bloom as he lands, two
 * cannons from the sides as the tiles arrive and, for a perfect score only, a
 * shower from the top. The same pieces every time, so a capture repeats.
 */
export function partyPieces(perfect: boolean): readonly PartyPiece[] {
  let seed = 0x2f6e2b1;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const T = LESSON_COMPLETE;
  const out: PartyPiece[] = [];
  const push = (p: Omit<PartyPiece, "spin" | "colour" | "shape">) =>
    out.push({ ...p, spin: Math.round((roll() - 0.5) * 1100), colour: out.length % PARTY_COLOURS, shape: Math.floor(roll() * 4) });
  const burst = perfect ? 26 : 22;
  for (let i = 0; i < burst; i += 1) {
    const angle = (i / burst) * Math.PI * 2 + roll() * 0.3;
    const reach = 26 + roll() * 26;
    const x1 = 50 + Math.cos(angle) * reach;
    const y1 = 22 + Math.sin(angle) * reach * 0.62 - 6;
    push({ x0: 50, y0: 22, x1, y1, x2: x1 + (roll() - 0.5) * 8, y2: y1 + 24 + roll() * 22, delayMs: T.burstAtMs + Math.round(roll() * 60) });
  }
  for (let i = 0; i < 18; i += 1) {
    const side = i % 2 === 0 ? 0 : 1;
    const inward = 10 + roll() * 34;
    const x1 = side === 0 ? inward : 100 - inward;
    push({ x0: side === 0 ? -4 : 104, y0: 66, x1, y1: 8 + roll() * 34, x2: x1 + (side === 0 ? 1 : -1) * (4 + roll() * 10), y2: 62 + roll() * 24, delayMs: T.cannonsAtMs + Math.round(roll() * 180) });
  }
  if (perfect) {
    for (let i = 0; i < 20; i += 1) {
      const x = 3 + (i / 19) * 94;
      push({ x0: x, y0: -6, x1: x + (roll() - 0.5) * 6, y1: 24 + roll() * 12, x2: x + (roll() - 0.5) * 12, y2: 74 + roll() * 20, delayMs: T.rainAtMs + Math.round(roll() * 50) });
    }
  }
  return out;
}
