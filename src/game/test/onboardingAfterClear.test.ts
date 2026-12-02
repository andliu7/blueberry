/**
 * What onboarding asks AFTER the first cleared lesson: the goal on the streak
 * screen, "How did you hear about us?" once on the path, and one share button.
 * Pins the rules in onboarding/afterClear.ts
 * (documentation/designs/onboarding-paywall-test.md, 12.3).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { EconomyEvent } from "@blueberry/economy";
import {
  HEAR_LAST_CLEAR,
  HEAR_STORAGE_KEY,
  clearedLessons,
  goalChosen,
  hearAsked,
  hearCardDue,
  markHearAsked,
  shareUrl,
} from "../onboarding/afterClear";

const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");
const event = (fields: Record<string, unknown>) => fields as unknown as EconomyEvent;

describe("the hear card", () => {
  it("waits for the first cleared lesson and shows only on the path", () => {
    expect(hearCardDue({ cleared: 0, asked: false, onPath: true })).toBe(false);
    expect(hearCardDue({ cleared: 1, asked: false, onPath: true })).toBe(true);
    expect(hearCardDue({ cleared: 1, asked: false, onPath: false })).toBe(false);
  });

  it("shows once, and never to a student many lessons in", () => {
    expect(hearCardDue({ cleared: 1, asked: true, onPath: true })).toBe(false);
    expect(hearCardDue({ cleared: HEAR_LAST_CLEAR, asked: false, onPath: true })).toBe(true);
    expect(hearCardDue({ cleared: HEAR_LAST_CLEAR + 1, asked: false, onPath: true })).toBe(false);
  });

  it("remembers that it was asked, and survives a blocked store", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    expect(hearAsked(storage)).toBe(false);
    markHearAsked(storage);
    expect(store.get(HEAR_STORAGE_KEY)).toBe("1");
    expect(hearAsked(storage)).toBe(true);
    expect(hearAsked(null)).toBe(false);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(hearAsked(blocked)).toBe(false);
    expect(() => markHearAsked(blocked)).not.toThrow();
  });

  it("sends nothing when it is closed", () => {
    const card = read("onboarding/HearCard.tsx");
    // The close button's own tag: it calls onDone and nothing else, and carries no tracking mark.
    const close = /<button[^>]*ac-hear__close[^>]*>/.exec(card)?.[0] ?? "";
    expect(close).toContain("onClick={onDone}");
    expect(close).not.toContain("trackChoice");
    expect(close).not.toContain("data-track");
  });
});

describe("the goal on the first streak screen", () => {
  it("counts as chosen only once a goal was really picked", () => {
    expect(goalChosen([])).toBe(false);
    expect(goalChosen([event({ kind: "node_cleared" })])).toBe(false);
    expect(goalChosen([event({ kind: "settings" })])).toBe(false);
    expect(goalChosen([event({ kind: "settings", dailyGoal: 48 })])).toBe(true);
  });

  it("counts cleared lessons from the journal it is given", () => {
    expect(clearedLessons([event({ kind: "node_cleared" }), event({ kind: "attempt" }), event({ kind: "node_cleared" })])).toBe(2);
  });
});

describe("tell a friend", () => {
  it("shares the front door, never the student's own place or account", () => {
    expect(shareUrl({ origin: "https://example.org", pathname: "/site/" })).toBe("https://example.org/site/");
  });

  it("promises no reward", () => {
    const extra = read("onboarding/FirstStreakExtra.tsx").toLowerCase();
    for (const word of ["reward", "bonus", "free month", "coins for"]) expect(extra.includes(`"${word}`)).toBe(false);
  });
});
