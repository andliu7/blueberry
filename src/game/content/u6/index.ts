/**
 * Unit 6 (spectroscopy and structure determination) pools, a DRAFT for the
 * owner's review.
 *
 * Everything lives in pools.ts, which scripts/u6_pools.py generates. This
 * file only re-exports it so other code imports "content/u6" and never the
 * generated file by name. The entry types are Unit 1's (../u1/types), reused
 * rather than copied, so one PoolEntry shape serves every unit.
 *
 * One join happens here (30 Nov 2026): u6-rxn-spectra plays its generated
 * entries with six product-from-NMR questions (nmrProduct.ts) set between
 * them, so no idea runs more than three questions in a row. The order is
 * RXN_ORDER below; an id it does not name is appended, never dropped.
 *
 * Who reads it: beats/practice/pools.ts (the lesson pools) and
 * beats/mcq/mcqFigures.ts (the question drawings and drawn options), each
 * through one fallback after the earlier units' tables. U6_UNWIRED (the
 * one drafted board still unplayed) is read by nothing but the suite yet:
 * see the header of pools.ts for why.
 */
import type { PoolEntry, UnitPools } from "../u1/types";
import { U6_RXN_NODE, U6_RXN_PRODUCT_ENTRIES } from "./nmrProduct";
import { U6_POOLS as GENERATED } from "./pools";

export { U6_NMR_PRODUCT_KEY, U6_NMR_PRODUCT_POOLS, U6_RXN_PRODUCT_IDS } from "./nmrProduct";
// U6_EXAM_SOURCES (30 Nov 2026): the unit exam's lists, read by beats/practice/pools.ts EXAM_SOURCES.
export { U6_EXAM_SOURCES, U6_OPTION_TILES, U6_UNWIRED, U6_VISUALS } from "./pools";

const RXN_ORDER: readonly string[] = [
  "u6-rx-meet",
  "u6-nmr-prod-alcohol-oxidation",
  "u6-rx-why-oh",
  "u6-rx-ir-change",
  "u6-nmr-prod-hydroboration",
  "u6-nmr-prod-markovnikov-hbr",
  "u6-rx-draw-ketone",
  "u6-nmr-prod-sn2-cyanide",
  "u6-nmr-prod-aldehyde-oxidation",
  "u6-nmr-prod-fc-acylation",
];

function rxnPool(): readonly PoolEntry[] {
  const all = [...(GENERATED[U6_RXN_NODE] ?? []), ...U6_RXN_PRODUCT_ENTRIES];
  const rank = (entry: PoolEntry) => {
    const at = RXN_ORDER.indexOf(entry.id);
    return at === -1 ? RXN_ORDER.length : at;
  };
  return Object.freeze([...all].sort((a, b) => rank(a) - rank(b)));
}

/** Lesson pools keyed by map node id: the generated table, with u6-rxn-spectra joined as above. */
export const U6_POOLS: UnitPools = Object.freeze({ ...GENERATED, [U6_RXN_NODE]: rxnPool() });
