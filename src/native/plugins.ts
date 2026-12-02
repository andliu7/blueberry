/**
 * The one door to a native plugin. `@capacitor/core` is reached by dynamic
 * import only, so the website bundle carries none of it, and a plugin is
 * handed out only when the app runs inside the native shell AND the native
 * build actually contains that plugin (Capacitor's PluginHeaders). Anything
 * else resolves null, and the caller falls back to what the web can do.
 *
 * TRAP: a Capacitor plugin is a Proxy that answers EVERY property with a
 * native method, `then` included, so a promise that resolves to the bare
 * plugin treats it as a thenable and calls a native "then" that never
 * answers. The plugin therefore travels boxed, `{ plugin }`, and is unboxed
 * only after the await.
 */
export type NativePluginName = 'BlueberryShield' | 'BlueberryWidgets'

/** Never unbox inside an async function's return: `const p = (await loadPlugin(..))?.plugin`. */
export type PluginBox<T> = { readonly plugin: T } | null

const cache = new Map<NativePluginName, Promise<PluginBox<unknown>>>()

/** The plugin, boxed, or null on the website or in a build that lacks it. */
export function loadPlugin<T>(name: NativePluginName): Promise<PluginBox<T>> {
  let pending = cache.get(name)
  if (pending === undefined) {
    pending = (async (): Promise<PluginBox<unknown>> => {
      try {
        const { Capacitor, registerPlugin } = await import('@capacitor/core')
        if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable(name)) return null
        return { plugin: registerPlugin(name) }
      } catch {
        return null
      }
    })()
    cache.set(name, pending)
  }
  return pending as Promise<PluginBox<T>>
}

/** Tests only. */
export function resetPluginsForTests(): void {
  cache.clear()
}
