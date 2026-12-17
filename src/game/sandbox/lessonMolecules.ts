/**
 * "From your lessons": the molecules the sandbox offers first.
 *
 * Owner, 13 Dec 2026: "for sandbox the top suggestions should be ones that
 * they recently saw in their lessons or cards".
 *
 * Three jobs, kept apart so the rule can be tested without a browser:
 *   1. WHAT THE STUDENT SAW. Read from the two stores that already exist: the
 *      progress journal (a lesson started or cleared) and the card deck's
 *      review states (a lesson's card that has been rated). No new storage.
 *   2. THE ORDER. `fromYourLessons` is the whole rule: newest lesson first,
 *      each lesson's molecules in the order its intro picture draws them, no
 *      molecule twice, at most LESSON_CHIP_CAP. Pure.
 *   3. THE DATA. Each unit's molecules are their own file under lessonSet/,
 *      written by scripts/gen_sandbox_lessons.py and fetched only when a
 *      student opens one. Only the small index loads with the page.
 *
 * No chemistry is decided here. Which molecules a lesson shows, their names
 * and every coordinate and label come from the generator (RDKit, names read
 * back by OPSIN).
 */
import type { EconomyEvent } from "@blueberry/economy";

import type { DeckSnapshot } from "../cards/types";
import { LESSON_MOLECULES, LESSON_PICTURE_MOLECULES } from "./lessonSet/index.generated";
import type { StereoMolecule } from "./stereoTypes";

/** How many lesson molecules lead the chip row. */
export const LESSON_CHIP_CAP = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

/** One time the student met a lesson: in the lesson itself, or on one of its cards. */
export interface SeenLesson {
  readonly lessonId: string;
  /** ISO 8601. */
  readonly at: string;
}

/** A molecule a lesson shows. `unit` names the lessonSet file that holds it; null means it is one of the fixed set. */
export interface LessonMoleculeRef {
  readonly id: string;
  readonly unit: string | null;
}

/** The molecules one lesson's intro picture shows, in drawing order. Empty for a lesson with none. */
export function moleculesOfLesson(lessonId: string): readonly LessonMoleculeRef[] {
  return (LESSON_PICTURE_MOLECULES[lessonId] ?? []).map((id) => ({ id, unit: LESSON_MOLECULES[id]?.unit ?? null }));
}

/** True when `id` is a lesson molecule (its data is in a unit file, not the fixed set). */
export function isLessonMolecule(id: string): boolean {
  return LESSON_MOLECULES[id] !== undefined;
}

/** The chip name of a lesson molecule, or null when `id` is not one. */
export function lessonMoleculeName(id: string): string | null {
  return LESSON_MOLECULES[id]?.name ?? null;
}

/**
 * Lessons the journal says the student played: every node started or cleared.
 * The pathway's node ids are the lesson ids, so nothing is translated; an id
 * that is not a lesson (a quiz, a universe node) simply finds no molecules.
 */
export function lessonsSeenInJournal(journal: readonly EconomyEvent[]): SeenLesson[] {
  const out: SeenLesson[] = [];
  for (const event of journal) {
    if (event.kind === "node_cleared" || event.kind === "node_started") out.push({ lessonId: event.nodeId, at: event.at });
  }
  return out;
}

/**
 * Lessons whose cards the student has rated. A card made from a lesson
 * carries that lesson's id, and its review state says when it is next due and
 * how many days out that was set, so the rating happened at `dueAt` less
 * `interval` (cards/scheduler.ts, rateCard). A card never rated, or one not
 * made from a lesson, says nothing.
 *
 * One limit, by the scheduler's own rule: passing a card that was not due yet
 * leaves its state untouched, so that viewing is not seen here.
 */
export function lessonsSeenInCards(decks: Pick<DeckSnapshot, "cards" | "review">): SeenLesson[] {
  const out: SeenLesson[] = [];
  for (const state of Object.values(decks.review)) {
    if (state.lastRating === null) continue;
    const source = decks.cards[state.cardId]?.source;
    if (source?.kind !== "lesson") continue;
    const rated = Date.parse(state.dueAt) - state.interval * DAY_MS;
    if (Number.isFinite(rated)) out.push({ lessonId: source.lessonId, at: new Date(rated).toISOString() });
  }
  return out;
}

/**
 * THE ORDERING RULE. Lessons newest first (a lesson met twice counts at its
 * latest time; ties keep the order given), then each lesson's molecules in
 * picture order, each molecule once, stopping at `cap`. No history, or only
 * lessons without molecules, gives an empty list, and the page then shows
 * exactly the fixed row.
 */
export function fromYourLessons(
  seen: readonly SeenLesson[],
  lookup: (lessonId: string) => readonly LessonMoleculeRef[] = moleculesOfLesson,
  cap: number = LESSON_CHIP_CAP,
): LessonMoleculeRef[] {
  const latest = new Map<string, number>();
  for (const s of seen) {
    const t = Date.parse(s.at);
    if (!Number.isFinite(t)) continue;
    const had = latest.get(s.lessonId);
    if (had === undefined || t > had) latest.set(s.lessonId, t);
  }
  // Array.prototype.sort is stable, so lessons met at the same instant keep their first-seen order.
  const lessons = [...latest].sort((a, b) => b[1] - a[1]).map(([lessonId]) => lessonId);
  const out: LessonMoleculeRef[] = [];
  const taken = new Set<string>();
  for (const lessonId of lessons) {
    for (const ref of lookup(lessonId)) {
      if (out.length >= cap) return out;
      if (taken.has(ref.id)) continue;
      taken.add(ref.id);
      out.push(ref);
    }
  }
  return out;
}

/**
 * Chip text for a list of names: a name on its own, or "name A", "name B" when
 * two chips would read the same (two isomers labelled by one formula).
 */
export function distinctLabels(names: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  const used = new Map<string, number>();
  return names.map((n) => {
    if ((count.get(n) ?? 0) < 2) return n;
    const k = used.get(n) ?? 0;
    used.set(n, k + 1);
    return `${n} ${String.fromCharCode(65 + k)}`;
  });
}

// ---------------------------------------------------------------------------
// Loading a unit's molecules
// ---------------------------------------------------------------------------

/** One loader per unit file. Vite turns each into its own chunk, fetched on first call. */
const UNIT_FILES = import.meta.glob<{ readonly LESSON_SET: readonly StereoMolecule[] }>("./lessonSet/u*.generated.ts");

/** Every lesson molecule fetched so far, by id. Filled a whole unit at a time. */
const loaded = new Map<string, StereoMolecule>();
/** The fetch in flight (or done) for each unit, so two chips never fetch one file twice. */
const fetching = new Map<string, Promise<void>>();

/** A lesson molecule that is already in memory, or null. Never fetches. */
export function loadedLessonMolecule(id: string): StereoMolecule | null {
  return loaded.get(id) ?? null;
}

/**
 * Fetch the unit file that holds `id` and return the molecule. Null when `id`
 * is not a lesson molecule. Rejects when the file cannot be fetched (offline);
 * the failed fetch is forgotten, so a later tap tries again.
 */
export async function loadLessonMolecule(id: string): Promise<StereoMolecule | null> {
  const unit = LESSON_MOLECULES[id]?.unit;
  if (unit === undefined) return null;
  let pending = fetching.get(unit);
  if (pending === undefined) {
    const file = UNIT_FILES[`./lessonSet/${unit}.generated.ts`];
    if (file === undefined) return null;
    pending = file().then((mod) => {
      for (const mol of mod.LESSON_SET) loaded.set(mol.id, mol);
    });
    fetching.set(unit, pending);
    pending.catch(() => fetching.delete(unit));
  }
  await pending;
  return loaded.get(id) ?? null;
}
