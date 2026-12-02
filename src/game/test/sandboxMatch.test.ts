/**
 * The sandbox's "type a molecule" matcher (src/game/sandbox/smilesMatch.ts)
 * against RDKit. Every case in sandboxSmilesCases.generated.json is an RDKit
 * random (or Kekule) SMILES of a curated molecule, its mirror image or its
 * stereo-free form, with the match RDKit's canonical SMILES say is right
 * (scripts/gen_sandbox_keys.py). The matcher must agree on all of them.
 */
import { describe, expect, it } from "vitest";

import CASES from "./sandboxSmilesCases.generated.json";
import { SANDBOX_KEYS } from "../sandbox/sandboxKeys.generated";
import { matchInchi, matchName, matchSmiles, parseSmiles, SmilesError } from "../sandbox/smilesMatch";
import { stereoMolecules } from "../sandbox/stereo";

describe("matchSmiles agrees with RDKit", () => {
  it("has a real number of cases", () => {
    expect(CASES.cases.length).toBeGreaterThan(200);
  });
  for (const c of CASES.cases) {
    it(`${c.form} ${c.from ?? "absent"}: ${c.smiles}`, () => {
      expect(matchSmiles(c.smiles)).toEqual(c.expect);
    });
  }
});

describe("parseSmiles", () => {
  it("reads a bracket H and ring closure in SMILES order", () => {
    const p = parseSmiles("C[C@@H]1CCCC(=O)C1");
    expect(p.atoms[1]!.chiral).toBe("@@");
    // from atom 0, then the bracket H, then the ring closure partner (atom 7), then atom 2.
    expect(p.atoms[1]!.order).toEqual([0, -1, 7, 2]);
  });
  it("gives plain reasons for bad input", () => {
    expect(() => parseSmiles("")).toThrow(SmilesError);
    expect(() => parseSmiles("CC.O")).toThrow(/One molecule/);
    expect(() => parseSmiles("CC(C")).toThrow(/never closed/);
    expect(() => parseSmiles("C1CC")).toThrow(/never closed/);
    expect(() => parseSmiles("C?")).toThrow(/can't read/);
  });
});

describe("matchName and the InChI keys", () => {
  it("finds a curated molecule by name, any case", () => {
    expect(matchName("Menthol")).toBe("menthol");
    expect(matchName("nothing here")).toBeNull();
  });
  it("has an InChI pair for every curated molecule", () => {
    expect(SANDBOX_KEYS.map((k) => k.id)).toEqual(stereoMolecules().map((m) => m.id));
    for (const k of SANDBOX_KEYS) expect(k.inchi.startsWith("InChI=1S/")).toBe(true);
  });
  it("matches a drawing by InChI: the molecule, its mirror image, and stereo-free", () => {
    const a = SANDBOX_KEYS.find((k) => k.id === "butan-2-ol-a")!;
    expect(matchInchi(a.inchi)).toEqual({ id: "butan-2-ol-a", relation: "same" });
    // a's mirror image is b, which the set holds, so it is "same" as b.
    expect(matchInchi(a.mirrorInchi)).toEqual({ id: "butan-2-ol-b", relation: "same" });
    const menthol = SANDBOX_KEYS.find((k) => k.id === "menthol")!;
    expect(matchInchi(menthol.mirrorInchi)).toEqual({ id: "menthol", relation: "mirror" });
    expect(matchInchi("InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3")).toBeNull();
    expect(matchInchi("")).toBeNull();
  });
});
