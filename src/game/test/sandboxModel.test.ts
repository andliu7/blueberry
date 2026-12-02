/**
 * Sandbox molecule mode (src/game/sandbox/sandboxModel.ts). Every right answer
 * here is RDKit's, read from the stereo core (cipLabel, priorities, verdict),
 * whose values stereoCore.test.ts pins. What this file pins is that the
 * sandbox keeps the student's drawing, the 3-D model and RDKit in step.
 */
import { describe, expect, it } from "vitest";

import { place } from "../beats/model3d";
import {
  answerHand,
  chipLabels,
  clockwiseOnScreen,
  cycleWedge,
  drawnBonds,
  drawnHands,
  gradeMarks,
  gradePriorities,
  mirrorEdits,
  modelAtoms,
  modelFit,
  reasonFor,
  turnFourBack,
  walkTo,
  wedgeableBonds,
  type Point3,
} from "../sandbox/sandboxModel";
import { cipLabel, priorities, stereoMolecule, stereoMolecules, wedgedBondAt, type StereoMolecule } from "../sandbox/stereo";

const mol = (id: string): StereoMolecule => {
  const m = stereoMolecule(id);
  if (m === null) throw new Error(id);
  return m;
};

const labelled = stereoMolecules().flatMap((m) => m.stereocenters.filter((s) => s.label !== null).map((s) => ({ m, c: s.atom, label: s.label! })));

function screen(atoms: readonly Point3[], yaw: number, pitch: number) {
  return place({ smiles: "", labels: [], atoms, bonds: [] }, yaw, pitch);
}

describe("drawing and model agree with RDKit", () => {
  it("covers a real number of labelled centres", () => {
    expect(labelled.length).toBeGreaterThanOrEqual(14);
  });
  for (const { m, c, label } of labelled) {
    it(`${m.id} atom ${c}: untouched drawing reads ${label}, model fits`, () => {
      expect(drawnHands(m, new Map()).get(c)).toBe(label);
      expect(modelFit(m, new Map())).toBe("normal");
      expect(answerHand(m, new Map(), c)).toBe(label);
    });
    it(`${m.id} atom ${c}: priority 4 turned to the back, 1-2-3 runs ${label === "R" ? "clockwise" : "anticlockwise"}`, () => {
      for (const mirrored of [false, true]) {
        const atoms = modelAtoms(m, mirrored);
        const { yaw, pitch } = turnFourBack(atoms, m, c);
        const p = screen(atoms, yaw, pitch);
        const [r1, r2, r3, r4] = priorities(m, c) as [number, number, number, number];
        // The bond to 4 points straight away from the viewer.
        expect(p[r4]!.depth).toBeLessThan(p[c]!.depth);
        expect(Math.hypot(p[r4]!.sx - p[c]!.sx, p[r4]!.sy - p[c]!.sy)).toBeLessThan(1e-6);
        const want = mirrored ? (label === "R" ? "S" : "R") : label;
        expect(clockwiseOnScreen(p[r1]!, p[r2]!, p[r3]!)).toBe(want === "R");
      }
    });
  }
});

describe("flipping wedges", () => {
  it("2-butanol: one tap turns the wedge to a dash, the label to its mirror and the model to its mirror image", () => {
    const m = mol("butan-2-ol-a");
    const bond = wedgedBondAt(m, 1);
    expect(cipLabel(m, 1)).toBe("R");
    const dashed = cycleWedge(m, new Map(), bond, 1); // wedge -> dash
    expect(dashed.get(bond)).toEqual({ center: 1, kind: "dash" });
    expect(drawnHands(m, dashed).get(1)).toBe("S");
    expect(modelFit(m, dashed)).toBe("mirror");
    expect(answerHand(m, dashed, 1)).toBe("S");
    const plain = cycleWedge(m, dashed, bond, 1); // dash -> plain
    expect(drawnHands(m, plain).get(1)).toBeNull();
    // No wedge: the answer is the model on screen, which is RDKit's.
    expect(answerHand(m, plain, 1)).toBe("R");
  });

  it("a wedge on a bond whose RDKit narrow end is the other atom is re-anchored at the stereocenter", () => {
    const m = mol("butan-2-ol-a");
    const bond = m.bonds.findIndex((b) => b.a === 0 && b.b === 1); // methyl to C2, narrow end at the methyl
    expect(wedgeableBonds(m).get(bond)).toBe(1);
    // Clear RDKit's wedge, then wedge the methyl bond: a drawing RDKit's ranking can read.
    const cleared = cycleWedge(m, cycleWedge(m, new Map(), wedgedBondAt(m, 1), 1), wedgedBondAt(m, 1), 1);
    const edits = cycleWedge(m, cleared, bond, 1);
    const drawn = drawnBonds(m, edits).find((b) => b.index === bond)!;
    expect(drawn).toMatchObject({ a: 1, b: 0, wedge: "wedge" });
    expect(drawnHands(m, edits).get(1)).not.toBeNull();
  });

  it("all wedges flipped is the mirror image at every centre (menthol)", () => {
    const m = mol("menthol");
    const flipped = mirrorEdits(m);
    expect(modelFit(m, flipped)).toBe("mirror");
    for (const s of m.stereocenters) expect(drawnHands(m, flipped).get(s.atom)).not.toBe(s.label);
  });

  it("one centre of three flipped is a different stereoisomer, not a mirror image (menthol)", () => {
    const m = mol("menthol");
    const c = m.stereocenters[0]!.atom;
    const bond = wedgedBondAt(m, c);
    const was = m.bonds[bond]!.wedge!;
    const edits = new Map([[bond, { center: c, kind: was === "wedge" ? ("dash" as const) : ("wedge" as const) }]]);
    const hands = drawnHands(m, edits);
    expect(hands.get(c)).not.toBe(m.stereocenters[0]!.label);
    for (const s of m.stereocenters.slice(1)) expect(hands.get(s.atom)).toBe(s.label);
    expect(modelFit(m, edits)).toBe("mixed");
  });
});

describe("marking stereocenters", () => {
  it("grades against RDKit's FindPotentialStereo and explains a miss", () => {
    const m = mol("pentan-3-ol");
    const r = gradeMarks(m, new Set([2]));
    expect(r.wrong).toEqual([2]);
    expect(r.allRight).toBe(false);
    expect(reasonFor(m, 2)).toMatch(/same/);
  });
  it("menthol: all three found is all right; one missed is reported", () => {
    const m = mol("menthol");
    const all = new Set(m.stereocenters.map((s) => s.atom));
    expect(gradeMarks(m, all).allRight).toBe(true);
    const less = new Set([...all].slice(1));
    expect(gradeMarks(m, less).missed).toEqual([[...all][0]]);
  });
  it("a carbonyl carbon holds three groups", () => {
    const m = mol("methylcyclohexanone");
    const carbonyl = m.candidates.find((c) => c.verdict === "notFourGroups" && m.atoms[c.atom]!.el === "C")!;
    expect(reasonFor(m, carbonyl.atom)).toMatch(/three groups/);
  });
});

describe("counting priorities", () => {
  const m = mol("butan-2-ol-a");
  const truth = priorities(m, 1);
  it("RDKit's order is all right, and three taps are enough", () => {
    expect(gradePriorities(m, 1, truth).allRight).toBe(true);
    expect(gradePriorities(m, 1, truth.slice(0, 3)).allRight).toBe(true);
  });
  it("ethyl and methyl swapped: the hint says to step out to the second atom", () => {
    const swapped = [truth[0]!, truth[2]!, truth[1]!, truth[3]!];
    const r = gradePriorities(m, 1, swapped);
    expect(r.allRight).toBe(false);
    expect(r.correct.get(truth[0]!)).toBe(true);
    expect(r.correct.get(truth[1]!)).toBe(false);
    expect(r.hint).toMatch(/second atom out/);
    // The walk lights only the two branches being compared, heavy atoms only: ethyl's CH2 and CH3, methyl's C.
    const lit = walkTo(m, 1, 2, [truth[1]!, truth[2]!]);
    expect([...lit.atoms].sort()).toEqual([0, 3, 4]);
    for (const a of lit.atoms) expect(m.atoms[a]!.el).toBe("C");
  });
  it("O and H swapped: the hint is about the atoms touching the centre", () => {
    const swapped = [truth[3]!, truth[1]!, truth[2]!, truth[0]!];
    expect(gradePriorities(m, 1, swapped).hint).toMatch(/touching/);
  });
});

describe("chip labels", () => {
  it("tells the two hands apart and never shows R or S", () => {
    const labels = chipLabels(stereoMolecules());
    expect(labels.get("butan-2-ol-a")).toBe("2-butanol A");
    expect(labels.get("butan-2-ol-b")).toBe("2-butanol B");
    expect(labels.get("butan-2-ol-flat")).toBe("2-butanol (hand not set)");
    for (const l of labels.values()) expect(l).not.toMatch(/\([RS]\)/);
  });
});
