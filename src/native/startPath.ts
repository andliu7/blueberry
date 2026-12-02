/**
 * Native start path. Imported first by src/main.tsx so it runs before the
 * router reads the hash.
 *
 * Inside the Capacitor shell the web view loads index.html with no hash, which
 * is the marketing home. The app is the game, so an empty hash becomes `#/app`
 * (src/game/app/routes.ts; AppGate sends a signed-out visitor on to #/signin).
 *
 * It reads the `Capacitor` global the native bridge injects before any page
 * script, instead of importing @capacitor/core, so the website loads no native
 * code at all. On the website the global is absent and this does nothing.
 */
type CapacitorGlobal = { isNativePlatform?: () => boolean }

export function isNativeShell(): boolean {
  const cap = (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor
  return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform()
}

export function applyNativeStartPath(): void {
  if (!isNativeShell()) return
  const hash = window.location.hash
  if (hash === '' || hash === '#' || hash === '#/') {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/app`)
  }
}

applyNativeStartPath()

// Phone app only: keep the home-screen widget's data current. Dynamic, so the
// website never downloads it; widgetBoot.ts does nothing without the plugin.
if (isNativeShell()) {
  void import('./widgetBoot').then((m) => m.startWidgetSync()).catch(() => undefined)
}
