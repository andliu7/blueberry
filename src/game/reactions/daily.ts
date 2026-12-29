/**
 * Reaction of the Day (design: documentation/designs/reaction-rounds-and-daily.md,
 * section 3). Pure rules plus one small device record. No server: the date
 * alone picks the reaction, so everyone gets the same one.
 */
import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";

/** A calendar day in the student's own time zone, "2026-12-28". */
export type DayKey = string;

export function dayKey(now: Date): DayKey {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Whole days since 1 Jan 1970, counted from the calendar date so a clock change cannot move it. */
function dayNumber(day: DayKey): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export interface Pickable {
  readonly id: string;
  readonly steps: readonly { readonly arrows: readonly unknown[] }[];
}

/**
 * The day's reaction: Monday takes from the fewest arrows and Sunday from the
 * most, and the week number walks along each weekday's own list, so a reaction
 * returns only once its list has been used up. Adding a reaction to the app
 * reshuffles later days, which is harmless: past results keep their own id.
 */
export function reactionForDay<T extends Pickable>(all: readonly T[], day: DayKey): T {
  const arrows = (m: T) => m.steps.reduce((n, s) => n + s.arrows.length, 0);
  const sorted = [...all].sort((a, b) => arrows(a) - arrows(b) || (a.id < b.id ? -1 : 1));
  // 1 Jan 1970 was a Thursday, so day 0 is weekday 3 when Monday is 0.
  const n = dayNumber(day) + 3;
  const weekday = n % 7;
  const from = Math.floor((sorted.length * weekday) / 7);
  const to = Math.max(from + 1, Math.floor((sorted.length * (weekday + 1)) / 7));
  return sorted[from + (Math.floor(n / 7) % (to - from))]!;
}

/** One step's square: right the first time with no help, or finished after a miss or a hint. */
export type DayMark = "first" | "helped";

export interface DayResult {
  readonly id: string;
  readonly marks: readonly DayMark[];
}

export const DAILY_KEY = "blueberry.reactions.daily.v1";

export function readDaily(storage: SettingsStorage = browserStorage()): Readonly<Record<DayKey, DayResult>> {
  try {
    const parsed = JSON.parse(storage.getItem(DAILY_KEY) ?? "{}") as { v?: number; byDay?: Record<DayKey, DayResult> };
    return parsed.v === 1 && typeof parsed.byDay === "object" && parsed.byDay !== null ? parsed.byDay : {};
  } catch {
    return {};
  }
}

/** Keeps the first result of a day. Playing again is practice and changes nothing. */
export function saveDaily(day: DayKey, result: DayResult, storage: SettingsStorage = browserStorage()): DayResult {
  const all = readDaily(storage);
  const kept = all[day];
  if (kept !== undefined) return kept;
  storage.setItem(DAILY_KEY, JSON.stringify({ v: 1, byDay: { ...all, [day]: result } }));
  return result;
}

export function marksFrom(steps: readonly { readonly misses: number; readonly helped: boolean }[]): readonly DayMark[] {
  return steps.map((s) => (s.misses === 0 && !s.helped ? "first" : "helped"));
}

const SQUARE: Readonly<Record<DayMark, string>> = { first: "\u{1F7E6}", helped: "\u{1F7E8}" };

/** "Mon 28 Dec". */
export function dayLabel(day: DayKey): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const at = new Date(y, m - 1, d);
  return `${at.toLocaleDateString("en-US", { weekday: "short" })} ${d} ${at.toLocaleDateString("en-US", { month: "short" })}`;
}

/** What Share sends. It never names the reaction, so a classmate who has not played is not spoiled. */
export function shareText(day: DayKey, marks: readonly DayMark[], link: string): string {
  return `Blueberry Reaction of the Day\n${dayLabel(day)}\n${marks.map((m) => SQUARE[m]).join("")}\n${link}`;
}
