/**
 * "Draw it from the name": the data shapes. Data only, no React and no
 * Ketcher, so the tests and the page share it.
 *
 * Every value of these types is written by scripts/gen_name_draw.py. One spec
 * builds both the name and the structure there, so the two cannot disagree,
 * and the name is then read back by OPSIN and matched to PubChem.
 */
import type { Figure } from "../../onboarding/figures";

/** What the name is built on: an open chain, a ring of single bonds, or a benzene ring. */
export type Parent = "chain" | "ring" | "benzene";

/** The main group, which gives the ending. */
export type Group = "ol" | "amine" | "one" | "al" | "oic" | "ene" | "yne";

/** A substituent, which is only ever a prefix. */
export type SubKind = "bromo" | "ethyl" | "methyl";

/** One molecule, described the way its name describes it. */
export interface NameSpec {
  readonly parent: Parent;
  /** Carbons in the chain or ring. */
  readonly n: number;
  /** Null for a plain alkane, cycloalkane or benzene. */
  readonly group: Group | null;
  /** The carbon the main group is on (a double or triple bond: where it starts). Null with no group. */
  readonly at: number | null;
  /** Each substituent: the carbon it is on, and what it is. */
  readonly subs: readonly (readonly [number, SubKind])[];
}

export interface NameDrawItem {
  readonly id: string;
  /** The name the student is asked to draw. */
  readonly name: string;
  /** 1: one thing to place. 2: a main group and a substituent, or two substituents. 3: rings and benzene. */
  readonly tier: 1 | 2 | 3;
  /** RDKit canonical SMILES of the answer. */
  readonly smiles: string;
  /** Standard InChI of the answer with no stereo. A drawing is graded against this. */
  readonly inchi: string;
  readonly spec: NameSpec;
  /** The answer drawn, with its chain or ring carbons numbered. Shown only after the tries are spent. */
  readonly figure: Figure;
}

/** A checked molecule of the family, asked or not, so a wrong drawing can be named. */
export interface KnownStructure {
  readonly inchi: string;
  readonly name: string;
  readonly spec: NameSpec;
}
