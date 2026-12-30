/**
 * WRAP: the end of a lesson with parts, and the reward for it (rebuilt 25 Dec
 * 2026). Bloom's celebration with the stat tiles, the takeaway once more, the
 * pace row and the way on. It fits one phone screen without scrolling: short
 * screens drop the picture and the "Next" line, tall ones show both
 * (parts.css).
 *
 * It draws what it is handed and pays nothing. Every number is what the store
 * paid or what the lesson counted. The buttons are live from the first frame.
 */
import { Suspense, lazy, useState, type ReactNode } from "react";

import { FlameMark } from "../../app/ui/HudIcons";
import { isSectionFinal, pathwayNode } from "../../demo/pathwayMap";
import { costumeForNode } from "../../mascot/berryCostume";
import { LESSON_COMPLETE } from "../../mascot/bloomMotion";
import { BloomLessonComplete } from "../../mascot/progression/BloomLessonComplete";
import { dailyGoalLine, wrapReport, type EndScore } from "../../mascot/transitions/lessonBeats";
import { ChipPress } from "../ChipPress";
import type { Pace } from "../pace";
import { QuestionPicture } from "./LearnPart";
import { PartsBar, PartsFrame, Takeaway } from "./PartsFrame";
import type { LessonParts } from "./types";

const GoldNote = lazy(() => import("../ChallengeEnd").then((m) => ({ default: m.GoldNote })));
const PaceRow = lazy(() => import("../BeatRunner").then((m) => ({ default: m.PaceRow })));

/**
 * The line under the tiles on a day still short of the daily goal: "19 of 20
 * XP today. One more lesson counts today for your streak." A lesson can be
 * cleared and the streak not move (one wrong answer in a Unit 1 lesson pays 19
 * against a goal of 20), and this is the only place that says why. Nothing is
 * drawn once the goal is met: the streak screen tells that story.
 */
export function DailyGoalNote({ xpToday, goalXp }: { readonly xpToday: number; readonly goalXp: number }) {
  const line = dailyGoalLine({ xpToday, goalXp });
  return line === null ? null : (
    <p className="parts-end__goal" data-daily-goal>
      <FlameMark lit fill={goalXp > 0 ? xpToday / goalXp : 0} className="parts-end__flame" />
      <span>{line}</span>
    </p>
  );
}

/** What the clear paid, as the store has it. */
export interface WrapPay {
  readonly xp: number;
  readonly coins: number;
  /** How long the lesson took, start to clear, in seconds. */
  readonly seconds: number;
  readonly xpToday: number;
  readonly goalXp: number;
  /** Coins a perfect clear of this lesson would still add, 0 once earned. */
  readonly coinsOpen: number;
}

export interface WrapScreenProps {
  readonly node: string;
  readonly parts: LessonParts;
  readonly next: { readonly title: string } | null;
  readonly pace: Pace;
  readonly pay: WrapPay | null;
  readonly how: { readonly perfect: boolean; readonly tries: number; readonly wrong: number | null; readonly hints: number; readonly score: EndScore | null };
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  readonly onNext: () => void;
  readonly onBack: () => void;
  readonly onMore: () => void;
  /** The next lesson's start sheet, when it is open. */
  readonly children?: ReactNode;
}

export function WrapScreen({ node, parts, next, pace, pay, how, reducedMotion, onExit, onNext, onBack, onMore, children }: WrapScreenProps) {
  const mapNode = pathwayNode(node);
  // Only gold earned in the last moment or two, not gold from an earlier day.
  const [openedAt] = useState(() => Date.now() - 60_000);
  // The picture only has room on a tall screen (parts.css, 980px). Elsewhere it is not drawn at all, so the first frame has less to do.
  const [tall] = useState(() => typeof window !== "undefined" && window.innerHeight >= 980);
  const report = wrapReport({ ...how, coinsOpen: pay?.coinsOpen ?? 0 });
  return (
    <PartsFrame
      node={node}
      part="wrap"
      bar={<PartsBar parts={parts} current="wrap" fraction={1} reducedMotion={reducedMotion} />}
      reducedMotion={reducedMotion}
      onExit={onExit}
      foot={
        <div className="parts-foot">
          {next !== null ? (
            <ChipPress className="w-full" data-cta onClick={onNext}>
              Next lesson
            </ChipPress>
          ) : null}
          <div className="parts-foot__row">
            <ChipPress variant={next !== null ? "quiet" : "check"} onClick={onBack}>
              Back to path
            </ChipPress>
            <ChipPress variant="quiet" onClick={onMore}>
              Practice more
            </ChipPress>
          </div>
        </div>
      }
    >
      <div className="parts-wrap">
        <BloomLessonComplete
          reducedMotion={reducedMotion}
          xp={pay?.xp ?? null}
          diamonds={pay?.coins ?? null}
          title="Lesson cleared!"
          report={report}
          score={how.score}
          seconds={pay?.seconds ?? null}
          costume={costumeForNode(mapNode === null ? null : { ...mapNode, final: isSectionFinal(mapNode) })}
        />
        {/* A lesson with no Challenge turns gold on a perfect review, and hears it here. */}
        <Suspense fallback={null}>
          <GoldNote node={node} since={openedAt} />
        </Suspense>
        <div className="parts-wrap__rest bloom-lc-line" style={reducedMotion ? undefined : { animationDelay: `${LESSON_COMPLETE.restAtMs + LESSON_COMPLETE.restStaggerMs}ms` }}>
          {pay !== null ? <DailyGoalNote xpToday={pay.xpToday} goalXp={pay.goalXp} /> : null}
          <Takeaway text={parts.takeaway.text} small />
          {tall ? (
            <div className="parts-wrap__picture">
              <QuestionPicture id={parts.learn.figure} />
            </div>
          ) : null}
          {next !== null ? (
            <p className="parts-wrap__next">
              <strong>Next:</strong> {next.title}
            </p>
          ) : null}
          <div className="parts-wrap__pace">
            <Suspense fallback={null}>
              <PaceRow node={node} pace={pace} />
            </Suspense>
          </div>
        </div>
      </div>
      {children}
    </PartsFrame>
  );
}
