/**
 * The reaction web's model: the address of each screen, the filters, the
 * layouts (no hairball, nothing overlapping, nothing off the picture, the
 * reagent on the road), and what an edge's one button does.
 */
import { describe, expect, it } from "vitest";

import { parseHash } from "../app/routes";
import { WEB_EDGES, WEB_MOLS, WEB_NODES, WEB_REGIONS, WEB_UNITS } from "../sandbox/web/reactionWeb.generated";
import {
  BOX_HW,
  bundleFor,
  bundleSize,
  DEFAULT_DIRECTION,
  edgeAction,
  familiesInUse,
  groupLayout,
  hrefForWeb,
  inSentence,
  layoutProblems,
  lineText,
  listFor,
  MAX_NODES_ON_SCREEN,
  MIN_TAP,
  neighbors,
  onMap,
  reagentsOnTheRoad,
  regionCards,
  regionTiles,
  roadLines,
  sheetFor,
  unitsInUse,
  viewFor,
  visibleEdges,
  type Direction,
  type WebFilter,
} from "../sandbox/web/webModel";

const groups = WEB_NODES.filter((n) => onMap(n.id)).map((n) => n.id);
/** A small phone, a phone, the desktop column beside the docked card, a wide desktop. */
const WIDTHS = [288, 358, 636, 1000];
const DIRECTIONS: readonly Direction[] = ["both", "makes", "madeFrom"];

describe("reaction web addresses", () => {
  it("the route parses: the regions, a region, a group", () => {
    expect(parseHash("#/app/sandbox/web")).toEqual({ kind: "sandbox", mode: "web", id: null });
    expect(parseHash("#/app/sandbox/web/ketone")).toEqual({ kind: "sandbox", mode: "web", id: "ketone" });
    expect(parseHash("#/app/sandbox/web/ketone?edge=5.9~alcohol~ketone")).toEqual({ kind: "sandbox", mode: "web", id: "ketone" });
  });

  it("an id is read as a region, a group, or (unknown) the regions", () => {
    expect(viewFor(null)).toEqual({ level: "regions" });
    expect(viewFor("region-arene")).toEqual({ level: "region", region: "arene" });
    // "arene" alone is the benzene ring group, not the region of the same id.
    expect(viewFor("arene")).toEqual({ level: "group", group: "arene" });
    expect(viewFor("carbocation")).toEqual({ level: "regions" });
    expect(viewFor("nonsense")).toEqual({ level: "regions" });
  });

  it("links round-trip through the router, with the open card in the address", () => {
    expect(hrefForWeb({ level: "regions" })).toBe("#/app/sandbox/web");
    expect(hrefForWeb({ level: "region", region: "acyl" })).toBe("#/app/sandbox/web/region-acyl");
    expect(hrefForWeb({ level: "group", group: "ester" }, { edge: "8.14~ester~ester" })).toBe("#/app/sandbox/web/ester?edge=8.14~ester~ester");
    expect(hrefForWeb({ level: "group", group: "alcohol" }, { pair: ["alcohol", "alkyl_halide"] })).toBe("#/app/sandbox/web/alcohol?pair=alcohol~alkyl_halide");
    for (const id of groups) expect(viewFor((parseHash(hrefForWeb({ level: "group", group: id })) as { id: string }).id)).toEqual({ level: "group", group: id });
  });

  it("a card address that names nothing real opens no card", () => {
    const alcohol = { level: "group", group: "alcohol" } as const;
    expect(sheetFor(alcohol, null, "alcohol~alkyl_halide")).toEqual({ pair: ["alcohol", "alkyl_halide"] });
    expect(sheetFor(alcohol, null, "alcohol~nonsense")).toBeNull();
    expect(sheetFor(alcohol, null, "alcohol")).toBeNull();
    expect(sheetFor(alcohol, "no-such-edge", null)).toBeNull();
    expect(sheetFor(alcohol, "5.9~alcohol~aldehyde", null)).toEqual({ edge: "5.9~alcohol~aldehyde" });
    // On the regions screen a pair is two regions; group ids mean nothing there.
    expect(sheetFor({ level: "regions" }, null, "oxygen~carbonyl")).toEqual({ pair: ["oxygen", "carbonyl"] });
    expect(sheetFor({ level: "regions" }, null, "alcohol~ketone")).toBeNull();
  });

  it("a name inside a sentence is lower case, but a person's name keeps its capital", () => {
    expect(inSentence("Alkyl halide")).toBe("alkyl halide");
    expect(inSentence("Cyclohexene (Diels-Alder adduct)")).toBe("cyclohexene (Diels-Alder adduct)");
    expect(inSentence("Grignard or organolithium")).toBe("Grignard or organolithium");
  });
});

describe("reaction web filters", () => {
  it("intermediates stay off the map", () => {
    expect(onMap("carbocation")).toBe(false);
    for (const edge of visibleEdges()) expect(onMap(edge.from) && onMap(edge.to)).toBe(true);
    expect(visibleEdges().length).toBe(WEB_EDGES.filter((e) => e.from !== "carbocation" && e.to !== "carbocation").length);
  });

  it("a class filter and a unit filter each cut the edges, and together cut further", () => {
    const all = visibleEdges().length;
    let byFamily = 0;
    for (const family of familiesInUse()) {
      const edges = visibleEdges({ family, unit: null });
      expect(edges.length).toBeGreaterThan(0);
      expect(edges.every((e) => e.family === family)).toBe(true);
      byFamily += edges.length;
    }
    expect(byFamily).toBe(all);
    let byUnit = 0;
    for (const unit of unitsInUse()) {
      const edges = visibleEdges({ family: null, unit });
      expect(edges.length).toBeGreaterThan(0);
      expect(WEB_UNITS.some((u) => u.id === unit)).toBe(true);
      byUnit += edges.length;
    }
    expect(byUnit).toBe(all);
    const both = visibleEdges({ family: "substitution", unit: "0" });
    expect(both.length).toBeLessThan(visibleEdges({ family: "substitution", unit: null }).length);
    expect(both.every((e) => e.family === "substitution" && e.unit === "0")).toBe(true);
  });

  it("the picture, the cards, the tiles and the list all follow the filter", () => {
    const filter: WebFilter = { family: "redox", unit: null };
    const layout = groupLayout("alcohol", 358, filter, "both");
    const inPicture = layout.spokes.flatMap((s) => [...s.bundle.forward, ...s.bundle.back]);
    expect(inPicture.length).toBeGreaterThan(0);
    expect(inPicture.every((e) => e.family === "redox")).toBe(true);
    expect(layout.spokes.length).toBeLessThan(groupLayout("alcohol", 358, undefined, "both").spokes.length);
    const card = regionCards("oxygen", filter).find((c) => c.node.id === "alcohol")!;
    expect(card.makes + card.madeFrom).toBe(listFor({ level: "group", group: "alcohol" }, filter, "both").length);
    const tile = regionTiles(filter).find((t) => t.id === "oxygen")!;
    expect(tile.reactions).toBeGreaterThan(0);
    expect(tile.reactions).toBeLessThan(regionTiles().find((t) => t.id === "oxygen")!.reactions);
  });
});

describe("reaction web layout", () => {
  it("the regions are eight tiles with no lines between them, each led by the structure of its busiest group", () => {
    const tiles = regionTiles();
    expect(tiles.map((t) => t.id)).toEqual(WEB_REGIONS.map((r) => r.id));
    let total = 0;
    for (const tile of tiles) {
      expect(tile.lead.region).toBe(tile.id);
      expect(WEB_MOLS[tile.lead.mol]!.w).toBeGreaterThan(0);
      expect(tile.lead.id).toBe(regionCards(tile.id)[0]!.node.id);
      expect(tile.reactions).toBeGreaterThan(0);
      total += tile.groups;
    }
    expect(total).toBe(groups.length);
    expect(tiles.find((t) => t.id === "carbonyl")!.lead.id).toBe("ketone");
  });

  it("a region's cards hold each of its groups once, the busiest first", () => {
    let total = 0;
    for (const region of WEB_REGIONS) {
      const cards = regionCards(region.id);
      total += cards.length;
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.length).toBeLessThanOrEqual(MAX_NODES_ON_SCREEN);
      expect(new Set(cards.map((c) => c.node.id)).size).toBe(cards.length);
    }
    expect(total).toBe(groups.length);
    expect(regionCards("carbonyl")[0]!.node.id).toBe("ketone");
  });

  it("every group's map, at every width and direction: no hairball, nothing on top of anything", { timeout: 60_000 }, () => {
    for (const group of groups)
      for (const width of WIDTHS)
        for (const direction of DIRECTIONS) {
          const layout = groupLayout(group, width, undefined, direction);
          const where = `${group} at ${width}, ${direction}`;
          // Never more nodes than the bar allows.
          expect(layout.spokes.length + 1, where).toBeLessThanOrEqual(MAX_NODES_ON_SCREEN);
          // No box on a box, no road through a box, no label on a box or on a label, nothing off the picture.
          expect(layoutProblems(layout), where).toEqual([]);
          expect(layout.width, where).toBe(width);
          for (const spoke of layout.spokes) {
            expect(Math.min(spoke.hw, spoke.hh) * 2, where).toBeGreaterThanOrEqual(MIN_TAP);
            // A node's structure fits its box at the size RDKit drew it, so its letters are never scaled down.
            const mol = WEB_MOLS[WEB_NODES.find((n) => n.id === spoke.id)!.mol]!;
            expect(mol.w, where).toBeLessThanOrEqual(spoke.hw * 2 - 10);
            expect(mol.h, where).toBeLessThanOrEqual(spoke.hh * 2 - 13 - spoke.nameLines.length * 16);
            // Every road says something, in one or two lines.
            expect(spoke.lines.length, where).toBeGreaterThanOrEqual(1);
            expect(spoke.lines.length, where).toBeLessThanOrEqual(2);
            for (const line of spoke.lines) expect(line.text, where).not.toBe("");
            expect(spoke.lanes.length, where).toBe(direction === "both" && spoke.bundle.forward.length > 0 && spoke.bundle.back.length > 0 ? 2 : 1);
          }
          expect(new Set(layout.spokes.map((s) => s.id)).size, where).toBe(layout.spokes.length);
          if (layout.kind === "comb") expect(layout.hub, where).toBeNull();
          else expect(layout.hub, where).not.toBeNull();
        }
  });

  it("a phone always gets rows under a pinned hub; a wheel is drawn only where it reads cleanly", () => {
    for (const group of groups) expect(groupLayout(group, 358).kind, group).toBe("comb");
    expect(groupLayout("ketone", 358).columns).toBe(1);
    expect(groupLayout("ketone", 636).kind).toBe("comb");
    expect(groupLayout("ketone", 636).columns).toBe(2);
    expect(groupLayout("ketone", 358).trunk).not.toBeNull();
    const wheels = groups.filter((g) => groupLayout(g, 1000).kind === "radial");
    expect(wheels.length).toBeGreaterThan(5);
    expect(wheels).toContain("alcohol");
  });

  it("every node box holds the widest structure the generator draws", () => {
    for (const node of WEB_NODES) expect(WEB_MOLS[node.mol]!.w, node.id).toBeLessThanOrEqual(BOX_HW * 2 - 10);
  });

  it("the layout is the same every visit", () => {
    expect(groupLayout("alcohol", 358)).toEqual(groupLayout("alcohol", 358));
    expect(neighbors("alcohol").map((b) => b.b)).toEqual(neighbors("alcohol").map((b) => b.b));
  });

  it("the default view is what a group makes", () => {
    expect(DEFAULT_DIRECTION).toBe("makes");
    for (const spoke of groupLayout("alcohol", 358).spokes) {
      expect(spoke.bundle.back).toEqual([]);
      expect(spoke.bundle.forward.every((e) => e.from === "alcohol")).toBe(true);
    }
  });

  it("the reagent is on the road: two per road, and most reactions show theirs without a tap", () => {
    // MOC's alcohol map shows PCC and NaBH4 side by side. Ours: both ways, one reagent per lane.
    const both = groupLayout("alcohol", 358, undefined, "both").spokes.find((s) => s.id === "aldehyde")!;
    expect(both.lanes.map((l) => l.dir)).toEqual(["out", "in"]);
    expect(both.lines[0]!.text).toBe("PCC, CH2Cl2");
    expect(both.lines[1]!.text).toContain("RMgBr");
    // One way: the first two reagents, and a count for the rest.
    const halide = groupLayout("alcohol", 358).spokes.find((s) => s.id === "alkyl_halide")!;
    expect(halide.lines.map((l) => l.text)).toEqual(["HBr", "PBr3"]);
    expect(halide.lines[1]!.more).toBe(halide.bundle.forward.length - 3);
    expect(lineText(halide.lines[1]!)).toBe(`PBr3 +${halide.bundle.forward.length - 3}`);
    // A single reaction shows its whole short label.
    const single = groups.flatMap((g) => groupLayout(g, 358).spokes).find((s) => bundleSize(s.bundle) === 1)!;
    expect(single.lines).toEqual([{ text: single.bundle.forward[0]!.short, more: 0 }]);
    // Counted over every group: at least 85 in 100 reactions have their reagent written on the map in the default view.
    let shown = 0;
    let of = 0;
    for (const group of groups) {
      const tally = reagentsOnTheRoad(groupLayout(group, 358));
      shown += tally.shown;
      of += tally.of;
    }
    expect(of).toBe(visibleEdges().filter((e) => e.from !== e.to).length);
    expect(shown / of).toBeGreaterThan(0.85);
  });

  it("a road's lines never run past the room they are given", () => {
    for (const lines of [roadLines([{ dir: "out", edges: visibleEdges().filter((e) => e.from === "ketone" && e.to === "alcohol") }], 18)]) for (const line of lines) expect(lineText(line).length).toBeLessThanOrEqual(18);
  });

  it("a road that has arrows to practice is marked", () => {
    const spokes = groups.flatMap((g) => groupLayout(g, 358).spokes);
    for (const spoke of spokes) expect(spoke.arrows).toBe(spoke.bundle.forward.some((e) => edgeAction(e).kind === "arrows"));
    expect(spokes.filter((s) => s.arrows).length).toBeGreaterThan(40);
  });

  it("a reaction that keeps the group is offered apart from the spokes", () => {
    const ester = groupLayout("ester", 358);
    expect(ester.loop?.forward.map((e) => e.key)).toContain("8.14~ester~ester");
    expect(ester.spokes.some((s) => s.id === "ester")).toBe(false);
  });

  it("the list holds every edge the pictures stand for", () => {
    for (const group of groups)
      for (const direction of DIRECTIONS) {
        const layout = groupLayout(group, 358, undefined, direction);
        const drawn = new Set([...layout.spokes.flatMap((s) => [...s.bundle.forward, ...s.bundle.back]), ...(layout.loop?.forward ?? [])].map((e) => e.key));
        const listed = new Set(listFor({ level: "group", group }, undefined, direction).map((e) => e.key));
        expect(drawn, `${group}, ${direction}`).toEqual(listed);
      }
    expect(listFor({ level: "regions" }).length).toBe(visibleEdges().length);
    const seen = new Set(groups.flatMap((g) => listFor({ level: "group", group: g }).map((e) => e.key)));
    expect(seen.size).toBe(visibleEdges().length);
  });

  it("a pair's card lists the reactions both ways", () => {
    const pair = bundleFor({ level: "group", group: "alcohol" }, ["alcohol", "alkyl_halide"]);
    expect(pair.forward.every((e) => e.from === "alcohol" && e.to === "alkyl_halide")).toBe(true);
    expect(pair.back.every((e) => e.from === "alkyl_halide" && e.to === "alcohol")).toBe(true);
    expect(pair.forward.length).toBeGreaterThan(0);
    expect(pair.back.length).toBeGreaterThan(0);
  });
});

describe("reaction web: what an edge opens", () => {
  const edge = (key: string) => WEB_EDGES.find((e) => e.key === key)!;
  const counts = { arrows: 0, related: 0, drill: 0, held: 0, none: 0 };
  for (const e of WEB_EDGES) counts[edgeAction(e).kind] += 1;

  it("every edge gets exactly one clear state", () => {
    for (const e of WEB_EDGES) {
      const action = edgeAction(e);
      expect(action.label).not.toBe("");
      if ("href" in action) expect(action.href.startsWith("#/app/")).toBe(true);
    }
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(WEB_EDGES.length);
  });

  it("an edge with nothing built says so and offers no link", () => {
    const bare = WEB_EDGES.find((e) => e.opens.length === 0)!;
    const action = edgeAction(bare);
    expect(action.kind).toBe("none");
    expect(action.label).toBe("No arrows yet");
    expect(action.note).toContain("not built yet");
    expect("href" in action).toBe(false);
  });

  it("an edge opens its arrows whenever the app ships the exact mechanism, disputed or not", () => {
    for (const e of WEB_EDGES) {
      const exact = e.opens.some((o) => o.exact && o.kind !== "drill");
      expect(edgeAction(e).kind === "arrows", e.key).toBe(exact);
    }
    // Round 1 shut 29 of these, plain SN2 with cyanide among them.
    expect(counts.arrows).toBeGreaterThanOrEqual(90);
  });

  it("the three Orgo I roads open the sandbox mechanism that runs on their own example", () => {
    const href = (key: string) => {
      const action = edgeAction(edge(key));
      return action.kind === "arrows" ? action.href : action.kind;
    };
    expect(href("0.1~alkyl_halide~nitrile")).toBe("#/app/sandbox/mechanism/sn2-2-bromobutane-cyanide");
    expect(href("0.2~alkyl_halide~alcohol")).toBe("#/app/sandbox/mechanism/sn1-tert-butyl-bromide-water");
    expect(href("0.3~alkyl_halide~alkene")).toBe("#/app/sandbox/mechanism/e2-2-bromopropane-hydroxide");
    expect(href("0.4~alkyl_halide~alkene")).toBe("#/app/sandbox/mechanism/e1-2-bromo-2-methylbutane-water");
  });

  it("an edge is held only when its sources disagree and all the app has is a neighbor or a drill", () => {
    for (const e of WEB_EDGES) {
      const action = edgeAction(e);
      if (action.kind !== "held") continue;
      expect(e.dispute === "outcome" || e.dispute === "arrows", e.key).toBe(true);
      expect(e.opens.some((o) => o.exact && o.kind !== "drill"), e.key).toBe(false);
      // The reason given is one a student can check against the app.
      expect(action.note).not.toMatch(/textbook/i);
    }
    expect(counts.held).toBeLessThanOrEqual(5);
  });

  it("a neighbor reaction is labeled as one, with the line that says how it differs", () => {
    const related = WEB_EDGES.map((e) => edgeAction(e)).filter((a) => a.kind === "related");
    for (const action of related) {
      expect(action.label).toBe("Push the arrows for a related reaction");
      expect(action.note).not.toBe("");
    }
  });

  it("a variant with nothing built points at its reaction's main example when that has something", () => {
    for (const e of WEB_EDGES) {
      const action = edgeAction(e);
      if (action.kind !== "none" || action.mainEdge === null) continue;
      const main = edge(action.mainEdge);
      expect(main.reaction).toBe(e.reaction);
      expect(main.kind).toBe("main");
      expect(main.opens.length).toBeGreaterThan(0);
    }
  });
});
