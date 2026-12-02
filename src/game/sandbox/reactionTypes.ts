/**
 * The shape of the sandbox's reaction table (reactions.generated.ts).
 *
 * Every value is derived by scripts/gen_sandbox_reactions.py with Python
 * RDKit: products come from reaction SMARTS templates run on the reactants'
 * SMILES, stereo from the template (Sn2 inverts, checked against retention)
 * and from enumerating what the template left open, then coordinates, wedges
 * and R/S from the same builder the molecule sandbox uses. Nothing here is
 * typed by hand. Kept apart from reactions.ts so the generated file imports
 * types without importing code.
 */
import type { StereoMolecule } from "./stereoTypes";

/** A species is a StereoMolecule (walk data dropped) plus its InChI for "draw the product". */
export interface RxSpecies extends StereoMolecule {
  readonly inchi: string;
  /** The mirror image's InChI, or null when the species is its own mirror image. */
  readonly mirrorInchi: string | null;
  readonly formula: string;
}

export type SubstrateKind = "halide" | "alkene" | "diene" | "carbonyl" | "other";

export interface RxSubstrate {
  readonly id: string;
  readonly name: string;
  readonly species: string;
  readonly smiles: string;
  readonly aliases: readonly string[];
  readonly kind: SubstrateKind;
  /** For a halide, the carbon class: "methyl", "1", "2" or "3". Read off the structure by SMARTS. */
  readonly klass: string;
}

export type ReagentRole = "strongBase" | "bulkyBase" | "goodNuc" | "weakNuc" | "addHX" | "hydration" | "addX2" | "grignard" | "hydride" | "dienophile";

export interface RxReagent {
  readonly id: string;
  /** How a chemist writes it: "NaCN", "CH₃MgBr". */
  readonly label: string;
  readonly name: string;
  readonly species: string;
  readonly smiles: string;
  readonly role: ReagentRole;
  /** Written over the arrow: "then H₃O⁺", "heat". Empty for none. */
  readonly conditions: string;
  readonly aliases: readonly string[];
}

/** Where a product atom came from: [0, i] is substrate atom i, [1, i] reagent atom i, null is new (a hydrogen). */
export type RxSource = readonly [0 | 1, number] | null;

export interface RxPiece {
  readonly species: string;
  readonly smiles: string;
  /** One entry per heavy atom of the species, in its SMILES order. */
  readonly source: readonly RxSource[];
}

export type Family = "sn2" | "sn1" | "e2" | "e1" | "hx" | "hydration" | "x2" | "grignard" | "hydride" | "diels_alder";

/**
 * What a set of products is, stereochemically:
 *   none     no stereocentre and no E/Z
 *   single   one stereoisomer
 *   racemic  two mirror images, made equally
 *   meso     one isomer with stereocentres that is its own mirror image
 *   mixture  more than one isomer (E and Z, or a regio tie)
 */
export type StereoKind = "none" | "single" | "racemic" | "meso" | "mixture";

export interface RxPush {
  readonly kind: "reaction" | "sequence";
  readonly id: string;
  /** True when the trainer's question is these very reactants. */
  readonly exact: boolean;
  /** For a practice push on the family's simplest case: what that case is. */
  readonly model?: string;
  /** The trainer covers only the first arrow-pushing step of this family. */
  readonly firstStepOnly: boolean;
}

export interface RxOutcome {
  readonly family: Family;
  readonly familyName: string;
  /** The main product, by the course's decision chart. */
  readonly main: boolean;
  /** Why this family runs here, in plain words. */
  readonly why: string;
  /** What happens, in plain words. */
  readonly how: string;
  /** Every stereoisomer (and regio tie) that forms. The first is drawn. */
  readonly products: readonly RxPiece[];
  readonly byproducts: readonly RxPiece[];
  readonly stereo: StereoKind;
  readonly regio?: "zaitsev" | "hofmann" | "markovnikov";
  /** A face rule the script applied to the geometry: Br₂ anti, Diels–Alder syn. */
  readonly faceRule?: "anti" | "syn";
  /** Sn2 only: whether the attacked carbon was a stereocentre that turned inside out (checked against retention). */
  readonly inverted?: boolean;
  /** Sn2 and Sn1: the reacting carbon's label before and in each product. */
  readonly centre?: {
    readonly atom: number;
    readonly before: "R" | "S" | null;
    readonly after: readonly ("R" | "S" | null)[];
    readonly productAtom: number;
  };
  readonly push?: RxPush;
  /** The one H that moves (E2, E1, Sn1, HBr, hydration): from which reactant atom to which. Counted from RDKit's H counts. */
  readonly hMove?: { readonly from: readonly [0 | 1, number]; readonly to: readonly [0 | 1, number] };
}

export interface RxPair {
  /** `${substrate}~${reagent}`, the id in #/app/sandbox/react/<id>. */
  readonly id: string;
  readonly substrate: string;
  readonly reagent: string;
  readonly outcomes: readonly RxOutcome[];
}

export interface ReactionTable {
  readonly species: readonly RxSpecies[];
  readonly substrates: readonly RxSubstrate[];
  readonly reagents: readonly RxReagent[];
  readonly pairs: readonly RxPair[];
}
