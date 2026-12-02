/**
 * The shape of the stereo core's data (stereoSet.generated.ts).
 *
 * Every value in that file is derived by scripts/gen_stereo_set.py with
 * Python RDKit: coordinates, wedges, stereocenter flags, CIP labels, the
 * priority ranking and the sphere-by-sphere tie-break steps. Nothing here is
 * typed by hand. Kept apart from stereo.ts so the generated file can import
 * types without importing code.
 */

export interface StereoAtom {
  readonly el: string;
  /** 3-D position in angstroms (ETKDGv3 then MMFF), centred on the molecule. Every atom has one, every H included. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 2-D position (RDKit units, y UP) for the atoms a skeletal drawing shows; absent for hidden H. */
  readonly x2?: number;
  readonly y2?: number;
  /** Hydrogens this atom carries in the 2-D drawing but does not draw. Present on drawn atoms. */
  readonly h?: number;
  readonly charge?: number;
}

export type BondOrder = 1 | 1.5 | 2 | 3;

export interface StereoBond {
  /** For a wedge or dash, `a` is the narrow end (the stereocenter), as RDKit drew it. */
  readonly a: number;
  readonly b: number;
  readonly order: BondOrder;
  readonly wedge?: "wedge" | "dash";
  /** A bond to an H the skeletal drawing hides; still drawn in 3-D. */
  readonly hidden?: true;
}

/** One atom reached in a sphere. `dup` marks a CIP duplicate (a double bond's extra partner, or a ring closure). */
export interface SphereAtom {
  readonly atom: number;
  readonly dup: boolean;
}

/**
 * One branch at one sphere: the group that starts at neighbour `from`.
 *
 * Sphere 1: `atoms` is the neighbour itself and `sets` is its one symbol.
 * Sphere k > 1: `atoms` are the atoms one bond further out, `bonds` the bonds
 * just crossed (the ones to highlight), and `sets` the substituent set of each
 * atom of the previous sphere, highest first, in the order they are compared.
 * "0" is a phantom (a lone pair or an empty spot); an H's set is ["0","0","0"].
 */
export interface SphereBranch {
  readonly from: number;
  readonly atoms: readonly SphereAtom[];
  readonly bonds: readonly (readonly [number, number])[];
  readonly sets: readonly (readonly string[])[];
}

export interface SphereStep {
  /** 1 is the atoms bonded to the centre. */
  readonly sphere: number;
  /** Only the branches still tied when this sphere starts (all four at sphere 1). */
  readonly branches: readonly SphereBranch[];
  /** The neighbours after this sphere, as tie groups, highest priority first. */
  readonly groups: readonly (readonly number[])[];
  /** True when this sphere split at least one tie. */
  readonly decided: boolean;
}

export interface Stereocenter {
  readonly atom: number;
  /** From RDKit's new CIP labeler; null when the SMILES leaves it unspecified. */
  readonly label: "R" | "S" | null;
  /** The four neighbours, priority 1 first. */
  readonly ranking: readonly number[];
  readonly steps: readonly SphereStep[];
}

export type Candidate =
  | { readonly atom: number; readonly verdict: "stereocenter" }
  /** sp3 with four groups, two (or three) of them the same: `same` lists them, `steps` shows they never split. */
  | { readonly atom: number; readonly verdict: "twoSame"; readonly same: readonly number[]; readonly steps: readonly SphereStep[] }
  /** Not sp3, or fewer than four groups (a lone pair counts as no group). */
  | { readonly atom: number; readonly verdict: "notFourGroups"; readonly groups: number };

export interface StereoMolecule {
  readonly id: string;
  /** A plain name with no R/S in it; the label comes from `stereocenters`. */
  readonly name: string;
  /** The SMILES the script was given; atom indices follow its order, then the H. */
  readonly smiles: string;
  /** Atoms [0, shown) are the ones the skeletal drawing places. */
  readonly shown: number;
  readonly atoms: readonly StereoAtom[];
  readonly bonds: readonly StereoBond[];
  readonly stereocenters: readonly Stereocenter[];
  /** One verdict per heavy atom, for "is this a stereocenter?". */
  readonly candidates: readonly Candidate[];
}
