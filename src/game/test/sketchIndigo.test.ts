/**
 * A second reader for the sketch pad's output: Indigo, the WASM inside
 * Ketcher that the app's "Draw the product" and "Draw it" graders read a
 * drawing with. For every hand-picked stereo drawing and a sample of the
 * built wedge drawings, Indigo must give the pad's molfile and the pad's
 * SMILES the InChI that RDKit gave (sketchMolecules.generated.json).
 *
 * This is the evidence for QUESTIONS 6: a sketch's molfile can be handed to
 * the existing InChI graders as it is. Nothing here ships to the browser.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { beforeAll, describe, expect, it } from "vitest";

import { toMolfile, toSmiles, unreadSides, unreadWedges } from "../sandbox/sketch/chem";
import { RULES } from "../sandbox/sketch/types";
import { stereoCases, stereoDrawings } from "./sketchReplay";

interface Indigo {
  readonly MapStringString: new () => unknown;
  readonly convert: (structure: string, format: string, options: unknown) => string;
}

const pinned: Record<string, { smiles: string; inchi: string }> = JSON.parse(readFileSync(fileURLToPath(new URL("./sketchMolecules.generated.json", import.meta.url)), "utf8"));

let toInchi: (structure: string) => string;

beforeAll(async () => {
  // The same WASM build Ketcher loads, without its renderer.
  const load = createRequire(import.meta.url)("indigo-ketcher/jsNoRender") as (() => Promise<Indigo>) & { default?: () => Promise<Indigo> };
  const indigo = await (load.default ?? load)();
  const options = new indigo.MapStringString();
  toInchi = (structure) => indigo.convert(structure, "inchi", options).trim();
}, 60_000);

describe("Indigo reads the pad's output the way RDKit does", () => {
  it("gives every hand-picked stereo drawing RDKit's InChI, from the molfile and from the SMILES", () => {
    for (const d of stereoCases()) {
      const want = pinned[d.name]!.inchi;
      expect(toInchi(toSmiles(d.sketch)), `${d.name}, SMILES`).toBe(want);
      // A wedge the pad says it did not read is still in the molfile; Indigo, like RDKit, sees no centre there.
      expect(toInchi(toMolfile(d.sketch, RULES.bond)), `${d.name}, molfile`).toBe(want);
    }
  }, 60_000);

  it("agrees on the hand of the built wedge drawings the pad read in full", () => {
    let checked = 0;
    let agree = 0;
    for (const d of stereoDrawings().slice(0, 300)) {
      if (unreadWedges(d.sketch).length > 0 || unreadSides(d.sketch) > 0) continue;
      const want = pinned[d.name]!.inchi;
      checked++;
      if (toInchi(toSmiles(d.sketch)) === want && toInchi(toMolfile(d.sketch, RULES.bond)) === want) agree++;
    }
    expect(checked).toBeGreaterThan(150);
    expect(agree).toBe(checked);
  }, 120_000);
});
