// @vitest-environment jsdom

/**
 * The lesson-end tiles when the numbers land AFTER the screen mounted
 * (StatTiles.tsx; BeatRunner passes `banked`, which is null until the store's
 * receipt arrives). A tile must wait empty rather than show a wrong 0, then
 * count up when the number comes, and Bloom's beats must not wait for it.
 *
 * Berry is stubbed to a probe that records the behaviour it was handed.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const behaviours: string[] = [];
vi.mock("../mascot/Berry", () => ({
  Berry: (props: { behaviour?: string }) => {
    behaviours.push(props.behaviour ?? "idle");
    return null;
  },
}));

import { LESSON_COMPLETE } from "../mascot/bloomMotion";
import { BloomLessonComplete } from "../mascot/progression/BloomLessonComplete";
import { wrapReport } from "../mascot/transitions/lessonBeats";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLElement | null = null;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  behaviours.length = 0;
});
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.useRealTimers();
});

const score = { right: 4, asked: 5 };
const report = wrapReport({ perfect: false, tries: 0, wrong: 1, hints: 0, score, coinsOpen: 5 });
const render = (xp: number | null, diamonds: number | null) =>
  act(() => root!.render(createElement(BloomLessonComplete, { reducedMotion: false, xp, diamonds, title: "Lesson cleared!", report, score })));
function mount(xp: number | null, diamonds: number | null): void {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  render(xp, diamonds);
}
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const value = (tone: string) => (container!.querySelector(`[data-tone="${tone}"] .stat-tile__value`)?.textContent ?? "").trim();
const flyers = () => container!.querySelectorAll(".stat-tile__flyer").length;
const status = () => container!.querySelector('[role="status"]')!.textContent;

describe("the lesson-end tiles and late numbers", () => {
  it("lands, then cheers, whatever the numbers are doing", () => {
    mount(null, null);
    advance(LESSON_COMPLETE.landAtMs);
    expect(behaviours.at(-1)).toBe("squash");
    advance(LESSON_COMPLETE.cheerAtMs - LESSON_COMPLETE.landAtMs);
    expect(behaviours.at(-1)).toBe("celebrate");
  });

  it("counts every number up to what was paid by the end", () => {
    mount(19, 30);
    expect(value("xp")).toBe("+0");
    expect(flyers()).toBe(2 * LESSON_COMPLETE.flyers);
    advance(LESSON_COMPLETE.doneMs);
    expect([value("xp"), value("coins"), value("score")]).toEqual(["+19", "+30", "80%"]);
  });

  it("waits empty, never at a wrong 0, then counts when the number lands late", () => {
    mount(null, null);
    advance(LESSON_COMPLETE.doneMs + 1000);
    expect([value("xp"), value("coins")]).toEqual(["", ""]);
    expect(flyers()).toBe(0);
    expect(status()).toBe("");
    render(19, 30);
    expect(flyers()).toBe(2 * LESSON_COMPLETE.flyers);
    advance(LESSON_COMPLETE.flyMs + LESSON_COMPLETE.countUpMs + 50);
    expect([value("xp"), value("coins")]).toEqual(["+19", "+30"]);
  });

  it("says it once to a screen reader, with the final numbers and not the counting", () => {
    mount(19, 30);
    expect(status()).toBe("Lesson cleared. You got 1 wrong. 19 XP earned. 30 coins earned. 4 of 5 right the first time");
    const before = status();
    advance(LESSON_COMPLETE.doneMs);
    expect(status()).toBe(before);
  });
});
