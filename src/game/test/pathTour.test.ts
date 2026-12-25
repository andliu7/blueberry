// @vitest-environment jsdom

/**
 * The path's own tour (owner, 25 Dec 2026): what it says, when it is offered,
 * and that it points at things the path really draws.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PATH_STOPS, PATH_TOUR_STORAGE_KEY, pathOfferDue } from "../tour/pathTourModel";
import { TOUR_LAST_CLEAR, claimDeviceTour, markTourSeen, tourSeen } from "../tour/tourModel";
import { tourStore } from "../tour/tourStore";

const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const map = new Map<string, string>();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}

describe("the stops", () => {
  it("cover the colours, every kind of node and the Guidebook, briefly", () => {
    expect(PATH_STOPS.map((stop) => stop.id)).toEqual(["colours", "lesson", "check", "present", "side", "flag", "guide"]);
    for (const stop of PATH_STOPS) expect(stop.body.length, stop.id).toBeLessThanOrEqual(110);
  });

  it("point at classes the path draws", () => {
    const drawn = read("tabs/pathway/PathwayTab.tsx") + read("tabs/pathway/TreasureChest.tsx");
    for (const stop of PATH_STOPS) {
      for (const [, name] of stop.target.matchAll(/\.([a-z][\w-]*)/g)) {
        // path-row--quiz and path-row--check are built from the lane's name.
        expect(drawn, `${stop.id}: ${name}`).toContain(name!.startsWith("path-row--") ? "path-row--${lane}" : name!);
      }
    }
  });
});

describe("the offer", () => {
  const base = { onboarded: true, onPath: true, seen: false, appTourAnswered: true, justDeclined: false, cleared: 0, somethingElseUp: false };
  it("is due for a new student once the app tour has been answered", () => {
    expect(pathOfferDue(base)).toBe(true);
    expect(pathOfferDue({ ...base, appTourAnswered: false })).toBe(false);
  });
  it("waits for the next visit after a no to the app tour, and for anything else on screen", () => {
    expect(pathOfferDue({ ...base, justDeclined: true })).toBe(false);
    expect(pathOfferDue({ ...base, somethingElseUp: true })).toBe(false);
    expect(pathOfferDue({ ...base, onPath: false })).toBe(false);
    expect(pathOfferDue({ ...base, onboarded: false })).toBe(false);
  });
  it("is asked once, and never of a student well into the path", () => {
    expect(pathOfferDue({ ...base, seen: true })).toBe(false);
    expect(pathOfferDue({ ...base, cleared: TOUR_LAST_CLEAR })).toBe(true);
    expect(pathOfferDue({ ...base, cleared: TOUR_LAST_CLEAR + 1 })).toBe(false);
  });
  it("remembers its answer apart from the app tour's, and carries a guest's to their account", () => {
    const storage = memoryStorage();
    markTourSeen(storage, "device", "skipped", PATH_TOUR_STORAGE_KEY);
    expect(tourSeen(storage, "device", PATH_TOUR_STORAGE_KEY)).toBe(true);
    expect(tourSeen(storage, "device")).toBe(false);
    claimDeviceTour(storage, "user:a", PATH_TOUR_STORAGE_KEY);
    expect(tourSeen(storage, "user:a", PATH_TOUR_STORAGE_KEY)).toBe(true);
    expect(tourSeen(storage, "user:b", PATH_TOUR_STORAGE_KEY)).toBe(false);
  });
});

describe("wiring", () => {
  it("keeps the two tours apart in the one store", () => {
    tourStore.start("path");
    tourStore.goTo(2);
    expect(tourStore.getState()).toEqual({ tour: "path", stop: 2 });
    tourStore.stop();
    tourStore.start();
    expect(tourStore.getState()).toEqual({ tour: "app", stop: 0 });
    tourStore.stop();
  });
  it("is loaded only when it is wanted, and can be replayed from Settings and the path", () => {
    const host = read("tour/TourHost.tsx");
    expect(host).toContain('lazy(() => import("./PathTour")');
    expect(host).not.toMatch(/^import .*"\.\/PathTour"/m);
    expect(read("tabs/me/MeTab.tsx")).toContain("<PathTourSettingRow />");
    expect(read("tabs/pathway/PathwayTab.tsx")).toContain("<PathHelpKey />");
  });
});
