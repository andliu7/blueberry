/**
 * The task board's Calendar view (owner, 10 Dec, from the Fernly reference): a month grid with
 * each card on its due date, and the chosen day's cards listed under it with a Move to menu.
 *
 * Read only over the board's cards: it gets them as props from TaskBoard.tsx and reports moves
 * back through `onMove`, which uses the board's own move. Storage and sync are not touched.
 *
 * Desktop: up to three card chips per day, "+n" for the rest. Phone: a dot count per day; the
 * day's list under the grid carries the titles. Arrow keys move between days (roving focus),
 * Page Up / Page Down change the month.
 *
 * Where you see it: #/app/admin/tasks, the Calendar tab.
 * Points to: calendarModel.ts (which days to draw and which cards fall on each),
 * MoveToMenu.tsx (the move button on each row), boardCalendar.css (the look).
 * Used by: TaskBoard.tsx, which fetches this file only when the Calendar tab is opened.
 * Stored in: nothing here. The month and the picked day live in memory and reset on reload.
 */
import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Column, Task } from "./TaskBoard";
import { bucketByDue, countInMonth, dayKey, monthCells, shiftMonth } from "./calendarModel";
import { MoveToMenu, type MoveColumn } from "./MoveToMenu";
import "./boardCalendar.css";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Today as a "yyyy-mm-dd" key.
const todayKey = (): string => {
  const d = new Date();
  return dayKey(d.getFullYear(), d.getMonth(), d.getDate());
};
// A key written out for people, like "Monday, December 14".
const longDay = (k: string): string => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
};

/**
 * The calendar. `tasks` are the board's cards, `columns` the three column names, and `onMove`
 * is called when a card is moved from the day list. All three come from TaskBoard.tsx.
 */
export default function BoardCalendar({
  tasks,
  columns,
  onMove,
}: {
  readonly tasks: readonly Task[];
  readonly columns: readonly MoveColumn<Column>[];
  readonly onMove: (task: Task, to: Column) => void;
}) {
  const now = new Date();
  const [{ year, month0 }, setMonth] = useState({ year: now.getFullYear(), month0: now.getMonth() });
  const [picked, setPicked] = useState<string>(todayKey());
  const grid = useRef<HTMLDivElement>(null);

  // The squares to draw, the cards grouped by due day, and the count for the header.
  const cells = useMemo(() => monthCells(year, month0), [year, month0]);
  const { byDay, undated } = useMemo(() => bucketByDue(tasks), [tasks]);
  const inMonth = countInMonth(byDay, year, month0);
  const today = todayKey();
  const monthName = new Date(year, month0, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const colName = (c: Column) => columns.find((x) => x.id === c)?.label ?? c;

  // The roving focus stop: the picked day if it is drawn, else the 1st.
  const focusKey = cells.some((c) => c.key === picked) ? picked : dayKey(year, month0, 1);

  // Step to another month and pick its 1st.
  const go = (by: number) => {
    const next = shiftMonth(year, month0, by);
    setMonth(next);
    setPicked(dayKey(next.year, next.month0, 1));
  };

  // Keyboard on the grid: arrows move by a day or a week, Page Up and Page Down change month.
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = cells.findIndex((c) => c.key === focusKey);
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? 7 : e.key === "ArrowUp" ? -7 : 0;
    if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      go(e.key === "PageDown" ? 1 : -1);
      return;
    }
    if (!delta) return;
    e.preventDefault();
    const target = cells[at + delta];
    if (target) {
      setPicked(target.key);
      requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${target.key}"]`)?.focus());
    } else {
      // Off the grid's edge: the next or previous month, same weekday column.
      const [y, m, d] = focusKey.split("-").map(Number);
      const dt = new Date(y!, m! - 1, d! + delta);
      setMonth({ year: dt.getFullYear(), month0: dt.getMonth() });
      const k = dayKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
      setPicked(k);
      requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${k}"]`)?.focus());
    }
  };

  // The cards due on the picked day, listed under the grid.
  const dayCards = byDay.get(picked) ?? [];

  return (
    <section className="bc" aria-label="Tasks by due date">
      <header className="bc-head">
        <div className="bc-head__nav">
          <button type="button" className="bc-icon" aria-label="Previous month" onClick={() => go(-1)}>
            <ChevronLeft size={20} aria-hidden />
          </button>
          <h2 className="bc-title" aria-live="polite">
            {monthName}
          </h2>
          <button type="button" className="bc-icon" aria-label="Next month" onClick={() => go(1)}>
            <ChevronRight size={20} aria-hidden />
          </button>
        </div>
        <p className="bc-meta">
          {inMonth} due this month · {undated.length} with no date
          <button
            type="button"
            className="bc-today"
            onClick={() => {
              setMonth({ year: now.getFullYear(), month0: now.getMonth() });
              setPicked(today);
            }}
          >
            Today
          </button>
        </p>
      </header>

      <div className="bc-week" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div ref={grid} className="bc-grid" role="group" aria-label={`${monthName}. Arrow keys move between days, Page Up and Page Down change month.`} onKeyDown={onGridKey}>
        {cells.map((c) => {
          const list = byDay.get(c.key) ?? [];
          const open = list.filter((t) => t.column !== "done");
          const late = c.key < today && open.length > 0;
          return (
            <button
              key={c.key}
              type="button"
              data-day={c.key}
              tabIndex={c.key === focusKey ? 0 : -1}
              className={`bc-day${c.inMonth ? "" : " is-out"}${c.key === today ? " is-today" : ""}${c.key === picked ? " is-picked" : ""}${late ? " is-late" : ""}`}
              aria-pressed={c.key === picked}
              aria-label={`${longDay(c.key)}${list.length ? `, ${list.length} ${list.length === 1 ? "task" : "tasks"}` : ""}${late ? ", overdue" : ""}`}
              onClick={() => setPicked(c.key)}
            >
              <span className="bc-day__n">{c.day}</span>
              {list.length ? (
                <>
                  <span className="bc-day__chips" aria-hidden>
                    {list.slice(0, 3).map((t) => (
                      <span key={t.id} className={`bc-chip is-${t.column}`}>
                        {t.title}
                      </span>
                    ))}
                    {list.length > 3 ? <span className="bc-more">+{list.length - 3}</span> : null}
                  </span>
                  <span className="bc-day__dot" aria-hidden>
                    {list.length}
                  </span>
                </>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="bc-list">
        <h3 className="bc-list__title">{longDay(picked)}</h3>
        {dayCards.length === 0 ? (
          <p className="bc-empty">Nothing due. Set a date on a card in the Board view and it shows here.</p>
        ) : (
          <ul>
            {dayCards.map((t) => (
              <li key={t.id} className={`bc-row is-${t.column}`}>
                <span className="bc-row__status">{colName(t.column)}</span>
                <span className="bc-row__title">
                  <span className="tb-id">BB-{t.num}</span> {t.title}
                </span>
                {t.owner ? <span className="bc-row__owner">{t.owner}</span> : null}
                <MoveToMenu columns={columns} current={t.column} title={t.title} onMove={(to) => onMove(t, to)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
