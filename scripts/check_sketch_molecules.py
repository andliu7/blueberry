"""
Holds the sketch pad's SMILES and molfile writers to RDKit.

Input: reports dump written by the test suite, one row per fixture drawing:
the SMILES and molfile our TypeScript wrote for it, and the reference SMILES
typed by hand in scripts/gen_sketch_fixtures.mjs.

For every row RDKit must (1) parse and sanitize our SMILES, (2) parse and
sanitize our molfile, and (3) give both the same InChI, stereo layers aside,
as the reference. A drawing marked `stereo` must also carry a stereocenter in
the molfile's InChI (the wedge survived). Any failure stops the script.

Output: src/game/test/sketchMolecules.generated.json, the accepted SMILES per
drawing with RDKit's InChI. The test pins the writer to it.

Run from the repo root:
  SKETCH_DUMP=1 npx vitest run src/game/test/sketchSession.test.ts
  python scripts/check_sketch_molecules.py
"""

from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parent.parent
DUMP = ROOT / "src" / "game" / "test" / "sketchMolecules.dump.json"
OUT = ROOT / "src" / "game" / "test" / "sketchMolecules.generated.json"


def flat(inchi: str) -> str:
    return re.sub(r"/[tmsb][^/]*", "", inchi)


def layer(inchi: str, letters: str) -> str:
    """The named layers of an InChI, joined: "b" is cis/trans, "tms" is the hands."""
    return "".join(re.findall(rf"/[{letters}][^/]*", inchi))


def hands_agree(mine: Chem.Mol, block: Chem.Mol) -> bool:
    """True when every hand in our SMILES is the hand RDKit reads at the same atom of the molfile."""
    tagged = [a.GetIdx() for a in mine.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED]
    if not tagged:
        return True

    def bare(mol: Chem.Mol) -> Chem.RWMol:
        copy = Chem.RWMol(mol)
        for b in copy.GetBonds():
            b.SetStereo(Chem.BondStereo.STEREONONE)
            b.SetBondDir(Chem.BondDir.NONE)
        return copy

    target = Chem.MolToSmiles(bare(mine))
    # A hydrogen drawn as its own atom stays in the molfile when RDKit thinks it marks a side; the SMILES folds it away.
    block = Chem.RemoveAllHs(block)
    for match in block.GetSubstructMatches(mine, useChirality=False, uniquify=False, maxMatches=5000):
        copy = bare(block)
        keep = {match[i] for i in tagged}
        for a in copy.GetAtoms():
            if a.GetIdx() not in keep:
                a.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
        if Chem.MolToSmiles(copy) == target:
            return True
    return False


def check_built(row: dict, tally: collections.Counter) -> str:
    smiles = row["smiles"]
    mine = Chem.MolFromSmiles(smiles)
    block = Chem.MolFromMolBlock(row["molfile"])
    if mine is None or block is None:
        return f"RDKit refused {'the SMILES ' + smiles if mine is None else 'the molfile'}"
    got_smiles = Chem.MolToInchi(mine)
    got_block = Chem.MolToInchi(block)
    if flat(got_smiles) != flat(got_block):
        return f"SMILES {smiles} gave {got_smiles}, molfile gave {got_block}"
    # Every @ we write must be one RDKit keeps: a hand on an atom whose groups are not all different is a false claim.
    written = len(re.findall(r"@+", smiles))
    kept = sum(1 for a in mine.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED)
    if written != kept:
        return f"SMILES {smiles} carries {written} hands and RDKit keeps {kept}"
    # The same for cis and trans: every double bond we mark must be one RDKit gives a side.
    marked = len(re.findall(r"[/\\]", smiles)) > 0
    sided = sum(1 for b in mine.GetBonds() if b.GetStereo() != Chem.BondStereo.STEREONONE)
    if marked and sided == 0:
        return f"SMILES {smiles} carries / or \\ and RDKit gives no double bond a side"
    wedge_notice = row.get("unreadWedges", 0) > 0
    side_notice = row.get("unreadSides", 0) > 0
    if not wedge_notice and layer(got_smiles, "tms") != layer(got_block, "tms"):
        # With cis/trans left out, a centre that only differs by it can vanish; that is the side notice's business.
        if not (side_notice and "@" not in smiles and layer(got_smiles, "tms") == ""):
            return f"hands differ with no notice: SMILES {smiles} gave {got_smiles}, molfile gave {got_block}"
    if wedge_notice and not hands_agree(mine, block):
        return f"a hand in SMILES {smiles} is not the hand in the molfile ({got_block})"
    if not side_notice and layer(got_smiles, "b") != layer(got_block, "b"):
        if not (wedge_notice and layer(got_smiles, "b") == ""):
            return f"cis/trans differs with no notice: SMILES {smiles} gave {got_smiles}, molfile gave {got_block}"
    if side_notice and marked:
        return f"SMILES {smiles} carries / or \\ although the pad says a side is not written"
    tally["rows"] += 1
    tally["hands"] += kept
    tally["sides"] += sided
    tally["wedge_notice"] += 1 if wedge_notice else 0
    tally["side_notice"] += 1 if side_notice else 0
    return ""


def main() -> int:
    rows = json.loads(DUMP.read_text(encoding="utf-8"))
    out = {}
    bad = 0
    tally = collections.Counter()
    for row in rows:
        name = row["name"]
        if row.get("built"):
            # A drawing built on the clean graph. Our SMILES and our molfile must be the same molecule to
            # RDKit, hands and cis/trans included. The only difference allowed is one the screen owns up
            # to: a wedge it says it did not read, or a double bond whose side it says is not written.
            problem = check_built(row, tally)
            if problem:
                print(f"FAIL {name}: {problem}")
                bad += 1
                continue
            if not row.get("random"):
                out[name] = {"smiles": row["smiles"], "inchi": Chem.MolToInchi(Chem.MolFromSmiles(row["smiles"]))}
            continue
        if row["reference"] == "":
            if row["smiles"] != "":
                print(f"FAIL {name}: expected nothing drawn, got {row['smiles']}")
                bad += 1
            out[name] = {"smiles": "", "inchi": ""}
            continue
        ref = Chem.MolFromSmiles(row["reference"])
        mine = Chem.MolFromSmiles(row["smiles"])
        block = Chem.MolFromMolBlock(row["molfile"])
        if mine is None or block is None:
            print(f"FAIL {name}: RDKit refused {'the SMILES ' + row['smiles'] if mine is None else 'the molfile'}")
            bad += 1
            continue
        want = Chem.MolToInchi(ref)
        got_smiles = Chem.MolToInchi(mine)
        got_block = Chem.MolToInchi(block)
        if flat(got_smiles) != flat(want) or flat(got_block) != flat(want):
            print(f"FAIL {name}: wanted {want}, SMILES gave {got_smiles}, molfile gave {got_block}")
            bad += 1
            continue
        if row.get("stereo") and "/t" not in got_block:
            print(f"FAIL {name}: the wedge did not make a stereocenter ({got_block})")
            bad += 1
            continue
        if row.get("stereo") and got_smiles != got_block:
            print(f"FAIL {name}: the hand in the SMILES ({got_smiles}) is not the hand in the molfile ({got_block})")
            bad += 1
            continue
        out[name] = {"smiles": row["smiles"], "inchi": got_block}
    if bad:
        print(f"{bad} of {len(rows)} drawings failed; nothing written")
        return 1
    print(
        f"built and random drawings: {tally['rows']} checked. {tally['hands']} hands written and RDKit keeps and agrees with every one; "
        f"{tally['wedge_notice']} drawings carry a wedge the pad says it did not read. "
        f"{tally['sides']} double bonds written cis or trans and RDKit agrees with every one; "
        f"{tally['side_notice']} drawings carry a double bond whose side the pad says is not written."
    )
    OUT.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"all {len(rows)} drawings agree with RDKit; wrote {OUT.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
