/**
 * The contracts every native piece implements. Types only: importing this file
 * ships no code, so the website can import it freely.
 *
 * Full prose: reports/native-dec01/CONTRACT.md.
 *
 * Two Capacitor plugins, each one small:
 *   - BlueberryShield: app blocking (iOS FamilyControls / ManagedSettings,
 *     Android UsageStats + overlay). Its JS face is the FocusShield interface
 *     gauntlet 3 designed (reports/gauntlet-dec01/DESIGN.md, E4), which lives in
 *     src/lib/focusShield/types.ts once gauntlet 3 lands it. The shapes below
 *     mirror that file exactly so the native run can build before it exists;
 *     when it lands, nativeShield.ts imports from there and these copies go.
 *   - BlueberryWidgets: one write of WidgetData into storage a home-screen
 *     widget can read (iOS App Group UserDefaults, Android SharedPreferences),
 *     then a reload of the widget timelines.
 *
 * Rules for every implementation:
 *   - Platform detection is Capacitor.isNativePlatform(), and everything that
 *     touches @capacitor/core or registerPlugin is reached by dynamic import
 *     only, so the website bundle carries no native code.
 *   - Times are epoch milliseconds from the one clock (useFocusTimer).
 *   - App selections are opaque strings. JS never parses them (iOS forbids
 *     reading app names from a FamilyActivitySelection).
 *   - No secret, key or team id in any of this, or in a VITE_ variable.
 */

/* ------------------------------------------------------------------ */
/* FocusShield: gauntlet 3's types (DESIGN.md E4), now landed in       */
/* src/lib/focusShield/types.ts and src/lib/focusSession.ts. The       */
/* mirrored copies that stood here are gone; these are re-exports.     */
/* ------------------------------------------------------------------ */

import type { FocusSchedule } from '../lib/focusSession'
import type { ShieldCapabilities, ShieldAuth, ShieldSession, ShieldEvent } from '../lib/focusShield/types'

export type {
  FocusShield,
  ShieldPlatform,
  ShieldCapabilities,
  ShieldAuth,
  ShieldSession,
  ShieldEvent,
} from '../lib/focusShield/types'
export type { FocusSchedule, FocusPresetId } from '../lib/focusSession'

/** The native side also needs the app selection a rule blocks. */
export type ShieldSchedule = FocusSchedule & { readonly blockSelection: string | null }

/**
 * The raw Capacitor plugin `BlueberryShield` that nativeShield.ts wraps into a
 * FocusShield. Capacitor methods take and return one object each, so the
 * arguments are boxed; the wrapper unboxes them.
 */
export interface BlueberryShieldPlugin {
  capabilities(): Promise<ShieldCapabilities>
  authorization(): Promise<{ auth: ShieldAuth }>
  requestAuthorization(): Promise<{ auth: ShieldAuth }>
  pickApps(options: { current: string | null }): Promise<{ selection: string | null }>
  begin(options: { session: ShieldSession }): Promise<void>
  end(options: { reason: 'time' | 'student' }): Promise<void>
  schedule(options: { rules: readonly ShieldSchedule[] }): Promise<void>
  /** Current state, so the app can recover after a relaunch mid-session. */
  status(): Promise<{ active: boolean; session: ShieldSession | null }>
  /** Capacitor listener; the wrapper turns it into subscribe(). */
  addListener(
    eventName: 'shieldEvent',
    listener: (event: ShieldEvent) => void,
  ): Promise<{ remove: () => Promise<void> }>
}

/* ------------------------------------------------------------------ */
/* Widgets                                                             */
/* ------------------------------------------------------------------ */

/** Bloom's mood on the widget. Picked by the app, drawn by the widget. */
export type BloomMood = 'happy' | 'calm' | 'sleepy' | 'proud' | 'worried'

/**
 * Everything a home-screen widget shows. Written whole each time (never
 * patched), as one JSON string under WIDGET_DATA_KEY.
 */
export interface WidgetData {
  readonly version: 1
  readonly streak: number // days in a row
  readonly cardsDue: number // flashcards due now
  readonly focusMinutesToday: number
  readonly bloomMood: BloomMood
  readonly updatedAt: number // epoch ms; the widget greys out data older than a day
}

/** Storage names both platforms share. Not secrets: identifiers only. */
export const WIDGET_STORE = {
  /** iOS App Group the app and the widget extension both join. */
  iosAppGroup: 'group.dev.andliu.blueberry',
  /** Android SharedPreferences file name. */
  androidPrefs: 'blueberry_widget',
  /** Key under which the JSON lives on both. */
  key: 'widgetData',
} as const

export interface BlueberryWidgetsPlugin {
  /** Stores the JSON and asks the OS to redraw every Blueberry widget. */
  write(options: { json: string }): Promise<void>
  /** What the widget would read now, for tests and the debug screen. */
  read(): Promise<{ json: string | null }>
}
