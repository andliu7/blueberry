"""
Unit 13, the 5 Dec 2026 build (orgo2-dec04, piece units-10-13). A DRAFT, like
every entry in scripts/u13_pools.py, which imports this file and calls the
node builders below from its own build(). Nothing here runs on its own.

WHAT IT ADDS, each answer a graph edit on the structure (never typed):

1. u13-periodic (spine). The sugar rule the plan asks for, now that a source
   is named: periodic acid cuts a C-C bond when each of its two carbons
   carries an OH or a C=O; each cut uses one HIO4. Rule P below. A carbon
   bonded to an OR (a glycoside's C1) or to the ring O carries neither, so a
   methyl hexopyranoside is cut twice and loses C3 as formic acid, while a
   methyl pentofuranoside is cut once and gives none: the ring-size test of
   Jackson and Hudson (J. Am. Chem. Soc. 1937, 59, 994-1003,
   doi:10.1021/ja01285a010; reviewed by J. M. Bobbitt, Adv. Carbohydr. Chem.
   1956, 11, 1-41, doi:10.1016/s0096-5332(08)60115-0). Both DOIs were looked
   up on Crossref on 5 Dec 2026; the papers were not read in full, so every
   claim an item makes is one Rule P derives and the review's abstract-level
   record states.
2. The five side quests the plan lists (approved, orgo2-dec04):
     u13-protect   CH3I/Ag2O permethylation, Ac2O/pyridine peracetylation (OpenStax 25.6)
     u13-tests     Tollens' and Benedict's tests, fructose, disaccharides (OpenStax 25.6, 25.8)
     u13-kiliani   Kiliani-Fischer: chain plus one, a C2 epimer pair (OpenStax 25.6)
     u13-wohl      Wohl degradation: chain minus one (OpenStax 25.6). Ruff is not taught:
                   OpenStax does not cover it and no source was checked this round.
     u13-osazone   C1 and C2 become C=N-NHPh, so C2 epimers and the matching ketose give
                   one osazone (E. Fischer, Ber. Dtsch. Chem. Ges. 1884, 17, 579-584,
                   doi:10.1002/cber.188401701158, looked up on Crossref 5 Dec 2026).

RULES (graph edits):
P. Periodic acid: mark every C-C bond whose two carbons each carry an OH or a
   C=O; cut them all; each cut carbon gains one OH per cut; a carbon left with
   two OH loses water to a C=O (repeat). The pieces are read off by RDKit:
   CH2OH ends become formaldehyde, CH(OH) cut twice and the CHO end become
   formic acid, a ketone C=O cut twice becomes CO2.
E. Ether and ester: every OH oxygen takes CH3 (CH3I, Ag2O) or C(=O)CH3
   (Ac2O, pyridine), the anomeric OH included (OpenStax 25.6).
K. Kiliani-Fischer: the CHO carbon becomes CH(OH) carrying a new CHO; both
   configurations at the new stereocenter are made.
W. Wohl: C1 is removed and C2's OH becomes the new C=O.
Z. Osazone: C1 and C2 are both made C=O, then each C=O becomes C=N-NHPh.
"""
from __future__ import annotations

import types

from rdkit import Chem
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers, StereoEnumerationOptions

g: types.ModuleType  # u13_pools, bound by bind()

SINGLE, DOUBLE = Chem.BondType.SINGLE, Chem.BondType.DOUBLE

JH = "Jackson and Hudson, J. Am. Chem. Soc. 1937, 59, 994 (doi:10.1021/ja01285a010)"
BOBBITT = "Bobbitt, Adv. Carbohydr. Chem. 1956, 11, 1 (doi:10.1016/s0096-5332(08)60115-0)"
FISCHER84 = "E. Fischer, Ber. Dtsch. Chem. Ges. 1884, 17, 579 (doi:10.1002/cber.188401701158)"
S258 = "ch. 25, section 25.8"

PERIODIC_CONV = ("periodic acid cuts a C-C bond whose two carbons each carry an OH or a carbonyl, one HIO4 per cut; a carbon "
                 "bonded to an OR or the ring O is not cut; a methyl hexopyranoside takes two and gives one formic acid, a "
                 "methyl pentofuranoside takes one and gives none (" + JH + "; " + BOBBITT + ")")
PROTECT_CONV = ("Ac2O in pyridine turns every OH, the anomeric one included, into an acetate ester; CH3I with Ag2O turns "
                "every OH into a methyl ether (OpenStax 25.6)")
TEST_CONV = ("Tollens' reagent (Ag+ in aqueous NH3) and Benedict's (Cu2+ in aqueous citrate) test for reducing sugars; "
             "every aldose reduces them, and fructose does too because base turns it into an aldose (OpenStax 25.6)")
DISACC_CONV = ("maltose and lactose keep one hemiacetal and are reducing; sucrose joins both anomeric carbons and is "
               "nonreducing (OpenStax 25.8)")
KF_CONV = ("Kiliani-Fischer: HCN adds to the CHO, then the nitrile becomes a CHO; the new stereocenter forms both ways, "
           "giving two C2 epimers; D-arabinose gives D-glucose and D-mannose (OpenStax 25.6)")
WOHL_CONV = ("Wohl degradation: NH2OH makes the oxime, Ac2O dehydrates it to a nitrile, base removes HCN; the aldose "
             "loses C1; D-galactose gives D-lyxose (OpenStax 25.6)")
OSAZONE_CONV = "phenylhydrazine turns C1 and C2 of a sugar into C=N-NHPh, so sugars that differ only at C1 or C2 give one osazone (" + FISCHER84 + ")"


def bind(module: types.ModuleType) -> None:
    global g
    g = module


def prov_src(what: str, source: str, section: str = "ch. 25, section 25.6") -> str:
    """Provenance for a rule from a named paper; the sugar terms rest on OpenStax."""
    return (f"{g.SCRIPT}: {what}. The rule rests on {source}, looked up on Crossref on 5 Dec 2026. "
            f"Sugar terms: OpenStax Organic Chemistry {section} (CC BY-NC-SA); no wording copied.")


# ---------------------------------------------------------------------------
# Graph edits
# ---------------------------------------------------------------------------

def _oh(m: Chem.Mol, i: int) -> list[int]:
    return [n.GetIdx() for n in m.GetAtomWithIdx(i).GetNeighbors()
            if n.GetSymbol() == "O" and n.GetDegree() == 1 and n.GetTotalNumHs() == 1
            and m.GetBondBetweenAtoms(i, n.GetIdx()).GetBondType() == SINGLE]


def _carries(m: Chem.Mol, i: int) -> bool:
    a = m.GetAtomWithIdx(i)
    return a.GetSymbol() == "C" and (bool(_oh(m, i)) or g.dbl_o(m, i) is not None)


def periodate(smi: str) -> tuple[int, list[tuple[str, frozenset[int]]]]:
    """Rule P. Returns (cuts, pieces), each piece (canonical SMILES, original atom indices in it)."""
    m = g.mol(smi)
    cuts = [(b.GetBeginAtomIdx(), b.GetEndAtomIdx()) for b in m.GetBonds()
            if b.GetBondType() == SINGLE and _carries(m, b.GetBeginAtomIdx()) and _carries(m, b.GetEndAtomIdx())]
    rw = Chem.RWMol(m)
    for a in rw.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
        a.SetChiralTag(g.UNSPEC)
    for x, y in cuts:
        rw.RemoveBond(x, y)
        for c in (x, y):
            o = rw.AddAtom(Chem.Atom(8))
            rw.AddBond(c, o, SINGLE)
    changed = True
    while changed:
        changed = False
        for a in rw.GetAtoms():
            if a.GetSymbol() != "C":
                continue
            ohs = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "O" and n.GetDegree() == 1
                   and rw.GetBondBetweenAtoms(a.GetIdx(), n.GetIdx()).GetBondType() == SINGLE]
            if len(ohs) >= 2:
                rw.GetBondBetweenAtoms(a.GetIdx(), ohs[1]).SetBondType(DOUBLE)
                rw.RemoveAtom(ohs[0])
                changed = True
                break
    out = rw.GetMol()
    for a in out.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(out)
    pieces = []
    for idxs in Chem.GetMolFrags(out):
        sub = Chem.RWMol(out)
        for i in sorted((k for k in range(out.GetNumAtoms()) if k not in idxs), reverse=True):
            sub.RemoveAtom(i)
        frag = sub.GetMol()
        Chem.SanitizeMol(frag)
        origs = frozenset(a.GetIntProp("orig") for a in frag.GetAtoms() if a.HasProp("orig"))
        pieces.append((g.canon(Chem.MolToSmiles(frag)), origs))
    return len(cuts), pieces


FORMIC, FORMALDEHYDE, CO2 = "O=CO", "C=O", "O=C=O"


def piece_counts(smi: str) -> tuple[int, int, int]:
    """(formic acid, formaldehyde, CO2) among the pieces."""
    _, pieces = periodate(smi)
    s = [p for p, _ in pieces]
    return s.count(g.canon(FORMIC)), s.count(g.canon(FORMALDEHYDE)), s.count(g.canon(CO2))


def piece_of(smi: str, atom: int) -> str:
    _, pieces = periodate(smi)
    return [p for p, o in pieces if atom in o][0]


def _cap(rw: Chem.RWMol, at: int, frag: str) -> None:
    """Bond fragment `frag` (its first atom) to atom `at`."""
    f = g.mol(frag)
    base = rw.GetNumAtoms()
    for a in f.GetAtoms():
        rw.AddAtom(Chem.Atom(a.GetAtomicNum()))
    for b in f.GetBonds():
        rw.AddBond(base + b.GetBeginAtomIdx(), base + b.GetEndAtomIdx(), b.GetBondType())
    rw.AddBond(at, base, SINGLE)


def _flat(rw: Chem.RWMol, i: int) -> None:
    """An atom whose bonds were edited: no stereo tag, H count left to RDKit."""
    a = rw.GetAtomWithIdx(i)
    a.SetChiralTag(g.UNSPEC)
    a.SetNumExplicitHs(0)
    a.SetNoImplicit(False)


def _finish(rw: Chem.RWMol) -> str:
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return g.canon(Chem.MolToSmiles(out))


def cap_oh(smi: str, frag: str) -> str:
    """Rule E: every OH oxygen takes `frag` (CH3 or an acetyl)."""
    m = g.mol(smi)
    rw = Chem.RWMol(m)
    for a in m.GetAtoms():
        if a.GetSymbol() == "O" and a.GetTotalNumHs() == 1 and a.GetDegree() == 1:
            _cap(rw, a.GetIdx(), frag)
    return _finish(rw)


def permethyl(smi: str) -> str:
    return cap_oh(smi, "C")


def peracetyl(smi: str) -> str:
    return cap_oh(smi, "C(C)=O")


def count_oh(smi: str) -> int:
    m = g.mol(smi)
    return sum(1 for a in m.GetAtoms() if a.GetSymbol() == "O" and a.GetTotalNumHs() == 1 and a.GetDegree() == 1)


def kiliani(smi: str) -> list[str]:
    """Rule K: both C2 epimers of the aldose one carbon longer."""
    if g.c1_group(smi) != "aldehyde":
        raise ValueError(f"{smi}: Kiliani-Fischer needs an aldose")
    co, o = g.carbonyl(smi)
    rw = Chem.RWMol(g.mol(smi))
    rw.GetBondBetweenAtoms(co, o).SetBondType(SINGLE)
    _flat(rw, co)
    c = rw.AddAtom(Chem.Atom(6))
    oo = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(co, c, SINGLE)
    rw.AddBond(c, oo, DOUBLE)
    flat_new = _finish(rw)
    opts = StereoEnumerationOptions(onlyUnassigned=True)
    out = sorted({g.canon(Chem.MolToSmiles(x)) for x in EnumerateStereoisomers(g.mol(flat_new), options=opts)})
    if len(out) != 2:
        raise ValueError(f"{smi}: Kiliani-Fischer gave {len(out)} products")
    return out


def wohl(smi: str) -> str:
    """Rule W: C1 goes, C2's OH becomes the C=O."""
    if g.c1_group(smi) != "aldehyde":
        raise ValueError(f"{smi}: Wohl needs an aldose")
    p = g.chain(smi)
    m = g.mol(smi)
    c1, c2 = p[0], p[1]
    o1 = g.dbl_o(m, c1)
    o2 = g.oh_on(m, c2)
    rw = Chem.RWMol(m)
    rw.GetBondBetweenAtoms(c2, o2).SetBondType(DOUBLE)
    _flat(rw, c2)
    for i in sorted((c1, o1), reverse=True):
        rw.RemoveAtom(i)
    return _finish(rw)


def osazone(smi: str) -> str:
    """Rule Z: C1 and C2 become C=O, then each C=O becomes C=N-NH-Ph."""
    p = g.chain(smi)
    m = g.mol(smi)
    rw = Chem.RWMol(m)
    for c in p[:2]:
        if g.dbl_o(m, c) is None:
            o = g.oh_on(m, c)
            rw.GetBondBetweenAtoms(c, o).SetBondType(DOUBLE)
            _flat(rw, c)
    mid = rw.GetMol()
    Chem.SanitizeMol(mid)
    rw = Chem.RWMol(mid)
    for c in p[:2]:
        o = g.dbl_o(mid, c)
        rw.GetAtomWithIdx(o).SetAtomicNum(7)
        _cap(rw, o, "Nc1ccccc1")
    return _finish(rw)


# ---------------------------------------------------------------------------
# u13-periodic (spine, Stage C)
# ---------------------------------------------------------------------------

def _words(n: int) -> str:
    return ["no", "one", "two", "three", "four", "five", "six"][n]


def _pieces_text(t: tuple[int, int, int]) -> str:
    parts = []
    if t[0]:
        parts.append(f"{_words(t[0])} formic acid")
    if t[1]:
        parts.append(f"{_words(t[1])} formaldehyde")
    if t[2]:
        parts.append(f"{_words(t[2])} CO₂")
    s = ", ".join(parts)
    return s[0].upper() + s[1:]


def node_periodic() -> None:
    node = "u13-periodic"
    gly = g.sg("gly_d")
    glc = g.sg("glc")
    fru = g.sg("fru")
    cuts_gly, _ = periodate(gly)

    g.ask(node, "u13-pa-meet", "How many C-C bonds does periodic acid cut in D-glyceraldehyde?",
          [("two", "Two, both C-C bonds", "C1 has a carbonyl, C2 and C3 each have an OH. Both bonds join two such carbons."),
           ("one", "One, only the C1-C2 bond", "C2-C3 joins two carbons that each carry an OH, so it is cut too."),
           ("none", "None, there is no diol", "A carbonyl next to a C-OH counts, and so does a pair of C-OH carbons.")],
          {"two": 2, "one": 1, "none": 0}, cuts_gly, "two",
          "**Periodic acid**, HIO₄, cuts a C-C bond when each of its two carbons carries an OH or a carbonyl. "
          "Each cut uses one HIO₄. D-glyceraldehyde has three such carbons in a row, so both bonds are cut.",
          prov_src("Rule P, the bonds whose carbons each carry OH or the carbonyl, counted by RDKit", JH + "; " + BOBBITT),
          g.big(gly, g.NAMES["gly_d"], "D-glyceraldehyde; HIO₄"), level=0, concepts=g.OX, convention=PERIODIC_CONV)

    end = g.chain(gly)[-1]
    end_piece = piece_of(gly, end)
    g.pick(node, "u13-pa-end", "What does periodic acid turn D-glyceraldehyde's CH₂OH end into?",
           [g.o("hcho", FORMALDEHYDE, "formaldehyde", "The CH₂OH carbon is cut once. It gains one bond to O and becomes formaldehyde."),
            g.o("hcooh", FORMIC, "formic acid", "Formic acid comes from a carbon cut twice, or from the CHO end."),
            g.o("meoh", "CO", "methanol", "Periodic acid oxidizes. The CH₂OH carbon gains a bond to O, so it cannot stay an alcohol."),
            g.o("co2", CO2, "carbon dioxide", "CO₂ comes from a ketone carbonyl cut on both sides. This end is cut once.")],
           [end_piece], "hcho",
           "Each cut gives each of its two carbons one more bond to O. A CH₂OH end cut once becomes formaldehyde.",
           prov_src("Rule P, then the piece holding C3", JH + "; " + BOBBITT),
           g.big(gly, g.NAMES["gly_d"], "D-glyceraldehyde; HIO₄"), concepts=g.OX, convention=PERIODIC_CONV)

    t_gly = piece_counts(gly)
    g.ask(node, "u13-pa-gly-pieces", "Which pieces form when both C-C bonds of D-glyceraldehyde are cut?",
          [("a", _pieces_text(t_gly), "C1 (the CHO) and C2 (cut twice) each become formic acid. C3 becomes formaldehyde."),
           ("b", _pieces_text((3, 0, 0)), "Only a carbon cut twice, or the CHO end, gives formic acid. C3 is cut once."),
           ("c", _pieces_text((1, 2, 0)), "C2 is cut on both sides. It gains two bonds to O and leaves as formic acid.")],
          {"a": t_gly, "b": (3, 0, 0), "c": (1, 2, 0)}, t_gly, "a",
          "Add one bond to O per cut. CHO plus one is formic acid, CH(OH) cut twice is formic acid, CH₂OH cut once is formaldehyde.",
          prov_src("Rule P, the pieces read off by RDKit", JH + "; " + BOBBITT),
          g.big(gly, g.NAMES["gly_d"], "D-glyceraldehyde; HIO₄"), concepts=g.OX, convention=PERIODIC_CONV)

    cuts_glc, _ = periodate(glc)
    g.ask(node, "u13-pa-glc-count", "How many HIO₄ does D-glucose's open chain use up?",
          [("five", "Five, one per C-C bond", "C1 has the carbonyl and C2 to C6 each have an OH, so all five C-C bonds are cut."),
           ("four", "Four, the C-OH pairs only", "The C1-C2 bond counts too: a carbonyl beside a C-OH is cut."),
           ("six", "Six, one per carbon", "HIO₄ is used per bond cut, and six carbons in a chain have five bonds.")],
          {"five": 5, "four": 4, "six": 6}, cuts_glc, "five",
          "Every carbon of the chain carries an OH or the carbonyl, so every C-C bond is cut. Five bonds, five HIO₄.",
          prov_src("Rule P on D-glucose, cuts counted by RDKit", JH + "; " + BOBBITT),
          g.big(glc, g.NAMES["glc"], "D-glucose; HIO₄"), concepts=g.OX, convention=PERIODIC_CONV)

    t_glc = piece_counts(glc)
    g.ask(node, "u13-pa-glc-pieces", "Which pieces form when every C-C bond of open-chain D-glucose is cut?",
          [("a", _pieces_text(t_glc), "C1 to C5 each end up with three bonds to O: formic acid. C6, the CH₂OH, gives formaldehyde."),
           ("b", _pieces_text((4, 2, 0)), "Two formaldehyde would need two CH₂OH ends. Glucose has a CHO at one end."),
           ("c", _pieces_text((6, 0, 0)), "C6 is cut only once, so it stops at formaldehyde.")],
          {"a": t_glc, "b": (4, 2, 0), "c": (6, 0, 0)}, t_glc, "a",
          "The CHO end and every inner CH(OH) become formic acid. Only the CH₂OH end becomes formaldehyde.",
          prov_src("Rule P on D-glucose, pieces read off by RDKit", JH + "; " + BOBBITT),
          g.big(glc, g.NAMES["glc"], "D-glucose; HIO₄"), level=2, concepts=g.OX, convention=PERIODIC_CONV)

    t_fru = piece_counts(fru)
    g.ask(node, "u13-pa-fru", "Which pieces does periodic acid make from open-chain D-fructose?",
          [("a", _pieces_text(t_fru), "Both ends are CH₂OH, so two formaldehyde. The ketone C2, cut on both sides, leaves as CO₂."),
           ("b", _pieces_text(t_glc), "That is glucose's set. Fructose has CH₂OH at both ends and a ketone at C2."),
           ("c", _pieces_text((4, 2, 0)), "The ketone carbon is cut twice. It ends with four bonds to O, which is CO₂.")],
          {"a": t_fru, "b": t_glc, "c": (4, 2, 0)}, t_fru, "a",
          "A ketone carbon cut on both sides gains two bonds to O and leaves as CO₂. The two CH₂OH ends give formaldehyde, and C3 to C5 give formic acid.",
          prov_src("Rule P on D-fructose, pieces read off by RDKit", JH + "; " + BOBBITT),
          g.big(fru, g.NAMES["fru"], "D-fructose; HIO₄"), level=2, concepts=g.OX, convention=PERIODIC_CONV)

    me_a = g.opsin_smiles("methyl alpha-D-glucopyranoside")
    res = (periodate(me_a)[0], piece_counts(me_a)[0])
    g.ask(node, "u13-pa-glycoside", "What happens when methyl alpha-D-glucopyranoside meets periodic acid?",
          [("two", "Two HIO₄, one formic acid", "Only C2-C3 and C3-C4 join two C-OH carbons. C3, cut twice, leaves as formic acid."),
           ("five", "Five HIO₄, like the open chain", "A glycoside cannot open. C1 carries OCH₃ and C5 the ring O, so their bonds stay."),
           ("one", "One HIO₄, no formic acid", "That is a five-membered ring with one C-OH pair. This six-membered ring has three in a row.")],
          {"two": (2, 1), "five": (5, 5), "one": (1, 0)}, res, "two",
          "C1 carries the OCH₃ and the ring O, and C5 the ring O: neither counts. The C2, C3, C4 run is cut twice, and the middle carbon, C3, leaves as formic acid.",
          prov_src("Rule P on the glycoside, cuts and pieces read off by RDKit", JH + "; " + BOBBITT),
          g.big(me_a, "methyl alpha-D-glucopyranoside", "A methyl glycoside; HIO₄"), level=2, concepts=g.OX + g.ACETAL,
          convention=PERIODIC_CONV)

    furan = g.opsin_smiles("methyl alpha-D-arabinofuranoside")
    man = g.opsin_smiles("methyl alpha-D-mannopyranoside")
    ribf = g.opsin_smiles("methyl beta-D-ribofuranoside")
    opts = [g.o("pyr", man, "methyl alpha-D-mannopyranoside", "A six-membered ring keeps three C-OH carbons in a row. The middle one leaves as formic acid."),
            g.o("fur", furan, "methyl alpha-D-arabinofuranoside", "Its ring has only two C-OH carbons. One cut, and neither carbon is cut twice."),
            g.o("rib", ribf, "methyl beta-D-ribofuranoside", "A five-membered ring with two C-OH carbons. One cut gives two CHO groups and no formic acid.")]
    opts = g.lettered("u13-pa-ring", opts, "Glycoside")
    g.pick(node, "u13-pa-ring", "Which glycoside gives formic acid with periodic acid?", opts,
           [s for _, s, _, _, _ in opts if piece_counts(s)[0] > 0], "pyr",
           "A carbon cut on both sides leaves as formic acid. A pyranoside has a run of three C-OH carbons, so it gives one. A furanoside has two, so it gives none.",
           prov_src("Rule P on each option, formic acid counted", JH + "; " + BOBBITT),
           g.big(g.opsin_smiles("methyl beta-D-glucopyranoside"), "methyl beta-D-glucopyranoside", "Ring size from HIO₄"),
           level=2, concepts=g.OX + g.ACETAL, convention=PERIODIC_CONV)


# ---------------------------------------------------------------------------
# u13-protect (side quest after u13-glycoside)
# ---------------------------------------------------------------------------

def node_protect() -> None:
    node = "u13-protect"
    a_glc = g.sg("a_glc")
    b_glc = g.sg("b_glc")
    perme = permethyl(a_glc)
    tetra_me = g.opsin_smiles("2,3,4,6-tetra-O-methyl-alpha-D-glucopyranose")
    me_gly = g.glycoside(a_glc)

    g.pick(node, "u13-pr-meet", "What do CH₃I and Ag₂O make from alpha-D-glucopyranose?",
           [g.o("all", perme, "methyl 2,3,4,6-tetra-O-methyl-alpha-D-glucopyranoside", "Every OH becomes OCH₃, the C1 OH too.", "Every OH methylated"),
            g.o("four", tetra_me, "2,3,4,6-tetra-O-methyl-alpha-D-glucopyranose", "The C1 OH is an OH like the rest. It is methylated too.", "All but the C1 OH"),
            g.o("c1", me_gly, "methyl alpha-D-glucopyranoside", "Only C1 methylated is the glycoside from methanol and acid.", "Only the C1 OH")],
           [perme], "all",
           "Ag₂O is a mild base, and CH₃I is the alkyl halide. Each OH becomes a methyl ether, OCH₃, the anomeric OH included.",
           g.prov("Rule E, every OH capped with CH3", g.S256, PROTECT_CONV),
           g.big(a_glc, g.NAMES["a_glc"], "alpha-D-glucopyranose; CH₃I, Ag₂O"), level=0, concepts=g.ACETAL, convention=PROTECT_CONV)

    n_oh = count_oh(a_glc)
    g.ask(node, "u13-pr-count", "How many OH groups become OCH₃ when alpha-D-glucopyranose is permethylated?",
          [("five", "Five, every OH on the ring sugar", "C1, C2, C3, C4 and C6 each carry an OH, and each takes a CH₃."),
           ("four", "Four, C1 is left alone", "C1's OH reacts like the others with CH₃I and Ag₂O."),
           ("six", "Six, one per carbon", "C5 carries the ring O, not an OH. It takes no CH₃.")],
          {"five": 5, "four": 4, "six": 6}, n_oh, "five",
          "Count the OH groups: C1, C2, C3, C4 and C6. C5's oxygen is the ring O, already bonded to two carbons.",
          g.prov("OH groups counted by RDKit", g.S256, PROTECT_CONV),
          g.big(a_glc, g.NAMES["a_glc"], "alpha-D-glucopyranose"), concepts=g.ACETAL, convention=PROTECT_CONV)

    peract = peracetyl(b_glc)
    g.pick(node, "u13-pr-acetyl", "What does acetic anhydride in pyridine make from beta-D-glucopyranose?",
           [g.o("all", peract, "1,2,3,4,6-penta-O-acetyl-beta-D-glucopyranose", "Every OH becomes an acetate ester, C1 included.", "Every OH acetylated"),
            g.o("four", g.opsin_smiles("2,3,4,6-tetra-O-acetyl-beta-D-glucopyranose"), "2,3,4,6-tetra-O-acetyl-beta-D-glucopyranose",
                "The anomeric OH is acetylated too.", "All but the C1 OH"),
            g.o("me", permethyl(b_glc), "methyl 2,3,4,6-tetra-O-methyl-beta-D-glucopyranoside", "OCH₃ groups come from CH₃I and Ag₂O. Acetic anhydride gives acetates.", "Every OH methylated")],
           [peract], "all",
           "Acetic anhydride with pyridine as base turns each OH into OC(=O)CH₃, an acetate ester. The anomeric OH reacts too.",
           g.prov("Rule E, every OH capped with an acetyl", g.S256, PROTECT_CONV),
           g.big(b_glc, g.NAMES["b_glc"], "beta-D-glucopyranose; Ac₂O, pyridine"), concepts=g.ACETAL, convention=PROTECT_CONV)

    ester = g.mol(peract).HasSubstructMatch(Chem.MolFromSmarts("[CX4,c]-[OX2]-C(=O)[CH3]"))
    ether_only = not g.mol(perme).HasSubstructMatch(Chem.MolFromSmarts("[OX2]C=O"))
    g.ask(node, "u13-pr-kind", "What does each OH become with Ac₂O, and with CH₃I and Ag₂O?",
          [("es", "An ester with Ac₂O, an ether with CH₃I", "Ac₂O adds an acyl group, C(=O)CH₃: an ester. CH₃I adds a CH₃: an ether."),
           ("se", "An ether with Ac₂O, an ester with CH₃I", "The acyl group has a carbonyl next to the O, which makes an ester. CH₃ makes an ether."),
           ("aa", "An acetal with both", "An acetal is one carbon with two OR groups. Only C1 is an acetal here.")],
          {"es": (True, True), "se": (False, False), "aa": "acetal"}, (ester, ether_only), "es",
          "An O bonded to the carbonyl is an ester O. An O bonded to two alkyl carbons is an ether O.",
          g.prov("ester and ether found by SMARTS on both products", g.S256, PROTECT_CONV),
          both_(peract, "1,2,3,4,6-penta-O-acetyl-beta-D-glucopyranose", "With Ac₂O", perme,
                "methyl 2,3,4,6-tetra-O-methyl-alpha-D-glucopyranoside", "With CH₃I, Ag₂O"),
          concepts=g.ACETAL, convention=PROTECT_CONV)

    g.ask(node, "u13-pr-open", "Can fully methylated glucose open its ring in base?",
          [("no", "No, C1 is an acetal now", "C1 carries OCH₃ and the ring O. An acetal stays shut in base."),
           ("yes", "Yes, like any hemiacetal", "A hemiacetal has an OH at C1. Here that OH became OCH₃."),
           ("half", "Only the C6 end opens", "C6 is not in the ring. Only C1 could open, and it cannot.")],
          {"no": False, "yes": True, "half": "c6"}, g.can_open(perme), "no",
          "Methylating C1's OH makes it a methyl glycoside, an acetal. Like any glycoside it does not open without aqueous acid.",
          g.prov("whether C1 is a hemiacetal, by SMARTS", g.S256, g.GLY_CONV),
          g.big(perme, "methyl 2,3,4,6-tetra-O-methyl-alpha-D-glucopyranoside", "Fully methylated glucose"),
          level=2, concepts=g.ACETAL, convention=g.GLY_CONV)

    me_gal = g.opsin_smiles("methyl beta-D-galactopyranoside")
    perme_gal = permethyl(me_gal)
    g.pick(node, "u13-pr-gal", "What do CH₃I and Ag₂O make from methyl beta-D-galactopyranoside?",
           [g.o("gal", perme_gal, "methyl 2,3,4,6-tetra-O-methyl-beta-D-galactopyranoside", "Its four OH become OCH₃. C1 already carries one.", "Galacto, four new OCH₃"),
            g.o("glc", permethyl(g.glycoside(b_glc)), "methyl 2,3,4,6-tetra-O-methyl-beta-D-glucopyranoside", "Methylation inverts no center. C4 keeps galactose's configuration.", "Gluco, four new OCH₃"),
            g.o("same", me_gal, "methyl beta-D-galactopyranoside", "Its four OH groups react with CH₃I and Ag₂O.", "No reaction")],
           [perme_gal], "gal",
           "C1 is already OCH₃, so four OH remain to cap. Every stereocenter stays as it was, so it is still a galactoside.",
           g.prov("Rule E on the galactoside", g.S256, PROTECT_CONV),
           g.big(me_gal, "methyl beta-D-galactopyranoside", "A methyl galactoside; CH₃I, Ag₂O"), level=2, concepts=g.ACETAL + g.STEREO,
           convention=PROTECT_CONV)


def both_(a: str, an: str, ac: str, b: str, bn: str, bc: str) -> dict:
    return g.both((a, an, ac), (b, bn, bc))


# ---------------------------------------------------------------------------
# u13-tests (side quest after u13-oxidation)
# ---------------------------------------------------------------------------

def node_tests() -> None:
    node = "u13-tests"
    glc = g.sg("glc")
    fru = g.sg("fru")

    g.ask(node, "u13-ts-meet", "Which group in glucose does Tollens' reagent, Ag⁺ in aqueous NH₃, oxidize?",
          [("cho", "The CHO of the open chain", "The aldehyde carbon is oxidized to CO₂H, and Ag⁺ is reduced."),
           ("ch2oh", "The CH₂OH at C6", "Tollens' reagent is mild. It oxidizes the aldehyde, not an alcohol."),
           ("ring", "The ring O", "The ring O is not oxidized. The ring opens first to show the CHO.")],
          {"cho": "aldehyde", "ch2oh": "alcohol", "ring": "hemiacetal"}, g.c1_group(glc), "cho",
          "Tollens' and Benedict's reagents are tests for a **reducing sugar**: the sugar's CHO is oxidized and the metal ion is reduced.",
          g.prov("C1's group found by SMARTS", g.S256, TEST_CONV),
          g.big(glc, g.NAMES["glc"], "D-glucose; Tollens' reagent"), level=0, concepts=g.OX, convention=TEST_CONV)

    gluconic = g.br2_water(glc)
    up = g.c_ox_state(gluconic, g.chain(gluconic)[0]) > g.c_ox_state(glc, g.chain(glc)[0])
    g.ask(node, "u13-ts-cu", "What happens to the Cu²⁺ in Benedict's reagent when it meets glucose?",
          [("red", "Cu²⁺ is reduced as C1 is oxidized", "C1 goes from +1 to +3. The electrons it gives up reduce the copper."),
           ("ox", "Cu²⁺ is oxidized as C1 is reduced", "C1 gains bonds to O, so it is oxidized. The copper must be reduced."),
           ("none", "Nothing, it only changes color", "The color change is a reaction: the copper takes electrons from the sugar.")],
          {"red": True, "ox": False, "none": None}, up, "red",
          "A reducing sugar reduces the metal ion. In return its CHO carbon is oxidized to a CO₂H carbon.",
          g.prov("C1's oxidation state before and after, by RDKit", g.S256, TEST_CONV),
          g.both((glc, g.NAMES["glc"], "Before"), (gluconic, "D-gluconic acid", "After")), concepts=g.OX, convention=TEST_CONV)

    a_gal = g.sg("a_gal")
    opts = [g.o("gal", a_gal, g.NAMES["a_gal"], "C1 is a hemiacetal. The ring opens and the CHO is oxidized."),
            g.o("meglc", g.opsin_smiles("methyl alpha-D-glucopyranoside"), "methyl alpha-D-glucopyranoside", "C1 is an acetal. It stays shut in base, so no CHO forms."),
            g.o("megal", g.opsin_smiles("methyl beta-D-galactopyranoside"), "methyl beta-D-galactopyranoside", "C1 carries OCH₃. A glycoside cannot open, so the test is negative.")]
    opts = g.lettered("u13-ts-positive", opts, "Ring")
    g.pick(node, "u13-ts-positive", "Which ring tests positive with Benedict's reagent?", opts,
           [s for _, s, _, _, _ in opts if g.can_open(s)], "gal",
           "Look at C1. An OH there means a hemiacetal that can open to the CHO. An OR there means a glycoside that cannot.",
           g.prov("whether C1 is a hemiacetal, by SMARTS on each option", g.S256, TEST_CONV + "; " + g.GLY_CONV),
           g.big(g.sg("b_glc"), g.NAMES["b_glc"], "A reducing sugar"), concepts=g.OX + g.ACETAL, convention=TEST_CONV)

    g.ask(node, "u13-ts-fructose", "D-fructose has no CHO. Why does it give a positive Tollens' test?",
          [("iso", "Base turns its ketone into an aldose", "In the basic test, fructose isomerizes to an aldose, and that CHO is oxidized."),
           ("cho", "It has a CHO at C1", "Fructose's C1 is CH₂OH. Its carbonyl is a ketone at C2."),
           ("ring", "Its ring O reduces the silver", "The ring O does not react. The test needs a CHO.")],
          {"iso": "ketone", "cho": "aldehyde", "ring": "hemiacetal"}, g.c1_group(fru), "iso",
          "Fructose is a ketose, a sugar with a ketone carbonyl. The test runs in base, and base turns it into an aldose, which is oxidized.",
          g.prov("fructose's carbonyl found by SMARTS: a ketone", g.S256, TEST_CONV),
          g.big(fru, g.NAMES["fru"], "D-fructose; Tollens' reagent"), level=2, concepts=g.OX + g.CARB, convention=TEST_CONV)

    maltose = g.opsin_smiles("4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose")
    lactose = g.opsin_smiles("4-O-beta-D-galactopyranosyl-beta-D-glucopyranose")
    sucrose = g.opsin_smiles("beta-D-fructofuranosyl alpha-D-glucopyranoside")
    if g.canon(sucrose) != g.canon(g.opsin_smiles("alpha-D-glucopyranosyl beta-D-fructofuranoside")):
        g.fail("the two sucrose names read as different structures")
    opts = [g.o("suc", sucrose, "beta-D-fructofuranosyl alpha-D-glucopyranoside", "Both anomeric carbons are in the link. Neither ring can open.", "Sucrose"),
            g.o("mal", maltose, "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", "The right-hand glucose keeps a hemiacetal C1. It opens and tests positive.", "Maltose"),
            g.o("lac", lactose, "4-O-beta-D-galactopyranosyl-beta-D-glucopyranose", "The glucose unit keeps a hemiacetal C1, so lactose is reducing.", "Lactose")]
    g.pick(node, "u13-ts-disacc", "Which disaccharide tests negative with Benedict's reagent?", opts,
           [s for _, s, _, _, _ in opts if not g.can_open(s)], "suc",
           "A disaccharide is reducing if one of its anomeric carbons is still a hemiacetal. Sucrose links C1 of glucose to C2 of fructose, so both are acetals.",
           g.prov("a hemiacetal C1 searched by SMARTS on each option", S258, DISACC_CONV),
           g.big(maltose, "4-O-alpha-D-glucopyranosyl-beta-D-glucopyranose", "Maltose, a reducing sugar"), level=2, concepts=g.OX + g.ACETAL,
           convention=DISACC_CONV)

    hemi = Chem.MolFromSmarts("[C;R]([OX2H1;!R])[OX2;R]")
    n_hemi = len(g.mol(sucrose).GetSubstructMatches(hemi))
    g.ask(node, "u13-ts-sucrose", "How many hemiacetal carbons does sucrose have?",
          [("zero", "None, both anomeric carbons are linked", "Glucose C1 and fructose C2 are joined through one O. Each is an acetal."),
           ("one", "One, on the glucose ring", "Glucose's C1 is bonded to the ring O and the link O. It has no OH."),
           ("two", "Two, one on each ring", "A hemiacetal carbon needs an OH beside its ring O. Neither ring has one.")],
          {"zero": 0, "one": 1, "two": 2}, n_hemi, "zero",
          "Find each carbon bonded to its ring O and one more O. In sucrose that second O is the link, never an OH, so no ring can open.",
          g.prov("hemiacetal carbons counted by SMARTS", S258, DISACC_CONV),
          g.big(sucrose, "beta-D-fructofuranosyl alpha-D-glucopyranoside", "Sucrose"), level=2, concepts=g.ACETAL, convention=DISACC_CONV)


# ---------------------------------------------------------------------------
# u13-kiliani (side quest), u13-wohl (side quest)
# ---------------------------------------------------------------------------

def node_kiliani() -> None:
    node = "u13-kiliani"
    ara = g.opsin_smiles("aldehydo-D-arabinose")
    prods = kiliani(ara)
    glc, man = g.sg("glc"), g.sg("man")
    if sorted(prods) != sorted([g.canon(glc), g.canon(man)]):
        g.fail("Rule K on D-arabinose did not give D-glucose and D-mannose (OpenStax 25.6)")
    n_from, n_to = len(g.chain(ara)), len(g.chain(prods[0]))

    g.ask(node, "u13-kf-meet", "What does the Kiliani-Fischer synthesis do to D-arabinose?",
          [("plus", "Adds one carbon at the CHO end", "HCN adds to the CHO, and the CN carbon becomes the new CHO."),
           ("minus", "Removes one carbon", "Removing C1 is the Wohl degradation, the reverse."),
           ("plus2", "Adds two carbons", "One HCN adds one carbon.")],
          {"plus": 1, "minus": -1, "plus2": 2}, n_to - n_from, "plus",
          "The **Kiliani-Fischer synthesis** lengthens an aldose by one carbon. HCN adds to the CHO, then the nitrile is turned into a new CHO.",
          g.prov("Rule K, chain lengths compared", g.S256, KF_CONV),
          g.big(ara, "aldehydo-D-arabinose", "D-arabinose"), level=0, concepts=g.CARB, convention=KF_CONV)

    opts = [g.o("glc", glc, g.NAMES["glc"], "Arabinose's chain with a new CHO on top. One of the two epimers."),
            g.o("gal", g.sg("gal"), g.NAMES["gal"], "Galactose differs from glucose at C4, which the synthesis never touches."),
            g.o("all", g.opsin_smiles("aldehydo-D-allose"), "aldehydo-D-allose", "Allose differs from glucose at C3. That carbon was arabinose's C2, which stays as it was.")]
    opts = g.lettered("u13-kf-product", opts, "Sugar")
    g.pick(node, "u13-kf-product", "Which sugar is a Kiliani-Fischer product of D-arabinose?", opts, prods, "glc",
           "The old C1 becomes the new C2, a new stereocenter. Every other center keeps its place, one carbon further down.",
           g.prov("Rule K on each option", g.S256, KF_CONV), g.big(ara, "aldehydo-D-arabinose", "D-arabinose; Kiliani-Fischer"),
           concepts=g.CARB + g.STEREO, convention=KF_CONV)

    diff = g.centers_differ(glc, man)
    g.ask(node, "u13-kf-epimers", "Kiliani-Fischer on D-arabinose gives D-glucose and D-mannose. How do they differ?",
          [("c2", "Only at C2, the new center", "The new stereocenter forms both ways. Everything else came from arabinose."),
           ("c5", "Only at C5", "C5 was arabinose's C4. It is copied into both products."),
           ("all", "At every center", "Mirror images at every center would be enantiomers, D against L.")],
          {"c2": [2], "c5": [5], "all": [2, 3, 4, 5]}, diff, "c2",
          "Sugars that differ at one stereocenter are **epimers**. Kiliani-Fischer gives a pair of C2 epimers.",
          g.prov("Rule K, then R/S compared at each center", g.S256, KF_CONV),
          g.both((glc, g.NAMES["glc"], "Product 1"), (man, g.NAMES["man"], "Product 2")), concepts=g.STEREO, convention=KF_CONV)

    g.ask(node, "u13-kf-step", "Which group does HCN make at C1 in the first Kiliani-Fischer step?",
          [("cyan", "A cyanohydrin, OH and CN on one carbon", "HCN adds across the carbonyl, like Unit 7's cyanohydrin."),
           ("imine", "An imine, C=N", "An imine comes later, when the nitrile is reduced."),
           ("acid", "A carboxylic acid", "HCN does not oxidize. It adds across the carbonyl.")],
          {"cyan": "cyanohydrin", "imine": "imine", "acid": "acid"}, "cyanohydrin", "cyan",
          "HCN adds to the CHO, giving a cyanohydrin with OH and CN on one carbon. The CN is then reduced to an imine and hydrolyzed to the new CHO.",
          g.prov("the steps, stated with their source", g.S256, KF_CONV),
          g.big(ara, "aldehydo-D-arabinose", "D-arabinose; HCN"), concepts=g.CARB, convention=KF_CONV)

    ery = g.sg("ery")
    ery_prods = kiliani(ery)
    opts = [g.o("rib", g.opsin_smiles("aldehydo-D-ribose"), "aldehydo-D-ribose", "Erythrose's two centers, one carbon down, with a new C2."),
            g.o("xyl", g.opsin_smiles("aldehydo-D-xylose"), "aldehydo-D-xylose", "Xylose comes from D-threose, which differs from erythrose at C2."),
            g.o("lyx", g.opsin_smiles("aldehydo-D-lyxose"), "aldehydo-D-lyxose", "Lyxose comes from D-threose too. Its C3 is set the other way.")]
    opts = g.lettered("u13-kf-erythrose", opts, "Sugar")
    g.pick(node, "u13-kf-erythrose", "Which sugar is a Kiliani-Fischer product of D-erythrose?", opts, ery_prods, "rib",
           "Erythrose's C2 and C3 become C3 and C4 of the product. Only the sugars that keep both as they were can come from it.",
           g.prov("Rule K on D-erythrose, each option compared", g.S256, KF_CONV),
           g.big(ery, g.NAMES["ery"], "D-erythrose; Kiliani-Fischer"), level=2, concepts=g.STEREO, convention=KF_CONV)

    keeps = all(g.dl(p) == g.dl(ery) for p in ery_prods)
    g.ask(node, "u13-kf-dl", "Why are both Kiliani-Fischer products of D-erythrose D sugars?",
          [("far", "The far stereocenter is never touched", "The new center is at C2. D or L is read at the far end, which is copied."),
           ("hcn", "HCN always adds to give D", "HCN adds both ways, which is why there are two products."),
           ("luck", "It changes from sugar to sugar", "The far center is copied every time, so a D sugar always gives D sugars.")],
          {"far": True, "hcn": "hcn", "luck": None}, keeps, "far",
          "D or L is read at the stereocenter farthest from the carbonyl. Kiliani-Fischer works at the carbonyl end, so the far center comes through as it was.",
          g.prov("Rule D on both products", g.S253, g.DL_CONV + "; " + KF_CONV),
          g.big(ery, g.NAMES["ery"], "D-erythrose"), level=2, concepts=g.STEREO, convention=KF_CONV)


def node_wohl() -> None:
    node = "u13-wohl"
    glc, man, gal = g.sg("glc"), g.sg("man"), g.sg("gal")
    lyx = g.opsin_smiles("aldehydo-D-lyxose")
    if wohl(gal) != g.canon(lyx):
        g.fail("Rule W on D-galactose did not give D-lyxose (OpenStax 25.6)")
    ara = g.opsin_smiles("aldehydo-D-arabinose")

    gone = len(g.chain(glc)) - len(g.chain(wohl(glc)))
    g.ask(node, "u13-wo-meet", "What does the Wohl degradation do to an aldose?",
          [("c1", "Removes C1, the CHO carbon", "C1 leaves as HCN, and C2's OH carbon becomes the new CHO."),
           ("c6", "Removes C6, the CH₂OH end", "The steps work on the CHO, so the CHO end is shortened."),
           ("plus", "Adds one carbon", "Adding a carbon is Kiliani-Fischer. Wohl is the reverse.")],
          {"c1": 1, "c6": "c6", "plus": -1}, gone, "c1",
          "The **Wohl degradation** shortens an aldose by one carbon. It is the reverse of Kiliani-Fischer.",
          g.prov("Rule W, chain lengths compared", g.S256, WOHL_CONV),
          g.big(glc, g.NAMES["glc"], "D-glucose; Wohl degradation"), level=0, concepts=g.CARB, convention=WOHL_CONV)

    opts = [g.o("lyx", lyx, "aldehydo-D-lyxose", "Galactose loses C1, and C2 becomes the CHO. C3, C4 and C5 stay as they were."),
            g.o("xyl", g.opsin_smiles("aldehydo-D-xylose"), "aldehydo-D-xylose", "Xylose comes from D-gulose or D-idose. Galactose's C3 to C5 do not match it."),
            g.o("ara", ara, "aldehydo-D-arabinose", "Arabinose comes from glucose and mannose, not galactose.")]
    opts = g.lettered("u13-wo-gal", opts, "Sugar")
    g.pick(node, "u13-wo-gal", "Which sugar does the Wohl degradation make from D-galactose?", opts, [wohl(gal)], "lyx",
           "Drop C1 and make C2 the CHO. The three stereocenters left, the old C3 to C5, carry over unchanged.",
           g.prov("Rule W on D-galactose, each option compared", g.S256, WOHL_CONV),
           g.big(gal, g.NAMES["gal"], "D-galactose; Wohl degradation"), concepts=g.CARB + g.STEREO, convention=WOHL_CONV)

    g.ask(node, "u13-wo-steps", "What is the order of the Wohl degradation's three steps?",
          [("ok", "NH₂OH, then Ac₂O, then base", "The oxime forms first, Ac₂O dehydrates it to a nitrile, and base removes HCN."),
           ("rev", "Base, then Ac₂O, then NH₂OH", "NH₂OH must reach the CHO first, to make the oxime."),
           ("hcn", "HCN, then H₂ over Pd, then water", "Those are the Kiliani-Fischer steps, which add a carbon.")],
          {"ok": "ok", "rev": "rev", "hcn": "hcn"}, "ok", "ok",
          "NH₂OH turns the CHO into an oxime. Ac₂O removes water, giving a nitrile. Base then removes HCN, and the old C2 is the new CHO.",
          g.prov("the steps, stated with their source", g.S256, WOHL_CONV),
          g.big(glc, g.NAMES["glc"], "D-glucose"), concepts=g.CARB, convention=WOHL_CONV)

    opts = [g.o("man", man, g.NAMES["man"], "Mannose differs from glucose only at C2, which the degradation turns into the CHO."),
            g.o("gal", gal, g.NAMES["gal"], "Galactose differs at C4, which survives. It gives D-lyxose."),
            g.o("all", g.opsin_smiles("aldehydo-D-allose"), "aldehydo-D-allose", "Allose differs at C3, which survives. It gives D-ribose.")]
    opts = g.lettered("u13-wo-partner", opts, "Sugar")
    g.pick(node, "u13-wo-partner", "D-glucose gives D-arabinose by Wohl. Which other hexose does too?", opts,
           [s for _, s, _, _, _ in opts if wohl(s) == wohl(glc)], "man",
           "C2 loses its stereocenter when it becomes the CHO. So two C2 epimers give the same shorter sugar.",
           g.prov("Rule W on each option, products compared", g.S256, WOHL_CONV),
           g.big(ara, "aldehydo-D-arabinose", "D-arabinose, the product"), level=2, concepts=g.STEREO, convention=WOHL_CONV)

    back = set(kiliani(wohl(glc)))
    g.ask(node, "u13-wo-round", "What forms from Wohl on D-glucose, then Kiliani-Fischer on the product?",
          [("pair", "D-glucose and D-mannose", "Wohl gives D-arabinose. Kiliani-Fischer on it gives the C2 epimer pair."),
           ("glc", "D-glucose only", "The new C2 forms both ways, so mannose forms alongside glucose."),
           ("gal", "D-glucose and D-galactose", "Galactose differs at C4. The round trip only resets C2.")],
          {"pair": frozenset({g.canon(glc), g.canon(man)}), "glc": frozenset({g.canon(glc)}), "gal": frozenset({g.canon(glc), g.canon(gal)})},
          frozenset(back), "pair",
          "Wohl erases C2's configuration. Kiliani-Fischer builds a new C2 both ways, so you get the starting sugar and its C2 epimer.",
          g.prov("Rule W, then Rule K, products compared", g.S256, WOHL_CONV + "; " + KF_CONV),
          g.big(glc, g.NAMES["glc"], "D-glucose; Wohl, then Kiliani-Fischer"), level=2, concepts=g.STEREO, convention=KF_CONV)

    gly = g.sg("gly_d")
    chiral = bool(g.stereo_atoms(wohl(gly)))
    g.ask(node, "u13-wo-glyc", "Is the Wohl product of D-glyceraldehyde chiral?",
          [("no", "No, it has no stereocenter left", "The product, glycolaldehyde, has two carbons, and neither holds four different groups."),
           ("d", "Yes, it is still a D sugar", "D needs a stereocenter. The only one, C2, became the CHO."),
           ("l", "Yes, it turns L", "No center is inverted. The one center is lost.")],
          {"no": False, "d": "D", "l": "L"}, chiral, "no",
          "Wohl turns C2 into the new CHO, which is flat. Glyceraldehyde's only stereocenter was C2, so nothing chiral is left.",
          g.prov("Rule W, then RDKit stereocenters", g.S256, WOHL_CONV),
          g.big(gly, g.NAMES["gly_d"], "D-glyceraldehyde; Wohl degradation"), level=2, concepts=g.STEREO, convention=WOHL_CONV)


# ---------------------------------------------------------------------------
# u13-osazone (side quest)
# ---------------------------------------------------------------------------

def osazone_raw(smi: str) -> Chem.Mol:
    p = g.chain(smi)
    m = g.mol(smi)
    rw = Chem.RWMol(m)
    for c in p[:2]:
        if g.dbl_o(m, c) is None:
            o = g.oh_on(m, c)
            rw.GetBondBetweenAtoms(c, o).SetBondType(DOUBLE)
            _flat(rw, c)
    mid = rw.GetMol()
    Chem.SanitizeMol(mid)
    rw = Chem.RWMol(mid)
    for c in p[:2]:
        o = g.dbl_o(mid, c)
        rw.GetAtomWithIdx(o).SetAtomicNum(7)
        _cap(rw, o, "Nc1ccccc1")
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return out


def node_osazone() -> None:
    node = "u13-osazone"
    glc, man, gal, fru = g.sg("glc"), g.sg("man"), g.sg("gal"), g.sg("fru")
    oz_glc = osazone(glc)
    name_glc = "D-arabino-hexos-2-ulose bis(phenylhydrazone)"
    raw = osazone_raw(glc)
    p = g.chain(glc)
    where = [k + 1 for k, c in enumerate(p) if any(n.GetSymbol() == "N" for n in raw.GetAtomWithIdx(c).GetNeighbors())]

    g.ask(node, "u13-oz-meet", "Which carbons of D-glucose change when phenylhydrazine, PhNHNH₂, makes an osazone?",
          [("c12", "C1 and C2", "C1's carbonyl and C2's C-OH both end up as C=N-NHPh."),
           ("c1", "Only C1, the CHO", "C1 forms a hydrazone, and C2 is oxidized and forms a second one."),
           ("c123", "C1, C2 and C3", "C3 keeps its OH. Only the first two carbons change.")],
          {"c12": [1, 2], "c1": [1], "c123": [1, 2, 3]}, where, "c12",
          "An **osazone** carries C=N-NHPh at both C1 and C2. Every other carbon, and every stereocenter from C3 on, stays as it was.",
          prov_src("Rule Z, the carbons bonded to N found by RDKit", FISCHER84),
          g.big(glc, g.NAMES["glc"], "D-glucose; PhNHNH₂"), level=0, concepts=g.CARB, convention=OSAZONE_CONV)

    hyd1 = _c1_hydrazone(glc)
    opts = [g.o("oz", oz_glc, name_glc, "C1 and C2 each carry C=N-NHPh. C3 to C5 keep glucose's configuration."),
            g.o("one", hyd1, "aldehydo-D-glucose phenylhydrazone", "One hydrazone at C1 is the first step. An osazone has two."),
            g.o("gal", osazone(gal), "D-lyxo-hexos-2-ulose bis(phenylhydrazone)", "This one has C4 set the other way. That is galactose's osazone.")]
    opts = g.lettered("u13-oz-product", opts, "Product")
    g.pick(node, "u13-oz-product", "Which product is the osazone from D-glucose and excess phenylhydrazine?", opts,
           [oz_glc], "oz",
           "Both C1 and C2 react. The stereocenters at C3, C4 and C5 are glucose's own.",
           prov_src("Rule Z on D-glucose", FISCHER84),
           g.big(glc, g.NAMES["glc"], "D-glucose; PhNHNH₂"), concepts=g.CARB + g.STEREO, convention=OSAZONE_CONV)

    opts = [g.o("man", man, g.NAMES["man"], "Mannose differs from glucose only at C2, and C2 loses its stereocenter in the osazone."),
            g.o("gal", gal, g.NAMES["gal"], "Galactose differs at C4, which the osazone keeps."),
            g.o("all", g.opsin_smiles("aldehydo-D-allose"), "aldehydo-D-allose", "Allose differs at C3, which the osazone keeps.")]
    opts = g.lettered("u13-oz-epimer", opts, "Sugar")
    g.pick(node, "u13-oz-epimer", "Which aldose gives the same osazone as D-glucose?", opts,
           [s for _, s, _, _, _ in opts if osazone(s) == oz_glc], "man",
           "C2 becomes flat C=N in the osazone, so its configuration is lost. C2 epimers give one osazone.",
           prov_src("Rule Z on each option, osazones compared", FISCHER84),
           g.big(glc, g.NAMES["glc"], "D-glucose"), concepts=g.STEREO, convention=OSAZONE_CONV)

    tag = g.opsin_smiles("keto-D-tagatose")
    opts = [g.o("fru", fru, g.NAMES["fru"], "Fructose's carbonyl is at C2 and C3 to C5 match glucose. Its osazone is glucose's."),
            g.o("frul", g.sg("fru_l"), g.NAMES["fru_l"], "L-fructose is the mirror image. Its C3 to C5 are all set the other way."),
            g.o("tag", tag, "keto-D-tagatose", "Tagatose differs from fructose at C4, so its osazone is galactose's.")]
    opts = g.lettered("u13-oz-ketose", opts, "Sugar")
    g.pick(node, "u13-oz-ketose", "Which ketose gives the same osazone as D-glucose?", opts,
           [s for _, s, _, _, _ in opts if osazone(s) == oz_glc], "fru",
           "In a ketose, C2 is the carbonyl and C1 is oxidized. If C3 to C5 match, the osazone matches.",
           prov_src("Rule Z on each option, osazones compared", FISCHER84),
           g.big(oz_glc, name_glc, "Glucose's osazone"), level=2, concepts=g.STEREO, convention=OSAZONE_CONV)

    diff = g.centers_differ(glc, gal)
    g.ask(node, "u13-oz-differ", "Why do D-glucose and D-galactose give different osazones?",
          [("c4", "They differ at C4, which the osazone keeps", "Only C1 and C2 change. A difference at C4 carries into the osazone."),
           ("c2", "They differ at C2", "A C2 difference is wiped out. These two differ at C4."),
           ("size", "Galactose has more carbons", "Both are aldohexoses with six carbons.")],
          {"c4": [4], "c2": [2], "size": "size"}, diff, "c4",
          "An osazone keeps every stereocenter from C3 on. Two sugars give one osazone only if they match from C3 to the end.",
          prov_src("R/S compared at each center, then Rule Z", FISCHER84),
          g.both((glc, g.NAMES["glc"], "D-glucose"), (gal, g.NAMES["gal"], "D-galactose")), level=2, concepts=g.STEREO,
          convention=OSAZONE_CONV)

    n_c = len(g.stereo_atoms(oz_glc))
    g.ask(node, "u13-oz-count", "How many stereocenters does glucose's osazone have?",
          [("three", "Three, C3 to C5", "C1 and C2 are flat C=N carbons now. C3, C4 and C5 keep theirs."),
           ("four", "Four, as in glucose", "C2 lost its stereocenter when it became C=N."),
           ("two", "Two, C4 and C5", "C3 still holds OH, H and two different carbons.")],
          {"three": 3, "four": 4, "two": 2}, n_c, "three",
          "Glucose had four stereocenters, C2 to C5. The osazone flattens C2, which leaves three.",
          prov_src("Rule Z, then RDKit stereocenters", FISCHER84),
          g.big(oz_glc, name_glc, "Glucose's osazone"), level=2, concepts=g.STEREO, convention=OSAZONE_CONV)


def _c1_hydrazone(smi: str) -> str:
    """Only C1's C=O becomes C=N-NHPh: the first step, as a distractor."""
    m = g.mol(smi)
    co, o = g.carbonyl(smi)
    rw = Chem.RWMol(m)
    rw.GetAtomWithIdx(o).SetAtomicNum(7)
    _cap(rw, o, "Nc1ccccc1")
    return _finish(rw)
