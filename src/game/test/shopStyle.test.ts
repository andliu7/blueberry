/**
 * The shop's stylesheet, measured from the files that paint it (9 Nov 2026).
 *
 * The shop keeps its own look (rarity tiles, ribbons, gold keys) and shares the
 * app's type, coin, keys and motion. This file holds the shared half:
 *
 *  - every font-family is a token, and nothing is heavier than the keys' 800;
 *  - every curve is a --bb-ease token and no ring is blurred;
 *  - the coin beside every price is the header counter's coin;
 *  - white text clears 4.5:1 on every band it sits on, in both themes;
 *  - a bought tile's name takes the card's ink, not the fixed dark ink that
 *    was 1.04:1 on the night card.
 *
 * It READS shop.css, theme.css and the page rather than copying hexes here.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DECK_HUES } from "../shop/ShopArt";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const RAW = read("../shop/shop.css");
/** The stylesheet without its comments, so prose never counts as a declaration. */
const CSS = RAW.replace(/\/\*[\s\S]*?\*\//g, "");
const PAGE = read("../shop/ShopPage.tsx");
const THEME = read("../theme.css");

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const channel = (i: number) => {
    const c = Number.parseInt(full.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The declarations of the first rule that declares `probe` and matches `selector`:
 * written with a trailing " {" it must be one whole selector of the rule's list,
 * otherwise it only has to appear in the selector text.
 */
function block(css: string, selector: string, probe: string): string {
  const whole = selector.endsWith(" {") ? selector.slice(0, -2) : null;
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const text = (match[1] ?? "").trim();
    const hit = whole === null ? text.includes(selector) : text.split(",").some((part) => part.trim() === whole);
    if (hit && (match[2] ?? "").includes(probe)) return match[2] ?? "";
  }
  throw new Error(`no ${selector} block declaring ${probe}`);
}

function hex(declarations: string, name: string): string {
  const match = declarations.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,6})\\s*;`));
  if (match?.[1] === undefined) throw new Error(`${name} is not a plain hex here`);
  return match[1];
}

const TILE_INK = hex(block(CSS, ".shop-tile {", "border-bottom-width"), "color");

const RARITIES = [
  { name: "common", vars: block(CSS, ".shop-sheet-body {", "--r-band:") },
  { name: "rare", vars: block(CSS, '[data-rarity="rare"]', "--r-band:") },
  { name: "epic", vars: block(CSS, '[data-rarity="epic"]', "--r-band:") },
  { name: "legendary", vars: block(CSS, '[data-rarity="legendary"]', "--r-band:") },
] as const;

describe("the shop's type", () => {
  it("names a token in every font-family", () => {
    const families = [...CSS.matchAll(/font-family:\s*([^;]+);/g)].map((m) => (m[1] ?? "").trim());
    expect(families.length).toBeGreaterThan(5);
    for (const family of families) expect(family).toMatch(/^var\(--font-(display|sans)\)$/);
    expect(block(CSS, ".shop-page {", "font-family")).toContain("font-family: var(--font-sans)");
  });

  it("is never heavier than the keys (800)", () => {
    const weights = [...CSS.matchAll(/font-weight:\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(weights.length).toBeGreaterThan(5);
    expect(Math.max(...weights)).toBe(800);
  });

  it("sets the balance at the header coin's own weight, in the header and in the sheet", () => {
    const HUD = read("../app/ui/hud.css").replace(/\/\*[\s\S]*?\*\//g, "");
    // The coin is a peer readout in the header (Hud.tsx), so its number takes the
    // default step of the ladder, not the lead's.
    expect(read("../app/ui/Hud.tsx")).toMatch(/<HudButton id="diamonds"[^>]*rank="peer"/);
    const peer = block(HUD, ".hud-item {", "--hud-value-weight:").match(/--hud-value-weight:\s*(\d+)/)?.[1];
    expect(peer).toBeDefined();
    expect(block(CSS, ".shop-balance {", "font-weight")).toContain(`font-weight: ${peer}`);
    // Nothing narrower re-weights the counter's digits: they inherit the balance's.
    expect(CSS).not.toMatch(/\.shop-balance[^{]*\.coin-counter[^{]*\{[^}]*font-weight/);
    expect(block(CSS, ".shop-sheet-wallet {", "font-weight")).toContain(`font-weight: ${peer}`);
    // Both balances are the header's CoinCounter inside .shop-balance.
    expect(PAGE.split("<CoinCounter value={balance}").length - 1).toBe(2);
  });

  it("shows a tile's whole name and keeps the stamp off the structure", () => {
    const name = block(CSS, ".shop-tile-name {", "font-family");
    expect(name).not.toContain("line-clamp");
    expect(name).not.toContain("overflow: hidden");
    // Pinned to the art's lower right corner, hanging over the frame's edge.
    const stamp = block(CSS, ".shop-stamp {", "position");
    expect(stamp).toMatch(/bottom:\s*-[\d.]+rem/);
    expect(stamp).toMatch(/right:\s*-[\d.]+rem/);
    expect(Number.parseFloat(stamp.match(/max-width:\s*([\d.]+)rem/)?.[1] ?? "99")).toBeLessThanOrEqual(3.25);
  });

  it("runs the shop full width inside a Path screen on a phone", () => {
    const grid = block(CSS, '.psec:has(> .psec__page > .shop-page[data-embedded="true"]) {', "grid-template-columns");
    expect(grid).toContain("grid-template-columns: minmax(0, 1fr)");
    const rail = block(CSS, "> .psec__rail", "flex-direction");
    expect(rail).toContain("flex-direction: row");
    expect(rail).toContain("position: static");
    // The same class names the Path screen draws.
    const SIDE = read("../tabs/pathway/PathwaySideTabs.tsx");
    for (const cls of ["psec", "psec__rail", "psec__page"]) expect(SIDE).toContain(`className="${cls}"`);
  });

  it("sets the price and the tile labels in Nunito at 800", () => {
    for (const selector of [".shop-price {", ".shop-tile-name {", ".shop-tile-rarity {", ".shop-ribbon {", ".shop-badge {"]) {
      const rule = block(CSS, selector, "font-family");
      expect(rule).toContain("font-family: var(--font-display)");
      expect(rule).toContain("font-weight: 800");
    }
    expect(block(CSS, ".shop-price {", "font-family")).toContain("font-variant-numeric: tabular-nums");
  });
});

describe("the shop's coin and keys", () => {
  it("draws the header counter's coin beside every price", () => {
    const marks = [...PAGE.matchAll(/<DiamondMark\b([^>]*)\/>/g)].map((m) => m[1] ?? "");
    expect(marks.length).toBeGreaterThanOrEqual(5);
    for (const props of marks) expect(props).toMatch(/\bheavy\b/);
  });

  it("gives every price coin the header coin's face golds, so none draws a black centre", () => {
    const HUD = read("../app/ui/hud.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const ICONS = read("../app/ui/HudIcons.tsx");
    const hud = block(HUD, ".coin-counter", "--cc-fill-hi:");
    // One rule, on the page and on the sheet, and nothing narrower repaints it.
    const page = block(CSS, ".shop-page {", "--cc-fill-hi:");
    expect(block(CSS, ".shop-sheet {", "--cc-fill-hi:")).toBe(page);
    for (const name of ["--cc-fill-hi", "--cc-fill", "--cc-fill-lo"]) {
      // The coin's face reads this variable with no fallback, so it must be set here.
      expect(ICONS).toContain(`stopColor="var(${name})"`);
      expect(hex(page, name)).toBe(hex(hud, name));
      expect(CSS.split(`${name}:`).length - 1, name).toBe(1);
    }
    // The three coins that sit outside a counter are the heavy coin, by class.
    for (const cls of ["shop-price-coin", "shop-buy-coin", "shop-note-coin"]) {
      expect(PAGE).toContain(`<DiamondMark heavy className="${cls}" />`);
      expect(CSS).toContain(`.${cls} {`);
    }
    // All three render under .shop-page: the tiles, the note and the sheet are its children.
    const root = PAGE.slice(PAGE.indexOf('<div className="shop-page"'));
    expect(root).toContain("<Tile ");
    expect(root).toContain('className="shop-note-coin"');
    expect(root).toContain("<BuySheet ");
  });

  it("uses the app's keys in the buy sheet, with no button of its own", () => {
    expect(PAGE).toContain('<Press variant="ghost" block onClick={onClose}>');
    expect(PAGE).not.toContain("shop-decline");
    expect(CSS).not.toContain("shop-decline");
  });

  it("presses a tile by its ledge: 2px outline, 6px foot, down 4px", () => {
    const tile = block(CSS, ".shop-tile {", "border-bottom-width");
    expect(tile).toContain("border: 2px solid var(--r-edge)");
    expect(tile).toContain("border-bottom-width: 6px");
    const active = block(CSS, ".shop-tile:active", "transform");
    expect(active).toContain("translateY(4px)");
    expect(active).toContain("border-bottom-width: 2px");
  });
});

describe("the shop's motion and surfaces", () => {
  it("takes every curve from a token", () => {
    expect(CSS).not.toMatch(/cubic-bezier\(/);
    expect(CSS).not.toMatch(/\bease(-in|-out|-in-out)?\s*[;,]/);
    expect(CSS).not.toMatch(/\blinear\s*[;,]/);
  });

  it("answers the Settings motion switch as well as the OS", () => {
    expect(CSS).toContain('html[data-motion="reduced"]');
    expect(CSS).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("draws hard rings only: no blurred shadow, no drop-shadow, no gradient", () => {
    expect(CSS).not.toMatch(/drop-shadow\(/);
    expect(CSS).not.toMatch(/gradient\(/);
    for (const match of CSS.matchAll(/box-shadow:\s*([^;]+);/g)) {
      for (const layer of (match[1] ?? "").split(/,(?![^(]*\))/)) {
        const lengths = layer.trim().replace(/^inset\s+/, "").split(/\s+/).filter((part) => /^-?[\d.]+(px|rem)?$/.test(part));
        // x, y, blur, spread: the third length is the blur.
        expect(Number.parseFloat(lengths[2] ?? "0"), layer).toBe(0);
      }
    }
  });
});

describe("the shop's contrast", () => {
  it.each(RARITIES)("$name: the band label, the corner chip and the name clear 4.5:1", ({ vars }) => {
    const bandInk = /--r-band-ink:/.test(vars) ? hex(vars, "--r-band-ink") : "#ffffff";
    expect(ratio(bandInk, hex(vars, "--r-band"))).toBeGreaterThanOrEqual(4.5);
    // The corner chip and the sheet's ribbon: white on --r-ink.
    expect(ratio("#ffffff", hex(vars, "--r-ink"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(TILE_INK, hex(vars, "--r-tint"))).toBeGreaterThanOrEqual(4.5);
  });

  it("paints the corner chip on --r-ink, the one rarity colour held to white text", () => {
    expect(block(CSS, ".shop-corner {", "background")).toContain("background: var(--r-ink)");
  });

  it("keeps a bought tile readable on the card in both themes", () => {
    const owned = block(CSS, '.shop-tile[data-offer="owned"]', "--r-tint");
    expect(owned).toContain("--r-tint: var(--bb-card)");
    expect(owned).toContain("color: var(--bb-foreground)");
    expect(ratio("#ffffff", hex(owned, "--r-band"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", hex(owned, "--r-ink"))).toBeGreaterThanOrEqual(4.5);
    // The amount ("Full", "x11") sits on --r-art at full ink: only the picture fades.
    expect(ratio("#ffd84a", hex(owned, "--r-art"))).toBeGreaterThanOrEqual(4.5);
    expect(CSS).toMatch(/\.shop-tile\[data-offer="full"\] \.shop-art-pic\s*{[^}]*opacity:\s*0\.55/);
    expect(CSS).not.toMatch(/\.shop-tile\[data-offer="full"\] \.shop-art-inner\s*{[^}]*opacity/);
  });

  it("keeps the price readable on the gold key", () => {
    const page = block(CSS, ".shop-page {", "--shop-key:");
    expect(ratio(hex(page, "--shop-key-ink"), hex(page, "--shop-key"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", hex(page, "--shop-ok"))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    { name: "light", theme: block(THEME, ":root", "--bb-primary-lip:") },
    { name: "dark", theme: block(THEME, ".dark", "--bb-primary-lip:") },
  ])("$name: white on the ribbon and the stamp, and the countdown on the ground", ({ theme }) => {
    // Ribbons, the daily corner chip and the stamp are white on --bb-primary.
    expect(ratio("#ffffff", hex(theme, "--bb-primary"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(theme, "--bb-primary-ink"), hex(theme, "--bb-background"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(theme, "--bb-muted-foreground"), hex(theme, "--bb-background"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(theme, "--bb-foreground"), hex(theme, "--bb-card"))).toBeGreaterThanOrEqual(4.5);
  });

  it("uses the text violet, not the fill violet, for the countdown", () => {
    expect(block(CSS, ".shop-ribbon-sub b", "color")).toContain("color: var(--bb-primary-ink)");
    expect(block(CSS, ".shop-stamp {", "background")).toContain("background: var(--bb-primary)");
  });

  it.each(DECK_HUES.map((hue, index) => ({ index, band: hue.d })))("deck hue $index: the white card label clears 4.5:1 on its band", ({ band }) => {
    expect(ratio("#ffffff", band)).toBeGreaterThanOrEqual(4.5);
  });
});
