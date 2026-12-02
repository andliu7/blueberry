/**
 * The native FocusShield: gauntlet 3's interface (src/lib/focusShield/types.ts,
 * DESIGN.md E4) over the `BlueberryShield` Capacitor plugin.
 *
 * Wiring: gauntlet 3's src/lib/focusShield/nativeShield.ts becomes the one line
 *   export { createNativeShield } from "../../native/shield";
 * (see reports/native-dec01/NOTES-bridge.md for the index.ts selector fix).
 *
 * How it splits the work:
 *  - The page still detects leaving with the web shield (Page Visibility works
 *    inside the app's web view), so `left` / `returned` come from there, and the
 *    session wiring in focusSession.ts records them exactly as on the website.
 *  - The plugin does what a page cannot: authorise, pick apps, apply the shield
 *    in `begin`, clear it in `end`, run schedules while the app is closed. From
 *    the plugin's events only `blockedAttempt` and `ended` with reason `system`
 *    are forwarded; `left`/`returned`/time or student `ended` would duplicate
 *    what the page already says.
 *  - Until the plugin answers, and for good if the build has no plugin, the
 *    capabilities are the web's, so the UI never promises blocking it cannot do.
 *  - It never throws: a refused begin still leaves the page's own leave
 *    detection running, and the student's timer is not the plugin's to break.
 *
 * Synchronous to build (focusShield() is synchronous), asynchronous inside:
 * every method awaits the plugin load that starts at creation.
 */
import type { FocusSchedule } from '../lib/focusSession'
import type { FocusShield, ShieldAuth, ShieldCapabilities, ShieldEvent, ShieldPlatform } from '../lib/focusShield/types'
import { createWebShield } from '../lib/focusShield/webShield'
import type { BlueberryShieldPlugin } from './contracts'
import { loadPlugin, type PluginBox } from './plugins'

export const WEB_CAPABILITIES: ShieldCapabilities = Object.freeze({
  blockOtherApps: false,
  pickApps: false,
  scheduleWhileClosed: false,
  detectLeave: true,
})

export interface NativeShieldDeps {
  /** The plugin, boxed (see plugins.ts for why), or null when the build lacks it. */
  readonly load?: () => Promise<PluginBox<BlueberryShieldPlugin>>
  /** The page-level shield that notices leaving. */
  readonly page?: FocusShield
  /** The plan's app selection, which every schedule rule blocks. */
  readonly blockSelection?: () => Promise<string | null>
  readonly now?: () => number
  readonly warn?: (message: string, error: unknown) => void
}

async function planSelection(): Promise<string | null> {
  // Dynamic: focusSession imports focusShield, which imports this file.
  const { getFocusSession } = await import('../lib/focusSession')
  return getFocusSession().plan.blockSelection
}

export function createNativeShield(platform: Exclude<ShieldPlatform, 'web'>, deps: NativeShieldDeps = {}): FocusShield {
  const page = deps.page ?? createWebShield()
  const now = deps.now ?? Date.now
  const warn = deps.warn ?? ((message, error) => console.warn(`[BlueberryShield] ${message}`, error))
  const listeners = new Set<(event: ShieldEvent) => void>()
  const emit = (event: ShieldEvent) => listeners.forEach((l) => l(event))

  let caps: ShieldCapabilities = WEB_CAPABILITIES
  let native = false

  page.subscribe(emit)

  const refreshCaps = async (p: BlueberryShieldPlugin) => {
    try {
      const c = await p.capabilities()
      caps = Object.freeze({
        blockOtherApps: c.blockOtherApps === true,
        pickApps: c.pickApps === true,
        scheduleWhileClosed: c.scheduleWhileClosed === true,
        detectLeave: true,
      })
    } catch (error) {
      warn('capabilities failed', error)
    }
  }

  const ready: Promise<PluginBox<BlueberryShieldPlugin>> = (async () => {
    const box = await (deps.load ?? (() => loadPlugin<BlueberryShieldPlugin>('BlueberryShield')))()
    const p = box?.plugin
    if (p === undefined) return null
    native = true
    await refreshCaps(p)
    try {
      await p.addListener('shieldEvent', (event) => {
        if (event.kind === 'blockedAttempt') emit(event)
        else if (event.kind === 'ended' && event.reason === 'system') emit(event)
      })
    } catch (error) {
      warn('addListener failed', error)
    }
    // A relaunch after the session's end: the OS shield must not outlive it.
    // A still-running session is re-begun by focusSession's wiring with its id.
    try {
      const s = await p.status()
      if (s.active && s.session !== null && s.session.endsAt <= now()) await p.end({ reason: 'time' })
    } catch (error) {
      warn('status failed', error)
    }
    return box
  })()

  const plugin = async (): Promise<PluginBox<BlueberryShieldPlugin>> => ready

  return {
    get platform(): ShieldPlatform {
      return native ? platform : 'web'
    },
    capabilities: () => caps,
    async authorization(): Promise<ShieldAuth> {
      const p = (await plugin())?.plugin
      if (p === undefined) return 'unsupported'
      try {
        return (await p.authorization()).auth
      } catch (error) {
        warn('authorization failed', error)
        return 'notDetermined'
      }
    },
    async requestAuthorization(): Promise<ShieldAuth> {
      const p = (await plugin())?.plugin
      if (p === undefined) return 'unsupported'
      try {
        const { auth } = await p.requestAuthorization()
        await refreshCaps(p)
        return auth
      } catch (error) {
        warn('requestAuthorization failed', error)
        return 'denied'
      }
    },
    async pickApps(current) {
      const p = (await plugin())?.plugin
      if (p === undefined) return null
      try {
        return (await p.pickApps({ current })).selection
      } catch (error) {
        warn('pickApps failed', error)
        return null
      }
    },
    async begin(session) {
      await page.begin(session)
      const p = (await plugin())?.plugin
      if (p === undefined) return
      try {
        await p.begin({ session })
      } catch (error) {
        warn('begin failed', error)
      }
    },
    async end(reason) {
      const p = (await plugin())?.plugin
      if (p !== undefined) {
        try {
          await p.end({ reason })
        } catch (error) {
          warn('end failed', error)
        }
      }
      await page.end(reason)
    },
    async schedule(rules: readonly FocusSchedule[]) {
      await page.schedule(rules)
      const p = (await plugin())?.plugin
      if (p === undefined) return
      try {
        const blockSelection = await (deps.blockSelection ?? planSelection)()
        await p.schedule({ rules: rules.map((r) => ({ ...r, blockSelection })) })
      } catch (error) {
        warn('schedule failed', error)
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

type CapacitorGlobal = {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  PluginHeaders?: readonly { readonly name: string }[]
}

/** Whether this is the phone app AND its native build carries BlueberryShield. Synchronous, imports nothing. */
export function nativeShieldPlatform(): Exclude<ShieldPlatform, 'web'> | null {
  const cap = (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor
  if (cap?.isNativePlatform?.() !== true) return null
  // The bridge injects PluginHeaders before any page script runs.
  // Capacitor.Plugins.X only appears after registerPlugin, so it cannot be the test.
  if (cap.PluginHeaders?.some((h) => h.name === 'BlueberryShield') !== true) return null
  return cap.getPlatform?.() === 'android' ? 'android' : 'ios'
}

/**
 * Builds the right shield for this runtime, uncached: the native one in a
 * phone build that has the plugin, else the web one. focusShield() in
 * src/lib/focusShield/index.ts keeps the single instance and calls this.
 */
export function getFocusShield(): FocusShield {
  const platform = nativeShieldPlatform()
  return platform === null ? createWebShield() : createNativeShield(platform)
}

/**
 * The plain line the Block apps sheet shows, from what the shield can do. The
 * web line is DESIGN.md E4's, word for word; it promises no date.
 */
export function blockAppsLine(platform: ShieldPlatform, caps: ShieldCapabilities, auth: ShieldAuth): string {
  if (platform === 'web') return 'Blocking other apps works in the phone app.'
  const access = platform === 'ios' ? 'Screen Time access' : 'Usage access'
  if (caps.blockOtherApps) return 'Other apps stay locked until the timer ends.'
  if (auth === 'denied') return `Blocking other apps is off. Turn on ${access} for Blueberry in Settings.`
  if (auth === 'notDetermined') return `Allow ${access} to block other apps while you focus.`
  return 'Blocking other apps is not available on this phone.'
}
