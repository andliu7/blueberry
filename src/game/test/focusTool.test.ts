// @vitest-environment jsdom
/**
 * The focus timer as the centre tab (gauntlet 1 Dec; it was a header tool from
 * 28 Oct). It has a route and a Settings row (its Sandbox half left on 15 Dec), and its provider
 * is above every screen so the session survives leaving the tab. The clock
 * arithmetic is useFocusTimer's, which the site also uses; the session plan is
 * lib/focusSession.ts (focusSession.test.ts).
 */
import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_TABS, NAV_TABS, TOOL_TABS, parseHash } from "../app/routes";
import { FocusProvider, useFocus } from "../tabs/focus/FocusProvider";
import { FOCUS_KEY, resetFocusStoreForTests } from "../../lib/useFocusTimer";
import { getFocusSession, resetFocusSessionForTests, setPlan } from "../../lib/focusSession";
import { resetFocusShieldForTests } from "../../lib/focusShield";
import FocusTab, { minuteProgress, ringProgress, stepMinutes } from "../tabs/focus/FocusTab";
import { labelForRoute } from "../../lib/useDocumentTitle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

beforeEach(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
  localStorage.clear();
  resetFocusSessionForTests();
  resetFocusStoreForTests();
  resetFocusShieldForTests();
});
afterEach(() => {
  resetFocusSessionForTests();
  resetFocusStoreForTests();
});

describe("the focus tab is wired", () => {
  it("is the centre of the five, with its own routes and titles", () => {
    const tab = ALL_TABS.find((t) => t.id === "focus");
    expect(tab?.placement).toBe("nav");
    expect(tab?.parent).toBe("focus");
    expect(NAV_TABS[2]?.id).toBe("focus");
    expect(TOOL_TABS.some((t) => t.id === "focus")).toBe(false);
    expect(parseHash("#/app/focus")).toEqual({ kind: "tab", tab: "focus", rest: [] });
    expect(parseHash("#/app/focus/sandbox")).toEqual({ kind: "tab", tab: "focus", rest: ["sandbox"] });
    expect(labelForRoute("app/focus")).toBe("Focus");
    expect(labelForRoute("app/focus/sandbox")).toBe("Sandbox");
    expect(labelForRoute("app/pathway/train")).toBe("Train");
  });

  it("has its provider above the routes and a Settings row", () => {
    const app = read("../App.tsx");
    expect(app).toMatch(/<FocusProvider>\s*<AppRoutes \/>\s*<\/FocusProvider>/);
    expect(read("../tabs/me/MeTab.tsx")).toContain("<FocusSetting />");
  });

  it("raises the centre tab in the shell", () => {
    expect(read("../app/Shell.tsx")).toContain("tabbar-centre-disc");
    expect(read("../app/ui/tabs.css")).toMatch(/\.tabbar-centre-disc\s*\{[^}]*transform: translateY/);
  });
});

function mount(node: ReturnType<typeof createElement>) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    press(label: string) {
      const button = [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === label);
      expect(button, label).toBeDefined();
      act(() => button!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    },
    unmount() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("the timer screen", () => {
  it("opens on the clock, four presets, one Start and the blocking pill; the rest is behind the settings key (17 Dec)", () => {
    const m = mount(createElement(FocusTab));
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("25:00");
    const chips = [...m.host.querySelectorAll('[role=radiogroup] [role=radio]')].map((b) => b.textContent);
    expect(chips).toEqual(["25 min", "50 min", "90 min", "No limit"]);
    expect(m.host.querySelector('[role=radio][aria-checked="true"]')?.textContent).toBe("25 min");
    // On the page itself: one row-like control, the blocking pill, which is the future door to weekly blocking.
    const rows = [...m.host.querySelectorAll("[data-focus-row]")].map((r) => r.getAttribute("data-focus-row"));
    expect(rows).toEqual(["Block apps"]);
    expect(m.host.querySelectorAll("[data-focus-block-entry]")).toHaveLength(1);
    expect(m.host.querySelector('[data-focus-row="Block apps"]')?.textContent).toContain("Blueberry only");
    expect(m.host.querySelectorAll("[data-focus-start]")).toHaveLength(1);
    // One filled key on the screen.
    expect(m.host.querySelectorAll(".btn3d--primary")).toHaveLength(1);
    m.press("Session settings");
    const sheet = m.host.querySelector("[role=dialog]")!;
    const sheetRows = [...sheet.querySelectorAll("[data-focus-row]")].map((r) => r.getAttribute("data-focus-row"));
    expect(sheetRows[0]).toBe("Strict mode");
    expect(sheetRows.at(-1)).toBe("Schedule");
    const strict = sheet.querySelector<HTMLButtonElement>('[data-focus-row="Strict mode"] [role=switch]')!;
    expect(strict.getAttribute("aria-checked")).toBe("false");
    act(() => strict.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    expect(getFocusSession().plan.strict).toBe(true);
    expect(strict.getAttribute("aria-checked")).toBe("true");
    m.unmount();
  });

  it("minus and plus beside the clock move the length by five minutes, and No limit hides them", () => {
    const m = mount(createElement(FocusTab));
    m.press("5 minutes more");
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("30:00");
    // A length no chip has: no chip is chosen.
    expect(m.host.querySelector('[role=radio][aria-checked="true"]')).toBeNull();
    m.press("5 minutes less");
    m.press("5 minutes less");
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("20:00");
    m.press("No limit");
    expect(m.host.querySelector("[data-focus-step]")).toBeNull();
    expect(stepMinutes(5, -1)).toBe(5);
    expect(stepMinutes(240, 1)).toBe(240);
    expect(stepMinutes(23, 1)).toBe(25);
    expect(stepMinutes(23, -1)).toBe(20);
    m.unmount();
  });

  it("is one screen: the tab is the window's height less the header, and the ring is what gives way", () => {
    const css = read("../tabs/focus/focus.css");
    expect(css).toMatch(/\.focus-tab \{[^}]*height: calc\(100dvh - var\(--focus-top[^}]*\}/);
    expect(css).toMatch(/\.focus-hero \{[^}]*flex: 1 1 0;[^}]*\}/);
    // No sticky dock any more: nothing scrolls under it.
    expect(css).not.toMatch(/\.focus-dock \{[^}]*position: sticky/);
    // Bloom is the current berry, not the older flat mark.
    const tab = read("../tabs/focus/FocusTab.tsx");
    expect(tab).toContain('from "../../mascot/Berry"');
    expect(tab).not.toContain("BlueberryMark");
  });

  it("a preset sets the one clock", () => {
    const m = mount(createElement(FocusTab));
    m.press("50 min");
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("50:00");
    m.press("No limit");
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("No limit");
    m.unmount();
  });

  it("starts, pauses, resumes and ends with a summary", async () => {
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    m.press("Start a session");
    expect(m.host.querySelector(".focus-timer-screen")?.getAttribute("data-phase")).toBe("focus");
    expect(getFocusSession().active).not.toBeNull();
    expect(m.host.textContent).toContain("Open my review");
    // The Sandbox link left the Focus page on 15 Dec (owner: "Remove sandbox from the Focus page for now").
    expect(m.host.textContent).not.toContain("Sandbox");
    await new Promise((r) => setTimeout(r, 30));
    m.press("Pause");
    expect(m.host.textContent).toContain("Resume");
    m.press("Resume");
    m.press("End");
    expect(getFocusSession().active).toBeNull();
    expect(m.host.querySelector("[data-focus-summary]")?.textContent).toMatch(/Focused 0 of 25 minutes\. You stayed on the page the whole time\./);
    m.unmount();
  });

  it("the end card is one state: no Start, no presets, its own keys in the dock", () => {
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    expect(document.activeElement).toBe(document.body);
    m.press("Start a session");
    // The pressed key is gone; focus lands on the dock's first key, not the page.
    expect(document.activeElement?.textContent?.trim()).toBe("Pause");
    m.press("End");
    expect(document.activeElement?.textContent?.trim()).toBe("Take a break");
    expect(m.host.querySelector("[data-focus-summary]")).not.toBeNull();
    expect(m.host.querySelector("[data-focus-start]")).toBeNull();
    expect(m.host.querySelector("[role=radiogroup]")).toBeNull();
    expect(m.host.querySelector("[data-focus-row]")).toBeNull();
    expect(m.host.querySelector(".focus-dock")?.getAttribute("data-dock")).toBe("ended");
    const dockKeys = [...m.host.querySelectorAll(".focus-dock button")].map((b) => b.textContent?.trim());
    expect(dockKeys).toEqual(["Take a break", "Done"]);
    m.press("Done");
    expect(m.host.querySelector("[data-focus-summary]")).toBeNull();
    expect(m.host.querySelectorAll("[data-focus-start]")).toHaveLength(1);
    // One length control: the preset chips, once.
    expect(m.host.querySelectorAll("[role=radiogroup]")).toHaveLength(1);
    m.unmount();
  });

  it("a break from the end card drops the card and ending the break goes back to Start", () => {
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    m.press("Start a session");
    m.press("End");
    m.press("Take a break");
    expect(m.host.querySelector(".focus-timer-screen")?.getAttribute("data-phase")).toBe("break");
    expect(m.host.querySelector("[data-focus-summary]")).toBeNull();
    m.press("End the break");
    expect(m.host.querySelectorAll("[data-focus-start]")).toHaveLength(1);
    m.unmount();
  });

  it("a session that runs out shows its card in the break, and the break running out goes back to Start", () => {
    vi.useFakeTimers();
    try {
      localStorage.setItem(FOCUS_KEY, JSON.stringify({ settings: { focusMinutes: 1, breakMinutes: 1 } }));
      resetFocusStoreForTests();
      const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
      m.press("Start a session");
      act(() => vi.advanceTimersByTime(61_000));
      expect(m.host.querySelector(".focus-timer-screen")?.getAttribute("data-phase")).toBe("break");
      expect(m.host.querySelector("[data-focus-summary]")).not.toBeNull();
      act(() => vi.advanceTimersByTime(61_000));
      expect(m.host.querySelector(".focus-timer-screen")?.getAttribute("data-phase")).toBe("idle");
      expect(m.host.querySelector("[data-focus-summary]")).toBeNull();
      expect(m.host.querySelector(".focus-dock")?.getAttribute("data-dock")).toBe("start");
      expect(m.host.querySelectorAll("[data-focus-start]")).toHaveLength(1);
      m.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a paused No limit session shows the banked time, not the words No limit", () => {
    localStorage.setItem(FOCUS_KEY, JSON.stringify({ phase: "idle", focusedMs: 125_000, settings: { focusMinutes: 600 } }));
    resetFocusStoreForTests();
    const m = mount(createElement(FocusTab));
    expect(m.host.textContent).toContain("Ready, paused");
    expect(m.host.querySelector("[role=timer]")?.textContent).toBe("02:05");
    m.unmount();
  });

  it("the ring drains with the clock and a minute ring moves while it runs", () => {
    expect(ringProgress(25 * 60_000, 25 * 60_000)).toBe(1);
    expect(ringProgress(12.5 * 60_000, 25 * 60_000)).toBe(0.5);
    expect(ringProgress(0, 25 * 60_000)).toBe(0);
    expect(minuteProgress(0)).toBe(1);
    expect(minuteProgress(15_000)).toBe(0.75);
    expect(minuteProgress(60_000)).toBe(1);
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    expect(m.host.querySelector("[data-focus-ring-fill]")?.getAttribute("data-focus-ring-fill")).toBe("1.0000");
    expect(m.host.querySelector("[data-focus-ring-minute]")).toBeNull();
    m.press("Start a session");
    expect(m.host.querySelector("[data-focus-ring-minute]")).not.toBeNull();
    m.unmount();
  });

  it("strict mode hides Pause and ends only on a hold", async () => {
    setPlan({ strict: true });
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    m.press("Start a session");
    // Neither the Focus screen nor the corner card offers a pause or a quick reset in strict mode.
    expect([...m.host.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Pause")).toBe(false);
    expect(m.host.querySelector('[aria-label="Reset the timer"]')).toBeNull();
    const hold = m.host.querySelector<HTMLButtonElement>("[data-focus-hold]")!;
    expect(hold.textContent).toContain("Hold to end");
    act(() => hold.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(getFocusSession().active).not.toBeNull();
    act(() => hold.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
    expect(hold.textContent).toContain("Keep holding");
    act(() => hold.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true })));
    expect(getFocusSession().active).not.toBeNull();
    m.unmount();
  });

  it("the Block apps sheet says plainly what the web can do, and edits the in-app list", () => {
    const m = mount(createElement(FocusTab));
    m.press("Block appsBlueberry only");
    const sheet = m.host.querySelector("[role=dialog]")!;
    expect(sheet.querySelector("[data-shield-note]")?.textContent).toContain("Blocking other apps works in the phone app.");
    expect(getFocusSession().plan.inAppAllow).not.toContain("feed");
    const feed = [...sheet.querySelectorAll<HTMLButtonElement>("[role=switch]")].find((i) => i.closest("label")?.textContent?.includes("Feed"))!;
    act(() => feed.click());
    expect(getFocusSession().plan.inAppAllow).toContain("feed");
    m.unmount();
  });

  it("the Schedule sheet saves a rule that reads as a sentence", () => {
    const m = mount(createElement(FocusTab));
    m.press("Session settings");
    m.press("ScheduleOff");
    expect(m.host.querySelector("[data-schedule-preview]")?.textContent).toBe("Weekdays at 6:00 pm, 50 min");
    m.press("Save rule");
    expect(getFocusSession().plan.schedules).toHaveLength(1);
    expect(m.host.textContent).toContain("Weekdays at 6:00 pm, 50 min");
    m.unmount();
  });

  it("has no Sandbox on the Focus page any more (15 Dec); the Sandbox page keeps its own address", () => {
    const m = mount(createElement(FocusTab));
    expect(m.host.textContent).not.toMatch(/sandbox/i);
    expect(m.host.querySelector('a[href^="#/app/sandbox"]')).toBeNull();
    expect(m.host.querySelector("[data-sandbox-entry]")).toBeNull();
    expect(parseHash("#/app/sandbox").kind).toBe("sandbox");
    m.unmount();
  });

  it("a session started on the Focus tab does not spring the corner card open on the next tab", () => {
    window.location.hash = "#/app/focus";
    const m = mount(createElement(FocusProvider, null, createElement(FocusTab)));
    m.press("Start a session");
    expect(document.querySelector("section.focus-timer")).toBeNull();
    act(() => {
      window.location.hash = "#/app/feed";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    const corner = document.querySelector("section.focus-timer");
    expect(corner, "the corner pill shows while a session runs").not.toBeNull();
    expect(corner?.classList.contains("is-open")).toBe(false);
    expect(corner?.classList.contains("is-running")).toBe(true);
    m.unmount();
    window.location.hash = "";
  });

  it("useFocus reads the shared clock outside a provider too", () => {
    let seen: unknown = "unset";
    function Probe() {
      seen = useFocus();
      return null;
    }
    const m = mount(createElement(Probe));
    expect((seen as { phase: string }).phase).toBe("idle");
    m.unmount();
  });
});

describe("no em dash in the focus files", () => {
  it("is clean", () => {
    for (const file of [
      "../tabs/focus/FocusProvider.tsx",
      "../tabs/focus/FocusTab.tsx",
      "../tabs/focus/StrictGate.tsx",
      "../tabs/focus/focusQuote.ts",
      "../tabs/focus/focus.css",
      "../settings/FocusSetting.tsx",
      "../../components/ui/slide-toggle.tsx",
      "../../components/ui/slide-toggle.css",
      "../../components/FocusTimer.tsx",
      "../../components/focus-timer.css",
      "../../lib/useFocusTimer.ts",
      "../../lib/focusSession.ts",
      "../../lib/focusShield/types.ts",
      "../../lib/focusShield/webShield.ts",
      "../../lib/focusShield/nativeShield.ts",
      "../../lib/focusShield/index.ts",
      "../../lib/ambience.ts",
      "../../lib/sounds.ts",
    ]) {
      expect(read(file), file).not.toContain("—");
    }
  });
});
