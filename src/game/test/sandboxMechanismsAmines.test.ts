/**
 * The sandbox mechanisms of unit 10, amines (26 Dec 2026). scripts/mech_amines.py holds them and gen_mechanisms.py builds
 * and checks them with RDKit; this file checks the output again from the TypeScript side. The checks that hold for every
 * mechanism (one step starts where the last ended, badges off the charges, the Start card) live in the older suites and
 * cover these too.
 */

import { describe, expect, it } from "vitest";
import { conservedTotals, declaredDeltas, deltaMismatches, derivedFormalCharge, observedDeltas } from "@blueberry/chem-core";
import { MECHANISMS_U10 } from "../sandbox/mechanisms/u10.generated";
import type { SandboxStep } from "../sandbox/mechanismTypes";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import { gradeDrawing } from "../tabs/trainer/grade";

const mech = (id: string) => MECHANISMS_U10.find((m) => m.id === id)!;
const steps = MECHANISMS_U10.flatMap((m) => m.steps.map((s) => [`${m.id} ${s.id}`, s] as [string, SandboxStep]));
const PT = "proton_transfer";
const ATTACK = "nucleophilic_attack";
const LEAVE = "leaving_group_departure";
const SN2 = "concerted_substitution";

/** id, catalogue row (the Cope is listed there for reference only), product, lesson, "kind:arrows" per step. */
const PINNED: readonly [string, string | undefined, string, string, string[]][] = [
  ["over-alkylation-ammonia", "10.2", "CC[NH2+]CC", "u10-direct-alk", [`${SN2}:2`, `${PT}:2`, `${SN2}:2`]],
  ["hofmann-elimination-sec-butyl", "10.8", "C=CCC", "u10-hofmann-e", ["concerted_elimination:3"]],
  ["cope-elimination-propyl", undefined, "C=CC", "u10-cope", [`${ATTACK}:2`, `${PT}:2`, "pericyclic_step:3"]],
  ["reductive-amination-acetone", "10.3", "CNC(C)C", "u10-red-amination", [`${PT}:2`, `${LEAVE}:2`, `${ATTACK}:2`]],
  ["gabriel-benzyl-bromide", "10.4", "O=C1c2ccccc2C(=O)N1Cc1ccccc1", "u10-gabriel", [`${PT}:2`, `${SN2}:2`]],
  ["azide-1-bromobutane", "10.5", "CCCCN=[N+]=[N-]", "u10-azide", [`${SN2}:2`]],
  ["hofmann-rearrangement-benzamide", "10.7", "O=C=Nc1ccccc1", "u10-hofmann-r", [`${PT}:2`, `${ATTACK}:2`, `${PT}:2`, "alkyl_shift:3"]],
  ["curtius-benzoyl-azide", "10.13", "O=C=Nc1ccccc1", "u10-curtius", ["alkyl_shift:3"]],
  ["acylation-aniline-acetic-anhydride", "10.9", "CC(=O)Nc1ccccc1", "u10-acyl-protect", [`${ATTACK}:2`, `${LEAVE}:2`, `${PT}:2`]],
  ["diazonium-aniline", "10.10", "N#[N+]c1ccccc1", "u10-diazonium", [`${PT}:2`, `${LEAVE}:2`, `${ATTACK}:2`, `${PT}:2`, `${PT}:2`, `${PT}:3`, `${PT}:2`, `${LEAVE}:2`]],
  ["azo-coupling-dimethylaniline", "10.12", "CN(C)c1ccc(N=Nc2ccccc2)cc1", "u10-azo", [`${ATTACK}:2`, `${PT}:2`]],
];

describe("unit 10 (pinned)", () => {
  it.each(PINNED)("%s", (id, catalogue, product, lesson, shape) => {
    const m = mech(id);
    expect(m.catalogue).toBe(catalogue);
    expect(m.product3d?.smiles).toBe(product);
    expect(m.pathwayNodes).toEqual([lesson]);
    expect(m.steps.map((s) => `${s.kind}:${s.arrows.length}`)).toEqual(shape);
  });

  it("pins every entry, in course order", () => expect(MECHANISMS_U10.map((m) => m.id)).toEqual(PINNED.map((p) => p[0])));

  it("in both rearrangements the ring moves with its own pair, and nitrogen's pair makes the C=N", () => {
    for (const id of ["hofmann-rearrangement-benzamide", "curtius-benzoyl-azide"]) {
      const s = mech(id).steps.at(-1)!;
      const el = new Map(s.from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a.el] as const)));
      const shift = s.arrows.find((a) => "bond" in a.source && "between" in a.sink)!;
      const ends = (shift.source as { bond: string }).bond.slice(1).split("-").map((n) => `a${n}`);
      const sink = (shift.sink as { between: readonly [string, string] }).between;
      const ring = ends.find((e) => sink.includes(e))!;
      const carbonyl = ends.find((e) => e !== ring)!;
      expect(el.get(sink.find((e) => e !== ring)!)).toBe("N");
      const cAtom = s.from.species.flatMap((sp) => sp.bonds).filter((b) => [b.a, b.b].includes(carbonyl) && b.order === 2);
      expect(cAtom.some((b) => el.get(b.a) === "O" || el.get(b.b) === "O"), id).toBe(true);
      const pair = s.arrows.find((a) => "lonePair" in a.source)!;
      expect((pair.sink as { between: readonly string[] }).between).toContain(carbonyl);
    }
  });

  it("the wrong H of the Hofmann elimination and the ortho carbon of the azo coupling get their own words", () => {
    expect(mech("hofmann-elimination-sec-butyl").steps[0]!.mistakes?.[0]?.headline).toBe("That is the Zaitsev alkene.");
    expect(mech("azo-coupling-dimethylaniline").steps[0]!.mistakes?.[0]?.headline).toBe("That is the ortho carbon.");
  });
});

describe("every step of unit 10", () => {
  it.each(steps)("%s: arrows explain the change, charge and atoms hold, and its own arrows grade correct", (_w, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    const a = conservedTotals(step.from, { includeSpectators: true });
    const b = conservedTotals(step.to, { includeSpectators: true });
    expect(b.charge).toBe(a.charge);
    expect(b.nuclides).toEqual(a.nuclides);
    for (const member of [...step.from.members, ...step.to.members])
      for (const atom of member.species.atoms) expect(derivedFormalCharge(member.species, atom.id), atom.id).toBe(atom.formalCharge);
    expect(gradeDrawing(step, step.arrows, s.symmetry).kind).toBe("correct");
  });

  it.each(steps)("%s: every atom has a place, and nitrogen and bromine show all their pairs", (_w, s) => {
    for (const sp of [...s.from.species, ...s.to.species])
      for (const atom of sp.atoms) {
        expect(Number.isFinite(atom.x) && Number.isFinite(atom.y), atom.id).toBe(true);
        const outer = atom.el === "N" ? 5 : atom.el === "Br" ? 7 : null;
        if (outer === null) continue;
        const bonds = sp.bonds.filter((b) => b.a === atom.id || b.b === atom.id).reduce((n, b) => n + b.order, 0);
        expect(atom.lonePairs * 2 + bonds + atom.h + atom.charge, atom.id).toBe(outer);
      }
  });

  it("asks one question a step, inside the copy rules", () => {
    for (const m of MECHANISMS_U10)
      m.steps.forEach((s, k) => {
        expect(s.prompt).toMatch(new RegExp(`^Step ${k + 1} · [^?]+\\?$`));
        for (const t of [s.prompt!, s.caption, s.wonLine ?? "", ...(s.mistakes ?? []).flatMap((x) => [x.headline, x.what, x.why, x.lookAt])]) {
          expect(t).not.toMatch(/!|—| -- /);
          expect(t.length).toBeLessThanOrEqual(150);
        }
      });
  });
});
