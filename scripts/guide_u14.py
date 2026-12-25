"""
Unit 14 guidebook drawings, derived with RDKit (25 Dec 2026).

    python scripts/guide_u14.py          writes src/game/guide/u14Guide.figures.ts
    python scripts/guide_u14.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example under Unit 14's one playable lesson:
the two routes it asks about. Each product is made from its starting material
by one RDKit template (Boc off the nitrogen; the ketone, never the ester,
into a dioxolane), and OPSIN reads every name back.

WHAT IT DOES NOT OWN. The words: src/game/guide/u14Guide.ts, where every line
quotes a route the lesson plays. Every example is a draft.
"""
from __future__ import annotations

import sys

from guide_kit import arrow, focus, header, named, only, opsin, react, run

BOC = "benzyl (tert-butoxycarbonyl)-L-alanylglycinate"
KETO = "methyl 5-oxohexanoate"


def build() -> dict:
    boc, keto = opsin([BOC, KETO])
    free = only(react("[N:1]C(=O)OC([CH3])([CH3])[CH3]>>[N:1]", boc))
    # The ketone carbon has two carbon neighbours; the ester's has one, so the template cannot touch it.
    acetal = only(react("[#6:1][CX3:2](=O)[#6:3].[OH:4][CH2:5][CH2:6][OH:7]>>[#6:1][C:2]1([#6:3])[O:4][C:5][C:6][O:7]1", keto, "OCCO"))
    return {
        "u14-orthogonal": {
            "caption": "TFA takes the Boc and leaves the benzyl ester. Ethylene glycol hides the ketone and leaves the methyl ester.",
            "panels": [named(boc, BOC, label="Boc-Ala-Gly-OBn"), arrow("TFA"),
                       focus(named(free, "benzyl L-alanylglycinate", label="H-Ala-Gly-OBn", hi=("[NH2]",))), {"kind": "break"},
                       named(keto, KETO), arrow("ethylene glycol", "TsOH"),
                       focus(named(acetal, "methyl 4-(2-methyl-1,3-dioxolan-2-yl)butanoate", label="The cyclic acetal", hi=("C1OCCO1",)))],
        },
    }


HEAD = header("Unit 14", "scripts/guide_u14.py", "test/guideU14.test.ts", "U14_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u14Guide.figures.ts", HEAD))
