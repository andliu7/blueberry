/**
 * Unit 13 (carbohydrates) pools, a DRAFT for the owner's review (1 Dec 2026).
 *
 * Everything lives in pools.ts, which scripts/u13_pools.py generates. This
 * file only re-exports it so other code imports "content/u13" and never the
 * generated file by name. The entry types are Unit 1's (../u1/types).
 *
 * Who reads it: beats/practice/pools.ts (the lesson pools and the unit exam's
 * U13_EXAM_SOURCES) and beats/mcq/mcqFigures.ts (the question drawings and
 * drawn options), each through one fallback after the earlier units' tables.
 */
export { U13_EXAM_SOURCES, U13_OPTION_TILES, U13_POOLS, U13_VISUALS } from "./pools";
