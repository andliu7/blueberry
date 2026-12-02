/**
 * LESSON PARTS (documentation/designs/lesson-parts.md, 19 Nov 2026).
 *
 * A lesson with a row here plays four named parts: Starter, Learn, Practice,
 * Wrap. The rows are GENERATED (content/u1/lessonParts.ts, written by
 * scripts/u1_lesson_parts.py); this file is only their shape. A lesson with
 * no row plays as it did before.
 */

/** One guided starter step: a question the lesson already owns, asked exactly as written. */
export interface StarterStep {
  /** A pool entry or lesson MCQ id from THIS lesson. */
  readonly source: string;
  /**
   * Hint 1 says where to look in the picture. Hint 2, when there is one,
   * states the rule in the course's own words. Neither holds the right
   * option's text (the generator refuses it).
   */
  readonly hints: readonly [where: string, rule?: string];
  /** "<earlier lesson id>#<idea>": the idea step 1 leans on. Only on step 1 of a starter-first lesson. */
  readonly priorIdea?: string;
}

export interface KeyWord {
  readonly term: string;
  /** One plain sentence, copied from the lesson's own words. */
  readonly means: string;
  /** One example, copied from the lesson's own words. */
  readonly example: string;
}

export interface LessonParts {
  /** ONE rule with its condition, 20 words or fewer. A draft until the owner signs it. */
  readonly takeaway: {
    readonly text: string;
    /** Which idea (an index into `ideas`) the takeaway states. */
    readonly idea: number;
    readonly sources: readonly string[];
    readonly quotes: readonly string[];
  };
  /** Learn first when step 1 has no earlier idea to stand on, so the teaching comes before the first scored question. */
  readonly order: "starter-first" | "learn-first";
  readonly starter: { readonly steps: readonly StarterStep[] };
  readonly learn: {
    /** The id of the question whose generated drawing is the lesson's picture. */
    readonly figure: string;
    readonly keyWords: readonly KeyWord[];
    /** The worked example: the explainer's id and how many step taps it takes (4 or fewer). */
    readonly worked?: { readonly id: string; readonly taps: number };
  };
  readonly difficulty: "simple" | "hard";
  /** Only to override: simple 2, hard 3. */
  readonly clearAt?: 2 | 3;
  /** A hard lesson that owns a drawing: one counted answer must be a drawing. */
  readonly making?: true;
  /** The ideas this lesson's questions test, in teaching order. Internal labels, never chemistry. */
  readonly ideas: readonly string[];
  /** Pool entry id to the idea it tests. */
  readonly ideaOf: Readonly<Record<string, number>>;
  readonly placeholder: true;
}

export type LessonPartName = "starter" | "learn" | "practice" | "wrap";

/** The part names a student sees on the progress bar (owner decision 15). */
export const PART_LABEL: Readonly<Record<LessonPartName, string>> = Object.freeze({
  starter: "Starter",
  learn: "Learn",
  practice: "Practice",
  wrap: "Wrap",
});
