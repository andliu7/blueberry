/**
 * Unit 13's guidebook (src/game/guide/u13Guide.ts, 5 Dec 2026), pinned by the
 * shared unit guide checks (guideSuite.ts): coverage, word for word quotes
 * from the Unit 13 pool, RDKit structures byte matched against
 * scripts/guide_u13.py, the lazy load and the page. Everything stays a draft.
 */
import { U13_POOLS } from "../content/u13";
import { U13_GUIDE } from "../guide/u13Guide";
import { describeUnitGuide } from "./guideSuite";

describeUnitGuide({ unitId: "u13", guide: U13_GUIDE, pools: U13_POOLS, script: "scripts/guide_u13.py", minStructures: 25 });
