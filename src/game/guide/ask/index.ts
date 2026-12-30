/**
 * Which units have ready questions. To give a unit its own, write uNAsk.ts
 * beside this file and add one line here; the page does the rest.
 */
import type { GuideQuestionSet } from "./types";
import { U9_ASK } from "./u9Ask";

const ASK: Readonly<Record<string, readonly GuideQuestionSet[]>> = { u9: U9_ASK };

export function questionsFor(unitId: string): readonly GuideQuestionSet[] {
  return ASK[unitId] ?? [];
}
