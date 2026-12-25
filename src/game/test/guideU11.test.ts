/**
 * Unit 11's guidebook (src/game/guide/u11Guide.ts, 25 Dec 2026), pinned by the
 * shared unit guide checks (guideSuite.ts): coverage, word for word quotes from
 * the lesson's own questions and arrow drill, RDKit structures byte matched against
 * scripts/guide_u11.py, the lazy load and the page. Unit 11 has no pool file, so
 * the pools table is empty. Everything stays a draft.
 */
import { U11_GUIDE } from "../guide/u11Guide";
import { describeUnitGuide } from "./guideSuite";

describeUnitGuide({ unitId: "u11", guide: U11_GUIDE, pools: {}, script: "scripts/guide_u11.py", minStructures: 5 });
