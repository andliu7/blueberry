// Renders Bloom for the iOS home-screen widget (ios/App/BlueberryWidgets).
//
// The body and calyx come from the boot-static SVG in index.html, read at run
// time, so the widget berry is the loading screen's berry. The five widget
// moods (WidgetData.bloomMood in src/native/contracts.ts) are drawn with the
// flat mark's own face rules: the eye, blush and smile shapes from
// src/game/mascot/BlueberryMark.tsx and the per-mood numbers from
// src/game/mascot/mascot.css. "worried" has no flat-mark mood of its own and
// uses "stressed" (wide eyes, flat mouth), the nearest one.
//
// Run:  node scripts/render_widget_bloom.mjs
// Needs Chrome or Edge (headless). Writes PNGs at @2x and @3x of 80 pt into
// ios/App/BlueberryWidgets/Assets.xcassets/Bloom-<mood>.imageset/.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'ios', 'App', 'BlueberryWidgets', 'Assets.xcassets')
const BASE_PT = 80

const browsers = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)
const browser = browsers.find((p) => existsSync(p))
if (!browser) throw new Error('No Chrome or Edge found; set CHROME_PATH')

// The boot-static SVG: everything but the face (its face is the default one).
const html = readFileSync(join(root, 'index.html'), 'utf8')
const svg = html.match(/<svg class="boot-static"[\s\S]*?<\/svg>/)?.[0]
if (!svg) throw new Error('boot-static SVG not found in index.html')
const defs = svg.match(/<defs>[\s\S]*?<\/defs>/)[0]
const body = svg.match(/<circle cx="32" cy="34" r="23"[\s\S]*?<\/g>/)[0] // berry, shine, calyx

// The flat mark's face (BlueberryMark.tsx), with the boot SVG's own eye shapes.
const face = `
<g class="bb-eyes" data-mood="MOOD">
  <g class="bb-blush" fill="#fb7185">
    <ellipse cx="19.5" cy="40" rx="4.2" ry="2.6" opacity="0.5"/>
    <ellipse cx="44.5" cy="40" rx="4.2" ry="2.6" opacity="0.5"/>
  </g>
  <g class="bb-eye-open">
    <ellipse cx="23.5" cy="33" rx="3.2" ry="5.7" fill="#0b0b14"/>
    <ellipse cx="40.5" cy="33" rx="3.2" ry="5.7" fill="#0b0b14"/>
    <ellipse cx="22.4" cy="30.4" rx="1" ry="1.5" fill="#fff" opacity="0.9"/>
    <ellipse cx="39.4" cy="30.4" rx="1" ry="1.5" fill="#fff" opacity="0.9"/>
  </g>
  <g class="bb-eye-kind" fill="none" stroke="#0b0b14" stroke-width="2.5" stroke-linecap="round">
    <path d="M19.2 34.6 Q23.5 29.5 27.8 34.6"/>
    <path d="M36.2 34.6 Q40.5 29.5 44.8 34.6"/>
  </g>
  <path class="bb-smile" d="M26.5 42.4 Q32 46.2 37.5 42.4" fill="none" stroke="#0b0b14" stroke-width="2.2" stroke-linecap="round"/>
</g>`

// mascot.css, the rules these five moods touch, numbers unchanged.
const css = `
.bb-eyes[data-mood] .bb-eye-open { opacity: 0 }
.bb-eyes[data-mood] .bb-eye-kind { opacity: 1 }
.bb-eyes[data-mood] .bb-blush { opacity: 0 }
.bb-eyes[data-mood="stressed"] .bb-eye-open { opacity: 1 }
.bb-eyes[data-mood="stressed"] .bb-eye-kind { opacity: 0 }
.bb-eyes[data-mood="happy"] .bb-blush { opacity: 0.45 }
.bb-eyes[data-mood="proud"] .bb-blush { opacity: 0.3 }
.bb-smile, .bb-eye-kind { transform-box: fill-box; transform-origin: center }
.bb-eyes[data-mood="happy"] .bb-smile { transform: scaleY(1.2) }
.bb-eyes[data-mood="stressed"] .bb-smile { transform: scaleY(0.08) }
.bb-eyes[data-mood="sleepy"] .bb-smile { transform: scaleY(0.55) }
.bb-eyes[data-mood="sleepy"] .bb-eye-kind { transform: scaleY(0.4) }
html, body { margin: 0; background: transparent; overflow: hidden }
svg { display: block; width: 100vw; height: 100vh }`

/** Widget mood -> flat-mark mood. */
const MOODS = { happy: 'happy', calm: 'calm', sleepy: 'sleepy', proud: 'proud', worried: 'stressed' }

const work = join(tmpdir(), `bloom-widget-${process.pid}`)
mkdirSync(work, { recursive: true })

for (const [widgetMood, markMood] of Object.entries(MOODS)) {
  const page = `<!doctype html><meta charset="utf-8"><style>${css}</style>
<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">${defs}${body}${face.replace('MOOD', markMood)}</svg>`
  const pagePath = join(work, `${widgetMood}.html`)
  writeFileSync(pagePath, page)
  const dir = join(out, `Bloom-${widgetMood}.imageset`)
  mkdirSync(dir, { recursive: true })
  const images = []
  for (const scale of [2, 3]) {
    // Headless Chrome will not shrink a window below about 500 px, so the berry is drawn into a fixed 600 px page and the scale comes from the device scale factor.
    const factor = (BASE_PT * scale) / 600
    const px = BASE_PT * scale
    const file = `Bloom-${widgetMood}@${scale}x.png`
    execFileSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--force-device-scale-factor=${factor}`,
      '--default-background-color=00000000',
      '--window-size=600,600',
      `--screenshot=${join(dir, file)}`,
      pathToFileURL(pagePath).href,
    ], { stdio: 'ignore' })
    images.push({ idiom: 'universal', filename: file, scale: `${scale}x` })
  }
  images.unshift({ idiom: 'universal', scale: '1x' })
  writeFileSync(join(dir, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n')
  console.log(`Bloom-${widgetMood} (${markMood})`)
}

writeFileSync(join(out, 'Contents.json'), JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2) + '\n')
rmSync(work, { recursive: true, force: true })
