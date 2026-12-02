/**
 * The drawing a right answer shows in a lesson's Starter (content/u1 U1_SHOWN,
 * written by scripts/u1_pools_ab.py). Added 30 Nov after two blind critics
 * said the Starter told the student to "keep pushing arrows" and drew none.
 */
import { describe, expect, it } from "vitest";

import { figuresOf } from "../beats/mcq/mcqFigures";
import { U1_LESSON_PARTS } from "../content/u1/lessonParts";
import { U1_POOLS, U1_SHOWN } from "../content/u1";

describe("the drawing a Starter step shows after a right answer", () => {
  const starterSources = new Set(Object.values(U1_LESSON_PARTS).flatMap((parts) => parts.starter.steps.map((step) => step.source)));
  const questions = new Set(Object.values(U1_POOLS).flatMap((pool) => pool.map((entry) => entry.id)));

  it("belongs to a real question that a Starter asks", () => {
    expect(Object.keys(U1_SHOWN).length).toBeGreaterThan(0);
    for (const id of Object.keys(U1_SHOWN)) {
      expect(questions.has(id), id).toBe(true);
      expect(starterSources.has(id), id).toBe(true);
    }
  });

  it("shows the pentadienyl charge moving: two drawings, each with its curved arrow, numbered left to right", () => {
    const shown = U1_SHOWN["u1-cat-pentadienyl"]!;
    expect(shown.kind).toBe("pair");
    const figures = figuresOf(shown).map((one) => one.figure);
    expect(figures).toHaveLength(2);
    for (const figure of figures) {
      expect(figure.curves?.length).toBe(1);
      const xOf = (t: string) => figure.labels!.find((label) => label.t === t)!.x;
      expect(xOf("1")).toBeLessThan(xOf("3"));
      expect(xOf("3")).toBeLessThan(xOf("5"));
    }
  });
});
