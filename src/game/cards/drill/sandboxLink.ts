/**
 * "Open in Sandbox" after Check (ui round 2 Dec 2026): the drill item's own
 * reaction, opened in the reactions sandbox at #/app/sandbox/react/<a>~<b>.
 *
 * WHEN THE LINK SHOWS. Only when the sandbox's generated table holds a pair
 * that IS this problem: its substrate is the drill's substrate (same RDKit
 * canonical SMILES) and its main outcome makes the drill's product (same
 * InChI). Both tables come from RDKit (gen_sandbox_reactions.py and
 * gen_reaction_drill.py), so this compares derived data with derived data and
 * decides no chemistry. A drill item with a second reactant also needs the
 * pair's reagent to be that reactant. Anything else gets no link: a sandbox
 * page that shows a different reaction would teach the wrong thing.
 *
 * The sandbox table is large, so DrillScreen loads it only after Check, as
 * its own chunk (loadSandboxPair).
 */
import type { ReactionTable } from "../../sandbox/reactionTypes";
import type { DrillItem } from "./types";

/** The sandbox pair id (`substrate~reagent`) that is this item's reaction, or null. */
export function sandboxPairFor(item: DrillItem, table: ReactionTable): string | null {
  const substrates = table.substrates.filter((s) => s.smiles === item.substrate.smiles);
  if (substrates.length === 0) return null;
  const inchiOf = new Map(table.species.map((s) => [s.id, s.inchi]));
  const reagentSmiles = new Map(table.reagents.map((r) => [r.id, r.smiles]));
  const want = new Set(item.products.map((p) => p.inchi));
  const ids = new Set(substrates.map((s) => s.id));
  const reagentLabel = new Map(table.reagents.map((r) => [r.id, r.label]));
  for (const pair of table.pairs) {
    if (!ids.has(pair.substrate)) continue;
    const makesIt = pair.outcomes.some((o) => o.main && o.products.some((p) => want.has(inchiOf.get(p.species) ?? "")));
    if (!makesIt) continue;
    // The second reactant drawn before the arrow must be the sandbox's reagent;
    // otherwise the sandbox's bottle must be the one written over the drill's arrow
    // (NaOCH₃ is not NaOH, LiAlH₄ is not NaBH₄, even when the product agrees).
    const same = item.partner !== null ? reagentSmiles.get(pair.reagent) === item.partner.smiles : namesReagent(item.reagents, reagentLabel.get(pair.reagent) ?? "");
    if (same) return pair.id;
  }
  return null;
}

const SEPARATOR = new Set([",", "."]);

/** True when `label` is written over the arrow as a whole reagent ("CH₃MgBr" in "1. CH₃MgBr, THF", never inside "CH₃CH₂MgBr"). */
export function namesReagent(lines: readonly string[], label: string): boolean {
  const want = label.replace(/\s+/g, "");
  if (want.length === 0) return false;
  const text = lines.join(",").replace(/\s+/g, "");
  for (let at = text.indexOf(want); at >= 0; at = text.indexOf(want, at + 1)) {
    const before = at === 0 ? "," : text[at - 1]!;
    const after = at + want.length >= text.length ? "," : text[at + want.length]!;
    if (SEPARATOR.has(before) && SEPARATOR.has(after)) return true;
  }
  return false;
}

let tablePromise: Promise<ReactionTable> | null = null;

/** Loads the sandbox table once (its own chunk) and finds the item's pair. Null on any failure. */
export async function loadSandboxPair(item: DrillItem): Promise<string | null> {
  try {
    tablePromise ??= import("../../sandbox/reactions.generated").then((m) => m.REACTION_TABLE);
    return sandboxPairFor(item, await tablePromise);
  } catch {
    tablePromise = null;
    return null;
  }
}
