/**
 * The task board's Calendar view, as pure functions: which days a month shows, and which cards
 * fall on each day. No React and no storage, so the bucketing is tested alone
 * (src/game/test/adminSettingsCorbel.test.ts). The cards are the board's own `Task` objects,
 * read only: this never changes a card or its storage.
 *
 * Dates are local calendar days as "yyyy-mm-dd", the same keys TaskBoard.tsx writes to `due`.
 *
 * Where you see it: the Calendar tab of #/app/admin/tasks.
 * Points to: TaskBoard.tsx (only for the shape of a card and the column names).
 * Used by: BoardCalendar.tsx, which draws what these functions work out, and the test file
 * named above.
 * Stored in: nothing. It only reads the cards it is handed.
 */
import type { Column, Task } from "./TaskBoard";

/** One square of the month grid. */
export interface MonthCell {
  /** yyyy-mm-dd */
  readonly key: string;
  readonly day: number;
  /** False for the lead-in and trailing days from the months either side. */
  readonly inMonth: boolean;
}

/**
 * A year, month and day as the text key "yyyy-mm-dd". The month counts from 0 (January is 0).
 * Going through Date means day 0 or day 32 rolls over into the right month.
 */
export const dayKey = (y: number, m0: number, d: number): string => {
  const dt = new Date(y, m0, d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

/**
 * The days a month view draws: whole weeks, Sunday first (the US calendar the board's dates
 * use), from the Sunday on or before the 1st to the Saturday on or after the last day.
 */
export function monthCells(year: number, month0: number): MonthCell[] {
  const first = new Date(year, month0, 1);
  const lead = first.getDay();
  const days = new Date(year, month0 + 1, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  const cells: MonthCell[] = [];
  for (let i = 0; i < total; i++) {
    const dt = new Date(year, month0, 1 - lead + i);
    cells.push({ key: dayKey(dt.getFullYear(), dt.getMonth(), dt.getDate()), day: dt.getDate(), inMonth: dt.getMonth() === month0 && dt.getFullYear() === year });
  }
  return cells;
}

// Sort order for the three columns: To do first, Done last.
const STATUS_ORDER: Record<Column, number> = { todo: 0, doing: 1, done: 2 };

/**
 * Cards by due day. Within a day: open work first (To do, Doing, then Done), then by priority
 * (1 urgent first, none last), then board order. Cards with no date, or a date that does not
 * parse, go to `undated`.
 */
export function bucketByDue(tasks: readonly Task[]): { byDay: Map<string, Task[]>; undated: Task[] } {
  const byDay = new Map<string, Task[]>();
  const undated: Task[] = [];
  tasks.forEach((t) => {
    if (!t.due || !/^\d{4}-\d{2}-\d{2}$/.test(t.due)) {
      undated.push(t);
      return;
    }
    const list = byDay.get(t.due);
    if (list) list.push(t);
    else byDay.set(t.due, [t]);
  });
  // Remember each card's place on the board, to break ties in the sort below.
  const order = new Map(tasks.map((t, i) => [t.id, i]));
  for (const list of byDay.values()) {
    list.sort((a, b) => STATUS_ORDER[a.column] - STATUS_ORDER[b.column] || (a.pri ?? 9) - (b.pri ?? 9) || order.get(a.id)! - order.get(b.id)!);
  }
  return { byDay, undated };
}

/** How many dated cards fall inside the given month (for the header). */
export function countInMonth(byDay: ReadonlyMap<string, readonly Task[]>, year: number, month0: number): number {
  const prefix = `${year}-${String(month0 + 1).padStart(2, "0")}-`;
  let n = 0;
  for (const [k, list] of byDay) if (k.startsWith(prefix)) n += list.length;
  return n;
}

/** Step a month forward or back. */
export function shiftMonth(year: number, month0: number, by: number): { year: number; month0: number } {
  const dt = new Date(year, month0 + by, 1);
  return { year: dt.getFullYear(), month0: dt.getMonth() };
}
