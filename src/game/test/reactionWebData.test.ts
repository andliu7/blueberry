/**
 * The reaction web's generated data: every edge joins two real groups, every
 * drawing is there, every link an edge offers lands on something the app
 * really has, and no line a student reads carries the catalogue's own
 * bookkeeping (row numbers, dispute numbers).
 */
import { describe, expect, it } from "vitest";

import { parseHash } from "../app/routes";
import { drillUnits } from "../cards/drill/units";
import { REACTION_TYPES } from "../cards/wheel";
import { MECHANISM_INDEX_U0 } from "../sandbox/mechanisms/u0.index.generated";
import { WEB_EDGES, WEB_FACTS, WEB_MOLS, WEB_NODES, WEB_REGIONS, WEB_UNITS } from "../sandbox/web/reactionWeb.generated";
import { FAMILIES, hrefForOpen, trainerParam } from "../sandbox/web/webModel";
import { findQuestion } from "../tabs/trainer/engine/question";

const nodeIds = new Set(WEB_NODES.map((n) => n.id));
const opens = WEB_EDGES.flatMap((edge) => edge.opens.map((open) => ({ edge: edge.key, open })));

describe("reaction web data", () => {
  it("holds the whole catalogue", () => {
    expect(WEB_NODES).toHaveLength(WEB_FACTS.nodes);
    expect(WEB_EDGES).toHaveLength(WEB_FACTS.edges);
    expect(WEB_NODES.length).toBe(59);
    expect(WEB_EDGES.length).toBe(205);
  });

  it("derived the product again wherever the catalogue holds the rule", () => {
    expect(WEB_FACTS.rederived + WEB_FACTS.notRederived.length).toBe(WEB_EDGES.length);
    expect(WEB_FACTS.rederived).toBeGreaterThanOrEqual(182);
    // The rest are variant edges, never a row's own example.
    const kinds = new Set(WEB_FACTS.notRederived.map((key) => WEB_EDGES.find((e) => e.key === key)!.kind));
    expect(kinds.has("main")).toBe(false);
  });

  it("every edge joins two known groups, with a unique key", () => {
    expect(new Set(WEB_EDGES.map((e) => e.key)).size).toBe(WEB_EDGES.length);
    for (const edge of WEB_EDGES) {
      expect(nodeIds.has(edge.from), edge.key).toBe(true);
      expect(nodeIds.has(edge.to), edge.key).toBe(true);
      expect(edge.key).toBe(`${edge.reaction}~${edge.from}~${edge.to}`);
    }
  });

  it("every node sits in a region or is an intermediate, and its parents exist", () => {
    const regions = new Set(WEB_REGIONS.map((r) => r.id));
    for (const node of WEB_NODES) {
      expect(regions.has(node.region) || node.region === "intermediate", node.id).toBe(true);
      for (const parent of node.isA) expect(nodeIds.has(parent), `${node.id} is a ${parent}`).toBe(true);
    }
  });

  it("every structure is drawn: nodes, reactants and products", () => {
    const drawn = (index: number) => {
      const mol = WEB_MOLS[index];
      return mol !== undefined && mol.w > 0 && mol.h > 0 && (mol.b !== "" || mol.t.length > 0);
    };
    for (const node of WEB_NODES) expect(drawn(node.mol), node.id).toBe(true);
    for (const edge of WEB_EDGES) {
      expect(edge.reactants.length, edge.key).toBeGreaterThan(0);
      expect(edge.products.length, edge.key).toBeGreaterThan(0);
      for (const [mol, count] of [...edge.reactants, ...edge.products, ...edge.fails.flatMap((f) => f.reactants)]) {
        expect(drawn(mol), edge.key).toBe(true);
        expect(count).toBeGreaterThan(0);
      }
    }
  });

  it("every edge has a reagent line, a short label, a known family and a named unit", () => {
    const families = new Set(FAMILIES.map((f) => f.id));
    const units = new Set(WEB_UNITS.map((u) => u.id));
    for (const edge of WEB_EDGES) {
      expect(edge.reagents.trim(), edge.key).not.toBe("");
      expect(edge.short.trim(), edge.key).not.toBe("");
      // The label has to fit on a road on a phone.
      expect(edge.short.length, edge.key).toBeLessThanOrEqual(24);
      expect(families.has(edge.family), edge.key).toBe(true);
      expect(units.has(edge.unit), edge.key).toBe(true);
    }
  });

  it("no student line carries a row number, a dispute number or the build's own shorthand", () => {
    // "as 7.1 or 7.7" is a row reference; "pH 4 to 5" and "-78 C" are not.
    const jargon = /\brow\b|\bD\d+\b|\bsee \d|(?<![\w.,-])(?:\d{1,2}|X)\.\d{1,2}(?![\w%])|\bstage\b|this example|failure case|read backwards|no arrows|\d degree|the same reaction|course outline/;
    for (const unit of WEB_UNITS) expect(jargon.test(unit.label), unit.label).toBe(false);
    for (const edge of WEB_EDGES) {
      const lines = [edge.name, edge.variant, edge.reagents, edge.short, ...edge.notes, ...edge.fails.flatMap((f) => [f.label, f.instead]), ...edge.opens.flatMap((o) => [o.instead ?? "", o.covers ?? ""])];
      for (const line of lines) expect(jargon.test(line), `${edge.key}: ${line}`).toBe(false);
    }
  });
});

describe("reaction web chemistry on the cards", () => {
  const edge = (key: string) => WEB_EDGES.find((e) => e.key === key)!;
  const draws = (e: (typeof WEB_EDGES)[number], mol: number) => [...e.reactants, ...e.products].some(([m]) => m === mol);
  const namesH2 = (line: string) => /(?<![A-Za-z0-9])H2(?![A-Za-z0-9])|H2\//.test(line);

  it("H2 is drawn only where the reagent line names hydrogen", () => {
    expect(WEB_FACTS.h2).toBeGreaterThanOrEqual(0);
    const withH2 = WEB_EDGES.filter((e) => draws(e, WEB_FACTS.h2));
    expect(withH2.length).toBeGreaterThan(0);
    for (const e of withH2) expect(namesH2(e.reagents) || e.notes.some(namesH2), `${e.key}: ${e.reagents}`).toBe(true);
    // The catalogue's formal hydrogen is off every oxidation and every hydride reduction the critic listed.
    for (const key of ["5.9~alcohol~aldehyde", "5.10~alcohol~carboxylic_acid", "5.11~alcohol~ketone", "5.22~diol~aldehyde", "7.22~aldehyde~carboxylic_acid", "11.6~phenol~quinone", "7.7~ketone~alcohol", "7.20~ketone~alcohol", "8.18~ester~alcohol", "8.19~amide~amine", "8.24~nitrile~amine", "10.6~nitrile~amine", "X.6~carboxylic_acid~alcohol", "8.20~ester~aldehyde", "X.7~nitrile~aldehyde", "10.3~ketone~amine", "3.14~arene~cyclohexadiene"]) {
      expect(draws(edge(key), WEB_FACTS.h2), key).toBe(false);
      expect(WEB_FACTS.notDrawn[key]?.some((what) => what.startsWith("H2")), key).toBe(true);
      expect(edge(key).notes, key).toContain("By-products are not drawn.");
    }
  });

  it("HOOH is never drawn for OsO4", () => {
    expect(WEB_FACTS.peroxide).toBe(-1);
    expect(WEB_FACTS.notDrawn["5.21~alkene~diol"]).toContain("HOOH (reactant)");
    expect(edge("5.21~alkene~diol").reactants).toHaveLength(1);
  });

  it("workup water is never drawn beside an organometallic", () => {
    for (const key of ["7.1~ketone~alcohol", "7.3~ketone~alcohol", "7.6~organometallic~carboxylic_acid", "8.21~ester~alcohol", "8.23~nitrile~ketone", "9.17~enone~ketone", "9.18~enone~alcohol", "X.10~epoxide~alcohol", "X.14~acyl_chloride~alcohol"]) {
      expect(edge(key).reactants.some(([m]) => m === WEB_FACTS.water), key).toBe(false);
      expect(WEB_FACTS.notDrawn[key], key).toContain("water (reactant)");
    }
    // Water that is the reagent stays: SN1 with water, acid hydrolysis of an ester.
    expect(edge("0.2~alkyl_halide~alcohol").reactants.some(([m]) => m === WEB_FACTS.water)).toBe(true);
    expect(edge("8.12~ester~carboxylic_acid").reactants.some(([m]) => m === WEB_FACTS.water)).toBe(true);
  });

  it("a card never loses its starting material or its product to the trimming", () => {
    for (const key of Object.keys(WEB_FACTS.notDrawn)) {
      expect(edge(key).reactants.length, key).toBeGreaterThan(0);
      expect(edge(key).products.length, key).toBeGreaterThan(0);
    }
  });

  it("the face-attack card names a reagent, not a catalogue row", () => {
    expect(edge("7.20~ketone~alcohol").reagents).toBe(edge("7.7~ketone~alcohol").reagents);
    expect(edge("7.20~ketone~alcohol").reagents).toContain("NaBH4");
  });

  it("stage edges carry their own class, not their row's", () => {
    expect(edge("10.8~amine~ammonium").family).toBe("substitution");
    expect(edge("10.13~acyl_chloride~acyl_azide").family).toBe("substitution");
    expect(edge("7.21~thioacetal~alkane").family).toBe("redox");
    expect(edge("10.5~alkyl_azide~amine").family).toBe("redox");
    expect(edge("9.6~beta_hydroxy_carbonyl~enone").family).toBe("elimination");
    // The rows themselves keep theirs.
    expect(edge("10.8~ammonium~alkene").family).toBe("elimination");
    expect(edge("10.13~acyl_azide~amine").family).toBe("rearrangement");
  });

  it("a long reagent line is short on the arrow and whole in the notes", () => {
    const pyrrole = edge("3.8~heteroarene~aryl_halide");
    expect(pyrrole.reagents.length).toBeLessThan(30);
    expect(pyrrole.notes.some((n) => n.startsWith("Conditions: Pyrrole"))).toBe(true);
    for (const e of WEB_EDGES) expect(e.reagents.length, e.key).toBeLessThanOrEqual(64);
  });

  it("a sandbox mechanism that runs on the edge's own example is marked", () => {
    const same = WEB_EDGES.flatMap((e) => e.opens.filter((o) => o.same === true).map((o) => `${e.key} -> ${o.id}`));
    expect(same).toContain("0.1~alkyl_halide~nitrile -> sn2-2-bromobutane-cyanide");
    expect(same.length).toBeGreaterThanOrEqual(4);
  });
});

describe("reaction web links", () => {
  it("a sandbox link names a mechanism the sandbox has", () => {
    const ids = new Set(MECHANISM_INDEX_U0.map((row) => row.id));
    const sandbox = opens.filter(({ open }) => open.kind === "sandbox");
    expect(sandbox.length).toBeGreaterThan(0);
    for (const { edge, open } of sandbox) {
      expect(ids.has(open.id), `${edge} -> ${open.id}`).toBe(true);
      expect(parseHash(hrefForOpen(open))).toEqual({ kind: "sandbox", mode: "mechanism", id: open.id });
    }
  });

  it("a trainer link names a question the trainer has, under the parameter the trainer reads", () => {
    const trainer = opens.filter(({ open }) => open.kind === "trainer");
    expect(trainer.length).toBeGreaterThan(0);
    for (const { edge, open } of trainer) {
      expect(findQuestion({ kind: trainerParam(open.id), id: open.id }), `${edge} -> ${open.id}`).not.toBeNull();
      expect(hrefForOpen(open)).toBe(`#/app/trainer?${trainerParam(open.id)}=${open.id}`);
    }
  });

  it("a wheel link names a built group and a reaction on its wheel", { timeout: 30_000 }, async () => {
    const wheel = opens.filter(({ open }) => open.kind === "wheel");
    expect(wheel.length).toBeGreaterThan(0);
    for (const { edge, open } of wheel) {
      const type = REACTION_TYPES.find((t) => t.id === open.group);
      expect(type, `${edge} -> ${open.group}`).toBeDefined();
      if (type === undefined || type.view !== "wheel") continue;
      const group = await type.load();
      expect(group.reactions.some((r) => r.id === open.id), `${edge} -> ${open.group}/${open.id}`).toBe(true);
      expect(hrefForOpen(open)).toBe(`#/app/cards/wheel/${open.group}/${open.id}`);
    }
  });

  it("a drill link names a unit that has a drill", () => {
    const units = new Set(drillUnits().map((u) => u.unit));
    const drill = opens.filter(({ open }) => open.kind === "drill");
    expect(drill.length).toBeGreaterThan(0);
    for (const { edge, open } of drill) {
      expect(units.has(open.unit ?? ""), `${edge} -> ${open.unit}`).toBe(true);
      expect(hrefForOpen(open)).toBe(`#/app/cards/drill/${open.unit}`);
    }
  });
});
