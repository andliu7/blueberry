/**
 * The study plan's arithmetic (documentation/designs/study-scheduler.md):
 * which days can hold work, how work is spread over them, moving, ticking and
 * rebalancing. Pure: no React, no storage, no clock (today is handed in).
 *
 * Dates are local "YYYY-MM-DD" strings compared as strings, never passed
 * through toISOString, which would shift a late evening by a day.
 */

export type StudyKind = "lesson" | "practice" | "cards" | "exam" | "own";
/** The colours a student can give their own item. */
export const OWN_COLORS = ["clay", "blue", "teal", "plum", "green"] as const;
export type OwnColor = (typeof OWN_COLORS)[number];

/** What an item opens. The address is built from this when pressed (work.ts). */
export interface StudyRef {
  readonly unit: string;
  /** A lesson's map node. */
  readonly node?: string;
  /** A section deck's key. */
  readonly deck?: string;
}

export interface StudyItem {
  readonly id: string;
  readonly kind: StudyKind;
  readonly title: string;
  readonly minutes: number;
  readonly date: string;
  /** ISO time it was finished, or null. */
  readonly doneAt: string | null;
  /** "game" when Blueberry saw the work finished, "you" when ticked by hand. */
  readonly doneBy: "game" | "you" | null;
  /** Why it is on the plan ("3 questions missed"), or null. */
  readonly why: string | null;
  /** True for a weak spot: cleared before, so only a clear after the plan was made counts. */
  readonly again?: boolean;
  readonly note: string;
  /** The student chose this day by hand, so spreading missed work leaves it there. */
  readonly pinned?: boolean;
  readonly color?: OwnColor;
  readonly ref?: StudyRef;
}

/** Work before it has a day. */
export type StudyWork = Omit<StudyItem, "date" | "doneAt" | "doneBy" | "note">;

export interface DaysOff {
  /** 0 is Sunday. */
  readonly weekdays: readonly number[];
  readonly dates: readonly string[];
  /** Days kept although their weekday is off. */
  readonly except: readonly string[];
}
export const NO_DAYS_OFF: DaysOff = { weekdays: [], dates: [], except: [] };

export interface StudyPlan {
  readonly version: 1;
  readonly createdAt: string;
  readonly updatedAt: number;
  readonly start: string;
  /** The exam, or with `noExam` the day after the plan's last day. */
  readonly exam: { readonly date: string; readonly title: string };
  /** Made from a number of days, with no exam to say. */
  readonly noExam?: boolean;
  readonly unitIds: readonly string[];
  readonly daysOff: DaysOff;
  /** The most minutes the student wants in a day. */
  readonly dailyLimit: number;
  readonly shown: boolean;
  readonly hideDone: boolean;
  readonly items: readonly StudyItem[];
}

export const DEFAULT_DAILY_LIMIT = 120;

/* ---------------------------------------------------------------- dates */

export function isoOf(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function dateOf(iso: string): Date {
  return new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
}
export function plusDays(iso: string, days: number): string {
  const d = dateOf(iso);
  return isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}
/** Whole days from one date to another. Rounded, because a clock change makes one day 23 or 25 hours. */
export function daysBetween(from: string, to: string): number {
  return Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000);
}
export const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && isoOf(dateOf(v)) === v;

/* ------------------------------------------------------------- days off */

export function isDayOff(off: DaysOff, iso: string): boolean {
  if (off.dates.includes(iso)) return true;
  return off.weekdays.includes(dateOf(iso).getDay()) && !off.except.includes(iso);
}

/** Press a weekday's name: every one of those days off, or all of them back on. */
export function toggleWeekday(off: DaysOff, weekday: number): DaysOff {
  const other = (iso: string) => dateOf(iso).getDay() !== weekday;
  const has = off.weekdays.includes(weekday);
  return {
    weekdays: has ? off.weekdays.filter((w) => w !== weekday) : [...off.weekdays, weekday].sort(),
    dates: off.dates.filter(other),
    except: off.except.filter(other),
  };
}

/** Press one day: off if it was on, on if it was off. */
export function toggleDate(off: DaysOff, iso: string): DaysOff {
  const without = { ...off, dates: off.dates.filter((d) => d !== iso), except: off.except.filter((d) => d !== iso) };
  const wantOff = !isDayOff(off, iso);
  if (isDayOff(without, iso) === wantOff) return without;
  return wantOff ? { ...without, dates: [...without.dates, iso] } : { ...without, except: [...without.except, iso] };
}

/** The days that can hold planned work: from the start to the day before the exam, minus days off. */
export function studyDays(start: string, examDate: string, off: DaysOff): string[] {
  const days: string[] = [];
  for (let d = start; d < examDate; d = plusDays(d, 1)) if (!isDayOff(off, d)) days.push(d);
  return days;
}

/** Study days a plan can be made from, at most. */
export const MAX_DAYS = 120;

/** The day after `count` study days, which is where a plan with no exam ends. With every day off, the count as plain days. */
export function endAfter(start: string, count: number, off: DaysOff): string {
  let left = count;
  for (let i = 0; i < 1000; i++) {
    const day = plusDays(start, i);
    if (!isDayOff(off, day)) left -= 1;
    if (left <= 0) return plusDays(day, 1);
  }
  return plusDays(start, count);
}

/* --------------------------------------------------------------- spread */

/**
 * A day for each item, in order. An item lands on the day that holds its
 * midpoint in the running total of minutes, so every day carries close to the
 * same time, order is kept, and no item is split. While there are at least as
 * many items as days, no day is left empty; with fewer, they sit one to a day
 * with the free days between them. Empty when there are no days.
 */
export function spread(items: readonly { readonly minutes: number }[], days: readonly string[]): string[] {
  if (days.length === 0) return [];
  if (items.length < days.length) return items.map((_, i) => days[Math.floor((i * days.length) / items.length)]!);
  const total = items.reduce((sum, item) => sum + item.minutes, 0);
  let before = 0;
  let last = -1;
  return items.map((item, i) => {
    const middle = before + item.minutes / 2;
    before += item.minutes;
    // At most one day on from the item before, and never so early that the items left cannot reach the last day.
    const reach = days.length - (items.length - i);
    last = Math.max(reach, Math.min(last + 1, Math.floor((middle / total) * days.length)));
    return days[last]!;
  });
}

const roundTo5 = (minutes: number) => Math.max(5, Math.round(minutes / 5) * 5);

/** The usual load on a day that has work, to the nearest 5 minutes. 0 with no work. */
export function dailyLoad(items: readonly { readonly minutes: number }[], days: readonly string[]): number {
  if (items.length === 0 || days.length === 0) return 0;
  const busy = new Set(spread(items, days)).size;
  return roundTo5(items.reduce((sum, item) => sum + item.minutes, 0) / busy);
}

export function minutesText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const h = `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return rest === 0 ? h : `${h} ${rest} min`;
}

/* -------------------------------------------------------------- verdict */

export interface Dates {
  readonly start: string;
  readonly examDate: string;
  readonly daysOff: DaysOff;
}
/** One change that makes the days lighter, and the load after it. */
export interface Fix {
  readonly kind: "weekday" | "start" | "days";
  readonly weekday?: number;
  /** For "days": how many study days it takes. */
  readonly days?: number;
  readonly dates: Dates;
  readonly load: number;
}
export type Verdict =
  | { readonly kind: "no-date" }
  | { readonly kind: "past" }
  | { readonly kind: "no-days" }
  | { readonly kind: "no-work" }
  | { readonly kind: "good" | "heavy"; readonly load: number; readonly days: number; readonly fixes: readonly Fix[] };

/**
 * What Bloom says before a plan is made or rebalanced. "heavy" means over the
 * student's own daily limit, never a limit of ours. The fixes are worked out
 * by spreading the same work again, best first. With a `dayCount` there is no
 * exam in the way, so the fix is simply more days.
 */
export function verdictFor(items: readonly { readonly minutes: number }[], dates: Dates, limit: number, today: string, dayCount: number | null = null): Verdict {
  const { start, examDate, daysOff } = dates;
  if (!isIso(examDate) || !isIso(start)) return { kind: "no-date" };
  if (examDate <= today || examDate <= start) return { kind: "past" };
  const days = studyDays(start, examDate, daysOff);
  if (days.length === 0) return { kind: "no-days" };
  if (items.length === 0) return { kind: "no-work" };
  const load = dailyLoad(items, days);
  if (load <= limit) return { kind: "good", load, days: days.length, fixes: [] };
  if (dayCount !== null) {
    for (let count = dayCount + 1; count <= MAX_DAYS; count++) {
      const longer = { ...dates, examDate: endAfter(start, count, daysOff) };
      const after = dailyLoad(items, studyDays(start, longer.examDate, daysOff));
      if (after <= limit) return { kind: "heavy", load, days: days.length, fixes: [{ kind: "days", days: count, dates: longer, load: after }] };
    }
    return { kind: "heavy", load, days: days.length, fixes: [] };
  }
  const tried: Fix[] = [];
  const attempt = (kind: Fix["kind"], next: Dates, weekday?: number) => {
    const after = dailyLoad(items, studyDays(next.start, next.examDate, next.daysOff));
    if (after < load) tried.push({ kind, weekday, dates: next, load: after });
  };
  if (start > today) attempt("start", { ...dates, start: today });
  for (const weekday of daysOff.weekdays) attempt("weekday", { ...dates, daysOff: toggleWeekday(daysOff, weekday) }, weekday);
  return { kind: "heavy", load, days: days.length, fixes: tried.sort((a, b) => a.load - b.load).slice(0, 2) };
}

/* ------------------------------------------------------------- the plan */

export function createPlan(input: {
  readonly work: readonly StudyWork[];
  readonly dates: Dates;
  readonly examTitle: string;
  readonly unitIds: readonly string[];
  readonly dailyLimit: number;
  readonly noExam?: boolean;
  readonly now: Date;
}): StudyPlan | null {
  const { start, examDate, daysOff } = input.dates;
  const days = studyDays(start, examDate, daysOff);
  if (days.length === 0) return null;
  const at = spread(input.work, days);
  return {
    version: 1,
    createdAt: input.now.toISOString(),
    updatedAt: input.now.getTime(),
    start,
    exam: { date: examDate, title: input.examTitle },
    ...(input.noExam ? { noExam: true } : {}),
    unitIds: input.unitIds,
    daysOff,
    dailyLimit: input.dailyLimit,
    shown: true,
    hideDone: false,
    items: input.work.map((work, i) => ({ ...work, date: at[i]!, doneAt: null, doneBy: null, note: "" })),
  };
}

/** Unfinished items in the order they sit on the calendar. */
export function unfinished(plan: StudyPlan): StudyItem[] {
  return plan.items
    .map((item, at) => ({ item, at }))
    .filter(({ item }) => item.doneAt === null)
    .sort((a, b) => (a.item.date < b.item.date ? -1 : a.item.date > b.item.date ? 1 : a.at - b.at))
    .map(({ item }) => item);
}

/**
 * Spread everything unfinished again. Finished items keep their day and no
 * item is added or dropped. With no day to put work on, the plan comes back
 * unchanged (the same object).
 */
export function rebalance(plan: StudyPlan, dates: Dates, today: string): StudyPlan {
  const start = dates.start < today ? today : dates.start;
  const days = studyDays(start, dates.examDate, dates.daysOff);
  if (days.length === 0) return plan;
  const left = unfinished(plan);
  const at = spread(left, days);
  const moved = new Map(left.map((item, i) => [item.id, { ...item, date: at[i]!, pinned: undefined }]));
  // Unfinished items go back in their new order, so ties on a day keep it.
  const queue = left.map((item) => moved.get(item.id)!);
  return {
    ...plan,
    exam: { ...plan.exam, date: dates.examDate },
    daysOff: dates.daysOff,
    items: [...plan.items.filter((item) => item.doneAt !== null), ...queue],
  };
}

/** The first day new work should go on: today, or tomorrow once everything set for today is finished. */
export function openFrom(plan: StudyPlan, today: string): string {
  const set = plan.items.filter((item) => item.date === today);
  return set.length > 0 && set.every((item) => item.doneAt !== null) ? plusDays(today, 1) : today;
}

/**
 * Missed work finds new days by itself. Everything unfinished is spread over
 * the days left, in order, except what the student put on a day by hand. With
 * nothing missed, or no day left, the plan comes back unchanged (the same
 * object), so running this on every look is safe.
 */
export function catchUp(plan: StudyPlan, today: string): StudyPlan {
  if (behind(plan, today) === 0) return plan;
  const daysFrom = (from: string) => studyDays(plan.start < from ? from : plan.start, plan.exam.date, plan.daysOff);
  const later = daysFrom(openFrom(plan, today));
  const days = later.length > 0 ? later : daysFrom(today);
  if (days.length === 0) return plan;
  const stays = (item: StudyItem) => item.doneAt !== null || (item.pinned === true && item.date >= today);
  const left = unfinished(plan).filter((item) => !stays(item));
  const at = spread(left, days);
  return { ...plan, items: [...plan.items.filter(stays), ...left.map((item, i) => ({ ...item, date: at[i]!, pinned: undefined }))] };
}

/** Why a day cannot take work, in words for the student, or null when it can. */
export function refusal(plan: StudyPlan, iso: string, today: string): string | null {
  if (!isIso(iso)) return "Pick a day first.";
  const name = dateOf(iso).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  if (iso < today) return `${name} has already passed.`;
  if (plan.noExam && iso >= plan.exam.date) return `${name} is after your last day.`;
  if (iso > plan.exam.date) return `${name} is after your exam.`;
  if (isDayOff(plan.daysOff, iso)) return `${name} is a day off, so nothing goes there.`;
  return null;
}

/** Move one item. A finished item, or a day that cannot take work, returns the same plan. */
export function moveItem(plan: StudyPlan, id: string, iso: string, today: string): StudyPlan {
  const item = plan.items.find((entry) => entry.id === id);
  if (item === undefined || item.doneAt !== null || item.date === iso || refusal(plan, iso, today) !== null) return plan;
  // Last in the list, so it lands under what the day already holds.
  return { ...plan, items: [...plan.items.filter((entry) => entry.id !== id), { ...item, date: iso, pinned: true }] };
}

/** Tick or untick by hand. What the game saw finished stays finished. */
export function toggleDone(plan: StudyPlan, id: string, now: Date): StudyPlan {
  return patchItem(plan, id, (item) =>
    item.doneBy === "game" ? item : item.doneAt === null ? { ...item, doneAt: now.toISOString(), doneBy: "you" } : { ...item, doneAt: null, doneBy: null },
  );
}

export function patchItem(plan: StudyPlan, id: string, change: (item: StudyItem) => StudyItem): StudyPlan {
  return { ...plan, items: plan.items.map((item) => (item.id === id ? change(item) : item)) };
}

export function addOwn(plan: StudyPlan, own: { id: string; title: string; minutes: number; date: string; color: OwnColor; note: string }, today: string): StudyPlan {
  if (refusal(plan, own.date, today) !== null) return plan;
  return { ...plan, items: [...plan.items, { ...own, kind: "own", pinned: true, doneAt: null, doneBy: null, why: null }] };
}

/**
 * Put course work on one day. Work already on the plan moves there instead of
 * showing twice, and finished work stays where it was finished.
 */
export function addWork(plan: StudyPlan, work: readonly StudyWork[], iso: string, today: string): StudyPlan {
  if (work.length === 0 || refusal(plan, iso, today) !== null) return plan;
  const wanted = new Set(work.map((entry) => entry.id));
  const have = new Set(plan.items.map((item) => item.id));
  return {
    ...plan,
    items: [
      ...plan.items.map((item) => (wanted.has(item.id) && item.doneAt === null ? { ...item, date: iso, pinned: true } : item)),
      ...work.filter((entry) => !have.has(entry.id)).map((entry): StudyItem => ({ ...entry, date: iso, pinned: true, doneAt: null, doneBy: null, note: "" })),
    ],
  };
}

export function removeItem(plan: StudyPlan, id: string): StudyPlan {
  return { ...plan, items: plan.items.filter((item) => item.id !== id) };
}

/** Tick everything the game says is finished. The same object when nothing changed. */
export function tickFinished(plan: StudyPlan, finished: (item: StudyItem) => boolean, now: Date): StudyPlan {
  const hits = new Set(plan.items.filter((item) => item.doneAt === null && finished(item)).map((item) => item.id));
  if (hits.size === 0) return plan;
  return { ...plan, items: plan.items.map((item) => (hits.has(item.id) ? { ...item, doneAt: now.toISOString(), doneBy: "game" } : item)) };
}

/** Unfinished items whose day has passed. */
export function behind(plan: StudyPlan, today: string): number {
  return plan.items.filter((item) => item.doneAt === null && item.date < today).length;
}
