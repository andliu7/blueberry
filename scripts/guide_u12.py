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

from rdkit import Chem

from guide_kit import draw, mol, react, PLUS, arrow, focus, header, named, only, run

import u12_pools as U


CP, MALEIC = "C1=CCC=C1", "O=C1C=CC(=O)O1"
# The two adducts, as endo_exo derives them. Deriving takes many seconds (it tries every bridge, most of them impossible), so build() below does it once and checks these.
ADDUCTS = {"endo": "O=C1OC(=O)[C@H]2[C@@H]1[C@H]1C=C[C@@H]2C1", "exo": "O=C1OC(=O)[C@H]2[C@@H]1[C@@H]1C=C[C@H]2C1"}


def adducts() -> list[dict]:
    """The endo and the exo adduct of cyclopentadiene and maleic anhydride, seen
    from the side: each is RDKit's own 3-D model, turned so the CH2 bridge is on
    top and the new C=C at the back. Wedges on a bridged ring say too little."""
    import numpy as np
    from guide_kit import mol_panel

    both = ADDUCTS  # Unit 1's guide borrows this drawing too
    out: list[dict] = []
    for key in ("endo", "exo"):
        m = Chem.MolFromSmiles(both[key])
        at = U.embed(m).GetConformer().GetPositions()[: m.GetNumAtoms()]
        heads = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and m.GetSubstructMatches(Chem.MolFromSmarts("[C;R2]1-C=C-[C;R2]-[CH2]1")) and a.GetIdx() in {i for hit in m.GetSubstructMatches(Chem.MolFromSmarts("[C;R:1](-C=C)-[CH2;R]")) for i in hit[:1]}]
        ene = m.GetSubstructMatch(Chem.MolFromSmarts("[CH1]=[CH1]"))
        top = m.GetSubstructMatch(Chem.MolFromSmarts("[CH2;R]"))
        assert len(heads) == 2 and len(ene) == 2 and len(top) == 1, both[key]
        middle = at[heads].mean(axis=0)
        up = at[top[0]] - middle
        up /= np.linalg.norm(up)
        back = at[list(ene)].mean(axis=0) - middle
        back -= up * back.dot(up)
        back /= np.linalg.norm(back)
        side = np.cross(up, back)
        # Seen from a little above and well to one side, as the textbook draws it, turned until no two atoms sit on top of each other.
        def seen(turn: float, tip: float) -> np.ndarray:
            turn, tip = np.radians(turn), np.radians(tip)
            right = side * np.cos(turn) + back * np.sin(turn)
            away = -side * np.sin(turn) + back * np.cos(turn)
            high = up * np.cos(tip) + away * np.sin(tip)
            return np.stack([(at - middle) @ right, -(at - middle) @ high], axis=1)

        def closest(view: np.ndarray) -> float:
            return min(float(np.linalg.norm(view[i] - view[j])) for i in range(len(view)) for j in range(i))

        flat = max((seen(turn, tip) for turn in range(25, 76, 5) for tip in range(8, 41, 4)), key=closest)
        plain = Chem.Mol(m)
        Chem.RemoveStereochemistry(plain)
        panel, _ = mol_panel(Chem.MolToSmiles(plain), {"endo": "Endo: under the new C=C, the one that forms", "exo": "Exo: beside the CH₂"}[key], flat, source=plain)
        panel["smiles"] = both[key]
        out += [{"kind": "break"}, focus(panel) if key == "endo" else panel] if out else [focus(panel)]
    return out


def build() -> dict:
    U.load_names()
    U.check_sources()
    assert not U.FAILURES, U.FAILURES
    s = U.s
    assert (U.canon(s("cp")), U.canon(s("maleic"))) == (U.canon(CP), U.canon(MALEIC))
    assert {k: v for k, v in U.endo_exo(U.da_flat(CP, MALEIC)[0]).items() if k in ADDUCTS} == ADDUCTS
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
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    s = U.s
    draw(ex, "u12-da", "endo", *adducts())
    oxy = "C=CC(O)CC=C"
    enol = only(react("[C:1]=[C:2]-[C:3](-[OH:7])-[C:4]-[C:5]=[C:6]>>[C:3](-[O:7])=[C:2]-[C:1]-[C:6]-[C:5]=[C:4]", oxy))
    draw(ex, "u12-cope", "oxy", named(oxy, "hexa-1,5-dien-3-ol"), arrow("heat"), mol(enol, "The enol", hi=("C=C[OH]",)), {"kind": "break"},
         mol(enol, "The enol"), arrow("H moves to C"), focus(named(only(react("[OH:1]-[C:2]=[C:3]>>[O:1]=[C:2]-[C:3]", enol)), "hex-5-enal", hi=("C=O",))))
    small = "C=CC1CC1C=C"
    draw(ex, "u12-cope", "small", named(small, "1,2-diethenylcyclopropane"), arrow("heat"), focus(named(only(react("[C:1]=[C:2]-[C:3]1-[C:7]-[C:4]1-[C:5]=[C:6]>>[C:2]1=[C:3]-[C:7]-[C:4]=[C:5]-[C:6]-[C:1]-1", small)), "cyclohepta-1,4-diene", hi=("C=C",))))
    dienone = only(U.claisen_step(s("apether")))
    draw(ex, "u12-claisen", "dienone", named(s("apether"), "(prop-2-en-1-yloxy)benzene", label="Allyl phenyl ether"), arrow("heat"), mol(dienone, "The dienone, not aromatic", hi=("C=O",)), {"kind": "break"},
         mol(dienone, "The dienone, not aromatic"), arrow("H moves to O"), focus(named(only(U.claisen(s("apether"))), "2-(prop-2-en-1-yl)phenol", label="2-Allylphenol", hi=("[OH]",))))
    crotyl = "CC=CCOc1ccccc1"
    draw(ex, "u12-claisen", "far", named(crotyl, "(but-2-en-1-yloxy)benzene", hi=("[CH3]-[CH1]=C",)), arrow("heat"), focus(named(only(U.claisen(crotyl)), "2-(but-3-en-2-yl)phenol", hi=("[CH3]-[CH1:1]-[#6;R:2]",))))
    draw(ex, "u12-electro", "opening", named("C1C=CC1", "cyclobutene"), arrow("heat", "conrotatory"), focus(named("C=CC=C", "buta-1,3-diene", "2 pi pairs")))
    trio = [("CC1C=CC=C1", "5-methylcyclopenta-1,3-diene", "5-Methyl"), ("CC1=CC=CC1", "1-methylcyclopenta-1,3-diene", "1-Methyl"), ("CC1=CCC=C1", "2-methylcyclopenta-1,3-diene", "2-Methyl")]
    draw(ex, "u12-15h", "three", *[p for smi, name, label in trio for p in (named(smi, name, label=label), {"kind": "break"})][:-1])
    return ex


HEAD = header("Unit 12", "scripts/guide_u12.py", "test/guideU12.test.ts", "U12_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u12Guide.figures.ts", HEAD))
