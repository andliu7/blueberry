/**
 * Unit 8 (carboxylic acids and their derivatives) draft pools (src/game/content/u8/pools.ts).
 *
 * WHAT IS PINNED, mirroring u7Pools.test.ts: the pool contract in
 * content/u1/types.ts (every entry a placeholder, unique ids, an explanation
 * and a provenance on every entry), the easy MCQ authoring rules run
 * unchanged, the exact size of every node, the drawing invariants, and that
 * every node with a pool can actually reach it: a lesson plays its MCQs, and
 * the two ladders and two lesson match boards fill their lesson's order and
 * connect slots.
 *
 * u8-ladder's drafted items are wired (audit 23 Oct, top-25 #3): they open
 * its lesson as meet, recognise and connect steps, and its authored sort
 * ladder (LADDER_FOR_NODE in beats/template.ts) stays the order step, drawn.
 * U8_TEST_ONLY holds held-out twins that only test-outs draw: pinned well
 * formed, absent from every lesson, and present in the unit exam.
 *
 * CONCEPT IDS. CONCEPTS holds only cross-cutting ideas (the acyl ladder,
 * oxidation state), so Unit 8 borrows TOPICS ids as stand-ins for the rest,
 * as Units 2, 6 and 7 do. Any other id must be a CONCEPTS id.
 *
 * WHAT IS NOT. The chemistry. scripts/u8_pools.py derives it (graph edits for
 * acyl substitution, reductions, organometallics, nitriles, decarboxylation,
 * HVZ, Kolbe and Hunsdiecker; atom balance for byproducts; every name read
 * back by OPSIN) and refuses to write the file when an authored key
 * disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { lessonMcqBeats, planLesson } from "../beats/template";
import { lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U8_EXAM_SOURCES, U8_OPTION_TILES, U8_POOLS, U8_SORT_FIGURES, U8_TEST_ONLY, U8_VISUALS } from "../content/u8";
import { isExamRun } from "../beats/practice/pools";
import { gradeRoute, OUT_OF_REACH } from "../beats/route/grade";
import { sortContentById } from "../beats/sort";
import { testOutPool } from "../tabs/pathway/testOutPool";
import { testOutFor, unitExamId, unitSections } from "../tabs/pathway/testOuts";
import { PATHWAY_UNITS, checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { roadOf } from "../tabs/pathway/unitShape";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

// u8-ladder joined on 23 Oct (top-25 #3) and u8-steglich went 6 to 7 for u8-ste-salt (2a #4).
// CHANGED 1 Dec (UNIT-8-PLAN): the NEW u8-acidity (8), u8-naming (6) and u8-synthesis (8) joined.
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u8-acidity": 8,
  "u8-ladder": 7,
  "u8-naming": 6,
  "u8-tetrahedral": 6,
  "u8-to-acylcl": 6,
  "u8-to-anhydride": 6,
  "u8-fischer": 7,
  "u8-acylcl-all": 6,
  "u8-anhydride": 7,
  "u8-hydrolysis": 7,
  "u8-transester": 6,
  "u8-amide-hyd": 6,
  "u8-nitrile": 6,
  "u8-lialh4": 6,
  "u8-dibal": 6,
  "u8-organomet": 7,
  "u8-gilman": 6,
  "u8-synthesis": 12, // CHANGED 5 Dec 2026 (orgo2-dec04, piece units-8-9): three route questions (scripts/u8_dec04.py); 10 Dec: a fourth (u8-syn-route-amide)
  "u8-decarb": 7,
  "u8-steglich": 7,
  "u8-diazomethane": 6,
  "u8-carboxylate-alk": 6,
  "u8-weinreb": 6,
  "u8-nabh4": 6,
  "u8-hvz": 6,
  "u8-kolbe-e": 6,
  "u8-hunsdiecker": 6,
};

const LESSON_NODES = Object.keys(EXPECTED_SIZES);

/**
 * The five section quizzes, 1 Dec 2026 (UNIT-8-PLAN, "u8-quiz-a" to "-e"): drafts in Unit 1's quiz shape, each a
 * map node with role "quiz" whose own pool plays as one in-a-row run. Sizes and spaced items as the plan lists them,
 * with u8-qb-space-name in because u8-naming is built above it, and u6-nmr-prod-fischer out because no pool holds it.
 */
const QUIZ_SIZES: Readonly<Record<string, number>> = { "u8-quiz-a": 6, "u8-quiz-b": 7, "u8-quiz-c": 6, "u8-quiz-d": 6, "u8-quiz-e": 8 };
const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
  "u8-quiz-a": ["u8-qa-space-u7-co2", "u8-qa-space-u2-keq"],
  "u8-quiz-b": ["u8-qb-space-ladder", "u8-qb-space-u5-socl2", "u8-qb-space-name"],
  "u8-quiz-c": ["u8-qc-space-acl", "u8-qc-space-acid"],
  "u8-quiz-d": ["u8-qd-space-sapon", "u8-qd-space-u3-ox"],
  "u8-quiz-e": ["u8-qe-space-u7-hydride", "u8-qe-space-nitrile"],
};

/** Nodes whose map link was a trainer before this draft. Their link is kept; the lesson embeds the trainer. */
const TRAINER_LINKED = [
  "u8-tetrahedral", "u8-to-acylcl", "u8-to-anhydride", "u8-fischer", "u8-acylcl-all", "u8-anhydride",
  "u8-hydrolysis", "u8-transester", "u8-amide-hyd", "u8-nitrile", "u8-lialh4", "u8-dibal",
  "u8-organomet", "u8-gilman", "u8-decarb",
];

const TOPIC_STAND_INS = [
  "nucleophilic_acyl_substitution", "carboxylic_acids", "nucleophilic_addition_carbon", "substitution_and_elimination",
  "iupac_nomenclature", "multistep_synthesis",
];

/** Nodes whose map link is an authored resonance beat; the lesson plays its drawings, then that beat (1 Dec). */
const RESONANCE_LINKED: Readonly<Record<string, string>> = { "u8-acidity": "res-acetate" };

/** Lessons whose pool holds a ladder or a match board, and the step it must fill. */
const POOL_STEPS: Readonly<Record<string, string>> = {
  "u8-ladder": "poolMatch",
  "u8-acylcl-all": "poolMatch",
  "u8-lialh4": "poolMatch",
  "u8-amide-hyd": "poolSort",
  "u8-dibal": "poolSort",
  "u8-acidity": "poolSort",
  "u8-synthesis": "poolMatch",
};

/** Lesson entries and the held-out test-only twins: every contract below holds for both. */
const entries: readonly (readonly [string, PoolEntry])[] = [...Object.entries(U8_POOLS), ...Object.entries(U8_TEST_ONLY)].flatMap(
  ([node, pool]) => pool.map((entry) => [node, entry] as const),
);

const mcqs: readonly McqBeat[] = entries.flatMap(([, entry]) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));

function idAndNode(entry: PoolEntry): { readonly id: string; readonly node: string } {
  switch (entry.item.kind) {
    case "mcq":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
    case "sort":
      return { id: entry.item.content.beat.id, node: entry.item.content.beat.node };
    case "match":
      return { id: entry.item.board.beatId, node: entry.item.board.node };
    case "keqTyped": // played from content/u2energy only
      throw new Error("unexpected keqTyped item in this unit pool");
    case "nmrProduct": // played from content/u6/nmrProduct.ts only; no unit lesson pool writes one
      throw new Error("unexpected nmrProduct item in a unit pool");
    case "route": // route questions (beats/route, 5 Dec 2026, scripts/u8_dec04.py) sit in u8-synthesis
      return { id: entry.item.spec.id, node: entry.item.spec.node };
    case "draw":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U8_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U8_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  for (const [id, cards] of Object.entries(U8_SORT_FIGURES)) {
    for (const [card, tile] of Object.entries(cards)) out.push({ where: `${id}::${card}`, figure: tile.figure });
  }
  return out;
}

describe("u8 draft pools", () => {
  it("covers exactly the authored Unit 8 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U8_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual({ ...EXPECTED_SIZES, ...QUIZ_SIZES });
  });

  it("drafts a lesson pool for every Unit 8 map node", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u8");
    expect(unit).toBeDefined();
    expect(unit!.nodes.map((node) => node.id).sort()).toEqual([...LESSON_NODES, ...Object.keys(QUIZ_SIZES)].sort());
  });

  it("opens u8-ladder on its warm-up and keeps the authored sort as its order step", () => {
    expect(pathwayNode("u8-ladder")?.playable).toEqual({ kind: "beat", id: "u8-ladder" });
    expect(planLesson("u8-ladder")?.steps.map((step) => step.beat.kind)).toEqual(["meet", "mcq", "poolMatch", "sort"]);
  });

  it("draws every card of the authored acyl sort", () => {
    const content = sortContentById("sort-acyl-reactivity");
    expect(content).toBeDefined();
    const drawn = U8_SORT_FIGURES["sort-acyl-reactivity"] ?? {};
    expect(Object.keys(drawn).sort()).toEqual(content!.beat.items.map((item) => item.id).sort());
  });

  // CHANGED 1 Dec (UNIT-8-PLAN, section quizzes): the five quizzes joined the main line, so the 20-item unit exam
  // now deals one question from each of 24 sources and runs out before the last lessons' twins. The plan puts each
  // twin in its own section's chest test, so that is pinned here; the exam still holds the twins it reaches.
  it("keeps the held-out twins out of every lesson and puts each in its section's test-out", () => {
    const held = Object.entries(U8_TEST_ONLY).flatMap(([node, pool]) => pool.map((entry) => [node, entry.id] as const));
    expect(held.length).toBe(5);
    for (const node of Object.keys(U8_TEST_ONLY)) expect(LESSON_NODES, node).toContain(node);
    const lessonIds = new Set(LESSON_NODES.flatMap((node) => lessonPool(node).map((entry) => entry.id)));
    for (const [, id] of held) expect(lessonIds.has(id), id).toBe(false);
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u8")!;
    for (const [node, id] of held) {
      const section = unitSections(unit).find((entry) => entry.sources.includes(node));
      expect(section?.testId, node).toBeTruthy();
      expect(testOutPool(testOutFor(section!.testId!)!).map((one) => one.entry.id), id).toContain(id);
    }
    const exam = testOutPool(testOutFor(unitExamId("u8"))!).map((one) => one.entry.id);
    expect(held.filter(([, id]) => exam.includes(id)).length).toBeGreaterThanOrEqual(3);
  });

  it("marks every entry as a placeholder", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [, entry] of entries) expect(entry.placeholder, entry.id).toBe(true);
  });

  it("uses each id once, and keys every beat to the pool it sits in", () => {
    const seen = new Set<string>();
    for (const [node, entry] of entries) {
      expect(seen.has(entry.id), `${entry.id} appears twice`).toBe(false);
      seen.add(entry.id);
      expect(entry.id.startsWith("u8-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the textbook check still owed", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      expect(entry.provenance, entry.id).toContain("scripts/u8_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry ch\. \d+/);
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("gives every lesson node at least one graded MCQ", () => {
    for (const node of LESSON_NODES) {
      const graded = (U8_POOLS[node] ?? []).filter((entry) => entry.item.kind === "mcq" && entry.item.beat.levels.some((level) => level > 0));
      expect(graded.length, node).toBeGreaterThan(0);
    }
  });

  it("does not park the answer in one position across the set", () => {
    const counts = new Map<number, number>();
    for (const beat of mcqs) {
      const index = beat.options.findIndex((option) => option.id === beat.correctOptionId);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    for (const [index, count] of counts) {
      expect(count, `index ${index} holds ${count} of ${mcqs.length}`).toBeLessThanOrEqual(mcqs.length / 2);
    }
  });

  it("files every item under CONCEPTS ids, plus only the named topic stand-ins", () => {
    for (const id of TOPIC_STAND_INS) expect(Object.keys(TOPICS), id).toContain(id);
    const known = new Set([...Object.keys(CONCEPTS), ...TOPIC_STAND_INS]);
    for (const beat of mcqs) {
      expect(beat.conceptIds.length, beat.id).toBeGreaterThan(0);
      for (const id of beat.conceptIds) expect(known.has(id), `${beat.id} ${id}`).toBe(true);
    }
  });

  it("has no em dash anywhere", () => {
    const all = JSON.stringify([U8_POOLS, U8_VISUALS, U8_OPTION_TILES, U8_SORT_FIGURES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U8_POOLS)).not.toThrow();
    // The twins share their lesson's node key by design, so they merge with Unit 1 on their own.
    expect(() => mergePools(U1_POOLS, U8_TEST_ONLY)).not.toThrow();
  });
});

describe("u8 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 8 map node", () => {
    for (const node of LESSON_NODES) expect(pathwayNode(node)?.id, node).toBe(node);
  });

  it("opens the lesson from the map for every node whose link is not a kept trainer", () => {
    for (const node of LESSON_NODES) {
      const link = pathwayNode(node)?.playable;
      if (TRAINER_LINKED.includes(node)) {
        expect(link?.kind === "sequence" || link?.kind === "reaction", `${node} lost its trainer link`).toBe(true);
      } else if (RESONANCE_LINKED[node] !== undefined) {
        expect(link, node).toEqual({ kind: "resonance", id: RESONANCE_LINKED[node] });
        const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
        expect(kinds, node).toContain("resonance");
      } else {
        expect(link, node).toEqual({ kind: "beat", id: node });
      }
    }
  });

  it("plays every lesson pool's MCQs inside that node's lesson", () => {
    for (const node of LESSON_NODES) {
      expect(lessonPool(node).length, node).toBe(EXPECTED_SIZES[node]);
      const ids = new Set(lessonMcqBeats(node).map((beat) => beat.id));
      for (const entry of lessonPool(node)) {
        if (entry.item.kind === "mcq") expect(ids.has(entry.id), `${node} drops ${entry.id}`).toBe(true);
      }
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds.includes("mcq") || kinds.includes("meet"), `${node} plan ${kinds.join(",")}`).toBe(true);
    }
  });

  it("plays each lesson's ladder or match board in its own step", () => {
    for (const [node, kind] of Object.entries(POOL_STEPS)) {
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds, node).toContain(kind);
    }
  });

  it("embeds the kept trainer in every trainer-linked lesson", () => {
    for (const node of TRAINER_LINKED) {
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds, node).toContain("mechanism");
    }
  });

  it("hangs the new side quests at most two to a lesson (pathwayBranchDensity's rule, Unit 8 only)", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u8");
    expect(unit).toBeDefined();
    for (const stop of roadOf(unit!)) {
      const items = stop.sides.length + (stop.sidesSoon.length > 0 ? 1 : 0);
      expect(items, `u8/${stop.node.id} side lane`).toBeLessThanOrEqual(2);
    }
  });

  // CHANGED 5 Dec 2026 (orgo2-dec04, piece units-8-9): the checkpoint plays the plan's chosen 20 (U8_EXAM_SOURCES).
  it("plays the plan's chosen 20 as the Unit 8 exam, every stage, no side quest, ending on a route question", () => {
    const check = checkpointNodeId("u8");
    const exam = practicePool(check).map((entry) => entry.id);
    expect([...exam].sort()).toEqual(U8_EXAM_SOURCES.flat().slice().sort());
    expect(U8_EXAM_SOURCES.flat()).toHaveLength(20);
    expect(U8_EXAM_SOURCES).toHaveLength(5);
    expect(isExamRun(check)).toBe(true);
    const all = Object.entries(U8_POOLS).flatMap(([node, pool]) => pool.map((entry) => [node, entry] as const));
    const home = new Map(all.map(([node, entry]) => [entry.id, node] as const));
    const side = new Set(["u8-hvz", "u8-steglich", "u8-carboxylate-alk", "u8-diazomethane", "u8-kolbe-e", "u8-hunsdiecker", "u8-nabh4", "u8-weinreb"]);
    for (const id of exam) expect(side.has(home.get(id) ?? ""), id).toBe(false);
    expect(exam.at(-1)).toBe(U8_EXAM_SOURCES[4]!.at(-1));
    expect(all.find(([, entry]) => entry.id === exam.at(-1))?.[1].item.kind).toBe("route");
  });

  it("route questions: easier first, the taught route graded right step by step, a wrong first step stops the walk", () => {
    const routes = (U8_POOLS["u8-synthesis"] ?? []).flatMap((entry) => (entry.item.kind === "route" ? [entry.item.spec] : []));
    expect(routes.map((spec) => spec.id)).toEqual(["u8-syn-route-ketone", "u8-syn-route-acid", "u8-syn-route-ester", "u8-syn-route-amide"]);
    expect(routes.map((spec) => spec.steps)).toEqual([2, 3, 3, 4]);
    for (const spec of routes) {
      expect(spec.solutions.map((s) => s.join(" ")), spec.id).toContain(spec.intended.join(" "));
      const graded = gradeRoute(spec, spec.intended);
      expect(graded.reached, spec.id).toBe(true);
      expect(graded.steps.every((step) => step.ok), spec.id).toBe(true);
      for (const moves of Object.values(spec.moves)) for (const move of Object.values(moves)) if (move.to.length === 0) expect(move.note, spec.id).toBeTruthy();
      const wrong = spec.reagents.find((r) => !spec.solutions.some((s) => s[0] === r.id))!;
      const bad = gradeRoute(spec, [wrong.id, ...spec.intended.slice(1)]);
      expect(bad.firstWrong, spec.id).toBe(0);
    }
    const [ketone, acid, ester, amide] = routes;
    // The cuprate stops at the ketone; CH3MgBr would add twice.
    expect(gradeRoute(ketone!, ["socl2", "mem"]).reached).toBe(false);
    // Workup is its own step: Mg and CO2 alone leave the carboxylate.
    expect(gradeRoute(acid!, ["nacn", "hydrol", "h3o"]).firstWrong).toBe(0);
    // 10 Dec (critic r1): the step count is the shortest route, so the cyanide route to the ester is the one asked for.
    expect(gradeRoute(ester!, ["nacn", "hydrol", "meoh_h"]).reached).toBe(true);
    expect(gradeRoute(ester!, ["mg", "co2", "h3o"]).firstWrong).toBe(0);
    // The amide needs the acyl chloride: NH3 on the acid only makes the salt.
    expect(gradeRoute(amide!, ["nacn", "hydrol", "socl2", "nh3"]).reached).toBe(true);
    expect(gradeRoute(amide!, ["nacn", "hydrol", "nh3", "socl2"]).firstWrong).toBe(2);
    // 10 Dec (critic r2): ester aminolysis is a correct route too (Q12: any correct route accepted).
    expect(amide!.solutions.length).toBe(2);
    expect(gradeRoute(amide!, ["nacn", "hydrol", "meoh_h", "nh3"]).reached).toBe(true);
  });

  it("protic and aqueous reagents react: no Grignard or acyl chloride state has a no-reaction note for them (critic r2)", () => {
    const routes = (U8_POOLS["u8-synthesis"] ?? []).flatMap((entry) => (entry.item.kind === "route" ? [entry.item.spec] : []));
    let grignards = 0;
    let acylChlorides = 0;
    for (const spec of routes) {
      for (const [sid, state] of Object.entries(spec.states)) {
        const moves = spec.moves[sid];
        if (!moves) continue; // a state off every graded walk carries no moves
        if (/\[Mg\]|Mg/.test(state.smiles)) {
          grignards++;
          // Any O-H or N-H reagent protonates the Grignard: it gives the alkane, never "no reaction".
          for (const rid of ["h3o", "hydrol", "meoh_h", "meoh_py", "nh3"]) {
            const move = moves[rid]!;
            expect(move.to.length, `${spec.id} ${sid} ${rid}`).toBeGreaterThan(0);
            expect(move.note ?? "", `${spec.id} ${sid} ${rid}`).toMatch(/protonates the Grignard carbon/);
          }
        }
        if (/C\(=O\)Cl|ClC\(=O\)|C\(Cl\)=O/.test(state.smiles)) {
          acylChlorides++;
          // Water, methanol and NH3 all substitute the Cl.
          for (const rid of ["h3o", "hydrol", "meoh_h", "meoh_py", "nh3"]) expect(moves[rid]!.to.length, `${spec.id} ${sid} ${rid}`).toBeGreaterThan(0);
          expect(moves.h3o!.note ?? "", spec.id).not.toMatch(/Nothing here waits for workup/);
        }
      }
    }
    expect(grignards).toBeGreaterThan(0);
    expect(acylChlorides).toBeGreaterThan(0);
  });

  it("route questions ask for exactly the shortest route, and no dead-end note calls a chain a ring", () => {
    const routes = (U8_POOLS["u8-synthesis"] ?? []).flatMap((entry) => (entry.item.kind === "route" ? [entry.item.spec] : []));
    for (const spec of routes) {
      expect(spec.toGoal[spec.start], spec.id).toBe(spec.steps);
      for (const moves of Object.values(spec.moves)) for (const move of Object.values(moves)) expect(move.note ?? "", spec.id).not.toMatch(/ring/);
      // Every wrong route of the right length, through every reagent at every step, gives a note that names no ring.
      const walk = (picks: string[]): void => {
        if (picks.length === spec.steps) {
          for (const step of gradeRoute(spec, picks).steps) {
            expect(step.note ?? "", `${spec.id} ${picks.join(",")}`).not.toBe(OUT_OF_REACH);
            expect(step.note ?? "", `${spec.id} ${picks.join(",")}`).not.toMatch(/ring/);
          }
          return;
        }
        const g = gradeRoute(spec, picks);
        if (g.firstWrong !== null) return;
        for (const r of spec.reagents) walk([...picks, r.id]);
      };
      walk([]);
    }
    // The critic's walk: the Grignard start on the three-step ester question is a longer route, told as one.
    const ester = routes.find((spec) => spec.id === "u8-syn-route-ester")!;
    expect(gradeRoute(ester, ["mg", "co2", "h3o"]).steps[0]!.note).toBe("That step works, but from here the target is out of reach in the steps left.");
  });
});

describe("u8 section quizzes", () => {
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the map, in the plan's order, as quiz nodes on the main line", () => {
    const line = (PATHWAY_UNITS.find((unit) => unit.id === "u8")?.nodes ?? []).filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line).toEqual([
      "u8-acidity", "u8-tetrahedral", "u8-ladder", "u8-naming", "u8-quiz-a",
      "u8-to-acylcl", "u8-acylcl-all", "u8-to-anhydride", "u8-anhydride", "u8-quiz-b",
      "u8-fischer", "u8-hydrolysis", "u8-transester", "u8-quiz-c",
      "u8-amide-hyd", "u8-nitrile", "u8-decarb", "u8-quiz-d",
      "u8-lialh4", "u8-dibal", "u8-organomet", "u8-gilman", "u8-synthesis", "u8-quiz-e",
    ]);
    for (const id of order) {
      expect(pathwayNode(id)?.role, id).toBe("quiz");
      expect(pathwayNode(id)?.playable, id).toEqual({ kind: "beat", id });
    }
    // The plan's side quests hang where their content is taught; Kolbe and Hunsdiecker stay as built.
    expect(pathwayNode("u8-steglich")?.after).toEqual(["u8-acylcl-all"]);
    expect(pathwayNode("u8-carboxylate-alk")?.after).toEqual(["u8-fischer"]);
    expect(pathwayNode("u8-diazomethane")?.after).toEqual(["u8-fischer"]);
    expect(pathwayNode("u8-kolbe-e")?.after).toEqual(["u8-decarb"]);
    expect(pathwayNode("u8-hunsdiecker")?.after).toEqual(["u8-decarb"]);
  });

  it("play their own pool as one run, every item at level 2 or 3, with the plan's spaced items, ending on a drawing", () => {
    for (const id of order) {
      const run = practicePool(id).map((entry) => entry.id);
      expect([...run].sort(), id).toEqual((U8_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run, id).toContain(spaced);
      for (const entry of U8_POOLS[id] ?? []) {
        const levels =
          entry.item.kind === "mcq" || entry.item.kind === "draw" ? entry.item.beat.levels : entry.item.kind === "match" ? [entry.item.board.level] : [2];
        expect(Math.min(...levels), entry.id).toBeGreaterThanOrEqual(2);
        if (entry.item.kind === "mcq") expect(entry.item.beat.brief, entry.id).toBeUndefined();
      }
      expect((U8_POOLS[id] ?? []).at(-1)?.item.kind, id).toBe("draw");
    }
  });
});

describe("u8 boards and ladders", () => {
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));
  const ladders = entries.flatMap(([, entry]) => (entry.item.kind === "sort" ? [entry.item.content] : []));

  it("exist, so this block cannot pass vacuously", () => {
    // CHANGED 1 Dec: u8-syn-web and u8-acd-rank joined, then the quizzes' u8-qe-web and u8-qa-rank.
    expect(boards.length).toBe(5);
    expect(ladders.length).toBe(4);
  });

  it("explain every pairing on every board", () => {
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });

  it("draws every card of every ladder", () => {
    for (const content of ladders) {
      const drawn = U8_SORT_FIGURES[content.beat.id] ?? {};
      expect(Object.keys(drawn).sort(), content.beat.id).toEqual(content.beat.items.map((item) => item.id).sort());
    }
  });
});

describe("u8 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U8_OPTION_TILES[beat.id];
      if (tiles !== undefined) {
        const optionIds = beat.options.map((option) => option.id);
        expect(mcqOptionTiles(beat.id, optionIds), beat.id).not.toBeNull();
        expect(Object.keys(tiles).sort(), beat.id).toEqual([...optionIds].sort());
        const drawn = Object.values(tiles).map((tile) => JSON.stringify(tile.figure));
        expect(new Set(drawn).size, `${beat.id} draws two options the same`).toBe(drawn.length);
        for (const tile of Object.values(tiles)) expect(tile.name, beat.id).toBeTruthy();
      }
    }
  });

  it("keys no drawing to a beat that does not exist", () => {
    const ids = new Set(mcqs.map((beat) => beat.id));
    for (const key of [...Object.keys(U8_VISUALS), ...Object.keys(U8_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
  });

  it("draws something in every figure, inside the viewBox, with no zero length bond", () => {
    const figures = everyFigure();
    expect(figures.length).toBeGreaterThan(0);
    for (const { where, figure } of figures) {
      const marks = (figure.bonds?.length ?? 0) + (figure.labels?.length ?? 0);
      expect(marks, `${where} is empty`).toBeGreaterThan(0);
      for (const bond of figure.bonds ?? []) {
        for (const x of [bond.x1, bond.x2]) {
          expect(x, where).toBeGreaterThanOrEqual(0);
          expect(x, where).toBeLessThanOrEqual(FIGURE_WIDTH);
        }
        for (const y of [bond.y1, bond.y2]) {
          expect(y, where).toBeGreaterThanOrEqual(0);
          expect(y, where).toBeLessThanOrEqual(FIGURE_HEIGHT);
        }
        expect(Math.hypot(bond.x2 - bond.x1, bond.y2 - bond.y1), where).toBeGreaterThan(1);
      }
    }
  });

  it("never captions the question drawing with the right option's text", () => {
    for (const beat of mcqs) {
      const right = beat.options.find((option) => option.id === beat.correctOptionId)?.text.toLowerCase() ?? "";
      const visual = U8_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});
