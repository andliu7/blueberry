/**
 * Unit 12's guidebook (src/game/guide/u12Guide.ts, 25 Dec 2026), pinned by the
 * shared unit guide checks (guideSuite.ts): coverage, word for word quotes
 * from the Unit 12 pool, RDKit structures byte matched against
 * scripts/guide_u12.py, the lazy load and the page. Everything stays a draft.
 */
import { U12_POOLS } from "../content/u12";
import { U12_GUIDE } from "../guide/u12Guide";
import { describeUnitGuide } from "./guideSuite";

describeUnitGuide({ unitId: "u12", guide: U12_GUIDE, pools: U12_POOLS, script: "scripts/guide_u12.py", minStructures: 18 });
