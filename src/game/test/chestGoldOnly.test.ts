/**
 * The chest holds gold and nothing else (owner, 9 Nov). This reads the chest's
 * own sources, the generated paint included, and the script that generates it,
 * and fails if a stone of any colour is drawn again.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CHEST = resolve(__dirname, "../chest");
const GENERATOR = resolve(__dirname, "../../../scripts/gen-chest-model.mjs");
const STONE = /ruby|rubies|emerald|sapphire|amethyst|jewel|\bstones?\b|jw-|StoneArt|StoneTone/i;

describe("the chest is gold only", () => {
  const files = [...readdirSync(CHEST).map((name) => resolve(CHEST, name)), GENERATOR];

  it.each(files)("%s draws no gemstone", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(STONE);
  });

  it("still fills the painted box with coins", () => {
    const paint = readFileSync(resolve(CHEST, "chestPaint.ts"), "utf8");
    expect(paint.match(/href=\\"#crc\\"/g)?.length).toBe(92);
  });
});
