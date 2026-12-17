/**
 * Unit 12 (pericyclic reactions) pools, a DRAFT for the owner's review (10 Dec 2026).
 *
 * Everything lives in pools.ts, which scripts/u12_pools.py generates. This file
 * only re-exports it so other code imports "content/u12" and never the
 * generated file by name. Read by beats/practice/pools.ts (lesson pools) and
 * beats/mcq/mcqFigures.ts (drawings), each through one fallback after the
 * earlier units' tables.
 */
export { U12_OPTION_TILES, U12_POOLS, U12_VISUALS } from "./pools";
