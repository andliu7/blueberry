/**
 * The reaction wheel's pure model (PLAN.md piece B): polar layout, label
 * boxes, hit tests and the highlight state machine. No React, no DOM, so
 * reactionWheelModel.test.ts can prove at any width that nothing overlaps and
 * that every spoke can be tapped.
 *
 * Generic over the centre group (PLAN section 9): it lays out whatever spokes a
 * group's generated data gives it and never names a reaction.
 *
 * Layout in one paragraph: the centre structure sits in the middle; spoke i
 * points at angle -90° + 360°·i/n (clockwise from the top). Each product's
 * box touches the outer circle along its spoke; when neighbours collide, every
 * other box steps inward (a stagger). The arrow runs from the centre box's edge
 * to the product box's edge, and on a wide screen the reagent lines ride along
 * it, rotated with the spoke and flipped on the left half so they read left to
 * right. If anything still collides, the bond length drops a step and the
 * layout runs again. Text never goes below 12 px: on a phone each arrow carries
 * the reagents' short form (one or two lines, "NaBH₄", "1. R″MgBr / 2. H₃O⁺")
 * and the path card keeps the full lines.
 */

import { atomLabels, labelExtent } from "../drill/DrillMolecule";
import type { DrillAtom, DrillBond, DrillMol } from "../drill/types";
import type { WheelGroup, WheelMol, WheelNoReaction, WheelReaction, WheelVariant } from "./types";

/* ------------------------------------------------------------------ */
/* Molecules: R labels and the drawn aldehyde H                         */
/* ------------------------------------------------------------------ */

/**
 * The molecule as the wheel draws it: each dummy atom ("*") becomes its R
 * label, and a C=O carbon that carries one H and has only one other neighbour
 * (the aldehyde's CHO) gets that H drawn as a bond, the way textbooks and Chad's
 * wheel show it. Drawing only: the chemistry is unchanged.
 */
export function drawable(mol: WheelMol): DrillMol {
  const atoms: DrillAtom[] = mol.atoms.map((a, i) => (a.el === "*" ? { ...a, el: mol.rLabels?.[String(i)] ?? "R", h: 0 } : a));
  const bonds: DrillBond[] = [...mol.bonds];
  const nbrs = (i: number) => mol.bonds.filter((b) => b.a === i || b.b === i);
  mol.atoms.forEach((a, i) => {
    if (a.el !== "C" || (a.h ?? 0) !== 1 || (a.charge ?? 0) !== 0) return;
    const bs = nbrs(i);
    if (bs.length !== 2) return;
    const carbonyl = bs.some((b) => b.order === 2 && mol.atoms[b.a === i ? b.b : b.a]!.el === "O");
    if (!carbonyl) return;
    // The H goes where the third trigonal bond points: opposite the sum of the other two.
    let dx = 0;
    let dy = 0;
    for (const b of bs) {
      const j = b.a === i ? b.b : b.a;
      const len = Math.hypot(mol.atoms[j]!.x - a.x, mol.atoms[j]!.y - a.y) || 1;
      dx += (mol.atoms[j]!.x - a.x) / len;
      dy += (mol.atoms[j]!.y - a.y) / len;
    }
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    atoms[i] = { ...atoms[i]!, h: 0 };
    atoms.push({ el: "H", x: a.x - (dx / len) * 0.9, y: a.y - (dy / len) * 0.9 });
    bonds.push({ a: i, b: atoms.length - 1, order: 1 });
  });
  const degree = (i: number) => bonds.filter((b) => b.a === i || b.b === i).length;
  const other = (i: number) => {
    const b = bonds.find((x) => x.a === i || x.b === i)!;
    return b.a === i ? b.b : b.a;
  };
  const written = (i: number) => atoms[i]!.el !== "C" || (atoms[i]!.charge ?? 0) !== 0;
  // A carbon carrying three or more end groups (a cyanohydrin, a hemiketal): RDKit can put "OH" where its H runs into
  // the "R" beside it on a small rim. The end groups trade places among the positions RDKit gave them, picking the
  // order whose letters overlap least (the first order wins a tie). Same carbon, same bonds, same box, so nothing
  // else moves; skipped where a wedge would make the swap change the stereochemistry.
  atoms.forEach((a, i) => {
    if (a.el !== "C" || degree(i) < 3) return;
    const bs = bonds.filter((b) => b.a === i || b.b === i);
    if (bs.some((b) => b.wedge !== undefined)) return;
    const ends = bs.map((b) => (b.a === i ? b.b : b.a)).filter((j) => degree(j) === 1 && written(j));
    if (ends.length < 2) return;
    const spots = ends.map((j) => ({ x: atoms[j]!.x, y: atoms[j]!.y }));
    const F = 12;
    const U = 12; // the smallest phone bond, where letters crowd most
    const overlap = (): number => {
      const labels = atomLabels({ ...mol, atoms, bonds });
      const box = (j: number) => {
        const e = labelExtent(labels[j] ?? "", atoms[j]!.el, F);
        return { x0: atoms[j]!.x * U - e.left - 2, x1: atoms[j]!.x * U + e.right + 2, y0: atoms[j]!.y * U - F * 0.6, y1: atoms[j]!.y * U + F * 0.6 };
      };
      let sum = 0;
      const all = atoms.map((_t, j) => j).filter((j) => labels[j] !== null);
      for (const p of ends)
        for (const q of all) {
          if (p === q) continue;
          const A = box(p);
          const B = box(q);
          sum += Math.max(0, Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0)) * Math.max(0, Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0));
        }
      return sum;
    };
    const perms = (xs: number[]): number[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, k) => perms([...xs.slice(0, k), ...xs.slice(k + 1)]).map((r) => [x, ...r])));
    const original = ends.map((j) => atoms[j]!);
    let best: number[] | null = null;
    let bestScore = Infinity;
    for (const order of perms(ends.map((_j, k) => k))) {
      ends.forEach((j, k) => (atoms[j] = { ...original[k]!, x: spots[order[k]!]!.x, y: spots[order[k]!]!.y }));
      const sc = overlap();
      if (sc < bestScore - 1e-6) {
        bestScore = sc;
        best = order;
      }
    }
    ends.forEach((j, k) => (atoms[j] = { ...original[k]!, x: spots[best![k]!]!.x, y: spots[best![k]!]!.y }));
  });
  atoms.forEach((a0, i) => {
    let a = a0;
    if (degree(i) !== 1) return;
    const j = other(i);
    // R-CH3 (an aldehyde taken down to CH2): a bare line off "R" reads as a stub, so the methyl is written, as on an exam.
    if (a.el === "C" && (a.charge ?? 0) === 0 && (a.h ?? 0) === 3 && mol.atoms[j]?.el === "*") {
      atoms[i] = { ...a, el: atoms[j]!.x > a.x + 0.2 ? "H₃C" : "CH₃", h: 0 };
    }
    // A bond between two written letters (R″-O) is trimmed at both ends and on a small rim shrinks to a dot, so the
    // end letter moves out along its bond until a stroke shows. Positions only: the graph is untouched.
    if (!written(i) || !written(j) || atoms[i]!.el === "H") return;
    const n = atoms[j]!;
    a = atoms[i]!;
    const d = Math.hypot(a.x - n.x, a.y - n.y) || 1;
    // A written methyl ("CH₃") is a wide label centred on its atom, so it needs the longer reach.
    const want = /^(CH₃|H₃C)$/.test(a.el) ? 2 : 1.4;
    if (d >= want) return;
    atoms[i] = { ...a, x: n.x + ((a.x - n.x) / d) * want, y: n.y + ((a.y - n.y) / d) * want };
  });
  return { ...mol, atoms, bonds };
}

/** Tight box of a drawing in MoleculeBody's coordinates (pad 0): x0/y0 is its top-left, which can be negative. */
export interface MolBox {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
}

export function molBox(mol: DrillMol, unit: number, font: number): MolBox {
  const xs = mol.atoms.map((a) => a.x);
  const ys = mol.atoms.map((a) => a.y);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const labels = atomLabels(mol);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  mol.atoms.forEach((a, i) => {
    const px = (a.x - minX) * unit;
    const py = (maxY - a.y) * unit;
    const t = labels[i];
    const ext = t === null || t === undefined ? { left: 1.5, right: 1.5 } : labelExtent(t, a.el, font);
    const hh = t === null || t === undefined ? 1.5 : font * 0.62;
    x0 = Math.min(x0, px - ext.left);
    x1 = Math.max(x1, px + ext.right);
    y0 = Math.min(y0, py - hh);
    y1 = Math.max(y1, py + hh);
  });
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                     */
/* ------------------------------------------------------------------ */

export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** An axis-aligned box by its centre. */
export interface CBox {
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
}

export const corners = (b: CBox): Pt[] => [
  { x: b.cx - b.w / 2, y: b.cy - b.h / 2 },
  { x: b.cx + b.w / 2, y: b.cy - b.h / 2 },
  { x: b.cx + b.w / 2, y: b.cy + b.h / 2 },
  { x: b.cx - b.w / 2, y: b.cy + b.h / 2 },
];

/** Separating-axis test for two convex polygons. Touching edges do not count. */
export function polysOverlap(a: readonly Pt[], b: readonly Pt[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const nx = -(q.y - p.y);
      const ny = q.x - p.x;
      let amin = Infinity;
      let amax = -Infinity;
      let bmin = Infinity;
      let bmax = -Infinity;
      for (const v of a) {
        const d = v.x * nx + v.y * ny;
        amin = Math.min(amin, d);
        amax = Math.max(amax, d);
      }
      for (const v of b) {
        const d = v.x * nx + v.y * ny;
        bmin = Math.min(bmin, d);
        bmax = Math.max(bmax, d);
      }
      if (amax <= bmin + 1e-6 || bmax <= amin + 1e-6) return false;
    }
  }
  return true;
}

/** Half the box's extent along a unit direction: how far its edge reaches from its centre that way. */
const along = (w: number, h: number, c: number, s: number) => (Math.abs(c) * w) / 2 + (Math.abs(s) * h) / 2;

/** Rough width of a line of plain sans text (reagents). */
/**
 * A reagent line cut so a subscript straight after a prime can be pulled back to its letter. The system faces draw
 * ″ with a wide right bearing, so "CR″₂" set as one string leaves the 2 floating away from the R″.
 */
/** How far that subscript moves back toward its letter. */
export const PRIME_PULL = "-0.16em";

export function primeRuns(text: string): { readonly t: string; readonly pull: boolean }[] {
  const out: { t: string; pull: boolean }[] = [];
  for (const m of text.matchAll(/([′″])([₀-₉]+)|[^′″]+|[′″]/g)) {
    if (m[2] !== undefined) {
      out.push({ t: m[1]!, pull: false }, { t: m[2], pull: true });
    } else out.push({ t: m[0], pull: false });
  }
  return out;
}

export function textWidth(text: string, font: number): number {
  let n = 0;
  for (const ch of text) n += ch === " " ? 0.3 : /[₀-₉⁰-⁹⁺⁻′″.,()]/.test(ch) ? 0.36 : /[A-Z]/.test(ch) ? 0.68 : 0.56;
  return n * font;
}

/* ------------------------------------------------------------------ */
/* Layout                                                               */
/* ------------------------------------------------------------------ */

export interface SpokeInput {
  readonly id: string;
  /** The drawn product, or null when this variant has no reaction. */
  readonly product: DrillMol | null;
  readonly reagents: readonly string[];
  /** The short form a phone draws along the arrow (one or two lines). */
  readonly short: readonly string[];
  /** A line under the product when the spoke starts from something other than the centre ("R = Ph"). */
  readonly rim: string | null;
  /** The data's no-reaction line when product is null; its "No X:" lead becomes the rim tag (noneTip). */
  readonly none?: string | null;
}

/** The product's box (cx, cy, w, h) includes its rim line, when it has one; ox/oy place the drawing above that line. */
export interface PlacedMol extends CBox {
  readonly mol: DrillMol;
  /** MoleculeBody's top-left sits at (cx - w/2 - box.x0, cy - h/2 - box.y0). */
  readonly ox: number;
  readonly oy: number;
  readonly unit: number;
  readonly font: number;
}

export interface ReagentLine {
  readonly text: string;
  /** Offset across the arrow, px (rotated frame, + is below). */
  readonly dy: number;
}

export interface PlacedReagents {
  /** Midpoint of the text block, on the arrow. */
  readonly x: number;
  readonly y: number;
  /** Rotation of the text, degrees, already flipped to read left to right. */
  readonly rotate: number;
  readonly font: number;
  readonly lines: readonly ReagentLine[];
  /** The block's outline, for overlap tests. */
  readonly poly: readonly Pt[];
}

export interface SpokeLayout {
  readonly id: string;
  /** Radians, SVG frame (y down), clockwise from the top. */
  readonly angle: number;
  readonly product: PlacedMol | null;
  /** "No reaction" tag, when product is null. */
  readonly none: (CBox & { readonly lines: readonly string[] }) | null;
  readonly arrow: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };
  readonly reagents: PlacedReagents | null;
  /** The rim line under the product ("R = Ph"), centred at (x, y). */
  readonly rim: { readonly x: number; readonly y: number; readonly text: string; readonly font: number } | null;
  /** The tap wedge (closed polygon) from the centre box out to the rim. */
  readonly wedge: readonly Pt[];
  /** The product's own tap box (its drawing plus a little), stacked above the wedges. */
  readonly tap: CBox;
}

export interface WheelLayout {
  /** The drawing's box, px: a square on a wide screen, taller than wide on a phone (an oval wheel). */
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
  readonly unit: number;
  readonly centre: PlacedMol;
  readonly spokes: readonly SpokeLayout[];
  /** Desktop (full reagent lines on the arrows) or phone (short lines on the arrows). */
  readonly wide: boolean;
  /** True when the layout met every rule (no overlaps, text >= 12 px, room for each arrow). */
  readonly ok: boolean;
}

/** Text sizes, px. Nothing a student reads on the wheel is smaller than MIN_TEXT. */
export const MIN_TEXT = 12;
export const MIN_TAP = 44;
/** Bond length and label size of the picked path in the path card. */
export const PATH_UNIT = 24;
export const PATH_FONT = 14;
/** Below this width the wheel is in phone mode: the arrows carry the short reagents, the card the full lines. */
export const WIDE_FROM = 560;

const NONE_TEXT = "No reaction";
/** A phone's rim has room for one short word; the path card says the whole line. */
const NONE_SHORT = "None";

/**
 * The tag at the rim (and in the path card) when a variant has no reaction.
 * A line that opens "No Cannizzaro: ..." names what does not happen, and the
 * tag says exactly that: a bare "No reaction" would be false there (a ketone
 * with an α H still reacts with hot NaOH, by aldol). Otherwise the generic tag.
 */
export function noneTip(line: string | null | undefined, wide: boolean): string {
  const m = line == null ? null : /^(No [^:.,]{1,24}):/.exec(line);
  if (m !== null) return m[1]!;
  return wide ? NONE_TEXT : NONE_SHORT;
}

/**
 * Where spoke 0 points. With an odd count the stagger has a seam (the last and
 * first spokes are both on the outer circle); the seam goes at 9 o'clock,
 * where neighbours stack vertically and short boxes have room. So spoke 0 sits
 * just above 9 o'clock and the order runs clockwise over the top.
 */
export function startAngle(n: number): number {
  return n % 2 === 1 ? Math.PI + Math.PI / n : -Math.PI / 2;
}

function place(mol: DrillMol, unit: number, font: number, cx: number, cy: number): PlacedMol {
  const b = molBox(mol, unit, font);
  return { mol, unit, font, cx, cy, w: b.w, h: b.h, ox: cx - b.w / 2 - b.x0, oy: cy - b.h / 2 - b.y0 };
}

/** How far from the centre, along (c, s), a w x h box can sit with every corner inside the rim ellipse. */
function fitAlong(w: number, h: number, c: number, s: number, rx: number, ry: number): number {
  const inside = (d: number) =>
    [-1, 1].every((sx) => [-1, 1].every((sy) => ((d * c + (sx * w) / 2) / rx) ** 2 + ((d * s + (sy * h) / 2) / ry) ** 2 <= 1));
  let lo = 0;
  let hi = Math.max(rx, ry);
  if (!inside(lo)) return 0;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Distance from the centre to the rim ellipse along (c, s). */
const rimAlong = (c: number, s: number, rx: number, ry: number) => 1 / Math.sqrt((c / rx) ** 2 + (s / ry) ** 2);

/** The phone's wheel is this much taller than wide: an oval gives the top and bottom spokes room. */
export const PHONE_ASPECT = 1.28;

export function tryLayout(
  centre: DrillMol,
  spokes: readonly SpokeInput[],
  width: number,
  height: number,
  unit: number,
  stagger: number,
  wide: boolean,
  spread = false,
): WheelLayout {
  const font = wide ? 13 : MIN_TEXT;
  const rfont = wide ? 13 : MIN_TEXT;
  const lh = rfont * 1.25;
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2 - 4;
  const ry = height / 2 - 4;
  const n = spokes.length;
  const cMol = place(centre, unit * (wide ? 1.3 : 1.45), wide ? 16 : 14, cx, cy);
  let ok = true;
  const slots: PlacedReagents[][] = [];
  const out: SpokeLayout[] = spokes.map((sp, i) => {
    const angle = startAngle(n) + (2 * Math.PI * i) / n;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const step = i % 2 === 1 ? stagger : 0;
    let product: PlacedMol | null = null;
    let none: (CBox & { lines: readonly string[] }) | null = null;
    let rim: SpokeLayout["rim"] = null;
    let reach: number;
    let rp: number;
    if (sp.product !== null) {
      const b = molBox(sp.product, unit, font);
      const rimH = sp.rim === null ? 0 : MIN_TEXT * 1.3;
      const bw = Math.max(b.w, sp.rim === null ? 0 : textWidth(sp.rim, MIN_TEXT) + 4);
      const bh = b.h + rimH;
      reach = along(bw, bh, c, s);
      rp = fitAlong(bw, bh, c, s, rx, ry) - step;
      const pcx = cx + c * rp;
      const pcy = cy + s * rp;
      const m = place(sp.product, unit, font, pcx, pcy - rimH / 2);
      product = { ...m, cx: pcx, cy: pcy, w: bw, h: bh };
      if (sp.rim !== null) rim = { x: pcx, y: pcy + bh / 2 - rimH / 2, text: sp.rim, font: MIN_TEXT };
    } else {
      // A phone stacks the tag on two short lines so it is no wider than a small structure.
      const lines = [noneTip(sp.none, wide)];
      const w = Math.max(...lines.map((t) => textWidth(t, MIN_TEXT))) + 8;
      const h = MIN_TEXT * 1.3 * lines.length + 4;
      reach = along(w, h, c, s);
      rp = fitAlong(w, h, c, s, rx, ry) - step;
      none = { cx: cx + c * rp, cy: cy + s * rp, w, h, lines };
    }
    // Gaps leave room for the 1.08 grow on the lit path (centre, arrow and product all swell).
    const r0 = along(cMol.w, cMol.h, c, s) + 10;
    const r1 = rp - reach - 10;
    if (r1 - r0 < (wide ? 40 : 22)) ok = false;
    const arrow = { x1: cx + c * r0, y1: cy + s * r0, x2: cx + c * r1, y2: cy + s * r1 };
    let reagents: PlacedReagents | null = null;
    const said = wide ? sp.reagents : sp.short;
    if (said.length > 0) {
      const len = r1 - r0 - 10;
      const tw = Math.max(...said.map((t) => textWidth(t, rfont)));
      // A phone's short label may reach a few px into the gaps at either end of the shaft; the overlap test still
      // keeps it off the centre and the product.
      if (tw > len + (wide ? 0 : 12)) ok = false;
      const flip = c < -1e-6 || (Math.abs(c) <= 1e-6 && s < 0);
      const rotate = (angle * 180) / Math.PI + (flip ? 180 : 0);
      const L = said.length;
      // The arrow runs between the lines: one line sits above it, a second below, a third above the first.
      // A phone packs its short lines a little closer to the arrow; the box is the ink's height, not a full line box.
      const offs = L === 1 ? [-0.8] : L === 2 ? (wide ? [-0.75, 0.75] : [-0.66, 0.66]) : [-1.75, -0.75, 0.75];
      const half = wide ? lh / 2 : rfont * 0.58;
      // Text frame: u along the reading direction, v across it (+ is below the text baseline side).
      const ux = Math.cos((rotate * Math.PI) / 180);
      const uy = Math.sin((rotate * Math.PI) / 180);
      const vx = -uy;
      const vy = ux;
      // side -1 mirrors a one-line label to the other side of the arrow (two lines already straddle it).
      const at = (rm: number, side: 1 | -1 = 1): PlacedReagents => {
        const lines = said.map((text, k) => ({ text, dy: offs[k]! * lh * (L === 1 ? side : 1) }));
        const top = Math.min(...lines.map((l) => l.dy)) - half;
        const bot = Math.max(...lines.map((l) => l.dy)) + half;
        const mx = cx + c * rm;
        const my = cy + s * rm;
        const poly = [
          { x: mx - ux * (tw / 2) + vx * top, y: my - uy * (tw / 2) + vy * top },
          { x: mx + ux * (tw / 2) + vx * top, y: my + uy * (tw / 2) + vy * top },
          { x: mx + ux * (tw / 2) + vx * bot, y: my + uy * (tw / 2) + vy * bot },
          { x: mx - ux * (tw / 2) + vx * bot, y: my - uy * (tw / 2) + vy * bot },
        ];
        return { x: mx, y: my, rotate, font: rfont, lines, poly };
      };
      // First choice: toward the product end of the arrow, where neighbouring spokes are furthest apart. Then
      // every 3 px back toward the centre, so a label can slide clear of its neighbour's (resolved below); a one-line
      // label also tries the other side of its arrow at each spot.
      const first = Math.max((r0 + r1) / 2, r1 - 10 - tw / 2);
      const options: PlacedReagents[] = [];
      for (let rm = first; rm >= Math.min(first, r0 + 5 + tw / 2); rm -= 3) {
        options.push(at(rm));
        if (L === 1) options.push(at(rm, -1));
      }
      slots[i] = options;
      reagents = options[0]!;
    }
    // The tap wedge: half a spoke's angle either side, from just outside the centre box to the rim.
    const half = Math.PI / n;
    const rin = Math.max(18, Math.min(cMol.w, cMol.h) / 2);
    const wedge: Pt[] = [];
    const steps = 8;
    for (let k = 0; k <= steps; k++) {
      const a = angle - half + (2 * half * k) / steps;
      const rr = rimAlong(Math.cos(a), Math.sin(a), rx + 4, ry + 4);
      wedge.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }
    for (let k = steps; k >= 0; k--) {
      const a = angle - half + (2 * half * k) / steps;
      wedge.push({ x: cx + Math.cos(a) * rin, y: cy + Math.sin(a) * rin });
    }
    const pb: CBox = product ?? none!;
    const tap = { cx: pb.cx, cy: pb.cy, w: pb.w + 6, h: pb.h + 6 };
    return { id: sp.id, angle, product, none, arrow, reagents, rim, wedge, tap };
  });
  slideLabels(out, slots, corners(cMol), spread);
  const layout: WheelLayout = { width, height, cx, cy, unit, centre: cMol, spokes: out, wide, ok };
  return { ...layout, ok: ok && collisions(layout).length === 0 && out.every((sp) => tapSquare(layout, sp.id) !== null) };
}

/**
 * Each reagent label may sit anywhere along its own arrow. Labels with the
 * fewest places to go are placed first; each takes its first spot that clears
 * the centre, every product and every label placed before it, with LABEL_GAP
 * px between two labels so neighbouring reagents never read as one line
 * ("H₂O HCN"). A label with no clear spot keeps its first choice, and
 * collisions() then reports it.
 */
const LABEL_GAP = 16;

/** A label's box pushed out by `pad` on every side (it is a rectangle, so each corner moves along its diagonal). */
function padded(poly: readonly Pt[], pad: number): Pt[] {
  const mx = poly.reduce((a, p) => a + p.x, 0) / poly.length;
  const my = poly.reduce((a, p) => a + p.y, 0) / poly.length;
  const [a, b, , d] = poly as [Pt, Pt, Pt, Pt];
  const ul = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const vl = Math.hypot(d.x - a.x, d.y - a.y) || 1;
  const u = { x: (b.x - a.x) / ul, y: (b.y - a.y) / ul };
  const v = { x: (d.x - a.x) / vl, y: (d.y - a.y) / vl };
  return poly.map((p) => {
    const su = Math.sign((p.x - mx) * u.x + (p.y - my) * u.y);
    const sv = Math.sign((p.x - mx) * v.x + (p.y - my) * v.y);
    return { x: p.x + (su * u.x + sv * v.x) * pad, y: p.y + (su * u.y + sv * v.y) * pad };
  });
}
/**
 * Two labels that face each other across the same gap between neighbouring arrows (one below its arrow, the next
 * above its own) line up along one baseline and read as one phrase ("R″OH H₂O") even LABEL_GAP apart. Such a pair
 * needs FACE_GAP, when the wheel has room for it.
 */
const FACE_GAP = 30;
/** The ring pass looks at no more than this many spots per label. */
const SPREAD_SPOTS = 24;

/** The clear distance between two convex boxes (corner to edge), or 0 if they touch. */
function polyGap(a: readonly Pt[], b: readonly Pt[]): number {
  const seg = (p: Pt, s: Pt, e: Pt) => {
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const t = Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - s.x - t * dx, p.y - s.y - t * dy);
  };
  let m = Infinity;
  for (const [p, q] of [[a, b], [b, a]] as const)
    for (const pt of p) for (let k = 0; k < q.length; k++) m = Math.min(m, seg(pt, q[k]!, q[(k + 1) % q.length]!));
  return m;
}

/**
 * One option per ring entry, chosen so the gaps between neighbours (score, in px) fall short of `cap` as little as
 * they can, the worst shortfalls weighing most. Exact for neighbours: a pass round the ring for each option of the
 * entry with the fewest. Null when the ring is empty or an entry has no option.
 */
function ringPass<T>(ring: readonly number[], free: readonly (readonly T[])[], score: (i: number, o: T, j: number, q: T) => number, cap: number): T[] | null {
  const n = ring.length;
  if (n === 0 || free.some((f) => f.length === 0)) return null;
  // Start the ring at the entry with the fewest options; the loop closes back onto it.
  let s0 = 0;
  for (let k = 1; k < n; k++) if (free[k]!.length < free[s0]!.length) s0 = k;
  const at = (k: number) => (s0 + k) % n;
  // Cost of one neighbour pair: nothing at a full gap, rising with the square of the shortfall, so the pass widens
  // the tightest pairs first; touching is ruled out. Among equal costs, spots nearer the front of each list win.
  const cost = (g: number) => (g < 0 ? 1e6 : (Math.max(0, cap - g) ** 2));
  const better = (a: [number, number], b: [number, number]) => a[0] < b[0] - 1e-9 || (Math.abs(a[0] - b[0]) <= 1e-9 && a[1] < b[1]);
  // Every neighbour pair's score, worked out once: step[k][x][y] scores option y of entry k-1 against option x of k.
  const step: number[][][] = [];
  for (let k = 1; k < n; k++)
    step[k] = free[at(k)]!.map((o) => free[at(k - 1)]!.map((p) => cost(score(ring[at(k - 1)]!, p, ring[at(k)]!, o))));
  const close = n > 1 ? free[at(n - 1)]!.map((o) => free[at(0)]!.map((first) => cost(score(ring[at(n - 1)]!, o, ring[at(0)]!, first)))) : [];
  let best: { v: [number, number]; picks: number[] } | null = null;
  for (let f = 0; f < free[at(0)]!.length; f++) {
    // val[x] = [cost so far, sum of option indices] for the best path ending at option x of entry k.
    let val: [number, number][] = [[0, f]];
    const back: number[][] = [];
    for (let k = 1; k < n; k++) {
      const rows = step[k]!;
      const nv: [number, number][] = [];
      const nb: number[] = [];
      for (let x = 0; x < rows.length; x++) {
        const row = rows[x]!;
        let bv: [number, number] = [Infinity, Infinity];
        let bp = 0;
        for (let y = 0; y < val.length; y++) {
          const v: [number, number] = [val[y]![0] + (k === 1 ? row[f]! : row[y]!), val[y]![1] + x];
          if (better(v, bv)) {
            bv = v;
            bp = y;
          }
        }
        if (k === n - 1) bv = [bv[0] + close[x]![f]!, bv[1]];
        nv.push(bv);
        nb.push(bp);
      }
      val = nv;
      back.push(nb);
    }
    let end = 0;
    for (let x = 1; x < val.length; x++) if (better(val[x]!, val[end]!)) end = x;
    if (best === null || better(val[end]!, best.v)) {
      const picks = [end];
      for (let k = back.length - 1; k >= 0; k--) picks.unshift(back[k]![picks[0]!]!);
      picks[0] = f;
      best = { v: val[end]!, picks };
    }
  }
  if (best === null) return null;
  const out: T[] = new Array(n);
  (best as { picks: number[] }).picks.forEach((x, k) => (out[at(k)] = free[at(k)]![x]!));
  return out;
}

/** Which neighbour a label leans toward: +1 the next spoke, -1 the previous one, 0 both (it straddles its arrow). */
function leans(sp: SpokeLayout, o: PlacedReagents): -1 | 0 | 1 {
  const { x1, y1, x2, y2 } = sp.arrow;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const mx = o.poly.reduce((a, p) => a + p.x, 0) / o.poly.length;
  const my = o.poly.reduce((a, p) => a + p.y, 0) / o.poly.length;
  const side = ((x2 - x1) * (my - y1) - (y2 - y1) * (mx - x1)) / len;
  return Math.abs(side) < 3 ? 0 : side > 0 ? 1 : -1;
}

function slideLabels(out: SpokeLayout[], slots: readonly (PlacedReagents[] | undefined)[], centre: readonly Pt[], spread: boolean): void {
  const n = out.length;
  const fixed: (readonly Pt[])[] = [centre, ...out.map((sp) => corners(sp.product ?? sp.none!))];
  const placed: { j: number; o: PlacedReagents }[] = [];
  const order = out.map((_, i) => i).filter((i) => slots[i] !== undefined).sort((a, b) => slots[a]!.length - slots[b]!.length);
  // Label o on spoke i and label q on spoke j share the gap between their arrows, each leaning into it.
  const facing = (i: number, o: PlacedReagents, j: number, q: PlacedReagents) => {
    const a = leans(out[i]!, o);
    const b = leans(out[j]!, q);
    if (j === (i + 1) % n) return a >= 0 && b <= 0;
    if (i === (j + 1) % n) return a <= 0 && b >= 0;
    return false;
  };
  const gapTo = (i: number, o: PlacedReagents, j: number, q: PlacedReagents, face: boolean) =>
    !polysOverlap(padded(o.poly, face && facing(i, o, j, q) ? FACE_GAP : LABEL_GAP), q.poly);
  const offFixed = (o: PlacedReagents) => !fixed.some((f) => polysOverlap(o.poly, f));
  for (const i of order) {
    const pick =
      slots[i]!.find((o) => offFixed(o) && placed.every((p) => gapTo(i, o, p.j, p.o, true))) ??
      slots[i]!.find((o) => offFixed(o) && placed.every((p) => gapTo(i, o, p.j, p.o, false))) ??
      slots[i]!.find((o) => offFixed(o) && !placed.some((p) => polysOverlap(o.poly, p.o.poly))) ??
      slots[i]![0]!;
    out[i] = { ...out[i]!, reagents: pick };
    placed.push({ j: i, o: pick });
  }
  // Repair: a label still closer than the gap to another moves to its first spot that is clear of all the others
  // with the gap. A neighbour that moves can free a better spot, so this runs a few times.
  const clearAt = (i: number, o: PlacedReagents, face: boolean) => offFixed(o) && order.every((j) => j === i || gapTo(i, o, j, out[j]!.reagents!, face));
  const clear = (i: number, o: PlacedReagents) => clearAt(i, o, false);
  for (let round = 0; round < 4; round++) {
    let moved = false;
    for (const i of order) {
      if (clearAt(i, out[i]!.reagents!, true)) continue;
      const better = slots[i]!.find((o) => clearAt(i, o, true)) ?? (clear(i, out[i]!.reagents!) ? undefined : slots[i]!.find((o) => clear(i, o)));
      if (better !== undefined) {
        out[i] = { ...out[i]!, reagents: better };
        moved = true;
      }
    }
    if (!moved) break;
  }
  if (!spread) return;
  // Then a pass round the ring that gives each pair of neighbouring labels the widest gap it can, facing pairs
  // weighted by FACE_GAP. Going one label at a time misses this: four one-line labels in a row each take the side
  // the next one needs, and the last two end up nose to tail. Kept only when it beats the spots above.
  const ring = out.map((_, i) => i).filter((i) => slots[i] !== undefined);
  const gap = (i: number, o: PlacedReagents, j: number, q: PlacedReagents) => {
    if (polysOverlap(o.poly, q.poly)) return -1;
    // Two stacked labels side by side read as two blocks, each split by its own arrow: they only need to not touch.
    if (o.lines.length > 1 && q.lines.length > 1) return LABEL_GAP;
    const d = polyGap(o.poly, q.poly);
    return facing(i, o, j, q) ? (d * LABEL_GAP) / FACE_GAP : d;
  };
  const shortBy = (pick: readonly PlacedReagents[]) =>
    ring.reduce((sum, i, k) => {
      if (ring.length < 2) return sum;
      const g = gap(i, pick[k]!, ring[(k + 1) % ring.length]!, pick[(k + 1) % ring.length]!);
      return sum + (g < 0 ? 1e6 : Math.max(0, LABEL_GAP - g) ** 2);
    }, 0);
  const now = ring.map((i) => out[i]!.reagents!);
  const before = shortBy(now);
  if (before === 0) return;
  // At most SPREAD_SPOTS spots per label, spread evenly from the product end, keep the pass quick on long arrows.
  const free = ring.map((i) => {
    const ok = slots[i]!.filter(offFixed);
    if (ok.length <= SPREAD_SPOTS) return ok;
    return Array.from({ length: SPREAD_SPOTS }, (_, k) => ok[Math.round((k * (ok.length - 1)) / (SPREAD_SPOTS - 1))]!);
  });
  const picked = ringPass(ring, free, gap, LABEL_GAP);
  if (picked === null || shortBy(picked) >= before) return;
  const apart = picked.every((x, m) => picked.every((y, k) => k <= m || !polysOverlap(x.poly, y.poly)));
  if (apart) ring.forEach((i, k) => (out[i] = { ...out[i]!, reagents: picked[k]! }));
}

/** The shapes a student reads, with a name each: the centre, each product (or "No reaction" tag), each reagent block. */
export function labelShapes(layout: WheelLayout): { readonly name: string; readonly poly: readonly Pt[] }[] {
  const shapes: { name: string; poly: readonly Pt[] }[] = [{ name: "centre", poly: corners(layout.centre) }];
  for (const s of layout.spokes) {
    const b = s.product ?? s.none;
    if (b !== null) shapes.push({ name: `${s.id}:product`, poly: corners(b) });
    if (s.reagents !== null) shapes.push({ name: `${s.id}:reagents`, poly: s.reagents.poly });
  }
  return shapes;
}

/** Every pair of readable shapes that overlap, plus any shape that leaves the square. Empty means clean. */
export function collisions(layout: WheelLayout): string[] {
  const shapes = labelShapes(layout);
  const bad: string[] = [];
  for (let i = 0; i < shapes.length; i++) {
    for (const p of shapes[i]!.poly) {
      if (p.x < -0.5 || p.y < -0.5 || p.x > layout.width + 0.5 || p.y > layout.height + 0.5) {
        bad.push(`${shapes[i]!.name} leaves the wheel`);
        break;
      }
    }
    for (let j = i + 1; j < shapes.length; j++) {
      if (polysOverlap(shapes[i]!.poly, shapes[j]!.poly)) bad.push(`${shapes[i]!.name} x ${shapes[j]!.name}`);
    }
  }
  return bad;
}

/** The wheel's box for a column `width` px wide: square from WIDE_FROM up, an oval below. */
export function wheelBox(width: number): { readonly width: number; readonly height: number } {
  return { width, height: width >= WIDE_FROM ? width : Math.round(width * PHONE_ASPECT) };
}

/**
 * Lay the wheel out in a box `width` px wide (wheelBox gives the height). Tries
 * bond lengths from large to small, each with no stagger then two stagger
 * depths, and returns the first layout that meets every rule; if none does,
 * the smallest one, with ok false.
 */
export function layoutWheel(centre: DrillMol, spokes: readonly SpokeInput[], width: number): WheelLayout {
  const wide = width >= WIDE_FROM;
  const { height } = wheelBox(width);
  // A phone ring with few spokes (the α ring has 7) has room for larger rim drawings; the loop steps down to fit.
  const top = wide ? Math.min(26, width / 30) : Math.floor(Math.min(20, width / 18) * 2) / 2;
  const bottom = wide ? 13 : 8;
  let last: WheelLayout | null = null;
  for (let unit = top; unit >= bottom - 1e-9; unit -= 0.5) {
    for (const k of [0, 0.06, 0.12, 0.16, 0.2]) {
      const l = tryLayout(centre, spokes, width, height, unit, k * width, wide);
      if (l.ok) {
        // The first size that fits, laid out again with the labels spread round the ring (slower, so done once).
        const spread = tryLayout(centre, spokes, width, height, unit, k * width, wide, true);
        return spread.ok ? spread : l;
      }
      last = l;
    }
  }
  return last!;
}

/* ------------------------------------------------------------------ */
/* Hit tests                                                            */
/* ------------------------------------------------------------------ */

function inPoly(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const inBox = (p: Pt, b: CBox) => Math.abs(p.x - b.cx) <= b.w / 2 && Math.abs(p.y - b.cy) <= b.h / 2;

/** What a tap at (x, y) lands on, in the order the SVG stacks them: the centre, a product box, a wedge, or nothing. */
export function hitTest(layout: WheelLayout, p: Pt): { readonly kind: "centre" } | { readonly kind: "spoke"; readonly id: string } | null {
  if (inBox(p, layout.centre)) return { kind: "centre" };
  for (const s of layout.spokes) if (inBox(p, s.tap)) return { kind: "spoke", id: s.id };
  for (const s of layout.spokes) if (inPoly(p, s.wedge)) return { kind: "spoke", id: s.id };
  return null;
}

/**
 * A 44 x 44 px square, turned with the spoke, where every point taps this spoke
 * and nothing else: proof that each spoke has a full-size target of its own.
 * Searched from the rim inward; null when there is none.
 */
export function tapSquare(layout: WheelLayout, id: string): { readonly cx: number; readonly cy: number; readonly angle: number } | null {
  const s = layout.spokes.find((x) => x.id === id);
  if (s === undefined) return null;
  const c = Math.cos(s.angle);
  const sn = Math.sin(s.angle);
  const half = MIN_TAP / 2;
  for (let r = rimAlong(c, sn, layout.width / 2, layout.height / 2) - half; r >= half; r -= 2) {
    let all = true;
    for (let i = -2; i <= 2 && all; i++) {
      for (let j = -2; j <= 2 && all; j++) {
        const along = r + (i / 2) * half;
        const across = (j / 2) * half;
        const p = { x: layout.cx + c * along - sn * across, y: layout.cy + sn * along + c * across };
        const h = hitTest(layout, p);
        if (h === null || h.kind !== "spoke" || h.id !== id) all = false;
      }
    }
    if (all) return { cx: layout.cx + c * r, cy: layout.cy + sn * r, angle: s.angle };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Highlight state                                                      */
/* ------------------------------------------------------------------ */

export type WheelSelection =
  | { readonly kind: "none" }
  | { readonly kind: "spoke"; readonly id: string }
  | { readonly kind: "family"; readonly id: string };

export type WheelEvent =
  | { readonly type: "spoke"; readonly id: string }
  | { readonly type: "family"; readonly id: string }
  | { readonly type: "clear" };

export const NOTHING: WheelSelection = { kind: "none" };

/** Tap a spoke to pick it, tap it again to clear; same for a family chip; centre, Esc and the close key clear. */
export function nextSelection(sel: WheelSelection, ev: WheelEvent): WheelSelection {
  if (ev.type === "clear") return NOTHING;
  if (ev.type === "spoke") return sel.kind === "spoke" && sel.id === ev.id ? NOTHING : { kind: "spoke", id: ev.id };
  return sel.kind === "family" && sel.id === ev.id ? NOTHING : { kind: "family", id: ev.id };
}

/** on = highlighted and enlarged; related = a partner of the highlighted spoke (half faded, grey arrow, no frame); dim = faded. */
export type Emphasis = "rest" | "on" | "related" | "dim";

export function emphasisOf(sel: WheelSelection, r: WheelReaction, all: readonly WheelReaction[], variant?: string): Emphasis {
  if (sel.kind === "none") return "rest";
  if (sel.kind === "family") return r.family === sel.id ? "on" : "dim";
  if (r.id === sel.id) return "on";
  const picked = all.find((x) => x.id === sel.id);
  if (picked !== undefined && (picked.related.includes(r.id) || r.related.includes(picked.id))) {
    // A partner with no reaction for this variant ends in "None": outlining it would light a path that goes nowhere.
    const v = variant === undefined ? undefined : r.variants[variant];
    if (variant !== undefined && (v === undefined || isNone(v))) return "dim";
    return "related";
  }
  return "dim";
}

/** Keyboard: the spoke focus moves to from `current` (clockwise is +1). */
export function stepFocus(ids: readonly string[], current: string | null, move: 1 | -1 | "first" | "last"): string | null {
  if (ids.length === 0) return null;
  if (move === "first") return ids[0]!;
  if (move === "last") return ids[ids.length - 1]!;
  const i = current === null ? -1 : ids.indexOf(current);
  if (i < 0) return move === 1 ? ids[0]! : ids[ids.length - 1]!;
  return ids[(i + move + ids.length) % ids.length]!;
}

/* ------------------------------------------------------------------ */
/* Reading the group                                                    */
/* ------------------------------------------------------------------ */

export const isNone = (v: WheelVariant | WheelNoReaction): v is WheelNoReaction => "none" in v;

/** The ring's spokes, clockwise. */
export function ringReactions(group: WheelGroup, ring: string): WheelReaction[] {
  return group.reactions.filter((r) => r.ring === ring).sort((a, b) => a.order - b.order);
}

export function molById(group: WheelGroup, id: string): WheelMol {
  const m = group.mols.find((x) => x.id === id);
  if (m === undefined) throw new Error(`wheel: no molecule ${id}`);
  return m;
}

/** The spokes of one ring for one variant, ready for layoutWheel. */
export function spokeInputs(group: WheelGroup, ring: string, variant: string): SpokeInput[] {
  return ringReactions(group, ring).map((r) => {
    const v = r.variants[variant];
    return {
      id: r.id,
      product: v === undefined || isNone(v) ? null : drawable(molById(group, v.product)),
      reagents: r.reagents,
      short: r.short,
      rim: v === undefined || isNone(v) ? null : (v.rim ?? null),
      none: v !== undefined && isNone(v) ? v.none : null,
    };
  });
}

/**
 * The picked path, lifted: its product (or no-reaction tag) and the centre
 * each sit on a plate with a family-colour outline and grow (product about
 * 1.3x, centre 1.2x), drawn above everything else. The arrow is trimmed so it
 * still runs from plate edge to plate edge with its head clear. Where a short
 * arrow (a phone) cannot spare the room, the centre gives up its growth
 * first, then the product, so the lit arrow keeps at least MIN_LIT_ARROW px.
 */
export const LIFT_PRODUCT = 1.3;
export const LIFT_CENTRE = 1.2;
/** Plate margin around a structure's box, px (before scaling). */
export const PLATE_PAD = 5;
const LIT_GAP = 4;
export interface Lift {
  readonly product: number;
  readonly centre: number;
  /** How far the grown product slides inward to stay inside the drawing, px. */
  readonly dx: number;
  readonly dy: number;
  /** How far the picked spoke's reagents slide along the arrow to stay clear of the plates, px. */
  readonly reagentShift: { readonly x: number; readonly y: number };
  readonly arrow: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };
}
export function liftOf(layout: WheelLayout, id: string): Lift | null {
  const sp = layout.spokes.find((s) => s.id === id);
  if (sp === undefined) return null;
  const box: CBox = sp.product ?? sp.none!;
  const c = Math.cos(sp.angle);
  const s = Math.sin(sp.angle);
  const { cx, cy } = layout;
  const a0 = Math.hypot(sp.arrow.x1 - cx, sp.arrow.y1 - cy);
  const a1 = Math.hypot(sp.arrow.x2 - cx, sp.arrow.y2 - cy);
  const minLen = Math.min(a1 - a0, layout.wide ? 36 : 20);
  const P = PLATE_PAD * 2;
  let kp = LIFT_PRODUCT;
  let kc = LIFT_CENTRE;
  // The grown plate stays inside the drawing: a product at the rim slides inward by what would stick out.
  const at = (k: number) => {
    const hw = (box.w / 2 + PLATE_PAD) * k + 2;
    const hh = (box.h / 2 + PLATE_PAD) * k + 2;
    const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
    return { x: clamp(box.cx, hw, layout.width - hw), y: clamp(box.cy, hh, layout.height - hh) };
  };
  let rp = 0;
  const ends = (kp: number, kc: number): [number, number] => {
    const q = at(kp);
    rp = (q.x - cx) * c + (q.y - cy) * s;
    return [
      Math.max(a0, along(layout.centre.w + P, layout.centre.h + P, c, s) * kc + LIT_GAP),
      Math.min(a1, rp - along(box.w + P, box.h + P, c, s) * kp - LIT_GAP),
    ];
  };
  // Neither plate may cover the picked spoke's own reagents: they are part of the lit path. The label may first slide
  // along its own arrow (toward the centre) by up to 40 px to clear the grown product; only then does anything shrink.
  let shift = 0;
  const moved = (t: number) => sp.reagents?.poly.map((p) => ({ x: p.x - c * t, y: p.y - s * t })) ?? null;
  let label = moved(0);
  const covers = (kp: number, kc: number) => {
    if (label === null) return false;
    const q = at(kp);
    const pw = (box.w + P) * kp;
    const ph = (box.h + P) * kp;
    const cw = (layout.centre.w + P) * kc;
    const ch = (layout.centre.h + P) * kc;
    return polysOverlap(label, corners({ cx: q.x, cy: q.y, w: pw, h: ph })) || polysOverlap(label, corners({ cx, cy, w: cw, h: ch }));
  };
  let [r0, r1] = ends(kp, kc);
  const slide = () => {
    for (let t = 0; t <= 40; t += 2) {
      label = moved(t);
      if (!covers(kp, kc)) {
        shift = t;
        return;
      }
    }
    label = moved(0);
    shift = 0;
  };
  slide();
  while ((r1 - r0 < minLen || covers(kp, kc)) && (kc > 1 || kp > 1)) {
    if (kc > 1) kc = Math.max(1, kc - 0.025);
    else kp = Math.max(1, kp - 0.025);
    [r0, r1] = ends(kp, kc);
    slide();
  }
  if (r1 - r0 < minLen) [r0, r1] = [a0, a1];
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const q = at(kp);
  return {
    product: r(kp),
    centre: r(kc),
    dx: r(q.x - box.cx),
    dy: r(q.y - box.cy),
    reagentShift: { x: r(-c * shift), y: r(-s * shift) },
    arrow: { x1: cx + c * r0, y1: cy + s * r0, x2: cx + c * r1, y2: cy + s * r1 },
  };
}

/** The centre structure of a ring for a variant. */
export function centreMol(group: WheelGroup, ring: string, variant: string): DrillMol {
  const def = group.rings.find((x) => x.id === ring) ?? group.rings[0]!;
  const id = def.centre[variant] ?? Object.values(def.centre)[0]!;
  return drawable(molById(group, id));
}

/**
 * A family's place in the group's list picks its mark, a small shape at the
 * arrow's tail and on its legend chip, so colour is never the only cue. Shapes,
 * not dashes or arrowheads: a dashed arrow or a half head already means
 * something in a mechanism.
 */
export type FamilyMark = "circle" | "square" | "triangle" | "diamond" | "ring" | "box" | "chevron";
export const MARKS: readonly FamilyMark[] = ["circle", "square", "triangle", "diamond", "ring", "box", "chevron"];
export function familyMark(group: WheelGroup, family: string): FamilyMark {
  const i = group.families.findIndex((f) => f.id === family);
  return MARKS[(i < 0 ? 0 : i) % MARKS.length]!;
}

/** SVG path of a mark of radius r centred on (0, 0). */
export function markPath(mark: FamilyMark, r: number): string {
  const f = (n: number) => n.toFixed(2);
  switch (mark) {
    case "circle":
    case "ring":
      return `M ${f(-r)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`;
    case "square":
    case "box":
      return `M ${f(-r * 0.85)} ${f(-r * 0.85)} H ${f(r * 0.85)} V ${f(r * 0.85)} H ${f(-r * 0.85)} Z`;
    case "triangle":
      return `M 0 ${f(-r)} L ${f(r * 0.95)} ${f(r * 0.7)} L ${f(-r * 0.95)} ${f(r * 0.7)} Z`;
    case "diamond":
      return `M 0 ${f(-r)} L ${f(r)} 0 L 0 ${f(r)} L ${f(-r)} 0 Z`;
    case "chevron":
      return `M ${f(-r)} ${f(-r * 0.6)} L 0 ${f(r * 0.6)} L ${f(r)} ${f(-r * 0.6)}`;
  }
}

/** Filled marks are solid; ring, box and chevron are outlines. */
export const markFilled = (m: FamilyMark) => m === "circle" || m === "square" || m === "triangle" || m === "diamond";
