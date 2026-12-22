// @vitest-environment jsdom
/**
 * The glass sign-in slice (owner, 17 Dec 2026).
 *
 * Pins:
 * 1. the "Still you?" rule: asked only after more than thirty days with neither
 *    use on this device nor a fresh sign-in, and never on a first visit;
 * 2. the hook asks once on open, and records use when it does not ask;
 * 3. Continue as guest is in every mode of the card, Still you? included;
 * 4. signing out is a two-second hold that a pointer or a held key can do, and
 *    letting go early cancels.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";

const auth = vi.hoisted(() => ({
  value: {
    session: null as unknown,
    user: null as null | { id: string; email: string; last_sign_in_at?: string },
    role: "member",
    loading: false,
    profileName: null,
    profileLoaded: false,
    refreshRole: () => {},
  },
}));
vi.mock("@/lib/AuthContext", () => ({ useAuth: () => auth.value }));

import { STILL_YOU_AFTER_MS, parseSignInTime, readLastActive, recordActive, stillYouDue } from "@/lib/stillYou";
import { useStillYou } from "@/lib/useStillYou";
import { GlassAuthCard, type GlassAuthMode } from "@/components/ui/glass-auth-card";
import { HOLD_MS, HoldToConfirm } from "@/components/ui/hold-to-confirm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 17, 12);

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
  localStorage.clear();
  auth.value.user = null;
  vi.useRealTimers();
});

describe("the Still you? rule", () => {
  it("never asks a device that has no record yet", () => {
    expect(stillYouDue({ lastActive: null, lastSignIn: null, now: NOW })).toBe(false);
    expect(stillYouDue({ lastActive: null, lastSignIn: NOW - 400 * DAY, now: NOW })).toBe(false);
  });

  it("asks only after more than thirty days away", () => {
    expect(STILL_YOU_AFTER_MS).toBe(30 * DAY);
    expect(stillYouDue({ lastActive: NOW - 29 * DAY, lastSignIn: null, now: NOW })).toBe(false);
    expect(stillYouDue({ lastActive: NOW - 30 * DAY, lastSignIn: null, now: NOW })).toBe(false);
    expect(stillYouDue({ lastActive: NOW - 30 * DAY - 1, lastSignIn: null, now: NOW })).toBe(true);
    expect(stillYouDue({ lastActive: NOW - 90 * DAY, lastSignIn: NOW - 120 * DAY, now: NOW })).toBe(true);
  });

  it("counts a fresh sign-in as use, so a Google round trip is not asked twice", () => {
    expect(stillYouDue({ lastActive: NOW - 60 * DAY, lastSignIn: NOW - 60_000, now: NOW })).toBe(false);
  });

  it("reads a clock in the future as now", () => {
    expect(stillYouDue({ lastActive: NOW + 5 * DAY, lastSignIn: null, now: NOW })).toBe(false);
  });

  it("keeps the last-active time on this device, and reads junk as none", () => {
    expect(readLastActive()).toBeNull();
    recordActive(NOW);
    expect(readLastActive()).toBe(NOW);
    localStorage.setItem("blueberry.lastActive.v1", "not a time");
    expect(readLastActive()).toBeNull();
    expect(parseSignInTime("2026-12-01T10:00:00Z")).toBe(Date.UTC(2026, 11, 1, 10));
    expect(parseSignInTime(undefined)).toBeNull();
  });
});

describe("useStillYou", () => {
  let seen: { due: boolean; email: string | null; confirm: () => void } | null = null;
  function Probe() {
    seen = useStillYou();
    return null;
  }

  it("asks on open after a month away, and confirming records use", async () => {
    recordActive(Date.now() - 45 * DAY);
    auth.value.user = { id: "u1", email: "ada@umd.edu", last_sign_in_at: new Date(Date.now() - 60 * DAY).toISOString() };
    await act(async () => root.render(createElement(Probe)));
    expect(seen?.due).toBe(true);
    expect(seen?.email).toBe("ada@umd.edu");
    // While asking, the clock is not refreshed.
    expect(Date.now() - (readLastActive() ?? 0)).toBeGreaterThan(40 * DAY);
    await act(async () => seen!.confirm());
    expect(seen?.due).toBe(false);
    expect(Date.now() - (readLastActive() ?? 0)).toBeLessThan(5000);
  });

  it("does not ask someone in regular use, and records that they were here", async () => {
    recordActive(Date.now() - 3 * DAY);
    auth.value.user = { id: "u1", email: "ada@umd.edu", last_sign_in_at: new Date(Date.now() - 60 * DAY).toISOString() };
    await act(async () => root.render(createElement(Probe)));
    expect(seen?.due).toBe(false);
    expect(Date.now() - (readLastActive() ?? 0)).toBeLessThan(5000);
  });

  it("does nothing while signed out", async () => {
    recordActive(Date.now() - 45 * DAY);
    await act(async () => root.render(createElement(Probe)));
    expect(seen?.due).toBe(false);
    expect(Date.now() - (readLastActive() ?? 0)).toBeGreaterThan(40 * DAY);
  });
});

describe("the glass card", () => {
  const MODES: GlassAuthMode[] = ["signin", "signup", "reset", "stillyou"];

  it("offers Continue as guest in every mode", () => {
    for (const mode of MODES) {
      const html = renderToString(
        createElement(GlassAuthCard, { initialMode: mode, email: "ada@umd.edu", onGuest: () => {}, onNotYou: () => {} }),
      );
      expect(html, mode).toContain("Continue as guest");
    }
  });

  it("calls the page's guest handler when pressed", async () => {
    const onGuest = vi.fn();
    await act(async () => root.render(createElement(GlassAuthCard, { initialMode: "stillyou", email: "ada@umd.edu", onGuest })));
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "Continue as guest");
    await act(async () => button!.click());
    expect(onGuest).toHaveBeenCalledTimes(1);
  });

  it("has no serif title, no Apple button and no other product's name", () => {
    for (const mode of MODES) {
      const html = renderToString(createElement(GlassAuthCard, { initialMode: mode, onGuest: () => {} }));
      expect(html).not.toMatch(/Vesper|Apple|Instrument Serif/);
      expect(html.includes("Continue with Google")).toBe(mode !== "reset");
    }
  });

  it("Still you? keeps the email fixed and offers a way out", () => {
    const html = renderToString(
      createElement(GlassAuthCard, { initialMode: "stillyou", email: "ada@umd.edu", onGuest: () => {}, onNotYou: () => {} }),
    );
    expect(html).toContain("Still you?");
    expect(html).toMatch(/value="ada@umd.edu"[^>]*readOnly|readOnly[^>]*value="ada@umd.edu"/i);
    expect(html).toContain("Not you?");
    expect(html).not.toContain("Forgot password?");
  });
});

describe("hold to sign out", () => {
  const press = () => host.querySelector("button")!;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "requestAnimationFrame", "cancelAnimationFrame"] });
  });

  it("is two seconds", () => {
    expect(HOLD_MS).toBe(2000);
  });

  it("confirms after a full hold and cancels when let go early", async () => {
    const onConfirm = vi.fn();
    await act(async () => root.render(createElement(HoldToConfirm, { onConfirm, children: "Hold to sign out" })));
    const button = press();

    // Let go after one second: nothing happens.
    act(() => button.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })));
    act(() => vi.advanceTimersByTime(1000));
    expect(host.textContent).toContain("Keep holding");
    act(() => button.dispatchEvent(new MouseEvent("pointerup", { bubbles: true })));
    act(() => vi.advanceTimersByTime(3000));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Hold to sign out");

    // Hold the whole two seconds.
    act(() => button.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })));
    act(() => vi.advanceTimersByTime(2100));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("works by holding Space or Enter, and ignores key repeat", async () => {
    const onConfirm = vi.fn();
    await act(async () => root.render(createElement(HoldToConfirm, { onConfirm, children: "Hold to sign out" })));
    const button = press();
    const key = (type: string, k: string, repeat = false) =>
      act(() => button.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, repeat })));

    // A quick tap of Enter does nothing.
    key("keydown", "Enter");
    act(() => vi.advanceTimersByTime(300));
    key("keyup", "Enter");
    act(() => vi.advanceTimersByTime(3000));
    expect(onConfirm).not.toHaveBeenCalled();

    // Holding Space, with the repeats a held key sends, confirms once.
    key("keydown", " ");
    for (let i = 0; i < 20; i++) {
      act(() => vi.advanceTimersByTime(100));
      key("keydown", " ", true);
    }
    act(() => vi.advanceTimersByTime(200));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    key("keyup", " ");
  });
});
