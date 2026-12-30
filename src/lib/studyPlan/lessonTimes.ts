/**
 * About how long a lesson, a deck of cards or an exam takes (owner, 25 Dec:
 * "all of the flashcards and lessons should have a general estimate for time it
 * takes ... hey this lesson will take 45 min").
 *
 * ONE PLACE, so the path, the cards and the study planner always say the same
 * number. The question counts are real: test/lessonTimes.test.ts counts them
 * from the lesson planner and fails when the table is out of date. The seconds
 * are estimates nobody has measured, so every figure on screen says "about".
 * Once a student has finished three lessons, their own pace scales the numbers:
 * measured.ts times them, and paceFrom there gives the pace to pass in here.
 */
import { LESSON_QUESTIONS } from "./lessonQuestions.generated";

/** Answering one question and reading why. */
export const SECONDS_PER_LESSON_QUESTION = 40;
/** The opening of a lesson: its rule, its drawing and Bloom's hello. */
export const LESSON_OPENING_SECONDS = 120;
/** Flipping one flashcard and rating it. */
export const SECONDS_PER_CARD = 15;

const whole = (seconds: number) => Math.max(1, Math.round(seconds / 60));

/** What an estimate is multiplied by for a student's own pace (1.5 is half as long again), 1 when unknown. Held between half and double. */
export function paceScale(pace: number | null): number {
  return pace === null ? 1 : Math.min(2, Math.max(0.5, pace));
}

/** Minutes for one lesson, or null when nothing is written for it yet. */
export function lessonMinutes(node: string, pace: number | null = null): number | null {
  const questions = LESSON_QUESTIONS[node];
  if (questions === undefined) return null;
  return whole((LESSON_OPENING_SECONDS + questions * SECONDS_PER_LESSON_QUESTION) * paceScale(pace));
}

/** Minutes for this many flashcards, once through. */
export function cardsMinutes(cards: number): number {
  return whole(cards * SECONDS_PER_CARD);
}

/** "about 9 min". */
export function aboutMinutes(minutes: number): string {
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `about ${hours} hr${rest === 0 ? "" : ` ${rest} min`}`;
}
