/**
 * The native slot: the phone app's shield over the `BlueberryShield` Capacitor
 * plugin, built by the native run in src/native/shield.ts (NOTES-bridge.md).
 * It reaches `@capacitor/core` only by dynamic import, so the website loads no
 * plugin code; `nativeShieldPlatform()` is the synchronous selector test.
 */
export { blockAppsLine, createNativeShield, nativeShieldPlatform } from "../../native/shield";
