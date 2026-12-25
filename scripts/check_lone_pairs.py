"""
Checks ANION_PAIRS in src/game/onboarding/houseStyle.ts (how many lone pairs a
minus charge is drawn with) against RDKit: outer electrons, minus the charge,
minus one per bond, in pairs.

Run: python scripts/check_lone_pairs.py
"""
import re
import sys
from pathlib import Path

from rdkit import Chem

SOURCE = Path(__file__).resolve().parent.parent / "src" / "game" / "onboarding" / "houseStyle.ts"
IONS = {"C": "[CH3-]", "Si": "[SiH3-]", "N": "[NH2-]", "P": "[PH2-]", "O": "[OH-]", "S": "[SH-]", "Se": "[SeH-]"}


def pairs(smiles: str) -> int:
    atom = Chem.MolFromSmiles(smiles).GetAtomWithIdx(0)
    outer = Chem.GetPeriodicTable().GetNOuterElecs(atom.GetAtomicNum())
    left = outer - atom.GetFormalCharge() - atom.GetTotalValence()
    assert left % 2 == 0, smiles
    return left // 2


def main() -> int:
    row = re.search(r"ANION_PAIRS[^=]*= \{([^}]*)\}", SOURCE.read_text(encoding="utf-8")).group(1)
    drawn = {k: int(v) for k, v in re.findall(r"(\w+): (\d)", row)}
    derived = {k: pairs(s) for k, s in IONS.items()}
    print("drawn  ", drawn)
    print("derived", derived)
    return 0 if drawn == derived else 1


if __name__ == "__main__":
    sys.exit(main())
