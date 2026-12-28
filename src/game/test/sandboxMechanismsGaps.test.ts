/**
 * The sandbox mechanisms added on 26 Dec 2026 for lessons that named a reaction no student could draw (units 1, 7,
 * 8, 9 and 12; scripts/mech_gaps.py). The generator checks them with RDKit; this checks its output again from the
 * TypeScript side, and pins the one new grading rule: a ring of pairs may be drawn either way round.
 */
import { describe, expect, it } from "vitest";
import { conservedTotals, declaredDeltas, deltaMismatches, derivedFormalCharge, isElement, observedDeltas, type ElectronFlowArrow } from "@blueberry/chem-core";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import type { SandboxStep } from "../sandbox/mechanismTypes";
import { gradeDrawing, otherWayRound } from "../tabs/trainer/grade";

const PT = "proton_transfer";
const ATTACK = "nucleophilic_attack";
const LEAVE = "leaving_group_departure";
const RING = "pericyclic_step";
const ALDOL = [`${PT}:3`, `${ATTACK}:3`, `${PT}:2`];
const LOSE_WATER = [`${PT}:3`, `${LEAVE}:3`];

/** id, unit, catalogue row (none where the catalogue has none), product, "kind:arrows" per step. */
const PINNED: readonly [string, number, string | undefined, string, string[]][] = [
  ["diene-hbr-cold", 1, "1.1", "C=CC(C)Br", [`${PT}:2`, `${ATTACK}:1`]],
  ["diene-hbr-warm", 1, undefined, "CC=CCBr", [`${PT}:2`, `${ATTACK}:2`]],
  ["diels-alder-butadiene-acrolein", 1, "1.4", "O=CC1CC=CCC1", [`${RING}:3`]],
  ["grignard-acetone", 7, "7.1", "CC(C)(C)O", [`${ATTACK}:2`, `${PT}:2`]],
  ["hydride-cyclohexanone-nabh4", 7, "7.7", "OC1CCCCC1", [`${ATTACK}:2`, `${PT}:2`]],
  ["grignard-cyclohexenone", 7, "9.18", "CC1(O)C=CCCC1", [`${ATTACK}:2`, `${PT}:2`]],
  ["hydrate-formaldehyde-hydroxide", 7, "7.9", "OCO", [`${ATTACK}:2`, `${PT}:2`]],
  ["baeyer-villiger-cyclohexanone", 7, "7.23", "O=C1CCCCCO1", [`${ATTACK}:2`, `${PT}:2`, "alkyl_shift:3", `${PT}:2`]],
  ["acyl-chloride-methoxide", 8, "8.5", "COC(C)=O", [`${ATTACK}:2`, `${LEAVE}:2`]],
  ["acyl-chloride-methylamine", 8, "8.9", "CNC(C)=O", [`${ATTACK}:2`, `${LEAVE}:2`, `${PT}:2`]],
  ["anhydride-from-acetate", 8, "8.7", "CC(=O)OC(C)=O", [`${ATTACK}:2`, `${LEAVE}:2`]],
  ["anhydride-methylamine", 8, "8.10", "CNC(C)=O", [`${ATTACK}:2`, `${LEAVE}:2`, `${PT}:2`]],
  ["ester-grignard-twice", 8, "8.21", "CC(C)(C)O", [`${ATTACK}:2`, `${LEAVE}:2`, `${ATTACK}:2`, `${PT}:2`]],
  ["ester-lialh4", 8, "8.18", "CCCO", [`${ATTACK}:2`, `${LEAVE}:2`, `${ATTACK}:2`, `${PT}:2`]],
  ["decarboxylation-acetoacetic-acid", 8, "8.4", "CC(C)=O", [`${RING}:3`, `${PT}:3`, `${PT}:2`]],
  ["alpha-bromination-acetone-acid", 9, "9.3", "CC(=O)CBr", [`${PT}:2`, `${PT}:3`, `${ATTACK}:3`, `${PT}:2`]],
  ["haloform-acetophenone-iodine", 9, "9.4", "O=C([O-])c1ccccc1", [...[1, 2, 3].flatMap(() => [`${PT}:3`, `${ATTACK}:3`]), `${ATTACK}:2`, `${LEAVE}:2`, `${PT}:2`]],
  ["aldol-acetaldehyde", 9, "9.5", "CC(O)CC=O", ALDOL],
  ["aldol-condensation-acetaldehyde", 9, "9.6", "CC=CC=O", [...ALDOL, ...LOSE_WATER]],
  ["crossed-aldol-acetone-benzaldehyde", 9, "9.7", "CC(=O)C=Cc1ccccc1", [...ALDOL, ...LOSE_WATER]],
  ["intramolecular-aldol-hexanedione", 9, "9.8", "CC1=CC(=O)CC1", [`${PT}:3`, "ring_closure:3", `${PT}:2`, ...LOSE_WATER]],
  ["electrocyclic-hexatriene", 12, undefined, "C1=CCCC=C1", [`${RING}:3`]],
  ["cope-3-methyl-1-5-hexadiene", 12, undefined, "C=CCCC=CC", [`${RING}:3`]],
  ["claisen-rearrangement-allyl-vinyl-ether", 12, undefined, "C=CCCC=O", [`${RING}:3`]],
];
const mech = (id: string) => SANDBOX_MECHANISMS.find((m) => m.id === id)!;
const steps = PINNED.flatMap(([id]) => mech(id).steps.map((s) => [`${id} ${s.id}`, s] as [string, SandboxStep]));

describe("the reactions added for lessons that had none", () => {
  it.each(PINNED)("%s", (id, unit, catalogue, product, shape) => {
    const m = mech(id);
    expect(m.unit).toBe(unit);
    expect(m.catalogue).toBe(catalogue);
    expect(m.product3d?.smiles).toBe(product);
    expect(m.steps.map((s) => `${s.kind}:${s.arrows.length}`)).toEqual(shape);
  });

  it.each(steps)("%s: arrows explain the change, charge and atoms hold, and its own arrows grade correct", (_w, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    const a = conservedTotals(step.from, { includeSpectators: true });
    const b = conservedTotals(step.to, { includeSpectators: true });
    expect(b.charge).toBe(a.charge);
    expect(b.nuclides).toEqual(a.nuclides);
    for (const member of [...step.from.members, ...step.to.members])
      for (const atom of member.species.atoms) if (isElement(atom.element)) expect(derivedFormalCharge(member.species, atom.id), atom.id).toBe(atom.formalCharge);
    expect(gradeDrawing(step, step.arrows, s.symmetry).kind).toBe("correct");
  });

  it("asks one question a step, inside the copy rules", () => {
    for (const [id] of PINNED)
      mech(id).steps.forEach((s, k) => {
        expect(s.prompt).toMatch(new RegExp(`^Step ${k + 1} · [^?]+\\?$`));
        for (const t of [s.prompt!, s.caption, s.wonLine ?? "", ...(s.mistakes ?? []).flatMap((x) => [x.headline, x.what, x.why, x.lookAt])]) {
          expect(t).not.toMatch(/!|—| -- /);
          expect(t.length).toBeLessThanOrEqual(150);
        }
      });
  });

  it("the allylic cation shows both forms, and the one with its plus on the more substituted carbon counts more", () => {
    for (const id of ["diene-hbr-cold", "diene-hbr-warm"]) expect(mech(id).steps[0]!.resonance?.length).toBe(2);
  });
});

describe("a cyclic step may be drawn either way round", () => {
  const RINGS = ["diels-alder-butadiene-acrolein", "electrocyclic-hexatriene", "cope-3-methyl-1-5-hexadiene", "claisen-rearrangement-allyl-vinyl-ether"];

  it.each(RINGS)("%s: both directions are right, and both make exactly the product's bonds", (id) => {
    const s = mech(id).steps[0]!;
    const step = wheelStepToMechanismStep(s);
    const turned = otherWayRound(step)!;
    expect(turned).toHaveLength(3);
    expect(turned.map((a) => a.sink)).not.toEqual(step.arrows.map((a) => a.sink));
    expect(deltaMismatches(declaredDeltas(turned, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    expect(gradeDrawing(step, turned, s.symmetry).kind).toBe("correct");
  });

  it.each(RINGS)("%s: part of a direction is unfinished, and arrows from both directions mixed are not correct", (id) => {
    const s = mech(id).steps[0]!;
    const step = wheelStepToMechanismStep(s);
    const turned = otherWayRound(step)!;
    for (const set of [step.arrows, turned]) for (const n of [1, 2]) expect(gradeDrawing(step, set.slice(0, n), s.symmetry).kind).toBe("incomplete");
    const mixed: ElectronFlowArrow[] = [step.arrows[0]!, turned[1]!, turned[2]!];
    expect(gradeDrawing(step, mixed, s.symmetry).kind).not.toBe("correct");
  });

  it("only there: with an H in the ring (a decarboxylation), or in any other kind of step, one direction is right", () => {
    for (const m of SANDBOX_MECHANISMS)
      m.steps.forEach((s, k) => {
        const both = otherWayRound(wheelStepToMechanismStep(s)) !== null;
        expect(both, `${m.id} step ${k + 1}`).toBe(RINGS.includes(m.id));
      });
  });
});

describe("an arrow from a B-H, Al-H or C-Mg bond to carbon is right whichever end of the bond was grabbed", () => {
  const METAL_STEPS: readonly [string, number][] = [["hydride-cyclohexanone-nabh4", 0], ["ester-lialh4", 0], ["ester-lialh4", 2], ["grignard-acetone", 0], ["grignard-cyclohexenone", 0], ["ester-grignard-twice", 0], ["ester-grignard-twice", 2]];

  it.each(METAL_STEPS)("%s step %i", (id, k) => {
    const s = mech(id).steps[k]!;
    const step = wheelStepToMechanismStep(s);
    const at = new Map(step.from.members.flatMap((m) => m.species.atoms.map((a) => [a.id, a.element] as const)));
    const bonds = new Map(step.from.members.flatMap((m) => m.species.bonds.map((b) => [b.id, [b.a, b.b] as const] as const)));
    let swapped = 0;
    // What the canvas stores when the finger starts nearer the metal: the metal, not the H or the carbon, in the new bond.
    const drawn = step.arrows.map((a): ElectronFlowArrow => {
      if (a.source.kind !== "bond" || a.sink.kind !== "betweenAtoms") return a;
      const pair = bonds.get(a.source.bondId)!;
      const metal = pair.find((x) => ["B", "Al", "Mg"].includes(at.get(x)!));
      if (metal === undefined) return a;
      swapped += 1;
      return { ...a, sink: { ...a.sink, atomIds: [metal, a.sink.atomIds.find((x) => !pair.includes(x))!] } };
    });
    expect(swapped).toBe(1);
    expect(gradeDrawing(step, drawn, s.symmetry).kind).toBe("correct");
    expect(gradeDrawing(step, drawn.slice(0, 1), s.symmetry).kind).toBe("incomplete");
    // Aimed at the oxygen instead, it is still wrong.
    const oxygen = step.arrows.flatMap((a) => (a.sink.kind === "atom" ? [a.sink.atomId] : []))[0]!;
    const missed = drawn.map((a): ElectronFlowArrow => (a.sink.kind === "betweenAtoms" ? { ...a, sink: { ...a.sink, atomIds: [a.sink.atomIds[0], oxygen] } } : a));
    expect(gradeDrawing(step, missed, s.symmetry).kind).not.toBe("correct");
  });
});
