// @vitest-environment jsdom
/**
 * The Focus page as of 28 Dec: the stopwatch, typing a time, full screen and
 * background sound (documentation/designs/focus-dec28.md).
 */
import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FocusProvider } from "../tabs/focus/FocusProvider";
import FocusTab from "../tabs/focus/FocusTab";
import { formatElapsed, readTypedTime } from "../tabs/focus/focusTime";
import { FOCUS_KEY, resetFocusStoreForTests } from "../../lib/useFocusTimer";
import { OPEN_MINUTES, describeRule, getFocusSession, presetById, presetOf, resetFocusSessionForTests, setPlan } from "../../lib/focusSession";
import { resetFocusShieldForTests } from "../../lib/focusShield";
import { AMBIENCE_KEY, resetAmbienceForTests } from "../../lib/ambience";
import { resetSoundsForTests } from "../../lib/sounds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const saved = (text: string) => {
  const typed = readTypedTime(text);
  return typed.kind === "minutes" ? typed.minutes : typed.kind;
};

describe("reading a typed time", () => {
  it("takes minutes, or hours and minutes", () => {
    expect(saved("45")).toBe(45);
    expect(saved(" 45 min ")).toBe(45);
    expect(saved("1:30")).toBe(90);
    expect(saved("0:20")).toBe(20);
    expect(saved("4:00")).toBe(240);
    expect(saved("12.6")).toBe(13);
  });
  it("reads 25:00 the way the clock writes it", () => {
    expect(saved("25:00")).toBe(25);
  });
  it("moves a length that does not fit to the nearest end and says so", () => {
    expect(readTypedTime("500")).toMatchObject({ minutes: 240, message: expect.stringContaining("The longest is 4 hours") });
    expect(readTypedTime("0")).toMatchObject({ minutes: 1, message: expect.stringContaining("The shortest is 1 minute") });
    expect(readTypedTime("1")).toMatchObject({ minutes: 1, message: null });
  });
  it("leaves the length alone for nothing, and explains anything it cannot read", () => {
    expect(saved("  ")).toBe("empty");
    for (const text of ["abc", "-5", "1:75", "1:2:3"]) expect(saved(text)).toBe("unreadable");
  });
});

describe("the stopwatch", () => {
  it("counts whole seconds gone, and adds hours after sixty minutes", () => {
    expect(["0", "999", "1000", "125000", "3725000"].map((ms) => formatElapsed(Number(ms)))).toEqual(["0:00", "0:00", "0:01", "2:05", "1:02:05"]);
  });
  it("is the old No limit preset underneath, so old settings and rules still load", () => {
    expect(presetById("open")).toMatchObject({ label: "Stopwatch", focusMinutes: OPEN_MINUTES });
    expect(presetOf({ focusMinutes: OPEN_MINUTES, breakMinutes: 5 })).toBe("open");
    expect(describeRule({ id: "r", days: [1], start: "18:00", minutes: 600, preset: "open", strict: false })).toBe("Mon at 6:00 pm, stopwatch");
  });
});

let unmount: (() => void) | null = null;
beforeEach(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  localStorage.clear();
  resetFocusSessionForTests();
  resetFocusStoreForTests();
  resetFocusShieldForTests();
  resetAmbienceForTests();
});
afterEach(() => {
  unmount?.();
  unmount = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetSoundsForTests();
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
  Reflect.deleteProperty(document, "fullscreenElement");
  Reflect.deleteProperty(document, "exitFullscreen");
});

function open() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(createElement(FocusProvider, null, createElement(FocusTab))));
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  return host;
}
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);
const clock = () => find("[role=timer]")?.textContent;
function press(label: string) {
  const button = [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === label);
  expect(button, label).toBeDefined();
  act(() => button!.click());
}
const key = (target: EventTarget, name: string) => act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
function type(text: string, end: "Enter" | "Escape" | "blur") {
  act(() => find("[data-focus-edit]")!.click());
  const box = find<HTMLInputElement>("[data-focus-type]")!;
  expect(document.activeElement).toBe(box);
  box.value = text;
  if (end === "blur") act(() => box.blur());
  else key(box, end);
  expect(find("[data-focus-type]")).toBeNull();
}

describe("typing into the clock", () => {
  it("saves on Enter and on leaving the box, and Escape changes nothing", () => {
    open();
    type("40", "Enter");
    expect(clock()).toBe("40:00");
    type("1:30", "blur");
    expect(clock()).toBe("90:00");
    // 90 is one of the chips, so its chip lights up.
    expect(find('[role=radio][aria-checked="true"]')?.textContent).toBe("90 min");
    type("10", "Escape");
    expect(clock()).toBe("90:00");
  });
  it("says what it did with a length that does not fit, until the length changes", () => {
    open();
    type("999", "Enter");
    expect(clock()).toBe("240:00");
    expect(find("[data-focus-note]")?.textContent).toContain("The longest is 4 hours");
    press("5 minutes less");
    expect(find("[data-focus-note]")?.textContent).not.toContain("4 hours");
    type("soon", "Enter");
    expect(clock()).toBe("235:00");
    expect(find("[data-focus-note]")?.textContent).toContain("That is not a time");
  });
  it("is not offered for the stopwatch or during a session", () => {
    open();
    press("Stopwatch");
    expect(find("[data-focus-edit]")).toBeNull();
    press("25 min");
    press("Start a session");
    expect(find("[data-focus-edit]")).toBeNull();
  });
});

describe("the stopwatch on the page", () => {
  it("reads 0:00, counts up, and keeps its time when ended", () => {
    vi.useFakeTimers();
    open();
    press("Stopwatch");
    expect(clock()).toBe("0:00");
    press("Start a session");
    act(() => vi.advanceTimersByTime(65_000));
    expect(clock()).toBe("1:05");
    press("End");
    expect(clock()).toBe("1:05");
  });
});

/** A stand-in for the browser's own full screen. */
function fakeFullScreen() {
  let element: Element | null = null;
  const change = (next: Element | null) => {
    element = next;
    document.dispatchEvent(new Event("fullscreenchange"));
  };
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: vi.fn(async () => change(null)) });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: vi.fn(async () => change(document.documentElement)) });
  return { element: () => element, leave: () => act(() => change(null)) };
}

describe("full screen", () => {
  it("covers the window with the ring, clock, keys and sound only, and Escape closes it with the clock still running", () => {
    vi.useFakeTimers();
    open();
    press("Start a session");
    press("Full screen");
    const view = find(".is-full")!;
    expect(view.parentElement).toBe(document.body);
    expect(document.activeElement).toBe(view);
    const names = [...view.querySelectorAll("button, a")].map((b) => b.getAttribute("aria-label") ?? b.textContent?.trim());
    expect(names).toEqual(["Close full screen", "Pause", "End", "Background sound: Off"]);
    expect(find("[data-focus-quote]")).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    key(window, "Escape");
    expect(find(".is-full")).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    expect(document.activeElement).toBe(find("[data-focus-full-open]"));
    expect(clock()).toBe("24:40");
    expect(getFocusSession().active).not.toBeNull();
  });

  it("the X closes it, and it opens before a session too", () => {
    open();
    press("Full screen");
    expect(find("[data-focus-start]")).not.toBeNull();
    expect(find("[role=radiogroup]")).toBeNull();
    press("Close full screen");
    expect(find(".is-full")).toBeNull();
  });

  it("uses the browser's full screen where there is one, and leaving that by any route closes the view", async () => {
    const browser = fakeFullScreen();
    open();
    await act(async () => press("Full screen"));
    expect(browser.element()).toBe(document.documentElement);
    browser.leave();
    expect(find(".is-full")).toBeNull();
    await act(async () => press("Full screen"));
    await act(async () => press("Close full screen"));
    expect(browser.element()).toBeNull();
  });

  it("still covers the window when the browser refuses", async () => {
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: async () => Promise.reject(new TypeError("no")) });
    open();
    await act(async () => press("Full screen"));
    expect(find(".is-full")).not.toBeNull();
  });

  it("Tab goes round inside it, and Escape shuts the sound sheet before the view", () => {
    open();
    press("Full screen");
    const stops = [...find(".is-full")!.querySelectorAll("button")];
    act(() => stops.at(-1)!.focus());
    key(document.activeElement!, "Tab");
    expect(document.activeElement).toBe(stops[0]);
    press("Background sound: Off");
    expect(find(".is-full [role=dialog]")).not.toBeNull();
    key(document.activeElement!, "Escape");
    expect(find(".is-full [role=dialog]")).toBeNull();
    expect(find(".is-full")).not.toBeNull();
  });

  it("keeps strict mode: no Pause, hold to end", () => {
    setPlan({ strict: true });
    open();
    press("Start a session");
    press("Full screen");
    expect(find(".is-full")?.textContent).not.toContain("Pause");
    expect(find(".is-full [data-focus-hold]")).not.toBeNull();
  });
});

/** Just enough of Web Audio for a bed to start and stop. */
function fakeAudio() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => {
    const n: Record<string, unknown> = { gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), start() {}, stop() {} };
    n.connect = (next: unknown) => next;
    return n;
  };
  class Context {
    currentTime = 0;
    sampleRate = 100;
    destination = node();
    resume = async () => {};
    createGain = node;
    createOscillator = node;
    createBiquadFilter = node;
    createBufferSource = node;
    createStereoPanner = node;
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  }
  vi.stubGlobal("AudioContext", Context);
}

describe("background sound", () => {
  const state = () => find("[data-focus-sound]")?.getAttribute("data-focus-sound");
  it("lists five, plays the one picked, and saves it", () => {
    fakeAudio();
    open();
    press("Background sound: Off");
    expect([...document.querySelectorAll("[role=dialog] [role=radio]")].map((b) => b.textContent)).toEqual(["Off", "Rain", "Fire", "White noise", "Brown noise"]);
    press("Fire");
    expect(state()).toBe("on");
    expect(JSON.parse(localStorage.getItem(AMBIENCE_KEY)!).sound).toBe("fire");
    press("Off");
    expect(state()).toBe("off");
  });

  it("starts with the session, stops on Pause, and comes back on Resume", () => {
    fakeAudio();
    localStorage.setItem(AMBIENCE_KEY, JSON.stringify({ sound: "rain" }));
    open();
    expect(state()).toBe("off");
    press("Start a session");
    expect(state()).toBe("on");
    press("Pause");
    expect(state()).toBe("off");
    press("Resume");
    expect(state()).toBe("on");
  });

  it("stops when the page is left with no session running, and carries on when one is", () => {
    fakeAudio();
    open();
    press("Background sound: Off");
    press("Rain");
    unmount!();
    open();
    expect(state()).toBe("off");
    press("Start a session");
    unmount!();
    open();
    expect(state()).toBe("on");
  });
});

describe("app blocking", () => {
  it("does not claim a website can block Instagram or YouTube", () => {
    open();
    press("Block appsBlueberry only");
    const words = find("[data-shield-note]")?.textContent;
    expect(words).toContain("A website cannot block other apps, so Instagram and YouTube stay open.");
    expect(words).toContain("The Blueberry phone app will do that.");
  });
});

it("an old saved No limit setting opens as the stopwatch", () => {
  localStorage.setItem(FOCUS_KEY, JSON.stringify({ settings: { focusMinutes: 600, breakMinutes: 10 } }));
  resetFocusStoreForTests();
  open();
  expect(clock()).toBe("0:00");
  expect(find('[role=radio][aria-checked="true"]')?.textContent).toBe("Stopwatch");
});

it("no em dash in the new files", () => {
  for (const file of ["ClockFace.tsx", "Sheet.tsx", "SoundControl.tsx", "focusTime.ts", "focusTrap.ts", "useFullView.ts"])
    expect(readFileSync(`src/game/tabs/focus/${file}`, "utf8"), file).not.toContain("—");
});
