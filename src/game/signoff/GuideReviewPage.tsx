/**
 * DEV ONLY: every unit guidebook on one page, at #/signoff/guides on
 * `npm run dev` (owner, 25 Dec 2026: "I'd like to review them in one go").
 *
 * Every unit, every stage, every fold open, drawn by the SAME components a
 * student's guide uses (GuideHero, GuideExam and GuideStageFold, guide/UnitGuide.tsx), so
 * what he reads here is what ships. Beside each lesson: a "Reviewed" tick and
 * a "Change this" box. They save to documentation/guide-review.json through
 * the dev server, like the Unit 1 sign-off page beside this one.
 *
 * Not in the production build: src/App.tsx names this module behind
 * `import.meta.env.DEV`, which is the literal `false` in a build.
 *
 * SPEED. Units load one after another with a pause between them, so the page
 * can be read and scrolled from the first one on. A unit never redraws while
 * he types: `memo` skips a component whose props have not changed, and each
 * review box keeps its own words, so a key press redraws one box and the
 * counts at the top, not every drawing on the page.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Press } from "../app/ui/Press";
import type { ChargeGateNode } from "../charge/chargeGateModel";
import { unitName, unitNumber, type PathwayUnit } from "../demo/pathwayMap";
import { loadUnitGuide, type UnitGuide } from "../guide";
import { guideLessonsOwed, guideProblems, missingFromGuide } from "../guide/guideAudit";
import { GuideExam, GuideHero, GuideQuestions, GuideStageFold } from "../guide/UnitGuide";
import { browserStorage } from "../resume/lessonSave";
import { GUIDE_REVIEW_FILE, GUIDE_REVIEW_STORE, notesText, REVIEW_UNITS, reviewDoors, setNote, type GuideNote, type GuideNotes } from "./guideReview";
import { loadTable, saveTable, type SavedTo } from "./signoff";

import "../theme.css";
import "../tabs/pathway/pathway.css";
import "./guideReview.css";

const SAVED_LINE: Record<SavedTo, string> = {
  file: `Saves to ${GUIDE_REVIEW_FILE}`,
  browser: "Dev server did not save, kept in this browser only",
  nowhere: "Not saved: no dev server and no browser storage",
};

/** Short unit name for the jump links: "Unit 3", or "Unit 0" for the story. */
const labelOf = (unit: PathwayUnit) => (unit.id === "u0" ? "Unit 0" : unitNumber(unit.title));

export default function GuideReviewPage() {
  // One entry per unit that has finished loading, in order. null: that unit has no guide.
  const [loaded, setLoaded] = useState<ReadonlyMap<string, UnitGuide | null>>(new Map());
  const [notes, setNotes] = useState<GuideNotes | null>(null);
  const [savedTo, setSavedTo] = useState<SavedTo | null>(null);
  const [copied, setCopied] = useState(false);
  // The table as first read, for the boxes to start from. A ref, so handing it down never redraws a unit.
  const start = useRef<GuideNotes>({});
  // False while the file on disk has not been read (the server was restarting, say).
  const readFile = useRef(false);
  const touched = useRef(false);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { table, from } = await loadTable(GUIDE_REVIEW_STORE, fetch, browserStorage());
      if (!live) return;
      start.current = table;
      readFile.current = from === "file";
      setNotes(table);
      setSavedTo(from);
      for (const unit of REVIEW_UNITS) {
        const guide = await loadUnitGuide(unit.id);
        if (!live) return;
        setLoaded((before) => new Map(before).set(unit.id, guide));
        // Give the browser a moment to draw this unit and answer a scroll before the next.
        await new Promise((done) => window.setTimeout(done, 60));
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // Save 300 ms after the last change, so typing is one write per pause.
  useEffect(() => {
    if (notes === null || !touched.current) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        let table = notes;
        // The file was never read: read it now and keep its rows, so a slow start cannot wipe his notes.
        if (!readFile.current) {
          const disk = await loadTable(GUIDE_REVIEW_STORE, fetch, browserStorage());
          if (disk.from === "file") {
            readFile.current = true;
            table = { ...disk.table, ...notes };
            setNotes(table);
          }
        }
        setSavedTo(await saveTable(GUIDE_REVIEW_STORE, table, fetch, browserStorage()));
      })();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [notes]);

  const change = useCallback((id: string, row: GuideNote) => {
    touched.current = true;
    setNotes((before) => setNote(before ?? {}, id, row));
  }, []);

  // The bar wraps to different heights on a phone, a tablet and a laptop, so its
  // height is measured and handed to the CSS, which stops every jump below it.
  useEffect(() => {
    const bar = barRef.current;
    if (bar === null) return;
    const watch = new ResizeObserver(() => pageRef.current?.style.setProperty("--gr-bar", `${bar.offsetHeight}px`));
    watch.observe(bar);
    return () => watch.disconnect();
  }, []);

  const lessons = useMemo(() => REVIEW_UNITS.flatMap((unit) => guideLessonsOwed(unit).map((node) => ({ id: node.id, title: node.title, unit: unit.id }))), []);
  const table = notes ?? {};
  const reviewedIn = (unitId: string) => lessons.filter((lesson) => lesson.unit === unitId && table[lesson.id]?.reviewed === true).length;
  const reviewed = lessons.filter((lesson) => table[lesson.id]?.reviewed === true).length;
  const toChange = lessons.filter((lesson) => (table[lesson.id]?.note.trim() ?? "") !== "").length;

  const jump = (selector: string) => document.querySelector(selector)?.scrollIntoView({ block: "start" });
  const next = lessons.find((lesson) => table[lesson.id]?.reviewed !== true && loaded.get(lesson.unit) != null);

  const copy = async () => {
    const text = notesText(table, lessons, new Date().toISOString().slice(0, 10));
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      console.log(text);
      window.alert("The clipboard refused. The text is in the console.");
    }
  };

  return (
    // The guide's own page class, so its colours and type are the student's.
    <div ref={pageRef} className="bb-game ug-overlay gr">
      <header ref={barRef} className="gr-bar">
        <div className="gr-bar__top">
          <h1 className="gr-bar__title">Unit guides</h1>
          <p className="gr-bar__count" aria-live="polite">
            {reviewed} of {lessons.length} lessons reviewed, {toChange} to change
          </p>
          <Press variant="secondary" size="sm" disabled={next === undefined} onClick={() => next !== undefined && jump(`[data-lesson="${next.id}"]`)}>
            Next to review
          </Press>
          <Press variant="secondary" size="sm" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy for Claude"}
          </Press>
          <p className="gr-bar__saved" data-trouble={savedTo === "browser" || savedTo === "nowhere" ? "true" : undefined}>{savedTo === null ? "Loading" : SAVED_LINE[savedTo]}. Under each unit: lessons in its guide out of lessons in the unit.</p>
        </div>
        <nav className="gr-units" aria-label="Units">
          {REVIEW_UNITS.map((unit) => {
            const guide = loaded.get(unit.id);
            const owed = guideLessonsOwed(unit).length;
            const covered = owed - missingFromGuide(unit, guide ?? null).filter((id) => lessons.some((lesson) => lesson.id === id)).length;
            const done = reviewedIn(unit.id);
            return (
              <button key={unit.id} type="button" className="gr-unit" data-done={owed > 0 && done === owed ? "true" : undefined} onClick={() => jump(`#gr-${unit.id}`)}>
                <span className="gr-unit__name">{labelOf(unit)}</span>
                <span className="gr-unit__count">{guide === undefined ? "Loading" : owed === 0 ? "None yet" : `${covered} / ${owed}`}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="gr-main">
        {REVIEW_UNITS.filter((unit) => loaded.has(unit.id)).map((unit) => (
          <UnitReview key={unit.id} unit={unit} guide={loaded.get(unit.id) ?? null} start={start.current} onChange={change} />
        ))}
        {loaded.size < REVIEW_UNITS.length ? (
          <p className="gr-loading" role="status">
            Loading {labelOf(REVIEW_UNITS[loaded.size]!)}
          </p>
        ) : null}
      </main>
    </div>
  );
}

/** Start opens the lesson in a new tab, so the review keeps its place. */
const openLesson = (gate: ChargeGateNode) => void window.open(gate.href, "_blank", "noopener");

const UnitReview = memo(function UnitReview({
  unit,
  guide,
  start,
  onChange,
}: {
  readonly unit: PathwayUnit;
  readonly guide: UnitGuide | null;
  readonly start: GuideNotes;
  readonly onChange: (id: string, row: GuideNote) => void;
}) {
  const doors = useMemo(() => reviewDoors(unit), [unit]);
  // Every stage starts open; this holds the ones he folds away.
  const [shut, setShut] = useState<ReadonlySet<string>>(new Set());
  const problems = guideProblems(unit, guide);

  return (
    <section id={`gr-${unit.id}`} className="gr-unitblock" aria-label={`${labelOf(unit)} guidebook`}>
      <p className="gr-eyebrow">{labelOf(unit)}</p>
      {guide === null ? (
        <>
          <h2 className="gr-noguide">{unitName(unit.title)}</h2>
          <p className="gr-note">No guide page.</p>
        </>
      ) : (
        <>
          <GuideHero guide={guide} unitName={unitName(unit.title)} reducedMotion />
          <GuideExam
            guide={guide}
            doors={doors}
            isOpen={!shut.has("exam")}
            onToggle={() =>
              setShut((before) => {
                const after = new Set(before);
                if (!after.delete("exam")) after.add("exam");
                return after;
              })
            }
            onStart={openLesson}
          />
          {guide.stages.map((stage) => (
            <GuideStageFold
              key={stage.id}
              guide={guide}
              stage={stage}
              doors={doors}
              isOpen={!shut.has(stage.id)}
              onToggle={() =>
                setShut((before) => {
                  const after = new Set(before);
                  if (!after.delete(stage.id)) after.add(stage.id);
                  return after;
                })
              }
              onStart={openLesson}
              reducedMotion
              beside={(node) => <ReviewBox id={node} title={doors.get(node)?.title ?? node} start={start[node]} onChange={onChange} />}
            />
          ))}
          <GuideQuestions guide={guide} doors={doors} />
        </>
      )}
      {problems.length > 0 ? <p className="gr-note gr-note--warn">Not complete yet: {problems.join("; ")}</p> : null}
    </section>
  );
});

/** One lesson's tick and note. Keeps its own words, so typing redraws only this box. */
function ReviewBox({
  id,
  title,
  start,
  onChange,
}: {
  readonly id: string;
  readonly title: string;
  readonly start: GuideNote | undefined;
  readonly onChange: (id: string, row: GuideNote) => void;
}) {
  const [reviewed, setReviewed] = useState(start?.reviewed ?? false);
  const [note, setNoteText] = useState(start?.note ?? "");
  const send = (row: { reviewed: boolean; note: string }) => onChange(id, { ...row, at: new Date().toISOString() });
  return (
    <div className="gr-box" data-review={id} data-reviewed={reviewed ? "true" : undefined}>
      <label className="gr-box__tick">
        <input
          type="checkbox"
          checked={reviewed}
          onChange={(event) => {
            setReviewed(event.target.checked);
            send({ reviewed: event.target.checked, note });
          }}
        />
        Reviewed<span className="sr-only">: {title}</span>
      </label>
      <label className="gr-box__label" htmlFor={`gr-note-${id}`}>
        Change this<span className="sr-only"> in {title}</span>
      </label>
      <textarea
        id={`gr-note-${id}`}
        className="gr-box__note"
        rows={3}
        value={note}
        onChange={(event) => {
          setNoteText(event.target.value);
          send({ reviewed, note: event.target.value });
        }}
      />
    </div>
  );
}
