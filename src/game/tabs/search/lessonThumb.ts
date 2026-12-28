/**
 * A row's small drawing, unpacked. scripts/lesson_index.dump.ts packs the sandbox list's own still scene (thumbScene in
 * MechanismMode.tsx) down to what a still picture needs; this puts it back into the scene the drawing component reads.
 */
import type { SkeletalScene } from "../../cards/wheel/skeletalScene";

export interface PackedScene {
  /** Element, x, y, charge, lone pairs, hydrogens, and the R group's label if it is one. */
  readonly a: readonly (readonly (string | number)[])[];
  /** Two places in `a`, the bond order, and for a wedge or hash its kind and the place of its narrow end. */
  readonly b: readonly (readonly (string | number)[])[];
}

export function unpackScene(p: PackedScene): SkeletalScene {
  const atoms = p.a.map((row, i) => {
    const [el, x, y, charge, lp, h, label] = row as [string, number, number, number, number, number, string?];
    return { id: `a${i}`, el, rLabel: label ?? null, h, spectator: false, x0: x, y0: y, x1: x, y1: y, charge0: charge, charge1: charge, lp0: lp, lp1: lp, enters: false, bystander: false };
  });
  const bonds = p.b.map((row) => {
    const [i, j, order, kind, from] = row as [number, number, number, ("wedge" | "hash")?, number?];
    const stereo = kind === undefined ? {} : { stereo0: { kind, from: `a${from}` }, stereo1: { kind, from: `a${from}` } };
    return { id: `b${i}-${j}`, a: `a${i}`, b: `a${j}`, order0: order, order1: order, phase: "persistent" as const, growFrom: `a${i}`, ...stereo };
  });
  const xs = atoms.map((a) => a.x0);
  const ys = atoms.map((a) => a.y0);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  return { atoms, bonds, arrows: [], box, focus: box };
}
