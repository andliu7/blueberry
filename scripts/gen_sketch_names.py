"""
Names the sketch pad can give a drawing that is not in the Sandbox's curated
molecule set (src/game/sandbox/sketch/names.generated.ts).

Owner rule: derive, never assert. No name is typed here. The names come from
scripts/name_draw_pubchem.json (PubChem names keyed by InChIKey, written for
the name-draw piece), and RDKit decides everything else:

- the molecule behind each InChIKey (InChI from PubChem's key is not
  reversible, so the file's own SMILES list is not used; instead every
  candidate SMILES below is turned into an InChIKey by RDKit and looked up),
- whether it has any stereo at all (EnumerateStereoisomers: exactly one form,
  so a drawing of it needs no wedge or cis/trans to be the same molecule),
- both Kekule forms of a benzene ring (RDKit's Kekule form, and the same with
  that ring's single and double bonds swapped, kept only if RDKit reads it
  back as the same InChIKey), because the pad writes rings with alternating
  double bonds and its matcher compares bond orders exactly.

The candidates are ring and benzene basics a student draws by hand. A
candidate whose key is not in the PubChem file is left out (and printed).

Run from the repo root:  python scripts/gen_sketch_names.py
"""

from __future__ import annotations

import json
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers, StereoEnumerationOptions

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parent.parent
PUBCHEM = ROOT / "scripts" / "name_draw_pubchem.json"
OUT = ROOT / "src" / "game" / "sandbox" / "sketch" / "names.generated.ts"

CANDIDATES = [
    "C1CCCCC1", "c1ccccc1", "C1CCCC1", "C1=CCCCC1", "Cc1ccccc1", "Oc1ccccc1", "Nc1ccccc1",
    "OC1CCCCC1", "O=C1CCCCC1", "OC(=O)c1ccccc1", "Brc1ccccc1", "Clc1ccccc1", "O=Cc1ccccc1",
    "C1CC1", "C1CCC1", "C1CCOC1", "C1CCOCC1", "CC(=O)c1ccccc1", "COc1ccccc1", "C=Cc1ccccc1",
    "C1CCNCC1", "CCc1ccccc1", "OCc1ccccc1", "Cc1ccccc1C", "Cc1cccc(C)c1", "Cc1ccc(C)cc1",
    "C1=CCC=CC1", "C1=CC=CC1", "C1CCCCCC1", "O=C1CCCC1", "OC1CCCC1", "CC1CCCCC1",
    "ClC1CCCCC1", "BrC1CCCCC1", "NC1CCCCC1", "C1=CCCC1",
]


def name_for(names: list[str]) -> str:
    # PubChem lists the ion pair form ("hydron phenoxide") beside the plain name; the plain one is wanted.
    plain = [n for n in names if not n.startswith("hydron")]
    return (plain or names)[0]


def kekule_forms(mol: Chem.Mol) -> set[str]:
    """RDKit's Kekule SMILES, plus the one with each alternating ring flipped, checked by InChIKey."""
    base = Chem.Mol(mol)
    Chem.Kekulize(base, clearAromaticFlags=True)
    forms = {Chem.MolToSmiles(base, kekuleSmiles=True)}
    key = Chem.MolToInchiKey(mol)
    for ring in base.GetRingInfo().BondRings():
        orders = [base.GetBondWithIdx(i).GetBondType() for i in ring]
        if len(ring) != 6 or sorted(orders) != sorted([Chem.BondType.SINGLE, Chem.BondType.DOUBLE] * 3):
            continue
        flip = Chem.RWMol(base)
        for i in ring:
            b = flip.GetBondWithIdx(i)
            b.SetBondType(Chem.BondType.DOUBLE if b.GetBondType() == Chem.BondType.SINGLE else Chem.BondType.SINGLE)
        out = flip.GetMol()
        Chem.SanitizeMol(out, Chem.SanitizeFlags.SANITIZE_ALL ^ Chem.SanitizeFlags.SANITIZE_SETAROMATICITY)
        if Chem.MolToInchiKey(out) != key:
            raise SystemExit(f"flipped ring of {Chem.MolToSmiles(mol)} is another molecule")
        forms.add(Chem.MolToSmiles(out, kekuleSmiles=True))
    return forms


def main() -> None:
    pubchem: dict[str, list[str]] = json.loads(PUBCHEM.read_text(encoding="utf-8"))
    rows: list[tuple[str, str, str]] = []
    for smi in CANDIDATES:
        mol = Chem.MolFromSmiles(smi)
        key = Chem.MolToInchiKey(mol)
        if key not in pubchem:
            print("no PubChem name, left out:", smi)
            continue
        if len(list(EnumerateStereoisomers(mol, options=StereoEnumerationOptions(onlyUnassigned=False, unique=True)))) != 1:
            print("has stereo, left out:", smi)
            continue
        name = name_for(pubchem[key])
        forms = kekule_forms(mol)
        for form in sorted(forms):
            rows.append((key, name, form))
    lines = [
        "// Written by scripts/gen_sketch_names.py: names from scripts/name_draw_pubchem.json (PubChem), molecules,",
        "// stereo checks and Kekule forms from RDKit. Do not edit by hand.",
        "// One row per Kekule form, so a benzene ring drawn either way round matches.",
        "export const SKETCH_NAMES: readonly { readonly key: string; readonly name: string; readonly smiles: string }[] = [",
    ]
    lines += [f'  {{ key: "{k}", name: {json.dumps(n)}, smiles: "{s}" }},' for k, n, s in rows]
    lines.append("];")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {len(rows)} rows for {len({r[0] for r in rows})} molecules to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
