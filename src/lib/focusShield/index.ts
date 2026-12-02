/**
 * `focusShield()`: the only way the UI reaches a shield. Picks by runtime: the
 * native plugin when the app runs inside Capacitor and its native build carries
 * BlueberryShield, else the web shield. One instance per page.
 *
 * The test is `nativeShieldPlatform()`, which reads `Capacitor.PluginHeaders`
 * (injected by the bridge before any page script runs). `Capacitor.Plugins.X`
 * only appears after `registerPlugin`, so it can never be the test.
 */
import { createNativeShield, nativeShieldPlatform } from "./nativeShield";
import { createWebShield } from "./webShield";
import type { FocusShield } from "./types";

export type * from "./types";
export { blockAppsLine } from "./nativeShield";

let instance: FocusShield | null = null;

export function focusShield(): FocusShield {
  if (instance !== null) return instance;
  const platform = nativeShieldPlatform();
  instance = platform === null ? createWebShield() : createNativeShield(platform);
  return instance;
}

/** Tests only. */
export function resetFocusShieldForTests(next: FocusShield | null = null) {
  instance = next;
}
