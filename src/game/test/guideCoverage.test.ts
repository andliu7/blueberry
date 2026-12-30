/**
 * EVERY LESSON A STUDENT CAN PLAY IS IN ITS UNIT'S GUIDEBOOK (25 Dec 2026).
 *
 * The per unit suites (guideU0 to guideU14) check a guide that exists. This
 * one starts from the map instead, so it also fails when a unit has a playable
 * lesson and no guide at all. Add a lesson to the map and this stays red until
 * the guide has it, in the right stage, in the order the path draws it.
 *
 * It also holds every guide to documentation/GUIDEBOOK-STYLE.md: an intro of
 * two sentences, a short marked key idea and a drawing per lesson, mistakes
 * with fixes, a review sheet that shows every lesson, and decks that exist.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { STORY_CHAPTERS, STORY_UNIT } from "../content/u0/story";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { loadUnitGuide } from "../guide";
import { deckKeysFor, guideLessonsOwed, guideProblems, missingFromGuide, roadOrder, stillToWrite } from "../guide/guideAudit";
import { readingMinutes, WORDS_A_MINUTE } from "../guide/readingTime";
import type { UnitGuide } from "../guide/types";
import { GuideExam, GuideHero, UnitGuidePage } from "../guide/UnitGuide";
import { resolveSectionDeck } from "../cards/sections/sectionDecks";
import { reviewDoors } from "../signoff/guideReview";

// Each test loads a guide's drawings, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const UNITS = [STORY_UNIT, ...PATHWAY_UNITS];

describe("every playable lesson is in its unit's guidebook", () => {
  it.each(UNITS.map((unit) => [unit.id, unit] as const))("%s has no lesson or checkpoint missing", async (_id, unit) => {
    expect(missingFromGuide(unit, await loadUnitGuide(unit.id))).toEqual([]);
  });

  it("gives every unit a page, with no stages only where there is nothing to play", async () => {
    for (const unit of UNITS) {
      const guide = await loadUnitGuide(unit.id);
      expect(guide, unit.id).not.toBeNull();
      expect(guide!.stages.length === 0, unit.id).toBe(guideLessonsOwed(unit).length === 0);
    }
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

const page = (guide: UnitGuide, unit: (typeof UNITS)[number]) =>
  renderToStaticMarkup(
    createElement(UnitGuidePage, { guide, unitLabel: unit.id, unitName: unit.title, doors: reviewDoors(unit), progress: { done: 0, total: 0 }, onStart: () => {}, onClose: () => {}, covered: false, reducedMotion: true }),
  );
const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

describe("every guidebook is complete (documentation/GUIDEBOOK-STYLE.md)", () => {
  it.each(UNITS.map((unit) => [unit.id, unit] as const))("%s has nothing on its problem list", async (_id, unit) => {
    expect(guideProblems(unit, await loadUnitGuide(unit.id))).toEqual([]);
  });

  it("fails a guide with a part taken out", async () => {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === "u12")!;
    const guide = (await loadUnitGuide("u12"))!;
    const [first, ...rest] = guide.stages;
    const lesson = first!.lessons[0]!;
    const withLesson = (ideas: typeof lesson.ideas) => ({ ...guide, stages: [{ ...first!, lessons: [{ ...lesson, ideas }, ...first!.lessons.slice(1)] }, ...rest] });
    const key = lesson.ideas[0]!;
    const cuts: readonly (readonly [string, UnitGuide | null])[] = [
      ["no guide page", null],
      ["intro: 1 sentences", { ...guide, intro: "One sentence only." }],
      ["words, over 45", { ...guide, intro: `${"word ".repeat(50)}end. Two.` }],
      ["fewer than 3", { ...guide, stages: [{ ...first!, mistakes: first!.mistakes.slice(0, 2) }, ...rest] }],
      ["no fix", { ...guide, stages: [{ ...first!, mistakes: first!.mistakes.map((item) => ({ ...item, fix: " " })) }, ...rest] }],
      ["no drawing", { ...guide, examples: {} }],
      ["fewer than 2 ideas", withLesson([key])],
      ["no words marked", withLesson([{ text: key.text, source: key.source, quote: key.quote }, ...lesson.ideas.slice(1)])],
      ["words, over 30", withLesson([{ ...key, text: `${key.text} ${"word ".repeat(30)}` }, ...lesson.ideas.slice(1)])],
      ["does not say the unit is being written", { ...guide, stages: [] }],
    ];
    for (const [says, cut] of cuts) expect(guideProblems(unit, cut).join("; "), says).toContain(says);
  });

  it.each(UNITS.map((unit) => [unit.id, unit] as const))("%s: the review sheet has every lesson's key idea and decks that exist", async (_id, unit) => {
    const guide = (await loadUnitGuide(unit.id))!;
    const doors = reviewDoors(unit);
    for (const stage of guide.stages) {
      // One stage at a time: a guide holding only this stage opens its sheet on it.
      const html = renderToStaticMarkup(createElement(GuideExam, { guide: { ...guide, stages: [stage] }, doors, isOpen: true, onToggle: () => {}, onStart: () => {} }));
      expect(html).toContain("Where to practice");
      for (const lesson of stage.lessons) {
        expect(html, lesson.node).toContain(escaped(doors.get(lesson.node)!.title));
        expect(html, lesson.node).toContain(`<strong class="ug-hi">${escaped(lesson.ideas[0]!.mark!)}</strong>`);
      }
      const decks = deckKeysFor(guide, stage, doors);
      expect(decks.length, `${unit.id} ${stage.id}`).toBeGreaterThan(0);
      for (const key of decks) expect(resolveSectionDeck(unit.id, key), `${unit.id} ${stage.id} deck ${key}`).not.toBeNull();
      expect(html.includes("This section has no checkpoint")).toBe(stage.checkpoint === null);
    }
  });

  it("says which lessons are still being written, and Unit 15 says so in place of stages", async () => {
    for (const unit of PATHWAY_UNITS) {
      const guide = (await loadUnitGuide(unit.id))!;
      const hero = renderToStaticMarkup(createElement(GuideHero, { guide, unitName: unit.title, reducedMotion: true }));
      const waiting = stillToWrite(unit);
      expect(hero.includes("Still to come"), unit.id).toBe(waiting.length > 0);
      for (const node of waiting) expect(hero, node.id).toContain(escaped(node.title));
    }
    const u15 = PATHWAY_UNITS.find((unit) => unit.id === "u15")!;
    const html = page((await loadUnitGuide("u15"))!, u15);
    expect(html).toContain("This unit is still being written.");
    expect(html).not.toContain("Review before an exam");
  });
});

describe("a guide's reading time", () => {
  it.each(UNITS.map((unit) => [unit.id, unit] as const))("%s shows its own, worked out from its words", async (_id, unit) => {
    const guide = (await loadUnitGuide(unit.id))!;
    const hero = renderToStaticMarkup(createElement(GuideHero, { guide, unitName: unit.title, reducedMotion: true }));
    const minutes = readingMinutes(guide);
    if (guide.stages.length === 0) {
      expect(minutes).toBeNull();
      expect(hero).not.toContain("min read");
    } else expect(hero).toContain(`${minutes} min read`);
  });

  it("rounds to whole minutes and never says 0", () => {
    const guide = (count: number): UnitGuide => ({
      unitId: "x",
      intro: "",
      stages: [{ id: "x.a", label: "", title: "", optional: false, checkpoint: null, lessons: [{ node: "x-1", ideas: [{ text: "word ".repeat(count), source: "", quote: "" }], example: { source: "", quote: "" } }], mistakes: [] }],
      examples: {},
      placeholder: true,
    });
    expect(readingMinutes(guide(5))).toBe(1);
    expect(readingMinutes(guide(WORDS_A_MINUTE * 3))).toBe(3);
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
