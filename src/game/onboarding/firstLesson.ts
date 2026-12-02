/**
 * Which lesson opens straight after "Take me in" (design 12.3).
 *
 * The first lesson carries the whole first impression, so it must be one a
 * student can clear: a SIMPLE lesson with parts. The pick is the nearest such
 * lesson at or before the lesson the path marks as current. "Right at the
 * start", or no such lesson, gives the first lesson of the course. "Where I
 * tested" gets no exception.
 *
 * Pure: the caller passes the path, the journal and the parts lookup. What
 * "simple" means and what a simple lesson clears at are read from the lesson
 * parts table, never restated here.
 */
import type { EconomyEvent } from "@blueberry/economy";
import type { PathwayNode, PathwayUnit } from "../demo/pathwayMap";
import type { LessonParts } from "../beats/parts/types";
import { deriveMapPathway } from "../tabs/pathway/pathwayState";
import type { StartChoice } from "./flow";

/** The lessons a student can play on the main line, in path order. */
export function playableLessons(units: readonly PathwayUnit[]): readonly PathwayNode[] {
  return units.flatMap((unit) => unit.nodes.filter((node) => node.kind !== "branch" && node.playable !== undefined));
}

export function firstLessonNode(input: {
  readonly choice: StartChoice;
  readonly units: readonly PathwayUnit[];
  readonly journal: readonly EconomyEvent[];
  readonly partsFor: (node: string) => LessonParts | null;
}): PathwayNode | null {
  const lessons = playableLessons(input.units);
  const first = lessons[0] ?? null;
  if (input.choice === "beginning" || first === null) return first;

  const current = deriveMapPathway(input.units, input.journal).currentNodeId;
  const at = lessons.findIndex((node) => node.id === current);
  if (at === -1) return first;
  for (let index = at; index >= 0; index -= 1) {
    const node = lessons[index]!;
    if (input.partsFor(node.id)?.difficulty === "simple") return node;
  }
  return first;
}
