/**
 * The in-a-row run on screen. The rules are practice/run.ts; this file owns
 * the useState, picks the existing surface for each pool item (the MCQ
 * runner, the sort ladder, the match board, all unchanged) and banks the
 * clear once.
 *
 * ONE PROBLEM PER MOUNT. Each surface is keyed by the problem id and how many
 * answers came before it, so a requeued problem mounts fresh instead of
 * showing its previous answer. A `key` change is React's plain way to throw
 * a component's state away.
 *
 * THE FIRST ANSWER IS THE ONE THAT COUNTS. A sort ladder lets the student
 * adjust and re-check until it is right, and the run is about getting it
 * right first time, so the first judged result is kept and later ones ignored.
 *
 * Every pool entry is a draft, so the header carries the human-gate mark
 * while any entry in the run is a placeholder.
 *
 * A LESSON WITH PARTS (documentation/designs/lesson-parts.md) plays its
 * Practice here through the `lesson` prop: a queue beats/parts/plan.ts mixed,
 * ended by the clear rule in run.ts, with no tier header and no "Stop here".
 * It banks the one node_cleared, with the lesson's FIXED step count, and hands
 * the ending to its caller (beats/parts/PartsLesson.tsx), which shows Wrap or
 * "Not cleared yet". Its Practice count is never saved. "Practice more" is the
 * `free` prop: the rest of the pool, no clear, no event.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { clearsBeat, rightFirstTry, type BeatResult, type McqBeat } from "../types";
import { gradedBeat, gradedRung } from "../gradedRung";
import { checkpointUnitFor, economyKindFor, isSectionFinal, pathwayNode } from "../../demo/pathwayMap";
import { hrefForLesson } from "../../app/routes";
import type { ChargeGateNode } from "../../charge/chargeGateModel";
import { HUMAN_GATE_MARK } from "../../pathway-sheet/nodeSheetModel";
import { showDraftMarks } from "../../app/flags";
import { ChipPress } from "../ChipPress";
import { LessonBar } from "../LessonBar";
import { Press } from "../../app/ui/Press";
import { ExitMark } from "../chromeIcons";
import { ChargeMark } from "../../app/ui/HudIcons";
import type { PoolEntry } from "../../content/u1/types";
import { sortFiguresFor } from "../sortFigures";
import { challengePool, isExamRun, practicePool } from "./pools";
// The unit exam's ending (Unit 2 draft, 2026-10-17): verdict, stat tiles, per-topic rows.
import { ExamEnd } from "./ExamEnd";
import { recordBestRun } from "./bestRun";
import { browserStorage, clearSave, loadPractice, savePractice } from "../../resume/lessonSave";
import { ResumePrompt } from "../../resume/ResumePrompt";
import {
  CLEAR_AT,
  answerProblem,
  challengePassed,
  cleared,
  currentProblem,
  endPerfectReview,
  endSaid,
  missedIdea,
  nextTier,
  startLessonRun,
  startPracticeRun,
  stopRun,
  unreachableTiers,
  type LessonRule,
  type PracticeRunState,
} from "./run";
import { plural } from "@/lib/helpers";
import { withFirstStep } from "../../content/u1/workedFade";
import { U1_POOLS } from "../../content/u1";
import { sayWhyBeatFor } from "../sayWhy";
// The practice ladder (gauntlet 1 Dec 2026, piece H): harder after two right, easier after a miss, "got it" at the top.
import { answer as ladderAnswer, ladderItems, startLadder, startRungFor, topRungOf, type LadderState } from "../../practice-ladder/ladder";
import { ladderOrder } from "../../practice-ladder/inRun";
import { appendSkillEvent, memoriesNow } from "../../practice-ladder/skillJournal";
import { backInWords } from "../../practice-ladder/revisit";
// UI round 2 Dec 2026: the why after every graded question, and an ending that names the skill and its misses.
import { WhyStep, preloadSimpler } from "../../practice-ladder/WhyStep";
import { missedIdeas, runVerdict } from "../../practice-ladder/explain";
import { poolHomeOf } from "./pools";
import { missedFromPoolEntry, recordNewMisses } from "../../mistakes/saveLessonMistakes";
import "../../practice-ladder/ladder.css";
import { PieceWait } from "@/game/app/ui/Skeleton";

const ChallengeEnd = lazy(() => import("../ChallengeEnd"));
const McqRunner = lazy(() => import("../mcq/McqRunner").then((m) => ({ default: m.McqRunner })));
const SortBeatView = lazy(() => import("../sort/SortBeatView").then((m) => ({ default: m.SortBeatView })));
const MatchBoardFromSpec = lazy(() => import("../match/MatchBoard").then((m) => ({ default: m.Board })));
const DrawBeatView = lazy(() => import("../draw/DrawBeatView").then((m) => ({ default: m.DrawBeatView })));
const KeqTypedQuestion = lazy(() => import("../../energy/KeqTypedQuestion").then((m) => ({ default: m.KeqTypedQuestion })));
const NmrProductQuestion = lazy(() => import("../../tabs/spectra/NmrProductQuestion").then((m) => ({ default: m.NmrProductQuestion })));
// Route questions (5 Dec 2026, owner default Q12): Unit 3's synthesis lesson and its exam.
const RouteQuestion = lazy(() => import("../route/RouteQuestion").then((m) => ({ default: m.RouteQuestion })));
// "Practice again" is a fresh entry, so it charges like any other start (resume/ResumePrompt.tsx START OVER does the same).
const ChargeGate = lazy(() => import("../../charge/ChargeGate").then((m) => ({ default: m.ChargeGate })));

/** The charge sheet's node for a fresh run of this lesson, built as the resume screen builds it. */
function againGateNode(node: string): ChargeGateNode {
  const mapNode = pathwayNode(node);
  const kind = mapNode?.playable !== undefined ? economyKindFor(mapNode.kind, mapNode.playable) : "concept";
  const final = isSectionFinal(mapNode ?? { id: node });
  return { id: node, kind, title: mapNode?.title ?? node, href: hrefForLesson(node), ...(final ? { final: true } : {}) };
}

/**
 * A missed problem comes back with its options moved round by one, so the
 * student re-reads them instead of tapping the same position again (round 4
 * critic). Options are matched by id everywhere, so the order is free to change.
 */
function rotated(beat: McqBeat): McqBeat {
  return beat.options.length < 2 ? beat : { ...beat, options: [...beat.options.slice(1), beat.options[0]!] };
}

/** What the progress store held just before and just after a lesson's clear, for the Wrap receipt. */
type Snapshot = ReturnType<(typeof import("../../app/progress"))["progress"]["getSnapshot"]>;

/** How a lesson's Practice ended. `clear` is set only when the live run cleared and was banked. */
export interface PracticeLessonEnd {
  readonly cleared: boolean;
  /** The idea of the first missed question, for "Try again" to open on. */
  readonly missedIdea: number | null;
  readonly clear: { readonly diamonds: number; readonly before: Snapshot; readonly after: Snapshot } | null;
}

/** The Practice part of a lesson with parts. Built by beats/parts/PartsLesson.tsx. */
export interface PracticeLesson {
  /** Every entry the queue may hold, the earlier-lesson question included. */
  readonly pool: readonly PoolEntry[];
  /** The mixed order for this try (beats/parts/plan.ts mixQueue). */
  readonly queue: readonly string[];
  readonly rule: LessonRule;
  /** Starter steps plus clearAt: what a clear reports, however many questions were asked. */
  readonly fixedSteps: number;
  /** Starter steps right on the first pick, for the first-try count a clear reports. */
  readonly starterRight: number;
  /** The flawless bonus was already lost before Practice (a Starter miss or hint, or an earlier try). */
  readonly flawlessLost: boolean;
  /** The lesson's own progress bar, given the counted answers so far. */
  readonly bar: (counted: number) => ReactNode;
  /** A wrong answer: how many questions have been asked with this one, and how many were right. */
  readonly onMiss: (run: { readonly asked: number; readonly right: number }) => void;
  /** A right answer that used the hint. It counts toward the clear, and the score is no longer perfect. */
  readonly onHint: () => void;
  /** Every answer, by question id, for the score on the lesson's last screen. */
  readonly onAnswer?: (id: string, answer: "right" | "wrong" | "hint") => void;
  readonly onEnd: (end: PracticeLessonEnd) => void;
}

/** "Practice more": the rest of a cleared lesson's pool. No clear, no pay, no event. */
export interface PracticeFree {
  readonly pool: readonly PoolEntry[];
  readonly onEnd: () => void;
}

export interface PracticeRunnerProps {
  readonly node: string;
  readonly onExit: () => void;
  /** The ending's Continue. Defaults to onExit; BeatRunner passes its recap (U1-P2) here. */
  readonly onFinish?: () => void;
  readonly reducedMotion?: boolean;
  /** Play the node's Challenge set with no second chance (run.ts). A pass banks challenge_passed, never a clear. */
  readonly challenge?: boolean;
  /** The Challenge met its first miss, or was won: the entry paid for it is used up. */
  readonly onChallengeOver?: () => void;
  /** What the first answer costs, said over the first question until it is given. 0 says nothing. */
  readonly price?: number;
  /** The first answer was judged: this is the moment the run is paid for. Never on a Challenge or a lesson's part. */
  readonly onFirstAnswer?: () => void;
  /** The run ended, cleared or not: what was paid for it is used up. */
  readonly onRunOver?: () => void;
  /** Starts the next Challenge run, already paid for (ChallengeEnd.tsx). */
  readonly onChallengeAgain?: () => void;
  /** Play a lesson's Practice part: ends when cleared (run.ts lesson rule). */
  readonly lesson?: PracticeLesson;
  /** Play "Practice more": free practice that writes no event. */
  readonly free?: PracticeFree;
}

/**
 * "Practice again" on a laddered ending opens the charge sheet, then starts a fresh run in place: the round
 * key throws the old run's state away, the plain React way (see the header).
 */
export function PracticeRunner(props: PracticeRunnerProps) {
  const [round, setRound] = useState(0);
  return (
    <PracticeRun
      key={round}
      {...props}
      onAgain={() => {
        clearSave(browserStorage(), props.node);
        setRound((n) => n + 1);
      }}
    />
  );
}

function PracticeRun({ node, onExit, onFinish, reducedMotion = false, challenge = false, lesson, free, onChallengeAgain, onChallengeOver, price = 0, onFirstAnswer, onRunOver, onAgain }: PracticeRunnerProps & { readonly onAgain: () => void }) {
  const parts = lesson !== undefined || free !== undefined;
  const pool = useMemo(
    () => lesson?.pool ?? free?.pool ?? (challenge ? challengePool(node) : practicePool(node)),
    [node, challenge, lesson?.pool, free?.pool],
  );
  // A unit exam plays the whole set and passes on first-try share, never on a run (run.ts, exam mode).
  const exam = !challenge && !parts && isExamRun(node);
  const byId = useMemo(() => new Map(pool.map((entry) => [entry.id, entry])), [pool]);
  // THE LADDER rides on plain practice and "Practice more" only. A Challenge, a unit exam and
  // a lesson with parts keep their own order and rules untouched (DESIGN H2).
  const laddered = !challenge && !exam && lesson === undefined;
  const items = useMemo(() => ladderItems(pool), [pool]);
  const top = useMemo(() => topRungOf(items), [items]);
  const [ladder, setLadder] = useState<LadderState>(() => startLadder(node, startRungFor(0, memoriesNow().get(node)?.slipped === true)));
  const [state, setState] = useState<PracticeRunState>(() => {
    if (lesson !== undefined) return startLessonRun(lesson.queue, lesson.rule);
    const fresh = startPracticeRun(pool.map((entry) => entry.id), challenge, exam);
    return laddered ? ladderOrder(fresh, items, ladder) : fresh;
  });
  // The start rung also reads the unit's pace (beats/pace.ts), which needs the journal. Before the first answer only.
  useEffect(() => {
    if (!laddered) return;
    let live = true;
    void Promise.all([import("../../app/progress"), import("../pace")]).then(([{ progress }, { paceForNode }]) => {
      if (!live) return;
      const rung = startRungFor(paceForNode(progress.getSnapshot().journal, node), memoriesNow().get(node)?.slipped === true);
      const next = startLadder(node, rung);
      // Only before the first answer: a run already under way keeps the rung it earned.
      setState((run) => (run.answered === 0 ? ladderOrder(run, items, next) : run));
      setLadder((was) => (was.streakAtRung > 0 || was.gotIt || was.rung === rung ? was : next));
    });
    return () => {
      live = false;
    };
    // Read once per node: the pace does not move during a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node, laddered]);
  // Save as you go (resume/lessonSave.ts): a run saved on an earlier visit, offered before the first problem.
  // A lesson's Practice count is never saved (the bookmark holds the part only), so it never resumes here.
  const [resumable, setResumable] = useState<PracticeRunState | null>(() =>
    parts ? null : loadPractice(browserStorage(), node, pool.map((entry) => entry.id), challenge),
  );
  const [banked, setBanked] = useState<number | null>(null);
  const bankedOnce = useRef(false);
  // The first judged result of the problem on screen. A ref: recording it must not re-render.
  const firstResult = useRef<BeatResult | null>(null);
  // Whether the problem on screen has been judged, and how. State, not a ref,
  // because the header's count must move the moment the tray says "Nice",
  // not later when the student presses KEEP GOING (A2 round 5).
  const [judged, setJudged] = useState<boolean | null>(null);
  // SAVE A WRONG ANSWER TO MISTAKES THE MOMENT IT IS JUDGED (15 Dec). Until
  // then a practice run, and so every Unit 1 lesson's Practice part, never
  // wrote to the mistake bank at all, and leaving half way lost even the
  // misses a finished run would have kept. Once per question per visit.
  const savedMisses = useRef(new Set<string>());
  useEffect(() => {
    if (judged !== false) return;
    const on = currentProblem(state);
    const entry = on === null ? undefined : byId.get(on);
    if (entry !== undefined) recordNewMisses([missedFromPoolEntry(entry, node)], savedMisses.current);
    // Only a new judgement saves; the problem on screen is read as it stands at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [judged]);
  // The moment of the miss, not its Continue: a reload with the answer on screen must not be a free second go.
  useEffect(() => {
    if (challenge && (judged === false || state.finished)) onChallengeOver?.();
    // Only a new judgement or the end of the run is news here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, judged, state.finished]);
  // A judged answer is the start of the run: leaving before it costs nothing, and paying twice cannot happen (the ticket is taken once).
  useEffect(() => {
    if (challenge || parts) return;
    if (judged !== null) onFirstAnswer?.();
    if (state.finished) onRunOver?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenge, parts, judged, state.finished]);
  // "Say why" first (Unit 1 review suggestion 3): the problem key whose reason step is done.
  const [whyDone, setWhyDone] = useState<string | null>(null);
  // The charge sheet "Practice again" opens, or null while it is closed.
  const [againGate, setAgainGate] = useState<ChargeGateNode | null>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  const shownRun = judged === null ? state.run : judged ? state.run + 1 : 0;

  // Write the run after every judged answer, as if its Continue had been
  // pressed, so a reload lands on the next problem. An answer that ends the run
  // is not written: the ending banks it, and replaying that last problem is
  // better than a bookmark past a clear that never landed.
  useEffect(() => {
    if (resumable !== null || parts) return;
    const next = judged === null ? state : answerProblem(state, judged);
    if (judged !== null && next.finished && !state.finished) return;
    savePractice(browserStorage(), node, pool.map((entry) => entry.id), next);
  }, [state, judged, resumable, node, pool, parts]);

  // A two-option question whose first pick was right: it counts only once its say-why step is right too.
  const [whyOwed, setWhyOwed] = useState<{ readonly key: string; readonly result: BeatResult } | null>(null);
  // THE WHY SCREEN (UI round 2 Dec 2026): on a laddered run every graded answer shows the item's own
  // explanation before the run moves on. The answer is held here, judged but not committed, so the count
  // in the header already shows it and Continue commits it exactly as the surface's own Continue used to.
  const [whyShown, setWhyShown] = useState<{ readonly key: string; readonly result: BeatResult | null; readonly counts: boolean } | null>(null);
  useEffect(() => {
    if (laddered) void preloadSimpler();
  }, [laddered]);
  const answer = (result: BeatResult | null, counts = true) => {
    const on = currentProblem(state);
    if (laddered && on !== null && byId.has(on)) {
      setWhyShown({ key: `${on}:${state.answered}`, result, counts });
      return;
    }
    commit(result, counts);
  };
  /** `slipped`: the pick was right and its reason was not, so it is no longer a perfect run. */
  const commit = (result: BeatResult | null, counts = true, slipped = false) => {
    setWhyShown(null);
    firstResult.current = null;
    setJudged(null);
    setWhyOwed(null);
    // A right answer after the hint moves the lesson on, as it does everywhere else (owner, 25 Oct and 25 Dec).
    const right = result !== null && clearsBeat(result);
    if (!right || slipped) lesson?.onMiss({ asked: state.answered + 1, right: state.counted?.length ?? 0 });
    else if (!rightFirstTry(result)) lesson?.onHint();
    const answeredId = currentProblem(state);
    if (answeredId !== null) lesson?.onAnswer?.(answeredId, !right || slipped ? "wrong" : rightFirstTry(result) ? "right" : "hint");
    if (!laddered) {
      const perfect = right && !slipped && rightFirstTry(result);
      setState((live) => answerProblem(perfect ? live : endPerfectReview(live), right, counts));
      return;
    }
    const nextLadder = ladderAnswer(ladder, right, top);
    // The first "got it" of this session is journalled once. It pays nothing (practice-ladder/skillJournal.ts).
    if (nextLadder.gotIt && !ladder.gotIt) {
      appendSkillEvent({ kind: "skill_got_it", at: new Date().toISOString(), skill: node, ...(currentProblem(state) !== null ? { items: [currentProblem(state)!] } : {}) });
    }
    setLadder(nextLadder);
    setState((live) => ladderOrder(answerProblem(live, right, counts), items, nextLadder));
  };
  const keepFirst = (result: BeatResult) => {
    if (firstResult.current === null) {
      firstResult.current = result;
      setJudged(clearsBeat(result));
    }
  };

  // Bank once, when the session ends: the best run locally, and the clear only at CLEAR_AT.
  useEffect(() => {
    if (!state.finished || bankedOnce.current) return;
    bankedOnce.current = true;
    // A Challenge never banks a clear, the same rule BeatRunner keeps: a pass
    // journals challenge_passed, a fail journals nothing.
    if (state.challenge) {
      if (!challengePassed(state)) return;
      let live = true;
      void import("../../app/progress").then(({ progress }) => {
        const diamonds = progress.passChallenge(node);
        if (live) setBanked(diamonds);
      });
      return () => {
        live = false;
      };
    }
    // An exam has no in-a-row rule, so it records no in-a-row best (round 4 critic: a failed u2-check saved one).
    if (state.exam !== true) recordBestRun(node, state.best);
    // "Practice more" writes no event: nothing below this block runs for it.
    if (free !== undefined) {
      free.onEnd();
      return;
    }
    // An uncleared session banks nothing, and the ending shows no payout line.
    if (lesson !== undefined && !cleared(state)) lesson.onEnd({ cleared: false, missedIdea: missedIdea(state), clear: null });
    if (!cleared(state)) return;
    let live = true;
    const spine = pathwayNode(node)?.kind === "spine";
    void Promise.all([import("../../app/progress"), import("../../upsell/noteLessonClear"), import("../../chest/chestFlow")]).then(([{ progress }, { noteLessonClear }, { earnChestForClear, sectionChestFor }]) => {
      const before = progress.getSnapshot();
      const diamonds = progress.clearNode(node, "concept", {
        // A lesson's flawless bonus spans its Starter and every try, so the mark its bookmark carries is read too.
        flawless: state.missed.length === 0 && lesson?.flawlessLost !== true,
        // A lesson with parts reports its FIXED step count (starter steps + clearAt), so asking more never pays more.
        stepsInOneSitting: lesson !== undefined ? lesson.fixedSteps : state.answered,
        spine,
        ...(lesson !== undefined ? { cleared: Math.min(lesson.fixedSteps, lesson.starterRight + (state.counted?.length ?? 0)) } : {}),
      });
      const after = progress.getSnapshot();
      // A section's last lesson saves its chest, as the seven-slot lesson's ending does. A practice stop earns
      // its own gift; a checkpoint's present is opened on the map.
      if (lesson !== undefined || sectionChestFor(node) === null) earnChestForClear(progress, node);
      // The Pro sheet may ask, on the way back to the path (upsell/upsellRule.ts).
      noteLessonClear(after);
      if (live) setBanked(diamonds);
      if (live) lesson?.onEnd({ cleared: true, missedIdea: null, clear: { diamonds, before, after } });
    });
    return () => {
      live = false;
    };
    // `lesson` and `free` are read once, when the run ends; the ref above stops a second pass.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, node]);

  const id = currentProblem(state);
  const entry: PoolEntry | undefined = id === null ? undefined : byId.get(id);
  const draft = pool.some((item) => item.placeholder);
  const status: StatusProps = {
    state,
    shownRun,
    draft,
    poolSize: pool.length,
    onStop: () => setState(stopRun),
    price: judged === null && state.answered === 0 ? price : 0,
    ...(laddered && pool.length > 0 ? { ladder: { rung: Math.min(ladder.rung, top), top, gotIt: ladder.gotIt } } : {}),
    ...(lesson !== undefined
      ? { bar: lesson.bar(state.counted?.length ?? 0), note: id !== null && lesson.rule.uncounted.includes(id) ? "From an earlier lesson" : null }
      : free !== undefined
        ? { bar: <p className="run-count__label">Practice more</p>, note: null }
        : {}),
  };
  const header = <RunHeader {...status} onExit={onExit} />;

  if (pool.length === 0) {
    return (
      <div className="beat-runner beat-runner--empty" role="status">
        <p>This practice set is not written yet.</p>
        <Press onClick={onExit}>
          Back to the pathway
        </Press>
      </div>
    );
  }

  if (resumable !== null) {
    return (
      <ResumePrompt
        node={node}
        title={pathwayNode(node)?.title ?? ""}
        // An exam has no in-a-row rule, so its resume line does not mention one (round 4).
        detail={`${plural(resumable.answered, "problem", "problems")} completed${resumable.run > 0 && !exam ? `, ${resumable.run} in a row` : ""}`}
        saved={`${resumable.answered} saved ${resumable.answered === 1 ? "problem" : "problems"}`}
        bar={<RunCount state={resumable} run={resumable.run} />}
        reducedMotion={reducedMotion}
        onExit={onExit}
        onRestart={() => {
          clearSave(browserStorage(), node);
          setResumable(null);
        }}
        onContinue={() => {
          // A save written before exam mode existed comes back as an exam all the same.
          setState(exam ? { ...resumable, exam: true } : resumable);
          setResumable(null);
        }}
      />
    );
  }

  if (entry === undefined && state.exam === true) {
    return (
      <div className="beat-runner">
        <div className="beat-runner__stage beat-runner__stage--gutter">
          <ExamEnd node={node} state={state} ids={pool.map((one) => one.id)} banked={banked} onContinue={onFinish ?? onExit} reducedMotion={reducedMotion} />
        </div>
      </div>
    );
  }

  // A lesson's ending belongs to its caller (Wrap or "Not cleared yet"), reached through onEnd above.
  if (entry === undefined && parts) return <div className="beat-runner" role="status" aria-label="Finishing" />;

  if (entry === undefined && state.challenge) {
    return (
      <div className="beat-runner">
        <div className="beat-runner__stage beat-runner__stage--gutter">
          <Suspense fallback={null}>
            <ChallengeEnd node={node} passed={challengePassed(state)} right={state.correct} banked={banked} reducedMotion={reducedMotion} onExit={onExit} onAgain={onChallengeAgain ?? onAgain} />
          </Suspense>
        </div>
      </div>
    );
  }

  if (entry === undefined) {
    return (
      // The ending drops the live count: "0 in a row" over "Lesson cleared" contradicts itself.
      <div className="beat-runner">
        <div className="beat-runner__stage beat-runner__stage--gutter">
          <div className="flex min-h-0 w-full flex-1 flex-col justify-center">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-bb-border bg-bb-card p-6 text-center">
            <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">
              {cleared(state) ? (checkpointUnitFor(node) !== null ? "Checkpoint cleared" : "Lesson cleared") : "Not cleared yet"}
            </h2>
            <p className="text-scale-base text-bb-foreground">{endSaid(state)}</p>
            {laddered ? (
              <LadderVerdict
                node={node}
                gotIt={ladder.gotIt}
                rung={Math.min(ladder.rung, top)}
                top={top}
                missed={state.missed}
                explanationOf={(one) => byId.get(one)?.explanation}
              />
            ) : null}
            {banked !== null && banked > 0 ? (
              <p className="lesson-banked">
                +{plural(banked, "coin", "coins")}
              </p>
            ) : null}
            {laddered ? (
              <div className="ladder-verdict__keys">
                <ChipPress onClick={onFinish ?? onExit}>Continue</ChipPress>
                <ChipPress ref={againRef} variant="quiet" onClick={() => setAgainGate(againGateNode(node))}>
                  Practice again
                </ChipPress>
              </div>
            ) : (
              <ChipPress className="mt-2 w-full" onClick={onFinish ?? onExit}>
                Continue
              </ChipPress>
            )}
          </div>
          </div>
        </div>
        {againGate !== null ? (
          <Suspense fallback={null}>
            <ChargeGate
              node={againGate}
              onClose={() => {
                setAgainGate(null);
                // As on the resume screen: the sheet's keys close on pointerdown, so focus comes back a tick later.
                window.setTimeout(() => againRef.current?.focus({ preventScroll: true }), 0);
              }}
              onStarted={onAgain}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        ) : null}
      </div>
    );
  }

  const key = `${entry.id}:${state.answered}`;
  const item = entry.item;
  // THE FADE (Unit 1 review suggestion 1): the run's first problem carries the
  // worked example's first step in its brief; every later one carries nothing.
  // Never on a Challenge or an exam, which promise no help.
  // Not in a lesson with parts either: its Learn part shows the worked example itself.
  const fade = state.answered === 0 && !state.challenge && state.exam !== true && !parts;
  // SAY WHY FIRST (Unit 1 review suggestion 3, the owner's standing rule): a
  // missed problem that comes back opens on its reason, asked at level 0 so it
  // cannot fail, then the problem itself. Not on a Challenge or an exam.
  const sayWhy =
    state.missed.includes(entry.id) && !state.challenge && state.exam !== true && whyDone !== key
      ? sayWhyBeatFor(entry, U1_POOLS[node] ?? pool, Object.values(U1_POOLS).flat())
      : null;
  // The say-why a two-option question owes before its right pick may count (lesson rule).
  if (whyShown !== null && whyShown.key === key) {
    const held = whyShown;
    return (
      <WhyStep
        key={`whyshown:${key}`}
        entry={entry}
        right={held.result !== null && clearsBeat(held.result)}
        home={poolHomeOf(entry.id) ?? node}
        // "Stop here" on the why screen commits the held answer first, so the ending counts it.
        header={
          <RunHeader
            {...status}
            onStop={() => {
              commit(held.result, held.counts);
              setState(stopRun);
            }}
            onExit={onExit}
          />
        }
        onContinue={() => commit(held.result, held.counts)}
      />
    );
  }
  const owed = whyOwed !== null && whyOwed.key === key ? sayWhyBeatFor(entry, U1_POOLS[node] ?? pool, Object.values(U1_POOLS).flat()) : null;
  if (whyOwed !== null && owed !== null) {
    return (
      <div className="beat-runner">
        <div className="beat-runner__stage">
          <Suspense fallback={<PieceWait>Loading the next problem.</PieceWait>}>
            <McqRunner
              key={`owed:${key}`}
              node={node}
              level={1}
              beats={[owed]}
              onExit={onExit}
              reducedMotion={reducedMotion}
              progressSlot={<RunStatus {...status} />}
              onDone={(results) => {
                const reasoned = results[0] !== undefined && rightFirstTry(results[0]);
                commit(whyOwed.result, reasoned, !reasoned);
              }}
            />
          </Suspense>
        </div>
      </div>
    );
  }
  if (sayWhy !== null) {
    return (
      <div className="beat-runner">
        <div className="beat-runner__stage">
          <Suspense fallback={<PieceWait>Loading the next problem.</PieceWait>}>
            <McqRunner
              key={`why:${key}`}
              node={node}
              level={0}
              beats={[sayWhy]}
              onExit={onExit}
              reducedMotion={reducedMotion}
              progressSlot={<RunStatus {...status} />}
              onDone={() => setWhyDone(key)}
            />
          </Suspense>
        </div>
      </div>
    );
  }
  return (
    <div className="beat-runner">
      {item.kind === "mcq" ? null : header}
      <div className={`beat-runner__stage${item.kind === "mcq" ? "" : " beat-runner__stage--gutter"}`}>
        <Suspense fallback={<PieceWait>Loading the next problem.</PieceWait>}>
          {item.kind === "mcq" ? (
            <McqRunner
              key={key}
              node={node}
              level={gradedRung(item.beat.levels)}
              beats={[gradedBeat(state.missed.includes(entry.id) ? rotated(item.beat) : fade ? withFirstStep(node, item.beat) : item.beat)]}
              onExit={onExit}
              reducedMotion={reducedMotion}
              hints={parts}
              progressSlot={<RunStatus {...status} />}
              onProgress={(progress) => {
                if (progress.answered > 0) setJudged(progress.cleared > 0);
              }}
              onDone={(results) => {
                const result = results[0] ?? null;
                // Two options: a right first pick owes its say-why before it may count. With none to ask, it does not count.
                if (lesson !== undefined && item.beat.options.length === 2 && result !== null && clearsBeat(result) && !state.missed.includes(entry.id)) {
                  if (sayWhyBeatFor(entry, U1_POOLS[node] ?? pool, Object.values(U1_POOLS).flat()) !== null) setWhyOwed({ key, result });
                  else answer(result, false);
                  return;
                }
                answer(result);
              }}
            />
          ) : null}
          {item.kind === "sort" ? (
            <SortBeatView
              key={key}
              content={item.content}
              level={gradedRung(item.content.beat.levels)}
              figures={sortFiguresFor(entry.id)}
              onResult={keepFirst}
              onContinue={() => answer(firstResult.current)}
            />
          ) : null}
          {item.kind === "match" ? (
            <MatchBoardFromSpec
              key={key}
              spec={item.board}
              onComplete={keepFirst}
              onContinue={() => answer(firstResult.current)}
            />
          ) : null}
          {item.kind === "draw" ? (
            <DrawBeatView key={key} beat={fade ? withFirstStep(node, item.beat) : item.beat} level={gradedRung(item.beat.levels)} onResult={keepFirst} onContinue={() => answer(firstResult.current)} />
          ) : null}
          {item.kind === "keqTyped" ? (
            <KeqTypedQuestion key={key} question={item.question} level={gradedRung([2])} onResult={keepFirst} onContinue={() => answer(firstResult.current)} />
          ) : null}
          {item.kind === "nmrProduct" ? (
            <NmrProductQuestion key={key} question={item.question} level={gradedRung([1])} onResult={keepFirst} onContinue={() => answer(firstResult.current)} />
          ) : null}
          {item.kind === "route" ? (
            <RouteQuestion key={key} spec={item.spec} explanation={entry.explanation} level={gradedRung(item.spec.levels)} onResult={keepFirst} onContinue={() => answer(firstResult.current)} />
          ) : null}
        </Suspense>
      </div>
    </div>
  );
}

/**
 * "N in a row", drawn as the one lesson bar (LessonBar.tsx) every lesson
 * header carries, filling toward the next tier, with a short count after it.
 * A2 round 6: the tier used to sit in a second line floating over the
 * question ("3 in a row unlocks Pro"); it was folded into the count, and on
 * 2 Dec 2026 the count's words left too, so the header is the bar alone.
 */
function RunCount({ state, run }: { readonly state: PracticeRunState; readonly run: number }) {
  // An exam counts questions, not a run: "Question 3 of 14".
  if (state.exam === true) {
    // A missed question comes back once, so the total grows by one on a miss: honest, not padded.
    const total = state.answered + state.queue.length;
    const at = Math.min(state.answered + 1, total);
    return (
      <div className="run-count__row">
        <LessonBar fraction={state.answered / Math.max(1, total)} label={`Unit exam, question ${at}`} />
        <p className="run-count__label" aria-live="polite">{`${at} of ${total}`}</p>
      </div>
    );
  }
  // A Challenge has no tiers to aim for: every problem in the set, first time.
  const next = state.challenge ? null : nextTier(run);
  const goal = next?.at ?? Math.max(run, 1);
  // UI round 2 Dec 2026 (judges' list): the tier count ("0 of 3 for Pro") left the question's header.
  // It read as the paid plan and sat in the question's way; the bar still fills toward the next tier,
  // a screen reader still hears the count, and the ending names the tier reached (run.ts endSaid).
  return (
    <div className="run-count__row">
      <LessonBar fraction={run / goal} label={next !== null ? `${run} right in a row` : "Right in a row"} />
      {next === null ? (
        <p className="run-count__label" aria-live="polite">
          {`${run} in a row`}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The laddered ending, made specific (UI round 2 Dec 2026, judges' list): which
 * skill, where it stands, what the misses were about, and when it comes back.
 * "Practice again" sits under Continue (see the ending above).
 */
function LadderVerdict({
  node,
  gotIt,
  rung,
  top,
  missed,
  explanationOf,
}: {
  readonly node: string;
  readonly gotIt: boolean;
  readonly rung: number;
  readonly top: number;
  readonly missed: readonly string[];
  readonly explanationOf: (id: string) => string | undefined;
}) {
  const memory = memoriesNow().get(node);
  const back = gotIt && memory !== undefined ? backInWords(memory, Date.now()) : null;
  const verdict = runVerdict({ skill: pathwayNode(node)?.title ?? "This skill", gotIt, rung, top, back, misses: missed.length });
  const ideas = missedIdeas(missed, explanationOf);
  return (
    <div className="ladder-verdict" role="status">
      {gotIt ? (
        <p className="ladder-gotit">
          <span className="ladder-gotit__mark" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="18" height="18">
              <path d="M5.5 10.5l3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          {verdict.status}
        </p>
      ) : (
        <p className="ladder-verdict__skill">{verdict.status}</p>
      )}
      {ideas.length > 0 ? (
        <>
          <p className="ladder-verdict__label">{missed.length === 1 ? "What you missed" : `What you missed (${missed.length})`}</p>
          <ul className="ladder-verdict__missed">
            {ideas.map((idea) => (
              <li key={idea}>{idea}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="ladder-verdict__line">No misses this run.</p>
      )}
      <p className="ladder-verdict__line">{verdict.when}</p>
    </div>
  );
}

/** The ladder's rung beside the count: three steps, filled to the rung, and "Got it" once held. */
function LadderPips({ rung, top, gotIt }: { readonly rung: number; readonly top: number; readonly gotIt: boolean }) {
  const label = gotIt ? "Got it" : `Level ${rung} of ${top}`;
  return (
    <span className="ladder-pips" role="img" aria-label={label} title={label} data-gotit={gotIt ? "true" : "false"}>
      {Array.from({ length: top }, (_, i) => (
        <span key={i} className="ladder-pips__step" data-on={i < rung ? "true" : "false"} style={{ height: `${8 + i * 5}px` }} />
      ))}
    </span>
  );
}

/** What the first answer will cost, before it is given. */
function PriceNote({ price }: { readonly price: number }) {
  if (price <= 0) return null;
  return (
    <p className="run-price">
      Your first answer uses <ChargeMark className="run-price__bolt" />
      {price} energy
    </p>
  );
}

interface StatusProps {
  readonly price: number;
  /** The ladder's rung, on a laddered run only. */
  readonly ladder?: { readonly rung: number; readonly top: number; readonly gotIt: boolean };
  /** A lesson with parts draws its own bar here, in place of the tier count and "Stop here". */
  readonly bar?: ReactNode;
  /** One short line under that bar ("From an earlier lesson"), or null. */
  readonly note?: string | null;
  readonly state: PracticeRunState;
  /** The count to show: state.run, or the judged-but-not-yet-continued value. */
  readonly shownRun: number;
  readonly draft: boolean;
  readonly poolSize: number;
  readonly onStop: () => void;
}

/**
 * The run's status: the count, Stop once the lesson is cleared, the draft
 * mark, and which tiers this pool is too small for. One component, so the
 * MCQ runner's own top bar (where it rides as `progressSlot`) and the header
 * the other surfaces get say the same thing.
 */
function RunStatus({ state, shownRun, draft, poolSize, onStop, bar, note, ladder, price }: StatusProps) {
  // A lesson with parts: its own bar, no tier and no Stop. The lesson ends when it is cleared.
  if (bar !== undefined) {
    return (
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{bar}</div>
          {ladder !== undefined ? <LadderPips {...ladder} /> : null}
        </div>
        {note != null ? <p className="parts-note">{note}</p> : null}
        {draft && showDraftMarks() ? <p className="text-scale-xs text-bb-muted-foreground">{HUMAN_GATE_MARK}</p> : null}
      </div>
    );
  }
  const shut = unreachableTiers(poolSize);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <RunCount state={state} run={shownRun} />
        </div>
        {ladder !== undefined ? <LadderPips {...ladder} /> : null}
        {cleared(state) && !state.finished && !state.challenge && state.exam !== true ? <ChipPress block={false} variant="quiet" onClick={onStop}>Stop here</ChipPress> : null}
      </div>
      <PriceNote price={price} />
      {draft && showDraftMarks() ? <p className="text-scale-xs text-bb-muted-foreground">{HUMAN_GATE_MARK}</p> : null}
      {shut.length > 0 && state.best >= CLEAR_AT && !state.challenge && state.exam !== true ? (
        <p className="text-scale-xs text-bb-muted-foreground">
          {`This set has ${poolSize} problems, too few for ${shut.map((tier) => tier.name).join(" or ")} yet.`}
        </p>
      ) : null}
    </div>
  );
}

function RunHeader({ onExit, ...status }: StatusProps & { readonly onExit: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
      {/* onClick, not onPointerDown, so Enter and Space leave too. */}
      <button type="button" onClick={onExit} aria-label="Leave this practice" title="Leave this practice" className="lesson-exit">
        <ExitMark />
      </button>
      <div className="min-w-0 flex-1">
        <RunStatus {...status} />
      </div>
    </div>
  );
}
