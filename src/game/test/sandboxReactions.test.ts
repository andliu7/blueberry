/**
 * The reaction sandbox (piece B, gauntlet 30 Nov).
 *
 * Every SMILES and R/S pinned here was PRINTED by
 * scripts/gen_sandbox_reactions.py (RDKit reaction templates) or by RDKit's
 * CIP labeler on that output, then copied in. Nothing here is recalled
 * chemistry: if a pin changes, rerun the script and look at why.
 */
import { molecularFormula } from "@blueberry/chem-core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

// Imported at the top, not inside the tests: a cold transform of ReactionMode and everything it pulls in took
// about 6 s, and inside a test that counted against vitest's 5 s timeout ("every pair renders Type it" timed out
// on a cold run). At the top it is paid once at collection, and the test times only the 61 renders (about 2 s).
import ReactionMode from "../sandbox/ReactionMode";
import { mechanismFor } from "../sandbox/mechanismLink";

import { findQuestion } from "../tabs/trainer/engine/question";
import { REACTION_TABLE } from "../sandbox/reactions.generated";
import {
  atomAt,
  bondAt,
  buildScene,
  fit2D,
  gradeDrawing,
  normalise,
  pairFor,
  readEquation,
  readToken,
  rxSpecies,
  splitPairId,
  stereoLine,
  substrate,
  type RxPair,
} from "../sandbox/reactions";

function pair(s: string, r: string): RxPair {
  const p = pairFor(s, r);
  if (p === null) throw new Error(`no row for ${s} + ${r}`);
  return p;
}
const main = (p: RxPair) => p.outcomes.find((o) => o.main)!;
const smiles = (p: RxPair, family?: string) => (family === undefined ? main(p) : p.outcomes.find((o) => o.family === family)!).products.map((x) => x.smiles);

describe("products come from the RDKit templates", () => {
  it("Sn2 on (R)-2-bromobutane with cyanide inverts the carbon: R in, S out", () => {
    const p = pair("2-bromobutane", "cyanide");
    const o = main(p);
    expect(o.family).toBe("sn2");
    expect(smiles(p)).toEqual(["CC[C@H](C)C#N"]);
    expect(o.stereo).toBe("single");
    expect(o.inverted).toBe(true);
    expect(o.centre?.before).toBe("R");
    expect(o.centre?.after).toEqual(["S"]);
    expect(o.byproducts.map((b) => b.smiles)).toEqual(["[Br-]"]);
    expect(stereoLine(o)).toContain("It was R and is now S");
  });

  it("2-bromobutane with hydroxide: E2 is main and gives both 2-butenes; Sn2 is minor and inverts", () => {
    const p = pair("2-bromobutane", "hydroxide");
    expect(main(p).family).toBe("e2");
    expect(smiles(p).sort()).toEqual(["C/C=C/C", "C/C=C\\C"]);
    expect(main(p).stereo).toBe("mixture");
    const sn2 = p.outcomes.find((o) => o.family === "sn2")!;
    expect(sn2.main).toBe(false);
    expect(sn2.products.map((x) => x.smiles)).toEqual(["CC[C@H](C)O"]);
    expect(sn2.centre?.after).toEqual(["S"]);
  });

  it("Zaitsev with a small base, Hofmann with a bulky one", () => {
    expect(smiles(pair("2-bromo-2-methylbutane", "hydroxide"))).toEqual(["CC=C(C)C"]);
    expect(smiles(pair("2-bromo-2-methylbutane", "tert-butoxide"))).toEqual(["C=C(C)CC"]);
    expect(smiles(pair("2-bromobutane", "tert-butoxide"))).toEqual(["C=CCC"]);
  });

  it("tert-butyl bromide in water: Sn1 main, E1 minor", () => {
    const p = pair("tert-butyl-bromide", "water");
    expect(smiles(p, "sn1")).toEqual(["CC(C)(C)O"]);
    expect(smiles(p, "e1")).toEqual(["C=C(C)C"]);
    expect(main(p).family).toBe("sn1");
  });

  it("Sn1 at a chiral 3° carbon gives both hands, 50:50", () => {
    const o = main(pair("3-bromo-3-methylhexane", "water"));
    expect(o.family).toBe("sn1");
    expect(o.stereo).toBe("racemic");
    expect(o.products.map((x) => x.smiles).sort()).toEqual(["CCC[C@@](C)(O)CC", "CCC[C@](C)(O)CC"]);
    expect(o.centre?.before).toBe("R");
    expect([...(o.centre?.after ?? [])].sort()).toEqual(["R", "S"]);
    expect(stereoLine(o)).toContain("both hands form");
  });

  it("Markovnikov: Br and OH go to the carbon with more carbons", () => {
    expect(smiles(pair("propene", "hbr"))).toEqual(["CC(C)Br"]);
    expect(smiles(pair("1-methylcyclohexene", "hbr"))).toEqual(["CC1(Br)CCCCC1"]);
    expect(smiles(pair("2-methylpropene", "acid-water"))).toEqual(["CC(C)(C)O"]);
  });

  it("Br2 adds anti to cyclohexene: the trans pair, (R,R) and (S,S), no meso", () => {
    const o = main(pair("cyclohexene", "bromine"));
    expect(o.faceRule).toBe("anti");
    expect(o.stereo).toBe("racemic");
    expect(o.products.map((x) => x.smiles).sort()).toEqual(["Br[C@@H]1CCCC[C@H]1Br", "Br[C@H]1CCCC[C@@H]1Br"]);
    const labels = o.products.map((x) => rxSpecies(x.species).stereocenters.map((c) => c.label).join(""));
    expect(labels.sort()).toEqual(["RR", "SS"]);
  });

  it("Diels–Alder keeps cis groups cis: dimethyl maleate gives the one meso product", () => {
    const o = main(pair("butadiene", "dimethyl-maleate"));
    expect(o.faceRule).toBe("syn");
    expect(o.stereo).toBe("meso");
    expect(o.products.map((x) => x.smiles)).toEqual(["COC(=O)[C@H]1CC=CC[C@H]1C(=O)OC"]);
    expect(
      rxSpecies(o.products[0]!.species)
        .stereocenters.map((c) => c.label)
        .sort(),
    ).toEqual(["R", "S"]);
  });

  it("new stereocentres from flat carbons come out racemic", () => {
    expect(main(pair("butadiene", "acrolein")).stereo).toBe("racemic");
    expect(main(pair("butanone", "nabh4")).stereo).toBe("racemic");
    expect(smiles(pair("butanone", "nabh4")).sort()).toEqual(["CC[C@@H](C)O", "CC[C@H](C)O"]);
    expect(main(pair("acetaldehyde", "ethyl-grignard")).stereo).toBe("racemic");
  });

  it("Grignard and hydride give the alcohol after workup", () => {
    expect(smiles(pair("acetone", "methyl-grignard"))).toEqual(["CC(C)(C)O"]);
    expect(smiles(pair("formaldehyde", "nabh4"))).toEqual(["CO"]);
    expect(smiles(pair("butadiene", "ethene"))).toEqual(["C1=CCCCC1"]);
  });

  it("a pair with no row is not guessed", () => {
    expect(pairFor("propene", "hydroxide")).toBeNull();
    expect(pairFor("bromomethane", "tert-butoxide")).toBeNull(); // no H next door, no E2; methyl + bulky base is off the chart
    expect(pairFor("tert-butyl-bromide", "cyanide")).toBeNull();
    expect(pairFor("acetone", "hbr")).toBeNull();
  });
});

describe("the generated data hangs together", () => {
  it("every product and byproduct atom maps to a real reactant atom, each used once", () => {
    for (const p of REACTION_TABLE.pairs) {
      const sub = rxSpecies(substrate(p.substrate)!.species);
      const rea = rxSpecies(REACTION_TABLE.reagents.find((r) => r.id === p.reagent)!.species);
      const heavy = (m: typeof sub) => m.atoms.filter((a) => a.el !== "H").length;
      for (const o of p.outcomes) {
        for (const prod of o.products) {
          const used = new Set<string>();
          for (const piece of [prod, ...o.byproducts]) {
            const sp = rxSpecies(piece.species);
            expect(piece.source.length, `${p.id} ${piece.smiles}`).toBe(heavy(sp));
            piece.source.forEach((src, i) => {
              if (src === null) return;
              const from = src[0] === 0 ? sub : rea;
              expect(from.atoms[src[1]]!.el, `${p.id} atom ${i}`).toBe(sp.atoms[i]!.el);
              const key = `${src[0]}:${src[1]}`;
              expect(used.has(key), `${p.id} ${key} used twice`).toBe(false);
              used.add(key);
            });
          }
        }
      }
    }
  });

  it("every pair has exactly one main outcome", () => {
    for (const p of REACTION_TABLE.pairs) expect(p.outcomes.filter((o) => o.main).length, p.id).toBe(1);
  });

  it("every push opens a real trainer question, and an exact one starts from the same substrate", () => {
    for (const p of REACTION_TABLE.pairs) {
      for (const o of p.outcomes) {
        if (o.push === undefined) continue;
        const q = findQuestion({ kind: o.push.kind, id: o.push.id });
        expect(q, `${p.id} -> ${o.push.id}`).not.toBeNull();
        if (!o.push.exact) continue;
        const formulas = q!.steps[0]!.step.from.members.map((m) => molecularFormula(m.species));
        expect(formulas, `${p.id} -> ${o.push.id}`).toContain(rxSpecies(substrate(p.substrate)!.species).formula);
      }
    }
  });

  it("the chunk stays small enough to lazy-load", () => {
    expect(JSON.stringify(REACTION_TABLE).length).toBeLessThan(400_000);
  });
});

describe("reading a typed equation", () => {
  it("names, formulas and SMILES, in either order", () => {
    expect(readEquation("2-bromobutane + NaCN")).toMatchObject({ substrate: "2-bromobutane", reagent: "cyanide", problem: null });
    expect(readEquation("NaCN + 2-bromobutane")).toMatchObject({ substrate: "2-bromobutane", reagent: "cyanide" });
    expect(readEquation("C[C@@H](Br)CC.[C-]#N")).toMatchObject({ substrate: "2-bromobutane", reagent: "cyanide", problem: null });
    expect(readEquation("[Na+].[C-]#N + C[C@@H](Br)CC ->")).toMatchObject({ substrate: "2-bromobutane", reagent: "cyanide", problem: null });
    expect(readEquation("propene + H₂O, H₂SO₄")).toMatchObject({ substrate: "propene", reagent: "acid-water", problem: null });
    expect(readEquation("propene + H2O + H2SO4")).toMatchObject({ substrate: "propene", reagent: "acid-water" });
    expect(readEquation("CH3MgBr + acetone")).toMatchObject({ substrate: "acetone", reagent: "methyl-grignard" });
    expect(readEquation("tBuBr + H2O")).toMatchObject({ substrate: "tert-butyl-bromide", reagent: "water" });
  });

  it("says so plainly instead of guessing", () => {
    expect(readEquation("banana + HBr").problem).toContain('I don\'t know "banana"');
    expect(readEquation("propene").problem).toBe("Add a reagent, like NaCN or HBr.");
    expect(readEquation("").problem).toContain("Type two things");
    expect(readToken("C[C@H](Br)CC")).toMatchObject({ as: "unknown" });
    expect((readToken("C[C@H](Br)CC") as { reason: string }).reason).toContain("mirror image");
  });

  it("normalises subscripts and spaces", () => {
    expect(normalise("CH₃ MgBr")).toBe("ch3mgbr");
    expect(splitPairId("2-bromobutane~cyanide")).toEqual({ substrate: "2-bromobutane", reagent: "cyanide" });
    expect(splitPairId("nope~cyanide")).toBeNull();
  });
});

describe("the morph", () => {
  it("fits with a rotation, never a reflection (a reflection would mirror the wedges)", () => {
    const p = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    // The mirror image of p: the best a rotation can do still keeps p's hand.
    const q = p.map((v) => ({ x: -v.x, y: v.y }));
    const f = fit2D(p, q);
    const [a, b, c] = p.map(f) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    expect(cross).toBeGreaterThan(0);
  });

  it("Sn2: the carbon keeps its place in the scene, C–Br breaks, C–C forms, and the hand reads R then S", () => {
    const p = pair("2-bromobutane", "cyanide");
    const scene = buildScene(p, main(p));
    const carbon = scene.atoms.find((a) => a.key === "0:1")!;
    expect(carbon.fromHand).toBe("R");
    expect(carbon.toHand).toBe("S");
    const br = scene.atoms.find((a) => a.el === "Br")!;
    expect(br.from).not.toBeNull();
    expect(br.to).not.toBeNull(); // it leaves as bromide
    const cBr = scene.bonds.find((b) => [b.a, b.b].includes(br.key))!;
    expect(cBr.from).not.toBeNull();
    expect(cBr.to).toBeNull();
    const formed = scene.bonds.filter((b) => b.from === null);
    expect(formed.some((b) => b.a.startsWith("1:") || b.b.startsWith("1:"))).toBe(true);
    expect(bondAt(cBr, 0)?.o).toBe(1);
    expect(bondAt(cBr, 1)).toBeNull();
  });

  it("atoms with no partner fade: Mg and Br of the Grignard leave, a new H appears", () => {
    const p = pair("acetaldehyde", "ethyl-grignard");
    const scene = buildScene(p, main(p));
    const mg = scene.atoms.find((a) => a.el === "Mg")!;
    expect(mg.to).toBeNull();
    expect(atomAt(mg, 0).o).toBe(1);
    expect(atomAt(mg, 1).o).toBe(0);
    const fresh = scene.atoms.filter((a) => a.from === null);
    expect(fresh.every((a) => atomAt(a, 0).o === 0 && atomAt(a, 1).o === 1)).toBe(true);
  });

  it("E2: the beta H travels from carbon to the base's oxygen, and the drawn water keeps one H on its letter", () => {
    const p = pair("2-bromopropane", "hydroxide");
    const o = main(p);
    expect(o.hMove).toEqual({ from: [0, 0], to: [1, 0] });
    const scene = buildScene(p, o);
    const h = scene.atoms.find((a) => a.key === "hmove")!;
    expect(h.from).not.toBeNull();
    expect(h.to).not.toBeNull();
    expect(scene.bonds.find((b) => b.a === "0:0" && b.b === "hmove")?.to).toBeNull();
    expect(scene.bonds.find((b) => b.a === "hmove" && b.b === "1:0")?.from).toBeNull();
    expect(scene.atoms.find((a) => a.key === "1:0")!.toText).toBe("OH");
  });

  it("Markovnikov: HBr's H goes to the CH2 end of propene", () => {
    expect(main(pair("propene", "hbr")).hMove).toEqual({ from: [1, 0], to: [0, 0] });
  });

  it("every scene atom starts or ends somewhere, for every row", () => {
    for (const p of REACTION_TABLE.pairs) {
      for (const o of p.outcomes) {
        const scene = buildScene(p, o);
        for (const a of scene.atoms) expect(a.from !== null || a.to !== null, `${p.id} ${a.key}`).toBe(true);
      }
    }
  });
});

describe("drawing the product", () => {
  it("grades by InChI: right, mirror, flat, minor, wrong", () => {
    const sn2 = pair("2-bromobutane", "cyanide");
    const prod = rxSpecies(main(sn2).products[0]!.species);
    expect(gradeDrawing(prod.inchi, sn2)).toBe("right");
    expect(gradeDrawing(prod.mirrorInchi!, sn2)).toBe("mirror");
    expect(gradeDrawing(prod.inchi.replace(/\/[tmsb][^/]*/g, ""), sn2)).toBe("rightFlat");

    const racemic = pair("butanone", "nabh4");
    for (const x of main(racemic).products) expect(gradeDrawing(rxSpecies(x.species).inchi, racemic)).toBe("right");
    expect(gradeDrawing(rxSpecies(main(racemic).products[0]!.species).inchi.replace(/\/[tmsb][^/]*/g, ""), racemic)).toBe("right");

    const mix = pair("2-bromobutane", "hydroxide");
    const minor = rxSpecies(mix.outcomes.find((o) => !o.main)!.products[0]!.species);
    expect(gradeDrawing(minor.inchi, mix)).toBe("minor");
    expect(gradeDrawing(rxSpecies(substrate("acetone")!.species).inchi, mix)).toBe("wrong");
  });
});

describe("the reaction screen renders", () => {
  it("every pair renders Type it without throwing", () => {
    for (const p of REACTION_TABLE.pairs) {
      const html = renderToStaticMarkup(createElement(ReactionMode, { id: p.id, reducedMotion: true }));
      expect(html, p.id).toContain("rxn-svg");
      expect(html, p.id).toContain(main(p).familyName.replace("&", "&amp;"));
    }
  });
  it("a pair with no row says so, and offers reagents that do react", () => {
    const html = renderToStaticMarkup(createElement(ReactionMode, { id: "propene~hydroxide", reducedMotion: true }));
    expect(html).toContain("No reaction I know of here.");
    expect(html).toContain("HBr");
    expect(html).not.toContain("rxn-svg");
  });
});

describe("a reaction links to its worked arrows", () => {
  it("a pair the arrow trainer covers shows See the arrows, pointing at that mechanism", () => {
    expect(mechanismFor("2-bromobutane~cyanide", "sn2")).toBe("sn2-2-bromobutane-cyanide");
    const html = renderToStaticMarkup(createElement(ReactionMode, { id: "2-bromobutane~cyanide", reducedMotion: true }));
    expect(html).toContain('data-mechanism-link="sn2-2-bromobutane-cyanide"');
    expect(html).toContain("#/app/sandbox/mechanism/sn2-2-bromobutane-cyanide");
  });
  it("a pair it does not cover shows no link", () => {
    const uncovered = REACTION_TABLE.pairs.find((p) => mechanismFor(p.id, main(p).family) === null)!;
    const html = renderToStaticMarkup(createElement(ReactionMode, { id: uncovered.id, reducedMotion: true }));
    expect(html).not.toContain("data-mechanism-link");
  });
});
