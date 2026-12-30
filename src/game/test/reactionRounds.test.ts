import { describe, expect, it } from "vitest";
import { GOLD_AFTER_MS, goldOpensAt, roundFor, withDrawing, withStatus, type MechProgress } from "../sandbox/mechanismProgress";

const EMPTY: MechProgress = { v: 1, byId: {} };
const CLEAN = { helped: false, misses: 0 };
const T = 1_800_000_000_000;

describe("reaction rounds", () => {
  it("goes help, then on your own, then gold a week later", () => {
    expect(roundFor(undefined)).toBe("help");
    const one = withDrawing(EMPTY, "a", { helped: true, misses: 0 }, T);
    expect(roundFor(one.byId.a)).toBe("solo");
    const two = withDrawing(one, "a", CLEAN, T + 1);
    expect(roundFor(two.byId.a)).toBe("keep");
    const opens = goldOpensAt(two.byId.a)!;
    expect(opens).toBe(new Date(T + 1 + GOLD_AFTER_MS).setHours(0, 0, 0, 0));
    const early = withDrawing(two, "a", CLEAN, opens - 1);
    expect(roundFor(early.byId.a)).toBe("keep");
    const late = withDrawing(early, "a", CLEAN, opens);
    expect(roundFor(late.byId.a)).toBe("kept");
  });

  it("a miss or a hint finishes the reaction without filling the card", () => {
    for (const drawing of [{ helped: false, misses: 1 }, { helped: true, misses: 0 }]) {
      const after = withDrawing(withDrawing(EMPTY, "a", drawing, T), "a", drawing, T + 1);
      expect(after.byId.a?.status).toBe("done");
      expect(roundFor(after.byId.a)).toBe("solo");
    }
  });

  it("never takes a round back", () => {
    const gold = withDrawing(withDrawing(EMPTY, "a", CLEAN, T), "a", CLEAN, T + GOLD_AFTER_MS);
    const worse = withDrawing(gold, "a", { helped: true, misses: 5 }, T + 2 * GOLD_AFTER_MS);
    // drawnAt and days move on, because the reaction was drawn again. The rounds do not.
    const { helpedAt, soloAt, goldAt, status } = gold.byId.a!;
    expect(worse.byId.a).toMatchObject({ helpedAt, soloAt, goldAt, status });
    expect(withStatus(gold, "a", "watched", T)).toBe(gold);
  });

  it("reads a record from before rounds as past the helped round", () => {
    expect(roundFor({ status: "done", at: T })).toBe("solo");
    expect(roundFor({ status: "watched", at: T })).toBe("help");
  });
});
