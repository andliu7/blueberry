/**
 * A Challenge is honest (critic, 28 Dec 2026): a scored run never asks a
 * question at the rung that cannot be missed, one paid entry is one run, and a
 * review that can turn a lesson gold asks everything it has.
 */
import { describe, expect, it } from "vitest";
import type { EconomyEvent } from "@blueberry/economy";
import { gradedBeat, gradedRung } from "../beats/gradedRung";
import { gradeMcq } from "../beats/mcq/grade";
import { challengePool } from "../beats/practice/pools";
import { answerProblem, challengePassed, cleared, endPerfectReview, startLessonRun, startPracticeRun, type LessonRule } from "../beats/practice/run";
import { clearsBeat, type McqBeat } from "../beats/types";
import { lessonMeetBeats, planLesson, recycleBeatsFor } from "../beats/template";
import { lessonFinished, openChallengeEntry, spendChallengeEntry } from "../charge/challengeEntry";
import { PATHWAY_UNITS } from "../demo/pathwayMap";

const nodes = PATHWAY_UNITS.flatMap((unit) => unit.nodes.map((node) => node.id));
const wrongOn = (beat: McqBeat) =>
  gradeMcq({ beat: gradedBeat(beat), level: gradedRung(beat.levels), chosenId: beat.options.find((o) => o.id !== beat.correctOptionId)!.id, elapsedMs: 1, at: "2026-12-29T00:00:00.000Z" });

describe("a scored run grades every question", () => {
  it("counts a wrong pick as wrong on every Challenge question, the first-meeting ones included", () => {
    let firstMeeting = 0;
    for (const id of nodes) {
      for (const entry of challengePool(id)) {
        if (entry.item.kind !== "mcq") continue;
        if (!entry.item.beat.levels.some((level) => level > 0)) firstMeeting += 1;
        const reveal = wrongOn(entry.item.beat);
        expect(reveal.firstMeeting, entry.id).toBe(false);
        expect(clearsBeat(reveal.result), entry.id).toBe(false);
        expect(gradedBeat(entry.item.beat).levels, entry.id).toContain(gradedRung(entry.item.beat.levels));
      }
    }
    // The case that was broken still exists, so this test still tests it.
    expect(firstMeeting).toBeGreaterThan(0);
  });

  it("ends a Challenge at its first miss, with no pass", () => {
    const over = answerProblem(startPracticeRun(["a", "b", "c"], true), false);
    expect(over.finished).toBe(true);
    expect(challengePassed(over)).toBe(false);
  });

  it("can bring back an opening question missed in a review", () => {
    const id = nodes.find((one) => planLesson(one)?.steps.some((step) => step.beat.kind === "meet"))!;
    const missed = lessonMeetBeats(id)[0]!.id;
    expect(recycleBeatsFor(planLesson(id)!, [missed]).map((beat) => beat.id)).toEqual([missed]);
  });
});

describe("one paid entry is one Challenge run", () => {
  const store = () => {
    const held = new Map<string, string>();
    return { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) };
  };
  const paid = (at: string, entry?: "challenge"): EconomyEvent => ({ id: at, kind: "node_started", at, tz: "UTC", nodeId: "n", nodeKind: "concept", ...(entry === undefined ? {} : { entry }) });

  it("opens on a paid entry, stays shut once it is used up, and opens again on the next one", () => {
    const storage = store();
    expect(openChallengeEntry([paid("1")], "n", storage)).toBeNull();
    const first = [paid("1"), paid("2", "challenge")];
    expect(openChallengeEntry(first, "n", storage)).toBe("2");
    // A reload in the middle of a clean run is still the same paid run.
    expect(openChallengeEntry(first, "n", storage)).toBe("2");
    spendChallengeEntry("n", "2", storage);
    expect(openChallengeEntry(first, "n", storage)).toBeNull();
    expect(openChallengeEntry([...first, paid("3", "challenge")], "n", storage)).toBe("3");
  });

  it("knows a finished lesson from one only started", () => {
    expect(lessonFinished([paid("1")], "n")).toBe(false);
    expect(lessonFinished([{ id: "t", kind: "tested_out", at: "2", tz: "UTC", testId: "x", nodeIds: ["n"] }], "n")).toBe(true);
  });
});

describe("a review that can turn a lesson gold asks everything it has", () => {
  const rule: LessonRule = { clearAt: 2, cap: 6, ideaOf: { a: 0, b: 1, c: 0, d: 1 }, uncounted: [], making: null, full: true };
  const open = () => startLessonRun(["a", "b", "c", "d"], rule);

  it("goes past the clear while nothing is wrong, and clears at the end", () => {
    let run = answerProblem(answerProblem(open(), true), true);
    expect(run.finished).toBe(false);
    run = answerProblem(answerProblem(run, true), true);
    expect(run.finished && cleared(run)).toBe(true);
  });

  it("ends like any lesson once it cannot be perfect", () => {
    const run = answerProblem(open(), true);
    expect(answerProblem(endPerfectReview(run), true).finished).toBe(true);
  });
});
