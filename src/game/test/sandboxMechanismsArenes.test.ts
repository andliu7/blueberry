/**
 * The sandbox mechanisms of units 3, 4 and 5 (26 Dec 2026): electrophilic aromatic substitution, SNAr and benzyne,
 * and alcohols, ethers and epoxides. scripts/gen_mechanisms.py builds and checks them with RDKit; this file checks
 * its output again from the TypeScript side. The checks that hold for every mechanism (lone pairs on oxygen, one step
 * starts where the last ended, the Start card) live in sandboxMechanismsCarbonyl.test.ts and cover these too.
 */

import { describe, expect, it } from "vitest";
import { conservedTotals, declaredDeltas, deltaMismatches, derivedFormalCharge, isElement, observedDeltas } from "@blueberry/chem-core";
import { MECHANISMS_U3 } from "../sandbox/mechanisms/u3.generated";
import { MECHANISMS_U4 } from "../sandbox/mechanisms/u4.generated";
import { MECHANISMS_U5 } from "../sandbox/mechanisms/u5.generated";
import type { SandboxMechanism, SandboxStep } from "../sandbox/mechanismTypes";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import { buildMechanismScenes, skeletalFrame } from "../cards/wheel/skeletalScene";
import { gradeDrawing } from "../tabs/trainer/grade";

const NEW: readonly SandboxMechanism[] = [...MECHANISMS_U3, ...MECHANISMS_U4, ...MECHANISMS_U5];
const mech = (id: string) => NEW.find((m) => m.id === id)!;
const steps = NEW.flatMap((m) => m.steps.map((s) => [`${m.id} ${s.id}`, s] as [string, SandboxStep]));
const PT = "proton_transfer";
const ATTACK = "nucleophilic_attack";
const LEAVE = "leaving_group_departure";
const SN2 = "concerted_substitution";

/** id, catalogue row, product, "kind:arrows" per step. */
const PINNED: readonly [string, string, string, string[]][] = [
  ["eas-bromination-benzene", "3.1", "Brc1ccccc1", [`${ATTACK}:1`, `${ATTACK}:2`, `${PT}:2`]],
  ["eas-nitration-benzene", "3.3", "O=[N+]([O-])c1ccccc1", [`${PT}:2`, `${LEAVE}:2`, `${ATTACK}:2`, `${PT}:2`]],
  ["eas-alkylation-benzene-2-chloropropane", "3.5", "CC(C)c1ccccc1", [`${ATTACK}:1`, `${LEAVE}:1`, `${ATTACK}:1`, `${PT}:2`]],
  ["eas-acylation-benzene-acetyl-chloride", "3.6", "CC(=O)c1ccccc1", [`${ATTACK}:1`, `${LEAVE}:2`, `${ATTACK}:2`, `${PT}:2`]],
  ["eas-chlorination-acetophenone", "3.2", "CC(=O)c1cccc(Cl)c1", [`${ATTACK}:1`, `${ATTACK}:2`, `${PT}:2`]],
  ["eas-bromination-anisole", "3.1", "COc1ccc(Br)cc1", [`${ATTACK}:1`, `${ATTACK}:2`, `${PT}:2`]],
  ["snar-4-fluoronitrobenzene-methoxide", "4.1", "COc1ccc([N+](=O)[O-])cc1", [`${ATTACK}:4`, `${LEAVE}:4`]],
  ["benzyne-chlorobenzene-amide", "4.2", "Nc1ccccc1", ["concerted_elimination:3", `${ATTACK}:2`, `${PT}:2`]],
  ["alcohol-hbr-1-butanol", "5.2", "CCCCBr", [`${PT}:2`, `${SN2}:2`]],
  ["alcohol-pbr3-1-butanol", "5.3", "CCCCBr", [`${ATTACK}:2`, `${SN2}:2`]],
  ["dehydration-2-3-dimethyl-2-butanol", "5.7", "CC(C)=C(C)C", [`${PT}:2`, `${LEAVE}:1`, `${PT}:2`]],
  ["williamson-ethanol-iodomethane", "5.12", "CCOC", [`${PT}:2`, `${SN2}:2`]],
  ["ether-cleavage-methoxycyclohexane-hi", "5.15", "CI", [`${PT}:2`, `${SN2}:2`]],
  ["epoxide-opening-methoxide", "5.19", "COCC(C)(C)O", [`${SN2}:2`, `${PT}:2`]],
  ["epoxide-opening-water-acid", "5.20", "O[C@H]1CCCC[C@@H]1O", [`${PT}:2`, `${SN2}:2`, `${PT}:2`]],
];

describe("units 3, 4 and 5 (pinned)", () => {
  it.each(PINNED)("%s", (id, catalogue, product, shape) => {
    const m = mech(id);
    expect(m.catalogue).toBe(catalogue);
    expect(m.product3d?.smiles).toBe(product);
    expect(m.steps.map((s) => `${s.kind}:${s.arrows.length}`)).toEqual(shape);
  });

  it("pins every entry, in course order", () => expect(NEW.map((m) => m.id)).toEqual(PINNED.map((p) => p[0])));

  it("shows the resonance forms: three for each arenium ion, two for the acylium ion, four for the Meisenheimer complex", () => {
    const forms = (id: string) => mech(id).steps.map((s) => s.resonance?.length ?? 0);
    expect(forms("eas-bromination-benzene")).toEqual([0, 3, 0]);
    expect(forms("eas-nitration-benzene")).toEqual([0, 0, 3, 0]);
    expect(forms("eas-alkylation-benzene-2-chloropropane")).toEqual([0, 0, 3, 0]);
    expect(forms("eas-acylation-benzene-acetyl-chloride")).toEqual([0, 2, 3, 0]);
    expect(forms("snar-4-fluoronitrobenzene-methoxide")).toEqual([4, 0]);
  });

  it("the acid epoxide opening ends trans: one C-O bond is a wedge and the other a hash", () => {
    const m = mech("epoxide-opening-water-acid");
    const marks = (st: SandboxStep["from"]) => st.species.flatMap((sp) => sp.bonds.flatMap((b) => (b.stereo === undefined ? [] : [b.stereo]))).sort();
    const start = marks(m.steps[0]!.from);
    expect(start.length).toBe(2);
    expect(new Set(start).size).toBe(1);
    expect(marks(m.steps[2]!.to)).toEqual(["hash", "wedge"]);
  });

  it("a wedge or hash on a bond that breaks or forms is drawn, not dropped to a plain line", () => {
    const scene = buildMechanismScenes(mech("epoxide-opening-water-acid").steps, true)[1]!;
    const view = { box: scene.box, widthPx: 360, heightPx: 400 };
    const marked = (t: number, phase: string) => skeletalFrame(scene, t, view).bonds.filter((b) => b.phase === phase && (b.wedges ?? []).some((w) => w.opacity > 0.9)).length;
    expect(marked(0, "breaking")).toBe(1);
    expect(marked(1, "forming")).toBe(1);
  });
});

describe("every step of units 3, 4 and 5", () => {
  it.each(steps)("%s: arrows explain the change, charge and atoms hold, and its own arrows grade correct", (_w, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    // chem-core has no iron in its element table, so the FeBr3 steps are tallied here instead: charge, and atoms by id.
    const known = s.from.species.every((sp) => sp.atoms.every((x) => isElement(x.el)));
    if (known) {
      const a = conservedTotals(step.from, { includeSpectators: true });
      const b = conservedTotals(step.to, { includeSpectators: true });
      expect(b.charge).toBe(a.charge);
      expect(b.nuclides).toEqual(a.nuclides);
    } else {
      const tally = (st: SandboxStep["from"]) => {
        const atoms = st.species.flatMap((sp) => sp.atoms);
        return { charge: atoms.reduce((n, x) => n + x.charge, 0), atoms: atoms.map((x) => `${x.id}${x.el}${x.h}`).sort() };
      };
      expect(tally(s.to)).toEqual(tally(s.from));
    }
    for (const member of [...step.from.members, ...step.to.members]) {
      for (const atom of member.species.atoms) {
        if (isElement(atom.element)) expect(derivedFormalCharge(member.species, atom.id), atom.id).toBe(atom.formalCharge);
      }
    }
    expect(gradeDrawing(step, step.arrows, s.symmetry).kind).toBe("correct");
  });

  it.each(steps)("%s: every atom has a place, and halogens show all their pairs", (_w, s) => {
    for (const sp of [...s.from.species, ...s.to.species]) {
      for (const atom of sp.atoms) {
        expect(Number.isFinite(atom.x) && Number.isFinite(atom.y), atom.id).toBe(true);
        if (!["F", "Cl", "Br", "I"].includes(atom.el)) continue;
        const bonds = sp.bonds.filter((b) => b.a === atom.id || b.b === atom.id).reduce((n, b) => n + b.order, 0);
        expect(atom.lonePairs * 2 + bonds + atom.h + atom.charge, atom.id).toBe(7);
      }
    }
  });

  it("asks one question a step, inside the copy rules", () => {
    for (const m of NEW) {
      m.steps.forEach((s, k) => {
        expect(s.prompt).toMatch(new RegExp(`^Step ${k + 1} · [^?]+\\?$`));
        for (const t of [s.prompt!, s.caption, s.wonLine ?? "", ...(s.mistakes ?? []).flatMap((x) => [x.headline, x.what, x.why, x.lookAt])]) {
          expect(t).not.toMatch(/!|—| -- /);
          expect(t.length).toBeLessThanOrEqual(150);
        }
      });
    }
  });
});
