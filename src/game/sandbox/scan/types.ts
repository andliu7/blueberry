/**
 * The shapes the scan shares: the generated rule data, the small chemistry
 * interface the engine runs on, and the three results a student can get.
 *
 * Design: documentation/designs/sandbox-scan.md.
 */

/** One functional group from the reaction catalogue, found by SMARTS. */
export interface GroupDef {
  readonly id: string;
  readonly smarts: string;
}

/** One rule: reaction SMARTS tried in order (the first that gives a product wins; the order is the regiochemistry). */
export interface TemplateDef {
  readonly smarts: readonly string[];
  /** For each slot, the small reagent that stands in when the student did not give one (water, HBr, Br2), or null. */
  readonly fill: readonly (string | null)[];
  /** The same rule with its wedges worked out (SN2 inverts), for the few rules that have one. Empty: the product is drawn flat. */
  readonly stereo: readonly string[];
}

/** A check on one slot's molecule. Slot -1 is the product. */
export interface SlotTest {
  readonly slot: number;
  readonly smarts: string;
}

/** A molecule the rule would run on but must not, and the line the student reads. */
export interface GuardDef extends SlotTest {
  readonly why: string;
  /** True: the guard only counts in a bridged ring system (a bridgehead, not a plain ring fusion). */
  readonly bridged: boolean;
}

/** A line shown beside a product when the molecules match. */
export interface NoteDef extends SlotTest {
  readonly text: string;
  readonly withSlot?: number;
  readonly withSmarts?: string;
}

/** One use of a rule: a catalogue reaction under one set of conditions, with the example it was checked on. */
export interface EntryDef {
  /** The catalogue's reaction id, such as "0.6". */
  readonly rxn: string;
  readonly name: string;
  /** The reagent line a student reads. "{1|HX}" stands for the molecule in slot 1 by its reagent name, or the words after the bar. */
  readonly conditions: string;
  readonly template: string;
  /** The example this use was checked on: one SMILES per slot, and the product RDKit derived. */
  readonly feed: readonly string[];
  readonly product: string;
  /** A short label when a reaction lists more than one product ("1,4 product"), else "". */
  readonly label: string;
  /** The functional groups of the example, slot by slot. A student's molecule must carry exactly the same groups to take that slot. */
  readonly groups: readonly (readonly string[])[];
  /** Slots that hold a plain reagent (hydroxide, HBr, water): only that same reagent may stand there, because the reagent line names it. */
  readonly exact: readonly boolean[];
  /** Reactants in the catalogue's equation that the rule does not take (a base, a counter-ion). Not given by the student: the page asks before it answers. */
  readonly co: readonly string[];
  /** Classes of molecule (SMARTS) that may stand beside the reaction without taking a slot: the base. */
  readonly coAny: readonly string[];
  /** True: a reading with no molecule of that class given is a question, not an answer. False: the base is part of the reaction's name. */
  readonly coNeeded: boolean;
  /** A slot whose molecule must be drawn twice for this reading (excess HX), or null. */
  readonly twice: number | null;
  /** A named condition that stands in for the co-reactant class when the student picks it instead of drawing it (pyridine), or null. */
  readonly coTag: string | null;
  /** What a slot's molecule must be for this reaction to apply at all. Not met: the reaction is not offered. */
  readonly needs: readonly SlotTest[];
  /** Molecules the rule must not run on. Met: the rule is refused and the student is told why. */
  readonly guards: readonly GuardDef[];
  readonly notes: readonly NoteDef[];
  /** Named conditions (reagent ids). Any one of them picks this reaction; without one the page asks. */
  readonly tags: readonly string[];
  /** Named conditions this reaction accepts without needing them (a catalyst, a workup). */
  readonly also: readonly string[];
  /** True: a second copy of the first molecule may stand beside it (two aldehydes in a Cannizzaro). */
  readonly double: boolean;
  /** [from, to]: the molecule in slot `from` also fills slot `to` when that one is empty (two equivalents of a Grignard). */
  readonly repeat: readonly (readonly number[])[];
  /** True: the product comes apart into separate molecules and each is shown. */
  readonly pieces: boolean;
  /** The reaction's starting functional groups. A molecule holding one of them twice is not run. */
  readonly groupsIn: readonly string[];
  /** The catalogue's dispute level for the reaction: "none", "convention", "arrows", "outcome" or "research". */
  readonly dispute: string;
  /** Named conditions that must all be given, beside one of `tags`, before the reading is the answer (acid dehydration needs heat too). */
  readonly need: readonly string[];
  /** True: offered only when one of `tags` is given (a later step of a synthesis whose first step is its own reading). */
  readonly gated: boolean;
  /** Slots holding an ester whose alkoxy group the base must match (NaOEt for an ethyl ester). A mismatch is refused. */
  readonly matchBase: readonly number[];
  /** What sources disagree on for this reaction, in one plain line, or null when there is nothing to say here. */
  readonly disagree: string | null;
  /** True: the disagreement is about the ratio of mirror images, so it is shown only when the product has a stereocenter. */
  readonly disagreeStereo: boolean;
  /** True: the products all form together (pieces of one molecule), not as alternatives. */
  readonly together: boolean;
}

/** A class of molecule a reaction's conditions leave untouched, from the catalogue's no-reaction cases. */
export interface NoneDef {
  readonly rxn: string;
  readonly name: string;
  readonly conditions: string;
  readonly template: string;
  /** Which slot the class is about, and the SMARTS that defines it. */
  readonly slot: number;
  readonly smarts: string;
  /** The functional groups of the catalogue's own case, slot by slot. The student's molecules must carry exactly these. */
  readonly groups: readonly (readonly string[])[];
  readonly why: string;
  readonly tags: readonly string[];
  readonly also: readonly string[];
}

/** A reagent on the short list. With `smiles` it joins the molecules; without, it is a condition that picks between reactions. */
export interface ReagentDef {
  readonly id: string;
  readonly label: string;
  /** The heading it is listed under. */
  readonly set: string;
  readonly smiles: string | null;
  /** Flat SMILES that mean this condition when a student draws them (NaBH4 drawn as its anion). */
  readonly drawn: readonly string[];
}

/** Where a reaction can be practiced. "arrows": the student pushes arrows. "drill": the student predicts the product. */
export interface PracticeLink {
  readonly href: string;
  readonly kind: "arrows" | "drill";
}

export interface ScanData {
  readonly catalogueDate: string;
  readonly rdkit: string;
  readonly groups: readonly GroupDef[];
  readonly templates: Readonly<Record<string, TemplateDef>>;
  readonly entries: readonly EntryDef[];
  readonly none: readonly NoneDef[];
  /** Where a reaction's arrows can be practiced, by reaction id. */
  readonly links: Readonly<Record<string, PracticeLink>>;
  readonly reagents: readonly ReagentDef[];
  /** Counter-ions dropped on the way in (flat SMILES). */
  readonly spectators: readonly string[];
  /** Reaction SMARTS that turn a metal drawn bonded to O, S, N or cyanide into the anion. */
  readonly saltRules: readonly string[];
}

/**
 * Everything the engine asks of RDKit. The browser and the tests both answer
 * it with the same RDKit build (rdkit.ts), so the engine is tested on the
 * chemistry it ships with.
 */
export interface Chem {
  /** Canonical SMILES with stereo marks dropped, or null if the text is not a molecule. */
  readonly flat: (smiles: string) => string | null;
  /** Canonical SMILES with stereo kept, or null. */
  readonly canonical: (smiles: string) => string | null;
  /** Run one reaction SMARTS. The distinct whole products (flat SMILES), or null if the SMARTS wants another number of reactants. */
  readonly run: (smarts: string, reactants: readonly string[]) => readonly string[] | null;
  /** Run one reaction SMARTS with wedges kept, in and out. The distinct whole products (canonical SMILES, stereo kept), or null. */
  readonly runStereo: (smarts: string, reactants: readonly string[]) => readonly string[] | null;
  /** How many bridgehead atoms a molecule has (0 for chains, single rings and plain fused rings). */
  readonly bridgeheads: (smiles: string) => number;
  /** How many places a SMARTS pattern matches in a molecule. */
  readonly count: (smiles: string, smarts: string) => number;
  /** How many different atoms a SMARTS pattern can start on: the number of places a group sits (one amine in trimethylamine, not three N-C matches). */
  readonly sites: (smiles: string, smarts: string) => number;
  /** A skeletal drawing as SVG text, or null. */
  readonly svg: (smiles: string, width: number, height: number, alignTo?: string) => string | null;
  /** True if the molecule has a stereocenter with no wedge drawn, cis and trans on a ring included. */
  readonly openCenters: (smiles: string) => boolean;
  /** True if the molecule has a double bond with a cis and a trans form, and neither is drawn. */
  readonly openBonds: (smiles: string) => boolean;
  /** Either of the two above. */
  readonly hasOpenStereo: (smiles: string) => boolean;
}

/** One product of a reaction, with a label when the catalogue lists more than one. */
export interface Product {
  /** As drawn: flat, or with wedges when the rule works them out. */
  readonly smiles: string;
  /** The same molecule with stereo dropped (what the rule decided). */
  readonly flat: string;
  readonly label: string;
  /** "mainly E" or "mainly Z", when the other alkene also forms and the structures settle which one leads. */
  readonly main?: string;
}

/** One way the catalogue reads the student's molecules: a reaction, its conditions, and what comes out. */
export interface Candidate {
  /** Reaction id plus conditions; unique in a list. */
  readonly key: string;
  readonly rxn: string;
  readonly name: string;
  readonly conditions: string;
  /** Products, or an empty list when these conditions leave the molecule untouched. */
  readonly products: readonly Product[];
  /** Why nothing happens, when products is empty. */
  readonly why: string | null;
  /** Reagents the student did not give that the rule supplied (shown under "With"). */
  readonly supplied: readonly string[];
  readonly link: PracticeLink | null;
  /** What sources disagree on for this reaction, in one plain line, or null. */
  readonly disagree: string | null;
  /** True: the products all form together (the pieces of a cleavage), so they are not alternatives to rank. */
  readonly together: boolean;
  /** Lines shown beside the product (substitution against elimination). */
  readonly notes: readonly string[];
  /**
   * True when the student's molecules and conditions settle on this reaction by
   * themselves. False when the reading adds a reagent or assumes a condition
   * the student did not give: the page then asks, it never answers.
   */
  readonly decided: boolean;
  /** True when the reading needs a molecule the student did not give (added by the rule, or a co-reactant left out). */
  readonly lacks: boolean;
  /** True when the reading brings in a particular molecule the student did not draw (I2 for a haloform, Br2 for benzene). */
  readonly adds: boolean;
  /**
   * True when the reading leaves one of the student's molecules out of the reaction itself (water drawn beside a
   * Grignard, read only as the workup of a carbonation). A question made only of such readings misses what the
   * student drew, so the page says "Not in our database yet" instead of asking it.
   */
  readonly idle: boolean;
}

/**
 * What "React these" can say. Three results and no fourth: a product, "No
 * reaction", or "Not in our database yet". `pick` is a question on the way to
 * one of the first two, never an answer.
 */
export type Outcome =
  | { readonly kind: "product"; readonly candidate: Candidate; /** Other catalogue reactions that give this same product from these molecules. */ readonly same: readonly Candidate[] }
  | { readonly kind: "none"; readonly candidate: Candidate }
  | { readonly kind: "pick"; readonly candidates: readonly Candidate[]; /** A rule was refused for these molecules; the line says why. */ readonly refused: string | null }
  | { readonly kind: "unknown"; readonly reason: UnknownReason; /** The one line the student reads. */ readonly line: string };

/**
 * Why the answer is "Not in our database yet". Logged with the request; the student sees one plain line.
 * "guard": a rule fits but must not run on this molecule. "condition": no reaction uses the named condition
 * with these molecules. "not-listed": the student said none of the offered conditions was theirs.
 */
export type UnknownReason = "no-rule" | "more-than-one-site" | "other-groups" | "unreadable" | "guard" | "condition" | "not-listed" | "too-many";
