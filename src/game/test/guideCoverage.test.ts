/**
 * EVERY LESSON A STUDENT CAN PLAY IS IN ITS UNIT'S GUIDEBOOK (25 Dec 2026).
 *
 * The per unit suites (guideU0 to guideU14) check a guide that exists. This
 * one starts from the map instead, so it also fails when a unit has a playable
 * lesson and no guide at all. Add a lesson to the map and this stays red until
 * the guide has it, in the right stage, in the order the path draws it.
 */
import { describe, expect, it, vi } from "vitest";

import { STORY_CHAPTERS, STORY_UNIT } from "../content/u0/story";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { loadUnitGuide } from "../guide";
import { guideLessonsOwed, missingFromGuide, roadOrder } from "../guide/guideAudit";

// Each test loads a guide's drawings, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const UNITS = [STORY_UNIT, ...PATHWAY_UNITS];

describe("every playable lesson is in its unit's guidebook", () => {
  it.each(UNITS.map((unit) => [unit.id, unit] as const))("%s has no lesson or checkpoint missing", async (_id, unit) => {
    expect(missingFromGuide(unit, await loadUnitGuide(unit.id))).toEqual([]);
  });

  it("leaves no guide only for a unit with nothing to play", async () => {
    const none: string[] = [];
    for (const unit of UNITS) if ((await loadUnitGuide(unit.id)) === null) none.push(unit.id);
    for (const id of none) expect(guideLessonsOwed(UNITS.find((unit) => unit.id === id)!), id).toEqual([]);
  });

  it("catches a lesson that is taken out", async () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u12")!;
    const guide = (await loadUnitGuide("u12"))!;
    const cut = { ...guide, stages: guide.stages.map((stage) => ({ ...stage, lessons: stage.lessons.filter((lesson) => lesson.node !== "u12-cope") })) };
    expect(missingFromGuide(unit, cut)).toEqual(["u12-cope"]);
    expect(missingFromGuide(unit, null)).toContain("u12-da");
  });

  it("counts a Unit 0 scene as covered by its chapter's lesson, one section a chapter", () => {
    expect(guideLessonsOwed(STORY_UNIT).map((node) => node.id)).toEqual(STORY_CHAPTERS.map((chapter) => chapter.practiceNode));
  });
});

describe("each stage lists its lessons in the order the path draws them", () => {
  it.each(PATHWAY_UNITS.map((unit) => [unit.id, unit] as const))("%s", async (_id, unit) => {
    const order = roadOrder(unit);
    for (const stage of (await loadUnitGuide(unit.id))?.stages ?? []) {
      const drawn = stage.lessons.map((lesson) => lesson.node);
      expect(drawn, `${unit.id} stage ${stage.id}`).toEqual([...drawn].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    }
  });
});
