/**
 * The shape of the reaction web's data (reactionWeb.generated.ts, written by
 * scripts/gen_reaction_web.py from the reaction catalogue). Kept apart from
 * the model so the generated file imports types without importing code.
 */

/** One letter of an atom label: x, y, 1 for a small sub or superscript, the character, and its element when it has a color. */
export type WebLetter = readonly [number, number, number, string, string];

/** A skeletal structure as RDKit drew it: bonds as one path, wedges as another, letters apart. */
export interface WebMol {
  readonly w: number;
  readonly h: number;
  readonly b: string;
  readonly f: string;
  readonly t: readonly WebLetter[];
}

export interface WebRegion {
  readonly id: string;
  readonly label: string;
  /** Fits inside a small circle. */
  readonly short: string;
}

export interface WebUnit {
  readonly id: string;
  readonly label: string;
}

export interface WebNode {
  readonly id: string;
  readonly label: string;
  /** A region id, or "intermediate" for a species the map does not draw. */
  readonly region: string;
  /** Index into WEB_MOLS. */
  readonly mol: number;
  /** Parent groups: a benzylic halide is a kind of alkyl halide. */
  readonly isA: readonly string[];
  /** For a ring node: where the next group goes. */
  readonly ring?: string;
}

/** Six looks for a line; the catalogue's eleven classes fold into them. */
export type WebFamily = "substitution" | "addition" | "elimination" | "redox" | "rearrangement" | "acidbase" | "multistep";

export interface WebOpen {
  readonly kind: "sandbox" | "trainer" | "wheel" | "drill";
  readonly id: string;
  /** False when the target shows a neighbor reaction, not this one. */
  readonly exact: boolean;
  /** True for a sandbox mechanism that starts from this edge's own example (worked out by RDKit in the generator). */
  readonly same?: boolean;
  /** The target's own title in the code. */
  readonly shows: string;
  /** A wheel path's group. */
  readonly group?: string;
  /** A drill's unit, as in #/app/cards/drill/u7. */
  readonly unit?: string;
  /** How the neighbor differs, when exact is false. */
  readonly instead?: string;
  /** "Shows 1 of 2 steps." when the target covers only part. */
  readonly covers?: string;
}

/** [index into WEB_MOLS, how many]. */
export type WebTerm = readonly [number, number];

export interface WebEdge {
  /** `${reaction}~${from}~${to}`, unique. */
  readonly key: string;
  readonly reaction: string;
  readonly name: string;
  /** What sets this edge apart from its row's main example; empty for the main one. */
  readonly variant: string;
  readonly from: string;
  readonly to: string;
  readonly reagents: string;
  /** The reagent line cut to fit on a chip. */
  readonly short: string;
  readonly cls: string;
  readonly family: WebFamily;
  readonly unit: string;
  /** Forms a carbon-carbon bond (worked out by RDKit in the catalogue). */
  readonly cc: boolean;
  readonly kind: string;
  readonly reactants: readonly WebTerm[];
  readonly products: readonly WebTerm[];
  readonly notes: readonly string[];
  readonly fails: readonly { readonly label: string; readonly instead: string; readonly reactants: readonly WebTerm[] }[];
  readonly dispute: string;
  readonly opens: readonly WebOpen[];
}

export interface WebFacts {
  readonly catalogue: string;
  readonly rdkit: string;
  readonly nodes: number;
  readonly edges: number;
  /** Edges whose product the generator derived again from the rule. */
  readonly rederived: number;
  /** Edges whose rule is not in the catalogue JSON, so only their groups were checked. */
  readonly notRederived: readonly string[];
  /** Per edge, the balancing species its card leaves off: formal H2, formal HOOH, workup water, metal salts. */
  readonly notDrawn: Readonly<Record<string, readonly string[]>>;
  /** Where H2, water and HOOH sit in WEB_MOLS (-1 when no card draws one), so a test can hold "H2 only where the reagent line names it". */
  readonly h2: number;
  readonly water: number;
  readonly peroxide: number;
}
