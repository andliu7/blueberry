/**
 * Learn: the adaptive mode (gauntlet 1 Dec 2026, piece G). The ladder, rounds
 * and the once-a-day schedule credit are learnModel.ts; this file draws them.
 *
 *   Flashcard  the question, Show answer, then "Still learning" or "I knew it"
 *   Choose     four options: RDKit drawings for a reaction card (predict.ts,
 *              names withheld until the pick), other cards' answers otherwise
 *   Write      type it; a miss shows "You said" beside the right answer, and
 *              "I was right" covers a synonym the card does not carry
 *
 * Right climbs a rung, a miss steps down one, right on Write is got it. A round
 * is ROUND_SIZE cards with a counter and a bar; its end card shows the ring of
 * how much is got and two next steps, the way flashcard apps end a round.
 *
 * Nothing here writes chemistry: every option and answer is already on a card
 * or in the RDKit distractor set.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@/lib/helpers";
import { AnswerCheck } from "@/components/ui/answer-check";
import { REACTIONS } from "../../../data/reactions";
import { Berry } from "../../mascot/Berry";
import { noteCardWorked } from "../../cards/cardLog";
import { SectionFigure } from "../../cards/sections/SectionFigure";
import type { Card, DeckSnapshot } from "../../cards/types";
import { Drawing } from "../../cards/ui/CardFace";
import { playCorrect } from "../../sound/gameSound";
import { AnswerSide, QuestionSide, type OnInfo } from "./CardSides";
import { choicesFor, missReason, type ChoiceContext, type ChoiceSet } from "./choiceModel";
import {
  answerFor,
  isReversed,
  ladderPercent,
  learnStep,
  learnTally,
  nextRound,
  readLearnProgress,
  RUNG_LABELS,
  RUNG_ORDER,
  rungsFor,
  seedProgress,
  writeLearnProgress,
  type AnswerWith,
  type LearnCard,
  type LearnProgress,
  type LearnRung,
} from "./learnModel";
import { answersMatch } from "./studyModel";
import { useSectionSmiles } from "./useSectionSmiles";

/** The options a card's Choose rung offers, or null when it has none (choiceModel.ts). */
function optionsFor(card: Card, deck: readonly Card[], answerWith: AnswerWith, seed: number, ctx: ChoiceContext): ChoiceSet | null {
  return choicesFor(card, deck, answerWith, `learn${seed}`, ctx);
}

/** One drawn or figured option, or its words. Names stay hidden until the pick: they would answer the question. */
export function OptionFace({ set, option, index, answered }: { readonly set: ChoiceSet; readonly option: ChoiceSet["options"][number]; readonly index: number; readonly answered: boolean }) {
  if (set.kind === "text") return <span className="ct-option__label">{option.label}</span>;
  return (
    <>
      {set.kind === "figure" && option.figureCard !== undefined ? (
        // Hidden from screen readers: the figure's own label names the molecule, which would answer the question.
        <span className="ct-option__fig" aria-hidden="true">
          <SectionFigure card={option.figureCard} side="back" size="small" />
        </span>
      ) : (
        <Drawing light={option.light} dark={option.dark} alt={answered ? option.label : `Option ${index + 1}`} className="ct-option__art" />
      )}
      <span className="ct-option__label">{answered ? option.label : `Option ${index + 1}`}</span>
    </>
  );
}

type Feedback = {
  readonly right: boolean;
  readonly rung: LearnRung;
  readonly gotIt: boolean;
  readonly next: LearnRung;
  /** The card's ladder state before this answer, so "I was right" can replay it as right. */
  readonly before: LearnCard;
} | null;

export interface LearnModeProps {
  readonly deckId: string;
  /** The cards this run studies (the whole deck, a bucket, or the starred ones). */
  readonly cards: readonly Card[];
  /** Every card in the deck: wrong options come from here. */
  readonly deckCards: readonly Card[];
  readonly snapshot: DeckSnapshot;
  readonly answerWith: AnswerWith;
  /** "All cards", "New", "Starred": names the run in its header. */
  readonly scopeLabel: string;
  readonly reducedMotion: boolean;
  readonly onInfo?: OnInfo;
  /** A card reached got it. The deck page sends it to learnModel.creditLearn. */
  readonly onGotIt: (card: Card) => void;
  /** "Practice with questions": opens Test. */
  readonly onPractice: () => void;
}

export function LearnMode(props: LearnModeProps) {
  // Section cards need their SMILES before Choose can drop a starting material.
  const sectionSmiles = useSectionSmiles(props.deckCards);
  const ctx = useMemo<ChoiceContext | null>(() => (sectionSmiles === undefined ? null : { reactions: REACTIONS, sectionSmiles }), [sectionSmiles]);
  if (ctx === null) {
    return (
      <section className="ct-panel ct-learn2" aria-label="Learn">
        <p className="ct-empty" role="status">
          Getting the drawings ready
        </p>
      </section>
    );
  }
  return <LearnRun {...props} ctx={ctx} />;
}

function LearnRun({ deckId, cards, deckCards, snapshot, answerWith, scopeLabel, reducedMotion, onInfo, onGotIt, onPractice, ctx }: LearnModeProps & { readonly ctx: ChoiceContext }) {
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const ids = useMemo(() => cards.map((card) => card.id), [cards]);
  // Whether a card has a Choose rung does not depend on the round's seed.
  const canPick = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const card of cards) map.set(card.id, optionsFor(card, deckCards, answerWith, 1, ctx) !== null);
    return map;
  }, [cards, deckCards, answerWith, ctx]);
  const pickable = (card: Card) => canPick.get(card.id) === true;

  // Read once: stored progress for this deck, any card missing started from the scheduler.
  const [progress, setProgress] = useState<LearnProgress>(() => seedProgress(cards, readLearnProgress(deckId), snapshot, new Date(), pickable));
  const [round, setRound] = useState<readonly string[]>(() => nextRound(ids, progress, seed));
  const [roundNo, setRoundNo] = useState(1);
  const [index, setIndex] = useState(0);
  const [roundRight, setRoundRight] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);

  // The latest progress for the save effect, written whenever it changes.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    writeLearnProgress(deckId, progress);
  }, [deckId, progress]);

  const tally = learnTally(ids, progress);
  const cardId = round[index];
  const card = cardId === undefined ? undefined : byId.get(cardId);
  const entry = card === undefined ? undefined : progress[card.id];
  // While the tray is up the question stays on the rung it was asked at; the
  // card's new rung shows the next time it comes round.
  const rung: LearnRung =
    feedback !== null ? feedback.rung : entry === undefined || card === undefined ? "flash" : entry.rung === "pick" && !pickable(card) ? "flash" : entry.rung;
  const reversed = card !== undefined && isReversed(card, answerWith);
  const options = useMemo(
    () => (card === undefined || rung !== "pick" ? null : optionsFor(card, deckCards, answerWith, seed + index, ctx)),
    [card, rung, deckCards, answerWith, seed, index, ctx],
  );

  const resetQuestion = () => {
    setFlipped(false);
    setPicked(null);
    setTyped("");
    setFeedback(null);
  };

  const answer = (right: boolean, showTray: boolean) => {
    if (card === undefined || entry === undefined) return;
    noteCardWorked("learn", card.id);
    const next = learnStep(entry, right, pickable(card));
    setProgress((current) => ({ ...current, [card.id]: next }));
    if (right) setRoundRight((value) => value + 1);
    if (next.gotIt && !entry.gotIt) onGotIt(card);
    if (showTray) setFeedback({ right, rung, gotIt: next.gotIt, next: next.rung, before: entry });
    else advance();
  };

  const advance = () => {
    resetQuestion();
    setIndex((value) => value + 1);
  };

  const keepGoing = () => {
    const nextSeed = seed + 31;
    setSeed(nextSeed);
    setRound(nextRound(ids, progress, nextSeed));
    setRoundNo((value) => value + 1);
    setIndex(0);
    setRoundRight(0);
    resetQuestion();
  };

  const startOver = () => {
    const cleared: Record<string, LearnProgress[string]> = { ...progress };
    for (const id of ids) delete cleared[id];
    const fresh = seedProgress(cards, cleared, snapshot, new Date(), pickable);
    setProgress(fresh);
    const nextSeed = seed + 17;
    setSeed(nextSeed);
    setRound(nextRound(ids, fresh, nextSeed));
    setRoundNo(1);
    setIndex(0);
    setRoundRight(0);
    resetQuestion();
  };

  if (cards.length === 0) {
    return <p className="ct-empty">No cards here yet.</p>;
  }

  // The round is over (or there was nothing left to ask): the end card.
  if (card === undefined || entry === undefined) {
    const done = tally.left === 0;
    const asked = round.length;
    const back = Math.max(0, asked - roundRight);
    // The ring is the ladder, the headline is the round: "6 of 6 right" moves
    // every card up a step, so the ring moves with it (it used to read 0%).
    const climbed = ladderPercent(ids, progress, (id) => canPick.get(id) === true);
    return (
      <section className="ct-panel ct-done ct-lend" aria-label="Round finished">
        <Berry mood={done ? "cheer" : "curious"} behaviour={done && !reducedMotion ? "celebrate" : "idle"} sizePx={72} reducedMotion={reducedMotion} />
        <h2 className="ct-done__title">
          {done ? `You got all ${plural(tally.total, "card", "cards")}.` : asked > 0 ? `Round ${roundNo}: ${roundRight} of ${asked} right.` : "Ready when you are."}
        </h2>
        <div className="ct-lend__row">
          <LearnRing percent={climbed} />
          <ul className="ct-lend__stats">
            {asked > 0 && !done && (
              <li>
                <span className="ct-lend__dot ct-lend__dot--up" aria-hidden="true" />
                Moved up a step <strong>{roundRight}</strong>
              </li>
            )}
            {asked > 0 && !done && back > 0 && (
              <li>
                <span className="ct-lend__dot ct-lend__dot--back" aria-hidden="true" />
                Stepped back <strong>{back}</strong>
              </li>
            )}
            <li>
              <span className="ct-lend__dot ct-lend__dot--known" aria-hidden="true" />
              Got it <strong>{tally.gotIt}</strong>
            </li>
            {!done && (
              <li>
                <span className="ct-lend__dot ct-lend__dot--left" aria-hidden="true" />
                Still climbing <strong>{tally.left}</strong>
              </li>
            )}
          </ul>
        </div>
        <p className="ct-done__note">{done ? "Got it on a card counts as Good in your review schedule, once a day." : "Each card climbs Flashcard, Choose, Write. Write it right and the card is got."}</p>
        <div className="ct-done__actions">
          {done ? (
            <>
              <button type="button" className="ct-btn ct-btn--outline" onClick={startOver}>
                Start over
              </button>
              <button type="button" className="ct-btn" onClick={onPractice}>
                Practice with questions
              </button>
            </>
          ) : (
            <>
              <button type="button" className="ct-btn ct-btn--outline" onClick={onPractice}>
                Practice with questions
              </button>
              <button type="button" className="ct-btn" autoFocus onClick={keepGoing}>
                {`Keep going on ${tally.left}`}
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  const rungs = rungsFor(pickable(card));
  const pickedOption = options?.options.find((option) => option.key === picked);
  const answerWords = answerFor(answerWith)(card);
  const whyLine = feedback === null || feedback.right ? null : feedback.rung === "pick" ? (pickedOption?.why ?? null) : missReason(card, reversed);

  return (
    <section className="ct-panel ct-learn2" aria-label="Learn">
      <div className="ct-qhead">
        <span className="ct-qcount">
          {scopeLabel} · Round {roundNo}
        </span>
        <span className="ct-qnote ct-lcount" aria-live="polite">
          {index + 1} / {round.length}
        </span>
      </div>
      <div className="ct-qbar" aria-hidden="true">
        <span style={{ width: `${(index / round.length) * 100}%` }} />
      </div>

      {/* Where this card stands on the ladder: one pip per rung it can climb. */}
      <div className="ct-rung" data-rung={rung}>
        <span className="ct-rung__pips" aria-hidden="true">
          {RUNG_ORDER.filter((r) => rungs.includes(r)).map((r) => (
            <span key={r} className="ct-rung__pip" data-on={rungs.indexOf(r) <= rungs.indexOf(rung)} />
          ))}
        </span>
        <span className="ct-rung__label">{RUNG_LABELS[rung]}</span>
        <span className="sr-only">{`Step ${rungs.indexOf(rung) + 1} of ${rungs.length}`}</span>
      </div>

      <div className="ct-qcard">
        <QuestionSide card={card} size="big" reversed={reversed} onInfo={onInfo} />
        {rung === "flash" && flipped && (
          <div className="ct-lreveal">
            <span className="ct-face__eyebrow">Answer</span>
            <AnswerSide card={card} size="big" reversed={reversed} onInfo={onInfo} />
          </div>
        )}
      </div>

      {rung === "flash" &&
        (flipped ? (
          <div className="ct-write__actions">
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => answer(false, false)}>
              Still learning
            </button>
            <button type="button" className="ct-btn" autoFocus onClick={() => answer(true, false)}>
              I knew it
            </button>
          </div>
        ) : (
          <div className="ct-write__actions">
            <button type="button" className="ct-btn" autoFocus onClick={() => setFlipped(true)}>
              Show answer
            </button>
          </div>
        ))}

      {rung === "pick" && options !== null && (
        <>
          <p className="ct-ask">{options.kind !== "text" ? "Pick the product." : reversed ? "Pick the term that fits." : "Pick the answer."}</p>
          <div className={`ct-options ${options.kind !== "text" ? "ct-options--drawn" : ""}`} role="group" aria-label="Options">
            {options.options.map((option, optionIndex) => {
              const answered = picked !== null;
              const state = !answered ? "" : option.correct ? "correct" : option.key === picked ? "wrong" : "dim";
              return (
                <button
                  key={option.key}
                  type="button"
                  className="ct-option"
                  data-state={state}
                  aria-disabled={answered}
                  onClick={() => {
                    if (answered) return;
                    setPicked(option.key);
                    if (option.correct) playCorrect();
                    answer(option.correct, true);
                  }}
                >
                  <span className="ct-option__num" aria-hidden="true">
                    {optionIndex + 1}
                  </span>
                  <OptionFace set={options} option={option} index={optionIndex} answered={answered} />
                </button>
              );
            })}
          </div>
        </>
      )}

      {rung === "write" && (
        <form
          className="ct-write"
          onSubmit={(event) => {
            event.preventDefault();
            if (feedback !== null) advance();
            else if (typed.trim().length > 0) answer(answersMatch(typed, card, answerFor(answerWith)), true);
          }}
        >
          <label className="ct-ask" htmlFor="ct-learn-input">
            {card.reaction !== undefined || card.sides !== undefined ? "Name the product" : reversed ? "Type the term" : "Type the answer"}
          </label>
          <input
            id="ct-learn-input"
            className="ct-input"
            data-state={feedback === null ? "" : feedback.right ? "right" : "wrong"}
            value={typed}
            readOnly={feedback !== null}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            autoFocus
            onChange={(event) => setTyped(event.target.value)}
          />
          {feedback === null && (
            <div className="ct-write__actions">
              <button type="button" className="ct-btn ct-btn--ghost" onClick={() => answer(false, true)}>
                I don't know
              </button>
              <button type="submit" className="ct-btn" disabled={typed.trim().length === 0}>
                Check
              </button>
            </div>
          )}
        </form>
      )}

      {feedback !== null && (
        <div className={`ct-tray ${feedback.right ? "ct-tray--right" : "ct-tray--wrong"}`} role={feedback.right ? "status" : "alert"}>
          {/* Only for an answer the app graded: "I knew it" is the student's own word. */}
          {feedback.right && feedback.rung !== "flash" && <AnswerCheck />}
          <div className="ct-tray__text">
            <span className="ct-tray__title">{feedback.gotIt ? "Got it." : feedback.right ? "Right." : "Not quite."}</span>
            {feedback.rung === "write" && !feedback.right && (
              <dl className="ct-lsaid">
                <dt>Correct answer</dt>
                <dd>{answerWords}</dd>
                {typed.trim().length > 0 && (
                  <>
                    <dt>You said</dt>
                    <dd>{typed.trim()}</dd>
                  </>
                )}
              </dl>
            )}
            {/* Why, in one line from the card's own data (choiceModel.ts): what the pick was, or what the card runs. */}
            {!feedback.right && whyLine !== null && <span className="ct-tray__why">{whyLine}</span>}
            {feedback.rung === "pick" && !feedback.right && pickedOption !== undefined && (
              <span className="ct-tray__body">The answer: {answerWords}</span>
            )}
            <span className="ct-tray__body">
              {feedback.gotIt
                ? "This card is done for this run."
                : feedback.right
                  ? feedback.next === "write"
                    ? "Next time you write it."
                    : "Next time you choose it."
                  : "It comes back one step easier."}
            </span>
          </div>
          <div className="ct-tray__actions">
            {feedback.rung === "write" && !feedback.right && typed.trim().length > 0 && (
              <button
                type="button"
                className="ct-btn ct-btn--ghost"
                onClick={() => {
                  // The override: undo the miss and count it right.
                  const before = feedback.before;
                  const next = learnStep(before, true, pickable(card));
                  setProgress((current) => ({ ...current, [card.id]: next }));
                  setRoundRight((value) => value + 1);
                  if (next.gotIt && !before.gotIt) onGotIt(card);
                  advance();
                }}
              >
                I was right
              </button>
            )}
            <button type="button" className={`ct-btn ${feedback.right ? "ct-btn--good" : ""}`} autoFocus onClick={advance}>
              Continue
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** The end card's ring: how far up the ladder the run's cards are (ladderPercent), never "cards got". */
function LearnRing({ percent }: { readonly percent: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="ct-lring" role="img" aria-label={`${percent} percent of the way up the ladder`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="ct-ring__track" cx="32" cy="32" r={r} />
        {/* No fill at 0: a round cap on a zero-length stroke still draws a dot. */}
        {percent > 0 && <circle className="ct-ring__fill" cx="32" cy="32" r={r} strokeDasharray={`${(percent / 100) * c} ${c}`} transform="rotate(-90 32 32)" />}
      </svg>
      <span className="ct-lring__num">{percent}%</span>
    </div>
  );
}
