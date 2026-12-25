/**
 * "Close the ring?" on the Draw pad: asked only when a bond stops near an atom
 * of its own piece, in the band between joining it and stopping clearly away.
 * And Tidy, held to RDKit (the build in public/rdkit): the stereo-aware SMILES
 * RDKit reads from the molfile is the same before and after.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { stereoPicture, straightOn, toMolfile, toSmiles } from "../sandbox/sketch/chem";
import { addBond, addChain, addRing, atomById, setBondKind, setElement } from "../sandbox/sketch/graph";
import { answer, dismiss, EMPTY_SESSION, flush, penUp, redo, tidyUp, undo, undoSnap, type Session } from "../sandbox/sketch/session";
import { ringAskSpot } from "../sandbox/sketch/SketchPad";
import { EMPTY_SKETCH, RULES, type Pt, type Sketch } from "../sandbox/sketch/types";
import type { Chem } from "../sandbox/scan/types";
import { testChem } from "./sandboxScanChem";

const B = RULES.bond;
const line = (a: Pt, b: Pt): Pt[] => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, y: a.y + ((b.y - a.y) * i) / 20 }));
const at = (o: Pt, deg: number, d: number): Pt => ({ x: o.x + Math.cos((deg * Math.PI) / 180) * d, y: o.y + Math.sin((deg * Math.PI) / 180) * d });

/** A five-atom chain bent round like five corners of a hexagon. */
function bent(): Sketch {
  const c = { x: 300, y: 240 };
  return addChain(EMPTY_SKETCH, [210, 270, 330, 30, 90].map((d) => at(c, d, B)), RULES);
}
/** Draw from the chain's last atom to a point `off` bond lengths past its first atom, on the side away from the ring. */
function stroke(s: Sketch, off: number, deg = 200): Session {
  const first = s.atoms[0]!;
  const last = s.atoms[s.atoms.length - 1]!;
  return flush(penUp({ ...EMPTY_SESSION, sketch: s }, line(last, at(first, deg, off * B)), 0, RULES), RULES);
}

describe("Close the ring?", () => {
  it("asks in the band between joining the atom and stopping clearly away, and nowhere else", () => {
    // On the atom: joined, no question. In the band: the question. Past it: a plain bond.
    expect(stroke(bent(), 0.1).questions).toEqual([]);
    expect(stroke(bent(), 0.1).sketch.atoms.length).toBe(5);
    for (const off of [0.4, 0.5, 0.58]) {
      const s = stroke(bent(), off);
      expect(s.questions.map((q) => q.kind), `${off}`).toEqual(["closeRing"]);
      expect(s.sketch.atoms.length).toBe(6);
    }
    for (const off of [0.65, 0.9, 1.4]) expect(stroke(bent(), off).questions, `${off}`).toEqual([]);
  });

  it("closes the ring on yes, and Undo and Redo walk back and forth", () => {
    const asked = stroke(bent(), 0.5);
    const yes = answer(asked, "close", RULES);
    expect(yes.sketch.atoms.length).toBe(5);
    expect(yes.sketch.bonds.length).toBe(5);
    expect(yes.questions).toEqual([]);
    expect(undoSnap(yes).sketch).toBe(asked.sketch);
    expect(undo(yes).sketch).toBe(asked.sketch);
    expect(undo(undo(yes)).sketch.atoms.length).toBe(5);
    expect(undo(undo(yes)).sketch.bonds.length).toBe(4);
    expect(redo(undo(yes)).sketch).toBe(yes.sketch);
  });

  it("changes nothing on no, and does not ask again", () => {
    const asked = stroke(bent(), 0.5);
    for (const no of [answer(asked, "leave", RULES), dismiss(asked)]) {
      expect(no.sketch).toBe(asked.sketch);
      expect(no.questions).toEqual([]);
      expect(flush(no, RULES).questions).toEqual([]);
    }
    // Drawing on is also a no.
    const far = penUp(asked, line({ x: 60, y: 60 }, { x: 60, y: 60 + B * 1.5 }), 5000, RULES);
    expect(far.questions.some((q) => q.kind === "closeRing")).toBe(false);
    // The toolbar's Undo takes the stroke away and the question with it.
    expect(undo(asked).questions).toEqual([]);
    expect(undo(asked).sketch.bonds.length).toBe(4);
  });

  it("does not ask about an atom in another molecule, or one with no room for a bond", () => {
    // Two pieces: a bond that stops near the other one is not a ring.
    let two = addBond(EMPTY_SKETCH, { x: 100, y: 100 }, { x: 100 + B, y: 100 }, RULES);
    two = addBond(two, { x: 100 + 3 * B, y: 100 }, { x: 100 + 4 * B, y: 100 }, RULES);
    const from = two.atoms[1]!;
    const to = two.atoms[2]!;
    expect(penUp({ ...EMPTY_SESSION, sketch: two }, line(from, { x: to.x - 0.5 * B, y: to.y }), 0, RULES).questions).toEqual([]);
    // The first atom made a chlorine: it already has its one bond.
    const s = bent();
    expect(stroke(setElement(s, s.atoms[0]!.id, "Cl"), 0.55).questions.some((q) => q.kind === "closeRing")).toBe(false);
  });

  it("stays quiet while ordinary rings and chains are drawn", () => {
    // Each hexagon is drawn side by side, every stroke starting and ending up to 0.2 of a bond off, 60 of them.
    let x = 99;
    const rnd = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
    let asked = 0;
    let strokes = 0;
    for (let n = 0; n < 60; n++) {
      const spin = rnd() * 360;
      let s = EMPTY_SESSION;
      const corners = Array.from({ length: 6 }, (_v, i) => at({ x: 300, y: 240 }, spin + i * 60, B));
      for (let i = 0; i < 6; i++) {
        s = flush(penUp({ ...s, questions: [] }, line(at(corners[i]!, rnd() * 360, rnd() * 0.2 * B), at(corners[(i + 1) % 6]!, rnd() * 360, rnd() * 0.2 * B)), i * 2000, RULES), RULES);
        strokes++;
        if (s.questions.some((q) => q.kind === "closeRing")) asked++;
      }
    }
    expect(asked / strokes).toBeLessThan(0.05);
  }, 60_000);

  it("is placed clear of the atoms it asks about, on a phone's pad and a wide one", () => {
    const s = stroke(bent(), 0.5);
    const ring = s.questions[0]!.ring!;
    for (const size of [{ w: 340, h: 287 }, { w: 1100, h: 520 }]) {
      for (let dx = -270; dx <= size.w - 330; dx += 40) {
        for (let dy = -170; dy <= size.h - 320; dy += 40) {
          const moved: Sketch = { ...s.sketch, atoms: s.sketch.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })) };
          const spot = ringAskSpot(moved, ring, size);
          expect(spot.left).toBeGreaterThanOrEqual(8);
          expect(spot.top + 100).toBeLessThanOrEqual(size.h - 8);
          for (const id of [ring.loose, ring.to, ring.from]) {
            const a = atomById(moved, id)!;
            const inside = a.x > spot.left && a.x < spot.left + 188 && a.y > spot.top && a.y < spot.top + 100;
            expect(inside, `${dx},${dy} atom ${id}`).toBe(false);
          }
        }
      }
    }
  });
});

describe("Tidy never invents or flips E or Z", () => {
  let chem: Chem;
  beforeAll(async () => {
    chem = await testChem();
  }, 60_000);
  /** The stereo-aware SMILES RDKit reads from the drawing. Read twice, so a drawn hydrogen it keeps is not a change. */
  const read = (s: Sketch) => chem.canonical(chem.canonical(toMolfile(s, B)) ?? "");
  const tidied = (s: Sketch) => tidyUp({ ...EMPTY_SESSION, sketch: s }, RULES).sketch;

  it("the review's failing drawing keeps its double bond without a side", () => {
    // 5-ethylidenebicyclo[1.1.0]butane with one wedge and the CH3 straight on (sketch/round5/REVIEW.md, chemistry error 1).
    const xy = [[7.8995, 8.2243], [7.8995, 6.7243], [7.8995, 9.7243], [8.9601, 5.6637], [10.0208, 6.7243], [8.9601, 7.785]] as const;
    const s: Sketch = {
      atoms: xy.map(([x, y], i) => ({ id: i + 1, x: (x * B) / 1.5, y: (y * B) / 1.5, el: "C", charge: 0, dots: 0 })),
      bonds: ([[1, 2, 2], [1, 3, 1], [2, 4, 1], [4, 5, 1], [5, 6, 1], [6, 2, 1], [6, 4, 1]] as const).map(([a, b, order], i) => ({ id: 10 + i, a, b, order, stereo: i === 5 ? ("wedge" as const) : ("none" as const) })),
      arrows: [],
      nextId: 30,
    };
    expect(read(s)).not.toMatch(/[/\\]/);
    expect(read(tidied(s))).toBe(read(s));
  });

  it("a group drawn straight on stays straight, so an unmarked double bond stays unmarked", () => {
    // 2-butene with one CH3 in line with the double bond and long, uneven bonds.
    let s = addBond(EMPTY_SKETCH, { x: 200, y: 200 }, { x: 200 + B, y: 200 }, RULES);
    s = addBond(s, s.atoms[1]!, at(s.atoms[1]!, 0, B), RULES);
    s = addBond(s, s.atoms[0]!, at(s.atoms[0]!, 120, B), RULES);
    s = setBondKind(s, s.bonds[0]!.id, "double");
    s = { ...s, atoms: s.atoms.map((a, i) => (i === 2 ? { ...a, x: a.x + 0.5 * B } : a)) };
    expect(straightOn(s).size).toBe(1);
    const t = tidied(s);
    expect(t).not.toBe(s);
    expect(read(t)).toBe(read(s));
    expect(read(t)).not.toMatch(/[/\\]/);
  });

  it("holds over many messy alkenes and small rings", () => {
    let x = 4242;
    const rnd = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
    const ri = (n: number) => Math.floor(rnd() * n);
    let kept = 0;
    let sided = 0;
    for (let n = 0; n < 700; n++) {
      let s = addBond(EMPTY_SKETCH, { x: 300, y: 300 }, { x: 300 + B, y: 300 }, RULES);
      for (const [end, angles] of [[0, [180, 120, 240, 150]], [1, [0, 60, 300, 30]]] as const) for (let k = 0; k < 1 + ri(2); k++) s = addBond(s, s.atoms[end]!, at(s.atoms[end]!, angles[ri(4)]!, B * (0.7 + rnd() * 0.7)), RULES);
      if (rnd() < 0.3) s = addRing(s, Array.from({ length: 3 + ri(4) }, (_v, i, m = 3 + (n % 4)) => at({ x: 300 - B, y: 300 }, 180 + (i * 360) / m, B)), RULES);
      for (let k = 0; k < ri(3); k++) {
        const base = s.atoms[ri(s.atoms.length)]!;
        s = addBond(s, base, at(base, ri(12) * 30, B * (0.7 + rnd() * 0.7)), RULES, (["none", "wedge", "dash"] as const)[ri(3)]);
      }
      s = setBondKind(s, s.bonds[0]!.id, "double");
      // Uneven lengths, so there is something to tidy.
      s = { ...s, atoms: s.atoms.map((a) => (rnd() < 0.3 ? { ...a, x: a.x + (rnd() - 0.5) * 16, y: a.y + (rnd() - 0.5) * 16 } : a)) };
      const before = read(s);
      if (before === null) continue;
      const t = tidied(s);
      if (t === s) continue;
      kept++;
      if (/[/\\]/.test(before)) sided++;
      expect(read(t), `${toSmiles(s)} ${stereoPicture(s).join(" ")}`).toBe(before);
    }
    expect(kept).toBeGreaterThan(300);
    expect(sided).toBeGreaterThan(50);
  }, 60_000);
});
