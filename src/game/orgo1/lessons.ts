/** What each draft lesson and checkpoint plays: the reused questions first, then the new ones. */
import type { PoolEntry } from "../content/u1/types";
import { STEREO_WALK_POOLS } from "../content/stereo/pool";
import type { StereoPoolEntry } from "../sandbox/stereoWalkSpec";
import { registerDraftFigures } from "../beats/mcq/draftFigures";
import { poolEntryOf, poolHomeOf } from "../beats/practice/pools";
import { O1_UNITS } from "./map.generated";
import { O1_CARDS, O1_OPTION_TILES, O1_POOLS, O1_SORT_FIGURES, O1_VISUALS } from "./pools.generated";
import { O1_REUSE } from "./reuse";
import type { O1Section, O1Unit } from "./types";

registerDraftFigures({ visuals: O1_VISUALS, tiles: O1_OPTION_TILES, sorts: O1_SORT_FIGURES, cards: O1_CARDS });

export interface O1Question {
  /** The lesson the question was written for: an Orgo II id for a reused one, "o1-..." for a new one. */
  readonly home: string;
  readonly entry: PoolEntry | StereoPoolEntry;
}

/** A reused question by id, or null when no live pool holds it (the test fails on that). */
export function existingQuestion(id: string): O1Question | null {
  for (const [home, entries] of Object.entries(STEREO_WALK_POOLS)) {
    const walk = entries.find((entry) => entry.id === id);
    if (walk !== undefined) return { home, entry: walk };
  }
  const home = poolHomeOf(id);
  const entry = home === null ? null : poolEntryOf(home, id);
  return home === null || entry === null ? null : { home, entry };
}

export function lessonQuestions(id: string): readonly O1Question[] {
  const reused = (O1_REUSE[id] ?? []).flatMap((q) => existingQuestion(q) ?? []);
  return [...reused, ...(O1_POOLS[id] ?? []).map((entry) => ({ home: id, entry }))];
}

export const CHECK_MAX = 8;

/** A checkpoint mixes its section's lessons, taking each lesson's last (hardest) question in turn. */
export function checkQuestions(section: O1Section): readonly O1Question[] {
  const lessons = section.lessons.map((lesson) => [...lessonQuestions(lesson.id)].reverse()).filter((list) => list.length > 0);
  const out: O1Question[] = [];
  for (let round = 0; out.length < CHECK_MAX && lessons.some((list) => list.length > round); round += 1) {
    for (const list of lessons) {
      const next = list[round];
      if (next !== undefined && out.length < CHECK_MAX && !out.some((q) => q.entry.id === next.entry.id)) out.push(next);
    }
  }
  return lessons.length >= 2 && out.length >= 4 ? out : [];
}

/** One stop on the path, lesson or checkpoint, with what it plays. */
export interface O1Stop {
  readonly id: string;
  readonly kind: "lesson" | "check";
  readonly title: string;
  readonly skill: string;
  readonly mistake: string | null;
  readonly optional: boolean;
  readonly questions: readonly O1Question[];
}

export function sectionStops(section: O1Section): readonly O1Stop[] {
  const stops: O1Stop[] = section.lessons.map((lesson) => ({
    id: lesson.id,
    kind: "lesson",
    title: lesson.title,
    skill: lesson.skill,
    mistake: lesson.mistake,
    optional: lesson.optional === true,
    questions: lessonQuestions(lesson.id),
  }));
  if (section.checkpoint !== null) {
    stops.push({ id: section.checkpoint.id, kind: "check", title: `Checkpoint: ${section.title}`, skill: section.checkpoint.skill, mistake: null, optional: false, questions: checkQuestions(section) });
  }
  return stops;
}

export function unitStops(unit: O1Unit): readonly O1Stop[] {
  return unit.sections.flatMap(sectionStops);
}

export function findStop(id: string): { readonly unit: O1Unit; readonly stop: O1Stop } | null {
  for (const unit of O1_UNITS) {
    const stop = unitStops(unit).find((one) => one.id === id);
    if (stop !== undefined) return { unit, stop };
  }
  return null;
}

/** The unit's place on the Path tab: "o1-b". */
export function unitSegment(unit: O1Unit): string {
  return `o1-${unit.letter.toLowerCase()}`;
}
