/**
 * Reaction lessons on the search page: the Lessons group above the results, and the Reactions shelf under an empty
 * search (design: documentation/designs/reaction-lessons.md, sections 4 and 5; owner, 24 Dec 2026: "there should be
 * lessons specifically for specific reactions that students can jump around to").
 *
 * A row opens the lesson on the Path. Its Watch key opens the same lesson with the reaction already in the player.
 * Both are plain links, so Back returns here with the search still in the address.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { MatchAxis } from "@blueberry/curriculum";
import { useProgress } from "../../app/hooks";
import { pressClassName } from "../../app/ui/Press";
import { readProgress } from "../../sandbox/mechanismProgress";
import { clearedIdsOf } from "../pathway/sectionStarts";
import { LESSON_ROWS, LESSON_UNITS } from "./lessonIndex.generated";
import { hrefForRow, markFor, shelfGroups, watchHrefForRow, type LessonMatch, type LessonRow, type RowMark } from "./lessonSearch";
import { plural } from "@/lib/helpers";

const LessonDrawing = lazy(() => import("./LessonDrawing"));

export const AXIS_LABEL: Record<MatchAxis, string> = {
  name: "Name",
  reagent: "Reagent",
  class: "Class",
};

/** Lessons shown before "Show all". */
export const FIRST_LESSONS = 6;

function useMarks(): (row: LessonRow) => RowMark {
  const { journal } = useProgress();
  const cleared = useMemo(() => clearedIdsOf(journal), [journal]);
  // Read once per visit: it only changes on the sandbox and player screens.
  const [mech] = useState(() => readProgress());
  return (row) => markFor(row, cleared, mech);
}

/** Text with its low letters and numbers set as real subscripts: the display font draws the Unicode ones too small to read. */
function Name({ text }: { readonly text: string }) {
  return (
    <>
      {text.split(/([ₙ₀-₉]+)/).map((part, i) =>
        /^[ₙ₀-₉]/.test(part) ? (
          <sub key={i} className="sr-sub">
            {part.normalize("NFKC").toUpperCase()}
          </sub>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/** The drawing's frame. The drawing itself mounts when the frame is near the screen, so a long list costs little. */
function Drawing({ id }: { readonly id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el === null || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const watcher = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && setNear(true), { rootMargin: "240px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [near]);
  return (
    <span ref={ref} className="sr-lesson__draw" aria-hidden>
      {near ? (
        <Suspense fallback={null}>
          <LessonDrawing id={id} />
        </Suspense>
      ) : null}
    </span>
  );
}

function LessonItem({ row, mark, tags, unitLabel, onOpen }: { readonly row: LessonRow; readonly mark: RowMark; readonly tags?: readonly MatchAxis[] | undefined; readonly unitLabel: string | null; readonly onOpen: (row: LessonRow) => void }) {
  const watch = watchHrefForRow(row);
  const facts = [unitLabel, row.steps === null ? null : plural(row.steps, "step", "steps"), row.node === null ? "In the sandbox" : null].filter((x) => x !== null);
  return (
    <li className="sr-lesson">
      <a className="sr-lesson__open" data-row={row.id} href={hrefForRow(row)} onClick={() => onOpen(row)}>
        {row.drawn ? <Drawing id={row.id} /> : null}
        <span className="sr-lesson__text">
          <span className="sr-lesson__title">
            <Name text={row.title} />
          </span>
          {row.reagents === "" ? null : (
            <span className="sr-lesson__sub">
              <Name text={row.reagents} />
            </span>
          )}
          {facts.length === 0 ? null : <span className="sr-lesson__sub">{facts.join(" · ")}</span>}
          {mark === null && tags === undefined ? null : (
            <span className="sr-lesson__tags">
              {tags?.map((axis) => (
                <span key={axis} className={`sr-tag sr-tag--${axis}`}>
                  {AXIS_LABEL[axis]}
                </span>
              ))}
              {mark === null ? null : <span className="sr-lesson__mark" data-mark={mark}>{mark}</span>}
            </span>
          )}
        </span>
      </a>
      {watch === null ? null : (
        <a className={`${pressClassName({ variant: "secondary", size: "sm" })} sr-lesson__watch`} href={watch} aria-label={`Watch ${row.title}`} onClick={() => onOpen(row)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M7 4.8 19 12 7 19.2Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          Watch
        </a>
      )}
    </li>
  );
}

/**
 * Arrow keys over the rows. Up and Down move between lessons, Right and Left between a lesson and its Watch key. Up
 * from the first row gives the focus back (`onLeaveTop`). Enter follows the link, as any link does.
 */
export function moveInRows(event: KeyboardEvent<HTMLElement>, onLeaveTop: () => void): void {
  const li = (event.target as HTMLElement).closest(".sr-lesson");
  if (li === null || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(".sr-lesson__open")];
  const at = rows.indexOf(li.querySelector<HTMLElement>(".sr-lesson__open")!);
  let to: HTMLElement | null | undefined;
  if (event.key === "ArrowDown") to = rows[at + 1];
  else if (event.key === "ArrowUp") {
    if (at === 0) {
      event.preventDefault();
      onLeaveTop();
      return;
    }
    to = rows[at - 1];
  } else if (event.key === "ArrowRight") to = li.querySelector<HTMLElement>(".sr-lesson__watch");
  else if (event.key === "ArrowLeft") to = rows[at];
  else return;
  if (to === null || to === undefined) return;
  event.preventDefault();
  to.focus();
}

interface OpenRow {
  readonly onOpen: (row: LessonRow) => void;
}

/** The lessons a search found, a few at first. */
export function LessonResults({ matches, all, onShowAll, onOpen }: OpenRow & { readonly matches: readonly LessonMatch[]; readonly all: boolean; readonly onShowAll: () => void }) {
  const markOf = useMarks();
  const shown = all ? matches : matches.slice(0, FIRST_LESSONS);
  return (
    <section aria-labelledby="sr-lessons-title">
      <h2 id="sr-lessons-title" className="sr-head">
        Lessons
        <span className="sr-head__count">{matches.length}</span>
      </h2>
      <ul className="sr-lessons">
        {shown.map(({ row, matchedOn, byTitle }) => (
          <LessonItem key={row.id} row={row} mark={markOf(row)} tags={byTitle ? undefined : matchedOn} unitLabel={LESSON_UNITS.find((u) => u.id === row.unit)?.label ?? null} onOpen={onOpen} />
        ))}
      </ul>
      {shown.length < matches.length ? (
        <button type="button" className={`${pressClassName({ variant: "secondary", block: true })} sr-more`} onClick={onShowAll}>
          Show all {matches.length} lessons
        </button>
      ) : null}
    </section>
  );
}

/** Every reaction lesson, by unit, in Path order. The unit keys narrow it. */
export function ReactionsShelf({ unit, onUnit, onOpen }: OpenRow & { readonly unit: string | null; readonly onUnit: (unit: string | null) => void }) {
  const markOf = useMarks();
  const groups = shelfGroups(LESSON_ROWS, LESSON_UNITS, unit);
  return (
    <section className="sr-shelf" aria-labelledby="sr-shelf-title">
      <h2 id="sr-shelf-title" className="sr-head">
        Reactions
      </h2>
      <div className="sr-units" role="group" aria-label="Show one unit">
        {[{ id: null, label: "All" }, ...LESSON_UNITS].map((u) => (
          <button key={u.id ?? "all"} type="button" className="sr-unit" aria-pressed={u.id === unit} onClick={() => onUnit(u.id)}>
            {u.label}
          </button>
        ))}
      </div>
      {groups.map((g) => (
        <section key={g.unit.id} className="sr-shelf__unit" aria-labelledby={`sr-shelf-${g.unit.id}`}>
          <h3 id={`sr-shelf-${g.unit.id}`} className="sr-shelf__head">
            <span className="sr-shelf__chip">{g.unit.label}</span>
            {g.unit.title}
          </h3>
          <ul className="sr-lessons">
            {g.rows.map((row) => (
              <LessonItem key={row.id} row={row} mark={markOf(row)} unitLabel={null} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
