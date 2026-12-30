/**
 * Whether one lesson has a section of its own in its unit's guidebook, known
 * without fetching the guide (Units 2 and up load late). A quiz, a topic that
 * is only mentioned and a lesson not written yet have none. The test
 * lessonGuideIcon.test.ts checks this rule against every written guide.
 */
import { PATHWAY_UNITS, checkpointUnitFor, pathwayNode } from "../demo/pathwayMap";
import { hasUnitGuide } from "./index";

export function unitOfLesson(nodeId: string): string | null {
  return PATHWAY_UNITS.find((unit) => unit.nodes.some((node) => node.id === nodeId))?.id ?? null;
}

export function hasGuideSection(nodeId: string): boolean {
  const node = pathwayNode(nodeId);
  if (node === null || node.playable === undefined || node.mentionOnly === true || node.role === "quiz" || checkpointUnitFor(nodeId) !== null) return false;
  const unit = unitOfLesson(nodeId);
  return unit !== null && hasUnitGuide(unit);
}
