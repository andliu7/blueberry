/**
 * The path sky has no supernovas (owner, 2026-11-15: "remove supernovas in the
 * background of the path"). They were added on 2026-10-20 as a four-point star
 * flash closing to a red or blue glow; this file pinned that and now pins that
 * it is gone. The shooting stars went on 2026-12-29 ("no comets on the pathway
 * page. too much going on"); the still, drifting stars stay.
 *
 * The suite runs without a DOM, so these read the source, the way
 * canvasBackdrop.test.ts does.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(
  fileURLToPath(new URL("../tabs/pathway/pathStars.css", import.meta.url)),
  "utf8",
);
const TSX = readFileSync(
  fileURLToPath(new URL("../tabs/pathway/PathStars.tsx", import.meta.url)),
  "utf8",
);
/** Code without comments, so a check reads the rules and not the prose. */
const RULES = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
const CODE = TSX.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("path sky without supernovas", () => {
  it("spawns no supernova and draws no still glow", () => {
    for (const part of ["pop", "bloom", "flash", "glow", "ripple", "still"]) {
      expect(CODE, part).not.toContain(`path-stars-${part}`);
      expect(RULES, part).not.toContain(`path-stars-${part}`);
    }
    expect(CODE).not.toContain("POP_TONES");
  });

  it("keeps the star layers and draws no shooting stars", () => {
    expect(CODE).toContain("path-stars-layer");
    expect(CODE + RULES).not.toMatch(/path-stars-(shoot|fx)/);
  });
});
