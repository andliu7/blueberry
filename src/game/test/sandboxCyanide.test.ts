/**
 * Cyanide in the reaction sandbox (ui-round 2 Dec 2026). It read as "C–≡N":
 * the carbon's charge was written straight after the C, beside the triple
 * bond, so it looked like a fourth bond line and no charge at all. Now the
 * charge is small and raised on the side away from the bonds: ⁻C≡N.
 *
 * The atoms, the charge and the triple bond all come from RDKit's reading of
 * [C-]#N in reactions.generated.ts (scripts/gen_sandbox_reactions.py), through
 * the same scene and drawing code as every other reactant.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MorphSvg } from "../sandbox/ReactionMode";
import { buildScene, chargeSide, pairFor, reagent, rxSpecies, splitCharge, type RxPair } from "../sandbox/reactions";

function pair(s: string, r: string): RxPair {
  const p = pairFor(s, r);
  if (p === null) throw new Error(`no row for ${s} + ${r}`);
  return p;
}

const cyanide = rxSpecies(reagent("cyanide")!.species);

describe("cyanide's drawing comes from its SMILES", () => {
  it("is RDKit's [C-]#N: a carbon carrying the -1 and a triple bond to N", () => {
    expect(cyanide.smiles).toBe("[C-]#N");
    expect(cyanide.atoms.slice(0, cyanide.shown).map((a) => [a.el, a.charge ?? 0])).toEqual([
      ["C", -1],
      ["N", 0],
    ]);
    expect(cyanide.bonds).toEqual([{ a: 0, b: 1, order: 3 }]);
  });

  it("is in the reactant row of the scene, its carbon labelled with the charge and bonded three times to N", () => {
    const p = pair("2-bromobutane", "cyanide");
    const scene = buildScene(p, p.outcomes.find((o) => o.main)!);
    const c = scene.atoms.find((a) => a.key === "1:0")!;
    const n = scene.atoms.find((a) => a.key === "1:1")!;
    expect([c.el, c.fromText, n.el, n.fromText]).toEqual(["C", "C−", "N", "N"]);
    expect(scene.bonds.find((b) => b.a === "1:0" && b.b === "1:1")?.from).toEqual({ order: 3 });
    // The reagent sits right of the plus, the substrate left of it.
    expect(c.from!.x).toBeGreaterThan(scene.plusAt.x);
  });
});

describe("a charge is drawn apart from its letters", () => {
  it("splits the charge off the atom's text", () => {
    expect(splitCharge("C−")).toEqual({ body: "C", charge: "−" });
    expect(splitCharge("Br−")).toEqual({ body: "Br", charge: "−" });
    expect(splitCharge("NH₃+")).toEqual({ body: "NH₃", charge: "+" });
    expect(splitCharge("OH")).toEqual({ body: "OH", charge: null });
    expect(splitCharge("H")).toEqual({ body: "H", charge: null });
  });

  it("puts it on the side away from the bonds, and on the right for a lone ion", () => {
    expect(chargeSide({ x: 0, y: 0 }, [{ x: 40, y: 0 }])).toBe(-1);
    expect(chargeSide({ x: 0, y: 0 }, [{ x: -40, y: 10 }])).toBe(1);
    expect(chargeSide({ x: 0, y: 0 }, [])).toBe(1);
    expect(chargeSide({ x: 0, y: 0 }, [{ x: 0, y: 40 }])).toBe(1);
  });

  it("draws ⁻C≡N before the reaction: the charge left of the C, raised, and no '−' glued to the letter", () => {
    const p = pair("2-bromobutane", "cyanide");
    const scene = buildScene(p, p.outcomes.find((o) => o.main)!);
    const html = renderToStaticMarkup(createElement(MorphSvg, { scene, t: 0, label: "before", reducedMotion: true }));
    const doc = new DOMParserLike(html);
    const labels = doc.texts("rxn-svg__label");
    expect(labels.map((t) => t.text)).toContain("C");
    expect(labels.some((t) => t.text.endsWith("−"))).toBe(false);
    const charge = doc.texts("rxn-svg__charge");
    expect(charge.map((t) => [t.text, t.side])).toEqual([["−", "left"]]);
    const c = labels.find((t) => t.text === "C")!;
    expect(charge[0]!.x).toBeLessThan(c.x);
    expect(charge[0]!.y).toBeLessThan(c.y);
  });

  it("leaves the bromide's charge on its right after the reaction, and the nitrile carbon uncharged", () => {
    const p = pair("2-bromobutane", "cyanide");
    const scene = buildScene(p, p.outcomes.find((o) => o.main)!);
    const html = renderToStaticMarkup(createElement(MorphSvg, { scene, t: 1, label: "after", reducedMotion: true }));
    const doc = new DOMParserLike(html);
    expect(doc.texts("rxn-svg__charge").map((t) => [t.text, t.side])).toEqual([["−", "right"]]);
    expect(doc.texts("rxn-svg__label").map((t) => t.text)).toContain("Br");
  });
});

/** Just enough of the static markup to read each <text>'s class, words and place; the suite runs in node. */
class DOMParserLike {
  private readonly html: string;
  constructor(html: string) {
    this.html = html;
  }
  texts(cls: string): { text: string; x: number; y: number; side: string | null }[] {
    const out: { text: string; x: number; y: number; side: string | null }[] = [];
    for (const m of this.html.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)) {
      const attrs = m[1]!;
      if (!new RegExp(`class="[^"]*\\b${cls}\\b`).test(attrs)) continue;
      const num = (name: string) => Number(new RegExp(` ${name}="([^"]+)"`).exec(attrs)?.[1] ?? NaN);
      out.push({ text: m[2]!, x: num("x"), y: num("y"), side: / data-charge-side="([^"]+)"/.exec(attrs)?.[1] ?? null });
    }
    return out;
  }
}
