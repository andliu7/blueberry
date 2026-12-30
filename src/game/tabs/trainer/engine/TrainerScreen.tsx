/**
 * The trainer engine's screen: one question, full screen, end to end. Built
 * as the pilot screen in the gauntlet and moved here whole; a question is
 * data (question.ts) and this file owns everything else.
 *
 * THE SHELL, top to bottom, per the locked design reference
 * (docs/reference/design-goals/blueberry_r9-lesson-mechanism_1788289491.png):
 * exit chip top left, thin progress strip, the prompt line, the white
 * workbench card filling the remaining height (mascot in its corner), the
 * hint pill, and UNDO / CHECK as two equal chips. REPLAY joins once a graded
 * step exists; REDRAW joins once anything is drawn; when the replay is open
 * a full-width slider under the canvas scrubs the student's own recorded
 * steps. On the win the working chips give way to REPLAY and CONTINUE only
 * (no redraw one press above continue) and a quiet in-canvas Goal-Achieved
 * pill while the chemistry stays on screen, the completion bar set by the
 * Alchemie solve captures (t028).
 *
 * ONE-LINE INTEGRATION, the way placement.ts documents its own: this screen
 * is self-contained and full-viewport, so re-homing it is a mount-point
 * change and nothing else.
 *
 *   <TrainerScreen question={findQuestion(ref)} onExit={() => navigate(...)} reducedMotion={rm} />
 *
 * Today it mounts at "#/gallery/pilot-trainer" (dev only, via App.tsx's
 * gallery branch); pointing "#/trainer" or a lesson node at it later means
 * resolving that surface's entry through question.ts and rendering this
 * component instead of that surface's canvas. Nothing here reads the route.
 *
 * MULTI-STEP. The screen holds the current step index. CONTINUE on a won
 * step that is not the last advances: a fresh interaction document and a
 * fresh screen model over the next step, the same shell and the same
 * mascot. On the last step it reports the solve and exits. A single-step
 * question never sees any of this.
 *
 * WHO DECIDES WHAT. The interaction machine (packages/interaction) owns
 * every gesture; gradeDrawing (grade.ts) owns the verdict; packages/feedback
 * owns the named-cause copy; screenModel.ts owns the five-piece state
 * machine (phases, records, replay, redraw, the exactly-once win); the
 * mistake journal and wrong sound fire on the same verdicts they do in
 * TrainerTab.tsx. This file only wires them and renders.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useStepProgress } from "../../../demo/useStepProgress";
import { useEndGestureOnBackground, useTheme } from "../../../app/hooks";
import {
  canUndo,
  createInteractionStore,
  createMechanismDraft,
  currentDraft,
  inFlightGuide,
  type HitTester,
  type InteractionEvent,
  type MechanismDraft,
} from "@blueberry/interaction";
import { layoutState } from "../../../render/layout/layout";
import { buildStepScene, type StepScene } from "../../../render/layout/stepScene";
import type { ElectronFlowArrow, MechanismStep } from "@blueberry/chem-core";
import { bondIdFor, createHitTester, type DrawTarget } from "../hitLayout";
import { arrowKey, gradeDrawing, type DrawVerdict } from "../grade";
import { matchDistractor, matchStepMistake } from "../distractors";
import { playWrongSound } from "../feedbackSound";
import { playCorrect } from "../../../sound/gameSound";
import { saveMistake } from "../mistakes";
import { ChipPress } from "../../../beats/ChipPress";
import { ExitMark } from "../../../beats/chromeIcons";
import { Berry } from "../../../mascot/Berry";
import { costumeForSurface } from "../../../mascot/berryCostume";
import { useBerryReactions } from "../../../mascot/useBerryReactions";
import { MIND_BLOWN } from "../../../mascot/berryTopicState";
import type { BerryLook, BerryMood } from "../../../mascot/berryMood";
import type { BerryBehaviour } from "../../../mascot/berryBehaviour";
import type { BerryState } from "../../../mascot/berryState";
import { TrainerCanvas, type CanvasMarks } from "./TrainerCanvas";
import { canvasWords } from "./canvasStops";
import { keepTabInside } from "./keepTabInside";
import { arrowPresentation, arrowStyleSetting } from "../../../settings/arrowStyle";
import { ForkChooser } from "./ForkChooser";
import { FeedbackSheet, RISE_MS } from "./FeedbackSheet";
import { stillWhenRight } from "../../../beats/stillWhenRight";
import { branchSheet, describeStrays, missSheet, winSheet, type SheetContent } from "./sheetCopy";
import { strayFact } from "./strayFact";
import { StepStrip } from "./StepStrip";
import { gradeBranch, stripNodes, type BranchVerdict } from "./forkModel";
import type { RecordedStep } from "./screenModel";
import { curvedArrowsFor, type TrainerQuestion } from "./question";
import { arrangeForStage, arrowPartners, type StageSize } from "./stageArrange";
import { annotateScene, sceneTargets } from "./screenLayout";
import { hintChipLabel, hintRung, MAX_HINT_LEVEL, type HintLevel } from "./hintLadder";
import {
  availableControls,
  checkGraded,
  createScreenState,
  progressFraction,
  redraw,
  setScrub,
  syncAfterUndo,
  toggleReplay,
} from "./screenModel";

/**
 * Expose the live interaction store for the wiring test and capture scripts,
 * the same query-flag family as TrainerCanvas's __pilotTargets.
 */
const EXPOSE_STORE = new URLSearchParams(window.location.search).get("store") === "1";

declare global {
  interface Window {
    __pilotStore?: ReturnType<typeof createInteractionStore>;
  }
}

export interface TrainerScreenProps {
  readonly question: TrainerQuestion;
  /** Where to start in a multi-step question. Clamped to the last step. */
  readonly stepIndex?: number;
  readonly onExit: () => void;
  /** Fires once, on CONTINUE from the last step's win, before onExit. */
  readonly onSolved?: () => void;
  readonly reducedMotion?: boolean;
  /** What the lesson's topic makes the berry (berryTopicState.ts). The char still wins. */
  readonly berryState?: BerryState;
  /** The learner's first resonance berry: open on the mind-blown face instead of the peek. */
  readonly mindBlown?: boolean;
  /*
   * The sandbox reaction trainer's options (design: sandbox-reaction-trainer.md,
   * section 5.2). Every one is optional and every existing caller passes none,
   * so nothing else changes.
   */
  /** Overrides the kind's arrow rule: the sandbox draws curved arrows (owner, 16 Dec 2026). */
  readonly curvedArrows?: boolean;
  /** Skeletal structures on the canvas, and nothing at rest that points at the answer. */
  readonly skeletal?: boolean;
  /** False keeps misses out of the mistake journal (the sandbox is practice). Default true. */
  readonly recordMistakes?: boolean;
  /** Called the moment a step is won, with its index, so the host can play that step in its player. */
  readonly onStepWon?: (stepIndex: number) => void;
  /** Called with the answer sheet's headline when one shows, and null when it goes, so the host can offer more on a miss. */
  readonly onVerdictLine?: (headline: string | null) => void;
  /** When present, a Watch chip sits beside Continue on a won step and calls this with the step's index. */
  readonly onWatch?: (stepIndex: number) => void;
  /**
   * When present, a Hint chip climbs the ladder (hintLadder.ts: a nudge, the atom ringed, the arrow drawn faint)
   * and its last press calls this with the step's index, so the host can play the step instead (the sandbox).
   */
  readonly onGiveUp?: (stepIndex: number) => void;
  /**
   * How much help this round of the reaction gives (designs/reaction-rounds-and-daily.md).
   *   "ring"  the atom or bond the next arrow starts on is ringed before the student asks; Hint climbs from there
   *   "hint"  no ring, and the Hint chip from the start
   *   "none"  no ring and no Hint chip, until two checks on one step have not passed: being stuck teaches nothing
   * In all three the chip, once there, stays for every arrow. Absent, the screen is as it was: a Hint chip only
   * when the host can give up the step, and only until the first arrow is down.
   */
  readonly assist?: "ring" | "hint" | "none";
  /**
   * Called when a step is won, with what it took: checks that came back wrong, and whether a ring, a hint or the
   * give-up was used on it. Drawing the step again keeps the count, so the last call for a step is the whole story.
   */
  readonly onStepTally?: (stepIndex: number, tally: { readonly misses: number; readonly helped: boolean }) => void;
  /**
   * The sandbox's filled stage (stageArrange.ts): the species are stacked when that draws them bigger, the view
   * box follows the atoms on screen, the step's wedges and hashes are drawn, and the reagent pill moves into the
   * card's top edge so the canvas, not the chrome, takes the height.
   */
  readonly fill?: boolean;
  /**
   * The sandbox's drawing manners: a drag that ends on something that cannot take the electrons lets go of its
   * source, so the next drag starts clean; Escape drops whatever is picked up; and the check button reads "Check my arrows".
   * Until 25 Dec 2026 this also graded the step the moment the last arrow landed. The owner clicked the bond and the
   * reaction ran before the arrow could be looked at, so now nothing is graded until the student presses it.
   */
  readonly instant?: boolean;
  /** Something small for the end of the header row (the sandbox puts the goal product there). */
  readonly headerEnd?: ReactNode;
  /**
   * Bumped by the host to press Continue for the student: the sandbox's player ends on a "Next step" button, so a won
   * step takes one tap past the player instead of two (24 Dec critic). Ignored unless the step is won.
   */
  readonly continueSignal?: number;
  /** Bumped by the host to wipe this step and let the student draw it again (the player's "Try again"). */
  readonly retrySignal?: number;
}

/** The one place on the drawing that Tab reaches (KeyboardStops). */
const CANVAS_STOP = '[data-stop][tabindex="0"]';

const ROW_KEY: CSSProperties = { flex: "1 1 0", minWidth: "max-content", paddingInline: 8, whiteSpace: "nowrap" };

/** One step's cost: wrong checks, checks that did not pass (wrong or unfinished), and whether any help was shown. */
interface StepTally {
  readonly misses: number;
  readonly unpassed: number;
  readonly helped: boolean;
}
const NO_TALLY: StepTally = { misses: 0, unpassed: 0, helped: false };
/** In a round with no help, the Hint chip comes back after this many checks on one step that did not pass. */
const HINT_BACK_AFTER = 2;

/** Room the reagent pill takes at the top of a filled bench, px. */
const FILL_PILL_ROOM = 52;

/**
 * Where Bloom looks once an arrow is down. The berry stands at the canvas's
 * bottom right, so the drawing is up and to the left of it. The arrows carry
 * atom ids, not screen points, so this is the canvas's direction rather than
 * the exact drop.
 */
const LOOK_AT_CANVAS: BerryLook = Object.freeze({ x: -0.9, y: -0.5 });

/** Bloom's opening move on the screen: the peek, or the mind-blown face on a first resonance. Pure, so a test reads it. */
export function trainerOpening(mindBlown: boolean): { readonly behaviour: BerryBehaviour; readonly mood: BerryMood; readonly chain: readonly BerryBehaviour[] } {
  return mindBlown
    ? { behaviour: MIND_BLOWN.behaviour, mood: MIND_BLOWN.mood, chain: ["leanIn"] }
    : { behaviour: "peek", mood: "focused", chain: ["leanIn"] };
}

/** Where Bloom looks: at the canvas once an arrow is down while drawing, else his own glance (undefined). */
export function trainerLook(interactive: boolean, arrowCount: number): BerryLook | undefined {
  return interactive && arrowCount > 0 ? LOOK_AT_CANVAS : undefined;
}

/** A release this far (canvas units; a bond is 72) from its press is a drag, not a tap. */
const DRAG_MIN_UNITS = 14;

const WIN_TWEEN_MS = 1400;
/** How long the green arrows hold at full before the bond change starts. */
const WIN_HOLD_MS = 2500;
/** Under reduced motion: how long the green arrows hold before the cut to the product. */
const REDUCED_HOLD_MS = 1000;

export function TrainerScreen({
  question,
  stepIndex: startIndex = 0,
  onExit,
  onSolved,
  reducedMotion = false,
  berryState,
  mindBlown = false,
  curvedArrows: curvedOverride,
  skeletal = false,
  recordMistakes = true,
  onStepWon,
  onVerdictLine,
  onWatch,
  onGiveUp,
  assist,
  onStepTally,
  fill = false,
  instant = false,
  headerEnd,
  continueSignal = 0,
  retrySignal = 0,
}: TrainerScreenProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lastIndex = question.steps.length - 1;
  const [stepIndex, setStepIndex] = useState(() => Math.min(Math.max(0, startIndex), lastIndex));
  const current = question.steps[stepIndex];
  if (current === undefined) throw new Error(`question ${question.id} has no step ${stepIndex}`);
  /* ---------------- the decision point ---------------- */

  // At a fork the canvas plays the CHOSEN route's own step; until a route is
  // chosen the intermediate is shown under the chooser and nothing can be
  // drawn. The step's own arrows are the favored route, so a step without a
  // fork, or a fork not yet chosen, reads exactly as before.
  const fork = current.fork;
  const [chosenRoute, setChosenRoute] = useState<string | null>(null);
  const route = fork !== undefined && chosenRoute !== null ? (fork.routes.find((candidate) => candidate.id === chosenRoute) ?? null) : null;
  const played = route !== null ? route : current;
  const { step } = played;
  const choosing = fork !== undefined && route === null;
  const dark = useTheme() === "dark";
  const [branchVerdict, setBranchVerdict] = useState<BranchVerdict | null>(null);

  /* ---------------- the slideshow ---------------- */

  // Each completed step's recorded pushes, kept so the strip can show how
  // the student got here; and which step, if any, they are looking back at.
  const [history, setHistory] = useState<readonly HistoryEntry[]>([]);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  // Where the look-back's own scrubber sits; null means the end, the settled outcome.
  const [historyScrub, setHistoryScrub] = useState<number | null>(null);
  const lookBack = (index: number | null) => {
    setHistoryScrub(null);
    setViewIndex(index);
  };
  // The student's drag style setting over the kind's own rule. Presentation
  // only: nothing below hands it to the grader. useSyncExternalStore
  // subscribes to the settings store, so a change on the Me tab reaches an
  // open screen without a reload.
  const arrowStyle = useSyncExternalStore(arrowStyleSetting.subscribe, arrowStyleSetting.getSnapshot, arrowStyleSetting.getSnapshot);
  const kindCurved = curvedOverride ?? curvedArrowsFor(question.kind);
  const presentation = arrowPresentation(arrowStyle, kindCurved);
  const curvedArrows = presentation.curvedRecord;

  // The filled stage's drawing area in px, measured at rest (never while a verdict holds the bench), so the
  // species are laid out for the box they are drawn in. Null until measured, and always null without `fill`.
  const [stageSize, setStageSize] = useState<StageSize | null>(null);
  const hintsFor = useCallback(
    (entry: { readonly step: MechanismStep; readonly fromHints: TrainerQuestion["steps"][number]["fromHints"]; readonly toHints: TrainerQuestion["steps"][number]["toHints"] }) =>
      fill && stageSize !== null
        ? arrangeForStage(entry.step.from, entry.step.to, entry.fromHints, entry.toHints, stageSize, arrowPartners(entry.step.from, entry.step.arrows))
        : { fromHints: entry.fromHints, toHints: entry.toHints },
    [fill, stageSize],
  );
  const scene = useMemo(() => {
    const hints = hintsFor(played);
    return buildStepScene(step, layoutState(step.from, hints.fromHints), layoutState(step.to, hints.toHints));
  }, [step, played, hintsFor]);
  const stepScenes = useMemo(
    () =>
      question.steps.map((entry) => {
        const hints = hintsFor(entry);
        return buildStepScene(entry.step, layoutState(entry.step.from, hints.fromHints), layoutState(entry.step.to, hints.toHints));
      }),
    [question, hintsFor],
  );
  const annotations = useMemo(() => annotateScene(scene, "from", skeletal), [scene, skeletal]);
  const toAnnotations = useMemo(() => annotateScene(scene, "to", skeletal), [scene, skeletal]);

  /* ---------------- the interaction machine ---------------- */

  // A fresh epoch is a fresh document over the SAME step: the machine has an
  // undo stack but no "clear" command by design, so draw-it-again builds a
  // new document rather than unwinding fifty entries.
  const [epoch, setEpoch] = useState(0);
  const targetsRef = useRef<readonly DrawTarget[]>([]);
  const armedRef = useRef(false);
  // Pushes the machine refused (a legality failure on release). The canvas
  // shakes one off where it was aimed on each increment.
  const [refusals, setRefusals] = useState(0);
  const store = useMemo(
    () =>
      createInteractionStore({
        initialDraft: createMechanismDraft(step.from),
        // With nothing picked up, an atom body is not a target: its only
        // meaning then was the machine's lone-pair reveal, which draws nothing
        // now that every pair is shown, but still lit UNDO with nothing drawn
        // (round four critic). Once a pair is armed, atoms are drop targets.
        environment: { hitTester: atomsOnlyWhenArmed(createHitTester(() => targetsRef.current), () => armedRef.current) },
        onEffect: (effect) => {
          if (effect.kind === "haptic" && typeof navigator.vibrate === "function") navigator.vibrate(12);
          if (effect.kind === "haptic" && effect.style === "refusal") setRefusals((n) => n + 1);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, epoch],
  );
  const machine = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const draft = currentDraft(machine);
  if (draft.shape !== "mechanism") throw new Error("the trainer screen only holds a mechanism draft");
  const mechanism: MechanismDraft = draft;
  const armedAtom =
    mechanism.armed === null
      ? null
      : mechanism.armed.target.kind === "lonePair" || mechanism.armed.target.kind === "bondEndHandle"
        ? mechanism.armed.target.atomId
        : null;
  const armedBond = mechanism.armed?.target.kind === "bondEndHandle" ? mechanism.armed.target.bondId : null;
  const pairedAtoms = useMemo(() => [...annotations].filter(([, entry]) => entry.lonePairs.length > 0).map(([id]) => id), [annotations]);
  const targets = useMemo(
    // Every atom's lone pairs are targets from the first frame, not only the
    // ones the machine has "revealed": the canvas draws them all (no
    // tap-to-open step), so the student can grab what they can see. The
    // machine's reveal toggle still runs on an atom tap; it just no longer
    // hides anything.
    () => {
      const all = sceneTargets(step, scene, annotations, pairedAtoms, armedAtom);
      // A bond already picked up is not somewhere its own pair can go, so its other half stops catching the drop.
      return armedBond === null ? all : all.filter((entry) => entry.target.kind !== "bondEndHandle" || entry.target.bondId !== armedBond || entry.target.atomId === armedAtom);
    },
    [step, scene, annotations, pairedAtoms, armedAtom, armedBond],
  );
  targetsRef.current = targets;
  armedRef.current = mechanism.armed !== null;
  const guide = inFlightGuide(machine);
  // A drag that ends on nothing (audit 23 Oct, section 5 #8): the machine
  // reports a release that only let go of what the press picked up as
  // "disarmed", and the hint pill says where to drop it until the next press.
  const [missedDrop, setMissedDrop] = useState(false);
  // Where the press landed and whether something was already picked up then, so a release can tell a drag from a tap.
  const pressRef = useRef<{ readonly x: number; readonly y: number; readonly armedBefore: boolean } | null>(null);
  const dispatch = useCallback(
    (event: InteractionEvent) => {
      if (event.kind === "pointerDown") {
        const before = currentDraft(store.getSnapshot());
        pressRef.current = { x: event.pointer.point.x, y: event.pointer.point.y, armedBefore: before.shape === "mechanism" && before.armed !== null };
      }
      const transition = store.dispatch(event);
      if (event.kind === "pointerDown") setMissedDrop(false);
      else if (event.kind === "pointerUp" && transition.report === "disarmed") setMissedDrop(true);
      else if (event.kind === "pointerUp" && instant) {
        // A drag dropped on something that cannot take the electrons (another pair, the wrong end of a bond). The
        // machine keeps the source picked up, for the tap-then-tap way of drawing. After a DRAG that left the
        // student's next press finishing an arrow from the old source (22 Dec critic), so a drag lets go here.
        const press = pressRef.current;
        const now = currentDraft(store.getSnapshot());
        const dragged = press !== null && Math.hypot(event.pointer.point.x - press.x, event.pointer.point.y - press.y) > DRAG_MIN_UNITS;
        if (dragged && press !== null && !press.armedBefore && now.shape === "mechanism" && now.armed !== null) {
          store.dispatch({ kind: "command", command: { kind: "clearSelection" } });
          setMissedDrop(true);
        }
      }
    },
    [store, instant],
  );
  const putMissAway = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!instant) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const now = currentDraft(store.getSnapshot());
      if (now.shape === "mechanism" && now.armed !== null) {
        e.preventDefault();
        store.dispatch({ kind: "command", command: { kind: "clearSelection" } });
        return;
      }
      // With nothing in hand, Escape is "Got it".
      putMissAway.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, instant]);
  useEffect(() => setMissedDrop(false), [step, epoch]);

  // The hint ladder. Keyed on the step, the redraw and the arrow count: a new arrow starts its own ladder.
  const [hint, setHint] = useState<{ readonly key: string; readonly level: HintLevel }>({ key: "", level: 0 });
  const hintKey = `${stepIndex}:${chosenRoute ?? ""}:${epoch}:${mechanism.arrows.length}`;
  // What each step has cost so far. Kept by step, so a redraw or "Try again" does not wipe it.
  const [tallies, setTallies] = useState<Readonly<Record<number, StepTally>>>({});
  const tally = tallies[stepIndex] ?? NO_TALLY;
  const addTally = (more: Partial<StepTally>) => setTallies((all) => ({ ...all, [stepIndex]: { ...(all[stepIndex] ?? NO_TALLY), ...more } }));
  const hintOffered = assist === "none" ? tally.unpassed >= HINT_BACK_AFTER : (assist ?? onGiveUp) !== undefined;
  // With the ring on, the ladder rests on its second rung: the start of the next arrow is ringed unasked.
  const restLevel: HintLevel = assist === "ring" ? 2 : 0;
  const climbed: HintLevel = hintOffered && hint.key === hintKey ? hint.level : 0;
  const hintLevel: HintLevel = climbed > restLevel ? climbed : restLevel;
  const rung = hintRung(hintLevel, step, mechanism.arrows, route !== null ? route.symmetry : current.symmetry);
  // With no give-up to go to, the ladder stops at the arrow.
  const hintSpent = hintLevel >= MAX_HINT_LEVEL && onGiveUp === undefined;
  const onHint = () => {
    if (hintSpent) return;
    addTally({ helped: true });
    if (hintLevel >= MAX_HINT_LEVEL) {
      onGiveUp?.(stepIndex);
      return;
    }
    setHint({ key: hintKey, level: (hintLevel + 1) as HintLevel });
  };

  useEffect(() => {
    if (EXPOSE_STORE) window.__pilotStore = store;
  }, [store]);

  useEndGestureOnBackground(store);

  /* ---------------- the screen's own machine ---------------- */

  const [model, setModel] = useState(createScreenState);
  const [verdict, setVerdict] = useState<DrawVerdict | null>(null);
  const [checks, setChecks] = useState(0);
  // Got it, and Escape: the miss goes away and the keyboard is back on the drawing, which is the thing to fix. Left
  // where it was, it sat on Check, and one more Enter checked the same wrong arrow again.
  const gotIt = () => {
    if (verdict === null) return;
    setVerdict(null);
    rootRef.current?.querySelector<SVGElement>(CANVAS_STOP)?.focus({ preventScroll: true });
  };
  putMissAway.current = gotIt;

  // The answer sheet slides up BEHIND the button rows, so it needs their
  // height to pad its own text clear of them. Measured after each render and
  // stored only when it changes, which settles in one extra pass.
  // The next step pushes in the way Duolingo's next challenge does (BAR.md,
  // phase 4): from 75 px to the right and transparent, 400 ms ease-out. The
  // first mount does not animate; only a change of step does.
  const stageRef = useRef<HTMLDivElement>(null);
  // Keyed on step AND epoch, so Choose another route (a fresh epoch over the
  // same step) pushes in the same way Continue does instead of hard-cutting.
  const shownStep = useRef(`${stepIndex}:${epoch}`);
  useLayoutEffect(() => {
    const shown = `${stepIndex}:${epoch}`;
    if (shownStep.current === shown) return;
    shownStep.current = shown;
    const stage = stageRef.current;
    if (stage === null || reducedMotion || typeof stage.animate !== "function") return;
    stage.animate([{ transform: "translateX(75px)", opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], { duration: 400, easing: "ease-out" });
  }, [stepIndex, epoch, reducedMotion]);

  const rowsRef = useRef<HTMLDivElement>(null);
  const benchRef = useRef<HTMLElement>(null);
  // The bench's height at rest, in px; a ref because reading it must not re-render.
  const benchHeight = useRef<number | null>(null);
  const holdRef = useRef(false);
  useLayoutEffect(() => {
    const bench = benchRef.current;
    if (!fill || bench === null) return;
    const read = () => {
      if (holdRef.current) return;
      const widthPx = Math.round(bench.clientWidth);
      const heightPx = Math.max(0, Math.round(bench.clientHeight) - FILL_PILL_ROOM);
      setStageSize((old) => (old !== null && old.widthPx === widthPx && old.heightPx === heightPx ? old : { widthPx, heightPx }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(bench);
    return () => ro.disconnect();
  }, [fill]);
  const [rowsHeight, setRowsHeight] = useState(0);
  useLayoutEffect(() => {
    const rows = rowsRef.current;
    if (rows !== null && rows.offsetHeight !== rowsHeight) setRowsHeight(rows.offsetHeight);
  });
  const won = model.phase === "won";

  // The record follows the drawing. A falling arrow count is an undo or a
  // rolled-back press and must unwind the recorded steps the scrubber reads;
  // any change at all makes the last verdict stale.
  const arrowCountRef = useRef(0);
  useEffect(() => {
    const n = mechanism.arrows.length;
    if (n === arrowCountRef.current) return;
    if (n < arrowCountRef.current) setModel((current) => syncAfterUndo(current, mechanism.arrows));
    setVerdict(null);
    setBranchVerdict(null);
    arrowCountRef.current = n;
  }, [mechanism.arrows]);

  /* ---------------- the mascot ---------------- */

  const reactions = useBerryReactions(reducedMotion, "leanIn");
  const { bump, react, look } = reactions;
  // The verdict's char wins; otherwise the berry is what the lesson's topic
  // makes it (BeatRunner passes it; the trainer tab passes nothing).
  const berry = {
    ...reactions.berry,
    state: reactions.berry.state === "charred" ? reactions.berry.state : (berryState ?? reactions.berry.state),
  };
  // On mount: Bloom peeks up from below its corner, then leans in at the
  // canvas (BLOOM-STATES-SPEC.md, A), with the focused face the screen has
  // always rested on (trainerMascotWiring.test.ts pins it). A first resonance
  // opens on the mind-blown face instead. An empty dependency list runs this
  // once per mount.
  useEffect(() => {
    const opening = trainerOpening(mindBlown);
    bump(opening.behaviour, opening.mood, opening.chain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- the win's bond change ---------------- */

  // The same frame driver the trainer's playback uses: 0 while drawing,
  // driven once to 1 on the win; under reduced motion it jumps to 1 after a hold (see onCheck).
  const win = useStepProgress(WIN_TWEEN_MS, false);
  // Everything a verdict does that is not the sheet itself waits for the
  // sheet to land: the mascot's body motion, the sound, the buzz, the win
  // tween. The rise owns those 200 ms, because a verdict commit heavy enough
  // to stall the main thread is a verdict the student watches arrive late
  // (round four motion critic: the miss took ~200 ms to change a pixel
  // against the bar's 45). Cleared if the screen unmounts inside the rise.
  // Bloom's FACE does not wait: `look` sets the mood in the grade's own
  // commit, because RISE_MS plus a render sits on the 200ms reaction budget
  // (BLOOM-STATES-SPEC.md section 7, Q8, decided 2026-10-25).
  const riseTimer = useRef<number | null>(null);
  const afterRise = useCallback(
    (work: () => void) => {
      if (reducedMotion) {
        work();
        return;
      }
      riseTimer.current = window.setTimeout(work, RISE_MS);
    },
    [reducedMotion],
  );
  // The green hold before the bond change; cleared on unmount and whenever
  // the stage resets, so a fast Continue cannot play the tween on the next step.
  const holdTimer = useRef<number | null>(null);
  const clearHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => () => {
    if (riseTimer.current !== null) window.clearTimeout(riseTimer.current);
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
  }, []);

  /* ---------------- the controls ---------------- */

  const onCheck = () => {
    setChecks((n) => n + 1);
    const result = gradeDrawing(step, mechanism.arrows, route !== null ? route.symmetry : current.symmetry);
    if (fork !== undefined && route !== null) {
      // The second grade. Right arrows on a route the conditions do not
      // favor is not a win and not an invalid drawing: it is a named cause,
      // advisory, from the same registry a wrong arrow draws on.
      const branch = gradeBranch(fork, route, result);
      if (branch !== null && branch.kind === "not_favoured") {
        addTally({ misses: tally.misses + 1, unpassed: tally.unpassed + 1 });
        setBranchVerdict(branch);
        setVerdict(null);
        // Not journaled as an arrow mistake: the arrows were right. The
        // mistake journal has no branch kind yet; when it does, this is
        // where the record goes.
        look("nearMiss");
        afterRise(() => {
          playWrongSound();
          react("nearMiss");
        });
        return;
      }
    }
    const outcome = checkGraded(model, mechanism.arrows, result);
    setModel(outcome.state);
    if (outcome.justWon) {
      setVerdict(null);
      onStepTally?.(stepIndex, { misses: tally.misses, helped: tally.helped || assist === "ring" });
      onStepWon?.(stepIndex);
      // The student's own arrows, green, are the win's first beat, held at
      // full for 2.5 s before the bond change plays (critics measured them
      // readable for 300 ms, then 1.4 s; 2.5 s is the round four floor).
      // Under reduced motion there is no tween: owner ruling of 30 Sep 2026, the green arrows hold about a second and
      // then the screen CUTS to the product, so both are seen and nothing
      // moves. (Scrubbing straight to the product painted zero green pixels,
      // g4-arrows-verdict.md claim 1; holding forever never showed the product.)
      if (reducedMotion) {
        playCorrect();
        react("correct");
        holdTimer.current = window.setTimeout(() => win.scrub(1), REDUCED_HOLD_MS);
      } else {
        look("correct");
        afterRise(() => {
          playCorrect();
          react("correct");
          holdTimer.current = window.setTimeout(() => win.play(), WIN_HOLD_MS);
        });
      }
      return;
    }
    setVerdict(result);
    // Sound so far with arrows still to draw is not a wrong answer, but it does count towards being stuck.
    addTally({ misses: tally.misses + (result.kind === "incomplete" ? 0 : 1), unpassed: tally.unpassed + 1 });
    // The mistake journal and the wrong sound, on the same verdicts and with
    // the same record TrainerTab.tsx writes: the journal keys on the step's
    // own id, and the last arrow is the one the grader found wanting.
    const last = mechanism.arrows[mechanism.arrows.length - 1];
    if (result.kind === "invalid") {
      if (last !== undefined && recordMistakes) {
        saveMistake({ reactionId: step.id, arrowKey: arrowKey(last), verdict: "invalid", causeId: result.cause, distractorMatched: matchDistractor(step, last) !== null, at: new Date().toISOString() });
      }
      look("wrong");
      afterRise(() => {
        playWrongSound();
        react("wrong");
        if (typeof navigator.vibrate === "function") navigator.vibrate([24, 60, 24]);
      });
    } else if (result.kind === "not_requested") {
      if (last !== undefined && recordMistakes) {
        saveMistake({ reactionId: step.id, arrowKey: arrowKey(last), verdict: "not_requested", causeId: null, distractorMatched: matchDistractor(step, last) !== null, at: new Date().toISOString() });
      }
      look("nearMiss");
      afterRise(() => {
        playWrongSound();
        react("nearMiss");
        if (typeof navigator.vibrate === "function") navigator.vibrate([24, 60, 24]);
      });
    } else {
      bump("leanIn");
    }
  };

  const onUndo = () => {
    // One push per press. The machine pops one entry at a time, and an
    // arming or a missed drag's let-go is an entry too, so a press after a
    // miss used to "undo" something the student could not see (audit 23 Oct,
    // section 5 #8). So a press pops until an arrow comes off, or, with no
    // arrow drawn, until nothing is picked up. The arrow-count effect above
    // unwinds the recorded steps to match.
    const shown = currentDraft(store.getSnapshot());
    const arrowsBefore = shown.shape === "mechanism" ? shown.arrows.length : 0;
    setMissedDrop(false);
    for (let guard = 0; guard < 64 && canUndo(store.getSnapshot()); guard += 1) {
      store.dispatch({ kind: "command", command: { kind: "undo" } });
      const now = currentDraft(store.getSnapshot());
      if (now.shape !== "mechanism") break;
      if (arrowsBefore > 0 ? now.arrows.length < arrowsBefore : now.armed === null) break;
    }
    // Taking an arrow back steps the machine to the moment before it landed, when its source was still picked up.
    // Left like that, the student's next drag finished an arrow from the OLD source (22 Dec critic: dragging the
    // C-Br bond to Br gave "Br lone pair to the C-Br bond"). With answer-by-motion on, Undo ends with nothing held.
    if (instant) {
      const after = currentDraft(store.getSnapshot());
      if (after.shape === "mechanism" && after.armed !== null) store.dispatch({ kind: "command", command: { kind: "clearSelection" } });
    }
  };

  // A clean screen over whichever step comes next: redraw pairs it with a
  // fresh document over the SAME step, advancing with the next step's own.
  const resetStage = () => {
    clearHold();
    setModel(redraw(model));
    setVerdict(null);
    win.scrub(0);
    bump("leanIn");
  };

  const onRedraw = () => {
    resetStage();
    setChosenRoute(null);
    setBranchVerdict(null);
    setEpoch((n) => n + 1);
  };

  // Back to the fork: a fresh document over the intermediate, no route chosen.
  const onChooseAgain = () => {
    setBranchVerdict(null);
    setChosenRoute(null);
    resetStage();
    setEpoch((n) => n + 1);
  };

  const onContinue = () => {
    if (stepIndex < lastIndex) {
      setHistory((entries) => {
        const next = entries.slice();
        next[stepIndex] = { recorded: model.recorded, revealed: mechanism.revealedLonePairs };
        return next;
      });
      setChosenRoute(null);
      setBranchVerdict(null);
      setViewIndex(null);
      resetStage();
      setStepIndex(stepIndex + 1);
      return;
    }
    onSolved?.();
    onExit();
  };

  // The host's Continue (continueSignal): acts once per bump, and only on a won step.
  const lastSignal = useRef(continueSignal);
  useEffect(() => {
    if (continueSignal === lastSignal.current) return;
    lastSignal.current = continueSignal;
    if (won) onContinue();
    // onContinue reads this render's state; the effect runs only when the host bumps the signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continueSignal]);

  const lastRetry = useRef(retrySignal);
  useEffect(() => {
    if (retrySignal === lastRetry.current) return;
    lastRetry.current = retrySignal;
    onRedraw();
    // Same reason as above: only the host's bump should run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retrySignal]);

  const viewing = viewIndex !== null && viewIndex < stepIndex ? viewIndex : null;
  const viewed = viewing !== null ? question.steps[viewing] : undefined;
  const nodes = stripNodes(question);
  const interactive = !won && !model.replayOpen && !choosing && viewing === null && branchVerdict === null;
  // The chooser is on screen. In dark theme the workbench darkens under the
  // molecule while it is; ForkChooser's comment says why the themes differ.
  const chooserOpen = choosing && viewing === null && !won;
  const controls = availableControls(model, mechanism.arrows.length > 0);
  // In a round the hint stays beside Undo and Redraw, so the three share a phone's row by the length of their words.
  const rowKey = assist === undefined ? undefined : ROW_KEY;

  // What the answer sheet says, if anything. sheetCopy.ts decides the words;
  // this only picks the outcome. A distractor is looked up on the arrow the
  // grader flagged, or on the last arrow when every arrow was legal.
  const flagged = verdict?.kind === "invalid" ? mechanism.arrows.find((arrow) => arrow.id === verdict.finding.arrowId) : mechanism.arrows[mechanism.arrows.length - 1];
  const winExplanation = stepIndex === lastIndex ? (route !== null ? `${route.why} ${question.successLine}` : question.successLine) : (route?.why ?? null);
  const sheet: SheetContent | null =
    viewing !== null || model.replayOpen
      ? null
      : won
        ? winSheet(stepIndex === lastIndex ? question.wonPill : (current.wonLine ?? question.wonPill), winExplanation, route?.label ?? null)
        : branchVerdict !== null && branchVerdict.kind === "not_favoured"
          ? branchSheet(branchVerdict)
          : verdict !== null && verdict.kind !== "correct"
            ? missSheet(
                verdict,
                verdict.kind === "incomplete" || flagged === undefined ? null : (matchDistractor(step, flagged) ??
                    // A known wrong move answers wherever it is among the drawn arrows, not only when drawn last.
                    mechanism.arrows.map((a) => matchStepMistake(current.mistakes, a)).find((d) => d !== null) ??
                    null),
                verdict.kind === "not_requested" ? (describeStrays(step, verdict.extras) ?? undefined) : undefined,
                verdict.kind === "not_requested" ? strayFact(step, mechanism.arrows, verdict.extras) : null,
              )
            : null;
  // The check mark plays once per win: a win put away for Replay or an earlier step comes back without it.
  const [winPutAway, setWinPutAway] = useState(-1);
  useEffect(() => {
    if (won && sheet === null) setWinPutAway(checks);
  }, [won, sheet, checks]);
  // Nothing drawn and nothing picked up means nothing the student can see to take back.
  const undoDisabled = !interactive || !canUndo(machine) || (mechanism.arrows.length === 0 && mechanism.armed === null);
  const checkDisabled = !interactive || mechanism.arrows.length === 0;
  // A miss rings what the student hit, and calmly marks where the same
  // electrons should have gone: the authored arrow that leaves from the same
  // source. When no authored arrow shares the source, nothing is hinted,
  // because any other choice would be a guess about what they meant.
  const nearMarks = (arrowIds: readonly string[]): CanvasMarks => {
    const flaggedArrows = mechanism.arrows.filter((arrow) => arrowIds.includes(arrow.id));
    const hints = step.arrows.filter((authored) => flaggedArrows.some((drawn) => sameSource(drawn.source, authored.source)));
    return { tone: "near", arrowIds, hints };
  };
  // The verdict painted ON the molecule, the same instant and colour as the
  // sheet (PHASE-6-VERDICT: "we answer WHY and not WHERE"). It follows the
  // sheet's own life: a changed drawing clears the verdict, and so the mark.
  const marks: CanvasMarks | null = model.replayOpen
    ? null
    : won
      ? { tone: "good", arrowIds: mechanism.arrows.map((arrow) => arrow.id) }
      : verdict?.kind === "invalid"
        ? nearMarks([verdict.finding.arrowId])
        : verdict?.kind === "not_requested"
          ? nearMarks(verdict.extras.map((arrow) => arrow.id))
          : verdict?.kind === "incomplete"
            ? // Every push drawn is one the route asks for; the sheet says how many are left.
              { tone: "good", arrowIds: mechanism.arrows.map((arrow) => arrow.id) }
            : null;
  // THE MOLECULE HOLDS STILL WHEN A VERDICT ARRIVES. The verdict takes over
  // the control rows (Undo and the hint stand down), the bench grows, and the
  // SVG, centred in a taller box, dropped ~70 px on a miss and ~150 px on a
  // win under the student's eye (round two critic). So the bench's height is
  // measured while no verdict is up, and while one is, the canvas keeps that
  // height pinned to the top of the bench: the extra room stays empty.
  const holdBench = sheet !== null || won;
  holdRef.current = holdBench;
  useLayoutEffect(() => {
    if (!holdBench && benchRef.current !== null) benchHeight.current = benchRef.current.clientHeight;
  });
  // The strip spans the whole question: a single step reads its own fraction.
  const fraction = (stepIndex + progressFraction(model, mechanism.arrows.length, step.arrows.length)) / question.steps.length;

  // "The ringed atom" is no help to someone who cannot see the ring, so the same line names it for a screen reader.
  const hintWords = (() => {
    if (rung === null || rung.atoms.length === 0) return null;
    const words = canvasWords(step, scene);
    if (rung.arrow !== null) return ` It goes ${words.arrow(rung.arrow)}.`;
    const [a, b] = rung.atoms;
    const bondId = a !== undefined && b !== undefined ? bondIdFor(step, a, b) : null;
    return ` It is ${bondId !== null ? `the ${words.bond(bondId)}` : words.name(a!)}.`;
  })();

  // The pill: the reagent at rest, the hint ladder's words when climbed, the missed-drop note after a stray release.
  const hintPill = (
    <div
      className="rounded-full border-2 border-bb-border bg-bb-card px-5 py-2.5 text-center text-scale-sm font-medium text-bb-foreground"
      role="status"
      data-missed-drop={missedDrop ? "" : undefined}
    >
      {missedDrop ? "Drop it on an atom or bond." : rung !== null ? rung.text : current.hint}
      {missedDrop || hintWords === null ? null : <span className="sr-only">{hintWords}</span>}
    </div>
  );
  // A filled stage shows it on the card's top edge, only where the classic layout shows it under the card.
  // At a decision point it stays away, except once a route is being drawn and there is help to say.
  const pillShown = !won && (fork === undefined || (route !== null && rung !== null && assist !== undefined));
  const pillInBench = fill && !model.replayOpen && viewing === null && pillShown;

  const verdictLine = sheet?.headline ?? null;
  useEffect(() => onVerdictLine?.(verdictLine), [verdictLine, onVerdictLine]);

  // This screen covers the page, so it says so and keeps the keyboard. When the button in focus goes away (the one that
  // opened the screen, Check on a win, the player's own) focus falls to the page underneath, so it is taken back here:
  // by Continue once the step is won, else by the drawing. On the way in it is the screen itself, so its name is read
  // first. No dependency list: any render can remove that button.
  const entered = useRef(false);
  useEffect(() => {
    const first = !entered.current;
    entered.current = true;
    const at = document.activeElement;
    // A button that just went grey (Undo, with nothing left to undo) loses focus a moment after this runs.
    if (at !== null && at !== document.body && !at.matches(":disabled")) return;
    const root = rootRef.current;
    const back = first ? null : (root?.querySelector<HTMLElement | SVGElement>("[data-continue]") ?? root?.querySelector<SVGElement>(CANVAS_STOP));
    (back ?? root)?.focus({ preventScroll: true });
  });

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={question.title}
      tabIndex={-1}
      onKeyDown={keepTabInside}
      className="fixed inset-0 z-40 overflow-hidden outline-none"
      style={{ background: "var(--bb-background)" }}
      data-pilot-screen
    >
      <div className="mx-auto flex h-full w-full max-w-xl flex-col gap-3 p-4 pb-5">
        <header className="flex items-center gap-3">
          <button type="button" className="lesson-exit" aria-label="Leave this stage" title="Leave this stage" onClick={onExit}>
            <ExitMark />
          </button>
          {nodes.length > 0 ? (
            <div className="flex-1">
              <StepStrip
                nodes={nodes}
                stepIndex={stepIndex}
                viewIndex={viewing}
                won={won}
                onView={lookBack}
                reducedMotion={reducedMotion}
              />
            </div>
          ) : (
          <div
            className="h-2.5 flex-1 overflow-hidden rounded-full"
            style={{ background: "var(--bb-muted)" }}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={Math.round(fraction * 100) / 100}
            aria-label="Stage progress"
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${fraction * 100}%`, background: "var(--progress-edge)", transition: reducedMotion ? "none" : "width 300ms ease" }}
            />
          </div>
          )}
          {headerEnd ?? null}
        </header>

        <div ref={stageRef} className="flex min-h-0 flex-1 flex-col gap-3">
        <p className="bb-title-face text-scale-lg font-semibold leading-snug text-bb-foreground" aria-live="polite">
          {viewed !== undefined ? viewed.prompt : fork !== undefined && !won ? (route !== null ? `${route.label}. Draw the arrows for this route.` : fork.prompt) : current.prompt}
        </p>

        {/* The workbench card is the frame's one white surface, per the locked
            shell reference (blueberry_r9-lesson-mechanism_1788289491); --bb-card
            on the cream page measured 1.046:1 and read as an outline. */}
        <section
          ref={benchRef}
          className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-2 border-bb-border"
          style={{
            background: chooserOpen && dark ? "color-mix(in srgb, black 50%, var(--workbench))" : "var(--workbench)",
            // Near black there is no brightness left to spend (the dark step
            // tops out near 1.4:1), so the frame turning the accent colour is
            // the cue that does not depend on luminance, in both themes.
            borderColor: chooserOpen ? "var(--bb-primary-bright)" : undefined,
          }}
        >
          {viewing !== null && viewed !== undefined ? (
            <>
              <HistoryCanvas
                key={`history-${viewing}`}
                step={viewed.step}
                scene={stepScenes[viewing] ?? scene}
                recorded={history[viewing]?.recorded ?? []}
                revealed={history[viewing]?.revealed ?? []}
                scrub={historyScrub ?? (history[viewing]?.recorded ?? []).length}
                curvedArrows={curvedArrows}
                reducedMotion={reducedMotion}
                skeletal={skeletal}
                stage={fill ? stageSize : null}
                stereo={viewed.stereo}
              />
              <span
                className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border-2 bg-bb-card px-3 py-1 text-scale-xs font-bold"
                style={{ borderColor: "var(--good)", color: "var(--good-ink)" }}
                data-history-label
              >
                ✓ Step {viewing + 1}, done
              </span>
            </>
          ) : (
            <div
              className="w-full"
              style={{ height: holdBench ? benchHeight.current ?? "100%" : "100%", paddingTop: fill ? FILL_PILL_ROOM : undefined }}
              data-bench-hold={holdBench ? "" : undefined}
            >
            <TrainerCanvas
              key={`${stepIndex}-${chosenRoute ?? "step"}-${epoch}`}
              step={step}
              scene={scene}
              curvedArrows={curvedArrows}
              dragStyle={presentation.drag}
              keepRecordsOnWin={kindCurved}
              marks={marks}
              refusals={refusals}
              draft={mechanism}
              guide={guide}
              targets={targets}
              annotations={annotations}
              toAnnotations={toAnnotations}
              dispatch={dispatch}
              interactive={interactive}
              winT={win.progress}
              replay={model.replayOpen ? { recorded: model.recorded, scrub: model.scrub } : null}
              reducedMotion={reducedMotion}
              skeletal={skeletal}
              // In a round the only ring is the one the round shows: a lesson's canvas otherwise rings where the electrons land.
              fair={skeletal || assist !== undefined}
              polar={current.polar}
              coach={rung !== null && interactive && sheet === null ? { atoms: rung.atoms, arrow: rung.arrow } : null}
              stage={fill ? stageSize : null}
              stereo={route === null ? current.stereo : undefined}
            />
            </div>
          )}

          {pillInBench ? (
            <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex justify-center" data-pill-in-bench>
              {hintPill}
            </div>
          ) : null}

          {chooserOpen ? (
            <ForkChooser
              fork={fork}
              onChoose={(picked) => {
                setChosenRoute(picked.id);
                bump("leanIn");
              }}
            />
          ) : null}



          {choosing || branchVerdict !== null || sheet !== null ? null : (
          <div className="pointer-events-none absolute bottom-2 right-2">
            <Berry
              {...berry}
              costume={costumeForSurface("trainer")}
              working={interactive}
              lookAt={trainerLook(interactive, mechanism.arrows.length)}
              reducedMotion={reducedMotion}
              sizePx={64}
            />
          </div>
          )}
        </section>
        </div>

        <div className="relative flex flex-col gap-3">
        {sheet !== null ? (
          <FeedbackSheet
            key={`${stepIndex}-${checks}`}
            content={sheet}
            // On an unfinished drawing the layers say what is left and where to look, which is a hint by another name.
            onLayerOpened={verdict?.kind === "incomplete" ? () => addTally({ helped: true }) : undefined}
            bottomInset={rowsHeight}
            reducedMotion={reducedMotion}
            dataAttributes={branchVerdict !== null ? { "data-branch-verdict": "" } : undefined}
            check={winPutAway !== checks}
            companion={<Berry {...stillWhenRight(berry, reducedMotion)} costume={costumeForSurface("trainer")} working={false} sizePx={48} />}
            /*
             * The one control that still belongs to the student while a
             * verdict is up, at pill weight so the row below stays a single
             * full-width slab. On a miss that is Undo, because the copy
             * promises the stray "comes off with Undo". On a win it is
             * Replay, which Phase 1 built and blind judges picked us on;
             * hiding it to win a layout argument would trade a feature for
             * a frame, and pilotScreenWiring.test.ts is right to stop that.
             */
            secondary={
              controls.includes("replay") ? (
                <button
                  type="button"
                  className="press rounded-full border-2 border-bb-border bg-bb-card px-4 py-1.5 text-scale-sm font-semibold text-bb-foreground"
                  onClick={() => setModel(toggleReplay(model))}
                  data-sheet-replay
                >
                  {model.replayOpen ? "Close replay" : "Replay"}
                </button>
              ) : sheet.tone === "good" || branchVerdict !== null || undoDisabled ? undefined : (
                <button
                  type="button"
                  className="press rounded-full border-2 border-bb-border bg-bb-card px-4 py-1.5 text-scale-sm font-semibold text-bb-foreground"
                  onClick={onUndo}
                  data-sheet-undo
                >
                  Undo
                </button>
              )
            }
          />
        ) : null}

        {model.replayOpen ? (
          <label className="flex min-h-11 items-center gap-3">
            <span className="text-scale-sm font-semibold text-bb-muted-foreground">Steps</span>
            <input
              type="range"
              min={0}
              max={model.recorded.length * 1000}
              value={Math.round(model.scrub * 1000)}
              onChange={(event) => setModel(setScrub(model, Number(event.currentTarget.value) / 1000))}
              onKeyDown={(event) => {
                // The native step is one slider unit, 1/1000 of a recorded
                // step, which reads as a dead key. Arrows move a visible 5%
                // of a step; pointer drags stay continuous either way.
                const delta =
                  event.key === "ArrowRight" || event.key === "ArrowUp"
                    ? 0.05
                    : event.key === "ArrowLeft" || event.key === "ArrowDown"
                      ? -0.05
                      : null;
                if (delta === null) return;
                event.preventDefault();
                setModel(setScrub(model, model.scrub + delta));
              }}
              className="w-full accent-[var(--bb-primary)]"
              aria-label="Scrub back and forth through your recorded steps"
            />
          </label>
        ) : viewing !== null ? (
          // Looking back: pull the completed step's electrons back and forth.
          <label className="flex min-h-11 items-center gap-3">
            <span className="text-scale-sm font-semibold text-bb-muted-foreground">Step {viewing + 1}</span>
            <input
              type="range"
              min={0}
              max={((history[viewing]?.recorded ?? []).length + 1) * 1000}
              value={Math.round((historyScrub ?? (history[viewing]?.recorded ?? []).length) * 1000)}
              list={`history-ticks-${viewing}`}
              onChange={(event) => setHistoryScrub(Number(event.currentTarget.value) / 1000)}
              onKeyDown={(event) => {
                const delta =
                  event.key === "ArrowRight" || event.key === "ArrowUp"
                    ? 0.05
                    : event.key === "ArrowLeft" || event.key === "ArrowDown"
                      ? -0.05
                      : null;
                if (delta === null) return;
                event.preventDefault();
                const max = (history[viewing]?.recorded ?? []).length + 1;
                setHistoryScrub(Math.min(max, Math.max(0, (historyScrub ?? (history[viewing]?.recorded ?? []).length) + delta)));
              }}
              className="w-full accent-[var(--bb-primary)]"
              aria-label="Scrub back and forth through the pushes that completed this step, then on to its outcome"
              data-history-scrub
            />
            <datalist id={`history-ticks-${viewing}`}>
              <option value={(history[viewing]?.recorded ?? []).length * 1000} label="pushes" />
            </datalist>
            <span className="text-scale-xs font-semibold text-bb-muted-foreground">outcome</span>
          </label>
        ) : !pillShown || fill ? null : (
          // On the win the hint disappears rather than rewords: it commands
          // the completed action, and the in-canvas pill plus success line
          // already say the honest thing about the win. At a decision point
          // the conditions line is the hint, and a hint pill here would be
          // the one place left for the answer to leak. A filled stage
          // carries the same pill on the card's top edge instead (below).
          hintPill
        )}

        <div ref={rowsRef} className="relative z-10 flex flex-col gap-3">
        {/* Which chips exist per phase is availableControls' ruling, pinned in
            pilotScreen.test.ts: the won rows are REPLAY and CONTINUE only. */}
        {/*
          * THIS ROW KEEPS ITS HEIGHT WHATEVER IS IN IT, and that is a
          * correctness rule, not a tidiness one. When it rendered only once
          * an edit existed, the Undo chip appeared on the student's FIRST
          * edit and reflowed the board mid-gesture: the canvas lost 68 px,
          * every atom rose 34 px, and a drag released where the target had
          * been landed on nothing. No arrow committed, so Check stayed
          * disabled and the step could not be submitted at all. A round
          * seven critic reproduced it four times. So the row is present
          * through the whole drawing phase and Undo is DISABLED rather than
          * unmounted.
          *
          * The fork chooser is the one exception, because nothing is
          * drawable while it is open and pilotForkWiring.test.ts pins that.
          * It costs nothing: the chooser closes on a TAP, so the row arrives
          * between gestures rather than under a moving finger, and from
          * there to the verdict the row never changes shape again.
          */}
        {viewing === null && branchVerdict === null && sheet === null && !won && choosing ? (
          /*
           * The chooser's stand-in. Nothing is drawable while a route is
           * being picked, which pilotForkWiring.test.ts pins by asserting no
           * Undo BUTTON exists, so this holds the row's height with a span
           * that is not one. Without it the pick shrank the board 124 px and
           * lifted the molecule 62 px, which a round eight critic measured:
           * a tap rather than a drag, so nothing was lost, but the student
           * still watched the board jump once per fork.
           */
          <div className="flex items-center justify-center gap-3" aria-hidden>
            <span className="chip-press chip-press--quiet invisible flex-1">Undo</span>
          </div>
        ) : null}
        {viewing === null && branchVerdict === null && sheet === null && !won && !choosing ? (
          <div className="flex items-center justify-center gap-3">
            <ChipPress variant="quiet" className="flex-1" style={rowKey} disabled={undoDisabled} onClick={onUndo}>
              Undo
            </ChipPress>
            {hintOffered && (assist !== undefined || (route === null && !controls.includes("redraw"))) ? (
              <ChipPress variant="quiet" className="flex-1" style={rowKey} disabled={hintSpent} onClick={onHint} data-hint-level={hintLevel}>
                {hintChipLabel(hintLevel, onGiveUp !== undefined)}
              </ChipPress>
            ) : null}
            {route !== null && !won && !controls.includes("redraw") ? (
              <ChipPress variant="quiet" className="flex-1" onClick={onChooseAgain}>
                Change route
              </ChipPress>
            ) : null}
            {/* Undo, Hint and Redraw fill a phone's row, so a mid-drawing Replay gives way to the hint. */}
            {controls.includes("replay") && !controls.includes("continue") && (assist === undefined || !hintOffered) ? (
              <ChipPress variant="quiet" className="flex-1" onClick={() => setModel(toggleReplay(model))}>
                {model.replayOpen ? "Close replay" : "Replay"}
              </ChipPress>
            ) : null}
            {controls.includes("redraw") ? (
              // One word so the chip holds one line at 390px beside Replay,
              // the same vocabulary as Undo / Check / Replay / Continue.
              <ChipPress variant="quiet" className="flex-1" style={route === null ? rowKey : undefined} onClick={onRedraw}>
                {route !== null ? "Change route" : "Redraw"}
              </ChipPress>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center gap-3">
          {viewing !== null ? (
            <ChipPress variant="quiet" className="flex-1" onClick={() => setViewIndex(null)}>
              Back to step {stepIndex + 1}
            </ChipPress>
          ) : controls.includes("continue") ? (
            /*
             * THE VERDICT OWNS THE ROW. Four rounds of blind comparison were
             * lost with a correct curve, a stationary rect and the right
             * colour arriving in the right frame. The fifth named the cause:
             * the bar's button is one full-width slab, 92 percent of the
             * screen and the only control on the sheet, while ours was a
             * 173 px chip in a stack of four of the same shape, exactly one
             * of which changed colour. The frame read as a control changing
             * state rather than the screen turning a colour. So while a
             * verdict is up, Replay and Redraw stand down and Undo moves
             * into the sheet's own pill row.
             */
            <>
              {controls.includes("replay") && sheet === null ? (
                <ChipPress variant="quiet" className="flex-1" onClick={() => setModel(toggleReplay(model))}>
                  {model.replayOpen ? "Close replay" : "Replay"}
                </ChipPress>
              ) : null}
              {onWatch !== undefined ? (
                <>
                  <ChipPress variant="quiet" className="flex-1" onClick={onRedraw}>
                    Try again
                  </ChipPress>
                  <ChipPress variant="quiet" className="flex-1" onClick={() => onWatch(stepIndex)}>
                    Replay
                  </ChipPress>
                </>
              ) : null}
              <ChipPress variant={sheet !== null ? "won" : "check"} className="flex-1" onClick={onContinue} data-continue>
                Continue
              </ChipPress>
            </>
          ) : branchVerdict !== null ? (
            <ChipPress variant="near" className="flex-1" onClick={onChooseAgain}>
              Choose another route
            </ChipPress>
          ) : choosing ? null : sheet !== null ? (
            <ChipPress variant={sheet.tone === "good" ? "won" : "near"} className="flex-1" onClick={gotIt}>
              Got it
            </ChipPress>
          ) : (
            /*
             * CHECK OWNS THE ROW BEFORE THE ANSWER, TOO. Round six bought the
             * bar's full-width slab by GROWING into it at the verdict: Check
             * sat at x201 w173 and the verdict landed at x16 w358, so the
             * control under the student's thumb jumped 185 px and doubled
             * width in the mount frame. The bar's CHECK is x16 w358 from the
             * start and only ever changes colour and label, which is what
             * makes the arrival read as one object changing state. Undo moves
             * up to the quiet row for the same reason Redraw lives there.
             */
            <ChipPress className="flex-1" disabled={checkDisabled} onClick={onCheck}>
              {instant ? "Check my arrows" : "Check"}
            </ChipPress>
          )}
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/**
 * A tap on an atom body with nothing armed hits NOTHING. Filtering atoms out
 * of the list instead let the tap fall through to a bond-end handle on the
 * atom's rim and arm that bond, so the atom still wins the hit test and is
 * then turned into empty.
 */
function atomsOnlyWhenArmed(base: HitTester, armed: () => boolean): HitTester {
  return {
    hitTest(query) {
      const outcome = base.hitTest(query);
      if (armed() || outcome.primary.kind !== "atom") return outcome;
      return { primary: { kind: "empty", point: query.point }, candidates: [], margin: Number.POSITIVE_INFINITY };
    },
  };
}

/** Do two arrows start from the same electrons? Kind plus the atom or bond they leave. */
function sameSource(a: ElectronFlowArrow["source"], b: ElectronFlowArrow["source"]): boolean {
  if (a.kind === "bond") return b.kind === "bond" && a.bondId === b.bondId;
  if (b.kind === "bond") return false;
  return a.kind === b.kind && a.atomId === b.atomId;
}

/**
 * A step already taken, read only: its state and the pushes that completed
 * it, drawn by the same canvas the live step uses so the two never differ.
 */
/** One completed step, as the student left it: the pushes they recorded and the lone pairs they had opened. */
interface HistoryEntry {
  readonly recorded: readonly RecordedStep[];
  readonly revealed: readonly string[];
}

function HistoryCanvas({
  step,
  scene,
  recorded,
  revealed,
  scrub,
  curvedArrows,
  reducedMotion,
  skeletal = false,
  stage = null,
  stereo,
}: {
  readonly step: MechanismStep;
  readonly scene: StepScene;
  readonly recorded: readonly RecordedStep[];
  readonly revealed: readonly string[];
  readonly scrub: number;
  readonly curvedArrows: boolean;
  readonly reducedMotion: boolean;
  readonly skeletal?: boolean;
  readonly stage?: StageSize | null;
  readonly stereo?: TrainerQuestion["steps"][number]["stereo"];
}) {
  const annotations = useMemo(() => annotateScene(scene, "from", skeletal), [scene, skeletal]);
  const toAnnotations = useMemo(() => annotateScene(scene, "to", skeletal), [scene, skeletal]);
  // The canvas's own replay over the step's record: scrubbed back it shows
  // the from state with the pushes appearing one by one, and at the end of
  // the record it settles into the won picture, bond change and all.
  const draft = useMemo(() => {
    const fresh = createMechanismDraft(step.from);
    if (fresh.shape !== "mechanism") throw new Error("history holds a mechanism draft");
    // The pairs the student opened to do the step: without them the look-back is not the picture they drew on.
    return { ...fresh, revealedLonePairs: revealed };
  }, [step, revealed]);
  return (
    <TrainerCanvas
      step={step}
      scene={scene}
      curvedArrows={curvedArrows}
      dragStyle="dashed" /* read only: nothing is ever dragged here */
      draft={draft}
      guide={null}
      targets={[]}
      annotations={annotations}
      toAnnotations={toAnnotations}
      dispatch={() => undefined}
      interactive={false}
      winT={1}
      replay={{ recorded, scrub, settledAtEnd: true }}
      reducedMotion={reducedMotion}
      skeletal={skeletal}
      fair={skeletal}
      stage={stage}
      stereo={stereo}
    />
  );
}

export default TrainerScreen;
