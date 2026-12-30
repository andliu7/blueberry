// @vitest-environment jsdom
/**
 * The way into the reaction wheel from Cards (wheel gauntlet 3 Dec 2026, PLAN
 * piece D and section 9).
 *
 * What these pin:
 *   1. hrefForWheel and parseWheelRoute round-trip the picker, every built
 *      group, and every reaction id of every wheel group; malformed segments
 *      drop to the level above.
 *   2. The title rows exist for the picker and its sub-paths.
 *   3. The shelf and the picker list exactly the built groups from the
 *      registry, as links, and draw nothing when there are none; a non-wheel
 *      view (the later flowchart) still gets a row.
 *   4. Unknown ids fall back: a group id the registry lacks renders the
 *      picker; WheelScreen hands an unknown reaction id back as null.
 *   5. The bar steps away on a group's wheel (not on the picker), the column
 *      widens, and the skeleton route map sends a wheel to its own shape.
 *   6. The wheel stays out of the Cards tab's first load: no file the tab
 *      loads up front imports WheelScreen or a group's generated data.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { labelForRoute } from "../../lib/useDocumentTitle";
import { hrefForTab, hrefForWheel, parseHash, parseWheelRoute } from "../app/routes";
import { skeletonVariantFor, TabSkeleton } from "../app/ui/Skeleton";
import { REACTION_TYPES, reactionType } from "../cards/wheel";
import type { ReactionTypeEntry } from "../cards/wheel/types";
import WheelScreen, { isMechEntry, Wheel } from "../cards/wheel/WheelScreen";
import { isSetPage, isStudying } from "../tabs/cards/CardsTab";
import { ReactionTypePicker, ReactionTypeShelf, ReactionTypeView } from "../tabs/cards/ReactionTypes";

/** route.rest after the Cards tab for an href. */
function restOf(href: string): readonly string[] {
  const route = parseHash(href);
  if (route.kind !== "tab" || route.tab !== "cards") throw new Error(`${href} is not a Cards route`);
  return route.rest;
}

describe("reaction wheel route (piece D)", () => {
  it("round-trips the picker", () => {
    expect(hrefForWheel()).toBe("#/app/cards/wheel");
    expect(hrefForWheel(null, "x")).toBe("#/app/cards/wheel");
    expect(parseWheelRoute(restOf(hrefForWheel()))).toEqual({ group: null, reactionId: null });
  });

  it("round-trips every built group and every reaction id in it", async () => {
    expect(REACTION_TYPES.length).toBeGreaterThan(0);
    for (const t of REACTION_TYPES) {
      expect(hrefForWheel(t.id)).toBe(`#/app/cards/wheel/${t.id}`);
      expect(parseWheelRoute(restOf(hrefForWheel(t.id)))).toEqual({ group: t.id, reactionId: null });
      if (t.view !== "wheel") continue;
      const group = await t.load();
      expect(group.id).toBe(t.id);
      expect(group.reactions.length).toBeGreaterThan(0);
      for (const r of group.reactions) {
        const href = hrefForWheel(t.id, r.id);
        expect(href).toBe(`#/app/cards/wheel/${t.id}/${r.id}`);
        expect(parseWheelRoute(restOf(href)), r.id).toEqual({ group: t.id, reactionId: r.id });
      }
    }
    // The group's generated data is large; transforming it takes a few seconds when other suites share the workers.
  }, 30000);

  it("is not some other Cards route, and drops malformed segments to the level above", () => {
    expect(parseWheelRoute([])).toBeNull();
    expect(parseWheelRoute(["drill", "u7"])).toBeNull();
    expect(parseWheelRoute(["wheel", "Bad Group"])).toEqual({ group: null, reactionId: null });
    expect(parseWheelRoute(["wheel", "aldehydes-ketones", "<script>"])).toEqual({ group: "aldehydes-ketones", reactionId: null });
    expect(parseWheelRoute(["wheel", "", "grignard"])).toEqual({ group: null, reactionId: null });
  });

  it("has title rows for the picker and its sub-paths", () => {
    expect(labelForRoute("app/cards/wheel")).toBe("Reaction types");
    expect(labelForRoute("app/cards/wheel/aldehydes-ketones")).toBe("Reaction types");
    expect(labelForRoute("app/cards/wheel/aldehydes-ketones/grignard")).toBe("Reaction types");
  });
});

describe("reaction types on the Cards shelf (piece D)", () => {
  it("lists every built group as a link, data driven", () => {
    const html = renderToStaticMarkup(createElement(ReactionTypeShelf));
    expect(html).toContain("Reaction types");
    for (const t of REACTION_TYPES) {
      expect(html.split(`href="${hrefForWheel(t.id)}"`).length - 1, t.id).toBe(1);
      expect(html).toContain(t.title);
    }
  });

  it("draws nothing when no group is built (no 'coming soon' rows)", () => {
    expect(renderToStaticMarkup(createElement(ReactionTypeShelf, { types: [] }))).toBe("");
  });

  it("has room for about eight, and a non-wheel view still gets a row on the same route", () => {
    const flow: ReactionTypeEntry = {
      id: "substitution-elimination",
      title: "Substitution and elimination",
      blurb: "Which of SN1, SN2, E1 and E2 wins.",
      view: "flowchart",
      screen: () => Promise.resolve({ default: () => null }),
    };
    const eight: ReactionTypeEntry[] = [...REACTION_TYPES, flow];
    while (eight.length < 8) eight.push({ ...flow, id: `group-${eight.length}`, title: `Group ${eight.length}` });
    const html = renderToStaticMarkup(createElement(ReactionTypePicker, { types: eight }));
    expect(html.match(/class="ct-deck ct-deck--link"/g)?.length).toBe(8);
    expect(html).toContain(`href="${hrefForWheel("substitution-elimination")}"`);
  });

  it("the picker page has a way back and the same list", () => {
    const html = renderToStaticMarkup(createElement(ReactionTypePicker));
    expect(html).toContain('aria-label="Back to Cards"');
    expect(html).toContain("<h1");
    for (const t of REACTION_TYPES) expect(html).toContain(`href="${hrefForWheel(t.id)}"`);
  });

  it("an unknown group falls back to the picker", () => {
    expect(reactionType("not-a-group")).toBeUndefined();
    const html = renderToStaticMarkup(createElement(ReactionTypeView, { groupId: "not-a-group", reactionId: null, reducedMotion: true }));
    expect(html).toContain("Reaction types");
    for (const t of REACTION_TYPES) expect(html).toContain(`href="${hrefForWheel(t.id)}"`);
  });

  it("an unknown reaction id hands the route back to the group; a known one stays", async () => {
    const entry = REACTION_TYPES[0];
    if (entry?.view !== "wheel") throw new Error("the first reaction type should be a wheel");
    const group = await entry.load();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const onReaction = vi.fn();
    await act(async () => root.render(createElement(Wheel, { group, groupId: group.id, reactionId: "not-a-reaction", onReaction, reducedMotion: true })));
    expect(onReaction).toHaveBeenCalledWith(null);
    onReaction.mockClear();
    const known = group.reactions[0]!.id;
    await act(async () => root.render(createElement(Wheel, { group, groupId: group.id, reactionId: known, onReaction, reducedMotion: true })));
    expect(onReaction).not.toHaveBeenCalled();
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }, 30000);

  it("a known wheel group shows the wheel's skeleton while its chunk loads", () => {
    const html = renderToStaticMarkup(createElement(ReactionTypeView, { groupId: "aldehydes-ketones", reactionId: "grignard", reducedMotion: true }));
    expect(html).toContain('data-skeleton="wheel"');
    expect(html).toContain("Loading the reactions");
  });
});

describe("reaction wheel inside the Cards tab (piece D)", () => {
  it("hides the bar on a group's wheel, keeps it on the picker", () => {
    expect(isStudying(restOf(hrefForWheel("aldehydes-ketones")))).toBe(true);
    expect(isStudying(restOf(hrefForWheel("aldehydes-ketones", "grignard")))).toBe(true);
    expect(isStudying(restOf(hrefForWheel()))).toBe(false);
    expect(isSetPage(restOf(hrefForWheel()))).toBe(true);
    expect(isStudying(restOf(hrefForTab("cards")))).toBe(false);
  });

  it("maps a wheel route to the wheel skeleton, which keeps the loading contract", () => {
    expect(skeletonVariantFor(parseHash(hrefForWheel("aldehydes-ketones")))).toBe("wheel");
    expect(skeletonVariantFor(parseHash(hrefForWheel("aldehydes-ketones", "grignard")))).toBe("wheel");
    expect(skeletonVariantFor(parseHash(hrefForWheel()))).toBe("page");
    expect(skeletonVariantFor(parseHash(hrefForTab("cards")))).toBe("cards");
    const html = renderToStaticMarkup(createElement(TabSkeleton, { label: "the reactions", variant: "wheel" }));
    expect(html).toContain('role="status"');
    expect(html).toContain("sk-wheel__disc");
  });

  it("keeps the wheel and its data out of the Cards tab's first load", () => {
    const dir = join(__dirname, "..");
    // The files the Cards tab loads up front for a wheel route or the shelf.
    for (const file of ["tabs/cards/CardsTab.tsx", "tabs/cards/CardsShelf.tsx", "tabs/cards/ReactionTypes.tsx", "cards/wheel/index.ts"]) {
      const src = readFileSync(join(dir, file), "utf8");
      const statics = src.match(/^import\s[^;]*?from\s+"[^"]+";/gms) ?? [];
      for (const line of statics) {
        if (/^import type\s/.test(line)) continue;
        expect(line, file).not.toMatch(/WheelScreen|ReactionWheel|MechanismPlayer|\.generated"|wheel\/types"/);
      }
    }
    expect(readFileSync(join(dir, "tabs/cards/ReactionTypes.tsx"), "utf8")).toContain('lazy(() => import("../../cards/wheel/WheelScreen"))');
  });
});

describe("the wheel on a phone, end to end (wheel-entry round 2)", () => {
  const setup = () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const host = document.createElement("div");
    document.body.appendChild(host);
    return { host, root: createRoot(host) };
  };
  const until = async (ok: () => boolean, ms = 20000) => {
    const t0 = Date.now();
    while (!ok()) {
      if (Date.now() - t0 > ms) throw new Error("timed out");
      await act(async () => new Promise((r) => setTimeout(r, 20)));
    }
  };

  it("Show mechanism pushes its own history entry, and Back closes the player on the lit wheel", async () => {
    const { host, root } = setup();
    window.history.replaceState(null, "", hrefForWheel("aldehydes-ketones", "grignard"));
    const before = window.history.length;
    await act(async () => root.render(createElement(WheelScreen, { groupId: "aldehydes-ketones", reactionId: "grignard", reducedMotion: true })));
    await until(() => host.querySelector(".rxw-mech") !== null);
    await act(async () => host.querySelector<HTMLButtonElement>(".rxw-mech")!.click());
    expect(window.history.length).toBe(before + 1);
    expect(isMechEntry(window.history.state)).toBe(true);
    expect(window.location.hash).toBe(hrefForWheel("aldehydes-ketones", "grignard"));
    window.history.back();
    await until(() => !isMechEntry(window.history.state));
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(host.querySelector(".rxw-mp")).toBeNull();
    expect(window.location.hash).toBe(hrefForWheel("aldehydes-ketones", "grignard"));
    expect(host.querySelector(".rxw-card--path .rxw-card__title")?.textContent).toBe("Grignard");
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }, 60000);

  it("a tapped path rises as a bottom sheet on a phone, holds its place in the flow, and settles when scrolled to", async () => {
    const entry = REACTION_TYPES[0];
    if (entry?.view !== "wheel") throw new Error("the first reaction type should be a wheel");
    const group = await entry.load();
    const { host, root } = setup();
    const w = window.innerWidth;
    const h = window.innerHeight;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    let markTop = 600;
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const top = this.classList.contains("rxw-mark-place") ? markTop : 0;
      return { top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON() {} } as DOMRect;
    });
    const sh = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("rxw-card--path") ? 400 : 0;
    });
    await act(async () => root.render(createElement(Wheel, { group, groupId: group.id, reactionId: "grignard", onMechanism: vi.fn(), reducedMotion: true })));
    const card = () => host.querySelector(".rxw-card--path")!;
    const mark = () => host.querySelector<HTMLElement>(".rxw-mark-place")!;
    expect(card().classList.contains("is-docked")).toBe(true);
    expect(mark().style.height).toBe("412px");
    // Show mechanism comes straight after the scheme, so the sheet shows it.
    const kids = [...card().children].map((e) => e.className);
    expect(kids.indexOf("ct-btn rxw-mech")).toBe(kids.indexOf("rxw-scheme") + 1);
    markTop = 100;
    await act(async () => window.dispatchEvent(new Event("scroll")));
    expect(card().classList.contains("is-docked")).toBe(false);
    expect(mark().style.height).toBe("");
    act(() => root.unmount());
    host.remove();
    rect.mockRestore();
    sh.mockRestore();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: h });
    vi.unstubAllGlobals();
  }, 30000);

  it("a deep-linked path docks once the wheel above it finishes laying out, with no scroll or resize", async () => {
    const entry = REACTION_TYPES[0];
    if (entry?.view !== "wheel") throw new Error("the first reaction type should be a wheel");
    const group = await entry.load();
    const { host, root } = setup();
    const observers: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          observers.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    const w = window.innerWidth;
    const h = window.innerHeight;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    // On first paint the lazy wheel is still short, so the card's place sits high and the card fits.
    let markTop = 200;
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const top = this.classList.contains("rxw-mark-place") ? markTop : 0;
      return { top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON() {} } as DOMRect;
    });
    const sh = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("rxw-card--path") ? 400 : 0;
    });
    window.history.replaceState(null, "", hrefForWheel("aldehydes-ketones", "wittig"));
    await act(async () => root.render(createElement(Wheel, { group, groupId: group.id, reactionId: "wittig", onMechanism: vi.fn(), reducedMotion: true })));
    const card = () => host.querySelector(".rxw-card--path")!;
    expect(card().classList.contains("is-docked")).toBe(false);
    // The wheel reaches full height and pushes the card's place below the fold.
    markTop = 600;
    await act(async () => observers.forEach((cb) => cb()));
    expect(card().classList.contains("is-docked")).toBe(true);
    expect(host.querySelector<HTMLElement>(".rxw-mark-place")!.style.height).toBe("412px");
    act(() => root.unmount());
    host.remove();
    rect.mockRestore();
    sh.mockRestore();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: h });
    vi.unstubAllGlobals();
  }, 30000);

  it("Back to Cards lands at the Reaction types group the student left from", async () => {
    const { host, root } = setup();
    await act(async () => root.render(createElement(ReactionTypeShelf)));
    const row = host.querySelector<HTMLAnchorElement>(`a[href="${hrefForWheel(REACTION_TYPES[0]!.id)}"]`)!;
    row.addEventListener("click", (e) => e.preventDefault());
    await act(async () => row.click());
    expect(sessionStorage.getItem("bb.cards.rxtypesReturn")).toBe("1");
    act(() => root.unmount());
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const again = createRoot(host);
    await act(async () => again.render(createElement(ReactionTypeShelf)));
    await act(async () => new Promise((r) => setTimeout(r, 320)));
    expect(scrollTo).toHaveBeenCalled();
    expect(sessionStorage.getItem("bb.cards.rxtypesReturn")).toBeNull();
    // Forward into the group, then Back again: the shelf's own history entry still lands at the group.
    scrollTo.mockClear();
    act(() => again.unmount());
    const back2 = createRoot(host);
    await act(async () => back2.render(createElement(ReactionTypeShelf)));
    await act(async () => new Promise((r) => setTimeout(r, 320)));
    expect(scrollTo).toHaveBeenCalled();
    act(() => back2.unmount());
    // A later visit to Cards is a new history entry, and starts at the top again.
    scrollTo.mockClear();
    window.history.pushState(null, "", hrefForTab("cards"));
    const third = createRoot(host);
    await act(async () => third.render(createElement(ReactionTypeShelf)));
    await act(async () => new Promise((r) => setTimeout(r, 320)));
    expect(scrollTo).not.toHaveBeenCalled();
    act(() => third.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
});
