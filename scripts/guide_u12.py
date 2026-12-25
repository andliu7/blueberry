"""
Unit 12 guidebook drawings, derived with RDKit (25 Dec 2026).

    python scripts/guide_u12.py          writes src/game/guide/u12Guide.figures.ts
    python scripts/guide_u12.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 12 lesson in the
guidebook. Every product is made by the same rules scripts/u12_pools.py
derives its answers with (Diels-Alder, [2+2], electrocyclic closing, Cope,
Claisen, [1,5] H shift), imported from that script unchanged, after its own
self checks against the named OpenStax examples pass. Every drawn structure
carries a name OPSIN must read back as exactly the drawing, stereo included.

WHAT IT DOES NOT OWN. The words: src/game/guide/u12Guide.ts, where every line
quotes a Unit 12 pool entry word for word. Every example is a draft.
"""
from __future__ import annotations

import sys

from guide_kit import PLUS, arrow, focus, header, named, only, run

import u12_pools as U


def build() -> dict:
    U.load_names()
    U.check_sources()
    assert not U.FAILURES, U.FAILURES
    s = U.s
    ex: dict[str, dict] = {}

    # STAGE A: cycloadditions.
    ene = only(U.da_flat(s("butadiene"), s("propenal")))
    cis = U.da_suprafacial(s("butadiene"), s("cis_crot"))
    ex["u12-da"] = {
        "caption": "C1 and C4 of the diene bond the two alkene carbons, and one C=C is left in the ring. Groups cis on the alkene stay cis.",
        "panels": [named(s("butadiene"), "buta-1,3-diene", label="Butadiene"), PLUS, named(s("propenal"), "prop-2-enal", label="Propenal"),
                   arrow("heat"), focus(named(ene, "cyclohex-3-ene-1-carbaldehyde", hi=("[C;R]=[C;R]",))),
                   {"kind": "break"},
                   named(s("butadiene"), "buta-1,3-diene", label="Butadiene"), PLUS,
                   named(s("cis_crot"), "methyl (2Z)-but-2-enoate", label="Methyl (Z)-but-2-enoate"), arrow("heat"),
                   focus(named(cis, "methyl (1R,6S)-6-methylcyclohex-3-ene-1-carboxylate", label="Cis ring, one enantiomer of two"))],
    }
    cb = only(U.unique_flat(U.run(U.C22, s("chenone"), s("ethene"))))
    ex["u12-22"] = {
        "caption": "Two pi pairs is even, so light is what makes the one-face path allowed. Two new bonds close a four ring.",
        "panels": [named(s("chenone"), "cyclohex-2-en-1-one", label="Cyclohexenone"), PLUS, named(s("ethene"), "ethene", label="Ethene"),
                   arrow("UV light"), focus(named(cb, "bicyclo[4.2.0]octan-2-one"))],
    }

    # STAGE B: one chain or one molecule rearranges.
    triene = s("t_EZE")
    heat, light = U.electro_close(triene, light=False), U.electro_close(triene, light=True)
    assert U.cis_of(heat) and not U.cis_of(light)
    ex["u12-electro"] = {
        "caption": "Three pi pairs is odd. Heat turns the ends in opposite directions and gives cis. Light turns them the same way and gives trans.",
        "panels": [named(triene, "(2E,4Z,6E)-octa-2,4,6-triene"), arrow("heat", "disrotatory"),
                   focus(named(heat, "(5R,6S)-5,6-dimethylcyclohexa-1,3-diene", label="Cis ring")), {"kind": "break"},
                   named(triene, "(2E,4Z,6E)-octa-2,4,6-triene"), arrow("UV light", "conrotatory"),
                   focus(named(light, "(5R,6R)-5,6-dimethylcyclohexa-1,3-diene", label="Trans ring, one enantiomer of two"))],
    }
    ex["u12-cope"] = {
        "caption": "C3-C4 breaks, C1 bonds C6, and both C=C move in one bond.",
        "panels": [named(s("me3"), "3-methylhexa-1,5-diene"), arrow("heat"), focus(named(only(U.cope(s("me3"))), "hepta-1,5-diene", hi=("C=C",)))],
    }
    ex["u12-claisen"] = {
        "caption": "The Claisen is a Cope with O in the chain. C-O breaks, the two far ends bond, and the O keeps a C=O, or becomes a phenol OH when the ring regains aromaticity.",
        "panels": [named(s("avether"), "3-(ethenyloxy)prop-1-ene", label="Allyl vinyl ether"), arrow("heat"),
                   focus(named(only(U.claisen(s("avether"))), "pent-4-enal", hi=("C=O",))), {"kind": "break"},
                   named(s("apether"), "(prop-2-en-1-yloxy)benzene", label="Allyl phenyl ether"), arrow("heat"),
                   focus(named(only(U.claisen(s("apether"))), "2-(prop-2-en-1-yl)phenol", label="2-Allylphenol", hi=("[OH]",)))],
    }
    ex["u12-15h"] = {
        "caption": "The H on C5 slides to the far end of the five-atom chain, which in the ring is the carbon next door. Both C=C shift with it.",
        "panels": [named(s("mecp5"), "5-methylcyclopenta-1,3-diene"), arrow("[1,5] H shift", "room temperature"),
                   focus(named(only(U.h15(s("mecp5"))), "1-methylcyclopenta-1,3-diene"))],
    }
    return ex


HEAD = header("Unit 12", "scripts/guide_u12.py", "test/guideU12.test.ts", "U12_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u12Guide.figures.ts", HEAD))
