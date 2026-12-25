import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EconomyEvent } from "@blueberry/economy";
import type { ReviewState } from "../cards/types";
import { ClassDueCard } from "../tabs/feed/ClassDueCard";
import { dueLabel, topDue, useClassDue, type ClassDueItem } from "../tabs/feed/classDue";
import { nextCardsLine, weekLines, weekModel } from "../tabs/feed/weekModel";

const NOW = "2026-08-28T14:00:00.000Z"; // a Friday
const week = (journal: readonly EconomyEvent[]) => weekModel(journal, NOW, "UTC");

function clear(day: string, nodeId: string, flawless = false, right?: number): EconomyEvent {
  return {
    kind: "node_cleared", at: `${day}T12:00:00.000Z`, tz: "UTC", nodeId, nodeKind: "concept",
    flawless, stepsInOneSitting: 9, spine: false, difficulty: 2, ...(right === undefined ? {} : { cleared: right }),
  };
}

describe("weekModel", () => {
  it("an empty journal is an honest empty week, Sunday to Saturday", () => {
    const empty = week([]);
    expect(empty.empty).toBe(true);
    expect(empty.days.map((d) => d.name.charAt(0)).join("")).toBe("SMTWTFS");
    expect(empty.days[5]?.today).toBe(true);
    expect(empty.days[6]?.kind).toBe("future");
    expect(weekLines(empty)).toEqual([]);
  });

  it("counts this week's clears, ignores last week's, and counts a replayed lesson once", () => {
    const model = week([clear("2026-08-20", "a:1"), clear("2026-08-26", "a:2", true, 9), clear("2026-08-28", "a:3", false, 5), clear("2026-08-28", "a:3", false, 6)]);
    expect(model).toMatchObject({ lessons: 2, flawless: 1, firstTry: 20, empty: false });
    expect(model.days.filter((d) => d.kind === "active").map((d) => d.name)).toEqual(["Wednesday", "Friday"]);
  });

  it("never says a zero, and a setting is not study", () => {
    const model = week([{ kind: "cards_reviewed", at: `2026-08-27T12:00:00.000Z`, tz: "UTC", graded: 1 }]);
    expect(weekLines(model).map((l) => `${l.n} ${l.label}`)).toEqual(["1 card reviewed"]);
    expect(week([{ kind: "settings", at: NOW, tz: "UTC", sound: false }]).empty).toBe(true);
  });
});

describe("nextCardsLine", () => {
  const now = new Date(2026, 7, 28, 14);
  const states = (...dayOffsets: number[]): Record<string, ReviewState> =>
    Object.fromEntries(dayOffsets.map((d, i) => [`c${i}`, { cardId: `c${i}`, interval: 1, ease: 2.5, dueAt: new Date(2026, 7, 28 + d, 9).toISOString(), lastRating: null }]));

  it("says today first, then the next day that has any", () => {
    expect(nextCardsLine({}, now)).toBeNull();
    expect(nextCardsLine(states(-2, 0, 4), now)).toBe("2 cards due today");
    expect(nextCardsLine(states(1), now)).toBe("1 card due tomorrow");
    expect(nextCardsLine(states(6, 6, 9), now)).toBe("2 cards due Thursday");
    expect(nextCardsLine(states(10), now)).toBe("1 card due on Sep 7");
  });
});

describe("class work due", () => {
  const item = (assignmentId: string, status: ClassDueItem["status"], dueAt: string | null): ClassDueItem => ({
    assignmentId, status, dueAt, className: "test class", title: "test lesson", kind: "lesson", refId: "u1-kvt",
  });

  it("shows three at most, open work first, soonest first", () => {
    const rows = topDue([item("done", "done", "2026-08-01T00:00:00Z"), item("undated", "not_started", null), item("b", "not_started", "2026-09-02T00:00:00Z"), item("a", "missing", "2026-08-27T12:00:00Z")]);
    expect(rows.map((r) => r.assignmentId)).toEqual(["a", "b", "undated"]);
  });

  it("draws nothing until there is real class work, then links straight to it", () => {
    expect(useClassDue()).toEqual([]);
    expect(renderToStaticMarkup(createElement(ClassDueCard, { items: [] }))).toBe("");
    expect(renderToStaticMarkup(createElement(ClassDueCard, { items: [item("a", "not_started", null)] }))).toContain("#/app/lesson/u1-kvt");
  });

  it("keeps past-due wording calm", () => {
    expect(dueLabel(item("a", "missing", "2026-08-27T12:00:00Z"), new Date(NOW))).toBe("Due Thursday, still open");
    expect(dueLabel(item("a", "late", "2026-08-27T12:00:00Z"), new Date(NOW))).toBe("Done");
  });
});
