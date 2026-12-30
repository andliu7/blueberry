/**
 * The node sheet's visual contract, held against the source the same way
 * canvasBackdrop.test.ts holds the trainer wallpaper: read the CSS and the
 * component, strip the comments so a check reads code and never the prose
 * describing it, and assert the four decisions the attempt 1 critic rejected.
 *
 * Why source-level and not DOM-level: vitest runs in a node environment here
 * (vitest.config.ts), and every one of these rules is a static property of
 * the stylesheet, so parsing the sheet asserts exactly what the browser will
 * be handed. The blind critic still judges the rendered look; these tests
 * only make the rejected regressions impossible to reintroduce silently.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CSS_RAW = readFileSync(
  fileURLToPath(new URL("../pathway-sheet/pathway-sheet.css", import.meta.url)),
  "utf8",
);
const TSX_RAW = readFileSync(
  fileURLToPath(new URL("../pathway-sheet/NodeSheet.tsx", import.meta.url)),
  "utf8",
);

const CSS = CSS_RAW.replace(/\/\*[\s\S]*?\*\//g, "");
const TSX = TSX_RAW.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/** The declaration block for one selector, brace matched from its first `{`. */
function block(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `selector present: ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf("{", at);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

/** A px-or-rem length read out of a declaration, resolved to px at 16px/rem. */
function lengthPx(declarations: string, property: string): number {
  const match = declarations.match(new RegExp(`${property}:\\s*([\\d.]+)(px|rem)`));
  expect(match, `${property} declared with a px or rem length`).not.toBeNull();
  const value = Number(match![1]);
  return match![2] === "rem" ? value * 16 : value;
}

describe("the peeking mascot shows its face", () => {
  // BlueberryMark.tsx geometry: eyes are ellipses at cy 33, ry 5.7 in a
  // 0 0 64 64 viewBox, so they bottom out at y 38.7; the smile's curve
  // reaches y 44.3. The svg maps the viewBox linearly onto the rendered box.
  const EYE_BOTTOM_VIEWBOX = 38.7;
  const VIEWBOX = 64;

  it("the crop window clears the eyes at the rendered berry size", () => {
    const sizeMatch = TSX.match(/ns-peek__b[\s\S]{0,200}?sizePx=\{(\d+)\}/);
    expect(sizeMatch, "the peek renders the Berry at an explicit sizePx").not.toBeNull();
    const sizePx = Number(sizeMatch![1]);

    // The crop moved from .ns-peek to its own .ns-peek__crop child when the
    // hands layer was added, because the hands are the one part that must NOT
    // be clipped. The selector is corrected, not the assertion: the window
    // must still clear the eyes by 2px and it does, 80px against 69.7.
    const windowPx = lengthPx(block(CSS, ".ns-peek__crop"), "height");
    const peekBody = block(CSS, ".ns-peek__b");
    const pushDown = peekBody.match(/translateY\(([\d.]+)(px|rem)\)/);
    const pushPx = pushDown === null ? 0 : Number(pushDown[1]) * (pushDown[2] === "rem" ? 16 : 1);

    const eyeBottomPx = (EYE_BOTTOM_VIEWBOX / VIEWBOX) * sizePx;
    // Two px of margin: eyes that merely graze the crop line do not read.
    expect(windowPx - pushPx).toBeGreaterThanOrEqual(eyeBottomPx + 2);
  });

  it("crops with overflow so the body below the face stays implied", () => {
    expect(block(CSS, ".ns-peek__crop")).toContain("overflow: hidden");
  });
});

describe("the guidebook figure row composes two across on a phone", () => {
  it("the base rule is the side by side grid, not a stacked fallback", () => {
    // The two-across composition is the locked layout (blueberry_r5-guidebook
    // shows it at phone width), so it must hold with no media query gate.
    const base = block(CSS, ".gb-figrow");
    expect(base).toContain("grid");
    expect(base).toMatch(/grid-template-columns:\s*1fr 1fr/);
  });

  it("no media query narrows the row back to one column", () => {
    const gated = CSS.match(/@media[^{]*\{[\s\S]*?\.gb-figrow\s*\{([\s\S]*?)\}/);
    if (gated !== null) {
      expect(gated[1]).not.toMatch(/grid-template-columns:\s*1fr\s*;/);
    }
  });

  it("the callout is staggered below the figure's top edge", () => {
    expect(lengthPx(block(CSS, ".gb-figrow .gb-callout"), "margin-top")).toBeGreaterThan(0);
  });
});

// CHANGED 28 Dec 2026 (owner): the resting Challenge card is gone, because the Challenge does not exist on screen
// until the lesson is finished. The keys are the game's shared 3D key, whose depth and press press.css pins.
describe("the sheet's own notes", () => {
  it("the file cites the mechanics note it is built from", () => {
    // DESIGN-GOALS' "The buttons" says to read BUTTON-MECHANICS.md before
    // building any pressable. Attempt 2 skipped the clause silently, so the
    // citation is now a check rather than a courtesy.
    expect(CSS_RAW).toContain("docs/reference/design-goals/BUTTON-MECHANICS.md");
  });

  it("the sheet's arrival is stilled under reduced motion", () => {
    const reduced = CSS.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*)\}/);
    expect(reduced).not.toBeNull();
    expect(reduced![1]).toMatch(/\.ns-panel\s*\{\s*animation: none/);
  });
});

describe("no colour value can drift from the palette", () => {
  it("the sheet carries NO hex literal at all, of any length", () => {
    // Widened, not relaxed. The old rule read /#[0-9a-f]{6}/ and therefore
    // passed straight over the `#000` the lip's fallback actually mixed
    // toward, while the file header claimed no hex lived here. Three digit
    // and eight digit forms are hex too, and #000 is exactly the one that
    // shipped. So the check now matches any hex literal in a declaration.
    const declarations = CSS.replace(/^\s*\/\/.*$/gm, "");
    expect(declarations).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("START is the game's shared 3D primary key, not a sheet-local pill", () => {
    // A2 round 2 (2026-10-16): the critic found two different "primary" looks
    // on one screen, the sheet's soft periwinkle pill and the shared key. The
    // pill and its lip tokens are gone; START wears .btn3d--primary, whose
    // colours come from theme.css tokens (press.css), full width.
    expect(TSX).toMatch(/pressClassName\(\{ variant: model\.offersChallenge \? "secondary" : "primary", size: "lg", block: true \}\)\} ns-start/);
    expect(CSS).not.toContain("--ns-start-face");
  });
});

describe("the sheet is the reference's cream bottom sheet", () => {
  // Sampled off blueberry_r5-node-sheet-v2: the sheet is the page's own warm
  // cream (#f6f2e6) and the cards sit a whisker lighter on top of it, which
  // is --bb-background under --bb-card in this palette. Attempt 2 drew the inverse.
  it("the panel is the cream ground and the cards lift off it", () => {
    // Re-specified, not relaxed, after the attempt 2 critic re-sampled the
    // reference: the card is #f7f3e8 against a #f6f2e6 sheet, ONE point
    // lighter, where var(--bb-card) resolves to pure white. So the card fill is
    // now derived FROM the ground, and the assertion checks that derivation
    // rather than a token that measures wrong. The pair still has to differ,
    // and the next test holds the boundary that separates them.
    expect(block(CSS, ".ns-panel")).toContain("background: var(--bb-background)");
    expect(block(CSS, ".ns-card")).toContain("background: var(--ns-card-fill)");
    expect(CSS).toMatch(/--ns-card-fill:\s*color-mix\(in srgb, var\(--bb-card\) \d+%, var\(--bb-background\)\)/);
  });

  it("the card's boundary is a shadow, never a hairline it does not draw", () => {
    const card = block(CSS, ".ns-card");
    expect(card).toContain("border: 0");
    expect(card).toMatch(/box-shadow:[^;]*var\(--ns-card-shade\)/);
  });

  it("the panel is full bleed with rounded top corners only", () => {
    const panel = block(CSS, ".ns-panel");
    expect(panel).toMatch(/width:\s*100%/);
    const radius = panel.match(/border-radius:\s*([^;]+);/);
    expect(radius, "border-radius declared").not.toBeNull();
    const declared = radius?.[1] ?? "";
    const corners = declared.trim().split(/\s+/);
    expect(corners).toHaveLength(4);
    // top-left, top-right, bottom-right, bottom-left
    expect(corners.slice(2)).toEqual(["0", "0"]);
    expect(lengthPx(panel, "border-radius")).toBeGreaterThanOrEqual(16);
  });

  it("every control the sheet owns is the shared key, which clears the 44 px floor (press.css)", () => {
    const keys = [...TSX.matchAll(/<(?:button|a)\b[\s\S]{0,120}?className=\{([^\n]*)/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThanOrEqual(4);
    for (const key of keys) expect(key).toContain("pressClassName(");
  });
});

describe("the marks are drawn, not typed", () => {
  it("no key carries a typed symbol", () => {
    // A literal character would inherit a font's idea of size and weight.
    expect(TSX).not.toContain("‡");
  });
});

describe("the guidebook page carries a composed environment, not scatter", () => {
  it("the props are a fixed placement, each at a declared position", () => {
    // Still deterministic per render, and now ANCHORED to the section each
    // prop sits behind rather than to an offset down the page, because a
    // page-level offset is only right for one title length. See
    // nodeSheetPicture.test.ts for the placement itself.
    for (const prop of [
      ".gb-prop--figrow .gb-prop__step-one",
      ".gb-prop--figrow .gb-prop__antenna",
      ".gb-prop--figrow .gb-prop__step-two",
      ".gb-prop--figrow .gb-prop__flasks",
      ".gb-prop--tail .gb-prop__step-three",
    ]) {
      expect(block(CSS, prop), `${prop} placed`).toMatch(/top:\s*-?[\d.]+rem/);
    }
    expect(block(CSS, ".gb-prop")).toContain("pointer-events: none");
  });

  it("the flasks carry a liquid level and bubbles, not a bare outline", () => {
    const gb = readFileSync(fileURLToPath(new URL("../pathway-sheet/Guidebook.tsx", import.meta.url)), "utf8");
    const flasks = gb.slice(gb.indexOf("gb-prop__flasks"), gb.indexOf("gb-prop__flasks") + 2000);
    // Two filled liquid bodies, and the rising bubbles the art kit draws.
    expect((flasks.match(/fill="currentColor"/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect((flasks.match(/<circle/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
