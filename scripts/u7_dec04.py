"""
Unit 7, the 5 Dec 2026 build (orgo2-dec04, piece units-6-7). A DRAFT, like every
entry in scripts/u7_pools.py, which imports this file and calls build_all() from
its own build(). Nothing here runs on its own.

WHAT IT ADDS, through u7_pools.py's own rules (A, C, H, R and the face probe):

1. u7-fa-worked, the plan's faces worked example (1-phenylpropan-1-one and
   NaBH4), and u7-fa-draw, the plan's Re-face drawing (acetophenone and EtMgBr
   from the Re face). Owner default Q11: a wedge drawing is not graded by the
   drawing tool, so the drawing is "pick the drawn structure": three wedge
   drawings, the key read back from 3-D by the face probe (rdCIPLabeler).
2. Route questions (owner default Q12): an ordered list of steps, each picked
   from one long vertical list of reagents, graded step by step, any route the
   model accepts passes. The model below runs every reagent on every molecule a
   student can reach and stores the whole table (beats/route/types.ts); the
   client decides nothing chemical. Workup is its own step (the course's rule):
   a Grignard or LiAlH4 leaves the alkoxide, and only H3O+ protonates it.
3. The plan's 20-question unit exam, U7_EXAM_SOURCES, one list per stage, the
   last list ending on a route question. Side quests stay off the base exam
   (owner, 24 Oct); the plan's four side-quest items lend through EXAM_LENDS in
   beats/practice/pools.ts. Swaps from the plan, each reversible, sit beside
   EXAM_SOURCES.
"""

from __future__ import annotations

import types

from rdkit import Chem

g: types.ModuleType  # u7_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


def place(node: str, id: str, at: int) -> None:
    pool = g.POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        g.fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    pool.insert(at if at >= 0 else len(pool) + 1 + at, hit[0])


# ---------------------------------------------------------------------------
# 1. Faces: the worked example and the drawing
# ---------------------------------------------------------------------------

def faces() -> None:
    node = "u7-faces"
    pv = lambda what: g.prov(f"face probe: {what}; R and S read back from 3-D with rdCIPLabeler", g.FACE_SEC)  # noqa: E731

    # u7-fa-worked (L0): the plan's worked example, 1-phenylpropan-1-one with NaBH4.
    prop = "CCC(=O)c1ccccc1"
    order = g.group_order(prop)
    # group_order reads the drawing's kekulised ring carbon as "other": here that is the phenyl.
    if order != ["O", "other", "ethyl"]:
        g.fail(f"u7-fa-worked: the steps rank O, phenyl, ethyl; CIP gives {order}")
    re_p, re_l, _ = g.attack_on(prop, "H", "Re")
    si_p, si_l, _ = g.attack_on(prop, "H", "Si")
    if (re_l, si_l) != ("S", "R"):
        g.fail(f"u7-fa-worked: the steps say Re gives S and Si gives R; the probe gives {re_l}, {si_l}")
    names = {"s": "(S)-1-phenylpropan-1-ol", "r": "(R)-1-phenylpropan-1-ol", "both": "1-phenylpropan-1-ol"}
    g.pick(node, "u7-fa-worked", "Worked example. Hydride hits the Re face of 1-phenylpropan-1-one. Pick the alcohol.",
           [("s", g.opsin_smiles(names["s"]), names["s"], "One wedge: the (S) alcohol",
             "Re-face hydride puts the new H on the face where O, phenyl and ethyl turn clockwise. Read from behind that H, the turn runs counterclockwise: S."),
            ("r", g.opsin_smiles(names["r"]), names["r"], "The other wedge: the (R) alcohol",
             "This is what the Si face gives. From the Re face the new H sits on the other side of the flat carbon."),
            ("both", g.opsin_smiles(names["both"]), names["both"], "No wedge: both forms",
             "Both forms appear only when both faces are hit. The question fixes one face, so one enantiomer forms.")],
           [re_p], "s",
           f"Worked example. Step 1: rank the three groups on the C=O carbon: O first, then phenyl, then ethyl. "
           f"Step 2: look at the Re face. From there O, phenyl and ethyl turn clockwise. "
           f"Step 3: hydride arrives on that face. H ranks last, so read R or S from the opposite side, where the turn runs counterclockwise: {re_l}. "
           f"Step 4: from the Si face the same steps give {si_l}. So Re-face hydride gives ({re_l})-1-phenylpropan-1-ol.",
           pv(f"hydride on the Re face of 1-phenylpropan-1-one gives {re_l}, on the Si face {si_l}; group order O, phenyl (the ring carbon), ethyl by legacy CIP ranks"),
           g.lead(prop, "1-phenylpropan-1-one", "1-phenylpropan-1-one + NaBH₄ at the Re face"), level=0, concepts=g.FACES,
           brief="First step: rank the three groups on the carbonyl carbon. O is first.")
    place(node, "u7-fa-worked", 0)

    # u7-fa-draw (L3, pick the drawn structure per Q11): acetophenone, EtMgBr from the Re face, then H3O+.
    acph = g.S["acph"]
    et_p, et_l, et_low = g.attack_on(acph, "CC", "Re")
    if et_l != "R":
        g.fail(f"u7-fa-draw: the plan claims R, the probe gives {et_l}")
    names = {"r": "(R)-2-phenylbutan-2-ol", "s": "(S)-2-phenylbutan-2-ol", "flat": "2-phenylbutan-2-ol"}
    g.pick(node, "u7-fa-draw", "CH₃CH₂MgBr adds to acetophenone's Re face, then H₃O⁺. Pick the drawn product.",
           [("r", g.opsin_smiles(names["r"]), names["r"], "One wedge: the (R) alcohol",
             "From the Re face O, phenyl and methyl turn clockwise. The ethyl joins on that face, and methyl, not ethyl, now ranks last. Read with methyl at the back: R."),
            ("s", g.opsin_smiles(names["s"]), names["s"], "The other wedge: the (S) alcohol",
             "Re-face hydride gives S on a ketone like this. Here the newcomer is ethyl, which outranks the methyl already there, so the label flips."),
            ("flat", g.opsin_smiles(names["flat"]), names["flat"], "No wedge: both forms",
             "A named face gives one enantiomer. A flat drawing claims both faces were hit.")],
           [et_p], "r",
           "The face sets which side the ethyl joins, and the ranks set the label. Rank the four groups on the new centre: O first, phenyl second, ethyl third, methyl last. "
           f"With methyl pointing away, the other three turn clockwise, so Re-face ethyl gives the ({et_l}) alcohol.",
           pv(f"ethyl on the Re face of acetophenone gives {et_l}; the new group ranks lowest: {et_low}"),
           g.lead(acph, "acetophenone", "acetophenone + CH₃CH₂MgBr at the Re face"), level=2, concepts=g.FACES)


# ---------------------------------------------------------------------------
# 2. The route model and route questions
# ---------------------------------------------------------------------------

ALKOXIDE = Chem.MolFromSmarts("[OX1-][CX4]")
ALCOHOL = Chem.MolFromSmarts("[OX2H][CX4]")
OX_ALCOHOL = Chem.MolFromSmarts("[CX4;H1,H2][OX2H]")
DIOXOLANE = Chem.MolFromSmarts("[CX4]1([#6])OCCO1")

# (id, display text, job). "ring" is the route kind's first group: here, reagents that build the carbon skeleton.
REAGENTS = [
    ("mem", "CH₃MgBr", "ring"),
    ("etm", "CH₃CH₂MgBr", "ring"),
    ("prm", "CH₃CH₂CH₂MgBr", "ring"),
    ("phm", "C₆H₅MgBr", "ring"),
    ("ylide", "Ph₃P=CH₂", "ring"),
    ("h3o", "H₃O⁺", "change"),
    ("pcc", "PCC, CH₂Cl₂", "change"),
    ("nabh4", "NaBH₄, CH₃OH", "change"),
    ("lah", "LiAlH₄", "change"),
    ("diol", "HOCH₂CH₂OH, H⁺", "change"),
    ("wk", "H₂NNH₂, KOH, heat", "change"),
    # Round 2 rerun (10 Dec 2026, critic: three carbonyl-only routes, no Mg/ether). Cross-chapter steps so a
    # route can start from an alcohol, an alkene or benzene and make its own Grignard, as Chad's ch. 19 problems do.
    ("mg", "Mg, ether", "ring"),
    ("hcho", "H₂C=O", "ring"),
    ("mecho", "CH₃CHO", "ring"),
    ("etcho", "CH₃CH₂CHO", "ring"),
    ("acetone", "(CH₃)₂C=O", "ring"),
    ("o3", "O₃, then (CH₃)₂S", "ring"),
    ("br2", "Br₂, FeBr₃", "change"),
    ("pbr3", "PBr₃", "change"),
    ("accl", "CH₃COCl, pyridine", "change"),
    # Round 3 (10 Dec 2026, critic: Chad's Wittig retrosynthesis, cyclohexene to butylidenecyclohexane, and his
    # imine retrosynthesis had no route here). Hydration makes the alcohol, a longer ylide and a primary amine finish.
    ("hyd", "H₂SO₄, H₂O", "change"),
    ("ylide4", "Ph₃P=CHCH₂CH₂CH₃", "ring"),
    ("mea", "CH₃NH₂, H⁺", "change"),
]
YLIDES = {"ylide": "C", "ylide4": "CCCC"}
GRIGNARD_R = {"mem": "C", "etm": "CC", "prm": "CCC", "phm": "c1ccccc1"}
# The C=O partners a Grignard made in the route adds to (rule A on the partner, alkoxide kept).
PARTNERS = {"hcho": "C=O", "mecho": "CC=O", "etcho": "CCC=O", "acetone": "CC(C)=O"}
MG = Chem.MolFromSmarts("[Mg]")
C_BR = Chem.MolFromSmarts("[#6]Br")
ALKENE = Chem.MolFromSmarts("[C;!a]=[C;!a]")
OH_ANY = Chem.MolFromSmarts("[OX2H]")
N_ANION = Chem.MolFromSmarts("[NX2-]")
IMINE = Chem.MolFromSmarts("[CX3;!$(C-[OX2])]=[NX2;!$(N-[N,O])][#6]")
ALC_23 = Chem.MolFromSmarts("[CX4;H1,H2;!$(C[!#6;!#1;!#8])][OX2H]")
GROUP_LABELS = {"ring": "Build the carbon skeleton", "change": "Change a group"}
ROUTE_CONV = ("workup is its own numbered step (COURSE-OUTLINE-ORGO2.md exam rules): a Grignard or LiAlH4 leaves the alkoxide "
              "and only H3O+ protonates it, and H3O+ also opens a 1,3-dioxolane; NaBH4 in CH3OH gives the alcohol directly; "
              "NaBH4 leaves an ester and acetals survive base, Grignards and hydrides (the unit's flagged conventions); "
              "a Grignard adds twice to an ester, and Wolff-Kishner's hot KOH saponifies one, so both are refused on an ester; "
              "Mg in ether makes RMgBr from the one C-Br of a molecule with no O-H or C=O, and that RMgBr adds to the C=O partner "
              "picked next (rule A on the partner); acid on an RMgBr is refused (it would give the alkane); PBr3 turns a primary or "
              "secondary OH into Br; Br2/FeBr3 brominates benzene itself only (directing effects are Unit 2's); O3 then (CH3)2S "
              "cuts one C=C to two C=O and the route follows the larger piece; CH3COCl with pyridine makes the acetate of the one OH "
              "or alkoxide (an alkoxide acylates too); H2SO4/H2O hydrates one C=C on the end that holds the cation better, refused when "
              "the ends tie but differ or a hydride shift would move the cation; CH3NH2 with acid makes the imine of the one aldehyde or "
              "ketone, H3O+ opens an imine back to the C=O, and NaBH4 or LiAlH4 reduce its C=N to the amine; routes are open length, up to one step more than the taught route, "
              "and every route the model finds in that many steps or fewer is accepted")
OUT_OF_REACH = "That step works, but from here the target is out of reach in the steps left."


def has(s: str, patt: Chem.Mol) -> bool:
    return g.mol(s).HasSubstructMatch(patt)


def largest(frags: list[str]) -> str:
    return max(frags, key=lambda f: (g.mol(f).GetNumHeavyAtoms(), f))


def lah(s: str) -> str:
    """Rule R with LiAlH4, leaving every new O as the alkoxide (workup is a later step)."""
    m = g.mol(s)
    rw = Chem.RWMol(m)
    for c, o in g.co_sites(s):
        rw.GetBondBetweenAtoms(c, o).SetBondType(g.SINGLE)
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
    for c, o, oa, _ in m.GetSubstructMatches(g.ESTER):
        rw.RemoveBond(c, oa)
        rw.GetBondBetweenAtoms(c, o).SetBondType(g.SINGLE)
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
        rw.GetAtomWithIdx(oa).SetFormalCharge(-1)
    for c, n, _ in m.GetSubstructMatches(IMINE):
        # Round 3: hydride reduces a C=N too (the N is left as its anion until workup), so an imine is no protecting group.
        rw.GetBondBetweenAtoms(c, n).SetBondType(g.SINGLE)
        rw.GetAtomWithIdx(n).SetFormalCharge(-1)
    return largest(g.frags(rw))


def reduce_imines(s: str) -> str:
    rw = Chem.RWMol(g.mol(s))
    for c, n, _ in g.mol(s).GetSubstructMatches(IMINE):
        rw.GetBondBetweenAtoms(c, n).SetBondType(g.SINGLE)
    return g.one(rw)


def protonate(s: str) -> str:
    rw = Chem.RWMol(g.mol(s))
    for a in rw.GetAtoms():
        if a.GetSymbol() in ("O", "N") and a.GetFormalCharge() == -1:
            a.SetFormalCharge(0)
            a.SetNoImplicit(False)
            a.SetNumExplicitHs(0)
    return g.one(rw)


def grignard_r(s: str) -> str:
    """'[*]R' for the R of an RMgBr state."""
    rw = Chem.RWMol(g.mol(s))
    mg = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "Mg"][0]
    brs = [n.GetIdx() for n in rw.GetAtomWithIdx(mg).GetNeighbors() if n.GetSymbol() == "Br"]
    rw.GetAtomWithIdx(mg).SetAtomicNum(0)
    for b in sorted(brs, reverse=True):
        rw.RemoveAtom(b)
    return g.one(rw)


def swap_atom(s: str, idx: int, smiles_piece: str) -> str:
    """Replace atom idx (a terminal O or Br) by a piece written '[*]X...', bonded where the atom was."""
    rw = Chem.RWMol(g.mol(s))
    head = rw.GetAtomWithIdx(idx).GetNeighbors()[0].GetIdx()
    piece = Chem.MolFromSmiles(smiles_piece)
    off = rw.GetNumAtoms()
    rw.InsertMol(piece)
    dummy = [a.GetIdx() + off for a in piece.GetAtoms() if a.GetAtomicNum() == 0][0]
    first = rw.GetAtomWithIdx(dummy).GetNeighbors()[0].GetIdx()
    rw.AddBond(head, first, g.SINGLE)
    for i in sorted([idx, dummy], reverse=True):
        rw.RemoveAtom(i)
    return g.one(rw)


def ozonolyse(s: str) -> str:
    rw = Chem.RWMol(g.mol(s))
    a, b = g.mol(s).GetSubstructMatch(ALKENE)
    rw.RemoveBond(a, b)
    for c in (a, b):
        o = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(c, o, g.DOUBLE)
    return largest(g.frags(rw))


def hydrolyse_imine(s: str) -> str:
    """H3O+ on an imine: C=N back to C=O, the amine leaves; the route follows the larger piece."""
    rw = Chem.RWMol(g.mol(s))
    c, n, _ = g.mol(s).GetSubstructMatch(IMINE)
    rw.RemoveBond(c, n)
    o = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(c, o, g.DOUBLE)
    return largest(g.frags(rw))


def hydration(s: str) -> tuple[list[str], str | None]:
    """Acid-catalysed hydration of the one C=C: OH on the carbon that holds the cation best (Markovnikov).
    Refused when both ends tie but are not equivalent (two alcohols), or when a hydride shift next door
    would give a more substituted cation (a rearranged product)."""
    m = g.mol(s)
    hits = m.GetSubstructMatches(ALKENE)
    if not hits:
        return [], "Acid and water add across a C=C, and this molecule has none."
    if len(hits) > 1:
        return [], "Two C=C bonds would both take water."
    if has(s, OH_ANY) or g.co_sites(s) or has(s, ALKOXIDE):
        return [], "Routes here hydrate a plain alkene only."
    a, b = hits[0]
    deg = lambda i: sum(1 for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C")  # noqa: E731
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
    if deg(a) == deg(b) and ranks[a] != ranks[b]:
        return [], "Both ends of this C=C hold a cation equally well, so water would give two alcohols."
    cat = a if deg(a) >= deg(b) else b
    other = b if cat == a else a
    for n in m.GetAtomWithIdx(cat).GetNeighbors():
        if n.GetIdx() != other and n.GetSymbol() == "C" and n.GetTotalNumHs() > 0 and deg(n.GetIdx()) > deg(cat):
            return [], "The cation here would rearrange by a hydride shift, so water would not add where the route needs it."
    rw = Chem.RWMol(m)
    rw.GetBondBetweenAtoms(a, b).SetBondType(g.SINGLE)
    o = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(cat, o, g.SINGLE)
    return [g.canon(g.one(rw))], None


def cross_step(s: str, rid: str) -> tuple[list[str], str | None] | None:
    """The cross-chapter reagents, and every reagent on an RMgBr. None: route_step's own rules decide."""
    if has(s, MG):
        if rid in PARTNERS:
            return [g.canon(g.add(PARTNERS[rid], grignard_r(s), alkoxide=True))], None
        if rid == "h3o":
            return [], "Acid now would turn the Grignard into an alkane. Add its C=O partner first."
        return [], "This is a Grignard reagent now. Its next step is a C=O partner to add to."
    if rid in PARTNERS:
        return [], "This is a C=O partner for a Grignard, and the molecule here is not a Grignard."
    if rid == "mg":
        if len(g.mol(s).GetSubstructMatches(C_BR)) != 1:
            return [], "Mg makes a Grignard from a C-Br bond, and this molecule has no single C-Br."
        if has(s, OH_ANY) or has(s, ALKOXIDE) or g.co_sites(s) or has(s, g.ESTER):
            return [], "A Grignard made here would attack its own O-H or C=O, so Mg is not used on this molecule."
        br = g.mol(s).GetSubstructMatch(C_BR)[1]
        return [g.canon(swap_atom(s, br, "[*][Mg]Br"))], None
    if rid == "br2":
        if g.canon(s) != "c1ccccc1":
            return [], "Br₂ with FeBr₃ brominates a benzene ring, and routes here use it on benzene itself only."
        return ["Brc1ccccc1"], None
    if rid == "pbr3":
        if has(s, ALKOXIDE):
            return [], "Before workup the O is an alkoxide, so PBr₃ has no O-H to act on."
        hits = g.mol(s).GetSubstructMatches(ALC_23)
        if not hits:
            if has(s, OH_ANY):
                return [], "PBr₃ works on a primary or secondary alcohol, and this one is tertiary."
            return [], "PBr₃ turns an alcohol into a bromide, and this molecule has no O-H."
        if len(g.mol(s).GetSubstructMatches(OH_ANY)) > 1:
            return [], "Two OH groups would both react with PBr₃."
        return [g.canon(swap_atom(s, hits[0][1], "[*]Br"))], None
    if rid == "o3":
        n = len(g.mol(s).GetSubstructMatches(ALKENE))
        if n == 0:
            return [], "O₃ cuts a C=C, and this molecule has none."
        if n > 1:
            return [], "Two C=C bonds would both be cut."
        return [g.canon(ozonolyse(s))], None
    if rid == "accl":
        # Round 3 (critic): an alkoxide takes the acetyl as well as an alcohol does, faster if anything,
        # so CH3COCl straight after LiAlH4 or a Grignard is real chemistry and gives the same ester.
        hits = list(g.mol(s).GetSubstructMatches(OH_ANY)) + list(g.mol(s).GetSubstructMatches(ALKOXIDE))
        if len(hits) != 1:
            return [], ("CH₃COCl makes an ester from an alcohol or an alkoxide, and this molecule has neither." if not hits
                        else "Two O groups would both take the acetyl.")
        return [g.canon(swap_atom(s, hits[0][0], "[*]OC(C)=O"))], None
    if rid == "hyd":
        return hydration(s)
    if rid == "mea":
        sites = g.co_sites(s)
        if has(s, ALKOXIDE):
            return [], "Work up the alkoxide first; the amine needs an aldehyde or ketone C=O."
        if not sites:
            return [], "A primary amine makes an imine from an aldehyde or ketone C=O, and this molecule has none."
        if len(sites) > 1:
            return [], "Two C=O groups would both become imines."
        return [g.canon(g.with_amine(s, "CN")[0])], None
    return None


def route_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note). No products means the step does nothing useful here; the note says why."""
    cross = cross_step(s, rid)
    if cross is not None:
        return cross
    sites = g.co_sites(s)
    ester = has(s, g.ESTER)
    if rid in GRIGNARD_R or rid in YLIDES:
        who = "A Grignard" if rid in GRIGNARD_R else "The ylide"
        if rid in GRIGNARD_R and has(s, ALCOHOL):
            return [], "The O-H would protonate the Grignard and destroy it. Routes add the Grignard before any OH forms."
        # Round 2 (critic, 5 Dec): the ester is checked before "no C=O", so a molecule whose ketone is hidden
        # as an acetal but still carries an ester says so. A Grignard adds to an ester twice.
        if rid in GRIGNARD_R and ester:
            return [], "A Grignard adds to the ester too, twice, so this step would not stop where the route needs it."
        if not sites:
            return [], f"{who} needs an aldehyde or ketone C=O, and this molecule has none."
        if len(sites) > 1:
            return [], f"Two C=O groups would both react with {who.lower()}, so routes hide one first."
        if rid in GRIGNARD_R:
            return [g.canon(g.add(s, "[*]" + GRIGNARD_R[rid], alkoxide=True))], None
        return [g.canon(g.wittig(s, YLIDES[rid]))], None
    if rid == "h3o":
        out, did = s, False
        if has(out, ALKOXIDE) or has(out, N_ANION):
            out, did = protonate(out), True
        if has(out, DIOXOLANE):
            out, did = largest([f for f in g.hydrolyse_acetal(out) if f != "OCCO"]), True
        if has(out, IMINE):
            out, did = hydrolyse_imine(out), True
        return ([g.canon(out)], None) if did else ([], "Nothing here reacts with aqueous acid: no alkoxide to protonate, no acetal or imine to open.")
    if rid == "pcc":
        if has(s, ALKOXIDE):
            return [], "Before workup the O is an alkoxide, with no O-H for PCC to act on."
        hits = g.mol(s).GetSubstructMatches(OX_ALCOHOL)
        if not hits:
            if has(s, ALCOHOL):
                return [], "PCC needs an H on the OH carbon, and this alcohol has none."
            return [], "PCC oxidises an alcohol, and this molecule has none."
        if len(hits) > 1:
            return [], "Two alcohols would both be oxidised, so routes do not use PCC here."
        return [g.canon(g.pcc(s))], None
    imine = has(s, IMINE)
    if rid == "nabh4":
        if not sites and not imine:
            return [], "NaBH₄ reduces an aldehyde or ketone C=O, and this molecule has none."
        return [g.canon(reduce_imines(g.reduce_co(s) if sites else s))], None
    if rid == "lah":
        if not sites and not ester and not imine:
            return [], "LiAlH₄ reduces a C=O, and this molecule has none."
        return [g.canon(lah(s))], None
    if rid == "diol":
        if not sites:
            return [], "The diol protects an aldehyde or ketone C=O, and this molecule has none."
        if len(sites) > 1:
            return [], "Two C=O groups here would both take the diol."
        return [g.canon(g.condense(s, "[*]OCCO[*]"))], None
    if rid == "wk":
        # Round 2 (critic, 5 Dec): hot KOH saponifies an ester, so Wolff-Kishner is no step for a molecule that has one.
        if ester:
            return [], "Hot KOH would also cut the ester to a carboxylate, so Wolff-Kishner is not used here."
        if not sites:
            return [], "Wolff-Kishner turns an aldehyde or ketone C=O into CH₂, and this molecule has none."
        if len(sites) > 1:
            return [], "Two C=O groups here would both be reduced."
        return [g.canon(g.to_ch2(s))], None
    g.fail(f"route_step: unknown reagent {rid}")
    return [], None


def route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, str],
          steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...], slack: int = 1) -> None:
    """A route question (beats/route), Unit 3's builder run on this unit's model. `intended` must be an accepted route.

    Round 3 (10 Dec 2026, critic: "the step count is given, which gives too much away"): Unit 7's routes are
    open length. The student adds steps one at a time and is told no count; up to `steps + slack` are allowed,
    and every route the model finds to the target in that many steps or fewer is accepted (`solutions`).
    """
    if id in g.IDS:
        g.fail(f"duplicate id {id}")
    g.IDS.add(id)
    g.lint_copy(f"{id} prompt", prompt, g.CAPS["prompt"])
    g.lint_copy(f"{id} brief", brief, g.CAPS["brief"])
    g.lint_copy(f"{id} explanation", explanation)
    s0, tg = g.canon(start[0]), g.canon(goal[0])
    g.check_name(s0, start[1], f"{id} start")
    g.check_name(tg, goal[1], f"{id} goal")
    if 2 * g.carbons(s0) <= g.carbons(tg):
        g.fail(f"{id}: the start supplies {g.carbons(s0)} of {g.carbons(tg)} carbons, not the majority (the course's synthesis rule)")
    rids = [r for r, _, _ in REAGENTS]
    if g.COLLECT:
        return
    if len(intended) != steps:
        g.fail(f"{id}: the taught route has {len(intended)} steps, not {steps}")
    steps = steps + slack  # from here on, the most steps a student may use
    depth = {s0: 0}
    edges: dict[str, dict[str, tuple[list[str], str | None]]] = {}
    frontier = [s0]
    for d in range(steps):
        nxt = []
        for s in frontier:
            edges[s] = {r: route_step(s, r) for r in rids}
            for prods, _ in edges[s].values():
                for p in prods:
                    if p not in depth:
                        depth[p] = d + 1
                        nxt.append(p)
        frontier = sorted(nxt)
    dist = {tg: 0} if tg in depth else {}
    for _ in range(steps):
        for s, moves in edges.items():
            for prods, _ in moves.values():
                for p in prods:
                    if p in dist and dist.get(s, 99) > dist[p] + 1:
                        dist[s] = dist[p] + 1
    if s0 not in dist or dist[s0] > steps:
        g.fail(f"{id}: the model reaches no route to the target in {steps} steps")
        return
    sols: list[list[str]] = []

    def walk(s: str, left: int, path: list[str]) -> None:
        if s == tg and path:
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
        g.fail(f"{id}: the taught route {intended} is not one the model accepts ({sols})")
    on_path = {s for s in edges if dist.get(s, 99) + depth[s] <= steps}
    keep = set(on_path) | {tg}
    moves_out: dict[str, dict] = {}
    for s in sorted(on_path):
        moves_out[s] = {}
        for r in rids:
            prods, why = edges[s][r]
            keep |= set(prods)
            if not why and prods and not any(dist.get(p, 99) + depth[s] + 1 <= steps for p in prods):
                why = OUT_OF_REACH
            mv: dict = {"to": prods}
            if why:
                g.lint_copy(f"{id} note {r}", why, g.CAPS["why"])
                mv["note"] = why
            moves_out[s][r] = mv
    order = sorted(keep, key=lambda x: (depth.get(x, 99), x))
    key = {smi: f"s{i}" for i, smi in enumerate(order)}
    spec = {
        "kind": "route", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief,
        "start": key[s0], "goal": key[tg], "steps": steps, "open": True,
        "noun": "molecule", "groupLabels": GROUP_LABELS,
        "reagents": [{"id": r, "text": t, "group": grp} for r, t, grp in REAGENTS],
        "states": {key[smi]: {"smiles": smi, "figure": g.figure(smi), **({"name": start[1]} if smi == s0 else {"name": goal[1]} if smi == tg else {})} for smi in order},
        "moves": {key[s]: {r: {**mv, "to": [key[p] for p in mv["to"]]} for r, mv in rs.items()} for s, rs in moves_out.items()},
        "toGoal": {key[s]: dist[s] for s in order if s in dist},
        "solutions": sols,
        "intended": intended,
    }
    g.POOLS.setdefault(node, []).append({
        "id": id, "item": {"kind": "route", "spec": spec}, "explanation": explanation,
        "provenance": provenance + f" Accepted routes found by the model: {len(sols)}.", "placeholder": True,
    })


def routes() -> None:
    """The plan's typed synthesis as route questions, easier first: two steps, three, three with protection, then the
    cross-chapter ones (three steps from an alkene, four from benzene, four from an alcohol)."""
    node = "u7-synthesis"
    pv = lambda what: g.prov(what, g.CH, ROUTE_CONV)  # noqa: E731
    route(node, "u7-sy-route-grignard",
          "Make pentan-3-ol from propanal. Add one step at a time.",
          "Count the carbons: three became five. Workup is its own step.",
          (g.S["etcho"], "propanal"), ("CCC(O)CC", "pentan-3-ol"),
          2, ["etm", "h3o"],
          "Propanal has three carbons and pentan-3-ol five, so an ethyl is added. CH₃CH₂MgBr bonds it to the C=O carbon and leaves an alkoxide. H₃O⁺ then protonates the alkoxide to the alcohol.",
          pv("every step run through rule A (alkoxide kept) and protonation"), 2, g.SYN)
    route(node, "u7-sy-route-ketone",
          "Make heptan-4-one from butanal. Add one step at a time.",
          "Four carbons became seven, and the product is a ketone, not an alcohol.",
          ("CCCC=O", "butanal"), ("CCCC(=O)CCC", "heptan-4-one"),
          3, ["prm", "h3o", "pcc"],
          "Add the missing propyl with CH₃CH₂CH₂MgBr, protonate the alkoxide with H₃O⁺ to give heptan-4-ol, then oxidise that CH-OH to the ketone with PCC. PCC works only once the O-H exists, so it comes last.",
          pv("every step run through rule A (alkoxide kept), protonation and Unit 5's PCC step"), 3, g.SYN)
    route(node, "u7-sy-route-protect",
          "Make 5-hydroxypentan-2-one from methyl 4-oxopentanoate. Add one step at a time.",
          "LiAlH₄ reduces a ketone as well as an ester.",
          (g.S["keto_ester"], "methyl 4-oxopentanoate"), ("CC(=O)CCCO", "5-hydroxypentan-2-one"),
          3, ["diol", "lah", "h3o"],
          "Protect the ketone as an acetal with the diol and acid. LiAlH₄ then reduces only the ester, to CH₂O⁻. H₃O⁺ protonates that alkoxide and opens the acetal, which brings the ketone back.",
          pv("every step run through rules C, R (LiAlH4, alkoxide kept) and H"), 3, g.SYN + g.PROT)
    # Round 2 rerun (10 Dec 2026, critic: Chad's ch. 19 works cross-chapter problems, e.g. 1-butanol to
    # heptan-4-one, benzene to 2-phenylpropan-2-ol, but-1-ene to propyl acetate). Same model, wider list:
    # the start is no longer a carbonyl, and the Grignard is made in the route.
    route(node, "u7-sy-route-ozone",
          "Make propyl acetate from but-1-ene. Add one step at a time.",
          "Four carbons in, but only three of them end up on the O of the ester.",
          ("C=CCC", "but-1-ene"), ("CCCOC(C)=O", "propyl acetate"),
          3, ["o3", "nabh4", "accl"],
          "O₃ then (CH₃)₂S cuts the C=C, leaving propanal and losing one carbon as H₂C=O. NaBH₄ reduces propanal to propan-1-ol. "
          "CH₃COCl with pyridine then puts the acetyl on that O-H, giving propyl acetate.",
          pv("every step run through ozonolysis (larger piece kept), rule R (NaBH4) and acetylation of the one OH"), 3, g.SYN)
    route(node, "u7-sy-route-wittig",
          "Make butylidenecyclohexane from cyclohexene. Add one step at a time.",
          "Work back from the target. Its C=C is where a C=O and an ylide joined.",
          ("C1=CCCCC1", "cyclohexene"), ("CCCC=C1CCCCC1", "butylidenecyclohexane"),
          3, ["hyd", "pcc", "ylide4"],
          "Work back: the C=C outside the ring is where a Wittig joined cyclohexanone to Ph₃P=CHCH₂CH₂CH₃. Cyclohexanone comes from cyclohexanol by PCC, "
          "and cyclohexanol from cyclohexene by acid and water. Forward: H₂SO₄ and H₂O, then PCC, then the ylide.",
          pv("every step run through Markovnikov hydration of the one C=C, Unit 5's PCC step and rule C with a butylidene"), 3, g.SYN)
    route(node, "u7-sy-route-aryl",
          "Make 2-phenylpropan-2-ol from benzene. Add one step at a time.",
          "The ring has to become the Grignard.",
          ("c1ccccc1", "benzene"), ("CC(C)(O)c1ccccc1", "2-phenylpropan-2-ol"),
          4, ["br2", "mg", "acetone", "h3o"],
          "Benzene has no handle, so Br₂ and FeBr₃ put a Br on the ring. Mg in ether turns the C-Br into C₆H₅MgBr. "
          "The Grignard adds to acetone's C=O, leaving an alkoxide, and H₃O⁺ protonates it to the tertiary alcohol.",
          pv("every step run through bromination of benzene, Mg insertion and rule A on the partner (alkoxide kept), then protonation"), 3, g.SYN)
    route(node, "u7-sy-route-butanol",
          "Make heptan-4-one from butan-1-ol. Add one step at a time.",
          "Four carbons became seven, and an alcohol has to become a C=O twice.",
          ("CCCCO", "butan-1-ol"), ("CCCC(=O)CCC", "heptan-4-one"),
          4, ["pcc", "prm", "h3o", "pcc"],
          "PCC stops a primary alcohol at the aldehyde, butanal. CH₃CH₂CH₂MgBr adds the missing three carbons and leaves an alkoxide, "
          "H₃O⁺ protonates it to heptan-4-ol, and PCC oxidises that secondary alcohol to the ketone.",
          pv("every step run through Unit 5's PCC step, rule A (alkoxide kept), protonation and PCC again"), 3, g.SYN)
    # Round 3 (10 Dec 2026, critic): Chad's Wittig retrosynthesis, cyclohexene to butylidenecyclohexane, and an
    # imine retrosynthesis. Work back from the target: the C=C came from a C=O and an ylide; the C=N from a C=O and an amine.
    route(node, "u7-sy-route-imine",
          "Make N-methylhexan-3-imine from butanal. Add one step at a time.",
          "Work back from the C=N. It came from a ketone and an amine, so first make the ketone.",
          ("CCCC=O", "butanal"), ("CCCC(=NC)CC", "N-methylhexan-3-imine"),
          4, ["etm", "h3o", "pcc", "mea"],
          "Work back: the C=N came from hexan-3-one and CH₃NH₂. Hexan-3-one is hexan-3-ol oxidised by PCC, and hexan-3-ol is butanal plus an ethyl Grignard. "
          "Forward: CH₃CH₂MgBr, H₃O⁺, PCC, then CH₃NH₂ with acid.",
          pv("every step run through rule A (alkoxide kept), protonation, Unit 5's PCC step and rule C with a primary amine"), 3, g.SYN)


# ---------------------------------------------------------------------------
# 3. The unit exam
# ---------------------------------------------------------------------------

# UNIT-7-PLAN "Unit exam sources", one list per stage. Swaps from the plan, each reversible:
#   u7-hyd-arrows, u7-imn-why-ph, u7-cj-why-nuc and u7-ex-space-u1-kvt were never built (u7-imn-why-ph waits
#   on the pH lesson), so u7-hyd-chloral, u7-imn-ring and u7-cj-phenyl fill the first three, and the plan's
#   fourth multistep item is the new route question u7-sy-route-ketone, which ends the exam.
#   The plan's four side-quest items (u7-can-crossed, u7-cyn-acid, u7-der-semi, u7-bv-tbu) lend through
#   EXAM_LENDS (beats/practice/pools.ts) instead; u7-fa-draw, u7-pro-ester, u7-ch2-acetal and u7-sy-carbons
#   take their four places, so every stage gives five items.
EXAM_SOURCES = [
    ["u7-grg-proton", "u7-hdr-nabh4-ester", "u7-fa-reverse", "u7-qa-space-u2-keq", "u7-fa-draw"],
    ["u7-hyd-chloral", "u7-acl-lactol", "u7-pro-grignard", "u7-qb-space-grg", "u7-pro-ester"],
    ["u7-imn-ring", "u7-imn-retro", "u7-enm-count", "u7-qc-space-u3-ch2", "u7-ch2-acetal"],
    ["u7-wit-retro", "u7-cj-phenyl", "u7-sy-start", "u7-sy-carbons", "u7-sy-route-ketone"],
]
SIDE_QUESTS = ("u7-mpv", "u7-cannizzaro", "u7-cyanohydrin", "u7-thioacetal", "u7-derivative-tests", "u7-ald-to-acid", "u7-hwe", "u7-bv")


def check_exam() -> None:
    where = {e.get("id") or e["beat"]["id"]: (node, e) for node, pool in g.POOLS.items() for e in pool}
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        g.fail("U7_EXAM_SOURCES must be 20 distinct ids")
    for x in flat:
        hit = where.get(x)
        if hit is None:
            g.fail(f"exam id {x} is not a pool entry")
            continue
        node, e = hit
        if node in SIDE_QUESTS:
            g.fail(f"exam id {x} is from the side quest {node}")
        item = e.get("item", {})
        levels = (item.get("beat") or item.get("spec") or {}).get("levels", [2])
        if min(levels) < 2:
            g.fail(f"exam id {x} is below level 2")
    if where.get(flat[-1], (None, {}))[1].get("item", {}).get("kind") != "route":
        g.fail("the exam's last list must end on a route question")


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    faces()
    routes()


def finish(module: types.ModuleType) -> None:
    _bind(module)
    check_exam()
