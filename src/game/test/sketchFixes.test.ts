/**
 * The sketch pad, fix round 1 (22 Dec 2026): one block of tests per gap the
 * round 1 review found. Chemistry answers are pinned to RDKit through
 * sketchMolecules.generated.json (scripts/check_sketch_molecules.py) and the
 * valence table (scripts/gen_sketch_valence.py); nothing chemical is typed here
 * from memory.
 *
 * The strokes come from a second hand model (sketchReplay.ts, secondHand), not
 * the one that drew the fixture file.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { checkSketch, describeArrow, labelFor, lookup, toSmiles, unreadWedges } from "../sandbox/sketch/chem";
import { classifyStroke } from "../sandbox/sketch/classify";
import { addArrow, addRing, dragAtom, eraseAt, placeDot, placeGlyph, setBondKind, setElement } from "../sandbox/sketch/graph";
import { answer, canRedo, clearDots, EMPTY_SESSION, flush, inkAt, moveAtom, penUp, pickElement, redo, reread, undo, undoSnap, type Session } from "../sandbox/sketch/session";
import { EMPTY_SKETCH, RULES, type Pt, type Sketch } from "../sandbox/sketch/types";
import { VALENCE } from "../sandbox/sketch/valence.generated";
import { matchSmiles } from "../sandbox/smilesMatch";
import { lacticAcid, secondHand, SECOND_HAND_LETTERS, stereoDrawings } from "./sketchReplay";

const B = RULES.bond;
const P = (x: number, y: number): Pt => ({ x, y });
const pinned: Record<string, { smiles: string; inchi: string }> = JSON.parse(readFileSync(fileURLToPath(new URL("./sketchMolecules.generated.json", import.meta.url)), "utf8"));

/** A straight stroke from a to b, 21 points, 8 ms apart. */
const line = (a: Pt, b: Pt, t0 = 0): Pt[] => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, y: a.y + ((b.y - a.y) * i) / 20, t: t0 + i * 8 }));

/** A closed circle drawn in one stroke. */
const circle = (c: Pt, r: number, t0 = 0): Pt[] => Array.from({ length: 41 }, (_v, i) => ({ x: c.x + r * Math.cos((i * Math.PI) / 20), y: c.y + r * Math.sin((i * Math.PI) / 20), t: t0 + i * 8 }));

/** Answer every waiting question: lone pairs "Not now", anything else its first choice. */
function settle(s0: Session): Session {
  let s = s0;
  while (s.questions.length > 0) s = answer(s, s.questions[0]!.kind === "lonePairs" ? "hide" : s.questions[0]!.choices[0]!.id, RULES);
  return s;
}

/** Bonds from one centre out to `n` directions, drawn as strokes. The centre is the first atom. */
function star(n: number): Session {
  let s = EMPTY_SESSION;
  const c = P(300, 300);
  for (let i = 0; i < n; i++) s = penUp(s, line(c, P(c.x + B * Math.cos((i * 2 * Math.PI) / Math.max(n, 3)), c.y + B * Math.sin((i * 2 * Math.PI) / Math.max(n, 3))), i * 2000), i * 2000 + 160, RULES);
  return s;
}

const ethane = penUp(EMPTY_SESSION, line(P(200, 250), P(256, 250)), 160, RULES);

describe("chemistry: no expanded shells", () => {
  it("keeps every row within eight outer electrons, two for hydrogen", () => {
    for (const [key, [h, pairs]] of Object.entries(VALENCE)) {
      const [el, , bonds] = key.split("|");
      expect(2 * (Number(bonds) + h) + 2 * pairs, key).toBeLessThanOrEqual(el === "H" ? 2 : 8);
    }
  });

  it("has no row for sulfur with three or more bonds, iodine with two, or a halonium with three", () => {
    for (const bonds of [3, 4, 5, 6]) expect(lookup("S", 0, bonds), `S ${bonds}`).toBeNull();
    expect(lookup("S", -1, 2)).toBeNull();
    expect(lookup("S", 1, 4)).toBeNull();
    for (const el of ["F", "Cl", "Br", "I"] as const) {
      expect(lookup(el, 0, 2), el).toBeNull();
      expect(lookup(el, 1, 3), el).toBeNull();
      expect(lookup(el, -1, 1), el).toBeNull();
      expect(lookup(el, 1, 2), el).toEqual({ h: 0, lonePairs: 2 });
    }
    expect(lookup("S", 1, 3)).toEqual({ h: 0, lonePairs: 1 });
    expect(lookup("S", 0, 2)).toEqual({ h: 0, lonePairs: 2 });
  });

  it("asks sulfur with three bonds about a + charge and never shows SH", () => {
    const drawn = star(3);
    const centre = drawn.sketch.atoms[0]!.id;
    const s = pickElement(drawn, centre, "S");
    const atom = s.sketch.atoms.find((a) => a.id === centre)!;
    expect(labelFor(s.sketch, atom)).toEqual({ el: "S", h: 0, charge: 0 });
    expect(checkSketch(s.sketch).ok).toBe(false);
    expect(checkSketch(s.sketch).problems[0]!.text).toBe("This sulfur has three bonds. That is too many.");
    expect(s.questions.map((q) => q.text)).toEqual(["This sulfur has three bonds. Give it a + charge?"]);
    const fixed = answer(s, "plus", RULES);
    expect(toSmiles(fixed.sketch)).toBe("[S+](C)(C)C");
    expect(checkSketch(fixed.sketch).ok).toBe(true);
  });

  it("refuses iodine with two bonds until it has a + charge, and iodine with three outright", () => {
    const two = pickElement(star(2), star(2).sketch.atoms[0]!.id, "I");
    expect(checkSketch(two.sketch).ok).toBe(false);
    expect(two.questions[0]?.text).toBe("This iodine has two bonds. Give it a + charge?");
    expect(checkSketch(answer(two, "plus", RULES).sketch).ok).toBe(true);
    const three = pickElement(star(3), star(3).sketch.atoms[0]!.id, "I");
    expect(checkSketch(three.sketch).ok).toBe(false);
    expect(three.questions.filter((q) => q.kind === "plusCharge")).toHaveLength(0);
    // A + question still waiting about a sulfur is dropped when that atom is changed to an iodine it cannot help.
    const centre = star(3).sketch.atoms[0]!.id;
    const asked = pickElement(star(3), centre, "S");
    expect(asked.questions.filter((q) => q.kind === "plusCharge")).toHaveLength(1);
    expect(pickElement(asked, centre, "I").questions.filter((q) => q.kind === "plusCharge")).toHaveLength(0);
    expect(pickElement(asked, centre, "O").questions.find((q) => q.kind === "plusCharge")?.text).toBe("This oxygen has three bonds. Give it a + charge?");
  });

  it("writes a hydrogen on its own as H2, which is what its table row means", () => {
    const h = placeGlyph(EMPTY_SKETCH, "H", P(200, 200), RULES).sketch;
    expect(toSmiles(h)).toBe("[HH]");
    expect(labelFor(h, h.atoms[0]!)).toEqual({ el: "H", h: 1, charge: 0 });
  });
});

describe("chemistry: drawn dots are held to the table", () => {
  const end = ethane.sketch.atoms[1]!;

  it("does not read a carbon with a dot on it as a molecule", () => {
    const dotted = placeDot(ethane.sketch, P(end.x + 16, end.y - 14), RULES)!.sketch;
    const check = checkSketch(dotted);
    expect(check.ok).toBe(false);
    expect(check.problems[0]!.text).toBe("This carbon has no lone pairs. Tap it and clear the dots.");
    expect(checkSketch(clearDots({ ...ethane, sketch: dotted }, end.id).sketch).ok).toBe(true);
  });

  it("wants dots in pairs and no more than the lone pairs hold", () => {
    let s = setElement(ethane.sketch, end.id, "O");
    const dot = (k: Sketch) => placeDot(k, P(end.x + 16, end.y - 14), RULES)!.sketch;
    s = dot(s);
    expect(checkSketch(s).problems[0]!.text).toBe("One dot on this oxygen has no partner. Lone-pair electrons come in twos: add one more dot.");
    s = dot(s);
    expect(checkSketch(s).ok).toBe(true);
    s = dot(dot(s));
    expect(checkSketch(s).ok).toBe(true);
    s = dot(s);
    expect(checkSketch(s).problems[0]!.text).toBe("This oxygen has two lone pairs, so four dots at most. Tap it and clear the dots.");
  });
});

describe("chemistry: a wedge gives the SMILES its hand", () => {
  const built = stereoDrawings();

  it("writes every built wedge drawing the way RDKit agreed with", () => {
    expect(built.length).toBeGreaterThan(900);
    let handed = 0;
    for (const d of built) {
      expect(toSmiles(d.sketch), d.name).toBe(pinned[d.name]!.smiles);
      if (pinned[d.name]!.inchi.includes("/t")) handed++;
    }
    // Most of them carry a hand; the rest are flat, or unclear drawings the pad declines to read.
    expect(handed).toBeGreaterThan(500);
  });

  it("names lactic acid for the hand that matches the curated molecule and calls the other its mirror image", () => {
    // RDKit: the curated lactic acid (C[C@@H](O)C(=O)O) has InChI .../t2-/m1/s1, and so does the wedge drawing.
    expect(pinned["lactic acid, OH on a wedge"]!.inchi).toBe("InChI=1S/C3H6O3/c1-2(4)3(5)6/h2,4H,1H3,(H,5,6)/t2-/m1/s1");
    expect(pinned["lactic acid, OH on a dash"]!.inchi).toBe("InChI=1S/C3H6O3/c1-2(4)3(5)6/h2,4H,1H3,(H,5,6)/t2-/m0/s1");
    expect(matchSmiles(toSmiles(lacticAcid("wedge")))).toEqual({ id: "lactic-acid", relation: "same" });
    expect(matchSmiles(toSmiles(lacticAcid("dash")))).toEqual({ id: "lactic-acid", relation: "mirror" });
    // No wedge: the same atoms and bonds, and the drawing does not say which hand.
    expect(toSmiles(lacticAcid("flat"))).not.toContain("@");
    expect(matchSmiles(toSmiles(lacticAcid("flat")))).toEqual({ id: "lactic-acid", relation: "other" });
  });

  it("says which wedges it could not read", () => {
    expect(unreadWedges(lacticAcid("wedge"))).toEqual([]);
    // A wedge on a carbon with two hydrogens sets no shape.
    const s = setBondKind(ethane.sketch, ethane.sketch.bonds[0]!.id, "wedge");
    expect(unreadWedges(s)).toHaveLength(1);
    expect(toSmiles(s)).toBe("CC");
  });
});

describe("the letter pause is held while the pen is down", () => {
  it("reads a three-stroke N whose strokes end two seconds apart, because nothing read it half-written", () => {
    const hand = secondHand(11);
    const end = ethane.sketch.atoms[1]!;
    const n = SECOND_HAND_LETTERS.find((l) => l.name === "N, three strokes")!;
    let s = ethane;
    n.strokes.forEach((st, i) => {
      // The screen only reads waiting strokes once the pen has been up for the pause. Here it never is, so no flush between strokes.
      s = penUp(s, hand.fine(st.map(([x, y]) => P(end.x + 8 + x * 30, end.y - 15 + y * 30)), 3000 + i * 2000), 3000 + i * 2000 + 400, RULES);
    });
    s = settle(flush(s, RULES));
    expect(s.sketch.atoms.map((a) => a.el)).toEqual(["C", "N"]);
    expect(s.sketch.bonds).toHaveLength(1);
    expect(s.ink).toHaveLength(0);
  });
});

describe("a shallow curve is asked about, never guessed", () => {
  const outcome = (points: Pt[]): string => {
    const s = flush(penUp(EMPTY_SESSION, points, 2000, RULES), RULES);
    if (s.questions.some((q) => q.kind === "bondOrArrow")) return "asked";
    if (s.sketch.arrows.length > 0) return "arrow";
    return s.sketch.bonds.length === 1 ? "bond" : s.sketch.bonds.length > 1 ? "chain" : "ink";
  };
  const arcs = (sweep: number, count: number, seed: number) => {
    const hand = secondHand(seed);
    const tally: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      const radius = B * (0.8 + hand.rnd() * 1.2);
      const pts = hand.stroke(hand.arc(P(300, 300), radius, hand.rnd() * 360, hand.rnd() < 0.5 ? sweep : -sweep));
      const o = outcome(pts);
      tally[o] = (tally[o] ?? 0) + 1;
    }
    return tally;
  };

  it("asks or draws an arrow for an arc that sweeps 60 degrees or more, and never makes a chain of one", () => {
    for (const sweep of [60, 75, 90, 120, 180]) {
      const t = arcs(sweep, 150, 500 + sweep);
      expect(t.chain ?? 0, `sweep ${sweep}: ${JSON.stringify(t)}`).toBe(0);
      expect((t.asked ?? 0) + (t.arrow ?? 0), `sweep ${sweep}: ${JSON.stringify(t)}`).toBeGreaterThanOrEqual(sweep === 60 ? 142 : 148);
    }
  });

  it("asks about most arcs of 40 to 50 degrees, and the rest are within a hand's wobble of a straight line", () => {
    const t = arcs(50, 150, 77);
    expect(t.chain ?? 0).toBe(0);
    expect(t.asked ?? 0, JSON.stringify(t)).toBeGreaterThanOrEqual(105);
  });

  it("does not ask about a straight stroke, however wobbly, or about a zig-zag", () => {
    const hand = secondHand(9);
    for (const len of [0.45, 0.6, 0.85, 1, 1.5, 2, 3])
      for (let i = 0; i < 60; i++) {
        const a = P(300, 300);
        expect(outcome(hand.stroke([a, hand.polar(a, hand.rnd() * 360, len * B)], 0, i % 2 === 0 ? 2 : 3)), `length ${len}`).toBe("bond");
      }
    for (const bonds of [2, 3, 4, 5, 6])
      for (let i = 0; i < 40; i++) {
        const base = hand.rnd() * 360;
        const poly = [P(300, 300)];
        for (let k = 0; k < bonds; k++) poly.push(hand.polar(poly[poly.length - 1]!, base + (k % 2 === 1 ? 30 : -30) + hand.gauss() * 5, B * (0.8 + hand.rnd() * 0.6)));
        const s = flush(penUp(EMPTY_SESSION, hand.stroke(poly), 2000, RULES), RULES);
        expect(s.questions.filter((q) => q.kind !== "lonePairs"), `${bonds} bonds`).toHaveLength(0);
        expect(s.sketch.bonds, `${bonds} bonds`).toHaveLength(bonds);
      }
  });
});

describe("the Undo chip no longer loses anything", () => {
  it("lets Redo bring the clean shape back after the chip", () => {
    const back = undoSnap(ethane);
    expect(back.sketch.bonds).toHaveLength(0);
    expect(back.ink).toHaveLength(1);
    expect(canRedo(back)).toBe(true);
    const again = redo(back);
    expect(toSmiles(again.sketch)).toBe("CC");
    expect(again.ink).toHaveLength(0);
  });

  it("reads put-back ink again when it is tapped, as itself, as a bond or as an arrow", () => {
    const back = undoSnap(ethane);
    const ink = inkAt(back, P(228, 251), 10)!;
    expect(ink).not.toBeNull();
    expect(toSmiles(reread(back, ink.id, "auto", RULES).sketch)).toBe("CC");
    expect(toSmiles(reread(back, ink.id, "bond", RULES).sketch)).toBe("CC");
    const arrow = reread(back, ink.id, "arrow", RULES);
    expect(arrow.sketch.arrows).toHaveLength(1);
    expect(arrow.ink).toHaveLength(0);
    const gone = reread(back, ink.id, "remove", RULES);
    expect(gone.ink).toHaveLength(0);
    expect(gone.sketch.atoms).toHaveLength(0);
    // One Undo puts the ink back.
    expect(undo(gone).ink).toHaveLength(1);
    expect(inkAt(back, P(400, 400), 10)).toBeNull();
  });
});

describe("arrows take hold of what they are drawn on", () => {
  const methanol = setElement(ethane.sketch, ethane.sketch.atoms[1]!.id, "O");
  const [c, o] = methanol.atoms as [Sketch["atoms"][0], Sketch["atoms"][0]];

  it("fixes an arrow from the oxygen to the carbon and says so", () => {
    const s = addArrow(methanol, { from: P(o.x + 6, o.y - 10), to: P(c.x - 4, c.y - 8), ctrl: P((c.x + o.x) / 2, c.y - 70) }, RULES);
    const arrow = s.arrows[0]!;
    expect(arrow.fromAt).toEqual({ kind: "atom", id: o.id });
    expect(arrow.toAt).toEqual({ kind: "atom", id: c.id });
    expect(describeArrow(s, arrow, 1)).toEqual({ text: "Arrow 1 runs from the oxygen to the carbon.", warn: false });
  });

  it("fixes an arrow that starts on the middle of a bond to that bond", () => {
    const s = addArrow(methanol, { from: P((c.x + o.x) / 2, c.y + 3), to: P(o.x + 4, o.y + 6), ctrl: P(o.x, o.y + 60) }, RULES);
    expect(s.arrows[0]!.fromAt).toEqual({ kind: "bond", id: methanol.bonds[0]!.id });
    expect(describeArrow(s, s.arrows[0]!, 1).text).toBe("Arrow 1 runs from the C-O bond to the oxygen.");
  });

  it("says when an arrow starts on nothing, or on an atom whose table row has no lone pair", () => {
    const free = addArrow(methanol, { from: P(500, 80), to: P(c.x, c.y - 6), ctrl: P(400, 40) }, RULES);
    expect(describeArrow(free, free.arrows[0]!, 2)).toEqual({ text: "Arrow 2 starts on nothing. Start an arrow on a lone pair or a bond.", warn: true });
    const fromCarbon = addArrow(methanol, { from: P(c.x - 4, c.y - 6), to: P(o.x, o.y - 8), ctrl: P((c.x + o.x) / 2, c.y - 70) }, RULES);
    expect(describeArrow(fromCarbon, fromCarbon.arrows[0]!, 1)).toEqual({ text: "Arrow 1 starts on the carbon, which has no lone pair. Start an arrow on a lone pair or a bond.", warn: true });
  });

  it("keeps hold when the atom moves and lets go when it is erased", () => {
    const s = addArrow(methanol, { from: P(o.x + 6, o.y - 10), to: P(c.x - 4, c.y - 8), ctrl: P((c.x + o.x) / 2, c.y - 70) }, RULES);
    const moved = dragAtom(s, o.id, P(c.x, c.y - B), RULES);
    const newO = moved.atoms.find((a) => a.id === o.id)!;
    expect(Math.hypot(moved.arrows[0]!.from.x - newO.x, moved.arrows[0]!.from.y - newO.y)).toBeLessThan(15);
    const erased = eraseAt(s, o, RULES);
    expect(erased.arrows[0]?.fromAt).toBeUndefined();
  });

  it("attaches a drawn arrow, not only a built one", () => {
    const hand = secondHand(3);
    let s: Session = { ...ethane, sketch: methanol };
    s = penUp(s, hand.stroke(hand.arc(P((c.x + o.x) / 2, c.y + 4), B / 2 + 6, 0, -180), 5000, 1), 6000, RULES);
    expect(s.sketch.arrows).toHaveLength(1);
    expect(s.sketch.arrows[0]!.fromAt).toEqual({ kind: "atom", id: o.id });
    expect(s.sketch.arrows[0]!.toAt).toEqual({ kind: "atom", id: c.id });
  });
});

describe("the Move tool", () => {
  const propane = penUp(ethane, line(P(256, 250), P(304, 222), 2000), 2200, RULES);
  const lengths = (s: Sketch) => s.bonds.map((b) => Math.hypot(s.atoms.find((a) => a.id === b.a)!.x - s.atoms.find((a) => a.id === b.b)!.x, s.atoms.find((a) => a.id === b.a)!.y - s.atoms.find((a) => a.id === b.b)!.y));

  it("swings an end atom round its neighbour on a 30 degree step, one bond length out", () => {
    const [, mid, end] = propane.sketch.atoms as [Pt, Pt, Sketch["atoms"][0]];
    const moved = moveAtom(propane, end.id, P(mid.x + 9, mid.y + 70), RULES);
    const at = moved.sketch.atoms.find((a) => a.id === end.id)!;
    expect(at.x).toBeCloseTo(mid.x, 5);
    expect(at.y).toBeCloseTo(mid.y + B, 5);
    for (const d of lengths(moved.sketch)) expect(d).toBeCloseTo(B, 5);
    expect(toSmiles(moved.sketch)).toBe("CCC");
    expect(toSmiles(undo(moved).sketch)).toBe("CCC");
    expect(undo(moved).sketch.atoms.find((a) => a.id === end.id)!.y).toBeCloseTo(end.y, 5);
  });

  it("carries the whole piece when a middle atom is dragged, and will not drop an end atom onto another atom", () => {
    const [first, mid, end] = propane.sketch.atoms as [Sketch["atoms"][0], Sketch["atoms"][0], Sketch["atoms"][0]];
    const moved = dragAtom(propane.sketch, mid.id, P(mid.x + 40, mid.y + 25), RULES);
    for (const a of propane.sketch.atoms) {
      const now = moved.atoms.find((k) => k.id === a.id)!;
      expect(now.x - a.x).toBeCloseTo(40, 5);
      expect(now.y - a.y).toBeCloseTo(25, 5);
    }
    expect(dragAtom(propane.sketch, end.id, first, RULES)).toBe(propane.sketch);
  });
});

describe("crossing out, and the benzene circle", () => {
  it("removes what a scribble covers, and the chip puts it back", () => {
    const propane = penUp(ethane, line(P(256, 250), P(304, 222), 2000), 2200, RULES);
    const end = propane.sketch.atoms[2]!;
    const scribble: Pt[] = [];
    for (let i = 0; i < 7; i++) scribble.push(...line(P(end.x - 16 + i * 4, end.y + (i % 2 === 0 ? -18 : 18)), P(end.x - 12 + i * 4, end.y + (i % 2 === 0 ? 18 : -18)), 4000 + i * 160));
    expect(classifyStroke(scribble, RULES).kind).toBe("scratch");
    const s = penUp(propane, scribble, 6000, RULES);
    expect(toSmiles(s.sketch)).toBe("CC");
    expect(s.last?.label).toBe("Crossed out");
    expect(toSmiles(undoSnap(s).sketch)).toBe("CCC");
    const nothing = penUp(EMPTY_SESSION, scribble, 6000, RULES);
    expect(nothing.ink).toHaveLength(1);
    expect(nothing.note).toBe("Nothing under that scribble to cross out. It is kept as ink.");
  });

  it("turns a circle drawn inside a six ring into alternating double bonds, with no question", () => {
    const c = P(300, 300);
    const ring = addRing(EMPTY_SKETCH, Array.from({ length: 6 }, (_v, k) => P(c.x + B * Math.cos((k * Math.PI) / 3 - Math.PI / 2), c.y + B * Math.sin((k * Math.PI) / 3 - Math.PI / 2))), RULES);
    const s = penUp({ ...EMPTY_SESSION, sketch: ring }, circle(c, 30), 400, RULES);
    expect(s.questions.filter((q) => q.kind === "ringOrO")).toHaveLength(0);
    expect(s.sketch.bonds.filter((b) => b.order === 2)).toHaveLength(3);
    expect(checkSketch(s.sketch).ok).toBe(true);
    expect(s.last?.label).toBe("Ring double bonds");
    // The same circle on an empty pad is still the ring-or-O question.
    expect(penUp(EMPTY_SESSION, circle(c, 30), 400, RULES).questions[0]?.kind).toBe("ringOrO");
  });
});

describe("what snaps at once", () => {
  const end = ethane.sketch.atoms[1]!;

  it("reads a closed O the moment the pen lifts", () => {
    const s = penUp(ethane, circle(P(end.x + 4, end.y), 11, 3000), 3400, RULES);
    expect(s.pending).toHaveLength(0);
    expect(s.sketch.atoms.map((a) => a.el)).toEqual(["C", "O"]);
  });

  it("reads a plus sign at its second stroke", () => {
    let s = penUp(ethane, line(P(end.x + 14, end.y - 20), P(end.x + 28, end.y - 20), 3000), 3100, RULES);
    expect(s.pending).toHaveLength(1);
    s = penUp(s, line(P(end.x + 21, end.y - 27), P(end.x + 21, end.y - 13), 3300), 3400, RULES);
    expect(s.pending).toHaveLength(0);
    expect(toSmiles(s.sketch)).toBe("C[CH2+]");
  });

  it("makes a short slanted stroke a bond at once, and an upright or flat one long enough to be a bond too", () => {
    const slanted = penUp(EMPTY_SESSION, line(P(100, 200), P(134, 180)), 160, RULES);
    expect(slanted.pending).toHaveLength(0);
    expect(toSmiles(slanted.sketch)).toBe("CC");
    // The round 2 review's three strokes: 36 px upright, 36 px flat, and 42 px flat drawn straight off an atom.
    for (const [from, to] of [[P(100, 200), P(101, 164)], [P(100, 200), P(136, 201)]] as const) {
      const s = penUp(EMPTY_SESSION, line(from, to), 160, RULES);
      expect(s.pending).toHaveLength(0);
      expect(toSmiles(s.sketch)).toBe("CC");
      expect(s.last?.label).toBe("Bond");
      expect(s.tentative).not.toBeNull();
    }
    const end = ethane.sketch.atoms[1]!;
    const off = penUp(ethane, line(P(end.x + 2, end.y), P(end.x + 44, end.y + 1), 3000), 3160, RULES);
    expect(off.pending).toHaveLength(0);
    expect(toSmiles(off.sketch)).toBe("CCC");
  });

  it("still makes a short upright stroke wait when it is too short to be a bond", () => {
    // Fix round 3 moved the line from 0.6 to 0.4 of a bond, so this stroke is 18 px (it was 26).
    const upright = penUp(EMPTY_SESSION, line(P(100, 200), P(101, 182)), 160, RULES);
    expect(upright.pending).toHaveLength(1);
    expect(upright.sketch.bonds).toHaveLength(0);
    // Read alone after the pause, a stroke this short is too short to be a bond and stays ink.
    expect(toSmiles(flush(upright, RULES).sketch)).toBe("");
  });

  it("takes a bond it snapped at once back when the next stroke makes it a letter", () => {
    // A tall H beside the end of a bond: its first upright is 40 px, long enough to be snapped as a bond.
    const end = ethane.sketch.atoms[1]!;
    const x = end.x + 30;
    const y = end.y - 20;
    let s = penUp(ethane, line(P(x, y), P(x, y + 40), 3000), 3160, RULES);
    expect(s.sketch.bonds).toHaveLength(2);
    s = penUp(s, line(P(x + 22, y), P(x + 22, y + 40), 3300), 3460, RULES);
    s = penUp(s, line(P(x, y + 20), P(x + 22, y + 20), 3600), 3760, RULES);
    s = settle(flush(s, RULES));
    expect(s.sketch.bonds).toHaveLength(1);
    expect(s.ink).toHaveLength(0);
    // The same first stroke with nothing after it for longer than the pause stays a bond, and a far stroke does not disturb it.
    let t = penUp(ethane, line(P(x, y), P(x, y + 40), 3000), 3160, RULES);
    t = penUp(t, line(P(x + 22, y), P(x + 22, y + 40), 5000), 5160, RULES);
    expect(t.sketch.bonds.length).toBeGreaterThanOrEqual(2);
  });

  it("joins two atoms with a short stroke at once", () => {
    // A three-ring's last side, drawn short between two atoms that are already there.
    let s = penUp(EMPTY_SESSION, line(P(200, 250), P(256, 250)), 160, RULES);
    s = penUp(s, line(P(200, 250), P(228, 250 - B * Math.sin(Math.PI / 3)), 2000), 2160, RULES);
    const [, right, top] = s.sketch.atoms as unknown as [Pt, Pt, Pt];
    s = penUp(s, line(P(top.x + 3, top.y + 4), P(right.x - 3, right.y - 4), 4000), 4160, RULES);
    expect(s.pending).toHaveLength(0);
    expect(toSmiles(s.sketch)).toBe("C1CC1");
  });
});

describe("letters from a second hand", () => {
  /** Write one letter at an end of a fresh bond and report what the pad made of it. */
  function write(letter: (typeof SECOND_HAND_LETTERS)[number], size: number, where: "right" | "left" | "on", gap: number, seed: number) {
    const hand = secondHand(seed);
    let s = penUp(EMPTY_SESSION, hand.stroke([P(200, 250), P(262, 247)], 0, 1.2), 300, RULES);
    const end = where === "left" ? s.sketch.atoms.reduce((a, b) => (a.x < b.x ? a : b)) : s.sketch.atoms.reduce((a, b) => (a.x > b.x ? a : b));
    const shear = ((seed % 3) - 1) * 0.12;
    const width = Math.max(...letter.strokes.flat().map((p) => p[0])) * size;
    const ox = where === "right" ? end.x + 8 : where === "left" ? end.x - 8 - width : end.x - width / 2;
    const oy = end.y - size / 2 + (seed % 2 === 0 ? -3 : 3);
    let t = 2000;
    let lastUp = 300;
    for (const st of letter.strokes) {
      const pts = hand.fine(st.map(([x, y]) => P(ox + (x + (1 - y) * shear) * size, oy + y * size)), t);
      // The screen reads waiting strokes only after the pen has been up for the pause.
      if (s.pending.length > 0 && t - lastUp >= RULES.glyphPauseMs) s = flush(s, RULES);
      lastUp = pts[pts.length - 1]!.t!;
      s = penUp(s, pts, lastUp, RULES);
      t = lastUp + gap;
    }
    s = flush(s, RULES);
    const asked = s.questions.find((q) => q.kind !== "lonePairs" && q.kind !== "plusCharge") ?? null;
    // A student asked "Is this Br or S?" taps the one they wrote.
    while (s.questions.length > 0) {
      const q = s.questions[0]!;
      s = answer(s, q.kind === "lonePairs" ? "hide" : q.kind === "whichLetter" ? (q.choices.find((c) => c.id === letter.want)?.id ?? q.choices[0]!.id) : q.choices[0]!.id, RULES);
    }
    const atom = s.sketch.atoms.find((a) => a.id === end.id);
    const right = s.sketch.atoms.length === 2 && s.sketch.bonds.length === 1 && s.ink.length === 0 && (letter.want === "+" ? atom?.charge === 1 && atom.el === "C" : atom?.el === letter.want && atom.charge === 0);
    return { right, asked: asked !== null, read: atom?.el ?? "?" };
  }

  it("reads at least 95% with no question, beside either end of a new bond and on it", () => {
    let total = 0;
    let silentRight = 0;
    let silentWrong = 0;
    const wrong: string[] = [];
    for (const where of ["right", "left", "on"] as const)
      for (const letter of SECOND_HAND_LETTERS)
        for (let r = 0; r < 6; r++) {
          const got = write(letter, 20 + r * 3, where, 180, 100 + r);
          total++;
          if (got.right && !got.asked) silentRight++;
          else if (!got.asked || !got.right) {
            silentWrong++;
            wrong.push(`${letter.name} ${where} ${20 + r * 3}px read ${got.read}`);
          }
        }
    expect(total).toBe(SECOND_HAND_LETTERS.length * 18);
    expect(silentRight / total, wrong.join("; ")).toBeGreaterThanOrEqual(0.95);
    // Whatever is not read outright is asked about and then right. Nothing is wrong without a question.
    expect(silentWrong, wrong.join("; ")).toBeLessThanOrEqual(Math.floor(total * 0.01));
  }, 30_000);

  it("never reads Br as F", () => {
    for (const letter of SECOND_HAND_LETTERS.filter((l) => l.want === "Br"))
      for (const where of ["right", "left", "on"] as const) for (let r = 0; r < 6; r++) expect(write(letter, 20 + r * 3, where, 180, 300 + r).read, `${letter.name} ${where}`).not.toBe("F");
  });

  it("reads three-stroke letters from a slow writer: pen up to pen up over 0.7 s, pen down in time", () => {
    for (const letter of SECOND_HAND_LETTERS.filter((l) => l.strokes.length === 3))
      for (let r = 0; r < 6; r++) {
        // 600 ms with the pen in the air after strokes that take a few hundred ms to draw.
        const got = write(letter, 20 + r * 3, "right", 600, 700 + r);
        expect(got.right, `${letter.name} at ${20 + r * 3}px read ${got.read}`).toBe(true);
      }
  });

  it("asks which letter when two fit about equally, and takes the answer", () => {
    // A stroke worked from an S toward a C in small steps: somewhere between the two the pad must ask, not pick.
    const sShape = SECOND_HAND_LETTERS.find((l) => l.name === "S, angular")!.strokes[0]!;
    const cShape: [number, number][] = [[0.7, 0.1], [0.3, 0], [0.05, 0.25], [0, 0.5], [0.05, 0.75], [0.4, 1], [0.75, 0.88]];
    const end = ethane.sketch.atoms[1]!;
    let found: Session | null = null;
    for (let step = 0; step <= 40 && found === null; step++) {
      const u = step / 40;
      const pts: Pt[] = [];
      for (let i = 1; i < sShape.length; i++)
        for (let k = 0; k < 6; k++) {
          const v = k / 6;
          const at = (shape: readonly (readonly [number, number])[]) => [shape[i - 1]![0] + (shape[i]![0] - shape[i - 1]![0]) * v, shape[i - 1]![1] + (shape[i]![1] - shape[i - 1]![1]) * v] as const;
          const [sx, sy] = at(sShape);
          const [cx, cy] = at(cShape);
          pts.push({ x: end.x - 8 + (sx + (cx - sx) * u) * 26, y: end.y - 13 + (sy + (cy - sy) * u) * 26, t: 3000 + pts.length * 8 });
        }
      const s = flush(penUp(ethane, pts, 3400, RULES), RULES);
      if (s.questions.some((q) => q.kind === "whichLetter")) found = s;
    }
    expect(found).not.toBeNull();
    const q = found!.questions.find((k) => k.kind === "whichLetter")!;
    expect(q.text).toBe(`Is this ${q.choices[0]!.label} or ${q.choices[1]!.label}?`);
    expect(q.choices[0]!.id).not.toBe(q.choices[1]!.id);
    expect(found!.sketch.atoms.map((a) => a.el)).toEqual(["C", "C"]);
    const second = q.choices[1]!.id;
    const picked = answer({ ...found!, questions: [q] }, second, RULES);
    expect(picked.sketch.atoms[1]!.el).toBe(second);
  });
});
