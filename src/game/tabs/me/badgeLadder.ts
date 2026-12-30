/**
 * The ten badges on Me, as data (documentation/ACHIEVEMENTS.md, "The ladder
 * that ships"). No React, no storage, no clock.
 *
 * Each badge has three steps and one count. Every count comes from a record
 * the student already has: the journal, or one of the records kept on the
 * device (reactions drawn, missed questions, Reaction of the Day, cards). A badge
 * pays no XP and no coins, and the third step gives Bloom a hat.
 *
 * NEVER DOWN. `raise` keeps the highest count and the highest step ever seen,
 * so a missed question that is missed again, or a course that grows, takes
 * nothing back.
 *
 * badgeLadder.test.ts holds every top number to what today's content allows.
 */
import { localDate, type EconomyEvent } from "@blueberry/economy";
import { cardsWorked, type CardLog } from "../../cards/cardLog";
import { PATHWAY_UNITS, pathwayNode } from "../../demo/pathwayMap";
import type { BadgeHat } from "../../mascot/bloomHats";
import { goldNodes } from "../pathway/gold";
import { realJournal, type BadgeColour } from "./meModel";

export const STEPS = 3;

/** What is counted. Two badges could never share one, so a badge names its count. */
export type CountId =
  | "lessons"
  | "soloReactions"
  | "goldLessons"
  | "cards"
  | "xp"
  | "chests"
  | "fixedMistakes"
  | "studyDays"
  | "sideQuests"
  | "dailyReactions";

export type Counts = Readonly<Record<CountId, number>>;

const COUNT_IDS: readonly CountId[] = ["lessons", "soloReactions", "goldLessons", "cards", "xp", "chests", "fixedMistakes", "studyDays", "sideQuests", "dailyReactions"];

/** Every main lesson the course has today. Side quests and unit checks are not on it. */
const COURSE_LESSON_IDS: ReadonlySet<string> = new Set(
  PATHWAY_UNITS.flatMap((unit) => unit.nodes.filter((node) => node.kind !== "branch" && node.playable !== undefined).map((node) => node.id)),
);
export const COURSE_LESSONS = COURSE_LESSON_IDS.size;

export type BadgeId = "fresh" | "bond" | "gold" | "flip" | "activation" | "unboxing" | "second" | "steady" | "side" | "daily";

interface Step {
  readonly need: number;
  readonly count: CountId;
  /** What this step asks for, in one plain line. */
  readonly ask: string;
}

interface BadgeSpec {
  readonly id: BadgeId;
  readonly title: string;
  readonly colour: BadgeColour;
  readonly hat: BadgeHat;
  readonly steps: readonly [Step, Step, Step];
}

const n = (value: number): string => value.toLocaleString("en-US");

/** Three steps over one count, worded the same way. `one` is the wording when the step asks for a single thing. */
function steps(count: CountId, needs: readonly [number, number, number], ask: (need: string) => string, one?: string): BadgeSpec["steps"] {
  const step = (need: number): Step => ({ need, count, ask: need === 1 && one !== undefined ? one : ask(n(need)) });
  return [step(needs[0]), step(needs[1]), step(needs[2])];
}

export const BADGES: readonly BadgeSpec[] = [
  {
    id: "fresh",
    title: "Fresh Picked",
    colour: "green",
    hat: "straw",
    // The last step is the whole course, so all three count main lessons. A second count would make the number drop.
    steps: [
      { need: 5, count: "lessons", ask: "Finish 5 main lessons" },
      { need: 50, count: "lessons", ask: "Finish 50 main lessons" },
      { need: COURSE_LESSONS, count: "lessons", ask: "Finish every main lesson" },
    ],
  },
  { id: "bond", title: "Bond Villain", colour: "purple", hat: "bowler", steps: steps("soloReactions", [3, 25, 76], (k) => `Draw ${k} reactions, no help`) },
  { id: "gold", title: "Going for Gold", colour: "yellow", hat: "laurel", steps: steps("goldLessons", [1, 15, 50], (k) => `Turn ${k} lessons gold`, "Turn a lesson gold") },
  { id: "flip", title: "Flip Reaction", colour: "blue", hat: "gradcap", steps: steps("cards", [20, 250, 2000], (k) => `Review ${k} flashcards`) },
  { id: "activation", title: "Activation Energy", colour: "orange", hat: "hardhat", steps: steps("xp", [100, 1000, 4000], (k) => `Earn ${k} XP`) },
  { id: "unboxing", title: "Unboxing", colour: "purple", hat: "bow", steps: steps("chests", [3, 25, 100], (k) => `Open ${k} presents`) },
  { id: "second", title: "Second Attempt", colour: "green", hat: "sweatband", steps: steps("fixedMistakes", [1, 25, 100], (k) => `Fix ${k} missed questions`, "Fix a missed question") },
  { id: "steady", title: "Steady State", colour: "blue", hat: "beanie", steps: steps("studyDays", [3, 20, 60], (k) => `Study ${k} days in total`) },
  { id: "side", title: "Side Product", colour: "orange", hat: "explorer", steps: steps("sideQuests", [1, 5, 15], (k) => `Finish ${k} side quests`, "Finish a side quest") },
  { id: "daily", title: "Daily Dose", colour: "yellow", hat: "chef", steps: steps("dailyReactions", [1, 14, 60], (k) => `Do ${k} Reactions of the Day`, "Do a Reaction of the Day") },
];

/** What the device records hold, counted. The journal is counted in `countAll`. */
export interface DeviceCounts {
  readonly soloReactions: number;
  readonly fixedMistakes: number;
  readonly dailyReactions: number;
  readonly cardLog: CardLog;
  /** Local dates studied on that the journal does not hold: a day of drawings, cards or Mistakes practice. */
  readonly days: readonly string[];
}

/** Badges counted from a record on this device, which does not follow the student to another one. */
export const DEVICE_BADGES: ReadonlySet<BadgeId> = new Set(["bond", "flip", "second", "daily"]);

/** Opening a present, spending coins or changing a setting is not studying. */
const NOT_STUDY: ReadonlySet<EconomyEvent["kind"]> = new Set(["settings", "chest_earned", "chest_opened", "spend"]);

/**
 * The local dates the student studied on, sorted. Opening the app is not studying, so its daily gift is left out.
 * `also` is the days only the device records know about.
 */
export function studyDays(journal: readonly EconomyEvent[], also: readonly string[] = []): readonly string[] {
  const days = new Set<string>(also);
  for (const event of realJournal(journal)) {
    if (NOT_STUDY.has(event.kind)) continue;
    const ms = Date.parse(event.at);
    if (Number.isFinite(ms)) days.add(localDate(ms, event.tz));
  }
  return [...days].sort();
}

/** A present opened before "chest_opened" existed was saved as a finished lesson with this ending on its id. */
const isOldChest = (id: string): boolean => id.endsWith("-chest") && pathwayNode(id) === null;

/** `journal` may hold preview events (realJournal drops them). `xp` is the economy's own total. */
export function countAll(journal: readonly EconomyEvent[], xp: number, { days, cardLog, ...device }: DeviceCounts): Counts {
  const cleared = new Set<string>();
  const chests = new Set<string>();
  const graded = new Map<string, number>();
  const real = realJournal(journal);
  for (const event of real) {
    if (event.kind === "node_cleared") (isOldChest(event.nodeId) ? chests : cleared).add(event.nodeId);
    else if (event.kind === "tested_out") for (const id of event.nodeIds) cleared.add(id);
    else if (event.kind === "chest_opened") chests.add(event.chestId);
    else if (event.kind === "cards_reviewed") {
      const day = localDate(Date.parse(event.at), event.tz);
      graded.set(day, (graded.get(day) ?? 0) + event.graded);
    }
  }
  let lessons = 0;
  let sideQuests = 0;
  for (const id of cleared) {
    if (COURSE_LESSON_IDS.has(id)) lessons += 1;
    else if (pathwayNode(id)?.kind === "branch") sideQuests += 1;
  }
  return { lessons, sideQuests, goldLessons: goldNodes(real).size, cards: cardsWorked(cardLog, graded), xp, chests: chests.size, studyDays: studyDays(real, days).length, ...device };
}

/* ------------------------------------------------------------ never down -- */

/** The most ever counted, and the most steps ever earned. */
export interface Best {
  readonly counts: Partial<Counts>;
  readonly steps: Readonly<Partial<Record<BadgeId, number>>>;
}

export const NOTHING_YET: Best = { counts: {}, steps: {} };

/** Steps earned, in order: a later step never counts before the one under it. */
function stepsFor(spec: BadgeSpec, counts: Partial<Counts>): number {
  const missing = spec.steps.findIndex((step) => (counts[step.count] ?? 0) < step.need);
  return missing === -1 ? STEPS : missing;
}

/** `best` raised by what is counted now, and never lowered. */
export function raise(best: Best, now: Counts): Best {
  const counts = Object.fromEntries(COUNT_IDS.map((id) => [id, Math.max(best.counts[id] ?? 0, now[id])])) as unknown as Counts;
  return { counts, steps: Object.fromEntries(BADGES.map((spec) => [spec.id, Math.max(best.steps[spec.id] ?? 0, stepsFor(spec, counts))])) };
}

/* ----------------------------------------------------------- what is drawn -- */

export interface Badge {
  readonly id: BadgeId;
  readonly title: string;
  readonly colour: BadgeColour;
  readonly hat: BadgeHat;
  /** Steps earned, 0 to 3. */
  readonly earned: number;
  /** Toward the next step. Equal once all three are earned. */
  readonly value: number;
  readonly target: number;
  readonly line: string;
}

export function badgesFrom(best: Best): readonly Badge[] {
  return BADGES.map((spec) => {
    const earned = best.steps[spec.id] ?? 0;
    const step = spec.steps[Math.min(earned, STEPS - 1)]!;
    const done = earned >= STEPS;
    return {
      id: spec.id,
      title: spec.title,
      colour: spec.colour,
      hat: spec.hat,
      earned,
      value: done ? step.need : Math.min(best.counts[step.count] ?? 0, step.need),
      target: step.need,
      line: done ? "All three stars earned" : step.ask,
    };
  });
}

/**
 * What shows before the tap, never more than `show`, and the rest. `news` leads both: a badge just finished first,
 * because its hat is on that row, then any other new star. The nearest badges fill what is left of `show`.
 * An old finished badge is never "close". After the news, the rest keep their fixed order.
 */
export function closestFirst(badges: readonly Badge[], news: readonly Badge[] = [], show = 3): { readonly closest: readonly Badge[]; readonly rest: readonly Badge[] } {
  const isNew = (badge: Badge) => news.some((one) => one.id === badge.id);
  const near = (badge: Badge) => {
    if (badge.earned >= STEPS) return isNew(badge) ? 3 : -1;
    return badge.value / badge.target + (isNew(badge) ? 1 : 0);
  };
  // Array sort keeps the fixed order for a tie, so a new student sees the first three.
  const closest = [...badges].sort((a, b) => near(b) - near(a)).slice(0, show);
  const rest = badges.filter((badge) => !closest.includes(badge));
  return { closest, rest: [...rest.filter(isNew), ...rest.filter((badge) => !isNew(badge))] };
}

export const stepsEarned = (badges: readonly Badge[]): number => badges.reduce((sum, badge) => sum + badge.earned, 0);

/** The hats a finished badge gives Bloom. */
export const hatsEarned = (badges: readonly Badge[]): readonly BadgeHat[] => badges.filter((badge) => badge.earned >= STEPS).map((badge) => badge.hat);

/**
 * Badges that gained a step since `seen`. On the very first look past work is not news, except a finished badge:
 * its hat is waiting to be worn.
 */
export function newSince(badges: readonly Badge[], seen: Best["steps"] | null): readonly Badge[] {
  return seen === null ? badges.filter((badge) => badge.earned >= STEPS) : badges.filter((badge) => badge.earned > (seen[badge.id] ?? 0));
}
