/**
 * The throttled widget writer. Stores call `notify()` as often as they like
 * (the focus clock fires four times a second while it runs); at most one write
 * goes out per `throttleMs`, and only when the numbers or the mood changed, or
 * the last write is older than `refreshMs` (the widget greys out data older
 * than a day, so a quiet app still refreshes its stamp now and then).
 *
 * No store and no plugin is imported here: widgetBoot.ts passes them in, which
 * is what lets the tests drive it with fakes and a fake clock.
 */
import type { WidgetData } from './contracts'
import { sameContent } from './widgetData'

export interface WidgetSyncOptions {
  /** Builds the current WidgetData. Called only when a write is due. */
  readonly read: () => WidgetData
  /** The plugin write, with the JSON already made. */
  readonly write: (json: string) => Promise<void>
  readonly throttleMs?: number
  readonly refreshMs?: number
  readonly now?: () => number
  readonly warn?: (message: string, error: unknown) => void
}

export interface WidgetSync {
  /** Something changed; a write follows within throttleMs if the content moved. */
  notify(): void
  /** Write now if due (the app is going to the background). */
  flush(): Promise<void>
  stop(): void
}

export const WIDGET_THROTTLE_MS = 5_000
export const WIDGET_REFRESH_MS = 30 * 60_000

export function createWidgetSync(options: WidgetSyncOptions): WidgetSync {
  const throttleMs = options.throttleMs ?? WIDGET_THROTTLE_MS
  const refreshMs = options.refreshMs ?? WIDGET_REFRESH_MS
  const now = options.now ?? Date.now
  const warn = options.warn ?? ((message, error) => console.warn(`[BlueberryWidgets] ${message}`, error))

  let last: WidgetData | null = null
  /** Reads are throttled too, not only writes: read() walks every card. */
  let lastRunAt = -Infinity
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  let inFlight: Promise<void> = Promise.resolve()

  const writeIfDue = async () => {
    if (stopped) return
    let data: WidgetData
    try {
      data = options.read()
    } catch (error) {
      warn('read failed', error)
      return
    }
    if (sameContent(last, data) && data.updatedAt - (last?.updatedAt ?? 0) < refreshMs) return
    try {
      await options.write(JSON.stringify(data))
      last = data
    } catch (error) {
      warn('write failed', error)
    }
  }

  const run = () => {
    timer = null
    lastRunAt = now()
    inFlight = inFlight.then(writeIfDue)
  }

  return {
    notify() {
      if (stopped || timer !== null) return
      const wait = Math.max(0, lastRunAt + throttleMs - now())
      timer = setTimeout(run, wait)
    },
    async flush() {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      inFlight = inFlight.then(writeIfDue)
      await inFlight
    },
    stop() {
      stopped = true
      if (timer !== null) clearTimeout(timer)
      timer = null
    },
  }
}
