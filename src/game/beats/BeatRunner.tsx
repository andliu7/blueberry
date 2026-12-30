/**
 * One pathway node in, one LESSON out: the node's authored beats played in
 * the seven-slot template order, under the recipe strip, closed by the
 * reward slot.
 *
 * WHY THIS FILE EXISTS. Five beat surfaces were built in parallel, each
 * behind its own directory and each with its own props: the MCQ runner wants
 * a node id, the match board wants one MatchBeat, the sort view wants a
 * SortContent, the synthesis beat wants one SynthesisGapProblem. That is the
 * right shape for each of them in isolation and the wrong shape for the
 * pathway, which knows one thing only: the id of the node the student
 * tapped. This file is the adapter between those two facts, and it is the
 * only place that knows all of them exist.
 *
 * WHAT CHANGED WITH THE TEMPLATE (S4 lesson-flow piece). The old runner
 * resolved a node to exactly ONE beat kind and played it, so a node carrying
 * an MCQ and a ladder never showed the ladder. Now template.ts plans every
 * authored beat into the slot ordering (hook, recognise, connect, order,
 * produce, recycle, reward) and this runner plays the plan in sequence, with
 * the recipe strip as the lesson's progress bar and a reward card closing
 * the run. The ordering rule, the run state machine and the strip's segments
 * are pure functions in template.ts, where the suite can hold them; this
 * file owns the useState and the wiring, nothing else. The node-to-ladder
 * table moved there with the plan, and is re-exported below so its readers
 * keep their import path.
 *
 * THE NON-OBVIOUS REACT PATTERN, named per the house rule: the
 * `if (seenNode !== node)` block is React's documented adjust-state-when-a-
 * prop-changes pattern. Setting state during render makes React restart the
 * render with the new state before anything reaches the screen, so a parent
 * that swaps `node` without a key still gets a fresh run rather than the
 * previous node's progress under the new lesson.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO. It does not invent content: a node with
 * nothing authored renders the honest empty screen, exactly as before.
 *
 * IT DOES BANK, AND THAT IS A CORRECTION. This header used to say "it does not
 * write progress", and reasoned that a celebration about numbers nobody banked
 * would be a lie with confetti on it. The reasoning was right and the
 * conclusion was backwards. The consequence, measured on 2026-09-05 by
 * finishing #/lesson/u1-kvt at 1 of 1 and diffing localStorage: the stored
 * progress was byte-identical afterwards. No lesson recorded, no diamonds, no
 * streak, the pathway header still reading 0 of 86, the node still open, the
 * trail never turning green. `clearNode` had ZERO callers anywhere in the app
 * while `startNode` was already spending charge to enter, so the Path tab, the
 * product's first destination, took payment and banked nothing.
 *
 * So the fix is not to keep refusing the celebration. It is to make the
 * banking real, which makes the celebration true. The run reports one
 * `node_cleared` when it reaches the reward phase, once, and the reward slot
 * shows the diamonds the store actually returned rather than a number this
 * component made up.
 *
 * WHY THE IMPORT IS DYNAMIC. app/progress touches `document` at module scope
 * and the web suite runs in node with no DOM, which is the same measured
 * reason LessonGems.tsx records for lazy-loading its balance. A static import
 * here would redden every test that mounts a runner.
 */

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { clearsBeat, rightFirstTry, type BeatResult, type MasteryLevel } from "./types";
import type { Card, Reco } from "../cards/types";
import type { CardOffer } from "../cards/Recommendation";
import { decks, PERSONAL_DECK_ID } from "../cards/store";
import { isDraftCard, lessonPool } from "./practice/pools";
import { CORRECT_CAUSE } from "./mcq/grade";
import { questionForBeat, unaidedLessonQuestion } from "../tabs/trainer/engine/question";
import { drawnAlone, noteSecondDrawing, type StepTallied } from "./lessonRounds";
import { MATCH_BOARDS } from "./match";
import { sortContentById } from "./sort";
// The authored ladders' card drawings sit in the same generated tables as the pool ladders' (u8's acyl sort).
import { sortFiguresFor } from "./sortFigures";
import { synthesisGapsForNode } from "./synthesis";
import { DIAMONDS_FLAWLESS, flawlessBonusOpen, type Receipt } from "@blueberry/economy";
import { Berry } from "../mascot/Berry";
import { bloomLookForNode } from "./BloomVerdictBerry";
import { BloomLessonComplete } from "../mascot/progression/BloomLessonComplete";
import { wrapReport } from "../mascot/transitions/lessonBeats";
import { costumeForNode, costumeForSurface } from "../mascot/berryCostume";
import type { BerryState } from "../mascot/berryState";
import { isFirstResonance, markResonanceSeen, readResonanceSeen, stateForNode } from "../mascot/berryTopicState";
import { checkpointUnitFor, isSectionFinal, pathwayNode, PATHWAY_UNITS, unitNumber } from "../demo/pathwayMap";
import { CelebrationPage } from "../lesson/CelebrationPage";
import type { Celebration } from "../lesson/celebrations";
import { daysSince, liveCelebration } from "../lesson/celebrationLive";
import { HUMAN_GATE_MARK } from "../pathway-sheet/nodeSheetModel";
import { showDraftMarks } from "../app/flags";
import { ChipPress } from "./ChipPress";
import { Press } from "../app/ui/Press";
import { ExitMark } from "./chromeIcons";
import { RecipeStrip } from "./RecipeStrip";
import { LessonBar } from "./LessonBar";
import { LessonPreview } from "./LessonPreview";
import { PartChoice } from "./parts/PartChoice";
import { fadeFirst } from "../content/u1/workedFade";
import { U1_POOLS } from "../content/u1";
import { isSayWhyId, withSayWhy } from "./sayWhy";
import { LessonRecap } from "./LessonRecap";
import { PoolItemsStep } from "./PoolItemsStep";
import { hasReactionLesson } from "../reactionLessons/ids";
// Straight from story.ts, as demo/pathwayMap.ts does, so the U0 pools never join this chunk.
import { sceneChapterFor } from "../content/u0/story";
import { ticketFor, takeTicket } from "../charge/lessonTicket";
import { spendFinalEntry } from "../charge/challengeEntry";
import { warmUpParts } from "./warmUp";
import { introFor, markPrimed, opensOnPreview, primedThisSession, primingFor } from "./priming";
import {
  challengeable,
  challengeOutcome,
  currentStep,
  lessonHasDraft,
  lessonMeetBeats,
  lessonPoolItems,
  lessonStereoItems,
  stepHasDraft,
  stepRecogniseBeats,
  missedMcqIdsFrom,
  hintsAllowed,
  runFlawless,
  missedPoolIdsOf,
  planLesson,
  recipeProgress,
  lessonQuestionTotal,
  recipeSegments,
  recycleBeatsFor,
  recyclePoolEntriesFor,
  BADGE_LABEL,
  reportRecycle,
  reportStep,
  startRun,
  type LessonRun,
} from "./template";
import { browserStorage, clearSave, loadLesson, loadParts, resumePool, saveLesson, savedCount, type LessonResume, type McqSave, type PoolSave } from "../resume/lessonSave";
import { ResumePrompt } from "../resume/ResumePrompt";
import { skipAheadTestId, unitIdForNode, type LessonRating, type Pace } from "./pace";
import { hashParam, hrefForLesson, hrefForReview, hrefForTab } from "../app/routes";
import { guideParam } from "../guide/guideLink";
import { LessonGuide } from "./LessonGuide";
import { lessonReactionFor, passesFor } from "../reactionLessons/lessonPasses";
import { reactionOpen } from "../reactionLessons/reactionOpen";
import { navigate } from "../app/useHashRoute";
import { gradedBeat } from "./gradedRung";
import { partsFor, skipOffer, startingSkips, type PartSkips } from "./parts/plan";
import "./beat-chrome.css";

// The resolution API lives in template.ts now: one table and one ordering
// for the plan, the pathway and the tests. Re-exported to keep import paths.
export { LADDER_FOR_NODE, nodeHasBeat, resolveBeat, type ResolvedBeat } from "./template";
import type { ResolvedBeat } from "./template";
import type { PoolEntry } from "../content/u1/types";
import type { StereoPoolEntry } from "../sandbox/stereoWalkSpec";
import { plural } from "@/lib/helpers";
import { PieceWait } from "@/game/app/ui/Skeleton";

/** The match boards authored for one pathway node. None gives an empty list. */
function matchBoardsForNode(node: string) {
  return MATCH_BOARDS.filter((board) => board.node === node);
}

/* ------------------------------------------------------------------ */
/* The runner                                                          */
/* ------------------------------------------------------------------ */

// Each surface is lazy because the pathway loads long before any of them is
// needed, and CLAUDE.md's budget row counts the game route's initial payload.
// A Suspense fallback that is a blank rectangle is banned by the same file, so
// the fallback below says what it is waiting for.
const LessonHelp = lazy(() => import("./LessonHelp"));
const ChallengeEnd = lazy(() => import("./ChallengeEnd"));
const ChallengeDoor = lazy(() => import("./ChallengeDoor"));
const GoldNote = lazy(() => import("./ChallengeEnd").then((m) => ({ default: m.GoldNote })));
const LessonReaction = lazy(() => import("../reactionLessons/LessonReaction"));
const McqRunner = lazy(() => import("./mcq/McqRunner").then((m) => ({ default: m.McqRunner })));
// Lazy like the rest, and for the reason the header gives for app/progress:
// StreakScreen reads the progress store, which this file only ever imports
// dynamically.
const StreakScreen = lazy(() => import("../lesson/StreakScreen").then((m) => ({ default: m.StreakScreen })));
// The four-part lesson (parts/PartsLesson.tsx), for a node with a generated parts row.
const PartsLesson = lazy(() => import("./parts/PartsLesson"));
const MatchBoard = lazy(() => import("./match/MatchBoard").then((m) => ({ default: m.MatchBoard })));
const SortBeatView = lazy(() => import("./sort/SortBeatView").then((m) => ({ default: m.SortBeatView })));
// A Unit 0 chapter's story scene, played after the scene node's guess-first question.
const StoryScene = lazy(() => import("./StoryScene").then((m) => ({ default: m.StoryScene })));
const SynthesisGapBeat = lazy(() =>
  import("./synthesis/SynthesisGapBeat").then((m) => ({ default: m.SynthesisGapBeat })),
);
// The trainer engine, the same screen the Train tab mounts. Fixed and
// full-viewport by construction, so inside a lesson it covers the header and
// the strip exactly as it covers the tab bar: one screen, wherever it opens.
const TrainerScreen = lazy(() => import("../tabs/trainer/engine/TrainerScreen").then((m) => ({ default: m.TrainerScreen })));
// The reaction walk (reactionLessons/): the step-by-step lesson that comes before a reaction's trainer.
const ReactionLessonView = lazy(() => import("../reactionLessons/ReactionLessonView").then((m) => ({ default: m.ReactionLessonView })));
// The mistake-to-card toast. Lazy for the same budget reason as the surfaces
// above, and it only mounts once a run has actually produced an offer, so a
// clean run never loads it at all. A null fallback is right here: the toast
// is an overlay, and its honest loading state is absence.
const Recommendation = lazy(() => import("../cards/Recommendation"));
const MistakesOffer = lazy(() => import("../mistakes/MistakesOffer"));
// The in-a-row run, for a node whose plan is a practice step (template.ts).
const PracticeRunner = lazy(() => import("./practice/PracticeRunner").then((m) => ({ default: m.PracticeRunner })));

export interface BeatRunnerProps {
  /** The pathway node the student tapped, for example "u3-directing". */
  readonly node: string;
  readonly level?: MasteryLevel;
  readonly onExit: () => void;
  /** Honours prefers-reduced-motion. The synthesis beat asks for it by name. */
  readonly reducedMotion?: boolean;
  /**
   * Play the node as its CHALLENGE run: no recycle pass, a miss ends the run,
   * and a pass banks `challenge_passed` instead of a clear. See RunMode in
   * template.ts for why that is what "harder" means here.
   */
  readonly challenge?: boolean;
  /**
   * The unit's pace (beats/pace.ts), read by the parent from the journal when
   * the lesson opens. Changes which questions the plan plays; 0 is the
   * authored lesson.
   */
  readonly pace?: Pace;
  /** The student has cleared this node before, so a lesson with parts may open on Practice alone. */
  readonly clearedBefore?: boolean;
}

/**
 * Plays the node's lesson plan, step by step.
 *
 * Renders nothing but an honest message when the node has no beat. That case
 * should be unreachable from the pathway, which only links nodes that pass
 * nodeHasBeat, but a deep link can still arrive by hand.
 */
export function BeatRunner(props: BeatRunnerProps) {
  // "Try again" on a lost Challenge: a new key throws the old run away and mounts a fresh one.
  const [again, setAgain] = useState(0);
  // The page was reloaded while the finished lesson's reaction was up: go back to it, then to the path.
  const [reopened] = useState(() => (props.challenge === true ? null : reactionOpen(props.node)));
  const reaction = reopened === null ? null : reactionToDraw(props.node);
  if (reopened !== null && reaction !== null) {
    return (
      <Suspense fallback={<PieceWait>Getting the reaction ready.</PieceWait>}>
        {/* The drawing opens over the page, outside it, and the boot screen waits for words on the page itself. */}
        <p className="p-4 text-bb-muted-foreground" aria-hidden>
          Back to your reaction.
        </p>
        <LessonReaction node={props.node} mechId={reaction} openDrawing={reopened.drawing} reducedMotion={props.reducedMotion ?? false} onDone={() => navigate(hrefForTab("pathway"))} />
      </Suspense>
    );
  }
  // A LESSON WITH PARTS (documentation/designs/lesson-parts.md): a node with a
  // generated parts row plays Starter, Learn, Practice and Wrap, in its row's
  // order, and none of the seven-slot machinery below mounts for it. A
  // Challenge keeps its own run. A node without a row plays as it always has.
  // On the dev server only, "?parts=0" plays the lesson as it was, to measure before against after.
  const asBefore = import.meta.env.DEV && hashParam("parts") === "0";
  const parts = props.challenge === true || asBefore ? null : partsFor(props.node);
  if (parts !== null) {
    return (
      <PartsIntro key={props.node} node={props.node} pace={props.pace ?? 0} clearedBefore={props.clearedBefore ?? false} reducedMotion={props.reducedMotion ?? false} onExit={props.onExit}>
        {(skips, warm) => (
          <Suspense fallback={<PieceWait>Loading the lesson.</PieceWait>}>
            <PartsLesson key={props.node} node={props.node} parts={parts} skips={skips} warm={warm} review={props.clearedBefore ?? false} pace={props.pace ?? 0} reducedMotion={props.reducedMotion ?? false} onExit={props.onExit} />
          </Suspense>
        )}
      </PartsIntro>
    );
  }
  const run = (onOver?: () => void) => <SlotRunner key={again} {...props} onAgain={() => setAgain((n) => n + 1)} {...(onOver !== undefined ? { onOver } : {})} />;
  // A Challenge's address does not start one: the lesson must be finished and the run paid for (ChallengeDoor.tsx).
  if (props.challenge === true && challengeable(props.node)) {
    return (
      <Suspense fallback={<PieceWait>Getting the Challenge ready.</PieceWait>}>
        <ChallengeDoor key={again} node={props.node} reducedMotion={props.reducedMotion ?? false} onExit={props.onExit}>
          {run}
        </ChallengeDoor>
      </Suspense>
    );
  }
  return run();
}

/**
 * The intro screen in front of a lesson with parts (owner, 4 Dec 2026: every
 * Orgo II lesson opens on "Today you'll learn"). The parts design cut the
 * guess and the map, so this is the intro alone, under the same rule as the
 * slot runner's preview: once per node per session, never on a Challenge
 * (a parts lesson is never a Challenge: that plays the slot runner).
 *
 * It is also where a student may leave parts out (owner, 25 Dec 2026): a
 * finished lesson opens on Practice alone, and two lessons in a row without a
 * miss earn the choice on a new one. A visit with that choice always shows the
 * intro, even twice in a session, because the choice is on it.
 *
 * Since 28 Dec 2026 the Starter is an optional warm-up on every visit: the
 * lesson begins on Learn unless the student asks to warm up first. A lesson
 * with a bookmark never shows this page; it opens where it stopped.
 */
/** Pays for this lesson. The path's tap left the ticket (charge/lessonTicket.ts); taking it is what makes it once. */
function payForStart(node: string): void {
  const ticket = takeTicket(node);
  if (ticket === null) return;
  void import("../app/progress").then(({ progress }) => progress.startNode(ticket.node, ticket.kind, ticket.entry));
}

/** Pays once the lesson has started: past the Concept page, which carries the price. A checkpoint has none and pays at its first answer. */
function usePaidStart(node: string, started: boolean): void {
  useEffect(() => {
    if (started) payForStart(node);
  }, [node, started]);
}

/** A checkpoint's run ended, passed or missed: the entry paid for it is used up. */
function closeCheckpoint(node: string): void {
  void import("../app/progress").then(({ progress }) => spendFinalEntry(progress.storedJournal(), node, browserStorage()));
}

function PartsIntro({ node, pace, clearedBefore, reducedMotion, onExit, children }: { readonly node: string; readonly pace: Pace; readonly clearedBefore: boolean; readonly reducedMotion: boolean; readonly onExit: () => void; readonly children: (skips: PartSkips, warm: boolean) => ReactNode }) {
  // Read once, when the lesson opens: this lesson's own clear must not change the offer under it.
  const [mark] = useState(() => loadParts(browserStorage(), node));
  const resuming = mark !== null;
  const [offer] = useState(() => skipOffer({ clearedBefore, pace, resuming }));
  const [skips, setSkips] = useState<PartSkips>(() => ({ ...startingSkips(offer), starter: true }));
  // The warm-up plays before Learn, whatever the lesson's own order: after the rule it is no warm-up.
  const [warm, setWarm] = useState(mark?.warm === true);
  const [open, setOpen] = useState(() => !resuming && (offer !== null || opensOnPreview(node, { challenge: false, seenThisSession: clearedBefore && primedThisSession(node) })));
  const intro = introFor(node);
  usePaidStart(node, !open || intro === null);
  if (!open || intro === null) return <>{children(skips, warm)}</>;
  const begin = () => {
    markPrimed(node);
    setOpen(false);
  };
  return (
    <LessonPreview
      node={node}
      priming={null}
      intro={intro}
      strip={<BarAndGuide node={node} bar={<LessonBar fraction={0} label="Lesson progress" reducedMotion={reducedMotion} />} />}
      reducedMotion={reducedMotion}
      onExit={onExit}
      choose={offer === null ? null : <PartChoice offer={offer} skips={skips} onChange={setSkips} />}
      startLabel={skips.learn && skips.starter ? "Start practice" : "Continue"}
      price={ticketFor(node)?.price ?? 0}
      onStart={begin}
      {...(offer === null && warmUpParts(partsFor(node)) !== null
        ? {
            onWarmUp: () => {
              setWarm(true);
              begin();
            },
          }
        : {})}
    />
  );
}

/** The lesson bar with the guide icon at its end, the same place on every screen of a lesson. */
function BarAndGuide({ node, bar }: { readonly node: string; readonly bar: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{bar}</div>
      <LessonGuide node={node} />
    </div>
  );
}

/** The lesson's reaction if it has one that is still to be drawn clean, or null. */
function reactionToDraw(node: string): string | null {
  const id = lessonReactionFor(node);
  return id === null || passesFor(id).length === 0 ? null : id;
}

function SlotRunner({ node, level = 1, onExit, reducedMotion = false, challenge = false, pace: paceProp = 0, clearedBefore = false, onAgain, onOver }: BeatRunnerProps & { readonly onAgain: () => void; /** The Challenge met its first miss, or was won. */ readonly onOver?: () => void }) {
  // The pace is read ONCE, when the lesson opens: useState keeps its first
  // value and ignores later props. This lesson's own clear and rating change
  // the journal (and so the parent's pace) before it ends, and the plan must
  // not change under a run that is still playing it.
  const [pace] = useState(paceProp);
  // A lesson finished before is a review, and every question in a review is graded, the first-meeting ones and the
  // drawing included: a perfect review can turn the lesson gold. Read once too, or this visit's own clear would flip it.
  const [review] = useState(clearedBefore);
  const plan = useMemo(() => planLesson(node, { pace }), [node, pace]);
  const mode = challenge ? "challenge" : "practice";

  const [seenNode, setSeenNode] = useState(node);
  const [run, setRun] = useState<LessonRun | null>(() => (plan === null ? null : startRun(plan, mode)));
  // The current MCQ step's within-step CLEARED fraction, for the strip's
  // green fill. Cleared and not answered: a miss moves the student on without
  // moving the green, because a green segment over a screen that says "Not
  // yet" is the bar contradicting the panel under it. See session.ts.
  const [mcqFraction, setMcqFraction] = useState(0);
  // The last graded result of a single-problem step, read when it advances.
  // A ref, not state: recording it must not re-render mid-animation, and
  // nothing draws from it.
  const stepResult = useRef<BeatResult | null>(null);
  // A trainer step that draws first (template.ts `draws`): the step index whose
  // drawings are finished, and how they went, so the trainer's result adds to
  // them rather than replacing them. -1 while the drawings are still playing.
  const [drawsDoneAt, setDrawsDoneAt] = useState(-1);
  // A reaction's walk plays before its drawings and trainer; the step index it finished at (-1 until then).
  const [walkDoneAt, setWalkDoneAt] = useState(-1);
  const drawTally = useRef<{ cleared: number; total: number; missed: readonly string[] }>({ cleared: 0, total: 0, missed: [] });
  // The recycle pass replays missed drawings first, then missed quick
  // questions. Set once the drawings are done, with how they went.
  const [recycleDraws, setRecycleDraws] = useState<{ cleared: number; total: number } | null>(null);
  // A Unit 0 scene node's meet step (content/u0/story.ts sceneChapterFor): the
  // step key whose guess-first question is answered, so its story card plays
  // before the step advances. Null while the question is still up.
  const [sceneAt, setSceneAt] = useState<string | null>(null);
  /** How a review's opening questions went, held while the story card after them plays. */
  const meetReport = useRef<{ readonly cleared: number; readonly total: number; readonly missed: readonly string[]; readonly hinted: number }>({ cleared: 0, total: 0, missed: [], hinted: 0 });
  /** The scene was skipped: its clear still counts, but it is not called or paid as a perfect score. */
  const [sceneSkipped, setSceneSkipped] = useState(false);
  /**
   * The diamonds the store actually paid for this run, or null before it has
   * been asked. Not computed here: CLAUDE.md's rule is that every number in
   * the HUD and the reward moment is READ from deriveEconomy, never recomputed
   * by the surface that shows it, because two formulas drift and the student
   * sees a different figure in two places.
   */
  const [banked, setBanked] = useState<number | null>(null);
  /**
   * What the clear's receipt says beyond the diamonds: the XP for Bloom's
   * "+N XP" chip, and the receipt itself when today counted for the FIRST
   * time on this clear, which is when the streak screen follows the reward
   * (the same rule LessonPlayer uses). Read off the store, never added up here.
   */
  const [clearNote, setClearNote] = useState<{
    readonly xp: number;
    readonly streak: Receipt | null;
    /** The one celebration page this clear earned (lesson/celebrationLive.ts). */
    readonly celebration: Celebration | null;
    /** Coins a perfect clear of this lesson would still add, 0 once earned. */
    readonly coinsOpen: number;
  } | null>(null);
  /** The celebration page is up, after the reward (and the streak screen) and before the ending. */
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  /** A passed unit checkpoint's celebration, built when the exam ends. */
  const [unitCelebration, setUnitCelebration] = useState<Celebration | null>(null);
  const startedAt = useRef<number>(performance.now());
  const [openedAt] = useState(() => Date.now());
  /** The streak screen is up, between the reward and wherever the ending goes. */
  const [streakOpen, setStreakOpen] = useState(false);
  /** Which node this runner has already banked, so a re-render cannot double pay. */
  const bankedFor = useRef<string | null>(null);
  /**
   * The mistakes this visit to the lesson has already saved, so saving as
   * the student goes never counts one miss twice. Emptied when the runner
   * moves to another node; filled on CONTINUE with what the earlier visit saved.
   */
  const savedMisses = useRef(new Set<string>());

  /**
   * The mistake-to-card offer this run is currently showing, or null. The
   * beat surfaces have emitted onOfferCard since they were built; this is
   * the parent that finally passes it. The store's own offer() is the gate:
   * it refuses a card the student already owns or already turned down, so a
   * toast is raised only when the reco actually entered pendingRecos. Saving
   * and dismissing go back through the same seam (saveCard retires the reco,
   * dismissReco counts it), and the toast hides itself, so nothing here has
   * to null the state: a stale offer cannot re-show, because the store
   * refuses it on the next emit.
   */
  const [offer, setOffer] = useState<CardOffer | null>(null);
  const handleOfferCard = useCallback((card: Card, reco: Reco) => {
    // A draft pool question never becomes a flashcard (mayOfferCard in practice/pools.ts); CHANGED 2026-10-17.
    if (isDraftCard(card.id)) return;
    decks.offer(reco);
    const pending = decks.getSnapshot().pendingRecos.some((r) => r.cardId === reco.cardId);
    if (pending) setOffer({ card, reco });
  }, []);

  /**
   * The priming preview (U1-P2): whether this visit still has to show it.
   * Decided once when the runner mounts or the node changes, never on a
   * re-render, so the preview cannot reappear mid-lesson. Not on a Challenge
   * and not on a reopen in the same session (beats/priming.ts says why).
   */
  const [needsPreview, setNeedsPreview] = useState(() =>
    opensOnPreview(node, { challenge, seenThisSession: clearedBefore && primedThisSession(node) }),
  );
  /**
   * The preview's loop, closed at the end (U1-P2 round 4). `primed` is set
   * when the student pressed START on this visit's preview, with the guess
   * they locked in (null if they skipped it). When the lesson's own ending
   * says Continue, a primed visit shows LessonRecap first; `recapOpen` is
   * that screen being up.
   */
  const [primed, setPrimed] = useState<{ readonly guess: string | null } | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);
  /** The lesson's own reaction, still to draw: it comes between the last question and the reward. */
  const [reaction, setReaction] = useState(() => reactionToDraw(node));

  /**
   * SAVE AS YOU GO (resume/lessonSave.ts). `resume` is a saved position found
   * when the lesson opened, shown as the "pick up where you left off?" screen
   * until the student answers it. `mcqSave` is the open multiple-choice
   * step's answers so far, a ref because it only feeds the next write.
   * `restoredAt` hands those answers to the step that was open, once.
   */
  const [resume, setResume] = useState<LessonResume | null>(() =>
    plan === null ? null : loadLesson(browserStorage(), node, plan, mode),
  );
  const mcqSave = useRef<McqSave | null>(null);
  /** Questions answered in the steps already behind the student, for the saved count. */
  const answeredBefore = useRef(0);
  const [restoredAt, setRestoredAt] = useState<{ readonly step: string; readonly save: McqSave } | null>(null);
  /** The open pool-items step's progress (drawings, ladders, boards), a ref for the same reason. */
  const poolSave = useRef<PoolSave | null>(null);
  /** The saved pool step handed back on CONTINUE, read once by the step it names. */
  const [restoredPool, setRestoredPool] = useState<PoolSave | null>(null);
  // A practice or stage-quiz node saves inside PracticeRunner; this runner must never write or clear its key.
  const practicePlan = plan?.steps[0]?.beat.kind === "practice";
  // A practice run with a bookmark opens on its resume screen, never on the preview first. Read once per node.
  const practiceSavedAtOpen = useMemo(() => practicePlan && savedCount(browserStorage(), node) !== null, [practicePlan, node]);

  // See the header: adjust-state-during-render, so a swapped node never plays
  // the previous node's run.
  if (seenNode !== node) {
    setNeedsPreview(opensOnPreview(node, { challenge, seenThisSession: clearedBefore && primedThisSession(node) }));
    setReaction(reactionToDraw(node));
    setSceneSkipped(false);
    setPrimed(null);
    setRecapOpen(false);
    setSeenNode(node);
    setRun(plan === null ? null : startRun(plan, mode));
    setMcqFraction(0);
    stepResult.current = null;
    setDrawsDoneAt(-1);
    drawTally.current = { cleared: 0, total: 0, missed: [] };
    setRecycleDraws(null);
    setSceneAt(null);
    setBanked(null);
    setClearNote(null);
    setStreakOpen(false);
    setOffer(null);
    setResume(null);
    mcqSave.current = null;
    answeredBefore.current = 0;
    setRestoredAt(null);
    poolSave.current = null;
    setRestoredPool(null);
    savedMisses.current = new Set();
  }

  /**
   * Write the position: the run, the open step's answers, and every count the
   * student has earned so far. Read from this render's state and refs, so the
   * step callbacks below call it as they commit.
   */
  const writePosition = (r: LessonRun) => {
    if (practicePlan) return;
    const drawsDone =
      drawsDoneAt === r.index && r.phase === "content" ? { at: drawsDoneAt, ...drawTally.current } : null;
    const count =
      answeredBefore.current +
      (mcqSave.current?.results.length ?? 0) +
      (poolSave.current?.done.length ?? 0) +
      (drawsDone?.total ?? 0) +
      (r.phase === "recycle" ? (recycleDraws?.total ?? 0) : 0);
    saveLesson(browserStorage(), node, r, mcqSave.current, primed?.guess, count, {
      pool: poolSave.current,
      drawsDone,
      recycleDraws: r.phase === "recycle" ? recycleDraws : null,
      // The lesson bar's fill, so the path can draw the half-done node's ring.
      bar: recipeProgress(recipeSegments(r), mcqSave.current?.fraction ?? 0),
    });
    // SAVE THE MISSES SO FAR to Mistakes, at the same moment as the bookmark
    // (15 Dec). Before, they were saved only on the reward screen, so leaving
    // half way left Mistakes empty. The open step's answers count too, because
    // a quick-questions step tells the run about its misses only at its end.
    const openResults = mcqSave.current?.results ?? [];
    const openDraws = [...(poolSave.current?.missed ?? []), ...(drawsDone?.missed ?? [])];
    const recorded = savedMisses.current;
    void import("../mistakes/saveLessonMistakes").then(({ missedSoFar, recordNewMisses }) =>
      recordNewMisses(missedSoFar(r, node, openResults, openDraws), recorded),
    );
  };

  // Write the position whenever the run moves (a step done, the recycle pass
  // begun, the ending reached, which clears it). Not while the resume screen
  // is up, or the fresh run behind it would overwrite the bookmark it offers.
  useEffect(() => {
    if (run === null || resume !== null) return;
    writePosition(run);
    // writePosition reads the same state listed here; it is a plain function, so it is not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, resume, node, primed, drawsDoneAt, recycleDraws]);

  /**
   * Bank the clear, once, when the run reaches its reward phase.
   *
   * ABOVE the early return on purpose: a hook after a conditional return is
   * the one thing React's rules forbid outright, so this reads `run?.phase`
   * and does nothing until there is a run in the reward phase.
   *
   * The ref is keyed by NODE rather than being a boolean, so that swapping to
   * another node inside the same mounted runner can bank that one too, while
   * any number of re-renders of the same finished run cannot pay twice. The
   * store is idempotent about replays on its own terms (clearNode returns 0
   * diamonds the second time), but relying on that would still append a second
   * node_cleared event to an append-only journal, and the journal is the thing
   * every balance is derived from.
   *
   * The pathway's own vocabulary for a node is spine/branch/gate/boss, while
   * the economy's NodeKind is concept/reaction/branch/... Those are different
   * vocabularies and this is the seam between them: a beat is journalled as a
   * "concept" clear, which is the convention PathwayTab.tsx:866 already states
   * for a lesson node, and the pathway's spine-ness rides along as the `spine`
   * option the economy pays on.
   */
  useEffect(() => {
    if (run?.phase !== "reward") return;
    if (bankedFor.current === node) return;
    bankedFor.current = node;
    // EVALUATE AND SAVE THE LESSON'S MISTAKES, whatever the mode. The run
    // already keeps the first-try misses (missedMcqIds, missedPoolIds); this
    // is the one place they are written to the bank, once per lesson.
    // Most were saved already as the student went (writePosition); this saves
    // whatever was not, and never counts one twice.
    const recorded = savedMisses.current;
    void import("../mistakes/saveLessonMistakes").then(({ missedFromRun, recordNewMisses }) => recordNewMisses(missedFromRun(run, node), recorded));
    // A CHALLENGE NEVER BANKS A CLEAR. The node is already cleared, and a
    // second node_cleared would pay the replay row on top of the pass. A pass
    // journals `challenge_passed`, whose price the economy owns; a fail
    // journals nothing, because the entry charge was spent at the gate and
    // there is nothing else to record.
    if (run.mode === "challenge") {
      if (challengeOutcome(run) !== "passed") {
        setBanked(0);
        return;
      }
      let live = true;
      void import("../app/progress").then(({ progress }) => {
        const diamonds = progress.passChallenge(node);
        if (live) setBanked(diamonds);
      });
      return () => {
        live = false;
      };
    }
    // A hinted answer is not first-try right, so it never counts here (template.ts runFlawless).
    const flawless = runFlawless(run) && !sceneSkipped;
    const spine = pathwayNode(node)?.kind === "spine";
    let live = true;
    void Promise.all([import("../app/progress"), import("../chest/chestFlow"), import("../upsell/noteLessonClear"), import("../mistakes/saveLessonMistakes")]).then(([{ progress }, { earnChestForClear }, { noteLessonClear }, { missedFromRun }]) => {
      const before = progress.getSnapshot().economy;
      const countedBefore = before.streak.todayCounted;
      const stageBefore = before.xp.stage;
      const lastDay = before.streak.lastCountedDay;
      const daysAway = lastDay === null ? null : daysSince(lastDay, new Date().toLocaleDateString("en-CA"));
      // A lesson that ends on the trainer is a reaction to the economy, as it was when the trainer banked it.
      const link = pathwayNode(node)?.playable;
      const diamonds = progress.clearNode(node, link !== undefined && link.kind !== "beat" && spine ? "reaction" : "concept", {
        flawless,
        // A Unit 0 scene asks no graded question. The journal drops a clear of 0 steps on the next load, so it counts as 1.
        stepsInOneSitting: Math.max(1, run.totalBeats),
        spine,
        // First-try right, so the unit's pace can tell a rough lesson from a mixed one (beats/pace.ts).
        ...(run.totalBeats > 0 ? { cleared: Math.min(run.clearedBeats, run.totalBeats) } : {}),
      });
      // Read now: earning the chest below replaces lastReceipt, and the streak milestone is on this one.
      const afterClear = progress.getSnapshot();
      // A section final saves its section's chest, offered back on the path.
      earnChestForClear(progress, node);
      // The Pro sheet may ask, on the way back to the path (upsell/upsellRule.ts).
      noteLessonClear(afterClear);
      const receipt = afterClear.lastReceipt;
      if (live && receipt !== null) {
        const firstToday = !countedBefore && receipt.streak.counted;
        const xpNow = afterClear.economy.xp;
        // The same page the lesson player builds, off the same store numbers.
        const celebration = liveCelebration({
          receipt,
          correct: Math.min(run.clearedBeats, run.totalBeats),
          attempted: run.totalBeats,
          elapsedMs: performance.now() - startedAt.current,
          stageBefore,
          stageAfter: xpNow.stage,
          totalXp: xpNow.total,
          toNextStage: xpNow.toNextStage,
          firstToday,
          daysAway,
          missesQueued: missedFromRun(run, node).length > 0,
          // The count the Mistakes page will show for this lesson, not first-try misses plus hinted answers.
          missesSaved: missedFromRun(run, node).length,
        });
        setClearNote({
          xp: receipt.xp.reduce((sum, line) => sum + line.amount, 0),
          streak: firstToday ? receipt : null,
          celebration,
          coinsOpen: flawlessBonusOpen(afterClear.journal, node) ? DIAMONDS_FLAWLESS : 0,
        });
      }
      if (live) setBanked(diamonds);
    });
    return () => {
      live = false;
    };
  }, [run, node]);

  // Past the resume screen and the Concept page: the lesson is on, so it is paid for. A run of questions with no
  // Concept page waits for its first answer instead (onFirstAnswer below).
  usePaidStart(node, !challenge && !practicePlan && plan !== null && resume === null && (!needsPreview || introFor(node) === null));

  // Won or lost, a Challenge that is over has used up its entry. A miss says so sooner, where it is judged.
  const over = run !== null && challengeOutcome(run) !== null;
  useEffect(() => {
    if (over) onOver?.();
    // `onOver` is a fresh function each render and does the same thing every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  // A Challenge link typed by hand for a node whose steps cannot report a
  // miss: say so, rather than playing a run that would pass on anything.
  if (challenge && !challengeable(node)) {
    return (
      <div className="beat-runner beat-runner--empty" role="status">
        <p>This lesson has no Challenge yet. Practice is open on the pathway.</p>
        <Press onClick={onExit}>
          Back to the pathway
        </Press>
      </div>
    );
  }

  // THE RESUME SCREEN comes first when this lesson has a saved position.
  if (resume !== null) {
    const answered = resume.answered;
    // The first pass's question count, so the screen can say "2 of 9". The recycle
    // pass can carry the count past it, so the done side never shows more than the whole.
    const total = lessonQuestionTotal(resume.run.plan);
    const resumeIntro = introFor(node);
    return (
      <ResumePrompt
        node={node}
        title={pathwayNode(node)?.title ?? ""}
        detail={
          total > 0
            ? `${Math.min(answered, total)} of ${plural(total, "question", "questions")} completed`
            : `${plural(answered, "question", "questions")} completed`
        }
        saved={`${answered} saved ${answered === 1 ? "question" : "questions"}`}
        {...(resumeIntro?.pic !== undefined ? { pic: resumeIntro.pic } : {})}
        steps={recipeSegments(resume.run)}
        bar={
          <RecipeStrip
            segments={recipeSegments(resume.run)}
            {...(resume.mcq !== null ? { currentFraction: resume.mcq.fraction ?? 0 } : {})}
            reducedMotion={reducedMotion}
          />
        }
        reducedMotion={reducedMotion}
        onExit={onExit}
        onRestart={() => {
          clearSave(browserStorage(), node);
          answeredBefore.current = 0;
          setResume(null);
        }}
        onContinue={() => {
          const open = resume.open;
          const drawsDone = open.drawsDone ?? null;
          const drawsHere = drawsDone !== null && drawsDone.at === resume.run.index && resume.run.phase === "content";
          const recycled = resume.run.phase === "recycle" ? (open.recycleDraws ?? null) : null;
          mcqSave.current = resume.mcq;
          poolSave.current = open.pool ?? null;
          setRestoredPool(open.pool ?? null);
          // The steps behind: the total less what is still open (answers, items, finished drawings).
          answeredBefore.current = Math.max(
            0,
            resume.answered -
              (resume.mcq?.results.length ?? 0) -
              (open.pool?.done.length ?? 0) -
              (drawsHere ? drawsDone.total : 0) -
              (recycled?.total ?? 0),
          );
          if (drawsHere) {
            drawTally.current = { cleared: drawsDone.cleared, total: drawsDone.total, missed: [...drawsDone.missed] };
            setDrawsDoneAt(drawsDone.at);
          }
          if (recycled !== null) setRecycleDraws(recycled);
          if (resume.mcq !== null) {
            setRestoredAt({ step: `${resume.run.phase}:${resume.run.index}`, save: resume.mcq });
            setMcqFraction(resume.mcq.fraction ?? 0);
          }
          if (resume.primedGuess !== undefined) {
            markPrimed(node);
            setPrimed({ guess: resume.primedGuess });
          }
          // The misses this saved run holds were saved to Mistakes on the earlier
          // visit; mark them so this visit does not count them again. Registered
          // before setRun, so it runs before the first save of this visit.
          const recorded = savedMisses.current;
          const savedRun = resume.run;
          const savedResults = resume.mcq?.results ?? [];
          const savedDraws = [...(open.pool?.missed ?? []), ...(drawsHere ? drawsDone.missed : [])];
          void import("../mistakes/saveLessonMistakes").then(({ markAlreadySaved, missedSoFar }) =>
            markAlreadySaved(missedSoFar(savedRun, node, savedResults, savedDraws), recorded),
          );
          setNeedsPreview(false);
          setRun(resume.run);
          setResume(null);
        }}
      />
    );
  }

  // THE PREVIEW comes before any question, for a seven-slot lesson and for a
  // practice run alike: the guess (Units 1 to 3, when the lesson has a priming
  // row), then the intro every Orgo II lesson has (owner, 4 Dec 2026). START
  // remembers it for the session and drops straight into the plan below.
  const priming = primingFor(node);
  const intro = introFor(node);
  if (needsPreview && !practiceSavedAtOpen && intro !== null && plan !== null) {
    return (
      <LessonPreview
        node={node}
        priming={priming}
        intro={intro}
        strip={<BarAndGuide node={node} bar={<RecipeStrip segments={recipeSegments(startRun(plan, mode))} reducedMotion={reducedMotion} />} />}
        reducedMotion={reducedMotion}
        onExit={onExit}
        price={ticketFor(node)?.price ?? 0}
        onStart={(guess) => {
          markPrimed(node);
          setPrimed({ guess });
          setNeedsPreview(false);
        }}
      />
    );
  }

  // THE RECAP, after the lesson's own ending, on a visit that warmed up with
  // the guess: it brings that guess back, so without one there is nothing to show. Its Continue (or SKIP, or X) goes where the ending was going.
  if (recapOpen && primed?.guess != null && priming !== null) {
    return <LessonRecap node={node} priming={priming} picked={primed.guess} reducedMotion={reducedMotion} onDone={onExit} />;
  }
  // The lesson's ending calls this instead of onExit: a primed visit gets the
  // recap first. The X mid-lesson still calls onExit, so leaving early never
  // lands on a recap of a lesson the student did not finish.
  const finish = primed?.guess != null && priming !== null ? () => setRecapOpen(true) : onExit;

  /** A passed unit checkpoint ends on the new-unit page; every other practice ends as it did. */
  const finishPractice = async () => {
    const unit = checkpointUnitFor(node);
    if (unit === null) return finish();
    const { progress } = await import("../app/progress");
    const snap = progress.getSnapshot();
    const passed = snap.journal.some((e) => e.kind === "node_cleared" && e.nodeId === node);
    if (!passed) return finish();
    const at = PATHWAY_UNITS.findIndex((u) => u.id === unit.id);
    const number = Number.parseInt(unitNumber(unit.title).replace(/\D/g, ""), 10) || at + 1;
    const next = PATHWAY_UNITS[at + 1];
    const nextNumber = next === undefined ? null : Number.parseInt(unitNumber(next.title).replace(/\D/g, ""), 10) || at + 2;
    const lessons = unit.nodes.filter((n) => n.kind !== "branch" && n.playable !== undefined).length;
    const receipt = snap.lastReceipt;
    if (receipt === null) return finish();
    setUnitCelebration(
      liveCelebration({
        receipt,
        correct: 0,
        attempted: 0,
        elapsedMs: 0,
        stageBefore: snap.economy.xp.stage,
        stageAfter: snap.economy.xp.stage,
        totalXp: snap.economy.xp.total,
        toNextStage: snap.economy.xp.toNextStage,
        unit: { number, lessons, total: lessons, nextNumber },
      }),
    );
  };

  // THE CELEBRATION PAGE, the last stop of a lesson: Bloom, one line, three
  // tiles, one button. It follows the reward, and the streak screen when that
  // plays. A first-of-the-day page carries the streak itself, so it takes the
  // streak screen's place rather than stacking a second streak moment.
  if (celebrateOpen && clearNote?.celebration != null) {
    return <CelebrationPage c={clearNote.celebration} reducedMotion={reducedMotion} onCta={finish} />;
  }
  if (unitCelebration !== null) {
    return <CelebrationPage c={unitCelebration} reducedMotion={reducedMotion} onCta={finish} />;
  }
  const afterReward = () => (clearNote?.celebration != null ? setCelebrateOpen(true) : finish());

  // THE STREAK SCREEN, on the clear that made today count for the first time:
  // after the reward and before wherever the ending goes. Its Continue goes on.
  if (streakOpen && clearNote?.streak != null && clearNote.celebration?.id !== "first") {
    return (
      <Suspense fallback={null}>
        <StreakScreen receipt={clearNote.streak} reducedMotion={reducedMotion} onContinue={afterReward} />
      </Suspense>
    );
  }

  // A practice or stage-quiz node is a run mode, not a seven-slot lesson: the
  // run owns its own header, its ending and its banking (clear at 3 in a row).
  if (plan?.steps[0]?.beat.kind === "practice") {
    return (
      <Suspense fallback={<PieceWait>Loading the practice set.</PieceWait>}>
        <PracticeRunner key={node} node={node} onExit={onExit} onFinish={() => void finishPractice()} reducedMotion={reducedMotion} challenge={challenge} onChallengeAgain={onAgain} onChallengeOver={onOver} price={challenge ? 0 : (ticketFor(node)?.price ?? 0)} onFirstAnswer={() => payForStart(node)} onRunOver={() => closeCheckpoint(node)} />
      </Suspense>
    );
  }

  if (plan === null || run === null) {
    return (
      <div className="beat-runner beat-runner--empty" role="status">
        <p>This lesson is not written yet.</p>
        <Press onClick={onExit}>
          Back to the pathway
        </Press>
      </div>
    );
  }

  // THE REACTION, drawn in the lesson: with help, then without (reactionLessons/LessonReaction.tsx). The clear is
  // already banked by the effect above, so skipping it costs nothing.
  if (run.phase === "reward" && run.mode === "practice" && reaction !== null) {
    return (
      <Suspense fallback={null}>
        <LessonReaction node={node} mechId={reaction} reducedMotion={reducedMotion} onDone={() => setReaction(null)} />
      </Suspense>
    );
  }

  const challengeEnd = challengeOutcome(run);
  const step = currentStep(run);
  // A trainer step that opens with drawings names the activity on screen, not the trainer still to come.
  const walkId = step?.beat.kind === "mechanism" && step.beat.play.kind === "reaction" && hasReactionLesson(step.beat.play.id) ? step.beat.play.id : null;
  const walkPending = walkId !== null && walkDoneAt !== run.index;
  const drawingFirst =
    !walkPending &&
    (step?.beat.kind === "mechanism" || step?.beat.kind === "resonance") &&
    step.beat.draws !== undefined &&
    drawsDoneAt !== run.index;
  const segments = recipeSegments(run).map((segment) =>
    drawingFirst && segment.state === "current" && segment.slot === "produce"
      ? { ...segment, badge: "draw" as const, label: BADGE_LABEL.draw }
      : segment,
  );

  // The open MCQ step's saved answers, if this is the step that was resumed.
  const stepKey = `${run.phase}:${run.index}`;
  const resumeResults = restoredAt?.step === stepKey ? { resumeResults: restoredAt.save.results } : {};
  /** A miss ends a Challenge the moment it is judged, so its entry is used up even if the page is reloaded now. */
  const noteMiss = (result: BeatResult) => {
    if (challenge && !clearsBeat(result)) onOver?.();
  };
  /** After every answered question: remember the step's answers and write the position. */
  const saveAnswer = (results: readonly BeatResult[], fraction: number) => {
    results.forEach(noteMiss);
    mcqSave.current = { results, fraction };
    writePosition(run);
  };
  /** A pool-items step's props for save as you go: where to pick up, and the write after each item. */
  const poolSaving = (part: "items" | "draws" | "recycle", ids: readonly string[]) => {
    const tag = `${stepKey}:${part}`;
    return {
      resume: restoredPool?.step === tag ? resumePool(ids, restoredPool) : null,
      onCommit: (done: readonly string[], cleared: number, missed: readonly string[]) => {
        poolSave.current = { step: tag, done, cleared, missed };
        writePosition(run);
      },
    };
  };

  const advanceStep = (
    cleared: number,
    total: number,
    missedMcqIds?: readonly string[],
    missedPoolIds?: readonly string[],
    hinted?: number,
  ) => {
    stepResult.current = null;
    answeredBefore.current += Math.max(total, mcqSave.current?.results.length ?? 0);
    mcqSave.current = null;
    poolSave.current = null;
    setMcqFraction(0);
    setRun((r) =>
      r === null
        ? r
        : reportStep(r, {
            cleared,
            total,
            ...(missedMcqIds !== undefined ? { missedMcqIds } : {}),
            ...(missedPoolIds !== undefined ? { missedPoolIds } : {}),
            ...(hinted !== undefined && hinted > 0 ? { hinted } : {}),
          }),
    );
  };

  /** The meet step is over. It counts for nothing on a first visit; in a review it counts like any other step. */
  const advanceMeet = () => {
    const { cleared, total, missed, hinted } = meetReport.current;
    advanceStep(cleared, total, missed, undefined, hinted);
  };

  /** One-problem steps (match, sort, synthesis) advance from their Continue. */
  const advanceSingle = () => {
    const result = stepResult.current;
    advanceStep(result === null || clearsBeat(result) ? 1 : 0, 1);
  };

  /** A trainer step with drawings in front: the drawings' tally plus the trainer's one result. */
  const advanceAfterDraws = () => {
    const result = stepResult.current;
    const { cleared, total, missed } = drawTally.current;
    drawTally.current = { cleared: 0, total: 0, missed: [] };
    advanceStep(cleared + (result === null || clearsBeat(result) ? 1 : 0), total + 1, undefined, missed);
  };

  // The strip element, one instance whichever slot is playing. For the MCQ
  // surfaces it rides down into the question screen's own top bar
  // (progressSlot), so each screen keeps exactly one bar and one exit, in
  // the one lesson header shape: X and the bar (A2 round 6).
  const recyclingDraws = run.phase === "recycle" && recycleDraws === null && missedPoolIdsOf(run).length > 0;
  // The guess comes first, then the chapter's story card, inside the same meet step (content audit 23 Oct, top-25 #5).
  const sceneChapter = step?.beat.kind === "meet" ? sceneChapterFor(step.beat.node) : null;
  const sceneShowing = sceneChapter !== null && sceneAt === stepKey;
  const inMcq = (step?.beat.kind === "meet" && !sceneShowing) || step?.beat.kind === "mcq" || (run.phase === "recycle" && !recyclingDraws);
  // The lesson's topic state and costume, for the verdict berry on the sort, match, synthesis and pool steps (McqRunner reads its own).
  const bloomLook = bloomLookForNode(node);
  // The trainer engine is a fixed full-viewport screen with its own exit, so
  // while it plays the lesson chrome underneath is covered but still in the
  // accessibility tree. inert takes the tool rail out of the tab order and
  // the header is not drawn at all: one exit on screen, one exit reachable.
  // A trainer step whose "Draw it" items have not finished yet plays them first, in the lesson chrome.
  const drawsPending = drawingFirst;
  const inEngine = (step?.beat.kind === "mechanism" || step?.beat.kind === "resonance") && !drawsPending && !walkPending;
  const strip = (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        {challengeEnd !== null ? (
          // A won Challenge fills the bar; a lost one stops where the questions stopped.
          <LessonBar fraction={challengeEnd === "passed" ? 1 : run.clearedBeats / Math.max(1, lessonQuestionTotal(run.plan))} label="Challenge progress" reducedMotion={reducedMotion} />
        ) : (
          <RecipeStrip
            segments={segments}
            {...(inMcq ? { currentFraction: mcqFraction } : {})}
            reducedMotion={reducedMotion}
          />
        )}
      </div>
      {challenge ? null : <LessonGuide node={node} />}
    </div>
  );

  // The pool items each kind of pool step plays, named once so the save can check them.
  const itemEntries: readonly (PoolEntry | StereoPoolEntry)[] =
    step?.beat.kind === "poolStereo"
      ? lessonStereoItems(step.beat.node)
      : step?.beat.kind === "poolSort" || step?.beat.kind === "poolMatch" || step?.beat.kind === "draw" || step?.beat.kind === "poolKeq"
        ? lessonPoolItems(step.beat.node, step.beat.kind === "poolSort" ? "sort" : step.beat.kind === "poolMatch" ? "match" : step.beat.kind === "poolKeq" ? "keqTyped" : "draw")
        : [];
  const drawEntries =
    drawsPending && (step?.beat.kind === "mechanism" || step?.beat.kind === "resonance") ? lessonPoolItems(step.beat.draws ?? "", "draw") : [];
  const recycleEntries = recyclingDraws ? recyclePoolEntriesFor(run.plan, missedPoolIdsOf(run)) : [];

  // THE MISTAKE-TO-CARD OFFER, HELD UNTIL THE LESSON ENDS (A2
  // round 4). It used to float up the moment a wrong answer was
  // graded, on top of the answer tray: it covered CONTINUE and
  // repeated the tray's explanation word for word. decks.offer
  // already queued it, so it is shown here instead, in the page
  // flow under the summary, and it waits until the student
  // chooses. onSave commits through the seam into the personal
  // deck; onDismiss is counted so the same card is not pushed twice.
  const offerSlot = (
    <>
      {offer !== null ? (
        <Suspense fallback={null}>
          <Recommendation
            offer={offer}
            placement="inline"
            autoDismissMs={0}
            reducedMotion={reducedMotion}
            onSave={(card) => decks.saveCard(card, PERSONAL_DECK_ID)}
            onDismiss={(card) => decks.dismissReco(card.id)}
          />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <MistakesOffer />
      </Suspense>
    </>
  );

  return (
    <div className="beat-runner">
      {/* THE HEADER DOES NOT CHANGE SHAPE BETWEEN SCREENS. It used to be
          dropped on the reward slot, which drew its own bare strip instead,
          so the exit vanished on the last screen of the lesson and the strip
          started at a different x than it had on every question before it. A
          student watching the top of the frame saw the chrome rearrange
          itself at the moment they finished. One row: the exit, the strip,
          the count, in the committed frames' own order.

          The MCQ surfaces render this row themselves, because their sheet
          scrolls internally and the row has to sit above that scroller
          rather than above the sheet; they are handed the same strip. */}
      {!inMcq && !inEngine ? (
        <LessonHeader onExit={onExit} strip={strip} />
      ) : null}

      {/* THE STAGE. One surface plays here at a time and it fills what is
          left of the screen: see beat-chrome.css for the measurement that
          made this a real element rather than a bare Suspense boundary
          (Suspense renders no DOM node of its own, so there was nothing for
          the surfaces to grow inside).

          THE GUTTER IS THE STAGE'S, NOT EACH SURFACE'S, and only where the
          surface does not already own one. Measured on a 390px phone: the
          sort ladder, the match board and the synthesis gap all render as a
          bare `<section>` with no padding and no max width, so their prompts
          started at x = 0 and ran to the viewport edge while the X and the
          recipe strip above them sat in a 16px gutter. The MCQ sheet and the
          reward slot each carry `mx-auto max-w-xl` and their own padding,
          because both scroll internally and their sticky action bars have to
          reach the full width; a second gutter around those would double the
          inset and inset the sticky bar. So the class is conditional rather
          than unconditional, and the condition is which surface is playing. */}
      <div className={`beat-runner__stage${inMcq ? "" : " beat-runner__stage--gutter"}`}>
      <Suspense fallback={<PieceWait>Loading the lesson.</PieceWait>}>
        {sceneShowing ? (
          <StoryScene
            chapter={sceneChapter}
            reducedMotion={reducedMotion}
            onDone={advanceMeet}
            onSkip={() => {
              setSceneSkipped(true);
              advanceMeet();
            }}
          />
        ) : null}
        {step?.beat.kind === "meet" && !sceneShowing ? (
          // THE MEET STEP: the first-meeting questions at level 0, where a
          // pick cannot fail and the how-to shows the answer forming. It
          // reports 0 of 0 so nothing here counts for or against the run;
          // the graded rung-1 questions come next (template.ts lessonMeetBeats).
          // In a review they are not a first meeting, so they are graded.
          <McqRunner
            node={step.beat.node}
            level={review ? "declared" : 0}
            beats={review ? lessonMeetBeats(step.beat.node).map(gradedBeat) : lessonMeetBeats(step.beat.node)}
            hints={review && hintsAllowed(node, run.mode)}
            onExit={onExit}
            reducedMotion={reducedMotion}
            progressSlot={
              lessonHasDraft(step.beat.node) && showDraftMarks() ? (
                <div className="flex min-w-0 flex-col gap-0.5">
                  {strip}
                  <p className="text-scale-xs text-bb-muted-foreground">{HUMAN_GATE_MARK}</p>
                </div>
              ) : (
                strip
              )
            }
            onProgress={(progress) => setMcqFraction(progress.fraction)}
            {...resumeResults}
            onCommit={(results, progress) => saveAnswer(results, progress.fraction)}
            onDone={(results) => {
              meetReport.current = review ? { cleared: results.filter(rightFirstTry).length, total: results.length, missed: missedMcqIdsFrom(results), hinted: results.filter((r) => clearsBeat(r) && r.hinted === true).length } : { cleared: 0, total: 0, missed: [], hinted: 0 };
              if (sceneChapter !== null) setSceneAt(stepKey);
              else advanceMeet();
            }}
          />
        ) : null}
        {step?.beat.kind === "mcq" ? (
          // Each question at its own rung, L1 before L2, chosen by the pace (template.ts).
          <McqRunner
            node={step.beat.node}
            level="declared"
            // The fade after a worked example (Unit 1 review suggestion 1): the first question carries its first step.
            beats={run?.mode === "challenge" ? stepRecogniseBeats(step.beat) : fadeFirst(step.beat.node, stepRecogniseBeats(step.beat))}
            onExit={onExit}
            reducedMotion={reducedMotion}
            progressSlot={
              stepHasDraft(step.beat) && showDraftMarks() ? (
                <div className="flex min-w-0 flex-col gap-0.5">
                  {strip}
                  <p className="text-scale-xs text-bb-muted-foreground">{HUMAN_GATE_MARK}</p>
                </div>
              ) : (
                strip
              )
            }
            onProgress={(progress) => setMcqFraction(progress.clearedFraction)}
            {...resumeResults}
            onCommit={(results, progress) => saveAnswer(results, progress.clearedFraction)}
            onOfferCard={handleOfferCard}
            hints={hintsAllowed(node, run.mode)}
            endOnMiss={run.mode === "challenge"}
            // First-try right counts as cleared; a right answer after a Hint is counted apart (template.ts).
            onDone={(results) =>
              advanceStep(
                results.filter(rightFirstTry).length,
                results.length,
                missedMcqIdsFrom(results),
                undefined,
                results.filter((r) => clearsBeat(r) && r.hinted === true).length,
              )
            }
          />
        ) : null}
        {step?.beat.kind === "match" ? (
          <MatchBoard
            beat={matchBoardsForNode(step.beat.node)[0]!}
            level={level}
            onComplete={(result) => {
              stepResult.current = result;
              noteMiss(result);
            }}
            onContinue={advanceSingle}
            bloomLook={bloomLook}
          />
        ) : null}
        {step?.beat.kind === "sort" ? (
          <SortBeatView
            content={sortContentById(step.beat.ladderId)!}
            figures={sortFiguresFor(step.beat.ladderId)}
            level={level}
            onResult={(result) => {
              stepResult.current = result;
              noteMiss(result);
            }}
            onContinue={advanceSingle}
            bloomLook={bloomLook}
          />
        ) : null}
        {step?.beat.kind === "synthesis" ? (
          <SynthesisGapBeat
            problem={synthesisGapsForNode(step.beat.node)[0]!}
            level={level}
            reducedMotion={reducedMotion}
            onResolved={(result) => {
              stepResult.current = result;
              noteMiss(result);
            }}
            onOfferCard={(gapOffer) => handleOfferCard(gapOffer.card, gapOffer.reco)}
            onContinue={advanceSingle}
            bloomLook={bloomLook}
          />
        ) : null}

        {step?.beat.kind === "poolSort" || step?.beat.kind === "poolMatch" || step?.beat.kind === "draw" || step?.beat.kind === "poolKeq" || step?.beat.kind === "poolStereo" ? (
          // The node's pool ladders, boards or drawings, one after another (PoolItemsStep.tsx).
          <PoolItemsStep
            key={`${step.beat.kind}:${run.index}`}
            entries={itemEntries}
            {...poolSaving("items", itemEntries.map((one) => one.id))}
            endOnMiss={run.mode === "challenge"}
            onMiss={() => challenge && onOver?.()}
            onDone={(cleared, total, missedDraws) => advanceStep(cleared, total, undefined, missedDraws)}
            bloomLook={bloomLook}
          />
        ) : null}

        {walkPending && walkId !== null ? (
          <ReactionLessonView key={`walk:${run.index}`} reactionId={walkId} reducedMotion={reducedMotion} onDone={() => setWalkDoneAt(run.index)} />
        ) : null}

        {drawsPending && step !== null && (step.beat.kind === "mechanism" || step.beat.kind === "resonance") ? (
          // Produce, part one: draw it. Then the same step hands over to the trainer below.
          <PoolItemsStep
            key={`draws:${run.index}`}
            entries={drawEntries}
            {...poolSaving("draws", drawEntries.map((one) => one.id))}
            onDone={(cleared, total, missed) => {
              poolSave.current = null;
              drawTally.current = { cleared, total, missed };
              setDrawsDoneAt(run.index);
            }}
          />
        ) : null}

        {inEngine && step !== null && (step.beat.kind === "mechanism" || step.beat.kind === "resonance") ? (
          <TrainerBeat
            beat={step.beat}
            node={node}
            level={level}
            rounds={step.beat.kind === "mechanism" && run.mode !== "challenge"}
            graded={review}
            reducedMotion={reducedMotion}
            onResult={(result) => {
              stepResult.current = result;
              noteMiss(result);
            }}
            onContinue={step.beat.draws !== undefined ? advanceAfterDraws : advanceSingle}
            onExit={onExit}
          />
        ) : null}

        {recyclingDraws ? (
          // The recycle slot, part one: drawings missed on the first try come
          // back, once, before the missed quick questions (U1-P3 round 2).
          <PoolItemsStep
            key="recycle:draws"
            entries={recycleEntries}
            {...poolSaving("recycle", recycleEntries.map((one) => one.id))}
            onDone={(cleared, total) => {
              poolSave.current = null;
              if (run.missedMcqIds.length === 0) {
                setRun((r) => (r === null ? r : reportRecycle(r, cleared, total)));
              } else {
                setRecycleDraws({ cleared, total });
              }
            }}
          />
        ) : null}

        {run.phase === "recycle" && (recycleDraws !== null || missedPoolIdsOf(run).length === 0) && run.missedMcqIds.length > 0 ? (
          // The recycle slot: the missed quick questions come back, once.
          // Same surface, same rules, only the ones that got away.
          <McqRunner
            node={node}
            level="declared"
            // Each missed question's reason first, at level 0 (beats/sayWhy.ts, Unit 1 review suggestion 3).
            beats={withSayWhy(recycleBeatsFor(run.plan, run.missedMcqIds).map(gradedBeat), lessonPool(node), Object.values(U1_POOLS).flat())}
            missedBefore={run.missedMcqIds}
            hints={hintsAllowed(node, run.mode)}
            onExit={onExit}
            reducedMotion={reducedMotion}
            progressSlot={strip}
            onProgress={(progress) => setMcqFraction(progress.clearedFraction)}
            {...resumeResults}
            onCommit={(results, progress) => saveAnswer(results, progress.clearedFraction)}
            onOfferCard={handleOfferCard}
            onDone={(results) => {
              setMcqFraction(0);
              answeredBefore.current += results.length;
              mcqSave.current = null;
              const before = recycleDraws ?? { cleared: 0, total: 0 };
              setRun((r) =>
                r === null
                  ? r
                  : reportRecycle(
                      r,
                      // A say-why step teaches; it is not one of the questions being recycled.
                      before.cleared + results.filter((res) => !isSayWhyId(res.beatId) && clearsBeat(res)).length,
                      before.total + results.filter((res) => !isSayWhyId(res.beatId)).length,
                    ),
              );
            }}
          />
        ) : null}

        {challengeEnd !== null ? (
          <ChallengeEnd node={node} passed={challengeEnd === "passed"} right={run.clearedBeats} banked={banked} reducedMotion={reducedMotion} onExit={onExit} onAgain={onAgain} offerSlot={offerSlot} />
        ) : null}
        {run.phase === "reward" && challengeEnd === null ? (
          <RewardSlot
            run={run}
            openedAt={openedAt}
            node={node}
            pace={pace}
            banked={banked}
            xp={clearNote?.xp ?? null}
            coinsOpen={sceneSkipped ? 0 : (clearNote?.coinsOpen ?? 0)}
            sceneSkipped={sceneSkipped}
            reducedMotion={reducedMotion}
            onExit={clearNote?.streak != null && clearNote.celebration?.id !== "first" ? () => setStreakOpen(true) : afterReward}
            offerSlot={offerSlot}
          />
        ) : null}
      </Suspense>
      </div>

    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The mechanism beat                                                   */
/* ------------------------------------------------------------------ */

/**
 * The engine's contract is one question and one exit; CONTINUE on the last
 * step's win fires onSolved and then onExit. A lesson needs those two exits
 * told apart: a solve advances the plan, the X leaves the lesson. So the
 * result is recorded on onSolved and onExit reads it: recorded means the
 * student pressed CONTINUE, nothing recorded means they left.
 *
 * ROUNDS (28 Dec 2026, designs/reaction-rounds-and-daily.md). A reaction is
 * drawn twice: with the next arrow's start ringed, then with no help. The
 * lesson hears one result, when the second drawing is finished, so its
 * totals are what they were. Misses never hold the lesson up. Once the
 * second drawing has been clean, a later visit plays only that one.
 */
export function TrainerBeat({
  beat,
  node,
  level,
  rounds,
  graded = false,
  reducedMotion,
  onResult,
  onContinue,
  onExit,
}: {
  readonly beat: Extract<ResolvedBeat, { kind: "mechanism" | "resonance" }>;
  /** The lesson's node, for the berry's chemical state. */
  readonly node: string;
  readonly level: MasteryLevel;
  /** Draw it twice, with help and then without. Off for a resonance find and for a Challenge, which has no help to fade. */
  readonly rounds: boolean;
  /** A review: a wrong arrow or a hint on the drawing means it was not right the first time. */
  readonly graded?: boolean;
  readonly reducedMotion: boolean;
  readonly onResult: (result: BeatResult) => void;
  readonly onContinue: () => void;
  readonly onExit: () => void;
}) {
  const question = useMemo(() => questionForBeat(beat), [beat]);
  const unaided = useMemo(() => (question === null ? null : unaidedLessonQuestion(question)), [question]);
  const startedAt = useRef(performance.now());
  const solved = useRef(false);
  // What the berry is made of here: a resonance beat is a resonance berry,
  // a mechanism takes its node's state (berryTopicState.ts).
  const berryState = beat.kind === "resonance" ? "resonance" : stateForNode(node);
  // The learner's first resonance berry plays the mind-blown face, once per
  // device. A lazy useState initializer reads storage once, on mount; the
  // effect then marks it seen so the next resonance beat is an ordinary one.
  const [mindBlown] = useState(() => isFirstResonance(berryState, readResonanceSeen(browserStorage())));
  useEffect(() => {
    if (mindBlown) markResonanceSeen(browserStorage());
  }, [mindBlown]);
  // Which drawing is on screen. Read once: a clean second drawing must not change the plan while it is still up.
  const [pass, setPass] = useState<"once" | "ring" | "between" | "alone">(() =>
    !rounds || question === null ? "once" : drawnAlone(question.id) ? "alone" : "ring",
  );
  const tallies = useRef<StepTallied[]>([]);
  if (question === null || unaided === null) {
    return <p role="status">This mechanism is not written yet.</p>;
  }
  if (pass === "between") {
    return <SecondDrawing berryState={berryState} reducedMotion={reducedMotion} onStart={() => setPass("alone")} onExit={onExit} />;
  }
  if (pass === "ring") {
    // The first drawing's own exit fires after onSolved; by then the screen has moved on, so only a real leave counts.
    let drawn = false;
    return (
      <TrainerScreen
        key="ring"
        question={question}
        assist="ring"
        reducedMotion={reducedMotion}
        berryState={berryState}
        onSolved={() => {
          drawn = true;
          setPass("between");
        }}
        onExit={() => (drawn ? undefined : onExit())}
      />
    );
  }
  return (
    <TrainerScreen
      key={pass}
      question={pass === "alone" ? unaided : question}
      {...(pass === "alone" ? { assist: "none" as const } : {})}
      onStepTally={(k: number, tally: StepTallied) => void (tallies.current[k] = tally)}
      reducedMotion={reducedMotion}
      berryState={berryState}
      mindBlown={mindBlown}
      onSolved={() => {
        if (pass === "alone") noteSecondDrawing(question.id, tallies.current);
        solved.current = true;
        const slipped = graded && tallies.current.some((tally) => tally.misses > 0 || tally.helped);
        onResult({
          kind: slipped ? "invalid" : "correct",
          beatId: question.id,
          level,
          cause: slipped ? "no_named_cause_logged" : CORRECT_CAUSE,
          elapsedMs: Math.round(performance.now() - startedAt.current),
          at: new Date().toISOString(),
        });
      }}
      onExit={() => (solved.current ? onContinue() : onExit())}
    />
  );
}

/** Between a lesson reaction's two drawings: one line saying what changes, in the trainer's own frame. */
function SecondDrawing({
  berryState,
  reducedMotion,
  onStart,
  onExit,
}: {
  readonly berryState: BerryState;
  readonly reducedMotion: boolean;
  readonly onStart: () => void;
  readonly onExit: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto" style={{ background: "var(--bb-background)" }} data-second-drawing>
      <div className="mx-auto flex min-h-full w-full max-w-xl flex-col gap-3 p-4 pb-5">
        <header className="flex items-center">
          <button type="button" className="lesson-exit" aria-label="Leave this lesson" title="Leave this lesson" onClick={onExit}>
            <ExitMark />
          </button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Berry state={berryState} mood="happy" costume={costumeForSurface("trainer")} reducedMotion={reducedMotion} sizePx={112} />
          <h2 ref={heading} tabIndex={-1} className="bb-title-face text-scale-2xl font-bold text-bb-foreground outline-none">
            Now without help.
          </h2>
          <p className="text-scale-lg font-medium text-bb-foreground">You pick the bond and the direction.</p>
        </div>
        <Press block size="lg" onClick={onStart}>
          Draw it on my own
        </Press>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The header                                                          */
/* ------------------------------------------------------------------ */

/**
 * The lesson's top row: the exit chip and the one lesson bar, nothing else
 * (A2 round 6; the gem count and the tools left the header). One component so
 * the row cannot drift between the screens that draw it, which is exactly what
 * it had done: the question frame put the X at x = 16 and the strip from
 * x = 72, and the lesson-complete frame had no X at all.
 */
function LessonHeader({
  onExit,
  strip,
}: {
  readonly onExit: () => void;
  readonly strip: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
      {/* onClick, not onPointerDown, so Enter and Space leave too. */}
      <button
        type="button"
        onClick={onExit}
        aria-label="Leave this lesson"
        title="Leave this lesson"
        className="lesson-exit"
      >
        <ExitMark />
      </button>
      <div className="min-w-0 flex-1">{strip}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The reward slot                                                     */
/* ------------------------------------------------------------------ */

/**
 * The template's closing slot: what this run held, said plainly, in the
 * coach's voice. See the file header for why this is not RewardMoment.
 */
function RewardSlot({
  run,
  node,
  pace,
  banked,
  xp,
  coinsOpen,
  sceneSkipped,
  reducedMotion,
  onExit,
  offerSlot,
  openedAt,
}: {
  readonly run: LessonRun;
  /** When this visit began, so only gold earned on it is announced. */
  readonly openedAt: number;
  readonly node: string;
  /** The pace this lesson was planned at. */
  readonly pace: Pace;
  /** Diamonds the store actually paid, or null while the clear is still landing. */
  readonly banked: number | null;
  /** XP the receipt paid, or null while the clear is landing. */
  readonly xp: number | null;
  /** Coins a perfect clear would still add, 0 once earned or while the clear is landing. */
  readonly coinsOpen: number;
  /** A skipped Unit 0 scene is cleared, never called perfect. */
  readonly sceneSkipped: boolean;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  /** The held mistake-to-card offer, laid under the summary card. */
  readonly offerSlot?: ReactNode;
}) {
  const played = run.totalBeats;
  const stillRough = run.recycled ? run.recycleTotal - run.recycleCleared : 0;
  const hinted = run.hintedBeats ?? 0;
  const report = wrapReport({
    perfect: runFlawless(run) && !sceneSkipped,
    tries: 0,
    wrong: Math.max(0, played - run.clearedBeats - hinted),
    hints: hinted,
    score: { right: run.clearedBeats, asked: played },
    coinsOpen,
  });
  const mapNode = pathwayNode(node);
  const lessonNode = mapNode === null ? null : { ...mapNode, final: isSectionFinal(mapNode) };
  return (
    // CENTRED, NOT BOTTOM-PINNED UNDER A HOLE. The previous build put the
    // strip at the top and pushed this card to the bottom with an `mt-auto`,
    // which on a phone left roughly 600px of bare cream between them: the
    // same dead zone the S3 judge carried against the question screen,
    // reappearing on the screen the lesson ENDS on. The card is centred in
    // what the header leaves, so the frame has a subject.
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
      <div className="flex flex-col items-center gap-3 text-center">
        {/* THE SAME CELEBRATION A LESSON WITH PARTS ENDS ON (BloomLessonComplete).
            The numbers are the ones the store paid, null until the clear has
            landed: a tile waits empty rather than showing a wrong 0. The score
            is first-try right over questions asked, so a question fixed on the
            second pass is not counted twice. */}
        <BloomLessonComplete reducedMotion={reducedMotion} xp={xp} diamonds={banked} title="Lesson cleared!" report={report} score={{ right: run.clearedBeats, asked: played }} costume={costumeForNode(lessonNode)}>
          {run.recycled ? (
            <p className="bloom-lc-note">
              {run.recycleCleared} of {run.recycleTotal} fixed on the second try.
              {stillRough > 0 ? ` ${stillRough === 1 ? "One question gets" : `${stillRough} questions get`} another look next time.` : ""}
            </p>
          ) : null}
        </BloomLessonComplete>
        {/* A lesson with no Challenge turns gold on a perfect review, and hears it here. */}
        <Suspense fallback={null}>
          <GoldNote node={node} since={openedAt} />
        </Suspense>
        {/* THE CHECK CHIP, NOT THE CLAIM CHIP. The committed button-types
            sheet reserves green for `review` and `claim` and gives `continue`
            the same periwinkle as `check`, and this control banks nothing:
            the file header above is explicit that this slot is a receipt for
            a run the progress store already committed. A green claim chip
            over the word Continue promises a payout the screen does not
            make. */}
        <PaceRow node={node} pace={pace} />
      </div>
      {offerSlot}
      </div>
      <EndingFooter onExit={onExit} />
    </div>
  );
}

const RATINGS: readonly { readonly rating: LessonRating; readonly label: string }[] = [
  { rating: "too_easy", label: "Too easy" },
  { rating: "about_right", label: "About right" },
  { rating: "too_hard", label: "Too hard" },
];

/**
 * THE PACE ROW (audit 23 Oct, section 4): an optional one-tap read of the
 * lesson, journalled as lesson_rated, which sets the unit's pace for the next
 * lesson (beats/pace.ts). Nothing is locked and no diamond moves. Under it,
 * what the pace offers: the guide and the flashcards when it was hard, the
 * section test as "Skip ahead" when it was easy. The tap, once made, decides
 * which; before that, the pace this lesson was played at does.
 */
export function PaceRow({ node, pace }: { readonly node: string; readonly pace: Pace }) {
  const [rated, setRated] = useState<LessonRating | null>(null);
  const rate = (rating: LessonRating) => {
    setRated(rating);
    // Dynamic for the reason the banking above gives: app/progress touches the DOM at module scope.
    void import("../app/progress").then(({ progress }) => progress.rateLesson(node, rating));
  };
  const leaning: Pace = rated === null ? pace : rated === "too_easy" ? 1 : rated === "too_hard" ? -1 : 0;
  const unitId = unitIdForNode(node);
  const testId = leaning === 1 ? skipAheadTestId(node) : null;
  // The guide stage that teaches this lesson, so "Read the guide for this
  // lesson" opens on it. Found once the row offers the guide; the guides for
  // Units 2 to 10 are fetched on demand (guide/index.ts), hence the import().
  // `live` drops a late answer if the row has gone by then.
  const [stage, setStage] = useState<string | null>(null);
  useEffect(() => {
    if (unitId === null || leaning !== -1) return;
    let live = true;
    void import("../guide")
      .then(({ loadUnitGuide }) => loadUnitGuide(unitId))
      .then((guide) => {
        const found = guide?.stages.find((one) => one.checkpoint === node || one.lessons.some((lesson) => lesson.node === node));
        if (live && found !== undefined) setStage(found.id);
      });
    return () => {
      live = false;
    };
  }, [unitId, node, leaning]);
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p className="text-scale-sm text-bb-muted-foreground">{rated === null ? "How was that?" : "Thanks. The next lesson will adjust."}</p>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="How was this lesson?">
        {RATINGS.map(({ rating, label }) => (
          <button
            key={rating}
            type="button"
            aria-pressed={rated === rating}
            onClick={() => rate(rating)}
            className={`rounded-xl border-2 px-3 py-1.5 text-scale-sm font-semibold ${
              rated === rating ? "border-bb-primary bg-bb-primary text-bb-primary-foreground" : "border-bb-border bg-bb-card text-bb-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {leaning === -1 ? (
        <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-scale-sm">
          {unitId !== null ? (
            <a
              className="font-semibold text-bb-primary-ink underline"
              href={`${hrefForTab("pathway")}?unit=${unitId}&guide=${guideParam({ unit: unitId, stage })}`}
            >
              {stage === null ? "Read the unit guide" : "Read the guide for this lesson"}
            </a>
          ) : null}
          <a className="font-semibold text-bb-primary-ink underline" href={hrefForReview()}>
            Review your flashcards
          </a>
        </p>
      ) : null}
      {leaning === -1 ? (
        <Suspense fallback={null}>
          <LessonHelp node={node} stage={stage} openNow />
        </Suspense>
      ) : null}
      {testId !== null ? (
        <a className="text-scale-sm font-semibold text-bb-primary-ink underline" href={hrefForLesson(testId)}>
          Skip ahead: take the section test
        </a>
      ) : null}
    </div>
  );
}

/**
 * CONTINUE on the lesson's last screen sits where CHECK and CONTINUE sat on
 * every screen before it: a footer docked at the bottom, full width (A2 round
 * 5). It used to sit inside the summary card, mid-screen, the one place in the
 * lesson the way forward moved.
 */
function EndingFooter({ onExit }: { readonly onExit: () => void }) {
  return (
    <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
      <ChipPress className="w-full" onClick={onExit}>
        Continue
      </ChipPress>
    </div>
  );
}
