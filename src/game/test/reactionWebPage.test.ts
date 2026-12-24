/**
 * A server render of the reaction web: each level draws, structures are
 * drawings (never formulas in place of a structure), the reagent is written
 * on the road, a box leads to its own map, and the Sandbox page links to it.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { labelForRoute } from "../../lib/useDocumentTitle";
import SandboxPage from "../sandbox/SandboxPage";
import ReactionWeb, { wrapLabel } from "../sandbox/web/ReactionWeb";
import { WEB_NODES, WEB_REGIONS } from "../sandbox/web/reactionWeb.generated";
import { groupLayout, onMap } from "../sandbox/web/webModel";

const render = (id: string | null) => renderToStaticMarkup(createElement(ReactionWeb, { id }));
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe("reaction web page", () => {
  it("the Sandbox page links to the web and loads it lazily", () => {
    const html = renderToStaticMarkup(createElement(SandboxPage, { mode: "web", id: null, reducedMotion: true }));
    expect(html).toContain('href="#/app/sandbox/web"');
    expect(html).toContain("Loading the reaction web");
    expect(labelForRoute("app/sandbox/web/ketone")).toBe("Sandbox");
  });

  it("the regions screen is eight tiles, each a link with a drawn structure, and no lines", () => {
    const html = render(null);
    for (const region of WEB_REGIONS) {
      expect(html).toContain(`aria-label="${region.label}, `);
      expect(html).toContain(`href="#/app/sandbox/web/region-${region.id}"`);
    }
    expect(count(html, /class="rweb-card rweb-region"/g)).toBe(8);
    expect(count(html, /class="rweb-mol"/g)).toBe(8);
    expect(html).not.toContain("rweb-road");
  });

  it("the filters are one button until asked for, and no count line shows when nothing is filtered", () => {
    const html = render("ketone");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("All classes");
    expect(html).not.toContain("reactions match");
    expect(html).toContain(">Makes<");
    expect(html).toContain(">Made from<");
  });

  it("a region screen shows each of its groups as a drawn structure with its name", () => {
    const html = render("region-acyl");
    const acyl = WEB_NODES.filter((n) => n.region === "acyl");
    for (const node of acyl) expect(html).toContain(`href="#/app/sandbox/web/${node.id}"`);
    expect(count(html, /class="rweb-mol"/g)).toBe(acyl.length);
  });

  it("every group screen renders: a hub, a road with its reagent and a box per neighbor", { timeout: 60_000 }, () => {
    for (const node of WEB_NODES.filter((n) => onMap(n.id))) {
      const html = render(node.id);
      const layout = groupLayout(node.id, 390);
      const spokes = count(html, /class="rweb-spoke /g);
      expect(spokes, node.id).toBe(layout.spokes.length);
      expect(count(html, /class="rweb-road /g), node.id).toBe(spokes);
      // One structure per neighbor and one for the hub.
      expect(count(html, /class="rweb-mol"/g), node.id).toBe(spokes + 1);
      expect(html, node.id).toContain("rweb-hub");
      // Roads and boxes both take keyboard focus: a road opens its card, a box its own map.
      expect(count(html, /role="link" tabindex="0"/g), node.id).toBe(spokes * 2);
      expect(count(html, /class="rweb-road__label"/g), node.id).toBe(layout.spokes.reduce((sum, s) => sum + s.lines.length, 0));
      for (let i = 0; i < layout.spokes.length; i++) expect(html, node.id).toContain(`aria-label="Open `);
    }
  });

  it("the reagent is written on the road", () => {
    const html = render("alcohol");
    // Alcohol to aldehyde: PCC on the road, not "2 reactions".
    expect(html).toContain("PCC, CH");
    expect(html).not.toMatch(/\d+ reactions<\/text>/);
    expect(html).toContain("Has arrows to practice.");
  });

  it("a kind-of group says so and links to its parent", () => {
    const html = render("benzyl_halide");
    expect(html).toContain("A kind of ");
    expect(html).toContain('href="#/app/sandbox/web/alkyl_halide"');
  });

  it("labels wrap to the lines they are given", () => {
    expect(wrapLabel("Ketone", 16)).toEqual(["Ketone"]);
    expect(wrapLabel("Tosylate, mesylate or triflate", 16, 3)).toEqual(["Tosylate,", "mesylate or", "triflate"]);
    expect(wrapLabel("Hydroboration-oxidation", 17)).toEqual(["Hydroboration-", "oxidation"]);
    expect(wrapLabel("one two three four five six seven", 9, 2)[1]!.endsWith("…")).toBe(true);
  });
});
