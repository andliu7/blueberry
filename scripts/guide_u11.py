"""
Unit 11 guidebook drawings, derived with RDKit (25 Dec 2026).

    python scripts/guide_u11.py          writes src/game/guide/u11Guide.figures.ts
    python scripts/guide_u11.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each of Unit 11's two
playable lessons. Phenoxide's contributors come from RDKit's
ResonanceMolSupplier, and anisole is made from phenoxide and bromomethane by
one SN2 template. Every named structure is read back by OPSIN.

WHAT IT DOES NOT OWN. The words: src/game/guide/u11Guide.ts, where every line
quotes a question the lesson plays. Every example is a draft.
"""
from __future__ import annotations

import sys

from rdkit import Chem

from guide_kit import draw, forms, mol, PLUS, arrow, charge_edit, focus, header, named, only, react, run
from guide_u1 import contributors

PHENOL = "Oc1ccccc1"


def where(m: Chem.Mol, idx: int) -> str:
    """The charged atom of one phenoxide contributor, by its distance from the O along the ring."""
    if m.GetAtomWithIdx(idx).GetSymbol() == "O":
        return "Charge on O"
    o = next(a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O")
    return {3: "Charge on ortho C", 5: "Charge on para C"}[len(Chem.GetShortestPath(m, o, idx))]


def build() -> dict:
    ex: dict[str, dict] = {}
    phenoxide = charge_edit(PHENOL, "O", 0, -1)
    ex["u11-acidity"] = {
        "caption": "Phenoxide's charge is on the O in one contributor and on a ring carbon in the other. A shared charge is easier to make.",
        "panels": contributors(phenoxide, where),
    }
    anisole = only(react("[O-:1].[CH3:2][Br:3]>>[O;+0:1][C:2]", phenoxide, "CBr"))
    ex["u11-phenoxide"] = {
        "caption": "Phenoxide's oxygen takes the methyl carbon and bromide leaves. The product is anisole, an aryl ether.",
        "panels": [named(phenoxide, "phenoxide"), PLUS, named("CBr", "bromomethane"), arrow("SN2"),
                   focus(named(anisole, "anisole"))],
    }
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    phenoxide, seen = charge_edit(PHENOL, "O", 0, -1), {"ortho": 0}

    def each(m: Chem.Mol, atom: Chem.Atom) -> str:
        name = where(m, atom.GetIdx())
        if "ortho" not in name:
            return name.replace("Charge on", "On")
        seen["ortho"] += 1
        return "On ortho C" if seen["ortho"] == 1 else "On the other ortho C"

    draw(ex, "u11-acidity", "forms", *forms(phenoxide, each))
    draw(ex, "u11-acidity", "alcohol", named(PHENOL, "phenol", "pKa about 10"), {"kind": "break"}, named("OC1CCCCC1", "cyclohexanol", "pKa about 16"))
    draw(ex, "u11-acidity", "nitro", focus(mol("O=C1C=CC(=[N+]([O-])[O-])C=C1", "4-Nitrophenoxide, − on the nitro O", hi=("[N+]([O-])[O-]",))))
    return ex


HEAD = header("Unit 11", "scripts/guide_u11.py", "test/guideU11.test.ts", "U11_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u11Guide.figures.ts", HEAD))
