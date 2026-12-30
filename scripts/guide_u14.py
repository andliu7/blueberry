"""
Unit 14 guidebook drawings, derived with RDKit (25 Dec 2026).

    python scripts/guide_u14.py          writes src/game/guide/u14Guide.figures.ts
    python scripts/guide_u14.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example under Unit 14's one playable lesson:
the two routes it asks about. Each product is made from its starting material
by one RDKit template (Boc off the nitrogen; the ketone, never the ester,
into a dioxolane), and OPSIN reads every name back. The free amine then takes
one H⁺, because TFA is a far stronger acid than an ammonium ion: what leaves
the flask is the ammonium trifluoroacetate salt, not the free amine.

WHAT IT DOES NOT OWN. The words: src/game/guide/u14Guide.ts, where every line
quotes a route the lesson plays. Every example is a draft.
"""
from __future__ import annotations

import sys

from rdkit import Chem

from guide_kit import draw, mol, show_pairs, arrow, focus, header, named, only, opsin, react, run

BOC = "benzyl (tert-butoxycarbonyl)-L-alanylglycinate"
KETO = "methyl 5-oxohexanoate"


def build() -> dict:
    boc, keto = opsin([BOC, KETO])
    free = only(react("[N:1]C(=O)OC([CH3])([CH3])[CH3]>>[N:1]", boc))
    # The amide N has no charge to move and stays as it is; only the NH2 takes the proton.
    free_n = Chem.MolFromSmiles(free).GetSubstructMatches(Chem.MolFromSmarts("[NX3;H2]"))
    assert len(free_n) == 1, free
    salt = only(react("[NX3;H2:1]>>[NH3+:1]", free))
    # The ketone carbon has two carbon neighbours; the ester's has one, so the template cannot touch it.
    acetal = only(react("[#6:1][CX3:2](=O)[#6:3].[OH:4][CH2:5][CH2:6][OH:7]>>[#6:1][C:2]1([#6:3])[O:4][C:5][C:6][O:7]1", keto, "OCCO"))
    return add_draws({
        "u14-orthogonal": {
            "caption": "TFA takes the Boc and leaves the benzyl ester. The N comes off as NH₃⁺, the TFA salt. Ethylene glycol hides the ketone and leaves the methyl ester.",
            "panels": [named(boc, BOC, label="Boc-Ala-Gly-OBn"), arrow("TFA"),
                       focus(named(salt, "(2S)-1-[(2-(benzyloxy)-2-oxoethyl)amino]-1-oxopropan-2-aminium", label="H-Ala-Gly-OBn, TFA salt", hi=("[NH3+]",))), {"kind": "break"},
                       named(keto, KETO), arrow("ethylene glycol", "TsOH"),
                       focus(named(acetal, "methyl 4-(2-methyl-1,3-dioxolan-2-yl)butanoate", label="The cyclic acetal", hi=("[CX4H0:1]-[OX2:2]",)))],
        },
    })


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    cbz, fmoc = opsin(["benzyl N-[(benzyloxy)carbonyl]-L-alaninate", "benzyl N-[(9H-fluoren-9-yl)methoxycarbonyl]-L-alaninate"])
    assert cbz and fmoc, (cbz, fmoc)
    # H2 cuts both benzylic C-O bonds: the ester ends as CO2H, and the carbamate loses CO2 to leave the amine.
    bare = only(react("[N:1]-C(=O)-O-[CH2]-c1ccccc1>>[N:1]", cbz))
    ala = only(react("[C:1](=[O:2])-[O:3]-[CH2]-c1ccccc1>>[C:1](=[O:2])-[O:3]", bare))
    draw(ex, "u14-orthogonal", "hydrogen", named(cbz, "benzyl N-[(benzyloxy)carbonyl]-L-alaninate", label="Cbz-Ala-OBn", hi=("[NH]-C(=O)O",)), arrow("H₂", "Pd/C"), focus(show_pairs(named(ala, "L-alanine", label="Alanine, both groups off", hi=("[NH2]", "C(=O)[OH]")), "[NH2]")))
    draw(ex, "u14-orthogonal", "fmoc", named(fmoc, "benzyl N-[(9H-fluoren-9-yl)methoxycarbonyl]-L-alaninate", label="Fmoc-Ala-OBn", hi=("[NH]-C(=O)O",)), arrow("piperidine"),
         focus(show_pairs(named(only(react("[N:1]-C(=O)-O-[CH2]-[CH1]>>[N:1]", fmoc)), "benzyl L-alaninate", label="H-Ala-OBn, ester still on", hi=("[NH2]",)), "[NH2]")))
    salt = "[NH3+]CC(=O)OCc1ccccc1"
    draw(ex, "u14-orthogonal", "salt", mol(salt, "Ammonium salt", hi=("[NH3+]",)), arrow("mild base"), focus(show_pairs(named("NCC(=O)OCc1ccccc1", "benzyl glycinate", label="Free amine", hi=("[NH2]",)), "[NX3]")))
    acetal = "COC(=O)CCCC1(C)OCCO1"
    alcohol = only(react("[CX3:1](=[OX1:2])-O-[CH3]>>[C:1]-[O:2]", acetal))
    draw(ex, "u14-orthogonal", "hydride", named(acetal, "methyl 4-(2-methyl-1,3-dioxolan-2-yl)butanoate", label="The acetal ester", hi=("C(=O)O",)), arrow("1. LiAlH₄", "2. H₂O"), focus(named(alcohol, "4-(2-methyl-1,3-dioxolan-2-yl)butan-1-ol", label="Ester reduced, acetal kept", hi=("[CH2]-[OH]",))))
    draw(ex, "u14-orthogonal", "acid", named(alcohol, "4-(2-methyl-1,3-dioxolan-2-yl)butan-1-ol", label="Acetal still on"), arrow("H₃O⁺"), focus(named(only(react("[C:1]1-O-C-C-O-1>>[C:1]=O", alcohol)), "6-hydroxyhexan-2-one", label="The ketone is back", hi=("C=O",))))
    return ex


HEAD = header("Unit 14", "scripts/guide_u14.py", "test/guideU14.test.ts", "U14_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u14Guide.figures.ts", HEAD))
