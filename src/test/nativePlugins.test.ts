import { beforeEach, describe, expect, it, vi } from 'vitest'

const core = vi.hoisted(() => ({
  native: true,
  available: new Set<string>(),
  registered: [] as string[],
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => core.native,
    isPluginAvailable: (name: string) => core.available.has(name),
  },
  // Like the real one: a Proxy that answers every property, `then` included.
  registerPlugin: (name: string) => {
    core.registered.push(name)
    return new Proxy({}, { get: (_t, prop) => (prop === 'then' ? () => undefined : async () => `${String(prop)}-called`) })
  },
}))

import { loadPlugin, resetPluginsForTests } from '@/native/plugins'

beforeEach(() => {
  resetPluginsForTests()
  core.native = true
  core.available = new Set()
  core.registered = []
})

describe('loadPlugin', () => {
  it('is null on the website', async () => {
    core.native = false
    core.available.add('BlueberryWidgets')
    expect(await loadPlugin('BlueberryWidgets')).toBeNull()
    expect(core.registered).toEqual([])
  })

  it('is null in a phone build without the plugin', async () => {
    expect(await loadPlugin('BlueberryShield')).toBeNull()
  })

  it('resolves a boxed plugin, so the thenable proxy cannot hang the await', async () => {
    core.available.add('BlueberryWidgets')
    const box = await loadPlugin<{ write(o: { json: string }): Promise<string> }>('BlueberryWidgets')
    expect(box).not.toBeNull()
    expect(await box!.plugin.write({ json: '{}' })).toBe('write-called')
  })

  it('registers each plugin once', async () => {
    core.available.add('BlueberryShield')
    await loadPlugin('BlueberryShield')
    await loadPlugin('BlueberryShield')
    expect(core.registered).toEqual(['BlueberryShield'])
  })
})
