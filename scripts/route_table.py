"""
The route-question table builder shared by scripts/u8_dec04.py and scripts/u9_dec04.py
(orgo2-dec04, piece units-8-9, 10 Dec 2026). Nothing here runs on its own.

A route question (beats/route/types.ts, owner default Q12) is an ordered list of
steps, each one pick from one long vertical list of reagents. The unit's own
`step(smiles, reagent_id) -> (products, note)` runs every reagent on every
molecule a student can reach; this file stores the whole table, so the client
decides nothing chemical.

THE STEP COUNT IS THE SHORTEST ROUTE (critic, units-8-9 round 1). The student
fills exactly `steps` rows, so a question whose model has a shorter route would
grade that valid route wrong at its last step. build() refuses the question
unless the shortest route from the start is exactly `steps` long. With that
rule every right step brings the molecule exactly one step nearer the target,
so a molecule reached on a graded walk always sits at position steps - toGoal,
and the dead-end note below is written from that, not from the breadth-first
depth (which differs when two routes reach the same molecule at different steps).
"""

from __future__ import annotations

import types

from rdkit import Chem


def _carbons(smi: str) -> int:
    return sum(1 for a in Chem.MolFromSmiles(smi).GetAtoms() if a.GetSymbol() == "C")


def build(m: types.ModuleType, *, node: str, id: str, prompt: str, brief: str, start: tuple[str, str],
          goal: tuple[str, str], steps: int, intended: list[str], explanation: str, provenance: str, level: int,
          concepts: tuple[str, ...], step, reagents: list[tuple[str, str, str]], labels: dict[str, str],
          out_of_reach: str, min_routes: int = 1) -> None:
    """Append one route question to m.POOLS[node]. `m` is the unit's pools module (canon, figure, lint_copy...)."""
    if id in m.IDS:
        m.fail(f"duplicate id {id}")
    m.IDS.add(id)
    m.lint_copy(f"{id} prompt", prompt, m.CAPS["prompt"])
    m.lint_copy(f"{id} brief", brief, m.CAPS["brief"])
    m.lint_copy(f"{id} explanation", explanation)
    s0, tg = m.canon(start[0]), m.canon(goal[0])
    m.check_name(s0, start[1], f"{id} start")
    m.check_name(tg, goal[1], f"{id} goal")
    if 2 * _carbons(s0) <= _carbons(tg):
        m.fail(f"{id}: the start supplies {_carbons(s0)} of {_carbons(tg)} carbons, not the majority (the course's synthesis rule)")
    rids = [r for r, _, _ in reagents]
    if m.COLLECT:
        return
    depth = {s0: 0}
    edges: dict[str, dict[str, tuple[list[str], str | None]]] = {}
    frontier = [s0]
    for d in range(steps):
        nxt = []
        for s in frontier:
            edges[s] = {}
            for r in rids:
                prods, why = step(s, r)
                prods = sorted({m.canon(p) for p in prods})
                if not prods and not why:
                    m.fail(f"{id}: {r} on {s} makes nothing and gives no reason")
                edges[s][r] = (prods, why)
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
        m.fail(f"{id}: the model reaches no route to the target in {steps} steps")
        return
    if dist[s0] < steps:
        m.fail(f"{id}: asks for {steps} steps, but the model has a {dist[s0]}-step route, which would be graded wrong")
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
        m.fail(f"{id}: the taught route {intended} is not one the model accepts ({sols})")
    if len(sols) < min_routes:
        m.fail(f"{id}: the plan wants at least {min_routes} accepted routes, the model finds {len(sols)}")
    on_path = {s for s in edges if dist.get(s, 99) + depth[s] <= steps}
    keep = set(on_path) | {tg}
    moves_out: dict[str, dict] = {}
    for s in sorted(on_path):
        moves_out[s] = {}
        for r in rids:
            prods, why = edges[s][r]
            keep |= set(prods)
            # Reached on a graded walk at step steps - dist[s]: a product is good only one step nearer the target.
            if not why and prods and not any(dist.get(p, 99) <= dist[s] - 1 for p in prods):
                why = out_of_reach
            mv: dict = {"to": prods}
            if why:
                m.lint_copy(f"{id} note {r}", why, m.CAPS["why"])
                mv["note"] = why
            moves_out[s][r] = mv
    order = sorted(keep, key=lambda x: (depth.get(x, 99), x))
    key = {smi: f"s{i}" for i, smi in enumerate(order)}
    spec = {
        "kind": "route", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief,
        "start": key[s0], "goal": key[tg], "steps": steps,
        "noun": "molecule", "groupLabels": labels,
        "reagents": [{"id": r, "text": t, "group": grp} for r, t, grp in reagents],
        "states": {key[smi]: {"smiles": smi, "figure": m.figure(smi), **({"name": start[1]} if smi == s0 else {"name": goal[1]} if smi == tg else {})} for smi in order},
        "moves": {key[s]: {r: {**mv, "to": [key[p] for p in mv["to"]]} for r, mv in rs.items()} for s, rs in moves_out.items()},
        "toGoal": {key[s]: dist[s] for s in order if s in dist},
        "solutions": sols,
        "intended": intended,
    }
    m.POOLS.setdefault(node, []).append({
        "id": id, "item": {"kind": "route", "spec": spec}, "explanation": explanation,
        "provenance": provenance + f" Accepted routes found by the model: {len(sols)}.", "placeholder": True,
    })
