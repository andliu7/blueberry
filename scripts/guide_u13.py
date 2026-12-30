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

The drawings match what each lesson asks. The open chains in u13-fischer
and in the reactions on the chain are Fischer projections, and u13-anomers and
u13-mutarotation draw the two rings as Haworth projections, by the lessons' own code
(scripts/u13_projections.py): RDKit reads each layout back from 3-D, and only
the one that is the named sugar is drawn. The rest are skeletal with wedges.

WHAT IT DOES NOT OWN. The words: src/game/guide/u13Guide.ts, where every line
quotes a Unit 13 pool entry word for word. Every example is a draft.
"""
from __future__ import annotations

import sys

from guide_kit import NAME_CHECKS, PLUS, arrow, focus, header, named, opsin, run
from guide_u1 import LABEL, PAD, text_width
from guide_kit import draw, mol, react, only, show_pairs
from rdkit import Chem

import u13_pools as U
import u13_dec04 as D
import u13_projections as P

D.bind(U)

# The hemiacetal carbon of a sugar ring and its OH: the one ring carbon bonded to an OH and to the ring O.
# The O on C5, the one that closes the ring: the OH on the carbon next to the CH2OH end.
C5_OH = ("[OH;$([OH][CH1][CH2][OH])]",)
C1_OH = ("[C;R:1](-[OH:2])[O;R]",)

NAMES = [
    "D-glyceraldehyde", "aldehydo-D-glucose", "aldehydo-D-mannose", "aldehydo-D-galactose", "aldehydo-D-arabinose",
    "aldehydo-D-lyxose", "alpha-D-glucopyranose", "beta-D-glucopyranose", "keto-D-fructose",
    "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", "beta-D-fructofuranosyl alpha-D-glucopyranoside",
    "methyl alpha-D-glucopyranoside", "beta-D-fructofuranose",
]


def framed(smi: str, name: str, label: str, fig: dict, size: float, hi_bonds: set[int], hi_labels: set[int]) -> dict:
    """A projection as a guide panel: scaled so its letters are the guide's size, coloured, and cut to its ink."""
    NAME_CHECKS.append((smi, name))
    k = LABEL / size
    ink: list[tuple[float, float]] = []
    bonds, labels = [], []
    for i, b in enumerate(fig["bonds"]):
        out = {e: b[e] * k for e in ("x1", "y1", "x2", "y2")}
        ink += [(out["x1"], out["y1"]), (out["x2"], out["y2"])]
        if b.get("bold"):
            out["bold"] = True
        if b.get("order"):
            out["order"] = b["order"]
        if i in hi_bonds:
            out["hi"] = True
        bonds.append(out)
    for i, lab in enumerate(fig["labels"]):
        out = {**lab, "x": lab["x"] * k, "y": lab["y"] * k, "size": round(lab["size"] * k, 1)}
        wide = text_width(lab["t"], out["size"])
        left = {"start": 0.0, "end": wide}.get(lab.get("anchor", ""), wide / 2)
        ink += [(out["x"] - left, out["y"] - 0.75 * out["size"]), (out["x"] - left + wide, out["y"] + 0.25 * out["size"])]
        if i in hi_labels:
            out["hi"] = True
        labels.append(out)
    x0, y0 = min(p[0] for p in ink) - PAD, min(p[1] for p in ink) - PAD
    for item in bonds + labels:
        for e in ("x", "x1", "x2"):
            if e in item:
                item[e] = round(item[e] - x0, 1)
        for e in ("y", "y1", "y2"):
            if e in item:
                item[e] = round(item[e] - y0, 1)
    w, h = max(p[0] for p in ink) + PAD - x0, max(p[1] for p in ink) + PAD - y0
    return {"kind": "mol", "smiles": smi, "name": label, "figure": {"w": round(w, 1), "h": round(h, 1), "bonds": bonds, "labels": labels}}


def fischer(smi: str, name: str, label: str, mark: tuple[int, ...] = (), aldose: str | None = None) -> dict:
    """An open chain as a Fischer projection, its carbons numbered, the carbons in `mark` coloured with their OH.
    `aldose` is the sugar a product was made from, which says which of its ends is C1."""
    s, path = from_aldose(smi, aldose) if aldose else (U.canon(smi), U.chain(U.canon(smi)))
    fig = P.fischer_figure(s, path, numbers=True)
    # The label order fischer_figure writes: C1's group, the last carbon's group, then right and left of each
    # row going down, then the numbers: 1, the last, 2, 3, ...
    n, rows = len(path), len(path) - 2
    sides = P.fischer_sides(s, path)
    hi_bonds, hi_labels = set(), set()
    for c in mark:
        if c in (1, n):
            hi_labels |= {0 if c == 1 else 1, 2 + 2 * rows + (0 if c == 1 else 1)}
            continue
        at = 2 + 2 * (c - 2)
        oh = at if sides[c] == "OH" else at + 1
        assert fig["labels"][oh]["t"] == "OH" and fig["labels"][2 + 2 * rows + c]["t"] == str(c), (name, c)
        hi_bonds.add(c - 1)
        hi_labels |= {oh, 2 + 2 * rows + c}
    return framed(U.canon(smi), name, label, fig, fig["labels"][0]["size"], hi_bonds, hi_labels)


def haworth(smi: str, name: str, label: str) -> dict:
    """A pyranose as a Haworth projection, with C1, its OH and its number coloured."""
    s = U.canon(smi)
    fig = P.haworth_figure(s, numbers=U.carbon_numbers(s), clearance=lambda f, lab: U.number_clearance(f, lab, False))
    up, down = P.haworth_faces(s)[0]
    # After the six ring bonds and the ring O come C1's group up and its group down.
    side = 0 if up == "OH" else 1
    assert (up, down)[side] == "OH" and fig["labels"][1 + side]["t"] == "OH", (name, up, down)
    one = next(i for i, lab in enumerate(fig["labels"]) if lab["t"] == "1")
    return framed(s, name, label, fig, 8.0, {6 + side}, {1 + side, one})


def lowered(panel: dict, drop: float, foot: float = 0.0) -> dict:
    """The same drawing with `drop` units of room added on top and `foot` below."""
    fig = panel["figure"]
    move = lambda item, keys: {**item, **{k: round(item[k] + drop, 1) for k in keys}}  # noqa: E731
    return {**panel, "figure": {**fig, "h": round(fig["h"] + drop + foot, 1), "bonds": [move(b, ("y1", "y2")) for b in fig["bonds"]], "labels": [move(lab, ("y",)) for lab in fig["labels"]]}}


def level_feet(short: dict, tall: dict) -> dict:
    """`short` set lower, so its last carbons sit level with `tall`'s."""
    return lowered(short, tall["figure"]["h"] - short["figure"]["h"])


def level_rings(pair: list[dict]) -> list[dict]:
    """Haworth drawings set so their ring oxygens, and so their rings, sit on one line."""
    tops = [next(lab["y"] for lab in p["figure"]["labels"] if lab["t"] == "O") for p in pair]
    feet = [p["figure"]["h"] - t for p, t in zip(pair, tops)]
    return [lowered(p, max(tops) - t, max(feet) - f) for p, t, f in zip(pair, tops, feet)]


def from_aldose(product: str, aldose: str) -> tuple[str, list[int]]:
    """What a reagent made from `aldose`, with C1 marked as carbon-13, and its carbon chain, C1 first. Both ends of an
    alditol are alike, so without the mark two drawings would read back as it. C1 is the end that leaves C2 to C5
    with the aldose's own rights and lefts; exactly one end may."""
    want = P.fischer_sides(U.canon(aldose), U.chain(U.canon(aldose)))
    fits = []
    m = Chem.MolFromSmiles(U.canon(product))
    for end in [a for a in m.GetAtoms() if a.GetSymbol() == "C" and sum(n.GetSymbol() == "C" for n in a.GetNeighbors()) == 1]:
        end.SetIsotope(13)
        s = Chem.MolToSmiles(m)
        end.SetIsotope(0)
        marked = Chem.MolFromSmiles(s)
        path = [next(a.GetIdx() for a in marked.GetAtoms() if a.GetIsotope() == 13)]
        while step := [n.GetIdx() for n in marked.GetAtomWithIdx(path[-1]).GetNeighbors() if n.GetSymbol() == "C" and n.GetIdx() not in path]:
            path += step
        if P.fischer_sides(s, path) == want:
            fits.append((s, path))
    assert len(fits) == 1, (product, aldose, len(fits))
    return fits[0]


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
    assert P.fischer_sides(U.canon(glc), U.chain(U.canon(glc)))[5] == "OH" == P.fischer_sides(U.canon(gly), U.chain(U.canon(gly)))[2]
    d_glc = fischer(glc, "aldehydo-D-glucose", "D-Glucose", mark=(5,))
    ex["u13-fischer"] = {
        "caption": "D or L is read at the stereocenter farthest from the C=O. Glucose's C5 has its OH on the right, like D-glyceraldehyde's one center, so glucose is D.",
        "panels": [level_feet(fischer(gly, "D-glyceraldehyde", "D-Glyceraldehyde", mark=(2,)), d_glc), d_glc],
    }

    # STAGE B: the ring.
    ring, size = U.close(glc, 5)
    assert size == 6 and U.canon(b_glc) in [U.canon(x) for x in U.anomer_pair(ring)]
    ex["u13-hemiacetal"] = {
        "caption": "Glucose's own C5 OH adds to C1, giving a six-membered cyclic hemiacetal.",
        "panels": [show_pairs(named(glc, "aldehydo-D-glucose", hi=C5_OH), C5_OH[0]), arrow("H₂O"), focus(named(b_glc, "beta-D-glucopyranose", hi=("[C;R]([OH])O",)))],
    }
    assert U.alpha_beta(a_glc) == "alpha" and U.alpha_beta(b_glc) == "beta"
    assert P.haworth_faces(U.canon(a_glc))[0] == ("H", "OH") and P.haworth_faces(U.canon(b_glc))[0] == ("OH", "H")
    assert all(P.haworth_faces(U.canon(x))[-1][0] == "CH_2OH" for x in (a_glc, b_glc))
    ex["u13-anomers"] = {
        "caption": "The two anomers differ only at C1. In a D sugar CH₂OH points up. Beta's C1 OH points up with it, and alpha's points down.",
        "panels": level_rings([haworth(a_glc, "alpha-D-glucopyranose", "Alpha: OH down"), haworth(b_glc, "beta-D-glucopyranose", "Beta: OH up")]),
    }
    assert U.open_ring(a_glc) == U.canon(glc) and U.open_ring(b_glc) == U.canon(glc)
    ex["u13-mutarotation"] = {
        "caption": "Each anomer opens to the same chain, and the chain closes again on either face.",
        "panels": [haworth(a_glc, "alpha-D-glucopyranose", "Alpha"), arrow("opens"), fischer(glc, "aldehydo-D-glucose", "Open chain", mark=(1,)),
                   arrow("closes"), haworth(b_glc, "beta-D-glucopyranose", "Beta")],
    }
    # Acid opens C1, so methanol adds to both faces: a mixture, about 66% alpha and 33% beta (OpenStax 25.6). RDKit
    # makes and names the two anomers. Which one is major is the book's number, not something RDKit works out.
    made = {U.alpha_beta(x): U.glycoside(x) for x in (a_glc, b_glc)}
    assert sorted(made) == ["alpha", "beta"] and made["alpha"] != made["beta"]
    new_or = ("[C;R:1]-[O;!R:2]-[CH3:3]",)
    ex["u13-glycoside"] = {
        "caption": "Methanol and acid swap the anomeric OH for OCH₃. Both anomers form: alpha is the major product and beta the minor one.",
        "panels": [named(b_glc, "beta-D-glucopyranose"), arrow("CH₃OH", "H⁺"),
                   focus(named(made["alpha"], "methyl alpha-D-glucopyranoside", label="Alpha glycoside, major", like=U.canon(b_glc), hi=new_or)), PLUS,
                   focus(named(made["beta"], "methyl beta-D-glucopyranoside", label="Beta glycoside, minor", like=U.canon(b_glc), hi=new_or))],
    }
    perme = D.permethyl(a_glc)
    ex["u13-protect"] = {
        "caption": "CH₃I with Ag₂O caps every OH as OCH₃, the anomeric OH included.",
        "panels": [named(a_glc, "alpha-D-glucopyranose"), arrow("CH₃I", "Ag₂O"),
                   focus(named(perme, "methyl 2,3,4,6-tetra-O-methyl-alpha-D-glucopyranoside", like=U.canon(a_glc), hi=("[O:1]-[CH3:2]",)))],
    }

    # STAGE C: reactions on the chain.
    ex["u13-reduction"] = {
        "caption": "NaBH₄ reduces the open chain's CHO to CH₂OH. Every stereocenter stays as it was.",
        "panels": [fischer(glc, "aldehydo-D-glucose", "D-Glucose", mark=(1,)), arrow("1. NaBH₄", "2. H₂O"),
                   fischer(U.nabh4(glc), "D-glucitol", "D-Glucitol", mark=(1,), aldose=glc)],
    }
    kf = D.kiliani(ara)
    assert sorted(kf) == sorted([U.canon(glc), U.canon(man)])
    ex["u13-kiliani"] = {
        "caption": "D-arabinose gains one carbon at the CHO end. The new C2 forms both ways, giving D-glucose and D-mannose.",
        "panels": [fischer(ara, "aldehydo-D-arabinose", "D-Arabinose"), arrow("1. HCN", "2. H₂, Pd; 3. H₃O⁺"), fischer(glc, "aldehydo-D-glucose", "D-Glucose", mark=(1, 2)), PLUS,
                   fischer(man, "aldehydo-D-mannose", "D-Mannose", mark=(1, 2))],
    }
    assert D.wohl(gal) == U.canon(lyx)
    ex["u13-wohl"] = {
        "caption": "The Wohl degradation removes C1. D-galactose gives D-lyxose, and C3 to C5 carry over unchanged.",
        "panels": [fischer(gal, "aldehydo-D-galactose", "D-Galactose", mark=(2,)), arrow("1. NH₂OH; 2. Ac₂O", "3. base"), fischer(lyx, "aldehydo-D-lyxose", "D-Lyxose", mark=(1,))],
    }
    aldonic, aldaric = U.br2_water(glc), U.hno3(glc)
    ex["u13-oxidation"] = {
        "caption": "Br₂ water oxidizes only the CHO, to an aldonic acid. Warm HNO₃ oxidizes both ends, to an aldaric acid.",
        "panels": [fischer(glc, "aldehydo-D-glucose", "D-Glucose"), arrow("Br₂, H₂O"),
                   fischer(aldonic, "D-gluconic acid", "D-Gluconic acid", mark=(1,), aldose=glc), {"kind": "break"},
                   fischer(glc, "aldehydo-D-glucose", "D-Glucose"), arrow("warm HNO₃"),
                   fischer(aldaric, "D-glucaric acid", "D-Glucaric acid", mark=(1, 6), aldose=glc)],
    }
    mal, suc = s["4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose"], s["beta-D-fructofuranosyl alpha-D-glucopyranoside"]
    assert U.can_open(mal) and not U.can_open(suc)
    ex["u13-tests"] = {
        "caption": "Maltose keeps a hemiacetal C1, so it opens and reduces Benedict's Cu²⁺. Sucrose links both anomeric carbons and tests negative.",
        "panels": [focus(named(mal, "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", label="Maltose: reducing", hi=C1_OH)), {"kind": "break"},
                   named(suc, "beta-D-fructofuranosyl alpha-D-glucopyranoside", label="Sucrose: nonreducing")],
    }
    oz = D.osazone(glc)
    assert D.osazone(man) == oz and D.osazone(fru) == oz
    ex["u13-osazone"] = {
        "caption": "Phenylhydrazine turns C1 and C2 into C=N-NHPh. Glucose, mannose and fructose all give this one osazone.",
        "panels": [named(glc, "aldehydo-D-glucose"), arrow("PhNHNH₂"), focus(named(oz, "D-arabino-hexos-2-ulose bis(phenylhydrazone)", label="Glucose's osazone", hi=("[C:1]=[N:2]",)))],
    }
    assert D.periodate(glc)[0] == 5 and D.piece_counts(glc) == (5, 1, 0)
    ex["u13-periodic"] = {
        "caption": "Every carbon of glucose's chain carries an OH or the C=O, so all five C-C bonds are cut: five formic acid and one formaldehyde.",
        "panels": [fischer(glc, "aldehydo-D-glucose", "D-Glucose"), arrow("5 HIO₄"), focus(named(D.FORMIC, "formic acid", label="Formic acid, five")), PLUS,
                   focus(named(D.FORMALDEHYDE, "formaldehyde", label="Formaldehyde, one"))],
    }
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    s = dict(zip(NAMES, opsin(NAMES)))
    a_glc, glc, gal, ara, fru = (s[n] for n in ("alpha-D-glucopyranose", "aldehydo-D-glucose", "aldehydo-D-galactose", "aldehydo-D-arabinose", "keto-D-fructose"))
    draw(ex, "u13-hemiacetal", "fructose", named(fru, "keto-D-fructose", label="D-Fructose, C=O at C2", hi=("[CX3]=O",)), arrow("C5 OH adds"), focus(named(s["beta-D-fructofuranose"], "beta-D-fructofuranose", label="A five-membered ring", hi=("[C;R]([OH])[O;R]",))))
    draw(ex, "u13-protect", "acetate", named(a_glc, "alpha-D-glucopyranose"), arrow("Ac₂O", "pyridine"),
         focus(named(D.peracetyl(a_glc), "1,2,3,4,6-penta-O-acetyl-alpha-D-glucopyranose", label="The pentaacetate", like=U.canon(a_glc), hi=("[O:1]-[C:2](=O)-[CH3]",))))
    nitrile = only(react("[CX3H1:1]=[OX1:2]>>[C:1](-[OH:2])-C#N", ara))
    draw(ex, "u13-kiliani", "cyanohydrin", named(ara, "aldehydo-D-arabinose", label="D-Arabinose", hi=("[CH]=O",)), arrow("HCN"), focus(mol(nitrile, "Cyanohydrin, new center both ways", hi=("[OH:1]-[C:2]-[C:3]#[N:4]",))))
    draw(ex, "u13-reduction", "meso", fischer(gal, "aldehydo-D-galactose", "D-Galactose"), arrow("1. NaBH₄", "2. H₂O"), fischer(U.nabh4(gal), "galactitol", "Galactitol: a mirror through the middle", aldose=gal))
    draw(ex, "u13-fischer", "epimer", fischer(glc, "aldehydo-D-glucose", "D-Glucose", mark=(4,)), fischer(gal, "aldehydo-D-galactose", "D-Galactose", mark=(4,)))
    oxime = only(react("[CX3H1:1]=[OX1]>>[C:1]=N-O", gal))
    cyano = only(react("[CX3H1:1]=N-O>>[C:1]#N", oxime))
    assert U.canon(only(react("[C:1](-[OH:2])-C#N>>[C:1]=[O:2]", cyano))) == D.wohl(gal)
    draw(ex, "u13-wohl", "steps", named(gal, "aldehydo-D-galactose", label="D-Galactose", hi=("[CH]=O",)), arrow("NH₂OH"), named(oxime, "D-galactose oxime", label="The oxime", hi=("C=N-O",)), arrow("Ac₂O"),
         mol(cyano, "The nitrile, acetates not shown", hi=("C#N",)), arrow("base", "−HCN"), focus(named(D.wohl(gal), "aldehydo-D-lyxose", label="D-Lyxose", hi=("[CH]=O",))))
    draw(ex, "u13-tests", "fructose", fischer(fru, "keto-D-fructose", "D-Fructose"), arrow("HO⁻"), fischer(glc, "aldehydo-D-glucose", "An aldose, D-glucose", mark=(1,)))
    draw(ex, "u13-osazone", "ketose", named(fru, "keto-D-fructose", label="D-Fructose", hi=("[CX3]=O",)), arrow("PhNHNH₂"), focus(named(D.osazone(fru), "D-arabino-hexos-2-ulose bis(phenylhydrazone)", label="The same osazone", hi=("[C:1]=[N:2]",))))
    # A ring with three C-OH in a row: two cuts, and the middle carbon leaves as formic acid. The rest stays one chain, open at two CHO.
    me_a = U.glycoside(a_glc)
    assert D.periodate(me_a)[0] == 2, me_a
    CUT = "[C:1]1-[O:2]-[C:3]-[C:4](-[OH:5])-[C:6](-[OH:7])-[C:8]-1-[OH:9]>>"
    opened = only(react(CUT + "([C:1](-[C:8]=[O:9])-[O:2]-[C:3]-[C:4]=[O:5])", me_a))
    draw(ex, "u13-periodic", "ring", named(me_a, "methyl alpha-D-glucopyranoside", hi=(CUT.split(">>")[0].replace(":1]", "]").replace(":2]", "]").replace(":3]", "]"),)), arrow("2 HIO₄"),
         focus(named(opened, "(2R)-3-hydroxy-2-[(1S)-1-methoxy-2-oxoethoxy]propanal", label="One chain, two new CHO", hi=("[CH]=O",))), PLUS, focus(named(D.FORMIC, "formic acid", label="Formic acid, one")))
    return ex


HEAD = header("Unit 13", "scripts/guide_u13.py", "test/guideU13.test.ts", "U13_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u13Guide.figures.ts", HEAD))
