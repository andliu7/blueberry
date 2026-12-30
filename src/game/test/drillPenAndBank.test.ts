// @vitest-environment jsdom
/**
 * The reaction drill's pen and list (Andrew 3 Dec 2026):
 *   1. "Draw it": a sketch the student marks "Got it" or "Not yet" counts in
 *      the tally, the level and the misses exactly as a right or wrong pick.
 *   2. The chosen way to answer is remembered on this device, and a broken or
 *      missing store reads as Pick.
 *   3. The reaction bank is one vertical list with sort orders, toggles and a
 *      quick all on / all off; all on is the start state.
 *   4. The pen's ink: a tap is a dot, a stroke is a closed outline, and the
 *      sketch's box is what the compare view crops to.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  BANK_SORTS,
  EMPTY_TALLY,
  gradePick,
  hydrate,
  inBank,
  missedAfter,
  readBankOff,
  readMissed,
  readMode,
  readSort,
  scoreAnswer,
  selfVerdict,
  sortFamilies,
  START_LADDER,
  writeBankOff,
  writeMissed,
  writeMode,
  writeSort,
  type DrillFamily,
  type DrillUnit,
  type Score,
} from "../cards/drill/drill";
import { Bank, Result } from "../cards/drill/DrillScreen";
import { inkBox, inkPath, inkPressure, SKETCH_H, SKETCH_W } from "../cards/drill/sketch";
import type { DrillUnitData } from "../cards/drill/types";

let unit: DrillUnit;
beforeAll(async () => {
  const mod = (await import("../cards/drill/u5.generated.ts")) as { DRILL: DrillUnitData };
  unit = hydrate(mod.DRILL);
});
afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

const fam = (id: string, name: string, count: number): DrillFamily => ({ id, name, count, reagents: [], how: "" });
const FAMS = [fam("b", "bromination", 4), fam("a", "Acylation", 9), fam("c", "chlorination", 4), fam("d", "Diels-Alder", 6)];

describe("Draw it: the self-mark is scored like a pick", () => {
  const start: Score = { tally: EMPTY_TALLY, ladder: START_LADDER };

  it("Got it is a right answer and Not yet a wrong one", () => {
    expect(selfVerdict(true)).toBe("right");
    expect(selfVerdict(false)).toBe("wrong");
  });

  it("Got it moves the tally and the ladder exactly as picking the answer does", () => {
    const item = unit.items[0]!;
    const byPick = scoreAnswer(scoreAnswer(start, gradePick(item, item.products[0]!.id), false, 3), gradePick(item, item.products[0]!.id), false, 3);
    const bySelf = scoreAnswer(scoreAnswer(start, selfVerdict(true), false, 3), selfVerdict(true), false, 3);
    expect(bySelf).toEqual(byPick);
    expect(bySelf.tally).toMatchObject({ tried: 2, right: 2, streak: 2 });
    expect(bySelf.ladder.level).toBe(2);
  });

  it("Not yet moves them exactly as a wrong pick does, and adds a miss to that reaction type", () => {
    const item = unit.items[0]!;
    const wrongKey = item.distractors.find((d) => d.why !== "minor" && d.why !== "otherStereo")!.species.id;
    const up: Score = { tally: { tried: 2, right: 2, streak: 2, best: 2 }, ladder: { level: 2, streak: 0, gotIt: false } };
    expect(scoreAnswer(up, selfVerdict(false), false, 3)).toEqual(scoreAnswer(up, gradePick(item, wrongKey), false, 3));
    expect(scoreAnswer(up, selfVerdict(false), false, 3)).toMatchObject({ tally: { tried: 3, right: 2, streak: 0 }, ladder: { level: 1 } });
    expect(missedAfter({}, item.family, false)).toEqual({ [item.family]: 1 });
    const same = { [item.family]: 1 };
    expect(missedAfter(same, item.family, true)).toBe(same);
  });

  it("Show me is never right, whatever the verdict", () => {
    expect(scoreAnswer(start, "right", true, 3).tally).toMatchObject({ tried: 1, right: 0 });
  });

  it("the result after a self-mark says so and shows the sketch", () => {
    const item = unit.items[0]!;
    const sketch = [[{ x: 10, y: 10, p: 0.6 }, { x: 60, y: 40, p: 0.6 }]];
    const got = renderToStaticMarkup(createElement(Result, { item, answered: { verdict: "right", picked: null, gaveUp: false, self: true }, options: [], saved: false, canSave: false, sketch, onSave: () => {} }));
    expect(got).toContain("data-answer-check");
    expect(got).toContain("Got it.");
    expect(got).toContain("Your sketch");
    const notYet = renderToStaticMarkup(createElement(Result, { item, answered: { verdict: "wrong", picked: null, gaveUp: false, self: true }, options: [], saved: false, canSave: true, sketch, onSave: () => {} }));
    expect(notYet).not.toContain("data-answer-check");
    expect(notYet).toContain("Not yet.");
    expect(notYet).not.toContain("Look again at which bonds");
  });
});

describe("the way to answer is remembered", () => {
  it("starts on Pick, and keeps Draw it or Board once chosen", () => {
    expect(readMode()).toBe("pick");
    writeMode("pen");
    expect(readMode()).toBe("pen");
    writeMode("board");
    expect(readMode()).toBe("board");
  });

  it("an unknown value or a store that throws reads as Pick, and writing never throws", () => {
    window.localStorage.setItem("blueberry_drill_mode_v1", "crayon");
    expect(readMode()).toBe("pick");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readMode()).toBe("pick");
    expect(() => writeMode("pen")).not.toThrow();
    expect(readSort()).toBe("course");
    expect(readMissed("u5")).toEqual({});
  });
});

describe("the reaction bank: one sortable list", () => {
  it("course order is the data's own order", () => {
    expect(sortFamilies(FAMS, "course").map((f) => f.id)).toEqual(["b", "a", "c", "d"]);
  });

  it("A to Z ignores case", () => {
    expect(sortFamilies(FAMS, "az").map((f) => f.name)).toEqual(["Acylation", "bromination", "chlorination", "Diels-Alder"]);
  });

  it("most missed puts the most misses first, ties in course order", () => {
    expect(sortFamilies(FAMS, "missed", { c: 3, d: 1 }).map((f) => f.id)).toEqual(["c", "d", "b", "a"]);
    expect(sortFamilies(FAMS, "missed", {}).map((f) => f.id)).toEqual(["b", "a", "c", "d"]);
  });

  it("most problems puts the biggest first, ties in course order", () => {
    expect(sortFamilies(FAMS, "size").map((f) => f.id)).toEqual(["a", "d", "b", "c"]);
  });

  it("sorting never changes the input", () => {
    const before = FAMS.map((f) => f.id);
    sortFamilies(FAMS, "az");
    expect(FAMS.map((f) => f.id)).toEqual(before);
  });

  it("the sort and the misses are remembered", () => {
    writeSort("missed");
    expect(readSort()).toBe("missed");
    window.localStorage.setItem("blueberry_drill_bank_sort_v1", "random");
    expect(readSort()).toBe("course");
    writeMissed("u5", { a: 2 });
    expect(readMissed("u5")).toEqual({ a: 2 });
    window.localStorage.setItem("blueberry_drill_missed_v1:u5", '{"a":"x","b":-1,"c":2}');
    expect(readMissed("u5")).toEqual({ c: 2 });
  });

  it("all on to start; a toggled-off type leaves the problems, and all off empties them", () => {
    expect(readBankOff("u5").size).toBe(0);
    expect(inBank(unit, readBankOff("u5"))).toHaveLength(unit.items.length);
    const first = unit.families[0]!.id;
    writeBankOff("u5", new Set([first]));
    const off = readBankOff("u5");
    expect(inBank(unit, off).some((it) => it.family === first)).toBe(false);
    expect(inBank(unit, new Set(unit.families.map((f) => f.id)))).toHaveLength(0);
  });

  it("renders one row per reaction type in the chosen order, each with its switch state and count, and no chips", () => {
    const off = new Set([unit.families[0]!.id]);
    const html = renderToStaticMarkup(createElement(Bank, { data: unit, off, missed: {}, sort: "az", onSort: () => {}, onToggle: () => {}, onAll: () => {}, open: true }));
    expect(html).not.toContain("dr-chip");
    const rows = [...html.matchAll(/<button type="button" class="dr-row( is-on)?" aria-pressed="(true|false)"><span class="dr-row__text"><span class="dr-row__name">([^<]+)<\/span><span class="dr-row__meta">(\d+) problems?/g)];
    expect(rows).toHaveLength(unit.families.length);
    const names = rows.map((r) => r[3]!.replace(/&#x27;/g, "'").replace(/&amp;/g, "&"));
    expect(names).toEqual(sortFamilies(unit.families, "az").map((f) => f.name));
    for (const r of rows) expect(r[1] === " is-on").toBe(r[2] === "true");
    expect(rows.filter((r) => r[2] === "false")).toHaveLength(1);
    expect(html).toContain(`${unit.families.length - 1} of ${unit.families.length} on`);
    for (const s of BANK_SORTS) expect(html).toContain(`>${s.label}</option>`);
    expect(html).toContain("All on");
    expect(html).toContain("All off");
  });
});

describe("the pen's ink", () => {
  it("a tap is a closed dot, and a stroke is a closed outline", () => {
    expect(inkPath([])).toBe("");
    expect(inkPath([{ x: 50, y: 50, p: 0.6 }])).toMatch(/^M .* Z$/);
    const line = Array.from({ length: 20 }, (_, i) => ({ x: 20 + i * 10, y: 100, p: 0.6 }));
    const d = inkPath(line);
    expect(d.startsWith("M ")).toBe(true);
    expect(d.endsWith(" Z")).toBe(true);
    expect(d).not.toContain("NaN");
  });

  it("a pen's own pressure is used; a mouse's flat 0.5 is replaced by speed, slow heavier than fast", () => {
    expect(inkPressure("pen", 0.9, null, 0, 0, 0)).toBe(0.9);
    expect(inkPressure("mouse", 0.5, null, 0, 0, 0)).toBe(0.65);
    const prev = { x: 0, y: 0, t: 0, p: 0.65 };
    expect(inkPressure("mouse", 0.5, prev, 1, 0, 16)).toBeGreaterThan(inkPressure("mouse", 0.5, prev, 80, 0, 16));
  });

  it("the compare view crops to the ink, and an empty pad has nothing to show", () => {
    expect(inkBox([])).toBeNull();
    const box = inkBox([[{ x: 100, y: 50, p: 0.5 }, { x: 200, y: 150, p: 0.5 }]], 10)!;
    expect(box).toEqual({ x: 90, y: 40, w: 120, h: 120 });
    expect(SKETCH_W / SKETCH_H).toBeCloseTo(4 / 3);
  });
});
