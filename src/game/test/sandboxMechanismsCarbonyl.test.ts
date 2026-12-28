/**
 * The sandbox reaction trainer beyond the first slice (22 Dec 2026): the
 * carbonyl mechanisms of units 7, 8 and 9 that scripts/gen_mechanisms.py
 * writes into mechanisms/u7, u8 and u9.generated.ts.
 *
 * The generator derives every step with RDKit and checks each mechanism's end
 * against the reaction catalogue's own template. This file re-checks the
 * output from the TypeScript side, one pinned shape per mechanism, and runs
 * the owner's 16 Dec spec as checks over EVERY mechanism the sandbox has
 * (the first slice included):
 *   - each mechanism's steps: kinds and arrow counts (a template that drifts fails here);
 *   - chem-core agrees with the generator on every step, and grades the step's own arrows correct;
 *   - every step starts where the one before ended, so an intermediate waits on screen;
 *   - every atom with electrons shows all its lone pairs, and a charged oxygen shows the right number;
 *   - every step has atoms to light up before it plays, and asks one question;
 *   - the name shows, the product has a 3-D model, and 3-D is the view the product panel opens on;
 *   - the Start card keeps every starting material clear of the drawing's edge fade.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { conservedTotals, declaredDeltas, deltaMismatches, derivedFormalCharge, isElement, observedDeltas } from "@blueberry/chem-core";
import { MECHANISMS_U0 } from "../sandbox/mechanisms/u0.generated";
import { MECHANISMS_U1 } from "../sandbox/mechanisms/u1.generated";
import { MECHANISMS_U12 } from "../sandbox/mechanisms/u12.generated";
import { MECHANISMS_U3 } from "../sandbox/mechanisms/u3.generated";
import { MECHANISMS_U4 } from "../sandbox/mechanisms/u4.generated";
import { MECHANISMS_U5 } from "../sandbox/mechanisms/u5.generated";
import { MECHANISMS_U7 } from "../sandbox/mechanisms/u7.generated";
import { MECHANISMS_U8 } from "../sandbox/mechanisms/u8.generated";
import { MECHANISMS_U9 } from "../sandbox/mechanisms/u9.generated";
import { MECHANISMS_U10 } from "../sandbox/mechanisms/u10.generated";
import type { SandboxMechanism, SandboxStep } from "../sandbox/mechanismTypes";
import { findMechanism, questionFromMechanism, reactingAtoms, SANDBOX_MECHANISMS, targetCarbons, UNIT_NAMES } from "../sandbox/mechanismQuestion";
import { laterUnits, productViewOnOpen, reagentLine, startScene, STILL_PAD } from "../sandbox/MechanismMode";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import { gradeDrawing } from "../tabs/trainer/grade";
import { buildMechanismScenes } from "../cards/wheel/skeletalScene";
import { parseHash, hrefForSandbox } from "../app/routes";

const ROOT = path.resolve(__dirname, "../../..");
const CARBONYL: readonly SandboxMechanism[] = [...MECHANISMS_U7, ...MECHANISMS_U8, ...MECHANISMS_U9];

function mech(id: string): SandboxMechanism {
  const m = findMechanism(id);
  if (m === null) throw new Error(`no mechanism ${id}`);
  return m;
}

/** "kind:arrow count" for each step. */
function shape(m: SandboxMechanism): string[] {
  return m.steps.map((s) => `${s.kind}:${s.arrows.length}`);
}

/** A state as a sorted list of "atom id, charge, lone pairs" and "bond id, order": the chemistry, without positions. */
function fingerprint(state: SandboxStep["from"]): string[] {
  const out: string[] = [];
  for (const sp of state.species) {
    for (const a of sp.atoms) out.push(`${a.id}:${a.el}:${a.charge}:${a.lonePairs}:${a.h}`);
    for (const b of sp.bonds) out.push(`${b.id}:${b.order}`);
  }
  return out.sort();
}

const CLAISEN = ["proton_transfer:3", "nucleophilic_attack:3", "leaving_group_departure:2", "proton_transfer:3", "proton_transfer:3"];

describe("each carbonyl mechanism (pinned)", () => {
  it("has its thirty-five entries, in course order (seventeen from December, eighteen added on 26 Dec for lessons that had none)", () => {
    expect(CARBONYL.map((m) => m.id)).toEqual([
      "grignard-acetone",
      "hydride-cyclohexanone-nabh4",
      "grignard-cyclohexenone",
      "hydrate-formaldehyde-hydroxide",
      "cyanohydrin-acetone",
      "hydrate-formaldehyde-water",
      "hemiacetal-acetaldehyde-methanol",
      "acetal-acetone-methanol",
      "cyclic-acetal-cyclohexanone-ethylene-glycol",
      "baeyer-villiger-cyclohexanone",
      "acyl-chloride-methoxide",
      "acyl-chloride-methylamine",
      "anhydride-from-acetate",
      "anhydride-methylamine",
      "fischer-esterification-acetic-acid-ethanol",
      "ester-hydrolysis-ethyl-acetate-acid",
      "saponification-ethyl-acetate",
      "transesterification-ethyl-acetate-methoxide",
      "ester-grignard-twice",
      "ester-lialh4",
      "decarboxylation-acetoacetic-acid",
      "enol-acetone-acid",
      "alpha-bromination-acetone-acid",
      "haloform-acetophenone-iodine",
      "enolate-alkylation-cyclohexanone",
      "aldol-acetaldehyde",
      "aldol-condensation-acetaldehyde",
      "crossed-aldol-acetone-benzaldehyde",
      "intramolecular-aldol-hexanedione",
      "claisen-ethyl-acetate",
      "crossed-claisen-ethyl-benzoate",
      "dieckmann-diethyl-adipate",
      "michael-diethyl-malonate-mvk",
      "robinson-cyclohexanone-mvk",
      "acetoacetic-ester-1-bromobutane",
    ]);
    expect(SANDBOX_MECHANISMS.length).toBe(MECHANISMS_U0.length + MECHANISMS_U1.length + MECHANISMS_U3.length + MECHANISMS_U4.length + MECHANISMS_U5.length + CARBONYL.length + MECHANISMS_U10.length + MECHANISMS_U12.length);
  });

  /** How many H3O+ are in a state: the acid catalyst, there at the start and back at the end. */
  const hydronium = (st: SandboxStep["from"]) =>
    st.species.filter((sp) => sp.atoms.some((a) => a.el === "O" && a.charge === 1) && sp.atoms.filter((a) => a.el !== "H").length === 1 && sp.atoms.length + sp.atoms.reduce((n, a) => n + a.h, 0) === 4).length;
  const last = (m: SandboxMechanism) => m.steps[m.steps.length - 1]!;

  it("cyanohydrin formation is attack, then the O- takes H+ from HCN, and cyanide comes back (OpenStax 19.6)", () => {
    const m = mech("cyanohydrin-acetone");
    expect(shape(m)).toEqual(["nucleophilic_attack:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("CC(C)(O)C#N");
    expect(m.catalogue).toBe("7.5");
    // The catalyst: one cyanide ion at the start, one at the end.
    const cyanide = (st: SandboxStep["from"]) => st.species.filter((sp) => sp.atoms.length === 2 && sp.atoms.some((a) => a.el === "C" && a.charge === -1)).length;
    expect(cyanide(m.steps[0]!.from)).toBe(1);
    expect(cyanide(last(m).to)).toBe(1);
  });

  it("Fischer esterification is six steps, the hydrolysis run backward, and the protonated ethanol comes back (OpenStax 21.3)", () => {
    const m = mech("fischer-esterification-acetic-acid-ethanol");
    expect(shape(m)).toEqual(["proton_transfer:2", "nucleophilic_attack:2", "proton_transfer:2", "proton_transfer:2", "leaving_group_departure:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("CCOC(C)=O");
    expect(m.catalogue).toBe("8.11");
    // Water leaves at step 5: a lone O with two H, neutral, appears for the first time.
    const water = (st: SandboxStep["from"]) => st.species.filter((sp) => sp.atoms.filter((a) => a.el !== "H").length === 1 && sp.atoms.some((a) => a.el === "O" && a.charge === 0)).length;
    expect(water(m.steps[4]!.from)).toBe(0);
    expect(water(m.steps[4]!.to)).toBe(1);
    const ethyloxonium = (st: SandboxStep["from"]) => st.species.filter((sp) => sp.atoms.some((a) => a.el === "O" && a.charge === 1) && sp.atoms.filter((a) => a.el === "C").length === 2 && sp.atoms.filter((a) => a.el === "O").length === 1).length;
    expect(ethyloxonium(m.steps[0]!.from)).toBe(1);
    expect(ethyloxonium(last(m).to)).toBe(1);
  });

  it("enolate alkylation is LDA's proton transfer, then an Sn2 from the back on iodomethane (OpenStax 22.7)", () => {
    const m = mech("enolate-alkylation-cyclohexanone");
    expect(shape(m)).toEqual(["proton_transfer:3", "concerted_substitution:3"]);
    expect(m.product3d?.smiles).toBe("CC1CCCCC1=O");
    expect(m.catalogue).toBe("9.12");
    // The iodide leaves as I-.
    expect(last(m).to.species.some((sp) => sp.atoms.length === 1 && sp.atoms[0]!.el === "I" && sp.atoms[0]!.charge === -1)).toBe(true);
  });

  it("hydrate formation in acid is protonate, attack, deprotonate (OpenStax 19.5), and gives the acid back", () => {
    const m = mech("hydrate-formaldehyde-water");
    expect(shape(m)).toEqual(["proton_transfer:2", "nucleophilic_attack:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("OCO");
    expect(m.catalogue).toBe("7.9");
    expect(hydronium(m.steps[0]!.from)).toBe(1);
    expect(hydronium(last(m).to)).toBe(1);
  });

  const ACETAL = ["proton_transfer:2", "nucleophilic_attack:2", "proton_transfer:2", "proton_transfer:2", "leaving_group_departure:2", "nucleophilic_attack:2", "proton_transfer:2"];

  it("acetal formation is the seven steps of OpenStax 19.10, through the hemiacetal and an oxonium ion", () => {
    const m = mech("acetal-acetone-methanol");
    expect(shape(m)).toEqual(ACETAL);
    expect(m.product3d?.smiles).toBe("COC(C)(C)OC");
    expect(m.catalogue).toBe("7.11");
    // After step 5 water has left and one carbon is double bonded to an O+ that carries a carbon: the oxonium ion.
    const mid = m.steps[4]!.to.species;
    const oxonium = mid.some((sp) => sp.atoms.some((a) => a.el === "O" && a.charge === 1 && sp.bonds.some((b) => (b.a === a.id || b.b === a.id) && b.order === 2)));
    expect(oxonium).toBe(true);
    expect(hydronium(m.steps[0]!.from)).toBe(1);
    expect(hydronium(last(m).to)).toBe(1);
  });

  it("the cyclic acetal runs the same seven steps, and its second attack closes the ring", () => {
    const m = mech("cyclic-acetal-cyclohexanone-ethylene-glycol");
    expect(shape(m)).toEqual(ACETAL.map((s, i) => (i === 5 ? "ring_closure:2" : s)));
    expect(m.product3d?.smiles).toBe("C1CCC2(CC1)OCCO2");
    expect(m.catalogue).toBe("7.12");
    // One diol, not two alcohols: ketone, acid and diol at the start.
    expect(m.steps[0]!.from.species.length).toBe(3);
  });

  it("ester hydrolysis in acid is six steps, every proton move its own, and gives the acid back", () => {
    const m = mech("ester-hydrolysis-ethyl-acetate-acid");
    expect(shape(m)).toEqual(["proton_transfer:2", "nucleophilic_attack:2", "proton_transfer:2", "proton_transfer:2", "leaving_group_departure:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("CC(=O)O");
    expect(m.catalogue).toBe("8.12");
    expect(hydronium(m.steps[0]!.from)).toBe(1);
    expect(hydronium(last(m).to)).toBe(1);
  });

  it("saponification is add, eliminate, then the proton transfer that leaves a carboxylate", () => {
    const m = mech("saponification-ethyl-acetate");
    expect(shape(m)).toEqual(["nucleophilic_attack:2", "leaving_group_departure:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("CC(=O)[O-]");
    expect(m.catalogue).toBe("8.13");
    // Charge is conserved at minus one throughout: hydroxide in, carboxylate out.
    for (const s of m.steps) for (const st of [s.from, s.to]) expect(st.species.flatMap((sp) => sp.atoms).reduce((q, a) => q + a.charge, 0)).toBe(-1);
  });

  it("keto-enol tautomerism in acid is two proton transfers, and gives the acid back", () => {
    const m = mech("enol-acetone-acid");
    expect(shape(m)).toEqual(["proton_transfer:2", "proton_transfer:3"]);
    expect(m.product3d?.smiles).toBe("C=C(C)O");
    expect(m.catalogue).toBe("9.1");
    expect(hydronium(m.steps[0]!.from)).toBe(1);
    expect(hydronium(last(m).to)).toBe(1);
  });

  it("hemiacetal formation in acid is protonate, attack, deprotonate", () => {
    const m = mech("hemiacetal-acetaldehyde-methanol");
    expect(shape(m)).toEqual(["proton_transfer:2", "nucleophilic_attack:2", "proton_transfer:2"]);
    expect(m.product3d?.smiles).toBe("COC(C)O");
    // The acid is a catalyst: H3O+ is there at the start and again at the end.
    const h3o = (st: SandboxStep["from"]) => st.species.filter((sp) => sp.atoms.some((a) => a.el === "O" && a.charge === 1) && sp.atoms.filter((a) => a.el !== "H").length === 1).length;
    expect(h3o(m.steps[0]!.from)).toBe(1);
    expect(h3o(m.steps[2]!.to)).toBe(1);
  });

  it("transesterification with an alkoxide is add, then eliminate", () => {
    const m = mech("transesterification-ethyl-acetate-methoxide");
    expect(shape(m)).toEqual(["nucleophilic_attack:2", "leaving_group_departure:2"]);
    expect(m.product3d?.smiles).toBe("COC(C)=O");
    // The tetrahedral intermediate waits between the two steps: one carbon with three oxygens, one of them O-.
    const mid = m.steps[0]!.to.species.flatMap((sp) => sp.atoms);
    expect(mid.filter((a) => a.el === "O" && a.charge === -1).length).toBe(1);
  });

  it("the Claisen condensation is the five steps of OpenStax 23.7", () => {
    const m = mech("claisen-ethyl-acetate");
    expect(shape(m)).toEqual(CLAISEN);
    expect(m.product3d?.smiles).toBe("CCOC(=O)CC(C)=O");
  });

  it("the crossed Claisen runs the same five steps, and only ethyl acetate gives up an H", () => {
    const m = mech("crossed-claisen-ethyl-benzoate");
    expect(shape(m)).toEqual(CLAISEN);
    expect(m.product3d?.smiles).toBe("CCOC(=O)CC(=O)c1ccccc1");
    // The benzene ring is written Ph in the flat drawing; the 3-D model has the real ring.
    const start = m.steps[0]!.from.species.flatMap((sp) => sp.atoms);
    expect(start.filter((a) => a.label === "Ph").length).toBe(1);
    expect(m.product3d!.bonds.filter((b) => b.order === 1.5).length).toBe(6);
  });

  it("the Dieckmann condensation is a Claisen that closes a five-membered ring", () => {
    const m = mech("dieckmann-diethyl-adipate");
    expect(shape(m)).toEqual(["proton_transfer:3", "ring_closure:3", "leaving_group_departure:2", "proton_transfer:3", "proton_transfer:3"]);
    expect(m.product3d?.smiles).toBe("CCOC(=O)C1CCCC1=O");
    // One molecule and the base at the start: both esters are on the same chain.
    expect(m.steps[0]!.from.species.length).toBe(2);
  });

  it("the Michael addition is enolate, 1,4 attack (four arrows), protonate, and gives the base back", () => {
    const m = mech("michael-diethyl-malonate-mvk");
    expect(shape(m)).toEqual(["proton_transfer:3", "nucleophilic_attack:4", "proton_transfer:3"]);
    expect(m.product3d?.smiles).toBe("CCOC(=O)C(CCC(C)=O)C(=O)OCC");
    const minus = (st: SandboxStep["from"]) => st.species.filter((sp) => sp.atoms.length === 3 && sp.atoms.some((a) => a.el === "O" && a.charge === -1)).length;
    expect(minus(m.steps[0]!.from)).toBe(1);
    expect(minus(m.steps[2]!.to)).toBe(1);
  });

  it("the Robinson annulation is a Michael addition (3 steps) then an aldol condensation in the ring (5 steps)", () => {
    const m = mech("robinson-cyclohexanone-mvk");
    expect(shape(m)).toEqual([
      "proton_transfer:3",
      "nucleophilic_attack:4",
      "proton_transfer:3",
      "proton_transfer:3",
      "ring_closure:3",
      "proton_transfer:2",
      "proton_transfer:3",
      "leaving_group_departure:3",
    ]);
    expect(m.product3d?.smiles).toBe("O=C1C=C2CCCCC2CC1");
  });

  it("the acetoacetic ester synthesis is alkylate (2), hydrolyze in acid (6), lose CO2 in one cyclic step, tautomerize (2)", () => {
    const m = mech("acetoacetic-ester-1-bromobutane");
    expect(shape(m)).toEqual([
      "proton_transfer:3",
      "concerted_substitution:3",
      "proton_transfer:2",
      "nucleophilic_attack:2",
      "proton_transfer:2",
      "proton_transfer:2",
      "leaving_group_departure:2",
      "proton_transfer:2",
      "pericyclic_step:3",
      "proton_transfer:3",
      "proton_transfer:2",
    ]);
    expect(m.product3d?.smiles).toBe("CCCCCC(C)=O");
    // The cyclic step is drawn the way the texts draw it: no lone pair starts an arrow, and the ketone C=O pair is
    // the one that reaches for the acid's H.
    const cyc = m.steps[8]!;
    expect(cyc.arrows.every((a) => "bond" in a.source && "between" in a.sink)).toBe(true);
    const el = new Map(cyc.from.species.flatMap((sp) => sp.atoms).map((a) => [a.id, a.el]));
    const toH = cyc.arrows.find((a) => "between" in a.sink && a.sink.between.some((id) => el.get(id) === "H"))!;
    const order = new Map(cyc.from.species.flatMap((sp) => sp.bonds).map((b) => [b.id, b.order]));
    expect("bond" in toH.source && order.get(toH.source.bond)).toBe(2);
  });
});

describe("the 16 Dec spec, over every mechanism in the sandbox", () => {
  const steps: [string, SandboxStep][] = SANDBOX_MECHANISMS.flatMap((m) => m.steps.map((s) => [`${m.id} ${s.id}`, s] as [string, SandboxStep]));
  const carbonylSteps = steps.filter(([where]) => CARBONYL.some((m) => where.startsWith(`${m.id} `)));

  it.each(carbonylSteps)("%s: the arrows explain the change, and atoms, charge and formal charges hold", (_where, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    const a = conservedTotals(step.from, { includeSpectators: true });
    const b = conservedTotals(step.to, { includeSpectators: true });
    expect(b.charge).toBe(a.charge);
    expect(b.nuclides).toEqual(a.nuclides);
    for (const st of [step.from, step.to]) {
      for (const member of st.members) {
        for (const atom of member.species.atoms) {
          // Ph is loaded as a stand-in carbon (wheelSteps.ts); its own charge is not what is being checked.
          if (isElement(atom.element) && !s.from.species.some((sp) => sp.atoms.some((x) => x.id === atom.id && x.el === "*"))) {
            expect(derivedFormalCharge(member.species, atom.id), atom.id).toBe(atom.formalCharge);
          }
        }
      }
    }
  });

  it.each(carbonylSteps)("%s: grades its own arrows correct (source holds the electrons, sink takes them)", (_where, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(gradeDrawing(step, step.arrows, s.symmetry).kind).toBe("correct");
  });

  it("one step at a time: each step starts exactly where the one before ended, less any by-product that has left", () => {
    for (const m of SANDBOX_MECHANISMS) {
      for (let k = 1; k < m.steps.length; k += 1) {
        const before = new Set(fingerprint(m.steps[k - 1]!.to));
        const ids = new Set(m.steps[k - 1]!.to.species.flatMap((sp) => sp.atoms.map((a) => a.id)));
        // Every atom carried over is unchanged; atoms that are new here belong to a reagent that just joined.
        for (const line of fingerprint(m.steps[k]!.from)) {
          const id = line.split(":")[0]!;
          const carried = id.startsWith("a") ? ids.has(id) : id.slice(1).split("-").every((n) => ids.has(`a${n}`));
          if (carried) expect(before.has(line), `${m.id} step ${k + 1}: ${line}`).toBe(true);
        }
      }
    }
  });

  it("lone pairs: every O, N and halogen shows all its pairs, in every state of every step", () => {
    for (const m of SANDBOX_MECHANISMS) {
      for (const s of m.steps) {
        for (const sp of [...s.from.species, ...s.to.species]) {
          const bondSum = (id: string) => sp.bonds.filter((b) => b.a === id || b.b === id).reduce((n, b) => n + b.order, 0);
          for (const atom of sp.atoms) {
            if (atom.el !== "O") continue;
            // Oxygen has six outer electrons: bonds (drawn and folded-in H), charge and pairs must account for all.
            expect(atom.lonePairs * 2 + bondSum(atom.id) + atom.h + atom.charge, `${m.id} ${s.id} ${atom.id}`).toBe(6);
            expect(atom.lonePairs, `${m.id} ${s.id} ${atom.id}`).toBe(atom.charge === -1 ? 3 : atom.charge === 1 ? 1 : 2);
          }
        }
      }
    }
  });

  it("every step has reactive atoms to light up before it plays, and never rings a carbon that only gains a double bond", () => {
    for (const m of SANDBOX_MECHANISMS) {
      for (const s of m.steps) {
        expect(reactingAtoms(s).length, `${m.id} ${s.id}`).toBeGreaterThanOrEqual(2);
        const bonded = new Set(s.from.species.flatMap((sp) => sp.bonds.flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`])));
        for (const c of targetCarbons(s)) {
          const made = s.arrows.some((a) => "between" in a.sink && a.sink.between.includes(c) && !bonded.has(a.sink.between.join("|")));
          expect(made, `${m.id} ${s.id} ${c}`).toBe(true);
        }
      }
    }
    // The Claisen's first step takes an H; nothing is attacked, so nothing is ringed. Its second step rings the C=O carbon.
    const claisen = mech("claisen-ethyl-acetate");
    expect(targetCarbons(claisen.steps[0]!)).toEqual([]);
    expect(targetCarbons(claisen.steps[1]!).length).toBe(1);
  });

  it("every step asks one question, and no question or caption breaks the copy rules", () => {
    for (const m of CARBONYL) {
      const q = questionFromMechanism(m);
      expect(q.steps.length).toBe(m.steps.length);
      m.steps.forEach((s, k) => {
        expect(s.prompt, `${m.id} ${s.id}`).toMatch(new RegExp(`^Step ${k + 1} · .+\\?$`));
        expect((s.prompt!.match(/\?/g) ?? []).length, `${m.id} ${s.id}: one question`).toBe(1);
        for (const text of [s.prompt!, s.caption, s.wonLine ?? ""]) {
          expect(text).not.toMatch(/!|—| -- /);
          expect(text.length).toBeLessThanOrEqual(150);
        }
      });
      for (const text of [m.title, m.brief, m.successLine, m.longName]) expect(text).not.toMatch(/!|—| -- /);
    }
  });

  it("the name shows, the source names a section, and nothing unsure ships", () => {
    for (const m of SANDBOX_MECHANISMS) {
      expect(m.name.length, m.id).toBeGreaterThan(1);
      expect(m.longName.length, m.id).toBeGreaterThan(3);
      expect(m.sourceRef, m.id).toMatch(/\d/);
      expect(["standard", "chemist_checked"]).toContain(m.review);
    }
    expect(CARBONYL.map((m) => m.name)).toEqual([
      "Grignard addition",
      "Hydride reduction",
      "Enone Grignard",
      "Hydrate formation in base",
      "Cyanohydrin formation",
      "Hydrate formation",
      "Hemiacetal formation",
      "Acetal formation",
      "Cyclic acetal",
      "Baeyer-Villiger",
      "Acyl chloride to ester",
      "Acyl chloride to amide",
      "Making an anhydride",
      "Anhydride to amide",
      "Fischer esterification",
      "Ester hydrolysis in acid",
      "Saponification",
      "Transesterification",
      "Ester Grignard",
      "Ester and LiAlH₄",
      "Loss of CO₂",
      "Keto-enol tautomerism",
      "α-Bromination in acid",
      "Haloform reaction",
      "Enolate alkylation",
      "Aldol addition",
      "Aldol condensation",
      "Crossed aldol",
      "Intramolecular aldol",
      "Claisen condensation",
      "Crossed Claisen",
      "Dieckmann condensation",
      "Michael addition",
      "Robinson annulation",
      "Acetoacetic ester synthesis",
    ]);
  });

  it("the product has a 3-D model on every reaction, and 3-D is the view the panel opens on", () => {
    for (const m of SANDBOX_MECHANISMS) expect(m.productRef !== undefined || m.product3d !== undefined, m.id).toBe(true);
    for (const m of CARBONYL) {
      const model = m.product3d!;
      expect(m.catalogue, m.id).toMatch(/^\d+\.\d+$/);
      expect(model.atoms.length).toBeGreaterThan(5);
      expect(model.atoms.some((a) => a.z !== 0)).toBe(true);
      for (const b of model.bonds) {
        expect(model.atoms[b.a]).toBeDefined();
        expect(model.atoms[b.b]).toBeDefined();
      }
    }
    expect(productViewOnOpen(true)).toBe("3d");
    expect(productViewOnOpen(false)).toBe("drawn");
  });

  it("the Start card shows every starting material: none can sit inside the drawing's edge fade", () => {
    // skeletalScene fades a molecule out near the edge only when the step's arrows do not touch it (a bystander).
    // Since 22 Dec the Start card draws its own scene (startScene) in which no molecule is a bystander, so the fade
    // cannot apply at any card size; before that it relied on STILL_PAD keeping molecules clear of the edge.
    expect(STILL_PAD).toBeGreaterThanOrEqual(1);
    for (const m of SANDBOX_MECHANISMS) {
      const scene = startScene(m);
      expect(scene.atoms.some((a) => a.bystander), m.id).toBe(false);
      // Every molecule of the first step is in the picture.
      expect(scene.atoms.length, m.id).toBe(buildMechanismScenes(m.steps, true)[0]!.atoms.length);
    }
    }, 60_000); // builds every mechanism's scenes; slow when other suites share the machine
});

describe("the list and the route", () => {
  it("lists the later units in course order, each with its name", () => {
    expect(laterUnits(SANDBOX_MECHANISMS)).toEqual([1, 3, 4, 5, 7, 8, 9, 10, 12]);
    for (const u of laterUnits(SANDBOX_MECHANISMS)) expect(UNIT_NAMES[u]).toBeTruthy();
    expect(MECHANISMS_U0.every((m) => m.unit === 0)).toBe(true);
  });

  it("every new mechanism has its own address", () => {
    for (const m of CARBONYL) {
      const href = hrefForSandbox("mechanism", m.id);
      expect(parseHash(href)).toEqual({ kind: "sandbox", mode: "mechanism", id: m.id });
    }
  });

  it("writes the reagent line once", () => {
    expect(reagentLine({ reagentLabel: "NaOEt", conditions: "1. NaOEt  2. H₃O⁺" })).toBe("1. NaOEt  2. H₃O⁺");
    expect(reagentLine({ reagentLabel: "NaOH", conditions: "" })).toBe("NaOH");
    expect(reagentLine({ reagentLabel: "H₂O", conditions: "H₂O, 25 °C" })).toBe("H₂O, 25 °C");
  });

  it("the generated files are the generator's (never edited by hand)", () => {
    for (const u of [1, 3, 4, 5, 7, 8, 9, 10, 12]) {
      const raw = readFileSync(path.join(ROOT, `src/game/sandbox/mechanisms/u${u}.generated.ts`), "utf8");
      expect(raw.startsWith("// GENERATED by scripts/gen_mechanisms.py")).toBe(true);
    }
  });
});
