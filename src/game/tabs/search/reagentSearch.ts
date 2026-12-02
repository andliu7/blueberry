/**
 * Reagent search: find a reagent by its name, its shorthand or its formula.
 *
 * The data is the glossary's own (glossary.generated.ts, drawn by RDKit in
 * scripts/glossary.py): every shorthand of kind reagent or solvent, with its
 * entry id so a tap opens the same card the glossary page draws. The formula
 * is RDKit's too (reagentFormulas.ts). Nothing here is typed from memory.
 *
 * A formula matches whatever order the student writes it in: "NaBH4",
 * "BH4Na" and "H4BNa" are one formula, because they are compared as element
 * counts and not as strings.
 */
import { GLOSSARY_DATA } from "../../glossary/glossary.generated";
import { slug } from "../../glossary/slug";
import type { GlossaryShorthand } from "../../glossary/types";
import { REAGENT_FORMULAS } from "./reagentFormulas";

export interface Reagent {
  /** The glossary entry id, "shorthand-nabh4". */
  readonly entryId: string;
  readonly short: string;
  readonly aliases: readonly string[];
  readonly full: string;
  readonly kind: "reagent" | "solvent";
  readonly use: string;
  /** RDKit's Hill formula, or null (a peroxide's R groups have none). */
  readonly formula: string | null;
  readonly shorthand: GlossaryShorthand;
}

export function reagentList(): readonly Reagent[] {
  return GLOSSARY_DATA.shorthands
    .filter((s): s is GlossaryShorthand & { kind: "reagent" | "solvent" } => s.kind === "reagent" || s.kind === "solvent")
    .map((s) => ({
      entryId: `shorthand-${slug(s.short)}`,
      short: s.short,
      aliases: s.aliases,
      full: s.full,
      kind: s.kind,
      use: s.use,
      formula: REAGENT_FORMULAS[s.short] ?? null,
      shorthand: s,
    }));
}

/**
 * "NaBH4" as element counts, "B1H4Na1" sorted, or null when the text is not
 * a formula (any character that is not an element symbol, a digit or a
 * trailing charge).
 */
export function formulaKey(text: string): string | null {
  const body = text.trim().replace(/[+-]+$/, "");
  if (!/^([A-Z][a-z]?\d*)+$/.test(body)) return null;
  const counts = new Map<string, number>();
  for (const [, symbol, n] of body.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
    counts.set(symbol!, (counts.get(symbol!) ?? 0) + (n === "" ? 1 : Number(n)));
  }
  const charge = text.trim().match(/[+-]+$/)?.[0] ?? "";
  return [...counts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([s, n]) => `${s}${n}`).join("") + charge;
}

const fold = (text: string) => text.toLowerCase().replace(/[\s\-'(),]/g, "");

/**
 * The reagents that match, best first: an exact shorthand, alias or formula,
 * then a name that starts with the query, then one that contains it. An empty
 * query lists every reagent, A to Z.
 */
export function searchReagents(list: readonly Reagent[], query: string): readonly Reagent[] {
  const q = fold(query);
  if (q === "") return [...list].sort((a, b) => a.short.localeCompare(b.short));
  const qFormula = formulaKey(query);
  const scored: { reagent: Reagent; score: number }[] = [];
  for (const reagent of list) {
    const names = [reagent.short, ...reagent.aliases].map(fold);
    const full = fold(reagent.full);
    const words = reagent.full.toLowerCase().split(/[\s,()]+/).map(fold);
    const formula = reagent.formula === null ? null : formulaKey(reagent.formula);
    let score = 0;
    if (names.includes(q)) score = 4;
    else if (qFormula !== null && formula !== null && qFormula === formula) score = 4;
    else if (names.some((name) => name.startsWith(q)) || full.startsWith(q) || words.some((word) => word.startsWith(q))) score = 3;
    else if (names.some((name) => name.includes(q)) || full.includes(q)) score = 2;
    else if (reagent.formula !== null && fold(reagent.formula).includes(q)) score = 1;
    if (score > 0) scored.push({ reagent, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.reagent.short.localeCompare(b.reagent.short)).map((s) => s.reagent);
}
