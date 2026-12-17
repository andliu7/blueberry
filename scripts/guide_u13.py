"""
Unit 13 guidebook drawings, derived with RDKit (5 Dec 2026, orgo2-dec04, piece units-10-13).

    python scripts/guide_u13.py          writes src/game/guide/u13Guide.figures.ts
    python scripts/guide_u13.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 13 lesson in the
guidebook. Every starting sugar is built from its name by OPSIN; every product
is MADE from it by the same graph edit scripts/u13_pools.py and
scripts/u13_dec04.py derive their answers with (ring closure, anomers,
glycoside, NaBH4, Br2 water, HNO3, CH3I/Ag2O, Kiliani-Fischer, Wohl, osazone,
periodic acid), imported from those scripts unchanged. Every drawn structure
carries a name OPSIN must read back as exactly the drawing.

The guide draws skeletal structures with wedges, Unit 1's style; the lessons
themselves draw Fischer and Haworth projections where the lesson is about them.

WHAT IT DOES NOT OWN. The words: src/game/guide/u13Guide.ts, where every line
quotes a Unit 13 pool entry word for word. Every example is a draft.
"""
from __future__ import annotations

import sys

from guide_kit import PLUS, arrow, focus, header, named, opsin, run

import u13_pools as U
import u13_dec04 as D

D.bind(U)

NAMES = [
    "D-glyceraldehyde", "aldehydo-D-glucose", "aldehydo-D-mannose", "aldehydo-D-galactose", "aldehydo-D-arabinose",
    "aldehydo-D-lyxose", "alpha-D-glucopyranose", "beta-D-glucopyranose", "keto-D-fructose",
    "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", "beta-D-fructofuranosyl alpha-D-glucopyranoside",
    "methyl alpha-D-glucopyranoside",
]


def build() -> dict:
    s = dict(zip(NAMES, opsin(NAMES)))
    for n, smi in s.items():
        assert smi, f"OPSIN could not read {n}"
    gly, glc, man, gal = s["D-glyceraldehyde"], s["aldehydo-D-glucose"], s["aldehydo-D-mannose"], s["aldehydo-D-galactose"]
    ara, lyx, fru = s["aldehydo-D-arabinose"], s["aldehydo-D-lyxose"], s["keto-D-fructose"]
    a_glc, b_glc = s["alpha-D-glucopyranose"], s["beta-D-glucopyranose"]
    ex: dict[str, dict] = {}

    # STAGE A: the open chain.
    assert U.dl(glc) == "D" and U.dl(gly) == "D"
    ex["u13-fischer"] = {
        "caption": "D or L is read at the stereocentre farthest from the C=O. Glucose's C5 is set like D-glyceraldehyde's one centre, so glucose is D.",
        "panels": [named(gly, "D-glyceraldehyde", "the reference"), {"kind": "break"},
                   focus(named(glc, "aldehydo-D-glucose", "far centre C5", hi=("[CH1]([OH])[CH2][OH]",)))],
    }

    # STAGE B: the ring.
    ring, size = U.close(glc, 5)
    assert size == 6 and U.canon(b_glc) in [U.canon(x) for x in U.anomer_pair(ring)]
    ex["u13-hemiacetal"] = {
        "caption": "Glucose's own C5 OH adds to C1, giving a six-membered cyclic hemiacetal.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("H₂O"), focus(named(b_glc, "beta-D-glucopyranose", hi=("[C;R]([OH])O",)))],
    }
    assert U.alpha_beta(a_glc) == "alpha" and U.alpha_beta(b_glc) == "beta"
    ex["u13-anomers"] = {
        "caption": "The two anomers differ only at C1. In a D sugar, beta puts the C1 OH on the CH₂OH face, alpha on the other.",
        "panels": [named(a_glc, "alpha-D-glucopyranose", "alpha"), {"kind": "break"}, focus(named(b_glc, "beta-D-glucopyranose", "beta"))],
    }
    assert U.open_ring(a_glc) == U.canon(glc) and U.open_ring(b_glc) == U.canon(glc)
    ex["u13-mutarotation"] = {
        "caption": "Each anomer opens to the same chain, and the chain closes again on either face.",
        "panels": [named(a_glc, "alpha-D-glucopyranose"), arrow("opens"), named(glc, "aldehydo-D-glucose"), arrow("closes"),
                   focus(named(b_glc, "beta-D-glucopyranose"))],
    }
    me_b = U.glycoside(b_glc)
    ex["u13-glycoside"] = {
        "caption": "With an alcohol and acid, the anomeric OH is swapped for OR. The acetal is locked as one anomer.",
        "panels": [named(b_glc, "beta-D-glucopyranose"), arrow("CH₃OH", "H⁺"), focus(named(me_b, "methyl beta-D-glucopyranoside", hi=("[C;R](OC)O",)))],
    }
    perme = D.permethyl(a_glc)
    ex["u13-protect"] = {
        "caption": "CH₃I with Ag₂O caps every OH as OCH₃, the anomeric OH included.",
        "panels": [named(a_glc, "alpha-D-glucopyranose"), arrow("CH₃I", "Ag₂O"),
                   focus(named(perme, "methyl 2,3,4,6-tetra-O-methyl-alpha-D-glucopyranoside"))],
    }

    # STAGE C: reactions on the chain.
    ex["u13-reduction"] = {
        "caption": "NaBH₄ reduces the open chain's CHO to CH₂OH. Every stereocentre stays as it was.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("1. NaBH₄", "2. H₂O"), focus(named(U.nabh4(glc), "D-glucitol", hi=("[CH2][OH]",)))],
    }
    kf = D.kiliani(ara)
    assert sorted(kf) == sorted([U.canon(glc), U.canon(man)])
    ex["u13-kiliani"] = {
        "caption": "D-arabinose gains one carbon at the CHO end. The new C2 forms both ways, giving D-glucose and D-mannose.",
        "panels": [named(ara, "aldehydo-D-arabinose"), arrow("1. HCN", "2. H₂, Pd; 3. H₃O⁺"), focus(named(glc, "aldehydo-D-glucose")), PLUS,
                   focus(named(man, "aldehydo-D-mannose"))],
    }
    assert D.wohl(gal) == U.canon(lyx)
    ex["u13-wohl"] = {
        "caption": "The Wohl degradation removes C1. D-galactose gives D-lyxose, and C3 to C5 carry over unchanged.",
        "panels": [named(gal, "aldehydo-D-galactose"), arrow("1. NH₂OH; 2. Ac₂O", "3. base"), focus(named(lyx, "aldehydo-D-lyxose"))],
    }
    ex["u13-oxidation"] = {
        "caption": "Br₂ water oxidises only the CHO, to an aldonic acid. Warm HNO₃ oxidises both ends, to an aldaric acid.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("Br₂, H₂O"), focus(named(U.br2_water(glc), "D-gluconic acid")), {"kind": "break"},
                   named(glc, "aldehydo-D-glucose"), arrow("warm HNO₃"), focus(named(U.hno3(glc), "D-glucaric acid"))],
    }
    mal, suc = s["4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose"], s["beta-D-fructofuranosyl alpha-D-glucopyranoside"]
    assert U.can_open(mal) and not U.can_open(suc)
    ex["u13-tests"] = {
        "caption": "Maltose keeps a hemiacetal C1, so it opens and reduces Benedict's Cu²⁺. Sucrose links both anomeric carbons and tests negative.",
        "panels": [focus(named(mal, "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", label="Maltose: reducing")), {"kind": "break"},
                   named(suc, "beta-D-fructofuranosyl alpha-D-glucopyranoside", label="Sucrose: nonreducing")],
    }
    oz = D.osazone(glc)
    assert D.osazone(man) == oz and D.osazone(fru) == oz
    ex["u13-osazone"] = {
        "caption": "Phenylhydrazine turns C1 and C2 into C=N-NHPh. Glucose, mannose and fructose all give this one osazone.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("PhNHNH₂"), focus(named(oz, "D-arabino-hexos-2-ulose bis(phenylhydrazone)", label="Glucose's osazone"))],
    }
    assert D.periodate(glc)[0] == 5 and D.piece_counts(glc) == (5, 1, 0)
    ex["u13-periodic"] = {
        "caption": "Every carbon of glucose's chain carries an OH or the C=O, so all five C-C bonds are cut: five formic acid and one formaldehyde.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("5 HIO₄"), focus(named(D.FORMIC, "formic acid", label="Formic acid, five")), PLUS,
                   focus(named(D.FORMALDEHYDE, "formaldehyde", label="Formaldehyde, one"))],
    }
    return ex


HEAD = header("Unit 13", "scripts/guide_u13.py", "test/guideU13.test.ts", "U13_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u13Guide.figures.ts", HEAD))
