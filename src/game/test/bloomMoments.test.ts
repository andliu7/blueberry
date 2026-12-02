// @vitest-environment jsdom

/**
 * The full-screen Bloom moments (mascot/moments/), pinned where a quiet edit
 * would break them (documentation/designs/onboarding-paywall-test.md, 8 and 13):
 *
 * 1. The timing contract: the button by 1.2 s, every beat inside its settled
 *    time, every duration a named constant (none typed in the stylesheet).
 * 2. The stylesheet's rules: only the --bb-ease-* curves, no gradient, and a
 *    reduced-motion branch that stops everything.
 * 3. The wiring: each moment is mounted from its real trigger, each one lazy.
 * 4. The moments themselves, mounted: reduced motion lands on the settled
 *    frame with the button live, a tap jumps there, and the chest writes once.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MOMENT, MOMENT_CHEST, MOMENT_LESSON, MOMENT_STREAK, MOMENT_UNIT, MOMENT_WELCOME } from "../mascot/bloomMotion";
import { CELEBRATIONS, type Celebration } from "../lesson/celebrations";
import LessonClearedMoment from "../mascot/moments/LessonClearedMoment";
import UnitClearedMoment from "../mascot/moments/UnitClearedMoment";
import ChestMoment from "../mascot/moments/ChestMoment";
import { StreakMomentView } from "../mascot/moments/StreakMoment";
import type { StreakScreenModel } from "../lesson/streakModel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(here, rel), "utf8");
const css = read("../mascot/moments/bloom-moments.css");
const cssRules = css.replace(/\/\*[\s\S]*?\*\//g, "");

const celebration = (id: Celebration["id"]) => CELEBRATIONS.find((c) => c.id === id) as Celebration;

describe("the moments' timing contract", () => {
  it("has the button rising by 1.2 s in every moment", () => {
    expect(MOMENT.buttonAtMs).toBeLessThanOrEqual(1200);
    expect(MOMENT.buttonAtMs + MOMENT.buttonRiseMs).toBeLessThanOrEqual(1200);
  });

  it("keeps Bloom, the headline and the reason ahead of the button", () => {
    expect(MOMENT.headlineAtMs).toBeLessThan(MOMENT.buttonAtMs);
    for (const t of [MOMENT_LESSON.reasonAtMs, MOMENT_UNIT.reasonAtMs, MOMENT_STREAK.reasonAtMs, MOMENT_CHEST.reasonAtMs]) {
      expect(t).toBeGreaterThan(MOMENT.headlineAtMs);
      expect(t).toBeLessThan(MOMENT.buttonAtMs);
    }
    expect(MOMENT_UNIT.titleAtMs).toBeLessThan(MOMENT_UNIT.reasonAtMs);
  });

  it("ends every moment's last beat inside its settled time", () => {
    expect(MOMENT_LESSON.tickAtMs + MOMENT.tickMs).toBeLessThanOrEqual(MOMENT_LESSON.settledMs);
    expect(MOMENT_UNIT.badgeAtMs + MOMENT.popMs).toBeLessThanOrEqual(MOMENT_UNIT.settledMs);
    expect(MOMENT_STREAK.rollAtMs + MOMENT_STREAK.rollMs + MOMENT.tickMs).toBeLessThanOrEqual(MOMENT_STREAK.settledMs);
    const lastCoin = MOMENT_CHEST.coinsAtMs + (MOMENT_CHEST.coins - 1) * MOMENT_CHEST.coinStaggerMs + MOMENT.flyMs;
    expect(lastCoin).toBeLessThanOrEqual(MOMENT_CHEST.settledMs);
    expect(MOMENT_WELCOME.leanAtMs).toBeLessThan(MOMENT_WELCOME.settledMs);
  });

  it("rocks the chest twice before the lid, and the unit's orbit ends on the badge", () => {
    expect(MOMENT_CHEST.rocks).toBe(2);
    expect(MOMENT_CHEST.rockAtMs + MOMENT_CHEST.rocks * MOMENT_CHEST.rockMs).toBeLessThanOrEqual(MOMENT_CHEST.lidAtMs);
    expect(MOMENT_UNIT.orbitAtMs + MOMENT_UNIT.orbitMs).toBeLessThanOrEqual(MOMENT_UNIT.badgeAtMs + 40);
  });
});

describe("the moments' stylesheet", () => {
  it("types no duration and no curve of its own", () => {
    expect(cssRules).not.toMatch(/cubic-bezier\(/);
    // 1ms is the tap's "end now"; every other time is a custom property from bloomMotion.ts.
    const typed = (cssRules.match(/\b\d+(?:\.\d+)?m?s\b/g) ?? []).filter((t) => t !== "1ms" && t !== "0s");
    expect(typed).toEqual([]);
    const eases = cssRules.match(/var\(--[a-z-]*ease[a-z-]*\)/g) ?? [];
    expect(eases.length).toBeGreaterThan(0);
    for (const ease of eases) expect(ease).toMatch(/^var\(--bb-ease-(ui|out|spring|wipe)\)$/);
  });

  it("paints flat: no gradient, no blur, no glow", () => {
    expect(cssRules).not.toMatch(/gradient\(/);
    expect(cssRules).not.toMatch(/blur\(/);
    expect(cssRules).not.toMatch(/box-shadow:\s*0 0 \d+px/);
  });

  it("stops everything under reduced motion, by prop and by the site's attribute", () => {
    expect(cssRules).toMatch(/\.bm\[data-rm="1"\] \*,[\s\S]*?animation: none !important/);
    expect(cssRules).toMatch(/html\[data-motion="reduced"\] \.bm \*,[\s\S]*?animation: none !important/);
    expect(cssRules).toMatch(/\.bm\[data-rm="1"\] \{ animation: bm-fade var\(--bm-fade-ms\)/);
  });

  it("jumps to the settled frame on a tap", () => {
    expect(cssRules).toMatch(/\.bm\[data-settled="1"\] \*,[\s\S]*?animation-duration: 1ms !important/);
  });
});

describe("the moments' wiring", () => {
  it("plays lesson cleared and unit cleared from the celebration page, lazily", () => {
    const page = read("../lesson/CelebrationPage.tsx");
    expect(page).toMatch(/lazy\(\(\) => import\("\.\.\/mascot\/moments\/LessonClearedMoment"\)\)/);
    expect(page).toMatch(/lazy\(\(\) => import\("\.\.\/mascot\/moments\/UnitClearedMoment"\)\)/);
    expect(page).toMatch(/c\.id === "lesson" \|\| c\.id === "perfect" \|\| c\.id === "unit"/);
    // Both lesson runners still end on the celebration page.
    expect(read("../beats/BeatRunner.tsx")).toMatch(/<CelebrationPage c=\{clearNote\.celebration\}/);
    expect(read("../beats/BeatRunner.tsx")).toMatch(/<CelebrationPage c=\{unitCelebration\}/);
    expect(read("../lesson/LessonPlayer.tsx")).toMatch(/<CelebrationPage c=\{c\}/);
  });

  it("plays the streak moment wherever the streak screen is mounted", () => {
    const screen = read("../lesson/StreakScreen.tsx");
    expect(screen).toMatch(/lazy\(\(\) => import\("\.\.\/mascot\/moments\/StreakMoment"\)\)/);
    // The onboarding piece may pass its goal chips through `extra`; the moment is still what mounts.
    expect(screen).toMatch(/export function StreakScreen\(props: StreakScreenProps\) \{[\s\S]{0,400}<StreakMoment \{\.\.\.props\}/);
  });

  it("offers the chest moment from the chest host, behind its flag and lazy", () => {
    const host = read("../chest/ChestHost.tsx");
    expect(host).toMatch(/lazy\(\(\) => import\("\.\.\/mascot\/moments\/ChestMoment"\)\)/);
    expect(host).toMatch(/bloomChestOn\(\) \? \(\s*<ChestMoment request=\{flow\.play\}/);
  });

  it("drops Bloom in on the onboarding welcome, and only there", () => {
    const onboarding = read("../onboarding/Onboarding.tsx");
    expect(onboarding.match(/entrance="drop"/g) ?? []).toHaveLength(1);
    expect(read("../onboarding/Frame.tsx")).toMatch(/entrance === "drop" \? \(\s*<WelcomeBloom/);
  });

  it("has a gallery that replays each one", () => {
    expect(read("../App.tsx")).toMatch(/route\.name === "moments"/);
    const gallery = read("../mascot/moments/MomentsGallery.tsx");
    for (const id of ["lesson", "perfect", "unit", "streak", "chest", "welcome"]) expect(gallery).toContain(`"${id}"`);
  });
});

describe("the moments, mounted", () => {
  let root: Root | null = null;
  let host: HTMLElement | null = null;

  function mount(element: ReactElement): HTMLElement {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root?.render(element));
    return host;
  }

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    vi.useRealTimers();
  });

  const pressable = (el: HTMLElement) => el.querySelector<HTMLElement>(".bm-foot")?.getAttribute("data-on");

  it("lesson cleared: reduced motion is the settled frame, with the real words and the button live", () => {
    const c = celebration("lesson");
    const onCta = vi.fn();
    const el = mount(createElement(LessonClearedMoment, { c, reducedMotion: true, onCta }));
    const moment = el.querySelector<HTMLElement>('[data-bloom-moment="lesson"]');
    expect(moment?.getAttribute("data-settled")).toBe("1");
    expect(moment?.getAttribute("data-rm")).toBe("1");
    expect(el.querySelector("h1")?.textContent).toBe(c.title);
    expect(el.querySelector(".bm-reason")?.textContent).toBe(c.line);
    expect(el.querySelector(".bm-counter-value")?.textContent).toBe(`${c.count.prefix}${c.count.to}${c.count.suffix}`);
    expect(pressable(el)).toBe("1");
    expect(el.querySelectorAll('[role="img"][aria-label^="Bloom"]')).toHaveLength(1);
    act(() => el.querySelector<HTMLButtonElement>(".bm-foot button")?.click());
    expect(onCta).toHaveBeenCalledTimes(1);
  });

  it("lesson cleared: the button waits its turn, and a tap anywhere jumps to the settled frame", () => {
    vi.useFakeTimers();
    const el = mount(createElement(LessonClearedMoment, { c: celebration("lesson"), reducedMotion: false, onCta: () => undefined }));
    const moment = el.querySelector<HTMLElement>('[data-bloom-moment="lesson"]') as HTMLElement;
    expect(moment.getAttribute("data-settled")).toBe("0");
    expect(pressable(el)).toBe("0");
    act(() => {
      vi.advanceTimersByTime(MOMENT.buttonAtMs);
    });
    expect(pressable(el)).toBe("1");
    expect(moment.getAttribute("data-settled")).toBe("0");
    act(() => {
      moment.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(moment.getAttribute("data-settled")).toBe("1");
  });

  it("unit cleared: one Bloom, and the badge ends on the next unit's number", () => {
    const c = celebration("unit");
    const el = mount(createElement(UnitClearedMoment, { c, reducedMotion: true, onCta: () => undefined }));
    expect(el.querySelector(".bm-badge-num")?.textContent).toBe(String(c.count.to));
    expect(el.querySelectorAll('[role="img"][aria-label^="Bloom"]')).toHaveLength(1);
    expect(el.querySelector(".bm-flood")?.getAttribute("data-play")).toBe("0");
  });

  it("streak: reduced motion shows today's count, seven days with today ripe, and the button live", () => {
    const letters = ["M", "T", "W", "T", "F", "S", "S"];
    const model = {
      days: 5,
      unit: "day streak",
      label: "5 day streak",
      week: letters.map((letter, i) => ({ date: `2026-11-${16 + i}`, letter, weekday: letter, kind: i <= 4 ? "counted" : "pending", today: i === 4 })),
      saved: null,
      line: "Today is counted. Anything else today is extra.",
      milestone: null,
      freezes: { held: 1, max: 2, cost: 0, affordable: true, full: false, line: "" },
      exam: null,
    } as unknown as StreakScreenModel;
    const onContinue = vi.fn();
    const el = mount(createElement(StreakMomentView, { model, reducedMotion: true, onContinue }));
    const moment = el.querySelector<HTMLElement>('[data-bloom-moment="streak"]');
    expect(moment?.getAttribute("data-settled")).toBe("1");
    expect(el.querySelector("h1")?.getAttribute("aria-label")).toBe("5 day streak");
    expect(el.querySelector(".bm-count")?.getAttribute("data-rolled")).toBe("1");
    expect(el.querySelectorAll(".bm-day")).toHaveLength(7);
    expect(el.querySelector('.bm-day[data-today="1"]')?.getAttribute("data-ripe")).toBe("1");
    expect(el.querySelector(".bm-reason")?.textContent).toBe(model.line);
    expect(pressable(el)).toBe("1");
    expect(el.querySelectorAll('[role="img"][aria-label^="Bloom"]')).toHaveLength(1);
    act(() => el.querySelector<HTMLButtonElement>(".bm-foot button")?.click());
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("chest: the economy write happens once per request, and the counter ends on the true balance", () => {
    const open = vi.fn(() => ({ diamonds: 50 }));
    const request = { detail: "From your section chest", open };
    const el = mount(createElement(ChestMoment, { request, reducedMotion: true, onClose: () => undefined }));
    expect(open).toHaveBeenCalledTimes(1);
    const before = Number(el.querySelector(".bm-counter-value")?.textContent) - 50;
    expect(Number.isFinite(before)).toBe(true);
    expect(el.querySelector("h1")?.textContent).toBe("+50 coins");
    // A second mount of the same request (strict mode, a remount) reads the result back.
    act(() => root?.unmount());
    host?.remove();
    mount(createElement(ChestMoment, { request, reducedMotion: true, onClose: () => undefined }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
