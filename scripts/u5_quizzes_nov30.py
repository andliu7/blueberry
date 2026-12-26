"""
Unit 5 section quizzes (UNIT-5-PLAN "Checkpoints and test-outs", built 30 Nov
2026). A DRAFT, like every entry in scripts/u5_pools.py. u5_pools_nov30.py
calls build_all() from its own build_all(); nothing here runs on its own.

THE SHAPE is Unit 1's and Unit 4's: a quiz is a map node with role "quiz"
whose own pool plays as one in-a-row run (beats/practice/pools.ts). Every item
is L2 or L3, mixes that section's ideas (no idea more than three in a row),
carries the plan's spaced items, and asks nothing a lesson before it has not
taught. Side quests are never asked.

  u5-quiz-a  Making OH leave              7 items (u5-qa-*)
  u5-quiz-b  Oxidise, alkylate, mask      7 items (u5-qb-*, plus u5-ox-ladder)
  u5-quiz-c  Ethers and the epoxide       7 items (u5-qc-*)
  u5-quiz-d  Opening epoxides, diols      8 items (u5-qd-*, plus u5-exam-match-ox)

The plan's proposals built here, each reversible (owner questions open):
  - u5-ox-ladder and u5-exam-match-ox MOVE from U5_UNWIRED into quizzes B and
    D (plan: "moved from U5_UNWIRED, ASK"). The board keeps levels [1, 2]: the
    shared match() helper builds pool boards at level 1 (see move_unwired).
  - The plan's drawn L3 items that turn on wedges (u5-qc-draw, u5-qd-draw) are
    "pick the drawn structure" at L2, the plan's own fallback while owner
    question 11 (does the drawing tool grade wedges) is open. u5-qa-draw has
    no stereo, so it is a real drawing, graded on connectivity.
  - u5-qb-synth (typed protect, react, deprotect) is a drawn pick at L2: the
    game has no typed synthesis beat, as in u5-synthesis.

Every answer is derived through u5_pools.py's own rules (S, T, C, O, W, E, M,
X); stereo is built in 3D and read back; ring cis and trans are read from 3D
faces. pKa values come from packages/curriculum/src/pka.ts. Where a reason
rests on a rule RDKit cannot check, the entry's provenance names it.
"""

from __future__ import annotations

import types

from rdkit import Chem

import option_cards as oc

import u5_pools_nov30 as n30

g: types.ModuleType  # u5_pools, bound by build_all()

QA, QB, QC, QD = "u5-quiz-a", "u5-quiz-b", "u5-quiz-c", "u5-quiz-d"

# Play order. Production (a drawing, or the drawn pick standing in for one) plays last.
ORDER = {
    QA: ["u5-qa-route", "u5-qa-two-step", "u5-qa-space-u2-keq", "u5-qa-e1-vs-e2", "u5-qa-space-u1-allylic",
         "u5-qa-why-lg", "u5-qa-draw"],
    QB: ["u5-qb-ox-pair", "u5-qb-wl-route", "u5-qb-space-ts", "u5-ox-ladder", "u5-qb-pg", "u5-qb-space-shift",
         "u5-qb-synth"],
    QC: ["u5-qc-am-vs-acid", "u5-qc-cleave-set", "u5-qc-ep-geometry", "u5-qc-space-wl", "u5-qc-halohydrin",
         "u5-qc-space-ox", "u5-qc-draw"],
    QD: ["u5-qd-acid-base", "u5-qd-meso", "u5-qd-anti", "u5-exam-match-ox", "u5-qd-space-dh", "u5-qd-space-pg",
         "u5-qd-matched-pair", "u5-qd-draw"],
}

# Moved from U5_UNWIRED (plan proposal): (entry id, quiz).
MOVED = (("u5-ox-ladder", QB), ("u5-exam-match-ox", QD))


def _bind(module: types.ModuleType) -> None:
    global g
    g = module
    names = ("mcq", "pick", "named", "nm", "lead", "pair", "structure", "prov", "canon", "mol", "the_oh", "swap",
             "sn1", "sn2_3d", "e1", "zaitsev", "oxidize", "shifted", "cdeg", "add_across", "open_epoxide",
             "describe_set", "cip_name", "epoxide_atoms", "tosylate", "tosylate_atoms", "o_alkylate",
             "williamson_ok", "silyl_off", "benzyl_off", "markovnikov", "ether_cleave", "opsin_smiles", "fixed",
             "set_h", "finish", "match_one", "hydroxyls", "drop_fragment", "fail", "check_name", "figure",
             "lint_copy", "components", "PKA_TABLE", "TBS", "SET_TEXT", "IDS", "POOLS", "VISUALS", "CAPS",
             "ROH", "OXI", "PROT", "ETH", "CLV", "EPX", "EPO", "ALK",
             "LG", "REARR", "OXL", "GEOM", "SYN", "PROTECT", "DEPROT")
    for n in names:
        globals()[n] = getattr(module, n)


pka, gap, cis_on_ring, run_route, alkylate_alkyne = n30.pka, n30.gap, n30.cis_on_ring, n30.run_route, n30.alkylate_alkyne
RES = ("resonance_delocalisation",)
LADDER_SPACED = "Unit 2 Stage A spaced item"


# ---------------------------------------------------------------------------
# Item shapes this module adds
# ---------------------------------------------------------------------------

def set_pick(node: str, id: str, prompt: str, opts: list[tuple[str, list[str], list[str], str, str]],
             derived: list[str], correct: str, explanation: str, provenance: str, visual: dict, **kw) -> None:
    """
    An MCQ whose options are product SETS, each drawn as one tile holding every
    product. opts: (option id, SMILES list, OPSIN name per SMILES, text, why).
    The key is the one option whose set equals the derived set.
    """
    want = sorted(canon(s) for s in derived)
    hits = [o for o, smis, _, _, _ in opts if sorted(canon(s) for s in smis) == want]
    tiles = {}
    for o, smis, names, _, _ in opts:
        for s, n in zip(smis, names):
            check_name(canon(s), n, f"{id}::{o}")
        tiles[o] = {"figure": figure(".".join(canon(s) for s in smis)), "name": " and ".join(names)}
    mcq(node, id, prompt, [(o, t, w) for o, _, _, t, w in opts], hits[0] if len(hits) == 1 else None, correct,
        explanation, provenance, visual, tiles=tiles, **kw)


def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, visual: dict, answer: str, answer_name: str, why: str, look_at: str,
         explanation: str, provenance: str, misses: list[tuple[str, str, str, str]],
         concepts: tuple[str, ...]) -> None:
    """
    One "Draw it" entry (beats/draw), in Unit 4's shape: graded on the standard
    InChI, stereo off. misses: (id, SMILES, name, coach line), structures the
    same model says a student is likely to draw instead.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    check_name(smi, answer_name, id)
    key = inchi_of(smi)
    out_misses = []
    for mid, msmi, mname, says in misses:
        lint_copy(f"{id} miss {mid}", says, CAPS["why"])
        check_name(canon(msmi), mname, f"{id} miss {mid}")
        mi = inchi_of(canon(msmi))
        if mi == key:
            fail(f"{id}: miss {mid} grades as the answer")
        out_misses.append({"id": mid, "inchi": mi, "smiles": canon(msmi), "name": mname, "says": says})
    beat = {"kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [3], "prompt": prompt,
            "visual": visual,
            "answer": {"smiles": smi, "inchi": key, "name": answer_name, "figure": figure(smi)},
            "stereo": False, "why": why, "lookAt": look_at}
    if out_misses:
        beat["misses"] = out_misses
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance,
         "placeholder": True})


def allylic_bromides(smi: str) -> list[str]:
    """
    HBr on an allylic alcohol: water leaves, and the cation beside the C=C has
    its + charge on both ends (Unit 1's allylic cation). Br bonds at either end.
    Built by graph edit: one product with Br where the OH was, one with the C=C
    moved over and Br on the far carbon.
    """
    c, o = the_oh(smi)
    m = mol(smi)
    if shifted(m, c)[2] != "none":
        raise ValueError(f"{smi}: the cation shifts first")
    near = swap(smi, c, o, "Br")
    for b in m.GetAtomWithIdx(c).GetNeighbors():
        for bond in b.GetBonds():
            far = bond.GetOtherAtomIdx(b.GetIdx())
            if bond.GetBondType() == Chem.BondType.DOUBLE and far != c:
                for a in m.GetAtoms():
                    a.SetIntProp("orig", a.GetIdx())
                rw = fixed(m)
                rw.RemoveBond(c, o)
                rw.GetBondBetweenAtoms(c, b.GetIdx()).SetBondType(Chem.BondType.DOUBLE)
                rw.GetBondBetweenAtoms(b.GetIdx(), far).SetBondType(Chem.BondType.SINGLE)
                rw = drop_fragment(rw, c)
                idx = [x.GetIdx() for x in rw.GetAtoms() if x.GetIntProp("orig") == far][0]
                g.add_frag(rw, idx, "Br")
                return sorted({canon(near), canon(finish(rw))})
    raise ValueError(f"{smi}: no C=C beside the OH carbon")


def grignard_route(start: str, steps: list[str]) -> str:
    """
    The protect, Mg, oxirane, workup, deprotect route, one step at a time.
      TBSCl   rule T: the one O-H becomes O-TBS
      Mg      the C-Br becomes a Grignard; with an O-H still present the
              Grignard takes that proton at once and becomes C-H (convention:
              any O-H proton destroys a Grignard, the u0:carbon-base primer)
      oxirane a live Grignard opens oxirane at a CH2 (rule E, base): C-CH2CH2-O
              then the workup proton gives the alcohol; with no Grignard the
              C-Br does not open it
      TBAF    rule T reversed: Si-O cut
    """
    cur, live = canon(start), False
    for step in steps:
        if step == "TBSCl" and len(hydroxyls(cur)) == 1:
            cur = canon(o_alkylate(cur, TBS))
        elif step == "Mg":
            c, x = match_one(cur, "[CX4]Br")
            if hydroxyls(cur):
                m = mol(cur)
                for a in m.GetAtoms():
                    a.SetIntProp("orig", a.GetIdx())
                rw = fixed(m)
                rw.RemoveBond(c, x)
                set_h(rw, c, 1)
                rw = drop_fragment(rw, c)
                cur, live = canon(finish(rw)), False
            else:
                live = True
        elif step == "oxirane" and live:
            c, x = match_one(cur, "[CX4]Br")
            cur, live = canon(swap(cur, c, x, "CCO")), False
        elif step == "TBAF" and mol(cur).HasSubstructMatch(Chem.MolFromSmarts("[Si]O")):
            cur = canon(silyl_off(cur))
    return cur


# ---------------------------------------------------------------------------
# u5-quiz-a: Making OH leave (u5-roh-rx, u5-tosylate, u5-dehydration)
# ---------------------------------------------------------------------------

def quiz_a() -> list:
    def route() -> None:
        s, target = "CCC(O)C(C)C", "CCC(Br)C(C)C"
        c, o = the_oh(s)
        if shifted(mol(s), c)[2] != "H":
            fail("u5-qa-route: the cation does not take a hydride")
        got = {"pbr3": swap(s, c, o, "Br"), "hbr": sn1(s, c, o, "Br"), "nabr": None}
        hit = [k for k, v in got.items() if v is not None and canon(v) == canon(target)]
        mcq(QA, "u5-qa-route", "Turn 2-methylpentan-3-ol into 3-bromo-2-methylpentane. Pick the reagent.",
            [("pbr3", "PBr₃",
              "PBr₃ bonds the O to phosphorus, and bromide pushes it out from behind. No cation forms, so Br lands where the OH was."),
             ("hbr", "HBr",
              "HBr makes a 2° cation next to a carbon holding an H and three carbons. The H moves over, and Br ends on that 3° carbon."),
             ("nabr", "NaBr",
              "Bromide alone would have to push out OH⁻, which leaves badly. With no acid and no P, nothing happens.")],
            hit[0] if len(hit) == 1 else None, "pbr3",
            "Ask first whether a cation can form. HBr would make a 2° cation that takes an H from its neighbour and becomes 3°, so Br would land one carbon over. PBr₃ never makes a cation, so Br replaces the OH where it sits.",
            prov("Rule C for HBr (hydride shift to the 3° carbon), rule S for PBr₃ (no cation, no shift)", ROH),
            pair(nm(s, "2-methylpentan-3-ol"), nm(target, "3-bromo-2-methylpentane", "the target")),
            level=2, concepts=REARR)

    def two_step() -> None:
        s = opsin_smiles("cis-3-methylcyclopentan-1-ol")
        if not cis_on_ring(s, "[CX4;R][OX2H]", "[CX4;R][CH3]"):
            fail("u5-qa-two-step: the start does not read cis in 3D")
        ots = tosylate(s)
        c, o = tosylate_atoms(ots)
        inv, ret = canon(sn2_3d(ots, c, o, "Br")), canon(sn2_3d(ots, c, o, "Br", invert=False))
        if cis_on_ring(inv, "[CX4;R]Br", "[CX4;R][CH3]") or not cis_on_ring(ret, "[CX4;R]Br", "[CX4;R][CH3]"):
            fail("u5-qa-two-step: cis and trans read the wrong way in 3D")
        stem = "1-bromo-3-methylcyclopentane"
        pick(QA, "u5-qa-two-step", "cis-3-Methylcyclopentanol: TsCl and pyridine, then NaBr. Pick the drawn product.",
             [("trans", inv, cip_name(inv, stem, ("1", "3")), "Br trans to CH₃",
               "TsCl keeps the carbon, so the tosylate is still cis. Bromide then comes in from the far face and flips that carbon, so Br ends trans to the methyl."),
              ("cis", ret, cip_name(ret, stem, ("1", "3")), "Br cis to CH₃",
               "Cis would mean neither step flipped the carbon. Tosylation keeps it, but the SN2 step inverts it."),
              ("ene", "CC1CC=CC1", "4-methylcyclopent-1-ene", "4-Methylcyclopentene",
               "Bromide is a good nucleophile and a weak base, so it substitutes. It does not pull off an H to make an alkene.")],
             [inv], "trans",
             "Count the flips. Making the tosylate breaks only O-H, so the carbon keeps its groups. Bromide then attacks from behind and inverts it. One flip in all, so cis becomes trans.",
             prov("Rule T then rule S in 3D; cis and trans read from the ring faces; R and S read back by OPSIN", ROH),
             lead(s, cip_name(s, "3-methylcyclopentan-1-ol", ("1", "3")), "cis-3-methylcyclopentanol"),
             level=2, concepts=LG)

    def space_keq() -> None:
        best = "h2o" if PKA_TABLE["hydronium"] < PKA_TABLE["water"] else "oh"
        d = PKA_TABLE["water"] - PKA_TABLE["hydronium"]
        mcq(QA, "u5-qa-space-u2-keq", "Unit 2 ranked acids by pKa. Use it to pick the group that leaves carbon more readily.",
            [("h2o", "H₂O, from the protonated OH",
              f"Water's conjugate acid is H₃O⁺, pKa {pka('hydronium')}, a very strong acid. So water is a very steady leaving group."),
             ("oh", "OH⁻, from the OH as it is",
              f"Hydroxide's conjugate acid is water, pKa {pka('water')}, a weak acid. So hydroxide is a poor leaving group."),
             ("same", "Both leave about as well",
              f"Their conjugate acids are {d:g} pKa units apart, a huge gap. The two leave nothing alike.")],
            best, "h2o",
            f"A group leaves well when its conjugate acid is strong. H₃O⁺ (pKa {pka('hydronium')}) is far stronger than H₂O (pKa {pka('water')}): {gap('water', 'hydronium')} pKa units. So water leaves readily and hydroxide does not, which is why the acid comes first.",
            prov("leaving groups ranked by conjugate acid on the course pKa ladder (packages/curriculum/src/pka.ts); "
                 "spaced from Unit 2 Stage A (pka_keq_viability)", ROH),
            pair(named("CCC(C)O", "butan-2-ol", "the OH as it is"),
                 named("CCC(C)[OH2+]", "", "the OH after H⁺ adds", check=False)),
            brief=f"H₃O⁺ pKa {pka('hydronium')}. H₂O pKa {pka('water')}.", level=2, concepts=DEPROT)

    def e1_vs_e2() -> None:
        s = "CC1(C)CCCCC1O"
        c, o = the_oh(s)
        if shifted(mol(s), c)[2] != "C":
            fail("u5-qa-e1-vs-e2: the acid cation does not take a methyl")
        no_shift = e1(s, c, o, allow_shift=False)
        acid = e1(s, c, o)
        major = zaitsev(acid)
        exo = [x for x in acid if x != major and mol(x).HasSubstructMatch(Chem.MolFromSmarts("[CH2]=C"))]
        pick(QA, "u5-qa-e1-vs-e2", "2,2-Dimethylcyclohexanol: hot H₂SO₄ in one flask, POCl₃ in another. Pick the POCl₃ alkene.",
             [("e2", no_shift[0] if len(no_shift) == 1 else "C=C", "3,3-dimethylcyclohex-1-ene", "3,3-Dimethylcyclohexene",
               "POCl₃ makes the O leave as pyridine takes an H in the same step. With no cation nothing moves, and only the CH₂ side has an H."),
              ("acid", major or "C=C", "1,2-dimethylcyclohex-1-ene", "1,2-Dimethylcyclohexene",
               "That is the hot H₂SO₄ flask. Acid makes a cation, a methyl moves over, and the C=C forms with four carbons on it."),
              ("exo", exo[0] if exo else "C=C", "1-methyl-2-methylidenecyclohexane", "1-Methyl-2-methylidenecyclohexane",
               "This skeleton has moved, and a move needs a cation. POCl₃ never makes one.")],
             no_shift if len(no_shift) == 1 else None, "e2",
             "Same alcohol, two routes. Hot acid makes a cation, which takes a methyl from its neighbour and becomes 3°, then gives 1,2-dimethylcyclohexene. POCl₃ and pyridine remove the O and an H together, so no cation forms and the only H in reach gives 3,3-dimethylcyclohexene.",
             prov("POCl₃: beta H loss enumerated from the unshifted carbon; H₂SO₄: rule C methyl shift then E1 products ranked", ROH,
                  "Zaitsev: the most substituted alkene is the major acid product"),
             lead(s, "2,2-dimethylcyclohexan-1-ol", "2,2-dimethylcyclohexanol, two flasks"), level=2, concepts=REARR)

    def space_allylic() -> None:
        s = "CC(O)C=C"
        got = allylic_bromides(s)
        near, far = "CC(Br)C=C", "CC=CCBr"
        set_pick(QA, "u5-qa-space-u1-allylic", "But-3-en-2-ol meets HBr. Unit 1's allylic cation decides. Pick every bromide.",
                 [("both", [near, far], ["3-bromobut-1-ene", "1-bromobut-2-ene"], "Both bromides",
                   "The cation sits next to the C=C, so its + charge is shared with the end carbon. Bromide bonds at either end."),
                  ("near", [near], ["3-bromobut-1-ene"], "Only 3-bromobut-1-ene",
                   "Br where the OH was is one product. But the + charge is shared, so the end carbon takes Br too."),
                  ("far", [far], ["1-bromobut-2-ene"], "Only 1-bromobut-2-ene",
                   "Bromide can bond at the far end, but it can also bond where the + charge started.")],
                 got, "both",
                 "Water leaves and a 2° cation forms right beside the C=C. That makes it allylic, as in Unit 1: the + charge is shared between C2 and C4. Bromide bonds at either carbon, so two bromides form.",
                 prov("rule C: cation at the OH carbon, no shift; its allylic partner found by a graph walk across the C=C "
                      "(Unit 1, allylic cation); spaced from Unit 1 Stages A and B", ROH),
                 lead(s, "but-3-en-2-ol", "but-3-en-2-ol + HBr"), level=2, concepts=RES)

    def why_lg() -> None:
        s, target = "CCCC(O)C(C)C", "CCCC(Br)C(C)C"
        c, o = the_oh(s)
        ots = tosylate(s)
        tc, to = tosylate_atoms(ots)
        ok = shifted(mol(s), c)[2] != "none" and canon(swap(ots, tc, to, "Br")) == canon(target) \
            and canon(sn1(s, c, o, "Br")) != canon(target)
        mcq(QA, "u5-qa-why-lg", "2-Methylhexan-3-ol needs Br on C3, not C2. Pick why TsCl then NaBr beats HBr.",
            [("nocat", "The tosylate leaves with no cation",
              "Bromide pushes the tosylate out from behind in one step. With no cation, there is nothing to shift."),
             ("steady", "TsCl makes the cation steadier",
              "The tosylate route makes no cation at all. That is why it works here."),
             ("weak", "HBr cannot protonate a 2° OH",
              "HBr protonates the OH easily. The trouble is the cation that forms next, which shifts.")],
            "nocat" if ok else None, "nocat",
            "HBr makes a 2° cation beside a carbon that holds an H, and the H moves over to make it 3°, so Br lands on C2. The tosylate route never makes a cation: bromide pushes the tosylate out from behind, so Br lands on C3.",
            prov("rule C on the HBr route (hydride shift), rules T and S on the tosylate route (no cation)", ROH),
            lead(s, "2-methylhexan-3-ol", "2-methylhexan-3-ol"), level=2, concepts=LG)

    def draw_shift() -> None:
        s = "CCC(CC)C(C)O"
        c, o = the_oh(s)
        if shifted(mol(s), c)[2] != "H":
            fail("u5-qa-draw: the cation does not take a hydride")
        ans = sn1(s, c, o, "Br")
        draw(QA, "u5-qa-draw", "Draw the major product of 3-ethylpentan-2-ol with HBr.",
             lead(s, "3-ethylpentan-2-ol", "3-ethylpentan-2-ol + HBr"),
             ans, "3-bromo-3-ethylpentane",
             "Water leaves to give a 2° cation. The carbon beside it holds an H and three carbons, so the H moves over and the cation becomes 3°. Bromide bonds there.",
             "Find the cation, then check its neighbours for an H that can move.",
             "Follow the cation. Protonated, the OH leaves as water and leaves a 2° cation. Its neighbour carries three carbons and an H, so a hydride shift makes a 3° cation, and bromide bonds to that carbon: 3-bromo-3-ethylpentane.",
             prov("Rule C: hydride shift to the 3° carbon, bromide on the final cation carbon", ROH),
             [("noshift", swap(s, c, o, "Br"), "2-bromo-3-ethylpentane",
               "Br where the OH was needs the cation to stay put. This 2° cation takes an H from its 3° neighbour first."),
              ("ene", zaitsev(e1(s, c, o)) or "C=C", "3-ethylpent-2-ene",
               "Bromide is a strong nucleophile, so it adds to the cation. No alkene is the main product here.")],
             REARR)

    return [route, two_step, space_keq, e1_vs_e2, space_allylic, why_lg, draw_shift]


# ---------------------------------------------------------------------------
# u5-quiz-b: Oxidise, alkylate, mask (u5-oxidation, u5-williamson, u5-protecting)
# ---------------------------------------------------------------------------

def quiz_b() -> list:
    def ox_pair() -> None:
        s = "OCCCc1ccccc1"
        pcc, jones = oxidize(s, False), oxidize(s, True)
        pick(QB, "u5-qb-ox-pair", "3-Phenylpropan-1-ol: PCC in one flask, Jones in the other. Pick the PCC product.",
             [("ald", pcc[0], "3-phenylpropanal", "3-Phenylpropanal",
               "PCC moves the C-OH carbon up one rung. In dry CH₂Cl₂ no hydrate forms, so it stops at the aldehyde."),
              ("acid", jones[0], "3-phenylpropanoic acid", "3-Phenylpropanoic acid",
               "That is the Jones flask. Water turns the aldehyde into a hydrate, which Jones oxidises again."),
              ("ketone", "CCC(=O)c1ccccc1", "1-phenylpropan-1-one", "1-Phenylpropan-1-one",
               "Oxidation changes only the carbon that holds the OH. The carbon on the ring is never touched.")],
             pcc, "ald",
             "Count the H on the C-OH carbon: two, so it can climb twice. PCC in dry CH₂Cl₂ climbs once and stops at 3-phenylpropanal. Jones runs in water, makes the hydrate and goes on to 3-phenylpropanoic acid.",
             prov("Rule O: one level for a mild oxidant, on to the acid for a strong aqueous one", OXI,
                  "Jones is a strong aqueous oxidant and PCC a mild one (course equivalence table, COURSE-OUTLINE-ORGO2 section 6)"),
             lead(s, "3-phenylpropan-1-ol", "3-phenylpropan-1-ol, two flasks"), level=2, concepts=OXL)

    def wl_route() -> None:
        target = "CCCOC(C)(C)C"
        pairs = {"good": ("OC(C)(C)C", "CCCBr"), "bad": ("OCCC", "CC(C)(C)Br"), "two": ("OC(C)(C)C", "CC(C)Br")}
        ok = []
        for k, (alc, hal) in pairs.items():
            c, x = match_one(hal, "[#6][Br]")
            if williamson_ok(alc.replace("O", "[O-]", 1), hal) and canon(swap(hal, c, x, alc)) == canon(target):
                ok.append(k)
        mcq(QB, "u5-qb-wl-route", "Plan 2-methyl-2-propoxypropane by a Williamson. Pick the partners.",
            [("good", "Sodium tert-butoxide and 1-bromopropane",
              "The crowded group sits on the O. The carbon being attacked is a 1° CH₂, so SN2 works."),
             ("bad", "Sodium propoxide and 2-bromo-2-methylpropane",
              "The C-Br carbon is 3°. The alkoxide cannot reach its back side, so it takes an H and makes 2-methylpropene."),
             ("two", "Sodium tert-butoxide and 2-bromopropane",
              "This pair joins tert-butyl to a 2° carbon, a different ether. A 2° halide with a strong base also eliminates.")],
            ok[0] if len(ok) == 1 else None, "good",
            "Cut the ether at each C-O bond. One cut needs a 3° halide, which eliminates. The other puts the crowded group on the O and leaves a 1° halide to attack, so choose tert-butoxide and 1-bromopropane.",
            prov("Rule W: each cut's halide carbon classed by carbon neighbours; each pair's ether built by graph edit", ETH),
            lead(target, "2-methyl-2-propoxypropane", "the target ether"), level=2, concepts=DEPROT,
            tiles={"good": oc.together(named(canon(pairs["good"][0].replace("O", "[O-]", 1)),
                   "2-methylpropan-2-olate"), named(pairs["good"][1], "1-bromopropane")),
                   "bad": oc.together(named(canon(pairs["bad"][0].replace("O", "[O-]", 1)),
                   "propan-1-olate"), named(pairs["bad"][1], "2-bromo-2-methylpropane")),
                   "two": oc.together(named(canon(pairs["two"][0].replace("O", "[O-]", 1)),
                   "2-methylpropan-2-olate"), named(pairs["two"][1], "2-bromopropane"))})

    def space_ts() -> None:
        s = "OCCC1CCCCC1"
        ots = tosylate(s)
        c, o = tosylate_atoms(ots)
        prod = canon(swap(ots, c, o, "OCC"))
        pick(QB, "u5-qb-space-ts", "2-Cyclohexylethanol: TsCl and pyridine, then NaOCH₂CH₃. Pick the product.",
             [("ether", prod, "(2-ethoxyethyl)cyclohexane", "(2-Ethoxyethyl)cyclohexane",
               "TsCl turns the OH into a tosylate. Ethoxide then attacks the open 1° CH₂ from behind and pushes the tosylate out, so an ether forms."),
              ("ene", "C=CC1CCCCC1", "ethenylcyclohexane", "Ethenylcyclohexane",
               "Ethoxide is a strong base, but at an open 1° carbon SN2 wins. Elimination takes over at crowded carbons."),
              ("ts", ots, "2-cyclohexylethyl 4-methylbenzenesulfonate", "The tosylate",
               "That is where step one stops. Ethoxide then replaces the tosylate.")],
             [prod] if cdeg(mol(ots), c) <= 1 else None, "ether",
             "Two steps from the first section, one target from this one. TsCl makes the OH a good leaving group without touching the carbon. Ethoxide then does SN2 at the 1° carbon and gives the ether: a Williamson with the leaving group on the alcohol's side.",
             prov("rule T then rule S; the tosylate carbon classed 1° by carbon neighbours (rule W)", ETH),
             lead(s, "2-cyclohexylethan-1-ol", "2-cyclohexylethanol, two steps"), level=2, concepts=LG)

    def pg() -> None:
        start = "CC(C)(C)[Si](C)(C)OCCCCCOCc1ccccc1"
        off = [x for x in benzyl_off(start) if "Si" in x]
        tbaf = silyl_off(start)
        pick(QB, "u5-qb-pg", "One end is a TBS ether, the other a benzyl ether. Add H₂ on Pd/C. Pick the product.",
             [("bn", off[0] if off else "CC", "5-[(tert-butyldimethylsilyl)oxy]pentan-1-ol", "The TBS ether stays",
               "H₂ on Pd/C cuts the benzyl C-O bond and frees that OH. It does not touch Si-O, so the TBS stays."),
              ("tbs", tbaf, "5-(benzyloxy)pentan-1-ol", "The benzyl ether stays",
               "That is what TBAF does. Fluoride cuts Si-O; H₂ on Pd/C does not."),
              ("both", "OCCCCCO", "pentane-1,5-diol", "Both masks come off",
               "Each mask comes off with its own reagent. One reagent removes only one of them.")],
             off, "bn",
             "Each mask has its own key. H₂ on Pd/C removes the benzyl group and leaves the TBS ether alone. TBAF would do the reverse, so one OH can be freed while the other stays hidden.",
             prov("Rule T reversed: H₂ on Pd/C cuts O-CH₂Ph only (benzyl_off), TBAF cuts Si-O only (silyl_off)", PROT),
             lead(start, "tert-butyl{[5-(benzyloxy)pentyl]oxy}dimethylsilane", "the two-mask diol + H₂, Pd/C"),
             level=2, concepts=PROTECT)

    def space_shift() -> None:
        s = "CCCC(C)C(C)O"
        c, o = the_oh(s)
        if shifted(mol(s), c)[2] != "H":
            fail("u5-qb-space-shift: the cation does not take a hydride")
        br = sn1(s, c, o, "Br")
        bc, bx = match_one(br, "[CX4]Br")
        alc = sn1(br, bc, bx, "O")
        final = oxidize(alc, False) or [canon(alc)]
        pick(QB, "u5-qb-space-shift", "3-Methylhexan-2-ol: HBr, then water, then PCC. Pick what is left.",
             [("tert", alc, "3-methylhexan-3-ol", "3-Methylhexan-3-ol, unchanged",
               "HBr's cation shifts to C3, so water puts the OH on a 3° carbon. With no H on that carbon, PCC cannot oxidise it."),
              ("ketone", "CCCC(C)C(C)=O", "3-methylhexan-2-one", "3-Methylhexan-2-one",
               "That needs the OH back on C2. The cation moved to C3 at the HBr step, and it never moves back."),
              ("br", br, "3-bromo-3-methylhexane", "3-Bromo-3-methylhexane",
               "That is the product after HBr. Water then replaces Br at the 3° carbon, giving the alcohol.")],
             final, "tert",
             "Follow the cation first. HBr makes a 2° cation that takes an H from C3 and becomes 3°, so Br, and then water's OH, end on C3. That 3° alcohol has no H on its C-OH carbon, so PCC leaves it as it is.",
             prov("rule C (hydride shift), SN1 of the 3° bromide in water, then rule O (no H, no oxidation)", OXI,
                  "a 3° bromide in water substitutes by SN1 (Orgo I, the u0:subst-elim primer)"),
             lead(s, "3-methylhexan-2-ol", "3-methylhexan-2-ol, three steps"), level=2, concepts=REARR)

    def synth() -> None:
        s = "C#CCO"
        tbs = o_alkylate(s, TBS)
        kept = alkylate_alkyne(tbs, "C")
        right = silyl_off(kept)
        bare = o_alkylate(s, "C") if PKA_TABLE["alcohol"] < PKA_TABLE["terminal_alkyne_ch"] else alkylate_alkyne(s, "C")
        pick(QB, "u5-qb-synth", "Prop-2-yn-1-ol: 1. TBSCl 2. NaNH₂ 3. CH₃I 4. TBAF. Pick the product.",
             [("right", right, "but-2-yn-1-ol", "But-2-yn-1-ol",
               "TBS masks the OH, NaNH₂ takes the alkyne H, the methyl goes on that carbon, and TBAF unmasks the OH."),
              ("kept", kept, "tert-butyl(but-2-yn-1-yloxy)dimethylsilane", "Still masked",
               "This is the product before step 4. TBAF cuts the Si-O bond and gives the OH back."),
              ("bare", bare, "3-methoxyprop-1-yne", "3-Methoxyprop-1-yne",
               "This is what happens with no TBS. NaNH₂ takes the O-H first, the more acidic H, and the methyl ends on oxygen.")],
             [right], "right",
             f"Protect, react, deprotect. The O-H (pKa {pka('alcohol')}) is more acidic than the alkyne C-H (pKa {pka('terminal_alkyne_ch')}), and {gap('terminal_alkyne_ch', 'alcohol')}, so it must be masked first. NaNH₂ and CH₃I then add the methyl to the alkyne, and TBAF frees the OH.",
             prov("rule T for TBS on and off, the alkyne alkylated by graph edit, acidity from the course pKa ladder", PROT),
             lead(s, "prop-2-yn-1-ol", "prop-2-yn-1-ol, four steps"), level=2, concepts=PROTECT,
             brief=f"O-H pKa {pka('alcohol')}. Alkyne C-H pKa {pka('terminal_alkyne_ch')}.")

    return [ox_pair, wl_route, space_ts, pg, space_shift, synth]


# ---------------------------------------------------------------------------
# u5-quiz-c: Ethers and the epoxide (u5-alkoxymerc, u5-cleavage, u5-epoxidation)
# ---------------------------------------------------------------------------

def quiz_c() -> list:
    def am_vs_acid() -> None:
        alk = "C=CC(C)CC"
        hg, acid = markovnikov(alk, "OC", False), markovnikov(alk, "OC", True)
        if canon(hg) == canon(acid):
            fail("u5-qc-am-vs-acid: the acid route does not shift")
        pick(QC, "u5-qc-am-vs-acid", "3-Methylpent-1-ene: Hg(OAc)₂ in CH₃OH, then NaBH₄. Pick the ether.",
             [("hg", hg, "2-methoxy-3-methylpentane", "2-Methoxy-3-methylpentane",
               "Mercury bridges the two alkene carbons, so no free cation forms. Methanol opens the bridge at the more substituted carbon, and nothing shifts."),
              ("acid", acid, "3-methoxy-3-methylpentane", "3-Methoxy-3-methylpentane",
               "That is the H₂SO₄ answer. A free 2° cation takes an H from its 3° neighbour, and OCH₃ lands one carbon over."),
              ("anti", "COCCC(C)CC", "1-methoxy-3-methylpentane", "1-Methoxy-3-methylpentane",
               "OCH₃ goes to the carbon that carries more of the + charge, the inner one. The end CH₂ gets the H.")],
             [hg], "hg",
             "Decide first whether a free cation forms. With mercury it does not, so OCH₃ goes to the more substituted alkene carbon with no shift. NaBH₄ then swaps Hg for H.",
             prov("Rule M with no shift; the acid route runs rule C's hydride shift", ETH,
                  "the mercury bridge stops any shift"),
             lead(alk, "3-methylpent-1-ene", "3-methylpent-1-ene, Hg(OAc)₂, CH₃OH"), level=2, concepts=REARR)

    def cleave_set() -> None:
        s = "CCCCOCC"
        got = ether_cleave(s, "I", excess=True)
        set_pick(QC, "u5-qc-cleave-set", "Heat 1-ethoxybutane with excess HI. Pick every organic product.",
                 [("two", ["CCI", "CCCCI"], ["iodoethane", "1-iodobutane"], "Iodoethane and 1-iodobutane",
                   "Excess HI cuts the ether once, then turns the alcohol made into an iodide too. Each half ends as an iodide."),
                  ("one", ["CCI", "CCCCO"], ["iodoethane", "butan-1-ol"], "Iodoethane and butan-1-ol",
                   "That is where one equivalent stops. Excess HI goes on to turn butan-1-ol into 1-iodobutane."),
                  ("single", ["CCCCI"], ["1-iodobutane"], "1-Iodobutane only",
                   "An open chain ether has two halves, and each leaves as its own product. Only a ring ether gives one.")],
                 got, "two",
                 "An open chain ether has two halves, so it gives two products. The first cut makes an iodide and an alcohol. With excess HI, the alcohol goes on to an iodide as well, so both halves end as iodides.",
                 prov("Rule X with excess HX: every sp3 C-O cut, alcohols carried on to C-I", CLV),
                 lead(s, "1-ethoxybutane", "1-ethoxybutane + excess HI, heat"), level=2, concepts=LG)

    def ep_geometry() -> None:
        z, e = opsin_smiles("(Z)-hex-2-ene"), opsin_smiles("(E)-hex-2-ene")
        cis, trans = add_across(z, "epoxide"), add_across(e, "epoxide")
        key = "pair" if describe_set(cis) == "enantiomers" and set(cis) != set(trans) else None
        mcq(QC, "u5-qc-ep-geometry", "(Z)-Hex-2-ene meets mCPBA. Pick what forms.",
            [("pair", "A cis epoxide, with its mirror image",
              "Both C-O bonds form on one face, so the methyl and propyl stay cis. The ends differ, so there is no mirror plane, and the two faces give mirror images."),
             ("meso", "A cis epoxide, as one meso compound",
              "Meso needs two matching halves. A methyl and a propyl do not match, so this cis epoxide is chiral."),
             ("trans", "A trans epoxide, with its mirror image",
              "A trans epoxide needs a trans alkene. mCPBA adds in one step, so the groups cannot swap sides.")],
            key, "pair",
            "mCPBA adds the O to both carbons at once, on one face, so the cis alkene gives the cis epoxide. Its two ends carry different groups, so it has no mirror plane, and attack on the two faces gives a pair of enantiomers.",
            prov("O placed on each face of the alkene in 3D; the set read back by mirror comparison and against the (E) alkene's set", EPX),
            lead(z, "(Z)-hex-2-ene", "(Z)-hex-2-ene + mCPBA"), level=2, concepts=SYN)

    def space_wl() -> None:
        target = "CCOC1(C)CCCC1"
        r1 = canon(markovnikov("CC1=CCCC1", "OCC", False)) == canon(target)
        c, x = match_one("CCBr", "[#6][Br]")
        r2 = williamson_ok("CC1([O-])CCCC1", "CCBr") and canon(swap("CCBr", c, x, "OC1(C)CCCC1")) == canon(target)
        key = {(True, True): "both", (True, False): "hg", (False, True): "wl"}.get((r1, r2))
        mcq(QC, "u5-qc-space-wl", "Two routes aim at 1-ethoxy-1-methylcyclopentane. Pick the verdict.",
            [("both", "Both routes work",
              "Mercury puts OEt on the ring carbon with the methyl, with no shift. The Williamson puts the crowded group on the O and attacks a 1° CH₂."),
             ("hg", "Only the mercury route",
              "The Williamson works here too. The 3° group is on the O, and bromoethane's CH₂ is open to SN2."),
             ("wl", "Only the Williamson",
              "Mercury sends the alcohol to the more substituted alkene carbon, the one with the methyl. That gives the target.")],
            key, "both",
            "More than one route can be right. Alkoxymercuration adds OEt to the more substituted alkene carbon with no shift. A Williamson works when the crowded group is on the O and the carbon attacked is 1°, as with bromoethane. Both reach the target.",
            prov("Rule M on the alkene, rule W on the halide; spaced from the second section (Williamson)", ETH),
            pair(nm("CC1=CCCC1", "1-methylcyclopent-1-ene", "route 1: Hg(OAc)₂ in EtOH, then NaBH₄"),
                 nm("CC1([O-])CCCC1", "1-methylcyclopentan-1-olate", "route 2: with CH₃CH₂Br")),
            level=2, concepts=REARR)

    def halohydrin() -> None:
        trans_s = opsin_smiles("trans-2-bromocyclopentan-1-ol")
        cis_s = opsin_smiles("cis-2-bromocyclopentan-1-ol")
        closes = {k: not cis_on_ring(s, "[CX4;R][OX2H]", "[CX4;R]Br") for k, s in (("trans", trans_s), ("cis", cis_s))}
        key = "trans" if closes == {"trans": True, "cis": False} else None
        stem = "2-bromocyclopentan-1-ol"
        mcq(QC, "u5-qc-halohydrin", "Both bromohydrins meet NaOH. Pick which one closes to an epoxide.",
            [("trans", "Only the trans isomer",
              "In the trans isomer the O⁻ sits on the face opposite the C-Br bond, so it can attack that carbon from behind and push bromide out."),
             ("cis", "Only the cis isomer",
              "In the cis isomer the O⁻ is on the same face as Br. It cannot reach the back of the C-Br carbon."),
             ("both", "Both close",
              "The O⁻ must attack from behind, as in any SN2. Only one isomer lets it reach there.")],
            key, "trans",
            "Closing the ring is an SN2 inside one molecule. The O⁻ must come in from behind the C-Br bond, so OH and Br must sit on opposite faces. Only the trans bromohydrin closes.",
            prov("cis and trans read from the 3D ring faces; rule S backside attack needs the O⁻ opposite the C-Br bond", EPX),
            pair(named(trans_s, cip_name(trans_s, stem), "the trans bromohydrin"),
                 named(cis_s, cip_name(cis_s, stem), "the cis bromohydrin")),
            level=2, concepts=GEOM)

    def space_ox() -> None:
        s = "CCC(C)OC"
        cut = ether_cleave(s, "I", excess=False)
        alc = [x for x in cut if hydroxyls(x)]
        final = oxidize(alc[0], False) if len(alc) == 1 else None
        pick(QC, "u5-qc-space-ox", "2-Methoxybutane: one equivalent of HI, then PCC on the alcohol. Pick the product.",
             [("ketone", "CCC(C)=O", "butan-2-one", "Butan-2-one",
               "Iodide cuts at the CH₃, leaving butan-2-ol. PCC then turns that 2° alcohol into the ketone."),
              ("alc", "CCC(C)O", "butan-2-ol", "Butan-2-ol",
               "That is the product after the HI step. PCC still oxidises the 2° alcohol."),
              ("iodo", "CCC(C)I", "2-iodobutane", "2-Iodobutane",
               "With one equivalent, iodide attacks the open CH₃, not the 2° carbon. And PCC finds nothing to oxidise in an iodide.")],
             final, "ketone",
             "Run it one step at a time. Neither carbon on the O is 3°, so iodide attacks the less crowded one, the CH₃, giving CH₃I and butan-2-ol. PCC then oxidises that 2° alcohol to butan-2-one.",
             prov("Rule X with one equivalent (SN2 at the methyl), then rule O; spaced from the second section", CLV),
             lead(s, "2-methoxybutane", "2-methoxybutane, two steps"), level=2, concepts=OXL)

    def draw_pick() -> None:
        e, z = opsin_smiles("(E)-hept-3-ene"), opsin_smiles("(Z)-hept-3-ene")
        trans, cis = add_across(e, "epoxide"), add_across(z, "epoxide")
        syn = add_across(e, "syn")
        if describe_set(trans) != "enantiomers":
            fail("u5-qc-draw: the trans epoxide set is not a pair of enantiomers")
        stem = "2-ethyl-3-propyloxirane"
        pick(QC, "u5-qc-draw", "(E)-Hept-3-ene meets mCPBA. Pick the drawn epoxide (one of a mirror pair).",
             [("trans", trans[0], cip_name(trans[0], stem, ("2", "3")), "Ethyl and propyl trans",
               "The two groups start trans, and the O adds to one face in one step, so they stay trans. The other face gives the mirror image."),
              ("cis", cis[0], cip_name(cis[0], stem, ("2", "3")), "Ethyl and propyl cis",
               "Cis comes from (Z)-hept-3-ene. A one-step addition cannot swap the groups."),
              ("diol", syn[0], cip_name(syn[0], "heptane-3,4-diol", ("3", "4")), "A diol",
               "mCPBA adds one O across the C=C, not two OH. Two OH groups would need OsO₄.")],
             trans, "trans",
             "mCPBA delivers one O to both carbons at once, so the alkene's geometry carries into the ring. Trans in, trans out. Nothing chiral is around, so both faces react and the epoxide forms with its mirror image.",
             prov("O placed on each face of the alkene in 3D; the pair read back by mirror comparison; R and S read back by OPSIN", EPX),
             lead(e, "(E)-hept-3-ene", "(E)-hept-3-ene + mCPBA"), level=2, concepts=SYN)

    return [am_vs_acid, cleave_set, ep_geometry, space_wl, halohydrin, space_ox, draw_pick]


# ---------------------------------------------------------------------------
# u5-quiz-d: Opening epoxides, making diols (u5-ep-base, u5-ep-acid, u5-syn-diol, u5-anti-diol, u5-synthesis)
# ---------------------------------------------------------------------------

def quiz_d() -> list:
    def acid_base() -> None:
        ep = "CCCC1(C)CO1"
        acid, base = open_epoxide(ep, True, "OC"), open_epoxide(ep, False, "OC")
        pick(QD, "u5-qd-acid-base", "2-Methyl-2-propyloxirane meets CH₃OH and H⁺, not NaOCH₃. Pick the product.",
             [("acid", g.flat(acid[0]), "2-methoxy-2-methylpentan-1-ol", "2-Methoxy-2-methylpentan-1-ol",
               "Acid protonates the O first. The C-O bond to the 3° carbon stretches, since that carbon holds + charge best, and methanol attacks it."),
              ("base", g.flat(base[0]), "1-methoxy-2-methylpentan-2-ol", "1-Methoxy-2-methylpentan-2-ol",
               "That is the NaOCH₃ product. With no acid, crowding decides and methoxide hits the CH₂."),
              ("diol", "CCCC(C)(O)CO", "2-methylpentane-1,2-diol", "2-Methylpentane-1,2-diol",
               "Water is not the nucleophile here. Methanol, the solvent, is.")],
             acid, "acid",
             "Same epoxide, two regimes. In acid, the protonated ring opens toward the 3° carbon, which carries the + charge, so OCH₃ lands there. In base, methoxide attacks the less crowded CH₂ instead.",
             prov("Rule E: acid to the carbon with more carbon neighbours, base to the one with fewer", EPO),
             lead(ep, "2-methyl-2-propyloxirane", "2-methyl-2-propyloxirane, CH₃OH, H⁺"), level=2, concepts=GEOM,
             flat_key=True)

    def meso() -> None:
        z = opsin_smiles("(Z)-oct-4-ene")
        syn = add_across(z, "syn")
        got = describe_set(syn)
        mcq(QD, "u5-qd-meso", "(Z)-Oct-4-ene meets OsO₄, then NMO. Pick what forms.",
            [("meso", g.SET_TEXT["meso"],
              "Both OH add to one face of the cis alkene. The two halves match, so the diol has a mirror plane and is one compound."),
             ("enantiomers", g.SET_TEXT["enantiomers"],
              "A mirror pair needs a molecule with no mirror plane. This diol has one, so its mirror image is itself."),
             ("one enantiomer", g.SET_TEXT["one enantiomer"],
              "Nothing chiral is present, so neither face is preferred. A single enantiomer cannot form here.")],
            got if got in ("meso", "enantiomers", "one enantiomer") else None, "meso",
            "OsO₄ adds both OH from one face. On a cis alkene whose two ends match, that gives a diol with a mirror plane, so it is one meso compound, not a pair.",
            prov("syn OH placement in 3D on both faces; the set read back by mirror comparison", ALK),
            lead(z, "(Z)-oct-4-ene", "(Z)-oct-4-ene + OsO₄"), level=2, concepts=SYN)

    def anti() -> None:
        ep = opsin_smiles("(2S)-2-butyl-2-methyloxirane")
        acid = open_epoxide(ep, True, "OC", racemic=False)
        base = open_epoxide(ep, False, "OC", racemic=False)
        a, b, o = epoxide_atoms(ep)
        more = a if cdeg(mol(ep), a) > cdeg(mol(ep), b) else b
        same = canon(sn2_3d(ep, more, o, "OC", keep_lg=True, invert=False))
        if len(acid) != 1 or canon(acid[0]) == same:
            fail("u5-qd-anti: the acid opening does not invert the attacked carbon")
        stem = "2-methoxy-2-methylhexan-1-ol"
        pick(QD, "u5-qd-anti", "(2S)-2-Butyl-2-methyloxirane in CH₃OH with H⁺. Pick the drawn product.",
             [("inv", acid[0], cip_name(acid[0], stem, ("2",)), "OCH₃ on the 3° C, carbon flipped",
               "Methanol attacks the 3° carbon, the one acid opens toward, and comes in from behind the breaking C-O bond. That carbon inverts."),
              ("kept", same, cip_name(same, stem, ("2",)), "OCH₃ on the 3° C, carbon kept",
               "Right carbon, wrong face. The nucleophile arrives opposite the C-O bond it breaks, so the carbon cannot keep its arrangement."),
              ("base", base[0], cip_name(base[0], "1-methoxy-2-methylhexan-2-ol", ("2",)), "OCH₃ on the CH₂",
               "OCH₃ on the CH₂ is the base answer. In acid the 3° carbon is attacked.")],
             acid, "inv",
             "Acid opens the ring at the 3° carbon, and methanol still comes in from behind while the O is attached. So the attacked carbon inverts: one enantiomer in, one enantiomer out, with that stereocentre flipped.",
             prov("Rule E: methanol placed behind the C-O bond in 3D, configuration read back; the start built from its OPSIN name", EPO),
             lead(ep, "(2S)-2-butyl-2-methyloxirane", "(2S)-2-butyl-2-methyloxirane, CH₃OH, H⁺"), level=2, concepts=GEOM)

    def space_dh() -> None:
        s = "CC1(O)CCCC1"
        got = run_route(s, ["H2SO4", "OsO4"])
        syn, anti_ = add_across("CC1=CCCC1", "syn"), add_across("CC1=CCCC1", "anti")
        exo = add_across("C=C1CCCC1", "syn")
        if got != syn:
            fail("u5-qd-space-dh: the route does not end at the syn diol")
        stem = "1-methylcyclopentane-1,2-diol"
        pick(QD, "u5-qd-space-dh", "1-Methylcyclopentanol: hot H₂SO₄, then OsO₄ and NMO. Pick the drawn product.",
             [("cis", syn[0], cip_name(syn[0], stem), "OH groups cis",
               "Hot acid gives 1-methylcyclopentene, the alkene with three carbons on the C=C. OsO₄ then adds both OH on one face, so they end cis."),
              ("trans", anti_[0], cip_name(anti_[0], stem), "OH groups trans",
               "Trans OH groups come from the epoxide route. OsO₄ adds both from one face."),
              ("exo", exo[0], "1-(hydroxymethyl)cyclopentan-1-ol", "One OH on a CH₂",
               "That diol comes from methylidenecyclopentane, the alkene with fewer carbons on the C=C. The ring alkene is the major one.")],
             got, "cis",
             "Two steps from two sections. Dehydration first: the 3° cation loses an H to give the C=C with the most carbons on it, 1-methylcyclopentene. OsO₄ then adds both OH from one face: the cis diol, formed with its mirror image.",
             prov("the route run step by step through rules C and E (run_route); the syn set read back in 3D", ALK,
                  "Zaitsev: the most substituted alkene is the major dehydration product"),
             lead(s, "1-methylcyclopentan-1-ol", "1-methylcyclopentanol, two steps"), level=2, concepts=SYN)

    def space_pg() -> None:
        start, target = "OCCCBr", "OCCCCCO"
        routes = {"right": ["TBSCl", "Mg", "oxirane", "H3O+", "TBAF"], "bare": ["Mg", "oxirane", "H3O+"],
                  "late": ["TBSCl", "oxirane", "Mg", "H3O+", "TBAF"]}
        hit = [k for k, r in routes.items() if grignard_route(start, r) == canon(target)]
        conv = "any O-H proton destroys a Grignard (the u0:carbon-base primer, UNIT-5-PLAN u5-protecting); an alkyl bromide does not open an epoxide"
        mcq(QD, "u5-qd-space-pg", "3-Bromopropan-1-ol to pentane-1,5-diol, with oxirane. Pick the order.",
            [("right", "TBSCl; Mg; oxirane; H₃O⁺; TBAF",
              "Mask the OH, make the Grignard, let it open oxirane at a CH₂, add the workup proton, then unmask."),
             ("bare", "Mg; oxirane; H₃O⁺",
              "With the OH bare, the Grignard takes that proton at once and is destroyed. It never reaches the oxirane."),
             ("late", "TBSCl; oxirane; Mg; H₃O⁺; TBAF",
              "Oxirane needs a strong nucleophile. Before Mg the C-Br carbon is not one, so nothing joins.")],
            hit[0] if len(hit) == 1 else None, "right",
            "Build it one step at a time. The OH must be masked first, because any O-H proton destroys a Grignard. Mg then makes the Grignard, which opens oxirane at a CH₂ and adds two carbons. H₃O⁺ protonates the new alkoxide, and TBAF unmasks the first OH.",
            prov("each order run step by step (grignard_route): rule T on and off, rule E base opening at a CH₂", PROT, conv),
            pair(nm(start, "3-bromopropan-1-ol"), nm(target, "pentane-1,5-diol", "the target")),
            level=2, concepts=PROTECT, convention=conv)

    def matched_pair() -> None:
        alk = "CC1=C(C)CCCC1"
        syn, anti_ = add_across(alk, "syn"), add_across(alk, "anti")
        sets = (describe_set(syn), describe_set(anti_))
        key = {("meso", "enantiomers"): "right", ("enantiomers", "meso"): "flip"}.get(sets)
        if syn == anti_:
            key = "same"
        mcq(QD, "u5-qd-matched-pair", "1,2-Dimethylcyclohexene: OsO₄, or mCPBA then H₃O⁺. Pick what each gives.",
            [("right", "OsO₄ meso; the epoxide route a mirror pair",
              "OsO₄ puts both OH on one face, so the ring has a mirror plane through it. Opening the epoxide puts them on opposite faces, which removes that plane."),
             ("same", "Both routes give the same meso diol",
              "The two routes add on different faces, one syn and one anti, so the diols differ."),
             ("flip", "OsO₄ a mirror pair; the epoxide route meso",
              "Syn addition is the OsO₄ route. On this ring it gives the meso diol, with both OH on one face.")],
            key, "right",
            "A matched pair on one alkene. OsO₄ adds both OH from one face: the cis diol, which has a mirror plane, so one meso compound. mCPBA then H₃O⁺ adds them from opposite faces: the trans diol, chiral, formed with its mirror image.",
            prov("syn and anti OH placement in 3D on both faces; each set read back by mirror comparison", ALK),
            lead(alk, "1,2-dimethylcyclohex-1-ene", "1,2-dimethylcyclohexene, two routes"), level=2,
            concepts=GEOM + SYN)

    def draw_pick() -> None:
        z = opsin_smiles("(Z)-pent-2-ene")
        anti_ = run_route(z, ["mCPBA", "H3O+"])
        if anti_ != add_across(z, "anti"):
            fail("u5-qd-draw: the epoxide route does not match anti addition")
        syn, ep = add_across(z, "syn"), add_across(z, "epoxide")
        stem = "pentane-2,3-diol"
        a_name, s_name = cip_name(anti_[0], stem, ("2", "3")), cip_name(syn[0], stem, ("2", "3"))
        pick(QD, "u5-qd-draw", "(Z)-Pent-2-ene: mCPBA, then H₃O⁺. Pick the drawn diol (one of a pair).",
             [("anti", anti_[0], a_name, a_name[0].upper() + a_name[1:] if a_name[0] != "(" else a_name,
               "mCPBA puts the O on one face. Water opens the protonated ring from the other face, so the two OH end anti. Attack at either carbon gives this pair."),
              ("syn", syn[0], s_name, s_name,
               "Both OH on one face is the OsO₄ result. The epoxide route opens from behind, so the OH groups end on opposite faces."),
              ("ep", ep[0], cip_name(ep[0], "2-ethyl-3-methyloxirane", ("2", "3")), "The cis epoxide",
               "That is where step one stops. H₃O⁺ still has to open the ring.")],
             anti_, "anti",
             "mCPBA adds the O to one face. Water then attacks a ring carbon from the opposite face, so the two OH groups end anti. Nothing chiral is present, so the diol forms with its mirror image.",
             prov("epoxide built in 3D, opened from the back (run_route); compared with anti placement; R and S read back by OPSIN", ALK),
             lead(z, "(Z)-pent-2-ene", "(Z)-pent-2-ene, mCPBA, then H₃O⁺"), level=2, concepts=GEOM)

    return [acid_base, meso, anti, space_dh, space_pg, matched_pair, draw_pick]


# ---------------------------------------------------------------------------

def entry_id(e: dict) -> str:
    return e.get("id") or e.get("beat", {}).get("id", "")


def move_unwired() -> None:
    """The plan's proposal: the oxidation ladder plays in quiz B, the oxidant board in quiz D."""
    exam = g.POOLS.get("u5-exam", [])
    for eid, quiz in MOVED:
        hit = [e for e in exam if entry_id(e) == eid]
        if len(hit) != 1:
            fail(f"move: {eid} not in u5-exam")
            continue
        e = hit[0]
        exam.remove(e)
        if e.get("__ladder__"):
            e["node"] = quiz
        else:
            # Levels stay [1, 2]: the pool's shared match() helper (copied from content/u2/pools.ts) builds every
            # board at level 1, so a board tagged [2] alone would throw at import. The plan's "match L2" waits on that.
            e["beat"]["node"] = quiz
        g.POOLS.setdefault(quiz, []).append(e)


def first_species(caption: str) -> str:
    """The species a drawing's caption opens on, up to the reagents; '' for a generic caption."""
    first = caption.split(" + ")[0].split(", ")[0].strip().lower()
    return "" if first.startswith(("the ", "a ", "an ")) else first


def lesson_leads() -> set[str]:
    """The first named species of every lesson item's drawing (caption up to the reagents)."""
    out = set()
    for node, entries in g.POOLS.items():
        if node.startswith("u5-quiz") or node == "u5-exam":
            continue
        for e in entries:
            v = g.VISUALS.get(entry_id(e))
            if v and v.get("kind") == "structure":
                out.add(first_species(v.get("name", "")))
    out.discard("")
    return out


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in quiz_a() + quiz_b() + quiz_c() + quiz_d():
        try:
            fn()
        except Exception as exc:  # the collecting pass runs on placeholder structures
            if module.COLLECT:
                continue
            fail(f"quiz {fn.__qualname__}: {type(exc).__name__}: {exc}")
    if module.COLLECT:
        return
    move_unwired()
    # A quiz species is new: no quiz item opens on a species a lesson item opens on.
    taken = lesson_leads()
    for quiz in ORDER:
        for e in g.POOLS.get(quiz, []):
            v = g.VISUALS.get(entry_id(e))
            if v and v.get("kind") == "structure":
                first = first_species(v.get("name", ""))
                if first and first in taken:
                    fail(f"{entry_id(e)}: opens on {first}, which a lesson already opens on")
    for quiz, ids in ORDER.items():
        pool = g.POOLS.get(quiz, [])
        have = [entry_id(e) for e in pool]
        if sorted(have) != sorted(ids):
            fail(f"{quiz}: built {sorted(have)}, planned {sorted(ids)}")
            continue
        pool.sort(key=lambda e: ids.index(entry_id(e)))
        for e in pool:
            item = e.get("item", {})
            levels = item.get("beat", {}).get("levels", [2]) if item else [2, 3]
            if min(levels) < 2 and not e.get("__match__"):
                fail(f"{entry_id(e)}: a quiz item below L2")
