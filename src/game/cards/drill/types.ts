/**
 * The shape of the reaction drill's data (u<N>.generated.ts), gauntlet 1 Dec
 * 2026, piece F.
 *
 * Every value is derived by scripts/gen_reaction_drill.py with Python RDKit:
 * each product, minor product and wrong choice is the output of a reaction
 * SMARTS template run on a curated substrate; drawings, wedges and R/S come
 * from RDKit's own 2-D layout and CIP labeller. Nothing here is typed by hand.
 * Kept apart from drill.ts so the generated files import types, not code.
 *
 * The molecules are lean on purpose: the drill only draws, so a DrillMol has
 * the 2-D drawing and the InChI the grader compares, and none of the 3-D model
 * or stereo-walk data the sandbox's RxSpecies carries (that would multiply each
 * unit's file several times over).
 */

export interface DrillAtom {
  readonly el: string;
  /** 2-D position, RDKit units, y up. */
  readonly x: number;
  readonly y: number;
  /** Hydrogens written beside the letter (never drawn as atoms). */
  readonly h?: number;
  readonly charge?: number;
}

export interface DrillBond {
  /** For a wedge or dash, `a` is the narrow end (the stereocenter), as RDKit drew it. */
  readonly a: number;
  readonly b: number;
  /** Kekulé orders: an aromatic ring is drawn with alternating double bonds, as on an exam. */
  readonly order: 1 | 2 | 3;
  readonly wedge?: "wedge" | "dash";
}

export interface DrillMol {
  readonly id: string;
  /** Canonical SMILES: the data's key and the test's handle. Never shown to a student. */
  readonly smiles: string;
  readonly formula: string;
  readonly inchi: string;
  /** The mirror image's InChI, or null when the molecule is its own mirror image. */
  readonly mirrorInchi: string | null;
  readonly atoms: readonly DrillAtom[];
  readonly bonds: readonly DrillBond[];
  /** RDKit's R/S on each assigned stereocenter. */
  readonly hands: readonly { readonly atom: number; readonly label: "R" | "S" }[];
}

/**
 * Why a wrong choice is wrong, in the order the script prefers them:
 *   minor        it forms too, but less of it (Zaitsev's other alkene, the 1,2 adduct)
 *   otherRegio   the same reaction at the other site (anti-Markovnikov, meta for o/p)
 *   otherStereo  right atoms, wrong 3-D (the mirror, the cis for a trans)
 *   overReaction the reaction kept going (acid for aldehyde, a second addition)
 *   stopsEarly   the reaction stopped short (aldehyde for acid, the aldol before heat)
 *   otherFamily  what a different reaction makes from the same start
 *   noChange     a starting material, unchanged
 */
export type DistractorWhy = "minor" | "otherRegio" | "otherStereo" | "overReaction" | "stopsEarly" | "otherFamily" | "noChange";

/**
 * What the accepted products are, stereochemically (the sandbox's words):
 * none, single (one hand), racemic (both hands, either accepted), meso.
 */
export type DrillStereo = "none" | "single" | "racemic" | "meso";

export interface DrillItemRow {
  /** `${unit}:${family}:${substrate slug}`. */
  readonly id: string;
  readonly family: string;
  /** 1 to 3, derived by the script: 3 = new stereocenters or a tier 3 family; 2 = a regio choice, a ring or 10+ heavy atoms; else 1. */
  readonly level: 1 | 2 | 3;
  readonly substrate: string;
  readonly substrateName: string;
  /** A second organic reactant drawn before the arrow (the dienophile, the alcohol), or null. */
  readonly partner: string | null;
  readonly partnerName: string | null;
  /** True when the substrate reacts with a second copy of itself (self-aldol, self-Claisen). */
  readonly twice: boolean;
  /** Every accepted answer: a racemic pair, or ortho and para together. The first is the one drawn. */
  readonly products: readonly string[];
  readonly minor: readonly string[];
  readonly distractors: readonly { readonly species: string; readonly why: DistractorWhy; readonly from: string | null }[];
  readonly stereo: DrillStereo;
}

export interface DrillFamilyRow {
  /** The curriculum row id in src/data/reactions.ts, or "sandbox:<family>" for Orgo I review. */
  readonly id: string;
  readonly name: string;
  /** Staged lines over the arrow: "1. CH₃MgBr, THF", "2. H₃O⁺". */
  readonly reagents: readonly string[];
  /** One plain sentence on what happens. */
  readonly how: string;
  readonly tier: number;
  readonly count: number;
}

export type DrillPin =
  | { readonly family: string; readonly kind: "curriculum"; readonly row: string; readonly reactant: string; readonly product: string; readonly made: string }
  | { readonly family: string; readonly kind: "sandbox"; readonly pair: string; readonly inchi: readonly string[] };

export interface DrillUnitData {
  readonly unit: string;
  readonly families: readonly DrillFamilyRow[];
  readonly species: readonly DrillMol[];
  readonly items: readonly DrillItemRow[];
  readonly pins: readonly DrillPin[];
}

/** One item with its molecules resolved, ready to draw. */
export interface DrillItem {
  readonly id: string;
  readonly unit: string;
  readonly family: string;
  readonly familyName: string;
  readonly level: 1 | 2 | 3;
  readonly substrate: DrillMol;
  readonly substrateName: string;
  readonly partner: DrillMol | null;
  readonly partnerName: string | null;
  readonly twice: boolean;
  readonly reagents: readonly string[];
  readonly products: readonly DrillMol[];
  readonly minor: readonly DrillMol[];
  readonly distractors: readonly { readonly species: DrillMol; readonly why: DistractorWhy; readonly from: string | null }[];
  readonly stereo: DrillStereo;
  readonly how: string;
}
