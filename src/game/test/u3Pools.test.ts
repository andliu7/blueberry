/**
 * Unit 3 (electrophilic aromatic substitution) draft pools (src/game/content/u3/pools.ts).
 *
 * WHAT IS PINNED, mirroring u2Pools.test.ts: the pool contract in
 * content/u1/types.ts (every entry a placeholder, unique ids, an explanation
 * and a provenance on every entry), the easy MCQ authoring rules run
 * unchanged, the exact size of every node, the drawing invariants, and that
 * every node with a pool can actually reach it (a lesson plays its MCQs, and
 * its ladder or board on their own steps). Since the 23 Oct audit (top-25
 * #14) the rate ladder and the class board play in u3-directing; the drafts
 * left in U3_UNWIRED are pinned well formed and, honestly, unplayed.
 *
 * WHAT IS NOT. The chemistry. scripts/u3_pools.py derives it (a substituent
 * classifier, ring path relations, a sigma complex walk and reaction edits,
 * all through RDKit, with every name read back by OPSIN) and refuses to write
 * the file when an authored key disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { lessonMcqBeats, lessonPoolItems, planLesson } from "../beats/template";
import { isExamRun, lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U3_EXAM_SOURCES, U3_OPTION_TILES, U3_POOLS, U3_SORT_FIGURES, U3_UNWIRED, U3_VISUALS } from "../content/u3";
import { PATHWAY_UNITS, checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

/** Fourteen lessons of MCQs. u3-directing gained two entries on 23 Oct: the ladder and the board audit top-25 #14 wires in, and three more on 30 Oct: the reasoning pass (u3-dir-why-nitro, u3-dir-why-fast, u3-dir-bad-count). */
// CHANGED 30 Nov 2026 (UNIT-3-PLAN): u3-directing split three ways (14 to 9; the rate items to u3-activation, the
// two-group items to u3-two-groups), the flip routes left u3-sequencing (6 to 4) for u3-seq-flip, and six new pools.
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u3-arenium": 8,
  "u3-halo": 7,
  "u3-nitration": 7,
  "u3-sulfo": 6,
  "u3-fc-acyl": 7,
  "u3-gk": 6,
  "u3-directing": 9,
  "u3-activation": 8,
  "u3-two-groups": 6,
  // CHANGED 2026-12-05 (orgo2-dec04): + u3-het-draw (the plan's drawing, site from the ring-N walk).
  "u3-hetero-eas": 7,
  "u3-blocking": 6,
  "u3-nitro-red": 6,
  "u3-c-to-ch2": 7,
  "u3-sequencing": 4,
  "u3-seq-flip": 7,
  // CHANGED 2026-12-05 (orgo2-dec04): + the plan's three synthesis gaps, built as route questions (owner default Q12).
  "u3-synthesis": 13, // 10 Dec 2026: three more route questions (propyl, bromopropyl, block)
  "u3-fc-alkyl": 7,
  "u3-benzylic-br": 6,
  "u3-benzylic-ox": 6,
  "u3-birch": 6,
};

/**
 * The four stage quizzes, 30 Nov 2026 (UNIT-3-PLAN "u3-quiz-a" to "u3-quiz-d"): drafts in Unit 1's quiz shape, each a
 * map node with role "quiz" whose own pool plays as one in-a-row run.
 * CHANGED 2026-12-05 (orgo2-dec04): Quiz B has all 9: u3-qb-mech is built as a pick-the-drawn-cation MCQ (owner
 * default Q11: charged drawings stay picked), its forms from the sigma complex walk.
 */
const QUIZ_SIZES: Readonly<Record<string, number>> = { "u3-quiz-a": 8, "u3-quiz-b": 9, "u3-quiz-c": 8, "u3-quiz-d": 9 };
const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
  "u3-quiz-a": ["u3-qa-space-u2-pka", "u3-qa-space-u1-cation"],
  "u3-quiz-b": ["u3-qb-space-directing", "u3-qb-space-u1-shift"],
  "u3-quiz-c": ["u3-qc-space-fc", "u3-qc-space-directing"],
  "u3-quiz-d": ["u3-qd-space-sulfo", "u3-qd-space-flip"],
};

/** Nodes whose map link stays a trainer (sequence or reaction), kept as it was. Their pools play on the lesson route only. */
const TRAINER_LINKED = ["u3-arenium", "u3-halo", "u3-nitration", "u3-sulfo", "u3-fc-acyl", "u3-c-to-ch2"];

/** The non-MCQ entries a lesson carries, and the plan step that plays each (top-25 #14). */
const WIRED: Readonly<Record<string, readonly { readonly id: string; readonly kind: "sort" | "match" | "draw" | "route"; readonly step: string }[]>> = {
  "u3-directing": [{ id: "u3-dir-match-class", kind: "match", step: "poolMatch" }],
  // 30 Nov 2026: the rate ladder moved here from u3-directing; drawings play on the produce step.
  "u3-activation": [
    { id: "u3-dir-ladder-rate", kind: "sort", step: "poolSort" },
    { id: "u3-act-draw-compete", kind: "draw", step: "draw" },
  ],
  "u3-two-groups": [
    { id: "u3-two-match", kind: "match", step: "poolMatch" },
    { id: "u3-two-draw-agree", kind: "draw", step: "draw" },
  ],
  "u3-hetero-eas": [
    { id: "u3-het-match", kind: "match", step: "poolMatch" },
    { id: "u3-het-draw", kind: "draw", step: "draw" },
  ],
  "u3-gk": [
    { id: "u3-gk-match", kind: "match", step: "poolMatch" },
    { id: "u3-gk-draw", kind: "draw", step: "draw" },
  ],
  "u3-seq-flip": [
    { id: "u3-exam-match-flip", kind: "match", step: "poolMatch" },
    { id: "u3-flip-draw-mcba", kind: "draw", step: "draw" },
  ],
  "u3-synthesis": [
    { id: "u3-syn-draw-acylbromo", kind: "draw", step: "draw" },
    // 5 Dec 2026: route questions play on the produce step beside the drawings (template.ts lessonPoolItems).
    { id: "u3-syn-route-acylnitro", kind: "route", step: "draw" },
    { id: "u3-syn-route-nitroacid", kind: "route", step: "draw" },
    { id: "u3-syn-route-propyl", kind: "route", step: "draw" },
    { id: "u3-syn-route-bromoaniline", kind: "route", step: "draw" },
    { id: "u3-syn-route-bromopropyl", kind: "route", step: "draw" },
    { id: "u3-syn-route-block", kind: "route", step: "draw" },
    { id: "u3-syn-draw-pentyl", kind: "draw", step: "draw" },
  ],
};

const LESSON_NODES = Object.keys(EXPECTED_SIZES);

/** Lesson entries and the unwired ladders and boards: every contract below holds for both. */
const entries: readonly (readonly [string, PoolEntry])[] = [...Object.entries(U3_POOLS), ...Object.entries(U3_UNWIRED)].flatMap(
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
    case "route": // route questions (beats/route), Unit 3's synthesis lesson since 5 Dec 2026
      return { id: entry.item.spec.id, node: entry.item.spec.node };
    case "draw": // pool kind added by U1-P3 (2026-10-17); no unit pool here writes one yet
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function conceptIdsOf(entry: PoolEntry): readonly string[] {
  if (entry.item.kind === "mcq") return entry.item.beat.conceptIds;
  if (entry.item.kind === "sort") return entry.item.content.beat.conceptIds;
  if (entry.item.kind === "draw") return entry.item.beat.conceptIds;
  if (entry.item.kind === "route") return entry.item.spec.conceptIds;
  return [];
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U3_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U3_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  for (const [id, cards] of Object.entries(U3_SORT_FIGURES)) {
    for (const [card, tile] of Object.entries(cards)) out.push({ where: `${id}::${card}`, figure: tile.figure });
  }
  return out;
}

describe("u3 draft pools", () => {
  it("covers exactly the authored Unit 3 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U3_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual({ ...EXPECTED_SIZES, ...QUIZ_SIZES });
    expect(Object.keys(U3_UNWIRED)).toEqual(["u3-exam"]);
    // 30 Nov 2026: u3-exam-match-flip moved to u3-seq-flip, and u3-dir-ladder-rate2 to u3-quiz-a.
    expect(U3_UNWIRED["u3-exam"]?.length).toBe(1);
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
      expect(entry.id.startsWith("u3-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the OpenStax check on every entry", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      expect(entry.provenance, entry.id).toContain("scripts/u3_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry 16\.\d+ \(CC BY-NC-SA\), read as a check only/);
      // The pyrrole and pyridine side quest also names the section its site rule was checked against (30 Nov 2026).
      if (entry.id.startsWith("u3-het-")) expect(entry.provenance, entry.id).toContain("OpenStax Organic Chemistry 24.9");
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("keeps every lesson node to MCQs plus its wired ladder or board, with at least one graded question", () => {
    for (const node of LESSON_NODES) {
      const pool = U3_POOLS[node] ?? [];
      const wired = WIRED[node] ?? [];
      for (const entry of pool) expect(entry.item.kind, entry.id).toBe(wired.find((w) => w.id === entry.id)?.kind ?? "mcq");
      for (const w of wired) expect(pool.some((entry) => entry.id === w.id), `${node} lost ${w.id}`).toBe(true);
      const graded = pool.filter((entry) => entry.item.kind === "mcq" && entry.item.beat.levels.some((level) => level > 0));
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

  it("files every item under CONCEPTS ids", () => {
    const known = new Set(Object.keys(CONCEPTS));
    for (const [, entry] of entries) {
      const ids = conceptIdsOf(entry);
      if (entry.item.kind !== "match") expect(ids.length, entry.id).toBeGreaterThan(0);
      for (const id of ids) expect(known.has(id), `${entry.id} ${id}`).toBe(true);
    }
  });

  it("has no em dash anywhere", () => {
    const all = JSON.stringify([U3_POOLS, U3_VISUALS, U3_OPTION_TILES, U3_SORT_FIGURES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U3_POOLS, U3_UNWIRED)).not.toThrow();
  });
});

describe("u3 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 3 map node", () => {
    for (const node of LESSON_NODES) expect(pathwayNode(node)?.id, node).toBe(node);
  });

  it("plays every lesson pool entry inside that node's lesson: MCQs as quick questions, the ladder or board on its own step", () => {
    for (const node of LESSON_NODES) {
      const ids = new Set([
        ...lessonMcqBeats(node).map((beat) => beat.id),
        ...lessonPoolItems(node, "sort").map((entry) => entry.id),
        ...lessonPoolItems(node, "match").map((entry) => entry.id),
        ...lessonPoolItems(node, "draw").map((entry) => entry.id),
      ]);
      for (const entry of lessonPool(node)) expect(ids.has(entry.id), `${node} drops ${entry.id}`).toBe(true);
      expect(lessonPool(node).length, node).toBe(EXPECTED_SIZES[node]);
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds.includes("mcq") || kinds.includes("meet"), `${node} plan ${kinds.join(",")}`).toBe(true);
      for (const w of WIRED[node] ?? []) expect(kinds, `${node} plan ${kinds.join(",")}`).toContain(w.step);
    }
  });

  it("opens the lesson from the map for every node whose link is not a kept trainer", () => {
    for (const node of LESSON_NODES) {
      const link = pathwayNode(node)?.playable;
      if (TRAINER_LINKED.includes(node)) {
        expect(link?.kind === "sequence" || link?.kind === "reaction", `${node} lost its trainer link`).toBe(true);
      } else {
        expect(link, node).toEqual({ kind: "beat", id: node });
      }
    }
  });

  // CHANGED 2026-12-05 (orgo2-dec04): the checkpoint plays the plan's chosen 20 (U3_EXAM_SOURCES) as a whole exam.
  it("plays the plan's 20 on the Unit 3 checkpoint, none from a side quest, and the unwired board reaches no student", () => {
    const exam = practicePool(checkpointNodeId("u3")).map((entry) => entry.id);
    expect([...exam].sort()).toEqual(U3_EXAM_SOURCES.flat().slice().sort());
    expect(exam.length).toBe(20);
    expect(isExamRun(checkpointNodeId("u3"))).toBe(true);
    expect(exam.at(-1)).toBe("u3-syn-route-bromoaniline");
    const side = new Set(["u3-hetero-eas", "u3-gk", "u3-benzylic-br", "u3-birch"].flatMap((node) => (U3_POOLS[node] ?? []).map((entry) => entry.id)));
    for (const id of exam) expect(side.has(id), id).toBe(false);
    const played = new Set([...LESSON_NODES, ...Object.keys(QUIZ_SIZES)].flatMap((node) => [...lessonPool(node), ...practicePool(node)].map((entry) => entry.id)));
    for (const entry of U3_UNWIRED["u3-exam"] ?? []) expect(played.has(entry.id), entry.id).toBe(false);
  });
});

describe("u3 stage quizzes", () => {
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the map, in the plan's order, as quiz nodes on the main line", () => {
    const line = (PATHWAY_UNITS.find((unit) => unit.id === "u3")?.nodes ?? []).filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line).toEqual([
      "u3-arenium", "u3-directing", "u3-activation", "u3-two-groups", "u3-quiz-a",
      "u3-halo", "u3-nitration", "u3-sulfo", "u3-fc-alkyl", "u3-fc-acyl", "u3-quiz-b",
      "u3-nitro-red", "u3-c-to-ch2", "u3-benzylic-ox", "u3-quiz-c",
      "u3-sequencing", "u3-blocking", "u3-seq-flip", "u3-synthesis", "u3-quiz-d",
    ]);
    for (const id of order) {
      expect(pathwayNode(id)?.role, id).toBe("quiz");
      expect(pathwayNode(id)?.playable, id).toEqual({ kind: "beat", id });
    }
    // The plan's side quests hang in the stage whose content they use.
    expect(pathwayNode("u3-benzylic-br")?.after).toEqual(["u3-benzylic-ox"]);
    expect(pathwayNode("u3-birch")?.after).toEqual(["u3-c-to-ch2"]);
  });

  it("play their own pool as one run, every item at level 2 or 3, with the plan's spaced items and production last", () => {
    for (const id of order) {
      const run = practicePool(id).map((entry) => entry.id);
      expect([...run].sort(), id).toEqual((U3_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run, id).toContain(spaced);
      for (const entry of U3_POOLS[id] ?? []) {
        const levels = entry.item.kind === "mcq" || entry.item.kind === "draw" ? entry.item.beat.levels : [2];
        expect(Math.min(...levels), entry.id).toBeGreaterThanOrEqual(2);
      }
      expect((U3_POOLS[id] ?? []).at(-1)?.item.kind, id).toBe("draw");
    }
  });
});

describe("u3 sort ladders and match boards", () => {
  const sorts = entries.flatMap(([, entry]) => (entry.item.kind === "sort" ? [entry.item.content] : []));
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));

  it("exist, so these blocks cannot pass vacuously", () => {
    expect(sorts.length).toBeGreaterThan(0);
    expect(boards.length).toBeGreaterThan(0);
  });

  it("render the order the judge grades against, with a reason on every card", () => {
    for (const content of sorts) {
      expect(content.beat.order, content.beat.id).toEqual(content.spec.correctOrder);
      for (const item of content.beat.items) expect(item.why?.trim(), `${content.beat.id}::${item.id}`).toBeTruthy();
    }
  });

  it("draw every sort card", () => {
    for (const content of sorts) {
      const drawn = U3_SORT_FIGURES[content.beat.id];
      expect(drawn, content.beat.id).toBeDefined();
      expect(Object.keys(drawn ?? {}).sort()).toEqual(content.beat.items.map((item) => item.id).sort());
    }
  });

  it("explain every pairing on every board", () => {
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });
});

describe("u3 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U3_OPTION_TILES[beat.id];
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
    for (const key of [...Object.keys(U3_VISUALS), ...Object.keys(U3_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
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
      for (const ring of figure.rings ?? []) {
        expect(ring.x - ring.r, where).toBeGreaterThanOrEqual(0);
        expect(ring.x + ring.r, where).toBeLessThanOrEqual(FIGURE_WIDTH);
        expect(ring.y - ring.r, where).toBeGreaterThanOrEqual(0);
        expect(ring.y + ring.r, where).toBeLessThanOrEqual(FIGURE_HEIGHT);
      }
    }
  });

  it("never captions the question drawing with the right option's text", () => {
    for (const beat of mcqs) {
      const right = beat.options.find((option) => option.id === beat.correctOptionId)?.text.toLowerCase() ?? "";
      const visual = U3_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});
