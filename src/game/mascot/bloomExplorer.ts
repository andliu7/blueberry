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

import {
  GAZE_OCTANTS,
  VIVID_BLINK,
  VIVID_EXPLORE,
  asideCandidates,
  blinkPhaseAt,
  gazeToward,
  octantOf,
  pickExplore,
  slowBlinkMs,
  type GazeOctant,
  type VividLid,
} from "./bloomVivid";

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
  /**
   * How many looks there have been since the eyes were last on the student.
   * They do not come home again until there have been two (round 8): with
   * one look between, the eyes went away, centre, away, centre, and on a
   * lesson screen the critic read that as ping-pong.
   */
  readonly sinceHome: number;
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
  return { seed: s, nextAt: now + gap(r), x: 0, y: 0, kind: "student", label: "student", blink: false, recent: [], looks: 0, chained: 0, lookBlinked: false, sinceHome: 0 };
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
 *   another target (a chain, three times in four since round 8), otherwise
 *   home to the student for 0.5 to 1.6 s. Each look is held 0.4 to 2.5 s.
 *   One look in four may bring a blink, never two looks running.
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
    return { ...clock, seed: s, nextAt: now + gap(r), x: 0, y: 0, kind: "student", label: "student", blink: false, sinceHome: 0 };
  }
  if (now < clock.nextAt) return clock;
  const [s1, chain] = roll(clock.seed);
  const [s2, hold] = roll(s1);
  const [s3, rest] = roll(s2);
  const [s4, pick] = roll(s3);
  const [s5, blinkRoll] = roll(s4);
  const restMs = VIVID_EXPLORE.homeMinMs + rest * (VIVID_EXPLORE.homeMaxMs - VIVID_EXPLORE.homeMinMs);
  // From a look: on to another one three times in four, else home. From home: always out,
  // and never home again after a single look.
  const mayComeHome = !home && clock.sinceHome >= VIVID_EXPLORE.looksBeforeHome;
  const target = mayComeHome && chain >= VIVID_EXPLORE.chainChance ? null : choose(pick, clock.recent);
  if (target === null) {
    // Home to the student (or, with nothing on the page to look at, staying there), for a short rest.
    return { ...clock, seed: s5, nextAt: now + restMs, x: 0, y: 0, kind: "student", label: "student", blink: false, sinceHome: 0 };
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
    sinceHome: clock.sinceHome + 1,
  };
}

/** A look the student caused (pointing at an option, picking one, pressing Check): there at once, held, then the schedule carries on from it. */
export function cueExplore(clock: ExploreClock, now: number, look: { readonly x: number; readonly y: number }, label: string): ExploreClock {
  return { ...clock, x: look.x, y: look.y, nextAt: now + VIVID_EXPLORE.moveMs + VIVID_EXPLORE.cueHoldMs, kind: "cue", label, blink: false };
}

/* ------------------------------------------------------------------ spots -- */

/** One place the eyes have rested, and when. */
export interface LookSpot {
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

/**
 * True when the eyes may look at `look` now: they have been to that spot
 * (within VIVID_EXPLORE.spotGrain of it) fewer than `spotMax` times in the
 * last `spotWindowMs`. Round 7's lesson berry went back to the answer tray
 * six times in thirty seconds (critic).
 */
export function spotAllowed(history: readonly LookSpot[], look: { readonly x: number; readonly y: number }, now: number): boolean {
  let visits = 0;
  for (const spot of history) {
    if (now - spot.at >= VIVID_EXPLORE.spotWindowMs) continue;
    if (Math.hypot(spot.x - look.x, spot.y - look.y) < VIVID_EXPLORE.spotGrain) visits += 1;
  }
  return visits < VIVID_EXPLORE.spotMax;
}

/** The history with one more look on it, and anything older than the window dropped. */
export function rememberSpot(history: readonly LookSpot[], look: { readonly x: number; readonly y: number }, now: number): LookSpot[] {
  const kept = history.filter((spot) => now - spot.at < VIVID_EXPLORE.spotWindowMs);
  kept.push({ x: look.x, y: look.y, at: now });
  return kept;
}

/**
 * One real thing on the page the berry could look at, as measured in idle
 * time: what kind of place it is, how likely, whether the berry has looked
 * at that kind before, and where it is and how big, in screen px from the
 * berry's own middle. The pointer is one of these with no size.
 */
export interface LookThing {
  readonly place: string;
  readonly weight: number;
  readonly seen: boolean;
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  readonly h: number;
}

/** The look the explorer settled on: where the eyes go, and which thing it is (its index in the list), or -1 for a glance aside. */
export interface PlannedLook extends LookTarget {
  readonly index: number;
}

/** The reaches a spare glance aside tries, after the rolled one, to find a spot the eyes have not worn out. */
const SPARE_REACHES = [1, 0.8, 0.6, 0.45] as const;

/**
 * Where to look next, from one roll in [0, 1). Pure: Berry.tsx hands it the
 * things it measured and its memory, and a test can run it for minutes.
 *
 * - A look at a real thing lands somewhere inside it, not always on its
 *   exact middle (VIVID_EXPLORE.spotSpread): the eyes read a thing, they do
 *   not aim at it.
 * - A glance off to the side is offered for every direction nothing lies in
 *   and the eyes have not looked in lately, reaching 60 to 100 percent.
 * - A spot already looked at twice in the last thirty seconds is left out
 *   (spotAllowed). When that leaves nothing, the eyes glance aside somewhere
 *   they have not worn out, in any direction; only if there is truly nowhere
 *   new does an old spot get a third look.
 * - Then the pick itself (pickExplore): something new first, a fresh
 *   direction first, never the same kind of place twice running.
 */
export function planLook(
  things: readonly LookThing[],
  roll: number,
  recent: readonly GazeOctant[],
  lastPlace: string | null,
  history: readonly LookSpot[],
  now: number,
): PlannedLook | null {
  type Candidate = { readonly index: number; readonly place: string; readonly weight: number; readonly seen: boolean; readonly look: { readonly x: number; readonly y: number }; readonly dir: GazeOctant; readonly kind: "place" | "aside" };
  // More numbers out of the same roll: where inside a thing the look lands, and how far an aside reaches.
  const across = ((roll * 53.71) % 1) * 2 - 1;
  const down = ((roll * 211.93) % 1) * 2 - 1;
  const spread = VIVID_EXPLORE.spotSpread;
  const reach = VIVID_EXPLORE.asideReachMin + (1 - VIVID_EXPLORE.asideReachMin) * ((roll * 97.13) % 1);
  let found: Candidate[] = [];
  things.forEach((thing, index) => {
    const look = gazeToward(thing.dx + across * spread * thing.w, thing.dy + down * spread * thing.h);
    if (look !== null) found.push({ index, place: thing.place, weight: thing.weight, seen: thing.seen, look, dir: octantOf(look), kind: "place" });
  });
  const aside = (dir: GazeOctant, by: number): Candidate => {
    const to = VIVID_EXPLORE.asides[dir];
    return { index: -1, place: `aside-${dir}`, weight: VIVID_EXPLORE.asideWeight, seen: true, look: { x: to.x * by, y: to.y * by }, dir, kind: "aside" };
  };
  for (const spare of asideCandidates(found.map((c) => c.dir), recent)) found.push(aside(spare.dir, reach));
  // No spot more than twice in thirty seconds.
  let fresh = found.filter((c) => spotAllowed(history, c.look, now));
  if (fresh.length === 0) {
    // Everything on offer has had its two looks: glance aside somewhere that has not, in any direction.
    for (const dir of GAZE_OCTANTS) {
      const spare = [reach, ...SPARE_REACHES].map((by) => aside(dir, by)).find((c) => spotAllowed(history, c.look, now));
      if (spare !== undefined) fresh.push(spare);
    }
  }
  if (fresh.length > 0) found = fresh;
  const chosen = found[pickExplore(found.map((c) => ({ place: c.place, weight: c.weight, seen: c.seen, dir: c.dir })), roll, lastPlace, recent)];
  if (chosen === undefined) return null;
  return { x: chosen.look.x, y: chosen.look.y, kind: chosen.kind, label: chosen.place, index: chosen.index };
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
  /** How long this blink lasts when it is a slow one (150 to 250 ms), or 0 for an ordinary blink. */
  readonly slowMs: number;
}

const BLINK_SEED = 0x9e3779b9;

/** A fresh blink clock: the first blink soon after the berry appears. */
export function startBlink(now: number, seed: number = BLINK_SEED): BlinkClock {
  return { seed, at: now + VIVID_BLINK.firstMs, began: false, owed: false, slowMs: 0 };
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
  const phase = blinkPhaseAt(now - clock.at, clock.slowMs);
  if (phase !== "open") return { lid: phase, clock };
  // That blink is over: roll the next one, and whether it is a slow one.
  const [s, r] = roll(clock.seed);
  const [s2, slowRoll] = roll(s);
  const [s3, lengthRoll] = roll(s2);
  const slowMs = slowRoll < VIVID_BLINK.slowChance ? slowBlinkMs(lengthRoll) : 0;
  if (clock.owed) return { lid: "open", clock: { seed: s3, at: now + blinkGap(r), began: false, owed: false, slowMs } };
  // The second blink of a double is always a quick one.
  if (r < VIVID_BLINK.doubleChance && clock.slowMs === 0) return { lid: "open", clock: { seed: s3, at: now + VIVID_BLINK.doubleGapMs, began: false, owed: true, slowMs: 0 } };
  return { lid: "open", clock: { seed: s3, at: now + blinkGap(r), began: false, owed: false, slowMs } };
}

/**
 * Put a blink off (round 11). A blink that would start before `notBefore`
 * (a reaction is playing or has only just ended, or the last blink was under
 * a second and a half ago) is moved to `notBefore` plus a rolled wait of up
 * to VIVID_BLINK.deferMaxMs, so it never lands on the first free frame and
 * the wait itself never becomes a rhythm. A blink that has begun is left to
 * finish, and one already due late enough is left alone.
 */
export function deferBlink(clock: BlinkClock, notBefore: number): BlinkClock {
  if (clock.began || clock.at >= notBefore) return clock;
  const [seed, r] = roll(clock.seed);
  return { ...clock, seed, at: notBefore + r * VIVID_BLINK.deferMaxMs, owed: false };
}

/**
 * A blink that comes with a look: it starts now, is an ordinary quick one, and
 * the clock's next blink is rolled from its end as usual, so blinking with a
 * look never adds much to the rate. A blink under way or just ended is left
 * alone.
 */
export function blinkNow(clock: BlinkClock, now: number): BlinkClock {
  // A blink under way, or one that only just ended, is enough: two would run together into one long closure.
  if (clock.began && now - clock.at < Math.max(VIVID_BLINK.closeMs, clock.slowMs) + VIVID_BLINK.doubleGapMs) return clock;
  return { ...clock, at: now, began: true, owed: false, slowMs: 0 };
}
