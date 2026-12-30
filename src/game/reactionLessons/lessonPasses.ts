/**
 * The reaction a lesson ends on, for a lesson that has one and no trainer step
 * of its own to draw it in. Owner, 28 Dec 2026: the reaction belongs inside
 * the lesson, not on a card beside its Start key.
 */
import { hasChallengeRun, pathwayNode } from "../demo/pathwayMap";
import { WATCH_INDEX } from "../pathway-sheet/watchIndex.generated";
import { readProgress, roundFor } from "../sandbox/mechanismProgress";

/** The sandbox mechanism to draw in the lesson, or null. hasChallengeRun is false exactly when the lesson already draws on the trainer. */
export function lessonReactionFor(nodeId: string): string | null {
  const node = pathwayNode(nodeId);
  const push = WATCH_INDEX[nodeId]?.push;
  return node === null || push === undefined || !hasChallengeRun(node) ? null : push;
}

/** The passes still to draw: with help then alone the first time, alone after that, none once it was drawn clean. */
export function passesFor(mechId: string): readonly ("help" | "alone")[] {
  const round = roundFor(readProgress().byId[mechId]);
  return round === "help" ? ["help", "alone"] : round === "solo" ? ["alone"] : [];
}
