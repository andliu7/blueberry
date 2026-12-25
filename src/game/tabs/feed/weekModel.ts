/**
 * "This week": what the student did, Sunday to today, read from the journal.
 *
 * It counts what happened and nothing else. A quiet day is a plain dot, never
 * a miss, and a count of zero is left out rather than shown as 0. For a
 * signed-in student the journal already holds the account's history
 * (app/progressSync.ts merges it in), so a new device shows the same week.
 *
 * Pure: the clock and the time zone are passed in.
 */

import { addDays, localDate, type EconomyEvent } from "@blueberry/economy";
import { plural } from "@/lib/helpers";
import { dueTodayCount } from "../../cards/scheduler";
import { isSuspended, type ReviewState } from "../../cards/types";

export interface WeekDay {
  readonly date: string;
  readonly name: string;
  /** "active" is a day with some study on it, "quiet" one without, "future" one still to come. */
  readonly kind: "active" | "quiet" | "future";
  readonly today: boolean;
}

export interface WeekModel {
  readonly days: readonly WeekDay[];
  /** Different lessons cleared; playing one twice counts once. */
  readonly lessons: number;
  /** How many of those were cleared without a slip. */
  readonly flawless: number;
  /** Questions right on the first try, summed from the clears that recorded it. */
  readonly firstTry: number;
  readonly drills: number;
  readonly cards: number;
  /** Nothing happened yet this week, so the card says so rather than showing zeros. */
  readonly empty: boolean;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Events that are study, as opposed to a setting, a purchase or an opened chest. */
const STUDY: ReadonlySet<EconomyEvent["kind"]> = new Set([
  "attempt",
  "node_cleared",
  "unit_cleared",
  "quiz_passed",
  "challenge_passed",
  "cards_reviewed",
  "tested_out",
  "boss_cleared",
  "resonance_found",
] as const);

export function dayName(date: string): string {
  return DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";
}

export function weekModel(journal: readonly EconomyEvent[], now: string, tz: string): WeekModel {
  const today = localDate(Date.parse(now), tz);
  const start = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());

  const active = new Set<string>();
  const lessons = new Set<string>();
  const flawless = new Set<string>();
  let firstTry = 0;
  let drills = 0;
  let cards = 0;
  for (const event of journal) {
    // Beta unlocks are stamped at the epoch, so the date window drops them.
    if (!STUDY.has(event.kind)) continue;
    const date = localDate(Date.parse(event.at), event.tz);
    if (date < start || date > today) continue;
    active.add(date);
    if (event.kind === "cards_reviewed") cards += event.graded;
    else if (event.kind === "node_cleared" && event.nodeKind === "review") drills += 1;
    else if (event.kind === "node_cleared") {
      lessons.add(event.nodeId);
      if (event.flawless) flawless.add(event.nodeId);
      firstTry += event.cleared ?? 0;
    }
  }

  const days: WeekDay[] = DAY_NAMES.map((name, i) => {
    const date = addDays(start, i);
    return { date, name, kind: date > today ? "future" : active.has(date) ? "active" : "quiet", today: date === today };
  });
  return { days, lessons: lessons.size, flawless: flawless.size, firstTry, drills, cards, empty: active.size === 0 };
}

export interface WeekLine {
  readonly id: "lessons" | "flawless" | "first-try" | "drills" | "cards";
  readonly n: number;
  readonly label: string;
}

/** The counts worth saying, biggest achievement first. A zero is never said. */
export function weekLines(week: WeekModel): readonly WeekLine[] {
  const lines: readonly WeekLine[] = [
    { id: "lessons", n: week.lessons, label: week.lessons === 1 ? "lesson cleared" : "lessons cleared" },
    { id: "flawless", n: week.flawless, label: "without a slip" },
    { id: "first-try", n: week.firstTry, label: "right on the first try" },
    { id: "drills", n: week.drills, label: week.drills === 1 ? "review drill cleared" : "review drills cleared" },
    { id: "cards", n: week.cards, label: week.cards === 1 ? "card reviewed" : "cards reviewed" },
  ];
  return lines.filter((line) => line.n > 0);
}

/**
 * When cards are next due, in words: "12 cards due today", or the first later
 * day that has any. Null when nothing is scheduled. "Today" is the same count
 * the Cards tab shows (dueTodayCount), so the two never disagree.
 */
export function nextCardsLine(review: Readonly<Record<string, ReviewState>>, now: Date): string | null {
  const states = Object.values(review).filter((state) => !isSuspended(state));
  const dueToday = dueTodayCount(states, now);
  if (dueToday > 0) return `${plural(dueToday, "card", "cards")} due today`;

  const midnight = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const perDay = new Map<number, number>();
  for (const state of states) {
    const due = new Date(state.dueAt);
    if (Number.isNaN(due.getTime())) continue;
    perDay.set(midnight(due), (perDay.get(midnight(due)) ?? 0) + 1);
  }
  if (perDay.size === 0) return null;
  const first = Math.min(...perDay.keys());
  // Rounded, because a day with a clock change is 23 or 25 hours long.
  const ahead = Math.round((first - midnight(now)) / 86_400_000);
  const day = new Date(first);
  const when =
    ahead === 1 ? "tomorrow" : ahead < 7 ? (DAY_NAMES[day.getDay()] ?? "") : `on ${day.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  return `${plural(perDay.get(first) ?? 0, "card", "cards")} due ${when}`;
}
