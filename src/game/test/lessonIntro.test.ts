/**
 * The intro screen every Orgo II lesson opens on (owner, 4 Dec 2026: "Today you
 * will be learning X, Y, Z. Here's a bit about how it works and what to keep
 * in mind"). It replaced the concept-map preview.
 *
 * What is pinned:
 * 1. Every playable lesson on the Orgo II path (not a stage quiz, not a
 *    mention) has a row, and nothing else does.
 * 2. Each row fits one phone screen: 2 or 3 short things to learn (r3: three, so the picture fits), a "how it
 *    works" of a line or two, and 2 or 3 keep-in-mind ideas that all exist in
 *    the hand-written glossary.
 * 3. learn and how come word for word from the reviewed table
 *    (content/intro/lessonIntroTable.md), one general line per lesson that
 *    the owner can read and change. Round 1 scraped them from worked-example
 *    explanations and stated one problem's answer as a rule; the known wrong
 *    lines are pinned out by name below.
 * 4. Keep-in-mind chips are relevant: a pKa, basicity or oxidation lesson
 *    carries its own chip, and no lesson carries one its topic contradicts
 *    (Carbocation on an anion lesson, Acid catalysis on a lesson run in base).
 * 5. The text follows the student text rules: no em dashes, short sentences.
 * 6. Every such lesson now opens on its preview on a first visit.
 * 7. (r3) Nearly every intro opens on a picture: one skeletal scheme from the
 *    lesson's guide example (RDKit, lessonIntroScheme.generated.ts), fitted
 *    to a 390 phone at one bond length, or the drawing on one of its own
 *    questions. The round 2 critic's wrong lines (ep-acid regiochemistry,
 *    "meta is one carbon over", sulfonation's blocking reason, Wittig said
 *    twice) and chip mis-picks (Carbocation on "no carbocation", a syn lesson
 *    whose Stereochemistry refresher never said syn) are pinned out.
 *
 * The rows are generated (scripts/gen_lesson_intro.py); the clicks are pinned
 * in u1PrimingPlay.test.ts and partsLesson.test.ts.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { introFor, opensOnPreview } from "../beats/priming";
import { KEEP_IN_MIND } from "../content/intro/keepInMind";
import { LESSON_INTRO } from "../content/intro/lessonIntro.generated";
import { LESSON_INTRO_SCHEME } from "../content/intro/lessonIntroScheme.generated";
import { mcqVisualFor } from "../beats/mcq/mcqFigures";
import { PATHWAY_UNITS } from "../demo/pathwayMap";

const LESSONS = PATHWAY_UNITS.flatMap((unit) =>
  unit.nodes.filter((node) => node.playable !== undefined && node.role !== "quiz" && !node.mentionOnly),
);

describe("every Orgo II lesson has an intro", () => {
  it("has a row for each lesson on the path, in every unit, and none for anything else", () => {
    expect(LESSONS.length).toBeGreaterThan(150);
    for (const node of LESSONS) expect(introFor(node.id), node.id).not.toBeNull();
    const ids = new Set(LESSONS.map((node) => node.id));
    for (const id of Object.keys(LESSON_INTRO)) expect(ids.has(id), id).toBe(true);
    for (const unit of PATHWAY_UNITS) {
      for (const quiz of unit.nodes.filter((node) => node.role === "quiz")) expect(introFor(quiz.id), quiz.id).toBeNull();
    }
  });

  it("opens every one of them on its preview on a first visit, and not on a Challenge or a reopen", () => {
    for (const node of LESSONS) {
      expect(opensOnPreview(node.id, { challenge: false, seenThisSession: false }), node.id).toBe(true);
      expect(opensOnPreview(node.id, { challenge: true, seenThisSession: false }), node.id).toBe(false);
      expect(opensOnPreview(node.id, { challenge: false, seenThisSession: true }), node.id).toBe(false);
    }
  });
});

describe("each intro fits one phone screen", () => {
  it("lists 2 or 3 short, distinct things to learn", () => {
    for (const node of LESSONS) {
      const { learn } = introFor(node.id)!;
      expect(learn.length, node.id).toBeGreaterThanOrEqual(2);
      expect(learn.length, node.id).toBeLessThanOrEqual(3);
      expect(new Set(learn).size, node.id).toBe(learn.length);
      for (const item of learn) expect(item.length, `${node.id}: ${item}`).toBeLessThanOrEqual(60);
    }
  });

  it("says how it works in a line or two", () => {
    for (const node of LESSONS) {
      const { how } = introFor(node.id)!;
      expect(how.trim().length, node.id).toBeGreaterThan(10);
      expect(how.length, `${node.id}: ${how}`).toBeLessThanOrEqual(160);
    }
  });

  it("names 2 or 3 keep-in-mind ideas, each with a refresher from the glossary", () => {
    for (const node of LESSONS) {
      const { keep } = introFor(node.id)!;
      expect(keep.length, node.id).toBeGreaterThanOrEqual(2);
      expect(keep.length, node.id).toBeLessThanOrEqual(3);
      expect(new Set(keep.map((idea) => idea.id)).size, node.id).toBe(keep.length);
      for (const idea of keep) expect(KEEP_IN_MIND[idea.id as keyof typeof KEEP_IN_MIND], `${node.id}: ${idea.id}`).toBeDefined();
    }
  });
});

/** The reviewed table, parsed the way the generator parses it. */
function readTable(): Map<string, { learn: string[]; how: string; keep: string[] | null }> {
  const text = readFileSync(resolve(__dirname, "../content/intro/lessonIntroTable.md"), "utf-8");
  const rows = new Map<string, { learn: string[]; how: string; keep: string[] | null }>();
  for (const block of text.split(/^## /m).slice(1)) {
    const id = block.split(" ")[0]!;
    const field = (name: string) => block.match(new RegExp(`^- ${name}: (.+)$`, "m"))?.[1]?.trim();
    rows.set(id, {
      learn: (field("learn") ?? "").split("|").map((item) => item.trim()),
      how: field("how") ?? "",
      keep: field("keep")?.split(",").map((k) => k.trim()) ?? null,
    });
  }
  return rows;
}

const TITLE = new Map(LESSONS.map((node) => [node.id, node.title]));
const keepOf = (id: string) => introFor(id)!.keep.map((idea) => idea.id);

describe("the intro says what the reviewed table says", () => {
  it("copies learn and how word for word from the table, which has one block per lesson", () => {
    const table = readTable();
    expect([...table.keys()].sort()).toEqual(LESSONS.map((node) => node.id).sort());
    for (const node of LESSONS) {
      const row = table.get(node.id)!;
      expect(introFor(node.id)!.learn, node.id).toEqual(row.learn);
      expect(introFor(node.id)!.how, node.id).toBe(row.how);
      if (row.keep !== null) expect(keepOf(node.id), node.id).toEqual(row.keep);
    }
  });

  it("is generated, not typed", () => {
    const file = readFileSync(resolve(__dirname, "../content/intro/lessonIntro.generated.ts"), "utf-8");
    expect(file).toContain("GENERATED by scripts/gen_lesson_intro.py");
  });

  it("does not bring back the round 1 lines that stated one example as a rule", () => {
    const how = (id: string) => introFor(id)!.how;
    const learn = (id: string) => introFor(id)!.learn.join(" | ");
    expect(how("u7-grignard")).not.toMatch(/benzene/i);
    expect(how("u7-hydride")).not.toMatch(/secondary alcohol/i);
    expect(learn("u7-hydride")).toMatch(/Aldehydes give 1°/);
    expect(how("u9-aldol")).not.toMatch(/tertiary|their/i);
    expect(how("u10-nitrile-red")).toMatch(/no new carbon/);
    expect(how("u10-curtius")).toMatch(/R group moves/);
    expect(how("u10-curtius")).not.toMatch(/ring/);
    expect(learn("u9-cuprate")).toMatch(/β-carbon/);
    expect(learn("u9-cuprate")).not.toMatch(/α-carbon/);
    expect(how("u9-cuprate")).toMatch(/cuprate/i);
    for (const id of ["u7-thioacetal", "u7-to-ch2"]) expect(learn(id), id).not.toMatch(/oxygen nucleophile/i);
    expect(how("u10-hofmann-r")).toMatch(/one carbon fewer/);
    expect(how("u5-oxidation")).not.toBe(introFor("u5-oxidation")!.learn[0]);
  });

  it("does not bring back the round 2 critic's wrong lines", () => {
    const how = (id: string) => introFor(id)!.how;
    const learn = (id: string) => introFor(id)!.learn.join(" | ");
    // McMurry 18.6: under acid a 1°/2° epoxide is opened mainly at the less substituted carbon; only a 3° carbon
    // draws the nucleophile. The lesson's own questions all use a 3° carbon, so the lines name it.
    for (const text of [how("u5-ep-acid"), learn("u5-ep-acid")]) expect(text).not.toMatch(/more substituted/);
    expect(how("u5-ep-acid")).toMatch(/3° carbon/);
    expect(learn("u5-ep-acid")).toMatch(/3° carbon/);
    expect(how("u2-nomen")).not.toMatch(/one carbon over/);
    expect(how("u2-nomen")).toMatch(/one carbon between \(1,3\)/);
    // Sulfonation blocks because it comes back off, not because it directs meta.
    expect(learn("u3-sulfo")).not.toMatch(/meta director/);
    expect(learn("u3-sulfo")).toMatch(/back off/);
    expect(introFor("u7-wittig")!.learn.filter((item) => /C=C/.test(item))).toHaveLength(1);
  });

  it("says something specific to each lesson: no learn item repeats across many lessons", () => {
    const count = new Map<string, number>();
    for (const node of LESSONS) for (const item of introFor(node.id)!.learn) count.set(item, (count.get(item) ?? 0) + 1);
    for (const [item, n] of count) expect(n, item).toBeLessThanOrEqual(3);
    for (const node of LESSONS) for (const item of introFor(node.id)!.learn) expect(item.split(" ").length, `${node.id}: ${item}`).toBeGreaterThanOrEqual(2);
  });
});

describe("keep-in-mind chips are relevant", () => {
  const titled = (pattern: RegExp) => LESSONS.filter((node) => pattern.test(node.title));

  it("gives pKa and acidity lessons Acidity, basicity lessons Basicity, oxidation and reduction lessons Oxidation level", () => {
    const pka = titled(/pKa|acidity/i);
    const basicity = titled(/basicity/i);
    const redox = titled(/(?<!ep)oxidation|oxidi[sz]|oxidative|reduc/i);
    expect(pka.map((n) => n.id)).toEqual(expect.arrayContaining(["u2-keq-pka", "u9-pka", "u2-phenol", "u11-acidity"]));
    expect(basicity.map((n) => n.id)).toContain("u10-basicity");
    expect(redox.map((n) => n.id)).toEqual(expect.arrayContaining(["u5-oxidation", "u7-hydride", "u10-nitrile-red", "u13-reduction"]));
    for (const node of pka) expect(keepOf(node.id), node.id).toContain("acidity");
    for (const node of basicity) expect(keepOf(node.id), node.id).toContain("basicity");
    for (const node of redox) expect(keepOf(node.id), node.id).toContain("oxidation");
    expect(keepOf("u8-acidity")).toContain("acidity");
  });

  it("gives radical lessons Radical stability and naming lessons Functional groups", () => {
    for (const id of ["u1-rank-radical", "u1-nbs", "u1-nbs-practice", "u3-benzylic-br"]) expect(keepOf(id), id).toContain("radical");
    for (const node of titled(/naming/i)) expect(keepOf(node.id), node.id).toContain("functional-groups");
  });

  it("never shows a chip the lesson contradicts", () => {
    for (const node of titled(/anion|enolate/i)) expect(keepOf(node.id), node.id).not.toContain("carbocation");
    expect(keepOf("u1-rank-anion")).not.toContain("carbocation");
    for (const node of titled(/\bbas(e|ic)\b/i)) expect(keepOf(node.id), node.id).not.toContain("acid-catalysis");
    expect(keepOf("u5-ep-base")).not.toContain("acid-catalysis");
    for (const node of titled(/naming/i)) {
      for (const chip of ["carbanion", "carbocation", "sterics"]) expect(keepOf(node.id), node.id).not.toContain(chip);
    }
    // A radical lesson's refresher is Radical stability; the cation line ("3° beats 2°... C⁺") would be off topic for NBS.
    for (const id of ["u1-nbs", "u1-nbs-practice", "u3-benzylic-br"]) expect(keepOf(id), id).not.toContain("carbocation");
  });

  it("never shows Carbocation on a lesson that says no carbocation forms (r3)", () => {
    const says = LESSONS.filter((node) => /no carbocation/i.test([...introFor(node.id)!.learn, introFor(node.id)!.how].join(" ")));
    expect(says.map((node) => node.id)).toContain("u5-alkoxymerc");
    for (const node of says) expect(keepOf(node.id), node.id).not.toContain("carbocation");
  });

  it("gives every syn or anti lesson a Stereochemistry chip whose refresher says syn and anti (r3)", () => {
    expect(KEEP_IN_MIND.stereochemistry.line).toMatch(/\bSyn\b.*\banti\b/);
    const said = LESSONS.filter((node) => /\bsyn\b|\banti\b/i.test([...introFor(node.id)!.learn, introFor(node.id)!.how].join(" ")));
    expect(said.map((node) => node.id)).toEqual(expect.arrayContaining(["u10-cope", "u5-ep-base", "u5-ep-acid"]));
    for (const node of said) expect(keepOf(node.id), node.id).toContain("stereochemistry");
    expect(keepOf("u5-protecting")).not.toContain("acidity");
  });

  it("keeps the critic's mis-picks fixed", () => {
    expect(keepOf("u2-keq-pka")).not.toContain("conjugation");
    expect(keepOf("u9-pka")).not.toContain("symmetry");
    expect(keepOf("u10-basicity")).not.toContain("acid-catalysis");
    expect(keepOf("u5-oxidation")).not.toEqual(expect.arrayContaining(["leaving-group", "carbocation"]));
    expect(keepOf("u2-nomen")).not.toContain("carbanion");
    expect(TITLE.get("u2-nomen")).toMatch(/Naming/);
  });
});

describe("each intro opens on a picture (r3)", () => {
  it("has a guide scheme or a question drawing for all but a handful of lessons", () => {
    const none = LESSONS.filter((node) => LESSON_INTRO[node.id]!.pic === null).map((node) => node.id);
    // Energy diagrams and MO ladders draw no structure, and two lessons have no drawn question yet.
    expect(none.length, none.join(", ")).toBeLessThanOrEqual(6);
    expect(Object.keys(LESSON_INTRO_SCHEME).length).toBeGreaterThan(170);
  });

  it("reserves exactly the scheme's height, and every scheme is a row of drawn structures with at most two arrows", () => {
    for (const [id, row] of Object.entries(LESSON_INTRO)) {
      const pic = row.pic;
      if (pic === null) continue;
      if ("beat" in pic) {
        expect(mcqVisualFor(pic.beat), `${id}: ${pic.beat}`).not.toBeNull();
        expect(LESSON_INTRO_SCHEME[id], id).toBeUndefined();
        continue;
      }
      const scheme = LESSON_INTRO_SCHEME[id]!;
      expect(scheme, id).toBeDefined();
      expect(pic.h, id).toBe(scheme.h);
      const mols = scheme.parts.filter((part) => part.k === "mol");
      expect(mols.length, id).toBeGreaterThan(0);
      // A structure with no bonds is still drawn (NH₃ is one label).
      for (const part of mols) if (part.k === "mol") expect(part.f.bonds.length + (part.f.labels?.length ?? 0), id).toBeGreaterThan(0);
      expect(scheme.parts.filter((part) => part.k === "arrow").length, id).toBeLessThanOrEqual(2);
      // One scale for the row: a bond is between 12 and 24px at 390, and the drawing at most 92px tall.
      expect(scheme.s, id).toBeGreaterThanOrEqual(0.5);
      expect(scheme.s, id).toBeLessThanOrEqual(1);
      expect(scheme.h, id).toBeLessThanOrEqual(92);
      expect(scheme.caption.length, id).toBeGreaterThan(10);
    }
  });

  it("draws the reaction for the critic's examples: Wittig is start, Ph3P=CH2 arrow, product", () => {
    const wittig = LESSON_INTRO_SCHEME["u7-wittig"]!;
    expect(wittig.parts.map((part) => part.k)).toEqual(["mol", "arrow", "mol"]);
    const arrow = wittig.parts[1]!;
    expect(arrow.k === "arrow" ? arrow.over : "").toMatch(/Ph₃P=/);
    expect(LESSON_INTRO_SCHEME["u5-ep-acid"]!.parts.map((part) => part.k)).toContain("arrow");
  });

  it("draws a named two-step lesson to its final product (critic r3: Hofmann stopped at the ammonium salt)", () => {
    const finalProduct = (id: string): string => {
      const parts = LESSON_INTRO_SCHEME[id]!.parts;
      const lastArrow = parts.map((part) => part.k).lastIndexOf("arrow");
      const product = parts.slice(lastArrow + 1).find((part) => part.k === "mol");
      return product !== undefined && product.k === "mol" ? product.smi : "";
    };
    const startOf = (id: string): string => {
      const first = LESSON_INTRO_SCHEME[id]!.parts[0]!;
      return first.k === "mol" ? first.smi : "";
    };
    // Every one of these runs two arrows: the setup step and the named step.
    const named = ["u10-hofmann-e", "u10-curtius", "u9-robinson", "u9-malonic", "u9-acetoacetic", "u7-acetal", "u10-cope", "u9-stork", "u10-gabriel", "u10-azide"];
    for (const id of named) expect(LESSON_INTRO_SCHEME[id]!.parts.filter((part) => part.k === "arrow").length, id).toBe(2);
    // [id, SMILES of the drawn product, SMARTS it must match, SMARTS it must not]
    const cases = [
      ["u10-hofmann-e", "[CX3]=[CX3]", "[#7]"], // an alkene, the nitrogen gone
      ["u10-curtius", "N=C=O", "[N-]=[N+]"], // an isocyanate, the azide gone
      ["u9-robinson", "O=C1C=CCCC1", ""], // a cyclohexenone
      ["u9-malonic", "[CX4][CX3](=O)[OX2H1]", "C(=O)[CX4]C(=O)"], // one acid left, a CO2 lost
    ].map(([id, must, mustNot]) => [id!, finalProduct(id!), startOf(id!), must!, mustNot!]);
    const script = [
      "import sys, json",
      "from rdkit import Chem",
      "out = []",
      "for lid, smi, start, must, must_not in json.load(sys.stdin):",
      "    m = Chem.MolFromSmiles(smi); s = Chem.MolFromSmiles(start)",
      "    carbons = lambda x: sum(a.GetSymbol() == 'C' for a in x.GetAtoms())",
      "    oxygens = lambda x: sum(a.GetSymbol() == 'O' for a in x.GetAtoms())",
      "    out.append([lid, m is not None and m.HasSubstructMatch(Chem.MolFromSmarts(must)),",
      "                bool(must_not) and m is not None and m.HasSubstructMatch(Chem.MolFromSmarts(must_not)),",
      "                carbons(s) - carbons(m) if m is not None else None, oxygens(s) - oxygens(m) if m is not None else None])",
      "print(json.dumps(out))",
    ].join("\n");
    const run = spawnSync("python", ["-c", script], { input: JSON.stringify(cases), encoding: "utf-8" });
    expect(run.status, run.stderr).toBe(0);
    const results = JSON.parse(run.stdout) as [string, boolean, boolean, number, number][];
    for (const [id, matches, forbidden] of results) {
      expect(matches, `${id}: ${finalProduct(id)}`).toBe(true);
      expect(forbidden, `${id}: ${finalProduct(id)}`).toBe(false);
    }
    // Malonic: diethyl malonate (C7, O4) + ethyl, then both esters off and one CO2 lost: butanoic acid (C4, O2).
    const malonic = results.find(([id]) => id === "u9-malonic")!;
    expect(finalProduct("u9-malonic")).toBe("CCCC(=O)O");
    expect(malonic[4]).toBe(2);
  });

  it("does not say a halogen speeds the ring (critic r3: read that way, chlorobenzene beats benzene)", () => {
    const intro = introFor("u2-ewg-edg")!;
    expect(intro.learn).not.toContain("Donors speed the ring, withdrawers slow it");
    expect([...intro.learn, intro.how].join(" ")).toMatch(/[Hh]alogen.*slow/);
  });

  it("is generated, and loaded lazily so the lesson's first load does not carry the drawings", () => {
    const file = readFileSync(resolve(__dirname, "../content/intro/lessonIntroScheme.generated.ts"), "utf-8");
    expect(file).toContain("GENERATED by scripts/gen_lesson_intro.py");
    const view = readFileSync(resolve(__dirname, "../beats/IntroScheme.tsx"), "utf-8");
    expect(view).toMatch(/import\("\.\.\/content\/intro\/lessonIntroScheme\.generated"\)/);
    expect(view).not.toMatch(/^import \{[^}]*LESSON_INTRO_SCHEME/m);
  });
});

describe("the text follows the student text rules", () => {
  it("has no em dashes in any row or refresher, and every refresher is one or two short lines", () => {
    for (const node of LESSONS) {
      const intro = introFor(node.id)!;
      for (const text of [...intro.learn, intro.how]) expect(text, node.id).not.toContain("—");
      for (const sentence of intro.how.split(/(?<=[.;])\s+/)) expect(sentence.split(" ").length, `${node.id}: ${sentence}`).toBeLessThanOrEqual(20);
    }
    for (const [id, entry] of Object.entries(KEEP_IN_MIND)) {
      expect(entry.line, id).not.toContain("—");
      expect(entry.label, id).not.toContain("—");
      expect(entry.line.length, id).toBeLessThanOrEqual(120);
      expect(entry.label.length, id).toBeLessThanOrEqual(32);
    }
  });
});
