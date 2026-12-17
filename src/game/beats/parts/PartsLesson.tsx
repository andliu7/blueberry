/**
 * A LESSON WITH PARTS, start to finish (documentation/designs/lesson-parts.md):
 *
 *   Starter   2 or 3 guided steps that lead to the takeaway. It counts.
 *   Learn     paced cards: the takeaway and its picture, key words, a worked example.
 *   Practice  mixed questions that END WHEN CLEARED (simple 2 right, hard 3).
 *   Wrap      the takeaway again, the receipt, and what is next.
 *
 * A lesson whose step 1 has no earlier idea to lean on runs Learn first.
 *
 * WHAT IS TRUSTED. node_cleared is written once, by the live Practice clear
 * inside PracticeRunner, and nowhere else. This file never banks. The bookmark
 * (resume/lessonSave.ts saveParts) is the student's own localStorage: it holds
 * the part, whether the Starter is done, and the two marks that must outlive a
 * leave-and-resume and a "Try again" (flawless lost, hints used). It never
 * holds the Practice count, and a bookmark that says Wrap resumes at Practice.
 *
 * "Not cleared yet" pays nothing and keeps the Starter done. "Try again"
 * builds a new shuffled queue that opens on the missed idea.
 */
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { Receipt } from "@blueberry/economy";
import { hrefForLesson, hrefForTab } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import { ChargeGate } from "../../charge/ChargeGate";
import type { ChargeGateNode } from "../../charge/chargeGateModel";
import { economyKindFor, isSectionFinal, pathwayNode } from "../../demo/pathwayMap";
import { CelebrationPage } from "../../lesson/CelebrationPage";
import type { Celebration } from "../../lesson/celebrations";
import { daysSince, liveCelebration } from "../../lesson/celebrationLive";
import { Berry } from "../../mascot/Berry";
import { costumeForNode } from "../../mascot/berryCostume";
import { BloomTransition, BloomWait } from "../../mascot/transitions/BloomTransition";
import { beatForScreen, dailyGoalLine, partWords, retryWords, startWords, wrapReport, type BeatWords } from "../../mascot/transitions/lessonBeats";
import { BloomLessonComplete } from "../../mascot/progression/BloomLessonComplete";
import { browserStorage, clearSave, loadParts, saveParts } from "../../resume/lessonSave";
import { ChipPress } from "../ChipPress";
import type { Pace } from "../pace";
import type { PracticeLesson, PracticeLessonEnd } from "../practice/PracticeRunner";
import { LearnPart, QuestionPicture } from "./LearnPart";
import { PartsBar, PartsFrame, Takeaway } from "./PartsFrame";
import { clearAtFor, fixedSteps, lessonFraction, lessonRule, mixQueue, openingStage, stageAfter, type LessonStage, type MixItem } from "./plan";
import { earlierQuestionFor, nextLessonAfter, partsPool } from "./pool";
import { StarterPart } from "./StarterPart";
import type { LessonParts } from "./types";

const PracticeRunner = lazy(() => import("../practice/PracticeRunner").then((m) => ({ default: m.PracticeRunner })));
const StreakScreen = lazy(() => import("../../lesson/StreakScreen").then((m) => ({ default: m.StreakScreen })));
const PaceRow = lazy(() => import("../BeatRunner").then((m) => ({ default: m.PaceRow })));

/** 134 -> "2:14". */
function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

type Screen = LessonStage | "wrap" | "notCleared" | "more" | "streak" | "celebrate";

interface ClearNote {
  readonly xp: number;
  readonly coins: number;
  /** How long the lesson took, start to clear, in seconds. */
  readonly seconds: number;
  /** The receipt, when this clear made today count for the first time. */
  readonly streak: Receipt | null;
  readonly celebration: Celebration | null;
  /** Today's XP with this lesson's pay in it, and the student's daily goal, as the store has them after the clear. */
  readonly xpToday: number;
  readonly goalXp: number;
}

/**
 * The line under the receipt on a day still short of the daily goal: "19 of
 * 20 XP today. One more lesson counts today for your streak." A lesson can be
 * cleared and the streak not move (one slip in a Unit 1 lesson pays 19 against
 * a goal of 20), and this is the only place that says why. Nothing is drawn
 * once the goal is met: the streak screen tells that story.
 */
export function DailyGoalNote({ xpToday, goalXp }: { readonly xpToday: number; readonly goalXp: number }) {
  const line = dailyGoalLine({ xpToday, goalXp });
  return line === null ? null : (
    <p className="parts-end__next" data-daily-goal role="status">
      {line}
    </p>
  );
}

export interface PartsLessonProps {
  readonly node: string;
  readonly parts: LessonParts;
  readonly pace: Pace;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
}

/**
 * The lesson with Bloom's in-between beats (mascot/transitions/), round 2:
 *
 *   opens       a 400 ms takeover: a big Bloom over a see-through scrim, the
 *               lesson's name and "Part 1 of 4: Starter". The lesson is already
 *               drawn behind him, and a tap ends it.
 *   next part   a cue docked at the top corner: Bloom with the part's number,
 *               "Part 2 of 4: Learn" and what it asks. It never blocks.
 *   fresh try   a cue: "Try 2" and what the new try changes. It never blocks.
 *
 * The words come from lessonBeats.ts, so a test pins them.
 */
type LessonBeat = { readonly id: "lessonStart" | "nextPart" | "retry"; readonly words: BeatWords; readonly key: number };

export default function PartsLesson(props: PartsLessonProps) {
  const [beat, setBeat] = useState<LessonBeat | null>(null);
  const last = useRef<Screen | null>(null);
  const onScreen = (screen: Screen, tries: number) => {
    const was = last.current;
    last.current = screen;
    const stage = screen === "starter" || screen === "learn" || screen === "practice" ? screen : null;
    if (was === null) {
      if (stage === null) return;
      const title = pathwayNode(props.node)?.title ?? null;
      setBeat({ id: "lessonStart", words: startWords(props.parts, stage, title), key: 0 });
      return;
    }
    const next = beatForScreen(was, screen);
    if (next === null || stage === null) return;
    const words = next === "retry" ? retryWords(props.parts, tries + 1) : partWords(props.parts, stage);
    setBeat((b) => ({ id: next, words, key: (b?.key ?? 0) + 1 }));
  };
  return (
    <>
      <PartsLessonBody {...props} onScreen={onScreen} />
      {beat === null ? null : (
        <BloomTransition key={beat.key} id={beat.id} line={beat.words.line} sub={beat.words.sub} badge={beat.words.badge} reducedMotion={props.reducedMotion} onDone={() => setBeat(null)} />
      )}
    </>
  );
}

function PartsLessonBody({ node, parts, pace, reducedMotion, onExit, onScreen }: PartsLessonProps & { readonly onScreen: (screen: Screen, tries: number) => void }) {
  const pool = useMemo(() => partsPool(node), [node]);
  const earlier = useMemo(() => earlierQuestionFor(node), [node]);
  const next = useMemo(() => nextLessonAfter(node), [node]);
  // Read once, when the lesson opens. Every field is a claim (lessonSave.ts loadParts).
  const [mark] = useState(() => loadParts(browserStorage(), node));

  const steps = parts.starter.steps.length;
  const [screen, setScreen] = useState<Screen>(() => openingStage(parts, mark));
  const [starterDone, setStarterDone] = useState(mark?.starterDone === true);
  const [starterSteps, setStarterSteps] = useState(mark?.starterDone === true ? steps : 0);
  // Starter steps right on the first pick this visit. A resumed Starter claims none.
  const starterRight = useRef(0);
  const [flawlessLost, setFlawlessLost] = useState(mark?.flawlessLost === true);
  const [hintsUsed, setHintsUsed] = useState(mark?.hintsUsed ?? 0);
  /** Which try of Practice this is. Each new try reshuffles the queue. */
  const [tries, setTries] = useState(0);
  /** The idea the last try missed, for the next queue to open on. */
  const [openOn, setOpenOn] = useState<number | null>(null);
  const [note, setNote] = useState<ClearNote | null>(null);
  /** "Next lesson" was pressed: the screens after Wrap end on the next lesson's start sheet, not the path. */
  const wantsNext = useRef(false);
  /** The next lesson's start sheet (charge/ChargeGate.tsx), open over Wrap. It journals the entry and spends the charge, as the path does. */
  const [gate, setGate] = useState<ChargeGateNode | null>(null);
  const startedAt = useRef<number>(performance.now());
  // Before paint, so the beat covers the new part from its first frame.
  useLayoutEffect(() => onScreen(screen, tries), [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  // THE BOOKMARK. Written whenever the part or a mark changes, never after the
  // clear (the lesson is done then, and the bookmark is removed).
  useEffect(() => {
    if (screen !== "starter" && screen !== "learn" && screen !== "practice" && screen !== "notCleared") return;
    saveParts(browserStorage(), node, { part: screen === "notCleared" ? "practice" : screen, starterDone, flawlessLost, hintsUsed });
  }, [screen, starterDone, flawlessLost, hintsUsed, node]);

  const items: readonly MixItem[] = useMemo(() => pool.map((entry) => ({ id: entry.id, kind: entry.item.kind })), [pool]);
  const practice: PracticeLesson = useMemo(() => {
    const earlierItem: MixItem | null = earlier === null ? null : { id: earlier.id, kind: earlier.item.kind };
    const queue = mixQueue(items, parts, earlierItem, { openOnIdea: openOn, seed: tries });
    return {
      pool: earlier === null ? pool : [...pool, earlier],
      queue,
      rule: lessonRule(parts, queue, items, earlierItem),
      fixedSteps: fixedSteps(parts),
      starterRight: starterRight.current,
      flawlessLost,
      bar: (counted) => <PartsBar parts={parts} current="practice" fraction={lessonFraction(parts, steps, counted)} reducedMotion={reducedMotion} />,
      onMiss: () => setFlawlessLost(true),
      onEnd: (end: PracticeLessonEnd) => {
        if (!end.cleared || end.clear === null) {
          setOpenOn(end.missedIdea);
          setScreen("notCleared");
          return;
        }
        // The receipt for Wrap, read off what the store actually paid.
        const { before, after, diamonds } = end.clear;
        const receipt = after.lastReceipt;
        const lastDay = before.economy.streak.lastCountedDay;
        const firstToday = receipt !== null && !before.economy.streak.todayCounted && receipt.streak.counted;
        const total = fixedSteps(parts);
        setNote({
          xp: receipt === null ? 0 : receipt.xp.reduce((sum, line) => sum + line.amount, 0),
          coins: diamonds,
          seconds: Math.max(1, Math.round((performance.now() - startedAt.current) / 1000)),
          streak: firstToday ? receipt : null,
          xpToday: after.economy.xp.today,
          goalXp: after.economy.xp.goalXp,
          celebration:
            receipt === null
              ? null
              : liveCelebration({
                  receipt,
                  correct: total,
                  attempted: total,
                  elapsedMs: performance.now() - startedAt.current,
                  stageBefore: before.economy.xp.stage,
                  stageAfter: after.economy.xp.stage,
                  totalXp: after.economy.xp.total,
                  toNextStage: after.economy.xp.toNextStage,
                  firstToday,
                  daysAway: lastDay === null ? null : daysSince(lastDay, new Date().toLocaleDateString("en-CA")),
                  missesQueued: false,
                }),
        });
        clearSave(browserStorage(), node);
        setScreen("wrap");
      },
    };
    // flawlessLost is read when the run ends (PracticeRunner reads lesson.flawlessLost then), so a miss must not rebuild the queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, pool, earlier, parts, tries, openOn, steps, reducedMotion, node]);
  // The live value, for the run to read at its end without rebuilding the queue.
  const live = useMemo(() => ({ ...practice, flawlessLost }), [practice, flawlessLost]);

  const bar = (current: "starter" | "learn" | "practice" | "wrap", done: number, counted = 0) => (
    <PartsBar parts={parts} current={current} fraction={lessonFraction(parts, done, counted)} reducedMotion={reducedMotion} />
  );
  const toPath = () => navigate(hrefForTab("pathway"));
  // Where the screens after Wrap end: the path, or, after "Next lesson", Wrap again with the next lesson's start sheet open.
  const toEnd = () => {
    const nextNode = next === null ? null : pathwayNode(next.node);
    if (!wantsNext.current || next === null || nextNode === null || nextNode.playable === undefined) {
      toPath();
      return;
    }
    setScreen("wrap");
    setGate({ id: next.node, kind: economyKindFor(nextNode.kind, nextNode.playable), title: next.title, href: hrefForLesson(next.node) });
  };
  // After Wrap: the streak screen on the day's first clear, then the celebration page, then the path or the next lesson.
  const shown = useRef(false);
  const afterWrap = (toNext: boolean) => {
    wantsNext.current = toNext;
    // The streak and celebration screens play once. A second press goes straight on.
    if (shown.current) {
      toEnd();
      return;
    }
    shown.current = true;
    if (note?.streak != null && note.celebration?.id !== "first") setScreen("streak");
    else if (note?.celebration != null) setScreen("celebrate");
    else toEnd();
  };

  if (screen === "starter") {
    return (
      <StarterPart
        node={node}
        parts={parts}
        pool={pool}
        bar={(done) => bar("starter", done)}
        reducedMotion={reducedMotion}
        onStep={(firstPick) => {
          setStarterSteps((n) => n + 1);
          if (firstPick) starterRight.current += 1;
        }}
        onLost={(why) => {
          setFlawlessLost(true);
          if (why === "hint") setHintsUsed((n) => n + 1);
        }}
        onDone={() => {
          setStarterDone(true);
          setStarterSteps(steps);
          setScreen(stageAfter(parts, "starter") ?? "practice");
        }}
        onExit={onExit}
      />
    );
  }

  if (screen === "learn") {
    // "See the idea again" comes here with the Starter done: Learn then leads back to Practice.
    const after: LessonStage = starterDone ? "practice" : (stageAfter(parts, "learn") ?? "practice");
    return <LearnPart node={node} parts={parts} bar={bar("learn", starterSteps)} next={after} reducedMotion={reducedMotion} onDone={() => setScreen(after)} onExit={onExit} />;
  }

  if (screen === "practice") {
    return (
      <Suspense fallback={<BloomWait label="Loading the practice set." tip={parts.takeaway.text} reducedMotion={reducedMotion} />}>
        <PracticeRunner key={`${node}:try${tries}`} node={node} onExit={onExit} reducedMotion={reducedMotion} lesson={live} />
      </Suspense>
    );
  }

  if (screen === "more") {
    // PRACTICE MORE: every question of the lesson, as free practice. No charge, no pay, no event.
    return (
      <Suspense fallback={<BloomWait label="Loading the practice set." tip={parts.takeaway.text} reducedMotion={reducedMotion} />}>
        <PracticeRunner key={`${node}:more`} node={node} onExit={() => setScreen("wrap")} reducedMotion={reducedMotion} free={{ pool, onEnd: () => setScreen("wrap") }} />
      </Suspense>
    );
  }

  if (screen === "notCleared") {
    return (
      <PartsFrame
        node={node}
        part="practice"
        bar={bar("practice", steps)}
        reducedMotion={reducedMotion}
        onExit={onExit}
        foot={
          <div className="parts-foot">
            <ChipPress
              className="w-full"
              data-cta
              onClick={() => {
                setTries((n) => n + 1);
                setScreen("practice");
              }}
            >
              Try again
            </ChipPress>
            <ChipPress variant="quiet" className="w-full" onClick={() => setScreen("learn")}>
              See the idea again
            </ChipPress>
          </div>
        }
      >
        <div className="parts-end" role="status">
          <Berry mood="focused" behaviour="idle" sizePx={80} reducedMotion={reducedMotion} />
          <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">Not cleared yet</h2>
          <p className="parts-end__next">
            This lesson clears at {clearAtFor(parts)} right on the first pick, across 2 ideas. No XP yet.
          </p>
          <p className="parts-end__next">Your Starter stays done. The next try opens on the idea you missed.</p>
        </div>
      </PartsFrame>
    );
  }

  if (screen === "streak" && note?.streak != null) {
    return (
      <Suspense fallback={null}>
        <StreakScreen receipt={note.streak} reducedMotion={reducedMotion} onContinue={() => (note.celebration != null ? setScreen("celebrate") : toEnd())} />
      </Suspense>
    );
  }
  if (screen === "celebrate" && note?.celebration != null) {
    return <CelebrationPage c={note.celebration} reducedMotion={reducedMotion} onCta={toEnd} />;
  }

  // WRAP. Reached only from the live clear above, never from a bookmark.
  const mapNode = pathwayNode(node);
  // What the clear says about the learning, not only the pay (round 3).
  const report = wrapReport(parts, { tries, flawlessLost, hintsUsed });
  return (
    <PartsFrame
      node={node}
      part="wrap"
      bar={bar("wrap", steps, clearAtFor(parts))}
      reducedMotion={reducedMotion}
      onExit={toPath}
      foot={
        <div className="parts-foot">
          {next !== null ? (
            <ChipPress className="w-full" data-cta onClick={() => afterWrap(true)}>
              Next lesson
            </ChipPress>
          ) : null}
          <div className="parts-foot__row">
            <ChipPress variant={next !== null ? "quiet" : "check"} onClick={() => afterWrap(false)}>
              Back to path
            </ChipPress>
            <ChipPress variant="quiet" onClick={() => setScreen("more")}>
              Practice more
            </ChipPress>
          </div>
        </div>
      }
    >
      <div className="parts-end">
        <BloomLessonComplete reducedMotion={reducedMotion} xp={note?.xp ?? null} diamonds={note?.coins ?? null} costume={costumeForNode(mapNode === null ? null : { ...mapNode, final: isSectionFinal(mapNode) })} sizePx={140}>
          <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">Lesson cleared</h2>
          <p className="parts-report__tag">{report.headline}</p>
        </BloomLessonComplete>
        {/* The receipt, in the numbers the store paid. Nothing is drawn until the clear has landed. */}
        {note !== null ? (
          <ul className="parts-receipt" aria-label="This lesson">
            <li className="parts-tile">
              <span className="parts-tile__label">XP</span>
              <strong className="parts-tile__value">+{note.xp}</strong>
            </li>
            <li className="parts-tile">
              <span className="parts-tile__label">{note.coins === 1 ? "Coin" : "Coins"}</span>
              <strong className="parts-tile__value">+{note.coins}</strong>
            </li>
            <li className="parts-tile">
              <span className="parts-tile__label">Time</span>
              <strong className="parts-tile__value">{clock(note.seconds)}</strong>
            </li>
          </ul>
        ) : null}
        {/* Under the XP line, only on a day still short of the goal: why the streak has not moved yet. */}
        {note !== null ? <DailyGoalNote xpToday={note.xpToday} goalXp={note.goalXp} /> : null}
        <ul className="parts-report" aria-label="How it went">
          {report.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Takeaway text={parts.takeaway.text} small />
        <QuestionPicture id={parts.learn.figure} />
        {next !== null ? (
          <p className="parts-end__next">
            <strong>Next: {next.title}.</strong> {next.opens ?? ""}
          </p>
        ) : null}
        <Suspense fallback={null}>
          <PaceRow node={node} pace={pace} />
        </Suspense>
      </div>
      <ChargeGate node={gate} onClose={() => setGate(null)} reducedMotion={reducedMotion} />
    </PartsFrame>
  );
}
