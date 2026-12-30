/**
 * The easy MCQ beat on screen, in the shape of the reference captures: a top
 * bar, a scrolling sheet, and one full width button pinned at the bottom that
 * never moves.
 *
 * WHY THIS COMPONENT HOLDS NO STATE AT ALL. It used to hold its own answer and
 * grade on the first tap, and a harsh review found what that costs: a scroll
 * fling mis-tap was an irreversible wrong answer with a mistake card toast
 * behind it. The pick / commit split that fixes it lives in session.ts, where a
 * test can hold it, because the web suite runs in a node environment with no
 * DOM and any rule that lives in JSX is a rule nothing can test. So this file
 * is a controlled component: every value it renders arrives as a prop and every
 * gesture leaves as a callback. If you are debugging a wrong verdict at 1am, it
 * is not in this file. McqRunner.tsx is the piece that owns the session.
 *
 * THE THREE THINGS THE REFERENCE CAPTURES SHOW AND THE FIRST ATTEMPT MISSED.
 *
 *   1. PICK, THEN CHECK (owner, 25 Dec 2026). A tap selects an answer and can
 *      be changed or taken back; the Check key in the bottom bar grades it.
 *      Four shapes of answer share that rule: cards with the molecule drawn on
 *      them (moleculeCards.ts), rows of words, a row of number chips
 *      (session.ts isNumberChips), and markers on the atoms of a drawing
 *      (AtomPickCard.tsx, session.ts isAtomPick). Where a question compares
 *      two drawn molecules, both cards can be picked to say they are equal.
 *
 *   2. THE BUTTON DOES NOT MOVE. "short explanation.png" puts CONTINUE in the
 *      same full bleed slot at the bottom of the sheet every time, after an
 *      explanation that can be several lines. Here that is a sticky
 *      action bar rather than the last child of a growing column, so the way
 *      forward is in the same place before and after the answer. `pb-safe` is
 *      theme.css's safe area inset, so it clears the home indicator too.
 *
 *   3. THE TOP BAR CARRIES AN EXIT, ONE BAR AND ONE COUNT, and nothing
 *      else. This used to say "an exit and a flag", after an older Duolingo
 *      capture. The committed lesson frames
 *      (blueberry_r9-lesson-mechanism, blueberry_r9-lesson-reaction) are the
 *      newer and more specific reference for this exact row and they draw
 *      three things: the violet exit chip, one long progress capsule, and a
 *      currency count paired with a DRAWN ICON. No flag, and no level chip.
 *      The flag is not cut, because a student who meets a confusing authored
 *      beat still needs a way to say so; it moves to the foot of the
 *      question, where it says what it does in words.
 *
 * NO STANDING HOW-TO LINE (owner, 13 Dec 2026). A boxed line used to sit
 * above every first-meeting question saying how to answer, and a second one
 * after the answer. Both are gone. What is left is one line of small grey
 * text under the question, shown only after the student has sat idle on an
 * unanswered question (useIdleInput, 15s). Its row is always there and always
 * the same height, so nothing moves when the words arrive. The wording is
 * session.ts idleNudge.
 *
 * A QUESTION THAT CAME BACK SAYS SO. The lesson's recycle pass serves a missed
 * question again, and it then carries a small label above the stem
 * (session.ts RETRY_LABEL), the way the reference tags a previous mistake.
 *
 * GREEN RIGHT, RED WRONG (A2 round 4, owner direction 2026-10-15 item 2).
 * This screen used to have no red at all; the owner reversed that. The answer
 * is marked green with a tick, a wrong pick red with a cross, and the verdict
 * is the shared AnswerTray docked at the bottom.
 *
 * SELECTION IS SAID WITH FORM, NEVER WITH A WORD. blueberry_r9-lesson-reaction
 * marks the picked candidate by keeping the cream fill and adding an indigo
 * stroke and a visible bottom lip: the card lifts, the way every other control
 * in this product lifts. An earlier build tinted it with a violet wash and
 * then wrote the literal word "picked" down the right hand side, which is a
 * control captioning a state it failed to draw. The four looks live in one
 * `data-state` vocabulary shared with the picture tiles; see optionState below
 * and beat-chrome.css for the drawing.
 *
 * CONTRAST. The options that were neither the answer nor the pick are pushed
 * back by SURFACE and nothing else. They used to carry `opacity-70` on top of
 * `text-bb-muted-foreground`, which blends to 3.59:1 in light and 4.05:1 in dark,
 * both under the 4.5:1 body floor the Budgets table fixes. De-emphasis comes
 * from the surface, never from thinning the ink.
 *
 * KEYBOARD. The options stay focusable after the answer, marked `aria-disabled`
 * with the handler returning early, rather than `disabled`. A disabled element
 * leaves the tab order and dumps focus to the document. Once the answer is in,
 * AnswerTray moves focus to its CONTINUE key and announces the verdict.
 *
 * THE QUESTION IS A PICTURE FIRST, owner ruling 1 of 2026-09-04: "a question
 * that is only prose has already lost the student", and it names every beat
 * type. So the stem is followed by a drawn visual, from `mcqFigures.ts`: the
 * scheme for a transformation, the molecule for a question about one, the two
 * molecules for a question that compares. The earlier note here said a
 * question needing a drawn structure needed a renderer that was another
 * surface's; the renderer is `onboarding/StructureFigure` and it is in this
 * app, so the note was a gap rather than a boundary. `moleculeId` on a McqBeat
 * is still ignored: the visual is keyed on the beat id, which is what lets an
 * MCQ draw a scheme or a pair rather than only a single molecule.
 *
 * AND THE ANSWERS ARE PICTURES TOO, WHERE THEY CAN BE. Owner ruling 2 of the
 * same day: "OPTION CARDS ARE PICTURES WITH CAPTIONS, not captions with
 * pictures". moleculeCards.ts says which answers are drawn. An answer that is
 * not a molecule ("They tie") is a word row under the cards, and a question
 * whose answers are RULES keeps word rows for all of them, because a rule is
 * not a molecule. This file only asks that table.
 */

import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";

import { Berry } from "../../mascot/Berry";
import { BloomHintRing, BloomStage } from "../../mascot/BloomStage";
import { CHARRED_LINE } from "../../mascot/berryReaction";
import type { BerryReactions } from "../../mascot/useBerryReactions";
import type { BerryState } from "../../mascot/berryState";
import type { BerryCostume } from "../../mascot/berryCostume";
import { useIdleInput } from "../../mascot/useIdleInput";
import { ChipPress } from "../ChipPress";
import { type MasteryLevel, type McqBeat } from "../types";
import { ExitMark, FlagMark } from "../chromeIcons";
import { LessonBar } from "../LessonBar";
import { ToolRail } from "../../app/ui/ToolRail";
import { McqVisualCard, captionRuns } from "./McqVisualCard";
import { mcqVisualFor } from "./mcqFigures";
import { PICK_BOTH_LINE, afterCardTap, bothOptionId, cardCaption, cardPicked, mcqOptionCards } from "./moleculeCards";
import { HintMark } from "./HintMark";
import { useTapGuard } from "../tapGuard";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { PenEntry } from "../whiteboard/PenEntry";
import { type McqReveal } from "./grade";
import { AnswerTray, TrayAnswer, TrayWhy } from "../AnswerTray";
import { BloomVerdictBerry } from "../BloomVerdictBerry";
import { OptionMark } from "./OptionMark";
import { EnergyVisualCard } from "../../energy/EnergyVisualCard";
import { RETRY_LABEL, idleNudge, isNumberChips, type McqProgress } from "./session";
import { AtomPickCard } from "./AtomPickCard";
import { CarbonPickCard } from "./CarbonPickCard";
import { carbonPick, carbonWords, optionForCarbons, toggleCarbon } from "./carbonPick";
import { HintAnimationSheet } from "./HintAnimationSheet";
import { hiddenAdvice, hintLadderFor, type HintRung } from "./hint";
import { atomChoices, atomLabel } from "./atomPick";
import { U1_BEAT_MODELS } from "../../content/u1/beatModels";
import "../beat-chrome.css";
import "../../lesson/scheme.css";

const ModelSet = lazy(() => import("../ModelSet"));

/**
 * Which of the four looks an option is wearing. One vocabulary, shared by the
 * picture tiles and the word rows, so a lesson that shows both does not teach
 * two ways of saying the same thing. See beat-chrome.css for the drawing.
 */
function optionState(answered: boolean, isAnswer: boolean, isSelected: boolean): string {
  if (!answered) return isSelected ? "picked" : "rest";
  if (isAnswer) return "answer";
  return isSelected ? "chosen" : "other";
}


/**
 * The Hint key's state, handed down by McqRunner (hint.ts says what one press
 * does). Absent means no Hint on this screen: a graded final, or a preview.
 */
export interface McqHintView {
  /** Pressed already on this question. The key then reads "Hint used". */
  readonly used: boolean;
  /** The one line of nudge, once pressed. */
  readonly nudge: string | null;
  /** The wrong option the press greyed out, or null. Never the keyed one. */
  readonly ruledOutId: string | null;
  readonly onHint: () => void;
  /** Non-zero puts Bloom's hint ring on the key (BloomHintRing). */
  readonly ringKey: number;
  /**
   * Where the question stands on its hint ladder (hint.ts hintRung). "words"
   * and "shown" turn the key into "Show me", which opens the animation.
   * Absent means a one-press hint, as before the ladder existed.
   */
  readonly rung?: HintRung;
  /** The "Show me" press: open the question's animation. */
  readonly onShowMe?: () => void;
  /** The animation open in the sheet right now, or null. */
  readonly animation?: string | null;
  readonly onCloseAnimation?: () => void;
}

export interface McqBeatViewProps {
  readonly beat: McqBeat;
  /** The rung this question is graded at. Kept for callers; nothing on screen reads it now. */
  readonly level: MasteryLevel;
  /** The option the student tapped, or null before they answer. */
  readonly selectedId: string | null;
  /** The graded result, or null while the student is still picking. */
  readonly reveal: McqReveal | null;
  readonly progress: McqProgress;
  /** Move on, once the answer is in. */
  readonly onContinue: () => void;
  /** A tap on an answer: the new pick, or null when it was taken back. */
  readonly onAnswer: (optionId: string | null) => void;
  /** Grade the selection. It is what puts Check in the bar. */
  readonly onCheck?: () => void;
  /** The X. Leaves the run without recording anything for this beat. */
  readonly onExit: () => void;
  /** The flag. Says this beat reads wrong or unclear. */
  readonly onReport: () => void;
  /** Whether this beat has already been flagged, so the bar can say it landed. */
  readonly reported: boolean;
  /**
   * Whether the idle nudge may appear: one line of small grey text under the
   * question once the student has been idle on it. On unless this is false.
   * (It used to switch a boxed how-to line that was always on screen.)
   */
  readonly showHowTo?: boolean;
  /** This question was missed earlier and is being served again: label it. */
  readonly retry?: boolean;
  readonly reducedMotion?: boolean;
  /** Right answers in a row, this one included, for the green tray's combo chip. */
  readonly combo?: number;
  /**
   * Replaces the thin per-question bar: the beat runner passes the lesson's
   * recipe strip so the top bar carries the committed frame (X, the strip,
   * the counters) with one progress instrument rather than two stacked bars.
   */
  readonly progressSlot?: ReactNode;
  /**
   * Bloom's reaction state, owned by McqRunner (useBerryReactions). Absent in
   * a preview that renders the view alone: the berries then stand still.
   */
  readonly bloom?: BerryReactions;
  /** Non-zero on a wrong-again tray: the Why? control wears the hint ring (BloomHintRing). */
  readonly hintRingKey?: number;
  /** The Hint key in the bottom bar. Absent: no Hint (graded finals stay hint-free). */
  readonly hint?: McqHintView;
  /** What the lesson's topic makes the berry (berryTopicState.ts). */
  readonly topicState?: BerryState;
  /** What it wears for this lesson (berryCostume.ts costumeForNode). */
  readonly costume?: BerryCostume;
}

/** Two arrows chasing each other, beside the "again" label. Decorative. */
function RetryMark() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
      <path d="M13 8a5 5 0 0 1-8.6 3.5M3 8a5 5 0 0 1 8.6-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M11.2 1.8v3h-3M4.8 14.2v-3h3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The word on an option Hint ruled out, so "out" is never said by grey alone. */
function OutMark() {
  return (
    <span className="option-out-mark">
      <span aria-hidden>Out</span>
      <span className="sr-only">ruled out by the hint</span>
    </span>
  );
}

export function McqBeatView({
  beat,
  selectedId,
  reveal,
  progress,
  onContinue,
  onAnswer,
  onCheck,
  onExit,
  onReport,
  reported,
  showHowTo,
  retry = false,
  reducedMotion = false,
  progressSlot,
  combo,
  bloom,
  hintRingKey = 0,
  hint,
  topicState = "neutral",
  costume,
}: McqBeatViewProps) {
  const answered = reveal !== null;
  const modelSetId = U1_BEAT_MODELS[beat.id];
  // 15s with no press on an unanswered question: the bar berry thinks, with
  // a floating lone pair. The beat id resets the quiet clock for each new question.
  const idle = useIdleInput(answered ? "off" : "midItem", beat.id);
  // The char outlives the tray it arrived in (it clears on the next right
  // answer), so the bar berry wears it too; otherwise the topic's state.
  const charred = bloom?.berry.state === "charred";
  const berryState: BerryState = charred ? "charred" : topicState;
  // The idle nudge: only while the question is open, only once the quiet
  // clock has run out, and never when the caller switched it off.
  // The question's drawing, and its atom markers when this is a tap-the-atom
  // question (atomPick.ts): null for every other question.
  const visual = mcqVisualFor(beat.id);
  const atoms = atomChoices(beat, visual);
  // PICK THE CARBONS (carbonPick.ts): the tapped set lives here, and the option that explains it is what gets graded.
  const carbons = carbonPick(beat, visual);
  const [tappedFor, setTapped] = useState<{ readonly id: string; readonly set: readonly number[] }>({ id: beat.id, set: [] });
  const tapped = tappedFor.id === beat.id ? tappedFor.set : [];
  const tapCarbon = (carbon: number) => {
    if (answered || carbons === null) return;
    const set = toggleCarbon(tapped, carbon);
    setTapped({ id: beat.id, set });
    onAnswer(optionForCarbons(beat, carbons.spots, set));
  };
  const nudge =
    showHowTo !== false && !answered && idle === "thinking" ? (carbons !== null ? "Tap every carbon that fits, then press Check." : idleNudge(atoms !== null)) : null;
  // The atom under the student's finger, for the line under the question.
  const pickedAtom = atoms?.find((choice) => choice.optionId === selectedId)?.target;
  const pickedLabel = pickedAtom === undefined ? null : atomLabel(pickedAtom);
  const ruledOut = answered ? null : (hint?.ruledOutId ?? null);
  // THE HINT LADDER (hint.ts). On a question that has one, the first press shows the question in other words
  // (and greys out one wrong option, as on any question) and the key then reads "Show me"; that second press opens the animation in a sheet over the question.
  const onLadder = hintLadderFor(beat.id) !== null;
  const showMe = hint !== undefined && (hint.rung === "words" || hint.rung === "shown") && hint.onShowMe !== undefined;
  const hintSpent = hint !== undefined && hint.used && !showMe;
  const choose = (optionId: string) => {
    if (answered || optionId === ruledOut) return;
    onAnswer(optionId === selectedId ? null : optionId);
  };
  const tapGuard = useTapGuard();
  const checkKey =
    onCheck === undefined ? null : (
      <ChipPress block={hint === undefined} className={hint === undefined ? "w-full" : "mcq-hint__check"} disabled={selectedId === null} onClick={onCheck}>
        Check
      </ChipPress>
    );

  // THE OPTIONS STAY IN SIGHT ABOVE THE TRAY, AND SO DOES THE QUESTION. Once
  // the answer is in, the column scrolls only by as much as the options reach
  // under the tray, and never so far that the question's own heading leaves
  // the top (the mascot's hint line goes first). A2 round 5 scrolled with a
  // margin the size of the whole tray, which overshot to the bottom of the
  // column on a phone and pushed the question out of sight (A2 round 6
  // critic). Measured against the column's own bottom edge rather than the
  // tray's, because the tray is still sliding in when this runs. A ref is a
  // handle on the rendered DOM node; the effect runs after React has painted.
  // On a right answer it jumps there: the check mark is the one thing that moves.
  const right = reveal?.matchedAnswer === true;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!answered) return;
    const scroller = scrollRef.current;
    if (scroller == null || scroller.scrollHeight <= scroller.clientHeight) return;
    // The two answers the panel talks about, the right one and the student's own, are what must stay in view.
    const graded = [...scroller.querySelectorAll<HTMLElement>('[data-state="answer"], [data-state="chosen"]')].map((el) => el.getBoundingClientRect());
    if (graded.length === 0) return;
    const view = scroller.getBoundingClientRect();
    const overlap = Math.max(...graded.map((box) => box.bottom)) - (view.bottom - 12);
    const roomAbove = Math.min(...graded.map((box) => box.top)) - (view.top + 8);
    const top = Math.min(overlap, roomAbove);
    if (top > 0) scroller.scrollBy({ top, behavior: reducedMotion || right ? "auto" : "smooth" });
  }, [answered, right, reducedMotion]);

  const chips = isNumberChips(beat);
  const drawn = chips
    ? null
    : mcqOptionCards(
        beat.id,
        beat.options.map((option) => option.id),
      );
  const cardOptions = beat.options.filter((option) => drawn?.cards[option.id] !== undefined);
  // Two molecules that can both be picked: the "they tie" answer is both cards on, not a row of words.
  const both = bothOptionId(beat.options, drawn);
  const wordOptions = beat.options.filter((option) => drawn?.cards[option.id] === undefined && option.id !== both);
  const tapCard = (id: string) => {
    if (both === null) choose(id);
    else if (!answered) onAnswer(afterCardTap(id, selectedId, both, cardOptions.map((option) => option.id)));
  };
  // Advice waits behind the flashlight; a line the question needs stays in sight (hint.ts isAdvice).
  const brief = hint !== undefined && hiddenAdvice(beat) !== null ? undefined : beat.brief;

  return (
    // `min-h-0 flex-1` rather than `h-full max-h-full`: percentages resolve
    // to auto when no ancestor has a definite height, which is exactly how
    // this sheet came out 464px tall on an 844px screen. The runner's stage
    // is a flex column now, so growing is a flex clause, not a percentage.
    <div className="mcq-sheet mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
      {/* The top bar: a way out and how far along, nothing else (A2 round 6).
          The gem count and the two tools used to ride here too, and two blind
          judges read the row as a cluster of cryptic icons rather than as
          progress. The tools moved to the foot of the question, beside the
          report link; the gems are on the pathway and the lesson-complete
          screen. */}
      <div className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-2 md:px-6">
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

        {progressSlot !== undefined ? (
          <div className="min-w-0 flex-1">{progressSlot}</div>
        ) : (
          <div className="min-w-0 flex-1">
            <LessonBar fraction={progress.fraction} label="Questions answered" reducedMotion={reducedMotion} />
          </div>
        )}
      </div>

      {/* Everything that can grow lives in the one scrolling region, so the
          action bar below it is the only fixed thing on the screen.

          ONE QUESTION, ONE PHONE SCREEN (owner, 20 Oct: "free up some of the
          free space, so that it can fit into one page"). The gaps here are
          12px rather than 16px, the stem is one heading step down (below)
          and the option rows are a little shorter (beat-chrome.css). Measured
          at 390 by 844: the stem, the picture and the options all sit on the
          first screen. */}
      <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3 md:px-6">
        {reported ? (
          // Fixed to the bottom, above the action bar, so it never pushes the
          // stem or the options when it appears (fail-back-one round 1).
          <p
            role="status"
            data-notice="flagged"
            className="fade-in pointer-events-none fixed inset-x-4 bottom-28 z-40 mx-auto max-w-md rounded-2xl border border-bb-border bg-bb-muted px-3 py-2 text-scale-sm text-bb-muted-foreground shadow-md"
          >
            Flagged for review.
          </p>
        ) : null}

        {/* THE FRAME OPENS ON THE QUESTION. Neither r9 lesson frame has
            anything between the top bar and the stem, and lesson/LessonPlayer
            had already recorded that decision ("THE TWO PILLS ABOVE THE STEM
            ARE GONE"); this view had not followed it and still drew a muted
            "With guides" mastery chip in that gap. The rung is not lost: it
            decides which beats the session serves and whether the how-to line
            appears, which is a behaviour rather than a label.

            THE CONTENT FACE AND THE REGULAR WEIGHT, per DESIGN-TOKENS'
            typography split and the frames' own hierarchy. Both frames set
            the stem in a REGULAR weight: it is the lightest large text on
            the frame, because the loudest thing is meant to be the chemistry
            underneath it. The previous build set it at 600, which made the
            stem the heaviest element on the screen and inverted that.

            ONE STEP DOWN ON SIZE as well (bb-h2, 20px, not bb-h1's 24px):
            a long stem at 24px ran to four lines on a phone and alone pushed
            the last option under the bottom bar. It is still the largest text
            on the screen. */}
        <div>
          {/* A missed question, back for its second go. Present from the
              first frame of the question, so it never pushes anything. */}
          {retry ? (
            <p className="bb-eyebrow mcq-retry">
              <RetryMark />
              {RETRY_LABEL}
            </p>
          ) : null}
          <h1 className="bb-h2 text-bb-foreground">{beat.prompt}</h1>
          {brief !== undefined ? <p className="mt-2 text-scale-sm text-bb-muted-foreground">{brief}</p> : null}
          {both !== null ? <p className="mt-2 text-scale-sm text-bb-muted-foreground">{PICK_BOTH_LINE}</p> : null}
          {/* THE SELECTED ATOM, on a tap-the-atom question only: "Carbon 5",
              "The OH on carbon 4". The row is always there at one height, so
              nothing moves when the first atom is tapped. The number is its
              own element keyed on its value: when the selection moves to
              another atom React swaps that element for a new one, which is
              what replays the short flip (atomPick.css). A polite status, so
              a screen reader hears each selection. */}
          {atoms !== null ? (
            <p className="atom-label" role="status" data-still={reducedMotion ? "true" : undefined}>
              {pickedLabel === null ? null : (
                <>
                  {pickedLabel.lead}
                  {pickedLabel.number === null ? null : (
                    <span key={pickedLabel.number} className="atom-label__number">
                      {pickedLabel.number}
                    </span>
                  )}
                </>
              )}
            </p>
          ) : null}
          {carbons !== null ? (
            <p className="atom-label" role="status">
              {tapped.length === 0 && !answered ? "Tap every one that fits" : carbonWords(tapped)}
            </p>
          ) : null}
          {/* THE IDLE NUDGE'S ROW. Always rendered and a fixed height, empty
              until the student has been idle, so the pictures underneath do
              not move when the words fade in. A polite status, so a screen
              reader hears the line when it arrives. After the answer the row
              stays and is empty again: no line then, and still no jump. */}
          <p className="mcq-nudge" role="status" data-shown={nudge !== null ? "true" : undefined}>
            {nudge}
          </p>
        </div>

        {/* THE VISUAL. Null only for a beat the figure table has not met, in
            which case the question falls back to its words and
            test/mcqFigures.test.ts fails; see mcqFigures.ts for why that
            fallback exists and what stops a student ever seeing it. */}
        {carbons !== null && visual !== null && visual.kind === "structure" ? (
          <CarbonPickCard
            figure={visual.figure}
            name={visual.name}
            pick={carbons}
            tapped={tapped}
            phase={answered ? "graded" : "asking"}
            onTap={tapCarbon}
            drawKey={beat.id}
            reducedMotion={reducedMotion}
          />
        ) : atoms !== null && visual !== null && visual.kind === "structure" ? (
          // TAP THE ATOM. The molecule IS the answer list: a marker on each
          // atom, in the group the option rows would have been, so there is
          // nothing under the drawing but the foot row.
          <AtomPickCard
            figure={visual.figure}
            name={visual.name}
            numbering={visual.numbering}
            choices={atoms}
            selectedId={selectedId}
            answered={answered}
            correctId={beat.correctOptionId}
            ruledOutId={ruledOut}
            onSelect={choose}
            drawKey={beat.id}
            reducedMotion={reducedMotion}
          />
        ) : drawn?.replacesVisual === true ? null : visual === null ? (
          <EnergyVisualCard beatId={beat.id} />
        ) : (
          <McqVisualCard visual={visual} drawKey={beat.id} />
        )}

        {/* A group of aria-pressed buttons rather than a radiogroup: a real
            radiogroup needs roving tabindex and arrow key handling, and this
            list is four items a student taps. Boring beats clever here.

            TWO SHAPES, AND THE CONTENT PICKS. An answer that is a molecule is
            a square card with the structure on it, two across at every width
            (option-tiles in lesson/scheme.css). An answer in words is a row.
            moleculeCards.ts decides which, never this file, and a question
            can have both: two molecules side by side, "They tie" under them.

            THE ROWS STRETCH WHILE THE QUESTION IS OPEN, which is the S3
            dead-zone carry applied to this screen: three short options and a
            screenful of empty cream become three big option cards. Once the
            answer is revealed the growth stops, because the explanation
            underneath is the thing that needs the room then.

            GROW, BUT NEVER SHRINK BELOW THE ROWS. The group is `flex-1`
            without `min-h-0`: with it, a long stem let flexbox squeeze the
            group shorter than its own rows, and the rows then drew on top
            of the tools and the report link underneath (measured at 375 by
            667 on u1-hx-dienes). Without it the column scrolls instead. */}
        {atoms !== null || carbons !== null ? null : (
          <div
            role="group"
            aria-label="Answer options"
            // The rows share the free height while the question is open; cards and chips keep their own size.
            className={`flex flex-col gap-2.5 ${answered || drawn !== null || chips ? "shrink-0" : "flex-1"}`}
            {...tapGuard}
          >
            {cardOptions.length === 0 ? null : (
              <ul className="option-tiles option-cards shrink-0" data-count={cardOptions.length}>
                {cardOptions.map((option, index) => {
                  const card = drawn!.cards[option.id]!;
                  const state = optionState(answered, cardPicked(option.id, beat.correctOptionId, both), cardPicked(option.id, selectedId, both));
                  // Letters until the answer is in, then the names: "Pick the thiol" over a card captioned
                  // "ethanethiol" was answered by reading (audit 23 Oct, top-25 #11). A question that already
                  // names the two molecules it compares may caption them from the start (moleculeCards.ts named).
                  const caption = cardCaption(card, option.text, index, drawn!.named || answered);
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        onClick={() => tapCard(option.id)}
                        aria-disabled={answered || option.id === ruledOut || undefined}
                        aria-pressed={cardPicked(option.id, selectedId, both)}
                        data-state={state}
                        data-out={option.id === ruledOut ? "true" : undefined}
                        className="option-tile"
                      >
                        <StructureFigure figure={card.figure} box={drawn!.boxes[option.id]!} className="option-tile__figure" />
                        <span className="option-tile__caption" aria-hidden>
                          {captionRuns(caption)}
                        </span>
                        {/* The answer in words, for a screen reader, even before the answer is in: without
                            it a drawing is no option at all to a student who cannot see it. */}
                        <span className="sr-only">{option.text}</span>
                        {option.id === ruledOut ? <OutMark /> : null}
                        <OptionMark state={state} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className={chips ? "number-chips shrink-0" : "contents"}>
              {wordOptions.map((option) => {
                const state = optionState(answered, option.id === beat.correctOptionId, selectedId === option.id);
                // The stretch: three short answers and a screenful of empty page become three big rows.
                const shape = chips
                  ? "number-chip"
                  : `text-scale-base font-normal ${answered || drawn !== null ? "" : "max-h-36 flex-1"}`;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => choose(option.id)}
                    aria-disabled={answered || option.id === ruledOut || undefined}
                    aria-pressed={selectedId === option.id}
                    data-state={state}
                    data-out={option.id === ruledOut ? "true" : undefined}
                    className={`option-card ${shape}`}
                  >
                    <span>{option.text.trim()}</span>
                    {option.id === ruledOut ? <OutMark /> : null}
                    <OptionMark state={state} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* THE REPORT CONTROL, MOVED OUT OF THE TOP BAR. Neither committed
            lesson frame has a flag in the header; both carry an exit, one
            progress bar and one currency count, and nothing else. The
            affordance is not cut, because a student who meets a wrong or
            unclear authored beat needs a way to say so; it moves to the foot
            of the question, where it is out of the way of the chemistry, and
            it says what it does in the coach's own words rather than in a
            bare symbol. */}
        {/* The foot row: the report link, and the two tools (periodic table,
            look up) that used to crowd the header (A2 round 6). ToolRail owns
            its own open sheet, so nothing here holds state for it. */}
        <div className="lesson-foot-row">
          <ToolRail className="lesson-tools" />
          <button type="button" onClick={onReport} aria-pressed={reported} className="lesson-report">
            <FlagMark />
            {reported ? "Flagged, thank you" : "Something wrong with this question?"}
          </button>
        </div>
      </div>

      {/* The one slot the way forward always lives in. While the question is
          open it holds the Hint key and Bloom; once an answer is tapped the
          SAME slot becomes the answer tray, green or red, with CONTINUE in the
          tray's colour (AnswerTray.tsx). Sticky as well as last in a flex
          column, so it stays put whether this sheet has a bounded height of
          its own or scrolls with the page. */}
      {reveal !== null ? (
        <AnswerTray
          tone={reveal.matchedAnswer ? "right" : "wrong"}
          title={reveal.matchedAnswer ? "Nice" : "Not quite"}
          combo={combo}
          badge={!reveal.matchedAnswer && reveal.firstMeeting ? "First tries don't count" : undefined}
          actionLabel="Continue"
          onAction={onContinue}
          mascot={
            // ONE BERRY FOR THE VERDICT. The bar berry above unmounts with
            // the action bar, and this one takes its place in the tray, so
            // the moment has one Bloom and one reaction. It mounts already
            // holding the graded face, which is what lands on the first frame.
            bloom !== undefined ? (
              <BloomVerdictBerry bloom={bloom} state={topicState} costume={costume} reducedMotion={reducedMotion} />
            ) : undefined
          }
        >
          {charred ? <p className="answer-tray__charred">{CHARRED_LINE}</p> : null}
          {modelSetId !== undefined ? (
            // Endo and exo are spatial (Unit 1 review suggestion 9): after the answer,
            // folded, so it neither gives the answer away nor adds a step.
            <details className="mb-2 rounded-xl border border-bb-border bg-bb-card p-2 text-scale-sm">
              <summary className="cursor-pointer font-semibold">Turn it in 3-D</summary>
              <Suspense fallback={null}>
                <ModelSet set={modelSetId} />
              </Suspense>
            </details>
          ) : null}
          {/* A2 round 5: the tray reads in one glance. A wrong answer leads with
              the correct answer, then why the student's own pick misses (audit 23
              Oct, section 5 #6). Why the right one is right is one tap away. */}
          {reveal.matchedAnswer ? (
            <TrayWhy lead={reveal.chosenWhy} />
          ) : (
            <>
              <TrayAnswer>{reveal.answerText}</TrayAnswer>
              <TrayWhy
                lead={reveal.answerWhy}
                yours={reveal.chosenWhy}
                ring={hint === undefined ? <BloomHintRing ringKey={hintRingKey} reducedMotion={reducedMotion} /> : undefined}
              />
            </>
          )}
        </AnswerTray>
      ) : (
        <div className="beat-action-bar foot-bleed pb-safe sticky bottom-0 shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
          {/* THE MASCOT IS ANCHORED, NOT FLOATING: he stands on the action
              row, bottom right, decoration only (no row reserved, no pointer
              events). Gone once the tray is up, one effect per moment. */}
          <span className="berry-anchor berry-anchor--bar" aria-hidden>
            <BloomStage reducedMotion={reducedMotion} thinking={idle === "thinking"}>
              <Berry
                mood={idle === "thinking" ? "thinking" : "focused"}
                state={berryState}
                costume={costume}
                working
                sizePx={68}
                reducedMotion={reducedMotion}
              />
            </BloomStage>
          </span>
          {/* The bar keeps one height with or without the Hint key, so the
              bottom of the screen does not jump when the tray arrives. */}
          {hint === undefined ? (
            (checkKey ?? <div className="min-h-13" />)
          ) : (
            <>
              {/* The nudge is a polite status, so a screen reader hears it
                  the moment Hint is pressed without losing its place. */}
              {hint.nudge !== null ? (
                <p className="mcq-hint__nudge" role="status">
                  <HintMark lit />
                  <span>{hint.nudge}</span>
                </p>
              ) : null}
              <div className="mcq-hint__row">
                {/* aria-disabled rather than disabled once used, so focus is
                    not dropped to the page when the key goes quiet. */}
                <ChipPress
                  variant="quiet"
                  block={false}
                  className="mcq-hint__key"
                  aria-label={
                    showMe
                      ? "Show me: an animation of the ring forming"
                      : hint.used
                        ? "Hint used"
                        : onLadder
                          ? "Hint: the question in other words, and one wrong option grayed out"
                          : hiddenAdvice(beat) !== null
                            ? "Hint: one line on how to think about it"
                            : "Hint: one line of help, and one wrong option grayed out"
                  }
                  aria-haspopup={showMe ? "dialog" : undefined}
                  aria-disabled={hintSpent || undefined}
                  data-used={hintSpent ? "true" : undefined}
                  data-rung={hint.rung}
                  onClick={showMe ? hint.onShowMe : hint.used ? undefined : hint.onHint}
                >
                  <HintMark lit={hint.used} />
                  {showMe ? "Show me" : hint.used ? "Used" : "Hint"}
                  <BloomHintRing ringKey={hint.ringKey} reducedMotion={reducedMotion} />
                </ChipPress>
                {checkKey}
              </div>
            </>
          )}
        </div>
      )}
      {/* On an iPad or a computer: the pen on the left edge, to write over the question (whiteboard/PenPanel.tsx). */}
      <PenEntry inkKey={beat.id} scroller={scrollRef} />
      {/* The hint animation's sheet. Always mounted beside a Hint key (shut until "Show me"), so opening it
          never remounts the question underneath. */}
      {hint === undefined || hint.onCloseAnimation === undefined ? null : (
        <HintAnimationSheet animation={answered ? null : (hint.animation ?? null)} reducedMotion={reducedMotion} onClose={hint.onCloseAnimation} />
      )}
    </div>
  );
}
