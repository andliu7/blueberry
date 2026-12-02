/**
 * The Practice order of a lesson with parts (beats/parts/plan.ts mixQueue),
 * over every Unit 1 lesson that has a parts row, in the authored order and in
 * the reshuffled orders "Try again" builds.
 *
 * The rules (documentation/designs/lesson-parts.md, "Practice"):
 *   no idea and no question type more than 3 in a row
 *   the first of the lesson's own questions cover 2 ideas, so a clear covers 2
 *   one tagged earlier-lesson question inside the first 4
 *   a hard drawing lesson has its drawing among its first 3 questions
 *   no Starter question comes back, and the queue never passes the cap
 *   "Try again" opens on the missed idea, in a new order
 */
import { describe, expect, it } from "vitest";

import { capFor, clearAtFor, fixedSteps, lessonRule, mixQueue, partsFor, type MixItem } from "../beats/parts/plan";
import { earlierQuestionFor, partsPool } from "../beats/parts/pool";
import type { LessonParts } from "../beats/parts/types";
import { answerProblem, currentProblem, lessonCleared, startLessonRun } from "../beats/practice/run";
import { U1_LESSON_PARTS } from "../content/u1/lessonParts";

const NODES = Object.keys(U1_LESSON_PARTS);
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];

function setup(node: string) {
  const parts = partsFor(node)!;
  const pool = partsPool(node);
  const items: MixItem[] = pool.map((entry) => ({ id: entry.id, kind: entry.item.kind }));
  const found = earlierQuestionFor(node);
  const earlier: MixItem | null = found === null ? null : { id: found.id, kind: found.item.kind };
  const kindOf = new Map([...items, ...(earlier === null ? [] : [earlier])].map((item) => [item.id, item.kind]));
  return { parts, items, earlier, kindOf };
}

/** The longest run of one value in a list. */
function longestRun<T>(list: readonly T[]): number {
  let best = 0;
  let run = 0;
  list.forEach((value, i) => {
    run = i > 0 && list[i - 1] === value ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

describe("every Unit 1 Practice queue", () => {
  it("covers the twelve lessons the generator wrote rows for", () => {
    expect(NODES.length).toBeGreaterThanOrEqual(12);
  });

  for (const node of NODES) {
    for (const seed of SEEDS) {
      it(`${node}, order ${seed}: mixed, capped, and clearable`, () => {
        const { parts, items, earlier, kindOf } = setup(node);
        const queue = mixQueue(items, parts, earlier, { seed });
        const own = queue.filter((id) => id !== earlier?.id);
        const ideas = queue.map((id) => (id === earlier?.id ? -1 : parts.ideaOf[id]!));

        expect(new Set(queue).size).toBe(queue.length);
        expect(queue.length).toBeLessThanOrEqual(capFor(parts));
        // No idea and no question type 4 times in a row.
        expect(longestRun(ideas)).toBeLessThanOrEqual(3);
        expect(longestRun(queue.map((id) => kindOf.get(id)))).toBeLessThanOrEqual(3);
        // Two ideas inside the first three questions, and inside the first two of the lesson's own.
        expect(new Set(ideas.slice(0, 3).filter((idea) => idea !== -1)).size).toBeGreaterThanOrEqual(2);
        expect(new Set(own.slice(0, 2).map((id) => parts.ideaOf[id])).size).toBe(2);
        // Practice opens on the takeaway's idea, so a clear always uses the rule the lesson names.
        const onTakeaway = items.filter((item) => item.kind !== "draw" && parts.ideaOf[item.id] === parts.takeaway.idea && !parts.starter.steps.some((step) => step.source === item.id));
        if (onTakeaway.length > 0) expect(parts.ideaOf[own[0]!]).toBe(parts.takeaway.idea);
        // No Starter question comes back.
        for (const step of parts.starter.steps) expect(queue).not.toContain(step.source);
        // The earlier-lesson question: asked inside the first 4.
        if (earlier !== null) {
          expect(queue.indexOf(earlier.id)).toBeGreaterThanOrEqual(0);
          expect(queue.indexOf(earlier.id)).toBeLessThan(4);
        }
        // A hard drawing lesson: a drawing among its first 3 questions.
        if (parts.making === true) expect(own.slice(0, 3).some((id) => kindOf.get(id) === "draw")).toBe(true);
        // Enough of the lesson's own questions to clear on.
        expect(own.length).toBeGreaterThanOrEqual(clearAtFor(parts));
      });
    }

    it(`${node}: every answer right clears it at clearAt, plus the earlier-lesson question`, () => {
      const { parts, items, earlier } = setup(node);
      const queue = mixQueue(items, parts, earlier);
      let state = startLessonRun(queue, lessonRule(parts, queue, items, earlier));
      while (!state.finished && currentProblem(state) !== null) state = answerProblem(state, true);
      expect(lessonCleared(state)).toBe(true);
      expect(state.answered).toBe(clearAtFor(parts) + (earlier === null ? 0 : 1));
      // Simple 2, hard 3: the whole lesson is the Starter's steps and that many more.
      expect(clearAtFor(parts)).toBe(parts.difficulty === "simple" ? 2 : 3);
      expect(fixedSteps(parts)).toBe(parts.starter.steps.length + clearAtFor(parts));
    });

    it(`${node}: "Try again" opens on the missed idea, in a new order`, () => {
      const { parts, items, earlier } = setup(node);
      const first = mixQueue(items, parts, earlier, { seed: 0 });
      for (const idea of new Set(first.filter((id) => id !== earlier?.id).map((id) => parts.ideaOf[id]!))) {
        const again = mixQueue(items, parts, earlier, { seed: 1, openOnIdea: idea });
        expect(parts.ideaOf[again[0]!]).toBe(idea);
      }
      const reshuffled = [1, 2, 3, 4].map((seed) => mixQueue(items, parts, earlier, { seed }).join());
      expect(reshuffled.some((order) => order !== first.join())).toBe(true);
    });
  }
});

describe("Practice tests the takeaway", () => {
  it("the cation lesson opens Practice on resonance against substitution, not on alkyl groups alone", () => {
    const { parts, items, earlier } = setup("u1-rank-cation");
    expect(parts.ideas[parts.takeaway.idea]).toBe("Score both effects");
    for (const seed of SEEDS) {
      const queue = mixQueue(items, parts, earlier, { seed });
      const own = queue.filter((id) => id !== earlier?.id);
      expect(parts.ideaOf[own[0]!]).toBe(parts.takeaway.idea);
    }
  });
});

describe("the mix on a lopsided pool", () => {
  const parts = {
    ...U1_LESSON_PARTS[NODES[0]!]!,
    starter: { steps: [] },
    difficulty: "hard",
    making: undefined,
    ideaOf: { a1: 0, a2: 0, a3: 0, a4: 0, a5: 0, a6: 0, b1: 1 },
  } as unknown as LessonParts;
  const pool: MixItem[] = ["a1", "a2", "a3", "a4", "a5", "a6", "b1"].map((id) => ({ id, kind: "mcq" }));

  it("never asks one idea 4 times in a row: the queue ends instead", () => {
    const queue = mixQueue(pool, parts, null);
    const ideas = queue.map((id) => parts.ideaOf[id]);
    expect(longestRun(ideas)).toBeLessThanOrEqual(3);
    expect(queue.length).toBeLessThan(pool.length);
  });

  it("never asks one question type 4 times in a row", () => {
    const two = { ...parts, ideaOf: { a1: 0, a2: 1, a3: 0, a4: 1, a5: 0, a6: 1, b1: 0 } } as unknown as LessonParts;
    const queue = mixQueue(pool, two, null);
    expect(queue.length).toBe(3);
    const mixed: MixItem[] = [...pool.slice(0, 5), { id: "a6", kind: "sort" }, { id: "b1", kind: "sort" }];
    const kindOf = new Map(mixed.map((item) => [item.id, item.kind]));
    const longer = mixQueue(mixed, two, null);
    expect(longestRun(longer.map((id) => kindOf.get(id)))).toBeLessThanOrEqual(3);
    expect(longer.length).toBeGreaterThan(3);
  });
});
