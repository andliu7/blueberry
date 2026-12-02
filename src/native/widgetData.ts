/**
 * WidgetData, derived. Pure: no store, no clock, no storage of its own except
 * the small focus ledger below, which takes its storage as an argument.
 *
 * Where each number comes from (the stores are read in widgetBoot.ts):
 *  - streak:            progress.getSnapshot().economy.streak.current
 *  - cardsDue:          dueEverywhere(decks.getSnapshot(), now).length, the
 *                       same count the Cards tab deals from (suspended skip)
 *  - focusMinutesToday: the focus ledger: finished sessions that started
 *                       today (their `focusedMs`, away time already taken
 *                       off) plus the running session's clock
 *  - bloomMood:         bloomMood() below, one rule per mood, first match wins
 */
import type { BloomMood, WidgetData } from './contracts'

export interface StreakFacts {
  readonly current: number
  readonly todayCounted: boolean
  readonly atRisk: boolean
  readonly milestoneReached: number | null
}

export interface WidgetInputs {
  readonly streak: StreakFacts
  readonly cardsDue: number
  readonly focusMinutesToday: number
  /** A focus session is running right now. */
  readonly focusing: boolean
  /** Epoch ms. */
  readonly now: number
}

/**
 * Bloom's mood, first match wins:
 *   proud    today's count crossed a streak milestone
 *   calm     a focus session is running
 *   worried  the goal is unmet and it is late enough that the streak is at risk
 *   happy    today already counts toward the streak
 *   sleepy   nothing yet today and it is 22:00 to 05:59 local
 *   calm     otherwise
 */
export function bloomMood(i: WidgetInputs): BloomMood {
  if (i.streak.todayCounted && i.streak.milestoneReached !== null) return 'proud'
  if (i.focusing) return 'calm'
  if (i.streak.atRisk && i.streak.current > 0) return 'worried'
  if (i.streak.todayCounted) return 'happy'
  const hour = new Date(i.now).getHours()
  if (hour >= 22 || hour < 6) return 'sleepy'
  return 'calm'
}

const count = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)

export function buildWidgetData(i: WidgetInputs): WidgetData {
  return {
    version: 1,
    streak: count(i.streak.current),
    cardsDue: count(i.cardsDue),
    focusMinutesToday: count(i.focusMinutesToday),
    bloomMood: bloomMood(i),
    updatedAt: i.now,
  }
}

/** Same numbers and mood, ignoring updatedAt. */
export function sameContent(a: WidgetData | null, b: WidgetData): boolean {
  return (
    a !== null &&
    a.streak === b.streak &&
    a.cardsDue === b.cardsDue &&
    a.focusMinutesToday === b.focusMinutesToday &&
    a.bloomMood === b.bloomMood
  )
}

/* ------------------------------------------------------------------ */
/* Focus ledger                                                        */
/* ------------------------------------------------------------------ */

/**
 * The app keeps only the LAST finished focus session (focusSession.ts `last`,
 * cleared when the summary is dismissed), so "minutes today" needs its own
 * tally. Each finished session is banked once, keyed by its start instant,
 * under the local day it started on; a new day starts an empty ledger.
 */
export interface FocusLedger {
  readonly day: string // YYYY-MM-DD, local
  readonly banked: Readonly<Record<string, number>> // startedAt -> focused ms
}

export const FOCUS_LEDGER_KEY = 'blueberry.widget.focusday.v1'

export function localDay(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function readLedger(storage: Pick<Storage, 'getItem'> | null, now: number): FocusLedger {
  const day = localDay(now)
  try {
    const raw = storage?.getItem(FOCUS_LEDGER_KEY)
    if (raw) {
      const data = JSON.parse(raw) as Partial<FocusLedger>
      if (data.day === day && data.banked !== null && typeof data.banked === 'object') return { day, banked: data.banked }
    }
  } catch {
    /* unreadable: start the day over */
  }
  return { day, banked: {} }
}

export function writeLedger(storage: Pick<Storage, 'setItem'> | null, ledger: FocusLedger): void {
  try {
    storage?.setItem(FOCUS_LEDGER_KEY, JSON.stringify(ledger))
  } catch {
    /* blocked storage: the widget undercounts, nothing breaks */
  }
}

/** Banks a finished session if it started today and is not banked yet. Returns the same object when nothing changed. */
export function bankSession(
  ledger: FocusLedger,
  log: { readonly startedAt: number; readonly focusedMs: number } | null,
): FocusLedger {
  if (log === null || localDay(log.startedAt) !== ledger.day) return ledger
  const key = String(log.startedAt)
  if (ledger.banked[key] !== undefined) return ledger
  return { day: ledger.day, banked: { ...ledger.banked, [key]: Math.max(0, log.focusedMs) } }
}

/** Whole minutes focused today: banked sessions plus a running one that started today. */
export function focusMinutesToday(
  ledger: FocusLedger,
  running: { readonly startedAt: number; readonly focusedMs: number } | null,
): number {
  let ms = 0
  for (const v of Object.values(ledger.banked)) if (Number.isFinite(v)) ms += v
  if (running !== null && localDay(running.startedAt) === ledger.day && ledger.banked[String(running.startedAt)] === undefined) {
    ms += Math.max(0, running.focusedMs)
  }
  return Math.floor(ms / 60_000)
}
