/**
 * What goes on a study plan: real Blueberry work for the chosen units, in the
 * order of documentation/designs/exam-prep-focus.md (weak spots, then skipped,
 * then the rest), how long it is said to take, where it opens, and how the
 * game shows it finished. Pure: the caller hands in the journal, the mistake
 * bank, the decks and the syllabus.
 */
import { QUEST_MINUTES_PER_ACTIVITY, type EconomyEvent } from "@blueberry/economy";
import { pathwayNode, pathwayNodeForPlayable, PATHWAY_UNITS, unitName, unitNumber, type PathwayNode, type PathwayUnit } from "@/game/demo/pathwayMap";
import { hrefForDrill, hrefForLesson } from "@/game/app/routes";
import type { ChargeGateNode } from "@/game/charge/chargeGateModel";
import { gateNodeFor } from "@/game/charge/gateNode";
import { drillUnits } from "@/game/cards/drill/units";
import { sectionDeckHref, sectionDeckId } from "@/game/cards/sections/sectionRoute";
import { sectionDecksFor, sectionDeckSize } from "@/game/cards/sections/sectionDecks";
import type { DeckSnapshot } from "@/game/cards/types";
import type { BankedMistake } from "@/game/mistakes/mistakeBank";
import { branchSection, coveredSideQuests, sectionKey, type SyllabusPlan } from "@/game/syllabus/syllabusPlan";
import { TEST_OUT_UNITS, UNIT_EXAM_SIZE, unitExamId, unitSections } from "@/game/tabs/pathway/testOuts";
import { cardsMinutes, lessonMinutes } from "./lessonTimes";
import { paceFrom, type LessonTimes, type Sitting } from "./measured";
import { behind, catchUp, tickFinished, type StudyItem, type StudyPlan, type StudyWork } from "./plan";

/* -------------------------------------------------------------- minutes */

/**
 * These are estimates and every figure on screen says "about". A lesson's is
 * scaled by the student's own measured pace. Five minutes an activity is the daily quests' own
 * rule (packages/economy). Twenty-five seconds a question is the guess in
 * documentation/designs/lesson-shape-and-takeaways.md; nobody has measured it.
 */
export const SECONDS_PER_QUESTION = 25;
const questionMinutes = (questions: number) => Math.max(5, Math.ceil((questions * SECONDS_PER_QUESTION) / 60 / 5) * 5);

/** The times saved for each lesson, under its map node. A lesson page may have timed itself under its page id instead. */
function timesByNode(times: LessonTimes): LessonTimes {
  const out: Record<string, readonly Sitting[]> = {};
  for (const [id, sittings] of Object.entries(times)) {
    const node = pathwayNode(id)?.id ?? pathwayNodeForPlayable("beat", id)?.id ?? id;
    out[node] = [...(out[node] ?? []), ...sittings];
  }
  return out;
}

/** The student's measured pace (measured.ts), or null until three timed lessons are finished. */
export function ownPace(journal: readonly EconomyEvent[], times: LessonTimes): number | null {
  const first = new Map<string, number>();
  for (const event of journal) {
    if (event.kind !== "node_cleared") continue;
    const at = Date.parse(event.at);
    if (at < (first.get(event.nodeId) ?? Infinity)) first.set(event.nodeId, at);
  }
  return paceFrom(timesByNode(times), (id) => first.get(id) ?? null);
}

/* ------------------------------------------------ what the game has seen */

export interface GameFacts {
  /** Lesson id to the latest time it was cleared or tested out. */
  readonly clearedAt: ReadonlyMap<string, string>;
  readonly passedTests: ReadonlySet<string>;
  readonly mistakes: readonly BankedMistake[];
  readonly decks: DeckSnapshot;
  /** The student's own pace against our estimates, or null when there is too little to say. */
  readonly pace: number | null;
}

export function gameFacts(journal: readonly EconomyEvent[], mistakes: readonly BankedMistake[], decks: DeckSnapshot, times: LessonTimes = {}): GameFacts {
  const clearedAt = new Map<string, string>();
  const passedTests = new Set<string>();
  const clear = (id: string, at: string) => {
    if ((clearedAt.get(id) ?? "") < at) clearedAt.set(id, at);
  };
  for (const event of journal) {
    if (event.kind === "node_cleared") clear(event.nodeId, event.at);
    if (event.kind === "tested_out") {
      passedTests.add(event.testId);
      for (const id of event.nodeIds) clear(id, event.at);
    }
  }
  return { clearedAt, passedTests, mistakes: mistakes.filter((m) => m.fixedAt === null), decks, pace: ownPace(journal, times) };
}

/** Every card in the deck has been rated at least once. */
function deckRated(decks: DeckSnapshot, id: string): boolean {
  const cards = decks.decks[id]?.cardIds ?? [];
  return cards.length > 0 && cards.every((card) => (decks.review[card]?.lastRating ?? null) !== null);
}

/** Whether Blueberry has seen this item's work finished. Practice leaves no record, so it is ticked by hand. */
export function isFinished(item: StudyItem, facts: GameFacts, planMadeAt: string): boolean {
  const ref = item.ref;
  if (ref === undefined) return false;
  if (item.kind === "lesson" && ref.node !== undefined) {
    const at = facts.clearedAt.get(ref.node);
    if (!item.again) return at !== undefined;
    return (at !== undefined && at > planMadeAt) || !facts.mistakes.some((m) => m.node === ref.node);
  }
  if (item.kind === "exam") return facts.passedTests.has(unitExamId(ref.unit));
  if (item.kind === "cards" && ref.deck !== undefined) return deckRated(facts.decks, sectionDeckId(ref.unit, ref.deck));
  return false;
}

/* ------------------------------------------------------ keeping it current */

/** Unfinished lessons at today's estimate, so a pace learned after the plan was made reaches it. The same object when no time changed. */
export function repace(plan: StudyPlan, pace: number | null): StudyPlan {
  let changed = false;
  const items = plan.items.map((item) => {
    if (item.kind !== "lesson" || item.doneAt !== null || item.ref?.node === undefined) return item;
    const minutes = lessonMinutes(item.ref.node, pace) ?? item.minutes;
    if (minutes === item.minutes) return item;
    changed = true;
    return { ...item, minutes };
  });
  return changed ? { ...plan, items } : plan;
}

/**
 * The saved plan as it stands now: finished work ticked, the lessons left
 * timed at the student's pace, then missed work on new days. Ticks come first, so a lesson finished
 * on time never counts as missed. Schedule and the Path both save this, so
 * they agree on what today holds. The same object when nothing changed.
 */
export function settle(plan: StudyPlan, facts: GameFacts, today: string, now: Date): { readonly plan: StudyPlan; readonly caughtUp: boolean } {
  const ticked = repace(tickFinished(plan, (item) => isFinished(item, facts, plan.createdAt), now), facts.pace);
  const next = catchUp(ticked, today);
  return { plan: next, caughtUp: behind(ticked, today) > 0 && next !== ticked };
}

/* ------------------------------------------------------------- the work */

const missedText = (n: number) => `${n} ${n === 1 ? "question" : "questions"} missed`;

/** Lessons of a unit a plan can hold: the main line, plus side quests the syllabus covers, minus what it leaves out. */
function lessonsOf(unit: PathwayUnit, syllabus: SyllabusPlan | null, side: ReadonlySet<string>): PathwayNode[] {
  const off = new Set(syllabus?.notCovered ?? []);
  const skippedLessons = new Set(unitSections(unit).filter((s) => off.has(sectionKey(unit.id, s.number))).flatMap((s) => s.sources));
  return unit.nodes.filter((node) => {
    if (node.playable === undefined || off.has(node.id) || skippedLessons.has(node.id)) return false;
    return node.kind !== "branch" || (side.has(node.id) && !off.has(sectionKey(unit.id, branchSection(unit, node))));
  });
}

/** The unfinished work of the chosen units, in the order it should be done. */
export function buildWork(unitIds: readonly string[], facts: GameFacts, syllabus: SyllabusPlan | null): StudyWork[] {
  const units = PATHWAY_UNITS.filter((unit) => unitIds.includes(unit.id));
  const side = coveredSideQuests(syllabus);
  const lesson = (unit: PathwayUnit, node: PathwayNode, why: string | null, again: boolean): StudyWork => ({
    id: `lesson:${node.id}`,
    kind: "lesson",
    title: node.title,
    minutes: lessonMinutes(node.id, facts.pace) ?? QUEST_MINUTES_PER_ACTIVITY,
    why,
    ...(again ? { again } : {}),
    ref: { unit: unit.id, node: node.id },
  });

  // 1. Weak spots. A gap ("did not know", "mixed up") comes before a slip.
  const weak = units
    .flatMap((unit) => lessonsOf(unit, syllabus, side).map((node) => ({ unit, node, rows: facts.mistakes.filter((m) => m.node === node.id) })))
    .filter(({ rows }) => rows.length > 0)
    .map((entry) => ({
      ...entry,
      gap: entry.rows.some((m) => m.why === "dont-know" || m.why === "mixed-up"),
      misses: entry.rows.reduce((sum, m) => sum + m.misses, 0),
    }))
    .sort((a, b) => Number(b.gap) - Number(a.gap) || b.misses - a.misses);
  const taken = new Set(weak.map(({ node }) => node.id));
  const first = weak.map(({ unit, node, rows }) => lesson(unit, node, missedText(rows.length), facts.clearedAt.has(node.id)));

  // 2. Skipped: not cleared, and behind the furthest lesson that is.
  const course = PATHWAY_UNITS.flatMap((unit) => unit.nodes.filter((node) => node.kind !== "branch").map((node) => node.id));
  const furthest = course.reduce((far, id, at) => (facts.clearedAt.has(id) ? at : far), -1);
  const second: StudyWork[] = [];

  // 3. The rest, in course order: a section's lessons, then its cards.
  const rest: StudyWork[] = [];
  for (const unit of units) {
    const open = lessonsOf(unit, syllabus, side).filter((node) => !taken.has(node.id) && !facts.clearedAt.has(node.id));
    const placed = new Set<string>();
    const put = (node: PathwayNode) => {
      placed.add(node.id);
      const at = course.indexOf(node.id);
      if (at !== -1 && at < furthest) second.push(lesson(unit, node, "Skipped earlier", false));
      else rest.push(lesson(unit, node, null, false));
    };
    const off = new Set(syllabus?.notCovered ?? []);
    const decks = sectionDecksFor(unit.id).filter((deck) => deck.key !== "side" && !off.has(sectionKey(unit.id, Number(deck.key))));
    const cards = (deck: (typeof decks)[number]) => {
      if (deckRated(facts.decks, deck.id)) return;
      rest.push({
        id: `cards:${unit.id}/${deck.key}`,
        kind: "cards",
        title: `Flashcards: ${deck.title.replace(/^Section \d+: /, "")}`,
        minutes: cardsMinutes(sectionDeckSize(deck)),
        why: null,
        ref: { unit: unit.id, deck: deck.key },
      });
    };
    for (const section of unitSections(unit)) {
      open.filter((node) => section.sources.includes(node.id)).forEach(put);
      const deck = decks.find((entry) => entry.key === String(section.number));
      if (deck !== undefined) cards(deck);
    }
    open.filter((node) => !placed.has(node.id)).forEach(put);
    const whole = decks.find((entry) => entry.key === "all");
    if (whole !== undefined) cards(whole);
    const drill = drillUnits().find((entry) => entry.unit === unit.id);
    if (drill !== undefined) {
      rest.push({
        id: `practice:${unit.id}`,
        kind: "practice",
        title: `${unitNumber(unit.title)} reaction practice`,
        minutes: questionMinutes(drill.items),
        why: null,
        ref: { unit: unit.id },
      });
    }
    if (TEST_OUT_UNITS.has(unit.id) && !facts.passedTests.has(unitExamId(unit.id))) {
      rest.push({
        id: `exam:${unit.id}`,
        kind: "exam",
        title: `${unitNumber(unit.title)} exam`,
        minutes: questionMinutes(UNIT_EXAM_SIZE),
        why: null,
        ref: { unit: unit.id },
      });
    }
  }
  return [...first, ...second, ...rest];
}

/* ------------------------------------------------------------- the links */

/** The exact page an item opens, or null for the student's own items. */
export function hrefForItem(item: StudyItem): string | null {
  const ref = item.ref;
  if (ref === undefined) return null;
  if (item.kind === "practice") return hrefForDrill(ref.unit);
  if (item.kind === "exam") return hrefForLesson(unitExamId(ref.unit));
  if (item.kind === "cards") return sectionDeckHref(ref.unit, ref.deck ?? "1");
  return ref.node === undefined ? null : (lessonDoor(ref.node)?.href ?? null);
}

/** What a lesson costs and the page it opens, the same as its stop on the Path, or null. */
export function lessonDoor(id: string): ChargeGateNode | null {
  const node = pathwayNode(id);
  return node === null ? null : gateNodeFor(node);
}

/** Units a plan can be made from: the ones with lessons to play. */
export function planUnits(): { readonly id: string; readonly number: string; readonly name: string }[] {
  return PATHWAY_UNITS.filter((unit) => unit.nodes.some((node) => node.playable !== undefined)).map((unit) => ({
    id: unit.id,
    number: unitNumber(unit.title),
    name: unitName(unit.title),
  }));
}

/** With no exam to say, the units the student has started, else the first. */
export function startedUnits(facts: GameFacts): string[] {
  const started = PATHWAY_UNITS.filter((unit) => unit.nodes.some((node) => facts.clearedAt.has(node.id))).map((unit) => unit.id);
  return started.length > 0 ? started : planUnits().slice(0, 1).map((unit) => unit.id);
}
