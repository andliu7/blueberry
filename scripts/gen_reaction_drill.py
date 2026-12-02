"""
Derive the per-unit reaction drill (gauntlet 1 Dec 2026, piece F).

Owner rule: derive, never assert. Every structure the drill shows a student,
the starting material, every accepted product, every minor product and every
wrong answer choice, is made HERE by an RDKit reaction SMARTS template run on a
curated substrate, and written to src/game/cards/drill/u<N>.generated.ts (one
file per unit, each loaded lazily). Those files are generated; do not edit them.

What is derived, and how:
  * Products: AllChem.ReactionFromSmarts + RunReactants, then sanitized and
    de-duplicated by canonical SMILES. A family's templates are tried in order
    and the first one that matches is the family's chemistry for that substrate
    (Jones: a 1° alcohol goes to the acid, a 2° to the ketone).
  * The template's licence: each family is pinned to its curriculum row in
    src/data/reactions.ts (the row's reactants in, the row's product out, by
    canonical SMILES). Orgo I review families use the sandbox's own templates
    (imported from gen_sandbox_reactions.py, not copied) and are pinned to the
    sandbox's generated pairs instead. A pin that fails stops the script.
  * Regiochemistry is the one hand-written judgement, a rule per family applied
    to RDKit's candidate products and counted on them: Markovnikov and Zaitsev
    by carbon counts (the sandbox's own counters), EAS ortho/para or meta by the
    class of the ring's one substituent (read by SMARTS), epoxide opening by
    base at the carbon with fewer carbons, 1,4 against 1,2 addition by the more
    substituted alkene. RULES below, for the owner to check.
  * Stereo: new stereocentres are enumerated (EnumerateStereoisomers,
    onlyUnassigned). A face rule (syn for mCPBA and Diels-Alder, anti for Br2
    and epoxide opening) keeps the isomers whose groups sit on the faces the
    rule says, read off a 3-D embedding, not off a name. PBr3 and Sn2 invert,
    checked against a retention template. A family marked stereo="flat" does
    not grade stereo (aldol, Claisen, Michael); its products are drawn without
    wedges. E/Z is not graded anywhere yet (an owner question).
  * Wrong answer choices are RDKit outputs too: the minor product, the other
    regio product, the other stereoisomer, what a different reaction would make
    from the same substrate, the starting material unchanged. Never drawn by hand.

The sanity gate (an item that fails is left out; a whole family that ends up
with fewer than MIN_ITEMS stops the script):
  RDKit sanitizes everything; 3 to 20 heavy atoms; the product differs from the
  substrate; no charged product unless the family's row has one; one product
  constitution after the family's regio rule (or a rule that names several as
  accepted, EAS ortho and para); stereo either decided or the family is flat;
  three wrong choices distinct from every accepted answer by InChI.

Run from the repo root:  python scripts/gen_reaction_drill.py
"""

from __future__ import annotations

import json
import random
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdCIPLabeler, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_sandbox_reactions as gsr  # noqa: E402  (the sandbox's templates, counters and face checks)

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "src" / "game" / "cards" / "drill"
CURRICULUM = ROOT / "src" / "data" / "reactions.ts"
SANDBOX_TABLE = ROOT / "src" / "game" / "sandbox" / "reactions.generated.ts"

rdBase.DisableLog("rdApp.warning")
rdBase.DisableLog("rdApp.error")

MIN_ITEMS = 4
DISTRACTORS = 3

# ---------------------------------------------------------------------------
# Small RDKit helpers
# ---------------------------------------------------------------------------


def mol(smi: str) -> Chem.Mol:
    m = Chem.MolFromSmiles(smi)
    if m is None:
        raise SystemExit(f"bad SMILES {smi}")
    return m


def canon(m: Chem.Mol) -> str:
    return Chem.MolToSmiles(Chem.RemoveHs(m))


def flat(smi: str) -> str:
    m = mol(smi)
    Chem.RemoveStereochemistry(m)
    return Chem.MolToSmiles(m)


def strip_bond_stereo(m: Chem.Mol) -> Chem.Mol:
    out = Chem.Mol(m)
    for b in out.GetBonds():
        if b.GetBondType() == Chem.BondType.DOUBLE:
            b.SetStereo(Chem.BondStereo.STEREONONE)
            b.SetBondDir(Chem.BondDir.NONE)
    for b in out.GetBonds():
        b.SetBondDir(Chem.BondDir.NONE)
    copy_props(m, out)
    return out


def copy_props(src: Chem.Mol, dst: Chem.Mol) -> None:
    """Where each atom came from (react_idx, react_atom_idx) and its template map number."""
    for a, b in zip(src.GetAtoms(), dst.GetAtoms()):
        for k in ("react_idx", "react_atom_idx", "old_mapno"):
            if a.HasProp(k):
                b.SetIntProp(k, a.GetIntProp(k))


def heavy(m: Chem.Mol) -> int:
    return m.GetNumHeavyAtoms()


def carbons_on(m: Chem.Mol, idx: int) -> int:
    return sum(1 for nb in m.GetAtomWithIdx(idx).GetNeighbors() if nb.GetSymbol() == "C")


def mapped(p: Chem.Mol) -> dict[int, int]:
    """Template map number -> product atom index (RDKit keeps it as old_mapno)."""
    out = {}
    for a in p.GetAtoms():
        if a.HasProp("old_mapno"):
            out[a.GetIntProp("old_mapno")] = a.GetIdx()
    return out


def src_of(p: Chem.Mol, i: int) -> tuple[int, int] | None:
    a = p.GetAtomWithIdx(i)
    if a.HasProp("react_idx"):
        return a.GetIntProp("react_idx"), a.GetIntProp("react_atom_idx")
    return None


def product_atom_from(p: Chem.Mol, side: int, sub_idx: int) -> int | None:
    for a in p.GetAtoms():
        if a.HasProp("react_idx") and a.GetIntProp("react_idx") == side and a.GetIntProp("react_atom_idx") == sub_idx:
            return a.GetIdx()
    return None


def run_one(template: str, sub: Chem.Mol, partner: Chem.Mol | None, keep: str) -> list[Chem.Mol]:
    """Every product of one template, as single molecules (pieces joined when `keep` is "all")."""
    rxn = AllChem.ReactionFromSmarts(template)
    n = rxn.GetNumReactantTemplates()
    if n == 2 and partner is None:
        return []
    reactants = (sub,) if n == 1 else (sub, partner)
    seen: dict[str, Chem.Mol] = {}
    for ps in rxn.RunReactants(reactants):
        try:
            pieces = [gsr.fix_h(p) for p in ps]
        except Exception:  # noqa: BLE001  (a product RDKit will not sanitize is no product)
            continue
        # A template that deletes an atom with more molecule behind it leaves a stray fragment: refuse it.
        if any(len(Chem.GetMolFrags(p)) > len(Chem.GetMolFrags(rxn.GetProductTemplate(k))) for k, p in enumerate(pieces)):
            raise SystemExit(f"template leaves a fragment on {Chem.MolToSmiles(sub)}: {template}")
        if keep == "all" and len(pieces) > 1:
            m = pieces[0]
            for extra in pieces[1:]:
                m = Chem.CombineMols(m, extra)
            try:
                Chem.SanitizeMol(m)
            except Exception:  # noqa: BLE001
                continue
        else:
            m = pieces[0]
        seen.setdefault(canon(m), m)
    return list(seen.values())


def run_family(templates: list[str], sub: Chem.Mol, partner: Chem.Mol | None, keep: str) -> list[Chem.Mol]:
    """The first template that makes anything is the family's chemistry for this substrate."""
    for t in templates:
        out = run_one(t, sub, partner, keep)
        if out:
            return out
    return []


# ---------------------------------------------------------------------------
# Regio rules (the one hand-written judgement). Each returns (main, minor) or
# None when the rule cannot decide, which drops the item.
# ---------------------------------------------------------------------------

Regio = Callable[[Chem.Mol, list[Chem.Mol]], "tuple[list[Chem.Mol], list[Chem.Mol]] | None"]


def by_constitution(cands: list[Chem.Mol]) -> dict[str, list[Chem.Mol]]:
    out: dict[str, list[Chem.Mol]] = {}
    for c in cands:
        out.setdefault(flat(canon(c)), []).append(c)
    return out


def regio_score(score: Callable[[Chem.Mol], int], best_high: bool, minor_rest: bool) -> Regio:
    def rule(_sub, cands):
        groups = by_constitution(cands)
        if len(groups) == 1:
            return cands, []
        scored = [(score(ms[0]), ms) for ms in groups.values()]
        best = max(s for s, _ in scored) if best_high else min(s for s, _ in scored)
        main = [m for s, ms in scored if s == best for m in ms]
        if len(by_constitution(main)) > 1:
            return None
        rest = [m for s, ms in scored if s != best for m in ms]
        return main, (rest if minor_rest else [])

    return rule


def markovnikov(sub: Chem.Mol, cands: list[Chem.Mol]):
    """Sandbox counter: carbons on the substrate carbon that took the reagent's atom (two-reactant templates)."""
    return regio_score(lambda p: gsr.markovnikov_score(p, sub), True, False)(sub, cands)


def zaitsev(sub, cands):
    return regio_score(gsr.alkene_substitution, True, True)(sub, cands)


def less_crowded_at(mapno: int) -> Regio:
    """Base opens an epoxide at the less crowded carbon: fewer heavy atoms on it (template atom `mapno` takes the nucleophile)."""

    def rule(sub, cands):
        return regio_score(lambda p: sub.GetAtomWithIdx(src_of(p, mapped(p)[mapno])[1]).GetDegree(), False, False)(sub, cands)

    return rule

# EAS: the ring's one substituent, classed by SMARTS on the atom bonded to the ring.
META_SMARTS = [Chem.MolFromSmarts(s) for s in ("[CX3]=[O,N]", "C#N", "[N+](=O)[O-]", "S(=O)=O", "C(F)(F)F")]


def eas_class(sub: Chem.Mol) -> tuple[str, int] | None:
    """('op' or 'meta', ipso atom) for a benzene ring with one substituent; ('none', -1) for benzene; None otherwise."""
    rings = [r for r in sub.GetRingInfo().AtomRings() if len(r) == 6 and all(sub.GetAtomWithIdx(i).GetIsAromatic() for i in r)]
    if len(rings) != 1:
        return None
    ring = set(rings[0])
    subs = [(i, nb.GetIdx()) for i in ring for nb in sub.GetAtomWithIdx(i).GetNeighbors() if nb.GetIdx() not in ring]
    if not subs:
        return "none", -1
    if len(subs) != 1:
        return None
    ipso, first = subs[0]
    for patt in META_SMARTS:
        for match in sub.GetSubstructMatches(patt):
            if match[0] == first:
                return "meta", ipso
    return "op", ipso


def eas_rule(sub, cands):
    klass = eas_class(sub)
    if klass is None:
        return None
    kind, ipso = klass
    if kind == "none":
        return (cands, []) if len(by_constitution(cands)) == 1 else None
    pos = {}
    for c in cands:
        _, site = src_of(c, mapped(c)[1])
        d = len(Chem.GetShortestPath(sub, ipso, site)) - 1
        pos.setdefault(d, []).append(c)
    if kind == "op":
        main = pos.get(3, []) + pos.get(1, [])  # para first: it is the one drawn
    else:
        main = pos.get(2, [])
    if not main:
        return None
    return main, []


def diene_rule(sub, cands):
    """HBr on a diene, warm: the product with the more substituted C=C. The other one is the minor product."""
    groups = by_constitution(cands)
    if len(groups) == 1:
        return cands, []
    scored = sorted(((gsr.alkene_substitution(ms[0]), k) for k, ms in groups.items()), reverse=True)
    if scored[0][0] == scored[1][0]:
        return None
    main = groups[scored[0][1]]
    minor = [m for k, ms in groups.items() if k != scored[0][1] for m in ms]
    return main, minor


def single(_sub, cands):
    return (cands, []) if len(by_constitution(cands)) == 1 else None


def most_acidic_donor(sub, cands):
    """Michael: the donor's carbon between two C=O groups adds; else the only kind of alpha carbon."""
    groups = by_constitution(cands)
    if len(groups) == 1:
        return cands, []

    def score(p):
        i = mapped(p)[5]
        return sum(1 for nb in p.GetAtomWithIdx(i).GetNeighbors() if any(b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtom(nb).GetSymbol() == "O" for b in nb.GetBonds()))

    return regio_score(score, True, False)(sub, cands)


# ---------------------------------------------------------------------------
# Stereo
# ---------------------------------------------------------------------------


def enumerate_tetra(p: Chem.Mol) -> list[Chem.Mol]:
    base = strip_bond_stereo(p)
    out = gsr.isomers(base)
    res = []
    for iso in out:
        iso2 = strip_bond_stereo(iso)
        copy_props(base, iso2)
        res.append(iso2)
    seen: dict[str, Chem.Mol] = {}
    for r in res:
        seen.setdefault(canon(r), r)
    return list(seen.values())


def alkene_groups(sub: Chem.Mol, c1: int, c2: int) -> tuple[int, int] | None:
    g1 = sorted(nb.GetIdx() for nb in sub.GetAtomWithIdx(c1).GetNeighbors() if nb.GetIdx() != c2)
    g2 = sorted(nb.GetIdx() for nb in sub.GetAtomWithIdx(c2).GetNeighbors() if nb.GetIdx() != c1)
    if not g1 or not g2:
        return None
    return g1[0], g2[0]


def alkene_cis(sub: Chem.Mol, c1: int, c2: int, g1: int, g2: int) -> bool | None:
    """Whether g1 and g2 sit cis across the C1=C2 bond, from a 3-D model. None when the SMILES leaves it open."""
    ring = sub.GetRingInfo()
    if ring.NumBondRings(sub.GetBondBetweenAtoms(c1, c2).GetIdx()) > 0:
        for r in ring.AtomRings():
            if {c1, c2, g1, g2} <= set(r):
                return True
    b = sub.GetBondBetweenAtoms(c1, c2)
    if b.GetStereo() == Chem.BondStereo.STEREONONE and ring.NumBondRings(b.GetIdx()) == 0:
        if len(sub.GetAtomWithIdx(c1).GetNeighbors()) > 1 and len(sub.GetAtomWithIdx(c2).GetNeighbors()) > 1:
            return None
    h = gsr.embed(sub)
    from rdkit.Chem import rdMolTransforms

    d = rdMolTransforms.GetDihedralDeg(h.GetConformer(), g1, c1, c2, g2)
    return abs(d) < 90


def same_face(iso: Chem.Mol, pairs) -> bool | None:
    """The sandbox's face check; None when the isomer cannot be built in 3-D (a trans-fused small ring), so it cannot form."""
    try:
        return gsr.same_face(iso, pairs)
    except SystemExit:
        return None


def needs_face(isos: list[Chem.Mol]) -> bool:
    """A face rule only matters with two or more new stereocentres: one centre is a plain racemic pair."""
    return len(isos) > 1 and stereo_kind(isos) != "racemic"


def syn_from_alkene(isos: list[Chem.Mol], sub: Chem.Mol) -> list[Chem.Mol] | None:
    """mCPBA: the alkene's two groups keep their cis or trans on the new ring."""
    if not needs_face(isos):
        return isos
    p0 = isos[0]
    mp = mapped(p0)
    _, c1 = src_of(p0, mp[1])
    _, c2 = src_of(p0, mp[2])
    gg = alkene_groups(sub, c1, c2)
    if gg is None:
        return isos
    cis = alkene_cis(sub, c1, c2, *gg)
    if cis is None:
        return None
    keep = []
    for iso in isos:
        p1, p2 = mapped(iso)[1], mapped(iso)[2]
        x1 = product_atom_from(iso, 0, gg[0])
        x2 = product_atom_from(iso, 0, gg[1])
        if x1 is None or x2 is None:
            return None
        if same_face(iso, [(p1, x1), (p2, x2)]) == cis:
            keep.append(iso)
    return keep or None


def anti_opening(isos: list[Chem.Mol], sub: Chem.Mol) -> list[Chem.Mol] | None:
    """Base opens the epoxide from the back: the O and the nucleophile end up on opposite faces of the ring."""
    if not needs_face(isos):
        return isos
    keep = []
    for iso in isos:
        mp = mapped(iso)
        p1, p3, o = mp[1], mp[3], mp[2]
        nu = next(nb.GetIdx() for nb in iso.GetAtomWithIdx(p3).GetNeighbors() if nb.GetSymbol() == "O" and not nb.HasProp("react_idx"))
        rings = [r for r in iso.GetRingInfo().AtomRings() if p1 in r and p3 in r]
        if not rings:
            return None
        if same_face(iso, [(p1, o), (p3, nu)]) is False:
            keep.append(iso)
    return keep or None


def anti_br2(isos: list[Chem.Mol], sub: Chem.Mol, partner: Chem.Mol) -> list[Chem.Mol] | None:
    """Br2 adds anti (the sandbox's own face check, on a ring)."""
    if not needs_face(isos):
        return isos
    pairs = gsr.face_groups(isos[0], "x2")
    if pairs is None:
        return None
    keep = [iso for iso in isos if same_face(iso, pairs) is False]
    return keep or None


def syn_diels_alder(isos: list[Chem.Mol], sub: Chem.Mol, partner: Chem.Mol) -> list[Chem.Mol] | None:
    """Diels-Alder keeps the dienophile's cis or trans (the sandbox's own face check)."""
    if not needs_face(isos):
        return isos
    pairs = gsr.face_groups(isos[0], "diels_alder")
    if pairs is None:
        return None
    cis = gsr.dienophile_cis(partner)
    if cis is None:
        return None
    keep = [iso for iso in isos if same_face(iso, pairs) == cis]
    return keep or None


def stereo_kind(isos: list[Chem.Mol]) -> str | None:
    smis = [canon(i) for i in isos]
    has_centres = any(i.type == Chem.StereoType.Atom_Tetrahedral for i in Chem.FindPotentialStereo(mol(smis[0])))
    if len(smis) == 1:
        if not has_centres:
            return "none"
        if gsr.mirror_smiles(smis[0]) == smis[0] or Chem.MolToInchi(mol(gsr.mirror_smiles(smis[0]))) == Chem.MolToInchi(mol(smis[0])):
            return "meso"
        return "single"
    if len(smis) == 2 and Chem.MolToInchi(mol(gsr.mirror_smiles(smis[0]))) == Chem.MolToInchi(mol(smis[1])):
        return "racemic"
    return None


# ---------------------------------------------------------------------------
# Drawing data: 2-D coordinates, wedges and R/S, no 3-D (the drill draws only)
# ---------------------------------------------------------------------------

SPECIES: dict[str, dict] = {}


def r2(v: float) -> float:
    return round(float(v), 2)


def drawn(smiles: str) -> str:
    """Build a molecule's drawing once per unit; returns its id."""
    key = canon(mol(smiles))
    if key in SPECIES:
        return SPECIES[key]["id"]
    base = mol(key)
    centres = sorted(a.GetIdx() for a in base.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED)
    m2 = Chem.AddHs(base, onlyOnAtoms=tuple(centres)) if centres else Chem.Mol(base)
    rdCIPLabeler.AssignCIPLabels(m2)
    rdDepictor.SetPreferCoordGen(True)
    rdDepictor.Compute2DCoords(m2)
    conf = m2.GetConformer()
    Chem.WedgeMolBonds(m2, conf)
    kek = Chem.Mol(m2)
    Chem.Kekulize(kek, clearAromaticFlags=True)
    xs = [conf.GetAtomPosition(i).x for i in range(m2.GetNumAtoms())]
    ys = [conf.GetAtomPosition(i).y for i in range(m2.GetNumAtoms())]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    atoms = []
    for i, a in enumerate(m2.GetAtoms()):
        row = {"el": a.GetSymbol(), "x": r2(xs[i] - cx), "y": r2(ys[i] - cy)}
        h = a.GetTotalNumHs()
        if h:
            row["h"] = h
        if a.GetFormalCharge():
            row["charge"] = a.GetFormalCharge()
        atoms.append(row)
    bonds = []
    for b in m2.GetBonds():
        kb = kek.GetBondWithIdx(b.GetIdx())
        order = {Chem.BondType.SINGLE: 1, Chem.BondType.DOUBLE: 2, Chem.BondType.TRIPLE: 3}[kb.GetBondType()]
        row = {"a": b.GetBeginAtomIdx(), "b": b.GetEndAtomIdx(), "order": order}
        d = b.GetBondDir()
        if d in (Chem.BondDir.BEGINWEDGE, Chem.BondDir.BEGINDASH):
            row["wedge"] = "wedge" if d == Chem.BondDir.BEGINWEDGE else "dash"
        bonds.append(row)
    hands = []
    for c in centres:
        a = m2.GetAtomWithIdx(c)
        if a.HasProp("_CIPCode"):
            hands.append({"atom": c, "label": a.GetProp("_CIPCode")})
    inchi = Chem.MolToInchi(base)
    mir = gsr.mirror_smiles(key)
    mir_inchi = Chem.MolToInchi(mol(mir))
    sid = f"m{len(SPECIES)}"
    SPECIES[key] = {
        "id": sid,
        "smiles": key,
        "formula": CalcMolFormula(base),
        "inchi": inchi,
        "mirrorInchi": mir_inchi if mir_inchi != inchi else None,
        "atoms": atoms,
        "bonds": bonds,
        "hands": hands,
    }
    return sid


# ---------------------------------------------------------------------------
# Families
# ---------------------------------------------------------------------------


@dataclass
class Fam:
    id: str  # the curriculum row id (reactions.ts), or "sandbox:<family>" for Orgo I review
    unit: str
    name: str
    reagents: list[str]  # staged lines over the arrow
    templates: list[str]
    pool: list[tuple]  # (name, smiles) or (name, smiles, partner name, partner smiles)
    how: str
    regio: Regio = single
    stereo: str = "enumerate"  # "enumerate" | "flat"
    face: Callable | None = None  # (isos, sub[, partner]) -> isos | None
    face_needs_partner: bool = False
    keep: str = "first"  # "first" product piece, or "all" pieces joined
    partner: tuple[str, str] | None = None  # fixed partner drawn before the arrow
    foils: list[str] = field(default_factory=list)
    charged_ok: bool = False
    tier: int = 1
    pin: Callable | None = None  # row -> (substrate smiles, partner smiles | None)
    pin_sandbox: tuple[str, str] | None = None  # (sandbox substrate id, reagent id)
    pool_gate: Callable | None = None
    all_templates: bool = False  # run every template and let the regio rule choose (1,2 against 1,4)
    draw_partner: bool = False  # draw the fixed partner before the arrow (an organic reactant, not a reagent)


# Foils: other real reactions, run on the same substrate to make wrong choices.
# name -> (templates, why, student label of what made it)
FOILS: dict[str, tuple[list[str], str, str]] = {
    "jones": (["[CX4H2:1]-[OH:2]>>[C:1](=[O:2])O", "[CX4H1:1]-[OH:2]>>[C:1]=[O:2]"], "overReaction", "Jones oxidation"),
    "pcc": (["[CX4;H1,H2:1]-[OH:2]>>[C:1]=[O:2]"], "stopsEarly", "PCC"),
    "pcc_both": (["[CX4;H1,H2:1](-[OH:2])-[CX4;H1,H2:3]-[OH:4]>>[C:1](=[O:2])-[C:3]=[O:4]"], "otherFamily", "an oxidant that keeps the C–C bond"),
    "lah_ester": (["[C:1](=O)-[OX2]-[#6:9]>>[C:1]O.[#6:9]O", "[C:1](=O)[OH]>>[C:1]O", "[C:1](=O)Cl>>[C:1]O"], "overReaction", "LiAlH₄"),
    "dibal": (["[C:1](=[O:2])-[OX2]-[#6:9]>>[C:1]=[O:2].[#6:9]O"], "stopsEarly", "DIBAL-H"),
    "ester_hydrolysis": (["[C:1](=[O:2])-[OX2]-[#6:9]>>[C:1](=[O:2])O.[#6:9]O"], "otherFamily", "ester hydrolysis"),
    "acid_from_chloride": (["[C:1](=[O:2])Cl>>[C:1](=[O:2])O"], "otherFamily", "water"),
    "grignard_ester": (["[C:1](=[O:2])-[OX2]-[#6:9]>>([C:1](C)(C)[O:2].[#6:9]O)"], "otherFamily", "CH₃MgBr"),
    "grignard_twice": (["[C:1](=[O:2])Cl>>[C:1](C)(C)[O:2]"], "overReaction", "a Grignard"),
    "amide_from_nitrile": (["[C:1]#[N:2]>>[C:1](=O)[N:2]"], "stopsEarly", "partial hydrolysis"),
    "acid_from_nitrile": (["[C:1]#[N:2]>>[C:1](=O)O"], "otherFamily", "acid hydrolysis"),
    "amine_from_nitrile": (["[C:1]#[N:2]>>[C:1][N:2]"], "otherFamily", "LiAlH₄"),
    "aldehyde_from_nitrile": (["[C:1]#[N:2]>>[C:1]=O"], "otherFamily", "DIBAL-H"),
    "amine_from_amide": (["[C:1](=O)[NH2:2]>>[C:1][N:2]"], "otherFamily", "LiAlH₄"),
    "acid_from_amide": (["[C:1](=O)[NH2]>>[C:1](=O)O"], "otherFamily", "hydrolysis"),
    "alkyl_on_alpha_twice": (["[CX4;H3,H2:1]-[Br,I]>>[C:1]C([C:1])C(=O)O"], "overReaction", "a second alkylation"),
    "malonic_no_co2": (["[CX4;H3,H2:1]-[Br,I]>>[C:1]C(C(=O)O)C(=O)O"], "stopsEarly", "hydrolysis without heat"),
    "dibromide_diene": (["[C:1]=[C:2]-[C:3]=[C:4]>>Br[C:1]-[C:2]=[C:3]-[C:4]Br"], "otherFamily", "excess Br₂"),
    "nbs_vinyl": (["[C:1]=[CH:2]>>[C:1]=[C:2]Br"], "otherFamily", "vinyl bromination"),
    "br2_add": (["[C:1]=[C:2]>>Br[C:1][C:2]Br"], "otherFamily", "Br₂ addition"),
    "hbr_add": (["[C:1]=[C:2]>>[C:1][C:2]Br"], "otherFamily", "HBr addition"),
    "diol_from_epoxide": (["[C:1]1-[O:2]-[C:3]1>>[C:1](-[O:2])-[C:3]O"], "overReaction", "acid and water"),
    "acid_opening": (["[C:1]1-[O:2]-[C:3]1>>[C:1](-[O:2])-[C:3]OC"], "otherRegio", "acid"),
    "dehydration": (["[C;!H0:1]-[C:2]-[OH]>>[C:1]=[C:2]"], "otherFamily", "dehydration"),
    "phenol_from_diazonium": (["[c:1][N+]#N>>[c:1]O"], "otherFamily", "warm water"),
    "chloro_from_diazonium": (["[c:1][N+]#N>>[c:1]Cl"], "otherFamily", "CuCl"),
    "nitrile_from_diazonium": (["[c:1][N+]#N>>[c:1]C#N"], "otherFamily", "CuCN"),
    "h_from_diazonium": (["[c:1][N+]#N>>[cH:1]"], "otherFamily", "H₃PO₂"),
    "diazonium": (["[c:1][NH2]>>[c:1][N+]#N"], "stopsEarly", "NaNO₂ and HCl"),
    "bromo_aniline": (["[c:1][NH2]>>[c:1]Br"], "overReaction", "a Sandmeyer step with CuBr"),
    "chloro_aniline": (["[c:1][NH2]>>[c:1]Cl"], "overReaction", "a Sandmeyer step with CuCl"),
    "phenol_aniline": (["[c:1][NH2]>>[c:1]O"], "overReaction", "warming the salt in water"),
    "decarb_ketone": (["[C:1](=O)-[CH2,CH1:2]-[C:3](=O)-O-[#6:4]>>[C:1](=O)-[C:2].[#6:4]O"], "overReaction", "hydrolysis and heat"),
    "aldol_direct": (["[C:1]=[C:2]-[C:3]=[O:4].[CX4;!H0:5]-[C:6]=[O:7]>>[C:1]=[C:2]-[C:3](-[O:4])-[C:5]-[C:6]=[O:7]"], "otherRegio", "direct addition to the C=O"),
    "aldol_add": (["[CX3H1:1]=[O:2].[CX4;!H0:3]-[CX3:4]=[O:5]>>[C:1](-[O:2])-[C:3]-[C:4]=[O:5]"], "stopsEarly", "no heat"),
    "aldol_cond": (["[CX3H1:1]=[O:2].[CX4;H2,H3:3]-[CX3:4]=[O:5]>>[C:1]=[C:3]-[C:4]=[O:5]"], "overReaction", "heat"),
    "ketone_alcohol": (["[CX3;$(C([#6])[#6]),$([CH1][#6]),$([CH2]):1]=[O:2]>>[C:1][O:2]"], "otherFamily", "NaBH₄"),
    "cyanohydrin_any": (["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O:2]>>[C:1](-[O:2])C#N"], "otherFamily", "NaCN"),
    "carbonyl_methyl": (["[CX3;$(C([#6])[#6]),$([CH1][#6]):1]=[O:2]>>[C:1](-[O:2])C"], "otherFamily", "a Grignard"),
    "ether_any": (["[#6:1]-[O:2]-[#6:3]>>[#6:1]Br.[O:2]-[#6:3]"], "otherRegio", "the other C–O bond"),
    "alpha_dibromo": (["[CX4;H2,H3:1]-[CX3:2]=[O:3]>>Br[C:1](Br)-[C:2]=[O:3]"], "overReaction", "base, which keeps adding Br"),
    "alpha_both_sides": (["[CX4;!H0:1]-[CX3:2](=[O:3])-[CX4;!H0:4]>>Br[C:1]-[C:2](=[O:3])-[C:4]Br"], "overReaction", "a second equivalent of Br₂"),
    "haloform": (["[CH3]-[C:1](=[O:2])-[#6:3]>>[O-]-[C:1](=[O:2])-[#6:3]"], "otherFamily", "the haloform reaction in base"),
    "ether_both": (["[#6;!c:1]-[O]-[#6;!c:3]>>[#6:1]Br.[#6:3]Br"], "overReaction", "excess HBr"),
    "ether_e1": (["[CX4H0:1](-[CH3:4])(-[#6:5])(-[#6:6])-[O:2]-[#6:3]>>[C:1](=[C:4])(-[#6:5])-[#6:6].[O:2]-[#6:3]"], "otherFamily", "E1"),
    "alcohol_from_halide": (["[CX4:1]-[Br,I]>>[C:1]O"], "otherFamily", "water"),
    "ether_from_halide": (["[CX4:1]-[Br,I]>>[C:1]OC"], "otherFamily", "Sₙ2 with methoxide"),
    "alcohol_bromide": (["[CX4:1]-[OH]>>[C:1]Br"], "otherFamily", "HBr"),
    "acid_chloride": (["[C:1](=[O:2])[OH]>>[C:1](=[O:2])Cl"], "otherFamily", "SOCl₂"),
    "methyl_ester": (["[C:1](=[O:2])[OH]>>[C:1](=[O:2])OC"], "otherFamily", "Fischer esterification"),
}

# Template pieces used more than once
EAS_BR = "[cH:1]>>[c:1]Br"
EAS_NO2 = "[cH:1]>>[c:1][N+](=O)[O-]"
EAS_AC = "[cH:1]>>[c:1]C(C)=O"
DA = gsr.TEMPLATES["diels_alder"]


def ring_ok_for_fc(sub: Chem.Mol) -> bool:
    k = eas_class(sub)
    if k is None:
        return False
    if k[0] == "meta":
        return False
    return not sub.HasSubstructMatch(Chem.MolFromSmarts("c[NX3]"))


def no_aniline(sub: Chem.Mol) -> bool:
    return not sub.HasSubstructMatch(Chem.MolFromSmarts("c[NX3]")) and not sub.HasSubstructMatch(Chem.MolFromSmarts("c[OH]"))


def row_first(row):
    return row["reactants"][0], None


def row_pair(row):
    return row["reactants"][0], row["reactants"][1]


def row_self(row):
    return row["reactants"][0], row["reactants"][0]


def nbs_gate(sub: Chem.Mol) -> bool:
    """Only alkenes whose allylic radical gives one product, so no hidden second answer."""
    outs = run_one("[C:1]=[C:2]-[CX4;!H0:3]>>[C:1]=[C:2]-[C:3]Br", sub, None, "first") + run_one("[C:1]=[C:2]-[CX4;!H0:3]>>Br[C:1]-[C:2]=[C:3]", sub, None, "first")
    return len(by_constitution(outs)) == 1


FAMILIES: list[Fam] = [
    # ---------------- Unit 0: Orgo I review, the sandbox's templates ----------------
    Fam(
        "sandbox:hx", "u0", "HBr addition", ["HBr"], [gsr.TEMPLATES["hx"]],
        [("propene", "C=CC"), ("2-methylpropene", "C=C(C)C"), ("1-butene", "C=CCC"), ("1-methylcyclohexene", "CC1=CCCCC1"), ("methylenecyclohexane", "C=C1CCCCC1"), ("2-methyl-2-butene", "CC=C(C)C"), ("cyclohexene", "C1=CCCCC1"), ("1-hexene", "C=CCCCC"), ("styrene", "C=Cc1ccccc1"), ("1-methylcyclopentene", "CC1=CCCC1")],
        "H adds to the end of the C=C with more H. Br goes to the carbon with more carbons, where the cation is more stable.",
        regio=markovnikov, partner=("HBr", "Br"), foils=["br2_add"], pin_sandbox=("propene", "hbr"),
    ),
    Fam(
        "sandbox:hydration", "u0", "Acid hydration", ["H₂O, H₂SO₄"], [gsr.TEMPLATES["hydration"]],
        [("propene", "C=CC"), ("2-methylpropene", "C=C(C)C"), ("1-methylcyclohexene", "CC1=CCCCC1"), ("methylenecyclohexane", "C=C1CCCCC1"), ("2-methyl-2-butene", "CC=C(C)C"), ("cyclohexene", "C1=CCCCC1"), ("1-butene", "C=CCC"), ("1-methylcyclopentene", "CC1=CCCC1"), ("2-methyl-1-butene", "C=C(C)CC")],
        "H adds to the end of the C=C with more H. OH goes to the carbon with more carbons.",
        regio=markovnikov, partner=("water", "O"), foils=["hbr_add", "br2_add"], pin_sandbox=("propene", "acid-water"),
    ),
    Fam(
        "sandbox:x2", "u0", "Br₂ addition", ["Br₂, CH₂Cl₂"], [gsr.TEMPLATES["x2"]],
        [("cyclohexene", "C1=CCCCC1"), ("cyclopentene", "C1=CCCC1"), ("1-methylcyclohexene", "CC1=CCCCC1"), ("propene", "C=CC"), ("2-methylpropene", "C=C(C)C"), ("styrene", "C=Cc1ccccc1"), ("1-hexene", "C=CCCCC"), ("cycloheptene", "C1=CCCCCC1"), ("methylenecyclohexane", "C=C1CCCCC1")],
        "Br₂ adds one Br to each carbon of the C=C, from opposite faces.",
        face=anti_br2, face_needs_partner=True, partner=("Br₂", "BrBr"), foils=["hbr_add"], pin_sandbox=("cyclohexene", "bromine"),
    ),
    Fam(
        "sandbox:sn2", "u0", "Sₙ2", ["NaCN, DMSO"], [gsr.TEMPLATES["sn2"]],
        [("bromomethane", "CBr"), ("bromoethane", "CCBr"), ("1-bromopropane", "CCCBr"), ("1-bromobutane", "CCCCBr"), ("(R)-2-bromobutane", "C[C@@H](Br)CC"), ("(S)-2-bromobutane", "C[C@H](Br)CC"), ("(R)-2-bromopentane", "CCC[C@@H](C)Br"), ("benzyl bromide", "BrCc1ccccc1"), ("1-bromo-2-methylpropane", "CC(C)CBr"), ("(S)-2-bromopentane", "CCC[C@H](C)Br")],
        "Cyanide hits the carbon from the back as bromide leaves, in one step. A stereocenter turns inside out.",
        partner=("cyanide", "[C-]#N"), foils=["alcohol_from_halide", "ether_from_halide"], pin_sandbox=("2-bromobutane", "cyanide"),
    ),
    Fam(
        "sandbox:e2", "u0", "E2", ["NaOCH₃, heat"], [gsr.TEMPLATES["e2"]],
        [("2-bromopropane", "CC(C)Br"), ("tert-butyl bromide", "CC(C)(C)Br"), ("2-bromo-2-methylbutane", "CCC(C)(C)Br"), ("bromocyclohexane", "BrC1CCCCC1"), ("1-bromo-1-methylcyclohexane", "CC1(Br)CCCCC1"), ("3-bromo-3-methylpentane", "CCC(C)(Br)CC"), ("bromocyclopentane", "BrC1CCCC1"), ("2-bromobutane", "CCC(C)Br"), ("1-bromo-1-methylcyclopentane", "CC1(Br)CCCC1")],
        "The base pulls off an H next door as bromide leaves. The more substituted C=C is the main product.",
        regio=zaitsev, partner=("methoxide", "C[O-]"), foils=["ether_from_halide", "alcohol_from_halide"], pin_sandbox=("tert-butyl-bromide", "methoxide"),
    ),
    # ---------------- Unit 1: dienes ----------------
    Fam(
        "diene-1-4-addition", "u1", "HBr + diene, warm", ["HBr, 40 °C"],
        ["[C:1]=[C:2]-[C:3]=[C:4]>>[C:1]-[C:2]=[C:3]-[C:4]Br", "[C:1]=[C:2]-[C:3]=[C:4]>>[C:1]-[C:2](Br)-[C:3]=[C:4]"],
        [("1,3-butadiene", "C=CC=C"), ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C"), ("1,3-cyclohexadiene", "C1=CC=CCC1"), ("2,4-hexadiene", "CC=CC=CC"), ("1,3-cyclopentadiene", "C1=CC=CC1"), ("1,3-pentadiene", "C=CC=CC"), ("1,3-cycloheptadiene", "C1=CC=CCCC1")],
        "H⁺ adds to one end of the diene. Br⁻ then caps the allylic cation. Warm, the more stable alkene wins.",
        regio=diene_rule, all_templates=True, foils=["dibromide_diene"], pin=row_first,
    ),
    Fam(
        "diels-alder", "u1", "Diels–Alder", ["heat"], [DA],
        [
            ("1,3-butadiene", "C=CC=C", "acrolein", "C=CC=O"),
            ("1,3-butadiene", "C=CC=C", "methyl acrylate", "C=CC(=O)OC"),
            ("1,3-butadiene", "C=CC=C", "acrylonitrile", "C=CC#N"),
            ("1,3-butadiene", "C=CC=C", "dimethyl maleate", "COC(=O)/C=C\\C(=O)OC"),
            ("1,3-butadiene", "C=CC=C", "dimethyl fumarate", "COC(=O)/C=C/C(=O)OC"),
            ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C", "acrolein", "C=CC=O"),
            ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C", "dimethyl maleate", "COC(=O)/C=C\\C(=O)OC"),
            ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C", "methyl acrylate", "C=CC(=O)OC"),
            ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C", "dimethyl fumarate", "COC(=O)/C=C/C(=O)OC"),
            ("1,3-butadiene", "C=CC=C", "methyl vinyl ketone", "C=CC(C)=O"),
            ("2,3-dimethyl-1,3-butadiene", "C=C(C)C(C)=C", "acrylonitrile", "C=CC#N"),
        ],
        "The diene's two ends bond to the two carbons of the C=C in one step. A new six-membered ring forms.",
        face=syn_diels_alder, face_needs_partner=True, foils=[], pin=row_pair,
    ),
    Fam(
        "nbs-allylic", "u1", "NBS allylic bromination", ["NBS, hν, CCl₄"],
        ["[C:1]=[C:2]-[CX4;!H0:3]>>[C:1]=[C:2]-[C:3]Br"],
        [("cyclohexene", "C1=CCCCC1"), ("cyclopentene", "C1=CCCC1"), ("propene", "C=CC"), ("2-methylpropene", "C=C(C)C"), ("cycloheptene", "C1=CCCCCC1"), ("4,4-dimethylcyclohexene", "CC1(C)CC=CCC1"), ("cyclooctene", "C1=CCCCCCC1")],
        "NBS swaps one allylic H for Br, by a radical chain. The C=C stays.",
        foils=["br2_add", "hbr_add"], pin=row_first, pool_gate=nbs_gate,
    ),
    # ---------------- Unit 3: EAS ----------------
    Fam(
        "eas-bromination", "u3", "Bromination", ["Br₂, FeBr₃"], [EAS_BR],
        [("benzene", "c1ccccc1"), ("toluene", "Cc1ccccc1"), ("anisole", "COc1ccccc1"), ("nitrobenzene", "O=[N+]([O-])c1ccccc1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetophenone", "CC(=O)c1ccccc1"), ("chlorobenzene", "Clc1ccccc1"), ("ethylbenzene", "CCc1ccccc1"), ("benzonitrile", "N#Cc1ccccc1"), ("methyl benzoate", "COC(=O)c1ccccc1"), ("tert-butylbenzene", "CC(C)(C)c1ccccc1"), ("(trifluoromethyl)benzene", "FC(F)(F)c1ccccc1")],
        "Br⁺ from Br₂ and FeBr₃ swaps for a ring H. The group already on the ring picks where it goes.",
        regio=eas_rule, foils=[], pin=row_first, pool_gate=no_aniline,
    ),
    Fam(
        "nitration", "u3", "Nitration", ["HNO₃, H₂SO₄"], [EAS_NO2],
        [("benzene", "c1ccccc1"), ("toluene", "Cc1ccccc1"), ("anisole", "COc1ccccc1"), ("bromobenzene", "Brc1ccccc1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetophenone", "CC(=O)c1ccccc1"), ("chlorobenzene", "Clc1ccccc1"), ("ethylbenzene", "CCc1ccccc1"), ("benzonitrile", "N#Cc1ccccc1"), ("methyl benzoate", "COC(=O)c1ccccc1"), ("benzoic acid", "O=C(O)c1ccccc1"), ("(trifluoromethyl)benzene", "FC(F)(F)c1ccccc1")],
        "NO₂⁺ from the two acids swaps for a ring H. The group already on the ring picks where it goes.",
        regio=eas_rule, charged_ok=True, foils=[], pin=row_first, pool_gate=no_aniline,
    ),
    Fam(
        "friedel-crafts-acylation", "u3", "Friedel–Crafts acylation", ["CH₃COCl, AlCl₃"], [EAS_AC],
        [("benzene", "c1ccccc1"), ("toluene", "Cc1ccccc1"), ("anisole", "COc1ccccc1"), ("bromobenzene", "Brc1ccccc1"), ("chlorobenzene", "Clc1ccccc1"), ("ethylbenzene", "CCc1ccccc1"), ("tert-butylbenzene", "CC(C)(C)c1ccccc1"), ("isopropylbenzene", "CC(C)c1ccccc1"), ("fluorobenzene", "Fc1ccccc1"), ("propylbenzene", "CCCc1ccccc1")],
        "The acylium ion from CH₃COCl and AlCl₃ swaps for a ring H. The group already on the ring picks where it goes.",
        regio=eas_rule, foils=[], pin=row_first, pool_gate=ring_ok_for_fc,
    ),
    # ---------------- Unit 5: alcohols, ethers, epoxides ----------------
    Fam(
        "alcohol-to-halide", "u5", "Alcohol + HBr", ["HBr"], ["[CX4:1]-[OH]>>[C:1]Br"],
        [("tert-butanol", "CC(C)(C)O"), ("2-methyl-2-butanol", "CCC(C)(C)O"), ("1-methylcyclohexanol", "CC1(O)CCCCC1"), ("1-butanol", "CCCCO"), ("1-propanol", "CCCO"), ("cyclohexanol", "OC1CCCCC1"), ("2-phenyl-2-propanol", "CC(C)(O)c1ccccc1"), ("3-methyl-3-pentanol", "CCC(C)(O)CC"), ("1-pentanol", "CCCCCO"), ("1-methylcyclopentanol", "CC1(O)CCCC1")],
        "Acid turns OH into water, a good leaving group. Br⁻ then takes its place.",
        foils=["dehydration"], pin=row_first, tier=2,
    ),
    Fam(
        "alcohol-pbr3", "u5", "Alcohol + PBr₃", ["PBr₃"], ["[CX4;H1,H2;@:1]-[OH]>>[C@@:1]Br"],
        [("1-butanol", "CCCCO"), ("1-propanol", "CCCO"), ("(R)-2-butanol", "C[C@@H](O)CC"), ("(S)-2-butanol", "C[C@H](O)CC"), ("(R)-2-pentanol", "CCC[C@@H](C)O"), ("cyclohexanol", "OC1CCCCC1"), ("2-methyl-1-propanol", "CC(C)CO"), ("1-pentanol", "CCCCCO"), ("(S)-1-phenylethanol", "C[C@H](O)c1ccccc1"), ("cyclopentylmethanol", "OCC1CCCC1"), ("(S)-2-pentanol", "CCC[C@H](C)O")],
        "PBr₃ makes the OH a good leaving group. Br⁻ attacks from the back, so a stereocenter turns inside out.",
        foils=["dehydration", "pcc"], pin=row_first, tier=2,
    ),
    Fam(
        "alcohol-dehydration", "u5", "Acid dehydration", ["H₂SO₄, heat"], ["[C;!H0:1]-[C:2]-[OH]>>[C:1]=[C:2]"],
        [("tert-butanol", "CC(C)(C)O"), ("2-methyl-2-butanol", "CCC(C)(C)O"), ("1-methylcyclohexanol", "CC1(O)CCCCC1"), ("cyclohexanol", "OC1CCCCC1"), ("3-methyl-3-pentanol", "CCC(C)(O)CC"), ("2-phenyl-2-propanol", "CC(C)(O)c1ccccc1"), ("1-phenylethanol", "CC(O)c1ccccc1"), ("cyclopentanol", "OC1CCCC1"), ("2-butanol", "CCC(C)O"), ("1-methylcyclopentanol", "CC1(O)CCCC1"), ("2-methyl-2-pentanol", "CCCC(C)(C)O")],
        "Acid turns OH into water, which leaves. Losing an H next door makes the C=C. The more substituted C=C wins.",
        regio=zaitsev, foils=["alcohol_bromide"], pin=row_first, tier=2,
    ),
    Fam(
        "pcc-oxidation", "u5", "PCC oxidation", ["PCC, CH₂Cl₂"], ["[CX4;H1,H2:1]-[OH:2]>>[C:1]=[O:2]"],
        [("1-butanol", "CCCCO"), ("1-propanol", "CCCO"), ("benzyl alcohol", "OCc1ccccc1"), ("cyclohexanol", "OC1CCCCC1"), ("2-butanol", "CCC(C)O"), ("2-propanol", "CC(C)O"), ("1-pentanol", "CCCCCO"), ("cyclopentanol", "OC1CCCC1"), ("2-phenylethanol", "OCCc1ccccc1"), ("1-phenylethanol", "CC(O)c1ccccc1"), ("3-pentanol", "CCC(O)CC")],
        "PCC takes off two H, one from O and one from C. A 1° alcohol stops at the aldehyde.",
        foils=["jones", "dehydration"], pin=row_first, tier=2,
    ),
    Fam(
        "jones-oxidation", "u5", "Jones oxidation", ["H₂CrO₄ (CrO₃, H₂SO₄, H₂O)"], ["[CX4H2:1]-[OH:2]>>[C:1](=[O:2])O", "[CX4H1:1]-[OH:2]>>[C:1]=[O:2]"],
        [("benzyl alcohol", "OCc1ccccc1"), ("1-butanol", "CCCCO"), ("1-propanol", "CCCO"), ("cyclohexanol", "OC1CCCCC1"), ("2-butanol", "CCC(C)O"), ("1-pentanol", "CCCCCO"), ("2-phenylethanol", "OCCc1ccccc1"), ("cyclopentanol", "OC1CCCC1"), ("3-pentanol", "CCC(O)CC"), ("1-phenylethanol", "CC(O)c1ccccc1")],
        "Chromic acid oxidizes a 1° alcohol all the way to the acid, through the aldehyde in water. A 2° alcohol stops at the ketone.",
        foils=["pcc", "dehydration"], pin=row_first, tier=2,
    ),
    Fam(
        "ether-cleavage", "u5", "Ether + HBr", ["HBr"],
        ["[CX4H0:1](-[#6:4])(-[#6:5])(-[#6:6])-[O:2]-[#6:3]>>[C:1](-[#6:4])(-[#6:5])(-[#6:6])Br.[O:2]-[#6:3]", "[CH3:1]-[O:2]-[#6;!$([CH3]):3]>>[C:1]Br.[O:2]-[#6:3]"],
        [("tert-butyl ethyl ether", "CCOC(C)(C)C"), ("tert-butyl methyl ether", "COC(C)(C)C"), ("anisole", "COc1ccccc1"), ("methoxycyclohexane", "COC1CCCCC1"), ("1-methoxybutane", "CCCCOC"), ("tert-butyl propyl ether", "CCCOC(C)(C)C"), ("4-methylanisole", "COc1ccc(C)cc1"), ("methoxycyclopentane", "COC1CCCC1"), ("tert-butyl phenyl ether", "CC(C)(C)Oc1ccccc1")],
        "Acid puts H⁺ on the ether O. Br⁻ then breaks one C–O bond: at a 3° carbon by the cation, at a methyl from the back.",
        keep="all", foils=["ether_any", "ether_both", "ether_e1"], pin=row_first, tier=2,
    ),
    Fam(
        "epoxidation-mcpba", "u5", "mCPBA epoxidation", ["mCPBA, CH₂Cl₂"], ["[C:1]=[C:2]>>[C:1]1O[C:2]1"],
        [("cyclohexene", "C1=CCCCC1"), ("cyclopentene", "C1=CCCC1"), ("1-methylcyclohexene", "CC1=CCCCC1"), ("cis-2-butene", "C/C=C\\C"), ("trans-2-butene", "C/C=C/C"), ("styrene", "C=Cc1ccccc1"), ("1-hexene", "C=CCCCC"), ("2-methylpropene", "C=C(C)C"), ("2-methyl-2-butene", "CC=C(C)C"), ("trans-stilbene", "c1ccc(/C=C/c2ccccc2)cc1"), ("cis-2-pentene", "CC/C=C\\C"), ("cycloheptene", "C1=CCCCCC1")],
        "mCPBA hands one O to both carbons of the C=C at once, from one face. Groups cis on the alkene stay cis.",
        face=syn_from_alkene, foils=["br2_add", "diol_from_epoxide"], pin=row_first, tier=2,
    ),
    Fam(
        "epoxide-opening-base", "u5", "Epoxide + methoxide", ["1. NaOCH₃, CH₃OH", "2. H₃O⁺"], ["[C:1]1-[O:2]-[C:3]1>>[C:1](-[O:2])-[C:3]-OC"],
        [("2,2-dimethyloxirane", "CC1(C)CO1"), ("2-methyloxirane", "CC1CO1"), ("cyclohexene oxide", "C1CCC2OC2C1"), ("cyclopentene oxide", "C1CC2OC2C1"), ("2-ethyloxirane", "CCC1CO1"), ("styrene oxide", "c1ccc(C2CO2)cc1"), ("1-methylcyclohexene oxide", "CC12CCCCC1O2"), ("2-ethyl-2-methyloxirane", "CCC1(C)CO1"), ("oxirane", "C1CO1")],
        "Methoxide hits the less crowded epoxide carbon from the back. The ring opens, and acid workup gives the OH.",
        regio=None, face=anti_opening, foils=["acid_opening", "diol_from_epoxide"], pin=row_first, tier=2,
    ),
    # ---------------- Unit 7: aldehydes and ketones ----------------
    Fam(
        "grignard-addition-ketone", "u7", "Grignard addition", ["1. CH₃MgBr, THF", "2. H₃O⁺"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O:2]>>[C:1](-[O:2])C"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("butanone", "CCC(C)=O"), ("propanal", "CCC=O"), ("cyclopentanone", "O=C1CCCC1"), ("3-pentanone", "CCC(=O)CC"), ("4-methylbenzaldehyde", "Cc1ccc(C=O)cc1"), ("benzophenone", "O=C(c1ccccc1)c1ccccc1")],
        "The CH₃ of the Grignard attacks the C=O carbon. Acid workup turns O⁻ into OH.",
        pin=row_first, foils=["ketone_alcohol"],
    ),
    Fam(
        "cyanohydrin", "u7", "Cyanohydrin", ["NaCN, HCl"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O:2]>>[C:1](-[O:2])C#N"],
        [("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("cyclohexanone", "O=C1CCCCC1"), ("propanal", "CCC=O"), ("acetaldehyde", "CC=O"), ("butanone", "CCC(C)=O"), ("cyclopentanone", "O=C1CCCC1"), ("4-methylbenzaldehyde", "Cc1ccc(C=O)cc1"), ("3-pentanone", "CCC(=O)CC")],
        "Cyanide attacks the C=O carbon. The O⁻ then picks up H⁺.",
        pin=row_first, foils=["ketone_alcohol"],
    ),
    Fam(
        "acetylide-addition", "u7", "Acetylide addition", ["1. CH₃C≡C⁻ Na⁺", "2. H₃O⁺"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O:2]>>[C:1](-[O:2])C#CC"],
        [("benzaldehyde", "O=Cc1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("acetone", "CC(C)=O"), ("propanal", "CCC=O"), ("cyclopentanone", "O=C1CCCC1"), ("acetophenone", "CC(=O)c1ccccc1"), ("butanone", "CCC(C)=O"), ("acetaldehyde", "CC=O")],
        "The acetylide carbon attacks the C=O carbon. Acid workup gives the OH.",
        pin=row_first, foils=["ketone_alcohol"],
    ),
    Fam(
        "wittig-olefination", "u7", "Wittig", ["Ph₃P=CH₂"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O]>>[C:1]=C"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("cyclopentanone", "O=C1CCCC1"), ("butanone", "CCC(C)=O"), ("3-pentanone", "CCC(=O)CC"), ("propanal", "CCC=O"), ("benzophenone", "O=C(c1ccccc1)c1ccccc1")],
        "The ylide carbon swaps in for the O. The C=O becomes a C=C, and Ph₃P=O leaves.",
        pin=row_first, foils=["ketone_alcohol", "carbonyl_methyl"],
    ),
    Fam(
        "imine-formation", "u7", "Imine", ["CH₃NH₂, H⁺ (cat.)"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O]>>[C:1]=NC"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("cyclopentanone", "O=C1CCCC1"), ("propanal", "CCC=O"), ("butanone", "CCC(C)=O"), ("3-pentanone", "CCC(=O)CC")],
        "The amine N attacks the C=O carbon. Water leaves, and C=N forms.",
        pin=row_first, foils=["ketone_alcohol"],
    ),
    Fam(
        "acetal-protection", "u7", "Acetal", ["HOCH₂CH₂OH, H⁺ (cat.)"], ["[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O]>>[C:1]1OCCO1"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("cyclopentanone", "O=C1CCCC1"), ("butanone", "CCC(C)=O"), ("propanal", "CCC=O"), ("3-pentanone", "CCC(=O)CC")],
        "Both OH groups of the diol add to the C=O carbon. Water leaves, and a five-membered ring forms.",
        pin=row_first, foils=["ketone_alcohol"],
    ),
    Fam(
        "nabh4-reduction", "u7", "NaBH₄ reduction", ["1. NaBH₄, CH₃OH", "2. H₃O⁺"], ["[CX3;!$(C-[O,N,Cl]):1]=[O:2]>>[C:1]-[O:2]"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzaldehyde", "O=Cc1ccccc1"), ("acetone", "CC(C)=O"), ("butanone", "CCC(C)=O"), ("propanal", "CCC=O"), ("cyclopentanone", "O=C1CCCC1"), ("3-pentanone", "CCC(=O)CC"), ("benzophenone", "O=C(c1ccccc1)c1ccccc1"), ("4-methylbenzaldehyde", "Cc1ccc(C=O)cc1")],
        "Hydride attacks the C=O carbon. Workup turns O⁻ into OH.",
        pin=row_first, foils=["carbonyl_methyl"], tier=2,
    ),
    Fam(
        "lialh4-reduction", "u7", "LiAlH₄ reduction", ["1. LiAlH₄, ether", "2. H₃O⁺"],
        ["[C:1](=O)-[OX2]-[#6:9]>>[C:1]O.[#6:9]O", "[C:1](=O)[OH]>>[C:1]O", "[CX3;$([CX3]([#6])[#6]),$([CX3H1][#6]),$([CX3H2]):1]=[O:2]>>[C:1]-[O:2]"],
        [("methyl benzoate", "COC(=O)c1ccccc1"), ("ethyl acetate", "CCOC(C)=O"), ("benzoic acid", "O=C(O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("methyl propanoate", "CCC(=O)OC"), ("butanoic acid", "CCCC(=O)O"), ("acetophenone", "CC(=O)c1ccccc1"), ("ethyl benzoate", "CCOC(=O)c1ccccc1"), ("propanal", "CCC=O")],
        "Hydride attacks the C=O carbon. An ester or acid takes a second hydride, so it ends as a 1° alcohol.",
        pin=row_first, foils=["dibal", "ester_hydrolysis", "grignard_ester", "acid_chloride", "methyl_ester"], tier=2,
    ),
    Fam(
        "clemmensen", "u7", "Clemmensen", ["Zn(Hg), HCl, heat"], ["[CX3;$(C([#6])[#6]),$([CH1][#6]):1]=O>>[CH2:1]"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("propiophenone", "CCC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzophenone", "O=C(c1ccccc1)c1ccccc1"), ("butyrophenone", "CCCC(=O)c1ccccc1"), ("4-methylacetophenone", "CC(=O)c1ccc(C)cc1"), ("cyclopentanone", "O=C1CCCC1"), ("3-pentanone", "CCC(=O)CC")],
        "In hot acid with zinc, the C=O loses its O. The carbon ends as CH₂.",
        pin=row_first, foils=["ketone_alcohol", "carbonyl_methyl"], tier=2,
    ),
    Fam(
        "wolff-kishner", "u7", "Wolff–Kishner", ["1. H₂NNH₂", "2. KOH, heat"], ["[CX3;$(C([#6])[#6]),$([CH1][#6]):1]=O>>[CH2:1]"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("propiophenone", "CCC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("benzophenone", "O=C(c1ccccc1)c1ccccc1"), ("butyrophenone", "CCCC(=O)c1ccccc1"), ("4-methylacetophenone", "CC(=O)c1ccc(C)cc1"), ("cyclopentanone", "O=C1CCCC1"), ("3-pentanone", "CCC(=O)CC")],
        "Hydrazine makes a hydrazone. Hot base then drives off N₂, and the carbon ends as CH₂.",
        pin=row_first, foils=["ketone_alcohol", "carbonyl_methyl"], tier=2,
    ),
    # ---------------- Unit 8: acids and derivatives ----------------
    Fam(
        "socl2-acid-to-chloride", "u8", "SOCl₂", ["SOCl₂"], ["[C:1](=[O:2])[OH]>>[C:1](=[O:2])Cl"],
        [("benzoic acid", "O=C(O)c1ccccc1"), ("acetic acid", "CC(=O)O"), ("propanoic acid", "CCC(=O)O"), ("butanoic acid", "CCCC(=O)O"), ("cyclohexanecarboxylic acid", "O=C(O)C1CCCCC1"), ("phenylacetic acid", "O=C(O)Cc1ccccc1"), ("4-methylbenzoic acid", "Cc1ccc(C(=O)O)cc1"), ("2-methylpropanoic acid", "CC(C)C(=O)O"), ("pentanoic acid", "CCCCC(=O)O")],
        "SOCl₂ turns the OH into a leaving group. Cl⁻ swaps in at the C=O carbon.",
        pin=row_first, foils=["methyl_ester", "lah_ester:otherFamily"],
    ),
    Fam(
        "fischer-esterification", "u8", "Fischer esterification", ["H₂SO₄ (cat.), heat"], ["[C:1](=[O:2])[OH].[OX2H1:3]-[CX4:4]>>[C:1](=[O:2])[O:3][C:4]"],
        [
            ("benzoic acid", "O=C(O)c1ccccc1", "methanol", "CO"),
            ("acetic acid", "CC(=O)O", "ethanol", "CCO"),
            ("propanoic acid", "CCC(=O)O", "methanol", "CO"),
            ("acetic acid", "CC(=O)O", "1-butanol", "CCCCO"),
            ("butanoic acid", "CCCC(=O)O", "ethanol", "CCO"),
            ("benzoic acid", "O=C(O)c1ccccc1", "ethanol", "CCO"),
            ("phenylacetic acid", "O=C(O)Cc1ccccc1", "methanol", "CO"),
            ("acetic acid", "CC(=O)O", "1-propanol", "CCCO"),
            ("cyclohexanecarboxylic acid", "O=C(O)C1CCCCC1", "methanol", "CO"),
        ],
        "Acid activates the C=O. The alcohol O attacks, water leaves, and the ester forms.",
        pin=row_pair, foils=["acid_chloride", "lah_ester:otherFamily"],
    ),
    Fam(
        "acidchloride-to-amide", "u8", "Acid chloride + amine", ["2 equiv. amine"], ["[C:1](=[O:2])Cl.[NX3;!H0;!$(NC=O):3]>>[C:1](=[O:2])[N:3]"],
        [
            ("benzoyl chloride", "O=C(Cl)c1ccccc1", "methylamine", "CN"),
            ("acetyl chloride", "CC(=O)Cl", "dimethylamine", "CNC"),
            ("propanoyl chloride", "CCC(=O)Cl", "ethylamine", "CCN"),
            ("benzoyl chloride", "O=C(Cl)c1ccccc1", "aniline", "Nc1ccccc1"),
            ("acetyl chloride", "CC(=O)Cl", "methylamine", "CN"),
            ("butanoyl chloride", "CCCC(=O)Cl", "dimethylamine", "CNC"),
            ("benzoyl chloride", "O=C(Cl)c1ccccc1", "pyrrolidine", "C1CCNC1"),
            ("acetyl chloride", "CC(=O)Cl", "aniline", "Nc1ccccc1"),
            ("benzoyl chloride", "O=C(Cl)c1ccccc1", "diethylamine", "CCNCC"),
        ],
        "The amine N attacks the C=O carbon. Cl⁻ leaves, and the amide forms.",
        pin=row_pair, foils=["acid_from_chloride", "grignard_twice:otherFamily"],
    ),
    Fam(
        "ester-acidic-hydrolysis", "u8", "Ester hydrolysis", ["H₃O⁺, heat"], ["[C:1](=[O:2])-[OX2]-[#6:9]>>[C:1](=[O:2])O.[#6:9]O"],
        [("methyl benzoate", "COC(=O)c1ccccc1"), ("ethyl acetate", "CCOC(C)=O"), ("methyl propanoate", "CCC(=O)OC"), ("ethyl benzoate", "CCOC(=O)c1ccccc1"), ("butyl acetate", "CCCCOC(C)=O"), ("methyl butanoate", "CCCC(=O)OC"), ("ethyl phenylacetate", "CCOC(=O)Cc1ccccc1"), ("phenyl acetate", "CC(=O)Oc1ccccc1"), ("methyl cyclohexanecarboxylate", "COC(=O)C1CCCCC1")],
        "Water attacks the C=O carbon of the ester. The alcohol leaves, and the carboxylic acid is left.",
        pin=row_first, foils=["lah_ester:otherFamily", "dibal:otherFamily"],
    ),
    Fam(
        "gilman-to-ketone", "u8", "Gilman reagent", ["1. (CH₃)₂CuLi", "2. H₃O⁺"], ["[C:1](=[O:2])Cl>>[C:1](=[O:2])C"],
        [("benzoyl chloride", "O=C(Cl)c1ccccc1"), ("acetyl chloride", "CC(=O)Cl"), ("propanoyl chloride", "CCC(=O)Cl"), ("butanoyl chloride", "CCCC(=O)Cl"), ("cyclohexanecarbonyl chloride", "O=C(Cl)C1CCCCC1"), ("phenylacetyl chloride", "O=C(Cl)Cc1ccccc1"), ("4-methylbenzoyl chloride", "Cc1ccc(C(=O)Cl)cc1"), ("2-methylpropanoyl chloride", "CC(C)C(=O)Cl")],
        "The cuprate's CH₃ swaps in for Cl at the C=O carbon. It adds once, so the ketone is left.",
        pin=row_first, foils=["grignard_twice", "acid_from_chloride", "lah_ester"], tier=2,
    ),
    Fam(
        "dibalh-to-aldehyde", "u8", "DIBAL-H", ["1. DIBAL-H, −78 °C", "2. H₃O⁺"], ["[C:1](=[O:2])-[OX2]-[#6:9]>>[C:1]=[O:2].[#6:9]O"],
        [("methyl benzoate", "COC(=O)c1ccccc1"), ("ethyl acetate", "CCOC(C)=O"), ("methyl propanoate", "CCC(=O)OC"), ("ethyl benzoate", "CCOC(=O)c1ccccc1"), ("methyl butanoate", "CCCC(=O)OC"), ("ethyl phenylacetate", "CCOC(=O)Cc1ccccc1"), ("methyl cyclohexanecarboxylate", "COC(=O)C1CCCCC1"), ("methyl pentanoate", "CCCCC(=O)OC")],
        "One hydride adds at −78 °C, and the alkoxide leaves on workup. The aldehyde is left.",
        pin=row_first, foils=["lah_ester", "ester_hydrolysis"], tier=2,
    ),
    Fam(
        "nitrile-formation", "u8", "Amide to nitrile", ["SOCl₂, heat"], ["[C:1](=O)[NH2:2]>>[C:1]#[N:2]"],
        [("benzamide", "NC(=O)c1ccccc1"), ("acetamide", "CC(N)=O"), ("propanamide", "CCC(N)=O"), ("butanamide", "CCCC(N)=O"), ("phenylacetamide", "NC(=O)Cc1ccccc1"), ("cyclohexanecarboxamide", "NC(=O)C1CCCCC1"), ("4-methylbenzamide", "Cc1ccc(C(N)=O)cc1"), ("2-methylpropanamide", "CC(C)C(N)=O")],
        "SOCl₂ pulls water out of the NH₂ amide. The C=O and N become a C≡N.",
        pin=row_first, foils=["amine_from_amide", "acid_from_amide"], tier=2,
    ),
    Fam(
        "nitrile-basic-hydrolysis", "u8", "Nitrile hydrolysis", ["NaOH, H₂O, heat"], ["[C:1]#[N]>>[C:1](=O)[O-]"],
        [("benzonitrile", "N#Cc1ccccc1"), ("acetonitrile", "CC#N"), ("propanenitrile", "CCC#N"), ("butanenitrile", "CCCC#N"), ("phenylacetonitrile", "N#CCc1ccccc1"), ("cyclohexanecarbonitrile", "N#CC1CCCCC1"), ("4-methylbenzonitrile", "Cc1ccc(C#N)cc1"), ("2-methylpropanenitrile", "CC(C)C#N")],
        "Hydroxide adds to the C≡N carbon twice. NH₃ leaves, and in base the acid sits as its carboxylate.",
        charged_ok=True, pin=row_first, foils=["amide_from_nitrile", "amine_from_nitrile", "aldehyde_from_nitrile"], tier=2,
    ),
    Fam(
        "nitrile-reduction", "u8", "Nitrile reduction", ["1. LiAlH₄", "2. H₃O⁺"], ["[C:1]#[N:2]>>[C:1][N:2]"],
        [("benzonitrile", "N#Cc1ccccc1"), ("acetonitrile", "CC#N"), ("propanenitrile", "CCC#N"), ("butanenitrile", "CCCC#N"), ("phenylacetonitrile", "N#CCc1ccccc1"), ("cyclohexanecarbonitrile", "N#CC1CCCCC1"), ("4-methylbenzonitrile", "Cc1ccc(C#N)cc1"), ("2-methylpropanenitrile", "CC(C)C#N")],
        "Hydride adds to the C≡N carbon twice. Workup gives the CH₂NH₂ amine.",
        pin=row_first, foils=["aldehyde_from_nitrile", "acid_from_nitrile", "amide_from_nitrile"], tier=2,
    ),
    # ---------------- Unit 9: enolates ----------------
    Fam(
        "alpha-halogenation", "u9", "α-bromination", ["Br₂, CH₃CO₂H"], ["[CX4;!H0:1]-[CX3:2]=[O:3]>>Br[C:1]-[C:2]=[O:3]"],
        [("acetophenone", "CC(=O)c1ccccc1"), ("cyclohexanone", "O=C1CCCCC1"), ("acetone", "CC(C)=O"), ("cyclopentanone", "O=C1CCCC1"), ("3-pentanone", "CCC(=O)CC"), ("propiophenone", "CCC(=O)c1ccccc1"), ("4-methylacetophenone", "CC(=O)c1ccc(C)cc1"), ("pinacolone", "CC(=O)C(C)(C)C"), ("cycloheptanone", "O=C1CCCCCC1")],
        "Acid makes the enol. Its C=C attacks Br₂, so one Br lands on the α carbon.",
        pin=row_first, foils=["alpha_dibromo", "alpha_both_sides", "haloform", "ketone_alcohol"], tier=3,
    ),
    Fam(
        "aldol-addition", "u9", "Aldol addition", ["NaOH, H₂O, 5 °C"], ["[CX3H1:1]=[O:2].[CX4;!H0:3]-[CX3:4]=[O:5]>>[C:1](-[O:2])-[C:3]-[C:4]=[O:5]"],
        [
            ("acetaldehyde", "CC=O", "acetaldehyde", "CC=O"),
            ("propanal", "CCC=O", "propanal", "CCC=O"),
            ("butanal", "CCCC=O", "butanal", "CCCC=O"),
            ("benzaldehyde", "O=Cc1ccccc1", "acetone", "CC(C)=O"),
            ("benzaldehyde", "O=Cc1ccccc1", "acetophenone", "CC(=O)c1ccccc1"),
            ("4-methylbenzaldehyde", "Cc1ccc(C=O)cc1", "acetone", "CC(C)=O"),
            ("benzaldehyde", "O=Cc1ccccc1", "cyclohexanone", "O=C1CCCCC1"),
            ("phenylacetaldehyde", "O=CCc1ccccc1", "phenylacetaldehyde", "O=CCc1ccccc1"),
            ("pentanal", "CCCCC=O", "pentanal", "CCCCC=O"),
        ],
        "Base makes the enolate. Its α carbon attacks the aldehyde C=O, giving a β-hydroxy carbonyl.",
        stereo="flat", pin=row_self, foils=["aldol_cond"], tier=3,
    ),
    Fam(
        "aldol-condensation", "u9", "Aldol condensation", ["NaOH, H₂O, heat"], ["[CX3H1:1]=[O:2].[CX4;H2,H3:3]-[CX3:4]=[O:5]>>[C:1]=[C:3]-[C:4]=[O:5]"],
        [
            ("acetaldehyde", "CC=O", "acetaldehyde", "CC=O"),
            ("propanal", "CCC=O", "propanal", "CCC=O"),
            ("butanal", "CCCC=O", "butanal", "CCCC=O"),
            ("benzaldehyde", "O=Cc1ccccc1", "acetone", "CC(C)=O"),
            ("benzaldehyde", "O=Cc1ccccc1", "acetophenone", "CC(=O)c1ccccc1"),
            ("4-methylbenzaldehyde", "Cc1ccc(C=O)cc1", "acetophenone", "CC(=O)c1ccccc1"),
            ("benzaldehyde", "O=Cc1ccccc1", "cyclohexanone", "O=C1CCCCC1"),
            ("pentanal", "CCCCC=O", "pentanal", "CCCCC=O"),
            ("4-methoxybenzaldehyde", "COc1ccc(C=O)cc1", "acetone", "CC(C)=O"),
        ],
        "The aldol forms first. Heat then loses water, giving the C=C next to the C=O.",
        stereo="flat", pin=row_self, foils=["aldol_add"], tier=3,
    ),
    Fam(
        "claisen-condensation", "u9", "Claisen condensation", ["1. NaOCH₂CH₃, EtOH", "2. H₃O⁺"],
        ["[C:6](=[O:7])(-[O:8]-[CX4:9])-[#6:10].[CX4;H2,H3:1]-[C:2](=[O:3])-[O:4]-[CX4:5]>>[#6:10]-[C:6](=[O:7])-[C:1]-[C:2](=[O:3])-[O:4]-[C:5].[O:8]-[C:9]"],
        [
            ("ethyl acetate", "CCOC(C)=O", "ethyl acetate", "CCOC(C)=O"),
            ("ethyl propanoate", "CCOC(=O)CC", "ethyl propanoate", "CCOC(=O)CC"),
            ("ethyl butanoate", "CCCC(=O)OCC", "ethyl butanoate", "CCCC(=O)OCC"),
            ("ethyl benzoate", "CCOC(=O)c1ccccc1", "ethyl acetate", "CCOC(C)=O"),
            ("ethyl phenylacetate", "CCOC(=O)Cc1ccccc1", "ethyl phenylacetate", "CCOC(=O)Cc1ccccc1"),
            ("ethyl benzoate", "CCOC(=O)c1ccccc1", "ethyl propanoate", "CCOC(=O)CC"),
            ("ethyl pentanoate", "CCCCC(=O)OCC", "ethyl pentanoate", "CCCCC(=O)OCC"),
        ],
        "Ethoxide makes the ester enolate. It attacks a second ester's C=O, and ethoxide leaves. A β-keto ester forms.",
        stereo="flat", pin=row_self, foils=["decarb_ketone", "ester_hydrolysis"], tier=3,
    ),
    Fam(
        "michael-addition", "u9", "Michael addition", ["NaOH (cat.)"],
        ["[C:1]=[C:2]-[C:3]=[O:4].[CX4;!H0:5]-[C:6]=[O:7]>>[C:1](-[C:5]-[C:6]=[O:7])-[C:2]-[C:3]=[O:4]", "[C:1]=[C:2]-[C:3]#[N:4].[CX4;!H0:5]-[C:6]=[O:7]>>[C:1](-[C:5]-[C:6]=[O:7])-[C:2]-[C:3]#[N:4]"],
        [
            ("methyl vinyl ketone", "C=CC(C)=O", "acetone", "CC(C)=O"),
            ("methyl vinyl ketone", "C=CC(C)=O", "diethyl malonate", "CCOC(=O)CC(=O)OCC"),
            ("methyl acrylate", "C=CC(=O)OC", "diethyl malonate", "CCOC(=O)CC(=O)OCC"),
            ("acrylonitrile", "C=CC#N", "diethyl malonate", "CCOC(=O)CC(=O)OCC"),
            ("methyl vinyl ketone", "C=CC(C)=O", "ethyl acetoacetate", "CCOC(=O)CC(C)=O"),
            ("methyl acrylate", "C=CC(=O)OC", "ethyl acetoacetate", "CCOC(=O)CC(C)=O"),
            ("methyl vinyl ketone", "C=CC(C)=O", "cyclohexanone", "O=C1CCCCC1"),
            ("acrylonitrile", "C=CC#N", "ethyl acetoacetate", "CCOC(=O)CC(C)=O"),
            ("methyl vinyl ketone", "C=CC(C)=O", "2,4-pentanedione", "CC(=O)CC(C)=O"),
        ],
        "The enolate adds to the end carbon of the C=C next to the C=O. That end carbon is the β carbon.",
        stereo="flat", regio=most_acidic_donor, pin=row_pair, foils=["aldol_direct"], tier=3,
    ),
    Fam(
        "malonic-ester-synthesis", "u9", "Malonic ester synthesis", ["1. NaOCH₂CH₃", "2. alkyl halide", "3. H₃O⁺, heat"], ["[CX4;H3,H2:1]-[Br,I]>>[C:1]CC(=O)O"],
        [("methyl iodide", "CI"), ("bromoethane", "CCBr"), ("1-bromopropane", "CCCBr"), ("1-bromobutane", "CCCCBr"), ("benzyl bromide", "BrCc1ccccc1"), ("allyl bromide", "C=CCBr"), ("1-bromo-2-methylpropane", "CC(C)CBr"), ("(bromomethyl)cyclohexane", "BrCC1CCCCC1"), ("1-bromo-3-methylbutane", "CC(C)CCBr")],
        "The malonate enolate swaps in for the halide. Acid and heat then cut off one CO₂H, leaving R–CH₂–CO₂H.",
        partner=("diethyl malonate", "CCOC(=O)CC(=O)OCC"), draw_partner=True, stereo="flat", foils=["malonic_no_co2", "alkyl_on_alpha_twice"], tier=3,
        pin=lambda row: ("CI", None),
    ),
    # ---------------- Unit 10: amines ----------------
    Fam(
        "diazonium-formation", "u10", "Diazonium salt", ["NaNO₂, HCl, 0 °C"], ["[c:1][NH2]>>[c:1][N+]#N"],
        [("aniline", "Nc1ccccc1"), ("4-methylaniline", "Cc1ccc(N)cc1"), ("4-chloroaniline", "Nc1ccc(Cl)cc1"), ("4-nitroaniline", "Nc1ccc([N+](=O)[O-])cc1"), ("3-bromoaniline", "Nc1cccc(Br)c1"), ("4-methoxyaniline", "COc1ccc(N)cc1"), ("2-methylaniline", "Cc1ccccc1N"), ("4-bromoaniline", "Nc1ccc(Br)cc1")],
        "Nitrous acid turns the ArNH₂ into Ar–N≡N⁺, cold. That group can leave as N₂ later.",
        charged_ok=True, pin=row_first, foils=["phenol_aniline", "bromo_aniline", "chloro_aniline"], tier=3,
    ),
    Fam(
        "sandmeyer", "u10", "Sandmeyer", ["CuBr"], ["[c:1][N+]#N>>[c:1]Br"],
        [("benzenediazonium", "N#[N+]c1ccccc1"), ("4-methylbenzenediazonium", "Cc1ccc([N+]#N)cc1"), ("4-chlorobenzenediazonium", "N#[N+]c1ccc(Cl)cc1"), ("4-nitrobenzenediazonium", "N#[N+]c1ccc([N+](=O)[O-])cc1"), ("3-methylbenzenediazonium", "Cc1cccc([N+]#N)c1"), ("4-methoxybenzenediazonium", "COc1ccc([N+]#N)cc1"), ("2-methylbenzenediazonium", "Cc1ccccc1[N+]#N"), ("3-chlorobenzenediazonium", "N#[N+]c1cccc(Cl)c1")],
        "Copper(I) bromide swaps Br in for the N₂ group. N₂ gas leaves.",
        pin=row_first, foils=["chloro_from_diazonium", "nitrile_from_diazonium", "phenol_from_diazonium", "h_from_diazonium"], tier=3,
    ),
    # ---------------- Unit 13: carbohydrates ----------------
    Fam(
        "periodic-cleavage", "u13", "Periodic acid cleavage", ["HIO₄"], ["[C:1](-[OH:3])-[C:2]-[OH:4]>>([C:1]=[O:3].[C:2]=[O:4])"],
        [("ethylene glycol", "OCCO"), ("cis-1,2-cyclohexanediol", "O[C@H]1CCCC[C@H]1O"), ("1,2-propanediol", "CC(O)CO"), ("2,3-butanediol", "CC(O)C(C)O"), ("pinacol", "CC(C)(O)C(C)(C)O"), ("1,2-cyclopentanediol", "OC1CCCC1O"), ("1-phenyl-1,2-ethanediol", "OCC(O)c1ccccc1"), ("2-methyl-1,2-propanediol", "CC(C)(O)CO"), ("1,2-butanediol", "CCC(O)CO")],
        "HIO₄ cuts the C–C bond between the two OH carbons. Each of those carbons becomes a C=O.",
        pin=row_first, foils=["pcc", "pcc_both"], tier=3,
    ),
]

# Unit 12 repeats the Diels-Alder family on its own shelf (pericyclic reactions).
UNIT_ALIASES = {"u12": ["diels-alder"]}

UNIT_TITLES = {
    "u0": "Orgo I review",
    "u1": "Unit 1",
    "u3": "Unit 3",
    "u5": "Unit 5",
    "u7": "Unit 7",
    "u8": "Unit 8",
    "u9": "Unit 9",
    "u10": "Unit 10",
    "u12": "Unit 12",
    "u13": "Unit 13",
}

# ---------------------------------------------------------------------------
# Reading the curriculum rows and the sandbox's table
# ---------------------------------------------------------------------------


def read_json_after(path: Path, marker: str) -> dict:
    t = path.read_text(encoding="utf-8")
    i = t.index("{", t.index("=", t.index(marker)))
    depth = 0
    in_str = False
    esc = False
    for j, ch in enumerate(t[i:]):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return json.loads(t[i : i + j + 1])
    raise SystemExit(f"could not read {path}")


def curriculum_rows() -> dict[str, dict]:
    data = read_json_after(CURRICULUM, "const DATA")
    return {r["id"]: r for r in data["reactions"]}


def sandbox_table() -> dict:
    return read_json_after(SANDBOX_TABLE, "REACTION_TABLE")


# ---------------------------------------------------------------------------
# One item
# ---------------------------------------------------------------------------


def stage_species(fam: Fam, sub: Chem.Mol, partner: Chem.Mol | None) -> tuple[list[Chem.Mol], list[Chem.Mol], str, list[Chem.Mol]] | None:
    """(accepted products, minor products, stereo kind, other stereoisomers) or None when the gate says no."""
    cands = candidates(fam, sub, partner)
    if not cands:
        return None
    rule = fam.regio
    if rule is None:
        rule = less_crowded_at(3)
    picked = rule(sub, cands)
    if picked is None:
        return None
    main, minor = picked
    if not main:
        return None
    # Stereo
    accepted: list[Chem.Mol] = []
    rejected: list[Chem.Mol] = []
    kinds = set()
    for constitution in by_constitution(main).values():
        p = constitution[0]
        if fam.stereo == "flat":
            m = Chem.Mol(p)
            Chem.RemoveStereochemistry(m)
            accepted.append(m)
            kinds.add("none")
            continue
        isos = enumerate_tetra(p)
        kept = isos
        if fam.face is not None:
            kept = fam.face(isos, sub, partner) if fam.face_needs_partner else fam.face(isos, sub)
            if kept is None:
                return None
        kind = stereo_kind(kept)
        if kind is None:
            return None
        kinds.add(kind)
        accepted.extend(kept)
        kept_keys = {canon(k) for k in kept}
        rejected.extend(i for i in isos if canon(i) not in kept_keys)
    kind = kinds.pop() if len(kinds) == 1 else "mixture"
    if kind == "mixture":
        return None
    minors = []
    for m in minor:
        mm = Chem.Mol(m)
        Chem.RemoveStereochemistry(mm)
        minors.append(mm)
    return accepted, minors, kind, rejected


def candidates(fam: Fam, sub: Chem.Mol, partner: Chem.Mol | None) -> list[Chem.Mol]:
    if not fam.all_templates:
        return run_family(fam.templates, sub, partner, fam.keep)
    seen: dict[str, Chem.Mol] = {}
    for t in fam.templates:
        for m in run_one(t, sub, partner, fam.keep):
            seen.setdefault(canon(m), m)
    return list(seen.values())


def inchi(m: Chem.Mol) -> str:
    return Chem.MolToInchi(m)


def make_item(fam: Fam, unit: str, entry: tuple, bank: list[Fam]) -> dict | None:
    if len(entry) == 2:
        sname, ssmi = entry
        pname, psmi = fam.partner if fam.partner else (None, None)
    else:
        sname, ssmi, pname, psmi = entry
    if not ssmi:
        return None
    sub = mol(ssmi)
    if not (3 <= heavy(sub) <= 20):
        return None
    if fam.pool_gate is not None and not fam.pool_gate(sub):
        return None
    partner = mol(psmi) if psmi else None
    staged = stage_species(fam, sub, partner)
    if staged is None:
        return None
    accepted, minors, kind, rejected = staged
    sub_inchi = inchi(sub)
    acc_inchi = {inchi(a) for a in accepted}
    if sub_inchi in acc_inchi:
        return None
    for a in accepted:
        if heavy(a) > 24 or (not fam.charged_ok and any(x.GetFormalCharge() for x in a.GetAtoms())):
            return None
    flat_acc = {flat(canon(a)) for a in accepted}

    distractors: list[tuple[Chem.Mol, str, str | None]] = []
    seen = set(acc_inchi)

    def offer(m: Chem.Mol, why: str, source: str | None) -> None:
        try:
            Chem.SanitizeMol(m)
        except Exception:  # noqa: BLE001
            return
        k = inchi(m)
        if not k or k in seen:
            return
        if why != "otherStereo" and flat(canon(m)) in flat_acc:
            return
        seen.add(k)
        distractors.append((m, why, source))

    for m in minors:
        offer(m, "minor", None)
    # The other regio products: every constitution the templates made that the rule turned down.
    all_cands = candidates(fam, sub, partner)
    minor_flat = {flat(canon(m)) for m in minors}
    for c in all_cands:
        key = flat(canon(c))
        if key in flat_acc or key in minor_flat:
            continue
        cc = Chem.Mol(c)
        Chem.RemoveStereochemistry(cc)
        offer(cc, "otherRegio", None)
    for r in rejected:
        offer(Chem.Mol(r), "otherStereo", None)
    if kind == "single":
        for a in accepted:
            offer(mol(gsr.mirror_smiles(canon(a))), "otherStereo", None)
    for foil in fam.foils:
        name, _, why_here = foil.partition(":")
        temps, why, label = FOILS[name]
        why = why_here or why
        outs = run_family(temps, sub, partner, "all" if name.startswith("ether_") else "first")
        for o in sorted(outs, key=canon)[:2]:
            oo = Chem.Mol(o)
            Chem.RemoveStereochemistry(oo)
            offer(oo, why, label)
    for other in bank:
        if other is fam:
            continue
        outs = run_family(other.templates, sub, partner if len(entry) == 4 else (mol(other.partner[1]) if other.partner else None), other.keep)
        for o in sorted(outs, key=canon)[:1]:
            oo = Chem.Mol(o)
            Chem.RemoveStereochemistry(oo)
            offer(oo, "otherFamily", other.name)
    offer(Chem.Mol(sub), "noChange", None)
    if partner is not None and len(entry) == 4:
        offer(Chem.Mol(partner), "noChange", None)

    if len(distractors) < DISTRACTORS:
        return None
    # Keep the first three by priority, but never three of one kind when others exist.
    picked: list[tuple[Chem.Mol, str, str | None]] = []
    by_kind: dict[str, list] = {}
    for d in distractors:
        by_kind.setdefault(d[1], []).append(d)
    order = ["minor", "otherRegio", "otherStereo", "overReaction", "stopsEarly", "otherFamily", "noChange"]
    while len(picked) < DISTRACTORS:
        moved = False
        for k in order:
            if by_kind.get(k):
                picked.append(by_kind[k].pop(0))
                moved = True
                if len(picked) == DISTRACTORS:
                    break
        if not moved:
            break

    # Level, for the practice ladder: never typed, always derived.
    sub_centres = sum(1 for a in sub.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED)
    acc0 = accepted[0]
    acc_centres = sum(1 for a in acc0.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED)
    regio_choice = len(by_constitution(all_cands)) > 1
    if fam.tier >= 3 or (kind in ("racemic", "meso", "single") and (acc_centres > 0 or sub_centres > 0)):
        level = 3
    elif regio_choice or sub.GetRingInfo().NumRings() > 0 or heavy(sub) >= 10:
        level = 2
    else:
        level = 1

    sid = drawn(canon(sub))
    show_partner = partner is not None and (len(entry) == 4 or fam.draw_partner)
    twice = show_partner and canon(partner) == canon(sub)
    partner_id = drawn(canon(partner)) if show_partner and not twice else None
    item = {
        "id": f"{unit}:{fam.id}:{re.sub('[^a-z0-9]+', '-', (sname + ('-' + pname if len(entry) == 4 else '')).lower()).strip('-')}",
        "family": fam.id,
        "level": level,
        "substrate": sid,
        "substrateName": sname,
        "partner": partner_id,
        "partnerName": pname if partner_id is not None else None,
        "twice": twice,
        "products": [drawn(canon(a)) for a in accepted],
        "minor": [drawn(canon(m)) for m in minors],
        "distractors": [{"species": drawn(canon(m)), "why": why, "from": src} for m, why, src in picked],
        "stereo": kind,
    }
    return item


# ---------------------------------------------------------------------------
# Pins
# ---------------------------------------------------------------------------


def pin_family(fam: Fam, rows: dict[str, dict], table: dict) -> dict:
    if fam.pin_sandbox is not None:
        sid, rid = fam.pin_sandbox
        s = next(x for x in table["substrates"] if x["id"] == sid)
        r = next(x for x in table["reagents"] if x["id"] == rid)
        pair = next(p for p in table["pairs"] if p["substrate"] == sid and p["reagent"] == rid)
        main = next(o for o in pair["outcomes"] if o["main"])
        species = {x["id"]: x for x in table["species"]}
        want = sorted(species[p["species"]]["inchi"] for p in main["products"])
        staged = stage_species(fam, mol(s["smiles"]), mol(r["smiles"]))
        if staged is None:
            raise SystemExit(f"pin {fam.id}: the drill makes nothing for the sandbox pair {pair['id']}")
        got = sorted(inchi(a) for a in staged[0])
        if got != want:
            raise SystemExit(f"pin {fam.id}: drill {got} differs from the sandbox's {want} for {pair['id']}")
        return {"family": fam.id, "kind": "sandbox", "pair": pair["id"], "inchi": want}
    row = rows.get(fam.id)
    if row is None:
        raise SystemExit(f"pin {fam.id}: no curriculum row with that id")
    s, p = fam.pin(row)
    partner = mol(p) if p else (mol(fam.partner[1]) if fam.partner else None)
    outs = run_family(fam.templates, mol(s), partner, fam.keep)
    want = flat(canon(mol(row["product"])))
    made = [flat(canon(o)) for o in outs]
    pieces = {piece for m in made for piece in [m, *m.split(".")]}
    if want not in pieces:
        raise SystemExit(f"pin {fam.id}: template on {s} made {made}, the row says {want}")
    return {"family": fam.id, "kind": "curriculum", "row": fam.id, "reactant": s, "product": row["product"], "made": want}


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main() -> None:
    rows = curriculum_rows()
    table = sandbox_table()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    units: dict[str, list[Fam]] = {}
    for f in FAMILIES:
        units.setdefault(f.unit, []).append(f)
    for alias, ids in UNIT_ALIASES.items():
        units[alias] = [f for f in FAMILIES if f.id in ids]

    index = []
    for unit, fams in units.items():
        SPECIES.clear()
        items = []
        families = []
        pins = []
        for fam in fams:
            pins.append(pin_family(fam, rows, table))
            fam_items = []
            for entry in fam.pool:
                it = make_item(fam, unit, entry, fams)
                if it is not None:
                    fam_items.append(it)
            if len(fam_items) < MIN_ITEMS:
                raise SystemExit(f"{unit} {fam.id}: only {len(fam_items)} items passed the gate")
            ids = [i["id"] for i in fam_items]
            if len(set(ids)) != len(ids):
                raise SystemExit(f"{unit} {fam.id}: duplicate item ids")
            items.extend(fam_items)
            families.append({"id": fam.id, "name": fam.name, "reagents": fam.reagents, "how": fam.how, "tier": fam.tier, "count": len(fam_items)})
            print(f"{unit:4s} {fam.id:28s} {len(fam_items):2d} items  levels {sorted(set(i['level'] for i in fam_items))}")
        body = {"unit": unit, "families": families, "species": sorted(SPECIES.values(), key=lambda r: int(r["id"][1:])), "items": items, "pins": pins}
        out = OUT_DIR / f"{unit}.generated.ts"
        out.write_text(
            "// GENERATED by scripts/gen_reaction_drill.py with RDKit "
            + rdBase.rdkitVersion
            + ". Do not edit; rerun the script.\n"
            + 'import type { DrillUnitData } from "./types";\n\n'
            + "export const DRILL: DrillUnitData = "
            + json.dumps(body, separators=(",", ":"), ensure_ascii=False)
            + ";\n",
            encoding="utf-8",
        )
        index.append({"unit": unit, "families": len(families), "items": len(items)})
        print(f"wrote {out.relative_to(ROOT)} ({len(items)} items, {len(SPECIES)} drawings)", file=sys.stderr)
    (OUT_DIR / "index.generated.ts").write_text(
        "// GENERATED by scripts/gen_reaction_drill.py. Do not edit; rerun the script.\n"
        "// Small on purpose: the Cards shelf reads it to list each unit's drill without loading the drill.\n"
        "export const DRILL_UNITS: readonly { readonly unit: string; readonly families: number; readonly items: number }[] = "
        + json.dumps(index, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    random.seed(0)
    main()
