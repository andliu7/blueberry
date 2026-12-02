"""
Unit 13 (carbohydrates) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u13_pools.py
Writes:  src/game/content/u13/pools.ts (never edit it by hand: edit the specs
         below and rerun).

Built 1 Dec 2026 from documentation/unit-plans/UNIT-13-PLAN.md. The figure,
naming, entry and emit basics are copied unchanged from scripts/u10_pools.py
(the newest unit generator). Every entry is `placeholder: true`.

DRAWINGS. Every sugar here is a skeletal drawing with wedges and hashes, made
by RDKit from the structure. No Fischer or Haworth drawing is made, and no new
renderer.

HELD FOR OWNER QUESTION 10 (1 Dec 2026). The plan says u13-fischer and
u13-anomers wait on question 10 (Fischer and Haworth renderer, or wedges), and
the overview writes no proposal beside it, so the sign-off default is "not
built". Their specs stay below (node_fischer, node_anomers, quiz_a, and two
quiz B items) but nothing of them is written while Q10 is None. Set Q10 to
"wedges" to emit them as they are; "renderer" means rewriting them on the new
drawings first. While they are held, u13-hemiacetal and u13-mutarotation
explain "anomeric carbon" and "anomers" themselves.

THE MODEL. Each rule below is a graph edit or a computed property. The script
never types a product, a label or a count.

N. Numbering: the carbon chain is walked from the end nearest a C=O carbon.
S. Stereocentres and R/S: RDKit's CIP labeller.
D. D or L: the stereocentre farthest from the C=O is cut out with its
   neighbours and rebuilt as glyceraldehyde; R there is D (OpenStax 25.3 names
   (R)-glyceraldehyde as D). The run also checks that every D sugar it draws
   has R at that centre, which is what the lesson tells the student.
C. Ring closure: an OH oxygen bonds to the C=O carbon and the C=O becomes
   C-OH (a hemiacetal). Ring size is RDKit's ring count. Both anomers are
   enumerated at the new stereocentre.
A. Alpha or beta: the molecule is embedded in 3-D and the anomeric OH and the
   CH2OH on the ring O's other carbon are compared against the ring's mean
   plane. Same face is beta, opposite is alpha, for a D sugar (from OpenStax
   25.5: D puts CH2OH on top, alpha is cis to the reference OH in the Fischer
   projection, and right in Fischer is the bottom face). Every result is also
   checked against the alpha or beta in the OPSIN name.
O. Ring opening: the reverse edit of C.
G. Glycoside: the anomeric OH oxygen gains a carbon. Hemiacetal and acetal
   are told apart by SMARTS; a sugar that can open (free CHO or hemiacetal)
   is a reducing sugar (OpenStax 25.6).
R. NaBH4: the CHO becomes CH2OH. Br2 in water: the CHO becomes CO2H. Warm
   dilute HNO3: both chain ends become CO2H (reagent table: OpenStax 25.6).
M. Meso: a molecule with stereocentres whose mirror image is itself.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing. Starting sugars are built FROM their OPSIN names.

SOURCES. OpenStax Organic Chemistry (CC BY-NC-SA 4.0) ch. 25, sections 25.2,
25.3, 25.5 and 25.6, read on 1 Dec 2026 to check each rule an item states.
No wording or problem was copied. Each entry's provenance names its section.

QUIZZES. u13-quiz-a, -b and -c close the plan's three sections (overview
question 4), built 1 Dec 2026 in Unit 1's quiz shape: see quiz_a below.

NOT BUILT HERE. u13-periodic: OpenStax ch. 25 (25.1 to 25.9 and the chapter
problems) does not cover periodic acid on a sugar, so the sugar rule the plan
asks for has no source yet. Its items stay unwritten until the owner names
one. The five side quests wait on the owner's yes, as the plan says.
"""
from __future__ import annotations

import json
import math
import os
import re
import sys

import numpy as np
import tempfile
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdCIPLabeler, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u13" / "pools.ts"

SCRIPT = "scripts/u13_pools.py"

# Owner question 10: None (unanswered), "wedges" or "renderer". See HELD in the docstring.
Q10: str | None = None
HELD = () if Q10 == "wedges" else ("u13-fischer", "u13-anomers", "u13-quiz-a")


def os16(section: str) -> str:
    return f"OpenStax Organic Chemistry {section} (CC BY-NC-SA), read on 1 Dec 2026 to check the rule this item states; no wording copied"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u13_opsin_"))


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
    chiral = [a.GetIdx() for a in m.GetAtoms() if a.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED]
    ring_only = [i for i in chiral if m.GetAtomWithIdx(i).GetTotalNumHs() == 1
                 and all(n.IsInRing() for n in m.GetAtomWithIdx(i).GetNeighbors())]
    if ring_only:
        m = Chem.AddHs(m, onlyOnAtoms=tuple(ring_only))
    rdDepictor.Compute2DCoords(m)
    if chiral:
        Chem.WedgeMolBonds(m, m.GetConformer())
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
        # a short bond between two labels (S=O in a crowded sulfonate) trims less, so it never vanishes
        trim = min(6.0, length * 0.3)
        if i in labelled:
            x1, y1 = x1 + ux * trim, y1 + uy * trim
        if j in labelled:
            x2, y2 = x2 - ux * trim, y2 - uy * trim
        order = int(b.GetBondTypeAsDouble())
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        if order > 1:
            bond["order"] = order
        direction = b.GetBondDir()
        if direction in (Chem.BondDir.BEGINWEDGE, Chem.BondDir.BEGINDASH):
            # the narrow end sits on the stereocentre, which RDKit makes the bond's begin atom
            if m.GetAtomWithIdx(i).GetChiralTag() == Chem.ChiralType.CHI_UNSPECIFIED:
                fail(f"figure {smi}: a wedge does not start at a stereocentre")
            bond["stereo"] = "wedge" if direction == Chem.BondDir.BEGINWEDGE else "hash"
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
        brief: str | None = None, level: int = 1, concepts: tuple[str, ...] = ("oxidation_state_ladder",),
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
    if not id.startswith("u13-"):
        fail(f"{id}: ids start u13-")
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
        "problemId": "u13-pool-" + id,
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
          explanation: str, provenance: str, concepts: tuple[str, ...]) -> None:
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
        "levels": [1, 2],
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
# Unit 13 graph edits and properties (the MODEL in the header)
# ---------------------------------------------------------------------------

from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers, StereoEnumerationOptions  # noqa: E402

SINGLE, DOUBLE = Chem.BondType.SINGLE, Chem.BondType.DOUBLE
UNSPEC = Chem.ChiralType.CHI_UNSPECIFIED


def sugar(name: str) -> str:
    """A starting sugar, built from its name by OPSIN (and drawn back under the same name)."""
    return opsin_smiles(name)


def dbl_o(m: Chem.Mol, i: int) -> int | None:
    for b in m.GetAtomWithIdx(i).GetBonds():
        if b.GetBondType() == DOUBLE and b.GetOtherAtom(m.GetAtomWithIdx(i)).GetSymbol() == "O":
            return b.GetOtherAtomIdx(i)
    return None


def chain(smi: str) -> list[int]:
    """Rule N: an open chain's carbons, C1 first, walked from the end nearest a C=O."""
    m = mol(smi)
    cs = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C"}

    def cn(i: int) -> list[int]:
        return [n.GetIdx() for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetIdx() in cs]

    ends = sorted(i for i in cs if len(cn(i)) == 1)
    if len(ends) != 2 or m.GetRingInfo().NumRings():
        raise ValueError(f"{smi}: not one open carbon chain")
    paths = []
    for e in ends:
        p = [e]
        while True:
            nxt = [j for j in cn(p[-1]) if j not in p]
            if not nxt:
                break
            p.append(nxt[0])
        paths.append(p)
    if len(paths[0]) != len(cs):
        raise ValueError(f"{smi}: the carbons are branched")
    paths.sort(key=lambda p: min([k for k, i in enumerate(p) if dbl_o(m, i) is not None], default=99))
    return paths[0]


def stereo_atoms(smi: str) -> list[int]:
    return [i for i, _ in Chem.FindMolChiralCenters(mol(smi), includeUnassigned=True, useLegacyImplementation=False)]


def stereo_positions(smi: str) -> list[int]:
    """Chain positions (C1 = 1) of every stereocentre, assigned or not."""
    p = chain(smi)
    s = set(stereo_atoms(smi))
    return [k + 1 for k, i in enumerate(p) if i in s]


def cip(smi: str) -> dict[int, str]:
    m = mol(smi)
    rdCIPLabeler.AssignCIPLabels(m)
    return {a.GetIdx(): a.GetProp("_CIPCode") for a in m.GetAtoms() if a.HasProp("_CIPCode")}


def cip_at(smi: str, position: int) -> str | None:
    return cip(smi).get(chain(smi)[position - 1])


def far_position(smi: str) -> int:
    """The stereocentre farthest from the C=O, as a chain position."""
    return stereo_positions(smi)[-1]


def dl(smi: str) -> str:
    """Rule D: rebuild the far stereocentre as glyceraldehyde; R is D (OpenStax 25.3)."""
    m = mol(smi)
    p = chain(smi)
    k = far_position(smi) - 1
    c, prev, nxt = p[k], p[k - 1], p[k + 1]

    def o_on(i: int) -> list[int]:
        return [n.GetIdx() for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "O"]

    keep = {c, prev, nxt, *o_on(c), *o_on(nxt)}
    rw = Chem.RWMol(m)
    rw.GetAtomWithIdx(c).SetProp("far", "1")
    rw.GetAtomWithIdx(prev).SetProp("head", "1")
    for i in sorted((a.GetIdx() for a in m.GetAtoms() if a.GetIdx() not in keep), reverse=True):
        rw.RemoveAtom(i)
    head = [a.GetIdx() for a in rw.GetAtoms() if a.HasProp("head")][0]
    ha = rw.GetAtomWithIdx(head)
    ha.SetChiralTag(UNSPEC)
    if not any(b.GetBondType() == DOUBLE for b in ha.GetBonds()):
        o = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(head, o, DOUBLE)
    ha.SetNoImplicit(False)
    ha.SetNumExplicitHs(0)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    if flat(Chem.MolToSmiles(out)) != flat("O=CC(O)CO"):
        fail(f"{smi}: the far centre did not rebuild as glyceraldehyde")
    rdCIPLabeler.AssignCIPLabels(out)
    far = [a for a in out.GetAtoms() if a.HasProp("far")][0]
    return "D" if far.GetProp("_CIPCode") == "R" else "L"


def carbonyl(smi: str) -> tuple[int, int]:
    """The aldehyde or ketone C=O of an open sugar: (C, O)."""
    m = mol(smi)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[CX3;!$(C-[OX2])]=[OX1]"))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} aldehyde or ketone C=O")
    return hits[0][0], hits[0][1]


def oh_on(m: Chem.Mol, i: int) -> int:
    hits = [n.GetIdx() for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "O" and n.GetTotalNumHs() == 1]
    if len(hits) != 1:
        raise ValueError(f"atom {i}: {len(hits)} OH groups")
    return hits[0]


def close(open_smi: str, k: int) -> tuple[str, int]:
    """Rule C: the OH on chain carbon k adds to the C=O. Returns the ring (new centre unset) and its size."""
    m = mol(open_smi)
    p = chain(open_smi)
    co, o_co = carbonyl(open_smi)
    ok = oh_on(m, p[k - 1])
    rw = Chem.RWMol(m)
    rw.GetBondBetweenAtoms(co, o_co).SetBondType(SINGLE)
    rw.AddBond(ok, co, SINGLE)
    rw.GetAtomWithIdx(co).SetChiralTag(UNSPEC)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    ring = [r for r in out.GetRingInfo().AtomRings() if co in r]
    return canon(Chem.MolToSmiles(out)), len(ring[0])


def anomer_pair(ring_flat: str) -> list[str]:
    """Both configurations at the one unset stereocentre."""
    opts = StereoEnumerationOptions(onlyUnassigned=True)
    out = sorted({canon(Chem.MolToSmiles(x)) for x in EnumerateStereoisomers(mol(ring_flat), options=opts)})
    if len(out) != 2:
        fail(f"{ring_flat}: {len(out)} anomers, not 2")
    return out


def anomeric(m: Chem.Mol) -> tuple[int, int, int]:
    """(anomeric C, ring O, exocyclic O) of a sugar ring."""
    for a in m.GetAtoms():
        if a.GetSymbol() != "C" or not a.IsInRing():
            continue
        ring_o = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "O" and n.IsInRing()]
        exo_o = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "O" and not n.IsInRing()]
        if ring_o and exo_o:
            return a.GetIdx(), ring_o[0], exo_o[0]
    raise ValueError(f"{Chem.MolToSmiles(m)}: no anomeric carbon")


def open_ring(ring_smi: str) -> str:
    """Rule O: the ring O lets go of the anomeric C, whose exocyclic O becomes C=O."""
    m = mol(ring_smi)
    an, ring_o, exo = anomeric(m)
    if m.GetAtomWithIdx(exo).GetTotalNumHs() != 1:
        return canon(ring_smi)  # an acetal has no OH to become the C=O: it stays shut
    rw = Chem.RWMol(m)
    rw.RemoveBond(an, ring_o)
    rw.GetBondBetweenAtoms(an, exo).SetBondType(DOUBLE)
    rw.GetAtomWithIdx(an).SetChiralTag(UNSPEC)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return canon(Chem.MolToSmiles(out))


def anomeric_position(ring_smi: str) -> int:
    """The anomeric carbon's chain number, read off the opened chain with the atom tagged."""
    m = mol(ring_smi)
    an, ring_o, exo = anomeric(m)
    rw = Chem.RWMol(m)
    rw.GetAtomWithIdx(an).SetIntProp("molAtomMapNumber", 99)
    rw.RemoveBond(an, ring_o)
    rw.GetBondBetweenAtoms(an, exo).SetBondType(DOUBLE)
    rw.GetAtomWithIdx(an).SetChiralTag(UNSPEC)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    tagged = Chem.MolToSmiles(out)
    pm = mol(tagged)
    p = chain(tagged)  # chain() parses the same string, so its indices are pm's
    hit = [k + 1 for k, i in enumerate(p) if pm.GetAtomWithIdx(i).GetAtomMapNum() == 99]
    return hit[0]


def same_face(ring_smi: str) -> bool:
    """Rule A: are the anomeric O and the CH2OH carbon on one face of the ring."""
    m = Chem.AddHs(mol(ring_smi))
    if AllChem.EmbedMolecule(m, randomSeed=1313) != 0:
        raise ValueError(f"{ring_smi}: no 3-D embedding")
    conf = m.GetConformer()
    P = np.array([[conf.GetAtomPosition(i).x, conf.GetAtomPosition(i).y, conf.GetAtomPosition(i).z] for i in range(m.GetNumAtoms())])
    an, ring_o, exo = anomeric(m)
    ring = [r for r in m.GetRingInfo().AtomRings() if an in r][0]
    pts = P[list(ring)]
    centre = pts.mean(axis=0)
    normal = np.linalg.svd(pts - centre)[2][2]
    ref = [n.GetIdx() for n in m.GetAtomWithIdx(ring_o).GetNeighbors() if n.GetIdx() != an][0]
    ref_c = [n.GetIdx() for n in m.GetAtomWithIdx(ref).GetNeighbors() if n.GetIdx() not in ring and n.GetSymbol() == "C"]
    if len(ref_c) != 1:
        raise ValueError(f"{ring_smi}: the ring O's other carbon has no one CH2OH")

    def up(atom: int, sub: int) -> bool:
        other = [n.GetIdx() for n in m.GetAtomWithIdx(atom).GetNeighbors() if n.GetIdx() not in ring and n.GetIdx() != sub][0]
        return float(np.dot(P[sub] - P[atom], normal)) > float(np.dot(P[other] - P[atom], normal))

    return up(an, exo) == up(ref, ref_c[0])


def alpha_beta(ring_smi: str) -> str:
    """Rule A for a D sugar: same face as CH2OH is beta, opposite is alpha."""
    return "beta" if same_face(ring_smi) else "alpha"


def c1_group(smi: str) -> str:
    m = mol(smi)
    if m.HasSubstructMatch(Chem.MolFromSmarts("[C;R]([OX2H1;!R])[OX2;R]")):
        return "hemiacetal"
    if m.HasSubstructMatch(Chem.MolFromSmarts("[C;R]([OX2;!R][#6])[OX2;R]")):
        return "acetal"
    if m.HasSubstructMatch(Chem.MolFromSmarts("[CX3H1](=O)[#6]")):
        return "aldehyde"
    if m.HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]")):
        return "ketone"
    return "none"


def can_open(smi: str) -> bool:
    """A free CHO, a ketone, or a hemiacetal that can open: a reducing sugar (OpenStax 25.6)."""
    return c1_group(smi) in ("hemiacetal", "aldehyde", "ketone")


def glycoside(ring_smi: str, r: str = "C") -> str:
    """Rule G: the anomeric OH oxygen takes an alkyl group (r as SMILES, bonded by its first atom)."""
    m = mol(ring_smi)
    an, _, exo = anomeric(m)
    if m.GetAtomWithIdx(exo).GetTotalNumHs() != 1:
        raise ValueError(f"{ring_smi}: the anomeric O carries no H")
    combo = Chem.RWMol(Chem.CombineMols(m, mol(r)))
    combo.AddBond(exo, m.GetNumAtoms(), SINGLE)
    out = combo.GetMol()
    Chem.SanitizeMol(out)
    return canon(Chem.MolToSmiles(out))


def nabh4(smi: str) -> str:
    """Rule R: an open aldose's CHO becomes CH2OH. A sugar with no C=O to reach is left as it was."""
    if c1_group(smi) != "aldehyde":
        return canon(smi)
    co, o = carbonyl(smi)
    rw = Chem.RWMol(mol(smi))
    rw.GetBondBetweenAtoms(co, o).SetBondType(SINGLE)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return canon(Chem.MolToSmiles(out))


def br2_water(smi: str) -> str:
    """Rule R: the CHO becomes CO2H."""
    co, _ = carbonyl(smi)
    rw = Chem.RWMol(mol(smi))
    o = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(co, o, SINGLE)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return canon(Chem.MolToSmiles(out))


def hno3(smi: str) -> str:
    """Rule R: both chain ends become CO2H."""
    acid = br2_water(smi)
    end = chain(acid)[-1]
    rw = Chem.RWMol(mol(acid))
    o = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(end, o, DOUBLE)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return canon(Chem.MolToSmiles(out))


def mirror(smi: str) -> str:
    m = mol(smi)
    for a in m.GetAtoms():
        t = a.GetChiralTag()
        if t == Chem.ChiralType.CHI_TETRAHEDRAL_CW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CCW)
        elif t == Chem.ChiralType.CHI_TETRAHEDRAL_CCW:
            a.SetChiralTag(Chem.ChiralType.CHI_TETRAHEDRAL_CW)
    return canon(Chem.MolToSmiles(m))


def is_meso(smi: str) -> bool:
    return bool(stereo_atoms(smi)) and mirror(smi) == canon(smi)


def relation(a: str, b: str) -> str:
    if canon(a) == canon(b):
        return "same"
    if mirror(a) == canon(b):
        return "enantiomers"
    if flat(a) == flat(b):
        return "diastereomers"
    return "different"


def c_ox_state(smi: str, c: int) -> int:
    """Oxidation state of one carbon: +1 per bond order to O, -1 per H (scripts/u10_pools.py)."""
    a = mol(smi).GetAtomWithIdx(c)
    up = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds() if b.GetOtherAtom(a).GetSymbol() == "O")
    return up - a.GetTotalNumHs()


def kind_of(smi: str) -> str:
    """What a product is called (OpenStax 25.6's names), read from its groups."""
    m = mol(smi)
    acids = len(m.GetSubstructMatches(Chem.MolFromSmarts("[CX3](=O)[OX2H1]")))
    if acids == 2:
        return "An aldaric acid"
    if acids == 1:
        return "An aldonic acid"
    if c1_group(smi) == "acetal":
        return "A methyl glycoside"
    if not m.GetRingInfo().NumRings() and not m.HasSubstructMatch(Chem.MolFromSmarts("C=O")):
        return "An alditol"
    return "Something else"


# ---------------------------------------------------------------------------
# Entry helpers, as in scripts/u10_pools.py
# ---------------------------------------------------------------------------

def flat(smi: str) -> str:
    m = mol(smi)
    Chem.RemoveStereochemistry(m)
    return Chem.MolToSmiles(m)


def guard_caption(id: str, visual: dict, right_text: str) -> None:
    caps = [visual.get("name")] if visual.get("kind") == "structure" else [visual["a"].get("name"), visual["b"].get("name")]
    for cap in caps:
        if cap and right_text.lower() in cap.lower():
            fail(f"{id}: caption '{cap}' names the answer")


def o(id: str, smi: str, name: str, why: str, text: str | None = None) -> tuple[str, str, str, str, str]:
    """One drawn option. The text (and the tile's caption) defaults to the name."""
    return (id, smi, name, text if text is not None else name[0].upper() + name[1:], why)


def lettered(id: str, opts: list[tuple[str, str, str, str, str]], word: str) -> list[tuple[str, str, str, str, str]]:
    """Neutral captions ("Ring A", "Ring B") lettered in the order the student sees (mcq's rotation)."""
    turn = sum(map(ord, id)) % len(opts)
    return [(oid, s, n, f"{word} {'ABCD'[(k - turn) % len(opts)]}", w) for k, (oid, s, n, _, w) in enumerate(opts)]


def pick(node: str, id: str, prompt: str, opts: list[tuple[str, str, str, str, str]], derived: list[str] | None,
         correct: str, explanation: str, provenance: str, visual: dict, flat_key: bool = False, **kw) -> None:
    """An MCQ whose options are all drawn; the key is the one option in the derived set."""
    smis = {oid: s for oid, s, _, _, _ in opts}
    if derived is None:
        key = None
    elif flat_key:
        want = {flat(s) for s in derived}
        hits = [oid for oid, s in smis.items() if flat(s) in want]
        key = hits[0] if len(hits) == 1 else None
    else:
        key = key_in(smis, derived)
    tiles = {oid: named(canon(s), n, t) for oid, s, n, t, _ in opts}
    guard_caption(id, visual, [t for oid, _, _, t, _ in opts if oid == correct][0])
    mcq(node, id, prompt, [(oid, t, w) for oid, _, _, t, w in opts], key, correct, explanation, provenance, visual,
        tiles=tiles, **kw)


def ask(node: str, id: str, prompt: str, opts: list[tuple[str, str, str]], values: dict[str, object], derived: object,
        correct: str, explanation: str, provenance: str, visual: dict, **kw) -> None:
    """A text MCQ. values: option id -> the value that option claims; the key is the option equal to `derived`."""
    hits = [oid for oid, v in values.items() if v == derived]
    key = hits[0] if len(hits) == 1 else None
    guard_caption(id, visual, [t for oid, t, _ in opts if oid == correct][0])
    mcq(node, id, prompt, opts, key, correct, explanation, provenance, visual, **kw)


def big(smi: str, name: str, caption: str) -> dict:
    """A question drawing of a sugar, drawn large."""
    return {**structure(canon(smi), name, caption), "large": True}


def both(a: tuple[str, str, str], b: tuple[str, str, str]) -> dict:
    return {**pair(named(canon(a[0]), a[1], a[2]), named(canon(b[0]), b[1], b[2])), "large": True}


S252 = "ch. 25, section 25.2"
S253 = "ch. 25, section 25.3"
S255 = "ch. 25, section 25.5"
S256 = "ch. 25, section 25.6"

STEREO = ("structure_and_bonding",)
CARB = ("carbonyl_chemistry",)
ACETAL = ("nucleophilic_addition_oxygen",)
OX = ("oxidation_state_ladder",)

FISCHER_CONV = "in a Fischer projection the horizontal bonds point toward the viewer and the vertical bonds away (OpenStax 25.2)"
DL_CONV = ("D or L is read at the stereocentre farthest from the C=O; (R)-glyceraldehyde is D; D and L say nothing about "
           "the sign of optical rotation (OpenStax 25.3)")
RING_CONV = "five- and six-membered cyclic hemiacetals are nearly strain-free and particularly stable (OpenStax 25.5)"
AB_CONV = ("alpha has the anomeric OH cis to the reference OH in the Fischer projection; a D sugar's CH2OH is on the top face, "
           "so in a D sugar alpha is opposite the CH2OH and beta is on its face (OpenStax 25.5)")
MUTA_CONV = ("each anomer opens to the chain and recloses; glucose settles at 37 alpha to 63 beta; slow at neutral pH, "
             "catalysed by acid and base (OpenStax 25.5)")
GLY_CONV = ("a glycoside is an acetal: stable in neutral water, not in equilibrium with the open chain, no mutarotation, "
            "hydrolysed by aqueous acid; it is nonreducing (OpenStax 25.6)")
RED_CONV = "NaBH4 reduces an aldose (a sugar whose C=O is a CHO) to an alditol, through the open chain in equilibrium with the ring (OpenStax 25.6)"
OXR_CONV = ("Br2 in buffered water oxidises the CHO to an aldonic acid; warm dilute HNO3 oxidises both chain ends to an "
            "aldaric acid; Tollens' and Benedict's reagents test for a reducing sugar (OpenStax 25.6)")


def lesson(node: str) -> str:
    return node


# Sugars used across the unit, built from their names by OPSIN.
NAMES = {
    "glc": "aldehydo-D-glucose",
    "glc_l": "aldehydo-L-glucose",
    "gal": "aldehydo-D-galactose",
    "man": "aldehydo-D-mannose",
    "gul_l": "aldehydo-L-gulose",
    "ery": "aldehydo-D-erythrose",
    "thr": "aldehydo-D-threose",
    "thr_l": "aldehydo-L-threose",
    "gly_d": "D-glyceraldehyde",
    "gly_l": "L-glyceraldehyde",
    "fru": "keto-D-fructose",
    "fru_l": "keto-L-fructose",
    "a_glc": "alpha-D-glucopyranose",
    "b_glc": "beta-D-glucopyranose",
    "a_gal": "alpha-D-galactopyranose",
    "b_gal": "beta-D-galactopyranose",
    "b_frf": "beta-D-fructofuranose",
    "a_frf": "alpha-D-fructofuranose",
}


def sg(key: str) -> str:
    return sugar(NAMES[key])


def check_d_is_r() -> None:
    """The lesson says a D sugar's far centre is R. Check it on every open sugar the unit draws."""
    for key in ("glc", "glc_l", "gal", "man", "gul_l", "ery", "thr", "thr_l", "gly_d", "gly_l", "fru", "fru_l"):
        smi = sg(key)
        want = "L" if NAMES[key].split("-")[-2].endswith("L") or NAMES[key].startswith("L-") or "-L-" in NAMES[key] else "D"
        got = dl(smi)
        if got != want:
            fail(f"{NAMES[key]}: rule D gives {got}, the name says {want}")
        far = cip_at(smi, far_position(smi))
        if (got == "D") != (far == "R"):
            fail(f"{NAMES[key]}: {got} sugar with {far} at its far centre, so 'D is R there' does not hold")


def check_anomer_names() -> None:
    """Rule A against the alpha or beta OPSIN put in each ring's name."""
    for key in ("a_glc", "b_glc", "a_gal", "b_gal", "b_frf", "a_frf"):
        want = NAMES[key].split("-")[0]
        got = alpha_beta(sg(key))
        if got != want:
            fail(f"{NAMES[key]}: rule A gives {got}")


# ---------------------------------------------------------------------------
# u13-fischer: R/S and D/L on wedge drawings (Stage A)
# ---------------------------------------------------------------------------

def node_fischer() -> None:
    node = "u13-fischer"
    glc = sg("glc")
    chain_vis = big(glc, NAMES["glc"], "D-glucose, open chain")

    far = far_position(glc)
    ask(node, "u13-fi-meet", "Look at D-glucose's open chain. Pick the stereocentre that sets D or L.",
        [("far", "C5, the stereocentre farthest from C=O", "D or L is read at the stereocentre farthest from the C=O carbon. Here that is C5."),
         ("near", "C2, the stereocentre next to C=O", "C2 is the closest stereocentre to C=O, not the farthest. It does not set D or L."),
         ("end", "C6, the CH₂OH carbon", "C6 carries two H, so it is not a stereocentre at all.")],
        {"far": 5, "near": 2, "end": 6}, far, "far",
        "A **D or L label** names a sugar's family. It is read at the stereocentre farthest from the C=O. "
        "In glucose that is C5, since C6 is a CH₂ and not a stereocentre.",
        prov("Rule N and RDKit stereocentres on the open chain", S253, DL_CONV), chain_vis,
        level=0, concepts=STEREO, convention=DL_CONV)

    gly = sg("gly_d")
    ask(node, "u13-fi-glyc-rs", "D-glyceraldehyde has one stereocentre. Pick its configuration.",
        [("r", "R configuration", "OH ranks first, CHO second, CH₂OH third, H last. With H in back, 1 to 3 runs clockwise."),
         ("s", "S configuration", "S would be the mirror image, L-glyceraldehyde. Rank OH, then CHO, then CH₂OH."),
         ("none", "Neither, it has no stereocentre", "The middle carbon holds four different groups: OH, CHO, CH₂OH and H.")],
        {"r": "R", "s": "S", "none": None}, cip_at(gly, 2), "r",
        "Rank by the first atom, then the next ones out. OH beats CHO, and CHO (two bonds to O) beats CH₂OH. "
        "So this centre is R, and R-glyceraldehyde is the D form.",
        prov("RDKit CIP labels", S253, DL_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde"), concepts=STEREO, convention=DL_CONV)

    ask(node, "u13-fi-horizontal", "A Fischer projection draws each stereocentre as a cross. Pick where the side bonds point.",
        [("toward", "Toward you, out of the page", "In a Fischer projection the horizontal bonds come toward you, like wedges."),
         ("away", "Away from you, into the page", "That is the vertical bonds. They go back, like hashes."),
         ("flat", "Flat in the plane of the page", "No bond in the cross is flat. Each one points toward you or away.")],
        {"toward": "toward", "away": "away", "flat": "flat"}, "toward", "toward",
        "A **Fischer projection** draws each stereocentre as a cross. Side bonds point toward you, and up and down bonds point away. "
        "So a side bond reads like a wedge.",
        prov("the Fischer convention, stated with its source", S252, FISCHER_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde, as wedges"),
        concepts=STEREO, convention=FISCHER_CONV)

    n_centres = len(stereo_positions(glc))
    ask(node, "u13-fi-count", "Count the stereocentres in D-glucose's open chain. Pick the number.",
        [("four", "Four, C2 to C5", "C2, C3, C4 and C5 each hold four different groups."),
         ("six", "Six, one on every carbon", "C1 is a flat C=O carbon and C6 carries two H. Neither is a stereocentre."),
         ("five", "Five, C1 to C5", "C1 is a C=O carbon with three groups in the chain. It is not a stereocentre yet.")],
        {"four": 4, "six": 6, "five": 5}, n_centres, "four",
        "A stereocentre needs four different groups. In the open chain only C2 to C5 qualify. "
        "C1 is flat, and C6 has two H.",
        prov("RDKit stereocentres", S253), chain_vis, concepts=STEREO)

    opts = [o("l", sg("thr_l"), NAMES["thr_l"], "Its far centre is S, the mirror of D-glyceraldehyde's R. So it is an L sugar."),
            o("d_ery", sg("ery"), NAMES["ery"], "Its far centre is R, set like D-glyceraldehyde. So it is a D sugar."),
            o("d_thr", sg("thr"), NAMES["thr"], "Its far centre is R, like D-glyceraldehyde. It is a D sugar, the mirror of the L one.")]
    opts = lettered("u13-fi-dl-pick", opts, "Sugar")
    derived = [s for _, s, _, _, _ in opts if dl(s) == "L"]
    pick(node, "u13-fi-dl-pick", "Look at each sugar's stereocentre farthest from C=O. Pick the L sugar.", opts, derived, "l",
         "Compare the far stereocentre with D-glyceraldehyde. Set the same way, R, the sugar is D. Mirrored, S, it is L.",
         prov("Rule D on each option", S253, DL_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde, the reference"),
         concepts=STEREO, convention=DL_CONV)

    ask(node, "u13-fi-far-rs", "D-glucose's far stereocentre is C5. Pick its configuration.",
        [("r", "R, the same as D-glyceraldehyde", "C5 ranks OH, then C4, then CH₂OH, then H, the same pattern as glyceraldehyde. In a D sugar that is R."),
         ("s", "S, the opposite of D-glyceraldehyde", "S at the far centre would make the sugar L."),
         ("depends", "It changes with how it is drawn", "R or S belongs to the molecule. Turning the drawing does not change it.")],
        {"r": "R", "s": "S", "depends": None}, cip_at(glc, far), "r",
        "At C5 the groups rank OH, then the chain carbon, then CH₂OH, then H. That is glyceraldehyde's pattern. "
        "So a D sugar has R at its far centre.",
        prov("RDKit CIP label at the far centre, checked against rule D", S253, DL_CONV), chain_vis, concepts=STEREO, convention=DL_CONV)

    glc_l = sg("glc_l")
    flips = sum(1 for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(glc_l, k))
    ask(node, "u13-fi-mirror", "L-glucose is the mirror image of D-glucose. Pick what happens at its stereocentres.",
        [("all", "All four flip, R to S and S to R", "A mirror image inverts every stereocentre, so all four labels change."),
         ("c5", "Only C5 flips", "Flipping only C5 gives a different sugar, a diastereomer of glucose, not its mirror image."),
         ("none", "None flip, only the name changes", "D and L name real molecules. L-glucose cannot lie on top of D-glucose.")],
        {"all": 4, "c5": 1, "none": 0}, flips, "all",
        "**Enantiomers** are mirror images, so every stereocentre is inverted. Changing just one centre gives a different sugar, a diastereomer.",
        prov("RDKit CIP labels on both enantiomers", S253), both((glc, NAMES["glc"], "D-glucose"), (glc_l, NAMES["glc_l"], "L-glucose")),
        concepts=STEREO)

    ask(node, "u13-fi-rotation", "A student says the D in D-glucose means it turns light to the right. Pick the fix.",
        [("far", "D only says how the far centre is set", "D or L names the far stereocentre's arrangement, nothing more."),
         ("right", "Yes, every D sugar turns light right", "Some D sugars turn light right and some turn it left. D does not tell you."),
         ("all", "D means every OH sits on one side", "In D-glucose the OHs are not all on one side. Only the far one is set.")],
        {"far": "far", "right": "rotation", "all": "all"}, "far", "far",
        "D and L describe how the far stereocentre is arranged. The direction a sugar turns light is measured, not read from the letter.",
        prov("the D and L definition, stated with its source", S253, DL_CONV), chain_vis, concepts=STEREO, convention=DL_CONV)

    gal = sg("gal")
    diff = [k for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(gal, k)]
    man = sg("man")
    if [k for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(man, k)] != [2]:
        fail("u13-fi-galactose: the C2 option says mannose differs from glucose at C2 only, and RDKit disagrees")
    ask(node, "u13-fi-galactose", "D-galactose and D-glucose differ at one stereocentre. Pick which one.",
        [("c4", "C4", "Only C4 is inverted. Two sugars that differ at one stereocentre are called epimers."),
         ("c2", "C2", "C2 is set the same way in both. Mannose is the sugar that differs from glucose at C2."),
         ("c5", "C5", "C5 is the same in both, which is why both are D sugars.")],
        {"c4": [4], "c2": [2], "c5": [5]}, diff, "c4",
        "Compare each centre in turn. Only C4 differs, so galactose is the C4 **epimer** of glucose: a sugar that differs at one stereocentre.",
        prov("RDKit CIP labels compared centre by centre", S253),
        both((glc, NAMES["glc"], "D-glucose"), (gal, NAMES["gal"], "D-galactose")), level=2, concepts=STEREO)


# ---------------------------------------------------------------------------
# u13-hemiacetal: the ring is Unit 7's hemiacetal inside one molecule (Stage B)
# ---------------------------------------------------------------------------

def node_hemiacetal() -> None:
    node = "u13-hemiacetal"
    glc = sg("glc")
    pyr, six = close(glc, 5)
    fur, five = close(glc, 4)
    chain_vis = big(glc, NAMES["glc"], "D-glucose, open chain")

    pick(node, "u13-hc-meet", "Glucose's C5 OH adds to its own C=O. Pick the ring that forms.",
         [o("pyr", pyr, "D-glucopyranose", "The C5 O bonds to C1, and the C=O becomes C-OH. The ring holds five C and one O.",
            "Six-membered ring, C1 to C5 and O"),
          o("fur", fur, "D-glucofuranose", "This five-membered ring needs the C4 OH, not the C5 OH.", "Five-membered ring, C1 to C4 and O"),
          o("chain", glc, "aldehydo-D-glucose", "This is the chain before anything happens. The C=O is still there.", "The open chain, unchanged")],
         [pyr], "pyr",
         "A **hemiacetal** is a carbon holding one OH and one OR. Here glucose's own C5 OH adds to C1, so the OR is the ring O.",
         prov("Rule C with the C5 OH", S255, RING_CONV), chain_vis, level=0, concepts=ACETAL + CARB)

    ask(node, "u13-hc-ringsize", "The C5 OH closes onto C1. Count the ring atoms, then pick the size.",
        [("six", "Six: C1 to C5 plus the O", "Count C1, C2, C3, C4, C5 and the O that joins C5 to C1."),
         ("five", "Five: C1 to C5 only", "The ring O is a ring atom too. Leaving it out gives five."),
         ("seven", "Seven: C1 to C6 plus the O", "C6 hangs off the ring as CH₂OH. It is not a ring atom.")],
        {"six": 6, "five": 5, "seven": 7}, six, "six",
        "Count from the C=O carbon to the carbon whose OH closes the ring, then add the O. C1 to C5 is five carbons, plus O makes six.",
        prov("Rule C, ring size counted by RDKit", S255), chain_vis, concepts=ACETAL)

    group = c1_group(pyr)
    ask(node, "u13-hc-group", "Look at C1 once the ring has closed. Pick the group it now carries.",
        [("hemi", "A hemiacetal: one OH and one OR", "C1 holds an OH and the ring O. One of each is a hemiacetal."),
         ("acetal", "An acetal: two OR groups", "An acetal needs two OR groups. C1 still has a free OH."),
         ("ketone", "A ketone C=O", "The C=O is gone. Its O became the OH on C1.")],
        {"hemi": "hemiacetal", "acetal": "acetal", "ketone": "ketone"}, group, "hemi",
        "This is the first half of Unit 7's acetal. An alcohol adds to a C=O and gives a hemiacetal. Here the alcohol is in the same molecule.",
        prov("Rule C, then a SMARTS match at C1", S255), big(pyr, "D-glucopyranose", "Glucose ring form"), concepts=ACETAL)

    k5 = [k for k in (3, 4, 5) if close(glc, k)[1] == 5]
    ask(node, "u13-hc-which-oh", "Pick the OH that would close a five-membered ring onto C1.",
        [("c4", "The OH on C4", "C1, C2, C3, C4 and the O make five ring atoms."),
         ("c5", "The OH on C5", "The C5 OH makes six ring atoms: C1 to C5 and the O."),
         ("c3", "The OH on C3", "The C3 OH would make a four-membered ring: C1 to C3 and the O.")],
        {"c4": [4], "c5": [5], "c3": [3]}, k5, "c4",
        "The ring size is the number of carbons from C1 to the OH carbon, plus one O. Five atoms needs the OH on C4.",
        prov("Rule C run with each OH, ring sizes counted by RDKit", S255), chain_vis, concepts=ACETAL)

    an = anomeric(mol(pyr))[0]
    # one more stereocentre after closing, and it is the anomeric carbon
    new_is_c1 = len(stereo_atoms(pyr)) - len(stereo_atoms(glc)) == 1 and an in stereo_atoms(pyr)
    ask(node, "u13-hc-new-centre", "Closing the ring makes one new stereocentre. Pick the carbon.",
        [("c1", "C1, the old C=O carbon", "C1 now holds OH, the ring O, C2 and H: four different groups."),
         ("c5", "C5, which gave its OH", "C5 was already a stereocentre in the chain. It stays one."),
         ("c6", "C6, the CH₂OH", "C6 still has two H, so it cannot be a stereocentre.")],
        {"c1": [True], "c5": [False], "c6": [None]}, [new_is_c1], "c1",
        "The flat C=O carbon becomes a carbon with four different groups, so C1 is new. It is called the **anomeric carbon**. "
        "It can be set two ways, and the two rings, alpha and beta, are called **anomers**.",
        prov("RDKit stereocentres before and after rule C", S255), big(pyr, "D-glucopyranose", "Glucose ring form"), concepts=STEREO + ACETAL)

    ask(node, "u13-hc-why-six", "Five- and six-membered sugar rings form easily. Pick the reason.",
        [("strain", "Their bond angles are nearly strain-free", "Five- and six-membered rings can keep close to normal bond angles, so they form readily."),
         ("arom", "They are aromatic", "There are no C=C bonds in the ring, so it cannot be aromatic."),
         ("only", "C5 has the only free OH", "C2, C3, C4 and C6 carry OH groups too. The ring size is the reason, not a lack of OH.")],
        {"strain": "strain", "arom": "aromatic", "only": "only"}, "strain", "strain",
        "Five- and six-membered hemiacetal rings are nearly strain-free and particularly stable. That is why sugars close to these sizes.",
        prov("the ring-size reason, stated with its source", S255, RING_CONV), big(pyr, "D-glucopyranose", "Glucose ring form"),
        concepts=ACETAL, convention=RING_CONV)

    fru = sg("fru")
    _, fsize = close(fru, 5)
    ask(node, "u13-hc-ketose", "Fructose's C=O is at C2. Its C5 OH closes the ring. Pick the ring size.",
        [("five", "Five: C2 to C5 plus the O", "Count from the C=O carbon, C2: C2, C3, C4, C5 and the O."),
         ("six", "Six, the same as glucose", "Glucose counts from C1. Fructose's C=O is at C2, so its ring is one atom smaller."),
         ("four", "Four: C3 to C5 plus the O", "Start counting at the C=O carbon, C2, not at C3.")],
        {"five": 5, "six": 6, "four": 4}, fsize, "five",
        "Always count from the C=O carbon. In fructose that is C2, so C2 to C5 plus the O gives a five-membered ring.",
        prov("Rule C on fructose, ring size counted by RDKit", S255), big(fru, NAMES["fru"], "D-fructose, open chain"),
        level=2, concepts=ACETAL + CARB)


# ---------------------------------------------------------------------------
# u13-anomers: the new stereocentre, alpha and beta (Stage B)
# ---------------------------------------------------------------------------

def node_anomers() -> None:
    node = "u13-anomers"
    glc = sg("glc")
    pyr, _ = close(glc, 5)
    pair_ = anomer_pair(pyr)
    a_glc, b_glc = sg("a_glc"), sg("b_glc")
    if sorted([a_glc, b_glc]) != pair_:
        fail("rule C's two anomers are not OPSIN's alpha- and beta-D-glucopyranose")

    an_pos = f"C{anomeric_position(b_glc)}"
    ask(node, "u13-an-meet", "Look at glucose's ring form. Pick the anomeric carbon.",
        [("c1", "C1, bonded to the ring O and an OH", "C1 was the C=O carbon. It now carries the ring O and an OH."),
         ("c5", "C5, bonded to the ring O and CH₂OH", "C5 is bonded to the ring O, but its other group is CH₂OH, not OH."),
         ("c6", "C6, outside the ring", "C6 is the CH₂OH hanging off C5.")],
        {"c1": "C1", "c5": "C5", "c6": "C6"}, an_pos, "c1",
        "The **anomeric carbon** is the old C=O carbon. It is the one ring carbon bonded to two O atoms.",
        prov("the carbon bonded to the ring O and an exocyclic O, found by RDKit", S255),
        big(b_glc, NAMES["b_glc"], "Glucose ring form"), level=0, concepts=ACETAL + STEREO)

    ask(node, "u13-an-name", "In a D sugar, alpha has the C1 OH opposite CH₂OH. Pick the name of this ring.",
        [("alpha", "Alpha anomer", "The C1 OH and the CH₂OH sit on opposite faces of the ring. In a D sugar that is alpha."),
         ("beta", "Beta anomer", "Beta has the C1 OH on the same face as CH₂OH. Here they are on opposite faces."),
         ("none", "Neither, C1 is not a stereocentre", "C1 holds OH, the ring O, C2 and H. It is a stereocentre.")],
        {"alpha": "alpha", "beta": "beta", "none": None}, alpha_beta(a_glc), "alpha",
        "The two **anomers** differ only at C1. In a D sugar, alpha puts the C1 OH on the face opposite CH₂OH. Beta puts it on the same face.",
        prov("Rule A in 3-D, checked against the OPSIN name", S255, AB_CONV), big(a_glc, NAMES["a_glc"], "D-glucopyranose, one anomer"),
        concepts=STEREO + ACETAL, convention=AB_CONV)

    ask(node, "u13-an-count", "Count the stereocentres in glucose's ring form. Pick the number.",
        [("five", "Five, C1 to C5", "C2 to C5 come from the chain. C1 joins them when the ring closes."),
         ("four", "Four, C2 to C5", "Four is the open chain's count. The ring adds C1."),
         ("six", "Six, every ring carbon and C6", "C6 is CH₂OH with two H. It is not a stereocentre.")],
        {"five": 5, "four": 4, "six": 6}, len(stereo_atoms(b_glc)), "five",
        "The chain had four stereocentres. Closing the ring turns C1 into a fifth.",
        prov("RDKit stereocentres", S255), big(b_glc, NAMES["b_glc"], "Glucose ring form"), concepts=STEREO)

    rel = relation(a_glc, b_glc)
    ask(node, "u13-an-related", "Look at the two glucose anomers. Pick how they are related.",
        [("dia", "Diastereomers, different only at C1", "Only C1 differs. Stereoisomers that are not mirror images are diastereomers."),
         ("enant", "Enantiomers, mirror images", "A mirror image would invert all five centres. Only C1 differs here."),
         ("same", "The same molecule drawn twice", "The C1 OH points to a different face in each, so they are different molecules.")],
        {"dia": "diastereomers", "enant": "enantiomers", "same": "same"}, rel, "dia",
        "Anomers differ at the anomeric carbon only. One centre out of five changes, so they are diastereomers, not mirror images.",
        prov("RDKit: canonical SMILES and mirror image compared", S255),
        both((a_glc, NAMES["a_glc"], "One anomer"), (b_glc, NAMES["b_glc"], "The other anomer")), concepts=STEREO)

    b_gal = sg("b_gal")
    same = all(alpha_beta(s) == "beta" for s in (b_glc, b_gal))
    ask(node, "u13-an-rule", "Pick the anomer of a D sugar whose C1 OH shares a face with CH₂OH.",
        [("beta", "The beta anomer", "In a D sugar, beta has the C1 OH on the CH₂OH face."),
         ("alpha", "The alpha anomer", "Alpha puts the C1 OH on the face opposite CH₂OH."),
         ("depends", "It changes from sugar to sugar", "For every D sugar the rule is the same. Only the label D or L flips it.")],
        {"beta": True, "alpha": False, "depends": None}, same, "beta",
        "A D sugar's CH₂OH sits on the top face. Beta's C1 OH joins it there, and alpha's points to the bottom.",
        prov("Rule A on beta-D-glucopyranose and beta-D-galactopyranose", S255, AB_CONV),
        big(b_gal, NAMES["b_gal"], "A D-pyranose ring"), concepts=STEREO, convention=AB_CONV)

    gal = sg("gal")
    gpyr, _ = close(gal, 5)
    pair_gal = anomer_pair(gpyr)
    alpha_gal = [s for s in pair_gal if alpha_beta(s) == "alpha"]
    opts = [o("a_gal", sg("a_gal"), NAMES["a_gal"], "C4 is set as in galactose, and the C1 OH is opposite CH₂OH: alpha."),
            o("b_gal", sg("b_gal"), NAMES["b_gal"], "The C1 OH shares the CH₂OH face, so this is beta."),
            o("a_glc", a_glc, NAMES["a_glc"], "This is alpha, but C4 is set as in glucose. It is alpha-D-glucopyranose.")]
    opts = lettered("u13-an-galacto", opts, "Ring")
    pick(node, "u13-an-galacto", "Galactose is glucose's C4 epimer. Pick alpha-D-galactopyranose.", opts, alpha_gal, "a_gal",
         "Check two things. C4 must be set as in galactose, and the C1 OH must sit opposite CH₂OH for alpha.",
         prov("Rule C on galactose, then rule A", S255, AB_CONV), big(gal, NAMES["gal"], "D-galactose, open chain"),
         level=2, concepts=STEREO + ACETAL, convention=AB_CONV)


# ---------------------------------------------------------------------------
# u13-mutarotation: open, close again (Stage B)
# ---------------------------------------------------------------------------

def node_mutarotation() -> None:
    node = "u13-mutarotation"
    glc = sg("glc")
    a_glc, b_glc = sg("a_glc"), sg("b_glc")

    pick(node, "u13-mu-meet", "The alpha ring opens at C1. Pick the chain you get.",
         [o("glc", glc, NAMES["glc"], "Breaking the C1 to ring O bond gives back the C=O at C1. Every other centre is kept.", "D-glucose, open chain"),
          o("man", sg("man"), NAMES["man"], "Mannose differs at C2. Opening the ring touches only C1.", "D-mannose, open chain"),
          o("glc_l", sg("glc_l"), NAMES["glc_l"], "L-glucose would need every centre inverted. Opening the ring inverts none.", "L-glucose, open chain")],
         [open_ring(a_glc)], "glc",
         "Glucose's two rings, alpha and beta, are **anomers**: they differ only at C1, the **anomeric carbon**. "
         "**Mutarotation** is a ring opening to the chain and closing again. Opening undoes the hemiacetal: the C1 to O bond breaks and C=O returns.",
         prov("Rule O on alpha-D-glucopyranose", S255, MUTA_CONV), big(a_glc, NAMES["a_glc"], "alpha-D-glucopyranose"),
         level=0, concepts=ACETAL)

    ask(node, "u13-mu-same", "Open the alpha ring and the beta ring. Pick what you find.",
        [("same", "The same open chain from both", "The anomers differ only at C1, and C1 becomes a flat C=O. So both give one chain."),
         ("two", "Two different chains", "The only difference sat at C1. Once C1 is a flat C=O there is no difference left."),
         ("none", "No chain, the rings cannot open", "A hemiacetal ring can open. The C1 OH becomes the C=O again.")],
        {"same": True, "two": False, "none": None}, open_ring(a_glc) == open_ring(b_glc), "same",
        "Both anomers open to one chain, because C1 is flat in the chain. Closing again can set C1 either way.",
        prov("Rule O on both anomers, canonical SMILES compared", S255, MUTA_CONV),
        both((a_glc, NAMES["a_glc"], "alpha anomer"), (b_glc, NAMES["b_glc"], "beta anomer")), concepts=ACETAL + STEREO)

    ask(node, "u13-mu-how", "Pure alpha-glucose in water slowly gains some beta. Pick how.",
        [("open", "The ring opens, then closes on the other face", "The chain's flat C=O can be attacked from either face, so beta forms."),
         ("flip", "C1 swaps its OH without opening", "A stereocentre cannot invert by itself here. The ring must open first."),
         ("water", "Water replaces the whole ring", "The ring atoms stay. Only the C1 to O bond breaks and forms again.")],
        {"open": "open", "flip": "flip", "water": "water"}, "open", "open",
        "Each anomer opens to the same chain and recloses. The C5 O can reach C1 from either face, so both anomers form.",
        prov("the mutarotation path, stated with its source", S255, MUTA_CONV), big(a_glc, NAMES["a_glc"], "alpha-D-glucopyranose"),
        concepts=ACETAL, convention=MUTA_CONV)

    ask(node, "u13-mu-mix", "Measured in water, glucose settles at 37 alpha to 63 beta. Pick the true reading.",
        [("beta", "K, beta over alpha, is above 1", "63 over 37 is above 1, so beta is favoured at equilibrium."),
         ("alpha", "Alpha is favoured, K is below 1", "There is more beta than alpha, so K for alpha to beta is above 1."),
         ("equal", "Both are equal, K is 1", "Equal would be 50 to 50. The measured mix is 37 to 63.")],
        {"beta": "beta", "alpha": "alpha", "equal": "equal"}, "beta" if 63 / 37 > 1 else "alpha", "beta",
        "Read it like any equilibrium from Unit 2: K is products over reactants. Beta over alpha is 63 over 37, above 1, so beta wins.",
        prov("the measured ratio from the source, K read from it", S255, MUTA_CONV),
        both((a_glc, NAMES["a_glc"], "alpha, 37"), (b_glc, NAMES["b_glc"], "beta, 63")), concepts=ACETAL, convention=MUTA_CONV)

    ask(node, "u13-mu-catalyst", "Mutarotation is slow in neutral water. Pick what speeds it up.",
        [("acid", "A little acid or base", "Acid or base speeds up the ring opening and closing."),
         ("light", "Light alone", "Nothing here absorbs light to open the ring."),
         ("nabh", "NaBH₄", "NaBH₄ reduces the chain's C=O. It changes the sugar instead of mixing the anomers.")],
        {"acid": "acid", "light": "light", "nabh": "nabh"}, "acid", "acid",
        "Acid and base catalyse the ring opening and closing. A catalyst speeds the trip to equilibrium. It does not move where it ends.",
        prov("the catalysis, stated with its source", S255, MUTA_CONV), big(b_glc, NAMES["b_glc"], "beta-D-glucopyranose"),
        concepts=ACETAL, convention=MUTA_CONV)

    b_frf = sg("b_frf")
    fru = sg("fru")
    pick(node, "u13-mu-fructose", "Beta-D-fructofuranose opens the same way. Pick the chain it gives.",
         [o("fru", fru, NAMES["fru"], "The ring O lets go of C2, and C2 becomes the C=O again.", "D-fructose, open chain"),
          o("glc", glc, NAMES["glc"], "Glucose has its C=O at C1. Opening fructose's ring puts the C=O back at C2.", "D-glucose, open chain"),
          o("fru_l", sg("fru_l"), NAMES["fru_l"], "Opening the ring inverts no stereocentre, so the sugar stays D.", "L-fructose, open chain")],
         [open_ring(b_frf)], "fru",
         "Opening works on any hemiacetal ring. The anomeric carbon, here C2, gets its C=O back and every other centre stays.",
         prov("Rule O on beta-D-fructofuranose", S255, MUTA_CONV), big(b_frf, NAMES["b_frf"], "beta-D-fructofuranose"),
         level=2, concepts=ACETAL + CARB)


# ---------------------------------------------------------------------------
# u13-glycoside: the full acetal (Stage B)
# ---------------------------------------------------------------------------

def node_glycoside() -> None:
    node = "u13-glycoside"
    glc = sg("glc")
    b_glc = sg("b_glc")
    pyr, _ = close(glc, 5)
    me_flat = glycoside(pyr)
    me_b = glycoside(b_glc)
    if me_b != canon(opsin_smiles("methyl beta-D-glucopyranoside")):
        fail("rule G on beta-D-glucopyranose is not methyl beta-D-glucopyranoside")

    pick(node, "u13-gl-meet", "Glucose meets methanol and acid. Pick the glycoside, made at C1.",
         [o("gly", me_flat, "methyl D-glucopyranoside", "The C1 OH is swapped for OCH₃. C1 now holds two OR groups.", "OCH₃ on C1"),
          o("c6", opsin_smiles("6-O-methyl-D-glucopyranose"), "6-O-methyl-D-glucopyranose",
            "C6's OH is an ordinary alcohol. Acid and methanol swap the hemiacetal OH, the one on C1.", "OCH₃ on C6"),
          o("ring", pyr, "D-glucopyranose", "This is the hemiacetal before methanol reacts. C1 still has its OH.", "No change, OH on C1")],
         [me_flat], "gly",
         "A **glycoside** is a sugar whose C1 OH became OR. It is the second half of Unit 7's acetal: the hemiacetal OH is swapped for OR.",
         prov("Rule G at the anomeric O", S256, GLY_CONV), big(pyr, "D-glucopyranose", "Glucose ring; CH₃OH, H⁺"),
         level=0, concepts=ACETAL)

    ask(node, "u13-gl-group", "Look at C1 of this methyl glycoside. Pick the group it carries.",
        [("acetal", "An acetal: two OR groups", "C1 holds OCH₃ and the ring O. Two OR groups on one carbon make an acetal."),
         ("hemi", "A hemiacetal: one OH and one OR", "The OH on C1 is gone. It became OCH₃."),
         ("ether", "Just an ether, one O on C1", "C1 holds two O atoms: the ring O and OCH₃.")],
        {"acetal": "acetal", "hemi": "hemiacetal", "ether": "ether"}, c1_group(me_b), "acetal",
        "Count the O atoms on C1 and look for an H on them. Two O, no OH: an acetal, exactly the group Unit 7 built.",
        prov("Rule G, then a SMARTS match at C1", S256), big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside"), concepts=ACETAL)

    ask(node, "u13-gl-open", "Put this methyl glycoside in neutral water. Pick what happens to its ring.",
        [("shut", "It stays shut: an acetal needs acid to open", "A glycoside has no C1 OH to turn back into C=O. Without acid and water the acetal holds."),
         ("opens", "It opens like any sugar ring", "Opening needs an OH on C1 to become the C=O. Here C1 carries OCH₃."),
         ("c6", "It opens at C6 instead", "C6 is outside the ring. It plays no part in opening.")],
        {"shut": False, "opens": True, "c6": "c6"}, can_open(me_b), "shut",
        "Unit 7 showed acetals stay shut without acid and water. A glycoside is an acetal, so it does not open to the chain in neutral water.",
        prov("Rule G, then whether C1 keeps an OH", S256, GLY_CONV), big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside"),
        concepts=ACETAL, convention=GLY_CONV)

    a_glc = sg("a_glc")
    me_a = glycoside(a_glc)
    m = mol(me_a)
    an, _, exo = anomeric(m)
    # the one methyl carbon in the product sits on the anomeric carbon's exocyclic O
    methyls = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and a.GetDegree() == 1]
    on_c1 = len(methyls) == 1 and m.GetBondBetweenAtoms(methyls[0], exo) is not None
    gained = anomeric_position(a_glc) == 1
    ask(node, "u13-gl-which-o", "Glucose becomes a methyl glycoside. Pick the O that gains the CH₃.",
        [("c1", "The O on C1, the anomeric OH", "The hemiacetal OH on C1 is the one swapped, as in Unit 7's acetal."),
         ("c6", "The O on C6", "C6's OH is an ordinary alcohol. Acid and methanol swap only the hemiacetal OH."),
         ("ring", "The ring O", "The ring O already holds two carbons. It stays as it is.")],
        {"c1": True, "c6": False, "ring": None}, on_c1 and bool(gained), "c1",
        "Only the anomeric OH, the one on C1, is part of a hemiacetal. That is the OH acid and an alcohol swap, as in Unit 7.",
        prov("Rule G, then the O that gained a carbon located by RDKit", S256, GLY_CONV),
        both((a_glc, NAMES["a_glc"], "Before"), (me_a, "methyl alpha-D-glucopyranoside", "After")), concepts=ACETAL)

    ask(node, "u13-gl-mutarot", "A pure methyl glycoside anomer sits in water. Pick whether it mutarotates.",
        [("no", "No, it has no C1 OH to open", "Mutarotation runs through the open chain, and an acetal cannot open in neutral water."),
         ("yes", "Yes, like glucose itself", "Glucose mutarotates because its hemiacetal opens. The glycoside's acetal does not."),
         ("base", "Only once base is added", "Base does not open an acetal. Aqueous acid does.")],
        {"no": False, "yes": True, "base": "base"}, can_open(me_a), "no",
        "No opening, no mutarotation. The glycoside is locked as the anomer it was made as.",
        prov("Rule G, then whether C1 keeps an OH", S256, GLY_CONV), big(me_a, "methyl alpha-D-glucopyranoside", "A methyl glycoside"),
        concepts=ACETAL + STEREO, convention=GLY_CONV)

    ask(node, "u13-gl-undo", "Pick what turns a methyl glycoside back into glucose and methanol.",
        [("acid", "Aqueous acid", "Acid and water hydrolyse the acetal, the same way they undo Unit 7's acetals."),
         ("water", "Neutral water alone", "A glycoside is stable in neutral water. It needs acid."),
         ("nabh", "NaBH₄", "NaBH₄ reduces a C=O. The glycoside has none to reduce.")],
        {"acid": "acid", "water": "water", "nabh": "nabh"}, "acid", "acid",
        "Acid with water reverses acetal formation. That is how Unit 7 removed an acetal, and it works on a glycoside too.",
        prov("the hydrolysis, stated with its source", S256, GLY_CONV), big(me_a, "methyl alpha-D-glucopyranoside", "A methyl glycoside"),
        concepts=ACETAL, convention=GLY_CONV)

    gal_me = opsin_smiles("methyl alpha-D-galactopyranoside")
    b_gal = sg("b_gal")
    c6me = opsin_smiles("6-O-methyl-beta-D-galactopyranose")
    opts = [o("gly", gal_me, "methyl alpha-D-galactopyranoside", "C1 holds OCH₃ and the ring O. With no C1 OH, it cannot open."),
            o("ring", b_gal, NAMES["b_gal"], "C1 still has its OH. This hemiacetal opens in water."),
            o("c6", c6me, "6-O-methyl-beta-D-galactopyranose", "The CH₃ is on C6. C1 keeps its OH, so this ring can still open.")]
    opts = lettered("u13-gl-locked", opts, "Ring")
    pick(node, "u13-gl-locked", "Pick the ring that cannot open to a chain in neutral water.", opts,
         [s for _, s, _, _, _ in opts if not can_open(s)], "gly",
         "Look only at C1. An OH there can open. An OR there, the glycoside, cannot. A CH₃ on C6 changes nothing at C1.",
         prov("whether C1 keeps an OH, by SMARTS on each option", S256, GLY_CONV),
         big(b_gal, NAMES["b_gal"], "Galactose ring, for reference"), level=2, concepts=ACETAL, convention=GLY_CONV)


# ---------------------------------------------------------------------------
# u13-reduction: alditols (Stage C)
# ---------------------------------------------------------------------------

def node_reduction() -> None:
    node = "u13-reduction"
    glc = sg("glc")
    gal = sg("gal")
    glucitol = nabh4(glc)

    pick(node, "u13-rd-meet", "NaBH₄, then water, reduces D-glucose. Pick the product.",
         [o("ol", glucitol, "D-glucitol", "C1's CHO becomes CH₂OH. Every stereocentre stays as it was."),
          o("acid", br2_water(glc), "D-gluconic acid", "This is an oxidation. NaBH₄ adds H, so the CHO goes down to CH₂OH."),
          o("man", nabh4(sg("man")), "D-mannitol", "Mannitol comes from mannose. Glucose's C2 is kept as it was.")],
         [glucitol], "ol",
         "Glucose is an **aldose**, a sugar whose C=O is a CHO at C1. "
         "An **alditol** is the sugar with its C=O reduced to CH₂OH. Every carbon now carries an OH. It is Unit 7's hydride step on a sugar.",
         prov("Rule R, NaBH4", S256, RED_CONV), big(glc, NAMES["glc"], "D-glucose; NaBH₄, then H₂O"), level=0, concepts=OX + CARB)

    ox = (c_ox_state(glc, chain(glc)[0]), c_ox_state(glucitol, chain(glucitol)[0]))
    ask(node, "u13-rd-what", "NaBH₄ reduces glucose. Pick what changes.",
        [("c1", "C1's CHO becomes CH₂OH", "Hydride adds to the C=O carbon, then water gives the OH. Only C1 changes."),
         ("c6", "C6's CH₂OH becomes CHO", "That would be an oxidation. NaBH₄ reduces."),
         ("all", "Every OH becomes H", "NaBH₄ adds to C=O. It leaves C-OH groups alone.")],
        {"c1": (1, -1), "c6": "c6", "all": "all"}, ox, "c1",
        "C1 goes from +1, an aldehyde carbon, to -1, an alcohol carbon. That drop in oxidation level is the reduction.",
        prov("Rule R, then C1's oxidation state before and after", S256, RED_CONV),
        both((glc, NAMES["glc"], "Before"), (glucitol, "D-glucitol", "After")), concepts=OX)

    ask(node, "u13-rd-ring", "Glucose is nearly all ring, with no C=O. Pick how NaBH₄ still reduces all of it.",
        [("chain", "It reduces the open chain, which keeps refilling", "Ring and chain interconvert. As the chain is used up, more ring opens to replace it."),
         ("ring", "It attacks the ring's hemiacetal directly", "NaBH₄ needs a C=O. The ring has none."),
         ("never", "It cannot, only the chain share reacts", "The ring keeps opening as the chain is used, so all of it reacts in time.")],
        {"chain": "chain", "ring": "ring", "never": "never"}, "chain", "chain",
        "This is mutarotation's open chain at work. NaBH₄ uses up the chain, the equilibrium makes more, and the whole sample is reduced.",
        prov("the route through the open chain, stated with its source", S256, RED_CONV),
        big(sg("b_glc"), NAMES["b_glc"], "Glucose ring form"), concepts=OX + ACETAL, convention=RED_CONV)

    me_b = glycoside(sg("b_glc"))
    pick(node, "u13-rd-glycoside", "A methyl glycoside meets NaBH₄. Pick the result.",
         [o("same", me_b, "methyl beta-D-glucopyranoside", "The acetal cannot open, so there is no C=O for NaBH₄ to reduce.", "No reaction"),
          o("ol", glucitol, "D-glucitol", "Glucitol needs the chain's C=O. The glycoside never opens to show one."),
          o("open", sg("glc"), NAMES["glc"], "NaBH₄ cannot open an acetal. That takes aqueous acid.", "The open chain")],
         [nabh4(me_b)], "same",
         "NaBH₄ reaches a sugar through its open chain. A glycoside cannot open in neutral solution, so nothing happens.",
         prov("Rule R on the glycoside: no C=O, no change", S256, GLY_CONV + "; " + RED_CONV),
         big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside; NaBH₄"), concepts=OX + ACETAL, convention=RED_CONV)

    galactitol = nabh4(gal)
    ask(node, "u13-rd-meso", "NaBH₄ reduces D-galactose. Pick whether the alditol is chiral.",
        [("meso", "No, it is meso and its own mirror image", "Both ends are CH₂OH now, and the centres mirror each other. The molecule matches its mirror image."),
         ("d", "Yes, it stays a D sugar alcohol", "It still has four stereocentres, but its mirror image is the same molecule. That makes it achiral."),
         ("l", "Yes, it turns into an L sugar alcohol", "Reduction inverts no stereocentre. It changes only C1.")],
        {"meso": True, "d": "D", "l": "L"}, is_meso(galactitol), "meso",
        "A **meso** compound has stereocentres but is its own mirror image, so it is achiral. Making both ends CH₂OH gave galactitol that symmetry.",
        prov("Rule R, then RDKit mirror image compared", S256, RED_CONV), big(gal, NAMES["gal"], "D-galactose; NaBH₄, then H₂O"),
        level=2, concepts=STEREO + OX)

    gul = sg("gul_l")
    opts = [o("gul", gul, NAMES["gul_l"], "Reduce it and turn the chain end to end. It is the same alditol as glucose gives."),
            o("man", sg("man"), NAMES["man"], "Mannose gives mannitol, which differs from glucitol at C2."),
            o("gal", gal, NAMES["gal"], "Galactose gives galactitol, which is meso. Glucitol is not.")]
    opts = lettered("u13-rd-partner", opts, "Sugar")
    pick(node, "u13-rd-partner", "Another aldose, a sugar with a CHO at C1, gives the same alditol as D-glucose. Pick it.", opts,
         [s for _, s, _, _, _ in opts if nabh4(s) == glucitol], "gul",
         "After reduction both ends are CH₂OH, so the chain can be read from either end. Gulose's chain, read backwards, is glucose's.",
         prov("Rule R on each option, alditols compared", S256, RED_CONV), big(glucitol, "D-glucitol", "D-glucitol, the alditol"),
         level=2, concepts=STEREO + OX)


# ---------------------------------------------------------------------------
# u13-oxidation: the chain ends, and reducing sugars (Stage C)
# ---------------------------------------------------------------------------

def node_oxidation() -> None:
    node = "u13-oxidation"
    glc = sg("glc")
    gal = sg("gal")
    gluconic = br2_water(glc)
    glucaric = hno3(glc)

    pick(node, "u13-ox-meet", "Br₂ in water oxidises D-glucose's CHO. Pick the product.",
         [o("aldonic", gluconic, "D-gluconic acid", "Only the CHO changes. It becomes CO₂H, and C6 stays CH₂OH."),
          o("aldaric", glucaric, "D-glucaric acid", "Both ends oxidised is what warm HNO₃ does. Br₂ water stops at the CHO."),
          o("ol", nabh4(glc), "D-glucitol", "That is the NaBH₄ product, a reduction.")],
         [gluconic], "aldonic",
         "Glucose is an **aldose**, a sugar whose C=O is a CHO at C1. An **aldonic acid** is an aldose with its CHO oxidised to CO₂H. Br₂ in water is mild enough to touch only that end.",
         prov("Rule R, Br2 in water", S256, OXR_CONV), big(glc, NAMES["glc"], "D-glucose; Br₂, H₂O"), level=0, concepts=OX)

    pick(node, "u13-ox-hno3", "Warm dilute HNO₃ oxidises D-glucose. Pick the product.",
         [o("aldaric", glucaric, "D-glucaric acid", "Both chain ends become CO₂H: the CHO and the CH₂OH."),
          o("aldonic", gluconic, "D-gluconic acid", "Only one end oxidised is Br₂ water's product. HNO₃ is stronger and takes C6 too."),
          o("uronic", opsin_smiles("D-glucuronic acid"), "D-glucuronic acid", "This has only C6 oxidised and keeps the CHO. HNO₃ oxidises both ends.")],
         [glucaric], "aldaric",
         "An **aldaric acid** has CO₂H at both ends. Warm dilute HNO₃ is strong enough to oxidise the CH₂OH end as well as the CHO.",
         prov("Rule R, warm dilute HNO3", S256, OXR_CONV), big(glc, NAMES["glc"], "D-glucose; warm HNO₃"), concepts=OX)

    b_glc = sg("b_glc")
    ask(node, "u13-ox-why-reducing", "Beta-D-glucopyranose has no CHO, yet it is a reducing sugar. Pick why.",
        [("opens", "Its ring opens to a chain with a CHO", "The hemiacetal opens, and the chain's CHO is oxidised by the test reagent."),
         ("c6", "Its C6 OH is easy to oxidise", "The test reagents work on the CHO. C6 is not the reason."),
         ("ring_o", "Its ring O reduces the reagent", "The ring O is an ether-like O. It does not react with the test reagent.")],
        {"opens": True, "c6": "c6", "ring_o": "ring_o"}, can_open(b_glc), "opens",
        "A **reducing sugar** can open to a chain with a CHO, which reduces Tollens' Ag⁺ or Benedict's Cu²⁺. A hemiacetal ring can do that.",
        prov("whether C1 is a hemiacetal, by SMARTS", S256, OXR_CONV), big(b_glc, NAMES["b_glc"], "beta-D-glucopyranose"),
        concepts=OX + ACETAL, convention=OXR_CONV)

    me_b = glycoside(b_glc)
    opts = [o("gly", me_b, "methyl beta-D-glucopyranoside", "C1 is an acetal. It cannot open in the basic test, so no CHO forms."),
            o("ring", b_glc, NAMES["b_glc"], "C1 is a hemiacetal. It opens, and the chain's CHO is oxidised."),
            o("gal", sg("a_gal"), NAMES["a_gal"], "This is a hemiacetal too. It opens and gives a positive test.")]
    opts = lettered("u13-ox-negative", opts, "Ring")
    pick(node, "u13-ox-negative", "Tollens' reagent tests for reducing sugars. Pick the one that tests negative.", opts,
         [s for _, s, _, _, _ in opts if not can_open(s)], "gly",
         "Look at C1. A hemiacetal opens and tests positive. A glycoside's acetal stays shut in base, so it tests negative.",
         prov("whether C1 is a hemiacetal, by SMARTS on each option", S256, OXR_CONV + "; " + GLY_CONV),
         big(sg("glc"), NAMES["glc"], "D-glucose, the chain the test needs"), concepts=OX + ACETAL, convention=GLY_CONV)

    ask(node, "u13-ox-ladder", "Br₂ water turns C1 into a CO₂H carbon. Pick C1's new oxidation level.",
        [("p3", "+3, a carboxylic acid carbon", "C1 now has three bonds to O and no H."),
         ("p1", "+1, an aldehyde carbon", "+1 is where C1 started, as the CHO."),
         ("m1", "-1, an alcohol carbon", "-1 is the alditol's C1, after NaBH₄.")],
        {"p3": 3, "p1": 1, "m1": -1}, c_ox_state(gluconic, chain(gluconic)[0]), "p3",
        "Count bonds to O as plus and H as minus. Alditol C1 is -1, the CHO carbon of the sugar is +1, aldonic acid C1 is +3. Each step is a two-electron change.",
        prov("RDKit oxidation state at C1", S256), big(gluconic, "D-gluconic acid", "The product, an aldonic acid"), concepts=OX)

    ask(node, "u13-ox-glyc-why", "A methyl glycoside fails the Tollens test. Pick why.",
        [("shut", "Its acetal does not open in base", "No opening means no CHO, and the CHO is what the reagent oxidises."),
         ("no_oh", "It has no OH groups at all", "It still has OH on C2, C3, C4 and C6. Only C1 lost its OH."),
         ("methyl", "The CH₃ blocks the silver ion", "Size is not the issue. The missing CHO is.")],
        {"shut": False, "no_oh": "no_oh", "methyl": "methyl"}, can_open(me_b), "shut",
        "Tollens' test runs in base. An acetal survives base, so the ring never opens and no CHO appears.",
        prov("whether C1 is a hemiacetal, by SMARTS", S256, GLY_CONV), big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside"),
        concepts=OX + ACETAL, convention=GLY_CONV)

    galactaric = hno3(gal)
    ask(node, "u13-ox-meso", "Warm HNO₃ oxidises D-galactose to its aldaric acid. Pick whether it is chiral.",
        [("meso", "No, it is meso", "Both ends are CO₂H, and the centres mirror each other, so it is its own mirror image."),
         ("d", "Yes, it is still a D acid", "It has four stereocentres, but its mirror image is the same molecule."),
         ("l", "Yes, it turns L", "Oxidation changes the chain ends, not the stereocentres.")],
        {"meso": True, "d": "D", "l": "L"}, is_meso(galactaric), "meso",
        "The same symmetry as galactitol. Matching ends turn galactose's chain into a meso compound.",
        prov("Rule R, then RDKit mirror image compared", S256, OXR_CONV), big(gal, NAMES["gal"], "D-galactose; warm HNO₃"),
        level=2, concepts=STEREO + OX)

    b_glc_ = b_glc
    rows = [("br2", "Br₂ in water", "An aldonic acid", br2_water(glc), "Br₂ water oxidises only the CHO, to CO₂H."),
            ("hno3", "Warm dilute HNO₃", "An aldaric acid", hno3(glc), "Warm HNO₃ oxidises both ends to CO₂H."),
            ("nabh4", "NaBH₄, then water", "An alditol", nabh4(glc), "NaBH₄ reduces the CHO to CH₂OH."),
            ("meoh", "CH₃OH with acid", "A methyl glycoside", glycoside(b_glc_), "Acid and methanol turn the C1 OH into OCH₃.")]
    match(node, "u13-ox-match", "Match each reagent on D-glucose with what it gives.",
          "Each reagent touches one part of the sugar. Think about which end, or which OH.",
          [(pid, left, right, why, kind_of(product)) for pid, left, right, product, why in rows],
          "Br₂ water and HNO₃ oxidise, NaBH₄ reduces, and acid with an alcohol makes the acetal. Each product name says what changed.",
          prov("each product made by its rule, then named from its groups", S256, OXR_CONV), concepts=OX + ACETAL)


# ---------------------------------------------------------------------------
# The three section quizzes (UNIT-13-PLAN Stages A, B and C; overview question 4)
# ---------------------------------------------------------------------------
# Unit 1's shape, as Units 7 and 8 build it (scripts/u8_pools.py quiz_a): a quiz
# is a map node with role "quiz" whose own pool plays as one in-a-row run
# (beats/practice/pools.ts). Every item is level 2 (the MCQ ceiling) and no MCQ carries a
# brief. Each quiz mixes its section's lessons and carries spaced items from
# the sections before it. The plan names no spaced items from other units, so
# none is added here (listed for the owner). Every molecule is new to the
# quiz: no item repeats a lesson's question on the same sugar. No quiz ends on
# a drawing: a sugar answer needs wedges graded (overview question 11).
# Drafts, like every entry here.

QA, QB, QC = "u13-quiz-a", "u13-quiz-b", "u13-quiz-c"
# Quiz B carries two more items (quiz_b_held) once owner question 10 lets u13-anomers and Stage A be built.
QUIZ_SIZES = {n: k for n, k in {QA: 6, QB: 7 if HELD else 9, QC: 7}.items() if n not in HELD}


def centres_differ(a: str, b: str) -> list[int]:
    """Chain positions whose CIP label differs between two open sugars of one chain."""
    return [k for k in stereo_positions(a) if cip_at(a, k) != cip_at(b, k)]


def quiz_a() -> None:
    """Stage A: u13-fischer only. R/S, D or L, counting centres, epimers and enantiomers on new sugars."""
    q = QA
    fru = sg("fru")
    far = far_position(fru)
    ask(q, "u13-qa-ketose-far", "D-fructose's C=O is at C2. Pick the stereocentre that sets D or L.",
        [("c5", "C5, the one farthest from C=O", "C3, C4 and C5 are the stereocentres. C5 is farthest from the C=O, so it sets D or L."),
         ("c3", "C3, the one nearest C=O", "C3 is the closest stereocentre to the C=O. D or L is read at the farthest one."),
         ("c6", "C6, the last carbon", "C6 is a CH₂OH with two H, so it is not a stereocentre.")],
        {"c5": 5, "c3": 3, "c6": 6}, far, "c5",
        "Fructose is a **ketose**, a sugar whose C=O sits inside the chain. The rule is the same. Find the stereocentres, C3 to C5 here, and read D or L at the one farthest from the C=O.",
        prov("Rule N and RDKit stereocentres on fructose", S253, DL_CONV), big(fru, NAMES["fru"], "D-fructose, open chain"),
        level=2, concepts=STEREO, convention=DL_CONV)

    glc = sg("glc")
    c2 = cip_at(glc, 2)
    ask(q, "u13-qa-c2-rs", "Look at C2 of D-glucose. Pick its configuration.",
        [("r", "R configuration", "OH ranks first, the CHO second, C3 third, H last. With H in back, 1 to 3 runs clockwise."),
         ("s", "S configuration", "Rank again: the CHO carbon has two bonds to O, so it beats C3, which has one."),
         ("none", "Neither, C2 is not a stereocentre", "C2 holds OH, CHO, C3 and H: four different groups.")],
        {"r": "R", "s": "S", "none": None}, c2, "r",
        "Rank by first atom, then the atoms next out. OH beats both carbons. The CHO carbon (O, O, H) beats C3 (O, C, H). "
        "With H pointing back the turn is clockwise, so C2 is R.",
        prov("RDKit CIP label at C2", S253), big(glc, NAMES["glc"], "D-glucose, open chain"), level=2, concepts=STEREO)

    rib = opsin_smiles("aldehydo-D-ribose")
    n_rib = len(stereo_positions(rib))
    ask(q, "u13-qa-ribose-count", "D-ribose is an aldose, a sugar with a CHO at C1. Pick its number of stereocentres.",
        [("three", "Three, C2 to C4", "C2, C3 and C4 each hold four different groups."),
         ("four", "Four, C2 to C5", "C5 is the CH₂OH end with two H. It is not a stereocentre."),
         ("five", "Five, one on every carbon", "C1 is the flat C=O carbon and C5 has two H. Neither counts.")],
        {"three": 3, "four": 4, "five": 5}, n_rib, "three",
        "A stereocentre needs four different groups. The C=O carbon and the CH₂OH end never qualify, so a five-carbon aldose has three.",
        prov("RDKit stereocentres on ribose", S253), big(rib, "aldehydo-D-ribose", "D-ribose, open chain"), level=2, concepts=STEREO)

    opts = [o("d", sg("gal"), NAMES["gal"], "Its far centre, C5, is R, set like D-glyceraldehyde. So it is a D sugar."),
            o("l_gal", opsin_smiles("aldehydo-L-galactose"), "aldehydo-L-galactose", "Its far centre is S, the mirror of D-glyceraldehyde. So it is L."),
            o("l_man", opsin_smiles("aldehydo-L-mannose"), "aldehydo-L-mannose", "Its far centre is S. However the other centres sit, S there makes it L.")]
    opts = lettered("u13-qa-dl", opts, "Sugar")
    pick(q, "u13-qa-dl", "Read each sugar's stereocentre farthest from C=O. Pick the D sugar.", opts,
         [s for _, s, _, _, _ in opts if dl(s) == "D"], "d",
         "Only the far centre decides. R there, like D-glyceraldehyde, is D. S there is L, whatever the other centres do.",
         prov("Rule D on each option", S253, DL_CONV), big(sg("gly_d"), NAMES["gly_d"], "D-glyceraldehyde, the reference"),
         level=2, concepts=STEREO, convention=DL_CONV)

    allo = opsin_smiles("aldehydo-D-allose")
    diff = centres_differ(glc, allo)
    ask(q, "u13-qa-allose", "D-allose and D-glucose differ at one stereocentre. Pick which one.",
        [("c3", "C3", "Only C3 is inverted, so allose is the C3 epimer of glucose."),
         ("c2", "C2", "C2 is set the same way in both. The C2 epimer of glucose is mannose."),
         ("c4", "C4", "C4 is the same in both. The C4 epimer of glucose is galactose.")],
        {"c3": [3], "c2": [2], "c4": [4]}, diff, "c3",
        "Compare the two sugars centre by centre. Only C3 differs, so they are **epimers**, sugars that differ at one stereocentre.",
        prov("RDKit CIP labels compared centre by centre", S253),
        both((glc, NAMES["glc"], "D-glucose"), (allo, "aldehydo-D-allose", "D-allose")), level=2, concepts=STEREO)

    ery, thr = sg("ery"), sg("thr")
    if centres_differ(ery, thr) != [2]:
        fail("u13-qa-tetroses: the text says erythrose and threose differ at C2 only, and RDKit disagrees")
    ask(q, "u13-qa-tetroses", "D-erythrose and D-threose differ only at C2. Pick how they are related.",
        [("dia", "Diastereomers, not mirror images", "One of two centres differs. Mirror images would differ at both."),
         ("enant", "Enantiomers, mirror images", "Both are D, so C3 is set the same way. A mirror image inverts every centre."),
         ("same", "The same sugar drawn twice", "C2 is set differently, so they cannot lie on top of each other.")],
        {"dia": "diastereomers", "enant": "enantiomers", "same": "same"}, relation(ery, thr), "dia",
        "Enantiomers differ at every stereocentre. These two share C3 and differ only at C2, so they are diastereomers.",
        prov("RDKit: canonical SMILES and mirror image compared", S253),
        both((ery, NAMES["ery"], "D-erythrose"), (thr, NAMES["thr"], "D-threose")), level=2, concepts=STEREO)


def quiz_b_held(q: str, a_man: str) -> None:
    """Two quiz B items held with u13-anomers and Stage A (owner question 10): alpha or beta, and D or L."""
    if alpha_beta(a_man) != "alpha":
        fail("u13-qb-man-anomer: rule A does not give alpha for alpha-D-mannopyranose")
    ask(q, "u13-qb-man-anomer", "Look at C1 and the CH₂OH in this D-mannose ring. Pick its name.",
        [("alpha", "Alpha anomer", "The C1 OH and the CH₂OH sit on opposite faces. In a D sugar that is alpha."),
         ("beta", "Beta anomer", "Beta puts the C1 OH on the CH₂OH face. Here they are on opposite faces."),
         ("none", "Neither, C1 is not a stereocentre", "C1 holds OH, the ring O, C2 and H. It is a stereocentre.")],
        {"alpha": "alpha", "beta": "beta", "none": None}, alpha_beta(a_man), "alpha",
        "Find C1, the carbon with two O atoms. In a D sugar, a C1 OH opposite the CH₂OH is alpha and one on the same face is beta.",
        prov("Rule A in 3-D, checked against the OPSIN name", S255, AB_CONV), big(a_man, "alpha-D-mannopyranose", "D-mannopyranose, one anomer"),
        level=2, concepts=STEREO + ACETAL, convention=AB_CONV)

    b_lglc = opsin_smiles("beta-L-glucopyranose")
    got = dl(open_ring(b_lglc))
    ask(q, "u13-qb-space-dl", "Open this ring to its chain and read the far stereocentre. Pick D or L.",
        [("l", "L, its far centre is S", "Opening changes only C1. C5 keeps its S label, the mirror of D-glyceraldehyde, so the sugar is L."),
         ("d", "D, like most sugars", "Most natural sugars are D, but this one's C5 is S. S at the far centre is L."),
         ("none", "Neither, the ring hides it", "The ring changes nothing at C5. D or L is read there in ring or chain.")],
        {"l": "L", "d": "D", "none": None}, got, "l",
        "Closing or opening the ring touches only the anomeric carbon. So D or L, read at C5, is the same for the ring and the chain.",
        prov("Rule O, then rule D on the chain", S253, DL_CONV), big(b_lglc, "beta-L-glucopyranose", "A glucopyranose ring"),
        level=2, concepts=STEREO, convention=DL_CONV)


def quiz_b() -> None:
    """Stage B: u13-hemiacetal, u13-mutarotation, u13-glycoside (and u13-anomers with a spaced Stage A item, once not HELD)."""
    q = QB
    rib = opsin_smiles("aldehydo-D-ribose")
    _, rsize = close(rib, 4)
    ask(q, "u13-qb-ribose-ring", "D-ribose's C4 OH closes onto C1. Pick the ring size.",
        [("five", "Five: C1 to C4 plus the O", "Count C1, C2, C3, C4 and the O that joins C4 to C1."),
         ("six", "Six, like glucose's ring", "Glucose closes with its C5 OH. Here the C4 OH closes, so the ring is one atom smaller."),
         ("four", "Four: C1 to C4 only", "The ring O counts as a ring atom too.")],
        {"five": 5, "six": 6, "four": 4}, rsize, "five",
        "Count from the C=O carbon to the carbon whose OH closes the ring, then add the O. C1 to C4 is four carbons, plus O makes five.",
        prov("Rule C on ribose with the C4 OH, ring size counted by RDKit", S255, RING_CONV),
        big(rib, "aldehydo-D-ribose", "D-ribose, open chain"), level=2, concepts=ACETAL)

    a_man = opsin_smiles("alpha-D-mannopyranose")
    if Q10 == "wedges":  # held with u13-anomers and Stage A: these two items test what those lessons teach
        quiz_b_held(q, a_man)

    man = sg("man")
    mpyr, _ = close(man, 5)
    et_flat = glycoside(mpyr, "CC")
    pick(q, "u13-qb-man-ethyl", "D-mannose meets ethanol and acid. Pick the glycoside it forms.",
         [o("gly", et_flat, "ethyl D-mannopyranoside", "The C1 OH, the hemiacetal OH, becomes OCH₂CH₃. C1 now holds two OR groups.", "OCH₂CH₃ on C1"),
          o("c6", opsin_smiles("6-O-ethyl-D-mannopyranose"), "6-O-ethyl-D-mannopyranose",
            "C6's OH is an ordinary alcohol. Acid and ethanol swap only the hemiacetal OH, the one on C1.", "OCH₂CH₃ on C6"),
          o("ring", mpyr, "D-mannopyranose", "This is the hemiacetal before ethanol reacts. C1 still has its OH.", "No change, OH on C1")],
         [et_flat], "gly",
         "Acid and an alcohol swap the hemiacetal OH on C1 for OR, as in Unit 7's acetal. Ethanol gives an ethyl glycoside.",
         prov("Rule G with ethanol at the anomeric O", S256, GLY_CONV), big(mpyr, "D-mannopyranose", "Mannose ring; CH₃CH₂OH, H⁺"),
         level=2, concepts=ACETAL, convention=GLY_CONV)

    b_gal0 = sg("b_gal")
    reformed = sorted(alpha_beta(s) for s in anomer_pair(close(open_ring(b_gal0), 5)[0]))
    ask(q, "u13-qb-gal-both", "Pure beta-D-galactopyranose sits in water. Pick what forms over time.",
        [("both", "Alpha and beta, as the ring opens and recloses", "The chain's flat C=O can close from either face, so alpha forms beside beta."),
         ("beta", "Only beta, the form it started as", "Opening makes C1 flat. Closing can set it either way, so alpha appears too."),
         ("chain", "Only the open chain, which stays open", "The chain closes again. Mutarotation is opening and closing, back and forth.")],
        {"both": ["alpha", "beta"], "beta": ["beta"], "chain": []}, reformed, "both",
        "The ring opens to the chain, and C1 becomes a flat C=O. Closing again can set C1 either way, so both anomers form.",
        prov("Rule O, then rule C at the C5 OH, then rule A on both rings", S255, MUTA_CONV),
        big(b_gal0, NAMES["b_gal"], "beta-D-galactopyranose"), level=2, concepts=ACETAL + STEREO, convention=MUTA_CONV)

    a_gal = sg("a_gal")
    gal = sg("gal")
    pick(q, "u13-qb-gal-open", "This galactose ring opens at C1. Pick the chain you get.",
         [o("gal", gal, NAMES["gal"], "Only the C1 to ring O bond breaks. C2 to C5 keep their settings, so it is D-galactose.", "D-galactose, open chain"),
          o("glc", sg("glc"), NAMES["glc"], "Glucose differs at C4. Opening the ring touches only C1.", "D-glucose, open chain"),
          o("l_gal", opsin_smiles("aldehydo-L-galactose"), "aldehydo-L-galactose", "L-galactose would need every centre inverted. Opening inverts none.", "L-galactose, open chain")],
         [open_ring(a_gal)], "gal",
         "Opening a hemiacetal ring undoes the ring closing. The C=O comes back at C1 and every other centre is kept.",
         prov("Rule O on alpha-D-galactopyranose", S255, MUTA_CONV), big(a_gal, NAMES["a_gal"], "alpha-D-galactopyranose"),
         level=2, concepts=ACETAL)

    me_man = opsin_smiles("methyl alpha-D-mannopyranoside")
    me_gal = opsin_smiles("methyl beta-D-galactopyranoside")
    if c1_group(me_man) != "acetal" or c1_group(me_gal) != "acetal":
        fail("u13-qb-mutarotates: a methyl glycoside option is not an acetal at C1")
    opts = [o("ring", a_man, "alpha-D-mannopyranose", "C1 still has its OH. The ring opens and closes again, so it mutarotates."),
            o("me_man", me_man, "methyl alpha-D-mannopyranoside", "C1 holds OCH₃. With no C1 OH it cannot open, so it cannot mutarotate."),
            o("me_gal", me_gal, "methyl beta-D-galactopyranoside", "This is an acetal at C1 too. It stays the anomer it was made as.")]
    opts = lettered("u13-qb-mutarotates", opts, "Ring")
    pick(q, "u13-qb-mutarotates", "Each ring sits in neutral water. Pick the one that mutarotates.", opts,
         [s for _, s, _, _, _ in opts if can_open(s)], "ring",
         "Mutarotation runs through the open chain, so the ring has to open. Only a hemiacetal, an OH on C1, can. A glycoside's acetal stays shut.",
         prov("whether C1 keeps an OH, by SMARTS on each option", S256, GLY_CONV + "; " + MUTA_CONV),
         big(sg("glc"), NAMES["glc"], "The open chain mutarotation needs"), level=2, concepts=ACETAL + STEREO, convention=GLY_CONV)

    fru = sg("fru")
    _, fsize = close(fru, 6)
    ask(q, "u13-qb-fru-six", "Fructose's C=O is at C2. Its C6 OH closes the ring. Pick the ring size.",
        [("six", "Six: C2 to C6 plus the O", "Count from the C=O carbon, C2: C2, C3, C4, C5, C6 and the O."),
         ("seven", "Seven: C1 to C6 plus the O", "C1 sits outside the ring as CH₂OH. Counting starts at the C=O carbon, C2."),
         ("five", "Five, as with the C5 OH", "The C5 OH gives five. The C6 OH reaches one carbon further.")],
        {"six": 6, "seven": 7, "five": 5}, fsize, "six",
        "Always count from the C=O carbon to the OH carbon, then add the O. C2 to C6 is five carbons, plus O makes six.",
        prov("Rule C on fructose with the C6 OH, ring size counted by RDKit", S255, RING_CONV),
        big(fru, NAMES["fru"], "D-fructose, open chain"), level=2, concepts=ACETAL + CARB)

    b_gal = sg("b_gal")
    ask(q, "u13-qb-gal-fix", "A student says the two galactose anomers are enantiomers. Pick the fix.",
        [("dia", "They differ only at C1: diastereomers", "C2 to C5 match. Mirror images would differ at all five centres."),
         ("right", "Right, alpha and beta are mirror images", "Both are D, so C5 is set the same way in each. They are not mirror images."),
         ("same", "They are one molecule drawn two ways", "The C1 OH points to a different face, so they are different molecules.")],
        {"dia": "diastereomers", "right": "enantiomers", "same": "same"}, relation(a_gal, b_gal), "dia",
        "Anomers differ at the anomeric carbon only. One centre out of five changes, so they are diastereomers.",
        prov("RDKit: canonical SMILES and mirror image compared", S255),
        both((a_gal, NAMES["a_gal"], "One anomer"), (b_gal, NAMES["b_gal"], "The other anomer")), level=2, concepts=STEREO)


def quiz_c() -> None:
    """Stage C: u13-reduction, u13-oxidation, with spaced Stage A and B items. u13-periodic is not built, so it is not asked."""
    q = QC
    man = sg("man")
    glc = sg("glc")
    mannitol = nabh4(man)
    pick(q, "u13-qc-man-red", "NaBH₄, then water, reduces D-mannose. Pick the product.",
         [o("ol", mannitol, "D-mannitol", "C1's CHO becomes CH₂OH. C2 to C5 stay as mannose had them."),
          o("acid", br2_water(man), "D-mannonic acid", "That is an oxidation, Br₂ water's product. NaBH₄ adds H."),
          o("glc", nabh4(glc), "D-glucitol", "Glucitol comes from glucose. Mannose's C2 is kept as it was.")],
         [mannitol], "ol",
         "NaBH₄ reduces the C=O to CH₂OH and touches no stereocentre. The alditol keeps mannose's centres, so it is D-mannitol.",
         prov("Rule R, NaBH4", S256, RED_CONV), big(man, NAMES["man"], "D-mannose; NaBH₄, then H₂O"), level=2, concepts=OX + CARB, convention=RED_CONV)

    a_man = opsin_smiles("alpha-D-mannopyranose")
    me_man = opsin_smiles("methyl beta-D-mannopyranoside")
    opts = [o("gly", me_man, "methyl beta-D-mannopyranoside", "C1 is an acetal. It stays shut in the basic test, so no CHO forms."),
            o("ring", a_man, "alpha-D-mannopyranose", "C1 is a hemiacetal. The ring opens and the CHO is oxidised."),
            o("chain", sg("gal"), NAMES["gal"], "The chain already has a free CHO, so it tests positive.")]
    opts = lettered("u13-qc-space-tollens", opts, "Sugar")
    pick(q, "u13-qc-space-tollens", "Benedict's reagent tests for a reducing sugar. Pick the one that tests negative.", opts,
         [s for _, s, _, _, _ in opts if not can_open(s)], "gly",
         "A sugar that can show a CHO reduces the reagent. A free chain or a hemiacetal ring can. A glycoside, an acetal at C1, cannot open, so it tests negative.",
         prov("whether each option can open, by SMARTS", S256, OXR_CONV + "; " + GLY_CONV),
         big(man, NAMES["man"], "D-mannose, open chain"), level=2, concepts=OX + ACETAL, convention=GLY_CONV)

    gal = sg("gal")
    galactonic = br2_water(gal)
    pick(q, "u13-qc-gal-br2", "Br₂ in water oxidises D-galactose. Pick the product.",
         [o("aldonic", galactonic, "D-galactonic acid", "Only the CHO becomes CO₂H. C6 stays CH₂OH."),
          o("aldaric", hno3(gal), "galactaric acid", "Both ends oxidised is warm HNO₃'s product. Br₂ water stops at the CHO."),
          o("ol", nabh4(gal), "galactitol", "That is the NaBH₄ product. Br₂ water oxidises.")],
         [galactonic], "aldonic",
         "Br₂ water is mild. It oxidises the CHO to CO₂H and leaves the CH₂OH end, so the product is an aldonic acid.",
         prov("Rule R, Br2 in water", S256, OXR_CONV), big(gal, NAMES["gal"], "D-galactose; Br₂, H₂O"), level=2, concepts=OX, convention=OXR_CONV)

    allo = opsin_smiles("aldehydo-D-allose")
    opts = [o("allo", allo, "aldehydo-D-allose", "Reduced, both ends are CH₂OH and the centres mirror each other. Allitol is meso."),
            o("glc", glc, NAMES["glc"], "Glucitol has no mirror plane. Its mirror image is a different molecule, so it is chiral."),
            o("man", man, NAMES["man"], "Mannitol has matching ends, but its centres do not mirror each other. It is chiral.")]
    opts = lettered("u13-qc-meso", opts, "Sugar")
    pick(q, "u13-qc-meso", "NaBH₄ reduces each aldose, a sugar with a CHO at C1. Pick the meso alditol.", opts,
         [s for _, s, _, _, _ in opts if is_meso(nabh4(s))], "allo",
         "Reduction makes both ends CH₂OH. The alditol is **meso** only if the centres then mirror each other top to bottom, so it is its own mirror image.",
         prov("Rule R on each option, then RDKit mirror image compared", S256, RED_CONV),
         big(gal, NAMES["gal"], "D-galactose, whose alditol is meso"), level=2, concepts=STEREO + OX, convention=RED_CONV)

    n_mannitol = len(stereo_atoms(mannitol))
    ask(q, "u13-qc-space-count", "Count the stereocentres in D-mannitol. Pick the number.",
        [("four", "Four, C2 to C5", "C2 to C5 each still hold four different groups. Reduction changed only C1."),
         ("three", "Three, one was lost", "No centre is lost. C1 becomes CH₂OH, which is not a stereocentre, but it was not one before either."),
         ("five", "Five, C1 joins them", "C1 is now CH₂OH, with two H. It is not a stereocentre.")],
        {"four": 4, "three": 3, "five": 5}, n_mannitol, "four",
        "The chain had four stereocentres, C2 to C5. NaBH₄ changes only C1, which becomes CH₂OH, so four remain.",
        prov("Rule R, then RDKit stereocentres", S256, RED_CONV), big(mannitol, "D-mannitol", "D-mannitol"), level=2, concepts=STEREO + OX)

    glucaric = hno3(glc)
    c6 = (c_ox_state(glc, chain(glc)[-1]), c_ox_state(glucaric, chain(glucaric)[-1]))
    ask(q, "u13-qc-c6-level", "Warm HNO₃ turns glucose's C6 into a CO₂H. Pick C6's oxidation levels.",
        [("m1p3", "From −1 to +3", "C6 starts as CH₂OH: one bond to O, two H, so −1. As CO₂H it has three bonds to O and no H, so +3."),
         ("p1p3", "From +1 to +3", "+1 is an aldehyde carbon, C1's start. C6 starts as an alcohol carbon."),
         ("m1p1", "From −1 to +1", "+1 would stop at an aldehyde. HNO₃ takes C6 all the way to the acid.")],
        {"m1p3": (-1, 3), "p1p3": (1, 3), "m1p1": (-1, 1)}, c6, "m1p3",
        "Count each bond to O as plus one and each H as minus one. CH₂OH is −1 and CO₂H is +3, a four-electron oxidation at C6.",
        prov("RDKit oxidation state at C6 before and after rule R", S256, OXR_CONV),
        both((glc, NAMES["glc"], "Before"), (glucaric, "D-glucaric acid", "After")), level=2, concepts=OX, convention=OXR_CONV)

    b_gal = sg("b_gal")
    galactitol = nabh4(open_ring(b_gal))
    pick(q, "u13-qc-ring-red", "NaBH₄, then water, meets this galactose ring. Pick the result.",
         [o("ol", galactitol, "galactitol", "The hemiacetal opens to the chain, and NaBH₄ reduces the chain's CHO. All of it ends as the alditol."),
          o("same", b_gal, NAMES["b_gal"], "The ring has no C=O, but it opens to a chain that does. It does not stay unchanged.", "No reaction"),
          o("acid", galactonic, "D-galactonic acid", "That is an oxidation. NaBH₄ adds H.")],
         [galactitol], "ol",
         "A hemiacetal ring is always in equilibrium with its chain. NaBH₄ uses up the chain, more ring opens, and the whole sample becomes galactitol.",
         prov("Rule O, then rule R", S256, RED_CONV), big(b_gal, NAMES["b_gal"], "beta-D-galactopyranose; NaBH₄"),
         level=2, concepts=OX + ACETAL, convention=RED_CONV)


def check_quizzes() -> None:
    """The quiz rules: sizes, every item at level 2 or 3, no brief on an MCQ, no lesson item replayed."""
    lesson_ids = {e.get("id") for n, pool in POOLS.items() if n not in QUIZ_SIZES for e in pool}
    for node, size in QUIZ_SIZES.items():
        pool = POOLS.get(node, [])
        if len(pool) != size:
            fail(f"{node}: {len(pool)} items, the quiz size is {size}")
        for e in pool:
            beat = e.get("item", {}).get("beat", {})
            if e.get("item", {}).get("kind") != "mcq":
                fail(f"{e.get('id')}: a quiz item that is not an MCQ")
            if min(beat.get("levels", [0])) < 2:
                fail(f"{e.get('id')}: a quiz item below level 2")
            if "brief" in beat:
                fail(f"{e.get('id')}: a quiz MCQ with a hint")
            if e.get("id") in lesson_ids:
                fail(f"{e.get('id')}: a lesson item replayed in a quiz")


# ---------------------------------------------------------------------------
# The unit exam (u13-check): Stages B and C, graded items only
# ---------------------------------------------------------------------------

EXAM: dict[str, list[str]] = {
    "u13-hemiacetal": ["u13-hc-ringsize", "u13-hc-group", "u13-hc-ketose"],
    "u13-anomers": ["u13-an-name", "u13-an-related", "u13-an-galacto"],
    "u13-mutarotation": ["u13-mu-same", "u13-mu-mix", "u13-mu-fructose"],
    "u13-glycoside": ["u13-gl-group", "u13-gl-open", "u13-gl-locked"],
    "u13-reduction": ["u13-rd-what", "u13-rd-glycoside", "u13-rd-meso"],
    "u13-oxidation": ["u13-ox-hno3", "u13-ox-negative", "u13-ox-ladder"],
}


def check_exam() -> None:
    for node, ids in EXAM.items():
        if node in HELD:
            continue
        have = {e.get("id"): e for e in POOLS.get(node, [])}
        for i in ids:
            e = have.get(i)
            if e is None:
                fail(f"exam: {i} is not in {node}")
            elif e["item"]["beat"]["levels"] == [0]:
                fail(f"exam: {i} is a first-meeting item and cannot fail")


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

def build() -> None:
    check_d_is_r()
    check_anomer_names()
    # The plan's three sections in order, each closed by its quiz (1 Dec 2026).
    # u13-fischer, quiz A and u13-anomers wait on owner question 10 (HELD, see the docstring).
    if "u13-fischer" not in HELD:
        node_fischer()
        quiz_a()
    node_hemiacetal()
    if "u13-anomers" not in HELD:
        node_anomers()
    node_mutarotation()
    node_glycoside()
    quiz_b()
    node_reduction()
    node_oxidation()
    quiz_c()
    check_quizzes()
    check_exam()
    check_names()
    for node, entries in POOLS.items():
        if not 6 <= len(entries) <= 9:
            fail(f"{node}: {len(entries)} items, outside 6 to 9")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 13 (carbohydrates) problem pools, a DRAFT.
 * GENERATED by scripts/u13_pools.py. Do not edit by hand: edit the specs in
 * the script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (chain numbering,
 * RDKit stereocentres and CIP labels, D or L rebuilt as glyceraldehyde, ring
 * closure and opening as graph edits, alpha or beta from a 3-D embedding,
 * glycoside, NaBH4, Br2 water and HNO3 as graph edits, meso by mirror image,
 * every name read back by OPSIN), and the script refuses to write this file
 * when an authored key disagrees with what it derived. Every rule a student
 * reads carries its OpenStax ch. 25 section in the entry's provenance.
 *
 * Sugars are drawn as skeletal structures with wedges. No Fischer or Haworth
 * drawing. u13-fischer, u13-anomers and u13-quiz-a are not written here: the
 * plan holds them for owner question 10, which has no proposal.
 *
 * U13_POOLS holds the lesson pools and the section quizzes
 * (u13-quiz-b and -c, map nodes with role "quiz", each played as one run).
 * U13_EXAM_SOURCES lists the unit exam's items (Stages B and C), read by
 * beats/practice/pools.ts.
 */
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import { buildMatchBoard } from "../../beats/match/spec";
import type { MatchBeat } from "../../beats/types";
import type { PoolEntry, UnitPools } from "../u1/types";

/** One match board as a pool entry, built at level 1 (no decoys) by the shipped adapter (as content/u5/pools.ts). */
function match(spec: { readonly beat: MatchBeat; readonly explanation: string; readonly provenance: string }): PoolEntry {
  return {
    id: spec.beat.id,
    item: { kind: "match", board: buildMatchBoard(spec.beat, 1) },
    explanation: spec.explanation,
    provenance: spec.provenance,
    placeholder: true,
  };
}
'''


def ts(value) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2)


def emit() -> str:
    out = [HEADER, "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */", "export const U13_POOLS: UnitPools = {"]
    for node in POOLS:
        out.append(f"  {json.dumps(node)}: [")
        for e in POOLS[node]:
            if e.get("__match__"):
                spec = {k: v for k, v in e.items() if k != "__match__"}
                out.append("    match(" + ts(spec).replace("\n", "\n    ") + "),")
            else:
                out.append("    " + ts(e).replace("\n", "\n    ") + ",")
        out.append("  ],")
    out.append("};\n")
    out.append("/** The unit exam (u13-check): one list per Stage B and C lesson, interleaved by beats/practice/pools.ts. */")
    out.append("export const U13_EXAM_SOURCES: readonly (readonly string[])[] = " + ts([ids for node, ids in EXAM.items() if node not in HELD]) + ";\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U13_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U13_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def main() -> int:
    global COLLECT
    check = "--check" in sys.argv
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
    if check:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == text
        print("up to date" if same else f"STALE: {OUT.relative_to(REPO)} differs from the script")
        return 0 if same else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    total = 0
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
        total += len(entries)
    print(f"total: {total}")
    print("answer slot spread: " + ", ".join(f"{s}: {CORRECT_INDEX.count(s)}" for s in range(4)))
    print("entries resting on a cited rule:")
    for k, v in CONVENTIONS.items():
        print(f"  {k}: {v}")
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
