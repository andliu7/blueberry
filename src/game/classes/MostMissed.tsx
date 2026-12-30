/**
 * "Most missed" on a teacher's class page (plan part 6, 29 Dec 2026): the few questions and arrows the class gets
 * wrong most, and the wrong choice behind each. First tries only, counts only, never a name, and nothing until five
 * students have tried it. The server holds those rules (class_most_missed); readMissed holds them again.
 */

import { lazy, Suspense, useEffect, useState } from "react";
import { Press } from "../app/ui/Press";
import { classroomsClient, MISSED_MIN_STUDENTS, type MissedItem, type Why } from "./client";
import type { MissedWords } from "./missedWords";
import { WHY_NOTE } from "./model";
import { Sheet } from "./Sheet";

const MissedPicture = lazy(() => import("./MissedPicture"));

interface MissedRow {
  readonly item: MissedItem;
  readonly words: MissedWords;
}
type State = { readonly rows: readonly MissedRow[] | null; readonly why: Why | null };

async function load(classId: string): Promise<State> {
  const result = await (await classroomsClient()).mostMissed(classId);
  if (!result.ok) return { rows: null, why: result.why };
  if (result.value.length === 0) return { rows: [], why: null };
  try {
    const { missedWords } = await import("./missedWords");
    return { rows: result.value.flatMap((item) => { const words = missedWords(item); return words === null ? [] : [{ item, words }]; }), why: null };
  } catch {
    // The words did not download.
    return { rows: null, why: "failed" };
  }
}

export function MostMissed({ classId }: { readonly classId: string }) {
  const [state, setState] = useState<State | null>(null);
  const [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<MissedRow | null>(null);
  useEffect(() => {
    let live = true;
    void load(classId).then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, [classId, turn]);

  // Classrooms can be live before this report's own migration is. Until then the page simply does not have it.
  if (state?.why === "not_ready") return null;
  return (
    <section className="cls-card" aria-labelledby="cls-missed-title" aria-busy={state === null}>
      <h2 id="cls-missed-title" className="cls-heading">Most missed</h2>
      {state === null ? <p className="bb-loading cls-line" role="status">Loading</p> : state.rows === null ? (
        <>
          <p className="cls-line">{WHY_NOTE[state.why ?? "failed"]}</p>
          <div className="cls-buttons"><Press variant="secondary" onClick={() => { setState(null); setTurn((n) => n + 1); }}>Try again</Press></div>
        </>
      ) : state.rows.length === 0 ? (
        <p className="cls-line">Nothing yet. A question shows here once {MISSED_MIN_STUDENTS} students have tried it and more than one got it wrong.</p>
      ) : (
        <>
          <p className="cls-line">First tries only. No names. A question needs {MISSED_MIN_STUDENTS} students before it shows.</p>
          <ol className="cls-list">
            {state.rows.map((row) => (
              <li key={`${row.item.kind} ${row.item.itemId}`}>
                <button type="button" className="cls-missed press" onClick={() => setOpen(row)}>
                  <span className="cls-row-main">
                    <span className="cls-row-title">{row.words.title}</span>
                    {row.words.from === null ? null : <span className="cls-row-line">{row.words.from}</span>}
                    <span className="cls-row-line">{row.words.wrong[0] === undefined ? "No one mistake stands out." : <>Most common mistake: <b>{row.words.wrong[0].text}</b></>}</span>
                    <span className="cls-missed-count">{row.item.missed} of {row.item.tried} missed it</span>
                  </span>
                  <span className="cls-chevron" aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {open === null ? null : <MissedSheet row={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

function MissedSheet({ row: { item, words }, onClose }: { readonly row: MissedRow; readonly onClose: () => void }) {
  // Which wrong answer the picture and the note are about. It opens on the most common one.
  const [at, setAt] = useState(0);
  const shown = words.wrong[at];
  const other = item.missed - words.wrong.reduce((sum, w) => sum + w.count, 0);
  const line = (n: number) => (
    <span className="cls-bar-line">
      <span className="cls-bar" aria-hidden><span style={{ transform: `scaleX(${n / item.tried})` }} /></span>
      <b>{n}<span className="sr-only"> of {item.tried} students</span></b>
    </span>
  );
  return (
    <Sheet label={words.title} onClose={onClose} className="cls-report">
      <header className="cls-report-top">
        <div className="cls-report-name">
          <h2 className="cls-heading cls-missed-title">{words.title}</h2>
          {words.from === null ? null : <p className="cls-line">{words.from}</p>}
        </div>
        <button type="button" className="cls-x press" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>
        </button>
      </header>
      {/* Focusable, so the arrow keys can scroll it. */}
      <div className="cls-report-body" tabIndex={0} role="group" aria-label="What the class answered">
        <div className="cls-report-side">
          {words.picture === null ? null : (
            <Suspense fallback={<div className="cls-missed-picture" data-kind={words.picture.kind} />}>
              <MissedPicture picture={words.picture} wrong={shown?.arrow ?? null} leftOut={shown?.leftOut === true} />
            </Suspense>
          )}
          {shown === undefined || shown.told === null ? null : (
            <div className="cls-told">
              <h3>What Blueberry tells them</h3>
              <p className="cls-line">{shown.told}</p>
            </div>
          )}
        </div>
        <ul className="cls-bars">
          {words.wrong.map((w, i) => {
            const inside = (
              <>
                <span className="cls-bar-label">{w.text}</span>
                {line(w.count)}
              </>
            );
            return (
              <li key={w.choice} data-bar="wrong">
                {i === 0 ? <span className="cls-bar-note">{words.wrong.length === 1 ? "Most common mistake" : "Most common mistakes"}</span> : null}
                {/* With one wrong answer there is nothing to switch between. */}
                {words.wrong.length === 1 ? inside : <button type="button" className="cls-bar-pick" aria-pressed={i === at} onClick={() => setAt(i)}>{inside}</button>}
              </li>
            );
          })}
          {other > 0 ? (
            <li data-bar="other">
              <span className="cls-bar-label">{words.wrong.length === 0 ? "Wrong, with no one answer standing out" : "Something else"}</span>
              {line(other)}
            </li>
          ) : null}
          <li data-bar="right">
            {words.right === null ? null : <span className="cls-bar-note">Right answer</span>}
            <span className="cls-bar-label">{words.right ?? "Right the first time"}</span>
            {line(item.tried - item.missed)}
          </li>
        </ul>
      </div>
      <footer className="cls-report-foot">
        <a className="btn3d btn3d--primary btn3d--lg btn3d--block" href={words.open.href}>{words.open.label}</a>
      </footer>
    </Sheet>
  );
}
