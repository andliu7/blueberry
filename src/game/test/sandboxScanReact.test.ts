/**
 * The scan's reaction engine, held to the catalogue and to Python RDKit.
 *
 * sandboxScanCases.generated.json is written by scripts/gen_scan_templates.py.
 * It holds every rule use with the example the catalogue checked it on, every
 * no-reaction case, and a grid of rule-on-molecule runs made with Python
 * RDKit. The browser's RDKit build must agree with all of them.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { findCandidates, groupsOf, prepare, react, settle, unknownLine } from "../sandbox/scan/react";
import { SCAN_DATA } from "../sandbox/scan/scanTemplates.generated";
import type { Chem } from "../sandbox/scan/types";
import cases from "./sandboxScanCases.generated.json";
import { testChem } from "./sandboxScanChem";

let chem: Chem;
beforeAll(async () => {
  chem = await testChem();
}, 60_000);

const flat = (s: string) => chem.flat(s)!;

describe("the browser's RDKit against Python RDKit", () => {
  it("runs every rule on the grid's molecules and gets the same products", async () => {
    const wrong: string[] = [];
    let n = 0;
    for (const g of cases.grid) {
      // Let the test runner breathe: this loop is long and all of it is synchronous.
      if (++n % 250 === 0) await new Promise((go) => setImmediate(go));
      const template = SCAN_DATA.templates[g.template]!;
      let got: readonly string[] = [];
      for (const smarts of template.smarts) {
        const out = chem.run(smarts, g.feed);
        if (out === null) {
          got = ["<wrong reactant count>"];
          break;
        }
        if (out.length > 0) {
          got = out;
          break;
        }
      }
      if (JSON.stringify([...got].sort()) !== JSON.stringify([...g.products].sort())) wrong.push(`${g.template} on ${g.feed.join(" + ")}: ${got.join(", ") || "nothing"}, Python gave ${g.products.join(", ") || "nothing"}`);
    }
    expect(wrong).toEqual([]);
    expect(cases.grid.length).toBeGreaterThan(4000);
  }, 300_000);
});

describe("every catalogue example, through the engine", () => {
  it("gives the catalogue's product under the catalogue's conditions", async () => {
    const wrong: string[] = [];
    let n = 0;
    for (const c of cases.replay) {
      if (++n % 20 === 0) await new Promise((go) => setImmediate(go));
      const { candidates } = findCandidates(chem, SCAN_DATA, c.feed, c.tags);
      // A product that comes apart (a diol cleavage) is listed piece by piece.
      const want = c.product.split(".");
      const mine = candidates.filter((k) => k.rxn === c.rxn);
      if (mine.length === 0) wrong.push(`${c.rxn} (${c.conditions}) on ${c.feed.join(" + ")}: not offered`);
      else if (!mine.some((k) => want.every((w) => k.products.some((p) => p.flat === w)))) wrong.push(`${c.rxn} on ${c.feed.join(" + ")}: ${mine.flatMap((k) => k.products.map((p) => p.flat)).join(", ")} but the example gives ${c.product}`);
    }
    expect(wrong).toEqual([]);
    expect(cases.replay.length).toBeGreaterThan(400);
  }, 300_000);

  it("says no reaction for each of the catalogue's derived no-reaction cases, under those conditions", () => {
    expect(cases.none.length).toBeGreaterThan(0);
    for (const c of cases.none) {
      const { candidates } = findCandidates(chem, SCAN_DATA, c.feed);
      const mine = candidates.find((k) => k.rxn === c.rxn && k.conditions === c.conditions);
      expect(mine, `${c.rxn} ${c.label}`).toBeDefined();
      expect(mine!.products).toEqual([]);
      expect(settle(mine!).kind).toBe("none");
    }
  });
});

describe("three results and nothing invented", () => {
  it("one reading gives the product with its name, conditions and trainer link", () => {
    const out = react(chem, SCAN_DATA, ["CC[C@@H](C)Br", "[C-]#N"]);
    expect(out.kind).toBe("product");
    if (out.kind !== "product") return;
    expect(out.candidate.name).toBe("SN2");
    expect(out.candidate.products.map((p) => p.flat)).toEqual([flat("CCC(C)C#N")]);
    expect(out.candidate.conditions).toContain("NaCN");
    expect(out.candidate.link?.href).toMatch(/^#\/app\//);
    expect(out.candidate.decided).toBe(true);
  });

  it("asks for the conditions when the same molecules react more than one way", () => {
    const out = react(chem, SCAN_DATA, ["C=CC", "Br"]);
    expect(out.kind).toBe("pick");
    if (out.kind !== "pick") return;
    const byProduct = new Map(out.candidates.map((c) => [c.conditions, c.products.map((p) => p.flat)]));
    // Markovnikov with HBr alone, the other carbon with peroxide: both from the catalogue, neither guessed.
    expect([...byProduct.values()].flat()).toContain(flat("CC(C)Br"));
    expect([...byProduct.values()].flat()).toContain(flat("CCCBr"));
    expect(new Set(out.candidates.map((c) => c.key)).size).toBe(out.candidates.length);
    // One choice per reaction and product: "HBr (or HCl, HI)" and "HBr" are the same answer, asked once.
    expect(out.candidates.filter((c) => c.rxn === "0.6").length).toBe(1);
  });

  it("a lone molecule is offered the reactions that need only a small named reagent, which is listed as supplied", () => {
    const out = react(chem, SCAN_DATA, ["C1=CCCCC1"]);
    expect(out.kind).toBe("pick");
    if (out.kind !== "pick") return;
    const bromine = out.candidates.find((c) => c.products.some((p) => p.flat === flat("BrC1CCCCC1Br")));
    expect(bromine).toBeDefined();
    expect(bromine!.supplied).toEqual(["BrBr"]);
    // Nothing the app had to add is ever an answer.
    expect(out.candidates.every((c) => !c.decided)).toBe(true);
  });

  it("molecules no rule takes together are not in the database", () => {
    expect(react(chem, SCAN_DATA, ["CCCC", "[C-]#N"])).toMatchObject({ kind: "unknown", reason: "no-rule" });
    // A reaction named for an acyl chloride is not offered for a carboxylic acid, though one loose rule covers both.
    const acid = findCandidates(chem, SCAN_DATA, ["CC(=O)O", "CCO"]).candidates;
    expect(acid.map((c) => c.name)).toEqual(["Fischer esterification"]);
    // A reagent line that names thiolate is not offered for hydroxide.
    expect(findCandidates(chem, SCAN_DATA, ["CC(C)Br", "[OH-]"]).candidates.some((c) => c.conditions.includes("NaSCH3"))).toBe(false);
    expect(react(chem, SCAN_DATA, ["c1ccccc1", "CCO", "CCN"]).kind).toBe("unknown");
    expect(react(chem, SCAN_DATA, []).kind).toBe("unknown");
  });

  it("a molecule left over means unknown conditions, so nothing is shown", () => {
    // 2-bromobutane and cyanide react; a third molecule the reaction does not list must not be ignored.
    const out = react(chem, SCAN_DATA, ["CCC(C)Br", "[C-]#N", "c1ccncc1"]);
    expect(out.kind).toBe("unknown");
  });

  it("a molecule with the reacting group twice is refused, not half reacted", () => {
    const { candidates, reason } = findCandidates(chem, SCAN_DATA, ["BrCCCCBr", "[C-]#N"]);
    expect(candidates.filter((c) => c.name === "SN2")).toEqual([]);
    expect(reason).toBe("more-than-one-site");
  });

  it("a molecule with a group the rule was never checked on is refused", () => {
    // A keto ester with a hydride: the ketone rule was checked on plain ketones and aldehydes only.
    const { candidates } = findCandidates(chem, SCAN_DATA, ["CC(=O)CCC(=O)OC"]);
    expect(candidates.filter((c) => c.name.startsWith("Hydride reduction"))).toEqual([]);
    const plain = findCandidates(chem, SCAN_DATA, ["CC(=O)CC"]).candidates;
    expect(plain.some((c) => c.name.startsWith("Hydride reduction") && c.products[0]?.flat === flat("CC(O)CC"))).toBe(true);
  });

  it("never says no reaction outside a class the catalogue lists", () => {
    // Methanol is not a tertiary alcohol; the oxidation rules give nothing on it, and that is not "no reaction".
    for (const smiles of ["CO", "CCCC", "c1ccccc1", "CC(C)(C)Br"]) {
      const { candidates } = findCandidates(chem, SCAN_DATA, [smiles]);
      expect(candidates.filter((c) => c.products.length === 0), smiles).toEqual([]);
    }
    // Another tertiary alcohol is in the class.
    const out = findCandidates(chem, SCAN_DATA, ["CC1(O)CCCCC1"]).candidates.filter((c) => c.products.length === 0);
    expect(out.length).toBeGreaterThan(0);
    expect(out[0]!.why).toMatch(/tertiary alcohol/);
  });

  it("decides the product with wedges dropped, and writes a wedge only where the rule works it out", () => {
    const a = findCandidates(chem, SCAN_DATA, ["CC[C@@H](C)Br", "[C-]#N"]).candidates;
    const b = findCandidates(chem, SCAN_DATA, ["CC[C@H](C)Br", "[C-]#N"]).candidates;
    // The same reaction and the same flat product either way round.
    expect(a.map((c) => c.products.map((p) => p.flat))).toEqual(b.map((c) => c.products.map((p) => p.flat)));
    // SN2 inverts: the catalogue's own row, (R)-2-bromobutane to the (S) nitrile, and the mirror image for the mirror image.
    expect(a[0]!.products[0]!.smiles).toBe(chem.canonical("CC[C@H](C)C#N"));
    expect(b[0]!.products[0]!.smiles).toBe(chem.canonical("CC[C@@H](C)C#N"));
    expect(chem.hasOpenStereo(a[0]!.products[0]!.smiles)).toBe(false);
    // A flat reactant gets no wedge invented for it.
    expect(findCandidates(chem, SCAN_DATA, ["CCC(C)Br", "[C-]#N"]).candidates[0]!.products[0]!.smiles).not.toMatch(/@/);
    // A rule with no stereo form draws flat, even when the reactant had wedges: anti addition is not worked out here.
    const br2 = react(chem, SCAN_DATA, ["C/C=C\\C", "BrBr"]);
    expect(br2.kind).toBe("product");
    if (br2.kind === "product") {
      expect(br2.candidate.products[0]!.smiles).not.toMatch(/[@/\\]/);
      expect(chem.hasOpenStereo(br2.candidate.products[0]!.smiles)).toBe(true);
    }
  });

  it("gives the same wedges as Python RDKit on every stereo check the generator wrote", () => {
    expect(cases.stereo.length).toBeGreaterThan(8);
    for (const s of cases.stereo) {
      const template = SCAN_DATA.templates[s.template]!;
      let got: readonly string[] = [];
      for (const smarts of template.stereo) {
        got = chem.runStereo(smarts, s.feed.map((f) => chem.canonical(f)!)) ?? [];
        if (got.length > 0) break;
      }
      expect(got, `${s.template} on ${s.feed.join(" + ")}`).toEqual([chem.canonical(s.product)]);
    }
  });

  it("text that is not a molecule is unreadable, with a line that says what to do", () => {
    const out = react(chem, SCAN_DATA, ["C1CC", "O"]);
    expect(out).toMatchObject({ kind: "unknown", reason: "unreadable" });
    expect(out.kind === "unknown" && out.line).toMatch(/Fix it/);
    expect(unknownLine("unreadable")).toMatch(/Fix it/);
  });
});

/** What the page would show, in one line, for a set of molecules as a student hands them in. */
function ask(molecules: string[], tags: string[] = []) {
  const ready = prepare(chem, SCAN_DATA, molecules);
  return react(chem, SCAN_DATA, ready.molecules, [...ready.tags, ...tags]);
}
const flats = (out: ReturnType<typeof ask>) => (out.kind === "product" ? out.candidate.products.map((p) => p.flat).sort() : out.kind === "pick" ? out.candidates.flatMap((c) => c.products.map((p) => p.flat)) : []);

describe("round 1's chemistry errors stay fixed", () => {
  it("1. no E1 on a primary halide", () => {
    expect(ask(["CCCCBr", "O"]).kind).toBe("unknown");
    expect(findCandidates(chem, SCAN_DATA, ["CCCCBr"]).candidates.some((c) => c.name === "E1")).toBe(false);
    // A tertiary halide in water still offers both paths, as a question.
    const tert = ask(["CC(C)(C)Br", "O"]);
    expect(tert.kind).toBe("pick");
    expect(tert.kind === "pick" && tert.candidates.map((c) => c.name).sort()).toEqual(["E1", "SN1"]);
  });

  it("2. a condition the student did not give is a question, never the answer", () => {
    for (const alkene of ["C=CC(C)C", "C=CC(C)(C)C", "C=CC1CCCCC1"]) {
      const out = ask([alkene, "Br"]);
      expect(out.kind, alkene).toBe("pick");
      if (out.kind !== "pick") continue;
      // Plain HBr (with its shift) and the peroxide reading are both on the list.
      expect(out.candidates.map((c) => c.rxn).sort()).toEqual(["0.6", "0.7"]);
    }
    // With the peroxide named, the peroxide reading is the answer.
    const named = ask(["C=CC(C)C", "Br"], ["roor"]);
    expect(named.kind).toBe("product");
    expect(flats(named)).toEqual([flat("CC(C)CCBr")]);
    // Ammonia and acetone: reductive amination needs NaBH3CN, which nobody gave. One choice, asked.
    const amine = ask(["N", "CC(C)=O"]);
    expect(amine.kind).toBe("pick");
    expect(amine.kind === "pick" && amine.candidates.length).toBe(1);
    expect(ask(["N", "CC(C)=O"], ["nabh3cn"]).kind).toBe("product");
    // A lone molecule never gets a reaction presented as the answer.
    for (const alone of ["O=[N+]([O-])c1ccccc1", "Clc1ccccc1", "COc1ccccc1", "CCCC", "CC(=O)Cl", "CCCCO"]) expect(ask([alone]).kind, alone).not.toBe("product");
  });

  it("3. the methyl shift is shown beside the unshifted product", () => {
    const out = ask(["C=CC(C)(C)C", "Cl"]);
    expect(out.kind).toBe("product");
    if (out.kind !== "product") return;
    const byLabel = Object.fromEntries(out.candidate.products.map((p) => [p.label, p.flat]));
    expect(byLabel["after a methyl shift"]).toBe(flat("CC(C)C(C)(C)Cl"));
    expect(byLabel["no shift"]).toBe(flat("CC(Cl)C(C)(C)C"));
    expect(out.candidate.conditions).toBe("HCl");
  });

  it("4. no SN2 at a neopentyl or cyclopropyl carbon", () => {
    for (const feed of [["CC(C)(C)CBr", "[C-]#N"], ["CC(C)(C)CBr", "[OH-]"], ["CC(C)(C)CO", "Br"]]) {
      const out = ask(feed);
      expect(out, feed.join(" + ")).toMatchObject({ kind: "unknown", reason: "guard" });
      expect(out.kind === "unknown" && out.line).toMatch(/strongly disfavored/);
    }
    const ring = ask(["BrC1CC1", "[C-]#N"]);
    expect(ring).toMatchObject({ kind: "unknown", reason: "guard" });
    expect(ring.kind === "unknown" && ring.line).toMatch(/three-membered/);
  });

  it("5. nothing at a bridgehead: no SN1, no E1, no alkene that breaks Bredt's rule", () => {
    for (const feed of [["BrC12CC3CC(CC(C3)C1)C2", "[OH-]"], ["BrC12CC3CC(CC(C3)C1)C2", "O"], ["BrC12CCC(CC1)C2", "O"]]) {
      const out = ask(feed);
      expect(out, feed.join(" + ")).toMatchObject({ kind: "unknown", reason: "guard" });
      expect(out.kind === "unknown" && out.line).toMatch(/bridgehead/);
    }
    // A plain ring fusion is not a bridgehead: the guard does not fire on a ring carbon that is not in a bridged system.
    expect(ask(["CC1(Br)CCCCC1", "[OH-]"]).kind).toBe("product");
  });

  it("6. a secondary halide with an alkoxide offers E2 beside SN2, each with a note", () => {
    const out = ask(["C[O-]", "CC(C)Br"]);
    expect(out.kind).toBe("pick");
    if (out.kind !== "pick") return;
    expect(out.candidates.map((c) => c.name).sort()).toEqual(["E2", "SN2"]);
    for (const c of out.candidates) expect(c.notes.length, c.name).toBe(1);
    // No line calls a secondary halide "methyl or primary".
    for (const c of out.candidates) expect(c.conditions).not.toMatch(/methyl or primary/);
    // A primary halide with the same base substitutes; a tertiary one eliminates.
    expect(flats(ask(["C[O-]", "CCCCBr"]))).toEqual([flat("CCCCOC")]);
    expect(flats(ask(["C[O-]", "CC(C)(C)Br"]))).toEqual([flat("C=C(C)C")]);
    // tert-Butoxide is a base, not a nucleophile.
    const bulky = ask(["CC(C)(C)[O-]", "CCC(C)Br"]);
    expect(bulky.kind === "product" && bulky.candidate.name).toBe("E2");
  });

  it("7. Cannizzaro shows the alcohol and the carboxylate, with one aldehyde or two", () => {
    const both = [flat("OCc1ccccc1"), flat("O=C([O-])c1ccccc1")].sort();
    for (const feed of [["O=Cc1ccccc1", "[OH-]"], ["O=Cc1ccccc1", "O=Cc1ccccc1", "[OH-]"]]) {
      const out = ask(feed);
      expect(out.kind, feed.join(" + ")).toBe("product");
      expect(flats(out)).toEqual(both);
    }
    // Without the base it is a question, and still both products.
    const bare = ask(["O=Cc1ccccc1", "O=Cc1ccccc1"]);
    expect(bare.kind).toBe("pick");
    expect(bare.kind === "pick" && bare.candidates.find((c) => c.name === "Cannizzaro")!.products.map((p) => p.flat).sort()).toEqual(both);
  });

  it("8. the line and the title match the product drawn", () => {
    const azide = ask(["CCCCBr", "[N-]=[N+]=[N-]"]);
    expect(azide.kind).toBe("product");
    if (azide.kind === "product") {
      expect(azide.candidate.conditions).toBe("NaN3");
      expect(azide.candidate.conditions).not.toMatch(/LiAlH4/);
      expect(azide.candidate.name).toMatch(/azide formation/);
    }
    const acyl = ask(["CC(=O)Cl", "[N-]=[N+]=[N-]"]);
    expect(acyl.kind === "product" && acyl.candidate.name).toMatch(/^Acyl azide formation/);
    // The thioacetal row had the same fault: the line ran on to Raney nickel beside the thioacetal.
    const thio = ask(["O=C1CCCCC1", "SCCS"]);
    expect(thio.kind === "product" && thio.candidate.conditions).not.toMatch(/Raney/);
  });

  it("9. Friedel-Crafts with a primary chloride: both products, one line, no other molecule named", () => {
    for (const [rcl, plain, shifted] of [["CCCCl", "CCCc1ccccc1", "CC(C)c1ccccc1"], ["CC(C)CCl", "CC(C)Cc1ccccc1", "CC(C)(C)c1ccccc1"]] as const) {
      const out = ask(["c1ccccc1", rcl]);
      expect(out.kind, rcl).toBe("product");
      if (out.kind !== "product") continue;
      expect(out.candidate.conditions).toBe("AlCl3");
      expect(Object.fromEntries(out.candidate.products.map((p) => [p.label, p.flat]))).toEqual({ "no shift": flat(plain), "after a hydride shift": flat(shifted) });
    }
    // Neopentyl chloride: the methyl shift is not modeled, so the unshifted product is not shown alone.
    expect(ask(["c1ccccc1", "CC(C)(C)CCl"])).toMatchObject({ kind: "unknown", reason: "guard" });
  });

  it("10. an alkyne or a nitro group is seen, so a rule checked on plain molecules refuses", () => {
    expect([...groupsOf(chem, SCAN_DATA, "C#CCCC=C")]).toContain("alkyne");
    expect([...groupsOf(chem, SCAN_DATA, "CC(=O)CC[N+](=O)[O-]")]).toContain("nitroalkane");
    expect(ask(["C#CCCC=C"], ["h2pd"]).kind).toBe("unknown");
    expect(ask(["C#CCCC(C)=O", "C[Mg]Br"]).kind).toBe("unknown");
    expect(ask(["CC(=O)CC[N+](=O)[O-]", "C[Mg]Br"]).kind).toBe("unknown");
  });

  it("11. no line or title names a reagent the student did not give", () => {
    const ether = ask(["CCCCBr", "CCO"]);
    expect(ether.kind).toBe("pick");
    expect(ether.kind === "pick" && ether.candidates[0]!.conditions).not.toMatch(/CH3I/);
    const lithium = ask(["CC(C)=O", "[Li]C"]);
    expect(lithium.kind === "product" && lithium.candidate.name).toBe("Organolithium addition");
    expect(lithium.kind === "product" && lithium.same.map((c) => c.name)).toEqual([]);
    const grignard = ask(["CC(C)=O", "C[Mg]Br"]);
    expect(grignard.kind === "product" && grignard.candidate.name).toBe("Grignard addition + workup");
    const amine = ask(["CC(C)=O", "CN(C)C"]);
    expect(amine.kind === "none" && amine.candidate.conditions).not.toMatch(/RNH2/);
    const pyridine = findCandidates(chem, SCAN_DATA, ["c1ccncc1"]).candidates;
    expect(pyridine.map((c) => c.name)).toEqual(["EAS on pyridine"]);
    const da = ask(["C=CC=C", "C=CC=O"]);
    expect(da.kind === "product" && da.same.map((c) => c.name)).toEqual([]);
    // No student-facing line is an authoring note.
    for (const e of SCAN_DATA.entries) expect(e.conditions, e.rxn).not.toMatch(/see |this example|\bD\d+\b|row's edges|for nitro/);
  });
});

/** The product SMILES the page would show (flat), or null when it shows no product. */
const answer = (molecules: string[], tags: string[] = []) => {
  const out = ask(molecules, tags);
  return out.kind === "product" ? out.candidate.products.map((p) => p.flat).sort() : null;
};
const line = (out: ReturnType<typeof ask>) => (out.kind === "unknown" ? out.line : out.kind === "pick" ? out.refused ?? "" : "");

describe("round 2's chemistry errors stay fixed", () => {
  it("1. a tert-butyl ether cleaves by SN1 at the tertiary carbon: tert-butyl halide and methanol", () => {
    for (const hx of ["I", "Br"]) {
      expect(answer(["COC(C)(C)C", hx])).toEqual([flat(`CC(C)(C)${hx}`), flat("CO")].sort());
    }
    // Never the SN2-at-methyl reading on a tertiary ether.
    const all = findCandidates(chem, SCAN_DATA, ["COC(C)(C)C", "I"]).candidates.flatMap((c) => c.products.map((p) => p.flat));
    expect(all).not.toContain(flat("CC(C)(C)O"));
    expect(all).not.toContain(flat("CI"));
  });

  it("2. no acid dehydration of a primary alcohol, and no E1 title on one", () => {
    for (const alcohol of ["CCO", "CCCO", "CCCCO", "CCC(C)CO"]) {
      const out = ask([alcohol], ["h2so4", "heat"]);
      expect(out.kind, alcohol).toBe("unknown");
      expect(line(out), alcohol).toMatch(/primary alcohol does not form a carbocation/);
    }
    // Secondary and tertiary alcohols still dehydrate (Zaitsev).
    expect(answer(["CCC(C)O"], ["h2so4", "heat"])).toEqual([flat("CC=CC")]);
    expect(answer(["CC(C)(C)O"], ["h2so4", "heat"])).toEqual([flat("C=C(C)C")]);
  });

  it("3. a carbocation on or next to a four-membered ring is refused (ring expansion is not in the rules)", () => {
    for (const alcohol of ["OCC1CCC1", "CC(O)C1CCC1", "CC1(O)CCC1"]) {
      const out = ask([alcohol], ["h2so4", "heat"]);
      expect(out.kind, alcohol).toBe("unknown");
      expect(line(out), alcohol).toMatch(/four-membered ring/);
    }
    // HBr on vinylcyclobutane: no four-ring bromide from a cation; only the radical reading (peroxide) is offered, and the refusal is said.
    const out = ask(["C=CC1CCC1", "Br"]);
    expect(flats(out)).not.toContain(flat("CC(Br)C1CCC1"));
    expect(flats(out)).not.toContain(flat("CCC1(Br)CCC1"));
    expect(line(out)).toMatch(/four-membered ring/);
    expect(answer(["CC1(O)CCC1", "Br"])).toBeNull();
  });

  it("4. benzyne needs a hydrogen next to the halogen", () => {
    const out = ask(["Cc1cccc(C)c1Cl", "[NH2-]"]);
    expect(out.kind).toBe("unknown");
    expect(line(out)).toMatch(/Benzyne needs a hydrogen/);
    expect(answer(["Clc1ccccc1", "[NH2-]"])).toEqual([flat("Nc1ccccc1")]);
  });

  it("5. Claisen needs an alkoxide that matches the ester, and two alpha hydrogens", () => {
    // Hydroxide saponifies; it never gives the Claisen product.
    expect(flats(ask(["CCOC(C)=O", "CCOC(C)=O", "[OH-]"]))).not.toContain(flat("CCOC(=O)CC(C)=O"));
    // A mismatched alkoxide is refused with a line.
    for (const feed of [["CCOC(C)=O", "CCOC(C)=O", "C[O-]"], ["COC(C)=O", "COC(C)=O", "CC[O-]"]]) {
      const out = ask(feed);
      expect(out.kind, feed.join(" + ")).toBe("unknown");
      expect(line(out)).toMatch(/does not match the ester/);
    }
    // The matching alkoxide is the one named in the line.
    const methyl = ask(["COC(C)=O", "COC(C)=O", "C[O-]"]);
    expect(methyl.kind === "product" && methyl.candidate.conditions).toBe("1. NaOCH3  2. H3O+");
    const ethyl = ask(["CCOC(C)=O", "CCOC(C)=O", "CC[O-]"]);
    expect(ethyl.kind === "product" && ethyl.candidate.conditions).toBe("1. NaOEt  2. H3O+");
    // Ethyl isobutyrate: the product would have no H between the carbonyls, so no Claisen.
    const one = ask(["CCOC(=O)C(C)C", "CCOC(=O)C(C)C", "CC[O-]"]);
    expect(one.kind).toBe("unknown");
    expect(line(one)).toMatch(/no hydrogen left between its two carbonyls/);
    // Without a base drawn the page asks; it never names NaOEt as given.
    expect(ask(["CCOC(C)=O", "CCOC(C)=O"]).kind).toBe("pick");
  });

  it("6. enolate alkylation inherits the SN2 guard: no tertiary halide", () => {
    for (const ester of ["CCOC(=O)CC(C)=O", "CCOC(=O)CC(=O)OCC"]) {
      const out = ask([ester, "CC[O-]", "CC(C)(C)Br"]);
      expect(out.kind, ester).toBe("unknown");
      expect(line(out)).toMatch(/tertiary/);
    }
  });

  it("7. Fischer esterification is for primary and secondary alcohols", () => {
    const out = ask(["CC(C)(C)O", "CC(=O)O"]);
    expect(out.kind).toBe("unknown");
    expect(line(out)).toMatch(/tertiary alcohol in hot acid/);
    expect(answer(["CC(=O)O", "CCO"])).toEqual([flat("CCOC(C)=O")]);
  });

  it("8. NBS shows both allylic products, unranked", () => {
    for (const [alkene, a, b] of [["C=CCC", "C=CC(C)Br", "CC=CCBr"], ["C=CCCC", "C=CC(Br)CC", "CCC=CCBr"], ["C=CCCCCCC", "C=CC(Br)CCCCC", "CCCCCC=CCBr"]] as const) {
      expect(answer([alkene, "O=C1CCC(=O)N1Br"]), alkene).toEqual([flat(a), flat(b)].sort());
    }
    // Cyclohexene: both ends of the radical give the same molecule.
    expect(answer(["C1=CCCCC1", "O=C1CCC(=O)N1Br"])).toEqual([flat("BrC1C=CCCC1")]);
  });

  it("9. Na in NH3 gives a trans alkene only in an open chain or a ring of ten or more", () => {
    for (const ring of ["C1#CCCCCCC1", "C1#CCCCCCCC1"]) {
      const out = ask([ring], ["na_nh3"]);
      expect(out.kind, ring).toBe("unknown");
      expect(line(out)).toMatch(/rings of ten or more/);
    }
    const open = ask(["CCC#CCC"], ["na_nh3"]);
    expect(open.kind === "product" && open.candidate.products[0]!.smiles).toBe(chem.canonical("CC/C=C/CC"));
  });

  it("10. a quaternary ammonium product is titled exhaustive methylation, not Hofmann elimination", () => {
    const all = findCandidates(chem, SCAN_DATA, ["CN", "CI"]).candidates;
    const quat = all.find((c) => c.products.some((p) => p.flat === flat("C[N+](C)(C)C")))!;
    expect(quat.name).toMatch(/^Exhaustive methylation/);
    // No title says elimination over a product with no C=C.
    for (const c of all) if (/elimination$/i.test(c.name)) expect(c.products.every((p) => chem.count(p.flat, "C=C") > 0)).toBe(true);
  });

  it("11. HBr and HI cleave a methyl ether into both pieces", () => {
    for (const hx of ["Br", "I"]) {
      expect(answer(["CCOC", hx]), hx).toEqual([flat(`C${hx}`), flat("CCO")].sort());
    }
  });
});

describe("round 2's gaps: answers only from what the student gave", () => {
  it("the malonic and acetoacetic answers stop at the alkylated ester unless acid and heat are named", () => {
    expect(answer(["CCOC(=O)CC(=O)OCC", "CC[O-]", "CCCCBr"])).toEqual([flat("CCCCC(C(=O)OCC)C(=O)OCC")]);
    expect(answer(["CCOC(=O)CC(C)=O", "CC[O-]", "CI"])).toEqual([flat("CCOC(=O)C(C)C(C)=O")]);
    expect(answer(["CCOC(=O)CC(=O)OCC", "CC[O-]", "CCCCBr"], ["h3o", "heat"])).toEqual([flat("CCCCCC(=O)O")]);
  });

  it("the Lewis acid decides ring substitution over the benzylic radical", () => {
    const bare = ask(["Cc1ccccc1", "BrBr"]);
    expect(bare.kind).toBe("pick");
    expect(answer(["Cc1ccccc1", "BrBr"], ["febr3"])).toEqual([flat("Cc1ccc(Br)cc1"), flat("Cc1ccccc1Br")].sort());
    expect(answer(["Cc1ccccc1", "BrBr"], ["light"])).toEqual([flat("BrCc1ccccc1")]);
    expect(answer(["Cc1ccccc1", "ClCl"], ["light"])).toEqual([flat("ClCc1ccccc1")]);
  });

  it("heat is not assumed: acid dehydration and ester hydrolysis ask without it", () => {
    expect(ask(["CCC(C)O"], ["h2so4"]).kind).toBe("pick");
    expect(ask(["CCOC(C)=O", "O"]).kind).toBe("pick");
    expect(answer(["CCOC(C)=O", "O"], ["h3o", "heat"])).toEqual([flat("CC(=O)O"), flat("CCO")].sort());
  });

  it("a question always holds the real answer, or the page says it is not in the database", () => {
    // A Grignard and water: protonation, the answer.
    expect(answer(["C[Mg]Br", "O"])).toEqual([flat("C")]);
    expect(answer(["Br[Mg]c1ccccc1", "O"])).toEqual([flat("c1ccccc1")]);
    // An amide and NaOH: hydrolysis is offered (it needs heat), not only the Hofmann rearrangement.
    const amide = ask(["CC(N)=O", "[OH-]"]);
    expect(amide.kind === "pick" && amide.candidates.some((c) => c.name === "Amide hydrolysis under base")).toBe(true);
    expect(answer(["CC(N)=O", "[OH-]"], ["heat"])).toEqual([flat("CC(=O)[O-]"), flat("N")].sort());
    // A nitrile and water: DIBAL-H is not offered as the reading of water.
    const nitrile = ask(["CCCC#N", "O"]);
    expect(nitrile.kind === "pick" && nitrile.candidates.some((c) => c.conditions.includes("DIBAL"))).toBe(false);
    // Acetone and NaOH: not a haloform that adds iodine.
    expect(ask(["CC(C)=O", "[OH-]"]).kind).toBe("unknown");
  });

  it("drawing the base the line names gives the same answer as leaving it to the line", () => {
    const drawn = ask(["CC[C@@H](C)O", "O=S(Cl)Cl", "c1ccncc1"]);
    const named = ask(["CC[C@@H](C)O", "O=S(Cl)Cl"], ["pyridine"]);
    expect(drawn.kind).toBe("product");
    expect(named.kind).toBe("product");
    if (drawn.kind !== "product" || named.kind !== "product") return;
    expect(drawn.candidate.products[0]!.smiles).toBe(chem.canonical("CC[C@H](C)Cl"));
    expect(named.candidate.products[0]!.smiles).toBe(drawn.candidate.products[0]!.smiles);
    // SOCl2 with no pyridine at all is a question (catalogue dispute D4).
    expect(ask(["CC[C@@H](C)O", "O=S(Cl)Cl"]).kind).toBe("pick");
  });

  it("covers the staples round 2 found missing", () => {
    const staples: [string[], string[], string[]][] = [
      [["CC1=CCCCC1", "Br"], ["roor"], ["CC1CCCCC1Br"]],
      [["COc1ccccc1", "I"], [], ["CI", "Oc1ccccc1"]],
      [["CCOCC", "Br"], [], ["CCBr", "CCO"]],
      [["Nc1ccccc1", "BrBr"], [], ["Nc1c(Br)cc(Br)cc1Br"]],
      [["CCC(C)=O", "II", "[OH-]"], [], ["CCC(=O)[O-]"]],
      [["O=Cc1ccccc1", "CN"], ["nabh3cn"], ["CNCc1ccccc1"]],
      [["CC1CO1"], ["lialh4"], ["CC(C)O"]],
      [["C=CC"], ["h3o"], ["CC(C)O"]],
      [["C(#Cc1ccccc1)c1ccccc1"], ["lindlar"], ["C(=Cc1ccccc1)c1ccccc1"]],
      [["CCOC(=O)CC(C)=O"], ["nabh4"], ["CCOC(=O)CC(C)O"]],
      [["CC(=O)c1ccc([N+](=O)[O-])cc1"], ["nabh4"], ["CC(O)c1ccc([N+](=O)[O-])cc1"]],
      [["CN(C)C", "CI"], [], ["C[N+](C)(C)C"]],
    ];
    for (const [mols, tags, want] of staples) expect(answer(mols, tags), mols.join(" + ")).toEqual(want.map(flat).sort());
    // LiAlH4 is not offered the NaBH4-only reading of a keto ester.
    expect(answer(["CCOC(=O)CC(C)=O"], ["lialh4"])).toBeNull();
  });

  it("keeps the configuration the Williamson ether synthesis does not touch", () => {
    const out = ask(["CC[C@@H](C)O", "CI"], ["nah"]);
    expect(out.kind === "product" && out.candidate.products[0]!.smiles).toBe(chem.canonical("CC[C@@H](C)OC"));
  });

  it("shows the alcohol beside the acid or carboxylate when an ester is hydrolyzed", () => {
    expect(answer(["CCOC(C)=O", "[OH-]"])).toEqual([flat("CC(=O)[O-]"), flat("CCO")].sort());
  });

  it("says what the sources disagree on, only where it applies", () => {
    const sn2 = ask(["CC[C@@H](C)Br", "[C-]#N"]);
    expect(sn2.kind === "product" && sn2.candidate.disagree).toBeNull();
    const ortho = ask(["Cc1ccccc1", "O=[N+]([O-])O"], ["h2so4"]);
    if (ortho.kind === "product" && ortho.candidate.disagree !== null) expect(ortho.candidate.disagree).toMatch(/^Books differ on/);
    for (const e of SCAN_DATA.entries) if (e.disagree !== null) expect(e.disagree).not.toMatch(/Check your course notes/);
    // The mirror-image dispute (D1) is not shown over a product with no stereocenter, and the pieces of a cleavage form together.
    const ether = ask(["COC(C)(C)C", "I"]);
    expect(ether.kind === "product" && ether.candidate.disagree).toBeNull();
    expect(ether.kind === "product" && ether.candidate.together).toBe(true);
    const nbs = ask(["C=CCC", "O=C1CCC(=O)N1Br"]);
    expect(nbs.kind === "product" && nbs.candidate.together).toBe(false);
  });

  it("lays an SN2 product out like the molecule it came from, so the inversion can be seen", () => {
    // The direction of a bond in the drawing, in whole degrees (the two drawings may be scaled and placed differently).
    const angle = (svg: string | null, n: number) => {
      const d = new RegExp(`class='bond-${n} [^']*' d='M ([-\\d.]+),([-\\d.]+) L ([-\\d.]+),([-\\d.]+)`).exec(svg ?? "");
      if (d === null) return null;
      const [x1, y1, x2, y2] = d.slice(1).map(Number) as [number, number, number, number];
      return Math.round((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI);
    };
    const reactant = chem.svg("CC[C@@H](C)Br", 200, 140);
    const aligned = chem.svg("CC[C@H](C)C#N", 200, 140, "CC[C@@H](C)Br");
    const loose = chem.svg("CC[C@H](C)C#N", 200, 140);
    expect(angle(reactant, 0)).not.toBeNull();
    // The carbon skeleton points the same way in both drawings.
    for (const n of [0, 1]) expect(angle(aligned, n), `bond ${n}`).toBe(angle(reactant, n));
    expect(loose).not.toBeNull();
  });

  it("gives the right reason when one molecule holds a group twice", () => {
    expect(line(ask(["C=CCCC=C"], ["o3"]))).toMatch(/more than one place on this molecule/);
  });
});

describe("reagents the way students write them", () => {
  it("drops the counter-ion and reads a drawn salt as its anion", () => {
    expect(prepare(chem, SCAN_DATA, ["CCCCBr", "[Na+].[OH-]"]).molecules).toEqual([chem.canonical("CCCCBr"), "[OH-]"]);
    expect(prepare(chem, SCAN_DATA, ["[Na]O"]).molecules).toEqual(["[OH-]"]);
    expect(prepare(chem, SCAN_DATA, ["N#C[K]"]).molecules).toEqual(["[C-]#N"]);
    expect(prepare(chem, SCAN_DATA, ["CO[Na]"]).molecules).toEqual(["C[O-]"]);
    // An organolithium keeps its metal: there the metal is the reagent.
    expect(prepare(chem, SCAN_DATA, ["[Li]C"]).molecules).toEqual([chem.canonical("[Li]C")]);
    for (const feed of [["CCCCBr", "[Na+].[OH-]"], ["CCCCBr", "[Na]O"]]) expect(flats(ask(feed))).toEqual([flat("CCCCO")]);
    expect(flats(ask(["CCCCBr", "[Na+].[C-]#N"]))).toEqual([flat("CCCCC#N")]);
  });

  it("turns a drawn condition into a named one, and a named condition picks the reaction", () => {
    expect(prepare(chem, SCAN_DATA, ["CC(C)=O", "[Na+].[BH4-]"])).toMatchObject({ molecules: [chem.canonical("CC(C)=O")], tags: ["nabh4"] });
    expect(flats(ask(["CC(C)=O", "[BH4-]"]))).toEqual([flat("CC(C)O")]);
    // Each oxidant on a secondary, a primary and a benzylic alcohol.
    expect(flats(ask(["CCC(C)O"], ["pcc"]))).toEqual([flat("CCC(C)=O")]);
    expect(flats(ask(["CCC(C)O"], ["jones"]))).toEqual([flat("CCC(C)=O")]);
    expect(flats(ask(["CCCCO"], ["pcc"]))).toEqual([flat("CCCC=O")]);
    expect(flats(ask(["CCCCO"], ["jones"]))).toEqual([flat("CCCC(=O)O")]);
    expect(flats(ask(["OCc1ccccc1"], ["pcc"]))).toEqual([flat("O=Cc1ccccc1")]);
    expect(ask(["CC(C)(C)O"], ["pcc"]).kind).toBe("none");
    // A condition no reaction uses with these molecules is said plainly.
    const wrong = ask(["CCOC(C)=O"], ["nabh4"]);
    expect(wrong).toMatchObject({ kind: "unknown", reason: "condition" });
    expect(wrong.kind === "unknown" && wrong.line).toContain("NaBH4");
  });

  it("covers the staple reactions round 1 found missing", () => {
    const staples: [string[], string[], string[]][] = [
      [["CCOC(C)=O", "C[Mg]Br"], [], ["CC(C)(C)O"]],
      [["CCOC(C)=O"], ["lialh4"], ["CCO"]],
      [["C1=CCCCC1"], ["o3"], ["O=CCCCCC=O"]],
      [["CC=C(C)C"], ["o3"], ["CC(C)=O", "CC=O"]],
      [["Cc1ccccc1", "BrBr"], ["febr3"], ["Cc1ccc(Br)cc1", "Cc1ccccc1Br"]],
      [["COc1ccccc1", "CC(=O)Cl"], [], ["COc1ccc(C(C)=O)cc1"]],
      [["C=Cc1ccccc1", "BrBr"], [], ["BrCC(Br)c1ccccc1"]],
      [["C=CC=C", "C=C"], [], ["C1=CCCCC1"]],
      [["C=CC=C", "C=CC(=O)OC"], [], ["COC(=O)C1CC=CCC1"]],
      [["CC[O-]", "CCCCBr"], [], ["CCCCOCC"]],
      [["CCC(C)O", "Br"], [], ["CCC(C)Br"]],
      [["CCCCBr", "[I-]"], [], ["CCCCI"]],
      [["CC#CC"], ["h2pd"], ["CCCC"]],
      [["CC#CC"], ["lindlar"], ["CC=CC"]],
      [["C#CC", "O"], ["hgso4"], ["CC(C)=O"]],
      [["C#CC", "O"], ["bh3"], ["CCC=O"]],
      [["C#CC", "[NH2-]"], [], ["[C-]#CC"]],
      [["[C-]#C", "CCCCBr"], [], ["C#CCCCC"]],
    ];
    for (const [mols, tags, want] of staples) {
      const out = ask(mols, tags);
      expect(out.kind, mols.join(" + ")).toBe("product");
      expect(flats(out), mols.join(" + ")).toEqual(want.map(flat).sort());
    }
    // The geometry a rule decides is drawn: Lindlar gives the cis alkene, sodium in ammonia the trans.
    const cis = ask(["CCC#CC"], ["lindlar"]);
    expect(cis.kind === "product" && cis.candidate.products[0]!.smiles).toBe(chem.canonical("CC/C=C\\C"));
    const trans = ask(["CCC#CC"], ["na_nh3"]);
    expect(trans.kind === "product" && trans.candidate.products[0]!.smiles).toBe(chem.canonical("CC/C=C/C"));
  });

  it("refuses a ring E2 whose anti hydrogen depends on wedges it does not read", () => {
    const out = findCandidates(chem, SCAN_DATA, ["CC1CCC(C(C)C)C(Br)C1", "CC[O-]"]);
    expect(out.candidates.some((c) => c.name === "E2")).toBe(false);
    expect(out.refused).toMatch(/anti/);
  });

  it("says more than four molecules is too many, in words", () => {
    const out = react(chem, SCAN_DATA, ["C", "CC", "CCC", "CCCC", "CCCCC"]);
    expect(out).toMatchObject({ kind: "unknown", reason: "too-many" });
    expect(unknownLine("too-many")).toMatch(/at most 4/);
  });
});

describe("the generated data", () => {
  it("names only rules, groups and links that exist", () => {
    const groupIds = new Set(SCAN_DATA.groups.map((g) => g.id));
    for (const e of SCAN_DATA.entries) {
      const t = SCAN_DATA.templates[e.template];
      expect(t, e.template).toBeDefined();
      expect(e.feed.length).toBe(t!.fill.length);
      expect(e.groups.length).toBe(e.feed.length);
      for (const slot of e.groups) for (const g of slot) expect(groupIds.has(g), g).toBe(true);
      // At least one slot is always the student's own molecule.
      expect(t!.fill.some((f) => f === null)).toBe(true);
    }
    for (const link of Object.values(SCAN_DATA.links)) {
      expect(link.href).toMatch(/^#\/app\//);
      expect(["arrows", "drill"]).toContain(link.kind);
    }
    const tags = new Set(SCAN_DATA.reagents.filter((r) => r.smiles === null).map((r) => r.id));
    for (const e of SCAN_DATA.entries) for (const t of [...e.tags, ...e.also]) expect(tags.has(t), `${e.rxn} ${t}`).toBe(true);
  });

  it("reads the functional groups the catalogue names", () => {
    expect([...groupsOf(chem, SCAN_DATA, "CC(=O)c1ccccc1")].sort()).toEqual(["arene", "aryl_ketone", "ketone"]);
    expect([...groupsOf(chem, SCAN_DATA, "CCCC")]).toEqual([]);
  });

  it("draws a molecule as SVG with no formula text for carbon chains", () => {
    const svg = chem.svg("CCC(C)O", 220, 160)!;
    expect(svg).toContain("<svg");
    expect(svg).not.toMatch(/CH3|H3C/);
  });
});
