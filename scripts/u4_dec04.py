"""
Unit 4, the 5 Dec 2026 build (orgo2-dec04, piece units-4-5). A DRAFT, like every
entry in scripts/u4_pools.py, which imports this file and calls build_all() from
its own build(). Nothing here runs on its own.

WHAT IT ADDS, through u4_pools.py's own helpers and rules:

1. The plan's three drawings (UNIT-4-PLAN): u4-snar-draw-ome, u4-lg-draw and
   u4-bz-draw-tbu. The draw beat grades one structure, so the tert-butyl
   benzyne item uses the plan's own fallback (the product off the old C-Br
   carbon), as u4-reg-draw already does.
2. The two synthesis gaps as route questions (owner default Q12): an ordered
   list of steps, each picked from one long vertical list of reagents, graded
   step by step, and every route the model reaches accepted. The table is
   built the way scripts/u3_pools.py route() builds Unit 3's: Unit 3's EAS and
   ring-change steps (u3.route_step, imported unchanged) plus two Unit 4 steps,
   NaOCH3 (rule 2) and NaNH2 (rules 2 and 3).
3. The plan's chosen 20-item unit exam (UNIT-4-PLAN "Checkpoints and test-outs"),
   one list per stage, written as U4_EXAM_SOURCES. Side quests stay off the base
   exam (the owner's 24 Oct rule); u4-iso-c2 and u4-dow-single lend through
   EXAM_LENDS in beats/practice/pools.ts when a syllabus covers them. Swaps from
   the plan, each reversible: the two spaced exam items were never built, so the
   route questions and u4-lg-draw fill those places and the side-quest slots.
"""

from __future__ import annotations

import types

g: types.ModuleType  # u4_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


# ---------------------------------------------------------------------------
# 1. Drawings
# ---------------------------------------------------------------------------

def drawings() -> None:
    sec = g.OS_SNAR
    pfnb = g.S4("pfnb")
    ans = g.snar(pfnb, "[O]C")
    if len(ans) != 1:
        g.fail("u4-snar-draw-ome: expected one SNAr product")
        ans = [pfnb]
    g.draw("u4-snar", "u4-snar-draw-ome", "Draw what NaOCH₃ makes from 1-fluoro-4-nitrobenzene.",
           "Find the carbon methoxide adds to. The group on that carbon is the one that leaves.",
           g.structure(pfnb, g.N4("pfnb"), "1-fluoro-4-nitrobenzene + NaOCH₃"),
           ans[0], "1-methoxy-4-nitrobenzene",
           "Methoxide adds at the C-F carbon, which the para NO₂ makes electron poor. Fluoride then leaves from that same carbon, so OCH₃ takes F's place.",
           "The NO₂ stays. Only the halogen is swapped.",
           "SNAr is addition, then elimination, on one carbon. The nucleophile ends up exactly where the halogen was, and the acceptor stays put.",
           g.prov("Rule 2: one activated halogen, swapped at its own carbon", sec),
           [("nitro", "COc1ccc(F)cc1", "1-fluoro-4-methoxybenzene", "That swaps out the NO₂. The NO₂ is the acceptor that holds the charge, and F is the group that leaves."),
            ("meta", "COc1cccc([N+](=O)[O-])c1", "1-methoxy-3-nitrobenzene", "OCH₃ goes on the carbon that held F, which is para to NO₂, not meta.")],
           start=pfnb, concepts=g.SNAR_CONCEPTS)

    s = "Brc1ccc([N+](=O)[O-])c(F)c1"
    first = g.snar_first(s)
    ans = g.snar(s, "[O]C")
    both = len(g.snar_sites(s)) == 2
    if not both or len(ans) != 1 or g.mol(s).GetAtomWithIdx(first[1]).GetSymbol() != "F":
        g.fail("u4-lg-draw: expected two activated halogens with F going first")
        ans = [s]
    other = [g.substitute(s, c, x, "[O]C") for c, x in g.snar_sites(s) if (c, x) != first]
    g.draw("u4-lg-order", "u4-lg-draw", "Draw the product of 4-bromo-2-fluoro-1-nitrobenzene with one NaOCH₃.",
           "NO₂ is ortho to F and para to Br, so both halogens are activated. One methoxide swaps only one.",
           g.structure(s, "4-bromo-2-fluoro-1-nitrobenzene", "4-bromo-2-fluoro-1-nitrobenzene + 1 NaOCH₃"),
           ans[0], "4-bromo-2-methoxy-1-nitrobenzene",
           "Both halogens have the NO₂ ortho or para, so both are activated. Addition is the slow step, and F makes its carbon the most electron poor, so methoxide swaps the F.",
           "Both are activated, so the tie goes to the halogen that pulls harder.",
           "When two halogens are activated alike, the more electronegative one is swapped first in SNAr, the reverse of the SN2 order.",
           g.prov("Rule 2: two activated halogens, one acceptor each; the tie goes to the higher Gasteiger charge", sec, g.LG_CONVENTION),
           [("br", other[0] if other else "COc1ccc([N+](=O)[O-])c(F)c1", "2-fluoro-4-methoxy-1-nitrobenzene",
             "That swaps the Br, the SN2 habit. In SNAr the C-X bond breaks in the fast step, so the better leaving group does not win.")],
           start=s, concepts=("ewg_edg_rubric",))

    s = "CC(C)(C)c1ccc(Br)cc1"
    got = g.outcome(s, "NaNH2")
    c, x = g.site(s)
    ipso = g.canon(g.substitute(s, c, x, "[NH2]"))
    other = [p for p in got if g.canon(p) != ipso]
    if len(got) != 2 or len(other) != 1:
        g.fail(f"u4-bz-draw-tbu: expected two anilines, got {got}")
        other = [s]
    g.draw("u4-benzyne", "u4-bz-draw-tbu", "NaNH₂ gives two anilines here. Draw the one with NH₂ on the carbon that never held Br.",
           "Make the aryne between C-Br and the carbon beside it, then add NH₂ to that neighbour.",
           g.structure(s, "1-bromo-4-tert-butylbenzene", "1-bromo-4-tert-butylbenzene + NaNH₂"),
           other[0], "3-tert-butylaniline",
           "Amide takes the H beside C-Br and bromide leaves, giving an aryne. NH₂ adding to the end that never held Br puts it meta to the tert-butyl group.",
           "The aryne joins the C-Br carbon to its neighbour. NH₂ goes on the neighbour.",
           "Benzyne gives two products here, one from each end of the aryne. This drawing asks for the one where NH₂ moved over one carbon.",
           g.prov("Rule 3: one aryne (both ortho carbons alike); the product off the old C-Br carbon. The plan's fallback while a "
                  "two-structure answer waits (multi-product draw ASK)", g.OS_BZ),
           [("ipso", ipso, "4-tert-butylaniline, the direct swap", "That NH₂ sits where Br was. This one asks for the other end of the aryne.")],
           start=s, concepts=g.BZ_CONCEPTS)


# ---------------------------------------------------------------------------
# 2. Route questions
# ---------------------------------------------------------------------------

U4_REAGENTS = [
    ("ome", "NaOCH₃", "change"),
    ("nanh2", "NaNH₂, NH₃(l)", "change"),
]
NANH2_CONV = ("these routes do not put a ring with an acceptor through NaNH2 (the plan's RDKit table: nitroarenes with NaNH2 "
              "are not derivable); that only marks the step as not used")


def route_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note). Unit 3's steps unchanged, plus NaOCH3 and NaNH2 by rules 2 and 3."""
    if rid == "ome":
        got = g.snar(s, "[O]C")
        if got:
            return [g.canon(got[0])], None
        return [], "Methoxide swaps a ring halogen only when an acceptor sits ortho or para to it. This ring has no such halogen."
    if rid == "nanh2":
        m = g.mol(s)
        if g.acceptor_carbons(m):
            return [], "These routes keep NaNH₂ away from a ring that carries an acceptor."
        got = g.outcome(s, "NaNH2")
        if got:
            return sorted({g.canon(p) for p in got}), None
        return [], "NaNH₂ needs a ring halogen with an H on the carbon beside it."
    return g.u3.route_step(s, rid)


def lookahead_note(p: str, remaining: list[str], goal: str, path_states: list[str], reagents: list) -> str | None:
    """Why ring p is a dead end: scripts/u3_pools.py lookahead_note() on Unit 4's step table, with one
    change. Unit 4 routes carry a halogen that later leaves (the SNAr swap), so a halogen counts as
    foreign only when no ring on the taught route has it. When the note is a misdirected group, the
    ring that group would make is run through the next taught step, so a swap that then fails says so.
    Every sentence restates a route_step result."""
    u3 = g.u3
    groups = u3.ring_groups
    labels_p = {lab for _, lab, _ in groups(p)}
    on_route = {lab for _, lab, _ in groups(goal)}.union(*({lab for _, lab, _ in groups(st)} for st in path_states))
    for lab in ("Br", "Cl"):
        if lab in labels_p and lab not in on_route:
            return f"That puts {lab} on the ring, and no ring on the way to the target has {lab}. No reagent in the list takes it off again."
    foreign = sorted(lab for lab in labels_p if lab and lab not in on_route)
    if foreign:
        return f"That leaves {u3.with_article(foreign[0])} on the ring, and neither the target nor any ring on the way to it has one."
    count_p = u3.Counter(lab for _, lab, _ in groups(p) if lab)
    most = u3.Counter()
    for st in path_states + [goal]:
        most |= u3.Counter(lab for _, lab, _ in groups(st) if lab)
    extra = sorted(lab for lab, n in count_p.items() if n > most[lab])
    if extra and most[extra[0]] == 1 and extra[0] != "SO₃H":
        return f"That puts a second {extra[0]} on the ring, and the route needs only one. No reagent in the list takes it off again."
    text = {r: t for r, t, _ in reagents}
    for n, q in enumerate(remaining):
        prods, why = route_step(p, q)
        if why:
            return f"That makes {u3.ring_name(p)}, and the step still needed, {text[q]}, then fails on it. {why}"
        new_label = None
        for prod in prods:
            added = [lab for _, lab, _ in groups(prod)]
            for lab in labels_p:
                if lab in added:
                    added.remove(lab)
            if len(added) == 1 and added[0]:
                new_label = added[0]
        if not new_label:
            continue
        gs = groups(p)
        best = min(u3.TIER[k] for _, _, k in gs) if gs else None
        leaders = [(lab, k) for _, lab, k in gs if u3.TIER[k] == best and lab]
        if len(leaders) != 1:
            continue
        lead, klass = leaders[0]
        got = set().union(*(u3.pair_relations(prod, lead, new_label) for prod in prods))
        want: set[str] = set()
        for st in path_states + [goal]:
            want |= u3.pair_relations(st, lead, new_label)
        if not got or not want or got & want:
            continue
        note = (f"That makes {u3.ring_name(p)}. Its {lead} sends groups {u3.DIRECT_TEXT[u3.DIRECTS[klass]]}, so the "
                f"{new_label} would land {u3.words(got)}, and the route needs it {u3.words(want)}.")
        if len(prods) == 1 and n + 1 < len(remaining):
            _, why2 = route_step(prods[0], remaining[n + 1])
            if why2:
                note += f" Then {text[remaining[n + 1]]} fails. {why2}"
        return note
    return None

def route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, str],
          steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...] = ("ewg_edg_rubric", "resonance_delocalisation")) -> None:
    """scripts/u3_pools.py route(), on Unit 4's reagent list. `intended` must be among the accepted routes."""
    if id in g.IDS:
        g.fail(f"duplicate id {id}")
    g.IDS.add(id)
    g.lint_copy(f"{id} prompt", prompt, g.CAPS["prompt"])
    g.lint_copy(f"{id} brief", brief, g.CAPS["brief"])
    g.lint_copy(f"{id} explanation", explanation)
    s0, goal_smi = g.canon(start[0]), g.canon(goal[0])
    g.check_name(s0, start[1], f"{id} start")
    g.check_name(goal_smi, goal[1], f"{id} goal")
    reagents = list(g.u3.ROUTE_REAGENTS) + U4_REAGENTS
    rids = [r for r, _, _ in reagents]
    if g.COLLECT:
        return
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
    dist = {goal_smi: 0} if goal_smi in depth else {}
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
        if s == goal_smi and left == 0:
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
    # The taught route's rings, so a dead end is explained by the taught step it breaks (as Unit 3's route()).
    taught = [s0]
    for i, r in enumerate(intended):
        nxt_s = [p for p in edges[taught[-1]][r][0] if dist.get(p, 99) <= steps - i - 1]
        taught.append(nxt_s[0])
    keep = set(on_path) | {goal_smi}
    moves_out: dict[str, dict] = {}
    for s in sorted(on_path):
        moves_out[s] = {}
        for r in rids:
            prods, why = edges[s][r]
            keep |= set(prods)
            mv: dict = {"to": prods}
            if why:
                g.lint_copy(f"{id} note {r}", why, g.CAPS["why"])
                mv["note"] = why
            elif prods and all(dist.get(p, 99) > steps - depth[s] - 1 for p in prods) and s in taught[:-1]:
                k = taught.index(s)
                remaining = list(intended[k:])
                if r in remaining:
                    remaining.remove(r)
                ahead = lookahead_note(prods[0], remaining, goal_smi, taught[1:-1], reagents) if len(prods) == 1 else None
                if ahead:
                    g.lint_copy(f"{id} ahead {r}", ahead, g.CAPS["why"])
                    mv["ahead"] = ahead
            moves_out[s][r] = mv
    order = sorted(keep, key=lambda x: (depth.get(x, 99), x))
    key = {smi: f"s{i}" for i, smi in enumerate(order)}
    spec = {
        "kind": "route", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief,
        "start": key[s0], "goal": key[goal_smi], "steps": steps,
        "reagents": [{"id": r, "text": t, "group": grp} for r, t, grp in reagents],
        "states": {key[smi]: {"smiles": smi, "figure": g.figure(smi),
                              **({"name": start[1]} if smi == s0 else {"name": goal[1]} if smi == goal_smi else {})} for smi in order},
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
    """The plan's syn-u4-nitroanisole and syn-u4-anisidine (u4-synthesis), easier first: three steps, then four."""
    node, sec = g.SYN, g.OS_SNAR
    conv = g.u3.ROUTE_CONV + "; " + NANH2_CONV
    route(node, "u4-syn-route-nitroanisole",
          "Make 1-methoxy-4-nitrobenzene from benzene in three steps. Pick each step's reagents.",
          "The last step swaps a halogen for OCH₃. Plan which group goes on first so NO₂ ends up para to it.",
          ("c1ccccc1", "benzene"), (g.TARGET_SYN, "1-methoxy-4-nitrobenzene"),
          3, ["cl", "no2", "ome"],
          "Chlorinate, nitrate, then swap. Cl sends NO₂ ortho and para, and the para isomer is kept. With NO₂ para to Cl, methoxide swaps the Cl. Nitrating first would send Cl meta, and the swap would fail.",
          g.prov("every step run through Unit 3's EAS rules (u3_pools.route_step) and rule 2 for NaOCH3; para kept from the o/p pair", sec, conv), 2)
    route(node, "u4-syn-route-anisidine",
          "Make 4-methoxyaniline from benzene in four steps. Pick each step's reagents.",
          "The NH₂ starts life as the NO₂ that made the swap possible. Reduce it last.",
          ("c1ccccc1", "benzene"), ("COc1ccc(N)cc1", "4-methoxyaniline"),
          4, ["cl", "no2", "ome", "sn"],
          "Chlorinate, nitrate, swap the Cl for OCH₃, then reduce NO₂ to NH₂. The NO₂ has to be on the ring for the swap, so it is reduced only after the swap is done.",
          g.prov("every step run through Unit 3's EAS and nitro reduction rules (u3_pools.route_step) and rule 2 for NaOCH3", sec, conv), 3)


# ---------------------------------------------------------------------------
# 3. The chosen 20-item exam
# ---------------------------------------------------------------------------

EXAM_SOURCES = [
    ["u4-snar-vs-eas", "u4-meis-oxygen", "u4-meis-ortho", "u4-act-ladder", "u4-act-dinitro-meta", "u4-lg-bromo-fluoro", "u4-lg-draw"],
    ["u4-bz-aryne", "u4-bz-mct-count", "u4-reg-match", "u4-route-trap", "u4-route-cf3", "u4-exam-match-route", "u4-bz-draw-tbu"],
    ["u4-pred-sm", "u4-pred-eas-or-snar", "u4-syn-wrong-order", "u4-syn-route-nitroanisole", "u4-syn-route-anisidine", "u4-pred-draw"],
]
SIDE_QUESTS = ("u4-isotope", "u4-dow")


def check_exam() -> None:
    where = {g.entry_id(e): node for node, pool in g.POOLS.items() for e in pool}
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        g.fail(f"U4_EXAM_SOURCES must be 20 distinct ids, has {len(flat)} ({len(set(flat))} distinct)")
    for x in flat:
        node = where.get(x)
        if node is None or node == g.HELD_NODE:
            g.fail(f"exam id {x} is not a played pool entry")
        elif node in SIDE_QUESTS or node.startswith("u4-quiz"):
            g.fail(f"exam id {x} is from {node}, which the base exam does not draw on")


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in (drawings, routes):
        try:
            fn()
        except Exception as exc:
            if module.COLLECT:
                continue
            g.fail(f"{fn.__name__}: {type(exc).__name__}: {exc}")
    if not module.COLLECT:
        check_exam()
