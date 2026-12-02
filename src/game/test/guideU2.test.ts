/**
 * Unit 2's guidebook (src/game/guide/u2Guide.ts), pinned by the shared unit
 * guide checks (guideSuite.ts): coverage, word for word quotes from the Unit 2
 * pool, RDKit structures byte matched against scripts/guide_u2.py, the lazy
 * load and the page. Everything stays a draft. The naming entries moved out of
 * u2-nomen on 30 Nov 2026 (U2_NOMEN_CARDS) stay quotable: the plan moves them
 * into this guide.
 */
import { U2_NOMEN_CARDS, U2_POOLS } from "../content/u2";
import { U2T_POOLS } from "../content/u2tools";
import { U2E_POOLS } from "../content/u2energy";
import { U2_GUIDE } from "../guide/u2Guide";
import { describeUnitGuide } from "./guideSuite";

describeUnitGuide({ unitId: "u2", guide: U2_GUIDE, pools: { ...U2_POOLS, ...U2T_POOLS, ...U2E_POOLS, "u2-nomen": [...(U2_POOLS["u2-nomen"] ?? []), ...(U2_NOMEN_CARDS["u2-nomen"] ?? [])] }, script: "scripts/guide_u2.py", minStructures: 10 });
