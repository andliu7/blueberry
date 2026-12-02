/**
 * "Draw the product": grade a drawing's InChI. No table lookups and no
 * imports, so the reaction drill (Cards) and the sandbox's reaction mode grade
 * a drawing by exactly the same rules without the drill pulling in the
 * sandbox's reaction table.
 */
export type DrawVerdict = "right" | "rightFlat" | "mirror" | "otherStereo" | "minor" | "wrong";

const flat = (inchi: string) => inchi.replace(/\/[tmsb][^/]*/g, "");

/** What a drawing is graded against: the accepted products and the minor ones, each with its InChI. */
export interface InchiKey {
  readonly products: readonly { readonly inchi: string; readonly mirrorInchi: string | null }[];
  readonly minor: readonly { readonly inchi: string }[];
  /** The product has a set hand (one enantiomer, meso, or a face rule), so a flat drawing is not finished. */
  readonly needsHand: boolean;
  /** Any stereo is accepted (a mixture of isomers forms). */
  readonly anyStereo: boolean;
}

/**
 * The grader itself, with no table lookups, so the reaction drill (Cards)
 * grades a drawing by exactly the same rules as the sandbox's "Draw the
 * product". Racemic sets accept either hand; a flat drawing is "right atoms,
 * now show the stereo" when the product has a set hand.
 */
export function gradeInchi(inchi: string, key: InchiKey): DrawVerdict {
  if (key.products.some((s) => s.inchi === inchi)) return "right";
  if (key.products.some((s) => flat(s.inchi) === flat(inchi))) {
    if (key.products.some((s) => s.mirrorInchi === inchi)) return "mirror";
    if (flat(inchi) === inchi) return key.needsHand ? "rightFlat" : "right";
    return key.anyStereo ? "right" : "otherStereo";
  }
  if (key.minor.some((s) => flat(s.inchi) === flat(inchi))) return "minor";
  return "wrong";
}

export const DRAW_WORDS: Readonly<Record<DrawVerdict, string>> = {
  right: "That's the product.",
  rightFlat: "Right atoms. Now show the stereo with a wedge or a dash.",
  mirror: "Right atoms, wrong hand. Check which way the carbon turned.",
  otherStereo: "Right atoms, but check the wedges.",
  minor: "That one forms too, but it is the minor product here.",
  wrong: "Not this one. Look again at which bonds break and form.",
};
