/**
 * "Draw it from the name", read by the engine the browser uses.
 *
 * In the app the board is read by Indigo (the WASM inside Ketcher), and the
 * answer key was written by RDKit. Both call the same InChI library, and this
 * file holds them to it: each item's drawings (scrambled atom order as a
 * molfile, random-order SMILES, every hydrogen drawn, every wedge and E/Z) go
 * through Indigo here in node and must grade right.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import { gradeNameDraw, indexKnown } from "../naming/draw/grade";
import { KNOWN_STRUCTURES, NAME_DRAW_ITEMS } from "../naming/draw/nameDraw.generated";
import { RING_TEMPLATES } from "../naming/draw/ringTemplates.generated";

interface Cases {
  readonly cases: readonly { readonly id: string; readonly smiles: readonly string[]; readonly molfile: string }[];
  readonly strangers: readonly { readonly smiles: string; readonly inchi: string }[];
}

interface Indigo {
  readonly MapStringString: new () => unknown;
  readonly convert: (structure: string, format: string, options: unknown) => string;
}

const CASES = JSON.parse(readFileSync(fileURLToPath(new URL("./nameDrawCases.generated.json", import.meta.url)), "utf8")) as Cases;
const known = indexKnown(KNOWN_STRUCTURES);

let toInchi: (structure: string) => string;

beforeAll(async () => {
  // The same WASM build Ketcher loads, without its renderer.
  const load = createRequire(import.meta.url)("indigo-ketcher/jsNoRender") as (() => Promise<Indigo>) & { default?: () => Promise<Indigo> };
  const indigo = await (load.default ?? load)();
  const options = new indigo.MapStringString();
  toInchi = (structure) => indigo.convert(structure, "inchi", options);
}, 60_000);

describe("Indigo reads each drawing as the item's key", () => {
  it("grades every scrambled molfile and every SMILES redrawing right", () => {
    expect(CASES.cases.length).toBe(NAME_DRAW_ITEMS.length);
    for (const row of CASES.cases) {
      const asked = NAME_DRAW_ITEMS.find((item) => item.id === row.id)!;
      for (const drawing of [row.molfile, ...row.smiles]) {
        const verdict = gradeNameDraw(toInchi(drawing), asked, known);
        expect(verdict.kind, `${asked.name} drawn as ${drawing.length > 80 ? "its molfile" : drawing}`).toBe("right");
      }
    }
  }, 120_000);

  it("names a wrong drawing the same way from Indigo's InChI", () => {
    const bar = NAME_DRAW_ITEMS.find((item) => item.name === "2-methylbutan-1-ol")!;
    const moved = CASES.cases.find((row) => row.id === "nd-3-methylbutan-1-ol")!;
    const verdict = gradeNameDraw(toInchi(moved.molfile), bar, known);
    expect(verdict).toMatchObject({ kind: "wrong", differs: "substituentPosition", drew: { name: "3-methylbutan-1-ol" } });
  });

  it("reads each ring key's molfile as the ring the key names", () => {
    for (const [key, ring] of Object.entries(RING_TEMPLATES)) expect(toInchi(ring.molfile), key).toBe(ring.inchi);
  });

  it("agrees with RDKit on drawings that are in no table", () => {
    for (const stranger of CASES.strangers) expect(toInchi(stranger.smiles), stranger.smiles).toBe(stranger.inchi);
  });
});
