"""
Unit 2 (aromaticity) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u2_pools.py
Writes:  src/game/content/u2/pools.ts (never edit it by hand: edit the specs
         below and rerun) and scripts/u2_pools_report.md (the owner's
         disagreement report: every place this script's model and RDKit's
         aromaticity flag part ways, and every answer that rests on an authored
         planarity call).

WHY A GENERATOR. The owner's rule is "derive, never assert". Every problem
below states its chemistry as SMILES and its question as copy; the script
works the answer out and refuses to write anything (prints REFUSED) when an
authored key disagrees. Every entry is `placeholder: true`. Only the owner
clears it.

THE MODEL. Check these six rules, not the sixty answers.

1. Huckel counter. Written here, NOT RDKit's aromatic flag, because RDKit's
   model is not the taught one (it has no antiaromatic class and ignores
   geometry). It works on a Kekule structure (Chem.Kekulize with
   clearAromaticFlags), over one ring, or over the whole fused ring system
   when the species says "system" (naphthalene, azulene: the perimeter).
   The ring is cyclic by construction. Each ring atom must offer a p orbital:
     - an atom in a ring pi bond (C=C, C=N inside the ring)    1 electron
       a heteroatom in a ring pi bond keeps its lone pair in an sp2 orbital
       in the ring plane, and the script records that orbital
     - a carbanion with a lone pair and no ring pi bond          2
     - a carbocation with no ring pi bond (an empty p orbital)   0
     - a heteroatom with a lone pair and no ring pi bond         2
       only ONE pair joins, even for O and S; the other pair is recorded as
       sitting in an sp2 orbital in the ring plane
     - anything else (an sp3 CH2, an N with no pair left)        no p orbital
   Planarity cannot be computed honestly from a SMILES, so every species
   carries an authored planar True/False and a reason string. The report
   lists every item where that call decided the answer.
   Classification, as a gate then a verdict:
     a ring atom with no p orbital, or not planar     nonaromatic
     pi = 4n + 2 for a whole number n                  aromatic, n = (pi - 2) / 4
     pi = 4n, planar                                    antiaromatic
   The script reports pi, n (a non whole n is shown as the tell), the class
   and the contribution of every ring atom.

2. Frost circle, a second model that shares nothing with the counter but the
   electron count. For a monocyclic ring of k atoms the pi levels are
   alpha + 2 beta cos(2 pi j / k). Electrons fill from the bottom, one per
   orbital across a degenerate set before pairing. All occupied sets full is
   a closed shell (aromatic); a degenerate pair left half full is
   antiaromatic. The script asserts the two models agree on every monocyclic
   species with a continuous p system and refuses when they do not.

3. RDKit comparison. Chem.MolFromSmiles with default sanitisation sets an
   aromatic flag on ring atoms. Every disagreement with the counter's class is
   written to the report, with the reason RDKit differs. The script does NOT
   pick a winner for the student: the item is built from the counter (the
   taught model), and its provenance says "needs owner ruling". Antiaromatic
   items always land here, because RDKit says only "not aromatic" and cannot
   separate antiaromatic from nonaromatic.
   A sanity fixture block (benzene through azulene, below) holds textbook
   expectations used only to TEST the counter. A mismatch refuses the run; it
   is never patched over.

4. NMR teaching table (u2-nmr). Downfield to upfield:
     H on an aromatic ring carbon, outside the ring   about 6.5 to 8 ppm
     vinylic H (on a C=C carbon, ring not aromatic)   about 4.5 to 6.5 ppm
     alkyl H (sp3 C with no pi or heteroatom next)     about 0.9 to 1.5 ppm
     H pointing INSIDE a large aromatic annulene       below 0 ppm (shielded)
   Each H environment is classified from the molecule using the counter's
   verdict; inner versus outer for [18]annulene comes from an authored list
   with its reason. Every "most deshielded / most shielded / where does it
   show up" answer is read off this table. Unit 6 owns full NMR.

5. Nomenclature (u2-nomen). ortho / meta / para is the ring path distance
   between the two substituent attachment atoms (1, 2, 3 bonds) from
   Chem.GetShortestPath. Every name shown goes through OPSIN (py2opsin) and
   must parse back to the drawn structure, else the run is refused.

6. Acidity on the conjugate base. Only the CLASS of the conjugate base is
   derived (with the counter), and the stated ranking model is
   aromatic > nonaromatic > antiaromatic: the more stable the conjugate base,
   the stronger the acid. No pKa number is typed. A ladder may only hold
   species of different classes, so the model alone decides every step.

CHECKED AGAINST, never adapted (licensed problems are a check only):
  OpenStax Organic Chemistry (CC BY-NC-SA 4.0), chapter 15:
  15.1 Naming Aromatic Compounds; 15.3 Aromaticity and the Huckel 4n + 2 Rule;
  15.4 Aromatic Ions; 15.5 Aromatic Heterocycles: Pyridine and Pyrrole;
  15.7 Spectroscopy of Aromatic Compounds.
  https://openstax.org/books/organic-chemistry/pages/15-3-aromaticity-and-the-huckel-4n-2-rule
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from formula_text import pretty
from rdkit import Chem, RDLogger
from rdkit.Chem import rdDepictor

import option_cards as oc  # rings numbered for the "Pick the carbons" questions

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u2" / "pools.ts"
REPORT = REPO / "scripts" / "u2_pools_report.md"

SCRIPT = "scripts/u2_pools.py"
OS_15_1 = "OpenStax Organic Chemistry 15.1 (CC BY-NC-SA), read as a check only"
OS_15_3 = "OpenStax Organic Chemistry 15.3 (CC BY-NC-SA), read as a check only"
OS_15_4 = "OpenStax Organic Chemistry 15.4 (CC BY-NC-SA), read as a check only"
OS_15_5 = "OpenStax Organic Chemistry 15.5 (CC BY-NC-SA), read as a check only"
OS_15_7 = "OpenStax Organic Chemistry 15.7 (CC BY-NC-SA), read as a check only"

FAILURES: list[str] = []


def fail(msg: str) -> None:
    FAILURES.append(msg)


# ---------------------------------------------------------------------------
# Species. (SMILES, planar, planarity reason, scope). The planarity call is
# AUTHORED: it is the one input the script cannot derive, and the report
# lists every answer it decided.
# ---------------------------------------------------------------------------

SPECIES: dict[str, tuple[str, bool, str, str]] = {
    "benzene": ("C1=CC=CC=C1", True, "flat hexagon, 120 degree angles", "ring"),
    "cyclobutadiene": ("C1=CC=C1", True, "taught as a flat square", "ring"),
    "cot": ("C1=CC=CC=CC=C1", False, "a tub, because a flat octagon needs 135 degree angles and the ring folds", "ring"),
    "cyclopentadiene": ("C1=CCC=C1", True, "flat ring; it fails on the sp3 CH2 before planarity matters", "ring"),
    "cp_anion": ("[CH-]1C=CC=C1", True, "flat pentagon", "ring"),
    "cp_cation": ("[CH+]1C=CC=C1", True, "taught as a flat pentagon", "ring"),
    "c3_cation": ("[CH+]1C=C1", True, "a triangle is always flat", "ring"),
    "c3_anion": ("[CH-]1C=C1", True, "a triangle is always flat", "ring"),
    "tropylium": ("[CH+]1C=CC=CC=C1", True, "flat heptagon", "ring"),
    "c7_anion": ("[CH-]1C=CC=CC=C1", True, "taught as flat; the real anion may distort to escape antiaromaticity", "ring"),
    "cycloheptatriene": ("C1=CC=CCC=C1", False, "boat; it fails on the sp3 CH2 first anyway", "ring"),
    "pyridine": ("C1=CC=NC=C1", True, "flat hexagon", "ring"),
    "pyrrole": ("C1=CNC=C1", True, "flat pentagon", "ring"),
    "furan": ("C1=COC=C1", True, "flat pentagon", "ring"),
    "thiophene": ("C1=CSC=C1", True, "flat pentagon", "ring"),
    "imidazole": ("C1=CN=CN1", True, "flat pentagon", "ring"),
    "ann18": ("C1=CC=CC=CC=CC=CC=CC=CC=CC=C1", True, "large enough to hold its six inner H without a clash", "ring"),
    "ann10": ("C1=CC=CC=CC=CC=C1", False, "inner H clash: flat [10]annulene puts two inside H atoms on top of each other, so it twists", "ring"),
    # Added 5 Dec 2026 (the u2-annulene worked example). Authored from a cited measurement, not recalled: L. Sweeting,
    # "NMR Evidence for Aromaticity" (Towson University handout) gives [14]annulene at -60 C inside H 0.0 ppm (4 H)
    # and outside H 7.6 ppm (10 H), the ring current of an aromatic ring, and says the flat form is offset by
    # crowding inside the ring. So: close enough to flat to count, and the worked example says it is not perfectly flat.
    "ann14": ("C1=CC=CC=CC=CC=CC=CC=C1", True, "not perfectly flat, since four inner H crowd it, but flat enough to keep a ring current: at -60 C its inner H read 0.0 ppm and outer H 7.6 ppm (Sweeting, Towson NMR handout)", "ring"),
    "naphthalene": ("C1=CC=C2C=CC=CC2=C1", True, "flat fused rings", "system"),
    "azulene": ("C1=CC2=CC=CC=CC2=C1", True, "flat fused rings", "system"),
    "chd13": ("C1=CCCC=C1", True, "near flat; it fails on the two sp3 CH2 groups first", "ring"),
    "pyrroline": ("C1=CCNC1", True, "fails on the sp3 CH2 groups first", "ring"),
    "pyrrolidine": ("C1CCNC1", False, "envelope; no pi bonds at all", "ring"),
    "dihydrofuran": ("C1=COCC1", True, "fails on the sp3 CH2 groups first", "ring"),
    "dihydropyridine": ("C1=CNC=CC1", True, "fails on the sp3 CH2 first", "ring"),
    "pyridinium": ("C1=CC=[NH+]C=C1", True, "flat hexagon", "ring"),
    "pyrrolidinium": ("C1CC[NH2+]C1", False, "envelope; no pi bonds at all", "ring"),
    "pyrrolium": ("C1=C[NH2+]C=C1", True, "fails on the N with no pair left first", "ring"),
    "cyclopropene": ("C1=CC1", True, "a triangle is always flat", "ring"),
    "c6_anion": ("[CH-]1C=CC=CC1", True, "fails on the sp3 CH2 first", "ring"),
    "c5_ene_cation": ("[CH+]1C=CCC1", True, "fails on the sp3 CH2 groups first", "ring"),
    "cyclohexane": ("C1CCCCC1", False, "chair; no pi bonds at all", "ring"),
    "cyclohexene": ("C1=CCCCC1", False, "half chair; it fails on sp3 carbons first", "ring"),
    # Added 23 Oct (audit section 6, level 2 items).
    "anthracene": ("C1=CC=C2C=C3C=CC=CC3=CC2=C1", True, "flat fused rings", "system"),
    "pentalene": ("C1=CC2=CC=CC2=C1", True, "taught as flat fused rings, as the question states", "system"),
    "c9_anion": ("[CH-]1C=CC=CC=CC=C1", True, "taught as a flat nine ring, as the question states", "ring"),
    # Added 30 Nov 2026 (UNIT-2-PLAN worked examples and say-why mix-ups). Draft.
    "styrene": ("C=CC1=CC=CC=C1", True, "flat hexagon; the vinyl group sits outside the ring", "ring"),
    "cot_dianion": ("[CH-]1C=CC=CC=C[CH-]1", True, "authored, as the plan states: a 4n + 2 ring gains by lying flat, so the dianion flattens", "ring"),
    "oxazole": ("C1=COC=N1", True, "flat pentagon", "ring"),
    "pxylene": ("CC1=CC=C(C)C=C1", True, "flat hexagon", "ring"),
    # Added 30 Nov 2026 (UNIT-2-PLAN, the Stage B quiz u2-quiz-b): rings no lesson uses. Draft.
    "azirine": ("C1=CN1", True, "a triangle is always flat", "ring"),
    "isoxazole": ("C1=CON=C1", True, "flat pentagon", "ring"),
    "pyran4h": ("C1=COC=CC1", True, "fails on the sp3 CH2 first", "ring"),
    "phenanthrene": ("C1=CC=C2C(=C1)C=CC1=CC=CC=C21", True, "flat fused rings", "system"),
    "thiazole": ("C1=CSC=N1", True, "flat pentagon", "ring"),
    "thiazolium": ("C1=CSC=[NH+]1", True, "flat pentagon", "ring"),
    "pyrazole": ("C1=CNN=C1", True, "flat pentagon", "ring"),
    "c3_sat_cation": ("[CH+]1CC1", True, "a triangle is always flat; it fails on the sp3 CH2 groups first", "ring"),
}

# Textbook expectations, used ONLY to test the counter. Never a source of answers.
FIXTURES: dict[str, str] = {
    "benzene": "aromatic",
    "cyclobutadiene": "antiaromatic",
    "cot": "nonaromatic",
    "cyclopentadiene": "nonaromatic",
    "cp_anion": "aromatic",
    "cp_cation": "antiaromatic",
    "c3_cation": "aromatic",
    "c3_anion": "antiaromatic",
    "tropylium": "aromatic",
    "c7_anion": "antiaromatic",
    "pyridine": "aromatic",
    "pyrrole": "aromatic",
    "furan": "aromatic",
    "thiophene": "aromatic",
    "imidazole": "aromatic",
    "ann18": "aromatic",
    "ann10": "nonaromatic",
    "naphthalene": "aromatic",
    "azulene": "aromatic",
}

OUTER_E = {"C": 4, "N": 5, "O": 6, "S": 6}


def mol(smi: str) -> Chem.Mol:
    m = Chem.MolFromSmiles(smi)
    if m is None:
        raise ValueError(f"RDKit refused SMILES {smi}")
    return m


def canon(smi: str) -> str:
    return Chem.MolToSmiles(mol(smi))


def kekule(smi: str) -> Chem.Mol:
    m = Chem.Mol(mol(smi))
    Chem.Kekulize(m, clearAromaticFlags=True)
    return m


def lone_pairs(a: Chem.Atom) -> int:
    bonded = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds()) + a.GetTotalNumHs()
    return (OUTER_E[a.GetSymbol()] - a.GetFormalCharge() - bonded) // 2


def ring_atoms(m: Chem.Mol, scope: str) -> list[int]:
    rings = [set(r) for r in m.GetRingInfo().AtomRings()]
    if scope == "ring":
        if len(rings) != 1:
            raise ValueError("scope 'ring' needs exactly one ring")
        return sorted(rings[0])
    return sorted(set().union(*rings))


def frost(k: int, pi: int) -> dict:
    """Frost circle levels for a k ring, filled with pi electrons."""
    levels = sorted(((round(math.cos(2 * math.pi * j / k), 6), j) for j in range(k)), key=lambda t: -t[0])
    groups: list[tuple[float, list[int]]] = []
    for c, j in levels:
        if groups and groups[-1][0] == c:
            groups[-1][1].append(j)
        else:
            groups.append((c, [j]))
    left = pi
    occ: dict[int, int] = {}
    top: list[int] = []
    for _, js in groups:
        e = min(left, 2 * len(js))
        left -= e
        per = [0] * len(js)
        for t in range(e):
            per[t % len(js)] += 1
        for j, p in zip(js, per):
            occ[j] = p
        if e > 0:
            top = js
    filled = sum(occ[j] for j in top)
    if filled == 2 * len(top):
        shell = "closed"
    elif len(top) == 2 and all(occ[j] == 1 for j in top):
        shell = "half"
    else:
        shell = "open"
    return {"k": k, "occ": occ, "shell": shell}


CACHE: dict[str, dict] = {}
DISAGREE: dict[str, dict] = {}


def H(name: str) -> dict:
    """The Huckel counter's full verdict on one species. Cached."""
    if name in CACHE:
        return CACHE[name]
    smi, planar, reason, scope = SPECIES[name]
    m = kekule(smi)
    atoms = ring_atoms(m, scope)
    inside = set(atoms)
    per: dict[int, int | None] = {}
    home: dict[int, str] = {}
    broken: list[int] = []
    for i in atoms:
        a = m.GetAtomWithIdx(i)
        sym = a.GetSymbol()
        lp = lone_pairs(a)
        ring_pi = any(b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtomIdx(i) in inside for b in a.GetBonds())
        exo_pi = any(b.GetBondType() != Chem.BondType.SINGLE and b.GetOtherAtomIdx(i) not in inside for b in a.GetBonds())
        if exo_pi:
            fail(f"{name}: atom {i} has an exocyclic pi bond, which this counter does not model")
            per[i] = None
            continue
        if ring_pi:
            per[i] = 1
            if sym != "C" and lp > 0:
                home[i] = "sp2"
        elif sym == "C":
            if a.GetFormalCharge() == -1 and lp == 1:
                per[i] = 2
                home[i] = "p"
            elif a.GetFormalCharge() == 1:
                per[i] = 0
                home[i] = "empty p"
            else:
                per[i] = None
                broken.append(i)
        else:
            if lp >= 1:
                per[i] = 2
                home[i] = "p+sp2" if lp >= 2 else "p"
            else:
                per[i] = None
                broken.append(i)
    if broken:
        # The ring loop is broken, so no heteroatom pair joins a RING pi system.
        # A pair next to a C=C (an enamine N, an enol ether O) still conjugates
        # with that C=C through a p orbital, the standard teaching model; a pair
        # with no pi bond next door sits in an sp3 orbital (pyrrolidine's N).
        # Either way it adds nothing to a ring count, so its tally is cleared.
        for i in atoms:
            a = m.GetAtomWithIdx(i)
            if a.GetSymbol() != "C" and lone_pairs(a) > 0 and per.get(i) == 2:
                beside_pi = any(
                    b.GetBondType() == Chem.BondType.DOUBLE
                    for n in a.GetNeighbors() for b in n.GetBonds()
                )
                home[i] = "p, conjugated, loop broken" if beside_pi else "sp3"
                per[i] = None
    pi = None if broken else sum(v for v in per.values() if v is not None)
    n = None if pi is None else (pi - 2) / 4
    if pi is None:
        electronic = None
    elif pi >= 2 and (pi - 2) % 4 == 0:
        electronic = "aromatic"
    elif pi % 4 == 0:
        electronic = "antiaromatic"
    else:
        electronic = "odd"
        fail(f"{name}: odd pi count {pi}; the counter has no class for a radical")
    if broken:
        klass, gate = "nonaromatic", "porbital"
    elif not planar:
        klass, gate = "nonaromatic", "planar"
    else:
        klass, gate = electronic, None
    planarity_decided = (not broken) and (not planar)

    fr = None
    if scope == "ring" and not broken:
        fr = frost(len(atoms), pi)
        want = {"aromatic": "closed", "antiaromatic": "half"}.get(electronic)
        if fr["shell"] != want:
            fail(f"{name}: counter says {electronic} ({pi} pi), Frost circle says {fr['shell']} shell. The models disagree; nothing written.")

    rd_mol = mol(smi)
    flags = [rd_mol.GetAtomWithIdx(i).GetIsAromatic() for i in atoms]
    rd = "aromatic" if all(flags) else ("partly aromatic" if any(flags) else "not aromatic")

    res = {
        "name": name, "smi": smi, "planar": planar, "reason": reason, "scope": scope,
        "atoms": atoms, "per": per, "home": home, "broken": broken, "pi": pi, "n": n,
        "electronic": electronic, "klass": klass, "gate": gate,
        "planarity_decided": planarity_decided, "rd": rd, "frost": fr,
    }
    disagreement(res)
    CACHE[name] = res
    return res


def disagreement(r: dict) -> None:
    klass, rd = r["klass"], r["rd"]
    charged = any(a.GetFormalCharge() != 0 for a in mol(r["smi"]).GetAtoms())
    if klass == "aromatic" and rd == "aromatic":
        return
    if klass == "nonaromatic" and rd == "not aromatic":
        return
    if klass == "antiaromatic" and rd == "not aromatic":
        why = ("RDKit has two classes, aromatic or not. It agrees the ring is not aromatic but cannot say "
               "antiaromatic versus nonaromatic; the antiaromatic call is the counter's alone.")
        tier = "granularity"
    elif klass == "antiaromatic" and rd == "aromatic":
        why = "RDKit flags a 4n ring aromatic; its electron rules for this charged ring differ from the taught count."
        tier = "conflict"
    elif klass == "nonaromatic" and r["planarity_decided"]:
        why = ("RDKit ignores geometry. It counts a 4n + 2 ring and flags it aromatic; the counter rules it out "
               f"on the authored planarity call ({r['reason']}).")
        tier = "conflict"
    elif charged:
        why = "RDKit treats this charged ring by its own electron rules, which differ from the taught count."
        tier = "conflict"
    elif r["scope"] == "system":
        why = "RDKit perceives fused systems ring by ring; the counter counts the whole perimeter."
        tier = "conflict"
    else:
        why = "Unexplained by the rules above. Read the SMILES and both verdicts."
        tier = "conflict"
    DISAGREE[r["name"]] = {"tier": tier, "why": why}


def run_fixtures() -> list[tuple[str, str, str, str]]:
    rows = []
    for name, want in FIXTURES.items():
        got = H(name)
        if got["klass"] != want:
            fail(f"fixture {name}: textbook expects {want}, the counter says {got['klass']} ({got['pi']} pi). Fix the counter, not the fixture.")
        rows.append((name, want, got["klass"], got["rd"]))
    return rows


def cap1(text: str) -> str:
    """Capitalise the first letter only (str.capitalize lowercases the rest)."""
    return text[:1].upper() + text[1:]


def n_text(n: float) -> str:
    return f"n = {int(n)}" if n == int(n) else f"n = {n:g}"


def home_of(name: str, symbol: str, nth: int = 0) -> str:
    """Where the nth ring atom of this element keeps its lone pair(s)."""
    r = H(name)
    m = kekule(r["smi"])
    hits = [i for i in r["atoms"] if m.GetAtomWithIdx(i).GetSymbol() == symbol]
    return r["home"].get(hits[nth], "none")


def hetero_index(name: str, symbol: str, with_h: bool) -> int:
    m = kekule(SPECIES[name][0])
    hits = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == symbol and (a.GetTotalNumHs() > 0) == with_h]
    if len(hits) != 1:
        raise ValueError(f"{name}: expected one {symbol} with_h={with_h}")
    return hits[0]


# ---------------------------------------------------------------------------
# NMR teaching table
# ---------------------------------------------------------------------------

SHIFT_ORDER = ["aromatic", "vinylic", "alkyl", "inner"]  # downfield to upfield
SHIFT_RANGE = {
    "aromatic": "about 6.5 to 8 ppm",
    "vinylic": "about 4.5 to 6.5 ppm",
    "alkyl": "about 0.9 to 1.5 ppm",
    "inner": "below 0 ppm, the far upfield end",
}
# Authored: which H of an annulene point inside, with the reason.
INNER = {"ann18": "Six of the 18 H point into the ring, one for every three carbons, and 12 point out"}


def h_class(name: str, which: str) -> str | None:
    """The table row for one H environment. which: all, inner, outer, vinylic."""
    r = H(name)
    if which == "inner":
        if name not in INNER or r["klass"] != "aromatic":
            return None
        return "inner"
    m = kekule(r["smi"])
    ring = set(r["atoms"])
    found = set()
    for a in m.GetAtoms():
        if a.GetSymbol() != "C" or a.GetTotalNumHs() == 0:
            continue
        in_cc = any(b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtom(a).GetSymbol() == "C" for b in a.GetBonds())
        if a.GetIdx() in ring and r["klass"] == "aromatic":
            cls = "aromatic"
        elif in_cc:
            cls = "vinylic"
        elif all(n.GetSymbol() == "C" and n.GetHybridization() == Chem.HybridizationType.SP3 for n in a.GetNeighbors()) and a.GetHybridization() == Chem.HybridizationType.SP3:
            cls = "alkyl"
        else:
            cls = "outside"
        if which == "vinylic" and cls != "vinylic":
            continue
        found.add(cls)
    if len(found) != 1 or "outside" in found:
        return None
    return found.pop()


def most(envs: dict[str, tuple[str, str]], end: str) -> str | None:
    cls = {o: h_class(*v) for o, v in envs.items()}
    if any(c is None for c in cls.values()):
        fail(f"NMR: an option sits outside the teaching table: {cls}")
        return None
    ranks = {o: SHIFT_ORDER.index(c) for o, c in cls.items()}
    target = min(ranks.values()) if end == "downfield" else max(ranks.values())
    hits = [o for o, k in ranks.items() if k == target]
    return hits[0] if len(hits) == 1 else None


# ---------------------------------------------------------------------------
# Nomenclature
# ---------------------------------------------------------------------------

def relation(smi: str) -> str | None:
    """ortho / meta / para from the ring path between the two substituents."""
    m = mol(smi)
    ring = m.GetRingInfo().AtomRings()
    if len(ring) != 1:
        return None
    ring_set = set(ring[0])
    attach = [i for i in ring[0] if any(n.GetIdx() not in ring_set for n in m.GetAtomWithIdx(i).GetNeighbors())]
    if len(attach) != 2:
        return None
    d = len(Chem.GetShortestPath(m, attach[0], attach[1])) - 1
    return {1: "ortho", 2: "meta", 3: "para"}.get(d)


NAME_CHECKS: list[tuple[str, str, str]] = []


def check_name(smi: str, name: str, where: str) -> None:
    NAME_CHECKS.append((smi, name, where))


def check_names() -> None:
    if not NAME_CHECKS:
        return
    from py2opsin import py2opsin

    parsed = py2opsin([n for _, n, _ in NAME_CHECKS])
    for (smi, name, where), got in zip(NAME_CHECKS, parsed):
        if not got or canon(got) != canon(smi):
            fail(f"{where}: OPSIN reads '{name}' as {got or 'nothing'}, the drawing is {canon(smi)}")


# ---------------------------------------------------------------------------
# Figures (same figure format as Unit 1: bonds, labels, rings, 120 x 84)
# ---------------------------------------------------------------------------

W, H_FIG = 120, 84
EM_DASH = chr(0x2014)
MINUS = "−"


def r1(v: float) -> float:
    return round(v, 1)


def check_bounds(fig: dict, what: str) -> None:
    for b in fig.get("bonds", []):
        for k in ("x1", "x2"):
            if not 0 <= b[k] <= W:
                fail(f"figure {what}: bond {k} {b[k]} outside 0..{W}")
        for k in ("y1", "y2"):
            if not 0 <= b[k] <= H_FIG:
                fail(f"figure {what}: bond {k} {b[k]} outside 0..{H_FIG}")
        if math.hypot(b["x2"] - b["x1"], b["y2"] - b["y1"]) <= 1:
            fail(f"figure {what}: zero length bond")
    for lab in fig.get("labels", []):
        if not 2 <= lab["x"] <= W - 2 or not 6 <= lab["y"] <= H_FIG - 1:
            fail(f"figure {what}: label {lab['t']} at {lab['x']},{lab['y']} too near the edge")
    for r in fig.get("rings", []):
        if r["x"] - r["r"] < 0 or r["x"] + r["r"] > W or r["y"] - r["r"] < 0 or r["y"] + r["r"] > H_FIG:
            fail(f"figure {what}: marker ring outside the viewBox")


def figure(smi: str, marks: list[int] | None = None, numbers: dict[int, str] | None = None, pairs: bool = False,
           h_on: list[int] | None = None, where: dict[int, tuple[float, float]] | None = None) -> dict:
    """
    A skeletal drawing, Unit 1's figure() with two additions inside the same
    format: an H on a RING heteroatom is drawn as its own bond and "H" label
    (pyrrole's N-H is the whole point of a heterocycle question), and with
    `pairs` each heteroatom lone pair is drawn as a two dot text label in the
    widest gap beside the atom. Off-ring heteroatoms are condensed (OH, NH_2).
    """
    base = Chem.Mol(mol(smi))
    Chem.Kekulize(base, clearAromaticFlags=True)
    ring_het = [a.GetIdx() for a in base.GetAtoms() if a.GetSymbol() != "C" and a.IsInRing() and a.GetTotalNumHs() > 0]
    m = Chem.AddHs(base, onlyOnAtoms=tuple(ring_het)) if ring_het else base
    rdDepictor.Compute2DCoords(m)
    conf = m.GetConformer()
    pts = [(conf.GetAtomPosition(i).x, -conf.GetAtomPosition(i).y) for i in range(m.GetNumAtoms())]
    # A charged ring atom is turned to the top of the drawing, so its charge
    # (and a carbanion's lone pair) sits above the ring, where a textbook puts
    # it, instead of under it where a minus reads as an underscore.
    charged = [a.GetIdx() for a in m.GetAtoms() if a.GetFormalCharge() != 0 and a.IsInRing()]
    if charged:
        ring = [a.GetIdx() for a in m.GetAtoms() if a.IsInRing()]
        gx = sum(pts[i][0] for i in ring) / len(ring)
        gy = sum(pts[i][1] for i in ring) / len(ring)
        vx, vy = pts[charged[0]][0] - gx, pts[charged[0]][1] - gy
        turn = -math.pi / 2 - math.atan2(vy, vx)
        c, s = math.cos(turn), math.sin(turn)
        pts = [(gx + (x - gx) * c - (y - gy) * s, gy + (x - gx) * s + (y - gy) * c) for x, y in pts]
    marks = marks or []
    numbers = numbers or {}

    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    span_x = max(xs) - min(xs) or 1.0
    span_y = max(ys) - min(ys) or 1.0
    lengths = [math.dist(pts[b.GetBeginAtomIdx()], pts[b.GetEndAtomIdx()]) for b in m.GetBonds()]
    unit = sum(lengths) / len(lengths)
    scale = min(32.0 / unit, 96.0 / span_x, 58.0 / span_y)
    if numbers:
        # A lettered figure (atom_choice) shrinks the ring a little so its
        # bigger letters fit outside it without touching a bond (round 4 critic:
        # letters about 7 px and run into the lone pair dots).
        scale *= 0.8
    cx = (max(xs) + min(xs)) / 2
    cy = (max(ys) + min(ys)) / 2

    def at(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H_FIG / 2 + 2 + (pts[i][1] - cy) * scale)

    labelled = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() != "C"}
    if where is not None:
        # Hand back where each heavy atom was drawn, for the pi tally table.
        for a in base.GetAtoms():
            x, y = at(a.GetIdx())
            where[a.GetIdx()] = (r1(x), r1(y))
    bonds = []
    for b in m.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        (x1, y1), (x2, y2) = at(i), at(j)
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        ux, uy = dx / length, dy / length
        if i in labelled:
            x1, y1 = x1 + ux * 6, y1 + uy * 6
        if j in labelled:
            x2, y2 = x2 - ux * 6, y2 - uy * 6
        order = int(b.GetBondTypeAsDouble())
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        if order > 1:
            bond["order"] = order
        bonds.append(bond)

    def gap_angle(i: int) -> float:
        x, y = at(i)
        angles = sorted(math.atan2(ny - y, nx - x) for nx, ny in (at(n.GetIdx()) for n in m.GetAtomWithIdx(i).GetNeighbors()))
        if len(angles) == 1:
            return angles[0] + math.pi
        gaps = [((angles[(k + 1) % len(angles)] - angles[k]) % (2 * math.pi) or 2 * math.pi, angles[k]) for k in range(len(angles))]
        width, start = max(gaps)
        return start + width / 2

    def out(i: int, dist: float, theta: float) -> tuple[float, float]:
        x, y = at(i)
        return (x + math.cos(theta) * dist, y + math.sin(theta) * dist)

    labels = []
    for a in m.GetAtoms():
        i = a.GetIdx()
        sym = a.GetSymbol()
        theta = gap_angle(i)
        if i in labelled:
            x, y = at(i)
            t = sym
            explicit_h = sym == "H"
            label = {"x": r1(x), "y": r1(y + 5), "t": t, "size": 13}
            if not explicit_h and not a.IsInRing():
                hs = a.GetTotalNumHs()
                h_part = ("H" if hs else "") + (f"_{hs}" if hs > 1 else "")
                t = sym + h_part
                label["t"] = t
                nbrs = [at(n.GetIdx()) for n in a.GetNeighbors()]
                if h_part and len(nbrs) == 1 and abs(nbrs[0][0] - x) > 3:
                    # A condensed OH or NH2 sits with its heavy atom ON the atom
                    # and the H trailing away from the bond, as a chemist writes
                    # it (HO on a left hand end), so the H never runs into a
                    # neighbouring C=O. 4.5 is half a 13 unit letter.
                    if nbrs[0][0] < x:
                        label.update({"x": r1(x - 4.5), "anchor": "start"})
                    else:
                        label.update({"x": r1(x + 4.5), "anchor": "end", "t": h_part + sym})
            labels.append(label)
        mark = "+" if a.GetFormalCharge() > 0 else MINUS if a.GetFormalCharge() < 0 else None
        if mark is not None:
            # A label's y is its baseline; a minus or plus is centred about 0.3 em
            # above it and a middle dot about 0.35 em, so each is lowered by that
            # much to sit level with the point it is placed at.
            if sym == "C":
                # Ring carbon, turned to the top: charge up and to the right.
                x, y = out(i, 8, theta + 0.55)
            else:
                # Heteroatom with its own label and drawn H: charge straight to its right.
                x, y = at(i)
                x += 10
            labels.append({"x": r1(x), "y": r1(y + 4.5), "t": mark, "size": 15})
            if sym == "C" and a.GetFormalCharge() < 0:
                # A carbanion's lone pair, up and to the left: the pair the count adds.
                x, y = out(i, 8, theta - 0.55)
                labels.append({"x": r1(x), "y": r1(y + 4.9), "t": "··", "size": 14})
            theta += 1.1
        if pairs and sym not in ("C", "H") and a.IsInRing():
            lp = lone_pairs(base.GetAtomWithIdx(i)) if i < base.GetNumAtoms() else 0
            spread = [0.0] if lp == 1 else [-0.75, 0.75] if lp == 2 else []
            for s in spread:
                th = theta + s
                x, y = out(i, 10, th)
                side = abs(math.cos(th)) > 0.7
                labels.append({"x": r1(x), "y": r1(y + (4 if side else 2)), "t": ":" if side else "··", "size": 13})
        if i in numbers:
            # The letter goes further out when this atom carries drawn lone pair
            # dots, so ":B" never reads as part of the N label (round 4 critic).
            has_dots = pairs and sym not in ("C", "H") and a.IsInRing() and i < base.GetNumAtoms() and lone_pairs(base.GetAtomWithIdx(i)) > 0
            dist = 22 if has_dots else 11 if mark is None and i not in labelled else 16
            theta_n = gap_angle(i)
            ring = [r for r in m.GetRingInfo().AtomRings() if i in r]
            if ring:
                # A ring N-H draws its H outside, so the widest gap is inside
                # the ring and the letter landed there, away from its atom
                # (23 Oct audit, 1,4-dihydropyridine). Keep it outside, turned
                # off the exocyclic bond.
                gx = sum(at(k)[0] for k in ring[0]) / len(ring[0])
                gy = sum(at(k)[1] for k in ring[0]) / len(ring[0])
                x0, y0 = at(i)
                outward = math.atan2(y0 - gy, x0 - gx)
                if math.cos(theta_n - outward) < 0:
                    theta_n = outward + 0.9
            x, y = out(i, dist, theta_n)
            labels.append({"x": r1(x), "y": r1(y + 4.5), "t": numbers[i], "size": 13})
    rings = []
    for i in marks:
        x, y = at(i)
        rings.append({"x": r1(x), "y": r1(y), "r": 8.5})
    for i in h_on or []:
        # One explicit H drawn on a carbon (an NMR question is about that H), circled.
        x1, y1 = out(i, 3, gap_angle(i))
        x2, y2 = out(i, 10, gap_angle(i))
        hx, hy = out(i, 15, gap_angle(i))
        bonds.append({"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)})
        labels.append({"x": r1(hx), "y": r1(hy + 4), "t": "H", "size": 11})
        rings.append({"x": r1(hx), "y": r1(hy), "r": 7.5})

    fig: dict = {"bonds": bonds}
    if labels:
        fig["labels"] = labels
    if rings:
        fig["rings"] = rings
    check_bounds(fig, smi)
    return fig


ELECTRONS = {1: "↑", 2: "↑↓"}
FROST_C = (31.0, 44.0)
FROST_R = 29.0


def frost_points(k: int) -> list[tuple[float, float]]:
    """Vertex j of a k-gon drawn point down in the Frost circle. Vertex j sits at the
    energy of level j (alpha + 2 beta cos(2 pi j / k)): j = 0 is the bottom."""
    cx, cy = FROST_C
    return [(cx + FROST_R * math.sin(2 * math.pi * j / k), cy + FROST_R * math.cos(2 * math.pi * j / k)) for j in range(k)]


def frost_figure(k: int, occ: dict[int, int] | None = None) -> dict:
    """
    A Frost circle on the left (the circle is a dashed marker ring, the only
    circle the figure format has, with the k-gon inscribed point down) and its
    energy levels on the right, each bar at EXACTLY the height of its vertex,
    so the picture says what the model says: a vertex's height is its
    orbital's energy, and two vertices at one height are a matched pair, drawn
    side by side. The bars sit beside the circle, not on it, so electrons
    never cross a polygon edge. Electrons are up and down arrows standing
    on a bar, written as arrow characters (see ELECTRONS). The energy axis runs
    up between circle and levels. occ None draws the empty diagram the student
    fills; occ maps level j to 0, 1 or 2 electrons.
    """
    cx, cy = FROST_C
    pts = frost_points(k)
    bonds = []
    for j in range(k):
        (x1, y1), (x2, y2) = pts[j], pts[(j + 1) % k]
        bonds.append({"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)})
    labels: list[dict] = []
    levels: dict[float, list[int]] = {}
    for j, (_, y) in enumerate(pts):
        levels.setdefault(round(y, 3), []).append(j)
    for vy, js in levels.items():
        slots = [97.0] if len(js) == 1 else [85.0, 109.0]
        for x, j in zip(slots, sorted(js)):
            bonds.append({"x1": r1(x - 9), "y1": r1(vy), "x2": r1(x + 9), "y2": r1(vy)})
            e = (occ or {}).get(j, 0)
            if e:
                # Electrons as the textbook's half arrows in type, an up arrow
                # per electron and an up-down pair for two. Drawn arrow bonds
                # have heads too big to tell a pair from a blob at tile size.
                labels.append({"x": r1(x), "y": r1(vy - 2), "t": ELECTRONS[e], "size": 14})
    bonds.append({"x1": 68.0, "y1": 80.0, "x2": 68.0, "y2": 14.0, "arrow": True})
    labels.append({"x": 68.0, "y": 11.0, "t": "E", "size": 11})
    fig = {"bonds": bonds, "labels": labels, "rings": [{"x": cx, "y": cy, "r": FROST_R}]}
    check_bounds(fig, f"frost {k}/{occ}")
    return fig


def frost_fill(k: int, pi: int, hund: bool = True) -> dict[int, int]:
    """Fill k Frost levels with pi electrons from the bottom. hund False pairs up
    inside a degenerate set before spreading (the classic wrong filling)."""
    if hund:
        return frost(k, pi)["occ"]
    groups: dict[float, list[int]] = {}
    for j in range(k):
        groups.setdefault(round(math.cos(2 * math.pi * j / k), 6), []).append(j)
    occ = {j: 0 for j in range(k)}
    left = pi
    for c in sorted(groups, reverse=True):
        for j in groups[c]:
            take = min(2, left)
            occ[j] = take
            left -= take
    return occ


def annulene_figure(name: str, mark_inner: bool = False) -> dict:
    """
    [10] and [18]annulene drawn with their INSIDE hydrogens, because the inner H
    are the whole story (the clash that twists [10]annulene, the shielded NMR
    signal of [18]annulene). The carbon framework is the perimeter of a fused
    arene whose RDKit depiction is regular: naphthalene for [10] (the two fusion
    carbons become the two inner CH, pointing at each other) and coronene for
    [18] (the six carbons that bond to the inner hexagon become the six inner
    CH). Double bonds alternate round the perimeter. Outer H are not drawn
    (skeletal convention).
    """
    host = {"ann10": "c1ccc2ccccc2c1", "ann14": "c1cc2ccc3cccc4ccc(c1)c2c34", "ann18": "c1cc2ccc3ccc4ccc5ccc6ccc1c1c2c3c4c5c61"}[name]
    m = mol(host)
    rdDepictor.Compute2DCoords(m)
    conf = m.GetConformer()
    pts = {a.GetIdx(): (conf.GetAtomPosition(a.GetIdx()).x, -conf.GetAtomPosition(a.GetIdx()).y) for a in m.GetAtoms()}
    if name == "ann10":
        # Stand the two rings on end, so the two inner H face each other side
        # by side ("H H") rather than stacked, where at tile size they merge.
        pts = {i: (y, x) for i, (x, y) in pts.items()}
    ri = m.GetRingInfo()
    if name == "ann10":
        inner_core: set[int] = set()
        fusion = [a.GetIdx() for a in m.GetAtoms() if ri.NumAtomRings(a.GetIdx()) == 2]
        perimeter = set(pts)
        removed = {tuple(sorted(fusion))}
        inner_of = {fusion[0]: fusion[1], fusion[1]: fusion[0]}
    else:
        inner_core = {a.GetIdx() for a in m.GetAtoms() if ri.NumAtomRings(a.GetIdx()) == 3}
        perimeter = set(pts) - inner_core
        removed = set()
        inner_of = {}
        for i in perimeter:
            for n in m.GetAtomWithIdx(i).GetNeighbors():
                if n.GetIdx() in inner_core:
                    inner_of[i] = n.GetIdx()
    edges = [tuple(sorted((b.GetBeginAtomIdx(), b.GetEndAtomIdx()))) for b in m.GetBonds()]
    edges = [e for e in edges if e[0] in perimeter and e[1] in perimeter and e not in removed]
    nbr: dict[int, list[int]] = {i: [] for i in perimeter}
    for a, b in edges:
        nbr[a].append(b)
        nbr[b].append(a)
    if any(len(v) != 2 for v in nbr.values()):
        fail(f"{name}: perimeter is not one cycle")
        return {"bonds": []}
    cycle = [min(perimeter)]
    while len(cycle) < len(perimeter):
        nxt = [n for n in nbr[cycle[-1]] if n not in cycle]
        cycle.append(nxt[0])
    if len(cycle) != {"ann10": 10, "ann14": 14, "ann18": 18}[name]:
        fail(f"{name}: perimeter has {len(cycle)} carbons")
    xs = [pts[i][0] for i in cycle]
    ys = [pts[i][1] for i in cycle]
    unit = 1.0
    scale = min(96.0 / (max(xs) - min(xs)), 72.0 / (max(ys) - min(ys)), 24.0 / unit)
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2

    def at(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H_FIG / 2 + (pts[i][1] - cy) * scale)

    bonds = []
    for k, i in enumerate(cycle):
        j = cycle[(k + 1) % len(cycle)]
        (x1, y1), (x2, y2) = at(i), at(j)
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        if k % 2 == 0:
            bond["order"] = 2
        bonds.append(bond)
    labels, rings = [], []
    reach = 0.26 if name == "ann10" else 0.5
    for i, target in sorted(inner_of.items()):
        (x, y), (tx, ty) = at(i), at(target)
        # [10]: the two inner H point straight at each other and nearly touch,
        # which is the clash. They sit so close to their carbons that a C-H
        # bond line would be too short to see, so the H is placed without one.
        # [18]: each inner H points at the ring's centre, on a drawn bond.
        ux, uy = tx - x, ty - y
        hx, hy = x + ux * reach, y + uy * reach
        if name in ("ann14", "ann18"):
            bonds.append({"x1": r1(x + ux * 0.08), "y1": r1(y + uy * 0.08), "x2": r1(x + ux * (reach - 0.2)), "y2": r1(y + uy * (reach - 0.2))})
        labels.append({"x": r1(hx), "y": r1(hy + 3.5), "t": "H", "size": 10})
        if mark_inner and name in ("ann14", "ann18"):
            rings.append({"x": r1(hx), "y": r1(hy), "r": 6})
    if mark_inner and name == "ann10":
        (x, y), (tx, ty) = at(fusion[0]), at(fusion[1])
        rings.append({"x": r1((x + tx) / 2), "y": r1((y + ty) / 2), "r": 9})
    fig: dict = {"bonds": bonds, "labels": labels}
    if rings:
        fig["rings"] = rings
    check_bounds(fig, name)
    return fig


def fig_of(name: str, **kw) -> dict:
    if name in ("ann10", "ann14", "ann18"):
        return annulene_figure(name, **kw)
    return figure(SPECIES[name][0], **kw)


def named(name: str, caption: str, **kw) -> dict:
    return {"figure": fig_of(name, **kw), "name": caption}


# `large` asks McqVisualCard for the big figure (round 4: both judges asked for
# the molecule to fill the card, not sit as an 80 px thumbnail).
def struct_visual(name: str, caption: str, **kw) -> dict:
    return {"kind": "structure", "figure": fig_of(name, **kw), "name": caption, "large": True}


def pair_visual(a: tuple[str, str], b: tuple[str, str], kw_a: dict | None = None, kw_b: dict | None = None) -> dict:
    return {"kind": "pair", "a": named(*a, **(kw_a or {})), "b": named(*b, **(kw_b or {})), "large": True}


def smi_named(smi: str, caption: str, where: str, check: bool = True) -> dict:
    if check:
        check_name(smi, caption, where)
    return {"figure": figure(smi), "name": caption}


# ---------------------------------------------------------------------------
# Entries
# ---------------------------------------------------------------------------

POOLS: dict[str, list[dict]] = {}
# Entries kept as data for the guide and the section deck, never played (30 Nov 2026, the u2-nomen cut).
NOMEN_CARDS: dict[str, list[dict]] = {}
VISUALS: dict[str, dict] = {}
TILES: dict[str, dict] = {}
SORT_FIGURES: dict[str, dict] = {}
IDS: set[str] = set()
USES: dict[str, list[str]] = {}
CORRECT_INDEX: list[int] = []

CAPS = {"prompt": 90, "brief": 110, "option": 48, "why": 320}
CARD_CAP = 34
ARITHMETIC = ("+", "*", "/", "=")


def lint_copy(where: str, text: str, cap: int | None = None) -> None:
    if cap is not None and len(text) > cap:
        fail(f"{where}: {len(text)} characters, over {cap}: {text}")
    if "?" in text:
        fail(f"{where}: has a question mark")
    if EM_DASH in text:
        fail(f"{where}: has an em dash")
    if text.strip() == "":
        fail(f"{where}: empty")
    for banned in ("you should have", "obviously", "of course", "try again", "you failed"):
        if banned in text.lower():
            fail(f"{where}: banned phrase '{banned}'")


def lint_arith(where: str, text: str) -> None:
    import re

    if re.search(r"[0-9]\s*[+*/=]\s*[0-9]", text) or re.search(r"\b(calculate|compute)\b", text, re.I):
        fail(f"{where}: reads as arithmetic, which the easy MCQ rule bans in a prompt or brief")


def ruling_note(uses: list[str]) -> str:
    hits = [u for u in uses if u in DISAGREE]
    planar = [u for u in uses if H(u)["planarity_decided"]]
    notes = []
    if hits:
        notes.append("NEEDS OWNER RULING: RDKit disagrees with the counter on " + ", ".join(hits) + " (scripts/u2_pools_report.md)")
    if planar:
        notes.append("planarity authored for " + ", ".join(planar))
    return (" " + "; ".join(notes) + ".") if notes else ""


def prov(what: str, page: str, uses: list[str]) -> str:
    return f"{SCRIPT}: {what}. {page}.{ruling_note(uses)}"


def mcq(node: str, id: str, prompt: str, options: list[tuple[str, str, str]], derived: str | None,
        correct: str, explanation: str, provenance: str, visual: dict, uses: list[str],
        tiles: dict | None = None, brief: str | None = None, level: int | tuple[int, ...] = 1,
        concepts: tuple[str, ...] = ("aromaticity",)) -> None:
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_arith(f"{id} prompt", prompt)
    if brief is not None:
        lint_copy(f"{id} brief", brief, CAPS["brief"])
        lint_arith(f"{id} brief", brief)
    for o, t, w in options:
        lint_copy(f"{id} option {o}", t, CAPS["option"])
        lint_copy(f"{id} why {o}", w, CAPS["why"])
    lint_copy(f"{id} explanation", explanation)
    if not 3 <= len(options) <= 4:
        fail(f"{id}: {len(options)} options")
    if derived is None:
        fail(f"{id}: the script could not derive an answer")
    elif derived != correct:
        fail(f"{id}: authored answer {correct}, derived answer {derived}")
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    if visual is None:
        fail(f"{id}: every pool MCQ carries a question drawing")
    ids = [o for o, _, _ in options]
    if correct in ids:
        CORRECT_INDEX.append(ids.index(correct))
    beat = {"kind": "mcq", "id": id, "node": node, "conceptIds": list(concepts), "levels": list(level) if isinstance(level, tuple) else [level], "prompt": prompt}
    if brief is not None:
        beat["brief"] = brief
    beat["correctOptionId"] = correct
    beat["options"] = [{"id": o, "text": t, "why": w} for o, t, w in options]
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "mcq", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    USES[id] = uses
    VISUALS[id] = visual
    if tiles is not None:
        if set(tiles) != set(ids):
            fail(f"{id}: tiles {sorted(tiles)} do not match options")
        # A question drawing with the same skeleton as exactly one option tile
        # points at that option. (Tiles that all share the skeleton, a pick the
        # circled atom question, point at none of them.)
        q_figs = [visual["figure"]] if visual.get("kind") == "structure" else [visual["a"]["figure"], visual["b"]["figure"]] if visual.get("kind") == "pair" else []
        for qf in q_figs:
            same = [o for o, t in tiles.items() if t["figure"]["bonds"] == qf.get("bonds")]
            if len(same) == 1:
                fail(f"{id}: the question drawing is option {same[0]}'s molecule, so the stem points at it")
        TILES[id] = tiles


CLASS_RANK = {"aromatic": 0, "nonaromatic": 1, "antiaromatic": 2}

# A level 2 item (23 Oct audit, section 6). Rung 2 only: since audit top-25 #1
# (4d0d650) a lesson's recognise step plays every question at its own declared
# rung, L1 then L2, so a level 2 item reaches the student in the lesson, is
# graded as level 2, leads a pace +1 run and stays out of a pace -1 run.
# (It was (1, 2) before #1 landed, which declaredLevel read as level 1.)
L2 = (2,)


def ladder(node: str, id: str, species: list[tuple[str, str, str, str]], key: str, prompt: str, brief: str,
           criterion: str, track: tuple[str, str], problem_prompt: str, solution: tuple[str, str, str],
           distractors: list[tuple[str, list[str], str, tuple[str, str, str]]], explanation: str,
           provenance: str, concepts: tuple[str, ...], difficulty: int = 1100) -> None:
    """
    One sort ladder. species: (card id, label, species name, why), authored
    most-first. `key` names what is ranked: "self" ranks the species by its
    own class, "base" ranks acids by their conjugate base's class (the base is
    the species' partner in BASE_OF). Every step must drop one class.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    ranks = []
    for cid, _, name, _ in species:
        judged = BASE_OF[name] if key == "base" else name
        ranks.append(CLASS_RANK[H(judged)["klass"]])
    if ranks != sorted(ranks) or len(set(ranks)) != len(ranks):
        fail(f"{id}: ladder order is not derivable from the class model: {list(zip([s[0] for s in species], ranks))}")
    order = [c for c, _, _, _ in species]
    for did, dorder, cause, _ in distractors:
        if sorted(dorder) != sorted(order):
            fail(f"{id}: distractor {did} is not a permutation")
        if dorder == order:
            fail(f"{id}: distractor {did} is the right answer")
    for cid, label, _, why in species:
        lint_copy(f"{id} card {cid}", label, CARD_CAP)
        lint_copy(f"{id} why {cid}", why, CAPS["why"])
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for part in solution:
        lint_copy(f"{id} solution", part)
    for did, _, _, e in distractors:
        for part in e:
            lint_copy(f"{id} distractor {did}", part)
    POOLS.setdefault(node, []).append({
        "__ladder__": True,
        "id": id,
        "node": node,
        "problemId": "u2-" + id,
        "topic": "aromaticity",
        "difficulty": difficulty,
        "problemPrompt": problem_prompt,
        "criterionText": track[0].lower(),
        "items": [{"id": c, "text": label} for c, label, _, _ in species],
        "order": order,
        "solution": {"whatHappened": solution[0], "why": solution[1], "lookAt": solution[2]},
        "distractors": [
            {"id": did, "cause": cause, "order": dorder, "explanation": {"whatHappened": e[0], "why": e[1], "lookAt": e[2]}}
            for did, dorder, cause, e in distractors
        ],
        "beat": {
            "conceptIds": list(concepts),
            "prompt": prompt,
            "brief": brief,
            "criterion": criterion,
            "direction": "descending",
            "notes": {c: why for c, _, _, why in species},
        },
        "trackEnds": {"first": track[0], "last": track[1]},
        "meanings": [
            {"id": did, "cause": "order_fully_reversed" if cause == "ordering_is_reversed" else "order_adjacent_pair_swapped"}
            for did, _, cause, _ in distractors
        ],
        "explanation": explanation,
        "provenance": provenance,
    })
    # A "base" ladder is decided by the conjugate bases, so they are what the
    # report must trace back to this item, as well as the acids on the cards.
    USES[id] = [s[2] for s in species] + ([BASE_OF[s[2]] for s in species] if key == "base" else [])
    SORT_FIGURES[id] = {c: named(name, label) for c, label, name, _ in species}


def match(node: str, id: str, prompt: str, brief: str, pairs: list[tuple[str, str, str, str, str | None]],
          explanation: str, provenance: str, uses: list[str], concepts: tuple[str, ...] = ("aromaticity",)) -> None:
    """
    One match board. pairs: (pair id, left card, right card, why, derived
    right card or None when the right card is not a derived claim). The
    authored right card must equal the derived one.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    rights = [p[2] for p in pairs]
    if len(set(rights)) != len(rights):
        fail(f"{id}: two pairs share a right hand card, so the board has two answers")
    for pid, left, right, why, derived in pairs:
        lint_copy(f"{id} left {pid}", left, CARD_CAP)
        lint_copy(f"{id} right {pid}", right, CARD_CAP)
        lint_copy(f"{id} why {pid}", why, CAPS["why"])
        if derived is None or derived != right:
            fail(f"{id}: pair {pid} authored '{right}', derived '{derived}'")
    beat = {
        "kind": "match",
        "id": id,
        "node": node,
        "conceptIds": list(concepts),
        "levels": [1, 2],
        "presentation": "columns",
        "prompt": prompt,
        "brief": brief,
        "pairs": [{"id": pid, "left": left, "right": right, "why": why} for pid, left, right, why, _ in pairs],
    }
    POOLS.setdefault(node, []).append({"__match__": True, "beat": beat, "explanation": explanation, "provenance": provenance})
    USES[id] = uses


# ---------------------------------------------------------------------------
# Shared copy builders (every number in them comes from the counter)
# ---------------------------------------------------------------------------

def class_options(name: str, whys: dict[str, str], order: tuple[str, ...] = ("aromatic", "antiaromatic", "nonaromatic")) -> list[tuple[str, str, str]]:
    text = {"aromatic": "Aromatic", "antiaromatic": "Antiaromatic", "nonaromatic": "Nonaromatic"}
    return [(k, text[k], whys[k]) for k in order]


def pi_of(name: str) -> int:
    p = H(name)["pi"]
    if p is None:
        raise ValueError(f"{name} has no continuous p system")
    return p


def nn(name: str) -> str:
    return n_text(H(name)["n"])


CLASS_CARD = {
    "aromatic": lambda r: "Aromatic",
    "antiaromatic": lambda r: "Antiaromatic",
    "nonaromatic": lambda r: "Nonaromatic, not flat" if r["gate"] == "planar" else "Nonaromatic, sp3 atom",
}


def class_card(name: str) -> str:
    r = H(name)
    return CLASS_CARD[r["klass"]](r)


HOME_TEXT = {
    "sp2": "sp2 orbital, in the ring plane",
    "p": "p orbital, in the pi system",
    "p+sp2": "One pair in p, one in the plane",
    "sp3": "sp3, no pi system to join",
    "p, conjugated, loop broken": "p, beside a C=C, ring loop broken",
}

LETTERS = "ABCD"
ATOM_LETTERS = "abcd"

# Labels only: an acid C-H losing H+ to leave a carbanion. It names no option.
ACID_SCHEME = {
    "bonds": [{"x1": 40.0, "y1": 42.0, "x2": 74.0, "y2": 42.0, "arrow": True}],
    "labels": [
        {"x": 22.0, "y": 47.0, "t": "C-H", "size": 15},
        {"x": 57.0, "y": 33.0, "t": "lose H+", "size": 10},
        {"x": 92.0, "y": 47.0, "t": "C:", "size": 15},
        {"x": 102.0, "y": 39.0, "t": "\u2212", "size": 14},
        {"x": 22.0, "y": 70.0, "t": "acid", "size": 10},
        {"x": 94.0, "y": 70.0, "t": "base", "size": 10},
    ],
}


def frost_mcq(node: str, id: str, name: str, k: int, ring_word: str, prompt: str, kinds: list[str], correct: str,
              explanation: str, page: str, brief: str, level: int = 1) -> None:
    """
    Fill the Frost circle. The question draws the EMPTY circle; the options are
    three drawn fillings, so the student picks the filling they would make
    rather than reading a pre-filled diagram. kinds name the fillings in option
    order: "right" (the Frost model's own filling), "paired" (pairs up inside a
    matched set while its twin is empty), "less" / "more" (two electrons short
    or over). The key is the option whose drawn filling equals frost().
    """
    pi = pi_of(name)
    r = H(name)
    fills = {
        "right": frost_fill(k, pi),
        "paired": frost_fill(k, pi, hund=False),
        "less": frost_fill(k, pi - 2),
        "more": frost_fill(k, pi + 2),
    }
    shell = {"closed": "every occupied level is full. That closed shell is what makes the ring aromatic",
             "half": "a matched pair is left half full, which is the antiaromatic case"}[r["frost"]["shell"]]
    whys = {
        "right": f"The {pi} pi electrons fill from the bottom, one per level across a matched pair before any pairing. Then {shell}.",
        "paired": "This fills one level of a matched pair with two electrons and leaves its twin empty. Matched levels take one electron each first.",
        "less": f"This holds {pi - 2} electrons, but {ring_word} has {pi} pi electrons.",
        "more": f"This holds {pi + 2} electrons, but {ring_word} has {pi} pi electrons.",
    }
    options, tiles = [], {}
    for letter, kind in zip(LETTERS, kinds):
        if kind == "paired" and fills["paired"] == fills["right"]:
            fail(f"{id}: the paired filling equals the right one for {k}/{pi}")
        options.append((letter.lower(), f"Filling {letter}", whys[kind]))
        tiles[letter.lower()] = {"figure": frost_figure(k, fills[kind]), "name": f"filling {letter}"}
    want = frost(k, pi)["occ"]
    hits = [letter.lower() for letter, kind in zip(LETTERS, kinds) if fills[kind] == want]
    mcq(
        node, id, prompt, options, hits[0] if len(hits) == 1 else None, correct, explanation,
        prov(f"Frost circle levels alpha + 2 beta cos(2 pi j / {k}), filled with the counter's {pi} electrons", page, [name]),
        {"kind": "structure", "figure": frost_figure(k), "name": f"Frost circle for a {k} ring, empty"},
        [name], tiles=tiles, brief=brief, level=level,
    )


# Labels only: a C-Br losing bromide to leave a carbocation. It names no option.
ION_SCHEME = {
    "bonds": [{"x1": 40.0, "y1": 42.0, "x2": 74.0, "y2": 42.0, "arrow": True}],
    "labels": [
        {"x": 22.0, "y": 47.0, "t": "C-Br", "size": 15},
        {"x": 57.0, "y": 33.0, "t": "lose Br" + MINUS, "size": 10},
        {"x": 92.0, "y": 47.0, "t": "C", "size": 15},
        {"x": 101.0, "y": 39.0, "t": "+", "size": 14},
        {"x": 22.0, "y": 70.0, "t": "bromide", "size": 10},
        {"x": 94.0, "y": 70.0, "t": "cation", "size": 10},
    ],
}

SECTORS = ["right", "upper right", "top", "upper left", "left", "lower left", "bottom", "lower right"]


def atom_place(name: str, i: int) -> str:
    """Where atom i sits in this species' drawing, as a word a screen reader can
    say ("upper left"), read off figure()'s own coordinates. It names a place,
    never a property, so it cannot give the answer away."""
    where: dict[int, tuple[float, float]] = {}
    figure(SPECIES[name][0], where=where)
    ring = H(name)["atoms"]
    gx = sum(where[a][0] for a in ring) / len(ring)
    gy = sum(where[a][1] for a in ring) / len(ring)
    deg = math.degrees(math.atan2(-(where[i][1] - gy), where[i][0] - gx)) % 360
    return SECTORS[int(((deg + 22.5) % 360) // 45)]


def atom_choice(name: str, caption: str, atoms: dict[str, int], why, **kw) -> tuple[list[tuple[str, str, str]], dict]:
    """
    Pick the atom on ONE drawing: the molecule is drawn once, large, with each
    offered ring atom lettered beside it, and the options name the letter and
    place ("Atom B, upper left") so they read without the picture too. Round 4
    replaced four copies of the molecule, one circle each, after the critic and
    both judges asked for the student to work on the single molecule. Every
    option's reason comes from why(i), which reads the counter's per atom
    result, so no reason is typed against an atom it does not fit.
    """
    options = []
    places = {o: atom_place(name, i) for o, i in atoms.items()}
    if len(set(places.values())) != len(places):
        fail(f"{name}: two offered atoms share the place word {places}")
    letters = {}
    # Lower case on purpose (23 Oct audit): on a skeletal drawing a capital C
    # beside a ring atom reads as a carbon label, and "Atom C" as "the carbon".
    for letter, (o, i) in zip(ATOM_LETTERS, atoms.items()):
        options.append((o, f"Atom {letter}, {places[o]}", why(i)))
        letters[i] = letter
    return options, struct_visual(name, caption, numbers=letters, **kw)


def charge_carbons(name: str) -> int:
    """How many carbons carry the charge across the resonance forms (RDKit
    ResonanceMolSupplier). Used only on nonaromatic ions, where the supplier
    enumerates every form; on aromatic rings it can stop early."""
    m = mol(SPECIES[name][0])
    sup = Chem.ResonanceMolSupplier(m, Chem.KEKULE_ALL)
    return len({a.GetIdx() for form in sup for a in form.GetAtoms() if a.GetFormalCharge() != 0})


NUM_WORD = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven"}

OPSIN: dict[str, str | None] = {}


def opsin_prefetch(names: list[str]) -> None:
    """Parse every name once with OPSIN (one Java start), canonicalised by RDKit."""
    from py2opsin import py2opsin

    todo = [n for n in dict.fromkeys(names) if n not in OPSIN]
    if not todo:
        return
    for n, got in zip(todo, py2opsin(todo)):
        OPSIN[n] = canon(got) if got else None


def opsin(name: str) -> str | None:
    if name not in OPSIN:
        opsin_prefetch([name])
    return OPSIN[name]


def key_by_name(drawn: str, names: dict[str, str]) -> str | None:
    """Name this compound: the key is the option whose NAME, parsed by OPSIN, is the drawn structure."""
    hits = [o for o, n in names.items() if opsin(n) == canon(drawn)]
    return hits[0] if len(hits) == 1 else None


def key_by_structure(target: str, smiles: dict[str, str]) -> str | None:
    """Pick X: the key is the drawn option whose structure is what OPSIN makes of the name X."""
    want = opsin(target)
    hits = [o for o, smi in smiles.items() if want is not None and canon(smi) == want]
    return hits[0] if len(hits) == 1 else None


# conjugate base of each acid used on the acidity cards
BASE_OF = {"cyclopentadiene": "cp_anion", "chd13": "c6_anion", "cyclopropene": "c3_anion", "cycloheptatriene": "c7_anion"}


# ---------------------------------------------------------------------------
# u2-huckel (lesson): 3 meet questions at L0, then rung 1, then two at rung 2
# ---------------------------------------------------------------------------

def node_huckel() -> None:
    node = "u2-huckel"
    chd = H("chd13")
    gate_opt = {"porbital": "porb", "planar": "flat"}.get(chd["gate"])
    mcq(
        node, "u2-huckel-meet-gate",
        "Benzene passes all four tests, and cyclohexa-1,3-diene fails one. Spot it.",
        [
            ("cyclic", "Being cyclic", "Being rings, both pass the first test. The difference is further down the checklist."),
            ("porb", "A p orbital on every ring atom", "The two circled CH2 carbons are sp3. With no p orbital on them, the pi system breaks there. The ring stops before planarity or counting even matter."),
            ("pibond", "Having pi bonds at all", "It does have pi electrons, in its two C=C bonds. The trouble is they cannot run all the way round the ring."),
        ],
        gate_opt, "porb",
        "Run the four tests in order. The ring must be cyclic and have a p orbital on every ring atom. It must be planar, and it must hold 4n + 2 pi electrons. One sp3 carbon breaks the loop, so the ring is nonaromatic.",
        prov("Huckel counter: the two CH2 carbons offer no p orbital, first failed gate", OS_15_3, ["chd13", "benzene"]),
        pair_visual(("benzene", "benzene"), ("chd13", "cyclohexa-1,3-diene"), kw_b={"marks": chd["broken"]}),
        ["chd13", "benzene"],
        brief="Cyclic, a p orbital on every ring atom, flat, then 4n + 2 pi electrons. Watch the circled carbons.",
        level=0,
    )
    b = pi_of("benzene")
    mcq(
        node, "u2-huckel-meet-count",
        "Count benzene's pi electrons.",
        [
            ("four", "4 pi electrons", "That counts only two of the three C=C bonds. Every ring carbon sits in one pi bond, with 2 electrons in each pi bond."),
            ("six", f"{b} pi electrons", f"Three C=C bonds, 2 electrons each, gives {b}. With 1 from each ring carbon, the count also equals the number of carbons."),
            ("twelve", "12 pi electrons", "Twelve counts the C-H bonds too, but those are sigma bonds, and only electrons in p orbitals count."),
        ],
        "six" if b == 6 else None, "six",
        f"Benzene has {b} pi electrons, which fits 4n + 2 with {nn('benzene')}. Each carbon gives one electron from its p orbital.",
        prov("Huckel counter: 1 electron per ring pi bond atom", OS_15_3, ["benzene"]),
        struct_visual("benzene", "benzene: one p orbital per carbon"),
        ["benzene"],
        brief="Each ring carbon in a C=C gives 1 electron from its p orbital.",
        level=0,
    )
    # 23 Oct audit #7: Frost circles were graded three times and never taught.
    # A worked first meeting on benzene, then the simplest graded one
    # (cyclobutadiene, moved here from u2-annulene) before the 5 and 7 rings
    # of u2-charged, which the map plays next.
    groups = sorted({round(math.cos(2 * math.pi * j / 6), 6) for j in range(6)}, reverse=True)
    sizes = [sum(1 for j in range(6) if round(math.cos(2 * math.pi * j / 6), 6) == c) for c in groups]
    if sizes != [1, 2, 2, 1]:
        fail(f"benzene Frost levels {sizes}, the meet copy says 1, 2, 2, 1")
    if H("benzene")["frost"]["shell"] != "closed":
        fail("benzene Frost circle is not a closed shell")
    frost_mcq(
        node, "u2-huckel-meet-frost", "benzene", 6, "benzene",
        "Benzene's Frost circle is a hexagon point down, one level per corner. Pick its filling.",
        ["less", "right", "more"], "b",
        f"Worked example. Draw the ring point down inside a circle. Each corner is one pi level, and corners at the same height are a matched (degenerate) pair. Benzene's six levels run 1 low, 2 matched, 2 matched, 1 high. Its {b} pi electrons fill the bottom level and the first pair. Every filled level is full, a closed shell, so benzene is aromatic.",
        OS_15_3,
        f"Corners at the same height are a matched (degenerate) pair. Fill its {b} pi electrons from the bottom.",
        level=0,
    )
    cbd = H("cyclobutadiene")
    mcq(
        node, "u2-huckel-cbd",
        "Cyclobutadiene is cyclic, flat, with a p orbital on every carbon. Classify it.",
        class_options("cyclobutadiene", {
            "aromatic": "Passing the first three tests only opens the gate. The count decides. Here 4 pi electrons is 4n, not 4n + 2.",
            "antiaromatic": f"It passes the gate, then the count lands on {cbd['pi']}, which is 4n. A flat ring with a 4n count is worse off than an open chain, which is what antiaromatic means.",
            "nonaromatic": "Nonaromatic is for a ring that fails the gate, with an sp3 atom or a bent ring. This one passes all three, so the count gets its say.",
        }, ("antiaromatic", "aromatic", "nonaromatic")),
        cbd["klass"], "antiaromatic",
        f"Cyclobutadiene passes the gate and has {cbd['pi']} pi electrons, so {nn('cyclobutadiene')}, not a whole number. A flat ring with 4n pi electrons is antiaromatic.",
        prov("Huckel counter: 4 pi, planar authored; Frost circle leaves a half-filled pair", OS_15_3, ["cyclobutadiene"]),
        struct_visual("cyclobutadiene", "cyclobutadiene"),
        ["cyclobutadiene"],
    )
    nap = pi_of("naphthalene")
    mcq(
        node, "u2-huckel-naph",
        "Count the pi electrons in naphthalene, both rings together.",
        [
            ("six", "6 pi electrons", "That counts one ring as if it stood alone. The fused system shares two carbons. Count every carbon once."),
            ("twelve", "12 pi electrons", "Twelve is 6 plus 6, which counts the two shared carbons twice. With one p orbital, each carbon gives 1 electron, once."),
            ("ten", f"{nap} pi electrons", f"Count the carbons. Ten of them, in five C=C bonds, give {nap} electrons, which fits 4n + 2 with {nn('naphthalene')}. The fused system is aromatic."),
        ],
        "ten" if nap == 10 else None, "ten",
        f"Naphthalene has {nap} pi electrons over its ten carbons. Take 2 off and divide by 4 to get {nn('naphthalene')}. A whole number passes, so naphthalene is aromatic.",
        prov("Huckel counter over the whole fused system", OS_15_3, ["naphthalene"]),
        struct_visual("naphthalene", "naphthalene"),
        ["naphthalene"],
    )
    cot = H("cot")
    mcq(
        node, "u2-huckel-n-cot",
        "Cyclooctatetraene has 8 pi electrons. Work out n in 4n + 2.",
        [
            ("two", "n = 2", "n = 2 works for 4n, the antiaromatic test, because 4 times 2 is 8. The question asks for n in 4n + 2, where 4 times 2 plus 2 is 10."),
            ("frac", n_text(cot['n']), f"Take 2 off and divide by 4 to get {n_text(cot['n'])}. A non whole n means 8 does not fit 4n + 2. This ring cannot be aromatic."),
            ("eight", "n = 8", "Eight is the electron count. To get n, take 2 off and divide by 4."),
        ],
        "frac" if cot["n"] != int(cot["n"]) else None, "frac",
        f"n = (8 - 2) / 4 = {cot['n']:g}. That n is not a whole number, so the count fails. COT also bends into a tub, so it ends up nonaromatic instead of antiaromatic.",
        prov("Huckel counter: 8 pi, n not a whole number; planarity authored (tub)", OS_15_3, ["cot"]),
        struct_visual("cot", "cyclooctatetraene, drawn flat"),
        ["cot"],
        brief="Take 2 off the count and divide by 4. A whole number passes.",
    )
    frost_mcq(
        node, "u2-huckel-frost-cbd", "cyclobutadiene", 4, "cyclobutadiene",
        "Fill the Frost circle for cyclobutadiene.",
        ["paired", "right", "more"], "b",
        "The four pi electrons go two in the bottom level, then one in each level of the matched pair. A half full matched pair is the Frost picture of antiaromatic, so it agrees with the count.",
        OS_15_3,
        "Count its pi electrons, then fill from the bottom. Matched levels take one each first.",
    )
    # Level 2 (23 Oct audit, section 6): a third fused ring, and a fused 4n system.
    ant = H("anthracene")
    ant_c = sum(1 for a in mol(SPECIES["anthracene"][0]).GetAtoms() if a.GetSymbol() == "C")
    if ant_c != 14:
        fail(f"anthracene: {ant_c} carbons, the copy says fourteen")
    ant_opts = [
        ("eighteen", "18 pi electrons, n = 4", "Eighteen treats each ring as its own benzene, 6 apiece, which counts the four shared carbons twice. Each carbon has one p orbital and gives 1, once."),
        ("fourteen", f"{ant['pi']} pi electrons, {n_text(ant['n'])}", f"Fourteen carbons, each in one C=C, each giving 1, makes {ant['pi']}. Take 2 off and divide by 4 to get {n_text(ant['n'])}, a whole number. The fused system is aromatic."),
        ("ten", "10 pi electrons, n = 2", "Ten is naphthalene's count, for two rings. Anthracene adds a third ring with four more carbons."),
        ("twelve", "12 pi electrons, n = 2.5", "Twelve is one C=C bond short. Each carbon sits in one C=C, so every carbon counts once."),
    ]
    ant_want = f"{ant['pi']} pi electrons, {n_text(ant['n'])}"
    ant_hits = [o for o, t, _ in ant_opts if t == ant_want]
    mcq(
        node, "u2-huckel-anthracene",
        "Anthracene has three fused rings. Count its pi electrons, then find n in 4n + 2.",
        ant_opts,
        ant_hits[0] if len(ant_hits) == 1 else None, "fourteen",
        f"Anthracene's fourteen carbons give {ant['pi']} pi electrons, and {n_text(ant['n'])} is a whole number, so the whole fused system is aromatic, like naphthalene.",
        prov("Huckel counter over the whole fused system", OS_15_3, ["anthracene"]),
        struct_visual("anthracene", "anthracene"),
        ["anthracene"],
        brief="Count every carbon once, the shared ones included, as for naphthalene.",
        level=L2,
    )
    pen = H("pentalene")
    mcq(
        node, "u2-huckel-pentalene",
        "Pentalene is two fused five rings, taken as flat. Classify it.",
        class_options("pentalene", {
            "aromatic": f"With a p orbital on every carbon and flat rings, the gate passes. But the count is {pi_of('pentalene')}, which is 4n, not 4n + 2.",
            "antiaromatic": f"Eight carbons in four C=C bonds put {pi_of('pentalene')} pi electrons round the outside. It is flat and cyclic with a p orbital everywhere. With a 4n count on top, it is antiaromatic.",
            "nonaromatic": "Nonaromatic needs a failed gate, which is an sp3 atom or a bent ring. Every pentalene carbon is sp2. The question also takes it as flat.",
        }, ("aromatic", "nonaromatic", "antiaromatic")),
        pen["klass"], "antiaromatic",
        f"Count a fused system round the whole outside, as for naphthalene. Pentalene has {pi_of('pentalene')} pi electrons, which is 4n, on a flat system, so it is antiaromatic.",
        prov("Huckel counter over the whole fused system; planarity authored (taken as flat)", OS_15_3, ["pentalene"]),
        struct_visual("pentalene", "pentalene"),
        ["pentalene"],
        brief="Count every carbon once, as for naphthalene. Then decide 4n + 2 or 4n.",
        level=L2,
    )


# ---------------------------------------------------------------------------
# u2-annulene (lesson since round 4: 2 meet at L0, then the rest)
# ---------------------------------------------------------------------------

def node_annulene() -> None:
    node = "u2-annulene"
    bz, cot, a10, a18, az = H("benzene"), H("cot"), H("ann10"), H("ann18"), H("azulene")

    # Round 4: a lesson now, so two L0 worked examples open it (the meet step).
    a18_pi = pi_of("ann18")
    mcq(
        node, "u2-ann-meet-size",
        "Benzene is [6]annulene. Count [18]annulene's pi electrons.",
        [
            ("nine", "9 pi electrons", "Nine is the number of C=C bonds. Each C=C bond holds 2 pi electrons."),
            ("eighteen", f"{a18_pi} pi electrons", f"Eighteen carbons each sit in one C=C bond and give 1 electron apiece. That makes {a18_pi}, which fits 4n + 2 with {nn('ann18')}."),
            ("thirtysix", "36 pi electrons", "That gives each carbon 2, but a C=C carbon gives only 1, with its partner giving the other."),
        ],
        "eighteen" if a18_pi == 18 else None, "eighteen",
        f"Worked example. An annulene alternates C=C all the way round, so its pi count is its ring size. [18]Annulene has {a18_pi}, which gives {nn('ann18')}.",
        prov("Huckel counter: 1 electron per ring pi bond atom", OS_15_3, ["ann18"]),
        struct_visual("ann18", "[18]annulene"),
        ["ann18"],
        # 23 Oct audit #22: the bracket number is named in words, so the letter n
        # keeps one meaning in this unit, the n of 4n + 2.
        brief="The number in brackets is the ring size. Each ring carbon in a C=C gives 1 pi electron.",
        level=0,
    )
    flat_cot = {"aromatic": "aromatic", "antiaromatic": "antiaromatic"}.get(cot["electronic"])
    mcq(
        node, "u2-ann-meet-flat",
        "Suppose cyclooctatetraene stayed flat. Classify it with its 8 pi electrons.",
        [
            ("antiaromatic", "Antiaromatic", f"The ring would be flat and cyclic with a p orbital everywhere, and 8 is 4n ({nn('cot')} in 4n + 2 is not whole). A flat ring with a 4n count is antiaromatic. A ring avoids that if it can."),
            ("aromatic", "Aromatic", "Aromatic needs a 4n + 2 count, which means 2, 6, 10 or 14. Eight is not on that list."),
            ("nonaromatic", "Nonaromatic", "Nonaromatic needs a failed gate. A flat ring with a p orbital on every carbon passes the gate. From there the count decides."),
        ],
        flat_cot, "antiaromatic",
        "Worked example. If it were flat, COT would be antiaromatic, which costs energy. So it does not stay flat. It folds into a tub.",
        prov("Huckel counter: 8 pi is 4n, the class if flat; the tub is authored", OS_15_3, ["cot"]),
        struct_visual("cot", "cyclooctatetraene, drawn flat"),
        ["cot"],
        brief="Run the count as if the ring were flat. A 4n count on a flat ring is the bad case.",
        level=0,
    )

    cpd = H("cyclopentadiene")
    cpd_atoms = {"a": 0, "b": 3, "c": 2, "d": 4}
    gate_hits = [o for o, i in cpd_atoms.items() if i in cpd["broken"]]

    def cpd_why(i: int) -> str:
        if cpd["per"][i] is None:
            return "This is the CH2. It is sp3, with four single bonds and no p orbital. The loop has a gap here, so the ring is nonaromatic."
        return "Sitting in a C=C bond, this carbon is sp2 with a p orbital. The loop runs through it."

    cpd_options, cpd_visual = atom_choice("cyclopentadiene", "cyclopenta-1,3-diene", cpd_atoms, cpd_why)
    mcq(
        node, "u2-ann-cpd-gate",
        "One lettered atom breaks cyclopenta-1,3-diene's p orbital loop. Point to it.",
        cpd_options,
        gate_hits[0] if len(gate_hits) == 1 else None, "c",
        "Every ring atom needs a p orbital, so go round the ring atom by atom. One sp3 CH2 is enough to make the ring nonaromatic before you ever reach the count.",
        prov("Huckel counter: the atom with no p orbital is the first failed gate", OS_15_3, ["cyclopentadiene"]),
        cpd_visual,
        ["cyclopentadiene"],
        brief="Go round the ring one atom at a time. For each, ask whether it has a p orbital.",
    )
    mcq(
        node, "u2-ann-cot",
        "Classify cyclooctatetraene in its real shape, a tub.",
        class_options("cot", {
            "aromatic": "Eight pi electrons is 4n. It could never be aromatic, flat or bent.",
            "antiaromatic": "If it were flat, 8 pi electrons would make it antiaromatic. It does not stay flat. It folds into a tub and escapes.",
            "nonaromatic": f"By breaking the side by side overlap of the p orbitals, the tub fails the planarity test. Failing the gate means nonaromatic. The ring folds because a flat octagon needs 135 degree angles.",
        }, ("antiaromatic", "nonaromatic", "aromatic")),
        cot["klass"], "nonaromatic",
        "COT would be antiaromatic if flat, so it bends into a tub. Its C=C bonds then act like separate alkenes, and the ring is nonaromatic.",
        prov("Huckel counter: 8 pi; planarity authored (tub) decides nonaromatic over antiaromatic", OS_15_3, ["cot"]),
        struct_visual("cot", "cyclooctatetraene"),
        ["cot"],
        brief="A flat octagon needs 135 degree angles. Its sp2 carbons want 120.",
    )
    mcq(
        node, "u2-ann-10",
        "[10]Annulene has 10 pi electrons and still fails a test. Name the test.",
        [
            ("count", "The 4n + 2 count", f"Ten fits, with {nn('ann10')}, a whole number. The count is fine. The trouble is earlier in the checklist."),
            ("porb", "A p orbital on every carbon", "Because every carbon sits in a C=C, every carbon has a p orbital."),
            ("flat", "Being flat", "If the ring were flat, two H atoms inside it would sit on top of each other. The ring twists to avoid that clash. A twisted ring fails the planarity test."),
        ],
        {"planar": "flat", "porbital": "porb"}.get(a10["gate"]), "flat",
        "[10]Annulene has the right count but cannot lie flat because of its inner H atoms, so it is nonaromatic.",
        prov("Huckel counter: 10 pi, n = 2; planarity authored (inner H clash) decides nonaromatic", OS_15_3, ["ann10"]),
        struct_visual("ann10", "[10]annulene, drawn flat"),
        ["ann10"],
        level=L2,
    )
    mcq(
        node, "u2-ann-18",
        "Classify [18]annulene.",
        class_options("ann18", {
            "aromatic": f"The ring is big enough to stay flat, and {a18['pi']} pi electrons is 4n + 2 with {nn('ann18')}. All four tests pass.",
            "antiaromatic": f"{a18['pi']} is not 4n. Take 2 off and divide by 4 and you get a whole number.",
            "nonaromatic": "Unlike [10]annulene, this ring is large enough to hold its inner H atoms without a clash. It stays flat.",
        }, ("antiaromatic", "nonaromatic", "aromatic")),
        a18["klass"], "aromatic",
        f"[18]Annulene is big enough to lie flat, and its {a18['pi']} pi electrons give {nn('ann18')}, so it is aromatic.",
        prov("Huckel counter; planarity authored; Frost circle closed shell", OS_15_3, ["ann18"]),
        struct_visual("ann18", "[18]annulene"),
        ["ann18"],
    )
    anti_tiles = {
        "benzene": named("benzene", "benzene"),
        "cbd": named("cyclobutadiene", "cyclobutadiene"),
        "cot": named("cot", "cyclooctatetraene"),
    }
    anti = [o for o, nm in (("benzene", "benzene"), ("cbd", "cyclobutadiene"), ("cot", "cot")) if H(nm)["klass"] == "antiaromatic"]
    mcq(
        node, "u2-ann-pick-anti",
        "One of these rings is antiaromatic. Tap it.",
        [
            ("benzene", "Benzene", f"{bz['pi']} pi electrons is 4n + 2, so benzene is aromatic."),
            ("cot", "Cyclooctatetraene", "It has a 4n count, but bending into a tub makes it nonaromatic instead."),
            ("cbd", "Cyclobutadiene", "A square is flat. Its four pi electrons sit in a ring that cannot bend its way out. 4n and flat is antiaromatic."),
        ],
        anti[0] if len(anti) == 1 else None, "cbd",
        "Antiaromatic needs a 4n count and a flat ring. COT has the count but bends, so it escapes. Only cyclobutadiene has both.",
        prov("Huckel counter over three rings; planarity authored for COT", OS_15_3, ["benzene", "cyclobutadiene", "cot", "naphthalene"]),
        struct_visual("naphthalene", f"worked example: naphthalene, flat, {pi_of('naphthalene')} pi electrons, aromatic"),
        ["benzene", "cyclobutadiene", "cot", "naphthalene"],
        tiles=anti_tiles,
    )
    mcq(
        node, "u2-ann-18-n",
        "Count [18]annulene's pi electrons, then work out n in 4n + 2.",
        [
            ("n4", nn("ann18"), f"Take 2 off {a18['pi']} and divide by 4 to get {nn('ann18')}, a whole number. The count passes."),
            ("n45", "n = 4.5", "You get 4.5 by dividing 18 by 4 without taking the 2 off first. The 2 belongs to the lowest pi level, which holds a pair on its own."),
            ("n18", "n = 18", "Eighteen is the electron count itself. n is the number that makes 4n + 2 equal the count."),
        ],
        "n4" if a18["n"] == 4 else None, "n4",
        f"{a18['pi']} pi electrons gives {nn('ann18')}. Because n is a whole number, the count passes the 4n + 2 test.",
        prov("Huckel counter: n = (pi - 2) / 4", OS_15_3, ["ann18"]),
        struct_visual("ann18", "[18]annulene"),
        ["ann18"],
    )
    mcq(
        node, "u2-ann-cot-why",
        "Cyclooctatetraene is not antiaromatic. Give the reason.",
        [
            ("tub", "It folds into a tub, so the p orbitals misalign", "In the bent ring the p orbitals no longer overlap all the way round. With no continuous pi system there is nothing to be antiaromatic about."),
            ("count", "Its 8 pi electrons fit 4n + 2", f"Take 2 off 8 and divide by 4 to get {nn('cot')}, which is not a whole number. Eight is 4n."),
            ("sp3", "One of its carbons is sp3", "Every carbon in COT sits in a C=C bond. All eight are sp2 with a p orbital."),
        ],
        "tub" if cot["gate"] == "planar" else None, "tub",
        "COT has a 4n count, which would be antiaromatic if flat. It escapes by folding into a tub, which makes it nonaromatic.",
        prov("Huckel counter: no sp3 atom, 8 pi; the gate fails on the authored planarity", OS_15_3, ["cot"]),
        pair_visual(("cot", "cyclooctatetraene"), ("benzene", "benzene, flat")),
        ["cot", "benzene"],
    )
    mcq(
        node, "u2-ann-azulene",
        "Count azulene's pi electrons round the whole outside.",
        [
            ("eight", "8 pi electrons", "That misses one C=C bond. Every carbon on the outside sits in exactly one C=C. Give each of them one electron."),
            ("twelve", "12 pi electrons", "That counts the two shared carbons twice, once for each ring. A carbon has one p orbital. It gives 1 electron, once."),
            ("ten", f"{az['pi']} pi electrons", f"Ten carbons in five C=C bonds give {az['pi']} electrons, and {az['pi']} fits 4n + 2 with {nn('azulene')}. The five and seven rings share one aromatic pi system."),
        ],
        {8: "eight", 10: "ten", 12: "twelve"}.get(az["pi"]), "ten",
        f"Count azulene the way you count naphthalene, across both rings. Its {az['pi']} pi electrons give {nn('azulene')}, a whole number, so it is aromatic.",
        prov("Huckel counter over the whole fused system", OS_15_3, ["azulene"]),
        struct_visual("azulene", "azulene"),
        ["azulene"],
        brief="Each carbon in a C=C gives 1. Count the two shared carbons once.",
    )
    tell_tiles = {
        "benzene": named("benzene", "benzene"),
        "ann18": named("ann18", "[18]annulene"),
        "cbd": named("cyclobutadiene", "cyclobutadiene"),
    }
    frac = [o for o, nm in (("benzene", "benzene"), ("ann18", "ann18"), ("cbd", "cyclobutadiene")) if H(nm)["n"] != int(H(nm)["n"])]
    mcq(
        node, "u2-ann-tell",
        "In one of these rings, n comes out as a fraction. Choose that ring.",
        [
            ("ann18", "[18]Annulene", f"{a18['pi']} pi electrons gives {nn('ann18')}, a whole number."),
            ("cbd", "Cyclobutadiene", f"Four pi electrons gives {nn('cyclobutadiene')}. A half is not a whole number, so the count fails."),
            ("benzene", "Benzene", f"{bz['pi']} pi electrons gives {nn('benzene')}, a whole number."),
        ],
        frac[0] if len(frac) == 1 else None, "cbd",
        "Cyclobutadiene's 4 pi electrons give n = 0.5. That is not a whole number, so the count fails 4n + 2.",
        prov("Huckel counter: n for each ring", OS_15_3, ["benzene", "ann18", "cyclobutadiene", "naphthalene"]),
        struct_visual("naphthalene", f"worked example: naphthalene, {pi_of('naphthalene')} pi electrons, {nn('naphthalene')}"),
        ["benzene", "ann18", "cyclobutadiene", "naphthalene"],
        tiles=tell_tiles,
    )
    # ROUND 2 (2026-10-17): the cards describe rings by size, shape and count instead of naming
    # molecules, because a molecule identified by name alone breaks the draw-structures rule and a
    # match board has no drawings. Every right card is derived from the counter for its ring.
    def ann_card(name: str) -> str:
        r = H(name)
        return f"Aromatic, n = {int(r['n'])}" if r["klass"] == "aromatic" else class_card(name)

    match(
        node, "u2-ann-match",
        "Match each ring to its verdict.",
        "Run the gate first, then the count.",
        [
            ("six", f"Flat 6 ring, {pi_of('benzene')} pi electrons", f"Aromatic, n = {int(bz['n'])}", f"It is flat, every carbon is sp2, and {pi_of('benzene')} pi electrons is 4n + 2 with {nn('benzene')}.", ann_card("benzene")),
            ("four", f"Flat 4 ring, {pi_of('cyclobutadiene')} pi electrons", "Antiaromatic", "It is a flat square with 4 pi electrons, a 4n count. Flat plus 4n is antiaromatic.", ann_card("cyclobutadiene")),
            ("eight", f"8 ring, {pi_of('cot')} pi, folds to a tub", "Nonaromatic, not flat", "Folded into a tub, it fails the planarity test before the count matters.", ann_card("cot")),
            ("eighteen", f"Flat 18 ring, {pi_of('ann18')} pi electrons", f"Aromatic, n = {int(a18['n'])}", f"The ring is big enough to stay flat, and {pi_of('ann18')} is 4n + 2 with {nn('ann18')}.", ann_card("ann18")),
        ],
        "Run the gate first. An sp3 atom or a bent ring means nonaromatic. Only a ring that passed the gate has a count worth reading, so count after that. 4n + 2 is aromatic while 4n is antiaromatic.",
        prov("Huckel counter for each card's ring (benzene, cyclobutadiene, COT, [18]annulene); planarity authored for COT", OS_15_3, ["benzene", "cyclobutadiene", "cot", "ann18"]),
        ["benzene", "cyclobutadiene", "cot", "ann18"],
    )
    # Level 2 (23 Oct audit, section 6): ring size never decides, the count does.
    c9 = H("c9_anion")
    c9_opts = [
        ("eight_anti", "8 pi electrons, antiaromatic", "That leaves out the lone pair on the charged carbon. It sits in a p orbital, so it counts, as it does in the cyclopentadienyl anion."),
        ("nine_non", "9 pi electrons, nonaromatic", "That gives the charged carbon 1, like a C=C carbon. Holding a whole lone pair, it gives 2."),
        ("ten_aro", f"{c9['pi']} pi electrons, {c9['klass']}", f"Four C=C bonds give 8 and the charged carbon's lone pair, in its p orbital, gives 2. Together they come to {c9['pi']}, {n_text(c9['n'])}. The count decides here, not the ring size."),
        ("ten_anti", f"{c9['pi']} pi electrons, antiaromatic", f"The count is right, but {c9['pi']} is 4n + 2 ({n_text(c9['n'])}), not 4n."),
    ]
    c9_want = f"{c9['pi']} pi electrons, {c9['klass']}"
    c9_hits = [o for o, t, _ in c9_opts if t == c9_want]
    mcq(
        node, "u2-ann-c9-anion",
        "The cyclononatetraenyl anion is a flat nine ring. Count its pi electrons and classify it.",
        c9_opts,
        c9_hits[0] if len(c9_hits) == 1 else None, "ten_aro",
        f"Nine p orbitals hold {c9['pi']} pi electrons, and {n_text(c9['n'])} is a whole number, so the ring is aromatic. It is the same rule as benzene and the cyclopentadienyl anion, in a bigger ring.",
        prov("Huckel counter per atom: the carbanion carbon gives 2; planarity authored (taken as flat); Frost circle agrees", OS_15_4, ["c9_anion"]),
        struct_visual("c9_anion", "cyclononatetraenyl anion"),
        ["c9_anion"],
        brief="A negative ring carbon holds a lone pair. Count it, then run the 4n + 2 test.",
        level=L2,
    )
    ladder(
        node, "u2-ann-ladder-cation",
        [
            ("c3", "cyclopropenyl cation", "c3_cation", f"Three p orbitals hold {pi_of('c3_cation')} pi electrons, which gives {nn('c3_cation')}. Zero counts as a whole number. This tiny ring is aromatic."),
            ("c5ene", "cyclopent-2-enyl cation", "c5_ene_cation", "The cation is allylic, but the sp3 CH2 carbons in the ring make it nonaromatic. The ring neither helps nor hurts."),
            ("cp", "cyclopentadienyl cation", "cp_cation", f"Five p orbitals, {pi_of('cp_cation')} pi electrons and a flat ring make it antiaromatic, which is worse than an ordinary cation."),
        ],
        "self",
        "Rank these cations, most stable first.",
        "Classify each ring. Aromatic beats nonaromatic, and nonaromatic beats antiaromatic.",
        "carbocation_stability",
        ("Most stable", "Least stable"),
        "Rank the cyclopropenyl, cyclopent-2-enyl and cyclopentadienyl cations by stability, most stable first.",
        (
            "Cyclopropenyl, then cyclopent-2-enyl, then cyclopentadienyl.",
            "Whether a ring helps, does nothing or hurts comes down to its class. Two pi electrons in a three ring is aromatic, a ring with sp3 carbons gets no ring effect, and four pi electrons in a flat ring is antiaromatic.",
            "Check every ring atom for a p orbital before you count, because a ring with an sp3 carbon gets no ring effect whatever its count.",
        ),
        [
            ("reversed", ["cp", "c5ene", "c3"], "ordering_is_reversed", (
                "The right ladder read from the other end.",
                "Every comparison holds, but the track asks for the most stable cation at the top.",
                "Put the aromatic three ring in the first position.",
            )),
            ("small-ring-last", ["c5ene", "c3", "cp"], "ordering_one_adjacent_pair_swapped", (
                "Here the cyclopropenyl cation sits below the cyclopentenyl cation.",
                "A three ring looks strained, but its two pi electrons make it aromatic, which outweighs the strain here.",
                "Count the pi electrons in the three ring. There are 2, so n = 0.",
            )),
        ],
        "Ring class decides cation stability here, because the ring can help, do nothing or hurt. Aromatic is most stable, then nonaromatic, then antiaromatic.",
        prov("ranked by the counter's class only (aromatic > nonaromatic > antiaromatic), no numbers typed", OS_15_4, ["c3_cation", "c5_ene_cation", "cp_cation"]),
        ("aromaticity",),
    )


# ---------------------------------------------------------------------------
# u2-hetero (lesson since round 4: 2 meet at L0, then the rest)
# ---------------------------------------------------------------------------

def node_hetero() -> None:
    node = "u2-hetero"
    py, pyr, fur, thi, imi = H("pyridine"), H("pyrrole"), H("furan"), H("thiophene"), H("imidazole")
    home_opt = {"sp2": "sp2", "p": "p", "sp3": "sp3"}

    # Round 4: a lesson now, so two L0 worked examples open it (the meet step).
    py_pi = pi_of("pyridine")
    mcq(
        node, "u2-het-meet-pyridine",
        "Pyridine's N sits in a C=N bond, so it gives 1, like a carbon. Count its pi electrons.",
        [
            ("eight", "8 pi electrons", "That adds the N lone pair too. The N already gives 1 through its C=N bond. Its pair stays out."),
            ("five", "5 pi electrons", "Five leaves out the N. Sitting in a C=N bond, it gives 1, the same as each carbon."),
            ("six", f"{py_pi} pi electrons", f"Five carbons and one N, each giving 1, makes {py_pi}, so {nn('pyridine')}. Benzene has the same count."),
        ],
        "six" if py_pi == 6 else None, "six",
        f"Worked example. An atom in a ring double bond gives 1, whatever its element. Its p orbital already belongs to that pi bond. Pyridine has {py_pi} pi electrons and is aromatic, like benzene.",
        prov("Huckel counter: N in a ring pi bond gives 1", OS_15_5, ["pyridine"]),
        struct_visual("pyridine", "pyridine, lone pair drawn", pairs=True),
        ["pyridine"],
        brief="An N in a ring double bond counts like a carbon.",
        level=0,
    )
    joins = {"pyrrole": home_of("pyrrole", "N") == "p", "pyridine": home_of("pyridine", "N") == "p"}
    which = "pyrrole" if joins["pyrrole"] and not joins["pyridine"] else "pyridine" if joins["pyridine"] and not joins["pyrrole"] else None
    mcq(
        node, "u2-het-meet-contrast",
        "Compare the two nitrogens. Pick the one whose lone pair joins the ring's pi system.",
        [
            ("pyridine", "Pyridine's N", "Pyridine's N already gives 1 through its C=N bond. Its pair points out of the ring, in the plane."),
            ("pyrrole", "Pyrrole's N", f"Pyrrole's N has an H and no ring double bond. Its pair sits in the p orbital and joins, so 4 plus 2 is {pi_of('pyrrole')}."),
            ("both", "Both of them", "Only one of them needs its pair. An N that already has a ring double bond keeps its pair out."),
        ],
        which, "pyrrole",
        "Worked example. Ask one thing of the N, whether it already has a ring double bond. In pyridine it does, so it gives 1 and the pair sits out. In pyrrole it does not, so the pair goes in.",
        prov("Huckel counter: where each N keeps its pair", OS_15_5, ["pyridine", "pyrrole"]),
        pair_visual(("pyridine", "pyridine"), ("pyrrole", "pyrrole"), kw_a={"pairs": True}, kw_b={"pairs": True}),
        ["pyridine", "pyrrole"],
        brief="Look for a ring double bond on each N first.",
        level=0,
    )

    mcq(
        node, "u2-het-pyridine-pair",
        "Say where pyridine's nitrogen keeps its lone pair.",
        [
            ("p", "In a p orbital, part of the pi system", "The N already sits in a ring C=N bond, and that pi bond already uses its p orbital. The pair has to go somewhere else."),
            ("sp2", "In an sp2 orbital, in the ring plane", "The N gives 1 electron to the ring through its C=N pi bond, like a carbon. The pair sits in an sp2 orbital pointing out from the ring, in the plane, and is not counted."),
            ("sp3", "In an sp3 orbital", "The N is part of a flat ring with a C=N bond. That makes it sp2, not sp3."),
        ],
        home_opt.get(home_of("pyridine", "N")), "sp2",
        f"Pyridine's N is in a C=N bond, so its pair sits in an sp2 orbital in the plane. The ring has {py['pi']} pi electrons, like benzene.",
        prov("Huckel counter: N in a ring pi bond gives 1 and keeps its pair in an sp2 orbital", OS_15_5, ["pyridine"]),
        struct_visual("pyridine", "pyridine, lone pair drawn", pairs=True),
        ["pyridine"],
    )
    mcq(
        node, "u2-het-pyrrole-pair",
        "Say where pyrrole's nitrogen keeps its lone pair.",
        [
            ("sp2", "In an sp2 orbital, in the ring plane", "You are describing pyridine's N, the one with a C=N bond. Pyrrole's N has an H instead and no ring double bond."),
            ("sp3", "In an sp3 orbital", "If the N were sp3 the ring would have no p orbital there and would not be aromatic. It rehybridises to sp2 so the pair can join."),
            ("p", "In a p orbital, part of the pi system", f"With no ring double bond, the N keeps its pair in the p orbital, where it joins the ring. 4 from the two C=C bonds plus 2 from N is {pyr['pi']}."),
        ],
        home_opt.get(home_of("pyrrole", "N")), "p",
        f"Pyrrole's N lone pair sits in the p orbital and counts toward the total, so the ring has {pyr['pi']} pi electrons and pyrrole is aromatic.",
        prov("Huckel counter: N with a pair and no ring pi bond gives 2", OS_15_5, ["pyrrole"]),
        struct_visual("pyrrole", "pyrrole, lone pair drawn", pairs=True),
        ["pyrrole"],
    )
    mcq(
        node, "u2-het-pyrrole-count",
        "Count pyrrole's pi electrons.",
        [
            ("four", "4 pi electrons", "That counts the two C=C bonds but leaves out the N lone pair, which sits in a p orbital as part of the ring."),
            ("six", f"{pyr['pi']} pi electrons", f"Two C=C bonds give 4, and the N lone pair in its p orbital gives 2. Four plus 2 is {pyr['pi']}, so {nn('pyrrole')}."),
            ("eight", "8 pi electrons", "Eight adds in the N-H bond. It is a sigma bond in the plane. Only the lone pair joins."),
        ],
        "six" if pyr["pi"] == 6 else None, "six",
        f"Pyrrole has {pyr['pi']} pi electrons, four from carbon and two from the N lone pair. With {nn('pyrrole')} the count passes, and pyrrole is aromatic.",
        prov("Huckel counter per atom", OS_15_5, ["pyrrole"]),
        struct_visual("pyrrole", "pyrrole", pairs=True),
        ["pyrrole"],
    )
    fur_in = sum(1 for i, v in fur["per"].items() if v == 2 and kekule(fur["smi"]).GetAtomWithIdx(i).GetSymbol() == "O")
    mcq(
        node, "u2-het-furan-pairs",
        "Furan's oxygen has two lone pairs. Count the ones that join the pi system.",
        [
            ("none", "Neither pair", "With no pair from O the ring would have only 4 pi electrons and a gap in the loop. One pair fills the O's p orbital."),
            ("both", "Both pairs", "An atom has only one p orbital facing the pi system. Two pairs would need two. The count would then be 8."),
            ("one", "One pair, and the other sits in the plane", f"One pair fills the O's p orbital, joining the ring to make {fur['pi']}. The second pair sits in an sp2 orbital in the ring plane and is not counted."),
        ],
        {1: "one", 0: "none"}.get(fur_in), "one",
        f"Only one of oxygen's pairs joins the ring, so furan has {fur['pi']} pi electrons. The other pair points out, in the plane.",
        prov("Huckel counter: an O with no ring pi bond gives exactly one pair; the other is recorded as sp2", OS_15_5, ["furan"]),
        struct_visual("furan", "furan, both pairs drawn", pairs=True),
        ["furan"],
    )
    mcq(
        node, "u2-het-thiophene",
        "Count thiophene's pi electrons.",
        [
            ("eight", "8 pi electrons", "That counts both S lone pairs. Only one fits the p orbital that faces the ring. The other sits in the plane."),
            ("six", f"{thi['pi']} pi electrons", f"Two C=C bonds give 4 and one S pair gives 2, which makes {thi['pi']}, so {nn('thiophene')}. Thiophene is aromatic."),
            ("four", "4 pi electrons", "Four leaves the S out. With no pair from S the loop would have a gap. One S pair fills it."),
        ],
        {4: "four", 6: "six", 8: "eight"}.get(thi["pi"]), "six",
        f"Thiophene counts like furan. One S pair joins the two C=C bonds for {thi['pi']} pi electrons. That gives {nn('thiophene')}, so the ring is aromatic.",
        prov("Huckel counter: S with no ring pi bond gives exactly one pair", OS_15_5, ["thiophene"]),
        struct_visual("thiophene", "thiophene, both pairs drawn", pairs=True),
        ["thiophene"],
    )
    n_h = hetero_index("imidazole", "N", True)
    n_bare = hetero_index("imidazole", "N", False)
    in_pi = [o for o, i in (("nh", n_h), ("n", n_bare)) if imi["home"].get(i) == "p"]
    mcq(
        node, "u2-het-imid-which",
        "Of imidazole's two nitrogens, choose the one whose lone pair is part of the pi system.",
        [
            ("n", "The circled N, with no H", "This N is in a C=N bond. Like pyridine's N, it gives 1 electron through that bond while its pair stays in the plane."),
            ("nh", "The circled N-H", "This N has no ring double bond, so like pyrrole's N its pair sits in the p orbital and joins the ring."),
            ("both", "Both nitrogens", f"Both pairs in would make 8. The ring has {imi['pi']}, because one N is pyrrole-like and the other pyridine-like."),
        ],
        in_pi[0] if len(in_pi) == 1 else None, "nh",
        f"Imidazole has one pyrrole-like N (pair in the ring) and one pyridine-like N (pair in the plane), for {imi['pi']} pi electrons in all.",
        prov("Huckel counter per atom", OS_15_5, ["imidazole"]),
        struct_visual("imidazole", "imidazole", pairs=True),
        ["imidazole"],
        tiles={
            "n": named("imidazole", "the N with no H", marks=[n_bare]),
            "nh": named("imidazole", "the N-H", marks=[n_h]),
            "both": named("imidazole", "both nitrogens", marks=[n_h, n_bare]),
        },
    )
    imi_atoms = {"nh": n_h, "n": n_bare, "c": 3, "c2": 0}
    free = [o for o, i in imi_atoms.items() if imi["home"].get(i) == "sp2"]
    imi_m = kekule(imi["smi"])

    def imi_why(i: int) -> str:
        home = imi["home"].get(i)
        if home == "p":
            return "This N carries the H. Its pair is in the pi system. Using it for a proton would break the aromatic loop."
        if home == "sp2":
            return "This N has no H. Its pair sits in the plane, outside the pi system. It can take a proton while the ring stays aromatic."
        if imi_m.GetAtomWithIdx(i).GetSymbol() == "C":
            return "This is a ring carbon. It has no lone pair to give a proton."
        return "No lone pair here to give a proton."

    imi_options, imi_visual = atom_choice("imidazole", "imidazole, both pairs drawn", imi_atoms, imi_why, pairs=True)
    mcq(
        node, "u2-het-imid-base",
        "Point to the lettered imidazole atom that picks up a proton.",
        imi_options,
        free[0] if len(free) == 1 else None, "n",
        "Protonating a pair that sits outside the pi system leaves the ring aromatic, so that is the pair free to grab a proton. In imidazole that is the pyridine-like N.",
        prov("Huckel counter: the N whose pair is sp2, in the plane, is the base", OS_15_5, ["imidazole"]),
        imi_visual,
        ["imidazole"],
        level=L2,
    )
    pairs_tiles = {
        "pyrrole": smi_named(SPECIES["pyrrole"][0], "pyrrole", "u2-het-matched::pyrrole"),
        "pyrroline": smi_named(SPECIES["pyrroline"][0], "2,5-dihydro-1H-pyrrole", "u2-het-matched::pyrroline"),
        "pyrrolidine": smi_named(SPECIES["pyrrolidine"][0], "pyrrolidine", "u2-het-matched::pyrrolidine"),
    }
    aro = [o for o in ("pyrrole", "pyrroline", "pyrrolidine") if H(o)["klass"] == "aromatic"]
    mcq(
        node, "u2-het-matched",
        "Same N, same ring size. Choose the ring that is aromatic.",
        [
            ("pyrroline", "2,5-Dihydro-1H-pyrrole", "Its two CH2 carbons are sp3 with no p orbital. The pi system cannot get round the ring."),
            ("pyrrolidine", "Pyrrolidine", "It has no pi bonds. Every ring carbon is sp3."),
            ("pyrrole", "Pyrrole", f"Every ring atom offers a p orbital, the N pair included, which gives {pi_of('pyrrole')} pi electrons."),
        ],
        aro[0] if len(aro) == 1 else None, "pyrrole",
        "These rings have the same heteroatom and the same size, so saturation decides. One sp3 carbon breaks aromaticity.",
        prov("Huckel counter on each ring", OS_15_5, ["pyrrole", "pyrroline", "pyrrolidine", "benzene", "chd13"]),
        pair_visual(("benzene", "worked pair: benzene, aromatic"), ("chd13", "add H2: two sp3 carbons, not aromatic"), kw_b={"marks": H("chd13")["broken"]}),
        ["pyrrole", "pyrroline", "pyrrolidine", "benzene", "chd13"],
        tiles=pairs_tiles,
    )
    dhf = H("dihydrofuran")
    mcq(
        node, "u2-het-dihydrofuran",
        "Furan is aromatic and 2,3-dihydrofuran is not. Spot what breaks it.",
        [
            ("o", "The O lone pairs sit out", "O behaves the same in both rings. The difference is in the carbons."),
            ("sp3", "Two sp3 carbons with no p orbital", "The circled CH2 carbons are sp3. With no p orbital there, the ring's pi system has a gap."),
            ("count", "The pi count is 4n", "The count never gets asked, because the ring fails the p orbital test first."),
        ],
        "sp3" if dhf["gate"] == "porbital" else None, "sp3",
        "The heteroatom is the same and the saturation differs. Adding two H atoms across one C=C makes two sp3 carbons, so the ring is no longer aromatic.",
        prov("Huckel counter: first failed gate is the p orbital test", OS_15_5, ["furan", "dihydrofuran"]),
        pair_visual(("furan", "furan"), ("dihydrofuran", "2,3-dihydrofuran"), kw_b={"marks": dhf["broken"]}),
        ["furan", "dihydrofuran"],
    )
    prot = {"pyrH": "pyrrolium", "pyH": "pyridinium", "pyrdH": "pyrrolidinium"}
    stays = [o for o, nm in prot.items() if H(nm)["klass"] == "aromatic"]
    mcq(
        node, "u2-het-protonate",
        "A proton lands on each nitrogen. Choose the ring that stays aromatic.",
        [
            ("pyrH", "Protonated pyrrole", "Pyrrole's N pair was part of the ring. Used for the proton, the N gets four single bonds and turns sp3. With no p orbital there, the loop has a gap."),
            ("pyH", "Protonated pyridine", f"Pyridine's pair was in the plane, outside the ring. Protonating it leaves all {pi_of('pyridinium')} pi electrons in place."),
            ("pyrdH", "Protonated pyrrolidine", "Pyrrolidine had no pi bonds to begin with. Every ring carbon was sp3 before the proton arrived, and still is."),
        ],
        stays[0] if len(stays) == 1 else None, "pyH",
        "Pyridine is a base because its pair is outside the pi system. Pyrrole's pair is part of the ring, so it is a very weak base.",
        prov("Huckel counter on the three N-protonated rings", OS_15_5, ["pyridinium", "pyrrolium", "pyrrolidinium", "pyridine", "pyrrole"]),
        pair_visual(("pyridine", "pyridine, before"), ("pyrrole", "pyrrole, before"), kw_a={"pairs": True}, kw_b={"pairs": True}),
        ["pyridinium", "pyrrolium", "pyrrolidinium", "pyridine", "pyrrole"],
        tiles={
            "pyrH": named("pyrrolium", "N-protonated pyrrole"),
            "pyH": named("pyridinium", "pyridinium"),
            "pyrdH": named("pyrrolidinium", "pyrrolidinium"),
        },
    )
    dhp = H("dihydropyridine")
    dhp_atoms = {"a": 0, "b": 5, "c": 2, "d": 3}
    dhp_hits = [o for o, i in dhp_atoms.items() if i in dhp["broken"]]
    dhp_m = kekule(dhp["smi"])

    def dhp_why(i: int) -> str:
        # The element is checked first: the counter clears the N's tally to None
        # once the loop is broken, so a None test first gave the N the CH2 text
        # (23 Oct audit 2a #5).
        if dhp_m.GetAtomWithIdx(i).GetSymbol() == "N":
            return "This is the N-H. Its pair can sit in a p orbital, as in pyrrole, so the loop stays whole. The trouble is elsewhere."
        if dhp["per"][i] is None:
            return "This is the CH2 opposite N. It is sp3 with no p orbital. The loop stops here, whatever the N does."
        return "In a C=C bond, this carbon has a p orbital that joins the loop."

    dhp_options, dhp_visual = atom_choice("dihydropyridine", "1,4-dihydropyridine", dhp_atoms, dhp_why)
    mcq(
        node, "u2-het-dhp",
        "Find the lettered atom that keeps 1,4-dihydropyridine from being aromatic.",
        dhp_options,
        dhp_hits[0] if len(dhp_hits) == 1 else None, "b",
        "One sp3 ring carbon is enough to make a ring nonaromatic, whatever the heteroatom does, because that carbon has no p orbital.",
        prov("Huckel counter: first failed gate", OS_15_5, ["dihydropyridine"]),
        dhp_visual,
        ["dihydropyridine"],
        brief="Go round the ring one atom at a time. For each, ask whether it has a p orbital.",
        level=L2,
    )

    def home_card(name: str, symbol: str) -> str:
        return HOME_TEXT[home_of(name, symbol)]

    match(
        node, "u2-het-match",
        "Match each heteroatom to where its lone pair sits.",
        "Find each N or O on its ring first, and look at the bonds it already has.",
        [
            ("pyridine", "Pyridine N", "sp2 orbital, in the ring plane", "With the N in a C=N bond, the pair points out, in the plane.", home_card("pyridine", "N")),
            ("pyrrole", "Pyrrole N", "p orbital, in the pi system", "The N has no ring double bond. The pair fills the p orbital and counts in the ring.", home_card("pyrrole", "N")),
            ("furan", "Furan O", "One pair in p, one in the plane", "Only one of O's two pairs fits the p orbital. The other lies in the plane.", home_card("furan", "O")),
            ("pyrrolidine", "Pyrrolidine N", "sp3, no pi system to join", "With no pi bonds in the ring, the N is a plain sp3 amine.", home_card("pyrrolidine", "N")),
        ],
        "An atom already in a ring pi bond keeps its pair in the plane, because its p orbital is taken. An atom without one puts one pair into the ring.",
        prov("Huckel counter: orbital recorded for every ring heteroatom pair", OS_15_5, ["pyridine", "pyrrole", "furan", "pyrrolidine"]),
        ["pyridine", "pyrrole", "furan", "pyrrolidine"],
    )


# ---------------------------------------------------------------------------
# u2-charged (lesson since round 4: 2 meet at L0, then the rest)
# ---------------------------------------------------------------------------

def node_charged() -> None:
    node = "u2-charged"
    cl = {k: H(k)["klass"] for k in ("cp_anion", "cp_cation", "tropylium", "c7_anion", "c3_cation", "c3_anion")}

    # Round 4 (wiring piece): this node now plays the seven-slot lesson, so it
    # opens on two first-meeting worked examples at L0 (the meet step, which
    # cannot fail), the encoding layer before retrieval (justin-sung.md 1).
    def charged_atom(name: str) -> int:
        hits = [a.GetIdx() for a in kekule(SPECIES[name][0]).GetAtoms() if a.GetFormalCharge() != 0]
        if len(hits) != 1:
            fail(f"{name}: expected one charged ring atom, found {hits}")
        return hits[0] if hits else -1

    give = {0: "none", 1: "one", 2: "pair"}
    cpa_gives = H("cp_anion")["per"].get(charged_atom("cp_anion"))
    mcq(
        node, "u2-chg-meet-anion",
        "Take H+ off cyclopentadiene's CH2. Count what that carbon now gives the ring.",
        [
            ("pair", "2 electrons, a lone pair in a p orbital", f"The C-H bond's pair stays on carbon. The carbon flattens to sp2 and its pair sits in the p orbital, so the loop closes with {pi_of('cp_anion')} pi electrons."),
            ("none", "Nothing, it stays sp3", "Before, the CH2 was sp3 and broke the loop. Losing H+ leaves a lone pair on that carbon. To join, the pair needs a p orbital."),
            ("one", "1 electron, like a C=C carbon", "That carbon has no ring double bond. It holds a whole lone pair, so it gives 2, not 1."),
        ],
        give.get(cpa_gives), "pair",
        f"Worked example. Cyclopentadiene fails the gate at its CH2. Remove H+ and that carbon keeps a lone pair in a p orbital. 4 from the C=C bonds plus 2 is {pi_of('cp_anion')}, so {nn('cp_anion')} and the anion is aromatic.",
        prov("Huckel counter per atom: the carbanion carbon gives 2", OS_15_4, ["cyclopentadiene", "cp_anion"]),
        pair_visual(("cyclopentadiene", "cyclopentadiene"), ("cp_anion", "cyclopentadienyl anion")),
        ["cyclopentadiene", "cp_anion"],
        brief="A negative ring carbon holds a lone pair. Ask where that pair sits.",
        level=0,
    )
    trop_gives = H("tropylium")["per"].get(charged_atom("tropylium"))
    mcq(
        node, "u2-chg-meet-cation",
        "The cation's plus carbon has an empty p orbital. Count what it gives the ring.",
        [
            ("one", "1 electron, like a C=C carbon", "That carbon has no ring double bond, so its p orbital is there but empty. It adds an orbital and no electrons."),
            ("pair", "2 electrons", "Two would be a lone pair, which is the anion. A cation has lost electrons from that carbon."),
            ("none", "0 electrons, but it closes the loop", f"An empty p orbital still overlaps with its neighbours. The loop is complete. The three C=C bonds give all {pi_of('tropylium')} pi electrons."),
        ],
        give.get(trop_gives), "none",
        f"Worked example. An empty p orbital counts 0 electrons but keeps the ring of p orbitals unbroken. Three C=C bonds give {pi_of('tropylium')}, which fits with {nn('tropylium')}. This cation is aromatic.",
        prov("Huckel counter per atom: the carbocation carbon gives 0", OS_15_4, ["tropylium"]),
        struct_visual("tropylium", "cycloheptatrienyl cation"),
        ["tropylium"],
        brief="A positive ring carbon is sp2 with an empty p orbital.",
        level=0,
    )

    def classify(id: str, name: str, caption: str, prompt: str, whys: dict, order: tuple, expl: str, brief: str | None = None) -> None:
        mcq(
            node, id, prompt, class_options(name, whys, order), cl[name], AUTHORED[id], expl,
            prov("Huckel counter; Frost circle agrees", OS_15_4, [name]),
            struct_visual(name, caption), [name], brief=brief,
        )

    AUTHORED = {
        "u2-chg-cp-anion": "aromatic", "u2-chg-c7-anion": "antiaromatic", "u2-chg-c3-anion": "antiaromatic",
    }
    classify("u2-chg-cp-anion", "cp_anion", "cyclopentadienyl anion",
             "Classify the cyclopentadienyl anion.",
             {"aromatic": f"The charged carbon's lone pair sits in a p orbital. 4 from the C=C bonds plus 2 is {pi_of('cp_anion')}, so {nn('cp_anion')}.",
              "antiaromatic": "That would be 4 pi electrons. The lone pair on the charged carbon counts too.",
              "nonaromatic": "Removing H+ turned the sp3 CH2 into a carbon with a lone pair in a p orbital. Now the loop is complete."},
             ("antiaromatic", "aromatic", "nonaromatic"),
             f"The anion's lone pair joins the ring, which gives {pi_of('cp_anion')} pi electrons, so it is aromatic.",
             brief="Decide first what the charged carbon's lone pair is doing.")
    def count_n(o: str, pi: int, n: float, why: str) -> tuple[str, str, str]:
        """One option that answers BOTH halves: a pi count and the n it gives."""
        return (o, f"{pi} pi electrons, {n_text(n)}", why)

    def count_n_key(name: str, options: list[tuple[str, str, str]]) -> str | None:
        r = H(name)
        want = f"{r['pi']} pi electrons, {n_text(r['n'])}"
        hits = [o for o, t, _ in options if t == want]
        return hits[0] if len(hits) == 1 else None

    cpc = H("cp_cation")
    cpc_opts = [
        count_n("five", 5, 0.75, "That gives the charged carbon 1, like a C=C carbon. With its p orbital empty, it gives 0."),
        count_n("fourone", 4, 1.0, "The count is right. But 4 is 4n with n = 1, the antiaromatic test. For n in 4n + 2, take 2 off first, then divide by 4."),
        count_n("four", cpc["pi"], cpc["n"], f"Two C=C bonds give {cpc['pi']} and the empty p orbital gives 0. Take 2 off and divide by 4 to get {n_text(cpc['n'])}, which is not whole, so it is not aromatic. {cpc['pi']} is 4n ({n_text(cpc['pi'] / 4)}), so if the ring stays flat it is antiaromatic."),
        count_n("six", 6, 1.0, "A lone pair on the charged carbon would make this the anion. The cation's p orbital is empty."),
    ]
    mcq(
        node, "u2-chg-cp-cation",
        "Count the cyclopentadienyl cation's pi electrons, then find n in 4n + 2.",
        cpc_opts,
        count_n_key("cp_cation", cpc_opts), "four",
        f"The cation has {cpc['pi']} pi electrons. 4n + 2 gives {n_text(cpc['n'])}, so it is not aromatic. {cpc['pi']} is 4n, so the flat ring is antiaromatic.",
        prov("Huckel counter: empty p counts 0; n = (pi - 2) / 4", OS_15_4, ["cp_cation"]),
        struct_visual("cp_cation", "cyclopentadienyl cation"),
        ["cp_cation"],
        brief="Go atom by atom. Add up what each ring atom puts in, then get n from the total.",
    )
    trop = H("tropylium")
    mcq(
        node, "u2-chg-tropylium",
        "Count the cycloheptatrienyl cation's pi electrons.",
        [
            ("seven", "7 pi electrons", "Seven counts 1 for the charged carbon, as if it sat in a C=C. Its p orbital is empty. It gives 0."),
            ("eight", "8 pi electrons", "Eight puts a lone pair on the charged carbon. Only the anion has one. The cation's p orbital is empty."),
            ("six", f"{trop['pi']} pi electrons", f"Three C=C bonds give {trop['pi']}, and the empty p orbital gives 0 but closes the loop. Six gives {nn('tropylium')}, a whole number, and tropylium is aromatic."),
        ],
        {6: "six", 7: "seven", 8: "eight"}.get(trop["pi"]), "six",
        f"Tropylium has {trop['pi']} pi electrons over seven p orbitals, so it is aromatic and unusually stable for a cation.",
        prov("Huckel counter per atom: the cationic carbon gives 0", OS_15_4, ["tropylium"]),
        struct_visual("tropylium", "cycloheptatrienyl cation"),
        ["tropylium"],
    )
    classify("u2-chg-c7-anion", "c7_anion", "cycloheptatrienyl anion",
             "Classify the cycloheptatrienyl anion, taken as flat.",
             {"aromatic": "Adding two electrons to aromatic tropylium gives 8, which is 4n.",
              "antiaromatic": f"Three C=C bonds plus the lone pair give {pi_of('c7_anion')} pi electrons, which is 4n, in a flat ring.",
              "nonaromatic": "Taken as flat, every atom offers a p orbital. The gate passes. The count decides."},
             ("aromatic", "antiaromatic", "nonaromatic"),
             f"With {pi_of('c7_anion')} pi electrons the flat anion is antiaromatic. The real anion may distort to escape it, like COT, because being antiaromatic costs energy.")
    c3c = H("c3_cation")
    c3c_opts = [
        count_n("twohalf", 2, 0.5, "The count is right, but that is 2 divided by 4, n in 4n. The question asks for n in 4n + 2, so take 2 off first, then divide by 4."),
        count_n("two", c3c["pi"], c3c["n"], f"One C=C gives {c3c['pi']}, and the empty p orbital gives 0. Take 2 off and divide by 4 to get {n_text(c3c['n'])}. Zero is a whole number, so the ring is aromatic."),
        count_n("three", 3, 0.25, "The charged carbon is not in a C=C. It does not give 1. Its p orbital is empty and gives 0."),
        count_n("four", 4, 0.5, "Four counts a pair on the charged carbon. The anion has that pair. The cation's p orbital is empty."),
    ]
    mcq(
        node, "u2-chg-c3-cation",
        "Count the cyclopropenyl cation's pi electrons, then find n in 4n + 2.",
        c3c_opts,
        count_n_key("c3_cation", c3c_opts), "two",
        f"This is the smallest aromatic ring, with {c3c['pi']} pi electrons, {n_text(c3c['n'])}, and zero counts as a whole number. So 2 fits 4n + 2.",
        prov("Huckel counter: empty p counts 0; n = (pi - 2) / 4", OS_15_4, ["c3_cation"]),
        struct_visual("c3_cation", "cyclopropenyl cation"),
        ["c3_cation"],
        brief="Go atom by atom. Add up what each of the three ring atoms puts in, then get n from the total.",
    )
    classify("u2-chg-c3-anion", "c3_anion", "cyclopropenyl anion",
             "Classify the cyclopropenyl anion.",
             {"aromatic": "The cation is the aromatic one. The anion adds two more electrons.",
              "antiaromatic": f"One C=C plus a lone pair in a p orbital gives {pi_of('c3_anion')} pi electrons, which is 4n, in a flat triangle.",
              "nonaromatic": "Because the charged carbon's pair sits in a p orbital, the loop is complete."},
             ("aromatic", "nonaromatic", "antiaromatic"),
             f"The anion has {pi_of('c3_anion')} pi electrons, a 4n count in a flat triangle, so it is antiaromatic.")

    frost_mcq(
        node, "u2-chg-frost-cp", "cp_cation", 5, "the cyclopentadienyl cation",
        "Fill the Frost circle for the cyclopentadienyl cation.",
        ["right", "more", "paired"], "a",
        "The four pi electrons go two in the bottom level, then one in each level of the matched pair above. Half full is the Frost picture of antiaromatic, so the drawing agrees with the 4n count.",
        OS_15_4,
        "Count its pi electrons first. Then fill from the bottom, one per matched level before pairing.",
    )
    frost_mcq(
        node, "u2-chg-frost-trop", "tropylium", 7, "tropylium",
        "Fill the Frost circle for tropylium.",
        ["less", "more", "right"], "c",
        "Six pi electrons fill the bottom level and the first matched pair with none left over. Every occupied level is full, a closed shell, so tropylium is aromatic.",
        OS_15_4,
        "Count its pi electrons first, atom by atom. Then fill from the bottom.",
    )
    acid_tiles = {
        "cpd": smi_named(SPECIES["cyclopentadiene"][0], "cyclopenta-1,3-diene", "u2-chg-acid-pick::cpd"),
        "chd": smi_named(SPECIES["chd13"][0], "cyclohexa-1,3-diene", "u2-chg-acid-pick::chd"),
        "cht": smi_named(SPECIES["cycloheptatriene"][0], "cyclohepta-1,3,5-triene", "u2-chg-acid-pick::cht"),
    }
    best = sorted((CLASS_RANK[H(BASE_OF[nm])["klass"]], o) for o, nm in (("cpd", "cyclopentadiene"), ("chd", "chd13"), ("cht", "cycloheptatriene")))
    mcq(
        node, "u2-chg-acid-pick",
        "Pick the most acidic hydrocarbon. Judge each by its conjugate base.",
        [
            ("chd", "Cyclohexa-1,3-diene", f"Its anion spreads the charge over {NUM_WORD[charge_carbons('c6_anion')]} carbons, but the ring still has an sp3 CH2. It is nonaromatic, so the ring gives no extra help."),
            ("cht", "Cyclohepta-1,3,5-triene", f"Its anion has {pi_of('c7_anion')} pi electrons in the ring, 4n. Taken as flat that is antiaromatic, which makes the base worse."),
            ("cpd", "Cyclopenta-1,3-diene", f"Losing H+ from the CH2 gives an anion with {pi_of('cp_anion')} pi electrons, aromatic. A very stable base means a strong acid."),
        ],
        best[0][1] if best[0][0] != best[1][0] else None, "cpd",
        "Judge an acid by its conjugate base. The more stable the base, the stronger the acid. Only cyclopentadiene gives an aromatic anion, so it is the most acidic of the three.",
        prov("counter class of each conjugate base, ranked aromatic > nonaromatic > antiaromatic; no pKa typed", OS_15_4, ["cyclopentadiene", "chd13", "cycloheptatriene", "cp_anion", "c6_anion", "c7_anion"]),
        {"kind": "structure", "figure": ACID_SCHEME, "name": "judge the acid by the base it leaves"},
        ["cyclopentadiene", "chd13", "cycloheptatriene", "cp_anion", "c6_anion", "c7_anion"],
        tiles=acid_tiles,
        concepts=("aromaticity", "conjugate_base_stability_argument"),
        level=L2,
    )
    mcq(
        node, "u2-chg-acid-why",
        "Cyclopentadiene is unusually acidic for a hydrocarbon. Give the reason.",
        [
            ("sp", "Its C-H bond is on an sp carbon", "The acidic CH2 is sp3. The effect comes from what happens after the proton leaves."),
            ("aro", "Its conjugate base is aromatic", f"Removing H+ leaves a lone pair in a p orbital, completing a loop of {pi_of('cp_anion')} pi electrons. An aromatic base is a stable base."),
            ("anti", "Its conjugate base is antiaromatic", "An antiaromatic base would be unstable, which would make the acid weaker."),
        ],
        "aro" if H("cp_anion")["klass"] == "aromatic" else None, "aro",
        "Look at the conjugate base. The cyclopentadienyl anion is aromatic, so cyclopentadiene gives up its proton far more easily than other hydrocarbons.",
        prov("counter class of the conjugate base", OS_15_4, ["cyclopentadiene", "cp_anion"]),
        pair_visual(("cyclopentadiene", "cyclopentadiene"), ("cp_anion", "its conjugate base")),
        ["cyclopentadiene", "cp_anion"],
        concepts=("aromaticity", "conjugate_base_stability_argument"),
    )
    # Level 2 (23 Oct audit, section 6): which bromide ionises. Each cation is
    # built from its bromide with RDKit (Br off, + on its carbon) and must be the
    # species the lesson already classifies; the key is that cation's class.
    def cation_of(smi: str) -> str | None:
        rw = Chem.RWMol(mol(smi))
        br = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "Br"]
        if len(br) != 1:
            return None
        c = rw.GetAtomWithIdx(br[0]).GetNeighbors()[0]
        c.SetFormalCharge(1)
        c.SetNumExplicitHs(c.GetTotalNumHs())
        c.SetNoImplicit(True)
        rw.RemoveAtom(br[0])
        Chem.SanitizeMol(rw)
        got = Chem.MolToSmiles(rw)
        hits = [nm for nm in ("tropylium", "cp_cation", "c5_ene_cation") if canon(SPECIES[nm][0]) == got]
        return hits[0] if len(hits) == 1 else None

    bromides = {
        "c5ene": ("BrC1C=CCC1", "3-bromocyclopent-1-ene"),
        "c7": ("BrC1C=CC=CC=C1", "7-bromocyclohepta-1,3,5-triene"),
        "c5": ("BrC1C=CC=C1", "5-bromocyclopenta-1,3-diene"),
    }
    cat = {o: cation_of(smi) for o, (smi, _) in bromides.items()}
    ranked = []
    if None in cat.values():
        fail(f"u2-chg-bromide: a bromide's cation is not a lesson species: {cat}")
    else:
        ranked = sorted((CLASS_RANK[H(nm)["klass"]], o) for o, nm in cat.items())
    mcq(
        node, "u2-chg-bromide",
        "Each can lose a bromide ion to leave a ring cation. Pick the one that ionises most easily.",
        [
            ("c5ene", cap1(bromides["c5ene"][1]), "Losing bromide leaves an allylic cation, but the ring keeps two sp3 CH2 carbons. It is nonaromatic, so the ring neither helps nor hurts."),
            ("c7", cap1(bromides["c7"][1]), f"Losing bromide leaves tropylium, which has {pi_of('tropylium')} pi electrons on seven p orbitals and is aromatic. The most stable cation forms most easily."),
            ("c5", cap1(bromides["c5"][1]), f"Losing bromide leaves the cyclopentadienyl cation, which has {pi_of('cp_cation')} pi electrons in a flat ring and is antiaromatic. That cation is the hardest to form."),
        ],
        ranked[0][1] if len(ranked) == 3 and ranked[0][0] != ranked[1][0] else None, "c7",
        "Judge each bromide by the cation it leaves, the same way you judge an acid by its base. Aromatic beats nonaromatic, and nonaromatic beats antiaromatic. Only the seven ring leaves an aromatic cation, tropylium.",
        prov("counter class of the cation each bromide leaves (built with RDKit), ranked aromatic > nonaromatic > antiaromatic; no rate typed", OS_15_4, ["tropylium", "cp_cation", "c5_ene_cation"]),
        {"kind": "structure", "figure": ION_SCHEME, "name": "judge the bromide by the cation it leaves"},
        ["tropylium", "cp_cation", "c5_ene_cation"],
        tiles={o: smi_named(smi, nm, f"u2-chg-bromide::{o}") for o, (smi, nm) in bromides.items()},
        brief="Take Br off each ring and classify the cation that is left.",
        level=L2,
    )
    ladder(
        node, "u2-chg-ladder-anion",
        [
            ("cp", "cyclopentadienyl anion", "cp_anion", f"{pi_of('cp_anion')} pi electrons in a flat five ring make it aromatic, the most stable of the three."),
            ("c6", "cyclohexadienyl anion", "c6_anion", f"The charge spreads over {NUM_WORD[charge_carbons('c6_anion')]} carbons, but the sp3 CH2 breaks the ring. Being nonaromatic, the ring gives no extra help."),
            ("c3", "cyclopropenyl anion", "c3_anion", f"{pi_of('c3_anion')} pi electrons in a flat triangle make it antiaromatic, the least stable."),
        ],
        "self",
        "Rank these carbanions, most stable first.",
        "Classify each ring first as aromatic, nonaromatic or antiaromatic.",
        "carbanion_stability",
        ("Most stable", "Least stable"),
        "Rank the cyclopentadienyl anion, the cyclohexadienyl anion and the cyclopropenyl anion by stability, most stable first.",
        (
            "Cyclopentadienyl, then cyclohexadienyl, then cyclopropenyl.",
            "Aromatic beats nonaromatic, and nonaromatic beats antiaromatic. The six pi five ring is aromatic, the six ring has an sp3 carbon, and the four pi triangle is antiaromatic.",
            "Look for an sp3 carbon first. If a ring has one, then it is nonaromatic and its count does not matter.",
        ),
        [
            ("reversed", ["c3", "c6", "cp"], "ordering_is_reversed", (
                "The right ladder read from the other end.",
                "Every comparison holds, but the track asks for the most stable anion at the top.",
                "Put the aromatic anion in the first position.",
            )),
            ("anti-above-non", ["cp", "c3", "c6"], "ordering_one_adjacent_pair_swapped", (
                "The cyclopropenyl anion has ended up above the cyclohexadienyl anion.",
                "Its loop is complete, but with 4 pi electrons that loop makes it antiaromatic, which is worse than having no ring effect at all.",
                "Count the cyclopropenyl anion's pi electrons. There are 4, which is 4n.",
            )),
        ],
        "Ring class ranks these anions. Aromatic is most stable, then nonaromatic, then antiaromatic. That is because the ring steadies the first, does nothing for the second and makes the third worse.",
        prov("ranked by the counter's class only, no numbers typed", OS_15_4, ["cp_anion", "c6_anion", "c3_anion"]),
        ("aromaticity", "carbanion_stability"),
    )
    ladder(
        node, "u2-chg-ladder-acid",
        [
            ("cpd", "cyclopenta-1,3-diene", "cyclopentadiene", f"Its conjugate base has {pi_of('cp_anion')} pi electrons and is aromatic, so it is the strongest acid here."),
            ("chd", "cyclohexa-1,3-diene", "chd13", "Its conjugate base keeps an sp3 CH2, which makes it nonaromatic. The ring neither helps nor hurts."),
            ("cpe", "cyclopropene", "cyclopropene", f"Its conjugate base has {pi_of('c3_anion')} pi electrons in a flat triangle, antiaromatic. That makes it the weakest acid."),
        ],
        "base",
        "Rank these by acidity at the CH2, most acidic first.",
        "Remove H+ from the CH2 and classify the anion left behind.",
        "acidity",
        ("Most acidic", "Least acidic"),
        "Rank cyclopenta-1,3-diene, cyclohexa-1,3-diene and cyclopropene by the acidity of their CH2 hydrogens, most acidic first.",
        (
            "Cyclopentadiene, then cyclohexadiene, then cyclopropene.",
            "Acidity follows conjugate base stability. The first base is aromatic, the second nonaromatic and the third antiaromatic, so the acids rank the same way.",
            "Draw each conjugate base and run the four tests on it, because the steadier the base, the stronger the acid.",
        ),
        [
            ("reversed", ["cpe", "chd", "cpd"], "ordering_is_reversed", (
                "The right ladder read from the other end.",
                "Every comparison holds, but the track asks for the most acidic compound at the top.",
                "Put the acid with the aromatic conjugate base first.",
            )),
            ("judged-the-acid", ["chd", "cpd", "cpe"], "ordering_one_adjacent_pair_swapped", (
                "In this order cyclohexadiene comes before cyclopentadiene.",
                "Neither acid is aromatic as drawn, so judging the acids themselves cannot separate them. Their bases differ, and only cyclopentadiene's is aromatic.",
                "Remove the proton and classify each anion.",
            )),
        ],
        "A stable base makes the proton easy to lose, so argue acidity from the conjugate base. An aromatic base means a strong acid, and an antiaromatic base means a weak acid.",
        prov("ranked by the counter's class of each conjugate base, no pKa typed", OS_15_4, ["cyclopentadiene", "chd13", "cyclopropene", "cp_anion", "c6_anion", "c3_anion"]),
        ("aromaticity", "conjugate_base_stability_argument"),
    )


# ---------------------------------------------------------------------------
# u2-nmr (lesson): 2 meet at L0, 2 at rung 1
# ---------------------------------------------------------------------------

def ppm_scale() -> dict:
    """
    The chemical shift axis on its own, 10 ppm on the left to below 0 on the
    right, with the downfield and upfield ends named. It is the question
    drawing for "most shielded H", so the stem shows where to look without
    drawing any of the options.
    """
    x_of = lambda ppm: 84.0 - 7.0 * ppm  # 10 ppm at x 14, 0 ppm at x 84
    bonds = [{"x1": 10.0, "y1": 38.0, "x2": 112.0, "y2": 38.0}]
    labels = []
    for ppm in (10, 5, 0):
        x = x_of(ppm)
        bonds.append({"x1": x, "y1": 34.0, "x2": x, "y2": 42.0})
        labels.append({"x": x, "y": 54.0, "t": str(ppm), "size": 11})
    labels += [
        {"x": 106.0, "y": 54.0, "t": "ppm", "size": 10},
        {"x": 26.0, "y": 24.0, "t": "downfield", "size": 10},
        {"x": 92.0, "y": 24.0, "t": "upfield", "size": 10},
        {"x": 26.0, "y": 72.0, "t": "deshielded", "size": 10},
        {"x": 92.0, "y": 72.0, "t": "shielded", "size": 10},
    ]
    fig = {"bonds": bonds, "labels": labels}
    check_bounds(fig, "ppm scale")
    return fig


def node_nmr() -> None:
    node = "u2-nmr"
    conc = ("spectroscopy_nmr", "aromaticity")
    envs = {"bz": ("benzene", "all"), "ene": ("cyclohexene", "vinylic"), "ane": ("cyclohexane", "all")}
    mcq(
        node, "u2-nmr-meet-downfield",
        "Point to the H that shows up furthest downfield.",
        [
            ("ene", "The C=C H of cyclohexene", f"Vinylic H sit {SHIFT_RANGE['vinylic']}, downfield, but not as far as an aromatic ring pushes its H."),
            ("bz", "An H on benzene", f"The ring current of an aromatic ring deshields the H around its edge, to {SHIFT_RANGE['aromatic']}."),
            ("ane", "An H on cyclohexane", f"Plain alkyl H sit far upfield, {SHIFT_RANGE['alkyl']}."),
        ],
        most(envs, "downfield"), "bz",
        f"Aromatic H, {SHIFT_RANGE['aromatic']}, sit downfield of vinylic H because the ring current adds to the field outside the ring. Unit 6 covers the rest of NMR.",
        prov("NMR teaching table, environments classified with the Huckel counter", OS_15_7, ["benzene", "cyclohexene", "cyclohexane"]),
        struct_visual("benzene", "benzene: H around the edge"),
        ["benzene", "cyclohexene", "cyclohexane"],
        tiles={
            "bz": named("benzene", "benzene, circled H", h_on=[0]),
            "ene": named("cyclohexene", "cyclohexene, circled H", h_on=[0]),
            "ane": named("cyclohexane", "cyclohexane, circled H", h_on=[0]),
        },
        brief="A ring current deshields the H around the outside of an aromatic ring.",
        level=0, concepts=conc,
    )
    inner = h_class("ann18", "inner")
    mcq(
        node, "u2-nmr-meet-inner",
        "Place the H inside [18]annulene's ring on the spectrum.",
        [
            ("vin", cap1(SHIFT_RANGE["vinylic"]), "H on an ordinary C=C sit there. Inside an aromatic ring the ring current pushes the other way."),
            ("in", cap1(SHIFT_RANGE["inner"]), f"Inside the ring the induced field opposes the applied one, so it shields those H and pushes them below 0 ppm. {INNER['ann18']}."),
            ("aro", cap1(SHIFT_RANGE["aromatic"]), "The outside H sit there. Inside the loop the ring current shields instead of deshields."),
        ],
        {"inner": "in", "aromatic": "aro", "vinylic": "vin"}.get(inner or ""), "in",
        "The ring current deshields H outside an aromatic ring and shields H inside it. [18]Annulene's inner H land below 0 ppm. Only an aromatic ring has a ring current, so that reading is a sign the ring is aromatic.",
        prov("NMR teaching table; inner H list authored", OS_15_7, ["ann18"]),
        struct_visual("ann18", "[18]annulene, inner H circled", mark_inner=True),
        ["ann18"],
        brief="Inside the ring, the ring current works against the magnet's field.",
        level=0, concepts=conc,
    )
    envs2 = {"inner": ("ann18", "inner"), "bz": ("benzene", "all"), "ane": ("cyclohexane", "all")}
    mcq(
        node, "u2-nmr-shielded",
        "Tap the most shielded H.",
        [
            ("bz", "An H on benzene", "Outside the ring the ring current deshields. Benzene's H come out downfield."),
            ("ane", "An H on cyclohexane", f"Alkyl H are upfield, {SHIFT_RANGE['alkyl']}, but still above 0 ppm."),
            ("inner", "An inner H of [18]annulene", f"Inside an aromatic ring the ring current shields. These H sit {SHIFT_RANGE['inner']}, further upfield than any alkyl H."),
        ],
        most(envs2, "upfield"), "inner",
        "Shielding inside the ring is stronger than anything an alkyl H gets, so [18]annulene's inner H sit below 0 ppm.",
        prov("NMR teaching table", OS_15_7, ["ann18", "benzene", "cyclohexane"]),
        {"kind": "structure", "figure": ppm_scale(), "name": "the ppm scale: more shielded is further right"},
        ["ann18", "benzene", "cyclohexane"],
        tiles={
            "bz": named("benzene", "benzene, circled H", h_on=[0]),
            "ane": named("cyclohexane", "cyclohexane, circled H", h_on=[0]),
            "inner": named("ann18", "[18]annulene, inner H circled", mark_inner=True),
        },
        concepts=conc,
    )
    cot_cls = h_class("cot", "all")
    mcq(
        node, "u2-nmr-cot",
        "Place cyclooctatetraene's H on the spectrum.",
        [
            ("aro", cap1(SHIFT_RANGE["aromatic"]), "That band needs a ring current, which only an aromatic ring has. COT is a nonaromatic tub."),
            ("vin", cap1(SHIFT_RANGE["vinylic"]), "The tub has no ring current. Its H behave like the vinylic H on four ordinary C=C bonds."),
            ("alk", cap1(SHIFT_RANGE["alkyl"]), "Every COT carbon is sp2 in a C=C. Alkyl H sit on sp3 carbons."),
        ],
        {"aromatic": "aro", "vinylic": "vin", "alkyl": "alk"}.get(cot_cls or ""), "vin",
        "NMR can tell aromatic from not. COT's H appear in the vinylic band, which is evidence it is a nonaromatic tub.",
        prov("NMR teaching table; the counter's nonaromatic verdict (planarity authored) puts COT's H in the vinylic row", OS_15_7, ["cot"]),
        pair_visual(("cot", "cyclooctatetraene"), ("benzene", "benzene")),
        ["cot", "benzene"],
        concepts=conc,
    )
    # Level 2 (23 Oct audit, section 6): two ideas at once, read off the table.
    def bands(name: str) -> set:
        out = {h_class(name, "all")}
        if h_class(name, "inner"):
            out.add("inner")
        return out

    both = {"bz": "benzene", "cot": "cot", "ann18": "ann18", "ane": "cyclohexane"}
    if any(None in bands(nm) for nm in both.values()):
        fail("u2-nmr-both-ends: an option sits outside the teaching table")
    both_hits = [o for o, nm in both.items() if {"aromatic", "inner"} <= bands(nm)]
    mcq(
        node, "u2-nmr-both-ends",
        "One spectrum shows H both above 6.5 ppm and below 0 ppm. Choose its ring.",
        [
            ("bz", "Benzene", f"Benzene's H all sit outside its ring, {SHIFT_RANGE['aromatic']}. It has no H inside to be shielded."),
            ("cot", "Cyclooctatetraene", f"COT is a nonaromatic tub with no ring current. Its H sit in the vinylic band, {SHIFT_RANGE['vinylic']}."),
            ("ane", "Cyclohexane", f"With no pi bonds, it has no ring current. These are alkyl H, {SHIFT_RANGE['alkyl']}."),
            ("ann18", "[18]Annulene", f"The ring current deshields its outer H, {SHIFT_RANGE['aromatic']}, and shields its inner H, {SHIFT_RANGE['inner']}. Both ends need a ring current and H inside the ring."),
        ],
        both_hits[0] if len(both_hits) == 1 else None, "ann18",
        "One ring current does both. It deshields the H outside an aromatic ring and shields the H inside. [18]Annulene has H in both places, so its spectrum shows both ends.",
        prov("NMR teaching table; inner H list authored", OS_15_7, ["benzene", "cot", "ann18", "cyclohexane"]),
        {"kind": "structure", "figure": ppm_scale(), "name": "the ppm scale: more shielded is further right"},
        ["benzene", "cot", "ann18", "cyclohexane"],
        tiles={
            "bz": named("benzene", "benzene"),
            "cot": named("cot", "cyclooctatetraene"),
            "ane": named("cyclohexane", "cyclohexane"),
            "ann18": named("ann18", "[18]annulene"),
        },
        level=L2, concepts=conc,
    )
    band = {"thi": ("thiophene", "all"), "dhf": ("dihydrofuran", "vinylic"), "cot": ("cot", "all"), "chd": ("chd13", "vinylic")}
    mcq(
        node, "u2-nmr-thiophene",
        "Find the ring whose C=C H show up in the aromatic band, 6.5 to 8 ppm.",
        [
            ("dhf", "2,3-Dihydrofuran", f"Its C=C H are vinylic, {SHIFT_RANGE['vinylic']}. The two sp3 CH2 carbons break the loop, so there is no ring current."),
            ("thi", "Thiophene", f"Thiophene is aromatic, with {pi_of('thiophene')} pi electrons, one S pair included. Its ring current pushes its H to {SHIFT_RANGE['aromatic']}."),
            ("cot", "Cyclooctatetraene", "As a nonaromatic tub with no ring current, it keeps its H in the vinylic band."),
            ("chd", "Cyclohexa-1,3-diene", f"Two sp3 CH2 carbons break the loop. Its C=C H are vinylic, {SHIFT_RANGE['vinylic']}."),
        ],
        most(band, "downfield"), "thi",
        "Classify the ring first, then read the band. Only an aromatic ring has a ring current, and only its H reach the aromatic band. Thiophene is aromatic and the other three are not, so only thiophene's H reach the aromatic band.",
        prov("NMR teaching table, environments classified with the Huckel counter", OS_15_7, ["thiophene", "dihydrofuran", "cot", "chd13"]),
        {"kind": "structure", "figure": ppm_scale(), "name": "the ppm scale: more shielded is further right"},
        ["thiophene", "dihydrofuran", "cot", "chd13"],
        tiles={
            "dhf": smi_named(SPECIES["dihydrofuran"][0], "2,3-dihydrofuran", "u2-nmr-thiophene::dhf"),
            "thi": named("thiophene", "thiophene"),
            "cot": named("cot", "cyclooctatetraene"),
            "chd": smi_named(SPECIES["chd13"][0], "cyclohexa-1,3-diene", "u2-nmr-thiophene::chd"),
        },
        level=L2, concepts=conc,
    )


# ---------------------------------------------------------------------------
# u2-nomen (practice, branch side quest, 12)
# ---------------------------------------------------------------------------

def ring_distance(smi: str, group_smarts: str) -> dict[int, int]:
    """Graph distance (bonds) from the ring carbon that holds the first match of `group_smarts` to every ring atom."""
    m = mol(smi)
    ring = set(m.GetRingInfo().AtomRings()[0])
    hit = m.GetSubstructMatch(Chem.MolFromSmarts(group_smarts))
    if not hit:
        fail(f"no {group_smarts} in {smi}")
    ipso = [n.GetIdx() for n in m.GetAtomWithIdx(hit[0]).GetNeighbors() if n.GetIdx() in ring]
    if len(ipso) != 1:
        fail(f"{group_smarts} does not sit on the ring in {smi}")
    return {i: (0 if i == ipso[0] else len(Chem.GetShortestPath(m, ipso[0], i)) - 1) for i in ring}


def charge_sites(smi: str, group_smarts: str) -> set[str]:
    """
    Where a pi donor puts negative charge, or a pi acceptor takes positive charge:
    the ring carbons an ODD number of bonds from the carbon holding the group
    (the arrow pushing alternates round the ring). 1 bond is ortho, 3 is para.
    """
    names = {1: "ortho", 2: "meta", 3: "para"}
    return {names[d] for d in ring_distance(smi, group_smarts).values() if d % 2 == 1}


def node_nomen() -> None:
    node = "u2-nomen"
    conc = ("iupac_nomenclature",)
    page = OS_15_1
    BZ = "c1ccccc1"
    REL_OPT = {"ortho": "o", "meta": "m", "para": "p"}

    def ref() -> dict:
        return {"kind": "structure", "figure": figure(BZ), "name": "benzene, the parent ring"}

    # 30 Nov 2026 (UNIT-2-PLAN, u2-nomen, the plan's proposal built): the lesson keeps 14 items. Levels follow the
    # plan: the two resonance items are L0, the context and naming items L1, the four name-to-structure items L2.
    LEVEL = {"u2-nom-res-donor": 0, "u2-nom-res-wd": 0, "u2-nom-benzoic-subs": L2, "u2-nom-nitroaniline": L2,
             "u2-nom-chlorotoluene": L2, "u2-nom-alphabetical": L2}

    def nmcq(id, prompt, options, derived, correct, expl, visual, tiles=None, names=None, brief=None):
        for o, (s, n) in (names or {}).items():
            check_name(s, n, f"{id}::{o}")
        mcq(node, id, prompt, options, derived, correct, expl,
            prov("names checked by OPSIN round trip; o/m/p from ring path distance; charge sites from ring distance", page, []),
            visual, [], tiles=tiles, brief=brief, level=LEVEL.get(id, 1), concepts=conc)

    def pos_key(sites: set[str]) -> str | None:
        return {frozenset({"ortho", "para"}): "op", frozenset({"meta"}): "m"}.get(frozenset(sites))

    # ---- context first: why the position matters (resonance, donors, acceptors, SNAr) ----
    anisole = "COc1ccccc1"
    def on_ring(smi: str, first: int, caption: str) -> dict:
        at: dict[int, tuple[float, float]] = {}
        fig = figure(smi, where=at)
        return {"kind": "structure", "figure": oc.numbered(fig, [at[i] for i in oc.ring_from(smi, first)]), "name": caption}

    donor = [("m", "C3 and C5", "Those are the meta carbons, two bonds from the OCH3 carbon. Because the charge moves in steps of one double bond, it skips them."),
             ("part", "C2 and C6", "That is part of the set. The charge moves two carbons with each push, so follow it all the way round the ring."),
             ("ipso", "C1, the carbon on the OCH3", "C1 keeps four bonds in every form, so it never holds the charge. The charge starts next door to it."),
             ("op", "C2, C4 and C6", "The pair moves a double bond over each time, so the charge lands one bond (ortho) and three bonds (para) from the OCH3 carbon.")]
    nmcq("u2-nom-res-donor", "Pick the carbons that turn negative when the O pair spreads into anisole's ring.",
         donor, oc.carbon_answer(donor, oc.carbons_at(charge_sites(anisole, "[OX2]([CH3])c"))), "op",
         "A donor like OCH3 or OH puts negative charge on the ortho and para carbons. That is why o and p are the positions that matter.",
         on_ring(anisole, 2, "anisole, numbered"))
    nitrobz = "[O-][N+](=O)c1ccccc1"
    puller = [("m", "C3 and C5", "Those are the meta carbons, two bonds from the nitro carbon. The positive charge skips them, so they are the least electron poor."),
              ("op", "C2, C4 and C6", "Pulling the pair toward N moves a double bond over each time, so the positive charge lands one and three bonds from the nitro carbon."),
              ("part", "C2 and C6", "That is part of the set. The positive charge moves two carbons with each push, so follow it all the way round the ring."),
              ("ipso", "C1, the carbon on the NO2", "C1 keeps four bonds in every form, so the positive charge never lands on it.")]
    nmcq("u2-nom-res-wd", "Pick the carbons that nitro leaves electron poor by resonance.",
         puller, oc.carbon_answer(puller, oc.carbons_at(charge_sites(nitrobz, "[N+](=O)[O-]"))), "op",
         "An acceptor like NO2 makes the ortho and para carbons electron poor. Meta is left as the least poor position. The positive charge skips meta, so meta keeps more of its electrons.",
         on_ring(nitrobz, 3, "nitrobenzene, numbered"))
    tol = "Cc1ccccc1"
    tolnit = {"o": ("Cc1ccccc1[N+](=O)[O-]", "2-nitrotoluene"), "p": ("Cc1ccc([N+](=O)[O-])cc1", "4-nitrotoluene"), "m": ("Cc1cccc([N+](=O)[O-])c1", "3-nitrotoluene")}
    for k in ("o", "p", "m"):
        check_name(tolnit[k][0], tolnit[k][1], f"u2-nom-eas-donor::{k}")
    donor_sites = {relation(tolnit[k][0]) for k in ("o", "p")} & charge_sites(tol, "[CH3]c")
    nmcq("u2-nom-eas-donor", "CH3 donates electrons. Say where nitrating toluene mainly puts NO2.",
         [("eq", "An equal mix of o, m and p", "A donor steers the attack. The ortho and para carbons are the richest in electrons. They win."),
          ("m", "Meta (3-nitrotoluene)", "The donor leaves meta without extra electron density. That makes it the minor product."),
          ("op", "Ortho and para (2- and 4-)", "The donor makes ortho and para the most electron rich carbons, so the electrophile adds there.")],
         "op" if donor_sites == {"ortho", "para"} else None, "op",
         "Donors direct electrophilic substitution to ortho and para. You would name the products 2- or o-nitrotoluene and 4- or p-nitrotoluene. Ortho and para get the attack because the donor puts its negative charge there. The same donor also makes toluene nitrate faster than benzene.",
         {"kind": "structure", "figure": figure(tol), "name": "toluene"})
    bromo = {"o": ("[O-][N+](=O)c1ccccc1Br", "1-bromo-2-nitrobenzene"), "p": ("[O-][N+](=O)c1ccc(Br)cc1", "1-bromo-4-nitrobenzene"), "m": ("[O-][N+](=O)c1cccc(Br)c1", "1-bromo-3-nitrobenzene")}
    wd_meta = [k for k, (s, _) in bromo.items() if relation(s) == "meta" and "meta" not in charge_sites(nitrobz, "[N+](=O)[O-]")]
    nmcq("u2-nom-eas-wd", "NO2 pulls electrons. Pick the main product of brominating nitrobenzene.",
         [("o", "1-Bromo-2-nitrobenzene", "Ortho is one of the electron poor carbons. The electrophile avoids it."),
          ("p", "1-Bromo-4-nitrobenzene", "Para is electron poor as well. The electrophile avoids it too."),
          ("m", "1-Bromo-3-nitrobenzene", "Meta is the least electron poor carbon, so the electrophile adds there. The 1,3 pattern is m-bromonitrobenzene.")],
         wd_meta[0] if len(wd_meta) == 1 else None, "m",
         "Acceptors direct electrophilic substitution to meta. The product is 1-bromo-3-nitrobenzene, m-bromonitrobenzene. Meta wins because it is the least electron poor carbon.",
         {"kind": "structure", "figure": figure(nitrobz), "name": "nitrobenzene"},
         tiles={k: smi_named(s, n, f"u2-nom-eas-wd::{k}") for k, (s, n) in bromo.items()})
    # ---- the exception and the ranking: halogens, and which ring reacts fastest ----
    clbz = "Clc1ccccc1"
    nmcq("u2-nom-eas-halogen", "Cl pulls electrons but has lone pairs. Say where nitrating chlorobenzene puts NO2.",
         [("m", "Meta", "Cl does have lone pairs to share with the ring. They put charge on ortho and para. Meta is not where it steers."),
          ("none", "Nowhere, the ring will not react", "Cl slows the reaction but does not stop it. It still reacts, only more slowly than benzene."),
          ("op", "Ortho and para", "Cl's lone pairs put charge on the ortho and para carbons, so it steers there even though it slows the ring.")],
         pos_key(charge_sites(clbz, "[Cl]c")), "op",
         "Halogens are the exception. They slow the ring down (deactivating) but still direct ortho and para, because their lone pairs share into the ring.",
         {"kind": "structure", "figure": figure(clbz), "name": "chlorobenzene"})
    rate = {"tol": ("Cc1ccccc1", "toluene"), "bz": ("c1ccccc1", "benzene"), "nb": ("[O-][N+](=O)c1ccccc1", "nitrobenzene")}

    def rate_score(smi: str) -> int:
        m = mol(smi)
        if m.HasSubstructMatch(Chem.MolFromSmarts("[N+](=O)[O-]")):
            return -1
        return 1 if m.HasSubstructMatch(Chem.MolFromSmarts("[CH3]c")) else 0
    top = max(rate_score(x) for x, _ in rate.values())
    fastest = [k for k, (x, _) in rate.items() if rate_score(x) == top]
    nmcq("u2-nom-rate", "NO2+ attacks a ring. Pick the ring that nitrates fastest.",
         [("nb", "Nitrobenzene", "NO2 pulls electrons out, leaving this ring the poorest at attacking. It nitrates slowest."),
          ("bz", "Benzene", "Benzene is the baseline. A donor on the ring makes it react faster than this."),
          ("tol", "Toluene", "CH3 donates electrons. The ring is richer than benzene and nitrates fastest.")],
         fastest[0] if len(fastest) == 1 else None, "tol",
         "Donors activate the ring, so it reacts faster than benzene. Acceptors deactivate it, so it reacts slower. Here the order from fastest to slowest is toluene, benzene, nitrobenzene.",
         {"kind": "structure", "figure": figure("O=[N+]=O"), "name": "NO2+, the attacking group"},
         tiles={k: smi_named(x, n, f"u2-nom-rate::{k}") for k, (x, n) in rate.items()})
    snar = {"cl": ("Clc1ccccc1", "chlorobenzene"), "m": ("Clc1cccc([N+](=O)[O-])c1", "1-chloro-3-nitrobenzene"), "p": ("Clc1ccc([N+](=O)[O-])cc1", "1-chloro-4-nitrobenzene")}
    snar_ok = [k for k, (s, _) in snar.items() if k != "cl" and relation(s) in ("ortho", "para")]
    nmcq("u2-nom-snar", "A nucleophile replaces Cl only if NO2 can hold the charge. Pick the ring that reacts.",
         [("cl", "Chlorobenzene", "With no group to take the negative charge, the ring does not react."),
          ("p", "1-Chloro-4-nitrobenzene", "NO2 sits para to Cl. It can take the negative charge that builds up, so this ring reacts."),
          ("m", "1-Chloro-3-nitrobenzene", "Here NO2 sits meta to Cl. The negative charge skips the meta carbon, so NO2 cannot help from there.")],
         snar_ok[0] if len(snar_ok) == 1 else None, "p",
         "In nucleophilic aromatic substitution an acceptor must be ortho or para to the leaving group. Meta does not help, because the negative charge skips the meta carbon.",
         ref(), brief="NO2 must be ortho or para to the Cl",
         tiles={k: smi_named(s, n, f"u2-nom-snar::{k}") for k, (s, n) in snar.items()})
    cnt = "Cc1ccc(Cl)cc1[N+](=O)[O-]"
    cm = mol(cnt)
    cring = set(cm.GetRingInfo().AtomRings()[0])
    ring_groups = sum(1 for a in cring if any(n.GetIdx() not in cring for n in cm.GetAtomWithIdx(a).GetNeighbors()))
    nmcq("u2-nom-why-numbers", "This is 4-chloro-2-nitrotoluene. Pick the reason its name uses numbers, not o, m or p.",
         [("cl", "Halogens always take numbers", "Halogens take o, m or p in a two group name like p-dichlorobenzene. The group count decides here."),
          ("no", "Nitro groups always take numbers", "Nitro can be o, m or p too, as in m-dinitrobenzene. The group count decides here."),
          ("three", "Three groups are on the ring", "An o, m or p name compares exactly two groups. With three or more, number the ring.")],
         "three" if ring_groups >= 3 else None, "three",
         "Use o, m or p only when two groups are on the ring. With three or more, give each group a number.",
         {"kind": "structure", "figure": figure(cnt), "name": "4-chloro-2-nitrotoluene"},
         names={"three": (cnt, "4-chloro-2-nitrotoluene")})

    # ---- the names themselves ----
    ox = "Cc1ccccc1C"
    mx = "Cc1cccc(C)c1"
    px = "Cc1ccc(C)cc1"
    nmcq("u2-nom-xylene", "Name this dimethylbenzene.",
         [("m", "m-Xylene", "Meta means one carbon between the two groups (1,3). These two methyls are on neighbouring carbons."),
          ("o", "o-Xylene", "The two methyls sit on neighbouring ring carbons. Neighbours are 1,2, ortho."),
          ("p", "p-Xylene", "Para means straight across the ring, 1,4. These methyls are next to each other.")],
         REL_OPT.get(relation(ox) or ""), "o",
         "Ortho is 1,2 (next door), meta is 1,3 (one carbon between), para is 1,4 (across the ring).",
         {"kind": "structure", "figure": figure(ox), "name": "a dimethylbenzene"},
         names={"o": (ox, "o-xylene"), "m": (mx, "m-xylene"), "p": (px, "p-xylene")})
    brcl = "Brc1cccc(Cl)c1"
    nmcq("u2-nom-meta", "Pick the prefix for this substitution pattern.",
         [("o", "ortho", "Ortho is 1,2. Count the ring bonds between the two groups. There are two here. Ortho has one."),
          ("p", "para", "Para is straight across the ring, three bonds apart. These groups are two bonds apart."),
          ("m", "meta", "The groups are two ring bonds apart, with one carbon between them. That is 1,3, meta.")],
         REL_OPT.get(relation(brcl) or ""), "m",
         "Count the ring bonds between the two groups. One is ortho, two is meta, three is para.",
         {"kind": "structure", "figure": figure(brcl), "name": "a disubstituted benzene"},
         names={"m": (brcl, "1-bromo-3-chlorobenzene")})
    common = {"phenol": ("Oc1ccccc1", "phenol"), "anisole": ("COc1ccccc1", "anisole"), "aniline": ("Nc1ccccc1", "aniline")}
    nmcq("u2-nom-phenol", "Name this compound.",
         [("anisole", "Anisole", "Anisole has a methoxy group, O-CH3, on the ring. This O carries an H."),
          ("aniline", "Aniline", "Aniline has NH2 on the ring. This group is OH."),
          ("phenol", "Phenol", "An OH group on a benzene ring is phenol.")],
         key_by_name("Oc1ccccc1", {o: n for o, (_, n) in common.items()}), "phenol",
         "Phenol is benzene with OH, aniline with NH2, anisole with OCH3.",
         {"kind": "structure", "figure": figure("Oc1ccccc1"), "name": "a monosubstituted benzene"},
         names={o: v for o, v in common.items()})
    carb = {"ald": ("O=Cc1ccccc1", "benzaldehyde"), "ket": ("CC(=O)c1ccccc1", "acetophenone"), "acid": ("OC(=O)c1ccccc1", "benzoic acid")}
    nmcq("u2-nom-benzoic", "Name this compound.",
         [("acid", "Benzoic acid", "A COOH group on benzene makes benzoic acid."),
          ("ald", "Benzaldehyde", "An aldehyde has an H on the carbonyl carbon. This one has an OH."),
          ("ket", "Acetophenone", "Acetophenone has CH3 on the carbonyl carbon. This one has an OH.")],
         key_by_name("OC(=O)c1ccccc1", {o: n for o, (_, n) in carb.items()}), "acid",
         "COOH on benzene is benzoic acid. Read what sits on the carbonyl carbon. It will be H, CH3 or OH.",
         {"kind": "structure", "figure": figure(carb["acid"][0]), "name": "a monosubstituted benzene"},
         names=carb)
    # ---- phenyl or benzyl, and the parent names an exam asks for ----
    bz_t = {"bn": ("ClCc1ccccc1", "benzyl chloride"), "cb": ("Clc1ccccc1", "chlorobenzene"), "ct": ("Cc1ccccc1Cl", "2-chlorotoluene")}
    nmcq("u2-nom-benzyl", "Benzyl is C6H5CH2. Find benzyl chloride.",
         [("cb", "Chlorobenzene", "Cl sits straight on the ring here. Benzyl needs a CH2 in between."),
          ("ct", "2-Chlorotoluene", "Cl is on the ring, with the CH3 as a separate group. Benzyl has Cl on the CH2."),
          ("bn", "Benzyl chloride", "The ring carries a CH2 with the Cl on it. Ring plus CH2 is benzyl.")],
         key_by_structure("benzyl chloride", {o: smi for o, (smi, _) in bz_t.items()}), "bn",
         "Phenyl is the ring itself as a branch, C6H5. Benzyl is the ring plus one CH2, C6H5CH2.",
         ref(), tiles={o: smi_named(x, n, f"u2-nom-benzyl::{o}") for o, (x, n) in bz_t.items()})
    pe = "OCCc1ccccc1"
    pe_n = {"bo": "benzyl alcohol", "ph": "phenol", "pe": "2-phenylethanol"}
    nmcq("u2-nom-phenyl", "Name this compound. The ring is a branch.",
         [("pe", "2-Phenylethanol", "Phenyl is the ring as a branch, with two CH2 carbons leading to the OH. That makes ethanol the parent."),
          ("bo", "Benzyl alcohol", "Benzyl alcohol has only one CH2 between the ring and the OH. This one has two."),
          ("ph", "Phenol", "Phenol has OH straight on the ring. Here CH2CH2 sits between them.")],
         key_by_name(pe, pe_n), "pe",
         "When the chain is the parent, the ring is a phenyl branch. Number the chain from the OH end.",
         {"kind": "structure", "figure": figure(pe), "name": "a phenyl branch on a chain"},
         names={"pe": (pe, pe_n["pe"])})
    # 30 Nov 2026 (UNIT-2-PLAN): the four L2 items ask name to structure, the direction the Act 2 exam asks.
    pa = {"a": ("Cc1cc(C(=O)O)ccc1Br", "4-bromo-3-methylbenzoic acid"), "b": ("Cc1ccc(C(=O)O)cc1Br", "3-bromo-4-methylbenzoic acid"),
          "c": ("Cc1ccc(C(=O)O)c(Br)c1", "2-bromo-4-methylbenzoic acid")}
    nmcq("u2-nom-benzoic-subs", "Pick 3-bromo-4-methylbenzoic acid.",
         [("a", "The Br para to COOH", "This ring swaps the two groups. The CH3 sits meta to COOH and the Br para, which is 4-bromo-3-methyl."),
          ("b", "The Br meta and the CH3 para to COOH", "COOH carbon is C1. Br is two bonds round at C3 and CH3 is straight across at C4."),
          ("c", "The Br next to COOH", "Here the Br sits right beside the COOH carbon, at C2. The name puts it at C3, with one carbon between.")],
         key_by_structure(pa["b"][1], {k: s for k, (s, _) in pa.items()}), "b",
         "The principal group (COOH) takes C1. Read each number as a count of ring bonds from that carbon: 3 is meta, 4 is para.",
         ref(), tiles={k: smi_named(s, n, f"u2-nom-benzoic-subs::{k}") for k, (s, n) in pa.items()},
         brief="Start at the COOH carbon, C1, and count round to each group.")
    dn = "Oc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]"
    dn_n = {"a": "2,5-dinitrophenol", "b": "3,5-dinitrophenol", "c": "2,4-dinitrophenol"}
    nmcq("u2-nom-dinitrophenol", "Name this compound.",
         [("c", "2,4-Dinitrophenol", "OH is C1. Count from there and one NO2 is next door at C2, the other straight across at C4."),
          ("a", "2,5-Dinitrophenol", "The second NO2 is straight across from the OH, which is C4, not C5."),
          ("b", "3,5-Dinitrophenol", "Both NO2 would be meta to the OH. The drawing has one right next door.")],
         key_by_name(dn, dn_n), "c",
         "Phenol's OH carbon is C1. Number toward the nearest group to get the lowest locants, 2,4.",
         {"kind": "structure", "figure": figure(dn), "name": "a dinitrophenol"},
         names={"c": (dn, dn_n["c"])})
    na = {"a": ("Nc1ccc([N+](=O)[O-])cc1", "4-nitroaniline"), "b": ("Nc1cccc([N+](=O)[O-])c1", "3-nitroaniline"),
          "c": ("Nc1ccccc1[N+](=O)[O-]", "2-nitroaniline")}
    nmcq("u2-nom-nitroaniline", "Pick 3-nitroaniline. Nitro is only a prefix.",
         [("c", "NO2 next to the NH2", "Next door to the NH2 carbon is C2, which is 2-nitroaniline."),
          ("b", "NO2 meta to the NH2", "Aniline's NH2 carbon is C1. Two ring bonds round is C3, one carbon between, which is meta."),
          ("a", "NO2 across from the NH2", "Straight across the ring from the NH2 carbon is C4, which is 4-nitroaniline.")],
         key_by_structure(na["b"][1], {k: s for k, (s, _) in na.items()}), "b",
         "Aniline is benzene with NH2. The amine outranks nitro, so it is the parent and its carbon is C1. Nitro is a numbered prefix, and C3 is meta.",
         ref(), tiles={k: smi_named(s, n, f"u2-nom-nitroaniline::{k}") for k, (s, n) in na.items()})
    nmcq("u2-nom-anisole", "Name this compound.",
         [("tol", "Toluene", "Toluene has CH3 on the ring. This group has an O between the ring and the CH3."),
          ("ph", "Phenol", "Phenol is OH on the ring. This O carries a CH3 where phenol has an H."),
          ("an", "Anisole", "Methoxy (OCH3) on benzene is anisole.")],
         key_by_name("COc1ccccc1", {"tol": "toluene", "ph": "phenol", "an": "anisole"}), "an",
         "Anisole is benzene with OCH3. Phenol has OH, toluene has CH3.",
         {"kind": "structure", "figure": figure("COc1ccccc1"), "name": "a monosubstituted benzene"},
         names={"an": ("COc1ccccc1", "anisole")})
    nmcq("u2-nom-benzaldehyde", "Name this compound.",
         [("ald", "Benzaldehyde", "CHO on benzene, with an H on the carbonyl carbon, is benzaldehyde."),
          ("ket", "Acetophenone", "Acetophenone has a CH3 on the carbonyl carbon. This one has an H."),
          ("acid", "Benzoic acid", "Benzoic acid has an OH on the carbonyl carbon. This one has an H.")],
         key_by_name("O=Cc1ccccc1", {"ald": "benzaldehyde", "ket": "acetophenone", "acid": "benzoic acid"}), "ald",
         "Read what sits on the carbonyl carbon. H is benzaldehyde, CH3 is acetophenone, OH is benzoic acid.",
         {"kind": "structure", "figure": figure("O=Cc1ccccc1"), "name": "a monosubstituted benzene"},
         names={"ald": ("O=Cc1ccccc1", "benzaldehyde")})
    cp = {"4": ("Oc1ccc(Cl)cc1", "4-chlorophenol"), "3": ("Oc1cccc(Cl)c1", "3-chlorophenol"), "2": ("Oc1ccccc1Cl", "2-chlorophenol")}
    rel4 = relation(cp["4"][0])
    nmcq("u2-nom-chlorophenol", "Name this compound.",
         [("c3", "3-Chlorophenol", "The OH carbon is C1. Count round to the Cl. It is three ring bonds away, at C4."),
          ("c2", "2-Chlorophenol", "C2 is next door to the OH carbon. This Cl is straight across."),
          ("c4", "4-Chlorophenol", "Phenol's OH carbon is C1. The Cl sits straight across the ring at C4, which is para.")],
         {"para": "c4", "meta": "c3", "ortho": "c2"}.get(rel4 or ""), "c4",
         "When the parent is phenol, the OH carbon is C1 and the other group gets the lowest number from there.",
         {"kind": "structure", "figure": figure(cp["4"][0]), "name": "a chlorophenol"},
         names={"c4": cp["4"], "c3": cp["3"], "c2": cp["2"]})
    ct = {"2": ("Cc1ccccc1Cl", "2-chlorotoluene"), "3": ("Cc1cccc(Cl)c1", "3-chlorotoluene"), "4": ("Cc1ccc(Cl)cc1", "4-chlorotoluene")}
    nmcq("u2-nom-chlorotoluene", "Pick 2-chlorotoluene.",
         [("t4", "Cl across from the CH3", "C4 is straight across from the methyl carbon. That ring is 4-chlorotoluene."),
          ("t2", "Cl next to the CH3", "Toluene's CH3 carbon is C1. The neighbouring carbon is C2, which is ortho."),
          ("t3", "Cl one carbon away from the CH3", "C3 has one carbon between it and the CH3 carbon. That ring is 3-chlorotoluene.")],
         key_by_structure(ct["2"][1], {"t2": ct["2"][0], "t3": ct["3"][0], "t4": ct["4"][0]}), "t2",
         "With toluene as the parent, the CH3 carbon is C1, so C2 is the carbon right next to it.",
         ref(), tiles={"t2": smi_named(*ct["2"], "u2-nom-chlorotoluene::t2"), "t3": smi_named(*ct["3"], "u2-nom-chlorotoluene::t3"),
                       "t4": smi_named(*ct["4"], "u2-nom-chlorotoluene::t4")})
    tbt = "Cc1c(Br)cc(Br)cc1Br"
    tn = {"246": "2,4,6-tribromotoluene", "345": "3,4,5-tribromotoluene", "245": "2,4,5-tribromotoluene"}
    nmcq("u2-nom-tribromo", "Name this compound.",
         [("345", "3,4,5-Tribromotoluene", "Nothing in this name sits next to the CH3 carbon. The drawing has two Br groups beside it."),
          ("246", "2,4,6-Tribromotoluene", "CH3 carbon is C1. Both neighbours (C2, C6) and the carbon across (C4) carry Br."),
          ("245", "2,4,5-Tribromotoluene", "Both carbons beside the CH3 carbon hold Br here. That makes the numbers 2 and 6, where this name says 2 and 5.")],
         key_by_name(tbt, tn), "246",
         "Toluene is the parent, so the CH3 carbon is C1. Then number the way that gives the lowest locants, 2,4,6.",
         {"kind": "structure", "figure": figure(tbt), "name": "a tribromotoluene"},
         names={"246": (tbt, "2,4,6-tribromotoluene")})
    # Name to structure cannot test the alphabetical tie-break itself (2-ethyl-1-methyl draws the same ring), so this
    # item now asks the ring the name describes; the tie-break is in the u2-nom-slip-alpha mix-up.
    em = {"a": ("CCc1cccc(C)c1", "1-ethyl-3-methylbenzene"), "b": ("CCc1ccccc1C", "1-ethyl-2-methylbenzene"),
          "c": ("CCc1ccc(C)cc1", "1-ethyl-4-methylbenzene")}
    nmcq("u2-nom-alphabetical", "Pick 1-ethyl-3-methylbenzene. Neither group is a parent name.",
         [("b", "The two groups next door", "Next door is 1,2. This ring is 1-ethyl-2-methylbenzene."),
          ("c", "The two groups straight across", "Straight across is 1,4. This ring is 1-ethyl-4-methylbenzene."),
          ("a", "One carbon between the groups", "Ethyl comes first alphabetically, so it takes C1. Methyl at C3 has one carbon between, which is meta.")],
         key_by_structure(em["a"][1], {k: s for k, (s, _) in em.items()}), "a",
         "With no parent group, alphabetical order gives the first prefix C1. Then count ring bonds to the other group: 3 means one carbon between.",
         ref(), tiles={k: smi_named(s, n, f"u2-nom-alphabetical::{k}") for k, (s, n) in em.items()})

    # 30 Nov 2026 (UNIT-2-PLAN, u2-nomen): nine items leave the lesson for the Unit 2 guide and the section deck.
    # They are kept as data in U2_NOMEN_CARDS so the guide can still quote them word for word.
    MOVED = ("u2-nom-rate", "u2-nom-xylene", "u2-nom-anisole", "u2-nom-benzaldehyde", "u2-nom-benzyl", "u2-nom-phenyl",
             "u2-nom-chlorophenol", "u2-nom-dinitrophenol", "u2-nom-tribromo")
    NOMEN_CARDS["u2-nomen"] = [e for e in POOLS[node] if e["id"] in MOVED]
    POOLS[node] = [e for e in POOLS[node] if e["id"] not in MOVED]
    if len(NOMEN_CARDS["u2-nomen"]) != len(MOVED):
        fail("u2-nomen: a moved item is missing")
    # The plan's order: context first (six), then naming (four at L1, four at L2). u2-nom-why-numbers is generated
    # among the context items, so it is moved behind them here.
    order = ["u2-nom-res-donor", "u2-nom-res-wd", "u2-nom-eas-donor", "u2-nom-eas-wd", "u2-nom-eas-halogen", "u2-nom-snar",
             "u2-nom-why-numbers", "u2-nom-meta", "u2-nom-phenol", "u2-nom-benzoic", "u2-nom-benzoic-subs",
             "u2-nom-nitroaniline", "u2-nom-chlorotoluene", "u2-nom-alphabetical"]
    by_id = {e["id"]: e for e in POOLS[node]}
    if sorted(by_id) != sorted(order):
        fail(f"u2-nomen: kept items {sorted(by_id)} are not the plan's fourteen")
    else:
        POOLS[node] = [by_id[i] for i in order]


# ---------------------------------------------------------------------------
# Round 2 (2026-10-17): a produce step and a connect step for the lessons, a
# drawing in each run, and runs that reach their non-MCQ items before the top
# tier ends them. Same rules as above: every answer from the counter or RDKit.
# ---------------------------------------------------------------------------

def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str,
         want: str, why: str, look_at: str, explanation: str, provenance: str, uses: list[str]) -> None:
    """
    One "Draw it" entry (beats/draw), in Unit 1's shape. `answer` is a SPECIES
    key; the counter must give it the class `want`, or nothing is written.
    Graded on the standard InChI RDKit writes here, stereo off.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    r = H(answer)
    if r["klass"] != want:
        fail(f"{id}: the drawing asks for a {want} species, the counter calls {answer} {r['klass']}")
    smi = canon(r["smi"])
    if Chem.GetFormalCharge(mol(smi)) == 0:
        check_name(smi, answer_name, id)
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": ["aromaticity"], "levels": [2],
        "prompt": prompt, "brief": brief, "visual": visual,
        "answer": {"smiles": smi, "inchi": inchi_of(smi), "name": answer_name, "figure": figure(smi)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    USES[id] = uses


GATE_CARD = {"porbital": "Fails the p orbital test", "planar": "Fails the flat ring test"}


def huckel_gate_card(name: str) -> str:
    """The first Huckel test a species fails, as a card, from the counter."""
    r = H(name)
    if r["gate"] is not None:
        return GATE_CARD[r["gate"]]
    return "Passes all four tests" if r["klass"] == "aromatic" else "Fails the 4n + 2 count"


NMR_ENVS = (
    ("edge", "H on an aromatic ring's edge", "benzene", "all", "The ring current adds to the field outside the ring, and that deshields these H."),
    ("vinyl", "H on an ordinary C=C", "cyclohexene", "vinylic", "Without a ring current, a plain C=C H sits upfield of an aromatic H."),
    ("alkyl", "H on an sp3 carbon", "cyclohexane", "all", "With no pi bond nearby, plain alkyl H are far upfield."),
    ("inside", "H inside an aromatic ring", "ann18", "inner", "Inside the loop the induced field opposes the magnet, so these H get the strongest shielding of all."),
)


def round2() -> None:
    # u2-huckel: CONNECT (which test each ring fails) and PRODUCE (draw the ring that passes).
    chd = H("chd13")
    match(
        "u2-huckel", "u2-huckel-match",
        "Match each ring, described in words, to the first test it fails.",
        "Run the four tests in order and stop at the first one that fails.",
        [
            ("sp3", "A ring with an sp3 CH2", "Fails the p orbital test", "An sp3 carbon has no p orbital to offer. The loop has a gap there. Nothing after this test matters.", huckel_gate_card("chd13")),
            ("tub", "An 8 ring folded into a tub", "Fails the flat ring test", "Every carbon is sp2, but the bent ring keeps the p orbitals from lining up all the way round.", huckel_gate_card("cot")),
            ("four", f"Flat 4 ring, {pi_of('cyclobutadiene')} pi electrons", "Fails the 4n + 2 count", f"It passes the gate, then the count lands on {pi_of('cyclobutadiene')}, which is 4n.", huckel_gate_card("cyclobutadiene")),
            ("six", f"Flat 6 ring, {pi_of('benzene')} pi electrons", "Passes all four tests", f"Every carbon is sp2 and the closed ring lies flat. Its {pi_of('benzene')} pi electrons fit 4n + 2 with {nn('benzene')}.", huckel_gate_card("benzene")),
        ],
        "Check cyclic first, then a p orbital on every ring atom, then flat, then 4n + 2. The first test a ring fails is its verdict, because a later test cannot rescue it.",
        prov("Huckel counter: first failed gate for cyclohexa-1,3-diene and COT, the count for cyclobutadiene and benzene; planarity authored for COT", OS_15_3, ["chd13", "cot", "cyclobutadiene", "benzene"]),
        ["chd13", "cot", "cyclobutadiene", "benzene"],
    )
    draw(
        "u2-huckel", "u2-huckel-draw-six",
        "Draw a neutral ring of six carbons that passes all four tests.",
        "Cyclohexa-1,3-diene fails at its circled carbons. Give every ring carbon a p orbital.",
        struct_visual("chd13", "cyclohexa-1,3-diene, sp3 carbons circled", marks=chd["broken"]),
        "benzene", "benzene", "aromatic",
        f"Three C=C bonds round a flat six ring make every carbon sp2, with {pi_of('benzene')} pi electrons and {nn('benzene')}.",
        "Each ring carbon needs to sit in a C=C bond. Alternate single and double bonds all the way round, so that every carbon has a p orbital.",
        f"Benzene is the six carbon ring that passes every test. It forms a closed, flat ring, every carbon is sp2, and its {pi_of('benzene')} pi electrons give {nn('benzene')}, so the count passes too.",
        prov("Huckel counter: benzene aromatic; graded on RDKit's standard InChI", OS_15_3, ["benzene", "chd13"]),
        ["benzene", "chd13"],
    )

    # u2-nmr: CONNECT, H environment to its band. Generic environments, no molecule named.
    pairs = []
    for pid, left, species, which, why in NMR_ENVS:
        cls = h_class(species, which)
        derived = SHIFT_RANGE.get(cls) if cls is not None else None
        pairs.append((pid, left, derived or "(underived)", why, derived))
    match(
        "u2-nmr", "u2-nmr-match",
        "Match each kind of H to where it shows up.",
        "Outside an aromatic ring the current deshields H. Inside, it shields them.",
        pairs,
        "The ring current deshields H outside an aromatic ring and shields H inside it. Ordinary C=C and alkyl H feel no ring current at all, so they fall in between.",
        prov("NMR teaching table, each environment classified with the Huckel counter (benzene, cyclohexene, cyclohexane, [18]annulene inner H)", OS_15_7, ["benzene", "cyclohexene", "cyclohexane", "ann18"]),
        ["benzene", "cyclohexene", "cyclohexane", "ann18"],
        concepts=("spectroscopy_nmr", "aromaticity"),
    )

    # u2-charged: draw the anion and the cation the lesson is named for.
    cpd = H("cyclopentadiene")
    draw(
        "u2-charged", "u2-chg-draw-cp",
        "Cyclopentadiene loses H+ from its CH2. Draw the anion that forms.",
        "Put the minus charge on the carbon that lost H+.",
        struct_visual("cyclopentadiene", "cyclopentadiene, CH2 circled", marks=cpd["broken"]),
        "cp_anion", "cyclopentadienyl anion", "aromatic",
        f"The old CH2 carbon keeps a lone pair in a p orbital. Now the ring has five p orbitals and {pi_of('cp_anion')} pi electrons, {nn('cp_anion')}, and it is aromatic.",
        "Only the proton leaves. Its bonding pair stays on carbon as a lone pair, so the charge is minus.",
        f"Losing H+ turns the sp3 CH2 into a carbon with a lone pair in a p orbital, which closes the loop. With five atoms and {pi_of('cp_anion')} pi electrons, the cyclopentadienyl anion is aromatic.",
        prov("Huckel counter: cyclopentadienyl anion aromatic; graded on RDKit's standard InChI", OS_15_4, ["cyclopentadiene", "cp_anion"]),
        ["cyclopentadiene", "cp_anion"],
    )
    cht = H("cycloheptatriene")
    draw(
        "u2-charged", "u2-chg-draw-trop",
        "Cycloheptatriene loses hydride, H with both electrons. Draw the cation.",
        "The old CH2 carbon keeps one H and is left with an empty p orbital. Put the plus there.",
        struct_visual("cycloheptatriene", "cycloheptatriene, CH2 circled", marks=cht["broken"]),
        "tropylium", "tropylium (cycloheptatrienyl cation)", "aromatic",
        f"Seven p orbitals, one of them empty, hold {pi_of('tropylium')} pi electrons, so {nn('tropylium')}. The tropylium cation is aromatic.",
        "Hydride leaves with its pair, so that carbon keeps only three bonds and carries the plus charge.",
        f"Removing hydride leaves the old CH2 carbon with an empty p orbital, which still closes the loop. With seven atoms and {pi_of('tropylium')} pi electrons, tropylium is aromatic.",
        prov("Huckel counter: tropylium aromatic; graded on RDKit's standard InChI", OS_15_4, ["cycloheptatriene", "tropylium"]),
        ["cycloheptatriene", "tropylium"],
    )

    # u2-hetero: protonate pyridine on N.
    draw(
        "u2-hetero", "u2-het-draw-pyH",
        "Pyridine takes H+ on its nitrogen. Draw the cation that forms.",
        "The N's lone pair sits in the ring plane, free to grab H+. Show the plus on N.",
        struct_visual("pyridine", "pyridine, lone pair drawn", pairs=True),
        "pyridinium", "pyridinium", "aromatic",
        f"The pair that grabbed H+ was never in the pi system. The ring keeps {pi_of('pyridinium')} pi electrons and stays aromatic.",
        "Add one H to the N and give the N a plus charge. The pair that takes H+ was never part of the ring bonds, so they do not move.",
        f"Pyridine's lone pair is in an sp2 orbital in the ring plane. Using it for H+ leaves the {pi_of('pyridinium')} pi electrons alone, so pyridinium is aromatic.",
        prov("Huckel counter: pyridinium aromatic, its N pair in the plane; graded on RDKit's standard InChI", OS_15_5, ["pyridine", "pyridinium"]),
        ["pyridine", "pyridinium"],
    )


# ---------------------------------------------------------------------------
# 30 Nov 2026 (UNIT-2-PLAN, Lessons): a worked example and two say-why mix-ups
# per lesson, all DRAFT. A worked example is an L0 question that opens its
# lesson: its brief is the plan's "first step" line and its explanation walks
# the steps. A mix-up is "a student says X, find the slip": the plan's wrong
# idea, confronted on a molecule the counter or RDKit already decides. Every
# answer is derived; nothing here is recalled.
# The u2-annulene worked example ([14]annulene) waits on the owner's planarity
# ruling, as the plan says, so it is not built.
# ---------------------------------------------------------------------------

def place(node: str, id: str, at: int) -> None:
    """Move one entry of a pool to position `at` (negative counts from the end)."""
    pool = POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    pool.insert(at if at >= 0 else len(pool) + 1 + at, hit[0])


def draw_smi(node: str, id: str, prompt: str, brief: str, visual: dict, smi: str, answer_name: str,
             why: str, look_at: str, explanation: str, provenance: str, level: int, concepts: tuple[str, ...]) -> None:
    """A "Draw it" entry for any structure (draw() above needs a Huckel species). The name is OPSIN-checked."""
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    s = canon(smi)
    check_name(s, answer_name, id)
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief, "visual": visual,
        "answer": {"smiles": s, "inchi": inchi_of(s), "name": answer_name, "figure": figure(s)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    USES[id] = []


def worked_and_mixups() -> None:
    # ---- u2-huckel ----
    node = "u2-huckel"
    sty = H("styrene")
    mcq(node, "u2-huckel-worked",
        "Styrene has a C=C outside its ring. Run the four tests on the ring.",
        class_options("styrene", {
            "aromatic": f"Every ring carbon sits in a ring C=C, so the loop is whole and flat. The ring holds {pi_of('styrene')} pi electrons, {nn('styrene')}.",
            "antiaromatic": f"Counting the outside C=C too gives {pi_of('styrene') + 2}, a 4n number. That C=C is not a ring atom, so it does not count.",
            "nonaromatic": "Nonaromatic needs a failed test. No ring atom is sp3, and the ring is flat, so every test is passed.",
        }),
        sty["klass"], "aromatic",
        f"Worked example. Walk round the ring first. Every ring carbon is in a ring C=C, so each has a p orbital. The ring is cyclic and flat. Now count only the ring: {pi_of('styrene')} pi electrons. The vinyl C=C sits outside the ring and is left out. That fits 4n + 2 with {nn('styrene')}, so the ring is aromatic.",
        prov("Huckel counter on the ring atoms only; the vinyl C=C is outside the ring scope", OS_15_3, ["styrene"]),
        struct_visual("styrene", "styrene"), ["styrene"],
        brief="First step: walk round the ring and find any atom with no p orbital. One sp3 atom ends the test.", level=0)
    cot = H("cot")
    mcq(node, "u2-huckel-slip-alt",
        "A student says COT alternates C=C and C-C, so it is aromatic. Find the slip.",
        [("count", "COT has too few C=C bonds to alternate", "COT alternates all the way round, with four C=C bonds. Alternation is not what it lacks."),
         ("tests", "Alternation is only part of the tests", "Alternating bonds give each carbon a p orbital. The ring must also lie flat and hold 4n + 2 pi electrons. COT folds into a tub and has 8."),
         ("none", "There is no slip", f"COT is {cot['klass']}. Alternating bonds alone never decide aromaticity.")],
        "tests" if cot["klass"] != "aromatic" and not cot["broken"] else None, "tests",
        "A common mix-up. Alternating single and double bonds is not enough. A ring is aromatic only if it also has a p orbital on every atom, lies flat and holds 4n + 2 pi electrons.",
        prov("Huckel counter: COT has a p orbital on every carbon, 8 pi, and fails the flat test (planarity authored)", OS_15_3, ["cot"]),
        struct_visual("cot", "cyclooctatetraene"), ["cot"], level=1)
    chd = H("chd13")
    mcq(node, "u2-huckel-slip-two-way",
        "A student says cyclohexa-1,3-diene is not aromatic, so it is antiaromatic. Find the slip.",
        [("ar", "It is really aromatic", "It has sp3 carbons, so it cannot be aromatic. The slip is in the class the student picked instead."),
         ("none", "There is no slip", "Antiaromatic needs a flat ring with a p orbital on every atom and 4n pi electrons. This ring never gets that far."),
         ("non", "It fails a test, so it is nonaromatic", "Its two CH2 carbons are sp3, with no p orbital. A ring that fails the tests before the count is nonaromatic, not antiaromatic.")],
        "non" if chd["klass"] == "nonaromatic" and chd["gate"] == "porbital" else None, "non",
        "A common mix-up. There are three classes, not two. Antiaromatic needs a flat ring with a p orbital on every atom and a 4n count. A ring that fails before the count is nonaromatic.",
        prov("Huckel counter: cyclohexa-1,3-diene fails the p orbital test at its two CH2 carbons", OS_15_3, ["chd13"]),
        struct_visual("chd13", "cyclohexa-1,3-diene", marks=chd["broken"]), ["chd13"], level=1)

    # ---- u2-charged ----
    node = "u2-charged"
    dian = H("cot_dianion")
    dpi = pi_of("cot_dianion")
    mcq(node, "u2-chg-worked",
        "Two electrons are added to cyclooctatetraene. Count the dianion's pi electrons.",
        [("eight", "8 pi electrons", "Eight is neutral COT's count from its four C=C bonds. The two added pairs count too."),
         ("ten", f"{dpi} pi electrons", f"Each charged carbon holds a lone pair in a p orbital, worth 2. Three C=C give 6, so the total is {dpi}, {nn('cot_dianion')}."),
         ("six", "6 pi electrons", "That counts the three C=C bonds and leaves out both charged carbons. Each holds a pair, worth 2.")],
        "ten" if dian["klass"] == "aromatic" and dpi == 10 else None, "ten",
        f"Worked example. Neutral COT is a tub. Add two electrons and each charged carbon keeps a lone pair in a p orbital, so each counts 2. Three C=C give 6, and 6 + 2 + 2 = {dpi}, which fits 4n + 2 with {nn('cot_dianion')}. A 4n + 2 ring gains by lying flat, so the dianion flattens and is aromatic.",
        prov("Huckel counter: two carbanion pairs count 2 each, 10 pi; planarity of the dianion authored as the plan states, RDKit agrees on the aromatic flag", OS_15_4, ["cot_dianion", "cot"]),
        struct_visual("cot_dianion", "cyclooctatetraene dianion"), ["cot_dianion", "cot"],
        brief="First step: decide what each charged carbon holds, a lone pair (counts 2) or an empty p orbital (counts 0).", level=0)
    tr = H("tropylium")
    tpi = pi_of("tropylium")
    empty = [i for i, h in tr["home"].items() if h == "empty p" and tr["per"][i] == 0]
    mcq(node, "u2-chg-slip-empty",
        "A student counts tropylium's charged carbon as 2 pi electrons. Find the slip.",
        [("one", "It counts 1, like a C=C carbon", "The charged carbon is in no C=C bond, and its p orbital holds no electrons, so it gives none."),
         ("zero", "An empty p orbital counts 0", f"The charged carbon has an empty p orbital. It keeps the loop whole and adds nothing, so the count is {tpi}, {nn('tropylium')}."),
         ("none", "There is no slip", f"With 2 there, the count would be {tpi + 2}, a 4n number. Tropylium holds {tpi}.")],
        "zero" if len(empty) == 1 else None, "zero",
        "A common mix-up. Only a lone pair counts 2. A positive carbon has an empty p orbital, which counts 0 but still keeps the ring of p orbitals unbroken.",
        prov("Huckel counter: the cation carbon's p orbital is empty and counts 0", OS_15_4, ["tropylium"]),
        struct_visual("tropylium", "tropylium cation"), ["tropylium"], level=1)
    cpd, cpa = H("cyclopentadiene"), H("cp_anion")
    mcq(node, "u2-chg-slip-charge",
        "A student says a charge always makes a ring less stable. Find the slip.",
        [("never", "Charged rings are never aromatic", "Charged rings can be aromatic. The cyclopentadienyl anion and tropylium both pass every test."),
         ("none", "There is no slip", f"Losing H+ turns nonaromatic cyclopentadiene into an anion with {pi_of('cp_anion')} pi electrons. That anion is aromatic."),
         ("aromatic", "A charge can complete 4n + 2", f"Taking H+ off the CH2 leaves a lone pair in a p orbital. The anion holds {pi_of('cp_anion')} pi electrons and is aromatic, which is why cyclopentadiene gives up that H so easily.")],
        "aromatic" if cpd["klass"] == "nonaromatic" and cpa["klass"] == "aromatic" else None, "aromatic",
        "A common mix-up. A charge that completes a 4n + 2 count makes the ring aromatic. The cyclopentadienyl anion is far steadier than an anion with no ring to share its charge.",
        prov("Huckel counter: cyclopentadiene nonaromatic at its CH2, the anion aromatic", OS_15_4, ["cyclopentadiene", "cp_anion"]),
        pair_visual(("cyclopentadiene", "cyclopentadiene"), ("cp_anion", "cyclopentadienyl anion")), ["cyclopentadiene", "cp_anion"], level=1)

    # ---- u2-annulene (mix-ups only; see the note above) ----
    node = "u2-annulene"
    a10 = H("ann10")
    mcq(node, "u2-ann-slip-count",
        "A student says [10]annulene has 10 pi electrons, so it is aromatic. Find the slip.",
        [("count", "10 is not a 4n + 2 count", f"Ten does fit 4n + 2, with {nn('ann10')}. The count is not the problem."),
         ("flat", "It cannot lie flat", "The count fits, but flat [10]annulene puts two inside H on top of each other, so the ring twists. A twisted ring fails the flat test and is nonaromatic."),
         ("none", "There is no slip", "The count is only the last test. A ring must lie flat before the count can make it aromatic.")],
        "flat" if a10["gate"] == "planar" and a10["electronic"] == "aromatic" else None, "flat",
        "A common mix-up. A 4n + 2 count is not enough on its own. The ring must also lie flat, and [10]annulene twists because of its inner H.",
        prov("Huckel counter: 10 pi fits 4n + 2; the ring fails the flat test (planarity authored, inner H clash)", OS_15_3, ["ann10"]),
        struct_visual("ann10", "[10]annulene"), ["ann10"], level=1)
    mcq(node, "u2-ann-slip-cot",
        "A student says cyclooctatetraene stays flat and is antiaromatic. Find the slip.",
        [("tub", "It folds into a tub", "Flat, its 8 pi electrons would make it antiaromatic, which costs energy. So it folds, and its C=C bonds act as separate alkenes. It is nonaromatic."),
         ("aromatic", "It is aromatic", "Eight is a 4n count, never a 4n + 2 one. COT cannot be aromatic."),
         ("none", "There is no slip", "A flat 4n ring costs energy, and a ring that can bend out of it does. COT bends.")],
        "tub" if cot["gate"] == "planar" and cot["electronic"] == "antiaromatic" else None, "tub",
        "A common mix-up. A ring escapes antiaromaticity if it can. COT folds into a tub, its p orbitals stop overlapping round the ring, and it is nonaromatic.",
        prov("Huckel counter: 8 pi is antiaromatic if flat; COT fails the flat test (planarity authored)", OS_15_3, ["cot"]),
        struct_visual("cot", "cyclooctatetraene"), ["cot"], level=1)

    # ---- u2-hetero ----
    node = "u2-hetero"
    ox = H("oxazole")
    m_ox = kekule(ox["smi"])
    o_i = [i for i in ox["atoms"] if m_ox.GetAtomWithIdx(i).GetSymbol() == "O"][0]
    n_i = [i for i in ox["atoms"] if m_ox.GetAtomWithIdx(i).GetSymbol() == "N"][0]
    opi = pi_of("oxazole")
    ok_ox = ox["per"][o_i] == 2 and ox["per"][n_i] == 1 and ox["home"].get(n_i) == "sp2" and ox["klass"] == "aromatic"
    mcq(node, "u2-het-worked",
        "Oxazole has an O and an N in its ring. Count its pi electrons.",
        [("seven", "7 pi electrons", "That gives the N 2. The N is in a ring C=N, so it gives 1 and its pair stays in the plane."),
         ("eight", "8 pi electrons", "That counts both of the O's pairs. Only one sits in a p orbital. The other lies in the ring plane."),
         ("six", f"{opi} pi electrons", f"O gives 2 from one pair and each of the three carbons and the N gives 1. That is {opi}, {nn('oxazole')}.")],
        "six" if ok_ox else None, "six",
        f"Worked example. The N is in a ring C=N, so it gives 1 and its pair sits in the plane, as in pyridine. The O has no ring double bond, so one pair goes into the p orbital and gives 2, as in furan. Count round: O 2, then 1 for each carbon and the N, {opi} in all, {nn('oxazole')}. The ring is aromatic, and the N's free pair makes it the basic site.",
        prov("Huckel counter per atom: O 2 (p), N 1 (pair sp2), each carbon 1", OS_15_5, ["oxazole"]),
        struct_visual("oxazole", "oxazole, lone pairs drawn", pairs=True), ["oxazole"],
        brief="First step: for each N, O or S, ask whether it already has a ring double bond.", level=0)
    py = H("pyridine")
    py_n = [i for i, h in py["home"].items() if h == "sp2"]
    mcq(node, "u2-het-slip-every",
        "A student gives pyridine 8 pi electrons, counting the N's lone pair. Find the slip.",
        [("plane", "That pair sits in the ring plane", f"The N's p orbital is already in the C=N bond, so its pair sits in an sp2 orbital in the plane. Pyridine has {pi_of('pyridine')}."),
         ("five", "The N gives nothing at all", "The N is in a ring C=N bond, so it gives 1, like each carbon. Only its pair stays out."),
         ("none", "There is no slip", f"Eight would be a 4n count. Pyridine is aromatic with {pi_of('pyridine')}.")],
        "plane" if len(py_n) == 1 and pi_of("pyridine") == 6 else None, "plane",
        "A common mix-up. Only a pair in a p orbital counts. A pair that lies in the ring plane is not part of the pi system.",
        prov("Huckel counter: pyridine's N pair is sp2, in the plane, and not counted", OS_15_5, ["pyridine"]),
        struct_visual("pyridine", "pyridine, lone pair drawn", pairs=True), ["pyridine"], level=1)
    pr = H("pyrrole")
    pr_p = [i for i, h in pr["home"].items() if h == "p"]
    mcq(node, "u2-het-slip-nh",
        "A student says pyrrole's N-H makes it a stronger base than pyridine. Find the slip.",
        [("same", "They are about as basic", "They are far apart. Pyridine's pair is free to take H+, while pyrrole's belongs to the ring."),
         ("sextet", "Pyrrole's pair is in the aromatic six", "Giving that pair to H+ would break pyrrole's aromatic six, so pyrrole is a very weak base. Pyridine's pair sits outside the ring, and it is the base."),
         ("none", "There is no slip", "The H on pyrrole's N is not what decides. Where the lone pair sits decides.")],
        "sextet" if len(pr_p) == 1 and len(py_n) == 1 else None, "sextet",
        "A common mix-up. Ask where the N's lone pair sits. Pyrrole's pair is part of the aromatic six, so it is a very weak base. Pyridine's pair is outside the pi system and free to take H+.",
        prov("Huckel counter: pyrrole's N pair is in a p orbital and counted, pyridine's is sp2 and not; basicity follows", OS_15_5, ["pyrrole", "pyridine"]),
        pair_visual(("pyrrole", "pyrrole"), ("pyridine", "pyridine"), kw_a={"pairs": True}, kw_b={"pairs": True}), ["pyrrole", "pyridine"], level=1)

    # ---- u2-nmr ----
    node = "u2-nmr"
    px = H("pxylene")
    pm = mol(px["smi"])
    ranks = list(Chem.CanonicalRankAtoms(pm, breakTies=False))
    envs = {ranks[a.GetIdx()] for a in pm.GetAtoms() if a.GetSymbol() == "C" and a.GetTotalNumHs() > 0}
    mcq(node, "u2-nmr-worked",
        "Read p-xylene's 1H NMR from its structure. Pick what the spectrum shows.",
        [("three", "Three signals", "The two CH3 groups are the same by symmetry, as are the four ring H. That makes two kinds of H."),
         ("up", "Two signals, ring H below 0 ppm", "Below 0 ppm is for H held inside a large aromatic ring. These ring H point out."),
         ("down", "Two signals, ring H at 6.5 to 8 ppm", f"Four ring H are one kind and six CH3 H the other. The ring H sit outside an aromatic ring, {SHIFT_RANGE['aromatic']}.")],
        "down" if len(envs) == 2 and px["klass"] == "aromatic" else None, "down",
        f"Worked example. Classify the ring first: it is aromatic, so it has a ring current. Its four H sit outside the ring, where the current deshields them, {SHIFT_RANGE['aromatic']}. The CH3 H are on carbons bonded to the ring, not on it, so they are not in that band. By symmetry there are {len(envs)} kinds of H, so {len(envs)} signals.",
        prov(f"Huckel counter: ring aromatic; RDKit symmetry classes of the H-bearing carbons: {len(envs)}; band from the NMR teaching table", OS_15_7, ["pxylene"]),
        struct_visual("pxylene", "p-xylene"), ["pxylene"],
        brief="First step: classify the ring first. Only an aromatic ring has a ring current.", level=0, concepts=("spectroscopy_nmr", "aromaticity"))
    mcq(node, "u2-nmr-slip-near",
        "A student says every H on an aromatic ring is shifted downfield. Find the slip.",
        [("inside", "H inside the ring are shielded", f"Inside the loop the induced field opposes the magnet. [18]Annulene's inner H land {SHIFT_RANGE['inner']}."),
         ("benz", "Only benzene has a ring current", "Any aromatic ring has one. [18]Annulene is aromatic too."),
         ("none", "There is no slip", "It holds only for H outside the ring. H held inside a large aromatic ring go the other way.")],
        "inside" if h_class("ann18", "inner") == "inner" else None, "inside",
        "A common mix-up. The ring current deshields H outside an aromatic ring and shields H inside it. Which side of the loop an H sits on decides.",
        prov("NMR teaching table: [18]annulene inner H classified with the Huckel counter and the authored inner list", OS_15_7, ["ann18"]),
        struct_visual("ann18", "[18]annulene, inner H marked", mark_inner=True), ["ann18"], level=1, concepts=("spectroscopy_nmr", "aromaticity"))
    mcq(node, "u2-nmr-slip-cc",
        "A student says any ring with C=C bonds has a ring current. Find the slip.",
        [("all", "Every ring has one", "A ring of single bonds has no pi electrons to circulate. Even C=C bonds are not enough on their own."),
         ("none", "There is no slip", f"COT has four C=C bonds and no ring current. Its H read as ordinary vinylic H, {SHIFT_RANGE['vinylic']}."),
         ("aromatic", "Only an aromatic ring has one", f"COT's tub is nonaromatic, so its H are ordinary vinylic H, {SHIFT_RANGE['vinylic']}.")],
        "aromatic" if h_class("cot", "vinylic") == "vinylic" and cot["klass"] != "aromatic" else None, "aromatic",
        "A common mix-up. A ring current needs a flat loop of shared pi electrons, which means an aromatic ring. Classify the ring before you read its H.",
        prov("NMR teaching table: COT's H classified vinylic because the counter calls the tub nonaromatic", OS_15_7, ["cot"]),
        struct_visual("cot", "cyclooctatetraene"), ["cot"], level=1, concepts=("spectroscopy_nmr", "aromaticity"))

    # ---- u2-nomen ----
    node = "u2-nomen"
    conc = ("iupac_nomenclature",)
    ep = "CCc1cccc(O)c1"
    ep_n = {"three": "3-ethylphenol", "five": "5-ethylphenol", "hyd": "1-ethyl-3-hydroxybenzene"}
    check_name(ep, ep_n["three"], "u2-nom-worked")

    def ep_key() -> str | None:
        import re
        ok = [(int(re.match(r"(\d+)", n).group(1)), k) for k, n in ep_n.items() if n.endswith("phenol") and opsin(n) == canon(ep)]
        return min(ok)[1] if ok else None
    mcq(node, "u2-nom-worked", "Name this compound.",
        [("hyd", "1-Ethyl-3-hydroxybenzene", "OH outranks an alkyl group, so OH names the parent, phenol. It does not become a prefix."),
         ("three", "3-Ethylphenol", "OH sets the parent, phenol, and its carbon is C1. Counting the short way round reaches the ethyl at C3."),
         ("five", "5-Ethylphenol", "That counts the long way round. Take the lower number, 3.")],
        ep_key(), "three",
        "Worked example. The OH makes phenol the parent name, so its carbon is C1. Number round to reach the ethyl by the lowest locant, 3. With only two groups, m-ethylphenol names the same compound.",
        prov("name checked by OPSIN; lowest locant from both directions round the ring", OS_15_1, []),
        {"kind": "structure", "figure": figure(ep), "name": "an ethyl phenol"}, [],
        brief="First step: find the group that gives the parent name. Its carbon is C1.", level=0, concepts=conc)
    tbt = "Cc1c(Br)cc(Br)cc1Br"
    mcq(node, "u2-nom-slip-opm",
        "A student says o, m and p can place three groups on a ring. Find the slip.",
        [("halo", "Halogens never take o, m or p", "Halogens take o, m or p in a two group name, like p-dibromobenzene. The number of groups decides."),
         ("pair", "They name a pair of groups only", "Ortho, meta and para describe two groups. With three, number the ring: this is 2,4,6-tribromotoluene."),
         ("none", "There is no slip", "With three groups there is no single pair to describe, so o, m and p cannot do the job.")],
        "pair" if relation(tbt) is None else None, "pair",
        "A common mix-up. Ortho, meta and para name the relation between two groups. With three or more groups, give each a number.",
        prov("RDKit ring path: o/m/p is defined only for exactly two groups; name checked by OPSIN", OS_15_1, []),
        {"kind": "structure", "figure": figure(tbt), "name": "2,4,6-tribromotoluene"}, [], level=1, concepts=conc)
    check_name(tbt, "2,4,6-tribromotoluene", "u2-nom-slip-opm")
    cpn = "Oc1cccc(Cl)c1"
    check_name(cpn, "3-chlorophenol", "u2-nom-slip-alpha")
    mcq(node, "u2-nom-slip-alpha",
        "A student gives chloro C1 in 3-chlorophenol, since C comes first. Find the slip.",
        [("parent", "The parent group's carbon is C1", "OH makes the parent, phenol, so its carbon is C1. Alphabetical order only breaks ties among prefixes."),
         ("low", "Cl should still get the lower number", "The OH carbon is C1 whatever the alphabet says. Cl then takes the lowest number left, 3."),
         ("none", "There is no slip", "Alphabetical order never picks C1 when a group names the parent.")],
        "parent" if relation(cpn) == "meta" else None, "parent",
        "A common mix-up. The group that names the parent (phenol, benzoic acid, aniline) is C1. Alphabetical order only breaks ties among the prefixes.",
        prov("name checked by OPSIN; the OH carbon is C1 of a phenol", OS_15_1, []),
        {"kind": "structure", "figure": figure(cpn), "name": "3-chlorophenol"}, [], level=1, concepts=conc)
    nba = "OC(=O)c1cccc(Br)c1"
    draw_smi(node, "u2-nom-draw-name",
             "Draw 3-bromobenzoic acid.",
             "COOH sets the parent, so its carbon is C1. Count two ring bonds round for C3.",
             {"kind": "structure", "figure": figure("c1ccccc1"), "name": "benzene, the parent ring", "large": True},
             nba, "3-bromobenzoic acid",
             "COOH on the ring makes benzoic acid, and its carbon is C1. Br goes on C3, with one carbon between them.",
             "Put the COOH on one ring carbon. Skip the next carbon and put the Br on the one after.",
             "Name to structure: the parent name places one group at C1, and each number counts ring bonds from there. 3 is meta to the COOH.",
             prov("name checked by OPSIN; graded on RDKit's standard InChI", OS_15_1, []),
             3, conc)

    # Order: each worked example opens its lesson; the mix-ups sit apart, never next to each other.
    for n, w in (("u2-huckel", "u2-huckel-worked"), ("u2-charged", "u2-chg-worked"), ("u2-hetero", "u2-het-worked"),
                 ("u2-nmr", "u2-nmr-worked"), ("u2-nomen", "u2-nom-worked")):
        place(n, w, 0)
    for n, a, b in (("u2-huckel", "u2-huckel-slip-alt", "u2-huckel-slip-two-way"), ("u2-charged", "u2-chg-slip-empty", "u2-chg-slip-charge"),
                    ("u2-annulene", "u2-ann-slip-count", "u2-ann-slip-cot"), ("u2-hetero", "u2-het-slip-every", "u2-het-slip-nh"),
                    ("u2-nmr", "u2-nmr-slip-near", "u2-nmr-slip-cc")):
        size = len(POOLS[n])
        place(n, a, max(2, size // 3))
        place(n, b, max(4, (2 * size) // 3))
    # u2-nomen: the opm mix-up follows why-numbers; the alphabet mix-up follows the last naming item; the drawing is last.
    ids = [e["id"] for e in POOLS["u2-nomen"]]
    place("u2-nomen", "u2-nom-slip-opm", ids.index("u2-nom-why-numbers") + 1)
    place("u2-nomen", "u2-nom-slip-alpha", -2)
    place("u2-nomen", "u2-nom-draw-name", -1)


# ---------------------------------------------------------------------------
# The Stage B quiz (UNIT-2-PLAN "Checkpoints and test-outs", u2-quiz-b, built
# 30 Nov 2026), in Unit 1's quiz shape: a map node with role "quiz" whose own
# pool plays as one in-a-row run. Every item is L2 or L3, mixes the stage's
# ideas (ring resonance, the four tests, charged rings, annulenes, heterocycles),
# carries the plan's spaced Stage A item, and uses only rings no lesson uses.
# DRAFT, like every entry here. Not built: u2-qb-space-keq (cyclopentadiene's
# pKa is on no cited table, so the item stays out until a source is named).
# Held: u2-qb-space-ind (no cited pKa for pyridinium against 3-chloropyridinium).
# ---------------------------------------------------------------------------

QB = "u2-quiz-b"
# 5 Dec 2026: a source is cited (Williams page 25: pyridinium 5.17, 3-chloropyridinium 2.84), so the item plays.
QB_SPACE_IND_SOURCE: str | None = "pKa Data Compiled by R. Williams (ACS Organic Division, updated 7 Apr 2022), page 25, Substituted Pyridines"
HELD_FOR_SOURCE: list[str] = []
OS_2_8 = "OpenStax Organic Chemistry 2.8 and 2.9 (CC BY-NC-SA), read as a check only"
CLASS_SCHEME = {
    "bonds": [],
    "labels": [
        {"x": 60.0, "y": 30.0, "t": "aromatic", "size": 13},
        {"x": 60.0, "y": 52.0, "t": "antiaromatic", "size": 13},
        {"x": 60.0, "y": 74.0, "t": "nonaromatic", "size": 13},
    ],
}


def protonate(smi: str, idx: int) -> str:
    rw = Chem.RWMol(mol(smi))
    a = rw.GetAtomWithIdx(idx)
    a.SetFormalCharge(a.GetFormalCharge() + 1)
    a.SetNumExplicitHs(a.GetTotalNumHs() + 1)
    a.SetNoImplicit(True)
    Chem.SanitizeMol(rw)
    return Chem.MolToSmiles(rw)


def cation_from(smi: str) -> str:
    """Br off, + on the carbon that held it (RDKit); returns canonical SMILES."""
    rw = Chem.RWMol(mol(smi))
    br = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "Br"][0]
    c = rw.GetAtomWithIdx(br).GetNeighbors()[0]
    c.SetFormalCharge(1)
    c.SetNumExplicitHs(c.GetTotalNumHs())
    c.SetNoImplicit(True)
    rw.RemoveAtom(br)
    Chem.SanitizeMol(rw)
    return Chem.MolToSmiles(rw)


def quiz_b() -> None:
    node = QB
    ring = ("aromaticity",)

    # 1. Three-way class on three new rings (L2). The key is the one ring the counter calls antiaromatic.
    rings = {"az": ("azirine", "1H-azirine"), "isox": ("isoxazole", "isoxazole"), "pyr": ("pyran4h", "4H-pyran")}
    klass = {o: H(nm)["klass"] for o, (nm, _) in rings.items()}
    anti = [o for o, k in klass.items() if k == "antiaromatic"]
    ok = sorted(klass.values()) == ["antiaromatic", "aromatic", "nonaromatic"]
    mcq(node, "u2-qb-classify",
        "These three rings are one of each class. Pick the antiaromatic one.",
        [("isox", "Isoxazole", f"Every ring atom has a p orbital and the O gives one pair, so the ring holds {pi_of('isoxazole')} pi electrons, {nn('isoxazole')}. That is the aromatic one."),
         ("pyr", "4H-Pyran", "The CH2 across from the O is sp3, with no p orbital. The loop is broken at the first test, so this ring is nonaromatic."),
         ("az", "1H-Azirine", f"Flat, a p orbital on every atom, and the N's pair joins the C=C: {pi_of('azirine')} pi electrons. That is 4n, so it is antiaromatic.")],
        anti[0] if ok and len(anti) == 1 else None, "az",
        "Run the four tests in order. 4H-pyran stops at the first one: its sp3 CH2 has no p orbital, so it is nonaromatic. Isoxazole and 1H-azirine pass the gate; isoxazole counts 6 (4n + 2, aromatic) and azirine counts 4 (4n, antiaromatic).",
        prov("Huckel counter class of each ring; names checked by OPSIN", OS_15_3, ["azirine", "isoxazole", "pyran4h"]),
        {"kind": "structure", "figure": CLASS_SCHEME, "name": "the three classes"},
        ["azirine", "isoxazole", "pyran4h"],
        tiles={o: smi_named(SPECIES[nm][0], cap, f"u2-qb-classify::{o}") for o, (nm, cap) in rings.items()},
        brief="Gate first: any atom with no p orbital. Then count the pi electrons.", level=L2, concepts=ring)

    # 2. Spaced, Stage A induction in a new setting (L2): Cl meta to pyridine's N pulls, and its pair cannot reach N.
    pyr, clp = "c1ccncc1", "Clc1cccnc1"
    m = mol(clp)
    n_idx = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N"][0]
    cl_idx = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "Cl"][0]
    c_cl = m.GetAtomWithIdx(cl_idx).GetNeighbors()[0].GetIdx()
    ring_steps = len(Chem.GetShortestPath(m, n_idx, c_cl)) - 1
    # A pair next to the ring reaches only every other ring atom (u2-resonance): an even ring path to N means it misses N.
    pull_only = ring_steps == 2
    # HELD 30 Nov 2026 (review): which base is stronger is a measured fact RDKit cannot derive, and the plan asks for
    # a cited pKa table. pka.ts has no pyridinium or 3-chloropyridinium row, so the item stays out of the quiz until
    # the owner names a source (then set QB_SPACE_IND_SOURCE to it and show both pKa values in the prompt).
    if QB_SPACE_IND_SOURCE is not None:
      mcq(node, "u2-qb-space-ind",
        "Pyridine and 3-chloropyridine both take H+ on N. Pick the stronger base.",
        [("cl_res", "3-Chloropyridine, Cl's pair feeds N", "Cl sits meta to the N. A pair beside the ring reaches every other ring atom, and the N is not one of them."),
         ("py", "Pyridine, with nothing pulling on N", "Nothing pulls on its N's pair. In 3-chloropyridine the Cl pulls density away through the sigma bonds, so that pair is less ready to take H+."),
         ("cl_more", "3-Chloropyridine, it has more atoms", "Size is not the test. Ask what the extra atom does to the N's pair: Cl pulls, so the pair is poorer.")],
        "py" if pull_only and williams_pyridinium(pyr) > williams_pyridinium(clp) else None, "py",
        f"Induction works on bases too, as on amines in the induction lesson. An electronegative atom near the basic N pulls density from its pair, so the base is weaker. At meta, Cl's own pair cannot reach the N by resonance, so only the pull acts. Measured: pyridinium pKa {williams_pyridinium(pyr)}, 3-chloropyridinium {williams_pyridinium(clp)}.",
        f"{SCRIPT}: ring path N to the C-Cl carbon is {ring_steps} bonds (meta), so resonance from Cl misses N and only induction acts; the order follows the induction rule taught in u2-induction (u2t-ind-amine) and matches the conjugate-acid pKa values in {QB_SPACE_IND_SOURCE} (pyridinium {williams_pyridinium(pyr)}, 3-chloropyridinium {williams_pyridinium(clp)}). {OS_2_8}; {OS_15_5}.",
        {"kind": "pair", "a": smi_named(pyr, "pyridine", "u2-qb-space-ind::a"), "b": smi_named(clp, "3-chloropyridine", "u2-qb-space-ind::b"), "large": True},
        [], brief="Same rule as for acids, read on the base. What does Cl do to the N's lone pair.", level=L2,
        concepts=("aromaticity", "ewg_edg_rubric"))
    else:
        HELD_FOR_SOURCE.append("u2-qb-space-ind")

    # 3. Which pair is counted (L2): thiazole, an S and an N in one ring.
    th = H("thiazole")
    s_home = home_of("thiazole", "S")
    n_home = home_of("thiazole", "N")
    mcq(node, "u2-qb-pair",
        "Thiazole has lone pairs on S and on N. Pick what goes into its pi count.",
        [("n", "The N's pair only", "The N is in a ring C=N, so it gives 1 from that bond. Its pair lies in the ring plane, outside the pi system."),
         ("both_s", "Both of the S's pairs", "Only one S pair can sit in the p orbital. The other lies in the ring plane, as in thiophene."),
         ("one_s", "One of the S's pairs", f"S has no ring double bond, so one pair fills its p orbital and gives 2. With 1 from each carbon and the N that makes {th['pi']}, {nn('thiazole')}.")],
        "one_s" if s_home == "p+sp2" and n_home == "sp2" else None, "one_s",
        "Ask each heteroatom one question: does it already have a ring double bond. The N does, so its pair stays in the plane. The S does not, so one of its pairs joins the ring.",
        prov(f"Huckel counter per atom: S {s_home}, N {n_home}", OS_15_5, ["thiazole"]),
        struct_visual("thiazole", "thiazole, lone pairs drawn", pairs=True), ["thiazole"],
        brief="For each N, O or S, ask whether it already has a ring double bond.", level=L2, concepts=ring)

    # 4. Which bromide ionises (L2): the plan's 3-bromocyclopropene against bromocyclopropane, plus the five-ring diene.
    brs = {"c3ene": ("BrC1C=C1", "3-bromocycloprop-1-ene", "c3_cation"),
           "c3": ("BrC1CC1", "bromocyclopropane", "c3_sat_cation"),
           "c5": ("BrC1C=CC=C1", "5-bromocyclopenta-1,3-diene", "cp_cation")}
    built_ok = all(cation_from(s) == canon(SPECIES[sp][0]) for s, _, sp in brs.values())
    ranked = sorted((CLASS_RANK[H(sp)["klass"]], o) for o, (_, _, sp) in brs.items())
    mcq(node, "u2-qb-sn1",
        "Each bromide can lose Br⁻ to leave a ring cation. Pick the one that ionises most easily.",
        [("c3", "Bromocyclopropane", "Its cation keeps two sp3 CH2 carbons, so the ring is nonaromatic and gives no help."),
         ("c5", "5-Bromocyclopenta-1,3-diene", f"Its cation has {pi_of('cp_cation')} pi electrons in a flat ring. That is 4n, antiaromatic, the hardest cation to make."),
         ("c3ene", "3-Bromocyclopropene", f"Its cation has {pi_of('c3_cation')} pi electrons on three p orbitals, 4n + 2 with {nn('c3_cation')}. An aromatic cation is the steadiest, so this bromide ionises fastest.")],
        ranked[0][1] if built_ok and ranked[0][0] != ranked[1][0] else None, "c3ene",
        "Judge a bromide by the cation it leaves, as an acid by its base. An SN1 step is fastest when that cation is steadiest: aromatic beats nonaromatic, nonaromatic beats antiaromatic.",
        prov("each cation built from its bromide with RDKit (Br off, + on its carbon), ranked by the counter's class; no rate typed", OS_15_4, ["c3_cation", "c3_sat_cation", "cp_cation"]),
        {"kind": "structure", "figure": ION_SCHEME, "name": "judge the bromide by the cation it leaves"},
        ["c3_cation", "c3_sat_cation", "cp_cation"],
        tiles={o: smi_named(s, nm, f"u2-qb-sn1::{o}") for o, (s, nm, _) in brs.items()},
        brief="Take Br off each ring and classify the cation that is left.", level=L2, concepts=ring)

    # 5. Give n (L2): phenanthrene, counted over the whole fused system.
    ph = H("phenanthrene")
    n_right = n_text(ph["n"]) if ph["n"] is not None else None
    mcq(node, "u2-qb-n",
        "Count phenanthrene's pi electrons over all three rings. Give n.",
        [("n2", "n = 2", "That is 10 pi electrons, naphthalene's count. Phenanthrene has a third ring and two more C=C."),
         ("n3", "n = 3", f"Seven C=C bonds give {ph['pi']} pi electrons. {ph['pi']} = 4(3) + 2, so n is the whole number 3 and the system is aromatic."),
         ("n35", "n = 3.5", "That counts 16, one C=C too many. Count the double bonds in the drawing: there are seven.")],
        "n3" if n_right == "n = 3" and ph["klass"] == "aromatic" else None, "n3",
        f"Count every pi electron in the fused system: seven C=C, {ph['pi']} electrons. Set {ph['pi']} = 4n + 2 and n = 3, a whole number, so phenanthrene is aromatic.",
        prov(f"Huckel counter over the fused system: {ph['pi']} pi, n = {ph['n']:g}", OS_15_3, ["phenanthrene"]),
        struct_visual("phenanthrene", "phenanthrene"), ["phenanthrene"],
        brief="n must come out a whole number for an aromatic count.", level=L2, concepts=ring)

    # 6. Which N is the base (L2): pyrazole, one N-H and one ring C=N.
    pz = H("pyrazole")
    nh = hetero_index("pyrazole", "N", True)
    n_ = hetero_index("pyrazole", "N", False)
    opts = [
        ("nh", "The N that carries the H", "This N's pair is in a p orbital and is part of the aromatic six. Using it on H+ would break the ring's sextet."),
        ("c", "A ring carbon", "No ring carbon here has a lone pair to give, so none is a base."),
        ("n", "The N in the ring C=N", "This N is in a ring C=N, so its pair sits in the ring plane, outside the pi system. It is free to take H+."),
    ]
    vis = struct_visual("pyrazole", "pyrazole, lone pairs drawn", pairs=True)
    mcq(node, "u2-qb-base", "Pyrazole takes H+ at one atom. Pick the basic one.", opts,
        "n" if pz["home"].get(n_) == "sp2" and pz["home"].get(nh) == "p" else None, "n",
        "The basic N is the one whose pair is not needed for the aromatic six. Pyrazole's C=N nitrogen keeps its pair in the plane, like pyridine's, so that N takes the proton.",
        prov(f"Huckel counter: N-H pair {pz['home'].get(nh)}, C=N pair {pz['home'].get(n_)}", OS_15_5, ["pyrazole"]),
        vis, ["pyrazole"], brief="Find each N's pair: in the ring's pi system, or in the plane.", level=L2, concepts=ring)

    # 7. Drawing (L3), last: the conjugate acid of thiazole, protonated at the in-plane N pair.
    t_n = hetero_index("thiazole", "N", False)
    made = protonate(SPECIES["thiazole"][0], t_n)
    if made != canon(SPECIES["thiazolium"][0]) or H("thiazole")["home"].get(t_n) != "sp2":
        fail("u2-qb-draw: thiazole protonated at its sp2 N is not the thiazolium species")
    draw(node, "u2-qb-draw",
         "Thiazole takes one H+. Draw the ion it makes.",
         "Put the H+ on the atom whose lone pair is free, then give that atom its charge.",
         struct_visual("thiazole", "thiazole, lone pairs drawn", pairs=True),
         "thiazolium", "thiazolium ion", "aromatic",
         "The N's pair sat in the ring plane, so it takes the H+ and the N gains a plus. The ring keeps its six pi electrons and stays aromatic.",
         "The N is in a ring C=N. Draw N-H on it with a plus, and leave the S and the ring bonds as they were.",
         "Thiazole's N is basic for the same reason as pyridine's: its pair is outside the pi system. Protonating it costs the ring nothing.",
         prov("product built with RDKit by protonating the N whose pair the counter puts in the plane; graded on RDKit's standard InChI", OS_15_5, ["thiazole", "thiazolium"]),
         ["thiazole", "thiazolium"])
    POOLS[node][-1]["item"]["beat"]["levels"] = [3]


# ---------------------------------------------------------------------------
# 5 Dec 2026 (orgo2-dec04, piece units-2-3): the plan's missing Stage B items.
# The [14]annulene worked example (planarity from a cited measurement, see
# SPECIES), four why items the plan names, and the two quiz B items that waited
# on a source. Both pKa sources were read for this run and their pages are kept
# in reports/orgo2-dec04/units-2-3/sources/. DRAFT, like every entry here.
# ---------------------------------------------------------------------------

WILLIAMS = ("pKa Data Compiled by R. Williams (ACS Organic Division, updated 7 Apr 2022), "
            "page 25, Substituted Pyridines (water)")
# Conjugate-acid pKa values, read off that page. Keyed by the base's canonical SMILES.
WILLIAMS_PYRIDINIUM = {"c1ccncc1": 5.17, "Clc1cccnc1": 2.84}
SWEETING = "L. Sweeting, NMR Evidence for Aromaticity (Towson University teaching handout), [14]annulene row"
PKA_TS = REPO / "packages" / "curriculum" / "src" / "pka.ts"


def williams_pyridinium(smi: str) -> float:
    key = canon(smi)
    for k, v in WILLIAMS_PYRIDINIUM.items():
        if canon(k) == key:
            return v
    fail(f"no Williams page 25 value for {smi}")
    return 0.0


def course_pka_of(site: str) -> float:
    import re as _re
    text = PKA_TS.read_text(encoding="utf-8")
    for m in _re.finditer(r'id:\s*"([a-z_]+)",[^{}]*?pka:\s*(-?[0-9.]+)', text, _re.S):
        if m.group(1) == site:
            return float(m.group(2))
    fail(f"course pKa table has no {site}")
    return 0.0


def place_before(node: str, id: str, before: str) -> None:
    """Move entry `id` to sit just before `before` (a why item before the harder question it pairs with)."""
    pool = POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    at = [i for i, e in enumerate(pool) if e.get("id") == before]
    if len(hit) != 1 or len(at) != 1:
        fail(f"place_before: {id} or {before} not in {node}")
        return
    pool.remove(hit[0])
    at = [i for i, e in enumerate(pool) if e.get("id") == before][0]
    pool.insert(at, hit[0])


def place_after(node: str, id: str, after: str) -> None:
    pool = POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        fail(f"place_after: {id} not in {node}")
        return
    pool.remove(hit[0])
    at = [i for i, e in enumerate(pool) if e.get("id") == after]
    if len(at) != 1:
        fail(f"place_after: {after} not in {node}")
        return
    pool.insert(at[0] + 1, hit[0])


def dec04_stage_b() -> None:
    # ---- u2-huckel: why item u2-huckel-why-n, pairs with u2-huckel-n-cot ----
    cot, bz = H("cot"), H("benzene")
    mcq("u2-huckel", "u2-huckel-why-n",
        f"Benzene gives n = {n_text(bz['n'])[4:]}. Cyclooctatetraene gives {n_text(cot['n'])}. Pick what that tells you.",
        [("half", "The ring is only half aromatic", "There is no half class. A count either fits 4n + 2 or it does not."),
         ("fit", "Its count does not fit 4n + 2", f"n must be a whole number. {n_text(cot['n'])} means 8 is not 4n + 2, so this ring cannot be aromatic."),
         ("more", "It needs more p orbitals", "Every carbon already has a p orbital. The count itself is what fails.")],
        "fit" if cot["n"] != int(cot["n"]) and bz["n"] == int(bz["n"]) else None, "fit",
        "Take 2 off the count and divide by 4. A whole number means the count fits 4n + 2. A fraction means it does not, and the ring is not aromatic, whatever else it passes.",
        prov(f"Huckel counter: benzene n = {bz['n']:g}, cyclooctatetraene n = {cot['n']:g}", OS_15_3, ["benzene", "cot"]),
        pair_visual(("benzene", "benzene"), ("cot", "cyclooctatetraene, drawn flat")), ["benzene", "cot"],
        brief="n is only a test of the count. A whole number passes, a fraction fails.", level=1)
    place_before("u2-huckel", "u2-huckel-why-n", "u2-huckel-anthracene")

    # ---- u2-charged: why item u2-chg-why-bromide, pairs with u2-chg-bromide ----
    trop = H("tropylium")
    br7 = "BrC1C=CC=CC=C1"
    left = cation_from(br7)
    if canon(left) != canon(SPECIES["tropylium"][0]):
        fail("u2-chg-why-bromide: Br off the seven ring is not tropylium")
    mcq("u2-charged", "u2-chg-why-bromide",
        "7-Bromocyclohepta-1,3,5-triene loses Br⁻ easily. Pick the reason.",
        [("bond", "Its C-Br bond is unusually weak", "It is an ordinary C-Br bond on an sp3 carbon. What differs is what is left behind."),
         ("arom", "The cation left behind is aromatic", f"With Br gone, that carbon has an empty p orbital, and the ring holds {pi_of('tropylium')} pi electrons on seven p orbitals. Tropylium is aromatic, so it forms easily."),
         ("minus", "The ring takes a minus charge", "Bromide leaves with the bonding pair, so the ring is left with a plus, not a minus.")],
        "arom" if trop["klass"] == "aromatic" else None, "arom",
        "Judge a leaving group's ring by the ion it leaves. Losing Br⁻ here leaves tropylium, an aromatic cation, so the bromide ionises far more easily than an ordinary alkyl bromide.",
        prov("Br removed with RDKit gives tropylium; Huckel counter: tropylium aromatic", OS_15_4, ["tropylium"]),
        {"kind": "structure", "figure": figure(br7), "name": "7-bromocyclohepta-1,3,5-triene", "large": True},
        ["tropylium"], brief="Take the Br off and classify the cation that is left.", level=1)
    check_name(br7, "7-bromocyclohepta-1,3,5-triene", "u2-chg-why-bromide")
    place_before("u2-charged", "u2-chg-why-bromide", "u2-chg-bromide")

    # ---- u2-annulene: the worked example ([14]annulene) and u2-ann-why-10 ----
    a14, a10 = H("ann14"), H("ann10")
    mcq("u2-annulene", "u2-ann-worked",
        "Run the four tests on [14]annulene.",
        class_options("ann14", {
            "aromatic": f"Each carbon is in a C=C, the ring is close enough to flat, and {a14['pi']} pi electrons fit 4n + 2 with {nn('ann14')}.",
            "antiaromatic": f"Antiaromatic needs a 4n count. {a14['pi']} is not 4n: take 2 off and divide by 4 and you get a whole number.",
            "nonaromatic": "Its four inner H crowd it, so it is not perfectly flat. It still stays flat enough: its spectrum shows the ring current of an aromatic ring.",
        }),
        a14["klass"], "aromatic",
        f"Worked example. (1) Every carbon sits in a C=C, so each has a p orbital. (2) For an annulene the pi count is the ring size, {a14['pi']}. (3) {a14['pi']} = 4(3) + 2, so n = 3, a whole number. (4) Flat: four H point inside and crowd each other, so it is not perfectly flat. Measured spectra show it keeps the ring current only an aromatic ring has, so it counts as aromatic, a weak one.",
        prov("Huckel counter: 14 pi, n = 3; planarity authored from a cited measurement (inner H 0.0 ppm, outer H 7.6 ppm at -60 C)", f"{SWEETING}; the 4n+2 rule as in {OS_15_3}", ["ann14"]),
        struct_visual("ann14", "[14]annulene, inner H drawn"), ["ann14"],
        brief="First step: count the ring's pi electrons. For an annulene it equals the ring size.", level=0)
    place("u2-annulene", "u2-ann-worked", 0)
    mcq("u2-annulene", "u2-ann-why-10",
        "[10]Annulene has 10 pi electrons, a 4n + 2 count. It is nonaromatic. Pick why.",
        [("flat", "It cannot lie flat", "Lying flat would push two inner H into each other. The ring twists, so its p orbitals no longer line up all the way round."),
         ("count", "10 is a 4n number", f"Take 2 off and divide by 4 to get {nn('ann10')}, a whole number. 10 fits 4n + 2."),
         ("sp3", "One carbon is sp3", "Every carbon sits in a C=C. All ten have a p orbital.")],
        "flat" if a10["gate"] == "planar" else None, "flat",
        "A 4n + 2 count is only one of the tests. The ring must also be flat, and [10]annulene twists to keep its inner H apart. It passes the count and fails flatness, so it is nonaromatic.",
        prov("Huckel counter: 10 pi, n = 2, gate fails on the authored planarity; OpenStax 15.3 says cyclodecapentaene meets one criterion and not the other", OS_15_3, ["ann10"]),
        struct_visual("ann10", "[10]annulene, drawn flat", mark_inner=True), ["ann10"],
        brief="It passes the count. Look for the test it fails.", level=1)
    place_before("u2-annulene", "u2-ann-why-10", "u2-ann-10")

    # ---- u2-hetero: why item u2-het-why-pyrrole, pairs with u2-het-imid-base ----
    pyr, pyrH = H("pyrrole"), H("pyrrolium")
    n_pyr = hetero_index("pyrrole", "N", True)
    mcq("u2-hetero", "u2-het-why-pyrrole",
        "Pyrrole's N has a lone pair, yet it is a very weak base. Pick the reason.",
        [("en", "N is too electronegative to share", "Pyridine's N is just as electronegative and is a fair base. The difference is where the pair sits."),
         ("six", "Its pair is part of the aromatic six", f"The N's pair fills its p orbital and is counted in the ring's {pyr['pi']} pi electrons. Putting H+ on it takes the pair out of the ring, and the ring stops being aromatic."),
         ("nh", "The N-H already carries a plus", "Neutral pyrrole has no charge on N. It has a pair, but that pair is busy.")],
        "six" if pyr["home"].get(n_pyr) == "p" and pyrH["klass"] != "aromatic" else None, "six",
        "A lone pair that is counted in the aromatic six is not free to take H+. Using it would cost the ring its aromaticity, so pyrrole's N is a very weak base, unlike pyridine's.",
        prov(f"Huckel counter: pyrrole N pair {pyr['home'].get(n_pyr)}; N-protonated pyrrole {pyrH['klass']}", OS_15_5, ["pyrrole", "pyrrolium"]),
        struct_visual("pyrrole", "pyrrole, lone pair drawn", pairs=True), ["pyrrole", "pyrrolium"],
        brief="Find the N's pair: in the ring's pi system, or in the plane.", level=1)
    place_before("u2-hetero", "u2-het-why-pyrrole", "u2-het-imid-base")


def dec04_quiz_b() -> None:
    """The two quiz B spaced items that waited on a source: base strength by induction, and which side wins."""
    node = QB
    # u2-qb-space-keq (plan: Stage A Keq). Cyclopentadiene's pKa has no cited table here, so the item uses a ring
    # base whose conjugate acid has one: pyridinium (Williams page 25) against the course table's phenol.
    ph = course_pka_of("phenol")
    pyh = williams_pyridinium("c1ccncc1")
    gap = round(ph - pyh, 1)
    derived = "react" if pyh < ph else None
    mcq(node, "u2-qb-space-keq",
        f"Phenol (pKa {ph:g}) meets pyridine (pyridinium pKa {pyh:.1f}). Pick the favoured side.",
        [("prod", "Phenoxide and pyridinium", f"Pyridinium, pKa {pyh:.1f}, is the stronger acid of the two. An equilibrium rests on the weaker acid's side."),
         ("react", "Phenol and pyridine", f"Phenol, pKa {ph:g}, is the weaker acid, so the proton stays on it. Pyridine is too weak a base to take it."),
         ("even", "Neither side", f"The two pKa values are {gap:g} units apart. One side clearly wins.")],
        derived, "react",
        f"Find the acid on each side: phenol, pKa {ph:g}, and pyridinium, pKa {pyh:.1f}. The equilibrium rests on the weaker acid, phenol, so the reactants win. Keq is about 10 to the power {pyh:.1f} − {ph:g}, near 10⁻⁵.",
        f"{SCRIPT}: course pKa table phenol {ph:g} (packages/curriculum/src/pka.ts); pyridinium {pyh} from {WILLIAMS}. The plan's cyclopentadiene version waits on a cited pKa, so this spaced Keq item uses pyridine. Pyridine's lone pair as in {OS_15_5}.",
        {"kind": "pair", "a": smi_named("Oc1ccccc1", "phenol", "u2-qb-space-keq::a"), "b": smi_named("c1ccncc1", "pyridine", "u2-qb-space-keq::b"), "large": True},
        [], brief="Find the acid on each side of the arrow. The equilibrium rests on the weaker one.", level=L2,
        concepts=("aromaticity", "pka_keq_viability"))


RUN_NODES = ("u2-charged", "u2-annulene", "u2-hetero")
# Round 2b: 2, 5, 8, 11 left a fourth item at 11, past a flawless run's stop at 10, so the spread is tighter.
SPREAD_AT = (2, 4, 6, 8)


def spread_kinds() -> None:
    """
    A run stops at 10 in a row, so a ladder or board authored at the end of a
    pool was never met in normal play (round 1 critic). The non-MCQ items move
    to positions 2, 4, 6 and 8, in authored order; the MCQs keep their order.
    """
    def is_mcq(e: dict) -> bool:
        return e.get("item", {}).get("kind") == "mcq"

    for node in RUN_NODES:
        pool = POOLS[node]
        mcqs = [e for e in pool if is_mcq(e)]
        others = [e for e in pool if not is_mcq(e)]
        if len(others) > len(SPREAD_AT):
            fail(f"{node}: {len(others)} non-MCQ items, more than the {len(SPREAD_AT)} spread positions")
        out: list[dict] = []
        while mcqs or others:
            if others and (len(out) in SPREAD_AT or not mcqs):
                out.append(others.pop(0))
            else:
                out.append(mcqs.pop(0))
        POOLS[node] = out


# ---------------------------------------------------------------------------
# Exam, build, report, emit
# ---------------------------------------------------------------------------

# 5 Dec 2026 (orgo2-dec04, piece units-2-3): the plan's chosen 20-question exam (UNIT-2-PLAN "Unit exam sources"),
# drawn from every section, not the old 12 from the four ring lessons. Four lists, so the run interleaves them:
# Stage A, Stage B part 1 (Huckel, charged), Stage B part 2 (annulenes, heterocycles), Stage C. Stage C is the
# longest list, so the run ends on its drawing. Items from the other two Unit 2 generators are named by id here
# and checked against every pool by u2Pools.test.ts. Plan changes, each reversible:
#   - u2-phen-ome-meta is built (its source, Williams page 9, is now cited), so it stays;
#   - the plan's two NMR items stay lent by the side quest (EXAM_LENDS), so they come on top of the 20 only for a
#     syllabus that covers u2-nmr;
#   - two Stage C items fill the 20 in their place: u2-ewg-rank (new sort) and u2-phen-draw-nitro (the drawing).
EXAM_SOURCES = [
    ["u2t-ind-ladder", "u2t-keq-alkyne-base", "u2t-keq-estimate-enolate", "u2e-no-return", "u2-qa-space-u1-anion"],
    ["u2-huckel-n-cot", "u2-huckel-cbd", "u2-chg-tropylium", "u2-chg-ladder-anion"],
    ["u2-chg-acid-why", "u2-ann-10", "u2-het-pyrrole-pair", "u2-het-protonate"],
    ["u2-phen-ladder", "u2-phen-ome-meta", "u2t-ewg-halogen", "u2-ewg-rank", "u2-nom-chlorotoluene", "u2t-np-ketone", "u2-phen-draw-nitro"],
]
EXAM_IDS = [x for group in EXAM_SOURCES for x in group]
# 30 Nov 2026 (UNIT-2-PLAN): u2-nmr is a side quest, and no unit exam asks a side quest unless the student's syllabus
# covers it. Its two exam items are named apart, as the plan says, and lent through EXAM_LENDS (beats/practice/pools.ts).
EXAM_NMR_IDS = ["u2-nmr-cot", "u2-nmr-shielded"]
EXAM_SIZE = 20


TALLY: dict[str, dict] = {}


def build_tally() -> None:
    """
    The counter's per atom output, drawn, for the production beats a later
    piece builds (tap each ring atom and give its pi electrons, type the total
    and n, drop electrons on the Frost levels). Data only: nothing renders it
    yet. Every number here is the counter's; the drawing is figure()'s, so an
    atom's x and y are where that atom sits in this exact figure.
    [10] and [18]annulene are left out: their drawing is built from a host
    arene's perimeter, so figure() atom positions do not apply.
    """
    for name in SPECIES:
        # thiazolium (u2-quiz-b's drawn answer) is left out too: its lone pair dots fall off the figure's edge.
        if name in ("ann10", "ann18", "thiazolium"):
            continue
        r = H(name)
        where: dict[int, tuple[float, float]] = {}
        fig = figure(r["smi"], pairs=True, where=where)
        m = kekule(r["smi"])
        atoms = []
        for i in r["atoms"]:
            row = {"index": i, "x": where[i][0], "y": where[i][1], "element": m.GetAtomWithIdx(i).GetSymbol(), "pi": r["per"][i]}
            if i in r["home"]:
                row["orbital"] = r["home"][i]
            atoms.append(row)
        if r["pi"] is not None and sum(a["pi"] for a in atoms) != r["pi"]:
            fail(f"tally {name}: atom contributions do not add up to {r['pi']}")
        frost_levels = None
        if r["frost"] is not None:
            k = len(r["atoms"])
            order = sorted(range(k), key=lambda j: -math.cos(2 * math.pi * j / k))
            frost_levels = [r["frost"]["occ"].get(j, 0) for j in order]
        TALLY[name] = {
            "smiles": r["smi"],
            "figure": fig,
            "atoms": atoms,
            "pi": r["pi"],
            "n": r["n"],
            "verdict": r["klass"],
            "planar": r["planar"],
            "planarReason": r["reason"],
            "frostLevelsBottomUp": frost_levels,
        }


def build() -> list[tuple[str, str, str, str]]:
    rows = run_fixtures()
    node_huckel()
    node_annulene()
    node_hetero()
    node_charged()
    node_nmr()
    node_nomen()
    round2()
    worked_and_mixups()
    dec04_stage_b()
    spread_kinds()
    quiz_b()
    dec04_quiz_b()
    place(QB, "u2-qb-draw", -1)
    build_tally()
    check_names()
    # The report's ruling list is built from USES and the provenance strings
    # from the uses each spec passed to prov(). They must name the same items,
    # or the owner's morning list misses one.
    for node, pool in POOLS.items():
        for e in pool:
            eid = e.get("id") or e["beat"]["id"]
            says = "NEEDS OWNER RULING" in e["provenance"]
            traced = any(u in DISAGREE for u in USES.get(eid, []))
            if says != traced:
                fail(f"{eid}: provenance {'says' if says else 'does not say'} NEEDS OWNER RULING but the report would {'not ' if not traced else ''}list it")
    if len(EXAM_IDS) != EXAM_SIZE or len(set(EXAM_IDS)) != EXAM_SIZE:
        fail(f"U2_EXAM_IDS must be {EXAM_SIZE} distinct ids")
    nomen = {e.get("id") or e.get("beat", {}).get("id") for e in POOLS.get("u2-nomen", [])}
    nmr = {e.get("id") for e in POOLS.get("u2-nmr", [])}
    for x in EXAM_NMR_IDS:
        if x not in nmr:
            fail(f"exam NMR id {x} is not a u2-nmr entry")
    for x in EXAM_IDS:
        if x in nmr:
            fail(f"exam id {x} is from the u2-nmr side quest")
        # Ids written by u2_tools_pools.py and u2_energy_figures.py are checked against the generated pools by
        # u2Pools.test.ts; this script can only check its own.
        if x.startswith(("u2-huckel", "u2-chg", "u2-ann", "u2-het", "u2-nom-", "u2-qb")) and x not in IDS:
            fail(f"exam id {x} is not an entry")
    if CORRECT_INDEX:
        for idx in set(CORRECT_INDEX):
            if CORRECT_INDEX.count(idx) > len(CORRECT_INDEX) / 2:
                fail(f"answer parked at index {idx} in {CORRECT_INDEX.count(idx)} of {len(CORRECT_INDEX)} MCQs")
    return rows


def report(rows: list[tuple[str, str, str, str]]) -> str:
    out = ["# Unit 2 pools: the owner's disagreement report", "",
           "GENERATED by scripts/u2_pools.py. Do not edit by hand. Every Unit 2 item is a draft (`placeholder: true`).", "",
           "The student is taught the Huckel counter written in the script header. RDKit's aromatic flag is a different model.",
           "Where they part, the item was still built from the counter and its provenance says NEEDS OWNER RULING. Nothing here picks a winner.", "",
           "## 1. Sanity fixtures (textbook expectation vs the counter vs RDKit)", "",
           "| species | SMILES | textbook | counter | pi | n | RDKit flag | Frost |", "|---|---|---|---|---|---|---|---|"]
    for name, want, got, rd in rows:
        r = H(name)
        fr = r["frost"]["shell"] if r["frost"] else "n/a (fused or broken)"
        n = "" if r["n"] is None else f"{r['n']:g}"
        out.append(f"| {name} | `{r['smi']}` | {want} | {got} | {r['pi'] if r['pi'] is not None else 'broken'} | {n} | {rd} | {fr} |")
    out += ["", "## 2. Every disagreement between the counter and RDKit", "",
            "| species | SMILES | counter class | pi | n | RDKit flag | tier | why RDKit differs | items |", "|---|---|---|---|---|---|---|---|---|"]
    for name, d in DISAGREE.items():
        r = H(name)
        items = sorted(i for i, u in USES.items() if name in u)
        n = "" if r["n"] is None else f"{r['n']:g}"
        out.append(f"| {name} | `{r['smi']}` | {r['klass']} | {r['pi']} | {n} | {r['rd']} | {d['tier']} | {d['why']} | {', '.join(items) or 'fixture only'} |")
    out += ["", "## 3. Every item where the authored planarity call decided the answer", "",
            "| species | planar | reason | class with the call | class if flat | items |", "|---|---|---|---|---|---|"]
    for name in SPECIES:
        r = H(name)
        if r["planarity_decided"]:
            items = sorted(i for i, u in USES.items() if name in u)
            out.append(f"| {name} | {r['planar']} | {r['reason']} | {r['klass']} | {r['electronic']} | {', '.join(items) or 'fixture only'} |")
    out += ["", "Planarity authored as True but load bearing (a flat call that makes the class antiaromatic or aromatic):", ""]
    for name in SPECIES:
        r = H(name)
        if (r["planar"] and not r["broken"] and r["klass"] == "antiaromatic") or name == "ann18":
            items = sorted(i for i, u in USES.items() if name in u)
            out.append(f"- {name}: {r['reason']} ({r['klass']}). Items: {', '.join(items) or 'fixture only'}")
    out += ["", "## 4. Items marked NEEDS OWNER RULING", ""]
    for i, u in sorted(USES.items()):
        hits = [x for x in u if x in DISAGREE]
        if hits:
            out.append(f"- {i}: " + ", ".join(f"{h} ({DISAGREE[h]['tier']})" for h in hits))
    out += ["", "## 5. Per atom contributions (counter)", ""]
    for name in SPECIES:
        r = H(name)
        m = kekule(r["smi"])
        parts = []
        for i in r["atoms"]:
            v = r["per"][i]
            sym = m.GetAtomWithIdx(i).GetSymbol()
            h = r["home"].get(i)
            if v is None and h:
                parts.append(f"{sym}{i}:0 to the ring ({h})")
            else:
                parts.append(f"{sym}{i}:{'no p' if v is None else v}{'(' + h + ')' if h else ''}")
        out.append(f"- {name}: " + " ".join(parts))
    out += ["", "## 6. Model notes for the owner", "",
            "- Lone pairs are drawn as a text label of two dots beside the heteroatom (`..` style, `:` when the gap is to the side), inside the existing figure format. No figure format change.",
            "- The class ranking model (aromatic > nonaromatic > antiaromatic) is used only on ladders whose cards are one per class.",
            "- No draw (Ketcher) item kind exists in src/game/content/u1/types.ts yet, so Unit 2 has MCQ, sort and match only.",
            "- Production stand-ins inside MCQ: pick the atom (the molecule drawn once, large, with the offered atoms lettered; no shared tap-on-the-molecule beat exists yet), fill the Frost circle (an empty diagram, three drawn fillings), and count then give n. U2_PI_TALLY in pools.ts holds the counter's per atom output with drawing coordinates, for a real tap-each-atom or type-the-count beat later.",
            "- conceptIds: CONCEPTS has no aromaticity, naming or NMR concept, so Unit 2 uses three TOPICS ids (aromaticity, iupac_nomenclature, spectroscopy_nmr) as stand-ins. Owner ruling needed: add concepts, or accept topic ids.",
            "- Nomenclature keys are derived through OPSIN: a 'name this' key is the option whose name OPSIN parses to the drawn structure; a 'pick X' key is the drawn option OPSIN makes of X.", ""]
    return "\n".join(out)


HEADER = '''/**
 * Unit 2 (aromaticity) problem pools, a DRAFT. GENERATED by scripts/u2_pools.py.
 * Do not edit by hand: edit the specs in the script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script's Huckel counter
 * (checked against a Frost circle and compared with RDKit), and the script
 * refuses to write this file when an authored key disagrees with what it
 * derived. Where RDKit disagrees with the taught count, the entry's
 * provenance says NEEDS OWNER RULING and scripts/u2_pools_report.md says why.
 *
 * Nothing reads this file yet: wiring the pools into the map and the runners
 * is a separate piece.
 *
 * Ladders are built with createProblem and createOrderingAnswer exactly as
 * content/u1/stage-ab.ts does; match boards go through buildMatchBoard, the
 * same adapter the shipped boards use, so a bad board throws at import time.
 */
import {
  createOrderingAnswer,
  createProblem,
  type CurriculumCauseId,
  type TopicId,
} from "@blueberry/curriculum";
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import { buildMatchBoard } from "../../beats/match/spec";
import type { SortContent } from "../../beats/sort/ladders";
import type { BeatShapeCauseId, ConceptId, MatchBeat, SortBeat, SortCriterion } from "../../beats/types";
import type { Figure } from "../../onboarding/figures";
import type { PoolEntry, UnitPools } from "../u1/types";

/** One ring atom as the Huckel counter scored it, at its place in the drawing. */
export interface PiTallyAtom {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly element: string;
  /** 0, 1 or 2 pi electrons to the ring; null when the atom has no p orbital (or its pair cannot reach a broken ring). */
  readonly pi: 0 | 1 | 2 | null;
  /** Where a heteroatom's lone pair sits, or a charged carbon's p orbital: "p", "sp2", "p+sp2", "empty p", ... */
  readonly orbital?: string;
}

/** The counter's whole verdict on one species, for production beats (not wired yet). */
export interface PiTally {
  readonly smiles: string;
  readonly figure: Figure;
  readonly atoms: readonly PiTallyAtom[];
  /** null when the ring has an atom with no p orbital. */
  readonly pi: number | null;
  /** (pi - 2) / 4; a non whole n is the tell that the count fails. */
  readonly n: number | null;
  readonly verdict: "aromatic" | "antiaromatic" | "nonaromatic";
  /** Authored, never computed. */
  readonly planar: boolean;
  readonly planarReason: string;
  /** Monocyclic rings only: electrons in each Frost level, bottom level first. */
  readonly frostLevelsBottomUp: readonly number[] | null;
}

interface Expl {
  readonly whatHappened: string;
  readonly why: string;
  readonly lookAt: string;
}

interface LadderSpec {
  readonly id: string;
  readonly node: string;
  readonly problemId: string;
  readonly topic: TopicId;
  readonly difficulty: number;
  readonly problemPrompt: string;
  readonly criterionText: string;
  readonly items: readonly { readonly id: string; readonly text: string }[];
  readonly order: readonly string[];
  readonly solution: Expl;
  readonly distractors: readonly {
    readonly id: string;
    readonly cause: CurriculumCauseId;
    readonly order: readonly string[];
    readonly explanation: Expl;
  }[];
  readonly beat: {
    readonly conceptIds: readonly ConceptId[];
    readonly prompt: string;
    readonly brief: string;
    readonly criterion: SortCriterion;
    readonly direction: "ascending" | "descending";
    readonly notes: Readonly<Record<string, string>>;
  };
  readonly trackEnds: { readonly first: string; readonly last: string };
  readonly meanings: readonly { readonly id: string; readonly cause: BeatShapeCauseId }[];
  readonly explanation: string;
  readonly provenance: string;
}

/** One sort ladder as a pool entry. Throws on a card with no authored note. */
function ladder(spec: LadderSpec): PoolEntry {
  const answer = createOrderingAnswer({
    criterion: spec.criterionText,
    items: spec.items.map((item) => ({ id: item.id, text: item.text })),
    correctOrder: [...spec.order],
  });
  const problem = createProblem({
    id: spec.problemId,
    course: "orgo_2",
    topic: spec.topic,
    difficulty: spec.difficulty,
    prompt: spec.problemPrompt,
    answer,
    solution: spec.solution,
    distractors: spec.distractors.map((d) => ({
      id: d.id,
      cause: d.cause,
      state: { kind: "ordering" as const, order: [...d.order] },
      explanation: d.explanation,
    })),
    tags: ["ladder", "u2-pool", "placeholder"],
  });
  const beat: SortBeat = {
    kind: "sort",
    id: spec.id,
    node: spec.node,
    conceptIds: spec.beat.conceptIds,
    levels: [2, 3],
    prompt: spec.beat.prompt,
    brief: spec.beat.brief,
    criterion: spec.beat.criterion,
    direction: spec.beat.direction,
    items: spec.items.map((item) => {
      const why = spec.beat.notes[item.id];
      if (why === undefined) throw new Error(`ladder ${spec.id} has no note for card ${item.id}`);
      return { id: item.id, label: item.text, why };
    }),
    order: spec.order,
  };
  const content: SortContent = {
    beat,
    problem,
    spec: answer,
    trackEnds: spec.trackEnds,
    distractorMeanings: spec.meanings,
  };
  return {
    id: spec.id,
    item: { kind: "sort", content },
    explanation: spec.explanation,
    provenance: spec.provenance,
    placeholder: true,
  };
}

/** One match board as a pool entry, built at level 1 (no decoys) by the shipped adapter. */
function match(spec: { readonly beat: MatchBeat; readonly explanation: string; readonly provenance: string }): PoolEntry {
  return {
    id: spec.beat.id,
    item: { kind: "match", board: buildMatchBoard(spec.beat, 1) },
    explanation: spec.explanation,
    provenance: spec.provenance,
    placeholder: true,
  };
}
'''


def ts(value) -> str:
    return json.dumps(pretty(value), ensure_ascii=False, indent=2)


def emit() -> str:
    out = [HEADER]
    out.append("\nexport const U2_POOLS: UnitPools = {")
    for node, entries in POOLS.items():
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            if e.get("__ladder__"):
                spec = {k: v for k, v in e.items() if k != "__ladder__" and v is not None}
                out.append("    ladder(" + ts(spec).replace("\n", "\n    ") + "),")
            elif e.get("__match__"):
                spec = {k: v for k, v in e.items() if k != "__match__"}
                out.append("    match(" + ts(spec).replace("\n", "\n    ") + "),")
            else:
                out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    out.append("/** Naming entries moved out of u2-nomen (30 Nov 2026) for the guide and the section deck. Never played. */")
    out.append("export const U2_NOMEN_CARDS: UnitPools = {")
    for node, entries in NOMEN_CARDS.items():
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U2_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U2_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U2_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    out.append("/** The Huckel counter's per atom output for every species, drawn. Data for production beats; nothing renders it yet. */")
    out.append("export const U2_PI_TALLY: Readonly<Record<string, PiTally>> = " + ts(TALLY) + ";\n")
    out.append("/** The Unit 2 exam's 20 chosen entries (UNIT-2-PLAN, 5 Dec 2026), every section, never the u2-nmr side quest. */")
    out.append("export const U2_EXAM_IDS: readonly string[] = Object.freeze(" + ts(EXAM_IDS) + ");\n")
    out.append("/** The same 20 in four lists (Stage A, Stage B Huckel and charged, Stage B annulenes and heterocycles, Stage C), so the exam run interleaves them and ends on the drawing. */")
    out.append("export const U2_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(EXAM_SOURCES) + ");\n")
    out.append("/** The two u2-nmr items the unit exam asks when the student's syllabus covers that side quest (30 Nov 2026). */")
    out.append("export const U2_EXAM_NMR_IDS: readonly string[] = Object.freeze(" + ts(EXAM_NMR_IDS) + ");\n")
    return "\n".join(out)


def main() -> int:
    rows = build()
    if FAILURES:
        print("REFUSED. Nothing written:")
        for f in FAILURES:
            print("  " + f)
        return 1
    text = emit()
    rep = report(rows)
    if EM_DASH in text or EM_DASH in rep:
        print("REFUSED: an em dash reached the output")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    REPORT.write_text(rep, encoding="utf-8", newline="\n")
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
    print(f"disagreements: {len(DISAGREE)}; planarity-decided species: {sum(1 for n in SPECIES if H(n)['planarity_decided'])}")
    print(f"wrote {OUT.relative_to(REPO)} and {REPORT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
