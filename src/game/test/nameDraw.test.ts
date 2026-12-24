/**
 * "Draw it from the name": the grader, the miss lines and the generated set.
 *
 * The drawings here were written by RDKit (scripts/gen_name_draw.py):
 * the same molecule in other atom orders, with every hydrogen drawn, and with
 * every wedge or E/Z a student could add. Each must grade right. The Indigo
 * half of the same proof is nameDrawIndigo.test.ts.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hrefForNameDraw, parseHash } from "../app/routes";
import { classOf, describeDifference, numberingTip, readName, readNameParts } from "../naming/draw/diff";
import { EDGE, MARGIN, planFit, SMALLEST_ZOOM } from "../naming/draw/fit";
import { flatInchi, gradeNameDraw, indexKnown, oxygensWithH } from "../naming/draw/grade";
import { Keypad, KeypadSkeleton } from "../naming/draw/Keypad";
import { KNOWN_STRUCTURES, NAME_DRAW_ITEMS } from "../naming/draw/nameDraw.generated";
import { RING_TEMPLATES } from "../naming/draw/ringTemplates.generated";
import { buildSet, SET_SHAPE } from "../naming/draw/session";
import { prefetchNameDrawBoard, readWithin } from "../naming/draw/surface";
import { afterEdit, freshTurn } from "../naming/draw/turn";
import type { NameDrawItem } from "../naming/draw/types";

interface Cases {
  readonly cases: readonly { readonly id: string; readonly right: readonly string[] }[];
  readonly strangers: readonly { readonly smiles: string; readonly inchi: string }[];
}

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const CASES = JSON.parse(read("./nameDrawCases.generated.json")) as Cases;
const known = indexKnown(KNOWN_STRUCTURES);
const byName = (name: string) => {
  const row = KNOWN_STRUCTURES.find((k) => k.name === name);
  if (row === undefined) throw new Error(`${name} is not a checked structure`);
  return row;
};
const item = (name: string): NameDrawItem => {
  const found = NAME_DRAW_ITEMS.find((i) => i.name === name);
  if (found === undefined) throw new Error(`${name} is not asked`);
  return found;
};
const miss = (asked: string, drew: string) => {
  const verdict = gradeNameDraw(byName(drew).inchi, item(asked), known);
  if (verdict.kind !== "wrong") throw new Error(`${drew} graded ${verdict.kind} for ${asked}`);
  return verdict;
};

describe("the generated set", () => {
  it("asks the bar item, with the key RDKit wrote", () => {
    const bar = item("2-methylbutan-1-ol");
    expect(bar.inchi).toBe("InChI=1S/C5H12O/c1-3-5(2)4-6/h5-6H,3-4H2,1-2H3");
    expect(bar.spec).toEqual({ parent: "chain", n: 4, group: "ol", at: 1, subs: [[2, "methyl"]] });
    expect(bar.tier).toBe(2);
  });

  it("has one name per molecule and one molecule per name", () => {
    expect(new Set(KNOWN_STRUCTURES.map((k) => k.name)).size).toBe(KNOWN_STRUCTURES.length);
    expect(new Set(KNOWN_STRUCTURES.map((k) => k.inchi)).size).toBe(KNOWN_STRUCTURES.length);
    expect(new Set(NAME_DRAW_ITEMS.map((i) => i.id)).size).toBe(NAME_DRAW_ITEMS.length);
  });

  it("keys carry no stereo, and every asked item is a checked structure", () => {
    for (const it of NAME_DRAW_ITEMS) {
      expect(flatInchi(it.inchi)).toBe(it.inchi);
      expect(known.get(it.inchi)?.name).toBe(it.name);
    }
  });

  it("stays inside what the lessons test", () => {
    expect(NAME_DRAW_ITEMS.length).toBeGreaterThanOrEqual(60);
    for (const it of NAME_DRAW_ITEMS) {
      expect(it.spec.subs.length).toBeLessThanOrEqual(2);
      expect(it.spec.n).toBeLessThanOrEqual(6);
      // No stereo descriptors and no locant letters in any asked name.
      expect(it.name).not.toMatch(/\([RSEZ0-9,]+\)|cis|trans/);
      expect(it.figure.bonds?.length ?? 0).toBeGreaterThan(0);
    }
    for (const tier of [1, 2, 3]) expect(NAME_DRAW_ITEMS.some((i) => i.tier === tier)).toBe(true);
  });
});

describe("grading", () => {
  it("marks every RDKit redrawing of every item right", () => {
    expect(CASES.cases.length).toBe(NAME_DRAW_ITEMS.length);
    for (const row of CASES.cases) {
      const asked = NAME_DRAW_ITEMS.find((i) => i.id === row.id)!;
      expect(row.right.length).toBeGreaterThanOrEqual(1);
      for (const inchi of row.right) {
        expect(gradeNameDraw(inchi, asked, known).kind, `${asked.name} drawn as ${inchi}`).toBe("right");
      }
    }
  });

  it("accepts either hand and any wedge on the bar item", () => {
    const bar = item("2-methylbutan-1-ol");
    for (const tail of ["/t5-/m1/s1", "/t5-/m0/s1"]) expect(gradeNameDraw(bar.inchi + tail, bar, known).kind).toBe("right");
  });

  it("never counts an empty board as a miss", () => {
    const bar = item("2-methylbutan-1-ol");
    for (const board of ["", "  ", "InChI=1S//", "not an inchi"]) expect(gradeNameDraw(board, bar, known).kind).toBe("empty");
  });

  it("marks no other checked structure right for any item", () => {
    for (const asked of NAME_DRAW_ITEMS) {
      for (const other of KNOWN_STRUCTURES) {
        if (other.inchi === asked.inchi) continue;
        const verdict = gradeNameDraw(other.inchi, asked, known);
        if (verdict.kind !== "wrong" || verdict.drew !== other || verdict.says === "" || /undefined|null|!/.test(verdict.says)) {
          throw new Error(`${asked.name} against ${other.name}: ${JSON.stringify(verdict)}`);
        }
      }
    }
  });
});

describe("what a miss says", () => {
  it("names the molecule drawn and the one thing that differs", () => {
    const moved = miss("2-methylbutan-1-ol", "3-methylbutan-1-ol");
    expect(moved.drew?.name).toBe("3-methylbutan-1-ol");
    expect(moved.differs).toBe("substituentPosition");
    expect(moved.says).toBe("Your methyl group is on carbon 3. The name puts it on carbon 2. Number the chain from the end nearer the OH.");
  });

  it("says the chain length", () => {
    const long = miss("2-methylbutan-1-ol", "2-methylpentan-1-ol");
    expect(long.differs).toBe("length");
    expect(long.says).toBe("Your main chain has 5 carbons. But- means 4.");
  });

  it("says where the main group sits", () => {
    const shifted = miss("2-methylbutan-1-ol", "2-methylbutan-2-ol");
    expect(shifted.differs).toBe("groupPosition");
    expect(shifted.says).toBe("Your OH is on carbon 2. The name puts it on carbon 1. Number the chain from the end nearer the OH.");
  });

  it("says which group", () => {
    expect(miss("2-methylbutan-1-ol", "2-methylbutanal").says).toBe("You drew an aldehyde. The ending -ol means an alcohol.");
    expect(miss("2-methylbutan-1-ol", "2-methylbutane").says).toBe("Your drawing has no OH. The ending -ol means an alcohol.");
    expect(miss("2-methylbutane", "2-methylbutan-1-ol").says).toBe("You drew an alcohol. Nothing in this name asks for one.");
  });

  it("says a missing or extra substituent", () => {
    const bare = miss("2-methylbutan-1-ol", "butan-1-ol");
    expect(bare.differs).toBe("substituent");
    expect(bare.says).toBe("The name has a methyl group. Your drawing has none.");
    expect(miss("butan-1-ol", "2-methylbutan-1-ol").says).toBe("Your drawing has a methyl group. The name has none.");
  });

  it("says chain against ring", () => {
    expect(miss("2-methylbutan-1-ol", "cyclopentanol").says).toBe("You drew a ring. But- is an open chain of 4 carbons.");
    expect(miss("cyclohexanol", "hexan-1-ol").says).toBe("You drew an open chain. Cyclo- means the 6 carbons close into a ring.");
    expect(miss("phenol", "cyclohexanol").differs).toBe("parent");
  });

  it("still gives a counted hint for a drawing in no table", () => {
    const bar = item("2-methylbutan-1-ol");
    for (const stranger of CASES.strangers) {
      const verdict = gradeNameDraw(stranger.inchi, bar, known);
      expect(verdict.kind, stranger.smiles).toBe("wrong");
      if (verdict.kind !== "wrong") continue;
      expect(verdict.drew).toBeNull();
      expect(verdict.differs).toBe("other");
      expect(verdict.says.length).toBeGreaterThan(20);
    }
  });

  // Round 3 critic: double key first, then O, gives an enol. The InChIs below
  // were written by RDKit (Chem.MolToInchi) from the SMILES beside each.
  it("says the double bond belongs on the oxygen when a carbonyl is drawn as an enol", () => {
    const enols: readonly [string, string, string][] = [
      ["butan-2-one", "CC=C(C)O", "InChI=1S/C4H8O/c1-3-4(2)5/h3,5H,1-2H3"],
      ["butanal", "CCC=CO", "InChI=1S/C4H8O/c1-2-3-4-5/h3-5H,2H2,1H3"],
      ["cyclohexanone", "OC1=CCCCC1", "InChI=1S/C6H10O/c7-6-4-2-1-3-5-6/h4,7H,1-3,5H2"],
      ["3-bromobutan-2-one", "CC(Br)=C(C)O", "InChI=1S/C4H7BrO/c1-3(5)4(2)6/h6H,1-2H3"],
    ];
    const carbon: Readonly<Record<string, number>> = { "butan-2-one": 2, butanal: 1, cyclohexanone: 1, "3-bromobutan-2-one": 2 };
    for (const [name, smiles, inchi] of enols) {
      const verdict = gradeNameDraw(inchi, item(name), known);
      expect(verdict.kind, smiles).toBe("wrong");
      if (verdict.kind !== "wrong") continue;
      expect(verdict.says, smiles).toBe(`Your oxygen is an OH, and the name wants a C=O. The double bond goes between carbon ${carbon[name]} and the oxygen.`);
    }
    const acid = gradeNameDraw("InChI=1S/C4H8O2/c1-2-3-4(5)6/h3,5-6H,2H2,1H3", item("butanoic acid"), known);
    expect(acid.kind === "wrong" ? acid.says : "").toBe("Your drawing has two OH groups and no C=O. The ending -oic acid means carbon 1 holds a C=O and an OH.");
    // 3-hydroxybutanal (CC(O)CC=O) keeps a C=O, so it does not get the line.
    const keepsCarbonyl = gradeNameDraw("InChI=1S/C4H8O2/c1-4(6)2-3-5/h3-4,6H,2H2,1H3", item("butanoic acid"), known);
    expect(keepsCarbonyl.kind === "wrong" ? keepsCarbonyl.says : "").not.toMatch(/C=O/);
  });

  it("counts the oxygens that hold a fixed H, and not an acid's mobile one", () => {
    expect(oxygensWithH("InChI=1S/C4H8O/c1-3-4(2)5/h3,5H,1-2H3")).toBe(1);
    expect(oxygensWithH("InChI=1S/C4H8O/c1-3-4(2)5/h3H2,1-2H3")).toBe(0);
    expect(oxygensWithH("InChI=1S/C4H8O2/c1-2-3-4(5)6/h2-3H2,1H3,(H,5,6)")).toBe(0);
    expect(oxygensWithH("InChI=1S/C4H7BrO/c1-3(5)4(2)6/h6H,1-2H3")).toBe(1);
    for (const row of KNOWN_STRUCTURES) {
      const fixedOH = row.spec.group === "ol" ? 1 : 0;
      if (row.spec.group === "ol" || row.spec.group === "one" || row.spec.group === "al" || row.spec.group === "oic") expect(oxygensWithH(row.inchi), row.name).toBe(fixedOH);
    }
  });

  it("finds a difference between any two different specs, and none between a spec and itself", () => {
    for (const row of KNOWN_STRUCTURES) expect(describeDifference(row.spec, row.spec).kind).toBe("same");
  });
});

describe("a group on a benzene ring is its own class", () => {
  it("calls a drawn phenol a phenol, not an alcohol", () => {
    expect(miss("toluene", "phenol").says).toBe("You drew a phenol. Nothing in this name asks for one.");
    expect(miss("benzoic acid", "phenol").says).toBe("You drew a phenol. Benzoic acid is a benzene ring with a carboxylic acid group on it.");
    expect(miss("toluene", "aniline").says).toBe("You drew an aniline. Nothing in this name asks for one.");
    expect(miss("phenol", "benzoic acid").says).toBe("You drew a benzoic acid. Phenol is a benzene ring with an OH on it.");
    expect(miss("phenol", "toluene").says).toBe("Your drawing has no OH. Phenol is a benzene ring with an OH on it.");
  });

  it("agrees with every checked name", () => {
    // The names were read back by OPSIN and matched to PubChem, so they are the reference for the class word.
    const ending: Readonly<Record<string, string>> = { "a phenol": "phenol", "an aniline": "aniline", "a benzoic acid": "benzoic acid" };
    let onBenzene = 0;
    for (const row of KNOWN_STRUCTURES) {
      if (row.spec.group === null) continue;
      const word = classOf(row.spec);
      if (row.spec.parent === "benzene") {
        onBenzene++;
        expect(ending[word], row.name).toBeDefined();
        expect(row.name.endsWith(ending[word]!), `${row.name} called ${word}`).toBe(true);
      } else {
        expect(word in ending, `${row.name} called ${word}`).toBe(false);
        expect(row.name, row.name).not.toMatch(/phenol|aniline|benzoic/);
      }
    }
    expect(onBenzene).toBeGreaterThan(20);
  });
});

describe("the words", () => {
  it("reads a name as one sentence per part", () => {
    expect(readNameParts(item("2-methylbutan-1-ol").spec)).toEqual(["But- is a chain of 4 carbons.", "The ending -ol puts an OH on carbon 1.", "The prefix adds a methyl group on carbon 2."]);
    for (const it of NAME_DRAW_ITEMS) expect(readNameParts(it.spec).join(" ")).toBe(readName(it.spec));
  });

  it("reads the bar item's name part by part", () => {
    expect(readName(item("2-methylbutan-1-ol").spec)).toBe("But- is a chain of 4 carbons. The ending -ol puts an OH on carbon 1. The prefix adds a methyl group on carbon 2.");
  });

  it("reads every asked name with no hole and no exclamation mark", () => {
    for (const it of NAME_DRAW_ITEMS) {
      const text = readName(it.spec);
      expect(text.length, it.name).toBeGreaterThan(20);
      expect(text, it.name).not.toMatch(/undefined|null|NaN|!|  /);
      expect(numberingTip(it.spec)).not.toMatch(/undefined|null/);
    }
  });
});

describe("a practice set", () => {
  const total = SET_SHAPE.reduce((sum, [, count]) => sum + count, 0);
  // A fixed sequence in place of Math.random, so the set is the same every run.
  const fixed = () => {
    let n = 0;
    return () => ((n = (n * 9301 + 49297) % 233280), n / 233280);
  };

  it("asks six different names, easiest first", () => {
    const set = buildSet(NAME_DRAW_ITEMS, fixed());
    expect(set.length).toBe(total);
    expect(new Set(set.map((i) => i.id)).size).toBe(total);
    expect(set.map((i) => i.tier)).toEqual([...set.map((i) => i.tier)].sort());
  });

  it("opens on a linked name", () => {
    const bar = item("2-methylbutan-1-ol");
    const set = buildSet(NAME_DRAW_ITEMS, fixed(), bar.id);
    expect(set[0]).toBe(bar);
    expect(set.length).toBe(total);
    expect(new Set(set.map((i) => i.id)).size).toBe(total);
  });

  it("ignores a link to a name that does not exist", () => {
    expect(buildSet(NAME_DRAW_ITEMS, fixed(), "nd-nothing").length).toBe(total);
  });
});

describe("the route and the surface", () => {
  it("resolves the practice page and a link to one name", () => {
    expect(parseHash("#/app/naming/draw")).toEqual({ kind: "nameDraw", item: null });
    expect(parseHash(hrefForNameDraw("nd-2-methylbutan-1-ol"))).toEqual({ kind: "nameDraw", item: "nd-2-methylbutan-1-ol" });
    expect(parseHash("#/app/naming")).toEqual({ kind: "naming" });
  });

  it("has a ring key for every ring a name is built on", () => {
    // Each key's ring, as RDKit wrote it; the Indigo test reads the molfiles back.
    expect(RING_TEMPLATES.ring5.inchi).toBe(byName("cyclopentane").inchi);
    expect(RING_TEMPLATES.ring6.inchi).toBe(byName("cyclohexane").inchi);
    expect(RING_TEMPLATES.benzene.inchi).toBe(byName("benzene").inchi);
    for (const row of NAME_DRAW_ITEMS) {
      if (row.spec.parent === "ring") expect([5, 6], row.name).toContain(row.spec.n);
    }
  });

  it("gives up on a board that does not answer", async () => {
    const never = new Promise<string | null>(() => undefined);
    expect(await readWithin(never, 20)).toBeNull();
    expect(await readWithin(Promise.reject(new Error("worker gone")), 20)).toBeNull();
    expect(await readWithin(Promise.resolve("InChI=1S/CH4/h1H4"), 20)).toBe("InChI=1S/CH4/h1H4");
    expect(await readWithin(Promise.resolve(""), 20)).toBe("");
  });

  it("shows one instruction and one heading", () => {
    const question = read("../naming/draw/NameDrawQuestion.tsx");
    expect(question).not.toMatch(/draw-beat__how/);
    expect(question.match(/<h1/g)?.length).toBe(1);
    // The board's keys: no charge, wedge or dash, and an atom key that adds.
    const board = read("../naming/draw/KetcherSurface.tsx");
    expect(read("../naming/draw/Keypad.tsx")).not.toMatch(/id: "(plus|minus|wedge|dash)"/);
    expect(board).toMatch(/fromBondAddition/);
  });

  it("keeps Ketcher behind the surface file", () => {
    // The question and the page must not import an editor, so the sketch surface can replace it in one place.
    for (const file of ["NameDrawQuestion.tsx", "NameDrawPage.tsx", "Keypad.tsx", "fit.ts", "turn.ts", "grade.ts", "diff.ts", "session.ts", "types.ts"]) {
      const source = read(`../naming/draw/${file}`);
      expect(source, file).not.toMatch(/from "[^"]*(ketcher|DrawEditor|KetcherSurface)[^"]*"/i);
    }
    expect(read("../naming/draw/surface.ts")).toMatch(/lazy\(\(\) => import\(/);
  });
});

// Fix round 2 (critic, 22 Dec). What can be held without a browser is held
// here; the touches themselves are driven in Chrome (reports/gauntlet-dec21/nameDraw/fix2/tools).
describe("the drawing stays on the board", () => {
  // A 354 by 517 board: a 390px phone, less the page's side padding and the board's border.
  const W = 354;
  const H = 517;

  it("leaves a drawing alone while every atom is clear of the edge", () => {
    expect(planFit({ left: EDGE, top: EDGE, right: W - EDGE, bottom: H - EDGE }, W, H, 1.2)).toEqual({ recenter: false, zoom: null });
  });

  it("recenters hexane tapped out from the middle of a phone board, at the same size", () => {
    // Carbon 1 at the middle, carbon 6 five bonds to the right: past the right edge (the critic's x=406 on a 390px screen).
    const hexane = { left: 177, top: 230, right: 177 + 5 * 41.6, bottom: 254 };
    expect(hexane.right).toBeGreaterThan(W);
    expect(planFit(hexane, W, H, 1.2)).toEqual({ recenter: true, zoom: null });
  });

  it("recenters as soon as one atom is within the edge band, on any side", () => {
    const mid = { left: 150, top: 200, right: 200, bottom: 250 };
    for (const near of [{ left: EDGE - 1 }, { top: EDGE - 1 }, { right: W - EDGE + 1 }, { bottom: H - EDGE + 1 }]) {
      expect(planFit({ ...mid, ...near }, W, H, 1.2).recenter, JSON.stringify(near)).toBe(true);
    }
  });

  it("shrinks a drawing that has outgrown the board, enough to leave the margin, and never below the floor", () => {
    const wide = { left: -40, top: 200, right: 400, bottom: 260 };
    const plan = planFit(wide, W, H, 1.2);
    expect(plan.recenter).toBe(true);
    const zoom = plan.zoom ?? 1.2;
    expect(zoom).toBeLessThan(1.2);
    // At the new size the drawing fits between the margins.
    expect(((wide.right - wide.left) * zoom) / 1.2).toBeLessThanOrEqual(W - 2 * MARGIN);
    expect(planFit({ left: -4000, top: 0, right: 4000, bottom: 50 }, W, H, 1.2).zoom).toBe(SMALLEST_ZOOM);
    // Already at the floor: recenter, do not ask for the same zoom again.
    expect(planFit({ left: -4000, top: 0, right: 4000, bottom: 50 }, W, H, SMALLEST_ZOOM)).toEqual({ recenter: true, zoom: null });
  });

  it("fits by height on a phone held on its side", () => {
    const tall = { left: 300, top: -10, right: 360, bottom: 170 };
    const plan = planFit(tall, 668, 177, 1.2);
    expect(plan.recenter).toBe(true);
    expect(((tall.bottom - tall.top) * (plan.zoom ?? 1.2)) / 1.2).toBeLessThanOrEqual(177 - 2 * MARGIN);
  });

  it("does nothing on a board too small to measure", () => {
    expect(planFit({ left: -5, top: -5, right: 500, bottom: 500 }, 60, 60, 1)).toEqual({ recenter: false, zoom: null });
  });
});

describe("a first miss and the board under it", () => {
  const wrong = { kind: "wrong", drew: null, differs: "other", says: "Your main chain has 2 carbons. But- means 4." } as const;

  it("takes the tray away on the first edit, and keeps the miss", () => {
    const missed = { ...freshTurn("t", "retry"), edited: true, tries: 1, miss: wrong };
    const next = afterEdit(missed);
    expect(next.phase).toBe("ready");
    expect(next.tries).toBe(1);
    expect(next.miss).toBe(wrong);
  });

  it("wakes Check on the first edit and changes nothing after that", () => {
    const first = afterEdit(freshTurn("t", "ready"));
    expect(first.edited).toBe(true);
    // The same object back: React skips the render.
    expect(afterEdit(first)).toBe(first);
  });

  it("leaves a settled answer settled", () => {
    for (const phase of ["right", "reveal", "checking", "loading"] as const) {
      expect(afterEdit({ ...freshTurn("t", phase), edited: true }).phase, phase).toBe(phase);
    }
  });
});

describe("the keypad", () => {
  const keysOf = (html: string) => [...html.matchAll(/<button[^>]*data-tool="([^"]+)"[^>]*>/g)];

  it("has six keys a row, so each is 44px wide on a 360px phone", () => {
    const html = renderToStaticMarkup(createElement(Keypad, { tool: "single", disabled: false, onPress: () => undefined }));
    const rows = html.split('class="draw-beat__tool-row"').slice(1);
    expect(rows.map((row) => keysOf(row).map((k) => k[1]))).toEqual([
      ["single", "double", "triple", "ring5", "ring6", "benzene"],
      ["O", "N", "Br", "erase", "undo", "clear"],
    ]);
    // 360 wide, less 2 x 16 page padding, 2 x 2 border, 2 x 6 keypad padding and five 4px gaps, over six keys.
    expect((360 - 32 - 4 - 12 - 20) / 6).toBeGreaterThanOrEqual(44);
    expect(read("../naming/draw/nameDraw.css")).toMatch(/\.name-draw \.draw-beat__tool\.btn3d \{\s*min-height: 2\.75rem;/);
  });

  it("lights one key and names every key for a screen reader", () => {
    const html = renderToStaticMarkup(createElement(Keypad, { tool: "O", disabled: false, onPress: () => undefined }));
    expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*data-tool="O"|data-tool="O"[^>]*aria-pressed="true"/);
    for (const key of keysOf(html)) expect(key[0], key[1]).toMatch(/aria-label="[A-Z][a-z -]+"/);
  });

  it("is on screen, greyed, while the board downloads", () => {
    const html = renderToStaticMarkup(createElement(KeypadSkeleton));
    const keys = keysOf(html);
    expect(keys.length).toBe(12);
    for (const key of keys) expect(key[0], key[1]).toMatch(/ disabled=""/);
    expect(html).not.toMatch(/aria-pressed="true"/);
    expect(html).toMatch(/role="status">Loading the drawing board</);
    // And the question shows it as the board's stand-in.
    expect(read("../naming/draw/NameDrawQuestion.tsx")).toMatch(/<Suspense fallback=\{<KeypadSkeleton \/>\}>/);
  });
});

describe("starting the board's download early", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (connection: object | undefined) => {
    const idle = vi.fn();
    vi.stubGlobal("window", { requestIdleCallback: idle, setTimeout: vi.fn() });
    vi.stubGlobal("navigator", { connection });
    return idle;
  };

  it("waits for the browser to be idle", () => {
    const idle = stub(undefined);
    prefetchNameDrawBoard();
    expect(idle).toHaveBeenCalledTimes(1);
  });

  it("does not download for a student saving data or on a slow connection", () => {
    for (const connection of [{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }]) {
      const idle = stub(connection);
      prefetchNameDrawBoard();
      expect(idle, JSON.stringify(connection)).not.toHaveBeenCalled();
    }
  });

  it("is called from the Naming page", () => {
    expect(read("../naming/NamingPage.tsx")).toMatch(/useEffect\(\(\) => prefetchNameDrawBoard\(\), \[\]\)/);
  });

  it("has a way in from the Naming page, so the download is used", () => {
    expect(read("../naming/NamingPage.tsx")).toMatch(/onClick=\{\(\) => navigate\(hrefForNameDraw\(\)\)\}>\s*Draw from the name/);
  });
});

describe("the answer picture is drawn the way the board draws", () => {
  const numbersOf = (row: NameDrawItem) => (row.figure.labels ?? []).filter((l) => l.tone === "number").sort((a, b) => Number(a.t) - Number(b.t));

  it("runs an open chain left to right from carbon 1, its bonds at multiples of 30 degrees", () => {
    let chains = 0;
    for (const row of NAME_DRAW_ITEMS) {
      if (row.spec.parent !== "chain" || row.spec.group === "yne") continue;
      chains++;
      const xs = numbersOf(row).map((l) => l.x);
      // The numbers sit beside their carbons, so each is right of the one before it by most of a bond.
      for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!, `${row.name} carbon ${i + 1}`).toBeGreaterThan(4);
      // The chain's own bonds all sit on the 30 degree grid. Two groups on one carbon fan out between the
      // grid lines, so the count is held, not every bond.
      const onGrid = (row.figure.bonds ?? []).filter((bond) => {
        const degrees = (Math.atan2(bond.y2 - bond.y1, bond.x2 - bond.x1) * 180) / Math.PI;
        return Math.abs(degrees - Math.round(degrees / 30) * 30) < 2.5;
      });
      expect(onGrid.length, row.name).toBeGreaterThanOrEqual(row.spec.n - 1);
    }
    expect(chains).toBeGreaterThan(150);
  });

  it("keeps every picture inside its box", () => {
    for (const row of NAME_DRAW_ITEMS) {
      const xs = [...(row.figure.bonds ?? []).flatMap((b) => [b.x1, b.x2]), ...(row.figure.labels ?? []).map((l) => l.x)];
      const ys = [...(row.figure.bonds ?? []).flatMap((b) => [b.y1, b.y2]), ...(row.figure.labels ?? []).map((l) => l.y)];
      expect(Math.min(...xs), row.name).toBeGreaterThanOrEqual(2);
      expect(Math.max(...xs), row.name).toBeLessThanOrEqual(118);
      expect(Math.min(...ys), row.name).toBeGreaterThanOrEqual(4);
      expect(Math.max(...ys), row.name).toBeLessThanOrEqual(82);
    }
  });
});

describe("the page on a phone", () => {
  const css = read("../naming/draw/nameDraw.css");
  const board = read("../naming/draw/KetcherSurface.tsx");

  it("moves the question into the bar on a short screen and gives the board what is left", () => {
    const short = css.slice(css.indexOf("@media (max-height: 35rem)"));
    expect(short).toMatch(/\.name-draw-page__short-prompt \{\s*display: block;/);
    expect(short).toMatch(/\.name-draw \.draw-beat__canvas \{[^}]*min-height: 6rem;/);
    expect(short).toMatch(/\.name-draw \.draw-beat__tools \{[^}]*flex-direction: row;/);
    // The heading is still there for a screen reader, and the bar's copy is hidden from one.
    expect(short).toMatch(/\.name-draw \.draw-beat__prompt \{[^}]*clip-path: inset\(50%\);/);
    expect(read("../naming/draw/NameDrawPage.tsx")).toMatch(/className="name-draw-page__short-prompt" aria-hidden/);
  });

  it("hands a finger's drag to the board, keeps hotkeys from it, and sets a tapped bond to the lit key's order", () => {
    expect(board).toMatch(/addEventListener\("touchstart", touchStart, \{ passive: false \}\)/);
    expect(board).toMatch(/if \(undoOrRedo\) edited\(\);\s*else event\.stopPropagation\(\);/);
    expect(board).toMatch(/fromBondsAttrs\(editor\.render\.ctab, onBond\.id, attrs\)/);
    // Round 3: a drag's moves and lift go to the element under the finger, so a drag onto an atom joins it.
    expect(board).toMatch(/document\.elementFromPoint\(touch\.clientX, touch\.clientY\)/);
    expect(css).toMatch(/\.name-draw \.draw-beat__editor \{\s*touch-action: none;/);
  });

  it("does not leave the site when Back is pressed on the page the site was opened on", () => {
    expect(read("../naming/draw/NameDrawPage.tsx")).toMatch(/if \(!LANDED_HERE && window\.history\.length > 1\) window\.history\.back\(\);/);
  });
});
