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

import { DIAMONDS_FLAWLESS, flawlessBonusOpen, type Receipt } from "@blueberry/economy";
import { hrefForLesson, hrefForTab } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import { ChargeGate } from "../../charge/ChargeGate";
import type { ChargeGateNode } from "../../charge/chargeGateModel";
import { economyKindFor, pathwayNode } from "../../demo/pathwayMap";
import { CelebrationPage } from "../../lesson/CelebrationPage";
import type { Celebration } from "../../lesson/celebrations";
import { daysSince, liveCelebration } from "../../lesson/celebrationLive";
import { Berry } from "../../mascot/Berry";
import { BloomTransition, BloomWait } from "../../mascot/transitions/BloomTransition";
import { beatForScreen, partWords, retryWords, scoreOf, type BeatWords, type FirstAnswer } from "../../mascot/transitions/lessonBeats";
import { browserStorage, clearSave, loadParts, saveParts } from "../../resume/lessonSave";
import { ChipPress } from "../ChipPress";
import type { Pace } from "../pace";
import type { PracticeLesson, PracticeLessonEnd } from "../practice/PracticeRunner";
import { LearnPart } from "./LearnPart";
import { PartsBar, PartsFrame } from "./PartsFrame";
import { NO_SKIPS, clearAtFor, firstStage, lessonFraction, lessonRule, mixQueue, nextStage, offersStarter, openingStage, stepsPlayed, type LessonStage, type MixItem, type PartSkips } from "./plan";
import { earlierQuestionFor, nextLessonAfter, partsPool } from "./pool";
import { StarterPart } from "./StarterPart";
import type { LessonParts } from "./types";
import { WrapScreen, type WrapPay } from "./WrapScreen";

const PracticeRunner = lazy(() => import("../practice/PracticeRunner").then((m) => ({ default: m.PracticeRunner })));
const StreakScreen = lazy(() => import("../../lesson/StreakScreen").then((m) => ({ default: m.StreakScreen })));

type Screen = LessonStage | "offerStarter" | "wrap" | "notCleared" | "more" | "streak" | "celebrate";

interface ClearNote extends WrapPay {
  /** The receipt, when this clear made today count for the first time. */
  readonly streak: Receipt | null;
  readonly celebration: Celebration | null;
}

export interface PartsLessonProps {
  readonly node: string;
  readonly parts: LessonParts;
  readonly pace: Pace;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  /** The parts the student left out on the intro screen (plan.ts skipOffer). */
  readonly skips?: PartSkips;
}

/**
 * The lesson with Bloom's in-between beats (mascot/transitions/), round 2:
 *
 *   opens       nothing. A big Bloom used to cover the screen for 400 ms, too
 *               short to read, so it looked like a glitch (owner, 25 Dec 2026).
 *   next part   a cue docked at the top corner: Bloom with the part's number,
 *               "Part 2 of 4: Learn" and what it asks. It never blocks.
 *   fresh try   a cue: "Try 2" and what the new try changes. It never blocks.
 *
 * The words come from lessonBeats.ts, so a test pins them.
 */
type LessonBeat = { readonly id: "nextPart" | "retry"; readonly words: BeatWords; readonly key: number };

export default function PartsLesson(props: PartsLessonProps) {
  const [beat, setBeat] = useState<LessonBeat | null>(null);
  const last = useRef<Screen | null>(null);
  const onScreen = (screen: Screen, tries: number) => {
    const was = last.current;
    last.current = screen;
    const stage = screen === "starter" || screen === "learn" || screen === "practice" ? screen : null;
    if (was === null) return;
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

function PartsLessonBody({ node, parts, pace, reducedMotion, onExit, skips = NO_SKIPS, onScreen }: PartsLessonProps & { readonly onScreen: (screen: Screen, tries: number) => void }) {
  const pool = useMemo(() => partsPool(node), [node]);
  const earlier = useMemo(() => earlierQuestionFor(node), [node]);
  const next = useMemo(() => nextLessonAfter(node), [node]);
  // Read once, when the lesson opens. Every field is a claim (lessonSave.ts loadParts).
  const [mark] = useState(() => loadParts(browserStorage(), node));

  const steps = parts.starter.steps.length;
  const [screen, setScreen] = useState<Screen>(() => (mark === null ? firstStage(parts, skips) : openingStage(parts, mark)));
  // A skipped Starter counts as behind them, and the clear pays for the steps they played (plan.ts stepsPlayed).
  const [starterSkipped, setStarterSkipped] = useState(mark === null ? skips.starter : mark.starterSkipped === true);
  const starterOffered = useRef(false);
  const [starterDone, setStarterDone] = useState(mark?.starterDone === true || (mark === null && skips.starter));
  const [starterSteps, setStarterSteps] = useState(mark?.starterDone === true ? steps : 0);
  // Starter steps right on the first pick this visit. A resumed Starter claims none.
  const starterRight = useRef(0);
  const [flawlessLost, setFlawlessLost] = useState(mark?.flawlessLost === true);
  const [hintsUsed, setHintsUsed] = useState(mark?.hintsUsed ?? 0);
  /**
   * The first answer to every question so far, for the score on Wrap: "step0"
   * for a Starter step, the question's id for a Practice one. A later answer to
   * the same question never improves it. Only a hint can still become a wrong.
   */
  const [firsts, setFirsts] = useState<Readonly<Record<string, FirstAnswer>>>(mark?.firsts ?? {});
  const countFirst = (key: string, answer: FirstAnswer) =>
    setFirsts((all) => (all[key] === undefined || (all[key] === "hint" && answer === "wrong") ? { ...all, [key]: answer } : all));
  /** The Starter step on screen, for the key above. */
  const starterAt = useRef(0);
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
    saveParts(browserStorage(), node, { part: screen === "notCleared" ? "practice" : screen, starterDone, flawlessLost, hintsUsed, starterSkipped, firsts });
  }, [screen, starterDone, flawlessLost, hintsUsed, starterSkipped, firsts, node]);

  const items: readonly MixItem[] = useMemo(() => pool.map((entry) => ({ id: entry.id, kind: entry.item.kind })), [pool]);
  const practice: PracticeLesson = useMemo(() => {
    const earlierItem: MixItem | null = earlier === null ? null : { id: earlier.id, kind: earlier.item.kind };
    const queue = mixQueue(items, parts, earlierItem, { openOnIdea: openOn, seed: tries });
    return {
      pool: earlier === null ? pool : [...pool, earlier],
      queue,
      rule: lessonRule(parts, queue, items, earlierItem),
      fixedSteps: stepsPlayed(parts, starterSkipped),
      starterRight: starterRight.current,
      flawlessLost,
      bar: (counted) => <PartsBar parts={parts} current="practice" fraction={starterSkipped ? Math.min(1, counted / clearAtFor(parts)) : lessonFraction(parts, steps, counted)} reducedMotion={reducedMotion} />,
      onMiss: (run) => {
        setFlawlessLost(true);
        // Two wrong to open with, and no Starter: offer it. Nothing right is lost, because nothing was right yet.
        if (offersStarter({ starterSkipped, offered: starterOffered.current, ...run })) {
          starterOffered.current = true;
          setScreen("offerStarter");
        }
      },
      onHint: () => {
        setFlawlessLost(true);
        setHintsUsed((n) => n + 1);
      },
      onAnswer: countFirst,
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
        const total = stepsPlayed(parts, starterSkipped);
        setNote({
          xp: receipt === null ? 0 : receipt.xp.reduce((sum, line) => sum + line.amount, 0),
          coins: diamonds,
          seconds: Math.max(1, Math.round((performance.now() - startedAt.current) / 1000)),
          streak: firstToday ? receipt : null,
          xpToday: after.economy.xp.today,
          goalXp: after.economy.xp.goalXp,
          coinsOpen: flawlessBonusOpen(after.journal, node) ? DIAMONDS_FLAWLESS : 0,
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
  }, [items, pool, earlier, parts, tries, openOn, steps, reducedMotion, node, starterSkipped]);
  // The live value, for the run to read at its end without rebuilding the queue.
  const live = useMemo(() => ({ ...practice, flawlessLost }), [practice, flawlessLost]);

  const bar = (current: "starter" | "learn" | "practice" | "wrap", done: number, counted = 0) => (
    <PartsBar parts={parts} current={current} fraction={starterSkipped ? Math.min(1, counted / clearAtFor(parts)) : lessonFraction(parts, done, counted)} reducedMotion={reducedMotion} />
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
          if (firstPick) {
            starterRight.current += 1;
            countFirst(`step${starterAt.current}`, "right");
          }
          starterAt.current += 1;
        }}
        onLost={(why) => {
          setFlawlessLost(true);
          countFirst(`step${starterAt.current}`, why === "hint" ? "hint" : "wrong");
          if (why === "hint") setHintsUsed((n) => n + 1);
        }}
        onDone={() => {
          setStarterDone(true);
          setStarterSteps(steps);
          setScreen(nextStage(parts, "starter", skips));
        }}
        onExit={onExit}
      />
    );
  }

  if (screen === "learn") {
    // "See the idea again" comes here with the Starter done: Learn then leads back to Practice.
    const after: LessonStage = starterDone ? "practice" : nextStage(parts, "learn", skips);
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

  if (screen === "offerStarter") {
    return (
      <PartsFrame
        node={node}
        part="practice"
        bar={bar("practice", 0)}
        reducedMotion={reducedMotion}
        onExit={onExit}
        foot={
          <div className="parts-foot">
            <ChipPress
              className="w-full"
              data-cta
              onClick={() => {
                setStarterSkipped(false);
                setStarterDone(false);
                setStarterSteps(0);
                setScreen("starter");
              }}
            >
              Do the Starter
            </ChipPress>
            <ChipPress variant="quiet" className="w-full" onClick={() => setScreen("practice")}>
              Keep practicing
            </ChipPress>
          </div>
        }
      >
        <div className="parts-end" role="status">
          <Berry mood="reading" behaviour="idle" sizePx={96} reducedMotion={reducedMotion} />
          <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">Want to warm up first?</h2>
          <p className="parts-end__next">
            The Starter has {steps} short {steps === 1 ? "step" : "steps"} on the same ideas. Practice will be here when you finish.
          </p>
        </div>
      </PartsFrame>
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
            Get {clearAtFor(parts)} right, on 2 different ideas, to clear this lesson. No XP yet.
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
  const counted = scoreOf(firsts);
  // Known only when every Starter step was counted too, or skipped: a bookmark from before this was counted has none.
  const known = starterSkipped || Array.from({ length: steps }, (_, i) => firsts[`step${i}`]).every((one) => one !== undefined);
  return (
    <WrapScreen
      node={node}
      parts={parts}
      next={next}
      pace={pace}
      pay={note}
      how={{ perfect: !flawlessLost, tries, wrong: known || counted.wrong > 0 ? counted.wrong : null, hints: hintsUsed, score: known ? counted : null }}
      reducedMotion={reducedMotion}
      onExit={toPath}
      onNext={() => afterWrap(true)}
      onBack={() => afterWrap(false)}
      onMore={() => setScreen("more")}
    >
      <ChargeGate node={gate} onClose={() => setGate(null)} reducedMotion={reducedMotion} />
    </WrapScreen>
  );
}
