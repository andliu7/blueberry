/**
 * Write mode: see the question, type the answer, check it. Practice only.
 *
 * Checking is studyModel.answersMatch: case, spaces and punctuation are
 * forgiven, letters and locants are not. A student who wrote an accepted
 * synonym the card does not carry ("benzylic alcohol" for its own wording)
 * presses "I was right", the override flashcard apps have always offered,
 * and the round counts it.
 */

import { useState } from "react";
import { AnswerCheck } from "@/components/ui/answer-check";
import { seededShuffle } from "@/lib/helpers";
import { Berry } from "../../mascot/Berry";
import { noteCardWorked } from "../../cards/cardLog";
import type { Card } from "../../cards/types";
import { AnswerSide, QuestionSide, type OnInfo } from "./CardSides";
import { answerFor, isReversed, type AnswerWith } from "./learnModel";
import { answersMatch } from "./studyModel";

export function WriteMode({
  cards,
  reducedMotion,
  onInfo,
  answerWith = "definition",
}: {
  readonly cards: readonly Card[];
  readonly reducedMotion: boolean;
  /** Opens a glossary entry from an info icon on the question or the shown answer. */
  readonly onInfo?: OnInfo;
  /** The deck's answer-with setting (learnModel.ts): "term" turns plain cards round. */
  readonly answerWith?: AnswerWith;
}) {
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  // useState with a function computes the order once per round, not per keystroke.
  const [order, setOrder] = useState(() => seededShuffle(cards, seed));
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<"right" | "wrong" | null>(null);
  const [right, setRight] = useState(0);

  const restart = () => {
    const next = seed + 1;
    setSeed(next);
    setOrder(seededShuffle(cards, next));
    setIndex(0);
    setTyped("");
    setResult(null);
    setRight(0);
  };

  if (cards.length === 0) return <p className="ct-empty">This deck has no cards yet.</p>;

  if (index >= order.length) {
    const score = Math.round((right / order.length) * 100);
    return (
      <section className="ct-panel ct-done" aria-label="Write results">
        <Berry mood={score >= 70 ? "cheer" : "curious"} behaviour={score >= 70 ? "celebrate" : "idle"} sizePx={88} reducedMotion={reducedMotion} />
        <h2 className="ct-done__title">{right === order.length ? `All ${order.length} right.` : `${right} of ${order.length} right.`}</h2>
        <p className="ct-done__note">Practice only. Your review schedule stays as it is.</p>
        <button type="button" className="ct-btn" onClick={restart}>
          Write again
        </button>
      </section>
    );
  }

  const card = order[index]!;
  const isReaction = card.reaction !== undefined || card.sides !== undefined;
  const reversed = isReversed(card, answerWith);
  const answerOf = answerFor(answerWith);

  const show = (outcome: "right" | "wrong") => {
    noteCardWorked("write", card.id);
    setResult(outcome);
  };

  const check = () => {
    if (typed.trim().length === 0) return;
    const ok = answersMatch(typed, card, answerOf);
    show(ok ? "right" : "wrong");
    if (ok) setRight((value) => value + 1);
  };

  const next = () => {
    setIndex((value) => value + 1);
    setTyped("");
    setResult(null);
  };

  return (
    <section className="ct-panel" aria-label="Write">
      <div className="ct-qhead">
        <span className="ct-qcount">
          Card {index + 1} of {order.length}
        </span>
        <span className="ct-qnote">{right} right so far</span>
      </div>
      <div className="ct-qbar" aria-hidden="true">
        <span style={{ width: `${(index / order.length) * 100}%` }} />
      </div>
      <div className="ct-qcard">
        <QuestionSide card={card} size="big" reversed={reversed} onInfo={onInfo} />
      </div>
      {/* A form so Enter checks the answer, the way any text box submits. */}
      <form
        className="ct-write"
        onSubmit={(event) => {
          event.preventDefault();
          if (result === null) check();
          else next();
        }}
      >
        <label className="ct-ask" htmlFor="ct-write-input">
          {isReaction ? "Name the product" : reversed ? "Type the term" : "Type the answer"}
        </label>
        <p id="ct-write-note" className="sr-only">
          Capitals, spaces and punctuation do not matter.
        </p>
        <input
          id="ct-write-input"
          className="ct-input"
          data-state={result ?? ""}
          value={typed}
          readOnly={result !== null}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          onChange={(event) => setTyped(event.target.value)}
          aria-describedby="ct-write-note"
        />
        {/* Before the check the two buttons sit in the page, right under the
            box: a sticky tray there rode up over the input on a phone. */}
        {result === null ? (
          <div className="ct-write__actions">
            <button type="button" className="ct-btn ct-btn--ghost" onClick={() => show("wrong")}>
              I don't know
            </button>
            <button type="submit" className="ct-btn" disabled={typed.trim().length === 0}>
              Check
            </button>
          </div>
        ) : (
          <div className={`ct-tray ${result === "right" ? "ct-tray--right" : "ct-tray--wrong"}`} role={result === "right" ? "status" : "alert"}>
              {result === "right" && <AnswerCheck />}
              <div className="ct-tray__text">
                <span className="ct-tray__title">{result === "right" ? "Right." : "Not quite. The answer:"}</span>
                {result === "wrong" && (
                  <div className="ct-tray__answer">
                    <AnswerSide card={card} size="small" reversed={reversed} onInfo={onInfo} />
                    <span className="sr-only">{answerOf(card)}</span>
                  </div>
                )}
                {result === "wrong" && typed.trim().length > 0 && (
                  <p className="ct-lsaid ct-lsaid--inline">
                    <span>You said</span> {typed.trim()}
                  </p>
                )}
              </div>
              <div className="ct-tray__actions">
                {result === "wrong" && typed.trim().length > 0 && (
                  <button
                    type="button"
                    className="ct-btn ct-btn--ghost"
                    onClick={() => {
                      setRight((value) => value + 1);
                      next();
                    }}
                  >
                    I was right
                  </button>
                )}
                <button type="submit" className={`ct-btn ${result === "right" ? "ct-btn--good" : ""}`} autoFocus>
                  Continue
                </button>
              </div>
          </div>
        )}
      </form>
    </section>
  );
}
