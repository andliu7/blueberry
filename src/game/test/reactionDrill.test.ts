/**
 * The per-unit reaction drill (gauntlet 1 Dec 2026, piece F).
 *
 * What these pin:
 *   1. Each family's template is licensed by a pin the build script checked
 *      with RDKit: its curriculum row in src/data/reactions.ts (the row's own
 *      reactant in, the row's product out), or for Orgo I review the sandbox's
 *      generated pair. Here we check the pin still names the row as it is now,
 *      so a curriculum edit that the drill was not regenerated for fails.
 *   2. Data integrity: every item has three wrong choices that differ from each
 *      other and from every accepted answer by InChI; levels are derived and in
 *      range; racemic sets are mirror pairs; no dangling molecule ids.
 *   3. A sample of generated products, by canonical SMILES (the script's own
 *      output, pinned so a template change shows up here).
 *   4. The model: picking, the ladder, grading a pick and a drawing.
 *   5. The route, the title row, and which units show a drill.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";

import { REACTIONS } from "../../data/reactions";
import { labelForRoute } from "../../lib/useDocumentTitle";
import { hrefForDrill, parseDrillRoute, parseHash } from "../app/routes";
import {
  climb,
  gradeDraw,
  gradePick,
  hydrate,
  inBank,
  optionsFor,
  pickNext,
  seeded,
  START_LADDER,
  stereoLine,
  tallyAfter,
  EMPTY_TALLY,
  topLevel,
  VERDICT_WORDS,
  whyWrong,
  type DrillItem,
  type DrillUnit,
} from "../cards/drill/drill";
import { drillUnits, hasDrill } from "../cards/drill/units";
import type { DrillUnitData } from "../cards/drill/types";
import { REACTION_TABLE } from "../sandbox/reactions.generated";
import { SectionShelf } from "../tabs/cards/SectionDecks";

const UNITS = ["u0", "u1", "u3", "u5", "u7", "u8", "u9", "u10", "u12", "u13"] as const;
const raw = new Map<string, DrillUnitData>();
const units = new Map<string, DrillUnit>();

beforeAll(async () => {
  for (const u of UNITS) {
    const mod = (await import(`../cards/drill/${u}.generated.ts`)) as { DRILL: DrillUnitData };
    raw.set(u, mod.DRILL);
    units.set(u, hydrate(mod.DRILL));
  }
});

const item = (unit: string, id: string): DrillItem => {
  const it = units.get(unit)!.items.find((x) => x.id === id);
  if (it === undefined) throw new Error(`no item ${id}`);
  return it;
};

describe("reaction drill: template licences", () => {
  it("every family carries a pin", () => {
    for (const u of UNITS) {
      const d = raw.get(u)!;
      expect(d.pins.map((p) => p.family).sort(), u).toEqual(d.families.map((f) => f.id).sort());
    }
  });

  it("each curriculum pin names its reactions.ts row as the row stands today", () => {
    for (const u of UNITS) {
      for (const pin of raw.get(u)!.pins) {
        if (pin.kind !== "curriculum") continue;
        const row = REACTIONS.find((r) => r.id === pin.row);
        expect(row, pin.row).toBeDefined();
        expect(row!.product, pin.row).toBe(pin.product);
        // The template ran on a reactant of the row (or, for the malonic ester synthesis, the alkyl halide its stage names).
        const inputs = [...row!.reactants, ...row!.stages.flatMap((s) => s.reagents)];
        expect(inputs, pin.row).toContain(pin.reactant);
      }
    }
  });

  it("each Orgo I review pin matches the sandbox's own generated pair, and the drill item on that substrate agrees", () => {
    const species = new Map(REACTION_TABLE.species.map((s) => [s.id, s]));
    for (const pin of raw.get("u0")!.pins) {
      expect(pin.kind).toBe("sandbox");
      if (pin.kind !== "sandbox") continue;
      const pair = REACTION_TABLE.pairs.find((p) => p.id === pin.pair)!;
      expect(pair, pin.pair).toBeDefined();
      const main = pair.outcomes.find((o) => o.main)!;
      expect(main.products.map((p) => species.get(p.species)!.inchi).sort()).toEqual([...pin.inchi].sort());
      const subInchi = species.get(REACTION_TABLE.substrates.find((s) => s.id === pair.substrate)!.species)!.inchi;
      const twin = units.get("u0")!.items.find((it) => it.family === pin.family && it.substrate.inchi === subInchi);
      if (twin !== undefined) expect(twin.products.map((p) => p.inchi).sort(), pin.pair).toEqual([...pin.inchi].sort());
    }
  });
});

describe("reaction drill: data integrity", () => {
  it("every family has at least four items, and its count is right", () => {
    for (const u of UNITS) {
      const d = units.get(u)!;
      for (const f of d.families) {
        const n = d.items.filter((it) => it.family === f.id).length;
        expect(n, `${u} ${f.id}`).toBeGreaterThanOrEqual(4);
        expect(f.count, `${u} ${f.id}`).toBe(n);
      }
    }
  });

  it("ids are unique and every molecule id resolves", () => {
    for (const u of UNITS) {
      const ids = units.get(u)!.items.map((it) => it.id);
      expect(new Set(ids).size, u).toBe(ids.length);
      expect(() => hydrate(raw.get(u)!)).not.toThrow();
    }
  });

  it("three wrong choices, distinct from each other and from every accepted answer by InChI", () => {
    for (const u of UNITS) {
      for (const it of units.get(u)!.items) {
        expect(it.distractors, it.id).toHaveLength(3);
        const answers = new Set(it.products.map((p) => p.inchi));
        const wrong = it.distractors.map((d) => d.species.inchi);
        expect(new Set(wrong).size, it.id).toBe(3);
        for (const w of wrong) expect(answers.has(w), it.id).toBe(false);
        expect(answers.has(it.substrate.inchi), it.id).toBe(false);
      }
    }
  });

  it("levels are 1 to 3, and a tier 3 family's items are all level 3", () => {
    for (const u of UNITS) {
      const d = raw.get(u)!;
      for (const it of d.items) {
        expect([1, 2, 3]).toContain(it.level);
        const fam = d.families.find((f) => f.id === it.family)!;
        if (fam.tier >= 3) expect(it.level, it.id).toBe(3);
      }
    }
  });

  it("a racemic answer is a mirror pair; a single-hand answer has a mirror; a meso answer has none", () => {
    for (const u of UNITS) {
      for (const it of units.get(u)!.items) {
        if (it.stereo === "racemic") {
          expect(it.products, it.id).toHaveLength(2);
          expect(it.products[0]!.mirrorInchi, it.id).toBe(it.products[1]!.inchi);
        }
        if (it.stereo === "single") expect(it.products[0]!.mirrorInchi, it.id).not.toBeNull();
        if (it.stereo === "meso") expect(it.products[0]!.mirrorInchi, it.id).toBeNull();
      }
    }
  });

  it("no SMILES is student text: names and reagents carry none", () => {
    for (const u of UNITS) {
      for (const it of units.get(u)!.items) {
        expect(it.substrateName, it.id).not.toMatch(/[=#[\]()]{2,}|^[A-Z][a-z]?[=@]/);
        for (const r of it.reagents) expect(r).not.toMatch(/\[[A-Za-z]+[+-]\]/);
      }
    }
  });
});

describe("reaction drill: generated products (RDKit's output, pinned)", () => {
  const smiles = (it: DrillItem) => it.products.map((p) => p.smiles);
  it("EAS: toluene goes ortho and para (para drawn first), benzaldehyde goes meta", () => {
    const tol = item("u3", "u3:eas-bromination:toluene");
    expect(smiles(tol)).toEqual(["Cc1ccc(Br)cc1", "Cc1ccccc1Br"]);
    expect(tol.distractors.find((d) => d.why === "otherRegio")!.species.smiles).toBe("Cc1cccc(Br)c1");
    expect(smiles(item("u3", "u3:eas-bromination:benzaldehyde"))).toEqual(["O=Cc1cccc(Br)c1"]);
  });

  it("PBr3 turns a stereocenter inside out: (R)-2-butanol gives (S)-2-bromobutane, and the (R) bromide is the wrong-hand choice", () => {
    const it = item("u5", "u5:alcohol-pbr3:r-2-butanol");
    expect(it.substrate.hands.map((h) => h.label)).toEqual(["R"]);
    expect(it.stereo).toBe("single");
    expect(it.products[0]!.hands.map((h) => h.label)).toEqual(["S"]);
    const wrongHand = it.distractors.find((d) => d.why === "otherStereo")!;
    expect(wrongHand.species.hands.map((h) => h.label)).toEqual(["R"]);
  });

  it("mCPBA keeps cis cis: cis-2-butene gives the meso epoxide, trans-2-butene the racemic trans pair", () => {
    expect(item("u5", "u5:epoxidation-mcpba:cis-2-butene").stereo).toBe("meso");
    expect(item("u5", "u5:epoxidation-mcpba:trans-2-butene").stereo).toBe("racemic");
  });

  it("Br2 adds anti on a ring, and the cis dibromide is the wrong-3-D choice", () => {
    const it = item("u0", "u0:sandbox:x2:cyclohexene");
    expect(it.stereo).toBe("racemic");
    expect(it.distractors.some((d) => d.why === "otherStereo")).toBe(true);
  });

  it("Zaitsev: 2-methyl-2-butanol dehydrates to 2-methyl-2-butene, with 2-methyl-1-butene as the minor product", () => {
    const it = item("u5", "u5:alcohol-dehydration:2-methyl-2-butanol");
    expect(smiles(it)).toEqual(["CC=C(C)C"]);
    expect(it.minor.map((m) => m.smiles)).toEqual(["C=C(C)CC"]);
  });

  it("base opens an epoxide at the less crowded carbon; the acid-side product is the other-site choice", () => {
    const it = item("u5", "u5:epoxide-opening-base:2-2-dimethyloxirane");
    expect(smiles(it)).toEqual(["COCC(C)(C)O"]);
    expect(it.distractors.find((d) => d.why === "otherRegio")!.species.smiles).toBe("COC(C)(C)CO");
  });

  it("HBr on a tert-butyl ether: tert-butyl bromide and ethanol, both drawn", () => {
    expect(smiles(item("u5", "u5:ether-cleavage:tert-butyl-ethyl-ether"))).toEqual(["CC(C)(C)Br.CCO"]);
  });

  it("warm HBr on butadiene: the 1,4 product, with the 1,2 product as the minor one", () => {
    const it = item("u1", "u1:diene-1-4-addition:1-3-butadiene");
    expect(smiles(it)).toEqual(["CC=CCBr"]);
    expect(it.minor.map((m) => m.smiles)).toEqual(["C=CC(C)Br"]);
  });

  it("Diels-Alder keeps the dienophile's cis: dimethyl maleate gives the meso ring", () => {
    expect(item("u1", "u1:diels-alder:1-3-butadiene-dimethyl-maleate").stereo).toBe("meso");
  });
});

describe("reaction drill: the model", () => {
  it("two right in a row climbs a level; a miss drops one; the top level held twice is got it", () => {
    let l = climb(START_LADDER, true, 3);
    expect(l.level).toBe(1);
    l = climb(l, true, 3);
    expect(l.level).toBe(2);
    l = climb(l, false, 3);
    expect(l).toEqual({ level: 1, streak: 0, gotIt: false });
    let top = { level: 2 as const, streak: 0, gotIt: false };
    top = climb(top, true, 2) as typeof top;
    expect(top.gotIt).toBe(false);
    expect(climb(top, true, 2).gotIt).toBe(true);
  });

  it("the next item is unseen at the ladder's level, never the one just shown, and falls back a level when none is left", () => {
    const d = units.get("u7")!;
    const rand = seeded(7);
    const at2 = pickNext(d.items, { level: 2, streak: 0, gotIt: false }, new Set(), null, rand)!;
    expect(at2.level).toBe(2);
    const onlyOne = d.items.filter((it) => it.level === 3).slice(0, 1);
    const pool = [...onlyOne, ...d.items.filter((it) => it.level === 2).slice(0, 2)];
    const next = pickNext(pool, { level: 3, streak: 0, gotIt: false }, new Set([onlyOne[0]!.id]), null, rand)!;
    expect(next.level).toBe(2);
    expect(pickNext(pool, START_LADDER, new Set(), pool[0]!.id, rand)!.id).not.toBe(pool[0]!.id);
    expect(topLevel(pool)).toBe(3);
  });

  it("interleaves: the next problem is a different reaction type while the bank has another, and the same type when it has only one", () => {
    const d = units.get("u7")!;
    const rand = seeded(11);
    for (const last of d.items) {
      const n = pickNext(d.items, START_LADDER, new Set(), last.id, rand)!;
      expect(n.family, last.id).not.toBe(last.family);
    }
    const one = d.items.filter((it) => it.family === "imine-formation");
    const n = pickNext(one, START_LADDER, new Set(), one[0]!.id, rand)!;
    expect(n.family).toBe("imine-formation");
    expect(n.id).not.toBe(one[0]!.id);
  });

  it("the bank filters by family, and an empty bank gives nothing to draw", () => {
    const d = units.get("u8")!;
    const off = new Set(d.families.slice(1).map((f) => f.id));
    expect(new Set(inBank(d, off).map((it) => it.family))).toEqual(new Set([d.families[0]!.id]));
    expect(pickNext(inBank(d, new Set(d.families.map((f) => f.id))), START_LADDER, new Set(), null, Math.random)).toBeNull();
  });

  it("four choices, one of them the answer, in an order that does not change between renders", () => {
    for (const it of units.get("u5")!.items) {
      const a = optionsFor(it);
      expect(a).toHaveLength(4);
      expect(a.filter((o) => o.why === null)).toHaveLength(1);
      expect(optionsFor(it).map((o) => o.key)).toEqual(a.map((o) => o.key));
    }
  });

  it("a pick is graded by id: the answer is right, the minor is minor, the wrong hand is mirror", () => {
    const pbr3 = item("u5", "u5:alcohol-pbr3:r-2-butanol");
    expect(gradePick(pbr3, pbr3.products[0]!.id)).toBe("right");
    expect(gradePick(pbr3, pbr3.distractors.find((d) => d.why === "otherStereo")!.species.id)).toBe("mirror");
    const dehy = item("u5", "u5:alcohol-dehydration:2-methyl-2-butanol");
    expect(gradePick(dehy, dehy.minor[0]!.id)).toBe("minor");
    expect(gradePick(dehy, dehy.substrate.id)).toBe("wrong");
  });

  it("a drawing is graded by InChI with the sandbox's rules", () => {
    const pbr3 = item("u5", "u5:alcohol-pbr3:r-2-butanol");
    expect(gradeDraw(pbr3, pbr3.products[0]!.inchi)).toBe("right");
    expect(gradeDraw(pbr3, pbr3.products[0]!.mirrorInchi!)).toBe("mirror");
    expect(gradeDraw(pbr3, pbr3.products[0]!.inchi.replace(/\/[tmsb][^/]*/g, ""))).toBe("rightFlat");
    const race = item("u0", "u0:sandbox:hx:1-butene");
    expect(gradeDraw(race, race.products[1]!.inchi)).toBe("right");
    expect(gradeDraw(race, race.products[0]!.inchi.replace(/\/[tmsb][^/]*/g, ""))).toBe("right");
    const dehy = item("u5", "u5:alcohol-dehydration:2-methyl-2-butanol");
    expect(gradeDraw(dehy, dehy.minor[0]!.inchi)).toBe("minor");
    expect(gradeDraw(dehy, dehy.substrate.inchi)).toBe("wrong");
  });

  it("the tally counts first answers and the streak", () => {
    let t = tallyAfter(EMPTY_TALLY, true);
    t = tallyAfter(t, true);
    t = tallyAfter(t, false);
    expect(t).toEqual({ tried: 3, right: 2, streak: 0, best: 2 });
  });

  it("student words follow the text rules: no em dash, no semicolon, short sentences", () => {
    const lines: string[] = [...Object.values(VERDICT_WORDS)];
    for (const u of UNITS) {
      const d = units.get(u)!;
      for (const f of d.families) lines.push(f.how);
      for (const it of d.items) {
        const s = stereoLine(it);
        if (s !== null) lines.push(s);
        for (const x of it.distractors) lines.push(whyWrong(it, x.why, x.from));
      }
    }
    for (const line of lines) {
      expect(line).not.toMatch(/[—;]/);
      for (const sentence of line.split(/(?<=[.!?])\s+/)) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(20);
    }
  });
});

describe("reaction drill: where it lives", () => {
  it("#/app/cards/drill/<unit> is the Cards tab, and its title row exists", () => {
    const route = parseHash(hrefForDrill("u7"));
    expect(route.kind === "tab" && route.tab).toBe("cards");
    expect(parseDrillRoute(route.kind === "tab" ? route.rest : [])).toBe("u7");
    expect(parseDrillRoute(["drill"])).toBeNull();
    expect(parseDrillRoute(["section", "u7", "1"])).toBeNull();
    expect(labelForRoute("app/cards/drill/u7")).toBe("Reaction drill");
  });

  it("the Cards shelf links every drill unit, once, and no unit without one", () => {
    const html = renderToStaticMarkup(createElement(SectionShelf));
    for (const u of UNITS) expect(html.split(`href="${hrefForDrill(u)}"`).length - 1, u).toBe(1);
    for (const u of ["u2", "u4", "u6"]) expect(html, u).not.toContain(`href="${hrefForDrill(u)}"`);
  });

  it("units with no reaction rows (aromaticity, SNAr, spectroscopy) show no drill; the rest do", () => {
    for (const u of ["u2", "u4", "u6"]) expect(hasDrill(u), u).toBe(false);
    for (const u of UNITS) expect(hasDrill(u), u).toBe(true);
    expect(drillUnits().map((d) => d.unit).sort()).toEqual([...UNITS].sort());
  });
});
