"""
Unit 5, the 30 Nov 2026 build (UNIT-5-PLAN.md, Lessons). A DRAFT, like every
entry in scripts/u5_pools.py, which imports this file and calls build_all()
from its own build(). Nothing here runs on its own.

WHAT IT ADDS, all written into the same POOLS, VISUALS and TILES tables
through u5_pools.py's own helpers (mcq, pick, named, the rules S to R):

1. A worked example opening each lesson the plan gives one (17 of 18; the
   pinacol one waits on migratory aptitude, plan ASK). A worked example is an
   L0 question, as Unit 2 builds them: its brief is the plan's "first step"
   line and its explanation walks the steps.
2. The plan's NEW why items (u5-xx-why-*), each placed straight after the item
   it pairs with. u5-th-why-acid is not built: a thiol pKa is on no cited
   table (plan ASK, overview question 14).
3. The plan's stereo drawings (u5-ts-draw, u5-ep-draw, u5-eb-draw, u5-ea-draw,
   u5-sd-draw, u5-ad-draw) as "pick the drawn structure" at L2. That is the
   plan's own fallback while overview question 11 (does the drawing tool grade
   wedges) is open.
4. The new lesson u5-synthesis (plan, added 9 Nov): a worked route, the
   pretest, three order items, two produce items built as drawn picks (the
   game has no typed synthesis beat), the why item and the exam-rule mix-up.
   Every route is run step by step through the unit's rules (run_route).

Every answer is derived. Where a reason rests on a rule RDKit cannot check
(ring strain, the hydrate, the strong P=O, the bridged mercury ion), the
entry names it as an authored convention in its provenance.
"""

from __future__ import annotations

import types

from rdkit import Chem

import option_cards as oc

g: types.ModuleType  # u5_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module
    names = ("mcq", "pick", "named", "nm", "lead", "pair", "structure", "prov", "canon", "mol", "flat", "the_oh", "swap",
             "sn1", "sn2_3d", "e1", "zaitsev", "oxidize", "shifted", "cdeg", "add_across", "open_epoxide", "describe_set",
             "mirror", "cip_name", "epoxide_atoms", "tosylate", "tosylate_atoms", "o_alkylate", "williamson_ok",
             "silyl_off", "markovnikov", "ether_cleave", "diol_cleave", "pinacol", "opsin_smiles", "fixed", "set_h",
             "add_frag", "finish", "match_one", "hydroxyls", "alcohol_class", "balances", "fail", "s_oxidize", "s_level",
             "PKA_TABLE", "S", "MINUS", "TBS", "PPH3", "PPH3O",
             "ROH", "OXI", "PROT", "ETH", "CLV", "EPX", "EPO", "THI", "ALK", "CUT",
             "LG", "REARR", "OXL", "GEOM", "SYN", "PROTECT", "DEPROT")
    for n in names:
        globals()[n] = getattr(module, n)


def CPO_NAME() -> str:  # noqa: N802
    """Cyclopentene oxide's stereo name, found by OPSIN round trip (cis-fused, meso)."""
    return cip_name(add_across("C1=CCCC1", "epoxide")[0], "6-oxabicyclo[3.1.0]hexane", ("1", "5"))


def pka(site: str) -> str:
    """A course ladder pKa as the student reads it (true minus sign)."""
    return f"{PKA_TABLE[site]:g}".replace("-", MINUS)


def gap(high: str, low: str) -> str:
    """The subtraction the explanation shows, from the ladder."""
    d = PKA_TABLE[high] - PKA_TABLE[low]
    lo = pka(low)
    lo = f"({lo})" if PKA_TABLE[low] < 0 else lo
    return f"{pka(high)} {MINUS} {lo} = {d:g}"


def place(node: str, id: str, at: int) -> None:
    pool = g.POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    pool.insert(at if at >= 0 else len(pool) + 1 + at, hit[0])


def after(node: str, id: str, anchor: str) -> None:
    ids = [e.get("id") for e in g.POOLS[node] if e.get("id") != id]
    if anchor not in ids:
        fail(f"after: {anchor} not in {node}")
        return
    place(node, id, ids.index(anchor) + 1)


def cis_on_ring(smi: str, a_smarts: str, b_smarts: str) -> bool:
    """
    Read cis or trans for two ring substituents from a 3D conformer: for each
    ring carbon, which face (against the ring's mean plane) its substituent sits
    on, compared with the H on the same carbon. Nothing is typed.
    """
    import numpy as np
    m = Chem.AddHs(mol(smi))
    from rdkit.Chem import AllChem
    if AllChem.EmbedMolecule(m, randomSeed=7) != 0:
        raise ValueError(f"could not embed {smi}")
    conf = m.GetConformer()
    p = lambda i: np.array(list(conf.GetAtomPosition(i)))  # noqa: E731
    sub_a = m.GetSubstructMatch(Chem.MolFromSmarts(a_smarts))
    sub_b = m.GetSubstructMatch(Chem.MolFromSmarts(b_smarts))
    ring = [r for r in m.GetRingInfo().AtomRings() if sub_a[0] in r and sub_b[0] in r][0]
    pts = np.array([p(i) for i in ring])
    centre = pts.mean(axis=0)
    _, _, vt = np.linalg.svd(pts - centre)
    nrm = vt[2]

    def face(c: int, s: int) -> float:
        h = [n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetAtomicNum() == 1]
        if not h:
            raise ValueError(f"{smi}: ring carbon {c} has no H to compare against")
        return float(np.dot(p(s) - p(h[0]), nrm))

    return (face(sub_a[0], sub_a[1]) > 0) == (face(sub_b[0], sub_b[1]) > 0)


# ---------------------------------------------------------------------------
# Worked examples (L0, first in each lesson)
# ---------------------------------------------------------------------------

def worked_items() -> list:
    def rx() -> None:
        node = "u5-roh-rx"
        s = opsin_smiles("(S)-pentan-2-ol")
        c, o = the_oh(s)
        inv, ret = sn2_3d(s, c, o, "Br"), sn2_3d(s, c, o, "Br", invert=False)
        pick(node, "u5-rx-worked", "Worked example. (S)-Pentan-2-ol meets PBr₃. Follow its stereocentre.",
             [("inv", inv, cip_name(inv, "2-bromopentane", ("2",)), "(R)-2-Bromopentane",
               "No cation forms with PBr₃. Bromide comes in from behind as the activated O leaves, so the three other groups flip and S becomes R."),
              ("ret", ret, cip_name(ret, "2-bromopentane", ("2",)), "(S)-2-Bromopentane",
               "Keeping S would need bromide to arrive on the same side the O leaves. Backside attack puts it on the far side."),
              ("shift", "CCC(Br)CC", "3-bromopentane", "3-Bromopentane",
               "Br on C3 would need a cation that moved. PBr₃ makes no cation, and a move from one 2° carbon to another gains nothing anyway.")],
             [inv], "inv",
             "Worked example. Step 1: the carbon is 2°, so HBr could make a cation, but PBr₃ never does. Step 2: the O bonds to P and becomes a leaving group. Step 3: bromide attacks the back of that carbon as the O leaves. Step 4: the other three groups fold over, so (S) comes out as (R)-2-bromopentane.",
             prov("Rule S: Br placed behind the leaving O on a 3D conformer, configuration read back; the start built from its OPSIN name", ROH),
             lead(s, "(S)-pentan-2-ol", "(S)-pentan-2-ol + PBr₃"), level=0, concepts=LG,
             brief="First step: ask whether a cation can form. HBr on a 2° carbon can make one. PBr₃ never does.")

    def ts() -> None:
        node = "u5-tosylate"
        s = opsin_smiles("cis-4-tert-butylcyclohexan-1-ol")
        if not cis_on_ring(s, "[CX4;R][OX2H]", "[CX4;R][CX4](C)(C)C"):
            fail("u5-ts-worked: the start does not read cis in 3D")
        ots = tosylate(s)
        c, o = tosylate_atoms(ots)
        inv, ret = canon(sn2_3d(ots, c, o, "C#N")), canon(sn2_3d(ots, c, o, "C#N", invert=False))
        if cis_on_ring(inv, "[CX4;R]C#N", "[CX4;R][CX4](C)(C)C"):
            fail("u5-ts-worked: the derived nitrile does not read trans in 3D")
        pick(node, "u5-ts-worked", "Worked example. cis-4-tert-Butylcyclohexanol: TsCl and pyridine, then NaCN.",
             [("trans", inv, "trans-4-tert-butylcyclohexane-1-carbonitrile", "trans nitrile",
               "TsCl bonds to the O, so the tosylate is still cis. Cyanide then attacks from the face opposite the tosylate, which leaves CN trans to the tert-butyl."),
              ("cis", ret, "cis-4-tert-butylcyclohexane-1-carbonitrile", "cis nitrile",
               "Cis would mean no inversion at all. Tosylation keeps the carbon, but the SN2 step flips it."),
              ("ene", "CC(C)(C)C1CC=CCC1", "4-tert-butylcyclohex-1-ene", "4-tert-Butylcyclohexene",
               "Cyanide in DMSO is a strong nucleophile, and the tosylate carbon is open enough for SN2. The plan here is substitution.")],
             [inv], "trans",
             "Worked example. Step 1: TsCl bonds to the O. Only the O-H breaks, so the ring carbon keeps its groups and the tosylate is still cis. Step 2: cyanide attacks that carbon from the face opposite the tosylate. Step 3: the carbon inverts, so CN ends up trans to the tert-butyl group.",
             prov("Rule T then rule S: tosylate on O, cyanide placed behind the C-O in 3D; cis and trans read from the 3D ring faces and by OPSIN", ROH),
             lead(s, "cis-4-tert-butylcyclohexan-1-ol", "cis-4-tert-butylcyclohexanol"), level=0, concepts=LG,
             brief="First step: find the bond that breaks. Making the tosylate breaks O-H, so the carbon keeps its groups.")

    def dh() -> None:
        node = "u5-dehydration"
        s = "CCC(C)(O)CC"
        c, o = the_oh(s)
        if shifted(mol(s), c)[2] != "none":
            fail("u5-dh-worked: the cation shifts, the plan says it does not")
        enes = e1(s, c, o)
        major = zaitsev(enes)
        minor = [x for x in enes if x != major]
        pick(node, "u5-dh-worked", "Worked example. 3-Methylpentan-3-ol is heated with H₂SO₄. Pick the major alkene.",
             [("major", major, "3-methylpent-2-ene", "3-Methylpent-2-ene",
               "The cation is already 3°, so nothing shifts. Of the two alkenes it can give, this C=C carries three carbons, the most."),
              ("minor", minor[0] if minor else "C=C(CC)CC", "2-ethylbut-1-ene", "2-Ethylbut-1-ene",
               "This alkene forms too, but its C=C carries only two carbons. The one with more carbons on the C=C is the major one."),
              ("far", "C=CC(C)CC", "3-methylpent-1-ene", "3-Methylpent-1-ene",
               "A C=C here would need the H to leave from a carbon two away from the cation. The H always leaves from the carbon next door.")],
             [major] if major else None, "major",
             "Worked example. Step 1: the OH sits on a 3° carbon, so the cation is 3° and nothing shifts. Step 2: list the alkenes the cation can give by losing an H from a neighbour: 3-methylpent-2-ene and 2-ethylbut-1-ene. Step 3: count carbons on each C=C, three against two. Step 4: the major one is 3-methylpent-2-ene.",
             prov("Rule C: every beta H loss from the cation enumerated, the alkene with most carbons on the C=C taken", ROH,
                  "Zaitsev: the alkene with more carbons on the C=C is the major product. E and Z of 3-methylpent-2-ene are not asked (plan ASK)"),
             lead(s, "3-methylpentan-3-ol", "3-methylpentan-3-ol, H₂SO₄, heat"), level=0, concepts=REARR,
             brief="First step: find the cation. Then ask whether a neighbour's H or CH₃ can move to make it more substituted.")

    def ox() -> None:
        node = "u5-oxidation"
        s = "CC(C)CCO"
        jones, pcc = oxidize(s, True), oxidize(s, False)
        pick(node, "u5-ox-worked", "Worked example. 3-Methylbutan-1-ol meets Jones reagent, in water. Pick the product.",
             [("acid", jones[0], "3-methylbutanoic acid", "3-Methylbutanoic acid",
               "The C-OH carbon has two H, so it can climb two rungs. In water the aldehyde becomes a hydrate with a new C-OH, and Jones oxidises that too."),
              ("ald", pcc[0], "3-methylbutanal", "3-Methylbutanal",
               "That is where PCC in dry CH₂Cl₂ stops. Jones runs in water, which lets the aldehyde go one rung further."),
              ("none", s, "3-methylbutan-1-ol", "No reaction",
               "The C-OH carbon carries two H. A carbon with any H on it can be oxidised.")],
             jones, "acid",
             "Worked example. Step 1: count the H on the C-OH carbon. It has two, so it can go up twice. Step 2: PCC would stop at 3-methylbutanal. Step 3: Jones runs in water, where the aldehyde adds water to a hydrate, whose carbon still has an H. Step 4: that is oxidised again, giving 3-methylbutanoic acid.",
             prov("Rule O: a strong aqueous oxidant takes a primary alcohol on to the acid", OXI,
                  "Jones is a strong aqueous oxidant and PCC a mild one (course equivalence table, COURSE-OUTLINE-ORGO2 section 6); the aldehyde forms a hydrate in water"),
             lead(s, "3-methylbutan-1-ol", "3-methylbutan-1-ol + Jones"), level=0, concepts=OXL,
             brief="First step: count the H atoms on the carbon that holds the OH.")

    def wl() -> None:
        node = "u5-williamson"
        routes = {"good": ("CC(C)[O-]", "CCBr"), "bad": ("CC[O-]", "CC(C)Br"), "two": ("CC(C)[O-]", "CC(C)Br")}
        ok = [k for k, (alk, hal) in routes.items() if williamson_ok(alk, hal)]
        mcq(node, "u5-wl-worked", "Worked example. Plan 2-ethoxypropane. Pick the pair of partners.",
            [("good", "Sodium propan-2-olate and CH₃CH₂Br",
              "Cut the C-O bond to the ethyl. The halide carbon is then a CH₂, a 1° carbon, so SN2 works cleanly."),
             ("bad", "Sodium ethoxide and 2-bromopropane",
              "Cut the other way, the halide carbon is 2°. Ethoxide is a strong base, so E2 competes and propene forms."),
             ("two", "Sodium propan-2-olate and 2-bromopropane",
              "This pair would give 2-isopropoxypropane, not the target, and its halide carbon is 2° as well.")],
            ok[0] if len(ok) == 1 else None, "good",
            "Worked example. Step 1: cut the ether at each C-O bond on paper. Step 2: one cut gives propan-2-olate plus bromoethane, the other ethoxide plus 2-bromopropane. Step 3: the bromoethane carbon is 1°, so SN2 works. The 2-bromopropane carbon is 2°, so E2 competes. Step 4: choose propan-2-olate and bromoethane, making the alkoxide with NaH first.",
            prov("Rule W: each cut's halide carbon classed by carbon neighbours", ETH),
            lead("CCOC(C)C", "2-ethoxypropane", "the target, 2-ethoxypropane"), level=0, concepts=DEPROT,
            brief="First step: cut the ether at each C-O bond and ask which halide carbon is less crowded.",
            tiles={"good": oc.together(named(routes["good"][0], "propan-2-olate"), named(routes["good"][1], "bromoethane")),
                   "bad": oc.together(named(routes["bad"][0], "ethoxide"), named(routes["bad"][1], "2-bromopropane")),
                   "two": oc.together(named(routes["two"][0], "propan-2-olate"), named(routes["two"][1], "2-bromopropane"))})

    def pg() -> None:
        node = "u5-protecting"
        s = "C#CCCCCO"
        oh, ch = PKA_TABLE["alcohol"], PKA_TABLE["terminal_alkyne_ch"]
        first = "tbs" if oh < ch else "nanh2"
        mcq(node, "u5-pg-worked", "Worked example. Hex-5-yn-1-ol must gain a CH₃ on the alkyne end. Pick step 1.",
            [("tbs", "TBSCl and imidazole, to mask the OH",
              f"The O-H (pKa {pka('alcohol')}) is more acidic than the alkyne C-H (pKa {pka('terminal_alkyne_ch')}). Mask it first, or NaNH₂ takes it."),
             ("nanh2", "NaNH₂, then CH₃I",
              "NaNH₂ takes the most acidic H first, and that is the O-H, not the alkyne C-H. CH₃I would then methylate the oxygen."),
             ("tbaf", "TBAF, to free the OH",
              "TBAF takes a silyl group off. There is none on yet, so it has nothing to do here.")],
            first, "tbs",
            f"Worked example. Step 1: find the most acidic H. The O-H has pKa {pka('alcohol')} and the alkyne C-H has pKa {pka('terminal_alkyne_ch')}, and {gap('terminal_alkyne_ch', 'alcohol')}, so the O-H is far more acidic and NaNH₂ would take it first. Step 2: mask it with TBSCl and imidazole. Step 3: NaNH₂ then CH₃I methylates the alkyne. Step 4: TBAF takes the TBS off.",
            prov("acidity read from the course pKa ladder (packages/curriculum/src/pka.ts)", PROT),
            lead(s, "hex-5-yn-1-ol", "hex-5-yn-1-ol, goal hept-5-yn-1-ol"), level=0, concepts=PROTECT,
            brief=f"O-H pKa {pka('alcohol')}. Alkyne C-H pKa {pka('terminal_alkyne_ch')}. The base takes the most acidic H first.")

    def ep() -> None:
        node = "u5-epoxidation"
        z = opsin_smiles("(Z)-hex-3-ene")
        e = opsin_smiles("(E)-hex-3-ene")
        cis, trans = add_across(z, "epoxide"), add_across(e, "epoxide")
        if describe_set(cis) != "meso" or describe_set(trans) != "enantiomers":
            fail(f"u5-ep-worked: sets read {describe_set(cis)} and {describe_set(trans)}")
        pick(node, "u5-ep-worked", "Worked example. (Z)-Hex-3-ene meets mCPBA. Keep track of the two ethyls.",
             [("cis", cis[0], cip_name(cis[0], "2,3-diethyloxirane", ("2", "3")), "cis-2,3-Diethyloxirane",
               "Both C-O bonds form at once on one face, so the ethyls that started cis stay cis. The product has a mirror plane, so it is one meso compound."),
              ("trans", trans[0], cip_name(trans[0], "2,3-diethyloxirane", ("2", "3")), "trans-2,3-Diethyloxirane",
               "This one comes from (E)-hex-3-ene. A one-step addition gives the C-C bond no time to turn."),
              ("one", "CCC(=O)CCC", "hexan-3-one", "Hexan-3-one",
               "The peracid bonds one O to both alkene carbons. No C=O forms.")],
             cis, "cis",
             "Worked example. Step 1: mCPBA hands one O to the C=C, on one face, both bonds at once. Step 2: the two ethyls cannot swap sides, so they stay cis. Step 3: the product is cis-2,3-diethyloxirane, a single meso compound. Step 4: (E)-hex-3-ene would give the trans epoxide, with its mirror image.",
             prov("O placed on each face of the alkene in 3D, configuration read back; meso by comparing mirror images", EPX),
             lead(z, "(Z)-hex-3-ene", "(Z)-hex-3-ene + mCPBA"), level=0, concepts=SYN,
             brief="First step: note whether the groups on the C=C are cis or trans. The epoxide keeps it.")

    def ea() -> None:
        node = "u5-ep-acid"
        s = "CC1OC1(C)C"
        acid, base = open_epoxide(s, True, "OC"), open_epoxide(s, False, "OC")
        pick(node, "u5-ea-worked", "Worked example. 2,2,3-Trimethyloxirane in CH₃OH with a trace of H₂SO₄.",
             [("acid", flat(acid[0]), "3-methoxy-3-methylbutan-2-ol", "3-Methoxy-3-methylbutan-2-ol",
               "Acid protonates the O. The 3° carbon carries more of the + charge, so methanol attacks it from behind and OCH₃ ends there."),
              ("base", flat(base[0]), "3-methoxy-2-methylbutan-2-ol", "3-Methoxy-2-methylbutan-2-ol",
               "NaOCH₃ would give this, by SN2 at the less crowded carbon. With acid, charge decides instead."),
              ("diol", "CC(O)C(C)(C)O", "2-methylbutane-2,3-diol", "2-Methylbutane-2,3-diol",
               "The nucleophile is the solvent, methanol, so the new group is OCH₃, not OH.")],
             acid, "acid",
             "Worked example. Step 1: acid protonates the epoxide O. Step 2: the 3° carbon holds the growing + charge best. Step 3: methanol attacks that carbon from behind. Step 4: a proton comes off, giving 3-methoxy-3-methylbutan-2-ol. With NaOCH₃ the OCH₃ would go to the other carbon.",
             prov("Rule E: acid sends the nucleophile to the carbon with more carbon neighbours; constitution compared", EPO),
             lead(s, "2,2,3-trimethyloxirane", "2,2,3-trimethyloxirane + CH₃OH, H⁺"), level=0, concepts=GEOM, flat_key=True,
             brief="First step: acid or base. With acid, the O is protonated first and the more substituted carbon is attacked.")

    def eb() -> None:
        node = "u5-ep-base"
        s = opsin_smiles("(R)-2-propyloxirane")
        keep = open_epoxide(s, False, "OCC", racemic=False)
        other = open_epoxide(s, True, "OCC", racemic=False)
        pick(node, "u5-eb-worked", "Worked example. (R)-2-Propyloxirane meets NaOCH₂CH₃ in ethanol.",
             [("keep", keep[0], cip_name(keep[0], "1-ethoxypentan-2-ol", ("2",)), "(R)-1-Ethoxypentan-2-ol",
               "Ethoxide attacks the open CH₂ end. That carbon is not a stereocentre, so the stereocentre's bonds never break and it keeps its arrangement."),
              ("inv", mirror(keep[0]), cip_name(mirror(keep[0]), "1-ethoxypentan-2-ol", ("2",)), "(S)-1-Ethoxypentan-2-ol",
               "Only the attacked carbon can flip, and that is the CH₂. The stereocentre is a bystander."),
              ("more", other[0], cip_name(other[0], "2-ethoxypentan-1-ol", ("2",)), "2-Ethoxypentan-1-ol",
               "OCH₂CH₃ on the CH is the acid pattern. A strong base goes to the less crowded carbon.")],
             keep, "keep",
             "Worked example. Step 1: ethoxide is strong and charged, so it goes to the less crowded CH₂ end. Step 2: that carbon is not a stereocentre, so the stereocentre's bonds are untouched. Step 3: the alkoxide formed takes a proton from ethanol. Step 4: the product is (R)-1-ethoxypentan-2-ol.",
             prov("Rule E run on the single (R) enantiomer in 3D, configuration read back; the start built from its OPSIN name", EPO),
             lead(s, cip_name(s, "2-propyloxirane", ("2",)), "(R)-2-propyloxirane + NaOCH₂CH₃"), level=0, concepts=GEOM,
             brief="First step: is the nucleophile strong and charged. Then it goes to the less crowded carbon.")

    def sd() -> None:
        node = "u5-syn-diol"
        s = "C1=CCCC1"
        syn, anti = add_across(s, "syn"), add_across(s, "anti")
        if describe_set(syn) != "meso":
            fail("u5-sd-worked: the syn diol does not read meso")
        pick(node, "u5-sd-worked", "Worked example. Cyclopentene meets OsO₄, then NMO. Place both OH groups.",
             [("cis", syn[0], cip_name(syn[0], "cyclopentane-1,2-diol"), "cis-Cyclopentane-1,2-diol",
               "The osmium bridges one face of the C=C and hands both O over from that side. Both OH end on one face, and the product is meso."),
              ("trans", anti[0], cip_name(anti[0], "cyclopentane-1,2-diol"), "trans-Cyclopentane-1,2-diol",
               "Trans comes from mCPBA then H₃O⁺. OsO₄ delivers both O together from one face."),
              ("ep", add_across(s, "epoxide")[0], CPO_NAME(), "Cyclopentene oxide",
               "One bridging O is what a peracid gives. OsO₄ puts an OH on each carbon.")],
             syn, "cis",
             "Worked example. Step 1: OsO₄ bridges the C=C from one face as a cyclic osmate ester. Step 2: both O sit on that face, so both OH end there. Step 3: the product is cis-cyclopentane-1,2-diol. It has a mirror plane, so it is one meso compound.",
             prov("two OH placed on one face of the C=C in 3D, both faces run; meso read back by comparing mirror images", ALK),
             lead(s, "cyclopentene", "cyclopentene + OsO₄, NMO"), level=0, concepts=SYN,
             brief="First step: both oxygens come from one face. Mark that face.")

    def ad() -> None:
        node = "u5-anti-diol"
        s = "C1=CCCC1"
        syn, anti = add_across(s, "syn"), add_across(s, "anti")
        via = open_epoxide(add_across(s, "epoxide")[0], True, "O")
        if via != anti or describe_set(anti) != "enantiomers":
            fail(f"u5-ad-worked: epoxide route gives {via}, anti gives {anti}")
        pick(node, "u5-ad-worked", "Worked example. Cyclopentene: mCPBA, then H₃O⁺. The product forms with its mirror image.",
             [("trans", anti[0], cip_name(anti[0], "cyclopentane-1,2-diol"), "trans-Cyclopentane-1,2-diol",
               "The epoxide O sits on one face. Water opens the protonated epoxide from the other face, so the two OH end trans."),
              ("cis", syn[0], cip_name(syn[0], "cyclopentane-1,2-diol"), "cis-Cyclopentane-1,2-diol",
               "Cis is the OsO₄ answer, the matched pair of this route. Opening an epoxide comes from behind."),
              ("ep", add_across(s, "epoxide")[0], CPO_NAME(), "Cyclopentene oxide",
               "That is where step one stops. H₃O⁺ still has to open it.")],
             anti, "trans",
             "Worked example. Step 1: mCPBA puts the O on one face. Step 2: acid protonates it, and water attacks either carbon from behind. Step 3: the two OH end on opposite faces, trans-cyclopentane-1,2-diol, formed with its mirror image. Step 4: set it beside OsO₄ on the same alkene, which gives the cis diol.",
             prov("epoxide built in 3D then opened from the back; matches anti OH placement; enantiomers read by mirror comparison", ALK),
             lead(s, "cyclopentene", "cyclopentene, mCPBA, then H₃O⁺"), level=0, concepts=GEOM,
             brief="First step: the epoxide's O and the incoming water end on opposite faces.")

    def ap() -> None:
        node = "u5-appel"
        s = "OCC1CCCC1"
        c, o = the_oh(s)
        prod = swap(s, c, o, "Br")
        pick(node, "u5-ap-worked", "Worked example. Cyclopentylmethanol meets CBr₄ and PPh₃.",
             [("br", prod, "(bromomethyl)cyclopentane", "(Bromomethyl)cyclopentane",
               "The O bonds to phosphorus and becomes a leaving group. Bromide pushes it out from behind at the same CH₂, and no cation ever forms."),
              ("shift", "CC1(Br)CCCC1", "1-bromo-1-methylcyclopentane", "1-Bromo-1-methylcyclopentane",
               "Br on the ring carbon would need a cation that shifted. The Appel reaction makes none."),
              ("ene", "C=C1CCCC1", "methylidenecyclopentane", "Methylenecyclopentane",
               "Nothing here is a strong base. The Appel reaction substitutes.")],
             [prod], "br",
             "Worked example. Step 1: PPh₃ and CBr₄ make the O a leaving group on phosphorus. Step 2: the carbon has not moved yet. Step 3: bromide attacks the CH₂ from behind as the O leaves with phosphorus. Step 4: the product is (bromomethyl)cyclopentane, and Ph₃P=O and CHBr₃ are the byproducts.",
             prov("Rule S: OH swapped for Br at the same carbon by SN2", ROH),
             lead(s, "cyclopentylmethanol", "cyclopentylmethanol + CBr₄, PPh₃"), level=0, concepts=LG,
             brief="First step: the O bonds to phosphorus. The carbon has not moved yet.")

    def sw() -> None:
        node = "u5-swern"
        s = "CCC(O)CC"
        got = oxidize(s, False)
        pick(node, "u5-sw-worked", "Worked example. Pentan-3-ol meets Dess-Martin periodinane in CH₂Cl₂.",
             [("ket", got[0], "pentan-3-one", "Pentan-3-one",
               "The C-OH carbon has one H, so it can climb one rung, to the ketone. Dess-Martin is a one-rung oxidant."),
              ("none", s, "pentan-3-ol", "No reaction",
               "No reaction is the answer for a 3° alcohol. This carbon still carries one H."),
              ("ene", "CC=CCC", "pent-2-ene", "Pent-2-ene",
               "Dess-Martin oxidises. Nothing here removes water to make an alkene.")],
             got, "ket",
             "Worked example. Step 1: count the H on the C-OH carbon. Pentan-3-ol has one. Step 2: Dess-Martin moves that carbon up one rung. Step 3: one H means one rung is all there is, so the product is pentan-3-one, the same ketone PCC would give.",
             prov("Rule O: a mild oxidant moves a C-OH carbon with an H up one level", OXI,
                  "Dess-Martin is a mild one-rung oxidant (course equivalence table, COURSE-OUTLINE-ORGO2 section 6)"),
             lead(s, "pentan-3-ol", "pentan-3-ol + Dess-Martin"), level=0, concepts=OXL,
             brief="First step: count the H atoms on the C-OH carbon, as with PCC.")

    def am() -> None:
        node = "u5-alkoxymerc"
        s = "C=CC(C)C"
        hg, acid = markovnikov(s, "OCC", False), markovnikov(s, "OCC", True)
        if canon(hg) == canon(acid):
            fail("u5-am-worked: the two routes give one product")
        pick(node, "u5-am-worked", "Worked example. 3-Methylbut-1-ene: Hg(OAc)₂ in ethanol, then NaBH₄.",
             [("hg", hg, "2-ethoxy-3-methylbutane", "2-Ethoxy-3-methylbutane",
               "Mercury bridges the C=C, so no free cation forms and nothing moves. Ethanol attacks the more substituted carbon, C2."),
              ("acid", acid, "2-ethoxy-2-methylbutane", "2-Ethoxy-2-methylbutane",
               "This is the acid route. A free 2° cation takes a hydride from C3 and becomes 3°. The mercury route has no free cation."),
              ("anti", "CCOCCC(C)C", "1-ethoxy-3-methylbutane", "1-Ethoxy-3-methylbutane",
               "OEt on the end carbon is the anti-Markovnikov pattern. The alcohol attacks the carbon that holds more + charge.")],
             [hg], "hg",
             "Worked example. Step 1: decide whether a free cation forms. Mercury bridges both carbons, so it does not. Step 2: ethanol attacks C2, the more substituted carbon. Step 3: NaBH₄ swaps Hg for H. Step 4: the product is 2-ethoxy-3-methylbutane. Ethanol with H₂SO₄ would shift and give 2-ethoxy-2-methylbutane.",
             prov("Rule M: OR to the more substituted alkene carbon, no shift; the acid route runs rule C's shift", ETH),
             lead(s, "3-methylbut-1-ene", "3-methylbut-1-ene, Hg(OAc)₂, EtOH"), level=0, concepts=REARR,
             brief="First step: decide whether a free cation forms. Acid makes one. Mercury does not.")

    def cl() -> None:
        node = "u5-cleavage"
        s = "CCOC(C)C"
        one = ether_cleave(s, "I", excess=False)
        sets = {"sn2": ["CCI", "CC(C)O"], "big": ["CC(C)I", "CCO"], "both": ["CCI", "CC(C)I"]}
        hit = [k for k, v in sets.items() if sorted(canon(x) for x in v) == sorted(canon(x) for x in one)]
        mcq(node, "u5-cl-worked", "Worked example. 2-Ethoxypropane is heated with one equivalent of HI.",
            [("sn2", "Iodoethane and propan-2-ol",
              "Neither carbon on the O can hold a cation well, so iodide does SN2 at the less crowded one, the ethyl CH₂."),
             ("big", "2-Iodopropane and ethanol",
              "That cuts the bond to the 2° carbon. Without a 3° or benzylic carbon, iodide goes to the less crowded side."),
             ("both", "Iodoethane and 2-iodopropane",
              "Two halides need excess HI, which turns the alcohol into a halide as well. Here there is one equivalent.")],
            hit[0] if len(hit) == 1 else None, "sn2",
            "Worked example. Step 1: HI protonates the ether O. Step 2: check for SN1. Neither carbon is 3° or benzylic. Step 3: so iodide attacks the less crowded carbon, the ethyl CH₂, giving iodoethane and propan-2-ol. Step 4: with excess HI, propan-2-ol would go on to 2-iodopropane.",
            prov("Rule X: one equivalent cuts the C-O bond to the least substituted carbon when none is tertiary", CLV,
                 "HI cleaves by SN1 at a tertiary carbon and by SN2 at the least substituted one otherwise"),
            lead(s, "2-ethoxypropane", "2-ethoxypropane + HI"), level=0, concepts=LG,
            brief="First step: check for SN1. Is either carbon on the O 3° or benzylic.",
            tiles={"sn2": oc.together(named(sets["sn2"][0], "iodoethane"), named(sets["sn2"][1], "propan-2-ol")),
                   "big": oc.together(named(sets["big"][0], "2-iodopropane"), named(sets["big"][1], "ethanol")),
                   "both": oc.together(named(sets["both"][0], "iodoethane"), named(sets["both"][1], "2-iodopropane"))})

    def dc() -> None:
        node = "u5-diol-cleave"
        s = "OC1CCCC1O"
        got = diol_cleave(s)
        pick(node, "u5-dc-worked", "Worked example. Cyclopentane-1,2-diol meets HIO₄.",
             [("chain", got[0], "pentanedial", "Pentanedial",
               "The cut breaks the ring bond between the two C-OH carbons. Each becomes a CHO, and the ring opens to one chain with two ends."),
              ("ketone", "O=C1CCCC1", "cyclopentanone", "Cyclopentanone",
               "HIO₄ cuts the C-C bond between the OH carbons. A ring that keeps all its bonds has not been cut."),
              ("diol", "OCCCCCO", "pentane-1,5-diol", "Pentane-1,5-diol",
               "The two carbons that held OH become C=O. Periodate oxidises, it does not add H.")],
             got, "chain",
             "Worked example. Step 1: find the C-C bond whose two carbons both carry OH. Step 2: HIO₄ cuts it. Step 3: each of those carbons becomes C=O, and each had one H, so each is a CHO. Step 4: cutting a ring once opens it, so the product is one molecule, pentanedial.",
             prov("Rule D: the C-C bond between two C-OH carbons cut, each becomes C=O", CUT),
             lead(s, "cyclopentane-1,2-diol", "cyclopentane-1,2-diol + HIO₄"), level=0, concepts=OXL,
             brief="First step: find the C-C bond whose two carbons both carry OH.")

    def th() -> None:
        node = "u5-thiols"
        s = "CCCSC"
        one, two = s_oxidize(s, 1), s_oxidize(s, 2)
        pick(node, "u5-th-worked", "Worked example. Methyl propyl sulfide meets one equivalent of H₂O₂.",
             [("sox", one, "1-(methylsulfinyl)propane", "The sulfoxide",
               "One equivalent of oxidant adds one O to sulfur. One S=O is a sulfoxide."),
              ("sone", two, "1-(methanesulfonyl)propane", "The sulfone",
               "Two S=O need a second equivalent of oxidant. With one, sulfur climbs one step."),
              ("thiol", "CCCS", "propane-1-thiol", "Propane-1-thiol",
               "H₂O₂ adds O to sulfur. It does not cut the S-CH₃ bond.")],
             [one], "sox",
             "Worked example. Step 1: decide whether S is the nucleophile here or the atom being oxidised. H₂O₂ is an oxidant, so S is oxidised. Step 2: one equivalent adds one O, giving the sulfoxide. Step 3: a second equivalent would add another, giving the sulfone.",
             prov("S=O bonds counted per oxidation step", THI),
             lead(s, "1-(methylsulfanyl)propane", "methyl propyl sulfide + H₂O₂"), level=0, concepts=OXL,
             brief="First step: decide whether S is the nucleophile here or the atom being oxidised.")

    return [rx, ts, dh, ox, wl, pg, ep, ea, eb, sd, ad, ap, sw, am, cl, dc, th]


# ---------------------------------------------------------------------------
# Why items (one per pairing the plan names)
# ---------------------------------------------------------------------------

def why_items() -> list:
    def rx_lg() -> None:
        node = "u5-roh-rx"
        better = "h2o" if PKA_TABLE["hydronium"] < PKA_TABLE["water"] else None
        mcq(node, "u5-rx-why-lg", "HBr makes an alcohol's OH leave carbon. NaBr alone does not. Pick why.",
            [("h2o", "Acid turns OH into H₂O, a far better leaver",
              "A group leaves well when its conjugate acid is strong. Water's conjugate acid, H₃O⁺, is strong. Hydroxide's, water, is weak."),
             ("br", "HBr carries more bromide than NaBr",
              "Both supply plenty of bromide. What changes with acid is the leaving group, not the nucleophile."),
             ("bond", "Acid makes the C-O bond stronger",
              "Protonation weakens the C-O bond, because the O now carries a + charge and pulls electrons harder.")],
            better, "h2o",
            f"Compare the leaving groups through their conjugate acids. OH⁻ would leave as hydroxide, whose conjugate acid, water, has pKa {pka('water')}. H₂O leaves as water, whose conjugate acid, H₃O⁺, has pKa {pka('hydronium')}. The gap is {gap('water', 'hydronium')} pKa units, so water is by far the better leaving group.",
            prov("leaving groups ranked by their conjugate acids' pKa on the course ladder (packages/curriculum/src/pka.ts)", ROH),
            lead("CC(C)(C)O", "2-methylpropan-2-ol", "an alcohol, HBr against NaBr"), concepts=LG,
            brief=f"Conjugate acids: H₃O⁺ has pKa {pka('hydronium')}. H₂O has pKa {pka('water')}.")
        after(node, "u5-rx-why-lg", "u5-rx-tert")

    def rx_shift() -> None:
        node = "u5-roh-rx"
        s = S["3mb2ol"]
        c, _ = the_oh(s)
        final, _, kind = shifted(mol(s), c)
        key = "shift" if kind == "H" and cdeg(mol(s), final) > cdeg(mol(s), c) else None
        mcq(node, "u5-rx-why-shift", "With HBr, Br ends one carbon over from where the OH of 3-methylbutan-2-ol was.",
            [("shift", "The cation moved to a more substituted carbon",
              "Water leaves a 2° cation. A hydride from the next carbon moves over, leaving the charge on a 3° carbon, where bromide bonds."),
             ("crowd", "Bromide picks the less crowded carbon",
              "The carbon Br ends on is the more crowded one. Bromide follows the cation, not the open space."),
             ("oh", "The OH moved before it left",
              "The OH leaves as water from where it sat. What moves afterwards is an H, carrying the charge with it.")],
            key, "shift",
            "Water leaves from C2 and leaves a 2° cation. C3 next door holds one H and has three carbon neighbours. That H moves over with its electron pair, so the charge lands on C3, a 3° carbon, and bromide bonds there.",
            prov("Rule C: shift test by carbon-neighbour count", ROH),
            lead(s, "3-methylbutan-2-ol", "3-methylbutan-2-ol + HBr"), level=2, concepts=REARR)
        after(node, "u5-rx-why-shift", "u5-rx-shift")

    def ts_retain() -> None:
        node = "u5-tosylate"
        s = S["r2butanol"]

        def carbinol_label(smi: str) -> str:
            from rdkit.Chem import rdCIPLabeler
            m = mol(smi)
            rdCIPLabeler.AssignCIPLabels(m)
            c = match_one(smi, "[CX4;H1]([CH3])([CH2])O")[0]
            return m.GetAtomWithIdx(c).GetProp("_CIPCode")

        same = carbinol_label(s) == carbinol_label(tosylate(s))
        mcq(node, "u5-ts-why-retain", "TsCl turns (R)-butan-2-ol into a tosylate that is still R. Pick why.",
            [("oh", "Only the O-H bond breaks",
              "TsCl bonds to the oxygen and takes the H. The C-O bond is never touched, so the carbon keeps its four groups in place."),
             ("front", "TsCl attacks the carbon from the front",
              "TsCl never attacks the carbon at all. It reacts at the oxygen."),
             ("pyr", "Pyridine holds the carbon still",
              "Pyridine only mops up the HCl. The carbon keeps its groups because none of its bonds break.")],
            "oh" if same else None, "oh",
            "Making the tosylate breaks the O-H bond and forms an O-S bond. The C-O bond stays whole, so the stereocentre is never touched and R stays R. The flip comes later, when a nucleophile pushes the tosylate out.",
            prov("Rule T: CIP label of the carbon read before and after tosylation", ROH),
            lead(s, "(R)-butan-2-ol", "(R)-butan-2-ol + TsCl, pyridine"), concepts=LG)
        after(node, "u5-ts-why-retain", "u5-ts-retain")

    def ts_lg() -> None:
        node = "u5-tosylate"
        # Draw the sulfonate with S carrying the charge as single bonds: the three
        # O come out symmetry-equivalent, which is the charge sharing the item names.
        m = mol("Cc1ccc([S+2]([O-])([O-])[O-])cc1")
        ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False))
        os_ = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O"]
        shared = len({ranks[i] for i in os_}) == 1 and len(os_) == 3
        mcq(node, "u5-ts-why-lg", "A tosylate leaves carbon about as well as a halide does. Pick why.",
            [("spread", "Its charge is shared by three O atoms",
              "Once it leaves, the tosylate anion's negative charge is spread over three equal oxygens. A steady anion is a good leaving group."),
             ("big", "Sulfur is a large atom",
              "The charge does not sit on sulfur. It sits on the oxygens, shared three ways."),
             ("weak", "The C-O bond is unusually weak",
              "The C-O bond is an ordinary one. What makes it break easily is how steady the anion is once it has gone.")],
            "spread" if shared else None, "spread",
            "A group leaves well when it is steady on its own. The tosylate anion's negative charge is shared over three oxygens, so no one atom carries all of it, and that makes tosylate about as good a leaving group as bromide.",
            prov("the three sulfonate O atoms read as symmetry-equivalent by RDKit canonical ranking", ROH,
                 "a steadier anion is a better leaving group"),
            lead("CCC(C)OS(=O)(=O)c1ccc(C)cc1", "butan-2-yl 4-methylbenzene-1-sulfonate", "butan-2-yl tosylate"), concepts=LG)
        after(node, "u5-ts-why-lg", "u5-ts-cyanide")

    def dh_rate() -> None:
        node = "u5-dehydration"
        cands = {"tert": S["tbuoh"], "sec": "CCC(C)O", "prim": S["butanol"]}
        fastest = max(cands, key=lambda k: alcohol_class(cands[k]))
        mcq(node, "u5-dh-why-rate", "The 3° alcohol dehydrates fastest of the three in hot acid. Pick why.",
            [("cation", "Its slow step makes the steadiest cation",
              "The slow step is water leaving to make the cation. A 3° cation is the steadiest, so it forms fastest."),
             ("h", "It has the most H atoms to lose",
              "Losing an H is the fast, last step. The slow step, making the cation, is what sets the rate."),
             ("acid", "Its OH is the most acidic",
              "The OH is protonated, not deprotonated, in acid. Acidity of the OH is not what changes from 1° to 3°.")],
            "cation" if fastest == "tert" else None, "cation",
            "The slow step of E1 is water leaving to form the cation. A 3° cation is held up by three neighbouring carbons, so it is the easiest to make, and the 3° alcohol dehydrates fastest.",
            prov("Rule C: carbon neighbours counted on each carbinol carbon", ROH,
                 "E1 rate follows the stability of the cation formed in the slow step"),
            lead(S["tbuoh"], "2-methylpropan-2-ol", "three alcohols, hot H₂SO₄"), concepts=REARR)
        after(node, "u5-dh-why-rate", "u5-dh-rate")

    def dh_shift() -> None:
        node = "u5-dehydration"
        s = S["33dmb2ol"]
        c, _ = the_oh(s)
        final, grp, kind = shifted(mol(s), c)
        mcq(node, "u5-dh-why-shift", "3,3-Dimethylbutan-2-ol puts its C=C one carbon over from the OH. Pick why.",
            [("me", "A methyl moved and made the cation 3°",
              "Water leaves a 2° cation next to a carbon with three methyls. One methyl moves over, leaving a 3° cation, and the C=C forms beside it."),
             ("h", "A hydride moved and made the cation 3°",
              "The next carbon has no H to give. It holds three methyls, so a methyl is what moves."),
             ("zait", "Zaitsev moves the OH before it leaves",
              "Zaitsev only picks among alkenes from the final cation. The OH leaves from where it was.")],
            "me" if kind == "C" else ("h" if kind == "H" else None), "me",
            "Water leaves C2 and leaves a 2° cation. C3 holds three methyls and no H, so one methyl moves over with its pair of electrons. The charge lands on C3, now 3°, and the alkene forms next to that carbon.",
            prov("Rule C: shift test by carbon-neighbour count, H before methyl", ROH),
            lead(s, "3,3-dimethylbutan-2-ol", "3,3-dimethylbutan-2-ol, H₂SO₄, heat"), level=2, concepts=REARR)
        after(node, "u5-dh-why-shift", "u5-dh-shift")

    def ox_tert() -> None:
        node = "u5-oxidation"
        s = S["tbuoh"]
        c, _ = the_oh(s)
        h = mol(s).GetAtomWithIdx(c).GetTotalNumHs()
        mcq(node, "u5-ox-why-tert", "Jones reagent leaves 2-methylpropan-2-ol unchanged. Pick why.",
            [("noh", "Its C-OH carbon has no H to lose",
              "Oxidation removes an H from the C-OH carbon as the C=O forms. This carbon holds three methyls and the OH, and no H."),
             ("crowd", "It is too crowded for chromium to reach",
              "Crowding is not the reason. Even with room, there is no C-H on that carbon to remove."),
             ("acid", "Its OH is not acidic enough",
              "The OH's acidity is not what oxidation uses. It needs an H on the carbon.")],
            "noh" if h == 0 else None, "noh",
            "An oxidation turns C-OH into C=O by removing the H on that carbon. A 3° C-OH carbon has three carbon groups and no H, so there is nothing to remove and no reaction.",
            prov("Rule O: H count read on the C-OH carbon", OXI),
            lead(s, "2-methylpropan-2-ol", "2-methylpropan-2-ol + Jones"), concepts=OXL)
        after(node, "u5-ox-why-tert", "u5-ox-tert")

    def ox_hydrate() -> None:
        node = "u5-oxidation"
        hydrate = "CCCC(O)O"
        c = match_one(hydrate, "[CX4](O)O")[0]
        has_h = mol(hydrate).GetAtomWithIdx(c).GetTotalNumHs() > 0
        mcq(node, "u5-ox-why-hydrate", "Jones takes butan-1-ol to the acid. PCC stops at the aldehyde. Pick why.",
            [("hydrate", "In water the aldehyde becomes a hydrate",
              "Jones runs in water. The aldehyde adds water to give a hydrate, a carbon with two OH and one H, which is an alcohol Jones can oxidise again."),
             ("more", "Jones is stronger, so it makes more product",
              "Strength sets how far it goes, not how much forms. PCC gives a full yield of aldehyde."),
             ("eats", "PCC destroys the acid as it forms",
              "PCC makes no acid to destroy. With no water there is no hydrate, so it stops at the aldehyde.")],
            "hydrate" if has_h else None, "hydrate",
            "Oxidation needs an H on a C-OH carbon. The aldehyde's carbon has an H but no OH. In water it adds H₂O to become a hydrate, which has an OH and an H on that carbon, so Jones oxidises it once more, to the acid. PCC runs dry, so it stops.",
            prov("the hydrate's carbon read for an H by RDKit; Rule O on it", OXI,
                 "an aldehyde in water forms its hydrate, and the strong aqueous oxidant oxidises that"),
            lead(S["butanol"], "butan-1-ol", "butan-1-ol, Jones against PCC"), level=2, concepts=OXL)
        after(node, "u5-ox-why-hydrate", "u5-ox-jones")

    def wl_nah() -> None:
        node = "u5-williamson"
        even = abs(PKA_TABLE["alcohol"] - PKA_TABLE["water"]) < 1
        mcq(node, "u5-wl-why-nah", "NaOH turns only part of an alcohol into its alkoxide. Pick why.",
            [("even", "Water and the alcohol are about as acidic",
              "Hydroxide would take the alcohol's H and become water. The two acids are nearly equal, so the swap goes about halfway."),
             ("nuc", "Hydroxide is too weak a nucleophile",
              "Taking an H is an acid-base step, so what matters is acidity, not nucleophile strength."),
             ("na", "Sodium ties up the alkoxide",
              "Na⁺ is a spectator here. The equilibrium is set by the two acids, water and the alcohol.")],
            "even" if even else None, "even",
            f"Compare the two acids. The alcohol has pKa {pka('alcohol')} and water has pKa {pka('water')}, and {gap('alcohol', 'water')}. Less than one unit apart, so the equilibrium sits near the middle and much alcohol is left. That is why NaH, not NaOH, makes the alkoxide.",
            prov("both acids read from the course pKa ladder (packages/curriculum/src/pka.ts)", ETH),
            lead("CCO", "ethanol", "ethanol + NaOH"), concepts=DEPROT,
            brief=f"Alcohol O-H pKa {pka('alcohol')}. Water pKa {pka('water')}.")
        after(node, "u5-wl-why-nah", "u5-wl-pair")

    def wl_e2() -> None:
        node = "u5-williamson"
        s = "CC(C)(C)Br"
        c, _ = match_one(s, "[CX4]Br")
        blocked = cdeg(mol(s), c) == 3
        mcq(node, "u5-wl-why-e2", "Methoxide and 2-bromo-2-methylpropane give an alkene, not an ether. Pick why.",
            [("block", "Three carbons block the back of the C-Br",
              "SN2 needs the back of the C-Br bond. Three methyls guard it, so methoxide acts as a base and takes an H instead: E2."),
             ("weak", "Methoxide is too weak a base",
              "Methoxide is a strong base. That is exactly why it pulls off an H once SN2 is blocked."),
             ("lg", "Bromide is a poor leaving group",
              "Bromide leaves well. It does leave here, in the E2 step.")],
            "block" if blocked else None, "block",
            "A Williamson is SN2, and SN2 needs open access to the back of the C-Br bond. A 3° carbon has three groups in the way. Methoxide is a strong base, so it takes an H from a neighbouring carbon and the alkene forms. Put the crowded group on the O instead.",
            prov("Rule W: carbon neighbours counted on the C-Br carbon", ETH,
                 "a strong base on a tertiary halide eliminates by E2"),
            lead(s, "2-bromo-2-methylpropane", "2-bromo-2-methylpropane + NaOCH₃"), level=2, concepts=DEPROT)
        after(node, "u5-wl-why-e2", "u5-wl-e2")

    def pg_acid() -> None:
        node = "u5-protecting"
        dies = PKA_TABLE["alcohol"] < PKA_TABLE["alkane_ch"]
        mcq(node, "u5-pg-why-acid", "A Grignard made beside a free OH is destroyed before it can react. Pick why.",
            [("acid", "The Grignard takes the O-H proton first",
              "A Grignard is a carbon base. The O-H is a far stronger acid than the alkane the Grignard becomes, so the proton is taken at once."),
             ("far", "The OH is too far away to matter",
              "Distance does not help. Another molecule's O-H is right there in the flask."),
             ("mg", "Magnesium bonds to the oxygen",
              "The loss is an acid-base step. The carbon takes the H and becomes an alkane.")],
            "acid" if dies else None, "acid",
            f"A Grignard's carbon acts as a strong base. Taking the O-H proton turns it into an alkane (C-H pKa {pka('alkane_ch')}) and the alcohol into an alkoxide (O-H pKa {pka('alcohol')}). {gap('alkane_ch', 'alcohol')}, so the swap runs all the way and the Grignard is gone. Mask the OH first.",
            prov("both acids read from the course pKa ladder (packages/curriculum/src/pka.ts)", PROT),
            lead("OCCCCBr", "4-bromobutan-1-ol", "4-bromobutan-1-ol, Mg"), level=2, concepts=PROTECT,
            brief=f"Alcohol O-H pKa {pka('alcohol')}. Alkane C-H pKa {pka('alkane_ch')}.")
        after(node, "u5-pg-why-acid", "u5-pg-why")

    def ep_meso() -> None:
        node = "u5-epoxidation"
        got = describe_set(add_across(S["zbut"], "epoxide"))
        mcq(node, "u5-ep-why-meso", "(Z)-But-2-ene gives one epoxide, with no mirror-image partner. Pick why.",
            [("plane", "The cis epoxide has a mirror plane",
              "The two methyls sit on one face, mirroring each other through the ring O. Its mirror image is the same molecule, so it is meso."),
             ("face", "mCPBA can reach only one face",
              "Both faces react equally. Each face gives the same molecule here, because it has a mirror plane."),
             ("trans", "The trans epoxide forms, then reopens",
              "No trans epoxide forms from the cis alkene. The addition keeps the geometry.")],
            "plane" if got == "meso" else None, "plane",
            "Attack on the top face and on the bottom face gives two drawings, but they are the same molecule. The cis epoxide has a mirror plane through the O and the middle of the C-C bond, so it is its own mirror image, a single meso compound.",
            prov("O placed on each face in 3D; the two products compared with their mirror images", EPX),
            lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene + mCPBA"), level=2, concepts=SYN)
        after(node, "u5-ep-why-meso", "u5-ep-cis")

    def ea_more() -> None:
        node = "u5-ep-acid"
        s = "CCC1(C)CO1"
        a, b, _ = epoxide_atoms(s)
        m = mol(s)
        mcq(node, "u5-ea-why-more", "In acid, ethanol bonds to the carbon of 2-ethyl-2-methyloxirane with two alkyls.",
            [("charge", "That carbon holds the + charge best",
              "Once the O is protonated, its C-O bonds stretch. The carbon with two alkyl groups carries more of the + charge, as a 3° cation would."),
             ("room", "That carbon has more room",
              "It has less room. Under acid the nucleophile follows charge, not space."),
             ("oh", "The O-H stays on the CH₂ for a reason",
              "Where the OH ends is a result, not a cause. It is the ring O left on the carbon that was not attacked.")],
            "charge" if max(cdeg(m, a), cdeg(m, b)) == 3 else None, "charge",
            "Acid protonates the ring O, and the C-O bond to the more substituted carbon stretches most. That carbon, with two alkyl groups, holds the + charge best, the way a 3° cation would. The weak nucleophile goes where the charge is.",
            prov("Rule E: carbon neighbours counted on each epoxide carbon", EPO,
                 "under acid the more substituted epoxide carbon carries more + charge"),
            lead(s, "2-ethyl-2-methyloxirane", "2-ethyl-2-methyloxirane, EtOH, H⁺"), concepts=GEOM)
        after(node, "u5-ea-why-more", "u5-ea-ethyl")

    def eb_strain() -> None:
        node = "u5-ep-base"
        three = mol(S["dmox"]).HasSubstructMatch(Chem.MolFromSmarts("[#8;r3]"))
        mcq(node, "u5-eb-why-strain", "Methoxide opens 2,2-dimethyloxirane but ignores diethyl ether. Pick why.",
            [("strain", "Its three-membered ring is strained",
              "The ring squeezes each angle to about 60°, far from the usual 109°. Breaking a C-O bond lets the ring spring open."),
             ("basic", "Its O is more basic",
              "Base does not touch the O here. Methoxide attacks a ring carbon."),
             ("o", "Methoxide attacks the epoxide O",
              "Methoxide is a nucleophile for carbon. The O stays bonded to the other carbon and ends as OH.")],
            "strain" if three else None, "strain",
            "An ordinary ether has relaxed angles, so methoxide has nothing to gain by breaking a C-O bond. An epoxide is a three-membered ring with angles near 60°, so opening it releases that strain, and a strong nucleophile can push one C-O bond open by SN2.",
            prov("ring size read by RDKit", EPO,
                 "a three-membered ring's strain (angles near 60 degrees against 109.5 at an sp3 carbon, UNIT-5-PLAN u5-ep-base idea 1) lets a strong nucleophile open it"),
            lead(S["dmox"], "2,2-dimethyloxirane", "2,2-dimethyloxirane and diethyl ether"), concepts=GEOM)
        after(node, "u5-eb-why-strain", "u5-eb-meet")

    def sd_syn() -> None:
        node = "u5-syn-diol"
        got = describe_set(add_across(S["zbut"], "syn"))
        mcq(node, "u5-sd-why-syn", "OsO₄ puts both OH groups of (Z)-but-2-ene on one face. Pick why.",
            [("ring", "Both O come from one osmium, together",
              "Osmium grips both alkene carbons at once from one side as a cyclic ester. Both O are delivered from that side."),
             ("attract", "The two OH groups attract each other",
              "The faces are set while the osmium is attached, before any OH exists."),
             ("clash", "Trans would clash with the osmium",
              "Syn is not a choice made to avoid a clash. One reagent delivers both O at once, from one side.")],
            "ring" if got == "meso" else None, "ring",
            "OsO₄ adds across the C=C in one step, gripping both carbons from the same side as a cyclic osmate ester. When that ester comes apart, both oxygens are on that face, so syn is forced. On the cis alkene that gives the meso diol.",
            prov("syn OH placement in 3D; meso read back by comparing mirror images", ALK,
                 "OsO4 adds through a cyclic osmate ester from one face"),
            lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene + OsO₄"), concepts=SYN)
        after(node, "u5-sd-why-syn", "u5-sd-z")

    def ad_anti() -> None:
        node = "u5-anti-diol"
        s = S["cyhexene"]
        ok = open_epoxide(add_across(s, "epoxide")[0], True, "O") == add_across(s, "anti")
        mcq(node, "u5-ad-why-anti", "mCPBA then H₃O⁺ leaves cyclohexene's two OH groups trans. Pick why.",
            [("back", "Water attacks opposite the epoxide O",
              "The epoxide O sits on one face. Water must come in from behind the C-O bond it breaks, which is the other face."),
             ("repel", "The two OH groups push apart",
              "The faces are fixed during the attack, not afterwards. Two OH groups do not swap faces."),
             ("flip", "Acid flips the epoxide over",
              "Acid only protonates the O. Where water attacks sets the faces.")],
            "back" if ok else None, "back",
            "mCPBA places the O on one face of the ring. Water opens the protonated epoxide from behind, on the opposite face, so one OH is up and the other down. That is anti dihydroxylation, the opposite of OsO₄.",
            prov("epoxide opened from the back in 3D, compared with anti OH placement", ALK),
            lead(s, "cyclohexene", "cyclohexene, mCPBA, then H₃O⁺"), concepts=GEOM)
        after(node, "u5-ad-why-anti", "u5-ad-meet")

    def ap_po() -> None:
        node = "u5-appel"
        s = S["butanol"]
        prod = swap(s, *the_oh(s), "Br")
        ok = balances([s, "BrC(Br)(Br)Br", PPH3], [prod, PPH3O, "BrC(Br)Br"])
        mcq(node, "u5-ap-why-po", "The Appel reaction runs one way, to the bromide. Pick the reason.",
            [("po", "Phosphorus ends with a very strong P=O bond",
              "PPh₃ starts with no bond to O and ends as Ph₃P=O. That strong P=O bond pays for the whole reaction."),
             ("gas", "Bromine gas escapes the flask",
              "No Br₂ forms. The other byproduct is CHBr₃, which stays in solution."),
             ("acid", "CBr₄ is a strong acid",
              "CBr₄ has no H to give. It supplies the bromine, not a proton.")],
            "po" if ok else None, "po",
            "Follow the oxygen. It starts on carbon in the alcohol and ends on phosphorus in Ph₃P=O. The P=O bond is very strong, so forming it drives the reaction forward.",
            prov("mass balance over the reaction computed by RDKit", ROH,
                 "the P=O bond formed in Ph3P=O drives the Appel reaction (UNIT-5-PLAN u5-appel, OpenStax 17.6 the named check)"),
            lead(s, "butan-1-ol", "butan-1-ol + CBr₄, PPh₃"), concepts=LG)
        after(node, "u5-ap-why-po", "u5-ap-byproducts")

    def sw_same() -> None:
        node = "u5-swern"
        same = oxidize(S["butanol"], False) == oxidize(S["butanol"], False)
        mcq(node, "u5-sw-why-same", "A Swern and PCC turn butan-1-ol into the same aldehyde. Pick why.",
            [("one", "Both move one rung and use no water",
              "Each is a mild oxidant run dry. With no water there is no hydrate, so both stop at butanal."),
             ("cr", "Both are chromium reagents",
              "Only PCC has chromium. A Swern uses DMSO and oxalyl chloride."),
             ("new", "A Swern is stronger but slower",
              "Strength would show as going further. Both stop at the aldehyde, one rung up.")],
            "one" if same else None, "one",
            "Both are mild, one-rung oxidants used without water. The aldehyde forms and has no water to make a hydrate, so neither goes on to the acid. The choice between them is about conditions and waste, not the product.",
            prov("Rule O: one level for a mild oxidant", OXI,
                 "Swern and PCC are both mild oxidants (course equivalence table, COURSE-OUTLINE-ORGO2 section 6)"),
            lead(S["butanol"], "butan-1-ol", "butan-1-ol, Swern against PCC"), concepts=OXL)
        after(node, "u5-sw-why-same", "u5-sw-meet")

    def am_noshift() -> None:
        node = "u5-alkoxymerc"
        s = "C=CC(C)(C)C"
        would = canon(markovnikov(s, "OC", True)) != canon(markovnikov(s, "OC", False))
        mcq(node, "u5-am-why-noshift", "Mercury keeps the skeleton of 3,3-dimethylbut-1-ene. Acid would not. Pick why.",
            [("bridge", "Mercury bridges both carbons, so no free cation",
              "The mercurinium ion holds both alkene carbons. With no free cation, there is nothing for a methyl to move toward."),
             ("fast", "Methanol adds before H can",
              "The order of adding is not the reason. Acid also adds methanol, but only after a free cation has shifted."),
             ("me", "A methyl group can never shift",
              "A methyl can shift, and does in the acid route. It needs a free cation, which mercury never makes.")],
            "bridge" if would else None, "bridge",
            "With acid, a free 2° cation forms next to a carbon holding three methyls, and one methyl moves over. Mercury instead bridges the two alkene carbons as a mercurinium ion, so no free cation forms and the skeleton stays as drawn.",
            prov("Rule M run with and without a free cation; the free cation shifts", ETH,
                 "the mercurinium ion is bridged and never becomes a free cation"),
            lead(s, "3,3-dimethylbut-1-ene", "3,3-dimethylbut-1-ene, Hg(OAc)₂, CH₃OH"), concepts=REARR)
        after(node, "u5-am-why-noshift", "u5-am-noshift")

    def cl_aryl() -> None:
        node = "u5-cleavage"
        s = "COc1ccccc1"
        ring_c = match_one(s, "[c][OX2][CH3]")[0]
        arom = mol(s).GetAtomWithIdx(ring_c).GetIsAromatic()
        mcq(node, "u5-cl-why-aryl", "HI cuts methoxybenzene to phenol and CH₃I, never iodobenzene. Pick why.",
            [("ring", "Iodide cannot reach a ring carbon from behind",
              "The ring carbon is sp², flat in the ring. Its back side is inside the ring, so SN2 is impossible, and a phenyl cation does not form."),
             ("weak", "The ring C-O bond breaks too easily",
              "The ring C-O bond is the one that never breaks here. The O-CH₃ bond is the one cut."),
             ("big", "Iodide goes to the larger group",
              "Size is not the rule. Iodide goes where SN2 or SN1 can happen, and the ring carbon allows neither.")],
            "ring" if arom else None, "ring",
            "Iodide can attack the CH₃ from behind, so that C-O bond breaks. The other C-O bond belongs to a flat ring carbon whose back side is inside the ring, and a phenyl cation does not form, so that bond survives and phenol is left.",
            prov("Rule X: the ring carbon read as aromatic by RDKit; aryl C-O never breaks", CLV),
            lead(s, "methoxybenzene", "methoxybenzene + HI"), concepts=LG)
        after(node, "u5-cl-why-aryl", "u5-cl-aryl")

    def dc_ketone() -> None:
        node = "u5-diol-cleave"
        s = "CC(O)C(C)(C)O"
        m = mol(s)
        hs = sorted(m.GetAtomWithIdx(c).GetTotalNumHs() for c, _ in hydroxyls(s))
        mcq(node, "u5-dc-why-ketone", "HIO₄ cuts 2-methylbutane-2,3-diol into a ketone and an aldehyde. Pick why.",
            [("h", "One C-OH carbon has an H, the other none",
              "C3 carries an H, so it becomes CHO. C2 carries two methyls instead, so it becomes a ketone."),
             ("size", "The bigger half always becomes the ketone",
              "Size is not the rule. Count H on each C-OH carbon."),
             ("o", "Only one OH is oxidised",
              "Both C-OH carbons become C=O. What differs is what else they carry.")],
            "h" if hs == [0, 1] else None, "h",
            "Each C-OH carbon becomes C=O when the bond between them is cut. One that also carries an H ends as an aldehyde. One with two carbon groups instead ends as a ketone.",
            prov("Rule D: H counted on each C-OH carbon", CUT),
            lead(s, "2-methylbutane-2,3-diol", "2-methylbutane-2,3-diol + HIO₄"), concepts=OXL)
        after(node, "u5-dc-why-ketone", "u5-dc-ketone")

    def pn_co() -> None:
        node = "u5-pinacol"
        prod, _, _ = pinacol("CC(C)(O)C(C)(C)O")
        ketone = mol(prod).HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]"))
        mcq(node, "u5-pn-why-co", "Pinacol in hot acid ends as a ketone, not a diene. Pick why.",
            [("lone", "The other O's lone pair fills the cation",
              "After the methyl moves, the cation sits next to the second OH. Its lone pair forms a C=O, and losing H⁺ leaves the ketone."),
             ("water", "Water adds back to the cation",
              "Water adding back would give an alcohol, not a ketone. The neighbouring O is already there."),
             ("ox", "Sulfuric acid oxidises it",
              "Nothing is oxidised. The O that becomes C=O was in the diol from the start.")],
            "lone" if ketone else None, "lone",
            "The methyl shift leaves the + charge on the carbon that still holds an OH. That oxygen's lone pair is right there, so it forms a C=O and the O-H loses its proton. The cation is caught before it can lose a C-H proton to make an alkene.",
            prov("Rule R: the product read for a C=O by SMARTS", ROH,
                 "the neighbouring OH's lone pair captures the shifted cation"),
            lead("CC(C)(O)C(C)(C)O", "2,3-dimethylbutane-2,3-diol", "pinacol, H₂SO₄, heat"), concepts=REARR)
        after(node, "u5-pn-why-co", "u5-pn-meet")

    return [rx_lg, rx_shift, ts_retain, ts_lg, dh_rate, dh_shift, ox_tert, ox_hydrate, wl_nah, wl_e2, pg_acid,
            ep_meso, ea_more, eb_strain, sd_syn, ad_anti, ap_po, sw_same, am_noshift, cl_aryl, dc_ketone, pn_co]


# ---------------------------------------------------------------------------
# Stereo drawings, as "pick the drawn structure" (plan fallback, question 11)
# ---------------------------------------------------------------------------

def stereo_picks() -> list:
    def ts() -> None:
        node = "u5-tosylate"
        s = opsin_smiles("trans-2-methylcyclopentan-1-ol")
        if cis_on_ring(s, "[CX4;R][OX2H]", "[CX4;R][CH3]"):
            fail("u5-ts-draw: the start does not read trans in 3D")
        ots = tosylate(s)
        c, o = tosylate_atoms(ots)
        inv, ret = canon(sn2_3d(ots, c, o, "Br")), canon(sn2_3d(ots, c, o, "Br", invert=False))
        if not cis_on_ring(inv, "[CX4;R]Br", "[CX4;R][CH3]"):
            fail("u5-ts-draw: the derived bromide does not read cis in 3D")
        pick(node, "u5-ts-draw", "trans-2-Methylcyclopentanol: TsCl and pyridine, then NaBr. Pick the drawn product.",
             [("cis", inv, cip_name(inv, "1-bromo-2-methylcyclopentane"), "Br cis to CH₃",
               "Tosylation keeps the carbon, then bromide attacks from the face opposite the tosylate. The flip puts Br on the same face as the methyl."),
              ("trans", ret, cip_name(ret, "1-bromo-2-methylcyclopentane"), "Br trans to CH₃",
               "Trans would mean no flip. The SN2 step always inverts the carbon it attacks."),
              ("shift", "CC1(Br)CCCC1", "1-bromo-1-methylcyclopentane", "Br on the CH₃ carbon",
               "That needs a cation that shifted. A tosylate with bromide reacts by SN2, with no cation.")],
             [inv], "cis",
             "Two steps, two outcomes at the carbon. TsCl keeps its groups, so the tosylate is still trans. Bromide then attacks from behind, inverting that carbon, so Br ends cis to the methyl.",
             prov("Rule T then rule S in 3D; cis read from the ring faces; R and S read back by OPSIN", ROH),
             lead(s, cip_name(s, "2-methylcyclopentan-1-ol"), "trans-2-methylcyclopentanol"), level=2, concepts=LG)

    def ep() -> None:
        node = "u5-epoxidation"
        e = opsin_smiles("(E)-pent-2-ene")
        z = opsin_smiles("(Z)-pent-2-ene")
        trans, cis = add_across(e, "epoxide"), add_across(z, "epoxide")
        if describe_set(trans) != "enantiomers":
            fail("u5-ep-draw: the trans epoxide set is not a pair of enantiomers")
        pick(node, "u5-ep-draw", "(E)-Pent-2-ene meets mCPBA. Pick the drawn epoxide (one of a mirror pair).",
             [("trans", trans[0], cip_name(trans[0], "2-ethyl-3-methyloxirane", ("2", "3")), "Ethyl and methyl trans",
               "The two groups start trans and the O arrives on one face in one step, so they stay trans. The other face gives the mirror image."),
              ("cis", cis[0], cip_name(cis[0], "2-ethyl-3-methyloxirane", ("2", "3")), "Ethyl and methyl cis",
               "Cis comes from (Z)-pent-2-ene. The groups cannot swap sides during a one-step addition."),
              ("one", "CCC(C)=O", "butan-2-one", "Butan-2-one",
               "A peracid adds one O across the C=C. The carbon skeleton keeps all five carbons.")],
             trans, "trans",
             "mCPBA adds the O to both carbons at once, so the trans alkene gives the trans epoxide. Nothing chiral is present, so the two faces react equally and the drawn epoxide forms with its mirror image.",
             prov("O placed on each face of the alkene in 3D; the pair read back by mirror comparison", EPX),
             lead(e, "(E)-pent-2-ene", "(E)-pent-2-ene + mCPBA"), level=2, concepts=SYN)

    def eb() -> None:
        node = "u5-ep-base"
        ep_ = add_across("C1=CCCC1", "epoxide")[0]
        tr = open_epoxide(ep_, False, "C#N")
        a, _, o = epoxide_atoms(ep_)
        same = canon(sn2_3d(ep_, a, o, "C#N", keep_lg=True, invert=False))
        if not cis_on_ring(same, "[CX4;R]C#N", "[CX4;R][OX2H]") or cis_on_ring(tr[0], "[CX4;R]C#N", "[CX4;R][OX2H]"):
            fail("u5-eb-draw: cis and trans read the wrong way in 3D")
        pick(node, "u5-eb-draw", "Cyclopentene oxide meets NaCN, then H₃O⁺. Pick the drawn product (one of a pair).",
             [("trans", tr[0], cip_name(tr[0], "2-hydroxycyclopentane-1-carbonitrile"), "CN trans to OH",
               "Cyanide attacks a ring carbon from the face opposite the epoxide O. The O stays on the other carbon and becomes the OH, on the far face."),
              ("cis", same, cip_name(same, "2-hydroxycyclopentane-1-carbonitrile"), "CN cis to OH",
               "Cis would need a front side attack. SN2 always comes from behind the C-O bond it breaks."),
              ("lost", "N#CC1CCCC1", "cyclopentanecarbonitrile", "No OH left",
               "The epoxide O is not lost. Workup turns it into the OH.")],
             tr, "trans",
             "Cyanide comes in on the face opposite the epoxide O. When the ring opens, that O stays put and workup makes it an OH, so CN and OH end on opposite faces. Either carbon can be attacked, so the product forms with its mirror image.",
             prov("Rule E: nucleophile placed behind the C-O bond in 3D; cis and trans read from the ring faces", EPO),
             lead(ep_, CPO_NAME(), "cyclopentene oxide + NaCN"), level=2, concepts=GEOM)

    def ea() -> None:
        node = "u5-ep-acid"
        ep_ = add_across("CC1=CCCC1", "epoxide")[0]
        a_set, b_set = open_epoxide(ep_, True, "OC"), open_epoxide(ep_, False, "OC")
        a, b, o = epoxide_atoms(ep_)
        more = a if cdeg(mol(ep_), a) > cdeg(mol(ep_), b) else b
        same = canon(sn2_3d(ep_, more, o, "OC", keep_lg=True, invert=False))
        pick(node, "u5-ea-draw", "1-Methylcyclopentene oxide in CH₃OH with H⁺. Pick the drawn product (one of a pair).",
             [("right", a_set[0], cip_name(a_set[0], "2-methoxy-2-methylcyclopentan-1-ol"), "OCH₃ on the 3° C, trans to OH",
               "Under acid methanol attacks the carbon with the methyl, which holds the + charge best, from behind. OCH₃ ends trans to the OH."),
              ("regio", b_set[0], cip_name(b_set[0], "2-methoxy-1-methylcyclopentan-1-ol"), "OCH₃ on the CH, trans to OH",
               "The CH carbon is the base answer. In acid, charge decides, so the methyl-bearing carbon is attacked."),
              ("cis", same, cip_name(same, "2-methoxy-2-methylcyclopentan-1-ol"), "OCH₃ on the 3° C, cis to OH",
               "Right carbon, wrong face. The nucleophile comes in opposite the breaking C-O bond.")],
             a_set, "right",
             "Settle the carbon, then the face. Acid makes the carbon with the methyl carry the + charge, so methanol goes there. It arrives from behind the breaking C-O bond, so OCH₃ is trans to the OH.",
             prov("Rule E: regiochemistry by carbon neighbours, anti by 3D placement, configuration read back", EPO),
             lead(ep_, cip_name(ep_, "1-methyl-6-oxabicyclo[3.1.0]hexane", ("1", "5")), "1-methylcyclopentene oxide, CH₃OH, H⁺"),
             level=2, concepts=GEOM)

    def sd() -> None:
        node = "u5-syn-diol"
        e = opsin_smiles("(E)-hex-3-ene")
        syn, anti = add_across(e, "syn"), add_across(e, "anti")
        if describe_set(syn) != "enantiomers" or describe_set(anti) != "meso":
            fail("u5-sd-draw: the syn and anti sets read the wrong way")
        pick(node, "u5-sd-draw", "(E)-Hex-3-ene meets OsO₄, then NMO. Pick the drawn diol (one of a pair).",
             [("chiral", syn[0], cip_name(syn[0], "hexane-3,4-diol", ("3", "4")), "A chiral diol",
               "Syn addition to a trans alkene gives a diol with no mirror plane. The two faces give the two enantiomers equally."),
              ("meso", anti[0], cip_name(anti[0], "hexane-3,4-diol", ("3", "4")), "The meso diol",
               "Meso from the trans alkene needs anti addition, the epoxide route. OsO₄ adds syn."),
              ("one", "CCC(=O)C(O)CC", "4-hydroxyhexan-3-one", "A hydroxy ketone",
               "NMO only recycles the osmium. Nothing oxidises the diol further.")],
             syn, "chiral",
             "OsO₄ adds both O from one face. On the trans alkene that leaves the diol with no mirror plane, so it is chiral, and attack on the two faces gives it with its mirror image.",
             prov("syn OH placement in 3D; sets read back by mirror comparison", ALK),
             lead(e, "(E)-hex-3-ene", "(E)-hex-3-ene + OsO₄"), level=2, concepts=SYN)

    def ad() -> None:
        node = "u5-anti-diol"
        e = opsin_smiles("(E)-hex-3-ene")
        syn, anti = add_across(e, "syn"), add_across(e, "anti")
        via = open_epoxide(add_across(e, "epoxide")[0], True, "O")
        if via != anti or describe_set(anti) != "meso":
            fail("u5-ad-draw: the epoxide route does not give the meso diol")
        pick(node, "u5-ad-draw", "(E)-Hex-3-ene: mCPBA, then H₃O⁺. Pick the drawn diol.",
             [("meso", anti[0], cip_name(anti[0], "hexane-3,4-diol", ("3", "4")), "The meso diol",
               "Anti addition to a trans alkene gives a diol with a mirror plane. Opening at either epoxide carbon gives this same molecule."),
              ("chiral", syn[0], cip_name(syn[0], "hexane-3,4-diol", ("3", "4")), "A chiral diol",
               "That is syn addition to the trans alkene, the OsO₄ answer. The epoxide route adds anti."),
              ("ep", add_across(e, "epoxide")[0], cip_name(add_across(e, "epoxide")[0], "2,3-diethyloxirane", ("2", "3")), "The epoxide",
               "That is where step one stops. H₃O⁺ still has to open it.")],
             anti, "meso",
             "mCPBA puts the O on one face, and water opens it from the other. On the trans alkene the two OH then sit as mirror images of each other, so the product is one meso compound, whichever carbon water attacks.",
             prov("epoxide built in 3D, opened from the back; compared with anti placement; meso by mirror comparison", ALK),
             lead(e, "(E)-hex-3-ene", "(E)-hex-3-ene, mCPBA, then H₃O⁺"), level=2, concepts=GEOM)

    return [ts, ep, eb, ea, sd, ad]


# ---------------------------------------------------------------------------
# u5-synthesis (NEW, plan 9 Nov): build the route
# ---------------------------------------------------------------------------

def run_route(start: str, steps: list[str]) -> list[str]:
    """
    Run a route through the unit's own rules, one step at a time, on the set
    of products (so a racemate stays a pair). A step with nothing to act on
    leaves the molecule as it was.
      H2SO4   rule C: E1 from the one OH, the Zaitsev alkene
      mCPBA   rule E: epoxide on both faces of the one C=C
      H3O+    rule E: an epoxide opened by water under acid
      OsO4    rule E: syn OH,OH on both faces
      NaOMe   rule E: an epoxide opened by methoxide under base, then workup
      PCC     rule O: one level
    """
    cur = [canon(start)]
    for step in steps:
        nxt: list[str] = []
        for s in cur:
            m = mol(s)
            has_ene = m.HasSubstructMatch(Chem.MolFromSmarts("C=C"))
            has_ep = m.HasSubstructMatch(Chem.MolFromSmarts("[#6;r3]1[#8;r3][#6;r3]1"))
            has_oh = len(hydroxyls(s)) == 1
            if step == "H2SO4" and has_oh:
                got = zaitsev(e1(s, *the_oh(s))) or e1(s, *the_oh(s))[0]
                nxt.append(got)
            elif step == "mCPBA" and has_ene:
                nxt += add_across(s, "epoxide")
            elif step == "OsO4" and has_ene:
                nxt += add_across(s, "syn")
            elif step == "H3O+" and has_ep:
                nxt += open_epoxide(s, True, "O")
            elif step == "NaOMe" and has_ep:
                nxt += open_epoxide(s, False, "OC")
            elif step == "PCC" and hydroxyls(s):
                got = oxidize(s, False)
                nxt += got if got else [s]
            else:
                nxt.append(s)
        cur = sorted(set(canon(x) for x in nxt))
    return cur


def alkylate_alkyne(smi: str, group: str) -> str:
    """NaNH2 then R-Br on a terminal alkyne: the C-H becomes C-R (Orgo I)."""
    c = match_one(smi, "[CH1]#C")[0]
    rw = fixed(mol(smi))
    set_h(rw, c, -1)
    add_frag(rw, c, group)
    return finish(rw)


def synthesis_items() -> list:
    node = "u5-synthesis"

    def worked() -> None:
        s = "OC1CCCC1"
        target = add_across("C1=CCCC1", "anti")
        routes = {"right": ["H2SO4", "mCPBA", "H3O+"], "os": ["H2SO4", "OsO4"], "noene": ["mCPBA", "H3O+"]}
        got = {k: run_route(s, r) for k, r in routes.items()}
        hit = [k for k, v in got.items() if v == target]
        mcq(node, "u5-syn-worked", "Worked example. Cyclopentanol to trans-cyclopentane-1,2-diol. Pick the route.",
            [("right", "1. H₂SO₄, heat 2. mCPBA 3. H₃O⁺",
              "Dehydration gives cyclopentene, mCPBA puts an O on one face, and water opens it from the other face. The two OH end trans."),
             ("os", "1. H₂SO₄, heat 2. OsO₄, NMO",
              "The alkene step is right, but OsO₄ adds both OH on one face. That gives the cis diol, not the trans one."),
             ("noene", "1. mCPBA 2. H₃O⁺",
              "mCPBA needs a C=C, and cyclopentanol has none. Nothing happens until the OH is turned into an alkene.")],
            hit[0] if len(hit) == 1 else None, "right",
            "Worked example, backwards first. Step 1: two OH on opposite faces is what opening an epoxide gives. Step 2: the epoxide comes from an alkene. Step 3: the alkene comes from the alcohol by dehydration. Step 4: run it forwards, hot H₂SO₄, then mCPBA, then H₃O⁺.",
            prov("each route run step by step through rules C and E (run_route); only one ends at the trans diol", ALK),
            pair(nm(s, "cyclopentanol"), named(target[0], cip_name(target[0], "cyclopentane-1,2-diol"), "the target, trans diol")),
            level=0, concepts=GEOM,
            brief="First step: look at the target and name the last reaction that could have made it.")

    def pretest() -> None:
        s, target = "OC1CCCCC1", add_across("C1=CCCCC1", "epoxide")
        routes = {"right": ["H2SO4", "mCPBA"], "swap": ["mCPBA", "H2SO4"], "pcc": ["PCC", "mCPBA"]}
        got = {k: run_route(s, r) for k, r in routes.items()}
        hit = [k for k, v in got.items() if v == target]
        mcq(node, "u5-syn-pretest", "Cyclohexanol to cyclohexene oxide in two steps. Pick the order.",
            [("right", "1. H₂SO₄, heat 2. mCPBA",
              "The OH cannot become an epoxide directly. Dehydration first makes the C=C, and mCPBA then adds one O across it."),
             ("swap", "1. mCPBA 2. H₂SO₄, heat",
              "mCPBA finds no C=C in cyclohexanol, so step 1 does nothing. Step 2 then stops at cyclohexene."),
             ("pcc", "1. PCC 2. mCPBA",
              "PCC makes cyclohexanone, which has no C=C for mCPBA. The route never reaches an epoxide.")],
            hit[0] if len(hit) == 1 else None, "right",
            "An OH cannot leave as it is, so the first step turns it into something that can react, here the alkene. Only then is there a C=C for mCPBA. Work backwards: the epoxide needs an alkene, and the alkene comes from the alcohol.",
            prov("each order run through rules C, E and O (run_route); only one ends at the epoxide", EPX),
            pair(nm(s, "cyclohexanol"), named(target[0], "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "the target epoxide")),
            level=2, concepts=SYN)

    def exam_rule() -> None:
        conv = "the course exam's synthesis questions ask for the reagents and product of each step, with no mechanism (COURSE-OUTLINE-ORGO2 section 6)"
        mcq(node, "u5-syn-exam-rule", "A student writes a route with curved arrows for every step. Find the slip.",
            [("reagents", "The exam wants reagents and products, not arrows",
              "A route answer lists each step's reagents and the product it makes. Mechanisms have their own questions."),
             ("none", "There is no slip, arrows earn the marks",
              "Arrows are not what a synthesis question marks. Missing reagents or a missing product costs the points."),
             ("one", "Only the last product needs drawing",
              "Every step's product is drawn, so a marker can follow the route. Workup is its own numbered step.")],
            "reagents", "reagents",
            "A common mix-up. A synthesis answer lists the reagents and the product of each step, with workup as its own step. It needs no mechanism. Arrows belong to mechanism questions.",
            prov("the course's synthesis answer format", ALK, conv),
            lead("OC1CCCC1", "cyclopentanol", "a route answer"), level=1, concepts=GEOM, convention=conv)

    def ts_ether() -> None:
        alc, target = S["3mb2ol"], "COC(C)C(C)C"
        c, o = the_oh(alc)
        ms = "COS(=O)(=O)c1ccc(C)cc1"
        mc, _ = tosylate_atoms(ms)
        right = o_alkylate(alc, "C") if cdeg(mol(ms), mc) <= 1 else None
        ts2 = tosylate(alc)
        c2, _ = tosylate_atoms(ts2)
        wrong_ts = canon(o_alkylate("CO", "C(C)C(C)C")) if cdeg(mol(ts2), c2) <= 1 else zaitsev(e1(alc, c, o, allow_shift=False))
        acid = sn1(alc, c, o, "OC")
        got = {"right": right, "ts2": wrong_ts, "acid": acid}
        hit = [k for k, v in got.items() if v is not None and canon(v) == canon(target)]
        mcq(node, "u5-syn-ts-ether", "3-Methylbutan-2-ol to 2-methoxy-3-methylbutane. Pick the route.",
            [("right", "Tosylate CH₃OH, then add the 2° alkoxide",
              "The SN2 carbon is the methyl of methyl tosylate, wide open. The 2° alkoxide attacks it and nothing shifts."),
             ("ts2", "Tosylate the 2° alcohol, then add NaOCH₃",
              "Now the SN2 carbon is 2° and methoxide is a strong base, so E2 wins and an alkene forms."),
             ("acid", "Heat it with CH₃OH and H₂SO₄",
              "Acid makes a 2° cation, which takes a hydride and becomes 3°. The OCH₃ lands on the wrong carbon.")],
            hit[0] if len(hit) == 1 else None, "right",
            "Two things decide this route. The acid route makes a cation that shifts, so it misses. A Williamson works only when the carbon being attacked is methyl or 1°. So put the leaving group on the methyl, as methyl tosylate, and let the 2° alkoxide attack it.",
            prov("rule C for the acid route, rule W on each tosylate carbon, rule T for the tosylate", ETH,
                 "a strong base on a secondary sulfonate eliminates"),
            pair(nm(alc, "3-methylbutan-2-ol"), nm(target, "2-methoxy-3-methylbutane", "the target ether")),
            level=2, concepts=REARR)

    def why_order() -> None:
        has_oh = bool(hydroxyls("CO"))
        poor = PKA_TABLE["water"] > PKA_TABLE["hydronium"]
        mcq(node, "u5-syn-why-order", "The route makes the tosylate first and adds the alkoxide second. Pick why.",
            [("lg", "Until then, the OH would have to leave",
              "An alkoxide meeting plain CH₃OH would need OH⁻ to leave, and it leaves badly. The tosylate gives it a good leaving group first."),
             ("inv", "Tosylation inverts the carbon first",
              "TsCl reacts at the O and never touches the carbon. A methyl has no stereocentre anyway."),
             ("acid", "The alkoxide needs acid to work",
              "Acid would protonate the alkoxide and stop it. A Williamson runs without acid.")],
            "lg" if has_oh and poor else None, "lg",
            "Each step needs what the step before made. SN2 needs a leaving group, and an OH is not one: it would leave as hydroxide, whose conjugate acid, water, is weak. Tosylating first gives a good leaving group, and then the alkoxide can push it out.",
            prov("the methanol O read as an O-H by RDKit; leaving groups ranked by conjugate acid on the course ladder", ROH),
            lead("CO", "methanol", "methanol, before and after TsCl"), level=2, concepts=LG)

    def diol_face() -> None:
        s = "OC1CCCCCC1"
        target = add_across("C1=CCCCCC1", "syn")
        routes = {"right": ["H2SO4", "OsO4"], "anti": ["H2SO4", "mCPBA", "H3O+"], "late": ["OsO4", "H2SO4"]}
        got = {k: run_route(s, r) for k, r in routes.items()}
        hit = [k for k, v in got.items() if v == target]
        mcq(node, "u5-syn-diol-face", "Cycloheptanol to cis-cycloheptane-1,2-diol. Pick the route.",
            [("right", "1. H₂SO₄, heat 2. OsO₄, NMO",
              "Dehydration makes cycloheptene, and OsO₄ adds both OH from one face. Both OH on one face is cis."),
             ("anti", "1. H₂SO₄, heat 2. mCPBA 3. H₃O⁺",
              "The epoxide route adds the two OH on opposite faces. That is the trans diol."),
             ("late", "1. OsO₄, NMO 2. H₂SO₄, heat",
              "OsO₄ needs a C=C, and the alcohol has none yet. The route ends at cycloheptene.")],
            hit[0] if len(hit) == 1 else None, "right",
            "Work backwards from the target. Two OH on the same face is what OsO₄ gives, so the last step is OsO₄. OsO₄ needs an alkene, and the alkene comes from the alcohol by dehydration. Which face the target needs picks the reagent.",
            prov("each route run step by step through rules C and E (run_route); only one ends at the cis diol", ALK),
            pair(nm(s, "cycloheptanol"), named(target[0], cip_name(target[0], "cycloheptane-1,2-diol"), "the target, cis diol")),
            level=2, concepts=SYN)

    def ether_two() -> None:
        target = "COC1(C)CCCCC1"
        am_ok = canon(markovnikov("CC1=CCCCC1", "OC", False)) == canon(target)
        wl_ok = williamson_ok("CC1([O-])CCCCC1", "CI") and canon(o_alkylate("CC1(O)CCCCC1", "C")) == canon(target)
        bad_ok = williamson_ok("C[O-]", "CC1(Br)CCCCC1")
        fails = [k for k, ok in (("am", am_ok), ("wl", wl_ok), ("bad", bad_ok)) if not ok]
        mcq(node, "u5-syn-ether-two", "Two routes reach 1-methoxy-1-methylcyclohexane. Pick the one that fails.",
            [("bad", "NaOCH₃ on 1-bromo-1-methylcyclohexane",
              "The C-Br carbon is 3°. Methoxide cannot reach its back side, so it takes an H and gives an alkene."),
             ("am", "1-Methylcyclohexene: Hg(OAc)₂, CH₃OH, NaBH₄",
              "This works. Methanol adds to the more substituted carbon of the C=C, with no shift."),
             ("wl", "The 3° alkoxide with CH₃I",
              "This works too. The crowded group is on the O, and the carbon attacked is a methyl.")],
            fails[0] if len(fails) == 1 else None, "bad",
            "More than one route can be right. Alkoxymercuration puts OCH₃ on the more substituted carbon, and a Williamson with the crowded group on the O and CH₃I as the partner also works. Only the route that asks methoxide to attack a 3° carbon fails.",
            prov("rule M on the alkene, rule W on each halide", ETH),
            lead(target, "1-methoxy-1-methylcyclohexane", "the target ether"), level=2, concepts=REARR)

    def open_ox() -> None:
        s = "C=CCC"
        got = run_route(s, ["mCPBA", "NaOMe", "PCC"])
        pick(node, "u5-syn-open-ox", "But-1-ene: 1. mCPBA 2. NaOCH₃, then H₃O⁺ 3. PCC. Pick the product.",
             [("right", "COCC(=O)CC", "1-methoxybutan-2-one", "1-Methoxybutan-2-one",
               "The epoxide opens at its CH₂ under base, which leaves the OH on the inner carbon. PCC turns that 2° alcohol into a ketone."),
              ("acid", "CCC(OC)C=O", "2-methoxybutanal", "2-Methoxybutanal",
               "That needs methoxide on the inner carbon, the acid pattern. Under base it goes to the open CH₂."),
              ("stop", "COCC(O)CC", "1-methoxybutan-2-ol", "1-Methoxybutan-2-ol",
               "This is the product after step 2. Step 3, PCC, still oxidises the 2° alcohol.")],
             got, "right",
             "Run it forwards one step at a time. mCPBA makes 2-ethyloxirane. Methoxide opens it at the less crowded CH₂, so after workup the OH sits on C2. PCC then turns that 2° alcohol into the ketone, 1-methoxybutan-2-one.",
             prov("the route run step by step through rules E and O (run_route)", EPO),
             lead(s, "but-1-ene", "but-1-ene, three steps"), level=2, concepts=GEOM, flat_key=True)

    def protect() -> None:
        s = "C#CCCCO"
        oh_first = PKA_TABLE["alcohol"] < PKA_TABLE["terminal_alkyne_ch"]
        tbs = o_alkylate(s, TBS)
        right = silyl_off(alkylate_alkyne(tbs, "CC"))
        kept = alkylate_alkyne(tbs, "CC")
        bare = o_alkylate(s, "CC") if oh_first else alkylate_alkyne(s, "CC")
        pick(node, "u5-syn-protect", "Pent-4-yn-1-ol: 1. TBSCl 2. NaNH₂ 3. CH₃CH₂Br 4. TBAF. Pick the product.",
             [("right", right, "hept-4-yn-1-ol", "Hept-4-yn-1-ol",
               "TBS masks the OH, NaNH₂ then takes the alkyne H, the ethyl goes on that carbon, and TBAF unmasks the OH."),
              ("kept", kept, "tert-butyl(hept-4-yn-1-yloxy)dimethylsilane", "Still masked",
               "This is the product before step 4. TBAF cuts the Si-O bond and gives the OH back."),
              ("bare", bare, "5-ethoxypent-1-yne", "5-Ethoxypent-1-yne",
               "This is what happens with no TBS. NaNH₂ takes the O-H first, the more acidic H, and the ethyl ends on oxygen.")],
             [right], "right",
             f"Protect, react, deprotect. The O-H (pKa {pka('alcohol')}) is more acidic than the alkyne C-H (pKa {pka('terminal_alkyne_ch')}), and {gap('terminal_alkyne_ch', 'alcohol')}, so it must be masked first. Then NaNH₂ and CH₃CH₂Br add the ethyl to the alkyne, and TBAF frees the OH.",
             prov("rule T for TBS on and off, the alkyne alkylated by graph edit, acidity from the course pKa ladder", PROT),
             lead(s, "pent-4-yn-1-ol", "pent-4-yn-1-ol, four steps"), level=2, concepts=PROTECT,
             brief=f"O-H pKa {pka('alcohol')}. Alkyne C-H pKa {pka('terminal_alkyne_ch')}.")

    return [pretest, worked, exam_rule, ts_ether, why_order, diol_face, ether_two, open_ox, protect]


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in worked_items() + why_items() + stereo_picks() + synthesis_items():
        try:
            fn()
        except Exception as exc:  # the collecting pass runs on placeholder structures
            if module.COLLECT:
                continue
            fail(f"{fn.__qualname__}: {type(exc).__name__}: {exc}")
    # The four section quizzes (UNIT-5-PLAN "Checkpoints and test-outs", 30 Nov 2026): scripts/u5_quizzes_nov30.py.
    import u5_quizzes_nov30
    u5_quizzes_nov30.build_all(module)
    if module.COLLECT:
        return
    # Each worked example opens its lesson; each stereo pick closes it (plan play order).
    for node, wid in (("u5-roh-rx", "u5-rx-worked"), ("u5-tosylate", "u5-ts-worked"), ("u5-dehydration", "u5-dh-worked"),
                      ("u5-oxidation", "u5-ox-worked"), ("u5-williamson", "u5-wl-worked"), ("u5-protecting", "u5-pg-worked"),
                      ("u5-epoxidation", "u5-ep-worked"), ("u5-ep-acid", "u5-ea-worked"), ("u5-ep-base", "u5-eb-worked"),
                      ("u5-syn-diol", "u5-sd-worked"), ("u5-anti-diol", "u5-ad-worked"), ("u5-appel", "u5-ap-worked"),
                      ("u5-swern", "u5-sw-worked"), ("u5-alkoxymerc", "u5-am-worked"), ("u5-cleavage", "u5-cl-worked"),
                      ("u5-diol-cleave", "u5-dc-worked"), ("u5-thiols", "u5-th-worked"), ("u5-synthesis", "u5-syn-worked")):
        if node in module.POOLS:
            place(node, wid, 0)
