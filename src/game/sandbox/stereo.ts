/**
 * The shared stereo core: what the sandbox (piece A) and the stereocenter walk
 * question (piece C) both read.
 *
 * NO CHEMISTRY IS DECIDED HERE. Stereocenters, CIP labels, priority rankings
 * and tie-break steps are RDKit's, computed at build time by
 * scripts/gen_stereo_set.py and checked there against rdCIPLabeler. This file
 * only looks them up, and does geometry: reading R or S off coordinates with
 * RDKit's ranking, so a student who flips a wedge sees the label RDKit's
 * ranking implies for the drawing they made.
 *
 * Load it lazily: the data is about 120 kB of JSON-like literals, so import
 * this module only from a React.lazy screen.
 */
import { STEREO_SET } from "./stereoSet.generated";
import type { Candidate, SphereStep, StereoBond, StereoMolecule } from "./stereoTypes";

export type * from "./stereoTypes";

export type Handedness = "R" | "S";
type Vec3 = readonly [number, number, number];

const BY_ID = new Map(STEREO_SET.map((m) => [m.id, m]));

export function stereoMolecules(): readonly StereoMolecule[] {
  return STEREO_SET;
}

export function stereoMolecule(id: string): StereoMolecule | null {
  return BY_ID.get(id) ?? null;
}

/** Atom indices bonded to `atom`, H included. */
export function neighbours(mol: StereoMolecule, atom: number): number[] {
  const out: number[] = [];
  for (const b of mol.bonds) {
    if (b.a === atom) out.push(b.b);
    else if (b.b === atom) out.push(b.a);
  }
  return out;
}

export function bondBetween(mol: StereoMolecule, i: number, j: number): StereoBond | null {
  return mol.bonds.find((b) => (b.a === i && b.b === j) || (b.a === j && b.b === i)) ?? null;
}

/** Atom indices RDKit flags as stereocenters (FindPotentialStereo). */
export function stereocenters(mol: StereoMolecule): number[] {
  return mol.stereocenters.map((s) => s.atom);
}

export function isStereocenter(mol: StereoMolecule, atom: number): boolean {
  return mol.stereocenters.some((s) => s.atom === atom);
}

function center(mol: StereoMolecule, atom: number) {
  const s = mol.stereocenters.find((c) => c.atom === atom);
  if (s === undefined) throw new Error(`${mol.id}: atom ${atom} is not a stereocenter`);
  return s;
}

/** RDKit's CIP label, or null when the SMILES left the centre unspecified. */
export function cipLabel(mol: StereoMolecule, atom: number): Handedness | null {
  return center(mol, atom).label;
}

/** The four neighbours of a stereocenter, priority 1 first. */
export function priorities(mol: StereoMolecule, atom: number): readonly number[] {
  return center(mol, atom).ranking;
}

/** 1 to 4: the priority of `neighbour` at stereocenter `atom`. */
export function priorityOf(mol: StereoMolecule, atom: number, neighbour: number): 1 | 2 | 3 | 4 {
  const i = priorities(mol, atom).indexOf(neighbour);
  if (i < 0) throw new Error(`${mol.id}: ${neighbour} is not bonded to ${atom}`);
  return (i + 1) as 1 | 2 | 3 | 4;
}

/** "Is this a stereocenter?" for any heavy atom, with the reason. */
export function verdict(mol: StereoMolecule, atom: number): Candidate {
  const c = mol.candidates.find((v) => v.atom === atom);
  if (c === undefined) throw new Error(`${mol.id}: no verdict for atom ${atom}`);
  return c;
}

/**
 * The step-out walk: one entry per sphere, for a stereocenter (ending when all
 * four groups are ranked) or for an sp3 atom with two same groups (ending
 * when the tied groups run out). Empty for an atom with fewer than four groups.
 */
export function sphereSteps(mol: StereoMolecule, atom: number): readonly SphereStep[] {
  const s = mol.stereocenters.find((c) => c.atom === atom);
  if (s !== undefined) return s.steps;
  const v = verdict(mol, atom);
  return v.verdict === "twoSame" ? v.steps : [];
}

/** The sphere at which neighbour `a` and neighbour `b` stop being tied, or null if they never do. */
export function splitSphere(steps: readonly SphereStep[], a: number, b: number): number | null {
  for (const step of steps) {
    if (!step.groups.some((g) => g.includes(a) && g.includes(b))) return step.sphere;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Geometry: R or S from a ranking and positions
// ---------------------------------------------------------------------------

function sub(p: Vec3, q: Vec3): Vec3 {
  return [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
}

function det(a: Vec3, b: Vec3, c: Vec3): number {
  return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

/**
 * R or S from four positions in priority order. The signed volume of the
 * tetrahedron (1, 2, 3 measured from 4) is positive for S. The same sign rule
 * scripts/gen_stereo_set.py checks against rdCIPLabeler on every centre.
 */
export function handednessOf(p1: Vec3, p2: Vec3, p3: Vec3, p4: Vec3): Handedness | null {
  const v = det(sub(p1, p4), sub(p2, p4), sub(p3, p4));
  if (Math.abs(v) < 1e-6) return null;
  return v > 0 ? "S" : "R";
}

/** R or S read off the 3-D model with RDKit's ranking. Matches cipLabel on every labelled centre (tests pin it). */
export function handedness3D(mol: StereoMolecule, atom: number): Handedness | null {
  const at = (i: number): Vec3 => {
    const a = mol.atoms[i]!;
    return [a.x, a.y, a.z];
  };
  const [r1, r2, r3, r4] = priorities(mol, atom) as [number, number, number, number];
  return handednessOf(at(r1), at(r2), at(r3), at(r4));
}

/** A drawn wedge state for one bond, keyed by the bond's index in `mol.bonds`. null clears it. */
export type WedgeEdits = ReadonlyMap<number, "wedge" | "dash" | null>;

/**
 * R or S implied by a skeletal drawing: 2-D positions, with each wedged
 * neighbour lifted toward the viewer and each dashed one pushed away. Pass
 * `edits` to read a drawing the student changed. Null when the drawing does
 * not fix the centre (no wedge or dash at it, or all four flat).
 *
 * A wedge whose narrow end is NOT at this centre says nothing about it here.
 */
export function handednessFromDrawing(mol: StereoMolecule, atom: number, edits: WedgeEdits = new Map()): Handedness | null {
  const ranking = priorities(mol, atom);
  const c = mol.atoms[atom]!;
  if (c.x2 === undefined || c.y2 === undefined) return null;
  const lift = new Map<number, number>();
  mol.bonds.forEach((b, i) => {
    const kind = edits.has(i) ? edits.get(i) : b.wedge;
    if (kind === undefined || kind === null || b.a !== atom) return;
    lift.set(b.b, kind === "wedge" ? 1 : -1);
  });
  if (lift.size === 0) return null;
  const pts = ranking.map((i): Vec3 | null => {
    const a = mol.atoms[i]!;
    if (a.x2 === undefined || a.y2 === undefined) return null;
    return [a.x2 - c.x2!, a.y2 - c.y2!, lift.get(i) ?? 0];
  });
  if (pts.some((p) => p === null)) return null;
  const [p1, p2, p3, p4] = pts as [Vec3, Vec3, Vec3, Vec3];
  return handednessOf(p1, p2, p3, p4);
}

/** Index of the bond RDKit wedged or dashed at `atom`, or -1. */
export function wedgedBondAt(mol: StereoMolecule, atom: number): number {
  return mol.bonds.findIndex((b) => b.a === atom && b.wedge !== undefined);
}
