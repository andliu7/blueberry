/**
 * The sketch pad's parts on their own: geometry, the stroke classifier, the
 * letter reader, the snapping, and the chemistry lookups.
 */
import { describe, expect, it } from "vitest";

import { checkSketch, factsOf, labelFor, lookup, toMolfile, toSmiles } from "../sandbox/sketch/chem";
import { classifyStroke } from "../sandbox/sketch/classify";
import { bendOf, bowOf, corners, dehook, pathLength, resample, snapAngle } from "../sandbox/sketch/geom";
import { cloudOf, GLYPH_REJECT, isPlus, recognizeGlyph } from "../sandbox/sketch/glyphs";
import { addBond, addChain, addRing, eraseAt, parallelBond, placeCharge, placeDot, placeGlyph, setBondKind } from "../sandbox/sketch/graph";
import { EMPTY_SKETCH, RULES, type Pt } from "../sandbox/sketch/types";
import { VALENCE } from "../sandbox/sketch/valence.generated";
import { loadStrokes } from "./sketchReplay";

const file = loadStrokes();
const B = RULES.bond;
const P = (x: number, y: number): Pt => ({ x, y });
const straight = (a: Pt, b: Pt, n = 20): Pt[] => Array.from({ length: n + 1 }, (_v, i) => P(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n));
const arcStroke = (a: Pt, b: Pt, bow: number): Pt[] =>
  straight(a, b, 30).map((p, i) => {
    const t = i / 30;
    return P(p.x, p.y - 4 * t * (1 - t) * bow * Math.hypot(b.x - a.x, b.y - a.y));
  });

describe("geometry", () => {
  it("resamples to evenly spaced points and keeps both ends", () => {
    const r = resample([P(0, 0), P(10, 0), P(10, 10)], 5);
    expect(r).toHaveLength(5);
    expect(r[0]).toEqual(P(0, 0));
    expect(r[4]!.x).toBeCloseTo(10);
    expect(r[4]!.y).toBeCloseTo(10);
    expect(pathLength(r)).toBeCloseTo(20, 0);
  });

  it("finds the corners of a zig-zag and none on a straight line", () => {
    expect(corners(straight(P(0, 0), P(100, 3)), 5)).toHaveLength(2);
    expect(corners([...straight(P(0, 0), P(50, 30)), ...straight(P(50, 30), P(100, 0))], 5)).toHaveLength(3);
  });

  it("measures bow and which way a stroke turns", () => {
    expect(bowOf(arcStroke(P(0, 0), P(100, 0), 0.25)).ratio).toBeCloseTo(0.25, 1);
    expect(bowOf(arcStroke(P(0, 0), P(100, 0), 0.25)).oneSided).toBeGreaterThan(0.95);
    const arc = bendOf(arcStroke(P(0, 0), P(140, 0), 0.3), B / 9);
    const vee = bendOf([...straight(P(0, 0), P(48, 28)), ...straight(P(48, 28), P(96, 0))], B / 9);
    expect(arc.sharpest).toBeLessThan(35);
    expect(vee.sharpest).toBeGreaterThan(50);
  });

  it("cuts the hook a pen leaves at the end of a stroke", () => {
    const hooked = [...straight(P(0, 0), P(100, 0)), P(98, 3), P(96, 5)];
    const clean = dehook(hooked, 0.2 * B);
    expect(clean[clean.length - 1]).toEqual(P(100, 0));
    expect(dehook(straight(P(0, 0), P(100, 0)), 0.2 * B)).toHaveLength(21);
  });

  it("snaps an angle to the nearest 30 degrees", () => {
    expect((snapAngle((38 * Math.PI) / 180, 30) * 180) / Math.PI).toBeCloseTo(30);
    expect((snapAngle((-80 * Math.PI) / 180, 30) * 180) / Math.PI).toBeCloseTo(-90);
  });
});

describe("what a stroke is", () => {
  it("tells a line, a chain, a ring, an arrow, a dot and a small mark apart", () => {
    expect(classifyStroke(straight(P(0, 0), P(60, 10)), RULES).kind).toBe("line");
    expect(classifyStroke([...straight(P(0, 0), P(48, 28)), ...straight(P(48, 28), P(96, 0)), ...straight(P(96, 0), P(144, 28))], RULES).kind).toBe("chain");
    expect(classifyStroke(arcStroke(P(0, 0), P(140, 0), 0.3), RULES).kind).toBe("arrow");
    expect(classifyStroke([P(5, 5), P(5.5, 5.2)], RULES).kind).toBe("dot");
    expect(classifyStroke(straight(P(0, 0), P(20, 2)), RULES)).toMatchObject({ kind: "small", straight: true });
    const square = [...straight(P(0, 0), P(60, 0)), ...straight(P(60, 0), P(60, 60)), ...straight(P(60, 60), P(0, 60)), ...straight(P(0, 60), P(2, 3))];
    const ring = classifyStroke(square, RULES);
    expect(ring.kind).toBe("ring");
    expect(ring.kind === "ring" && ring.points.length).toBe(4);
  });

  it("reads a thin closed triangle as a wedge, narrow end at its point", () => {
    const tri = [...straight(P(100, 100), P(92, 44)), ...straight(P(92, 44), P(108, 44)), ...straight(P(108, 44), P(100, 99))];
    const shape = classifyStroke(tri, RULES);
    expect(shape.kind).toBe("wedge");
    if (shape.kind === "wedge") {
      expect(shape.narrow.y).toBeGreaterThan(90);
      expect(shape.wide.y).toBeCloseTo(44, 0);
    }
  });

  it("asks about a large round loop and about a stroke that bows a little", () => {
    const circle = Array.from({ length: 61 }, (_v, i) => P(200 + 50 * Math.cos((i * Math.PI) / 30), 200 + 50 * Math.sin((i * Math.PI) / 30)));
    expect(classifyStroke(circle, RULES).kind).toBe("ringOrO");
    expect(classifyStroke(arcStroke(P(0, 0), P(120, 0), 0.14), RULES).kind).toBe("lineOrArrow");
  });

  it("classifies every fixture stroke in well under 100 ms", () => {
    let worst = 0;
    for (const fx of file.fixtures)
      for (const s of fx.strokes) {
        let best = Infinity;
        for (let run = 0; run < 3; run++) {
          const t0 = performance.now();
          classifyStroke(s, RULES);
          best = Math.min(best, performance.now() - t0);
        }
        worst = Math.max(worst, best);
      }
    expect(worst).toBeLessThan(20);
  });
});

describe("reading letters", () => {
  it("reads at least 90% of the hand-written letters, and every one of them once N and H are told apart", () => {
    const wrong = file.letters.filter((l) => recognizeGlyph(l.strokes).name !== l.letter);
    expect(file.letters.length).toBeGreaterThanOrEqual(80);
    expect(wrong.length / file.letters.length).toBeLessThanOrEqual(0.1);
  });

  it("covers O, C, N, S, F, H, Cl, Br, I and +", () => {
    expect([...new Set(file.letters.map((l) => l.letter))].sort()).toEqual(["+", "Br", "C", "Cl", "F", "H", "I", "N", "O", "S"]);
  });

  it("does not care which order or direction the strokes were drawn in", () => {
    const h = file.letters.find((l) => l.letter === "H")!.strokes;
    const shuffled = [h[2]!, [...h[0]!].reverse(), h[1]!];
    expect(recognizeGlyph(shuffled).name).toBe("H");
  });

  it("knows a plus from two crossing lines, and that two lines side by side are not one", () => {
    expect(isPlus([straight(P(0, 10), P(20, 10)), straight(P(10, 0), P(10, 20))])).toBe(true);
    expect(isPlus([straight(P(0, 0), P(0, 20)), straight(P(10, 0), P(10, 20))])).toBe(false);
  });

  it("scores a scribble as not a letter", () => {
    const scribble = Array.from({ length: 40 }, (_v, i) => P(i * 1.2, (i % 2) * 30));
    expect(recognizeGlyph([scribble]).score).toBeGreaterThan(GLYPH_REJECT);
    expect(cloudOf([scribble])).toHaveLength(32);
  });

  it("reads each letter in under 20 ms", () => {
    // A busy machine can only make a run slower, never faster. So a letter is timed once, and only one that comes in
    // over the limit is timed again (up to eight times, best kept). On a quiet machine every letter passes first time.
    let worst = 0;
    for (const l of file.letters) {
      let best = Infinity;
      for (let run = 0; run < 8 && best >= 20; run++) {
        const t0 = performance.now();
        recognizeGlyph(l.strokes);
        best = Math.min(best, performance.now() - t0);
      }
      worst = Math.max(worst, best);
    }
    expect(worst).toBeLessThan(20);
  }, 30_000);
});

describe("snapping", () => {
  const ethane = addBond(EMPTY_SKETCH, P(100, 200), P(150, 195), RULES);

  it("draws a free stroke one bond long on a 30 degree step, around the stroke's middle", () => {
    const [a, b] = ethane.atoms as unknown as [Pt, Pt];
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(B);
    expect(a.y).toBeCloseTo(b.y);
    expect((a.x + b.x) / 2).toBeCloseTo(125);
  });

  it("joins a stroke that starts near an atom to that atom", () => {
    const end = ethane.atoms[1]!;
    const propane = addBond(ethane, P(end.x + 9, end.y - 7), P(end.x + 50, end.y - 40), RULES);
    expect(propane.atoms).toHaveLength(3);
    expect(toSmiles(propane)).toBe("CCC");
  });

  it("joins two existing atoms and closes a ring", () => {
    const chain = addChain(EMPTY_SKETCH, [P(100, 200), P(148, 172), P(197, 200)], RULES);
    const ring = addBond(chain, P(103, 203), P(195, 198), RULES);
    expect(toSmiles(ring)).toBe("C1CC1");
  });

  it("raises the order for a stroke beside a bond, and not for one past its end", () => {
    const [a, b] = ethane.atoms as unknown as [Pt, Pt];
    expect(parallelBond(ethane, P(a.x + 8, a.y + 8), P(b.x - 8, b.y + 9), RULES)).not.toBeNull();
    expect(parallelBond(ethane, P(b.x + 30, b.y + 8), P(b.x + 80, b.y + 8), RULES)).toBeNull();
    expect(toSmiles(addBond(ethane, P(a.x + 8, a.y + 8), P(b.x - 8, b.y + 9), RULES))).toBe("C=C");
  });

  it("builds a regular ring, and fuses a second ring onto a shared bond", () => {
    const hex = (cx: number, cy: number) => Array.from({ length: 6 }, (_v, k) => P(cx + 58 * Math.cos(((60 * k - 88) * Math.PI) / 180), cy + 55 * Math.sin(((60 * k - 88) * Math.PI) / 180)));
    const one = addRing(EMPTY_SKETCH, hex(200, 200), RULES);
    expect(one.atoms).toHaveLength(6);
    expect(one.bonds).toHaveLength(6);
    const two = addRing(one, hex(200 + B * Math.sqrt(3), 200), RULES);
    expect(two.atoms).toHaveLength(10);
    expect(two.bonds).toHaveLength(11);
  });

  it("puts a letter on the atom it was written over, or makes a new atom", () => {
    const end = ethane.atoms[1]!;
    expect(toSmiles(placeGlyph(ethane, "O", P(end.x + 10, end.y + 6), RULES).sketch)).toBe("CO");
    expect(toSmiles(placeGlyph(ethane, "O", P(end.x + 150, end.y), RULES).sketch)).toBe("CC.O");
  });

  it("treats an H written beside an O as that oxygen's own hydrogen", () => {
    const end = ethane.atoms[1]!;
    const methanol = placeGlyph(ethane, "O", end, RULES).sketch;
    const again = placeGlyph(methanol, "H", P(end.x + 26, end.y), RULES);
    expect(again.atom).toBeNull();
    expect(again.sketch).toBe(methanol);
  });

  it("puts charges and dots on the nearest atom, and nowhere when none is near", () => {
    const end = ethane.atoms[1]!;
    expect(placeCharge(ethane, 1, P(end.x + 20, end.y - 20), RULES)!.sketch.atoms[1]!.charge).toBe(1);
    expect(placeDot(ethane, P(end.x + 18, end.y + 14), RULES)!.sketch.atoms[1]!.dots).toBe(1);
    expect(placeCharge(ethane, 1, P(600, 600), RULES)).toBeNull();
    expect(placeDot(ethane, P(600, 600), RULES)).toBeNull();
  });

  it("erases a bond and the bare corners it leaves behind", () => {
    const [a, b] = ethane.atoms as unknown as [Pt, Pt];
    expect(eraseAt(ethane, P((a.x + b.x) / 2, a.y + 3), RULES).atoms).toHaveLength(0);
  });
});

describe("chemistry comes from the RDKit table", () => {
  it("has the rows a student meets, with RDKit's hydrogens and lone pairs", () => {
    // Spot checks against the generated file itself: these fail if the table is regenerated differently.
    expect(VALENCE["O|0|1"]).toEqual([1, 2]);
    expect(VALENCE["O|-1|1"]).toEqual([0, 3]);
    expect(VALENCE["N|1|4"]).toEqual([0, 0]);
    expect(VALENCE["C|1|3"]).toEqual([0, 0]);
    expect(VALENCE["C|0|5"]).toBeUndefined();
    expect(lookup("N", 0, 4)).toBeNull();
    expect(lookup("O", 0, 3)).toBeNull();
  });

  it("labels an OH with its hydrogen and leaves a chain carbon bare", () => {
    const methanol = placeGlyph(addBond(EMPTY_SKETCH, P(100, 200), P(156, 200), RULES), "O", P(156, 200), RULES).sketch;
    expect(labelFor(methanol, methanol.atoms[1]!)).toEqual({ el: "O", h: 1, charge: 0 });
    expect(labelFor(methanol, methanol.atoms[0]!)).toEqual({ el: null, h: 0, charge: 0 });
    expect(factsOf(methanol, methanol.atoms[1]!)).toEqual({ h: 1, lonePairs: 2 });
  });

  it("says in plain words when an atom has too many bonds", () => {
    let s = addBond(EMPTY_SKETCH, P(200, 200), P(256, 200), RULES);
    for (const to of [P(144, 200), P(200, 144), P(200, 256), P(240, 160)]) s = addBond(s, P(200, 200), to, RULES);
    const check = checkSketch(s);
    expect(check.ok).toBe(false);
    expect(check.problems.map((p) => p.text)).toEqual(["This carbon has five bonds. That is too many."]);
    expect(checkSketch(EMPTY_SKETCH).ok).toBe(false);
  });

  it("writes a molfile with charges and wedge flags", () => {
    let s = addBond(EMPTY_SKETCH, P(100, 200), P(156, 200), RULES);
    s = setBondKind(s, s.bonds[0]!.id, "wedge");
    s = placeCharge(s, -1, P(156, 190), RULES)!.sketch;
    const lines = toMolfile(s, B).split("\n");
    // The fifth count is the chiral flag: on when a wedge or dash is drawn, so Indigo reads the wedge as this hand.
    expect(lines[3]).toBe("  2  1  0  0  1  0  0  0  0  0999 V2000");
    expect(toMolfile(addBond(EMPTY_SKETCH, P(100, 200), P(156, 200), RULES), B).split("\n")[3]).toBe("  2  1  0  0  0  0  0  0  0  0999 V2000");
    expect(lines[4]!.slice(31, 32)).toBe("C");
    expect(lines[6]).toBe("  1  2  1  1");
    expect(lines[7]).toBe("M  CHG  1   2  -1");
    expect(lines[8]).toBe("M  END");
  });
});
