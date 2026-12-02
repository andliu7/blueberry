/**
 * The practice ladder's stepping rule (gauntlet 1 Dec 2026, piece H, DESIGN H2):
 * two right in a row moves up a rung, a miss moves down one, and the top rung
 * held twice is "got it". Plus the pick fallbacks and the in-run reordering.
 */
import { describe, expect, it } from "vitest";

import { GOT_IT_AT_TOP, UP_AFTER, answer, entryDifficulty, ladderItems, pickItem, startLadder, startRungFor, topRungOf, type LadderItem } from "../practice-ladder/ladder";
import { ladderOrder } from "../practice-ladder/inRun";
import { answerProblem, startPracticeRun, REQUEUE_GAP } from "../beats/practice/run";
import { practicePool } from "../beats/practice/pools";
import { PATHWAY_UNITS } from "../demo/pathwayMap";

const replay = (rights: readonly boolean[], top: 1 | 2 | 3 = 3, start: 1 | 2 | 3 = 1) =>
  rights.reduce((state, right) => answer(state, right, top), startLadder("s", start));

describe("stepping rule", () => {
  it("climbs one rung after UP_AFTER right in a row", () => {
    expect(UP_AFTER).toBe(2);
    expect(replay([true]).rung).toBe(1);
    expect(replay([true, true]).rung).toBe(2);
    expect(replay([true, true, true, true]).rung).toBe(3);
  });

  it("steps down one rung on a miss and restarts the streak", () => {
    const at3 = replay([true, true, true, true]);
    expect(at3.rung).toBe(3);
    const missed = answer(at3, false, 3);
    expect(missed.rung).toBe(2);
    expect(missed.streakAtRung).toBe(0);
    // One right after a miss is not enough to climb again.
    expect(answer(missed, true, 3).rung).toBe(2);
  });

  it("never drops below rung 1", () => {
    expect(replay([false, false, false]).rung).toBe(1);
  });

  it("a miss between two rights breaks the run", () => {
    expect(replay([true, false, true]).rung).toBe(1);
  });

  it("sets got it after the top rung holds GOT_IT_AT_TOP times", () => {
    expect(GOT_IT_AT_TOP).toBe(2);
    expect(replay([true, true, true, true, true]).gotIt).toBe(false);
    expect(replay([true, true, true, true, true, true]).gotIt).toBe(true);
  });

  it("keeps got it through a later miss in the same session", () => {
    const got = replay([true, true, true, true, true, true]);
    expect(answer(got, false, 3).gotIt).toBe(true);
  });

  it("uses the pool's own top rung, so a pool without level 3 can be got at 2", () => {
    const got = replay([true, true, true, true], 2);
    expect(got.rung).toBe(2);
    expect(got.gotIt).toBe(true);
  });

  it("a one-rung pool is got after two right", () => {
    expect(replay([true, true], 1).gotIt).toBe(true);
  });

  it("starts at 2 on pace +1 or after a slip, at 1 otherwise", () => {
    expect(startRungFor(1)).toBe(2);
    expect(startRungFor(0)).toBe(1);
    expect(startRungFor(-1)).toBe(1);
    expect(startRungFor(0, true)).toBe(2);
  });

  it("a start rung above the pool's top is read as the top", () => {
    const state = startLadder("s", 3);
    expect(answer(state, false, 2).rung).toBe(1);
  });
});

describe("pickItem", () => {
  const items: LadderItem[] = [
    { id: "a1", d: 1 },
    { id: "b2", d: 2 },
    { id: "c1", d: 1 },
    { id: "d3", d: 3 },
  ];
  const at = (rung: 1 | 2 | 3) => ({ ...startLadder("s", rung) });

  it("takes an unseen item at the rung, in authored order", () => {
    expect(pickItem(items, at(1), new Set())).toBe("a1");
    expect(pickItem(items, at(1), new Set(["a1"]))).toBe("c1");
    expect(pickItem(items, at(2), new Set())).toBe("b2");
  });

  it("falls back to the nearest rung below, then above", () => {
    expect(pickItem(items, at(2), new Set(["b2"]))).toBe("a1");
    expect(pickItem(items, at(1), new Set(["a1", "c1"]))).toBe("b2");
  });

  it("returns null when the pool has run out", () => {
    expect(pickItem(items, at(2), new Set(items.map((item) => item.id)))).toBeNull();
  });

  it("reads the top rung from the items", () => {
    expect(topRungOf(items)).toBe(3);
    expect(topRungOf(items.filter((item) => item.d < 3))).toBe(2);
    expect(topRungOf([])).toBe(1);
  });
});

describe("in the run", () => {
  const items: LadderItem[] = [
    { id: "p1", d: 1 },
    { id: "p2", d: 1 },
    { id: "p3", d: 2 },
    { id: "p4", d: 2 },
    { id: "p5", d: 3 },
  ];

  it("puts the rung's item first and keeps the rest in order", () => {
    const run = startPracticeRun(items.map((item) => item.id));
    const ordered = ladderOrder(run, items, startLadder("s", 2));
    expect(ordered.queue).toEqual(["p3", "p1", "p2", "p4", "p5"]);
  });

  it("never moves a missed problem's return out of its slot", () => {
    let run = startPracticeRun(items.map((item) => item.id));
    run = answerProblem(run, false); // p1 missed, comes back REQUEUE_GAP later
    const returnAt = run.queue.indexOf("p1");
    expect(returnAt).toBe(REQUEUE_GAP);
    const ordered = ladderOrder(run, items, startLadder("s", 3));
    expect(ordered.queue.indexOf("p1")).toBe(returnAt);
    expect(ordered.queue[0]).toBe("p5");
    expect([...ordered.queue].sort()).toEqual([...run.queue].sort());
  });

  it("leaves the run's counts and clear rule untouched", () => {
    const run = answerProblem(startPracticeRun(items.map((item) => item.id)), true);
    const ordered = ladderOrder(run, items, startLadder("s", 2));
    expect({ ...ordered, queue: [] }).toEqual({ ...run, queue: [] });
  });
});

describe("item difficulty comes from the authored levels", () => {
  it("every practice pool entry gets a rung from 1 to 3", () => {
    let entries = 0;
    for (const unit of PATHWAY_UNITS) {
      for (const node of unit.nodes) {
        for (const entry of practicePool(node.id)) {
          const d = entryDifficulty(entry);
          expect([1, 2, 3]).toContain(d);
          entries += 1;
        }
      }
    }
    expect(entries).toBeGreaterThan(0);
  });

  it("some pools really hold more than one rung, so the ladder has somewhere to go", () => {
    const climbable = PATHWAY_UNITS.flatMap((unit) => unit.nodes).filter((node) => new Set(ladderItems(practicePool(node.id)).map((item) => item.d)).size > 1);
    expect(climbable.length).toBeGreaterThan(0);
  });
});
