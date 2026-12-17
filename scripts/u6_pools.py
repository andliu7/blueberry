"""
Unit 6 (spectroscopy and structure determination) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u6_pools.py
Writes:  src/game/content/u6/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u4_pools.py: the figure, naming, entry and emit helpers are
copied from it unchanged. Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the fifty answers. Nothing below is a
spectrum value from memory: every number a student sees is counted off the
molecular graph or computed from RDKit's isotope table.

1. Degrees of unsaturation, two ways that must agree. From the formula:
   (2C + 2 + N - H - X) / 2, halogens counted as H, O and S ignored. From
   the structure: rings (RDKit ring count) plus pi bonds (bond order minus
   one, summed over the Kekule form). A disagreement refuses the run.

2. Equivalent atoms. Two atoms are equivalent when RDKit's canonical ranking
   with ties unbroken (CanonicalRankAtoms, breakTies=False) gives them the
   same rank on the molecule with explicit H. That is TOPOLOGICAL symmetry.
   It misses diastereotopic H and cis/trans H on a C=C, so every NMR molecule
   is refused unless it has no stereocentre and no non-aromatic C=C.

3. 1H NMR. Signals: one per equivalence class of C-H hydrogens. Integration:
   H per class, reduced. Multiplicity: the n + 1 rule, n = the H on carbons
   bonded to this H's carbon that are not in its own class (first order, all
   J taken equal, O-H and N-H not counted: conventions, flagged).

4. 13C and DEPT. Signals: one per equivalence class of carbons. DEPT reads
   the H count on each carbon. What DEPT-90 and DEPT-135 show (CH only; CH and
   CH3 up, CH2 down, C absent) is the definition of the experiment, flagged
   as a convention on each entry that uses it.

5. Mass spectrometry. Isotope masses and abundances come from RDKit's
   periodic table (Chem.GetPeriodicTable), a cited dataset, and the script
   checks each element's listed abundances sum to 100. The molecular ion
   cluster is the full convolution over every atom, binned by mass number.
   The nominal molecular ion is the cluster's lightest-isotope peak.

6. 2D NMR, as graph distances. COSY: H classes on bonded carbons (H-C-C-H).
   HSQC: each H-bearing carbon class to its own H. HMBC: H to carbons two or
   three bonds away (topological distance 1 or 2 from the H's carbon). The
   bond counts are what the experiments are defined by (convention, flagged).

7. Conjugation (u6-uv). The largest set of pi bonds joined through single
   bonds RDKit marks conjugated, on the Kekule form. That a longer conjugated
   system absorbs at a longer wavelength is the HOMO-LUMO trend Unit 1
   teaches, flagged as a convention. No lambda max number is shown anywhere:
   Woodward-Fieser increments are recall, not derivable, so they are left
   out (see the owner report).

u6-ir. Its items rest on band positions quoted from OpenStax sections 12.8,
19.14, 20.8 and 21.10 (see ir_items); the owner signed the numbers off on
24 Oct 2026 and they play in the u6-ir lesson. LEFT OUT: alpha-cleavage and McLafferty (named
fragmentations RDKit cannot decide), and chemical shift values. See the
owner report.

CHECKED AGAINST: nothing yet. Each provenance names the OpenStax chapter the
owner should read it against; this run did not read it.
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
import tempfile
from fractions import Fraction
from math import gcd
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import Descriptors, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u6" / "pools.ts"

SCRIPT = "scripts/u6_pools.py"


def book(section: str) -> str:
    return f"Textbook check still owed: OpenStax Organic Chemistry {section} (CC BY-NC-SA), not read in this run"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u6_opsin_"))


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
    unit = sum(lengths) / len(lengths)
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
    return f"{SCRIPT}: {what}. {book(section)}.{tail}"


def mcq(node: str, id: str, prompt: str, options: list[tuple[str, str, str]], derived: str | None,
        correct: str, explanation: str, provenance: str, visual: dict, tiles: dict | None = None,
        brief: str | None = None, level: int = 1, concepts: tuple[str, ...] = ("ewg_edg_rubric",),
        convention: str | None = None) -> None:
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
    if not id.startswith("u6-"):
        fail(f"{id}: ids start u6-")
    IDS.add(id)
    ids = [o for o, _, _ in options]
    if len(set(ids)) != len(ids):
        fail(f"{id}: two options share an id")
    if correct in ids:
        CORRECT_INDEX.append(ids.index(correct))
    beat = {"kind": "mcq", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level], "prompt": prompt}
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
        "problemId": "u6-pool-" + id,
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
          explanation: str, provenance: str, concepts: tuple[str, ...], levels: tuple[int, ...] = (1, 2)) -> None:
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
        "levels": list(levels),
        "presentation": "columns",
        "prompt": prompt,
        "brief": brief,
        "pairs": [{"id": pid, "left": left, "right": right, "why": why} for pid, left, right, why, _ in pairs],
    }
    POOLS.setdefault(node, []).append({"__match__": True, "beat": beat, "explanation": explanation, "provenance": provenance})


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
# The Unit 6 model: counts off the molecular graph, RDKit's isotope table
# ---------------------------------------------------------------------------

HALOGENS = {"F", "Cl", "Br", "I"}
WORD = {0: "Zero", 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight"}
SPLIT = {1: "Singlet", 2: "Doublet", 3: "Triplet", 4: "Quartet", 5: "Quintet", 6: "Sextet", 7: "Septet"}
SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def atom_counts(smi: str) -> dict[str, int]:
    m = Chem.AddHs(mol(smi))
    out: dict[str, int] = {}
    for a in m.GetAtoms():
        out[a.GetSymbol()] = out.get(a.GetSymbol(), 0) + 1
    return out


def pretty(smi: str) -> str:
    """The formula with Unicode subscripts, for prompts (C₆H₁₀)."""
    return formula(smi).translate(SUB)


def fig_formula(smi: str) -> str:
    """The formula in the figure label syntax (C_6H_{10})."""
    return re.sub(r"(\d+)", lambda g: "_" + (g.group(1) if len(g.group(1)) == 1 else "{" + g.group(1) + "}"), formula(smi))


def saturated_h(smi: str) -> int:
    """H count of the saturated, acyclic compound with the same C and N (halogens counted as H)."""
    c = atom_counts(smi)
    return 2 * c.get("C", 0) + 2 + c.get("N", 0)


def dou_formula(smi: str) -> int:
    c = atom_counts(smi)
    h = c.get("H", 0) + sum(c.get(x, 0) for x in HALOGENS)
    twice = saturated_h(smi) - h
    if twice % 2:
        fail(f"{smi}: odd H deficit {twice}")
    return twice // 2


def dou_structure(smi: str) -> int:
    m = Chem.Mol(mol(smi))
    Chem.Kekulize(m, clearAromaticFlags=True)
    pi = sum(int(b.GetBondTypeAsDouble()) - 1 for b in m.GetBonds())
    return m.GetRingInfo().NumRings() + pi


def dou(smi: str) -> int:
    a, b = dou_formula(smi), dou_structure(smi)
    if a != b:
        fail(f"{smi}: degrees of unsaturation from the formula {a}, from the structure {b}")
    return a


def nmr_mol(smi: str) -> Chem.Mol:
    """The molecule with explicit H, refused when topological symmetry would miscount (rule 2)."""
    m = mol(smi)
    centres = Chem.FindMolChiralCenters(m, includeUnassigned=True, useLegacyImplementation=False)
    if centres:
        fail(f"{smi}: has a stereocentre, so its CH2 H may be diastereotopic")
    for b in m.GetBonds():
        if b.GetBondType() == Chem.BondType.DOUBLE and not b.GetIsAromatic():
            ends = (b.GetBeginAtom(), b.GetEndAtom())
            if all(a.GetSymbol() == "C" for a in ends):
                fail(f"{smi}: has a C=C, whose cis and trans H topology cannot tell apart")
    return Chem.AddHs(m)


def ranks(m: Chem.Mol) -> list[int]:
    return list(Chem.CanonicalRankAtoms(m, breakTies=False))


def h_classes(smi: str) -> dict[int, list[int]]:
    """C-H hydrogens grouped by equivalence: rank -> H atom indices."""
    m = nmr_mol(smi)
    r = ranks(m)
    out: dict[int, list[int]] = {}
    for a in m.GetAtoms():
        if a.GetSymbol() == "H" and a.GetNeighbors()[0].GetSymbol() == "C":
            out.setdefault(r[a.GetIdx()], []).append(a.GetIdx())
    return out


def h_signals(smi: str) -> int:
    return len(h_classes(smi))


def c_classes(smi: str) -> dict[int, list[int]]:
    m = nmr_mol(smi)
    r = ranks(m)
    out: dict[int, list[int]] = {}
    for a in m.GetAtoms():
        if a.GetSymbol() == "C":
            out.setdefault(r[a.GetIdx()], []).append(a.GetIdx())
    return out


def c_signals(smi: str) -> int:
    return len(c_classes(smi))


def ratio(smi: str) -> str:
    """Integration, largest first, reduced: '3 : 1'."""
    sizes = sorted((len(v) for v in h_classes(smi).values()), reverse=True)
    g = 0
    for s in sizes:
        g = gcd(g, s)
    return " : ".join(str(s // g) for s in sizes)


def class_of_carbon(smi: str, c: int) -> int:
    m = nmr_mol(smi)
    return ranks(m)[[n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() == "H"][0]]


def neighbours_h(smi: str, c: int) -> int:
    """n for the n + 1 rule: H on bonded carbons, outside this H's own class (rule 3)."""
    m = nmr_mol(smi)
    r = ranks(m)
    mine = class_of_carbon(smi, c)
    n = 0
    for nb in m.GetAtomWithIdx(c).GetNeighbors():
        if nb.GetSymbol() != "C":
            continue
        n += sum(1 for h in nb.GetNeighbors() if h.GetSymbol() == "H" and r[h.GetIdx()] != mine)
    return n


def split(smi: str, c: int) -> str:
    return SPLIT[neighbours_h(smi, c) + 1]


def h_on(smi: str, c: int) -> int:
    return mol(smi).GetAtomWithIdx(c).GetTotalNumHs()


def dept135(smi: str, c: int) -> str:
    n = h_on(smi, c)
    return "Absent" if n == 0 else "Points down" if n == 2 else "Points up"


def quaternary_classes(smi: str) -> int:
    m = nmr_mol(smi)
    return sum(1 for atoms in c_classes(smi).values() if m.GetAtomWithIdx(atoms[0]).GetTotalNumHs(includeNeighbors=True) == 0)


def has_ch(smi: str) -> bool:
    return any(a.GetSymbol() == "C" and a.GetTotalNumHs() == 1 for a in mol(smi).GetAtoms())


# Rule 6: 2D NMR as graph distances.

def cosy_partners(smi: str, c: int) -> set[int]:
    """Carbons (heavy atom indices) whose H couple to the H on carbon c through H-C-C-H."""
    m = mol(smi)
    mine = class_of_carbon(smi, c)
    out = set()
    for nb in m.GetAtomWithIdx(c).GetNeighbors():
        if nb.GetSymbol() == "C" and nb.GetTotalNumHs() > 0 and class_of_carbon(smi, nb.GetIdx()) != mine:
            out.add(nb.GetIdx())
    return out


def cosy_pairs(smi: str) -> int:
    """Distinct pairs of H classes that show a COSY cross peak."""
    m = mol(smi)
    pairs = set()
    for a in m.GetAtoms():
        if a.GetSymbol() == "C" and a.GetTotalNumHs() > 0:
            for p in cosy_partners(smi, a.GetIdx()):
                pairs.add(frozenset((class_of_carbon(smi, a.GetIdx()), class_of_carbon(smi, p))))
    return len(pairs)


def hsqc_peaks(smi: str) -> int:
    m = nmr_mol(smi)
    return sum(1 for atoms in c_classes(smi).values() if m.GetAtomWithIdx(atoms[0]).GetTotalNumHs(includeNeighbors=True) > 0)


def hmbc_targets(smi: str, c: int) -> set[int]:
    """Carbons two or three bonds from the H on carbon c (graph distance 1 or 2 from c)."""
    d = Chem.GetDistanceMatrix(mol(smi))
    m = mol(smi)
    return {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and d[c][a.GetIdx()] in (1, 2)}


# Rule 5: mass spectrometry from RDKit's isotope table.

PT = Chem.GetPeriodicTable()
ISOTOPES = {"H": (1, 2), "C": (12, 13), "N": (14, 15), "O": (16, 17, 18), "F": (19,), "S": (32, 33, 34, 36),
            "Cl": (35, 37), "Br": (79, 81), "I": (127,)}


def check_isotope_table() -> None:
    for el, nums in ISOTOPES.items():
        total = sum(PT.GetAbundanceForIsotope(el, n) for n in nums)
        if abs(total - 100) > 0.1:
            fail(f"isotope list for {el} sums to {total:.3f} percent, not 100")


def cluster(smi: str) -> dict[int, float]:
    """The molecular ion cluster: mass number -> relative abundance, tallest is 100."""
    dist = {0: 1.0}
    for el, n in atom_counts(smi).items():
        if el not in ISOTOPES:
            fail(f"{smi}: no isotope list for {el}")
            continue
        for _ in range(n):
            new: dict[int, float] = {}
            for mass, p in dist.items():
                for iso in ISOTOPES[el]:
                    q = p * PT.GetAbundanceForIsotope(el, iso) / 100
                    new[mass + iso] = new.get(mass + iso, 0.0) + q
            dist = {k: v for k, v in new.items() if v > 1e-9}
    top = max(dist.values())
    return {k: 100 * v / top for k, v in sorted(dist.items())}


def m_plus(smi: str) -> int:
    """The nominal molecular ion: the lightest-isotope peak of the cluster."""
    lightest = min(cluster(smi))
    if lightest != round(Descriptors.ExactMolWt(mol(smi))):
        fail(f"{smi}: lightest-isotope ion {lightest} disagrees with the monoisotopic mass")
    return lightest


def rel(smi: str, offset: int) -> float:
    """Height of M + offset as a percent of M."""
    c = cluster(smi)
    m = min(c)
    return 100 * c.get(m + offset, 0.0) / c[m]


def m2_pattern(smi: str) -> str:
    r = rel(smi, 2)
    if r >= 80:
        return "M and M+2 nearly equal"
    if 20 <= r <= 45:
        return "M+2 about a third of M"
    if r < 10:
        return "M+2 small or missing"
    fail(f"{smi}: M+2 is {r:.1f} percent of M, between the bands")
    return "unclassified"


def cluster_text(smi: str) -> str:
    """M, M+2, M+4 as percents of M, rounded: 'M 100, M+2 64, M+4 10'."""
    return f"M 100, M+2 {round(rel(smi, 2))}, M+4 {round(rel(smi, 4))}"


def two_tallest(smi: str) -> str:
    c = cluster(smi)
    a, b = sorted(sorted(c, key=lambda k: -c[k])[:2])
    return f"m/z {a} and {b}"


# Rule 7: conjugation.

def pi_count(smi: str, a: str | None = None, b: str | None = None) -> int:
    """Double bonds in the molecule, optionally only those between elements a and b."""
    n = 0
    for bond in mol(smi).GetBonds():
        if bond.GetBondType() != Chem.BondType.DOUBLE:
            continue
        ends = sorted((bond.GetBeginAtom().GetSymbol(), bond.GetEndAtom().GetSymbol()))
        if a is None or ends == sorted((a, b)):
            n += 1
    return n


def conjugated_pi(smi: str) -> int:
    """Pi bonds in the largest conjugated system (Kekule form, RDKit conjugation flags)."""
    m = Chem.Mol(mol(smi))
    Chem.Kekulize(m, clearAromaticFlags=True)
    pis = [b.GetIdx() for b in m.GetBonds() if b.GetBondTypeAsDouble() >= 2]
    parent = {p: p for p in pis}

    def find(x: int) -> int:
        while parent[x] != x:
            x = parent[x]
        return x

    for b in m.GetBonds():
        if b.GetBondTypeAsDouble() != 1 or not b.GetIsConjugated():
            continue
        touching = [p for p in pis if {m.GetBondWithIdx(p).GetBeginAtomIdx(), m.GetBondWithIdx(p).GetEndAtomIdx()}
                    & {b.GetBeginAtomIdx(), b.GetEndAtomIdx()}]
        for p in touching[1:]:
            parent[find(p)] = find(touching[0])
    sizes: dict[int, int] = {}
    for p in pis:
        sizes[find(p)] = sizes.get(find(p), 0) + 1
    return max(sizes.values(), default=0)


def key_val(values: dict[str, object], derived: object) -> str | None:
    """The one option whose derived value equals the target; None if zero or two do."""
    hits = [o for o, v in values.items() if v == derived]
    return hits[0] if len(hits) == 1 else None


def key_max(values: dict[str, float]) -> str | None:
    best = max(values.values())
    hits = [o for o, v in values.items() if v == best]
    return hits[0] if len(hits) == 1 else None


def formula_visual(smi: str, caption: str) -> dict:
    fig = {"bonds": [], "labels": [{"x": 60.0, "y": 50.0, "t": fig_formula(smi), "size": 20}]}
    check_bounds(fig, smi)
    return {"kind": "structure", "figure": fig, "name": caption}


def cue_visual(text: str, caption: str, size: int = 16) -> dict:
    """
    The stem drawing for a tiled MCQ: a short text cue, no molecule. The tiles
    already draw every option, so a single structure here would be one of the
    options shown again under a plural caption.
    """
    if 0.6 * size * len(text.replace("_", "").replace("{", "").replace("}", "")) > W - 8:
        fail(f"cue {text}: too wide for the figure")
    fig = {"bonds": [], "labels": [{"x": 60.0, "y": 48.0, "t": text, "size": size}]}
    check_bounds(fig, text)
    return {"kind": "structure", "figure": fig, "name": caption}


def tile(smi: str, name: str, caption: str | None = None, **kw) -> dict:
    return named(smi, name, caption, **kw)


S_DOU = "ch. 7 (degree of unsaturation)"
S_MS = "ch. 12 (mass spectrometry)"
S_NMR = "ch. 13 (NMR spectroscopy)"
S_UV = "ch. 14 (conjugated compounds and ultraviolet spectroscopy)"
DOU_C = ("degrees_of_unsaturation",)
NMR_C = ("spectroscopy_nmr",)
MS_C = ("structure_determination",)
UV_C = ("resonance_delocalisation",)

N1 = "first-order splitting by the n + 1 rule, all couplings taken equal"
DEPT = "DEPT-90 shows CH only; DEPT-135 shows CH and CH3 up, CH2 down, and no quaternary C (the experiment's definition)"
COSY = "COSY links H on bonded carbons (H-C-C-H, three bonds)"
HSQC = "HSQC links each H to the carbon it sits on (one bond)"
HMBC = "HMBC links an H to carbons two or three bonds away, and not to its own carbon"
LAMBDA = "more pi bonds in one conjugated system narrows the HOMO-LUMO gap, so lambda max is longer (the Unit 1 MO trend)"

# The lesson the splitting items play in since 30 Nov 2026 (Unit 6 plan, u6-split).
SPLIT_NODE = "u6-split"


# ---------------------------------------------------------------------------
# u6-dou: degrees of unsaturation
# ---------------------------------------------------------------------------

def node_dou() -> None:
    node = "u6-dou"
    sec = S_DOU
    bz = "c1ccccc1"
    mcq(node, "u6-dou-meet-ring", "Count the degrees of unsaturation in one benzene ring.",
        [("4", "Four", "One ring plus three C=C bonds makes four. That is why a formula with four or more degrees hints at a benzene ring."),
         ("3", "Three", "You counted the three C=C bonds but left out the ring. Closing a ring costs two H, the same as a pi bond."),
         ("1", "One", "The ring is one degree. Each of the three C=C bonds adds one more on top."),
         ("6", "Six", "Six is the carbon count. Degrees come from rings plus pi bonds, however many carbons there are.")],
        key_val({"4": 4, "3": 3, "1": 1, "6": 6}, dou(bz)), "4",
        "Each ring and each pi bond is one degree of unsaturation, because each one costs the molecule two H. Benzene has one ring and three C=C, so four.",
        prov("rule 1, rings plus pi bonds on the Kekule form, checked against the formula count", sec),
        structure(bz, "benzene"), brief="A ring and a pi bond each remove two H from the saturated formula.",
        level=0, concepts=DOU_C)

    hexene = "C1=CCCCC1"
    sat = saturated_h(hexene)
    mcq(node, "u6-dou-c6h10", f"For {pretty(hexene)}, count the degrees of unsaturation.",
        [("2", "Two", f"Six carbons saturate at C₆H{str(sat).translate(SUB)}. That leaves four H missing, which is two degrees at two H apiece."),
         ("4", "Four", "Four is the number of missing H, not the degrees. Each ring or pi bond accounts for two of them."),
         ("1", "One", "One degree would be C₆H₁₂. Two more H are gone here, and that takes a second degree."),
         ("5", "Five", f"That halves the ten H in the formula. Start from the saturated count, {sat} H, then halve the gap instead.")],
        key_val({"2": 2, "4": 4, "1": 1, "5": 5}, dou(hexene)), "2",
        "Start from the saturated alkane, CₙH₂ₙ₊₂. Count every two missing H as one ring or one pi bond, since closing a ring or adding a pi bond costs two H.",
        prov("rule 1, formula count, with cyclohexene as the structure check", sec),
        formula_visual(hexene, "formula only"), level=1, concepts=DOU_C)

    brb = "CCCCBr"
    if (saturated_h(brb), atom_counts(brb)["H"]) != (10, 9):
        fail("u6-dou-halogen: the copy says nine H against the alkane's ten")
    mcq(node, "u6-dou-halogen", f"{pretty(brb)} is a bromoalkane. Count its degrees of unsaturation.",
        [("0", "Zero", "Treat the Br as an H. C₄H₉Br then reads as C₄H₁₀, the saturated alkane, with no ring or pi bond to count."),
         ("1", "One", "Leaving the Br out gives nine H against ten, half a degree, which can't be right. A halogen sits where an H would, so C₄H₉Br counts as C₄H₁₀."),
         ("2", "Two", "A Br makes one bond, in a spot an H would otherwise fill. It can't add a ring or a pi bond, so the count stays at the alkane's.")],
        key_val({"0": 0, "1": 1, "2": 2}, dou(brb)), "0",
        "A halogen makes one bond where an H would have been, so count it as an H. C₄H₉Br then counts like C₄H₁₀, the saturated alkane.",
        prov("rule 1, halogen counted as H, with 1-bromobutane as the structure check", sec),
        formula_visual(brb, "formula only"), concepts=DOU_C)

    pyr = "c1ccncc1"
    sat = saturated_h(pyr)
    if (sat - atom_counts(pyr)["H"], atom_counts(pyr)["H"]) != (8, 5):
        fail("u6-dou-nitrogen: the copy says five H, eight short")
    mcq(node, "u6-dou-nitrogen", f"Count the degrees of unsaturation in {pretty(pyr)}, nitrogen included.",
        [("4", "Four", f"With one N, five carbons saturate at {sat} H, one more than usual. Five H is eight short of that, and eight missing H make four degrees."),
         ("3", "Three", "That subtracts the N as if it were a halogen. Nitrogen goes the other way, raising the saturated count by one H."),
         ("5", "Five", f"One too many. With the N counted, the saturated compound has {sat} H, eight more than the formula. That is four degrees, not five.")],
        key_val({"4": 4, "3": 3, "5": 5}, dou(pyr)), "4",
        "A nitrogen makes three bonds, one more than it needs to sit in a chain, so each N adds one H to the saturated count. C₅ with one N saturates at 13 H, while oxygen changes nothing.",
        prov("rule 1, N adds one to the saturated H count, with pyridine as the structure check", sec),
        formula_visual(pyr, "formula only"), level=2, concepts=DOU_C)

    opts = {"one": "CC(C)=O", "ol": "CCCO", "al": "C=CC=O"}
    fits = [k for k, s in opts.items() if formula(s) == "C3H6O"]
    mcq(node, "u6-dou-fit-c3h6o", "Choose the structure with the formula C₃H₆O.",
        [("one", "Propan-2-one", f"Propan-2-one is C₃H₆O with one degree, spent on the C=O. The oxygen itself does not change the count."),
         ("ol", "Propan-1-ol", f"Propan-1-ol is {pretty(opts['ol'])}. With no ring or pi bond it has zero degrees, two H more than C₃H₆O."),
         ("al", "Prop-2-enal", f"Prop-2-enal is {pretty(opts['al'])}. Its C=C and C=O make two degrees, so it has two H too few.")],
        fits[0] if len(fits) == 1 else None, "one",
        "C₃H₆O has one degree of unsaturation, which means one ring or one pi bond. Here that is a C=O.",
        prov("RDKit formula of each option compared with C3H6O", sec),
        formula_visual("CC(C)=O", "the formula to match"),
        tiles={"one": tile(opts["one"], "propan-2-one"), "ol": tile(opts["ol"], "propan-1-ol"), "al": tile(opts["al"], "prop-2-enal")},
        concepts=DOU_C)

    opts = {"ene": "C1=CCCCC1", "ane": "C1CCCCC1", "hex": "C=CCCCC"}
    misfit = [k for k, s in opts.items() if formula(s) != "C6H12"]
    mcq(node, "u6-dou-not-c6h12", "C₆H₁₂ has one degree of unsaturation. Choose the structure that doesn't fit.",
        [("ene", "Cyclohexene", f"Cyclohexene spends two degrees, one on the ring, one on the C=C. That makes it {pretty(opts['ene'])}, two H short of C₆H₁₂."),
         ("ane", "Cyclohexane", "One ring is one degree, so this fits. A ring costs the same two H as a pi bond."),
         ("hex", "Hex-1-ene", "One C=C is one degree, so hex-1-ene fits as well. A formula can't tell a ring from a pi bond.")],
        misfit[0] if len(misfit) == 1 else None, "ene",
        "One degree can be a ring or a pi bond. Cyclohexane and hex-1-ene share the formula, so it takes a spectrum to tell them apart.",
        prov("RDKit formula of each option compared with C6H12", sec),
        formula_visual("C1CCCCC1", "the formula to match"),
        tiles={k: tile(s, n) for k, s, n in (("ene", opts["ene"], "cyclohexene"), ("ane", opts["ane"], "cyclohexane"), ("hex", opts["hex"], "hex-1-ene"))},
        level=2, concepts=DOU_C)

    opts = {"eb": "CCc1ccccc1", "yne": "C#CCCCCCC", "oct": "C1CCCCCCC1"}
    fits = [k for k, s in opts.items() if formula(s) == "C8H10"]
    mcq(node, "u6-dou-fit-c8h10", "Of these three, one has the formula C₈H₁₀.",
        [("eb", "Ethylbenzene", "C₈H₁₀ has four degrees. A benzene ring accounts for all four on its own."),
         ("yne", "Oct-1-yne", f"A triple bond counts as two degrees, leaving oct-1-yne at {pretty(opts['yne'])}. That is four H too many."),
         ("oct", "Cyclooctane", f"Cyclooctane's ring is its only degree. That makes it {pretty(opts['oct'])}, far too many H.")],
        fits[0] if len(fits) == 1 else None, "eb",
        f"C₈H₁₀ has {dou('CCc1ccccc1')} degrees. One ring and three pi bonds use exactly four, which is why four or more is the cue to look for a benzene ring first.",
        prov("RDKit formula of each option compared with C8H10", sec),
        formula_visual("CCc1ccccc1", "the formula to match"),
        tiles={"eb": tile(opts["eb"], "ethylbenzene"), "yne": tile(opts["yne"], "oct-1-yne"), "oct": tile(opts["oct"], "cyclooctane")},
        brief="Four or more degrees is a hint to look for a benzene ring.", concepts=DOU_C)

    est = "CCOC(C)=O"
    mcq(node, "u6-dou-ester", f"Count the degrees of unsaturation in {pretty(est)}.",
        [("1", "One", "Set the oxygens aside, and C₄H₈ is two H short of C₄H₁₀. That is one ring or one pi bond, often a C=O."),
         ("0", "Zero", "Eight H is two short of the saturated ten. Two missing H means a ring or a pi bond somewhere."),
         ("3", "Three", "The two O add nothing here. An O makes two bonds, so it slots into a chain without changing how many H the carbons hold.")],
        key_val({"1": 1, "0": 0, "3": 3}, dou(est)), "1",
        "Oxygen does not enter the count, because it makes two bonds and leaves the H count of the carbons alone. C₄H₈O₂ has one degree, which an ester spends on its C=O.",
        prov("rule 1, oxygen ignored, with ethyl acetate as the structure check", sec),
        formula_visual(est, "formula only"), concepts=DOU_C)


# ---------------------------------------------------------------------------
# u6-hnmr: signals, integration, splitting
# ---------------------------------------------------------------------------

def node_hnmr() -> None:
    node = "u6-hnmr"
    sec = S_NMR
    bk = "CC(=O)CC"
    mcq(node, "u6-hnmr-meet-count", "Count the ¹H NMR signals of butan-2-one.",
        [("3", "Three", "Each H-bearing group sits in its own surroundings. The CH₃ on the C=O is not like the CH₃ at the far end, so three signals."),
         ("4", "Four", "That counts the carbons. The C=O carbon carries no H, so it gives no ¹H signal."),
         ("2", "Two", "That lumps the two CH₃ groups together. One sits on the C=O, the other on the CH₂, so they differ.")],
        key_val({"3": 3, "4": 4, "2": 2}, h_signals(bk)), "3",
        "Each set of equivalent H gives one signal. Look for a mirror or a rotation that swaps two groups; if none does, their surroundings differ, so they give separate signals.",
        prov("rule 2, H classes from RDKit canonical ranks with ties unbroken", sec),
        structure(bk, "butan-2-one"), brief="Equivalent H give one signal, and H in different surroundings give different signals.",
        level=0, concepts=NMR_C)

    pk = "CCC(=O)CC"
    mcq(node, "u6-hnmr-symmetry", "Pentan-3-one has four carbons that carry H. Count its ¹H signals.",
        [("2", "Two", "A mirror through the C=O swaps the two ethyl groups. Both CH₂ groups match, as do both CH₃ groups."),
         ("4", "Four", "That counts each CH₂ and CH₃ on its own. The molecule's symmetry makes the two sides identical."),
         ("5", "Five", "Five is the carbon count, but the C=O carbon has no H. The two halves also mirror each other.")],
        key_val({"2": 2, "4": 4, "5": 5}, h_signals(pk)), "2",
        "Symmetry cuts the signal count. A mirror through the C=O swaps pentan-3-one's two ethyl groups, so they count as one environment.",
        prov("rule 2, H classes from RDKit canonical ranks with ties unbroken", sec),
        structure(pk, "pentan-3-one"), concepts=NMR_C)

    px = "Cc1ccc(C)cc1"
    mcq(node, "u6-hnmr-xylene", "Count the ¹H NMR signals of 1,4-dimethylbenzene.",
        [("2", "Two", "The ring is symmetric end to end as well as side to side. That makes the two CH₃ groups one set, the four ring H another."),
         ("3", "Three", "The ring H are all alike here. Each one sits between a CH₃-bearing carbon on one side, a ring CH on the other."),
         ("4", "Four", "That splits the ring H into two kinds. In the para isomer, symmetry makes all four the same.")],
        key_val({"2": 2, "3": 3, "4": 4}, h_signals(px)), "2",
        "Para substitution with two identical groups gives the most symmetric ring, which is why all four ring H share one signal.",
        prov("rule 2, H classes from RDKit canonical ranks with ties unbroken", sec),
        structure(px, "1,4-dimethylbenzene"), concepts=NMR_C)

    opts = {"neo": "CC(C)(C)C", "but": "CCCC", "iso": "CC(C)C"}
    counts = {k: h_signals(s) for k, s in opts.items()}
    mcq(node, "u6-hnmr-one-signal", "Choose the alkane whose ¹H NMR spectrum is one signal.",
        [("neo", "2,2-Dimethylpropane", "All four CH₃ groups hang off one central carbon with no H. Symmetry swaps them, so every H gives the same signal."),
         ("but", "Butane", f"Butane's CH₃ ends sit in different surroundings from its middle CH₂ groups. That makes {WORD[counts['but']].lower()} signals."),
         ("iso", "2-Methylpropane", f"The three CH₃ groups match each other, but the lone CH stands apart. That makes {WORD[counts['iso']].lower()} signals.")],
        key_val(counts, 1), "neo",
        "One signal means every H sits in the same surroundings, which happens only when symmetry can swap any H into any other.",
        prov("rule 2, H classes from RDKit canonical ranks with ties unbroken", sec),
        structure("CCCC", "butane", "C₅ and C₄ alkanes"),
        tiles={"neo": tile(opts["neo"], "2,2-dimethylpropane"), "but": tile(opts["but"], "butane"), "iso": tile(opts["iso"], "2-methylpropane")},
        concepts=NMR_C)

    eth = "CCOCC"
    if sorted(len(v) for v in h_classes(eth).values()) != [4, 6]:
        fail("u6-hnmr-ratio-ether: the copy says six H on the CH3 groups and four on the CH2 groups")
    mcq(node, "u6-hnmr-ratio-ether", "Ethoxyethane gives two ¹H signals. Choose their integration ratio.",
        [("r", "3 : 2", "Two CH₃ groups hold six H between them, the two CH₂ groups hold four. Six to four reduces to 3 : 2."),
         ("e", "1 : 1", "1 : 1 would need equal H in each set. Six H on the CH₃ groups against four on the CH₂ groups isn't equal."),
         ("t", "3 : 1", "That compares one CH₃ with one CH₂. Integration counts every H in a set, both ethyl groups included.")],
        key_val({"r": "3 : 2", "e": "1 : 1", "t": "3 : 1"}, ratio(eth)), "r",
        "Integration is proportional to the number of H in each set, so every H counts. Add up each set before you reduce the ratio.",
        prov("rule 3, H per class from RDKit canonical ranks, reduced", sec),
        structure(eth, "ethoxyethane"), level=1, concepts=NMR_C)

    mtbe = "COC(C)(C)C"
    mcq(node, "u6-hnmr-ratio-mtbe", "For 2-methoxy-2-methylpropane, choose the ratio of its two ¹H signals.",
        [("r", "3 : 1", "Nine H sit on the three matching CH₃ groups, three on the OCH₃. Nine to three is 3 : 1."),
         ("e", "1 : 1", "Each signal is a CH₃ type, but one stands for three CH₃ groups at once."),
         ("f", "4 : 1", "That counts four CH₃ against one. The OCH₃ is itself one of the four, so it is three against one.")],
        key_val({"r": "3 : 1", "e": "1 : 1", "f": "4 : 1"}, ratio(mtbe)), "r",
        "A tert-butyl group holds nine equivalent H. Each CH₃ hangs off a central carbon with no H, so all nine show as one large singlet that is easy to spot.",
        prov("rule 3, H per class from RDKit canonical ranks, reduced", sec),
        structure(mtbe, "2-methoxy-2-methylpropane"), concepts=NMR_C)

    # Close-behind item in the 23 Oct audit: the everyday ethyl triplet and
    # quartet come first, so the septet and sextet are not the first splittings.
    # 30 Nov 2026 (Unit 6 plan, u6-split): the five splitting items below and the
    # splitting board now play in their own lesson, u6-split. Their ids keep the
    # u6-hnmr- prefix so saved progress still matches; node_split() sets the order.
    node = SPLIT_NODE
    cle = "CCCl"
    mcq(node, "u6-hnmr-triplet", "Choose the splitting of the circled CH₃ in chloroethane.",
        [("3", "Triplet", "The CH₂Cl next door carries two H. Two plus one gives three lines."),
         ("4", "Quartet", "A common mix-up is counting the CH₃'s own three H. H in one set don't split each other, so count the H next door."),
         ("2", "Doublet", "That counts one neighbour H, but the CH₂Cl next door carries two.")],
        key_val({"3": "Triplet", "4": "Quartet", "2": "Doublet"}, split(cle, 0)), "3",
        "A signal splits into n + 1 lines, n being the H on neighbouring carbons. An ethyl CH₃ sees the two H of its CH₂, which makes it a triplet.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(cle, "chloroethane", "chloroethane, CH₃ circled", marks=[0]),
        brief="Count the H on the neighbouring carbons, then add one.", concepts=NMR_C, convention=N1)

    mcq(node, "u6-hnmr-quartet", "For chloroethane's circled CH₂, choose the splitting.",
        [("4", "Quartet", "Three H on the neighbouring CH₃ give four lines. The Cl on the other side has no H to add."),
         ("3", "Triplet", "Those are the CH₂'s own two H. The neighbour that counts is the CH₃, with three."),
         ("6", "Sextet", "That adds this CH₂'s own two H to the CH₃'s three. H in the same set do not split each other.")],
        key_val({"4": "Quartet", "3": "Triplet", "6": "Sextet"}, split(cle, 1)), "4",
        "An ethyl CH₂ sees the three H of its CH₃, so it is a quartet. A 3H triplet beside a 2H quartet is an ethyl group.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(cle, "chloroethane", "chloroethane, CH₂ circled", marks=[1]), concepts=NMR_C, convention=N1)

    ipc = "CC(Cl)C"
    mcq(node, "u6-hnmr-septet", "Choose the splitting of the circled CH in 2-chloropropane.",
        [("7", "Septet", "Its two CH₃ neighbours carry six H between them. Six plus one is seven lines, a septet."),
         ("2", "Doublet", "That is the CH₃ signal, split by the one CH. The CH itself sees six H."),
         ("4", "Quartet", "That counts one CH₃. The CH has a CH₃ on each side, six H in all.")],
        key_val({"7": "Septet", "2": "Doublet", "4": "Quartet"}, split(ipc, 1)), "7",
        "A signal splits into n + 1 lines, n being the H on neighbouring carbons. An isopropyl CH has two CH₃ next door, six H, which makes it a septet.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(ipc, "2-chloropropane", "2-chloropropane, CH circled", marks=[1]), level=2, concepts=NMR_C, convention=N1)

    npc = "CCCCl"
    mcq(node, "u6-hnmr-sextet", "In 1-chloropropane, the circled CH₂ splits into one of these patterns.",
        [("6", "Sextet", "It has neighbours on both sides, three H on the CH₃ plus two on the CH₂Cl. Five neighbours give six lines."),
         ("4", "Quartet", "That counts only the CH₃ side. The CH₂Cl on the other side adds two more H."),
         ("3", "Triplet", "That stops at the CH₂Cl side. The CH₃ next door brings three more H.")],
        key_val({"6": "Sextet", "4": "Quartet", "3": "Triplet"}, split(npc, 1)), "6",
        "Neighbours on both sides add up under the n + 1 rule when the couplings are similar, so the middle CH₂ counts five H and shows six lines.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(npc, "1-chloropropane", "1-chloropropane, middle CH₂ circled", marks=[1]), level=2, concepts=NMR_C, convention=N1)

    ea = "CC(=O)OCC"
    if h_on(ea, 1) != 0 or [a.GetIdx() for a in mol(ea).GetAtomWithIdx(0).GetNeighbors()] != [1]:
        fail("u6-hnmr-singlet: the copy says the CH3's only neighbour is a C=O carbon with no H")
    mcq(node, "u6-hnmr-singlet", "In ethyl acetate, choose how the circled CH₃ splits.",
        [("1", "Singlet", "Its only neighbour is the C=O carbon, with no H on it. Zero neighbours leaves the signal as one line."),
         ("3", "Triplet", "A triplet needs two H next door. The carbonyl carbon beside this CH₃ has none."),
         ("4", "Quartet", "The ethyl CH₂ is across the ester O, too far to split this CH₃.")],
        key_val({"1": "Singlet", "3": "Triplet", "4": "Quartet"}, split(ea, 0)), "1",
        "This CH₃'s only neighbour is the ester C=O carbon, which has no H, so it is a singlet.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(ea, "ethyl acetate", "ethyl acetate, acetyl CH₃ circled", marks=[0]), concepts=NMR_C, convention=N1)


# ---------------------------------------------------------------------------
# u6-cnmr: carbon count, symmetry, DEPT
# ---------------------------------------------------------------------------

def node_cnmr() -> None:
    node = "u6-cnmr"
    sec = S_NMR
    pk = "CCC(=O)CC"
    mcq(node, "u6-cnmr-meet-count", "Count the ¹³C NMR signals of pentan-3-one.",
        [("3", "Three", "The C=O carbon gives one signal. The mirror pairs up the CH₂ carbons for a second, the CH₃ carbons for a third."),
         ("5", "Five", "Five carbons, but the mirror through the C=O makes the two ethyl groups one environment."),
         ("2", "Two", "The C=O carbon has no H but still gives a ¹³C signal. Every carbon environment counts.")],
        key_val({"3": 3, "5": 5, "2": 2}, c_signals(pk)), "3",
        "¹³C NMR reads the carbons themselves, so each carbon environment gives one signal. That includes quaternary carbons as well as the C=O.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", sec),
        structure(pk, "pentan-3-one"), brief="Count the carbon environments, including carbons with no H, because they still give a signal.",
        level=0, concepts=NMR_C)

    px = "Cc1ccc(C)cc1"
    mcq(node, "u6-cnmr-xylene", "In ¹³C NMR, count the signals of 1,4-dimethylbenzene.",
        [("3", "Three", "The two CH₃ carbons match, as do the two ring carbons holding them. The four ring CH make the third set."),
         ("2", "Two", "That matches the ¹H count. In ¹³C the ring carbons that carry CH₃ show up as their own signal."),
         ("8", "Eight", "Eight carbons, but symmetry folds them into a few environments.")],
        key_val({"3": 3, "2": 2, "8": 8}, c_signals(px)), "3",
        "A mirror swaps the two halves of the ring, so the eight carbons fall into three sets. The ring carbons bearing CH₃ have no H, yet they still give a ¹³C signal.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", sec),
        structure(px, "1,4-dimethylbenzene"), concepts=NMR_C)

    tol = "Cc1ccccc1"
    mcq(node, "u6-cnmr-toluene", "Count the ¹³C NMR signals of methylbenzene.",
        [("5", "Five", "The CH₃ gives one signal, the ring carbon holding it a second. The mirror pairs ortho with ortho, meta with meta, leaving para on its own. That makes five."),
         ("7", "Seven", "Seven carbons, but a mirror runs through the CH₃ and the para carbon. It makes the two ortho carbons one signal, the two meta another."),
         ("4", "Four", "Check the ring carbon holding the CH₃. It has no H, yet it gives its own ¹³C signal.")],
        key_val({"5": 5, "7": 7, "4": 4}, c_signals(tol)), "5",
        "A mirror through the substituent pairs the two ortho carbons with each other, the two meta carbons likewise. So a monosubstituted benzene gives four ring signals, one per position from ipso round to para.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", sec),
        structure(tol, "methylbenzene"), level=2, concepts=NMR_C)

    opts = {"p": "Cc1ccc(C)cc1", "o": "Cc1ccccc1C", "m": "Cc1cccc(C)c1"}
    counts = {k: c_signals(s) for k, s in opts.items()}
    mcq(node, "u6-cnmr-isomer", "Choose the dimethylbenzene that gives three ¹³C signals.",
        [("p", "1,4-Dimethylbenzene", "Para is the most symmetric isomer. Its carbons fall into only three sets, CH₃, C-CH₃ and ring CH."),
         ("o", "1,2-Dimethylbenzene", f"Ortho has a single mirror, which leaves {WORD[counts['o']].lower()} signals."),
         ("m", "1,3-Dimethylbenzene", f"Meta's single mirror runs through C2 and C5, so {WORD[counts['m']].lower()} signals remain.")],
        key_val(counts, 3), "p",
        "Isomers with one formula can differ in ¹³C signal count, because symmetry decides how many carbon environments each one has.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", sec),
        formula_visual("Cc1ccc(C)cc1", "three isomers share this formula"),
        tiles={"p": tile(opts["p"], "1,4-dimethylbenzene"), "o": tile(opts["o"], "1,2-dimethylbenzene"), "m": tile(opts["m"], "1,3-dimethylbenzene")},
        concepts=NMR_C)

    neo = "CC(C)(C)C"
    mcq(node, "u6-cnmr-neopentane", "Count the ¹³C NMR signals of 2,2-dimethylpropane.",
        [("2", "Two", "The four matching CH₃ carbons give one signal. The central carbon gives the other."),
         ("1", "One", "That is the ¹H count. The central carbon has no H but still gives a ¹³C signal."),
         ("5", "Five", "Five carbons, but symmetry swaps the four CH₃ groups into one another.")],
        key_val({"2": 2, "1": 1, "5": 5}, c_signals(neo)), "2",
        "¹H and ¹³C counts can differ, because a quaternary carbon shows only in ¹³C.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", sec),
        structure(neo, "2,2-dimethylpropane"), concepts=NMR_C)

    bk = "CC(=O)CC"
    mcq(node, "u6-cnmr-dept135", "In DEPT-135, choose how butan-2-one's circled carbon shows up.",
        [("down", "Points down", "The circled carbon is a CH₂, and DEPT-135 turns CH₂ signals upside down."),
         ("up", "Points up", "A CH or a CH₃ would point up. This carbon carries two H."),
         ("gone", "Absent", "Only carbons with no H vanish in DEPT. This one has two H.")],
        key_val({"down": "Points down", "up": "Points up", "gone": "Absent"}, dept135(bk, 3)), "down",
        "DEPT-135 sorts carbons by H count. CH and CH₃ point up, CH₂ points down, and carbons with no H disappear, so a peak pointing down always means a CH₂.",
        prov("rule 4, H count on the circled carbon", sec, DEPT),
        structure(bk, "butan-2-one", "butan-2-one, CH₂ circled", marks=[3]), concepts=NMR_C, convention=DEPT)

    opts = {"ipa": "CC(C)O", "et": "CCO", "tba": "CC(C)(C)O"}
    hits = [k for k, s in opts.items() if has_ch(s)]
    mcq(node, "u6-cnmr-dept90", "One of these alcohols shows a peak in DEPT-90.",
        [("ipa", "Propan-2-ol", "Its middle carbon is a CH, the only kind DEPT-90 shows."),
         ("et", "Ethanol", "Ethanol has a CH₃ plus a CH₂ but no CH, so DEPT-90 shows nothing."),
         ("tba", "2-Methylpropan-2-ol", "Its carbons are CH₃ groups plus one carbon with no H. DEPT-90 shows neither kind.")],
        hits[0] if len(hits) == 1 else None, "ipa",
        "DEPT-90 shows a carbon only if it carries exactly one H. CH₃ and CH₂ carbons vanish along with carbons that have none, so any peak left belongs to a carbon with exactly one H, here the middle carbon of propan-2-ol.",
        prov("rule 4, H count on each carbon", sec, DEPT),
        cue_visual("DEPT-90", "the experiment"),
        tiles={"ipa": tile(opts["ipa"], "propan-2-ol"), "et": tile(opts["et"], "ethanol"), "tba": tile(opts["tba"], "2-methylpropan-2-ol")},
        level=2, concepts=NMR_C, convention=DEPT)

    tbb = "CC(C)(C)c1ccccc1"
    mcq(node, "u6-cnmr-quaternary", "In the DEPT-135 of tert-butylbenzene, count the ¹³C signals that vanish.",
        [("2", "Two", "Two carbons carry no H, the central C of the tert-butyl group plus the ring carbon it sits on. Both vanish."),
         ("1", "One", "The ring carbon holding the tert-butyl group has no H either, so it vanishes too."),
         ("0", "Zero", "Carbons with no H give no DEPT signal. This molecule has two kinds of them.")],
        key_val({"2": 2, "1": 1, "0": 0}, quaternary_classes(tbb)), "2",
        "DEPT shows only carbons that carry H, so lay it beside the full ¹³C spectrum. Whatever disappears is a carbon with no H.",
        prov("rule 4, carbon classes with no H", sec, DEPT),
        structure(tbb, "tert-butylbenzene"), concepts=NMR_C, convention=DEPT)


# ---------------------------------------------------------------------------
# u6-ms: molecular ion and isotope clusters
# ---------------------------------------------------------------------------

def node_ms() -> None:
    node = "u6-ms"
    sec = S_MS
    bk = "CC(=O)CC"
    m = m_plus(bk)
    mcq(node, "u6-ms-meet-mplus", "For butan-2-one, choose the m/z of the molecular ion.",
        [("m", f"m/z {m}", f"Take the commonest isotope of each element. On that count C₄H₈O weighs {m}."),
         ("m1", f"m/z {m - 1}", "That ion has lost an H. The molecular ion is the whole molecule minus one electron."),
         ("p1", f"m/z {m + 1}", "That is the small M+1 peak, from molecules holding one ¹³C.")],
        key_val({"m": m, "m1": m - 1, "p1": m + 1}, m_plus(bk)), "m",
        "The molecular ion is the intact molecule with one electron removed, which is why its m/z is the molecular mass.",
        prov("rule 5, lightest-isotope peak of the computed cluster, checked against RDKit's monoisotopic mass", sec),
        structure(bk, "butan-2-one"), brief="Use the mass of the most common isotope of each element.", level=0, concepts=MS_C)

    brp = "CCCBr"
    pats = ("M and M+2 nearly equal", "M+2 about a third of M", "M+2 small or missing")
    mcq(node, "u6-ms-br", "Choose the molecular ion pattern of 1-bromopropane.",
        [("eq", pats[0], f"Bromine is close to half ⁷⁹Br, half ⁸¹Br. That puts M+2 at {round(rel(brp, 2))} percent of M."),
         ("third", pats[1], "Chlorine gives that pattern. Its ³⁵Cl outnumbers ³⁷Cl about three to one."),
         ("none", pats[2], "Bromine has two common isotopes two mass units apart, which makes M+2 large.")],
        key_val({"eq": pats[0], "third": pats[1], "none": pats[2]}, m2_pattern(brp)), "eq",
        "One Br gives two molecular ion peaks two units apart at nearly the same height, because ⁷⁹Br is about as common as ⁸¹Br.",
        prov("rule 5, isotope cluster from RDKit abundances", sec),
        structure(brp, "1-bromopropane"), concepts=MS_C)

    cle = "CCCl"
    mcq(node, "u6-ms-cl", "For chloroethane, choose the molecular ion pattern.",
        [("third", pats[1], f"About three quarters of chlorine is ³⁵Cl, the rest ³⁷Cl. So M+2 comes out at {round(rel(cle, 2))} percent of M."),
         ("eq", pats[0], "That is bromine's pattern, whereas chlorine's heavy isotope is the minor one."),
         ("none", pats[2], "Chlorine has a common heavy isotope two units up. That gives a clear M+2.")],
        key_val({"eq": pats[0], "third": pats[1], "none": pats[2]}, m2_pattern(cle)), "third",
        "One Cl gives an M+2 peak about a third the height of M, since ³⁵Cl is about three quarters of chlorine and ³⁷Cl a quarter.",
        prov("rule 5, isotope cluster from RDKit abundances", sec),
        structure(cle, "chloroethane"), concepts=MS_C)

    opts = {"br": "Brc1ccccc1", "cl": "Clc1ccccc1", "i": "Ic1ccccc1", "f": "Fc1ccccc1"}
    mcq(node, "u6-ms-which-br", "One of these gives M and M+2 peaks of nearly equal height.",
        [("br", "Bromobenzene", "Bromine is nearly half ⁷⁹Br, half ⁸¹Br, so its two peaks match in height."),
         ("cl", "Chlorobenzene", f"Chlorine gives M+2 at about a third of M ({round(rel(opts['cl'], 2))} percent)."),
         ("i", "Iodobenzene", "Iodine has one natural isotope, ¹²⁷I, so it adds no M+2 peak."),
         ("f", "Fluorobenzene", "Fluorine exists only as ¹⁹F. With no heavier isotope it gives no M+2.")],
        key_val({k: m2_pattern(s) for k, s in opts.items()}, pats[0]), "br",
        "An M+2 nearly as tall as M points to one bromine, since bromine's two isotopes are close to equally common.",
        prov("rule 5, isotope cluster from RDKit abundances", sec),
        cue_visual("M and M+2", "the molecular ion cluster"),
        tiles={"br": tile(opts["br"], "bromobenzene"), "cl": tile(opts["cl"], "chlorobenzene"), "i": tile(opts["i"], "iodobenzene"), "f": tile(opts["f"], "fluorobenzene")},
        level=2, concepts=MS_C)

    opts = {"amine": "CCCN", "ol": "CCCO", "bu": "CCCC"}
    masses = {k: m_plus(s) for k, s in opts.items()}
    odd = [k for k, v in masses.items() if v % 2]
    mcq(node, "u6-ms-nitrogen", "One of these compounds has its molecular ion at an odd m/z.",
        [("amine", "Propan-1-amine", f"One N makes the mass odd, m/z {masses['amine']}. An odd molecular ion means an odd number of N."),
         ("ol", "Propan-1-ol", f"With no N, its m/z of {masses['ol']} is even. Oxygen doesn't change that."),
         ("bu", "Butane", f"Butane has no N, so its m/z of {masses['bu']} is even, like every hydrocarbon's.")],
        odd[0] if len(odd) == 1 else None, "amine",
        "The nitrogen rule says an odd molecular ion means an odd number of nitrogens. Nitrogen's own mass, 14, is even, but each N brings one extra H to the formula, so one N tips the total to odd.",
        prov("rule 5, nominal masses computed; the nitrogen rule is read off them", sec),
        cue_visual("odd m/z", "the molecular ion"),
        tiles={"amine": tile(opts["amine"], "propan-1-amine"), "ol": tile(opts["ol"], "propan-1-ol"), "bu": tile(opts["bu"], "butane")},
        concepts=MS_C)

    opts = {"dec": "CCCCCCCCCC", "hex": "CCCCCC", "but": "CCCC"}
    m1 = {k: rel(s, 1) for k, s in opts.items()}
    mcq(node, "u6-ms-m1", "Choose the compound with the tallest M+1 peak compared with M.",
        [("dec", "Decane", f"Ten carbons are ten chances to hold a ¹³C, so M+1 is {round(m1['dec'])} percent of M."),
         ("hex", "Hexane", f"Six carbons put M+1 at {round(m1['hex'])} percent of M, short of decane's."),
         ("but", "Butane", f"With only four carbons, butane has the fewest chances at a ¹³C. Its M+1 is {round(m1['but'])} percent of M.")],
        key_max(m1), "dec",
        "Each carbon has about a one percent chance of being ¹³C, so M+1 grows with the carbon count.",
        prov("rule 5, isotope cluster from RDKit abundances", sec),
        cue_visual("M+1 : M", "the peak height to compare"),
        tiles={"dec": tile(opts["dec"], "decane"), "hex": tile(opts["hex"], "hexane"), "but": tile(opts["but"], "butane")},
        level=2, concepts=MS_C)

    meb = "CBr"
    lo = m_plus(meb)
    mcq(node, "u6-ms-mebr", "Bromomethane shows two tall molecular ion peaks. Choose their m/z values.",
        [("r", f"m/z {lo} and {lo + 2}", "One peak is CH₃⁷⁹Br, the other CH₃⁸¹Br. They sit two units apart at nearly equal height."),
         ("one", f"m/z {lo} and {lo + 1}", f"With one carbon, M+1 from ¹³C is tiny. The tall partner comes from ⁸¹Br, two units up at {lo + 2}."),
         ("hi", f"m/z {lo + 1} and {lo + 3}", "Those are the small ¹³C peaks beside each bromine peak.")],
        key_val({"r": f"m/z {lo} and {lo + 2}", "one": f"m/z {lo} and {lo + 1}", "hi": f"m/z {lo + 1} and {lo + 3}"}, two_tallest(meb)), "r",
        "A bromine compound shows its molecular ion twice, two mass units apart, because some molecules carry ⁷⁹Br while the rest carry ⁸¹Br.",
        prov("rule 5, isotope cluster from RDKit abundances", sec),
        structure(meb, "bromomethane"), concepts=MS_C)

    dcm, mcl, dbm = "ClCCl", "CCl", "BrCBr"
    texts = {"cl2": cluster_text(dcm), "cl1": cluster_text(mcl), "br2": cluster_text(dbm)}
    mcq(node, "u6-ms-cl2", "Choose the molecular ion cluster of dichloromethane.",
        [("cl2", texts["cl2"], "Each Cl can be 35 or 37, so a molecule holds zero, one or two ³⁷Cl. That gives M, M+2 then M+4, shrinking as the heavy count rises."),
         ("cl1", texts["cl1"], "That is one Cl. With two, a molecule can hold two ³⁷Cl, which gives M+4."),
         ("br2", texts["br2"], "That is two Br. Chlorine's heavy isotope is the minor one, so M stays tallest.")],
        key_val(texts, cluster_text(dcm)), "cl2",
        "Each extra Cl or Br adds a peak two units higher, since one more atom can be the heavy isotope. Their heights follow the isotope abundances.",
        prov("rule 5, isotope clusters of CH2Cl2, CH3Cl and CH2Br2 from RDKit abundances", sec),
        structure(dcm, "dichloromethane"), level=2, concepts=MS_C)


# ---------------------------------------------------------------------------
# u6-2d: COSY, HSQC, HMBC as bond counts
# ---------------------------------------------------------------------------

def node_2d() -> None:
    node = "u6-2d"
    sec = S_NMR
    npc = "CCCCl"
    partners = cosy_partners(npc, 0)
    mcq(node, "u6-2d-meet-cosy", "Choose the signal that shares a COSY cross peak with the circled CH₃, if any.",
        [("mid", "The middle CH₂", "Its H sit on the carbon bonded to the CH₃ carbon, which puts them three bonds away (H-C-C-H)."),
         ("cl", "The CH₂ bonded to Cl", "Those H are four bonds from the CH₃ H. COSY shows H on neighbouring carbons."),
         ("none", "No other signal", "The middle CH₂ splits this CH₃ into a triplet. Any H that splits a signal shows up with it in COSY.")],
        "mid" if partners == {1} else "cl" if partners == {2} else "none" if not partners else None, "mid",
        "COSY pairs H that couple, which for a chain means H on bonded carbons.",
        prov("rule 6, H classes on bonded carbons", sec, COSY),
        structure(npc, "1-chloropropane", "1-chloropropane, CH₃ circled", marks=[0]),
        brief="COSY shows which H are on neighbouring carbons.", level=0, concepts=NMR_C, convention=COSY)

    ea = "CC(=O)OCC"
    lonely = [c for c, k in ((0, "ac"), (4, "och2"), (5, "me")) if not cosy_partners(ea, c)]
    mcq(node, "u6-2d-cosy-none", "In ethyl acetate's COSY, choose the signal with no cross peak.",
        [("ac", "The CH₃ on the C=O", "Its neighbour is the C=O carbon, which has no H, so nothing couples to it."),
         ("och2", "The OCH₂", "The OCH₂ H sit next to the ethyl CH₃, so those two share a cross peak."),
         ("me", "The ethyl CH₃", "The ethyl CH₃ couples to the OCH₂ beside it.")],
        {0: "ac", 4: "och2", 5: "me"}.get(lonely[0]) if len(lonely) == 1 else None, "ac",
        "A singlet in ¹H has no partner in COSY, because nothing couples to it.",
        prov("rule 6, H classes on bonded carbons", sec, COSY),
        structure(ea, "ethyl acetate"), concepts=NMR_C, convention=COSY)

    mcq(node, "u6-2d-cosy-count", "Count the COSY cross-peak pairs in 1-chloropropane.",
        [("2", "Two", "The pairs are CH₃ with the middle CH₂, and the middle CH₂ with the CH₂Cl. The two ends are too far apart."),
         ("3", "Three", "That pairs the CH₃ with the CH₂Cl. Their H sit four bonds apart, too far for COSY."),
         ("1", "One", "The middle CH₂ couples to both ends, which makes two pairs.")],
        key_val({"2": 2, "3": 3, "1": 1}, cosy_pairs(npc)), "2",
        "Walk the chain and count one COSY pair for each bond between two H-bearing carbons, because COSY only links H on neighbouring carbons.",
        prov("rule 6, distinct pairs of H classes on bonded carbons", sec, COSY),
        structure(npc, "1-chloropropane"), level=2, concepts=NMR_C, convention=COSY)

    bk = "CC(=O)CC"
    mcq(node, "u6-2d-hsqc-count", "In the HSQC of butan-2-one, count the cross peaks.",
        [("3", "Three", "Three carbon environments carry H, the two different CH₃ groups plus the CH₂. Each gives one HSQC peak."),
         ("4", "Four", "The C=O carbon cannot show in HSQC, because it has no H."),
         ("2", "Two", "The two CH₃ groups differ. One sits on the C=O, the other on the CH₂, and each gets its own HSQC peak.")],
        key_val({"3": 3, "4": 4, "2": 2}, hsqc_peaks(bk)), "3",
        "HSQC links each H to the carbon it sits on, which is why carbons without H are missing.",
        prov("rule 6, carbon classes bearing H", sec, HSQC),
        structure(bk, "butan-2-one"), concepts=NMR_C, convention=HSQC)

    no_h = [c for c in (1, 0, 3) if h_on(bk, c) == 0]
    mcq(node, "u6-2d-hsqc-none", "Butan-2-one has one carbon with no HSQC cross peak.",
        [("co", "The C=O carbon", "It carries no H. HSQC only links an H to the carbon it sits on."),
         ("ch2", "The CH₂ carbon", "This carbon carries two H, which gives it a cross peak."),
         ("me", "The CH₃ on the C=O", "This carbon shows a cross peak because three H sit on it.")],
        {1: "co", 3: "ch2", 0: "me"}.get(no_h[0]) if len(no_h) == 1 else None, "co",
        "A carbon with no H is invisible in HSQC, so HMBC has to place it instead.",
        prov("rule 6, H count on each carbon", sec, HSQC),
        structure(bk, "butan-2-one"), concepts=NMR_C, convention=HSQC)

    reach = hmbc_targets(bk, 0)
    far = [k for k, c in (("far", 4), ("co", 1), ("ch2", 3)) if c not in reach]
    mcq(node, "u6-2d-hmbc", "In HMBC, the H of the circled CH₃ show no cross peak to one carbon.",
        [("far", "The far CH₃ carbon", "It is four bonds from these H, past HMBC's two-to-three-bond reach."),
         ("co", "The C=O carbon", "It is two bonds from these H, close enough for HMBC to link them. HMBC is how a C=O gets placed."),
         ("ch2", "The CH₂ carbon", "It is three bonds from these H (H-C-C-C), which is inside HMBC's reach.")],
        far[0] if len(far) == 1 else None, "far",
        "HMBC reaches two or three bonds from an H, which is how it connects pieces across a C=O.",
        prov("rule 6, graph distance from the H-bearing carbon", sec, HMBC),
        structure(bk, "butan-2-one", "butan-2-one, CH₃ on C=O circled", marks=[0]), level=2, concepts=NMR_C, convention=HMBC)


# ---------------------------------------------------------------------------
# u6-uv: conjugation length, no lambda max numbers
# ---------------------------------------------------------------------------

def node_uv() -> None:
    node = "u6-uv"
    sec = S_UV
    opts = {"tri": "C=CC=CC=C", "di": "C=CC=C", "ene": "C=C"}
    conj = {k: conjugated_pi(s) for k, s in opts.items()}
    mcq(node, "u6-uv-meet", "Choose the compound that absorbs UV at the longest wavelength.",
        [("tri", "Hexa-1,3,5-triene", "Three conjugated C=C give the smallest HOMO-LUMO gap of the three, so it absorbs at the longest wavelength."),
         ("di", "Buta-1,3-diene", "Two conjugated C=C. A third conjugated pi bond would shrink the gap further."),
         ("ene", "Ethene", "One C=C alone has the largest gap here, so it absorbs at the shortest wavelength.")],
        key_max(conj), "tri",
        "Each pi bond added to a conjugated system narrows the HOMO-LUMO gap. Less energy then lifts an electron across it, so the absorption moves to longer wavelength.",
        prov("rule 7, pi bonds in the largest conjugated system", sec, LAMBDA),
        cue_visual("λ_{max}", "longest wavelength", size=20),
        tiles={"tri": tile(opts["tri"], "hexa-1,3,5-triene"), "di": tile(opts["di"], "buta-1,3-diene"), "ene": tile(opts["ene"], "ethene")},
        brief="A longer conjugated system has a smaller gap, so it absorbs at a longer wavelength.", level=0, concepts=UV_C, convention=LAMBDA)

    opts = {"13": "C=CC=CC", "14": "C=CCC=C", "15": "C=CCCC=C"}
    if any(pi_count(s, "C", "C") != 2 for s in opts.values()):
        fail("u6-uv-conj-diene: the caption says two C=C in every option")
    conjd = [k for k, s in opts.items() if conjugated_pi(s) == 2]
    mcq(node, "u6-uv-conj-diene", "Of these three, one is a conjugated diene.",
        [("13", "Penta-1,3-diene", "One single bond links the two C=C, so their p orbitals overlap in one system."),
         ("14", "Penta-1,4-diene", "A CH₂ sits between the two C=C. Its sp³ carbon breaks the overlap, which leaves two isolated alkenes."),
         ("15", "Hexa-1,5-diene", "Two CH₂ groups separate the C=C bonds, which leaves them isolated.")],
        conjd[0] if len(conjd) == 1 else None, "13",
        "Conjugated pi bonds alternate with single bonds. One sp³ carbon in between isolates them, because it has no p orbital to carry the overlap across.",
        prov("rule 7, RDKit conjugation flags on the single bonds", sec),
        cue_visual("C=C and C=C", "two C=C in every option"),
        tiles={"13": tile(opts["13"], "penta-1,3-diene"), "14": tile(opts["14"], "penta-1,4-diene"), "15": tile(opts["15"], "hexa-1,5-diene")},
        concepts=UV_C)

    opts = {"13": "C1=CC=CCC1", "14": "C1=CCC=CC1", "ene": "C1=CCCCC1"}
    conj = {k: conjugated_pi(s) for k, s in opts.items()}
    mcq(node, "u6-uv-ring", "Of these three rings, choose the one that absorbs at the longest UV wavelength.",
        [("13", "Cyclohexa-1,3-diene", "Its two C=C share one conjugated system of four p orbitals."),
         ("14", "Cyclohexa-1,4-diene", "It has two C=C, but CH₂ groups separate them, so each absorbs like a lone alkene."),
         ("ene", "Cyclohexene", "It has one C=C and nothing for it to conjugate with.")],
        key_max(conj), "13",
        "Counting C=C is not enough. Only pi bonds in one conjugated system shrink the HOMO-LUMO gap, so only they lengthen the wavelength.",
        prov("rule 7, pi bonds in the largest conjugated system", sec, LAMBDA),
        cue_visual("λ_{max}", "six-membered rings", size=20),
        tiles={"13": tile(opts["13"], "cyclohexa-1,3-diene"), "14": tile(opts["14"], "cyclohexa-1,4-diene"), "ene": tile(opts["ene"], "cyclohexene")},
        concepts=UV_C, convention=LAMBDA)

    opts = {"conj": "C=CC(C)=O", "one": "C=CCC(C)=O", "two": "C=CCCC(C)=O"}
    if any((pi_count(s, "C", "C"), pi_count(s, "C", "O")) != (1, 1) for s in opts.values()):
        fail("u6-uv-enone: the caption says one C=C and one C=O in every option")
    conjd = [k for k, s in opts.items() if conjugated_pi(s) == 2]
    mcq(node, "u6-uv-enone", "Choose the compound whose C=C shares a conjugated system with its C=O.",
        [("conj", "But-3-en-2-one", "Only one single bond lies between the C=C and the C=O, which joins the two into one conjugated system."),
         ("one", "Pent-4-en-2-one", "A CH₂ separates the C=C from the C=O. That sp³ carbon isolates them."),
         ("two", "Hex-5-en-2-one", "Two CH₂ groups separate the C=C from the C=O, which is too far for them to conjugate.")],
        conjd[0] if len(conjd) == 1 else None, "conj",
        "A C=O's pi bond is made from p orbitals too, so it conjugates like a C=C does when only one single bond separates it from the next pi bond. Put an sp³ carbon in between and the overlap breaks.",
        prov("rule 7, RDKit conjugation flags on the single bonds", sec),
        cue_visual("C=C and C=O", "one of each in every option"),
        tiles={"conj": tile(opts["conj"], "but-3-en-2-one"), "one": tile(opts["one"], "pent-4-en-2-one"), "two": tile(opts["two"], "hex-5-en-2-one")},
        level=2, concepts=UV_C)

    oct_ = "C=CC=CCCC=C"
    mcq(node, "u6-uv-count", "Count the π bonds in one conjugated system of octa-1,3,7-triene.",
        [("2", "Two", "C1=C2 conjugates with C3=C4. The C7=C8 bond sits past two CH₂ groups, on its own."),
         ("3", "Three", "Three C=C, but the last one is cut off by sp³ carbons."),
         ("1", "One", "C1=C2 and C3=C4 do conjugate, because only one single bond separates them.")],
        key_val({"2": 2, "3": 3, "1": 1}, conjugated_pi(oct_)), "2",
        "Count only the pi bonds you can reach through alternating single bonds, since an sp³ carbon breaks the chain of overlap.",
        prov("rule 7, pi bonds in the largest conjugated system", sec),
        structure(oct_, "octa-1,3,7-triene"), concepts=UV_C)

    opts = {"14": "C=CCC=C", "13": "C=CC=C", "enone": "C=CC(C)=O"}
    if any(pi_count(s) != 2 for s in opts.values()):
        fail("u6-uv-not: the caption says two pi bonds in every option")
    iso = [k for k, s in opts.items() if conjugated_pi(s) < 2]
    mcq(node, "u6-uv-not", "Two of these molecules have conjugated pi bonds. Choose the one that doesn't.",
        [("14", "Penta-1,4-diene", "The CH₂ between its two C=C breaks the overlap."),
         ("13", "Buta-1,3-diene", "Two C=C with one single bond between them make the textbook conjugated diene."),
         ("enone", "But-3-en-2-one", "Its C=C and C=O are one single bond apart, which lets them conjugate through the carbonyl.")],
        iso[0] if len(iso) == 1 else None, "14",
        "Look between the pi bonds. A single bond alone lets them conjugate, while an sp³ carbon isolates them because it has no p orbital.",
        prov("rule 7, RDKit conjugation flags on the single bonds", sec),
        cue_visual("isolated", "two π bonds in every option"),
        tiles={"14": tile(opts["14"], "penta-1,4-diene"), "13": tile(opts["13"], "buta-1,3-diene"), "enone": tile(opts["enone"], "but-3-en-2-one")},
        concepts=UV_C)


# ---------------------------------------------------------------------------
# u6-ir: live (audit 23 Oct, top-25 #9; owner sign-off 24 Oct 2026)
# ---------------------------------------------------------------------------
#
# Band positions are not derivable, so they are a cited table, like pKa. Every
# number below is quoted from OpenStax Organic Chemistry (CC BY-NC-SA: adapted
# with attribution, non-commercially, under the same licence). Section 12.8,
# read 23 Oct 2026: C=O 1670 to 1780, saturated ketone 1715; alcohol O-H 3400
# to 3650, broad; amine N-H 3300 to 3500, sharper, two bands for a primary
# amine and one for a secondary; alkane C-H 2850 to 2960; vinylic =C-H 3020 to
# 3100; aromatic C-H 3030; terminal alkyne C-H 3300. Section 20.8: acid O-H
# very broad, 2500 to 3300; acid C=O near 1710; nitrile C≡N near 2250. Read
# 24 Oct 2026, section 19.14: conjugation lowers a ketone's C=O to 1685 to
# 1690; section 21.10: saturated ester 1735, saturated amide 1690. Section
# 12.7, read 24 Oct 2026: four regions, 4000 to 2500 single bonds to H (N-H,
# C-H, O-H), 2500 to 2000 triple bonds, 2000 to 1500 double bonds (C=O, C=N,
# C=C), and below 1500 the fingerprint region.
# The owner signed off on 24 Oct 2026, in his words: C=O "usually somewhere
# around 1690, 1720 with shifts", then above and below 1500 and 3000, broad
# O-H and N-H. His "broad O-H" is the alcohol O-H at 3400 to 3650 (12.8:
# "usually broad and intense"), with the acid's very broad 2500 to 3300 as the
# other O-H; the match board (src/game/beats/match/boards.ts) quotes the same
# ranges. Which groups a molecule has is RDKit substructure matching; the
# band each group gives is the cited table. Questions ask for the relative
# reading (lower, higher, above or below 3000), not a memorised decimal.

IR_SOURCE = ("IR band positions quoted from OpenStax Organic Chemistry sections 12.7, 12.8, 19.14, 20.8 and 21.10 "
             "(CC BY-NC-SA), read 23 and 24 Oct 2026; signed off by the owner 24 Oct 2026")
IR_C = ("spectroscopy_ir",)
IR_GROUPS = {
    # band name: SMARTS for the group that gives it
    "acid O-H": "[CX3](=O)[OX2H1]",
    "alcohol O-H": "[OX2H1][CX4]",
    "N-H": "[NX3;H1,H2;!$(NC=O)]",
    "C=O": "[CX3]=[OX1]",
    "C≡N": "[CX2]#[NX1]",
}


def ir_bands(smi: str) -> frozenset[str]:
    m = mol(smi)
    return frozenset(b for b, sma in IR_GROUPS.items() if m.HasSubstructMatch(Chem.MolFromSmarts(sma)))


# C-H by the carbon's hybridisation, kept apart from IR_GROUPS so the group sets
# the items above compare stay exactly the heteroatom bands they were written for.
CH_GROUPS = {
    "sp3 C-H": "[CX4;!H0]",
    "sp2 C-H": "[$([CX3;!H0]=[#6]),$([c;!H0])]",
    "sp C-H": "[CX2;H1]#[#6]",
}


def ch_bands(smi: str) -> frozenset[str]:
    m = mol(smi)
    return frozenset(b for b, sma in CH_GROUPS.items() if m.HasSubstructMatch(Chem.MolFromSmarts(sma)))


def amine_nh_bands(smi: str) -> int:
    """N-H stretch bands in 3300 to 3500 (OpenStax 12.8): two for an NH2, one for an NH, none without N-H."""
    m = mol(smi)
    if m.HasSubstructMatch(Chem.MolFromSmarts("[NX3;H2;!$(NC=O)]")):
        return 2
    return 1 if m.HasSubstructMatch(Chem.MolFromSmarts("[NX3;H1;!$(NC=O)]")) else 0


# C=O position by kind, quoted from OpenStax 19.14 and 21.10. Order matters: an
# ester is checked before the plain ketone pattern it would otherwise also meet.
CO_BAND = [
    ("ester", "[#6][CX3](=O)[OX2][#6]", 1735),
    ("conjugated ketone", "[#6][CX3](=O)[c,$([CX3]=[CX3])]", 1690),
    ("saturated ketone", "[#6][CX3](=O)[#6]", 1715),
]


def co_band(smi: str) -> int:
    m = mol(smi)
    for _, sma, band in CO_BAND:
        if m.HasSubstructMatch(Chem.MolFromSmarts(sma)):
            return band
    fail(f"{smi}: no cited C=O band")
    return 0


def ir_prov(what: str) -> str:
    return (f"{SCRIPT}: {what}. Band positions from OpenStax Organic Chemistry ch. 12, 19, 20 and 21 (sections 12.7, 12.8, 19.14, 20.8 and 21.10, "
            "CC BY-NC-SA), read 23 and 24 Oct 2026. Signed off by the owner 24 Oct 2026.")


def ir_items() -> None:
    node = "u6-ir"

    def key_bands(options: dict[str, str], want: set[str]) -> str | None:
        hits = [k for k, smi in options.items() if ir_bands(smi) == frozenset(want)]
        return hits[0] if len(hits) == 1 else None

    def key_ch(options: dict[str, str], want: set[str]) -> str | None:
        hits = [k for k, smi in options.items() if ch_bands(smi) == frozenset(want)]
        return hits[0] if len(hits) == 1 else None

    def tiles3(opts: dict[str, str], names: dict[str, str]) -> dict:
        return {k: tile(opts[k], names[k]) for k in opts}

    bk = "CC(=O)CC"
    bond_band = {"co": "C=O", "oh": "alcohol O-H", "cn": "C≡N"}
    present = [k for k, b in bond_band.items() if b in ir_bands(bk)]
    mcq(node, "u6-ir-meet", "Butan-2-one shows a strong, sharp band at 1715 cm⁻¹. Choose the bond behind it.",
        [("co", "C=O", "A saturated ketone's C=O stretches at 1715 cm⁻¹, inside the 1670 to 1780 carbonyl range."),
         ("oh", "O-H", "An alcohol O-H sits much higher, 3400 to 3650 cm⁻¹. Butan-2-one has no O-H anyway."),
         ("cn", "C≡N", "A nitrile's C≡N shows near 2250 cm⁻¹, nowhere near 1715. Butan-2-one has no nitrogen either.")],
        present[0] if len(present) == 1 else None, "co",
        "Each kind of bond has its own range because its stiffness and the masses of its atoms set where it absorbs. Stiffer bonds and lighter atoms absorb higher. A strong, sharp band from 1670 to 1780 cm⁻¹ is a C=O.",
        ir_prov("carbonyl band, butan-2-one's groups by RDKit substructure match"),
        structure(bk, "butan-2-one"), brief="Each kind of bond absorbs in its own range of the IR spectrum.",
        level=0, concepts=IR_C, convention=IR_SOURCE)

    opts = {"one": "CCC(=O)CC", "ol": "CCCCCO", "acid": "CCCCC(=O)O"}
    mcq(node, "u6-ir-ketone", "A strong band at 1715 cm⁻¹ with an empty O-H region fits one compound.",
        [("one", "Pentan-3-one", "A ketone has a C=O but no O-H. You get the 1715 band over an empty O-H region."),
         ("ol", "Pentan-1-ol", "An alcohol would show its O-H at 3400 to 3650 cm⁻¹. It has no C=O to give 1715."),
         ("acid", "Pentanoic acid", "An acid has the C=O, but also a very broad O-H from 2500 to 3300 cm⁻¹.")],
        key_bands(opts, {"C=O"}), "one",
        "Read the carbonyl range and the O-H range together, because a C=O alone could belong to a ketone, an aldehyde, an ester or an acid. An empty O-H region rules out the acid.",
        ir_prov("each option's groups by RDKit substructure match, read against the cited bands"),
        cue_visual("1715 cm⁻¹", "the IR band"),
        tiles=tiles3(opts, {"one": "pentan-3-one", "ol": "pentan-1-ol", "acid": "pentanoic acid"}),
        concepts=IR_C, convention=IR_SOURCE)

    opts = {"ol": "CCCCO", "al": "CCCC=O", "ether": "CCOCC"}
    mcq(node, "u6-ir-alcohol", "With a band at 3400 to 3650 cm⁻¹ and nothing from 1670 to 1780, choose the compound.",
        [("ol", "Butan-1-ol", "The O-H gives the band at 3400 to 3650. With no C=O, the carbonyl range stays empty."),
         ("al", "Butanal", "An aldehyde's C=O would fill the 1670 to 1780 range. It also lacks an O-H."),
         ("ether", "Ethoxyethane", "An ether has C-O bonds but no O-H. Without an O-H nothing appears at 3400 to 3650.")],
        key_bands(opts, {"alcohol O-H"}), "ol",
        "3400 to 3650 cm⁻¹ is the alcohol O-H. An ether has the same O but no O-H, so it shows no band there.",
        ir_prov("each option's groups by RDKit substructure match, read against the cited bands"),
        cue_visual("3400-3650 cm⁻¹", "the IR band", size=13),
        tiles=tiles3(opts, {"ol": "butan-1-ol", "al": "butanal", "ether": "ethoxyethane"}),
        concepts=IR_C, convention=IR_SOURCE)

    opts = {"cn": "CCCC#N", "nh": "CCCCN", "one": "CCCC(C)=O"}
    hits = [k for k, smi in opts.items() if "C≡N" in ir_bands(smi)]
    mcq(node, "u6-ir-nitrile", "An intense band near 2250 cm⁻¹ comes from one compound here.",
        [("cn", "Butanenitrile", "A saturated nitrile's C≡N gives an intense band near 2250 cm⁻¹."),
         ("nh", "Butan-1-amine", "An amine's N-H absorbs at 3300 to 3500 cm⁻¹, far above 2250."),
         ("one", "Pentan-2-one", "A ketone's C=O band is down at 1715 cm⁻¹.")],
        hits[0] if len(hits) == 1 else None, "cn",
        "An intense band near 2250 cm⁻¹ is the C≡N of a nitrile, since 2000 to 2500 is where triple bonds absorb.",
        ir_prov("each option's groups by RDKit substructure match, read against the cited bands"),
        cue_visual("2250 cm⁻¹", "the IR band"),
        tiles=tiles3(opts, {"cn": "butanenitrile", "nh": "butan-1-amine", "one": "pentan-2-one"}),
        concepts=IR_C, convention=IR_SOURCE)

    opts = {"acid": "CCCC(=O)O", "ol": "CCCCO", "ester": "CCOC(C)=O"}
    mcq(node, "u6-ir-acid", "A very broad band from 2500 to 3300 cm⁻¹ and another near 1710 fit one compound.",
        [("acid", "Butanoic acid", "The carboxyl O-H gives the very broad band, and its C=O the one near 1710."),
         ("ol", "Butan-1-ol", "An alcohol's O-H sits higher, at 3400 to 3650 cm⁻¹. There is no C=O for the 1710 band either."),
         ("ester", "Ethyl acetate", "An ester has the C=O but no O-H, which leaves nothing broad from 2500 to 3300.")],
        key_bands(opts, {"acid O-H", "C=O"}), "acid",
        "Acid molecules pair up, held by two strong hydrogen bonds, and that spreads the O-H stretch so far it runs down to 2500 cm⁻¹. Add the C=O near 1710 and you have the one compound here with both bands. The alcohol has no C=O, and the ester has no O-H.",
        ir_prov("each option's groups by RDKit substructure match, read against the cited bands"),
        cue_visual("2500-3300 cm⁻¹", "the IR bands", size=13),
        tiles=tiles3(opts, {"acid": "butanoic acid", "ol": "butan-1-ol", "ester": "ethyl acetate"}),
        level=2, concepts=IR_C, convention=IR_SOURCE)

    sm, pr = "OC1CCCCC1", "O=C1CCCCC1"
    lost, gained = ir_bands(sm) - ir_bands(pr), ir_bands(pr) - ir_bands(sm)
    change = {"fwd": (frozenset({"alcohol O-H"}), frozenset({"C=O"})),
              "back": (frozenset({"C=O"}), frozenset({"alcohol O-H"})),
              "cn": (frozenset(), frozenset({"C≡N"}))}
    hits = [k for k, v in change.items() if v == (lost, gained)]
    mcq(node, "u6-ir-oxidation", "Oxidising cyclohexanol gives cyclohexanone. Choose the IR change that shows it.",
        [("fwd", "O-H band gone, a band at 1715 appears", "The O-H at 3400 to 3650 cm⁻¹ leaves with the alcohol. In its place a C=O band appears at 1715."),
         ("back", "1715 band gone, an O-H band appears", "That is the reverse, what you would see when a ketone gets reduced to an alcohol."),
         ("cn", "A band near 2250 appears", "2250 cm⁻¹ is a C≡N, and oxidation adds no nitrogen.")],
        hits[0] if len(hits) == 1 else None, "fwd",
        "IR follows a reaction by the groups it makes and breaks, so oxidising an alcohol to a ketone trades the O-H band for a C=O band.",
        ir_prov("starting material and product groups by RDKit substructure match, read against the cited bands"),
        pair(named(sm, "cyclohexanol"), named(pr, "cyclohexanone")),
        level=2, concepts=IR_C, convention=IR_SOURCE)

    # The 3000 line: sp3 C-H just below it, sp2 just above, a terminal alkyne sharp at 3300.
    opts = {"ane": "CCCCCC", "ene": "C=CCCCC", "yne": "C#CCCCC"}
    mcq(node, "u6-ir-ch", "Every C-H band sits below 3000 cm⁻¹. Choose the hydrocarbon.",
        [("ane", "Hexane", "Hexane has only sp³ C-H. Those stretch below 3000, from 2850 to 2960 cm⁻¹."),
         ("ene", "Hex-1-ene", "Its =C-H bonds stretch above the line, from 3020 to 3100 cm⁻¹."),
         ("yne", "Hex-1-yne", "Its terminal ≡C-H gives a sharp band at 3300 cm⁻¹, well above 3000.")],
        key_ch(opts, {"sp3 C-H"}), "ane",
        "Read the 3000 line. An sp³ C-H sits below it. Alkene and aromatic C-H sit above, because more s character makes a shorter, stiffer bond; a terminal alkyne C-H, with more s character still, is sharp at 3300.",
        ir_prov("each option's C-H by RDKit hybridisation match, read against the cited bands"),
        cue_visual("below 3000", "the C-H bands"),
        tiles=tiles3(opts, {"ane": "hexane", "ene": "hex-1-ene", "yne": "hex-1-yne"}),
        concepts=IR_C, convention=IR_SOURCE)

    # The 1500 line, from the four regions of OpenStax 12.7: above it each band names a bond, below it the fingerprint.
    regions = {"fp": (400, 1500), "grp": (1500, 4000)}
    below = [k for k, (lo, hi) in regions.items() if hi <= 1500]
    mcq(node, "u6-ir-1500", "Below 1500 cm⁻¹ the spectrum fills with crowded bands. Choose what that region is for.",
        [("fp", "Matching a known compound's spectrum", "The pattern below 1500 is unique to each compound, which is why people call it the fingerprint region. You match the whole pattern against a known spectrum instead of reading it band by band."),
         ("grp", "Reading which groups are present", "You read groups above 1500. Single bonds to H sit from 2500 to 4000, triple bonds from 2000 to 2500, double bonds such as C=O from 1500 to 2000."),
         ("co", "Finding the C=O band", "A C=O absorbs above the line, from 1670 to 1780 cm⁻¹, in the double bond region.")],
        below[0] if len(below) == 1 else None, "fp",
        "Read the 1500 line. Above it each band names a bond. Below it lies the fingerprint region, where so many bands crowd together that you match it as a whole pattern.",
        ir_prov("region boundaries quoted from OpenStax 12.7; no molecule, so nothing for RDKit to match"),
        cue_visual("below 1500", "the fingerprint region"),
        concepts=IR_C, convention=IR_SOURCE)

    # N-H count: an NH2 stretches in step and out of step, two bands; an NH has one.
    opts = {"pri": "CCCCN", "sec": "CCNCC", "ter": "CCN(C)C"}
    hits = [k for k, smi in opts.items() if amine_nh_bands(smi) == 2]
    mcq(node, "u6-ir-amine", "Two sharp bands between 3300 and 3500 cm⁻¹ point to one of these compounds.",
        [("pri", "Butan-1-amine", "An NH₂ has two N-H bonds that stretch in step and out of step, which gives two bands."),
         ("sec", "N-Ethylethanamine", "One N-H in a secondary amine means one band."),
         ("ter", "N,N-Dimethylethanamine", "With no N-H at all, a tertiary amine shows nothing there.")],
        hits[0] if len(hits) == 1 else None, "pri",
        "Count the N-H bands. A primary amine shows two, since its two N-H bonds stretch in step and out of step; a secondary shows one, a tertiary none. N-H bands are also sharper than a broad O-H.",
        ir_prov("N-H count on each option's nitrogen by RDKit substructure match, read against the cited bands"),
        cue_visual("3300-3500 cm⁻¹", "the IR bands", size=13),
        tiles=tiles3(opts, {"pri": "butan-1-amine", "sec": "N-ethylethanamine", "ter": "N,N-dimethylethanamine"}),
        level=2, concepts=IR_C, convention=IR_SOURCE)

    # C=O shifts, read against the 1715 ketone: conjugation lowers it, an ester's O raises it.
    opts = {"conj": "CC(=O)c1ccccc1", "one": "CCC(C)=O", "ester": "CCOC(C)=O"}
    bands = {k: co_band(smi) for k, smi in opts.items()}
    low = [k for k, b in bands.items() if b == min(bands.values())]
    mcq(node, "u6-ir-carbonyl", "Of these, choose the compound whose C=O band sits at the lowest wavenumber.",
        [("conj", "Acetophenone", "The ring conjugates with the C=O, giving it some single-bond character. That lowers the band to about 1690 cm⁻¹."),
         ("one", "Butan-2-one", "A plain ketone is the reference point, 1715 cm⁻¹."),
         ("ester", "Ethyl acetate", "An ester's C=O sits higher than a ketone's, at 1735 cm⁻¹.")],
        low[0] if len(low) == 1 else None, "conj",
        "Read C=O shifts from the 1715 ketone. Conjugation, or an amide's N, shares electrons with the C=O by resonance. That gives the C=O some single-bond character, so the weaker bond absorbs lower, toward 1690. An ester's extra O pulls electron density through the sigma bond instead. The C=O gets shorter and stiffer, and its band climbs toward 1735.",
        ir_prov("each option's carbonyl kind by RDKit substructure match, read against the cited C=O bands"),
        cue_visual("lowest C=O", "the IR band"),
        tiles=tiles3(opts, {"conj": "acetophenone", "one": "butan-2-one", "ester": "ethyl acetate"}),
        level=2, concepts=IR_C, convention=IR_SOURCE)


# ---------------------------------------------------------------------------
# u6-exam: match boards for the checkpoint (the split board now plays in u6-hnmr)
# ---------------------------------------------------------------------------

def exam_items() -> None:
    ipc, cle, mtbe = "CC(Cl)C", "CCCl", "COC(C)(C)C"
    pairs = [
        ("sept", "CH of 2-chloropropane", "septet", "Six H on the two CH₃ neighbours give seven lines.", split(ipc, 1).lower()),
        ("dbl", "CH₃ of 2-chloropropane", "doublet", "One H on the CH next door gives two lines.", split(ipc, 0).lower()),
        ("trip", "CH₃ of chloroethane", "triplet", "Two H on the CH₂Cl next door give three lines.", split(cle, 0).lower()),
        ("quart", "CH₂ of chloroethane", "quartet", "Three H on the CH₃ next door give four lines.", split(cle, 1).lower()),
        ("sing", "OCH₃ of 2-methoxy-2-methylpropane", "singlet", "It sits across an O from a carbon with no H. With no neighbours it stays one line.", split(mtbe, 0).lower()),
    ]
    # Audit 23 Oct, top-25 #14: the splitting board plays in u6-hnmr as its
    # connect step (the id keeps its u6-exam- prefix so saved progress still matches).
    # 30 Nov 2026: it moves with the splitting items to u6-split. It keeps levels [1, 2]: the
    # plan's level 2 retag (8g) cannot land while the pools.ts match helper builds every board at level 1.
    match(SPLIT_NODE, "u6-exam-match-split", "Match each set of H to its splitting.",
          "Count the H on neighbouring carbons, then add one.", pairs,
          "Under the n + 1 rule, n H on neighbouring carbons split a signal into n + 1 lines. A set never splits itself, so leave its own H out of n.",
          prov("rule 3, n counted on bonded carbons", S_NMR, N1), NMR_C)

    mols = [("c2h6", "CC", "zero"), ("c2h4", "C=C", "one"), ("c2h2", "C#C", "two"), ("c6h8", "C1=CC=CCC1", "three"), ("c6h6", "c1ccccc1", "four")]
    why = {
        "c2h6": "C₂ allows six H, which makes this saturated.",
        "c2h4": "Two H short of saturated, which is one pi bond.",
        "c2h2": "Four H short, because a triple bond is two pi bonds.",
        "c6h8": "Six H short of C₆H₁₄, which is three rings or pi bonds.",
        "c6h6": "Eight H short, the cost of a ring and three C=C.",
    }
    pairs = [(k, pretty(s), w, why[k], WORD[dou(s)].lower()) for k, s, w in mols]
    match("u6-exam", "u6-exam-match-dou", "Match each formula to its degrees of unsaturation.",
          "Compare each H count with the saturated CₙH₂ₙ₊₂, then halve the gap.", pairs,
          "Every two H missing from the saturated formula is one ring or one pi bond, because each ring or pi bond costs the molecule two H.",
          prov("rule 1, formula count checked against rings plus pi bonds", S_DOU), DOU_C)


# ===========================================================================
# STAGES B AND C, added 30 Nov 2026 (documentation/unit-plans/UNIT-6-PLAN.md):
# u6-split, u6-shift and the side quest u6-topicity (Stage B), u6-pieces,
# u6-isomers, u6-solve and u6-rxn-spectra (Stage C). Every entry is a DRAFT.
#
# NEW MODEL RULES, on top of rules 1 to 7:
#  8. Chemical shift, as an ORDER only. Which environment an H sits in is an
#     RDKit graph reading (h_env: on a ring, on a C=O carbon, on a carbon
#     bonded to O, N or a halogen, next to a C=O or a ring or a C=C, or plain
#     alkane). The ppm range of each environment is NOT derived: it is the
#     cited range table the Spectra tab's chart is built from
#     (scripts/gen_spectra.py H1_TABLE: Pavia, Lampman, Kriz and Vyvyan,
#     Introduction to Spectroscopy, 5th ed., chapter 3 and Appendix 3), read
#     here, never retyped. An item may say one H sits further downfield only
#     when its cited range lies wholly above every other option's AND the
#     additive predictor (gen_spectra.predict) agrees by at least 1.0 ppm.
#  9. Topicity by D replacement (u6-topicity): the molecule is embedded in 3-D
#     by RDKit, each H of the pair is swapped for D in turn, and the two
#     stereo SMILES are compared: identical, homotopic; mirror images,
#     enantiotopic; anything else, diastereotopic. That enantiotopic H share
#     one signal in an ordinary solvent is the cited convention TOPIC below.
# 10. Draw uniqueness: each drawing's key must be the ONLY structure in a
#     hand-written isomer list that fits the stated data, and every listed
#     isomer must share the key's formula. The lists for C3H8O, C4H10O,
#     C4H9Br and the benzene isomers of C9H12 are complete; the C4H8O2 list
#     holds the four esters only, because the prompt says "ester".
# 11. Pieces (u6-pieces): a piece's pattern is read off a probe molecule
#     where the piece hangs off an atom with no H (Cl), the same condition it
#     meets in every question here.
# ===========================================================================

import gen_spectra  # noqa: E402  the cited range table and the additive predictor, read only
from rdkit.Chem import AllChem  # noqa: E402

PAVIA = ("¹H shift ranges from the Spectra tab's cited range table (scripts/gen_spectra.py H1_TABLE: Pavia, Lampman, Kriz and Vyvyan, "
         "Introduction to Spectroscopy, 5th ed., Cengage 2015, chapter 3 and Appendix 3), read by the script, not retyped; "
         "only the order is graded, and the additive predictor must agree by 1.0 ppm or more")
OUTLINE = ("the instructor's ordered procedure, documentation/COURSE-OUTLINE-ORGO2.md section 3 (structure_determination): degrees of "
           "unsaturation first; scan IR, 13C and 1H for groups; integrations to fragments; re-check the formula; multiplicities to "
           "assemble; shift last and only if needed")
TOPIC = ("D replacement names H pairs: the same compound, homotopic; mirror images, enantiotopic, one signal in an ordinary solvent; "
         "diastereomers, diastereotopic, can give two signals (Chad's Prep 15.4 as the Unit 6 plan cites it; OpenStax Organic Chemistry "
         "13.7 still to be read against it)")
PIECE = "a piece's splitting is read off a probe molecule where it hangs off an atom with no H (rule 11)"
S_SHIFT = "ch. 13 (chemical shifts in 1H NMR)"
S_TOP = "ch. 13 (proton equivalence)"
S_STRUCT = "ch. 13 (uses of 1H NMR spectroscopy)"
ST_C = ("structure_determination",)

# Rule 8: chemical shift as an order.
H1_ROWS = {row[0]: row for row in gen_spectra.H1_TABLE}


def _range(box: str, shift_label: str | None = None) -> tuple[float, float, str]:
    row = H1_ROWS[box]
    if shift_label is None:
        return (row[6], row[5], row[3])
    hits = [s for s in row[11] if s[1] == shift_label]
    if len(hits) != 1:
        fail(f"range table: no shift '{shift_label}' under {box}")
        return (0.0, 0.0, "?")
    return (hits[0][3], hits[0][2], hits[0][1])


def fmt(x: float) -> str:
    return f"{x:g}"


def is_carbonyl_c(a: Chem.Atom) -> bool:
    return a.GetSymbol() == "C" and any(b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtom(a).GetSymbol() == "O" for b in a.GetBonds())


def h_env(smi: str, c: int) -> tuple[str, float, float]:
    """(environment, low ppm, high ppm) for the H on carbon c, the range read from the cited table."""
    m = mol(smi)
    a = m.GetAtomWithIdx(c)
    if a.GetSymbol() != "C" or a.GetTotalNumHs() == 0:
        fail(f"{smi}: atom {c} is not a C-H carbon")
        return ("none", 0.0, 0.0)
    nbrs = list(a.GetNeighbors())
    if a.GetIsAromatic():
        box, sub = "h-ar", None
    elif is_carbonyl_c(a):
        box, sub = "h-ald", None
    elif any(n.GetSymbol() in ("O", "N") or n.GetSymbol() in HALOGENS for n in nbrs):
        ester_o = any(n.GetSymbol() == "O" and any(x.GetIdx() != c and is_carbonyl_c(x) for x in n.GetNeighbors()) for n in nbrs)
        box, sub = ("h-c-x", "The O is an ester O") if ester_o else ("h-c-x", None)
    elif any(n.GetIsAromatic() or is_carbonyl_c(n) or any(b.GetBondType() == Chem.BondType.DOUBLE for b in n.GetBonds()) for n in nbrs):
        box, sub = "h-alpha", None
    elif all(n.GetSymbol() == "C" for n in nbrs) and not any(b.GetBondType() != Chem.BondType.SINGLE for b in a.GetBonds()):
        box, sub = "h-alkane", None
    else:
        fail(f"{smi}: atom {c} fits no environment in the range table")
        return ("none", 0.0, 0.0)
    lo, hi, title = _range(box, sub)
    return (f"{box}/{sub}" if sub else box, lo, hi)


def predicted(smi: str, c: int) -> float:
    for peak in gen_spectra.predict(mol(smi))[0]:
        if c in peak["atoms"]:
            return peak["shift"]
    fail(f"{smi}: the predictor has no peak for atom {c}")
    return 0.0


def downfield(smi: str, opts: dict[str, int]) -> str | None:
    """The option whose cited range lies wholly above every other's, checked against the predictor (rule 8)."""
    env = {k: h_env(smi, c) for k, c in opts.items()}
    best = [k for k in env if all(env[k][1] > env[j][2] for j in env if j != k)]
    if len(best) != 1:
        fail(f"{smi}: no option's cited range lies wholly above the others {env}")
        return None
    k = best[0]
    gap = predicted(smi, opts[k]) - max(predicted(smi, c) for j, c in opts.items() if j != k)
    if gap < 1.0:
        fail(f"{smi}: the predictor puts the downfield option only {gap:.2f} ppm clear")
        return None
    return k


def rng(smi: str, c: int) -> str:
    """'2.2 to 4 ppm' for the H on carbon c, from the cited table."""
    _, lo, hi = h_env(smi, c)
    return f"{fmt(lo)} to {fmt(hi)} ppm"


# Patterns: (H count, splitting) per C-H set, from rules 2 and 3.

def h_sets(smi: str) -> list[tuple[int, str, int]]:
    m = nmr_mol(smi)
    out = []
    for hs in h_classes(smi).values():
        c = m.GetAtomWithIdx(hs[0]).GetNeighbors()[0].GetIdx()
        n = neighbours_h(smi, c)
        if n + 1 not in SPLIT:
            fail(f"{smi}: a {n + 1}-line signal is beyond the SPLIT table")
        out.append((len(hs), SPLIT.get(n + 1, "?"), c))
    return sorted(out, key=lambda t: (-t[0], t[1], t[2]))


def pattern(smi: str, atoms: list[int] | None = None) -> list[tuple[int, str]]:
    return [(n, s) for n, s, c in h_sets(smi) if atoms is None or c in atoms]


def pattern_text(p: list[tuple[int, str]]) -> str:
    return ", ".join(f"{n} H {s.lower()}" for n, s in p)


def h_signals_min(smi: str) -> int:
    """
    Topological C-H classes WITHOUT rule 2's refusal. Diastereotopic H can only
    split a class further, so this is a lower bound on the real signal count:
    enough to rule a molecule OUT of "one signal", never to count it.
    """
    m = Chem.AddHs(mol(smi))
    r = ranks(m)
    return len({r[a.GetIdx()] for a in m.GetAtoms() if a.GetSymbol() == "H" and a.GetNeighbors()[0].GetSymbol() == "C"})


def ring_h(smi: str) -> int:
    return sum(a.GetTotalNumHs() for a in mol(smi).GetAtoms() if a.GetIsAromatic() and a.GetSymbol() == "C")


def chain_atoms(smi: str) -> list[int]:
    return [a.GetIdx() for a in mol(smi).GetAtoms() if a.GetSymbol() == "C" and not a.GetIsAromatic()]


# Rule 11: pieces.
PIECES: dict[str, tuple[str, list[int]]] = {
    "Ethyl": ("CCCl", [0, 1]),
    "Isopropyl": ("CC(C)Cl", [0, 1, 2]),
    "tert-Butyl": ("CC(C)(C)Cl", [0, 1, 2, 3]),
    "Propyl": ("CCCCl", [0, 1, 2]),
    "Butyl": ("CCCCCl", [0, 1, 2, 3]),
    "CH₃ with no H next door": ("CCC(C)=O", [3]),
}


def piece(name: str) -> list[tuple[int, str]]:
    smi, atoms = PIECES[name]
    return pattern(smi, atoms)


def pieces_fit(smi: str, names: list[str]) -> bool:
    want = sorted(x for n in names for x in piece(n))
    return want == sorted(pattern(smi))


def piece_for(p: list[tuple[int, str]]) -> str | None:
    hits = [n for n in PIECES if sorted(piece(n)) == sorted(p)]
    return hits[0] if len(hits) == 1 else None


# Rule 9: topicity by D replacement.

def mirror(smi: str) -> str:
    return canon(smi.replace("@@", "\0").replace("@", "@@").replace("\0", "@"))


def topicity(smi: str, c: int) -> str | None:
    m = Chem.AddHs(mol(smi))
    if AllChem.EmbedMolecule(m, randomSeed=61130) != 0:
        fail(f"{smi}: RDKit could not embed it in 3-D")
        return None
    hs = [n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() == "H"]
    if len(hs) != 2:
        fail(f"{smi}: atom {c} carries {len(hs)} H, not a pair")
        return None

    def swapped(h: int) -> str:
        mm = Chem.Mol(m)
        mm.GetAtomWithIdx(h).SetIsotope(2)
        Chem.AssignStereochemistryFrom3D(mm)
        return Chem.MolToSmiles(Chem.RemoveHs(mm))

    a, b = swapped(hs[0]), swapped(hs[1])
    if a == b:
        return "homotopic"
    if mirror(a) == b:
        return "enantiotopic"
    if mirror(a) == a or mirror(b) == b:
        fail(f"{smi}: D compounds {a} and {b} differ but one is achiral, which rule 9 does not cover")
        return None
    return "diastereotopic"


# Rule 10: drawings.

def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, brief: str | None, visual: dict, answer: str, answer_name: str,
         why: str, look_at: str, explanation: str, provenance: str, concepts: tuple[str, ...],
         candidates: list[str] | None, fits, misses: list[tuple[str, str, str]] = (), level: int = 2) -> None:
    """
    One "Draw it" entry (beats/draw). With `candidates`, the key must be the
    only listed isomer that `fits` the stated data (rule 10). Graded on the
    standard InChI RDKit writes, stereo off.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    if brief is not None:
        lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    key = canon(answer)
    if candidates is not None:
        if key not in {canon(s) for s in candidates}:
            fail(f"{id}: the key is not in its own isomer list")
        for s in candidates:
            if formula(s) != formula(answer):
                fail(f"{id}: listed isomer {s} is {formula(s)}, the key is {formula(answer)}")
        hits = [canon(s) for s in candidates if fits(s)]
        if hits != [key]:
            fail(f"{id}: the data fit {hits}, not the key alone")
    elif not fits(answer):
        fail(f"{id}: the key does not fit its own data")
    check_name(key, answer_name, id)
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "visual": visual,
        "answer": {"smiles": key, "inchi": inchi_of(key), "name": answer_name, "figure": figure(key)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    if misses:
        out = []
        for i, (s, name, says) in enumerate(misses):
            lint_copy(f"{id} miss {name}", says, CAPS["why"])
            if canon(s) == key:
                fail(f"{id}: miss {name} is the key")
            check_name(s, name, f"{id} miss")
            out.append({"id": f"{id}-miss-{i + 1}", "inchi": inchi_of(s), "smiles": canon(s), "name": name, "says": says})
        beat["misses"] = out
    if brief is not None:
        beat["brief"] = brief
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )


def data_visual(lines: list[str], caption: str, size: int = 11) -> dict:
    """A small data card: the formula and the signals a question gives, one per line."""
    step = 15 if len(lines) > 3 else 18
    top = 42 - step * (len(lines) - 1) / 2 + 4
    labels = []
    for i, text in enumerate(lines):
        shown = text.replace("_", "").replace("{", "").replace("}", "")
        if 0.6 * size * len(shown) > W - 8:
            fail(f"data card line '{text}' is too wide for the figure")
        labels.append({"x": 60.0, "y": r1(top + i * step), "t": text, "size": size})
    fig = {"bonds": [], "labels": labels}
    check_bounds(fig, caption)
    return {"kind": "structure", "figure": fig, "name": caption}


def multiplet_visual(lines: int, caption: str) -> dict:
    """n lines with Pascal's triangle heights (math.comb), drawn as sticks on a baseline."""
    heights = [math.comb(lines - 1, k) for k in range(lines)]
    top = max(heights)
    gap = 10.0
    x0 = 60 - gap * (lines - 1) / 2
    bonds = [{"x1": r1(x0 - 8), "y1": 72.0, "x2": r1(x0 + gap * (lines - 1) + 8), "y2": 72.0}]
    for k, h in enumerate(heights):
        x = r1(x0 + gap * k)
        bonds.append({"x1": x, "y1": 72.0, "x2": x, "y2": r1(72 - 52 * h / top)})
    fig = {"bonds": bonds}
    check_bounds(fig, caption)
    return {"kind": "structure", "figure": fig, "name": caption}


# ---------------------------------------------------------------------------
# Drawn spectra (5 Dec 2026, orgo2-dec04 units-6-7 round 2). The data card's
# lines become plots: beats/mcq/spectraPlot.ts draws exactly what this writes.
#   1H: the shift of each C-H set from gen_spectra's additive predictor (the
#       same number rule 8 already checks orders against), the H count and the
#       n + 1 lines from rules 2 and 3, Pascal heights (math.comb); an O-H or
#       N-H as gen_spectra's exchangeable broad singlet. The lines are drawn
#       wide (J shown at SPREAD ppm per Hz) so a phone shows the splitting; a
#       plot whose signals would touch is refused.
#   13C: one stick per RDKit equivalence class at gen_spectra's shift, which
#       must give rule 4's count; a carbon with no H is drawn shorter, as it is
#       on a real spectrum.
#   IR: gen_spectra's band list; the C=O placed at the cited band (co_band)
#       when the unit has one; only the C=O and O-H dips carry a number.
# 10 Dec 2026 (round 2, the critic's gap): the additive predictor put
# pinacolone's quaternary C at 56 ppm (measured 44.3, inside the C-O range).
# Every plotted shift is now a MEASURED one from NMRShiftDB2
# (scripts/u6_nmr_reference.py writes u6_nmr_reference.json):
#   13C: a stick without a measured shift is refused.
#   1H: measured, from NMRShiftDB2, or for the three molecules it has no 1H
#       for (methyl propanoate, 2,2-dimethylpropanal, propiophenone) from the
#       CDCl3 pages u6_nmr_reference.SUPPLEMENT_1H cites. A molecule with no
#       measured 1H may plot the predictor only inside its environment's cited
#       range (h_env), captioned "estimated". Round 3 (10 Dec): 1H comes from CDCl3
#       spectra only (u6_nmr_reference.TIERS_1H); 2-methoxypropane has none and is
#       now plotted as estimated (its "Unreported" entry put the CH3 at 0.93).
#   An O-H or N-H hump stays at the predictor's place, gated inside the cited
#       O-H range, because it moves with concentration; the caption says so.
#   Gate: a measured shift further than SHIFT_TOL from the predictor is
#       refused as a likely misassignment in the database (it caught
#       cyclopentanol's swapped CH and OH), so no plotted number goes unchecked.
# ---------------------------------------------------------------------------

SPREAD = 0.017  # display ppm per Hz of J on a 10 ppm axis, scaled with the axis
SIM_CAPTION = "Simulated from the structure."  # SpectraCard adds "Splitting drawn wide." on the 1H tab only
MEASURED_CAPTION = "Measured shifts."  # NMRShiftDB2, or the CDCl3 pages u6_nmr_reference cites
ESTIMATED_CAPTION = "Shifts estimated from the structure."
NMR_REF = json.loads((Path(__file__).resolve().parent / "u6_nmr_reference.json").read_text(encoding="utf-8"))["molecules"]
SHIFT_TOL = {"1H": 0.7, "13C": 15.0}  # round 3: tighter fails on right values (tert-butyl bromide 1.82, measured, is 0.6 off); the CDCl3-only rule caught the bad 1H
SHIFT_LOG: dict[str, list[tuple[str, float, float]]] = {}  # smi -> (what, predicted, plotted), printed by main()
_ESTIMATED: set[str] = set()
_EXCH: set[str] = set()
EXCH_NOTE = " The O-H moves with concentration."


def measured(smi: str, nucleus: str, atoms: list[int], pred: float) -> float | None:
    """The NMRShiftDB2 shift for these equivalent atoms, gated against the predictor (SHIFT_TOL)."""
    e = NMR_REF.get(smi, {}).get(nucleus)
    vals = [e["shifts"].get(str(a)) for a in atoms] if e else [None]
    if any(v is None for v in vals):
        return None
    v = round(sum(vals) / len(vals), 2)
    if abs(v - pred) > SHIFT_TOL[nucleus]:
        fail(f"{smi}: measured {nucleus} {v} at atoms {atoms} is {abs(v - pred):.1f} ppm from the predictor's {pred}; check the assignment")
    SHIFT_LOG.setdefault(smi, []).append((f"{nucleus} {atoms}", pred, v))
    return v


def h_shift_plotted(smi: str, c: int) -> float:
    """1H shift for the H on carbon c: measured, else the predictor inside the cited range."""
    pred = predicted(smi, c)
    v = measured(smi, "1H", [c], pred)
    if v is not None:
        return v
    env, lo, hi = h_env(smi, c)
    if not lo <= pred <= hi:
        fail(f"{smi}: no measured 1H for atom {c}, and the predictor's {pred} is outside the cited {env} range {lo} to {hi}")
    _ESTIMATED.add(smi)
    SHIFT_LOG.setdefault(smi, []).append((f"1H [{c}] estimated, cited {lo}-{hi}", pred, pred))
    return pred


def h1_panel(smi: str, exch: bool = True) -> dict:
    m = mol(smi)
    sets = h_sets(smi)
    sigs, ring = [], []
    for n_h, _, c in sets:
        n = neighbours_h(smi, c)
        one = {"at": h_shift_plotted(smi, c), "nH": n_h, "tree": [(n, 7.0)] if n else []}
        (ring if m.GetAtomWithIdx(c).GetIsAromatic() else sigs).append(one)
    # Ring H whose shifts lie within 0.35 ppm overlap on a real spectrum too: one cluster, its H counts summed.
    ring.sort(key=lambda x: x["at"])
    groups: list[list[dict]] = []
    for r in ring:
        if groups and r["at"] - groups[-1][-1]["at"] <= 0.35:
            groups[-1].append(r)
        else:
            groups.append([r])
    for grp in groups:
        n_h = sum(x["nH"] for x in grp)
        sigs.append({"at": sum(x["at"] * x["nH"] for x in grp) / n_h, "nH": n_h, "parts": grp} if len(grp) > 1 else grp[0])
    if exch:
        for peak in gen_spectra.predict(m)[0]:
            if peak["exch"]:
                # An O-H or N-H moves with concentration, so no one measured value is right; the
                # predictor's place stands, gated inside the cited range, and the caption says so.
                box = "h-acid" if "acid" in str(peak["env"]).lower() else "h-oh"
                lo, hi, _ = _range(box)
                if not lo <= peak["shift"] <= hi:
                    fail(f"{smi}: the exchangeable H at {peak['shift']} is outside the cited {box} range {lo} to {hi}")
                _EXCH.add(smi)
                sigs.append({"at": peak["shift"], "nH": peak["nH"], "broad": True})
    return peak_labels(h1_from(sigs, smi), "signals", 0.75, 1)


# Round 3 (10 Dec 2026, critic: "no peak numbers"): each 13C stick and each 1H signal carries
# its plotted shift as a label, the way a worked spectrum in a textbook is marked. Two labels
# closer than `gap` ppm would print on top of each other, so the right one of the pair is
# lifted a row; three in a row that close are refused. An O-H hump gets no number (it moves).
def peak_labels(panel: dict, key: str, gap: float, digits: int) -> dict:
    items = sorted((x for x in panel[key] if not x.get("broad")), key=lambda x: -x["at"])
    prev = None
    for x in items:
        x["label"] = f"{x['at']:.{digits}f}"
        if prev is not None and prev["at"] - x["at"] < gap:
            if prev.get("lift"):
                fail(f"three peak labels within {gap} ppm near {x['at']}: they cannot all be read")
            x["lift"] = True
        prev = x
    return panel


def h1_from(sigs: list[dict], what: str) -> dict:
    """sigs: {at, nH, tree: [(n equivalent neighbours, J Hz), ...]} or {at, nH, broad}. Lines by Pascal per coupling."""
    top = max(s["at"] for s in sigs)
    axis = 10 if top < 9.4 else 13
    biggest = max(s["nH"] for s in sigs)
    for factor in (1.0, 0.8, 0.6, 0.45, 0.35):
        out = []
        for s in sigs:
            if s.get("broad"):
                out.append({"at": round(s["at"], 2), "nH": s["nH"], "lines": [], "broad": True})
                continue
            lines = []
            for part in s.get("parts", [s]):
                pl = [(part["at"] - s["at"], 1.0)]
                for n, j in part.get("tree", []):
                    step = j * SPREAD * axis / 10 * factor
                    new: dict[float, float] = {}
                    for x, w in pl:
                        for k in range(n + 1):
                            key = round(x + (k - n / 2) * step, 4)
                            new[key] = new.get(key, 0.0) + w * math.comb(n, k)
                    pl = sorted(new.items())
                total = sum(w for _, w in pl)
                lines += [(x, w * part["nH"] / total) for x, w in pl]
            merged: dict[float, float] = {}
            for x, w in lines:
                merged[round(x, 3)] = merged.get(round(x, 3), 0.0) + w
            lines = sorted(merged.items())
            tall = max(w for _, w in lines)
            size = 0.55 + 0.45 * s["nH"] / biggest
            out.append({"at": round(s["at"], 2), "nH": s["nH"],
                        "lines": [[round(s["at"] + x, 3), round(size * max(w / tall, 0.1), 3)] for x, w in lines]})
        spans = sorted(((x["at"] + 0.3, x["at"] - 0.3) if x.get("broad") else (max(l[0] for l in x["lines"]), min(l[0] for l in x["lines"])))
                       for x in out)
        if all(a[0] + 0.12 < b[1] for a, b in zip(spans, spans[1:])):
            return {"kind": "h1", "max": axis, "signals": out}
    fail(f"{what}: 1H signals overlap on the plot ({[round(s['at'], 2) for s in sigs]})")
    return {"kind": "h1", "max": axis, "signals": []}


def c13_panel(smi: str) -> dict:
    m = mol(smi)
    peaks = gen_spectra.predict(m)[1]
    if len(peaks) != c_signals(smi):
        fail(f"{smi}: gen_spectra gives {len(peaks)} 13C signals, rule 4 gives {c_signals(smi)}")
    out = []
    for p in peaks:
        bare = all(m.GetAtomWithIdx(a).GetTotalNumHs() == 0 for a in p["atoms"])
        at = measured(smi, "13C", p["atoms"], p["shift"])
        if at is None:
            fail(f"{smi}: no measured 13C shift for atoms {p['atoms']}; add it to scripts/u6_nmr_reference.py PLOTTED and rerun that")
            at = p["shift"]
        out.append({"at": round(at, 1), "h": 0.45 if bare else 0.9})
    xs = sorted(p["at"] for p in out)
    if any(b - a < 1.5 for a, b in zip(xs, xs[1:])):
        fail(f"{smi}: two 13C sticks within 1.5 ppm, drawn as one")
    return peak_labels({"kind": "c13", "max": 220, "peaks": out}, "peaks", 13.0, 0)


def ir_panel(smi: str) -> dict:
    m = mol(smi)
    bands = []
    has_co = "C=O" in ir_bands(smi)
    cited = None
    if has_co:
        hit = [b for _, sma, b in CO_BAND if m.HasSubstructMatch(Chem.MolFromSmarts(sma))]
        cited = hit[0] if hit else None
    drawn_co = drawn_oh = False
    for b in gen_spectra.ir_bands(m):
        lo, hi = min(b["lo"], b["hi"]), max(b["lo"], b["hi"])
        centre, half = (lo + hi) / 2, (hi - lo) / 2
        depth = {"strong": 0.85, "medium": 0.5, "weak": 0.25}[b["strength"]]
        label = None
        if b["label"] == "C=O stretch":
            drawn_co = True
            centre, half, label = (cited or centre), 14, str(cited or round(centre / 5) * 5)
        elif b["label"].startswith("O-H"):
            drawn_oh = True
            half = max(half * 0.6, 150)
            label = str(round(centre / 50) * 50)
        elif b["broad"]:
            half = max(half * 0.6, 120)
        else:
            half = min(max(half * 0.5, 12), 60)
        if any(abs(x["at"] - centre) < 1 for x in bands):
            continue  # an ester's C-O and an ether's C-O are one band
        bands.append({"at": centre, "half": half, "depth": depth, **({"label": label} if label else {})})
    if drawn_co != has_co or drawn_oh != (has_oh(smi) or "acid O-H" in ir_bands(smi)):
        fail(f"{smi}: the drawn IR disagrees with the unit's band rules (C=O {drawn_co}, O-H {drawn_oh})")
    return {"kind": "ir", "bands": bands}


def spectra_visual(smi: str, kinds: tuple[str, ...] = ("ir", "c13", "h1"), caption: str = "the spectra",
                   formula: bool = True, card: list[str] | None = None, steps: list[tuple[str, str | None]] | None = None,
                   exch: bool = True) -> dict:
    """A drawn-spectra visual for smi. `card` is the old data card, kept as the figure for readers that draw no spectra."""
    panels = []
    _ESTIMATED.discard(smi)
    _EXCH.discard(smi)
    for k in kinds:
        panels.append(ir_panel(smi) if k == "ir" else c13_panel(smi) if k == "c13" else h1_panel(smi, exch))
    base = data_visual(card, caption) if card else formula_visual(smi, caption)
    nmr = any(k in ("c13", "h1") for k in kinds)
    cap = SIM_CAPTION if not nmr else ESTIMATED_CAPTION if smi in _ESTIMATED else MEASURED_CAPTION
    if nmr and "h1" in kinds and smi in _EXCH:
        cap += EXCH_NOTE
    spectra = {"panels": panels, "caption": cap}
    # Round 3 rerun (10 Dec 2026): one caption read wrong on the other tabs ("Measured shifts." under a
    # simulated IR; "estimated" or the O-H note under a measured 13C), so each tab gets its own line.
    if nmr:
        caps = {"ir": SIM_CAPTION, "c13": MEASURED_CAPTION, "h1": cap}
        spectra["captions"] = {k: caps[k] for k in kinds}
    if formula:
        spectra["formula"] = fig_formula(smi)
    out = {**base, "spectra": spectra}
    if steps:
        out["steps"] = steps_out(steps)
    return out


def steps_out(steps: list[tuple[str, str | None]]) -> list[dict]:
    out = []
    for text, panel in steps:
        lint_copy("worked step", text, CAPS["why"])
        out.append({"text": text, **({"panel": panel} if panel else {})})
    return out


def formula_named(smi: str) -> dict:
    fig = {"bonds": [], "labels": [{"x": 60.0, "y": 50.0, "t": fig_formula(smi), "size": 20}]}
    check_bounds(fig, smi)
    return {"figure": fig, "name": pretty(smi)}


C4H10O = {"CCCCO": "butan-1-ol", "CCC(C)O": "butan-2-ol", "CC(C)CO": "2-methylpropan-1-ol", "CC(C)(C)O": "2-methylpropan-2-ol",
          "CCOCC": "ethoxyethane", "CCCOC": "1-methoxypropane", "COC(C)C": "2-methoxypropane"}
C3H8O = {"CCCO": "propan-1-ol", "CC(C)O": "propan-2-ol", "CCOC": "methoxyethane"}
C4H9BR = {"CCCCBr": "1-bromobutane", "CCC(C)Br": "2-bromobutane", "CC(C)CBr": "1-bromo-2-methylpropane", "CC(C)(C)Br": "2-bromo-2-methylpropane"}
C4H8O2_ESTERS = {"CCOC(C)=O": "ethyl acetate", "CCC(=O)OC": "methyl propanoate", "CCCOC=O": "propyl formate", "CC(C)OC=O": "propan-2-yl formate"}
C9H12_ARENES = {"CCCc1ccccc1": "propylbenzene", "CC(C)c1ccccc1": "propan-2-ylbenzene", "CCc1ccccc1C": "1-ethyl-2-methylbenzene",
                "CCc1cccc(C)c1": "1-ethyl-3-methylbenzene", "CCc1ccc(C)cc1": "1-ethyl-4-methylbenzene",
                "Cc1cccc(C)c1C": "1,2,3-trimethylbenzene", "Cc1ccc(C)c(C)c1": "1,2,4-trimethylbenzene", "Cc1cc(C)cc(C)c1": "1,3,5-trimethylbenzene"}


def has_oh(smi: str) -> bool:
    return "alcohol O-H" in ir_bands(smi)


# Play order inside each new lesson: the plan's order, mixing ideas (no idea
# more than three in a row). Entries not named keep their build order after these.
ORDER = {
    "u6-split": ["u6-split-meet", "u6-hnmr-triplet", "u6-split-why-own", "u6-hnmr-quartet", "u6-hnmr-singlet", "u6-split-why-o",
                 "u6-hnmr-septet", "u6-hnmr-sextet", "u6-exam-match-split", "u6-split-draw-tbubr"],
}

# Pool entries that live outside this script: u6-rxn-spectra also plays six of the
# nine product-from-NMR questions (content/u6/nmrProduct.ts, from scripts/gen_spectra.py).
EXTERNAL = {"u6-rxn-spectra": 6}


def entry_id(e: dict) -> str:
    return e.get("id") or e["beat"]["id"]


# ---------------------------------------------------------------------------
# u6-split: the n + 1 rule (Stage B)
# ---------------------------------------------------------------------------

def node_split() -> None:
    node = SPLIT_NODE
    sec = S_NMR
    lines = 3
    mcq(node, "u6-split-meet", "A ¹H signal split into three lines has a name. Choose it.",
        [("t", "Triplet", "Three lines make a triplet. By the n + 1 rule, two H on the carbons next door give three lines."),
         ("q", "Quartet", "A quartet has four lines, which takes three H next door."),
         ("d", "Doublet", "A doublet has two lines, which takes one H next door.")],
        key_val({"t": SPLIT[3], "q": SPLIT[4], "d": SPLIT[2]}, SPLIT[lines]), "t",
        f"A signal next to n H on neighbouring carbons splits into n + 1 lines. The line heights follow Pascal's triangle, so a triplet stands {' : '.join(str(math.comb(lines - 1, k)) for k in range(lines))}.",
        prov("rule 3's SPLIT table, line heights from Pascal's triangle (math.comb)", sec, N1),
        multiplet_visual(lines, "one ¹H signal"), brief="Splitting means one signal shows as several close lines.",
        level=0, concepts=NMR_C, convention=N1)

    cle = "CCCl"
    n, own = neighbours_h(cle, 0), h_on(cle, 0)
    mcq(node, "u6-split-why-own", "Chloroethane's CH₃ is a triplet, not a quartet. Choose the reason.",
        [("nbr", "It counts the two H on the CH₂ next door", "n is the H on the neighbouring carbon. The CH₂ carries two, and two plus one gives three lines."),
         ("own", "Its own three H split it", "A common mix-up. H in one set never split each other, so the CH₃'s own three H add nothing to n."),
         ("cl", "The Cl adds a line", "Cl carries no H, so it adds nothing to n.")],
        "nbr" if SPLIT[n + 1] == "Triplet" and SPLIT[own + 1] == "Quartet" else None, "nbr",
        "Count only the H on the neighbouring carbons, never the H of the set itself. Chloroethane's CH₃ sees the CH₂'s two H, so it is a triplet.",
        prov("rule 3, n counted on bonded carbons, own set left out", sec, N1),
        structure(cle, "chloroethane", "chloroethane, CH₃ circled", marks=[0]), concepts=NMR_C, convention=N1)

    ea = "CC(=O)OCC"
    eth_me = 5
    if [x.GetSymbol() for x in mol(ea).GetAtomWithIdx(eth_me).GetNeighbors()] != ["C"] or h_on(ea, eth_me) != 3:
        fail("u6-split-why-o: atom 5 is meant to be the ethyl CH3")
    mcq(node, "u6-split-why-o", "Ethyl acetate's circled CH₃ is a singlet. Choose the reason.",
        [("co", "Its only neighbour, the C=O carbon, has no H", "The C=O carbon carries no H, so n is zero and the signal stays one line."),
         ("o", "The ester O pulls its H away", "A common mix-up. An O nearby changes where a signal sits, not how it splits. Splitting counts H next door."),
         ("all", "Every CH₃ gives a singlet", f"The ethyl CH₃ in this same molecule is a {split(ea, eth_me).lower()}. What decides is the H on the carbon next door.")],
        "co" if neighbours_h(ea, 0) == 0 and h_on(ea, 1) == 0 else None, "co",
        "A group splits only from H on the carbons bonded to it. An O or a C=O carbon carries no H, so groups on either side of one do not split each other.",
        prov("rule 3, n counted on bonded carbons", sec, N1),
        structure(ea, "ethyl acetate", "ethyl acetate, acetyl CH₃ circled", marks=[0]), level=2, concepts=NMR_C, convention=N1)

    key = "CC(C)(C)Br"
    draw(node, "u6-split-draw-tbubr", "C₄H₉Br shows one ¹H signal, a 9 H singlet. Draw it.",
         "Nine H in one set need a lot of symmetry, with no H next door.",
         spectra_visual(key, ('h1',), "the data", card=["C_4H_9Br", "one ¹H signal", "9 H, singlet"]),
         key, "2-bromo-2-methylpropane",
         "Three CH₃ groups on one carbon make all nine H one set. The carbon they share carries Br and no H, so the signal is a singlet.",
         "Count the sets first. One signal of 9 H means three matching CH₃ groups with no H on the carbon between them.",
         "2-Bromo-2-methylpropane is the only C₄H₉Br with one ¹H signal. Its three CH₃ groups sit on a carbon with no H, so nothing splits them.",
         prov("rule 10 over all four C4H9Br isomers: H classes (a lower bound for the one with a stereocentre) and rule 3 splitting", sec, N1),
         NMR_C, list(C4H9BR), lambda s: h_signals_min(s) == 1 and pattern(s) == [(9, "Singlet")],
         misses=[("CC(C)CBr", "1-bromo-2-methylpropane", f"Its CH₂Br and CH sit apart from the CH₃ groups, so it gives {WORD[h_signals_min('CC(C)CBr')].lower()} signals.")])


# ---------------------------------------------------------------------------
# u6-shift: chemical shift, as an order (Stage B)
# ---------------------------------------------------------------------------

def node_shift() -> None:
    node = "u6-shift"
    sec = S_SHIFT
    mcq(node, "u6-shift-meet", "On a ¹H spectrum, downfield is one direction. Choose it.",
        [("left", "To the left, at larger ppm", "Downfield means left, toward larger ppm. H there have less electron density around them, which is called deshielded."),
         ("right", "To the right, at smaller ppm", "That is upfield. H there keep more electron density around them, which shields them."),
         ("more", "Toward more shielded H", "A common mix-up. Downfield H are deshielded, with less electron density around them.")],
        "left", "left",
        "The ppm scale grows to the left. Downfield, deshielded and further left all mean the same thing: less electron density around the H.",
        prov("definition of the ppm scale; downfield equals deshielded, COURSE-OUTLINE-ORGO2.md section 3 (spectroscopy_nmr)", sec, PAVIA),
        cue_visual("downfield", "on a ¹H spectrum"), brief="Chemical shift, in ppm, says where along the spectrum a signal sits.",
        level=0, concepts=NMR_C, convention=PAVIA)

    cp = "CCCCl"
    opts = {"cl": 2, "mid": 1, "me": 0}
    mcq(node, "u6-shift-clpr", "In 1-chloropropane, choose the H that sit furthest downfield.",
        [("cl", "The H on the CH₂ bonded to Cl", f"Their carbon carries Cl, which puts them in the {rng(cp, 2)} range, left of every other H here."),
         ("mid", "The H on the middle CH₂", f"Only carbons surround this CH₂, so it sits with plain alkane H, {rng(cp, 1)}."),
         ("me", "The H on the CH₃", f"These are plain alkane H, {rng(cp, 0)}, at the right of the spectrum.")],
        downfield(cp, opts), "cl",
        "An electronegative atom on a carbon pulls electron density away from that carbon's H. Less density means less shielding, so those H sit further left.",
        prov("rule 8: environments by RDKit, ranges from the cited table, order checked by the predictor", sec, PAVIA),
        structure(cp, "1-chloropropane"), concepts=NMR_C, convention=PAVIA)

    mcq(node, "u6-shift-why-ewg", "Choose why 1-chloropropane's CH₂Cl H sit furthest left.",
        [("pull", "Cl pulls electron density away from them", "Cl is electronegative. It draws density off the CH₂, so those H are deshielded and sit downfield. This pull through bonds is called induction."),
         ("nbr", "They have the most H next door", "A common mix-up. H next door set the splitting, not the shift. The shift reads what sits on the carbon."),
         ("own", "Cl's own H show up there", "Cl carries no H, so it gives no ¹H signal of its own.")],
        "pull" if h_env(cp, 2)[0] == "h-c-x" else None, "pull",
        "Shift reads an H's surroundings. An electronegative neighbour such as Cl, O or N pulls density away, which deshields the H and moves it left.",
        prov("rule 8: the CH2Cl's environment by RDKit; the reason is the cited table's own entry for H on a C bonded to a halogen", sec, PAVIA),
        structure(cp, "1-chloropropane", "1-chloropropane, CH₂Cl circled", marks=[2]), concepts=NMR_C, convention=PAVIA)

    eb = "CCc1ccccc1"
    opts = {"ring": 3, "ch2": 1, "ch3": 0}
    mcq(node, "u6-shift-aromatic", "In ethylbenzene, choose the H that sit furthest downfield.",
        [("ring", "The H on the ring", f"Ring H sit at {rng(eb, 3)}. The ring's circulating pi electrons deshield them."),
         ("ch2", "The H on the CH₂", f"A CH₂ on a ring sits at {rng(eb, 1)}, well right of the ring H."),
         ("ch3", "The H on the CH₃", f"These are plain alkane H, {rng(eb, 0)}, the furthest right.")],
        downfield(eb, opts), "ring",
        "H on a benzene ring sit far downfield, because the ring's circulating pi electrons deshield them. No sp³ C-H comes close.",
        prov("rule 8: environments by RDKit, ranges from the cited table, order checked by the predictor", sec, PAVIA),
        structure(eb, "ethylbenzene"), concepts=NMR_C, convention=PAVIA)

    ma = "COC(C)=O"
    if h_signals(ma) != 2 or pattern(ma) != [(3, "Singlet"), (3, "Singlet")]:
        fail("u6-shift-ester-o: the copy says two CH3 singlets")
    opts = {"och3": 0, "ch3": 3}
    key = downfield(ma, opts)
    mcq(node, "u6-shift-ester-o", "Methyl acetate has two CH₃ singlets. Choose the one further downfield.",
        [("och3", "The CH₃ on the O", f"It sits on a carbon bonded to an ester O, {rng(ma, 0)}."),
         ("ch3", "The CH₃ on the C=O", f"A CH₃ beside a C=O sits at {rng(ma, 3)}, right of the OCH₃."),
         ("same", "Neither, they give one signal", "A common mix-up. The two CH₃ groups sit on different atoms, O and C=O, so they are two signals in different places.")],
        key, "och3",
        "When splitting cannot help, shift can. An O on the carbon itself pulls harder than a C=O one bond further away, so the OCH₃ sits left of the CH₃ on the C=O.",
        prov("rule 8: environments by RDKit, ranges from the cited table, order checked by the predictor", sec, PAVIA),
        structure(ma, "methyl acetate"), level=2, concepts=NMR_C, convention=PAVIA)

    bal = "CCCC=O"
    opts = {"cho": 3, "ch2": 2, "ch3": 0}
    mcq(node, "u6-shift-aldehyde", "In butanal, choose the H that sit furthest downfield.",
        [("cho", "The H on the C=O carbon", f"An aldehyde H sits at {rng(bal, 3)}, where few other signals land."),
         ("ch2", "The H on the CH₂ next to the C=O", f"A CH₂ beside a C=O sits at {rng(bal, 2)}, far right of the aldehyde H."),
         ("ch3", "The H on the CH₃", f"These are plain alkane H, {rng(bal, 0)}.")],
        downfield(bal, opts), "cho",
        "The aldehyde H sits on the C=O carbon itself. The O pulls density away and the C=O's pi electrons deshield it further, so it lands far left.",
        prov("rule 8: environments by RDKit, ranges from the cited table, order checked by the predictor", sec, PAVIA),
        structure(bal, "butanal"), level=2, concepts=NMR_C, convention=PAVIA)

    key = "CCOC(C)=O"
    ester_o = _range("h-c-x", "The O is an ester O")

    def fits(s: str) -> bool:
        sets = h_sets(s)
        if sorted((n, m) for n, m, _ in sets) != sorted([(3, "Singlet"), (3, "Triplet"), (2, "Quartet")]):
            return False
        q = [c for n, m, c in sets if m == "Quartet"][0]
        _, lo, hi = h_env(s, q)
        return (lo, hi) == ester_o[:2]

    mp = "CCC(=O)OC"
    draw(node, "u6-shift-draw-ester",
         f"A C₄H₈O₂ ester: 3 H singlet, 3 H triplet, 2 H quartet at {fmt(ester_o[0])} to {fmt(ester_o[1])} ppm. Draw it.",
         "The quartet's shift says what its carbon is bonded to.",
         spectra_visual(key, ('h1',), "the ¹H signals", card=["C_4H_8O_2", "3 H, singlet", "3 H, triplet", "2 H, quartet"]),
         key, "ethyl acetate",
         f"The 2 H quartet at {fmt(ester_o[0])} to {fmt(ester_o[1])} ppm is a CH₂ on the ester O, so the ethyl sits on the O. The CH₃ singlet then sits on the C=O: ethyl acetate.",
         "Splitting gives a lone CH₃ and an ethyl either way. Ask what the quartet's carbon is bonded to, an O or a C=O.",
         "Two C₄H₈O₂ esters share the singlet, triplet and quartet. Only shift separates them: an OCH₂ sits further left than a CH₂ on a C=O.",
         prov("rule 10 over the four C4H8O2 esters: rule 3 splitting, then rule 8 for the quartet's cited range", sec, PAVIA),
         NMR_C, list(C4H8O2_ESTERS), fits,
         misses=[(mp, "methyl propanoate", f"Same three signals, but its quartet is a CH₂ on the C=O, at {rng(mp, 1)}.")])


# ---------------------------------------------------------------------------
# u6-topicity: when two H on one carbon differ (Stage B side quest)
# ---------------------------------------------------------------------------

TOP_OPTS = {
    "homo": ("Homotopic", "Swapping either H gives the same compound. Homotopic H are interchangeable, so they always give one signal."),
    "enan": ("Enantiotopic", "Swapping each H in turn gives two mirror-image compounds. Such H are called enantiotopic."),
    "dia": ("Diastereotopic", "Swapping each H in turn gives two diastereomers, stereoisomers that are not mirror images. Such H are called diastereotopic."),
}
TOP_KEY = {"homotopic": "homo", "enantiotopic": "enan", "diastereotopic": "dia"}


def top_options(right: str, right_why: str) -> list[tuple[str, str, str]]:
    out = [(right, TOP_OPTS[right][0], right_why)]
    out += [(k, t, w) for k, (t, w) in TOP_OPTS.items() if k != right]
    return out


def node_topicity() -> None:
    node = "u6-topicity"
    sec = S_TOP
    dcm = "ClCCl"
    t = topicity(dcm, 1)
    mcq(node, "u6-top-meet", "Swap either H of dichloromethane for D and you get one compound. Choose the term.",
        top_options("homo", "Both swaps give the same CHDCl₂, so the two H are homotopic, fully interchangeable."),
        TOP_KEY.get(t or ""), "homo",
        "Test a pair of H by swapping each for D, one at a time. The same compound both times means homotopic H, which always share one signal.",
        prov("rule 9, D replacement on an RDKit 3-D embedding", sec, TOPIC),
        structure(dcm, "dichloromethane"), brief="D is deuterium, a heavy H. Swapping it in marks one H at a time.",
        level=0, concepts=NMR_C, convention=TOPIC)

    pr = "CCC"
    t = topicity(pr, 1)
    mcq(node, "u6-top-homo", "Choose the term for the two H on propane's circled CH₂.",
        top_options("homo", "Either swap gives the same CH₃CHDCH₃, which has no stereocentre. The two H are homotopic."),
        TOP_KEY.get(t or ""), "homo",
        "A CH₂ between two identical groups gives the same compound whichever H you swap, so its H are homotopic.",
        prov("rule 9, D replacement on an RDKit 3-D embedding", sec, TOPIC),
        structure(pr, "propane", "propane, CH₂ circled", marks=[1]), concepts=NMR_C, convention=TOPIC)

    bre = "CCBr"
    t = topicity(bre, 1)
    mcq(node, "u6-top-enantio", "Choose the term for the two H on bromoethane's circled CH₂.",
        top_options("enan", "Each swap makes CH₃CHDBr with a new stereocentre, one swap giving the mirror image of the other. The H are enantiotopic."),
        TOP_KEY.get(t or ""), "enan",
        "When the two swaps give mirror images, the H are enantiotopic. That happens on a CH₂ whose other two groups differ, with no stereocentre elsewhere.",
        prov("rule 9, D replacement on an RDKit 3-D embedding", sec, TOPIC),
        structure(bre, "bromoethane", "bromoethane, CH₂ circled", marks=[1]), concepts=NMR_C, convention=TOPIC)

    signals = {"homotopic": "One signal", "enantiotopic": "One signal", "diastereotopic": "Can be two signals"}
    mcq(node, "u6-top-signals", "Bromoethane's CH₂ H are enantiotopic. Choose how many ¹H signals they give.",
        [("one", "One signal", "Mirror-image surroundings are identical to the spectrometer in an ordinary solvent, so the two H share one signal."),
         ("two", "Two signals", "A common mix-up. Only diastereotopic H can split into two signals. Enantiotopic H give one."),
         ("split", "It depends on the splitting", "Splitting comes from H next door. It does not change how many signals a set gives.")],
        "one" if signals.get(t or "") == "One signal" else None, "one",
        "Enantiotopic H share one signal in an ordinary solvent, because their surroundings are mirror images. Only diastereotopic H can give two.",
        prov("rule 9 names the pair; one signal per enantiotopic pair is the cited convention", sec, TOPIC),
        structure(bre, "bromoethane", "bromoethane, CH₂ circled", marks=[1]), concepts=NMR_C, convention=TOPIC)

    clb = "CC(Cl)CC"
    both = {topicity("C[C@@H](Cl)CC", 3), topicity("C[C@H](Cl)CC", 3)}
    mcq(node, "u6-top-why", "The two H on 2-chlorobutane's circled CH₂ can give two signals. Choose why.",
        [("dia", "The stereocentre next door makes them differ", "Swap each for D and you get two diastereomers. Diastereomers differ in shape, so these H sit in different surroundings."),
         ("cl", "The Cl splits them apart", "Cl carries no H, so it splits nothing. What differs is where each H sits in space."),
         ("carbon", "They sit on different carbons", "Both sit on the same CH₂. Only their places in space differ.")],
        "dia" if both == {"diastereotopic"} else None, "dia",
        "Next to a stereocentre, the two H of a CH₂ never trade places by any symmetry. They are diastereotopic, and their signals can differ.",
        prov("rule 9 on both enantiomers of 2-chlorobutane, D replacement on an RDKit 3-D embedding", sec, TOPIC),
        structure(clb, "2-chlorobutane", "2-chlorobutane, CH₂ circled", marks=[3]), level=2, concepts=NMR_C, convention=TOPIC)

    bol = "CC(O)CC"
    t = {topicity("C[C@@H](O)CC", 3), topicity("C[C@H](O)CC", 3)}
    mcq(node, "u6-top-dia", "Choose the term for the two H on butan-2-ol's circled CH₂.",
        top_options("dia", "The CH beside them is a stereocentre, so the two swaps give diastereomers. The H are diastereotopic."),
        TOP_KEY.get(t.pop() if len(t) == 1 else ""), "dia",
        "A CH₂ next to a stereocentre holds diastereotopic H. Their surroundings differ, so they can give two signals.",
        prov("rule 9 on both enantiomers of butan-2-ol, D replacement on an RDKit 3-D embedding", sec, TOPIC),
        structure(bol, "butan-2-ol", "butan-2-ol, CH₂ circled", marks=[3]), level=2, concepts=NMR_C, convention=TOPIC)


# ---------------------------------------------------------------------------
# u6-pieces: from integration to pieces (Stage C)
# ---------------------------------------------------------------------------

def node_pieces() -> None:
    node = "u6-pieces"
    sec = S_STRUCT

    def why_piece(name: str) -> str:
        return f"{name} gives {pattern_text(piece(name))}."

    target = [(3, "Triplet"), (2, "Quartet")]
    mcq(node, "u6-pc-meet-ethyl", "A 3 H triplet and a 2 H quartet. Choose the piece they make.",
        [("et", "Ethyl", "The CH₃ sees the CH₂'s two H, a triplet. The CH₂ sees three, a quartet. They split each other, so they are one ethyl."),
         ("ipr", "Isopropyl", why_piece("Isopropyl").replace("Isopropyl gives", "An isopropyl gives a")),
         ("tbu", "tert-Butyl", why_piece("tert-Butyl").replace("tert-Butyl gives", "A tert-butyl gives a"))],
        {"Ethyl": "et", "Isopropyl": "ipr", "tert-Butyl": "tbu"}.get(piece_for(target) or ""), "et",
        "Signals that split each other belong to one piece. A 3 H triplet and a 2 H quartet are the two halves of an ethyl group.",
        prov("rule 11, the ethyl read off chloroethane with rules 2 and 3", sec, PIECE),
        data_visual(["3 H, triplet", "2 H, quartet"], "two ¹H signals"), brief="A piece is a group, such as an ethyl, that you can read straight off the spectrum.",
        level=0, concepts=ST_C, convention=PIECE)

    target = [(6, "Doublet"), (1, "Septet")]
    mcq(node, "u6-pc-isopropyl", "A 6 H doublet and a 1 H septet. Choose the piece.",
        [("ipr", "Isopropyl", "Two matching CH₃ groups give 6 H, each split by the one CH into a doublet. The CH sees six H, a septet."),
         ("pr", "Propyl", why_piece("Propyl").replace("Propyl gives", "A propyl gives a")),
         ("et", "Ethyl", why_piece("Ethyl").replace("Ethyl gives", "An ethyl gives a"))],
        {"Isopropyl": "ipr", "Propyl": "pr", "Ethyl": "et"}.get(piece_for(target) or ""), "ipr",
        "A 6 H doublet with a 1 H septet is an isopropyl group: two CH₃ on one CH.",
        prov("rule 11, the isopropyl read off 2-chloropropane with rules 2 and 3", sec, PIECE),
        data_visual(["6 H, doublet", "1 H, septet"], "two ¹H signals"), concepts=ST_C, convention=PIECE)

    bk = "CCC(C)=O"
    sets = pattern(bk)
    h_seen = sum(n for n, _ in sets)
    c_seen = len({c for _, _, c in h_sets(bk)})
    counts = atom_counts(bk)
    derived = "noh" if h_seen == counts["H"] and c_seen < counts["C"] and counts.get("O", 0) > 0 else None
    mcq(node, "u6-pc-why-sum", "Butan-2-one's ¹H gives an ethyl and a CH₃. Choose why you still check the formula.",
        [("noh", "A C=O has no H, so only the formula shows it", f"The pieces hold {c_seen} C and {h_seen} H. The formula, {pretty(bk)}, has one more C and an O: the C=O."),
         ("exact", "Integration gives exact H counts", "A common mix-up. Integration is a ratio. Only the formula fixes the real number of H."),
         ("all", "Every atom gives a ¹H signal", "Only H on carbon give signals here. The C=O carbon and the O give none.")],
        derived, "noh",
        "Atoms with no H, such as a C=O, an O or a carbon with four carbons on it, give no ¹H signal. Add the pieces up and compare with the formula to find them.",
        prov("rules 2 and 3 on butan-2-one, atoms counted against its RDKit formula", sec),
        structure(bk, "butan-2-one"), concepts=ST_C)

    target = [(9, "Singlet")]
    mcq(node, "u6-pc-tbu", "One tall 9 H singlet. Choose the piece.",
        [("tbu", "tert-Butyl", "Three CH₃ groups on one carbon with no H make nine matching H with nothing next door to split them."),
         ("ipr", "Isopropyl", why_piece("Isopropyl").replace("Isopropyl gives", "An isopropyl gives a")),
         ("bu", "Butyl", why_piece("Butyl").replace("Butyl gives", "A butyl gives a"))],
        {"tert-Butyl": "tbu", "Isopropyl": "ipr", "Butyl": "bu"}.get(piece_for(target) or ""), "tbu",
        "A 9 H singlet is a tert-butyl group: three CH₃ on a carbon that carries no H.",
        prov("rule 11, the tert-butyl read off 2-chloro-2-methylpropane with rules 2 and 3", sec, PIECE),
        data_visual(["9 H, singlet"], "one ¹H signal", size=13), concepts=ST_C, convention=PIECE)

    opts = {"para": "Cc1ccc(Cl)cc1", "ortho": "Cc1ccccc1Cl", "meta": "Cc1cccc(Cl)c1"}

    def ring_sets(s: str) -> list[tuple[int, str]]:
        ring = [a.GetIdx() for a in mol(s).GetAtoms() if a.GetIsAromatic()]
        return pattern(s, ring)

    rs = {k: ring_sets(s) for k, s in opts.items()}
    hits = [k for k, v in rs.items() if v == [(2, "Doublet"), (2, "Doublet")]]
    mcq(node, "u6-pc-para", "The four ring H show as two 2 H doublets. Choose the ring.",
        [("para", "1-Chloro-4-methylbenzene", "Symmetry pairs the four ring H into two sets of two, and each H has one ring H next door: two doublets."),
         ("ortho", "1-Chloro-2-methylbenzene", f"No symmetry here, so its four ring H are {WORD[len(rs['ortho'])].lower()} separate signals."),
         ("meta", "1-Chloro-3-methylbenzene", f"Its four ring H sit in {WORD[len(rs['meta'])].lower()} different places, so {WORD[len(rs['meta'])].lower()} signals.")],
        hits[0] if len(hits) == 1 else None, "para",
        "Two 2 H doublets among four ring H mean two groups opposite each other on the ring. That symmetry makes two sets of two H, each H with one neighbour.",
        prov("rules 2 and 3 on the ring carbons of each isomer, first order", sec, N1),
        data_visual(["ring H:", "2 H, doublet", "2 H, doublet"], "the ring's ¹H signals"),
        tiles={k: tile(s, n) for k, s, n in (("para", opts["para"], "1-chloro-4-methylbenzene"), ("ortho", opts["ortho"], "1-chloro-2-methylbenzene"), ("meta", opts["meta"], "1-chloro-3-methylbenzene"))},
        level=2, concepts=ST_C, convention=N1)

    pairs = []
    for pid, name, card in (("et", "Ethyl", "Ethyl"), ("ipr", "Isopropyl", "Isopropyl"), ("tbu", "tert-Butyl", "tert-Butyl"),
                            ("me", "CH₃ with no H next door", "CH₃ with no H next door")):
        p = piece(name)
        pairs.append((pid, pattern_text(p).replace(", ", " and "), card,
                      {"et": "Each half splits the other: the CH₃ sees two H, the CH₂ sees three.",
                       "ipr": "Two CH₃ on one CH: the CH₃ groups see one H, the CH sees six.",
                       "tbu": "Three CH₃ on a carbon with no H: nine matching H, nothing to split them.",
                       "me": "A CH₃ on an O, a C=O or a ring carbon with no H has nothing next door to split it."}[pid],
                      piece_for(p)))
    match(node, "u6-pc-match", "Match each pattern to the piece it comes from.",
          "Read the H count and the splitting together.", pairs,
          "Each common piece has its own pattern. An ethyl is a triplet and a quartet, an isopropyl a doublet and a septet, a tert-butyl one 9 H singlet.",
          prov("rule 11, each piece read off its probe molecule with rules 2 and 3", sec, PIECE), ST_C)

    key = "CCOCC"
    draw(node, "u6-pc-draw-ether", "C₄H₁₀O, no O-H band. ¹H: a 6 H triplet and a 4 H quartet. Draw it.",
         "Scale the pieces up: the counts are double one ethyl's.",
         spectra_visual(key, ('ir', 'h1'), "the data", card=["C_4H_{10}O", "no O-H band", "6 H, triplet", "4 H, quartet"]),
         key, "ethoxyethane",
         "A 6 H triplet and a 4 H quartet are two matching ethyls. Two ethyls hold four C and ten H, so the O joins them: ethoxyethane.",
         "No O-H band means an ether. Read the triplet and quartet as ethyls, then count how many the H allow.",
         "Ethoxyethane is the one C₄H₁₀O with no O-H and only an ethyl pattern. Both ethyls hang off the O, which has no H, so they match.",
         prov("rule 10 over all seven C4H10O isomers: the cited alcohol O-H band, then rules 2 and 3", sec, N1),
         ST_C, list(C4H10O), lambda s: not has_oh(s) and pattern(s) == [(6, "Triplet"), (4, "Quartet")],
         misses=[("CCCOC", "1-methoxypropane", f"Its ¹H shows {pattern_text(pattern('CCCOC'))}, not just an ethyl."),
                 ("COC(C)C", "2-methoxypropane", f"Its ¹H shows {pattern_text(pattern('COC(C)C'))}.")])


# ---------------------------------------------------------------------------
# u6-isomers: one formula, several spectra (Stage C)
# ---------------------------------------------------------------------------

def node_isomers() -> None:
    node = "u6-isomers"
    sec = S_STRUCT
    a, b = "CCO", "COC"
    mcq(node, "u6-iso-meet", f"These two share the formula {pretty(a)}. Choose the word for them.",
        [("iso", "Constitutional isomers", "Isomers share a formula. Constitutional isomers join the atoms in a different order, so their spectra differ."),
         ("same", "The same compound", "One has an O-H and the other doesn't, so they are different compounds."),
         ("res", "Resonance forms", "Resonance forms keep every atom in place and move only electrons. Here the atoms are joined differently.")],
        "iso" if formula(a) == formula(b) and canon(a) != canon(b) else None, "iso",
        "One formula can fit several structures. Telling them apart is what the spectra are for.",
        prov("RDKit formulas equal, canonical SMILES different", sec),
        pair(named(a, "ethanol"), named(b, "methoxymethane")), level=0, concepts=ST_C)

    opts = C3H8O
    hits = [s for s in opts if not has_oh(s) and h_signals(s) == 3]
    mcq(node, "u6-iso-c3h8o", "C₃H₈O shows no O-H band and three ¹H signals. Choose the isomer.",
        [("ether", "Methoxyethane", "No O-H, so an ether. Its CH₃O, CH₂ and CH₃ sit in three different places: three signals."),
         ("ol1", "Propan-1-ol", f"It has {WORD[h_signals('CCCO')].lower()} C-H signals too, but its O-H gives a band at 3400 to 3650 cm⁻¹."),
         ("ol2", "Propan-2-ol", f"It has an O-H band, and symmetry leaves it {WORD[h_signals('CC(C)O')].lower()} C-H signals.")],
        {"CCOC": "ether", "CCCO": "ol1", "CC(C)O": "ol2"}.get(hits[0] if len(hits) == 1 else ""), "ether",
        "Read IR first. No O-H band rules out both alcohols at once, and the signal count only has to confirm what is left.",
        ir_prov("each isomer's O-H by RDKit substructure match; C-H signal counts by rule 2"),
        cue_visual("no O-H band", "the IR spectrum"),
        tiles={"ether": tile("CCOC", "methoxyethane"), "ol1": tile("CCCO", "propan-1-ol"), "ol2": tile("CC(C)O", "propan-2-ol")},
        concepts=ST_C, convention=IR_SOURCE)

    opts = {"eb": "CCc1ccccc1", "o": "Cc1ccccc1C", "m": "Cc1cccc(C)c1", "p": "Cc1ccc(C)cc1"}
    n13 = {k: c_signals(s) for k, s in opts.items()}
    mcq(node, "u6-iso-xylene", "This C₈H₁₀ isomer gives six ¹³C signals. Choose it.",
        [("eb", "Ethylbenzene", "Four ring signals, ipso round to para, plus the CH₂ and the CH₃: six."),
         ("o", "1,2-Dimethylbenzene", f"A mirror pairs its carbons, leaving {WORD[n13['o']].lower()} signals."),
         ("m", "1,3-Dimethylbenzene", f"A mirror through the ring pairs carbons, leaving {WORD[n13['m']].lower()} signals."),
         ("p", "1,4-Dimethylbenzene", f"The most symmetric of the four, with {WORD[n13['p']].lower()} signals.")],
        key_val(n13, 6), "eb",
        "Isomers of one formula can give very different ¹³C counts, because symmetry decides how many carbon environments each has.",
        prov("rule 2 carbon classes for each C8H10 arene", sec),
        cue_visual("six ¹³C signals", "the ¹³C spectrum", size=11),
        tiles={"eb": tile(opts["eb"], "ethylbenzene"), "o": tile(opts["o"], "1,2-dimethylbenzene"), "m": tile(opts["m"], "1,3-dimethylbenzene"), "p": tile(opts["p"], "1,4-dimethylbenzene")},
        concepts=ST_C)

    opts = {"mb": "CC(C)C(C)=O", "p2": "CCCC(C)=O", "p3": "CCC(=O)CC"}
    target = sorted([(6, "Doublet"), (3, "Singlet"), (1, "Septet")])
    hits = [k for k, s in opts.items() if sorted(pattern(s)) == target]
    mcq(node, "u6-iso-c5h10o", "A C₅H₁₀O ketone shows a 6 H doublet, a 3 H singlet and a 1 H septet.",
        [("mb", "3-Methylbutan-2-one", "The doublet and septet are an isopropyl, the singlet a CH₃ on the C=O."),
         ("p2", "Pentan-2-one", f"Its ¹H shows {pattern_text(pattern(opts['p2']))}."),
         ("p3", "Pentan-3-one", f"Its two ethyls match, so it shows only {pattern_text(pattern(opts['p3']))}.")],
        hits[0] if len(hits) == 1 else None, "mb",
        "Turn the signals into pieces: a 6 H doublet with a 1 H septet is an isopropyl, a 3 H singlet a CH₃ with no H next door. Only one C₅H₁₀O ketone is built from those.",
        prov("rules 2 and 3 on each C5H10O ketone", sec, N1),
        spectra_visual(opts["mb"], ('ir', 'h1'), "the ¹H signals", card=["6 H, doublet", "3 H, singlet", "1 H, septet"]),
        tiles={"mb": tile(opts["mb"], "3-methylbutan-2-one"), "p2": tile(opts["p2"], "pentan-2-one"), "p3": tile(opts["p3"], "pentan-3-one")},
        level=2, concepts=ST_C, convention=N1)

    opts = {"mp": "CCC(=O)OC", "ea": "CCOC(C)=O", "pf": "CCCOC=O"}
    lo, hi, _ = _range("h-c-x", "The O is an ester O")

    def singlet_on_ester_o(s: str) -> bool:
        sets = h_sets(s)
        if sorted((n, m) for n, m, _ in sets) != sorted([(3, "Singlet"), (3, "Triplet"), (2, "Quartet")]):
            return False
        c = [c for n, m, c in sets if m == "Singlet"][0]
        return h_env(s, c)[1:] == (lo, hi)

    hits = [k for k, s in opts.items() if singlet_on_ester_o(s)]
    mcq(node, "u6-iso-ester", f"This C₄H₈O₂ ester's 3 H singlet sits at {fmt(lo)} to {fmt(hi)} ppm. Choose it.",
        [("mp", "Methyl propanoate", "Its CH₃ singlet sits on the ester O, which puts it in that range."),
         ("ea", "Ethyl acetate", f"Same singlet, triplet and quartet, but its singlet is a CH₃ on the C=O, at {rng(opts['ea'], 4)}."),
         ("pf", "Propyl formate", f"Its ¹H shows {pattern_text(pattern(opts['pf']))}, a different pattern.")],
        hits[0] if len(hits) == 1 else None, "mp",
        "When two isomers share a splitting pattern, shift settles it. A CH₃ on an ester O sits further left than a CH₃ on a C=O.",
        prov("rules 2 and 3 for the pattern, rule 8 for the singlet's cited range", sec, PAVIA),
        spectra_visual(opts["mp"], ('h1',), "the ¹H signals", card=["3 H, singlet", "2 H, quartet", "3 H, triplet"]),
        tiles={"mp": tile(opts["mp"], "methyl propanoate"), "ea": tile(opts["ea"], "ethyl acetate"), "pf": tile(opts["pf"], "propyl formate")},
        level=2, concepts=ST_C, convention=PAVIA)

    ea, mp = "CCOC(C)=O", "CCC(=O)OC"
    mcq(node, "u6-iso-why", "Ethyl acetate and methyl propanoate split the same way. Choose why.",
        [("same", "Each is a lone CH₃ plus an ethyl", "Both hold a CH₃ with no H next door, a singlet, and an ethyl, a triplet and a quartet. Only where the signals sit differs."),
         ("formula", "Their formulas differ", f"Both are {pretty(ea)}. Same formula, different structure."),
         ("esters", "Esters never split", "Esters split like anything else. The ethyl in each gives a triplet and a quartet.")],
        "same" if pattern(ea) == pattern(mp) and formula(ea) == formula(mp) else None, "same",
        "Same signal count and same splitting do not make the same compound. Check where the signals sit before you decide.",
        prov("rules 2 and 3 on both esters, RDKit formulas", sec, N1),
        pair(named(ea, "ethyl acetate"), named(mp, "methyl propanoate")), level=2, concepts=ST_C, convention=N1)

    key = "CC(C)O"
    draw(node, "u6-iso-draw", "C₃H₈O with a broad band at 3400 to 3650. C-H: 6 H doublet, 1 H septet. Draw it.",
         "IR names the family first, then the splitting names the piece.",
         spectra_visual(key, ('ir', 'h1'), "the data", card=["C_3H_8O", "O-H band", "6 H, doublet", "1 H, septet"]),
         key, "propan-2-ol",
         "The O-H band makes it an alcohol. A 6 H doublet with a 1 H septet is an isopropyl, so the OH sits on the middle carbon: propan-2-ol.",
         "Read the IR band as an alcohol, then turn the doublet and septet into a piece.",
         "Propan-2-ol is the one C₃H₈O alcohol whose C-H signals are an isopropyl. Propan-1-ol's chain gives a triplet, a sextet and a triplet instead.",
         ir_prov("rule 10 over all three C3H8O isomers: the cited O-H band, then rules 2 and 3 (O-H not counted in the splitting)"),
         ST_C, list(C3H8O), lambda s: has_oh(s) and pattern(s) == [(6, "Doublet"), (1, "Septet")],
         misses=[("CCCO", "propan-1-ol", f"An alcohol too, but its C-H signals are {pattern_text(pattern('CCCO'))}.")])
    if sorted(m for _, m in pattern("CCCO")) != ["Sextet", "Triplet", "Triplet"]:
        fail("u6-iso-draw: the explanation says propan-1-ol gives a triplet, a sextet and a triplet")


# ---------------------------------------------------------------------------
# u6-solve: structure from formula and spectra, the exam's last page (Stage C)
# ---------------------------------------------------------------------------

PROCEDURE = [
    ("dou", "Degrees of unsaturation"),
    ("scan", "Scan IR, ¹³C and ¹H for groups"),
    ("pieces", "Turn integrations into pieces"),
    ("check", "Check pieces against the formula"),
    ("join", "Join pieces by their splitting"),
    ("shift", "Use shift last, if needed"),
]
ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"]


def node_solve() -> None:
    node = "u6-solve"
    sec = S_STRUCT
    mcq(node, "u6-solve-first", "A structure problem gives a formula and three spectra. Choose your first step.",
        [("dou", "Work out the degrees of unsaturation", "The formula comes first. One number rules out whole families before you read a single peak."),
         ("big", "Assign the biggest ¹H signal", "A common mix-up. Integration means nothing until you scale it to the formula's H."),
         ("shift", "Read the chemical shifts", "Shift ranges overlap, so shift comes last, only when count, integration and splitting tie.")],
        PROCEDURE[0][0], "dou",
        "Start from the formula. Degrees of unsaturation first, then the spectra for groups, then pieces, then a check against the formula, then splitting to join the pieces, and shift last.",
        prov("the procedure is the course outline's", sec, OUTLINE),
        cue_visual("step one", "a structure problem"), concepts=ST_C, convention=OUTLINE)

    pairs = [(k, text, ORDINAL[i], why, ORDINAL[[p[0] for p in PROCEDURE].index(k)]) for i, ((k, text), why) in enumerate(zip(PROCEDURE, [
        "The formula's degrees rule out whole families before any peak.",
        "IR and the counts name the groups present.",
        "Scaled integrations turn signals into pieces.",
        "The pieces must add up to the formula; what is missing has no H.",
        "Splitting shows which pieces sit next to each other.",
        "Shift ranges overlap, so shift only breaks a tie.",
    ]))]
    match(node, "u6-solve-order", "Match each step of a structure problem to its place.",
          "Formula first, shift last.", pairs,
          "Work from the formula out: degrees, groups, pieces, a check against the formula, splitting to join the pieces, and shift only if two structures still fit.",
          prov("the six steps in the course outline's order", sec, OUTLINE), ST_C)

    t = "CCOC(C)(C)C"
    opts = {"tbe": ["tert-Butyl", "Ethyl"], "ipr": ["Isopropyl", "Isopropyl"], "bu": ["Butyl", "Ethyl"]}
    hits = [k for k, names in opts.items() if pieces_fit(t, names)]
    c_ok = sum(len(PIECES[n][1]) for n in opts["tbe"]) == atom_counts(t)["C"]
    mcq(node, "u6-solve-scaffold", "C₆H₁₄O, no O-H band, ¹H as shown. Choose its pieces.",
        [("tbe", "tert-Butyl, ethyl and an O", "The 9 H singlet is a tert-butyl, the triplet and quartet an ethyl. With the O they make C₆H₁₄O."),
         ("ipr", "Two isopropyls and an O", f"Two isopropyls would give {pattern_text(piece('Isopropyl'))}. There is no doublet here."),
         ("bu", "Butyl, ethyl and an O", f"A butyl would give {pattern_text(piece('Butyl'))}. There is no 9 H singlet in that.")],
        hits[0] if len(hits) == 1 and c_ok else None, "tbe",
        "Turn each signal set into a piece, then add the pieces and compare with the formula. Whatever is left over, here the O, carries no H.",
        prov("rule 11 pieces against rules 2 and 3 on the target, carbons checked against the RDKit formula", sec, PIECE),
        data_visual(["C_6H_{14}O", "9 H, singlet", "2 H, quartet", "3 H, triplet"], "the data"),
        level=2, concepts=ST_C, convention=PIECE)

    tb = "CC(C)(C)O"
    mcq(node, "u6-solve-why-dou", f"{pretty(tb)} has zero degrees of unsaturation. Choose what that rules out.",
        [("co", "Any C=O or ring", "Each would need one degree. With none, the O must be an alcohol or an ether."),
         ("oh", "Any O-H group", "An O-H costs no degree, so an alcohol still fits."),
         ("ch3", "Any CH₃ group", "CH₃ groups cost no degree either.")],
        "co" if dou(tb) == 0 else None, "co",
        "Degrees first, because one number rules out whole families. Zero means no ring and no pi bond, so the O can only be an alcohol or an ether.",
        prov("rule 1 on C4H10O", S_DOU, OUTLINE),
        formula_visual(tb, "formula only"), level=2, concepts=DOU_C + ST_C, convention=OUTLINE)

    key = "CC(C)(C)O"
    draw(node, "u6-solve-tbuoh", "C₄H₁₀O with a broad band at 3400 to 3650. One C-H signal, 9 H singlet. Draw it.",
         "Degrees first, then the IR band, then the piece.",
         spectra_visual(key, ('ir', 'h1'), "the data", card=["C_4H_{10}O", "O-H band", "9 H, singlet"]),
         key, "2-methylpropan-2-ol",
         "Zero degrees and an O-H band make it an alcohol. A 9 H singlet is a tert-butyl, and the OH takes the last bond: 2-methylpropan-2-ol.",
         "The 9 H singlet is one piece. Find the alcohol whose C-H all sit in it.",
         "2-Methylpropan-2-ol is the only C₄H₁₀O alcohol whose C-H give one signal. Its three CH₃ groups sit on the carbon that carries the OH.",
         ir_prov("rule 10 over all seven C4H10O isomers: the cited O-H band, then rules 2 and 3 (a lower bound for the one with a stereocentre)"),
         ST_C, list(C4H10O), lambda s: has_oh(s) and h_signals_min(s) == 1 and pattern(s) == [(9, "Singlet")],
         misses=[("CC(C)CO", "2-methylpropan-1-ol", f"An alcohol, but its C-H give {WORD[h_signals('CC(C)CO')].lower()} signals.")])

    key = "CC(C)c1ccccc1"
    lo, hi, _ = _range("h-ar")
    draw(node, "u6-solve-cumene", f"C₉H₁₂: 5 H at {fmt(lo)} to {fmt(hi)} ppm, a 1 H septet, a 6 H doublet. Draw it.",
         f"{WORD[dou(key)]} degrees of unsaturation point to a benzene ring.",
         spectra_visual(key, ('h1',), "the data", card=["C_9H_{12}", "5 ring H", "1 H, septet", "6 H, doublet"]),
         key, "propan-2-ylbenzene",
         f"{WORD[dou(key)]} degrees and five H at {fmt(lo)} to {fmt(hi)} ppm make a benzene ring with one group. The septet and doublet are an isopropyl, and C₆H₅ plus C₃H₇ is C₉H₁₂.",
         "Five ring H means one group on the ring. Turn the septet and doublet into that group.",
         "Isopropylbenzene is the one C₉H₁₂ arene with five ring H and an isopropyl. The other seven have fewer ring H or a different chain.",
         prov("rule 10 over all eight benzene isomers of C9H12: ring H counted by RDKit, rules 2 and 3 on the chain, the ring range from the cited table", sec, PAVIA),
         ST_C, list(C9H12_ARENES), lambda s: ring_h(s) == 5 and sorted(pattern(s, chain_atoms(s))) == sorted([(6, "Doublet"), (1, "Septet")]),
         misses=[("CCCc1ccccc1", "propylbenzene", f"Five ring H too, but its chain gives {pattern_text(pattern('CCCc1ccccc1', chain_atoms('CCCc1ccccc1')))}.")])
    if _range("h-ar")[:2] != (lo, hi) or h_env(key, 4)[0] != "h-ar":
        fail("u6-solve-cumene: the ring H range")


# ---------------------------------------------------------------------------
# u6-rxn-spectra: read the product by its spectrum (Stage C)
# ---------------------------------------------------------------------------

def u5_oxidize(smi: str, strong: bool) -> str | None:
    """Unit 5's oxidation rule (scripts/u5_pools.py, rule O), imported, never copied."""
    try:
        import u5_pools
    except Exception as exc:  # another lane mid-edit: refuse rather than guess
        fail(f"scripts/u5_pools.py would not import: {exc}")
        return None
    out = u5_pools.oxidize(smi, strong)
    return canon(out[0]) if len(out) == 1 else None


def node_rxn() -> None:
    node = "u6-rxn-spectra"
    sec = S_STRUCT
    sm = "CC(C)O"
    pr = u5_oxidize(sm, strong=False)
    if pr is None:
        return
    d = {el: atom_counts(pr).get(el, 0) - atom_counts(sm).get(el, 0) for el in ("C", "H", "O")}
    derived = "h2" if d == {"C": 0, "H": -2, "O": 0} else "o" if d["O"] > 0 else "none" if not any(d.values()) else None
    mcq(node, "u6-rx-meet", f"A reaction turns {pretty(sm)} into {pretty(pr)}. Choose what changed.",
        [("h2", "Two H were lost", "Same C, same O, two H fewer. Losing two H adds one degree of unsaturation, often a new C=O."),
         ("o", "An O was gained", "Both formulas hold one O. The change is in the H."),
         ("none", "Nothing changed", f"{pretty(sm)} and {pretty(pr)} differ by two H, so something did change.")],
        derived, "h2",
        "Compare the two formulas before any spectrum. What was added or lost says what kind of reaction ran: two H lost is an oxidation.",
        prov("RDKit formulas of propan-2-ol and its oxidation product, the product from scripts/u5_pools.py rule O", sec),
        pair(formula_named(sm), formula_named(pr)), level=0, concepts=ST_C)

    alkene = "C=CCC"
    alcohols = ["OCCCC", "CC(O)CC"]
    gained = {ir_bands(a) - ir_bands(alkene) for a in alcohols}
    mcq(node, "u6-rx-ir-change", "Hydroboration-oxidation turns but-1-ene into an alcohol. Choose the new IR band.",
        [("oh", "A broad band at 3400 to 3650 cm⁻¹", "The new O-H stretches there. But-1-ene had nothing in that range."),
         ("co", "A strong band near 1715 cm⁻¹", "That is a C=O. Hydroboration adds an H and an OH, not a C=O."),
         ("cn", "An intense band near 2250 cm⁻¹", "That is a C≡N, and no nitrogen is added.")],
        "oh" if gained == {frozenset({"alcohol O-H"})} else None, "oh",
        "A new group brings its band with it. Whichever carbon takes the OH, the product is an alcohol, so an O-H band appears at 3400 to 3650 cm⁻¹.",
        ir_prov("the gained band is the same for either alcohol hydroboration could give, so no regiochemistry is assumed"),
        structure(alkene, "but-1-ene", "but-1-ene, the start"), concepts=IR_C + ST_C, convention=IR_SOURCE)

    sm, pr = "CCCCO", u5_oxidize("CCCCO", strong=False)
    if pr is None:
        return
    lost = ir_bands(sm) - ir_bands(pr)
    mcq(node, "u6-rx-why-oh", "An alcohol is oxidised and its band at 3400 to 3650 cm⁻¹ goes. Choose why.",
        [("oh", "Only an O-H bond absorbs there", "Of the groups here, only the O-H stretches at 3400 to 3650. Once the O-H is gone, so is its band."),
         ("co", "The new C=O covers it up", "A C=O absorbs at 1670 to 1780, far from 3400. It cannot cover the O-H range."),
         ("ch", "Oxidation removes every C-H", "The C-H bands stay, below 3000. Oxidation removes one H from the O and one from the C-O carbon.")],
        "oh" if lost == frozenset({"alcohol O-H"}) else None, "oh",
        "A lost band is proof a group reacted. The O-H is the only bond here that absorbs at 3400 to 3650, so its band vanishing means the O-H is gone.",
        ir_prov("starting alcohol and product groups by RDKit substructure match; the product from scripts/u5_pools.py rule O"),
        pair(named(sm, "butan-1-ol"), named(pr, "butanal")), concepts=IR_C + ST_C, convention=IR_SOURCE)

    start = "OC1CCCCC1"
    key = u5_oxidize(start, strong=True)
    if key is None:
        return
    draw(node, "u6-rx-draw-ketone", f"Jones oxidation turns cyclohexanol into {pretty(key)}, with a strong band at {co_band(key)}. Draw it.",
         f"{WORD[c_signals(key)]} ¹³C signals: the ring keeps a mirror through one carbon.",
         structure(start, "cyclohexanol", "cyclohexanol + Jones (CrO₃, H₂SO₄, water)"),
         key, "cyclohexanone",
         f"Jones takes a secondary alcohol one level up, to the ketone. Cyclohexanone's C=O gives the band at {co_band(key)}, and its mirror leaves {WORD[c_signals(key)].lower()} ¹³C signals.",
         "Two H are lost and a C=O band appears. Put the C=O where the OH was.",
         f"Cyclohexanol and cyclohexanone both give {WORD[c_signals(start)].lower()} ¹³C signals, so the count alone cannot show the change. The IR can: the O-H band goes and a C=O band appears.",
         ir_prov("the product from scripts/u5_pools.py rule O (Jones, strong); its C=O band and the 13C count by rules 4 and the cited table"),
         ST_C, None, lambda s: formula(s) == "C6H10O" and co_band(s) == 1715 and c_signals(s) == 4,
         misses=[(start, "cyclohexanol", "That is the starting alcohol. It still has its O-H band and no C=O.")])
    if c_signals(start) != c_signals(key):
        fail("u6-rx-draw-ketone: the explanation says both give the same 13C count")


# ===========================================================================
# STAGE QUIZZES AND THE UNIT EXAM, added 30 Nov 2026 (UNIT-6-PLAN, "Checkpoints
# and test-outs" and "Spacing"). Every entry is a DRAFT.
#
# u6-quiz-a closes Stage A (u6-dou, u6-ir, u6-cnmr), u6-quiz-b Stage B (u6-hnmr,
# u6-split, u6-shift), u6-quiz-c Stage C (u6-pieces, u6-isomers, u6-solve,
# u6-rxn-spectra). Each mixes its stage's ideas at level 2, carries the spaced
# items the plan's Spacing table names (new molecules, never copies), asks
# nothing a lesson before it has not taught (side quests are optional, so no
# quiz leans on them), and gives no brief on any item (the plan: no hint),
# drawings included. Items play in the order written.
#
# The unit exam (u6-check) is U6_EXAM_SOURCES below: the plan's 20-item mix of
# lesson items plus the two spaced items it names. The one exam-only item,
# u6-ex-space-u1-conj, sits under the "u6-check" key so the exam can find it.
#
# Two more complete isomer lists for rule 10 (draw uniqueness):
# Bromine, not chlorine: the draw keypad offers Br, O and N, so a Cl key cannot be drawn.
C3H6BR2 = {"BrCCCBr": "1,3-dibromopropane", "CC(Br)CBr": "1,2-dibromopropane", "CCC(Br)Br": "1,1-dibromopropane",
           "CC(C)(Br)Br": "2,2-dibromopropane"}
# Every C9H10O with a benzene ring and one C=O (five degrees: the ring's four plus
# the C=O), the same scope as C9H12_ARENES: four with one group, nine with two,
# six with three.
C9H10O_ARYL_CO = [
    "CCC(=O)c1ccccc1", "CC(=O)Cc1ccccc1", "O=CCCc1ccccc1", "CC(C=O)c1ccccc1",
    "CC(=O)c1ccccc1C", "CC(=O)c1cccc(C)c1", "CC(=O)c1ccc(C)cc1",
    "O=CCc1ccccc1C", "O=CCc1cccc(C)c1", "O=CCc1ccc(C)cc1",
    "CCc1ccccc1C=O", "CCc1cccc(C=O)c1", "CCc1ccc(C=O)cc1",
    "Cc1cccc(C=O)c1C", "Cc1ccc(C=O)c(C)c1", "Cc1ccc(C)c(C=O)c1", "Cc1cccc(C)c1C=O", "Cc1ccc(C=O)cc1C", "Cc1cc(C)cc(C=O)c1",
]
# ===========================================================================

def chain_ch(smi: str) -> bool:
    """A non-ring carbon with exactly one H, which always gives a 1 H signal of its own."""
    return any(a.GetSymbol() == "C" and not a.GetIsAromatic() and a.GetTotalNumHs() == 1 for a in mol(smi).GetAtoms())


def c_signals_min(smi: str) -> int:
    """
    Topological carbon classes WITHOUT rule 2's refusal: a lower bound on the
    13C count (diastereotopic carbons can only split a class), so enough to rule
    a molecule OUT of a small count, never to count it.
    """
    m = Chem.AddHs(mol(smi))
    r = ranks(m)
    return len({r[a.GetIdx()] for a in m.GetAtoms() if a.GetSymbol() == "C"})


def quiz_a() -> None:
    node = "u6-quiz-a"

    s = "Cc1ccc(Cl)cc1"
    mcq(node, "u6-qa-dou-halo", f"Count the degrees of unsaturation in {pretty(s)}.",
        [("4", "Four", "Count Cl as an H. C₇H₈ is eight H short of C₇H₁₆, which is four rings or pi bonds."),
         ("3", "Three", "That leaves the Cl out. A halogen takes the place of an H, so count it as one."),
         ("5", "Five", "That counts the Cl as a missing H. It fills a bond the way an H does, so it is not missing.")],
        key_val({"4": 4, "3": 3, "5": 5}, dou(s)), "4",
        "Count each halogen as an H, then compare with the saturated CₙH₂ₙ₊₂. Four degrees is the number a benzene ring needs: one ring and three C=C.",
        prov("rule 1, formula count checked against rings plus pi bonds", S_DOU),
        formula_visual(s, "formula only"), level=2, concepts=DOU_C)

    opts = {"ester": "CCCC(=O)OC", "acid": "CCCC(=O)O", "one": "CCCC(C)=O"}
    hits = [k for k, smi in opts.items() if "C=O" in ir_bands(smi) and not ir_bands(smi) & {"acid O-H", "alcohol O-H"}
            and co_band(smi) == 1735]
    mcq(node, "u6-qa-ir-ester", "A strong band at 1735 cm⁻¹ and no O-H band. Choose the compound.",
        [("ester", "Methyl butanoate", "An ester's C=O sits at 1735 cm⁻¹, above a ketone's, and an ester has no O-H."),
         ("acid", "Butanoic acid", "An acid has a C=O too, but also a very broad O-H from 2500 to 3300 cm⁻¹."),
         ("one", "Pentan-2-one", "A plain ketone's C=O sits at 1715 cm⁻¹. It has no O-H either, so the band position decides.")],
        hits[0] if len(hits) == 1 else None, "ester",
        "Read the C=O band against the 1715 ketone. An ester's extra O pulls density through the sigma bond and raises it to 1735. With no O-H band, the acid is out.",
        ir_prov("each option's groups and carbonyl kind by RDKit substructure match, read against the cited bands"),
        cue_visual("1735 cm⁻¹", "the IR band"),
        tiles={"ester": tile(opts["ester"], "methyl butanoate"), "acid": tile(opts["acid"], "butanoic acid"), "one": tile(opts["one"], "pentan-2-one")},
        level=2, concepts=IR_C, convention=IR_SOURCE)

    mes = "Cc1cc(C)cc(C)c1"
    mcq(node, "u6-qa-cnmr-count", "Count the ¹³C NMR signals of 1,3,5-trimethylbenzene.",
        [("3", "Three", "The ring's symmetry makes the three CH₃ one set, the three ring CH one set and the three ring C with a CH₃ one set."),
         ("9", "Nine", "A common mix-up. That counts every carbon. Carbons a rotation swaps give one signal."),
         ("6", "Six", "That splits the ring into six. Its three ring CH are swapped by the same rotation, so they share one signal.")],
        key_val({"3": 3, "9": 9, "6": 6}, c_signals(mes)), "3",
        "Find the symmetry first. Every carbon a mirror or a rotation swaps shares one signal, so nine carbons can give only three.",
        prov("rule 2, carbon classes from RDKit canonical ranks with ties unbroken", S_NMR),
        structure(mes, "1,3,5-trimethylbenzene"), level=2, concepts=NMR_C)

    en, one = "O=C1CCCC=C1", "O=C1CCCCC1"
    mcq(node, "u6-qa-space-u1-conj", "Cyclohex-2-en-1-one's C=O band sits below cyclohexanone's. Choose why.",
        [("res", "Resonance gives its C=O single-bond character", "The C=C shares its pi electrons with the C=O. A contributor with a C-O single bond weakens the C=O, so it absorbs lower, near 1690."),
         ("stiff", "The C=C makes the ring stiffer", "A stiffer C=O would absorb higher, not lower. The change is in the C=O bond itself."),
         ("o", "Its O pulls harder", "Both have the same C=O O. What differs is the C=C beside it, which shares pi electrons with the C=O.")],
        "res" if co_band(en) < co_band(one) and conjugated_pi(en) == 2 else None, "res",
        "This is Unit 1's resonance in a new place. A C=O conjugated with a C=C shares its pi electrons, so it has some single-bond character and absorbs lower, near 1690 instead of 1715.",
        ir_prov("each carbonyl kind by RDKit substructure match, read against the cited C=O bands; conjugation by RDKit's flags (rule 7)"),
        pair(named(en, "cyclohex-2-en-1-one"), named(one, "cyclohexanone")),
        level=2, concepts=IR_C + ("resonance_delocalisation",), convention=IR_SOURCE)

    bol = "CCCCO"
    down = sum(1 for atoms in c_classes(bol).values() if dept135(bol, atoms[0]) == "Points down")
    mcq(node, "u6-qa-dept", "In the DEPT-135 of butan-1-ol, count the signals that point down.",
        [("3", "Three", "Three of its carbons are CH₂, each in its own place, and DEPT-135 turns every CH₂ down."),
         ("4", "Four", "The CH₃ is a carbon with three H, so it points up."),
         ("1", "One", "Only the CH₂ on the O is special for shift. For DEPT, every CH₂ points down.")],
        key_val({"3": 3, "4": 4, "1": 1}, down), "3",
        "DEPT-135 reads H counts: CH and CH₃ up, CH₂ down, carbons with no H gone. Count the CH₂ sets to count the signals pointing down.",
        prov("rule 4, H count on each carbon class", S_NMR, DEPT),
        structure(bol, "butan-1-ol"), level=2, concepts=NMR_C, convention=DEPT)

    opts = {"cp": "OC1CCCC1", "cb": "OCC1CCC1", "one": "CCC(=O)CC"}
    hits = [k for k, smi in opts.items() if "alcohol O-H" in ir_bands(smi) and "C=O" not in ir_bands(smi) and c_signals(smi) == 3]
    if len({formula(smi) for smi in opts.values()}) != 1:
        fail("u6-qa-three-way: the options must share one formula")
    mcq(node, "u6-qa-three-way", "C₅H₁₀O: an O-H band, no C=O band, three ¹³C signals. Choose it.",
        [("cp", "Cyclopentanol", "The O-H band and the empty C=O range make it an alcohol. A mirror through the C-OH pairs the ring carbons, leaving three signals."),
         ("cb", "Cyclobutylmethanol", f"An alcohol with no C=O too, but it gives {WORD[c_signals(opts['cb'])].lower()} ¹³C signals."),
         ("one", "Pentan-3-one", "Three ¹³C signals, but it has a C=O band at 1715 and no O-H.")],
        hits[0] if len(hits) == 1 else None, "cp",
        "Read each spectrum for what it rules out. One degree of unsaturation with no C=O means a ring. IR names the alcohol, and the ¹³C count picks the ring.",
        ir_prov("each option's groups by RDKit substructure match, read against the cited bands; carbon classes by rule 2"),
        spectra_visual(opts["cp"], ('ir', 'c13'), "the data", card=["C_5H_{10}O", "O-H band", "no C=O band", "3 ¹³C signals"]),
        tiles={"cp": tile(opts["cp"], "cyclopentanol"), "cb": tile(opts["cb"], "cyclobutylmethanol"), "one": tile(opts["one"], "pentan-3-one")},
        level=2, concepts=IR_C + NMR_C, convention=IR_SOURCE)

    key = "CC(C)(C)O"
    draw(node, "u6-qa-draw", "C₄H₁₀O with an O-H band and two ¹³C signals. Draw it.",
         None,
         spectra_visual(key, ('ir', 'c13'), "the data", card=["C_4H_{10}O", "O-H band", "two ¹³C signals"]),
         key, "2-methylpropan-2-ol",
         "The O-H band makes it an alcohol. Two ¹³C signals for four carbons means three matching CH₃ groups on one carbon, which carries the OH.",
         "Find the alcohol whose carbons fall into just two sets.",
         "2-Methylpropan-2-ol is the only C₄H₁₀O alcohol with two ¹³C signals: its three CH₃ are one set, the carbon with the OH the other.",
         ir_prov("rule 10 over all seven C4H10O isomers: the cited O-H band, then carbon classes (a lower bound for the one with a stereocentre)"),
         NMR_C + IR_C, list(C4H10O), lambda s: has_oh(s) and c_signals_min(s) == 2,
         misses=[("CC(C)CO", "2-methylpropan-1-ol", f"An alcohol, but its carbons fall into {WORD[c_signals('CC(C)CO')].lower()} sets.")])


def quiz_b() -> None:
    node = "u6-quiz-b"

    pr = "CCCCCl"
    mcq(node, "u6-qb-split", "In 1-chlorobutane, choose the splitting of the circled CH₂.",
        [("5", "Quintet", "It has a CH₂ on each side, four H next door in all, and four plus one gives five lines."),
         ("3", "Triplet", "That counts one neighbour only. The circled CH₂ has a CH₂ on both sides."),
         ("6", "Sextet", "That would take five H next door. Its own two H never count.")],
        key_val({"5": "Quintet", "3": "Triplet", "6": "Sextet"}, split(pr, 2)), "5",
        "Add the H on every neighbouring carbon, then add one. Two CH₂ neighbours give four H, so the signal is a quintet.",
        prov("rule 3, n counted on bonded carbons", S_NMR, N1),
        structure(pr, "1-chlorobutane", "1-chlorobutane, a CH₂ circled", marks=[2]), level=2, concepts=NMR_C, convention=N1)

    mib = "COC(=O)C(C)C"
    mcq(node, "u6-qb-count", "Count the ¹H NMR signals of methyl 2-methylpropanoate.",
        [("3", "Three", "The two CH₃ on the CH match, so they are one set. With the CH and the OCH₃, that makes three."),
         ("4", "Four", "That counts the two CH₃ on the CH apart. Swapping them changes nothing, so they share a signal."),
         ("2", "Two", "The OCH₃ and the CH₃ groups on the CH sit on different atoms, so they cannot share a signal.")],
        key_val({"3": 3, "4": 4, "2": 2}, h_signals(mib)), "3",
        "Group the H by symmetry. H that a swap of identical groups exchanges share one signal.",
        prov("rule 2, H classes from RDKit canonical ranks with ties unbroken", S_NMR),
        structure(mib, "methyl 2-methylpropanoate"), level=2, concepts=NMR_C)

    lo, hi, _ = _range("h-ar")
    alo, ahi, _ = _range("h-alkyne")
    px, eb = "Cc1ccc(C)cc1", "CCc1ccccc1"
    derived = "ring2" if dou(px) == 4 and ring_h(px) == 4 and ring_h(eb) == 5 and formula(px) == formula(eb) else None
    mcq(node, "u6-qb-space-dou", f"C₈H₁₀: four degrees, and 4 H at {fmt(lo)} to {fmt(hi)} ppm. Choose what they point to.",
        [("ring2", "A benzene ring with two groups on it", "A benzene ring uses all four degrees. Two groups on it leave four ring H, which sit in that range."),
         ("ring1", "A benzene ring with one group on it", f"One group leaves five ring H, as in ethylbenzene, not four."),
         ("yne", "Two C≡C triple bonds", f"Two triple bonds also make four degrees, but an alkyne H sits at {fmt(alo)} to {fmt(ahi)} ppm.")],
        derived, "ring2",
        "Work the degrees first: four means a benzene ring is likely. Then the H in the ring range say how many places on the ring still carry an H.",
        prov("rule 1 for the degrees; ring H counted by RDKit; ranges read from the cited table", S_DOU, PAVIA),
        data_visual(["C_8H_{10}", "4 ring-range H"], "the data", size=13), level=2, concepts=DOU_C + NMR_C, convention=PAVIA)

    bp = "CC(C)Br"
    key = downfield(bp, {"ch": 1, "me": 0})
    mcq(node, "u6-qb-shift", "In 2-bromopropane, choose the signal that sits further downfield.",
        [("ch", "The CH that carries the Br", f"Br sits on its carbon, which puts it at {rng(bp, 1)}."),
         ("me", "The two CH₃ groups", f"Only carbons surround them, so they sit with plain alkane H, {rng(bp, 0)}."),
         ("same", "Neither, they share one signal", "The CH and the CH₃ groups sit on different carbons, so they are two signals.")],
        key, "ch",
        "An electronegative atom on a carbon deshields that carbon's H. Br pulls density from the CH, so its signal sits left of the CH₃ groups.",
        prov("rule 8: environments by RDKit, ranges from the cited table, order checked by the predictor", S_SHIFT, PAVIA),
        structure(bp, "2-bromopropane"), level=2, concepts=NMR_C, convention=PAVIA)

    nc = "CC(C)(C)CCl"
    mcq(node, "u6-qb-ratio", "1-Chloro-2,2-dimethylpropane gives two ¹H signals. Choose their ratio.",
        [("92", "9 : 2", "The three CH₃ groups are one set of nine H. The CH₂Cl holds two."),
         ("32", "3 : 2", "That counts groups, not H. Each CH₃ holds three H, and all three CH₃ are one set."),
         ("91", "9 : 1", "The CH₂Cl carries two H, not one.")],
        key_val({"92": "9 : 2", "32": "3 : 2", "91": "9 : 1"}, ratio(nc)), "92",
        "Integration counts the H in each set. Three matching CH₃ make nine, the CH₂ two, so the areas stand 9 to 2.",
        prov("rule 3, H per class, reduced", S_NMR),
        structure(nc, "1-chloro-2,2-dimethylpropane"), level=2, concepts=NMR_C)

    bz, cy = "c1ccccc1", "C1CCCCC1"
    derived = "ring" if h_env(bz, 0)[0] == "h-ar" and h_env(bz, 0)[1] > h_env(cy, 0)[2] else None
    mcq(node, "u6-qb-space-u2-ring", f"Benzene's H sit at {rng(bz, 0)}, cyclohexane's at {rng(cy, 0)}. Choose why.",
        [("ring", "The ring's pi electrons circulate", "In the magnet, benzene's pi electrons circulate around the ring. That ring current deshields the H outside it."),
         ("fewer", "Benzene has fewer H", "How many H a molecule has sets the integration, not where a signal sits."),
         ("split", "Benzene's H split each other", "All six are one set, so they do not split each other. Splitting never moves a signal anyway.")],
        derived, "ring",
        "This is Unit 2's ring current. The circulating pi electrons of an aromatic ring deshield the H on its rim, so ring H sit far left of any plain C-H.",
        prov("rule 8: both environments by RDKit, ranges from the cited table; the ring current is Unit 2's u2-nmr reading", S_SHIFT, PAVIA),
        pair(named(bz, "benzene"), named(cy, "cyclohexane")), level=2, concepts=NMR_C, convention=PAVIA)

    ac = "CC(C)=O"
    mcq(node, "u6-qb-space-cnmr", "Acetone gives one ¹H signal. Count its ¹³C signals.",
        [("2", "Two", "The two CH₃ are one set, and the C=O carbon is the second. It has no H, so only ¹³C sees it."),
         ("1", "One", "That matches the ¹H count, but the C=O carbon gives a ¹³C signal of its own."),
         ("3", "Three", "The two CH₃ carbons are swapped by a mirror, so they share one signal.")],
        key_val({"2": 2, "1": 1, "3": 3}, c_signals(ac)) if h_signals(ac) == 1 else None, "2",
        "¹H and ¹³C counts can differ. A carbon with no H, such as a C=O carbon, shows in ¹³C and never in ¹H.",
        prov("rule 2, H and carbon classes from RDKit canonical ranks", S_NMR),
        structure(ac, "propan-2-one"), level=2, concepts=NMR_C)

    key = "BrCCCBr"
    draw(node, "u6-qb-draw", "C₃H₆Br₂: a 4 H triplet and a 2 H quintet. Draw it.",
         None,
         spectra_visual(key, ('h1',), "the ¹H signals", card=["C_3H_6Br_2", "4 H, triplet", "2 H, quintet"]),
         key, "1,3-dibromopropane",
         "Four matching H mean two matching CH₂ groups. Each sees two H next door, a triplet, and the 2 H between them sees four, a quintet: BrCH₂CH₂CH₂Br.",
         "Put the two Br where they make the end CH₂ groups match.",
         "1,3-Dibromopropane is the only C₃H₆Br₂ with two signals in a 4 to 2 ratio. Symmetry pairs its end CH₂ groups.",
         prov("rule 10 over all four C3H6Br2 isomers: H classes (a lower bound for the one with a stereocentre) and rule 3 splitting", S_NMR, N1),
         NMR_C, list(C3H6BR2), lambda s: h_signals_min(s) == 2 and sorted(pattern(s)) == sorted([(4, "Triplet"), (2, "Quintet")]),
         misses=[("CC(C)(Br)Br", "2,2-dibromopropane", "Its two CH₃ match and nothing splits them: one 6 H singlet.")])


def quiz_c() -> None:
    node = "u6-quiz-c"
    sec = S_STRUCT

    ap = "CC(=O)c1ccccc1"
    derived = "ring" if dou(ap) == 5 and "C=O" in ir_bands(ap) and co_band(ap) == 1690 and atom_counts(ap).get("O") == 1 else None
    mcq(node, "u6-qc-dou-first", "C₈H₈O has five degrees and a C=O band at 1690. Choose what holds the five.",
        [("ring", "A benzene ring and a C=O", "The C=O takes one degree. A benzene ring takes the other four: one ring and three C=C."),
         ("co2", "Two C=O and three rings", "One O allows one C=O at most."),
         ("rings", "Five rings, no pi bond", "The band at 1690 is a C=O, a pi bond, so at least one degree is a pi bond.")],
        derived, "ring",
        "Degrees first. Five degrees with one C=O leaves four, the number a benzene ring needs. A C=O band as low as 1690 also fits a C=O conjugated with a ring.",
        ir_prov("rule 1 for the degrees; the C=O and its conjugated band by RDKit substructure match, read against the cited bands"),
        formula_visual(ap, "formula only"), level=2, concepts=DOU_C + ST_C, convention=IR_SOURCE)

    t = "COC(C)(C)C"
    opts = {"tbm": ["tert-Butyl", "CH₃ with no H next door"], "ipe": ["Isopropyl", "Ethyl"], "bum": ["Butyl", "CH₃ with no H next door"]}
    hits = [k for k, names in opts.items() if pieces_fit(t, names)]
    c_ok = sum(len(PIECES[n][1]) for n in opts["tbm"]) == atom_counts(t)["C"]
    mcq(node, "u6-qc-pieces", "C₅H₁₂O, no O-H band, ¹H as shown. Choose its pieces.",
        [("tbm", "tert-Butyl, CH₃ and an O", "The 9 H singlet is a tert-butyl and the 3 H singlet a CH₃ with no H next door. With the O they make C₅H₁₂O."),
         ("ipe", "Isopropyl, ethyl and an O", f"An isopropyl gives {pattern_text(piece('Isopropyl'))}. There is no doublet here."),
         ("bum", "Butyl, CH₃ and an O", f"A butyl gives {pattern_text(piece('Butyl'))}, with no 9 H singlet.")],
        hits[0] if len(hits) == 1 and c_ok else None, "tbm",
        "Turn each signal into a piece, add the pieces up and compare with the formula. The O is what is left over, and it joins the two pieces.",
        prov("rule 11 pieces against rules 2 and 3 on the target, carbons checked against the RDKit formula", sec, PIECE),
        spectra_visual(t, ('ir', 'h1'), "the data", card=["C_5H_{12}O", "no O-H band", "9 H, singlet", "3 H, singlet"]),
        level=2, concepts=ST_C, convention=PIECE)

    acid, ester = "CCCC(=O)O", "CCOC(C)=O"
    derived = "broad" if formula(acid) == formula(ester) and "acid O-H" in ir_bands(acid) - ir_bands(ester) else None
    mcq(node, "u6-qc-space-ir", "Butanoic acid and ethyl acetate share a formula. Choose the band that marks the acid.",
        [("broad", "A very broad band, 2500 to 3300 cm⁻¹", "Only the acid has an O-H, and an acid's O-H band is very broad, running from 2500 to 3300."),
         ("1735", "A strong band at 1735 cm⁻¹", "That is the ester's C=O. The acid's C=O sits near 1710, so the O-H is the clearer sign."),
         ("3400", "A band at 3400 to 3650 cm⁻¹", "That is where an alcohol's O-H sits. An acid's O-H runs lower and much broader.")],
        derived, "broad",
        "When two isomers differ by a group, IR settles it fast. Only the acid has an O-H, so only it shows the very broad band.",
        ir_prov("each isomer's groups by RDKit substructure match, read against the cited bands; formulas by RDKit"),
        pair(named(acid, "butanoic acid"), named(ester, "ethyl acetate")), level=2, concepts=IR_C + ST_C, convention=IR_SOURCE)

    opts = {"mp": "COC(C)C", "ee": "CCOCC", "mpr": "CCCOC"}
    target = sorted([(6, "Doublet"), (3, "Singlet"), (1, "Septet")])
    hits = [k for k, s in opts.items() if not has_oh(s) and sorted(pattern(s)) == target]
    mcq(node, "u6-qc-iso", "C₄H₁₀O, no O-H band: 6 H doublet, 3 H singlet, 1 H septet. Choose it.",
        [("mp", "2-Methoxypropane", "The doublet and septet are an isopropyl, the singlet a CH₃ on the O."),
         ("ee", "Ethoxyethane", f"Its two ethyls match, so it shows only {pattern_text(pattern(opts['ee']))}."),
         ("mpr", "1-Methoxypropane", f"Its ¹H shows {pattern_text(pattern(opts['mpr']))}.")],
        hits[0] if len(hits) == 1 else None, "mp",
        "No O-H band makes it an ether. Then the pieces: an isopropyl and a CH₃ with no H next door, joined through the O.",
        ir_prov("rules 2 and 3 on each C4H10O ether, with the cited alcohol O-H band"),
        spectra_visual(opts["mp"], ('ir', 'h1'), "the ¹H signals", card=["6 H, doublet", "3 H, singlet", "1 H, septet"]),
        tiles={k: tile(s, n) for k, s, n in (("mp", opts["mp"], "2-methoxypropane"), ("ee", opts["ee"], "ethoxyethane"), ("mpr", opts["mpr"], "1-methoxypropane"))},
        level=2, concepts=ST_C, convention=N1)

    mp = "COCCC"
    mcq(node, "u6-qc-space-split", "In 1-methoxypropane, the circled CH₂ on the O is a triplet. Choose why.",
        [("nbr", "The CH₂ next door has two H", "Its only carbon neighbour is a CH₂. Two H next door give three lines."),
         ("och3", "The OCH₃'s three H split it", "A common mix-up. The O between them carries no H, and splitting does not reach across it."),
         ("own", "Its own two H split it", "H in one set never split each other. Only the neighbours' H count.")],
        "nbr" if neighbours_h(mp, 2) == 2 and split(mp, 2) == "Triplet" else None, "nbr",
        "Count only the H on neighbouring carbons. An O carries no H, so groups on either side of it do not split each other.",
        prov("rule 3, n counted on bonded carbons, nothing across the O", S_NMR, N1),
        structure(mp, "1-methoxypropane", "1-methoxypropane, OCH₂ circled", marks=[2]), level=2, concepts=NMR_C + ST_C, convention=N1)

    key = "CCC(=O)c1ccccc1"
    if co_band(key) != 1690:
        fail("u6-qc-draw-aryl: the prompt quotes 1690")

    def fits_aryl(s: str) -> bool:
        return ring_h(s) == 5 and not chain_ch(s) and sorted(pattern(s, chain_atoms(s))) == sorted([(2, "Quartet"), (3, "Triplet")])

    draw(node, "u6-qc-draw-aryl", "C₉H₁₀O: a C=O band at 1690, 5 ring H, a 2 H quartet, a 3 H triplet. Draw it.",
         None,
         spectra_visual(key, ('ir', 'h1'), "the data", card=["C_9H_{10}O", "C=O band 1690", "5 ring H", "2 H, quartet", "3 H, triplet"]),
         key, "1-phenylpropan-1-one",
         f"{WORD[dou(key)]} degrees are a benzene ring and a C=O. Five ring H leave one group, the quartet and triplet are an ethyl, and the band at 1690 puts the C=O on the ring.",
         "Five ring H means one group. Build it from an ethyl and the C=O.",
         "1-Phenylpropan-1-one is the one benzene C₉H₁₀O with a C=O, five ring H and an ethyl. The C=O between the ring and the ethyl keeps them from splitting each other.",
         prov("rule 10 over all nineteen benzene isomers of C9H10O with one C=O: ring H counted by RDKit, rules 2 and 3 on the chain "
              "(no chain CH, since the data show no 1 H signal); the conjugated C=O band cited from OpenStax 19.14", sec, IR_SOURCE),
         ST_C, C9H10O_ARYL_CO, fits_aryl,
         misses=[("CC(=O)Cc1ccccc1", "1-phenylpropan-2-one", f"Five ring H and a C=O too, but its chain gives {pattern_text(pattern('CC(=O)Cc1ccccc1', chain_atoms('CC(=O)Cc1ccccc1')))}.")])

    sm = "CCCO"
    weak, strong = u5_oxidize(sm, strong=False), u5_oxidize(sm, strong=True)
    if weak is None or strong is None:
        return
    cho = [a.GetIdx() for a in mol(weak).GetAtoms() if is_carbonyl_c(a)][0]
    derived = "jones" if "acid O-H" in ir_bands(strong) and "acid O-H" not in ir_bands(weak) else None
    mcq(node, "u6-qc-space-u5-ox", "Oxidising propan-1-ol gave a very broad band, 2500 to 3300. Choose the reagent.",
        [("jones", "Jones (CrO₃, H₂SO₄, water)", "Jones takes a 1° alcohol all the way to the acid, and the acid's O-H gives the very broad band."),
         ("pcc", "PCC", f"PCC stops at propanal. It has no O-H, and its CHO H shows at {rng(weak, cho)} instead."),
         ("none", "Neither, it did not react", "The very broad band is new. The alcohol's O-H sat higher, at 3400 to 3650.")],
        derived, "jones",
        "This is Unit 5's oxidation read by its spectrum. PCC stops a 1° alcohol at the aldehyde, Jones goes on to the acid, and the acid's very broad O-H band shows which ran.",
        ir_prov("both products from scripts/u5_pools.py rule O, their groups by RDKit substructure match, read against the cited bands; "
                "the CHO H range from the Spectra tab's cited table (Pavia)"),
        structure(sm, "propan-1-ol", "propan-1-ol, the start"), level=2, concepts=IR_C + ST_C, convention=IR_SOURCE)

    key = "CCCCO"
    target = sorted([(3, "Triplet"), (2, "Triplet"), (2, "Quintet"), (2, "Sextet")])
    draw(node, "u6-qc-draw-butanol", "C₄H₁₀O, O-H band. C-H: 3 H triplet, 2 H triplet, 2 H quintet, 2 H sextet.",
         None,
         data_visual(["C_4H_{10}O, O-H", "3 H, triplet", "2 H, triplet", "2 H, quintet", "2 H, sextet"], "the data"),
         key, "butan-1-ol",
         "The O-H band makes it an alcohol. Zero degrees, no 1 H signal and three CH₂ sets mean a straight chain, with the OH on the end CH₂: butan-1-ol.",
         "Each CH₂ in a chain sees the H on both sides. Count them to place each one.",
         "Butan-1-ol is the only C₄H₁₀O alcohol whose C-H give these four signals. Butan-2-ol and 2-methylpropan-1-ol each have a CH, which gives a 1 H signal.",
         ir_prov("rule 10 over all seven C4H10O isomers: the cited O-H band, no chain CH (the data show no 1 H signal), then rules 2 and 3 (O-H not counted)"),
         ST_C, list(C4H10O), lambda s: has_oh(s) and not chain_ch(s) and sorted(pattern(s)) == target,
         misses=[("CCC(C)O", "butan-2-ol", "An alcohol too, but its CH gives a 1 H signal, and the data show none.")])


def exam_extra() -> None:
    """u6-ex-space-u1-conj: Unit 1's resonance in a new setting, for the unit exam only (UNIT-6-PLAN, Spacing)."""
    node = "u6-check"
    opts = {"conj": "CC(=O)C=C(C)C", "one": "CC(=O)CC(C)C", "ester": "COC(=O)CC(C)C"}
    bands = {k: co_band(s) for k, s in opts.items()}
    mcq(node, "u6-ex-space-u1-conj", "Choose the compound whose C=O band sits at the lowest wavenumber.",
        [("conj", "4-Methylpent-3-en-2-one", "Its C=C conjugates with the C=O. Resonance gives the C=O some single-bond character, so it absorbs lower, near 1690."),
         ("one", "4-Methylpentan-2-one", "A plain ketone, the 1715 reference point. Nothing conjugates with its C=O."),
         ("ester", "Methyl 3-methylbutanoate", "An ester's C=O sits higher than a ketone's, at 1735.")],
        key_val(bands, min(bands.values())), "conj",
        "Resonance from Unit 1 explains the shift. A C=C beside the C=O shares its pi electrons, the C=O gains single-bond character, and a weaker bond absorbs lower.",
        ir_prov("each option's carbonyl kind by RDKit substructure match, read against the cited C=O bands"),
        cue_visual("lowest C=O", "the IR band"),
        tiles={"conj": tile(opts["conj"], "4-methylpent-3-en-2-one"), "one": tile(opts["one"], "4-methylpentan-2-one"), "ester": tile(opts["ester"], "methyl 3-methylbutanoate")},
        level=2, concepts=IR_C + ("resonance_delocalisation",), convention=IR_SOURCE)


# The unit exam (UNIT-6-PLAN, Checkpoints and test-outs: 20 items mirroring the
# exam's last page). beats/practice/pools.ts interleaves these lists one item at
# a time; each list plays in pool order. Stage A 5, Stage B 6, Stage C 6 ending
# on the u6-solve drawing, and a fourth list of the plan's last Stage C item
# (u6-rxn-spectra) and the two spaced items. Stage C's list is one of the two
# longest and its last entry is the solve drawing, so the exam always ends on it.
# The side quest items (u6-ms-which-br, u6-2d-hsqc-none) are lent only when a
# student's syllabus covers that side quest (EXAM_LENDS in beats/practice/pools.ts).
U6_EXAM_SOURCES = [
    ["u6-dou-halogen", "u6-dou-not-c6h12", "u6-cnmr-dept135", "u6-ir-acid", "u6-ir-carbonyl"],
    ["u6-hnmr-symmetry", "u6-hnmr-ratio-mtbe", "u6-hnmr-septet", "u6-split-why-own", "u6-shift-clpr", "u6-shift-ester-o"],
    ["u6-pc-isopropyl", "u6-iso-c5h10o", "u6-iso-ester", "u6-solve-scaffold", "u6-solve-why-dou", "u6-solve-cumene"],
    ["u6-rx-ir-change", "u6-qc-space-u5-ox", "u6-ex-space-u1-conj"],
]
QUIZ_SIZES = {"u6-quiz-a": 7, "u6-quiz-b": 8, "u6-quiz-c": 8}


def check_quizzes() -> None:
    for node, n in QUIZ_SIZES.items():
        got = len(POOLS.get(node, []))
        if got != n:
            fail(f"{node}: {got} items, the plan says {n}")
        for e in POOLS.get(node, []):
            beat = e.get("beat") or e["item"]["beat"]
            if beat.get("levels", [2]) and min(beat.get("levels", [2])) < 2:
                fail(f"{entry_id(e)}: a quiz item below level 2")
            if "brief" in beat:
                fail(f"{entry_id(e)}: a quiz item with a hint")
    where = {entry_id(e): node for node, entries in POOLS.items() for e in entries}
    for source in U6_EXAM_SOURCES:
        for i in source:
            if i not in where and not i.startswith("u6-nmr-prod-"):
                fail(f"exam source {i} is in no pool")
            elif i in where and where[i] in ("u6-ms", "u6-2d", "u6-uv", "u6-topicity", "u6-exam"):
                fail(f"exam source {i} comes from a side quest")
    if sum(len(s) for s in U6_EXAM_SOURCES) != 20:
        fail("the unit exam is not the plan's 20 items")


def apply_order() -> None:
    for node, ids in ORDER.items():
        entries = POOLS.get(node, [])
        rank = {i: n for n, i in enumerate(ids)}
        missing = [i for i in ids if i not in {entry_id(e) for e in entries}]
        if missing:
            fail(f"{node}: ORDER names {missing}, which the pool does not hold")
        entries.sort(key=lambda e: rank.get(entry_id(e), len(ids)))


def build() -> None:
    check_isotope_table()
    node_dou()
    node_hnmr()
    node_cnmr()
    node_ms()
    node_2d()
    node_uv()
    ir_items()
    exam_items()
    node_split()
    node_shift()
    node_topicity()
    node_pieces()
    node_isomers()
    node_solve()
    node_rxn()
    # 5 Dec 2026 (orgo2-dec04, piece units-6-7): worked examples, the ppm-range board, the topicity drawing.
    import u6_dec04
    u6_dec04.build_all(sys.modules[__name__])
    quiz_a()
    quiz_b()
    quiz_c()
    exam_extra()
    apply_order()
    check_quizzes()
    check_names()
    for node, entries in POOLS.items():
        if node not in ("u6-exam", "u6-check") and not 6 <= len(entries) + EXTERNAL.get(node, 0) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 6 (spectroscopy and structure determination) problem pools, a DRAFT.
 * GENERATED by scripts/u6_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Every number a student sees was counted or computed by
 * the script (degrees of unsaturation two ways, equivalence classes from
 * RDKit canonical ranks, n + 1 neighbour counts, graph distances for 2D NMR,
 * isotope clusters from RDKit's abundance table, conjugation from RDKit's
 * flags; every name read back by OPSIN), and the script refuses to write this
 * file when an authored key disagrees with what it derived. Where an answer
 * rests on a convention RDKit cannot check (first-order splitting, what DEPT
 * and the 2D experiments show, the conjugation and wavelength trend), the
 * entry's provenance says so. No chemical shift or lambda max value appears
 * in a played item: neither is derivable here. IR bands are not derivable
 * either, so the u6-ir items quote band positions cited from OpenStax
 * (CC BY-NC-SA), signed off by the owner on 24 Oct 2026.
 *
 * The splitting board (u6-exam-match-split) plays in u6-hnmr as its connect
 * step (audit 23 Oct, top-25 #14). U6_UNWIRED holds the one board still
 * unplayed, the degrees of unsaturation board, under `u6-exam`, which is not
 * a map node. No sort ladder is drafted: no SortCriterion names a
 * spectroscopy property.
 *
 * Match boards go through buildMatchBoard, the same adapter the shipped
 * boards use, so a bad board throws at import time.
 */
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import { buildMatchBoard } from "../../beats/match/spec";
import type { MatchBeat } from "../../beats/types";
import type { PoolEntry, UnitPools } from "../u1/types";
'''


def match_helper() -> str:
    """The match() helper, the same text content/u2/pools.ts carries."""
    src = (REPO / "src" / "game" / "content" / "u2" / "pools.ts").read_text(encoding="utf-8")
    start = src.index("function match(")
    end = src.index("\n}\n", start) + 3
    return "/** One match board as a pool entry. */\n" + src[start:end]


def ts(value) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2)


def emit_table(name: str, nodes: list[str], doc: str) -> list[str]:
    out = [doc, f"export const {name}: UnitPools = {{"]
    for node in nodes:
        entries = POOLS[node]
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            if e.get("__match__"):
                spec = {k: v for k, v in e.items() if k != "__match__"}
                out.append("    match(" + ts(spec).replace("\n", "\n    ") + "),")
            else:
                out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    return out


def emit() -> str:
    out = [HEADER, match_helper()]
    lessons = [n for n in POOLS if n != "u6-exam"]
    out += emit_table("U6_POOLS", lessons, "/** Lesson pools keyed by map node id. Each lesson plays its MCQs (beats/practice/pools.ts). */")
    out += emit_table("U6_UNWIRED", ["u6-exam"], "/** The board drafted for the checkpoint and still unplayed: see the header. */")
    out.append("/** The unit exam's sources, in lists beats/practice/pools.ts interleaves (UNIT-6-PLAN; see u6_pools.py). */")
    out.append("export const U6_EXAM_SOURCES: readonly (readonly string[])[] = " + ts(U6_EXAM_SOURCES) + ";\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U6_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U6_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    SHIFT_LOG.clear()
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
    except Exception:  # the collecting pass only gathers names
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
    print("plotted NMR shifts (predicted -> plotted):")
    for smi_, rows in SHIFT_LOG.items():
        print(f"  {smi_}: " + "; ".join(sorted({f'{w} {p} -> {v}' for w, p, v in rows})))
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
