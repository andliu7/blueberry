// @vitest-environment jsdom
/**
 * The focus session plan (gauntlet 1 Dec, DESIGN.md E3): presets on the one
 * clock, leaves to the focused figure, schedules read as sentences, strict
 * mode's lock, and the wiring between the clock, the shield and the session.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_ALLOW,
  FOCUS_PRESETS,
  OPEN_MINUTES,
  awayMs,
  beginSession,
  describeNext,
  describeRule,
  finishSession,
  focusedFigure,
  getFocusSession,
  installFocusSessionWiring,
  isLocked,
  presetOf,
  recordLeave,
  recordReturn,
  resetFocusSessionForTests,
  scheduleState,
  setPlan,
  sessionProgress,
  summaryLine,
  welcomeBackLine,
  endSessionNow,
  type FocusSchedule,
} from "../../lib/focusSession";
import { readFocusTimer, resetFocusStoreForTests, useFocusTimer } from "../../lib/useFocusTimer";
import { resetFocusShieldForTests } from "../../lib/focusShield";
import { surfaceOfTab } from "../tabs/focus/StrictGate";
import { parseLoadingLines, pickQuote } from "../tabs/focus/focusQuote";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MIN = 60_000;

beforeEach(() => {
  localStorage.clear();
  resetFocusSessionForTests();
  resetFocusStoreForTests();
  resetFocusShieldForTests();
});
afterEach(() => {
  resetFocusSessionForTests();
  resetFocusStoreForTests();
});

describe("presets", () => {
  it("are 25, 50, 90 and no limit, and the chip is derived from the clock's settings", () => {
    expect(FOCUS_PRESETS.map((p) => p.focusMinutes)).toEqual([25, 50, 90, OPEN_MINUTES]);
    expect(presetOf({ focusMinutes: 25, breakMinutes: 5 })).toBe("pomodoro");
    expect(presetOf({ focusMinutes: 50, breakMinutes: 10 })).toBe("deep");
    expect(presetOf({ focusMinutes: 90, breakMinutes: 15 })).toBe("long");
    expect(presetOf({ focusMinutes: 40, breakMinutes: 5 })).toBe("custom");
  });
});

describe("leaves and the focused figure", () => {
  it("subtracts time away, counts an open leave to now, and stays inside the plan", () => {
    const leaves = [
      { at: 0, back: 2 * MIN },
      { at: 10 * MIN, back: null },
    ];
    expect(awayMs(leaves, 11 * MIN)).toBe(3 * MIN);
    expect(focusedFigure(25 * MIN, leaves, 11 * MIN, 25 * MIN)).toBe(22 * MIN);
    expect(focusedFigure(1 * MIN, leaves, 11 * MIN, 25 * MIN)).toBe(0);
    expect(focusedFigure(30 * MIN, [], 0, 25 * MIN)).toBe(25 * MIN);
  });

  it("summarises in one kind line, with no currency", () => {
    const base = { startedAt: 0, plannedMs: 25 * MIN, focusedMs: 23 * MIN, endedEarly: false };
    expect(summaryLine({ ...base, leaves: [{ at: 1, back: 2 }, { at: 3, back: 4 }] })).toBe("Focused 23 of 25 minutes. You left the page twice.");
    expect(summaryLine({ ...base, leaves: [{ at: 1, back: 2 }] })).toBe("Focused 23 of 25 minutes. You left the page once.");
    expect(summaryLine({ ...base, leaves: [] })).toBe("Focused 23 of 25 minutes. You stayed on the page the whole time.");
    expect(summaryLine({ ...base, plannedMs: OPEN_MINUTES * MIN, leaves: [] })).toMatch(/^Focused 23 minutes\./);
    // The end banner says the same numbers, and draws no bar when there is no plan to fill.
    expect(sessionProgress({ focusedMs: 12 * MIN, plannedMs: 25 * MIN })).toEqual({ figure: "12 of 25 min", share: 12 / 25 });
    expect(sessionProgress({ focusedMs: 23 * MIN, plannedMs: OPEN_MINUTES * MIN })).toEqual({ figure: "23 min", share: null });
    expect(welcomeBackLine(3 * MIN)).toBe("Welcome back. You were away 3 min.");
    expect(welcomeBackLine(10_000)).toBe("Welcome back. The clock kept going for you.");
  });

  it("records a leave once and closes it on return, then finishes into a log", () => {
    beginSession(0, 25 * MIN);
    recordLeave(5 * MIN);
    recordLeave(6 * MIN);
    recordReturn(8 * MIN);
    recordReturn(9 * MIN);
    expect(getFocusSession().active?.leaves).toEqual([{ at: 5 * MIN, back: 8 * MIN }]);
    expect(getFocusSession().returned).toEqual({ at: 8 * MIN, awayMs: 3 * MIN });
    const log = finishSession(25 * MIN, 25 * MIN, false);
    expect(log?.focusedMs).toBe(22 * MIN);
    expect(getFocusSession().active).toBeNull();
    expect(getFocusSession().last?.leaves).toHaveLength(1);
  });
});

describe("schedules", () => {
  const rule: FocusSchedule = { id: "r", days: [1, 2, 3, 4, 5], start: "18:00", minutes: 50, preset: "deep", strict: true };

  it("read as a sentence", () => {
    expect(describeRule(rule)).toBe("Weekdays at 6:00 pm, 50 min, strict");
    expect(describeRule({ ...rule, days: [0, 6], start: "09:30", strict: false })).toBe("Weekends at 9:30 am, 50 min");
    expect(describeRule({ ...rule, days: [1, 3] })).toBe("Mon, Wed at 6:00 pm, 50 min, strict");
  });

  it("know when one is on and when the next one is", () => {
    // Monday 1 Dec 2025 is a Monday; local time.
    const mon5pm = new Date(2025, 11, 1, 17, 0).getTime();
    const mon6_10pm = new Date(2025, 11, 1, 18, 10).getTime();
    const fri8pm = new Date(2025, 11, 5, 20, 0).getTime();
    const next = scheduleState([rule], mon5pm);
    expect(next?.kind).toBe("next");
    expect(describeNext(next!.startsAt, mon5pm)).toBe("Next session today 6:00 pm");
    expect(scheduleState([rule], mon6_10pm)?.kind).toBe("now");
    const weekend = scheduleState([rule], fri8pm);
    expect(new Date(weekend!.startsAt).getDay()).toBe(1);
    expect(describeNext(weekend!.startsAt, fri8pm)).toBe("Next session Mon 6:00 pm");
    expect(scheduleState([], mon5pm)).toBeNull();
  });
});

describe("strict mode", () => {
  it("locks surfaces outside the allow list only during a strict session", () => {
    expect(DEFAULT_ALLOW).not.toContain("feed");
    expect(DEFAULT_ALLOW).not.toContain("shop");
    const plan = getFocusSession().plan;
    expect(isLocked({ plan, active: null }, "feed")).toBe(false);
    setPlan({ strict: true });
    beginSession(0, 25 * MIN);
    const s = getFocusSession();
    expect(isLocked(s, "feed")).toBe(true);
    expect(isLocked(s, "shop")).toBe(true);
    expect(isLocked(s, "cards")).toBe(false);
    expect(isLocked(s, "sandbox")).toBe(false);
  });

  it("maps every tab route to a surface, and never locks Focus", () => {
    expect(surfaceOfTab("focus", [])).toBeNull();
    expect(surfaceOfTab("pathway", ["shop"])).toBe("shop");
    expect(surfaceOfTab("pathway", ["train"])).toBe("path");
    expect(surfaceOfTab("feed", [])).toBe("feed");
    expect(surfaceOfTab("periodic", [])).toBe("tools");
    expect(surfaceOfTab("messages", [])).toBe("me");
  });
});

describe("wiring the clock, the shield and the session", () => {
  function setHidden(hidden: boolean) {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  }

  function clock() {
    let api: ReturnType<typeof useFocusTimer> | null = null;
    function Probe() {
      api = useFocusTimer();
      return null;
    }
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(createElement(Probe)));
    return { get: () => api!, unmount: () => act(() => root.unmount()) };
  }

  it("starts a session on Start, records a leave while hidden, and End closes it with a summary", async () => {
    installFocusSessionWiring();
    const c = clock();
    act(() => c.get().start("focus"));
    expect(getFocusSession().active).not.toBeNull();
    expect(getFocusSession().active?.plannedMs).toBe(25 * MIN);
    setHidden(true);
    await new Promise((r) => setTimeout(r, 15));
    setHidden(false);
    expect(getFocusSession().active?.leaves).toHaveLength(1);
    expect(getFocusSession().returned).not.toBeNull();
    act(() => {
      endSessionNow(c.get().reset);
    });
    expect(readFocusTimer().phase).toBe("idle");
    expect(getFocusSession().active).toBeNull();
    expect(summaryLine(getFocusSession().last!)).toContain("You left the page once.");
    c.unmount();
  });

  it("does not count a leave while paused, and a reset elsewhere drops the session quietly", async () => {
    installFocusSessionWiring();
    const c = clock();
    act(() => c.get().start("focus"));
    await new Promise((r) => setTimeout(r, 15));
    act(() => c.get().pause());
    setHidden(true);
    setHidden(false);
    expect(getFocusSession().active?.leaves).toHaveLength(0);
    act(() => c.get().reset());
    expect(getFocusSession().active).toBeNull();
    expect(getFocusSession().last).toBeNull();
    c.unmount();
  });

  it("strict mode flashes the time left in the tab title while hidden", () => {
    setPlan({ strict: true });
    installFocusSessionWiring();
    const c = clock();
    act(() => c.get().start("focus"));
    expect(getFocusSession().active?.strict).toBe(true);
    document.title = "Blueberry";
    setHidden(true);
    expect(getFocusSession().active?.leaves).toHaveLength(1);
    setHidden(false);
    expect(document.title).toBe("Blueberry");
    c.unmount();
  });
});

describe("the quote above the timer", () => {
  it("reads documentation/LOADING-QUOTES.md and skips quotes marked (check)", () => {
    const md = readFileSync(resolve(process.cwd(), "documentation/LOADING-QUOTES.md"), "utf8");
    const lines = parseLoadingLines(md);
    expect(lines.length).toBeGreaterThan(5);
    expect(lines.some((l) => l.who !== null && /check/i.test(l.who))).toBe(false);
    expect(lines.some((l) => l.text === "Line")).toBe(false);
    for (const l of lines) expect(l.text).not.toContain("—");
    expect(pickQuote(lines, () => 0)).toEqual(lines[0]);
    expect(pickQuote([], () => 0)).toBeNull();
  });

  it("parses a table row and a bullet", () => {
    const md = "intro\n- not this\n## Quotes\n| Line | Who |\n|---|---|\n| A line. | Someone |\n| B. | X (check) |\n## Puns\n- A pun.\n";
    expect(parseLoadingLines(md)).toEqual([
      { text: "A line.", who: "Someone" },
      { text: "A pun.", who: null },
    ]);
  });
});
