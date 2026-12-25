/**
 * The inked structure (onboarding/houseStyle.ts): ACS proportions, electrons on
 * every anion and radical, and electron-pushing arrows that leave from electrons
 * (owner, 25 Dec 2026).
 */
import { describe, expect, it } from "vitest";

import { U1_OPTION_TILES, U1_VISUALS } from "../content/u1";
import { STAGE_AB_SHOWN, STAGE_AB_SORT_FIGURES, STAGE_AB_WORKED_FIGURES } from "../content/u1/stage-ab";
import type { Figure } from "../onboarding/figures";
import { ANION_PAIRS, inked, type Inked, type InkedCurve } from "../onboarding/houseStyle";

/** Every figure in a table, however deep it sits. */
function figuresIn(node: unknown, path: string, out: [string, Figure][] = []): [string, Figure][] {
  if (node === null || typeof node !== "object") return out;
  const record = node as Record<string, unknown>;
  if (Array.isArray(record.bonds) || Array.isArray(record.labels)) out.push([path, record as Figure]);
  else for (const [key, value] of Object.entries(record)) figuresIn(value, `${path}/${key}`, out);
  return out;
}

const FIGURES = figuresIn([U1_VISUALS, U1_OPTION_TILES, STAGE_AB_SORT_FIGURES, STAGE_AB_SHOWN, STAGE_AB_WORKED_FIGURES], "u1");
const DRAWN = FIGURES.flatMap(([path, figure]): [string, Figure, Inked][] => {
  const ink = inked(figure);
  return ink === null ? [] : [[path, figure, ink]];
});
/** Signs a figure was authored with, on their own or at the end of a word. */
const minuses = (figure: Figure) => (figure.labels ?? []).filter((label) => /[−-]$/.test(label.t)).length;
const radicals = (figure: Figure) => (figure.labels ?? []).filter((label) => label.t.endsWith("•")).length;

const at = (c: InkedCurve, t: number): [number, number] => [
  (1 - t) ** 2 * c.from[0] + 2 * (1 - t) * t * c.control[0] + t * t * c.to[0],
  (1 - t) ** 2 * c.from[1] + 2 * (1 - t) * t * c.control[1] + t * t * c.to[1],
];

describe("electrons in Unit 1's figures", () => {
  it("gives every anionic atom its lone pairs, as paired dots", () => {
    let seen = 0;
    for (const [path, figure, ink] of DRAWN) {
      const anions = ink.atoms.filter((atom) => atom.charge === -1);
      expect(anions.length, path).toBe(minuses(figure));
      for (const atom of anions) expect(atom.pairs, path).toBe(ANION_PAIRS[atom.element]);
      const single = ink.atoms.filter((atom) => atom.radical).length;
      expect(ink.dots.length, path).toBe(2 * ink.atoms.reduce((sum, atom) => sum + atom.pairs, 0) + single);
      seen += anions.length;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("gives every radical carbon exactly one dot", () => {
    let seen = 0;
    for (const [path, figure, ink] of DRAWN) {
      const count = ink.atoms.filter((atom) => atom.radical).length;
      expect(count, path).toBe(radicals(figure));
      seen += count;
    }
    expect(seen).toBeGreaterThan(10);
  });
});

describe("electron-pushing arrows in Unit 1's figures", () => {
  const curved = DRAWN.filter(([, , ink]) => ink.curves.length > 0);

  it("start every tail at a pi bond, a lone pair or a radical's dot", () => {
    expect(curved.length).toBeGreaterThan(8);
    for (const [path, , ink] of curved) {
      for (const curve of ink.curves) {
        expect(curve.tail, path).not.toBeNull();
        if (curve.tail === "pi") continue;
        // The tail sits right beside the dots it is said to leave.
        const near = Math.min(...ink.dots.map(([x, y]) => Math.hypot(x - curve.from[0], y - curve.from[1])));
        expect(near, path).toBeLessThan(ink.unit * 0.25);
      }
    }
  });

  it("push an anion from its lone pair, a radical by single barbs, and a cation's pi pair to the plus", () => {
    for (const [path, , ink] of curved) {
      const charged = ink.atoms.find((atom) => atom.charge !== 0 || atom.radical)!;
      if (charged.radical) {
        expect(ink.curves.map((curve) => [curve.half, curve.tail]), path).toEqual([[true, "dot"], [true, "pi"], [true, "pi"]]);
        continue;
      }
      expect(ink.curves.every((curve) => !curve.half), path).toBe(true);
      if (charged.charge === -1) {
        expect(ink.curves[0]!.tail, path).toBe("pair");
      } else {
        expect(ink.curves, path).toHaveLength(1);
        const [x, y] = ink.curves[0]!.to;
        expect(Math.hypot(x - charged.x, y - charged.y), path).toBeLessThan(ink.unit * 0.25);
      }
    }
  });

  it("bow clear of every bond line", () => {
    for (const [path, , ink] of curved) {
      for (const curve of ink.curves) {
        for (const t of [0.3, 0.4, 0.5, 0.6, 0.7]) {
          const [px, py] = at(curve, t);
          for (const [x1, y1, x2, y2] of ink.lines) {
            const s = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2)));
            expect(Math.hypot(px - x1 - s * (x2 - x1), py - y1 - s * (y2 - y1)), path).toBeGreaterThan(ink.stroke);
          }
        }
      }
    }
  });
});

describe("bond proportions", () => {
  const propene: Figure = { bonds: [{ x1: 42.7, y1: 39, x2: 60, y2: 49, order: 2 }, { x1: 60, y1: 49, x2: 77.3, y2: 39 }] };

  it("keeps a line near a fifteenth of the bond and a double bond 18% apart", () => {
    const ink = inked(propene)!;
    expect(ink.stroke / ink.unit).toBeCloseTo(0.065, 2);
    const [main, inner] = ink.lines;
    const length = Math.hypot(main![2] - main![0], main![3] - main![1]);
    const gap = Math.abs((inner![0] - main![0]) * (main![3] - main![1]) - (inner![1] - main![1]) * (main![2] - main![0])) / length;
    expect(gap / ink.unit).toBeCloseTo(0.18, 2);
    // Full length at the free CH2 end, cut back only where the CH3 is.
    const inside = Math.hypot(inner![2] - inner![0], inner![3] - inner![1]);
    expect(inside / length).toBeGreaterThan(0.85);
    expect(inside / length).toBeLessThan(0.95);
  });

  it("aims a bond at the N of NH2 and writes a left-hand end H2N", () => {
    const amine: Figure = { bonds: [{ x1: 46, y1: 42, x2: 60, y2: 42 }, { x1: 60, y1: 42, x2: 77.3, y2: 52 }], labels: [{ x: 40, y: 47, t: "NH_2", size: 13 }] };
    const [label] = inked(amine)!.labels;
    expect(label!.t).toBe("H_2N");
    expect(label!.anchor).toBe("end");
  });

  it("leaves a chart alone", () => {
    const energy = Object.entries(U1_VISUALS).find(([id]) => id === "u1-ed-cold")![1];
    expect(energy.kind === "structure" && inked(energy.figure)).toBeNull();
  });
});
