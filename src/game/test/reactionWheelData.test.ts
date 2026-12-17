/**
 * The reaction wheel's generated data (gauntlet 3 Dec 2026, pieces A1 and A2).
 *
 * scripts/gen_reaction_wheel.py derives everything with RDKit and runs its own
 * gate; this test re-checks the output from the TypeScript side:
 *   - the reaction list and its order are pinned (a dropped spoke fails here);
 *   - every spoke has both variants or a "none" line, every mol id resolves,
 *     every drawing matches its SMILES atom for atom;
 *   - every mechanism step loads into chem-core through the real constructors,
 *     and chem-core's own bookkeeping agrees with the generator: the arrows
 *     explain the electron change exactly (deltaMismatches is empty), atoms and
 *     charge are conserved, each declared charge matches the structure;
 *   - every resonance set has one major form (or says the forms tie) and every
 *     "none" form says why;
 *   - every student string passes the text rules.
 */

import { describe, expect, it } from "vitest";
import {
  conservedTotals,
  createState,
  createStep,
  declaredDeltas,
  deltaMismatches,
  derivedFormalCharge,
  isElement,
  observedDeltas,
} from "@blueberry/chem-core";
import { GROUP } from "../cards/wheel/aldehydesKetones.generated";
import { REACTION_TYPES, reactionType } from "../cards/wheel";
import type { GenSpecies, WheelMechanism, WheelStep, WheelVariant } from "../cards/wheel/types";
import { arrowFromGen, speciesFromGen, wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";

const RING_1 = [
  "hydride-reduction",
  "grignard",
  "acetylide",
  "cyanohydrin",
  "hydrate",
  "hemiacetal",
  "acetal",
  "cyclic-acetal",
  "imine",
  "wittig",
  "wolff-kishner",
  "clemmensen",
  "thioacetal-raney",
  "aldehyde-oxidation",
  "baeyer-villiger",
  "cannizzaro",
];
// Enamine sits on the alpha ring (B-wheel round 2): it needs the alpha CH that the C=O ring's centre does not draw.
const RING_2 = ["keto-enol", "alpha-halogenation", "haloform", "aldol", "aldol-condensation", "enolate-alkylation", "enamine"];
const FAMILIES = ["add-hc", "add-o", "add-n", "olefin", "deoxy", "oxidation", "alpha"];

/** Reactions with no reaction on one side, derived by the generator (its template found nothing). */
const NONE = {
  "aldehyde-oxidation": "ketone",
  cannizzaro: "ketone",
  haloform: "aldehyde",
  "enolate-alkylation": "aldehyde",
} as const;
/** No mechanism can be shown: it happens on a metal surface. */
const UNKNOWN = ["clemmensen"];

const mols = new Map(GROUP.mols.map((m) => [m.id, m]));

function variantsOf(id: string) {
  const r = GROUP.reactions.find((x) => x.id === id);
  if (!r) throw new Error(`no reaction ${id}`);
  return r.variants;
}

function allMechanisms(): { where: string; m: WheelMechanism }[] {
  const out: { where: string; m: WheelMechanism }[] = [];
  for (const r of GROUP.reactions) {
    for (const [vid, v] of Object.entries(r.variants)) {
      if ("none" in v) continue;
      const ref = v.mechanism;
      if ("conditions" in ref) for (const m of ref.conditions) out.push({ where: `${r.id}.${vid}.${m.id}`, m });
    }
  }
  return out;
}

function allSteps(): { where: string; s: WheelStep }[] {
  return allMechanisms().flatMap(({ where, m }) => m.steps.map((s) => ({ where: `${where} ${s.id}`, s })));
}

/** Heavy-atom tokens in a SMILES: bracket atoms, two-letter organic atoms, then one-letter ones. */
function smilesAtomCount(smi: string): number {
  return (smi.match(/\[[^\]]+\]|Br|Cl|[BCNOPSFI]|[bcnops]|\*/g) ?? []).length;
}

const TEXT_BAD = [/—/, /\bnot\b[^.]*\bbut\b/i];

function checkText(s: string, where: string, limit = 150) {
  for (const re of TEXT_BAD) expect(re.test(s), `${where}: ${s}`).toBe(false);
  expect(s.length, `${where} is long: ${s}`).toBeLessThanOrEqual(limit);
}

describe("reaction wheel registry", () => {
  it("lists only built groups, each loading its own chunk", async () => {
    expect(REACTION_TYPES.map((t) => t.id)).toEqual(["aldehydes-ketones"]);
    expect(reactionType("aldehydes-ketones")?.view).toBe("wheel");
    expect(reactionType("nope")).toBeUndefined();
    const first = REACTION_TYPES[0];
    if (first?.view !== "wheel") throw new Error("the first reaction type should be a wheel");
    const g = await first.load();
    expect(g.id).toBe("aldehydes-ketones");
  });
});

describe("reaction wheel data: the spokes (A1)", () => {
  it("pins the reaction list, ring by ring, in clockwise order", () => {
    const ring = (id: string) =>
      GROUP.reactions
        .filter((r) => r.ring === id)
        .sort((a, b) => a.order - b.order)
        .map((r) => r.id);
    expect(ring("carbonyl")).toEqual(RING_1);
    expect(ring("alpha")).toEqual(RING_2);
    expect(GROUP.rings.map((r) => r.id)).toEqual(["carbonyl", "alpha"]);
  });

  it("starts every spoke from its ring's drawn centre, or says at the rim what it starts from (B-wheel round 2)", () => {
    for (const r of GROUP.reactions) {
      const ring = GROUP.rings.find((x) => x.id === r.ring)!;
      for (const [vid, v] of Object.entries(r.variants)) {
        if ("none" in v) continue;
        const centre = mols.get(ring.centre[vid]!)!.smiles;
        const start = mols.get(v.reactant)!.smiles;
        if (start === centre) expect(v.rim, `${r.id} ${vid}`).toBeUndefined();
        else expect(v.rim, `${r.id} ${vid} starts from ${start}, the centre is ${centre}`).toBeTruthy();
      }
    }
    // The enamine's C=C carbon is the alpha carbon the alpha ring's centre draws.
    expect(variantsOf("enamine")["ketone"]).toMatchObject({ reactant: GROUP.rings[1]!.centre["ketone"] });
    // Haloform keeps the R-CH2 side as the acid; the CH3 (R′) leaves as CHX3.
    const halo = variantsOf("haloform")["ketone"]!;
    expect("none" in halo ? null : mols.get(halo.product)!.smiles).toBe("[1*]CC(=O)O");
    // A ketone in hot base: no Cannizzaro, and the line points to aldol rather than saying nothing happens.
    const can = variantsOf("cannizzaro")["ketone"]!;
    expect("none" in can ? can.none : "").toMatch(/aldol/);
    expect("none" in can ? can.none : "").not.toMatch(/nothing happens/);
  });

  it("uses exactly the seven families, each with a name and one-line blurb", () => {
    expect(GROUP.families.map((f) => f.id)).toEqual(FAMILIES);
    for (const r of GROUP.reactions) expect(FAMILIES).toContain(r.family);
    for (const f of GROUP.families) checkText(f.blurb, f.id);
  });

  it("has an aldehyde and a ketone entry for every spoke, with the derived no-reactions where expected", () => {
    expect(GROUP.variants.map((v) => v.id)).toEqual(["aldehyde", "ketone"]);
    for (const r of GROUP.reactions) {
      for (const vid of ["aldehyde", "ketone"]) {
        const v = r.variants[vid];
        expect(v, `${r.id} ${vid}`).toBeDefined();
        const expectNone = (NONE as Record<string, string>)[r.id] === vid;
        expect("none" in v, `${r.id} ${vid}`).toBe(expectNone);
        if ("none" in v) checkText(v.none, `${r.id}.${vid}`);
      }
    }
  });

  it("resolves every mol id, and every drawing matches its SMILES", () => {
    const ids: string[] = [];
    for (const ring of GROUP.rings) ids.push(...Object.values(ring.centre));
    for (const r of GROUP.reactions) {
      for (const v of Object.values(r.variants)) {
        if ("none" in v) continue;
        ids.push(v.reactant, v.product, ...v.byproducts);
        if (v.intermediate) ids.push(v.intermediate);
      }
    }
    for (const id of ids) expect(mols.has(id), id).toBe(true);
    for (const m of GROUP.mols) {
      expect(m.atoms.length, m.smiles).toBe(smilesAtomCount(m.smiles));
      for (const b of m.bonds) {
        expect(b.a).toBeLessThan(m.atoms.length);
        expect(b.b).toBeLessThan(m.atoms.length);
      }
      const dummies = m.atoms.map((a, i) => (a.el === "*" ? String(i) : null)).filter((x) => x !== null);
      expect(Object.keys(m.rLabels ?? {}).sort(), m.smiles).toEqual(dummies.sort());
      expect(m.inchi.startsWith("InChI="), m.smiles).toBe(true);
    }
  });

  it("draws the products the bars draw (spot checks against Chad's wheel and the MOC list)", () => {
    const prod = (id: string, vid: string) => {
      const v = variantsOf(id)[vid] as WheelVariant;
      return mols.get(v.product)!.smiles;
    };
    expect(prod("hydride-reduction", "aldehyde")).toBe("[1*]CO");
    expect(prod("grignard", "ketone")).toBe("[1*]C([2*])([3*])O");
    expect(prod("cyanohydrin", "aldehyde")).toBe("[1*]C(O)C#N");
    expect(prod("wittig", "ketone")).toBe("[1*]C([2*])=C([3*])[3*]");
    expect(prod("imine", "aldehyde")).toBe("[1*]C=N[3*]");
    expect(prod("wolff-kishner", "ketone")).toBe("[1*]C[2*]");
    expect(prod("aldehyde-oxidation", "aldehyde")).toBe("[1*]C(=O)O");
    expect(prod("baeyer-villiger", "ketone")).toBe("[1*]C(=O)O[2*]");
    expect(prod("aldol-condensation", "aldehyde")).toBe("[1*]CC=C([1*])C=O");
    const thio = variantsOf("thioacetal-raney").ketone as WheelVariant;
    expect(mols.get(thio.intermediate!)!.smiles).toBe("[1*]C1([2*])SCCCS1");
  });

  it("pins spokes to the curriculum rows they share", () => {
    expect(GROUP.pins.map((p) => p.reaction).sort()).toEqual(
      [
        "acetylide",
        "aldol",
        "aldol-condensation",
        "alpha-halogenation",
        "clemmensen",
        "cyanohydrin",
        "cyclic-acetal",
        "grignard",
        "hydride-reduction",
        "imine",
        "wittig",
        "wolff-kishner",
      ].sort(),
    );
  });

  it("keeps related ids real and student strings plain", () => {
    const ids = new Set(GROUP.reactions.map((r) => r.id));
    for (const r of GROUP.reactions) {
      for (const rel of r.related) expect(ids.has(rel), `${r.id} -> ${rel}`).toBe(true);
      checkText(r.name, r.id, 40);
      for (const s of r.reagents) checkText(s, r.id, 40);
      expect(r.sources.length, r.id).toBeGreaterThan(0);
      for (const v of Object.values(r.variants)) if (!("none" in v) && v.note) checkText(v.note, r.id);
    }
  });
});

describe("reaction wheel data: every reagent choice draws its own product (round 2)", () => {
  const hasChoice = (line: string) => /\bor\b/.test(line);

  it("checks every reagent line that offers a choice, and each choice gives the drawn product", () => {
    let lines = 0;
    for (const r of GROUP.reactions) {
      const alts = new Map((r.alternatives ?? []).map((a) => [a.reagents, a]));
      for (const line of r.reagents) {
        if (!hasChoice(line)) continue;
        lines++;
        const alt = alts.get(line);
        expect(alt, `${r.id}: '${line}' has no RDKit-checked product`).toBeDefined();
        for (const [vid, v] of Object.entries(r.variants)) {
          if ("none" in v) {
            expect(alt!.products[vid], `${r.id} ${vid}`).toBeUndefined();
            continue;
          }
          expect(alt!.products[vid], `${r.id} ${vid}: '${line}'`).toBe(v.product);
        }
      }
      for (const a of r.alternatives ?? []) expect(r.reagents, r.id).toContain(a.reagents);
    }
    expect(lines).toBeGreaterThanOrEqual(7);
  });

  it("gives ethylene glycol its own spoke with the 1,3-dioxolane, and keeps it off the open acetal", () => {
    const acetal = GROUP.reactions.find((r) => r.id === "acetal")!;
    expect(acetal.reagents.join(" ")).not.toMatch(/HOCH₂CH₂OH/);
    const cyc = GROUP.reactions.find((r) => r.id === "cyclic-acetal")!;
    expect(cyc.family).toBe("add-o");
    expect(cyc.related).toContain("acetal");
    expect(acetal.related).toContain("cyclic-acetal");
    expect(cyc.reagents[0]).toMatch(/HOCH₂CH₂OH/);
    const prod = (vid: string) => mols.get((cyc.variants[vid] as WheelVariant).product)!.smiles;
    expect(prod("aldehyde")).toBe("[1*]C1OCCO1");
    expect(prod("ketone")).toBe("[1*]C1([2*])OCCO1");
    expect(mols.get((acetal.variants.ketone as WheelVariant).product)!.smiles).toBe("[1*]C([2*])(O[3*])O[3*]");
    for (const vid of ["aldehyde", "ketone"]) {
      const v = cyc.variants[vid] as WheelVariant;
      if (!("conditions" in v.mechanism)) throw new Error("cyclic-acetal mechanism");
      const kinds = v.mechanism.conditions[0].steps.map((s) => s.kind);
      expect(kinds.length).toBe(7);
      expect(kinds[5], vid).toBe("ring_closure");
    }
  });

  it("does not alkylate an aldehyde enolate, and limits the ketone's regiochemistry", () => {
    const r = variantsOf("enolate-alkylation");
    expect("none" in r.aldehyde && r.aldehyde.none).toMatch(/aldol/);
    expect("none" in r.aldehyde && r.aldehyde.none).toMatch(/enamine/);
    expect((r.ketone as WheelVariant).note).toMatch(/less substituted/);
  });

  it("names acetaldehyde as the aldehyde that gives a haloform", () => {
    const h = variantsOf("haloform").aldehyde;
    expect("none" in h && h.none).toMatch(/acetaldehyde/);
  });

  it("shows the acid the Wolff-Kishner hydrazone steps use on the arrow", () => {
    const wk = GROUP.reactions.find((r) => r.id === "wolff-kishner")!;
    expect(wk.reagents[0]).toMatch(/H⁺/);
  });

  it("never lets a species vanish between steps: the Wolff-Kishner acid is used up on screen (round 3)", () => {
    for (const { where, m } of allMechanisms()) {
      for (let k = 1; k < m.steps.length; k++) {
        const next = new Set(m.steps[k].from.species.flatMap((sp) => sp.atoms.map((a) => a.id)));
        for (const sp of m.steps[k - 1].to.species) {
          const charged = sp.atoms.some((a) => a.charge !== 0) && !sp.spectator;
          // A finished halide byproduct (haloform's Br⁻) may leave the scene; an acid or base may not.
          const halide = sp.atoms.length === 1 && ["F", "Cl", "Br", "I"].includes(sp.atoms[0].el);
          if (!charged || halide) continue;
          for (const a of sp.atoms) expect(next.has(a.id), `${where} step ${k + 1}: ${sp.id} vanished`).toBe(true);
        }
      }
    }
    const wk = variantsOf("wolff-kishner").ketone as WheelVariant;
    if (!("conditions" in wk.mechanism)) throw new Error("wk");
    expect(wk.mechanism.conditions[0].steps.some((s) => /H₃O⁺/.test(s.caption) && /used up/.test(s.caption))).toBe(true);
  });

  it("offers KMnO₄ as an aldehyde oxidant, checked to give the same acid (round 3)", () => {
    const ox = GROUP.reactions.find((r) => r.id === "aldehyde-oxidation")!;
    expect(ox.reagents).toContain("or KMnO₄");
    expect(ox.alternatives?.some((a) => a.reagents === "or KMnO₄")).toBe(true);
  });

  it("oxidation spokes draw the oxidized product: its C=O carbon has more bonds to O than the reactant's (round 4)", () => {
    /** The most bonds to O (bond orders summed) any one carbon of a drawing has. In an aldehyde or ketone that is the C=O carbon (2). */
    const mostCO = (id: string) => {
      const m = mols.get(id)!;
      const toO = m.atoms.map(() => 0);
      for (const b of m.bonds) {
        const [x, y] = [m.atoms[b.a].el, m.atoms[b.b].el];
        if (x === "C" && y === "O") toO[b.a] += b.order;
        if (y === "C" && x === "O") toO[b.b] += b.order;
      }
      return Math.max(...m.atoms.map((a, i) => (a.el === "C" ? toO[i] : 0)));
    };
    const ox = GROUP.reactions.filter((r) => r.family === "oxidation");
    expect(ox.map((r) => r.id)).toEqual(["aldehyde-oxidation", "baeyer-villiger", "cannizzaro"]);
    for (const r of ox) {
      for (const [vid, v] of Object.entries(r.variants)) {
        if ("none" in v) continue;
        expect(mostCO(v.product), `${r.id} ${vid}`).toBeGreaterThan(mostCO(v.reactant));
      }
    }
    // Cannizzaro: the carboxylate is drawn at the tip, the reduced half (Ph-CH₂OH) is a byproduct.
    const cz = variantsOf("cannizzaro").aldehyde as WheelVariant;
    expect(mols.get(cz.product)!.smiles).toBe("[9*]C(=O)[O-]");
    expect(cz.byproducts.map((id) => mols.get(id)!.smiles)).toContain("[9*]CO");
  });

  it("lists the leftovers each spoke makes (round 4)", () => {
    const by = (id: string, vid: string) => (variantsOf(id)[vid] as WheelVariant).byproducts.map((b) => mols.get(b)!.smiles);
    // α-Halogenation: the α H leaves with the second X as HX.
    expect(by("alpha-halogenation", "aldehyde")).toContain("[7*][H]");
    expect(by("alpha-halogenation", "ketone")).toContain("[7*][H]");
    // Thioacetal then Raney Ni: water from step 1, propane from step 2.
    expect(by("thioacetal-raney", "ketone").sort()).toEqual(["CCC", "O"]);
    // The ylide why line names the atom that is actually there.
    const whys = allSteps().flatMap(({ s }) => (s.resonance ?? []).map((f) => f.why));
    expect(whys.some((w) => /P or S/.test(w))).toBe(false);
  });

  it("ranks resonance forms by one rule set, so the why lines never contradict", () => {
    const whys = allSteps().flatMap(({ s }) => (s.resonance ?? []).map((f) => f.why));
    // Round 1 said a C=P or C=S pi bond is weak (ylide) and also that C=S⁺ is major by the octet rule (thionium).
    expect(whys.some((w) => /C=P or C=S pi bond/.test(w))).toBe(false);
    expect(whys.some((w) => /Every C, N and O has/.test(w))).toBe(false);
    const thio = variantsOf("thioacetal-raney").ketone as WheelVariant;
    if (!("conditions" in thio.mechanism)) throw new Error("thioacetal");
    const s5 = thio.mechanism.conditions[0].steps[4];
    const major = s5.resonance!.find((f) => f.contributes === "major")!;
    expect(major.why).toMatch(/S atom has a full octet/);
  });
});

describe("reaction wheel data: mechanisms (A2)", () => {
  it("has a mechanism for every spoke except the surface reactions", () => {
    for (const r of GROUP.reactions) {
      for (const [vid, v] of Object.entries(r.variants)) {
        if ("none" in v) continue;
        if (UNKNOWN.includes(r.id)) {
          expect("unknown" in v.mechanism, r.id).toBe(true);
          continue;
        }
        expect("conditions" in v.mechanism, `${r.id} ${vid}`).toBe(true);
        if ("conditions" in v.mechanism) expect(v.mechanism.conditions.length).toBeGreaterThan(0);
      }
    }
    const hydrate = variantsOf("hydrate").aldehyde as WheelVariant;
    expect("conditions" in hydrate.mechanism && hydrate.mechanism.conditions.map((c) => c.id)).toEqual(["acid", "base"]);
  });

  it("pins the step counts of the bars' core mechanisms", () => {
    const count = (id: string, cond: string) => {
      const v = variantsOf(id).ketone as WheelVariant;
      if (!("conditions" in v.mechanism)) throw new Error(id);
      return v.mechanism.conditions.find((c) => c.id === cond)!.steps.length;
    };
    expect(count("hydride-reduction", "neutral")).toBe(2);
    expect(count("grignard", "neutral")).toBe(2);
    expect(count("cyanohydrin", "neutral")).toBe(2);
    expect(count("acetal", "acid")).toBe(7);
    expect(count("cyclic-acetal", "acid")).toBe(7);
    expect(count("hydride-reduction", "lialh4")).toBe(2);
    expect(count("imine", "acid")).toBe(6);
    expect(count("enamine", "acid")).toBe(6);
    // Two steps: the ylide P=C / P+-C- shift is start forms (a resonance card before step 1), not a step.
    expect(count("wittig", "neutral")).toBe(2);
    expect(count("wolff-kishner", "base")).toBe(12);
    expect(count("baeyer-villiger", "neutral")).toBe(4);
  });

  const steps = allSteps();

  it("loads every step into chem-core, and the arrows explain the electron change exactly", () => {
    expect(steps.length).toBeGreaterThan(100);
    for (const { where, s } of steps) {
      const step = wheelStepToMechanismStep(s);
      const mismatches = deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to));
      expect(mismatches, where).toEqual([]);
      expect(s.arrows.length, where).toBeGreaterThanOrEqual(1);
      expect(s.arrows.length, where).toBeLessThanOrEqual(4);
      checkText(s.caption, where);
    }
  });

  it("conserves atoms and charge across every step, and every declared charge matches its structure", () => {
    for (const { where, s } of steps) {
      const step = wheelStepToMechanismStep(s);
      const ids = (st: typeof s.from) => st.species.flatMap((sp) => sp.atoms.map((a) => a.id)).sort();
      expect(ids(s.to), where).toEqual(ids(s.from));
      const known = [...s.from.species, ...s.to.species].every((sp) => sp.atoms.every((a) => a.el === "*" || isElement(a.el)));
      if (known) {
        const a = conservedTotals(step.from, { includeSpectators: true });
        const b = conservedTotals(step.to, { includeSpectators: true });
        expect(b.charge, where).toBe(a.charge);
        expect(b.nuclides, where).toEqual(a.nuclides);
        expect(b.valenceElectrons, where).toBe(a.valenceElectrons);
      }
      for (const st of [step.from, step.to]) {
        for (const m of st.members) {
          for (const atom of m.species.atoms) {
            if (!isElement(atom.element)) continue;
            expect(derivedFormalCharge(m.species, atom.id), `${where} ${atom.id}`).toBe(atom.formalCharge);
          }
        }
      }
    }
  });

  it("keeps each atom where it was between steps (atoms glide, they do not jump)", () => {
    for (const { where, m } of allMechanisms()) {
      for (let k = 1; k < m.steps.length; k++) {
        const prev = new Map(m.steps[k - 1].to.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a] as const)));
        for (const sp of m.steps[k].from.species) {
          for (const a of sp.atoms) {
            const p = prev.get(a.id);
            if (!p) continue;
            expect(Math.hypot(a.x - p.x, a.y - p.y), `${where} ${a.id}`).toBeLessThan(0.01);
          }
        }
      }
    }
  });

  it("gives every resonance set one major form or a stated tie, and every non-contributor a reason", () => {
    let sets = 0;
    for (const { where, s } of steps) {
      if (!s.resonance) continue;
      const bySpecies = new Map<string, typeof s.resonance>();
      for (const f of s.resonance) bySpecies.set(f.species.id, [...(bySpecies.get(f.species.id) ?? []), f]);
      for (const [sid, forms] of bySpecies) {
        sets++;
        const majors = forms.filter((f) => f.contributes === "major");
        const tie = majors.length > 1 && majors.every((f) => /both count as major/.test(f.why));
        expect(majors.length === 1 || tie, `${where} ${sid}`).toBe(true);
        expect(forms[0].arrows, `${where} ${sid}: the drawn form comes first`).toEqual([]);
        for (const f of forms) {
          checkText(f.why, `${where} ${sid}`);
          expect(f.why.length).toBeGreaterThan(10);
          if (f.contributes === "none") continue;
          // A real resonance form moves electrons only: same atoms, same sigma framework.
          const drawn = forms[0].species;
          const pairs = (sp: GenSpecies) => sp.bonds.map((b) => b.id).sort();
          expect(pairs(f.species), `${where} ${sid}`).toEqual(pairs(drawn));
          if (f.arrows.length) {
            const from = createState({ id: "r0", members: [{ species: speciesFromGen(drawn), role: "intermediate" }] });
            const to = createState({ id: "r1", members: [{ species: speciesFromGen(f.species), role: "intermediate" }] });
            const step = createStep({
              id: "res",
              from,
              to,
              arrows: f.arrows.map(arrowFromGen),
              identity: { elementaryStep: "electron_delocalisation", reactionCenters: [] },
            });
            expect(deltaMismatches(declaredDeltas(step.arrows, from), observedDeltas(from, to)), `${where} ${sid}`).toEqual([]);
          }
        }
      }
    }
    expect(sets).toBeGreaterThan(20);
  });

  it("keeps the net charge and a valid formal charge on every atom of every resonance form, 'none' included (round 3)", () => {
    const VALENCE: Record<string, number> = { H: 1, B: 3, C: 4, N: 5, O: 6, F: 7, P: 5, S: 6, Cl: 7, Br: 7, I: 7 };
    const OCTET = new Set(["C", "N", "O", "F"]);
    let forms = 0;
    let traps = 0;
    for (const { where, s } of steps) {
      if (!s.resonance) continue;
      const bySpecies = new Map<string, typeof s.resonance>();
      for (const f of s.resonance) bySpecies.set(f.species.id, [...(bySpecies.get(f.species.id) ?? []), f]);
      for (const [sid, set] of bySpecies) {
        const net = (sp: GenSpecies) => sp.atoms.reduce((t, a) => t + a.charge, 0);
        const drawn = net(set[0].species);
        for (const f of set) {
          forms++;
          const at = `${where} ${sid} (${f.contributes})`;
          expect(net(f.species), `${at}: net charge`).toBe(drawn);
          const bondSum = new Map<string, number>();
          for (const b of f.species.bonds) {
            bondSum.set(b.a, (bondSum.get(b.a) ?? 0) + b.order);
            bondSum.set(b.b, (bondSum.get(b.b) ?? 0) + b.order);
          }
          for (const a of f.species.atoms) {
            if (a.el === "*") continue;
            const v = VALENCE[a.el];
            expect(v, `${at} ${a.id}: element ${a.el}`).toBeDefined();
            const bonds = (bondSum.get(a.id) ?? 0) + a.h;
            // types.ts: lonePairs = (valence - bonding - charge) / 2, so charge = valence - 2 lonePairs - bonds.
            expect(a.charge, `${at} ${a.id} ${a.el}: formal charge`).toBe(v - 2 * a.lonePairs - bonds);
            expect(a.lonePairs, `${at} ${a.id}`).toBeGreaterThanOrEqual(0);
            const electronsAround = 2 * a.lonePairs + 2 * bonds;
            if (a.el === "H") expect(electronsAround, `${at} ${a.id} H`).toBe(2);
            if (!OCTET.has(a.el) || electronsAround <= 8) continue;
            // The one allowed exception: the 10-electron carbon of the 'none' trap, which must carry its -1.
            const isTrap = f.contributes === "none" && a.el === "C" && electronsAround === 10 && /10 electrons/.test(f.why);
            expect(isTrap, `${at} ${a.id} ${a.el} has ${electronsAround} electrons`).toBe(true);
            expect(a.charge, `${at} ${a.id}: the 10-electron C is C-`).toBe(-1);
            traps++;
          }
        }
      }
    }
    expect(forms).toBeGreaterThan(40);
    expect(traps).toBeGreaterThan(0);
  });

  it("shows the classic traps: 10 electrons on carbon, and the keto-enol tautomer that is not resonance", () => {
    const whys = steps.flatMap(({ s }) => (s.resonance ?? []).filter((f) => f.contributes === "none").map((f) => f.why));
    expect(whys.some((w) => /10 electrons/.test(w))).toBe(true);
    expect(whys.some((w) => /H moved/.test(w))).toBe(true);
    const enol = variantsOf("keto-enol").ketone as WheelVariant;
    if (!("conditions" in enol.mechanism)) throw new Error("keto-enol");
    for (const c of enol.mechanism.conditions) {
      const last = c.steps[c.steps.length - 1];
      expect(last.resonance?.some((f) => f.contributes === "none" && /H moved/.test(f.why)), c.id).toBe(true);
    }
  });

  it("marks metal counterions as spectators and never arrows them", () => {
    for (const { where, s } of steps) {
      for (const sp of [...s.from.species, ...s.to.species]) {
        if (!sp.spectator) continue;
        const ids = new Set(sp.atoms.map((a) => a.id));
        for (const ar of s.arrows) {
          const touched = [
            "lonePair" in ar.source ? ar.source.lonePair : "",
            "atom" in ar.sink ? ar.sink.atom : "",
            ...("between" in ar.sink ? ar.sink.between : []),
          ];
          expect(touched.some((t) => ids.has(t)), where).toBe(false);
        }
      }
    }
  });
});
