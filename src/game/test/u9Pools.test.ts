/**
 * Unit 9 (enols and enolates, alpha-carbon chemistry) draft pools (src/game/content/u9/pools.ts).
 *
 * WHAT IS PINNED, mirroring u8Pools.test.ts: the pool contract in
 * content/u1/types.ts (every entry a placeholder, unique ids, an explanation
 * and a provenance on every entry), the easy MCQ authoring rules run
 * unchanged, the exact size of every node, the drawing invariants, and that
 * every node with a pool can actually reach it: a lesson plays its MCQs, and
 * the ladder and the two match boards fill their lesson's order and connect
 * slots.
 *
 * CONCEPT IDS. CONCEPTS holds only cross-cutting ideas (pKa viability,
 * kinetic against thermodynamic control, resonance), so Unit 9 borrows TOPICS
 * ids as stand-ins for the rest, as Units 2, 6, 7 and 8 do. Any other id must
 * be a CONCEPTS id.
 *
 * WHAT IS NOT. The chemistry. scripts/u9_pools.py derives it (graph edits for
 * enols, halogenation, aldol, Claisen, alkylation, decarboxylation, conjugate
 * addition, enamines, Mannich and Reformatsky; pKa from the course table;
 * atom balance for byproducts; every name read back by OPSIN) and refuses to
 * write the file when an authored key disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { hasHardRecognise, lessonMcqBeats, lessonPoolItems, planLesson } from "../beats/template";
import { lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U9_EXAM_SOURCES, U9_OPTION_TILES, U9_POOLS, U9_SORT_FIGURES, U9_VISUALS } from "../content/u9";
import { isExamRun } from "../beats/practice/pools";
import { gradeDrawing, hintFor, namedMiss } from "../beats/draw/grade";
import { gradeRoute } from "../beats/route/grade";
import { PATHWAY_UNITS, checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { roadOf } from "../tabs/pathway/unitShape";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

// CHANGED 2026-10-24, audit 23 Oct section 6: every spine node gained the L2 items that bring it to two
// (one where a re-tagged item already counts), authored in scripts/u9_pools.py with RDKit. Side quests unchanged.
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u9-tautomer": 8,
  "u9-pka": 8,
  "u9-enolate-res": 10, // CHANGED 5 Dec 2026 (piece units-8-9): u9-res-worked and u9-res-draw (scripts/u9_dec04.py)
  "u9-kvt-enolate": 7,
  "u9-halo-acid": 8,
  "u9-halo-base": 8,
  "u9-aldol": 8,
  "u9-aldol-cond": 9,
  "u9-crossed": 8,
  "u9-intra": 7,
  "u9-claisen": 7,
  "u9-dieckmann": 8,
  "u9-crossed-claisen": 7,
  "u9-feasible": 7, // NEW 30 Nov 2026 (UNIT-9-PLAN); u9-fe-draw not built
  "u9-alkylation": 10, // CHANGED 10 Dec 2026 (orgo2-dec04, piece units-8-9): two route questions (scripts/u9_dec04.py)
  "u9-malonic": 8,
  "u9-acetoacetic": 8,
  "u9-michael": 9, // 30 Nov 2026: u9-st-mvk moved here from u9-stork (UNIT-9-PLAN)
  "u9-cuprate": 9, // CHANGED 10 Dec 2026 (orgo2-dec04, piece units-8-9): one route question (scripts/u9_dec04.py)
  "u9-robinson": 7,
  "u9-retro": 8,
  "u9-haloform": 6,
  "u9-stork": 7, // 30 Nov 2026: main line (UNIT-9-PLAN); u9-st-why-mild and u9-st-draw added, u9-st-mvk moved out
  "u9-mannich": 6,
  "u9-knoevenagel": 6,
  "u9-reformatsky": 6,
  "u9-directed": 7, // CHANGED 5 Dec 2026 (piece units-8-9): u9-di-draw
};

const LESSON_NODES = Object.keys(EXPECTED_SIZES);

/**
 * The five section quizzes, 30 Nov 2026 (UNIT-9-PLAN, "u9-quiz-a" to "-e"): drafts in Unit 1's quiz shape, each a
 * map node with role "quiz" whose own pool plays as one in-a-row run. Sizes and spaced items as the plan lists them;
 * the plan's u9-qa-space-u7-enamine is a substitute (the Unit 7 kinetic label waits on an owner answer).
 */
const QUIZ_SIZES: Readonly<Record<string, number>> = { "u9-quiz-a": 7, "u9-quiz-b": 8, "u9-quiz-c": 8, "u9-quiz-d": 8, "u9-quiz-e": 8 };
const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
  "u9-quiz-a": ["u9-qa-space-u1-kvt", "u9-qa-space-u7-enamine"],
  "u9-quiz-b": ["u9-qb-space-pka", "u9-qb-space-u8-hvz"],
  "u9-quiz-c": ["u9-qc-space-kvt", "u9-qc-space-halo"],
  "u9-quiz-d": ["u9-qd-space-aa", "u9-qd-space-aldol"],
  "u9-quiz-e": ["u9-qe-space-cond", "u9-qe-space-feasible"],
};

/** Nodes whose map link was a trainer before this draft. Their link is kept; the lesson embeds the trainer. */
const TRAINER_LINKED = [
  "u9-tautomer", "u9-halo-acid", "u9-halo-base", "u9-aldol", "u9-aldol-cond", "u9-crossed",
  "u9-intra", "u9-claisen", "u9-dieckmann", "u9-crossed-claisen", "u9-alkylation", "u9-malonic", "u9-acetoacetic",
  "u9-michael", "u9-cuprate", "u9-robinson",
];

/**
 * Nodes whose map link is a resonance surface. CHANGED 2026-10-24, audit 23 Oct top-25 #23: u9-enolate-res
 * was a kept trainer linked to seq-aldol, six lessons before the aldol is taught; it now pushes the enolate's
 * own two resonance forms and no aldol.
 */
const RESONANCE_LINKED: Readonly<Record<string, string>> = {
  "u9-enolate-res": "res-enolate",
};

const TOPIC_STAND_INS = [
  "enols_and_enolates", "aldol_and_claisen", "alpha_alkylation", "conjugate_addition", "multistep_synthesis",
  "nucleophilic_addition_nitrogen",
];

/** Lessons whose pool holds a ladder or a match board, and the step it must fill. */
const POOL_STEPS: Readonly<Record<string, string>> = {
  "u9-pka": "poolSort",
  "u9-halo-base": "poolMatch",
  "u9-cuprate": "poolMatch",
};

/** Every lesson entry: the contracts below hold for each. */
const entries: readonly (readonly [string, PoolEntry])[] = Object.entries(U9_POOLS).flatMap(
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
    case "route": // route questions (beats/route; 10 Dec 2026, scripts/u9_dec04.py) end u9-alkylation and u9-cuprate
      return { id: entry.item.spec.id, node: entry.item.spec.node };
    case "draw":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U9_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U9_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  for (const [id, cards] of Object.entries(U9_SORT_FIGURES)) {
    for (const [card, tile] of Object.entries(cards)) out.push({ where: `${id}::${card}`, figure: tile.figure });
  }
  return out;
}

describe("u9 draft pools", () => {
  it("covers exactly the authored Unit 9 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U9_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual({ ...EXPECTED_SIZES, ...QUIZ_SIZES });
  });

  it("drafts a pool for every Unit 9 map node", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u9");
    expect(unit).toBeDefined();
    expect(unit!.nodes.map((node) => node.id).sort()).toEqual([...LESSON_NODES, ...Object.keys(QUIZ_SIZES)].sort());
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
      expect(entry.id.startsWith("u9-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the textbook check still owed", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      expect(entry.provenance, entry.id).toContain("scripts/u9_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry ch\. \d+/);
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("gives every lesson node at least one graded MCQ", () => {
    for (const node of LESSON_NODES) {
      const graded = (U9_POOLS[node] ?? []).filter((entry) => entry.item.kind === "mcq" && entry.item.beat.levels.some((level) => level > 0));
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
    const all = JSON.stringify([U9_POOLS, U9_VISUALS, U9_OPTION_TILES, U9_SORT_FIGURES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U9_POOLS)).not.toThrow();
  });
});

describe("u9 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 9 map node", () => {
    for (const node of LESSON_NODES) expect(pathwayNode(node)?.id, node).toBe(node);
  });

  it("opens the lesson from the map for every node whose link is not a kept trainer", () => {
    for (const node of LESSON_NODES) {
      const link = pathwayNode(node)?.playable;
      if (TRAINER_LINKED.includes(node)) {
        expect(link?.kind === "sequence" || link?.kind === "reaction", `${node} lost its trainer link`).toBe(true);
      } else if (node in RESONANCE_LINKED) {
        expect(link, node).toEqual({ kind: "resonance", id: RESONANCE_LINKED[node] });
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

  it("gives every spine lesson the two L2 questions pace +1 plays (audit 23 Oct, section 6)", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u9");
    const spine = (unit?.nodes ?? []).filter((node) => node.kind === "spine" && node.role !== "quiz").map((node) => node.id);
    expect(spine.length).toBeGreaterThan(0);
    for (const node of spine) expect(hasHardRecognise(node), node).toBe(true);
  });

  it("plays the resonance surface, and no mechanism, in every resonance-linked lesson", () => {
    for (const node of Object.keys(RESONANCE_LINKED)) {
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds, node).toContain("resonance");
      expect(kinds, node).not.toContain("mechanism");
    }
  });

  it("hangs the new side quests at most two to a lesson (pathwayBranchDensity's rule, Unit 9 only)", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u9");
    expect(unit).toBeDefined();
    for (const stop of roadOf(unit!)) {
      const items = stop.sides.length + (stop.sidesSoon.length > 0 ? 1 : 0);
      expect(items, `u9/${stop.node.id} side lane`).toBeLessThanOrEqual(2);
    }
  });

  // CHANGED 5 Dec 2026 (orgo2-dec04, piece units-8-9): the checkpoint plays the plan's chosen 20 (U9_EXAM_SOURCES).
  it("plays the plan's chosen 20 as the Unit 9 exam, opening on pKa and feasibility, no side quest, ending on a drawing", () => {
    const check = checkpointNodeId("u9");
    const exam = practicePool(check).map((entry) => entry.id);
    expect([...exam].sort()).toEqual(U9_EXAM_SOURCES.flat().slice().sort());
    expect(U9_EXAM_SOURCES.flat()).toHaveLength(20);
    expect(isExamRun(check)).toBe(true);
    expect(exam.slice(0, 2)).toEqual(["u9-pka-first", "u9-fe-self"]);
    const all = Object.entries(U9_POOLS).flatMap(([node, pool]) => pool.map((entry) => [node, entry] as const));
    const home = new Map(all.map(([node, entry]) => [entry.id, node] as const));
    const side = new Set(["u9-haloform", "u9-mannich", "u9-knoevenagel", "u9-reformatsky"]);
    for (const id of exam) expect(side.has(home.get(id) ?? ""), id).toBe(false);
    expect(all.find(([, entry]) => entry.id === exam.at(-1))?.[1].item.kind).toBe("draw");
  });
});

describe("u9 section quizzes", () => {
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the map, in the plan's order, as quiz nodes on the main line", () => {
    const line = (PATHWAY_UNITS.find((unit) => unit.id === "u9")?.nodes ?? []).filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line).toEqual([
      "u9-tautomer", "u9-pka", "u9-enolate-res", "u9-kvt-enolate", "u9-quiz-a",
      "u9-halo-acid", "u9-halo-base", "u9-alkylation", "u9-stork", "u9-malonic", "u9-acetoacetic", "u9-quiz-b",
      "u9-aldol", "u9-aldol-cond", "u9-crossed", "u9-directed", "u9-intra", "u9-quiz-c",
      "u9-claisen", "u9-dieckmann", "u9-crossed-claisen", "u9-feasible", "u9-quiz-d",
      "u9-michael", "u9-cuprate", "u9-robinson", "u9-retro", "u9-quiz-e",
    ]);
    for (const id of order) {
      expect(pathwayNode(id)?.role, id).toBe("quiz");
      expect(pathwayNode(id)?.playable, id).toEqual({ kind: "beat", id });
    }
    // The plan's side quests hang where their content is taught.
    expect(pathwayNode("u9-haloform")?.after).toEqual(["u9-halo-base"]);
    expect(pathwayNode("u9-mannich")?.after).toEqual(["u9-stork"]);
    expect(pathwayNode("u9-knoevenagel")?.after).toEqual(["u9-aldol-cond"]);
    expect(pathwayNode("u9-reformatsky")?.after).toEqual(["u9-claisen"]);
  });

  it("play their own pool as one run, every item at level 2 or 3, with the plan's spaced items", () => {
    for (const id of order) {
      const run = practicePool(id).map((entry) => entry.id);
      expect([...run].sort(), id).toEqual((U9_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run, id).toContain(spaced);
      for (const entry of U9_POOLS[id] ?? []) {
        const levels = entry.item.kind === "mcq" || entry.item.kind === "draw" ? entry.item.beat.levels : [2];
        expect(Math.min(...levels), entry.id).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("show the pKa values in the question whenever the explanation leans on them", () => {
    for (const id of order) {
      for (const entry of U9_POOLS[id] ?? []) {
        if (entry.item.kind !== "mcq" || !/pKa/.test(entry.explanation)) continue;
        expect(entry.item.beat.brief ?? "", entry.id).toMatch(/^pKa: /);
      }
    }
  });
});

describe("u9 boards and ladders", () => {
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));
  const ladders = entries.flatMap(([, entry]) => (entry.item.kind === "sort" ? [entry.item.content] : []));

  it("exist, so this block cannot pass vacuously", () => {
    expect(boards.length).toBe(2);
    expect(ladders.length).toBe(1);
  });

  it("explain every pairing on every board", () => {
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });

  it("draws every card of every ladder", () => {
    for (const content of ladders) {
      const drawn = U9_SORT_FIGURES[content.beat.id] ?? {};
      expect(Object.keys(drawn).sort(), content.beat.id).toEqual(content.beat.items.map((item) => item.id).sort());
    }
  });
});

describe("u9 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U9_OPTION_TILES[beat.id];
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
    for (const key of [...Object.keys(U9_VISUALS), ...Object.keys(U9_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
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
      const visual = U9_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});

// ADDED 5 Dec 2026 (orgo2-dec04, piece units-8-9; owner default Q11): a charged drawing stays a pick unless a test
// proves the grader checks charges. This is that test, on the real item and the real grader (beats/draw/grade.ts).
describe("u9-res-draw: the enolate drawing is graded on charge and on where the charge sits", () => {
  const entry = (U9_POOLS["u9-enolate-res"] ?? []).find((e) => e.id === "u9-res-draw");
  const beat = entry?.item.kind === "draw" ? entry.item.beat : undefined;

  it("is the last item of its lesson, at level 3, and asks for the carbon contributor with its minus charge", () => {
    expect(beat).toBeDefined();
    expect((U9_POOLS["u9-enolate-res"] ?? []).at(-1)?.id).toBe("u9-res-draw");
    expect(beat!.levels).toEqual([3]);
    expect(beat!.answer.inchi).toMatch(/\/q-1$/);
    expect(beat!.stereo).toBe(false);
  });

  it("marks the answer right and every named miss wrong, each miss recognised by name", () => {
    const answer = beat!.answer.inchi;
    expect(gradeDrawing(answer, answer, false)).toBe("right");
    expect(beat!.misses?.map((m) => m.id)).toEqual(["oform", "far", "enol", "neutral"]);
    for (const miss of beat!.misses ?? []) {
      expect(gradeDrawing(miss.inchi, answer, false), miss.id).toBe("wrong");
      expect(namedMiss(miss.inchi, beat!.misses, false)?.id, miss.id).toBe(miss.id);
    }
  });

  it("tells a drawing with no charge that the answer carries a minus charge", () => {
    const neutral = beat!.misses!.find((m) => m.id === "neutral")!;
    expect(hintFor(neutral.inchi, beat!.answer.inchi)).toContain("− charge");
  });
});

// 10 Dec 2026 (critic, units-8-9 round 1): Unit 9 had no route question. Three now end u9-alkylation and u9-cuprate
// (u9-retro's produce slot is its synthesis gap, so a route there would never play), modelled on Chad's Prep 21.10,
// on the Unit 8 table builder (scripts/route_table.py).
describe("u9 route questions", () => {
  const homes = ["u9-alkylation", "u9-cuprate"];
  const routes = homes.flatMap((node) => (U9_POOLS[node] ?? []).flatMap((entry) => (entry.item.kind === "route" ? [entry.item.spec] : [])));

  it("end their lessons, easier first, each asking for exactly the shortest route", () => {
    expect(routes.map((spec) => spec.id)).toEqual(["u9-syn-route-methyl", "u9-syn-route-acetyl", "u9-syn-route-ethyl"]);
    expect(routes.map((spec) => spec.steps)).toEqual([2, 3, 4]);
    expect((U9_POOLS["u9-alkylation"] ?? []).map((entry) => idAndNode(entry).id).slice(-2)).toEqual(["u9-syn-route-methyl", "u9-syn-route-acetyl"]);
    expect((U9_POOLS["u9-cuprate"] ?? []).map((entry) => idAndNode(entry).id).at(-1)).toBe("u9-syn-route-ethyl");
    for (const spec of routes) {
      expect(spec.toGoal[spec.start], spec.id).toBe(spec.steps);
      expect(spec.solutions.map((s) => s.join(" ")), spec.id).toContain(spec.intended.join(" "));
      for (const route of spec.solutions) expect(gradeRoute(spec, route).reached, `${spec.id} ${route.join(",")}`).toBe(true);
      for (const moves of Object.values(spec.moves)) for (const move of Object.values(moves)) if (move.to.length === 0) expect(move.note, spec.id).toBeTruthy();
    }
  });

  it("play in their lessons: the produce step carries the node's routes before the mechanism", () => {
    for (const node of homes) {
      const produce = planLesson(node)?.steps.find((step) => step.slot === "produce")?.beat as { readonly draws?: string } | undefined;
      expect(produce?.draws, node).toBe(node);
      expect(lessonPoolItems(node, "draw").some((entry) => entry.item.kind === "route"), node).toBe(true);
    }
  });

  it("grade the key mistakes at the step that breaks, with the unit's reason", () => {
    const [methyl, acetyl, ethyl] = routes;
    // NaOEt is not the base for alkylating a ketone.
    const naoet = gradeRoute(methyl!, ["naoet", "mei"]);
    expect(naoet.firstWrong).toBe(0);
    expect(naoet.steps[0]!.note).toMatch(/LDA/);
    // An alkyl halide on the neutral ketone does nothing.
    expect(gradeRoute(methyl!, ["mei", "lda"]).firstWrong).toBe(0);
    // Both oxidants count; LDA on the alcohol only takes the O-H proton.
    expect(gradeRoute(acetyl!, ["jones", "lda", "accl"]).reached).toBe(true);
    expect(gradeRoute(acetyl!, ["lda", "pcc", "accl"]).steps[0]!.note).toMatch(/O-H/);
    // Grignard adds 1,2 and LDA then CH3CH2Br puts the ethyl on C2: both strand the route.
    expect(gradeRoute(ethyl!, ["br2", "pyr", "etmgbr", "h3o"]).firstWrong).toBe(2);
    expect(gradeRoute(ethyl!, ["lda", "etbr", "br2", "pyr"]).firstWrong).toBe(0);
    // Workup is its own step: the cuprate leaves an enolate.
    expect(gradeRoute(ethyl!, ["br2", "pyr", "cuprate", "h3o"]).reached).toBe(true);
    expect(gradeRoute(ethyl!, ["br2", "pyr", "cuprate", "pyr"]).firstWrong).toBe(3);
  });

  it("store the structures RDKit made: the enone, the cuprate's enolate and the target", () => {
    const ethyl = routes[2]!;
    const smiles = new Set(Object.values(ethyl.states).map((st) => st.smiles));
    for (const smi of ["O=C1C=CCCC1", "CCC1C=C([O-])CCC1", "CCC1CCCC(=O)C1"]) expect(smiles.has(smi), smi).toBe(true);
    expect(ethyl.states[ethyl.goal]!.name).toBe("3-ethylcyclohexan-1-one");
    for (const spec of routes) for (const moves of Object.values(spec.moves)) for (const move of Object.values(moves)) expect(move.note ?? "", spec.id).not.toMatch(/ring/);
  });
});
