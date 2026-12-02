/**
 * The shared stereo core (src/game/sandbox/stereo.ts) that the sandbox and the
 * stereocenter walk question both read.
 *
 * Every expected value below was printed by scripts/gen_stereo_set.py (Python
 * RDKit 2026.03: FindPotentialStereo, rdCIPLabeler, ETKDGv3 + MMFF) on 30 Nov
 * 2026 and copied here, so a regenerated file that changes the chemistry
 * fails loudly. None of it is recalled. Atom indices follow each SMILES, with
 * the H on a stereocenter appended right after the heavy atoms.
 */
import { describe, expect, it } from "vitest";

import {
  cipLabel,
  handedness3D,
  handednessFromDrawing,
  isStereocenter,
  neighbours,
  priorities,
  priorityOf,
  sphereSteps,
  splitSphere,
  stereoMolecule,
  stereoMolecules,
  stereocenters,
  verdict,
  wedgedBondAt,
  type StereoMolecule,
} from "../sandbox/stereo";

function mol(id: string): StereoMolecule {
  const m = stereoMolecule(id);
  if (m === null) throw new Error(`missing ${id}`);
  return m;
}

function els(m: StereoMolecule, ids: readonly number[]): string[] {
  return ids.map((i) => m.atoms[i]!.el);
}

/** The sphere numbers at which a tie split. */
function decidedAt(m: StereoMolecule, atom: number): number[] {
  return sphereSteps(m, atom).filter((s) => s.decided).map((s) => s.sphere);
}

describe("stereo core: RDKit values on known molecules", () => {
  it("2-butanol, both hands: C2 is the only stereocenter, OH > ethyl > methyl > H", () => {
    const a = mol("butan-2-ol-a"); // C[C@@H](O)CC
    const b = mol("butan-2-ol-b"); // C[C@H](O)CC
    expect(stereocenters(a)).toEqual([1]);
    expect(cipLabel(a, 1)).toBe("R");
    expect(cipLabel(b, 1)).toBe("S");
    expect(priorities(a, 1)).toEqual([2, 3, 0, 5]);
    expect(els(a, priorities(a, 1))).toEqual(["O", "C", "C", "H"]);
    // O and H settle at sphere 1; ethyl beats methyl one sphere out.
    expect(decidedAt(a, 1)).toEqual([1, 2]);
    expect(splitSphere(sphereSteps(a, 1), 3, 0)).toBe(2);
    const sphere2 = sphereSteps(a, 1)[1]!;
    expect(sphere2.branches.map((br) => [br.from, br.sets])).toEqual([
      [0, [["H", "H", "H"]]],
      [3, [["C", "H", "H"]]],
    ]);
  });

  it("2-butanol with no stereo given: still a stereocenter, no label", () => {
    const m = mol("butan-2-ol-flat");
    expect(isStereocenter(m, 1)).toBe(true);
    expect(cipLabel(m, 1)).toBeNull();
  });

  it("alanine (N[C@@H](C)C(=O)O): S, NH2 > COOH > CH3 > H", () => {
    const m = mol("alanine");
    expect(stereocenters(m)).toEqual([1]);
    expect(cipLabel(m, 1)).toBe("S");
    expect(els(m, priorities(m, 1))).toEqual(["N", "C", "C", "H"]);
    expect(priorityOf(m, 1, 3)).toBe(2); // the carboxyl carbon
    expect(priorityOf(m, 1, 2)).toBe(3); // the methyl
    expect(splitSphere(sphereSteps(m, 1), 3, 2)).toBe(2);
    // The C=O counts its O twice: the carboxyl set is (O, O, O).
    const cooh = sphereSteps(m, 1)[1]!.branches.find((br) => br.from === 3)!;
    expect(cooh.sets).toEqual([["O", "O", "O"]]);
    expect(cooh.atoms.filter((x) => x.dup)).toHaveLength(1);
  });

  it("2-bromobutane (C[C@@H](Br)CC): R, Br first", () => {
    const m = mol("bromobutane");
    expect(cipLabel(m, 1)).toBe("R");
    expect(els(m, priorities(m, 1))).toEqual(["Br", "C", "C", "H"]);
    expect(priorities(m, 1)).toEqual([2, 3, 0, 5]);
  });

  it("3-methylhexane: propyl and ethyl tie twice and split at sphere 3", () => {
    const m = mol("methylhexane"); // CCC[C@@H](C)CC
    expect(stereocenters(m)).toEqual([3]);
    expect(cipLabel(m, 3)).toBe("S");
    expect(priorities(m, 3)).toEqual([2, 5, 4, 7]);
    expect(decidedAt(m, 3)).toEqual([1, 2, 3]);
    expect(splitSphere(sphereSteps(m, 3), 2, 5)).toBe(3);
  });

  it("a ring: 3-methylcyclohexanone C3 is R and the two ring arms split at sphere 3", () => {
    const m = mol("methylcyclohexanone"); // C[C@@H]1CCCC(=O)C1
    expect(stereocenters(m)).toEqual([1]);
    expect(cipLabel(m, 1)).toBe("R");
    expect(priorities(m, 1)).toEqual([7, 2, 0, 8]);
    expect(splitSphere(sphereSteps(m, 1), 7, 2)).toBe(3);
  });

  it("a ring with none: methylcyclohexane C1 has two identical ring arms", () => {
    const m = mol("methylcyclohexane"); // CC1CCCCC1
    expect(stereocenters(m)).toEqual([]);
    const v = verdict(m, 1);
    expect(v.verdict).toBe("twoSame");
    if (v.verdict === "twoSame") expect(v.same).toEqual([2, 6]);
    // The two arms never split, all the way round the ring.
    expect(splitSphere(sphereSteps(m, 1), 2, 6)).toBeNull();
  });

  it("non-stereocenter sp3 carbons: 2-propanol C2 and 3-pentanol C3", () => {
    const p = mol("propan-2-ol"); // CC(C)O
    expect(stereocenters(p)).toEqual([]);
    const v = verdict(p, 1);
    expect(v.verdict).toBe("twoSame");
    if (v.verdict === "twoSame") expect(v.same).toEqual([0, 2]);

    const q = mol("pentan-3-ol"); // CCC(O)CC
    const w = verdict(q, 2);
    expect(w.verdict).toBe("twoSame");
    if (w.verdict === "twoSame") expect(w.same).toEqual([1, 4]);
    expect(splitSphere(sphereSteps(q, 2), 1, 4)).toBeNull();
  });

  it("sp2 and OH atoms are not candidates: fewer than four groups", () => {
    const m = mol("alanine");
    expect(verdict(m, 4).verdict).toBe("notFourGroups"); // carbonyl O
    expect(verdict(m, 3).verdict).toBe("notFourGroups"); // carboxyl C, sp2
    expect(sphereSteps(m, 3)).toEqual([]);
  });

  it("menthol: three stereocenters, S R R", () => {
    const m = mol("menthol"); // CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O
    expect(stereocenters(m)).toEqual([3, 6, 9]);
    expect([3, 6, 9].map((a) => cipLabel(m, a))).toEqual(["S", "R", "R"]);
  });

  it("glyceraldehyde: CHO beats CH2OH at sphere 2 through the duplicated O", () => {
    const m = mol("glyceraldehyde"); // OC[C@@H](O)C=O
    expect(cipLabel(m, 2)).toBe("R");
    expect(priorities(m, 2)).toEqual([3, 4, 1, 6]);
    const s2 = sphereSteps(m, 2)[1]!;
    expect(s2.branches.map((br) => [br.from, br.sets[0]])).toEqual([
      [1, ["O", "H", "H"]],
      [4, ["O", "O", "H"]],
    ]);
  });
});

describe("stereo core: geometry agrees with RDKit on every labelled centre", () => {
  const labelled = stereoMolecules().flatMap((m) =>
    m.stereocenters.filter((s) => s.label !== null).map((s) => [m.id, s.atom, s.label] as const),
  );

  it.each(labelled)("%s atom %i: the 3-D model reads %s", (id, atom, label) => {
    expect(handedness3D(mol(id), atom)).toBe(label);
  });

  it.each(labelled)("%s atom %i: RDKit's own wedge drawing reads %s", (id, atom, label) => {
    expect(handednessFromDrawing(mol(id), atom)).toBe(label);
  });

  it.each(labelled)("%s atom %i: flipping the wedge to a dash gives the mirror image", (id, atom, label) => {
    const m = mol(id);
    const bond = wedgedBondAt(m, atom);
    expect(bond).toBeGreaterThanOrEqual(0);
    const flipped = m.bonds[bond]!.wedge === "wedge" ? "dash" : "wedge";
    expect(handednessFromDrawing(m, atom, new Map([[bond, flipped]]))).toBe(label === "R" ? "S" : "R");
    expect(handednessFromDrawing(m, atom, new Map([[bond, null]]))).toBeNull();
  });
});

describe("stereo core: data integrity", () => {
  it("every stereocenter has four neighbours, ranked without ties", () => {
    for (const m of stereoMolecules()) {
      for (const s of m.stereocenters) {
        expect(new Set(s.ranking).size).toBe(4);
        expect([...s.ranking].sort((x, y) => x - y)).toEqual([...neighbours(m, s.atom)].sort((x, y) => x - y));
        expect(s.steps.at(-1)!.groups.every((g) => g.length === 1)).toBe(true);
      }
    }
  });

  it("every drawn atom has 2-D coordinates and every atom has 3-D", () => {
    for (const m of stereoMolecules()) {
      m.atoms.forEach((a, i) => {
        expect(Number.isFinite(a.x + a.y + a.z)).toBe(true);
        expect(a.x2 !== undefined).toBe(i < m.shown);
      });
    }
  });

  it("no molecule name carries an R or S: labels come from RDKit only", () => {
    for (const m of stereoMolecules()) expect(m.name).not.toMatch(/\((R|S)\)/);
  });
});
