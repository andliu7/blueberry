/**
 * The iOS widget cannot be compiled on Windows (no Xcode; the macOS runner in
 * native.yml builds it). These checks pin what can drift without a compiler:
 * the names the web app and the Swift side must agree on, the Bloom art for
 * every mood, and the extension's place in the Xcode project.
 * reports/native-dec01/NOTES-ios-widgets.md
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WIDGET_STORE } from '../native/contracts'

const ios = join(process.cwd(), 'ios', 'App')
const read = (...p: string[]) => readFileSync(join(ios, ...p), 'utf8')

const contracts = readFileSync(join(process.cwd(), 'src', 'native', 'contracts.ts'), 'utf8')
const tsMoods = [...(contracts.match(/export type BloomMood =([^\n]+)/)?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1])
const shared = read('Shared', 'WidgetShared.swift')

describe('iOS widget contract', () => {
  it('reads the App Group and key the web app writes', () => {
    expect(shared).toContain(`static let appGroup = "${WIDGET_STORE.iosAppGroup}"`)
    expect(shared).toContain(`static let dataKey = "${WIDGET_STORE.key}"`)
    expect(read('BlueberryWidgets', 'BlueberryWidgets.entitlements')).toContain(WIDGET_STORE.iosAppGroup)
    expect(read('App', 'App.entitlements')).toContain(WIDGET_STORE.iosAppGroup)
  })

  it('knows every BloomMood, and has Bloom art for each', () => {
    expect(tsMoods.length).toBe(5)
    const swiftMoods = shared.match(/case (happy[^\n]+)/)?.[1].split(',').map((s) => s.trim())
    expect(swiftMoods?.sort()).toEqual([...tsMoods].sort())
    for (const mood of tsMoods) {
      const dir = join(ios, 'BlueberryWidgets', 'Assets.xcassets', `Bloom-${mood}.imageset`)
      expect(existsSync(join(dir, `Bloom-${mood}@2x.png`)), mood).toBe(true)
      expect(existsSync(join(dir, `Bloom-${mood}@3x.png`)), mood).toBe(true)
    }
  })

  it('decodes every WidgetData field by its TypeScript name', () => {
    const fields = [...(contracts.match(/export interface WidgetData \{([\s\S]*?)\}/)?.[1] ?? '').matchAll(/readonly (\w+):/g)].map(
      (m) => m[1],
    )
    expect(fields).toEqual(['version', 'streak', 'cardsDue', 'focusMinutesToday', 'bloomMood', 'updatedAt'])
    for (const f of fields) expect(shared).toContain(`let ${f}:`)
  })

  it('opens only routes the game has, under the app prefix', () => {
    const routes = readFileSync(join(process.cwd(), 'src', 'game', 'app', 'routes.ts'), 'utf8')
    for (const tab of ['focus', 'cards', 'pathway']) expect(routes).toContain(`{ id: "${tab}",`)
    expect(shared).toContain('var hash: String { "#/app/\\(rawValue)" }')
    expect(read('App', 'Info.plist')).toContain('<string>dev.andliu.blueberry</string>')
  })

  it('is a target the App builds and embeds, and the plugin is registered', () => {
    const pbx = read('App.xcodeproj', 'project.pbxproj')
    expect(pbx).toContain('BlueberryWidgets.appex in Embed Foundation Extensions */,')
    expect(pbx).toContain('PRODUCT_BUNDLE_IDENTIFIER = dev.andliu.blueberry.BlueberryWidgets;')
    expect(pbx.match(/WidgetShared\.swift in Sources \*\/,/g)?.length).toBe(2) // App and extension
    expect(read('BlueberryWidgets', 'Info.plist')).toContain('com.apple.widgetkit-extension')
    expect(read('App', 'BlueberryBridgeViewController.swift')).toContain('registerPluginInstance(BlueberryWidgetsPlugin())')
    expect(read('App', 'Widgets', 'BlueberryWidgetsPlugin.swift')).toContain('public let jsName = "BlueberryWidgets"')
  })
})
