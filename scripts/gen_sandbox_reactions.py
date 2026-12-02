"""
Derive the sandbox's reaction table: what each curated pair makes, and how.

Owner rule: derive, never assert. Every product a student sees in the sandbox's
reaction mode (#/app/sandbox/react) is made HERE by an RDKit reaction SMARTS
template run on the reactants' SMILES, and written to
src/game/sandbox/reactions.generated.ts. That file is generated; do not edit it.

What is derived, and how:
  * Products: AllChem.ReactionFromSmarts + RunReactants, sanitized and
    de-duplicated by canonical SMILES. Atoms keep where they came from
    (react_idx, react_atom_idx), so the page can slide each atom from its place
    in the reactants to its place in the product.
  * Stereo at the reacting carbon: from the template's chirality.
      - Sn2 uses an inverting template ([C@:1] >> [C@@:1]). The script then
        CHECKS it: the product must be the mirror image of the same template
        run with retention. A mismatch stops the script.
      - Sn1 uses a template that clears the centre (the flat cation), so both
        hands come out of the enumeration below.
  * New stereocentres and new E/Z double bonds the template leaves open are
    enumerated (EnumerateStereoisomers, onlyUnassigned). Where a family has a
    face rule (Br2 adds anti; Diels-Alder keeps the dienophile's cis/trans),
    each isomer is embedded in 3-D and kept only if the two groups sit on the
    faces the rule says, read off the geometry, not off a name.
  * Labels (R/S), 2-D and 3-D coordinates and wedges come from
    gen_stereo_set.build, the same builder the molecule sandbox uses, with
    all of its self-checks.
  * InChI for every product, so a drawn answer (Ketcher -> InChI) can be
    compared.

The only hand-written judgement is the course's decision chart (PLAN below):
which family runs for which kind of substrate and reagent, and which one is
the main product. That chart is the course's own rule of thumb, written in
plain words next to each row, and the regiochemistry rules (Zaitsev,
Hofmann, Markovnikov) are applied by counting carbons on RDKit's products.
A pair the chart does not cover is left out, and the page says "No reaction I
know of here". It never guesses.

Run from the repo root:  python scripts/gen_sandbox_reactions.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdCIPLabeler
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers, StereoEnumerationOptions

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_stereo_set as stereo  # noqa: E402  (the shared builder and its checks)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "game" / "sandbox" / "reactions.generated.ts"

rdBase.DisableLog("rdApp.warning")

# ---------------------------------------------------------------------------
# The curated reactants. Names are plain words; SMILES is the truth.
# ---------------------------------------------------------------------------

# id, name, SMILES, extra words a student may type
SUBSTRATES: list[tuple[str, str, str, list[str]]] = [
    ("bromomethane", "bromomethane", "CBr", ["methyl bromide", "CH3Br"]),
    ("bromoethane", "bromoethane", "CCBr", ["ethyl bromide", "CH3CH2Br", "EtBr"]),
    ("2-bromobutane", "2-bromobutane", "C[C@@H](Br)CC", ["sec-butyl bromide"]),
    ("2-bromopropane", "2-bromopropane", "CC(C)Br", ["isopropyl bromide", "iPrBr"]),
    ("bromocyclohexane", "bromocyclohexane", "BrC1CCCCC1", ["cyclohexyl bromide"]),
    ("tert-butyl-bromide", "tert-butyl bromide", "CC(C)(C)Br", ["2-bromo-2-methylpropane", "t-butyl bromide", "tBuBr", "t-BuBr"]),
    ("2-bromo-2-methylbutane", "2-bromo-2-methylbutane", "CCC(C)(C)Br", ["tert-amyl bromide"]),
    ("3-bromo-3-methylhexane", "3-bromo-3-methylhexane", "CCC[C@](C)(Br)CC", []),
    ("propene", "propene", "C=CC", ["propylene"]),
    ("2-methylpropene", "2-methylpropene", "C=C(C)C", ["isobutylene", "isobutene"]),
    ("cyclohexene", "cyclohexene", "C1=CCCCC1", []),
    ("1-methylcyclohexene", "1-methylcyclohexene", "CC1=CCCCC1", []),
    ("butadiene", "1,3-butadiene", "C=CC=C", ["butadiene"]),
    ("formaldehyde", "formaldehyde", "C=O", ["methanal", "HCHO"]),
    ("acetaldehyde", "acetaldehyde", "CC=O", ["ethanal", "CH3CHO"]),
    ("acetone", "acetone", "CC(C)=O", ["propanone"]),
    ("butanone", "butanone", "CCC(C)=O", ["2-butanone", "methyl ethyl ketone", "MEK"]),
    ("cyclohexanone", "cyclohexanone", "O=C1CCCCC1", []),
]

# id, label (how a chemist writes it), name, SMILES of the species that reacts,
# role (the PLAN column), conditions line, extra words a student may type.
REAGENTS: list[tuple[str, str, str, str, str, str, list[str]]] = [
    ("hydroxide", "NaOH", "hydroxide", "[OH-]", "strongBase", "", ["sodium hydroxide", "OH-", "KOH", "HO-"]),
    ("methoxide", "NaOCH₃", "methoxide", "C[O-]", "strongBase", "", ["sodium methoxide", "NaOMe", "NaOCH3", "CH3O-", "MeO-"]),
    ("tert-butoxide", "KOtBu", "tert-butoxide", "CC(C)(C)[O-]", "bulkyBase", "", ["potassium tert-butoxide", "KOC(CH3)3", "tBuO-", "t-BuOK", "tBuOK"]),
    ("cyanide", "NaCN", "cyanide", "[C-]#N", "goodNuc", "", ["sodium cyanide", "CN-", "KCN"]),
    ("water", "H₂O", "water", "O", "weakNuc", "warm", ["H2O"]),
    ("hbr", "HBr", "hydrogen bromide", "Br", "addHX", "", ["hydrogen bromide", "hydrobromic acid"]),
    ("acid-water", "H₂O, H₂SO₄", "water with acid", "O", "hydration", "acid", ["H3O+", "H2SO4", "H2O, H2SO4", "acid water", "aqueous acid"]),
    ("bromine", "Br₂", "bromine", "BrBr", "addX2", "in CH₂Cl₂", ["Br2"]),
    ("methyl-grignard", "CH₃MgBr", "methylmagnesium bromide", "C[Mg]Br", "grignard", "then H₃O⁺", ["CH3MgBr", "MeMgBr", "methyl grignard"]),
    ("ethyl-grignard", "CH₃CH₂MgBr", "ethylmagnesium bromide", "CC[Mg]Br", "grignard", "then H₃O⁺", ["CH3CH2MgBr", "EtMgBr", "ethyl grignard"]),
    ("nabh4", "NaBH₄", "sodium borohydride", "[BH4-]", "hydride", "then H₂O", ["NaBH4", "borohydride", "BH4-"]),
    ("ethene", "ethene", "ethene", "C=C", "dienophile", "heat", ["ethylene", "C2H4", "CH2=CH2"]),
    ("acrolein", "acrolein", "acrolein", "C=CC=O", "dienophile", "heat", ["propenal"]),
    ("dimethyl-maleate", "dimethyl maleate", "dimethyl maleate", "COC(=O)/C=C\\C(=O)OC", "dienophile", "heat", ["cis-diester"]),
]

# ---------------------------------------------------------------------------
# Templates. Atom maps: substrate atoms first, then the reagent's.
# ---------------------------------------------------------------------------

HALIDE = "[Cl,Br,I;X1]"
TEMPLATES = {
    # Backside attack: the template inverts the carbon. Checked below against retention.
    "sn2": f"[CX4@:1]-{HALIDE[:-1]}:2].[C-,O-,N-,S-:3]>>[C@@:1]-[*+0:3].[*-:2]",
    "sn2_retain": f"[CX4:1]-{HALIDE[:-1]}:2].[C-,O-,N-,S-:3]>>[C:1]-[*+0:3].[*-:2]",
    # The carbocation is flat, so the template clears the centre: [C@] in, [C] out.
    "sn1": f"[CX4@:1]-{HALIDE[:-1]}:2].[OX2;H2,H1;+0:3]>>[C:1]-[O:3].[*;+0:2]",
    "e2": f"[CX4;!H0:1]-[CX4:2]-{HALIDE[:-1]}:3].[O-:4]>>[C:1]=[C:2].[*-:3].[O+0:4]",
    "e1": f"[CX4;!H0:1]-[CX4:2]-{HALIDE[:-1]}:3]>>[C:1]=[C:2].[*;+0:3]",
    "hx": "[C:1]=[C:2].[Br;H1:3]>>[C:1]-[C:2]-[Br:3]",
    "hydration": "[C:1]=[C:2].[OX2H2:3]>>[C:1]-[C:2]-[O:3]",
    "x2": "[C:1]=[C:2].[Br:3]-[Br:4]>>[Br:3]-[C:1]-[C:2]-[Br:4]",
    "grignard": "[C:1]=[O:2].[C:3]-[Mg]-[Br]>>[C:1](-[C:3])-[O:2]",
    "hydride": "[C:1]=[O:2].[B-]>>[C:1]-[O:2]",
    "diels_alder": "[C:1]=[C:2]-[C:3]=[C:4].[C:5]=[C:6]>>[C:1]1-[C:2]=[C:3]-[C:4]-[C:6]-[C:5]1",
}

# What a student reads for each family: the name, and the rule in plain words.
FAMILY = {
    "sn2": ("Sₙ2", "The nucleophile hits the carbon from the back as the bromide leaves, all in one step."),
    "sn1": ("Sₙ1", "The bromide leaves first. The flat cation is then caught by water from either face."),
    "e2": ("E2", "The base pulls off an H next door as the bromide leaves, making a C=C in one step."),
    "e1": ("E1", "The bromide leaves first. The cation then loses an H next door to make a C=C."),
    "hx": ("Addition of HBr", "H adds to one end of the C=C and Br to the other."),
    "hydration": ("Acid hydration", "H adds to one end of the C=C and OH to the other."),
    "x2": ("Addition of Br₂", "One Br adds to each carbon of the C=C, from opposite faces."),
    "grignard": ("Grignard addition", "The carbon of the Grignard attacks the C=O carbon. Acid workup then gives the alcohol."),
    "hydride": ("Hydride reduction", "Hydride attacks the C=O carbon. Water then gives the alcohol."),
    "diels_alder": ("Diels–Alder", "The diene and the C=C join in one step to make a six-membered ring."),
}

# Mechanisms the student can push in the trainer. `exact` pairs are the very
# same reactants (the test checks their formulas); otherwise the family's
# simplest case is offered as practice and the page says so.
PUSH_EXACT = {
    ("bromomethane", "hydroxide", "sn2"): ("reaction", "sn2"),
    ("bromomethane", "methoxide", "sn2"): ("reaction", "williamson"),
    ("2-bromopropane", "hydroxide", "e2"): ("reaction", "e2"),
    ("tert-butyl-bromide", "water", "sn1"): ("sequence", "seq-sn1"),
    ("tert-butyl-bromide", "water", "e1"): ("sequence", "seq-sn1"),
    ("propene", "hbr", "hx"): ("reaction", "alkene-protonation"),
    ("formaldehyde", "methyl-grignard", "grignard"): ("reaction", "grignard-methyl"),
    ("formaldehyde", "nabh4", "hydride"): ("reaction", "hydride-reduction"),
    ("butadiene", "acrolein", "diels_alder"): ("reaction", "diels-alder"),
}
PUSH_FAMILY = {
    "sn2": ("reaction", "sn2", "bromomethane + NaOH"),
    "e2": ("reaction", "e2", "2-bromopropane + NaOH"),
    "sn1": ("sequence", "seq-sn1", "tert-butyl bromide + H₂O"),
    "e1": ("sequence", "seq-sn1", "tert-butyl bromide + H₂O"),
    "hx": ("reaction", "alkene-protonation", "propene + HBr"),
    "grignard": ("reaction", "grignard-methyl", "formaldehyde + CH₃MgBr"),
    "hydride": ("reaction", "hydride-reduction", "formaldehyde + NaBH₄"),
    "diels_alder": ("reaction", "diels-alder", "1,3-butadiene + acrolein"),
}
# Pushes that cover only the first step of the family's mechanism.
PUSH_FIRST_STEP = {"alkene-protonation", "grignard-methyl", "hydride-reduction"}

# ---------------------------------------------------------------------------
# The course's decision chart. The only judgement in this file.
# ---------------------------------------------------------------------------


def substrate_kind(mol: Chem.Mol) -> tuple[str, str]:
    """(kind, class) read off the structure with SMARTS, never off the name."""
    hal = mol.GetSubstructMatches(Chem.MolFromSmarts(f"[CX4]-{HALIDE}"))
    if len(hal) == 1:
        c = mol.GetAtomWithIdx(hal[0][0])
        n = sum(1 for nb in c.GetNeighbors() if nb.GetSymbol() == "C")
        return "halide", ["methyl", "1", "2", "3"][n]
    if mol.HasSubstructMatch(Chem.MolFromSmarts("C=C-C=C")):
        return "diene", "diene"
    if len(mol.GetSubstructMatches(Chem.MolFromSmarts("C=C"))) == 1 and not mol.HasSubstructMatch(Chem.MolFromSmarts("C=C-[!#6;!#1]")):
        return "alkene", "alkene"
    if mol.HasSubstructMatch(Chem.MolFromSmarts("[CX3;!$(C-[O,N,S,Cl,Br])]=[OX1]")):
        return "carbonyl", "carbonyl"
    return "other", "other"


# (kind, class, role) -> [(family, main?, why in plain words, regio rule)]
def plan(kind: str, klass: str, role: str) -> list[tuple[str, bool, str, str | None]]:
    if kind == "halide":
        deg = {"methyl": "a methyl", "1": "a 1°", "2": "a 2°", "3": "a 3°"}[klass]
        if role == "strongBase":
            if klass in ("methyl", "1"):
                return [("sn2", True, f"Strong nucleophile on {deg} carbon: Sₙ2.", None)]
            if klass == "2":
                return [
                    ("e2", True, f"Strong base on {deg} carbon: E2 wins.", "zaitsev"),
                    ("sn2", False, "Some Sₙ2 happens too.", None),
                ]
            return [("e2", True, f"Strong base on {deg} carbon: E2. The carbon is too crowded for Sₙ2.", "zaitsev")]
        if role == "bulkyBase" and klass != "methyl":
            return [("e2", True, f"Bulky base on {deg} carbon: E2, and the H comes off the least crowded carbon.", "hofmann")]
        if role == "goodNuc" and klass != "3":
            return [("sn2", True, f"Good nucleophile, weak base, {deg} carbon: Sₙ2.", None)]
        if role == "weakNuc" and klass == "3":
            return [
                ("sn1", True, f"Weak nucleophile on {deg} carbon: the cation forms first. Sₙ1.", None),
                ("e1", False, "Some E1 happens too.", "zaitsev"),
            ]
        return []
    if kind == "alkene":
        if role == "addHX":
            return [("hx", True, "Markovnikov: Br goes to the carbon with more carbons on it, where the cation is more stable.", "markovnikov")]
        if role == "hydration":
            return [("hydration", True, "Markovnikov: OH goes to the carbon with more carbons on it.", "markovnikov")]
        if role == "addX2":
            return [("x2", True, "Br₂ adds anti: one Br from each face.", None)]
        return []
    if kind == "diene" and role == "dienophile":
        return [("diels_alder", True, "Diene plus a C=C, with heat: Diels–Alder.", None)]
    if kind == "carbonyl":
        if role == "grignard":
            return [("grignard", True, "A Grignard adds a new C–C bond to the C=O carbon.", None)]
        if role == "hydride":
            return [("hydride", True, "NaBH₄ reduces the C=O to an alcohol.", None)]
    return []


# ---------------------------------------------------------------------------
# Running templates
# ---------------------------------------------------------------------------


def fix_h(p: Chem.Mol) -> Chem.Mol:
    """Let RDKit recount hydrogens on every neutral atom (a proton gained or lost), then sanitize."""
    rw = Chem.RWMol(p)
    for a in rw.GetAtoms():
        if a.GetFormalCharge() == 0 and a.GetSymbol() != "H":
            a.SetNumExplicitHs(0)
            a.SetNoImplicit(False)
    m = rw.GetMol()
    Chem.SanitizeMol(m)
    return m


def run(family: str, sub: Chem.Mol, rea: Chem.Mol) -> list[tuple[Chem.Mol, list[Chem.Mol]]]:
    """Every (product, byproducts) the template makes, de-duplicated by canonical SMILES."""
    rxn = AllChem.ReactionFromSmarts(TEMPLATES[family])
    reactants = (sub,) if rxn.GetNumReactantTemplates() == 1 else (sub, rea)
    seen: dict[str, tuple[Chem.Mol, list[Chem.Mol]]] = {}
    for ps in rxn.RunReactants(reactants):
        try:
            mols = [fix_h(p) for p in ps]
        except Exception as exc:  # noqa: BLE001
            raise SystemExit(f"{family}: product would not sanitize: {exc}")
        key = Chem.MolToSmiles(mols[0])
        seen.setdefault(key, (mols[0], mols[1:]))
    return list(seen.values())


def alkene_substitution(p: Chem.Mol) -> int:
    """Carbons on the new C=C: the Zaitsev / Hofmann count."""
    total = 0
    for b in p.GetBonds():
        if b.GetBondType() == Chem.BondType.DOUBLE and b.GetBeginAtom().GetSymbol() == "C" and b.GetEndAtom().GetSymbol() == "C":
            for a in (b.GetBeginAtom(), b.GetEndAtom()):
                total += sum(1 for nb in a.GetNeighbors() if nb.GetSymbol() == "C" and nb.GetIdx() != b.GetOtherAtomIdx(a.GetIdx()))
    return total


def markovnikov_score(p: Chem.Mol, sub: Chem.Mol) -> int:
    """Carbons on the substrate carbon that took the reagent's atom (Br or O)."""
    for a in p.GetAtoms():
        if a.HasProp("react_idx") and a.GetIntProp("react_idx") == 1:
            for nb in a.GetNeighbors():
                if nb.HasProp("react_idx") and nb.GetIntProp("react_idx") == 0:
                    s = sub.GetAtomWithIdx(nb.GetIntProp("react_atom_idx"))
                    return sum(1 for x in s.GetNeighbors() if x.GetSymbol() == "C")
    raise SystemExit("markovnikov: no new bond to the reagent")


def pick_regio(rule: str | None, results, sub):
    if rule is None or len(results) == 1:
        return results
    if rule in ("zaitsev", "hofmann"):
        scores = [alkene_substitution(p) for p, _ in results]
        best = max(scores) if rule == "zaitsev" else min(scores)
    else:
        scores = [markovnikov_score(p, sub) for p, _ in results]
        best = max(scores)
    return [r for r, s in zip(results, scores) if s == best]


# ---------------------------------------------------------------------------
# Stereo: enumerate what the template left open, then apply face rules
# ---------------------------------------------------------------------------


def canon(m: Chem.Mol) -> str:
    return Chem.MolToSmiles(Chem.RemoveHs(m))


def mirror_smiles(smi: str) -> str:
    m = Chem.MolFromSmiles(smi)
    for a in m.GetAtoms():
        t = a.GetChiralTag()
        if t == Chem.ChiralType.CHI_TETRAHEDRAL_CW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CCW)
        elif t == Chem.ChiralType.CHI_TETRAHEDRAL_CCW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CW)
    return Chem.MolToSmiles(m)


def isomers(p: Chem.Mol) -> list[Chem.Mol]:
    opts = StereoEnumerationOptions(onlyUnassigned=True, unique=True)
    out: dict[str, Chem.Mol] = {}
    for iso in EnumerateStereoisomers(Chem.Mol(p), options=opts):
        Chem.AssignStereochemistry(iso, cleanIt=True, force=True)
        out.setdefault(Chem.MolToSmiles(iso), iso)
    return [out[k] for k in sorted(out)]


def embed(m: Chem.Mol) -> Chem.Mol:
    h = Chem.AddHs(m)
    params = AllChem.ETKDGv3()
    params.randomSeed = stereo.SEED
    if AllChem.EmbedMolecule(h, params) != 0:
        raise SystemExit(f"embed failed for {Chem.MolToSmiles(m)}")
    AllChem.MMFFOptimizeMolecule(h, maxIters=2000)
    return h


def ring_side(h: Chem.Mol, ring: tuple[int, ...], r: int, x: int) -> float:
    """Which face of the ring `x` (a group on ring atom r) sits on: + or -, measured against r's other group."""
    conf = h.GetConformer()
    pts = np.array([list(conf.GetAtomPosition(i)) for i in ring])
    centre = pts.mean(axis=0)
    normal = np.linalg.svd(pts - centre)[2][2]
    # Orient the normal by the ring's own order, so two atoms of one ring share it.
    a, b = pts[0] - centre, pts[1] - centre
    if np.dot(np.cross(a, b), normal) < 0:
        normal = -normal
    other = [nb.GetIdx() for nb in h.GetAtomWithIdx(r).GetNeighbors() if nb.GetIdx() not in ring and nb.GetIdx() != x]
    if len(other) != 1:
        raise SystemExit("ring_side: ring atom needs exactly two groups off the ring")
    pr = np.array(list(conf.GetAtomPosition(r)))
    px = np.array(list(conf.GetAtomPosition(x))) - pr
    po = np.array(list(conf.GetAtomPosition(other[0]))) - pr
    return float(np.dot(px, normal) - np.dot(po, normal))


def same_face(iso: Chem.Mol, pairs: list[tuple[int, int]]) -> bool:
    """True when the two groups (ring atom, group atom) sit on the same face of their shared ring."""
    h = embed(iso)
    (r1, x1), (r2, x2) = pairs
    ring = min((r for r in h.GetRingInfo().AtomRings() if r1 in r and r2 in r), key=len)
    return (ring_side(h, ring, r1, x1) > 0) == (ring_side(h, ring, r2, x2) > 0)


def dienophile_cis(rea: Chem.Mol) -> bool | None:
    """Whether the dienophile's two groups are cis, from its own 3-D model. None with fewer than two groups."""
    m = Chem.MolFromSmiles(Chem.MolToSmiles(rea))
    patt = Chem.MolFromSmarts("[C;!$(C=C-C=C)]=[C]")
    c5, c6 = m.GetSubstructMatch(Chem.MolFromSmarts("C=C"))
    g5 = [nb.GetIdx() for nb in m.GetAtomWithIdx(c5).GetNeighbors() if nb.GetIdx() != c6]
    g6 = [nb.GetIdx() for nb in m.GetAtomWithIdx(c6).GetNeighbors() if nb.GetIdx() != c5]
    del patt
    if len(g5) != 1 or len(g6) != 1:
        return None
    h = embed(m)
    from rdkit.Chem import rdMolTransforms

    d = rdMolTransforms.GetDihedralDeg(h.GetConformer(), g5[0], c5, c6, g6[0])
    return abs(d) < 90


def face_groups(iso_from_template: Chem.Mol, family: str) -> list[tuple[int, int]] | None:
    """The two (ring atom, group) pairs a face rule compares, found by where atoms came from."""
    p = iso_from_template
    if family == "x2":
        out = []
        for a in p.GetAtoms():
            if a.GetSymbol() == "Br" and a.HasProp("react_idx") and a.GetIntProp("react_idx") == 1:
                out.append((a.GetNeighbors()[0].GetIdx(), a.GetIdx()))
        if len(out) == 2 and all(p.GetAtomWithIdx(r).IsInRing() for r, _ in out):
            return out
        return None
    if family == "diels_alder":
        out = []
        for a in p.GetAtoms():
            if a.IsInRing() and a.HasProp("react_idx") and a.GetIntProp("react_idx") == 1:
                groups = [nb.GetIdx() for nb in a.GetNeighbors() if not nb.IsInRing()]
                if len(groups) == 1:
                    out.append((a.GetIdx(), groups[0]))
        return out if len(out) == 2 else None
    return None


def transfer_props(src: Chem.Mol, dst: Chem.Mol) -> None:
    for a, b in zip(src.GetAtoms(), dst.GetAtoms()):
        for k in ("react_idx", "react_atom_idx"):
            if a.HasProp(k):
                b.SetIntProp(k, a.GetIntProp(k))


def stereo_outcome(family: str, product: Chem.Mol, rea: Chem.Mol):
    """The stereoisomers that form, and what kind of set they are."""
    isos = isomers(product)
    for iso in isos:
        transfer_props(product, iso)
    rule = None
    if family in ("x2", "diels_alder") and len(isos) > 1:
        pairs = face_groups(isos[0], family)
        if pairs is not None:
            if family == "x2":
                want_same = False
                rule = "anti"
            else:
                cis = dienophile_cis(rea)
                want_same = cis
                rule = "syn"
            if want_same is not None:
                isos = [iso for iso in isos if same_face(iso, pairs) == want_same]
                if not isos:
                    raise SystemExit(f"{family}: face rule left no isomer")
    smis = [Chem.MolToSmiles(i) for i in isos]
    has_centres = any(i.type == Chem.StereoType.Atom_Tetrahedral for i in Chem.FindPotentialStereo(Chem.MolFromSmiles(smis[0])))
    has_ez = any(i.type == Chem.StereoType.Bond_Double for i in Chem.FindPotentialStereo(Chem.MolFromSmiles(smis[0])))
    if len(smis) == 1:
        if not has_centres and not has_ez:
            kind = "none"
        elif has_centres and mirror_smiles(smis[0]) == smis[0]:
            kind = "meso"
        else:
            kind = "single"
    elif len(smis) == 2 and mirror_smiles(smis[0]) == smis[1]:
        kind = "racemic"
    else:
        kind = "mixture"
    return isos, kind, rule


# ---------------------------------------------------------------------------
# Building species and atom sources for the morph
# ---------------------------------------------------------------------------

SPECIES: dict[str, dict] = {}


def species(smiles: str, name: str) -> tuple[str, str]:
    """Build a species once (gen_stereo_set.build: 2-D, 3-D, wedges, CIP, all checks).

    Returns its id and the SMILES it was built from: atom indices follow THAT
    string, so sources are always matched against it.
    """
    key = Chem.MolToSmiles(Chem.MolFromSmiles(smiles))
    if key not in SPECIES:
        sid = f"s{len(SPECIES)}"
        row = stereo.build(sid, name, smiles)
        m = Chem.MolFromSmiles(smiles)
        row["inchi"] = Chem.MolToInchi(m)
        mir = mirror_smiles(smiles)
        row["mirrorInchi"] = Chem.MolToInchi(Chem.MolFromSmiles(mir)) if mir != key else None
        from rdkit.Chem.rdMolDescriptors import CalcMolFormula

        row["formula"] = CalcMolFormula(m)
        SPECIES[key] = row
    return SPECIES[key]["id"], SPECIES[key]["smiles"]


def sources(template_mol: Chem.Mol, smiles: str) -> list:
    """For each heavy atom of the built species (its SMILES order), where it came from: [side, atom] or null."""
    target = Chem.MolFromSmiles(smiles)
    match = template_mol.GetSubstructMatch(target, useChirality=False)
    if len(match) != target.GetNumAtoms():
        raise SystemExit(f"sources: {smiles} does not map back onto the template product")
    out = []
    for i in range(target.GetNumAtoms()):
        a = template_mol.GetAtomWithIdx(match[i])
        if a.HasProp("react_idx"):
            out.append([a.GetIntProp("react_idx"), a.GetIntProp("react_atom_idx")])
        else:
            out.append(None)
    return out


def name_of(smiles: str) -> str:
    """No names are invented for products: the page shows the formula and the drawing."""
    from rdkit.Chem.rdMolDescriptors import CalcMolFormula

    return CalcMolFormula(Chem.MolFromSmiles(smiles))


def cip_at(smiles: str, atom: int) -> str | None:
    m = Chem.AddHs(Chem.MolFromSmiles(smiles))
    rdCIPLabeler.AssignCIPLabels(m)
    a = m.GetAtomWithIdx(atom)
    return a.GetProp("_CIPCode") if a.HasProp("_CIPCode") else None


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def outcome(sub_row, rea_row, family, main, why, regio):
    sid, sname, ssmi, _ = sub_row
    rid, _, _, rsmi, *_ = rea_row
    sub = Chem.MolFromSmiles(ssmi)
    rea = Chem.MolFromSmiles(rsmi)
    results = run(family, sub, rea)
    if not results:
        return None
    results = pick_regio(regio, results, sub)

    inverted = None
    if family == "sn2":
        retained = run("sn2_retain", sub, rea)
        if len(retained) != len(results):
            raise SystemExit(f"{sid}+{rid}: sn2 and retention made different product counts")
        for (p_inv, _), (p_ret, _) in zip(results, retained):
            a, b = canon(p_inv), canon(p_ret)
            if a != mirror_smiles(b):
                raise SystemExit(f"{sid}+{rid}: Sn2 product {a} is not the mirror of retention {b}")
        inverted = canon(results[0][0]) != canon(retained[0][0])

    products = []
    by = []
    kinds = set()
    rules = set()
    for prod, byproducts in results:
        isos, kind, rule = stereo_outcome(family, prod, rea)
        kinds.add(kind)
        if rule:
            rules.add(rule)
        for iso in isos:
            smi = Chem.MolToSmiles(iso)
            transfer_props(prod, iso)
            # Sources come from the template product (atom order of prod), matched by graph.
            sp, built = species(smi, name_of(smi))
            products.append({"species": sp, "smiles": built, "source": sources(prod, built)})
        if not by:
            for bp in byproducts:
                smi = Chem.MolToSmiles(bp)
                sp, built = species(smi, name_of(smi))
                by.append({"species": sp, "smiles": built, "source": sources(bp, built)})
    if len(products) > 6:
        raise SystemExit(f"{sid}+{rid} {family}: {len(products)} products is too many to show")
    stereo_kind = kinds.pop() if len(kinds) == 1 and len(results) == 1 else "mixture"
    if len(results) > 1 and all(k == "none" for k in [stereo_kind]):
        stereo_kind = "mixture"

    # The reacting carbon's label before and after (Sn2, Sn1), for the stereo line.
    centre = None
    if family in ("sn2", "sn1"):
        hal = sub.GetSubstructMatch(Chem.MolFromSmarts(f"[CX4]-{HALIDE}"))
        c_sub = hal[0]
        before = cip_at(ssmi, c_sub)
        after = []
        for p in products:
            idx = next((i for i, s in enumerate(p["source"]) if s == [0, c_sub]), None)
            after.append(None if idx is None else cip_at(p["smiles"], idx))
        if before is not None or any(after):
            centre = {"atom": c_sub, "before": before, "after": after, "productAtom": next(i for i, s in enumerate(products[0]["source"]) if s == [0, c_sub])}

    push = None
    exact = PUSH_EXACT.get((sid, rid, family))
    if exact is not None:
        push = {"kind": exact[0], "id": exact[1], "exact": True, "firstStepOnly": exact[1] in PUSH_FIRST_STEP}
    elif family in PUSH_FAMILY:
        k, i, label = PUSH_FAMILY[family]
        push = {"kind": k, "id": i, "exact": False, "model": label, "firstStepOnly": i in PUSH_FIRST_STEP}

    # The one proton that moves, if exactly one atom gives an H and one takes it
    # (E2, E1, HBr, hydration). Counted on RDKit's own H counts, so the page can
    # draw that H travelling instead of having it vanish and reappear.
    h_move = None
    gain: dict[tuple[int, int], int] = {}
    react_mols = (Chem.MolFromSmiles(ssmi), Chem.MolFromSmiles(rsmi))
    for piece in [products[0], *by]:
        m = Chem.MolFromSmiles(piece["smiles"])
        for i, src in enumerate(piece["source"]):
            if src is None:
                continue
            before_h = react_mols[src[0]].GetAtomWithIdx(src[1]).GetTotalNumHs()
            delta = m.GetAtomWithIdx(i).GetTotalNumHs() - before_h
            if delta:
                gain[(src[0], src[1])] = delta
    givers = [k for k, d in gain.items() if d == -1]
    takers = [k for k, d in gain.items() if d == 1]
    if len(givers) == 1 and len(takers) == 1 and len(gain) == 2:
        h_move = {"from": list(givers[0]), "to": list(takers[0])}

    name, how = FAMILY[family]
    row = {
        "family": family,
        "familyName": name,
        "main": main,
        "why": why,
        "how": how,
        "products": products,
        "byproducts": by,
        "stereo": stereo_kind,
    }
    if regio:
        row["regio"] = regio
    if rules:
        row["faceRule"] = sorted(rules)[0]
    if inverted is not None:
        row["inverted"] = inverted
    if centre is not None:
        row["centre"] = centre
    if push is not None:
        row["push"] = push
    if h_move is not None:
        row["hMove"] = h_move
    return row


def main() -> None:
    subs = []
    for row in SUBSTRATES:
        sid, name, smi, aliases = row
        kind, klass = substrate_kind(Chem.MolFromSmiles(smi))
        sp, _ = species(smi, name)
        SPECIES[Chem.MolToSmiles(Chem.MolFromSmiles(smi))]["name"] = name
        subs.append({"id": sid, "name": name, "species": sp, "smiles": smi, "aliases": aliases, "kind": kind, "klass": klass})
    reas = []
    for row in REAGENTS:
        rid, label, name, smi, role, cond, aliases = row
        sp, _ = species(smi, name)
        reas.append({"id": rid, "label": label, "name": name, "species": sp, "smiles": smi, "role": role, "conditions": cond, "aliases": aliases})

    pairs = []
    for srow, s in zip(SUBSTRATES, subs):
        for rrow, r in zip(REAGENTS, reas):
            outs = []
            for family, main_, why, regio in plan(s["kind"], s["klass"], r["role"]):
                o = outcome(srow, rrow, family, main_, why, regio)
                if o is not None:
                    outs.append(o)
            if not outs:
                continue
            if not any(o["main"] for o in outs):
                outs[0]["main"] = True
            pairs.append({"id": f"{s['id']}~{r['id']}", "substrate": s["id"], "reagent": r["id"], "outcomes": outs})
            line = " | ".join(f"{o['family']}{'*' if o['main'] else ''}: {', '.join(p['smiles'] for p in o['products'])} [{o['stereo']}]" for o in outs)
            print(f"{pairs[-1]['id']:42s} {line}")

    species_rows = sorted(SPECIES.values(), key=lambda r: int(r["id"][1:]))
    # The reaction page shows labels, not the step-out walk: drop the walk data
    # (it is checked inside build all the same) to keep the chunk small.
    for row in species_rows:
        row["candidates"] = []
        for c in row["stereocenters"]:
            c["steps"] = []
    body = {
        "species": species_rows,
        "substrates": subs,
        "reagents": reas,
        "pairs": pairs,
    }
    OUT.write_text(
        "// GENERATED by scripts/gen_sandbox_reactions.py with RDKit "
        + rdBase.rdkitVersion
        + ". Do not edit; rerun the script.\n"
        + 'import type { ReactionTable } from "./reactionTypes";\n\n'
        + "export const REACTION_TABLE: ReactionTable = "
        + json.dumps(body, separators=(",", ":"), ensure_ascii=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT.relative_to(ROOT)} ({len(species_rows)} species, {len(pairs)} pairs)", file=sys.stderr)


if __name__ == "__main__":
    main()
