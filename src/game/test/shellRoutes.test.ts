/**
 * The tab shell's contract, as checks rather than as a paragraph in a comment.
 *
 * Two claims are made by the owner amendment of 2026-08-28 and both of them are
 * the kind that rot quietly. A tab count rots the first time somebody adds one
 * to the array and nothing complains. "Every route still resolves so a deep
 * link does not 404" rots the first time an id is dropped from the union and a
 * hash in a student's history starts landing on the pathway with no sign that
 * it was ever anything else.
 *
 * mobile-ui's number is the one asserted here: five is the HARD limit. The
 * assertion is written at five because five is a rule where a smaller count is
 * a judgement, and a check should fail on the rule. The count today is asserted
 * separately, so a change to it is a deliberate edit to this file rather than a
 * silent slide.
 *
 * THE COUNT WENT FROM FOUR TO FIVE ON 2026-09-05, and that edit is exactly the
 * deliberate one this file was shaped to force. Feed joins the bar between
 * Cards and Me per the owner's amendment at the calibration gate of
 * 2026-09-01, quoted in CLAUDE.md's tab section and in docs/DESIGN-GOALS.md
 * under "Header and tabs", and drawn in every committed frame in
 * docs/reference/design-goals/units/. The bar now sits ON mobile-ui's ceiling,
 * which is why the rule assertion below matters more than it did at four: a
 * sixth tab cannot be added without one leaving, and this is the check that
 * says so.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ALL_TABS,
  BAR_ITEMS,
  FLAGGED_TABS,
  NAV_TABS,
  TOOL_TABS,
  hrefForReview,
  hrefForTab,
  parseHash,
  tabDefinition,
  type TabId,
} from "../app/routes";
import { OPEN_COURSE_IDS, isCourseOpen } from "../app/courses";

describe("the bar", () => {
  it("never carries more than five items, which is mobile-ui's hard limit", () => {
    expect(BAR_ITEMS.length).toBeLessThanOrEqual(5);
  });

  it("carries exactly the five, in order, Focus in the centre and Sandbox bottom right (2 Dec)", () => {
    expect(BAR_ITEMS.map((item) => item.id)).toEqual(["pathway", "cards", "focus", "feed", "sandbox"]);
    // The tab-route four; the Sandbox is its own route kind, named by href.
    expect(NAV_TABS.map((tab) => tab.id)).toEqual(["pathway", "cards", "focus", "feed"]);
  });

  it("moves Train under Path, where its deep links still land", () => {
    expect(tabDefinition("trainer").placement).toBe("collapsed");
    expect(tabDefinition("trainer").parent).toBe("pathway");
    expect(parseHash("#/app/trainer?reaction=williamson")).toEqual({ kind: "tab", tab: "trainer", rest: [] });
  });

  it("sits on the ceiling, so the count and the limit are now the same number", () => {
    // Written as an equality rather than folded into the rule above, because
    // the two say different things: one is mobile-ui's limit and one is the
    // fact that the bar has spent all of it.
    expect(BAR_ITEMS.length).toBe(5);
  });

  it("keeps Feed just before Sandbox, with the Focus centre tab between Cards and Feed (2 Dec)", () => {
    const order = BAR_ITEMS.map((item) => item.id);
    expect(order.indexOf("feed")).toBe(order.indexOf("focus") + 1);
    expect(order.indexOf("focus")).toBe(order.indexOf("cards") + 1);
    expect(order.indexOf("sandbox")).toBe(order.indexOf("feed") + 1);
  });

  it("makes Feed a destination and not a flagged surface", () => {
    // Its daily quests derive from the local journal and ship live; only the
    // lab-mates section waits on a server, and it renders its own honest
    // not-open state inside the tab. A tab with real content today is `nav`.
    expect(tabDefinition("feed").placement).toBe("nav");
    expect(FLAGGED_TABS.some((tab) => tab.id === "feed")).toBe(false);
  });

  it("gives every bar item a short label that fits a phone column", () => {
    // Seven since 2 Dec, for SANDBOX; measured unclipped at 360 (reports/ui-round-dec02/tabbar/NOTES.md).
    for (const item of BAR_ITEMS) {
      expect(item.short.length).toBeGreaterThan(0);
      expect(item.short.length).toBeLessThanOrEqual(7);
    }
  });

  it("puts the periodic table, the reaction search and NMR and IR in the header, not the bar", () => {
    expect(TOOL_TABS.map((tab) => tab.id)).toEqual(["periodic", "search", "spectra"]);
    for (const tool of TOOL_TABS) {
      expect(NAV_TABS.some((tab) => tab.id === tool.id)).toBe(false);
    }
  });

  it("keeps the three unopened surfaces flagged rather than deleted", () => {
    expect(FLAGGED_TABS.map((tab) => tab.id)).toEqual(["leaderboards", "chat", "messages"]);
  });

  it("gives every tab exactly one placement", () => {
    const counted = [...NAV_TABS, ...TOOL_TABS, ...FLAGGED_TABS].length;
    // ALL_TABS is those three plus the two collapsed ones (the course browser
    // and Train) and Me, which moved to the side menu on 2 Dec.
    expect(tabDefinition("me").placement).toBe("menu");
    expect(counted + 3).toBe(ALL_TABS.length);
  });
});

describe("no deep link 404s", () => {
  it("resolves every tab id that has ever been in the bar", () => {
    for (const tab of ALL_TABS) {
      const route = parseHash(hrefForTab(tab.id));
      expect(route).toEqual({ kind: "tab", tab: tab.id, rest: [] });
    }
  });

  it("still resolves the three that left the bar", () => {
    for (const id of ["leaderboards", "chat", "messages"] as const) {
      expect(parseHash(`#/${id}`)).toEqual({ kind: "tab", tab: id, rest: [] });
    }
  });

  it("lands the old #/review hash on the Cards tab it became", () => {
    expect(parseHash("#/review")).toEqual({ kind: "tab", tab: "cards", rest: [] });
    // The Charge sheet's free way out is built from this, so the two agree by
    // construction rather than by two people remembering the same string.
    expect(parseHash(hrefForReview())).toEqual({ kind: "tab", tab: "cards", rest: [] });
  });

  it("keeps the periodic table's element deep link working now that it is a tool", () => {
    expect(parseHash("#/periodic/Br")).toEqual({ kind: "tab", tab: "periodic", rest: ["Br"] });
  });

  it("keeps the courses drill down working now that courses is collapsed", () => {
    expect(parseHash("#/courses/orgo_2/aromaticity")).toEqual({
      kind: "tab",
      tab: "courses",
      rest: ["orgo_2", "aromaticity"],
    });
  });

  it("sends an unknown hash to the pathway rather than to nothing", () => {
    expect(parseHash("#/whatever-this-was")).toEqual({ kind: "tab", tab: "pathway", rest: [] });
  });

  it("resolves the Feed hash the builder could not reach before it was wired", () => {
    expect(parseHash("#/feed")).toEqual({ kind: "tab", tab: "feed", rest: [] });
    expect(parseHash(hrefForTab("feed"))).toEqual({ kind: "tab", tab: "feed", rest: [] });
  });

  it("files every route under a bar item or under Me, which the side menu marks (2 Dec)", () => {
    // Since Me left the bar, a route under it lights nothing in the bar and
    // the side menu marks it instead (app/menu.ts, test/tabbarMenu.test.ts).
    for (const tab of ALL_TABS) {
      const parent = tabDefinition(tab.id as TabId).parent;
      expect(NAV_TABS.some((nav) => nav.id === parent) || parent === "me").toBe(true);
    }
  });

  it("has a definition for every id, so the shell can always title the page", () => {
    for (const tab of ALL_TABS) {
      expect(tabDefinition(tab.id as TabId).label.length).toBeGreaterThan(0);
    }
  });
});

describe("one course is open", () => {
  it("opens Organic Chemistry II and nothing else", () => {
    expect([...OPEN_COURSE_IDS]).toEqual(["orgo_2"]);
  });

  it("greys the other five", () => {
    for (const course of ["gen_chem_1", "gen_chem_2", "orgo_1", "dat", "mcat"] as const) {
      expect(isCourseOpen(course)).toBe(false);
    }
  });
});

/* ------------------------------------------------------------------ */
/* A trainer deep link never leaves the document                        */
/* ------------------------------------------------------------------ */

/**
 * The pathway's mechanism nodes used to link as "?reaction=x#/trainer". A
 * query string BEFORE the hash is part of the document URL, so following one
 * is a full navigation: measured on the pathway as one mainFrame navigation, a
 * window sentinel lost, and about two seconds of the front-door loader
 * replaying where the mechanism should be. Every "?hunt=" and "?sequence="
 * node on the map did it, which is every mechanism in the product.
 *
 * The fix is to carry the parameter inside the hash. This reads the source
 * rather than calling hrefForPlayable, which is module-private to PathwayTab
 * and would need that whole component imported into a DOM-less suite to reach.
 * Coarse in the safe direction: it looks for the exact shape of the defect, a
 * template literal whose query sits ahead of its hash.
 */
describe("the pathway's trainer deep link", () => {
  const pathway = readFileSync(
    fileURLToPath(new URL("../tabs/pathway/PathwayTab.tsx", import.meta.url)),
    "utf8",
  );

  it("puts the query inside the hash, not before it", () => {
    // The construction moved once already and the old assertion pinned its
    // exact spelling. What this guards is the SHAPE: the query joins a hash
    // built by hrefForTab, whose result starts "#/", so the parameter still
    // travels inside the hash. Asserting the helper call rather than the
    // literal also guards the 2026-09-09 regression, where a hand-built
    // "#/trainer" missed the "#/app" mount prefix and the charge gate's
    // Start landed a paying student on the site's 404.
    expect(pathway).toMatch(/`\$\{hrefForTab\("trainer"\)\}\?\$\{param\}=/);
  });

  it("builds the lesson href through routes.ts, so it carries the mount prefix", () => {
    expect(pathway).toMatch(/return hrefForLesson\(link\.id\)/);
    expect(pathway).not.toMatch(/`#\/lesson\//);
  });

  it("no longer builds a link whose query precedes the hash", () => {
    expect(pathway).not.toMatch(/`\?\$\{param\}=[^`]*#\/trainer`/);
  });

  it("parseHash reads a tab through a hash query, which is what makes that safe", () => {
    expect(parseHash("#/trainer?reaction=williamson")).toEqual({ kind: "tab", tab: "trainer", rest: [] });
    expect(parseHash("#/lesson/u1-kvt?x=1")).toEqual({ kind: "lesson", node: "u1-kvt" });
    // And through the mount prefix, which is what the links actually carry now.
    expect(parseHash("#/app/trainer?reaction=williamson")).toEqual({ kind: "tab", tab: "trainer", rest: [] });
    expect(parseHash("#/app/lesson/u1-kvt")).toEqual({ kind: "lesson", node: "u1-kvt" });
  });
});
