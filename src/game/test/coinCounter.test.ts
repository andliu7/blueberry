/**
 * The coin counter: what its pile says, and the contrast of its digits, read
 * from hud.css rather than restated, the way hudAnatomy.test.ts reads it.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { formatCoins, pileDiscs, shelfStacks, treasuryNote, treasuryProgress, TREASURY_FULL } from "../app/ui/CoinCounter";
import { DiamondMark } from "../app/ui/HudIcons";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const HUD_CSS = read("../app/ui/hud.css");

describe("the balance as it is written", () => {
  it("splits thousands with a thin space and never shows a negative", () => {
    expect(formatCoins(0)).toBe("0");
    expect(formatCoins(999)).toBe("999");
    expect(formatCoins(1240)).toBe("1 240");
    expect(formatCoins(6598529)).toBe("6 598 529");
    expect(formatCoins(-3)).toBe("0");
  });
});

describe("the pile only says how much is stored", () => {
  it("draws nothing at zero, so an empty treasury looks empty", () => {
    expect(shelfStacks(0)).toBe(0);
    expect(pileDiscs(0)).toBe(0);
  });

  it("never shrinks as the balance grows", () => {
    let stacks = 0;
    let discs = 0;
    for (let balance = 0; balance <= 5000; balance += 7) {
      expect(shelfStacks(balance)).toBeGreaterThanOrEqual(stacks);
      expect(pileDiscs(balance)).toBeGreaterThanOrEqual(discs);
      stacks = shelfStacks(balance);
      discs = pileDiscs(balance);
    }
    expect(stacks).toBe(9);
    expect(discs).toBe(3);
  });
});

describe("the rail is a meter of the balance against a full treasury", () => {
  it("is empty at nothing and full at the top", () => {
    expect(treasuryProgress(0).fraction).toBe(0);
    expect(treasuryProgress(TREASURY_FULL).fraction).toBe(1);
    expect(treasuryProgress(TREASURY_FULL * 50).fraction).toBe(1);
  });

  it("never restarts: more coins always draws more gold, up to the top", () => {
    let last = -1;
    for (let balance = 0; balance <= 3000; balance += 1) {
      const { fraction } = treasuryProgress(balance);
      expect(fraction).toBeGreaterThan(last);
      last = fraction;
    }
    for (const balance of [5000, 8852, 13685, 86420, 567890, TREASURY_FULL]) {
      const { fraction } = treasuryProgress(balance);
      expect(fraction).toBeGreaterThan(last);
      last = fraction;
    }
  });

  it("still says how far off the next stack is", () => {
    expect(treasuryProgress(100).toNext).toBe(100);
    expect(treasuryProgress(150).toNext).toBe(50);
    expect(treasuryProgress(199).toNext).toBe(1);
    expect(treasuryProgress(2000).toNext).toBeNull();
  });

  it("wins a stack at exactly the moment the fill says it does", () => {
    for (let balance = 0; balance < 2500; balance += 1) {
      const { toNext } = treasuryProgress(balance);
      if (toNext !== null) expect(shelfStacks(balance + toNext)).toBe(shelfStacks(balance) + 1);
    }
  });

  it("stays between empty and full, and keeps moving after the shelf is full", () => {
    for (let balance = 0; balance <= 5000; balance += 7) {
      const { fraction } = treasuryProgress(balance);
      expect(fraction).toBeGreaterThanOrEqual(0);
      expect(fraction).toBeLessThanOrEqual(1);
    }
    expect(treasuryProgress(2000).fraction).toBeLessThan(treasuryProgress(4000).fraction);
    expect(treasuryProgress(999999).fraction).toBeLessThan(1);
  });

  it("says the same thing in words", () => {
    expect(treasuryNote(0)).toBe("1 coin to your first stack");
    expect(treasuryNote(150)).toBe("50 coins to your next stack");
    expect(treasuryNote(199)).toBe("1 coin to your next stack");
    expect(treasuryNote(2000)).toBe("Your shelf is full, and the gold keeps climbing");
    expect(treasuryNote(TREASURY_FULL)).toBe("Your shelf is full");
  });
});

describe("one coin and a number (owner, 6 Nov 2026)", () => {
  const counter = read("../app/ui/CoinCounter.tsx");
  const coin = () => renderToStaticMarkup(createElement(DiamondMark, { heavy: true }));

  it("draws no rail, no pile and no hand-cut digits: the number is plain text like its neighbours", () => {
    expect(HUD_CSS).not.toMatch(/\.coin-counter-rail|\.coin-counter-fill|\.coin-counter-glint/);
    expect(counter).not.toMatch(/coin-counter-rail|CoinPile|<CoinNumerals/);
    expect(counter).toMatch(/className="hud-value hud-ink-diamond coin-counter-value"/);
  });

  it("paints the coin as metal: a graded field, a rim and a soft shine, on a blank face", () => {
    const markup = coin();
    expect(markup).toMatch(/radialGradient/);
    expect(markup).not.toMatch(/COIN_STAR|<polygon/);
    expect(markup).not.toMatch(/fill="var\(--cc-fill-hi\)"/);
  });
});

describe("reduced motion", () => {
  it("stops every counter animation under both switches", () => {
    expect(HUD_CSS).toMatch(/html\[data-motion="reduced"\] \.coin-counter \*/);
    expect(HUD_CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.coin-counter,\s*\.coin-counter \*/);
  });
});

describe("the +N under the rail while coins fly (reward gauntlet, round 4)", () => {
  const counter = read("../app/ui/CoinCounter.tsx");
  const hud = read("../app/ui/hud.css");
  it("reads the whole payout from the first frame, never +0, and holds until the last coin is in", () => {
    expect(counter).toContain("pay !== null && flying");
    expect(counter).toContain("amount: value - pay.from");
    expect(hud).toMatch(/\.coin-counter-gain\[data-hold\] \{[\s\S]*?coin-gain-hold/);
  });
});
