// @vitest-environment jsdom
/**
 * The 2 Dec tab bar and navigation round (owner, 1 Dec):
 *   "replace the bottom right corner button with the sandbox rather than focus"
 *   "make sure that the focus circle button is aligned properly"
 *   "the timer to sandbox should be a sliding animation"
 *   "make the tabs be a side dashboard that they can open ... a burger icon on
 *    the top right"
 *   "on a phone there should be a swipe down feature - where swipe down in
 *    general is a reagent search function"
 *
 * Pinned here: the five bar items and where every other destination went,
 * the centre circle's geometry (from tabs.css, with the browser measurement
 * recorded in reports/ui-round-dec02/tabbar/NOTES.md), the slide direction,
 * the side menu's open, close and focus behaviour, and the pull rules.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Rendering the whole Shell is slow on a busy machine; the rules here are not about speed.
vi.setConfig({ testTimeout: 60_000 });
import { Shell } from "../app/Shell";
import { ALL_TABS, BAR_ITEMS, barItemOf, barSlideDirection, hrefForSandbox, parseHash, tabDefinition } from "../app/routes";
import { ON_THE_RAIL, menuCurrent, menuItems } from "../app/menu";
import { swipeCloses, SWIPE_CLOSE_PX } from "../app/ui/SideMenu";
import { PULL, blockedByTarget, pullAxis, pullDistance, pullOpensOnRelease, pullStartAllowed, type PullStart } from "../app/ui/pullSearchRules";
import { formulaKey, reagentList, searchReagents } from "../tabs/search/reagentSearch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const CSS = read("../app/ui/tabs.css").replace(/\/\*[\s\S]*?\*\//g, "");

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

/* ------------------------------------------------------------- the bar -- */

describe("the bottom bar", () => {
  it("is Path, Cards, Focus, Feed, Sandbox, with Sandbox bottom right", () => {
    expect(BAR_ITEMS.map((item) => item.id)).toEqual(["pathway", "cards", "focus", "feed", "sandbox"]);
    expect(BAR_ITEMS.at(-1)?.href).toBe("#/app/sandbox");
    expect(BAR_ITEMS.at(-1)?.href).toBe(hrefForSandbox());
    expect(parseHash(BAR_ITEMS.at(-1)!.href).kind).toBe("sandbox");
  });

  it("puts Focus in the middle slot of five", () => {
    expect(BAR_ITEMS.length).toBe(5);
    expect(BAR_ITEMS.findIndex((item) => item.id === "focus")).toBe((BAR_ITEMS.length - 1) / 2);
  });

  it("moved Me to the side menu, and its route still resolves", () => {
    expect(tabDefinition("me").placement).toBe("menu");
    expect(BAR_ITEMS.some((item) => item.id === ("me" as string))).toBe(false);
    expect(parseHash("#/app/me")).toEqual({ kind: "tab", tab: "me", rest: [] });
  });

  it("keeps every short label short enough for a phone column", () => {
    for (const item of BAR_ITEMS) expect(item.short.length).toBeLessThanOrEqual(7);
  });

  it("lights the right bar item, or none for a side menu route", () => {
    expect(barItemOf(parseHash("#/app/sandbox"))).toBe("sandbox");
    expect(barItemOf(parseHash("#/app/sandbox/react/x"))).toBe("sandbox");
    expect(barItemOf(parseHash("#/app/focus/sandbox"))).toBe("sandbox");
    expect(barItemOf(parseHash("#/app/focus"))).toBe("focus");
    expect(barItemOf(parseHash("#/app/courses"))).toBe("pathway");
    expect(barItemOf(parseHash("#/app/pathway/shop"))).toBe("pathway");
    expect(barItemOf(parseHash("#/app/me"))).toBeNull();
    expect(barItemOf(parseHash("#/app/periodic"))).toBeNull();
  });

  it("leaves no destination unreachable: each is in the bar, under a bar item, or in the menu", () => {
    const menu = menuItems({ staff: true });
    const menuTargets = new Set(menu.flatMap((item) => [item.href, item.tool].filter((x): x is string => x !== undefined)));
    for (const tab of ALL_TABS) {
      const lit = barItemOf({ kind: "tab", tab: tab.id, rest: [] });
      const inMenu = [...menuTargets].some((target) => target === tab.id || target === `#/app/${tab.id}` || target.startsWith(`#/app/${tab.id}/`));
      const flaggedOff = tab.placement === "flagged" && !inMenu && tab.id !== "messages";
      expect(lit !== null || inMenu || flaggedOff, tab.id).toBe(true);
    }
    for (const id of ["me", "settings", "shop", "reactions", "challenges", "glossary", "spectra", "periodic", "admin", "feedback", "search-reagents"]) {
      expect(menu.some((item) => item.id === id), id).toBe(true);
    }
  });

  it("leaves out the rows the wide-screen rail already carries, and keeps them on a phone (15 Dec)", () => {
    const phone = menuItems({ staff: false }).map((item) => item.id);
    const wide = menuItems({ staff: false, rail: true }).map((item) => item.id);
    expect([...ON_THE_RAIL].sort()).toEqual(["challenges", "reactions", "settings", "shop"]);
    for (const id of ON_THE_RAIL) {
      expect(phone, id).toContain(id);
      expect(wide, id).not.toContain(id);
    }
    // Train left the rail, so the menu is its home at every width, first in Study.
    expect(wide).toContain("train");
    expect(menuItems({ staff: false }).filter((item) => item.group === "study")[0]?.id).toBe("train");
  });

  it("shows Admin to staff only", () => {
    expect(menuItems({ staff: false }).some((item) => item.id === "admin")).toBe(false);
    expect(menuItems({ staff: true }).find((item) => item.id === "admin")?.href).toBe("#/app/admin/home");
  });

  it("marks the current destination in the menu", () => {
    expect(menuCurrent(parseHash("#/app/me"))).toBe("me");
    expect(menuCurrent(parseHash("#/app/me/settings"))).toBe("settings");
    expect(menuCurrent(parseHash("#/app/shop"))).toBe("shop");
    expect(menuCurrent(parseHash("#/app/pathway/challenges"))).toBe("challenges");
    expect(menuCurrent(parseHash("#/app/focus"))).toBeNull();
  });
});

/* ------------------------------------------------------ the centre circle -- */

function block(selector: string, media = false): string {
  const source = media ? CSS.slice(CSS.indexOf("@media (min-width: 48rem) {\n  .tabbar-centre-disc")) : CSS;
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = source.match(new RegExp(`(?:^|\\n)\\s*${escaped} \\{([^}]*)\\}`));
  expect(found, selector).not.toBeNull();
  return found![1]!;
}
const rem = (body: string, property: string) => {
  const m = body.match(new RegExp(`\\n\\s*${property}:\\s*(-?[\\d.]+)rem`));
  expect(m, property).not.toBeNull();
  return Number(m![1]) * 16;
};

describe("the centre Focus circle", () => {
  const disc = block(".tabbar-centre-disc");
  const icon = block(".tabbar-icon");

  it("takes no more layout room than a plain icon, so its label sits on the other labels' line", () => {
    // The disc's negative margin cancels its padding and its border is
    // cancelled by the extra -2px, so in flow it is exactly the icon's 40px.
    const padding = rem(disc, "padding");
    const margin = rem(disc, "margin");
    const border = Number(disc.match(/\n\s*border:\s*(\d+)px/)![1]);
    expect(rem(icon, "width")).toBe(40);
    expect(margin + padding).toBe(-border);
  });

  it("is a circle, centred in its slot: no horizontal offset, only a lift", () => {
    expect(disc).toMatch(/border-radius:\s*999px/);
    const transform = disc.match(/transform:\s*([^;]+);/)![1]!;
    expect(transform).toMatch(/^translateY\(-[\d.]+rem\)$/);
    expect(block(".tabbar-item")).toMatch(/align-items:\s*center/);
    // Five equal columns with even side padding put the middle one on the bar's centre line.
    // minmax(0, 1fr): a bare 1fr let the SANDBOX label widen its column and
    // pull the circle 2.8px off centre at 390 (browser measurement, NOTES.md).
    expect(block(".tabbar")).toMatch(/grid-auto-columns:\s*minmax\(0, 1fr\)/);
    expect(block(".tabbar")).toMatch(/padding:\s*0\.375rem 0\.5rem;/);
  });

  it("is lifted by less than its own radius, so it overhangs the bar's top edge without leaving it", () => {
    const diameter = rem(icon, "width") + 2 * rem(disc, "padding") + 4;
    const lift = Math.abs(Number(disc.match(/translateY\((-?[\d.]+)rem\)/)![1]) * 16);
    expect(lift).toBeGreaterThan(0);
    expect(lift).toBeLessThan(diameter / 2);
  });

  it("is an ordinary item on the desktop rail", () => {
    expect(block(".tabbar-centre-disc", true)).toMatch(/transform:\s*none/);
  });
});

/* -------------------------------------------------------------- the slide -- */

describe("the Focus and Sandbox slide", () => {
  it("follows the bar's order", () => {
    expect(barSlideDirection("focus", "sandbox")).toBe("from-right");
    expect(barSlideDirection("sandbox", "focus")).toBe("from-left");
  });
  it("is only between Focus and Sandbox", () => {
    expect(barSlideDirection("pathway", "cards")).toBeNull();
    expect(barSlideDirection("focus", "feed")).toBeNull();
    expect(barSlideDirection("focus", "focus")).toBeNull();
    expect(barSlideDirection(null, "sandbox")).toBeNull();
  });
  it("is skipped under reduced motion", () => {
    const shell = read("../app/Shell.tsx");
    expect(shell).toMatch(/next === null \|\| reducedMotion/);
    // The OS setting and the site's own Reduce motion switch both count.
    expect(shell).toContain("const reducedMotion = osReducedMotion || siteReducedMotion;");
    expect(shell).toContain('import { useReducedMotionPref } from "@/lib/motionPref";');
  });
  it("sends the in-Focus sandbox links to the Sandbox tab", () => {
    expect(read("../tabs/focus/FocusTab.tsx")).not.toContain('hrefForTab("focus", "sandbox")');
    expect(read("../app/Shell.tsx")).toContain("window.location.replace(hrefForSandbox())");
  });
});

/* ----------------------------------------------------------- the side menu -- */

let mounted: { root: Root; host: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.host.remove();
    mounted = null;
  }
});

function shellAt(hash: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  mounted = { root, host };
  act(() => root.render(createElement(Shell, { route: parseHash(hash) }, createElement("div"))));
  const burger = host.querySelector<HTMLButtonElement>("[data-menu-burger]")!;
  const dialog = host.querySelector<HTMLDialogElement>("#side-menu")!;
  const key = (target: Element, k: string, shiftKey = false) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true }));
    });
  return { host, burger, dialog, key };
}

describe("the side menu's open motion (15 Dec)", () => {
  const css = read("../app/ui/sideMenu.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const dialog = css.match(/\n\.side-menu \{([^}]*)\}/)![1]!;
  // The keyframes block, from its name to the brace that closes it.
  const from = css.indexOf("@keyframes side-menu-in");
  const keyframes = css.slice(from, css.indexOf("\n}", from) + 2);

  it("is no scroll box, so focusing a row cannot scroll it and fight the slide", () => {
    expect(dialog).toMatch(/overflow: clip;/);
    expect(dialog).not.toMatch(/100vw/);
    expect(read("../app/ui/SideMenu.tsx")).toContain("focus({ preventScroll: true })");
  });

  it("squashes from the right edge, so that edge never leaves the screen's edge", () => {
    expect(css).toMatch(/\.side-menu__panel \{\s*transform-origin: right center;/);
    // Every keyframe is a slide in from the right plus a stretch or squash along x, nothing else.
    const frames = [...keyframes.matchAll(/transform: ([^;]+);/g)].map((m) => m[1]!);
    expect(frames.length).toBe(4);
    for (const frame of frames) expect(frame).toMatch(/^translateX\((100%|0)\) scaleX\([\d.]+\)$/);
    expect(frames[0]).toBe("translateX(100%) scaleX(1)");
    expect(frames.at(-1)).toBe("translateX(0) scaleX(1)");
    // Only transform moves: no width, left or margin in the keyframes.
    expect(keyframes).not.toMatch(/(width|left|right|margin)\s*:/);
  });

  it("is off under either reduced motion switch", () => {
    expect(css).toMatch(/\.side-menu\[data-motion="reduced"\]\[open\] \.side-menu__panel,\s*html\[data-motion="reduced"\] \.side-menu\[open\] \.side-menu__panel \{\s*animation: none;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.side-menu\[open\] \.side-menu__panel \{\s*animation: none;/);
  });
});

describe("the side menu", () => {
  it("has a 44px burger labelled Menu at the right end of the header", () => {
    const { host, burger } = shellAt("#/app/focus");
    expect(burger.getAttribute("aria-label")).toBe("Menu");
    expect(burger.getAttribute("aria-expanded")).toBe("false");
    const header = host.querySelector("header")!;
    const controls = [...header.querySelectorAll("button, a")];
    expect(controls.at(-1)).toBe(burger);
    expect(read("../app/ui/sideMenu.css")).toMatch(/\.menu-burger \{[^}]*width: var\(--hit-min, 2\.75rem\);[^}]*height: var\(--hit-min, 2\.75rem\);/);
  });

  it("makes room for the burger at 360: gaps close below 400px and the XP words give way below 384px, the hit boxes do not", () => {
    // Browser measurement (NOTES.md): without this the row ran 30px past a
    // 360 screen and clipped the burger; with it the row ends inside the edge.
    const css = read("../app/ui/sideMenu.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const tight = css.slice(css.indexOf("@media (max-width: 24.9375rem)"), css.indexOf("@media (max-width: 23.9375rem)"));
    const narrow = css.slice(css.indexOf("@media (max-width: 23.9375rem)"), css.indexOf("@media (max-width: 39.9375rem)"));
    expect(tight).toMatch(/\[data-app-header\] \.hud-row \{\s*gap: 0\.125rem;/);
    expect(narrow).toMatch(/\[data-app-header\] \.hud-xp-line \{\s*display: none;/);
    expect(narrow).toMatch(/\[data-app-header\] \.hud-xp-col \{\s*width: 3\.5rem;/);
    for (const part of [tight, narrow]) expect(part).not.toMatch(/hud-item|min-h|min-w|width: var\(--hit/);
  });

  it("keeps the burger on screen with big numbers: only the XP column gives way on a phone", () => {
    // Verifier, 2 Dec, in Chrome: a 365 day streak and 128,840 coins pushed the
    // burger 32px off a 390 screen while the readout group was shrink-0. Now
    // the group and the HUD row may shrink, the XP column takes the loss (never
    // under 1.75rem), and its words hide once it is under 4.5rem.
    const css = read("../app/ui/sideMenu.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const phone = css.slice(css.indexOf("@media (max-width: 39.9375rem)"), css.indexOf("@container"));
    expect(phone).toMatch(/\[data-app-header\] > \[data-header-end\],\s*\[data-app-header\] \.hud-row \{\s*flex-shrink: 1;\s*min-width: 0;/);
    expect(phone).toMatch(/\[data-app-header\] \.hud-xp-col \{\s*min-width: 1\.75rem;\s*container-type: inline-size;/);
    expect(css.slice(css.indexOf("@container"))).toMatch(/@container \(max-width: 4\.5rem\) \{\s*\[data-app-header\] \.hud-xp-line \{\s*display: none;/);
    expect(phone).not.toMatch(/hud-item|menu-burger/);
    const { host } = shellAt("#/app/focus");
    expect(host.querySelector("header > [data-header-end]")?.lastElementChild?.hasAttribute("data-menu-burger")).toBe(true);
  });

  it("opens, moves focus inside, and marks where the student is", () => {
    const { burger, dialog } = shellAt("#/app/me/settings");
    act(() => burger.click());
    expect(burger.getAttribute("aria-expanded")).toBe("true");
    expect(dialog.open).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    const marked = [...dialog.querySelectorAll('[aria-current="page"]')].map((el) => el.getAttribute("data-menu-row"));
    expect(marked).toEqual(["settings"]);
  });

  it("keeps Tab inside while open", () => {
    const { burger, dialog, key } = shellAt("#/app/focus");
    act(() => burger.click());
    const focusable = [...dialog.querySelectorAll<HTMLElement>("a[href], button")];
    focusable.at(-1)!.focus();
    key(focusable.at(-1)!, "Tab");
    expect(document.activeElement).toBe(focusable[0]);
    key(focusable[0]!, "Tab", true);
    expect(document.activeElement).toBe(focusable.at(-1));
  });

  it("closes on Escape and gives focus back to the burger", () => {
    const { burger, dialog, key } = shellAt("#/app/focus");
    act(() => burger.click());
    key(document.activeElement!, "Escape");
    expect(dialog.open).toBe(false);
    expect(burger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(burger);
  });

  it("closes on a tap outside the panel", () => {
    const { burger, dialog } = shellAt("#/app/focus");
    act(() => burger.click());
    act(() => {
      dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(burger);
  });

  it("closes on a swipe to the right, not on a scroll", () => {
    expect(swipeCloses(SWIPE_CLOSE_PX, 0)).toBe(true);
    expect(swipeCloses(SWIPE_CLOSE_PX - 1, 0)).toBe(false);
    expect(swipeCloses(-120, 0)).toBe(false);
    expect(swipeCloses(70, 60)).toBe(false);
  });

  it("opens the reagent search from its search row", () => {
    const { burger, dialog } = shellAt("#/app/focus");
    act(() => burger.click());
    const row = dialog.querySelector<HTMLButtonElement>('[data-menu-row="search-reagents"]')!;
    expect(row.textContent).toContain("Search reagents");
    act(() => row.click());
    expect(dialog.open).toBe(false);
  });

  it("draws the bar as the five items", () => {
    const { host } = shellAt("#/app/sandbox");
    const items = [...host.querySelectorAll<HTMLAnchorElement>("nav[aria-label=Tabs] a[data-bar-item]")];
    expect(items.map((a) => a.getAttribute("data-bar-item"))).toEqual(["pathway", "cards", "focus", "feed", "sandbox"]);
    expect(items.filter((a) => a.getAttribute("aria-current") !== null).map((a) => a.getAttribute("data-bar-item"))).toEqual(["sandbox"]);
  });
});

/* ------------------------------------------------------- pull to search -- */

const OK: PullStart = { pointer: "touch", touches: 1, scrollTop: 0, msSinceScroll: 10_000, blocked: false, enabled: true };

describe("pull to search", () => {
  it("starts only for one finger at the very top of a settled page", () => {
    expect(pullStartAllowed(OK)).toBe(true);
    expect(pullStartAllowed({ ...OK, pointer: "mouse" })).toBe(false);
    expect(pullStartAllowed({ ...OK, pointer: "pen" })).toBe(false);
    expect(pullStartAllowed({ ...OK, touches: 2 })).toBe(false);
    expect(pullStartAllowed({ ...OK, scrollTop: 1 })).toBe(false);
    expect(pullStartAllowed({ ...OK, msSinceScroll: PULL.settleMs - 1 })).toBe(false);
    expect(pullStartAllowed({ ...OK, blocked: true })).toBe(false);
    expect(pullStartAllowed({ ...OK, enabled: false })).toBe(false);
  });

  it("decides the axis after the slop, and sideways cancels", () => {
    expect(pullAxis(3, 4)).toBe("pending");
    expect(pullAxis(0, PULL.slop)).toBe("vertical");
    expect(pullAxis(PULL.slop, 4)).toBe("horizontal");
    expect(pullAxis(12, 12)).toBe("horizontal");
    expect(pullAxis(0, -PULL.slop)).toBe("up");
  });

  it("opens only on release past the threshold, still at the top, going down", () => {
    const enough = PULL.threshold / PULL.resistance;
    expect(pullDistance(enough)).toBe(PULL.threshold);
    expect(pullDistance(10_000)).toBe(PULL.max);
    expect(pullDistance(-50)).toBe(0);
    expect(pullOpensOnRelease("vertical", enough, 0)).toBe(true);
    expect(pullOpensOnRelease("vertical", enough - 1, 0)).toBe(false);
    expect(pullOpensOnRelease("vertical", enough, 4)).toBe(false);
    expect(pullOpensOnRelease("horizontal", enough, 0)).toBe(false);
    expect(pullOpensOnRelease("pending", enough, 0)).toBe(false);
  });

  it("never starts on a gesture surface", () => {
    const page = document.createElement("div");
    page.innerHTML = `
      <p id="plain">text</p>
      <div data-no-pull><span id="marked">x</span></div>
      <input id="field" />
      <div class="sbx-3d"><span id="model">m</span></div>
      <div style="touch-action: none"><span id="drag">d</span></div>
      <div style="touch-action: pan-x"><span id="pan">p</span></div>
      <div id="carousel" style="overflow-x: auto"><span id="slide">s</span></div>
      <div id="inner" style="overflow-y: auto"><span id="row">r</span></div>`;
    document.body.appendChild(page);
    const carousel = page.querySelector("#carousel")!;
    Object.defineProperty(carousel, "scrollWidth", { value: 800 });
    Object.defineProperty(carousel, "clientWidth", { value: 390 });
    const inner = page.querySelector("#inner")!;
    Object.defineProperty(inner, "scrollHeight", { value: 900 });
    Object.defineProperty(inner, "clientHeight", { value: 300 });
    inner.scrollTop = 40;
    Object.defineProperty(inner, "scrollTop", { value: 40 });
    // jsdom drops touch-action from inline styles, so the two touch-action
    // surfaces report it through a stubbed getComputedStyle, as a browser would.
    const real = window.getComputedStyle.bind(window);
    const touch = new Map<Element, string>([
      [page.querySelector("#drag")!.parentElement!, "none"],
      [page.querySelector("#pan")!.parentElement!, "pan-x"],
    ]);
    const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element) => {
      const style = real(el);
      const value = touch.get(el);
      return value === undefined ? style : ({ ...style, overflowX: style.overflowX, overflowY: style.overflowY, touchAction: value } as CSSStyleDeclaration);
    });
    const blocked = (id: string) => blockedByTarget(page.querySelector(`#${id}`));
    expect(blocked("plain")).toBe(false);
    for (const id of ["marked", "field", "model", "drag", "pan", "slide", "row"]) expect(blocked(id), id).toBe(true);
    spy.mockRestore();
    page.remove();
  });

  it("turns the browser's own pull to refresh off while the shell owns the gesture", () => {
    expect(CSS).toMatch(/html\.bb-pull-search \{\s*overscroll-behavior-y: none;/);
    shellAt("#/app/focus");
    expect(document.documentElement.classList.contains("bb-pull-search")).toBe(true);
  });

  it("is mounted by the Shell only, so a lesson (which runs outside it) never pulls", () => {
    expect(read("../App.tsx")).not.toContain("PullToSearch");
    expect(read("../app/Shell.tsx")).toContain("<PullToSearch enabled={!immersive");
  });
});

/* --------------------------------------------------------- reagent search -- */

describe("reagent search", () => {
  const list = reagentList();

  it("lists the glossary's reagents with RDKit's formulas", () => {
    expect(list.length).toBeGreaterThan(20);
    expect(list.find((r) => r.short === "NaBH4")?.formula).toBe("H4BNa");
    expect(list.every((r) => r.entryId.startsWith("shorthand-"))).toBe(true);
  });

  it("finds a reagent by shorthand, name or formula in any order", () => {
    expect(searchReagents(list, "nabh4")[0]?.short).toBe("NaBH4");
    expect(searchReagents(list, "BH4Na")[0]?.short).toBe("NaBH4");
    expect(searchReagents(list, "borohydride")[0]?.short).toBe("NaBH4");
    expect(searchReagents(list, "C5H5N")[0]?.short).toBe("Py");
    expect(searchReagents(list, "LAH")[0]?.short).toBe("LiAlH4");
    expect(searchReagents(list, "zzzz")).toEqual([]);
    expect(searchReagents(list, "").length).toBe(list.length);
  });

  it("reads a formula as element counts", () => {
    expect(formulaKey("NaBH4")).toBe(formulaKey("H4BNa"));
    expect(formulaKey("sodium")).toBeNull();
  });
});
