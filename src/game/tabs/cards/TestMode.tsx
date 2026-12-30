/**
 * Test mode: one question per card, pick the answer, see right or wrong at
 * once, a score at the end. Practice only: the schedule never hears of it.
 *
 * WHERE THE OPTIONS COME FROM. A reaction card with a drawn distractor set
 * (predict.ts, derived by RDKit in scripts/build_card_distractors.py) asks
 * "which product?" over three drawings. Any other card gets text options:
 * its own answer and other cards' answers from the same deck
 * (studyModel.textChoices). A card that has neither (a one-card deck) is
 * left out of the test, and the screen says how many were.
 *
 * NO LAYOUT SHIFT. The feedback tray comes in below the options, where the
 * practice note was, so picking an answer never moves them. The tray sticks
 * to the bottom of the screen only once it holds Continue: a sticky box with
 * nothing to press used to sit on top of option 1 on a phone.
 */

import { useMemo, useState } from "react";
import { seededShuffle, plural } from "@/lib/helpers";
import { AnswerCheck } from "@/components/ui/answer-check";
import { REACTIONS } from "../../../data/reactions";
import { Berry } from "../../mascot/Berry";
import { noteCardWorked } from "../../cards/cardLog";
import type { Card } from "../../cards/types";
import { playCorrect } from "../../sound/gameSound";
import { QuestionSide, type OnInfo } from "./CardSides";
import { choicesFor, type ChoiceContext, type ChoiceSet } from "./choiceModel";
import { answerFor, isReversed, type AnswerWith } from "./learnModel";
import { OptionFace } from "./LearnMode";
import { useSectionSmiles } from "./useSectionSmiles";

type Option = ChoiceSet["options"][number];

interface Question {
  readonly card: Card;
  readonly set: ChoiceSet;
}

function buildQuestions(cards: readonly Card[], seed: number, answerWith: AnswerWith, ctx: ChoiceContext): readonly Question[] {
  const out: Question[] = [];
  for (const card of seededShuffle(cards, seed)) {
    const set = choicesFor(card, cards, answerWith, String(seed), ctx);
    if (set !== null) out.push({ card, set });
  }
  return out;
}

interface TestModeProps {
  readonly cards: readonly Card[];
  readonly reducedMotion: boolean;
  /** Opens a glossary entry from an info icon on the question (never on the options). */
  readonly onInfo?: OnInfo;
  /** Stars the cards missed this round, so Flashcards can drill just those. */
  readonly onStarMissed: (cardIds: readonly string[]) => void;
  /** The deck's answer-with setting (learnModel.ts): "term" turns plain cards round. */
  readonly answerWith?: AnswerWith;
}

export function TestMode(props: TestModeProps) {
  // Section cards need their SMILES before an option can be checked against the start.
  const sectionSmiles = useSectionSmiles(props.cards);
  const ctx = useMemo<ChoiceContext | null>(() => (sectionSmiles === undefined ? null : { reactions: REACTIONS, sectionSmiles }), [sectionSmiles]);
  if (ctx === null) {
    return (
      <section className="ct-panel" aria-label="Test">
        <p className="ct-empty" role="status">
          Getting the drawings ready
        </p>
      </section>
    );
  }
  return <TestRun {...props} ctx={ctx} />;
}

function TestRun({ cards, reducedMotion, onInfo, onStarMissed, answerWith = "definition", ctx }: TestModeProps & { readonly ctx: ChoiceContext }) {
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const questions = useMemo(() => buildQuestions(cards, seed, answerWith, ctx), [cards, seed, answerWith, ctx]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [missed, setMissed] = useState<readonly string[]>([]);
  const [right, setRight] = useState(0);
  const [starred, setStarred] = useState(false);

  const restart = () => {
    setSeed((value) => value + 1);
    setIndex(0);
    setPicked(null);
    setMissed([]);
    setRight(0);
    setStarred(false);
  };

  if (questions.length === 0) {
    return <p className="ct-empty">A test needs two cards with different answers. This deck does not have them yet.</p>;
  }

  if (index >= questions.length) {
    const score = Math.round((right / questions.length) * 100);
    return (
      <section className="ct-panel ct-done" aria-label="Test results">
        <Berry mood={score >= 70 ? "cheer" : "curious"} behaviour={score >= 70 ? "celebrate" : "idle"} sizePx={88} reducedMotion={reducedMotion} />
        {/* The title is the score, so the words always agree with the number. */}
        <h2 className="ct-done__title">
          {right === questions.length ? `All ${questions.length} right.` : `${right} of ${questions.length} right.`}
        </h2>
        <p className="ct-done__note">
          {missed.length === 0
            ? "Practice only. Your review schedule stays as it is."
            : starred
              ? "Starred. Flashcards can now show only those."
              : "Star the ones you missed and Flashcards can show only those."}
        </p>
        <div className="ct-done__actions">
          {missed.length > 0 && (
            <button
              type="button"
              className="ct-btn ct-btn--outline"
              disabled={starred}
              onClick={() => {
                onStarMissed(missed);
                setStarred(true);
              }}
            >
              {starred ? `Starred ${missed.length}` : `Star the ${missed.length} I missed`}
            </button>
          )}
          <button type="button" className="ct-btn" onClick={restart}>
            New test
          </button>
        </div>
      </section>
    );
  }

  const question = questions[index]!;
  const answered = picked !== null;
  const pickedOption = question.set.options.find((option) => option.key === picked);
  const wasRight = pickedOption?.correct === true;
  const drawn = question.set.kind !== "text";
  const skipped = cards.length - questions.length;

  const pick = (option: Option) => {
    if (answered) return;
    setPicked(option.key);
    noteCardWorked("test", question.card.id);
    if (option.correct) {
      setRight((value) => value + 1);
      // The chime lands with the green option. Silent when sound is off.
      playCorrect();
    } else setMissed((list) => [...list, question.card.id]);
  };

  return (
    <section className="ct-panel" aria-label="Test">
      <div className="ct-qhead">
        <span className="ct-qcount">
          Question {index + 1} of {questions.length}
        </span>
        {skipped > 0 && <span className="ct-qnote">{plural(skipped, "card", "cards")} left out: no options to offer</span>}
      </div>
      <div className="ct-qbar" aria-hidden="true">
        <span style={{ width: `${(index / questions.length) * 100}%` }} />
      </div>
      <div className="ct-qcard">
        <QuestionSide card={question.card} size="big" reversed={isReversed(question.card, answerWith)} onInfo={onInfo} />
      </div>
      <p className="ct-ask">{drawn ? "Pick the product." : "Pick the answer."}</p>
      <div className={`ct-options ${drawn ? "ct-options--drawn" : ""}`} role="group" aria-label="Options">
        {question.set.options.map((option, optionIndex) => {
          const state = !answered ? "" : option.correct ? "correct" : option.key === picked ? "wrong" : "dim";
          return (
            <button
              key={option.key}
              type="button"
              className="ct-option"
              data-state={state}
              aria-disabled={answered}
              onClick={() => pick(option)}
            >
              <span className="ct-option__num" aria-hidden="true">
                {optionIndex + 1}
              </span>
              <OptionFace set={question.set} option={option} index={optionIndex} answered={answered} />
            </button>
          );
        })}
      </div>
      {answered ? (
        <div className={`ct-tray ${wasRight ? "ct-tray--right" : "ct-tray--wrong"}`} role={wasRight ? "status" : "alert"}>
          {wasRight && <AnswerCheck />}
          <div className="ct-tray__text">
            <span className="ct-tray__title">{wasRight ? "Right." : "Not quite."}</span>
            {!wasRight && pickedOption?.why != null && <span className="ct-tray__why">{pickedOption.why}</span>}
            {!wasRight && <span className="ct-tray__body">The answer: {answerFor(answerWith)(question.card)}</span>}
          </div>
          <button
            type="button"
            className={`ct-btn ${wasRight ? "ct-btn--good" : ""}`}
            autoFocus
            onClick={() => {
              setIndex((value) => value + 1);
              setPicked(null);
            }}
          >
            {index + 1 === questions.length ? "See results" : "Continue"}
          </button>
        </div>
      ) : (
        <p className="ct-practice-note">Practice only. Your review schedule stays as it is.</p>
      )}
    </section>
  );
}
