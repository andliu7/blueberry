// @vitest-environment jsdom
/**
 * UI round 2 Dec 2026, the practice ladder's judges' list: the tier count left
 * the question header, a why follows every graded question, "Not really" opens
 * one simpler explanation when the item has one, and the endings name the
 * skill, the misses, when it comes back, and a Practise key.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

import type { PoolEntry } from "../content/u1/types";
import { U1_POOLS } from "../content/u1";
import { practicePool, poolHomeOf } from "../beats/practice/pools";
import {
  WHY_MAX_SENTENCES,
  WHY_MAX_WORDS,
  conceptCountsOf,
  homeOf,
  quizLessonsOf,
  taughtIn,
  missedIdeas,
  revisitWhen,
  runVerdict,
  sentencesOf,
  shortWhy,
  simplerWhy,
  type SimplerSources,
} from "../practice-ladder/explain";
import { SIMPLER_SOURCES } from "../practice-ladder/simpler";
import { WhyStep, preloadSimpler } from "../practice-ladder/WhyStep";
import { normalizeReason } from "../beats/sayWhy";
import { REVISIT_DAYS } from "../practice-ladder/revisit";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const game = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(game, rel), "utf8");

const NONE: SimplerSources = { reasons: {}, takeaways: {}, firstSteps: {} };

function fakeEntry(id: string, explanation: string, extra: Record<string, unknown> = {}): PoolEntry {
  const sample = U1_POOLS["u1-rank-cation"]!.find((e) => e.item.kind === "mcq")!;
  return { ...sample, id, explanation, ...extra } as PoolEntry;
}

describe("the short why", () => {
  it("keeps decimals whole when it splits sentences", () => {
    expect(sentencesOf("The pKa is 4.8 here. Then it moves.")).toEqual(["The pKa is 4.8 here.", "Then it moves."]);
  });

  it("caps at three sentences and about 45 words, never cutting the first sentence", () => {
    const four = "One. Two. Three. Four.";
    expect(shortWhy(four)).toBe("One. Two. Three.");
    const long = `${"word ".repeat(50).trim()}. Short tail.`;
    expect(shortWhy(long)).toBe(`${"word ".repeat(50).trim()}.`);
  });

  it("every Unit 1 practice item has a why within the screen rule", () => {
    for (const entries of Object.values(U1_POOLS)) {
      for (const entry of entries) {
        const why = shortWhy(entry.explanation);
        expect(why.length, entry.id).toBeGreaterThan(0);
        expect(sentencesOf(why).length, entry.id).toBeLessThanOrEqual(WHY_MAX_SENTENCES);
        // The first sentence always stays, so only a multi-sentence why is held to the word cap.
        if (sentencesOf(why).length > 1) expect(why.split(/\s+/).length, entry.id).toBeLessThanOrEqual(WHY_MAX_WORDS);
      }
    }
  });
});

describe("the simpler explanation", () => {
  it("takes the item's own line first, then its say-why reason, then its lesson's takeaway, then the first step", () => {
    const sources: SimplerSources = {
      reasons: { x: { reason: "Reason line." } },
      takeaways: { home: "Takeaway line." },
      firstSteps: { home: "Start by looking." },
    };
    expect(simplerWhy(fakeEntry("x", "Long why.", { simpler: "Own line." }), "home", sources)).toBe("Own line.");
    expect(simplerWhy(fakeEntry("x", "Long why."), "home", sources)).toBe("Reason line.");
    expect(simplerWhy(fakeEntry("y", "Long why."), "home", sources)).toBe("Takeaway line.");
    expect(simplerWhy(fakeEntry("y", "Long why."), "home", { ...sources, takeaways: {} })).toBe("Start by looking.");
  });

  it("skips a line that only repeats the why, and offers nothing when nothing is left", () => {
    const sources: SimplerSources = { reasons: { x: { reason: "Three carbons feed the orbital." } }, takeaways: {}, firstSteps: {} };
    expect(simplerWhy(fakeEntry("x", "Three carbons feed the orbital. So it wins."), "home", sources)).toBeNull();
    expect(simplerWhy(fakeEntry("x", "Anything."), "home", NONE)).toBeNull();
  });

  it("a stage quiz item borrows the takeaway of the lesson that taught its concept", () => {
    const concept = (id: string, ids: string[]) => {
      const e = fakeEntry(id, "Why.");
      return e.item.kind === "mcq" ? ({ ...e, item: { kind: "mcq", beat: { ...e.item.beat, conceptIds: ids } } } as PoolEntry) : e;
    };
    const quizLessons = quizLessonsOf([
      {
        nodes: [
          { id: "old", kind: "spine", role: "practice" },
          { id: "quiz-0", kind: "spine", role: "quiz" },
          { id: "lesson-a", kind: "spine", role: "practice" },
          { id: "side", kind: "branch", role: "practice" },
          { id: "lesson-b", kind: "spine", role: "practice" },
          { id: "quiz", kind: "spine", role: "quiz" },
        ],
      },
    ]);
    // Only the main line since the previous quiz: never an older lesson, never a side branch.
    expect(quizLessons).toEqual({ "quiz-0": ["old"], quiz: ["lesson-a", "lesson-b"] });
    const pools = {
      "lesson-a": [concept("a1", ["c-a"]), concept("a2", ["c-a"])],
      "lesson-b": [concept("b1", ["c-b"])],
      side: [concept("s1", ["c-b"]), concept("s2", ["c-b"]), concept("s3", ["c-b"])],
    };
    const sources: SimplerSources = {
      reasons: {},
      takeaways: { "lesson-a": "Lesson A in one line.", "lesson-b": "Lesson B in one line.", side: "Side line." },
      firstSteps: {},
      quizLessons,
      conceptCounts: conceptCountsOf(pools),
    };
    expect(simplerWhy(concept("q1", ["c-a"]), "quiz", sources)).toBe("Lesson A in one line.");
    expect(simplerWhy(concept("q2", ["c-b"]), "quiz", sources)).toBe("Lesson B in one line.");
    expect(taughtIn(concept("q2", ["c-b"]), "quiz", sources)).toBe("lesson-b");
    // An idea none of the quiz's lessons taught borrows nothing.
    expect(simplerWhy(concept("q3", ["c-z"]), "quiz", sources)).toBeNull();
  });

  it("Unit 1 stage quiz items borrow only from their own stage's lessons", () => {
    const lessonsA = SIMPLER_SOURCES.quizLessons?.["u1-quiz-a"] ?? [];
    expect(lessonsA).toContain("u1-rank-cation");
    expect(lessonsA).not.toContain("u1-rank-radical");
    let offered = 0;
    let total = 0;
    for (const quiz of ["u1-quiz-a", "u1-quiz-b"]) {
      for (const entry of U1_POOLS[quiz] ?? []) {
        total += 1;
        const taught = taughtIn(entry, quiz, SIMPLER_SOURCES);
        if (taught !== null) {
          offered += 1;
          expect(SIMPLER_SOURCES.quizLessons?.[quiz], entry.id).toContain(taught);
        }
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(offered).toBeGreaterThan(0);
    // The browser check caught a cation question borrowing the allylic bromination takeaway. Never again.
    const prenyl = (U1_POOLS["u1-quiz-a"] ?? []).find((e) => e.id === "u1-qa-prenyl-cation");
    if (prenyl !== undefined) {
      const line = simplerWhy(prenyl, "u1-quiz-a", SIMPLER_SOURCES);
      expect(line ?? "").not.toMatch(/allylic H|NBS|ROOR|radical/i);
    }
  });

  it("reads each lesson's takeaway card from the explainers", () => {
    expect(SIMPLER_SOURCES.takeaways["u1-rank-cation"]).toMatch(/substitution/);
    expect(Object.keys(SIMPLER_SOURCES.takeaways).length).toBeGreaterThanOrEqual(30);
  });

  it("real practice items in a taught lesson have one, and it never repeats their why", () => {
    let offered = 0;
    for (const [node, entries] of Object.entries(U1_POOLS)) {
      for (const entry of entries) {
        const line = simplerWhy(entry, homeOf(entry, poolHomeOf(entry.id) ?? node), SIMPLER_SOURCES);
        if (line === null) continue;
        offered += 1;
        expect(normalizeReason(shortWhy(entry.explanation)).includes(normalizeReason(line)), entry.id).toBe(false);
      }
    }
    expect(offered).toBeGreaterThan(50);
    const cation = practicePool("u1-rank-cation");
    expect(cation.length).toBeGreaterThan(0);
    expect(cation.every((e) => simplerWhy(e, homeOf(e, "u1-rank-cation"), SIMPLER_SOURCES) !== null)).toBe(true);
  });
});

describe("the endings", () => {
  it("name the skill, where it stands and when it comes back", () => {
    expect(runVerdict({ skill: "Rank cations", gotIt: true, rung: 3, top: 3, back: "in about a week", misses: 0 })).toEqual({
      status: "Got it: Rank cations.",
      when: "A short revisit comes back in about a week.",
    });
    const climbing = runVerdict({ skill: "Rank cations", gotIt: false, rung: 2, top: 3, back: null, misses: 2 });
    expect(climbing.status).toBe("Rank cations: you reached level 2 of 3.");
    expect(climbing.when).toMatch(/^Practise it again/);
    // Not got yet still says when it comes back; the wording is held to the real first gap.
    expect(climbing.when).toMatch(/about a week later/);
    expect(REVISIT_DAYS[0]).toBeGreaterThanOrEqual(6);
    expect(REVISIT_DAYS[0]).toBeLessThanOrEqual(9);
    expect(runVerdict({ skill: "S", gotIt: false, rung: 3, top: 3, back: null, misses: 0 }).status).toMatch(/top level/);
    expect(revisitWhen("missed", "in 2 days")).toBe("Practice starts at level 2. A revisit comes back in 2 days.");
    expect(revisitWhen("clean", null)).toBe("No more revisits for this one.");
    expect(revisitWhen("shaky", "in about 3 weeks")).toBe("Back in about 3 weeks.");
  });

  it("say what was missed, each idea once, at most two", () => {
    const text: Record<string, string> = {
      a: "Three carbons feed the empty orbital, so it is the most stable one here.",
      b: "Three carbons feed the empty orbital, so it is the most stable one here.",
      c: "Resonance spreads the charge over two carbons, which counts like one more carbon.",
      d: "A third idea that should not show because the cap is two ideas.",
    };
    const ideas = missedIdeas(["a", "b", "c", "d"], (id) => text[id]);
    expect(ideas).toHaveLength(2);
    expect(ideas[0]).toMatch(/^Three carbons/);
    expect(ideas[1]).toMatch(/^Resonance/);
    expect(missedIdeas([], () => undefined)).toEqual([]);
  });
});

describe("placement", () => {
  it("the question header no longer says '0 of 3 for Pro'", () => {
    const runner = read("beats/practice/PracticeRunner.tsx");
    expect(runner).not.toMatch(/`\$\{run\} of \$\{next\.at\} for \$\{next\.name\}`/);
    expect(runner).not.toMatch(/for \$\{next\.name\}/);
  });

  it("the why screen sits in the laddered run and in the revisit, and both endings carry a Practise key", () => {
    const runner = read("beats/practice/PracticeRunner.tsx");
    expect(runner).toContain("<WhyStep");
    expect(runner).toContain("Practise again");
    expect(runner).toContain("<LadderVerdict");
    const revisit = read("practice-ladder/RevisitScreen.tsx");
    expect(revisit).toContain("<WhyStep");
    expect(revisit).toContain('result !== "clean"');
    expect(revisit).toContain("Practise");
  });

  it("verifier, 2 Dec: Practise again charges a fresh entry, and Stop on the why screen keeps the held answer", () => {
    const runner = read("beats/practice/PracticeRunner.tsx");
    // A free restart would skip node_started, the event that spends charge (charge/ChargeGate.tsx).
    expect(runner).not.toMatch(/onClick=\{onAgain\}/);
    expect(runner).toMatch(/setAgainGate\(againGateNode\(node\)\)/);
    expect(runner).toMatch(/<ChargeGate[\s\S]*?onStarted=\{onAgain\}/);
    // Stop here while the why is on screen commits the held answer before it stops.
    expect(runner).toMatch(/onStop=\{\(\) => \{\s*commit\(held\.result, held\.counts\);\s*setState\(stopRun\);/);
  });

  it("verifier, 2 Dec: a missed stage-quiz sort item can say 'Not really' too", () => {
    const sorts = (U1_POOLS["u1-quiz-a"] ?? []).filter((e) => e.item.kind === "sort");
    expect(sorts.length).toBeGreaterThan(0);
    for (const entry of sorts) {
      const line = simplerWhy(entry, homeOf(entry, poolHomeOf(entry.id) ?? "u1-quiz-a"), SIMPLER_SOURCES);
      expect(line, entry.id).not.toBeNull();
      expect(line ?? "", entry.id).not.toMatch(/allylic H|NBS|ROOR/i);
    }
  });

  it("student text keeps the text rules: no em dash, no 'X, not Y' label", () => {
    for (const file of ["practice-ladder/explain.ts", "practice-ladder/WhyStep.tsx", "practice-ladder/simpler.ts", "practice-ladder/RevisitScreen.tsx"]) {
      expect(read(file), file).not.toMatch(/—/);
    }
    const lines = [
      runVerdict({ skill: "S", gotIt: true, rung: 3, top: 3, back: "tomorrow", misses: 0 }),
      runVerdict({ skill: "S", gotIt: false, rung: 1, top: 3, back: null, misses: 1 }),
      runVerdict({ skill: "S", gotIt: false, rung: 3, top: 3, back: null, misses: 0 }),
    ].flatMap((v) => [v.status, v.when]);
    for (const line of lines) expect(line).not.toMatch(/, not /);
  });
});

describe("the why screen on screen", () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  beforeAll(async () => {
    await preloadSimpler();
  });
  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
  });
  const mount = (props: Parameters<typeof WhyStep>[0]) => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root!.render(createElement(WhyStep, props)));
    return host;
  };
  const buttons = (el: HTMLElement) => [...el.querySelectorAll("button")].map((b) => b.textContent?.trim());

  const entry = practicePool("u1-rank-cation")[0]!;

  it("after a right answer: the why, then Continue", () => {
    let went = 0;
    const el = mount({ entry, right: true, home: "u1-rank-cation", header: null, onContinue: () => (went += 1) });
    expect(el.textContent).toContain(shortWhy(entry.explanation));
    expect(el.textContent).not.toContain("Does that make sense?");
    expect(buttons(el)).toEqual(["Continue"]);
    act(() => el.querySelector("button")!.click());
    expect(went).toBe(1);
  });

  it("after a miss: 'Does that make sense?', and 'Not really' opens one simpler explanation", () => {
    let went = 0;
    const el = mount({ entry, right: false, home: "u1-rank-cation", header: null, onContinue: () => (went += 1) });
    expect(el.textContent).toContain("Does that make sense?");
    expect(buttons(el)).toEqual(["Yes, makes sense", "Not really"]);
    const notReally = [...el.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Not really")!;
    act(() => notReally.click());
    const simpler = simplerWhy(entry, homeOf(entry, "u1-rank-cation"), SIMPLER_SOURCES)!;
    expect(el.textContent).toContain("Another way to see it");
    expect(el.textContent).toContain(simpler);
    expect(buttons(el)).toEqual(["Continue"]);
    expect(went).toBe(0);
    act(() => el.querySelector("button")!.click());
    expect(went).toBe(1);
  });

  it("after a miss on an item with no simpler line: no question, just Continue", () => {
    const bare = fakeEntry("no-such-item", "A why with nothing simpler behind it.");
    const beat = bare.item.kind === "mcq" ? { ...bare.item.beat, node: "nowhere", conceptIds: [] } : null;
    const el = mount({ entry: { ...bare, item: { kind: "mcq", beat: beat! } }, right: false, home: "nowhere", header: null, onContinue: () => {} });
    expect(el.textContent).not.toContain("Does that make sense?");
    expect(buttons(el)).toEqual(["Continue"]);
  });
});

describe("the why screen on a slow load", () => {
  it("a miss whose simpler text is late settles on Continue, and the late text never swaps the keys", async () => {
    vi.resetModules();
    vi.doMock("../practice-ladder/simpler", async () => {
      await new Promise((r) => setTimeout(r, 2500));
      return { SIMPLER_SOURCES: { reasons: {}, takeaways: { "u1-rank-cation": "Late line." }, firstSteps: {} } };
    });
    const fresh = await import("../practice-ladder/WhyStep");
    const entry = practicePool("u1-rank-cation")[0]!;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(createElement(fresh.WhyStep, { entry, right: false, home: "u1-rank-cation", header: null, onContinue: () => {} })));
    const keys = () => [...host.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(keys()).toEqual([]);
    await act(async () => {
      await new Promise((r) => setTimeout(r, fresh.SIMPLER_WAIT_MS + 200));
    });
    expect(keys()).toEqual(["Continue"]);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1500));
    });
    expect(keys()).toEqual(["Continue"]);
    act(() => root.unmount());
    host.remove();
    vi.doUnmock("../practice-ladder/simpler");
  }, 15000);
});
