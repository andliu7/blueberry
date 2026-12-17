/**
 * Unit 12 (pericyclic reactions) draft pools (src/game/content/u12/pools.ts), 10 Dec 2026.
 *
 * WHAT IS PINNED, mirroring u13Pools.test.ts: the pool contract in
 * content/u1/types.ts, the easy MCQ authoring rules, the exact size of every
 * node, that each lesson opens on a worked example with its steps and gets
 * no easier as it goes, and that every lesson opens from the map.
 *
 * WHAT IS NOT. The chemistry. scripts/u12_pools.py derives it and refuses to
 * write the file when an authored key disagrees, or when a named OpenStax
 * example does not come out as the book says.
 */

import { describe, expect, it } from "vitest";

import { CONCEPTS, TOPICS } from "@blueberry/curriculum";
import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";
import { lessonMcqBeats, lessonPoolItems, planLesson } from "../beats/template";
import { gradeDrawing, namedMiss } from "../beats/draw/grade";
import { lessonPool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U1_POOLS, mergePools } from "../content/u1";
import { U12_OPTION_TILES, U12_POOLS, U12_VISUALS } from "../content/u12";
import { pathwayNode } from "../demo/pathwayMap";

// Round 3 (10 Dec 2026, critic r2): u12-da gained the diene-rate item and the drawn endo adduct; u12-22 and u12-15h
// were built.
const EXPECTED_SIZES: Readonly<Record<string, number>> = {
  "u12-da": 11,
  "u12-22": 8,
  "u12-electro": 7,
  "u12-cope": 6,
  "u12-claisen": 6,
  "u12-15h": 6,
};
const LESSON_NODES = Object.keys(EXPECTED_SIZES);
/** Nodes with no pool yet: they stay unplayable on the map. */
const UNBUILT = ["u12-dipolar", "u12-wh"];
const TOPIC_STAND_INS = ["diels_alder", "conjugation_and_mo", "structure_and_bonding"];

const mcqs: readonly McqBeat[] = Object.values(U12_POOLS).flatMap((pool) =>
  pool.flatMap((entry) => (entry.item.kind === "mcq" ? [entry.item.beat] : [])),
);

describe("u12 draft pools", () => {
  it("covers exactly the authored nodes, at the authored sizes", () => {
    expect(Object.fromEntries(Object.entries(U12_POOLS).map(([node, pool]) => [node, pool.length]))).toEqual(EXPECTED_SIZES);
  });

  it("keeps every entry a placeholder with an explanation and a provenance naming the script and OpenStax", () => {
    for (const pool of Object.values(U12_POOLS)) {
      for (const entry of pool) {
        expect(entry.placeholder, entry.id).toBe(true);
        expect(entry.id.startsWith("u12-"), entry.id).toBe(true);
        expect(entry.explanation.trim(), entry.id).not.toBe("");
        expect(entry.provenance, entry.id).toContain("scripts/u12_pools.py");
        expect(entry.provenance, entry.id).toMatch(/OpenStax Organic Chemistry section (14\.5|30\.[23678])/);
      }
    }
  });

  it("passes the easy MCQ authoring rules, unchanged", () => {
    expect(mcqAuthoringViolations(mcqs)).toEqual([]);
  });

  it("opens each lesson on a worked example with its steps shown, and never gets easier", () => {
    for (const node of LESSON_NODES) {
      const beats = (U12_POOLS[node] ?? []).flatMap((entry) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));
      const levels = beats.map((beat) => beat.levels[0] ?? 0);
      expect(levels[0], node).toBe(0);
      expect([...levels].sort((a, b) => a - b), node).toEqual(levels);
      const first = U12_VISUALS[beats[0]!.id];
      expect(first && "steps" in first ? (first.steps?.length ?? 0) : 0, node).toBeGreaterThanOrEqual(3);
    }
  });

  it("files every item under CONCEPTS ids, plus only the named topic stand-ins", () => {
    for (const id of TOPIC_STAND_INS) expect(Object.keys(TOPICS), id).toContain(id);
    const known = new Set([...Object.keys(CONCEPTS), ...TOPIC_STAND_INS]);
    for (const beat of mcqs) for (const id of beat.conceptIds) expect(known.has(id), `${beat.id} ${id}`).toBe(true);
  });

  it("does not park the answer in one position, and has no em dash", () => {
    const counts = new Map<number, number>();
    for (const beat of mcqs) {
      const index = beat.options.findIndex((option) => option.id === beat.correctOptionId);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    for (const count of counts.values()) expect(count).toBeLessThanOrEqual(mcqs.length / 2);
    expect(JSON.stringify([U12_POOLS, U12_VISUALS, U12_OPTION_TILES]).includes(String.fromCharCode(0x2014))).toBe(false);
  });

  it("merges with Unit 1 with no collision, and draws every question through mcqFigures", () => {
    expect(() => mergePools(U1_POOLS, U12_POOLS)).not.toThrow();
    for (const beat of mcqs) {
      expect(mcqVisualFor(beat.id), beat.id).not.toBeNull();
      if (U12_OPTION_TILES[beat.id] !== undefined) expect(mcqOptionTiles(beat.id, beat.options.map((option) => option.id)), beat.id).not.toBeNull();
    }
  });
});

describe("u12 lessons open from the map", () => {
  it("links every built node as its own beat and plays its MCQs in the lesson", () => {
    for (const node of LESSON_NODES) {
      expect(pathwayNode(node)?.playable, node).toEqual({ kind: "beat", id: node });
      expect(lessonPool(node).length, node).toBe(EXPECTED_SIZES[node]);
      const ids = new Set(lessonMcqBeats(node).map((beat) => beat.id));
      for (const entry of lessonPool(node)) if (entry.item.kind === "mcq") expect(ids.has(entry.id), `${node} drops ${entry.id}`).toBe(true);
      const draws = lessonPoolItems(node, "draw").map((entry) => entry.id);
      expect(draws, node).toEqual(lessonPool(node).filter((entry) => entry.item.kind === "draw").map((entry) => entry.id));
      const kinds = (planLesson(node)?.steps ?? []).map((step) => step.beat.kind);
      expect(kinds.includes("mcq") || kinds.includes("meet"), `${node} plan ${kinds.join(",")}`).toBe(true);
    }
  });

  it("leaves the unbuilt nodes unplayable", () => {
    for (const node of UNBUILT) expect(pathwayNode(node)?.playable, node).toBeUndefined();
  });
});

// Owner default Q11: a stereo drawing is graded only when a test proves the grader tells the stereoisomers apart.
// The endo adduct (meso) must pass, and the exo adduct, the wedge-less drawing and the bridge-less adduct must each
// fail and be recognised by name.
describe("u12 drawn endo adduct", () => {
  const entry = (U12_POOLS["u12-da"] ?? []).find((item) => item.id === "u12-da-draw-endo");
  const beat = entry?.item.kind === "draw" ? entry.item.beat : undefined;

  it("is a stereo drawing, the last item of the Diels-Alder lesson", () => {
    expect(beat?.stereo).toBe(true);
    expect(U12_POOLS["u12-da"]?.at(-1)?.id).toBe("u12-da-draw-endo");
  });

  it("marks the endo adduct right and every named miss wrong, each recognised by name", () => {
    const answer = beat!.answer.inchi;
    expect(gradeDrawing(answer, answer, true)).toBe("right");
    expect(beat!.misses?.map((miss) => miss.id)).toEqual(["exo", "flat", "nobridge"]);
    for (const miss of beat!.misses ?? []) {
      expect(gradeDrawing(miss.inchi, answer, true), miss.id).toBe("wrong");
      expect(namedMiss(miss.inchi, beat!.misses, true)?.id, miss.id).toBe(miss.id);
    }
  });

  it("tells endo from exo only in the stereo layer, so the constitution alone would pass", () => {
    const exo = beat!.misses!.find((miss) => miss.id === "exo")!;
    expect(gradeDrawing(exo.inchi, beat!.answer.inchi, false)).toBe("right");
  });
});
