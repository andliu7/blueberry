/**
 * The owner's stereocentre rule (17 Dec 2026): no wedge or dash ends on an H.
 * Each stereocentre keeps its H implicit and carries its wedge or dash on a
 * heavy substituent. The generators mostly draw that already (RDKit's
 * WedgeMolBonds); onboarding/stereoRule.ts moves the few that do not, where
 * StructureFigure.tsx and GuideMol.tsx draw. So this suite walks every figure
 * as it is drawn.
 *
 * That each moved wedge keeps the centre's R or S is checked against RDKit by
 * scripts/check_stereo_rule.py, which reads every figure back before and after.
 */
import { describe, expect, it } from "vitest";

import type { Figure, FigureBond } from "../onboarding/figures";
import { fitBox } from "../onboarding/figures";
import { hydrogenAt, stereoCentres, withStereoRule } from "../onboarding/stereoRule";

// Every module that holds figures: the unit pools, their figure tables, the
// lesson intro schemes, the placement tiles and the guide drawings (GuideMol.tsx).
const MODULES = {
  ...import.meta.glob("../content/*/index.ts", { eager: true }),
  ...import.meta.glob("../content/*/figures.ts", { eager: true }),
  ...import.meta.glob("../content/u1/stage-cd.figures.ts", { eager: true }),
  ...import.meta.glob("../content/intro/lessonIntroScheme.generated.ts", { eager: true }),
  ...import.meta.glob("../onboarding/figures.ts", { eager: true }),
  ...import.meta.glob("../guide/*.figures.ts", { eager: true }),
};

/** Every figure with a stereo bond, once each. */
function stereoFigures(): Figure[] {
  const found = new Set<Figure>();
  const seen = new Set<unknown>();
  const walk = (value: unknown, depth: number) => {
    if (value === null || typeof value !== "object" || depth > 14 || seen.has(value)) return;
    seen.add(value);
    const o = value as Record<string, unknown>;
    if (Array.isArray(o.bonds) && o.bonds.some((b: FigureBond) => b?.stereo !== undefined && typeof b.x1 === "number")) {
      found.add(value as Figure);
    }
    for (const child of Object.values(o)) walk(child, depth + 1);
  };
  for (const module of Object.values(MODULES)) walk(module, 0);
  return [...found];
}

const near = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by) < 0.6;

describe("no wedge or dash ends on an H", () => {
  const figures = stereoFigures();

  it("finds the figures that carry stereo bonds", () => {
    // 228 distinct drawings on 17 Dec 2026; a big drop means the walk lost a module.
    expect(figures.length).toBeGreaterThan(200);
  });

  it("draws no wedge or dash to an H anywhere", () => {
    const onH: string[] = [];
    for (const authored of figures) {
      const drawn = withStereoRule(authored);
      for (const bond of drawn.bonds ?? []) {
        if (bond.stereo !== undefined && hydrogenAt(bond, drawn.labels ?? []) >= 0) onH.push(JSON.stringify(bond));
      }
    }
    expect(onH).toEqual([]);
  });

  it("keeps a wedge or dash at every stereocentre, and moves every H it had to", () => {
    let moved = 0;
    for (const authored of figures) {
      const drawn = withStereoRule(authored);
      for (const centre of stereoCentres(authored)) {
        expect(centre.stuck, JSON.stringify(centre)).toBeUndefined();
        if (centre.moved) moved += 1;
        const kept = (drawn.bonds ?? []).some((b) => b.stereo !== undefined && near(b.x1, b.y1, centre.x, centre.y));
        expect(kept, `${centre.x},${centre.y}`).toBe(true);
      }
    }
    // Ten explicit Hs on wedges or dashes on 17 Dec 2026 (Diels-Alder, epoxides).
    expect(moved).toBeGreaterThan(0);
  });

  it("is settled after one pass, so the box fitting and the renderer see the same drawing", () => {
    for (const authored of figures) {
      const drawn = withStereoRule(authored);
      expect(withStereoRule(drawn)).toBe(drawn);
      expect(fitBox(authored)).toEqual(fitBox(drawn));
    }
  });
});

describe("moving a wedge off an H", () => {
  // A ring fusion carbon: three ring bonds and an H on a dash.
  const fusion: Figure = {
    bonds: [
      { x1: 60, y1: 42, x2: 45, y2: 50 },
      { x1: 60, y1: 42, x2: 75, y2: 50 },
      { x1: 60, y1: 42, x2: 60, y2: 25 },
      { x1: 45, y1: 50, x2: 40, y2: 65 },
      { x1: 75, y1: 50, x2: 80, y2: 65 },
      { x1: 60, y1: 25, x2: 70, y2: 15 },
      { x1: 60, y1: 42, x2: 66, y2: 49, stereo: "hash" },
    ],
    labels: [{ x: 70, y: 58, t: "H", size: 13 }],
  };

  it("takes the H and its dash out and puts a wedge or dash on a heavy bond", () => {
    const drawn = withStereoRule(fusion);
    expect(drawn.labels?.some((l) => l.t === "H")).toBe(false);
    const stereo = (drawn.bonds ?? []).filter((b) => b.stereo !== undefined);
    expect(stereo).toHaveLength(1);
    expect([stereo[0]!.x1, stereo[0]!.y1]).toEqual([60, 42]);
    expect(drawn.bonds).toHaveLength(6);
  });

  it("leaves a figure whose wedge is already on a heavy group untouched", () => {
    const butanol: Figure = {
      bonds: [
        { x1: 40, y1: 50, x2: 55, y2: 41.3 },
        { x1: 55, y1: 41.3, x2: 70, y2: 50 },
        { x1: 55, y1: 41.3, x2: 55, y2: 30.8, stereo: "wedge" },
      ],
      labels: [{ x: 55, y: 22, t: "OH", size: 13 }],
    };
    expect(withStereoRule(butanol)).toBe(butanol);
  });
});
