/**
 * The owner's stereocentre rule (17 Dec 2026), applied where every figure is
 * drawn (StructureFigure.tsx and GuideMol.tsx) rather than in each generator:
 *
 *   no wedge or dash ends on a hydrogen. At each stereocentre the H stays
 *   implicit and the one wedge or dash sits on a heavy substituent (the OH is
 *   drawn on the wedge or dash, its H is implied). One per centre is enough
 *   to fix the configuration.
 *
 * Most generators already do this: RDKit's WedgeMolBonds marks one bond per
 * stereocentre and leaves the H implicit. A few drawings carry an explicit H
 * on a wedge or dash (ring fusions, the epoxide and Diels-Alder answers). For
 * each of those, the H and its bond are taken out and a wedge or dash is put
 * on one of the centre's heavy bonds instead, choosing the bond and the kind
 * that keep the centre's handedness (checked here with a 3-D sign test, and
 * against RDKit by scripts/check_stereo_partners.py).
 *
 * Pure numbers, no React, so the node test suite can walk every figure.
 */
import type { Figure, FigureBond, FigureLabel } from "./figures";

/** Two bond ends closer than this are the same atom (matches figures.ts). */
const SAME_ATOM = 0.6;
/** How far out of the page a wedge or dash points, as an angle, for the handedness test. */
const TILT = (40 * Math.PI) / 180;

type Point = readonly [number, number];
type Stereo = "wedge" | "hash";
type Vec3 = readonly [number, number, number];

const opposite = (kind: Stereo): Stereo => (kind === "wedge" ? "hash" : "wedge");
const near = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < SAME_ATOM;
const key = (p: Point) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

/** The far end of a bond that has one end at `at`, or null when neither end is there. */
function farEnd(bond: FigureBond, at: Point): Point | null {
  if (near([bond.x1, bond.y1], at)) return [bond.x2, bond.y2];
  if (near([bond.x2, bond.y2], at)) return [bond.x1, bond.y1];
  return null;
}

/** What the suite needs to know about one stereocentre as drawn. */
export interface StereoCentre {
  readonly x: number;
  readonly y: number;
  /** Whether an explicit H on a wedge or dash was moved off this centre. */
  readonly moved: boolean;
  /** Set when an H on a wedge or dash could not be moved without changing the centre. */
  readonly stuck?: true;
}

interface Applied {
  readonly figure: Figure;
  readonly centres: readonly StereoCentre[];
}

const cache = new WeakMap<Figure, Applied>();

/**
 * The figure as it is drawn: every wedge or dash to an H replaced by one on a
 * heavy bond. Returns the same object when nothing changes, and the same
 * result for the same figure (cached), so it is cheap to call from a render
 * and from the box fitting. Any figure shape that extends Figure goes through.
 */
export function withStereoRule<F extends Figure>(figure: F): F {
  return apply(figure).figure as F;
}

/** Every stereocentre (narrow end of a wedge or dash) in the authored figure, for the suite. */
export function stereoCentres(figure: Figure): readonly StereoCentre[] {
  return apply(figure).centres;
}

function apply(figure: Figure): Applied {
  const hit = cache.get(figure);
  if (hit !== undefined) return hit;
  const result = compute(figure);
  cache.set(figure, result);
  return result;
}

/**
 * The "H" label a bond ends on, if any: an H just past the bond's wide end,
 * on its line (a bond stops short of its letter).
 */
export function hydrogenAt(bond: FigureBond, labels: readonly FigureLabel[]): number {
  const length = Math.hypot(bond.x2 - bond.x1, bond.y2 - bond.y1) || 1;
  const ux = (bond.x2 - bond.x1) / length;
  const uy = (bond.y2 - bond.y1) / length;
  return labels.findIndex((label) => {
    if (label.t !== "H") return false;
    const size = label.size ?? 15;
    const cx = label.x;
    const cy = label.y - size * 0.35;
    const along = (cx - bond.x1) * ux + (cy - bond.y1) * uy;
    const off = Math.abs((cx - bond.x1) * -uy + (cy - bond.y1) * ux);
    return along > length - 1 && along < length + size && off < size * 0.6;
  });
}

function compute(figure: Figure): Applied {
  const source = figure.bonds ?? [];
  if (!source.some((bond) => bond.stereo !== undefined)) return { figure, centres: [] };

  let bonds: (FigureBond | null)[] = [...source];
  let labels: (FigureLabel | null)[] = [...(figure.labels ?? [])];
  const centres = new Map<string, StereoCentre>();
  for (const bond of source) {
    if (bond.stereo === undefined || bond.arrow === true) continue;
    const k = key([bond.x1, bond.y1]);
    if (!centres.has(k)) centres.set(k, { x: bond.x1, y: bond.y1, moved: false });
  }

  source.forEach((bond, index) => {
    if (bond.stereo === undefined || bond.arrow === true) return;
    const h = hydrogenAt(bond, labels.filter((l): l is FigureLabel => l !== null));
    if (h < 0) return;
    const hLabel = labels.filter((l): l is FigureLabel => l !== null)[h]!;
    const at: Point = [bond.x1, bond.y1];
    const live = bonds.flatMap((b, i) => (b === null || i === index || b.arrow === true ? [] : [{ bond: b, i }]));
    const heavy = live.filter(({ bond: b }) => farEnd(b, at) !== null);
    const moved = moveOffHydrogen(at, bond, heavy, live);
    const k = key(at);
    if (moved === null) {
      centres.set(k, { x: at[0], y: at[1], moved: false, stuck: true });
      return;
    }
    bonds = bonds.map((b, i) => (i === index ? null : moved.has(i) ? moved.get(i)! : b));
    labels = labels.map((l) => (l === hLabel ? null : l));
    centres.set(k, { x: at[0], y: at[1], moved: true });
  });

  const nextBonds = bonds.filter((b): b is FigureBond => b !== null);
  const nextLabels = labels.filter((l): l is FigureLabel => l !== null);
  const changed = nextBonds.length !== source.length || nextBonds.some((b, i) => b !== source[i]);
  return {
    figure: changed ? { ...figure, bonds: nextBonds, labels: nextLabels } : figure,
    centres: [...centres.values()],
  };
}

/**
 * The bonds to change so the centre at `at` keeps its handedness once the H
 * bond `toH` is gone: none, when another heavy bond there is already a wedge
 * or dash that says the same; otherwise one heavy single bond turned into a
 * wedge or dash: a lone end group first, then a bond to a plain carbon, and a
 * bond to another stereocentre last.
 * Null when nothing works.
 */
function moveOffHydrogen(
  at: Point,
  toH: FigureBond,
  heavy: readonly { bond: FigureBond; i: number }[],
  all: readonly { bond: FigureBond; i: number }[],
): Map<number, FigureBond> | null {
  if (heavy.length !== 3) return null;
  const hDir = stereoVector(at, [toH.x2, toH.y2], toH.stereo);
  // Neighbours in a fixed order, so the before and after signs compare like with like.
  const ordered = [...heavy].sort((a, b) => key(farEnd(a.bond, at)!).localeCompare(key(farEnd(b.bond, at)!)));
  const vectorOf = (bond: FigureBond) => {
    const far = farEnd(bond, at)!;
    const stereo = bond.stereo !== undefined && near([bond.x1, bond.y1], at) ? bond.stereo : undefined;
    return stereoVector(at, far, stereo);
  };
  const before = handedness(ordered.map(({ bond }) => vectorOf(bond)), hDir);
  if (before === 0) return null;
  const implicitH = (vs: readonly Vec3[]) => {
    const s = vs.reduce<Vec3>((acc, v) => [acc[0] - v[0], acc[1] - v[1], acc[2] - v[2]], [0, 0, 0]);
    return s;
  };
  const afterOf = (vs: readonly Vec3[]) => handedness(vs, implicitH(vs));

  // 1. Another heavy bond here is already a wedge or dash: dropping the H may be all it takes.
  const hasStereo = ordered.some(({ bond }) => bond.stereo !== undefined && near([bond.x1, bond.y1], at));
  if (hasStereo && afterOf(ordered.map(({ bond }) => vectorOf(bond))) === before) return new Map();

  // 2. Turn one heavy single bond, best candidate first.
  const isLone = (bond: FigureBond, i: number) => {
    const far = farEnd(bond, at)!;
    return !all.some(({ bond: other, i: j }) => j !== i && farEnd(other, far) !== null);
  };
  // A wedge whose wide end is another stereocentre reads two ways, so that bond comes last.
  const isCentre = (p: Point) => all.some(({ bond: other }) => other.stereo !== undefined && near([other.x1, other.y1], p));
  const candidates = ordered
    .filter(({ bond }) => (bond.order ?? 1) === 1 && bond.bold !== true && bond.stereo === undefined)
    .map((c) => ({ ...c, rank: isLone(c.bond, c.i) ? 0 : isCentre(farEnd(c.bond, at)!) ? 2 : 1 }))
    .sort((a, b) => a.rank - b.rank);
  for (const { bond, i } of candidates) {
    for (const kind of [opposite(toH.stereo!), toH.stereo!]) {
      const far = farEnd(bond, at)!;
      const turned: FigureBond = { ...bond, x1: at[0], y1: at[1], x2: far[0], y2: far[1], stereo: kind };
      const vs = ordered.map(({ bond: b, i: j }) => vectorOf(j === i ? turned : b));
      if (afterOf(vs) === before) return new Map([[i, turned]]);
    }
  }
  return null;
}

/** A bond as a 3-D direction: in the page, or tilted toward (wedge) or away from (dash) the reader. */
function stereoVector(at: Point, far: Point, stereo: Stereo | undefined): Vec3 {
  const dx = far[0] - at[0];
  const dy = far[1] - at[1];
  const length = Math.hypot(dx, dy) || 1;
  const flat = stereo === undefined ? 1 : Math.cos(TILT);
  const z = stereo === undefined ? 0 : (stereo === "wedge" ? 1 : -1) * Math.sin(TILT);
  return [(dx / length) * flat, (dy / length) * flat, z];
}

/** The sign of the tetrahedron the three heavy neighbours make with the H: which hand the centre is. */
function handedness(vs: readonly Vec3[], h: Vec3): -1 | 0 | 1 {
  const [a, b, c] = vs.map((v) => [v[0] - h[0], v[1] - h[1], v[2] - h[2]] as const);
  const det =
    a![0] * (b![1] * c![2] - b![2] * c![1]) - a![1] * (b![0] * c![2] - b![2] * c![0]) + a![2] * (b![0] * c![1] - b![1] * c![0]);
  return Math.abs(det) < 1e-6 ? 0 : det > 0 ? 1 : -1;
}
