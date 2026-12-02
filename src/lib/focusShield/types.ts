/**
 * FocusShield: the one seam between the focus timer and whatever can actually
 * keep a student off other apps (gauntlet 1 Dec, DESIGN.md E4).
 *
 * The UI only ever talks to `focusShield()` (./index.ts). Today that returns the
 * web shield, which can notice the student leaving the page and nothing more,
 * and says so through `capabilities()`. The phone app adds a native shield
 * (iOS FamilyControls, Android usage access) behind the same interface, through
 * a Capacitor plugin, and changes one selector in index.ts.
 */
import type { FocusSchedule } from "../focusSession";

export type ShieldPlatform = "web" | "ios" | "android";

export interface ShieldCapabilities {
  /** Web false. iOS and Android true once the student has authorised it. */
  readonly blockOtherApps: boolean;
  /** A system app picker exists. */
  readonly pickApps: boolean;
  /** A schedule can start a session while the app is closed. */
  readonly scheduleWhileClosed: boolean;
  /** The shield can tell when the student leaves (web: Page Visibility). */
  readonly detectLeave: boolean;
}

export type ShieldAuth = "granted" | "denied" | "notDetermined" | "unsupported";

export interface ShieldSession {
  readonly id: string;
  /** Epoch ms, from the one clock in useFocusTimer. */
  readonly endsAt: number;
  readonly strict: boolean;
  /** Opaque token from the native app picker; never parsed by JS. Null on web. */
  readonly blockSelection: string | null;
}

export type ShieldEvent =
  | { readonly kind: "left"; readonly at: number }
  | { readonly kind: "returned"; readonly at: number }
  /** Native only: the student opened an app the shield covers. */
  | { readonly kind: "blockedAttempt"; readonly at: number; readonly label: string | null }
  | { readonly kind: "ended"; readonly at: number; readonly reason: "time" | "student" | "system" };

export interface FocusShield {
  readonly platform: ShieldPlatform;
  capabilities(): ShieldCapabilities;
  authorization(): Promise<ShieldAuth>;
  /** Must be called from a tap: the OS refuses a prompt no gesture started. */
  requestAuthorization(): Promise<ShieldAuth>;
  /** Null when cancelled or unsupported. */
  pickApps(current: string | null): Promise<string | null>;
  begin(session: ShieldSession): Promise<void>;
  end(reason: "time" | "student"): Promise<void>;
  /** Web: stores only. Native: DeviceActivity schedules. */
  schedule(rules: readonly FocusSchedule[]): Promise<void>;
  subscribe(listener: (event: ShieldEvent) => void): () => void;
}
