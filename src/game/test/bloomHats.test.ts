// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?flags="}
/**
 * Bloom's hats and the level sheet (28 Dec): an earned hat is never lost, the
 * pick is kept on the device, meaningful costumes stay bareheaded, and the
 * sheet's numbers are the economy's.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stageFor } from "@blueberry/economy";
import { progress } from "../app/progress";
import { BERRY_COSTUMES } from "../mascot/berryCostume";
import { BERRY_STATES } from "../mascot/berryState";
import { BlueberryMark } from "../mascot/BlueberryMark";
import { HAT_LEVELS, hatFits, hatWonBetween, wornHat } from "../mascot/bloomHats";
import HatArt from "../mascot/hats/HatArt";
import { HAT_NAMES } from "../mascot/hats/hatNames";
import LevelSheet, { levelOpensAt, nextBrings } from "../mascot/progression/LevelSheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= ((query: string) =>
  ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};

describe("which hat Bloom wears", () => {
  it("wears the newest earned hat until the student picks", () => {
    expect(wornHat({ pick: null, level: 1 })).toBeNull();
    expect(wornHat({ pick: null, level: 2 })).toBe("tophat");
    expect(wornHat({ pick: null, level: 6 })).toBe("flask");
    expect(wornHat({ pick: null, level: 40 })).toBe("ring");
  });

  it("keeps the pick, no hat included, at every later level", () => {
    for (let level = 3; level < 30; level += 1) {
      expect(wornHat({ pick: "bell", level })).toBe("bell");
      expect(wornHat({ pick: "none", level })).toBeNull();
    }
  });

  it("does not show a hat this level has not earned", () => {
    expect(wornHat({ pick: "ring", level: 3 })).toBe("bell");
  });

  it("names the hat won across a jump of several levels, and none when there is none", () => {
    expect(hatWonBetween(1, 2)).toBe("tophat");
    expect(hatWonBetween(3, 4)).toBeNull();
    expect(hatWonBetween(4, 8)).toBe("alchemist");
  });

  it("stays off the referee, the trench coat, the nightcap and the chemistry states", () => {
    expect(BERRY_COSTUMES.filter((c) => !hatFits(c, "neutral"))).toEqual(["trench", "referee", "nightcap"]);
    expect(BERRY_STATES.filter((s) => hatFits(undefined, s))).toEqual(["neutral", "charged", "charred"]);
  });
});

describe("the saved pick", () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
  });
  const saved = () => JSON.parse(window.localStorage.getItem("blueberry.bloom.hat.v1") ?? "null") as unknown;

  it("a new hat stays on after the level up, unless the pick was no hat", async () => {
    const hats = await import("../mascot/bloomHats");
    hats.pickHat("tophat");
    hats.keepNewHat(2, 3);
    expect(saved()).toEqual({ pick: "bell", level: 3 });
    hats.pickHat("none");
    hats.keepNewHat(4, 5);
    expect(saved()).toEqual({ pick: "none", level: 5 });
  });

  it("another account's lower level hides the pick without deleting it", async () => {
    const hats = await import("../mascot/bloomHats");
    hats.noteLevel(9);
    hats.pickHat("alchemist");
    hats.noteLevel(1);
    expect(saved()).toEqual({ pick: "alchemist", level: 1 });
  });
});

describe("the drawings", () => {
  it("draws and names every hat, with no ids to collide", () => {
    for (const [hat] of HAT_LEVELS) {
      const svg = renderToStaticMarkup(createElement(HatArt, { hat }));
      expect(svg).toContain("<path");
      expect(svg).not.toMatch(/ id=|url\(|filter/);
      expect(HAT_NAMES[hat].name).not.toBe("");
    }
  });
  it("leaves a berry with no hat exactly as it was", () => {
    expect(renderToStaticMarkup(createElement(BlueberryMark, { eyes: true }))).not.toMatch(/bb-hat|overflow/);
  });
});

describe("the level sheet", () => {
  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    progress.reset();
  });

  it("opens each level where the economy does", () => {
    for (let level = 1; level < 40; level += 1) {
      expect(stageFor(levelOpensAt(level))).toMatchObject({ stage: level, startXp: levelOpensAt(level) });
    }
  });

  it("only promises a hat at the level that has one", () => {
    expect(nextBrings(1).line).toBe("Level 2 brings a new hat: Top hat.");
    expect(nextBrings(3).line).toBe("The next hat, Flask, comes at level 5.");
    expect(nextBrings(10).hat).toBeNull();
  });

  it("says the economy's own numbers, ticks what is earned and locks the rest", () => {
    for (let i = 0; i < 12; i += 1) progress.clearNode(`t-${i}`, "concept", { flawless: false, spine: true });
    const { xp } = progress.getSnapshot().economy;
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(createElement(LevelSheet, { onClose() {} })));
    const bar = host.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute("aria-valuenow")).toBe(String(xp.total - xp.stageStartXp));
    expect(bar.getAttribute("aria-valuemax")).toBe(String(xp.nextStageXp - xp.stageStartXp));
    expect(host.querySelector(".lvs-left")!.textContent).toBe(`${xp.toNextStage} to level ${xp.stage + 1}`);
    expect(host.querySelectorAll('li:not([data-state="ahead"])')).toHaveLength(xp.stage);
    const radios = [...host.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => !r.disabled)).toEqual([true, ...HAT_LEVELS.map(([, at]) => xp.stage >= at)]);
    act(() => radios[0]!.click());
    expect(radios[0]!.checked).toBe(true);
  });
});
