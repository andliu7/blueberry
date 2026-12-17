"""
Measured 1H and 13C shifts for every molecule Unit 6 plots (orgo2-dec04, units-6-7 round 2).

Why: the drawn spectra used gen_spectra's additive predictor, and nothing checked it.
It put pinacolone's quaternary carbon at 56 ppm (measured 44.3), inside the C-O range.
Now u6_pools.py plots these measured shifts and refuses to plot a 13C stick without one.

Source: NMRShiftDB2 (nmrshiftdb.nmr.uni-koeln.de, open data, CC BY-SA), the assigned-signal
dump nmrshiftdb2withsignals.sd, downloaded 10 Dec 2026 from
https://sourceforge.net/projects/nmrshiftdb2/files/data/nmrshiftdb2withsignals.sd/download
into reports/orgo2-dec04/units-6-7/nmrshiftdb/ (158 MB, not in the repo).

How a shift is read, nothing typed:
- each record is matched to our SMILES by RDKit canonical SMILES, and its atoms are mapped
  onto ours by substructure match;
- a signal "ppm;intensity;atom" is assigned to the heavy atom it names (for 1H, the atom
  that carries the H);
- spectra are taken by solvent tier: CDCl3 first, then unreported, then CCl4. Other solvents
  (D2O, DMSO, benzene, acetone ...) are not used. Inside the tier, a spectrum counts only if
  it assigns every atom the plot needs, and the shift of an atom is the median over those;
- the shift of a set of equivalent atoms is their mean.

1H is read from CDCl3 spectra only (TIERS_1H). Molecules with none are filled from SUPPLEMENT_1H (see there).

Writes scripts/u6_nmr_reference.json. Run:
    python scripts/u6_nmr_reference.py [path to nmrshiftdb2withsignals.sd]
"""

from __future__ import annotations

import json
import re
import statistics
import sys
from pathlib import Path

from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")

HERE = Path(__file__).resolve().parent
OUT = HERE / "u6_nmr_reference.json"
DEFAULT_SD = HERE.parent.parent / "reports" / "orgo2-dec04" / "units-6-7" / "nmrshiftdb" / "nmrshiftdb2withsignals.sd"

# Every molecule a Unit 6 item draws a 1H or 13C panel for (u6_pools.spectra_visual callers).
PLOTTED = [
    "CC(C)(C)Br", "CCOC(C)=O", "CCOCC", "CC(C)C(C)=O", "CCC(=O)OC", "CC(C)O", "CC(C)(C)O",
    "CC(C)c1ccccc1", "CC(=O)C(C)(C)C", "COC(C)=O", "CC(C)(C)C=O", "OC1CCCC1", "BrCCCBr",
    "COC(C)(C)C", "COC(C)C", "CCC(=O)c1ccccc1",
    # Round 3 (10 Dec 2026): the unaided structure-from-spectra drawings in u6-solve.
    "CCC(=O)CC", "CCC(C)=O", "OCc1ccccc1", "CC(=O)c1ccccc1",
]

TIERS = [("CDCl3",), ("Unreported", "Unknown"), ("CCl4",)]
# Round 3 (10 Dec 2026, critic): 1H shifts move with solvent far more than 13C, and the
# "Unreported" 1H entries were off (2-methoxypropane's CH3 at 0.93, methyl acetate's OCH3 at
# 3.85, ethylbenzene's CH2 at 2.45). A 1H shift is taken from a CDCl3 spectrum only; a
# molecule with none is filled from SUPPLEMENT_1H or, failing that, plotted as estimated.
TIERS_1H = 1

# Plotted molecules with no CDCl3 1H spectrum in NMRShiftDB2. Their measured 1H
# shifts (CDCl3, 89.56 MHz) come from the ChemicalBook spectrum pages below, read 10 Dec 2026.
# Those pages list shifts by letter without atoms, so each entry is (shift, or a (high, low)
# range read as its midpoint; how many C-H environments it covers), high to low, and the
# script assigns them to RDKit's environments in the order gen_spectra's predictor ranks them.
# u6_pools then refuses any of them further than its tolerance from the predictor.
SUPPLEMENT_1H = {
    # Round 3: the two plotted esters whose only NMRShiftDB2 1H is "Unreported".
    "COC(C)=O": ("https://www.chemicalbook.com/SpectrumEN_79-20-9_1HNMR.htm", [(3.662, 1), (2.050, 1)]),  # CDCl3, 300 MHz
    "CCOC(C)=O": ("https://doi.org/10.1021/jo971176v", [(4.12, 1), (2.05, 1), (1.26, 1)]),  # Gottlieb et al. 1997, Table 1, CDCl3
    "CCC(=O)OC": ("https://www.chemicalbook.com/SpectrumEN_554-12-1_1HNMR.htm", [(3.674, 1), (2.324, 1), (1.148, 1)]),
    "CC(C)(C)C=O": ("https://www.chemicalbook.com/SpectrumEN_630-19-3_1HNMR.htm", [(9.48, 1), (1.08, 1)]),
    "CCC(=O)c1ccccc1": ("https://www.chemicalbook.com/SpectrumEN_93-55-0_1HNMR.htm", [(7.95, 1), ((7.68, 7.28), 2), (2.984, 1), (1.224, 1)]),
}


def supplement(smi: str, url: str, rows: list) -> dict:
    import gen_spectra  # the predictor only ranks the environments here
    m = Chem.MolFromSmiles(smi)
    peaks = [p for p in gen_spectra.predict(m)[0] if not p["exch"]]  # already sorted high to low
    if sum(n for _, n in rows) != len(peaks):
        raise SystemExit(f"{smi}: {len(peaks)} C-H environments, the supplement covers {sum(n for _, n in rows)}")
    shifts: dict[str, float] = {}
    i = 0
    for value, n in rows:
        v = (value[0] + value[1]) / 2 if isinstance(value, tuple) else value
        for p in peaks[i:i + n]:
            for a in p["atoms"]:
                shifts[str(a)] = round(v, 2)
        i += n
    return {"spectra": [url], "solvent": "CDCl3", "shifts": shifts}


def solvents(text: str) -> dict[int, str]:
    return {int(k): v.strip() for k, v in re.findall(r"(\d+):(.*?)(?=\s\d+:|$)", text or "")}


def tier(name: str) -> int | None:
    for i, words in enumerate(TIERS):
        if any(w in name for w in words):
            return i
    return None


def read_spectrum(text: str) -> dict[int, list[float]]:
    out: dict[int, list[float]] = {}
    for part in text.split("|"):
        bits = part.split(";")
        if len(bits) >= 3 and bits[0] and bits[2]:
            out.setdefault(int(bits[2]), []).append(float(bits[0]))
    return out


def needed(m: Chem.Mol, nucleus: str) -> list[int]:
    if nucleus == "13C":
        return [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C"]
    return [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and a.GetTotalNumHs() > 0]


def extract(sd: Path) -> dict:
    want = {Chem.CanonSmiles(s): s for s in PLOTTED}
    found: dict[str, dict] = {}
    with open(sd, "rb") as fh:
        for rec in Chem.ForwardSDMolSupplier(fh, sanitize=True, removeHs=False):
            if rec is None:
                continue
            try:
                key = Chem.MolToSmiles(Chem.RemoveHs(rec))
            except Exception:
                continue
            if key not in want:
                continue
            smi = want[key]
            ours = Chem.MolFromSmiles(smi)
            match = rec.GetSubstructMatch(ours)
            if len(match) != ours.GetNumAtoms():
                continue
            back = {theirs: mine for mine, theirs in enumerate(match)}
            props = rec.GetPropsAsDict()
            solv = solvents(str(props.get("Solvent", "")))
            entry = found.setdefault(smi, {"nmrshiftdb2": str(props.get("nmrshiftdb2 ID", "?"))})
            for nucleus in ("13C", "1H"):
                spectra = []
                for name, text in props.items():
                    hit = re.fullmatch(rf"Spectrum {nucleus} (\d+)", name)
                    if not hit:
                        continue
                    t = tier(solv.get(int(hit.group(1)), "Unreported"))
                    if t is None or (nucleus == "1H" and t >= TIERS_1H):
                        continue
                    sig = {back[a]: v for a, v in read_spectrum(str(text)).items() if a in back}
                    spectra.append((t, name, solv.get(int(hit.group(1)), "Unreported"), sig))
                need = needed(ours, nucleus)
                full = [s for s in spectra if all(a in s[3] for a in need)]
                if not full:
                    continue
                best = min(s[0] for s in full)
                use = [s for s in full if s[0] == best]
                shifts: dict[str, float] = {}
                for a in sorted({a for s in use for a in s[3]}):
                    vals = [statistics.mean(s[3][a]) for s in use if a in s[3]]
                    shifts[str(a)] = round(statistics.median(vals), 2)
                entry[nucleus] = {"spectra": [s[1] for s in use], "solvent": use[0][2], "shifts": shifts}
    return found


def main() -> int:
    sd = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SD
    if not sd.exists():
        print(f"missing {sd}; download it first (see the docstring)")
        return 1
    found = extract(sd)
    sys.path.insert(0, str(HERE))
    for smi, (url, rows) in SUPPLEMENT_1H.items():
        e = found.setdefault(smi, {})
        if "1H" not in e:
            e["1H"] = supplement(smi, url, rows)
    for smi in PLOTTED:
        e = found.get(smi, {})
        print(f"{smi}: 13C {'yes' if '13C' in e else 'NO'}, 1H {'yes' if '1H' in e else 'NO'}")
    data = {"source": "NMRShiftDB2 nmrshiftdb2withsignals.sd (CC BY-SA), downloaded 2026-12-10; see scripts/u6_nmr_reference.py",
            "molecules": {s: found[s] for s in PLOTTED if s in found}}
    OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {OUT.name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
