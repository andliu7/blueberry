/**
 * The sketch pad, fix round 4 (24 Dec 2026): one block per finding of the
 * round 4 review (reports/gauntlet-dec21/sketch/round4/REVIEW.md). Probes with
 * RDKit behind them live in reports/gauntlet-dec21/sketch/round5/scripts/
 * (tidyst.ts + tidyst.py hold every kept Tidy to RDKit's molfile InChI).
 * Nothing chemical is typed here from memory: names come from
 * names.generated.ts (PubChem names, RDKit structures).
 */
import { describe, expect, it } from "vitest";

import { checkSketch, samePicture, stereoPicture, toSmiles } from "../sandbox/sketch/chem";
import { addBond, addRing, aromaticRing, setBondKind, setElement } from "../sandbox/sketch/graph";
import { plainName } from "../sandbox/sketch/names";
import { answer, EMPTY_SESSION, flush, flushDue, keptTidy, penUp, tidyUp, undoSnap, type Session } from "../sandbox/sketch/session";
import { tidyLayout } from "../sandbox/sketch/tidy";
import { EMPTY_SKETCH, RULES, type Pt, type Sketch } from "../sandbox/sketch/types";

const B = RULES.bond;

/** A small repeatable random number source. */
function seeded(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

describe("chemistry: Tidy never changes which stereoisomer the drawing shows", () => {
  /** Messy random drawings with wedges, dashes, double bonds and drawn H, the way the round 4 review made them. */
  function messy(seed: number, count: number): Sketch[] {
    const rnd = seeded(seed);
    const ri = (n: number) => Math.floor(rnd() * n);
    const heavy = ["C", "C", "C", "C", "N", "O", "Cl", "Br", "F"] as const;
    const out: Sketch[] = [];
    for (let trial = 0; trial < count; trial++) {
      let s: Sketch = EMPTY_SKETCH;
      const steps = 2 + ri(5);
      for (let k = 0; k < steps; k++) {
        const base: Pt = s.atoms.length > 0 ? s.atoms[ri(s.atoms.length)]! : { x: 300, y: 300 };
        const ang = (ri(12) * Math.PI) / 6 + (rnd() - 0.5) * 0.6;
        const L = B * (0.6 + rnd() * 0.9);
        if (ri(5) < 4) s = addBond(s, base, { x: base.x + Math.cos(ang) * L, y: base.y + Math.sin(ang) * L }, RULES);
        else {
          const n = 3 + ri(4);
          const r = B / (2 * Math.sin(Math.PI / n));
          s = addRing(s, Array.from({ length: n }, (_v, i) => ({ x: base.x + r + r * Math.cos(Math.PI + (i * 2 * Math.PI) / n), y: base.y + r * Math.sin(Math.PI + (i * 2 * Math.PI) / n) })), RULES);
        }
      }
      for (const a of s.atoms) if (rnd() < 0.15) s = setElement(s, a.id, heavy[ri(heavy.length)]!);
      for (let k = 0; k < ri(4) && s.atoms.length > 0; k++) {
        const a = s.atoms[ri(s.atoms.length)]!;
        const ang = (ri(12) * Math.PI) / 6;
        const before = s.atoms.length;
        s = addBond(s, a, { x: a.x + Math.cos(ang) * B * 0.7, y: a.y + Math.sin(ang) * B * 0.7 }, RULES, rnd() < 0.4 ? (rnd() < 0.5 ? "wedge" : "dash") : "none");
        if (s.atoms.length > before) s = setElement(s, s.atoms[s.atoms.length - 1]!.id, "H");
      }
      for (let k = 0; k < 1 + ri(3) && s.bonds.length > 0; k++) s = setBondKind(s, s.bonds[ri(s.bonds.length)]!.id, (["wedge", "dash", "double", "wedge"] as const)[ri(4)]!);
      if (checkSketch(s).ok) out.push(s);
    }
    return out;
  }

  it("keeps a tidy only when every wedged hand and every double bond's sides read the same, and still tidies most drawings", () => {
    let kept = 0;
    let caught = 0;
    let clear = 0;
    let clearKept = 0;
    for (const s of messy(555, 1500)) {
      const raw = tidyLayout(s, RULES);
      const tidy = keptTidy(s, raw);
      // The round 4 review's error: the SMILES agreed (it carries no stereo where a wedge was declined) but the picture did not.
      if (toSmiles(raw) === toSmiles(s) && !samePicture(stereoPicture(raw), stereoPicture(s)) && tidy !== raw) caught++;
      const readable = !stereoPicture(s).some((t) => t.endsWith("?"));
      if (readable) clear++;
      if (tidy === null) continue;
      kept++;
      if (readable) clearKept++;
      expect(toSmiles(tidy)).toBe(toSmiles(s));
      expect(samePicture(stereoPicture(tidy), stereoPicture(s))).toBe(true);
    }
    expect(caught).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(400);
    // Measured 96% when this was written. A wedge the pad cannot read is never tidied (its notice is already on screen).
    expect(clearKept / clear).toBeGreaterThan(0.9);
  }, 30_000);

  it("says so in plain words and changes nothing when it refuses", () => {
    const refused = messy(555, 1500).find((s) => keptTidy(s, tidyLayout(s, RULES)) === null && toSmiles(tidyLayout(s, RULES)) === toSmiles(s))!;
    expect(refused).toBeDefined();
    const s: Session = { ...EMPTY_SESSION, sketch: refused };
    const after = tidyUp(s, RULES);
    expect(after.sketch).toBe(refused);
    expect(after.note).toBe("Tidying could change what the wedges or the double bonds show, so the drawing is left as it is.");
  }, 30_000);

  it("reads a mirror-image layout as the same picture for cis and trans, and as the other hand for a wedge", () => {
    // trans-2-butene drawn as a zig-zag, and its mirror image left to right.
    let s = addBond(EMPTY_SKETCH, { x: 100, y: 200 }, { x: 148.5, y: 172 }, RULES);
    s = addBond(s, s.atoms[1]!, { x: 197, y: 200 }, RULES);
    s = addBond(s, s.atoms[2]!, { x: 245.5, y: 172 }, RULES);
    s = setBondKind(s, s.bonds[1]!.id, "double");
    const mirror: Sketch = { ...s, atoms: s.atoms.map((a) => ({ ...a, x: 400 - a.x })) };
    expect(samePicture(stereoPicture(mirror), stereoPicture(s))).toBe(true);
    // The cis form (last carbon swung below the line) is another picture.
    const cis: Sketch = { ...s, atoms: s.atoms.map((a, i) => (i === 3 ? { ...a, y: 228 } : a)) };
    expect(samePicture(stereoPicture(cis), stereoPicture(s))).toBe(false);
  });
});

describe("gap 1: a chain drawn bond by bond stays one chain whatever the hand's bond length", () => {
  /** The review's cont.ts: four strokes, each started where the hand's last stroke ended, not on the clean atom. */
  function chain(scale: number, seed: number, heading = 0, gapMs = 900): string {
    const rnd = seeded(seed);
    const line = (a: Pt, b: Pt) => Array.from({ length: 21 }, (_v, i) => ({ x: a.x + ((b.x - a.x) * i) / 20 + (rnd() - 0.5), y: a.y + ((b.y - a.y) * i) / 20 + (rnd() - 0.5) }));
    let s = EMPTY_SESSION;
    let p: Pt = { x: 300, y: 300 };
    let now = 0;
    for (let k = 0; k < 4; k++) {
      const ang = heading + ((k % 2 ? 30 : -30) * Math.PI) / 180 + (rnd() - 0.5) * 0.3;
      const L = B * scale * (0.9 + rnd() * 0.2);
      const q = { x: p.x + Math.cos(ang) * L, y: p.y + Math.sin(ang) * L };
      now += gapMs;
      s = flush(penUp(s, line(p, q), now, RULES), RULES);
      p = { x: q.x + (rnd() - 0.5) * 4, y: q.y + (rnd() - 0.5) * 4 };
    }
    return toSmiles(s.sketch);
  }

  for (const scale of [0.8, 1, 1.2, 1.4, 1.6]) {
    it(`strokes ${scale} of a bond long make one five-carbon chain (40 hands)`, () => {
      let one = 0;
      for (let seed = 1; seed <= 40; seed++) if (chain(scale, seed * 7919) === "CCCCC") one++;
      // The review measured 24, 200, 40, 0 and 0 in 200 at these scales. 200 in 200 at each when this was written.
      expect(one).toBeGreaterThanOrEqual(39);
    });
  }

  it("works heading any way, not only to the right", () => {
    let one = 0;
    for (let seed = 1; seed <= 60; seed++) if (chain(1.4, seed * 104729, (seed * 2 * Math.PI) / 60) === "CCCCC") one++;
    expect(one).toBeGreaterThanOrEqual(57);
  });

  it("gives the chip the stroke exactly as drawn, though it was read from the atom", () => {
    let s = flush(penUp(EMPTY_SESSION, [{ x: 300, y: 300 }, { x: 345, y: 274 }, { x: 390, y: 248 }], 900, RULES), RULES);
    const raw = [{ x: 392, y: 249 }, { x: 437, y: 275 }, { x: 482, y: 301 }];
    s = flush(penUp(s, raw, 1800, RULES), RULES);
    expect(toSmiles(s.sketch)).toBe("CCC");
    const back = undoSnap(s);
    expect(back.ink[back.ink.length - 1]!.points).toEqual(raw);
  });
});

describe("gap 3: a shallow arc on a molecule is never a silent bond", () => {
  function chainSession(): Session {
    const pts: Pt[] = [];
    const corners = [{ x: 100, y: 328 }, { x: 148.5, y: 300 }, { x: 197, y: 328 }, { x: 245.5, y: 300 }, { x: 294, y: 328 }];
    for (let i = 1; i < corners.length; i++) for (let k = i === 1 ? 0 : 1; k <= 16; k++) pts.push({ x: corners[i - 1]!.x + ((corners[i]!.x - corners[i - 1]!.x) * k) / 16, y: corners[i - 1]!.y + ((corners[i]!.y - corners[i - 1]!.y) * k) / 16 });
    return flush(penUp(EMPTY_SESSION, pts, 0, RULES), RULES);
  }
  /** An arc from p to q sweeping `sweep` degrees, bowing to `side`. */
  function arc(p: Pt, q: Pt, sweep: number, side: number): Pt[] {
    const ch = Math.hypot(q.x - p.x, q.y - p.y);
    const R = ch / (2 * Math.sin((sweep * Math.PI) / 360));
    const ux = (q.x - p.x) / ch;
    const uy = (q.y - p.y) / ch;
    const h = Math.sqrt(R * R - (ch * ch) / 4);
    const cx = (p.x + q.x) / 2 + side * uy * h;
    const cy = (p.y + q.y) / 2 - side * ux * h;
    const a0 = Math.atan2(p.y - cy, p.x - cx);
    let d = Math.atan2(q.y - cy, q.x - cx) - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Array.from({ length: 25 }, (_v, i) => ({ x: cx + R * Math.cos(a0 + (d * i) / 24), y: cy + R * Math.sin(a0 + (d * i) / 24), t: i * 8 }));
  }

  it("reads a 50 degree arc from a bond's middle as an arrow, and asks about one from an atom into space", () => {
    for (const side of [1, -1]) {
      const s = chainSession();
      const [a1, a2, a3] = [s.sketch.atoms[1]!, s.sketch.atoms[2]!, s.sketch.atoms[3]!];
      const fromMiddle = flush(penUp(s, arc({ x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2 }, a3, 50, side), 5000, RULES), RULES);
      expect(fromMiddle.sketch.arrows).toHaveLength(1);
      expect(fromMiddle.sketch.bonds.every((b) => b.order === 1)).toBe(true);
      const intoSpace = flush(penUp(s, arc(a1, { x: a1.x + 10, y: a1.y - B }, 50, side), 5000, RULES), RULES);
      expect(intoSpace.questions[0]?.text).toBe("Is this a bond or an arrow?");
      expect(intoSpace.sketch.bonds).toHaveLength(4);
    }
  });

  it("still reads a slightly curved second line beside a bond as a double bond", () => {
    const s = chainSession();
    const [p, q] = [s.sketch.atoms[1]!, s.sketch.atoms[2]!];
    const L = Math.hypot(q.x - p.x, q.y - p.y);
    const n = { x: (-(q.y - p.y) / L) * 9, y: ((q.x - p.x) / L) * 9 };
    const from = { x: p.x + (q.x - p.x) * 0.18 + n.x, y: p.y + (q.y - p.y) * 0.18 + n.y };
    const to = { x: p.x + (q.x - p.x) * 0.82 + n.x, y: p.y + (q.y - p.y) * 0.82 + n.y };
    const after = flush(penUp(s, arc(from, to, 25, 1), 5000, RULES), RULES);
    expect(after.questions).toHaveLength(0);
    expect(after.sketch.bonds.filter((b) => b.order === 2)).toHaveLength(1);
  });
});

describe("gap 2: finger-size letters a stroke at a time ask before they become something else", () => {
  type XY = [number, number];
  const arcXY = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 16): XY[] =>
    Array.from({ length: n + 1 }, (_v, i) => {
      const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as XY;
    });
  // The round 4 review's hardest shapes (let4.ts), unit box, y down.
  const SHAPES: Record<string, { want: string; s: XY[][] }> = {
    "F, top and stem in one, bar after": { want: "F", s: [[[0.6, 0], [0, 0], [0, 1]], [[0, 0.48], [0.44, 0.48]]] },
    "F, bars first then stem": { want: "F", s: [[[0, 0], [0.6, 0.02]], [[0, 0.5], [0.42, 0.5]], [[0.02, 0], [0, 1]]] },
    "S, tall and thin": { want: "S", s: [[...arcXY(0.25, 0.25, 0.22, 0.25, -20, -260, 10), ...arcXY(0.25, 0.75, 0.22, 0.25, -100, 140, 10)]] },
    "Br, B in one stroke": { want: "Br", s: [[[0, 0], [0, 1], [0, 0], [0.35, 0.05], [0.4, 0.25], [0.02, 0.5], [0.45, 0.62], [0.48, 0.88], [0, 1]], [[0.7, 0.5], [0.7, 1], [0.7, 0.7], [0.84, 0.54], [0.98, 0.58]]] },
    "Br, B stem and bumps, r one stroke": { want: "Br", s: [[[0, 0], [0, 1]], [...arcXY(0, 0.25, 0.4, 0.25, -90, 90, 8), ...arcXY(0, 0.75, 0.45, 0.25, -90, 90, 8)], [[0.68, 0.5], [0.68, 1], [0.68, 0.7], [0.8, 0.54], [0.96, 0.56]]] },
    "N, wide, one stroke": { want: "N", s: [[[0, 1], [0, 0], [0.85, 1], [0.85, 0]]] },
  };

  /** A bond pointing `deg`, then the letter written just past its end at finger size, strokes 260 ms apart, the pause over. */
  function writeLetter(shape: { want: string; s: XY[][] }, deg: number, h: number, r: number, seed: number): { s: Session; end: number } {
    const rnd = seeded(seed);
    const gauss = () => {
      let t = 0;
      for (let i = 0; i < 6; i++) t += rnd();
      return (t - 3) / 0.7071;
    };
    const hand = (poly: XY[], t0: number): Pt[] => {
      const out: Pt[] = [];
      let t = t0;
      for (let i = 1; i < poly.length; i++) {
        const [ax, ay] = poly[i - 1]!;
        const [bx, by] = poly[i]!;
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 3));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          out.push({ x: ax + ((bx - ax) * k) / n + gauss() * 0.4, y: ay + ((by - ay) * k) / n + gauss() * 0.4, t: Math.round(t) });
          t += 8;
        }
      }
      return out;
    };
    const rad = (deg * Math.PI) / 180;
    const a0 = { x: 220, y: 280 };
    const e0 = { x: a0.x + Math.cos(rad) * B * 1.05, y: a0.y + Math.sin(rad) * B * 1.05 };
    let s = flush(penUp(EMPTY_SESSION, hand([[a0.x, a0.y], [e0.x, e0.y]], 0), 300, RULES), RULES);
    const end = s.sketch.atoms.reduce((p, q) => (Math.hypot(p.x - e0.x, p.y - e0.y) < Math.hypot(q.x - e0.x, q.y - e0.y) ? p : q));
    const shear = ((r % 3) - 1) * 0.12;
    const rot = (((r % 4) - 1.5) * 5 * Math.PI) / 180;
    const w = Math.max(...shape.s.flat().map((p) => p[0])) * h;
    const off = 8 + Math.max(w, h) / 2;
    const cx = end.x + Math.cos(rad) * off;
    const cy = end.y + Math.sin(rad) * off + (r % 2 ? 2 : -2);
    let t = 3000;
    for (const st of shape.s) {
      const pts = hand(
        st.map(([x, y]) => {
          const X = (x + (1 - y) * shear) * h - w / 2;
          const Y = y * h - h / 2;
          return [cx + X * Math.cos(rot) - Y * Math.sin(rot), cy + X * Math.sin(rot) + Y * Math.cos(rot)] as XY;
        }),
        t,
      );
      const due = flushDue(s, RULES);
      if (due !== null && due <= t) s = flush(s, RULES);
      s = penUp(s, pts, pts[pts.length - 1]!.t!, RULES);
      t = pts[pts.length - 1]!.t! + 260;
    }
    return { s: flush(s, RULES), end: end.id };
  }

  /** Right with no question, right after a question, or wrong in silence. */
  function write(shape: { want: string; s: XY[][] }, deg: number, h: number, r: number, seed: number): "right" | "asked" | "silent" {
    let { s } = writeLetter(shape, deg, h, r, seed);
    const { end } = writeLetter(shape, deg, h, r, seed);
    let asked = false;
    while (s.questions.length > 0) {
      const q = s.questions[0]!;
      if (q.kind !== "plusCharge") asked = true;
      s = answer(s, q.choices.find((c) => c.id === shape.want)?.id ?? q.choices[0]!.id, RULES);
    }
    const e2 = s.sketch.atoms.find((a) => a.id === end);
    const good = s.sketch.atoms.length === 2 && s.sketch.bonds.length === 1 && s.ink.length === 0 && e2?.el === shape.want && e2.charge === 0;
    return good ? (asked ? "asked" : "right") : "silent";
  }

  it("asks 'Is this the letter X?' instead of leaving a bond, a chain, an arrow or a charge in silence", () => {
    const tally = { right: 0, asked: 0, silent: 0 };
    const misses: string[] = [];
    for (const [name, shape] of Object.entries(SHAPES))
      for (const deg of [0, -30])
        for (let r = 0; r < 8; r++) {
          const h = [42, 46, 50, 56][r % 4]!;
          const got = write(shape, deg, h, r, 1000 + r * 31 + deg);
          tally[got]++;
          if (got === "silent") misses.push(`${name} ${deg} h=${h}`);
        }
    // 96 letters. The round 4 review had 25 of its 72 like these wrong in silence. 1 when this was written.
    expect(misses.length, misses.join("; ")).toBeLessThanOrEqual(3);
    expect(tally.right + tally.asked).toBeGreaterThanOrEqual(93);
  }, 60000);

  it("puts the letter on the bond's end when the answer is yes, and leaves the drawing as it was when it is no", () => {
    // A hand where the strokes were first read as something else and the pad asks on looking back.
    let hit: { s: Session; end: number; want: string } | null = null;
    for (const shape of Object.values(SHAPES))
      for (let r = 0; r < 24 && hit === null; r++) {
        const w = writeLetter(shape, -30, [46, 50, 56, 62][r % 4]!, r, 500 + r);
        if (w.s.questions[0]?.base !== undefined) hit = { ...w, want: shape.want };
      }
    expect(hit).not.toBeNull();
    const { s, end, want } = hit!;
    expect(s.questions[0]!.text).toBe(`Is this the letter ${want}?`);
    const yes = answer(s, want, RULES);
    expect(yes.sketch.atoms.find((a) => a.id === end)?.el).toBe(want);
    expect(yes.sketch.bonds).toHaveLength(1);
    expect(yes.sketch.arrows).toHaveLength(0);
    expect(yes.sketch.atoms.every((a) => a.charge === 0)).toBe(true);
    const no = answer(s, "no", RULES);
    expect(no.sketch).toBe(s.sketch);
    expect(no.questions).toHaveLength(s.questions.length - 1);
  });

  it("does not ask about a chain drawn quickly bond by bond", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rnd = seeded(seed);
      let s = EMPTY_SESSION;
      let p: Pt = { x: 300, y: 300 };
      let now = 0;
      for (let k = 0; k < 4; k++) {
        const ang = ((k % 2 ? 30 : -30) * Math.PI) / 180;
        const q = { x: p.x + Math.cos(ang) * B, y: p.y + Math.sin(ang) * B };
        now += 500;
        s = penUp(s, Array.from({ length: 15 }, (_v, i) => ({ x: p.x + ((q.x - p.x) * i) / 14 + (rnd() - 0.5), y: p.y + ((q.y - p.y) * i) / 14 + (rnd() - 0.5) })), now, RULES);
        p = q;
      }
      s = flush(s, RULES);
      expect(s.questions.filter((q) => q.kind === "letterOrNot"), `seed ${seed}`).toHaveLength(0);
    }
  });
});

describe("small items", () => {
  it("names a hand-drawn cyclohexane and benzene from the generated name list", () => {
    const corners = Array.from({ length: 6 }, (_v, i) => ({ x: 300 + B * Math.cos((i * Math.PI) / 3 + Math.PI / 6), y: 300 + B * Math.sin((i * Math.PI) / 3 + Math.PI / 6) }));
    const ring = addRing(EMPTY_SKETCH, corners, RULES);
    expect(plainName(toSmiles(ring))).toBe("cyclohexane");
    const benzene = aromaticRing(ring, { x: 300, y: 300 }, RULES)!;
    expect(plainName(toSmiles(benzene))).toBe("benzene");
    expect(plainName("CCO.C")).toBeNull();
  });

  it("names toluene whichever way round its ring's double bonds were drawn", () => {
    expect(plainName("CC1=CC=CC=C1")).toBe("toluene");
    expect(plainName("CC1C=CC=CC=1")).toBe("toluene");
    expect(plainName("CC1=C(C)C=CC=C1")).toBe("1,2-xylene");
    expect(plainName("CC1=CC=CC=C1C")).toBe("1,2-xylene");
  });
});
