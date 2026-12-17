"""
Unit 5, the pinacol rearrangement pushed arrow by arrow (orgo2-dec04, units-4-5 round 2).

Writes src/game/demo/pinacol.generated.ts: seq-pinacol, five steps on
2-methylbutane-1,2-diol, the same species as the lesson's worked example
u5-pn-worked (scripts/u5_dec04.py). The u5-pinacol lesson ends on it, so the
cation, the hydride shift, the oxocarbenium and the loss of H+ are each drawn
and each arrow is pushed by the student.

What RDKit derives here: every species is written as an atom-mapped SMILES and
parsed by RDKit, which gives each atom's formal charge, implicit H count and
(from valence electrons) its lone pairs. The script then checks that the start
is the worked example's diol, that the end is the product u5_pools.pinacol()
derives for it, that every step keeps its atoms and its total charge, and that
each intermediate is the cation rule R names (3 deg cation on C2, then the
H-shifted cation on C1). The arrows are the textbook mechanism (rule R, cited
in u5_pools.py: OpenStax Organic Chemistry 17.6); the electron bookkeeping of
each arrow is graded by the engine in src/game/test/playable.test.ts.

Layout hints are presentation only, in the same units as demo/acidDehydration.ts
(bond about 1, y up).

Run: PYTHONIOENCODING=utf-8 python scripts/u5_pinacol_seq.py [--check]
"""

from __future__ import annotations

import sys
from pathlib import Path

from rdkit import Chem

sys.path.insert(0, str(Path(__file__).resolve().parent))
import seq_gen as sq  # noqa: E402
import u5_pools as g  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "demo" / "pinacol.generated.ts"

DIOL = "CCC(C)(O)CO"

# atom-map number -> atom id
IDS = {1: "c1", 2: "c2", 3: "cm", 4: "c3", 5: "c4", 6: "o1", 7: "o2", 8: "h1", 9: "h2", 10: "hm",
       11: "ox", 12: "hx1", 13: "hx2", 14: "hx3", 15: "hc1"}

SPECIES = {
    "diol": "[CH3:5][CH2:4][C:2]([CH3:3])([O:7][H:9])[C:1]([H:10])([H:15])[O:6][H:8]",
    "h3o": "[O+:11]([H:12])([H:13])[H:14]",
    "water-acid": "[O:11]([H:12])[H:13]",
    "oxonium": "[CH3:5][CH2:4][C:2]([CH3:3])([O+:7]([H:9])[H:14])[C:1]([H:10])([H:15])[O:6][H:8]",
    "cation": "[CH3:5][CH2:4][C+:2]([CH3:3])[C:1]([H:10])([H:15])[O:6][H:8]",
    "water-left": "[O:7]([H:9])[H:14]",
    "shifted": "[CH3:5][CH2:4][C:2]([CH3:3])([H:10])[C+:1]([H:15])[O:6][H:8]",
    "oxocarbenium": "[CH3:5][CH2:4][C:2]([CH3:3])([H:10])[C:1]([H:15])=[O+:6][H:8]",
    "aldehyde": "[CH3:5][CH2:4][C:2]([CH3:3])([H:10])[C:1]([H:15])=[O:6]",
    "h3o-out": "[O+:7]([H:9])([H:14])[H:8]",
}

def species(name: str) -> dict:
    return sq.species("pn", name, SPECIES[name], IDS)


bond = sq.bond
plain = sq.plain
parse = sq.parse


# (id, from members, to members, identity, arrows); arrows are (kind, src, sink kind, sink)
STEPS = [
    ("pn-protonate", [("diol", "substrate"), ("h3o", "acid")], [("oxonium", "intermediate"), ("water-acid", "byproduct")],
     ("proton_transfer", "acid_base_proton_transfer", ["hx3"]),
     [("lp", "o2", "between", ("o2", "hx3")), ("bond", bond("ox", "hx3"), "atom", "ox")]),
    ("pn-ionise", [("oxonium", "intermediate")], [("cation", "intermediate"), ("water-left", "leaving_group")],
     ("leaving_group_departure", "carbocation_rearrangement", ["c2"]),
     [("bond", bond("c2", "o2"), "atom", "o2")]),
    ("pn-shift", [("cation", "intermediate")], [("shifted", "intermediate")],
     ("hydride_shift", "carbocation_rearrangement", ["hm", "c1", "c2"]),
     [("bond", bond("c1", "hm"), "between", ("c2", "hm"))]),
    ("pn-oxocarbenium", [("shifted", "intermediate")], [("oxocarbenium", "intermediate")],
     ("electron_delocalisation", "resonance", ["o1", "c1"]),
     [("lp", "o1", "between", ("o1", "c1"))]),
    ("pn-lose-proton", [("oxocarbenium", "intermediate"), ("water-left", "base")], [("aldehyde", "product"), ("h3o-out", "byproduct")],
     ("proton_transfer", "acid_base_proton_transfer", ["h1"]),
     [("lp", "o2", "between", ("o2", "h1")), ("bond", bond("o1", "h1"), "atom", "o1")]),
]

# hc1 is C1's other H, drawn as an atom so the win frame shows the aldehyde H (critic, round 3: implicit H is hidden there).
SKELETON = {"c2": (0.0, 0.0), "cm": (-0.5, -0.87), "c3": (-0.87, 0.5), "c4": (-1.74, 0.0), "c1": (0.87, 0.5),
            "o1": (1.74, 0.5), "h1": (2.3, 1.2), "hc1": (1.3, 1.35)}
HM_ON_C1 = {"hm": (0.45, 1.35)}
HM_ON_C2 = {"hm": (0.1, 1.05)}
O2_ON = {"o2": (0.5, -0.87), "h2": (0.3, -1.8)}

HINTS = [
    ({**SKELETON, **HM_ON_C1, **O2_ON, "hx3": (1.3, -1.3), "ox": (2.1, -1.7), "hx1": (2.9, -1.3), "hx2": (2.2, -2.6)},
     {**SKELETON, **HM_ON_C1, **O2_ON, "hx3": (1.25, -1.25), "ox": (2.3, -1.8), "hx1": (3.1, -1.4), "hx2": (2.4, -2.7)}),
    ({**SKELETON, **HM_ON_C1, **O2_ON, "hx3": (1.25, -1.25)},
     {**SKELETON, **HM_ON_C1, "o2": (0.9, -1.6), "h2": (0.6, -2.45), "hx3": (1.75, -1.9)}),
    ({**SKELETON, **HM_ON_C1}, {**SKELETON, **HM_ON_C2}),
    ({**SKELETON, **HM_ON_C2}, {**SKELETON, **HM_ON_C2}),
    ({**SKELETON, **HM_ON_C2, "o2": (3.1, 1.75), "h2": (3.9, 1.4), "hx3": (3.2, 2.6)},
     {**{k: v for k, v in SKELETON.items() if k != "h1"}, **HM_ON_C2, "h1": (2.5, 1.45), "o2": (3.15, 1.8), "h2": (3.95, 1.45),
      "hx3": (3.25, 2.65)}),
]

TEXT = [
    ("Step 1 · The OH on the 3° carbon takes a proton from hydronium. Hydronium's O-H electrons stay on its own oxygen, which leaves as water.",
     "The 3° OH took the proton.", "Pick the OH whose carbon has more carbons on it. Its cation will be 3°."),
    ("Step 2 · Send the C-O electrons onto oxygen. Water leaves and a 3° cation is left on C2.",
     "Water left. 3° cation on C2.", "Water is the leaving group now."),
    ("Step 3 · The H on C1 moves to C2 with its bonding pair. The + moves to C1, beside the OH.",
     "The H moved. Now C1 is +.", "Push the C1-H bond toward the cation carbon."),
    ("Step 4 · A lone pair on the OH oxygen makes a C=O. The + moves onto oxygen.",
     "Every atom has an octet now.", "The O next to the + has lone pairs to share."),
    ("Step 5 · Water takes the H from the O+. Its O-H electrons stay on oxygen, leaving the C=O.",
     None, "The water that left in step 2 is the base."),
]

TITLE = "2-Methylbutane-1,2-diol, H2SO4 and heat · 5 steps"
BRIEF = "Pinacol rearrangement: the 3° OH leaves, an H shifts over, and the other C-OH becomes C=O."
SUCCESS = ("The 3° OH left because its cation is the more stable one. The only group on C1 that could move was H, "
           "so the + landed on C1 beside the OH, and the oxygen's lone pair made the C=O. "
           "C1 kept one H, so the product is 2-methylbutanal, an aldehyde.")


def check(sp: dict[str, dict]) -> None:
    prod, kind, cat = g.pinacol(DIOL)
    if plain(SPECIES["diol"]) != g.canon(DIOL):
        raise SystemExit("the diol is not the worked example's 2-methylbutane-1,2-diol")
    if plain(SPECIES["aldehyde"]) != g.canon(prod) or kind != "H" or cat != 3:
        raise SystemExit(f"the end {plain(SPECIES['aldehyde'])} is not rule R's {prod} ({kind}, {cat})")
    cation = parse(SPECIES["cation"])
    c2 = [a for a in cation.GetAtoms() if a.GetAtomMapNum() == 2][0]
    if c2.GetFormalCharge() != 1 or sum(1 for n in c2.GetNeighbors() if n.GetSymbol() == "C") != 3:
        raise SystemExit("step 2 must leave a 3° cation on C2")
    sq.check_steps(sp, STEPS)


HEADER = ["seq-pinacol: the u5-pinacol lesson's arrow-pushing close, on the worked example's",
          "2-methylbutane-1,2-diol. Species parsed by RDKit from atom-mapped SMILES; the end",
          "checked against u5_pools.pinacol() (rule R)."]


def main() -> None:
    sp = {n: species(n) for n in SPECIES}
    check(sp)
    text = sq.render("u5_pinacol_seq.py", HEADER, "PINACOL_SEQUENCE", "seq-pinacol", TITLE, BRIEF, SUCCESS, sp, STEPS, TEXT, HINTS)
    sq.write(OUT, text, "--check" in sys.argv, REPO)


if __name__ == "__main__":
    main()
