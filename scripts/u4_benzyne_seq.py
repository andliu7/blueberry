"""
Unit 4, benzyne pushed arrow by arrow (orgo2-dec04, units-4-5 round 2).

Writes src/game/demo/benzyne.generated.ts: seq-benzyne, three steps on chlorobenzene
with NaNH2 in NH3, the species of the lesson's own u4-bz-meet. The u4-benzyne lesson
ends on it (after its drawing), so the elimination to benzyne, the amide addition
and the protonation are each drawn and pushed.

What RDKit derives here (through scripts/seq_gen.py): every species is an atom-mapped
Kekule SMILES, its charges and H counts read by RDKit and its lone pairs counted from
valence electrons. The script checks that the start is u4_pools' chlorobenzene, that
the step 1 intermediate is the aryne u4_pools.aryne() builds for its one ortho C-H,
that the end is the one product u4_pools.outcome(chlorobenzene, "NaNH2") derives,
and that every step keeps its atoms, implicit H and total charge. The arrows are the
textbook elimination-addition (OpenStax Organic Chemistry 16.7, read as a check);
the engine grades every arrow in src/game/test/playable.test.ts.

Run: PYTHONIOENCODING=utf-8 python scripts/u4_benzyne_seq.py [--check]
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import seq_gen as sq  # noqa: E402
import u4_pools as u4  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "demo" / "benzyne.generated.ts"

IDS = {1: "c1", 2: "c2", 3: "c3", 4: "c4", 5: "c5", 6: "c6", 7: "cl", 8: "h2", 9: "na", 10: "nb"}
RING = "[CH:3]=[CH:4][CH:5]=[CH:6]1"
SPECIES = {
    "chlorobenzene": f"[Cl:7][C:1]1=[C:2]([H:8]){RING}",
    "amide-a": "[NH2-:9]",
    "amide-b": "[NH2-:10]",
    "benzyne": f"[C:1]1#[C:2]{RING}",
    "ammonia": "[NH2:9][H:8]",
    "chloride": "[Cl-:7]",
    "aryl-anion": f"[NH2:10][C:1]1=[C-:2]{RING}",
    "aniline": f"[NH2:10][C:1]1=[C:2]([H:8]){RING}",
}

bond = sq.bond
STEPS = [
    ("bz-eliminate", [("chlorobenzene", "substrate"), ("amide-a", "base")],
     [("benzyne", "intermediate"), ("ammonia", "byproduct"), ("chloride", "leaving_group")],
     ("concerted_elimination", "nucleophilic_aromatic_substitution", ["h2", "c2", "c1"]),
     [("lp", "na", "between", ("na", "h2")), ("bond", bond("c2", "h2"), "between", ("c1", "c2")),
      ("bond", bond("c1", "cl"), "atom", "cl")]),
    ("bz-add", [("benzyne", "intermediate"), ("amide-b", "nucleophile")], [("aryl-anion", "intermediate")],
     ("nucleophilic_attack", "nucleophilic_aromatic_substitution", ["nb", "c1"]),
     [("lp", "nb", "between", ("nb", "c1")), ("bond", bond("c1", "c2"), "atom", "c2")]),
    ("bz-protonate", [("aryl-anion", "intermediate"), ("ammonia", "acid")], [("aniline", "product"), ("amide-a", "byproduct")],
     ("proton_transfer", "acid_base_proton_transfer", ["h2", "c2"]),
     [("lp", "c2", "between", ("c2", "h2")), ("bond", bond("na", "h2"), "atom", "na")]),
]

HEX = {"c1": (0.87, 0.5), "c2": (0.87, -0.5), "c3": (0.0, -1.0), "c4": (-0.87, -0.5), "c5": (-0.87, 0.5), "c6": (0.0, 1.0)}
HINTS = [
    ({**HEX, "cl": (1.74, 1.0), "h2": (1.6, -0.92), "na": (2.5, -1.45)},
     {**HEX, "cl": (2.2, 1.35), "h2": (1.85, -1.1), "na": (2.7, -1.6)}),
    ({**HEX, "nb": (2.0, 1.05)}, {**HEX, "nb": (1.74, 1.0)}),
    ({**HEX, "nb": (1.74, 1.0), "h2": (1.85, -1.1), "na": (2.7, -1.6)},
     {**HEX, "nb": (1.74, 1.0), "h2": (1.6, -0.92), "na": (2.7, -1.6)}),
]
TEXT = [
    ("Step 1 · Amide takes the H beside the Cl. That C-H pair makes a second π bond as chloride leaves. This is benzyne.",
     "Benzyne formed. Cl left.", "Find the H on the carbon next to the C-Cl."),
    ("Step 2 · A second amide adds to one end of the triple bond. The π pair goes onto the other end.",
     "NH₂ added. Minus on the ring.", "Either end of the triple bond can take the NH₂."),
    ("Step 3 · The ring carbanion takes an H from NH₃. Aniline forms and amide is made again.",
     None, "NH₃ is the solvent. It gives the H."),
]
TITLE = "Chlorobenzene, NaNH2 and NH3 · 3 steps"
BRIEF = "No acceptor on the ring, so a very strong base eliminates HCl to benzyne, then amide adds."
SUCCESS = ("With no NO₂ to hold a minus charge, SNAr cannot start. Amide is a strong enough base to pull the H beside Cl, "
           "and chloride leaves to give benzyne. Amide adds to either end of the triple bond, and NH₃ gives back an H. "
           "On chlorobenzene both ends lead to aniline.")
HEADER = ["seq-benzyne: the u4-benzyne lesson's arrow-pushing close, on chlorobenzene with NaNH2.",
          "Species parsed by RDKit from atom-mapped Kekule SMILES; the aryne checked against",
          "u4_pools.aryne() and the end against u4_pools.outcome() (rule 3)."]


def check() -> None:
    cb = u4.S4("cb")
    if sq.plain(SPECIES["chlorobenzene"]) != u4.canon(cb):
        raise SystemExit("the start is not u4_pools' chlorobenzene")
    (c, x), = u4.ring_halogens(cb)
    j, = u4.ortho_h(cb, c)[:1]
    if sq.plain(SPECIES["benzyne"]) != u4.canon(u4.aryne(cb, c, x, j)):
        raise SystemExit("the step 1 intermediate is not u4_pools.aryne()")
    ends = u4.outcome(cb, "NaNH2")
    if ends != [sq.plain(SPECIES["aniline"])]:
        raise SystemExit(f"rule 3 gives {ends}, the sequence ends on {sq.plain(SPECIES['aniline'])}")


def main() -> None:
    check()
    sp = {n: sq.species("bz", n, s, IDS) for n, s in SPECIES.items()}
    sq.check_steps(sp, STEPS)
    text = sq.render("u4_benzyne_seq.py", HEADER, "BENZYNE_SEQUENCE", "seq-benzyne", TITLE, BRIEF, SUCCESS, sp, STEPS, TEXT, HINTS)
    sq.write(OUT, text, "--check" in sys.argv, REPO)


if __name__ == "__main__":
    main()
