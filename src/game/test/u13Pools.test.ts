/**
 * Unit 13 (carbohydrates) draft pools (src/game/content/u13/pools.ts), 1 Dec 2026.
 *
 * WHAT IS PINNED, mirroring u10Pools.test.ts: the pool contract in
 * content/u1/types.ts (every entry a placeholder, unique ids, an explanation
 * and a provenance on every entry), the easy MCQ authoring rules run
 * unchanged, the exact size of every node, the drawing invariants, that every
 * lesson opens from the map, and that the unit exam (u13-check) plays its
 * Stage B and C lists as a whole set.
 *
 * CONCEPT IDS. Unit 13 borrows TOPICS ids as stand-ins, as Units 2 and 6 to 10
 * do. Any other id must be a CONCEPTS id.
 *
 * WHAT IS NOT. The chemistry. scripts/u13_pools.py derives it and refuses to
 * write the file when an authored key disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { lessonMcqBeats, planLesson } from "../beats/template";
import { isExamRun, lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U13_EXAM_SOURCES, U13_OPTION_TILES, U13_POOLS, U13_VISUALS } from "../content/u13";
import { PATHWAY_UNITS, checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

/**
 * u13-fischer, u13-anomers and u13-quiz-a were held on owner question 10 (2 Dec 2026). The owner default (5 Dec 2026)
 * draws Fischer and Haworth projections, so they are built. u13-periodic (Jackson and Hudson 1937) and the five side
 * quests come from scripts/u13_dec04.py.
 */
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u13-fischer": 9,
  "u13-hemiacetal": 7,
  "u13-anomers": 6,
  "u13-mutarotation": 6,
  "u13-glycoside": 7,
  "u13-protect": 6,
  "u13-reduction": 6,
  "u13-oxidation": 8,
  "u13-tests": 6,
  "u13-periodic": 8,
  "u13-kiliani": 6,
  "u13-wohl": 6,
  "u13-osazone": 6,
};

const LESSON_NODES = Object.keys(EXPECTED_SIZES);

/**
 * The three section quizzes, 1 Dec 2026 (UNIT-13-PLAN Stages A to C, overview question 4): drafts in Unit 1's quiz
 * shape, each a map node with role "quiz" whose own pool plays as one run. MCQs only (a sugar drawing answer needs
 * wedges graded, overview question 11), so no quiz ends on a drawing.
 */
const QUIZ_SIZES: Readonly<Record<string, number>> = { "u13-quiz-a": 6, "u13-quiz-b": 9, "u13-quiz-c": 7 };
/** Spaced items from an earlier section of this unit. */
const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
  "u13-quiz-b": ["u13-qb-space-dl"],
  "u13-quiz-c": ["u13-qc-space-tollens", "u13-qc-space-count"],
};

const TOPIC_STAND_INS = ["structure_and_bonding", "carbonyl_chemistry", "nucleophilic_addition_oxygen"];

/** Map nodes with no pool yet: none since 5 Dec 2026. */
const UNBUILT: readonly string[] = [];

/** Lessons whose pool holds a ladder or a match board, and the step it must fill. */
const POOL_STEPS: Readonly<Record<string, string>> = {
  "u13-oxidation": "poolMatch",
};

/** Every lesson entry: the contracts below hold for each. */
const entries: readonly (readonly [string, PoolEntry])[] = Object.entries(U13_POOLS).flatMap(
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
    case "route": // route questions (beats/route, 5 Dec 2026) are written by scripts/u3_pools.py only
      throw new Error("unexpected route item in this unit pool");
    case "draw":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U13_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U13_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  return out;
}

describe("u13 draft pools", () => {
  it("covers exactly the authored Unit 13 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U13_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual({ ...EXPECTED_SIZES, ...QUIZ_SIZES });
  });

  it("drafts a pool for every Unit 13 map node except the ones still waiting", () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u13");
    expect(unit).toBeDefined();
    expect(unit!.nodes.map((node) => node.id).sort()).toEqual([...LESSON_NODES, ...Object.keys(QUIZ_SIZES), ...UNBUILT].sort());
    for (const id of UNBUILT) expect(pathwayNode(id)?.playable, id).toBeUndefined();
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
      expect(entry.id.startsWith("u13-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the textbook check still owed", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      expect(entry.provenance, entry.id).toContain("scripts/u13_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry ch\. 25, section 25\.[23568]/);
    }
  });

  /**
   * CHANGED 13 Dec 2026, owner's rule after playing u13-hemiacetal: an MCQ prompt asks ONE question ("How many atoms
   * form the ring?"), where it used to be a statement and a "Pick ..." instruction. The shared voice lint bans every
   * question mark (it was written for explanations, to stop rhetorical questions), so that one rule is set aside here
   * for the PROMPT only. Every other rule still runs on the prompt, and every rule still runs on each option's
   * explanation and on the brief. scripts/u13_pools.py (lint_copy) holds the prompt to exactly one question mark, at
   * its end, and the test below pins the same shape.
   */
  it("passes the easy MCQ authoring rules, with a question allowed as the prompt", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    const violations = mcqAuthoringViolations(mcqs).filter(
      (violation) => !(violation.rule.startsWith("prompt: ") && violation.rule.includes("no rhetorical questions")),
    );
    expect(violations).toEqual([]);
  });

  it("asks one question in every MCQ prompt, with no Pick instruction and American spelling", () => {
    for (const beat of mcqs) {
      expect(beat.prompt.endsWith("?"), beat.id).toBe(true);
      expect(beat.prompt.split("?").length - 1, beat.id).toBe(1);
      expect(/\bpick\b/i.test(beat.prompt), beat.id).toBe(false);
    }
    // Question ids keep their old spelling (saved progress keys on them), so they are left out of the check.
    const all = JSON.stringify([U13_POOLS, U13_VISUALS, U13_OPTION_TILES]).replace(/u13-[a-z0-9-]+/g, "");
    expect(/centre|oxidis|favour|colour|catalyse|hydrolyse/i.test(all)).toBe(false);
  });

  it("gives every lesson node at least one graded MCQ", () => {
    for (const node of LESSON_NODES) {
      const graded = (U13_POOLS[node] ?? []).filter((entry) => entry.item.kind === "mcq" && entry.item.beat.levels.some((level) => level > 0));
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
    const all = JSON.stringify([U13_POOLS, U13_VISUALS, U13_OPTION_TILES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U13_POOLS)).not.toThrow();
  });
});

describe("u13 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 13 map node", () => {
    for (const node of LESSON_NODES) expect(pathwayNode(node)?.id, node).toBe(node);
  });

  it("opens the lesson from the map for every node whose link is not a kept trainer", () => {
    for (const node of LESSON_NODES) {
      expect(pathwayNode(node)?.playable, node).toEqual({ kind: "beat", id: node });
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

  it("plays the unit exam as its Stage B and C lists, graded items only, every list sampled first", () => {
    const exam = practicePool(checkpointNodeId("u13"));
    const ids = U13_EXAM_SOURCES.flat();
    expect(exam.map((entry) => entry.id).sort()).toEqual([...ids].sort());
    expect(exam.slice(0, U13_EXAM_SOURCES.length).map((entry) => entry.id)).toEqual(U13_EXAM_SOURCES.map((list) => list[0]));
    for (const entry of exam) {
      expect(entry.item.kind, entry.id).toBe("mcq");
      if (entry.item.kind === "mcq") expect(entry.item.beat.levels.some((level) => level > 0), entry.id).toBe(true);
      expect(entry.id.startsWith("u13-fi-"), `${entry.id} is Stage A`).toBe(false);
    }
    expect(isExamRun(checkpointNodeId("u13"))).toBe(true);
  });
});

describe("u13 section quizzes", () => {
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the map, in the plan's order, as quiz nodes on the main line", () => {
    const line = (PATHWAY_UNITS.find((unit) => unit.id === "u13")?.nodes ?? []).filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line).toEqual([
      "u13-fischer", "u13-quiz-a",
      "u13-hemiacetal", "u13-anomers", "u13-mutarotation", "u13-glycoside", "u13-quiz-b",
      "u13-reduction", "u13-oxidation", "u13-periodic", "u13-quiz-c",
    ]);
    for (const id of order) {
      expect(pathwayNode(id)?.role, id).toBe("quiz");
      expect(pathwayNode(id)?.playable, id).toEqual({ kind: "beat", id });
    }
  });

  it("play their own pool as one run, every item a level 2 or 3 MCQ with no hint, carrying the spaced items", () => {
    const lessonIds = new Set(LESSON_NODES.flatMap((node) => (U13_POOLS[node] ?? []).map((entry) => entry.id)));
    for (const id of order) {
      const run = practicePool(id).map((entry) => entry.id);
      expect([...run].sort(), id).toEqual((U13_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run, id).toContain(spaced);
      for (const entry of U13_POOLS[id] ?? []) {
        expect(entry.item.kind, entry.id).toBe("mcq");
        expect(lessonIds.has(entry.id), `${entry.id} replays a lesson item`).toBe(false);
        if (entry.item.kind === "mcq") {
          expect(Math.min(...entry.item.beat.levels), entry.id).toBeGreaterThanOrEqual(2);
          expect(entry.item.beat.brief, entry.id).toBeUndefined();
        }
      }
    }
  });

  it("asks nothing about periodic acid, which no lesson teaches yet", () => {
    for (const id of order) {
      for (const entry of U13_POOLS[id] ?? []) expect(JSON.stringify(entry).toLowerCase(), entry.id).not.toContain("periodic");
    }
  });
});

describe("u13 match board", () => {
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));

  it("exists, and explains every pairing", () => {
    expect(boards.length).toBe(1);
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });
});

describe("u13 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U13_OPTION_TILES[beat.id];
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
    for (const key of [...Object.keys(U13_VISUALS), ...Object.keys(U13_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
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
      const visual = U13_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});
