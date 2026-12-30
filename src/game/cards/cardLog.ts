/**
 * How many flashcards the student has worked, day by day, in every study mode:
 * Flashcards (turning a card to its answer), Learn, Test, Match, Write and the
 * review run. The Flip Reaction badge on Me reads it (tabs/me/badgeLadder.ts).
 *
 * This is NOT the number the coins use. Coins come from the journal's
 * "cards_reviewed" event, which leaves out cards that could be farmed. A badge
 * pays nothing, so here every card worked counts, once a day in each mode.
 *
 * WHERE. One small record on this device (CARD_LOG_KEY): a count per day, and
 * today's cards by name so none counts twice. It changes hands with the
 * account (app/deviceRecords.ts).
 *
 * PAST WORK. When the record is first made it takes in what the saved card
 * schedules prove: every card already rated is one card worked, on the day it
 * was last rated. That is frozen in `before`, so later ratings are not counted
 * a second time.
 */
import { dayKey, type DayKey } from "../reactions/daily";
import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";
import { DAY_MS } from "./scheduler";
import { DECKS_KEY } from "./store";
import type { ReviewState } from "./types";

export const CARD_LOG_KEY = "blueberry.cards.worked.v1";

export type CardMode = "flashcards" | "learn" | "test" | "match" | "write" | "review";

export interface CardLog {
  /** The day the record began. The journal alone speaks for the days before it. */
  readonly since: DayKey;
  /** Cards the schedules showed as rated when the record began. */
  readonly before: number;
  /** Cards worked each day. A day known only from a schedule is here with 0. */
  readonly days: Readonly<Record<DayKey, number>>;
  readonly today: { readonly day: DayKey; readonly seen: readonly string[] };
}

export const EMPTY_CARD_LOG: CardLog = { since: "", before: 0, days: {}, today: { day: "", seen: [] } };

/** A record made from the saved card schedules, for a device that has none yet. */
function fromSchedules(storage: SettingsStorage, now: Date): CardLog {
  let states: readonly ReviewState[] = [];
  try {
    const saved = JSON.parse(storage.getItem(DECKS_KEY) ?? "{}") as { snapshot?: { review?: Record<string, ReviewState> } } | null;
    states = Object.values(saved?.snapshot?.review ?? {}).filter((state) => state.lastRating !== null);
  } catch {
    /* unreadable cards: start from nothing */
  }
  // The schedule sets the due time to the moment of the rating plus the interval, so the moment can be read back.
  const at = states.map((state) => Date.parse(state.dueAt) - state.interval * DAY_MS).filter(Number.isFinite);
  return { since: dayKey(now), before: states.length, days: Object.fromEntries(at.map((ms) => [dayKey(new Date(ms)), 0])), today: { day: "", seen: [] } };
}

export function readCardLog(storage: SettingsStorage = browserStorage(), now: Date = new Date()): CardLog {
  const raw = storage.getItem(CARD_LOG_KEY);
  if (raw === null) return fromSchedules(storage, now);
  try {
    // "{}" is an empty record, not a missing one: another account's cards must not count for this student.
    return { ...EMPTY_CARD_LOG, ...(JSON.parse(raw) as Partial<CardLog> | null) };
  } catch {
    return fromSchedules(storage, now);
  }
}

const save = (log: CardLog, storage: SettingsStorage): void => storage.setItem(CARD_LOG_KEY, JSON.stringify(log));

/** Makes the record if there is none, so past work belongs to the student who did it before the device changes hands. */
export function keepCardLog(storage: SettingsStorage): void {
  if (storage.getItem(CARD_LOG_KEY) === null) save(readCardLog(storage), storage);
}

/** One card worked. Call it BEFORE rating the card, or a brand new record would count that rating twice. */
export function noteCardWorked(mode: CardMode, cardId: string, now: Date = new Date(), storage: SettingsStorage = browserStorage()): void {
  const log = readCardLog(storage, now);
  const day = dayKey(now);
  const seen = log.today.day === day ? log.today.seen : [];
  const key = `${mode}:${cardId}`;
  if (seen.includes(key)) return;
  save({ ...log, days: { ...log.days, [day]: (log.days[day] ?? 0) + 1 }, today: { day, seen: [...seen, key] } }, storage);
}

/**
 * Every card worked. `journalled` is the journal's own count for each local
 * day. A finished review run is in both records, so a day takes the larger of
 * the two and never their sum.
 */
export function cardsWorked(log: CardLog, journalled: ReadonlyMap<DayKey, number>): number {
  let earlier = 0;
  const days = new Map(Object.entries(log.days));
  for (const [day, graded] of journalled) {
    if (day < log.since) earlier += graded;
    else days.set(day, Math.max(graded, days.get(day) ?? 0));
  }
  return Math.max(log.before, earlier) + [...days.values()].reduce((sum, count) => sum + count, 0);
}
