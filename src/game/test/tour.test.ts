// @vitest-environment jsdom

/**
 * The first-session tour (gauntlet 17 Dec 2026). Pins the rules in
 * tour/tourModel.ts and that the mounted card obeys them: five stops in
 * order, the offer only for a new student with nothing else up, "seen" kept
 * per profile, Escape skips, the arrows step, focus stays in the card, and
 * Settings carries a replay row.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import {
  TOUR_LAST_CLEAR,
  TOUR_STOPS,
  TOUR_STORAGE_KEY,
  claimDeviceTour,
  markTourSeen,
  placeCard,
  profileKey,
  tourKeyAction,
  tourOfferDue,
  tourSeen,
  tourStopView,
} from "../tour/tourModel";
import { TourOffer, TourStops } from "../tour/Tour";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const map = new Map<string, string>();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}

describe("the stops", () => {
  it("are five, in the order path, sandbox, cards, focus, menu", () => {
    expect(TOUR_STOPS.map((stop) => stop.id)).toEqual(["path", "sandbox", "cards", "focus", "menu"]);
  });
  it("each light a control the shell really draws and open a game route", () => {
    for (const stop of TOUR_STOPS) expect(stop.href.startsWith("#/app")).toBe(true);
    expect(TOUR_STOPS.map((stop) => stop.target)).toEqual([
      '[data-bar-item="pathway"]',
      '[data-bar-item="sandbox"]',
      '[data-bar-item="cards"]',
      '[data-bar-item="focus"]',
      "[data-menu-burger]",
    ]);
    const shell = read("app/Shell.tsx");
    expect(shell).toContain("data-bar-item={item.id}");
    expect(read("app/ui/SideMenu.tsx")).toContain("data-menu-burger");
  });
  it("keep their copy short", () => {
    for (const stop of TOUR_STOPS) expect(stop.body.length).toBeLessThanOrEqual(100);
  });
});

describe("the offer", () => {
  const base = { onboarded: true, onPath: true, seen: false, cleared: 0, somethingElseUp: false };
  it("is due for a new, onboarded student on the path", () => {
    expect(tourOfferDue(base)).toBe(true);
  });
  it("waits for onboarding, the path, and anything else on screen", () => {
    expect(tourOfferDue({ ...base, onboarded: false })).toBe(false);
    expect(tourOfferDue({ ...base, onPath: false })).toBe(false);
    expect(tourOfferDue({ ...base, somethingElseUp: true })).toBe(false);
  });
  it("is never asked again once seen, and not asked of a long-standing student", () => {
    expect(tourOfferDue({ ...base, seen: true })).toBe(false);
    expect(tourOfferDue({ ...base, cleared: TOUR_LAST_CLEAR })).toBe(true);
    expect(tourOfferDue({ ...base, cleared: TOUR_LAST_CLEAR + 1 })).toBe(false);
  });
  it("is remembered per profile, with signed-out play (a guest) as the device", () => {
    const storage = memoryStorage();
    expect(profileKey(null)).toBe("device");
    expect(profileKey("abc")).toBe("user:abc");
    markTourSeen(storage, profileKey("abc"), "skipped");
    expect(tourSeen(storage, "user:abc")).toBe(true);
    expect(tourSeen(storage, "user:other")).toBe(false);
    expect(tourSeen(storage, "device")).toBe(false);
    markTourSeen(storage, "device", "finished");
    expect(tourSeen(storage, "user:abc")).toBe(true);
    expect(tourSeen(storage, "device")).toBe(true);
  });
  it("a replay skipped with Escape never turns a saved finished into skipped", () => {
    const storage = memoryStorage();
    markTourSeen(storage, "user:abc", "finished");
    markTourSeen(storage, "user:abc", "skipped");
    markTourSeen(storage, "user:abc", "declined");
    expect(JSON.parse(storage.getItem(TOUR_STORAGE_KEY)!)["user:abc"]).toBe("finished");
    markTourSeen(storage, "user:new", "skipped");
    markTourSeen(storage, "user:new", "finished");
    expect(JSON.parse(storage.getItem(TOUR_STORAGE_KEY)!)["user:new"]).toBe("finished");
  });
  it("a guest who answered and then signs up is not asked again, and the answer moves to the account", () => {
    const storage = memoryStorage();
    markTourSeen(storage, "device", "declined");
    expect(tourSeen(storage, "user:fresh")).toBe(true);
    claimDeviceTour(storage, "user:fresh");
    const map = JSON.parse(storage.getItem(TOUR_STORAGE_KEY)!);
    expect(map["user:fresh"]).toBe("declined");
    expect(map.device).toBeUndefined();
    // Someone else signing in on this device later is still asked.
    expect(tourSeen(storage, "user:someone-else")).toBe(false);
  });
  it("reads a broken or blocked store as unseen", () => {
    expect(tourSeen(null, "device")).toBe(false);
    expect(tourSeen({ getItem: () => "{not json" }, "device")).toBe(false);
  });
});

describe("the last stop on a computer or iPad", () => {
  const menu = TOUR_STOPS.find((stop) => stop.id === "menu")!;
  it("lights the rail's Shop and Settings, with the Path behind, not a loading Me page", () => {
    const rail = tourStopView(menu, true);
    expect(rail.target).toContain('[data-path-section="shop"]');
    expect(rail.target).toContain("[data-rail-settings]");
    expect(rail.href).toBe(TOUR_STOPS[0]!.href);
    expect(rail.body.length).toBeLessThanOrEqual(100);
  });
  it("keeps the header menu on the phone", () => {
    expect(tourStopView(menu, false).target).toBe("[data-menu-burger]");
  });
  it("the shell still draws the attributes the rail stop looks for", () => {
    const shell = read("app/Shell.tsx");
    expect(shell).toContain("data-path-section={id}");
    expect(shell).toContain("data-rail-settings");
  });
});

describe("keys and placement", () => {
  it("Escape skips, the arrows step, other keys pass", () => {
    expect(tourKeyAction("Escape")).toBe("skip");
    expect(tourKeyAction("ArrowRight")).toBe("next");
    expect(tourKeyAction("ArrowLeft")).toBe("back");
    expect(tourKeyAction("Enter")).toBe(null);
  });
  const phone = { width: 390, height: 844 };
  const card = { width: 350, height: 200 };
  it("puts the card above the phone's bottom bar, never over the lit item", () => {
    const item = { top: 780, left: 100, width: 60, height: 56 };
    const place = placeCard(item, phone, card);
    expect(place.nub).toBe("bottom");
    expect(place.top + card.height).toBeLessThanOrEqual(item.top);
  });
  it("puts the card below the header's menu button", () => {
    const burger = { top: 4, left: 330, width: 56, height: 56 };
    const place = placeCard(burger, phone, card);
    expect(place.nub).toBe("top");
    expect(place.top).toBeGreaterThanOrEqual(burger.top + burger.height);
    expect(place.left + card.width).toBeLessThanOrEqual(phone.width);
  });
  it("puts the card beside a rail item on a wide screen", () => {
    const rail = { top: 200, left: 8, width: 200, height: 52 };
    const place = placeCard(rail, { width: 1440, height: 900 }, card);
    expect(place.nub).toBe("left");
    expect(place.left).toBeGreaterThanOrEqual(rail.left + rail.width);
  });
  it("centres the card when the control is not on screen", () => {
    expect(placeCard(null, phone, card).nub).toBe("none");
  });
});

/* ------------------------------------------------------------ mounted -- */

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

function mount(element: ReturnType<typeof createElement>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  act(() => root.render(element));
  return container;
}

const press = (key: string) => act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

describe("the coach card", () => {
  function run(stop: number) {
    const log: string[] = [];
    const container = mount(
      createElement(TourStops, {
        stop,
        reducedMotion: true,
        onStep: (to: number) => log.push(`step ${to}`),
        onSkip: () => log.push("skip"),
        onFinish: () => log.push("finish"),
      }),
    );
    return { container, log };
  }

  it("says where it is, and puts the keyboard on Next", () => {
    const { container } = run(1);
    expect(container.textContent).toContain("2 of 5");
    expect(container.textContent).toContain("The sandbox");
    expect(container.querySelector('[role="dialog"]')?.getAttribute("aria-modal")).toBe("true");
    expect((document.activeElement as HTMLElement | null)?.textContent).toBe("Next");
  });
  it("steps with the arrows and leaves with Escape", () => {
    const { log } = run(2);
    press("ArrowRight");
    press("ArrowLeft");
    press("Escape");
    expect(log).toEqual(["step 3", "step 1", "skip"]);
  });
  it("has no Back on the first stop, and is skippable there", () => {
    const { container, log } = run(0);
    press("ArrowLeft");
    expect(log).toEqual([]);
    const labels = Array.from(container.querySelectorAll("button")).map((b) => b.textContent || b.getAttribute("aria-label"));
    expect(labels).not.toContain("Back");
    expect(labels).toContain("Skip tour");
    expect(labels).toContain("Skip the tour");
  });
  it("ends with Done on the last stop", () => {
    const { container, log } = run(4);
    const done = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Done")!;
    act(() => done.click());
    press("ArrowRight");
    expect(log).toEqual(["finish", "finish"]);
  });
});

describe("the ask", () => {
  it("offers the tour with Bloom, and Escape means not now", () => {
    const log: string[] = [];
    const container = mount(createElement(TourOffer, { reducedMotion: true, onAccept: () => log.push("yes"), onDecline: () => log.push("no") }));
    expect(container.textContent).toContain("Want a 1-minute tour?");
    expect((document.activeElement as HTMLElement | null)?.textContent).toBe("Show me");
    press("Escape");
    expect(log).toEqual(["no"]);
  });
});

describe("wiring", () => {
  it("the shell mounts the host, Settings carries the replay row", () => {
    expect(read("app/Shell.tsx")).toContain("<TourHost");
    expect(read("tabs/me/MeTab.tsx")).toContain("<TourSettingRow />");
  });
  it("the offer waits for the hear card, a chest and the Pro ask", () => {
    const host = read("tour/TourHost.tsx");
    expect(host).toContain("hearPending");
    expect(host).toContain("chestUp");
    expect(host).toContain("offer !== null");
    expect(read("onboarding/HearHost.tsx")).toContain("HEAR_DONE_EVENT");
  });
});

describe("the nub", () => {
  it("points at the lit control, not the card's middle", () => {
    const sandbox = { top: 760, left: 300, width: 84, height: 70 };
    const card = { width: 350, height: 200 };
    const place = placeCard(sandbox, { width: 390, height: 844 }, card);
    expect(place.left + place.nubAt).toBeGreaterThan(sandbox.left);
    expect(place.left + place.nubAt).toBeLessThan(sandbox.left + sandbox.width);
  });
});
