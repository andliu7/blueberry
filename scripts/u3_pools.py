"""
Unit 3 (electrophilic aromatic substitution) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u3_pools.py
Writes:  src/game/content/u3/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

WHY A GENERATOR. The owner's rule is "derive, never assert". Every problem
below states its chemistry as SMILES and its question as copy; the script
works the answer out and refuses to write anything (prints REFUSED) when an
authored key disagrees with what it derived. Every entry is
`placeholder: true`. Only the owner clears it.

THE MODEL. Check these rules, not the hundred answers.

1. Substituent classifier (the taught directing model, coded). Looks only at
   X, the first atom off the ring:
     X is F, Cl, Br or I                                    halogen    o/p, deactivating
     X carries a + charge, or X has a double or triple
       bond to O, N or S, or X is a carbon carrying two
       or more halogens                                     withdrawer meta, deactivating
     X is a neutral O or N (it has a lone pair)             donor      o/p, activating
     X is any other carbon (alkyl, aryl)                    alkyl      o/p, activating
   Rate tiers for ranking, fastest first: donor, alkyl, plain benzene,
   halogen, withdrawer. Only the tier is modelled: two groups in one tier are
   never ranked against each other, so a ladder may only hold one per tier.
   Fixtures (textbook expectations used ONLY to test the classifier) refuse
   the run on any mismatch.

2. Where the electrophile goes. Each ring C-H is related to each substituent
   by ring path length (1 ortho, 2 meta, 3 para, from RDKit's distance
   matrix). With several groups, the group in the fastest tier decides
   ("the strongest activator wins"); a site flanked by two groups refuses the
   run rather than guessing about sterics. Products are built by bonding the
   electrophile's fragment to that carbon and canonicalised, so two
   symmetry-equivalent sites give one product. The ortho to para ratio is NOT
   modelled: no item claims one over the other unless the map's own blurb
   says so (blocking: "Sulfonate para").

3. The sigma complex, walked. From a Kekule structure, the attacked carbon
   goes sp3 and the + starts on its neighbour; the walk moves the + along
   C=C bonds (allylic shift) and records every form, each sanitised by
   RDKit. A + on a ring carbon that carries a donor or a halogen adds one
   more form with the + on that atom (every atom an octet); a + on a carbon
   that carries a withdrawer is flagged as the bad form. Counts and charged
   positions are read off the forms.

4. Reactions as graph edits, each one canonicalised by RDKit:
     nitro reduction     ArNO2 to ArNH2 (reaction SMARTS)
     desulfonation       ArSO3H to ArH
     carbonyl to CH2     ArC(=O)R to ArCH2R
     benzylic bromination  one Br on each sp3 carbon bonded to the ring that
                         carries an H; none when there is no benzylic H
     benzylic oxidation  every ring-bonded sp3 carbon with an H: its whole
                         chain is cut back to COOH; a carbon with no H stays
     Birch reduction     two para carbons go sp3: a donor's (or an alkyl's)
                         ring carbon stays on a C=C, a withdrawer's ring carbon
                         goes sp3 (the taught rule; RDKit only builds it)
     Friedel-Crafts alkylation  the cation starts on the C-Cl carbon and makes
                         ONE 1,2 shift (H first, then methyl) only if it lands
                         on a more substituted carbon (degree counted)
   Friedel-Crafts on a ring with a withdrawer is called a failure: an
   authored convention, listed in the report.

5. Names. Every compound name shown goes through OPSIN (py2opsin) and must
   parse back to the drawn structure, else the run is refused.

CHECKED AGAINST, never adapted (licensed problems are a check only):
  OpenStax Organic Chemistry (CC BY-NC-SA 4.0), chapter 16:
  16.1 Electrophilic Aromatic Substitution Reactions: Bromination;
  16.2 Other Aromatic Substitutions; 16.3 Alkylation and Acylation of
  Aromatic Rings: The Friedel-Crafts Reaction; 16.4 Substituent Effects in
  Electrophilic Substitutions; 16.5 Trisubstituted Benzenes: Additivity of
  Effects; 16.9 Oxidation of Aromatic Compounds; 16.10 Reduction of Aromatic
  Compounds; 16.11 Synthesis of Polysubstituted Benzenes.
  https://openstax.org/books/organic-chemistry/pages/16-4-substituent-effects-in-electrophilic-substitutions
"""

from __future__ import annotations

import json
from collections import Counter
import math
import os
import re
import sys
import tempfile
from pathlib import Path

from formula_text import pretty
from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

import option_cards as oc  # drawings for small-molecule and two-molecule answer cards

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u3" / "pools.ts"

SCRIPT = "scripts/u3_pools.py"


def os16(section: str) -> str:
    return f"OpenStax Organic Chemistry {section} (CC BY-NC-SA), read as a check only"


EM_DASH = chr(0x2014)
MINUS = "−"
FAILURES: list[str] = []
NOTES: list[str] = []


def fail(msg: str) -> None:
    FAILURES.append(msg)


def note(msg: str) -> None:
    NOTES.append(msg)


# ---------------------------------------------------------------------------
# Basics
# ---------------------------------------------------------------------------

def mol(smi: str) -> Chem.Mol:
    m = Chem.MolFromSmiles(smi)
    if m is None:
        raise ValueError(f"RDKit refused SMILES {smi}")
    return m


def canon(smi: str) -> str:
    return Chem.MolToSmiles(mol(smi))


def formula(smi: str) -> str:
    return CalcMolFormula(mol(smi))


def is_aromatic(smi: str) -> bool:
    return any(a.GetIsAromatic() for a in mol(smi).GetAtoms())


def benzene_ring(m: Chem.Mol) -> tuple[int, ...] | None:
    """The one six-membered all-carbon aromatic ring, or None."""
    rings = [r for r in m.GetRingInfo().AtomRings()
             if len(r) == 6 and all(m.GetAtomWithIdx(i).GetIsAromatic() and m.GetAtomWithIdx(i).GetSymbol() == "C" for i in r)]
    return rings[0] if len(rings) == 1 else None


# ---------------------------------------------------------------------------
# Rule 1: the substituent classifier
# ---------------------------------------------------------------------------

HALOGENS = {"F", "Cl", "Br", "I"}
TIER = {"donor": 1, "alkyl": 2, "none": 3, "halogen": 4, "withdrawer": 5}
DIRECTS = {"donor": "op", "alkyl": "op", "halogen": "op", "withdrawer": "m"}
ACTIVATES = {"donor": True, "alkyl": True, "halogen": False, "withdrawer": False}


def classify_x(m: Chem.Mol, x: Chem.Atom) -> str | None:
    sym = x.GetSymbol()
    if sym in HALOGENS:
        return "halogen"
    if x.GetFormalCharge() > 0:
        return "withdrawer"
    for b in x.GetBonds():
        other = b.GetOtherAtom(x)
        if other.GetIsAromatic() and other.IsInRing() and x.GetIsAromatic():
            continue
        if b.GetBondType() in (Chem.BondType.DOUBLE, Chem.BondType.TRIPLE) and other.GetSymbol() in ("O", "N", "S"):
            return "withdrawer"
    if sym == "C" and sum(1 for n in x.GetNeighbors() if n.GetSymbol() in HALOGENS) >= 2:
        return "withdrawer"
    if sym in ("O", "N") and x.GetFormalCharge() == 0:
        return "donor"
    if sym == "C":
        return "alkyl"
    return None


def substituents(smi: str) -> list[tuple[int, int, str]]:
    """(ring atom, X atom, class) for every group on the benzene ring."""
    m = mol(smi)
    ring = benzene_ring(m)
    if ring is None:
        raise ValueError(f"{smi}: no single benzene ring")
    out = []
    for i in ring:
        for n in m.GetAtomWithIdx(i).GetNeighbors():
            if n.GetIdx() in ring:
                continue
            klass = classify_x(m, n)
            if klass is None:
                raise ValueError(f"{smi}: the classifier has no rule for {n.GetSymbol()}")
            out.append((i, n.GetIdx(), klass))
    return out


def one_class(smi: str) -> str:
    subs = substituents(smi)
    if len(subs) != 1:
        raise ValueError(f"{smi}: expected one substituent, found {len(subs)}")
    return subs[0][2]


def tier_of(smi: str) -> int:
    subs = substituents(smi)
    if not subs:
        return TIER["none"]
    if len(subs) != 1:
        raise ValueError(f"{smi}: tiers are only modelled for one group")
    return TIER[subs[0][2]]


# Textbook expectations, used ONLY to test the classifier. Never a source of answers.
CLASS_FIXTURES = {
    "Oc1ccccc1": "donor", "Nc1ccccc1": "donor", "COc1ccccc1": "donor", "CC(=O)Nc1ccccc1": "donor",
    "Cc1ccccc1": "alkyl", "CCc1ccccc1": "alkyl",
    "Fc1ccccc1": "halogen", "Clc1ccccc1": "halogen", "Brc1ccccc1": "halogen", "Ic1ccccc1": "halogen",
    "O=[N+]([O-])c1ccccc1": "withdrawer", "O=Cc1ccccc1": "withdrawer", "CC(=O)c1ccccc1": "withdrawer",
    "O=C(O)c1ccccc1": "withdrawer", "N#Cc1ccccc1": "withdrawer", "O=S(=O)(O)c1ccccc1": "withdrawer",
    "FC(F)(F)c1ccccc1": "withdrawer", "C[N+](C)(C)c1ccccc1": "withdrawer", "COC(=O)c1ccccc1": "withdrawer",
}


def run_class_fixtures() -> None:
    for smi, want in CLASS_FIXTURES.items():
        got = one_class(smi)
        if got != want:
            fail(f"classifier fixture {smi}: expected {want}, got {got}")


# ---------------------------------------------------------------------------
# Rule 2: where the electrophile goes, and the products
# ---------------------------------------------------------------------------

E_FRAG = {
    "Br": "Br",
    "Cl": "Cl",
    "NO2": "[N+](=O)[O-]",
    "SO3H": "S(=O)(=O)O",
    "Ac": "C(C)=O",
    "EtCO": "C(CC)=O",
    "PrCO": "C(CCC)=O",
    "BuCO": "C(CCCC)=O",
    "PhCO": "C(=O)c1ccccc1",
    "CHO": "C=O",
    "iPrCO": "C(=O)C(C)C",  # 30 Nov 2026, the Stage B quiz drawing (2-methylpropanoyl chloride)
}


def attach(smi: str, site: int, frag: str) -> str:
    """Bond fragment atom 0 to `site`, the way a substitution replaces that C-H."""
    m = mol(smi)
    f = mol(frag)
    combo = Chem.RWMol(Chem.CombineMols(m, f))
    combo.AddBond(site, m.GetNumAtoms(), Chem.BondType.SINGLE)
    out = combo.GetMol()
    Chem.SanitizeMol(out)
    return Chem.MolToSmiles(out)


def ring_sites(smi: str) -> list[int]:
    m = mol(smi)
    ring = benzene_ring(m)
    return [i for i in ring if m.GetAtomWithIdx(i).GetTotalNumHs() > 0]


def relation(m: Chem.Mol, a: int, b: int) -> str:
    d = int(Chem.GetDistanceMatrix(m)[a][b])
    return {1: "ortho", 2: "meta", 3: "para"}[d]


def favoured(klass: str, rel: str) -> bool:
    return rel in ("ortho", "para") if DIRECTS[klass] == "op" else rel == "meta"


def major_sites(smi: str) -> list[int]:
    m = mol(smi)
    subs = substituents(smi)
    sites = ring_sites(smi)
    if not subs:
        return sites
    best = min(TIER[k] for _, _, k in subs)
    leaders = [(r, k) for r, _, k in subs if TIER[k] == best]
    picked = [s for s in sites if all(favoured(k, relation(m, r, s)) for r, k in leaders)]
    for s in picked:
        flank = sum(1 for r, _, _ in subs if relation(m, r, s) == "ortho")
        if flank >= 2:
            fail(f"{smi}: a major site sits between two groups; the model refuses to rule on sterics")
    if not picked:
        fail(f"{smi}: the leading groups disagree on every site")
    return picked


def products_at(smi: str, sites: list[int], e: str) -> list[str]:
    return sorted({attach(smi, s, E_FRAG[e]) for s in sites})


def eas_major(smi: str, e: str) -> list[str]:
    return products_at(smi, major_sites(smi), e)


def eas_all(smi: str, e: str) -> list[str]:
    return products_at(smi, ring_sites(smi), e)


def distinct_sites(smi: str) -> int:
    m = mol(smi)
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
    return len({ranks[i] for i in ring_sites(smi)})


def eas_fails(smi: str) -> bool:
    """Friedel-Crafts convention: a ring carrying a withdrawer does not react."""
    return any(k == "withdrawer" for _, _, k in substituents(smi))


# ---------------------------------------------------------------------------
# Rule 3: the sigma complex, walked
# ---------------------------------------------------------------------------

def sigma_forms(smi: str, attack: int, e: str = "Br") -> dict:
    """Every contributor of the sigma complex for attack at `attack`."""
    m = Chem.RWMol(mol(smi))
    Chem.Kekulize(m, clearAromaticFlags=True)
    ring = set(benzene_ring(mol(smi)))
    a = m.GetAtomWithIdx(attack)
    dbl = [b for b in a.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtomIdx(attack) in ring]
    if len(dbl) != 1:
        raise ValueError(f"{smi}: attacked atom {attack} has no ring double bond in the Kekule form")
    start = dbl[0].GetOtherAtomIdx(attack)
    dbl[0].SetBondType(Chem.BondType.SINGLE)
    ei = m.AddAtom(Chem.Atom(35 if e == "Br" else 17))
    m.AddBond(attack, ei, Chem.BondType.SINGLE)
    m.GetAtomWithIdx(start).SetFormalCharge(1)
    for i in (attack, start):
        m.GetAtomWithIdx(i).SetNoImplicit(False)
        m.GetAtomWithIdx(i).SetNumExplicitHs(0)
    base = m.GetMol()
    Chem.SanitizeMol(base)

    # One form per + position: in a cyclohexadienyl cation the position fixes the
    # whole form. (Keying on SMILES would merge mirror-image forms of benzene's.)
    forms: list[dict] = []
    seen: set[int] = set()
    todo = [(Chem.RWMol(base), start)]
    while todo:
        cur, plus = todo.pop()
        if plus in seen:
            continue
        seen.add(plus)
        forms.append({"smiles": Chem.MolToSmiles(cur), "plus": plus, "on": "C"})
        p = cur.GetAtomWithIdx(plus)
        for b in p.GetBonds():
            n = b.GetOtherAtomIdx(plus)
            if n not in ring or b.GetBondType() != Chem.BondType.SINGLE:
                continue
            for b2 in cur.GetAtomWithIdx(n).GetBonds():
                k = b2.GetOtherAtomIdx(n)
                if k in ring and k != plus and b2.GetBondType() == Chem.BondType.DOUBLE:
                    nxt = Chem.RWMol(cur)
                    nxt.GetBondBetweenAtoms(plus, n).SetBondType(Chem.BondType.DOUBLE)
                    nxt.GetBondBetweenAtoms(n, k).SetBondType(Chem.BondType.SINGLE)
                    nxt.GetAtomWithIdx(plus).SetFormalCharge(0)
                    nxt.GetAtomWithIdx(k).SetFormalCharge(1)
                    Chem.SanitizeMol(nxt)
                    todo.append((nxt, k))
    carbon_forms = list(forms)
    extra = []
    bad = []
    plus_atoms = sorted({f["plus"] for f in carbon_forms})
    sm = mol(smi)
    for p in plus_atoms:
        for n in sm.GetAtomWithIdx(p).GetNeighbors():
            if n.GetIdx() in ring:
                continue
            klass = classify_x(sm, n)
            if klass in ("donor", "halogen"):
                extra.append({"plus": n.GetIdx(), "on": n.GetSymbol(), "from": p})
            elif klass == "withdrawer":
                bad.append(p)
    # Every lone pair form must be a valid molecule: build it and sanitise.
    for x in extra:
        # the carbon form whose + sits on x["from"], rebuilt by the same walk
        fm = _form_with_plus(base, start, ring, x["from"])
        fm.GetBondBetweenAtoms(x["from"], x["plus"]).SetBondType(Chem.BondType.DOUBLE)
        fm.GetAtomWithIdx(x["from"]).SetFormalCharge(0)
        fm.GetAtomWithIdx(x["plus"]).SetFormalCharge(1)
        Chem.SanitizeMol(fm)
        x["smiles"] = Chem.MolToSmiles(fm)
    return {
        "base": Chem.MolToSmiles(base),
        "form_smiles": {f["plus"]: f["smiles"] for f in carbon_forms},
        "attack": attack,
        "plus_carbons": plus_atoms,
        "carbon_forms": len(carbon_forms),
        "extra_forms": extra,
        "bad_forms": bad,
        "total": len(carbon_forms) + len(extra),
    }


def _form_with_plus(base: Chem.Mol, start: int, ring: set[int], target: int) -> Chem.RWMol:
    todo = [(Chem.RWMol(base), start)]
    seen = set()
    while todo:
        cur, plus = todo.pop()
        if plus == target:
            return cur
        if plus in seen:
            continue
        seen.add(plus)
        for b in cur.GetAtomWithIdx(plus).GetBonds():
            n = b.GetOtherAtomIdx(plus)
            if n not in ring or b.GetBondType() != Chem.BondType.SINGLE:
                continue
            for b2 in cur.GetAtomWithIdx(n).GetBonds():
                k = b2.GetOtherAtomIdx(n)
                if k in ring and k != plus and b2.GetBondType() == Chem.BondType.DOUBLE:
                    nxt = Chem.RWMol(cur)
                    nxt.GetBondBetweenAtoms(plus, n).SetBondType(Chem.BondType.DOUBLE)
                    nxt.GetBondBetweenAtoms(n, k).SetBondType(Chem.BondType.SINGLE)
                    nxt.GetAtomWithIdx(plus).SetFormalCharge(0)
                    nxt.GetAtomWithIdx(k).SetFormalCharge(1)
                    Chem.SanitizeMol(nxt)
                    todo.append((nxt, k))
    raise ValueError(f"no form puts the + on atom {target}")


def site_of(smi: str, rel: str) -> int:
    """The lowest-index ring C-H at this relation to the one substituent (benzene: any C-H)."""
    m = mol(smi)
    subs = substituents(smi)
    if not subs:
        return ring_sites(smi)[0]
    r = subs[0][0]
    hits = [s for s in ring_sites(smi) if relation(m, r, s) == rel]
    return hits[0]


def sigma_at(smi: str, rel: str) -> dict:
    return sigma_forms(smi, site_of(smi, rel))


def ring_n_sigma_forms(smi: str, attack: int) -> dict:
    """
    The sigma complex walk for a ring with N in it (pyrrole, pyridine), added
    30 Nov for u3-hetero-eas (owner question 19, the plan's "extend").

    The same moves as sigma_forms: the attacked carbon goes sp3, the + starts
    on its Kekule partner and moves along ring double bonds (C=C or C=N). Two
    additions. A + on a carbon bonded to a neutral N with three connections and
    no double bond (pyrrole's N-H) gives one more form, C=N+, with every atom
    an octet. A + that lands on a ring N with only two bonds is a sextet on N,
    flagged as the bad form. Every form is built and sanitised by RDKit.
    """
    src = mol(smi)
    rings = [set(r) for r in src.GetRingInfo().AtomRings() if attack in r and all(src.GetAtomWithIdx(i).GetIsAromatic() for i in r)]
    if len(rings) != 1:
        raise ValueError(f"{smi}: atom {attack} is not in one aromatic ring")
    ring = rings[0]
    m = Chem.RWMol(src)
    Chem.Kekulize(m, clearAromaticFlags=True)
    for a in m.GetAtoms():
        if a.GetSymbol() != "C":  # hold every heteroatom's H count, so a charge never adds or drops one
            a.SetNumExplicitHs(a.GetTotalNumHs())
            a.SetNoImplicit(True)
    at = m.GetAtomWithIdx(attack)
    if at.GetSymbol() != "C" or at.GetTotalNumHs() == 0:
        raise ValueError(f"{smi}: atom {attack} is not a ring C-H")
    dbl = [b for b in at.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtomIdx(attack) in ring]
    if len(dbl) != 1:
        raise ValueError(f"{smi}: attacked atom {attack} has no ring double bond in the Kekule form")
    start = dbl[0].GetOtherAtomIdx(attack)
    dbl[0].SetBondType(Chem.BondType.SINGLE)
    ei = m.AddAtom(Chem.Atom(35))
    m.AddBond(attack, ei, Chem.BondType.SINGLE)
    m.GetAtomWithIdx(start).SetFormalCharge(1)
    base = m.GetMol()
    Chem.SanitizeMol(base)

    forms: list[dict] = []
    seen: set[int] = set()
    todo = [(Chem.RWMol(base), start)]
    while todo:
        cur, plus = todo.pop()
        if plus in seen:
            continue
        seen.add(plus)
        pa = cur.GetAtomWithIdx(plus)
        sextet = pa.GetSymbol() == "N" and pa.GetDegree() + pa.GetTotalNumHs() == 2
        forms.append({"smiles": Chem.MolToSmiles(cur), "plus": plus, "on": pa.GetSymbol(), "octet": not sextet, "cur": cur})
        for b in pa.GetBonds():
            n = b.GetOtherAtomIdx(plus)
            if n not in ring or b.GetBondType() != Chem.BondType.SINGLE:
                continue
            for b2 in cur.GetAtomWithIdx(n).GetBonds():
                k = b2.GetOtherAtomIdx(n)
                if k in ring and k != plus and b2.GetBondType() == Chem.BondType.DOUBLE:
                    nxt = Chem.RWMol(cur)
                    nxt.GetBondBetweenAtoms(plus, n).SetBondType(Chem.BondType.DOUBLE)
                    nxt.GetBondBetweenAtoms(n, k).SetBondType(Chem.BondType.SINGLE)
                    nxt.GetAtomWithIdx(plus).SetFormalCharge(0)
                    nxt.GetAtomWithIdx(k).SetFormalCharge(1)
                    Chem.SanitizeMol(nxt)
                    todo.append((nxt, k))
    # The lone pair form: a + on a carbon beside a neutral, singly bonded N-H (or N-R).
    extra = []
    for f in [f for f in forms if f["on"] == "C"]:
        cur = f["cur"]
        for n in cur.GetAtomWithIdx(f["plus"]).GetNeighbors():
            if n.GetSymbol() != "N" or n.GetFormalCharge() != 0:
                continue
            if any(b.GetBondType() != Chem.BondType.SINGLE for b in n.GetBonds()) or n.GetDegree() + n.GetTotalNumHs() != 3:
                continue
            fm = Chem.RWMol(cur)
            fm.GetBondBetweenAtoms(f["plus"], n.GetIdx()).SetBondType(Chem.BondType.DOUBLE)
            fm.GetAtomWithIdx(f["plus"]).SetFormalCharge(0)
            fm.GetAtomWithIdx(n.GetIdx()).SetFormalCharge(1)
            Chem.SanitizeMol(fm)
            extra.append({"smiles": Chem.MolToSmiles(fm), "plus": n.GetIdx(), "on": "N", "octet": True})
    for f in forms:
        del f["cur"]
    every = forms + extra
    return {
        "attack": attack,
        "forms": every,
        "total": len(every),
        "n_octet": sum(1 for f in every if f["on"] == "N" and f["octet"]),
        "n_sextet": sum(1 for f in every if f["on"] == "N" and not f["octet"]),
    }


def ring_position(smi: str, atom: int) -> int:
    """Ring numbering from the N: 1 is N, 2 is a carbon bonded to it, and so on round the short way."""
    m = mol(smi)
    ns = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N" and a.IsInRing()]
    if len(ns) != 1:
        raise ValueError(f"{smi}: expected one ring N")
    return int(Chem.GetDistanceMatrix(m)[ns[0]][atom]) + 1


def ring_c_at(smi: str, position: int) -> int:
    """The lowest-index ring C-H at this position counted from the N."""
    m = mol(smi)
    hits = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and a.GetIsAromatic() and a.GetTotalNumHs() > 0
            and ring_position(smi, a.GetIdx()) == position]
    if not hits:
        raise ValueError(f"{smi}: no C-H at position {position}")
    return hits[0]


# ---------------------------------------------------------------------------
# Rule 4: reactions as graph edits
# ---------------------------------------------------------------------------

def run_all(smi: str, smarts: str) -> str:
    rxn = AllChem.ReactionFromSmarts(smarts)
    cur = mol(smi)
    for _ in range(6):
        outs = rxn.RunReactants((cur,))
        if not outs:
            break
        nxt = outs[0][0]
        Chem.SanitizeMol(nxt)
        cur = mol(Chem.MolToSmiles(nxt))
    return Chem.MolToSmiles(cur)


def reduce_nitro(smi: str) -> str:
    return run_all(smi, "[c:1][N+:2](=O)[O-]>>[c:1][N+0:2]")


def desulfonate(smi: str) -> str:
    return run_all(smi, "[c:1]S(=O)(=O)[OX2H1]>>[c:1]")


def aldehyde_or_ketone_to_ch2(smi: str) -> str:
    out = run_all(smi, "[c:1][CX3:2](=[O])[#6:3]>>[c:1][CH2:2][#6:3]")
    return run_all(out, "[c:1][CX3H1:2]=[O]>>[c:1][CH3:2]")


def benzylic_carbons(smi: str) -> list[int]:
    m = mol(smi)
    ring = benzene_ring(m)
    out = []
    for i in ring:
        for n in m.GetAtomWithIdx(i).GetNeighbors():
            if n.GetIdx() not in ring and n.GetSymbol() == "C" and n.GetHybridization() == Chem.HybridizationType.SP3 and n.GetTotalNumHs() > 0:
                out.append(n.GetIdx())
    return out


def benzylic_h_count(smi: str) -> int:
    m = mol(smi)
    return sum(m.GetAtomWithIdx(i).GetTotalNumHs() for i in benzylic_carbons(smi))


def benzylic_bromination(smi: str) -> str | None:
    sites = benzylic_carbons(smi)
    if not sites:
        return None
    return sorted({attach(smi, s, "Br") for s in sites})[0] if len(sites) == 1 else None


def benzylic_oxidation(smi: str) -> str:
    m = Chem.RWMol(mol(smi))
    ring = set(benzene_ring(m))
    cuts = []
    for i in ring:
        for n in m.GetAtomWithIdx(i).GetNeighbors():
            if n.GetIdx() not in ring and n.GetSymbol() == "C" and n.GetHybridization() == Chem.HybridizationType.SP3 and n.GetTotalNumHs() > 0:
                cuts.append((i, n.GetIdx()))
    drop: set[int] = set()
    for ring_atom, alpha in cuts:
        # everything reachable from alpha without passing back through the ring
        stack, seen = [alpha], {alpha}
        while stack:
            x = stack.pop()
            for nb in m.GetAtomWithIdx(x).GetNeighbors():
                j = nb.GetIdx()
                if j in ring or j in seen:
                    continue
                seen.add(j)
                stack.append(j)
        drop |= seen
    new_atoms = []
    for ring_atom, _ in cuts:
        c = m.AddAtom(Chem.Atom(6))
        o1 = m.AddAtom(Chem.Atom(8))
        o2 = m.AddAtom(Chem.Atom(8))
        m.AddBond(ring_atom, c, Chem.BondType.SINGLE)
        m.AddBond(c, o1, Chem.BondType.DOUBLE)
        m.AddBond(c, o2, Chem.BondType.SINGLE)
        new_atoms.append(c)
    for idx in sorted(drop, reverse=True):
        m.RemoveAtom(idx)
    out = m.GetMol()
    for a in out.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(out)
    return Chem.MolToSmiles(out)


def birch(smi: str) -> str:
    """Rule 4, Birch: which para pair goes sp3 is decided by the one substituent's class."""
    m = mol(smi)
    ring = list(benzene_ring(m))
    subs = substituents(smi)
    if len(subs) > 1:
        raise ValueError("Birch is modelled for one group at most")
    D = Chem.GetDistanceMatrix(m)
    if subs:
        r, _, klass = subs[0]
        if klass == "withdrawer":
            pair = (r, [i for i in ring if int(D[r][i]) == 3][0])
        else:
            o = sorted(i for i in ring if int(D[r][i]) == 1)[0]
            pair = (o, [i for i in ring if int(D[o][i]) == 3][0])
    else:
        pair = (ring[0], [i for i in ring if int(D[ring[0]][i]) == 3][0])
    rw = Chem.RWMol(m)
    Chem.Kekulize(rw, clearAromaticFlags=True)
    for i in ring:
        for b in rw.GetAtomWithIdx(i).GetBonds():
            if b.GetOtherAtomIdx(i) in ring:
                b.SetBondType(Chem.BondType.SINGLE)
    rest = [i for i in ring if i not in pair]
    # the four remaining carbons form two C=C bonds: pair them along the ring
    done = set()
    for i in rest:
        if i in done:
            continue
        for b in rw.GetAtomWithIdx(i).GetBonds():
            j = b.GetOtherAtomIdx(i)
            if j in rest and j not in done:
                b.SetBondType(Chem.BondType.DOUBLE)
                done |= {i, j}
                break
    for a in rw.GetAtoms():
        a.SetIsAromatic(False)
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    for b in rw.GetBonds():
        b.SetIsAromatic(False)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return Chem.MolToSmiles(out)


def degree(m: Chem.Mol, i: int) -> int:
    return sum(1 for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C")


def fc_cation_carbon(rcl: str) -> tuple[str, int, str]:
    """The alkyl part of R-Cl with the cation carbon after at most one 1,2 shift.

    Returns (alkyl SMILES with the cation carbon as atom 0, the shift made, the
    degree word). The alkyl is rebuilt as a fragment rooted on the cation carbon.
    """
    m = Chem.RWMol(mol(rcl))
    cl = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "Cl"]
    if len(cl) != 1:
        raise ValueError(rcl)
    c0 = m.GetAtomWithIdx(cl[0]).GetNeighbors()[0].GetIdx()
    m.RemoveAtom(cl[0])
    alkyl = m.GetMol()
    Chem.SanitizeMol(alkyl)
    c0 = c0 if c0 < cl[0] else c0 - 1
    d0 = degree(alkyl, c0)
    best = (d0, c0, "none")
    for n in alkyl.GetAtomWithIdx(c0).GetNeighbors():
        j = n.GetIdx()
        if n.GetTotalNumHs() > 0:
            d = degree(alkyl, j)
            if d > best[0]:
                best = (d, j, "hydride")
    if best[2] == "none":
        for n in alkyl.GetAtomWithIdx(c0).GetNeighbors():
            j = n.GetIdx()
            methyls = [k for k in n.GetNeighbors() if k.GetIdx() != c0 and k.GetSymbol() == "C" and degree(alkyl, k.GetIdx()) == 1]
            if methyls:
                # after one methyl moves from j to c0, j has lost one carbon neighbour
                d = degree(alkyl, j) - 1
                if d > d0:
                    rw = Chem.RWMol(alkyl)
                    mi = methyls[0].GetIdx()
                    rw.RemoveBond(j, mi)
                    rw.AddBond(c0, mi, Chem.BondType.SINGLE)
                    for a in rw.GetAtoms():
                        a.SetNoImplicit(False)
                        a.SetNumExplicitHs(0)
                    shifted = rw.GetMol()
                    Chem.SanitizeMol(shifted)
                    return (Chem.MolToSmiles(shifted, rootedAtAtom=j), "methyl", DEG_WORD[degree(shifted, j)])
    return (Chem.MolToSmiles(alkyl, rootedAtAtom=best[1]), best[2], DEG_WORD[best[0]])


DEG_WORD = {0: "methyl", 1: "primary", 2: "secondary", 3: "tertiary"}  # 0: CH3Cl, the one-carbon cation (5 Dec 2026)


def fc_alkylation(arene: str, rcl: str, rearrange: bool = True) -> str:
    if rearrange:
        frag, _, _ = fc_cation_carbon(rcl)
    else:
        m = Chem.RWMol(mol(rcl))
        cl = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "Cl"][0]
        c0 = m.GetAtomWithIdx(cl).GetNeighbors()[0].GetIdx()
        m.RemoveAtom(cl)
        al = m.GetMol()
        Chem.SanitizeMol(al)
        frag = Chem.MolToSmiles(al, rootedAtAtom=c0 if c0 < cl else c0 - 1)
    return attach(arene, ring_sites(arene)[0], frag)


# ---------------------------------------------------------------------------
# Names: OPSIN must read each one back as the drawn structure
# ---------------------------------------------------------------------------

NAME_CHECKS: list[tuple[str, str, str]] = []
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u3_opsin_"))


def run_opsin(names: list[str]) -> list[str]:
    """py2opsin writes a temp file in the working directory, so run it in a private one."""
    from py2opsin import py2opsin

    here = os.getcwd()
    os.chdir(OPSIN_DIR)
    try:
        got = py2opsin(names)
    finally:
        os.chdir(here)
    return list(got) if isinstance(got, list) else [got]


def check_name(smi: str, name: str, where: str) -> None:
    NAME_CHECKS.append((smi, name, where))


def check_names() -> None:
    if not NAME_CHECKS or COLLECT:
        return
    parsed = run_opsin([n for _, n, _ in NAME_CHECKS])
    for (smi, name, where), got in zip(NAME_CHECKS, parsed):
        if not got or canon(got) != canon(smi):
            fail(f"{where}: OPSIN reads '{name}' as {got or 'nothing'}, the drawing is {canon(smi)}")


# ---------------------------------------------------------------------------
# Figures (Unit 1's format: bonds, labels, rings, 120 x 84), as in u2_pools.py
# ---------------------------------------------------------------------------

W, H_FIG = 120, 84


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
        # an anchored label runs one way from x: about 0.6 em per visible character
        width = 0.6 * lab.get("size", 15) * len(lab["t"].replace("_", ""))
        if lab.get("anchor") == "start" and lab["x"] + width > W:
            fail(f"figure {what}: label {lab['t']} runs off the right edge")
        if lab.get("anchor") == "end" and lab["x"] - width < 0:
            fail(f"figure {what}: label {lab['t']} runs off the left edge")
    for r in fig.get("rings", []):
        if r["x"] - r["r"] < 0 or r["x"] + r["r"] > W or r["y"] - r["r"] < 0 or r["y"] + r["r"] > H_FIG:
            fail(f"figure {what}: marker ring outside the viewBox")


def figure(smi: str, marks: list[int] | None = None, h_on: list[int] | None = None,
           where: dict[int, tuple[float, float]] | None = None) -> dict:
    """
    `where` hands back each atom's drawn position, so a ring can be numbered (option_cards.py).

    A skeletal drawing in Unit 1's format. Off-ring heteroatoms are condensed
    with their H count (OH, NH_2); charges sit beside their atom; `marks`
    circles atoms; `h_on` draws one explicit H on each listed carbon (the
    sigma complex's sp3 C-H is the point of an arenium question).
    """
    base = Chem.Mol(mol(smi))
    Chem.Kekulize(base, clearAromaticFlags=True)
    m = base
    rdDepictor.Compute2DCoords(m)
    conf = m.GetConformer()
    pts = [(conf.GetAtomPosition(i).x, -conf.GetAtomPosition(i).y) for i in range(m.GetNumAtoms())]
    marks = marks or []

    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    span_x = max(xs) - min(xs) or 1.0
    span_y = max(ys) - min(ys) or 1.0
    lengths = [math.dist(pts[b.GetBeginAtomIdx()], pts[b.GetEndAtomIdx()]) for b in m.GetBonds()]
    unit = sum(lengths) / len(lengths)
    # LIE IT DOWN (owner, 30 Nov 2026: "why don't the other rings look that good?").
    # The box is 84 wide and 50 tall, so a para ring that RDKit laid out tall was
    # shrunk to fit the height while the stroke stayed the same, and read as a small
    # chunky blob. Turn the drawing to whichever 30-degree step lets it draw biggest.
    # A rotation in the plane, so wedges and every stereo reading are unchanged.
    def _fit(ps: list[tuple[float, float]]) -> float:
        sx = max(p[0] for p in ps) - min(p[0] for p in ps) or 1.0
        sy = max(p[1] for p in ps) - min(p[1] for p in ps) or 1.0
        return min(20.0 / unit, 84.0 / sx, 50.0 / sy)

    def _turn(ps: list[tuple[float, float]], k: int) -> list[tuple[float, float]]:
        c, s = math.cos(k * math.pi / 6), math.sin(k * math.pi / 6)
        return [(x * c - y * s, x * s + y * c) for x, y in ps]

    best_k = max(range(12), key=lambda k: (round(_fit(_turn(pts, k)), 6), -k))
    if best_k:
        pts = _turn(pts, best_k)
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        span_x = max(xs) - min(xs) or 1.0
        span_y = max(ys) - min(ys) or 1.0
    scale = min(20.0 / unit, 84.0 / span_x, 50.0 / span_y)
    cx = (max(xs) + min(xs)) / 2
    cy = (max(ys) + min(ys)) / 2

    def at(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H_FIG / 2 + 2 + (pts[i][1] - cy) * scale)

    if where is not None:
        where.update({a.GetIdx(): tuple(r1(v) for v in at(a.GetIdx())) for a in m.GetAtoms()})

    # NO2 and SO3H are written condensed, as a textbook does: their oxygens are
    # not drawn and one label stands for the group.
    hidden: set[int] = set()
    condensed: dict[int, tuple[str, str]] = {}
    for a in m.GetAtoms():
        nh2 = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "N" and n.GetDegree() == 1]
        if a.GetSymbol() == "N" and a.GetDegree() == 2 and len(nh2) == 1 and not a.IsInRing():
            # a hydrazone's =N-NH2 is written NNH2, so no N-N stub sits between two labels
            condensed[a.GetIdx()] = ("NNH_2", "H_2NN")
            hidden |= set(nh2)
            continue
        oxy = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "O"]
        if a.GetDegree() != len(oxy) + 1:
            continue  # only a group hanging off something else is condensed
        if a.GetSymbol() == "N" and a.GetFormalCharge() == 1 and len(oxy) == 2 and not a.IsInRing():
            condensed[a.GetIdx()] = ("NO_2", "O_2N")
            hidden |= set(oxy)
        elif a.GetSymbol() == "S" and len(oxy) == 3 and not a.IsInRing():
            condensed[a.GetIdx()] = ("SO_3H", "HO_3S")
            hidden |= set(oxy)

    labelled = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() != "C"}
    bonds = []
    for b in m.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        if i in hidden or j in hidden:
            continue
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
        if not angles:
            return -math.pi / 2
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
        if i in hidden:
            continue
        if i in condensed:
            x, y = at(i)
            nb = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() not in hidden][0]
            dx = x - at(nb)[0]
            right, left = condensed[i]
            if dx > 3:
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": right, "size": 13, "anchor": "start"})
            elif dx < -3:
                labels.append({"x": r1(x + 4.5), "y": r1(y + 5), "t": left, "size": 13, "anchor": "end"})
            elif right == "NNH_2":
                # the bond must meet the first N, not the middle of the text
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": right, "size": 13, "anchor": "start"})
            else:
                labels.append({"x": r1(x), "y": r1(y + 5), "t": right, "size": 13})
            continue
        theta = gap_angle(i)
        if i in labelled:
            x, y = at(i)
            hs = a.GetTotalNumHs()
            t = sym + ("H" if hs else "") + (f"_{hs}" if hs > 1 else "")
            labels.append({"x": r1(x), "y": r1(y + 5), "t": t, "size": 13})
        mark = "+" if a.GetFormalCharge() > 0 else MINUS if a.GetFormalCharge() < 0 else None
        if mark is not None:
            if sym == "C":
                x, y = out(i, 8, theta)
            else:
                x, y = at(i)
                x += 9 if len(labels[-1]["t"]) == 1 else 13
                y -= 6
            labels.append({"x": r1(x), "y": r1(y + 4.5), "t": mark, "size": 13})
    rings = []
    for i in marks:
        x, y = at(i)
        rings.append({"x": r1(x), "y": r1(y), "r": 7})
    for i in h_on or []:
        # Two groups on an sp3 ring carbon: the H goes OUTSIDE the ring, halfway between the E and a
        # ring bond (25 Dec 2026: the widest gap is the inside of the ring, and the H landed on a bond).
        x0, y0 = at(i)
        ring = next(r for r in m.GetRingInfo().AtomRings() if i in r)
        away = math.atan2(y0 - sum(at(k)[1] for k in ring) / len(ring), x0 - sum(at(k)[0] for k in ring) / len(ring))
        bonded = [math.atan2(at(n.GetIdx())[1] - y0, at(n.GetIdx())[0] - x0) for n in m.GetAtomWithIdx(i).GetNeighbors()]
        spots = [away + math.radians(d) for d in (-60, 60)]
        th = max(spots, key=lambda s: (round(min(1 - math.cos(s - b) for b in bonded), 3), -math.sin(s)))
        x1, y1 = x0, y0
        x2, y2 = out(i, 11, th)
        hx, hy = out(i, 17, th)
        bonds.append({"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)})
        labels.append({"x": r1(hx), "y": r1(hy + 4), "t": "H", "size": 11})

    fig: dict = {"bonds": bonds}
    if labels:
        fig["labels"] = labels
    if rings:
        fig["rings"] = rings
    check_bounds(fig, smi)
    return fig


# ---------------------------------------------------------------------------
# Entries
# ---------------------------------------------------------------------------

POOLS: dict[str, list[dict]] = {}
VISUALS: dict[str, dict] = {}
TILES: dict[str, dict] = {}
SORT_FIGURES: dict[str, dict] = {}
IDS: set[str] = set()
CORRECT_INDEX: list[int] = []
CONVENTIONS: dict[str, str] = {}

CAPS = {"prompt": 90, "brief": 110, "option": 48, "why": 320}
CARD_CAP = 34


def lint_copy(where: str, text: str, cap: int | None = None) -> None:
    if cap is not None and len(text) > cap:
        fail(f"{where}: {len(text)} characters, over {cap}: {text}")
    if "?" in text:
        fail(f"{where}: has a question mark")
    if EM_DASH in text:
        fail(f"{where}: has an em dash")
    if text.strip() == "":
        fail(f"{where}: empty")
    for banned in ("you should have", "obviously", "of course", "try again", "you failed", "as you know", "review the chapter"):
        if banned in text.lower():
            fail(f"{where}: banned phrase '{banned}'")


def lint_arith(where: str, text: str) -> None:
    if re.search(r"[0-9]\s*[+*/=]\s*[0-9]", text) or re.search(r"\b(calculate|compute|how many moles)\b", text, re.I):
        fail(f"{where}: reads as arithmetic, which the easy MCQ rule bans in a prompt or brief")


def named(smi: str, name: str, caption: str | None = None, check: bool = True, **kw) -> dict:
    if check:
        check_name(smi, name, caption or name)
    return {"figure": figure(smi, **kw), "name": caption or name}


def structure(smi: str, name: str, caption: str | None = None, check: bool = True, **kw) -> dict:
    return {"kind": "structure", **named(smi, name, caption, check, **kw)}


def pair(a: dict, b: dict) -> dict:
    return {"kind": "pair", "a": a, "b": b}


def prov(what: str, section: str, convention: str | None = None) -> str:
    tail = f" Rests on an authored convention: {convention}." if convention else ""
    return f"{SCRIPT}: {what}. {os16(section)}.{tail}"


def mcq(node: str, id: str, prompt: str, options: list[tuple[str, str, str]], derived: str | None,
        correct: str, explanation: str, provenance: str, visual: dict, tiles: dict | None = None,
        brief: str | None = None, level: int = 1, concepts: tuple[str, ...] = ("ewg_edg_rubric",),
        convention: str | None = None) -> None:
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
    # Specs are written right answer first; rotate by a stable hash of the id so
    # the key lands in every slot across the unit, the same order on every run.
    turn = sum(map(ord, id)) % len(options)
    options = options[turn:] + options[:turn]
    if derived is None:
        fail(f"{id}: the script could not derive an answer")
    elif derived != correct:
        fail(f"{id}: authored answer {correct}, derived answer {derived}")
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u3-"):
        fail(f"{id}: ids start u3-")
    IDS.add(id)
    ids = [o for o, _, _ in options]
    if len(set(ids)) != len(ids):
        fail(f"{id}: two options share an id")
    if correct in ids:
        CORRECT_INDEX.append(ids.index(correct))
    beat = {"kind": "mcq", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level], "prompt": prompt}
    if brief is not None:
        beat["brief"] = brief
    beat["correctOptionId"] = correct
    beat["options"] = [{"id": o, "text": t, "why": w} for o, t, w in options]
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "mcq", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    VISUALS[id] = visual
    if tiles is not None:
        if set(tiles) != set(ids):
            fail(f"{id}: tiles {sorted(tiles)} do not match options")
        TILES[id] = tiles
    if convention:
        CONVENTIONS[id] = convention


def ladder(node: str, id: str, cards: list[tuple[str, str, str, str, str]], key, prompt: str, brief: str,
           criterion: str, track: tuple[str, str], problem_prompt: str, solution: tuple[str, str, str],
           distractors: list[tuple[str, list[str], str, tuple[str, str, str]]], explanation: str,
           provenance: str, concepts: tuple[str, ...], topic: str, difficulty: int = 1100) -> None:
    """
    One sort ladder. cards: (card id, label, SMILES, OPSIN name, why), authored
    first-to-last. `key(smiles)` gives each card's derived rank value; the
    authored order must be strictly increasing in it, else the run is refused.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    ranks = [key(c[2]) for c in cards]
    if ranks != sorted(ranks) or len(set(ranks)) != len(ranks):
        fail(f"{id}: ladder order is not derivable: {list(zip([c[0] for c in cards], ranks))}")
    order = [c[0] for c in cards]
    for did, dorder, _, _ in distractors:
        if sorted(dorder) != sorted(order):
            fail(f"{id}: distractor {did} is not a permutation")
        if dorder == order:
            fail(f"{id}: distractor {did} is the right answer")
    for cid, label, _, _, why in cards:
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
        "problemId": "u3-pool-" + id,
        "topic": topic,
        "difficulty": difficulty,
        "problemPrompt": problem_prompt,
        "criterionText": track[0].lower(),
        "items": [{"id": c[0], "text": c[1]} for c in cards],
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
            "notes": {c[0]: c[4] for c in cards},
        },
        "trackEnds": {"first": track[0], "last": track[1]},
        "meanings": [
            {"id": did, "cause": "order_fully_reversed" if cause == "ordering_is_reversed" else "order_adjacent_pair_swapped"}
            for did, _, cause, _ in distractors
        ],
        "explanation": explanation,
        "provenance": provenance,
    })
    SORT_FIGURES[id] = {c[0]: named(c[2], c[3], c[1]) for c in cards}


def match(node: str, id: str, prompt: str, brief: str, pairs: list[tuple[str, str, str, str, str | None]],
          explanation: str, provenance: str, concepts: tuple[str, ...]) -> None:
    """
    One match board. pairs: (pair id, left card, right card, why, derived
    right card[, left figure]). The authored right card must equal the derived
    one. The left figure draws the left card's molecule above its name.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    rights = [p[2] for p in pairs]
    if len(set(rights)) != len(rights):
        fail(f"{id}: two pairs share a right hand card, so the board has two answers")
    for pid, left, right, why, derived, *_ in pairs:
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
        "pairs": [{"id": p[0], "left": p[1], "right": p[2], "why": p[3], **({"leftFigure": p[5]} if len(p) > 5 else {})}
                  for p in pairs],
    }
    POOLS.setdefault(node, []).append({"__match__": True, "beat": beat, "explanation": explanation, "provenance": provenance})


def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def only_one(products: list[str], where: str) -> str:
    """The one derived product a drawing can grade; refuses the run when the model gives two."""
    if len(products) != 1:
        fail(f"{where}: the model gives {len(products)} major products, and a drawing grades one")
        return products[0] if products else "C"
    return products[0]


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str,
         why: str, look_at: str, explanation: str, provenance: str,
         misses: list[tuple[str, str, str, str]], level: int = 3,
         concepts: tuple[str, ...] = ("ewg_edg_rubric",)) -> None:
    """
    One "Draw it" entry (beats/draw), in Units 1, 2 and 4's shape (added 30 Nov).
    `answer` is the SMILES the model derived; it is graded on the standard InChI
    RDKit writes here, stereo off. misses: (id, SMILES, name, coach line), each
    a structure the same model says a student is likely to draw instead.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u3-"):
        fail(f"{id}: ids start u3-")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    check_name(smi, answer_name, id)
    key = inchi_of(smi)
    out_misses = []
    for mid, msmi, mname, says in misses:
        lint_copy(f"{id} miss {mid}", says, CAPS["why"])
        mi = inchi_of(canon(msmi))
        if mi == key:
            fail(f"{id}: miss {mid} grades as the answer")
        out_misses.append({"id": mid, "inchi": mi, "smiles": canon(msmi), "name": mname, "says": says})
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief, "visual": visual,
        "answer": {"smiles": smi, "inchi": key, "name": answer_name, "figure": figure(smi)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    if out_misses:
        beat["misses"] = out_misses
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )


def key_in(options: dict[str, str], wanted: list[str]) -> str | None:
    """The one option whose structure is in the derived set; None if zero or two match."""
    want = {canon(s) for s in wanted}
    hits = [o for o, smi in options.items() if canon(smi) in want]
    return hits[0] if len(hits) == 1 else None


def key_out(options: dict[str, str], wanted: list[str]) -> str | None:
    """The one option whose structure is NOT in the derived set."""
    want = {canon(s) for s in wanted}
    hits = [o for o, smi in options.items() if canon(smi) not in want]
    return hits[0] if len(hits) == 1 else None


def key_eq(options: dict[str, str], target: str | None) -> str | None:
    if target is None:
        return None
    return key_in(options, [target])


def tiles_of(options: dict[str, tuple[str, str]]) -> dict:
    """options: id -> (SMILES, OPSIN name). Every tile is drawn and its name checked."""
    return {o: named(smi, name) for o, (smi, name) in options.items()}


CLASS_TEXT = {
    "donor": "o/p director, activating",
    "alkyl": "o/p director, activating",
    "halogen": "o/p director, deactivating",
    "withdrawer": "meta director, deactivating",
}


# ---------------------------------------------------------------------------
# Compounds used across nodes. (SMILES, OPSIN-checkable name)
# ---------------------------------------------------------------------------

C = {
    "benzene": ("c1ccccc1", "benzene"),
    "toluene": ("Cc1ccccc1", "toluene"),
    "anisole": ("COc1ccccc1", "anisole"),
    "phenol": ("Oc1ccccc1", "phenol"),
    "aniline": ("Nc1ccccc1", "aniline"),
    "acetanilide": ("CC(=O)Nc1ccccc1", "N-phenylacetamide"),
    "ethylbenzene": ("CCc1ccccc1", "ethylbenzene"),
    "cumene": ("CC(C)c1ccccc1", "isopropylbenzene"),
    "tbubenzene": ("CC(C)(C)c1ccccc1", "tert-butylbenzene"),
    "propylbenzene": ("CCCc1ccccc1", "propylbenzene"),
    "butylbenzene": ("CCCCc1ccccc1", "butylbenzene"),
    "chlorobenzene": ("Clc1ccccc1", "chlorobenzene"),
    "bromobenzene": ("Brc1ccccc1", "bromobenzene"),
    "nitrobenzene": ("O=[N+]([O-])c1ccccc1", "nitrobenzene"),
    "benzaldehyde": ("O=Cc1ccccc1", "benzaldehyde"),
    "benzonitrile": ("N#Cc1ccccc1", "benzonitrile"),
    "benzoic": ("O=C(O)c1ccccc1", "benzoic acid"),
    "acetophenone": ("CC(=O)c1ccccc1", "acetophenone"),
    "propiophenone": ("CCC(=O)c1ccccc1", "1-phenylpropan-1-one"),
    "butyrophenone": ("CCCC(=O)c1ccccc1", "1-phenylbutan-1-one"),
    "benzophenone": ("O=C(c1ccccc1)c1ccccc1", "benzophenone"),
    "mebenzoate": ("COC(=O)c1ccccc1", "methyl benzoate"),
    "cf3benzene": ("FC(F)(F)c1ccccc1", "(trifluoromethyl)benzene"),
    "bsa": ("O=S(=O)(O)c1ccccc1", "benzenesulfonic acid"),
    "pxylene": ("Cc1ccc(C)cc1", "1,4-dimethylbenzene"),
    "oxylene": ("Cc1ccccc1C", "1,2-dimethylbenzene"),
    "chlorotoluene2": ("Cc1ccccc1Cl", "1-chloro-2-methylbenzene"),
    "pnitrotoluene": ("Cc1ccc([N+](=O)[O-])cc1", "1-methyl-4-nitrobenzene"),
    "tbutoluene": ("Cc1ccc(C(C)(C)C)cc1", "1-tert-butyl-4-methylbenzene"),
    "methylanisole": ("COc1ccc(C)cc1", "1-methoxy-4-methylbenzene"),
}


def S(key: str) -> str:
    return C[key][0]


def N(key: str) -> str:
    return C[key][1]


# ---------------------------------------------------------------------------
# u3-arenium: the sigma complex
# ---------------------------------------------------------------------------

def node_arenium() -> None:
    node = "u3-arenium"
    concepts = ("resonance_delocalisation",)
    sec = "16.1"
    bz = S("benzene")
    sig = sigma_at(bz, "ortho")
    m = mol(bz)
    rel_words = sorted({relation(m, sig["attack"], p) for p in sig["plus_carbons"]})
    derived = "op" if rel_words == ["ortho", "para"] else "m" if rel_words == ["meta"] else "self" if sig["attack"] in sig["plus_carbons"] else None
    # draw the sigma complex with the sp3 C-H shown
    base_m = mol(sig["base"])
    sp3 = [a.GetIdx() for a in base_m.GetAtoms() if a.IsInRing() and a.GetHybridization() == Chem.HybridizationType.SP3]
    vis = structure(sig["base"], "", "the sigma complex: Br added at the sp3 carbon", check=False, h_on=sp3)
    # Answered by tapping the carbons (25 Dec 2026): C1 is the carbon Br bonded to.
    ring_plus = [("op", "C2, C4 and C6", "Pushing a C=C toward the + moves the charge two carbons along each time. It visits ortho, then para, then the other ortho."),
                 ("m", "C3 and C5", "Those are the meta carbons. Every shift moves the + two atoms, so it skips them every time."),
                 ("part", "C2 and C6", "That is part of the set. Push each C=C toward the + and follow it until it reaches the other side of C1."),
                 ("self", "C1, the carbon that took the bromine", "C1 is now sp3 with four bonds (ring, ring, H, Br). It has no empty p orbital, so it cannot hold the +.")]
    at: dict[int, tuple[float, float]] = {}
    fig_sig = figure(sig["base"], h_on=sp3, where=at)
    mcq(node, "u3-aren-meet-where", "Pick the carbons that share the + after bromine bonds to C1.",
        ring_plus, oc.carbon_answer(ring_plus, oc.carbons_at(set(rel_words))), "op",
        "The arenium (sigma complex) cation spreads its + over three carbons, the two ortho to the sp3 carbon and the one para to it. The + moves along the ring's C=C bonds two carbons at a time, so it never lands on a meta carbon.",
        prov("sigma complex walk on benzene: + on " + ", ".join(rel_words) + " carbons", sec),
        {"kind": "structure", "figure": oc.numbered(fig_sig, [at[i] for i in oc.ring_from(sig["base"], sp3[0])]), "name": "the sigma complex: Br added at C1"},
        brief="Start the + beside the sp3 carbon, then push each C=C toward it.", level=0, concepts=concepts)

    derived = {3: "three", 2: "two", 4: "four"}.get(sig["total"])
    mcq(node, "u3-aren-count", "Count the resonance forms of benzene's sigma complex.",
        [("two", "2 forms", "You counted the moves. Two moves, ortho to para to the other ortho, put the + on three carbons."),
         ("three", "3 forms", "The + visits three carbons in turn (ortho, para, ortho to the sp3 carbon). One form per carbon gives three."),
         ("six", "6 forms", "Six would put the + on every ring carbon, the sp3 one included. The charge only reaches every other sp2 carbon.")],
        derived, "three",
        "There are three forms because the + walks ortho, para, ortho around the five sp2 carbons. The sp3 carbon never carries it.",
        prov(f"sigma complex walk on benzene: {sig['total']} forms, each sanitised by RDKit", sec), vis, concepts=concepts)

    hyb = mol(sig["base"]).GetAtomWithIdx(sig["attack"]).GetHybridization()
    derived = {Chem.HybridizationType.SP3: "sp3", Chem.HybridizationType.SP2: "sp2"}.get(hyb)
    mcq(node, "u3-aren-sp3", "Work out the hybridisation of the ring carbon that took the Br.",
        [("sp2", "sp2, still part of the ring's pi system", "It was sp2 before the attack. Its pi electrons went into the new C-Br bond, which leaves four sigma bonds on it."),
         ("sp3", "sp3, with an H and a Br on it", "Four sigma bonds (two ring carbons, H, Br) make it sp3, which is why the ring has stopped being aromatic for this step."),
         ("sp", "sp, like a carbon in a triple bond", "An sp carbon has two pi bonds. This carbon has none left after the attack.")],
        derived, "sp3",
        "The attacked carbon goes sp3. One sp3 carbon breaks the ring's loop of p orbitals, so the sigma complex is not aromatic.",
        prov("RDKit hybridisation of the attacked carbon in the sanitised sigma complex", sec), vis, concepts=concepts)

    k = Chem.Mol(mol(sig["base"]))
    Chem.Kekulize(k, clearAromaticFlags=True)
    dbl = sum(1 for b in k.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE and b.IsInRing())
    pi_e = 2 * dbl
    sp2_c = sum(1 for a in k.GetAtoms() if a.IsInRing() and a.GetHybridization() == Chem.HybridizationType.SP2)
    derived = "four-five" if (pi_e, sp2_c) == (4, 5) else None
    mcq(node, "u3-aren-pi", "Count the pi electrons spread over the sigma complex's sp2 carbons.",
        [("six-six", "6 electrons over 6 carbons", "That is benzene before the attack. Two of the six pi electrons left to make the C-Br bond, which also turned one carbon sp3."),
         ("four-five", "4 electrons over 5 carbons", "Two C=C bonds remain, 4 electrons, spread over the five carbons that are still sp2. Four electrons in five p orbitals make a cation."),
         ("six-five", "6 electrons over 5 carbons", "Six electrons on five carbons would be an anion. The ring gave two electrons to the bromine, which leaves it one short of neutral.")],
        derived, "four-five",
        "Four pi electrons over five carbons is one electron short of neutral, which is the + of the sigma complex.",
        prov(f"Kekule sigma complex: {dbl} ring C=C, {sp2_c} sp2 ring carbons", sec), vis, concepts=concepts)

    # last step: lose H+ from the sp3 carbon
    prod_sub = canon("Brc1ccccc1")
    prod_add = canon("BrC1C=CC=CC1Br")
    derived = "sub" if is_aromatic(prod_sub) and not is_aromatic(prod_add) else None
    mcq(node, "u3-aren-rearom", "The sigma complex needs one more step to get its aromatic ring back.",
        [("sub", "Lose H+ from the sp3 carbon", "Losing that H+ puts its bond pair back into the ring. With six pi electrons on six sp2 carbons the ring is aromatic again, and the product is bromobenzene."),
         ("add", "Add Br- to a + carbon", "That is what an alkene's cation does. Here it would leave two sp3 ring carbons in a nonaromatic diene, throwing away the ring's stabilisation."),
         ("lose-br", "Lose Br+ from the sp3 carbon", "That runs the first step backwards, giving benzene again. It can happen, but it gets you no product.")],
        derived, "sub",
        "A base takes the H+ off the sp3 carbon and the ring is aromatic again. Bromide could add instead, but that leaves a nonaromatic diene, so losing H+ wins because it gets the aromatic stabilisation back.",
        prov("RDKit aromatic flags: bromobenzene aromatic, 5,6-dibromocyclohexa-1,3-diene not", sec), vis, concepts=concepts)

    vis2 = pair(named(prod_sub, "bromobenzene"), named(prod_add, "5,6-dibromocyclohexa-1,3-diene"))
    mcq(node, "u3-aren-which", "Only one of these two products forms when benzene reacts with Br₂ and FeBr₃.",
        [("sub", "Bromobenzene, the substitution product", "Its ring is still aromatic, with six pi electrons on six sp2 carbons. Addition offers nothing that makes up for losing that."),
         ("add", "The dibromodiene, the addition product", "Two sp3 carbons break the ring's loop of p orbitals, so this product has lost aromaticity. An alkene adds Br2 this way. Benzene doesn't, because it would give up too much."),
         ("both", "Both, in about equal amounts", "Only one of them keeps aromaticity. The addition product is not formed under Br2 and FeBr3.")],
        derived, "sub",
        "Substitution keeps the aromatic ring and addition would destroy it, which is why EAS is substitution.",
        prov("RDKit aromatic flags on both products", sec), vis2, level=1, concepts=concepts)

    # toluene para attack: + reaches the carbon that carries CH3
    tol = S("toluene")
    sp = sigma_at(tol, "para")
    sm = sigma_at(tol, "meta")
    ring_c = substituents(tol)[0][0]
    derived = "para" if ring_c in sp["plus_carbons"] and ring_c not in sm["plus_carbons"] else None
    mcq(node, "u3-aren-tert", "Attack at one position of toluene lets the + land right on the CH3-bearing carbon.",
        [("para", "Attack para to the CH3", "Para attack spreads the + ortho, para, ortho from the new sp3 carbon. The para spot is the carbon holding CH3, which makes one form a tertiary cation."),
         ("meta", "Attack meta to the CH3", "From a meta sp3 carbon the + visits three other carbons. The one holding CH3 is never among them."),
         ("none", "No attack does that", "Ortho attack reaches it. So does para. The walk skips a carbon each time, so count from the sp3 carbon to the CH3 carbon.")],
        derived, "para",
        "Ortho or para attack lets one form put the + on the carbon carrying CH3, a tertiary cation. Meta attack never does, which is why CH3 directs ortho and para.",
        prov("sigma complex walk on toluene, para versus meta attack", sec),
        structure(tol, N("toluene"), "toluene", marks=[ring_c]), level=2, concepts=concepts)

    an = S("anisole")
    pa = sigma_at(an, "para")
    me = sigma_at(an, "meta")
    derived = {(4, 3): "4v3"}.get((pa["total"], me["total"]))
    mcq(node, "u3-aren-anisole", "Count the forms for para versus meta attack on anisole.",
        [("4v3", "Para 4 forms, meta 3 forms", "Para attack puts the + on the carbon holding OMe. Oxygen's lone pair can share it there, giving a fourth form where every atom has an octet. Meta attack never reaches that carbon."),
         ("3v3", "Para 3 forms, meta 3 forms", "That counts only the carbon forms. The oxonium form, with O+ double bonded to the ring, only exists when the + reaches the OMe carbon."),
         ("3v4", "Para 3 forms, meta 4 forms", "The extra form needs the + beside the oxygen. From a meta sp3 carbon the + never lands on the OMe carbon.")],
        derived, "4v3",
        "Para (and ortho) attack on anisole gives a fourth form with O+ and full octets, while meta attack gets only three. More forms make a more stable cation, so attack there is faster.",
        prov(f"sigma complex walk on anisole: para {pa['total']} forms, meta {me['total']}", sec),
        structure(an, N("anisole"), "anisole"), level=2, concepts=concepts)


# ---------------------------------------------------------------------------
# Halogenation, nitration, sulfonation, acylation: product questions
# ---------------------------------------------------------------------------

def product_tiles(start: str, e: str, names: dict[str, str]) -> tuple[dict[str, str], dict]:
    """ortho / meta / para products of `start` with electrophile e; names keyed by rel."""
    m = mol(start)
    r = substituents(start)[0][0]
    smis = {}
    for rel in ("ortho", "meta", "para"):
        s = [x for x in ring_sites(start) if relation(m, r, x) == rel][0]
        smis[rel] = attach(start, s, E_FRAG[e])
    tiles = {rel: named(smis[rel], names[rel]) for rel in names}
    return {rel: smis[rel] for rel in names}, tiles


def node_halo() -> None:
    node = "u3-halo"
    sec = "16.1"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")
    prod = eas_major(bz, "Br")
    opts = {"sub": canon("Brc1ccccc1"), "add": canon("BrC1C=CC=CC1Br"), "cyc": canon("BrC1CCCCC1")}
    mcq(node, "u3-halo-meet", "Name the product when benzene reacts with Br₂ and FeBr₃.",
        [("sub", "Bromobenzene", "Br takes the place of one ring H while the ring stays aromatic. FeBr3 is what makes that substitution happen."),
         ("add", "The dibromodiene", "That is Br2 adding across a C=C, the alkene reaction. Benzene does not do it because it would lose its aromaticity."),
         ("cyc", "Bromocyclohexane", "That would need all three C=C bonds gone, with hydrogen added. Nothing here supplies hydrogen.")],
        key_in(opts, prod), "sub",
        "Benzene with Br2 and FeBr3 gives bromobenzene. One C-H becomes C-Br and the ring stays aromatic. It substitutes rather than adds because addition would cost the ring its aromaticity.",
        prov("Rule 2: Br on the one unique ring site of benzene", sec), structure(bz, "benzene", "benzene + Br₂, FeBr₃"),
        tiles={"sub": named(opts["sub"], "bromobenzene"), "add": named(opts["add"], "5,6-dibromocyclohexa-1,3-diene"),
               "cyc": named(opts["cyc"], "bromocyclohexane")}, level=0, concepts=concepts)

    prod = eas_major(bz, "Cl")
    opts = {"cl": canon("Clc1ccccc1"), "dicl": canon("Clc1ccccc1Cl"), "br": canon("Brc1ccccc1")}
    mcq(node, "u3-halo-cl", "Work out what benzene gives when Cl₂ and FeCl₃ replace the bromine reagents.",
        [("cl", "Chlorobenzene", "Cl2 with its matching Lewis acid FeCl3 puts one Cl on the ring in place of one H."),
         ("dicl", "1,2-Dichlorobenzene", "Two Cl in one pass would need a second substitution. Chlorine deactivates the ring, so the first product reacts slower than benzene."),
         ("br", "Bromobenzene", "There is no bromine in the flask. The only halogen on offer is chlorine.")],
        key_in(opts, prod), "cl",
        "Cl2 and FeCl3 give chlorobenzene. The Lewis acid carries the same halogen so it cannot scramble the product.",
        prov("Rule 2: Cl on benzene's unique site", sec), structure(bz, "benzene", "benzene + Cl₂, FeCl₃"),
        tiles={"cl": named(opts["cl"], "chlorobenzene"), "dicl": named(opts["dicl"], "1,2-dichlorobenzene"), "br": named(opts["br"], "bromobenzene")},
        concepts=concepts)

    tol = S("toluene")
    major = eas_major(tol, "Br")
    smis, tiles = product_tiles(tol, "Br", {"ortho": "1-bromo-2-methylbenzene", "meta": "1-bromo-3-methylbenzene", "para": "1-bromo-4-methylbenzene"})
    mcq(node, "u3-halo-tol-out", "Br₂ and FeBr₃ make very little of one bromotoluene.",
        [("ortho", "The ortho product", "Because CH3 is an o/p director, ortho attack is one of the two main routes. Its sigma complex has a tertiary cation form."),
         ("meta", "The meta product", "Meta attack never puts the + on the CH3-bearing carbon. With no help from the methyl, little of it forms."),
         ("para", "The para product", "Para is a main product because its sigma complex has a tertiary cation form beside the CH3.")],
        key_out(smis, major), "meta",
        "CH3 directs ortho and para, because only those attacks give a tertiary cation form beside the CH3. Both of those products form, and meta is the minor one.",
        prov("Rule 1: CH3 is alkyl, o/p. Rule 2 major sites ortho and para", sec), structure(tol, N("toluene"), "toluene + Br₂, FeBr₃"),
        tiles=tiles, concepts=concepts)

    nb = S("nitrobenzene")
    major = eas_major(nb, "Br")
    smis, tiles = product_tiles(nb, "Br", {"ortho": "1-bromo-2-nitrobenzene", "meta": "1-bromo-3-nitrobenzene", "para": "1-bromo-4-nitrobenzene"})
    mcq(node, "u3-halo-nitro", "Show where one Br goes when nitrobenzene reacts with Br₂ and FeBr₃.",
        [("ortho", "The ortho product", "Ortho attack puts one form's + right beside the N+ of the nitro group. Two positive centres side by side make the worst cation, so the ring avoids this route."),
         ("meta", "The meta product", "Meta attack is the only route whose + never sits beside the nitro group. That is why NO2 directs meta."),
         ("para", "The para product", "Para attack, like ortho, puts a + on the carbon bonded to N+. That form is badly destabilised.")],
        key_in(smis, major), "meta",
        "NO2 withdraws electrons and directs meta, because only meta attack keeps the + away from the carbon bonded to N+.",
        prov("Rule 1: NO2 is a withdrawer (N+). Rule 2 major site meta", sec), structure(nb, N("nitrobenzene"), "nitrobenzene + Br₂, FeBr₃"),
        tiles=tiles, concepts=concepts)

    an = S("anisole")
    major = eas_major(an, "Cl")
    m = mol(an)
    r = substituents(an)[0][0]
    para = attach(an, [s for s in ring_sites(an) if relation(m, r, s) == "para"][0], "Cl")
    meta = attach(an, [s for s in ring_sites(an) if relation(m, r, s) == "meta"][0], "Cl")
    opts = {"para": para, "meta": meta, "ipso": canon("Clc1ccccc1")}
    mcq(node, "u3-halo-anisole", "Chlorinating anisole gives only one of the products shown.",
        [("para", "1-Chloro-4-methoxybenzene", "OMe directs o/p because para attack gets a form where oxygen's lone pair shares the +. The ortho product forms too, though it isn't one of the choices."),
         ("meta", "1-Chloro-3-methoxybenzene", "Meta attack never puts the + next to the oxygen. Without the lone pair form, very little meta product forms."),
         ("ipso", "Chlorobenzene", "That swaps the whole OMe group for Cl. EAS replaces a ring H, leaving the groups already on the ring in place.")],
        key_in(opts, major), "para",
        "OMe is an o/p director, because ortho or para attack lets oxygen's lone pair share the +. So the para (and ortho) product forms, meta stays minor, and the OMe stays put.",
        prov("Rule 1: OMe is a donor, o/p. Rule 2 major sites ortho and para", sec), structure(an, N("anisole"), "anisole + Cl₂, FeCl₃"),
        tiles={"para": named(para, "1-chloro-4-methoxybenzene"), "meta": named(meta, "1-chloro-3-methoxybenzene"), "ipso": named(opts["ipso"], "chlorobenzene")},
        concepts=concepts)

    px = S("pxylene")
    n_px = len(eas_all(px, "Br"))
    derived = {1: "one", 2: "two", 3: "three"}.get(n_px)
    mcq(node, "u3-halo-pxylene", "Count the different products 1,4-dimethylbenzene can give when it takes one Br.",
        [("one", "One product", "All four ring C-H are equivalent by symmetry, since each sits ortho to one CH3 and meta to the other. Any of them gives the same compound."),
         ("two", "Two products", "Two would need two kinds of ring C-H. Turn the ring over and every C-H looks the same."),
         ("three", "Three products", "Toluene has three kinds of ring C-H (ortho, meta, para). The second CH3, para to the first, makes all four remaining positions equal.")],
        derived, "one",
        "Every ring C-H sits ortho to one CH3 and meta to the other. So 1,4-dimethylbenzene has one kind of ring C-H, and bromination there can give only one product.",
        prov(f"RDKit symmetry classes of the ring C-H: {distinct_sites(px)}; distinct products: {n_px}", sec),
        structure(px, N("pxylene")), level=2, concepts=concepts)

    # Ring halogenation vs benzylic: the conditions decide
    bb = canon("BrCc1ccccc1")
    ring_p = eas_major(tol, "Br")
    opts = {"ring": attach(tol, [s for s in ring_sites(tol) if relation(mol(tol), substituents(tol)[0][0], s) == "para"][0], "Br"),
            "side": bb, "none": tol}
    mcq(node, "u3-halo-vs-nbs", "Show where Br₂ and FeBr₃ put the Br on toluene in the dark.",
        [("ring", "On the ring, para (or ortho) to CH3", "FeBr3 turns Br2 into an electrophile that goes after the ring's pi electrons. CH3 then steers it o/p."),
         ("side", "On the CH3, giving (bromomethyl)benzene", "That one needs radicals, as NBS under light provides. FeBr3 in the dark makes none. The methyl survives."),
         ("none", "Nowhere, toluene does not react", "Toluene brominates more readily than benzene, because CH3 activates the ring.")],
        key_in(opts, ring_p), "ring",
        "A Lewis acid makes an electrophile, so the ring's pi electrons attack it and Br lands o/p to CH3. The benzylic C-H needs radical conditions instead.",
        prov("Rule 2 on toluene with Br; benzylic product built by Rule 4 for the contrast", sec),
        structure(tol, N("toluene"), "toluene + Br₂, FeBr₃, dark"),
        tiles={"ring": named(opts["ring"], "1-bromo-4-methylbenzene"), "side": named(bb, "(bromomethyl)benzene"), "none": named(tol, "toluene")},
        concepts=concepts)


def node_nitration() -> None:
    node = "u3-nitration"
    sec = "16.2"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")
    prod = eas_major(bz, "NO2")
    opts = {"nitro": canon(S("nitrobenzene")), "aniline": canon(S("aniline")), "phenol": canon(S("phenol"))}
    mcq(node, "u3-nit-meet", "Benzene stirred in a mix of HNO₃ and H₂SO₄ gives one main product.",
        [("nitro", "Nitrobenzene", "NO2 takes the place of one ring H. The acid mixture makes NO2+, and that is the electrophile."),
         ("aniline", "Aniline", "Aniline has NH2, which needs a reduction after nitration. Nothing in this flask is a reducing agent."),
         ("phenol", "Phenol", "Nitric acid does not put an OH on the ring. The nitrogen ends up bonded to the ring carbon.")],
        key_in(opts, prod), "nitro",
        "Nitration puts NO2 on the ring, and benzene gives nitrobenzene. The acid mixture makes NO2+, which is the electrophile the ring attacks.",
        prov("Rule 2: NO2 on benzene's unique site", sec), structure(bz, "benzene", "benzene + HNO₃, H₂SO₄"),
        tiles={k: named(v, {"nitro": "nitrobenzene", "aniline": "aniline", "phenol": "phenol"}[k]) for k, v in opts.items()},
        level=0, concepts=concepts)

    # electrophile: formula and charge computed
    species = {"no2p": "O=[N+]=O", "no2m": "O=N[O-]", "hno3": "O=[N+]([O-])O", "no3m": "O=[N+]([O-])[O-]"}
    charge = {k: Chem.GetFormalCharge(mol(v)) for k, v in species.items()}
    formul = {k: formula(v) for k, v in species.items()}
    cation = [k for k, c in charge.items() if c == 1]
    derived = cation[0] if len(cation) == 1 else None
    mcq(node, "u3-nit-electrophile", "Pick the electrophile that attacks the ring in nitration.",
        [("no2p", "NO₂⁺, the nitronium ion", "This is the linear ion O=N+=O. It is positive and short of electrons at N, so the ring's pi electrons attack it. Sulfuric acid makes it from nitric acid."),
         ("no2m", "NO₂⁻, the nitrite ion", "Nitrite is negatively charged, so it is a nucleophile. The ring needs something electron poor to attack."),
         ("hno3", "HNO₃ itself", "Nitric acid alone is too weak an electrophile for benzene. The sulfuric acid is there to turn it into NO2+."),
         ("no3m", "NO₃⁻, nitrate", "Nitrate is the anion left behind, a spectator. A negative ion can't be the electrophile.")],
        derived, "no2p",
        "The nitronium ion, NO2+, is the electrophile. Its nitrogen is positive and short of electrons, so the ring's pi electrons can attack it.",
        prov("RDKit formal charges: " + ", ".join(f"{formul[k]} {charge[k]:+d}" for k in species) + "; NO2+ named as the electrophile by the pathway map's own blurb", sec),
        structure("c1ccccc1", "benzene", "benzene + HNO₃, H₂SO₄"), concepts=concepts,
        tiles={"no2p": oc.small("nitronium"),
               "no2m": oc.small("nitrite"),
               "hno3": oc.small("nitric"),
               "no3m": oc.small("nitrate")})

    mb = S("mebenzoate")
    major = eas_major(mb, "NO2")
    smis, tiles = product_tiles(mb, "NO2", {"ortho": "methyl 2-nitrobenzoate", "meta": "methyl 3-nitrobenzoate", "para": "methyl 4-nitrobenzoate"})
    mcq(node, "u3-nit-ester", "Methyl benzoate nitrates mostly at one position.",
        [("ortho", "Methyl 2-nitrobenzoate", "Ortho attack puts a + on the carbon bonded to the ester's C=O carbon. That carbon is already electron poor, so the ring avoids this form."),
         ("meta", "Methyl 3-nitrobenzoate", "The ester's C=O withdraws electrons and directs meta, since only meta attack keeps the + off the carbon that carries it."),
         ("para", "Methyl 4-nitrobenzoate", "Para attack, like ortho, puts a + beside the electron-poor C=O carbon.")],
        key_in(smis, major), "meta",
        "Because the ester carbonyl is a withdrawer, nitration goes meta and gives methyl 3-nitrobenzoate.",
        prov("Rule 1: CO2Me has C=O on X, a withdrawer. Rule 2 major site meta", sec),
        structure(mb, N("mebenzoate"), "methyl benzoate + HNO₃, H₂SO₄"), tiles=tiles, concepts=concepts)

    cb = S("chlorobenzene")
    major = eas_major(cb, "NO2")
    smis, tiles = product_tiles(cb, "NO2", {"ortho": "1-chloro-2-nitrobenzene", "meta": "1-chloro-3-nitrobenzene", "para": "1-chloro-4-nitrobenzene"})
    mcq(node, "u3-nit-chloro", "Nitrating chlorobenzene gives isomers, and one of them forms only in small amounts.",
        [("ortho", "The ortho product", "Chlorine is an o/p director. Ortho is a main product because its lone pair gives ortho attack an extra form."),
         ("meta", "The meta product", "Meta attack never puts the + beside the Cl, where the lone pair could help, which is why little meta product forms."),
         ("para", "The para product", "Para is a main product because Cl's lone pair gives its sigma complex an extra form.")],
        key_out(smis, major), "meta",
        "Chlorine deactivates the ring, yet ortho or para attack still gets an extra form from its lone pair. Meta attack gets none, so meta is the minor product.",
        prov("Rule 1: Cl is a halogen, o/p. Rule 2 major sites ortho and para", sec),
        structure(cb, N("chlorobenzene"), "chlorobenzene + HNO₃, H₂SO₄"), tiles=tiles, concepts=concepts)

    nb = S("nitrobenzene")
    major = eas_major(nb, "NO2")
    smis, tiles = product_tiles(nb, "NO2", {"ortho": "1,2-dinitrobenzene", "meta": "1,3-dinitrobenzene", "para": "1,4-dinitrobenzene"})
    mcq(node, "u3-nit-second", "Nitrate nitrobenzene a second time and show where the new NO₂ lands.",
        [("ortho", "1,2-Dinitrobenzene", "Ortho attack would put a + on the carbon bonded to the first N+. The first nitro group steers away from that."),
         ("meta", "1,3-Dinitrobenzene", "Because the first NO2 is a meta director, the second NO2 goes meta to it."),
         ("para", "1,4-Dinitrobenzene", "Para attack also puts a + next to the N+. A nitro group directs meta.")],
        key_in(smis, major), "meta",
        "The first nitro group directs the second one meta, because ortho or para attack would put a + beside its N+. The product is 1,3-dinitrobenzene, and the first group also slows the second nitration down.",
        prov("Rule 1: NO2 is a withdrawer. Rule 2 major site meta", sec),
        structure(nb, N("nitrobenzene"), "nitrobenzene + HNO₃, H₂SO₄, heat"), tiles=tiles, level=2, concepts=concepts)

    derived = "slower" if TIER[one_class(nb)] > TIER["none"] else None
    mcq(node, "u3-nit-stop", "Explain why benzene stops at one nitro group under mild conditions.",
        [("slower", "Nitrobenzene reacts slower than benzene", "The new NO2 pulls electron density out of the ring, so a second attack is slower. The reaction stops after one."),
         ("faster", "Nitrobenzene reacts faster than benzene", "If the product were more reactive, it would be nitrated again and again. That is what happens in alkylation."),
         ("used", "The acid runs out after one", "Nothing here says the acid runs out. The reaction stops because the product ring is less reactive than benzene.")],
        derived, "slower",
        "A nitro group is a deactivator, so the mononitro product is less reactive than benzene and the reaction stops at one.",
        prov("Rule 1: NO2 is in the withdrawer tier, below plain benzene", sec),
        structure(nb, N("nitrobenzene")), concepts=concepts)

    tol = S("toluene")
    major = eas_major(tol, "NO2")
    smis, tiles = product_tiles(tol, "NO2", {"ortho": "1-methyl-2-nitrobenzene", "meta": "1-methyl-3-nitrobenzene", "para": "1-methyl-4-nitrobenzene"})
    smis.pop("ortho")
    tiles.pop("ortho")
    smis["benz"] = canon(S("nitrobenzene"))
    tiles["benz"] = named(smis["benz"], "nitrobenzene")
    mcq(node, "u3-nit-toluene", "Nitrating toluene gives two main products, and one of them is drawn here.",
        [("para", "1-Methyl-4-nitrobenzene", "Para forms because CH3 is an o/p director. Ortho forms too, but it isn't drawn here."),
         ("meta", "1-Methyl-3-nitrobenzene", "Meta attack gets no tertiary cation form from the CH3. It is the minor product."),
         ("benz", "Nitrobenzene", "That would mean losing the CH3. EAS swaps out a ring H; the methyl stays.")],
        key_in(smis, major), "para",
        "Toluene nitrates ortho and para to the CH3. The methyl group stays on the ring because EAS replaces a ring H.",
        prov("Rule 1: CH3 alkyl, o/p. Rule 2 major sites ortho and para", sec),
        structure(tol, N("toluene"), "toluene + HNO₃, H₂SO₄"), tiles=tiles, concepts=concepts)


def node_sulfo() -> None:
    node = "u3-sulfo"
    sec = "16.2"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")
    bsa = S("bsa")
    prod = eas_major(bz, "SO3H")
    opts = {"bsa": canon(bsa), "phenol": canon(S("phenol")), "thiophenol": canon("Sc1ccccc1")}
    mcq(node, "u3-sul-meet", "Fuming H₂SO₄ (SO₃) turns benzene into one of these.",
        [("bsa", "Benzenesulfonic acid", "Sulfur bonds to the ring carbon, giving Ar-SO3H in place of one ring H."),
         ("phenol", "Phenol", "No oxygen goes directly onto the ring here. The new bond runs from carbon to sulfur."),
         ("thiophenol", "Benzenethiol", "A thiol has S-H and no oxygens on sulfur. Sulfonation keeps all three oxygens on the sulfur.")],
        key_in(opts, prod), "bsa",
        "Sulfonation puts SO3H on the ring through a new C-S bond. SO3 is the electrophile, so the ring bonds to its sulfur and all three oxygens stay on S. The product is benzenesulfonic acid.",
        prov("Rule 2: SO3H on benzene's unique site", sec), structure(bz, "benzene", "benzene + SO₃, H₂SO₄"),
        tiles={"bsa": named(opts["bsa"], "benzenesulfonic acid"), "phenol": named(opts["phenol"], "phenol"), "thiophenol": named(opts["thiophenol"], "benzenethiol")},
        level=0, concepts=concepts)

    back = desulfonate(bsa)
    opts = {"bz": canon(bz), "phenol": canon(S("phenol")), "same": canon(bsa)}
    mcq(node, "u3-sul-reverse", "Name what comes back when you heat benzenesulfonic acid in dilute aqueous acid.",
        [("bz", "Benzene, with its C-H back", "Sulfonation runs backwards in hot dilute acid. H+ returns to the ring as SO3 leaves, and that reversibility is what makes SO3H useful."),
         ("phenol", "Phenol", "Water does not swap onto the ring here. The C-S bond breaks, then the carbon gets an H back."),
         ("same", "No change", "This is an equilibrium. Plenty of water with heat pushes it back toward benzene plus sulfuric acid.")],
        key_eq(opts, back), "bz",
        "Hot dilute acid takes the SO3H off and puts H back. This is desulfonation, and it shows sulfonation is reversible, because lots of water and heat can push the equilibrium back toward benzene.",
        prov("Rule 4 desulfonation SMARTS on benzenesulfonic acid", sec),
        structure(bsa, N("bsa"), "benzenesulfonic acid + H₃O⁺, heat"),
        tiles={"bz": named(opts["bz"], "benzene"), "phenol": named(opts["phenol"], "phenol"), "same": named(opts["same"], "benzenesulfonic acid")},
        concepts=concepts)

    derived = "meta" if one_class(bsa) == "withdrawer" else None
    mcq(node, "u3-sul-directs", "Show where a second electrophile attacks benzenesulfonic acid.",
        [("op", "Ortho and para to the SO3H", "Ortho and para attack put a + on the carbon bonded to sulfur, which carries two S=O, so the ring avoids that form."),
         ("meta", "Meta to the SO3H", "With two S=O bonds, sulfur pulls electrons out of the ring. Like NO2, it directs meta."),
         ("any", "Anywhere, it has no effect", "SO3H is a strong withdrawer. Besides slowing the ring down, it steers the next group meta.")],
        derived, "meta",
        "SO3H is a meta director and a deactivator, the same class as NO2. Its sulfur carries two S=O bonds, so ortho or para attack would park a + on the carbon bonded to that electron-poor atom.",
        prov("Rule 1: S on X has double bonds to O, a withdrawer", sec), structure(bsa, N("bsa")), concepts=concepts)

    tol = S("toluene")
    ptsa = "Cc1ccc(S(=O)(=O)O)cc1"
    back = desulfonate(ptsa)
    opts = {"tol": canon(tol), "bz": canon(bz), "cresol": canon("Cc1ccc(O)cc1")}
    mcq(node, "u3-sul-ptsa", "Heating 4-methylbenzenesulfonic acid in dilute acid leaves one organic product.",
        [("tol", "Toluene", "Only the C-S bond breaks. The CH3 survives while the ring carbon gets its H back."),
         ("bz", "Benzene", "Desulfonation removes only the SO3H group. The methyl hangs on by a C-C bond, which survives."),
         ("cresol", "4-Methylphenol", "No OH ends up on the ring. The sulfonic acid leaves as SO3, with an H taking its place.")],
        key_eq(opts, back), "tol",
        "Hot dilute acid removes the SO3H and leaves toluene. Only the C-S bond breaks, so the methyl stays as it was.",
        prov("Rule 4 desulfonation SMARTS", sec),
        structure(ptsa, "4-methylbenzenesulfonic acid", "4-methylbenzenesulfonic acid + H₃O⁺, heat"),
        tiles={"tol": named(opts["tol"], "toluene"), "bz": named(opts["bz"], "benzene"), "cresol": named(opts["cresol"], "4-methylphenol")},
        concepts=concepts)

    major = eas_major(tol, "SO3H")
    smis, tiles = product_tiles(tol, "SO3H", {"ortho": "2-methylbenzenesulfonic acid", "meta": "3-methylbenzenesulfonic acid", "para": "4-methylbenzenesulfonic acid"})
    mcq(node, "u3-sul-toluene", "Find the isomer that forms least when you sulfonate toluene.",
        [("ortho", "2-Methylbenzenesulfonic acid", "Ortho attack is a main route here. CH3 directs o/p."),
         ("meta", "3-Methylbenzenesulfonic acid", "Meta attack gets no tertiary cation form from the CH3. It is the minor product."),
         ("para", "4-Methylbenzenesulfonic acid", "Para is a main product of CH3, an o/p director.")],
        key_out(smis, major), "meta",
        "CH3 directs ortho and para because only those attacks give a tertiary cation form. Meta attack gets no such help, so the meta sulfonic acid is the minor product.",
        prov("Rule 1: CH3 alkyl, o/p. Rule 2", sec), structure(tol, N("toluene"), "toluene + SO₃, H₂SO₄"), tiles=tiles, concepts=concepts)

    f_before, f_after = formula(bz), formula(bsa)
    derived = "so3" if (f_before, f_after) == ("C6H6", "C6H6O3S") else None
    mcq(node, "u3-sul-formula", "Compared with benzene, benzenesulfonic acid has gained a few atoms overall.",
        [("so3", "One SO₃ unit, no H lost overall", "C6H6 becomes C6H6O3S, because the ring's H left but the new group brings its own H on oxygen. The net change is one SO3."),
         ("so4", "One H₂SO₄ unit", "Sulfuric acid is the solvent here as well as the acid. The formula grows only by S plus three O."),
         ("so2", "One SO₂ unit", "Count the oxygens on sulfur. There are two S=O and one OH, three in all.")],
        derived, "so3",
        f"Benzene ({f_before}) becomes benzenesulfonic acid ({f_after}), a gain of SO3. The ring's H leaves but the new group brings its own H on oxygen, so the net change is one SO3, which is why SO3 counts as the electrophile.",
        prov(f"RDKit formulas {f_before} and {f_after}", sec), pair(named(bz, "benzene"), named(bsa, "benzenesulfonic acid")),
        level=2, concepts=concepts)


def node_fc_acyl() -> None:
    node = "u3-fc-acyl"
    sec = "16.3"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")
    prod = eas_major(bz, "Ac")
    opts = {"ac": canon(S("acetophenone")), "et": canon(S("ethylbenzene")), "ester": canon("CC(=O)Oc1ccccc1")}
    mcq(node, "u3-acyl-meet", "Predict what benzene gives with CH₃COCl and AlCl₃.",
        [("ac", "Acetophenone", "The acyl group CH3C=O bonds to the ring through its carbonyl carbon. That gives an aryl ketone."),
         ("et", "Ethylbenzene", "That would need the C=O reduced afterwards. Acylation leaves the carbonyl in place."),
         ("ester", "Phenyl acetate", "That is an ester, with O between the ring and C=O. In acylation the ring carbon bonds straight to the carbonyl carbon.")],
        key_in(opts, prod), "ac",
        "Friedel-Crafts acylation of benzene with acetyl chloride gives acetophenone, an aryl ketone. AlCl3 pulls the Cl off to make the acylium ion, and the ring bonds to its carbonyl carbon, so the C=O ends up right on the ring.",
        prov("Rule 2: acetyl on benzene's unique site", sec), structure(bz, "benzene", "benzene + CH₃COCl, AlCl₃"),
        tiles={"ac": named(opts["ac"], "acetophenone"), "et": named(opts["et"], "ethylbenzene"), "ester": named(opts["ester"], "phenyl acetate")},
        level=0, concepts=concepts)

    acylium = "CC#[O+]"
    ch = Chem.GetFormalCharge(mol(acylium))
    f = formula(acylium)
    derived = "acylium" if ch == 1 else None
    mcq(node, "u3-acyl-ion", "AlCl₃ turns acetyl chloride into the electrophile that attacks the ring.",
        [("acylium", "The acylium ion, CH₃C≡O⁺", "AlCl3 pulls the Cl off. The cation left is held by oxygen's lone pair as a C triple bond O+, so it does not rearrange."),
         ("carbanion", "An acetyl anion, CH₃C(=O)⁻", "A negative carbon would be a nucleophile. The ring is the nucleophile here, so the acyl piece must be electron poor."),
         ("radical", "An acetyl radical", "No light or initiator is present. AlCl3 is a Lewis acid and makes a cation.")],
        derived, "acylium",
        f"The acylium ion ({f}, charge {ch:+d}) is the electrophile, which AlCl3 makes by pulling the Cl off acetyl chloride. Its resonance form with C triple bond O+ is why it never rearranges.",
        prov(f"RDKit formula {f} and formal charge {ch:+d} of the acylium ion", sec),
        structure("CC(=O)Cl", "acetyl chloride", "acetyl chloride + AlCl₃"), concepts=concepts,
        tiles={"acylium": oc.small("acylium"), "carbanion": oc.small("acetyl_anion"), "radical": oc.small("acetyl_radical")})

    acp = S("acetophenone")
    derived = "deact" if one_class(acp) == "withdrawer" else None
    mcq(node, "u3-acyl-once", "Acylation puts on one acyl group and then stops.",
        [("deact", "The ketone product has a deactivated ring", "The new C=O pulls electron density from the ring, which makes acetophenone react slower than benzene. A second acylation does not happen."),
         ("steric", "There is no room for a second group", "Room is not the issue, since five ring C-H are still free. The ring has become electron poor."),
         ("act", "The product has an activated ring, so it stops", "An activated product would react again, as in alkylation. The ketone does the opposite.")],
        derived, "deact",
        "The aryl ketone is a deactivated ring, so acylation stops at one. Alkylation has the opposite problem.",
        prov("Rule 1: the ketone's C=O on X makes it a withdrawer", sec), structure(acp, N("acetophenone")), concepts=concepts)

    rc = "CCC(=O)Cl"
    prod = eas_major(bz, "EtCO")
    alk = fc_alkylation(bz, "CCCCl")
    opts = {"acyl": canon(S("propiophenone")), "branched": canon("CC(C=O)c1ccccc1"), "alk": alk}
    if formula(opts["branched"]) != formula(opts["acyl"]):
        fail("u3-acyl-norearr: the branched distractor must be an isomer of the product")
    mcq(node, "u3-acyl-norearr", "Work out the product of benzene with propanoyl chloride and AlCl₃.",
        [("acyl", "1-Phenylpropan-1-one", "Because the acylium ion cannot rearrange, the three-carbon chain arrives straight, attached through its C=O carbon."),
         ("branched", "2-Phenylpropanal", "It has the same atoms, but the ring sits on the middle carbon and the C=O at the end. Acylation bonds the ring to the C=O carbon itself."),
         ("alk", "Isopropylbenzene", "That is what an alkyl cation does after a shift. An acyl cation stays put, which is the reason to acylate.")],
        key_in(opts, prod), "acyl",
        "The acylium ion cannot rearrange, so acylation delivers the chain as it was and gives 1-phenylpropan-1-one.",
        prov("Rule 2: propanoyl on benzene; the isopropyl contrast built by Rule 4's one-shift cation model", sec),
        structure(bz, "benzene", "benzene + CH₃CH₂COCl, AlCl₃"),
        tiles={"acyl": named(opts["acyl"], "1-phenylpropan-1-one"), "branched": named(opts["branched"], "2-phenylpropanal"), "alk": named(alk, "isopropylbenzene")},
        concepts=("carbocation_rearrangement",))

    an = S("anisole")
    major = eas_major(an, "Ac")
    m = mol(an)
    r = substituents(an)[0][0]
    para = attach(an, [s for s in ring_sites(an) if relation(m, r, s) == "para"][0], "C(C)=O")
    meta = attach(an, [s for s in ring_sites(an) if relation(m, r, s) == "meta"][0], "C(C)=O")
    opts = {"para": para, "meta": meta, "acp": canon(S("acetophenone"))}
    mcq(node, "u3-acyl-anisole", "Acylating anisole with CH₃COCl and AlCl₃ gives one of these as the main product.",
        [("para", "1-(4-Methoxyphenyl)ethan-1-one", "OMe directs o/p, because para attack gets the form where oxygen's lone pair holds the +."),
         ("meta", "1-(3-Methoxyphenyl)ethan-1-one", "Meta attack never puts the + beside the oxygen, so it gets no help from the lone pair."),
         ("acp", "Acetophenone", "That would replace the OMe. EAS only swaps out a ring H, leaving OMe where it is.")],
        key_in(opts, major), "para",
        "Anisole acylates ortho and para to OMe, because those attacks get the oxygen lone pair form. The para product is the one shown here.",
        prov("Rule 1: OMe donor. Rule 2 major sites ortho and para", sec),
        structure(an, N("anisole"), "anisole + CH₃COCl, AlCl₃"),
        tiles={"para": named(para, "1-(4-methoxyphenyl)ethan-1-one"), "meta": named(meta, "1-(3-methoxyphenyl)ethan-1-one"), "acp": named(opts["acp"], "acetophenone")},
        concepts=concepts)

    nb = S("nitrobenzene")
    derived = "none" if eas_fails(nb) else None
    m = mol(nb)
    r = substituents(nb)[0][0]
    meta = attach(nb, [s for s in ring_sites(nb) if relation(m, r, s) == "meta"][0], "C(C)=O")
    para = attach(nb, [s for s in ring_sites(nb) if relation(m, r, s) == "para"][0], "C(C)=O")
    opts = {"meta": meta, "para": para, "none": canon(nb)}
    mcq(node, "u3-acyl-fails", "Say what happens if you add CH₃COCl and AlCl₃ to nitrobenzene.",
        [("meta", "The meta ketone", "Meta is where a nitro group would steer an electrophile, but the ring is too electron poor to attack an acylium ion at all."),
         ("para", "The para ketone", "Nitro does not direct para. In any case the ring is too deactivated for Friedel-Crafts."),
         ("none", "No reaction, nitrobenzene comes back", "Friedel-Crafts reactions fail on strongly deactivated rings, so nitrobenzene comes back unchanged.")],
        derived, "none",
        "Friedel-Crafts acylation and alkylation fail on rings carrying a strong withdrawer such as NO2. The nitro group leaves the ring too electron poor to attack the cation at all, so nitrobenzene comes back unchanged.",
        prov("Rule 1: NO2 withdrawer; Friedel-Crafts failure on a withdrawer ring", sec, "Friedel-Crafts fails on rings with a meta director"),
        structure(nb, N("nitrobenzene"), "nitrobenzene + CH₃COCl, AlCl₃"),
        tiles={"meta": named(meta, "1-(3-nitrophenyl)ethan-1-one"), "para": named(para, "1-(4-nitrophenyl)ethan-1-one"), "none": named(opts["none"], "nitrobenzene")},
        level=2, concepts=concepts, convention="Friedel-Crafts fails on a ring carrying a withdrawer (meta director)")

    tol = S("toluene")
    major = eas_major(tol, "PhCO")
    m = mol(tol)
    r = substituents(tol)[0][0]
    para = attach(tol, [s for s in ring_sites(tol) if relation(m, r, s) == "para"][0], E_FRAG["PhCO"])
    meta = attach(tol, [s for s in ring_sites(tol) if relation(m, r, s) == "meta"][0], E_FRAG["PhCO"])
    opts = {"para": para, "meta": meta, "bp": canon(S("benzophenone"))}
    mcq(node, "u3-acyl-benzoyl", "Benzoyl chloride and AlCl₃ add a benzoyl group to toluene at one main position.",
        [("para", "(4-Methylphenyl)phenylmethanone", "The ring carrying CH3 is the more reactive one. CH3 directs para (and ortho), so the benzoyl group lands there."),
         ("meta", "(3-Methylphenyl)phenylmethanone", "Meta to CH3 is the minor route because it has no tertiary cation form."),
         ("bp", "Benzophenone", "That would mean losing the methyl. EAS replaces only a ring H.")],
        key_in(opts, major), "para",
        "Acylation goes ortho and para to the CH3, since only those attacks give a tertiary cation form. The para ketone is the one shown.",
        prov("Rule 1: CH3 alkyl, o/p. Rule 2", sec),
        structure(tol, N("toluene"), "toluene + PhCOCl, AlCl₃"),
        tiles={"para": named(para, "(4-methylphenyl)(phenyl)methanone"), "meta": named(meta, "(3-methylphenyl)(phenyl)methanone"), "bp": named(opts["bp"], "benzophenone")},
        concepts=concepts)


# ---------------------------------------------------------------------------
# u3-directing
# ---------------------------------------------------------------------------

CLASS_OPTIONS = [
    ("op-act", "o/p director, activating"),
    ("op-deact", "o/p director, deactivating"),
    ("m-deact", "meta director, deactivating"),
]
CLASS_KEY = {"donor": "op-act", "alkyl": "op-act", "halogen": "op-deact", "withdrawer": "m-deact"}


def class_mcq(node: str, id: str, key: str, prompt: str, whys: dict[str, str], expl: str, level: int = 1) -> None:
    smi, name = C[key]
    klass = one_class(smi)
    r = substituents(smi)[0][1]
    mcq(node, id, prompt,
        [(o, t, whys[o]) for o, t in CLASS_OPTIONS],
        CLASS_KEY[klass], CLASS_KEY[klass],
        expl, prov(f"Rule 1: X is {mol(smi).GetAtomWithIdx(r).GetSymbol()}, class {klass}", "16.4"),
        structure(smi, name, marks=[r]), level=level)


def node_directing() -> None:
    node = "u3-directing"
    sec = "16.4"
    for id, key, prompt, whys, expl in [
        ("u3-dir-phenol", "phenol", "Phenol's circled OH changes both where EAS happens and how fast.",
         {"op-act": "The O bonded to the ring has lone pairs. Ortho or para attack lets oxygen share one with the + (an extra form with full octets), so the ring reacts faster and at o/p.",
          "op-deact": "Halogens are the o/p deactivators. Oxygen's lone pair donation into the ring outweighs its pull, so OH activates strongly.",
          "m-deact": "Meta directors have a + or a multiple bond to O or N on the first atom. OH has neither. Its O has lone pairs to give instead."},
         "OH is an o/p director and a strong activator because oxygen's lone pair stabilises the sigma complex."),
        ("u3-dir-acetanilide", "acetanilide", "Sort the circled NHCOCH₃ group into one of the three EAS classes.",
         {"op-act": "The N bonded to the ring still has a lone pair to share with the +, so it directs o/p and activates. The C=O next door shares that pair too, which makes it weaker than NH2.",
          "op-deact": "Only halogens sit in that box. This group activates because the N's lone pair still reaches the ring.",
          "m-deact": "The C=O is one atom further out. What decides is the first atom on the ring, the N, which has a lone pair."},
         "The amide N has a lone pair on the first atom, so NHCOCH3 is an o/p director and an activator (milder than NH2)."),
        ("u3-dir-ethyl", "ethylbenzene", "Put the circled ethyl group in its EAS class.",
         {"op-act": "An alkyl group donates weakly. Ortho or para attack gives a form with the + on the carbon carrying it, a more substituted cation.",
          "op-deact": "An alkyl group has no electronegative atom to pull electrons away. It donates instead. Donors activate.",
          "m-deact": "Nothing on the first carbon is positive or double bonded to O. It is a plain alkyl carbon."},
         "Alkyl groups are o/p directors and weak activators. Ortho or para attack puts the + on the carbon carrying the alkyl group, which makes a more substituted cation."),
        ("u3-dir-bromo", "bromobenzene", "Classify the circled bromine by where it directs and how it changes the rate.",
         {"op-act": "Bromine's lone pairs direct o/p, but its pull through the sigma bond wins on rate. The ring is slower than benzene.",
          "op-deact": "This is the halogen anomaly. Bromine withdraws through the sigma bond (slower than benzene), yet its lone pair still gives o/p attack an extra form.",
          "m-deact": "A meta director has no lone pair to offer the +. Bromine has three, which is why it still steers o/p."},
         "Halogens deactivate the ring but direct o/p, because induction sets the rate and the lone pair sets the position."),
        ("u3-dir-cn", "benzonitrile", "Classify the circled CN group for EAS.",
         {"op-act": "The first atom, C, has a triple bond to N with no lone pair to give, so it pulls electrons out.",
          "op-deact": "That is the halogen box. CN has no lone pair on the carbon bonded to the ring to rescue o/p attack.",
          "m-deact": "C triple bond N on the first atom withdraws electrons. Ortho or para attack would put the + next to it, so meta wins."},
         "A nitrile is a meta director and a deactivator, since its first atom has a multiple bond to N."),
        ("u3-dir-cf3", "cf3benzene", "Decide which EAS class the circled CF₃ group belongs to.",
         {"op-act": "It looks like an alkyl group, yet its three fluorines pull hard through the sigma bonds. That makes CF3 a withdrawer.",
          "op-deact": "The carbon bonded to the ring has no lone pair to give. Only halogens bonded straight to the ring sit in that box.",
          "m-deact": "Three F atoms make the first carbon strongly electron poor. Ortho or para attack would put the + right next to it, so it steers meta."},
         "CF3 is a meta director and a deactivator, by induction alone. Three fluorines make the first carbon strongly electron poor, so ortho or para attack would put the + right next to it."),
    ]:
        class_mcq(node, id, key, prompt, whys, expl)

    # The reasoning pass (30 Oct, round 3). The classify items above ask the student to
    # recall a class. These ask for the reason, read off the walked sigma complex, so a
    # group the student has never met can be handled by the same question: does the +
    # ever sit beside the group, and does the group help or hurt it there.
    # 30 Nov (UNIT-3-PLAN, the split): the rate items moved to u3-activation and the
    # two-group items to u3-two-groups. They are written in those nodes below.
    reasoning_pass_directing(node)


def node_activation() -> None:
    """u3-activation (new, 30 Nov): fast rings and slow rings. Rate tiers only, never position."""
    node = "u3-activation"
    sec = "16.4"
    concepts = ("ewg_edg_rubric",)

    # Two rings, one tier apart at least: which reacts faster. The tiers decide.
    dma, bn = "CN(C)c1ccccc1", S("benzonitrile")
    faster = "dma" if tier_of(dma) < tier_of(bn) else "bn" if tier_of(bn) < tier_of(dma) else None
    mcq(node, "u3-act-pair", "Two rings meet Br₂ and FeBr₃. Pick the one that reacts faster.",
        [("dma", "The ring with N(CH₃)₂", "Its N bonded to the ring has a lone pair to give the sigma complex. That puts it in the fastest tier."),
         ("bn", "The ring with CN", "C triple bond N on the first atom pulls electrons out of the ring. That is the slowest tier."),
         ("same", "They react at the same rate", "Their groups sit in different tiers, a lone pair donor and a withdrawer, so one ring is much faster.")],
        faster, "dma",
        "A group with a lone pair on its first atom feeds the sigma complex, so that ring reacts faster. A withdrawer drains the ring, so its ring is slower than benzene.",
        prov(f"Rule 1 tiers: N,N-dimethylaniline tier {tier_of(dma)}, benzonitrile tier {tier_of(bn)}", sec, "the five rate tiers"),
        pair(named(dma, "N,N-dimethylaniline"), named(bn, N("benzonitrile"))), level=1, concepts=concepts,
        convention="the five rate tiers")

    ib = "Ic1ccccc1"
    derived = "slower" if tier_of(ib) > tier_of(S("benzene")) else "faster" if tier_of(ib) < tier_of(S("benzene")) else None
    mcq(node, "u3-act-halo-tier", "Compare iodobenzene with plain benzene in EAS. Pick its rate.",
        [("slower", "Slower than benzene", "Iodine pulls on the ring through the sigma bond. That pull wins on rate, so the ring is slower."),
         ("faster", "Faster than benzene", "Iodine does direct o/p like an activator, but direction and rate are two questions. Its pull slows the ring."),
         ("same", "The same as benzene", "A halogen changes the rate. Its pull through the sigma bond leaves the ring poorer than benzene.")],
        derived, "slower",
        "Halogens sit in the tier below plain benzene. Their pull through the sigma bond slows the ring, even though their lone pair still sends the electrophile o/p.",
        prov(f"Rule 1 tiers: iodobenzene tier {tier_of(ib)}, benzene tier {tier_of(S('benzene'))}", sec, "the five rate tiers"),
        structure(ib, "iodobenzene"), level=1, concepts=concepts, convention="the five rate tiers")

    ph = S("phenol")
    bz0 = S("benzene")
    ph_total = sigma_at(ph, "para")["total"]
    bz_total = sigma_at(bz0, "para")["total"]
    derived = "extra" if ph_total == bz_total + 1 else None
    mcq(node, "u3-dir-why-fast", "Explain from its sigma complex why phenol reacts faster than benzene.",
        [("extra", "Para attack gets one more form, with O+", "When the + reaches the carbon holding OH, oxygen's lone pair gives a form with full octets. Benzene's cation has no such form, so phenol's cation is steadier and forms faster."),
         ("pi", "Phenol has more pi electrons in the ring", "Both rings have six pi electrons. The O lone pair only joins in when the + needs it."),
         ("pull", "OH pulls electrons out of the ring", "Oxygen does pull through the sigma bond, but that alone would slow the ring. Its lone pair wins on a cation.")],
        derived, "extra",
        "A group with a lone pair on its first atom adds a form to ortho and para attack, so those cations are steadier and the ring is faster.",
        prov(f"sigma complex walk: phenol para {ph_total} forms, benzene {bz_total}", sec),
        structure(ph, N("phenol"), "phenol"), level=2)

    # halogen anomaly with the walk
    cb = S("chlorobenzene")
    p = sigma_at(cb, "para")
    mt = sigma_at(cb, "meta")
    derived = "lonepair" if len(p["extra_forms"]) == 1 and not mt["extra_forms"] else None
    mcq(node, "u3-dir-cl-why", "Chlorobenzene is slower than benzene yet still goes o/p, and one of these explains both.",
        [("lonepair", "Para attack gets an extra Cl+ form", "Para (and ortho) attack puts the + on the carbon holding Cl. A Cl lone pair can then make a C=Cl+ form with full octets, which meta attack never gets."),
         ("induction", "Cl pulls more weakly at o/p", "Its pull through the sigma bond makes every position slower. The lone pair form is what sets the position."),
         ("steric", "Crowding blocks meta", "Meta is further from Cl than ortho is. Crowding would favour meta if anything.")],
        derived, "lonepair",
        "Induction makes chlorobenzene slower than benzene. Resonance from Cl's lone pair still makes o/p the least bad positions, because only those attacks put the + on the carbon holding Cl, where a lone pair can share it.",
        prov(f"sigma complex walk on chlorobenzene: para {p['total']} forms, meta {mt['total']}", sec),
        structure(cb, N("chlorobenzene")), level=2)

    # Say-why mix-up 1 (plan): "halogens direct o/p, so they speed the ring up".
    br = S("bromobenzene")
    k = one_class(br)
    derived = "two" if DIRECTS[k] == "op" and tier_of(br) > tier_of(bz0) else None
    mcq(node, "u3-act-slip-halo", "A student says bromobenzene beats benzene because Br directs o/p. Find the slip.",
        [("two", "Direction and rate are two questions", "Br's lone pair picks o/p. Its pull through the sigma bond sets the rate, and that pull makes the ring slower than benzene."),
         ("meta", "Br really directs meta", "Br does direct o/p. Its lone pair gives ortho and para attack an extra form. The slip is about rate, not position."),
         ("none", "There is no slip", "Bromobenzene is slower than benzene. Directing o/p does not make a ring fast.")],
        derived, "two",
        "Direction and speed are two questions. A halogen's lone pair decides where the electrophile goes, while its pull through the sigma bond makes the ring slower than benzene.",
        prov(f"Rule 1 on bromobenzene: class {k}, directs {DIRECTS[k]}, tier {tier_of(br)} against benzene {tier_of(bz0)}", sec, "the five rate tiers"),
        structure(br, N("bromobenzene")), level=2, concepts=concepts, convention="the five rate tiers")

    # Say-why mix-up 2 (plan): "a group that pulls by induction cannot donate by resonance".
    an = S("anisole")
    derived = "both" if one_class(an) == "donor" and tier_of(an) < tier_of(bz0) else None
    mcq(node, "u3-act-slip-both", "Oxygen pulls on the ring, yet anisole beats benzene in EAS. Explain how.",
        [("both", "O pulls and gives at once, and giving wins", "Both act at the same time. O's lone pair feeds the sigma complex by resonance, and for O and N that beats the pull through the sigma bond."),
         ("only", "O only gives, it never pulls", "Oxygen is more electronegative than carbon, so it does pull through the sigma bond. Its lone pair just wins."),
         ("pull", "The pull makes the ring faster", "Pulling electrons away would slow an attack by an electrophile. The speed comes from the lone pair.")],
        derived, "both",
        "A group can pull by induction and give by resonance at the same time. For O and N the resonance gift wins, so the ring is faster. For a halogen the pull wins, so the ring is slower.",
        prov(f"Rule 1 on anisole: class {one_class(an)}, tier {tier_of(an)} against benzene {tier_of(bz0)}", sec, "the five rate tiers"),
        structure(an, N("anisole")), level=2, concepts=concepts, convention="the five rate tiers")

    # The rate ladder, moved here from u3-directing (it plays on this lesson's order step).
    ladder_cards = [
        ("phenol", "phenol", S("phenol"), "phenol", "OH gives a lone pair to the sigma complex, which puts it in the fastest tier."),
        ("toluene", "toluene", S("toluene"), "toluene", "An alkyl group helps a little, by making one form a more substituted cation."),
        ("benzene", "benzene", S("benzene"), "benzene", "Benzene is the reference point, with no group to help or hurt."),
        ("chloro", "chlorobenzene", S("chlorobenzene"), "chlorobenzene", "Cl pulls through the sigma bond, so it is slower than benzene, though it still directs o/p."),
        ("nitro", "nitrobenzene", S("nitrobenzene"), "nitrobenzene", "NO2 pulls hard and puts a + beside any o/p sigma complex, so it is the slowest."),
    ]
    ladder(node, "u3-dir-ladder-rate", ladder_cards, tier_of,
           "Rank these by how fast they nitrate, fastest first.",
           "Lone pair donors, then alkyl, then benzene, then halogens, then withdrawers.",
           "ring_activation", ("Fastest", "Slowest"),
           "Rank the five rings (phenol, toluene, benzene, chlorobenzene, nitrobenzene) by EAS rate, fastest first.",
           ("Phenol, toluene, benzene, chlorobenzene, nitrobenzene. There is one ring per tier, so the group alone decides each step.",
            "Each one sits in a different tier (lone pair donor, alkyl, nothing, halogen, withdrawer). A group that feeds the ring more steadies the sigma complex more, so the attack is faster.",
            "Look at the first atom on the ring, since that atom sets the tier. It will be a lone pair atom, a plain carbon, a halogen, or a group with a + or a C=O."),
           [("reversed", ["nitro", "chloro", "benzene", "toluene", "phenol"], "ordering_is_reversed",
             ("The right ladder read from the slow end.", "Every step holds, but the track asks for the fastest at the top.", "Put phenol, the lone pair donor, first.")),
            ("halogen-up", ["phenol", "toluene", "chloro", "benzene", "nitro"], "ordering_one_adjacent_pair_swapped",
             ("You put chlorobenzene above benzene.", "Chlorine directs o/p like an activator, but it slows the ring because its pull through the sigma bond beats its lone pair on rate.", "Compare chlorobenzene with plain benzene. The halogen tier sits below benzene."))],
           "Rate follows the tier of the group on the ring, from donors at the top down to withdrawers at the bottom, because the more a group feeds the ring, the faster the attack.",
           prov("Rule 1 tiers; one card per tier, so the model alone decides each step", sec, "the five rate tiers"),
           ("ewg_edg_rubric",), "eas_directing_effects")

    # Produce (plan: u3-act-draw-compete). The plan's anisole/nitrobenzene pair gives an o/p pair
    # of answers and a drawing grades one structure, so the pair here is benzene against
    # chlorobenzene: the faster ring (benzene, the tier above the halogen) gives one product.
    # Br is the electrophile because the drawing keypad has Br, O and N keys and no Cl.
    cb = S("chlorobenzene")
    rings = {"bz": bz0, "cl": cb}
    fast = min(rings, key=lambda r: tier_of(rings[r]))
    if tier_of(bz0) == tier_of(cb):
        fail("u3-act-draw-compete: the two rings share a tier")
    ans = only_one(eas_major(rings[fast], "Br"), "u3-act-draw-compete")
    slow_prods = eas_major(cb, "Br")
    draw(node, "u3-act-draw-compete", "Benzene and chlorobenzene share one portion of Br₂. Draw the main product.",
         "Only the faster ring reacts. Decide which ring that is before you draw.",
         pair(named(bz0, "benzene"), named(cb, N("chlorobenzene"), "chlorobenzene, with Br₂ and FeBr₃")),
         ans, "bromobenzene",
         "Benzene is faster than chlorobenzene, because Cl's pull through the sigma bond slows its ring. So the Br goes onto benzene.",
         "Look at the tiers. A halogen ring sits below plain benzene.",
         "When two rings compete for one portion of electrophile, the ring in the faster tier reacts. Plain benzene is one tier above a halogen ring, so bromobenzene forms.",
         prov(f"Rule 1 tiers (benzene {tier_of(bz0)}, chlorobenzene {tier_of(cb)}) and Rule 2 on the faster ring", sec, "the five rate tiers"),
         [("slow", sorted(slow_prods)[0], "a product of the slower ring", "That is bromine on chlorobenzene. Cl slows its ring, so benzene reacts first.")],
         concepts=concepts)


def node_two_groups() -> None:
    """u3-two-groups (new, 30 Nov): two groups on the ring. The faster-tier group decides."""
    node = "u3-two-groups"
    sec = "16.5"
    concepts = ("ewg_edg_rubric",)

    # strongest activator wins
    ma = S("methylanisole")
    major = eas_major(ma, "Br")
    m = mol(ma)
    subs = {k: r for r, _, k in substituents(ma)}
    o_ome = [s for s in ring_sites(ma) if relation(m, subs["donor"], s) == "ortho"][0]
    o_me = [s for s in ring_sites(ma) if relation(m, subs["alkyl"], s) == "ortho"][0]
    opts = {"ome": attach(ma, o_ome, "Br"), "me": attach(ma, o_me, "Br"), "ipso": canon("COc1ccc(Br)cc1")}
    mcq(node, "u3-dir-compete", "Brominate 4-methylanisole once and name the major product.",
        [("ome", "Br ortho to the OMe", "Para is taken for both groups. OMe is the stronger activator (a lone pair beats an alkyl). It sends Br ortho to itself."),
         ("me", "Br ortho to the CH3", "CH3 does direct there, but a methyl helps less than oxygen's lone pair. The stronger activator decides."),
         ("ipso", "Br in place of the CH3", "EAS replaces a ring H. The methyl stays where it is.")],
        key_in(opts, major), "ome",
        "When two groups disagree, the stronger activator decides. OMe beats CH3 because a lone pair helps the sigma complex more than an alkyl group does, so Br goes ortho to the OMe.",
        prov("Rules 1 and 2: donor tier leads alkyl tier", sec, "the strongest activator decides between competing groups"),
        structure(ma, N("methylanisole"), "4-methylanisole + Br₂, FeBr₃"),
        tiles={"ome": named(opts["ome"], "2-bromo-1-methoxy-4-methylbenzene"), "me": named(opts["me"], "2-bromo-4-methoxy-1-methylbenzene"),
               "ipso": named(opts["ipso"], "1-bromo-4-methoxybenzene")},
        level=2, convention="the strongest activator decides between competing groups")

    pnt = S("pnitrotoluene")
    major = eas_major(pnt, "Br")
    m = mol(pnt)
    subs = {k: r for r, _, k in substituents(pnt)}
    o_me = [s for s in ring_sites(pnt) if relation(m, subs["alkyl"], s) == "ortho"][0]
    o_no2 = [s for s in ring_sites(pnt) if relation(m, subs["withdrawer"], s) == "ortho"][0]
    opts = {"agree": attach(pnt, o_me, "Br"), "other": attach(pnt, o_no2, "Br"), "ipso": canon("O=[N+]([O-])c1ccc(Br)cc1")}
    mcq(node, "u3-dir-agree", "Find where one Br goes on 4-nitrotoluene.",
        [("agree", "Br ortho to CH3, meta to NO2", "The two groups agree here, because ortho to CH3 is also meta to NO2. Both point at the same carbons."),
         ("other", "Br ortho to NO2", "Neither group directs to that carbon, because it is meta to CH3 and ortho to NO2."),
         ("ipso", "Br in place of the CH3", "EAS swaps out a ring H. The methyl stays put.")],
        key_in(opts, major), "agree",
        "Here the two groups agree. CH3 sends Br ortho to itself, NO2 sends it meta to itself, and those are the same carbons, so Br goes there.",
        prov("Rules 1 and 2 on 4-nitrotoluene: alkyl leads, its ortho sites are meta to the nitro group", sec),
        structure(pnt, N("pnitrotoluene"), "4-nitrotoluene + Br₂, FeBr₃"),
        tiles={"agree": named(opts["agree"], "2-bromo-1-methyl-4-nitrobenzene"), "other": named(opts["other"], "2-bromo-4-methyl-1-nitrobenzene"),
               "ipso": named(opts["ipso"], "1-bromo-4-nitrobenzene")})

    # Say-why mix-up 2 (plan): "two groups always give a mixture, so no single answer exists".
    mbn = "Cc1ccc(C#N)cc1"
    n_major = len(eas_major(mbn, "NO2"))
    derived = {1: "one", 2: "two"}.get(n_major)
    mcq(node, "u3-two-one-site", "Nitrate 4-methylbenzonitrile once. Count the major products.",
        [("one", "One product", "CH3 sends NO2 ortho to itself, and those two carbons are mirror images, so they give one product. That carbon is also meta to CN, so both groups agree."),
         ("two", "Two different products", "Two groups do not always mean two products. Here both point at the same carbons, and the two carbons give the same compound."),
         ("all", "Some of every isomer, with no main one", "When both groups point at one carbon, that carbon is the main site. One product forms.")],
        derived, "one",
        "Two groups do not always give a mixture. When both point at the same carbon, or one group clearly outranks the other, one carbon is the main site and one product forms.",
        prov(f"Rules 1 and 2 on 4-methylbenzonitrile: {n_major} distinct major product(s)", sec),
        structure(mbn, "4-methylbenzonitrile", "4-methylbenzonitrile + HNO₃, H₂SO₄"), level=2, concepts=concepts)

    # Say-why mix-up 1 (plan): "when two groups disagree, the withdrawer wins because it acts more strongly".
    clt = "Cc1ccc(Cl)cc1"
    major = eas_major(clt, "Br")
    m = mol(clt)
    subs = {k: r for r, _, k in substituents(clt)}
    o_me = [s for s in ring_sites(clt) if relation(m, subs["alkyl"], s) == "ortho"][0]
    o_cl = [s for s in ring_sites(clt) if relation(m, subs["halogen"], s) == "ortho"][0]
    opts = {"me": attach(clt, o_me, "Br"), "cl": attach(clt, o_cl, "Br"), "ipso": canon("Cc1ccc(Br)cc1")}
    mcq(node, "u3-two-alkyl-halo", "4-Chlorotoluene meets Br₂ and FeBr₃ once. Pick the main product.",
        [("me", "Br ortho to the CH3", "CH3 is in a faster tier than Cl. A methyl speeds the ring while Cl slows it, so the CH3 decides and Br goes ortho to it."),
         ("cl", "Br ortho to the Cl", "Cl pulls harder, but pulling slows the ring. The group in the faster tier wins, and that is the CH3."),
         ("ipso", "Br in place of the Cl", "EAS replaces a ring H. The Cl stays on the ring.")],
        key_in(opts, major), "me",
        "When two groups disagree, the group in the faster tier wins, because it lowers the barrier to its own sites the most. An alkyl group outranks a halogen, so Br goes ortho to the CH3.",
        prov("Rules 1 and 2: alkyl tier leads halogen tier", sec, "the strongest activator decides between competing groups"),
        structure(clt, "1-chloro-4-methylbenzene", "4-chlorotoluene + Br₂, FeBr₃"),
        tiles={"me": named(opts["me"], "2-bromo-4-chloro-1-methylbenzene"), "cl": named(opts["cl"], "1-bromo-2-chloro-5-methylbenzene"),
               "ipso": named(opts["ipso"], "1-bromo-4-methylbenzene")},
        level=2, concepts=concepts, convention="the strongest activator decides between competing groups")

    # The connect step: four rings, each drawn, each matched to the carbon that reacts. The
    # right cards name CH3 and Cl, and each appears on two rings: leading on one, losing on
    # the other. So "ortho to the CH3" and "meta to the CH3" can only be told apart by
    # deciding which group leads; matching words cannot solve the board. Every card is read
    # off the model, and the generator refuses a card that is true of two rings.
    def site_card(smi: str, rel: str, kind: str, text: str) -> str | None:
        # The named group is found by its class and its first atom (C for CH3, Cl for Cl),
        # so a Br ring never answers for "the Cl".
        mm = mol(smi)
        sym = {"CH₃": "C", "Cl": "Cl"}[text]
        sub = [r for r, x, k in substituents(smi) if k == kind and mm.GetAtomWithIdx(x).GetSymbol() == sym]
        sites = major_sites(smi)
        if len(sub) != 1 or not sites:
            return None
        if all(relation(mm, sub[0], s) == rel for s in sites):
            return f"{rel} to the {text}"
        return None

    rings = (
        ("ma", "4-methylanisole", "COc1ccc(C)cc1", ("meta", "alkyl", "CH₃"),
         "OCH3 gives a lone pair, the fastest tier, so it decides. Its ortho carbons are meta to the CH3."),
        ("ca", "4-chloroanisole", "COc1ccc(Cl)cc1", ("meta", "halogen", "Cl"),
         "OCH3 is in the fastest tier and Cl in a slow one, so OCH3 decides. Its ortho carbons are meta to the Cl."),
        ("bt", "4-bromotoluene", "Cc1ccc(Br)cc1", ("ortho", "alkyl", "CH₃"),
         "CH3 is in the alkyl tier and Br in the slower halogen tier, so the CH3 decides. Its para seat is taken, so the new group goes ortho to it."),
        ("cb", "4-chlorobenzaldehyde", "O=Cc1ccc(Cl)cc1", ("ortho", "halogen", "Cl"),
         "Both groups slow the ring, but a halogen slows it less than a C=O. So Cl decides, and its ortho carbons are also meta to the CHO."),
    )
    pairs = []
    for pid, left, smi, (rel, kind, text), why in rings:
        label = site_card(smi, rel, kind, text)
        if label is not None:
            label = label[0].upper() + label[1:]
        hits = [p for p, _, s2, (r2, k2, t2), _ in rings if site_card(s2, rel, kind, text) is not None]
        if hits != [pid]:
            fail(f"u3-two-match: card '{rel} to the {text}' is true of {hits}, so the board has two answers")
        check_name(smi, left, f"u3-two-match left {pid}")
        pairs.append((pid, left, label or "", why, label, figure(smi)))
    match(node, "u3-two-match", "Match each ring to the carbon an electrophile takes.",
          "Find the group in the faster tier first.", pairs,
          "With two groups para to each other, the group in the faster tier decides, and its para seat is taken, so the new group goes ortho to that group, which is meta to the other one. Donors beat alkyls, alkyls beat halogens, and halogens beat C=O.",
          prov("Rules 1 and 2 on each ring: the leading tier and its major sites", sec, "the strongest activator decides between competing groups"),
          ("ewg_edg_rubric",))

    # Produce (plan: u3-two-draw-agree). The plan's 4-nitrotoluene is u3-dir-agree's own ring,
    # whose answer that MCQ already shows, so the drawing uses 4-methylbenzoic acid: the same
    # agreement (ortho to CH3 is meta to the withdrawer) on a ring the student has not seen.
    mba = "Cc1ccc(C(=O)O)cc1"
    ans = only_one(eas_major(mba, "Br"), "u3-two-draw-agree")
    mm = mol(mba)
    subs = {k: r for r, _, k in substituents(mba)}
    o_acid = [s for s in ring_sites(mba) if relation(mm, subs["withdrawer"], s) == "ortho"][0]
    draw(node, "u3-two-draw-agree", "Brominate 4-methylbenzoic acid once. Draw the main product.",
         "Ask where each group sends the Br. Here they agree.",
         structure(mba, "4-methylbenzoic acid", "4-methylbenzoic acid + Br₂, FeBr₃"),
         ans, "3-bromo-4-methylbenzoic acid",
         "CH3 sends Br ortho to itself, and COOH sends it meta to itself. Those are the same two carbons, and they give one product.",
         "Find the carbons ortho to the CH3, then check where they sit from the COOH.",
         "Both groups point at the carbons ortho to the CH3, which are meta to the COOH. So Br goes there, and one product forms.",
         prov("Rules 1 and 2 on 4-methylbenzoic acid: alkyl leads, its ortho sites are meta to COOH", sec),
         [("acid", attach(mba, o_acid, "Br"), "Br ortho to the COOH", "COOH sends a new group meta to itself, and CH3 sends it ortho to itself. Neither group points at this carbon.")],
         concepts=concepts)


def reasoning_pass_directing(node: str) -> None:
    """u3-directing's reasoning items: why NO2 sends meta, read off the walked sigma complex."""
    sec = "16.4"
    nb = S("nitrobenzene")
    nb_bad = {rel: len(sigma_at(nb, rel)["bad_forms"]) for rel in ("ortho", "meta", "para")}
    nb_ring = substituents(nb)[0][0]
    derived = "worst" if nb_bad["ortho"] >= 1 and nb_bad["para"] >= 1 and nb_bad["meta"] == 0 else None
    mcq(node, "u3-dir-why-nitro", "Electrophiles attack nitrobenzene meta, and its sigma complex shows why.",
        [("worst", "Ortho and para put the + on the NO2 carbon", "In an ortho or para sigma complex one form puts the + on the carbon holding NO2, next to the N+. Two positive charges side by side is the worst form. Meta attack never reaches that carbon."),
         ("lonepair", "Meta attack gets an extra form from a lone pair", "With no lone pair on the N of NO2, no attack gets an extra form from it."),
         ("crowd", "Ortho and para are too crowded by NO2", "Para is the furthest position from NO2, so crowding cannot be the reason. The reason is where the + can sit.")],
        derived, "worst",
        "Meta attack is the only one that keeps the + off the carbon holding the withdrawer. Ortho and para each have a form with two + charges side by side, so they are slower still, and meta wins.",
        prov(f"sigma complex walk on nitrobenzene: forms with the + on the NO2 carbon, ortho {nb_bad['ortho']}, meta {nb_bad['meta']}, para {nb_bad['para']}", sec),
        structure(nb, N("nitrobenzene"), "nitrobenzene", marks=[nb_ring]), level=2)

    counts = {rel: len(sigma_at(nb, rel)["bad_forms"]) for rel in ("ortho", "meta", "para")}
    opts = {"1-0-1": "Ortho 1, meta 0, para 1", "1-1-0": "Ortho 1, meta 1, para 0", "0-1-1": "Ortho 0, meta 1, para 1"}
    got = f"{counts['ortho']}-{counts['meta']}-{counts['para']}"
    derived = got if got in opts else None
    mcq(node, "u3-dir-bad-count", "In nitrobenzene's sigma complex, count the forms with the + beside the N+.",
        [("1-0-1", opts["1-0-1"], "Ortho attack has one form with the + on the NO2 carbon, as does para. From a meta sp3 carbon the + never reaches that carbon."),
         ("1-1-0", opts["1-1-0"], "Para attack reaches the NO2 carbon, since the carbon straight across the ring is one of the three the + spreads to."),
         ("0-1-1", opts["0-1-1"], "Ortho attack reaches the NO2 carbon, because the carbon next door is one of the three the + spreads to.")],
        derived, "1-0-1",
        "Ortho and para attack each have one bad form, with two + charges side by side. Meta attack has none, so the group directs meta, the one position that avoids it.",
        prov(f"sigma complex walk on nitrobenzene: {got}", sec),
        structure(nb, N("nitrobenzene"), "nitrobenzene", marks=[nb_ring]), level=2)

    # The class board plays on this lesson's connect step (audit 23 Oct, top-25 #14). The rate ladder moved to
    # u3-activation on 30 Nov. The second ladder stays drafted under u3-exam.
    ladder_cards2 = [
        ("acetanilide", "N-phenylacetamide", S("acetanilide"), "N-phenylacetamide", "The N bonded to the ring has a lone pair for the sigma complex, so this is the donor tier."),
        ("ethyl", "ethylbenzene", S("ethylbenzene"), "ethylbenzene", "An alkyl group makes the ring a little faster than benzene."),
        ("bromo", "bromobenzene", S("bromobenzene"), "bromobenzene", "A halogen makes the ring slower than benzene, by induction."),
        ("ald", "benzaldehyde", S("benzaldehyde"), "benzaldehyde", "C=O on the first atom makes a withdrawer, the slowest tier."),
    ]
    # 30 Nov 2026 (UNIT-3-PLAN): this ladder moved from U3_UNWIRED into the Stage A quiz.
    ladder("u3-quiz-a", "u3-dir-ladder-rate2", ladder_cards2, tier_of,
           "Rank these by how fast they brominate, fastest first.",
           "Read the first atom on the ring each time.",
           "ring_activation", ("Fastest", "Slowest"),
           "Put N-phenylacetamide, ethylbenzene, bromobenzene, benzaldehyde in order of EAS rate, fastest first.",
           ("N-Phenylacetamide, ethylbenzene, bromobenzene, benzaldehyde, which is one card per tier from donor down to withdrawer.",
            "The amide N still has a lone pair for the sigma complex, so it beats the alkyl group. Bromine slows the ring by induction, and the aldehyde's C=O slows it most.",
            "Check the atom bonded to the ring, because it decides the tier. It has a lone pair, is a plain carbon, is a halogen, or carries a C=O."),
           [("reversed", ["ald", "bromo", "ethyl", "acetanilide"], "ordering_is_reversed",
             ("The right ladder read from the slow end.", "Each step holds, but the track asks for the fastest first.", "Start with the amide N, which still has a lone pair.")),
            ("amide-down", ["ethyl", "acetanilide", "bromo", "ald"], "ordering_one_adjacent_pair_swapped",
             ("You put the amide below the alkyl group.", "The amide's C=O shares the N lone pair, but the N still gives the ring more than an alkyl group does.", "Look at the atom bonded to the ring, an N with a lone pair."))],
           "The tier of the first atom decides the order (donor, alkyl, halogen, withdrawer), because the more a group feeds the ring, the faster it reacts.",
           prov("Rule 1 tiers, one card per tier", sec, "the five rate tiers"),
           ("ewg_edg_rubric",), "eas_directing_effects")

    pairs = []
    for pid, left, key in (("ome", "-OCH₃ on a ring", "anisole"), ("me", "-CH₃ on a ring", "toluene"),
                           ("br", "-Br on a ring", "bromobenzene"), ("cho", "-CHO on a ring", "benzaldehyde")):
        k = one_class(S(key))
        right = {"donor": "o/p, activates by a lone pair", "alkyl": "o/p, activates weakly", "halogen": "o/p, deactivates", "withdrawer": "meta, deactivates"}[k]
        why = {"donor": "Oxygen's lone pair joins the sigma complex when the + reaches its carbon. That makes OCH3 an o/p director that speeds the ring up.",
               "alkyl": "A methyl makes one o/p form a more substituted cation. That is enough to direct o/p. The ring also runs a little faster than benzene.",
               "halogen": "The lone pair sets o/p, while the pull through the sigma bond makes it slower than benzene.",
               "withdrawer": "The C=O carbon is electron poor, so o/p attack would put a + beside it. That leaves meta, on a slower ring."}[k]
        pairs.append((pid, left, right, why, right))
    match(node, "u3-dir-match-class", "Match each group to how it directs and how it changes the rate.",
          "Look at the first atom bonded to the ring.", pairs,
          "Lone pair donors and alkyls direct o/p and activate, because both help the + when it lands on their carbon. Halogens direct o/p but deactivate, since their pull beats their lone pair on rate. Withdrawers direct meta, which keeps the + away from them.",
          prov("Rule 1 class of each group", sec), ("ewg_edg_rubric",))


# ---------------------------------------------------------------------------
# u3-blocking
# ---------------------------------------------------------------------------

def node_blocking() -> None:
    node = "u3-blocking"
    sec = "16.11"
    concepts = ("protecting_group_strategy",)
    conv = "the sulfonic acid goes para (the map's own 'Sulfonate para')"
    tol = S("toluene")
    m = mol(tol)
    r = substituents(tol)[0][0]
    step1 = attach(tol, [s for s in ring_sites(tol) if relation(m, r, s) == "para"][0], E_FRAG["SO3H"])
    step2 = eas_major(step1, "Br")
    step3 = desulfonate(step2[0]) if len(step2) == 1 else None
    want = canon("Cc1ccccc1Br")

    meta_br = "Cc1ccc(S(=O)(=O)O)c(Br)c1"
    opts = {"ok": step2[0] if len(step2) == 1 else "", "meta": canon(meta_br), "ipso": canon("Cc1ccc(Br)cc1")}
    mcq(node, "u3-blk-step2", "With SO₃H on the spot para to toluene's CH₃, show where bromination puts the Br.",
        [("ok", "Br ortho to the CH3", "With para taken, CH3 sends Br ortho to itself. That carbon is also meta to SO3H, so both groups agree."),
         ("meta", "Br ortho to the SO₃H", "That carbon is meta to CH3 and ortho to SO3H. Neither group sends the electrophile there."),
         ("ipso", "Br in place of the SO₃H", "Swapping out the SO3H is a different reaction. Br2 with FeBr3 replaces a ring H.")],
        key_in(opts, step2), "ok",
        "With para blocked, CH3 steers bromine ortho, and SO3H agrees because that carbon is meta to it.",
        prov("Rule 2 on 4-methylbenzenesulfonic acid: alkyl leads, its ortho site is meta to SO3H", sec, conv),
        structure(step1, "4-methylbenzenesulfonic acid", "4-methylbenzenesulfonic acid + Br₂, FeBr₃"),
        tiles={"ok": named(opts["ok"], "3-bromo-4-methylbenzenesulfonic acid"), "meta": named(opts["meta"], "2-bromo-4-methylbenzenesulfonic acid"),
               "ipso": named(opts["ipso"], "1-bromo-4-methylbenzene")},
        concepts=concepts, convention=conv)

    opts = {"o": want, "p": canon("Cc1ccc(Br)cc1"), "keep": step2[0]}
    mcq(node, "u3-blk-step3", "Name what remains after you heat 3-bromo-4-methylbenzenesulfonic acid in dilute acid.",
        [("o", "2-Bromotoluene", "Hot dilute acid takes off only the SO3H. Br stays ortho to CH3, right where it went on."),
         ("p", "4-Bromotoluene", "Nothing moves around the ring. Br went on ortho to CH3 and stays there; the para spot only gets its H back."),
         ("keep", "No change", "Desulfonation is sulfonation in reverse, driven by plenty of water with heat.")],
        key_eq(opts, step3), "o",
        "Removing the blocker leaves 2-bromotoluene, the ortho product. Since SO3H held the para spot during the bromination, there is no para isomer to separate.",
        prov("Rule 4 desulfonation SMARTS on the step 2 product", sec, conv),
        structure(step2[0], "3-bromo-4-methylbenzenesulfonic acid", "+ H₃O⁺, heat"),
        tiles={"o": named(want, "1-bromo-2-methylbenzene"), "p": named(opts["p"], "1-bromo-4-methylbenzene"), "keep": named(step2[0], "3-bromo-4-methylbenzenesulfonic acid")},
        concepts=concepts, convention=conv)

    derived = "rev" if canon(desulfonate(S("bsa"))) == canon(S("benzene")) and canon(reduce_nitro(S("nitrobenzene"))) != canon(S("benzene")) else None
    mcq(node, "u3-blk-why-so3h", "Explain why SO₃H makes a good blocking group and NO₂ does not.",
        [("rev", "SO₃H comes back off and NO₂ does not", "Hot dilute acid removes SO3H, giving back the C-H. Nitration has no reverse step; reducing NO2 only turns it into NH2, which stays on the ring."),
         ("dir", "SO₃H directs o/p and NO₂ directs meta", "Both are meta directors, but only one of them can be taken back off the ring."),
         ("size", "SO₃H is smaller", "A blocker works because it can leave cleanly at the end, and only SO3H does. Size does not come into it.")],
        derived, "rev",
        "A blocking group must come off at the end. SO3H qualifies because sulfonation is reversible. Nitration is not, and reducing NO2 still leaves NH2 on the ring.",
        prov("Rule 4: desulfonation returns benzene; nitro reduction returns aniline, not benzene", sec),
        pair(named(S("bsa"), "benzenesulfonic acid"), named(S("nitrobenzene"), "nitrobenzene")), concepts=concepts)

    # anisole -> 2-bromoanisole by blocking
    an = S("anisole")
    m = mol(an)
    r = substituents(an)[0][0]
    b1 = attach(an, [s for s in ring_sites(an) if relation(m, r, s) == "para"][0], E_FRAG["SO3H"])
    b2 = eas_major(b1, "Br")
    b3 = desulfonate(b2[0]) if len(b2) == 1 else None
    opts = {"o": canon("COc1ccccc1Br"), "p": canon("COc1ccc(Br)cc1"), "m": canon("COc1cccc(Br)c1")}
    mcq(node, "u3-blk-anisole", "Sulfonate anisole para and brominate it. Taking the SO₃H off last leaves one product.",
        [("o", "2-Bromoanisole", "With para blocked, OMe can only send Br ortho. Taking SO3H off at the end leaves the pure ortho product."),
         ("p", "4-Bromoanisole", "Br could not go para because SO3H occupied that spot during the bromination."),
         ("m", "3-Bromoanisole", "OMe directs ortho. The site meta to it stays minor whether the blocker is there or not.")],
        key_eq(opts, b3), "o",
        "Block para with SO3H, brominate ortho, then remove the SO3H to leave 2-bromoanisole. You need the blocker because OMe would otherwise send Br para as well, and SO3H is the group that comes off cleanly at the end.",
        prov("Rules 2 and 4 run step by step on anisole", sec, conv),
        structure(an, N("anisole"), "anisole: SO₃/H₂SO₄; Br₂/FeBr₃; H₃O⁺ heat"),
        tiles={"o": named(opts["o"], "1-bromo-2-methoxybenzene"), "p": named(opts["p"], "1-bromo-4-methoxybenzene"), "m": named(opts["m"], "1-bromo-3-methoxybenzene")},
        level=2, concepts=concepts, convention=conv)

    # what the blocker is for: without it, which products
    direct = eas_major(tol, "Br")
    derived = "two" if len(direct) == 2 else None
    mcq(node, "u3-blk-without", "Say what bromination gives when toluene has no blocker on the ring.",
        [("two", "A mix of ortho and para products", "CH3 directs both ortho and para, so both form. Separating them is the cost the blocker removes."),
         ("ortho", "Only the ortho product", "Ortho alone needs para to be unavailable. Without a blocker, para forms too."),
         ("meta", "Only the meta product", "CH3 is an o/p director. Meta is the minor product.")],
        derived, "two",
        "Toluene alone gives ortho and para together, because CH3 directs to both. Blocking para is how you get the ortho product cleanly.",
        prov(f"Rule 2 on toluene: {len(direct)} major products", sec),
        structure(tol, N("toluene"), "toluene + Br₂, FeBr₃"), level=0, concepts=concepts)

    derived = "rev" if canon(desulfonate(step1)) == canon(tol) else None
    mcq(node, "u3-blk-remove", "The SO₃H blocker comes off at the end under one set of conditions.",
        [("rev", "Dilute H₃O⁺ and heat", "Sulfonation is an equilibrium. Plenty of water with heat pushes it back, returning H to the ring as SO3H leaves."),
         ("fuming", "Fuming H₂SO₄", "Fuming sulfuric acid is rich in SO3. All that extra SO3 pushes the equilibrium toward more sulfonation."),
         ("reduce", "H₂ and Pd", "Hydrogenation does not cut the C-S bond here. Acid with water is what reverses sulfonation.")],
        derived, "rev",
        "Hot dilute acid reverses sulfonation and concentrated SO3 drives it forward, because both act on one equilibrium. Lots of water pushes it back toward the C-H, and lots of SO3 pushes it toward the sulfonic acid.",
        prov("Rule 4 desulfonation SMARTS returns toluene from the blocked ring", sec),
        structure(step1, "4-methylbenzenesulfonic acid"), concepts=concepts)


# ---------------------------------------------------------------------------
# u3-nitro-red
# ---------------------------------------------------------------------------

def node_nitro_red() -> None:
    node = "u3-nitro-red"
    sec = "16.2"
    concepts = ("oxidation_state_ladder",)
    sn = ("Sn and HCl, then base", "Sn, HCl; then NaOH")
    pd = ("H₂ and Pd/C", "H₂, Pd/C")
    # Each case carries its own prompt (which must spell out the reagent words
    # below exactly; a check stops the run if it does not) and its own explanation.
    cases = [
        ("u3-nred-mnt", "1-methyl-3-nitrobenzene", "Cc1cccc([N+](=O)[O-])c1", "3-methylaniline",
         {"amine": "3-methylaniline", "hydroxyl": "3-methylphenol", "keep": "1-methyl-3-nitrobenzene"}, 1,
         "Name the product of 1-methyl-3-nitrobenzene with Sn and HCl, then base.",
         "Nitro reduction turns each ArNO2 into ArNH2 and changes nothing else on the ring, so 1-methyl-3-nitrobenzene gives 3-methylaniline."),
        ("u3-nred-pnt", "1-methyl-4-nitrobenzene", "Cc1ccc([N+](=O)[O-])cc1", "4-methylaniline",
         {"amine": "4-methylaniline", "hydroxyl": "4-methylphenol", "keep": "1-methyl-4-nitrobenzene"}, 0,
         "Identify the product when H₂ and Pd/C act on 1-methyl-4-nitrobenzene.",
         "H2 over Pd/C turns the NO2 into NH2, the same change Sn and HCl make. Nothing else on the ring changes, so the product is 4-methylaniline."),
        ("u3-nred-dinitro", "1,3-dinitrobenzene", "O=[N+]([O-])c1cccc([N+](=O)[O-])c1", "benzene-1,3-diamine",
         {"amine": "benzene-1,3-diamine", "hydroxyl": "3-nitroaniline", "keep": "1,3-dinitrobenzene"}, 2,
         "Predict what you isolate from 1,3-dinitrobenzene after excess Sn and HCl, then base.",
         "With excess reducing agent both nitro groups become NH2, so 1,3-dinitrobenzene gives benzene-1,3-diamine. Less reagent can stop at 3-nitroaniline, which is why the excess matters."),
        ("u3-nred-acid", "4-nitrobenzoic acid", "O=C(O)c1ccc([N+](=O)[O-])cc1", "4-aminobenzoic acid",
         {"amine": "4-aminobenzoic acid", "hydroxyl": "4-hydroxybenzoic acid", "keep": "4-nitrobenzoic acid"}, 1,
         "4-Nitrobenzoic acid goes through Sn and HCl, then NaOH, then H₃O⁺.",
         "Sn and HCl turn the NO2 into NH2 and leave the COOH alone. NaOH would leave the acid as its carboxylate, so the last H3O+ step gives back neutral 4-aminobenzoic acid."),
    ]
    for id, sname, smi, pname, names, level, prompt, expl in cases:
        words, caption = pd if level == 0 else sn
        if id == "u3-nred-acid":
            # Audit 23 Oct (2a #14): a base step alone would leave the carboxylate,
            # not the neutral acid the key draws, so the acid workup is stated.
            # That NaOH deprotonates COOH is a pKa claim RDKit cannot check.
            words, caption = "Sn and HCl, then NaOH, then H₃O⁺", "Sn, HCl; then NaOH; then H₃O⁺"
        if id == "u3-nred-dinitro":
            # 3-nitroaniline is a real product of milder or limited reduction, so say excess
            words, caption = "excess " + words, "excess " + caption
        out = reduce_nitro(smi)
        opts = {k: opsin_smiles(n) for k, n in names.items()}
        whys = {
            # Written one by one (gauntlet round 2): a shared f-string frame read as stamped.
            "amine": {
                "u3-nred-mnt": "Right. The NO2 becomes NH2. The methyl has nothing to reduce, so the ring keeps its 1,3 pattern.",
                "u3-nred-pnt": "H2 on Pd/C reduces the nitro group to an amine. The CH3 has nothing to reduce, so it stays para.",
                "u3-nred-dinitro": "Both nitro groups get reduced because the reagent is in excess. Each one ends up as NH2.",
                "u3-nred-acid": "The nitro group is now NH2. COOH survives Sn and HCl. The acid workup then returns it to neutral COOH.",
            }[id],
            "hydroxyl": "The nitrogen stays bonded to the ring. The reagent reduces it to NH2; nothing here swaps it for OH." if "phenol" in names["hydroxyl"] or "hydroxy" in names["hydroxyl"] else "Excess reducing agent reaches every nitro group. None is left as NO2.",
            "keep": "The reagent reduces the nitro group. Leaving it unchanged ignores what is in the flask.",
        }
        if words.lower() not in prompt.lower() or sname.lower() not in prompt.lower():
            fail(f"{id}: the prompt must name {sname} and the reagents '{words}'")
        mcq(node, id, prompt,
            [("amine", names["amine"][0].upper() + names["amine"][1:], whys["amine"]),
             ("hydroxyl", names["hydroxyl"][0].upper() + names["hydroxyl"][1:], whys["hydroxyl"]),
             ("keep", names["keep"][0].upper() + names["keep"][1:], whys["keep"])],
            key_eq(opts, out), "amine",
            expl,
            prov("Rule 4 nitro reduction SMARTS, every nitro group", sec),
            structure(smi, sname, f"{sname} + {caption}"),
            tiles={k: named(opts[k], names[k]) for k in names}, level=level, concepts=concepts)

    nb, an = S("nitrobenzene"), S("aniline")
    derived = "flip" if one_class(nb) == "withdrawer" and one_class(reduce_nitro(nb)) == "donor" else None
    mcq(node, "u3-nred-flip", "Decide what reducing NO₂ to NH₂ does to the ring in EAS.",
        [("flip", "Meta deactivator becomes o/p activator", "N+ with two N-O bonds pulls electrons and directs meta. NH2 has a lone pair to give, so it directs o/p and activates strongly."),
         ("same", "Nothing, both are nitrogen groups", "It is the same element with the opposite behaviour, because the directing effect depends on whether the N bonded to the ring carries a + or a lone pair."),
         ("weaker", "It stays meta but gets weaker", "NH2 has a lone pair. Ortho or para attack gets an extra form from it, so the group directs o/p.")],
        derived, "flip",
        "Reducing NO2 to NH2 flips the ring from a meta deactivator to an o/p activator. The N on the ring goes from carrying a + to carrying a lone pair, so it stops pulling and starts giving. That is why the place of the reduction in a synthesis decides where the next group goes.",
        prov("Rule 1 on both: NO2 withdrawer (N+), NH2 donor", sec),
        pair(named(nb, "nitrobenzene"), named(an, "aniline")), concepts=("ewg_edg_rubric",))

    f1, f2 = formula(nb), formula(an)
    derived = "lose2o" if (f1, f2) == ("C6H5NO2", "C6H7N") else None
    mcq(node, "u3-nred-formula", "Compare the formulas of nitrobenzene and aniline to see what the reduction did.",
        [("lose2o", "Took away 2 O and added 2 H", f"{f1} becomes {f2}, so both oxygens leave and nitrogen gains two H. Losing O and gaining H is reduction."),
         ("add2o", "Added 2 O", "The oxygens leave in this reaction. Adding O would be oxidation."),
         ("same", "Moved electrons but not atoms", "Count the atoms. Two O are gone, two H are new.")],
        derived, "lose2o",
        f"Going from nitrobenzene ({f1}) to aniline ({f2}) takes oxygen out and puts hydrogen in, which is a reduction.",
        prov(f"RDKit formulas {f1} and {f2}", sec), pair(named(nb, "nitrobenzene"), named(an, "aniline")),
        level=0, concepts=concepts)


def opsin_smiles(name: str) -> str:
    """The structure OPSIN reads from a name, used to build an option FROM its name."""
    if COLLECT:
        WANTED.append(name)
        return "CC"
    if name not in _OPSIN:
        got = run_opsin([name])[0]
        if not got:
            raise ValueError(f"OPSIN could not read {name}")
        _OPSIN[name] = canon(got)
    return _OPSIN[name]


_OPSIN: dict[str, str] = {}
# A first pass collects every name opsin_smiles is asked for, so OPSIN (a Java
# start each call) runs once for all of them before the real pass.
COLLECT = False
WANTED: list[str] = []


def prefetch_opsin() -> None:
    todo = [n for n in dict.fromkeys(WANTED) if n not in _OPSIN]
    if not todo:
        return
    for n, got in zip(todo, run_opsin(todo)):
        if not got:
            raise ValueError(f"OPSIN could not read {n}")
        _OPSIN[n] = canon(got)


# ---------------------------------------------------------------------------
# u3-c-to-ch2
# ---------------------------------------------------------------------------

def node_c_to_ch2() -> None:
    node = "u3-c-to-ch2"
    sec = "16.10"
    concepts = ("oxidation_state_ladder",)
    # Each case has its own prompt (checked to name the ketone and Zn(Hg) and HCl) and explanation.
    cases = [
        ("u3-ch2-meet", "acetophenone", S("acetophenone"), {"ch2": ("ethylbenzene", ""), "alc": ("1-phenylethan-1-ol", ""), "keep": ("acetophenone", "")}, 0,
         "Reduce acetophenone with Zn(Hg) and HCl and predict the product.",
         "Clemmensen (or Wolff-Kishner) turns the aryl ketone's C=O into CH2 and leaves the chain as it is, so acetophenone gives ethylbenzene."),
        ("u3-ch2-butyro", "1-phenylbutan-1-one", S("butyrophenone"), {"ch2": ("butylbenzene", ""), "alc": ("1-phenylbutan-1-ol", ""), "keep": ("1-phenylbutan-1-one", "")}, 1,
         "Zn(Hg) and HCl turn 1-phenylbutan-1-one into one of these.",
         "Zn(Hg) in HCl removes the ketone's oxygen completely, so its C=O becomes CH2. The four-carbon chain keeps its shape, which makes the product butylbenzene."),
        ("u3-ch2-anisyl", "1-(4-methoxyphenyl)ethan-1-one", "COc1ccc(C(C)=O)cc1", {"ch2": ("1-ethyl-4-methoxybenzene", ""), "alc": ("1-(4-methoxyphenyl)ethan-1-ol", ""), "keep": ("1-(4-methoxyphenyl)ethan-1-one", "")}, 1,
         "Choose what Zn(Hg) and HCl make from 1-(4-methoxyphenyl)ethan-1-one.",
         "Only the ketone's C=O changes, and it becomes CH2. The OMe has no C=O to reduce, so it stays, which gives 1-ethyl-4-methoxybenzene."),
    ]
    for id, sname, smi, names, level, prompt, expl in cases:
        out = aldehyde_or_ketone_to_ch2(smi)
        opts = {k: opsin_smiles(v[0]) for k, v in names.items()}
        if sname.lower() not in prompt.lower() or "Zn(Hg) and HCl" not in prompt:
            fail(f"{id}: the prompt must name {sname} and Zn(Hg) and HCl")
        mcq(node, id, prompt,
            [("ch2", names["ch2"][0][0].upper() + names["ch2"][0][1:], "Clemmensen reduction takes the C=O all the way to CH2. The chain stays straight because it went on as an acyl group."),
             ("alc", names["alc"][0][0].upper() + names["alc"][0][1:], "Stopping at the alcohol is what NaBH4 does. Zn(Hg) in HCl removes the oxygen completely."),
             ("keep", names["keep"][0][0].upper() + names["keep"][0][1:], "Zn(Hg) in HCl is there to reduce the ketone. Something has to change.")],
            key_eq(opts, out), "ch2",
            expl,
            prov("Rule 4 carbonyl-to-CH2 SMARTS", sec),
            structure(smi, sname, f"{sname} + Zn(Hg), HCl"),
            tiles={k: named(opts[k], names[k][0]) for k in names}, level=level, concepts=concepts)

    # the point: acylate then reduce beats direct alkylation
    bz = S("benzene")
    route = aldehyde_or_ketone_to_ch2(eas_major(bz, "EtCO")[0])
    direct = fc_alkylation(bz, "CCCCl")
    opts = {"acyl": canon(S("propylbenzene")), "alk": canon(S("cumene"))}
    derived_route = key_eq(opts, route)
    derived_direct = key_eq(opts, direct)
    derived = "acylred" if derived_route == "acyl" and derived_direct == "alk" else None
    mcq(node, "u3-ch2-why", "Only one of these routes turns benzene into propylbenzene.",
        [("acylred", "Propanoyl chloride/AlCl₃, then Zn(Hg)/HCl", "The acylium ion cannot rearrange, so the straight chain goes on. Reducing C=O to CH2 then leaves propylbenzene."),
         ("alk", "1-Chloropropane and AlCl₃", "The primary cation shifts a hydride to become secondary before the ring attacks. So isopropylbenzene is the main product."),
         ("both", "Either route gives propylbenzene", "Only one of them avoids the cation shift. Direct alkylation with a primary halide rearranges, so propylbenzene is at most a minor product.")],
        derived, "acylred",
        "Acylate first and then reduce. The acyl group goes on straight and C=O becomes CH2, because an acylium ion cannot rearrange. Direct alkylation gives mainly isopropylbenzene, since its primary cation shifts to secondary first.",
        prov("Rule 4: the acylation route built step by step; the one-shift cation model on 1-chloropropane gives isopropyl", sec),
        structure(S("propylbenzene"), N("propylbenzene"), "target: propylbenzene"), level=2, concepts=("carbocation_rearrangement",),
        convention="a primary cation shifts before it bonds, so the rearranged product is the main one")

    acp = S("acetophenone")
    eb = aldehyde_or_ketone_to_ch2(acp)
    derived = "flip" if one_class(acp) == "withdrawer" and one_class(eb) == "alkyl" else None
    mcq(node, "u3-ch2-flip", "Compare the ring in EAS before and after reducing acetophenone to ethylbenzene.",
        [("flip", "Meta deactivator became o/p activator", "The C=O on the first carbon withdrew electrons and directed meta. Once it is CH2, the group is a plain alkyl, which is o/p and activating."),
         ("same", "Nothing, both are carbon groups", "The first carbon changed from C=O to CH2. That switches the group from withdrawer to alkyl."),
         ("deact", "It made the ring more deactivated", "Removing the C=O removes the pull. The ring becomes more reactive, not less.")],
        derived, "flip",
        "Reducing the ketone flips the director from acyl (meta, deactivating) to alkyl (o/p, activating), because the first carbon loses its C=O and becomes a plain alkyl carbon. That is why the order of steps matters in a synthesis.",
        prov("Rule 1 on both structures", sec), pair(named(acp, "acetophenone"), named(eb, "ethylbenzene")), concepts=("ewg_edg_rubric",))

    f1, f2 = formula(acp), formula(eb)
    derived = "o-h2" if (f1, f2) == ("C8H8O", "C8H10") else None
    mcq(node, "u3-ch2-formula", "Acetophenone and ethylbenzene differ by a few atoms.",
        [("o-h2", "O removed, 2 H added", f"From {f1} to {f2} the carbonyl O is gone and that carbon now holds two H. Taking O out and putting H in is a reduction."),
         ("c-lost", "The chain lost a carbon", "Both have eight carbons. The chain keeps its length; only C=O became CH2."),
         ("ring", "The ring itself got reduced", "The ring keeps all its pi bonds and stays aromatic. Only the side chain's C=O changed.")],
        derived, "o-h2",
        f"From {f1} to {f2} the formula loses one O and gains two H, which is a reduction. C=O became CH2, while the carbon skeleton stayed the same.",
        prov(f"RDKit formulas {f1} and {f2}", sec), pair(named(acp, "acetophenone"), named(eb, "ethylbenzene")), concepts=concepts)

    # Wolff-Kishner: same product
    out = aldehyde_or_ketone_to_ch2(S("propiophenone"))
    opts = {"ch2": canon(S("propylbenzene")), "hydrazone": canon("CCC(=NN)c1ccccc1"), "alc": opsin_smiles("1-phenylpropan-1-ol")}
    mcq(node, "u3-ch2-wk", "Name the final product of heating 1-phenylpropan-1-one with H₂NNH₂ and KOH.",
        [("ch2", "Propylbenzene", "Wolff-Kishner also ends at CH2. The hydrazone forms first; then hot base drives off N2."),
         ("hydrazone", "1-Phenylpropan-1-one hydrazone", "The hydrazone is only the intermediate. Strong base with heat carries it on to the CH2, releasing N2 gas."),
         ("alc", "1-Phenylpropan-1-ol", "No hydride reagent is present. The oxygen leaves entirely.")],
        key_eq(opts, out), "ch2",
        "Wolff-Kishner and Clemmensen give the same CH2 product, since both remove the carbonyl oxygen completely. One runs in base and the other in acid.",
        prov("Rule 4 carbonyl-to-CH2 SMARTS (the same skeleton edit for both named reductions)", sec),
        structure(S("propiophenone"), N("propiophenone"), "1-phenylpropan-1-one + H₂NNH₂, KOH, heat"),
        tiles={"ch2": named(opts["ch2"], "propylbenzene"), "hydrazone": named(opts["hydrazone"], "1-phenylpropan-1-one hydrazone"), "alc": named(opts["alc"], "1-phenylpropan-1-ol")},
        level=2, concepts=concepts)


# ---------------------------------------------------------------------------
# u3-sequencing
# ---------------------------------------------------------------------------

STEP = {
    "nitrate": lambda s: eas_major(s, "NO2"),
    "brominate": lambda s: eas_major(s, "Br"),
    "reduce": lambda s: [reduce_nitro(s)],
    "oxidise": lambda s: [benzylic_oxidation(s)],
    "acylate": lambda s: eas_major(s, "Ac"),
}


def route_gives(start: str, steps: list[str], target: str) -> bool:
    """True when the target is among the major products of running the steps in order."""
    frontier = {canon(start)}
    for st in steps:
        nxt = set()
        for s in frontier:
            if st.startswith(("acylate", "alkylate")) and eas_fails(s):
                continue
            nxt |= {canon(x) for x in STEP[st](s)}
        frontier = nxt
    return canon(target) in frontier


def lower_first(text: str) -> str:
    """Lower-case a leading word, but leave a formula such as KMnO4 as written."""
    return text[0].lower() + text[1:] if text[1:2].islower() else text


def node_sequencing() -> None:
    node = "u3-sequencing"
    sec = "16.11"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")
    cases = [
        ("u3-seq-mbr", "1-bromo-3-nitrobenzene", "Brc1cccc([N+](=O)[O-])c1",
         [("nb", "Nitrate, then brominate", ["nitrate", "brominate"],
           "NO2 goes on first, so it steers the bromine meta. The target has them meta, so this order works."),
          ("bn", "Brominate, then nitrate", ["brominate", "nitrate"],
           "Br goes on first and sends the nitro group o/p. The meta product barely forms."),
          ("either", "Either order works", None,
           "Each first group steers the second. Only the meta director first gives the meta product.")], 0,
         "Benzene becomes 1-bromo-3-nitrobenzene in two steps, run in one of these orders.",
         "Put the group that directs where you need on first. NO2 is a meta director, so nitrating first sends the bromine meta, which is where 1-bromo-3-nitrobenzene has it."),
        ("u3-seq-pbr", "1-bromo-4-nitrobenzene", "Brc1ccc([N+](=O)[O-])cc1",
         [("bn", "Brominate, then nitrate", ["brominate", "nitrate"],
           "Br directs o/p. Nitration then gives the para product (with ortho beside it)."),
          ("nb", "Nitrate, then brominate", ["nitrate", "brominate"],
           "NO2 first sends Br meta. The para isomer would barely form."),
          ("either", "Either order works", None,
           "Whatever is on the ring first decides where the next group lands. For a para target, the o/p director goes on first.")], 1,
         "Starting from benzene, plan the order that gives 1-bromo-4-nitrobenzene.",
         "Br is an o/p director, so it has to go on first. Nitration then lands para to it (with ortho beside it), whereas NO2 first would send the Br meta."),
        ("u3-seq-mbra", "3-bromoaniline", "Nc1cccc(Br)c1",
         [("nbr", "Nitrate, brominate, then reduce", ["nitrate", "brominate", "reduce"],
           "NO2 steers Br meta, and reducing NO2 to NH2 last gives 3-bromoaniline."),
          ("nrb", "Nitrate, reduce, then brominate", ["nitrate", "reduce", "brominate"],
           "Reducing first makes NH2, an o/p director, so bromine would land ortho and para to it."),
          ("bnr", "Brominate, nitrate, then reduce", ["brominate", "nitrate", "reduce"],
           "Br first sends the nitro group o/p. The final amine then cannot be meta to Br.")], 1,
         "Plan a three-step order from benzene to 3-bromoaniline.",
         "NO2 is the meta director you need, so nitrate first and brominate while it is still NO2. Reduce NO2 to NH2 last, because NH2 is an o/p director and would have sent the Br ortho and para."),
    ]
    for id, tname, tsmi, opts, level, prompt, expl in cases:
        good = [o for o, _, steps, _ in opts if steps is not None and route_gives(bz, steps, tsmi)]
        derived = good[0] if len(good) == 1 else None
        correct = opts[0][0]
        if tname not in prompt or "benzene" not in prompt:
            fail(f"{id}: the prompt must name the target {tname} and the start, benzene")
        mcq(node, id, prompt,
            [(o, t, w) for o, t, _, w in opts], derived, correct,
            expl,
            prov("routes run through Rules 2 and 4 step by step; one option reaches the target", sec),
            structure(tsmi, tname, f"target: {tname}"), level=level, concepts=concepts)

    tol = S("toluene")
    cases = [
        ("u3-seq-pnba", "4-nitrobenzoic acid", "O=C(O)c1ccc([N+](=O)[O-])cc1",
         [("no", "Nitrate, then KMnO₄", ["nitrate", "oxidise"],
           "CH3 sends the nitro group para (and ortho), then KMnO4 turns CH3 into COOH."),
          ("on", "KMnO₄, then nitrate", ["oxidise", "nitrate"],
           "Oxidising first makes COOH, a meta director. Nitration would then go meta."),
          ("either", "Either order works", None,
           "CH3 directs o/p while COOH directs meta. Whichever is on the ring during nitration decides the pattern.")], 1,
         "Order the steps that turn toluene into 4-nitrobenzoic acid.",
         "Nitrate while the group on the ring points where you need it. CH3 sends NO2 para, so nitrate first, then let KMnO4 turn the CH3 into COOH."),
        ("u3-seq-mnba", "3-nitrobenzoic acid", "O=C(O)c1cccc([N+](=O)[O-])c1",
         [("on", "KMnO₄, then nitrate", ["oxidise", "nitrate"],
           "COOH goes on first and is a meta director, so nitration then goes meta to it."),
          ("no", "Nitrate, then KMnO₄", ["nitrate", "oxidise"],
           "If CH3 is still there, it sends NO2 o/p. The acid would end up ortho or para to the nitro group."),
          ("either", "Either order works", None,
           "Oxidation flips the CH3 (o/p) into COOH (meta). The order decides the pattern.")], 2,
         "Toluene has to end up as 3-nitrobenzoic acid, using the same two steps.",
         "This time you want meta, so oxidise first. KMnO4 turns CH3 into COOH, a meta director, and nitration then goes meta to it."),
    ]
    # 30 Nov (UNIT-3-PLAN, the split): the two flip routes play in u3-seq-flip now.
    for id, tname, tsmi, opts, level, prompt, expl in cases:
        good = [o for o, _, steps, _ in opts if steps is not None and route_gives(tol, steps, tsmi)]
        derived = good[0] if len(good) == 1 else None
        if tname not in prompt or "oluene" not in prompt:
            fail(f"{id}: the prompt must name the target {tname} and the start, toluene")
        mcq("u3-seq-flip", id, prompt,
            [(o, t, w) for o, t, _, w in opts], derived, opts[0][0],
            expl,
            prov("routes run through Rules 2 and 4 step by step (benzylic oxidation interleaved from u3-benzylic-ox)", sec),
            structure(tsmi, tname, f"target: {tname}"), level=level, concepts=concepts)

    # FC on a deactivated ring: order
    target = "CC(=O)c1cccc([N+](=O)[O-])c1"
    good_an = route_gives(bz, ["acylate", "nitrate"], target)
    bad_na = route_gives(bz, ["nitrate", "acylate"], target)
    derived = "an" if good_an and not bad_na else None
    mcq(node, "u3-seq-acyl-first", "Choose the order of steps that makes 1-(3-nitrophenyl)ethan-1-one from benzene.",
        [("an", "Acylate, then nitrate", "The acetyl group goes on while the ring is still reactive. It then directs the nitro group meta."),
         ("na", "Nitrate, then acylate", "Nitrobenzene is too deactivated for Friedel-Crafts. The acylation step would fail."),
         ("either", "Either order works", "Both groups are meta directors, but only one order lets the Friedel-Crafts step happen at all.")],
        derived, "an",
        "Acylate first and nitrate second, because Friedel-Crafts fails once NO2 is on the ring. Do the Friedel-Crafts step before any strong withdrawer goes on.",
        prov("routes run through Rules 2 and 4 with the Friedel-Crafts failure rule", sec, "Friedel-Crafts fails on a ring carrying a withdrawer"),
        structure(target, "1-(3-nitrophenyl)ethan-1-one", "target: 1-(3-nitrophenyl)ethan-1-one"), level=2,
        concepts=concepts, convention="Friedel-Crafts fails on a ring carrying a withdrawer")


# ---------------------------------------------------------------------------
# u3-hetero-eas (side quest, new 30 Nov): where pyrrole and pyridine react
# ---------------------------------------------------------------------------

OS24 = ("Site rule checked against OpenStax Organic Chemistry 24.9 Heterocyclic Amines (CC BY-NC-SA), read 30 Nov 2026: "
        "pyrrole substitutes at C2 because that cation has three resonance forms against two for C3, and pyridine reacts "
        "with difficulty and gives the 3-substituted product")


def prov_het(what: str) -> str:
    return f"{SCRIPT}: {what}. {os16('16.4')}. {OS24}."


def node_hetero_eas() -> None:
    node = "u3-hetero-eas"
    concepts = ("resonance_delocalisation",)
    pyrrole, pyridine = "c1cc[nH]c1", "c1ccncc1"
    walk = {(ring, pos): ring_n_sigma_forms(smi, ring_c_at(smi, pos))
            for ring, smi in (("pyrrole", pyrrole), ("pyridine", pyridine)) for pos in ((2, 3) if ring == "pyrrole" else (2, 3, 4))}
    words = {2: "Two forms", 3: "Three forms", 4: "Four forms"}
    numbering = "C2 is the carbon next to N, and C3 is the one after it."

    c3 = walk[("pyrrole", 3)]
    mcq(node, "u3-het-count-c3", "An electrophile attacks pyrrole at C3. Count the forms of the cation.",
        [("2", words[2], "The + starts on C2. It cannot walk on past N, so one carbon form is all it gets. N's lone pair then gives one more, with the + on N."),
         ("3", words[3], "That is the count for attack at C2, where the + can walk along a C=C first. From C3 the + only reaches C2 and then N."),
         ("4", words[4], "Only one form puts the + on N, and only one carbon can hold it. Draw each form and count them.")],
        str(c3["total"]), "2",
        "Attack at C3 puts the + on C2. From there it can only move onto N, using N's lone pair. So the cation has two forms.",
        prov_het(f"ring-N walk on pyrrole attacked at C3: {c3['total']} forms"),
        structure(pyrrole, "pyrrole", "pyrrole, attack at C3", marks=[ring_c_at(pyrrole, 3)]),
        brief=numbering, level=1, concepts=concepts)

    c2 = walk[("pyrrole", 2)]
    derived = "octet" if c2["n_octet"] == 1 and c2["n_sextet"] == 0 else None
    mcq(node, "u3-het-n-form", "Pyrrole attacked at C2 has one form with the + on N. Pick what makes it good.",
        [("octet", "Every atom has a full octet", "N shares its lone pair with the next carbon and makes C=N+. N then has four bonds and no atom is short of electrons."),
         ("sextet", "N carries the + with six electrons", "That would be a poor form. Here N gives its lone pair to a new C=N bond, so it keeps eight electrons."),
         ("neutral", "N has no charge in it", "N does carry the + in this form. It gave a lone pair to make a new bond, which leaves it with four bonds.")],
        derived, "octet",
        "In pyrrole the N has a lone pair it can share. When the + sits beside it, N makes a C=N+ bond, and every atom in that form has an octet.",
        prov_het(f"ring-N walk on pyrrole attacked at C2: {c2['n_octet']} N form with an octet"),
        structure(pyrrole, "pyrrole", "pyrrole, attack at C2", marks=[ring_c_at(pyrrole, 2)]),
        brief=numbering, level=1, concepts=concepts)

    p4 = walk[("pyridine", 4)]
    derived = "sextet" if p4["n_sextet"] == 1 else None
    mcq(node, "u3-het-pyr-bad", "An electrophile attacks pyridine at C4. Find the form that hurts.",
        [("sextet", "The + on N, with six electrons", "Pyridine's N is already in a C=N bond and its lone pair points out of the ring. A + on that N leaves it with only six electrons."),
         ("sp3", "The + on the sp3 carbon", "The sp3 carbon never carries the +, since it has no p orbital to hold it."),
         ("none", "No form hurts", "One of the three forms puts the + on N short of an octet, and that one is bad.")],
        derived, "sextet",
        "Attack at C4 (or C2) walks the + onto N. Pyridine's N has no spare pair to give the ring, so that form leaves N with six electrons, the worst place for the +.",
        prov_het(f"ring-N walk on pyridine attacked at C4: {p4['n_sextet']} form with a sextet on N"),
        structure(pyridine, "pyridine", "pyridine, attack at C4", marks=[ring_c_at(pyridine, 4)]),
        brief="C4 is the carbon across the ring from N.", level=1, concepts=concepts)

    derived = "three" if c2["total"] == 3 and c3["total"] == 2 else None
    mcq(node, "u3-het-why-site", "Pyrrole reacts at C2 rather than C3. Pick the reason.",
        [("three", "C2 attack spreads the + over three atoms", "From C2 the + walks to C3, then C5, then onto N. From C3 it only reaches C2 and N. More forms make a steadier cation."),
         ("near", "C2 is closer to the N-H", "Distance is not the reason. It is how many places the + can go."),
         ("sextet", "C3 attack puts the + on N with six electrons", "Pyrrole's N always keeps an octet when it holds the +. Both attacks get one good N form.")],
        derived, "three",
        "Attack at C2 gives a cation with three forms, while C3 gives two. More forms make a more stable cation, so attack at C2 is faster, the same comparison you used on benzene.",
        prov_het(f"ring-N walk on pyrrole: C2 {c2['total']} forms, C3 {c3['total']}"),
        structure(pyrrole, "pyrrole"), brief=numbering, level=2, concepts=concepts)

    p2, p3 = walk[("pyridine", 2)], walk[("pyridine", 3)]
    derived = "off" if p3["n_sextet"] == 0 and p2["n_sextet"] >= 1 and p4["n_sextet"] >= 1 else None
    mcq(node, "u3-het-pyridine", "Pyridine reacts with an electrophile at C3. Pick the reason.",
        [("off", "Only C3 attack keeps the + off N", "Attack at C2 or C4 walks the + onto N, where it has six electrons. From C3 the + only visits carbons."),
         ("more", "C3 attack gives more forms", "Every attack on pyridine gives three forms. What differs is whether one of them puts the + on N."),
         ("pair", "N's lone pair joins C3's cation", "Pyridine's lone pair sits in the plane, outside the pi system, so it cannot share the +.")],
        derived, "off",
        "The method is the one from benzene: draw each attack's forms and compare. Only C3 attack keeps the + off pyridine's N, so C3 is the least bad site.",
        prov_het(f"ring-N walk on pyridine: forms with a sextet on N at C2 {p2['n_sextet']}, C3 {p3['n_sextet']}, C4 {p4['n_sextet']}"),
        structure(pyridine, "pyridine"), brief="C2 sits next to N, C3 one further, C4 across the ring.", level=2, concepts=concepts)

    def card(w: dict) -> str:
        if w["n_sextet"]:
            on_n = "N+ with six electrons"
        elif w["n_octet"]:
            on_n = "N+ with an octet"
        else:
            on_n = "none on N"
        return f"{words[w['total']]}, {on_n}"

    pairs = []
    for pid, left, key, why in (
        ("r2", "Pyrrole, attack at C2", ("pyrrole", 2), "The + walks C3, then C5, then N's lone pair gives a C=N+ form. Three forms, the best site."),
        ("r3", "Pyrrole, attack at C3", ("pyrrole", 3), "The + reaches C2, then N's lone pair gives one more form. Only two forms."),
        ("p3", "Pyridine, attack at C3", ("pyridine", 3), "The + visits three carbons and never N, which is why C3 is pyridine's site."),
        ("p4", "Pyridine, attack at C4", ("pyridine", 4), "One of the three forms parks the + on N with six electrons, a bad form."),
    ):
        right = card(walk[key])
        smi = pyrrole if key[0] == "pyrrole" else pyridine
        check_name(smi, key[0], f"u3-het-match left {pid}")
        pairs.append((pid, left, right, why, right, figure(smi, marks=[ring_c_at(smi, key[1])])))
    match(node, "u3-het-match", "Match each attack to the forms its cation has.",
          "Walk the + along the double bonds, then check N.", pairs,
          "Count the forms and check N in each one. Pyrrole's N helps hold the + with an octet, and pyridine's N can only hold it with six electrons. That picks C2 for pyrrole and C3 for pyridine.",
          prov_het("ring-N walk on each attack"), concepts)


# ---------------------------------------------------------------------------
# u3-gk (side quest, pool new 30 Nov): Gattermann-Koch formylation
# ---------------------------------------------------------------------------

GK_CONV = ("Gattermann-Koch: CO, HCl, AlCl₃/CuCl put CHO on the ring. Source: COURSE-OUTLINE-ORGO2 names formylation "
           "a named extra, and Chad's Prep ch. 18.1 lists the reaction (both as cited in UNIT-3-PLAN, Stage B)")


def node_gk() -> None:
    node = "u3-gk"
    sec = "16.3"
    concepts = ("ewg_edg_rubric",)
    reag = "CO, HCl, AlCl₃, CuCl"
    bz = S("benzene")

    opts = {"cho": attach(bz, ring_sites(bz)[0], E_FRAG["CHO"]), "ac": S("acetophenone"), "acid": S("benzoic")}
    mcq(node, "u3-gk-meet", "Benzene meets CO and HCl with AlCl₃ and CuCl. Pick the product.",
        [("cho", "Benzaldehyde", "These reagents put a CHO group on the ring in place of one H. That is a formylation."),
         ("ac", "Acetophenone", "That needs an acyl chloride with two carbons, CH3COCl. CO brings one carbon."),
         ("acid", "Benzoic acid", "The new group has C=O and H, not C=O and OH. It is an aldehyde.")],
        key_in(opts, eas_major(bz, "CHO")), "cho",
        "Gattermann-Koch formylation puts CHO on the ring. It is the acylation you know, with the smallest acyl group, H-C=O.",
        prov("Rule 2 with the CHO fragment on benzene", sec, GK_CONV),
        structure(bz, N("benzene"), f"benzene + {reag}"),
        tiles={"cho": named(opts["cho"], N("benzaldehyde")), "ac": named(opts["ac"], N("acetophenone")), "acid": named(opts["acid"], N("benzoic"))},
        level=0, concepts=concepts, convention=GK_CONV)

    added = sum(1 for a in mol(opts["cho"]).GetAtoms() if a.GetSymbol() == "C") - sum(1 for a in mol(bz).GetAtoms() if a.GetSymbol() == "C")
    word = {1: "one", 2: "two"}.get(added)
    mcq(node, "u3-gk-carbon", "Count the carbons Gattermann-Koch adds to the ring.",
        [("one", "One carbon", "CO brings one carbon, and it ends up as the C of CHO."),
         ("two", "Two carbons", "Two carbons would be an acetyl group, from CH3COCl. CO has only one."),
         ("none", "No carbons", "The product carries a new CHO group, so one carbon is added.")],
        word, "one",
        "Formylation adds one carbon, the C of the CHO. Counting carbons tells you which reagent a route needs.",
        prov(f"RDKit carbon count, benzaldehyde minus benzene: {added}", sec, GK_CONV),
        structure(opts["cho"], N("benzaldehyde")), level=1, concepts=concepts, convention=GK_CONV)

    tol = S("toluene")
    m = mol(tol)
    r = substituents(tol)[0][0]
    para = [s for s in ring_sites(tol) if relation(m, r, s) == "para"][0]
    meta = [s for s in ring_sites(tol) if relation(m, r, s) == "meta"][0]
    opts = {"para": attach(tol, para, E_FRAG["CHO"]), "meta": attach(tol, meta, E_FRAG["CHO"]), "ac": canon("CC(=O)c1ccc(C)cc1")}
    mcq(node, "u3-gk-toluene", "Toluene is formylated with CO, HCl, AlCl₃ and CuCl. Pick a main product.",
        [("para", "4-Methylbenzaldehyde", "CH3 is an o/p director, so the CHO goes para (or ortho) to it."),
         ("meta", "3-Methylbenzaldehyde", "Meta to CH3 is the minor site. CH3 directs ortho and para."),
         ("ac", "1-(4-Methylphenyl)ethan-1-one", "That has an acetyl group, two carbons. CO adds one carbon as CHO.")],
        key_in(opts, eas_major(tol, "CHO")), "para",
        "The ring's group still decides the position. CH3 is an o/p director, so the CHO lands ortho or para to it.",
        prov("Rules 1 and 2 on toluene with the CHO fragment", sec, GK_CONV),
        structure(tol, N("toluene"), f"toluene + {reag}"),
        tiles={"para": named(opts["para"], "4-methylbenzaldehyde"), "meta": named(opts["meta"], "3-methylbenzaldehyde"),
               "ac": named(opts["ac"], "1-(4-methylphenyl)ethan-1-one")},
        level=1, concepts=concepts, convention=GK_CONV)

    bald = S("benzaldehyde")
    m = mol(bald)
    r = substituents(bald)[0][0]
    sites = {rel: [s for s in ring_sites(bald) if relation(m, r, s) == rel][0] for rel in ("ortho", "meta", "para")}
    opts = {rel: attach(bald, s, E_FRAG["NO2"]) for rel, s in sites.items()}
    mcq(node, "u3-gk-next", "Benzaldehyde is nitrated next. Pick the main product.",
        [("meta", "3-Nitrobenzaldehyde", "CHO has a C=O on its first carbon, so it is a meta director. The NO2 goes meta."),
         ("para", "4-Nitrobenzaldehyde", "Para attack would put the + on the carbon holding CHO, beside its electron-poor C=O."),
         ("ortho", "2-Nitrobenzaldehyde", "Ortho attack has the same bad form as para. CHO sends the next group meta.")],
        key_in(opts, eas_major(bald, "NO2")), "meta",
        "Once CHO is on, the ring has a withdrawer. CHO is a meta director, so the next group goes meta to it.",
        prov("Rules 1 and 2 on benzaldehyde", "16.4"),
        structure(bald, N("benzaldehyde"), "benzaldehyde + HNO₃, H₂SO₄"),
        tiles={"meta": named(opts["meta"], "3-nitrobenzaldehyde"), "para": named(opts["para"], "4-nitrobenzaldehyde"),
               "ortho": named(opts["ortho"], "2-nitrobenzaldehyde")},
        level=1, concepts=concepts)

    group = [("c[CX3H1]=O", "CHO"), ("c[CX3](=O)[CH3]", "COCH₃"), ("c[N+](=O)[O-]", "NO₂"), ("cS(=O)(=O)[OH]", "SO₃H")]

    def what_group(prod: str) -> str | None:
        hits = [label for smarts, label in group if mol(prod).HasSubstructMatch(Chem.MolFromSmarts(smarts))]
        return f"puts {hits[0]} on the ring" if len(hits) == 1 else None

    pairs = []
    for pid, left, e, why in (
        ("gk", "CO, HCl, AlCl₃, CuCl", "CHO", "CO brings one carbon, and the ring ends up with CHO, an aldehyde."),
        ("ac", "CH₃COCl, AlCl₃", "Ac", "The acyl chloride gives an acylium ion with two carbons, so COCH3 goes on."),
        ("no", "HNO₃, H₂SO₄", "NO2", "The acid mixture makes NO2+, so a nitro group goes on."),
        ("so", "SO₃, H₂SO₄", "SO3H", "SO3 is the electrophile, so SO3H goes on."),
    ):
        right = what_group(eas_major(bz, e)[0])
        pairs.append((pid, left, right or "", why, right))
    match(node, "u3-gk-match", "Match each set of reagents to the group it puts on benzene.",
          "Count the carbons each reagent brings.", pairs,
          "Every reagent set makes one electrophile, and the ring swaps one H for it. CO with HCl gives CHO, the one-carbon acyl group.",
          prov("Rule 2 on benzene with each fragment, the group read back by substructure", sec, GK_CONV), concepts)

    # 1,4-Dimethylbenzene was the first choice; the model refuses two identical para groups
    # ("leading groups disagree", the gap the plan's RDKit table records), so 4-bromotoluene it is
    # (Br, not Cl, because the drawing keypad has a Br key and no Cl key).
    clt = "Cc1ccc(Br)cc1"
    ans = only_one(eas_major(clt, "CHO"), "u3-gk-draw")
    mm = mol(clt)
    subs = {k: r for r, _, k in substituents(clt)}
    o_cl = [s for s in ring_sites(clt) if relation(mm, subs["halogen"], s) == "ortho"][0]
    draw(node, "u3-gk-draw", "Formylate 4-bromotoluene with CO, HCl, AlCl₃, CuCl. Draw the product.",
         "Two groups are on the ring. Find the one in the faster tier first.",
         structure(clt, "1-bromo-4-methylbenzene", f"4-bromotoluene + {reag}"),
         ans, "5-bromo-2-methylbenzaldehyde",
         "CH3 is in a faster tier than Br, so it decides. Its para seat is taken, so the CHO goes ortho to the CH3.",
         "Compare the two groups' tiers, then put one CHO in place of one ring H.",
         "The CH3 outranks the Br, so the CHO lands ortho to the CH3, which is meta to the Br. One product forms.",
         prov("Rules 1 and 2 on 4-bromotoluene with the CHO fragment", sec, GK_CONV),
         [("br", attach(clt, o_cl, E_FRAG["CHO"]), "CHO ortho to the Br", "Br is in a slower tier than CH3. The CH3 decides, so the CHO goes ortho to it."),
          ("acetyl", attach(clt, [s for s in ring_sites(clt) if relation(mm, subs["alkyl"], s) == "ortho"][0], E_FRAG["Ac"]), "the acetyl product",
           "That group has two carbons. CO adds one, so the new group is CHO.")],
         concepts=concepts)


# ---------------------------------------------------------------------------
# u3-seq-flip (new, 30 Nov): using a flip on purpose
# ---------------------------------------------------------------------------

FLIPS = {
    "kmno4": ("KMnO₄ on toluene", "toluene", benzylic_oxidation),
    "sn": ("Sn, HCl on nitrobenzene", "nitrobenzene", reduce_nitro),
    "zn": ("Zn(Hg), HCl on acetophenone", "acetophenone", aldehyde_or_ketone_to_ch2),
}


def node_seq_flip() -> None:
    node = "u3-seq-flip"
    sec = "16.11"
    concepts = ("ewg_edg_rubric",)

    # Which step turns an o/p director into a meta director: class before and after each edit.
    turned = [k for k, (_, key, op) in FLIPS.items() if DIRECTS[one_class(S(key))] == "op" and DIRECTS[one_class(op(S(key)))] == "m"]
    derived = turned[0] if len(turned) == 1 else None
    mcq(node, "u3-flip-which", "One of these steps turns an o/p director into a meta director. Pick it.",
        [("kmno4", FLIPS["kmno4"][0], "CH3 is an alkyl group, an o/p director. KMnO4 makes it COOH, whose first carbon carries a C=O, so it now sends groups meta."),
         ("sn", FLIPS["sn"][0], "This one flips the other way. NO2 sends groups meta, and the NH2 it becomes has a lone pair, so it sends them o/p."),
         ("zn", FLIPS["zn"][0], "This also flips the other way. The ketone sends groups meta, and the ethyl group left behind is an o/p alkyl.")],
        derived, "kmno4",
        "Oxidation and reduction change the first atom on the ring, and with it the class. KMnO4 turns o/p CH3 into meta COOH. The two reductions turn meta groups into o/p ones.",
        prov("Rule 1 on each structure before and after its Rule 4 edit", sec),
        structure(S("toluene"), N("toluene"), "toluene"), level=1, concepts=concepts)

    # Say-why mix-up 1 (plan): "a group's directing class is fixed once it is on the ring".
    eb = S("ethylbenzene")
    major = eas_major(eb, "Br")
    m = mol(eb)
    r = substituents(eb)[0][0]
    para = [s for s in ring_sites(eb) if relation(m, r, s) == "para"][0]
    meta = [s for s in ring_sites(eb) if relation(m, r, s) == "meta"][0]
    opts = {"para": attach(eb, para, "Br"), "meta": attach(eb, meta, "Br"), "ketone": canon("CC(=O)c1cccc(Br)c1")}
    mcq(node, "u3-flip-slip-fixed", "Acetophenone was reduced to ethylbenzene. Brominate it once and pick a main product.",
        [("para", "Br para to the ethyl group", "Once the C=O is gone, the group is a plain alkyl, an o/p director. Para is one of its main sites."),
         ("meta", "Br meta to the ethyl group", "Meta was the ketone's site. The class is not fixed: the first carbon lost its C=O, so the group now sends Br o/p."),
         ("ketone", "3-Bromoacetophenone", "That keeps the C=O, which the reduction already removed. Start from ethylbenzene.")],
        key_in(opts, major), "para",
        "A group's class is not fixed once it is on the ring. Reduction removed the C=O, so the first carbon is now a plain alkyl carbon and the next group goes o/p.",
        prov("Rule 4 (C=O to CH2) then Rules 1 and 2 on ethylbenzene", sec),
        structure(eb, N("ethylbenzene"), "ethylbenzene + Br₂, FeBr₃"),
        tiles={"para": named(opts["para"], "1-bromo-4-ethylbenzene"), "meta": named(opts["meta"], "1-bromo-3-ethylbenzene"),
               "ketone": named(opts["ketone"], "1-(3-bromophenyl)ethan-1-one")},
        level=1, concepts=concepts)

    # Say-why mix-up 2 (plan): "oxidise CH3 first, because COOH is the group the target has".
    tol = S("toluene")
    tname, tsmi = "4-bromobenzoic acid", "O=C(O)c1ccc(Br)cc1"
    routes = {"bo": ["brominate", "oxidise"], "ob": ["oxidise", "brominate"]}
    good = [k for k, st in routes.items() if route_gives(tol, st, tsmi)]
    derived = good[0] if len(good) == 1 else None
    mcq(node, "u3-flip-slip-oxfirst", "Toluene has to become 4-bromobenzoic acid. Pick the order.",
        [("bo", "Brominate, then KMnO₄", "CH3 sends Br para while it is still CH3. Then KMnO4 turns it into the COOH the target needs."),
         ("ob", "KMnO₄, then brominate", "The target does carry COOH, but COOH sends Br meta. Oxidise last, after CH3 has done the steering."),
         ("either", "Either order works", "The group on the ring during bromination decides where Br goes. CH3 and COOH point to different carbons.")],
        derived, "bo",
        "Direct while the group still points the right way. CH3 sends Br para, so brominate first, then oxidise CH3 to COOH. Oxidising first would send the Br meta.",
        prov("routes run through Rules 2 and 4 step by step", sec),
        structure(tsmi, tname, f"target: {tname}"), level=2, concepts=concepts)

    # Produce (plan: u3-flip-draw-mcba, KMnO4 then Cl2). Br in place of Cl, because the drawing
    # keypad has a Br key and no Cl key; the id keeps the plan's name.
    acid = benzylic_oxidation(tol)
    ans = only_one(eas_major(acid, "Br"), "u3-flip-draw-mcba")
    para_miss = canon("O=C(O)c1ccc(Br)cc1")
    if not route_gives(tol, ["brominate", "oxidise"], para_miss):
        fail("u3-flip-draw-mcba: the reverse order does not give the para acid the miss names")
    draw(node, "u3-flip-draw-mcba", "Toluene: (1) KMnO₄, heat, (2) Br₂, FeBr₃. Draw the product.",
         "Ask what the group is when the Br goes on.",
         structure(tol, N("toluene"), "toluene: 1) KMnO₄, heat 2) Br₂, FeBr₃"),
         ans, "3-bromobenzoic acid",
         "KMnO4 turns CH3 into COOH first. COOH is a meta director, so the Br goes meta to it.",
         "Check the group on the ring at step 2. It is COOH by then.",
         "The oxidation comes first, so the bromine meets COOH, a meta director, and goes meta. Brominating first would have given the para acid instead.",
         prov("Rule 4 (benzylic oxidation) then Rules 1 and 2 on benzoic acid", sec),
         [("para", para_miss, "4-bromobenzoic acid", "That is the product of the other order. Here KMnO4 runs first, so the Br meets COOH, not CH3.")],
         concepts=concepts)


# ---------------------------------------------------------------------------
# u3-synthesis (new, 30 Nov): build the route
# ---------------------------------------------------------------------------

STEP.update({
    "chlorinate": lambda s: eas_major(s, "Cl"),
    "acylate_et": lambda s: eas_major(s, "EtCO"),
    "acylate_pr": lambda s: eas_major(s, "PrCO"),
    "alkylate_pr": lambda s: [fc_alkylation(s, "CCCCl")],
    "alkylate_bu": lambda s: [fc_alkylation(s, "CCCCCl")],
    "reduce_co": lambda s: [aldehyde_or_ketone_to_ch2(s)],
})


def node_synthesis() -> None:
    node = "u3-synthesis"
    sec = "16.11"
    concepts = ("ewg_edg_rubric",)
    bz = S("benzene")

    # Idea 1 and the plan's u3-syn-butyl: a straight chain needs acylate, then reduce.
    target = S("butylbenzene")
    acyl_ok = route_gives(bz, ["acylate_pr", "reduce_co"], target)
    alk_ok = route_gives(bz, ["alkylate_bu"], target)
    derived = "acyl" if acyl_ok and not alk_ok else None
    sec_bu = fc_alkylation(bz, "CCCCCl")
    mcq(node, "u3-syn-butyl", "Benzene has to become butylbenzene. Pick the first step of the route.",
        [("acyl", "CH₃CH₂CH₂COCl, AlCl₃", "The acylium ion cannot shift, so the four carbons go on straight. Zn(Hg) and HCl then turn the C=O into CH2."),
         ("alkyl", "CH₃CH₂CH₂CH₂Cl, AlCl₃", "Its primary cation shifts to secondary before the ring bonds, so the chain arrives branched, not straight."),
         ("zn", "Zn(Hg), HCl", "There is no C=O on benzene to reduce yet. The chain has to go on first.")],
        derived, "acyl",
        "A straight chain needs acylate, then reduce. The acyl group cannot rearrange on the way in, and the C=O is then taken down to CH2. Direct alkylation gives the branched chain.",
        prov(f"routes through Rule 4: acylate then C=O to CH2 gives butylbenzene; direct alkylation gives {sec_bu}", "16.3"),
        structure(target, N("butylbenzene"), "target: butylbenzene"), level=1, concepts=concepts)

    # Say-why mix-up 1 (plan): the exam's synthesis page wants reagents and products, no mechanism.
    conv = "the course exam's synthesis questions ask for the reagents and product of each step, with no mechanism (COURSE-OUTLINE-ORGO2 section 6)"
    mcq(node, "u3-syn-exam-rule", "On the exam, a synthesis asks for one thing at each step. Pick it.",
        [("reagents", "The reagents and the product", "Each step needs what you add and what it makes. That is how the grader follows your route."),
         ("arrows", "The full curved arrow mechanism", "Mechanisms have their own exam questions. A synthesis wants the reagents and the product of each step."),
         ("final", "Only the final product", "The grader needs every step, so a wrong turn shows up where it happens.")],
        "reagents", "reagents",
        "A synthesis answer lists the reagents and the product of each step. It does not need the mechanism, and it does need every step, not only the end.",
        prov("an authored exam convention, not chemistry", sec, conv),
        structure(S("butylbenzene"), N("butylbenzene"), "target: butylbenzene"), level=1, concepts=concepts, convention=conv)

    # The plan's u3-syn-propylaniline, as a route choice: four steps from benzene.
    tname, tsmi = "4-propylaniline", "CCCc1ccc(N)cc1"
    routes = {
        "rn": ["acylate_et", "reduce_co", "nitrate", "reduce"],
        "nr": ["acylate_et", "nitrate", "reduce_co", "reduce"],
        "alk": ["alkylate_pr", "nitrate", "reduce"],
    }
    good = [k for k, st in routes.items() if route_gives(bz, st, tsmi)]
    derived = good[0] if len(good) == 1 else None
    mcq(node, "u3-syn-propylaniline", "Benzene has to become 4-propylaniline. Pick the route.",
        [("rn", "Acylate, reduce C=O, nitrate, reduce NO₂", "The C=O becomes CH2 before nitration, so an o/p alkyl group steers the NO2 para. Reducing NO2 last gives the amine."),
         ("nr", "Acylate, nitrate, reduce C=O, reduce NO₂", "Nitrating while the ketone is on sends the NO2 meta, so the amine ends up meta to the chain."),
         ("alk", "CH₃CH₂CH₂Cl and AlCl₃, nitrate, reduce NO₂", "The primary cation shifts, so the ring gets an isopropyl group, not a propyl chain.")],
        derived, "rn",
        "Put the chain on by acylation, then take the C=O down to CH2 before nitrating. The alkyl group then sends NO2 para, and reducing NO2 last gives 4-propylaniline.",
        prov("routes run through Rules 2 and 4 step by step, Friedel-Crafts with one shift", sec),
        structure(tsmi, tname, f"target: {tname}"), level=2, concepts=concepts)

    # The plan's why item: why reduce the ketone before nitrating.
    k_before, k_after = one_class(S("propiophenone")), one_class(S("propylbenzene"))
    derived = "class" if DIRECTS[k_before] == "m" and DIRECTS[k_after] == "op" else None
    mcq(node, "u3-syn-why-reduce-first", "On the way to 4-propylaniline, the C=O is reduced before nitrating. Explain why.",
        [("class", "The ketone would send NO₂ meta", "A C=O on the first carbon makes a meta director. Once it is CH2, the chain is an o/p alkyl, and para is one of its sites."),
         ("needs", "Nitration needs a plain alkyl ring to work", "Nitration also runs on rings with a C=O, as with methyl benzoate. The reason is where the NO2 lands."),
         ("twice", "It stops a second chain going on", "Acylation already stops at one. The order is about where the NO2 lands.")],
        derived, "class",
        "Reduce first because the class changes with the first atom. The ketone is a meta director, and the CH2 chain left after reduction is an o/p director, which puts the NO2 para.",
        prov(f"Rule 1: 1-phenylpropan-1-one {k_before} ({DIRECTS[k_before]}), propylbenzene {k_after} ({DIRECTS[k_after]})", sec),
        pair(named(S("propiophenone"), N("propiophenone"), "1-phenylpropan-1-one"), named(S("propylbenzene"), N("propylbenzene"))),
        level=2, concepts=concepts)

    # Say-why mix-up 2 (plan): "any route that reaches the formula is right". Both orders give one formula.
    tname, tsmi = "1-chloro-4-nitrobenzene", "Clc1ccc([N+](=O)[O-])cc1"
    routes = {"cn": ["chlorinate", "nitrate"], "nc": ["nitrate", "chlorinate"]}
    made = {k: [p for p in [tsmi] if route_gives(bz, st, p)] for k, st in routes.items()}
    other = only_one(eas_major(only_one(eas_major(bz, "NO2"), "u3-syn-isomer step 1"), "Cl"), "u3-syn-isomer")
    same_formula = formula(other) == formula(tsmi)
    good = [k for k in routes if made[k]]
    derived = good[0] if len(good) == 1 and same_formula else None
    mcq(node, "u3-syn-isomer", f"Both orders give {formula(tsmi)}. Pick the one that makes {tname}.",
        [("cn", "Chlorinate, then nitrate", "Cl goes on first and sends the NO2 o/p, so para is one of the main products."),
         ("nc", "Nitrate, then chlorinate", "That reaches the same formula, but NO2 sends the Cl meta. It makes the 1,3 isomer, a different compound."),
         ("either", "Either order works", "The formula matches either way, but the isomer does not. The first group decides o, m or p.")],
        derived, "cn",
        "Matching the formula is not enough, because the isomer must match too. The first group decides where the second lands, so the o/p director Cl goes on first for the para target.",
        prov(f"routes run through Rules 1 and 2; both products {formula(tsmi)} by RDKit", sec),
        structure(tsmi, tname, f"target: {tname}"), level=2, concepts=concepts)

    # The plan's u3-syn-chloronitro asks for a Cl, and the drawing keypad has no Cl key, so the
    # chloro-nitro pair is asked as the MCQ above and the drawing is acylate, then brominate
    # (the plan's u3-sequencing worked example route, cut to its first two steps).
    ketone1 = only_one(eas_major(bz, "Ac"), "u3-syn-draw-acylbromo step 1")
    ans = only_one(eas_major(ketone1, "Br"), "u3-syn-draw-acylbromo")
    para = canon("CC(=O)c1ccc(Br)cc1")
    if not route_gives(bz, ["brominate", "acylate"], para):
        fail("u3-syn-draw-acylbromo: the reverse order does not give the para miss")
    draw(node, "u3-syn-draw-acylbromo", "Benzene: (1) CH₃COCl, AlCl₃, (2) Br₂, FeBr₃. Draw the product.",
         "The first group decides where the second one lands.",
         structure(bz, N("benzene"), "benzene: 1) CH₃COCl, AlCl₃ 2) Br₂, FeBr₃"),
         ans, "1-(3-bromophenyl)ethan-1-one",
         "The acetyl group goes on first, and its C=O makes it a meta director, so the Br lands meta to it.",
         "Look at which group is on the ring when Br₂ arrives.",
         "Acylation comes first, so the bromine meets a meta director and goes meta. The other order gives the para isomer, which has the same formula but is a different compound.",
         prov("Rules 1 and 2, step by step", sec),
         [("para", para, "1-(4-bromophenyl)ethan-1-one", "That is the other order's product. Here the ketone is on first, and it sends the Br meta.")],
         level=2, concepts=concepts)

    # The plan's produce item on idea 1: acylate, then reduce, drawn.
    pent = canon("CCCCCc1ccccc1")
    ketone = only_one(eas_major(bz, "BuCO"), "u3-syn-draw-pentyl step 1")
    ans = aldehyde_or_ketone_to_ch2(ketone)
    if canon(ans) != pent:
        fail("u3-syn-draw-pentyl: acylate then reduce does not give pentylbenzene")
    branched = fc_alkylation(bz, "CCCCCCl")
    draw(node, "u3-syn-draw-pentyl", "Benzene: (1) CH₃(CH₂)₃COCl, AlCl₃, (2) Zn(Hg), HCl. Draw the product.",
         "Follow the five carbons through both steps.",
         structure(bz, N("benzene"), "benzene: 1) CH₃(CH₂)₃COCl, AlCl₃ 2) Zn(Hg), HCl"),
         ans, "pentylbenzene",
         "The acylium ion cannot shift, so the five-carbon chain goes on straight. Zn(Hg) and HCl then turn its C=O into CH2.",
         "Keep the chain straight, and check that no C=O is left.",
         "Acylate, then reduce. The acyl group goes on unrearranged and stops at one, and Clemmensen takes the C=O down to CH2, which leaves a straight pentyl chain.",
         prov("Rule 4: acylation, then C=O to CH2; the branched miss is Friedel-Crafts alkylation with one shift", "16.3"),
         [("branched", branched, "the branched chain", "That chain is branched. It is what direct alkylation gives, since its cation shifts. Acylation keeps the chain straight."),
          ("ketone", ketone, "the ketone after step 1", "That is the product of step 1. Zn(Hg) and HCl still have to turn the C=O into CH2.")],
         concepts=concepts)


# ---------------------------------------------------------------------------
# u3-fc-alkyl (branch)
# ---------------------------------------------------------------------------

def node_fc_alkyl() -> None:
    node = "u3-fc-alkyl"
    sec = "16.3"
    concepts = ("carbocation_rearrangement",)
    bz = S("benzene")
    cases = [
        ("u3-alk-meet", "2-chloro-2-methylpropane", "CC(C)(C)Cl",
         {"t": ("tert-butylbenzene", "The tert-butyl cation is already tertiary, so it has nowhere better to shift. It bonds to the ring as is."),
          "iso": ("isobutylbenzene", "That would need a tertiary cation to become primary. Cations only shift toward more substituted carbons."),
          "none": ("benzene", "AlCl3 pulls off the chloride to make the cation. Benzene attacks it readily.")}, "t", 0,
         ("none", "tertiary"),
         "Find the main product when 2-chloro-2-methylpropane and AlCl₃ alkylate benzene.",
         "The tert-butyl cation is already tertiary, so it ends up {deg} {how}. Nothing more substituted is one shift away, and the ring bonds to that carbon."),
        ("u3-alk-propyl", "1-chloropropane", "CCCCl",
         {"iso": ("isopropylbenzene", "The primary cation takes a hydride from the next carbon and becomes secondary. The ring then bonds at the middle carbon."),
          "n": ("propylbenzene", "That keeps the primary carbon. A hydride shift turns it into a secondary cation, so the rearranged product is the main one."),
          "none": ("benzene", "AlCl3 does activate 1-chloropropane. The trouble is what the cation does after it forms.")}, "iso", 1,
         ("hydride", "secondary"),
         "Benzene picks up a three-carbon group from 1-chloropropane and AlCl₃.",
         "The cation from 1-chloropropane ends up {deg} {how}, and the ring bonds to that carbon. It shifts because a secondary cation is more stable than a primary one, and the shift comes before the cation bonds."),
        ("u3-alk-isobutyl", "1-chloro-2-methylpropane", "CC(C)CCl",
         {"t": ("tert-butylbenzene", "The primary cation's neighbour carries an H. A hydride shift makes a tertiary cation, which is where the ring bonds."),
          "iso": ("isobutylbenzene", "That keeps the primary carbon. With a tertiary cation one hydride shift away, the cation shifts."),
          "sec": ("butan-2-ylbenzene", "A methyl shift would give this secondary cation. A hydride shift gives a tertiary one instead, which wins because it is more substituted.")}, "t", 1,
         ("hydride", "tertiary"),
         "Predict the main product of benzene, 1-chloro-2-methylpropane and AlCl₃.",
         "Its neighbour carries an H, so the primary cation from 1-chloro-2-methylpropane ends up {deg} {how}. The ring then bonds to that more substituted carbon."),
        ("u3-alk-neopentyl", "1-chloro-2,2-dimethylpropane", "CC(C)(C)CCl",
         {"tam": ("(2-methylbutan-2-yl)benzene", "The neighbouring carbon has no H, so a methyl shifts instead. That makes the cation tertiary, which is where the ring bonds."),
          "neo": ("(2,2-dimethylpropyl)benzene", "That keeps the primary carbon. A methyl shift gives a tertiary cation, so it happens first."),
          "t": ("tert-butylbenzene", "That product has lost a carbon, which a shift cannot do, because a shift moves a group and never removes one.")}, "tam", 2,
         ("methyl", "tertiary"),
         "Say what mostly forms from benzene, 1-chloro-2,2-dimethylpropane and AlCl₃.",
         "With no H on the next carbon, a methyl moves instead. The cation from 1-chloro-2,2-dimethylpropane still ends up {deg} {how}, so that is where the ring bonds."),
    ]
    for id, rname, rcl, names, correct, level, expect, prompt, expl in cases:
        out = fc_alkylation(bz, rcl)
        opts = {k: opsin_smiles(v[0]) for k, v in names.items()}
        _, shift, deg = fc_cation_carbon(rcl)
        # The words of each explanation were written for one shift and one cation; the model must agree.
        if (shift, deg) != expect:
            fail(f"{id}: the model gives a {shift} shift to a {deg} cation, the explanation was written for {expect}")
        if rname.lower() not in prompt.lower() or "AlCl₃" not in prompt:
            fail(f"{id}: the prompt must name {rname} and AlCl₃")
        how = "with no shift" if shift == "none" else "after a " + shift + " shift"
        mcq(node, id, prompt,
            [(k, v[0][0].upper() + v[0][1:], v[1]) for k, v in names.items()],
            key_eq(opts, out), correct,
            expl.format(deg=deg, how=how),
            prov(f"Rule 4 one-shift cation model: {shift} shift, {deg} cation", sec),
            structure(rcl, rname, f"{rname} + AlCl₃, with benzene"),
            tiles={k: named(opts[k], v[0]) for k, v in names.items()}, level=level, concepts=concepts,
            convention="the cation makes at most one 1,2 shift, toward a more substituted carbon")

    tol = S("toluene")
    derived = "poly" if TIER[one_class(tol)] < TIER["none"] else None
    mcq(node, "u3-alk-poly", "Methylating benzene with CH₃Cl and AlCl₃ runs into a problem.",
        [("poly", "The product alkylates again", "Toluene is more reactive than benzene, because CH3 activates the ring. It competes for the electrophile, picking up more methyl groups."),
         ("stop", "It stops cleanly at one group", "That is acylation, where the ketone product deactivates the ring. An alkyl group activates it instead."),
         ("meta", "The second group goes meta", "CH3 is an o/p director, so extra methyls go o/p. The mixture only grows.")],
        derived, "poly",
        "Because each alkyl group activates the ring, the product outcompetes benzene. This is polyalkylation, and acylation does not have the problem.",
        prov("Rule 1: the alkyl product is in a faster tier than benzene", sec),
        pair(named(S("benzene"), "benzene"), named(tol, "toluene")), concepts=("ewg_edg_rubric",))

    nb = S("nitrobenzene")
    derived = "none" if eas_fails(nb) else None
    # Drawn tiles, as u3-acyl-fails has for the acylation twin (audit 23 Oct, top-25 #21).
    m = mol(nb)
    r = substituents(nb)[0][0]
    meta = attach(nb, [s for s in ring_sites(nb) if relation(m, r, s) == "meta"][0], "C(C)C")
    para = attach(nb, [s for s in ring_sites(nb) if relation(m, r, s) == "para"][0], "C(C)C")
    mcq(node, "u3-alk-fails", "Nitrobenzene goes into a flask with 2-chloropropane and AlCl₃.",
        [("none", "No reaction, nitrobenzene comes back", "A nitro group makes the ring too electron poor for a Friedel-Crafts electrophile, so no reaction takes place."),
         ("meta", "The meta product", "Meta is where NO2 would send an electrophile, but this ring is too deactivated to react at all."),
         ("para", "The para product", "NO2 does not direct para. Besides, this ring does not react at all.")],
        derived, "none",
        "Friedel-Crafts fails on rings carrying a strong withdrawer such as NO2. The nitro group leaves the ring too electron poor to attack a Friedel-Crafts electrophile, so you get nitrobenzene back.",
        prov("Rule 1 withdrawer; Friedel-Crafts failure rule", sec, "Friedel-Crafts fails on a ring carrying a withdrawer"),
        structure(nb, N("nitrobenzene"), "nitrobenzene + 2-chloropropane, AlCl₃"),
        tiles={"meta": named(meta, "1-nitro-3-(propan-2-yl)benzene"), "para": named(para, "1-nitro-4-(propan-2-yl)benzene"), "none": named(canon(nb), "nitrobenzene")},
        level=2, concepts=("ewg_edg_rubric",),
        convention="Friedel-Crafts fails on a ring carrying a withdrawer")

    out2 = fc_alkylation(bz, "CC(C)Cl")
    opts = {"iso": canon(S("cumene")), "n": canon(S("propylbenzene")), "di": canon("CC(C)c1ccc(C(C)C)cc1")}
    mcq(node, "u3-alk-sec", "Identify the main monoalkyl product from benzene with 2-chloropropane and AlCl₃.",
        [("iso", "Isopropylbenzene", "The secondary cation forms at the middle carbon and has no better cation one shift away, so it bonds to the ring as it is."),
         ("n", "Propylbenzene", "That would need a secondary cation to become primary. Shifts only go toward more substituted carbons."),
         ("di", "1,4-Diisopropylbenzene", "Some of that does form, since the isopropyl group activates the ring. The main monoalkyl product is isopropylbenzene.")],
        key_eq(opts, out2), "iso",
        "The secondary cation from 2-chloropropane has no more substituted carbon one shift away, so it bonds as it is and gives isopropylbenzene.",
        prov("Rule 4 one-shift cation model: no shift", sec),
        structure("CC(C)Cl", "2-chloropropane", "2-chloropropane + AlCl₃, with benzene"),
        tiles={"iso": named(opts["iso"], "isopropylbenzene"), "n": named(opts["n"], "propylbenzene"), "di": named(opts["di"], "1,4-diisopropylbenzene")},
        concepts=concepts)


# ---------------------------------------------------------------------------
# u3-benzylic-br (branch)
# ---------------------------------------------------------------------------

def node_benzylic_br() -> None:
    node = "u3-benzylic-br"
    sec = "16.9"
    concepts = ("radical_stability",)
    cases = [
        ("u3-bbr-meet", "toluene", S("toluene"),
         {"bn": ("(bromomethyl)benzene", "The benzylic C-H breaks, because the ring stabilises the radical it leaves. Br goes on the CH3 carbon."),
          "ring": ("1-bromo-4-methylbenzene", "Ring bromination needs a Lewis acid to make an electrophile. NBS with light makes radicals, which take the benzylic H."),
          "none": ("toluene", "Toluene has three benzylic H, which is why the reaction runs.")}, "bn", 0,
         "Predict what NBS and light do to toluene.",
         "NBS and light brominate the benzylic carbon, the sp3 carbon bonded to the ring, whose radical the ring stabilises. Toluene has only one such carbon, so Br goes on the CH3."),
        ("u3-bbr-ethyl", "ethylbenzene", S("ethylbenzene"),
         {"alpha": ("(1-bromoethyl)benzene", "Only the CH2 next to the ring is benzylic. Br goes there because the ring stabilises its radical."),
          "beta": ("(2-bromoethyl)benzene", "The CH3 carbon is one bond further out. Its radical gets no help from the ring."),
          "ring": ("1-bromo-4-ethylbenzene", "Radical conditions leave the ring C-H alone because the benzylic C-H is far weaker.")}, "alpha", 1,
         "With NBS and light, ethylbenzene takes one Br on a particular carbon.",
         "Only the CH2 next to the ring is benzylic, so its radical is the one the ring stabilises. Br goes there, giving (1-bromoethyl)benzene."),
        ("u3-bbr-cumene", "isopropylbenzene", S("cumene"),
         {"tert": ("(2-bromopropan-2-yl)benzene", "The one benzylic H sits on a carbon that becomes a tertiary benzylic radical, the best radical on offer."),
          "prim": ("(1-bromopropan-2-yl)benzene", "The CH3 carbons are not benzylic. Their radicals are primary and get no ring help."),
          "none": ("isopropylbenzene", "One benzylic H is enough, and its radical is especially stable.")}, "tert", 1,
         "Identify the product of isopropylbenzene with NBS and light.",
         "The single benzylic H sits on a carbon that becomes a tertiary benzylic radical, the best radical on offer, so Br replaces that H."),
        ("u3-bbr-propyl", "propylbenzene", S("propylbenzene"),
         {"alpha": ("(1-bromopropyl)benzene", "Br goes on the CH2 bonded to the ring, because that is the benzylic carbon."),
          "beta": ("(2-bromopropyl)benzene", "That carbon is secondary but not benzylic. Benzylic resonance beats one extra alkyl."),
          "gamma": ("(3-bromopropyl)benzene", "Being primary and far from the ring, the end CH3 gives the worst radical in the chain.")}, "alpha", 1,
         "Mark the carbon of propylbenzene that takes the Br from NBS and light.",
         "Br goes on the CH2 bonded to the ring, because benzylic resonance helps that radical more than one extra alkyl group helps the carbon next door."),
    ]
    for id, sname, smi, names, correct, level, prompt, expl in cases:
        out = benzylic_bromination(smi)
        opts = {k: opsin_smiles(v[0]) for k, v in names.items()}
        if sname.lower() not in prompt.lower() or "NBS" not in prompt or "light" not in prompt:
            fail(f"{id}: the prompt must name {sname}, NBS and light")
        mcq(node, id, prompt,
            [(k, v[0][0].upper() + v[0][1:], v[1]) for k, v in names.items()],
            key_eq(opts, out), correct,
            expl,
            prov("Rule 4 benzylic bromination on the one benzylic carbon", sec),
            structure(smi, sname, f"{sname} + NBS, hν"),
            tiles={k: named(opts[k], v[0]) for k, v in names.items()}, level=level, concepts=concepts)

    tb = S("tbubenzene")
    derived = "none" if benzylic_bromination(tb) is None else None
    mcq(node, "u3-bbr-tbu", "Shine light on tert-butylbenzene with NBS.",
        [("none", "No benzylic bromination", "The carbon bonded to the ring carries three CH3 groups and no H. With no benzylic H, there is nothing for the radical to take."),
         ("benz", "Br on the carbon bonded to the ring", "That carbon has no H to replace. A substitution needs an H on that carbon."),
         ("ring", "Br on the ring, para", "Radical conditions do not attack the ring. That needs Br2 and a Lewis acid.")],
        derived, "none",
        "The carbon bonded to the ring carries three CH3 groups and no H, so the radical has nothing to take. With no benzylic H there is no benzylic bromination.",
        prov(f"benzylic H count {benzylic_h_count(tb)}", sec), structure(tb, N("tbubenzene"), "tert-butylbenzene + NBS, hν"),
        level=2, concepts=concepts)

    eb = S("ethylbenzene")
    n = benzylic_h_count(eb)
    derived = {2: "two", 3: "three", 5: "five"}.get(n)
    mcq(node, "u3-bbr-count", "Count the benzylic H in ethylbenzene.",
        [("two", "2", "Only the CH2 bonded to the ring is benzylic. It carries two H."),
         ("three", "3", "The CH3 is one carbon further from the ring. Its H are not benzylic."),
         ("five", "5", "That counts every side chain H. Benzylic means on the carbon bonded straight to the ring.")],
        derived, "two",
        "Ethylbenzene has two benzylic H, both on the CH2 bonded to the ring. The CH3 sits one carbon further out, so its H are not benzylic.",
        prov(f"benzylic H count from RDKit: {n}", sec), structure(eb, N("ethylbenzene")), level=0, concepts=concepts)


# ---------------------------------------------------------------------------
# u3-benzylic-ox (branch)
# ---------------------------------------------------------------------------

def node_benzylic_ox() -> None:
    node = "u3-benzylic-ox"
    sec = "16.9"
    concepts = ("oxidation_state_ladder",)
    cases = [
        ("u3-box-meet", "toluene", S("toluene"),
         {"acid": ("benzoic acid", "KMnO4 oxidises the benzylic carbon all the way to COOH."),
          "ald": ("benzaldehyde", "Hot KMnO4 does not stop at the aldehyde. It goes on to the acid."),
          "phenol": ("phenol", "Nothing touches the ring. No O goes onto it; the CH3 carbon becomes COOH.")}, "acid", 0,
         "Toluene heated with KMnO₄, then acidified, gives one product.",
         "Hot KMnO4 attacks the benzylic C-H and keeps going until that carbon is COOH, so toluene's CH3 becomes the COOH of benzoic acid."),
        ("u3-box-ethyl", "ethylbenzene", S("ethylbenzene"),
         {"acid": ("benzoic acid", "The whole chain is cut back to one carbon. The benzylic carbon becomes COOH and the rest leaves."),
          "long": ("2-phenylacetic acid", "KMnO4 attacks the benzylic carbon, turning it into COOH. Nothing beyond it survives."),
          "ket": ("acetophenone", "Hot KMnO4 does not stop at the ketone. It cuts the chain back to the ring carbon.")}, "acid", 1,
         "Work out how much of ethylbenzene's chain survives hot KMnO₄, then acid.",
         "Every side chain with a benzylic H is cut back to COOH, while a side chain with no benzylic H survives. Ethylbenzene's CH2 is benzylic, so the chain shrinks to one carbon and you get benzoic acid."),
        ("u3-box-pxylene", "1,4-dimethylbenzene", S("pxylene"),
         {"di": ("terephthalic acid", "Each CH3 carries benzylic H, so KMnO4 turns both into COOH."),
          "mono": ("4-methylbenzoic acid", "KMnO4 is in excess, and the second CH3 has benzylic H too."),
          "none": ("1,4-dimethylbenzene", "Each methyl has three benzylic H. KMnO4 oxidises both.")}, "di", 1,
         "Predict the product of heating 1,4-dimethylbenzene with KMnO₄, then acid.",
         "Each CH3 carries benzylic H, so each one becomes COOH. Two methyls give two acids, terephthalic acid."),
        ("u3-box-tbu", "1-tert-butyl-4-methylbenzene", S("tbutoluene"),
         {"one": ("4-tert-butylbenzoic acid", "The CH3 has benzylic H and becomes COOH. The tert-butyl carbon bonded to the ring has no H, so it survives."),
          "both": ("terephthalic acid", "KMnO4 cannot start on the tert-butyl group because it has no benzylic H."),
          "none": ("1-tert-butyl-4-methylbenzene", "With three benzylic H still on the CH3, that side reacts.")}, "one", 2,
         "Work out what 1-tert-butyl-4-methylbenzene becomes with hot KMnO₄, then acid.",
         "The CH3 has benzylic H, so it becomes COOH. The tert-butyl carbon bonded to the ring has none, so that group survives and the product is 4-tert-butylbenzoic acid."),
    ]
    for id, sname, smi, names, correct, level, prompt, expl in cases:
        out = benzylic_oxidation(smi)
        opts = {k: opsin_smiles(v[0]) for k, v in names.items()}
        if sname.lower() not in prompt.lower() or "KMnO₄" not in prompt:
            fail(f"{id}: the prompt must name {sname} and KMnO₄")
        mcq(node, id, prompt,
            [(k, v[0][0].upper() + v[0][1:], v[1]) for k, v in names.items()],
            key_eq(opts, out), correct,
            expl,
            prov("Rule 4 benzylic oxidation", sec),
            structure(smi, sname, f"{sname} + KMnO₄, heat; H₃O⁺"),
            tiles={k: named(opts[k], v[0]) for k, v in names.items()}, level=level, concepts=concepts)

    tb = S("tbubenzene")
    derived = "none" if canon(benzylic_oxidation(tb)) == canon(tb) else None
    mcq(node, "u3-box-tbu-alone", "Say what hot KMnO₄ does to tert-butylbenzene.",
        [("none", "No oxidation", "KMnO4 has nowhere to start, because the carbon bonded to the ring has no H."),
         ("acid", "Benzoic acid", "That needs a benzylic H to begin. This carbon carries three CH3 and no H."),
         ("ring", "KMnO₄ oxidises the ring", "KMnO4 attacks only benzylic C-H bonds. The aromatic ring resists it.")],
        derived, "none",
        "A tert-butyl group survives KMnO4 because it has no benzylic H.",
        prov(f"benzylic H count {benzylic_h_count(tb)}", sec), structure(tb, N("tbubenzene"), "tert-butylbenzene + KMnO₄, heat"),
        concepts=concepts)

    tol = S("toluene")
    ba = benzylic_oxidation(tol)
    derived = "flip" if one_class(tol) == "alkyl" and one_class(ba) == "withdrawer" else None
    mcq(node, "u3-box-flip", "Once toluene's CH₃ has become COOH, the ring goes into its next EAS.",
        [("flip", "o/p activator became meta deactivator", "CH3 was an alkyl group (o/p, activating). COOH has C=O on the first carbon, so it pulls electrons and directs meta."),
         ("same", "Nothing, both are carbon groups", "The first carbon went from CH3 to C=O with an OH. That makes it a withdrawer."),
         ("more", "It made the ring more activated", "The carbonyl pulls electrons out of the ring. A poorer ring reacts slower.")],
        derived, "flip",
        "Oxidising CH3 to COOH flips o/p to meta. COOH has a C=O on its first carbon, so it withdraws where CH3 donated. Use the oxidation to reach meta patterns that an alkyl group cannot give.",
        prov("Rule 1 on both structures", sec), pair(named(tol, "toluene"), named(ba, "benzoic acid")), concepts=("ewg_edg_rubric",))


# ---------------------------------------------------------------------------
# u3-birch (branch)
# ---------------------------------------------------------------------------

def node_birch() -> None:
    node = "u3-birch"
    sec = "16.10"
    concepts = ("ewg_edg_rubric",)
    conv = "Birch regiochemistry: a donor's ring carbon stays on a C=C, a withdrawer's goes sp3"
    cases = [
        ("u3-bir-meet", "benzene", S("benzene"),
         {"14": ("cyclohexa-1,4-diene", "Two para carbons pick up H, which leaves two C=C that are not conjugated."),
          "13": ("cyclohexa-1,3-diene", "In the Birch product an sp3 carbon sits on each side between the two C=C. They are not next to each other."),
          "hex": ("cyclohexane", "Birch adds only two H atoms. Full hydrogenation needs H2 and a metal catalyst.")}, "14", 0,
         "Name the product of a Birch reduction of benzene (Na, NH₃(l), EtOH).",
         "Birch reduction adds H to two para carbons and leaves a nonconjugated 1,4-diene. Only two H go on, so two C=C remain, with an sp3 carbon on each side between them."),
        ("u3-bir-anisole", "anisole", S("anisole"),
         {"on": ("1-methoxycyclohexa-1,4-diene", "OMe is a donor, and a donor's carbon stays on a C=C. The sp3 carbons are ortho and meta to it."),
          "off": ("3-methoxycyclohexa-1,4-diene", "That puts OMe on an sp3 carbon. A donor's carbon stays on a C=C in the Birch product."),
          "13": ("1-methoxycyclohexa-1,3-diene", "A Birch diene is 1,4. Its two C=C have sp3 carbons between them, so they are not conjugated.")}, "on", 1,
         "Choose the diene anisole gives under Birch conditions (Na, NH₃(l), EtOH).",
         "OMe is a donor, so its carbon stays on a C=C. The two sp3 carbons land ortho and meta to it, which gives 1-methoxycyclohexa-1,4-diene."),
        ("u3-bir-acid", "benzoic acid", S("benzoic"),
         {"sp3": ("cyclohexa-2,5-diene-1-carboxylic acid", "COOH is a withdrawer, so its carbon goes sp3 and the C=C bonds sit away from it."),
          "on": ("cyclohexa-1,4-diene-1-carboxylic acid", "That keeps the withdrawer's carbon on a C=C. A withdrawer's carbon is the one that picks up H."),
          "full": ("cyclohexanecarboxylic acid", "Birch adds only two H, and this product has gained six.")}, "sp3", 1,
         "Predict what benzoic acid gives with Na, NH₃(l) and EtOH.",
         "COOH is a withdrawer, so its carbon is the one that picks up H and goes sp3. The two C=C sit away from it, as in cyclohexa-2,5-diene-1-carboxylic acid."),
        ("u3-bir-toluene", "toluene", S("toluene"),
         {"on": ("1-methylcyclohexa-1,4-diene", "An alkyl group behaves like a donor, and a donor's carbon stays on a C=C."),
          "off": ("3-methylcyclohexa-1,4-diene", "That puts the CH3 on an sp3 carbon, the withdrawer pattern."),
          "13": ("1-methylcyclohexa-1,3-diene", "The Birch diene is 1,4, with two C=C that are not conjugated.")}, "on", 2,
         "Toluene goes through a Birch reduction with Na, NH₃(l) and EtOH.",
         "An alkyl group behaves like a donor here, so the CH3 carbon stays on a C=C. That gives 1-methylcyclohexa-1,4-diene."),
    ]
    for id, sname, smi, names, correct, level, prompt, expl in cases:
        out = birch(smi)
        opts = {k: opsin_smiles(v[0]) for k, v in names.items()}
        if sname.lower() not in prompt.lower() or not all(r in prompt for r in ("Na", "NH₃(l)", "EtOH")):
            fail(f"{id}: the prompt must name {sname} and Na, NH₃(l), EtOH")
        mcq(node, id, prompt,
            [(k, v[0][0].upper() + v[0][1:], v[1]) for k, v in names.items()],
            key_eq(opts, out), correct,
            expl,
            prov("Rule 4 Birch placement", sec, conv if id != "u3-bir-meet" else None),
            structure(smi, sname, f"{sname} + Na, NH₃(l), EtOH"),
            tiles={k: named(opts[k], v[0]) for k, v in names.items()}, level=level, concepts=concepts,
            convention=conv if id != "u3-bir-meet" else None)

    p = birch(S("benzene"))
    pm = mol(p)
    conj = any(b.GetIsConjugated() for b in pm.GetBonds() if b.GetBondType() == Chem.BondType.SINGLE)
    derived = "no" if not conj and not is_aromatic(p) else None
    mcq(node, "u3-bir-conj", "Describe the pi system of cyclohexa-1,4-diene.",
        [("no", "Not aromatic, and the C=C are not conjugated", "Two sp3 carbons sit between the C=C bonds, which keeps the pi bonds from sharing a p orbital system."),
         ("conj", "Not aromatic, but conjugated", "Conjugated C=C need a single bond between them. Here each gap is an sp3 CH2."),
         ("arom", "Still aromatic", "Two sp3 carbons break the ring's loop of p orbitals. With the loop broken, aromaticity is gone.")],
        derived, "no",
        "The Birch product has isolated C=C bonds and no aromaticity. Two sp3 carbons break the ring's p orbital loop, so the pi bonds cannot share one system.",
        prov("RDKit conjugation and aromatic flags on cyclohexa-1,4-diene", sec), structure(p, "cyclohexa-1,4-diene"), concepts=concepts)

    n_sp3 = sum(1 for a in pm.GetAtoms() if a.GetHybridization() == Chem.HybridizationType.SP3)
    derived = {2: "two", 4: "four", 6: "six"}.get(n_sp3)
    mcq(node, "u3-bir-sp3", "Count the sp3 carbons in benzene's Birch product.",
        [("two", "2", "Two para carbons each picked up an H and went sp3. The other four stay on the two C=C."),
         ("four", "4", "Four sp3 carbons would leave only one C=C, whereas Birch keeps two."),
         ("six", "6", "That is cyclohexane, which takes full hydrogenation. Birch stops at a diene.")],
        derived, "two",
        "The product has two sp3 carbons, para to each other, between the two C=C. They are the two carbons that each picked up an H, which is why there are two and not more.",
        prov(f"RDKit hybridisation count: {n_sp3}", sec), structure(p, "cyclohexa-1,4-diene"), level=0, concepts=concepts)


# ---------------------------------------------------------------------------
# Exam extras (match boards built on derived reactions)
# ---------------------------------------------------------------------------

def exam_boards() -> None:
    sec = "16.9"
    tol = S("toluene")
    m = mol(tol)
    r = substituents(tol)[0][0]

    def what_changed(prod: str | None) -> str | None:
        if prod is None:
            return None
        p = mol(prod)
        if not is_aromatic(prod):
            return "the ring loses aromaticity"
        ring = benzene_ring(p)
        ring_br = any(n.GetSymbol() == "Br" for i in ring for n in p.GetAtomWithIdx(i).GetNeighbors())
        if ring_br:
            return "Br on the ring"
        if p.HasSubstructMatch(mol("BrCc1ccccc1")):
            return "Br on the CH₃ carbon"
        if p.HasSubstructMatch(Chem.MolFromSmarts("c[CX3](=O)[OX2H1]")):
            return "CH₃ becomes COOH"
        return None

    ring_br = attach(tol, [s for s in ring_sites(tol) if relation(m, r, s) == "para"][0], "Br")
    pairs = [
        ("fe", "Br₂, FeBr₃", "Br on the ring", "A Lewis acid makes an electrophile, which attacks the ring's pi electrons.", what_changed(ring_br)),
        ("nbs", "NBS, light", "Br on the CH₃ carbon", "Light makes bromine radicals, which take the weak benzylic C-H.", what_changed(benzylic_bromination(tol))),
        ("kmno4", "KMnO₄, heat", "CH₃ becomes COOH", "KMnO4 oxidises the benzylic carbon all the way to the acid.", what_changed(benzylic_oxidation(tol))),
        ("birch", "Na, NH₃(l), EtOH", "the ring loses aromaticity", "Birch adds H to two para ring carbons, which leaves a 1,4-diene.", what_changed(birch(tol))),
    ]
    match("u3-exam", "u3-exam-match-toluene", "Match each reagent to what it does to toluene.",
          "Each reagent hits one thing, the ring, the side chain or the whole ring system.", pairs,
          "Toluene reacts at a different site with each of the four reagents, so it is the reagent that picks the site. An electrophile goes for the ring. Radicals and KMnO4 go for the benzylic carbon, while Birch reduces the ring itself.",
          prov("each product built by Rules 2 and 4 on toluene, then described from the structure", sec), ("ewg_edg_rubric",))

    pairs = []
    for pid, left, key, op in (("no2", "Nitrobenzene + Sn, HCl", "nitrobenzene", reduce_nitro),
                               ("ket", "Acetophenone + Zn(Hg), HCl", "acetophenone", aldehyde_or_ketone_to_ch2),
                               ("ox", "Toluene + KMnO₄", "toluene", benzylic_oxidation)):
        before, after = one_class(S(key)), one_class(op(S(key)))
        right = {("withdrawer", "donor"): "meta to o/p, by a lone pair", ("withdrawer", "alkyl"): "meta to o/p, now an alkyl",
                 ("alkyl", "withdrawer"): "o/p to meta"}.get((before, after))
        why = {"no2": "N+ with two N-O bonds becomes NH2, which has a lone pair to give.",
               "ket": "C=O becomes CH2. What is left is a plain alkyl group.",
               "ox": "CH3 becomes COOH. Now the first carbon off the ring carries a C=O."}[pid]
        pairs.append((pid, left, right or "", why, right))
    # 30 Nov (UNIT-3-PLAN): this board moved from U3_UNWIRED to u3-seq-flip's connect step.
    match("u3-seq-flip", "u3-exam-match-flip", "Match each step to how it changes the group's directing effect.",
          "Classify the group before and after.", pairs,
          "Each of these three steps flips a director, because each one changes the first atom on the ring between a withdrawer and a donor or alkyl. That lets you reach patterns no single group gives.",
          prov("Rule 1 on each structure before and after its Rule 4 edit", "16.11"), ("ewg_edg_rubric",))


# ---------------------------------------------------------------------------
# The four stage quizzes (UNIT-3-PLAN "u3-quiz-a" to "u3-quiz-d", built 30 Nov
# 2026), in Unit 1's shape: a quiz is a map node with role "quiz" whose pool
# plays as one in-a-row run (beats/practice/pools.ts). Every item is L2 or L3,
# mixes that stage's ideas, carries the plan's two spaced items, and asks
# nothing a lesson before it has not taught. Side quests are not assumed. Rings
# are ones no lesson of the stage draws, and every answer comes from the same
# rules the lessons use. Drafts, like every entry here.
# ---------------------------------------------------------------------------

QA, QB, QC, QD = "u3-quiz-a", "u3-quiz-b", "u3-quiz-c", "u3-quiz-d"
PARA_CONV = "the sulfonic acid goes para (the map's own 'Sulfonate para')"


def fc_on(s: str, rcl: str) -> list[str]:
    """Friedel-Crafts alkylation of any ring: the shifted cation (Rule 4) at the Rule 2 major sites."""
    frag = fc_cation_carbon(rcl)[0]
    return sorted({attach(s, x, frag) for x in major_sites(s)})


STEP.update({
    "alkylate_tbu": lambda s: fc_on(s, "CC(C)(C)Cl"),
    "alkylate_nbu": lambda s: fc_on(s, "CCCCCl"),
    "sulfonate_para": lambda s: [para_seat(s, E_FRAG["SO3H"])],
    "nitrate_para": lambda s: [para_seat(s, E_FRAG["NO2"])],
    "desulfonate": lambda s: [desulfonate(s)],
    "reduce_co": lambda s: [aldehyde_or_ketone_to_ch2(s)],
})


def para_seat(s: str, frag: str) -> str:
    """The blocking convention: a group put on para to the ring's one substituent."""
    m = mol(s)
    r = substituents(s)[0][0]
    return attach(s, [x for x in ring_sites(s) if relation(m, r, x) == "para"][0], frag)


def route_set(start: str, steps: list[str]) -> set[str]:
    """Every major product of running the steps in order (Friedel-Crafts skips a ring with a withdrawer)."""
    frontier = {canon(start)}
    for st in steps:
        nxt = set()
        for s in frontier:
            if st.startswith(("acylate", "alkylate")) and eas_fails(s):
                continue
            nxt |= {canon(x) for x in STEP[st](s)}
        frontier = nxt
    return frontier


def ortho_to(s: str, klass: str, frag: str) -> str:
    """The product with `frag` ortho to the group of class `klass` (the first such site)."""
    m = mol(s)
    r = {k: x for x, _, k in substituents(s)}[klass]
    return attach(s, [x for x in ring_sites(s) if relation(m, r, x) == "ortho"][0], frag)


def reorder(node: str, ids: list[str]) -> None:
    """Put a quiz's entries in the authored play order; refuses an order that drops or invents an id."""
    def eid(e: dict) -> str:
        return e["beat"]["id"] if e.get("__match__") else e["id"]
    have = [eid(e) for e in POOLS.get(node, [])]
    if sorted(have) != sorted(ids):
        fail(f"{node}: play order {ids} does not match its entries {have}")
        return
    POOLS[node].sort(key=lambda e: ids.index(eid(e)))


def quiz_a() -> None:
    """Stage A: u3-arenium, u3-directing, u3-activation, u3-two-groups. The ladder u3-dir-ladder-rate2 joins from reasoning_pass_directing."""
    sec = "16.4"
    bz = S("benzene")

    # Spaced, Unit 1 (plan: u3-qa-space-u1-cation): the best arenium form is the tertiary cation.
    tbb = S("tbubenzene")
    m = mol(tbb)
    r = substituents(tbb)[0][0]
    sp = sigma_at(tbb, "para")
    deg = {p: degree(m, p) for p in sp["plus_carbons"]}
    derived = "tert" if deg.get(r) == 3 and all(d == 2 for p, d in deg.items() if p != r) else None
    mcq(QA, "u3-qa-space-u1-cation", "Para attack on tert-butylbenzene gives three forms. Pick the best one.",
        [("tert", "The + on the C that holds the tert-butyl", "That carbon has three carbons bonded to it, so this form is a tertiary cation. Unit 1 ranked tertiary above secondary, because more alkyl groups share the charge."),
         ("next", "The + on a C beside the new C-Br bond", "Each of those carbons has only two carbons bonded to it, so those forms are secondary cations. The alkyl group is not beside them."),
         ("same", "All three forms are equally good", "The forms differ. Only one puts the + where the alkyl group can help it, the way alkyl groups helped cations in Unit 1.")],
        derived, "tert",
        "In para attack the + visits the carbon holding the tert-butyl group. There it is a tertiary cation, the steadiest kind on Unit 1's ladder, so it is the major contributor and para attack is fast.",
        prov(f"sigma complex walk on tert-butylbenzene, para attack: carbon neighbours of each + carbon {sorted(deg.values())}", "16.4"),
        structure(tbb, N("tbubenzene"), "tert-butylbenzene, para attack", marks=[r]),
        level=2, concepts=("resonance_delocalisation", "carbocation_rearrangement"))

    # u3-qa-meta-forms (plan, a why item): meta attack never puts the + on the group's carbon.
    bzh = S("benzaldehyde")
    m = mol(bzh)
    r = substituents(bzh)[0][0]
    mt = sigma_at(bzh, "meta")
    rels = {relation(m, mt["attack"], p) for p in mt["plus_carbons"]}
    derived = "reach" if r not in mt["plus_carbons"] and rels <= {"ortho", "para"} and relation(m, mt["attack"], r) == "meta" else None
    mcq(QA, "u3-qa-meta-forms", "Meta attack on benzaldehyde never puts the + on the CHO carbon. Pick the reason.",
        [("reach", "The + only lands o and p to the new bond", "From the attacked carbon the + spreads to the two carbons beside it and the one straight across. The CHO carbon is meta to a meta attack, so the + never gets there."),
         ("lone", "The C=O gives a lone pair to the +", "The C=O pulls electrons, it does not give them. That is why ortho and para attack, which do put the + on the CHO carbon, are worse."),
         ("pull", "CHO pulls the + away from its carbon", "A group does not move the +. Which carbon was attacked fixes where the + can sit.")],
        derived, "reach",
        "In any attack the + sits on the carbons ortho and para to the attacked carbon. The group's carbon is meta to a meta attack, so the + never sits beside the C=O. That is why meta is the least bad site for a withdrawer.",
        prov(f"sigma complex walk on benzaldehyde, meta attack: + carbons {sorted(rels)}, the CHO carbon never among them", sec),
        structure(bzh, N("benzaldehyde"), "benzaldehyde, meta attack", marks=[r]), level=2)

    # u3-qa-two-groups: a donor against a halogen, on a ring no lesson draws.
    ba = "COc1ccc(Br)cc1"
    opts = {"ome": ortho_to(ba, "donor", E_FRAG["NO2"]), "br": ortho_to(ba, "halogen", E_FRAG["NO2"]), "ipso": canon("COc1ccc([N+](=O)[O-])cc1")}
    conv = "the strongest activator decides between competing groups"
    mcq(QA, "u3-qa-two-groups", "Nitrate 4-bromoanisole once. Pick the main product.",
        [("ome", "NO₂ ortho to the OCH₃", "OCH3 gives a lone pair, the fastest tier, and Br sits in the slower halogen tier. So OCH3 decides, and with its para seat taken the NO2 goes ortho to it."),
         ("br", "NO₂ ortho to the Br", "Br does send groups o/p, but it is in a slower tier than OCH3. The group in the faster tier decides."),
         ("ipso", "NO₂ in place of the Br", "EAS replaces a ring H. The Br stays on the ring.")],
        key_in(opts, eas_major(ba, "NO2")), "ome",
        "When two groups disagree, the group in the faster tier wins. OCH3 outranks Br, and its para seat is taken, so the NO2 goes ortho to the OCH3.",
        prov("Rules 1 and 2 on 4-bromoanisole: donor tier leads halogen tier", "16.5", conv),
        structure(ba, "1-bromo-4-methoxybenzene", "4-bromoanisole + HNO₃, H₂SO₄"),
        tiles={"ome": named(opts["ome"], "4-bromo-1-methoxy-2-nitrobenzene"), "br": named(opts["br"], "1-bromo-4-methoxy-2-nitrobenzene"),
               "ipso": named(opts["ipso"], "1-methoxy-4-nitrobenzene")},
        level=2, convention=conv)

    # u3-qa-why-halogen (plan, a why item): rate from the pull, position from the lone pair.
    fb = "Fc1ccccc1"
    p, mt = sigma_at(fb, "para"), sigma_at(fb, "meta")
    derived = "split" if tier_of(fb) > tier_of(bz) and len(p["extra_forms"]) == 1 and not mt["extra_forms"] else None
    mcq(QA, "u3-qa-why-halogen", "Fluorobenzene nitrates slower than benzene, yet at ortho and para. Pick why.",
        [("split", "F's pull sets the rate, its lone pair the site", "F pulls through the sigma bond, which slows the whole ring. Its lone pair gives ortho and para attack an extra form with F+, which meta attack never gets."),
         ("swap", "F's lone pair sets the rate, its pull the site", "That is the right two effects on the wrong jobs. A lone pair can only help a +, so it cannot be what slows the ring."),
         ("fast", "F speeds the ring up, as o/p directors do", "Direction and rate are two questions. F's pull makes the ring slower than benzene, though its lone pair still picks ortho and para.")],
        derived, "split",
        "Two effects, two jobs. F's pull through the sigma bond slows every position, so the ring is slower than benzene. Its lone pair adds a form only to ortho and para attack, so those are slowed least.",
        prov(f"Rule 1 tiers (fluorobenzene {tier_of(fb)}, benzene {tier_of(bz)}); sigma walk: para {len(p['extra_forms'])} extra form, meta {len(mt['extra_forms'])}", sec, "the five rate tiers"),
        structure(fb, "fluorobenzene", "fluorobenzene + HNO₃, H₂SO₄"), level=2, convention="the five rate tiers")

    # Spaced, Unit 2 (plan: u3-qa-space-u2-pka). The acid order is Unit 2's, cited there (OpenStax 17.2,
    # Table 17.1). No cited pKa exists for 4-nitrophenol, so the item says stronger or weaker only, as the plan asks.
    nb = S("nitrobenzene")
    derived = "slow" if one_class(nb) == "withdrawer" and tier_of(nb) > tier_of(bz) else None
    mcq(QA, "u3-qa-space-u2-pka", "NO₂ makes 4-nitrophenol a stronger acid than phenol (Unit 2). Pick its effect on EAS.",
        [("slow", "Slower EAS: it pulls electrons from the ring", "Same pull, two outcomes. Taking electron density away steadies phenoxide's minus charge, and the same loss leaves the ring's + in EAS less steady, so the attack is slower."),
         ("fast", "Faster EAS: a stronger acid has a richer ring", "A stronger acid has the steadier anion, and NO2 steadies it by pulling density away. A ring with less density reacts more slowly with an electrophile."),
         ("none", "No effect: acidity is about the O-H only", "NO2 changes the density of the whole ring. That is what made the acid stronger, and it changes EAS too.")],
        derived, "slow",
        "A withdrawer works the same way in both. It pulls electron density out of the ring, which steadies a negative charge (a stronger acid) and makes a positive charge worse (slower EAS).",
        prov(f"Rule 1 on nitrobenzene: class {one_class(nb)}, tier {tier_of(nb)} against benzene {tier_of(bz)}. The acid order is Unit 2's "
             "(u2-phen-ladder, checked against OpenStax 17.2 Table 17.1), stated as stronger or weaker only", sec),
        pair(named("Oc1ccc([N+](=O)[O-])cc1", "4-nitrophenol", "4-nitrophenol, stronger acid"), named(S("phenol"), "phenol", "phenol, weaker acid")),
        level=2)

    # u3-qa-draw-dir (plan, draw L3): one withdrawer, one main site.
    pp = S("propiophenone")
    ans = only_one(eas_major(pp, "Br"), "u3-qa-draw-dir")
    m = mol(pp)
    r = substituents(pp)[0][0]
    para = attach(pp, [x for x in ring_sites(pp) if relation(m, r, x) == "para"][0], "Br")
    draw(QA, "u3-qa-draw-dir", "Brominate 1-phenylpropan-1-one once. Draw the main product.",
         "Draw the whole product, ring and chain.",
         structure(pp, N("propiophenone"), "1-phenylpropan-1-one + Br₂, FeBr₃"),
         ans, "1-(3-bromophenyl)propan-1-one",
         "The C=O on the first carbon makes the group a withdrawer. Ortho or para attack would put the + beside it, so the Br goes meta.",
         "Look at the first atom bonded to the ring. It carries a C=O.",
         "A ketone group is a meta director. Meta attack is the only one that keeps the + off the carbon holding the C=O, so the Br goes meta.",
         prov("Rules 1 and 2 on 1-phenylpropan-1-one", sec),
         [("para", para, "1-(4-bromophenyl)propan-1-one", "Para is where an o/p director would send it. A C=O on the first carbon makes this a meta director.")])

    # u3-qa-draw-two (plan, draw L3): two groups disagree on a ring no lesson draws.
    ma = "CC(=O)Nc1ccc(C)cc1"
    ans = only_one(eas_major(ma, "Br"), "u3-qa-draw-two")
    draw(QA, "u3-qa-draw-two", "Brominate N-(4-methylphenyl)acetamide once. Draw the main product.",
         "Draw the whole product.",
         structure(ma, "N-(4-methylphenyl)acetamide", "N-(4-methylphenyl)acetamide + Br₂, FeBr₃"),
         ans, "N-(2-bromo-4-methylphenyl)acetamide",
         "The amide N has a lone pair, the fastest tier, so it beats the CH3. Its para seat is taken, so the Br goes ortho to the N.",
         "Find the group in the faster tier first.",
         "When two groups disagree, the group in the faster tier decides. The amide N outranks the CH3, so the Br goes ortho to the NHCOCH3.",
         prov("Rules 1 and 2: the donor tier leads the alkyl tier", "16.5", conv),
         [("me", ortho_to(ma, "alkyl", "Br"), "Br ortho to the CH3", "CH3 does send Br ortho to itself, but a methyl is in a slower tier than the amide N.")])


def quiz_b() -> None:
    """Stage B: u3-halo, u3-nitration, u3-sulfo, u3-fc-alkyl, u3-fc-acyl. The side quest u3-gk is not assumed."""
    sec = "16.2"
    bz = S("benzene")
    fc_conv = "Friedel-Crafts fails on a ring carrying a withdrawer"

    # u3-qb-reagent (plan, F16: the reagent from the start and the product).
    bb = S("bromobenzene")
    target = canon("Brc1ccc(S(=O)(=O)O)cc1")
    reagents = {"so3": "SO3H", "no2": "NO2", "br": "Br", "acid": None}
    hits = [k for k, e in reagents.items()
            if target in ({canon(x) for x in eas_major(bb, e)} if e else {canon(desulfonate(bb))})]
    mcq(QB, "u3-qb-reagent", "Bromobenzene becomes 4-bromobenzenesulfonic acid. Pick the reagent.",
        [("so3", "SO₃, H₂SO₄", "SO3 is the electrophile that puts SO3H on. Br directs o/p, so the SO3H can land para to it."),
         ("no2", "HNO₃, H₂SO₄", "That makes NO2+, which would put a nitro group on, not SO3H."),
         ("br", "Br₂, FeBr₃", "That adds a second Br. The new group in the product is SO3H."),
         ("acid", "H₃O⁺, heat", "Hot dilute acid takes an SO3H off a ring. It cannot put one on.")],
        hits[0] if len(hits) == 1 else None, "so3",
        "Read what changed: an SO3H appeared para to the Br. SO3 in H2SO4 is the reagent that adds SO3H, and Br, an o/p director, lets it go para.",
        prov("Rule 2 run for each reagent's electrophile on bromobenzene; only SO3H reaches the product", sec),
        pair(named(bb, N("bromobenzene")), named(target, "4-bromobenzenesulfonic acid", "product")), level=2,
        concepts=("ewg_edg_rubric",))

    # u3-qb-start (plan, F16: the start from the reagent and the product).
    target = canon("CCC(=O)c1ccc(CC)cc1")
    starts = {"eb": ("ethylbenzene", S("ethylbenzene")), "pb": ("propylbenzene", S("propylbenzene")),
              "bz": ("benzene", bz), "pp": (N("propiophenone"), S("propiophenone"))}
    hits = [k for k, (_, s) in starts.items() if not eas_fails(s) and target in {canon(x) for x in eas_major(s, "EtCO")}]
    mcq(QB, "u3-qb-start", "CH₃CH₂COCl and AlCl₃ gave 1-(4-ethylphenyl)propan-1-one. Pick the start.",
        [("eb", "Ethylbenzene", "The ethyl group sends the acyl group o/p, so the para product forms. The ethyl stays, and the new chain is the propanoyl group."),
         ("pb", "Propylbenzene", "That ring would keep a propyl group in the product. The product has an ethyl group on the ring."),
         ("bz", "Benzene", "Benzene gives 1-phenylpropan-1-one, with nothing else on the ring. Acylation stops at one."),
         ("pp", "1-Phenylpropan-1-one", "This ring already carries a C=O, a withdrawer, and Friedel-Crafts fails on it.")],
        hits[0] if len(hits) == 1 else None, "eb",
        "Take the new acyl group off the product and see what ring is left. That is ethylbenzene, whose o/p director puts the acyl group para.",
        prov("Rule 2 with the propanoyl electrophile on each start, with the Friedel-Crafts failure rule", "16.3", fc_conv),
        structure(target, "1-(4-ethylphenyl)propan-1-one", "made with CH₃CH₂COCl, AlCl₃"),
        tiles={k: named(s, n) for k, (n, s) in starts.items()}, level=2, concepts=("ewg_edg_rubric",), convention=fc_conv)

    # u3-qb-why-acyl (plan, a why item): acylation stops at one, alkylation does not.
    tol, ace = S("toluene"), S("acetophenone")
    derived = "deact" if one_class(ace) == "withdrawer" and one_class(tol) == "alkyl" else None
    mcq(QB, "u3-qb-why-acyl", "On benzene, CH₃Cl with AlCl₃ adds more than once, but CH₃COCl adds once. Pick why.",
        [("deact", "A methyl speeds the ring; a ketone slows it", "After one step the ring carries a new group. A methyl activates, so toluene reacts faster than benzene and keeps going. An acetyl C=O deactivates, so the ketone waits."),
         ("used", "The acyl chloride runs out sooner", "Both reagents can be used in the same amounts. What differs is what the first group does to the ring."),
         ("shift", "The acyl group shifts and blocks the ring", "Acylium ions do not shift, and nothing is blocked. The C=O pulls on the ring, which makes a second acylation slow.")],
        derived, "deact",
        "The first group decides. A methyl is an activator, so the product reacts faster than benzene and picks up more groups. An acyl C=O is a withdrawer, so the ketone is slower and acylation stops at one.",
        prov(f"Rule 1: toluene {one_class(tol)}, acetophenone {one_class(ace)}", "16.3"),
        pair(named(tol, N("toluene"), "after one methyl"), named(ace, N("acetophenone"), "after one acetyl")), level=2)

    # u3-qb-space-u1-shift (plan, spaced from Orgo I and Unit 1): a secondary cation shifts to tertiary.
    rcl = "CC(Cl)C(C)C"
    frag, shift, word = fc_cation_carbon(rcl)
    made = fc_alkylation(bz, rcl)
    opts = {"shift": made, "none": fc_alkylation(bz, rcl, rearrange=False), "prim": canon("CC(C)CCc1ccccc1")}
    if (shift, word) != ("hydride", "tertiary"):
        fail(f"u3-qb-space-u1-shift: the model made a {shift} shift to a {word} cation")
    mcq(QB, "u3-qb-space-u1-shift", "Benzene meets 2-chloro-3-methylbutane and AlCl₃. Pick the main product.",
        [("shift", "(2-Methylbutan-2-yl)benzene", "The secondary cation takes a hydride from the next carbon and becomes tertiary, the same shift as in SN1 and E1. The ring bonds to that carbon."),
         ("none", "(3-Methylbutan-2-yl)benzene", "That keeps the first, secondary cation. A hydride shift from next door makes it tertiary before the ring can bond."),
         ("prim", "(3-Methylbutyl)benzene", "No shift makes a primary cation. A cation moves to a more substituted carbon, never a less substituted one.")],
        key_eq(opts, made), "shift",
        "AlCl3 makes the same cation SN1 makes, and it shifts the same way. The secondary cation takes a hydride and becomes tertiary, so the ring bonds to the tertiary carbon.",
        prov(f"Rule 4: Friedel-Crafts with at most one 1,2 shift; the model made a {shift} shift to a {word} cation", "16.3"),
        structure(rcl, "2-chloro-3-methylbutane", "benzene + this, AlCl₃"),
        tiles={"shift": named(opts["shift"], "(2-methylbutan-2-yl)benzene"), "none": named(opts["none"], "(3-methylbutan-2-yl)benzene"),
               "prim": named(opts["prim"], "(3-methylbutyl)benzene")},
        level=2, concepts=("carbocation_rearrangement",))

    # u3-qb-fc-fails (plan): which ring Friedel-Crafts fails on; the halogen ring still reacts.
    rings = {"mb": S("mebenzoate"), "cl": S("chlorobenzene"), "an": S("anisole"), "tol": S("toluene")}
    fails = [k for k, s in rings.items() if eas_fails(s)]
    mcq(QB, "u3-qb-fc-fails", "Only one of these rings gives no product with CH₃COCl and AlCl₃.",
        [("mb", "Methyl benzoate", "The ester C=O on the first carbon makes a withdrawer, and Friedel-Crafts fails on a ring with a withdrawer."),
         ("cl", "Chlorobenzene", "Cl slows the ring, but not enough to stop Friedel-Crafts. Chlorobenzene is acylated at ortho and para."),
         ("an", "Anisole", "OCH3 speeds the ring up, so acylation goes well."),
         ("tol", "Toluene", "CH3 speeds the ring up, so acylation goes well.")],
        fails[0] if len(fails) == 1 else None, "mb",
        "Friedel-Crafts fails on a ring carrying a withdrawer, such as an ester's C=O. A halogen slows the ring, but it still reacts.",
        prov("Rule 1 class of each ring's group, with the Friedel-Crafts failure rule", "16.3", fc_conv),
        structure("CC(=O)Cl", "acetyl chloride", "CH₃COCl + AlCl₃"),
        tiles={k: named(s, N({"mb": "mebenzoate", "cl": "chlorobenzene", "an": "anisole", "tol": "toluene"}[k])) for k, s in rings.items()},
        level=2, convention=fc_conv)

    # u3-qb-sulfo-back (plan, a why item): sulfonation runs backwards.
    ebs = "CCc1ccc(S(=O)(=O)O)cc1"
    derived = "eq" if canon(desulfonate(ebs)) == canon(S("ethylbenzene")) else None
    mcq(QB, "u3-qb-sulfo-back", "Heating 4-ethylbenzenesulfonic acid in dilute acid gives ethylbenzene. Pick why.",
        [("eq", "Sulfonation is reversible; water drives it back", "Sulfonation is an equilibrium, and water is a product of the reverse step. Plenty of water with heat pushes it back, so H returns where SO3H was."),
         ("nuc", "Water swaps the SO₃H for OH", "That would give a phenol. The product has H where SO3H was, which is sulfonation run in reverse."),
         ("et", "The ethyl group pushes the SO₃H off", "The ethyl group stays put and plays no part. Water and heat are what take the SO3H off.")],
        derived, "eq",
        "Sulfonation is an equilibrium. Plenty of water with heat pushes it backwards, so the SO3H comes off and H goes back on the ring.",
        prov("Rule 4 desulfonation SMARTS returns ethylbenzene", sec),
        pair(named(ebs, "4-ethylbenzenesulfonic acid"), named(S("ethylbenzene"), N("ethylbenzene"), "after H₃O⁺, heat")), level=2,
        concepts=("ewg_edg_rubric",))

    # Spaced, Stage A (plan: u3-qb-space-directing): directing, in a nitration setting.
    en = "CCc1ccc([N+](=O)[O-])cc1"
    opts = {"et": ortho_to(en, "alkyl", E_FRAG["NO2"]), "no2": ortho_to(en, "withdrawer", E_FRAG["NO2"]), "none": canon(en)}
    mcq(QB, "u3-qb-space-directing", "Nitrate 1-ethyl-4-nitrobenzene once more. Pick the main product.",
        [("et", "NO₂ ortho to the ethyl group", "The ethyl group is in a faster tier than NO2, so it decides, and its para seat is taken. Its ortho carbons are also meta to the NO2, so both groups agree."),
         ("no2", "NO₂ ortho to the first NO₂", "Neither group points there. That carbon is meta to the ethyl group and ortho to the NO2."),
         ("none", "No reaction", "One NO2 slows the ring, but the ethyl group still activates it. Nitration goes on.")],
        key_in(opts, eas_major(en, "NO2")), "et",
        "The ethyl group is in a faster tier than the NO2, so it decides where the new NO2 goes. Its ortho carbons are also meta to the first NO2, so both groups agree.",
        prov("Rules 1 and 2 on 1-ethyl-4-nitrobenzene: alkyl leads, its ortho sites are meta to the nitro group", "16.5"),
        structure(en, "1-ethyl-4-nitrobenzene", "1-ethyl-4-nitrobenzene + HNO₃, H₂SO₄"),
        tiles={"et": named(opts["et"], "1-ethyl-2,4-dinitrobenzene"), "no2": named(opts["no2"], "4-ethyl-1,2-dinitrobenzene"),
               "none": named(en, "1-ethyl-4-nitrobenzene", "No reaction")},
        level=2)

    # u3-qb-draw-acyl (plan, draw L3): a branched acyl group goes on unchanged.
    ans = only_one(eas_major(bz, "iPrCO"), "u3-qb-draw-acyl")
    draw(QB, "u3-qb-draw-acyl", "Benzene: (CH₃)₂CHCOCl, AlCl₃. Draw the product.",
         "Draw the whole product.",
         structure(bz, N("benzene"), "benzene + (CH₃)₂CHCOCl, AlCl₃"),
         ans, "2-methyl-1-phenylpropan-1-one",
         "AlCl3 makes the acylium ion, which bonds to the ring through its C=O carbon. It does not rearrange, so the branch stays where it was.",
         "Keep the C=O, and bond the ring to the C=O carbon.",
         "Acylation puts the acyl group on unchanged: the ring bonds to the C=O carbon, the chain keeps its shape, and it stops at one.",
         prov("Rule 2 with the 2-methylpropanoyl electrophile on benzene", "16.3"),
         [("tbu", S("tbubenzene"), "tert-butylbenzene", "That drops the C=O and shifts the chain, as an alkylation would. An acylium ion keeps its C=O and does not shift."),
          ("straight", S("butyrophenone"), "1-phenylbutan-1-one", "That chain is straight. The acyl chloride's chain is branched, and it stays branched.")],
         concepts=("ewg_edg_rubric",))


def quiz_c() -> None:
    """Stage C: u3-nitro-red, u3-c-to-ch2, u3-benzylic-ox. The side quests u3-benzylic-br and u3-birch are not assumed."""
    sec = "16.9"
    bz = S("benzene")
    eb = S("ethylbenzene")

    # u3-qc-which-flip (plan): KMnO4 flips an alkyl into a meta director.
    ox = benzylic_oxidation(eb)
    derived = "meta" if DIRECTS[one_class(eb)] == "op" and DIRECTS[one_class(ox)] == "m" else None
    mcq(QC, "u3-qc-which-flip", "Ethylbenzene is heated with KMnO₄, then acidified. Pick where the next group goes.",
        [("meta", "Meta to the group now on the ring", "KMnO4 cuts the chain back to COOH. A C=O on the first carbon makes a meta director."),
         ("op", "Ortho or para, it is still an alkyl", "The alkyl chain is gone. KMnO4 leaves COOH, whose first carbon carries a C=O."),
         ("none", "Nowhere, KMnO₄ took the group off", "The ring keeps one carbon of the chain, as COOH. The ring can still react, more slowly.")],
        derived, "meta",
        "KMnO4 turns the side chain into COOH, which flips the group from an o/p alkyl into a meta director. The next electrophile goes meta.",
        prov(f"Rule 4 benzylic oxidation, then Rule 1: {one_class(eb)} becomes {one_class(ox)}", sec),
        structure(eb, N("ethylbenzene"), "ethylbenzene: KMnO₄, heat; H₃O⁺"), level=2,
        concepts=("ewg_edg_rubric", "oxidation_state_ladder"))

    # u3-qc-tbu (plan): one chain goes, the tert-butyl stays.
    s = "CCc1cccc(C(C)(C)C)c1"
    made = benzylic_oxidation(s)
    opts = {"ok": canon("OC(=O)c1cccc(C(C)(C)C)c1"), "di": canon("OC(=O)c1cccc(C(=O)O)c1"), "long": canon("OC(=O)Cc1cccc(C(C)(C)C)c1")}
    mcq(QC, "u3-qc-tbu", "Heat 1-tert-butyl-3-ethylbenzene with KMnO₄, then acidify. Pick the product.",
        [("ok", "3-tert-Butylbenzoic acid", "The ethyl carbon bonded to the ring has H, so the whole chain becomes COOH. The tert-butyl carbon bonded to the ring has no H, so it stays."),
         ("di", "Benzene-1,3-dicarboxylic acid", "That needs H on both carbons bonded to the ring. The tert-butyl carbon has none."),
         ("long", "2-(3-tert-Butylphenyl)acetic acid", "KMnO4 cuts the chain right back to the carbon bonded to the ring. Only that carbon is left, as COOH.")],
        key_eq(opts, made), "ok",
        "KMnO4 needs an H on the benzylic carbon, the carbon bonded to the ring. The ethyl group has one and becomes COOH. The tert-butyl group has none and survives.",
        prov("Rule 4 benzylic oxidation on 1-tert-butyl-3-ethylbenzene", sec),
        structure(s, "1-tert-butyl-3-ethylbenzene", "+ KMnO₄, heat; H₃O⁺"),
        tiles={"ok": named(opts["ok"], "3-tert-butylbenzoic acid"), "di": named(opts["di"], "benzene-1,3-dicarboxylic acid"),
               "long": named(opts["long"], "2-(3-tert-butylphenyl)acetic acid")},
        level=2, concepts=("oxidation_state_ladder",))

    # Spaced, Stage B (plan: u3-qc-space-fc): acylation inside a reduction question.
    tol = S("toluene")
    made = route_set(tol, ["acylate", "reduce_co"])
    opts = {"p": canon("CCc1ccc(C)cc1"), "m": canon("CCc1cccc(C)c1"), "k": canon("CC(=O)c1ccc(C)cc1")}
    mcq(QC, "u3-qc-space-fc", "Toluene: (1) CH₃COCl, AlCl₃ (2) Zn(Hg), HCl. Pick a main product.",
        [("p", "1-Ethyl-4-methylbenzene", "CH3 sends the acetyl group para (and ortho). Zn(Hg) and HCl then turn its C=O into CH2, leaving an ethyl group."),
         ("m", "1-Ethyl-3-methylbenzene", "CH3 is an o/p director, so the acetyl group never went meta. Reduction does not move it."),
         ("k", "1-(4-Methylphenyl)ethan-1-one", "That is the product of step 1. Zn(Hg) and HCl still turn the C=O into CH2.")],
        key_in(opts, list(made)), "p",
        "CH3 sends the acetyl group ortho or para. Zn(Hg) and HCl then turn that C=O into CH2, which leaves an ethyl group where the acyl group went on.",
        prov("Rule 2 with the acetyl electrophile on toluene, then Rule 4 C=O to CH2", "16.10"),
        structure(tol, N("toluene"), "toluene: 1) CH₃COCl, AlCl₃ 2) Zn(Hg), HCl"),
        tiles={"p": named(opts["p"], "1-ethyl-4-methylbenzene"), "m": named(opts["m"], "1-ethyl-3-methylbenzene"),
               "k": named(opts["k"], "1-(4-methylphenyl)ethan-1-one")},
        level=2, concepts=("ewg_edg_rubric",))

    # u3-qc-why-two-steps (plan, the stage's why item): acylate then reduce, because the cation would shift.
    target = canon("CC(C)Cc1ccccc1")
    ketone = only_one(eas_major(bz, "iPrCO"), "u3-qc-why-two-steps")
    alk = fc_alkylation(bz, "CC(C)CCl")
    derived = "shift" if canon(aldehyde_or_ketone_to_ch2(ketone)) == target and canon(alk) != target else None
    mcq(QC, "u3-qc-why-two-steps", "Isobutylbenzene is made by acylation, then Zn(Hg) and HCl, not one alkylation. Pick why.",
        [("shift", "The isobutyl cation shifts to tert-butyl", "1-Chloro-2-methylpropane gives a primary cation that takes a hydride and becomes tertiary, so alkylation gives tert-butylbenzene. The acylium ion does not shift."),
         ("fail", "Benzene does not react with alkyl halides", "It does, with AlCl3. The trouble is which carbon ends up bonded to the ring."),
         ("steer", "The C=O is needed to steer a later group", "Nothing else goes on in this route. The C=O is there only so the chain goes on unshifted, then it is removed.")],
        derived, "shift",
        "Acylate, then reduce, whenever the chain's cation would rearrange. The acylium ion goes on unchanged, and Zn(Hg) with HCl then takes the C=O down to CH2.",
        prov(f"Rule 4: acylation then C=O to CH2 gives the target; Friedel-Crafts alkylation with one shift gives {canon(alk)}", "16.10"),
        pair(named(target, "(2-methylpropyl)benzene", "target: isobutylbenzene"), named(alk, N("tbubenzene"), "what one alkylation gives")),
        level=2, concepts=("carbocation_rearrangement",))

    # u3-qc-reagent (plan, F16 reagent).
    st, target = canon("CC(=O)c1ccc(C(C)(C)C)cc1"), canon("CCc1ccc(C(C)(C)C)cc1")
    outs = {"zn": [aldehyde_or_ketone_to_ch2(st)], "kmno4": [benzylic_oxidation(st)], "no2": eas_major(st, "NO2")}
    hits = [k for k, ps in outs.items() if target in {canon(x) for x in ps}]
    mcq(QC, "u3-qc-reagent", "1-(4-tert-Butylphenyl)ethan-1-one becomes 1-tert-butyl-4-ethylbenzene. Pick the reagent.",
        [("zn", "Zn(Hg), HCl", "Clemmensen reduction turns the ketone's C=O into CH2, so the acetyl group becomes an ethyl group."),
         ("kmno4", "KMnO₄, heat, then H₃O⁺", "KMnO4 oxidises. It needs a benzylic H, and neither group here has one, so nothing changes."),
         ("no2", "HNO₃, H₂SO₄", "That puts a nitro group on the ring. The change here is C=O to CH2.")],
        hits[0] if len(hits) == 1 else None, "zn",
        "Read what changed: the C=O became CH2 and nothing else moved. Zn(Hg) and HCl do exactly that.",
        prov("Rule 4 run for each reagent on the start; only C=O to CH2 reaches the product", "16.10"),
        pair(named(st, "1-(4-tert-butylphenyl)ethan-1-one"), named(target, "1-tert-butyl-4-ethylbenzene", "product")),
        level=2, concepts=("oxidation_state_ladder",))

    # Spaced, Stage A (plan: u3-qc-space-directing): two groups after a flip.
    man = canon("COc1ccc(C)cc1")
    acid = benzylic_oxidation(man)
    made = eas_major(acid, "NO2")
    opts = {"ok": ortho_to(acid, "donor", E_FRAG["NO2"]), "acid": ortho_to(acid, "withdrawer", E_FRAG["NO2"]),
            "skip": canon("COc1ccc(C)cc1[N+](=O)[O-]")}
    mcq(QC, "u3-qc-space-directing", "4-Methylanisole: (1) KMnO₄, heat; H₃O⁺ (2) HNO₃, H₂SO₄. Pick the product.",
        [("ok", "4-Methoxy-3-nitrobenzoic acid", "Step 1 turns CH3 into COOH. Then OCH3, in the fastest tier, sends NO2 ortho to itself, and those carbons are meta to COOH, so both agree."),
         ("acid", "4-Methoxy-2-nitrobenzoic acid", "That NO2 is ortho to COOH and meta to OCH3. Neither group sends it there."),
         ("skip", "1-Methoxy-4-methyl-2-nitrobenzene", "That skips step 1. KMnO4 has already turned the CH3 into COOH.")],
        key_in(opts, made), "ok",
        "Step 1 flips the CH3 into COOH, a meta director. In step 2 the OCH3 leads, being in the fastest tier, and its ortho carbons are also meta to the COOH, so both groups agree.",
        prov("Rule 4 benzylic oxidation, then Rules 1 and 2 on 4-methoxybenzoic acid: donor leads, its ortho sites are meta to COOH", "16.5"),
        structure(man, "1-methoxy-4-methylbenzene", "4-methylanisole: 1) KMnO₄ 2) HNO₃, H₂SO₄"),
        tiles={"ok": named(opts["ok"], "4-methoxy-3-nitrobenzoic acid"), "acid": named(opts["acid"], "4-methoxy-2-nitrobenzoic acid"),
               "skip": named(opts["skip"], "1-methoxy-4-methyl-2-nitrobenzene")},
        level=2)

    # u3-qc-draw-flip (plan, draw L3): Wolff-Kishner turns a meta director into an alkyl.
    k = canon("CCC(=O)c1ccc(C)cc1")
    ans = aldehyde_or_ketone_to_ch2(k)
    draw(QC, "u3-qc-draw-flip", "1-(4-Methylphenyl)propan-1-one: H₂NNH₂, KOH, heat. Draw the product.",
         "Draw the whole product.",
         structure(k, "1-(4-methylphenyl)propan-1-one", "+ H₂NNH₂, KOH, heat"),
         ans, "1-methyl-4-propylbenzene",
         "Wolff-Kishner takes the C=O all the way down to CH2. The chain keeps all three carbons, and the CH3 on the ring does not change.",
         "Find the C=O and make it CH2. Nothing else moves.",
         "Wolff-Kishner turns the ketone's C=O into CH2, so the meta-directing acyl group becomes a propyl group, an o/p director.",
         prov("Rule 4 C=O to CH2 on 1-(4-methylphenyl)propan-1-one", "16.10"),
         [("ol", "CCC(O)c1ccc(C)cc1", "1-(4-methylphenyl)propan-1-ol", "That stops at the alcohol. Wolff-Kishner takes the C=O all the way to CH2."),
          ("k", k, "the ketone, unchanged", "The C=O has to go. Hydrazine and KOH with heat turn it into CH2.")],
         concepts=("oxidation_state_ladder",))

    # u3-qc-draw-ox (plan, draw L3): both benzylic chains go to COOH.
    em = canon("CCc1cccc(C)c1")
    ans = benzylic_oxidation(em)
    draw(QC, "u3-qc-draw-ox", "1-Ethyl-3-methylbenzene: KMnO₄, heat, then H₃O⁺. Draw the product.",
         "Draw the whole product.",
         structure(em, "1-ethyl-3-methylbenzene", "+ KMnO₄, heat; H₃O⁺"),
         ans, "benzene-1,3-dicarboxylic acid",
         "Both carbons bonded to the ring have H, so both chains become COOH. The ethyl group loses its end carbon.",
         "Check each carbon bonded to the ring for an H.",
         "KMnO4 turns every side chain with a benzylic H into COOH, whatever its length. Here both chains qualify, so the product has two COOH groups.",
         prov("Rule 4 benzylic oxidation on 1-ethyl-3-methylbenzene", sec),
         [("me", "Cc1cccc(C(=O)O)c1", "3-methylbenzoic acid", "The CH3 also has benzylic H, so it becomes COOH too."),
          ("et", "CCc1cccc(C(=O)O)c1", "3-ethylbenzoic acid", "The ethyl group's ring carbon has H as well. It is cut back to COOH.")],
         concepts=("oxidation_state_ladder",))


def quiz_d() -> None:
    """Stage D: u3-sequencing, u3-blocking, u3-seq-flip, u3-synthesis, on top of Stages A to C's main line."""
    sec = "16.11"
    bz = S("benzene")
    tol = S("toluene")
    concepts = ("ewg_edg_rubric",)

    # u3-qd-order (plan): an o/p director first for a para target, and FC still works on a halobenzene.
    target = canon("CC(=O)c1ccc(Br)cc1")
    routes = {"ba": ["brominate", "acylate"], "ab": ["acylate", "brominate"]}
    good = [k for k, st in routes.items() if target in route_set(bz, st)]
    mcq(QD, "u3-qd-order", "Benzene has to become 1-(4-bromophenyl)ethan-1-one. Pick the order.",
        [("ba", "Brominate, then acylate", "Br is an o/p director, and a halogen does not stop Friedel-Crafts. So the acetyl group goes on para to the Br (with ortho beside it)."),
         ("ab", "Acylate, then brominate", "The acetyl group is a meta director, so Br would go meta. That gives the 1,3 isomer."),
         ("either", "Either order works", "The first group decides where the second goes, and these two point to different carbons.")],
        good[0] if len(good) == 1 else None, "ba",
        "For a para target, put the o/p director on first. Br slows the ring, but Friedel-Crafts still works on it, so brominate, then acylate.",
        prov("routes run through Rules 2 and 4 step by step, with the Friedel-Crafts failure rule", sec, "Friedel-Crafts fails on a ring carrying a withdrawer"),
        structure(target, "1-(4-bromophenyl)ethan-1-one", "target: 1-(4-bromophenyl)ethan-1-one"), level=2, concepts=concepts,
        convention="Friedel-Crafts fails on a ring carrying a withdrawer")

    # u3-qd-block (plan): a blocker must come off.
    eb = S("ethylbenzene")
    target = canon("CCc1ccccc1Br")
    routes = {"blk": ["sulfonate_para", "brominate", "desulfonate"], "direct": ["brominate"], "no2": ["nitrate_para", "brominate", "reduce"]}
    only = [k for k, st in routes.items() if route_set(eb, st) == {target}]
    mcq(QD, "u3-qd-block", "Ethylbenzene has to become pure 1-bromo-2-ethylbenzene. Pick the route.",
        [("blk", "Sulfonate, brominate, then H₃O⁺ and heat", "SO3H takes the para seat, the ethyl group sends Br ortho, and hot dilute acid takes the SO3H back off."),
         ("direct", "Brominate only, with Br₂ and FeBr₃", "The ethyl group sends Br ortho and para, so you get both and must separate them."),
         ("no2", "Nitrate, brominate, then reduce the NO₂", "NO2 can hold the para seat, but it never comes off. Reducing it leaves NH2 on the ring.")],
        only[0] if len(only) == 1 else None, "blk",
        "A blocker has to come off at the end, and SO3H is the one that does. Block para with SO3H, brominate ortho, then remove the SO3H.",
        prov("routes run through Rules 2 and 4 step by step; only the blocking route gives the target alone", sec, PARA_CONV),
        structure(target, "1-bromo-2-ethylbenzene", "target: pure 1-bromo-2-ethylbenzene"), level=2,
        concepts=("protecting_group_strategy",), convention=PARA_CONV)

    # u3-qd-flip-why (plan, the stage's why item).
    target = canon("OC(=O)c1cccc(Cl)c1")
    ok = target in route_set(tol, ["oxidise", "chlorinate"])
    bad = target in route_set(tol, ["chlorinate", "oxidise"])
    para = canon("OC(=O)c1ccc(Cl)cc1") in route_set(tol, ["chlorinate", "oxidise"])
    mcq(QD, "u3-qd-flip-why", "Toluene to 3-chlorobenzoic acid: KMnO₄ goes before Cl₂. Pick the reason.",
        [("steer", "COOH, not CH₃, has to steer the Cl", "The target has Cl meta to the acid. COOH is a meta director, so oxidise first and let the COOH steer."),
         ("fail", "Cl₂ and FeCl₃ do not react with toluene", "They do, but CH3 sends the Cl ortho and para. The target has it meta."),
         ("ring", "KMnO₄ only works on a ring with one group", "KMnO4 needs a benzylic H, not a bare ring. Chlorinating first would still oxidise, just to the para acid.")],
        "steer" if ok and not bad and para else None, "steer",
        "Use the flip on purpose. KMnO4 turns CH3 into COOH, a meta director, so oxidise first and the Cl then goes meta.",
        prov("routes run through Rules 2 and 4 step by step", sec),
        structure(target, "3-chlorobenzoic acid", "target: 3-chlorobenzoic acid"), level=2, concepts=concepts)

    # Spaced, Stage B (plan: u3-qd-space-sulfo): sulfonation runs backwards.
    ns = canon("O=[N+]([O-])c1cccc(S(=O)(=O)O)c1")
    opts = {"nb": canon(S("nitrobenzene")), "ph": canon("Oc1cccc([N+](=O)[O-])c1"), "keep": ns}
    mcq(QD, "u3-qd-space-sulfo", "Heat 3-nitrobenzenesulfonic acid in dilute aqueous acid. Pick the product.",
        [("nb", "Nitrobenzene", "Sulfonation is an equilibrium, and plenty of water with heat runs it backwards. The SO3H comes off and the NO2 stays."),
         ("ph", "3-Nitrophenol", "Water does not swap SO3H for OH. The reverse of sulfonation puts H back on the ring."),
         ("keep", "No change", "SO3H is the one EAS group that comes back off. Hot dilute acid does it.")],
        key_eq(opts, desulfonate(ns)), "nb",
        "Hot dilute acid reverses sulfonation, so the SO3H leaves and H returns. Nothing else on the ring changes.",
        prov("Rule 4 desulfonation SMARTS on 3-nitrobenzenesulfonic acid", "16.2"),
        structure(ns, "3-nitrobenzenesulfonic acid", "+ H₃O⁺, heat"),
        tiles={"nb": named(opts["nb"], N("nitrobenzene")), "ph": named(opts["ph"], "3-nitrophenol"), "keep": named(ns, "3-nitrobenzenesulfonic acid", "No change")},
        level=2, concepts=("ewg_edg_rubric",))

    # u3-qd-start (plan, F16 starting material).
    target = canon("OC(=O)c1ccc(Cl)cc1")
    starts = {"tol": ("toluene", tol), "acid": ("benzoic acid", S("benzoic")), "cl": ("chlorobenzene", S("chlorobenzene")), "tbu": ("tert-butylbenzene", S("tbubenzene"))}
    hits = [k for k, (_, s) in starts.items() if target in route_set(s, ["chlorinate", "oxidise"])]
    mcq(QD, "u3-qd-start", "(1) Cl₂, FeCl₃ (2) KMnO₄, heat; H₃O⁺ gave 4-chlorobenzoic acid. Pick the start.",
        [("tol", "Toluene", "CH3 sends the Cl para (and ortho) while it is still CH3. KMnO4 then turns the CH3 into COOH."),
         ("acid", "Benzoic acid", "COOH would send the Cl meta, giving 3-chlorobenzoic acid."),
         ("cl", "Chlorobenzene", "That ring has no carbon chain for KMnO4 to turn into COOH."),
         ("tbu", "tert-Butylbenzene", "The tert-butyl carbon bonded to the ring has no H, so KMnO4 leaves it alone. No COOH forms.")],
        hits[0] if len(hits) == 1 else None, "tol",
        "Work backwards. The COOH came from KMnO4, so the start had a chain with a benzylic H. The Cl is para to it, so that chain was an o/p director when the Cl went on: toluene.",
        prov("routes run through Rules 2 and 4 step by step on each start", sec),
        structure(target, "4-chlorobenzoic acid", "product"),
        tiles={k: named(s, n) for k, (n, s) in starts.items()}, level=2, concepts=concepts)

    # Spaced, Stage C (plan: u3-qd-space-flip): a reduction flips a meta director before nitration.
    made = route_set(S("propiophenone"), ["reduce_co", "nitrate"])
    opts = {"p": canon("CCCc1ccc([N+](=O)[O-])cc1"), "m": canon("CCCc1cccc([N+](=O)[O-])c1"), "k": canon("CCC(=O)c1cccc([N+](=O)[O-])c1")}
    mcq(QD, "u3-qd-space-flip", "1-Phenylpropan-1-one: (1) H₂NNH₂, KOH, heat (2) HNO₃, H₂SO₄. Pick a main product.",
        [("p", "1-Nitro-4-propylbenzene", "Step 1 turns the C=O into CH2, so the group is a propyl, an o/p director. NO2 then goes para (and ortho)."),
         ("m", "1-Nitro-3-propylbenzene", "Meta was the ketone's site. By step 2 the C=O is gone and the propyl group sends NO2 o/p."),
         ("k", "1-(3-Nitrophenyl)propan-1-one", "That keeps the C=O, as if step 1 never ran. Step 1 turns the C=O into CH2 before the nitration.")],
        key_in(opts, list(made)), "p",
        "The reduction comes first, so the nitro group meets a propyl group, an o/p director. The class changed with the first carbon.",
        prov("Rule 4 C=O to CH2, then Rules 1 and 2 on propylbenzene", sec),
        structure(S("propiophenone"), N("propiophenone"), "1) H₂NNH₂, KOH 2) HNO₃, H₂SO₄"),
        tiles={"p": named(opts["p"], "1-nitro-4-propylbenzene"), "m": named(opts["m"], "1-nitro-3-propylbenzene"),
               "k": named(opts["k"], "1-(3-nitrophenyl)propan-1-one")},
        level=2, concepts=concepts)

    # u3-qd-syn-1 (plan: synthesis). Built as a route choice, as u3-synthesis asks its routes: the pools
    # have no synthesis kind, and an MCQ serves L2 at most.
    target = canon("OC(=O)c1ccc(C(C)(C)C)cc1")
    routes = {"tb": ["alkylate_tbu", "oxidise"], "ox": ["oxidise", "alkylate_tbu"], "nb": ["alkylate_nbu", "oxidise"]}
    good = [k for k, st in routes.items() if target in route_set(tol, st)]
    mcq(QD, "u3-qd-syn-1", "Toluene has to become 4-tert-butylbenzoic acid. Pick the route.",
        [("tb", "(CH₃)₃CCl, AlCl₃, then KMnO₄", "Alkylate while the ring still reacts. The tert-butyl cation cannot shift, and KMnO4 then turns CH3 into COOH and leaves the tert-butyl group alone."),
         ("ox", "KMnO₄, then (CH₃)₃CCl, AlCl₃", "Oxidising first puts COOH on the ring, a withdrawer, and Friedel-Crafts fails on it."),
         ("nb", "CH₃(CH₂)₃Cl, AlCl₃, then KMnO₄", "That cation shifts to a secondary one, and its carbon bonded to the ring keeps an H. KMnO4 would turn both chains into COOH.")],
        good[0] if len(good) == 1 else None, "tb",
        "Do the Friedel-Crafts step while the ring still reacts, with a cation that cannot shift. Then KMnO4 turns the CH3 into COOH and leaves the tert-butyl group, which has no benzylic H.",
        prov("routes run through Rules 2 and 4 step by step, Friedel-Crafts with one shift and the failure rule", sec, "Friedel-Crafts fails on a ring carrying a withdrawer"),
        structure(target, "4-tert-butylbenzoic acid", "target: 4-tert-butylbenzoic acid"), level=2,
        concepts=("ewg_edg_rubric",), convention="Friedel-Crafts fails on a ring carrying a withdrawer")

    # u3-qd-syn-2 (plan: synthesis L3), drawn: follow a three-step route to its product.
    made = route_set(eb, ["oxidise", "nitrate", "reduce"])
    ans = only_one(sorted(made), "u3-qd-syn-2")
    draw(QD, "u3-qd-syn-2", "Ethylbenzene: (1) KMnO₄, heat; H₃O⁺ (2) HNO₃, H₂SO₄ (3) H₂, Pd/C. Draw it.",
         "Draw the product of step 3.",
         structure(eb, N("ethylbenzene"), "1) KMnO₄; H₃O⁺ 2) HNO₃, H₂SO₄ 3) H₂, Pd/C"),
         ans, "3-aminobenzoic acid",
         "KMnO4 makes COOH, a meta director, so the NO2 goes meta to it. H2 and Pd/C then turn the NO2 into NH2.",
         "Name the group on the ring before each step.",
         "Oxidise, nitrate, reduce. The COOH from step 1 steers the NO2 meta, and step 3 turns the NO2 into NH2, which gives 3-aminobenzoic acid.",
         prov("routes run through Rules 2 and 4 step by step", sec),
         [("para", "Nc1ccc(C(=O)O)cc1", "4-aminobenzoic acid", "That is what nitrating first would give. Here KMnO4 runs first, so the COOH steers the NO2 meta."),
          ("no2", "O=C(O)c1cccc([N+](=O)[O-])c1", "3-nitrobenzoic acid", "That stops after step 2. H2 and Pd/C turn the NO2 into NH2.")],
         concepts=("ewg_edg_rubric",))

    # u3-qd-draw (plan, draw L3): block, react, unblock. Anisole and nitration, so it is neither the blocking
    # lesson's worked example (toluene, nitration) nor its MCQ (anisole, bromination).
    an = S("anisole")
    made = route_set(an, ["sulfonate_para", "nitrate", "desulfonate"])
    ans = only_one(sorted(made), "u3-qd-draw")
    blocked = only_one(sorted(route_set(an, ["sulfonate_para", "nitrate"])), "u3-qd-draw step 2")
    draw(QD, "u3-qd-draw", "Anisole: (1) SO₃, H₂SO₄ (2) HNO₃, H₂SO₄ (3) H₃O⁺, heat. Draw the product.",
         "Draw the product of step 3.",
         structure(an, N("anisole"), "1) SO₃, H₂SO₄ 2) HNO₃, H₂SO₄ 3) H₃O⁺, heat"),
         ans, "1-methoxy-2-nitrobenzene",
         "SO3H takes the para seat, so OCH3 can only send the NO2 ortho. Hot dilute acid then takes the SO3H off.",
         "Ask which seat SO3H holds during step 2.",
         "Sulfonate para, nitrate ortho, then remove the SO3H. The blocker leaves the pure ortho product.",
         prov("routes run through Rules 2 and 4 step by step", sec, PARA_CONV),
         [("para", "COc1ccc([N+](=O)[O-])cc1", "1-methoxy-4-nitrobenzene", "Para was blocked by SO3H during the nitration, so the NO2 could not go there."),
          ("kept", blocked, "the sulfonic acid after step 2", "That is the product of step 2. Hot dilute acid in step 3 takes the SO3H off.")],
         concepts=("protecting_group_strategy",))


# ---------------------------------------------------------------------------
# Build, emit
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Route questions (5 Dec 2026, orgo2-dec04 piece units-2-3; owner default Q12).
# A route question is an ordered list of steps. Each step is one pick from one
# long vertical list of reagents, graded step by step, and ANY route that
# reaches the target is accepted. Nothing here is a typed answer key: every
# reagent's product on every ring the student can reach is run through this
# script's own model (eas_major, the reaction edits, Friedel-Crafts failing on
# a withdrawer ring), canonicalised by RDKit, and the accepted routes are every
# sequence of reagents the model says reaches the target. The client only
# looks steps up in the table written here (beats/route/grade.ts).
#
# Three authored conventions the model cannot check, named in each provenance:
#   - a ring with a free NH2 is not put through EAS here (it over-reacts, and
#     Friedel-Crafts fails on it: OpenStax 16.3 and 24.8);
#   - KMnO4 is not used on a ring with a free NH2 (it attacks the amine);
#   - NO2 is reduced only with Sn, HCl, then NaOH; Zn(Hg), HCl (no base step) is not
#     used on a ring with a NO2, since it would leave the anilinium salt.
# Each one only ever makes a step "not used in these routes"; none makes a
# wrong route right.
# ---------------------------------------------------------------------------

ROUTE_REAGENTS = [
    ("br", "Br₂, FeBr₃", "ring"),
    ("cl", "Cl₂, FeCl₃", "ring"),
    ("no2", "HNO₃, H₂SO₄", "ring"),
    ("so3", "SO₃, H₂SO₄", "ring"),
    ("ac", "CH₃COCl, AlCl₃", "ring"),
    ("etco", "CH₃CH₂COCl, AlCl₃", "ring"),
    ("mecl", "CH₃Cl, AlCl₃", "ring"),
    ("prcl", "CH₃CH₂CH₂Cl, AlCl₃", "ring"),
    ("sn", "Sn, HCl, then NaOH", "change"),
    ("zn", "Zn(Hg), HCl", "change"),
    ("kmno4", "KMnO₄, heat", "change"),
    ("nbs", "NBS, hν", "change"),
    ("desulf", "Dilute H₂SO₄, heat", "change"),
]
ROUTE_CONV = ("a ring with a free NH2 is not put through EAS or KMnO4 in these routes, and NO2 is reduced only with "
              "Sn, HCl, then NaOH, so Zn(Hg), HCl is not used on a ring with NO2 (OpenStax 16.3 and 24.8); each only marks a step as not used")
FREE_NH2 = Chem.MolFromSmarts("c[NX3;H2,H1;!$(NC=O)]")
RING_NO2 = Chem.MolFromSmarts("c[N+](=O)[O-]")


# The only refusals major_sites() makes, and the note each one becomes. Any other refusal, and any
# exception, is a model fault: it fails the generator instead of becoming a chemistry claim.
ROUTE_REFUSALS = (
    ("the leading groups disagree on every site", "The groups on this ring pull different ways, so routes here do not use this step."),
    ("a major site sits between two groups", "One seat these groups favour sits between them, so routes here do not use this step."),
)


# Why each ring step is kept off a ring with a free NH2 (10 Dec 2026, critic round 3: the old shared note said
# bromination "fails" on aniline; it goes, fast, to 2,4,6-tribromoaniline). One note per reagent, each true of
# that reagent on that ring (OpenStax 24.8: aniline brominates at every o/p seat with no catalyst; nitric acid
# oxidises it; strong acid protonates it; the NH2 bonds AlCl3, so Friedel-Crafts fails).
_FC_AMINE = "The NH₂ bonds to the AlCl₃ and shuts the ring down, so Friedel-Crafts fails on it. Routes put the NH₂ on last."
AMINE_NOTE = {
    "br": "A free NH₂ makes the ring so reactive that Br₂ adds at every ortho and para seat at once. Routes put the NH₂ on last.",
    "cl": "A free NH₂ makes the ring so reactive that Cl₂ adds at more than one ortho or para seat. Routes put the NH₂ on last.",
    "no2": "Nitric acid attacks a free NH₂ itself, so routes put the NH₂ on last.",
    "so3": "Strong acid turns a free NH₂ into NH₃⁺ first, so routes put the NH₂ on last.",
    "ac": _FC_AMINE, "etco": _FC_AMINE, "mecl": _FC_AMINE, "prcl": _FC_AMINE,
}


def _ruled(s: str, rid: str, fn) -> tuple[list[str], str | None]:
    """Run one model step. A known refusal becomes its note; anything else stops the build."""
    before = len(FAILURES)
    try:
        out = fn()
    except Exception as exc:  # a crash is never a reason shown to a student
        del FAILURES[before:]
        raise RuntimeError(f"route_step({s!r}, {rid!r}): model raised {exc!r}") from exc
    msgs = FAILURES[before:]
    del FAILURES[before:]
    if msgs:
        notes = {why for key, why in ROUTE_REFUSALS for m in msgs if key in m}
        known = all(any(key in m for key, _ in ROUTE_REFUSALS) for m in msgs)
        if not known or len(notes) != 1:
            raise RuntimeError(f"route_step({s!r}, {rid!r}): unmapped model refusal {msgs}")
        return [], notes.pop()
    if not out:
        raise RuntimeError(f"route_step({s!r}, {rid!r}): model gave no product and no refusal")
    return sorted({canon(x) for x in out}), None


def route_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note). No products means the step does nothing useful here; the note says why."""
    m = mol(s)
    amine, nitro = m.HasSubstructMatch(FREE_NH2), m.HasSubstructMatch(RING_NO2)
    ring_e = {"br": "Br", "cl": "Cl", "no2": "NO2", "so3": "SO3H"}
    fc_acyl = {"ac": "Ac", "etco": "EtCO"}
    fc_alk = {"mecl": "CCl", "prcl": "CCCCl"}
    if rid in ring_e or rid in fc_acyl or rid in fc_alk:
        if amine:
            return [], AMINE_NOTE[rid]
        if (rid in fc_acyl or rid in fc_alk) and eas_fails(s):
            return [], "Friedel-Crafts does not work on a ring that carries a strong withdrawer."
        if rid in ring_e:
            return _ruled(s, rid, lambda: eas_major(s, ring_e[rid]))
        if rid in fc_acyl:
            return _ruled(s, rid, lambda: eas_major(s, fc_acyl[rid]))
        # CH3Cl on benzene gives toluene (the u3-alk-poly item); the extra methylations it also
        # makes are the polyalkylation problem, which these routes do not grade.
        return _ruled(s, rid, lambda: fc_on(s, fc_alk[rid]))
    if rid == "sn":
        if not nitro:
            return [], "Sn and HCl reduce a NO₂ group, and this ring has none."
        return [canon(reduce_nitro(s))], None
    if rid == "zn":
        if nitro:
            return [], "Routes here turn NO₂ into NH₂ with Sn, HCl, then NaOH. Zn(Hg), HCl has no base step, so it would stop at the NH₃⁺ salt."
        out = canon(aldehyde_or_ketone_to_ch2(s))
        return ([out], None) if out != canon(s) else ([], "Zn(Hg) and HCl turn a C=O beside the ring into CH₂, and this ring has none.")
    if rid == "kmno4":
        if amine:
            return [], "KMnO₄ would attack the NH₂ too, so routes oxidise before the amine is made."
        if not benzylic_carbons(s):
            return [], "KMnO₄ needs a carbon with an H next to the ring, and this ring has none."
        return [canon(benzylic_oxidation(s))], None
    if rid == "nbs":
        out = benzylic_bromination(s)
        return ([canon(out)], None) if out else ([], "NBS needs one carbon with an H next to the ring.")
    if rid == "desulf":
        out = canon(desulfonate(s))
        return ([out], None) if out != canon(s) else ([], "Dilute acid and heat take off an SO₃H group, and this ring has none.")
    fail(f"route_step: unknown reagent {rid}")
    return [], None


# ---------------------------------------------------------------------------
# Look-ahead notes (5 Dec 2026, critic round 2): when a step works but leaves a ring the target
# cannot be reached from, the note names the rule the next taught step breaks on that ring, read
# off route_step itself (a refusal, or the director that sends the next group to the wrong seat).
# Nothing here is a new chemistry claim: every sentence restates a route_step result.
# ---------------------------------------------------------------------------

GROUP_TEXT = {canon(k): v for k, v in {
    "*[N+](=O)[O-]": "NO₂", "*Br": "Br", "*Cl": "Cl", "*S(=O)(=O)O": "SO₃H", "*C(C)=O": "acetyl group",
    "*C(=O)CC": "propanoyl group", "*C": "CH₃", "*CC": "ethyl group", "*CCC": "propyl group",
    "*C(C)C": "isopropyl group", "*N": "NH₂", "*C(=O)O": "COOH", "*CBr": "CH₂Br",
}.items()}
DIRECT_TEXT = {"op": "ortho and para", "m": "meta"}
NAME_OF = {canon(smi): name for smi, name in C.values()}


def ring_groups(s: str) -> list[tuple[int, str, str]]:
    """(ring atom, label, class) for each group on the ring; label None when GROUP_TEXT has no entry."""
    m = mol(s)
    out = []
    for r, x, klass in substituents(s):
        frag = Chem.RWMol(m)
        frag.RemoveBond(r, x)
        frag.GetAtomWithIdx(r).SetNoImplicit(False)
        pieces = Chem.GetMolFrags(frag.GetMol(), asMols=False, sanitizeFrags=False)
        side = next(p for p in pieces if x in p)
        em = Chem.RWMol()
        idx = {}
        dummy = em.AddAtom(Chem.Atom(0))
        for a in side:
            at = m.GetAtomWithIdx(a)
            na = Chem.Atom(at.GetAtomicNum())
            na.SetFormalCharge(at.GetFormalCharge())
            idx[a] = em.AddAtom(na)
        for b in m.GetBonds():
            i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
            if i in idx and j in idx:
                em.AddBond(idx[i], idx[j], b.GetBondType())
        em.AddBond(dummy, idx[x], Chem.BondType.SINGLE)
        g = em.GetMol()
        Chem.SanitizeMol(g)
        out.append((r, GROUP_TEXT.get(Chem.MolToSmiles(g)), klass))
    return out


def with_article(label: str) -> str:
    return (("an " if label[0] in "aeiou" else "a ") + label) if label.endswith("group") else label


def ring_name(s: str) -> str:
    if canon(s) in NAME_OF:
        return NAME_OF[canon(s)]
    labels = sorted(lab for _, lab, _ in ring_groups(s) if lab)
    return "a ring carrying " + " and ".join(labels) if labels else "this ring"


def pair_relations(s: str, a: str, b: str) -> set[str]:
    """How groups labelled a and b sit on ring s (empty when either is missing)."""
    m = mol(s)
    gs = ring_groups(s)
    return {relation(m, ra, rb) for ra, la, _ in gs for rb, lb, _ in gs if la == a and lb == b and ra != rb}


def words(rels: set[str]) -> str:
    order = ["ortho", "meta", "para"]
    return " or ".join(r for r in order if r in rels)


def lookahead_note(p: str, remaining: list[str], goal: str, path_states: list[str], made_by: str | None = None) -> str | None:
    """Why ring p is a dead end, from the first remaining taught step that goes wrong on it."""
    labels_p = {lab for _, lab, _ in ring_groups(p)}
    labels_g = {lab for _, lab, _ in ring_groups(goal)}
    for lab in ("Br", "Cl"):
        if lab in labels_p and lab not in labels_g:
            return f"That puts {lab} on the ring, and the target has no {lab}. No reagent in the list takes it off again."
    on_route = set(labels_g).union(*({lab for _, lab, _ in ring_groups(st)} for st in path_states))
    foreign = sorted(lab for lab in labels_p if lab and lab not in on_route)
    if made_by == "prcl" and "isopropyl group" in foreign and "propyl group" in on_route:
        # fc_cation_carbon's own shift: the 1-propyl cation becomes the 2-propyl one before it bonds.
        return ("The propyl cation shifts to a 2° cation before it bonds, so that puts an isopropyl group on the ring. "
                "The target needs a straight propyl group.")
    if foreign:
        return f"That leaves {with_article(foreign[0])} on the ring, and neither the target nor any ring on the way to it has one."
    count_p = Counter(lab for _, lab, _ in ring_groups(p) if lab)
    most = Counter()
    for st in path_states + [goal]:
        most |= Counter(lab for _, lab, _ in ring_groups(st) if lab)
    extra = sorted(lab for lab, n in count_p.items() if n > most[lab])
    if extra and most[extra[0]] == 1 and extra[0] != "SO₃H":
        return f"That puts a second {extra[0]} on the ring, and the target has only one. No reagent in the list takes it off again."
    if extra == ["SO₃H"] and most["SO₃H"] == 1:
        # The blocker can come off, so this one is not a dead end in itself: it costs the move the route needs.
        return "That puts a second SO₃H on the ring. One already blocks the seat it is there to block, so this spends a step the route needs."
    text = {r: t for r, t, _ in ROUTE_REAGENTS}
    ring_e = {"br": "Br", "cl": "Cl", "no2": "NO2", "so3": "SO3H"}
    for q in remaining:
        prods, why = route_step(p, q)
        tail = ""
        if why and q in ring_e and mol(p).HasSubstructMatch(FREE_NH2):
            # The ring still reacts (10 Dec 2026, critic round 3): say where the NH2 sends the group,
            # then why routes keep the step off a free NH2.
            prods, _ = _ruled(p, q, lambda: eas_major(p, ring_e[q]))
            tail, why = " " + why, None
        if why:
            return f"That makes {ring_name(p)}, and the step still needed, {text[q]}, then fails on it. {why}"
        new_label = None
        for prod in prods:
            extra = [lab for _, lab, _ in ring_groups(prod)]
            for lab in labels_p:
                if lab in extra:
                    extra.remove(lab)
            if len(extra) == 1 and extra[0]:
                new_label = extra[0]
        if not new_label:
            continue
        gs = ring_groups(p)
        best = min(TIER[k] for _, _, k in gs) if gs else None
        leaders = [(lab, k) for _, lab, k in gs if TIER[k] == best and lab]
        if len(leaders) != 1:
            continue
        lead, klass = leaders[0]
        got = set().union(*(pair_relations(prod, lead, new_label) for prod in prods))
        want: set[str] = set()
        for st in path_states + [goal]:
            want |= pair_relations(st, lead, new_label)
        if not got or not want or got & want:
            continue
        return (f"That makes {ring_name(p)}. Its {lead} sends groups {DIRECT_TEXT[DIRECTS[klass]]}, so the {new_label} "
                f"would land {words(got)}, and the target needs it {words(want)}.{tail}")
    return None


LAST_STEP_NOTE = "That was the last step, and the ring it makes is not the target."
MIX_NOTE ="That gives two rings at once, and this target has to come out pure. Routes here use only steps that give one product."


def pure_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """route_step for a pure target: SO3H goes para on a one-group o/p ring; any other mix is not used."""
    prods, why = route_step(s, rid)
    if len(prods) < 2:
        return prods, why
    if rid == "so3" and len(substituents(s)) == 1:
        para = canon(para_seat(s, E_FRAG["SO3H"]))
        if para in prods:
            return [para], None
    return [], MIX_NOTE


def route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, ...],
          steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...] = ("ewg_edg_rubric",), pure: bool = False) -> None:
    """A route question. `intended` is the route the lesson teaches; it must be among the routes the model accepts.

    pure (10 Dec 2026, the blocking route): the target must come out as the only product, so a step that
    gives two rings at once is not used (MIX_NOTE), and SO3H on a one-group o/p ring takes the para seat
    alone (PARA_CONV, the same convention u3-qd-block and u3-qd-draw use)."""
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    lint_copy(f"{id} explanation", explanation)
    s0, g = canon(start[0]), canon(goal[0])
    check_name(s0, start[1], f"{id} start")
    check_name(g, goal[-1], f"{id} goal")  # a third item is the IUPAC name OPSIN checks when the label is a trivial one
    rids = [r for r, _, _ in ROUTE_REAGENTS]
    if COLLECT:
        return
    # Forward: every state within `steps`, and every move out of it.
    depth = {s0: 0}
    edges: dict[str, dict[str, tuple[list[str], str | None]]] = {}
    frontier = [s0]
    for d in range(steps):
        nxt = []
        for s in frontier:
            edges[s] = {r: (pure_step(s, r) if pure else route_step(s, r)) for r in rids}
            for prods, _ in edges[s].values():
                for p in prods:
                    if p not in depth:
                        depth[p] = d + 1
                        nxt.append(p)
        frontier = sorted(nxt)
    # Backward: how many steps each state is from the goal (only through states seen above).
    dist = {g: 0} if g in depth else {}
    for _ in range(steps):
        for s, moves in edges.items():
            for prods, _ in moves.values():
                for p in prods:
                    if p in dist and dist.get(s, 99) > dist[p] + 1:
                        dist[s] = dist[p] + 1
    if s0 not in dist or dist[s0] > steps:
        fail(f"{id}: the model reaches no route to the target in {steps} steps")
        return
    # Every accepted route: reagent sequences of exactly `steps` picks whose products keep a branch on the way.
    sols: list[list[str]] = []

    def walk(s: str, left: int, path: list[str]) -> None:
        if s == g and left == 0:
            sols.append(list(path))
            return
        if left == 0 or s not in edges:
            return
        for r in rids:
            for p in edges[s][r][0]:
                if dist.get(p, 99) <= left - 1:
                    walk(p, left - 1, path + [r])
                    break
    walk(s0, steps, [])
    if intended not in sols:
        fail(f"{id}: the taught route {intended} is not one the model accepts ({sols})")
    # Store only what a student can meet: the states on some accepted route (with all their moves),
    # and the products of a first wrong step out of them (grading stops there).
    on_path = {s for s in edges if dist.get(s, 99) + depth[s] <= steps}
    # The taught route's rings, so a dead end can be explained by the taught step it breaks.
    taught = [s0]
    for i, r in enumerate(intended):
        nxt_s = [p for p in edges[taught[-1]][r][0] if dist.get(p, 99) <= steps - i - 1]
        taught.append(nxt_s[0])
    keep = set(on_path) | {g}
    moves_out: dict[str, dict] = {}
    for s in sorted(on_path):
        moves_out[s] = {}
        for r in rids:
            prods, why = edges[s][r]
            keep |= set(prods)
            mv: dict = {"to": prods}
            if why:
                lint_copy(f"{id} note {r}", why, CAPS["why"])
                mv["note"] = why
            elif prods and all(dist.get(p, 99) > steps - depth[s] - 1 for p in prods) and s in taught[:-1]:
                k = taught.index(s)
                remaining = list(intended[k:])
                if r in remaining:
                    remaining.remove(r)
                # Every ring the step makes must break the same way, or the note would be true of one only.
                notes = {lookahead_note(pr, remaining, g, taught[1:-1], r) for pr in prods}
                ahead = notes.pop() if len(notes) == 1 else None
                if not ahead and r == "desulf" and len(prods) == 1 and prods[0] in taught[:k + 1]:
                    ahead = f"That takes the SO₃H off before the step it was blocking for, so the ring is back to {ring_name(prods[0])}."
                if not ahead and depth[s] == steps - 1:
                    ahead = LAST_STEP_NOTE
                if ahead:
                    lint_copy(f"{id} ahead {r}", ahead, CAPS["why"])
                    mv["ahead"] = ahead
            moves_out[s][r] = mv
    order = sorted(keep, key=lambda x: (depth.get(x, 99), x))
    key = {smi: f"s{i}" for i, smi in enumerate(order)}
    spec = {
        "kind": "route", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief,
        "start": key[s0], "goal": key[g], "steps": steps,
        "reagents": [{"id": r, "text": t, "group": grp} for r, t, grp in ROUTE_REAGENTS],
        "states": {key[smi]: {"smiles": smi, "figure": figure(smi), **({"name": start[1]} if smi == s0 else {"name": goal[1]} if smi == g else {})} for smi in order},
        "moves": {key[s]: {r: {**mv, "to": [key[p] for p in mv["to"]]} for r, mv in rs.items()} for s, rs in moves_out.items()},
        "toGoal": {key[s]: dist[s] for s in order if s in dist},
        "solutions": sols,
        "intended": intended,
    }
    POOLS.setdefault(node, []).append({
        "id": id, "item": {"kind": "route", "spec": spec}, "explanation": explanation,
        "provenance": provenance + f" Accepted routes found by the model: {len(sols)}.", "placeholder": True,
    })


def synthesis_routes() -> None:
    """The plan's three u3-synthesis gaps plus three more (10 Dec), as route questions (Q12). Easier first: the two-step routes, then the three-step ones."""
    node, sec = "u3-synthesis", "16.11"
    route(node, "u3-syn-route-acylnitro",
          "Make 3-nitroacetophenone from benzene in two steps. Pick each step's reagents.",
          "The acetyl group is meta to the NO₂. Ask which group must go on first.",
          (S("benzene"), N("benzene")), ("CC(=O)c1cccc([N+](=O)[O-])c1", "3-nitroacetophenone", "1-(3-nitrophenyl)ethan-1-one"),
          2, ["ac", "no2"],
          "Acylate first, then nitrate. The acetyl group is a meta director, so the NO₂ lands meta to it. Nitrating first fails, since Friedel-Crafts does not work on nitrobenzene.",
          prov("every step run through Rules 1, 2 and 4 and the Friedel-Crafts failure convention", sec, ROUTE_CONV), 2)
    route(node, "u3-syn-route-nitroacid",
          "Make 4-nitrobenzoic acid from toluene in two steps. Pick each step's reagents.",
          "The NO₂ is para to the COOH, and COOH sends groups meta. Direct while the group is still CH₃.",
          (S("toluene"), N("toluene")), ("O=C(O)c1ccc([N+](=O)[O-])cc1", "4-nitrobenzoic acid"),
          2, ["no2", "kmno4"],
          "Nitrate while the CH₃ still sends groups ortho and para, take the para product, then oxidise the CH₃ to COOH with KMnO₄. Oxidising first gives benzoic acid, which sends the NO₂ meta.",
          prov("every step run through Rules 1 and 2 and the benzylic oxidation edit; para taken from the o/p pair", sec, ROUTE_CONV), 2)
    # 10 Dec 2026 (critic round 3: three routes against Chad's Prep 18.7's worked set): a cation shift to dodge,
    # a meta director that has to come off, and a blocking group for a pure ortho product.
    route(node, "u3-syn-route-propyl",
          "Make propylbenzene from benzene in two steps. Pick each step's reagents.",
          "A propyl cation shifts before it bonds. An acyl cation does not.",
          (S("benzene"), N("benzene")), ("CCCc1ccccc1", "propylbenzene"),
          2, ["etco", "zn"],
          "Acylate with CH₃CH₂COCl and AlCl₃, then turn the C=O into CH₂ with Zn(Hg) and HCl. The acyl cation cannot shift, so the chain stays straight. CH₃CH₂CH₂Cl would shift to a 2° cation and give isopropylbenzene.",
          prov("every step run through Rule 4 (Friedel-Crafts with one shift) and the C=O to CH2 edit", sec, ROUTE_CONV), 2)
    route(node, "u3-syn-route-bromoaniline",
          "Make 3-bromoaniline from benzene in three steps. Pick each step's reagents.",
          "Br is meta to the NH₂, and NH₂ sends groups ortho and para. Which group points meta first.",
          (S("benzene"), N("benzene")), ("Nc1cccc(Br)c1", "3-bromoaniline"),
          3, ["no2", "br", "sn"],
          "Nitrate, brominate while the NO₂ still sends Br meta, then reduce the NO₂ to NH₂. The amine goes on last, because it would steer every step after it toward ortho and para.",
          prov("every step run through Rules 1 and 2 and the nitro reduction edit", sec, ROUTE_CONV), 3)
    route(node, "u3-syn-route-bromopropyl",
          "Make 1-bromo-3-propylbenzene from benzene in three steps. Pick each step's reagents.",
          "Br is meta to the propyl group, and a propyl group sends groups ortho and para.",
          (S("benzene"), N("benzene")), ("CCCc1cccc(Br)c1", "1-bromo-3-propylbenzene"),
          3, ["etco", "br", "zn"],
          "Acylate, brominate while the C=O still sends Br meta, then turn the C=O into CH₂ with Zn(Hg) and HCl. Reducing before brominating leaves a propyl group, which sends Br ortho and para.",
          prov("every step run through Rules 1, 2 and 4 and the C=O to CH2 edit", sec, ROUTE_CONV), 3)
    route(node, "u3-syn-route-block",
          "Make pure 2-bromotoluene from toluene in three steps. Pick each step's reagents.",
          "Br₂ alone gives ortho and para together. Hold the para seat with a group that comes off.",
          (S("toluene"), N("toluene")), ("Cc1ccccc1Br", "2-bromotoluene", "1-bromo-2-methylbenzene"),
          3, ["so3", "br", "desulf"],
          "Sulfonate, so SO₃H takes the para seat. Brominate, and both groups send Br to the seat beside the CH₃. Then hot dilute acid takes the SO₃H off, leaving only the ortho product.",
          prov("every step run through Rules 1, 2 and 4 and desulfonation; a step giving two rings is not used", sec, ROUTE_CONV + "; " + PARA_CONV),
          3, concepts=("protecting_group_strategy",), pure=True)
    # Produce order, easier first: the two-step drawing, the three routes, then the three-step drawing last.
    pool = POOLS[node]
    routes = [e for e in pool if e["item"]["kind"] == "route"]
    for e in routes:
        pool.remove(e)
    at = [i for i, e in enumerate(pool) if e.get("id") == "u3-syn-draw-pentyl"]
    if len(at) != 1:
        fail("synthesis_routes: u3-syn-draw-pentyl not found")
        return
    pool[at[0]:at[0]] = routes


def dec04_hetero_draw() -> None:
    """The plan's u3-het-draw (5 Dec 2026): the major product of one substitution, the site from the ring-N walk."""
    node = "u3-hetero-eas"
    pyrrole = "c1cc[nH]c1"
    c2, c3 = ring_n_sigma_forms(pyrrole, ring_c_at(pyrrole, 2)), ring_n_sigma_forms(pyrrole, ring_c_at(pyrrole, 3))
    best, other = (2, 3) if c2["total"] > c3["total"] else (3, 2)
    ans = attach(pyrrole, ring_c_at(pyrrole, best), "Br")
    miss = attach(pyrrole, ring_c_at(pyrrole, other), "Br")
    draw(node, "u3-het-draw", "Pyrrole takes one Br at its best carbon. Draw the product.",
         "Pick the carbon whose cation has more forms, then put the Br there.",
         structure(pyrrole, "pyrrole", "pyrrole"),
         ans, "2-bromo-1H-pyrrole",
         f"Attack at C2 gives a cation with {c2['total']} forms and attack at C3 only {c3['total']}, so the Br goes on C2, next to the N.",
         "Number from the N: C2 is the carbon beside it. Keep the N-H.",
         "Same method as on benzene: attack each carbon, count the cation's forms, and the site with more forms wins. For pyrrole that is C2, beside the N.",
         prov_het(f"ring-N walk on pyrrole: C2 {c2['total']} forms, C3 {c3['total']}; product built with RDKit"),
         [("c3", miss, "3-bromo-1H-pyrrole", f"That is attack at C3, whose cation has only {c3['total']} forms. C2 attack spreads the + further.")],
         level=3, concepts=("resonance_delocalisation",))


def dec04_quiz_b_mech() -> None:
    """The plan's u3-qb-mech, as a pick-the-drawn-structure item (owner default Q11: charged drawings stay picked, not drawn)."""
    sec = "16.2"
    bn = "N#Cc1ccccc1"
    m = mol(bn)
    r = substituents(bn)[0][0]
    meta = sigma_at(bn, "meta")
    para = sigma_at(bn, "para")
    good_plus = [p for p in meta["plus_carbons"] if relation(m, meta["attack"], p) == "para"][0]
    good = meta["form_smiles"][good_plus]
    ipso = para["form_smiles"].get(r)
    prod = only_one(eas_major(bn, "Br"), "u3-qb-mech product")
    ok = ipso is not None and canon(ipso) not in {canon(x) for x in meta["form_smiles"].values()} and r not in meta["plus_carbons"]
    mcq(QB, "u3-qb-mech", "Br₂ and FeBr₃ attack benzonitrile at meta. Pick a form of the step 1 cation.",
        [("ok", "+ straight across from the new C-Br", "The ring's pi pair bonds to Br+, and the + lands ortho and para to that carbon. This is one of the three forms."),
         ("ipso", "+ on the carbon holding the CN", "That form belongs to para attack. A meta attack never puts the + beside the CN group."),
         ("prod", "The neutral ring with Br on it", "That is the product after step 2, when a base takes the H+ off the sp3 carbon and the ring is restored.")],
        "ok" if ok else None, "ok",
        "Step 1 of EAS makes the cation: the new C-Br carbon goes sp3 and the + spreads to the carbons ortho and para to it. Draw all three forms. Step 2 removes the H+ and gives the neutral product.",
        prov(f"sigma complex walk on benzonitrile: meta attack + carbons {meta['plus_carbons']}, never the CN carbon {r}; product by Rule 2", sec),
        structure(bn, N("benzonitrile") if "benzonitrile" in C else "benzonitrile", "benzonitrile + Br₂, FeBr₃", marks=[meta["attack"]]),
        tiles={"ok": named(good, "a meta-attack form", check=False),
               "ipso": named(ipso or good, "+ beside the CN", check=False),
               "prod": named(prod, "3-bromobenzonitrile")},
        level=2, concepts=("resonance_delocalisation",))


# 5 Dec 2026 (orgo2-dec04, piece units-2-3): the plan's chosen 20-question unit exam (UNIT-3-PLAN "Unit exam
# sources"), one list per stage so the run interleaves them and ends on Stage D's route question. Side quests stay
# off the base exam, as the owner's 24 Oct rule asks: the plan's u3-bbr-propyl and u3-bir-anisole are lent by their
# side quests through EXAM_LENDS (beats/practice/pools.ts) only when a syllabus covers them. Swaps from the plan,
# each reversible: u3-acyl-draw-chloro, u3-ch2-draw and u3-exam-space-u1-allylic were never built, and
# u3-exam-match-toluene sits in U3_UNWIRED, so u3-halo-pxylene, u3-ch2-wk, u3-dir-compete, u3-syn-isomer,
# u3-flip-draw-mcba and the route question u3-syn-route-bromoaniline fill their places.
EXAM_SOURCES = [
    ["u3-dir-ladder-rate", "u3-aren-anisole", "u3-dir-why-nitro", "u3-dir-compete", "u3-two-draw-agree"],
    ["u3-alk-neopentyl", "u3-acyl-fails", "u3-nit-second", "u3-sul-formula", "u3-halo-pxylene"],
    ["u3-ch2-why", "u3-box-tbu", "u3-nred-dinitro", "u3-ch2-wk"],
    ["u3-blk-anisole", "u3-seq-mnba", "u3-syn-propylaniline", "u3-syn-isomer", "u3-flip-draw-mcba", "u3-syn-route-bromoaniline"],
]
SIDE_QUESTS = ("u3-hetero-eas", "u3-gk", "u3-benzylic-br", "u3-birch")


def check_exam() -> None:
    def eid(e: dict) -> str:
        return e["beat"]["id"] if e.get("__match__") else e["id"]
    where = {eid(e): node for node, pool in POOLS.items() for e in pool}
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        fail("U3_EXAM_SOURCES must be 20 distinct ids")
    for x in flat:
        node = where.get(x)
        if node is None or node == "u3-exam":
            fail(f"exam id {x} is not a played pool entry")
        elif node in SIDE_QUESTS:
            fail(f"exam id {x} is from the side quest {node}")


def build() -> None:
    run_class_fixtures()
    node_arenium()
    node_halo()
    node_nitration()
    node_sulfo()
    node_fc_acyl()
    node_gk()
    node_directing()
    node_activation()
    node_two_groups()
    node_hetero_eas()
    node_blocking()
    node_nitro_red()
    node_c_to_ch2()
    node_sequencing()
    node_seq_flip()
    node_synthesis()
    synthesis_routes()
    node_fc_alkyl()
    node_benzylic_br()
    node_benzylic_ox()
    node_birch()
    exam_boards()
    quiz_a()
    quiz_b()
    quiz_c()
    quiz_d()
    dec04_hetero_draw()
    dec04_quiz_b_mech()
    # Quiz B mixes its ideas: no more than three Friedel-Crafts items in a row, production last.
    reorder(QB, ["u3-qb-reagent", "u3-qb-start", "u3-qb-why-acyl", "u3-qb-sulfo-back", "u3-qb-space-u1-shift",
                 "u3-qb-space-directing", "u3-qb-fc-fails", "u3-qb-mech", "u3-qb-draw-acyl"])
    check_names()
    check_exam()
    for node, entries in POOLS.items():
        # directing carries the reasoning pass, the unit's hardest transfer; synthesis carries six route questions (10 Dec)
        cap = 14 if node in ("u3-directing", "u3-synthesis") else 12
        # 30 Nov: the plan's split moved the two flip routes to u3-seq-flip, leaving u3-sequencing four pool
        # items. Its lesson also plays two authored MCQs, a board and a synthesis gap (beats/), so four stands.
        floor = 4 if node == "u3-sequencing" else 6
        if node != "u3-exam" and not floor <= len(entries) <= cap:
            fail(f"{node}: {len(entries)} items, outside {floor} to {cap}")
    # The right answer should not sit in one slot every time.
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.6:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 3 (electrophilic aromatic substitution) problem pools, a DRAFT.
 * GENERATED by scripts/u3_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (a substituent
 * classifier, ring path relations, a sigma complex walk, and reaction edits,
 * all canonicalised by RDKit; every name read back by OPSIN), and the script
 * refuses to write this file when an authored key disagrees with what it
 * derived. Where an answer rests on an authored convention RDKit cannot check,
 * the entry's provenance says so.
 *
 * The rate ladder (u3-dir-ladder-rate) and the class board
 * (u3-dir-match-class) play in u3-directing's lesson since the 23 Oct audit
 * (top-25 #14): a lesson plays a pool ladder on its order step and a pool
 * board on its connect step (beats/template.ts). U3_UNWIRED keeps the rest
 * under `u3-exam`, which is not a map node, so nothing plays them yet: the
 * second rate ladder and the two sequencing boards.
 *
 * Ladders are built with createProblem and createOrderingAnswer exactly as
 * content/u2/pools.ts does; match boards go through buildMatchBoard, the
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
import type { PoolEntry, UnitPools } from "../u1/types";
'''


def ladder_helpers() -> str:
    """The ladder() and match() helpers, the same text content/u2/pools.ts carries."""
    src = (REPO / "src" / "game" / "content" / "u2" / "pools.ts").read_text(encoding="utf-8")
    start = src.index("interface Expl {")
    end = src.index("export const U2_POOLS")
    body = src[start:end]
    return body.replace('"u2-pool"', '"u3-pool"')


def ts(value) -> str:
    return json.dumps(pretty(value), ensure_ascii=False, indent=2)


def emit_table(name: str, nodes: list[str], doc: str) -> list[str]:
    out = [doc, f"export const {name}: UnitPools = {{"]
    for node in nodes:
        entries = POOLS[node]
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
    return out


def emit() -> str:
    out = [HEADER, ladder_helpers()]
    lessons = [n for n in POOLS if n != "u3-exam"]
    out += emit_table("U3_POOLS", lessons, "/** Lesson pools keyed by map node id. Each lesson plays its MCQs, and u3-directing its ladder and board too (beats/practice/pools.ts). */")
    out += emit_table("U3_UNWIRED", ["u3-exam"], "/** Ladders and boards drafted for the checkpoint. Nothing plays them yet: see the header. */")
    out.append("/** The Unit 3 exam's 20 chosen entries (UNIT-3-PLAN, 5 Dec 2026), one list per stage, never a side quest. */")
    out.append("export const U3_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(EXAM_SOURCES) + ");\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U3_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U3_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U3_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def main() -> int:
    global COLLECT
    COLLECT = True
    try:
        build()
    except Exception:  # the collecting pass runs on placeholder structures; only the names matter
        pass
    COLLECT = False
    prefetch_opsin()
    reset()
    build()
    if FAILURES:
        print("REFUSED. Nothing written:")
        for f in FAILURES:
            print("  " + f)
        return 1
    text = emit()
    if EM_DASH in text:
        print("REFUSED: an em dash reached the output")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    total = 0
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
        total += len(entries)
    print(f"total: {total}")
    print("answer slot spread: " + ", ".join(f"{s}: {CORRECT_INDEX.count(s)}" for s in range(4)))
    print("entries resting on an authored convention:")
    for k, v in CONVENTIONS.items():
        print(f"  {k}: {v}")
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
