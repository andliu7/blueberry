/**
 * The generated parts rows of Unit 1 (content/u1/lessonParts.ts, written by
 * scripts/u1_lesson_parts.py), checked against the content they were lifted
 * from. The generator refuses a bad row; this suite holds the same rules on
 * the file that shipped, so a hand edit or a later content change cannot slip
 * past (documentation/designs/lesson-parts.md, "Data each lesson needs").
 */
import { describe, expect, it } from "vitest";

import { learnCardKeys } from "../beats/parts/LearnPart";
import { clearAtFor, partsFor } from "../beats/parts/plan";
import { earlierQuestionFor, partsPool } from "../beats/parts/pool";
import { previousOnPath, primingSources, quotableText } from "../beats/priming";
import { planLesson } from "../beats/template";
import { U1_EXPLAINERS } from "../content/u1/lessonExplainers";
import { U1_LESSON_PARTS, U1_PARTS_REFUSED } from "../content/u1/lessonParts";
import { PATHWAY_UNITS } from "../demo/pathwayMap";

const U1 = PATHWAY_UNITS.find((unit) => unit.id === "u1")!;
const LESSONS = U1.nodes.filter((node) => node.playable !== undefined && node.role !== "quiz" && !node.mentionOnly).map((node) => node.id);
const ROWS = Object.entries(U1_LESSON_PARTS);
const squash = (text: string) => text.replace(/\s+/g, " ").trim();

describe("which Unit 1 lessons have parts", () => {
  it("gives every playable lesson a row, or a written reason it has none yet", () => {
    for (const id of LESSONS) {
      // One question: the design makes it a mention (owner decision 13), which is not built yet.
      if (id === "u1-ied") continue;
      const has = U1_LESSON_PARTS[id] !== undefined;
      const refused = U1_PARTS_REFUSED[id] !== undefined;
      expect(has !== refused, `${id}: a row or a refusal, not both and not neither`).toBe(true);
    }
    expect(ROWS.length).toBeGreaterThanOrEqual(12);
  });

  it("writes rows only for Unit 1 lessons, and every row is a draft", () => {
    for (const [id, row] of ROWS) {
      expect(LESSONS, id).toContain(id);
      expect(row.placeholder, id).toBe(true);
      expect(partsFor(id), id).toBe(row);
    }
  });

  it("leaves a lesson without a row on the plan it had before", () => {
    for (const id of Object.keys(U1_PARTS_REFUSED)) {
      expect(partsFor(id), id).toBeNull();
      expect(planLesson(id), id).not.toBeNull();
    }
    expect(partsFor("u2-acids")).toBeNull();
    expect(partsFor("no-such-node")).toBeNull();
  });
});

describe("each row", () => {
  for (const [id, row] of ROWS) {
    const pool = partsPool(id);
    const byId = new Map(pool.map((entry) => [entry.id, entry]));
    const sources = primingSources(id);

    it(`${id}: a takeaway of 20 words or fewer, backed by the lesson's own words`, () => {
      expect(row.takeaway.text.split(/\s+/).length, row.takeaway.text).toBeLessThanOrEqual(20);
      expect(row.takeaway.text).not.toMatch(/\b(always|never)\b/i);
      expect(row.takeaway.text).not.toContain("—");
      expect(row.takeaway.idea).toBeLessThan(row.ideas.length);
      expect(row.takeaway.quotes.length).toBeGreaterThan(0);
      const corpus = squash(
        [...[...sources.values()].map(quotableText), ...(U1_EXPLAINERS[id]?.cards ?? []).map((card) => card.body)].join(" | "),
      );
      for (const quote of row.takeaway.quotes) expect(corpus, `${id}: "${quote}"`).toContain(squash(quote));
      for (const source of row.takeaway.sources) expect(sources.has(source), `${id}: ${source}`).toBe(true);
    });

    it(`${id}: a Starter of 2 or 3 steps, each a multiple-choice question of this lesson`, () => {
      const steps = row.starter.steps;
      expect(steps.length).toBe(row.difficulty === "simple" ? 2 : 3);
      for (const step of steps) {
        const entry = byId.get(step.source);
        expect(entry?.item.kind, `${id}: ${step.source}`).toBe("mcq");
        if (entry?.item.kind !== "mcq") continue;
        const beat = entry.item.beat;
        const right = beat.options.find((option) => option.id === beat.correctOptionId)!.text;
        expect(step.hints.length).toBeGreaterThanOrEqual(1);
        expect(step.hints.length).toBeLessThanOrEqual(2);
        // No hint hands over a right answer longer than a label.
        for (const hint of step.hints) {
          if (hint === undefined || right.length < 8) continue;
          expect(hint.toLowerCase(), `${id}: ${step.source}`).not.toContain(right.toLowerCase());
        }
      }
    });

    it(`${id}: step 1 leans on an earlier lesson, or the lesson runs Learn first`, () => {
      const prior = row.starter.steps[0]!.priorIdea;
      if (row.order === "starter-first") {
        expect(prior, id).toBeDefined();
        const earlierLesson = prior!.split("#")[0]!;
        expect(LESSONS.indexOf(earlierLesson)).toBeGreaterThanOrEqual(0);
        expect(LESSONS.indexOf(earlierLesson)).toBeLessThan(LESSONS.indexOf(id));
      } else {
        expect(row.order).toBe("learn-first");
      }
      // The unit's first lesson has nothing earlier to lean on.
      if (previousOnPath(id) === null) expect(row.order).toBe("learn-first");
    });

    it(`${id}: a picture, 3 key words or fewer, and a worked example of 4 taps or fewer`, () => {
      expect(sources.has(row.learn.figure) || byId.has(row.learn.figure), row.learn.figure).toBe(true);
      expect(row.learn.keyWords.length).toBeLessThanOrEqual(3);
      if (row.learn.worked !== undefined) {
        expect(row.learn.worked.taps).toBeLessThanOrEqual(4);
        expect(U1_EXPLAINERS[row.learn.worked.id], row.learn.worked.id).toBeDefined();
      }
      // Learn stays short: the takeaway card first, then at most 5 more.
      const cards = learnCardKeys(id, row);
      expect(cards[0]).toBe("takeaway");
      expect(cards.length).toBeGreaterThanOrEqual(2);
      expect(cards.length).toBeLessThanOrEqual(6);
    });

    it(`${id}: Practice holds 2 x clearAt unseen questions on 2 or more ideas`, () => {
      const inStarter = new Set(row.starter.steps.map((step) => step.source));
      const unseen = pool.filter((entry) => !inStarter.has(entry.id) && row.ideaOf[entry.id] !== undefined);
      expect(unseen.length).toBeGreaterThanOrEqual(2 * clearAtFor(row));
      expect(new Set(unseen.map((entry) => row.ideaOf[entry.id])).size).toBeGreaterThanOrEqual(2);
      // Every tag names a question the lesson has, and an idea the row lists.
      for (const [question, idea] of Object.entries(row.ideaOf)) {
        expect(byId.has(question), `${id}: ${question}`).toBe(true);
        expect(idea).toBeLessThan(row.ideas.length);
      }
      if (row.making === true) expect(unseen.some((entry) => entry.item.kind === "draw"), id).toBe(true);
    });

    it(`${id}: the earlier-lesson question, when there is one, tests the takeaway of the lesson before`, () => {
      const earlier = earlierQuestionFor(id);
      const before = previousOnPath(id);
      if (before === null || partsFor(before) === null) {
        expect(earlier).toBeNull();
        return;
      }
      const beforeRow = partsFor(before)!;
      expect(earlier, id).not.toBeNull();
      expect(earlier!.item.kind).toBe("mcq");
      expect(beforeRow.ideaOf[earlier!.id]).toBe(beforeRow.takeaway.idea);
      // It is not one of this lesson's own questions, so it can never count here.
      expect(row.ideaOf[earlier!.id]).toBeUndefined();
    });
  }
});
