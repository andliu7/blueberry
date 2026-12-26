"""
Unit 8, the 5 Dec 2026 build (orgo2-dec04, piece units-8-9). A DRAFT, like every
entry in scripts/u8_pools.py, which imports this file and calls build_all() from
its own build() and finish() after the quizzes. Nothing here runs on its own.

WHAT IT ADDS, through u8_pools.py's own rules (S, G, N and the workup step):

1. Route questions in u8-synthesis (owner default Q12): an ordered list of steps,
   each picked from one long vertical list of reagents, graded step by step, and
   every route the model reaches accepted. The model below runs every reagent on
   every molecule a student can reach and stores the whole table
   (beats/route/types.ts); the client decides nothing chemical. Workup is its own
   step (the course's rule): a Grignard, CO2 on a Grignard, or a Grignard on an
   acyl chloride leaves an anion, and only H3O+ protonates it. Easier first:
   two steps, three, three, then four. Since 10 Dec 2026 each question asks for
   exactly the model's shortest route (scripts/route_table.py refuses any other
   count), so no valid route is graded wrong for being short.
2. The plan's chosen 20-item unit exam (UNIT-8-PLAN "Unit exam sources"), one
   list per stage, written as U8_EXAM_SOURCES, the last list ending on a route
   question. Side quests stay off the base exam (the owner's 24 Oct rule); the
   plan's three side-quest items lend through EXAM_LENDS in
   beats/practice/pools.ts. Swaps from the plan, each reversible, sit beside
   EXAM_SOURCES.
"""

from __future__ import annotations

import types

from rdkit import Chem

import route_table

g: types.ModuleType  # u8_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


def place(node: str, id: str, before: str | None) -> None:
    """Move entry `id` to sit just before `before` (None: the end)."""
    pool = g.POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        g.fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    at = len(pool)
    if before is not None:
        idx = [i for i, e in enumerate(pool) if e.get("id") == before]
        if len(idx) != 1:
            g.fail(f"place: {before} not in {node}")
        else:
            at = idx[0]
    pool.insert(at, hit[0])


# ---------------------------------------------------------------------------
# 1. The route model
# ---------------------------------------------------------------------------

GRIGNARD = "[CX4][Mg]Br"
CARBOXYLATE = "[CX3](=[OX1])[OX1-]"
ALKOXIDE = "[OX1-][CX4]"
IMINE_ANION = "[CX3]=[NX1-]"
NITRILE = "[CX2]#[NX1]"
ALKYL_BR = "[CX4]Br"
PRIMARY_BR = "[CH2X4;!$(C[Mg])]Br"
ESTER = "[CX3](=[OX1])[OX2][#6]"
AMIDE = "[CX3](=[OX1])[NX3]"

# (id, display text, job). "ring" is the route kind's first group: here, reagents that bring in new carbons.
REAGENTS = [
    ("co2", "CO₂", "ring"),
    ("nacn", "NaCN", "ring"),
    ("cuprate", "(CH₃)₂CuLi", "ring"),
    ("mem", "CH₃MgBr", "ring"),
    ("mg", "Mg, ether", "change"),
    ("h3o", "H₃O⁺", "change"),
    ("hydrol", "H₃O⁺, heat", "change"),
    ("socl2", "SOCl₂", "change"),
    ("meoh_h", "CH₃OH, H⁺", "change"),
    ("meoh_py", "CH₃OH, pyridine", "change"),
    ("nh3", "NH₃ (two equivalents)", "change"),
]
GROUP_LABELS = {"ring": "Add carbons", "change": "Change a group"}
ROUTE_CONV = ("workup is its own numbered step (COURSE-OUTLINE-ORGO2.md exam rules): a Grignard, its CO2 carboxylate "
              "and a Grignard's alkoxide or imine anion wait for H3O+; SN2 with cyanide wants a primary halide, a cuprate "
              "adds once to an acyl chloride only, and NH3 with a free acid gives the salt (the unit's flagged conventions)")
OUT_OF_REACH = "That step works, but from here the target is out of reach in the steps left."


def has(s: str, smarts: str) -> bool:
    return g.has(s, smarts)


def protonate(s: str) -> str:
    """H3O+ workup: every O- takes an H; an imine anion becomes the ketone (its C=N swapped for C=O)."""
    rw = Chem.RWMol(g.mol(s))
    for a in rw.GetAtoms():
        if a.GetSymbol() == "O" and a.GetFormalCharge() == -1:
            a.SetFormalCharge(0)
            a.SetNoImplicit(False)
            a.SetNumExplicitHs(0)
    for a in rw.GetAtoms():
        if a.GetSymbol() == "N" and a.GetFormalCharge() == -1:
            a.SetAtomicNum(8)
            a.SetFormalCharge(0)
            a.SetNoImplicit(False)
            a.SetNumExplicitHs(0)
    return g.one(rw)


def grignard_of(s: str) -> str:
    """Mg inserts into the C-Br bond: R-Br to R-Mg-Br."""
    c, br = g.match_one(s, "[CX4]Br")
    rw = Chem.RWMol(g.mol(s))
    rw.RemoveBond(c, br)
    mg = rw.AddAtom(Chem.Atom(12))
    rw.AddBond(c, mg, g.SINGLE)
    rw.AddBond(mg, br, g.SINGLE)
    return g.one(rw)


def r_of_grignard(s: str) -> str:
    """The Grignard's R group with a [*] where Mg was, for g.merge-style nucleophiles."""
    c, mg, br = g.match_one(s, "[CX4][Mg]Br")
    rw = Chem.RWMol(g.mol(s))
    rw.GetAtomWithIdx(mg).SetAtomicNum(0)
    rw.RemoveBond(mg, br)
    rw.RemoveAtom(br)
    return Chem.MolToSmiles(rw.GetMol())


def alkane_of(s: str) -> str:
    """Acid destroys a Grignard: C-Mg becomes C-H."""
    c, mg, br = g.match_one(s, "[CX4][Mg]Br")
    rw = Chem.RWMol(g.mol(s))
    a = rw.GetAtomWithIdx(c)
    a.SetNoImplicit(False)
    a.SetNumExplicitHs(0)
    g.drop(rw, [mg, br])
    out = g.one(rw)
    if any(x.GetNumRadicalElectrons() for x in g.mol(out).GetAtoms()):
        g.fail(f"alkane_of: {s} left a radical ({out})")
    return out


def route_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note). No products means the step does nothing useful here; the note says why."""
    grig = has(s, GRIGNARD)
    cls = "none" if grig else g.acyl_class(s)
    if rid == "mg":
        if grig:
            return [], "This is already the Grignard reagent."
        if not has(s, ALKYL_BR):
            return [], "Mg makes a Grignard from an alkyl halide, and this molecule has no C-Br."
        return [g.canon(grignard_of(s))], None
    if rid == "co2":
        if not grig:
            return [], "CO₂ needs a carbon nucleophile such as a Grignard, and this molecule is not one."
        m = Chem.ReplaceSubstructs(Chem.MolFromSmiles(r_of_grignard(s)), Chem.MolFromSmarts("[#0]"),
                                   g.mol("C(=O)[O-]"), replaceAll=True)[0]
        Chem.SanitizeMol(m)
        return [g.canon(Chem.MolToSmiles(m))], None
    if rid == "nacn":
        if grig or not has(s, ALKYL_BR):
            return [], "Cyanide swaps out a halide by SN2, and this molecule has no C-Br."
        if not has(s, PRIMARY_BR):
            return [], "Cyanide swaps by SN2, which is cleanest on a primary C-Br. This C-Br carbon is more crowded, so E2 competes and some of it becomes an alkene. Look for a route that avoids SN2."
        return [g.canon(g.sn2(s, "[*]C#N")[0])], None
    if rid == "cuprate":
        if cls != "acyl chloride":
            return [], "(CH₃)₂CuLi swaps the Cl of an acyl chloride for CH₃, and this molecule has no acyl chloride."
        return [g.canon(g.once(s, "C")[0])], None
    if rid == "mem":
        if grig:
            return [], "Two Grignard reagents do not react with each other."
        if has(s, "[OX2H1]"):
            return [], "The O-H protonates CH₃MgBr and destroys it before it can add."
        if cls in ("acyl chloride", "ester"):
            ketone = g.acyl_sub(s, "[*]C")[0]
            return [g.canon(g.add(ketone, "[*]C", alkoxide=True))], None
        if has(s, NITRILE):
            c, n = g.match_one(s, NITRILE)
            rw, heads, dummies = g.merge(s, "[*]C")
            rw.GetBondBetweenAtoms(c, n).SetBondType(g.DOUBLE)
            rw.GetAtomWithIdx(n).SetFormalCharge(-1)
            rw.AddBond(c, heads[0], g.SINGLE)
            g.drop(rw, dummies)
            return [g.canon(g.one(rw))], None
        return [], "CH₃MgBr needs a C=O or C≡N carbon to add to, and this molecule has none it reacts with here."
    if rid == "h3o":
        if grig:
            return [g.canon(alkane_of(s))], "Acid protonates the Grignard carbon, and the reagent is gone."
        if has(s, CARBOXYLATE) or has(s, ALKOXIDE) or has(s, IMINE_ANION):
            return [g.canon(protonate(s))], None
        if cls == "acyl chloride":
            # 10 Dec 2026 (critic r2): water hydrolyses an acyl chloride to the acid (Chad's wheel: H2O, pyr).
            return [g.canon(g.hydrolyse(s)[0])], None
        return [], "Nothing here waits for workup: no anion to protonate."
    if rid == "hydrol":
        if grig:
            return [g.canon(alkane_of(s))], "Acid protonates the Grignard carbon, and the reagent is gone."
        if has(s, NITRILE):
            got = [p for p in g.nitrile_hydrolysis(s) if g.carbons(p) > 0 and has(p, g.ACID)]
            return [g.canon(got[0])], None
        if has(s, CARBOXYLATE):
            return [g.canon(protonate(s))], None
        if cls in ("acyl chloride", "anhydride", "ester", "amide"):
            return [g.canon(g.hydrolyse(s)[0])], None
        return [], "Hot aqueous acid hydrolyses a nitrile or an acid derivative, and this molecule has none."
    if rid == "socl2":
        if has(s, CARBOXYLATE):
            return [], "SOCl₂ needs the free CO₂H. The carboxylate needs its workup first."
        if cls != "carboxylic acid":
            return [], "These routes use SOCl₂ to turn a CO₂H into an acyl chloride, and this molecule has no CO₂H."
        return [g.canon(g.acyl_sub(s, "[*]Cl", g.ACID)[0])], None
    if grig and rid in ("meoh_h", "meoh_py", "nh3"):
        # 10 Dec 2026 (critic r2): any O-H or N-H reagent protonates a Grignard, like H3O+ does.
        what = "NH₃" if rid == "nh3" else "Methanol"
        bond = "N-H" if rid == "nh3" else "O-H"
        return [g.canon(alkane_of(s))], f"{what} has an {bond} that protonates the Grignard carbon, and the reagent is gone."
    if rid in ("meoh_h", "meoh_py"):
        if cls == "acyl chloride":
            return [g.canon(g.acyl_sub(s, "[*]OC")[0])], None
        if cls == "carboxylic acid":
            if rid == "meoh_h":
                return [g.canon(g.fischer(s, "CO")[0])], None
            return [], "Pyridine is a base. A CO₂H and methanol need an acid catalyst (Fischer) to make the ester."
        return [], "Methanol makes an ester from a CO₂H or an acyl chloride, and this molecule has neither."
    if rid == "nh3":
        if cls == "acyl chloride":
            return [g.canon(g.acyl_sub(s, "[*]N")[0])], None
        if cls == "carboxylic acid":
            return [], "NH₃ takes the acid's proton and gives a salt, not the amide."
        if cls == "ester":
            # 10 Dec 2026 (critic r2): ester aminolysis (McMurry 21.6, Chad's ester sheet) is a valid route step.
            return [g.canon(g.acyl_sub(s, "[*]N")[0])], None
        return [], "NH₃ makes an amide from an acyl chloride or an ester, and this molecule has neither."
    g.fail(f"route_step: unknown reagent {rid}")
    return [], None


def route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, str],
          steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...], min_routes: int = 1) -> None:
    """A route question (beats/route) on this unit's model, through scripts/route_table.py. `intended` must be an
    accepted route, and `steps` must be the model's shortest route (10 Dec 2026: a shorter valid route used to be
    graded wrong at its last step)."""
    route_table.build(g, node=node, id=id, prompt=prompt, brief=brief, start=start, goal=goal, steps=steps,
                      intended=intended, explanation=explanation, provenance=provenance, level=level,
                      concepts=concepts, step=route_step, reagents=REAGENTS, labels=GROUP_LABELS,
                      out_of_reach=OUT_OF_REACH, min_routes=min_routes)


def routes() -> None:
    """The plan's typed synthesis (u8-syn-draw's two-route ask and u8-qe-synth) as route questions, easier first.
    10 Dec 2026 (critic, round 1): each question asks for exactly the model's shortest route, and no brief names a reagent."""
    node = "u8-synthesis"
    pv = lambda what: g.prov(what, g.SYN_SEC, ROUTE_CONV)  # noqa: E731
    route(node, "u8-syn-route-ketone",
          "Make 1-phenylethan-1-one from benzoic acid in two steps. Pick each step's reagents.",
          "One carbon comes in, and the C=O stays a ketone. Look for a reagent that adds only once.",
          ("OC(=O)c1ccccc1", "benzoic acid"), ("CC(=O)c1ccccc1", "1-phenylethan-1-one"),
          2, ["socl2", "cuprate"],
          "SOCl₂ swaps the OH for Cl, giving benzoyl chloride. (CH₃)₂CuLi then swaps the Cl for CH₃ and stops at the ketone. CH₃MgBr would add a second CH₃ to that ketone.",
          pv("every step run through rule S (SOCl2) and rule G stopped after one substitution (the cuprate)"), 2, g.SYN)
    route(node, "u8-syn-route-acid",
          "Make cyclopentanecarboxylic acid from bromocyclopentane in three steps. Pick each step.",
          "Count the carbons at each end. Then look at what kind of carbon holds the Br.",
          ("BrC1CCCC1", "bromocyclopentane"), ("OC(=O)C1CCCC1", "cyclopentanecarboxylic acid"),
          3, ["mg", "co2", "h3o"],
          "Mg turns the C-Br into a Grignard. CO₂ adds the sixth carbon and leaves the carboxylate. H₃O⁺, its own step, protonates it to the acid. NaCN is the weaker plan here. Cyanide is also a base, so on a secondary C-Br some of the bromide loses HBr and becomes an alkene (E2) instead of the nitrile.",
          pv("every step run through the Grignard, carbonation and workup steps; NaCN refused on a secondary halide"), 2, g.SYN)
    route(node, "u8-syn-route-ester",
          "Make methyl butanoate from 1-bromopropane in three steps. Pick each step's reagents.",
          "Count the carbons: three from the start, one added, and one from the alcohol.",
          ("CCCBr", "1-bromopropane"), ("CCCC(=O)OC", "methyl butanoate"),
          3, ["nacn", "hydrol", "meoh_h"],
          "NaCN adds the fourth carbon by SN2 on the primary C-Br. Hot H₃O⁺ turns the C≡N into CO₂H, giving butanoic acid. Methanol with acid then makes the methyl ester (Fischer). Mg then CO₂ also adds the fourth carbon, but that route needs a workup step, so it takes four.",
          pv("every step run through the SN2, nitrile hydrolysis, Fischer, Grignard, carbonation and workup steps; "
             "three steps is the model's shortest route"), 3, g.SYN)
    route(node, "u8-syn-route-amide",
          "Make butanamide from 1-bromopropane in four steps. Pick each step's reagents.",
          "Count the carbons, then work back from the amide one step at a time.",
          ("CCCBr", "1-bromopropane"), ("CCCC(N)=O", "butanamide"),
          4, ["nacn", "hydrol", "socl2", "nh3"],
          "NaCN adds the fourth carbon by SN2. Hot H₃O⁺ turns the C≡N into CO₂H. SOCl₂ climbs to the acyl chloride, and NH₃ swaps its Cl for NH₂. CH₃OH with acid then NH₃ also works: the methyl ester swaps its OCH₃ for NH₂. NH₃ on the acid itself only takes the proton and gives a salt. Mg then CO₂ also adds the carbon, but with its workup that route needs five steps.",
          pv("every step run through the SN2, nitrile hydrolysis, rule S, amide formation, ester aminolysis, Grignard, "
             "carbonation and workup steps; four steps is the model's shortest route, two routes accepted"), 3, g.SYN,
          min_routes=2)
    # Easier first: the two- and three-step routes sit before the lesson's drawing, the four-step route ends the lesson.
    place(node, "u8-syn-route-ketone", "u8-syn-draw")
    place(node, "u8-syn-route-acid", "u8-syn-draw")
    place(node, "u8-syn-route-ester", "u8-syn-draw")
    place(node, "u8-syn-route-amide", None)


# ---------------------------------------------------------------------------
# 2. The unit exam
# ---------------------------------------------------------------------------

# UNIT-8-PLAN "Unit exam sources", one list per stage, easier first in each. Swaps from the plan, each reversible:
#   u8-lad-why-amide, u8-fis-arrows, u8-tre-why-match, u8-dib-why-cold and u8-ex-space-u5-ox were never built;
#   u8-qa-down, u8-qc-arrows (the quiz's Fischer arrows), u8-tre-biodiesel, u8-dib-ox and the new route question
#   u8-syn-route-ester take their places. u8-hyd-irrev is level 1, so u8-hyd-fat (level 2) stands in.
#   u8-acd-draw, u8-all-two and u8-fis-retro fill the three side-quest slots: the plan's side-quest items
#   (u8-hvz-amino, u8-ste-anilide, u8-wei-retro) lend through EXAM_LENDS (beats/practice/pools.ts) instead.
#   The last list ends on a route question (u8-syn-route-ester, three steps since 10 Dec), so the exam ends on the
#   synthesis page.
EXAM_SOURCES = [
    ["u8-acd-why-bicarb", "u8-qa-down", "u8-qa-space-u2-keq", "u8-acd-draw"],
    ["u8-acl-next", "u8-anh-aspirin", "u8-qb-space-ladder", "u8-all-two"],
    ["u8-fis-retro", "u8-hyd-fat", "u8-tre-biodiesel", "u8-qc-arrows"],
    ["u8-amh-peptide", "u8-nit-grignard", "u8-dec-ring-acid"],
    ["u8-dib-ox", "u8-org-retro", "u8-gil-retro", "u8-syn-start", "u8-syn-route-ester"],
]
SIDE_QUESTS = ("u8-hvz", "u8-steglich", "u8-carboxylate-alk", "u8-diazomethane", "u8-kolbe-e", "u8-hunsdiecker", "u8-nabh4", "u8-weinreb")


def levels_of(e: dict) -> list[int]:
    item = e.get("item", {})
    return list((item.get("beat") or item.get("spec") or {}).get("levels") or e.get("levels") or [2])


def check_exam() -> None:
    where = {}
    for node, pool in g.POOLS.items():
        for e in pool:
            eid = e.get("id") or (e.get("beat") or {}).get("id")
            if eid:
                where[eid] = (node, e)
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        g.fail(f"U8_EXAM_SOURCES must be 20 distinct ids, has {len(flat)} ({len(set(flat))} distinct)")
    for x in flat:
        hit = where.get(x)
        if hit is None or x in g.HELD:
            g.fail(f"exam id {x} is not a played pool entry")
            continue
        node, e = hit
        if node in SIDE_QUESTS:
            g.fail(f"exam id {x} is from the side quest {node}")
        if min(levels_of(e)) < 2:
            g.fail(f"exam id {x} is below level 2")
    if where.get(flat[-1], (None, {}))[1].get("item", {}).get("kind") != "route":
        g.fail("the exam's last list must end on a route question")


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    try:
        routes()
    except Exception as exc:
        if not module.COLLECT:
            g.fail(f"routes: {type(exc).__name__}: {exc}")


def finish(module: types.ModuleType) -> None:
    _bind(module)
    if not module.COLLECT:
        check_exam()
