/**
 * The shape of the reaction wheel's data (gauntlet 3 Dec 2026, PLAN.md section 4).
 *
 * Every value in a group file (*.generated.ts) is derived by
 * scripts/gen_reaction_wheel.py with RDKit: products by reaction SMARTS run on
 * the general substrate and checked on a concrete model, mechanism states by a
 * mapped SMARTS per step, curved arrows by diffing bonds and lone pairs between
 * states, resonance forms by written electron-pushing moves that RDKit
 * sanitizes. Nothing chemical is typed here. Kept apart from code so the
 * generated files import types only.
 *
 * Generic over the centre group (PLAN section 9): ids are plain strings that
 * each group's data declares, never unions of aldehyde/ketone names.
 */

import type { ElementaryStepKind } from "@blueberry/chem-core";
import type { ComponentType } from "react";
import type { DrillMol } from "../drill/types";

/** This group: "carbonyl" | "alpha". */
export type WheelRingId = string;
/** This group: "add-hc" | "add-o" | "add-n" | "olefin" | "deoxy" | "oxidation" | "alpha". */
export type WheelFamilyId = string;
/** This group: "aldehyde" | "ketone" (the "(H)" toggle). */
export type VariantId = string;

/** What an R-group dummy atom ("*") is written as. */
export type RLabel = "R" | "R′" | "R″" | "Ph" | "X";

/** The centre toggle: which substrate variant every structure on the ring shows. */
export interface WheelVariantDef {
  readonly id: VariantId;
  readonly label: string;
  /** "(H)" on the centre, or "" for none. */
  readonly toggleMark: string;
}

export interface WheelRingDef {
  readonly id: WheelRingId;
  readonly label: string;
  /** WheelMol id drawn in the middle, per variant. */
  readonly centre: Readonly<Record<VariantId, string>>;
}

/**
 * A DrillMol whose dummy atoms ("*") are R groups. `rLabels` maps the atom
 * index (as a string key, JSON) to what the drawing writes. For a molecule with
 * R groups, `inchi` is the InChI of the concrete check model (R = CH₃, R′ = CH₂CH₃,
 * R″ = CH₃, X = Br), since an InChI cannot hold a dummy atom.
 */
export interface WheelMol extends DrillMol {
  readonly rLabels?: Readonly<Record<string, RLabel>>;
}

export interface WheelFamily {
  readonly id: WheelFamilyId;
  /** Chip text, plain. Colour comes from the CSS var --rxw-fam-<id>, never from the data. */
  readonly name: string;
  /** One line: what the family has in common. */
  readonly blurb: string;
}

export interface WheelReaction {
  /** Stable, kebab-case, the route segment. */
  readonly id: string;
  readonly ring: WheelRingId;
  /** Clockwise position within the ring, from 1. */
  readonly order: number;
  readonly name: string;
  readonly family: WheelFamilyId;
  /** General form, one line each: ["1. R″MgBr or R″Li", "2. H₃O⁺"]. */
  readonly reagents: readonly string[];
  /** The same reagents in short form, one or two lines, drawn along the arrow on a phone ("NaBH₄", "1. R″MgBr"). */
  readonly short: readonly string[];
  /** A reversible spoke's way back (acetal, imine, enamine hydrolysis). */
  readonly reverse?: { readonly reagents: readonly string[]; readonly name: string };
  /** Other reaction ids whose path is related (outlined when this one is highlighted). */
  readonly related: readonly string[];
  /** Bar citations: "MOC reaction guide: ...", "Chad's Prep 19.5", "ChemTube3D ...". */
  readonly sources: readonly string[];
  /** One entry per group variant. */
  readonly variants: Readonly<Record<VariantId, WheelVariant | WheelNoReaction>>;
  /**
   * Every reagent line that offers a choice ("or LiAlH₄", "R″MgBr or R″Li"), each run through RDKit on its own.
   * `products` holds the product each choice gives per variant; the generator fails unless it is the drawn one.
   */
  readonly alternatives?: readonly WheelAlternative[];
}

export interface WheelAlternative {
  /** The reagent line exactly as it appears in `reagents`. */
  readonly reagents: string;
  /** WheelMol id per variant (variants with no reaction are left out). */
  readonly products: Readonly<Record<VariantId, string>>;
}

/**
 * "Ketones have no H on the C=O carbon, so nothing happens." Derived: the template finds nothing, or the
 * template runs but a named competing reaction (also run in RDKit) wins.
 */
export interface WheelNoReaction {
  readonly none: string;
}

export interface WheelVariant {
  /** WheelMol id. */
  readonly reactant: string;
  /** WheelMol id, the major product. */
  readonly product: string;
  /** WheelMol ids (H₂O, Ph₃P=O, N₂ ...). */
  readonly byproducts: readonly string[];
  /** Two-stage spokes (thioacetal then Raney Ni) show it small on the arrow. */
  readonly intermediate?: string;
  /** One plain line the spoke card can show ("O goes in on the more substituted side."). */
  readonly note?: string;
  /** Set when the spoke starts from something other than the drawn centre ("R = Ph"); the wheel prints it under the product. */
  readonly rim?: string;
  readonly mechanism: WheelMechanismRef;
}

export type WheelMechanismRef =
  | { readonly pending: true }
  /** Clemmensen and the like: one honest line, no steps. */
  | { readonly unknown: string }
  /** One per condition set (acid, base). */
  | { readonly conditions: readonly WheelMechanism[] };

export interface WheelMechanism {
  /** This group: "acid" | "base" | "neutral" | "lialh4". Generic over groups, so a plain string. */
  readonly id: string;
  /** "In acid". */
  readonly label: string;
  readonly steps: readonly WheelStep[];
  /**
   * Resonance forms of the starting species, shown as a card before step 1 (the Wittig ylide: P=C and
   * P⁺-C⁻). Resonance is never a step, since forms do not turn into each other over time. Step 1 starts
   * from the form `startForms` lists first.
   */
  readonly startForms?: readonly ResonanceForm[];
  /** One plain line for the start forms card. */
  readonly startCaption?: string;
  /** A part that is not shown and why ("Step 2 happens on the nickel surface ..."). */
  readonly note?: string;
}

/** One elementary step, as generated. Loaded into a chem-core MechanismStep by wheelSteps.ts. */
export interface WheelStep {
  readonly id: string;
  readonly kind: ElementaryStepKind;
  /** One plain line: "Water attacks the C=O carbon." */
  readonly caption: string;
  readonly from: GenState;
  readonly to: GenState;
  readonly arrows: readonly GenArrow[];
  /** Forms of the `to` state's key species, each species' drawn form first. */
  readonly resonance?: readonly ResonanceForm[];
  /** A longer pause on this step's end than the player's own, ms: the form that decides something. */
  readonly holdMs?: number;
}

export interface GenState {
  readonly species: readonly GenSpecies[];
}

export interface GenSpecies {
  readonly id: string;
  /** Na⁺, MgBr⁺, Li⁺ when no arrow touches them: drawn faint, never arrowed. */
  readonly spectator?: boolean;
  readonly atoms: readonly GenAtom[];
  readonly bonds: readonly GenBond[];
}

/** id is "a<n>": the SAME atom keeps the same id in every step, so it can glide. */
export interface GenAtom {
  readonly id: string;
  /** Element symbol; "*" for an R group (see label). */
  readonly el: string;
  readonly charge: number;
  /** From RDKit: (valence electrons - bonding electrons - charge) / 2. Zero for R groups. */
  readonly lonePairs: number;
  /** Hydrogens written beside the letter (the ones that never move in this mechanism). */
  readonly h: number;
  /** 2-D, bond length 1, y up, each fragment fitted onto where its atoms were the step before. */
  readonly x: number;
  readonly y: number;
  readonly label?: RLabel;
}

export interface GenBond {
  /** "b<n>-<m>" with n < m: one id per atom pair, stable across steps. */
  readonly id: string;
  readonly a: string;
  readonly b: string;
  readonly order: 1 | 2 | 3;
  /**
   * A wedge (toward the reader) or hash (away) on this bond, narrow end at `stereoFrom`, the stereocentre. One per
   * centre, never to an H, chosen by RDKit so the drawing gives the centre's own R or S (gen_mechanisms.py).
   */
  readonly stereo?: "wedge" | "hash";
  readonly stereoFrom?: string;
}

export interface GenArrow {
  readonly id: string;
  readonly electrons: 1 | 2;
  readonly source: { readonly lonePair: string } | { readonly bond: string };
  readonly sink: { readonly atom: string } | { readonly between: readonly [string, string] };
}

export interface ResonanceForm {
  readonly species: GenSpecies;
  /** From the drawn form to this one (electron_delocalisation). Empty for the drawn form and a tautomer. */
  readonly arrows: readonly GenArrow[];
  readonly contributes: "major" | "minor" | "none";
  /** One line, plain: "Every C, N and O has a full octet here." */
  readonly why: string;
}

/** Where a spoke was checked against the curriculum (src/data/reactions.ts). */
export interface WheelPin {
  readonly reaction: string;
  readonly row: string;
  readonly reactants: readonly string[];
  readonly product: string;
}

/** One generated file per group, lazily loaded. */
export interface WheelGroup {
  /** "aldehydes-ketones"; the route segment. */
  readonly id: string;
  readonly title: string;
  /** Empty or one entry = no toggle. */
  readonly variants: readonly WheelVariantDef[];
  /** One entry = no ring switch. */
  readonly rings: readonly WheelRingDef[];
  readonly families: readonly WheelFamily[];
  readonly reactions: readonly WheelReaction[];
  readonly mols: readonly WheelMol[];
  readonly pins: readonly WheelPin[];
}

/** What every reaction-type view is handed by the Cards route (piece D). */
export interface ReactionViewProps {
  /** The entry's id, the route segment. */
  readonly groupId: string;
  readonly onBack?: () => void;
  readonly reducedMotion?: boolean;
}

interface ReactionTypeBase {
  /** The route segment: #/app/cards/wheel/<id>. */
  readonly id: string;
  readonly title: string;
  /** One plain line under the title in the picker. */
  readonly blurb: string;
}

/** A group drawn as a wheel: its data is generated and loads as its own chunk. */
export interface WheelTypeEntry extends ReactionTypeBase {
  readonly view: "wheel";
  readonly load: () => Promise<WheelGroup>;
}

/** A group drawn by its own screen, e.g. the later SN1/SN2/E1/E2 flowchart (PLAN section 9). Lazy, its own chunk. */
export interface ViewTypeEntry extends ReactionTypeBase {
  readonly view: "flowchart";
  readonly screen: () => Promise<{ readonly default: ComponentType<ReactionViewProps> }>;
}

/** The Cards "Reaction types" picker reads this list (PLAN section 9): only built groups appear. */
export type ReactionTypeEntry = WheelTypeEntry | ViewTypeEntry;
