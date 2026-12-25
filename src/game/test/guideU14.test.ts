/**
 * Unit 14's guidebook (src/game/guide/u14Guide.ts, 25 Dec 2026), pinned by the
 * shared unit guide checks (guideSuite.ts): coverage, word for word quotes from
 * the routes its lesson plays, RDKit structures byte matched against
 * scripts/guide_u14.py, the lazy load and the page. Unit 14 has no pool file, so
 * the pools table is empty. Everything stays a draft.
 */
import { U14_GUIDE } from "../guide/u14Guide";
import { describeUnitGuide } from "./guideSuite";

describeUnitGuide({ unitId: "u14", guide: U14_GUIDE, pools: {}, script: "scripts/guide_u14.py", minStructures: 4 });
