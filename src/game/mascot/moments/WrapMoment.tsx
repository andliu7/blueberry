/**
 * The last screen of a lesson, for the moments gallery (?m=wrapPerfect and its
 * siblings). Development only. The numbers are made up, but each set is one the
 * economy would really pay for a four-step lesson.
 */
import { WrapScreen, type WrapScreenProps } from "../../beats/parts/WrapScreen";
import { U1_LESSON_PARTS } from "../../content/u1/lessonParts";
import type { LessonParts } from "../../beats/parts/types";

export const WRAP_IDS = ["wrapPerfect", "wrapWrong", "wrapTries", "wrapReplay"] as const;
export type WrapId = (typeof WRAP_IDS)[number];

/** The lesson with the longest takeaway, so a screen that fits this one fits them all. */
const LONGEST = Object.entries(U1_LESSON_PARTS).reduce((a, b) => (b[1].takeaway.text.length > a[1].takeaway.text.length ? b : a)) as [string, LessonParts];

const SETS: Record<WrapId, Pick<WrapScreenProps, "pay" | "how">> = {
  wrapPerfect: { pay: { xp: 24, coins: 35, seconds: 134, xpToday: 24, goalXp: 20, coinsOpen: 0 }, how: { perfect: true, tries: 0, wrong: 0, hints: 0, score: { right: 4, asked: 4 } } },
  wrapWrong: { pay: { xp: 19, coins: 30, seconds: 158, xpToday: 19, goalXp: 20, coinsOpen: 5 }, how: { perfect: false, tries: 0, wrong: 1, hints: 0, score: { right: 4, asked: 5 } } },
  wrapTries: { pay: { xp: 19, coins: 30, seconds: 341, xpToday: 19, goalXp: 20, coinsOpen: 5 }, how: { perfect: false, tries: 1, wrong: 3, hints: 1, score: { right: 6, asked: 10 } } },
  wrapReplay: { pay: { xp: 5, coins: 2, seconds: 96, xpToday: 5, goalXp: 20, coinsOpen: 5 }, how: { perfect: false, tries: 0, wrong: 1, hints: 0, score: { right: 4, asked: 5 } } },
};

export default function WrapMoment({ id, reducedMotion, onReplay }: { readonly id: WrapId; readonly reducedMotion: boolean; readonly onReplay: () => void }) {
  const [node, parts] = LONGEST;
  return (
    <WrapScreen node={node} parts={parts} next={{ title: "Rank the carbocations" }} pace={0} {...SETS[id]} reducedMotion={reducedMotion} onExit={onReplay} onNext={onReplay} onBack={onReplay} onMore={onReplay} />
  );
}
