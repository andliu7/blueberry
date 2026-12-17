/**
 * Every animation the reaction wheel ships (src/game/cards/wheel/*.css) is
 * named rxw-..., pinned here by name, and stilled under reduced motion in BOTH
 * places the game honours it: the in-app switch (html[data-motion="reduced"])
 * and the system setting (@media (prefers-reduced-motion: reduce)). Same
 * pattern as pathUnlockMotion.test.ts. Adding an animation means adding its
 * name below and its two reduced rules, on purpose.
 *
 * The mechanism canvas itself has no CSS animation: it is driven by
 * `progress`, and under reduced motion MechanismPlayer shows still frames
 * (playerModel.displayProgress, pinned in mechanismPlayer.test.ts).
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "..", "cards", "wheel");
const CSS = readdirSync(DIR)
  .filter((f) => f.endsWith(".css"))
  .map((f) => ({ file: f, text: readFileSync(join(DIR, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

/** Pinned: every keyframe in the wheel's CSS, by file. */
const PINNED: Readonly<Record<string, readonly string[]>> = {
  "mechanism.css": ["rxw-mp-forms-in", "rxw-mp-open"],
  "wheel.css": ["rxw-card-in", "rxw-pop"],
};

function keyframes(text: string): string[] {
  return [...text.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map((m) => m[1]!).sort();
}

/** Selectors whose rule body names the keyframe in an animation declaration. */
function users(text: string, name: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1]!.trim();
    const body = m[2]!;
    if (sel.startsWith("@") || sel.startsWith("from") || sel.startsWith("to") || /%$/.test(sel)) continue;
    if (new RegExp(`animation(-name)?\\s*:[^;]*\\b${name}\\b`).test(body)) out.push(...sel.split(",").map((s) => s.trim()));
  }
  return out;
}

/** The body of the @media (prefers-reduced-motion: <which>) block(s). */
function mediaBlocks(text: string, which: "reduce" | "no-preference"): string {
  let out = "";
  const re = new RegExp(`@media\\s*\\(prefers-reduced-motion:\\s*${which}\\)\\s*\\{`, "g");
  for (const m of text.matchAll(re)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    const start = i;
    while (i < text.length && depth > 0) {
      if (text[i] === "{") depth += 1;
      else if (text[i] === "}") depth -= 1;
      i += 1;
    }
    out += text.slice(start, i - 1);
  }
  return out;
}

function stilledIn(block: string, selector: string): boolean {
  for (const m of block.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1]!.split(",").map((s) => s.trim());
    if (sels.includes(selector) && /animation\s*:\s*none/.test(m[2]!)) return true;
  }
  return false;
}

describe("reaction wheel motion", () => {
  it("every wheel CSS file's keyframes are the pinned list, all prefixed rxw-", () => {
    for (const { file, text } of CSS) {
      const names = keyframes(text);
      for (const n of names) expect(n.startsWith("rxw-"), `${file}: ${n}`).toBe(true);
      expect(names, file).toEqual([...(PINNED[file] ?? [])].sort());
    }
    for (const file of Object.keys(PINNED)) expect(CSS.some((c) => c.file === file), file).toBe(true);
  });

  it("each animation is stilled by the in-app switch and by the system setting", () => {
    for (const { file, text } of CSS) {
      // Two honest ways to honour the system setting: still it in a reduce block, or only animate inside a
      // no-preference block (wheel.css does this), which the setting never enters.
      const media = mediaBlocks(text, "reduce");
      const noPref = mediaBlocks(text, "no-preference");
      for (const name of keyframes(text)) {
        const sels = users(text, name);
        expect(sels.length, `${file}: ${name} is used`).toBeGreaterThan(0);
        for (const sel of sels) {
          expect(stilledIn(text, `html[data-motion="reduced"] ${sel}`), `${file}: html[data-motion="reduced"] ${sel}`).toBe(true);
          const systemOk = stilledIn(media, sel) || users(noPref, name).includes(sel);
          expect(systemOk, `${file}: system reduce stills ${sel}`).toBe(true);
        }
      }
    }
  });
});

/** The wheel's highlight (piece B): the fade is a transition, the lift a keyframe, pinned here by behaviour. */
describe("reaction wheel highlight motion", () => {
  const WHEEL = CSS.find((c) => c.file === "wheel.css")!.text;
  const block = (from: number): string => {
    const open = WHEEL.indexOf("{", from);
    let depth = 0;
    for (let i = open; i < WHEEL.length; i++) {
      if (WHEEL[i] === "{") depth++;
      if (WHEEL[i] === "}" && --depth === 0) return WHEEL.slice(open + 1, i);
    }
    throw new Error("unclosed block");
  };
  const motion = block(WHEEL.indexOf("@media (prefers-reduced-motion: no-preference)"));
  const outside = WHEEL.replace(motion, "");

  it("lifts the picked product and the centre (scale --k from 1x over 200 ms) and fades the rest, transform and opacity only", () => {
    expect(motion).toMatch(/\.rxw-pop\s*{\s*animation:\s*rxw-pop 200ms/);
    expect(motion).toMatch(/@keyframes rxw-pop\s*{\s*from\s*{\s*transform:\s*scale\(1\);/);
    expect(motion).toMatch(/\.rxw-spoke\s*{\s*transition:\s*opacity 180ms/);
    expect(WHEEL).toMatch(/\.rxw-pop\s*{[^}]*transform:\s*scale\(var\(--k, 1\.3\)\)/);
    // The plate's outline is the family colour; a related product gets no frame.
    expect(WHEEL).toMatch(/\.rxw-plate\s*{[^}]*stroke:\s*var\(--fam\)/);
    expect(WHEEL).not.toMatch(/\.rxw-related/);
    expect(WHEEL).toMatch(/\.rxw-spoke\.is-dim\s*{\s*opacity:\s*0\.3/);
    for (const m of WHEEL.matchAll(/transition:\s*([^;]+);/g)) {
      if (m[1]!.trim() === "none") continue;
      for (const t of m[1]!.split(",")) expect(["transform", "opacity"]).toContain(t.trim().split(/\s+/)[0]);
    }
  });

  it("moves only when motion is welcome, and is instant under the OS setting, the in-app one and the screen's prop", () => {
    expect(outside.match(/transition:(?!\s*none)[^;]+;/g)).toBeNull();
    expect(outside).not.toMatch(/animation:\s*rxw-/);
    expect(outside).toMatch(/\.rxw--still \.rxw-spoke,\s*html\[data-motion="reduced"\] \.rxw-spoke\s*{\s*transition:\s*none/);
    expect(outside).toMatch(/\.rxw--still \.rxw-pop,\s*html\[data-motion="reduced"\] \.rxw-pop\s*{\s*animation:\s*none/);
    expect(outside).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{[^@]*\.rxw-pop\s*{\s*animation:\s*none[^@]*\.rxw-spoke\s*{\s*transition:\s*none/);
    const screen = readFileSync(join(DIR, "WheelScreen.tsx"), "utf8");
    expect(screen).toContain('still ? " rxw--still" : ""');
  });
});
