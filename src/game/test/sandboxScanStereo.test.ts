/**
 * The scan on E and Z: which double bonds have a side nobody worked out, and
 * the Wittig, where the ylide's structure says which alkene leads. RDKit (the
 * build the browser loads) writes and reads every structure here.
 *
 * reports/dec25/chem/scripts/open.py holds openCenters and openBonds to
 * Python RDKit's FindPotentialStereo over every molecule in the scan's cases.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { prepare, react } from "../sandbox/scan/react";
import { SCAN_DATA } from "../sandbox/scan/scanTemplates.generated";
import type { Candidate, Chem } from "../sandbox/scan/types";
import { ylideClass } from "../sandbox/scan/wittig";
import { testChem } from "./sandboxScanChem";

// Each reaction is tried against every rule in the list, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

let chem: Chem;
beforeAll(async () => {
  chem = await testChem();
}, 60_000);

const PPH3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";

function wittig(carbonyl: string, ylide: string): Candidate {
  const given = prepare(chem, SCAN_DATA, [carbonyl, ylide]);
  const out = react(chem, SCAN_DATA, given.molecules, given.tags);
  if (out.kind !== "product") throw new Error(`${carbonyl} + ${ylide}: ${out.kind}`);
  return out.candidate;
}

describe("stereo that is not worked out", () => {
  it("sees a double bond with no side, and only where cis and trans exist", () => {
    for (const s of ["CC=CC", "CC=Cc1ccccc1", "C/C=C/C=CC", "CC=NO", "C1CCCCCC=C1"]) expect(chem.openBonds(s), s).toBe(true);
    for (const s of ["C/C=C/C", "C/C=C\\C", "C=CC", "CC(C)=CC", "C1=CCCCC1", "CCN=[N+]=[N-]"]) expect(chem.openBonds(s), s).toBe(false);
  });

  it("sees a missing wedge, cis and trans on a ring included", () => {
    for (const s of ["CC(Br)CC", "CC1CCC(C)CC1"]) expect(chem.openCenters(s), s).toBe(true);
    for (const s of ["C[C@H](Br)CC", "C[C@H]1CC[C@@H](C)CC1", "CC=CC", "CC(C)C"]) expect(chem.openCenters(s), s).toBe(false);
  });
});

describe("Wittig: the ylide the student used, and the main alkene", () => {
  it("names the student's ylide, never the catalogue example's", () => {
    // The review's case: butanal and Ph3P=CHCH3 read "With Ph3P=CH2".
    expect(wittig("CCCC=O", `CC=${PPH3}`).conditions).toBe("Ph3P=CHCH3 (an unstabilized ylide)");
    expect(wittig("CCCC=O", `CCCC=${PPH3}`).conditions).toBe("Ph3P=CHCH2CH2CH3 (an unstabilized ylide)");
    expect(wittig("CCCC=O", `CC(C)=${PPH3}`).conditions).toBe("the ylide you drew (an unstabilized ylide)");
    expect(wittig("CCCC=O", `C(c1ccccc1)=${PPH3}`).conditions).toBe("the ylide you drew");
    expect(wittig("CCCC=O", `C=${PPH3}`).conditions).toContain("Ph3P=CH2");
  });

  it("draws mainly Z from an unstabilized ylide and mainly E from a stabilized one", () => {
    const cases = [
      ["CCCC=O", `CC=${PPH3}`, "C/C=C\\CCC", "mainly Z"],
      ["O=Cc1ccccc1", `CC=${PPH3}`, "C/C=C\\c1ccccc1", "mainly Z"],
      ["O=Cc1ccccc1", `CCOC(=O)C=${PPH3}`, "CCOC(=O)/C=C/c1ccccc1", "mainly E"],
      // The aldehyde's own wedge is carried through.
      ["CC[C@H](C)C=O", `CC=${PPH3}`, "C/C=C\\[C@@H](C)CC", "mainly Z"],
    ] as const;
    for (const [aldehyde, ylide, product, main] of cases) {
      const c = wittig(aldehyde, ylide);
      expect(c.products.map((p) => [p.smiles, p.main]), aldehyde).toEqual([[chem.canonical(product), main]]);
      expect(c.notes.length).toBe(1);
    }
  });

  it("says nothing about E and Z where there is none, or the structures do not settle it", () => {
    for (const [carbonyl, ylide, open] of [
      ["CCCC=O", `C=${PPH3}`, false],
      ["CCCC=O", `CC(C)=${PPH3}`, false],
      ["CCCC=O", `C(c1ccccc1)=${PPH3}`, true],
      ["CCC(C)=O", `CC=${PPH3}`, true],
    ] as const) {
      const c = wittig(carbonyl, ylide);
      expect(c.products[0]!.main).toBeUndefined();
      expect(c.notes).toEqual([]);
      // Where there are two forms, the page then says it did not work out which.
      expect(chem.openBonds(c.products[0]!.smiles), c.products[0]!.smiles).toBe(open);
    }
  });

  it("reads the ylide's class from its structure", () => {
    for (const s of [`CC(=O)C=${PPH3}`, `COC(=O)C(C)=${PPH3}`, `N#CC=${PPH3}`, `O=CC=${PPH3}`, `CS(=O)(=O)C=${PPH3}`]) expect(ylideClass(chem, s), s).toBe("stabilized");
    for (const s of [`CCC=${PPH3}`, `C1CC1=${PPH3}`]) expect(ylideClass(chem, s), s).toBe("unstabilized");
    for (const s of [`C(c1ccccc1)=${PPH3}`, `C=CC=${PPH3}`, `COC=${PPH3}`, "CC=P(C)(C)C", "CCC=O"]) expect(ylideClass(chem, s), s).toBeNull();
  });
});
