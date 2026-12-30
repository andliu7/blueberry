/**
 * The bookmark of a lesson with parts (resume/lessonSave.ts saveParts and
 * loadParts) and where a visit opens from it (beats/parts/plan.ts
 * openingStage). Design: documentation/designs/lesson-parts.md, "What is
 * trusted".
 *
 * The bookmark is the student's own localStorage, so it is read as a claim:
 *   it carries part, starterDone, flawlessLost and hintsUsed, never a count
 *   a part of Wrap, an unknown one or a malformed one opens at Practice
 *     (the Starter when starterDone is not exactly true)
 *   the lost flawless bonus survives a resume unless the bookmark says
 *     exactly false, and any used hint means it is lost
 */
import { describe, expect, it } from "vitest";

import { NO_SKIPS, clearAtFor, firstStage, fixedSteps, nextStage, offersStarter, openingStage, skipOffer, stageAfter, startingSkips, stepsPlayed } from "../beats/parts/plan";
import type { LessonParts } from "../beats/parts/types";
import { U1_LESSON_PARTS } from "../content/u1/lessonParts";
import { clearSave, loadParts, saveKey, saveParts, type SaveStorage } from "../resume/lessonSave";

function memory(): SaveStorage & { readonly map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  } as SaveStorage & { readonly map: Map<string, string> };
}

const NODE = "u1-rank-cation";
const starterFirst = Object.values(U1_LESSON_PARTS).find((row) => row.order === "starter-first")!;
const learnFirst = Object.values(U1_LESSON_PARTS).find((row) => row.order === "learn-first")!;
const raw = (storage: ReturnType<typeof memory>, value: unknown) => storage.map.set(saveKey(NODE), JSON.stringify(value));

describe("the parts bookmark", () => {
  it("carries the four fields and nothing that could claim a clear", () => {
    const storage = memory();
    saveParts(storage, NODE, { part: "practice", starterDone: true, flawlessLost: true, hintsUsed: 2 });
    const written = JSON.parse(storage.map.get(saveKey(NODE))!) as Record<string, unknown>;
    expect(Object.keys(written).sort()).toEqual(["flawlessLost", "hintsUsed", "kind", "node", "part", "savedAt", "starterDone", "v"]);
    expect(loadParts(storage, NODE)).toEqual({ part: "practice", starterDone: true, flawlessLost: true, hintsUsed: 2 });
  });

  it("reads nothing as no bookmark, and is removed like any other", () => {
    const storage = memory();
    expect(loadParts(storage, NODE)).toBeNull();
    expect(loadParts(null, NODE)).toBeNull();
    saveParts(storage, NODE, { part: "starter", starterDone: false, flawlessLost: false, hintsUsed: 0 });
    clearSave(storage, NODE);
    expect(loadParts(storage, NODE)).toBeNull();
  });

  it("keeps the lost flawless bonus through a resume unless the bookmark says exactly false", () => {
    const storage = memory();
    for (const [flawlessLost, hintsUsed, lost] of [
      [false, 0, false],
      [true, 0, true],
      [undefined, 0, true],
      ["no", 0, true],
      [0, 0, true],
      // A used hint means the bonus is gone, whatever the flag claims.
      [false, 1, true],
    ] as const) {
      raw(storage, { v: 1, kind: "parts", node: NODE, part: "practice", starterDone: true, flawlessLost, hintsUsed });
      expect(loadParts(storage, NODE)?.flawlessLost, JSON.stringify([flawlessLost, hintsUsed])).toBe(lost);
    }
  });

  it("reads starterDone and hintsUsed strictly", () => {
    const storage = memory();
    raw(storage, { v: 1, kind: "parts", node: NODE, part: "practice", starterDone: "true", hintsUsed: "many" });
    expect(loadParts(storage, NODE)).toMatchObject({ starterDone: false, hintsUsed: 0 });
    raw(storage, { v: 1, kind: "parts", node: NODE, part: "practice", starterDone: 1, hintsUsed: -4 });
    expect(loadParts(storage, NODE)).toMatchObject({ starterDone: false, hintsUsed: 0 });
    raw(storage, "not an object");
    expect(loadParts(storage, NODE)).toBeNull();
    raw(storage, { kind: "something else" });
    expect(loadParts(storage, NODE)).toBeNull();
  });

  it("reads a bookmark from before parts as Starter done, with no part", () => {
    const storage = memory();
    for (const kind of ["lesson", "practice"]) {
      raw(storage, { v: 1, kind, node: NODE });
      const mark = loadParts(storage, NODE);
      expect(mark).toMatchObject({ part: undefined, starterDone: true });
      expect(openingStage(starterFirst, mark)).toBe("practice");
    }
  });
});

describe("where a visit opens", () => {
  const rows: readonly [string, LessonParts][] = [
    ["starter-first", starterFirst],
    ["learn-first", learnFirst],
  ];

  it("opens a first visit on the row's first part", () => {
    expect(openingStage(starterFirst, null)).toBe("starter");
    expect(openingStage(learnFirst, null)).toBe("learn");
  });

  for (const [name, row] of rows) {
    it(`${name}: no part resumes at Practice once the Starter is done`, () => {
      expect(openingStage(row, { starterDone: true })).toBe("practice");
      expect(openingStage(row, { starterDone: false })).toBe("starter");
    });

    it(`${name}: Wrap, an unknown part or a malformed one never opens Wrap`, () => {
      for (const part of ["wrap", "cleared", "WRAP", "", 4, null, { part: "wrap" }, ["wrap"], true]) {
        expect(openingStage(row, { part, starterDone: true }), JSON.stringify(part)).toBe("practice");
        expect(openingStage(row, { part, starterDone: false }), JSON.stringify(part)).toBe("starter");
        expect(openingStage(row, { part, starterDone: "true" }), JSON.stringify(part)).toBe("starter");
      }
    });

    it(`${name}: Practice claimed without the Starter done goes back to the Starter`, () => {
      expect(openingStage(row, { part: "practice", starterDone: false })).toBe("starter");
      expect(openingStage(row, { part: "practice", starterDone: true })).toBe("practice");
    });

    it(`${name}: Wrap is never a stage to step to`, () => {
      expect(stageAfter(row, "practice")).toBeNull();
      const order = name === "learn-first" ? ["learn", "starter", "practice"] : ["starter", "learn", "practice"];
      expect(stageAfter(row, order[0] as "starter" | "learn")).toBe(order[1]);
      expect(stageAfter(row, order[1] as "starter" | "learn")).toBe("practice");
    });
  }

  it("lets a bookmark skip only the parts that pay nothing", () => {
    // Learn claimed in a starter-first lesson with the Starter not done: back to the Starter.
    expect(openingStage(starterFirst, { part: "learn", starterDone: false })).toBe("starter");
    expect(openingStage(starterFirst, { part: "learn", starterDone: true })).toBe("learn");
    expect(openingStage(learnFirst, { part: "learn", starterDone: false })).toBe("learn");
  });
});

describe("a lesson left inside Learn", () => {
  it("keeps the card on screen, and ignores one that is not a key", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const mark = { part: "learn", starterDone: false, flawlessLost: false, hintsUsed: 0 } as const;
    saveParts(storage, "u1-rank-cation", { ...mark, learnCard: "worked:1" });
    expect(loadParts(storage, "u1-rank-cation")?.learnCard).toBe("worked:1");
    saveParts(storage, "u1-rank-cation", mark);
    expect(loadParts(storage, "u1-rank-cation")?.learnCard).toBeUndefined();
  });
});

describe("skipping Learn and the Starter (owner, 25 Dec 2026)", () => {
  it("offers the choice after a clear or a good run, and never over a lesson left half way", () => {
    expect(skipOffer({ clearedBefore: false, pace: 0, resuming: false })).toBeNull();
    expect(skipOffer({ clearedBefore: false, pace: 1, resuming: false })).toBe("earned");
    expect(skipOffer({ clearedBefore: true, pace: -1, resuming: false })).toBe("finished");
    expect(skipOffer({ clearedBefore: true, pace: 1, resuming: true })).toBeNull();
    // A finished lesson opens on Practice; an earned choice starts with everything on.
    expect(startingSkips("finished")).toEqual({ learn: true, starter: true });
    expect(startingSkips("earned")).toEqual(NO_SKIPS);
    expect(startingSkips(null)).toEqual(NO_SKIPS);
  });

  it("plays only the parts left on, in the lesson's own order", () => {
    const both = { learn: true, starter: true };
    for (const row of [starterFirst, learnFirst]) {
      expect(firstStage(row, both)).toBe("practice");
      expect(firstStage(row, NO_SKIPS)).toBe(row === learnFirst ? "learn" : "starter");
      expect(firstStage(row, { learn: true, starter: false })).toBe("starter");
      expect(nextStage(row, "starter", { learn: true, starter: false })).toBe("practice");
      expect(firstStage(row, { learn: false, starter: true })).toBe("learn");
      expect(nextStage(row, "learn", { learn: false, starter: true })).toBe("practice");
    }
  });

  it("keeps the first answers for the end screen's score, and drops anything that is not one", () => {
    const storage = memory();
    saveParts(storage, NODE, { part: "practice", starterDone: true, flawlessLost: true, hintsUsed: 0, firsts: { step0: "right", step1: "wrong" } });
    expect(loadParts(storage, NODE)?.firsts).toEqual({ step0: "right", step1: "wrong" });
    storage.setItem(saveKey(NODE), JSON.stringify({ v: 1, kind: "parts", node: NODE, savedAt: new Date().toISOString(), part: "practice", starterDone: true, flawlessLost: false, hintsUsed: 0, firsts: { step0: "right", step1: 7, x: "perfect" } }));
    expect(loadParts(storage, NODE)?.firsts).toEqual({ step0: "right" });
  });

  it("does not pay for a skipped Starter, and remembers the skip in the bookmark", () => {
    expect(stepsPlayed(starterFirst, false)).toBe(fixedSteps(starterFirst));
    expect(stepsPlayed(starterFirst, true)).toBe(clearAtFor(starterFirst));
    const storage = memory();
    saveParts(storage, NODE, { part: "practice", starterDone: true, flawlessLost: false, hintsUsed: 0, starterSkipped: true });
    expect(loadParts(storage, NODE)?.starterSkipped).toBe(true);
  });

  it("offers the Starter once, after the first two answers are both wrong", () => {
    const run = { starterSkipped: true, offered: false, asked: 2, right: 0 };
    expect(offersStarter(run)).toBe(true);
    expect(offersStarter({ ...run, offered: true })).toBe(false);
    expect(offersStarter({ ...run, asked: 1 })).toBe(false);
    expect(offersStarter({ ...run, right: 1 })).toBe(false);
    expect(offersStarter({ ...run, starterSkipped: false })).toBe(false);
  });
});
