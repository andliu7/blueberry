// @vitest-environment jsdom

/**
 * Challenges and Shop sit on the rail at the same level as the tabs (owner,
 * 2026-11-09), and stay out of the phone bar. Since 15 Dec the rail is drawn
 * in three groups (app/railOrder.ts), ends with Settings, and has no Train,
 * which lives in the side menu.
 *
 * Shell is rendered for real at both widths and on all three routes, and the
 * nav is read back from the DOM. jsdom applies no media queries, so which
 * items a width hides is read from tabs.css: the rail-only class may switch
 * display and nothing else, which is also what keeps the two at the same
 * size, indent and type as every other rail item.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Shell } from "../app/Shell";
import { BAR_ITEMS, hrefForShop, hrefForTab, parseHash } from "../app/routes";
import { RAIL_GROUPS } from "../app/railOrder";
import { PATH_SECTION_TABS } from "../tabs/pathway/PathwaySideTabs";
import { labelForRoute } from "../../lib/useDocumentTitle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const CSS = read("../app/ui/tabs.css").replace(/\/\*[\s\S]*?\*\//g, "");

const RAIL_QUERY = "(min-width: 48rem)";

/** A window of this width, as far as matchMedia tells Shell. */
function setWidth(width: number): void {
  window.matchMedia = ((query: string) => ({
    matches: query === RAIL_QUERY ? width >= 768 : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

interface NavItem {
  readonly label: string;
  readonly current: string | null;
  readonly railOnly: boolean;
  readonly classes: string;
  readonly iconClasses: string;
  readonly groupStart: boolean;
  readonly settings: boolean;
}

/** The nav's items as Shell draws them for this hash at this width. */
function navAt(hash: string, width: number): { readonly items: readonly NavItem[]; readonly container: HTMLElement } {
  setWidth(width);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  // A child stands in for the lazy tab: this test is about the bar.
  act(() => root.render(createElement(Shell, { route: parseHash(hash) }, createElement("div"))));
  const items = [...container.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Tabs"] a.tabbar-item')].map((a) => ({
    // The phone label and the rail label are both in the DOM; the last span is the one the rail shows.
    label: (a.querySelector("span:last-of-type")?.textContent ?? "").trim(),
    current: a.getAttribute("aria-current"),
    railOnly: a.classList.contains("tabbar-rail-only"),
    // The raised centre tab's modifier only draws its phone disc; on the rail it is an ordinary item.
    classes: [...a.classList].filter((name) => name !== "tabbar-rail-only" && name !== "tabbar-item--centre").join(" "),
    iconClasses: a.querySelector("svg")?.getAttribute("class") ?? "",
    groupStart: a.hasAttribute("data-rail-group-start"),
    settings: a.hasAttribute("data-rail-settings"),
  }));
  return { items, container };
}

// rail: the one rail item marked current, or null when none is (Train is in the side menu, which marks it).
const ROUTES = [
  { hash: "#/app", rail: "Path", phone: "Path" },
  { hash: "#/app/pathway/reactions", rail: "Reactions", phone: "Path" },
  { hash: "#/app/pathway/challenges", rail: "Challenges", phone: "Path" },
  { hash: "#/app/pathway/train", rail: null, phone: "Path" },
  { hash: "#/app/shop", rail: "Shop", phone: "Path" },
] as const;

describe("the desktop rail, rendered at 1440px", () => {
  it("lists the rail in its three groups, then Settings, each drawn with the same item and icon classes", () => {
    const { items } = navAt("#/app", 1440);
    // 15 Dec: learn (Path, Cards), practise (Focus, Sandbox), progress (Feed, Challenges, Shop), then Settings.
    // Train left the rail for the side menu.
    expect(items.map((item) => item.label)).toEqual(["Path", "Cards", "Focus", "Sandbox", "Feed", "Reactions", "Challenges", "Shop", "Settings"]);
    expect(new Set(items.map((item) => item.classes))).toEqual(new Set(["press tabbar-item"]));
    expect(new Set(items.map((item) => item.iconClasses))).toEqual(new Set(["tabbar-icon"]));
    expect(RAIL_GROUPS.map((group) => group.length)).toEqual([2, 2, 4]);
  });

  it("marks the first item of the second and third groups, and Settings comes last", () => {
    const { items } = navAt("#/app", 1440);
    expect(items.filter((item) => item.groupStart).map((item) => item.label)).toEqual(["Focus", "Feed"]);
    expect(items.filter((item) => item.settings).map((item) => item.label)).toEqual(["Settings"]);
    expect(items.at(-1)?.settings).toBe(true);
    // Settings is wide screens only, like Challenges and Shop, and goes to the Me page's Settings.
    expect(items.at(-1)?.railOnly).toBe(true);
  });

  it("has no Train item, on the rail or in the Path column", () => {
    expect(navAt("#/app", 1440).items.some((item) => item.label === "Train")).toBe(false);
    expect(PATH_SECTION_TABS.map((one) => one.id)).toEqual(["reactions", "challenges", "shop"]);
  });

  it("marks Settings on the Settings page", () => {
    const { items, container } = navAt("#/app/me/settings", 1440);
    expect(items.filter((item) => item.current !== null).map((item) => item.label)).toEqual(["Settings"]);
    expect(container.querySelector("[data-rail-settings]")?.getAttribute("href")).toBe(hrefForTab("me", "settings"));
  });

  for (const route of ROUTES) {
    it(`marks at most one item current on ${route.hash}: ${route.rail ?? "none"}`, () => {
      const { items } = navAt(route.hash, 1440);
      const marked = items.filter((item) => item.current !== null);
      expect(marked.map((item) => [item.label, item.current])).toEqual(route.rail === null ? [] : [[route.rail, "page"]]);
    });
  }

  it("names the open section in the header and in the tab title", () => {
    expect(navAt("#/app/pathway/challenges", 1440).container.querySelector("header h1")?.textContent).toBe("Challenges");
    expect(labelForRoute("app/pathway/challenges")).toBe("Challenges");
    expect(labelForRoute("app/pathway/shop")).toBe("Shop");
    expect(labelForRoute("app/shop")).toBe("Shop");
    expect(labelForRoute("app/pathway")).toBe("Course");
  });
});

describe("the phone bar, rendered at 390px", () => {
  for (const route of ROUTES) {
    it(`shows the five tabs with ${route.phone} lit on ${route.hash}`, () => {
      const { items } = navAt(route.hash, 390);
      // tabs.css hides the rail-only items below 48rem (pinned below).
      const shown = items.filter((item) => !item.railOnly);
      expect(shown.map((item) => item.label)).toEqual(BAR_ITEMS.map((item) => item.label));
      expect(BAR_ITEMS.map((item) => item.id)).toEqual(["pathway", "cards", "focus", "feed", "sandbox"]);
      const lit = shown.filter((item) => item.current !== null);
      expect(lit.map((item) => item.label)).toEqual([route.phone]);
      // "page" on Path's own screen; "true" while a section inside it is open.
      expect(lit[0]!.current).toBe(route.rail === "Path" ? "page" : "true");
      // The phone bar keeps its own order: Focus in the raised middle slot.
      expect(shown.map((item) => item.label)[2]).toBe("Focus");
    });
  }
});

describe("tabs.css", () => {
  it("gives the rail-only items no geometry or type of their own", () => {
    const rules = [...CSS.matchAll(/([^{}]*tabbar-rail-only[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBe(2);
    for (const [, selector, body] of rules) {
      expect(selector!.trim()).toBe(".tabbar-rail-only");
      expect(body!.trim()).toMatch(/^display:\s*(none|flex);$/);
    }
    // Hidden by default (the phone), shown from the rail's breakpoint up.
    expect(CSS).toMatch(/\n\.tabbar-rail-only \{\s*display: none;/);
    expect(CSS).toMatch(/@media \(min-width: 48rem\) \{\s*\.tabbar-rail-only \{\s*display: flex;/);
  });

  it("spaces the rail's groups and pushes Settings to the bottom, wide screens only", () => {
    const at = CSS.indexOf("@media (min-width: 48rem) {\n  .tabbar [data-rail-group-start]");
    expect(at).toBeGreaterThan(-1);
    const wide = CSS.slice(at);
    expect(wide).toMatch(/^@media \(min-width: 48rem\) \{\s*\.tabbar \[data-rail-group-start\] \{\s*margin-top: 1rem;/);
    expect(wide).toMatch(/\.tabbar \[data-rail-settings\] \{[^}]*margin-top: auto;/);
  });

  it("paints the phone's lit Path with one rule and no rail override", () => {
    expect(CSS.match(/\.tabbar-item\[aria-current="true"\]/g)?.length).toBe(1);
  });

  it("sets the rail to a 60px pitch with 32px icons", () => {
    const rail = CSS.slice(CSS.indexOf("@media (min-width: 48rem) {\n  .tabbar {"));
    const rem = (selector: string, property: string) => {
      const body = rail.match(new RegExp(`\\n  \\.${selector} \\{([^}]*)\\}`))![1]!;
      return Number(body.match(new RegExp(`\\n\\s*${property}:\\s*([\\d.]+)rem`))![1]) * 16;
    };
    const icon = rem("tabbar-icon", "height");
    expect(icon).toBe(32);
    expect(rem("tabbar-icon", "width")).toBe(32);
    // Item: icon + vertical padding both sides + the 2px border both sides.
    const item = icon + rem("tabbar-item", "padding") * 2 + 4;
    expect(item).toBeGreaterThanOrEqual(44);
    expect(item + rem("tabbar", "gap")).toBe(60);
  });
});

describe("routes", () => {
  it("resolves both section links, and the short shop link, to a Path section", () => {
    for (const id of ["reactions", "challenges", "shop"]) {
      expect(parseHash(hrefForTab("pathway", id))).toEqual({ kind: "tab", tab: "pathway", rest: [id] });
    }
    expect(parseHash(hrefForShop())).toEqual(parseHash(hrefForTab("pathway", "shop")));
  });
});
