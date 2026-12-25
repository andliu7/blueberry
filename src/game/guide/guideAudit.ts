/**
 * What a unit's guidebook owes the path: which lessons it must have, and which
 * it is missing. One rule, read by the coverage test (test/guideCoverage.test.ts)
 * and by the owner's review page (signoff/GuideReviewPage.tsx), so the count on
 * the page is the count the test holds. Pure data, no React.
 */
import type { PathwayNode, PathwayUnit } from "../demo/pathwayMap";
import { roadOf } from "../tabs/pathway/unitShape";
import type { UnitGuide } from "./types";

/**
 * The lessons a guide must have a section for: everything a student can play
 * that is not a checkpoint. Unit 0's scenes are left out, because each chapter
 * is a scene and a lesson about the same thing, and the guide writes one
 * section for the pair.
 */
export function guideLessonsOwed(unit: PathwayUnit): readonly PathwayNode[] {
  return unit.nodes.filter(
    (node) => node.playable !== undefined && node.role !== "quiz" && !node.mentionOnly && !(unit.id === "u0" && node.role === "video"),
  );
}

/** Lessons with no section and checkpoints no stage links, by id. Everything owed, when there is no guide. */
export function missingFromGuide(unit: PathwayUnit, guide: UnitGuide | null): readonly string[] {
  const has = new Set((guide?.stages ?? []).flatMap((stage) => [...stage.lessons.map((lesson) => lesson.node), ...(stage.checkpoint === null ? [] : [stage.checkpoint])]));
  const quizzes = unit.nodes.filter((node) => node.role === "quiz" && node.playable !== undefined);
  return [...guideLessonsOwed(unit), ...quizzes].map((node) => node.id).filter((id) => !has.has(id));
}

/** Every node in the order the path draws it: each main-line stop, then the side quests beside it. */
export function roadOrder(unit: PathwayUnit): readonly string[] {
  return roadOf(unit).flatMap((stop) => [stop.node.id, ...stop.sides.map((side) => side.id)]);
}
