"""
Unit 5, the 5 Dec 2026 build (orgo2-dec04, piece units-4-5). A DRAFT, like every
entry in scripts/u5_pools.py, which imports this file and calls build_all() from
its own build(). Nothing here runs on its own.

WHAT IT ADDS, through u5_pools.py's own helpers and rules:

1. The pinacol worked example (UNIT-5-PLAN u5-pinacol). The plan's species,
   2-methylpentane-2,3-diol, needs a choice between H and ethyl moving, which
   rests on migratory aptitude (rule R refuses it, plan ASK). This one,
   2-methylbutane-1,2-diol, has only H on the carbon next door, so nothing is
   chosen by convention: the 3° OH leaves, an H moves, and the C-OH becomes C=O.
2. Sharpless epoxidation as one short optional lesson (owner default Q17): six
   items, easier first. The product constitution and its two faces come from
   RDKit (the allylic C=C found by SMARTS, O placed on each face in 3D, the
   configuration read back, the mirror image computed). What RDKit cannot
   derive, that the method needs an allylic OH and that one tartrate gives
   mostly one mirror image, is cited (SHARPLESS below). No item says which
   tartrate gives which mirror image.
3. The plan's five non-stereo drawings (u5-rx-draw, u5-dh-draw, u5-ox-draw, u5-am-draw,
   u5-cl-draw) as real "Draw it" items. Every stereo figure in Unit 5 draws its
   wedges from RDKit (audited: 79 figures, none missing); hard stereo answers
   stay "pick the drawn structure" (owner default Q11).
4. The plan's chosen 20-item unit exam, one list per stage, as U5_EXAM_SOURCES.
   Side quests stay off the base exam (the owner's 24 Oct rule); the plan's three
   side-quest items lend through EXAM_LENDS in beats/practice/pools.ts. Swaps from
   the plan, each reversible, are listed beside EXAM_SOURCES.
"""

from __future__ import annotations

import itertools
import types

import numpy as np
from rdkit import Chem

g: types.ModuleType  # u5_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


SHARPLESS = ("T. Katsuki, K. B. Sharpless, J. Am. Chem. Soc. 1980, 102, 5974 (Ti(OiPr)4, a dialkyl tartrate and TBHP "
             "epoxidise allylic alcohols, the OH being essential, with high ee; the tartrate's hand sets the face); "
             "T. Katsuki, V. S. Martin, Org. React. 1996, 48, 1 (review; the allylic C=C of geraniol is taken selectively)")
SH_REAGENTS = "Ti(OiPr)₄, TBHP, (+)-DET"
ALLYLIC = Chem.MolFromSmarts("[OX2H][CX4][CX3]=[CX3]")


# ---------------------------------------------------------------------------
# 1. The pinacol worked example
# ---------------------------------------------------------------------------

def pinacol_worked() -> None:
    node = "u5-pinacol"
    s = "CCC(C)(O)CO"
    prod, kind, cat = g.pinacol(s)
    if kind != "H" or cat != 3:
        g.fail(f"u5-pn-worked: expected an H shift onto a 3° cation, got {kind} onto {cat}°")
    g.pick(node, "u5-pn-worked", "Worked example. 2-Methylbutane-1,2-diol is heated with H₂SO₄. Pick the product.",
           [("ald", prod, "2-methylbutanal", "2-Methylbutanal",
             "The 3° OH leaves, an H moves over from the CH₂OH carbon, and that carbon's OH becomes C=O. It keeps one H, so it is an aldehyde."),
            ("ene", "CC=C(C)CO", "2-methylbut-2-en-1-ol", "2-Methylbut-2-en-1-ol",
             "Losing an H+ from the cation's other side gives this alkene. Here the O on the next carbon pushes in instead, which gives the C=O."),
            ("ket", "CCC(=O)CC", "pentan-3-one", "Pentan-3-one",
             "That would need the 1° OH to leave first, which gives a 1° cation. The OH on the 3° carbon is the one that leaves.")],
           [prod], "ald",
           "Worked example. Step 1: acid protonates an OH, and the one on the 3° carbon leaves as water, giving a 3° cation. "
           "Step 2: the carbon next door carries only H atoms and its OH, so an H moves over with its pair. "
           "Step 3: the + now sits on the carbon with the OH, and the O's lone pair makes a C=O. "
           "Step 4: H+ comes off the O. That carbon keeps one H, so the product is 2-methylbutanal.",
           g.prov("Rule R: the OH on the carbon with more carbon neighbours leaves; only H can move from the next carbon, "
                  "so no migratory aptitude is needed (the plan's own species needs one, plan ASK)", g.ROH),
           g.lead(s, "2-methylbutane-1,2-diol", "2-methylbutane-1,2-diol, H₂SO₄, heat"), level=0, concepts=g.REARR,
           brief="First step: decide which OH leaves: the one whose carbon has more carbon neighbours.")


# ---------------------------------------------------------------------------
# 2. Sharpless epoxidation
# ---------------------------------------------------------------------------

def allylic_epoxides(smi: str) -> list[str]:
    """Both faces of an O placed across the allylic C=C (found by SMARTS) in 3D, configurations read back."""
    m0 = g.mol(smi)
    hits = m0.GetSubstructMatches(ALLYLIC)
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} allylic C=C, expected one")
    out = []
    for face in (1.0, -1.0):
        m = g.embed(smi)
        _, c1, a, b = m.GetSubstructMatch(ALLYLIC)
        pa, pb = g.pos(m, a), g.pos(m, b)
        nrm = np.cross(pb - pa, g.pos(m, c1) - pa)
        nrm = face * nrm / np.linalg.norm(nrm)
        rw = Chem.RWMol(m)
        rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
        rw.GetBondBetweenAtoms(a, b).SetStereo(Chem.BondStereo.STEREONONE)
        o = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(a, o, Chem.BondType.SINGLE)
        rw.AddBond(b, o, Chem.BondType.SINGLE)
        rw.GetConformer().SetAtomPosition(o, ((pa + pb) / 2 + 1.2 * nrm).tolist())
        out.append(g.read_3d(rw))
    return g.stereo_set(out)


GERANIOL = "CC(C)=CCC/C(C)=C/CO"


def allylic_epoxide_flat(smi: str) -> str:
    """The allylic C=C (found by SMARTS) epoxidised by a graph edit, stereo left out. Also drawn by guide_u5.py."""
    m = g.mol(smi)
    hit = m.GetSubstructMatch(ALLYLIC)
    rw = Chem.RWMol(m)
    a, b = hit[2], hit[3]
    rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
    rw.GetBondBetweenAtoms(a, b).SetStereo(Chem.BondStereo.STEREONONE)
    o = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(a, o, Chem.BondType.SINGLE)
    rw.AddBond(b, o, Chem.BondType.SINGLE)
    return g.canon(Chem.MolToSmiles(rw.GetMol(), isomericSmiles=False))


def stereo_name(smi: str, template: str) -> str:
    """The R/S name by OPSIN round trip, as cip_name does, for a bracketed name. `template` holds {a} and {b}."""
    for x, y in itertools.product("RS", repeat=2):
        n = template.format(a=f"2{x}", b=f"3{y}")
        if g.opsin_smiles(n) == g.canon(smi):
            return n
    if not g.COLLECT:
        g.fail(f"no R/S combination of {template} reads back as {g.canon(smi)}")
    return template.format(a="2R", b="3R")


def new_centres(start: str, product: str) -> int:
    def count(s: str) -> int:
        return len(Chem.FindMolChiralCenters(g.mol(g.flat(s)), includeUnassigned=True, useLegacyImplementation=False))
    return count(product) - count(start)


def sharpless() -> None:
    node = "u5-sharpless"
    hexenol = "CCC/C=C/CO"
    ep = allylic_epoxides(hexenol)
    tpl = "[({a},{b})-3-propyloxiran-2-yl]methanol"

    # 1. Meet: which substrate.
    subs = {"allyl": "C/C=C/CO", "homo": "C=CCCO", "plain": "C/C=C/C"}
    fits = [k for k, s in subs.items() if g.mol(s).HasSubstructMatch(ALLYLIC)]
    g.mcq(node, "u5-sh-meet", "Sharpless epoxidation is built for one kind of alkene. Find the substrate it is built for.",
          [("allyl", "(E)-But-2-en-1-ol", "Its OH sits on the carbon right next to the C=C. That makes it an allylic alcohol, the substrate this method is built for."),
           ("homo", "But-3-en-1-ol", "Here the OH is two carbons from the C=C. Alcohols like this react much slower, with less control over which mirror image forms."),
           ("plain", "(E)-But-2-ene", "With no OH there is nothing to bind the titanium, so the method has nothing to hold on to.")],
          fits[0] if len(fits) == 1 else None, "allyl",
          "Sharpless epoxidation works on allylic alcohols: an OH on the carbon right next to a C=C. The OH binds the titanium, which then hands an O to that nearby C=C.",
          g.prov(f"allylic C=C found by SMARTS on each; the need for the allylic OH is cited: {SHARPLESS}", g.EPX),
          # The lead draws the O source, TBHP, never a substrate: drawing (E)-but-2-en-1-ol here made the
          # stem the same picture as tile A (critic, 10 Dec), so the item was answered by matching pictures.
          g.lead("CC(C)(C)OO", "tert-butyl hydroperoxide", "TBHP, the O source, with Ti(OiPr)₄ and (+)-DET"),
          tiles={k: g.nm(s, n) for k, s, n in (("allyl", subs["allyl"], "(E)-but-2-en-1-ol"), ("homo", subs["homo"], "but-3-en-1-ol"),
                                                 ("plain", subs["plain"], "(E)-but-2-ene"))},
          level=0, concepts=g.SYN)

    # 2. Count the new stereocentres.
    n = new_centres(hexenol, ep[0])
    g.mcq(node, "u5-sh-centres", "Sharpless turns (E)-hex-2-en-1-ol into an epoxy alcohol. Count its stereocentres.",
          [("two", "Two", "Both carbons of the old C=C now have four different groups: the ring O, the other ring carbon, H, and a chain."),
           ("one", "One", "Look at both ring carbons. Each carries an H, a chain, the O and the other ring carbon."),
           ("none", "None", "The ring carbons are sp³ now, each with four different groups, so both are stereocentres.")],
          {2: "two", 1: "one", 0: "none"}.get(n), "two",
          "Both alkene carbons become sp³ ring carbons, each with four different groups. That is two new stereocentres, so the product can form as two mirror images.",
          g.prov(f"RDKit stereocentre count, product minus start: {n}", g.EPX),
          g.lead(g.flat(ep[0]), "(3-propyloxiran-2-yl)methanol", "the epoxy alcohol"), concepts=g.SYN)

    # 3. Geraniol: which C=C.
    ger = GERANIOL
    near = allylic_epoxide_flat(ger)
    far = "CC1(C)OC1CCC(C)=CCO"
    both = "CC1(C)OC1CCC1(C)OC1CO"
    g.pick(node, "u5-sh-geraniol", "Geraniol has two C=C. Sharpless epoxidation reacts with one. Pick the product.",
           [("near", near, "[3-methyl-3-(4-methylpent-3-en-1-yl)oxiran-2-yl]methanol", "Epoxide beside the CH₂OH",
             "The OH binds the titanium, so the O goes to the C=C right next to it. The far C=C is left alone."),
            ("far", far, "5-(3,3-dimethyloxiran-2-yl)-3-methylpent-2-en-1-ol", "Epoxide at the far end",
             "mCPBA can reach that C=C, but Sharpless works through the OH, and this C=C is four carbons from it."),
            ("both", both, "[3-[2-(3,3-dimethyloxiran-2-yl)ethyl]-3-methyloxiran-2-yl]methanol", "Both C=C epoxidised",
             "Only one C=C has an OH beside it, so only one is reached.")],
           [near], "near",
           "Sharpless epoxidation reacts only with the allylic C=C, the one next to the OH, because the OH holds the titanium beside it. The other C=C in geraniol stays.",
           g.prov(f"the allylic C=C found by SMARTS and epoxidised by a graph edit (stereo left out of the drawing); cited: {SHARPLESS}", g.EPX),
           g.lead(ger, "(2E)-3,7-dimethylocta-2,6-dien-1-ol", f"geraniol + {SH_REAGENTS}"), flat_key=True, concepts=g.SYN)

    # 4. Why only the allylic C=C.
    g.mcq(node, "u5-sh-why-oh", "Explain why Sharpless epoxidation skips a C=C that is far from the OH.",
          [("ti", "The OH holds Ti beside the near C=C", "The OH bonds to titanium, which carries the peroxide. The O is handed to the C=C within reach, the one next to the OH."),
           ("rich", "The near C=C is more electron rich", "It is the reverse. The OH pulls electrons from the near C=C, so mCPBA prefers the far one. Sharpless still picks the near C=C because the OH holds the Ti there."),
           ("space", "The far C=C is too crowded", "The far C=C is no more crowded than the near one. It is simply out of the titanium's reach.")],
          "ti", "ti",
          "The allylic OH bonds to the titanium, and the titanium holds the peroxide. Only the C=C right next to the OH can take the O.",
          g.prov(f"a reason, cited: {SHARPLESS}", g.EPX),
          g.lead(ger, "(2E)-3,7-dimethylocta-2,6-dien-1-ol", "geraniol"), concepts=g.SYN)

    # 5. Against mCPBA.
    mc = g.add_across(hexenol, "epoxide")
    g.mcq(node, "u5-sh-vs-mcpba", "mCPBA and a Sharpless run both epoxidise (E)-hex-2-en-1-ol. Pick what Sharpless changes.",
          [("one", "Mostly one mirror image forms", "mCPBA reaches both faces equally, giving both mirror images 50:50. The chiral tartrate makes one face win."),
           ("cis", "The epoxide comes out cis", "Both reagents add the O in one step, so the trans C=C gives a trans epoxide either way."),
           ("diol", "A diol forms in place of the epoxide", "Sharpless stops at the epoxide, as mCPBA does. A diol needs water and acid or base later.")],
          "one" if g.describe_set(mc) == "enantiomers" and set(mc) == set(ep) else None, "one",
          "Both give the same trans epoxy alcohol. mCPBA adds to either face, so it gives a 50:50 pair of mirror images. The chiral tartrate makes one face react much faster, so one mirror image dominates.",
          g.prov(f"mCPBA set from both faces in 3D: {g.describe_set(mc)}, the same pair as the allylic epoxidation; the one-enantiomer outcome is cited: {SHARPLESS}", g.EPX),
          g.lead(hexenol, "(E)-hex-2-en-1-ol", "(E)-hex-2-en-1-ol"), concepts=g.SYN)

    # 6. Swap the tartrate: the mirror image, drawn with wedges.
    shown = ep[0]
    other = g.mirror(shown)
    cis = allylic_epoxides("CCC/C=C\\CO")[0]
    g.pick(node, "u5-sh-tartrate", "One tartrate gives the epoxide drawn. Now use the mirror-image tartrate. Pick the product.",
           [("mirror", other, stereo_name(other, tpl), "The mirror image",
             "A mirror-image catalyst does everything in mirror image, so it attacks the other face. Both wedges flip."),
            ("same", shown, stereo_name(shown, tpl), "The same epoxide",
             "The tartrate decides which face the O comes from. Swapping it swaps the face."),
            ("cis", cis, stereo_name(cis, tpl), "A cis epoxide",
             "The C=C was trans, and the O adds in one step, so the epoxide stays trans. Only the face changes.")],
           [other] if other != g.canon(shown) and other in ep else None, "mirror",
           "The tartrate's hand sets which face of the C=C takes the O. The mirror-image tartrate picks the other face, so the product is the mirror image of the one drawn: both wedges swap.",
           g.prov(f"both faces in 3D, configurations read back; the mirror image computed by RDKit; names by OPSIN round trip; "
                  f"which tartrate gives which face is not claimed; cited: {SHARPLESS}", g.EPX),
           g.lead(shown, stereo_name(shown, tpl), "with one tartrate"), concepts=g.SYN)


# ---------------------------------------------------------------------------
# 2b. The plan's non-stereo drawings (UNIT-5-PLAN u5-rx-draw, u5-dh-draw, u5-ox-draw, u5-am-draw, u5-cl-draw)
# ---------------------------------------------------------------------------
# Real "Draw it" items, graded on the standard InChI with stereo off, through u5_quizzes_nov30.draw (the shape
# u5-qa-draw already plays). None has a stereo answer, so owner default Q11 (hard stereo stays "pick the drawn
# structure") is untouched. The keypad has C, O, N and Br, so every answer uses only those. Species are ones no
# Unit 5 pool used before. Each is level 3 and plays last in its lesson.

def drawings() -> None:
    import u5_quizzes_nov30 as q
    q._bind(g)

    s = "CCC(C)C(C)O"
    c, o = g.the_oh(s)
    if g.shifted(g.mol(s), c)[2] != "H":
        g.fail("u5-rx-draw: the cation does not take a hydride")
    q.draw("u5-roh-rx", "u5-rx-draw", "Draw the major product of 3-methylpentan-2-ol with HBr.",
           g.lead(s, "3-methylpentan-2-ol", "3-methylpentan-2-ol + HBr"),
           g.sn1(s, c, o, "Br"), "3-bromo-3-methylpentane",
           "Water leaves and gives a 2° cation on C2. C3 holds an H and three carbons, so the H moves over and the cation becomes 3°. Bromide bonds to C3.",
           "Find the cation, then check the carbon next door for an H that can move.",
           "Step 1: HBr protonates the OH and water leaves, giving a 2° cation on C2. Step 2: C3 next door carries an H, so a hydride shift makes a 3° cation on C3. Step 3: bromide bonds to C3, giving 3-bromo-3-methylpentane.",
           g.prov("Rule C: hydride shift to the 3° carbon, bromide on the final cation carbon (UNIT-5-PLAN u5-rx-draw)", g.ROH),
           [("noshift", g.swap(s, c, o, "Br"), "2-bromo-3-methylpentane",
             "Br where the OH was means the cation stayed on C2. A 2° cation next to a carbon with an H shifts first.")],
           g.REARR)

    s = "CC1CCCCC1O"
    c, o = g.the_oh(s)
    shifted_set = g.e1(s, c, o)
    major = g.zaitsev(shifted_set)
    minor = [p for p in g.e1(s, c, o, allow_shift=False) if g.canon(p) != g.canon(major or "")]
    exo = [p for p in shifted_set if g.canon(p) != g.canon(major or "")]
    if major is None or len(minor) != 1 or len(exo) != 1:
        g.fail(f"u5-dh-draw: expected one major ring alkene, got {shifted_set}")
        major, minor, exo = s, [s], [s]
    q.draw("u5-dehydration", "u5-dh-draw", "Heat 2-methylcyclohexan-1-ol with H₂SO₄. Draw the major alkene.",
           g.lead(s, "2-methylcyclohexan-1-ol", "2-methylcyclohexan-1-ol, H₂SO₄, heat"),
           major, "1-methylcyclohex-1-ene",
           "The C=C ends up on the ring carbon that carries the methyl. With three carbons on it, that C=C is the most substituted.",
           "Make the cation, then pick the C=C with the most carbons on it.",
           "Step 1: acid protonates the OH and water leaves, giving a 2° cation on C1. Step 2: the H on C2 can move over, giving a 3° cation on C2. Step 3: an H leaves from a carbon beside the cation. Losing it from the ring makes the C=C with three carbons on it, 1-methylcyclohexene, the major alkene.",
           g.prov("Rules C and E: the E1 set with and without the hydride shift, ranked by Zaitsev (UNIT-5-PLAN u5-dh-draw)", g.ROH,
                  "Zaitsev: the most substituted alkene is major"),
           [("ring3", minor[0], "3-methylcyclohex-1-ene",
             "This C=C has only two carbons on it. The C=C beside the methyl carbon carries three, so it wins."),
            ("exo", exo[0], "methylidenecyclohexane",
             "Losing an H from the CH₃ gives this C=C, with two carbons on it. Losing one from the ring gives three.")],
           g.REARR)

    s = "CC(C)CCO"
    acid = g.oxidize(s, True)
    ald = g.oxidize(s, False)
    if len(acid) != 1 or len(ald) != 1:
        g.fail("u5-ox-draw: expected one Jones product and one PCC product")
        acid, ald = [s], [s]
    q.draw("u5-oxidation", "u5-ox-draw", "Jones reagent (CrO₃, H₂SO₄, water) oxidises 3-methylbutan-1-ol. Draw the product.",
           g.lead(s, "3-methylbutan-1-ol", "3-methylbutan-1-ol + Jones reagent"),
           acid[0], "3-methylbutanoic acid",
           "A 1° alcohol goes to the aldehyde first. In water the aldehyde forms a hydrate, which is oxidised again to the acid.",
           "Count how many times the C-OH carbon can be oxidised in water.",
           "Step 1: Jones takes the 1° alcohol to the aldehyde. Step 2: water adds to the C=O, giving a hydrate with an H still on that carbon. Step 3: Jones oxidises the hydrate, so the product is 3-methylbutanoic acid.",
           g.prov("Rule O: a strong oxidant in water goes on to the acid (UNIT-5-PLAN u5-ox-draw)", g.OXI),
           [("ald", ald[0], "3-methylbutanal",
             "The aldehyde is where PCC or a Swern stops. Jones runs in water, so it carries on to the acid.")],
           g.OXL)

    a = "C=CC(C)C"
    ether = g.markovnikov(a, "OCC", allow_shift=False)
    shifted_ether = g.markovnikov(a, "OCC", allow_shift=True)
    if g.canon(ether) == g.canon(shifted_ether):
        g.fail("u5-am-draw: the acid route should shift where mercury does not")
    q.draw("u5-alkoxymerc", "u5-am-draw", "3-Methylbut-1-ene: Hg(OAc)₂ in ethanol, then NaBH₄. Draw the product.",
           g.lead(a, "3-methylbut-1-ene", "3-methylbut-1-ene, Hg(OAc)₂, CH₃CH₂OH, then NaBH₄"),
           ether, "2-ethoxy-3-methylbutane",
           "Mercury bridges both alkene carbons, so no cation forms and nothing shifts. Ethanol adds to the more substituted carbon, C2.",
           "Ask whether a free cation ever forms. If not, the skeleton stays as drawn.",
           "Step 1: Hg²⁺ bridges C1 and C2, so no free cation forms. Step 2: ethanol attacks C2, the carbon that holds more of the + charge. Step 3: NaBH₄ swaps the mercury for H. The skeleton is unchanged: 2-ethoxy-3-methylbutane.",
           g.prov("Rule M without a shift (mercurinium bridge); the acid route's shifted ether is the miss (UNIT-5-PLAN u5-am-draw)", g.ETH,
                  "the mercurinium ion does not rearrange"),
           [("shift", shifted_ether, "2-ethoxy-2-methylbutane",
             "That ether needs an H to shift to a 3° cation, which happens with acid. Mercury makes no free cation, so nothing shifts.")],
           g.REARR)

    s = "COC1CCCCC1"
    one = g.ether_cleave(s, "I", excess=False)
    ring_oh = [p for p in one if "I" not in p]
    if len(ring_oh) != 1:
        g.fail(f"u5-cl-draw: expected one alcohol from one HI, got {one}")
        ring_oh = [s]
    q.draw("u5-cleavage", "u5-cl-draw", "Methoxycyclohexane meets one equivalent of HI. Draw the product that keeps the ring.",
           g.lead(s, "methoxycyclohexane", "methoxycyclohexane + 1 equiv HI"),
           ring_oh[0], "cyclohexan-1-ol",
           "Iodide attacks the CH₃ carbon, the less crowded side, by SN2. The O stays on the ring as an OH, and CH₃I is the other product.",
           "Find the less crowded carbon on the O. That is the one iodide attacks.",
           "Step 1: HI protonates the ether O. Step 2: iodide attacks the less crowded carbon, the CH₃, from behind. Step 3: the C-O bond to CH₃ breaks, so the ring keeps its O as cyclohexanol, and CH₃I forms.",
           g.prov("Rule X: SN2 at the methyl C-O with one equivalent of HI (UNIT-5-PLAN u5-cl-draw)", g.CLV),
           [("start", s, "methoxycyclohexane",
             "That is the ether you started with. One HI cuts the C-O bond to CH₃, so the ring carbon keeps an OH.")],
           g.LG)


# ---------------------------------------------------------------------------
# 3. The chosen 20-item exam
# ---------------------------------------------------------------------------

# The plan's list (UNIT-5-PLAN "Unit exam sources"), one list per stage, easier first within each. Swaps, each
# reversible: the side-quest items u5-pn-hshift, u5-sw-pair and u5-dc-keto-ald lend through EXAM_LENDS, and spine
# items take their places (u5-dh-hshift, u5-pg-why-acid, u5-syn-open-ox, the plan's own ASK to put a u5-synthesis
# route on the exam); u5-wl-e2 plays at L1, so its L2 partner u5-wl-why-e2 stands in; u5-cl-two and
# u5-ex-space-u3-fc were never built (u5-am-acid, u5-ep-draw).
EXAM_SOURCES: list[list[str]] = [
    ["u5-rx-shift", "u5-dh-pocl3", "u5-qa-space-u2-keq", "u5-ts-two-step", "u5-dh-hshift"],
    ["u5-ox-why-hydrate", "u5-wl-why-e2", "u5-pg-why-acid", "u5-wl-ring", "u5-pg-orthogonal"],
    ["u5-cl-sn1", "u5-am-acid", "u5-ep-select", "u5-qc-space-ox", "u5-ep-draw"],
    ["u5-ea-ring", "u5-eb-stereo", "u5-ad-same", "u5-qd-space-dh", "u5-syn-open-ox"],
]
SIDE_QUESTS = ("u5-appel", "u5-pinacol", "u5-swern", "u5-thiols", "u5-diol-cleave", "u5-sharpless")
EXAM_LENDS = {"u5-pinacol": ["u5-pn-hshift"], "u5-swern": ["u5-sw-pair"], "u5-diol-cleave": ["u5-dc-keto-ald"]}


def graded_level(e: dict) -> int:
    it = e.get("item", {})
    if e.get("__match__") or e.get("__ladder__"):
        return 2
    beat = it.get("beat") or it.get("spec") or {}
    return max(beat.get("levels", [0]))


def check_exam() -> None:
    where = {(e["beat"]["id"] if e.get("__match__") else e["id"]): (node, e) for node, pool in g.POOLS.items() for e in pool}
    flat_ids = [x for grp in EXAM_SOURCES for x in grp]
    if len(flat_ids) != 20 or len(set(flat_ids)) != 20:
        g.fail(f"U5_EXAM_SOURCES must be 20 distinct ids, has {len(flat_ids)}")
    for x in flat_ids:
        hit = where.get(x)
        if hit is None or hit[0] == "u5-exam":
            g.fail(f"exam id {x} is not a played pool entry")
            continue
        node, e = hit
        if node in SIDE_QUESTS:
            g.fail(f"exam id {x} is from the side quest {node}")
        if graded_level(e) < 2:
            g.fail(f"exam id {x} plays below level 2")
    for node, ids in EXAM_LENDS.items():
        for x in ids:
            if where.get(x, ("",))[0] != node:
                g.fail(f"lent id {x} is not in {node}")


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in (pinacol_worked, sharpless, drawings):
        try:
            fn()
        except Exception as exc:
            if module.COLLECT:
                continue
            g.fail(f"{fn.__name__}: {type(exc).__name__}: {exc}")
    if module.COLLECT:
        return
    pool = g.POOLS.get("u5-pinacol", [])
    hit = [e for e in pool if e.get("id") == "u5-pn-worked"]
    if hit:
        pool.remove(hit[0])
        pool.insert(0, hit[0])
    check_exam()
