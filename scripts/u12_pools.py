"""
Unit 12 (pericyclic reactions) problem pools, a DRAFT, derived with RDKit.

Run:     PYTHONIOENCODING=utf-8 python scripts/u12_pools.py   (--check compares only)
Writes:  src/game/content/u12/pools.ts (never edit it by hand: edit the specs
         below and rerun).

Built 10 Dec 2026 (orgo2-dec04, piece units-10-13, round 2): until now every
Unit 12 node opened "This lesson is still being written". The figure, name
check and copy lint basics are reused from scripts/u13_pools.py (imported as
`g`, nothing there changes). Every entry is `placeholder: true`.

Four lessons, each opening on a worked example whose steps are shown, then
harder questions in turn:
  u12-da       Diels-Alder as a pericyclic reaction: reactivity, s-cis,
               stereospecific, endo, regiochemistry, why heat allows it.
  u12-electro  electrocyclic ring closing and opening, con or dis, heat or light.
  u12-cope     the Cope and oxy-Cope [3,3] shifts.
  u12-claisen  the Claisen [3,3] shift, aliphatic and aromatic.
Unit 1 already teaches Diels-Alder at length (u1-da to u1-da-3d); u12-da
revisits it in the orbital-symmetry frame and adds regiochemistry.

THE MODEL. Each answer is a graph edit or a computed property; the script
never types a product SMILES.

DA.  Diels-Alder: reaction SMARTS joins diene C1 and C4 to the two dienophile
     carbons; C2=C3 becomes the new pi bond. Every orientation is made.
CIS. Cis or trans on a ring: the molecule is embedded in 3-D (ETKDG, fixed
     seed) and the two substituent atoms are compared against the ring's mean
     plane. Same side is cis.
SUP. Suprafacial on the dienophile (OpenStax 14.5, 30.6): the product keeps
     the dienophile's cis or trans. The run picks the ring stereoisomer whose
     CIS reading matches the dienophile's Z or E, read by RDKit.
ENDO. Endo or exo in a bicyclo[2.2.1]heptene: in the 3-D model, a substituent
     nearer the C=C bridge than the one-carbon bridge is endo. OpenStax 14.5:
     cyclopentadiene and maleic anhydride give the endo adduct only.
SC.  s-cis: the diene is embedded (MMFF); a diene whose central single bond is
     in a ring is locked, and its C1-C2-C3-C4 dihedral says s-cis (under 30
     degrees) or s-trans (over 150).
EWG. A dienophile is activated when a C=O or C#N carbon sits on an alkene
     carbon (OpenStax 14.5 lists propenal, propenenitrile, maleic anhydride).
REG. Regiochemistry, the resonance reading of Houk's frontier-orbital rule
     (J. Am. Chem. Soc. 1973, 95, 4092, doi:10.1021/ja00793a069, looked up on
     Crossref 10 Dec 2026, abstract level): a donor O on the diene puts the
     most negative terminus at an odd number of bonds from its carbon along
     the diene; a C=O on the dienophile puts the positive carbon two bonds
     from the carbonyl carbon. These two carbons bond. The run checks that
     1-donor dienes give the 1,2 ("ortho") and 2-donor dienes the 1,4 ("para")
     product. OpenStax does not cover regiochemistry; this is the cited rule.
EL.  Electrocyclic: count the pi pairs that take part. Heat: even is
     conrotatory, odd disrotatory; light reverses it (OpenStax 30.3, 30.4).
     A terminal substituent is "outside" when its double bond is E (RDKit
     CIP). Disrotatory keeps outside-outside cis; conrotatory makes it trans.
     The product stereoisomer is picked by CIS. The run reproduces every
     named OpenStax 30.2 example before it writes a thing.
S33. [3,3]: SMARTS breaks the 3-4 sigma bond of a 1,5-diene (or allyl vinyl
     ether), bonds C1 to C6 and moves both pi bonds (OpenStax 30.8). An enol
     product becomes its carbonyl; a ring dienone becomes the phenol only when
     RDKit reads the phenol ring as aromatic. The run checks OpenStax's named
     cases: allyl phenyl ether gives o-allylphenol; hexa-1,5-dien-3-ol gives
     hex-5-enal.

Names. Every drawn structure is named and OPSIN reads the name back as the
drawing's constitution. Stereo is read from the 3-D model, never from a name.

SOURCES. OpenStax Organic Chemistry (CC BY-NC-SA 4.0) sections 14.5, 30.2,
30.3, 30.6 and 30.8, read on 10 Dec 2026 to check each rule an item states.
No wording or problem was copied.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from formula_text import pretty
from rdkit import Chem
from rdkit.Chem import AllChem
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers, StereoEnumerationOptions

sys.path.insert(0, str(Path(__file__).resolve().parent))
import u13_pools as g  # noqa: E402  figure, OPSIN name checks, copy lint

REPO = g.REPO
OUT = REPO / "src" / "game" / "content" / "u12" / "pools.ts"
SCRIPT = "scripts/u12_pools.py"
READ = "read on 10 Dec 2026 to check the rule this item states; no wording copied"
HOUK = "Houk, J. Am. Chem. Soc. 1973, 95, 4092 (doi:10.1021/ja00793a069)"

S145, S302, S303, S306, S307, S308 = "section 14.5", "section 30.2", "section 30.3", "section 30.6", "section 30.7", "section 30.8"

DA_C = ("diels_alder_geometry",)
DA_T = ("diels_alder",)
MO = ("conjugation_and_mo",)
BOND = ("structure_and_bonding",)

SUP_CONV = "the dienophile adds suprafacially, so its cis or trans pattern is kept in the ring (OpenStax 14.5, 30.6)"
ENDO_CONV = "the endo adduct forms, as cyclopentadiene and maleic anhydride show (OpenStax 14.5)"
REG_CONV = ("a 1-donor diene gives the 1,2 product and a 2-donor diene the 1,4 product: the diene's most negative end "
            "bonds the dienophile's positive end (" + HOUK + ")")
EL_CONV = ("thermal electrocyclic: an even number of pi pairs turns conrotatory, an odd number disrotatory; light "
           "reverses both (OpenStax 30.3)")
CYC_CONV = "thermal cycloaddition with an odd number of pi pairs is suprafacial and allowed; an even number needs light (OpenStax 30.6, Table 30.2)"
SIG_CONV = ("a sigmatropic shift follows the cycloaddition rule: with heat an odd number of pairs moves suprafacially, an even "
            "number antarafacially; light reverses both (OpenStax 30.7, Table 30.3)")
DON_CONV = ("a donor on the diene raises its HOMO and speeds the reaction with a poor dienophile; a withdrawing group lowers it ("
            + HOUK + ")")
S33_CONV = "a [3,3] shift breaks the 3-4 sigma bond, joins C1 to C6 and moves both pi bonds (OpenStax 30.8)"

POOLS: dict[str, list[dict]] = {}
VISUALS: dict[str, dict] = {}
TILES: dict[str, dict] = {}
IDS: set[str] = set()
CORRECT_INDEX: list[int] = []
FAILURES: list[str] = []
NAME_CHECKS: list[tuple[str, str, str]] = []


def check_names() -> None:
    """OPSIN reads each name; its constitution must be the drawing's (stereo is read from the 3-D model)."""
    got = g.run_opsin([n for _, n, _ in NAME_CHECKS])
    for (smi, name, where), back in zip(NAME_CHECKS, got):
        if not back or flat(back) != flat(smi):
            fail(f"{where}: OPSIN reads '{name}' as {back or 'nothing'}, the drawing is {smi}")


def fail(msg: str) -> None:
    FAILURES.append(msg)


def prov(what: str, section: str, convention: str | None = None) -> str:
    tail = f" Rests on an authored convention: {convention}." if convention else ""
    return f"{SCRIPT}: {what}. OpenStax Organic Chemistry {section} (CC BY-NC-SA), {READ}.{tail}"


# ---------------------------------------------------------------------------
# Basics
# ---------------------------------------------------------------------------

def mol(smi: str) -> Chem.Mol:
    return g.mol(smi)


def canon(smi: str) -> str:
    return g.canon(smi)


def flat(smi: str) -> str:
    m = Chem.Mol(mol(smi))
    Chem.RemoveStereochemistry(m)
    return Chem.MolToSmiles(m)


def sanitized(m: Chem.Mol) -> Chem.Mol:
    m = Chem.Mol(m)
    for a in m.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    return m


def run(rxn_smarts: str, *reactants: str) -> list[Chem.Mol]:
    """Every product of a reaction SMARTS, each sanitized, with 'old_mapno' kept on mapped atoms."""
    rxn = AllChem.ReactionFromSmarts(rxn_smarts)
    mols = []
    for s in reactants:
        m = Chem.Mol(mol(s))
        Chem.Kekulize(m, clearAromaticFlags=True)
        mols.append(m)
    out = []
    for prods in rxn.RunReactants(tuple(mols)):
        p = Chem.RWMol(prods[0])
        try:
            out.append(sanitized(p.GetMol()))
        except Exception:  # noqa: BLE001  a match that makes no real molecule
            continue
    return out


def unique_flat(ms: list[Chem.Mol]) -> list[str]:
    return sorted({flat(Chem.MolToSmiles(m)) for m in ms})


def embed(m: Chem.Mol, seed: int = 7) -> Chem.Mol:
    mh = Chem.AddHs(m)
    if AllChem.EmbedMolecule(mh, randomSeed=seed) != 0:
        raise ValueError(f"no 3-D model for {Chem.MolToSmiles(m)}")
    AllChem.MMFFOptimizeMolecule(mh)
    return mh


def stereo_isomers(m: Chem.Mol) -> list[Chem.Mol]:
    m = Chem.Mol(m)
    Chem.RemoveStereochemistry(m)
    opts = StereoEnumerationOptions(onlyUnassigned=True, unique=True)
    out = []
    for iso in EnumerateStereoisomers(m, options=opts):
        Chem.AssignStereochemistry(iso, cleanIt=True, force=True)
        out.append(iso)
    return out


def ring_side(mh: Chem.Mol, ring: tuple[int, ...], atom: int) -> float:
    conf = mh.GetConformer()
    pts = np.array([list(conf.GetAtomPosition(i)) for i in ring])
    centre = pts.mean(axis=0)
    _, _, vt = np.linalg.svd(pts - centre)
    normal = vt[2]
    return float(np.dot(np.array(list(conf.GetAtomPosition(atom))) - centre, normal))


def is_cis(m: Chem.Mol, ring: tuple[int, ...], a: int, b: int) -> bool:
    """Rule CIS on one stereoisomer: substituent atoms a and b against the ring's mean plane."""
    mh = embed(m)
    return (ring_side(mh, ring, a) > 0) == (ring_side(mh, ring, b) > 0)


def smallest_ring_with(m: Chem.Mol, atoms: list[int]) -> tuple[int, ...]:
    rings = [r for r in m.GetRingInfo().AtomRings() if all(x in r for x in atoms)]
    if not rings:
        raise ValueError("no ring holds those atoms")
    return min(rings, key=len)


def side_atoms(m: Chem.Mol, ring: tuple[int, ...], at: int) -> list[int]:
    return [n.GetIdx() for n in m.GetAtomWithIdx(at).GetNeighbors() if n.GetIdx() not in ring]


def pick_cis(m: Chem.Mol, c1: int, c2: int, want_cis: bool) -> str:
    """The stereoisomer of m (same atom indices) whose substituents on c1 and c2 are cis (or trans), by rule CIS.
    Each carbon must carry exactly one ring-external heavy atom. Returns one enantiomer's SMILES."""
    ring = smallest_ring_with(m, [c1, c2])
    s1, s2 = side_atoms(m, ring, c1), side_atoms(m, ring, c2)
    if len(s1) != 1 or len(s2) != 1:
        raise ValueError("each carbon needs one substituent")
    hits = set()
    for iso in stereo_isomers(m):
        # a SMILES round trip with the four atoms tagged, so the 3-D model is built from a clean molecule
        tagged = Chem.Mol(iso)
        for k, i in enumerate((c1, c2, s1[0], s2[0]), start=1):
            tagged.GetAtomWithIdx(i).SetAtomMapNum(k)
        fresh = Chem.MolFromSmiles(Chem.MolToSmiles(tagged))
        at = {a.GetAtomMapNum(): a.GetIdx() for a in fresh.GetAtoms() if a.GetAtomMapNum()}
        for a in fresh.GetAtoms():
            a.SetAtomMapNum(0)
        fresh = Chem.MolFromSmiles(Chem.MolToSmiles(fresh, canonical=False))
        ring2 = smallest_ring_with(fresh, [at[1], at[2]])
        if is_cis(fresh, ring2, at[3], at[4]) == want_cis:
            hits.add(canon(Chem.MolToSmiles(fresh)))
    hits = sorted(hits)
    if not hits:
        raise ValueError("no stereoisomer fits")
    return hits[0]


def mapped(m: Chem.Mol, mapno: int) -> int:
    for a in m.GetAtoms():
        if a.HasProp("old_mapno") and a.GetIntProp("old_mapno") == mapno:
            return a.GetIdx()
    raise ValueError(f"map {mapno} not found")


def ez_of(smi: str) -> list[str]:
    """CIP E or Z of each stereo double bond, in bond order."""
    m = mol(smi)
    from rdkit.Chem import rdCIPLabeler
    rdCIPLabeler.AssignCIPLabels(m)
    return [b.GetProp("_CIPCode") for b in m.GetBonds() if b.HasProp("_CIPCode")]


# ---------------------------------------------------------------------------
# The Unit 12 rules
# ---------------------------------------------------------------------------

DA_RXN = "[C:1]=[C:2][C:3]=[C:4].[C:5]=[C:6]>>[C:1]1[C:2]=[C:3][C:4][C:5][C:6]1"


def diels_alder(diene: str, dienophile: str) -> list[Chem.Mol]:
    """Rule DA, every orientation, product atoms carrying old_mapno (5 and 6 are the dienophile carbons)."""
    return run(DA_RXN, diene, dienophile)


def da_flat(diene: str, dienophile: str) -> list[str]:
    return unique_flat(diels_alder(diene, dienophile))


def da_suprafacial(diene: str, dienophile: str) -> str:
    """Rules DA, SUP and CIS: the one ring stereoisomer the dienophile's E or Z gives."""
    ez = ez_of(dienophile)
    if len(ez) != 1:
        raise ValueError("dienophile needs one stereo double bond")
    # The two substituents on a 1,2-disubstituted alkene: Z puts the higher-priority groups cis. For
    # CH(R1)=CH(R2) the higher priority on each carbon is its only non-H group, so Z is cis.
    p = diels_alder(diene, dienophile)[0]
    return pick_cis(p, mapped(p, 5), mapped(p, 6), want_cis=(ez[0] == "Z"))


def endo_exo(smi: str) -> dict[str, str]:
    """Rule ENDO on each stereoisomer of a bicyclo[2.2.1]hept-2-ene adduct. Returns {'endo': smi, 'exo': smi}
    for the isomers whose two substituents sit on one face (cis); trans isomers are left out."""
    base = mol(smi)
    ri = base.GetRingInfo()
    alkene = [b for b in base.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE and b.IsInRing()
              and all(base.GetAtomWithIdx(x).GetSymbol() == "C" for x in (b.GetBeginAtomIdx(), b.GetEndAtomIdx()))]
    if len(alkene) != 1:
        raise ValueError("needs one ring C=C")
    ab = (alkene[0].GetBeginAtomIdx(), alkene[0].GetEndAtomIdx())
    heads = [n.GetIdx() for x in ab for n in base.GetAtomWithIdx(x).GetNeighbors() if n.GetIdx() not in ab]
    # the one-carbon bridge: a CH2 bonded to both bridgeheads
    bridge = [a.GetIdx() for a in base.GetAtoms() if a.GetSymbol() == "C" and a.GetDegree() == 2
              and all(h in [n.GetIdx() for n in a.GetNeighbors()] for h in heads)]
    if len(heads) != 2 or len(bridge) != 1:
        raise ValueError("not a bicyclo[2.2.1]hept-2-ene")
    # the two-carbon saturated bridge: ring carbons bonded to a bridgehead that are not the alkene or the CH2
    sat = [n.GetIdx() for h in heads for n in base.GetAtomWithIdx(h).GetNeighbors()
           if n.GetIdx() not in ab and n.GetIdx() not in bridge and ri.NumAtomRings(n.GetIdx()) >= 1
           and n.GetSymbol() == "C"]
    sat = sorted(set(sat))
    if len(sat) != 2:
        raise ValueError("saturated bridge not found")
    out: dict[str, str] = {}
    for iso in stereo_isomers(base):
        try:
            mh = embed(iso)
        except ValueError:  # a bridge RDKit cannot build: no such molecule
            continue
        conf = mh.GetConformer()
        pos = lambda i: np.array(list(conf.GetAtomPosition(i)))  # noqa: E731
        mid = (pos(ab[0]) + pos(ab[1])) / 2
        kinds = []
        for c in sat:
            subs = [n.GetIdx() for n in iso.GetAtomWithIdx(c).GetNeighbors()
                    if n.GetIdx() not in heads and n.GetIdx() not in sat and n.GetAtomicNum() > 1]
            if len(subs) != 1:
                raise ValueError("each bridge carbon needs one substituent")
            s = subs[0]
            kinds.append("endo" if np.linalg.norm(pos(s) - mid) < np.linalg.norm(pos(s) - pos(bridge[0])) else "exo")
        if kinds[0] == kinds[1]:
            out.setdefault(kinds[0], Chem.MolToSmiles(iso))
    return out


def donor_negative_end(diene: str) -> int:
    """Rule REG on a diene with one O donor: the index of the diene terminus at an odd bond count from the O's carbon."""
    m = mol(diene)
    patt = Chem.MolFromSmarts("[C:1]=[C:2][C:3]=[C:4]")
    hits = m.GetSubstructMatches(patt)
    if not hits:
        raise ValueError("no diene")
    c = hits[0]
    donors = [i for i in c if any(n.GetSymbol() == "O" for n in m.GetAtomWithIdx(i).GetNeighbors())]
    if len(donors) != 1:
        raise ValueError("needs one O on the diene")
    k = c.index(donors[0])
    ends = [c[0], c[3]]
    odd = [e for e in ends if abs(c.index(e) - k) % 2 == 1]
    if len(odd) != 1:
        raise ValueError("no single odd terminus")
    return odd[0]


def acceptor_positive_end(dienophile: str) -> int:
    m = mol(dienophile)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[C:1]=[C:2][C:3]=[O]"))
    if not hits:
        raise ValueError("needs C=C-C=O")
    return hits[0][0]


def da_regio(diene: str, dienophile: str) -> str:
    """Rules DA and REG: the one orientation in which the diene's negative end bonds the dienophile's positive end."""
    neg, pos = donor_negative_end(diene), acceptor_positive_end(dienophile)
    rxn = AllChem.ReactionFromSmarts(DA_RXN)
    d, e = mol(diene), mol(dienophile)
    keep = set()
    for prods in rxn.RunReactants((d, e)):
        p = prods[0]
        try:
            p = sanitized(p)
        except Exception:  # noqa: BLE001
            continue
        def find(maps: range, src: int) -> int | None:
            for a in p.GetAtoms():
                if a.HasProp("old_mapno") and a.GetIntProp("old_mapno") in maps and a.GetIntProp("react_atom_idx") == src:
                    return a.GetIdx()
            return None
        x, y = find(range(1, 5), neg), find(range(5, 7), pos)
        if x is not None and y is not None and p.GetBondBetweenAtoms(x, y) is not None:
            keep.add(flat(Chem.MolToSmiles(p)))
    if len(keep) != 1:
        raise ValueError(f"rule REG gives {len(keep)} products")
    return keep.pop()


def diene_lock(diene: str) -> str:
    """Rule SC: 'free', 's-cis' or 's-trans'."""
    m = mol(diene)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[C:1]=[C:2]-[C:3]=[C:4]"))
    if not hits:
        raise ValueError("no diene")
    a, b, c, d = hits[0]
    if not m.GetBondBetweenAtoms(b, c).IsInRing():
        return "free"
    mh = embed(m)
    from rdkit.Chem import rdMolTransforms
    ang = abs(rdMolTransforms.GetDihedralDeg(mh.GetConformer(), a, b, c, d))
    return "s-cis" if ang < 30 else "s-trans" if ang > 150 else "twisted"


def activated(dienophile: str) -> bool:
    """Rule EWG."""
    return mol(dienophile).HasSubstructMatch(Chem.MolFromSmarts("C=C[CX3]=O")) or \
        mol(dienophile).HasSubstructMatch(Chem.MolFromSmarts("C=CC#N"))


def pi_pairs(smi: str, closing: bool) -> int:
    """The pi pairs that take part: a closing polyene's C=C count; an opening ring's C=C count plus the sigma bond."""
    n = sum(1 for b in mol(smi).GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE)
    return n if closing else n + 1


def motion(pairs: int, light: bool) -> str:
    """Rule EL."""
    con = pairs % 2 == 0
    if light:
        con = not con
    return "conrotatory" if con else "disrotatory"


def outside_count(polyene: str) -> tuple[bool, bool]:
    """Rule EL's outside test on the two terminal double bonds, each carrying one methyl: E is outside."""
    ez = ez_of(polyene)
    return (ez[0] == "E", ez[-1] == "E")


def cis_from(mot: str, outs: tuple[bool, bool]) -> bool:
    same = outs[0] == outs[1]
    return same if mot == "disrotatory" else not same


CLOSE6 = "[C:1]=[C:2][C:3]=[C:4][C:5]=[C:6]>>[C:1]1[C:2]=[C:3][C:4]=[C:5][C:6]1"
CLOSE4 = "[C:1]=[C:2][C:3]=[C:4]>>[C:1]1[C:2]=[C:3][C:4]1"


def electro_close(polyene: str, light: bool) -> str:
    rx = CLOSE6 if sum(1 for b in mol(polyene).GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE) == 3 else CLOSE4
    prods = run(rx, polyene)
    if not prods:
        raise ValueError("no ring closure")
    p = prods[0]
    first = 1
    last = 6 if rx == CLOSE6 else 4
    return pick_cis(p, mapped(p, first), mapped(p, last), cis_from(motion(pi_pairs(polyene, True), light), outside_count(polyene)))


def electro_open(ring: str, light: bool) -> str:
    """Rule EL run backwards: the diene whose closing (same conditions) gives this ring stereoisomer."""
    hits = []
    flat_ring = flat(ring)
    m = mol(flat_ring)
    # open the 4-ring: the sigma bond between the two sp3 ring carbons
    ri = m.GetRingInfo()
    ring4 = [r for r in ri.AtomRings() if len(r) == 4]
    if len(ring4) != 1:
        raise ValueError("needs a cyclobutene")
    rw = Chem.RWMol(m)
    sp3 = [i for i in ring4[0] if all(b.GetBondType() == Chem.BondType.SINGLE for b in m.GetAtomWithIdx(i).GetBonds())]
    rw.RemoveBond(sp3[0], sp3[1])
    dbl = [b for b in rw.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE][0]
    dbl.SetBondType(Chem.BondType.SINGLE)
    for x in sp3:
        nb = [n.GetIdx() for n in rw.GetAtomWithIdx(x).GetNeighbors() if n.GetIdx() in ring4[0]][0]
        rw.GetBondBetweenAtoms(x, nb).SetBondType(Chem.BondType.DOUBLE)
    diene = flat(Chem.MolToSmiles(sanitized(rw.GetMol())))
    for iso in stereo_isomers(mol(diene)):
        s = Chem.MolToSmiles(iso)
        try:
            if flat(electro_close(s, light)) == flat_ring and \
                    canon(electro_close(s, light)) in {canon(ring), canon(g.mirror(ring)) if hasattr(g, "mirror") else canon(ring)}:
                hits.append(s)
        except ValueError:
            continue
    return sorted(hits)


def same_ring(a: str, b: str) -> bool:
    """Equal up to the mirror image: a racemic product is drawn as one enantiomer."""
    return canon(a) == canon(b) or canon(a) == canon(g.mirror(b))


COPE = "[C:1]=[C:2][C:3][C:4][C:5]=[C:6]>>[C:3]=[C:2][C:1][C:6][C:5]=[C:4]"
CLAISEN = "[#6:1]=[#6:2][O:3][C:4][C:5]=[C:6]>>[O:3]=[#6:2][#6:1][C:6][C:5]=[C:4]"
ENOL_TO_KETO = "[C:1]=[C:2][OX2H1:3]>>[C:1][C:2]=[O:3]"


def cope(smi: str) -> list[str]:
    """Rule S33 on a 1,5-diene, each enol made its carbonyl."""
    out = set()
    for p in run(COPE, smi):
        s = Chem.MolToSmiles(p)
        if canon(s) == canon(smi):
            continue
        keto = run(ENOL_TO_KETO, s)
        out.add(flat(Chem.MolToSmiles(keto[0])) if keto else flat(s))
    return sorted(out)


def claisen_step(smi: str) -> list[str]:
    """Rule S33 on an allyl vinyl or allyl aryl ether: the first product, before any H moves."""
    return unique_flat(run(CLAISEN, smi))


def aromatize(dienone: str) -> str | None:
    """The phenol a ring dienone becomes when one ring C-H moves its H to O, if RDKit reads that ring aromatic."""
    rx = "[C;R;H1:1][C;R:2]=[O:3]>>[C:1]=[C:2][O:3]"
    for p in run(rx, dienone):
        if any(a.GetIsAromatic() for a in p.GetAtoms()):
            return flat(Chem.MolToSmiles(p))
    return None


def claisen(smi: str) -> list[str]:
    out = set()
    for s in claisen_step(smi):
        ph = aromatize(s)
        out.add(ph if ph is not None else s)
    return sorted(out)


# ---------------------------------------------------------------------------
# Entries (the u13 contract, ids u12-)
# ---------------------------------------------------------------------------

def named(smi: str, name: str, caption: str | None = None) -> dict:
    """A skeletal drawing with wedges; OPSIN must read `name` as the drawing's constitution."""
    NAME_CHECKS.append((flat(smi), name, caption or name))
    return {"figure": g.figure(canon(smi)), "name": caption or name}


def structure(smi: str, name: str, caption: str | None = None, large: bool = True) -> dict:
    v = {"kind": "structure", **named(smi, name, caption)}
    if large:
        v["large"] = True
    return v


def pair(a: tuple[str, str, str], b: tuple[str, str, str]) -> dict:
    return {"kind": "pair", "a": named(*a), "b": named(*b), "large": True}


def with_steps(visual: dict, steps: list[str]) -> dict:
    for s in steps:
        g.lint_copy("worked step", s, g.CAPS["why"])
    return {**visual, "steps": [{"text": s} for s in steps]}


def mcq(node: str, id: str, prompt: str, options: list[tuple[str, str, str]], derived: str | None, correct: str,
        explanation: str, provenance: str, visual: dict, tiles: dict | None = None, brief: str | None = None,
        level: int = 1, concepts: tuple[str, ...] = DA_C) -> None:
    g.lint_copy(f"{id} prompt", prompt, g.CAPS["prompt"])
    g.lint_arith(f"{id} prompt", prompt)
    if brief is not None:
        g.lint_copy(f"{id} brief", brief, g.CAPS["brief"])
    for o, t, w in options:
        g.lint_copy(f"{id} option {o}", t, g.CAPS["option"])
        g.lint_copy(f"{id} why {o}", w, g.CAPS["why"])
    g.lint_copy(f"{id} explanation", explanation)
    if not 3 <= len(options) <= 4:
        fail(f"{id}: {len(options)} options")
    turn = sum(map(ord, id)) % len(options)
    options = options[turn:] + options[:turn]
    if derived is None:
        fail(f"{id}: the script could not derive an answer")
    elif derived != correct:
        fail(f"{id}: authored answer {correct}, derived answer {derived}")
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u12-"):
        fail(f"{id}: ids start u12-")
    IDS.add(id)
    ids = [o for o, _, _ in options]
    if correct in ids:
        CORRECT_INDEX.append(ids.index(correct))
    beat = {"kind": "mcq", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level], "prompt": prompt}
    if brief is not None:
        beat["brief"] = brief
    beat["correctOptionId"] = correct
    beat["options"] = [{"id": o, "text": t, "why": w} for o, t, w in options]
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "mcq", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True})
    VISUALS[id] = visual
    if tiles is not None:
        if set(tiles) != set(ids):
            fail(f"{id}: tiles do not match options")
        TILES[id] = tiles


def lettered(id: str, opts: list[tuple[str, str, str, str]], word: str) -> list[tuple[str, str, str, str]]:
    """Neutral captions lettered in the order the student sees. opts: (id, SMILES, OPSIN name, why)."""
    turn = sum(map(ord, id)) % len(opts)
    return [(oid, s, n, f"{word} {'ABCD'[(k - turn) % len(opts)]}", w) for k, (oid, s, n, w) in enumerate(opts)]


def pick(node: str, id: str, prompt: str, opts: list[tuple[str, str, str, str]], derived: list[str], correct: str,
         explanation: str, provenance: str, visual: dict, word: str = "Product", stereo: bool = False, **kw) -> None:
    """An MCQ whose options are drawn. With stereo, the key is the option equal (up to mirror image) to a derived
    stereoisomer; otherwise the option whose constitution is derived."""
    shown = lettered(id, opts, word)
    if stereo:
        hits = [oid for oid, s, _, _, _ in shown if any(same_ring(s, d) for d in derived)]
    else:
        want = {flat(d) for d in derived}
        hits = [oid for oid, s, _, _, _ in shown if flat(s) in want]
    key = hits[0] if len(hits) == 1 else None
    tiles = {oid: named(s, n, t) for oid, s, n, t, _ in shown}
    mcq(node, id, prompt, [(oid, t, w) for oid, _, _, t, w in shown], key, correct, explanation, provenance, visual,
        tiles=tiles, **kw)


def ask(node: str, id: str, prompt: str, opts: list[tuple[str, str, str]], values: dict[str, object], derived: object,
        correct: str, explanation: str, provenance: str, visual: dict, **kw) -> None:
    hits = [oid for oid, v in values.items() if v == derived]
    mcq(node, id, prompt, opts, hits[0] if len(hits) == 1 else None, correct, explanation, provenance, visual, **kw)


# ---------------------------------------------------------------------------
# Structures, each built from its OPSIN name
# ---------------------------------------------------------------------------

N = {
    "butadiene": "buta-1,3-diene",
    "propenal": "prop-2-enal",
    "acrylonitrile": "prop-2-enenitrile",
    "ethene": "ethene",
    "isobutene": "2-methylprop-1-ene",
    "cp": "cyclopenta-1,3-diene",
    "mtrans": "3-methylidenecyclohex-1-ene",
    "cis_crot": "methyl (2Z)-but-2-enoate",
    "trans_crot": "methyl (2E)-but-2-enoate",
    "fumarate": "dimethyl (2E)-but-2-enedioate",
    "maleic": "furan-2,5-dione",
    "ome1": "(1E)-1-methoxybuta-1,3-diene",
    "ome2": "2-methoxybuta-1,3-diene",
    "t_EZE": "(2E,4Z,6E)-octa-2,4,6-triene",
    "t_EZZ": "(2E,4Z,6Z)-octa-2,4,6-triene",
    "h_EE": "(2E,4E)-hexa-2,4-diene",
    "h_EZ": "(2E,4Z)-hexa-2,4-diene",
    "h_ZZ": "(2Z,4Z)-hexa-2,4-diene",
    "cb": "3,4-dimethylcyclobut-1-ene",
    "chd": "5,6-dimethylcyclohexa-1,3-diene",
    "hexadiene15": "hexa-1,5-diene",
    "me3": "3-methylhexa-1,5-diene",
    "me33": "3,3-dimethylhexa-1,5-diene",
    "dienol": "hexa-1,5-dien-3-ol",
    "hexenal": "hex-5-enal",
    "divinylcb": "1,2-diethenylcyclobutane",
    "chenone": "cyclohex-2-en-1-one",
    "triene135": "(3Z)-hexa-1,3,5-triene",
    "mecp5": "5-methylcyclopenta-1,3-diene",
    "mecp1": "1-methylcyclopenta-1,3-diene",
    "mecp2": "2-methylcyclopenta-1,3-diene",
    "cn2": "buta-1,3-diene-2-carbonitrile",
    "hept": "(3Z,5Z)-hepta-1,3,5-triene",
    "cod": "cycloocta-1,5-diene",
    "hexadiene14": "hexa-1,4-diene",
    "hexadiene13": "hexa-1,3-diene",
    "avether": "3-(ethenyloxy)prop-1-ene",
    "pentenal": "pent-4-enal",
    "apether": "(prop-2-en-1-yloxy)benzene",
    "oallylphenol": "2-(prop-2-en-1-yl)phenol",
    "pallylphenol": "4-(prop-2-en-1-yl)phenol",
    "dienone": "6-(prop-2-en-1-yl)cyclohexa-2,4-dien-1-one",
    "tolylether": "1-methyl-4-(prop-2-en-1-yloxy)benzene",
    "crotylether": "[(2E)-but-2-en-1-yloxy]benzene",
}
SMI: dict[str, str] = {}


def s(key: str) -> str:
    return SMI[key]


def load_names() -> None:
    names = list(N.values())
    got = g.run_opsin(names)
    for (key, name), smi in zip(N.items(), got):
        if not smi:
            raise ValueError(f"OPSIN could not read {name}")
        SMI[key] = canon(smi)


def nm(key: str) -> str:
    return N[key]


# ---------------------------------------------------------------------------
# Self-checks against the named source examples
# ---------------------------------------------------------------------------

def check_sources() -> None:
    # OpenStax 30.2: octatriene closures and cyclobutene openings.
    for tri, light, want_cis, what in ((s("t_EZE"), False, True, "(2E,4Z,6E) heat"),
                                       (s("t_EZZ"), False, False, "(2E,4Z,6Z) heat"),
                                       (s("t_EZE"), True, False, "(2E,4Z,6E) light")):
        prod = electro_close(tri, light)
        if cis_of(prod) != want_cis:
            fail(f"rule EL: {what} should give the {'cis' if want_cis else 'trans'} cyclohexadiene (OpenStax 30.2)")
    if cis_of(electro_close(s("h_EE"), light=True)) is not True:
        fail("rule EL: (2E,4E)-hexadiene with light should close to cis-3,4-dimethylcyclobutene (OpenStax 30.2)")
    # Ring opening, heat: cis gives (2E,4Z).
    cis_cb = pick_cis(mol(s("cb")), *methyl_carbons(s("cb")), want_cis=True)
    if canon(s("h_EZ")) not in [canon(x) for x in electro_open(cis_cb, light=False)]:
        fail("rule EL: cis-3,4-dimethylcyclobutene with heat should open to (2E,4Z)-hexa-2,4-diene (OpenStax 30.2)")
    # OpenStax 30.8.
    if claisen(s("apether")) != [flat(s("oallylphenol"))]:
        fail("rule S33: allyl phenyl ether should give o-allylphenol (OpenStax 30.8)")
    if cope(s("dienol")) != [flat(s("hexenal"))]:
        fail("rule S33: hexa-1,5-dien-3-ol should give hex-5-enal (OpenStax 30.8)")
    # OpenStax 14.5: suprafacial, endo, s-cis.
    if cis_of(da_suprafacial(s("butadiene"), s("cis_crot"))) is not True:
        fail("rule SUP: methyl cis-2-butenoate should give the cis ring (OpenStax 14.5)")
    if cis_of(da_suprafacial(s("butadiene"), s("trans_crot"))) is not False:
        fail("rule SUP: methyl trans-2-butenoate should give the trans ring (OpenStax 14.5)")
    if diene_lock(s("cp")) != "s-cis" or diene_lock(s("mtrans")) != "s-trans" or diene_lock(s("butadiene")) != "free":
        fail("rule SC: cyclopentadiene s-cis, 3-methylidenecyclohexene s-trans, butadiene free")
    # Rule REG: 1-donor gives 1,2; 2-donor gives 1,4.
    r1 = da_regio(s("ome1"), s("propenal"))
    r2 = da_regio(s("ome2"), s("propenal"))
    if ring_gap(r1) != 1 or ring_gap(r2) != 3:
        fail(f"rule REG: expected 1,2 then 1,4; got gaps {ring_gap(r1)} and {ring_gap(r2)}")


def methyl_carbons(smi: str) -> tuple[int, int]:
    m = mol(smi)
    ring = [r for r in m.GetRingInfo().AtomRings()][0]
    cs = [i for i in ring if any(n.GetIdx() not in ring for n in m.GetAtomWithIdx(i).GetNeighbors())]
    if len(cs) != 2:
        raise ValueError("needs two substituted ring carbons")
    return cs[0], cs[1]


def cis_of(smi: str) -> bool:
    """Rule CIS on a ring with two substituted carbons."""
    m = mol(smi)
    a, b = methyl_carbons(smi)
    ring = smallest_ring_with(m, [a, b])
    return is_cis(m, ring, side_atoms(m, ring, a)[0], side_atoms(m, ring, b)[0])


def ring_gap(smi: str) -> int:
    """Bonds around the six ring between the two substituted ring carbons (1 is 1,2; 3 is 1,4)."""
    m = mol(smi)
    a, b = methyl_carbons(smi)
    ring = list(smallest_ring_with(m, [a, b]))
    d = abs(ring.index(a) - ring.index(b))
    return min(d, len(ring) - d)


def stereo_ring(flat_smi: str, want_cis: bool) -> str:
    m = mol(flat_smi)
    return pick_cis(m, *methyl_carbons(flat_smi), want_cis=want_cis)


# ---------------------------------------------------------------------------
# u12-da
# ---------------------------------------------------------------------------

def node_da() -> None:
    node = "u12-da"
    bd, acro = s("butadiene"), s("propenal")
    prod = da_flat(bd, acro)
    # Distractors as graph edits of the product: the ring C=C removed; the C=C moved next to the CHO carbon.
    m = Chem.RWMol(mol(prod[0]))
    ring_db = [b for b in m.GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE and b.IsInRing()][0]
    ring_db.SetBondType(Chem.BondType.SINGLE)
    no_db = flat(Chem.MolToSmiles(sanitized(m.GetMol())))
    pick(node, "u12-da-worked", "Butadiene and propenal are heated. Pick the product.",
         [("ring", prod[0], "cyclohex-3-ene-1-carbaldehyde", "Diene C1 and C4 bond to the two alkene carbons. The pi bond left sits between C2 and C3."),
          ("sat", no_db, "cyclohexanecarbaldehyde", "Three pi bonds go in and two new sigma bonds form, so one pi bond stays in the ring."),
          ("chain", "C=CCCC=CC=O", "hepta-2,6-dienal", "The ends of the diene join the alkene, so a ring forms. A chain would need no new ring bond.")],
         prod, "ring",
         "Worked example. The diene's ends, C1 and C4, each make a new sigma bond to one alkene carbon. The old C2-C3 single bond becomes the ring's one C=C. Six atoms, one ring, one pi bond.",
         prov("rule DA by reaction SMARTS; each option compared by constitution", S145),
         with_steps(pair((bd, nm("butadiene"), "Butadiene"), (acro, nm("propenal"), "Propenal")), [
             "Number the diene C1 to C4. C1 and C4 are the ends that move.",
             "Each end bonds one carbon of the propenal C=C. Two new sigma bonds, one new six-membered ring.",
             "Three pi bonds went in. Two became the new sigma bonds, so one is left.",
             "That pi bond sits between the diene's old C2 and C3, across the ring from the CHO.",
         ]),
         brief="Number the diene C1 to C4 first. The new bonds form at C1 and C4.", level=0, concepts=DA_C + DA_T)

    opts = [("acn", s("acrylonitrile"), nm("acrylonitrile"), "The C≡N pulls density from the C=C. That makes a fast dienophile."),
            ("eth", s("ethene"), nm("ethene"), "Ethene has nothing pulling on its C=C. It reacts only slowly."),
            ("ib", s("isobutene"), nm("isobutene"), "Methyl groups push density into the C=C, the wrong way for a dienophile.")]
    fast = [x for _, x, _, _ in opts if activated(x)]
    pick(node, "u12-da-dienophile", "Pick the alkene that reacts fastest with butadiene.", opts, fast, "acn",
         "A dienophile is fastest with an electron-withdrawing group on its C=C: a C=O or a C≡N.",
         prov("rule EWG on each option", S145), structure(bd, nm("butadiene"), "Butadiene"), word="Alkene",
         level=1, concepts=DA_C + DA_T)

    opts = [("strans", s("mtrans"), nm("mtrans"), "The ring holds its two C=C pointing away from each other, s-trans. The ends cannot reach one alkene."),
            ("cp", s("cp"), nm("cp"), "The ring holds this diene s-cis, ready to react. It even reacts with itself at room temperature."),
            ("bd", bd, nm("butadiene"), "Butadiene turns freely about its middle bond, so it can reach s-cis.")]
    locked = [x for _, x, _, _ in opts if diene_lock(x) == "s-trans"]
    pick(node, "u12-da-scis", "Pick the diene that cannot do a Diels-Alder.", opts, locked, "strans",
         "The diene must sit s-cis, both C=C on the same side of the middle bond, so C1 and C4 can reach the dienophile.",
         prov("rule SC on each option, from a 3-D model", S145), structure(s("maleic"), "furan-2,5-dione", "The dienophile"),
         word="Diene", level=1, concepts=DA_C)

    cis_p = da_suprafacial(bd, s("cis_crot"))
    trans_p = da_suprafacial(bd, s("trans_crot"))
    opts = [("cis", cis_p, "methyl 6-methylcyclohex-3-ene-1-carboxylate", "The cis alkene adds from one face. Its two groups stay on one side of the ring."),
            ("trans", trans_p, "methyl 6-methylcyclohex-3-ene-1-carboxylate", "Trans in the ring needs a trans alkene. The groups never swap sides.")]
    no_db2 = flat(Chem.MolToSmiles(sanitized(_saturate(cis_p))))
    opts.append(("sat", stereo_ring(no_db2, True), "methyl 2-methylcyclohexane-1-carboxylate",
                 "The groups are cis, but the ring lost its C=C. One pi bond stays."))
    pick(node, "u12-da-cis", "Butadiene meets methyl (Z)-but-2-enoate. Pick the product.", opts, [cis_p], "cis",
         "The dienophile adds suprafacially, from one face, so groups cis on the alkene end up cis on the ring.",
         prov("rules DA, SUP and CIS; options compared by 3-D cis or trans", S145, SUP_CONV),
         structure(s("cis_crot"), nm("cis_crot"), "The Z alkene"), stereo=True, level=1, concepts=DA_C)

    fum_p = da_suprafacial(bd, s("fumarate"))
    fum_cis = stereo_ring(flat(fum_p), True)
    opts = [("trans", fum_p, "dimethyl cyclohex-4-ene-1,2-dicarboxylate", "The esters were trans on the alkene. They stay trans on the ring."),
            ("cis", fum_cis, "dimethyl cyclohex-4-ene-1,2-dicarboxylate", "Cis would need the Z alkene, dimethyl maleate."),
            ("regio", stereo_ring(flat(_moved_ring_db(fum_p)), False), "dimethyl cyclohex-3-ene-1,2-dicarboxylate",
             "The ring C=C comes from the diene's middle. It sits across from the esters, not next to them.")]
    pick(node, "u12-da-trans", "Butadiene meets dimethyl fumarate, the E diester. Pick the product.", opts, [fum_p], "trans",
         "Suprafacial addition keeps the alkene's pattern. E groups become trans on the ring, as a racemic pair.",
         prov("rules DA, SUP and CIS", S145, SUP_CONV), structure(s("fumarate"), nm("fumarate"), "The E diester"),
         stereo=True, level=2, concepts=DA_C)

    adduct = da_flat(s("cp"), s("maleic"))
    ee = endo_exo(adduct[0])
    if set(ee) != {"endo", "exo"}:
        fail("rule ENDO did not find both adducts")
    else:
        # Asked in words: a flat wedge drawing of the two bicyclic adducts differs only in four H wedges at 390 px
        # (shots r2-u12da-390-12), which tests reading the drawing, not the rule. The 3-D model still sorts the two.
        sides = {"under": "endo", "bridge": "exo", "split": None}
        ask(node, "u12-da-endo", "Cyclopentadiene meets maleic anhydride. Pick where the anhydride ring ends up.",
            [("under", "Under the new C=C, away from the CH₂", "That is the endo adduct, the one this pair gives."),
             ("bridge", "On the CH₂ bridge side", "That is the exo adduct. This pair gives only endo."),
             ("split", "One C=O on each side", "The two C=O came from one cis alkene, so they stay on one face.")],
            sides, "endo" if "endo" in ee else None, "under",
            "The endo adduct forms: the C=O groups sit under the diene as the bonds form, so they end up under the new C=C, away from the CH₂ bridge.",
            prov("rules DA and ENDO from a 3-D model of each stereoisomer", S145, ENDO_CONV),
            pair((s("cp"), nm("cp"), "Cyclopentadiene"), (s("maleic"), nm("maleic"), "Maleic anhydride")),
            level=2, concepts=DA_C)

    r12 = da_regio(s("ome1"), acro)
    others = [x for x in da_flat(s("ome1"), acro) if x != r12]
    r14_from2 = da_regio(s("ome2"), acro)
    opts = [("ortho", r12, "2-methoxycyclohex-3-ene-1-carbaldehyde", "The OMe makes C4 of the diene electron-rich. C4 bonds the alkene's end carbon, so OMe and CHO end up side by side."),
            ("meta", others[0], "5-methoxycyclohex-3-ene-1-carbaldehyde", "This joins the electron-rich end to the wrong alkene carbon."),
            ("para", r14_from2, "4-methoxycyclohex-3-ene-1-carbaldehyde", "OMe across the ring comes from a 2-substituted diene. This one has OMe at C1.")]
    pick(node, "u12-da-ortho", "1-Methoxybutadiene meets propenal. Pick the main product.", opts, [r12], "ortho",
         "A donor at diene C1 gives the 1,2 product, often called ortho. The diene's richest end bonds the alkene's poorest end.",
         prov("rules DA and REG", S145, REG_CONV),
         with_steps(pair((s("ome1"), nm("ome1"), "1-Methoxybutadiene"), (acro, nm("propenal"), "Propenal")), [
             "The O lone pair pushes into the diene. The negative end lands at C4, three bonds from the OMe carbon.",
             "The C=O pulls from the alkene. The positive end is the CH₂, two bonds from the C=O carbon.",
             "Join those two carbons. The CHO carbon then bonds C1, next to the OMe.",
         ]),
         brief="Push the O lone pair through the diene. Pull the alkene toward the C=O.", level=2, concepts=DA_C)

    meta2 = [x for x in da_flat(s("ome2"), acro) if x != r14_from2][0]
    opts = [("para", r14_from2, "4-methoxycyclohex-3-ene-1-carbaldehyde", "OMe at diene C2 makes C1 rich. C1 bonds the CH₂ end, which puts OMe and CHO across the ring."),
            ("meta", meta2, "3-methoxycyclohex-3-ene-1-carbaldehyde", "This joins the rich C1 to the CHO carbon instead of the CH₂ end."),
            ("ortho", r12, "2-methoxycyclohex-3-ene-1-carbaldehyde", "OMe next to CHO comes from a 1-substituted diene.")]
    pick(node, "u12-da-para", "2-Methoxybutadiene meets propenal. Pick the main product.", opts, [r14_from2], "para",
         "A donor at diene C2 gives the 1,4 product, often called para. Push the lone pair to find the rich end, then match it to the poor end.",
         prov("rules DA and REG", S145, REG_CONV),
         pair((s("ome2"), nm("ome2"), "2-Methoxybutadiene"), (acro, nm("propenal"), "Propenal")), level=2, concepts=DA_C)

    pairs_da = sum(1 for b in mol(bd).GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE) + \
        sum(1 for b in mol(s("ethene")).GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE)
    allowed = "supra" if pairs_da % 2 == 1 else "light"
    ask(node, "u12-da-heat", "A Diels-Alder needs only heat. Pick the reason.",
        [("supra", "Three pi pairs: suprafacial is allowed by heat", "An odd number of pairs lets both parts bond on one face with heat alone."),
         ("light", "Two pi pairs: it needs light", "Count again: two from the diene, one from the alkene. Two pairs is the [2+2] case."),
         ("ionic", "A cation forms first", "No ion forms. All the bonds change in one step, around a ring of six atoms.")],
        {"supra": "supra", "light": "light", "ionic": None}, allowed, "supra",
        "Count the pi pairs: two from the diene and one from the dienophile make three. An odd count is suprafacial and allowed by heat.",
        prov("pi pairs counted on butadiene and ethene", S306, CYC_CONV),
        pair((bd, nm("butadiene"), "Diene"), (s("ethene"), nm("ethene"), "Dienophile")), level=2, concepts=MO + DA_T)


def _saturate(smi: str) -> Chem.Mol:
    m = Chem.RWMol(mol(smi))
    for b in m.GetBonds():
        if b.GetBondType() == Chem.BondType.DOUBLE and b.IsInRing() and \
                all(m.GetAtomWithIdx(x).GetSymbol() == "C" for x in (b.GetBeginAtomIdx(), b.GetEndAtomIdx())):
            b.SetBondType(Chem.BondType.SINGLE)
    return m.GetMol()


def _saturate_flat(smi: str) -> str:
    """The ring C=C removed, stereo kept."""
    return Chem.MolToSmiles(sanitized(_saturate(smi)))


def _moved_ring_db(smi: str) -> str:
    """The ring C=C moved one bond toward a substituted carbon (a wrong-position distractor)."""
    m = Chem.RWMol(mol(flat(smi)))
    a, b = methyl_carbons(flat(smi))
    ring = list(smallest_ring_with(m, [a, b]))
    db = [bd for bd in m.GetBonds() if bd.GetBondType() == Chem.BondType.DOUBLE and bd.IsInRing()][0]
    x, y = db.GetBeginAtomIdx(), db.GetEndAtomIdx()
    db.SetBondType(Chem.BondType.SINGLE)
    # slide it one bond along the ring, away from y
    for n in m.GetAtomWithIdx(x).GetNeighbors():
        if n.GetIdx() in ring and n.GetIdx() != y:
            m.GetBondBetweenAtoms(x, n.GetIdx()).SetBondType(Chem.BondType.DOUBLE)
            return Chem.MolToSmiles(sanitized(m.GetMol()))
    raise ValueError("no place to move the C=C")


# ---------------------------------------------------------------------------
# u12-electro
# ---------------------------------------------------------------------------

def node_electro() -> None:
    node = "u12-electro"
    eze, ezz = s("t_EZE"), s("t_EZZ")
    cis6 = electro_close(eze, light=False)
    trans6 = stereo_ring(flat(cis6), False)
    mot = motion(pi_pairs(eze, True), light=False)
    opts = [("cis", cis6, nm("chd"), "Disrotatory turns both outside methyls up together, so they end on one face."),
            ("trans", trans6, nm("chd"), "Trans comes from turning the ends the same way, conrotatory. Heat does that with an even pair count.")]
    opts.append(("open", eze, nm("t_EZE"), "Heat closes this triene. The ring is the product, not the start."))
    pick(node, "u12-el-worked", "(2E,4Z,6E)-Octatriene is heated. Pick the product.", opts, [cis6], "cis",
         "Worked example. Three pi pairs is odd, so heat turns the ends disrotatory. Both methyls start outside, and disrotatory keeps them on one face: cis.",
         prov(f"rule EL: {pi_pairs(eze, True)} pairs, {mot}, both ends E; product picked by 3-D cis test", S303, EL_CONV),
         with_steps(structure(eze, nm("t_EZE"), "The triene"), [
             "Count the pi pairs that take part: three C=C, so three pairs. Odd.",
             "Heat with an odd count turns the two ends in opposite directions: disrotatory.",
             "Both terminal C=C are E, so both methyls point outside.",
             "Two outside groups turned disrotatory meet on the same face. The ring is cis.",
         ]),
         brief="Count the pi pairs first, then decide how the ends turn.", stereo=True, level=0, concepts=MO)

    ask(node, "u12-el-motion6", "An octatriene closes with heat. Pick how its ends turn.",
        [("dis", "Disrotatory, opposite directions", "Three pairs is odd. Heat turns odd counts disrotatory."),
         ("con", "Conrotatory, the same direction", "Conrotatory is heat with an even count, like a butadiene."),
         ("none", "They do not turn", "The end p orbitals must turn to overlap and make the new sigma bond.")],
        {"dis": "disrotatory", "con": "conrotatory", "none": None}, motion(pi_pairs(s("t_EZE"), True), False), "dis",
        "Heat: an odd number of pi pairs turns disrotatory, an even number conrotatory.",
        prov("rule EL on three pairs", S303, EL_CONV), structure(eze, nm("t_EZE"), "A triene"), level=1, concepts=MO)

    cb_cis = stereo_ring(s("cb"), True)
    ask(node, "u12-el-motion4", "A cyclobutene opens to a diene with heat. Pick how the ends turn.",
        [("con", "Conrotatory, the same direction", "The diene has two C=C, an even count. Heat turns it conrotatory."),
         ("dis", "Disrotatory, opposite directions", "Disrotatory with heat needs an odd count, like a triene."),
         ("light", "It needs light to open", "Heat opens it. The ring strain helps.")],
        {"con": "conrotatory", "dis": "disrotatory", "light": None}, motion(pi_pairs(cb_cis, False), False), "con",
        "Count the pairs in the open diene: two. Even with heat is conrotatory, opening or closing.",
        prov("rule EL on two pairs", S303, EL_CONV), structure(cb_cis, nm("cb"), "A cyclobutene"), level=1, concepts=MO)

    trans6b = electro_close(ezz, light=False)
    opts = [("trans", trans6b, nm("chd"), "One methyl starts outside and one inside. Disrotatory sends them to opposite faces."),
            ("cis", stereo_ring(flat(trans6b), True), nm("chd"), "Cis needs both methyls outside, as in the 6E triene."),
            ("open", ezz, nm("t_EZZ"), "This is the triene itself. Heat closes it.")]
    pick(node, "u12-el-ezz", "(2E,4Z,6Z)-Octatriene is heated. Pick the product.", opts, [trans6b], "trans",
         "Three pairs with heat is disrotatory. The 6Z methyl starts inside, so the two methyls end on opposite faces: trans.",
         prov("rule EL; product by 3-D cis test", S302, EL_CONV), structure(ezz, nm("t_EZZ"), "The triene"),
         stereo=True, level=2, concepts=MO)

    opened = electro_open(cb_cis, light=False)
    opts = [("EZ", s("h_EZ"), nm("h_EZ"), "Conrotatory turns one methyl out and one in. Out is E, in is Z."),
            ("EE", s("h_EE"), nm("h_EE"), "Both methyls outside comes from the trans ring."),
            ("ZZ", s("h_ZZ"), nm("h_ZZ"), "Both inside would also need the trans ring, and it crowds the methyls.")]
    pick(node, "u12-el-open", "cis-3,4-Dimethylcyclobutene is heated. Pick the diene.", opts, opened, "EZ",
         "Two pairs with heat is conrotatory. From the cis ring, turning both ends the same way sends one methyl outside and one inside: 2E,4Z.",
         prov("rule EL run in reverse on the cis ring", S302, EL_CONV), structure(cb_cis, nm("cb"), "cis ring"),
         word="Diene", stereo=True, level=2, concepts=MO)

    trans_light = electro_close(eze, light=True)
    opts = [("trans", trans_light, nm("chd"), "Light reverses the heat rule. Three pairs turn conrotatory, so the outside methyls end trans."),
            ("cis", cis6, nm("chd"), "Cis is the heat product. Light gives the other one.")]
    opts.append(("ezz", ezz, nm("t_EZZ"), "Light closes the ring. It does not just flip one C=C."))
    pick(node, "u12-el-light", "(2E,4Z,6E)-Octatriene is lit with UV. Pick the product.", opts, [trans_light], "trans",
         "Light reverses the rule: three pairs turn conrotatory. Two outside methyls turned the same way end on opposite faces.",
         prov("rule EL with light", S302, EL_CONV), structure(eze, nm("t_EZE"), "The triene, with light"),
         stereo=True, level=2, concepts=MO)

    cb_light = electro_close(s("h_EE"), light=True)
    opts = [("cis", cb_light, nm("cb"), "Two pairs with light turn disrotatory. Both outside methyls end on one face."),
            ("trans", stereo_ring(flat(cb_light), False), nm("cb"), "Trans would be conrotatory, the heat path for two pairs."),
            ("hex", stereo_ring(s("chd"), True), nm("chd"), "A six ring needs three C=C. This diene has two.")]
    pick(node, "u12-el-diene-light", "(2E,4E)-Hexadiene is lit with UV. Pick the ring that forms.", opts, [cb_light], "cis",
         "Two pairs is even. Heat would turn conrotatory; light reverses it to disrotatory, so the outside methyls meet on one face.",
         prov("rule EL with light on two pairs", S302, EL_CONV), structure(s("h_EE"), nm("h_EE"), "The diene, with light"),
         word="Ring", stereo=True, level=2, concepts=MO)


# ---------------------------------------------------------------------------
# u12-cope
# ---------------------------------------------------------------------------

def node_cope() -> None:
    node = "u12-cope"
    me3 = s("me3")
    prod = cope(me3)
    opts = [("hept", prod[0], "hepta-1,5-diene", "C3-C4 breaks, C1 bonds C6, and the two C=C move in one bond each."),
            ("same", me3, nm("me3"), "This is the start. The [3,3] shift makes a new 1,5-diene."),
            ("conj", "CC=CC=CCC", "hepta-2,4-diene", "The C=C end up separated by two CH₂, not next to each other.")]
    pick(node, "u12-cope-worked", "3-Methylhexa-1,5-diene is heated. Pick the product.", opts, prod, "hept",
         "Worked example. Number the 1,5-diene C1 to C6. The C3-C4 sigma bond breaks, a new C1-C6 bond forms, and the pi bonds shift to C2=C3 and C4=C5.",
         prov("rule S33 by reaction SMARTS", S308, S33_CONV),
         with_steps(structure(me3, nm("me3"), "The 1,5-diene"), [
             "Number from a C=C end: C1=C2, then C3 with the methyl, C4, then C5=C6.",
             "The sigma bond in the middle, C3-C4, breaks.",
             "A new sigma bond joins the two ends, C1 and C6.",
             "Each pi bond moves over one: C2=C3 and C4=C5. The methyl now sits on a C=C.",
         ]),
         brief="Number the six atoms. Break 3-4, make 1-6, move both pi bonds.", level=0, concepts=BOND + MO)

    ask(node, "u12-cope-bond", "In a Cope, pick the sigma bond that breaks.",
        [("c34", "C3-C4, the middle bond", "The bond between the two allyl pieces breaks; a new one forms at the far ends."),
         ("c23", "C2-C3, next to a C=C", "C2-C3 becomes a pi bond. It does not break."),
         ("c16", "C1-C6", "C1-C6 is the bond that forms.")],
        {"c34": (3, 4), "c23": (2, 3), "c16": (1, 6)}, _broken_bond(), "c34",
        "In a [3,3] shift the sigma bond at position 3 of each three-atom piece breaks, and a new one forms between the two ends.",
        prov("bond broken read from the reaction SMARTS map", S308, S33_CONV),
        structure(s("hexadiene15"), nm("hexadiene15"), "Hexa-1,5-diene, C1 at left"), level=1, concepts=BOND)

    opts = [("d15", s("hexadiene15"), nm("hexadiene15"), "C=C, two sp3 carbons, then C=C: the 1,5 pattern a Cope needs."),
            ("d14", s("hexadiene14"), nm("hexadiene14"), "Only one carbon sits between the C=C. Two are needed."),
            ("d13", s("hexadiene13"), nm("hexadiene13"), "Conjugated C=C can do a Diels-Alder, not a Cope.")]
    can = [x for _, x, _, _ in opts if mol(x).HasSubstructMatch(Chem.MolFromSmarts(COPE.split(">>")[0]))]
    pick(node, "u12-cope-which", "Pick the diene that can do a Cope rearrangement.", opts, can, "d15",
         "A Cope needs a 1,5-diene: two C=C with exactly two sp3 carbons between them.",
         prov("rule S33 tried on each option", S308, S33_CONV), structure(s("me3"), nm("me3"), "A Cope substrate"),
         word="Diene", level=1, concepts=BOND)

    me33 = s("me33")
    prod33 = cope(me33)
    opts = [("p", prod33[0], "6-methylhepta-1,5-diene", "The two methyls end on a C=C. A more substituted alkene favours this side."),
            ("q", "C=CC(C)(C)C=CC", "3,3-dimethylhexa-1,4-diene", "The pi bonds move, but the 1,4 pattern here cannot come from a [3,3]."),
            ("r", "CC(C)=CC=CC", "2-methylhexa-2,4-diene", "A Cope keeps the 1,5 spacing. These C=C are conjugated.")]
    pick(node, "u12-cope-dimethyl", "3,3-Dimethylhexa-1,5-diene is heated. Pick the product.", opts, prod33, "p",
         "Break C3-C4, join C1 and C6, move both pi bonds. The CMe₂ carbon becomes an alkene carbon.",
         prov("rule S33 by reaction SMARTS", S308, S33_CONV), structure(me33, nm("me33"), "The diene"), level=2, concepts=BOND)

    dienol = s("dienol")
    prod_oxy = cope(dienol)
    enol = unique_flat(run(COPE, dienol))
    enol = [e for e in enol if canon(e) != canon(dienol)]
    opts = [("ald", prod_oxy[0], nm("hexenal"), "The [3,3] shift makes an enol, and the enol turns into its aldehyde."),
            ("enol", enol[0], "hexa-1,5-dien-1-ol", "This enol is made first. It does not last: it becomes the C=O."),
            ("ketone", "C=CCC(=O)CC", "hex-5-en-3-one", "The OH carbon is not oxidised. It becomes an alkene carbon in the shift.")]
    pick(node, "u12-cope-oxy", "Hexa-1,5-dien-3-ol does a Cope (oxy-Cope). Pick what you isolate.", opts, prod_oxy, "ald",
         "In an oxy-Cope the OH carbon ends on a C=C, so the product is an enol, which turns into the aldehyde.",
         prov("rule S33, then enol to carbonyl", S308, S33_CONV),
         with_steps(structure(dienol, nm("dienol"), "The dienol"), [
             "Number the 1,5-diene so C3 carries the OH.",
             "Break C3-C4 and join C1 to C6. C3 now sits in a C=C with the OH on it: an enol.",
             "The enol takes an H at carbon and gives the C=O: hex-5-enal.",
         ]), level=2, concepts=BOND + MO)

    # cis only: the two vinyl groups must reach each other (critic r2 nit; the trans isomer does not give COD cleanly)
    dvc = stereo_ring(s("divinylcb"), True)
    prod_ring = cope(dvc)
    opts = [("cod", prod_ring[0], nm("cod"), "The ring C-C bond is C3-C4. Breaking it opens the four ring into an eight ring."),
            ("same", dvc, nm("divinylcb"), "The strained ring bond is the one that breaks."),
            ("oct", "C=CCCCCC=C", "octa-1,7-diene", "C1 bonds C6 as C3-C4 breaks, so a ring remains.")]
    pick(node, "u12-cope-ring", "cis-1,2-Divinylcyclobutane does a Cope. Pick the product.", opts, prod_ring, "cod",
         "When the C3-C4 bond is in a small ring, the Cope opens that ring and the new C1-C6 bond closes a bigger one. The vinyl groups must be cis to reach each other.",
         prov("rule S33 by reaction SMARTS", S308, S33_CONV), structure(dvc, nm("divinylcb"), "The cis diene"),
         level=2, concepts=BOND)


def _broken_bond() -> tuple[int, int]:
    rxn = AllChem.ReactionFromSmarts(COPE)
    r = rxn.GetReactantTemplate(0)
    p = rxn.GetProductTemplate(0)
    pr = {(min(a, b), max(a, b)) for a, b in ((x.GetBeginAtom().GetAtomMapNum(), x.GetEndAtom().GetAtomMapNum()) for x in p.GetBonds())}
    gone = [(min(x.GetBeginAtom().GetAtomMapNum(), x.GetEndAtom().GetAtomMapNum()), max(x.GetBeginAtom().GetAtomMapNum(), x.GetEndAtom().GetAtomMapNum()))
            for x in r.GetBonds()]
    gone = [b for b in gone if b not in pr]
    return gone[0] if len(gone) == 1 else (0, 0)


# ---------------------------------------------------------------------------
# u12-claisen
# ---------------------------------------------------------------------------

def node_claisen() -> None:
    node = "u12-claisen"
    av = s("avether")
    prod = claisen(av)
    opts = [("ald", prod[0], nm("pentenal"), "C-O breaks, the two ends bond, and the O keeps a C=O."),
            ("same", av, nm("avether"), "This is the start. The [3,3] shift moves the allyl group from O to C."),
            ("alc", "C=CCCCO", "pent-4-en-1-ol", "No hydride is added. The O ends as a C=O, not an OH.")]
    pick(node, "u12-cl-worked", "Allyl vinyl ether is heated. Pick the product.", opts, prod, "ald",
         "Worked example. The Claisen is a Cope with O at position 3. The O-C4 bond breaks, C1 bonds C6, and the O ends in a C=O.",
         prov("rule S33 by reaction SMARTS", S308, S33_CONV),
         with_steps(structure(av, nm("avether"), "Allyl vinyl ether"), [
             "Number from the vinyl end: C1=C2, O3, then C4, C5=C6 of the allyl group.",
             "The O3-C4 sigma bond breaks.",
             "C1 bonds C6. The pi bonds shift: O3=C2 and C4=C5.",
             "O=C2 with an H on it is an aldehyde: pent-4-enal.",
         ]),
         brief="Number it like a Cope, with the O at position 3.", level=0, concepts=BOND + MO)

    ape = s("apether")
    phen = claisen(ape)
    opts = [("ortho", s("oallylphenol"), nm("oallylphenol"), "The allyl end bonds the ring carbon next to the O. Then the ring takes back its H and is aromatic again."),
            ("para", s("pallylphenol"), nm("pallylphenol"), "The [3,3] shift reaches the carbon next to the O, not the far one."),
            ("same", ape, nm("apether"), "Heat moves the allyl group. The ether is the start.")]
    pick(node, "u12-cl-aryl", "Allyl phenyl ether is heated. Pick the product.", opts, phen, "ortho",
         "The aromatic Claisen moves the allyl group from O to the ring carbon next to it, then the ring regains aromaticity as a phenol.",
         prov("rule S33, then the dienone to the aromatic phenol", S308, S33_CONV),
         structure(ape, nm("apether"), "Allyl phenyl ether"), level=1, concepts=BOND + MO)

    first = claisen_step(ape)
    opts = [("dienone", first[0], nm("dienone"), "The shift itself leaves C=O and an sp3 ring carbon holding H and the allyl."),
            ("phenol", s("oallylphenol"), nm("oallylphenol"), "This is after the H moves. It is the product, not the first step."),
            ("para", s("pallylphenol"), nm("pallylphenol"), "The allyl does not reach the far carbon.")]
    pick(node, "u12-cl-dienone", "Allyl phenyl ether: pick what the [3,3] shift itself makes.", opts, first, "dienone",
         "The pericyclic step makes a cyclohexadienone. Moving one H from ring carbon to O then gives the phenol.",
         prov("rule S33 alone, before any H moves", S308, S33_CONV), structure(ape, nm("apether"), "Allyl phenyl ether"),
         word="Structure", level=2, concepts=BOND + MO)

    arom_after = any(a.GetIsAromatic() for a in mol(phen[0]).GetAtoms())
    arom_before = any(a.GetIsAromatic() for a in mol(first[0]).GetAtoms())
    ask(node, "u12-cl-why", "The dienone turns into the phenol and never back. Pick why.",
        [("arom", "The phenol ring is aromatic", "Getting the benzene ring back is a large drop in energy."),
         ("acid", "The phenol is a strong acid", "A phenol is only a weak acid. That does not drive this step."),
         ("light", "Light pushes it", "Heat alone does it. Only H moves, from ring carbon to O.")],
        {"arom": True, "acid": None, "light": False}, (arom_after and not arom_before), "arom",
        "The dienone is not aromatic; the phenol is. Regaining aromaticity pulls the H shift all the way.",
        prov("RDKit aromaticity on the dienone and the phenol", S308),
        pair((first[0], nm("dienone"), "Dienone"), (phen[0], nm("oallylphenol"), "Phenol")), level=1, concepts=MO)

    tol = s("tolylether")
    tprod = claisen(tol)
    opts = [("ortho", tprod[0], "4-methyl-2-(prop-2-en-1-yl)phenol", "Allyl next to the OH, methyl still across from it."),
            ("meta", _from_name("4-methyl-3-(prop-2-en-1-yl)phenol"), "4-methyl-3-(prop-2-en-1-yl)phenol", "The allyl lands next to the O, not one further along."),
            ("same", tol, nm("tolylether"), "Heat moves the allyl group onto the ring.")]
    pick(node, "u12-cl-tolyl", "Allyl 4-methylphenyl ether is heated. Pick the product.", opts, tprod, "ortho",
         "The methyl does not move. The allyl goes to the carbon beside the O, and the ring becomes a phenol again.",
         prov("rule S33, then the aromatic phenol", S308, S33_CONV), structure(tol, nm("tolylether"), "The ether"),
         level=2, concepts=BOND)

    crot = s("crotylether")
    cprod = claisen(crot)
    opts = [("inv", cprod[0], "2-(but-3-en-2-yl)phenol", "The far end of the butenyl group bonds the ring, so the CH₃ sits on the carbon next to the ring."),
            ("straight", "CC=CCc1ccccc1O", "2-[(2E)-but-2-en-1-yl]phenol", "That keeps the O-CH₂ carbon on the ring. In a [3,3] shift the far end, C6, bonds."),
            ("para", "CC=CCc1ccc(O)cc1", "4-[(2E)-but-2-en-1-yl]phenol", "The shift reaches the carbon beside the O, and the chain is flipped.")]
    pick(node, "u12-cl-crotyl", "(E)-But-2-enyl phenyl ether is heated. Pick the product.", opts, cprod, "inv",
         "The allyl piece attaches through its far end, C6. A group on that end ends up on the carbon bonded to the ring.",
         prov("rule S33, then the aromatic phenol", S308, S33_CONV), structure(crot, nm("crotylether"), "The ether"),
         level=2, concepts=BOND)


# ---------------------------------------------------------------------------
# Round 3 (10 Dec 2026, critic r2): [2+2] and light, supra and antara, [6+2], HOMO and LUMO phases,
# the [1,5] H shift, diene reactivity, and a drawn endo adduct.
# ---------------------------------------------------------------------------
#
# HUCKEL. The pi orbitals of a straight chain of n sp2 carbons: the eigenvectors of its adjacency matrix. A larger
#      eigenvalue is a lower energy (beta is negative), so the HOMO is the (n/2)th from the top and the LUMO the next.
#      Light lifts one electron, so the excited reactant's highest filled orbital is its old LUMO (OpenStax 30.6).
# PHASE. Two partners joined end to end on one face (suprafacial on both): each new bond is bonding when the two
#      end lobes it joins carry the same sign. Allowed when both ends match.
# CYC. Allowed geometry by pair count (OpenStax Table 30.2): with heat, (pairs + antarafacial parts) is odd; light
#      reverses it. Table 30.3 states the same rule for sigmatropic shifts.
# H15. A [1,5] H shift as a graph edit: the H leaves C5 and lands on C1 and both pi bonds move one place
#      (OpenStax 30.8: 5-methylcyclopenta-1,3-diene gives the 1-methyl and 2-methyl isomers at room temperature).
#      Only ring atoms take part, so a methyl H never moves: the book names only the 1-, 2- and 5-methyl isomers.
# DON. Diene reactivity toward an electron-poor dienophile: +1 for each O on a diene carbon, -1 for each C#N or C=O
#      carbon on one. The highest score is fastest.

def huckel(n: int) -> tuple[list[float], list[float]]:
    """Rule HUCKEL: (HOMO, LUMO) coefficients of a straight n-carbon pi system, n even, signs fixed so C1 is +."""
    a = np.zeros((n, n))
    for i in range(n - 1):
        a[i, i + 1] = a[i + 1, i] = 1.0
    w, v = np.linalg.eigh(a)
    order = np.argsort(-w)  # lowest energy first
    homo, lumo = v[:, order[n // 2 - 1]], v[:, order[n // 2]]
    fix = lambda c: list(c * (1 if c[0] > 0 else -1))  # noqa: E731
    return fix(homo), fix(lumo)


def phase_matches(filled: list[float], empty: list[float]) -> int:
    """Rule PHASE: how many of the two new bonds join lobes of the same sign (0, 1 or 2)."""
    return int(np.sign(filled[0]) == np.sign(empty[0])) + int(np.sign(filled[-1]) == np.sign(empty[-1]))


def signs(c: list[float]) -> str:
    return ", ".join(f"{'+' if x > 0 else '−'} at C{i + 1}" for i, x in enumerate(c))


def orbital(c: list[float], caption: str) -> dict:
    """
    Round 3 (10 Dec 2026, critic r2 asked for HOMO/LUMO pictures): a pi orbital drawn as p lobes on a row of carbons.
    Each lobe is the polar curve r = L cos^2(phi) in short segments, its size set by |c| from rule HUCKEL, and the
    top lobe carries the coefficient's sign (+ or −), the bottom lobe the other. C1 and Cn are labelled under the row.
    """
    n = len(c)
    gap = 40.0 if n == 2 else 30.0
    y0 = 38.0
    x0 = g.W / 2 - gap * (n - 1) / 2
    big = max(abs(v) for v in c) or 1.0
    bonds: list[dict] = []
    labels: list[dict] = []
    xs = [x0 + i * gap for i in range(n)]
    for i in range(n - 1):
        bonds.append({"x1": g.r1(xs[i]), "y1": y0, "x2": g.r1(xs[i + 1]), "y2": y0})
    for x, v in zip(xs, c):
        length = 15.0 + 9.0 * abs(v) / big
        for up in (True, False):
            pts = []
            for k in range(15):
                phi = -math.pi / 2 + math.pi * k / 14
                r = length * math.cos(phi) ** 2
                pts.append((x + r * math.sin(phi), y0 - r * math.cos(phi) if up else y0 + r * math.cos(phi)))
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                if math.dist((ax, ay), (bx, by)) > 0.05:
                    bonds.append({"x1": g.r1(ax), "y1": g.r1(ay), "x2": g.r1(bx), "y2": g.r1(by)})
            sign = (v > 0) == up
            labels.append({"x": g.r1(x), "y": g.r1(y0 - 0.55 * length if up else y0 + 0.55 * length),
                           "t": "+" if sign else "−", "size": 12})
    labels.append({"x": g.r1(xs[0]), "y": 79.0, "t": "C1", "size": 10})
    labels.append({"x": g.r1(xs[-1]), "y": 79.0, "t": f"C{n}", "size": 10})
    return {"figure": {"bonds": bonds, "labels": labels}, "name": caption}


def orbitals(a: dict, b: dict) -> dict:
    return {"kind": "pair", "a": a, "b": b, "large": True}


def allowed(pairs: int, light: bool, antara: int) -> bool:
    """Rule CYC."""
    ok = (pairs + antara) % 2 == 1
    return (not ok) if light else ok


def path_for(pairs: int, light: bool) -> str:
    """The geometry rule CYC allows: 'supra' when both parts can add on one face, else 'antara'."""
    return "supra" if allowed(pairs, light, 0) else "antara"


C22 = "[C:1]=[C:2].[C:3]=[C:4]>>[C:1]1[C:2][C:3][C:4]1"
H15 = "[C;R:1]=[C;R:2][C;R:3]=[C;R:4][C;R;!H0:5]>>[C:1][C:2]=[C:3][C:4]=[C:5]"


def h15(smi: str) -> list[str]:
    """Rule H15: every product of one [1,5] H shift, the start itself left out."""
    return [x for x in unique_flat(run(H15, smi)) if x != flat(smi)]


def h15_moved() -> tuple[int, int]:
    """The two map numbers whose H count changes in rule H15, read off 5-methylcyclopentadiene."""
    rxn = AllChem.ReactionFromSmarts(H15)
    m = Chem.Mol(mol(s("mecp5")))
    Chem.Kekulize(m, clearAromaticFlags=True)
    for prods in rxn.RunReactants((m,)):
        p = sanitized(prods[0])
        moved = []
        for a in p.GetAtoms():
            if a.HasProp("old_mapno"):
                before = m.GetAtomWithIdx(a.GetIntProp("react_atom_idx")).GetTotalNumHs()
                if a.GetTotalNumHs() != before:
                    moved.append(a.GetIntProp("old_mapno"))
        return tuple(sorted(moved))  # type: ignore[return-value]
    return (0, 0)


def diene_score(diene: str) -> int:
    """Rule DON."""
    m = mol(diene)
    hit = m.GetSubstructMatches(Chem.MolFromSmarts("C=CC=C"))
    if not hit:
        raise ValueError("no diene")
    core = set(hit[0])
    score = 0
    for i in core:
        for n in m.GetAtomWithIdx(i).GetNeighbors():
            if n.GetIdx() in core:
                continue
            if n.GetSymbol() == "O":
                score += 1
            elif n.GetSymbol() == "C" and any(b.GetBondType() in (Chem.BondType.TRIPLE, Chem.BondType.DOUBLE)
                                               and b.GetOtherAtom(n).GetSymbol() in "NO" for b in n.GetBonds()):
                score -= 1
    return score


def c_pairs(*smis: str) -> int:
    """Pi pairs that take part in a cycloaddition: every C=C of each partner given."""
    return sum(1 for x in smis for b in mol(x).GetBonds()
               if b.GetBondType() == Chem.BondType.DOUBLE and b.GetBeginAtom().GetSymbol() == "C" and b.GetEndAtom().GetSymbol() == "C")


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str, why: str,
         look_at: str, explanation: str, provenance: str, misses: list[tuple[str, str, str, str]],
         concepts: tuple[str, ...], level: int = 3, stereo: bool = False) -> None:
    """One "Draw it" entry in the contract scripts/u9_pools.py writes, graded on the standard InChI. With stereo
    (owner default Q11) the grader keeps /b and /t, so every named miss must differ from the answer in those layers
    and src/game/test/u12Pools.test.ts pins each miss wrong through beats/draw/grade.ts."""
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    g.lint_copy(f"{id} prompt", prompt, g.CAPS["prompt"])
    g.lint_copy(f"{id} brief", brief, g.CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        g.lint_copy(f"{id} {where}", text, g.CAPS["why"])
    smi = canon(answer)
    NAME_CHECKS.append((flat(smi), answer_name, id))
    key = Chem.MolToInchi(mol(smi))

    def graded(i: str) -> str:
        parts = i.split("/")
        drop = ("m", "s") if stereo else ("b", "t", "m", "s")
        return "/".join([parts[0]] + [x for x in parts[1:] if not x.startswith(drop)])

    out = []
    for mid, msmi, mname, says in misses:
        g.lint_copy(f"{id} miss {mid}", says, g.CAPS["why"])
        NAME_CHECKS.append((flat(msmi), mname, f"{id} miss {mid}"))
        mi = Chem.MolToInchi(mol(canon(msmi)))
        if graded(mi) == graded(key):
            fail(f"{id}: miss {mid} grades as the answer")
        out.append({"id": mid, "inchi": mi, "smiles": canon(msmi), "name": mname, "says": says})
    beat = {"kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
            "prompt": prompt, "brief": brief, "visual": visual,
            "answer": {"smiles": smi, "inchi": key, "name": answer_name, "figure": g.figure(smi)},
            "stereo": stereo, "why": why, "lookAt": look_at, "misses": out}
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True})


def node_da_more() -> None:
    node = "u12-da"
    acro = s("propenal")
    opts = [("ome", s("ome2"), nm("ome2"), "The O lone pair pushes density into the diene. A rich diene meets a poor alkene fastest."),
            ("bd", s("butadiene"), nm("butadiene"), "Plain butadiene works, but it has no donor to speed it up."),
            ("cn", s("cn2"), nm("cn2"), "The C≡N pulls density out of the diene. That slows it with a poor alkene.")]
    best = max(diene_score(x) for _, x, _, _ in opts)
    fast = [x for _, x, _, _ in opts if diene_score(x) == best]
    pick(node, "u12-da-diene-rate", "Pick the diene that reacts fastest with propenal.", opts, fast, "ome",
         "The partners are opposite: a donor on the diene and a withdrawing group on the alkene. A donor on the diene speeds it up; a withdrawing group slows it.",
         prov("rule DON on each option", S145, DON_CONV), structure(acro, nm("propenal"), "The dienophile"),
         word="Diene", level=1, concepts=DA_C + DA_T)

    adduct = da_flat(s("cp"), s("maleic"))[0]
    ee = endo_exo(adduct)
    if set(ee) != {"endo", "exo"}:
        fail("u12-da-draw-endo: rule ENDO did not find both adducts")
        return
    no_bridge = da_flat(s("butadiene"), s("maleic"))[0]
    try:
        no_bridge = pick_cis(mol(no_bridge), *_anhydride_carbons(no_bridge), want_cis=True)
    except ValueError:
        fail("u12-da-draw-endo: no cis ring fusion for the butadiene adduct")
    draw(node, "u12-da-draw-endo", "Draw the product of cyclopentadiene and maleic anhydride, with wedges.",
         "Join the diene ends to the alkene. The CH₂ becomes a one-carbon bridge. Then place the anhydride ring endo.",
         pair((s("cp"), nm("cp"), "Cyclopentadiene"), (s("maleic"), nm("maleic"), "Maleic anhydride")),
         ee["endo"], "3a,4,7,7a-tetrahydro-4,7-methano-2-benzofuran-1,3-dione",
         "The anhydride ring points away from the CH₂ bridge, on the same side as the new C=C.",
         "Draw the six ring with its C=C, the CH₂ bridging C1 and C4 of the old diene, and the anhydride on the other two carbons. Put the two ring-fusion H on the same side as the CH₂ bridge, so the anhydride sits under the C=C.",
         "C1 and C4 of the diene bond the two alkene carbons, and the CH₂ of cyclopentadiene becomes the bridge. The endo adduct forms: the C=O groups sat under the diene in the transition state, so the anhydride ends up under the new C=C, away from the CH₂.",
         prov("rules DA and ENDO; endo and exo told apart in a 3-D model of each stereoisomer", S145, ENDO_CONV),
         [("exo", ee["exo"], "3a,4,7,7a-tetrahydro-4,7-methano-2-benzofuran-1,3-dione",
           "This is the exo adduct: the anhydride sits on the CH₂ side. This pair gives endo."),
          ("flat", adduct, "3a,4,7,7a-tetrahydro-4,7-methano-2-benzofuran-1,3-dione",
           "The atoms are right. Now show the 3-D shape with wedges: the anhydride under the C=C."),
          ("nobridge", no_bridge, "3a,4,7,7a-tetrahydro-2-benzofuran-1,3-dione",
           "The CH₂ is missing. In cyclopentadiene it joins C1 and C4, so it becomes a bridge.")],
         DA_C + DA_T, level=3, stereo=True)


def _anhydride_carbons(smi: str) -> tuple[int, int]:
    m = mol(smi)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[CX4;H1]C(=O)OC(=O)[CX4;H1]"))
    if not hits:
        raise ValueError("no anhydride")
    return hits[0][0], hits[0][-1]


def node_22() -> None:
    node = "u12-22"
    en, eth = s("chenone"), s("ethene")
    prods = unique_flat(run(C22, en, eth))
    if len(prods) != 1:
        fail(f"u12-22: rule C22 on cyclohexenone and ethene gives {prods}")
        return
    p = prods[0]
    # Distractors as graph edits: one new bond only (the end stays a vinyl), and a pi bond left in the four ring.
    m = Chem.RWMol(mol(p))
    four = [r for r in m.GetRingInfo().AtomRings() if len(r) == 4][0]
    six = [r for r in m.GetRingInfo().AtomRings() if len(r) == 6][0]
    outer = [i for i in four if i not in six]
    m.GetBondBetweenAtoms(outer[0], outer[1]).SetBondType(Chem.BondType.DOUBLE)
    ene = flat(Chem.MolToSmiles(sanitized(m.GetMol())))
    m = Chem.RWMol(mol(p))
    fused = [i for i in four if i in six]
    tip = [i for i in outer if m.GetBondBetweenAtoms(i, fused[0]) is not None or m.GetBondBetweenAtoms(i, fused[1]) is not None]
    a_out, b_out = outer
    host = [f for f in fused if m.GetBondBetweenAtoms(a_out, f) is not None][0]
    m.RemoveBond(a_out, host)
    m.GetBondBetweenAtoms(a_out, b_out).SetBondType(Chem.BondType.DOUBLE)
    vinyl = flat(Chem.MolToSmiles(sanitized(m.GetMol())))
    del tip
    pairs = c_pairs(en, eth)
    pick(node, "u12-22-worked", "Cyclohex-2-enone and ethene are lit with UV. Pick the product.",
         [("cb", p, "bicyclo[4.2.0]octan-2-one", "Each alkene end bonds one end of the other. Two new sigma bonds close a four ring."),
          ("ene", ene, "bicyclo[4.2.0]oct-7-en-2-one", "Both pi bonds become sigma bonds. No C=C is left in the four ring."),
          ("vinyl", vinyl, _vinyl_name(vinyl), "Only one new bond formed here. A [2+2] makes two at once and closes a ring.")],
         [p], "cb",
         "Worked example. Two pi pairs is even, so heat would need an antarafacial path. Light makes the suprafacial path allowed, and the two C=C join into a cyclobutane fused to the ring.",
         prov(f"rule C22 by reaction SMARTS; {pairs} pi pairs, rule CYC", S306, CYC_CONV),
         with_steps(pair((en, nm("chenone"), "Cyclohexenone"), (eth, nm("ethene"), "Ethene")), [
             "Count the pi pairs that take part: the ring C=C and the ethene C=C. Two pairs, even.",
             "Even with heat would need one part to add from its far face. That twist is too hard, so heat does nothing.",
             "Light reverses the rule: even is now suprafacial and allowed.",
             "Each end of one C=C bonds one end of the other. A four ring forms, fused to the six ring. The C=O stays.",
         ]),
         brief="Count the pi pairs, then check heat or light.", level=0, concepts=MO)

    ask(node, "u12-22-count", "Two alkenes join into a cyclobutane in one step. Pick what it needs.",
        [("light", "Light", "Two pi pairs is even. Light makes the suprafacial path allowed."),
         ("heat", "Heat alone", "Heat with an even count needs an antarafacial twist, too strained for two alkenes."),
         ("acid", "A strong acid", "No ion forms. All the bonds change at once, around a ring of four atoms.")],
        {"light": "supra-light", "heat": "supra-heat", "acid": None},
        "supra-light" if path_for(c_pairs(eth, eth), True) == "supra" else "supra-heat" if path_for(c_pairs(eth, eth), False) == "supra" else None,
        "light",
        "Count the pi pairs: one from each alkene, two in all. Even with heat is antarafacial; light makes it suprafacial.",
        prov("rule CYC on two pairs", S306, CYC_CONV), pair((eth, nm("ethene"), "Alkene"), (eth, nm("ethene"), "Alkene")),
        level=1, concepts=MO)

    e_homo, e_lumo = huckel(2)
    b_homo, b_lumo = huckel(4)
    words = {2: "both", 1: "one", 0: "none"}
    ask(node, "u12-22-phase", "Heat: one ethene's HOMO meets the other's LUMO. Pick what the end lobes do.",
        [("one", "One end matches, one end clashes", "The HOMO ends share a sign; the LUMO ends do not. One new bond would be antibonding."),
         ("both", "Both ends match", "Both match for butadiene with ethene. Two ethenes clash at one end."),
         ("none", "Neither end matches", "Line them up: the first ends share a sign, so one bond is fine.")],
        {"one": "one", "both": "both", "none": "none"}, words[phase_matches(e_homo, e_lumo)], "one",
        "The pi orbital has the same sign at both carbons; pi* changes sign. Joined end to end on one face, one new bond is bonding and one is not, so heat cannot do it.",
        prov("rules HUCKEL and PHASE on two 2-carbon pi systems", S306, CYC_CONV),
        with_steps(orbitals(orbital(e_homo, "Ethene HOMO, pi"), orbital(e_lumo, "Ethene LUMO, pi*")), [
            f"Ethene HOMO, pi: {signs(e_homo)}.",
            f"Ethene LUMO, pi*: {signs(e_lumo)}.",
            "Line C1 over C1 and C2 over C2. Same sign bonds; opposite signs clash.",
        ]), level=1, concepts=MO)

    ask(node, "u12-22-phase42", "Heat: butadiene's HOMO meets ethene's LUMO. Pick what the end lobes do.",
        [("both", "Both ends match", "C1 and C4 of the diene HOMO have opposite signs, like the two ends of pi*."),
         ("one", "One end matches, one end clashes", "That is two ethenes. The diene's HOMO flips sign along the chain."),
         ("none", "Neither end matches", "Line them up: C1 matches C1, and C4 matches C2.")],
        {"one": "one", "both": "both", "none": "none"}, words[phase_matches(b_homo, e_lumo)], "both",
        "Butadiene's HOMO has opposite signs at C1 and C4, and so does ethene's pi*. Both new bonds are bonding, so heat allows the Diels-Alder.",
        prov("rules HUCKEL and PHASE on butadiene and ethene", S306, CYC_CONV),
        with_steps(orbitals(orbital(b_homo, "Butadiene HOMO"), orbital(e_lumo, "Ethene LUMO, pi*")), [
            f"Butadiene HOMO: {signs(b_homo)}.",
            f"Ethene LUMO, pi*: {signs(e_lumo)}.",
            "Join diene C1 to ethene C1, and diene C4 to ethene C2. Compare the signs at each new bond.",
        ]), level=1, concepts=MO + DA_T)

    ask(node, "u12-22-light-phase", "Light lifts one ethene electron into pi*. Pick what the end lobes do now.",
        [("both", "Both ends match", "The lifted electron sits in pi*. Its signs match the other ethene's pi* at both ends."),
         ("one", "One end still clashes", "That is the heat case. Light changes which orbital gives the electrons."),
         ("none", "Neither end matches", "pi* meets pi*: same pattern, so both ends share a sign.")],
        {"one": "one", "both": "both", "none": "none"}, words[phase_matches(e_lumo, e_lumo)], "both",
        "With light the excited ethene's highest filled orbital is pi*. It matches the other ethene's LUMO at both ends, so the [2+2] is allowed.",
        prov("rules HUCKEL and PHASE with the excited ethene's highest filled orbital taken as its pi*", S306, CYC_CONV),
        orbitals(orbital(e_lumo, "Excited ethene, pi*"), orbital(e_lumo, "Ethene LUMO, pi*")), level=2, concepts=MO)

    bd = s("butadiene")
    rings = {4: path_for(c_pairs(eth, eth), True) == "supra", 6: path_for(c_pairs(bd, eth), True) == "supra"}
    ask(node, "u12-22-light42", "Butadiene and ethene are lit with UV. Pick the ring a one-face path can close.",
        [("four", "A four ring, from one diene C=C", "One diene C=C and the ethene make two pairs. Light allows that on one face."),
         ("six", "A six ring, the Diels-Alder", "Three pairs on one face needs heat. Light turns it antarafacial."),
         ("both", "Either ring", "Light reverses the rule, so only one count works on one face.")],
        {"four": {4}, "six": {6}, "both": {4, 6}}, {k for k, v in rings.items() if v}, "four",
        "Light reverses the heat rule. Three pairs, the [4+2], is now antarafacial; two pairs, a [2+2], is suprafacial.",
        prov("rule CYC on two and three pairs with light", S306, CYC_CONV),
        pair((bd, nm("butadiene"), "Diene"), (eth, nm("ethene"), "Alkene")), level=2, concepts=MO + DA_T)

    geo = {"anta": allowed(2, False, 1), "supra": allowed(2, False, 0)}
    ask(node, "u12-22-antara", "Two alkenes with heat alone. Pick the path the orbital rules allow.",
        [("anta", "One alkene adds from its far face", "That is antarafacial on one part. Allowed, but a C=C cannot twist that far."),
         ("supra", "Both add on the same face", "Suprafacial on both is the light path for two pairs."),
         ("never", "No path at all", "One path is allowed on paper. It is just too strained to happen.")],
        {"anta": "anta", "supra": "supra", "never": None},
        "anta" if geo["anta"] and not geo["supra"] else None, "anta",
        "Suprafacial means both new bonds form on one face of a pi system; antarafacial means opposite faces. With heat, two pairs need one antarafacial part, which is why thermal [2+2] reactions are not seen.",
        prov("rule CYC with 0 and 1 antarafacial parts", S306, CYC_CONV),
        pair((eth, nm("ethene"), "Alkene"), (eth, nm("ethene"), "Alkene")), level=2, concepts=MO)

    tri = s("triene135")
    pr = c_pairs(tri, eth)
    ask(node, "u12-22-62", "A triene's two ends join both alkene carbons. Pick what a one-face path needs.",
        [("light", "Light", "Three pairs plus one is four, even. Light makes even suprafacial."),
         ("heat", "Heat", "Heat on one face needs an odd count, like the [4+2]."),
         ("either", "Heat or light", "The two conditions always give opposite results.")],
        {"light": "light", "heat": "heat", "either": None},
        "light" if allowed(pr, True, 0) and not allowed(pr, False, 0) else "heat" if allowed(pr, False, 0) else None, "light",
        "Count pairs: three from the triene and one from the alkene. Four is even, so the suprafacial path needs light.",
        prov(f"rule CYC on {pr} pairs", S306, CYC_CONV),
        pair((tri, nm("triene135"), "Triene"), (eth, nm("ethene"), "Alkene")), level=2, concepts=MO)


def _vinyl_name(smi: str) -> str:
    """The OPSIN name of the one-bond distractor, checked like every name."""
    for name in ("3-ethenylcyclohexan-1-one", "2-ethenylcyclohexan-1-one", "3-ethylcyclohex-2-en-1-one"):
        got = g.run_opsin([name])[0]
        if got and flat(got) == flat(smi):
            return name
    raise ValueError(f"no name for {smi}")


def node_15h() -> None:
    node = "u12-15h"
    m5, m1, m2 = s("mecp5"), s("mecp1"), s("mecp2")
    first = h15(m5)
    pick(node, "u12-15h-worked", "5-Methylcyclopentadiene stands at room temperature. Pick what one H shift makes.",
         [("one", m1, nm("mecp1"), "The H on C5 moves to the next ring carbon. Both C=C shift, and the methyl ends on a C=C."),
          ("two", m2, nm("mecp2"), "This needs a second shift. One shift puts the methyl next to the CH₂."),
          ("same", m5, nm("mecp5"), "The H does move. The methyl group stays put; the H is what shifts.")],
         first, "one",
         "Worked example. Five atoms take part: C5 with its H, then the two C=C. The H moves to the far end of that chain, which in the ring is the carbon next door.",
         prov("rule H15 as a graph edit", S308, SIG_CONV),
         with_steps(structure(m5, nm("mecp5"), "5-Methylcyclopentadiene"), [
             "Start at C5, the sp3 carbon with an H and the methyl. Count along the ring: C5, C1=C2, C3=C4.",
             "The H leaves C5 and lands on C4, the fifth atom. In a five ring C4 sits next to C5.",
             "The pi bonds move one place: C5=C1 and C2=C3. C4 is now the CH₂.",
             "The methyl carbon is now on a C=C, next to the CH₂: 1-methylcyclopentadiene.",
         ]),
         brief="Number the five atoms from the C-H carbon. The H moves from 1 to 5.", level=0, concepts=BOND + MO)

    moved = h15_moved()
    ask(node, "u12-15h-atoms", "In a [1,5] H shift, pick the atoms the H moves between.",
        [("c15", "C1 and C5, the two ends", "The H leaves one end of the five-atom chain and lands on the other."),
         ("c13", "C1 and C3", "That would be a [1,3] shift. The numbers name where the H starts and lands."),
         ("c12", "C1 and C2", "Moving to the next atom along the chain is a [1,2] shift.")],
        {"c15": (1, 5), "c13": (1, 3), "c12": (1, 2)}, moved, "c15",
        "The numbers in [1,5] count atoms on each side: the H stays atom 1 of its piece and moves to atom 5 of the chain.",
        prov("the atoms whose H count changes in rule H15", S307, SIG_CONV),
        structure(m5, nm("mecp5"), "5-Methylcyclopentadiene"), level=1, concepts=BOND)

    ask(node, "u12-15h-face", "A [1,5] H shift runs with heat. Pick the face the H moves across.",
        [("supra", "One face, suprafacial", "Two pi pairs and the C-H sigma pair make three. Odd with heat is suprafacial."),
         ("antara", "Top to bottom, antarafacial", "Antarafacial with heat needs an even count, like a [1,7] shift."),
         ("light", "It needs light", "It runs at room temperature, no light needed.")],
        {"supra": "supra", "antara": "antara", "light": None}, path_for(3, False), "supra",
        "Count the pairs: two C=C and the C-H sigma bond, three in all. Odd with heat is suprafacial, so the H slides across one face.",
        prov("rule CYC as Table 30.3 states it for sigmatropic shifts, on 3 pairs", S307, SIG_CONV),
        structure(m5, nm("mecp5"), "5-Methylcyclopentadiene"), level=1, concepts=MO)

    shifts = {"13": 2, "15": 3, "17": 4}
    ok = [k for k, n in shifts.items() if path_for(n, False) == "supra"]
    ask(node, "u12-15h-which", "Pick the H shift heat allows on one face.",
        [("15", "[1,5]: two C=C and the C-H", "Three pairs is odd. Heat allows it on one face."),
         ("13", "[1,3]: one C=C and the C-H", "Two pairs, even: heat needs the far face, and an H cannot reach it across three atoms."),
         ("17", "[1,7]: three C=C and the C-H", "Four pairs, even: with heat this one is antarafacial.")],
        {"15": "15", "13": "13", "17": "17"}, ok[0] if len(ok) == 1 else None, "15",
        "Count C=C plus the C-H sigma pair. Only the odd count, the [1,5] shift, is suprafacial with heat.",
        prov("rule CYC on 2, 3 and 4 pairs", S307, SIG_CONV), structure(m5, nm("mecp5"), "5-Methylcyclopentadiene"),
        level=2, concepts=MO)

    ask(node, "u12-15h-17", "A [1,7] H shift runs with heat. Pick the face the H crosses.",
        [("antara", "Top to bottom, antarafacial", "Four pairs is even. Heat needs opposite faces, and a long chain can twist to allow it."),
         ("supra", "One face, suprafacial", "One face with heat needs an odd count, as in the [1,5] shift."),
         ("light", "It cannot run with heat", "It can: the seven-atom chain is long enough to twist.")],
        {"antara": "antara", "supra": "supra", "light": None}, path_for(4, False), "antara",
        "Three C=C and the C-H make four pairs. Even with heat is antarafacial: the H leaves the top face and lands on the bottom.",
        prov("rule CYC as Table 30.3 states it, on 4 pairs", S307, SIG_CONV), structure(s("hept"), nm("hept"), "A [1,7] chain: H on C7"),
        level=2, concepts=MO)

    second = h15(m1)
    pick(node, "u12-15h-second", "1-Methylcyclopentadiene moves one more H. Pick the new isomer.",
         [("two", m2, nm("mecp2"), "The CH₂ gives an H to the carbon across from the methyl side. The methyl ends one carbon further from the CH₂."),
          ("one", m1, nm("mecp1"), "This is the start. Ask where the CH₂ can send its H."),
          ("exo", "C=C1C=CCC1", "3-methylidenecyclopent-1-ene", "Only ring H move here. The mixture holds the 1-, 2- and 5-methyl isomers.")],
         second, "two",
         "The CH₂ sends an H one way to remake 5-methylcyclopentadiene, or the other way to make 2-methylcyclopentadiene. The three isomers mix at room temperature.",
         prov("rule H15 on 1-methylcyclopentadiene", S308, SIG_CONV), structure(m1, nm("mecp1"), "1-Methylcyclopentadiene"),
         level=2, concepts=BOND)


_EXTRA: dict[str, str] = {}


def _from_name(name: str) -> str:
    if name not in _EXTRA:
        got = g.run_opsin([name])[0]
        if not got:
            raise ValueError(f"OPSIN could not read {name}")
        _EXTRA[name] = canon(got)
    return _EXTRA[name]


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

def build() -> None:
    load_names()
    check_sources()
    for builder in (node_da, node_da_more, node_22, node_electro, node_cope, node_claisen, node_15h):
        builder()
    check_names()
    for node in POOLS:  # easier first, the worked example (level 0) at the top; stable within a level
        POOLS[node].sort(key=lambda e: e["item"]["beat"]["levels"][0])
    for node, entries in POOLS.items():
        if not 6 <= len(entries) <= 11:
            fail(f"{node}: {len(entries)} items, outside 6 to 11")
        levels = [e["item"]["beat"]["levels"][0] for e in entries]
        if levels != sorted(levels):
            fail(f"{node}: levels {levels} do not rise")
        if levels[0] != 0:
            fail(f"{node}: does not open on a worked example")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")
    FAILURES.extend(g.FAILURES)


HEADER = '''/**
 * Unit 12 (pericyclic reactions) problem pools, a DRAFT.
 * GENERATED by scripts/u12_pools.py. Do not edit by hand: edit the specs in
 * the script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review. Each
 * answer was derived by the script: Diels-Alder and [3,3] shifts as reaction
 * SMARTS, cis or trans and endo or exo from 3-D models, s-cis from a 3-D
 * dihedral, con or dis from the pi-pair count, regiochemistry from Houk's rule,
 * every name read back by OPSIN. The script refuses to write this file when an
 * authored key disagrees with what it derived, or when a named OpenStax
 * example (sections 14.5, 30.2, 30.8) does not come out as the book says.
 *
 * Each lesson opens on a worked example with its steps shown (level 0), then
 * rises in difficulty.
 */
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import type { UnitPools } from "../u1/types";
'''


def emit() -> str:
    ts = lambda v: json.dumps(pretty(v), ensure_ascii=False, indent=2)  # noqa: E731
    out = [HEADER, "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */", "export const U12_POOLS: UnitPools = {"]
    for node, entries in POOLS.items():
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U12_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U12_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    return "\n".join(out)


def main() -> int:
    check = "--check" in sys.argv
    try:
        build()
    except Exception as exc:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        print(f"REFUSED: {type(exc).__name__}: {exc}")
        return 1
    if FAILURES:
        print("REFUSED. Nothing written:")
        for f in FAILURES:
            print("  " + f)
        return 1
    text = emit()
    if g.EM_DASH in text:
        print("REFUSED: an em dash reached the output")
        return 1
    if check:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == text
        print("up to date" if same else "STALE")
        return 0 if same else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
    print("answer slot spread: " + ", ".join(f"{k}: {CORRECT_INDEX.count(k)}" for k in range(4)))
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
