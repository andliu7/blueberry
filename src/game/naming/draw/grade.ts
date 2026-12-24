/**
 * Grading a "Draw it from the name" drawing.
 *
 * The verdict comes from the sandbox's InChI grader (sandbox/gradeInchi.ts),
 * so this question marks a drawing by the same rules as "Draw the product".
 * The names here carry no R/S and no E/Z, so the key says any stereo is fine:
 * a wedge or a double-bond geometry the student happens to draw is accepted.
 *
 * A miss then says what differs. If the wrong drawing is itself a checked
 * molecule of the family (KNOWN_STRUCTURES), it is named and compared spec to
 * spec (diff.ts). Anything else gets the counted hint the lesson's "Draw it"
 * already uses (beats/draw/grade.ts hintFor: pieces, charge, atoms, rings).
 *
 * Pure and DOM-free so the web suite can hold it.
 */
import { hintFor } from "../../beats/draw/grade";
import { gradeInchi, type InchiKey } from "../../sandbox/gradeInchi";
import { describeDifference, type DiffKind } from "./diff";
import type { KnownStructure, NameDrawItem } from "./types";

export type NameDrawVerdict =
  | { readonly kind: "empty" }
  | { readonly kind: "right" }
  | {
      readonly kind: "wrong";
      /** The molecule the student drew, when it is one the generator checked. */
      readonly drew: KnownStructure | null;
      /** Which part differs; "other" when the drawing is not a known molecule. */
      readonly differs: DiffKind | "other";
      /** One line: what differs, never where the atoms go. */
      readonly says: string;
    };

const STEREO = /\/[tmsb][^/]*/g;

/** An InChI with its stereo layers off: the form two drawings are compared in. */
export function flatInchi(inchi: string): string {
  return inchi.trim().replace(STEREO, "");
}

function keyFor(item: NameDrawItem): InchiKey {
  return { products: [{ inchi: item.inchi, mirrorInchi: null }], minor: [], needsHand: false, anyStereo: true };
}

/** Indigo writes "InChI=1S//" for an empty board: no formula layer means nothing drawn. */
function isEmpty(inchi: string): boolean {
  const mine = inchi.trim();
  return !mine.startsWith("InChI=") || (mine.split("/")[1] ?? "").trim() === "";
}

/** A lookup from flat InChI to the known molecule. Built once per table. */
export function indexKnown(known: readonly KnownStructure[]): ReadonlyMap<string, KnownStructure> {
  return new Map(known.map((row) => [flatInchi(row.inchi), row]));
}

export function gradeNameDraw(drawn: string, item: NameDrawItem, known: ReadonlyMap<string, KnownStructure>): NameDrawVerdict {
  if (isEmpty(drawn)) return { kind: "empty" };
  const mine = drawn.trim();
  if (gradeInchi(mine, keyFor(item)) === "right") return { kind: "right" };
  const drew = known.get(flatInchi(mine)) ?? null;
  if (drew !== null) {
    const difference = describeDifference(item.spec, drew.spec);
    if (difference.kind !== "same") return { kind: "wrong", drew, differs: difference.kind, says: difference.says };
  }
  return { kind: "wrong", drew: null, differs: "other", says: ohForCarbonyl(mine, item) ?? hintFor(mine, item.inchi) };
}

/** How many oxygens of a standard InChI hold a fixed H: an OH. Mobile H, written in brackets (an acid's), is not counted. */
export function oxygensWithH(inchi: string): number {
  const layers = inchi.trim().split("/");
  const formula = layers[1] ?? "";
  // InChI numbers carbons first, then the other atoms in alphabetical order: Br, then N, then O.
  const count = (symbol: string) => {
    const found = new RegExp(`${symbol}(\\d*)(?![a-z])`).exec(formula);
    return found === null ? 0 : found[1] === "" ? 1 : Number(found[1]);
  };
  const firstO = count("C") + count("Br") + count("N") + 1;
  const lastO = firstO + count("O") - 1;
  const fixed = (layers.find((layer) => layer.startsWith("h")) ?? "").slice(1).replace(/\([^)]*\)/g, "");
  let oxygens = 0;
  for (const [, atoms] of fixed.matchAll(/(\d[\d,-]*)H\d*/g)) {
    for (const part of atoms!.split(",")) {
      const [from, to = from] = part.split("-").map(Number);
      for (let atom = from!; atom <= to!; atom++) if (atom >= firstO && atom <= lastO) oxygens++;
    }
  }
  return oxygens;
}

/**
 * The miss a student makes building a carbonyl the other way round: the
 * double bond first, then the O, which gives an OH next to a C=C (an enol)
 * instead of a C=O (round 3 critic). Said plainly when the drawing has the
 * asked molecule's exact formula and every one of its oxygens is an OH, which
 * leaves no oxygen for a C=O. Null for any other drawing.
 */
export function ohForCarbonyl(drawn: string, item: NameDrawItem): string | null {
  const { group, at } = item.spec;
  if (group !== "one" && group !== "al" && group !== "oic") return null;
  const formula = (inchi: string) => inchi.trim().split("/")[1] ?? "";
  if (formula(drawn) !== formula(item.inchi)) return null;
  const oxygens = /O(\d*)(?![a-z])/.exec(formula(drawn));
  const total = oxygens === null ? 0 : oxygens[1] === "" ? 1 : Number(oxygens[1]);
  if (total === 0 || oxygensWithH(drawn) < total) return null;
  if (group === "oic") return "Your drawing has two OH groups and no C=O. The ending -oic acid means carbon 1 holds a C=O and an OH.";
  const carbon = group === "al" ? 1 : (at ?? 1);
  return `Your oxygen is an OH, and the name wants a C=O. The double bond goes between carbon ${carbon} and the oxygen.`;
}
