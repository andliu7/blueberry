"""
Unit 4 (nucleophilic aromatic substitution and benzyne) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u4_pools.py
Writes:  src/game/content/u4/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u3_pools.py: the figure, naming, entry and emit helpers are
copied from it unchanged (except that a nitronate, C=N with two O-, is drawn
atom by atom instead of condensed to NO2). Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the forty answers.

1. Acceptor test. A ring group can take the ring's negative charge only if
   its first atom has a multiple bond to O or N (NO2, CN, CHO, COR). CF3,
   halogens, alkyl and lone pair donors are not acceptors.

2. SNAr. A ring halogen with at least one acceptor ortho or para to it (ring
   path length 1 or 3, from RDKit's distance matrix) is replaced at its own
   carbon. With one equivalent of nucleophile and two qualifying halogens,
   the one with more o/p acceptors goes first; a tie goes to the carbon with
   the higher Gasteiger charge, the computed stand-in for the taught rate
   order F > Cl > Br > I (an authored convention, flagged per entry).

3. Benzyne. With no activated halogen and a very strong base (NaNH2, or hot
   NaOH in the Dow process), each ortho C-H gives an aryne between it and
   the C-X carbon, and the nucleophile adds to either end. Product SETS are
   derived; ratios are not modelled. No ortho H: no aryne. Methoxide under
   mild conditions is not counted as a benzyne base (convention).

4. The Meisenheimer complex. Nu bonds to the attacked carbon (sp3); the ring
   pi bond it had becomes a minus on its neighbour; the walk moves that pair
   A(-)-B=C to A=B-C(-) across ring C=C and into acceptor groups, each form
   sanitised by RDKit. Charged positions are read off the forms.

5. Isotopes ride along as RDKit isotope labels. The 50:50 split rests on the
   two aryne carbons being equivalent by RDKit canonical rank once the label
   is ignored (isotope effect neglected, a convention).

CHECKED AGAINST, never adapted (licensed problems are a check only):
  OpenStax Organic Chemistry (CC BY-NC-SA 4.0), 16.6 Nucleophilic Aromatic
  Substitution and 16.7 Benzyne (Dow conditions, the labelled halobenzene,
  the two products from p-bromotoluene with NaOH).
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
import tempfile
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

import option_cards as oc  # drawings for small-molecule and two-molecule answer cards

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u4" / "pools.ts"

SCRIPT = "scripts/u4_pools.py"


def os16(section: str) -> str:
    return f"OpenStax Organic Chemistry {section} (CC BY-NC-SA), read as a check only"


EM_DASH = chr(0x2014)
MINUS = "−"
FAILURES: list[str] = []
NOTES: list[str] = []


def fail(msg: str) -> None:
    FAILURES.append(msg)


def note(msg: str) -> None:
    NOTES.append(msg)


# ---------------------------------------------------------------------------
# Basics
# ---------------------------------------------------------------------------

def mol(smi: str) -> Chem.Mol:
    m = Chem.MolFromSmiles(smi)
    if m is None:
        raise ValueError(f"RDKit refused SMILES {smi}")
    return m


def canon(smi: str) -> str:
    return Chem.MolToSmiles(mol(smi))


def formula(smi: str) -> str:
    return CalcMolFormula(mol(smi))


def is_aromatic(smi: str) -> bool:
    return any(a.GetIsAromatic() for a in mol(smi).GetAtoms())


def benzene_ring(m: Chem.Mol) -> tuple[int, ...] | None:
    """The one six-membered all-carbon aromatic ring, or None."""
    rings = [r for r in m.GetRingInfo().AtomRings()
             if len(r) == 6 and all(m.GetAtomWithIdx(i).GetIsAromatic() and m.GetAtomWithIdx(i).GetSymbol() == "C" for i in r)]
    return rings[0] if len(rings) == 1 else None

# ---------------------------------------------------------------------------
# Names: OPSIN must read each one back as the drawn structure
# ---------------------------------------------------------------------------

NAME_CHECKS: list[tuple[str, str, str]] = []
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u4_opsin_"))


def run_opsin(names: list[str]) -> list[str]:
    """py2opsin writes a temp file in the working directory, so run it in a private one."""
    from py2opsin import py2opsin

    here = os.getcwd()
    os.chdir(OPSIN_DIR)
    try:
        got = py2opsin(names)
    finally:
        os.chdir(here)
    return list(got) if isinstance(got, list) else [got]


def check_name(smi: str, name: str, where: str) -> None:
    NAME_CHECKS.append((smi, name, where))


def check_names() -> None:
    if not NAME_CHECKS or COLLECT:
        return
    parsed = run_opsin([n for _, n, _ in NAME_CHECKS])
    for (smi, name, where), got in zip(NAME_CHECKS, parsed):
        if not got or canon(got) != canon(smi):
            fail(f"{where}: OPSIN reads '{name}' as {got or 'nothing'}, the drawing is {canon(smi)}")


# ---------------------------------------------------------------------------
# Figures (Unit 1's format: bonds, labels, rings, 120 x 84), as in u2_pools.py
# ---------------------------------------------------------------------------

W, H_FIG = 120, 84


def r1(v: float) -> float:
    return round(v, 1)


def check_bounds(fig: dict, what: str) -> None:
    for b in fig.get("bonds", []):
        for k in ("x1", "x2"):
            if not 0 <= b[k] <= W:
                fail(f"figure {what}: bond {k} {b[k]} outside 0..{W}")
        for k in ("y1", "y2"):
            if not 0 <= b[k] <= H_FIG:
                fail(f"figure {what}: bond {k} {b[k]} outside 0..{H_FIG}")
        if math.hypot(b["x2"] - b["x1"], b["y2"] - b["y1"]) <= 1:
            fail(f"figure {what}: zero length bond")
    for lab in fig.get("labels", []):
        if not 2 <= lab["x"] <= W - 2 or not 6 <= lab["y"] <= H_FIG - 1:
            fail(f"figure {what}: label {lab['t']} at {lab['x']},{lab['y']} too near the edge")
        # an anchored label runs one way from x: about 0.6 em per visible character
        width = 0.6 * lab.get("size", 15) * len(lab["t"].replace("_", ""))
        if lab.get("anchor") == "start" and lab["x"] + width > W:
            fail(f"figure {what}: label {lab['t']} runs off the right edge")
        if lab.get("anchor") == "end" and lab["x"] - width < 0:
            fail(f"figure {what}: label {lab['t']} runs off the left edge")
    for r in fig.get("rings", []):
        if r["x"] - r["r"] < 0 or r["x"] + r["r"] > W or r["y"] - r["r"] < 0 or r["y"] + r["r"] > H_FIG:
            fail(f"figure {what}: marker ring outside the viewBox")


def figure(smi: str, marks: list[int] | None = None, h_on: list[int] | None = None) -> dict:
    """
    A skeletal drawing in Unit 1's format. Off-ring heteroatoms are condensed
    with their H count (OH, NH_2); charges sit beside their atom; `marks`
    circles atoms; `h_on` draws one explicit H on each listed carbon (the
    sigma complex's sp3 C-H is the point of an arenium question).
    """
    base = Chem.Mol(mol(smi))
    Chem.Kekulize(base, clearAromaticFlags=True)
    m = base
    rdDepictor.Compute2DCoords(m)
    conf = m.GetConformer()
    pts = [(conf.GetAtomPosition(i).x, -conf.GetAtomPosition(i).y) for i in range(m.GetNumAtoms())]
    marks = marks or []

    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    span_x = max(xs) - min(xs) or 1.0
    span_y = max(ys) - min(ys) or 1.0
    lengths = [math.dist(pts[b.GetBeginAtomIdx()], pts[b.GetEndAtomIdx()]) for b in m.GetBonds()]
    # a lone ion (hydroxide, drawn as a reagent-only stem) has no bond to measure
    unit = sum(lengths) / len(lengths) if lengths else 1.0
    # LIE IT DOWN (owner, 30 Nov 2026: "why don't the other rings look that good?").
    # The box is 84 wide and 50 tall, so a para ring that RDKit laid out tall was
    # shrunk to fit the height while the stroke stayed the same, and read as a small
    # chunky blob. Turn the drawing to whichever 30-degree step lets it draw biggest.
    # A rotation in the plane, so wedges and every stereo reading are unchanged.
    def _fit(ps: list[tuple[float, float]]) -> float:
        sx = max(p[0] for p in ps) - min(p[0] for p in ps) or 1.0
        sy = max(p[1] for p in ps) - min(p[1] for p in ps) or 1.0
        return min(20.0 / unit, 84.0 / sx, 50.0 / sy)

    def _turn(ps: list[tuple[float, float]], k: int) -> list[tuple[float, float]]:
        c, s = math.cos(k * math.pi / 6), math.sin(k * math.pi / 6)
        return [(x * c - y * s, x * s + y * c) for x, y in ps]

    best_k = max(range(12), key=lambda k: (round(_fit(_turn(pts, k)), 6), -k))
    if best_k:
        pts = _turn(pts, best_k)
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        span_x = max(xs) - min(xs) or 1.0
        span_y = max(ys) - min(ys) or 1.0
    scale = min(20.0 / unit, 84.0 / span_x, 50.0 / span_y)
    cx = (max(xs) + min(xs)) / 2
    cy = (max(ys) + min(ys)) / 2

    def at(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H_FIG / 2 + 2 + (pts[i][1] - cy) * scale)

    # NO2 and SO3H are written condensed, as a textbook does: their oxygens are
    # not drawn and one label stands for the group.
    hidden: set[int] = set()
    condensed: dict[int, tuple[str, str]] = {}
    for a in m.GetAtoms():
        nh2 = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "N" and n.GetDegree() == 1]
        if a.GetSymbol() == "N" and a.GetDegree() == 2 and len(nh2) == 1 and not a.IsInRing():
            # a hydrazone's =N-NH2 is written NNH2, so no N-N stub sits between two labels
            condensed[a.GetIdx()] = ("NNH_2", "H_2NN")
            hidden |= set(nh2)
            continue
        oxy = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "O"]
        if a.GetDegree() != len(oxy) + 1:
            continue  # only a group hanging off something else is condensed
        if (a.GetSymbol() == "N" and a.GetFormalCharge() == 1 and len(oxy) == 2 and not a.IsInRing()
                and any(m.GetBondBetweenAtoms(a.GetIdx(), o).GetBondTypeAsDouble() == 2 for o in oxy)):
            # a neutral nitro only: a nitronate (C=N, both O charged) is drawn atom by atom
            condensed[a.GetIdx()] = ("NO_2", "O_2N")
            hidden |= set(oxy)
        elif a.GetSymbol() == "S" and len(oxy) == 3 and not a.IsInRing():
            condensed[a.GetIdx()] = ("SO_3H", "HO_3S")
            hidden |= set(oxy)

    labelled = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() != "C"}
    bonds = []
    for b in m.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        if i in hidden or j in hidden:
            continue
        (x1, y1), (x2, y2) = at(i), at(j)
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        ux, uy = dx / length, dy / length
        if i in labelled:
            x1, y1 = x1 + ux * 6, y1 + uy * 6
        if j in labelled:
            x2, y2 = x2 - ux * 6, y2 - uy * 6
        order = int(b.GetBondTypeAsDouble())
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        if order > 1:
            bond["order"] = order
        bonds.append(bond)

    def gap_angle(i: int) -> float:
        x, y = at(i)
        angles = sorted(math.atan2(ny - y, nx - x) for nx, ny in (at(n.GetIdx()) for n in m.GetAtomWithIdx(i).GetNeighbors()))
        if not angles:
            return -math.pi / 2
        if len(angles) == 1:
            return angles[0] + math.pi
        gaps = [((angles[(k + 1) % len(angles)] - angles[k]) % (2 * math.pi) or 2 * math.pi, angles[k]) for k in range(len(angles))]
        width, start = max(gaps)
        return start + width / 2

    def out(i: int, dist: float, theta: float) -> tuple[float, float]:
        x, y = at(i)
        return (x + math.cos(theta) * dist, y + math.sin(theta) * dist)

    labels = []
    for a in m.GetAtoms():
        i = a.GetIdx()
        sym = a.GetSymbol()
        if i in hidden:
            continue
        if i in condensed:
            x, y = at(i)
            nb = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() not in hidden][0]
            dx = x - at(nb)[0]
            right, left = condensed[i]
            if dx > 3:
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": right, "size": 13, "anchor": "start"})
            elif dx < -3:
                labels.append({"x": r1(x + 4.5), "y": r1(y + 5), "t": left, "size": 13, "anchor": "end"})
            elif right == "NNH_2":
                # the bond must meet the first N, not the middle of the text
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": right, "size": 13, "anchor": "start"})
            else:
                labels.append({"x": r1(x), "y": r1(y + 5), "t": right, "size": 13})
            continue
        theta = gap_angle(i)
        if i in labelled:
            x, y = at(i)
            hs = a.GetTotalNumHs()
            t = sym + ("H" if hs else "") + (f"_{hs}" if hs > 1 else "")
            labels.append({"x": r1(x), "y": r1(y + 5), "t": t, "size": 13})
        mark = "+" if a.GetFormalCharge() > 0 else MINUS if a.GetFormalCharge() < 0 else None
        if mark is not None:
            if sym == "C":
                x, y = out(i, 8, theta)
            else:
                x, y = at(i)
                x += 9 if len(labels[-1]["t"]) == 1 else 13
                y -= 6
            labels.append({"x": r1(x), "y": r1(y + 4.5), "t": mark, "size": 13})
    rings = []
    for i in marks:
        x, y = at(i)
        rings.append({"x": r1(x), "y": r1(y), "r": 7})
    for i in h_on or []:
        th = gap_angle(i)
        # Two groups on an sp3 ring carbon: the H goes on the other side of the gap from the E.
        x1, y1 = out(i, 3, th + 0.9)
        x2, y2 = out(i, 10, th + 0.9)
        hx, hy = out(i, 15, th + 0.9)
        bonds.append({"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)})
        labels.append({"x": r1(hx), "y": r1(hy + 4), "t": "H", "size": 11})

    fig: dict = {"bonds": bonds}
    if labels:
        fig["labels"] = labels
    if rings:
        fig["rings"] = rings
    check_bounds(fig, smi)
    return fig


# ---------------------------------------------------------------------------
# Entries
# ---------------------------------------------------------------------------

POOLS: dict[str, list[dict]] = {}
VISUALS: dict[str, dict] = {}
TILES: dict[str, dict] = {}
SORT_FIGURES: dict[str, dict] = {}
IDS: set[str] = set()
CORRECT_INDEX: list[int] = []
CONVENTIONS: dict[str, str] = {}

CAPS = {"prompt": 90, "brief": 110, "option": 48, "why": 320}
CARD_CAP = 34


def lint_copy(where: str, text: str, cap: int | None = None) -> None:
    if cap is not None and len(text) > cap:
        fail(f"{where}: {len(text)} characters, over {cap}: {text}")
    if "?" in text:
        fail(f"{where}: has a question mark")
    if EM_DASH in text:
        fail(f"{where}: has an em dash")
    if text.strip() == "":
        fail(f"{where}: empty")
    for banned in ("you should have", "obviously", "of course", "try again", "you failed", "as you know", "review the chapter"):
        if banned in text.lower():
            fail(f"{where}: banned phrase '{banned}'")


def lint_arith(where: str, text: str) -> None:
    if re.search(r"[0-9]\s*[+*/=]\s*[0-9]", text) or re.search(r"\b(calculate|compute|how many moles)\b", text, re.I):
        fail(f"{where}: reads as arithmetic, which the easy MCQ rule bans in a prompt or brief")


def named(smi: str, name: str, caption: str | None = None, check: bool = True, **kw) -> dict:
    if check:
        check_name(smi, name, caption or name)
    return {"figure": figure(smi, **kw), "name": caption or name}


def structure(smi: str, name: str, caption: str | None = None, check: bool = True, **kw) -> dict:
    return {"kind": "structure", **named(smi, name, caption, check, **kw)}


def pair(a: dict, b: dict) -> dict:
    return {"kind": "pair", "a": a, "b": b}


def prov(what: str, section: str, convention: str | None = None) -> str:
    tail = f" Rests on an authored convention: {convention}." if convention else ""
    return f"{SCRIPT}: {what}. {os16(section)}.{tail}"


def mcq(node: str, id: str, prompt: str, options: list[tuple[str, str, str]], derived: str | None,
        correct: str, explanation: str, provenance: str, visual: dict, tiles: dict | None = None,
        brief: str | None = None, level: int = 1, concepts: tuple[str, ...] = ("ewg_edg_rubric",),
        convention: str | None = None, levels: list[int] | None = None) -> None:
    """`levels` overrides `level` for an item that plays on more than one rung (audit 23 Oct, top-25 #17)."""
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_arith(f"{id} prompt", prompt)
    if brief is not None:
        lint_copy(f"{id} brief", brief, CAPS["brief"])
        lint_arith(f"{id} brief", brief)
    for o, t, w in options:
        lint_copy(f"{id} option {o}", t, CAPS["option"])
        lint_copy(f"{id} why {o}", w, CAPS["why"])
    lint_copy(f"{id} explanation", explanation)
    if not 3 <= len(options) <= 4:
        fail(f"{id}: {len(options)} options")
    # Specs are written right answer first; rotate by a stable hash of the id so
    # the key lands in every slot across the unit, the same order on every run.
    turn = sum(map(ord, id)) % len(options)
    options = options[turn:] + options[:turn]
    if derived is None:
        fail(f"{id}: the script could not derive an answer")
    elif derived != correct:
        fail(f"{id}: authored answer {correct}, derived answer {derived}")
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u4-"):
        fail(f"{id}: ids start u4-")
    IDS.add(id)
    ids = [o for o, _, _ in options]
    if len(set(ids)) != len(ids):
        fail(f"{id}: two options share an id")
    if correct in ids:
        CORRECT_INDEX.append(ids.index(correct))
    beat = {"kind": "mcq", "id": id, "node": node, "conceptIds": list(concepts), "levels": levels or [level], "prompt": prompt}
    if brief is not None:
        beat["brief"] = brief
    beat["correctOptionId"] = correct
    beat["options"] = [{"id": o, "text": t, "why": w} for o, t, w in options]
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "mcq", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    VISUALS[id] = visual
    if tiles is not None:
        if set(tiles) != set(ids):
            fail(f"{id}: tiles {sorted(tiles)} do not match options")
        TILES[id] = tiles
    if convention:
        CONVENTIONS[id] = convention


def ladder(node: str, id: str, cards: list[tuple[str, str, str, str, str]], key, prompt: str, brief: str,
           criterion: str, track: tuple[str, str], problem_prompt: str, solution: tuple[str, str, str],
           distractors: list[tuple[str, list[str], str, tuple[str, str, str]]], explanation: str,
           provenance: str, concepts: tuple[str, ...], topic: str, difficulty: int = 1100) -> None:
    """
    One sort ladder. cards: (card id, label, SMILES, OPSIN name, why), authored
    first-to-last. `key(smiles)` gives each card's derived rank value; the
    authored order must be strictly increasing in it, else the run is refused.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    ranks = [key(c[2]) for c in cards]
    if ranks != sorted(ranks) or len(set(ranks)) != len(ranks):
        fail(f"{id}: ladder order is not derivable: {list(zip([c[0] for c in cards], ranks))}")
    order = [c[0] for c in cards]
    for did, dorder, _, _ in distractors:
        if sorted(dorder) != sorted(order):
            fail(f"{id}: distractor {did} is not a permutation")
        if dorder == order:
            fail(f"{id}: distractor {did} is the right answer")
    for cid, label, _, _, why in cards:
        lint_copy(f"{id} card {cid}", label, CARD_CAP)
        lint_copy(f"{id} why {cid}", why, CAPS["why"])
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for part in solution:
        lint_copy(f"{id} solution", part)
    for did, _, _, e in distractors:
        for part in e:
            lint_copy(f"{id} distractor {did}", part)
    POOLS.setdefault(node, []).append({
        "__ladder__": True,
        "id": id,
        "node": node,
        "problemId": "u4-pool-" + id,
        "topic": topic,
        "difficulty": difficulty,
        "problemPrompt": problem_prompt,
        "criterionText": track[0].lower(),
        "items": [{"id": c[0], "text": c[1]} for c in cards],
        "order": order,
        "solution": {"whatHappened": solution[0], "why": solution[1], "lookAt": solution[2]},
        "distractors": [
            {"id": did, "cause": cause, "order": dorder, "explanation": {"whatHappened": e[0], "why": e[1], "lookAt": e[2]}}
            for did, dorder, cause, e in distractors
        ],
        "beat": {
            "conceptIds": list(concepts),
            "prompt": prompt,
            "brief": brief,
            "criterion": criterion,
            "direction": "descending",
            "notes": {c[0]: c[4] for c in cards},
        },
        "trackEnds": {"first": track[0], "last": track[1]},
        "meanings": [
            {"id": did, "cause": "order_fully_reversed" if cause == "ordering_is_reversed" else "order_adjacent_pair_swapped"}
            for did, _, cause, _ in distractors
        ],
        "explanation": explanation,
        "provenance": provenance,
    })
    SORT_FIGURES[id] = {c[0]: named(c[2], c[3], c[1]) for c in cards}


def match(node: str, id: str, prompt: str, brief: str, pairs: list[tuple[str, str, str, str, str | None]],
          explanation: str, provenance: str, concepts: tuple[str, ...], levels: list[int] | None = None) -> None:
    """
    One match board. pairs: (pair id, left card, right card, why, derived
    right card). The authored right card must equal the derived one.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    rights = [p[2] for p in pairs]
    if len(set(rights)) != len(rights):
        fail(f"{id}: two pairs share a right hand card, so the board has two answers")
    for pid, left, right, why, derived in pairs:
        lint_copy(f"{id} left {pid}", left, CARD_CAP)
        lint_copy(f"{id} right {pid}", right, CARD_CAP)
        lint_copy(f"{id} why {pid}", why, CAPS["why"])
        if derived is None or derived != right:
            fail(f"{id}: pair {pid} authored '{right}', derived '{derived}'")
    beat = {
        "kind": "match",
        "id": id,
        "node": node,
        "conceptIds": list(concepts),
        "levels": levels or [1, 2],
        "presentation": "columns",
        "prompt": prompt,
        "brief": brief,
        "pairs": [{"id": pid, "left": left, "right": right, "why": why} for pid, left, right, why, _ in pairs],
    }
    POOLS.setdefault(node, []).append({"__match__": True, "beat": beat, "explanation": explanation, "provenance": provenance})


def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str,
         why: str, look_at: str, explanation: str, provenance: str,
         misses: list[tuple[str, str, str, str]], start: str | None = None,
         concepts: tuple[str, ...] = ("ewg_edg_rubric",)) -> None:
    """
    One "Draw it" entry (beats/draw), in Unit 1's and Unit 2's shape. `answer`
    is the SMILES the model derived; it is graded on the standard InChI RDKit
    writes here, stereo off. misses: (id, SMILES, name, coach line), each a
    structure the same model says a student is likely to draw instead.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    check_name(smi, answer_name, id)
    key = inchi_of(smi)
    out_misses = []
    for mid, msmi, mname, says in misses:
        lint_copy(f"{id} miss {mid}", says, CAPS["why"])
        mi = inchi_of(canon(msmi))
        if mi == key:
            fail(f"{id}: miss {mid} grades as the answer")
        out_misses.append({"id": mid, "inchi": mi, "smiles": canon(msmi), "name": mname, "says": says})
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [3],
        "prompt": prompt, "brief": brief, "visual": visual,
    }
    if start is not None:
        if inchi_of(canon(start)) in {key, *(m["inchi"] for m in out_misses)}:
            fail(f"{id}: the start already grades as the answer or a named miss")
        beat["start"] = canon(start)
    beat.update({
        "answer": {"smiles": smi, "inchi": key, "name": answer_name, "figure": figure(smi)},
        "stereo": False, "why": why, "lookAt": look_at,
    })
    if out_misses:
        beat["misses"] = out_misses
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )


def key_in(options: dict[str, str], wanted: list[str]) -> str | None:
    """The one option whose structure is in the derived set; None if zero or two match."""
    want = {canon(s) for s in wanted}
    hits = [o for o, smi in options.items() if canon(smi) in want]
    return hits[0] if len(hits) == 1 else None


def key_out(options: dict[str, str], wanted: list[str]) -> str | None:
    """The one option whose structure is NOT in the derived set."""
    want = {canon(s) for s in wanted}
    hits = [o for o, smi in options.items() if canon(smi) not in want]
    return hits[0] if len(hits) == 1 else None


def key_eq(options: dict[str, str], target: str | None) -> str | None:
    if target is None:
        return None
    return key_in(options, [target])


def tiles_of(options: dict[str, tuple[str, str]]) -> dict:
    """options: id -> (SMILES, OPSIN name). Every tile is drawn and its name checked."""
    return {o: named(smi, name) for o, (smi, name) in options.items()}

def opsin_smiles(name: str) -> str:
    """The structure OPSIN reads from a name, used to build an option FROM its name."""
    if COLLECT:
        WANTED.append(name)
        return "CC"
    if name not in _OPSIN:
        got = run_opsin([name])[0]
        if not got:
            raise ValueError(f"OPSIN could not read {name}")
        _OPSIN[name] = canon(got)
    return _OPSIN[name]


_OPSIN: dict[str, str] = {}
# A first pass collects every name opsin_smiles is asked for, so OPSIN (a Java
# start each call) runs once for all of them before the real pass.
COLLECT = False
WANTED: list[str] = []


def prefetch_opsin() -> None:
    todo = [n for n in dict.fromkeys(WANTED) if n not in _OPSIN]
    if not todo:
        return
    for n, got in zip(todo, run_opsin(todo)):
        if not got:
            raise ValueError(f"OPSIN could not read {n}")
        _OPSIN[n] = canon(got)

# ---------------------------------------------------------------------------
# The Unit 4 model: ring relations, acceptors, graph edits, a resonance walk
# ---------------------------------------------------------------------------

from rdkit.Chem import rdPartialCharges

HALOGENS = {"F", "Cl", "Br", "I"}
REL = {0: "ipso", 1: "ortho", 2: "meta", 3: "para"}


def ring_of(m: Chem.Mol) -> tuple[int, ...]:
    """The one benzene ring, in cyclic order (RDKit's AtomRings order)."""
    rings = [r for r in m.GetRingInfo().AtomRings() if len(r) == 6]
    if len(rings) != 1:
        raise ValueError(f"expected one six-membered ring in {Chem.MolToSmiles(m)}")
    return rings[0]


def relation(m: Chem.Mol, a: int, b: int) -> str:
    """ortho, meta or para, from RDKit's ring path length."""
    return REL[int(Chem.GetDistanceMatrix(m)[a][b])]


def ring_halogens(smi: str) -> list[tuple[int, int]]:
    """(ring carbon, halogen) for every halogen on the ring."""
    m = mol(smi)
    ring = set(ring_of(m))
    return [(c, n.GetIdx()) for c in ring for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() in HALOGENS]


def is_acceptor(m: Chem.Mol, x: int) -> bool:
    """
    Rule 1. A group can take the ring's negative charge only if its first
    atom X has a multiple bond to O or N (NO2, CN, CHO, COR, SO2R). CF3 and
    the halogens pull by induction only and are not acceptors here.
    """
    a = m.GetAtomWithIdx(x)
    return any(b.GetBondTypeAsDouble() >= 2 and b.GetOtherAtom(a).GetSymbol() in ("O", "N") for b in a.GetBonds())


def acceptor_carbons(m: Chem.Mol) -> list[int]:
    """Ring carbons that carry an acceptor group."""
    ring = set(ring_of(m))
    return [c for c in ring for n in m.GetAtomWithIdx(c).GetNeighbors()
            if n.GetIdx() not in ring and is_acceptor(m, n.GetIdx())]


def op_acceptors(smi: str, c: int) -> int:
    """How many acceptors sit ortho or para to ring carbon c."""
    m = mol(smi)
    return sum(1 for a in acceptor_carbons(m) if relation(m, c, a) in ("ortho", "para"))


def ipso_charge(smi: str, c: int) -> float:
    """Gasteiger partial charge on ring carbon c: the computed proxy for how electron poor it is."""
    m = mol(smi)
    rdPartialCharges.ComputeGasteigerCharges(m)
    return m.GetAtomWithIdx(c).GetDoubleProp("_GasteigerCharge")


def fixed(m: Chem.Mol) -> Chem.RWMol:
    """An editable copy whose H counts are pinned, so bond edits never move a hydrogen."""
    rw = Chem.RWMol(m)
    for a in rw.GetAtoms():
        n = a.GetTotalNumHs()
        a.SetNoImplicit(True)
        a.SetNumExplicitHs(n)
    return rw


def add_group(rw: Chem.RWMol, at: int, frag: str) -> int:
    """Bond fragment `frag` (its first atom is the attaching one, written in brackets) to atom `at`."""
    f = fixed(mol(frag))
    f.GetAtomWithIdx(0).SetNumRadicalElectrons(0)
    base = rw.GetNumAtoms()
    for a in f.GetAtoms():
        rw.AddAtom(a)
    for b in f.GetBonds():
        rw.AddBond(base + b.GetBeginAtomIdx(), base + b.GetEndAtomIdx(), b.GetBondType())
    rw.AddBond(at, base, Chem.BondType.SINGLE)
    return base


def finish(rw: Chem.RWMol) -> str:
    out = rw.GetMol()
    for a in out.GetAtoms():
        a.SetNumRadicalElectrons(0)
    Chem.SanitizeMol(out)
    return Chem.MolToSmiles(out)


def set_h(rw: Chem.RWMol, i: int, delta: int) -> None:
    a = rw.GetAtomWithIdx(i)
    a.SetNumExplicitHs(a.GetNumExplicitHs() + delta)


def substitute(smi: str, c: int, x: int, nu: str) -> str:
    """Nu onto ring carbon c, halogen x off: the ipso product."""
    rw = fixed(mol(smi))
    add_group(rw, c, nu)
    rw.RemoveAtom(x)
    return finish(rw)


def cine(smi: str, c: int, x: int, j: int, nu: str) -> str:
    """Nu onto the ortho carbon j (which loses its H); c gains an H; halogen x off."""
    rw = fixed(mol(smi))
    add_group(rw, j, nu)
    set_h(rw, j, -1)
    set_h(rw, c, +1)
    rw.RemoveAtom(x)
    return finish(rw)


# Rule 2, SNAr: a ring halogen with at least one acceptor ortho or para is
# replaced at its own carbon. Where two halogens qualify, the one with more
# o/p acceptors goes first, and a tie goes to the more electron poor carbon
# (Gasteiger), which is the computed stand-in for the taught F > Cl > Br > I.

def snar_sites(smi: str) -> list[tuple[int, int]]:
    return [(c, x) for c, x in ring_halogens(smi) if op_acceptors(smi, c) > 0]


def snar_first(smi: str) -> tuple[int, int] | None:
    sites = snar_sites(smi)
    if not sites:
        return None
    return max(sites, key=lambda s: (op_acceptors(smi, s[0]), ipso_charge(smi, s[0])))


def snar(smi: str, nu: str) -> list[str]:
    """The one SNAr product with one equivalent of Nu, or [] when no halogen is activated."""
    site = snar_first(smi)
    return [] if site is None else [substitute(smi, site[0], site[1], nu)]


# Rule 3, benzyne: with no activated halogen, a very strong base removes an
# H ortho to the halogen and the halide leaves, giving an aryne between the
# two carbons. The nucleophile adds to either end of it. Every ortho C-H
# gives its own aryne; ratios are NOT modelled, only which products form.

def ortho_h(smi: str, c: int) -> list[int]:
    m = mol(smi)
    ring = set(ring_of(m))
    return [n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetIdx() in ring and n.GetTotalNumHs() > 0]


def benzyne_products(smi: str, nu: str) -> list[str]:
    out: set[str] = set()
    for c, x in ring_halogens(smi):
        for j in ortho_h(smi, c):
            out.add(canon(substitute(smi, c, x, nu)))
            out.add(canon(cine(smi, c, x, j, nu)))
    return sorted(out)


def aryne(smi: str, c: int, x: int, j: int) -> str:
    """The aryne between c and j, its ring written out bond by bond around the cycle."""
    m = mol(smi)
    ring = list(ring_of(m))
    rw = fixed(m)
    Chem.Kekulize(rw, clearAromaticFlags=True)
    k = ring.index(c)
    cyc = ring[k:] + ring[:k]
    if cyc[1] != j:
        cyc = [cyc[0]] + cyc[1:][::-1]
    orders = [Chem.BondType.TRIPLE, Chem.BondType.SINGLE, Chem.BondType.DOUBLE, Chem.BondType.SINGLE, Chem.BondType.DOUBLE, Chem.BondType.SINGLE]
    for n in range(6):
        rw.GetBondBetweenAtoms(cyc[n], cyc[(n + 1) % 6]).SetBondType(orders[n])
    set_h(rw, j, -1)
    rw.RemoveAtom(x)
    return finish(rw)


def outcome(smi: str, reagent: str) -> list[str]:
    """What the unit teaches happens: SNAr when a halogen is activated, else benzyne with NH2- or hot OH-, else nothing."""
    nu = {"NaOCH3": "[O]C", "NaOH": "[OH]", "NaNH2": "[NH2]"}[reagent]
    if snar_sites(smi):
        return snar(smi, nu)
    if reagent == "NaOCH3":
        return []
    return benzyne_products(smi, nu)


# Rule 4, the Meisenheimer complex, walked. Nu bonds to the attacked carbon,
# which goes sp3; the ring pi bond it had becomes a lone pair (the minus) on
# its neighbour. Each step moves that pair across one more pi bond:
# A(-)-B=C becomes A=B-C(-). C may be a ring carbon or the O or N of a group.
# Every form is sanitised by RDKit and kept once by canonical SMILES.

KEKULE_FLAGS = Chem.SanitizeFlags.SANITIZE_ALL ^ Chem.SanitizeFlags.SANITIZE_SETAROMATICITY


def meisenheimer(smi: str, c: int, nu: str, x: int | None = None) -> Chem.Mol:
    m = mol(smi)
    rw = fixed(m)
    Chem.Kekulize(rw, clearAromaticFlags=True)
    ring = set(ring_of(m))
    add_group(rw, c, nu)
    j = [b.GetOtherAtomIdx(c) for b in rw.GetAtomWithIdx(c).GetBonds()
         if b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtomIdx(c) in ring][0]
    rw.GetBondBetweenAtoms(c, j).SetBondType(Chem.BondType.SINGLE)
    rw.GetAtomWithIdx(j).SetFormalCharge(-1)
    out = rw.GetMol()
    for a in out.GetAtoms():
        a.SetNumRadicalElectrons(0)
    Chem.SanitizeMol(out)
    out.SetIntProp("moving", j)
    return out


def anion_forms(start: Chem.Mol, kekule: bool = False) -> list[tuple[str, int, Chem.Mol]]:
    """
    Every form the walk reaches: (canonical SMILES, index of the atom holding the moving pair, mol).
    `kekule` keeps RDKit from re-perceiving a fully sp2 ring (a phenoxide form) as aromatic, which
    would turn its single and double bonds into aromatic ones and stop the walk. Off by default.
    """
    seen: dict[str, tuple[str, int, Chem.Mol]] = {}
    queue = [(start, start.GetIntProp("moving"))]
    while queue:
        cur, a = queue.pop(0)
        key = Chem.MolToSmiles(cur)
        if key in seen:
            continue
        seen[key] = (key, a, cur)
        if cur.GetAtomWithIdx(a).GetSymbol() != "C":
            continue
        for bond_ab in cur.GetAtomWithIdx(a).GetBonds():
            if bond_ab.GetBondType() != Chem.BondType.SINGLE:
                continue
            b = bond_ab.GetOtherAtomIdx(a)
            for bond_bc in cur.GetAtomWithIdx(b).GetBonds():
                c2 = bond_bc.GetOtherAtomIdx(b)
                if c2 == a or bond_bc.GetBondTypeAsDouble() < 2:
                    continue
                rw = Chem.RWMol(cur)
                rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.DOUBLE)
                down = Chem.BondType.DOUBLE if bond_bc.GetBondType() == Chem.BondType.TRIPLE else Chem.BondType.SINGLE
                rw.GetBondBetweenAtoms(b, c2).SetBondType(down)
                rw.GetAtomWithIdx(a).SetFormalCharge(rw.GetAtomWithIdx(a).GetFormalCharge() + 1)
                rw.GetAtomWithIdx(c2).SetFormalCharge(rw.GetAtomWithIdx(c2).GetFormalCharge() - 1)
                nxt = rw.GetMol()
                try:
                    Chem.SanitizeMol(nxt, KEKULE_FLAGS if kekule else Chem.SanitizeFlags.SANITIZE_ALL)
                except Exception:
                    continue
                queue.append((nxt, c2))
    return list(seen.values())


def charge_sites(smi: str, c: int, nu: str) -> dict:
    """Where the moving minus lands: ring relations to c, and which acceptor groups take it."""
    forms = anion_forms(meisenheimer(smi, c, nu))
    m = mol(smi)
    ring_rel = set()
    groups = set()
    for _, a, f in forms:
        atom = f.GetAtomWithIdx(a)
        if atom.GetSymbol() == "C" and a < m.GetNumAtoms() and a in set(ring_of(m)):
            ring_rel.add(relation(m, c, a))
        else:
            groups.add(atom.GetNeighbors()[0].GetIdx())
    return {"forms": forms, "ring": ring_rel, "groups": groups}


def label_relation(smi: str) -> str:
    """For a labelled aniline or phenol: where the 14C sits relative to the carbon bearing N or O."""
    m = mol(smi)
    ring = set(ring_of(m))
    lab = [a.GetIdx() for a in m.GetAtoms() if a.GetIsotope() == 14][0]
    het = [c for c in ring for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() in ("N", "O")][0]
    return relation(m, het, lab)


def labelled_atom(smi: str) -> int:
    return [a.GetIdx() for a in mol(smi).GetAtoms() if a.GetIsotope() == 14][0]


def site(smi: str) -> tuple[int, int]:
    """The single ring halogen of a monohalide."""
    hs = ring_halogens(smi)
    if len(hs) != 1:
        raise ValueError(f"{smi}: {len(hs)} ring halogens")
    return hs[0]


def key_set(options: dict[str, list[str]], derived: list[str]) -> str | None:
    """The one option whose product set equals the derived set."""
    want = {canon(s) for s in derived}
    hits = [o for o, smis in options.items() if {canon(s) for s in smis} == want]
    return hits[0] if len(hits) == 1 else None


def key_word(options: dict[str, object], value: object) -> str | None:
    hits = [o for o, v in options.items() if v == value]
    return hits[0] if len(hits) == 1 else None


C4 = {
    "cb": ("Clc1ccccc1", "chlorobenzene"),
    "pcnb": ("Clc1ccc([N+](=O)[O-])cc1", "1-chloro-4-nitrobenzene"),
    "ocnb": ("Clc1ccccc1[N+](=O)[O-]", "1-chloro-2-nitrobenzene"),
    "mcnb": ("Clc1cccc([N+](=O)[O-])c1", "1-chloro-3-nitrobenzene"),
    "cdnb": ("Clc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "1-chloro-2,4-dinitrobenzene"),
    "ctnb": ("Clc1c([N+](=O)[O-])cc([N+](=O)[O-])cc1[N+](=O)[O-]", "2-chloro-1,3,5-trinitrobenzene"),
    "fdnb": ("Fc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "1-fluoro-2,4-dinitrobenzene"),
    "bdnb": ("Brc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "1-bromo-2,4-dinitrobenzene"),
    "idnb": ("Ic1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "1-iodo-2,4-dinitrobenzene"),
    "pfnb": ("Fc1ccc([N+](=O)[O-])cc1", "1-fluoro-4-nitrobenzene"),
    "pinb": ("Ic1ccc([N+](=O)[O-])cc1", "1-iodo-4-nitrobenzene"),
    "dcnb": ("Clc1ccc([N+](=O)[O-])cc1Cl", "1,2-dichloro-4-nitrobenzene"),
    "cfdnb": ("Clc1cc(F)c([N+](=O)[O-])cc1[N+](=O)[O-]", "1-chloro-5-fluoro-2,4-dinitrobenzene"),
    "bfnb": ("Brc1ccc(F)cc1[N+](=O)[O-]", "1-bromo-4-fluoro-2-nitrobenzene"),
    "pccn": ("N#Cc1ccc(Cl)cc1", "4-chlorobenzonitrile"),
    "pca": ("COc1ccc(Cl)cc1", "1-chloro-4-methoxybenzene"),
    "pct": ("Cc1ccc(Cl)cc1", "1-chloro-4-methylbenzene"),
    "oct": ("Cc1ccccc1Cl", "1-chloro-2-methylbenzene"),
    "mct": ("Cc1cccc(Cl)c1", "1-chloro-3-methylbenzene"),
    "pbt": ("Cc1ccc(Br)cc1", "1-bromo-4-methylbenzene"),
    "obt": ("Cc1ccccc1Br", "1-bromo-2-methylbenzene"),
    "bxyl": ("Cc1cccc(C)c1Br", "2-bromo-1,3-dimethylbenzene"),
    "pcan": ("Nc1ccc(Cl)cc1", "4-chloroaniline"),
}


def S4(key: str) -> str:
    return C4[key][0]


def N4(key: str) -> str:
    return C4[key][1]


def nm(smi: str, name: str, caption: str | None = None, **kw) -> dict:
    """A drawn, OPSIN-checked tile."""
    return named(canon(smi), name, caption, **kw)


def SET(sets: dict[str, list[str]], names: dict[str, str]) -> dict:
    """One card per answer that is a set of products: both molecules on one card, or the single one."""
    drawn = {k: [nm(s, names[s]) for s in smis] for k, smis in sets.items()}
    return {k: cards[0] if len(cards) == 1 else oc.together(*cards) for k, cards in drawn.items()}


def reagent(smi: str, caption: str) -> dict:
    """
    A reagent-only stem for a "pick one of these" item whose options are all
    drawn: the reagent ion, never a candidate, so the picture above the
    question is not the answer (audit 23 Oct, top-25 #16).
    """
    return structure(smi, "", caption, check=False)


# The six lessons built 30 Nov from documentation/unit-plans/UNIT-4-PLAN.md.
ACT = "u4-activation"
REG = "u4-bz-regio"
ROUTE = "u4-route"
PRED = "u4-predict"
SYN = "u4-synthesis"
MECH = "u4-mechanism"
# Items no student sees. Each waits for a cited source or for the quiz that will play it; see HELD below.
HELD_NODE = "u4-exam"

SNAR_CONCEPTS = ("ewg_edg_rubric", "resonance_delocalisation")
MEIS_CONCEPTS = ("resonance_delocalisation", "carbanion_stability")
BZ_CONCEPTS = ("carbanion_stability",)
OS_SNAR = "16.6"
OS_BZ = "16.7"


# ---------------------------------------------------------------------------
# u4-snar: addition-elimination
# ---------------------------------------------------------------------------

def node_snar() -> None:
    node = "u4-snar"
    sec = OS_SNAR
    cdnb = S4("cdnb")
    opts = {"sub": "COc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]",
            "h": "COc1c([N+](=O)[O-])ccc(Cl)c1[N+](=O)[O-]",
            "nitro": "COc1ccc(Cl)c([N+](=O)[O-])c1"}
    mcq(node, "u4-snar-meet", "Methoxide from NaOCH₃ swaps out one group on 1-chloro-2,4-dinitrobenzene.",
        [("sub", "OCH₃ in place of Cl", "Methoxide adds to the carbon holding Cl, the ring briefly loses aromaticity, then chloride leaves. Cl is the group swapped out."),
         ("h", "OCH₃ in place of a ring H", "Hydride is a terrible leaving group. The nucleophile adds at the carbon whose halide can leave, never at a C-H carbon."),
         ("nitro", "OCH₃ in place of a nitro group", "The nitro groups stay on the ring. Their job is to hold the negative charge while methoxide adds at the C-Cl carbon.")],
        key_in(opts, snar(cdnb, "[O]C")), "sub",
        "SNAr swaps the halogen for the nucleophile at the same carbon. The nitro groups ortho and para to it make the swap possible, because they hold the negative charge while the nucleophile adds.",
        prov("Rule 2: the Cl carbon has two o/p acceptors, product built by swapping Cl for OCH3", sec),
        structure(cdnb, N4("cdnb"), "1-chloro-2,4-dinitrobenzene + NaOCH₃"),
        tiles={"sub": nm(opts["sub"], "1-methoxy-2,4-dinitrobenzene"),
               "h": nm(opts["h"], "1-chloro-3-methoxy-2,4-dinitrobenzene"),
               "nitro": nm(opts["nitro"], "4-chloro-1-methoxy-3-nitrobenzene")},
        level=0, concepts=SNAR_CONCEPTS)

    cands = {"para": S4("pcnb"), "meta": S4("mcnb"), "plain": S4("cb"), "methyl": S4("pct")}
    reacts = [k for k, s in cands.items() if snar_sites(s)]
    mcq(ACT, "u4-snar-which", "Of these rings, only one reacts with NaOCH₃ by SNAr.",
        [("para", "1-Chloro-4-nitrobenzene", "The nitro group is para to Cl. When methoxide adds, the negative charge can move onto the nitro oxygens."),
         ("meta", "1-Chloro-3-nitrobenzene", "Meta is the wrong place. The negative charge only ever sits o/p to the attacked carbon, never on the nitro carbon."),
         ("plain", "Chlorobenzene", "No group on the ring can take the negative charge, which makes the addition intermediate too unstable to form."),
         ("methyl", "1-Chloro-4-methylbenzene", "CH₃ gives electrons, the opposite of what an anion needs, so there is no SNAr.")],
        reacts[0] if len(reacts) == 1 else None, "para",
        "SNAr needs an electron acceptor ortho or para to the leaving group, because the adding nucleophile puts a negative charge on the ring. The acceptor gives that charge somewhere to go.",
        prov("Rule 2: count o/p acceptors at each C-Cl carbon", sec),
        structure(S4("cb"), N4("cb"), "aryl chlorides + NaOCH₃"),
        tiles={k: nm(s, n) for k, (s, n) in {"para": C4["pcnb"], "meta": C4["mcnb"], "plain": C4["cb"], "methyl": C4["pct"]}.items()},
        concepts=SNAR_CONCEPTS)

    cands = {"meta": S4("mcnb"), "ortho": S4("ocnb"), "para": S4("pcnb"), "di": S4("cdnb")}
    inert = [k for k, s in cands.items() if not snar_sites(s)]
    mcq(ACT, "u4-snar-meta-out", "Find the one ring here that hydroxide leaves alone, while the other three react by SNAr.",
        [("meta", "1-Chloro-3-nitrobenzene", "Sitting meta to Cl, the nitro group never meets the negative charge, so this one does not react."),
         ("ortho", "1-Chloro-2-nitrobenzene", "Ortho works, since the carbon holding NO₂ is one of the carbons that carries the minus charge."),
         ("para", "1-Chloro-4-nitrobenzene", "Para works too. The minus charge reaches the carbon bonded to NO₂, then spreads onto its oxygens."),
         ("di", "1-Chloro-2,4-dinitrobenzene", "It has two acceptors in the right places, so this one reacts fastest of all.")],
        inert[0] if len(inert) == 1 else None, "meta",
        "Ortho and para acceptors activate the ring. A meta one does not, because the charge never reaches its carbon.",
        prov("Rule 2: o/p acceptor count at each C-Cl carbon", sec),
        reagent("[OH-]", "NaOH"),
        tiles={k: nm(s, N4(k2)) for k, s, k2 in (("meta", cands["meta"], "mcnb"), ("ortho", cands["ortho"], "ocnb"), ("para", cands["para"], "pcnb"), ("di", cands["di"], "cdnb"))},
        concepts=SNAR_CONCEPTS)

    pfnb = S4("pfnb")
    opts = {"amine": "CN(C)c1ccc([N+](=O)[O-])cc1", "nitro": "CN(C)c1ccc(F)cc1", "none": pfnb}
    mcq(node, "u4-snar-amine", "Work out what heating 1-fluoro-4-nitrobenzene with HN(CH₃)₂ gives.",
        [("amine", "N,N-Dimethyl-4-nitroaniline", "The amine's lone pair adds at the C-F carbon while the para nitro group holds the charge. Then fluoride leaves."),
         ("nitro", "4-Fluoro-N,N-dimethylaniline", "That swaps out the nitro group, but the nitro group is the acceptor here. Fluoride is the group that leaves."),
         ("none", "No reaction", "A neutral amine is a fine nucleophile here. The para nitro group is enough activation.")],
        key_in(opts, snar(pfnb, "[N](C)C")), "amine",
        "Amines do SNAr too, so N bonds where F was, and the nitro group stays to stabilise the intermediate.",
        prov("Rule 2: C-F carbon has a para acceptor; F swapped for N(CH3)2", sec),
        structure(pfnb, N4("pfnb"), "1-fluoro-4-nitrobenzene + HN(CH₃)₂"),
        tiles={"amine": nm(opts["amine"], "N,N-dimethyl-4-nitroaniline"), "nitro": nm(opts["nitro"], "4-fluoro-N,N-dimethylaniline"),
               "none": nm(pfnb, N4("pfnb"))},
        concepts=SNAR_CONCEPTS)

    dcnb = S4("dcnb")
    opts = {"para": "COc1ccc([N+](=O)[O-])cc1Cl", "meta": "COc1cc([N+](=O)[O-])ccc1Cl", "both": "COc1ccc([N+](=O)[O-])cc1OC"}
    mcq(ACT, "u4-snar-two-cl", "1,2-Dichloro-4-nitrobenzene has two Cl, and you add one equivalent of NaOCH₃.",
        [("para", "The Cl para to NO₂ leaves", "Because that Cl is para to the nitro group, its addition intermediate can push the charge onto the nitro oxygens."),
         ("meta", "The Cl meta to NO₂ leaves", "That Cl is meta to NO₂. Attack there never puts the charge on the nitro carbon, so it is not activated."),
         ("both", "Both Cl leave", "One equivalent of methoxide covers one swap. Besides, only one Cl sits ortho or para to the acceptor.")],
        key_in(opts, snar(dcnb, "[O]C")), "para",
        "Read each halogen's relation to the acceptor. Only the Cl ortho or para to NO₂ gets swapped, because only its intermediate can push the charge onto the nitro oxygens.",
        prov("Rule 2: o/p acceptor count at each C-Cl carbon, one equivalent", sec),
        structure(dcnb, N4("dcnb"), "1,2-dichloro-4-nitrobenzene + NaOCH₃"),
        tiles={"para": nm(opts["para"], "2-chloro-1-methoxy-4-nitrobenzene"), "meta": nm(opts["meta"], "1-chloro-2-methoxy-4-nitrobenzene"),
               "both": nm(opts["both"], "1,2-dimethoxy-4-nitrobenzene")},
        level=2, concepts=SNAR_CONCEPTS)  # one honest level (plan 8g), and it plays in u4-activation now

    cands = {"cn": S4("pccn"), "ome": S4("pca"), "me": S4("pct"), "nh2": S4("pcan")}
    act = [k for k, s in cands.items() if snar_sites(s)]
    mcq(ACT, "u4-snar-acceptor", "One of these groups, put para to Cl, lets the ring react with NaOCH₃.",
        [("cn", "C≡N", "The nitrile counts as an acceptor because its C≡N can take the ring's negative charge onto nitrogen."),
         ("ome", "OCH₃", "Oxygen's lone pairs push electrons into the ring. That makes an added anion less stable, not more."),
         ("me", "CH₃", "An alkyl group gives a little electron density. It cannot hold a negative charge."),
         ("nh2", "NH₂", "Nitrogen's lone pair feeds the ring, the opposite of what SNAr needs.")],
        act[0] if len(act) == 1 else None, "cn",
        "An acceptor has a multiple bond to O or N on its first atom, so the charge can move onto that atom.",
        prov("Rule 1: acceptor test on the first atom of each para group", sec),
        structure(S4("cb"), N4("cb"), "4-X-chlorobenzene + NaOCH₃"),
        tiles={"cn": nm(cands["cn"], N4("pccn")), "ome": nm(cands["ome"], N4("pca")), "me": nm(cands["me"], N4("pct")), "nh2": nm(cands["nh2"], N4("pcan"))},
        concepts=SNAR_CONCEPTS)

    fdnb = S4("fdnb")
    opts = {"f": "CNc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "nitro": "CNc1ccc(F)c([N+](=O)[O-])c1", "none": fdnb}
    mcq(node, "u4-snar-sanger", "Predict the product of 1-fluoro-2,4-dinitrobenzene and CH₃NH₂.",
        [("f", "N-Methyl-2,4-dinitroaniline", "N adds at the C-F carbon, the two nitro groups share the charge, then fluoride leaves. The amine ends up tagged with the ring."),
         ("nitro", "The para NO₂ swapped for NHCH₃", "The nitro groups are the acceptors. The leaving group is the halogen."),
         ("none", "No reaction", "With two acceptors ortho and para to F, this is one of the most reactive SNAr substrates there is.")],
        key_in(opts, snar(fdnb, "[NH]C")), "f",
        "Two o/p nitro groups share the negative charge, so even a mild amine can swap out the fluorine.",
        prov("Rule 2: the C-F carbon has two o/p acceptors; F swapped for NHCH3", sec),
        structure(fdnb, N4("fdnb"), "1-fluoro-2,4-dinitrobenzene + CH₃NH₂"),
        tiles={"f": nm(opts["f"], "N-methyl-2,4-dinitroaniline"), "nitro": nm(opts["nitro"], "4-fluoro-N-methyl-3-nitroaniline"),
               "none": nm(fdnb, N4("fdnb"))},
        concepts=SNAR_CONCEPTS)

    pcnb = S4("pcnb")
    opts = {"ipso": "Oc1ccc([N+](=O)[O-])cc1", "cine": "Oc1cccc([N+](=O)[O-])c1", "nitro": "Oc1ccc(Cl)cc1"}
    mcq(node, "u4-snar-oh", "1-Chloro-4-nitrobenzene goes into NaOH at 130 °C, followed by H₃O⁺.",
        [("ipso", "4-Nitrophenol", "Hydroxide adds at the C-Cl carbon, the para nitro group holds the charge, chloride leaves. OH sits where Cl was."),
         ("cine", "3-Nitrophenol", "OH next door to where Cl was is the benzyne pattern. A para acceptor sends this one down the SNAr route, which puts OH on the same carbon."),
         ("nitro", "4-Chlorophenol", "That replaces the nitro group. NO₂ is the acceptor here; chloride is what leaves.")],
        key_in(opts, snar(pcnb, "[OH]")), "ipso",
        "SNAr keeps the substitution pattern, because the new group takes the halogen's carbon.",
        prov("Rule 2: Cl carbon has a para acceptor; Cl swapped for OH. Conditions as given in OpenStax 16.6", sec),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene + NaOH, then H₃O⁺"),
        tiles={"ipso": nm(opts["ipso"], "4-nitrophenol"), "cine": nm(opts["cine"], "3-nitrophenol"), "nitro": nm(opts["nitro"], "4-chlorophenol")},
        concepts=SNAR_CONCEPTS)


# ---------------------------------------------------------------------------
# u4-meisenheimer: the anion, walked
# ---------------------------------------------------------------------------

def node_meisenheimer() -> None:
    node = "u4-meisenheimer"
    sec = OS_SNAR
    pcnb = S4("pcnb")
    c, x = site(pcnb)
    info = charge_sites(pcnb, c, "[O]C")
    forms = [f for f, _, _ in info["forms"]]
    start = Chem.MolToSmiles(meisenheimer(pcnb, c, "[O]C"))
    # a wrong complex: methoxide added at the C-H carbon ortho to Cl
    j = ortho_h(pcnb, c)[0]
    wrong_ch = Chem.MolToSmiles(meisenheimer(pcnb, j, "[O]C"))
    product = snar(pcnb, "[O]C")[0]
    opts = {"right": start, "ch": wrong_ch, "prod": product}
    mcq(node, "u4-meis-meet", "Choose the intermediate formed when methoxide adds to 1-chloro-4-nitrobenzene.",
        [("right", "OCH₃ and Cl on one sp³ carbon", "Methoxide bonds to the carbon that holds Cl. For a moment that carbon has four groups, with a minus charge spread over the ring."),
         ("ch", "OCH₃ added at a C-H carbon", "Adding there would leave H to depart as hydride, which never leaves. The attack goes to the carbon with the halogen."),
         ("prod", "The finished product", "That is after chloride leaves. The intermediate comes first, with both OCH₃ and Cl still on the ring.")],
        key_in(opts, forms), "right",
        "The Meisenheimer complex has the nucleophile and the leaving group on one sp³ carbon, because methoxide adds before chloride leaves. Until then the ring carries a delocalised minus charge.",
        prov("Rule 4: OCH3 bonded to the C-Cl carbon, ring pi pair moved to its neighbour; the walk's forms", sec),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene + ⁻OCH₃"),
        tiles={"right": named(start, "", "Meisenheimer complex A", check=False),
               "ch": named(wrong_ch, "", "Meisenheimer complex B", check=False),
               "prod": nm(product, "1-methoxy-4-nitrobenzene")},
        level=0, concepts=MEIS_CONCEPTS)

    rels = info["ring"]
    # Answered by tapping the carbons (25 Dec 2026): C1 is the carbon methoxide adds to.
    minus = [("op", "C2, C4 and C6", "The pair moves across each C=C in turn, to ortho, then para, then the other ortho. Every hop skips one carbon."),
             ("meta", "C3 and C5", "Those are the meta carbons. They sit between charged ones, and the walk always jumps over them."),
             ("part", "C2 and C6", "That is part of the set. The pair hops two carbons at a time, so keep going until it comes back round to C1."),
             ("ipso", "C1, the attacked carbon", "C1 is sp³, with four bonds but no lone pair. It cannot hold the charge.")]
    at: dict[int, tuple[float, float]] = {}
    fig_sub = oc.u0.figure(pcnb, where=at)
    mcq(node, "u4-meis-sites", "Pick the carbons that can carry the minus after methoxide adds at C1.",
        minus, oc.carbon_answer(minus, oc.carbons_at(rels)), "op",
        "Like an arenium ion in reverse, the charge sits ortho and para to where the nucleophile added, so an acceptor has to be ortho or para to help.",
        prov(f"Rule 4 walk: {len(forms)} forms; ring carbons reached, by relation: {sorted(rels)}", sec),
        # The substrate, not the complex: the complex drawing shows the minus ortho, which gives the answer away.
        {"kind": "structure", "figure": oc.numbered(fig_sub, [at[i] for i in oc.ring_from(pcnb, c)]), "name": "1-chloro-4-nitrobenzene + ⁻OCH₃"},
        concepts=MEIS_CONCEPTS)

    on_o = [f for f, a, mm in info["forms"] if mm.GetAtomWithIdx(a).GetSymbol() == "O"]
    on_c = [(f, a) for f, a, mm in info["forms"] if mm.GetAtomWithIdx(a).GetSymbol() == "C"]
    para_c = [f for f, a in on_c if a < mol(pcnb).GetNumAtoms() and relation(mol(pcnb), c, a) == "para"]
    ortho_c = [f for f, a in on_c if a < mol(pcnb).GetNumAtoms() and relation(mol(pcnb), c, a) == "ortho"]
    opts = {"o": on_o[0] if on_o else "C", "para": para_c[0] if para_c else "CC", "ortho": ortho_c[0] if ortho_c else "CCC"}
    mcq(node, "u4-meis-oxygen", "Only one of these resonance forms puts the charge on a nitro oxygen.",
        [("o", "Form with C=N and two O⁻", "The pair on the para carbon pushes into the C-N bond while the N=O pair moves onto oxygen. Oxygen holds a minus well."),
         ("para", "Form with C⁻ next to NO₂", "This is a real form, and the one that leads to the oxygen form, but its charge is still on carbon."),
         ("ortho", "Form with C⁻ beside the sp³ carbon", "A real form too, but its charge sits on a ring carbon, two bonds from the carbon holding NO₂.")],
        key_eq(opts, on_o[0] if len(on_o) == 1 else None), "o",
        "The nitro group stabilises the complex by taking the charge onto oxygen, which holds a minus well. That form is the one to draw on an exam.",
        prov("Rule 4 walk: the one form whose moving pair lands on O", sec),
        structure(start, "", "Meisenheimer complex", check=False),
        tiles={"o": named(opts["o"], "", "Form 1", check=False), "para": named(opts["para"], "", "Form 2", check=False),
               "ortho": named(opts["ortho"], "", "Form 3", check=False)},
        levels=[1, 2], concepts=MEIS_CONCEPTS)

    mcnb = S4("mcnb")
    cm, _ = site(mcnb)
    meta_info = charge_sites(mcnb, cm, "[O]C")
    reaches = "no" if not meta_info["groups"] else "yes"
    mcq(ACT, "u4-meis-meta", "Follow the charge after methoxide adds at C-Cl of 1-chloro-3-nitrobenzene.",
        [("no", "No, it stays on ring carbons", "The charge visits only the carbons o/p to the attack. The nitro carbon is meta, so it never gets charged."),
         ("yes", "Yes, onto a nitro oxygen", "That needs the minus on the carbon bonded to N first. From a meta position it never gets there."),
         ("n", "Only onto the nitrogen", "N in a nitro group already has a plus and four bonds, so a pair can only end on oxygen. Here it does not even reach the group.")],
        reaches, "no",
        "A meta acceptor gives no oxygen form, so the anion is barely stabilised and the reaction does not go.",
        prov(f"Rule 4 walk on the meta isomer: ring relations reached {sorted(meta_info['ring'])}, groups reached {len(meta_info['groups'])}", sec),
        structure(mcnb, N4("mcnb"), "1-chloro-3-nitrobenzene + ⁻OCH₃"), concepts=MEIS_CONCEPTS)

    cplx = mol(start)
    sp3 = [a for a in cplx.GetAtoms() if a.IsInRing() and a.GetHybridization() == Chem.HybridizationType.SP3]
    which = None
    if len(sp3) == 1:
        nbs = {n.GetSymbol() for n in sp3[0].GetNeighbors()}
        which = "both" if {"Cl", "O"} <= nbs else "other"
    mcq(node, "u4-meis-sp3", "Point to the ring carbon of the Meisenheimer complex that is sp³.",
        [("both", "The one holding Cl and OCH₃", "It gained a fourth bond to methoxide, so it stays tetrahedral until chloride leaves."),
         ("nitro", "The one holding NO₂", "That carbon stays sp², because it still has only three atoms attached. Its p orbital stays in the π system that carries the charge."),
         ("none", "None, the ring stays flat", "One carbon must take a fourth group for the nucleophile to add. The ring is not aromatic while it holds it.")],
        "both" if which == "both" else None, "both",
        "Addition makes one sp³ carbon carrying both the nucleophile and the leaving group, so the ring is not aromatic until chloride leaves.",
        prov("RDKit hybridisation of the complex's ring atoms", sec),
        structure(start, "", "the complex from 1-chloro-4-nitrobenzene", check=False), concepts=MEIS_CONCEPTS)

    arom = "not" if not any(a.GetIsAromatic() for a in cplx.GetAtoms()) else "yes"
    mcq(node, "u4-meis-aromatic", "Decide whether the Meisenheimer complex is aromatic.",
        [("not", "No, one ring carbon is sp³", "The sp³ carbon breaks the loop of p orbitals. Losing aromaticity is the cost the acceptor has to pay back."),
         ("yes", "Yes, it keeps six pi electrons", "Six electrons are there, but they cannot circle a ring that has a tetrahedral carbon in it."),
         ("anti", "Antiaromatic", "Antiaromatic needs a full ring of p orbitals with 4n electrons. The sp³ carbon rules out both labels.")],
        arom, "not",
        "Addition costs the ring its aromaticity, which is why SNAr needs a strong acceptor to stabilise what forms.",
        prov("RDKit aromaticity perception on the complex", sec),
        structure(start, "", "the Meisenheimer complex", check=False), concepts=("resonance_delocalisation",))

    cdnb = S4("cdnb")
    cd, _ = site(cdnb)
    n_groups = len(charge_sites(cdnb, cd, "[O]C")["groups"])
    mcq(ACT, "u4-meis-dinitro", "Count the nitro groups that share the charge once methoxide adds at C-Cl here.",
        [("two", "Both nitro groups", "One is ortho, the other para to the attacked carbon. Both of those carbons carry the charge in some form."),
         ("one", "Only the para nitro group", "Ortho counts too, because the carbon next to the attacked one is the first to carry the charge."),
         ("zero", "Neither", "The charge reaches both nitro-bearing carbons, which gives each nitro group an oxygen form.")],
        {2: "two", 1: "one", 0: "zero"}.get(n_groups), "two",
        "Each o/p acceptor adds an oxygen form, so two of them spread the charge further. That is why this substrate reacts so easily.",
        prov(f"Rule 4 walk: nitro groups reached {n_groups}", sec),
        structure(cdnb, N4("cdnb"), "1-chloro-2,4-dinitrobenzene + ⁻OCH₃"), level=2, concepts=MEIS_CONCEPTS)


# ---------------------------------------------------------------------------
# u4-lg-order: F > Cl > Br > I
# ---------------------------------------------------------------------------

LG_CONVENTION = "the SNAr rate order F > Cl > Br > I (addition is rate determining); the Gasteiger charge on the C-X carbon is the computed proxy that orders it"


def node_lg_order() -> None:
    node = "u4-lg-order"
    sec = OS_SNAR
    series = {"f": "fdnb", "cl": "cdnb", "br": "bdnb", "i": "idnb"}
    charge = {k: ipso_charge(S4(v), site(S4(v))[0]) for k, v in series.items()}
    fastest = max(charge, key=charge.get)
    slowest = min(charge, key=charge.get)
    tiles = {k: nm(S4(v), N4(v)) for k, v in series.items()}
    mcq(node, "u4-lg-fastest", "Find the fastest of these in SNAr with NaOCH₃.",
        [("f", "The fluoride", "F pulls hardest on its carbon, so methoxide adds fastest there. Breaking C-F comes later, in the fast step."),
         ("cl", "The chloride", "Chlorine pulls less than fluorine. Its carbon is less electron poor, which slows the addition."),
         ("br", "The bromide", "Bromide is the better leaving group in SN2, but leaving is not the slow step here."),
         ("i", "The iodide", "Iodine pulls least, which leaves its carbon the least electron poor. This one is the slowest.")],
        fastest, "f",
        "In SNAr the slow step is addition, so the most electronegative halogen wins and the order is F > Cl > Br > I.",
        prov("Gasteiger charge on each C-X carbon: " + ", ".join(f"{k} {v:.3f}" for k, v in charge.items()), sec, LG_CONVENTION),
        structure(S4("cdnb"), N4("cdnb"), "1-X-2,4-dinitrobenzenes + NaOCH₃"), tiles=tiles,
        concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    # Stands alone (top-25 #24) and its stem is the reagent, not the keyed iodide (top-25 #16).
    mcq(node, "u4-lg-slowest", "Of these 1-X-2,4-dinitrobenzenes, one reacts slowest with NaOCH₃ by SNAr.",
        [("i", "The iodide", "Iodine is the least electronegative halogen. Its carbon is the least positive, so methoxide adds there slowest."),
         ("f", "The fluoride", "Addition is the slow step, so the fluoride, with the most electron-poor carbon, is the fastest."),
         ("cl", "The chloride", "Chlorine sits second. Only F is faster."),
         ("br", "The bromide", "Bromide is close to iodide, but bromine still pulls a little harder.")],
        slowest, "i",
        "The SNAr order runs F > Cl > Br > I, the reverse of SN2. Addition is the slow step, so the halogen that makes its carbon most electron poor reacts fastest.",
        prov("Gasteiger charge on each C-X carbon, lowest wins slowest", sec, LG_CONVENTION),
        reagent("C[O-]", "NaOCH₃"),
        tiles={k: tiles[k] for k in ("i", "f", "cl", "br")},
        concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    why = "addition" if fastest == "f" else None
    mcq(node, "u4-lg-why", "Explain why the fluoride beats the iodide in SNAr.",
        [("addition", "Addition is slow, and F makes C1 most positive", "The rate is set by the nucleophile adding. F's pull makes that carbon the most electron poor, so addition is fastest."),
         ("bond", "The C-F bond breaks most easily", "C-F is the hardest C-X bond to break. It survives because breaking it happens in the fast second step."),
         ("sn2", "Fluoride is the best leaving group", "In SN2 fluoride is the worst. SNAr runs the other way because leaving is not rate determining.")],
        why, "addition",
        "Leaving-group ability barely matters in SNAr because the slow step is addition, and F speeds that up.",
        prov("Gasteiger charge on C1 is highest for F; the reasoning is the taught one", sec, LG_CONVENTION),
        pair(nm(S4("fdnb"), N4("fdnb"), "X = F"), nm(S4("idnb"), N4("idnb"), "X = I")),
        concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    cfdnb = S4("cfdnb")
    opts = {"f": "COc1cc(Cl)c([N+](=O)[O-])cc1[N+](=O)[O-]", "cl": "COc1cc(F)c([N+](=O)[O-])cc1[N+](=O)[O-]",
            "both": "COc1cc(OC)c([N+](=O)[O-])cc1[N+](=O)[O-]"}
    mcq(node, "u4-lg-mixed", "Say which halogen leaves when this ring takes one equivalent of NaOCH₃.",
        [("f", "F leaves", "Both halogens have one ortho and one para nitro group. With activation tied, the C-F carbon adds methoxide faster."),
         ("cl", "Cl leaves", "Chloride leaves better in SN2, but here the faster addition decides. That happens at the C-F carbon."),
         ("both", "Both leave", "One equivalent of methoxide makes one swap.")],
        key_in(opts, snar(cfdnb, "[O]C")), "f",
        "Activation is equal, so the halogen order decides. F goes first because it makes its carbon the more electron poor of the two.",
        prov("Rule 2: both halogens have two o/p acceptors; tie broken by Gasteiger charge", sec, LG_CONVENTION),
        structure(cfdnb, N4("cfdnb")),
        tiles={"f": nm(opts["f"], "1-chloro-5-methoxy-2,4-dinitrobenzene"), "cl": nm(opts["cl"], "1-fluoro-5-methoxy-2,4-dinitrobenzene"),
               "both": nm(opts["both"], "1,5-dimethoxy-2,4-dinitrobenzene")},
        level=2, concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    qf = ipso_charge(S4("pfnb"), site(S4("pfnb"))[0])
    qi = ipso_charge(S4("pinb"), site(S4("pinb"))[0])
    mcq(node, "u4-lg-pair", "Compare the SNAr rates of these two with NaOCH₃, given that both have a para nitro group.",
        [("f", "1-Fluoro-4-nitrobenzene", "With the same activation, the halogen decides. F makes the attacked carbon most electron poor."),
         ("i", "1-Iodo-4-nitrobenzene", "Iodide leaves easily, but leaving is the fast step. Iodine helps the slow addition least."),
         ("same", "They react at the same rate", "The acceptor is the same, but the halogen still changes how electron poor the attacked carbon is.")],
        "f" if qf > qi else "i", "f",
        "Hold the acceptors constant and F beats I in SNAr, because F makes the attacked carbon more electron poor.",
        prov(f"Gasteiger charge on C-X: F {qf:.3f}, I {qi:.3f}", sec, LG_CONVENTION),
        pair(nm(S4("pfnb"), N4("pfnb"), "A"), nm(S4("pinb"), N4("pinb"), "B")),
        concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    # Halogens swapped (audit 23 Oct, close behind): when the activated halogen was F, "F is fastest"
    # got it right without reading activation. Now the activated one is Br and F sits meta to NO₂.
    bfnb = S4("bfnb")
    opts = {"br": "COc1ccc(F)cc1[N+](=O)[O-]", "f": "COc1ccc(Br)c([N+](=O)[O-])c1", "none": bfnb}
    mcq(node, "u4-lg-bromo-fluoro", "Decide whether Br or F leaves when 1-bromo-4-fluoro-2-nitrobenzene reacts with NaOCH₃.",
        [("br", "Br leaves", "Br is ortho to NO₂, which activates its carbon. F, meta to NO₂, gets no such help."),
         ("f", "F leaves", "F is the faster SNAr halogen only when both sit ortho or para to an acceptor. This F is meta to NO₂, so addition there gets no help."),
         ("none", "No reaction", "The C-Br carbon has an ortho nitro group, which is enough activation.")],
        key_in(opts, snar(bfnb, "[O]C")), "br",
        "Check activation before the halogen order. Br reacts here because it sits ortho to NO₂, which can take the charge. F sits meta and gets no help, even though F is usually the faster halogen.",
        prov("Rule 2: only the C-Br carbon has an o/p acceptor", sec),
        structure(bfnb, N4("bfnb")),
        tiles={"br": nm(opts["br"], "4-fluoro-1-methoxy-2-nitrobenzene"), "f": nm(opts["f"], "1-bromo-4-methoxy-2-nitrobenzene"),
               "none": nm(bfnb, N4("bfnb"))},
        concepts=("ewg_edg_rubric",))


# ---------------------------------------------------------------------------
# u4-benzyne: elimination-addition
# ---------------------------------------------------------------------------

def node_benzyne() -> None:
    node = "u4-benzyne"
    sec = OS_BZ
    cb = S4("cb")
    opts = {"aniline": "Nc1ccccc1", "ortho": "Nc1ccccc1Cl", "none": cb}
    mcq(node, "u4-bz-meet", "Name what chlorobenzene gives with NaNH₂ in NH₃(l).",
        [("aniline", "Aniline", "NH₂⁻ pulls an ortho H, chloride leaves to give benzyne, then NH₂⁻ adds. The ring picks up H to finish."),
         ("ortho", "2-Chloroaniline", "Cl does not stay, because it leaves as the aryne forms. Only one NH₂ goes on."),
         ("none", "No reaction", "No acceptor means no SNAr, but amide is a strong enough base to make benzyne.")],
        key_in(opts, outcome(cb, "NaNH2")), "aniline",
        "Without an acceptor there is no SNAr, so a very strong base goes the benzyne way. It eliminates HCl first, then the aryne adds NH₂⁻ and H.",
        prov("Rule 3: aryne from the one ortho C-H, NH2 to either end; both ends give aniline", sec),
        structure(cb, N4("cb"), "chlorobenzene + NaNH₂, NH₃"),
        tiles={"aniline": nm(opts["aniline"], "aniline"), "ortho": nm(opts["ortho"], "2-chloroaniline"), "none": nm(cb, N4("cb"))},
        level=0, concepts=BZ_CONCEPTS)

    pct = S4("pct")
    c, x = site(pct)
    hs = ortho_h(pct, c)
    arynes = {canon(aryne(pct, c, x, j)) for j in hs}
    mct = S4("mct")
    cm, xm = site(mct)
    other = sorted({canon(aryne(mct, cm, xm, j)) for j in ortho_h(mct, cm)} - arynes)
    opts = {"right": sorted(arynes)[0], "wrong": other[0], "plain": canon("c1ccc#cc1")}
    mcq(node, "u4-bz-aryne", "NaNH₂ pulls HCl out of 1-chloro-4-methylbenzene to make an aryne.",
        [("right", "Triple bond meta and para to CH₃", "The H removed is ortho to Cl, which is meta to CH₃. The new pi bond joins that carbon and the old C-Cl carbon."),
         ("wrong", "Triple bond ortho and meta to CH₃", "That aryne comes from 3-chlorotoluene. Here Cl is para to CH₃, so the triple bond must include the para carbon."),
         ("plain", "Benzyne with no CH₃", "The methyl is a bystander. Only HCl leaves.")],
        key_in(opts, list(arynes)) if len(arynes) == 1 else None, "right",
        "The aryne's two carbons are the old C-Cl carbon and the ortho carbon that lost its H, because the base takes an H next to Cl and chloride leaves from its neighbour.",
        prov(f"Rule 3: {len(arynes)} distinct aryne(s) from the ortho C-H set", sec),
        structure(pct, N4("pct"), "1-chloro-4-methylbenzene + NaNH₂"),
        tiles={"right": named(opts["right"], "2-methylcyclohexa-1,3-dien-5-yne", "aryne A"),
               "wrong": named(opts["wrong"], "1-methylcyclohexa-1,3-dien-5-yne", "aryne B"),
               "plain": named(opts["plain"], "cyclohexa-1,3-dien-5-yne", "aryne C")},
        levels=[1, 2], concepts=BZ_CONCEPTS)  # rung 1 too: the aryne is found here, before u4-bz-regio asks for the mixture (top-25 #17)

    T = {"o": "Cc1ccccc1N", "m": "Cc1cccc(N)c1", "p": "Cc1ccc(N)cc1"}
    sets = {"mp": [T["m"], T["p"]], "p": [T["p"]], "m": [T["m"]], "op": [T["o"], T["p"]]}
    mcq(REG, "u4-bz-pct", "Predict the full product set from 1-chloro-4-methylbenzene and NaNH₂ in NH₃.",
        [("mp", "3- and 4-methylaniline", "NH₂⁻ can add to either end of the aryne, at the old C-Cl carbon (para to CH₃) or the one next to it (meta)."),
         ("p", "Only 4-methylaniline", "That is what SNAr would give. Benzyne's two ends are both open to the nucleophile."),
         ("m", "Only 3-methylaniline", "This is half of the answer. Addition at the other end of the aryne puts NH₂ where Cl was, para to CH₃."),
         ("op", "2- and 4-methylaniline", "The aryne never reaches the carbon ortho to CH₃, because Cl started para to it.")],
        key_set(sets, outcome(pct, "NaNH2")), "mp",
        "Benzyne gives a mixture because the new group can land on either carbon of the triple bond.",
        prov("Rule 3: aryne between C-Cl and its ortho carbon; NH2 to either end", sec),
        structure(pct, N4("pct"), "1-chloro-4-methylbenzene + NaNH₂"),
        concepts=BZ_CONCEPTS,
        tiles=SET(sets, {T["o"]: "2-methylaniline", T["m"]: "3-methylaniline", T["p"]: "4-methylaniline"}))

    oct_ = S4("oct")
    sets = {"om": [T["o"], T["m"]], "o": [T["o"]], "mp": [T["m"], T["p"]]}
    mcq(REG, "u4-bz-oct", "Identify the anilines 1-chloro-2-methylbenzene gives with NaNH₂ in NH₃.",
        [("om", "2- and 3-methylaniline", "Only one carbon beside C-Cl has an H. The aryne spans those two carbons, with NH₂ adding to either end."),
         ("o", "Only 2-methylaniline", "That is the direct swap. The aryne's other end gives the meta product as well."),
         ("mp", "3- and 4-methylaniline", "That pattern starts from the para chloride. Here Cl is ortho to CH₃.")],
        key_set(sets, outcome(oct_, "NaNH2")), "om",
        "Only one carbon beside C-Cl has an H, so only one aryne forms. NH₂ adds to each end of it, giving 2- and 3-methylaniline.",
        prov("Rule 3: one ortho C-H (the other ortho carbon bears CH3)", sec),
        structure(oct_, N4("oct"), "1-chloro-2-methylbenzene + NaNH₂"), concepts=BZ_CONCEPTS,
        tiles=SET(sets, {T["o"]: "2-methylaniline", T["m"]: "3-methylaniline", T["p"]: "4-methylaniline"}))

    n = len(outcome(mct, "NaNH2"))
    mcq(REG, "u4-bz-mct-count", "Count the anilines that form from 1-chloro-3-methylbenzene and NaNH₂.",
        [("three", "Three", "Both carbons beside C-Cl carry an H, so two arynes form. Between them NH₂ can end up ortho, meta or para to CH₃."),
         ("two", "Two", "Two products come from one aryne. Here two different ortho C-H give two arynes."),
         ("one", "One", "One product would need the nucleophile to land only where Cl was, which is what SNAr does, whereas benzyne has two ends.")],
        {3: "three", 2: "two", 1: "one"}.get(n), "three",
        "Each of the two ortho C-H gives its own aryne with two ends. Two of those four additions put NH₂ on the old C-Cl carbon, so you get three distinct anilines.",
        prov(f"Rule 3: {len(ortho_h(mct, cm))} ortho C-H, distinct products {n}", sec),
        structure(mct, N4("mct"), "1-chloro-3-methylbenzene + NaNH₂"), level=2, concepts=BZ_CONCEPTS)

    bx = S4("bxyl")
    got = outcome(bx, "NaNH2")
    opts = {"none": [], "ipso": ["Cc1cccc(C)c1N"], "cine": ["Cc1ccc(N)c(C)c1"]}
    mcq(node, "u4-bz-no-h", "Add NaNH₂ to 2-bromo-1,3-dimethylbenzene, whose Br has a methyl on each side.",
        [("none", "No aryne forms", "Both carbons beside C-Br carry CH₃ where an H would have to be. With no ortho H to remove, elimination cannot start."),
         ("ipso", "2,6-Dimethylaniline forms", "That would need a direct swap at C-Br. With no acceptor, there is no SNAr route either."),
         ("cine", "2,4-Dimethylaniline forms", "That needs an aryne first, which needs an H next to the bromine.")],
        key_set(opts, got), "none",
        "Benzyne needs an H ortho to the halogen, because the elimination starts by removing it. Block both ortho spots and the reaction stops.",
        prov("Rule 3: ortho C-H set is empty", sec),
        structure(bx, N4("bxyl"), "2-bromo-1,3-dimethylbenzene + NaNH₂"), concepts=BZ_CONCEPTS,
        tiles={"none": nm(bx, N4("bxyl"),
               "2-bromo-1,3-dimethylbenzene, unchanged"),
               "ipso": nm(opts["ipso"][0], "2,6-dimethylaniline"),
               "cine": nm(opts["cine"][0], "2,4-dimethylaniline")})

    opts = {"none": [], "anisole": ["COc1ccccc1"], "mix": ["COc1ccccc1", "COc1ccccc1"]}
    mcq(node, "u4-bz-vs-snar", "Say what gentle warming with NaOCH₃ in methanol does to chlorobenzene.",
        [("none", "No reaction", "The ring has no acceptor for SNAr. Methoxide is also far too weak a base to pull a ring H and make benzyne."),
         ("anisole", "Anisole forms", "A direct swap needs an acceptor ortho or para to Cl, and chlorobenzene has none."),
         ("phenol", "Phenol forms", "No hydroxide or water attacks here. The ring would need activation anyway.")],
        "none" if not outcome(cb, "NaOCH3") else None, "none",
        "Plain aryl halides sit untouched under SN2-style conditions, because they need an acceptor (SNAr) or a very strong base (benzyne). Methoxide in warm methanol supplies neither.",
        prov("Rules 2 and 3: no o/p acceptor; methoxide is not counted as a benzyne base", sec,
             "methoxide under mild conditions does not make benzyne"),
        structure(cb, N4("cb"), "chlorobenzene + NaOCH₃, CH₃OH"), concepts=BZ_CONCEPTS,
        convention="methoxide under mild conditions does not make benzyne",
        tiles={"none": nm(cb, N4("cb"),
               "chlorobenzene, unchanged"),
               "anisole": nm("COc1ccccc1", "anisole"),
               "phenol": nm("Oc1ccccc1", "phenol")})


# ---------------------------------------------------------------------------
# u4-isotope: the 14C proof
# ---------------------------------------------------------------------------

ISO_CONVENTION = "the 14C label does not change which end of the aryne the nucleophile adds to (isotope effect neglected), so symmetry-equivalent ends split 50:50"


def node_isotope() -> None:
    node = "u4-isotope"
    sec = OS_BZ
    lab1 = "Cl[14c]1ccccc1"
    prods = benzyne_products(lab1, "[NH2]")
    rels = sorted({label_relation(p) for p in prods})
    word = {("ipso", "ortho"): "two", ("ipso",): "ipso"}.get(tuple(rels), "other")
    vis = structure(lab1, "", "chlorobenzene, circled C is ¹⁴C", check=False, marks=[labelled_atom(lab1)])
    mcq(node, "u4-iso-meet", "Follow the ¹⁴C of this labelled chlorobenzene through its reaction with NaNH₂.",
        [("two", "On C-NH₂ and the carbon beside it", "The aryne joins the labelled carbon to its neighbour. NH₂⁻ adds to either end, so the label lands on C-N or next to it."),
         ("ipso", "Only on the C-NH₂ carbon", "That is what a direct swap would give. The aryne has two ends, so the label can end up on either."),
         ("all", "Spread over all six carbons", "Only two carbons form the triple bond, which limits the label to two places.")],
        word, "two",
        "Half the aniline has the label on C-N and half has it next door, which is what a symmetric intermediate would give.",
        prov(f"Rule 3 with isotopes kept: label relations to C-N {rels}", sec),
        vis, level=0, concepts=BZ_CONCEPTS)

    plain = "Clc1ccccc1"
    c0, x0 = site(plain)
    m_ary = mol(aryne(plain, c0, x0, ortho_h(plain, c0)[0]))
    ranks = list(Chem.CanonicalRankAtoms(m_ary, breakTies=False))
    trip = [b for b in m_ary.GetBonds() if b.GetBondType() == Chem.BondType.TRIPLE]
    sym = len(trip) == 1 and ranks[trip[0].GetBeginAtomIdx()] == ranks[trip[0].GetEndAtomIdx()]
    # Stands alone (top-25 #24): "those two carbons" pointed back at the previous screen.
    mcq(node, "u4-iso-ratio", "Chlorobenzene-1-¹⁴C and NaNH₂ put the ¹⁴C either on C-N or beside it, in some ratio.",
        [("half", "About half and half", "Without the label the two aryne carbons are identical, so NH₂⁻ adds to each equally often."),
         ("ipso", "Nearly all on the C-NH₂ carbon", "That would mean the nucleophile prefers the old C-Cl end. The aryne's ends are equivalent."),
         ("ortho", "Nearly all beside C-NH₂", "Nothing favours the unlabelled end either. Equal ends give equal amounts.")],
        "half" if sym else None, "half",
        "The two ends of benzyne are the same, which splits the label 50:50 between C1 and C2.",
        prov("RDKit canonical ranks: the two triple-bond carbons of unlabelled benzyne are equivalent", sec, ISO_CONVENTION),
        vis, concepts=BZ_CONCEPTS, convention=ISO_CONVENTION)

    c, x = site(lab1)
    direct = substitute(lab1, c, x, "[NH2]")
    pred = label_relation(direct)
    mcq(node, "u4-iso-direct", "Picture NH₂⁻ swapping for Cl in one step and mark where the label lands.",
        [("ipso", "Only on the C-NH₂ carbon", "A direct swap keeps every carbon in place, so NH₂ bonds to the labelled carbon, every time."),
         ("ortho", "Only beside the C-NH₂ carbon", "That needs NH₂ to land on a different carbon from the one Cl left."),
         ("two", "Split between C-NH₂ and its neighbour", "That split is what the aryne route predicts, and a one-step swap cannot produce it.")],
        pred, "ipso",
        "A one-step swap keeps every carbon in place, so it predicts one labelled product. Seeing two rules it out.",
        prov("Rule 2 style ipso swap on the labelled ring, label relation read back", sec),
        vis, concepts=BZ_CONCEPTS)

    cine_p = [p for p in prods if label_relation(p) == "ortho"][0]
    para_p = canon("Nc1cc[14cH]cc1")
    opts = {"cine": cine_p, "ipso": canon(direct), "para": para_p}
    mcq(node, "u4-iso-tiles", "In one of these, the NH₂ is on a carbon that never held Cl.",
        [("cine", "NH₂ beside the circled ¹⁴C", "NH₂⁻ added to the unlabelled end of the aryne, which puts N next to the labelled carbon."),
         ("ipso", "NH₂ on the circled ¹⁴C", "That carbon held the Cl. This is the other half of the mixture."),
         ("para", "NH₂ para to the circled ¹⁴C", "The aryne only involves the labelled carbon and its neighbour. Para is out of reach.")],
        key_eq(opts, cine_p), "cine",
        "The cine product puts the nucleophile one carbon over from where the halogen was, because NH₂⁻ added to the aryne's other end.",
        prov("Rule 3 with isotopes: the product whose label is ortho to C-N", sec),
        vis,
        tiles={k: named(v, "", f"product {i}", check=False, marks=[labelled_atom(v)]) for i, (k, v) in enumerate(opts.items(), start=1)},
        level=2, concepts=BZ_CONCEPTS)

    lab2 = "Clc1[14cH]cccc1"
    n2 = len(benzyne_products(lab2, "[NH2]"))
    mcq(node, "u4-iso-c2", "Count the labelled anilines possible when the ¹⁴C starts on the carbon beside C-Cl.",
        [("three", "Three", "Either ortho H can go. One aryne includes the label (label on C-N or ortho); the other does not (label ortho or meta)."),
         ("two", "Two", "That counts only one aryne, but both ortho carbons carry an H and they now differ."),
         ("one", "One", "Every aryne has two ends, so a single product cannot form.")],
        {3: "three", 2: "two", 1: "one"}.get(n2), "three",
        "Moving the label breaks the ring's symmetry, so the two arynes now give different labelled products.",
        prov(f"Rule 3 with isotopes on the C2 label: {n2} distinct products", sec),
        structure(lab2, "", "circled C is ¹⁴C", check=False, marks=[labelled_atom(lab2)]), level=2, concepts=BZ_CONCEPTS)

    ruled = "direct" if len(prods) == 2 and pred == "ipso" else None
    mcq(node, "u4-iso-proves", "A label split between two carbons rules out one of these.",
        [("direct", "A one-step swap at C-Cl", "A direct swap gives only label on C-N. Label next door would mean some other path ran."),
         ("sym", "A symmetric intermediate", "The split is the evidence for a symmetric intermediate, benzyne."),
         ("nh2", "NH₂⁻ acting as a nucleophile", "NH₂⁻ still ends up on the ring. It acts as base first, then nucleophile.")],
        ruled, "direct",
        "Two labelled products from one labelled start would point to benzyne, because a direct substitution could only give one.",
        prov("compares the Rule 3 product set (two) with the ipso prediction (one)", sec),
        vis, concepts=BZ_CONCEPTS)


# ---------------------------------------------------------------------------
# u4-dow: hot NaOH
# ---------------------------------------------------------------------------

DOW = "NaOH, H₂O, 340 °C, 170 atm; then H₃O⁺"


def node_dow() -> None:
    node = "u4-dow"
    sec = OS_BZ
    conv = "the Dow process is taught through benzyne (OpenStax 16.7 does); hydroxide counted as a benzyne base at these temperatures"
    cb = S4("cb")
    opts = {"phenol": "Oc1ccccc1", "chloro": "Oc1ccccc1Cl", "cy": "OC1CCCCC1"}
    mcq(node, "u4-dow-meet", "Name the product of heating chlorobenzene with NaOH under pressure, then acid.",
        [("phenol", "Phenol", "Hydroxide pulls an H beside C-Cl, chloride leaves to make benzyne, then OH⁻ adds."),
         ("chloro", "2-Chlorophenol", "Cl leaves as the aryne forms. It does not stay beside the new OH."),
         ("cy", "Cyclohexanol", "Nothing here reduces the ring, so it stays aromatic.")],
        key_in(opts, outcome(cb, "NaOH")), "phenol",
        "In the Dow process hot NaOH turns chlorobenzene into phenol, after acid workup. With no acceptor on the ring SNAr is out, so the route is benzyne. The 340 °C and the pressure are what let hydroxide pull the ring H, a job amide does at -33 °C.",
        prov("Rule 3 with OH as the nucleophile; conditions as given in OpenStax 16.7", sec, conv),
        structure(cb, N4("cb"), "chlorobenzene + " + DOW),
        tiles={"phenol": nm(opts["phenol"], "phenol"), "chloro": nm(opts["chloro"], "2-chlorophenol"), "cy": nm(opts["cy"], "cyclohexanol")},
        level=0, concepts=BZ_CONCEPTS, convention=conv)

    P = {"o": "Cc1ccccc1O", "m": "Cc1cccc(O)c1", "p": "Cc1ccc(O)cc1"}
    pbt = S4("pbt")
    sets = {"mp": [P["m"], P["p"]], "p": [P["p"]], "op": [P["o"], P["p"]]}
    mcq(node, "u4-dow-pbt", "Predict the products of 1-bromo-4-methylbenzene in hot NaOH.",
        [("mp", "3- and 4-methylphenol", "The mixture comes from the aryne, which spans the old C-Br carbon and its neighbour. OH⁻ adds to either end."),
         ("p", "Only 4-methylphenol", "A clean swap would need an acceptor on the ring. Without one, the aryne route gives two products."),
         ("op", "2- and 4-methylphenol", "OH can only land on the two aryne carbons. One is para to CH₃, the other meta.")],
        key_set(sets, outcome(pbt, "NaOH")), "mp",
        "Hot hydroxide on an unactivated aryl halide goes through benzyne, so two isomers form.",
        prov("Rule 3 with OH: aryne between C-Br and its ortho carbon; OH to either end gives two distinct products", sec, conv),
        structure(pbt, N4("pbt"), "1-bromo-4-methylbenzene + " + DOW), concepts=BZ_CONCEPTS, convention=conv,
        tiles=SET(sets, {P["o"]: "2-methylphenol", P["m"]: "3-methylphenol", P["p"]: "4-methylphenol"}))

    obt = S4("obt")
    sets = {"om": [P["o"], P["m"]], "o": [P["o"]], "mp": [P["m"], P["p"]]}
    mcq(node, "u4-dow-obt", "Say which phenols form from 1-bromo-2-methylbenzene in hot NaOH, then acid.",
        [("om", "2- and 3-methylphenol", "Only the carbon on the far side from CH₃ has an H next to C-Br. The aryne spans those two carbons."),
         ("o", "Only 2-methylphenol", "The aryne has two ends, so the meta isomer forms as well."),
         ("mp", "3- and 4-methylphenol", "That pattern belongs to the para bromide.")],
        key_set(sets, outcome(obt, "NaOH")), "om",
        "The benzyne logic is the same as with NaNH₂. Only one carbon beside C-Br has an H, so one aryne forms, and OH⁻ adding to its two ends gives 2- and 3-methylphenol.",
        prov("Rule 3 with OH on the ortho bromide", sec, conv),
        structure(obt, N4("obt"), "1-bromo-2-methylbenzene + " + DOW), concepts=BZ_CONCEPTS, convention=conv,
        tiles=SET(sets, {P["o"]: "2-methylphenol", P["m"]: "3-methylphenol", P["p"]: "4-methylphenol"}))

    cands = {"pcnb": S4("pcnb"), "pbt": pbt, "mct": S4("mct")}
    single = [k for k, s in cands.items() if len(outcome(s, "NaOH")) == 1]
    mcq(node, "u4-dow-single", "All but one of these halides give a mix of phenols with hot NaOH.",
        [("pcnb", "1-Chloro-4-nitrobenzene", "The para nitro group opens the SNAr path, which keeps OH on the old C-Cl carbon and gives one product."),
         ("pbt", "1-Bromo-4-methylbenzene", "With no acceptor it goes through benzyne, giving two methylphenols."),
         ("mct", "1-Chloro-3-methylbenzene", "Because its two ortho H differ, two arynes form. Three methylphenols come out.")],
        single[0] if len(single) == 1 else None, "pcnb",
        "An acceptor switches the mechanism to SNAr, which gives one product because the OH takes the halogen's own carbon.",
        prov("Rule 2 where an o/p acceptor exists, else Rule 3; count products", sec, conv),
        reagent("[OH-]", "hot NaOH"),
        tiles={"pcnb": nm(S4("pcnb"), N4("pcnb")), "pbt": nm(pbt, N4("pbt")), "mct": nm(S4("mct"), N4("mct"))},
        level=2, concepts=BZ_CONCEPTS, convention=conv)

    n = len(outcome(S4("mct"), "NaOH"))
    mcq(node, "u4-dow-mct", "Count the methylphenols hot NaOH makes from 1-chloro-3-methylbenzene.",
        [("three", "Three", "Both carbons beside C-Cl have an H, so two arynes form. Together they reach three different spots relative to CH₃."),
         ("two", "Two", "That is one aryne's worth. There are two different ortho H here."),
         ("one", "One", "One product needs a direct swap, which needs an acceptor this ring lacks.")],
        {3: "three", 2: "two", 1: "one"}.get(n), "three",
        "Two arynes with two ends each make four additions, but two of them put OH on the old C-Cl carbon, so you get three distinct methylphenols.",
        prov(f"Rule 3 with OH: {n} distinct products", sec, conv),
        structure(S4("mct"), N4("mct"), "1-chloro-3-methylbenzene + " + DOW), level=2, concepts=BZ_CONCEPTS, convention=conv)

    # Atom balance read off RDKit formulas: ArCl + NaOH -> ArOH + ?
    from collections import Counter

    def atoms(f: str) -> Counter:
        return Counter({el: int(n or 1) for el, n in re.findall(r"([A-Z][a-z]?)(\d*)", f)})

    left = atoms(formula(cb)) + Counter({"Na": 1, "O": 1, "H": 1})
    rest = left - atoms(formula("Oc1ccccc1"))
    salt = "NaCl" if rest == Counter({"Na": 1, "Cl": 1}) else None
    mcq(node, "u4-dow-salt", "Chlorobenzene and NaOH give phenol plus one salt.",
        [("NaCl", "NaCl", "Cl leaves as chloride, pairing with the sodium from NaOH. Count the atoms; everything else is in phenol."),
         ("NaOCl", "NaOCl", "That would keep an oxygen off the ring. The OH goes onto the ring and no O is left over."),
         ("HCl", "HCl", "Strong base would neutralise any HCl at once. The leftover atoms are Na and Cl.")],
        salt, "NaCl",
        "Balanced, the equation reads C₆H₅Cl + NaOH gives C₆H₅OH + NaCl, so the one salt is NaCl.",
        prov(f"atom balance from RDKit formulas: leftover {dict(rest)}", sec),
        pair(nm(cb, N4("cb"), "chlorobenzene"), nm("Oc1ccccc1", "phenol", "product")), concepts=BZ_CONCEPTS)


# ---------------------------------------------------------------------------
# 30 Nov 2026, from documentation/unit-plans/UNIT-4-PLAN.md. First the plan's
# own new items for u4-snar, u4-meisenheimer and u4-benzyne (each gave items
# to a new lesson and would fall under six without them), then the six new
# lessons in the plan's order, then the items held back for a source.
# ---------------------------------------------------------------------------

import u3_pools as u3  # Stage C's EAS and reduction steps: eas_major and reduce_nitro, imported unchanged

BENZENE = "c1ccccc1"
NB = "O=[N+]([O-])c1ccccc1"
MORPHOLINE, PIPERIDINE, DIMETHYLAMINE = "[N]1CCOCC1", "[N]1CCCCC1", "[N](C)C"
TARGET_SYN = canon("COc1ccc([N+](=O)[O-])cc1")  # 1-methoxy-4-nitrobenzene, Stage C's route target
OS_EAS = "16.4"
BZ_BASE = "methoxide under mild conditions does not make benzyne"


def ring_h(smi: str) -> int:
    m = mol(smi)
    return sum(m.GetAtomWithIdx(i).GetTotalNumHs() for i in ring_of(m))


def route_of(smi: str, reagent: str) -> str:
    """The route the unit teaches: SNAr with an o/p acceptor, else benzyne when the reagent can make it, else none."""
    if snar_sites(smi):
        return "snar"
    return "benzyne" if outcome(smi, reagent) else "none"


def snar_more() -> None:
    node = "u4-snar"
    sec = OS_SNAR
    pcnb, cb = S4("pcnb"), S4("cb")
    c, _ = site(pcnb)
    held = {n.GetSymbol() for n in meisenheimer(pcnb, c, "[O]C").GetAtomWithIdx(c).GetNeighbors()}
    mcq(node, "u4-snar-meet-steps", "Methoxide swaps out the Cl of 1-chloro-4-nitrobenzene in two steps.",
        [("add", "Methoxide bonds first, then Cl leaves", "For a moment one ring carbon holds both OCH₃ and Cl, and the ring carries the extra pair. Then chloride leaves."),
         ("leave", "Cl leaves first, then methoxide bonds", "Losing Cl first would leave a cation on a ring carbon, which is far too unstable. The nucleophile comes in first."),
         ("same", "Both happen in one step", "One step is SN2. SNAr has an intermediate in between, with both groups on the same carbon.")],
        "add" if {"Cl", "O"} <= held else None, "add",
        "SNAr is addition, then elimination. The nucleophile bonds to the ring first, and the halide leaves in a second step.",
        prov("Rule 4: the addition intermediate carries Cl and OCH3 on one carbon", sec),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene + NaOCH₃"), level=0, concepts=SNAR_CONCEPTS)

    mcq(node, "u4-snar-why-not-sn2", "SN2 needs the nucleophile to come in behind the C-Cl carbon. Here it cannot.",
        [("ring", "The ring sits behind that carbon", "Behind the C-Cl carbon lies the rest of the ring, so there is no open back side. Methoxide adds to the face of the ring instead."),
         ("lg", "Chloride cannot leave a ring", "Chloride does leave, in the second step. What fails is the approach from behind."),
         ("nu", "Methoxide is too weak a nucleophile", "Methoxide does react with this ring, by SNAr. Its strength is not the problem.")],
        "ring" if mol(pcnb).GetAtomWithIdx(c).IsInRing() else None, "ring",
        "SN2 needs the back of the C-Cl carbon, and here the ring is in the way. So the nucleophile adds to the face of the ring first, and chloride leaves second.",
        prov("RDKit ring membership: the C-Cl carbon is a ring atom, so its back side points into the ring", sec),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene + NaOCH₃"), concepts=SNAR_CONCEPTS)

    mcq(node, "u4-snar-vs-eas", "NO₂ slows a ring down in EAS. Now put it para to Cl and add NaOCH₃.",
        [("helps", "It makes SNAr possible", "In SNAr the ring takes electrons, so a group that pulls electrons helps. Chlorobenzene alone does not react; the para NO₂ ring does."),
         ("slows", "It slows SNAr as well", "That carries Unit 3 over unchanged. EAS needs the ring to give electrons, SNAr needs it to take them, so the effect flips."),
         ("none", "It has no effect from para", "Para is one of the places the negative charge reaches, so a para NO₂ takes part directly.")],
        "helps" if snar(pcnb, "[O]C") and not snar(cb, "[O]C") else None, "helps",
        "A withdrawing group slows EAS, where the ring must give electrons, and speeds SNAr, where the ring must take them. The same NO₂ does opposite jobs.",
        prov("Rule 2: 1-chloro-4-nitrobenzene has an activated C-Cl carbon, chlorobenzene does not", sec),
        pair(nm(cb, N4("cb"), "no NO₂"), nm(pcnb, N4("pcnb"), "para NO₂")), level=2, concepts=SNAR_CONCEPTS)


def meis_more() -> None:
    node = "u4-meisenheimer"
    sec = OS_SNAR
    pcnb = S4("pcnb")
    c, _ = site(pcnb)
    info = charge_sites(pcnb, c, "[O]C")
    on_o = [k for k, a, f in info["forms"] if f.GetAtomWithIdx(a).GetSymbol() == "O"]
    start = Chem.MolToSmiles(meisenheimer(pcnb, c, "[O]C"))
    mcq(node, "u4-meis-why-o", "The complex's major resonance structure has the minus on a nitro O.",
        [("o", "O holds a minus better than C", "Oxygen is more electronegative than carbon, so a negative charge is steadier on it. That is why the nitro group helps so much."),
         ("bonds", "It has the most bonds", "Every form joins the same atoms in the same way. Only where the pair sits changes."),
         ("arom", "It makes the ring aromatic again", "No form is aromatic while one ring carbon is sp³. The ring only re-forms when chloride leaves.")],
        "o" if len(on_o) == 1 else None, "o",
        "A negative charge is steadiest on the most electronegative atom it can reach. In this complex that is a nitro oxygen, so the structure with O⁻ is the major contributor.",
        prov("Rule 4 walk: exactly one form puts the moving pair on O; the electronegativity reason is the taught one", sec),
        structure(start, "", "the complex from 1-chloro-4-nitrobenzene", check=False), concepts=MEIS_CONCEPTS)

    ocnb = S4("ocnb")
    co, _ = site(ocnb)
    oi = charge_sites(ocnb, co, "[O]C")
    mcq(node, "u4-meis-ortho", "Methoxide adds at C-Cl of 1-chloro-2-nitrobenzene, with NO₂ on the next carbon.",
        [("yes", "The ortho NO₂ takes it onto O", "The first carbon to carry the minus is the one right beside the attacked carbon. Here that carbon holds NO₂, so the pair moves straight onto oxygen."),
         ("para", "Only a para NO₂ could take it", "Para works, but so does ortho. The charge lands on both ortho carbons and on the para one."),
         ("close", "NO₂ is too close to help", "Being next door is exactly what puts NO₂ on a charged carbon.")],
        "yes" if oi["groups"] and "ortho" in oi["ring"] else None, "yes",
        "An ortho acceptor works as well as a para one, because the charge lands on both ortho carbons and the para carbon. Only a meta acceptor misses out.",
        prov(f"Rule 4 walk on 1-chloro-2-nitrobenzene: ring relations {sorted(oi['ring'])}, groups reached {len(oi['groups'])}", sec),
        structure(ocnb, N4("ocnb"), "1-chloro-2-nitrobenzene + ⁻OCH₃"), level=2, concepts=MEIS_CONCEPTS)


def benzyne_more() -> None:
    node = "u4-benzyne"
    sec = OS_BZ
    cb = S4("cb")
    mcq(node, "u4-bz-why-base", "Chlorobenzene reacts with NaNH₂ but sits untouched in warm NaOCH₃.",
        [("amide", "Only amide can pull a ring H", "Benzyne starts by removing the H beside Cl. Amide is a strong enough base for that; methoxide is not."),
         ("nu", "Methoxide is a poor nucleophile", "Methoxide is a good nucleophile, and it does SNAr on activated rings. Base strength is what it lacks here."),
         ("snar", "NaNH₂ does SNAr here", "Chlorobenzene has no acceptor, so SNAr is shut whatever the reagent. Amide takes the benzyne route.")],
        "amide" if outcome(cb, "NaNH2") and not outcome(cb, "NaOCH3") else None, "amide",
        "Benzyne needs a base strong enough to take an H off the ring. Amide is, methoxide is not, and that, not nucleophile strength, is why NaNH₂ works here.",
        prov("Rules 2 and 3: no acceptor; NaNH2 counts as a benzyne base and methoxide does not", sec, BZ_BASE),
        structure(cb, N4("cb"), "chlorobenzene"), concepts=BZ_CONCEPTS, convention=BZ_BASE)

    c, x = site(cb)
    hs = ortho_h(cb, c)
    first = aryne(cb, c, x, hs[0]) if hs else ""
    mcq(node, "u4-bz-first", "On the benzyne route from chlorobenzene, one event comes before the others.",
        [("h", "Amide takes the H beside Cl", "The base removes the ortho H as chloride leaves. Only then is there an aryne for NH₂⁻ to add to."),
         ("add", "NH₂⁻ bonds to the C-Cl carbon", "Adding first is the SNAr order, and it needs an acceptor to hold the charge. Chlorobenzene has none."),
         ("cl", "Chloride leaves on its own", "Chloride alone would leave a cation on the ring, far too unstable. It goes as the base pulls the H.")],
        "h" if first and "Cl" not in first and "N" not in first else None, "h",
        "Benzyne is elimination, then addition: the H and the halide come off first, and the nucleophile adds to the aryne after. SNAr runs the other way round.",
        prov("Rule 3: the aryne, with H and Cl gone and no N yet, forms before addition", sec),
        structure(cb, N4("cb"), "chlorobenzene + NaNH₂"), concepts=BZ_CONCEPTS)


# u4-activation: where the acceptor must sit. Five u4-snar items, two u4-meisenheimer
# items and the activation ladder moved here (above); these are the new ones.
def node_activation() -> None:
    sec = OS_SNAR
    pcnb, pct = S4("pcnb"), S4("pct")
    held = (op_acceptors(pcnb, site(pcnb)[0]), op_acceptors(pct, site(pct)[0]))
    mcq(ACT, "u4-act-meet", "Two rings each carry a group para to Cl. Only one group can hold the charge.",
        [("no2", "The NO₂ group", "Its N=O bond can take the ring's extra pair onto oxygen. A group that can do that is called an acceptor."),
         ("ch3", "The CH₃ group", "CH₃ has no multiple bond to O or N, so it has nowhere to put an extra pair."),
         ("both", "Both groups", "Only a group with a multiple bond to O or N can take the pair. CH₃ has none.")],
        "no2" if held == (1, 0) else None, "no2",
        "An acceptor is a group whose first atom has a multiple bond to O or N, like NO₂. It can take the ring's extra pair onto that atom, and CH₃ cannot.",
        prov("Rule 1: acceptor test on each para group", sec),
        pair(nm(pcnb, N4("pcnb"), "A"), nm(pct, N4("pct"), "B")), level=0, concepts=SNAR_CONCEPTS)

    mcnb = S4("mcnb")
    cm, _ = site(mcnb)
    mi = charge_sites(mcnb, cm, "[O]C")
    mcq(ACT, "u4-act-why-meta", "A nitro group meta to Cl does not switch SNAr on.",
        [("never", "The minus never reaches its carbon", "The charge visits only the carbons ortho and para to the attacked one. The meta carbon holding NO₂ is skipped every time, so NO₂ never gets the pair."),
         ("next", "NO₂ only works right beside Cl", "Para works too, and para is three bonds away. What matters is whether the charge lands on NO₂'s carbon."),
         ("block", "NO₂ blocks the nucleophile", "A meta group is far from the C-Cl carbon, so it does not get in the way. It simply never meets the charge.")],
        "never" if not mi["groups"] and "meta" not in mi["ring"] else None, "never",
        "A group helps by resonance only ortho or para, because only those carbons carry the minus. A meta group gets no oxygen form, so the ring stays unactivated.",
        prov(f"Rule 4 walk on 1-chloro-3-nitrobenzene: ring relations {sorted(mi['ring'])}, groups reached {len(mi['groups'])}. "
             "Callback to Unit 2's u2-phenol, where 4-nitrophenoxide parks its charge on the same nitro oxygen", sec),
        structure(mcnb, N4("mcnb"), "1-chloro-3-nitrobenzene + NaOCH₃"), concepts=SNAR_CONCEPTS)

    dm = "Clc1cc([N+](=O)[O-])cc([N+](=O)[O-])c1"
    opts = {"none": dm, "sub": "COc1cc([N+](=O)[O-])cc([N+](=O)[O-])c1", "nitro": "COc1cc(Cl)cc([N+](=O)[O-])c1"}
    got = snar(dm, "[O]C")
    # 30 Nov fix round: HELD, because "no reaction" was unsafe: with alkoxides, 1-X-3,5-dinitrobenzenes can lose
    # a nitro group instead. 5 Dec 2026 (orgo2-dec04): unheld into u4-activation, rewritten to ask only what the
    # model derives, whether the C-Cl carbon is swapped. It says nothing about the rest of the ring.
    dmi = charge_sites(dm, site(dm)[0], "[O]C")
    mcq(ACT, "u4-act-dinitro-meta", "1-Chloro-3,5-dinitrobenzene has two NO₂ groups. Say whether NaOCH₃ swaps out its Cl.",
        [("none", "No, the charge never reaches an NO₂", "Both nitro groups sit meta to Cl. Attack at the C-Cl carbon puts the minus only ortho and para, so neither NO₂ can hold it."),
         ("sub", "Yes, two NO₂ groups are enough", "Count acceptors by position, not by number. Two meta groups still give the charge no oxygen to sit on."),
         ("lg", "Yes, because Cl is a good leaving group", "Leaving comes second in SNAr. The first step, addition, needs an acceptor ortho or para to the C-Cl carbon.")],
        "none" if not got and not dmi["groups"] else None, "none",
        "Count acceptors by position, not by number. Attack at the C-Cl carbon spreads the minus to the carbons ortho and para to it. Both NO₂ groups sit meta, so the Cl is not swapped.",
        prov(f"Rule 2: no o/p acceptor on the C-Cl carbon; rule 4 walk reaches {len(dmi['groups'])} groups. Asks only about the C-Cl "
             "carbon: alkoxides can displace a nitro group from 1-X-3,5-dinitrobenzenes, so no item says the ring is inert (u4 review, 30 Nov)", sec),
        structure(dm, "1-chloro-3,5-dinitrobenzene", "1-chloro-3,5-dinitrobenzene + NaOCH₃", marks=[site(dm)[0]]),
        level=2, concepts=SNAR_CONCEPTS)

    s = "Cc1cc([N+](=O)[O-])ccc1Cl"
    ans = snar(s, "[O]C")
    if len(ans) != 1:
        fail(f"u4-act-draw-me: {len(ans)} SNAr products")
        ans = [s]
    draw(ACT, "u4-act-draw-me", "Draw what NaOCH₃ makes from 1-chloro-2-methyl-4-nitrobenzene.",
         "The ring is on the board. Check where NO₂ sits relative to Cl before you change anything.",
         structure(s, "1-chloro-2-methyl-4-nitrobenzene", "1-chloro-2-methyl-4-nitrobenzene + NaOCH₃"),
         ans[0], "1-methoxy-2-methyl-4-nitrobenzene",
         "NO₂ is para to Cl, so the C-Cl carbon is activated. Methoxide takes Cl's place on that carbon, and CH₃ and NO₂ stay where they were.",
         "Find the group para to Cl. It tells you which carbon methoxide bonds to.",
         "SNAr swaps the activated halogen for the nucleophile on the same carbon. The methyl group is a bystander.",
         prov("Rule 2: the C-Cl carbon has a para acceptor; Cl swapped for OCH3", sec),
         [("nitro", "COc1ccc(Cl)c(C)c1", "the nitro group swapped out",
           "Here the nitro group holds the charge and Cl is the group that leaves. Swap the halogen instead.")],
         start=s, concepts=SNAR_CONCEPTS)


# u4-bz-regio: substituted benzynes give mixtures. Product SETS only, never ratios.
def node_bz_regio() -> None:
    sec = OS_BZ
    obt = S4("obt")
    n = len(ortho_h(obt, site(obt)[0]))
    mcq(REG, "u4-reg-meet", "Count the carbons beside C-Br in 1-bromo-2-methylbenzene that still carry an H.",
        [("one", "One", "One neighbour of C-Br holds CH₃, so it has no H to lose. The other neighbour has one, so one aryne can form."),
         ("two", "Two", "A C-Br carbon has two neighbours, but here one of them carries CH₃ instead of an H."),
         ("none", "None", "The carbon on the far side of C-Br still has its H, so an aryne can form there.")],
        {1: "one", 2: "two", 0: "none"}.get(n), "one",
        "Each H on a carbon next to the halogen can give its own aryne. Here only one neighbour has an H, so there is one aryne.",
        prov(f"Rule 3: ortho C-H count {n}", sec),
        structure(obt, N4("obt"), "1-bromo-2-methylbenzene"), level=0, concepts=BZ_CONCEPTS)

    oct_ = S4("oct")
    nar = len(ortho_h(oct_, site(oct_)[0]))
    npr = len(outcome(oct_, "NaNH2"))
    mcq(REG, "u4-reg-why-two-ends", "1-Chloro-2-methylbenzene forms just one aryne, yet gives two anilines.",
        [("ends", "The aryne's two ends differ", "With CH₃ on the ring, the two carbons of the triple bond are not alike. NH₂⁻ adding to each gives a different aniline."),
         ("two", "Two different arynes form", "Only one carbon beside C-Cl has an H, so there is only one aryne. The two products come from its two ends."),
         ("cl", "Cl leaves from two places", "There is one Cl and it leaves once. The choice comes later, when NH₂⁻ picks an end.")],
        "ends" if (nar, npr) == (1, 2) else None, "ends",
        "Once the ring carries a group, the aryne's two ends are different carbons. One aryne then gives two products, one from each end.",
        prov(f"Rule 3: {nar} aryne, {npr} distinct products", sec),
        structure(oct_, N4("oct"), "1-chloro-2-methylbenzene + NaNH₂"), concepts=BZ_CONCEPTS)

    ban = "COc1ccc(Br)cc1"
    check_name(canon(ban), "1-bromo-4-methoxybenzene", "u4-reg-anisole")
    M = {"o": "COc1ccccc1N", "m": "COc1cccc(N)c1", "p": "COc1ccc(N)cc1"}
    sets = {"mp": [M["m"], M["p"]], "p": [M["p"]], "om": [M["o"], M["m"]]}
    mcq(REG, "u4-reg-anisole", "Predict which methoxyanilines 1-bromo-4-methoxybenzene gives with NaNH₂.",
        [("mp", "3- and 4-methoxyaniline", "Both carbons beside C-Br carry an H, and by symmetry they make the same aryne. NH₂ adds at the old C-Br carbon (para to OCH₃) or beside it (meta)."),
         ("p", "Only 4-methoxyaniline", "That is the direct swap alone. The aryne's other end puts NH₂ meta to OCH₃ as well."),
         ("om", "2- and 3-methoxyaniline", "The aryne spans the old C-Br carbon and its neighbour, which are para and meta to OCH₃. Ortho is never reached.")],
        key_set(sets, outcome(ban, "NaNH2")), "mp",
        "The two ortho H's give the same aryne here, and its two ends give two products. This lesson asks which products form, not how much of each.",
        prov("Rule 3: aryne between C-Br and an ortho carbon, NH2 to either end. Product set only; the ratio is not modelled and not claimed", sec),
        structure(ban, "1-bromo-4-methoxybenzene", "1-bromo-4-methoxybenzene + NaNH₂"), level=2, concepts=BZ_CONCEPTS,
        tiles=SET(sets, {M["o"]: "2-methoxyaniline", M["m"]: "3-methoxyaniline", M["p"]: "4-methoxyaniline"}))

    def count_card(smi: str) -> str:
        got = outcome(smi, "NaNH2")
        return "no reaction" if not got else ("1 product" if len(got) == 1 else f"{len(got)} products")

    sp = {"one": ("Brc1ccccc1", "bromobenzene"), "two": ("CCc1ccc(Br)cc1", "1-bromo-4-ethylbenzene"),
          "three": ("CCc1cccc(Br)c1", "1-bromo-3-ethylbenzene"), "zero": ("CCc1cccc(CC)c1Br", "2-bromo-1,3-diethylbenzene")}
    for k, (smi, name) in sp.items():
        check_name(canon(smi), name, f"u4-reg-match {k}")
    pairs = [
        ("one", "bromobenzene + NaNH₂", "1 product", "Both ends of plain benzyne are alike, so every addition gives aniline.", count_card(sp["one"][0])),
        ("two", "1-bromo-4-ethylbenzene + NaNH₂", "2 products", "Both ortho H's give the same aryne, and its two ends give two anilines.", count_card(sp["two"][0])),
        ("three", "1-bromo-3-ethylbenzene + NaNH₂", "3 products", "Two different arynes form, with two ends each. Two of those additions give the same aniline, which leaves three.", count_card(sp["three"][0])),
        ("zero", "2-bromo-1,3-diethylbenzene + NaNH₂", "no reaction", "Both carbons beside C-Br hold an ethyl group, so no H can be removed and no aryne forms.", count_card(sp["zero"][0])),
    ]
    match(REG, "u4-reg-match", "Match each aryl bromide to what NaNH₂ gives it.",
          "Count the H's beside C-Br first, then the two ends of each aryne.", pairs,
          "Count products in two moves: each H beside the halogen gives an aryne, and each aryne has two ends. Strike any product that repeats.",
          prov("Rule 3 applied to each bromide", sec), BZ_CONCEPTS)

    s = "Cc1cc(C)cc(Cl)c1"
    got = outcome(s, "NaNH2")
    c, x = site(s)
    ipso = canon(substitute(s, c, x, "[NH2]"))
    other = [g for g in got if canon(g) != ipso]
    if len(got) != 2 or len(other) != 1:
        fail(f"u4-reg-draw: expected two anilines, got {got}")
        other = [s]
    draw(REG, "u4-reg-draw", "NaNH₂ gives two anilines here. Draw the one with NH₂ on a carbon that never held Cl.",
         "Find an H beside C-Cl, make the aryne, then put NH₂ on the end that did not hold Cl.",
         structure(s, "1-chloro-3,5-dimethylbenzene", "1-chloro-3,5-dimethylbenzene + NaNH₂"),
         other[0], "2,4-dimethylaniline",
         "Both carbons beside C-Cl are alike, so one aryne forms. NH₂⁻ adding at its other end puts NH₂ between a CH₃ and the old C-Cl carbon.",
         "The aryne joins the C-Cl carbon to its neighbour. NH₂ goes on the neighbour.",
         "Benzyne gives two products here, one from each end of the aryne. This drawing asks for the one where NH₂ moved over a carbon.",
         prov("Rule 3: one aryne; the product off the old C-Cl carbon. The plan's fallback while a two-structure answer waits (multi-product draw ASK)", sec),
         [("ipso", ipso, "3,5-dimethylaniline, the direct swap", "That NH₂ sits where Cl was. This one asks for the other end of the aryne.")],
         start=s, concepts=BZ_CONCEPTS)


# u4-route: SNAr, benzyne, or nothing. The route board moved here (exam_items).
def node_route() -> None:
    sec = OS_BZ
    ocb = "O=Cc1ccccc1Cl"
    check_name(canon(ocb), "2-chlorobenzaldehyde", "u4-route-meet")
    mcq(ROUTE, "u4-route-meet", "Name the route 2-chlorobenzaldehyde takes with NaOCH₃.",
        [("snar", "SNAr at the C-Cl carbon", "The CHO group is ortho to Cl and its C=O can take the charge onto oxygen. That opens SNAr."),
         ("benzyne", "Benzyne", "Benzyne needs a very strong base like NaNH₂. Here an acceptor sits ortho to Cl, so SNAr is open anyway."),
         ("none", "No reaction", "An acceptor sits ortho to Cl, so methoxide has a way in.")],
        route_of(ocb, "NaOCH3"), "snar",
        "Look for an acceptor ortho or para to the halogen first. CHO next to Cl is one, so the route is SNAr.",
        prov("Rule 1 and rule 2: CHO is an acceptor, ortho to Cl", sec),
        structure(ocb, "2-chlorobenzaldehyde", "2-chlorobenzaldehyde + NaOCH₃"), level=0, concepts=("ewg_edg_rubric",))

    pcnb, pct = S4("pcnb"), S4("pct")
    ok = route_of(pcnb, "NaOCH3") == "snar" and route_of(pct, "NaOCH3") == "none" and route_of(pct, "NaNH2") == "benzyne"
    mcq(ROUTE, "u4-route-why", "Look for an acceptor ortho or para to the halogen before you look at the base.",
        [("acceptor", "With one, even NaOCH₃ swaps the halogen", "An o/p acceptor opens SNAr, which a mild nucleophile can run. Only without one does the base decide between benzyne and nothing."),
         ("base", "The base never matters", "It matters when there is no acceptor. Then NaNH₂ makes benzyne and NaOCH₃ does nothing."),
         ("bz", "Benzyne needs an acceptor too", "Benzyne needs no acceptor at all, only a very strong base and an H beside the halogen.")],
        "acceptor" if ok else None, "acceptor",
        "The acceptor decides first. With one, SNAr runs even with methoxide. Without one, only a very strong base and an H beside the halogen give benzyne, and otherwise nothing happens.",
        prov("Rules 2 and 3: route of each ring with NaOCH3 and NaNH2", sec, BZ_BASE),
        pair(nm(pcnb, N4("pcnb"), "acceptor para to Cl"), nm(pct, N4("pct"), "no acceptor")),
        concepts=("ewg_edg_rubric", "carbanion_stability"), convention=BZ_BASE)

    opts = {"none": pct, "ipso": "COc1ccc(C)cc1", "cine": "COc1cccc(C)c1"}
    mcq(ROUTE, "u4-route-trap", "Warm 1-chloro-4-methylbenzene with NaOCH₃ in methanol.",
        [("none", "No reaction", "CH₃ is not an acceptor, so SNAr is shut. Methoxide is too weak a base to pull a ring H, so benzyne is shut too."),
         ("ipso", "1-Methoxy-4-methylbenzene", "A direct swap needs an acceptor ortho or para to Cl. CH₃ gives electrons instead."),
         ("cine", "1-Methoxy-3-methylbenzene", "That is a benzyne product, and benzyne needs a base far stronger than methoxide.")],
        "none" if route_of(pct, "NaOCH3") == "none" else None, "none",
        "A strong nucleophile is not enough on its own. With no o/p acceptor and no base strong enough for benzyne, the aryl chloride stays as it is.",
        prov("Rules 2 and 3: no o/p acceptor; methoxide is not counted as a benzyne base", sec, BZ_BASE),
        structure(pct, N4("pct"), "1-chloro-4-methylbenzene + NaOCH₃"),
        tiles={"none": nm(pct, N4("pct"), "No reaction"), "ipso": nm(opts["ipso"], "1-methoxy-4-methylbenzene"),
               "cine": nm(opts["cine"], "1-methoxy-3-methylbenzene")},
        level=2, concepts=("ewg_edg_rubric", "carbanion_stability"), convention=BZ_BASE)

    de = "CCc1cccc(CC)c1Br"
    opts = {"none": de, "ipso": "CCc1cccc(CC)c1N", "h": "CCc1cccc(CC)c1"}
    mcq(ROUTE, "u4-route-diethyl", "Add NaNH₂ to 2-bromo-1,3-diethylbenzene, which has an ethyl on each side of Br.",
        [("none", "No reaction", "Both carbons beside C-Br carry an ethyl group, so amide finds no H to remove and no aryne forms. No acceptor means no SNAr either."),
         ("ipso", "2,6-Diethylaniline", "Putting NH₂ where Br was needs an aryne or an acceptor, and this ring has neither."),
         ("h", "1,3-Diethylbenzene", "Nothing here gives the ring an H in place of Br. Without an aryne, Br stays.")],
        "none" if route_of(de, "NaNH2") == "none" else None, "none",
        "A very strong base is not enough either. Benzyne also needs an H beside the halogen, and here both of those carbons carry an ethyl group.",
        prov("Rule 3: the ortho C-H set is empty; rule 2: no acceptor", sec),
        structure(de, "2-bromo-1,3-diethylbenzene", "2-bromo-1,3-diethylbenzene + NaNH₂"),
        tiles={"none": nm(de, "2-bromo-1,3-diethylbenzene", "No reaction"), "ipso": nm(opts["ipso"], "2,6-diethylaniline"),
               "h": nm(opts["h"], "1,3-diethylbenzene")},
        level=2, concepts=("carbanion_stability",))

    fb = "O=Cc1ccc(F)cc1"
    ans = snar(fb, "[O]C")
    if len(ans) != 1:
        fail(f"u4-route-draw: {len(ans)} SNAr products")
        ans = [fb]
    draw(ROUTE, "u4-route-draw", "Draw what NaOCH₃ makes from 4-fluorobenzaldehyde.",
         "Decide the route first. Then put the new group where the route says it goes.",
         structure(fb, "4-fluorobenzaldehyde", "4-fluorobenzaldehyde + NaOCH₃"),
         ans[0], "4-methoxybenzaldehyde",
         "CHO is para to F and can take the charge onto its oxygen, so the route is SNAr. OCH₃ takes F's carbon and CHO stays.",
         "Check for an acceptor ortho or para to F before anything else.",
         "An aldehyde is an acceptor too, so this is SNAr: one product, with the nucleophile on the halogen's own carbon.",
         prov("Rule 1: CHO is an acceptor; rule 2: F swapped for OCH3", OS_SNAR),
         [("cine", "COc1cccc(C=O)c1", "3-methoxybenzaldehyde, a benzyne product",
           "That is where benzyne would put OCH₃. With CHO para to F, SNAr keeps OCH₃ on the C-F carbon.")],
         start=fb, concepts=("ewg_edg_rubric",))


# u4-predict: product, reagent or starting material (outline F16's three sub-forms).
def node_predict() -> None:
    sec = OS_SNAR
    pcnb, pfnb, fdnb = S4("pcnb"), S4("pfnb"), S4("fdnb")
    prod = snar(pcnb, "[O]C")[0]
    gone = "cl" if "Cl" not in prod and "[N+]" in prod and ring_h(prod) == ring_h(pcnb) else None
    mcq(PRED, "u4-pred-meet", "1-Chloro-4-nitrobenzene became 1-methoxy-4-nitrobenzene. Find what left.",
        [("cl", "The Cl", "OCH₃ now sits on the carbon that held Cl, and NO₂ is still there. So Cl is what left."),
         ("no2", "The NO₂", "The product still has its NO₂ group, para to the new OCH₃."),
         ("h", "A ring H", f"Every ring H is still in place: {ring_h(pcnb)} before and {ring_h(prod)} after.")],
        gone, "cl",
        "Compare start and product. Whatever is missing left, and whatever is new came from the reagent. Here Cl went and OCH₃ came, so the reagent was methoxide.",
        prov("Rule 2 product compared atom by atom with the start", sec),
        pair(nm(pcnb, N4("pcnb"), "start"), nm(prod, "1-methoxy-4-nitrobenzene", "product")), level=0, concepts=SNAR_CONCEPTS)

    opts = {"right": "O=[N+]([O-])c1ccc(N2CCOCC2)cc1", "nitro": "Fc1ccc(N2CCOCC2)cc1", "none": pfnb}
    mcq(PRED, "u4-pred-amine", "Predict the product of 1-fluoro-4-nitrobenzene with morpholine.",
        [("right", "N bonded where F was", "Morpholine's N adds at the C-F carbon, the para NO₂ holds the charge, and fluoride leaves."),
         ("nitro", "N bonded where NO₂ was", "NO₂ is the acceptor here. The halogen is what leaves."),
         ("none", "No reaction", "A neutral amine is nucleophile enough when a para NO₂ activates the ring.")],
        key_in(opts, snar(pfnb, MORPHOLINE)), "right",
        "A ring amine like morpholine does SNAr the same way. Its N takes the halogen's carbon, and the acceptor stays.",
        prov("Rule 2: the C-F carbon has a para acceptor; F swapped for the morpholine N", sec),
        pair(nm(pfnb, N4("pfnb")), nm("C1COCCN1", "morpholine", "morpholine, a ring amine")),
        tiles={"right": nm(opts["right"], "4-(4-nitrophenyl)morpholine"), "nitro": nm(opts["nitro"], "4-(4-fluorophenyl)morpholine"),
               "none": nm(pfnb, N4("pfnb"), "No reaction")},
        concepts=SNAR_CONCEPTS)

    eas = u3.eas_major(pcnb, "Br")
    roles = "roles" if len(eas) == 1 and "Cl" in eas[0] and "Cl" not in prod else None
    mcq(PRED, "u4-pred-why", "1-Chloro-4-nitrobenzene gives one product with Br₂/FeBr₃ and another with NaOCH₃.",
        [("roles", "Br⁺ swaps an H; methoxide swaps the Cl", "Br₂/FeBr₃ makes an electrophile, which the ring attacks with its own electrons, so an H is replaced (EAS). Methoxide brings electrons, so the activated Cl is replaced (SNAr)."),
         ("same", "Both swap the Cl", "Only the nucleophile swaps Cl. The electrophile replaces an H and leaves Cl on the ring."),
         ("no2", "Both swap the NO₂", "Neither reagent replaces NO₂. One swaps an H, the other swaps Cl.")],
        roles, "roles",
        "Read the reagent first. An electrophile (E⁺) replaces a ring H by EAS, and a nucleophile replaces an activated halogen by SNAr. The same ring can do either.",
        prov("u3_pools.eas_major for Br2/FeBr3 keeps Cl; rule 2 for NaOCH3 removes it", OS_EAS),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene"), concepts=("ewg_edg_rubric",))

    target = snar(pfnb, MORPHOLINE)[0]
    cands = {"morph": MORPHOLINE, "pip": PIPERIDINE, "dma": DIMETHYLAMINE}
    hits = [k for k, f in cands.items() if canon(snar(pfnb, f)[0]) == canon(target)]
    mcq(PRED, "u4-pred-reagent", "Find the amine that turned 1-fluoro-4-nitrobenzene into this product.",
        [("morph", "Morpholine", "Its ring N, with an O across the ring, is exactly the group now sitting where F was."),
         ("pip", "Piperidine", "Piperidine's ring has no O. The new group here has an O across the ring from N."),
         ("dma", "Dimethylamine", "Dimethylamine would add N(CH₃)₂, an open chain. The new group here is a ring.")],
        hits[0] if len(hits) == 1 else None, "morph",
        "To find the reagent, look at what is new on the ring. The nucleophile ends up bonded where the halogen was, so the new group is the amine minus its N-H.",
        prov("Rule 2 run with each candidate amine; only one rebuilds the product", sec),
        pair(nm(pfnb, N4("pfnb"), "start"), nm(target, "4-(4-nitrophenyl)morpholine", "product")),
        tiles={"morph": nm("C1COCCN1", "morpholine"), "pip": nm("C1CCNCC1", "piperidine"),
               "dma": nm("CNC", "N-methylmethanamine", "dimethylamine")},
        level=2, concepts=SNAR_CONCEPTS)

    opts = {"eas": "O=[N+]([O-])c1ccc(Cl)c(Br)c1", "swap": "O=[N+]([O-])c1ccc(Br)cc1", "near": "O=[N+]([O-])c1ccc(Cl)cc1Br"}
    mcq(PRED, "u4-pred-eas-or-snar", "1-Chloro-4-nitrobenzene meets Br₂ and FeBr₃, an electrophile this time.",
        [("eas", "Br beside Cl", "The ring attacks Br⁺ and loses an H. Cl sends it ortho to itself and NO₂ sends it meta to itself, and both point at the carbon beside Cl."),
         ("swap", "Br in place of Cl", "Swapping the halogen is SNAr, which needs a nucleophile. Br₂/FeBr₃ supplies an electrophile."),
         ("near", "Br beside NO₂", "NO₂ sends an electrophile meta to itself, never to the carbon next to it.")],
        key_in(opts, eas), "eas",
        "With an electrophile the ring does EAS. An H is replaced, and both groups direct Br to the carbon beside Cl. SNAr only happens with a nucleophile.",
        prov("u3_pools.eas_major (Unit 3's directing rules) for Br2/FeBr3", OS_EAS),
        structure(pcnb, N4("pcnb"), "1-chloro-4-nitrobenzene + Br₂, FeBr₃"),
        tiles={"eas": nm(opts["eas"], "2-bromo-1-chloro-4-nitrobenzene"), "swap": nm(opts["swap"], "1-bromo-4-nitrobenzene"),
               "near": nm(opts["near"], "2-bromo-4-chloro-1-nitrobenzene")},
        level=2, concepts=("ewg_edg_rubric",))

    tgt = "COc1ccc(C#N)cc1"
    opts = {"p": "N#Cc1ccc(F)cc1", "m": "N#Cc1cccc(F)c1", "t": "Cc1ccc(F)cc1"}
    hits = [k for k, s in opts.items() if snar(s, "[O]C") and canon(snar(s, "[O]C")[0]) == canon(tgt)]
    mcq(PRED, "u4-pred-sm", "NaOCH₃ made 4-methoxybenzonitrile. Find the fluoride it started from.",
        [("p", "4-Fluorobenzonitrile", "C≡N is para to F, so the C-F carbon is activated, and OCH₃ lands exactly where F was."),
         ("m", "3-Fluorobenzonitrile", "C≡N is meta to F here, so the charge never reaches it and there is no SNAr."),
         ("t", "1-Fluoro-4-methylbenzene", "CH₃ is not an acceptor, and the product needs a C≡N anyway.")],
        hits[0] if len(hits) == 1 else None, "p",
        "Work backwards. The new group sits where an activated halogen was, so the start had F para to C≡N, the place OCH₃ holds now.",
        prov("Rule 2 run forward on each candidate; only one gives the product", sec),
        structure(tgt, "4-methoxybenzonitrile", "product, made with NaOCH₃"),
        tiles={"p": nm(opts["p"], "4-fluorobenzonitrile"), "m": nm(opts["m"], "3-fluorobenzonitrile"),
               "t": nm(opts["t"], "1-fluoro-4-methylbenzene")},
        level=2, concepts=SNAR_CONCEPTS)

    ans = snar(fdnb, PIPERIDINE)
    draw(PRED, "u4-pred-draw", "Draw what piperidine makes from 1-fluoro-2,4-dinitrobenzene.",
         "Piperidine is a ring amine, drawn above. Its N is the nucleophile.",
         pair(nm(fdnb, N4("fdnb")), nm("C1CCNCC1", "piperidine")),
         ans[0], "1-(2,4-dinitrophenyl)piperidine",
         "Both nitro groups are ortho or para to F, so the C-F carbon is activated. Piperidine's N takes F's place and loses its H.",
         "Find the halogen with acceptors ortho and para to it. The ring N goes on that carbon.",
         "Amines do SNAr like methoxide does. The N bonds where the halogen was, and both nitro groups stay.",
         prov("Rule 2: the C-F carbon has two o/p acceptors; F swapped for the piperidine N", sec),
         [("nitro", "Fc1ccc(N2CCCCC2)cc1[N+](=O)[O-]", "the para nitro group swapped out",
           "Here the nitro groups hold the charge and F is the group that leaves. Swap the fluorine.")],
         start=fdnb, concepts=SNAR_CONCEPTS)


# u4-synthesis: plan a route that ends in SNAr. The two synthesis gaps the plan names
# (syn-u4-nitroanisole, syn-u4-anisidine) live in beats/synthesis/corpus.ts and are not built here.
SYN_STEP = {
    "chlorinate": lambda s: u3.eas_major(s, "Cl"),
    "nitrate": lambda s: u3.eas_major(s, "NO2"),
    "ome": lambda s: snar(s, "[O]C") or [s],  # no activated halogen: the ring is unchanged
}


def run_route(start: str, steps: list[str]) -> set[str]:
    frontier = {canon(start)}
    for st in steps:
        frontier = {canon(p) for s in frontier for p in SYN_STEP[st](s)}
    return frontier


def node_synthesis() -> None:
    sec = OS_SNAR
    pcnb, mcnb, ocnb, cb = S4("pcnb"), S4("mcnb"), S4("ocnb"), S4("cb")
    opts = {"p": pcnb, "m": mcnb, "nb": NB}
    hits = [k for k, s in opts.items() if canon(SYN_STEP["ome"](s)[0]) == TARGET_SYN]
    mcq(SYN, "u4-syn-meet", "One of these rings becomes 1-methoxy-4-nitrobenzene with NaOCH₃.",
        [("p", "1-Chloro-4-nitrobenzene", "Cl and NO₂ are para, so methoxide swaps the Cl and NO₂ ends up para to OCH₃, as in the target."),
         ("m", "1-Chloro-3-nitrobenzene", "NO₂ is meta to Cl, so SNAr does not run, and the pattern would be wrong anyway."),
         ("nb", "Nitrobenzene", "With no halogen there is nothing for methoxide to replace.")],
        hits[0] if len(hits) == 1 else None, "p",
        "Read the last step backwards. The target's OCH₃ sits where an activated halogen was, so the ring just before it is 1-chloro-4-nitrobenzene.",
        prov("Rule 2 run on each candidate; only one reaches the target", sec),
        structure(TARGET_SYN, "1-methoxy-4-nitrobenzene", "target"),
        tiles={"p": nm(pcnb, N4("pcnb")), "m": nm(mcnb, N4("mcnb")), "nb": nm(NB, "nitrobenzene")},
        level=0, concepts=SNAR_CONCEPTS)

    cl_first = u3.eas_major(cb, "NO2")
    no2_first = u3.eas_major(NB, "Cl")
    direct = "direct" if canon(pcnb) in map(canon, cl_first) and no2_first and not any(snar_sites(s) for s in no2_first) else None
    mcq(SYN, "u4-syn-why-order", "On the way to 1-methoxy-4-nitrobenzene, chlorinate benzene before you nitrate it.",
        [("direct", "Cl sends NO₂ where SNAr needs it", "Cl directs the next group ortho or para to itself, which is where an acceptor must sit. NO₂ first would send Cl meta."),
         ("fast", "Chlorination is the faster step", "Speed is not the issue here. The order decides where the second group lands."),
         ("block", "NO₂ stops Cl from going on", "Nitrobenzene can still be chlorinated. The Cl just lands meta, the wrong place for SNAr.")],
        direct, "direct",
        "Work backwards from the swap. SNAr needs NO₂ ortho or para to Cl, and only Cl first directs NO₂ there. NO₂ first would direct Cl meta.",
        prov("u3_pools.eas_major: chlorobenzene nitrates o/p, nitrobenzene chlorinates meta; rule 2 on each result", OS_EAS),
        pair(nm(cb, N4("cb"), "Cl first"), nm(NB, "nitrobenzene", "NO₂ first")), concepts=SNAR_CONCEPTS)

    mix = [canon(s) for s in cl_first]
    keep = [k for k, s in {"p": pcnb, "o": ocnb, "m": mcnb}.items() if canon(s) in mix and canon(SYN_STEP["ome"](s)[0]) == TARGET_SYN]
    honest = canon(ocnb) in mix and canon(mcnb) not in mix
    mcq(SYN, "u4-syn-separate", "Nitrating chlorobenzene gives two isomers. Keep one for 1-methoxy-4-nitrobenzene.",
        [("p", "1-Chloro-4-nitrobenzene", "Its NO₂ is para to Cl, so the swap puts OCH₃ para to NO₂, as in the target."),
         ("o", "1-Chloro-2-nitrobenzene", "This one does SNAr too, but it gives 1-methoxy-2-nitrobenzene, the ortho isomer."),
         ("m", "1-Chloro-3-nitrobenzene", "Cl sends NO₂ ortho or para, so this meta isomer is not one of the two that form.")],
        keep[0] if len(keep) == 1 and honest else None, "p",
        "Nitrating chlorobenzene gives ortho and para isomers, which have to be separated. Only the para one leads to the para target.",
        prov("u3_pools.eas_major gives the o/p set (the ratio is not modelled or claimed); rule 2 on each", OS_EAS),
        structure(cb, N4("cb"), "chlorobenzene + HNO₃, H₂SO₄"),
        tiles={"p": nm(pcnb, N4("pcnb")), "o": nm(ocnb, N4("ocnb")), "m": nm(mcnb, N4("mcnb"))},
        level=2, concepts=SNAR_CONCEPTS)

    orders = {"right": ["chlorinate", "nitrate", "ome"], "nitro": ["nitrate", "chlorinate", "ome"], "late": ["chlorinate", "ome", "nitrate"]}
    hits = [k for k, o in orders.items() if TARGET_SYN in run_route(BENZENE, o)]
    mcq(SYN, "u4-syn-order", "Order three steps that turn benzene into 1-methoxy-4-nitrobenzene.",
        [("right", "Cl₂/FeCl₃, HNO₃/H₂SO₄, NaOCH₃", "Cl goes on first and sends NO₂ ortho or para. With NO₂ para to Cl, methoxide can swap the Cl."),
         ("nitro", "HNO₃/H₂SO₄, Cl₂/FeCl₃, NaOCH₃", "NO₂ first sends Cl meta, and a meta NO₂ cannot activate the swap. The last step does nothing."),
         ("late", "Cl₂/FeCl₃, NaOCH₃, HNO₃/H₂SO₄", "Methoxide meets chlorobenzene before there is any acceptor, so no swap happens.")],
        hits[0] if len(hits) == 1 else None, "right",
        "Put on first the group that sends the next one where SNAr needs it. Cl directs NO₂ ortho or para, and NO₂ must be in place before the swap.",
        prov("each order run through u3_pools.eas_major and rule 2", OS_EAS),
        pair(nm(BENZENE, "benzene", "start"), nm(TARGET_SYN, "1-methoxy-4-nitrobenzene", "target")),
        level=2, concepts=SNAR_CONCEPTS)

    end = run_route(BENZENE, orders["nitro"])
    opts = {"stuck": mcnb, "target": TARGET_SYN, "meta": "COc1cccc([N+](=O)[O-])c1"}
    mcq(SYN, "u4-syn-wrong-order", "A student nitrates benzene, chlorinates it, then adds NaOCH₃. Find what is left.",
        [("stuck", "1-Chloro-3-nitrobenzene", "NO₂ sent Cl meta. With NO₂ meta to Cl, methoxide finds no activated carbon, so the ring is unchanged."),
         ("target", "1-Methoxy-4-nitrobenzene", "That needs NO₂ para to Cl before the swap. This order put it meta."),
         ("meta", "1-Methoxy-3-nitrobenzene", "Swapping a meta Cl would need activation that a meta NO₂ cannot give.")],
        key_in(opts, list(end)), "stuck",
        "Order matters. Nitrating first sends the Cl meta, and a meta acceptor cannot switch SNAr on, so the route stalls at 1-chloro-3-nitrobenzene.",
        prov("the order run through u3_pools.eas_major and rule 2", OS_EAS),
        structure(BENZENE, "benzene", "benzene, then three steps"),
        tiles={"stuck": nm(mcnb, N4("mcnb")), "target": nm(TARGET_SYN, "1-methoxy-4-nitrobenzene"),
               "meta": nm(opts["meta"], "1-methoxy-3-nitrobenzene")},
        level=2, concepts=SNAR_CONCEPTS)

    ans = u3.reduce_nitro(SYN_STEP["ome"](pcnb)[0])
    draw(SYN, "u4-syn-draw", "Draw the final product: 1-chloro-4-nitrobenzene, then NaOCH₃, then H₂ on Pd-C.",
         "Two steps you have met before: the SNAr swap, then nitro reduction from Unit 3.",
         structure(pcnb, N4("pcnb"), "1. NaOCH₃  2. H₂, Pd-C"),
         ans, "4-methoxyaniline",
         "Methoxide swaps the Cl because NO₂ sits para to it. Then H₂ on Pd-C reduces NO₂ to NH₂, giving 4-methoxyaniline.",
         "Do the steps in order. The swap needs NO₂ still on the ring.",
         "The acceptor does its job first, and only then is it changed. Reducing NO₂ after the swap turns it into an NH₂ group.",
         prov("rule 2 for NaOCH3, then u3_pools.reduce_nitro for H2, Pd-C", sec),
         [("stop", TARGET_SYN, "1-methoxy-4-nitrobenzene, step 1 only", "That is the product of the swap. H₂ on Pd-C then reduces NO₂ to NH₂."),
          ("skip", "Nc1ccc(Cl)cc1", "4-chloroaniline", "That reduces NO₂ but skips the swap. Methoxide replaces Cl first, while NO₂ is there to help.")],
         start=pcnb, concepts=SNAR_CONCEPTS)


# u4-mechanism: the full SNAr mechanism. seq-snar (demo/sequences.ts) is its produce
# step; the arrow facts below are read from that file, not written from memory.
SEQ_FILE = REPO / "src" / "game" / "demo" / "sequences.ts"


def seq_arrows(const: str) -> tuple[list[tuple[str, str, list[str], str, list[str]]], str]:
    text = SEQ_FILE.read_text(encoding="utf-8")
    start = text.index(f"const {const}: MechanismStep")
    block = text[start:text.index("\n});", start)]
    found = re.findall(r'createArrow\(\{ id: "([^"]+)", source: (\w+)\(([^)]*)\), sink: (\w+)\(([^)]*)\) \}\)', block)
    args = lambda s: re.findall(r'"([^"]+)"', s)
    return [(i, sk, args(sa), tk, args(ta)) for i, sk, sa, tk, ta in found], text[:start]


def seq_element(before: str, atom: str) -> str | None:
    hits = re.findall(rf'createAtom\(\{{ id: "{atom}", element: "(\w+)"', before)
    return hits[-1] if hits else None


def node_mechanism() -> None:
    sec = OS_SNAR
    pfnb, cb, pcnb = S4("pfnb"), S4("cb"), S4("pcnb")
    step1, before = seq_arrows("SNAR_ADDITION")
    step2, _ = seq_arrows("SNAR_EXPULSION")
    meet = pair(nm(pfnb, N4("pfnb")), named("C[O-]", "", "methoxide", check=False))

    a0 = step1[0] if step1 else ("", "", [], "", [])
    attack = "attack" if a0[1] == "fromLonePair" and seq_element(before, a0[2][0]) == "O" and "c1" in a0[4] else None
    mcq(MECH, "u4-mech-meet", "Choose the arrow that starts SNAr of 1-fluoro-4-nitrobenzene with methoxide.",
        [("attack", "O lone pair to the C-F carbon", "Methoxide's lone pair makes the new C-O bond first. Every other arrow in step 1 makes room for it."),
         ("leave", "C-F bond pair onto F", "F leaves in step 2, after the addition. Breaking C-F first is not how SNAr starts."),
         ("relay", "A ring C=C pair toward NO₂", "That arrow moves in step 1, but it answers the attack. Without the attack it has no reason to move.")],
        attack, "attack",
        "Every SNAr mechanism starts the same way, with an arrow from the nucleophile's lone pair to the carbon that holds the halogen.",
        prov(f"seq-snar step 1, first arrow {a0[0]} ({a0[1]} on {a0[2]})", sec), meet, level=0, concepts=SNAR_CONCEPTS)

    n1 = len(step1)
    shape = sum(1 for a in step1 if a[1] == "fromBond") == 3 and step1[-1][3] == "toAtom"
    mcq(MECH, "u4-mech-count", "Count the curved arrows in step 1, from methoxide to the nitro oxygen.",
        [("four", "Four", "One arrow makes the C-O bond, two pass the pair through the ring, and one pushes the N=O pair onto oxygen."),
         ("three", "Three", "Three gets the pair to the carbon holding NO₂. The exam wants it on oxygen, which takes one more."),
         ("two", "Two", "Two arrows leave the charge on a ring carbon. The step goes on until it sits on O.")],
        {4: "four", 3: "three", 2: "two"}.get(n1) if shape else None, "four",
        "Step 1 needs four arrows: the attack, two ring relays, and the N=O pair onto O. Stopping early leaves the charge on carbon, which misses the form the exam asks for.",
        prov(f"seq-snar step 1: {n1} arrows, read from demo/sequences.ts", sec),
        structure(pfnb, N4("pfnb"), "1-fluoro-4-nitrobenzene + ⁻OCH₃"), concepts=SNAR_CONCEPTS)

    last = step1[-1] if step1 else ("", "", [], "", [])
    onto_o = "o" if last[3] == "toAtom" and seq_element(before, last[4][0]) == "O" else None
    mcq(MECH, "u4-mech-why-relay", "Step 1 keeps pushing pairs until one lands on a nitro oxygen.",
        [("o", "O is where the charge is steadiest", "Each arrow passes the pair one bond further until it reaches the nitro O. Oxygen is more electronegative than carbon, so the charge is steadiest there."),
         ("f", "It pushes fluoride out", "Fluoride leaves in step 2. Step 1 only adds methoxide and moves the charge."),
         ("arom", "It keeps the ring aromatic", "The ring is not aromatic at the end of step 1, because the attacked carbon is sp³.")],
        onto_o, "o",
        "The relay carries the new pair from the attacked carbon to the nitro oxygen, the atom best able to hold it. That is the acceptor doing its job.",
        prov(f"seq-snar step 1, last arrow {last[0]} ends on {last[4]}", sec),
        structure(pfnb, N4("pfnb"), "1-fluoro-4-nitrobenzene + ⁻OCH₃"), concepts=MEIS_CONCEPTS)

    charge = {k: ipso_charge(S4(v), site(S4(v))[0]) for k, v in (("f", "fdnb"), ("i", "idnb"))}
    mcq(MECH, "u4-mech-which-slow", "One of SNAr's two steps sets the rate, and it explains why F beats I.",
        [("add", "Step 1, the addition", "Adding the nucleophile costs the ring its aromaticity, so it is the hard step. F makes the attacked carbon most electron poor, which speeds exactly that step."),
         ("leave", "Step 2, losing the halide", "If leaving were slow, iodide would win, as in SN2. In SNAr fluoride wins, so leaving is not the slow step."),
         ("both", "Both steps equally", "Then the halogen order would mix both effects. The clean F > Cl > Br > I order points at addition.")],
        "add" if charge["f"] > charge["i"] else None, "add",
        "The slow step sets the rate. In SNAr that is the addition, so the halogen that speeds addition, F, gives the fastest reaction, even though C-F is the hardest bond to break.",
        prov(f"Gasteiger charge on C-X: F {charge['f']:.3f}, I {charge['i']:.3f}", sec, LG_CONVENTION),
        pair(nm(S4("fdnb"), N4("fdnb"), "X = F"), nm(S4("idnb"), N4("idnb"), "X = I")),
        level=2, concepts=("ewg_edg_rubric",), convention=LG_CONVENTION)

    c, _ = site(pfnb)
    forms = anion_forms(meisenheimer(pfnb, c, "[O]C"))
    o_form = [k for k, a, f in forms if f.GetAtomWithIdx(a).GetSymbol() == "O"]
    b0 = step2[0] if step2 else ("", "", [], "", [])
    back = "o" if b0[1] == "fromLonePair" and seq_element(before, b0[2][0]) == "O" and b0[2][0].startswith("on") else None
    mcq(MECH, "u4-mech-restore", "Step 2 rebuilds the ring and pushes out F. Choose the pair that moves first.",
        [("o", "The lone pair on the nitro O⁻", "The pair parked on oxygen in step 1 comes back to make N=O, and the relay runs backwards to the C-F carbon."),
         ("ome", "A lone pair on the OCH₃ oxygen", "That O has already used a pair to bond to the ring. It stays put in step 2."),
         ("f", "A lone pair on F", "F's pairs leave with it; they do not push. The C-F bond pair is the last to move, onto F.")],
        back, "o",
        "Step 2 is step 1 run backwards. The O⁻ pair returns, the ring's double bonds come back, and the C-F pair leaves with fluoride.",
        prov(f"seq-snar step 2, first arrow {b0[0]} ({b0[1]} on {b0[2]})", sec),
        structure(o_form[0] if o_form else pfnb, "", "the complex, charge on O", check=False), level=2, concepts=MEIS_CONCEPTS)

    pc, _ = site(pcnb)
    held = {n.GetSymbol() for n in meisenheimer(pcnb, pc, "[O]C").GetAtomWithIdx(pc).GetNeighbors()}
    cc, cx = site(cb)
    ar = aryne(cb, cc, cx, ortho_h(cb, cc)[0])
    both = "right" if {"Cl", "O"} <= held and "Cl" not in ar and "N" not in ar else None
    mcq(MECH, "u4-mech-bz-order", "Put SNAr and benzyne side by side, event by event.",
        [("right", "SNAr: add, then leave. Benzyne: leave, then add.", "SNAr's intermediate holds both groups on one carbon, so the nucleophile came first. The aryne holds neither, so the halide went first."),
         ("swap", "SNAr: leave, then add. Benzyne: add, then leave.", "That is each route run backwards. SNAr needs the acceptor to hold the charge while both groups sit on the carbon."),
         ("same", "Both: add first, then leave", "Benzyne cannot add first, because with no acceptor the ring has nowhere to put the charge.")],
        both, "right",
        "SNAr adds then leaves, because the acceptor holds the charge while both groups are on the carbon. Benzyne leaves then adds, because with no acceptor the ring must lose H and halide first.",
        prov("Rule 4 complex carries Cl and OCH3; rule 3 aryne carries neither Cl nor N", sec),
        pair(nm(pcnb, N4("pcnb"), "with NaOCH₃"), nm(cb, N4("cb"), "with NaNH₂")), level=2, concepts=SNAR_CONCEPTS)


# Held 30 Nov under HELD_NODE (u4-exam) for a cited source (UNIT-4-PLAN, ASK: CF3); both CF3 items
# play again since 5 Dec (see held_items below). The owner still has to confirm the p-CF3 entry.
# 6 Dec 2026 (critic round 2): the 1953 DOI (10.1021/ja01109a523) is the chlorobenzene-1-14C communication
# (title read from Crossref, no abstract on record), so the earlier "abstract" text was not from it. The
# substituted-halobenzene study is Roberts et al. 1956 (DOI 10.1021/ja01584a025, title from Crossref). Its
# text was not read here, so the answer rests on rule 3, and the paper is named as the place to check it.
ROBERTS_1953 = ("product set from rule 3 (both ends of the one aryne); the place to check it is J. D. Roberts, C. W. Vaughan, "
                "L. A. Carlsmith, D. A. Semenow, J. Am. Chem. Soc. 1956, 78, 611, 'Orientation in Aminations of Substituted "
                "Halobenzenes' (doi 10.1021/ja01584a025; title confirmed by Crossref, text not read, ASK owner to confirm the "
                "p-CF3 entry). The 1953 communication (75, 3290) covers chlorobenzene-1-14C only")


def held_items() -> None:
    """
    The two CF3 items, held 30 Nov for a source. 5 Dec 2026 (orgo2-dec04): both play again.
    u4-act-cf3 is rewritten to ask only what the model derives (can the charge reach an O), with no rate claim.
    u4-route-cf3 keeps its rule 3 benzyne set; 6 Dec its citation was corrected to Roberts 1956 (text not read, ASK).
    """
    sec = OS_SNAR
    s = "FC(F)(F)c1ccc(Cl)cc1"
    name = "1-chloro-4-(trifluoromethyl)benzene"
    pcnb = S4("pcnb")
    reach = {k: bool(charge_sites(x, site(x)[0], "[O]C")["groups"]) for k, x in (("no2", pcnb), ("cf3", s), ("h", S4("cb")))}
    mcq(ACT, "u4-act-cf3", "Methoxide adds at each C-Cl carbon. Find the ring where the minus can sit on an O.",
        [("no2", "1-Chloro-4-nitrobenzene", "The N=O bond of the para NO₂ takes the pair, so one form puts the minus on an oxygen."),
         ("cf3", "1-Chloro-4-(trifluoromethyl)benzene", "CF₃ pulls through sigma bonds, but it has no multiple bond, so the pair cannot move onto it."),
         ("h", "Chlorobenzene", "With no group para to Cl, the minus stays on ring carbons.")],
        "no2" if reach == {"no2": True, "cf3": False, "h": False} else None, "no2",
        "Only a group with a multiple bond to O or N can take the pair. NO₂ has one and CF₃ does not, so only the nitro ring gives a form with the minus on oxygen.",
        prov(f"Rule 1 and the rule 4 walk on each ring: groups reached {reach}. No rate is claimed for the CF3 ring", sec),
        reagent("C[O-]", "NaOCH₃"),
        tiles={"no2": nm(pcnb, N4("pcnb")), "cf3": nm(s, name), "h": nm(S4("cb"), N4("cb"))},
        level=2, concepts=SNAR_CONCEPTS)

    A = {"p": "Nc1ccc(C(F)(F)F)cc1", "m": "Nc1cccc(C(F)(F)F)c1"}
    sets = {"both": [A["p"], A["m"]], "p": [A["p"]], "none": []}
    mcq(ROUTE, "u4-route-cf3", "Add NaNH₂ to 1-chloro-4-(trifluoromethyl)benzene. Pick what forms.",
        [("both", "3- and 4-(trifluoromethyl)aniline", "CF₃ is not an acceptor, so the direct swap is shut, but amide can make the aryne. NH₂ adds to either end."),
         ("p", "Only 4-(trifluoromethyl)aniline", "That is the direct swap, which needs an acceptor. Benzyne gives both ends."),
         ("none", "No reaction", "Amide is a strong enough base for benzyne, and both carbons beside Cl carry an H.")],
        key_set(sets, outcome(s, "NaNH2")), "both",
        "With no true acceptor, NaNH₂ takes the benzyne route, and the aryne's two ends give two anilines.",
        prov(f"Rule 3 product set; {ROBERTS_1953}", OS_BZ),
        structure(s, name, f"{name} + NaNH₂"),
        level=2, concepts=BZ_CONCEPTS,
        tiles={**SET({k: v for k, v in sets.items() if v}, {A["p"]: "4-(trifluoromethyl)aniline", A["m"]: "3-(trifluoromethyl)aniline"}),
               "none": nm(s, name, f"{name}, unchanged")})


# ---------------------------------------------------------------------------
# The three section quizzes (UNIT-4-PLAN "u4-quiz-a/b/c", built 30 Nov 2026), in
# Unit 1's shape: a quiz is a map node with role "quiz" whose pool plays as one
# in-a-row run (beats/practice/pools.ts). Every item is L2 or L3, mixes that
# section's ideas, carries the plan's two spaced items, and asks nothing a lesson
# before it has not taught. Drafts, like every entry here.
# ---------------------------------------------------------------------------
QA, QB, QC = "u4-quiz-a", "u4-quiz-b", "u4-quiz-c"
SYN_STEP["oh"] = lambda s: snar(s, "[OH]") or [s]


def phenoxide_reaches_nitro_o(phenol: str) -> bool:
    """
    The Unit 2 walk on a phenoxide: the O minus pushes into the ring (O=C, the
    ring pair onto the next carbon), then anion_forms carries it on. True when
    some form puts the moving pair on a nitro oxygen.
    """
    m = mol(phenol)
    ring = set(ring_of(m))
    o = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O" and a.GetTotalNumHs() == 1][0]
    c = [n.GetIdx() for n in m.GetAtomWithIdx(o).GetNeighbors() if n.GetIdx() in ring][0]
    rw = fixed(m)
    Chem.Kekulize(rw, clearAromaticFlags=True)
    j = [b.GetOtherAtomIdx(c) for b in rw.GetAtomWithIdx(c).GetBonds()
         if b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtomIdx(c) in ring][0]
    rw.GetBondBetweenAtoms(o, c).SetBondType(Chem.BondType.DOUBLE)
    rw.GetBondBetweenAtoms(c, j).SetBondType(Chem.BondType.SINGLE)
    set_h(rw, o, -1)
    rw.GetAtomWithIdx(j).SetFormalCharge(-1)
    start = rw.GetMol()
    Chem.SanitizeMol(start, KEKULE_FLAGS)
    start.SetIntProp("moving", j)
    for _, a, f in anion_forms(start, kekule=True):
        atom = f.GetAtomWithIdx(a)
        if atom.GetSymbol() == "O" and any(n.GetSymbol() == "N" for n in atom.GetNeighbors()):
            return True
    return False


def quiz_a() -> None:
    """Section 1: SNAr. u4-snar, u4-meisenheimer, u4-activation, u4-lg-order."""
    sec = OS_SNAR
    ome = reagent("C[O-]", "NaOCH₃")
    which = {"p": ("O=Cc1ccc(Cl)cc1", "4-chlorobenzaldehyde"), "m": ("O=Cc1cccc(Cl)c1", "3-chlorobenzaldehyde"),
             "me": (S4("pct"), N4("pct")), "cb": (S4("cb"), N4("cb"))}
    reacts = [k for k, (s, _) in which.items() if snar_sites(s)]
    mcq(QA, "u4-qa-which-reacts", "Only one of these aryl chlorides reacts with NaOCH₃.",
        [("p", "4-Chlorobenzaldehyde", "CHO is para to Cl, and its C=O can take the ring's extra pair onto oxygen. That makes it an acceptor in the right place."),
         ("m", "3-Chlorobenzaldehyde", "CHO is an acceptor, but here it sits meta to Cl. The charge never reaches its carbon."),
         ("me", "1-Chloro-4-methylbenzene", "CH₃ has no multiple bond to O or N, so it cannot take the pair."),
         ("cb", "Chlorobenzene", "Nothing on this ring can hold the charge, so methoxide has no way in.")],
        reacts[0] if len(reacts) == 1 else None, "p",
        "An acceptor needs a multiple bond to O or N, and it must sit ortho or para to the halogen. Only 4-chlorobenzaldehyde has both.",
        prov("Rules 1 and 2: acceptor test and o/p relation at each C-Cl carbon", sec), ome,
        tiles={k: nm(s, n) for k, (s, n) in which.items()}, level=2, concepts=SNAR_CONCEPTS)

    pcb = "O=Cc1ccc(Cl)cc1"
    c, _ = site(pcb)
    info = charge_sites(pcb, c, "[O]C")
    where = "op_o" if info["ring"] == {"ortho", "para"} and info["groups"] else None
    mcq(QA, "u4-qa-where", "Methoxide adds at C-Cl of 4-chlorobenzaldehyde. Find where the minus can sit.",
        [("op_o", "Ortho and para carbons, and the C=O oxygen", "The minus starts beside the attacked carbon and hops to the para carbon, which holds CHO. From there it moves onto the C=O oxygen."),
         ("op", "Ortho and para carbons only", "The para carbon carries CHO, and its C=O takes the pair one step further, onto oxygen."),
         ("m_o", "Meta carbons, and the C=O oxygen", "The minus never lands on a meta carbon. It visits only the carbons ortho and para to the attacked one.")],
        where, "op_o",
        "The charge lands on the carbons ortho and para to the attacked carbon. When one of them holds an acceptor, the charge moves on to its oxygen, here the aldehyde O.",
        prov(f"Rule 4 walk on 4-chlorobenzaldehyde: ring relations {sorted(info['ring'])}, groups reached {len(info['groups'])}", sec),
        structure(pcb, "4-chlorobenzaldehyde", "4-chlorobenzaldehyde + ⁻OCH₃"), level=2, concepts=MEIS_CONCEPTS)

    tie = "O=[N+]([O-])c1ccc(Cl)cc1F"
    opts = {"f": "COc1cc(Cl)ccc1[N+](=O)[O-]", "cl": "COc1ccc([N+](=O)[O-])c(F)c1", "none": tie}
    mcq(QA, "u4-qa-lg-tie", "4-Chloro-2-fluoro-1-nitrobenzene meets one equivalent of NaOCH₃.",
        [("f", "OCH₃ in place of F", "F is ortho to NO₂ and Cl is para, so both carbons are activated. With activation tied, F's carbon adds methoxide faster."),
         ("cl", "OCH₃ in place of Cl", "Cl is activated too, by the para NO₂. But with the activation tied, the C-F carbon is the more electron poor one, so it reacts first."),
         ("none", "No reaction", "NO₂ is ortho to F and para to Cl, so both carbons are activated.")],
        key_in(opts, snar(tie, "[O]C")), "f",
        "Check activation first: each halogen has one acceptor ortho or para. That is a tie, so the halogen order decides, and F goes first.",
        prov("Rule 2: both halogens have one o/p acceptor; tie broken by Gasteiger charge", sec, LG_CONVENTION),
        structure(tie, "4-chloro-2-fluoro-1-nitrobenzene", "4-chloro-2-fluoro-1-nitrobenzene + NaOCH₃"),
        tiles={"f": nm(opts["f"], "4-chloro-2-methoxy-1-nitrobenzene"), "cl": nm(opts["cl"], "2-fluoro-4-methoxy-1-nitrobenzene"),
               "none": nm(tie, "4-chloro-2-fluoro-1-nitrobenzene", "No reaction")},
        level=2, concepts=SNAR_CONCEPTS, convention=LG_CONVENTION)

    pcnb, cb = S4("pcnb"), S4("cb")
    eas = u3.eas_major(NB, "NO2")
    flips = "flip" if eas and snar(pcnb, "[O]C") and not snar(cb, "[O]C") else None
    mcq(QA, "u4-qa-space-u3-eas", "In Unit 3, NO₂ made nitrobenzene slow in EAS. Here it lets methoxide in.",
        [("flip", "EAS needs electrons; SNAr needs room for them", "In EAS the ring gives electrons to E⁺, so a group that pulls them slows it. In SNAr the ring takes an extra pair, so the same pull helps."),
         ("same", "NO₂ slows both, just less in SNAr", "Chlorobenzene alone does not react with methoxide at all. The para NO₂ is what lets this ring react."),
         ("gives", "NO₂ gives electrons in SNAr", "NO₂ always pulls electrons. What changes is whether the ring needs to give them or take them.")],
        flips, "flip",
        "A withdrawing group slows EAS, where the ring must give electrons, and speeds SNAr, where the ring must take them. Same group, opposite job.",
        prov("u3_pools.eas_major on nitrobenzene (Unit 3, deactivated and meta); rule 2: 1-chloro-4-nitrobenzene activated, chlorobenzene not", OS_EAS),
        pair(nm(NB, "nitrobenzene", "EAS, Unit 3"), nm(pcnb, N4("pcnb"), "SNAr, with NaOCH₃")), level=2, concepts=SNAR_CONCEPTS)

    fdnb = S4("fdnb")
    fc, _ = site(fdnb)
    cx = meisenheimer(fdnb, fc, "[O]C")
    sp3 = cx.GetAtomWithIdx(fc).GetHybridization() == Chem.HybridizationType.SP3
    arom = any(a.GetIsAromatic() for a in cx.GetAtoms())
    mcq(QA, "u4-qa-why-not-aromatic", "Methoxide has added to 1-fluoro-2,4-dinitrobenzene. Decide if the ring is still aromatic.",
        [("no", "No, one ring carbon is now sp³", "The attacked carbon holds both F and OCH₃, so it is sp³ and has no p orbital. The ring of p orbitals is broken."),
         ("yes", "Yes, the ring still has six pi electrons", "Counting electrons is not enough. They must circle an unbroken ring of p orbitals, and the sp³ carbon breaks it."),
         ("nitro", "Yes, the nitro groups keep it aromatic", "The nitro groups hold the charge, but they cannot give the sp³ carbon a p orbital.")],
        "no" if sp3 and not arom else None, "no",
        "Adding the nucleophile turns one ring carbon sp³, which breaks the loop of p orbitals. That lost aromaticity is why the first step is slow.",
        prov("RDKit hybridisation and aromaticity perception on the rule 4 complex", sec),
        structure(Chem.MolToSmiles(cx), "", "the complex, before F leaves", check=False), level=2, concepts=("resonance_delocalisation",))

    mf = "Fc1cccc([N+](=O)[O-])c1"
    opts = {"none": mf, "sub": "COc1cccc([N+](=O)[O-])c1", "nitro": "COc1cccc(F)c1"}
    mcq(QA, "u4-qa-meta-trap", "1-Fluoro-3-nitrobenzene meets NaOCH₃. F is the fastest SNAr halogen.",
        [("none", "No reaction", "NO₂ sits meta to F, so the charge from added methoxide never reaches it. With no activation, the halogen order does not matter."),
         ("sub", "OCH₃ in place of F", "F reacts fastest only once its carbon is activated. A meta NO₂ does not activate it."),
         ("nitro", "OCH₃ in place of NO₂", "Here F, not NO₂, is the group that could leave, and with no activation even F stays.")],
        "none" if not snar(mf, "[O]C") else None, "none",
        "Activation comes first, the halogen order second. A meta NO₂ never holds the charge, so even fluorine stays put.",
        prov("Rule 2: the C-F carbon has no o/p acceptor", sec),
        structure(mf, "1-fluoro-3-nitrobenzene", "1-fluoro-3-nitrobenzene + NaOCH₃"),
        tiles={"none": nm(mf, "1-fluoro-3-nitrobenzene", "No reaction"), "sub": nm(opts["sub"], "1-methoxy-3-nitrobenzene"),
               "nitro": nm(opts["nitro"], "1-fluoro-3-methoxybenzene")},
        level=2, concepts=SNAR_CONCEPTS)

    p_ph, m_ph = "Oc1ccc([N+](=O)[O-])cc1", "Oc1cccc([N+](=O)[O-])c1"
    pic = "o" if phenoxide_reaches_nitro_o(p_ph) and not phenoxide_reaches_nitro_o(m_ph) and op_acceptors(pcnb, site(pcnb)[0]) == 1 else None
    mcq(QA, "u4-qa-space-u2-phenol", "4-Nitrophenol is a stronger acid than 3-nitrophenol (Unit 2). One picture fits SNAr too.",
        [("o", "From para, the minus can reach a nitro O", "In 4-nitrophenoxide and in the SNAr complex alike, the extra pair travels round the ring onto the para NO₂'s oxygen. From meta it never gets there."),
         ("any", "NO₂ pulls the same from any position", "Its pull through bonds does reach meta, but only o/p lets the pair sit on NO₂'s oxygen. That is the bigger effect in both cases."),
         ("gives", "A para NO₂ gives the ring electrons", "NO₂ pulls electrons from every position. Para is where it can also take the pair by resonance.")],
        pic, "o",
        "One rubric covers both. A group takes a ring's extra pair by resonance only from ortho or para, so para NO₂ steadies both the phenoxide and the SNAr complex.",
        prov("Unit 2 phenoxide walk (u2-phenol, u2t-ewg-nitrophenol): the para NO2 oxygen is reached, the meta one is not; rule 2 for the SNAr side. "
             "Acid strength stated as stronger or weaker only, as Unit 2 teaches it", OS_EAS),
        pair(nm(p_ph, "4-nitrophenol", "stronger acid"), nm(m_ph, "3-nitrophenol", "weaker acid")), level=2,
        concepts=("ewg_edg_rubric", "resonance_delocalisation"))

    ans = snar(fdnb, "[NH]CC")
    draw(QA, "u4-qa-draw", "Draw what ethylamine, CH₃CH₂NH₂, makes from 1-fluoro-2,4-dinitrobenzene.",
         "The ring is on the board. Find the activated halogen first.",
         structure(fdnb, N4("fdnb"), "1-fluoro-2,4-dinitrobenzene + CH₃CH₂NH₂"),
         ans[0] if ans else fdnb, "N-ethyl-2,4-dinitroaniline",
         "F has NO₂ ortho and para to it, so its carbon is activated. Ethylamine's N takes F's place and loses an H, and both nitro groups stay.",
         "Look for the halogen with nitro groups ortho and para to it. The N goes on that carbon.",
         "An amine does SNAr like methoxide does: its N bonds where the halogen was, and the acceptors stay to hold the charge.",
         prov("Rule 2: the C-F carbon has two o/p acceptors; F swapped for NHCH2CH3", sec),
         [("nitro", "CCNc1ccc(F)c([N+](=O)[O-])c1", "the para nitro group swapped out",
           "Here the nitro groups hold the charge and F is the group that leaves. Swap the fluorine.")],
         start=fdnb, concepts=SNAR_CONCEPTS)


def quiz_b() -> None:
    """Section 2: benzyne. u4-benzyne, u4-bz-regio, u4-route (side quests u4-isotope and u4-dow are not assumed)."""
    sec = OS_BZ
    # 30 Nov fix round: was 1-bromo-3-methoxybenzene. OCH3 biases which H leaves and which end NH2 takes
    # (the real product is mostly 3-methoxyaniline), so a rule 3 count would teach a wrong number.
    # A methyl group pulls too weakly to bias the aryne, like the ethyl in u4-reg-match.
    ma = "Cc1cccc(Br)c1"
    check_name(canon(ma), "1-bromo-3-methylbenzene", "u4-qb-count")
    n = len(outcome(ma, "NaNH2"))
    mcq(QB, "u4-qb-count", "Count the methylanilines 1-bromo-3-methylbenzene gives with NaNH₂.",
        [("three", "Three", "Both carbons beside C-Br hold an H, so two different arynes form. Each has two ends, and one product turns up from both, which leaves three."),
         ("two", "Two", "That counts one aryne. The H on the other side of C-Br gives a second one."),
         ("four", "Four", "Two arynes with two ends make four additions, but two of them put NH₂ on the old C-Br carbon and give the same aniline.")],
        {3: "three", 2: "two", 4: "four"}.get(n), "three",
        "Count in two moves: each H beside the halogen gives an aryne, and each aryne has two ends. Then strike any product that repeats.",
        prov(f"Rule 3: {n} distinct products. Product set only; ratios are not modelled or claimed", sec),
        structure(ma, "1-bromo-3-methylbenzene", "1-bromo-3-methylbenzene + NaNH₂"), level=2, concepts=BZ_CONCEPTS)

    pccn = S4("pccn")
    opts = {"snar": "COc1ccc(C#N)cc1", "cine": "COc1cccc(C#N)c1", "none": pccn}
    mcq(QB, "u4-qb-route", "4-Chlorobenzonitrile is warmed with NaOCH₃.",
        [("snar", "4-Methoxybenzonitrile", "C≡N is para to Cl and can take the pair onto N, so the route is SNAr. OCH₃ takes Cl's own carbon."),
         ("cine", "3-Methoxybenzonitrile", "OCH₃ one carbon over is the benzyne pattern. Methoxide cannot make an aryne, and with an acceptor para it has no need to."),
         ("none", "No reaction", "C≡N is an acceptor para to Cl, so SNAr is open even to methoxide.")],
        key_in(opts, outcome(pccn, "NaOCH3")), "snar",
        "Look for an acceptor first. C≡N para to Cl opens SNAr, so methoxide swaps the Cl on the same carbon.",
        prov("Rules 1 and 2: C≡N is an acceptor, para to Cl", OS_SNAR),
        structure(pccn, N4("pccn"), "4-chlorobenzonitrile + NaOCH₃"),
        tiles={"snar": nm(opts["snar"], "4-methoxybenzonitrile"), "cine": nm(opts["cine"], "3-methoxybenzonitrile"),
               "none": nm(pccn, N4("pccn"), "No reaction")},
        level=2, concepts=("ewg_edg_rubric",))

    dip = "CC(C)c1cccc(C(C)C)c1Br"
    opts = {"none": dip, "ipso": "CC(C)c1cccc(C(C)C)c1N", "h": "CC(C)c1cccc(C(C)C)c1"}
    mcq(QB, "u4-qb-no-h", "2-Bromo-1,3-diisopropylbenzene meets NaNH₂, a very strong base.",
        [("none", "No reaction", "Both carbons beside C-Br carry an isopropyl group, so amide finds no H to remove. No aryne, and no acceptor for SNAr."),
         ("ipso", "2,6-Diisopropylaniline", "NH₂ where Br was needs an aryne or an acceptor. This ring has neither."),
         ("h", "1,3-Diisopropylbenzene", "Nothing here swaps Br for an H. Without an aryne, Br stays.")],
        "none" if not outcome(dip, "NaNH2") else None, "none",
        "A strong base is not enough. Benzyne also needs an H on a carbon beside the halogen, and here both are taken.",
        prov("Rule 3: the ortho C-H set is empty; rule 2: no acceptor", sec),
        structure(dip, "2-bromo-1,3-diisopropylbenzene", "2-bromo-1,3-diisopropylbenzene + NaNH₂"),
        tiles={"none": nm(dip, "2-bromo-1,3-diisopropylbenzene", "No reaction"), "ipso": nm(opts["ipso"], "2,6-diisopropylaniline"),
               "h": nm(opts["h"], "1,3-diisopropylbenzene")},
        level=2, concepts=BZ_CONCEPTS)

    cdnb = S4("cdnb")
    dc, dx = site(cdnb)
    opts = {"snar": "Oc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "cine": cine(cdnb, dc, dx, ortho_h(cdnb, dc)[0], "[OH]"), "none": cdnb}
    mcq(QB, "u4-qb-space-activation", "1-Chloro-2,4-dinitrobenzene goes into NaOH, then H₃O⁺.",
        [("snar", "2,4-Dinitrophenol", "Nitro groups sit ortho and para to Cl, so this is SNAr. OH takes Cl's own carbon and the pattern is kept."),
         ("cine", "OH one carbon over from Cl", "That is where benzyne could put OH. With two acceptors on the right carbons, SNAr wins and keeps OH on the C-Cl carbon."),
         ("none", "No reaction", "Two o/p nitro groups make this ring very easy to attack, even with hydroxide.")],
        key_in(opts, outcome(cdnb, "NaOH")), "snar",
        "Check for acceptors before thinking about benzyne. Ortho and para NO₂ send the ring down the SNAr route, so OH replaces Cl on the same carbon.",
        prov("Rule 2: the C-Cl carbon has two o/p acceptors; Cl swapped for OH", OS_SNAR),
        structure(cdnb, N4("cdnb"), "1-chloro-2,4-dinitrobenzene + NaOH, then H₃O⁺"),
        tiles={"snar": nm(opts["snar"], "2,4-dinitrophenol"), "cine": nm(opts["cine"], "3,5-dinitrophenol", "OH one carbon over from Cl"),
               "none": nm(cdnb, N4("cdnb"), "No reaction")},
        level=2, concepts=SNAR_CONCEPTS)

    lab = "Br[14c]1ccccc1"
    rels = {label_relation(p) for p in outcome(lab, "NaNH2")}
    mcq(QB, "u4-qb-label", "The circled carbon of this bromobenzene is ¹⁴C, a marked carbon. Add NaNH₂.",
        [("two", "On C-N in part, beside C-N in the rest", "The aryne joins the marked carbon to its neighbour. NH₂⁻ adds to either end, so the mark ends up on C-N or next to it."),
         ("ipso", "Always on the C-N carbon", "That is what a direct swap would give. Benzyne has two ends, and NH₂⁻ can add to either."),
         ("ortho", "Always on the carbon beside C-N", "NH₂⁻ can add at the marked end too, which puts the mark on C-N.")],
        "two" if rels == {"ipso", "ortho"} else None, "two",
        "The aryne spans the old C-Br carbon and its neighbour, and NH₂⁻ adds to either end. So the marked carbon turns up in two places.",
        prov(f"Rule 3 with isotopes kept: label relations to C-N {sorted(rels)}. Where, not how much", sec),
        structure(lab, "", "bromobenzene, circled C is ¹⁴C", check=False, marks=[labelled_atom(lab)]), level=2, concepts=BZ_CONCEPTS)

    pbt = S4("pbt")
    ok = outcome(pbt, "NaNH2") and not outcome(pbt, "NaOCH3")
    mcq(QB, "u4-qb-why-base", "NaNH₂ turns 1-bromo-4-methylbenzene into anilines. NaOCH₃ leaves it alone.",
        [("base", "Only amide can pull the H beside Br", "The benzyne route starts by removing a ring H next to the halogen. Amide is a strong enough base; methoxide is not."),
         ("nu", "Methoxide is a poor nucleophile", "Methoxide is a good nucleophile, and it does SNAr on activated rings. Base strength is what it lacks here."),
         ("acc", "CH₃ activates the ring for amide", "CH₃ is not an acceptor, so SNAr is shut for both reagents. Amide goes the benzyne way.")],
        "base" if ok else None, "base",
        "With no acceptor, only benzyne is left, and benzyne starts with a base taking a ring H. Amide is strong enough to do that and methoxide is not.",
        prov("Rules 2 and 3: no acceptor; NaNH2 counts as a benzyne base and methoxide does not", sec, BZ_BASE),
        structure(pbt, N4("pbt"), "1-bromo-4-methylbenzene"), level=2, concepts=BZ_CONCEPTS, convention=BZ_BASE)

    idnb, fdnb = S4("idnb"), S4("fdnb")
    same = snar(idnb, "[OH]") and snar(fdnb, "[OH]") and canon(snar(idnb, "[OH]")[0]) == canon(snar(fdnb, "[OH]")[0])
    slower = ipso_charge(fdnb, site(fdnb)[0]) > ipso_charge(idnb, site(idnb)[0])
    mcq(QB, "u4-qb-space-lg", "1-Iodo- and 1-fluoro-2,4-dinitrobenzene each meet NaOH, then H₃O⁺.",
        [("slow", "Same phenol, made more slowly from the iodide", "Both give 2,4-dinitrophenol by SNAr. Addition is the slow step, and I makes its carbon less electron poor than F does."),
         ("fast", "Same phenol, made faster from the iodide", "Iodide leaves best in SN2, but in SNAr the C-X bond breaks after the slow step. F reacts faster."),
         ("bz", "The iodide gives a benzyne mixture", "Both rings have nitro groups ortho and para to the halogen, so both go by SNAr.")],
        "slow" if same and slower else None, "slow",
        "The halogen changes the rate, not the product. Addition sets the rate, so F, which makes its carbon most electron poor, beats I.",
        prov("Rule 2 product for each; Gasteiger charge on C-X orders the rate", OS_SNAR, LG_CONVENTION),
        pair(nm(idnb, N4("idnb"), "X = I"), nm(fdnb, N4("fdnb"), "X = F")), level=2, concepts=SNAR_CONCEPTS, convention=LG_CONVENTION)

    s = "Cc1ccc(C)c(Br)c1"
    got = outcome(s, "NaNH2")
    if len(got) != 1:
        fail(f"u4-qb-draw: expected one aniline, got {got}")
        got = [s]
    draw(QB, "u4-qb-draw", "Draw what NaNH₂ makes from 2-bromo-1,4-dimethylbenzene.",
         "Find the H beside C-Br, make the aryne, then check its two ends.",
         structure(s, "2-bromo-1,4-dimethylbenzene", "2-bromo-1,4-dimethylbenzene + NaNH₂"),
         got[0], "2,5-dimethylaniline",
         "Only one carbon beside C-Br has an H, so one aryne forms. Each of its ends sits next to a CH₃, so NH₂ on either end gives the same aniline.",
         "One neighbour of C-Br holds CH₃. The aryne must use the other one.",
         "Benzyne gives one product only when the aryne's two ends are alike. Here the two methyl groups make them alike.",
         prov("Rule 3: one aryne, and both ends give one product", sec),
         [], start=s, concepts=BZ_CONCEPTS)


def quiz_c() -> None:
    """Section 3: using it. u4-predict, u4-synthesis, u4-mechanism, with one item spaced from each earlier section."""
    sec = OS_SNAR
    pcnb = S4("pcnb")
    opts = {"ipso": "Oc1ccc([N+](=O)[O-])cc1", "cine": "Oc1cccc([N+](=O)[O-])c1", "nitro": "Oc1ccc(Cl)cc1"}
    mcq(QC, "u4-qc-pred-1", "Predict the product: 1-chloro-4-nitrobenzene, NaOH with heat, then H₃O⁺.",
        [("ipso", "4-Nitrophenol", "NO₂ is para to Cl, so hydroxide takes Cl's carbon by SNAr. Acid then turns the phenoxide into the phenol."),
         ("cine", "3-Nitrophenol", "OH one carbon over is the benzyne pattern. With a para acceptor, SNAr keeps OH on the C-Cl carbon."),
         ("nitro", "4-Chlorophenol", "Here NO₂ holds the charge and Cl is the group that leaves.")],
        key_in(opts, outcome(pcnb, "NaOH")), "ipso",
        "Find the activated halogen and put the nucleophile on its carbon. Every other group stays where it was.",
        prov("Rule 2: the C-Cl carbon has a para acceptor; Cl swapped for OH", sec),
        structure(pcnb, N4("pcnb"), "1. NaOH, heat  2. H₃O⁺"),
        tiles={"ipso": nm(opts["ipso"], "4-nitrophenol"), "cine": nm(opts["cine"], "3-nitrophenol"), "nitro": nm(opts["nitro"], "4-chlorophenol")},
        level=2, concepts=SNAR_CONCEPTS)

    pfnb = S4("pfnb")
    eas = u3.eas_major(pfnb, "NO2")
    opts = {"eas": "O=[N+]([O-])c1ccc(F)c([N+](=O)[O-])c1", "swap": "O=[N+]([O-])c1ccc([N+](=O)[O-])cc1", "near": "O=[N+]([O-])c1ccc(F)cc1[N+](=O)[O-]"}
    mcq(QC, "u4-qc-eas-or-snar", "1-Fluoro-4-nitrobenzene is treated with HNO₃ and H₂SO₄.",
        [("eas", "NO₂ added beside F", "HNO₃/H₂SO₄ makes NO₂⁺, an electrophile, so the ring loses an H (EAS). F sends it ortho to itself and NO₂ sends it meta to itself: the same carbon."),
         ("swap", "NO₂ in place of F", "Swapping the halogen is SNAr, which needs a nucleophile. NO₂⁺ is an electrophile."),
         ("near", "NO₂ added beside the first NO₂", "NO₂ sends an electrophile meta to itself, never to the carbon next to it.")],
        key_in(opts, eas), "eas",
        "Read the reagent first. An electrophile replaces a ring H by EAS, and Unit 3's directing rules place it. Only a nucleophile swaps the halogen.",
        prov("u3_pools.eas_major (Unit 3's directing rules) for HNO3/H2SO4", OS_EAS),
        structure(pfnb, N4("pfnb"), "1-fluoro-4-nitrobenzene + HNO₃, H₂SO₄"),
        tiles={"eas": nm(opts["eas"], "1-fluoro-2,4-dinitrobenzene"), "swap": nm(opts["swap"], "1,4-dinitrobenzene"),
               "near": nm(opts["near"], "4-fluoro-1,2-dinitrobenzene")},
        level=2, concepts=("ewg_edg_rubric",))

    fbn = "N#Cc1ccc(F)cc1"
    tgt = "CN(C)c1ccc(C#N)cc1"
    cands = {"dma": DIMETHYLAMINE, "ome": "[O]C", "nh2": "[NH2]"}
    hits = [k for k, f in cands.items() if snar(fbn, f) and canon(snar(fbn, f)[0]) == canon(tgt)]
    mcq(QC, "u4-qc-reagent", "Find the reagent that turned 4-fluorobenzonitrile into this product.",
        [("dma", "Dimethylamine", "The new group is N with two CH₃ on it, sitting where F was. Dimethylamine's N brings exactly that."),
         ("ome", "NaOCH₃", "Methoxide would put OCH₃ where F was. The new group here is bonded through N."),
         ("nh2", "NaNH₂", "Amide would leave NH₂ on the ring. The new N here carries two CH₃ groups.")],
        hits[0] if len(hits) == 1 else None, "dma",
        "To find the reagent, read what is new on the ring. The nucleophile sits where the halogen was, so N(CH₃)₂ came from dimethylamine.",
        prov("Rule 2 run with each candidate; only one rebuilds the product", sec),
        pair(nm(fbn, "4-fluorobenzonitrile", "start"), nm(tgt, "4-(dimethylamino)benzonitrile", "product")),
        tiles={"dma": nm("CNC", "N-methylmethanamine", "dimethylamine"), "ome": nm("C[O-].[Na+]", "sodium methoxide", "NaOCH₃"),
               "nh2": nm("[NH2-].[Na+]", "sodium amide", "NaNH₂")},
        level=2, concepts=SNAR_CONCEPTS)

    ipc = "CC(C)c1ccc(Cl)cc1"
    A = {"p": "CC(C)c1ccc(N)cc1", "m": "CC(C)c1cccc(N)c1", "o": "CC(C)c1ccccc1N"}
    sets = {"mp": [A["m"], A["p"]], "p": [A["p"]], "om": [A["o"], A["m"]]}
    mcq(QC, "u4-qc-space-bz", "Predict what 1-chloro-4-isopropylbenzene gives with NaNH₂.",
        [("mp", "3- and 4-isopropylaniline", "No acceptor, so amide makes the aryne between C-Cl and a neighbour. NH₂ adds at either end: para or meta to the isopropyl group."),
         ("p", "Only 4-isopropylaniline", "That is the direct swap alone. The aryne's other end gives a second product."),
         ("om", "2- and 3-isopropylaniline", "The aryne spans the old C-Cl carbon and its neighbour, which are para and meta to the isopropyl group.")],
        key_set(sets, outcome(ipc, "NaNH2")), "mp",
        "With no acceptor and a very strong base, the route is benzyne. One aryne, two ends, two products. This asks which form, not how much of each.",
        prov("Rule 3: product set only; ratios are not modelled or claimed", OS_BZ),
        structure(ipc, "1-chloro-4-isopropylbenzene", "1-chloro-4-isopropylbenzene + NaNH₂"), level=2, concepts=BZ_CONCEPTS,
        tiles=SET(sets, {A["o"]: "2-isopropylaniline", A["m"]: "3-isopropylaniline", A["p"]: "4-isopropylaniline"}))

    prod = snar(pfnb, PIPERIDINE)[0]
    starts = {"p": (pfnb, N4("pfnb")), "m": ("Fc1cccc([N+](=O)[O-])c1", "1-fluoro-3-nitrobenzene"), "o": ("Fc1ccccc1[N+](=O)[O-]", "1-fluoro-2-nitrobenzene")}
    hits = [k for k, (s, _) in starts.items() if snar(s, PIPERIDINE) and canon(snar(s, PIPERIDINE)[0]) == canon(prod)]
    mcq(QC, "u4-qc-sm", "Piperidine made this product by SNAr. Find the fluoride it started from.",
        [("p", "1-Fluoro-4-nitrobenzene", "NO₂ is para to F, so that carbon is activated, and the ring N lands exactly where F was, para to NO₂."),
         ("m", "1-Fluoro-3-nitrobenzene", "NO₂ is meta to F here, so the charge never reaches it and there is no SNAr."),
         ("o", "1-Fluoro-2-nitrobenzene", "This one reacts too, but it puts the ring N ortho to NO₂. The product has it para.")],
        hits[0] if len(hits) == 1 else None, "p",
        "Work backwards. The new group sits where an activated halogen was, so the start had F where the ring N is now, para to NO₂.",
        prov("Rule 2 run forward on each candidate; only one gives the product", sec),
        structure(prod, "1-(4-nitrophenyl)piperidine", "product, made with piperidine"),
        tiles={k: nm(s, n) for k, (s, n) in starts.items()}, level=2, concepts=SNAR_CONCEPTS)

    cb = S4("cb")
    cl_first = u3.eas_major(cb, "NO2")
    no2_first = u3.eas_major(NB, "Cl")
    direct = "direct" if canon(pcnb) in map(canon, cl_first) and no2_first and not any(snar_sites(x) for x in no2_first) else None
    mcq(QC, "u4-qc-why-order", "On the way from benzene to 4-nitrophenol, Cl must go on before NO₂.",
        [("direct", "Cl sends NO₂ para, where the swap needs it", "Cl directs the next group ortho or para to itself. NO₂ first would send Cl meta, and a meta NO₂ cannot switch SNAr on."),
         ("block", "NO₂ first stops chlorination", "Nitrobenzene can still be chlorinated. The Cl just lands meta, the wrong place for the swap."),
         ("oh", "OH must go on before NO₂", "Hydroxide needs NO₂ already para to Cl, or the swap does not run.")],
        direct, "direct",
        "Work backwards from the swap. SNAr needs NO₂ ortho or para to Cl, and only putting Cl on first directs NO₂ there.",
        prov("u3_pools.eas_major: chlorobenzene nitrates o/p, nitrobenzene chlorinates meta; rule 2 on each result", OS_EAS),
        pair(nm(cb, N4("cb"), "Cl first"), nm(NB, "nitrobenzene", "NO₂ first")), level=2, concepts=SNAR_CONCEPTS)

    ocnb = S4("ocnb")
    oc, _ = site(ocnb)
    om = mol(ocnb)
    nitro_c = [a for a in acceptor_carbons(om)][0]
    forms = anion_forms(meisenheimer(ocnb, oc, "[O]C"))
    on_o = [k for k, a, f in forms if f.GetAtomWithIdx(a).GetSymbol() == "O"]
    on_nc = [k for k, a, f in forms if a == nitro_c]
    on_para = [k for k, a, f in forms if a < om.GetNumAtoms() and a in set(ring_of(om)) and relation(om, oc, a) == "para"]
    if not (len(on_o) == 1 and len(on_nc) == 1 and len(on_para) == 1):
        fail(f"u4-qc-oxygen-form: forms O {len(on_o)}, nitro carbon {len(on_nc)}, para {len(on_para)}")
        on_o, on_nc, on_para = [ocnb], ["C" + ocnb], ["CC" + ocnb]
    fopts = {"o": on_o[0], "c": on_nc[0], "p": on_para[0]}
    mcq(QC, "u4-qc-oxygen-form", "1-Chloro-2-nitrobenzene and ⁻OCH₃ form a complex. Pick its major resonance structure.",
        [("o", "Minus on a nitro oxygen", "Oxygen is more electronegative than carbon, so the charge is steadiest there. This is the form the exam wants drawn."),
         ("c", "Minus on the carbon holding NO₂", "This form is one arrow short. The N=O pair can still move the charge onto oxygen."),
         ("p", "Minus on the para carbon", "This structure contributes, but its charge is on carbon. Oxygen holds it better.")],
        "o" if fopts["o"] in on_o else None, "o",
        "The major resonance structure has the minus on a nitro oxygen, because oxygen holds a negative charge better than carbon. Draw that one.",
        prov("Rule 4 walk on 1-chloro-2-nitrobenzene: one form each with the pair on O, on the nitro carbon and on the para carbon. The plan's MCQ fallback for u4-qc-mech", sec),
        structure(ocnb, N4("ocnb"), "1-chloro-2-nitrobenzene + ⁻OCH₃"),
        tiles={"o": named(fopts["o"], "", "minus on O", check=False), "c": named(fopts["c"], "", "minus on the NO₂ carbon", check=False),
               "p": named(fopts["p"], "", "minus on the para carbon", check=False)},
        level=2, concepts=MEIS_CONCEPTS)

    mf = "Fc1cccc([N+](=O)[O-])c1"
    mc, _ = site(mf)
    mi = charge_sites(mf, mc, "[O]C")
    mcq(QC, "u4-qc-space-meis", "Push step 1's arrows for methoxide on 1-fluoro-3-nitrobenzene, NO₂ meta to F.",
        [("ring", "They stop on ring carbons; NO₂ never gets it", "The relay reaches only the carbons ortho and para to the attacked one. NO₂ sits on a meta carbon, so no arrow can push the pair onto its oxygen."),
         ("o", "They carry the minus onto a nitro O", "That needs NO₂ on a carbon the minus visits. From meta, the relay never lands on its carbon."),
         ("nc", "They stop on the carbon holding NO₂", "The meta carbon is the one the relay skips every time.")],
        "ring" if not mi["groups"] and "meta" not in mi["ring"] else None, "ring",
        "The arrows can only hand the pair to an acceptor that sits ortho or para. Meta leaves the charge on carbon, which is why a meta NO₂ does not switch SNAr on.",
        prov(f"Rule 4 walk on 1-fluoro-3-nitrobenzene: ring relations {sorted(mi['ring'])}, groups reached {len(mi['groups'])}", sec),
        structure(mf, "1-fluoro-3-nitrobenzene", "1-fluoro-3-nitrobenzene + ⁻OCH₃"), level=2, concepts=MEIS_CONCEPTS)

    target = canon("Oc1ccc([N+](=O)[O-])cc1")
    orders = {"right": ["chlorinate", "nitrate", "oh"], "nitro": ["nitrate", "chlorinate", "oh"], "early": ["chlorinate", "oh", "nitrate"]}
    hits = [k for k, o in orders.items() if target in run_route(BENZENE, o)]
    mcq(QC, "u4-qc-syn", "Plan benzene to 4-nitrophenol in three steps, keeping the para isomer.",
        [("right", "Cl₂/FeCl₃; HNO₃/H₂SO₄; NaOH, heat, H₃O⁺", "Cl first sends NO₂ ortho or para. Keep the para isomer, and hydroxide can swap the Cl because NO₂ sits para to it."),
         ("nitro", "HNO₃/H₂SO₄; Cl₂/FeCl₃; NaOH, heat, H₃O⁺", "NO₂ first sends Cl meta, and a meta NO₂ cannot activate the swap. The route stalls."),
         ("early", "Cl₂/FeCl₃; NaOH, heat, H₃O⁺; HNO₃/H₂SO₄", "Hydroxide meets chlorobenzene before any acceptor is on the ring, so no swap happens.")],
        hits[0] if len(hits) == 1 else None, "right",
        "Plan backwards from the swap: the step before it must leave NO₂ para to Cl, and only Cl put on first directs NO₂ there.",
        prov("each order run through u3_pools.eas_major and rule 2 (NaOH). The plan's synthesis-gap form waits on beats/synthesis", OS_EAS),
        pair(nm(BENZENE, "benzene", "start"), nm(target, "4-nitrophenol", "target")), level=2, concepts=SNAR_CONCEPTS)


PLAY_ORDER: dict[str, list[str]] = {
    "u4-snar": ["u4-snar-meet", "u4-snar-meet-steps", "u4-snar-amine", "u4-snar-why-not-sn2", "u4-snar-sanger", "u4-snar-oh", "u4-snar-vs-eas",
                "u4-snar-draw-ome"],
    "u4-meisenheimer": ["u4-meis-meet", "u4-meis-sites", "u4-meis-why-o", "u4-meis-oxygen", "u4-meis-sp3", "u4-meis-ortho", "u4-meis-aromatic"],
    ACT: ["u4-act-meet", "u4-snar-which", "u4-snar-acceptor", "u4-snar-meta-out", "u4-meis-dinitro", "u4-act-why-meta", "u4-meis-meta",
          "u4-act-cf3", "u4-act-dinitro-meta", "u4-snar-two-cl", "u4-act-ladder", "u4-act-draw-me"],
    "u4-benzyne": ["u4-bz-meet", "u4-bz-first", "u4-bz-why-base", "u4-bz-aryne", "u4-bz-no-h", "u4-bz-vs-snar", "u4-bz-draw-tbu"],
    REG: ["u4-reg-meet", "u4-bz-pct", "u4-reg-why-two-ends", "u4-bz-oct", "u4-bz-mct-count", "u4-reg-anisole", "u4-reg-match", "u4-reg-draw"],
    ROUTE: ["u4-route-meet", "u4-route-why", "u4-route-trap", "u4-route-diethyl", "u4-route-cf3", "u4-exam-match-route", "u4-route-draw"],
    PRED: ["u4-pred-meet", "u4-pred-amine", "u4-pred-why", "u4-pred-reagent", "u4-pred-eas-or-snar", "u4-pred-sm", "u4-pred-draw"],
    SYN: ["u4-syn-meet", "u4-syn-why-order", "u4-syn-separate", "u4-syn-order", "u4-syn-wrong-order", "u4-syn-draw",
          "u4-syn-route-nitroanisole", "u4-syn-route-anisidine"],
    MECH: ["u4-mech-meet", "u4-mech-count", "u4-mech-why-relay", "u4-mech-which-slow", "u4-mech-restore", "u4-mech-bz-order"],
    # Quizzes mix the section's ideas (no idea three times running); the drawing plays last.
    QA: ["u4-qa-which-reacts", "u4-qa-where", "u4-qa-lg-tie", "u4-qa-space-u3-eas", "u4-qa-why-not-aromatic", "u4-qa-meta-trap",
         "u4-qa-space-u2-phenol", "u4-qa-draw"],
    QB: ["u4-qb-count", "u4-qb-route", "u4-qb-no-h", "u4-qb-space-activation", "u4-qb-label", "u4-qb-why-base", "u4-qb-space-lg", "u4-qb-draw"],
    QC: ["u4-qc-pred-1", "u4-qc-eas-or-snar", "u4-qc-reagent", "u4-qc-space-bz", "u4-qc-sm", "u4-qc-why-order", "u4-qc-oxygen-form",
         "u4-qc-space-meis", "u4-qc-syn"],
}
# The map's order (side quests beside the lesson they hang on), so pools.ts reads top to bottom.
# 30 Nov 2026: the plan's three sections, each closed by its quiz; Dow hangs on u4-bz-regio now.
NODE_ORDER = ["u4-snar", "u4-meisenheimer", ACT, "u4-lg-order", QA, "u4-benzyne", "u4-isotope", REG, "u4-dow", ROUTE, QB,
              PRED, SYN, MECH, QC, HELD_NODE]


def entry_id(e: dict) -> str:
    return e["beat"]["id"] if e.get("__match__") else e["id"]


def arrange() -> None:
    for node, order in PLAY_ORDER.items():
        got = [entry_id(e) for e in POOLS.get(node, [])]
        if sorted(got) != sorted(order):
            fail(f"{node}: PLAY_ORDER lists {sorted(set(order) ^ set(got))} that the pool does not match")
            continue
        POOLS[node].sort(key=lambda e: order.index(entry_id(e)))
    extra = [n for n in POOLS if n not in NODE_ORDER]
    if extra:
        fail(f"nodes missing from NODE_ORDER: {extra}")
    ordered = {n: POOLS[n] for n in NODE_ORDER if n in POOLS}
    POOLS.clear()
    POOLS.update(ordered)


# ---------------------------------------------------------------------------
# u4-exam: ladders and a board for the checkpoint. The activation ladder and the
# route board play in u4-snar and u4-benzyne since 23 Oct (top-25 #14); the
# halogen ladder stays unwired, because it grades Cl strictly above Br on a
# Gasteiger gap the audit doubts (an owner call)
# ---------------------------------------------------------------------------

def exam_items() -> None:
    sec = OS_SNAR
    cards = [
        ("f", "F", S4("fdnb"), N4("fdnb"), "F is the most electronegative, so the attacked carbon is most electron poor. Addition is fastest there."),
        ("cl", "Cl", S4("cdnb"), N4("cdnb"), "Less pull than F, more than Br."),
        ("br", "Br", S4("bdnb"), N4("bdnb"), "Br pulls weakly, so addition is slow even though Br leaves well."),
        ("i", "I", S4("idnb"), N4("idnb"), "Least pull, slowest addition. Its good leaving ability does not help."),
    ]
    ladder("u4-exam", "u4-lg-ladder", cards, lambda s: -ipso_charge(s, site(s)[0]),
           "Rank by SNAr rate with NaOCH₃, fastest first.",
           "Each is a 1-X-2,4-dinitrobenzene, and only X changes.",
           "ring_activation", ("Fastest", "Slowest"),
           "Rank the 1-halo-2,4-dinitrobenzenes (F, Cl, Br, I) by rate of SNAr with methoxide, fastest first.",
           ("F, Cl, Br, I, which follows how hard each halogen pulls.", "Addition is the slow step, so the more electronegative halogen, which makes its carbon more electron poor, reacts faster.",
            "Look at how hard each halogen pulls on the carbon the nucleophile attacks, since that sets the rate of addition."),
           [("reversed", ["i", "br", "cl", "f"], "ordering_is_reversed",
             ("The SN2 leaving-group order.", "In SNAr the C-X bond breaks in the fast step, so leaving ability does not set the rate.", "Put F first.")),
            ("cl-up", ["cl", "f", "br", "i"], "ordering_one_adjacent_pair_swapped",
             ("You put Cl above F.", "Fluorine pulls hardest, so its carbon takes the nucleophile fastest.", "Compare F and Cl by electronegativity."))],
           "SNAr rate follows halogen electronegativity, which gives F > Cl > Br > I.",
           prov("Gasteiger charge on each C-X carbon orders the ladder", sec, LG_CONVENTION),
           ("ewg_edg_rubric",), "nucleophilic_aromatic_substitution")

    cards = [
        ("tri", "three NO₂", S4("ctnb"), N4("ctnb"), "Two ortho and one para nitro group give the anion three oxygen forms."),
        ("di", "two NO₂", S4("cdnb"), N4("cdnb"), "One ortho and one para nitro group give two oxygen forms."),
        ("mono", "one NO₂", S4("pcnb"), N4("pcnb"), "One para nitro group gives one oxygen form."),
        ("none", "no NO₂", S4("cb"), N4("cb"), "Nothing to take the charge. No SNAr under these conditions."),
    ]
    # Plays in u4-activation's lesson since 30 Nov (plan 4 Nov), where it fills the order slot.
    ladder(ACT, "u4-act-ladder", cards, lambda s: -op_acceptors(s, site(s)[0]),
           "Rank by SNAr rate with hydroxide, fastest first.",
           "Count the nitro groups ortho or para to Cl.",
           "ring_activation", ("Fastest", "Slowest"),
           "Rank chloro-trinitro, chloro-dinitro, chloro-nitro benzene and chlorobenzene by SNAr rate, fastest first.",
           ("Trinitro, dinitro, nitro, then chlorobenzene, so the more o/p nitro groups, the faster.", "Each o/p nitro group gives the Meisenheimer complex one more place to hold the charge, so the anion is steadier and forms faster.",
            "Count the nitro groups ortho or para to the C-Cl carbon, because only those can take the charge."),
           [("reversed", ["none", "mono", "di", "tri"], "ordering_is_reversed",
             ("The right ladder read from the slow end.", "Each extra acceptor steadies the anion. A steadier anion forms faster.", "Put the most nitrated ring first.")),
            ("di-up", ["di", "tri", "mono", "none"], "ordering_one_adjacent_pair_swapped",
             ("You put dinitro above trinitro.", "The third nitro group adds another oxygen form.", "Count o/p nitro groups on each."))],
           "Each ortho or para acceptor speeds SNAr, because it gives the Meisenheimer complex one more place to hold the charge.",
           prov("Rule 2: o/p acceptor count at the C-Cl carbon orders the ladder", sec, "rate rises with the count of o/p acceptors"),
           ("ewg_edg_rubric", "resonance_delocalisation"), "nucleophilic_aromatic_substitution")

    def describe(smi: str, reagent: str) -> str:
        got = outcome(smi, reagent)
        if snar_sites(smi):
            return "SNAr, one product"
        if not got:
            return "no reaction"
        return "benzyne, one product" if len(got) == 1 else f"benzyne, {len(got)} products"

    pairs = [
        ("snar", "1-chloro-4-nitrobenzene + NaOCH₃", "SNAr, one product", "Methoxide swaps in at the C-Cl carbon because the para nitro group activates it.", describe(S4("pcnb"), "NaOCH3")),
        ("bz2", "4-chlorotoluene + NaNH₂", "benzyne, 2 products", "With no acceptor, amide makes the aryne and NH₂ adds to either end.", describe(S4("pct"), "NaNH2")),
        ("bz1", "chlorobenzene + NaNH₂", "benzyne, one product", "Both ends give aniline because the aryne's two ends are equivalent.", describe(S4("cb"), "NaNH2")),
        ("none", "2-bromo-m-xylene + NaNH₂", "no reaction", "With no H beside C-Br there is no aryne, and with no acceptor there is no SNAr.", describe(S4("bxyl"), "NaNH2")),
    ]
    # Plays in u4-route's lesson since 30 Nov (plan 4 Nov), where it fills the connect slot: SNAr, benzyne or nothing.
    match(ROUTE, "u4-exam-match-route", "Match each reaction to its route and result.",
          "Look for an o/p acceptor first, then for an H beside the halogen.", pairs,
          "When an acceptor is present the route is SNAr, because the acceptor can hold the negative charge. Without one, benzyne needs both a strong base and an ortho H; a ring with neither does nothing.",
          prov("Rules 2 and 3 applied to each pair", OS_BZ), ("ewg_edg_rubric", "carbanion_stability"))
    # Plan 8g retags this board to L2 alone, but buildMatchBoard plays pool boards at level 1 and throws
    # on a board that does not declare it, so it keeps [1, 2] until the engine plays boards at level 2.


def build() -> None:
    node_snar()
    node_meisenheimer()
    node_lg_order()
    node_benzyne()
    node_isotope()
    node_dow()
    snar_more()
    meis_more()
    benzyne_more()
    node_activation()
    node_bz_regio()
    node_route()
    node_predict()
    node_synthesis()
    node_mechanism()
    held_items()
    exam_items()
    quiz_a()
    quiz_b()
    quiz_c()
    # 5 Dec 2026 (orgo2-dec04, piece units-4-5): three drawings, two route questions, the chosen 20-item exam.
    import u4_dec04
    u4_dec04.build_all(sys.modules[__name__])
    arrange()
    check_names()
    for node, entries in POOLS.items():
        if node != "u4-exam" and not 6 <= len(entries) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.6:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 4 (nucleophilic aromatic substitution and benzyne) problem pools, a DRAFT.
 * GENERATED by scripts/u4_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (an acceptor test,
 * ring path relations, a Meisenheimer resonance walk, aryne graph edits and
 * Gasteiger charges, all through RDKit; every plain name read back by OPSIN),
 * and the script refuses to write this file when an authored key disagrees
 * with what it derived. Where an answer rests on an authored convention RDKit
 * cannot check (the F > Cl > Br > I rate order, the isotope 50:50, the Dow
 * process through benzyne), the entry's provenance says so.
 *
 * The activation ladder (u4-act-ladder) plays in u4-snar's lesson and the
 * route board (u4-exam-match-route) in u4-benzyne's, since the 23 Oct audit
 * (top-25 #14). U4_UNWIRED keeps the halogen ladder under `u4-exam`, which is
 * not a map node, so NOTHING PLAYS IT: it grades Cl strictly above Br on a
 * Gasteiger gap the audit doubts, and wiring it is an owner decision.
 *
 * The three section quizzes (u4-quiz-a, -b, -c, 30 Nov 2026) are pools here
 * too, in Unit 1's quiz shape: each map node plays its pool as one run.
 *
 * Ladders are built with createProblem and createOrderingAnswer exactly as
 * content/u2/pools.ts does; match boards go through buildMatchBoard, the
 * same adapter the shipped boards use, so a bad board throws at import time.
 */
import {
  createOrderingAnswer,
  createProblem,
  type CurriculumCauseId,
  type TopicId,
} from "@blueberry/curriculum";
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import { buildMatchBoard } from "../../beats/match/spec";
import type { SortContent } from "../../beats/sort/ladders";
import type { BeatShapeCauseId, ConceptId, MatchBeat, SortBeat, SortCriterion } from "../../beats/types";
import type { PoolEntry, UnitPools } from "../u1/types";
'''


def ladder_helpers() -> str:
    """The ladder() and match() helpers, the same text content/u2/pools.ts carries."""
    src = (REPO / "src" / "game" / "content" / "u2" / "pools.ts").read_text(encoding="utf-8")
    start = src.index("interface Expl {")
    end = src.index("export const U2_POOLS")
    body = src[start:end]
    return body.replace('"u2-pool"', '"u4-pool"')


def ts(value) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2)


def emit_table(name: str, nodes: list[str], doc: str) -> list[str]:
    out = [doc, f"export const {name}: UnitPools = {{"]
    for node in nodes:
        entries = POOLS[node]
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            if e.get("__ladder__"):
                spec = {k: v for k, v in e.items() if k != "__ladder__" and v is not None}
                out.append("    ladder(" + ts(spec).replace("\n", "\n    ") + "),")
            elif e.get("__match__"):
                spec = {k: v for k, v in e.items() if k != "__match__"}
                out.append("    match(" + ts(spec).replace("\n", "\n    ") + "),")
            else:
                out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    return out


def emit() -> str:
    out = [HEADER, ladder_helpers()]
    lessons = [n for n in POOLS if n != "u4-exam"]
    out += emit_table("U4_POOLS", lessons, "/** Lesson pools keyed by map node id. Each lesson plays its MCQs (beats/practice/pools.ts). */")
    out += emit_table("U4_UNWIRED", ["u4-exam"], "/** Ladders and boards drafted for the checkpoint. Nothing plays them yet: see the header. */")
    import u4_dec04
    out.append("/** The Unit 4 exam's 20 chosen entries (UNIT-4-PLAN, 5 Dec 2026), one list per stage, never a side quest. */")
    out.append("export const U4_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u4_dec04.EXAM_SOURCES) + ");" + chr(10))
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U4_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U4_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U4_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def main() -> int:
    global COLLECT
    COLLECT = True
    try:
        build()
    except Exception:  # the collecting pass runs on placeholder structures; only the names matter
        pass
    COLLECT = False
    prefetch_opsin()
    reset()
    build()
    if FAILURES:
        print("REFUSED. Nothing written:")
        for f in FAILURES:
            print("  " + f)
        return 1
    text = emit()
    if EM_DASH in text:
        print("REFUSED: an em dash reached the output")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    total = 0
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
        total += len(entries)
    print(f"total: {total}")
    print("answer slot spread: " + ", ".join(f"{s}: {CORRECT_INDEX.count(s)}" for s in range(4)))
    print("entries resting on an authored convention:")
    for k, v in CONVENTIONS.items():
        print(f"  {k}: {v}")
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
