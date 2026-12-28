"""Names for the starting materials of the sandbox's reactions, for the "Meet the molecules" pop-ups.

Reads the generated reactions, rebuilds each starting molecule from its drawn atoms and bonds, and looks its name up by
structure. Every name is read back into a structure by OPSIN and must give the same molecule; the few it cannot read
(metal reagents, placeholders for a phenyl ring) are listed in HAND with the reason and checked by eye.

Run after gen_mechanisms.py:  python scripts/mech_names.py [--check]
"""
import glob
import json
import re
import sys
from pathlib import Path

from py2opsin import py2opsin
from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/game/sandbox/mechanisms/names.generated.ts"
ORDER = {1: Chem.BondType.SINGLE, 2: Chem.BondType.DOUBLE, 3: Chem.BondType.TRIPLE}

# structure: (what the student reads, the systematic name OPSIN reads when the shown one is a formula or a nickname)
NAMES = {
    "Br": ("HBr", "hydrogen bromide"), "I": ("HI", "hydrogen iodide"), "BrBr": ("bromine (Br₂)", "dibromine"),
    "ClCl": ("chlorine (Cl₂)", "dichlorine"), "BrP(Br)Br": ("phosphorus tribromide (PBr₃)", "phosphorus tribromide"),
    "C#N": ("HCN", "hydrogen cyanide"), "[C-]#N": ("cyanide ion", "cyanide"), "C1CCC2OC2C1": ("cyclohexene oxide", "7-oxabicyclo[4.1.0]heptane"),
    "C=CC(C)=O": ("methyl vinyl ketone", "but-3-en-2-one"), "C=CC=C": ("1,3-butadiene", None), "C=CC=CC=C": ("1,3,5-hexatriene", None),
    "C=CC=O": ("acrolein", "prop-2-enal"), "C=CCC(C)C=C": ("3-methyl-1,5-hexadiene", None),
    "C=CCOC=C": ("allyl vinyl ether", "3-(ethenyloxy)prop-1-ene"), "C=O": ("formaldehyde", None), "CBr": ("bromomethane", None),
    "CC(=O)CC(=O)O": ("acetoacetic acid", "3-oxobutanoic acid"), "CC(=O)CCC(C)=O": ("2,5-hexanedione", None),
    "CC(=O)Cl": ("acetyl chloride", None), "CC(=O)O": ("acetic acid", None), "CC(=O)OC(C)=O": ("acetic anhydride", None),
    "CC(=O)OO": ("peracetic acid", "ethaneperoxoic acid"), "CC(=O)[O-]": ("acetate ion", "acetate"),
    "CC(C)(C)Br": ("tert-butyl bromide", None), "CC(C)=O": ("acetone", None), "CC(C)Br": ("2-bromopropane", None),
    "CC(C)C(C)(C)O": ("2,3-dimethyl-2-butanol", None), "CC(C)Cl": ("2-chloropropane", None),
    "CC(C)[N-]C(C)C": ("LDA (a strong, bulky base)", "di(propan-2-yl)azanide"), "CC1(C)CO1": ("2,2-dimethyloxirane", None),
    "CC=O": ("acetaldehyde", None), "CCBr": ("bromoethane", None), "CCC(=O)OC": ("methyl propanoate", None),
    "CCC(C)(C)Br": ("2-bromo-2-methylbutane", None), "CCC(C)Br": ("2-bromobutane", None),
    "CCC(C)[N+](C)(C)C": ("a quaternary ammonium ion", "N,N,N-trimethylbutan-2-aminium"), "CCCCBr": ("1-bromobutane", None),
    "CCCCO": ("1-butanol", None), "CCCN(C)C": ("N,N-dimethylpropan-1-amine", None), "CCO": ("ethanol", None),
    "CCOC(=O)CC(=O)OCC": ("diethyl malonate", None), "CCOC(=O)CC(C)=O": ("ethyl acetoacetate", None),
    "CCOC(=O)CCCCC(=O)OCC": ("diethyl adipate", None), "CCOC(C)=O": ("ethyl acetate", None), "CC[O-]": ("ethoxide", None),
    "CC[OH2+]": ("ethanol that has picked up an H⁺", "ethyloxidanium"), "CN": ("methylamine", None),
    "CN(C)c1ccccc1": ("N,N-dimethylaniline", None), "CNC(C)(C)O": ("the amine already added to acetone", "2-(methylamino)propan-2-ol"),
    "CO": ("methanol", None), "COC1CCCCC1": ("methoxycyclohexane", None), "C[O-]": ("methoxide", None), "Clc1ccccc1": ("chlorobenzene", None),
    "N": ("ammonia", None), "BrCc1ccccc1": ("benzyl bromide", None), "CI": ("iodomethane", None), "II": ("iodine (I₂)", "diiodine"), "N#[N+]c1ccccc1": ("the benzenediazonium ion", "benzenediazonium"),
    "NC(=O)c1ccccc1": ("benzamide", None), "Nc1ccccc1": ("aniline", None), "O": ("water", None), "O=C1C=CCCC1": ("2-cyclohexenone", "cyclohex-2-en-1-one"),
    "O=C1CCCCC1": ("cyclohexanone", None), "O=C1NC(=O)c2ccccc21": ("phthalimide", None), "O=NO": ("nitrous acid", None),
    "O=S(=O)(O)O": ("sulfuric acid", None), "O=[N+]([O-])O": ("nitric acid", None), "O=[N+]([O-])c1ccc(F)cc1": ("4-fluoronitrobenzene", "1-fluoro-4-nitrobenzene"),
    "OCCO": ("ethylene glycol", "ethane-1,2-diol"), "OO": ("hydrogen peroxide", None), "[H-]": ("hydride", None),
    "[N-]=[N+]=[N-]": ("azide ion", "azide"), "[NH2-]": ("amide ion (NH₂⁻)", "azanide"), "[OH-]": ("hydroxide", None), "[OH3+]": ("H₃O⁺", "oxidanium"),
    "CC(=O)c1ccccc1": ("acetophenone", None), "COc1ccccc1": ("anisole", None), "c1ccccc1": ("benzene", None),
}
# Not readable by OPSIN, or drawn with a stand-in for a phenyl ring. Checked by eye against the drawing.
HAND = {
    "N#[N+][N-]C(=O)c1ccccc1": "benzoyl azide",  # OPSIN writes its other resonance form
    "[BH3-]C#N": "the BH₃CN⁻ of NaBH₃CN",
    "[AlH4-]": "the AlH₄⁻ of LiAlH₄", "[BH4-]": "the BH₄⁻ of NaBH₄", "[Br][Fe]([Br])[Br]": "iron(III) bromide (FeBr₃)",
    "[Cl][Al]([Cl])[Cl]": "aluminium chloride (AlCl₃)", "[Cl][Fe]([Cl])[Cl]": "iron(III) chloride (FeCl₃)",
    "[CH3][Mg][Br]": "the Grignard reagent CH₃MgBr", "*C(=O)OCC": "ethyl benzoate", "*C(C)=O": "acetophenone", "*C=O": "benzaldehyde",
}


def smiles(sp: dict) -> str:
    m, at = Chem.RWMol(), {}
    for a in sp["atoms"]:
        x = Chem.Atom(0 if a["el"] == "*" else a["el"])
        x.SetFormalCharge(a["charge"]); x.SetNumExplicitHs(a["h"]); x.SetNoImplicit(True)
        at[a["id"]] = m.AddAtom(x)
    for b in sp["bonds"]:
        m.AddBond(at[b["a"]], at[b["b"]], ORDER[b["order"]])
    mol = m.GetMol()
    Chem.SanitizeMol(mol)
    if mol.GetNumAtoms() > 1 and any(a.GetAtomicNum() > 1 for a in mol.GetAtoms()):
        mol = Chem.RemoveHs(mol)
    return Chem.MolToSmiles(mol)


def main() -> None:
    wanted = [(k, opsin or shown) for k, (shown, opsin) in NAMES.items()]
    read = py2opsin([n for _, n in wanted])
    bad = [f"{n!r} is {got!r}, not {k!r}" for (k, n), got in zip(wanted, read)
           if not got or Chem.CanonSmiles(got) != Chem.CanonSmiles(k)]
    out: dict[str, dict[str, str]] = {}
    for f in sorted(glob.glob(str(ROOT / "src/game/sandbox/mechanisms/u*.generated.ts"))):
        if "index" in f:
            continue
        for m in json.loads(re.search(r"= (\[[\s\S]*\]);\s*$", Path(f).read_text(encoding="utf8")).group(1)):
            row, seen = {}, set()
            # The start, then every molecule a later step brings in (none of its atoms were drawn before).
            fresh = []
            for n, st in enumerate(m["steps"]):
                fresh += [(n, sp) for sp in st["from"]["species"] if not seen & {a["id"] for a in sp["atoms"]}]
                seen |= {a["id"] for side in ("from", "to") for sp in st[side]["species"] for a in sp["atoms"]}
            for n, sp in fresh:
                k = smiles(sp)
                name = NAMES[k][0] if k in NAMES else HAND.get(k)
                if name is None:
                    bad.append(f"no name for {k} in {m['id']}")
                row[f"{n}:{sp['id']}"] = name
            out[m["id"]] = row
    if bad:
        sys.exit("REFUSED. Nothing written:\n  " + "\n  ".join(bad))
    text = ("// Written by scripts/mech_names.py. Do not edit by hand.\n/** Each reaction's starting molecules by name: reaction id, then step number and species id, for the start and for each molecule a later step brings in. */\n"
            "export const START_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = "
            + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    if "--check" in sys.argv:
        if OUT.read_text(encoding="utf8") != text:
            sys.exit("mech_names: names.generated.ts is out of date")
        print("mech_names: up to date")
        return
    OUT.write_text(text, encoding="utf8", newline="\n")
    print(f"named the starting molecules of {len(out)} reactions; {len(NAMES)} names read back by OPSIN, {len(HAND)} checked by eye")


if __name__ == "__main__":
    main()
