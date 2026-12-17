// @vitest-environment jsdom
/**
 * Admin settings and the task board's Fernly additions (10 Dec, design note
 * documentation/designs/admin-settings-corbel.md):
 *   - the save bar's dirty rule (settingsDraft.ts) and the real page's Save / Discard,
 *   - the Calendar view's date bucketing (calendarModel.ts),
 *   - the per-card Move to menu (MoveToMenu.tsx): keys, pick, close.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BOARD_VIEW_KEY, changeLabel, changedKeys, isDirty, parseBoardView, type AdminSettingsValues } from "../admin/settingsDraft";
import { bucketByDue, countInMonth, monthCells, shiftMonth } from "../admin/calendarModel";
import { MoveToMenu, menuStep } from "../admin/MoveToMenu";
import AdminSettings from "../admin/AdminSettings";
import type { Task } from "../admin/TaskBoard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base: AdminSettingsValues = { look: "lavender", reduceMotion: false, navCollapsed: false, boardView: "board", usageStats: false };

describe("save bar dirty logic", () => {
  it("is clean when the draft equals what is saved", () => {
    expect(isDirty(base, { ...base })).toBe(false);
    expect(changedKeys(base, { ...base })).toEqual([]);
  });

  it("lists each changed key, and flipping back is not a change", () => {
    const draft = { ...base, reduceMotion: true, boardView: "calendar" as const };
    expect(changedKeys(base, draft)).toEqual(["reduceMotion", "boardView"]);
    expect(isDirty(base, draft)).toBe(true);
    expect(isDirty(base, { ...draft, reduceMotion: false, boardView: "board" })).toBe(false);
  });

  it("counts changes in words", () => {
    expect(changeLabel(1)).toBe("1 unsaved change");
    expect(changeLabel(3)).toBe("3 unsaved changes");
  });

  it("reads an unknown board view as the board", () => {
    expect(parseBoardView("calendar")).toBe("calendar");
    expect(parseBoardView(null)).toBe("board");
    expect(parseBoardView("kanban")).toBe("board");
  });
});

const task = (id: string, due: string | null, column: Task["column"] = "todo", pri?: Task["pri"]): Task => ({ id, title: id, label: "Mine", column, due, num: 1, pri });

describe("calendar date bucketing", () => {
  it("draws whole Sunday-first weeks around the month", () => {
    // December 2026 starts on a Tuesday and has 31 days: 2 lead-in days, 35 cells.
    const cells = monthCells(2026, 11);
    expect(cells).toHaveLength(35);
    expect(cells[0]).toEqual({ key: "2026-11-29", day: 29, inMonth: false });
    expect(cells[2]).toEqual({ key: "2026-12-01", day: 1, inMonth: true });
    expect(cells.at(-1)).toEqual({ key: "2027-01-02", day: 2, inMonth: false });
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
    // February 2026 starts on a Sunday and fills exactly four weeks.
    expect(monthCells(2026, 1)).toHaveLength(28);
  });

  it("puts each card on its due day and the rest in No date", () => {
    const tasks = [task("a", "2026-12-10"), task("b", null), task("c", "2026-12-10"), task("d", "2027-01-03"), task("e", "not a date")];
    const { byDay, undated } = bucketByDue(tasks);
    expect(byDay.get("2026-12-10")!.map((t) => t.id)).toEqual(["a", "c"]);
    expect(byDay.get("2027-01-03")!.map((t) => t.id)).toEqual(["d"]);
    expect(undated.map((t) => t.id)).toEqual(["b", "e"]);
    expect(countInMonth(byDay, 2026, 11)).toBe(2);
    expect(countInMonth(byDay, 2027, 0)).toBe(1);
  });

  it("orders a day: open work first, then priority, then board order", () => {
    const tasks = [task("done", "2026-12-10", "done", 1), task("low", "2026-12-10", "todo", 4), task("none", "2026-12-10"), task("urgent", "2026-12-10", "todo", 1), task("doing", "2026-12-10", "doing")];
    expect(bucketByDue(tasks).byDay.get("2026-12-10")!.map((t) => t.id)).toEqual(["urgent", "low", "none", "doing", "done"]);
  });

  it("steps months across the year", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month0: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month0: 11 });
  });

  it("does not change the cards it is given", () => {
    const tasks = [task("a", "2026-12-10"), task("b", "2026-12-10", "todo", 1)];
    const before = JSON.stringify(tasks);
    bucketByDue(tasks);
    expect(JSON.stringify(tasks)).toBe(before);
  });
});

/* ------------------------------------------------------------------ DOM */

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.localStorage.clear();
});

const COLS = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
] as const;
const key = (el: Element, k: string) => act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })));
const click = (el: Element) => act(() => void (el as HTMLElement).click());

describe("Move to menu", () => {
  it("walks with arrow keys and wraps", () => {
    expect(menuStep("ArrowDown", 2, 3)).toBe(0);
    expect(menuStep("ArrowUp", 0, 3)).toBe(2);
    expect(menuStep("Home", 2, 3)).toBe(0);
    expect(menuStep("End", 0, 3)).toBe(2);
    expect(menuStep("x", 0, 3)).toBe(-1);
  });

  it("opens on the current column, moves on a pick, and closes", () => {
    const onMove = vi.fn();
    act(() => root.render(createElement(MoveToMenu<"todo" | "doing" | "done">, { columns: COLS, current: "doing", title: "Card", onMove })));
    const btn = host.querySelector('button[aria-haspopup="menu"]')!;
    expect(btn.getAttribute("aria-label")).toBe("Move Card to another column");
    click(btn);
    const items = Array.from(host.querySelectorAll('[role="menuitemradio"]'));
    expect(items.map((i) => i.textContent?.replace("✓", ""))).toEqual(["To do", "In progress", "Done"]);
    expect(items[1]!.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(items[1]);
    key(items[1]!, "ArrowDown");
    expect(document.activeElement).toBe(items[2]);
    click(items[2]!);
    expect(onMove).toHaveBeenCalledWith("done");
    expect(host.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(btn);
  });

  it("closes on Escape without moving, and picking the current column does nothing", () => {
    const onMove = vi.fn();
    act(() => root.render(createElement(MoveToMenu<"todo" | "doing" | "done">, { columns: COLS, current: "todo", title: "Card", onMove })));
    const btn = host.querySelector('button[aria-haspopup="menu"]')!;
    click(btn);
    key(host.querySelector('[role="menu"]')!, "Escape");
    expect(host.querySelector('[role="menu"]')).toBeNull();
    click(btn);
    click(host.querySelector('[role="menuitemradio"]')!);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("keeps its keys from reaching the card underneath", () => {
    const onCard = vi.fn();
    const card = document.createElement("div");
    card.addEventListener("keydown", onCard);
    host.remove();
    card.appendChild(host);
    document.body.appendChild(card);
    act(() => root.render(createElement(MoveToMenu<"todo" | "doing" | "done">, { columns: COLS, current: "todo", title: "Card", onMove: () => {} })));
    click(host.querySelector('button[aria-haspopup="menu"]')!);
    key(host.querySelector('[role="menuitemradio"]')!, "2");
    expect(onCard).not.toHaveBeenCalled();
    card.remove();
  });
});

describe("admin settings page", () => {
  const savebar = () => host.querySelector('[aria-label="Unsaved changes"]');
  const tab = (name: string) => Array.from(host.querySelectorAll('[role="tab"]')).find((t) => t.textContent === name)!;
  const pressed = (group: string, word: string) => Array.from(host.querySelectorAll(`[aria-label="${group}"] button`)).find((b) => b.textContent === word)!;

  it("shows the save bar only after a change, and Discard puts the draft back", () => {
    act(() => root.render(createElement(AdminSettings)));
    expect(savebar()).toBeNull();
    click(tab("Appearance"));
    click(pressed("Tasks open on", "Calendar"));
    expect(savebar()?.textContent).toContain("1 unsaved change");
    click(Array.from(savebar()!.querySelectorAll("button")).find((b) => b.textContent === "Discard")!);
    expect(pressed("Tasks open on", "Board").getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem(BOARD_VIEW_KEY)).toBeNull();
  });

  it("writes nothing until Save, then stores the choice and says so", () => {
    act(() => root.render(createElement(AdminSettings)));
    click(tab("Appearance"));
    click(pressed("Tasks open on", "Calendar"));
    expect(window.localStorage.getItem(BOARD_VIEW_KEY)).toBeNull();
    click(Array.from(savebar()!.querySelectorAll("button")).find((b) => b.textContent === "Save")!);
    expect(window.localStorage.getItem(BOARD_VIEW_KEY)).toBe("calendar");
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Setting saved");
  });
});
