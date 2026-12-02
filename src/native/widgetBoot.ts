/**
 * Starts the widget sync in the phone app. Reached only by dynamic import from
 * startPath.ts when the native bridge is present, so the website never loads
 * it, and it does nothing in a native build that lacks the BlueberryWidgets
 * plugin.
 *
 * Listens to three stores, all outside React:
 *  - progress   (src/game/app/progress.ts): streak, today counted, at risk
 *  - decks      (src/game/cards/store.ts):  cards due
 *  - the focus clock (src/lib/useFocusTimer.ts): fires on every clock change,
 *    which also covers focusSession.ts, whose commits happen inside the
 *    clock's phase listeners or right before a clock reset
 * plus the page going to the background (flush now) and coming back (the day
 * may have rolled over).
 */
import type { BlueberryWidgetsPlugin } from './contracts'
import { loadPlugin } from './plugins'
import { bankSession, buildWidgetData, focusMinutesToday, readLedger, writeLedger } from './widgetData'
import { createWidgetSync, type WidgetSync } from './widgetSync'

let running: { sync: WidgetSync; stop: () => void } | null = null

export async function startWidgetSync(): Promise<(() => void) | null> {
  if (running !== null) return running.stop
  const p = (await loadPlugin<BlueberryWidgetsPlugin>('BlueberryWidgets'))?.plugin
  if (p === undefined) return null

  const [{ progress }, { decks }, { dueEverywhere }, { getFocusSession }, { readFocusTimer, subscribeFocusTimer }] =
    await Promise.all([
      import('../game/app/progress'),
      import('../game/cards/store'),
      import('../game/cards/types'),
      import('../lib/focusSession'),
      import('../lib/useFocusTimer'),
    ])
  // A second call may have finished while this one awaited the imports.
  const raced = running as { stop: () => void } | null
  if (raced !== null) return raced.stop

  const storage = (() => {
    try {
      return globalThis.localStorage ?? null
    } catch {
      return null
    }
  })()

  /** Bank a finished session the moment it appears: the summary can be dismissed before the throttled read. */
  const bank = () => {
    const now = Date.now()
    const ledger = readLedger(storage, now)
    const next = bankSession(ledger, getFocusSession().last)
    if (next !== ledger) writeLedger(storage, next)
    return next
  }

  const sync = createWidgetSync({
    read: () => {
      const now = Date.now()
      const ledger = bank()
      const session = getFocusSession()
      const clock = readFocusTimer()
      const active = session.active
      const streak = progress.getSnapshot().economy.streak
      return buildWidgetData({
        now,
        streak: {
          current: streak.current,
          todayCounted: streak.todayCounted,
          atRisk: streak.atRisk,
          milestoneReached: streak.milestoneReached,
        },
        cardsDue: dueEverywhere(decks.getSnapshot(), new Date(now)).length,
        focusMinutesToday: focusMinutesToday(
          ledger,
          active === null ? null : { startedAt: active.startedAt, focusedMs: clock.focusedMs },
        ),
        focusing: active !== null && clock.phase === 'focus',
      })
    },
    write: (json) => p.write({ json }),
  })

  // The clock fires four times a second while running; bank only when `last` changes.
  let seenLast: unknown = undefined
  const onClock = () => {
    const last = getFocusSession().last
    if (last !== seenLast) {
      seenLast = last
      bank()
    }
    sync.notify()
  }
  const onVisibility = () => {
    if (typeof document === 'undefined') return
    if (document.hidden) void sync.flush()
    else sync.notify()
  }

  const offProgress = progress.subscribe(sync.notify)
  const offDecks = decks.subscribe(sync.notify)
  const offClock = subscribeFocusTimer(onClock)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
  sync.notify()

  const stop = () => {
    offProgress()
    offDecks()
    offClock()
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    sync.stop()
    running = null
  }
  running = { sync, stop }
  return stop
}
