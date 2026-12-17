/**
 * Unit 6 (spectroscopy and structure determination) draft pools (src/game/content/u6/pools.ts).
 *
 * WHAT IS PINNED, mirroring u4Pools.test.ts: the pool contract in
 * content/u1/types.ts (every entry a placeholder, unique ids, an explanation
 * and a provenance on every entry), the easy MCQ authoring rules run
 * unchanged, the exact size of every node, the drawing invariants, and that
 * every node with a pool can actually reach it (a lesson plays its MCQs).
 * The splitting board plays in u6-hnmr (audit 23 Oct, top-25 #14); the one
 * board left in U6_UNWIRED is pinned well formed and, honestly, unplayed.
 * u6-ir went live on 24 Oct 2026 when the owner signed off its band numbers
 * (audit top-25 #9): it plays its MCQs and the IR board (beats/match/boards.ts),
 * and every IR item cites OpenStax and the sign-off. Since 30 Nov 2026 the
 * three stage quizzes play as runs and the Unit 6 checkpoint plays the plan's
 * 20-item mix (U6_EXAM_SOURCES), ending on a full structure drawing.
 *
 * CONCEPT IDS. CONCEPTS has no spectroscopy concept, so Unit 6 borrows three
 * TOPICS ids as stand-ins, as Unit 2 does for NMR, and the IR questions
 * a fourth, spectroscopy_ir. Any other id must be a CONCEPTS id.
 *
 * WHAT IS NOT. The chemistry. scripts/u6_pools.py derives it (degrees of
 * unsaturation two ways, RDKit equivalence classes, n + 1 counts, graph
 * distances, isotope clusters from RDKit's abundance table, conjugation
 * flags; every name read back by OPSIN) and refuses to write the file when an
 * authored key disagrees.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { IR_SIGNAL_BOARD } from "../beats/match/boards";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { axisOf, plotValues } from "../beats/mcq/spectraPlot";
import { lessonMcqBeats, planLesson } from "../beats/template";
import { isExamRun, lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import type { PoolEntry } from "../content/u1/types";
import { U6_OPTION_TILES, U6_POOLS, U6_UNWIRED, U6_VISUALS } from "../content/u6";
import { checkpointNodeId, pathwayNode } from "../demo/pathwayMap";
import { FIGURE_HEIGHT, FIGURE_WIDTH, type Figure } from "../onboarding/figures";

/**
 * Seven lessons. u6-hnmr went from 9 to 12 on 23 Oct (audit: the chloroethane
 * triplet and quartet items, and the splitting board). u6-ir joined on 24 Oct
 * with 9: the six questions held for sign-off plus the C-H, N-H count and C=O
 * shift questions (audit top-25 #9), and went to 10 the same day with the
 * 1500 line question the owner's sign-off names.
 */
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u6-dou": 8,
  "u6-ir": 10,
  // 30 Nov 2026 (UNIT-6-PLAN): the five splitting items and the splitting board moved to u6-split, 12 to 6.
  "u6-hnmr": 6,
  "u6-cnmr": 8,
  // 5 Dec 2026 round 2: three fragmentation items (alpha cleavage, McLafferty, an isomer read off the plot).
  "u6-ms": 11,
  "u6-2d": 6,
  "u6-uv": 6,
  // The seven lessons added 30 Nov 2026. u6-rxn-spectra is 4 generated entries plus 6 product questions.
  // CHANGED 5 Dec 2026 (orgo2-dec04, piece units-6-7): each of shift, topicity, pieces, isomers, solve and
  // rxn-spectra opens on a worked example; shift gains the ppm-range board and topicity its drawing.
  // Round 2 adds two complex-splitting items (doublet of doublets, doublet of triplets).
  "u6-split": 12,
  "u6-shift": 9,
  "u6-topicity": 8,
  "u6-pieces": 8,
  "u6-isomers": 8,
  // Round 3 (10 Dec 2026): five structure-from-spectra drawings, no options and no data card.
  "u6-solve": 12,
  "u6-rxn-spectra": 11,
  // The three stage quizzes (30 Nov 2026, UNIT-6-PLAN Checkpoints: 7, 8 and 8 items) and the one exam-only item.
  "u6-quiz-a": 7,
  "u6-quiz-b": 8,
  "u6-quiz-c": 8,
  "u6-check": 1,
};

/** Nodes that play the seven-slot lesson; the rest have role "practice" and play their pool as a run. */
const QUIZ_NODES = ["u6-quiz-a", "u6-quiz-b", "u6-quiz-c"];
const EXAM_KEY = "u6-check";
const LESSON_NODES = Object.keys(EXPECTED_SIZES).filter(
  (node) => node !== EXAM_KEY && !QUIZ_NODES.includes(node) && pathwayNode(node)?.role !== "practice",
);
const RUN_NODES = Object.keys(EXPECTED_SIZES).filter((node) => pathwayNode(node)?.role === "practice");

const TOPIC_STAND_INS = ["degrees_of_unsaturation", "spectroscopy_nmr", "structure_determination", "spectroscopy_ir"];

/** The pool boards (top-25 #14 and the 30 Nov lessons). */
const LESSON_BOARDS: Readonly<Record<string, string>> = {
  "u6-split": "u6-exam-match-split",
  "u6-pieces": "u6-pc-match",
  "u6-solve": "u6-solve-order",
  // 5 Dec 2026: the ppm-range board, order only (owner question 21).
  "u6-shift": "u6-shift-board",
};

/** The drawings, one per lesson that has one (the plan's L3 items, played at level 2 like every unit's drawings). */
const LESSON_DRAWS: Readonly<Record<string, string>> = {
  "u6-split": "u6-split-draw-tbubr",
  "u6-shift": "u6-shift-draw-ester",
  "u6-pieces": "u6-pc-draw-ether",
  "u6-isomers": "u6-iso-draw",
  "u6-rxn-spectra": "u6-rx-draw-ketone",
  // 5 Dec 2026: the topicity drawing, graded without stereo.
  "u6-topicity": "u6-top-draw",
};
// Round 3 (10 Dec 2026, critic): the worked example is a drawing now, and five unaided ones follow.
const SPEC_DRAWS = ["u6-solve-spec-pentanone", "u6-solve-spec-butanone", "u6-solve-spec-ester", "u6-solve-spec-benzyl", "u6-solve-spec-acph"];
const SOLVE_DRAWS = ["u6-solve-worked", "u6-solve-tbuoh", "u6-solve-cumene", ...SPEC_DRAWS];
/** The quiz drawings: one in quiz A and B, two full structures in quiz C (the plan). */
const QUIZ_DRAWS: Readonly<Record<string, readonly string[]>> = {
  "u6-quiz-a": ["u6-qa-draw"],
  "u6-quiz-b": ["u6-qb-draw"],
  "u6-quiz-c": ["u6-qc-draw-aryl", "u6-qc-draw-butanol"],
};

/** Lesson entries and the unwired board: every contract below holds for both. */
const entries: readonly (readonly [string, PoolEntry])[] = [
  ...Object.entries(U6_POOLS),
  ...Object.entries(U6_UNWIRED),
].flatMap(([node, pool]) => pool.map((entry) => [node, entry] as const));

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
    case "nmrProduct": // content/u6/nmrProduct.ts: six play in u6-rxn-spectra since 30 Nov 2026
      return { id: entry.item.question.id, node: "u6-rxn-spectra" };
    case "route": // route questions (beats/route, 5 Dec 2026) are written by scripts/u3_pools.py only
      throw new Error("unexpected route item in this unit pool");
    case "draw":
      return { id: entry.item.beat.id, node: entry.item.beat.node };
  }
}

function everyFigure(): readonly { readonly where: string; readonly figure: Figure }[] {
  const out: { where: string; figure: Figure }[] = [];
  for (const [id, visual] of Object.entries(U6_VISUALS)) {
    for (const { where, figure } of figuresOf(visual)) out.push({ where: `${id} ${where}`, figure });
  }
  for (const [id, tiles] of Object.entries(U6_OPTION_TILES)) {
    for (const [option, tile] of Object.entries(tiles)) out.push({ where: `${id}::${option}`, figure: tile.figure });
  }
  return out;
}

describe("u6 draft pools", () => {
  it("covers exactly the authored Unit 6 nodes, at the authored sizes", () => {
    const sizes = Object.fromEntries(Object.entries(U6_POOLS).map(([node, pool]) => [node, pool.length]));
    expect(sizes).toEqual(EXPECTED_SIZES);
    expect(Object.keys(U6_UNWIRED)).toEqual(["u6-exam"]);
    expect(U6_UNWIRED["u6-exam"]?.length).toBe(1);
  });

  it("cites the band numbers on every IR question and records the owner's sign-off", () => {
    for (const entry of U6_POOLS["u6-ir"] ?? []) {
      expect(entry.provenance, entry.id).toContain("(sections 12.7, 12.8, 19.14, 20.8 and 21.10, CC BY-NC-SA)");
      expect(entry.provenance, entry.id).toContain("Signed off by the owner 24 Oct 2026");
    }
  });

  it("teaches each band the owner signed off: C=O shifts, the 1500 and 3000 lines, broad O-H, N-H count, the nitrile", () => {
    const ids = (U6_POOLS["u6-ir"] ?? []).map((entry) => entry.id);
    for (const id of ["u6-ir-meet", "u6-ir-carbonyl", "u6-ir-ch", "u6-ir-1500", "u6-ir-alcohol", "u6-ir-acid", "u6-ir-amine", "u6-ir-nitrile"]) {
      expect(ids, id).toContain(id);
    }
  });

  it("gives the alcohol O-H one range, 3400 to 3650, in the pool and on the match board", () => {
    const alcohol = IR_SIGNAL_BOARD.decoys?.find((d) => d.id === "alcohol")?.why ?? "";
    expect(alcohol).toContain("3400 to 3650");
    const text = JSON.stringify(U6_POOLS["u6-ir"] ?? []);
    expect(text).toContain("3400 to 3650");
    expect(text).not.toMatch(/alcohol[^"]{0,40}3300/i);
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
      expect(entry.id.startsWith("u6-"), entry.id).toBe(true);
      const beat = idAndNode(entry);
      expect(beat.id, entry.id).toBe(entry.id);
      expect(beat.node, entry.id).toBe(node);
    }
  });

  it("carries an explanation and a provenance naming the script and the textbook check still owed", () => {
    for (const [, entry] of entries) {
      expect(entry.explanation.trim(), entry.id).not.toBe("");
      if (entry.item.kind === "nmrProduct") {
        // The product questions come from the Spectra tab's own generator.
        expect(entry.provenance, entry.id).toContain("scripts/gen_spectra.py");
        continue;
      }
      expect(entry.provenance, entry.id).toContain("scripts/u6_pools.py");
      expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry ch\. \d+/);
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqs.length).toBeGreaterThan(0);
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("keeps every node to MCQs, bar its named board, drawings and product questions, with at least one graded question", () => {
    for (const node of Object.keys(EXPECTED_SIZES)) {
      const pool = U6_POOLS[node] ?? [];
      for (const entry of pool) {
        const kind =
          entry.id === LESSON_BOARDS[node]
            ? "match"
            : entry.id === LESSON_DRAWS[node] || (node === "u6-solve" && SOLVE_DRAWS.includes(entry.id)) || (QUIZ_DRAWS[node] ?? []).includes(entry.id)
              ? "draw"
              : entry.id.startsWith("u6-nmr-prod-")
                ? "nmrProduct"
                : "mcq";
        expect(entry.item.kind, entry.id).toBe(kind);
      }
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

  it("files every item under CONCEPTS ids, plus only the three named topic stand-ins", () => {
    for (const id of TOPIC_STAND_INS) expect(Object.keys(TOPICS), id).toContain(id);
    const known = new Set([...Object.keys(CONCEPTS), ...TOPIC_STAND_INS]);
    for (const beat of mcqs) {
      expect(beat.conceptIds.length, beat.id).toBeGreaterThan(0);
      for (const id of beat.conceptIds) expect(known.has(id), `${beat.id} ${id}`).toBe(true);
    }
  });

  it("has no em dash anywhere", () => {
    const all = JSON.stringify([U6_POOLS, U6_UNWIRED, U6_VISUALS, U6_OPTION_TILES]);
    expect(all.includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no node or id collision", () => {
    expect(() => mergePools(U1_POOLS, U6_POOLS, U6_UNWIRED)).not.toThrow();
  });
});

describe("u6 pools are reachable", () => {
  it("keys every lesson pool to a real Unit 6 map node that opens its lesson", () => {
    for (const node of LESSON_NODES) {
      expect(pathwayNode(node)?.id, node).toBe(node);
      expect(pathwayNode(node)?.playable, node).toEqual({ kind: "beat", id: node });
    }
  });

  it("plays every lesson pool's MCQs inside that node's lesson", () => {
    for (const node of LESSON_NODES) {
      const ids = new Set(lessonMcqBeats(node).map((beat) => beat.id));
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      for (const entry of lessonPool(node)) {
        if (entry.item.kind === "match") expect(kinds, `${node} drops ${entry.id}`).toContain("poolMatch");
        else if (entry.item.kind === "draw") expect(kinds, `${node} drops ${entry.id}`).toContain("draw");
        else expect(ids.has(entry.id), `${node} drops ${entry.id}`).toBe(true);
      }
      expect(lessonPool(node).length, node).toBe(EXPECTED_SIZES[node]);
      expect(kinds.includes("mcq") || kinds.includes("meet"), `${node} plan ${kinds.join(",")}`).toBe(true);
    }
  });

  it("plays every run node's whole pool, in authored order, as its practice run", () => {
    expect(RUN_NODES.sort()).toEqual(["u6-isomers", "u6-rxn-spectra", "u6-shift", "u6-solve", "u6-split", "u6-topicity"]);
    for (const node of RUN_NODES) {
      expect(practicePool(node).map((entry) => entry.id), node).toEqual((U6_POOLS[node] ?? []).map((entry) => entry.id));
      expect(practicePool(node).length, node).toBe(EXPECTED_SIZES[node]);
    }
  });

  it("plays the chloroethane triplet and quartet before the septet and sextet", () => {
    // In u6-split since 30 Nov 2026, a run that plays its pool in order.
    const order = (U6_POOLS["u6-split"] ?? []).map((entry) => entry.id);
    expect(order.includes("u6-split-meet") && order.indexOf("u6-split-meet") === 0).toBe(true);
    for (const basic of ["u6-hnmr-triplet", "u6-hnmr-quartet"]) {
      expect(order.indexOf(basic), basic).toBeGreaterThanOrEqual(0);
      expect(order.indexOf(basic), basic).toBeLessThan(order.indexOf("u6-hnmr-septet"));
      expect(order.indexOf(basic), basic).toBeLessThan(order.indexOf("u6-hnmr-sextet"));
    }
  });

  it("opens the IR lesson from the map: its MCQs, then the IR board", () => {
    expect(pathwayNode("u6-ir")?.playable).toEqual({ kind: "beat", id: "u6-ir" });
    const steps = planLesson("u6-ir")?.steps ?? [];
    expect(steps.map((step) => step.beat.kind)).toEqual(["meet", "mcq", "match"]);
  });

  it("plays each stage quiz from the map as a run of its whole pool, in authored order, with no hint on any item", () => {
    for (const node of QUIZ_NODES) {
      expect(pathwayNode(node)?.role, node).toBe("quiz");
      expect(pathwayNode(node)?.playable, node).toEqual({ kind: "beat", id: node });
      expect(practicePool(node, undefined, new Set()).map((entry) => entry.id), node).toEqual((U6_POOLS[node] ?? []).map((entry) => entry.id));
      for (const entry of U6_POOLS[node] ?? []) {
        if (entry.item.kind === "draw") expect(entry.item.beat.brief, entry.id).toBeUndefined();
        if (entry.item.kind === "mcq") {
          expect(entry.item.beat.brief, entry.id).toBeUndefined();
          expect(Math.min(...entry.item.beat.levels), entry.id).toBeGreaterThanOrEqual(2);
        }
      }
    }
    // The plan's spaced items, each in the quiz it names.
    const spaced: Readonly<Record<string, readonly string[]>> = {
      "u6-quiz-a": ["u6-qa-space-u1-conj"],
      "u6-quiz-b": ["u6-qb-space-dou", "u6-qb-space-cnmr", "u6-qb-space-u2-ring"],
      "u6-quiz-c": ["u6-qc-space-split", "u6-qc-space-ir", "u6-qc-space-u5-ox"],
    };
    for (const [node, ids] of Object.entries(spaced)) {
      const own = (U6_POOLS[node] ?? []).map((entry) => entry.id);
      for (const id of ids) expect(own, `${node} ${id}`).toContain(id);
    }
  });

  it("plays the Unit 6 checkpoint as the plan's 20-item mix from all three sections, ending on a full structure drawing", () => {
    const check = checkpointNodeId("u6");
    const pool = practicePool(check, undefined, new Set());
    expect(isExamRun(check)).toBe(true);
    expect(pool).toHaveLength(20);
    expect(pool[pool.length - 1]?.id).toBe("u6-solve-cumene");
    const ids = new Set(pool.map((entry) => entry.id));
    for (const id of ["u6-ir-acid", "u6-ir-carbonyl", "u6-qc-space-u5-ox", "u6-ex-space-u1-conj"]) expect(ids.has(id), id).toBe(true);
    // Side quests and the unwired board stay off unless a syllabus covers them.
    for (const node of ["u6-ms", "u6-2d", "u6-uv", "u6-topicity"]) {
      for (const entry of U6_POOLS[node] ?? []) expect(ids.has(entry.id), entry.id).toBe(false);
    }
    for (const entry of U6_UNWIRED["u6-exam"] ?? []) expect(ids.has(entry.id), entry.id).toBe(false);
    for (const entry of pool) {
      if (entry.item.kind === "mcq") expect(entry.item.beat.levels.some((level) => level > 0), entry.id).toBe(true);
    }
  });

  it("plays the unwired board nowhere", () => {
    const sources = [...LESSON_NODES, checkpointNodeId("u6")];
    const played = new Set(sources.flatMap((node) => [...lessonPool(node), ...practicePool(node)].map((entry) => entry.id)));
    for (const entry of U6_UNWIRED["u6-exam"] ?? []) expect(played.has(entry.id), entry.id).toBe(false);
  });
});

describe("u6 match boards", () => {
  const boards = entries.flatMap(([, entry]) => (entry.item.kind === "match" ? [entry.item.board] : []));

  it("exist, so this block cannot pass vacuously", () => {
    expect(boards.length).toBe(5);
  });

  it("explain every pairing on every board", () => {
    for (const board of boards) {
      expect(Object.keys(board.whyByPrompt).length, board.beatId).toBe(board.answer.prompts.length);
      for (const why of Object.values(board.whyByPrompt)) expect(why.trim(), board.beatId).not.toBe("");
    }
  });
});

describe("u6 drawings", () => {
  it("give every MCQ a registered question drawing, and every tiled MCQ a full set of distinct, named options", () => {
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), `${beat.id} would reach a student as prose`).not.toBeNull();
      const tiles = U6_OPTION_TILES[beat.id];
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
    for (const key of [...Object.keys(U6_VISUALS), ...Object.keys(U6_OPTION_TILES)]) expect(ids.has(key), key).toBe(true);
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
      const visual = U6_VISUALS[beat.id];
      const captions =
        visual === undefined ? [] : visual.kind === "pair" ? [visual.a.name, visual.b.name] : visual.kind === "structure" ? [visual.name] : [];
      for (const caption of captions) {
        expect((caption ?? "").toLowerCase().includes(right), `${beat.id}: caption "${caption}" names the answer`).toBe(false);
      }
    }
  });
});

/*
 * Round 2 (5 Dec 2026, orgo2-dec04 units-6-7): Unit 6 shows real spectra.
 * scripts/u6_pools.py spectra_visual writes them; these pins hold the shape
 * the card draws and the claims the prompts make about them.
 */
describe("u6 drawn spectra", () => {
  // MCQ visuals sit in U6_VISUALS; a drawing carries its own on the beat.
  const drawVisuals = entries.flatMap(([, e]) => (e.item.kind === "draw" ? [[e.item.beat.id, e.item.beat.visual] as const] : []));
  const withSpectra = [...Object.entries(U6_VISUALS), ...drawVisuals].filter(([, v]) => v.kind !== "scheme" && v.spectra !== undefined);

  const drawVisual = (id: string) => drawVisuals.find(([x]) => x === id)?.[1];

  it("the worked structure example is a drawing under IR, 13C and 1H, with its steps before the answer", () => {
    const v = drawVisual("u6-solve-worked")!;
    expect(v.kind).toBe("structure");
    if (v.kind === "scheme") return;
    expect(v.spectra?.panels.map((p) => p.kind)).toEqual(["ir", "c13", "h1"]);
    expect(v.steps?.length).toBe(6);
    for (const id of ["u6-pc-worked", "u6-iso-worked", "u6-rx-worked", "u6-shift-worked", "u6-top-worked"]) {
      const w = U6_VISUALS[id]!;
      expect(w.kind !== "scheme" && (w.steps?.length ?? 0) >= 3, id).toBe(true);
    }
  });

  it("at least twenty questions draw spectra, every value on its axis, every 1H integration summing to the formula's H", () => {
    expect(withSpectra.length).toBeGreaterThanOrEqual(20);
    for (const [id, v] of withSpectra) {
      if (v.kind === "scheme" || v.spectra === undefined) continue;
      for (const panel of v.spectra.panels) {
        const axis = axisOf(panel);
        const lo = Math.min(axis.left, axis.right);
        const hi = Math.max(axis.left, axis.right);
        for (const x of plotValues(panel)) expect(x >= lo && x <= hi, `${id} ${panel.kind} ${x}`).toBe(true);
        if (panel.kind === "h1" && v.spectra.formula !== undefined) {
          const h = /H_?\{?(\d+)\}?/.exec(v.spectra.formula);
          const total = panel.signals.reduce((n, s) => n + s.nH, 0);
          expect(total, id).toBe(Number(h?.[1] ?? 1));
        }
      }
    }
  });

  it("the McLafferty and alpha cleavage items plot the derived m/z values", () => {
    const v = U6_VISUALS["u6-ms-mclafferty"]!;
    if (v.kind === "scheme") throw new Error("scheme");
    const ms = v.spectra?.panels[0];
    expect(ms?.kind).toBe("ms");
    if (ms?.kind === "ms") expect(ms.peaks.map((p) => p.at)).toEqual([43, 58, 85, 100]);
  });

  it("the ppm-range board plays right after the worked example, as the run's first counted item", () => {
    const ids = (U6_POOLS["u6-shift"] ?? []).map((e) => idAndNode(e).id);
    expect(ids.slice(0, 2)).toEqual(["u6-shift-worked", "u6-shift-board"]);
  });
  // Round 2 rerun (10 Dec 2026): every plotted NMR shift is a measured one
  // (scripts/u6_nmr_reference.json, gated against the predictor in u6_pools.py).
  it("plots measured NMR shifts: pinacolone's quaternary C at 44 ppm, not in the C-O range", () => {
    for (const [id, v] of withSpectra) {
      if (v.kind === "scheme" || v.spectra === undefined) continue;
      // Round 3: 1H only from CDCl3 spectra. 2-methoxypropane has none, so it is plotted, and captioned, as estimated.
      const want = id === "u6-qc-iso" ? /^Shifts estimated from the structure\./ : /^Measured shifts\./;
      if (v.spectra.panels.some((p) => p.kind === "c13" || p.kind === "h1")) expect(v.spectra.caption, id).toMatch(want);
      // Round 3 rerun: each tab carries its own line. IR is simulated; 13C is always measured,
      // so "estimated" and the O-H note belong to the 1H tab alone.
      for (const p of v.spectra.panels) {
        if (p.kind === "ms" || !v.spectra.panels.some((q) => q.kind === "c13" || q.kind === "h1")) continue;
        const line = v.spectra.captions?.[p.kind];
        if (p.kind === "ir") expect(line, id).toBe("Simulated from the structure.");
        if (p.kind === "c13") expect(line, id).toBe("Measured shifts.");
        if (p.kind === "h1") expect(line, id).toBe(v.spectra.caption);
      }
    }
    const v = drawVisual("u6-solve-worked")!;
    if (v.kind === "scheme") throw new Error("scheme");
    const c13 = v.spectra?.panels.find((p) => p.kind === "c13");
    if (c13?.kind !== "c13") throw new Error("no 13C panel");
    expect(c13.peaks.map((p) => p.at).sort((a, b) => b - a)).toEqual([212.8, 44.3, 26.5, 24.5]);
  });

  // Round 3 (10 Dec 2026, critic): structure from spectra is drawn, unaided, with the peaks numbered.
  it("solves five structures from the formula and the plots alone, easier first, every peak numbered", () => {
    const ids = (U6_POOLS["u6-solve"] ?? []).map((e) => idAndNode(e).id);
    expect(ids[0]).toBe("u6-solve-worked");
    expect(ids.slice(-5)).toEqual(SPEC_DRAWS);
    const levels: number[] = [];
    for (const id of SPEC_DRAWS) {
      const e = (U6_POOLS["u6-solve"] ?? []).find((x) => idAndNode(x).id === id)!;
      if (e.item.kind !== "draw") throw new Error(id);
      const beat = e.item.beat;
      levels.push(beat.levels[0] ?? 0);
      expect(beat.prompt, id).toMatch(/^C\S+\. Read the spectra and draw the structure\.$/);
      const v = beat.visual;
      if (v.kind === "scheme" || v.spectra === undefined) throw new Error(id);
      expect(v.spectra.caption, id).toMatch(/^Measured shifts\./);
      for (const p of v.spectra.panels) {
        if (p.kind === "c13") for (const k of p.peaks) expect(k.label, id).toBe(k.at.toFixed(0));
        if (p.kind === "h1") for (const sg of p.signals) expect(sg.label, id).toBe(sg.broad === true ? undefined : sg.at.toFixed(1));
      }
      expect((v.steps ?? []).length, id).toBeGreaterThanOrEqual(5);
    }
    expect([...levels].sort()).toEqual(levels);
    // Methyl acetate and 2-methoxypropane: the 1H the critic flagged is gone.
    const all = JSON.stringify(U6_POOLS) + JSON.stringify(U6_VISUALS);
    expect(all).not.toContain('"at":0.93');
    expect(all).not.toContain('"at":3.85');
  });

  it("u6-split-dt names n + 1 over three neighbours as a quartet, never a sextet", () => {
    const e = (U6_POOLS["u6-split"] ?? []).find((x) => idAndNode(x).id === "u6-split-dt");
    const text = JSON.stringify(e);
    expect(text).not.toMatch(/sextet/i);
    expect(text).toContain("would say quartet");
  });
});
