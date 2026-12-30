/**
 * The ready questions at the foot of a unit guide ("Ask Blueberry"). Pure data.
 *
 * There is no live AI here. Every answer is written ahead of time and tied to
 * something already in the unit: words quoted from its questions, or a
 * mechanism whose steps say the same thing. test/guideAsk.test.ts holds both.
 */
import type { Sourced } from "../types";

export interface GuideQuestion {
  readonly id: string;
  /** What a student would ask, in their words. */
  readonly ask: string;
  readonly answer: string;
  /** Questions in this unit that say it, quoted word for word. */
  readonly quotes: readonly Sourced[];
  /** A reaction in the player that shows it, by its sandbox id. */
  readonly mechanism?: string;
  /** A drawing from the lesson's "More on this" to show under the answer (GuideExample.draws). */
  readonly draw?: string;
}

/** One lesson's ready questions. */
export interface GuideQuestionSet {
  readonly node: string;
  readonly questions: readonly GuideQuestion[];
}
