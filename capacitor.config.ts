import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The native shell (iOS and Android) around the same web build the site ships.
 *
 * webDir is the Vite output. vite.config.ts builds with `base: './'`, so every
 * asset URL is relative and the bundle loads from the web view's own origin
 * (https://localhost on Android, capacitor://localhost on iOS) unchanged.
 *
 * The app opens on the game, not the marketing home: src/native/startPath.ts
 * sets `#/app` before the router reads the hash, and only when the native
 * bridge is present. The website build and the Pages deploy are untouched.
 *
 * No secret, key, signing identity or team id belongs here; signing comes later
 * from GitHub secrets the owner adds (see reports/native-dec01/CONTRACT.md).
 */
const config: CapacitorConfig = {
  appId: 'dev.andliu.blueberry',
  appName: 'Blueberry',
  webDir: 'dist',
}

export default config
