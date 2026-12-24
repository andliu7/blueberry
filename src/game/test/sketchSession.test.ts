/**
 * The sketch pad end to end: recorded messy drawings go in, molecules come out.
 *
 * Every drawing in sketchStrokes.fixture.json is played through the session.
 * What it writes (SMILES) must be the string RDKit accepted for that drawing
 * (sketchMolecules.generated.json, written by scripts/check_sketch_molecules.py,
 * which compared it with a reference molecule by InChI).
 *
 * To refresh the pinned strings after a change:
 *   SKETCH_DUMP=1 npx vitest run src/game/test/sketchSession.test.ts
 *   python scripts/check_sketch_molecules.py
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { checkSketch, toMolfile, toSmiles, unreadSides, unreadWedges } from "../sandbox/sketch/chem";
import { answer, canUndo, clear, dismiss, EMPTY_SESSION, erase, flush, penUp, pickBond, pickCharge, pickElement, redo, undo, undoSnap } from "../sandbox/sketch/session";
import { RULES, type Pt, type Sketch } from "../sandbox/sketch/types";
import { drawnHydrogenDrawings, loadStrokes, randomDrawings, replay, stereoCases, stereoDrawings } from "./sketchReplay";

const file = loadStrokes();
const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const pinnedPath = path("./sketchMolecules.generated.json");
const pinned: Record<string, { smiles: string; inchi: string }> = existsSync(pinnedPath) ? JSON.parse(readFileSync(pinnedPath, "utf8")) : {};
const all = [...file.fixtures, ...file.recorded];

/** A straight stroke from a to b with a small steady wobble, for tests that need one specific stroke. */
const line = (a: Pt, b: Pt, t0 = 0, bow = 0): Pt[] =>
  Array.from({ length: 21 }, (_v, i) => {
    const t = i / 20;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const h = 4 * t * (1 - t) * bow * len + Math.sin(t * 9) * 0.8;
    return { x: a.x + (b.x - a.x) * t - ((b.y - a.y) / len) * h, y: a.y + (b.y - a.y) * t + ((b.x - a.x) / len) * h, t: t0 + i * 8 };
  });

describe("recorded drawings become the intended molecule", () => {
  if (process.env.SKETCH_DUMP) {
    it("writes what each drawing became, for scripts/check_sketch_molecules.py", () => {
      const rows = all.map((fx) => {
        const s = replay(fx.strokes, fx.pick);
        return { name: fx.name, reference: fx.reference, stereo: fx.stereo, smiles: toSmiles(s.sketch), molfile: toMolfile(s.sketch, RULES.bond) };
      });
      // What the screen would say beside the SMILES goes with it: wedges not read, and double bonds whose side is not written.
      const row = (d: { name: string; sketch: Sketch }, extra: object) => ({ name: d.name, built: true, smiles: toSmiles(d.sketch), molfile: toMolfile(d.sketch, RULES.bond), unreadWedges: unreadWedges(d.sketch).length, unreadSides: unreadSides(d.sketch), ...extra });
      const built = [...stereoDrawings(), ...stereoCases()].map((d) => row(d, {}));
      // Random drawings are checked and counted, not pinned. Only the ones the pad accepts are sent.
      // Round 3 adds the same drawings with one hydrogen drawn as its own atom.
      const random = [...randomDrawings(), ...drawnHydrogenDrawings()].filter((d) => checkSketch(d.sketch).ok).map((d) => row(d, { random: true }));
      writeFileSync(path("./sketchMolecules.dump.json"), JSON.stringify([...rows, ...built, ...random]));
    }, 60_000);
    return;
  }

  it("has an RDKit-checked answer for every drawing", () => {
    expect(all.length).toBeGreaterThan(100);
    for (const fx of all) expect(pinned[fx.name], fx.name).toBeDefined();
  });

  for (const fx of all) {
    it(fx.name, () => {
      const s = replay(fx.strokes, fx.pick);
      expect(toSmiles(s.sketch)).toBe(pinned[fx.name]!.smiles);
      expect(s.sketch.arrows.length).toBe(fx.arrows);
      expect(s.ink.length, "no stroke left as unread ink").toBe(0);
      if (fx.reference !== "") expect(checkSketch(s.sketch).ok).toBe(true);
    });
  }

  it("turns every stroke into its clean shape in under 100 ms", () => {
    // Every stroke of every drawing is timed through the whole pipeline, once. A busy machine can only make a run
    // slower, never faster, so only a stroke that comes in over the limit is timed again (up to eight times, best
    // kept). The test has its own 30 s limit: it used to time everything three times and ran out of vitest's 5 s
    // when other work was going on.
    let worst = 0;
    let slowest = "";
    for (const fx of all) {
      let s = EMPTY_SESSION;
      for (const points of fx.strokes) {
        let best = Infinity;
        let next = s;
        for (let run = 0; run < 8 && best >= 100; run++) {
          const t0 = performance.now();
          next = flush(penUp(s, points, points[points.length - 1]!.t ?? 0, RULES), RULES);
          best = Math.min(best, performance.now() - t0);
        }
        s = next;
        if (best > worst) {
          worst = best;
          slowest = fx.name;
        }
      }
    }
    expect(worst, slowest).toBeLessThan(100);
  }, 30_000);

  it("snaps bonds to one bond length on a 30 degree step", () => {
    for (const fx of all) {
      const s = replay(fx.strokes, fx.pick).sketch;
      for (const b of s.bonds) {
        const p = s.atoms.find((a) => a.id === b.a)!;
        const q = s.atoms.find((a) => a.id === b.b)!;
        expect(Math.hypot(q.x - p.x, q.y - p.y), fx.name).toBeCloseTo(RULES.bond, 3);
      }
    }
    const one = replay([line({ x: 100, y: 200 }, { x: 151, y: 176 })]).sketch;
    const [p, q] = one.atoms as [(typeof one.atoms)[0], (typeof one.atoms)[0]];
    const degrees = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    expect(Math.abs(degrees / 30 - Math.round(degrees / 30))).toBeLessThan(1e-6);
  });
});

describe("the Undo chip", () => {
  it("puts the raw stroke back exactly as drawn, and takes the bond away", () => {
    const stroke = file.fixtures[0]!.strokes[0]!;
    const snapped = penUp(EMPTY_SESSION, stroke, 0, RULES);
    expect(snapped.sketch.bonds.length).toBe(1);
    expect(snapped.last?.label).toBe("Bond");
    const back = undoSnap(snapped);
    expect(back.sketch.bonds.length).toBe(0);
    expect(back.sketch.atoms.length).toBe(0);
    expect(back.ink.length).toBe(1);
    expect(back.ink[0]!.points).toEqual(stroke);
    expect(back.last).toBeNull();
  });

  it("only undoes the last snap, and the toolbar Undo then removes the ink too", () => {
    const a = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 156, y: 200 }), 0, RULES);
    const b = penUp(a, line({ x: 156, y: 200 }, { x: 204, y: 172 }), 2000, RULES);
    expect(toSmiles(b.sketch)).toBe("CCC");
    const back = undoSnap(b);
    expect(toSmiles(back.sketch)).toBe("CC");
    expect(back.ink.length).toBe(1);
    const further = undo(back);
    expect(toSmiles(further.sketch)).toBe("CC");
    expect(further.ink.length).toBe(0);
  });

  it("undo and redo walk the drawing back and forward", () => {
    const a = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 156, y: 200 }), 0, RULES);
    expect(canUndo(a)).toBe(true);
    const none = undo(a);
    expect(none.sketch.atoms.length).toBe(0);
    expect(toSmiles(redo(none).sketch)).toBe("CC");
  });
});

describe("one plain question at a time", () => {
  const bowed = line({ x: 100, y: 200 }, { x: 220, y: 200 }, 0, 0.14);

  it("asks bond or arrow for a stroke that bows a little, and draws nothing until answered", () => {
    const s = penUp(EMPTY_SESSION, bowed, 0, RULES);
    expect(s.questions.map((q) => q.text)).toEqual(["Is this a bond or an arrow?"]);
    expect(s.sketch.bonds.length + s.sketch.arrows.length).toBe(0);
    expect(toSmiles(answer(s, "bond", RULES).sketch)).toBe("CC");
    const arrow = answer(s, "arrow", RULES);
    expect(arrow.sketch.arrows.length).toBe(1);
    expect(arrow.sketch.atoms.length).toBe(0);
  });

  it("reads a clearly curved stroke as an arrow without asking, and a straight one as a bond", () => {
    const curved = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 220, y: 200 }, 0, 0.3), 0, RULES);
    expect(curved.sketch.arrows.length).toBe(1);
    expect(curved.questions.length).toBe(0);
    const straight = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 220, y: 200 }, 0, 0.02), 0, RULES);
    expect(straight.sketch.bonds.length).toBe(1);
  });

  it("closing a question keeps its ink and changes nothing else", () => {
    const s = dismiss(penUp(EMPTY_SESSION, bowed, 0, RULES));
    expect(s.questions.length).toBe(0);
    expect(s.ink.length).toBe(1);
    expect(s.sketch.atoms.length).toBe(0);
  });

  it("offers a + charge for a nitrogen with four bonds, once", () => {
    // Neopentane's centre, then the centre is changed to nitrogen from the tap list.
    let s = penUp(EMPTY_SESSION, line({ x: 200, y: 200 }, { x: 256, y: 200 }), 0, RULES);
    const centre = s.sketch.atoms[0]!.id;
    s = penUp(s, line({ x: 200, y: 200 }, { x: 144, y: 200 }), 2000, RULES);
    s = penUp(s, line({ x: 200, y: 200 }, { x: 200, y: 144 }), 4000, RULES);
    s = penUp(s, line({ x: 200, y: 200 }, { x: 200, y: 256 }), 6000, RULES);
    expect(toSmiles(s.sketch)).toBe("C(C)(C)(C)C");
    s = pickElement(s, centre, "N");
    expect(checkSketch(s.sketch).ok).toBe(false);
    expect(checkSketch(s.sketch).problems[0]!.text).toBe("This nitrogen has four bonds. That is too many.");
    // The lone-pair question is not in the way: nitrogen with four bonds has no row, so no lone pairs to offer.
    expect(s.questions.map((q) => q.text)).toEqual(["This nitrogen has four bonds. Give it a + charge?"]);
    const fixed = answer(s, "plus", RULES);
    expect(toSmiles(fixed.sketch)).toBe("[N+](C)(C)(C)C");
    expect(checkSketch(fixed.sketch).ok).toBe(true);
    const left = answer(s, "leave", RULES);
    expect(left.questions.length).toBe(0);
    expect(pickElement(left, centre, "N").questions.length).toBe(0);
  });

  it("shows every lone pair from the start and never asks about them (the owner's mechanism rule)", () => {
    const ethanol = file.fixtures.find((f) => f.name === "ethanol #1")!;
    let s = EMPTY_SESSION;
    for (const p of ethanol.strokes) s = penUp(s, p, p[p.length - 1]!.t ?? 0, RULES);
    s = flush(s, RULES);
    expect(s.lonePairs).toBe("show");
    expect(s.questions.filter((q) => q.kind === "lonePairs")).toHaveLength(0);
    // The one-time question is still there for a session that starts without them.
    let asked: typeof s = { ...EMPTY_SESSION, lonePairs: "unasked" };
    for (const p of ethanol.strokes) asked = penUp(asked, p, p[p.length - 1]!.t ?? 0, RULES);
    asked = flush(asked, RULES);
    expect(asked.questions.map((q) => q.text)).toEqual(["Add lone pairs?"]);
  });

  it("asks bond or minus for a short flat stroke that touches an atom", () => {
    let s = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 156, y: 200 }), 0, RULES);
    s = flush(penUp(s, line({ x: 158, y: 201 }, { x: 186, y: 201 }), 2000, RULES), RULES);
    expect(s.questions[0]?.text).toBe("Is this a bond or a minus sign?");
    expect(toSmiles(answer(s, "bond", RULES).sketch)).toBe("CCC");
    expect(toSmiles(answer(s, "minus", RULES).sketch)).toBe("C[CH2-]");
  });

  it("asks cation or anion for a short slanted tick beside an atom", () => {
    let s = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 156, y: 200 }), 0, RULES);
    s = flush(penUp(s, line({ x: 176, y: 186 }, { x: 190, y: 176 }), 2000, RULES), RULES);
    expect(s.questions[0]?.text).toBe("Cation or anion here?");
    expect(toSmiles(answer(s, "plus", RULES).sketch)).toBe("C[CH2+]");
    expect(toSmiles(answer(s, "minus", RULES).sketch)).toBe("C[CH2-]");
  });
});

describe("letters and charges written in a hurry", () => {
  it("reads a + written straight after its N, before the pad has had its pause", () => {
    const fx = file.fixtures.find((f) => f.name === "ethylammonium #1")!;
    let s = EMPTY_SESSION;
    let clock = 0;
    // Every stroke 150 ms after the last, so the N and the + are still waiting together at the end.
    for (const p of fx.strokes) {
      clock += 150;
      s = penUp(s, p, clock, RULES);
    }
    expect(s.pending.length).toBe(3);
    s = flush(s, RULES);
    expect(toSmiles(s.sketch)).toBe("CC[NH3+]");
    expect(s.ink.length).toBe(0);
  });

  it("does the same for O and a minus sign", () => {
    const fx = file.fixtures.find((f) => f.name === "ethoxide #2")!;
    let s = EMPTY_SESSION;
    let clock = 0;
    for (const p of fx.strokes) {
      clock += 150;
      s = penUp(s, p, clock, RULES);
    }
    s = flush(s, RULES);
    expect(toSmiles(s.sketch)).toBe("CC[O-]");
  });
});

describe("taps and tools", () => {
  const ethane = penUp(EMPTY_SESSION, line({ x: 100, y: 200 }, { x: 156, y: 200 }), 0, RULES);

  it("a dot beside an atom is a lone-pair electron on it", () => {
    const dotted = penUp(ethane, [{ x: 170, y: 180, t: 3000 }, { x: 170.5, y: 180.4, t: 3040 }], 3040, RULES);
    expect(dotted.sketch.atoms.map((a) => a.dots)).toEqual([0, 1]);
    expect(dotted.last?.label).toBe("Lone-pair dot");
  });

  it("the tap lists change the element, the charge and the bond", () => {
    const [a, b] = ethane.sketch.atoms;
    expect(toSmiles(pickElement(ethane, b!.id, "O").sketch)).toBe("CO");
    expect(toSmiles(pickCharge(pickElement(ethane, b!.id, "O"), b!.id, -1).sketch)).toBe("C[O-]");
    const bond = ethane.sketch.bonds[0]!.id;
    expect(toSmiles(pickBond(ethane, bond, "triple").sketch)).toBe("C#C");
    const wedge = pickBond(ethane, bond, "wedge").sketch.bonds[0]!;
    expect(wedge.stereo).toBe("wedge");
    expect(pickBond(pickBond(ethane, bond, "wedge"), bond, "flip").sketch.bonds[0]!.a).toBe(wedge.b);
    expect(a!.el).toBe("C");
  });

  it("the eraser removes what is under it and leaves no stray corner", () => {
    const gone = erase(ethane, { x: 128, y: 200 }, RULES);
    expect(gone.sketch.atoms.length).toBe(0);
    expect(toSmiles(undo(gone).sketch)).toBe("CC");
    expect(erase(ethane, { x: 400, y: 400 }, RULES)).toBe(ethane);
  });

  it("clear empties the pad and can be undone", () => {
    const empty = clear(ethane);
    expect(empty.sketch.atoms.length).toBe(0);
    expect(toSmiles(undo(empty).sketch)).toBe("CC");
  });
});
