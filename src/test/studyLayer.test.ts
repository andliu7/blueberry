// @vitest-environment jsdom
/**
 * The study plan drawn on the Schedule calendar: chips beside course dates,
 * ticking, adding, dropping on a day, and the colours in both themes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseCalendar } from "@/components/ui/event-manager";
import { StudyPlanner } from "@/components/study/StudyPlanner";
import { createPlan, isoOf, NO_DAYS_OFF, plusDays, type StudyWork } from "@/lib/studyPlan/plan";
import { studyPlanStore } from "@/lib/studyPlan/store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30_000 });

const today = isoOf(new Date());
const work: StudyWork[] = Array.from({ length: 12 }, (_, i) => ({ id: `practice:x${i}`, kind: "practice", title: `Practice ${i}`, minutes: 10, why: null }));

describe("the plan on the calendar", () => {
  let root: Root;
  let host: HTMLElement;
  beforeEach(async () => {
    studyPlanStore.replace(
      createPlan({ work, dates: { start: today, examDate: plusDays(today, 4), daysOff: NO_DAYS_OFF }, examTitle: "Midterm", unitIds: [], dailyLimit: 60, now: new Date() }),
    );
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root.render(
        createElement(StudyPlanner, {
          courseDates: [],
          children: (study) => createElement(CourseCalendar, { study, dates: [{ id: "q", title: "Quiz 1", kind: "quiz", start: new Date() }] }),
        }),
      );
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    studyPlanStore.replace(null);
  });
  const byLabel = (label: string) => [...host.querySelectorAll<HTMLElement>("[aria-label]")].find((e) => e.getAttribute("aria-label")!.startsWith(label));

  it("draws chips beside the course dates, and no button sits inside another", () => {
    expect(host.querySelectorAll(".study-chip").length).toBeGreaterThan(0);
    expect(host.textContent).toContain("Quiz 1");
    expect(host.textContent).toContain("0 of 12 done");
    expect(host.textContent).toContain("4 days until Midterm");
    expect(host.querySelector("button button")).toBeNull();
  });

  it("ticks an item and counts it", async () => {
    await act(async () => byLabel("Complete Practice 0")!.click());
    expect(studyPlanStore.getSnapshot()!.items.find((i) => i.id === "practice:x0")!.doneBy).toBe("you");
    expect(host.textContent).toContain("1 of 12 done");
  });

  it("moves an item dropped on another day, and explains a day that cannot take it", async () => {
    const drop = async (iso: string) => {
      const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
      const cell = host.querySelector(`[data-day="${new Date(y, m - 1, d).getTime()}"]`)!.parentElement!;
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.assign(event, { dataTransfer: { getData: () => "practice:x0", types: [] } });
      await act(async () => void cell.dispatchEvent(event));
    };
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Month")!.click());
    const target = plusDays(today, 2);
    // The grid holds six weeks, so two days on is always drawn.
    await drop(target);
    expect(studyPlanStore.getSnapshot()!.items.find((i) => i.id === "practice:x0")!.date).toBe(target);
    await drop(plusDays(today, 5));
    expect(studyPlanStore.getSnapshot()!.items.find((i) => i.id === "practice:x0")!.date).toBe(target);
    expect(host.textContent).toContain("is after your exam");
  });

  it("opens on today and the next six days, and a day's column takes a dropped item", async () => {
    const named = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const columns = [...host.querySelectorAll<HTMLElement>("section.study-cell")];
    expect(columns.map((c) => c.getAttribute("aria-label"))).toEqual(Array.from({ length: 7 }, (_, i) => named(plusDays(today, i))));
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.assign(event, { dataTransfer: { getData: () => "practice:x0", types: [] } });
    await act(async () => void columns[3]!.dispatchEvent(event));
    expect(studyPlanStore.getSnapshot()!.items.find((i) => i.id === "practice:x0")!.date).toBe(plusDays(today, 3));
  });

  it("hides the layer and shows it again without touching the plan", async () => {
    await act(async () => byLabel("Hide my plan")!.click());
    expect(host.querySelector(".study-chip")).toBeNull();
    expect(host.textContent).toContain("Quiz 1");
    await act(async () => byLabel("Show my plan")!.click());
    expect(host.querySelector(".study-chip")).not.toBeNull();
    expect(studyPlanStore.getSnapshot()!.items).toHaveLength(12);
  });
});

describe("study colours", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const value = (css: string, block: string, name: string): string | undefined => {
    let found: string | undefined;
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (sel!.trim() === block) found = new RegExp(`${name}\\s*:\\s*([^;]+)`).exec(body!)?.[1]?.trim() ?? found;
    return found;
  };
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: number[], b: number[]) => {
    const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };
  const css = read("components/study/study.css");
  const tokens = read("tokens.css");
  const index = read("index.css");
  for (const theme of [":root", ".dark"]) {
    it(`marks clear 3:1 and words clear 4.5:1, ${theme}`, () => {
      const card = rgb(value(index, theme, "--card")!);
      const mix = parseInt(value(css, theme, "--study-mix")!) / 100;
      for (const name of ["blue", "teal", "plum", "navy", "clay", "green"]) {
        const mark = rgb(value(css, theme, `--study-${name}`)!);
        const tint = mark.map((v, i) => v * mix + card[i]! * (1 - mix));
        expect(contrast(mark, tint), `${name} mark`).toBeGreaterThanOrEqual(3);
        for (const ink of ["--bb-deep", "--site-quiet"]) {
          const hex = value(tokens, theme, ink) ?? value(tokens, ":root", ink);
          expect(contrast(rgb(hex!), tint), `${name} ${ink}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }
});

describe("a calendar that cannot load", () => {
  it("says so in plain words, and leaves other messages alone", async () => {
    const { plainError } = await import("@/components/SchedulePage");
    for (const raw of ["TypeError: Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      expect(plainError(raw)).toMatch(/can't reach the course calendar/);
    }
    expect(plainError("That time was just taken.")).toBe("That time was just taken.");
  });
});
