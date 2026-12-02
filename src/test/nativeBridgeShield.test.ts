import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BlueberryShieldPlugin, ShieldEvent } from '@/native/contracts'
import { blockAppsLine, createNativeShield, getFocusShield, nativeShieldPlatform, WEB_CAPABILITIES } from '@/native/shield'
import { createWebShield } from '@/lib/focusShield/webShield'

// src/native/shield.ts (the bridge piece). Not src/test/nativeShield.test.ts,
// which tests src/lib/focusShield/nativeShield.ts from the Android piece.

type Listener = (event: ShieldEvent) => void

function fakePlugin(over: Partial<BlueberryShieldPlugin> = {}) {
  let listener: Listener | null = null
  const plugin = {
    capabilities: vi.fn(async () => ({ blockOtherApps: false, pickApps: true, scheduleWhileClosed: true, detectLeave: false })),
    authorization: vi.fn(async () => ({ auth: 'notDetermined' as const })),
    requestAuthorization: vi.fn(async () => ({ auth: 'granted' as const })),
    pickApps: vi.fn(async ({ current }: { current: string | null }) => ({ selection: `${current ?? ''}+tok` })),
    begin: vi.fn(async () => undefined),
    end: vi.fn(async () => undefined),
    schedule: vi.fn(async () => undefined),
    status: vi.fn(async () => ({ active: false, session: null })),
    addListener: vi.fn(async (_name: 'shieldEvent', l: Listener) => {
      listener = l
      return { remove: async () => undefined }
    }),
    ...over,
  }
  return { plugin, fire: (e: ShieldEvent) => listener?.(e) }
}

const session = { id: 's1', endsAt: 2_000_000, strict: true, blockSelection: 'opaque' }
const page = () => createWebShield(undefined)

afterEach(() => {
  delete (globalThis as { Capacitor?: unknown }).Capacitor
})

describe('bridge shield over BlueberryShield', () => {
  it('reports web capabilities until the plugin answers, then the plugin’s', async () => {
    const { plugin } = fakePlugin()
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page() })
    expect(shield.capabilities()).toEqual(WEB_CAPABILITIES)
    await shield.authorization()
    expect(shield.platform).toBe('ios')
    // detectLeave stays true: the page still notices leaving.
    expect(shield.capabilities()).toEqual({ blockOtherApps: false, pickApps: true, scheduleWhileClosed: true, detectLeave: true })
  })

  it('refreshes capabilities after authorisation', async () => {
    let authorised = false
    const { plugin } = fakePlugin({
      capabilities: vi.fn(async () => ({ blockOtherApps: authorised, pickApps: true, scheduleWhileClosed: true, detectLeave: true })),
    })
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page() })
    await shield.authorization()
    expect(shield.capabilities().blockOtherApps).toBe(false)
    authorised = true
    expect(await shield.requestAuthorization()).toBe('granted')
    expect(shield.capabilities().blockOtherApps).toBe(true)
  })

  it('unboxes every call and passes the selection through untouched', async () => {
    const { plugin } = fakePlugin()
    const shield = createNativeShield('android', { load: async () => ({ plugin }), page: page(), blockSelection: async () => 'plan-sel' })
    expect(await shield.pickApps('a')).toBe('a+tok')
    await shield.begin(session)
    expect(plugin.begin).toHaveBeenCalledWith({ session })
    await shield.end('student')
    expect(plugin.end).toHaveBeenCalledWith({ reason: 'student' })
    const rule = { id: 'r', days: [1, 3] as const, start: '18:00', minutes: 50, preset: 'deep' as const, strict: false }
    await shield.schedule([rule])
    expect(plugin.schedule).toHaveBeenCalledWith({ rules: [{ ...rule, blockSelection: 'plan-sel' }] })
  })

  it('forwards blocked attempts and system ends, not the plugin’s own leaves', async () => {
    const { plugin, fire } = fakePlugin()
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page() })
    const seen: ShieldEvent[] = []
    shield.subscribe((e) => seen.push(e))
    await shield.authorization()
    fire({ kind: 'left', at: 1 })
    fire({ kind: 'blockedAttempt', at: 2, label: null })
    fire({ kind: 'ended', at: 3, reason: 'time' })
    fire({ kind: 'ended', at: 4, reason: 'system' })
    expect(seen.map((e) => e.at)).toEqual([2, 4])
  })

  it('still emits the page’s own ended event on end()', async () => {
    const { plugin } = fakePlugin()
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page() })
    const seen: ShieldEvent[] = []
    shield.subscribe((e) => seen.push(e))
    await shield.begin(session)
    await shield.end('time')
    expect(seen).toEqual([expect.objectContaining({ kind: 'ended', reason: 'time' })])
  })

  it('clears an OS shield that outlived its session after a relaunch', async () => {
    const { plugin } = fakePlugin({ status: vi.fn(async () => ({ active: true, session: { ...session, endsAt: 10 } })) })
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page(), now: () => 100 })
    await shield.authorization()
    expect(plugin.end).toHaveBeenCalledWith({ reason: 'time' })
  })

  it('never throws when the plugin fails, and the page shield keeps working', async () => {
    const boom = async () => {
      throw new Error('denied')
    }
    const { plugin } = fakePlugin({ begin: vi.fn(boom), pickApps: vi.fn(boom), requestAuthorization: vi.fn(boom) })
    const warn = vi.fn()
    const shield = createNativeShield('ios', { load: async () => ({ plugin }), page: page(), warn })
    await expect(shield.begin(session)).resolves.toBeUndefined()
    expect(await shield.pickApps(null)).toBeNull()
    expect(await shield.requestAuthorization()).toBe('denied')
    expect(warn).toHaveBeenCalled()
  })

  it('behaves as the web shield when the build has no plugin', async () => {
    const shield = createNativeShield('ios', { load: async () => null, page: page() })
    expect(await shield.authorization()).toBe('unsupported')
    expect(await shield.pickApps('x')).toBeNull()
    expect(shield.platform).toBe('web')
    expect(shield.capabilities()).toEqual(WEB_CAPABILITIES)
  })
})

describe('picking the shield', () => {
  const g = globalThis as { Capacitor?: unknown }

  it('is the web shield on the website', () => {
    expect(nativeShieldPlatform()).toBeNull()
    expect(getFocusShield().platform).toBe('web')
  })

  it('is the web shield in a phone build without the plugin', () => {
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', PluginHeaders: [] }
    expect(nativeShieldPlatform()).toBeNull()
  })

  it('is native when the bridge lists BlueberryShield, before anything called registerPlugin', () => {
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', PluginHeaders: [{ name: 'BlueberryShield' }], Plugins: {} }
    expect(nativeShieldPlatform()).toBe('android')
  })
})

describe('the Block apps line', () => {
  it('promises nothing on the web', () => {
    expect(blockAppsLine('web', WEB_CAPABILITIES, 'unsupported')).toBe('Blocking other apps works in the phone app.')
  })
  it('names the right permission per phone', () => {
    expect(blockAppsLine('ios', WEB_CAPABILITIES, 'denied')).toMatch(/Screen Time access/)
    expect(blockAppsLine('android', WEB_CAPABILITIES, 'notDetermined')).toMatch(/Usage access/)
  })
})
