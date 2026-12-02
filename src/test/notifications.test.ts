// @vitest-environment jsdom
/**
 * Notifications, every surface (9 Nov). Each case below pins a defect that was
 * live before that day:
 *
 *  - the Me rail's unread count: a first visit showed old decks as unread, and
 *    opening the list did not clear the count (lib/siteUpdates.ts). The Me
 *    Notifications page itself was removed on 2026-11-15; the rule stays pinned;
 *  - the "This week" tab headed a September entry "the past week" in November
 *    (data/changelog.ts);
 *  - the bell's panel ran off the left of a phone, Escape lost keyboard focus,
 *    and the count was not in the bell's name (ui/notification-bell.tsx);
 *  - the focus timer asked the browser for notification permission on the first
 *    Start click, with no explanation and no way to change the answer
 *    (lib/useFocusTimer.ts, components/FocusTimer.tsx).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FocusCard } from "@/components/FocusTimer";
import { NotificationBell, PANEL_GUTTER, panelShift } from "@/components/ui/notification-bell";
import { changelogWindow, type ChangelogEntry } from "@/data/changelog";
import { resetAmbienceForTests } from "@/lib/ambience";
import { SEEN_KEY, nextSeen, readSeen, unreadIds, writeSeen } from "@/lib/siteUpdates";
import { resetSoundsForTests } from "@/lib/sounds";
import { alertState, resetFocusStoreForTests } from "@/lib/useFocusTimer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const src = (path: string) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", path), "utf8");

const mounted: { root: Root; host: HTMLElement }[] = [];
function mount(el: ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  mounted.push({ root, host });
  return host;
}
const click = (el: Element | null | undefined) => {
  expect(el, "element to click").toBeTruthy();
  act(() => {
    el!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
};
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button, summary")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
  );

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  while (mounted.length) {
    const { root, host } = mounted.pop()!;
    act(() => root.unmount());
    host.remove();
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/* ------------------------------------------------------ the unread count -- */

describe("which site updates are unread", () => {
  it("a browser that has never been here has nothing unread, and records what exists", () => {
    expect(readSeen()).toBeNull();
    const ids = ["built:reduction", "pub:a"];
    expect(unreadIds(ids, null)).toEqual([]);
    // Wherever the first visit lands, not only on the Notifications page.
    expect([...nextSeen(ids, null, false)!]).toEqual(ids);
  });

  it("a deck added after that is unread until the list is opened, then is not", () => {
    writeSeen(new Set(["built:reduction"]));
    const ids = ["built:new", "built:reduction"];
    const seen = readSeen();
    expect(unreadIds(ids, seen)).toEqual(["built:new"]);
    // Elsewhere on Me, nothing is marked read.
    expect(nextSeen(ids, seen, false)).toBeNull();
    // On the list, it is, and the count that follows is zero.
    const after = nextSeen(ids, seen, true)!;
    expect(unreadIds(ids, after)).toEqual([]);
    writeSeen(after);
    expect(unreadIds(ids, readSeen())).toEqual([]);
    // Nothing left to write: no loop of state updates.
    expect(nextSeen(ids, after, true)).toBeNull();
  });

  it("a corrupt entry reads as a first visit, never as everything unread", () => {
    localStorage.setItem(SEEN_KEY, "{not json");
    expect(readSeen()).toBeNull();
    localStorage.setItem(SEEN_KEY, JSON.stringify({ a: 1 }));
    expect([...readSeen()!]).toEqual([]);
  });

  it("Me has no Notifications page or rail row (owner, 2026-11-15)", () => {
    // "remove notifications from the website (under the me tab)".
    const nav = src("components/ui/dashboard-nav.tsx");
    expect(nav).not.toContain('item("notifications"');
    expect(nav).not.toContain('notifications: "Notifications"');
    expect(src("components/Dashboard.tsx")).not.toContain("NotificationsPanel");
    expect(src("components/DashboardPage.tsx")).not.toContain("readSeen");
  });
});

/* ---------------------------------------------------- the This week tab -- */

describe("the This week tab", () => {
  const log: ChangelogEntry[] = [
    { date: "2026-09-27", title: "Newest", body: "b" },
    { date: "2026-08-21", title: "Older", body: "b" },
  ];
  const at = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();

  it("says so when an entry really is from the last seven days", () => {
    const week = changelogWindow(7, at("2026-09-30"), log);
    expect(week.current).toBe(true);
    expect(week.entries.map((e) => e.title)).toEqual(["Newest"]);
  });

  it("falls back to the last entries but marks them as not this week", () => {
    const week = changelogWindow(7, at("2026-11-09"), log);
    expect(week.current).toBe(false);
    expect(week.entries.map((e) => e.title)).toEqual(["Newest"]);
  });
  // The panel that showed this window left the site with the Notifications
  // page on 2026-11-15; changelogWindow itself is still pinned above.
});

/* -------------------------------------------------------------- the bell -- */

describe("the notification bell", () => {
  it("slides the panel right by exactly what a phone would have clipped", () => {
    expect(panelShift(-30)).toBe(PANEL_GUTTER + 30);
    expect(panelShift(4)).toBe(PANEL_GUTTER - 4);
    expect(panelShift(PANEL_GUTTER)).toBe(0);
    expect(panelShift(400)).toBe(0);
  });

  it("puts the count in the bell's name, and names it plainly at zero", () => {
    const host = mount(createElement(NotificationBell, { count: 3, label: "Feedback", children: "inbox" }));
    expect(host.querySelector("button")!.getAttribute("aria-label")).toBe("Feedback, 3 unread");
    const none = mount(createElement(NotificationBell, { count: 0, label: "Feedback", children: "inbox" }));
    expect(none.querySelector("button")!.getAttribute("aria-label")).toBe("Feedback");
    expect(none.querySelector("button span")).toBeNull();
  });

  it("opens a panel it controls, never wider than the screen, moved clear of the left edge", () => {
    // The panel's natural left edge is 30px off screen, as at 390px wide.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const shift = -(parseFloat(this.style.right || "0") || 0);
      return { left: -30 + shift, right: 290 + shift, top: 0, bottom: 0, width: 320, height: 0, x: 0, y: 0, toJSON: () => ({}) };
    });
    const host = mount(createElement(NotificationBell, { count: 1, children: "inbox" }));
    const bell = host.querySelector("button")!;
    expect(bell.getAttribute("aria-expanded")).toBe("false");
    click(bell);
    const panel = host.querySelector<HTMLElement>("[role='region']")!;
    expect(bell.getAttribute("aria-expanded")).toBe("true");
    expect(bell.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.className).toContain("max-w-[calc(100vw-2rem)]");
    expect(panel.style.right).toBe(`-${PANEL_GUTTER + 30}px`);
    expect(panel.getBoundingClientRect().left).toBe(PANEL_GUTTER);
  });

  it("Escape closes it and hands focus back to the bell", () => {
    const inner = createElement("button", { type: "button", id: "inside" }, "Mark done");
    const host = mount(createElement(NotificationBell, { count: 1, children: inner }));
    const bell = host.querySelector("button")!;
    click(bell);
    host.querySelector<HTMLElement>("#inside")!.focus();
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(host.querySelector("[role='region']")).toBeNull();
    expect(document.activeElement).toBe(bell);
  });

  it("is a 44px target with a visible focus ring", () => {
    const host = mount(createElement(NotificationBell, { count: 0, children: "inbox" }));
    const cls = host.querySelector("button")!.className;
    expect(cls).toContain("size-11");
    expect(cls).toContain("focus-visible:ring-2");
  });
});

/* ------------------------------------------ the focus timer's permission -- */

describe("the focus timer's system notification", () => {
  let shown: string[];
  let ask: ReturnType<typeof vi.fn>;

  function stubNotification(permission: NotificationPermission) {
    shown = [];
    class Fake {
      static permission = permission;
      static requestPermission = (ask = vi.fn(async () => {
        Fake.permission = "granted";
        return "granted" as NotificationPermission;
      }));
      onclick: (() => void) | null = null;
      constructor(title: string) {
        shown.push(title);
      }
      close() {}
    }
    vi.stubGlobal("Notification", Fake);
  }
  const alertsBox = () =>
    [...document.querySelectorAll("label")].find((l) => l.textContent?.includes("Tell me when a session ends"))?.querySelector("input") as
      | HTMLInputElement
      | undefined;
  const hide = (hidden: boolean) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    resetFocusStoreForTests();
    resetAmbienceForTests();
    resetSoundsForTests();
  });
  afterEach(() => {
    hide(false);
    resetFocusStoreForTests();
    vi.useRealTimers();
  });

  it("Start focus does not ask the browser for anything", () => {
    stubNotification("default");
    mount(createElement(FocusCard));
    click(button("Start focus"));
    expect(ask).not.toHaveBeenCalled();
    expect(alertState()).toBe("off");
  });

  it("the labelled switch in Settings is what asks, once, and then reads as on", async () => {
    stubNotification("default");
    mount(createElement(FocusCard));
    click(button("Settings"));
    expect(alertsBox()!.checked).toBe(false);
    expect(document.body.textContent).toContain("Your browser will ask once.");
    click(alertsBox());
    await act(async () => {});
    expect(ask).toHaveBeenCalledTimes(1);
    expect(alertState()).toBe("on");
    expect(alertsBox()!.checked).toBe(true);
  });

  it("a blocked browser gets the way out in words, not a dead switch", () => {
    stubNotification("denied");
    mount(createElement(FocusCard));
    click(button("Settings"));
    expect(alertsBox()!.disabled).toBe(true);
    expect(document.body.textContent).toContain("Notifications are blocked for this site.");
    expect(alertState()).toBe("blocked");
  });

  it("offers nothing where the browser has no notifications at all", () => {
    vi.stubGlobal("Notification", undefined);
    mount(createElement(FocusCard));
    click(button("Settings"));
    expect(alertsBox()).toBeUndefined();
    expect(alertState()).toBe("unsupported");
  });

  it("notifies when focus ends in a hidden tab, and stops when the switch is turned off", async () => {
    stubNotification("granted");
    mount(createElement(FocusCard));
    click(button("Start focus"));
    hide(true);
    act(() => void vi.advanceTimersByTime(26 * 60_000));
    expect(shown).toContain("Focus session done");

    hide(false);
    click(button("Reset the timer"));
    click(button("Settings"));
    click(alertsBox());
    await act(async () => {});
    expect(alertState()).toBe("off");
    shown.length = 0;
    click(button("Start focus"));
    hide(true);
    act(() => void vi.advanceTimersByTime(26 * 60_000));
    expect(shown).toEqual([]);
  });
});
