/**
 * The game berry's two clocks between reactions: where it looks (the
 * explorer) and when it blinks. Round 6.
 *
 * WHY A FILE OF ITS OWN. Round 5 ran both inside Berry.tsx's loop, mixed up
 * with the page reading, and nothing could test what the live berry actually
 * did. The critic then measured it on a lesson screen and found every look
 * hidden behind a blink, 30 to 40 closures a minute, and eyes that only went
 * right. These two clocks are pure: Berry.tsx asks them what happens on each
 * frame and hands them the page's places, and a test can run them for ten
 * minutes and count. Every number they use is in bloomVivid.ts.
 *
 * THE DICE. The irregular rhythm comes from a tiny generator that is handed
 * its starting number. A test hands it a fixed one, so it can count what
 * happens. The live berry hands it a new one each time it appears (round 7),
 * because with a fixed start the critic saw the same minute of looks every
 * time the page opened.
 *
 * The boot loader's berry does not use any of this; it keeps berryGlance.ts
 * and its own blink.
 */

import { VIVID_BLINK, VIVID_EXPLORE, blinkPhaseAt, octantOf, type GazeOctant, type VividLid } from "./bloomVivid";

/** One step of the generator, returning the next seed and a roll in [0, 1). */
function roll(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}

/* --------------------------------------------------------------- explorer -- */

/** What one look is at: a real place on the page, an aside (a glance off to an empty side), the student, or something the student did. */
export type LookKind = "place" | "aside" | "student" | "cue";

export interface ExploreClock {
  readonly seed: number;
  /** When the eyes next move, in the caller's clock (rAF ms): to another look, or back to the student. */
  readonly nextAt: number;
  /** Where the eyes are, a full look is length 1. (0, 0) is the student. */
  readonly x: number;
  readonly y: number;
  /** What the current look is at, and its name (the place's kind, or the direction of an aside). */
  readonly kind: LookKind;
  readonly label: string;
  /** True on the clock a look starts on when a blink should come with it. */
  readonly blink: boolean;
  /** The directions (of eight) of the last few looks, newest last, so the next one can go somewhere else. */
  readonly recent: readonly GazeOctant[];
  /** How many looks have started, for the notes and tests. */
  readonly looks: number;
  /** How many of those went straight on from another look, without the eyes coming home between. */
  readonly chained: number;
  /** True when the last look at the page brought a blink, so the next one does not: two in a row read as drowsy. */
  readonly lookBlinked: boolean;
}

/** What the page offers on one look: a target (a real place or an aside), or nothing. The caller works it out from the page. */
export interface LookTarget {
  readonly x: number;
  readonly y: number;
  readonly kind: "place" | "aside";
  readonly label: string;
}

const EXPLORE_SEED = 0x2f6b1d35;

function gap(r: number): number {
  return VIVID_EXPLORE.gapMinMs + r * (VIVID_EXPLORE.gapMaxMs - VIVID_EXPLORE.gapMinMs);
}

/** How long a look is held, from a roll: 0.4 to 2.5 s, short ones commoner than long ones. */
export function lookHoldMs(r: number): number {
  return VIVID_EXPLORE.holdMs + Math.pow(r, VIVID_EXPLORE.holdSkew) * (VIVID_EXPLORE.holdMaxMs - VIVID_EXPLORE.holdMs);
}

/** A fresh explorer: eyes on the student, the first look a short gap from now. */
export function startExplore(now: number, seed: number = EXPLORE_SEED): ExploreClock {
  const [s, r] = roll(seed);
  return { seed: s, nextAt: now + gap(r), x: 0, y: 0, kind: "student", label: "student", blink: false, recent: [], looks: 0, chained: 0, lookBlinked: false };
}

/**
 * Advance the explorer to `now`. Returns the SAME object when nothing
 * changed, so the caller can skip its writes.
 *
 * - Not free (a reaction is playing, the status holds still, the student is
 *   typing): the eyes come home and the next look waits a short gap.
 * - The eyes are due to move (`nextAt`). From the student they always go to
 *   something: `choose` gives the target, given a roll and the recent
 *   directions. From a look, about half the time they go straight on to
 *   another target (a chain), otherwise home to the student for 0.5 to 1.6 s.
 *   Each look is held 0.4 to 2.5 s. One look in seven brings a blink.
 *
 * There is no fixed order anywhere: what comes next is a roll each time.
 */
export function stepExplore(
  clock: ExploreClock,
  now: number,
  free: boolean,
  choose: (roll: number, recent: readonly GazeOctant[]) => LookTarget | null,
): ExploreClock {
  const home = clock.x === 0 && clock.y === 0;
  if (!free) {
    if (home && clock.nextAt > now) return clock;
    const [s, r] = roll(clock.seed);
    return { ...clock, seed: s, nextAt: now + gap(r), x: 0, y: 0, kind: "student", label: "student", blink: false };
  }
  if (now < clock.nextAt) return clock;
  const [s1, chain] = roll(clock.seed);
  const [s2, hold] = roll(s1);
  const [s3, rest] = roll(s2);
  const [s4, pick] = roll(s3);
  const [s5, blinkRoll] = roll(s4);
  const restMs = VIVID_EXPLORE.homeMinMs + rest * (VIVID_EXPLORE.homeMaxMs - VIVID_EXPLORE.homeMinMs);
  // From a look: on to another one about half the time, else home. From home: always out.
  const target = !home && chain >= VIVID_EXPLORE.chainChance ? null : choose(pick, clock.recent);
  if (target === null) {
    // Home to the student (or, with nothing on the page to look at, staying there), for a short rest.
    return { ...clock, seed: s5, nextAt: now + restMs, x: 0, y: 0, kind: "student", label: "student", blink: false };
  }
  const blink = blinkRoll < VIVID_EXPLORE.blinkWithLook && !clock.lookBlinked;
  return {
    seed: s5,
    nextAt: now + VIVID_EXPLORE.moveMs + lookHoldMs(hold),
    x: target.x,
    y: target.y,
    kind: target.kind,
    label: target.label,
    blink,
    lookBlinked: blink,
    recent: [...clock.recent, octantOf(target)].slice(-VIVID_EXPLORE.dirMemory),
    looks: clock.looks + 1,
    chained: clock.chained + (home ? 0 : 1),
  };
}

/** A look the student caused (pointing at an option, picking one, pressing Check): there at once, held, then the schedule carries on from it. */
export function cueExplore(clock: ExploreClock, now: number, look: { readonly x: number; readonly y: number }, label: string): ExploreClock {
  return { ...clock, x: look.x, y: look.y, nextAt: now + VIVID_EXPLORE.moveMs + VIVID_EXPLORE.cueHoldMs, kind: "cue", label, blink: false };
}

/* ------------------------------------------------------------------ blink -- */

export interface BlinkClock {
  readonly seed: number;
  /** When the current or next blink starts. */
  readonly at: number;
  /** True once the blink at `at` has really begun (it waits while the face cannot blink). */
  readonly began: boolean;
  /** True while the second half of a double blink is still owed. */
  readonly owed: boolean;
}

const BLINK_SEED = 0x9e3779b9;

/** A fresh blink clock: the first blink soon after the berry appears. */
export function startBlink(now: number, seed: number = BLINK_SEED): BlinkClock {
  return { seed, at: now + VIVID_BLINK.firstMs, began: false, owed: false };
}

/** The ordinary gap between blinks, from a roll. */
function blinkGap(r: number): number {
  return VIVID_BLINK.minGapMs + r * (VIVID_BLINK.maxGapMs - VIVID_BLINK.minGapMs);
}

/**
 * Where the lids are at `now`, and the clock for the next frame. `free` is
 * false while the face is one that does not blink (a poke's squeeze, the
 * dizzy spirals): a blink that falls due then waits, and lands on the first
 * free frame. A blink that has begun always finishes.
 */
export function stepBlink(clock: BlinkClock, now: number, free: boolean): { readonly lid: VividLid; readonly clock: BlinkClock } {
  if (now < clock.at) return { lid: "open", clock };
  if (!clock.began) {
    if (!free) return { lid: "open", clock };
    return { lid: "half", clock: { ...clock, at: now, began: true } };
  }
  const phase = blinkPhaseAt(now - clock.at);
  if (phase !== "open") return { lid: phase, clock };
  // That blink is over: roll the next one.
  const [s, r] = roll(clock.seed);
  if (clock.owed) return { lid: "open", clock: { seed: s, at: now + blinkGap(r), began: false, owed: false } };
  if (r < VIVID_BLINK.doubleChance) return { lid: "open", clock: { seed: s, at: now + VIVID_BLINK.doubleGapMs, began: false, owed: true } };
  return { lid: "open", clock: { seed: s, at: now + blinkGap(r), began: false, owed: false } };
}

/**
 * A blink that comes with a look, or hides a face change: it starts now, and
 * the clock's next blink is rolled from its end as usual, so blinking with a
 * look never adds much to the rate. A blink under way or just ended is left
 * alone.
 */
export function blinkNow(clock: BlinkClock, now: number): BlinkClock {
  // A blink under way, or one that only just ended, is enough: two would run together into one long closure.
  if (clock.began && now - clock.at < VIVID_BLINK.closeMs + VIVID_BLINK.doubleGapMs) return clock;
  // A blink due within the next moment is brought forward rather than doubled.
  if (!clock.began && clock.at - now < VIVID_BLINK.doubleGapMs && clock.at >= now) return { ...clock, at: now, began: true, owed: false };
  return { ...clock, at: now, began: true, owed: false };
}
