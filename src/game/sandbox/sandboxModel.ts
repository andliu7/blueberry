/**
 * The sandbox's molecule mode (piece A), as pure functions the screen calls
 * and the tests pin.
 *
 * NO CHEMISTRY IS DECIDED HERE. Stereocenters, R/S, priorities and the
 * reasons an atom is or is not a stereocenter all come from the stereo core
 * (stereo.ts, RDKit at build time). This file keeps track of what the student
 * did (the wedges they flipped, the atoms they marked, the order they tapped)
 * and compares it with RDKit's answer. The only maths is geometry: turning
 * the model so priority 4 points away, and mirroring it when the drawing
 * says the other hand.
 */
import {
  cipLabel,
  handedness3D,
  handednessFromDrawing,
  neighbours,
  priorities,
  sphereSteps,
  splitSphere,
  stereocenters,
  verdict,
  type Handedness,
  type StereoBond,
  type StereoMolecule,
} from "./stereo";

// ---------------------------------------------------------------------------
// Wedges the student sets
// ---------------------------------------------------------------------------

export type WedgeKind = "wedge" | "dash";

/** One student edit: the bond drawn as a wedge, a dash or plain, with its narrow end at `center`. */
export interface WedgeEdit {
  readonly center: number;
  readonly kind: WedgeKind | null;
}

/** Student edits keyed by bond index in `mol.bonds`. */
export type DrawEdits = ReadonlyMap<number, WedgeEdit>;

/** A bond as the 2-D drawing shows it right now: its wedge (narrow end first) after the student's edits. */
export interface DrawnBond {
  readonly index: number;
  readonly a: number;
  readonly b: number;
  readonly order: StereoBond["order"];
  readonly wedge?: WedgeKind;
}

/** The bonds the skeletal drawing shows, with the student's edits applied. */
export function drawnBonds(mol: StereoMolecule, edits: DrawEdits): DrawnBond[] {
  const out: DrawnBond[] = [];
  mol.bonds.forEach((b, index) => {
    if (b.hidden === true || b.a >= mol.shown || b.b >= mol.shown) return;
    const e = edits.get(index);
    if (e === undefined) {
      out.push({ index, a: b.a, b: b.b, order: b.order, ...(b.wedge === undefined ? {} : { wedge: b.wedge }) });
      return;
    }
    const far = e.center === b.a ? b.b : b.a;
    out.push({ index, a: e.center, b: far, order: b.order, ...(e.kind === null ? {} : { wedge: e.kind }) });
  });
  return out;
}

/** The molecule as drawn: the same atoms, with each bond's wedge and narrow end as the drawing has them. */
export function asDrawn(mol: StereoMolecule, edits: DrawEdits): StereoMolecule {
  if (edits.size === 0) return mol;
  const bonds = mol.bonds.map((b, i): StereoBond => {
    const e = edits.get(i);
    if (e === undefined) return b;
    const far = e.center === b.a ? b.b : b.a;
    const base = { a: e.center, b: far, order: b.order };
    return e.kind === null ? base : { ...base, wedge: e.kind };
  });
  return { ...mol, bonds };
}

/** Bonds a student may wedge: drawn single bonds at a stereocenter. Bond index -> the stereocenter it hangs from. */
export function wedgeableBonds(mol: StereoMolecule): Map<number, number> {
  const centres = new Set(stereocenters(mol));
  const out = new Map<number, number>();
  mol.bonds.forEach((b, i) => {
    if (b.hidden === true || b.order !== 1 || b.a >= mol.shown || b.b >= mol.shown) return;
    if (centres.has(b.a)) out.set(i, b.a);
    else if (centres.has(b.b)) out.set(i, b.b);
  });
  return out;
}

/** The kind this bond shows at `center` now. A wedge whose narrow end is elsewhere counts as plain here. */
export function kindAt(mol: StereoMolecule, edits: DrawEdits, bond: number, center: number): WedgeKind | null {
  const e = edits.get(bond);
  if (e !== undefined) return e.center === center ? e.kind : null;
  const b = mol.bonds[bond]!;
  return b.a === center && b.wedge !== undefined ? b.wedge : null;
}

/** Tap a bond: plain -> wedge -> dash -> plain. Returns the new edits. */
export function cycleWedge(mol: StereoMolecule, edits: DrawEdits, bond: number, center: number): Map<number, WedgeEdit> {
  const now = kindAt(mol, edits, bond, center);
  const next: WedgeKind | null = now === null ? "wedge" : now === "wedge" ? "dash" : null;
  const out = new Map(edits);
  out.set(bond, { center, kind: next });
  return out;
}

/** Every RDKit wedge flipped (wedge <-> dash): the drawing of the mirror image. */
export function mirrorEdits(mol: StereoMolecule): Map<number, WedgeEdit> {
  const out = new Map<number, WedgeEdit>();
  mol.bonds.forEach((b, i) => {
    if (b.wedge !== undefined) out.set(i, { center: b.a, kind: b.wedge === "wedge" ? "dash" : "wedge" });
  });
  return out;
}

export function flip(h: Handedness): Handedness {
  return h === "R" ? "S" : "R";
}

/** R or S each stereocenter has in the drawing (null where the drawing does not say). */
export function drawnHands(mol: StereoMolecule, edits: DrawEdits): Map<number, Handedness | null> {
  const drawn = asDrawn(mol, edits);
  return new Map(stereocenters(mol).map((c) => [c, handednessFromDrawing(drawn, c)]));
}

/**
 * How the 3-D model must show the drawing:
 *   normal  every hand the drawing gives matches the model
 *   mirror  every hand is the opposite: show the model's mirror image
 *   mixed   some agree, some do not: a different stereoisomer the model cannot show by mirroring
 */
export type ModelFit = "normal" | "mirror" | "mixed";

export function modelFit(mol: StereoMolecule, edits: DrawEdits): ModelFit {
  let agree = 0;
  let oppose = 0;
  for (const [c, hand] of drawnHands(mol, edits)) {
    if (hand === null) continue;
    if (hand === handedness3D(mol, c)) agree++;
    else oppose++;
  }
  if (oppose === 0) return "normal";
  if (agree === 0) return "mirror";
  return "mixed";
}

/** The R or S a student should give for `center` with this drawing: the drawing's, else the model on screen. */
export function answerHand(mol: StereoMolecule, edits: DrawEdits, center: number): Handedness | null {
  const drawn = drawnHands(mol, edits).get(center) ?? null;
  if (drawn !== null) return drawn;
  const model = handedness3D(mol, center);
  if (model === null) return null;
  return modelFit(mol, edits) === "mirror" ? flip(model) : model;
}

/** RDKit's own label, for a check that the untouched drawing reads as RDKit says. */
export function rdkitHand(mol: StereoMolecule, center: number): Handedness | null {
  return cipLabel(mol, center);
}

// ---------------------------------------------------------------------------
// 3-D: mirror, and turn priority 4 to the back
// ---------------------------------------------------------------------------

export interface Point3 {
  readonly el: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The model's atoms, mirrored through the y-z plane when the drawing is the other hand. */
export function modelAtoms(mol: StereoMolecule, mirrored: boolean): Point3[] {
  return mol.atoms.map((a) => ({ el: a.el, x: mirrored ? -a.x : a.x, y: a.y, z: a.z }));
}

/**
 * The yaw and pitch (beats/model3d.ts `place`) that point the bond from
 * `center` to its priority 4 group straight away from the viewer. Looking
 * down that bond, 1 -> 2 -> 3 clockwise is R; the tests check that on every
 * labelled centre with the projected positions.
 */
export function turnFourBack(atoms: readonly Point3[], mol: StereoMolecule, center: number): { yaw: number; pitch: number } {
  const four = priorities(mol, center)[3]!;
  const c = atoms[center]!;
  const f = atoms[four]!;
  const vx = f.x - c.x;
  const vy = f.y - c.y;
  const vz = f.z - c.z;
  const yaw = Math.atan2(vx, -vz);
  const rxz = Math.hypot(vx, vz);
  const pitch = Math.atan2(-vy, rxz);
  return { yaw, pitch };
}

/** Clockwise or not on a screen with y DOWN, going a -> b -> c around their centroid. */
export function clockwiseOnScreen(a: { sx: number; sy: number }, b: { sx: number; sy: number }, c: { sx: number; sy: number }): boolean {
  const cross = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx);
  return cross > 0;
}

// ---------------------------------------------------------------------------
// Mark stereocenters, and why
// ---------------------------------------------------------------------------

/** A plain reason, from RDKit's verdict, for an atom being or not being a stereocenter. */
export function reasonFor(mol: StereoMolecule, atom: number): string {
  const v = verdict(mol, atom);
  if (v.verdict === "stereocenter") return "Four different groups. It is a stereocenter.";
  if (v.verdict === "twoSame") return "Two of its groups are the same. Not a stereocenter.";
  return v.groups === 3 ? "It holds only three groups. Not a stereocenter." : `It holds ${v.groups} groups, not four. Not a stereocenter.`;
}

/** Heavy atoms a student can tap in "mark" (every atom RDKit gave a verdict for). */
export function markable(mol: StereoMolecule): number[] {
  return mol.candidates.map((c) => c.atom);
}

export interface MarkResult {
  readonly right: number[];
  /** Marked, but RDKit says no. */
  readonly wrong: number[];
  /** Not marked, but RDKit says yes. */
  readonly missed: number[];
  readonly allRight: boolean;
}

export function gradeMarks(mol: StereoMolecule, marked: ReadonlySet<number>): MarkResult {
  const truth = new Set(stereocenters(mol));
  const right = [...marked].filter((a) => truth.has(a)).sort((x, y) => x - y);
  const wrong = [...marked].filter((a) => !truth.has(a)).sort((x, y) => x - y);
  const missed = [...truth].filter((a) => !marked.has(a)).sort((x, y) => x - y);
  return { right, wrong, missed, allRight: wrong.length === 0 && missed.length === 0 };
}

// ---------------------------------------------------------------------------
// Count priorities 1-4
// ---------------------------------------------------------------------------

export interface PriorityResult {
  /** Neighbour -> true if the student's number is RDKit's. */
  readonly correct: ReadonlyMap<number, boolean>;
  readonly allRight: boolean;
  /** A plain hint about the first mix-up, or null. */
  readonly hint: string | null;
}

/** Tap order -> priorities. Three taps are enough: the last group is 4. */
export function picksToRanks(mol: StereoMolecule, center: number, picks: readonly number[]): Map<number, number> {
  const out = new Map<number, number>();
  picks.forEach((nb, i) => out.set(nb, i + 1));
  if (picks.length === 3) {
    const last = neighbours(mol, center).find((n) => !picks.includes(n));
    if (last !== undefined) out.set(last, 4);
  }
  return out;
}

function ordinal(n: number): string {
  return n === 1 ? "first" : n === 2 ? "second" : n === 3 ? "third" : `${n}th`;
}

export function gradePriorities(mol: StereoMolecule, center: number, picks: readonly number[]): PriorityResult {
  const truth = priorities(mol, center);
  const ranks = picksToRanks(mol, center, picks);
  const correct = new Map<number, boolean>();
  for (const [nb, rank] of ranks) correct.set(nb, truth[rank - 1] === nb);
  const allRight = ranks.size === 4 && [...correct.values()].every(Boolean);
  let hint: string | null = null;
  if (!allRight) {
    for (let r = 1; r <= 4; r++) {
      const mine = [...ranks].find(([, rank]) => rank === r)?.[0];
      const real = truth[r - 1]!;
      if (mine === undefined || mine === real) continue;
      const sphere = splitSphere(sphereSteps(mol, center), mine, real);
      hint =
        sphere === null || sphere === 1
          ? "Compare the atoms touching the stereocenter first. Higher atomic number wins."
          : `Two groups start with the same atom. Step out: they first differ at the ${ordinal(sphere)} atom out.`;
      break;
    }
  }
  return { correct, allRight, hint };
}

/** Heavy atoms and bonds the step-out walk lights up to the sphere where two groups split, on the branches in `only` (all when omitted). */
export function walkTo(mol: StereoMolecule, center: number, sphere: number, only?: readonly number[]): { atoms: Set<number>; bonds: Set<string> } {
  const atoms = new Set<number>();
  const bonds = new Set<string>();
  for (const step of sphereSteps(mol, center)) {
    if (step.sphere > sphere) break;
    for (const br of step.branches) {
      if (only !== undefined && !only.includes(br.from)) continue;
      for (const a of br.atoms) if (!a.dup && mol.atoms[a.atom]!.el !== "H") atoms.add(a.atom);
      for (const [x, y] of br.bonds) bonds.add(bondKey(x, y));
    }
  }
  return { atoms, bonds };
}

export function bondKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

// ---------------------------------------------------------------------------
// Labels a student reads
// ---------------------------------------------------------------------------

const ELEMENT_NAME: Readonly<Record<string, string>> = {
  C: "carbon",
  H: "hydrogen",
  O: "oxygen",
  N: "nitrogen",
  Br: "bromine",
  Cl: "chlorine",
  F: "fluorine",
  I: "iodine",
  S: "sulfur",
  P: "phosphorus",
};

export function elementName(el: string): string {
  return ELEMENT_NAME[el] ?? el;
}

/** Short names for the chips, with A and B on molecules that share a name (the two hands of 2-butanol). */
export function chipLabels(mols: readonly StereoMolecule[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const m of mols) count.set(m.name, (count.get(m.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const m of mols) {
    // A row whose SMILES sets no hand at any stereocenter (the generated name carries a note after a comma).
    if (m.stereocenters.length > 0 && m.stereocenters.every((s) => s.label === null)) {
      out.set(m.id, `${m.name.split(",")[0]!} (hand not set)`);
      continue;
    }
    if ((count.get(m.name) ?? 0) < 2) {
      out.set(m.id, m.name);
      continue;
    }
    const n = seen.get(m.name) ?? 0;
    seen.set(m.name, n + 1);
    out.set(m.id, `${m.name} ${String.fromCharCode(65 + n)}`);
  }
  return out;
}
