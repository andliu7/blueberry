/**
 * About how long a lesson, a deck of cards or an exam takes (owner, 25 Dec:
 * "all of the flashcards and lessons should have a general estimate for time it
 * takes ... hey this lesson will take 45 min").
 *
 * ONE PLACE, so the path, the cards and the study planner always say the same
 * number. The question counts are real: test/lessonTimes.test.ts counts them
 * from the lesson planner and fails when the table is out of date. The seconds
 * are estimates nobody has measured, so every figure on screen says "about".
 * Once a student has finished three lessons, their own pace scales the numbers.
 */
import { LESSON_QUESTIONS } from "./lessonQuestions.generated";

/** Answering one question and reading why. */
export const SECONDS_PER_LESSON_QUESTION = 40;
/** The opening of a lesson: its rule, its drawing and Bloom's hello. */
export const LESSON_OPENING_SECONDS = 120;
/** Flipping one flashcard and rating it. */
export const SECONDS_PER_CARD = 15;

const whole = (seconds: number) => Math.max(1, Math.round(seconds / 60));

/** How a student's own usual lesson time compares with the usual estimate, 1 when unknown. Held between half and double. */
export function paceScale(ownMinutes: number | null): number {
  if (ownMinutes === null) return 1;
  return Math.min(2, Math.max(0.5, ownMinutes / TYPICAL_LESSON_MINUTES));
}

/** Minutes for one lesson, or null when nothing is written for it yet. */
export function lessonMinutes(node: string, ownMinutes: number | null = null): number | null {
  const questions = LESSON_QUESTIONS[node];
  if (questions === undefined) return null;
  return whole((LESSON_OPENING_SECONDS + questions * SECONDS_PER_LESSON_QUESTION) * paceScale(ownMinutes));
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

const middle = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 5;
/** The middle lesson's estimate, what a student's own usual time is compared with. */
export const TYPICAL_LESSON_MINUTES = whole(LESSON_OPENING_SECONDS + middle(Object.values(LESSON_QUESTIONS)) * SECONDS_PER_LESSON_QUESTION);
