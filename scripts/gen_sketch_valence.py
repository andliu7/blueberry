"""
The valence table the sketch pad looks atoms up in (src/game/sandbox/sketch).

Owner rule: derive, never assert. For each element, charge and bond-order sum
this asks RDKit: does such an atom sanitize, how many hydrogens does it then
carry, and how many lone pairs does it have. A combination RDKit refuses is
left out, and the sketch pad reads a missing row as "too many bonds".

On top of RDKit sits one rule for an organic chemistry course: no atom holds
more than eight electrons in its outer shell (two for hydrogen). RDKit also
accepts expanded shells (sulfur with four or six bonds, iodine with three),
and with them a sulfur drawn with three bonds would quietly gain a hydrogen
instead of being asked about a + charge. The electron count is worked out
here from RDKit's own hydrogens and lone pairs, then checked against ORGO_MAX,
the most bonds each element may have at each charge. The script stops if the
two disagree. Sulfoxides and sulfones are therefore not drawable yet.

Run from the repo root:  python scripts/gen_sketch_valence.py
"""

from __future__ import annotations

from pathlib import Path

from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "game" / "sandbox" / "sketch" / "valence.generated.ts"

ELEMENTS = ["C", "N", "O", "S", "F", "Cl", "Br", "I", "H"]
CHARGES = [-1, 0, 1]
PT = Chem.GetPeriodicTable()


def row(el: str, charge: int, bonds: int):
    """(hydrogens, lone pairs) for the atom with `bonds` single bonds to methyls, or None if RDKit refuses it."""
    mol = Chem.RWMol()
    centre = Chem.Atom(el)
    centre.SetFormalCharge(charge)
    c = mol.AddAtom(centre)
    for _ in range(bonds):
        n = mol.AddAtom(Chem.Atom("C"))
        mol.AddBond(c, n, Chem.BondType.SINGLE)
    try:
        Chem.SanitizeMol(mol)
    except Exception:
        return None
    atom = mol.GetAtomWithIdx(c)
    h = atom.GetTotalNumHs()
    free = PT.GetNOuterElecs(atom.GetAtomicNum()) - charge - bonds - h
    if free < 0 or free % 2 != 0 or atom.GetNumRadicalElectrons() != 0:
        return None
    return h, free // 2


# The most bonds (hydrogens included) an atom may have at charge -1, 0, +1 in this course.
ORGO_MAX = {
    "C": (3, 4, 3),
    "N": (2, 3, 4),
    "O": (1, 2, 3),
    "S": (1, 2, 3),
    "F": (0, 1, 2),
    "Cl": (0, 1, 2),
    "Br": (0, 1, 2),
    "I": (0, 1, 2),
    "H": (0, 1, 0),
}


def within_octet(el: str, bonds: int, h: int, pairs: int) -> bool:
    """True when the outer shell holds no more than eight electrons (two for hydrogen)."""
    return 2 * (bonds + h) + 2 * pairs <= (2 if el == "H" else 8)


def main() -> None:
    lines = []
    dropped = []
    for el in ELEMENTS:
        for charge in CHARGES:
            for bonds in range(0, 7):
                got = row(el, charge, bonds)
                if got is None:
                    continue
                if not within_octet(el, bonds, got[0], got[1]):
                    dropped.append(f"{el}|{charge}|{bonds}")
                    continue
                most = ORGO_MAX[el][charge + 1]
                if bonds + got[0] != most:
                    raise SystemExit(f"{el} charge {charge} with {bonds} bonds: RDKit gives {got[0]} H, ORGO_MAX says {most} bonds in all")
                lines.append(f'  "{el}|{charge}|{bonds}": [{got[0]}, {got[1]}],')
    for el in ELEMENTS:
        for charge in CHARGES:
            for bonds in range(0, ORGO_MAX[el][charge + 1] + 1):
                if not any(l.startswith(f'  "{el}|{charge}|{bonds}"') for l in lines):
                    raise SystemExit(f"{el} charge {charge} with {bonds} bonds should be allowed and RDKit gave no row")
    print(f"left out {len(dropped)} expanded-shell rows RDKit accepts: {' '.join(dropped)}")
    text = (
        "// Written by scripts/gen_sketch_valence.py from RDKit. Do not edit by hand.\n"
        "// Key: element|charge|sum of bond orders. Value: [hydrogens, lone pairs]. No row means RDKit refuses the atom,\n"
        "// or it would hold more than eight outer electrons (expanded shells are left out at this level).\n"
        "export const VALENCE: Readonly<Record<string, readonly [number, number]>> = {\n"
        + "\n".join(lines)
        + "\n};\n"
    )
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {OUT} ({len(lines)} rows)")


if __name__ == "__main__":
    main()
