/**
 * How long a guide takes to read. The guide's own number: it is shown in the
 * guide's header and never added to a lesson's time. Pure, no React.
 */
import type { UnitGuide } from "./types";

/** Words a minute. Slower than plain prose (about 230), because a chemistry line gets read against its drawing. */
export const WORDS_A_MINUTE = 200;

export const words = (text: string) => text.split(/\s+/).filter((word) => word !== "").length;

/** Whole minutes for these lines, never under one. */
export function minutesFor(lines: readonly string[]): number {
  return Math.max(1, Math.round(lines.reduce((sum, line) => sum + words(line), 0) / WORDS_A_MINUTE));
}

/** The words a student reads: the intro, every idea, every mistake and its fix. Null when no lesson is written yet. */
export function readingMinutes(guide: UnitGuide): number | null {
  if (guide.stages.length === 0) return null;
  return minutesFor([
    guide.intro,
    ...guide.stages.flatMap((stage) => [
      ...stage.lessons.flatMap((lesson) => lesson.ideas.flatMap((idea) => (idea.bridge === undefined ? [idea.text] : [idea.text, idea.bridge.text]))),
      ...stage.mistakes.flatMap((item) => [item.mistake, item.fix]),
    ]),
  ]);
}
