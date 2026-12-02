/**
 * The header readouts open anchored popups, not the old full-screen spotlight
 * (owner, 1 Dec 2026: "i don't like the focusing in on the coins and energy.
 * or the streak. maybe just make them popups").
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { placePopover, POPOVER_GAP, POPOVER_GUTTER } from "../app/ui/hudPopover";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const HUD_TSX = read("../app/ui/Hud.tsx");
const HUD_CSS = read("../app/ui/hud.css");

const phone = { width: 390, height: 844 };
const card = { width: 320, height: 380 };

describe("placing a readout's popup", () => {
  it("hangs under the readout with its arrow on the readout's centre", () => {
    const anchor = { left: 150, top: 8, width: 44, height: 44 };
    const p = placePopover(anchor, card, { width: 1280, height: 800 });
    expect(p.mode).toBe("anchored");
    if (p.mode !== "anchored") return;
    expect(p.top).toBe(8 + 44 + POPOVER_GAP);
    expect(p.left + p.arrow).toBe(172);
  });

  it("never runs off the right edge at 390 wide, for coins near it", () => {
    const coins = { left: 300, top: 8, width: 60, height: 44 };
    const p = placePopover(coins, card, phone);
    expect(p.mode).toBe("anchored");
    if (p.mode !== "anchored") return;
    expect(p.left + card.width).toBeLessThanOrEqual(phone.width - POPOVER_GUTTER);
    expect(p.left).toBeGreaterThanOrEqual(POPOVER_GUTTER);
    // The arrow still points into the coins.
    expect(p.left + p.arrow).toBeGreaterThan(coins.left);
  });

  it("becomes a bottom sheet when it cannot fit under the readout", () => {
    const anchor = { left: 300, top: 8, width: 44, height: 44 };
    expect(placePopover(anchor, { width: 320, height: 700 }, { width: 390, height: 600 }).mode).toBe("sheet");
    expect(placePopover(anchor, { width: 380, height: 200 }, { width: 390, height: 844 }).mode).toBe("sheet");
  });
});

describe("the readouts open a popup, not a spotlight", () => {
  it("marks each readout as a disclosure for a dialog", () => {
    expect(HUD_TSX).toContain('aria-haspopup="dialog"');
    expect(HUD_TSX).toContain("aria-expanded={expanded}");
  });

  it("draws a non-modal dialog with no showModal, no dim and no spotlight", () => {
    expect(HUD_TSX).not.toMatch(/\.showModal\(/);
    expect(HUD_TSX).not.toMatch(/aria-modal=/);
    expect(HUD_TSX).toMatch(/role="dialog"/);
    expect(HUD_CSS).not.toMatch(/\.hud-spot|\.hud-sheet\b/);
  });

  it("closes on Escape and on a tap outside", () => {
    expect(HUD_TSX).toMatch(/event\.key !== "Escape"/);
    expect(HUD_TSX).toMatch(/addEventListener\("pointerdown"/);
  });

  it("stops the pop under both reduced motion switches", () => {
    expect(HUD_CSS).toMatch(/html\[data-motion="reduced"\] \.hud-pop/);
    expect(HUD_CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.hud-pop,/);
  });
});
