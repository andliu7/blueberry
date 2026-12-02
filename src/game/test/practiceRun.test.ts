/**
 * The in-a-row run (beats/practice/run.ts), over small fixture id lists. No
 * pool content is used here on purpose: the rules are about ids and answers.
 */
import { describe, expect, it } from "vitest";

import {
  CLEAR_AT,
  POOL_SLACK,
  REQUEUE_GAP,
  RUN_TIERS,
  answerProblem,
  challengePassed,
  cleared,
  currentProblem,
  endSaid,
  lessonCleared,
  missedIdea,
  nextTier,
  startLessonRun,
  startPracticeRun,
  stopRun,
  tierFor,
  unreachableTiers,
  waitingMisses,
  type LessonRule,
  type PracticeRunState,
} from "../beats/practice/run";
import { readBestRun, recordBestRun } from "../beats/practice/bestRun";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function play(state: PracticeRunState, answers: readonly boolean[]): PracticeRunState {
  return answers.reduce((live, correct) => answerProblem(live, correct), state);
}

describe("the tier constant", () => {
  it("holds the owner's three tiers in one place, the first being the clear", () => {
    expect(RUN_TIERS.map((tier) => [tier.name, tier.at])).toEqual([
      ["Pro", 3],
      ["Master", 5],
      ["Prodigy", 10],
    ]);
    expect(CLEAR_AT).toBe(3);
  });

  it("names the tier a run reached and the one above it", () => {
    expect(tierFor(2)).toBeNull();
    expect(tierFor(3)?.name).toBe("Pro");
    expect(tierFor(9)?.name).toBe("Master");
    expect(tierFor(10)?.name).toBe("Prodigy");
    expect(nextTier(0)?.name).toBe("Pro");
    expect(nextTier(4)?.name).toBe("Master");
    expect(nextTier(10)).toBeNull();
  });

  it("reports Prodigy unreachable under 12 problems, as the owner set it, and never pads", () => {
    expect(POOL_SLACK).toBe(2);
    expect(unreachableTiers(12)).toEqual([]);
    expect(unreachableTiers(11).map((tier) => tier.name)).toEqual(["Prodigy"]);
    expect(unreachableTiers(10).map((tier) => tier.name)).toEqual(["Prodigy"]);
    expect(unreachableTiers(6).map((tier) => tier.name)).toEqual(["Master", "Prodigy"]);
    expect(startPracticeRun(["a", "a", "b"]).queue).toEqual(["a", "b"]);
  });
});

describe("the run", () => {
  it("plays the pool in authored order", () => {
    const state = startPracticeRun(ids(4));
    expect(currentProblem(state)).toBe("p1");
    expect(currentProblem(play(state, [true]))).toBe("p2");
  });

  it("adds one per right answer and resets to zero on a miss", () => {
    const state = play(startPracticeRun(ids(8)), [true, true, false]);
    expect(state.run).toBe(0);
    expect(state.best).toBe(2);
    expect(play(state, [true]).run).toBe(1);
  });

  it(`brings a missed problem back ${REQUEUE_GAP} problems later`, () => {
    const state = play(startPracticeRun(ids(6)), [false]);
    expect(state.queue).toEqual(["p2", "p3", "p1", "p4", "p5", "p6"]);
  });

  it("brings a problem back at most once per session", () => {
    let state = play(startPracticeRun(ids(3)), [false]);
    expect(state.queue).toEqual(["p2", "p3", "p1"]);
    state = play(state, [true, true, false]);
    expect(state.queue).toEqual([]);
    expect(state.requeued).toEqual(["p1"]);
    expect(state.finished).toBe(true);
  });

  it("puts a missed problem last when fewer than the gap remain, so the session still ends", () => {
    const state = play(startPracticeRun(ids(2)), [true, false]);
    expect(state.queue).toEqual(["p2"]);
    const done = play(state, [false]);
    expect(done.finished).toBe(true);
    expect(done.answered).toBe(3);
  });

  it("clears at 3 in a row, and going on is optional", () => {
    const state = play(startPracticeRun(ids(12)), [true, true, true]);
    expect(cleared(state)).toBe(true);
    expect(state.finished).toBe(false);
    const stopped = stopRun(state);
    expect(stopped.finished).toBe(true);
    expect(cleared(stopped)).toBe(true);
    expect(currentProblem(stopped)).toBeNull();
  });

  it("keeps the clear after a later miss: the tier was reached", () => {
    const state = play(startPracticeRun(ids(12)), [true, true, true, false]);
    expect(state.run).toBe(0);
    expect(cleared(state)).toBe(true);
  });

  it("a miss in the Master tier goes back one problem, not to zero", () => {
    const state = play(startPracticeRun(ids(14)), [true, true, true, true, true, false]);
    expect(state.run).toBe(4);
    expect(state.best).toBe(5);
    expect(play(state, [true]).run).toBe(5);
  });

  it("a miss in the Prodigy run goes back one problem, and below Master still resets", () => {
    const deep = play(startPracticeRun(ids(20)), [...Array(9).fill(true), false]);
    expect(deep.run).toBe(8);
    expect(deep.finished).toBe(false);
    expect(play(startPracticeRun(ids(12)), [true, true, true, true, false]).run).toBe(0);
  });

  it("a Challenge is not softened", () => {
    expect(play(startPracticeRun(ids(12), true), [true, true, true, true, true, false]).run).toBe(0);
  });

  it("ends at the top tier", () => {
    const state = play(startPracticeRun(ids(12)), Array(10).fill(true));
    expect(state.finished).toBe(true);
    expect(endSaid(state)).toBe("10 in a row. Prodigy: this lesson is cleared.");
  });

  it("ends honestly, uncleared, when the pool runs out before 3 in a row", () => {
    const state = play(startPracticeRun(ids(4)), [true, false, true, true, false, true]);
    expect(state.finished).toBe(true);
    expect(cleared(state)).toBe(false);
    expect(state.best).toBe(2);
    expect(endSaid(state)).toBe("2 in a row. 3 in a row clears it, so come back for another go.");
  });

  it("ignores answers after the session ends, and an empty pool starts finished", () => {
    const done = stopRun(startPracticeRun(ids(3)));
    expect(answerProblem(done, true)).toBe(done);
    expect(startPracticeRun([]).finished).toBe(true);
  });

  it("can never loop: every answer shortens the queue or spends the one requeue", () => {
    let state = startPracticeRun(ids(12));
    let steps = 0;
    while (!state.finished) {
      state = answerProblem(state, false);
      steps += 1;
      expect(steps).toBeLessThanOrEqual(24);
    }
    expect(steps).toBe(24);
  });
});

describe("the best run, kept locally as presentation", () => {
  function memory(): Storage {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key) => data.get(key) ?? null,
      key: (i) => [...data.keys()][i] ?? null,
      removeItem: (key) => void data.delete(key),
      setItem: (key, value) => void data.set(key, value),
    };
  }

  it("keeps the larger run per node and survives storage that throws", () => {
    const storage = memory();
    expect(readBestRun("u1-x", storage)).toBe(0);
    expect(recordBestRun("u1-x", 4, storage)).toBe(4);
    expect(recordBestRun("u1-x", 2, storage)).toBe(4);
    expect(readBestRun("u1-x", storage)).toBe(4);
    expect(readBestRun("u1-y", storage)).toBe(0);
    const broken = { ...storage, getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } as Storage;
    expect(readBestRun("u1-x", broken)).toBe(0);
    expect(recordBestRun("u1-x", 3, broken)).toBe(3);
  });
});

describe("a Challenge over the same run: no second chance", () => {
  it("ends at the first miss, with nothing requeued, and fails", () => {
    const state = play(startPracticeRun(ids(5), true), [true, true, false]);
    expect(state.finished).toBe(true);
    expect(state.requeued).toEqual([]);
    expect(currentProblem(state)).toBeNull();
    expect(challengePassed(state)).toBe(false);
    expect(endSaid(state)).toBe("A miss ends a Challenge. You had 2 of 3 right when it stopped.");
  });

  it("a miss on the last problem is still a fail", () => {
    const state = play(startPracticeRun(ids(3), true), [true, true, false]);
    expect(state.finished).toBe(true);
    expect(challengePassed(state)).toBe(false);
  });

  it("passes only when every problem in the set was right first time, past the top tier", () => {
    let state = play(startPracticeRun(ids(12), true), Array.from({ length: 10 }, () => true));
    // Ten in a row ends a Practice run at Prodigy; a Challenge plays the whole set.
    expect(state.finished).toBe(false);
    expect(challengePassed(state)).toBe(false);
    state = play(state, [true, true]);
    expect(state.finished).toBe(true);
    expect(challengePassed(state)).toBe(true);
    expect(endSaid(state)).toBe("12 of 12 right first time. Challenge passed.");
  });

  it("never passes a Practice run, however it went", () => {
    const state = play(startPracticeRun(ids(3)), [true, true, true]);
    expect(state.finished).toBe(true);
    expect(challengePassed(state)).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* A lesson with parts: Practice ends when cleared                     */
/* (documentation/designs/lesson-parts.md)                             */
/* ------------------------------------------------------------------ */

describe("a lesson's Practice ends when it is cleared", () => {
  // Six of the lesson's own questions on three ideas, and one earlier-lesson question.
  const ideaOf = { a1: 0, a2: 0, b1: 1, b2: 1, c1: 2, c2: 2 };
  const rule = (over: Partial<LessonRule> = {}): LessonRule => ({ clearAt: 2, cap: 6, ideaOf, uncounted: ["old"], making: null, ...over });
  const run = (queue: readonly string[], over: Partial<LessonRule> = {}) => startLessonRun(queue, rule(over));

  it("clears a simple lesson at 2 right on 2 ideas, and stops asking", () => {
    const state = play(run(["a1", "b1", "c1", "a2"]), [true, true]);
    expect(lessonCleared(state)).toBe(true);
    expect(cleared(state)).toBe(true);
    expect(state.finished).toBe(true);
    expect(state.answered).toBe(2);
    expect(state.counted).toEqual(["a1", "b1"]);
  });

  it("clears a hard lesson at 3, not at 2", () => {
    const two = play(run(["a1", "b1", "c1", "a2"], { clearAt: 3, cap: 8 }), [true, true]);
    expect(two.finished).toBe(false);
    const three = answerProblem(two, true);
    expect(three.finished).toBe(true);
    expect(lessonCleared(three)).toBe(true);
  });

  it("does not clear on 2 right that test one idea", () => {
    const state = play(run(["a1", "a2", "b1", "c1"]), [true, true]);
    expect(state.counted).toEqual(["a1", "a2"]);
    expect(state.finished).toBe(false);
    expect(lessonCleared(answerProblem(state, true))).toBe(true);
  });

  it("a miss does not reset the count: it comes back 2 later and blocks the clear until it is right", () => {
    // a1 right, b1 missed, c1 right: 2 counted on 2 ideas, but b1 is still waiting.
    let state = play(run(["a1", "b1", "c1", "a2", "b2", "c2"]), [true, false]);
    expect(state.counted).toEqual(["a1"]);
    expect(state.queue.indexOf("b1")).toBe(Math.min(REQUEUE_GAP, 4));
    expect(waitingMisses(state)).toEqual(["b1"]);
    state = answerProblem(state, true);
    expect(state.counted).toEqual(["a1", "c1"]);
    expect(state.finished).toBe(false);
    expect(lessonCleared(state)).toBe(false);
    // The question before the return, then the return itself.
    state = answerProblem(state, true);
    expect(currentProblem(state) === "b1" || state.finished).toBe(true);
    if (!state.finished) state = answerProblem(state, true);
    expect(lessonCleared(state)).toBe(true);
    expect(state.finished).toBe(true);
  });

  it("does not count a returned miss when it is answered right", () => {
    // b1 missed first, so the counted answers must come from other questions.
    let state = play(run(["b1", "a1", "old", "c1"], { cap: 8 }), [false, true]);
    expect(currentProblem(state)).toBe("old");
    state = answerProblem(state, true);
    expect(currentProblem(state)).toBe("b1");
    state = answerProblem(state, true);
    expect(state.counted).toEqual(["a1"]);
    expect(waitingMisses(state)).toEqual([]);
    expect(state.finished).toBe(false);
  });

  it("asks the earlier-lesson question and never counts it, right or wrong", () => {
    const right = play(run(["a1", "old", "b1"]), [true, true]);
    expect(right.counted).toEqual(["a1"]);
    expect(right.finished).toBe(false);
    const wrong = play(run(["a1", "old", "b1"]), [true, false]);
    expect(wrong.counted).toEqual(["a1"]);
    // It does not come back and does not block the clear.
    expect(wrong.queue).toEqual(["b1"]);
    expect(lessonCleared(answerProblem(wrong, true))).toBe(true);
  });

  it("does not count a two-option pick whose say-why was not right", () => {
    let state = answerProblem(run(["a1", "b1", "c1"]), true, false);
    expect(state.counted).toEqual([]);
    state = play(state, [true]);
    expect(state.finished).toBe(false);
    expect(lessonCleared(answerProblem(state, true))).toBe(true);
  });

  it("a hard drawing lesson needs its drawing among the right answers", () => {
    const over = { clearAt: 3, cap: 8, making: ["c1"] } as const;
    const noDrawing = play(run(["a1", "b1", "a2", "c1", "b2"], over), [true, true, true]);
    expect(noDrawing.counted?.length).toBe(3);
    expect(noDrawing.finished).toBe(false);
    expect(lessonCleared(answerProblem(noDrawing, true))).toBe(true);
  });

  it("ends uncleared at the cap, simple 6, with the missed idea named for the next try", () => {
    const state = play(run(["a1", "b1", "c1", "a2", "b2", "c2"]), [false, false, false, false, false, false]);
    expect(state.finished).toBe(true);
    expect(state.answered).toBe(6);
    expect(cleared(state)).toBe(false);
    expect(missedIdea(state)).toBe(0);
  });

  it("leaves the plain practice run, the exam and the Challenge on their own rules", () => {
    const plain = play(startPracticeRun(ids(6)), [true, true]);
    expect(plain.lesson).toBeUndefined();
    expect(plain.finished).toBe(false);
    expect(cleared(play(plain, [true]))).toBe(true);
    expect(lessonCleared(plain)).toBe(false);
  });
});
