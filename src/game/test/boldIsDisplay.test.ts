/**
 * Bold labels wear the display face (owner, 25 Dec: "that's a different font and
 * I don't know why that keeps happening").
 *
 * The game's default font is the system one, for sentences. A stylesheet rule
 * that makes a label heavy without naming the display face draws it in the
 * system font, next to a Nunito heading. This reads every stylesheet of the
 * game and names each rule that forgot. A bold word inside a
 * sentence (strong, b, em, mark) keeps the sentence's font, so it is let off.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const GAME = fileURLToPath(new URL("../", import.meta.url));
/** The staff screens and the mascot's own art are not read. */
const SKIPPED = ["admin", "mascot"];
const SHEETS = readdirSync(GAME, { recursive: true, encoding: "utf8" })
  .map((path) => path.replaceAll("\\", "/"))
  .filter((path) => path.endsWith(".css") && !SKIPPED.includes(path.split("/")[0] ?? ""));

function forgetful(css: string): string[] {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  for (const [, selector = "", body = ""] of bare.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const weight = Number(/font-weight:\s*(\d+)/.exec(body)?.[1] ?? 0);
    if (weight < 700 || /font-family|\bfont:/.test(body)) continue;
    if (/(^|[\s>])(strong|b|em|mark)(?![\w-])/.test(selector.trim())) continue;
    found.push(selector.trim());
  }
  return found;
}

describe("every bold label is in the display face", () => {
  it("finds the stylesheets", () => expect(SHEETS.length).toBeGreaterThan(40));
  for (const sheet of SHEETS) {
    it(sheet, () => expect(forgetful(readFileSync(`${GAME}${sheet}`, "utf8"))).toEqual([]));
  }
});
