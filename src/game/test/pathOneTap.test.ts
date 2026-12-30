/**
 * One tap into a lesson, gold after the Challenge, the guide icon, and the
 * reaction inside the lesson (owner, 28 Dec 2026).
 */
import { readFileSync } from "node:fs";
import type { EconomyEvent } from "@blueberry/economy";
import { describe, expect, it } from "vitest";

import { planLesson } from "../beats/template";
import { hasChallengeRun, isSectionFinal, PATHWAY_UNITS, pathwayNode } from "../demo/pathwayMap";
import { loadUnitGuide } from "../guide";
import { hasGuideSection } from "../guide/lessonGuide";
import { nodeSheetModel, opensAtOnce, type SheetNode } from "../pathway-sheet/nodeSheetModel";
import { WATCH_INDEX } from "../pathway-sheet/watchIndex.generated";
import { lessonReactionFor } from "../reactionLessons/lessonPasses";
import { resumeAtOnce, takeResume } from "../resume/resumeNow";
import { goldNodes, GOLD_FRESH_MS, GOLD_SEEN_KEY, readGoldShine } from "../tabs/pathway/gold";

const NODES = PATHWAY_UNITS.flatMap((unit) => unit.nodes);
const sheet = (over: Partial<SheetNode>): SheetNode => ({ id: "u3-fc-alkyl", kind: "spine", state: "open", title: "A lesson", blurb: "", practiceHref: "#/app/lesson/u3-fc-alkyl", ...over });

describe("a tap on the path", () => {
  it("goes straight into an open, unfinished lesson", () => {
    for (const state of ["open", "current"] as const) {
      expect(opensAtOnce(sheet({ state }))).toBe(true);
      expect(opensAtOnce(sheet({ state, kind: "branch" }))).toBe(true);
    }
  });

  it("opens the sheet on a finished, locked or unwritten stop, and on the unit checkpoint", () => {
    for (const state of ["done", "review", "locked"] as const) expect(opensAtOnce(sheet({ state }))).toBe(false);
    expect(opensAtOnce(sheet({ practiceHref: null }))).toBe(false);
    expect(opensAtOnce(sheet({ kind: "gate", checkpoint: { opens: "Unit 2", skipped: [], questions: 20 } }))).toBe(false);
  });

  it("never mentions the Challenge or the reaction before the lesson is finished", () => {
    for (const state of ["open", "current", "locked"] as const) {
      const model = nodeSheetModel(sheet({ state, gold: false }));
      expect(model.offersChallenge).toBe(false);
      expect(model.watch).toBeNull();
      expect(model.goldLine).toBeNull();
    }
    const done = nodeSheetModel(sheet({ state: "done", gold: false }));
    expect(done.offersChallenge).toBe(true);
    expect(done.watch?.push).toBe(WATCH_INDEX["u3-fc-alkyl"]?.push);
    expect(done.goldLine).toBe("Win the Challenge to turn this lesson gold. One miss ends it.");
  });

  it("asks to resume once, for the lesson it named and no other", () => {
    resumeAtOnce("#/app/lesson/u3-fc-alkyl");
    expect(takeResume("u3-fc-alkyl")).toBe(true);
    expect(takeResume("u3-fc-alkyl")).toBe(false);
    resumeAtOnce("#/app/lesson/u3-fc-alkyl");
    expect(takeResume("u1-allylic")).toBe(false);
  });
});

describe("gold", () => {
  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 28, 12, minutes)).toISOString();
  const cleared = (nodeId: string, minutes: number, flawless = false): EconomyEvent => ({ kind: "node_cleared", nodeId, nodeKind: "concept", flawless, stepsInOneSitting: 5, spine: true, difficulty: 2, at: at(minutes), tz: "UTC" });
  const passed = (nodeId: string, minutes: number): EconomyEvent => ({ kind: "challenge_passed", nodeId, at: at(minutes), tz: "UTC" });
  const withRun = NODES.find((node) => node.id === "u3-fc-alkyl")!;
  const without = NODES.find((node) => node.id === "u1-allylic")!;

  it("comes from the Challenge where there is one, never from a perfect lesson", () => {
    expect(hasChallengeRun(withRun)).toBe(true);
    expect(goldNodes([cleared(withRun.id, 1, true), cleared(withRun.id, 2, true)]).size).toBe(0);
    expect([...goldNodes([cleared(withRun.id, 1), passed(withRun.id, 2)])]).toEqual([[withRun.id, at(2)]]);
  });

  it("comes from a perfect review, not the first run, where there is no Challenge", () => {
    expect(hasChallengeRun(without)).toBe(false);
    expect(goldNodes([cleared(without.id, 1, true)]).size).toBe(0);
    expect(goldNodes([cleared(without.id, 1), cleared(without.id, 2)]).size).toBe(0);
    expect(goldNodes([cleared(without.id, 1), cleared(without.id, 2, true)]).get(without.id)).toBe(at(2));
    expect(nodeSheetModel(sheet({ id: without.id, state: "done", gold: false, noChallenge: true })).goldLine).toMatch(/^Review it with no mistakes/);
  });

  it("is never given to a unit checkpoint", () => {
    expect(goldNodes([cleared("u1-check", 1), cleared("u1-check", 2, true), passed("u1-check", 3)]).size).toBe(0);
  });

  it("shines once, only when it was just earned", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const gold = new Map([["a", at(1)]]);
    const now = Date.parse(at(2));
    // A device that has never looked: gold earned earlier does not light up.
    expect(readGoldShine(gold, storage, now)).toBeNull();
    const more = new Map([...gold, ["b", at(2)] as const]);
    expect(readGoldShine(more, storage, now)).toBe("b");
    expect(readGoldShine(more, storage, now)).toBeNull();
    store.set(GOLD_SEEN_KEY, "none");
    expect(readGoldShine(more, storage, now + GOLD_FRESH_MS + 1)).toBeNull();
  });

  it("moves only for a student who has not turned motion off", () => {
    const css = readFileSync(new URL("../tabs/pathway/pathGold.css", import.meta.url), "utf8");
    const moving = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
    expect(css.match(/animation:/g)).toHaveLength(1);
    expect(moving).toContain('html:not([data-motion="reduced"]) .path-gold__band--go');
  });
});

describe("the guide icon", () => {
  it("shows exactly on the lessons that have a section of their own in a written guide", async () => {
    const wrong: string[] = [];
    for (const unit of PATHWAY_UNITS) {
      const guide = await loadUnitGuide(unit.id);
      const written = new Set((guide?.stages ?? []).flatMap((stage) => stage.lessons.map((lesson) => lesson.node)));
      for (const node of unit.nodes) if (hasGuideSection(node.id) !== written.has(node.id)) wrong.push(node.id);
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it("is never on a quiz", () => {
    for (const node of NODES) if (isSectionFinal(node)) expect(hasGuideSection(node.id), node.id).toBe(false);
  });
});

describe("the reaction inside the lesson", () => {
  it("every lesson with a reaction to draw has the student draw it, on the trainer or at the end", () => {
    const none: string[] = [];
    for (const [id, row] of Object.entries(WATCH_INDEX)) {
      const node = pathwayNode(id);
      if (row.push === undefined || node === null) continue;
      const trainer = planLesson(id)?.steps.some((step) => step.beat.kind === "mechanism" || step.beat.kind === "resonance") === true;
      const ending = lessonReactionFor(id);
      if (ending !== null) expect(ending, id).toBe(row.push);
      if (trainer === (ending !== null)) none.push(id);
    }
    expect(none).toEqual([]);
  });
});
