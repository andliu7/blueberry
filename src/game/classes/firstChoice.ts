/**
 * What a wrong drawing is stored as in first_tries.choice: one short key, the thing to say about it.
 *   a wrong arrow             its arrow key, "2e lp:a11 -> between:a11+a4"
 *   right arrows, one missing "left out " and the key of the first arrow of the answer that is not there
 * missedWords.ts reads both back. Nothing calls this yet: the drawing screen will, when first tries are sent.
 */

import type { ElectronFlowArrow } from "@blueberry/chem-core";
import { canonicalArrowKey } from "../tabs/trainer/equivalence";
import { arrowKey, gradeDrawing, otherWayRound, readMetalPairs } from "../tabs/trainer/grade";
import type { TrainerQuestionStep } from "../tabs/trainer/engine/question";

export const LEFT_OUT = "left out ";

/** Null for a right drawing, which has no wrong choice to store. */
export function wrongChoice({ step, symmetry }: Pick<TrainerQuestionStep, "step" | "symmetry">, drawn: readonly ElectronFlowArrow[]): string | null {
  const verdict = gradeDrawing(step, drawn, symmetry);
  if (verdict.kind === "correct") return null;
  const key = (arrow: ElectronFlowArrow) => canonicalArrowKey(step.from, arrow, symmetry);
  // The answer, less what was drawn, each arrow used once. A ring of arrows may go either way round.
  for (const answer of [step.arrows, otherWayRound(step) ?? []]) {
    const missing = [...answer];
    const right = readMetalPairs(step, drawn).every((arrow) => {
      const at = missing.findIndex((a) => key(a) === key(arrow));
      if (at >= 0) missing.splice(at, 1);
      return at >= 0;
    });
    // Asked before the sheet's verdict: half an answer can break a rule (carbon left with ten electrons) with every
    // arrow in it right, and naming one of those as the mistake would be false.
    if (right && missing[0] !== undefined) return LEFT_OUT + arrowKey(missing[0]);
  }
  if (verdict.kind === "not_requested" && verdict.extras[0] !== undefined) return arrowKey(verdict.extras[0]);
  const wanted = new Set(step.arrows.map(key));
  const wrong = drawn.find((arrow) => !wanted.has(key(arrow))) ?? drawn[0];
  return wrong === undefined ? null : arrowKey(wrong);
}
