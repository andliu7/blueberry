/**
 * ASK BLUEBERRY, at the foot of a unit guide (owner, 29 Dec 2026: "they may not
 * remember things like what does trace mean?").
 *
 * Two parts: ready questions for the unit, each unfolding a written answer, and
 * a box that looks a word up in the glossary. It is not a live AI and it says
 * so. Any unit with questions in ask/index.ts gets it.
 */
import { lazy, Suspense, useId, useState, type FormEvent, type ReactNode } from "react";

import { Press } from "../../app/ui/Press";
import { questionsFor } from "./index";
import "./guideAsk.css";

// lazy() loads the file on first use, so the glossary's drawings wait for the first search.
const Found = lazy(() => import("./Found"));

export function GuideAsk({
  unitId,
  titleOf,
  drawing,
}: {
  readonly unitId: string;
  /** A lesson's title, by its node id. */
  readonly titleOf: (node: string) => string;
  /** Draws one of the guide's own small drawings. */
  readonly drawing: (node: string, draw: string) => ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState("");
  const sets = questionsFor(unitId);
  if (sets.length === 0) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAsked(draft.trim());
  };

  return (
    <section className="ug-ask" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="ug-stage__title ug-ask__h">
        Ask Blueberry
      </h2>
      <p className="ug-ask__what">Answers we wrote ahead of time, plus the glossary. This is not a live AI.</p>

      {sets.map((set) => (
        <div key={set.node} className="ug-ask__set">
          <h3 className="ug-ask__lesson">{titleOf(set.node)}</h3>
          <ul className="ug-ask__list">
            {set.questions.map((question) => {
              const isOpen = open === question.id;
              return (
                <li key={question.id}>
                  <button type="button" className="ug-ask__q" aria-expanded={isOpen} aria-controls={`${id}-${question.id}`} onClick={() => setOpen(isOpen ? null : question.id)}>
                    <span>{question.ask}</span>
                    <svg viewBox="0 0 24 24" aria-hidden>
                      <path d="M6 9.5 12 15.5 18 9.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <div id={`${id}-${question.id}`} className="ug-ask__a" hidden={!isOpen}>
                    <p>{question.answer}</p>
                    {isOpen && question.draw !== undefined ? drawing(set.node, question.draw) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <form className="ug-ask__form" onSubmit={submit}>
        <label htmlFor={`${id}-word`}>Look up a word or a reagent</label>
        <div className="ug-ask__row">
          <input id={`${id}-word`} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="trace" autoComplete="off" enterKeyHint="search" maxLength={80} />
          <Press type="submit" variant="secondary" size="sm" disabled={draft.trim() === ""}>
            Look up
          </Press>
        </div>
      </form>
      <div className="ug-ask__found" aria-live="polite">
        {asked === "" ? null : (
          <Suspense fallback={<p className="ug-ask__miss">Looking it up</p>}>
            <Found question={asked} />
          </Suspense>
        )}
      </div>
    </section>
  );
}
