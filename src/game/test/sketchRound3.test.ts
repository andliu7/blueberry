/**
 * The sketch pad, fix round 3 (24 Dec 2026): one block per gap the round 3
 * review found (reports/gauntlet-dec21/sketch/round3/REVIEW.md). Chemistry
 * answers are held to RDKit through sketchMolecules.generated.json
 * (scripts/check_sketch_molecules.py); nothing chemical is typed here from
 * memory except the strings that file pins.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { checkSketch, fourDifferentGroups, toSmiles, unreadSides, unreadWedges } from "../sandbox/sketch/chem";
import { addBond, addChain, addRing, setBondKind } from "../sandbox/sketch/graph";
import { answer, EMPTY_SESSION, flush, penUp, tidyUp, undoSnap, type Session } from "../sandbox/sketch/session";
import { EMPTY_SKETCH, RULES, type Pt, type Rules, type Sketch } from "../sandbox/sketch/types";
import { drawnHydrogenDrawings, secondHand, SECOND_HAND_LETTERS, stereoCases } from "./sketchReplay";

const B = RULES.bond;
const P = (x: number, y: number): Pt => ({ x, y });
const pinned: Record<string, { smiles: string; inchi: string }> = JSON.parse(readFileSync(fileURLToPath(new URL("./sketchMolecules.generated.json", import.meta.url)), "utf8"));
const cases = new Map(stereoCases().map((d) => [d.name, d.sketch]));

describe("chemistry: a hydrogen drawn as its own atom", () => {
  it("writes no hand on isopropanol when one methyl has its H drawn out, and says the wedge was not read", () => {
    const s = cases.get("isopropanol, H drawn on a methyl, OH on a wedge")!;
    expect(checkSketch(s).ok).toBe(true);
    expect(toSmiles(s)).not.toContain("@");
    expect(unreadWedges(s)).toHaveLength(1);
    // RDKit's reading of the drawing, from the checked file: isopropanol, no stereocentre.
    expect(pinned["isopropanol, H drawn on a methyl, OH on a wedge"]!.inchi).toBe("InChI=1S/C3H8O/c1-3(2)4/h3-4H,1-2H3");
  });

  it("writes 2-butanol with a drawn H the same as without it, so the name still matches", () => {
    const plain = cases.get("2-butanol, OH on a wedge")!;
    const withH = cases.get("2-butanol, H drawn on the ethyl, OH on a wedge")!;
    expect(toSmiles(withH)).toBe(toSmiles(plain));
    expect(pinned["2-butanol, H drawn on the ethyl, OH on a wedge"]!.inchi).toBe(pinned["2-butanol, OH on a wedge"]!.inchi);
  });

  it("never writes @ on an atom with two groups the same, in 4,000 random drawings with a drawn H", () => {
    let tagged = 0;
    for (const d of drawnHydrogenDrawings()) {
      if (!checkSketch(d.sketch).ok) continue;
      const smiles = toSmiles(d.sketch);
      const hands = smiles.match(/@+/g)?.length ?? 0;
      tagged += hands;
      const centres = d.sketch.atoms.filter((a) => fourDifferentGroups(d.sketch, a)).length;
      expect(hands, `${d.name} ${smiles}`).toBeLessThanOrEqual(centres);
      // A drawn H is folded into its parent, except on an atom whose hand is read.
      if (!smiles.includes("@")) expect(smiles, d.name).not.toContain("[H]");
    }
    // Every one of these hands goes to RDKit in scripts/check_sketch_molecules.py.
    expect(tagged).toBeGreaterThan(200);
  }, 30_000);
});

describe("chemistry: double bonds whose side the SMILES cannot carry", () => {
  const at = (c: Pt, deg: number): Pt => ({ x: c.x + Math.cos((deg * Math.PI) / 180) * B, y: c.y + Math.sin((deg * Math.PI) / 180) * B });

  it("says so for a run of three double bonds with a group at each end", () => {
    // CH3-CH=C=C=CH-CH3 drawn in a line with the end groups bent off.
    const c = P(200, 300);
    const pts = [at(c, 150), c, at(c, 0), at(at(c, 0), 0), at(at(at(c, 0), 0), 0), at(at(at(at(c, 0), 0), 0), 30)];
    let s = addChain(EMPTY_SKETCH, pts, RULES);
    for (const b of s.bonds.slice(1, 4)) s = setBondKind(s, b.id, "double");
    expect(toSmiles(s)).not.toMatch(/[/\\]/);
    expect(unreadSides(s)).toBeGreaterThan(0);
  });

  it("says so for a double bond out of a ring with a group across the ring", () => {
    // Ethylidene on a cyclobutane that carries a methyl across the ring.
    const r = B / Math.SQRT2;
    const c = P(300, 300);
    const ring = [P(c.x - r, c.y), P(c.x, c.y - r), P(c.x + r, c.y), P(c.x, c.y + r)];
    let s = addRing(EMPTY_SKETCH, ring, RULES);
    s = addBond(s, ring[0]!, P(ring[0]!.x - B, ring[0]!.y), RULES);
    s = addBond(s, P(ring[0]!.x - B, ring[0]!.y), at(P(ring[0]!.x - B, ring[0]!.y), 210), RULES);
    s = addBond(s, ring[2]!, P(ring[2]!.x + B, ring[2]!.y), RULES);
    const dbl = s.bonds.find((b) => {
      const ends = [b.a, b.b].map((id) => s.atoms.find((a) => a.id === id)!);
      return ends.some((a) => Math.abs(a.x - ring[0]!.x) < 1 && Math.abs(a.y - ring[0]!.y) < 1) && ends.some((a) => Math.abs(a.x - (ring[0]!.x - B)) < 1);
    })!;
    s = setBondKind(s, dbl.id, "double");
    expect(checkSketch(s).ok).toBe(true);
    expect(unreadSides(s)).toBeGreaterThan(0);
  });
});

/** Each atom's element, charge and the orders of its bonds, sorted: the same drawing whatever order it was built in. */
function shapeOf(s: Sketch): string[] {
  return s.atoms
    .map((a) => `${a.el}${a.charge}:${s.bonds.filter((b) => b.a === a.id || b.b === a.id).map((b) => b.order).sort().join("")}`)
    .sort();
}

/** Write a letter from the second hand at `size` px just past the right end of a fresh bond; settle any question the way the writer means it. */
function writeBig(letter: (typeof SECOND_HAND_LETTERS)[number], size: number, seed: number, rules: Rules = RULES, start = 2000) {
  const hand = secondHand(seed);
  let s = penUp(EMPTY_SESSION, hand.stroke([P(200, 250), P(256, 248)], 0, 1.2), 300, rules);
  const end = s.sketch.atoms.reduce((a, b) => (a.x > b.x ? a : b));
  const shear = ((seed % 3) - 1) * 0.1;
  const ox = end.x + 9;
  const oy = end.y - size / 2 + (seed % 2 === 0 ? -3 : 3);
  let t = start;
  let lastUp = 300;
  for (const st of letter.strokes) {
    const pts = hand.fine(st.map(([x, y]) => P(ox + (x + (1 - y) * shear) * size, oy + y * size)), t);
    if (s.pending.length > 0 && t - lastUp >= rules.glyphPauseMs) s = flush(s, rules);
    lastUp = pts[pts.length - 1]!.t!;
    s = penUp(s, pts, lastUp, rules);
    t = lastUp + 240;
  }
  s = flush(s, rules);
  const asked = s.questions.find((q) => q.kind !== "lonePairs" && q.kind !== "plusCharge") ?? null;
  while (s.questions.length > 0) {
    const q = s.questions[0]!;
    const mine = q.choices.find((c) => c.id === letter.want || (c.id === "letter" && letter.want === "O") || (c.id === "plus" && letter.want === "+"));
    s = answer(s, q.kind === "lonePairs" ? "hide" : (mine?.id ?? q.choices[0]!.id), rules);
  }
  const atom = s.sketch.atoms.find((a) => a.id === end.id);
  const right = s.sketch.atoms.length === 2 && s.sketch.bonds.length === 1 && s.ink.length === 0 && (letter.want === "+" ? atom?.charge === 1 && atom.el === "C" : atom?.el === letter.want && atom.charge === 0);
  return { right, asked: asked !== null };
}

describe("gap 2: letters written at finger size", () => {
  it("reads most letters 46 to 62 px tall, asks about most of the rest, and rarely gets one wrong in silence", () => {
    let total = 0;
    let silentRight = 0;
    let rightAfterAsk = 0;
    const wrong: string[] = [];
    for (const letter of SECOND_HAND_LETTERS.filter((l) => l.want !== "+"))
      for (let r = 0; r < 6; r++) {
        const size = 46 + r * 3;
        const got = writeBig(letter, size, 700 + r);
        total++;
        if (got.right && !got.asked) silentRight++;
        else if (got.right) rightAfterAsk++;
        else if (!got.asked) wrong.push(`${letter.name} ${size}px`);
      }
    // Before fix round 3: 40% right and 45% wrong in silence at these sizes (the review's let4 probe).
    expect(silentRight / total, wrong.join("; ")).toBeGreaterThanOrEqual(0.7);
    expect((silentRight + rightAfterAsk) / total, wrong.join("; ")).toBeGreaterThanOrEqual(0.85);
    expect(wrong.length / total, wrong.join("; ")).toBeLessThanOrEqual(0.08);
  }, 30_000);

  it("does not fold the bond just drawn into a letter written straight after it at its end", () => {
    // The browser check found this: a bond, then 0.4 s later a big letter at its end. The bond is held as a possible
    // letter stroke for the pause; the letter is past its end, so it is a letter of its own.
    let right = 0;
    let total = 0;
    for (const name of ["N, three strokes", "H, three strokes", "Cl", "F, three strokes", "Br"]) {
      const letter = SECOND_HAND_LETTERS.find((l) => l.name === name)!;
      for (let r = 0; r < 4; r++) {
        total++;
        if (writeBig(letter, 50 + r * 3, 900 + r, RULES, 700).right) right++;
      }
    }
    expect(right / total).toBeGreaterThanOrEqual(0.85);
  });

  it("reads a 52 px three-stroke N beside a bond as nitrogen, not a chain", () => {
    const n = SECOND_HAND_LETTERS.find((l) => l.name === "N, three strokes")!;
    expect(writeBig(n, 52, 11).right).toBe(true);
  });

  it("still turns the first stroke into a bond in under a frame: a big upright stroke is a bond until a letter takes it back", () => {
    const s = penUp(EMPTY_SESSION, Array.from({ length: 21 }, (_v, i) => ({ x: 300, y: 200 + i * 2.6, t: i * 8 })), 160, RULES);
    expect(s.sketch.bonds).toHaveLength(1);
    expect(s.tentative).not.toBeNull();
  });
});

describe("gap 2: finger-size letters do not get in the way of drawing", () => {
  /** A molecule drawn bond by bond, one stroke each, 150 ms apart, with some second lines for double bonds. */
  function bondByBond(seed: number, rules: Rules): Session {
    const hand = secondHand(seed);
    let s = EMPTY_SESSION;
    let t = 0;
    let at = P(200, 300);
    const done: [Pt, Pt][] = [];
    for (let i = 0; i < 6; i++) {
      // Zig-zag at 30 degrees, now and then a branch straight up or down, now and then a second line.
      const deg = i % 2 === 0 ? -30 : 30;
      const choice = hand.rnd();
      const next = choice < 0.2 ? P(at.x, at.y + (hand.rnd() < 0.5 ? -B : B)) : P(at.x + B * Math.cos((deg * Math.PI) / 180), at.y + B * Math.sin((deg * Math.PI) / 180));
      // The pen lands up to 12 px from the atom, as a quick hand does.
      const miss = hand.rnd() * 12;
      const turn = hand.rnd() * 2 * Math.PI;
      const pts = hand.stroke([P(at.x + miss * Math.cos(turn), at.y + miss * Math.sin(turn)), next], t, 1.5);
      t = pts[pts.length - 1]!.t! + 150;
      s = penUp(s, pts, t - 150, rules);
      done.push([at, next]);
      if (hand.rnd() < 0.3) {
        // A second line 8 px beside it, a little shorter.
        const dx = next.x - at.x;
        const dy = next.y - at.y;
        const len = Math.hypot(dx, dy);
        const nx = (-dy / len) * 8;
        const ny = (dx / len) * 8;
        const second = hand.stroke([P(at.x + dx * 0.15 + nx, at.y + dy * 0.15 + ny), P(at.x + dx * 0.85 + nx, at.y + dy * 0.85 + ny)], t, 1);
        t = second[second.length - 1]!.t! + 150;
        s = penUp(s, second, t - 150, rules);
      }
      if (choice >= 0.2) at = next;
    }
    return flush(s, rules);
  }

  it("rarely asks about a letter, and answering No gives the same molecule as with finger-size letters switched off", () => {
    const off: Rules = { ...RULES, letterMax: RULES.small };
    let asked = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let on = bondByBond(seed, RULES);
      const without = bondByBond(seed, off);
      if (on.questions.some((q) => q.kind === "letterOrNot")) asked++;
      // The student says it is not a letter.
      while (on.questions.some((q) => q.kind === "letterOrNot")) {
        const q = on.questions[0]!;
        on = q.kind === "letterOrNot" ? answer(on, "no", RULES) : { ...on, questions: [...on.questions.slice(1), q] };
      }
      expect(on.questions.filter((q) => q.kind !== "lonePairs").length, `seed ${seed}`).toBe(without.questions.filter((q) => q.kind !== "lonePairs").length);
      // The same atoms and bonds; the atoms may be numbered in another order after the strokes are read again.
      expect(shapeOf(on.sketch), `seed ${seed}`).toEqual(shapeOf(without.sketch));
    }
    // Measured 4 in 200 when this was written, on drawings with upright bonds and quick second lines beside them.
    expect(asked).toBeLessThanOrEqual(8);
  }, 30_000);
});


describe("gap 3: Tidy, and a ring closed by hand", () => {
  const lengths = (s: Sketch) =>
    s.bonds.map((b) => {
      const p = s.atoms.find((a) => a.id === b.a)!;
      const q = s.atoms.find((a) => a.id === b.b)!;
      return Math.hypot(p.x - q.x, p.y - q.y);
    });
  const line = (a: Pt, b: Pt, t0 = 0): Pt[] => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, y: a.y + ((b.y - a.y) * i) / 20, t: t0 + i * 8 }));

  it("makes a five-bond zig-zag closed with one stroke a regular six ring, and the chip takes it back", () => {
    const zig = [P(100, 228), P(148.5, 200), P(197, 228), P(245.5, 200), P(294, 228), P(342.5, 200)];
    let s = penUp(EMPTY_SESSION, zig.flatMap((p, i) => (i === 0 ? [] : line(zig[i - 1]!, p, i * 200).slice(i === 1 ? 0 : 1))), 1200, RULES);
    s = flush(s, RULES);
    const a = s.sketch.atoms;
    s = penUp(s, line(a[a.length - 1]!, a[0]!, 5000), 5200, RULES);
    expect(toSmiles(s.sketch)).toBe("C1CCCCC1");
    for (const len of lengths(s.sketch)) expect(Math.abs(len - B)).toBeLessThan(1);
    expect(s.last?.label).toBe("Ring closed and tidied");
    const back = undoSnap(s);
    expect(back.sketch.bonds).toHaveLength(5);
  });

  it("lays a messy chain out at one bond length and 120 degrees, in the same place", () => {
    let k = EMPTY_SKETCH;
    k = addChain(k, [P(100, 300), P(140, 270), P(210, 300), P(240, 240), P(300, 260)], RULES);
    const s = tidyUp({ ...EMPTY_SESSION, sketch: k }, RULES);
    expect(s.last?.label).toBe("Tidied");
    for (const len of lengths(s.sketch)) expect(Math.abs(len - B) / B).toBeLessThan(0.02);
    // Every middle atom: 120 degrees between its two bonds.
    for (const atom of s.sketch.atoms) {
      const nb = s.sketch.bonds.filter((b) => b.a === atom.id || b.b === atom.id).map((b) => s.sketch.atoms.find((x) => x.id === (b.a === atom.id ? b.b : b.a))!);
      if (nb.length !== 2) continue;
      const u = Math.atan2(nb[0]!.y - atom.y, nb[0]!.x - atom.x);
      const v = Math.atan2(nb[1]!.y - atom.y, nb[1]!.x - atom.x);
      const angle = (Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v))) * 180) / Math.PI;
      expect(Math.abs(angle - 120)).toBeLessThan(3);
    }
    const cx = (t: Sketch) => t.atoms.reduce((sum, a) => sum + a.x, 0) / t.atoms.length;
    expect(Math.abs(cx(s.sketch) - cx(k))).toBeLessThan(2);
    expect(undoSnap(s).sketch).toBe(k);
  });

  it("never changes what a drawing reads as, and evens out the bonds of 95% of random drawings", () => {
    let n = 0;
    let even = 0;
    for (const d of drawnHydrogenDrawings(1500)) {
      if (!checkSketch(d.sketch).ok || d.sketch.bonds.length === 0) continue;
      n++;
      const s = tidyUp({ ...EMPTY_SESSION, sketch: d.sketch }, RULES);
      expect(toSmiles(s.sketch), d.name).toBe(toSmiles(d.sketch));
      if (lengths(s.sketch).every((len) => Math.abs(len - B) / B < 0.05)) even++;
    }
    expect(even / n).toBeGreaterThan(0.95);
  }, 60_000);

  it("keeps every wedge's hand and every double bond's side, or leaves the drawing as it was", () => {
    for (const [name, k] of cases) {
      const s = tidyUp({ ...EMPTY_SESSION, sketch: k }, RULES);
      expect(toSmiles(s.sketch), name).toBe(toSmiles(k));
    }
  });
});

describe("gap 6: a 30 px flat stroke does not wait", () => {
  const line = (a: Pt, b: Pt, t0 = 0): Pt[] => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, y: a.y + ((b.y - a.y) * i) / 20, t: t0 + i * 8 }));

  it("snaps it to a bond on pen up, away from any atom", () => {
    const s = penUp(EMPTY_SESSION, line(P(100, 200), P(130, 201)), 160, RULES);
    expect(s.pending).toHaveLength(0);
    expect(s.sketch.bonds).toHaveLength(1);
    expect(s.tentative).not.toBeNull();
  });

  it("still lets the next stroke make it a plus sign", () => {
    let s = penUp(EMPTY_SESSION, line(P(100, 200), P(130, 200)), 160, RULES);
    s = penUp(s, line(P(115, 185), P(115, 215), 300), 460, RULES);
    s = flush(s, RULES);
    // A plus with no atom near is kept as ink with a plain note; it is not a bond any more.
    expect(s.sketch.bonds).toHaveLength(0);
  });
});
