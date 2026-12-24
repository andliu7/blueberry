/**
 * Writes the sketch pad's test strokes: src/game/test/sketchStrokes.fixture.json.
 *
 * Each fixture is a short drawing session (strokes with times) made by a hand
 * model from ideal shapes: uneven pen speed, a slow wobble, fine jitter, a hook
 * at pen down or pen up, ends that miss their mark, a tilt and a size error.
 * The letters are drawn in their own hand-written shapes, not the recognizer's
 * templates. The file is frozen: tests read it, they never regenerate it.
 *
 * `reference` is the molecule the drawing is meant to be, typed here by hand
 * as SMILES. scripts/check_sketch_molecules.py holds our output to it with RDKit.
 *
 * Real strokes can be added to the "recorded" list in the JSON by hand: open
 * #/app/sandbox/sketch?record=1 and press "Copy strokes".
 *
 * Run from the repo root:  node scripts/gen_sketch_fixtures.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const OUT = new URL("../src/game/test/sketchStrokes.fixture.json", import.meta.url);
const B = 56;
const DX = B * Math.cos(Math.PI / 6);
const DY = B / 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, lo, hi) => lo + (hi - lo) * r();
const round1 = (v) => Math.round(v * 10) / 10;

/** Points every ~`gap` px along a polyline, with the pen slowing at corners (more points there). */
function sample(poly, gap, r) {
  const out = [];
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1];
    const b = poly[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(len / (gap * between(r, 0.7, 1.4))));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

/** One ideal polyline through a human hand. `level` scales every error. */
function messy(poly, r, level = 1, small = false) {
  const total = poly.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - poly[i].x, p.y - poly[i].y), 0);
  let pts = sample(poly, small ? 2.2 : 3.2, r);
  // Slow wobble across the stroke, plus fine jitter.
  const amp = (small ? between(r, 0.4, 1.0) : between(r, 1.2, 2.6)) * level;
  const waves = between(r, 0.6, 1.6);
  const phase = between(r, 0, Math.PI * 2);
  let run = 0;
  pts = pts.map((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const o = pts[Math.max(i - 1, 0)];
    const dx = q.x - o.x;
    const dy = q.y - o.y;
    const len = Math.hypot(dx, dy) || 1;
    if (i > 0) run += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    const w = amp * Math.sin((run / total) * Math.PI * 2 * waves + phase);
    const j = (small ? 0.3 : 0.55) * level;
    return { x: p.x + (-dy / len) * w + between(r, -j, j), y: p.y + (dx / len) * w + between(r, -j, j) };
  });
  // Tilt and size error about the stroke's middle.
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const tilt = (between(r, -5, 5) * level * Math.PI) / 180;
  const scale = 1 + between(r, -0.07, 0.07) * level;
  const shift = { x: between(r, -3, 3) * level * (small ? 0.4 : 1), y: between(r, -3, 3) * level * (small ? 0.4 : 1) };
  pts = pts.map((p) => {
    const x = (p.x - cx) * scale;
    const y = (p.y - cy) * scale;
    return { x: cx + x * Math.cos(tilt) - y * Math.sin(tilt) + shift.x, y: cy + x * Math.sin(tilt) + y * Math.cos(tilt) + shift.y };
  });
  // A hook where the pen lands or lifts.
  if (!small && r() < 0.45) {
    const end = pts[pts.length - 1];
    const before = pts[pts.length - 3] ?? pts[0];
    const a = Math.atan2(end.y - before.y, end.x - before.x) + ((between(r, 100, 150) * Math.PI) / 180) * (r() < 0.5 ? 1 : -1);
    const h = between(r, 3, 6);
    pts.push({ x: end.x + (Math.cos(a) * h) / 2, y: end.y + (Math.sin(a) * h) / 2 }, { x: end.x + Math.cos(a) * h, y: end.y + Math.sin(a) * h });
  }
  let t = 0;
  return pts.map((p) => ({ x: round1(p.x), y: round1(p.y), t: (t += Math.round(between(r, 6, 11))) }));
}

const arc = (cx, cy, rx, ry, a0, a1, n = 18) =>
  Array.from({ length: n + 1 }, (_v, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });

/** Hand-written letters, in a unit box (x 0..about 0.8, y 0..1). Not the recognizer's own shapes. */
const HAND = {
  O: [[...arc(0.4, 0.52, 0.36, 0.48, -110, 262)]],
  O2: [[...arc(0.42, 0.5, 0.42, 0.44, -60, -425)]],
  C: [[...arc(0.45, 0.5, 0.42, 0.5, -40, -300)]],
  N: [
    [
      { x: 0.02, y: 1 },
      { x: 0.06, y: 0.02 },
      { x: 0.62, y: 0.98 },
      { x: 0.66, y: 0 },
    ],
  ],
  N2: [
    [
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0.6, y: 1 },
    ],
    [
      { x: 0.6, y: 1 },
      { x: 0.62, y: 0.05 },
    ],
  ],
  H: [
    [
      { x: 0.02, y: 0 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0.62, y: 0.02 },
      { x: 0.6, y: 1 },
    ],
    [
      { x: 0, y: 0.52 },
      { x: 0.62, y: 0.48 },
    ],
  ],
  S: [[...arc(0.4, 0.26, 0.3, 0.24, -20, -250, 12), ...arc(0.42, 0.74, 0.3, 0.24, -80, 160, 12)]],
  F: [
    [
      { x: 0.62, y: 0.02 },
      { x: 0.03, y: 0 },
      { x: 0, y: 1 },
    ],
    [
      { x: 0.02, y: 0.48 },
      { x: 0.46, y: 0.46 },
    ],
  ],
  Cl: [[...arc(0.3, 0.62, 0.3, 0.38, -45, -305)], [
    { x: 0.8, y: 0 },
    { x: 0.78, y: 1 },
  ]],
  Br: [
    [
      { x: 0.02, y: 0 },
      { x: 0, y: 1 },
    ],
    [...arc(0.02, 0.26, 0.4, 0.25, -90, 90, 10), ...arc(0.02, 0.76, 0.46, 0.25, -90, 90, 10)],
    [{ x: 0.74, y: 0.5 }, { x: 0.74, y: 1 }, { x: 0.74, y: 0.66 }, ...arc(0.94, 0.72, 0.2, 0.2, 190, 300, 6)],
  ],
  I: [
    [
      { x: 0.3, y: 0 },
      { x: 0.32, y: 1 },
    ],
    [
      { x: 0, y: 0.02 },
      { x: 0.62, y: 0 },
    ],
    [
      { x: 0.02, y: 1 },
      { x: 0.6, y: 0.98 },
    ],
  ],
  "+": [
    [
      { x: 0, y: 0.5 },
      { x: 0.8, y: 0.48 },
    ],
    [
      { x: 0.4, y: 0.1 },
      { x: 0.42, y: 0.9 },
    ],
  ],
};

/** A letter's strokes at a place and height, through the hand model, with a shear the way a slanted hand writes. */
function letter(name, cx, cy, height, r, level = 1) {
  const shear = between(r, -0.18, 0.12) * level;
  const wide = 1 + between(r, -0.12, 0.15) * level;
  const strokes = HAND[name];
  const all = strokes.flat();
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x));
  const mid = (minX + maxX) / 2;
  return strokes.map((s) => messy(s.map((p) => ({ x: cx + ((p.x - mid) * wide + (p.y - 0.5) * shear) * height, y: cy + (p.y - 0.5) * height })), r, level, true));
}

const P = (x, y) => ({ x, y });
// A zig-zag backbone starting at (120, 220): even atoms low, odd atoms high.
const Z = (i) => P(120 + DX * i, i % 2 === 0 ? 220 : 220 - DY);
const hex = (cx, cy, start = -90) => Array.from({ length: 7 }, (_v, k) => P(cx + B * Math.cos(((start + 60 * k) * Math.PI) / 180), cy + B * Math.sin(((start + 60 * k) * Math.PI) / 180)));
const ngon = (n, cx, cy, start = -90) => {
  const R = B / (2 * Math.sin(Math.PI / n));
  return Array.from({ length: n + 1 }, (_v, k) => P(cx + R * Math.cos(((start + (360 / n) * k) * Math.PI) / 180), cy + R * Math.sin(((start + (360 / n) * k) * Math.PI) / 180)));
};
/** A stroke beside the line a-b, `off` px to its left, covering its middle 70%. */
const beside = (a, b, off) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = (-(b.y - a.y) / len) * off;
  const ny = ((b.x - a.x) / len) * off;
  const at = (t) => P(a.x + (b.x - a.x) * t + nx, a.y + (b.y - a.y) * t + ny);
  return [at(0.15), at(0.85)];
};
const curve = (a, b, bow) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  return Array.from({ length: 21 }, (_v, i) => {
    const t = i / 20;
    const h = 4 * t * (1 - t) * bow * len;
    return P(a.x + (b.x - a.x) * t + nx * h, a.y + (b.y - a.y) * t + ny * h);
  });
};

/**
 * The drawings. Each step is a bond-like stroke ("s", an ideal polyline) or a
 * letter ("g": name, where, height). `reference` is the intended molecule.
 */
const up = (p, n = 1) => P(p.x, p.y - B * n);
const SCENES = [
  { name: "ethane, one stroke", reference: "CC", steps: [["s", [P(120, 220), P(120 + DX, 220 - DY)]]] },
  { name: "ethane, flat stroke", reference: "CC", steps: [["s", [P(120, 220), P(176, 220)]]] },
  { name: "ethane, long sloppy stroke", reference: "CC", steps: [["s", [P(120, 220), P(120 + DX * 1.5, 220 - DY * 1.5)]]] },
  { name: "propane, zig-zag", reference: "CCC", steps: [["s", [Z(0), Z(1), Z(2)]]] },
  { name: "butane, zig-zag", reference: "CCCC", steps: [["s", [Z(0), Z(1), Z(2), Z(3)]]] },
  { name: "hexane, zig-zag", reference: "CCCCCC", steps: [["s", [Z(0), Z(1), Z(2), Z(3), Z(4), Z(5)]]] },
  { name: "propane, two strokes", reference: "CCC", steps: [["s", [Z(0), Z(1)]], ["s", [Z(1), Z(2)]]] },
  { name: "butane, strokes drawn backward", reference: "CCCC", steps: [["s", [Z(1), Z(0)]], ["s", [Z(2), Z(1)]], ["s", [Z(3), Z(2)]]] },
  { name: "isobutane, branch", reference: "CC(C)C", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", [Z(1), up(Z(1))]]] },
  { name: "cyclohexane, one loop", reference: "C1CCCCC1", steps: [["s", hex(240, 220)]] },
  { name: "cyclohexane, flat top", reference: "C1CCCCC1", steps: [["s", hex(240, 220, 0)]] },
  { name: "cyclopentane", reference: "C1CCCC1", steps: [["s", ngon(5, 240, 220)]] },
  { name: "cyclobutane", reference: "C1CCC1", steps: [["s", ngon(4, 240, 220, -45)]] },
  { name: "cyclopropane", reference: "C1CC1", steps: [["s", ngon(3, 240, 220)]] },
  { name: "methylcyclohexane", reference: "CC1CCCCC1", steps: [["s", hex(240, 220)], ["s", [P(240, 220 - B), P(240, 220 - 2 * B)]]] },
  { name: "ethene, second stroke beside", reference: "C=C", steps: [["s", [P(120, 220), P(176, 220)]], ["s", beside(P(120, 220), P(176, 220), 8)]] },
  { name: "ethyne, three strokes", reference: "C#C", steps: [["s", [P(120, 220), P(176, 220)]], ["s", beside(P(120, 220), P(176, 220), 8)], ["s", beside(P(120, 220), P(176, 220), -8)]] },
  { name: "propene", reference: "CC=C", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", beside(Z(1), Z(2), -8)]] },
  { name: "benzene, ring and three double bonds", reference: "c1ccccc1", steps: [["s", hex(240, 220)], ...[0, 2, 4].map((k) => ["s", beside(hex(240, 220)[k], hex(240, 220)[k + 1], 8)])] },
  { name: "decalin, two fused rings", reference: "C1CCC2CCCCC2C1", steps: [["s", hex(240, 220)], ["s", hex(240 + 2 * DX, 220)]] },
  { name: "ethanol", reference: "CCO", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "O", Z(2), 26]] },
  { name: "ethanol, other O", reference: "CCO", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "O2", P(Z(2).x + 5, Z(2).y + 3), 24]] },
  { name: "ethylamine", reference: "CCN", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "N", Z(2), 26]] },
  { name: "ethylamine, three-stroke N", reference: "CCN", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "N2", Z(2), 28]] },
  { name: "ethanethiol", reference: "CCS", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "S", Z(2), 28]] },
  { name: "fluoroethane", reference: "CCF", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "F", Z(2), 26]] },
  { name: "chloroethane", reference: "CCCl", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "Cl", P(Z(2).x + 6, Z(2).y), 28]] },
  { name: "bromoethane", reference: "CCBr", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "Br", P(Z(2).x + 8, Z(2).y), 28]] },
  { name: "propane with an H written", reference: "CCC", steps: [["s", [Z(0), Z(1), Z(2), Z(3)]], ["g", "H", Z(3), 26]] },
  { name: "acetone", reference: "CC(C)=O", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", [Z(1), up(Z(1))]], ["s", beside(Z(1), up(Z(1)), 8)], ["g", "O", up(Z(1)), 26]] },
  { name: "acetic acid", reference: "CC(=O)O", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", [Z(1), up(Z(1))]], ["s", beside(Z(1), up(Z(1)), -8)], ["g", "O", up(Z(1)), 24], ["g", "O", Z(2), 26]] },
  { name: "ethoxide", reference: "CC[O-]", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "O", Z(2), 26], ["s", [P(Z(2).x + 24, Z(2).y - 22), P(Z(2).x + 40, Z(2).y - 22)], "tiny"]] },
  { name: "ethylammonium", reference: "CC[NH3+]", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "N", Z(2), 26], ["g", "+", P(Z(2).x + 30, Z(2).y - 24), 16]] },
  { name: "tert-butyl cation", reference: "C[C+](C)C", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", [Z(1), up(Z(1))]], ["g", "+", P(Z(1).x + 4, Z(1).y + 24), 15]] },
  { name: "diethyl ether, O written first", reference: "CCOCC", steps: [["g", "O", Z(2), 26], ["s", [Z(0), Z(1), Z(2)]], ["s", [Z(2), Z(3), Z(4)]]] },
  { name: "butan-2-ol with a wedge", reference: "CCC(C)O", stereo: true, steps: [["s", [Z(0), Z(1), Z(2), Z(3)]], ["s", [Z(1), P(Z(1).x - 7, Z(1).y - B), P(Z(1).x + 7, Z(1).y - B), Z(1)]], ["g", "O", up(Z(1)), 24]] },
  { name: "a curved arrow alone", reference: "", arrows: 1, steps: [["s", curve(P(120, 240), P(260, 240), 0.32)]] },
  { name: "an arrow over a bond", reference: "CC", arrows: 1, steps: [["s", [P(120, 220), P(176, 220)]], ["s", curve(P(150, 205), P(260, 190), -0.3)]] },
  // Added 22 Dec 2026 (fix round 1). These drawings make the pad ask a question; `pick` is the answer the student gives
  // (without one the first choice is taken). They are appended so every earlier drawing keeps its strokes.
  { name: "trimethylsulfonium, the pad asks about +", reference: "C[S+](C)C", steps: [["s", [Z(0), Z(1), Z(2)]], ["s", [Z(1), up(Z(1))]], ["g", "S", Z(1), 26]] },
  { name: "a shallow arrow, asked and answered arrow", reference: "", arrows: 1, pick: { bondOrArrow: "arrow" }, steps: [["s", curve(P(120, 240), P(250, 240), 0.13)]] },
  { name: "a shallow stroke, asked and answered bond", reference: "CC", pick: { bondOrArrow: "bond" }, steps: [["s", curve(P(120, 240), P(250, 240), 0.13)]] },
  { name: "a round loop, asked and answered ring", reference: "C1CCCCC1", pick: { ringOrO: "ring" }, steps: [["s", ngon(28, 240, 220).map((p) => P(240 + (p.x - 240) * 0.2, 220 + (p.y - 220) * 0.2))]] },
  { name: "benzene, a circle in the ring", reference: "c1ccccc1", steps: [["s", hex(240, 220)], ["s", ngon(24, 240, 220).map((p) => P(240 + (p.x - 240) * 0.145, 220 + (p.y - 220) * 0.145))]] },
  { name: "iodoethane, I with its bars", reference: "CCI", steps: [["s", [Z(0), Z(1), Z(2)]], ["g", "I", P(Z(2).x + 4, Z(2).y), 28]] },
  { name: "ethanol, short bonds drawn one by one", reference: "CCO", steps: [["s", [P(120, 220), P(120 + DX * 0.7, 220 - DY * 0.7)]], ["s", [P(120 + DX, 220 - DY), P(120 + DX * 1.7, 220 - DY * 0.3)]], ["g", "O", Z(2), 24]] },
];

const fixtures = [];
for (const scene of SCENES) {
  for (let seed = 1; seed <= 4; seed++) {
    const r = rng(seed * 7919 + scene.name.length * 104729 + scene.name.charCodeAt(0));
    const level = seed === 4 ? 1.35 : 1;
    let clock = 1000;
    const strokes = [];
    for (const step of scene.steps) {
      const made = step[0] === "s" ? [messy(step[1], r, level, step[2] === "tiny")] : letter(step[1], step[2].x, step[2].y, step[3], r, level);
      made.forEach((pts, i) => {
        // Strokes of one letter follow each other quickly; a new step comes after a pause.
        clock += i === 0 ? 1600 : 260;
        const timed = pts.map((p) => ({ ...p, t: clock + p.t }));
        clock = timed[timed.length - 1].t;
        strokes.push(timed);
      });
    }
    fixtures.push({ name: `${scene.name} #${seed}`, reference: scene.reference, stereo: scene.stereo === true, arrows: scene.arrows ?? 0, ...(scene.pick ? { pick: scene.pick } : {}), strokes });
  }
}

// Single letters on an empty pad, for the recognizer's own accuracy count.
const letters = [];
for (const name of Object.keys(HAND)) {
  for (let seed = 1; seed <= 8; seed++) {
    const r = rng(seed * 31337 + name.charCodeAt(0) * 97 + name.length);
    letters.push({ letter: name.replace(/\d$/, ""), strokes: letter(name, 200, 200, between(r, 22, 34), r, seed > 6 ? 1.3 : 1) });
  }
}

// Strokes recorded from a real hand are kept across regenerations.
const recorded = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")).recorded ?? []) : [];
writeFileSync(OUT, JSON.stringify({ bond: B, fixtures, letters, recorded }) + "\n");
console.log(`wrote ${fixtures.length} drawings and ${letters.length} letters`);
