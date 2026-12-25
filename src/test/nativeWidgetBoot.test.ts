import { describe, expect, it, vi } from 'vitest'

const writes = vi.hoisted(() => [] as string[])

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: (n: string) => n === 'BlueberryWidgets' },
  registerPlugin: () =>
    new Proxy(
      {},
      {
        get: (_t, prop) =>
          prop === 'write' ? async ({ json }: { json: string }) => void writes.push(json) : prop === 'then' ? () => undefined : undefined,
      },
    ),
}))

import { startWidgetSync } from '@/native/widgetBoot'
import { progress } from '@/game/app/progress'
import { decks, PERSONAL_DECK_ID } from '@/game/cards/store'

describe('widget boot, against the real stores', () => {
  it('writes WidgetData from progress, cards and the focus clock, and again when progress changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const stop = await startWidgetSync()
    expect(stop).not.toBeNull()
    await vi.advanceTimersByTimeAsync(0)
    expect(writes.length).toBe(1)
    const data = JSON.parse(writes[0])
    expect(data).toMatchObject({ version: 1, focusMinutesToday: 0 })
    expect(typeof data.streak).toBe('number')
    expect(typeof data.cardsDue).toBe('number')
    expect(['happy', 'calm', 'sleepy', 'proud', 'worried']).toContain(data.bloomMood)

    progress.reset()
    await vi.advanceTimersByTimeAsync(6_000)
    // Same numbers after a reset of an empty store: throttled read, no redundant write.
    expect(writes.length).toBe(1)

    // A saved card in a planned deck is due at once: the widget's count follows within the throttle window.
    const card = { id: 'c-widget-test', front: 'q', back: 'a', why: '', tags: [], source: { kind: 'mistake', beatId: 'b' } }
    decks.saveCard(card as unknown as Parameters<typeof decks.saveCard>[0], PERSONAL_DECK_ID)
    decks.setInPlan(PERSONAL_DECK_ID, true)
    await vi.advanceTimersByTimeAsync(6_000)
    expect(writes.length).toBe(2)
    expect(JSON.parse(writes[1]).cardsDue).toBe(data.cardsDue + 1)
    stop?.()
    vi.useRealTimers()
  })
})
