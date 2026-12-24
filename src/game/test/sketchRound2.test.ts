/**
 * The sketch pad, fix round 2 (22 Dec 2026): one block of tests per gap the
 * round 2 review found. Chemistry answers are pinned to RDKit through
 * sketchMolecules.generated.json (scripts/check_sketch_molecules.py checks the
 * hand at every wedge and the side of every double bond, on built drawings
 * and on 4,000 random ones); nothing chemical is typed here from memory.
 *
 * Strokes come from the second hand model (sketchReplay.ts, secondHand) and
 * from shapes the review described, not from the hand that drew the fixture
 * file.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { checkSketch, describeArrow, fourDifferentGroups, toSmiles, unreadSides, unreadWedges } from "../sandbox/sketch/chem";
import { classifyStroke } from "../sandbox/sketch/classify";
import { isPlus, recognizeGlyph } from "../sandbox/sketch/glyphs";
import { addArrow, addBond, addChain, eraseUnder, setBondKind, setElement, turnBond } from "../sandbox/sketch/graph";
import { answer, dismiss, EMPTY_SESSION, flush, hatchRow, penUp, pickElement, undoSnap, type Session } from "../sandbox/sketch/session";
import { EMPTY_SKETCH, RULES, type Pt, type Sketch } from "../sandbox/sketch/types";
import { randomDrawings, secondHand, stereoCases } from "./sketchReplay";

const B = RULES.bond;
const P = (x: number, y: number): Pt => ({ x, y });
const pinned: Record<string, { smiles: string; inchi: string }> = JSON.parse(readFileSync(fileURLToPath(new URL("./sketchMolecules.generated.json", import.meta.url)), "utf8"));

/** A straight stroke from a to b, 21 points, 8 ms apart. */
const line = (a: Pt, b: Pt, t0 = 0): Pt[] => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, y: a.y + ((b.y - a.y) * i) / 20, t: t0 + i * 8 }));

/** Answer every waiting question: lone pairs "Not now", anything else its first choice. */
function settle(s0: Session): Session {
  let s = s0;
  while (s.questions.length > 0) s = answer(s, s.questions[0]!.kind === "lonePairs" ? "hide" : s.questions[0]!.choices[0]!.id, RULES);
  return s;
}

const cases = new Map(stereoCases().map((d) => [d.name, d.sketch]));
const drawing = (name: string): Sketch => cases.get(name)!;

/** A four-carbon zig-zag as one stroke: atoms at (100,228) (148.5,200) (197,228) (245.5,200) (294,228). */
const chain = (): Session => penUp(EMPTY_SESSION, [P(100, 228), P(148.5, 200), P(197, 228), P(245.5, 200), P(294, 228)].flatMap((p, i, all) => (i === 0 ? [] : line(all[i - 1]!, p, i * 200).slice(i === 1 ? 0 : 1))), 900, RULES);

describe("chemistry 1: a hand is written only where four groups differ", () => {
  it("writes no @ on isopropanol or isobutane, and says the wedge was not read", () => {
    for (const name of ["isopropanol, OH on a wedge", "isobutane, one methyl on a wedge"]) {
      const s = drawing(name);
      expect(toSmiles(s), name).not.toContain("@");
      expect(unreadWedges(s), name).toHaveLength(1);
      expect(checkSketch(s).ok).toBe(true);
    }
    // RDKit's own reading of both, from the checked file.
    expect(pinned["isopropanol, OH on a wedge"]!.inchi).toBe("InChI=1S/C3H8O/c1-3(2)4/h3-4H,1-2H3");
    expect(pinned["isobutane, one methyl on a wedge"]!.inchi).toBe("InChI=1S/C4H10/c1-4(2)3/h4H,1-3H3");
  });

  it("still writes the hand on 2-butanol and on a carbon with H, CH3, F and Cl", () => {
    for (const name of ["2-butanol, OH on a wedge", "1-chloro-1-fluoroethane, F on a wedge"]) {
      const s = drawing(name);
      expect(toSmiles(s), name).toContain("@");
      expect(unreadWedges(s), name).toEqual([]);
      expect(pinned[name]!.inchi, name).toContain("/t");
    }
  });

  it("counts a hydrogen drawn as its own atom the same as an unwritten one", () => {
    // CH(H)(CH3)(OH): one hydrogen drawn, one not. Two of the four groups are hydrogens.
    const c = P(300, 300);
    let s = addBond(addBond(addBond(EMPTY_SKETCH, c, P(300 - B, 300), RULES), c, P(300 + B, 300), RULES), c, P(300, 300 - B), RULES, "wedge");
    s = setElement(setElement(s, s.atoms[2]!.id, "O"), s.atoms[3]!.id, "H");
    expect(fourDifferentGroups(s, s.atoms[0]!)).toBe(false);
    expect(toSmiles(s)).not.toContain("@");
  });

  it("matches the RDKit-checked string for every hand-picked stereo drawing", () => {
    for (const [name, s] of cases) expect(toSmiles(s), name).toBe(pinned[name]!.smiles);
  });

  it("never writes @ on an atom with two groups the same, in 4,000 random drawings", () => {
    let tagged = 0;
    for (const d of randomDrawings()) {
      if (!checkSketch(d.sketch).ok) continue;
      const smiles = toSmiles(d.sketch);
      const hands = smiles.match(/@+/g)?.length ?? 0;
      tagged += hands;
      const centres = d.sketch.atoms.filter((a) => fourDifferentGroups(d.sketch, a)).length;
      expect(hands, `${d.name} ${smiles}`).toBeLessThanOrEqual(centres);
    }
    // The same drawings go to RDKit in scripts/check_sketch_molecules.py, which checks every one of these hands.
    expect(tagged).toBeGreaterThan(200);
  }, 30_000);
});

describe("chemistry 2: cis and trans are in the SMILES", () => {
  it("writes trans and cis 2-butene differently, and RDKit reads each as drawn", () => {
    expect(toSmiles(drawing("trans-2-butene"))).toBe("C/C=C/C");
    expect(toSmiles(drawing("cis-2-butene"))).toBe("C/C=C\\C");
    expect(toSmiles(drawing("cis-2-butene, drawn downward"))).toBe("C/C=C\\C");
    // InChI from RDKit: the /b layer is + for trans (E) and - for cis (Z).
    expect(pinned["trans-2-butene"]!.inchi).toBe("InChI=1S/C4H8/c1-3-4-2/h3-4H,1-2H3/b4-3+");
    expect(pinned["cis-2-butene"]!.inchi).toBe("InChI=1S/C4H8/c1-3-4-2/h3-4H,1-2H3/b4-3-");
    expect(pinned["cis-2-butene, drawn downward"]!.inchi).toBe(pinned["cis-2-butene"]!.inchi);
  });

  it("marks both double bonds of a diene, and none on propene", () => {
    expect(toSmiles(drawing("hexa-2,4-diene, both trans"))).toBe("C/C=C/C=C/C");
    expect(pinned["hexa-2,4-diene, both trans"]!.inchi).toContain("/b5-3+,6-4+");
    expect(toSmiles(drawing("propene"))).toBe("C=CC");
    expect(unreadSides(drawing("propene"))).toBe(0);
  });

  it("says so when a double bond has a side the SMILES cannot carry", () => {
    // 2-butene with one methyl drawn in line with the double bond: the drawing does not say cis or trans.
    const c = P(300, 300);
    let s = addChain(EMPTY_SKETCH, [P(300 - B, 300), c, P(300 + B, 300), P(300 + B + B * Math.cos(Math.PI / 3), 300 - B * Math.sin(Math.PI / 3))], RULES);
    s = setBondKind(s, s.bonds[1]!.id, "double");
    expect(toSmiles(s)).not.toMatch(/[/\\]/);
    expect(unreadSides(s)).toBe(1);
  });
});

describe("gap 3: a short flat or upright bond does not wait", () => {
  it("snaps the review's three strokes at once", () => {
    for (const [from, to] of [[P(100, 200), P(136, 201)], [P(100, 200), P(101, 164)]] as const) {
      const s = penUp(EMPTY_SESSION, line(from, to), 160, RULES);
      expect(s.sketch.bonds).toHaveLength(1);
      expect(s.pending).toHaveLength(0);
    }
    const base = penUp(EMPTY_SESSION, line(P(200, 250), P(256, 250)), 160, RULES);
    const end = base.sketch.atoms[1]!;
    const off = penUp(base, line(P(end.x + 1, end.y), P(end.x + 43, end.y + 1), 3000), 3160, RULES);
    expect(toSmiles(off.sketch)).toBe("CCC");
    expect(off.last?.label).toBe("Bond");
  });

  it("gives the raw stroke back from a bond that was snapped at once", () => {
    const stroke = line(P(100, 200), P(136, 201));
    const back = undoSnap(penUp(EMPTY_SESSION, stroke, 160, RULES));
    expect(back.sketch.bonds).toHaveLength(0);
    expect(back.ink[0]!.points).toEqual(stroke);
  });

  it("turns two quick short strokes side by side into a double bond, not a letter", () => {
    let s = penUp(EMPTY_SESSION, line(P(100, 200), P(140, 200)), 160, RULES);
    s = penUp(s, line(P(104, 208, ), P(136, 208), 300), 460, RULES);
    s = settle(flush(s, RULES));
    expect(toSmiles(s.sketch)).toBe("C=C");
    expect(s.ink).toHaveLength(0);
  });
});

describe("gap 4: a short curved arrow is never a silent bond", () => {
  const outcome = (points: Pt[], from: Session = EMPTY_SESSION): string => {
    const s = flush(penUp(from, points, 2000, RULES), RULES);
    if (s.questions.some((q) => q.kind === "bondOrArrow")) return "asked";
    if (s.sketch.arrows.length > from.sketch.arrows.length) return "arrow";
    const made = s.sketch.bonds.length - from.sketch.bonds.length;
    const raised = s.sketch.bonds.some((b) => b.order > 1);
    return raised ? "double bond" : made === 1 ? "bond" : made > 1 ? "chain" : "ink";
  };
  /** Arcs whose ends are `across` bond lengths apart, turning through `sweep` degrees, drawn by the review's kind of hand. */
  const tally = (across: number, sweep: number, seed: number, count = 100) => {
    const hand = secondHand(seed);
    const got: Record<string, number> = {};
    const radius = (across * B) / (2 * Math.sin((sweep * Math.PI) / 360));
    for (let i = 0; i < count; i++) {
      const o = outcome(hand.stroke(hand.arc(P(300, 300), radius, hand.rnd() * 360, hand.rnd() < 0.5 ? sweep : -sweep), 0, 1.2, 0.4));
      got[o] = (got[o] ?? 0) + 1;
    }
    return got;
  };

  it("reads arcs of 60 degrees and more as an arrow or a question at every size", () => {
    let seed = 500;
    for (const across of [0.7, 1, 1.5, 2.5])
      for (const sweep of [60, 75, 90, 120]) {
        const got = tally(across, sweep, seed++);
        const silent = (got.bond ?? 0) + (got.chain ?? 0) + (got["double bond"] ?? 0);
        expect(silent, `${across} bond lengths, ${sweep} degrees: ${JSON.stringify(got)}`).toBeLessThanOrEqual(2);
      }
  }, 30_000);

  it("asks about most 40 and 50 degree arcs too", () => {
    for (const [across, sweep, least] of [[1, 50, 80], [1.5, 40, 70], [1.5, 50, 92]] as const) {
      const got = tally(across, sweep, 600 + sweep);
      expect((got.asked ?? 0) + (got.arrow ?? 0), `${across} bond lengths, ${sweep} degrees: ${JSON.stringify(got)}`).toBeGreaterThanOrEqual(least);
    }
  }, 30_000);

  it("does not turn an arc drawn over a bond into its second line", () => {
    // The commonest mechanism arrow: from one atom of a bond over to the other, a quarter circle one bond long.
    const base = penUp(EMPTY_SESSION, line(P(272, 300), P(328, 300)), 160, RULES);
    const hand = secondHand(77);
    const radius = B / (2 * Math.sin(Math.PI / 4));
    const tallyOver: Record<string, number> = {};
    for (let i = 0; i < 40; i++) {
      const pts = hand.stroke(hand.arc(P(300, 288 + radius * Math.cos(Math.PI / 4)), radius, -135, 90), 3000, 1, 0.4);
      const o = outcome(pts, base);
      tallyOver[o] = (tallyOver[o] ?? 0) + 1;
    }
    expect(tallyOver["double bond"] ?? 0, JSON.stringify(tallyOver)).toBe(0);
    expect(tallyOver.bond ?? 0, JSON.stringify(tallyOver)).toBe(0);
  });

  it("still reads a wobbly straight stroke as a bond without asking", () => {
    const hand = secondHand(91);
    let asked = 0;
    let bonds = 0;
    for (let i = 0; i < 400; i++) {
      const len = B * (0.9 + (i % 4) * 0.6);
      const deg = hand.rnd() * 360;
      const o = outcome(hand.stroke([P(300, 300), hand.polar(P(300, 300), deg, len)], 0, 1 + hand.rnd() * 1.5));
      if (o === "asked") asked++;
      if (o === "bond") bonds++;
    }
    expect(asked).toBeLessThanOrEqual(8);
    expect(bonds).toBeGreaterThanOrEqual(390);
  });
});

describe("gap 5: the Undo chip stays beside a question", () => {
  /** A nitrogen with three bonds, then a fourth drawn as a stroke. */
  const fourth = (): Session => {
    let s = EMPTY_SESSION;
    const c = P(300, 300);
    for (const [i, deg] of [-90, 30, 150].entries()) s = penUp(s, line(c, P(c.x + B * Math.cos((deg * Math.PI) / 180), c.y + B * Math.sin((deg * Math.PI) / 180)), i * 2000), i * 2000 + 160, RULES);
    s = settle(pickElement(s, s.sketch.atoms[0]!.id, "N"));
    return penUp(s, line(c, P(c.x - B, c.y - 3), 8000), 8160, RULES);
  };

  it("offers the chip and the + question together after the fourth bond on a nitrogen", () => {
    const s = fourth();
    expect(s.questions[0]?.kind).toBe("plusCharge");
    expect(s.last?.label).toBe("Bond");
    const back = undoSnap(s);
    expect(back.sketch.bonds).toHaveLength(3);
    expect(back.questions).toHaveLength(0);
    expect(back.ink).toHaveLength(1);
  });

  it("keeps the chip after the question is answered, and the chip then takes the bond and the charge away", () => {
    const s = answer(fourth(), "plus", RULES);
    expect(s.sketch.atoms[0]!.charge).toBe(1);
    expect(s.last?.label).toBe("Bond");
    const back = undoSnap(s);
    expect(back.sketch.bonds).toHaveLength(3);
    expect(back.sketch.atoms[0]!.charge).toBe(0);
  });
});

describe("gap 6: hatch marks are a dash bond, not a letter", () => {
  /** Five short flat marks going up from `from`, each a little wider than the last, 180 ms apart. */
  const hatch = (s0: Session, from: Pt, t0: number): Session => {
    let s = s0;
    for (let i = 1; i <= 5; i++) {
      const y = from.y - i * 10;
      const t = t0 + i * 180;
      s = penUp(s, line(P(from.x - 1 - i * 1.2, y), P(from.x + 1 + i * 1.2, y), t).filter((_p, k) => k % 3 === 0), t + 60, RULES);
    }
    return settle(flush(s, RULES));
  };

  it("reads five hatch marks above a carbon as a dash bond from that carbon", () => {
    const base = penUp(EMPTY_SESSION, [...line(P(150, 228), P(200, 200)), ...line(P(200, 200), P(250, 228), 200).slice(1)], 400, RULES);
    const middle = base.sketch.atoms[1]!;
    const s = hatch(base, middle, 3000);
    expect(s.ink).toHaveLength(0);
    expect(s.sketch.atoms.map((a) => a.el)).toEqual(["C", "C", "C", "C"]);
    expect(s.sketch.atoms.every((a) => a.dots === 0 && a.charge === 0)).toBe(true);
    const dash = s.sketch.bonds.find((b) => b.stereo === "dash")!;
    expect(dash.a).toBe(middle.id);
    expect(toSmiles(s.sketch)).toBe(pinned["isobutane, one methyl on a wedge"]!.smiles);
    expect(s.last?.label).toBe("Dash bond");
  });

  it("reads the same marks drawn slowly, two seconds apart, each one read on its own first", () => {
    const base = penUp(EMPTY_SESSION, [...line(P(150, 228), P(200, 200)), ...line(P(200, 200), P(250, 228), 200).slice(1)], 400, RULES);
    const middle = base.sketch.atoms[1]!;
    let s = base;
    for (let i = 1; i <= 5; i++) {
      const y = middle.y - i * 10;
      const t = 3000 + i * 2000;
      // The pause has long passed: whatever was waiting is read before the next mark lands.
      s = flush(s, RULES);
      s = penUp(s, line(P(middle.x - 1 - i * 1.2, y), P(middle.x + 1 + i * 1.2, y), t).filter((_p, k) => k % 3 === 0), t + 60, RULES);
    }
    s = settle(flush(s, RULES));
    expect(s.ink).toHaveLength(0);
    expect(s.sketch.atoms.every((a) => a.dots === 0 && a.charge === 0 && a.el === "C")).toBe(true);
    expect(s.sketch.bonds.filter((b) => b.stereo === "dash")).toHaveLength(1);
    expect(s.sketch.bonds).toHaveLength(3);
    // One tap on the chip gives all five marks back as ink and the drawing as it was.
    const back = undoSnap(s);
    expect(back.sketch.bonds).toHaveLength(2);
    expect(back.ink).toHaveLength(5);
  });

  it("does not call a triple bond's three lines, or two marks, a row of hatch marks", () => {
    const stroke = (points: Pt[], id: number) => ({ id, points });
    const triple = [0, 1, 2].map((i) => stroke(line(P(100, 200 + i * 7), P(125, 200 + i * 7)), i));
    expect(hatchRow(triple, RULES)).toBeNull();
    expect(hatchRow(triple.slice(0, 2), RULES)).toBeNull();
    const marks = [1, 2, 3, 4].map((i) => stroke(line(P(100 - i * 1.5, 200 - i * 10), P(100 + i * 1.5, 200 - i * 10)), i));
    expect(hatchRow(marks, RULES)).not.toBeNull();
  });
});

describe("gap 8: scratch-out", () => {
  /** A scribble of `passes` passes across the middle of the chain's third bond: `along` px along it, `across` px to each side. */
  const scribble = (hand: ReturnType<typeof secondHand>, passes: number, along: number, across: number): Pt[] => {
    const mid = P((197 + 245.5) / 2, 214);
    const ux = 48.5 / B;
    const uy = -28 / B;
    const corners: Pt[] = [];
    for (let i = 0; i <= passes; i++) {
      const al = -along / 2 + (along * i) / passes;
      const ac = i % 2 === 0 ? -across : across;
      corners.push(P(mid.x + ux * al - uy * ac, mid.y + uy * al + ux * ac));
    }
    return hand.stroke(corners, 5000, 0.4, 0.4);
  };

  it("takes one bond and only that bond, from a tight scribble to a wide one, four passes or eight", () => {
    const hand = secondHand(31);
    let clean = 0;
    let more = 0;
    let doubled = 0;
    let total = 0;
    for (const across of [10, 14, 18, 24, 30])
      for (const along of [24, 34])
        for (const passes of [4, 6, 8])
          for (let r = 0; r < 10; r++) {
            total++;
            const s = flush(penUp(chain(), scribble(hand, passes, along, across), 6000, RULES), RULES);
            if (s.sketch.bonds.some((b) => b.order > 1)) doubled++;
            else if (s.sketch.bonds.length === 3) clean++;
            else if (s.sketch.bonds.length < 3) more++;
          }
    expect(more).toBe(0);
    expect(doubled).toBe(0);
    expect(clean / total).toBeGreaterThan(0.95);
  }, 30_000);

  it("is a scribble at 22 by 24 pixels, the size the review's browser run read as a double bond", () => {
    const hand = secondHand(32);
    for (let r = 0; r < 20; r++) expect(classifyStroke(scribble(hand, 7, 22, 12), RULES).kind).toBe("scratch");
  });

  it("leaves a zig-zag chain and a one-stroke N alone", () => {
    const hand = secondHand(33);
    const zig = hand.stroke([P(100, 228), P(148.5, 200), P(197, 228), P(245.5, 200), P(294, 228), P(342.5, 200)]);
    expect(classifyStroke(zig, RULES).kind).toBe("chain");
    const n = hand.fine([P(300, 326), P(301, 300), P(316, 326), P(317, 300)]);
    expect(classifyStroke(n, RULES).kind).not.toBe("scratch");
  });

  it("erases only what lies inside the scribble's own box", () => {
    const s = chain().sketch;
    // A box over the middle of the third bond that also reaches both of its atoms: the neighbours' middles are outside it.
    const box: Pt[] = [];
    for (let x = 195; x <= 248; x += 4) for (let y = 198; y <= 230; y += 4) box.push(P(x, y));
    const wiped = eraseUnder(s, box, RULES);
    expect(wiped.bonds).toHaveLength(3);
    expect(wiped.atoms).toHaveLength(5);
  });
});

describe("gap 9: the + question comes back when it was dropped unanswered", () => {
  it("asks again after S, then I, then S", () => {
    let s = EMPTY_SESSION;
    const c = P(300, 260);
    for (const [i, deg] of [-90, 30, 150].entries()) s = penUp(s, line(c, P(c.x + B * Math.cos((deg * Math.PI) / 180), c.y + B * Math.sin((deg * Math.PI) / 180)), i * 2000), i * 2000 + 160, RULES);
    const centre = s.sketch.atoms[0]!.id;
    const plus = (t: Session) => t.questions.filter((q) => q.kind === "plusCharge");
    s = pickElement(s, centre, "S");
    expect(plus(s)).toHaveLength(1);
    s = pickElement(s, centre, "I");
    expect(plus(s)).toHaveLength(0);
    s = pickElement(s, centre, "S");
    expect(plus(s)).toHaveLength(1);
    s = pickElement(s, centre, "O");
    expect(plus(s)).toHaveLength(1);
    expect(plus(s)[0]!.text).toBe("This oxygen has three bonds. Give it a + charge?");
  });

  it("does not ask again once it was answered or closed", () => {
    let s = EMPTY_SESSION;
    const c = P(300, 260);
    for (const [i, deg] of [-90, 30, 150].entries()) s = penUp(s, line(c, P(c.x + B * Math.cos((deg * Math.PI) / 180), c.y + B * Math.sin((deg * Math.PI) / 180)), i * 2000), i * 2000 + 160, RULES);
    const centre = s.sketch.atoms[0]!.id;
    s = pickElement(s, centre, "O");
    while (s.questions.length > 0) s = dismiss(s);
    s = pickElement(pickElement(s, centre, "N"), centre, "O");
    expect(s.questions.filter((q) => q.kind === "plusCharge")).toHaveLength(0);
  });
});

describe("gap 10: letters that used to be misread in silence", () => {
  const hand = secondHand(55);
  const at = (o: Pt, size: number, shape: readonly (readonly [number, number])[], t0: number) => hand.fine(shape.map(([x, y]) => P(o.x + x * size, o.y + y * size)), t0);

  it("does not read the bar and first upright of an H as a plus sign", () => {
    for (const size of [18, 24, 30]) {
      const bar = at(P(300, 300), size, [[0, 0.6], [0.65, 0.58]], 0);
      const upright = at(P(300, 300), size, [[0.02, 0], [0, 1]], 300);
      expect(isPlus([bar, upright]), `${size}px`).toBe(false);
    }
    // A real plus still is one, drawn either stroke first and a little tilted.
    expect(isPlus([at(P(300, 300), 20, [[0, 0.5], [1, 0.5]], 0), at(P(300, 300), 20, [[0.5, 0], [0.5, 1]], 300)])).toBe(true);
    expect(isPlus([at(P(300, 300), 20, [[0.26, 0], [0.34, 0.62]], 0), at(P(300, 300), 20, [[0, 0.36], [0.6, 0.26]], 300)])).toBe(true);
  });

  it("reads an H written bar first beside an atom as H, with no + on the carbon", () => {
    const base = penUp(EMPTY_SESSION, line(P(200, 250), P(256, 250)), 160, RULES);
    const end = base.sketch.atoms[1]!;
    for (const size of [20, 26, 32]) {
      const o = P(end.x - size * 0.3, end.y - size / 2);
      let s = base;
      const strokes: (readonly (readonly [number, number])[])[] = [[[0, 0.6], [0.65, 0.58]], [[0.02, 0], [0, 1]], [[0.65, 0], [0.63, 1]]];
      strokes.forEach((shape, i) => {
        s = penUp(s, at(o, size, shape, 3000 + i * 300), 3000 + i * 300 + 150, RULES);
      });
      s = settle(flush(s, RULES));
      expect(s.sketch.atoms.every((a) => a.charge === 0), `${size}px`).toBe(true);
      expect(s.sketch.atoms.find((a) => a.id === end.id)!.el, `${size}px`).toBe("H");
    }
  });

  it("reads a Cl whose l touches the C as Cl, never O", () => {
    for (const size of [18, 24, 30]) {
      const c = Array.from({ length: 15 }, (_v, i) => {
        const a = ((-45 - (270 * i) / 14) * Math.PI) / 180;
        return [0.32 + 0.32 * Math.cos(a), 0.58 + 0.42 * Math.sin(a)] as const;
      });
      const guess = recognizeGlyph([at(P(300, 300), size, c, 0), at(P(300, 300), size, [[0.7, 0], [0.7, 1]], 400)]);
      expect(guess.name, `${size}px`).toBe("Cl");
    }
  });

  it("never reads one stroke as Cl or Br, or three strokes as S", () => {
    const loop = Array.from({ length: 21 }, (_v, i) => [0.4 + 0.36 * Math.cos(((-95 + 320 * (i / 20)) * Math.PI) / 180), 0.52 + 0.48 * Math.sin(((-95 + 320 * (i / 20)) * Math.PI) / 180)] as const);
    for (const size of [18, 25, 32]) expect(["Cl", "Br"]).not.toContain(recognizeGlyph([at(P(300, 300), size, loop, 0)]).name);
    const b = at(P(300, 300), 18, [[0, 1], [0, 0], [0.36, 0.06], [0.4, 0.3], [0.04, 0.48], [0.46, 0.6], [0.5, 0.9], [0, 1]], 0);
    const stem = at(P(300, 300), 18, [[0.7, 0.55], [0.7, 1]], 400);
    const hook = at(P(300, 300), 18, [[0.7, 0.7], [0.82, 0.56], [0.98, 0.58]], 700);
    expect(recognizeGlyph([b, stem, hook]).name).not.toBe("S");
  });
});

describe("gap 14: Move turns a bond in the middle of a chain", () => {
  it("swings the grabbed side round the bond's other atom on a 30 degree step, keeping every bond its length", () => {
    const s = chain().sketch;
    const bond = s.bonds[1]!;
    const pivot = s.atoms.find((a) => a.id === bond.a)!;
    const grabbed = s.atoms.find((a) => a.id === bond.b)!;
    // Drag the grabbed end to straight below the pivot.
    const turned = turnBond(s, bond.id, grabbed.id, P(pivot.x + 2, pivot.y + 60), RULES);
    const now = turned.atoms.find((a) => a.id === grabbed.id)!;
    expect(now.x).toBeCloseTo(pivot.x, 3);
    expect(now.y).toBeCloseTo(pivot.y + B, 3);
    // The first two atoms stay; the three on the grabbed side all moved.
    expect(turned.atoms.filter((a, i) => a.x === s.atoms[i]!.x && a.y === s.atoms[i]!.y)).toHaveLength(2);
    for (const b of turned.bonds) {
      const p = turned.atoms.find((a) => a.id === b.a)!;
      const q = turned.atoms.find((a) => a.id === b.b)!;
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeCloseTo(B, 3);
    }
    expect(toSmiles(turned)).toBe(toSmiles(s));
  });

  it("refuses to turn a ring bond, or to land one atom on another", () => {
    let ring = EMPTY_SKETCH;
    const six = Array.from({ length: 6 }, (_v, k) => P(300 + B * Math.cos((k * Math.PI) / 3), 300 + B * Math.sin((k * Math.PI) / 3)));
    ring = addChain(ring, [...six, six[0]!], RULES);
    expect(turnBond(ring, ring.bonds[0]!.id, ring.bonds[0]!.b, P(500, 500), RULES)).toBe(ring);
    const s = chain().sketch;
    const bond = s.bonds[1]!;
    const first = s.atoms[0]!;
    expect(turnBond(s, bond.id, bond.b, first, RULES)).toBe(s);
  });
});

describe("small things", () => {
  it("writes benzene the way students see it written", () => {
    expect(pinned["benzene, ring and three double bonds #1"]!.smiles).toBe("C1=CC=CC=C1");
  });

  it("says which carbon an arrow points at when there are several", () => {
    // C-C-O, arrow from the oxygen to the carbon it is bonded to.
    let s = addChain(EMPTY_SKETCH, [P(200, 300), P(200 + B, 300), P(200 + 2 * B, 300)], RULES);
    s = setElement(s, s.atoms[2]!.id, "O");
    const o = s.atoms[2]!;
    const c = s.atoms[1]!;
    s = addArrow(s, { from: P(o.x, o.y - 6), to: P(c.x, c.y - 6), ctrl: P((o.x + c.x) / 2, o.y - 40) }, RULES);
    expect(describeArrow(s, s.arrows[0]!, 1).text).toBe("Arrow 1 runs from the oxygen to the carbon next to it.");
  });
});
