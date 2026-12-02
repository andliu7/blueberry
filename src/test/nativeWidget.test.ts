import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  bankSession,
  bloomMood,
  buildWidgetData,
  FOCUS_LEDGER_KEY,
  focusMinutesToday,
  localDay,
  readLedger,
  writeLedger,
  type WidgetInputs,
} from '@/native/widgetData'
import { createWidgetSync } from '@/native/widgetSync'
import type { WidgetData } from '@/native/contracts'

const noon = new Date(2026, 11, 1, 12, 0, 0).getTime()
const streak = { current: 4, todayCounted: false, atRisk: false, milestoneReached: null }
const base: WidgetInputs = { streak, cardsDue: 3, focusMinutesToday: 0, focusing: false, now: noon }

function memoryStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('WidgetData', () => {
  it('has the contract shape and clamps junk numbers', () => {
    expect(buildWidgetData({ ...base, cardsDue: -2, focusMinutesToday: Number.NaN })).toEqual({
      version: 1,
      streak: 4,
      cardsDue: 0,
      focusMinutesToday: 0,
      bloomMood: 'calm',
      updatedAt: noon,
    })
  })

  it('picks the mood by the first rule that matches', () => {
    expect(bloomMood({ ...base, streak: { ...streak, todayCounted: true, milestoneReached: 7 } })).toBe('proud')
    expect(bloomMood({ ...base, focusing: true, streak: { ...streak, atRisk: true } })).toBe('calm')
    expect(bloomMood({ ...base, streak: { ...streak, atRisk: true } })).toBe('worried')
    expect(bloomMood({ ...base, streak: { ...streak, current: 0, atRisk: true } })).toBe('calm')
    expect(bloomMood({ ...base, streak: { ...streak, todayCounted: true } })).toBe('happy')
    expect(bloomMood({ ...base, now: new Date(2026, 11, 1, 23, 0).getTime() })).toBe('sleepy')
  })
})

describe('focus ledger', () => {
  it('banks each finished session once and adds the running one', () => {
    let ledger = readLedger(null, noon)
    ledger = bankSession(ledger, { startedAt: noon - 3_600_000, focusedMs: 25 * 60_000 })
    const again = bankSession(ledger, { startedAt: noon - 3_600_000, focusedMs: 25 * 60_000 })
    expect(again).toBe(ledger)
    expect(focusMinutesToday(ledger, { startedAt: noon - 60_000, focusedMs: 10 * 60_000 + 59_000 })).toBe(35)
  })

  it('ignores sessions from another day and starts each day empty', () => {
    const yesterday = noon - 24 * 3_600_000
    const s = memoryStorage()
    writeLedger(s, bankSession(readLedger(s, yesterday), { startedAt: yesterday, focusedMs: 50 * 60_000 }))
    expect(JSON.parse(s.m.get(FOCUS_LEDGER_KEY) ?? '{}').day).toBe(localDay(yesterday))
    const today = readLedger(s, noon)
    expect(today.banked).toEqual({})
    expect(bankSession(today, { startedAt: yesterday, focusedMs: 1 })).toBe(today)
  })

  it('survives unreadable storage', () => {
    const broken = { getItem: () => '{not json' }
    expect(readLedger(broken, noon).banked).toEqual({})
  })
})

describe('throttled widget sync', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('writes at most once per throttle window, only when content changes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(noon)
    let due = 3
    const write = vi.fn(async (_json: string) => undefined)
    const sync = createWidgetSync({ read: () => buildWidgetData({ ...base, cardsDue: due, now: Date.now() }), write, throttleMs: 5_000 })

    sync.notify()
    await vi.advanceTimersByTimeAsync(0)
    expect(write).toHaveBeenCalledTimes(1)
    expect((JSON.parse(write.mock.calls[0][0]) as WidgetData).cardsDue).toBe(3)

    // A burst inside the window: one write at the end of it, with the latest number.
    due = 2
    for (let i = 0; i < 20; i++) sync.notify()
    due = 1
    await vi.advanceTimersByTimeAsync(4_999)
    expect(write).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(write).toHaveBeenCalledTimes(2)
    expect((JSON.parse(write.mock.calls[1][0]) as WidgetData).cardsDue).toBe(1)

    // Same content: no write.
    sync.notify()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(write).toHaveBeenCalledTimes(2)
    sync.stop()
  })

  it('refreshes the stamp of unchanged data after refreshMs, and flushes on demand', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(noon)
    const write = vi.fn(async (_json: string) => undefined)
    const sync = createWidgetSync({ read: () => buildWidgetData({ ...base, now: Date.now() }), write, refreshMs: 60_000 })
    await sync.flush()
    expect(write).toHaveBeenCalledTimes(1)
    vi.setSystemTime(noon + 61_000)
    await sync.flush()
    expect(write).toHaveBeenCalledTimes(2)
    sync.stop()
  })

  it('retries after a failed write instead of believing it landed', async () => {
    const write = vi.fn(async (_json: string) => undefined).mockRejectedValueOnce(new Error('no app group'))
    const warn = vi.fn()
    const sync = createWidgetSync({ read: () => buildWidgetData(base), write, warn })
    await sync.flush()
    await sync.flush()
    expect(write).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledOnce()
  })
})
