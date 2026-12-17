"""
Unit 10, the 5 Dec 2026 build (orgo2-dec04, piece units-10-13). A DRAFT, like
every entry in scripts/u10_pools.py, which imports this file and calls
build_all() from its own build(). Nothing here runs on its own.

WHAT IT ADDS, through u10_pools.py's own rules (S, D, Z) and Unit 3's EAS model:

1. The plan's three typed syntheses as route questions (owner default Q12):
   an ordered list of steps, each picked from one long vertical list of
   reagents, graded step by step, and every route the model reaches accepted.
     u10-re-synth   cyclopentylmethanol to 2-cyclopentylethan-1-amine (3 steps)
     u10-dr-synth   benzene to 1-bromo-3-chlorobenzene (5 steps)
     u10-re-synth2  benzene to 4-bromobenzonitrile (5 steps)
   The ring steps are Unit 3's (u3_pools.route_step, imported unchanged: Br2,
   Cl2, HNO3 with their directing rules, and Sn/HCl then NaOH). The diazonium
   steps are rule Z (u10 diazotise and replace_n2, the reagent table). The
   chain steps are rule S and D (u10 cyanide, azide, nitrile and azide
   reductions) plus PBr3 on a C-OH. The plan's ASK on the base workup is
   answered the way Unit 3 answered it: "Sn, HCl, then NaOH" and "LiAlH4,
   then H2O" are each one step, so a route never strands an ammonium salt or
   an aluminium salt.
2. The plan's chosen 20-item unit exam (UNIT-10-PLAN "Unit exam sources"),
   one list per stage, written as U10_EXAM_SOURCES. Side quests stay off the
   base exam (the owner's 24 Oct rule); the plan's three side-quest items lend
   through EXAM_LENDS in beats/practice/pools.ts when a syllabus covers them.
"""

from __future__ import annotations

import types

from rdkit import Chem

import u3_pools as u3  # Unit 3's EAS and nitro-reduction steps, imported unchanged

g: types.ModuleType  # u10_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


# ---------------------------------------------------------------------------
# 1. Route questions
# ---------------------------------------------------------------------------

# (id, display text, job). One list for all three questions, as the owner asked: long, vertical, sortable.
REAGENTS = [
    ("br", "Br₂, FeBr₃", "ring"),
    ("cl", "Cl₂, FeCl₃", "ring"),
    ("no2", "HNO₃, H₂SO₄", "ring"),
    ("sn", "Sn, HCl, then NaOH", "change"),
    ("diazo", "NaNO₂, HCl, 0 °C", "change"),
    ("cucl", "CuCl", "change"),
    ("cubr", "CuBr", "change"),
    ("cucn", "CuCN", "change"),
    ("ki", "KI", "change"),
    ("hbf4", "HBF₄, then heat", "change"),
    ("h2o", "H₂O, heat", "change"),
    ("h3po2", "H₃PO₂", "change"),
    ("pbr3", "PBr₃", "change"),
    ("nacn", "NaCN", "change"),
    ("nan3", "NaN₃", "change"),
    ("nh3", "NH₃", "change"),
    ("lah", "LiAlH₄, then H₂O", "change"),
]
SAND_KEY = {"cucl": "CuCl", "cubr": "CuBr", "cucn": "CuCN", "ki": "KI", "hbf4": "HBF4, heat", "h2o": "H2O, heat", "h3po2": "H3PO2"}
TEXT = {r: t for r, t, _ in REAGENTS}
GROUP_LABELS = {"ring": "Put a group on the ring", "change": "Change a group"}
ROUTE_CONV = ("Unit 3's route conventions for the ring steps (u3_pools.ROUTE_CONV); only a primary aryl amine gives a usable "
              "diazonium salt, and the diazonium salt is used at once, cold; the diazonium reagent table (u10 SAND_CONV); "
              "PBr3 swaps an alkyl OH, never a phenol OH; NaCN and NaN3 displace only a CH2 halide here (SN2), never a ring halogen; "
              "NH3 on an alkyl halide over-alkylates, so routes never use it for a clean amine; "
              "Sn, HCl, then NaOH and LiAlH4, then H2O are each one step (the base or water workup inside it)")
OUT_OF_REACH = "That step works, but from here the target is out of reach in the steps left."

BENZENE = Chem.MolFromSmarts("c1ccccc1")
DIAZONIUM = Chem.MolFromSmarts("c[N+]#N")
ARYL_NH2 = Chem.MolFromSmarts("c[NX3;H2]")
ALKYL_NH2 = Chem.MolFromSmarts("[CX4][NX3;H2]")
ALKYL_OH = Chem.MolFromSmarts("[CX4][OX2H]")
PHENOL = Chem.MolFromSmarts("c[OX2H]")
CH2_X = Chem.MolFromSmarts("[CH2;X4][Br,I]")
ALKYL_X = Chem.MolFromSmarts("[CX4][Cl,Br,I]")
ARYL_X = Chem.MolFromSmarts("c[Cl,Br,I]")
NITRILE = Chem.MolFromSmarts("C#N")
AZIDE = Chem.MolFromSmarts("N=[N+]=[N-]")
RING_NO2 = Chem.MolFromSmarts("c[N+](=O)[O-]")
PBR3 = "[CX4:1][OX2H]>>[C:1]Br"


def has(s: str, patt: Chem.Mol) -> bool:
    return g.mol(s).HasSubstructMatch(patt)


def route_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note). No products means the step does nothing useful here; the note says why."""
    ring = has(s, BENZENE)
    diazo = has(s, DIAZONIUM)
    if rid in ("br", "cl", "no2"):
        if not ring:
            return [], f"{TEXT[rid]} puts a group on a benzene ring, and this molecule has none."
        if diazo:
            return [], "A diazonium salt is used at once, cold. Routes swap its N₂ before anything else."
        return u3.route_step(s, rid)
    if rid == "sn":
        if not has(s, RING_NO2):
            return [], "Sn and HCl reduce a NO₂ on a ring, and this molecule has none."
        return u3.route_step(s, rid)
    if rid == "diazo":
        if diazo:
            return [], "This is already the diazonium salt. The next step swaps its N₂."
        if len(g.mol(s).GetSubstructMatches(ARYL_NH2)) > 1:
            return [], "Both NH₂ groups would turn into diazonium groups, so routes do not use this step here."
        if has(s, ARYL_NH2):
            got = g.diazotise(s)
            if got:
                return [g.canon(got)], None
            g.fail(f"route_step: diazotise refused {s}")
            return [], None
        if has(s, ALKYL_NH2):
            return [], "Only an NH₂ on a benzene ring gives a diazonium salt that lasts long enough to use."
        return [], "NaNO₂ and HCl need an NH₂ on a benzene ring, and this molecule has none."
    if rid in SAND_KEY:
        if not diazo:
            return [], f"{TEXT[rid]} swaps the N₂ of a diazonium salt, and this molecule has none."
        got = g.replace_n2(s, SAND_KEY[rid])
        if got is None:
            g.fail(f"route_step: {rid} on {s} gave no product")
            return [], None
        return [g.canon(got)], None
    if rid == "pbr3":
        if has(s, ALKYL_OH):
            got = g.products(PBR3, s)
            if len(got) == 1:
                return [g.canon(got[0])], None
            return [], "Two OH groups here would both be swapped, so routes do not use PBr₃."
        if has(s, PHENOL):
            return [], "PBr₃ swaps the OH of an alcohol, not an OH on a benzene ring."
        return [], "PBr₃ turns an alcohol OH into Br, and this molecule has no alcohol."
    if rid in ("nacn", "nan3"):
        who = "Cyanide" if rid == "nacn" else "Azide"
        if has(s, CH2_X):
            got = g.cyanide(s) if rid == "nacn" else g.azide(s)
            if got:
                return [g.canon(got)], None
            return [], f"Two CH₂ halides here would both react with {who.lower()}."
        if has(s, ALKYL_X):
            return [], f"{who} needs a CH₂ halide for SN2. This halide is too crowded."
        if has(s, ARYL_X):
            extra = " Routes use CuCN on a diazonium salt instead." if rid == "nacn" else ""
            return [], f"{who} does not swap a halogen on a benzene ring.{extra}"
        return [], f"{who} swaps the halogen of an alkyl halide, and this molecule has none."
    if rid == "nh3":
        if has(s, ALKYL_X):
            return [], "The amine made keeps reacting with the halide, so NH₃ gives a mix of amines. Routes make a clean amine another way."
        return [], "Routes here use NH₃ only on an alkyl halide, and this molecule has none."
    if rid == "lah":
        if has(s, NITRILE):
            return [g.canon(g.nitrile_red(s))], None
        if has(s, AZIDE):
            got = g.azide_red(s)
            if got:
                return [g.canon(got)], None
        return [], "Routes here use LiAlH₄ to reduce a C≡N or an azide, and this molecule has neither."
    g.fail(f"route_step: unknown reagent {rid}")
    return [], None


def safe_step(s: str, rid: str) -> tuple[list[str], str | None]:
    try:
        return route_step(s, rid)
    except Exception as exc:  # a model crash is never shown to a student
        g.fail(f"route_step({s!r}, {rid!r}): {type(exc).__name__}: {exc}")
        return [], None


def route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, str],
          steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...]) -> None:
    """A route question (beats/route), Unit 3's builder run on this unit's model. `intended` must be an accepted route."""
    if id in g.IDS:
        g.fail(f"duplicate id {id}")
    g.IDS.add(id)
    g.lint_copy(f"{id} prompt", prompt, g.CAPS["prompt"])
    g.lint_copy(f"{id} brief", brief, g.CAPS["brief"])
    g.lint_copy(f"{id} explanation", explanation)
    s0, tg = g.canon(start[0]), g.canon(goal[0])
    g.check_name(s0, start[1], f"{id} start")
    g.check_name(tg, goal[1], f"{id} goal")
    rids = [r for r, _, _ in REAGENTS]
    if g.COLLECT:
        return
    depth = {s0: 0}
    edges: dict[str, dict[str, tuple[list[str], str | None]]] = {}
    frontier = [s0]
    for d in range(steps):
        nxt = []
        for s in frontier:
            edges[s] = {r: safe_step(s, r) for r in rids}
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
        if s == tg and left == 0:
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
        "start": key[s0], "goal": key[tg], "steps": steps,
        "noun": "molecule", "groupLabels": GROUP_LABELS,
        "reagents": [{"id": r, "text": t, "group": grp} for r, t, grp in REAGENTS],
        "states": {key[smi]: {"smiles": smi, "figure": g.figure(smi),
                              **({"name": start[1]} if smi == s0 else {"name": goal[1]} if smi == tg else {})} for smi in order},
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
    """The plan's u10-re-synth, u10-dr-synth and u10-re-synth2, easier first within each lesson."""
    pv = lambda what: g.prov(what, g.CH_AMINE, ROUTE_CONV)  # noqa: E731
    route("u10-diazo-route", "u10-dr-synth",
          "Make 1-bromo-3-chlorobenzene from benzene in five steps. Pick each step.",
          "Br and Cl are meta, and both send groups ortho and para. Borrow a meta director, then swap it out.",
          ("c1ccccc1", "benzene"), ("Clc1cccc(Br)c1", "1-bromo-3-chlorobenzene"),
          5, ["no2", "br", "sn", "diazo", "cucl"],
          "Nitrate, then brominate: NO₂ sends the Br meta. Reduce the NO₂ to NH₂ (Sn, HCl, then NaOH), make the "
          "diazonium salt with NaNO₂ and HCl at 0 °C, and swap the N₂ for Cl with CuCl. Chlorinating second and "
          "swapping in Br with CuBr at the end works too.",
          pv("every step run through Unit 3's EAS rules (u3_pools.route_step) and rule Z (diazotise, then the reagent table)"),
          3, g.DIAZO + g.SYN + g.EAS)
    route("u10-retro", "u10-re-synth",
          "Make 2-cyclopentylethan-1-amine from cyclopentylmethanol in three steps.",
          "Count the carbons: six become seven. Which reagent adds one carbon and an N at once.",
          ("OCC1CCCC1", "cyclopentylmethanol"), ("NCCC1CCCC1", "2-cyclopentylethan-1-amine"),
          3, ["pbr3", "nacn", "lah"],
          "Swap the OH for Br with PBr₃. Cyanide then replaces the Br and adds the seventh carbon. LiAlH₄, then "
          "water, reduces the C≡N to CH₂NH₂. The azide route keeps six carbons, so it gives the amine one carbon short.",
          pv("every step run through PBr3 on the C-OH, rule S (cyanide on the CH2 halide) and rule D (nitrile reduction)"),
          2, g.AMINE + g.SYN)
    route("u10-retro", "u10-re-synth2",
          "Make 4-bromobenzonitrile from benzene in five steps. Pick each step.",
          "CN goes on through a diazonium salt, so plan an NH₂ para to the Br first.",
          ("c1ccccc1", "benzene"), ("N#Cc1ccc(Br)cc1", "4-bromobenzonitrile"),
          5, ["br", "no2", "sn", "diazo", "cucn"],
          "Brominate, then nitrate: Br sends NO₂ ortho and para, and the para isomer is kept. Reduce the NO₂ to "
          "NH₂, make the diazonium salt, and swap the N₂ for CN with CuCN. Nitrating first would send Br meta.",
          pv("every step run through Unit 3's EAS rules (para kept from the o/p pair) and rule Z"),
          3, g.DIAZO + g.SYN + g.EAS)


# ---------------------------------------------------------------------------
# 2. The chosen 20-item exam
# ---------------------------------------------------------------------------

# UNIT-10-PLAN "Unit exam sources", one list per stage, each ending on produce work. Swaps from the plan, each
# reversible: u10-bas-draw and u10-he-draw were never built, so u10-qa-site and u10-qa-hofe (a Hofmann drawing)
# take their places; u10-ex-space-u8-amide was never built, so u10-ar-retro (Unit 8's amide, met again) fills it.
# The plan's three side-quest items (u10-co-styrene, u10-cu-retro, u10-az2-blocked) lend through EXAM_LENDS
# (beats/practice/pools.ts) instead; u10-ra-class, u10-dz-which and u10-re-synth take their places.
EXAM_SOURCES = [
    ["u10-bas-two", "u10-qa-site", "u10-qa-space-u2-het", "u10-qa-hofe"],
    ["u10-ra-retro", "u10-nr-route", "u10-gb-retro", "u10-hr-cannot", "u10-qb-space-overalk", "u10-ar-retro", "u10-ra-class"],
    ["u10-ap-route", "u10-dz-nitroso", "u10-qc-space-u3-order", "u10-dz-which"],
    ["u10-ds-order", "u10-qd-space-count", "u10-re-synth", "u10-dr-synth", "u10-re-synth2"],
]
SIDE_QUESTS = ("u10-cope", "u10-curtius", "u10-azo")
EXAM_LENDS = {"u10-cope": ["u10-co-styrene"], "u10-curtius": ["u10-cu-retro"], "u10-azo": ["u10-az2-blocked"]}


def entry_levels(e: dict) -> list[int]:
    item = e.get("item", {})
    inner = item.get("beat") or item.get("spec") or e.get("beat") or {}
    return list(inner.get("levels", e.get("levels", [])))


def check_exam() -> None:
    where = {(e.get("id") or e.get("beat", {}).get("id")): (node, e) for node, pool in g.POOLS.items() for e in pool}
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        g.fail(f"U10_EXAM_SOURCES must be 20 distinct ids, has {len(flat)} ({len(set(flat))} distinct)")
    for x in flat:
        hit = where.get(x)
        if hit is None:
            g.fail(f"exam id {x} is not a pool entry")
            continue
        node, e = hit
        if node in SIDE_QUESTS:
            g.fail(f"exam id {x} is from the side quest {node}")
        lv = entry_levels(e)
        if lv and min(lv) < 1:
            g.fail(f"exam id {x} is a level {min(lv)} meet item")
    for quest, ids in EXAM_LENDS.items():
        for x in ids:
            if where.get(x, (None,))[0] != quest:
                g.fail(f"lent id {x} is not in {quest}")
    last = where.get(flat[-1], (None, {}))[1]
    if last.get("item", {}).get("kind") != "route":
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
    check_exam()
