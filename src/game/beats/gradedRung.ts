/**
 * THE RUNG A SCORED RUN ASKS A QUESTION AT. A Challenge, an exam, a test-out,
 * a concept check, practice and a review all promise that a wrong answer is a
 * wrong answer. Some questions were written for a first meeting only (rung 0),
 * where a wrong pick still passes. Asked at that rung in a scored run, a miss
 * counted as right (critic, 28 Dec 2026: a Challenge went on after one). So a
 * scored run never uses rung 0: a first-meeting question is asked at rung 1,
 * with its words, options and answer unchanged.
 */
import { canFail, type MasteryLevel, type McqBeat } from "./types";

/** The first rung that can be missed, or 1 when the question lists none. */
export function gradedRung(levels: readonly MasteryLevel[]): MasteryLevel {
  return levels.find((level) => canFail(level)) ?? 1;
}

/** The question, listing a rung it can be missed at: the quiz screen drops one that does not list the rung it is played at. */
export function gradedBeat(beat: McqBeat): McqBeat {
  return beat.levels.some(canFail) ? beat : { ...beat, levels: [gradedRung(beat.levels)] };
}
