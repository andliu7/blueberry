// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { applyNativeStartPath, isNativeShell } from '@/native/startPath'

const g = globalThis as { Capacitor?: unknown }

afterEach(() => {
  delete g.Capacitor
  window.history.replaceState(null, '', '/')
})

describe('native start path', () => {
  it('does nothing on the website (no native bridge)', () => {
    window.history.replaceState(null, '', '/')
    applyNativeStartPath()
    expect(isNativeShell()).toBe(false)
    expect(window.location.hash).toBe('')
  })

  it('opens the game in the phone app', () => {
    g.Capacitor = { isNativePlatform: () => true }
    window.history.replaceState(null, '', '/')
    applyNativeStartPath()
    expect(window.location.hash).toBe('#/app')
  })

  it('keeps a deep link the app was opened with', () => {
    g.Capacitor = { isNativePlatform: () => true }
    window.history.replaceState(null, '', '/#/signin')
    applyNativeStartPath()
    expect(window.location.hash).toBe('#/signin')
  })

  it('treats a bridge that says web as the website', () => {
    g.Capacitor = { isNativePlatform: () => false }
    applyNativeStartPath()
    expect(window.location.hash).toBe('')
  })
})
