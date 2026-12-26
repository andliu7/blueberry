"""
Unit 10 (amines and diazonium chemistry) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u10_pools.py
Writes:  src/game/content/u10/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u9_pools.py: the figure, naming, entry and emit basics are
copied from it unchanged. Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the hundred answers. Each is a reaction
SMARTS or a graph edit run by RDKit; the script never types a product.

L. Lone pair class (basicity): an N bonded to a C=O carbon is an amide N, an
   N bonded to an aromatic ring is an aryl N, an aromatic N carrying an H is a
   pyrrole N (lone pair in the sextet), anything else is a localised alkyl N.
   The order alkyl > aryl > amide is the course outline's (a convention).
R. Reductive amination: C=O of an aldehyde or ketone plus an N-H: the O is
   dropped and the carbonyl carbon bonds to N.
D. Reductions: an amide C=O loses its O (C-N kept); a C#N goes to CH2-NH2;
   an aryl NO2 loses both O and becomes NH2.
S. Alkylation at N: an N-H plus a primary C-Br makes N-C. Repeating it until
   N has no H and then once more gives the quaternary salt (over alkylation).
   Azide and cyanide displace the same C-Br. Phthalimide N is alkylated, then
   both C(=O)-N bonds are cut to free R-NH2.
H. Hofmann rearrangement: R-C(=O)NH2 loses the carbonyl carbon and R bonds to
   N. Curtius: R-C(=O)Cl to R-C(=O)N3 to R-N=C=O (N2 out) to R-NH2 (CO2 out).
E. Eliminations: exhaustive methylation then a beta C-H and the C-N+ bond go
   to C=C (every candidate alkene is enumerated; the less substituted one is
   picked by the Hofmann convention). Cope: a tertiary amine's N-oxide, then
   the same edit with R2N-OH leaving.
Z. Diazonium: Ar-NH2 to Ar-N2+, then N2 is replaced by the group the reagent
   table names (a convention), or the terminal N bonds to the ortho/para C of
   an activated ring (azo coupling). Ortho and para are ring positions counted
   by RDKit from the substituent's carbon.
B. Byproducts are keyed by RDKit atom and charge balance: only one candidate
   balances.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing.

What is a CONVENTION, flagged in each entry's provenance and printed by the
run: the basicity order, the Sandmeyer reagent table, which ring positions
win (para before ortho), that only a primary aryl amine gives a usable
diazonium salt, that the azo electrophile needs a strongly activated ring,
SN2 wanting a primary halide, the Hofmann (less substituted) alkene, that
NaBH3CN reduces the iminium and not the C=O, that the Hofmann rearrangement
needs C(=O)NH2, and that H2O2 oxidises only a tertiary amine to the N-oxide.
No mechanism (arrows, the migration step, syn geometry of the Cope) is
asserted here; the owner report lists what was left out.

CHECK SOURCE, never adapted: OpenStax Organic Chemistry (CC BY-NC-SA 4.0)
chapters 20, 21 and 24 are NAMED as the check for each entry. They were not
read in this drafting run: the check is owed, and the owner report says so.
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

from formula_text import pretty
from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdCIPLabeler, rdDepictor
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

import option_cards as oc  # drawings for small-molecule and two-molecule answer cards

RDLogger.DisableLog("rdApp.*")
rdDepictor.SetPreferCoordGen(True)

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u10" / "pools.ts"

SCRIPT = "scripts/u10_pools.py"


def os16(section: str) -> str:
    return f"OpenStax Organic Chemistry {section} (CC BY-NC-SA) is the named check, not yet read against this draft"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u10_opsin_"))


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
        # a true NH2 only: neutral, two H, single bond. A diazonium N≡N⁺ or an azide
        # N=N⁺=N⁻ also ends in a one-neighbour N, and must be drawn atom by atom with its charges.
        nh2 = [n.GetIdx() for n in a.GetNeighbors()
               if n.GetSymbol() == "N" and n.GetDegree() == 1 and n.GetFormalCharge() == 0
               and n.GetTotalNumHs() == 2
               and m.GetBondBetweenAtoms(a.GetIdx(), n.GetIdx()).GetBondType() == Chem.BondType.SINGLE]
        if (a.GetSymbol() == "N" and a.GetDegree() == 2 and a.GetFormalCharge() == 0 and len(nh2) == 1
                and not a.IsInRing()):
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
    if not id.startswith("u10-"):
        fail(f"{id}: ids start u10-")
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
        "problemId": "u10-pool-" + id,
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
# Graph-edit basics, copied unchanged from scripts/u7_pools.py
# ---------------------------------------------------------------------------

from rdkit.Chem import rdPartialCharges  # noqa: E402
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers  # noqa: E402
from rdkit.Chem.MolStandardize import rdMolStandardize  # noqa: E402

SINGLE, DOUBLE = Chem.BondType.SINGLE, Chem.BondType.DOUBLE
# An aldehyde or ketone C=O: the carbon has only C or H neighbours besides its O.
KETO = Chem.MolFromSmarts("[CX3;!$(C-[!#6;!#1]);!$(C=[!#8])]=[OX1]")


def cdeg(m: Chem.Mol, i: int) -> int:
    """Carbon neighbours of atom i: 0 methyl, 1 primary, 2 secondary, 3 tertiary."""
    return sum(1 for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C")


def match_one(smi: str, smarts: str) -> tuple[int, ...]:
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts(smarts))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} matches for {smarts}")
    return hits[0]


def co_sites(smi: str) -> list[tuple[int, int]]:
    return [tuple(h) for h in mol(smi).GetSubstructMatches(KETO)]


def the_co(smi: str) -> tuple[int, int]:
    sites = co_sites(smi)
    if len(sites) != 1:
        raise ValueError(f"{smi}: {len(sites)} aldehyde or ketone C=O groups")
    return sites[0]


def frags(rw: Chem.RWMol) -> list[str]:
    m = rw.GetMol()
    m.UpdatePropertyCache(strict=False)
    Chem.SanitizeMol(m)
    return sorted(Chem.MolToSmiles(f) for f in Chem.GetMolFrags(m, asMols=True))


def one(rw: Chem.RWMol) -> str:
    got = frags(rw)
    if len(got) != 1:
        raise ValueError(f"expected one product, got {got}")
    return got[0]


def merge(smi: str, nu: str) -> tuple[Chem.RWMol, list[int], list[int]]:
    """Substrate then nucleophile in one editable molecule: (rw, the atoms that held [*], the [*] atoms)."""
    rw = Chem.RWMol(Chem.CombineMols(mol(smi), mol(nu)))
    dummies = [a.GetIdx() for a in rw.GetAtoms() if a.GetAtomicNum() == 0]
    heads = [rw.GetAtomWithIdx(d).GetNeighbors()[0].GetIdx() for d in dummies]
    return rw, heads, dummies


def drop(rw: Chem.RWMol, idxs: list[int]) -> None:
    for i in sorted(set(idxs), reverse=True):
        rw.RemoveAtom(i)


def as_nu(smi: str, smarts: str) -> str:
    """The same molecule with [*] on the one atom matching `smarts` (it gives up an H to bond)."""
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts(smarts))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} matches for {smarts}")
    rw = Chem.RWMol(mol(smi))
    d = rw.AddAtom(Chem.Atom(0))
    rw.AddBond(hits[0][0], d, SINGLE)
    return one(rw)


# -- Rule A: addition

def add(smi: str, nu: str, site: tuple[int, int] | None = None, alkoxide: bool = False) -> str:
    c, o = site or the_co(smi)
    rw, heads, dummies = merge(smi, nu)
    rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    rw.AddBond(c, heads[0], SINGLE)
    if alkoxide:
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
    drop(rw, dummies)
    return one(rw)


def grignard(smi: str, r: str) -> str:
    return add(smi, "[*]" + r)


def carbonate(r: str) -> str:
    """R-MgBr on CO2, then workup: rule A on one C=O of O=C=O."""
    return add("O=C=O", "[*]" + r, site=(1, 0))


def reduce_co(smi: str) -> str:
    """Rule R: every aldehyde or ketone C=O to CH-OH (NaBH4, LiAlH4, MPV)."""
    rw = Chem.RWMol(mol(smi))
    for c, o in co_sites(smi):
        rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    return one(rw)

def keto_form(smi: str) -> str:
    return Chem.MolToSmiles(rdMolStandardize.TautomerEnumerator().Canonicalize(mol(smi)))

def c_ox_state(smi: str, c: int) -> int:
    """Oxidation state of one carbon: +1 per bond order to O, -1 per H."""
    a = mol(smi).GetAtomWithIdx(c)
    up = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds() if b.GetOtherAtom(a).GetSymbol() == "O")
    return up - a.GetTotalNumHs()


def head_ox(smi: str) -> int:
    """The highest carbon oxidation state in the molecule (one-carbon ladders)."""
    m = mol(smi)
    return max(c_ox_state(smi, a.GetIdx()) for a in m.GetAtoms() if a.GetSymbol() == "C")


def ox_c1(smi: str) -> int:
    """Oxidation state of C1, the carbon that carries the functional group, or the end carbon."""
    m = mol(smi)
    cs = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and any(n.GetSymbol() == "O" for n in a.GetNeighbors())]
    if cs:
        return max(c_ox_state(smi, c) for c in cs)
    return c_ox_state(smi, 0)


def atoms_of(smis: list[str]) -> dict[str, int]:
    count: dict[str, int] = {}
    for s in smis:
        m = Chem.AddHs(mol(s))
        for a in m.GetAtoms():
            count[a.GetSymbol()] = count.get(a.GetSymbol(), 0) + 1
        count["charge"] = count.get("charge", 0) + Chem.GetFormalCharge(m)
    return {k: v for k, v in count.items() if v}


def balances(left: list[str], right: list[str]) -> bool:
    return atoms_of(left) == atoms_of(right)


def byproduct(left: list[str], main: list[str], candidates: dict[str, str]) -> str | None:
    """The one candidate that balances left against main plus it."""
    hits = [k for k, s in candidates.items() if balances(left, main + [s])]
    return hits[0] if len(hits) == 1 else None


def centres(smi: str) -> int:
    return len(Chem.FindMolChiralCenters(mol(smi), includeUnassigned=True, useLegacyImplementation=False))


def outcome(product: str, *reactants: str) -> tuple[str, int]:
    """(racemic or single, stereocentres in the product). Achiral reactants can only give a racemate."""
    chiral_in = any(centres(r) for r in reactants)
    return ("single" if chiral_in else "racemic", centres(product))


def ring_size_new(before: str, after: str) -> int | None:
    """Size of the one ring the product has that the reactant did not."""
    a = sorted(len(r) for r in Chem.GetSymmSSSR(mol(after)))
    b = sorted(len(r) for r in Chem.GetSymmSSSR(mol(before)))
    extra = list(a)
    for r in b:
        if r in extra:
            extra.remove(r)
    return extra[0] if len(extra) == 1 else None


# ---------------------------------------------------------------------------
# Entry helpers
# ---------------------------------------------------------------------------

def flat(smi: str) -> str:
    m = mol(smi)
    Chem.RemoveStereochemistry(m)
    return Chem.MolToSmiles(m)


def key_flat(options: dict[str, str], wanted: list[str]) -> str | None:
    want = {flat(s) for s in wanted}
    hits = [o for o, smi in options.items() if flat(smi) in want]
    return hits[0] if len(hits) == 1 else None


def no_rxn(smi: str, got: list[str]) -> list[str]:
    """A reaction that derives nothing leaves the starting material: the 'no reaction' tile is the start drawn again."""
    return got if got else [canon(smi)]


def guard_caption(id: str, visual: dict, right_text: str) -> None:
    caps = [visual.get("name")] if visual.get("kind") == "structure" else [visual["a"].get("name"), visual["b"].get("name")]
    for cap in caps:
        if cap and right_text.lower() in cap.lower():
            fail(f"{id}: caption '{cap}' names the answer")


def pick(node: str, id: str, prompt: str, opts: list[tuple[str, str, str, str, str]], derived: list[str] | None,
         correct: str, explanation: str, provenance: str, visual: dict, flat_key: bool = False, **kw) -> None:
    """
    An MCQ whose options are all drawn. opts: (option id, SMILES, OPSIN name,
    option text, why), right answer first. The key is the one option whose
    structure is in the derived product set.
    """
    smis = {o: s for o, s, _, _, _ in opts}
    if derived is None:
        key = None
    else:
        key = key_flat(smis, derived) if flat_key else key_in(smis, derived)
    tiles = {o: named(canon(s), n) for o, s, n, _, _ in opts}
    guard_caption(id, visual, [t for o, _, _, t, _ in opts if o == correct][0])
    mcq(node, id, prompt, [(o, t, w) for o, _, _, t, w in opts], key, correct, explanation, provenance, visual,
        tiles=tiles, **kw)


def ask(node: str, id: str, prompt: str, opts: list[tuple[str, str, str]], values: dict[str, object], derived: object,
        correct: str, explanation: str, provenance: str, visual: dict, **kw) -> None:
    """A text MCQ. values: option id -> the value that option claims; the key is the option equal to `derived`."""
    hits = [o for o, v in values.items() if v == derived]
    key = hits[0] if len(hits) == 1 else None
    guard_caption(id, visual, [t for o, t, _ in opts if o == correct][0])
    mcq(node, id, prompt, opts, key, correct, explanation, provenance, visual, **kw)


def lead(smi: str, name: str, caption: str) -> dict:
    return structure(canon(smi), name, caption)



# ---------------------------------------------------------------------------
# Unit 10 graph edits (the MODEL in the header). Nothing below types a product.
# ---------------------------------------------------------------------------

def o(id: str, smi: str, name: str, why: str, text: str | None = None) -> tuple[str, str, str, str, str]:
    """One drawn option, as in scripts/u8_pools.py. The text defaults to the name with a capital first letter."""
    if text is None:
        text = name if not name[0].isalpha() or name[:2] in ("N,", "N-") else name[0].upper() + name[1:]
    return (id, smi, name, text, why)



CH_AMINE = "ch. 24"
CH_ACYL = "ch. 21"
CH_NITRILE = "ch. 20"

AMINE = ("amines",)
DIAZO = ("diazonium_chemistry",)
SYN = ("multistep_synthesis",)
EAS = ("eas_directing_effects",)
PKA = ("pka_keq_viability",)
RES = ("resonance_delocalisation",)
EWG = ("ewg_edg_rubric",)
PROT = ("protecting_group_strategy",)
OX = ("oxidation_state_ladder",)

BASIC_CONV = ("basicity order alkyl amine > aryl amine > amide, set by where the N lone pair is delocalised "
              "(the course outline's order)")
SAND_CONV = ("the diazonium reagent table: CuCl gives Cl, CuBr Br, CuCN CN, KI I, HBF4 with heat F, "
             "water with heat OH, H3PO2 H")
DIAZO_CONV = "only a primary aryl amine gives a diazonium salt that lasts long enough to use"
OP_CONV = ("NH2, NHAc, OH and NMe2 direct ortho and para; Br2 on aniline takes every ortho and para C-H; "
           "NHAc and the azo electrophile go para first, ortho when para is taken")
AZO_CONV = "the diazonium ion is a weak electrophile and couples only with a strongly activated ring (OH or NR2 on it)"
OVERALK_CONV = "the product amine is still a nucleophile, so it keeps reacting with the alkyl halide"
SN2_CONV = "SN2 by azide, cyanide or phthalimide wants a primary (or methyl) halide"
HOFE_CONV = "Hofmann elimination of a quaternary ammonium hydroxide gives the less substituted alkene"
CNBH3_CONV = "NaBH3CN reduces the iminium faster than the aldehyde or ketone it came from"
HOFR_CONV = "the Hofmann rearrangement needs a primary amide, C(=O)NH2"
COPE_CONV = "H2O2 oxidises a tertiary amine to its N-oxide; primary and secondary amines are not taken this way"
NITRO_CONV = "Fe or Sn with HCl, or H2 over Pd, reduce an aryl NO2 and leave the ring and a CO2H alone"
LIAL_CONV = "LiAlH4 removes an amide's O and keeps its C-N bond (an ester loses its OR instead)"
RING_CONV = ("a free N lone pair activates the ring most, sharing it with a C=O moderates it, and NO2 "
             "deactivates (the Unit 3 rubric)")
GROUP_CONV = "NO2 is a deactivating meta director and NH2 an activating ortho/para director (the Unit 3 rubric)"
EAS_CONV = ("NO2 directs meta; Br, NHAc and NH2 direct ortho and para, the para product taken as the major one; "
            "Br2 on free aniline takes every ortho and para C-H (the Unit 3 rubric)")
WARM_CONV = "an aryl diazonium salt is kept at 0 to 5 °C; warmer, in water, it loses N2 and water gives the phenol"
NITROSO_CONV = "a secondary amine with NaNO2 and HCl stops at the N-nitrosamine, R2N-N=O: it has no second N-H to lose"
ACYL_CONV = "an amine turns an acyl chloride into an amide (the Unit 8 rule)"


def products(smarts: str, *reactants: str) -> list[str]:
    """Every distinct sanitised first product of one reaction SMARTS, canonical."""
    rxn = AllChem.ReactionFromSmarts(smarts)
    out: set[str] = set()
    for prods in rxn.RunReactants(tuple(mol(r) for r in reactants)):
        p = Chem.Mol(prods[0])
        try:
            p.UpdatePropertyCache(strict=False)
            Chem.SanitizeMol(p)
        except Exception:
            continue
        out.add(Chem.MolToSmiles(p))
    return sorted(out)


def only(got: list[str], what: str) -> str | None:
    if len(got) != 1:
        fail(f"{what}: expected one product, got {got}")
        return None
    return got[0]


def first(got: list[str]) -> str:
    return got[0] if got else "C"


# -- Rule L: where the N lone pair goes

def n_class(smi: str, i: int) -> str:
    m = mol(smi)
    a = m.GetAtomWithIdx(i)
    if a.GetIsAromatic():
        return "pyrrole" if a.GetTotalNumHs() > 0 or a.GetDegree() == 3 else "pyridine"
    for n in a.GetNeighbors():
        if n.GetSymbol() == "C" and any(b.GetBondType() == DOUBLE and b.GetOtherAtom(n).GetSymbol() == "O" for b in n.GetBonds()):
            return "amide"
    if any(n.GetIsAromatic() for n in a.GetNeighbors()):
        return "aryl"
    return "alkyl"


def the_n(smi: str) -> int:
    ns = [a.GetIdx() for a in mol(smi).GetAtoms() if a.GetSymbol() == "N"]
    if len(ns) != 1:
        raise ValueError(f"{smi}: {len(ns)} N atoms")
    return ns[0]


BASIC_RANK = {"alkyl": 0, "aryl": 1, "amide": 2}


def basic_rank(smi: str) -> int:
    return BASIC_RANK[n_class(smi, the_n(smi))]


def n_carbons(smi: str) -> int:
    """C neighbours of the one N: 1 primary, 2 secondary, 3 tertiary, 4 quaternary."""
    return cdeg(mol(smi), the_n(smi))


def carbons(smi: str) -> int:
    return sum(1 for a in mol(smi).GetAtoms() if a.GetSymbol() == "C")


def n_ox(smi: str) -> int:
    """Oxidation state of the one N: its charge, plus one per bond order to O, minus one per bond to C or H."""
    m = mol(smi)
    a = m.GetAtomWithIdx(the_n(smi))
    up = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds() if b.GetOtherAtom(a).GetSymbol() == "O")
    down = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds() if b.GetOtherAtom(a).GetSymbol() == "C")
    return a.GetFormalCharge() + up - down - a.GetTotalNumHs()


# -- Rule R: reductive amination

RED_AM = "[CX3;!$(C-[!#6;!#1]):1]=[OX1].[NX3;!H0;!$(N-C=O);+0:2]>>[C:1]-[N:2]"


def red_am(carbonyl: str, amine: str) -> str | None:
    got = products(RED_AM, carbonyl, amine)
    return got[0] if len(got) == 1 else None


def imine(carbonyl: str, amine: str) -> str | None:
    return only(products("[CX3;!$(C-[!#6;!#1]):1]=[OX1].[NX3;H2:2]>>[C:1]=[N:2]", carbonyl, amine), "imine")


# -- Rule D: reductions

AMIDE = "[CX3](=[OX1])[NX3]"
AMIDE_RED = "[CX3:1](=[OX1])[NX3:2]>>[C:1][N:2]"
NITRILE_RED = "[C:1]#[N:2]>>[C:1][N:2]"
NITRO_RED = "[c:1][N+:2](=O)[O-]>>[c:1][NH2+0:2]"
CYANIDE = "[CH2:1][Br,I]>>[C:1]C#N"


def repeat(smarts: str, smi: str, until: str) -> str:
    """Run one SMARTS again and again until `until` no longer matches (every site of a group reduced)."""
    out = smi
    while mol(out).HasSubstructMatch(Chem.MolFromSmarts(until)):
        got = products(smarts, out)
        if not got:
            fail(f"{smarts} stalls on {out}")
            return out
        out = got[0]
    return out


def amide_red(smi: str) -> str:
    return repeat(AMIDE_RED, smi, AMIDE)


def nitrile_red(smi: str) -> str:
    return repeat(NITRILE_RED, smi, "C#N")


def nitro_red(smi: str) -> str:
    return repeat(NITRO_RED, smi, "[N+](=O)[O-]")


def cyanide(smi: str) -> str | None:
    return only(products(CYANIDE, smi), f"cyanide on {smi}")


# -- Rule S: alkylation at N

def alkylate_n(amine: str, halide: str) -> str | None:
    """One N-C bond: an N with an H gains R; an N with no H but a lone pair becomes the quaternary salt."""
    got = products("[NX3;!H0;!$(N-C=O);!$(N-a);+0:1].[CX4:2][Br,I]>>[N:1][C:2]", amine, halide)
    if not got:
        got = products("[NX3;H0;!$(N-C=O);!$(N-a);+0:1].[CX4:2][Br,I]>>[N+:1][C:2]", amine, halide)
    return got[0] if len(got) == 1 else None


def exhaust(amine: str, halide: str) -> list[str]:
    """The run of products, one N-C bond at a time, until N has no lone pair left."""
    out = []
    cur = amine
    while True:
        nxt = alkylate_n(cur, halide)
        if nxt is None:
            return out
        out.append(nxt)
        cur = nxt


AZIDE = "[CX4:1][Br,I]>>[C:1]N=[N+]=[N-]"
AZIDE_RED = "[C:1][N:2]=[N+]=[N-]>>[C:1][NH2:2]"


def azide(smi: str) -> str | None:
    return only(products(AZIDE, smi), f"azide on {smi}")


def azide_red(smi: str) -> str | None:
    return only(products(AZIDE_RED, smi), f"azide reduction of {smi}")


PHTHALIMIDE = "O=C1NC(=O)c2ccccc21"
GABRIEL_ALK = "[NX3;H1:1]1C(=O)c2ccccc2C1=O.[CX4:2][Br,I]>>[N:1]1([C:2])C(=O)c2ccccc2C1=O"
GABRIEL_CUT = "[C:2][N:1]1C(=O)c2ccccc2C1=O>>[C:2][NH2:1]"


def gabriel(halide: str) -> tuple[str | None, str | None]:
    n_alk = only(products(GABRIEL_ALK, PHTHALIMIDE, halide), f"phthalimide on {halide}")
    if n_alk is None:
        return None, None
    return n_alk, only(products(GABRIEL_CUT, n_alk), f"hydrazinolysis of {n_alk}")


def halide_class(halide: str) -> str:
    m = mol(halide)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[#6][Cl,Br,I]"))
    if len(hits) != 1:
        raise ValueError(f"{halide}: {len(hits)} C-X")
    c = m.GetAtomWithIdx(hits[0][0])
    if c.GetIsAromatic():
        return "aryl"
    return {0: "methyl", 1: "primary", 2: "secondary", 3: "tertiary"}[cdeg(m, c.GetIdx())]


def sn2_ok(halide: str) -> bool:
    return halide_class(halide) in ("methyl", "primary")


# -- Rule H: rearrangements that lose the carbonyl carbon

HOF_R = "[#6:1][CX3](=[OX1])[NX3H2:2]>>[#6:1][N:2]"
ACYL_AZIDE = "[#6:1][CX3:2](=[OX1:3])Cl>>[#6:1][C:2](=[O:3])N=[N+]=[N-]"
ISOCYANATE = "[#6:1][CX3:2](=[OX1:3])[N:4]=[N+]=[N-]>>[#6:1][N:4]=[C:2]=[O:3]"
ISO_WATER = "[#6:1][N:2]=C=O>>[#6:1][NH2:2]"


def hofmann_r(smi: str) -> str | None:
    got = products(HOF_R, smi)
    return got[0] if len(got) == 1 else None


def curtius(acid_chloride: str) -> tuple[str | None, str | None, str | None]:
    a = only(products(ACYL_AZIDE, acid_chloride), f"acyl azide from {acid_chloride}")
    i = only(products(ISOCYANATE, a), f"isocyanate from {a}") if a else None
    n = only(products(ISO_WATER, i), f"amine from {i}") if i else None
    return a, i, n


# -- Rule E: eliminations at N

METHYL_I = "CI"


def quaternary(amine: str) -> tuple[str | None, int]:
    """Exhaustive methylation: the quaternary salt and how many CH3I it took."""
    run = exhaust(amine, METHYL_I)
    return (run[-1] if run else None), len(run)


HOF_E = "[C;!H0:1][C:2][N+:3]([CH3])([CH3])[CH3]>>[C:1]=[C:2]"
COPE_OX = "[NX3;H0;+0;!$(N-C=O);!$(N-a):1]>>[N+:1][O-]"
COPE_E = "[C;!H0:1][C:2][N+:3][O-]>>[C:1]=[C:2]"


def alkene_subst(smi: str) -> int:
    """Heavy-atom substituents on the C=C carbons, the count Zaitsev and Hofmann compare."""
    m = mol(smi)
    hit = m.GetSubstructMatch(Chem.MolFromSmarts("C=C"))
    return sum(m.GetAtomWithIdx(i).GetDegree() - 1 for i in hit)


def hofmann_e(salt: str) -> list[str]:
    return products(HOF_E, salt)


def least_subst(alkenes: list[str]) -> str | None:
    if not alkenes:
        return None
    low = min(alkene_subst(a) for a in alkenes)
    best = [a for a in alkenes if alkene_subst(a) == low]
    return best[0] if len(best) == 1 else None


def n_oxide(amine: str) -> str | None:
    got = products(COPE_OX, amine)
    return got[0] if len(got) == 1 else None


def cope(oxide: str) -> list[str]:
    return products(COPE_E, oxide)


# -- Rule Z: diazonium chemistry

DIAZOTISE = "[c:1][NH2:2]>>[c:1][N+:2]#N"
SAND = {
    "CuCl": "Cl",
    "CuBr": "Br",
    "CuCN": "C#N",
    "KI": "I",
    "HBF4, heat": "F",
    "H2O, heat": "O",
    "H3PO2": None,
}


def diazotise(smi: str) -> str | None:
    got = products(DIAZOTISE, smi)
    return got[0] if len(got) == 1 else None


def replace_n2(diazo: str, reagent: str) -> str | None:
    group = SAND[reagent]
    smarts = f"[c:1][N+]#N>>[c:1]{group}" if group else "[c:1][N+]#N>>[cH:1]"
    return only(products(smarts, diazo), f"{reagent} on {diazo}")


def ring_positions(smi: str, ipso: int) -> dict[str, list[int]]:
    """The benzene ring's other carbons, ortho, meta and para to `ipso`, counted round the ring."""
    m = mol(smi)
    rings = [r for r in m.GetRingInfo().AtomRings() if ipso in r and len(r) == 6]
    if len(rings) != 1:
        raise ValueError(f"{smi}: atom {ipso} is not on one six-membered ring")
    ring = list(rings[0])
    k = ring.index(ipso)

    def at(d: int) -> int:
        return ring[(k + d) % 6]

    return {"ortho": [at(1), at(5)], "meta": [at(2), at(4)], "para": [at(3)]}


DONOR = "[c;$(c-[OX2H1]),$(c-[NX3;+0])]"


def donor_ipso(smi: str) -> int:
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts(DONOR))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} donor ring carbons")
    return hits[0][0]


def with_h(smi: str, idxs: list[int]) -> list[int]:
    m = mol(smi)
    return [i for i in idxs if m.GetAtomWithIdx(i).GetTotalNumHs() > 0]


def put_on(smi: str, sites: list[int], symbol: str) -> str:
    """Replace one H on each listed ring carbon with one atom (Br, Cl)."""
    rw = Chem.RWMol(mol(smi))
    for i in sites:
        j = rw.AddAtom(Chem.Atom(symbol))
        rw.AddBond(i, j, SINGLE)
    return one(rw)


def brominate_op(smi: str, mode: str) -> str:
    """mode 'all': every ortho and para C-H; mode 'para': the para C-H (convention OP_CONV)."""
    pos = ring_positions(smi, donor_ipso(smi))
    if mode == "all":
        return put_on(smi, with_h(smi, pos["ortho"] + pos["para"]), "Br")
    return put_on(smi, with_h(smi, pos["para"]), "Br")


EAS_GROUP = {"Br": "Br", "NO2": "[N+](=O)[O-]"}
META_DIRECTOR = "c[N+](=O)[O-]"


def eas_mono(smi: str, group: str) -> str:
    """
    One EAS step (EAS_CONV) for the order-of-steps items: on benzene any C; on a
    ring with one group, meta to NO2 and para to anything else; Br2 on a free
    aryl NH2 takes every ortho and para C-H (OP_CONV, brominate_op).
    """
    m = mol(smi)
    if group == "Br" and m.HasSubstructMatch(Chem.MolFromSmarts("c[NX3;H2;+0]")):
        return brominate_op(smi, "all")
    ring = benzene_ring(m)
    if ring is None:
        raise ValueError(f"{smi}: no benzene ring")
    subs = [i for i in ring if any(n.GetIdx() not in ring for n in m.GetAtomWithIdx(i).GetNeighbors())]
    if not subs:
        site = ring[0]
    elif len(subs) == 1:
        pos = ring_positions(smi, subs[0])
        site = pos["meta"][0] if m.HasSubstructMatch(Chem.MolFromSmarts(META_DIRECTOR)) else pos["para"][0]
    else:
        raise ValueError(f"{smi}: eas_mono takes a ring with at most one group")
    frag = mol(EAS_GROUP[group])
    rw = Chem.RWMol(Chem.CombineMols(m, frag))
    rw.AddBond(site, m.GetNumAtoms(), SINGLE)
    return one(rw)


def route(start: str, steps: list[str]) -> str | None:
    """Run named steps in order: "NO2" and "Br" (eas_mono), "reduce" (Rule D, nitro), "diazotise", or a SAND reagent."""
    cur: str | None = start
    for step in steps:
        if cur is None:
            return None
        if step in EAS_GROUP:
            cur = eas_mono(cur, step)
        elif step == "reduce":
            cur = nitro_red(cur)
        elif step == "diazotise":
            cur = diazotise(cur)
        else:
            cur = replace_n2(cur, step)
    return canon(cur) if cur else None


NITROSO = "[NX3;H1;+0;!$(N-C=O):1]>>[N:1]N=O"
ACYL_SUB = "[C:1](=[O:2])Cl.[NX3;!H0;+0:3]>>[C:1](=[O:2])[N:3]"


def acylate(amine: str) -> str | None:
    return only(products("[NX3;!H0;!$(N-C=O);+0:1]>>[N:1]C(C)=O", amine), f"Ac2O on {amine}")


def deacylate(amide: str) -> str | None:
    return only(products("[N:1]C(=O)[CH3]>>[N:1]", amide), f"hydrolysis of {amide}")


STRONG_DONOR = "[c;$(c-[OX2H1]),$(c-[NX3;!$(N-C=O);+0])]"


def is_strong_donor_ring(smi: str) -> bool:
    return mol(smi).HasSubstructMatch(Chem.MolFromSmarts(STRONG_DONOR))


def azo(diazo: str, partner: str) -> str | None:
    """Terminal N of Ar-N2+ bonds to the partner's para C, or ortho when para is taken (OP_CONV, AZO_CONV)."""
    if not is_strong_donor_ring(partner):
        return None
    pos = ring_positions(partner, donor_ipso(partner))
    sites = with_h(partner, pos["para"]) or with_h(partner, pos["ortho"])[:1]
    if not sites:
        return None
    m1 = mol(diazo)
    rw = Chem.RWMol(Chem.CombineMols(m1, mol(partner)))
    off = m1.GetNumAtoms()
    inner = [a.GetIdx() for a in m1.GetAtoms() if a.GetSymbol() == "N" and a.GetFormalCharge() == 1][0]
    outer = [n.GetIdx() for n in m1.GetAtomWithIdx(inner).GetNeighbors() if n.GetSymbol() == "N"][0]
    rw.GetAtomWithIdx(inner).SetFormalCharge(0)
    rw.GetBondBetweenAtoms(inner, outer).SetBondType(DOUBLE)
    rw.AddBond(outer, sites[0] + off, SINGLE)
    return one(rw)


def ring_rank(smi: str) -> int:
    """The ring activation ladder's key (RING_CONV): 0 free N lone pair on the ring, 1 shared with C=O, 2 bare, 3 NO2."""
    m = mol(smi)
    if m.HasSubstructMatch(Chem.MolFromSmarts("c[N+](=O)[O-]")):
        return 3
    if m.HasSubstructMatch(Chem.MolFromSmarts("c[NX3]C=O")):
        return 1
    if m.HasSubstructMatch(Chem.MolFromSmarts("c[NX3;+0]")):
        return 0
    return 2


def bond_order_nn(smi: str) -> int:
    m = mol(smi)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[#7]~[#7]"))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} N-N bonds")
    b = m.GetBondBetweenAtoms(*hits[0])
    return int(b.GetBondTypeAsDouble())


# -- The course pKa table, read rather than restated (as scripts/u9_pools.py does)

def read_pka_table() -> dict[str, tuple[float, str]]:
    src = (REPO / "packages" / "curriculum" / "src" / "pka.ts").read_text(encoding="utf-8")
    rows = re.findall(r'id: "(\w+)",\s*label: "[^"]*",\s*pka: (-?[\d.]+),\s*source: "(\w+)"', src)
    if len(rows) < 10:
        raise ValueError("could not read PKA_TABLE from packages/curriculum/src/pka.ts")
    return {k: (float(v), s) for k, v, s in rows}


PKA_TABLE = read_pka_table()


def pka(site: str) -> int:
    return round(PKA_TABLE[site][0])


# ---------------------------------------------------------------------------
# Starting materials (each drawn one is named, and OPSIN checks the name)
# ---------------------------------------------------------------------------

S = {
    "aniline": "Nc1ccccc1",
    "chxa": "NC1CCCCC1",
    "mechxa": "CNC1CCCCC1",
    "me2chxa": "CN(C)C1CCCCC1",
    "acetanilide": "CC(=O)Nc1ccccc1",
    "acetamide": "CC(N)=O",
    "pyrrole": "c1cc[nH]c1",
    "chxone": "O=C1CCCCC1",
    "bzald": "O=Cc1ccccc1",
    "acetone": "CC(C)=O",
    "propanal": "CCC=O",
    "ipa": "CC(C)O",
    "bzamine": "NCc1ccccc1",
    "nh3": "N",
    "menh2": "CN",
    "me2nh": "CNC",
    "nitrobenzene": "O=[N+]([O-])c1ccccc1",
    "pnt": "Cc1ccc([N+](=O)[O-])cc1",
    "toluidine": "Cc1ccc(N)cc1",
    "phenol": "Oc1ccccc1",
    "dma": "CN(C)c1ccccc1",
    "etbr": "CCBr",
    "bnbr": "BrCc1ccccc1",
    "bubr": "CCCCBr",
    "benzamide": "NC(=O)c1ccccc1",
    "bzcl": "O=C(Cl)c1ccccc1",
    "pentan2amine": "CC(N)CCC",
}
BZN2 = "N#[N+]c1ccccc1"


def ox_values(a: str, b: str) -> tuple[int, int]:
    return (n_ox(a), n_ox(b))


# ---------------------------------------------------------------------------
# u10-basicity
# ---------------------------------------------------------------------------

CLASS_TEXT = {
    "alkyl": "Localised lone pair",
    "aryl": "Lone pair spread into the ring",
    "amide": "Lone pair shared with C=O",
    "pyrrole": "Lone pair in the aromatic sextet",
}


def node_basicity() -> None:
    """Amine basicity, the unit's opener (audit 23 Oct, top-25 #4): six questions and the amine sort, all from Rule L."""
    node = "u10-basicity"
    opts = {"chxa": S["chxa"], "anil": S["aniline"], "amide": S["acetamide"]}
    low = min(basic_rank(s) for s in opts.values())
    pick(node, "u10-bas-meet", "Three compounds, each with one N. Pick the strongest base.",
         [o("chxa", S["chxa"], "cyclohexanamine", "Its N carries only alkyl groups, which keeps the lone pair on N and fully available to a proton."),
          o("anil", S["aniline"], "aniline", "Resonance spreads the lone pair into the benzene ring, which leaves less of it available to a proton."),
          o("amide", S["acetamide"], "acetamide", "Sharing the lone pair with the C=O leaves an amide N barely basic.")],
         [s for s in opts.values() if basic_rank(s) == low], "chxa",
         "Down the order alkyl amine, aryl amine, amide, the N lone pair is spread out more and more. A spread-out pair is less free to bond to H⁺, so each one is a weaker base than the one before.",
         prov("Rule L, the lone pair class of each N", CH_AMINE, BASIC_CONV), lead(S["menh2"], "methanamine", "compare each N with CH₃NH₂"),
         level=0, concepts=AMINE + RES, convention=BASIC_CONV)

    opts = {"anil": S["aniline"], "chxa": S["chxa"], "mechxa": S["mechxa"]}
    high = max(basic_rank(s) for s in opts.values())
    pick(node, "u10-bas-weakest", "Find the base here that is much weaker than the other two.",
         [o("anil", S["aniline"], "aniline", "Because the ring delocalises its lone pair, it is the one least ready to take a proton."),
          o("chxa", S["chxa"], "cyclohexanamine", "It is an alkyl amine, with nothing to pull its lone pair away from N."),
          o("mechxa", S["mechxa"], "N-methylcyclohexanamine", "Another alkyl amine, with a localised lone pair like cyclohexanamine's.")],
         [s for s in opts.values() if basic_rank(s) == high], "anil",
         "Aniline is the weak base of the three. Its ring spreads the N lone pair out, which alkyl groups do not do.",
         prov("Rule L, the lone pair class of each N", CH_AMINE, BASIC_CONV), lead(S["chxa"], "cyclohexanamine", "an alkyl amine, for reference"),
         concepts=AMINE + RES, convention=BASIC_CONV)

    two = "NCc1ccc(N)cc1"
    m = mol(two)
    by_class = {n_class(two, a.GetIdx()): a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N"}
    ranked = sorted(by_class, key=lambda c: BASIC_RANK[c])
    derived = ranked[0] if len(ranked) == 2 and BASIC_RANK[ranked[0]] != BASIC_RANK[ranked[1]] else "same"
    ask(node, "u10-bas-two", "4-(Aminomethyl)aniline takes one H⁺. Decide which N gets it.",
        [("ch2", "The CH₂NH₂ nitrogen", "That N has only sp3 carbon beside it, so its lone pair stays on N. It is the stronger base, so it takes the proton."),
         ("ring", "The NH₂ on the ring", "With its lone pair spread into the ring, it holds a proton less well than the other N."),
         ("same", "Both equally", "One N sits on the ring while the other is a CH₂ away from it, so their lone pairs are different.")],
        {"ch2": "alkyl", "ring": "aryl", "same": "same"}, derived, "ch2",
        "Look for the N whose lone pair is not delocalised. That pair is free to bond to H⁺, so in a molecule with two N it takes the proton first.",
        prov("Rule L on each N of the molecule", CH_AMINE, BASIC_CONV), lead(two, "4-(aminomethyl)aniline", "two kinds of N"),
        level=2, concepts=AMINE + RES, convention=BASIC_CONV)

    vals = {"ten": pka("ammonium"), "tf": pka("amine_nh"), "five": pka("carboxylic_acid")}
    ask(node, "u10-bas-pka", "An alkylammonium ion, R-NH₃⁺, has an N-H. Choose its course pKa.",
        [("ten", f"About {vals['ten']}", "The course table puts the conjugate acid of an alkyl amine near 10, which is why an amine is a useful base."),
         ("tf", f"About {vals['tf']}", "About 35 is an amine N-H losing a proton to make R-NH⁻, a far weaker acid. The table keeps the two apart."),
         ("five", f"About {vals['five']}", "About 5 is a carboxylic acid O-H. An ammonium N-H holds its proton more tightly than that.")],
        vals, pka("ammonium"), "ten",
        "R-NH₃⁺ is near pKa 10 and R-NH₂ itself is near 35. A stronger amine base has a higher pKa for its conjugate acid, because it holds the proton more tightly.",
        prov("pKa read from packages/curriculum/src/pka.ts", CH_AMINE), lead("C[NH3+]", "methanaminium", "CH₃NH₃⁺"),
        concepts=AMINE + PKA)

    ask(node, "u10-bas-amide", "Say why acetamide's N is barely basic.",
        [("shared", "Its lone pair is spread onto the C=O", "Little of the N lone pair is left for a proton, because resonance moves it toward the carbonyl O."),
         ("none", "Its N has no lone pair", "The N has three bonds and still one lone pair. The pair is there, but resonance spreads it out."),
         ("ring", "Its lone pair is part of a ring", "Acetamide has no ring at all.")],
        {"shared": "amide", "none": "none", "ring": "pyrrole"}, n_class(S["acetamide"], the_n(S["acetamide"])), "shared",
        "Amides are not basic at N because the C=O shares the N lone pair.",
        prov("Rule L, the amide class", CH_AMINE, BASIC_CONV), lead(S["acetamide"], "acetamide", "acetamide"),
        concepts=AMINE + RES, convention=BASIC_CONV)

    rows = [("c", "Cyclohexanamine", S["chxa"], "N carries only alkyl groups, which keeps its lone pair localised on N."),
            ("a", "Aniline", S["aniline"], "The N sits on the ring, so resonance spreads its lone pair into the ring."),
            ("m", "Acetamide", S["acetamide"], "The N sits on a C=O, which shares its lone pair with the carbonyl."),
            ("p", "Pyrrole", S["pyrrole"], "The N is in the aromatic ring. Its lone pair is two of the six pi electrons.")]
    pairs = [(pid, left, CLASS_TEXT[n_class(smi, the_n(smi))], why, CLASS_TEXT[n_class(smi, the_n(smi))]) for pid, left, smi, why in rows]
    for _, left, smi, _ in rows:
        check_name(smi, left.lower(), f"u10-bas-match {left}")
    match(node, "u10-bas-match", "Match each compound to where its N lone pair sits.",
          "Where the lone pair goes decides how basic the N is.", pairs,
          "A localised pair makes a strong base because it is free to take a proton. A pair spread into a ring or a C=O, or used in the sextet, makes a weak one.",
          prov("Rule L run on each card (RDKit aromaticity for pyrrole)", CH_AMINE, BASIC_CONV), AMINE + RES)

    cards = [
        ("chxa", "Cyclohexanamine", S["chxa"], "cyclohexanamine", "With only alkyl groups on N, its lone pair stays on N, ready for a proton."),
        ("anil", "Aniline", S["aniline"], "aniline", "The N sits on the ring, so resonance spreads its lone pair into the ring."),
        ("amide", "Acetamide", S["acetamide"], "acetamide", "The N sits on a C=O. Sharing its lone pair with the carbonyl leaves it barely basic."),
    ]
    ladder(node, "u10-bas-ladder", cards, basic_rank,
           "Rank these three by how strongly they take a proton, strongest base first.",
           "Follow the N lone pair. It is on N alone, spread into a ring, or shared with a C=O.",
           "basicity", ("Strongest base", "Weakest base"),
           "Rank cyclohexanamine, aniline, acetamide by basicity, from strongest base to weakest.",
           ("Cyclohexanamine is the strongest base, then aniline, then acetamide.", "The more the N lone pair is spread out, the less free it is to take a proton, so the base gets weaker.",
            "Ask where the N lone pair can go, because a pair that spreads out is less available to a proton."),
           [("reversed", ["amide", "anil", "chxa"], "ordering_is_reversed",
             ("This order reads the ladder from the bottom.", "An amide N is barely basic, while an alkyl N is the strongest here.", "Put cyclohexanamine first.")),
            ("anil-chxa", ["anil", "chxa", "amide"], "ordering_one_adjacent_pair_swapped",
             ("This order puts aniline above cyclohexanamine.", "The ring pulls aniline's lone pair into its pi system, while an alkyl N keeps its pair.",
              "Ask whether the N sits on the ring."))],
           "An alkyl amine keeps its lone pair on N, an aryl amine shares it with the ring, and an amide shares it with the C=O. The more spread out the pair, the weaker the base, so the order runs alkyl, aryl, amide.",
           prov("Rule L, basic_rank per card", CH_AMINE, BASIC_CONV), AMINE + RES, "amines")

    # Level 2 (audit 23 Oct, section 6): two N where neither is an alkyl amine.
    two = "CC(=O)Nc1ccc(N)cc1"
    m = mol(two)
    by_class = {n_class(two, a.GetIdx()): a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N"}
    ranked = sorted(by_class, key=lambda c: BASIC_RANK[c])
    derived = ranked[0] if len(ranked) == 2 and BASIC_RANK[ranked[0]] != BASIC_RANK[ranked[1]] else "same"
    ask(node, "u10-bas-aryl-amide", "N-(4-Aminophenyl)acetamide takes one H⁺. Point to the N that gets it.",
        [("ring", "The NH₂ on the ring", "Its pair is spread into the ring, but the other N shares its pair with a C=O as well. The aryl NH₂ is still the better base."),
         ("amide", "The N-H beside the C=O", "That is an amide N. The C=O shares its lone pair, so it is barely basic."),
         ("same", "Both equally", "One N is an aryl amine, the other an amide N. Those two lone pairs are not alike.")],
        {"ring": "aryl", "amide": "amide", "same": "same"}, derived, "ring",
        "Both a ring and a C=O pull on the N lone pair, but the C=O pulls harder. So the amide ends up as the weaker base, below the aryl amine.",
        prov("Rule L on each N of the molecule", CH_AMINE, BASIC_CONV), lead(two, "N-(4-aminophenyl)acetamide", "two kinds of N"),
        level=2, concepts=AMINE + RES, convention=BASIC_CONV)


# ---------------------------------------------------------------------------
# u10-red-amination
# ---------------------------------------------------------------------------

CNBH3 = {"NaBH3CN": "iminium"}


def node_red_amination() -> None:
    node = "u10-red-amination"
    p = red_am(S["chxone"], S["menh2"])
    pick(node, "u10-ra-meet", "Stir cyclohexanone with CH₃NH₂ and NaBH₃CN, then choose the amine that forms.",
         [o("amine", p, "N-methylcyclohexanamine", "The amine and ketone make an iminium, then NaBH₃CN delivers H to its carbon. The C=O carbon ends bonded to N."),
          o("alcohol", "OC1CCCCC1", "cyclohexanol", "NaBH₃CN is the pick because it reduces the iminium while leaving the ketone alone."),
          o("imine", "CN=C1CCCCC1", "N-cyclohexylidenemethanamine", "This C=N forms on the way, but the reductant in the same pot reduces it.")],
         [p], "amine", "First the C=O and the N-H join, then the reducing agent works on what they made. The old C=O carbon is left with a new C-N single bond, which is the bond to look for.",
         prov("Rule R", CH_AMINE, CNBH3_CONV), lead(S["chxone"], "cyclohexanone", "CH₃NH₂, NaBH₃CN"),
         level=0, concepts=AMINE, convention=CNBH3_CONV)

    p = red_am(S["bzald"], S["nh3"])
    pick(node, "u10-ra-nh3", "Benzaldehyde and NH₃ share a pot with NaBH₃CN. Choose what the aldehyde carbon ends up as.",
         [o("amine", p, "phenylmethanamine", "The aldehyde carbon bonds to N, picking up an H as well. The product is a primary amine, PhCH₂NH₂."),
          o("alcohol", "OCc1ccccc1", "phenylmethanol", "Phenylmethanol comes from reducing the C=O itself, which NaBH₃CN avoids."),
          o("imine", "N=Cc1ccccc1", "1-phenylmethanimine", "This C=N is the intermediate. It does not survive, because the reductant is in the same pot.")],
         [p], "amine", "The N of NH₃ starts with no carbon and gains exactly one. That means the product is a primary amine.",
         prov("Rule R", CH_AMINE, CNBH3_CONV), lead(S["bzald"], "benzaldehyde", "NH₃, NaBH₃CN"),
         concepts=AMINE, convention=CNBH3_CONV)

    p = red_am(S["chxone"], S["me2nh"])
    pick(node, "u10-ra-2deg", "Add (CH₃)₂NH and NaBH₃CN to cyclohexanone and pick the product.",
         [o("amine", p, "N,N-dimethylcyclohexanamine", "A secondary amine makes an iminium with no N-H. Reducing it gives a tertiary amine."),
          o("lost", S["mechxa"], "N-methylcyclohexanamine", "Both methyl groups stay on N, because nothing here removes one."),
          o("enamine", "CN(C)C1=CCCCC1", "N,N-dimethylcyclohex-1-en-1-amine", "That enamine forms without a reductant. NaBH₃CN reduces the iminium it is in balance with.")],
         [p], "amine", "The N keeps its two carbons and picks up a third from the C=O. A secondary amine therefore comes out tertiary.",
         prov("Rule R", CH_AMINE, CNBH3_CONV), lead(S["chxone"], "cyclohexanone", "(CH₃)₂NH, NaBH₃CN"),
         concepts=AMINE, convention=CNBH3_CONV)

    target = "CC(C)NCc1ccccc1"
    opts = {"acetone": S["acetone"], "propanal": S["propanal"], "ipa": S["ipa"]}
    hits = [s for s in opts.values() if red_am(s, S["bzamine"]) == canon(target)]
    pick(node, "u10-ra-retro", "Benzylamine and NaBH₃CN make this amine. Work back to the carbonyl partner.",
         [o("acetone", S["acetone"], "propan-2-one", "Its C=O carbon carries two CH₃, which makes it the CH that holds the N."),
          o("propanal", S["propanal"], "propanal", "The aldehyde carbon is at the chain end, which would put N on a CH₂ where the target has a CH."),
          o("ipa", S["ipa"], "propan-2-ol", "An alcohol has no C=O. Without one, no iminium can form.")],
         hits, "acetone", "Work back from the amine. The carbon on N that carries the H came from a C=O carbon, because the hydride put that H there.",
         prov("Rule R run forward on each option", CH_AMINE, CNBH3_CONV), lead(target, "N-benzylpropan-2-amine", "the target amine"),
         level=2, concepts=AMINE + SYN, convention=CNBH3_CONV)

    p = red_am(S["bzald"], S["me2nh"])
    ask(node, "u10-ra-class", "Benzaldehyde and (CH₃)₂NH react with NaBH₃CN. Name the class of amine made.",
        [("three", "Tertiary", "N ends with three carbons, the two methyls plus the new CH₂ from the aldehyde."),
         ("two", "Secondary", "A secondary amine would need one methyl to leave, but both stay."),
         ("one", "Primary", "A primary amine comes from NH₃, but this pot holds (CH₃)₂NH.")],
        {"one": 1, "two": 2, "three": 3}, n_carbons(p), "three",
        "Each reductive amination adds one carbon group to N, so a secondary amine comes out tertiary.",
        prov("Rule R, then the C count on N", CH_AMINE, CNBH3_CONV), lead(S["bzald"], "benzaldehyde", "(CH₃)₂NH, NaBH₃CN"),
        concepts=AMINE, convention=CNBH3_CONV)

    ask(node, "u10-ra-select", "A ketone and its iminium share a pot with NaBH₃CN. Decide which it reduces fastest.",
        [("iminium", "The iminium C=N⁺", "The charged C=N⁺ is the better electrophile. NaBH₃CN is mild enough to wait for it."),
         ("ketone", "The ketone C=O", "If it reduced the ketone first, the pot would make an alcohol instead of an amine."),
         ("both", "Both at the same rate", "Then half the ketone would be wasted as alcohol. The reagent is chosen to avoid that.")],
        {"iminium": "iminium", "ketone": "ketone", "both": "both"}, CNBH3["NaBH3CN"], "iminium",
        "NaBH₃CN reduces the iminium but leaves the C=O alone. That means the amine and the carbonyl can go into one pot together.",
        prov("the reductant's selectivity, a convention", CH_AMINE, CNBH3_CONV), lead(S["chxone"], "cyclohexanone", "CH₃NH₂, NaBH₃CN"),
        concepts=AMINE, convention=CNBH3_CONV)

    target = "c1ccc(NC2CCCCC2)cc1"
    pairs = {"one": red_am(S["chxone"], S["aniline"]), "ol": red_am("OC1CCCCC1", S["aniline"]), "bz": red_am(S["bzald"], S["chxa"])}
    ask(node, "u10-ra-pair", "NaBH₃CN joined two partners into this amine. Work back to the pair.",
        [("one", "Cyclohexanone and aniline", "The ring CH on N was the ketone's C=O carbon. An aryl carbon can never come from a C=O, so the cut goes on the cyclohexyl side."),
         ("ol", "Cyclohexanol and aniline", "An alcohol has no C=O. Without one no iminium forms, so there is nothing to join."),
         ("bz", "Cyclohexanamine and benzaldehyde", "Benzaldehyde would put a CH₂ between ring and N and give N-benzylcyclohexanamine, one carbon too many.")],
        {k: (canon(v) if v else None) for k, v in pairs.items()}, canon(target), "one",
        "Start from the C-N bond and work back. The carbon on N that carries an H came from a C=O carbon, so that is where the C=O goes back on.",
        prov("Rule R run forward on each pair", CH_AMINE, CNBH3_CONV), lead(target, "N-cyclohexylaniline", "the target amine"),
        level=2, concepts=AMINE + SYN, convention=CNBH3_CONV,
        tiles={"one": oc.together(named(S["chxone"], "cyclohexanone"), named(S["aniline"], "aniline")),
               "ol": oc.together(named("OC1CCCCC1", "cyclohexanol"), named(S["aniline"], "aniline")),
               "bz": oc.together(named(S["chxa"], "cyclohexanamine"), named(S["bzald"], "benzaldehyde"))})


# ---------------------------------------------------------------------------
# u10-amide-red
# ---------------------------------------------------------------------------

def node_amide_red() -> None:
    node = "u10-amide-red"
    a = "CN(C)C(=O)c1ccccc1"
    p = amide_red(a)
    pick(node, "u10-ar-meet", "Pick what is left once LiAlH₄ and then water have reduced N,N-dimethylbenzamide.",
         [o("amine", p, "N,N-dimethyl-1-phenylmethanamine", "The C=O oxygen goes, leaving that carbon as CH₂. The C-N bond and both methyls stay."),
          o("alcohol", "OCc1ccccc1", "phenylmethanol", "An alcohol would mean losing the N the way an ester loses its OR. An amide loses its O instead."),
          o("lost", "CNCc1ccccc1", "N-methyl-1-phenylmethanamine", "LiAlH₄ does not touch the N-methyl groups.")],
         [p], "amine", "LiAlH₄ takes the O off an amide and leaves the N where it is. C(=O)N becomes CH₂N.",
         prov("Rule D, amide", CH_ACYL, LIAL_CONV), lead(a, "N,N-dimethylbenzamide", "LiAlH₄, then H₂O"),
         level=0, concepts=AMINE, convention=LIAL_CONV)

    a = "CCNC(C)=O"
    p = amide_red(a)
    pick(node, "u10-ar-2deg", "Follow N-ethylacetamide through LiAlH₄, then water, to the product.",
         [o("amine", p, "N-ethylethanamine", "The acetyl C=O becomes CH₂, which leaves N carrying two ethyl groups."),
          o("cut", "CCN", "ethanamine", "The C-N bond is kept. Only the O leaves."),
          o("alcohol", "CCO", "ethanol", "Ethanol would need the N to leave, which an amide does not do with LiAlH₄.")],
         [p], "amine", "LiAlH₄ turns the C=O into CH₂ and leaves the N with every group it had. So a secondary amide comes out as a secondary amine.",
         prov("Rule D, amide", CH_ACYL, LIAL_CONV), lead(a, "N-ethylacetamide", "LiAlH₄, then H₂O"), concepts=AMINE, convention=LIAL_CONV)

    a = "NC(=O)Cc1ccccc1"
    p = amide_red(a)
    pick(node, "u10-ar-carbon", "Choose the amine 2-phenylacetamide becomes with LiAlH₄, then water.",
         [o("amine", p, "2-phenylethan-1-amine", "Every carbon stays. The C=O carbon becomes the CH₂ next to N."),
          o("short", S["bzamine"], "phenylmethanamine", "One carbon fewer is the Hofmann rearrangement, while LiAlH₄ keeps the carbon."),
          o("alcohol", "OCCc1ccccc1", "2-phenylethan-1-ol", "No alcohol forms, because the N stays bonded to its carbon.")],
         [p], "amine", "Nothing leaves the chain. The C=O carbon stays put and becomes CH₂, so amide reduction keeps the carbon count.",
         prov("Rule D, amide", CH_ACYL, LIAL_CONV), lead(a, "2-phenylacetamide", "LiAlH₄, then H₂O"), concepts=AMINE, convention=LIAL_CONV)

    a = "O=C1CCCN1"
    p = amide_red(a)
    pick(node, "u10-ar-lactam", "LiAlH₄, then water, reduces the lactam pyrrolidin-2-one. Show what happens to its ring.",
         [o("ring", p, "pyrrolidine", "The ring C=O becomes CH₂ while the ring stays closed, because the C-N bond is never cut."),
          o("open", "CCCCN", "butan-1-amine", "Opening the ring would need the C-N bond to break, but it does not."),
          o("aminoalc", "NCCCCO", "4-aminobutan-1-ol", "Here the ring has opened on top of the C=O reduction, which an amide does not do.")],
         [p], "ring", "LiAlH₄ never cuts the C-N bond that holds the ring shut. So a cyclic amide comes out as a cyclic amine.",
         prov("Rule D, amide", CH_ACYL, LIAL_CONV), lead(a, "pyrrolidin-2-one", "LiAlH₄, then H₂O"), concepts=AMINE, convention=LIAL_CONV)

    target = "CCNC1CCCCC1"
    opts = {"acet": "CC(=O)NC1CCCCC1", "form": "O=CNC1CCCCC1", "rev": "CCNC(=O)C1CCCCC1"}
    hits = [s for s in opts.values() if canon(amide_red(s)) == canon(target)]
    pick(node, "u10-ar-retro", "LiAlH₄ reduced an amide to this amine. Work back to the amide.",
         [o("acet", opts["acet"], "N-cyclohexylacetamide", "Its acetyl C=O becomes the CH₂ of the ethyl group on N."),
          o("form", opts["form"], "N-cyclohexylformamide", "A formyl C=O becomes CH₃, which makes N-methyl, one carbon short."),
          o("rev", opts["rev"], "N-ethylcyclohexanecarboxamide", "Here the C=O is on the ring side, which would leave a CH₂ between ring and N.")],
         hits, "acet", "Work back from the amine. The CH₂ next to N was the amide's C=O, because that carbon is the only one LiAlH₄ changes.",
         prov("Rule D run forward on each option", CH_ACYL, LIAL_CONV), lead(target, "N-ethylcyclohexanamine", "the target amine"),
         level=2, concepts=AMINE + SYN, convention=LIAL_CONV)

    tests = ["CN(C)C(=O)c1ccccc1", "CCNC(C)=O", "NC(=O)Cc1ccccc1"]
    same = all(n_carbons(t) == n_carbons(amide_red(t)) and carbons(t) == carbons(amide_red(t)) for t in tests)
    ask(node, "u10-ar-keep", "LiAlH₄ reduces an amide. Decide what stays the same.",
        [("pattern", "The N's substitution pattern", "N keeps every carbon it had, so a 1°, 2° or 3° amide gives a 1°, 2° or 3° amine."),
         ("co", "The C=O group", "The C=O is the part that changes, since it becomes CH₂."),
         ("count", "Nothing, one carbon is lost", "No carbon is lost here, whereas losing one is what the Hofmann rearrangement does.")],
        {"pattern": True, "co": "co", "count": "count"}, same, "pattern",
        "The carbons and the N substitution stay the same. Only the C=O becomes CH₂, because the O is the one atom that leaves.",
        prov("Rule D on three amides, then N and C counts compared", CH_ACYL, LIAL_CONV),
        lead("CN(C)C(=O)c1ccccc1", "N,N-dimethylbenzamide", "LiAlH₄, then H₂O"), concepts=AMINE, convention=LIAL_CONV)

    amide = only(products(ACYL_SUB, S["bzcl"], S["me2nh"]), "benzoyl chloride with dimethylamine")
    p = amide_red(amide) if amide else None
    pick(node, "u10-ar-route", "Benzoyl chloride gets (CH₃)₂NH, then LiAlH₄ followed by water. Work out the product.",
         [o("amine", p, "N,N-dimethyl-1-phenylmethanamine", "The amine makes the amide first, then LiAlH₄ turns its C=O into CH₂. Both methyls stay on N."),
          o("amide", amide, "N,N-dimethylbenzamide", "The amide is the halfway point. LiAlH₄ then removes its O."),
          o("alcohol", "OCc1ccccc1", "phenylmethanol", "LiAlH₄ gives that from the acyl chloride alone. The amine reacts first, so an amide is what gets reduced.")],
         [p] if p else None, "amine", "Acyl chloride to amide, then amide to amine. The new C-N bond survives the second step, because LiAlH₄ removes the O and not the N.",
         prov("acyl substitution by the amine, then Rule D", CH_ACYL, ACYL_CONV + "; " + LIAL_CONV),
         lead(S["bzcl"], "benzoyl chloride", "(CH₃)₂NH; LiAlH₄, then H₂O"), level=2, concepts=AMINE + SYN, convention=LIAL_CONV)


# ---------------------------------------------------------------------------
# u10-nitrile-red
# ---------------------------------------------------------------------------

def node_nitrile_red() -> None:
    node = "u10-nitrile-red"
    n = "N#Cc1ccccc1"
    p = nitrile_red(n)
    pick(node, "u10-nr-meet", "LiAlH₄, then water, works on benzonitrile's C≡N. Choose what that carbon becomes.",
         [o("amine", p, "phenylmethanamine", "The C≡N carbon ends as CH₂ bonded to NH₂ because two hydrides add to it."),
          o("anil", S["aniline"], "aniline", "The nitrile carbon is not lost, since it becomes the CH₂ between ring and N."),
          o("ald", S["bzald"], "benzaldehyde", "An aldehyde is what a partial reduction and water give. LiAlH₄ goes all the way to the amine.")],
         [p], "amine", "LiAlH₄ gives the nitrile carbon two hydrides. It keeps its N, which is how R-C≡N becomes R-CH₂-NH₂.",
         prov("Rule D, nitrile", CH_NITRILE), lead(n, "benzonitrile", "LiAlH₄, then H₂O"), level=0, concepts=AMINE)

    cn = cyanide(S["bubr"])
    p = nitrile_red(cn)
    pick(node, "u10-nr-route", "Name the amine 1-bromobutane gives after NaCN, then LiAlH₄, then water.",
         [o("amine", p, "pentan-1-amine", "Cyanide adds one carbon by SN2. Reducing that C≡N gives CH₂NH₂, so four carbons become five."),
          o("short", "CCCCN", "butan-1-amine", "Butan-1-amine keeps four carbons, but the cyanide carbon stays in the product."),
          o("nitrile", cn, "pentanenitrile", "Pentanenitrile is the halfway point, before LiAlH₄ reduces the C≡N.")],
         [p], "amine", "NaCN puts a C≡N on the chain, and LiAlH₄ turns it into CH₂NH₂. That CH₂ was the cyanide carbon, so the chain grows by one.",
         prov("SN2 by cyanide, then Rule D", CH_NITRILE, SN2_CONV), lead(S["bubr"], "1-bromobutane", "NaCN, then LiAlH₄"),
         level=2, concepts=AMINE + SYN, convention=SN2_CONV)

    change = carbons(p) - carbons(S["bubr"])
    ask(node, "u10-nr-count", "1-Bromobutane goes through NaCN, then LiAlH₄. Pick the change in carbon count.",
        [("plus", "One more carbon", "The cyanide carbon joins the chain, ending up as the CH₂ next to N."),
         ("zero", "No change", "No change is the azide route, which adds N but no carbon."),
         ("minus", "One fewer carbon", "Losing a carbon is what the Hofmann rearrangement does. This route adds one.")],
        {"plus": 1, "zero": 0, "minus": -1}, change, "plus",
        "Cyanide brings a carbon of its own. So the nitrile route ends one carbon longer than the halide it started from.",
        prov("carbon counts of start and product", CH_NITRILE, SN2_CONV), lead(S["bubr"], "1-bromobutane", "NaCN, then LiAlH₄"),
        concepts=AMINE + SYN, convention=SN2_CONV)

    target = "NCCc1ccccc1"
    opts = {"bn": "N#CCc1ccccc1", "ph": "N#Cc1ccccc1", "pr": "N#CCCc1ccccc1"}
    hits = [s for s in opts.values() if canon(nitrile_red(s)) == canon(target)]
    pick(node, "u10-nr-retro", "LiAlH₄ reduced a nitrile to 2-phenylethan-1-amine. Choose the nitrile.",
         [o("bn", opts["bn"], "2-phenylacetonitrile", "Its C≡N carbon becomes the CH₂ next to N and the ring CH₂ stays, so two carbons sit between ring and N."),
          o("ph", opts["ph"], "benzonitrile", "Benzonitrile gives one CH₂ between ring and N, benzylamine."),
          o("pr", opts["pr"], "3-phenylpropanenitrile", "3-Phenylpropanenitrile gives three CH₂ between ring and N, one too many.")],
         hits, "bn", "Work back from the amine. The CH₂ on N was once the nitrile carbon, so that is the carbon to turn back into C≡N.",
         prov("Rule D run forward on each option", CH_NITRILE), lead(target, "2-phenylethan-1-amine", "the target amine"),
         level=2, concepts=AMINE + SYN)

    n = "N#CCCCCC#N"
    p = nitrile_red(n)
    pick(node, "u10-nr-di", "Hexanedinitrile has a C≡N at each end. Show what excess LiAlH₄, then water, does to both.",
         [o("di", p, "hexane-1,6-diamine", "Excess hydride reduces both C≡N groups, so both ends become CH₂NH₂."),
          o("half", "N#CCCCCCN", "6-aminohexanenitrile", "Excess LiAlH₄ reduces the second C≡N too."),
          o("mono", "CCCCCCN", "hexan-1-amine", "Nothing removes the second N. It ends as a second NH₂.")],
         [p], "di", "A dinitrile has two C≡N, and excess hydride reduces both. Each one becomes CH₂NH₂, which gives a diamine.",
         prov("Rule D at every nitrile", CH_NITRILE), lead(n, "hexanedinitrile", "excess LiAlH₄"), concepts=AMINE)

    made = {n_carbons(nitrile_red(s)) for s in ("N#Cc1ccccc1", "CCCCC#N", "N#CCc1ccccc1")}
    ask(node, "u10-nr-class", "Name the class of amine every nitrile reduction gives.",
        [("one", "Primary, R-CH₂-NH₂", "The N of a nitrile has only one carbon on it. Reduction adds H, not carbon."),
         ("two", "Secondary", "A secondary amine needs a second carbon on N. A nitrile's N has none to give."),
         ("three", "Tertiary", "A tertiary amine needs three carbons on N, but a nitrile's N has one.")],
        {"one": {1}, "two": {2}, "three": {3}}, made, "one",
        "In nitrile reduction the N starts with one carbon and never gains another, which is how the route gives a clean primary amine.",
        prov("Rule D on three nitriles, then the C count on N", CH_NITRILE), lead("CCCCC#N", "pentanenitrile", "LiAlH₄, then H₂O"),
        concepts=AMINE)


# ---------------------------------------------------------------------------
# u10-nitro-red
# ---------------------------------------------------------------------------

GROUP = [("c[N+](=O)[O-]", "deactivating meta"), ("c[NH2]", "activating o/p")]


def ring_group(smi: str) -> str:
    hits = [g for s, g in GROUP if mol(smi).HasSubstructMatch(Chem.MolFromSmarts(s))]
    return hits[0] if len(hits) == 1 else "none"


def node_nitro_red() -> None:
    node = "u10-nitro-red"
    p = nitro_red(S["nitrobenzene"])
    pick(node, "u10-no-meet", "Fe and HCl, then base, reduce nitrobenzene. Pick the compound you isolate.",
         [o("anil", p, "aniline", "Both O atoms leave while the N gains two H. The ring stays aromatic."),
          o("noso", "O=Nc1ccccc1", "nitrosobenzene", "N=O is partway down. The metal in acid takes the N all the way to NH₂."),
          o("chx", S["chxa"], "cyclohexanamine", "The ring is not reduced, since only the nitro group changes.")],
         [p], "anil", "Nitration is what puts an N on the ring in the first place. Reducing that Ar-NO₂ to Ar-NH₂ is the standard way to an aryl amine.",
         prov("Rule D, nitro", CH_AMINE, NITRO_CONV), lead(S["nitrobenzene"], "nitrobenzene", "Fe, HCl, then NaOH"),
         level=0, concepts=AMINE + OX, convention=NITRO_CONV)

    p = nitro_red(S["pnt"])
    pick(node, "u10-no-tol", "H₂ over Pd reduces 1-methyl-4-nitrobenzene. Find the one part of it that changes.",
         [o("tol", p, "4-methylaniline", "NO₂ becomes NH₂ in the same ring position, para to the methyl."),
          o("chx", "CC1CCC(N)CC1", "4-methylcyclohexan-1-amine", "Under these conditions the aromatic ring is left alone."),
          o("lost", "Cc1ccccc1", "toluene", "The N stays on the ring, because reduction changes it without removing it.")],
         [p], "tol", "H₂ over Pd reduces Ar-NO₂ to Ar-NH₂ as well. It is a second route to the same amine that metal and acid give.",
         prov("Rule D, nitro", CH_AMINE, NITRO_CONV), lead(S["pnt"], "1-methyl-4-nitrobenzene", "H₂, Pd"),
         concepts=AMINE + OX, convention=NITRO_CONV)

    ox = ox_values(S["nitrobenzene"], nitro_red(S["nitrobenzene"]))
    ask(node, "u10-no-ox", "Nitrobenzene becomes aniline. Pick the change in the N's oxidation state.",
        [("a", "From +3 to −3", "Three bonds to O count +3 for nitro N, plus its charge, minus its C. In aniline N has only C and H bonds, which puts it at −3."),
         ("b", "From +5 to −3", "+5 is the N of nitric acid. Nitro N bonded to a ring sits at +3."),
         ("c", "From +3 to 0", "Aniline's N carries two H and a C, all less electronegative, so it sits at −3.")],
        {"a": (3, -3), "b": (5, -3), "c": (3, 0)}, ox, "a",
        "On the way from NO₂ to NH₂ the N gains six electrons. That makes it a reduction, which is what the reagents say too.",
        prov("N oxidation state counted from bonds and charge", CH_AMINE), lead(S["nitrobenzene"], "nitrobenzene", "Fe, HCl"),
        concepts=AMINE + OX)

    d = "O=[N+]([O-])c1cccc([N+](=O)[O-])c1"
    p = nitro_red(d)
    pick(node, "u10-no-di", "Run 1,3-dinitrobenzene under excess H₂ over Pd. Say what is left on the ring.",
         [o("di", p, "benzene-1,3-diamine", "Excess H₂ reduces both nitro groups, each to NH₂."),
          o("half", "Nc1cccc([N+](=O)[O-])c1", "3-nitroaniline", "3-Nitroaniline has only one group reduced, but excess H₂ takes both."),
          o("one", S["aniline"], "aniline", "Both N stay on the ring as NH₂, since neither one leaves.")],
         [p], "di", "There is enough H₂ to reduce every NO₂ on the ring. So each Ar-NO₂ becomes Ar-NH₂.", prov("Rule D at every nitro group", CH_AMINE, NITRO_CONV),
         lead(d, "1,3-dinitrobenzene", "excess H₂, Pd"), concepts=AMINE + OX, convention=NITRO_CONV)

    a = "O=C(O)c1ccc([N+](=O)[O-])cc1"
    p = nitro_red(a)
    pick(node, "u10-no-acid", "4-Nitrobenzoic acid gets Sn and HCl, then neutral workup. Decide which groups change.",
         [o("paba", p, "4-aminobenzoic acid", "Sn and HCl reduce the nitro group and leave the CO₂H as it was."),
          o("alc", "Nc1ccc(CO)cc1", "(4-aminophenyl)methanol", "Reducing CO₂H to CH₂OH needs LiAlH₄. Metal with acid leaves it alone."),
          o("decarb", S["aniline"], "aniline", "The CO₂H is not lost, because only the nitro group reacts.")],
         [p], "paba", "Metal and acid are selective for Ar-NO₂. So a CO₂H on the same ring comes through unchanged.", prov("Rule D, nitro, at the one NO₂", CH_AMINE, NITRO_CONV),
         lead(a, "4-nitrobenzoic acid", "Sn, HCl"), concepts=AMINE + OX, convention=NITRO_CONV)

    change = (ring_group(S["nitrobenzene"]), ring_group(nitro_red(S["nitrobenzene"])))
    ask(node, "u10-no-director", "Reducing Ar-NO₂ to Ar-NH₂ changes the ring. Decide how its directing changes.",
        [("flip", "Deactivating meta to activating o/p", "NO₂ pulls density out and sends E⁺ meta. NH₂ pushes its lone pair in and sends E⁺ ortho and para."),
         ("back", "Activating o/p to deactivating meta", "This is the wrong way round, since NO₂ is the deactivating one."),
         ("none", "No change in how it directs", "The two groups direct in opposite ways, which is what makes the reduction useful in a synthesis.")],
        {"flip": ("deactivating meta", "activating o/p"), "back": ("activating o/p", "deactivating meta"), "none": ("same", "same")},
        change, "flip", "NO₂ pulls electrons out of the ring and NH₂ pushes its lone pair in. So one reduction turns a meta director into an ortho/para director.",
        prov("Rule D, then each group read by SMARTS against the Unit 3 table", CH_AMINE, GROUP_CONV),
        lead(S["nitrobenzene"], "nitrobenzene", "Fe, HCl"), concepts=AMINE + EWG, convention=GROUP_CONV)

    phbr = "Brc1ccccc1"
    p = route(phbr, ["NO2", "reduce"])
    pick(node, "u10-no-route", "Bromobenzene goes through HNO₃ with H₂SO₄, then Sn with HCl. Pick the product.",
         [o("para", p, "4-bromoaniline", "Br directs the NO₂ ortho and para, para mostly. Sn with HCl then reduces it to NH₂."),
          o("meta", "Nc1cccc(Br)c1", "3-bromoaniline", "Br is an ortho/para director, so the NO₂ does not go meta to it."),
          o("nitro", eas_mono(phbr, "NO2"), "1-bromo-4-nitrobenzene", "1-Bromo-4-nitrobenzene is the halfway point. Sn and HCl go on to reduce the NO₂ to NH₂.")],
         [p] if p else None, "para", "Nitrate where the ring directs, then reduce. Reduction does not move the N, which means the NH₂ lands where the NO₂ went.",
         prov("EAS position counted by RDKit, then Rule D", CH_AMINE, EAS_CONV + "; " + NITRO_CONV),
         lead(phbr, "bromobenzene", "HNO₃, H₂SO₄; Sn, HCl"), level=2, concepts=AMINE + SYN + EAS, convention=EAS_CONV)

    target = "Nc1cccc(Br)c1"
    orders = {"nbr": ["NO2", "Br", "reduce"], "brn": ["Br", "NO2", "reduce"], "nrb": ["NO2", "reduce", "Br"]}
    ask(node, "u10-no-order", "Benzene must become 3-bromoaniline. Put the steps in order.",
        [("nbr", "Nitrate, brominate, reduce", "NO₂ goes on first, so it sends the Br meta. Reducing last turns NO₂ into NH₂, meta to Br."),
         ("brn", "Brominate, nitrate, reduce", "Br goes on first, which sends the NO₂ para. The route ends at 4-bromoaniline."),
         ("nrb", "Nitrate, reduce, brominate", "Reducing first gives aniline. Br₂ then takes all three ortho and para C-H to make 2,4,6-tribromoaniline.")],
        {k: route("c1ccccc1", v) for k, v in orders.items()}, canon(target), "nbr",
        "While the group is still NO₂, it directs meta. Brominate then, and reduce last, because NH₂ would send the Br ortho/para.",
        prov("each order run step by step: EAS position counted by RDKit, Rule D", CH_AMINE, EAS_CONV),
        lead(target, "3-bromoaniline", "the target"),
        brief="Nitrate = HNO₃, H₂SO₄. Brominate = Br₂, FeBr₃. Reduce = Sn, HCl.",
        level=2, concepts=AMINE + SYN + EAS, convention=EAS_CONV)


# ---------------------------------------------------------------------------
# u10-diazonium
# ---------------------------------------------------------------------------

def node_diazonium() -> None:
    node = "u10-diazonium"
    p = diazotise(S["aniline"])
    pick(node, "u10-dz-meet", "Choose what cold NaNO₂ and HCl turn aniline's NH₂ into.",
         [o("dz", p, "benzenediazonium", "The NH₂ becomes N≡N⁺ on the same ring carbon, which is the diazonium ion."),
          o("nitro", S["nitrobenzene"], "nitrobenzene", "NaNO₂ turns NH₂ into N≡N⁺. It does not oxidise the N to NO₂."),
          o("phenol", S["phenol"], "phenol", "Phenol forms only if the diazonium salt is later warmed in water.")],
         [p], "dz", "Ar-NH₂ with NaNO₂ and HCl at 0 to 5 °C gives Ar-N₂⁺. The cold matters because the salt falls apart when warm.",
         prov("Rule Z, diazotisation", CH_AMINE, DIAZO_CONV), lead(S["aniline"], "aniline", "NaNO₂, HCl, 0 to 5 °C"),
         level=0, concepts=DIAZO, convention=DIAZO_CONV)

    p = diazotise(S["toluidine"])
    pick(node, "u10-dz-tol", "4-Methylaniline gets cold NaNO₂ and HCl. Find what sits para to the methyl afterwards.",
         [o("dz", p, "4-methylbenzenediazonium", "Only the NH₂ changes, which leaves the methyl para to the new N≡N⁺."),
          o("lost", BZN2, "benzenediazonium", "Nothing in these conditions touches the methyl, but this ring has lost it."),
          o("nitro", S["pnt"], "1-methyl-4-nitrobenzene", "The N becomes N≡N⁺ and is not oxidised to NO₂.")],
         [p], "dz", "NaNO₂ and HCl react with the NH₂ and nothing else, so the methyl rides along, still para to the new N≡N⁺.", prov("Rule Z, diazotisation", CH_AMINE, DIAZO_CONV),
         lead(S["toluidine"], "4-methylaniline", "NaNO₂, HCl, 0 to 5 °C"), concepts=DIAZO, convention=DIAZO_CONV)

    opts = {"br": "Nc1ccc(Br)cc1", "nme": "CNc1ccccc1", "chx": S["chxa"], "nme2": S["dma"]}
    hits = [s for s in opts.values() if diazotise(s) is not None]
    pick(node, "u10-dz-which", "Spot the amine that NaNO₂ and HCl turn into an aryl diazonium salt.",
         [o("br", opts["br"], "4-bromoaniline", "Its primary NH₂ sits on a ring, so both N-H can go to leave Ar-N≡N⁺."),
          o("nme", opts["nme"], "N-methylaniline", "A secondary amine has only one N-H, but reaching N≡N⁺ takes two."),
          o("chx", opts["chx"], "cyclohexanamine", "An alkyl diazonium ion is never kept as a salt, because it loses N₂ almost at once."),
          o("nme2", opts["nme2"], "N,N-dimethylaniline", "A tertiary amine has no N-H at all, which rules out N≡N⁺.")],
         hits, "br", "Reaching N≡N⁺ takes two N-H, so the amine has to be primary. It also has to sit on an aromatic ring. An alkyl diazonium ion, like the one cyclohexanamine would give, loses N₂ almost at once, while the aryl salt lasts long enough to use.",
         prov("Rule Z SMARTS, primary aryl NH₂ only", CH_AMINE, DIAZO_CONV), lead(S["aniline"], "aniline", "NaNO₂, HCl"),
         concepts=DIAZO + AMINE, convention=DIAZO_CONV)

    leave = byproduct([BZN2, "[Cl-]"], ["Clc1ccccc1"], {"n2": "N#N", "nh3": "N", "no2": "O=N[O-]"})
    ask(node, "u10-dz-leaves", "Benzenediazonium becomes chlorobenzene. Pick what leaves.",
        [("n2", "N₂ gas", "Both N atoms leave together as N₂, a very stable molecule, which makes the group a very good leaving group."),
         ("nh3", "NH₃", "NH₃ would need three H the diazonium group does not have."),
         ("no2", "Nitrite, NO₂⁻", "The diazonium N carries no O. Nitrite was the reagent that made the salt.")],
        {"n2": "n2", "nh3": "nh3", "no2": "no2"}, leave, "n2",
        "N₂ is so stable that it leaves easily. That lets Ar-N₂⁺ swap it for a new group.",
        prov("atom and charge balance on the substitution", CH_AMINE), lead(BZN2, "benzenediazonium", "CuCl"), concepts=DIAZO,
        tiles={"n2": oc.small("n2"), "nh3": oc.small("ammonia"), "no2": oc.small("nitrite")})

    ask(node, "u10-dz-bond", "In Ar-N₂⁺ two N atoms bond to each other. Decide what kind of bond joins them.",
        [("triple", "A triple bond", "In N≡N⁺ the inner N, with four bonds, carries the + charge. The outer N keeps a lone pair."),
         ("double", "A double bond", "N=N is the azo dye link, made only after coupling."),
         ("single", "A single bond", "N-N single is a hydrazine. The two N of a diazonium ion hold together much more tightly.")],
        {"triple": 3, "double": 2, "single": 1}, bond_order_nn(BZN2), "triple",
        "A diazonium group is N≡N⁺, the same bond as in N₂ itself. When it goes, N₂ leaves in one piece.", prov("bond order read off the RDKit graph", CH_AMINE),
        lead(BZN2, "benzenediazonium", "Ar-N₂⁺"), concepts=DIAZO)

    target = diazotise("Nc1ccc(Cl)cc1")
    opts = {"p": "Nc1ccc(Cl)cc1", "m": "Nc1cccc(Cl)c1", "nme": "CNc1ccc(Cl)cc1"}
    hits = [s for s in opts.values() if diazotise(s) == target]
    pick(node, "u10-dz-retro", "NaNO₂ and HCl made this diazonium salt. Work back to the amine.",
         [o("p", opts["p"], "4-chloroaniline", "The N≡N⁺ sits where the NH₂ was, para to the Cl."),
          o("m", opts["m"], "3-chloroaniline", "3-Chloroaniline has the Cl meta to the N, but diazotisation moves nothing."),
          o("nme", opts["nme"], "4-chloro-N-methylaniline", "A secondary amine cannot become N≡N⁺.")],
         hits, "p", "Diazotisation changes the N but leaves it on the same carbon. To work back, put NH₂ where the N≡N⁺ is.", prov("Rule Z run forward on each option", CH_AMINE, DIAZO_CONV),
         lead(target, "4-chlorobenzenediazonium", "the diazonium salt"), concepts=DIAZO, convention=DIAZO_CONV)

    p = replace_n2(diazotise(S["aniline"]), "H2O, heat")
    pick(node, "u10-dz-warm", "Mix aniline with NaNO₂ and HCl at 40 °C in water. Find the main product.",
         [o("oh", p, "phenol", "Warm, the diazonium salt loses N₂ as fast as it forms. Water then takes that ring carbon to give phenol."),
          o("dz", BZN2, "benzenediazonium", "The salt is kept only at 0 to 5 °C. At 40 °C in water it does not last."),
          o("cl", "Clc1ccccc1", "chlorobenzene", "Cl⁻ is only the counter-ion, so without CuCl water is what replaces the N₂.")],
         [p] if p else None, "oh", "Keep it cold. A warm diazonium salt in water turns into the phenol, so the salt is kept at 0 to 5 °C.",
         prov("Rule Z, then water on the diazonium salt", CH_AMINE, WARM_CONV), lead(S["aniline"], "aniline", "NaNO₂, HCl, 40 °C"),
         level=2, concepts=DIAZO, convention=WARM_CONV)

    nme = "CNc1ccccc1"
    p = only(products(NITROSO, nme), "nitrosation of N-methylaniline")
    pick(node, "u10-dz-nitroso", "N-Methylaniline reacts with cold NaNO₂ and HCl. Show where the N=O ends up.",
         [o("nno", p, "N-methyl-N-phenylnitrous amide", "N=O takes the place of its one N-H. With no second N-H to lose, it stops at this N-nitrosamine.",
            text="PhN(CH₃)-N=O"),
          o("dz", BZN2, "benzenediazonium", "The N can never reach N≡N⁺, because the N-CH₃ bond does not break."),
          o("ring", "CNc1ccc(N=O)cc1", "N-methyl-4-nitrosoaniline", "The N=O goes on in place of the N-H. The ring is left alone.")],
         [p] if p else None, "nno", "A secondary amine has only one N-H, and getting to a diazonium salt takes a second. So NaNO₂ and HCl stop at R₂N-N=O.",
         prov("N-nitrosation edit on the one N-H", CH_AMINE, NITROSO_CONV), lead(nme, "N-methylaniline", "NaNO₂, HCl, 0 to 5 °C"),
         level=2, concepts=DIAZO + AMINE, convention=NITROSO_CONV)


# ---------------------------------------------------------------------------
# u10-diazo-sub
# ---------------------------------------------------------------------------

def node_diazo_sub() -> None:
    node = "u10-diazo-sub"
    p = replace_n2(BZN2, "CuCN")
    pick(node, "u10-ds-meet", "Add CuCN to benzenediazonium and pick the product.",
         [o("cn", p, "benzonitrile", "N₂ leaves, then the copper salt delivers CN to that ring carbon."),
          o("cl", "Clc1ccccc1", "chlorobenzene", "The Cl⁻ counter-ion is not the reagent, since the copper salt sets the group."),
          o("oh", S["phenol"], "phenol", "OH needs warm water, but the reagent here is CuCN.")],
         [p], "cn", "Which group replaces N₂ depends on the copper salt. CuCN brings CN, and Ar-N₂⁺ becomes Ar-CN.", prov("Rule Z, the reagent table", CH_AMINE, SAND_CONV),
         lead(BZN2, "benzenediazonium", "CuCN"), level=0, concepts=DIAZO, convention=SAND_CONV)

    me = diazotise(S["toluidine"])
    p = replace_n2(me, "KI")
    pick(node, "u10-ds-ki", "Name the group KI puts where the N₂ of 4-methylbenzenediazonium was.",
         [o("i", p, "1-iodo-4-methylbenzene", "Iodide replaces N₂ directly, without any copper."),
          o("oh", "Cc1ccc(O)cc1", "4-methylphenol", "4-Methylphenol is the warm water product, but this reaction has no water in it."),
          o("h", "Cc1ccccc1", "toluene", "Toluene is what H₃PO₂ gives, by putting H where the N₂ was.")],
         [p], "i", "KI on Ar-N₂⁺ gives Ar-I. Iodide replaces N₂ on its own, which is why it needs no copper.", prov("Rule Z, the reagent table", CH_AMINE, SAND_CONV),
         lead(me, "4-methylbenzenediazonium", "KI"), concepts=DIAZO, convention=SAND_CONV)

    p = replace_n2(me, "H3PO2")
    pick(node, "u10-ds-h", "H₃PO₂ reacts with 4-methylbenzenediazonium. Pick the compound left behind.",
         [o("h", p, "toluene", "H₃PO₂ replaces N₂ with H, so the N is gone from the ring altogether."),
          o("nh2", S["toluidine"], "4-methylaniline", "H₃PO₂ does not give the NH₂ back, because it removes the N."),
          o("oh", "Cc1ccc(O)cc1", "4-methylphenol", "OH comes from warm water, whereas H₃PO₂ delivers H.")],
         [p], "h", "H₃PO₂ deletes the group outright. That means an NH₂ can do a job as a temporary director and then be taken off.",
         prov("Rule Z, the reagent table", CH_AMINE, SAND_CONV), lead(me, "4-methylbenzenediazonium", "H₃PO₂"),
         concepts=DIAZO, convention=SAND_CONV)

    nd = diazotise("Nc1cccc([N+](=O)[O-])c1")
    p = replace_n2(nd, "H2O, heat")
    pick(node, "u10-ds-oh", "Warming 3-nitrobenzenediazonium in water swaps out the N₂. Pick what goes in.",
         [o("oh", p, "3-nitrophenol", "Water replaces N₂ with OH. The nitro group stays meta to it."),
          o("nh2", "Nc1cccc([N+](=O)[O-])c1", "3-nitroaniline", "The NH₂ does not come back, since water gives OH."),
          o("h", S["nitrobenzene"], "nitrobenzene", "Nitrobenzene is the H₃PO₂ product, with H where the N₂ was.")],
         [p], "oh", "Once N₂ has left, water is the nucleophile on hand. Warm water on Ar-N₂⁺ gives a phenol.", prov("Rule Z, the reagent table", CH_AMINE, SAND_CONV),
         lead(nd, "3-nitrobenzenediazonium", "H₂O, heat"), concepts=DIAZO, convention=SAND_CONV)

    tri = brominate_op(S["aniline"], "all")
    p = replace_n2(diazotise(tri), "H3PO2")
    pick(node, "u10-ds-route", "Aniline gets excess Br₂, then NaNO₂ with HCl, then H₃PO₂. Show where the Br end up.",
         [o("135", p, "1,3,5-tribromobenzene", "NH₂ sends Br to both ortho carbons and the para carbon. Then the N comes off, so three Br are left, each meta to the others."),
          o("124", "Brc1ccc(Br)c(Br)c1", "1,2,4-tribromobenzene", "No direct bromination of benzene puts Br there. The NH₂ set every position."),
          o("one", "Brc1ccccc1", "bromobenzene", "Excess Br₂ on aniline takes all three ortho and para positions.")],
         [p], "135", "Use NH₂ as a temporary director. It places the groups and is then deleted, which is how three Br end up meta to each other.",
         prov("ortho and para counted by RDKit, Rule Z, then the reagent table", CH_AMINE, OP_CONV + "; " + SAND_CONV),
         lead(S["aniline"], "aniline", "Br₂, NaNO₂ and HCl, H₃PO₂"), level=2, concepts=DIAZO + SYN + EAS, convention=OP_CONV)

    target = "Oc1cccc(Br)c1"
    orders = {"nbr": ["NO2", "Br", "reduce", "diazotise", "H2O, heat"],
              "brn": ["Br", "NO2", "reduce", "diazotise", "H2O, heat"],
              "nrb": ["NO2", "reduce", "Br", "diazotise", "H2O, heat"]}
    ask(node, "u10-ds-order", "Benzene must become 3-bromophenol. Choose the order of steps.",
        [("nbr", "Nitrate, brominate, reduce, diazotise, warm", "NO₂ sends the Br meta. It then becomes NH₂, then N₂⁺, then OH, which leaves the OH meta to the Br."),
         ("brn", "Brominate, nitrate, reduce, diazotise, warm", "Br first sends the NO₂ para, so the OH ends para to Br in 4-bromophenol."),
         ("nrb", "Nitrate, reduce, brominate, diazotise, warm", "Free aniline takes three Br, so the route ends at 2,4,6-tribromophenol.")],
        {k: route("c1ccccc1", v) for k, v in orders.items()}, canon(target), "nbr",
        "There is no way to put OH straight onto the meta carbon. Place a NO₂ first, since it directs meta, then turn it into OH through N₂⁺.",
        prov("each order run step by step: EAS position counted by RDKit, Rule D, Rule Z, the reagent table", CH_AMINE,
             EAS_CONV + "; " + SAND_CONV),
        lead(target, "3-bromophenol", "the target"),
        brief="Nitrate = HNO₃, H₂SO₄. Brominate = Br₂, FeBr₃. Reduce = Sn, HCl. Diazotise = NaNO₂, HCl. Warm = H₂O, heat.",
        level=2, concepts=DIAZO + SYN + EAS, convention=EAS_CONV)

    rows = [("cucl", "CuCl", "chlorobenzene", "Copper chloride delivers Cl, the Sandmeyer reaction."),
            ("cubr", "CuBr", "bromobenzene", "Copper bromide delivers Br."),
            ("cucn", "CuCN", "benzonitrile", "Copper cyanide delivers CN, a new C-C bond."),
            ("ki", "KI", "iodobenzene", "Iodide needs no copper."),
            ("hbf4", "HBF₄, heat", "fluorobenzene", "On heating, the tetrafluoroborate salt loses N₂ and BF₃, which leaves F on the ring."),
            ("h3po2", "H₃PO₂", "benzene", "H₃PO₂ replaces N₂ with H.")]
    keys = {"cucl": "CuCl", "cubr": "CuBr", "cucn": "CuCN", "ki": "KI", "hbf4": "HBF4, heat", "h3po2": "H3PO2"}
    label_of = {opsin_smiles(name): name[0].upper() + name[1:] for _, _, name, _ in rows}
    pairs = [(pid, left, name[0].upper() + name[1:], why, label_of.get(replace_n2(BZN2, keys[pid]) or "")) for pid, left, name, why in rows]
    match(node, "u10-ds-match", "Match each reagent to what it makes from benzenediazonium.",
          "Each reagent swaps N₂ for a different group. You learn this list one member at a time.", pairs,
          "Copper brings in Cl, Br or CN. KI brings in I, HBF₄ with heat gives F, and H₃PO₂ gives H. Each works because N₂ leaves and the reagent supplies what takes its place.",
          prov("Rule Z run per reagent, product read against OPSIN", CH_AMINE, SAND_CONV), DIAZO)


# ---------------------------------------------------------------------------
# u10-acyl-protect
# ---------------------------------------------------------------------------

def node_acyl_protect() -> None:
    node = "u10-acyl-protect"
    p = acylate(S["aniline"])
    pick(node, "u10-ap-meet", "Aniline has a ring and an NH₂. Decide where acetic anhydride puts its acetyl group.",
         [o("amide", p, "N-phenylacetamide", "The N lone pair attacks the anhydride. N gains an acetyl group, which makes it an amide."),
          o("ring", "CC(=O)c1ccc(N)cc1", "1-(4-aminophenyl)ethan-1-one", "The N is a far better nucleophile than the ring, so the acetyl goes on N."),
          o("ester", "CC(=O)Oc1ccccc1", "phenyl acetate", "An ester would need an O to acylate, but aniline has none.")],
         [p], "amide", "Ac₂O reacts at the N because N is the best nucleophile in the molecule. Ar-NH₂ becomes Ar-NHAc.", prov("N acylation edit", CH_AMINE),
         lead(S["aniline"], "aniline", "Ac₂O"), level=0, concepts=PROT + AMINE)

    p = brominate_op(S["aniline"], "all")
    pick(node, "u10-ap-over", "Add excess Br₂ to aniline. Count the Br that go on, and say where.",
         [o("tri", p, "2,4,6-tribromoaniline", "NH₂ activates the ring so strongly that Br goes on at every ortho and para C-H."),
          o("mono", "Nc1ccc(Br)cc1", "4-bromoaniline", "Stopping at one Br is what the acetyl protection is for. Free aniline runs on."),
          o("meta", "Nc1cccc(Br)c1", "3-bromoaniline", "NH₂ directs ortho and para, which leaves meta untouched.")],
         [p], "tri", "Free aniline will not stop at one Br. Its NH₂ pushes its lone pair straight into the ring, which leaves the ring too activated to stop.",
         prov("ortho and para counted by RDKit", CH_AMINE, OP_CONV), lead(S["aniline"], "aniline", "excess Br₂"),
         concepts=PROT + EAS, convention=OP_CONV)

    p = brominate_op(S["acetanilide"], "para")
    pick(node, "u10-ap-para", "N-Phenylacetamide reacts with Br₂. Choose the major product.",
         [o("para", p, "N-(4-bromophenyl)acetamide", "NHAc still directs ortho and para, but more gently. The bulky group favours para, so one Br goes on there."),
          o("tri", "CC(=O)Nc1c(Br)cc(Br)cc1Br", "N-(2,4,6-tribromophenyl)acetamide", "Sharing the lone pair with C=O calms the ring, so it stops at one Br."),
          o("meta", "CC(=O)Nc1cccc(Br)c1", "N-(3-bromophenyl)acetamide", "NHAc is an ortho/para director, as NH₂ is.")],
         [p], "para", "Sharing the N lone pair with the C=O calms the ring down, so protected aniline brominates once, para.",
         prov("para position counted by RDKit", CH_AMINE, OP_CONV), lead(S["acetanilide"], "N-phenylacetamide", "Br₂"),
         concepts=PROT + EAS, convention=OP_CONV)

    p = deacylate(brominate_op(acylate(S["aniline"]), "para"))
    pick(node, "u10-ap-route", "Run aniline through Ac₂O, then Br₂, then H₃O⁺ with heat. Work out the product.",
         [o("para", p, "4-bromoaniline", "Protect, brominate once para, then hydrolyse the amide back to NH₂."),
          o("tri", "Nc1c(Br)cc(Br)cc1Br", "2,4,6-tribromoaniline", "2,4,6-Tribromoaniline is what happens without the acetyl step."),
          o("amide", "CC(=O)Nc1ccc(Br)cc1", "N-(4-bromophenyl)acetamide", "The amide does not survive the last step, where hot acid removes the acetyl group.")],
         [p], "para", "Protect the N, run the reaction, then take the protecting group off, so the ring reacts once and the NH₂ comes back at the end.",
         prov("acylation, para bromination, then amide hydrolysis", CH_AMINE, OP_CONV), lead(S["aniline"], "aniline", "Ac₂O; Br₂; H₃O⁺, heat"),
         level=2, concepts=PROT + SYN, convention=OP_CONV)

    ask(node, "u10-ap-why", "Explain why the acetyl group calms the aniline ring.",
        [("shared", "The C=O shares the N lone pair", "Less of the lone pair pushes into the ring because the amide C=O pulls on it."),
         ("removed", "Acetyl removes the N lone pair", "The lone pair is still on N, but it is now spread over N and the C=O."),
         ("meta", "Acetyl makes N a meta director", "NHAc still directs ortho and para. It is only less activating.")],
        {"shared": "amide", "removed": "none", "meta": "meta"}, n_class(S["acetanilide"], the_n(S["acetanilide"])), "shared",
        "Protection works because the C=O shares the lone pair. It is still on N, so NHAc directs the same way as NH₂.",
        prov("Rule L, the amide class", CH_AMINE, RING_CONV), lead(S["acetanilide"], "N-phenylacetamide", "acetanilide"),
        concepts=PROT + RES, convention=RING_CONV)

    p = deacylate(eas_mono(acylate(S["aniline"]), "NO2"))
    pick(node, "u10-ap-nitro", "Treat aniline with Ac₂O, then HNO₃ with H₂SO₄, then H₃O⁺ with heat. Find the product.",
         [o("para", p, "4-nitroaniline", "Protect as NHAc, nitrate once para, then hydrolyse the amide back to NH₂."),
          o("amide", "CC(=O)Nc1ccc([N+](=O)[O-])cc1", "N-(4-nitrophenyl)acetamide", "In the last step, hot acid hydrolyses the amide, taking the acetyl group off."),
          o("meta", "Nc1cccc([N+](=O)[O-])c1", "3-nitroaniline", "NHAc directs ortho and para, so it never gives the meta product.")],
         [p] if p else None, "para", "Protect the N, nitrate para, then remove the protecting group. The acetyl is there so the ring reacts once and in one place.",
         prov("acylation, para nitration, then amide hydrolysis", CH_AMINE, EAS_CONV),
         lead(S["aniline"], "aniline", "Ac₂O; HNO₃, H₂SO₄; H₃O⁺, heat"), level=2, concepts=PROT + SYN + EAS, convention=EAS_CONV)

    cards = [
        ("anil", "Aniline", S["aniline"], "aniline", "A free N lone pair pushes straight into the ring, which makes this the most activated."),
        ("acet", "Acetanilide", S["acetanilide"], "N-phenylacetamide", "The C=O takes a share of the lone pair, so it activates less."),
        ("bz", "Benzene", "c1ccccc1", "benzene", "It has no group to push or pull electrons."),
        ("nitro", "Nitrobenzene", S["nitrobenzene"], "nitrobenzene", "NO₂ pulls electron density out, which deactivates the ring."),
    ]
    ladder(node, "u10-ap-ladder", cards, ring_rank,
           "Rank by how fast each ring reacts with Br₂, fastest first.",
           "Follow the N lone pair. It is free, shared with C=O, absent, or replaced by a group that pulls.",
           "ring_activation", ("Most activated", "Least activated"),
           "Rank by ring activation toward EAS, most activated first. The four rings are aniline, acetanilide, benzene, nitrobenzene.",
           ("Aniline reacts fastest, then acetanilide, then benzene, with nitrobenzene slowest.", "Acetylation turns the strongest activator into a moderate one, because the C=O now shares the N lone pair.",
            "Ask how much N lone pair reaches the ring, since that lone pair is what activates it."),
           [("reversed", ["nitro", "bz", "acet", "anil"], "ordering_is_reversed",
             ("This order reads the ladder from the bottom.", "Nitro deactivates, whereas NH₂ activates most.", "Put aniline first.")),
            ("acet-anil", ["acet", "anil", "bz", "nitro"], "ordering_one_adjacent_pair_swapped",
             ("This order puts acetanilide above aniline.", "Sharing the lone pair with C=O lowers the push into the ring.", "Compare a free NH₂ with NHAc."))],
           "Protecting the N moves aniline one rung down the ladder. That means the calmer ring stops after one bromination.",
           prov("ring_rank rule per card", CH_AMINE, RING_CONV), EWG + PROT, "amines")


# ---------------------------------------------------------------------------
# u10-direct-alk (branch)
# ---------------------------------------------------------------------------

def node_direct_alk() -> None:
    node = "u10-direct-alk"
    run = exhaust(S["nh3"], S["etbr"])
    pick(node, "u10-da-meet", "Mix NH₃ with excess bromoethane. Decide where the alkylation ends.",
         [o("quat", run[-1], "tetraethylazanium", "Each new amine is still a nucleophile, so alkylation runs on until N carries four ethyls with no lone pair left.", text="(CH₃CH₂)₄N⁺, the quaternary salt"),
          o("one", run[0], "ethanamine", "Ethylamine is the first product, but it keeps reacting with the excess bromoethane."),
          o("three", run[2], "N,N-diethylethanamine", "Triethylamine still has a lone pair, which takes one more ethyl.")],
         [run[-1]], "quat", "Every amine the reaction makes is still a nucleophile. With excess R-X, direct alkylation of NH₃ keeps going all the way to the quaternary salt.",
         prov("Rule S repeated until N has no lone pair", CH_AMINE, OVERALK_CONV), lead(S["etbr"], "bromoethane", "NH₃, excess CH₃CH₂Br"),
         level=0, concepts=AMINE, convention=OVERALK_CONV)

    keeps = alkylate_n(run[0], S["etbr"]) is not None
    ask(node, "u10-da-why", "Say why NH₃ and bromoethane give a mixture of amines.",
        [("nu", "The product amine is still a nucleophile", "Ethylamine has a lone pair and N-H, so it competes with NH₃ for the bromoethane."),
         ("none", "NH₃ is not a nucleophile", "NH₃ does attack bromoethane. The trouble is that its product attacks too."),
         ("elim", "Bromoethane eliminates instead", "Elimination is minor with a primary halide and a weak base.")],
        {"nu": True, "none": "none", "elim": "elim"}, keeps, "nu",
        "Over alkylation happens because every amine product is another nucleophile.",
        prov("Rule S run on the first product", CH_AMINE, OVERALK_CONV), lead(run[0], "ethanamine", "the first product"),
        concepts=AMINE, convention=OVERALK_CONV)

    ask(node, "u10-da-count", "NH₃ reacts with excess bromoethane. Count the N products it can make.",
        [("four", "Four", "Every stage forms, from primary amine through to the quaternary salt, because each step adds one N-C bond."),
         ("two", "Two", "It does not stop at two, since each product has a lone pair until the fourth."),
         ("one", "One", "One clean product is what Gabriel and the azide route are for.")],
        {"four": 4, "two": 2, "one": 1}, len(run), "four", "N takes one carbon at a time until it has four. One NH₃ can end in any of four products as a result.",
        prov("Rule S repeated, products counted", CH_AMINE, OVERALK_CONV), lead(S["etbr"], "bromoethane", "NH₃, excess CH₃CH₂Br"),
        concepts=AMINE, convention=OVERALK_CONV)

    q = exhaust(S["chxa"], METHYL_I)
    pick(node, "u10-da-mei", "Cyclohexanamine reacts with excess CH₃I. Count the methyls its N ends up carrying.",
         [o("quat", q[-1], "N,N,N-trimethylcyclohexanaminium", "Three methyls go on, one per step, until the N has four carbons and a + charge."),
          o("one", q[0], "N-methylcyclohexanamine", "One methyl is only the first step, because excess CH₃I keeps going."),
          o("two", q[1], "N,N-dimethylcyclohexanamine", "The tertiary amine still has a lone pair for one more CH₃.")],
         [q[-1]], "quat", "As long as the N has a lone pair it keeps attacking CH₃I. So excess CH₃I runs all the way to R-N(CH₃)₃⁺, exhaustive methylation.",
         prov("Rule S repeated with CH₃I", CH_AMINE, OVERALK_CONV), lead(S["chxa"], "cyclohexanamine", "excess CH₃I"),
         concepts=AMINE, convention=OVERALK_CONV)

    tea = "CCN(CC)CC"
    p = alkylate_n(tea, S["etbr"])
    pick(node, "u10-da-tert", "Triethylamine has no N-H left. Mix it with bromoethane and decide what happens.",
         [o("quat", p, "tetraethylazanium", "No N-H, but the lone pair is still there, so it takes a fourth ethyl.", text="(CH₃CH₂)₄N⁺"),
          o("none", tea, "N,N-diethylethanamine", "A tertiary amine is still a nucleophile, so it does react."),
          o("ene", "C=C", "ethene", "Elimination needs a strong base and a hindered halide. Here N attacks carbon.")],
         [p], "quat", "After one alkylation a tertiary amine's N has no lone pair left. Since it has nothing left to attack with, it stops at the quaternary salt.",
         prov("Rule S", CH_AMINE, OVERALK_CONV), lead(tea, "N,N-diethylethanamine", "CH₃CH₂Br"),
         concepts=AMINE, convention=OVERALK_CONV)

    opts = {"tert": S["me2chxa"], "prim": S["chxa"], "sec": S["mechxa"]}
    once = [s for s in opts.values() if len(exhaust(s, METHYL_I)) == 1]
    pick(node, "u10-da-once", "Spot the amine that CH₃I can alkylate only once.",
         [o("tert", opts["tert"], "N,N-dimethylcyclohexanamine", "No N-H is left, so one CH₃ takes it straight to the quaternary salt."),
          o("prim", opts["prim"], "cyclohexanamine", "With two N-H and a lone pair it can take three methyls."),
          o("sec", opts["sec"], "N-methylcyclohexanamine", "With one N-H and a lone pair it can take two methyls.")],
         once, "tert", "Count the N-H, then add one for the lone pair, because each N-H can be swapped for a carbon and the lone pair takes the last one.",
         prov("Rule S repeated, steps counted", CH_AMINE, OVERALK_CONV), lead("CI", "iodomethane", "CH₃I"),
         concepts=AMINE, convention=OVERALK_CONV)


# ---------------------------------------------------------------------------
# u10-gabriel (branch)
# ---------------------------------------------------------------------------

def node_gabriel() -> None:
    node = "u10-gabriel"
    nbn, bn = gabriel(S["bnbr"])
    pick(node, "u10-gb-meet", "Phthalimide gets KOH, then benzyl bromide. Name the group its N carries afterwards.",
         [o("nalk", nbn, "2-benzylisoindole-1,3-dione", "The phthalimide anion's N attacks the CH₂Br carbon, which puts a benzyl on N."),
          o("amine", bn, "phenylmethanamine", "The amine comes free only in the next step, with hydrazine."),
          o("none", PHTHALIMIDE, "isoindole-1,3-dione", "The SN2 does happen, because the deprotonated N is a good nucleophile.")],
         [nbn], "nalk", "Step one makes the N-alkyl phthalimide. Once deprotonated, the N does an SN2 on the halide and takes its alkyl group.", prov("Rule S, phthalimide", CH_AMINE, SN2_CONV),
         lead(PHTHALIMIDE, "isoindole-1,3-dione", "KOH, then PhCH₂Br"), level=0, concepts=AMINE, convention=SN2_CONV)

    pick(node, "u10-gb-free", "2-Benzylisoindole-1,3-dione reacts with hydrazine, N₂H₄. Pick the amine that comes free.",
         [o("amine", bn, "phenylmethanamine", "Both C(=O)-N bonds are cut, so the N leaves with its one benzyl as PhCH₂NH₂."),
          o("di", "c1ccc(CNCc2ccccc2)cc1", "N-benzyl-1-phenylmethanamine", "No second benzyl is possible, because the phthalimide N could take only one alkyl."),
          o("tol", "Cc1ccccc1", "toluene", "The C-N bond to the benzyl is kept. The bonds cut are the ones to the C=O groups.")],
         [bn], "amine", "The phthalimide N only ever held one alkyl group. Step two sets it free as a primary amine, so nothing over alkylated comes with it.", prov("Rule S, the two C(=O)-N cuts", CH_AMINE),
         lead(nbn, "2-benzylisoindole-1,3-dione", "N₂H₄"), concepts=AMINE)

    cands = {"ph": "O=C1NNC(=O)c2ccccc21", "acid": "O=C(O)c1ccccc1C(=O)O", "imide": PHTHALIMIDE}
    side = byproduct([nbn, "NN"], [bn], cands)
    pick(node, "u10-gb-side", "Hydrazine frees benzylamine from N-benzylphthalimide. Choose the byproduct.",
         [o("ph", cands["ph"], "2,3-dihydrophthalazine-1,4-dione", "Both N of hydrazine bond to the two C=O carbons, closing a new six-membered ring."),
          o("acid", cands["acid"], "benzene-1,2-dicarboxylic acid", "Benzene-1,2-dicarboxylic acid is the acid hydrolysis byproduct, whereas with N₂H₄ the C=O carbons bond to N."),
          o("imide", cands["imide"], "isoindole-1,3-dione", "Phthalimide itself is not given back, because its N leaves with the benzyl.")],
         [cands[side]] if side else None, "ph", "When the amine N lets go of the two C=O carbons, the two N of hydrazine take them. Hydrazine ends up in a cyclic hydrazide.",
         prov("atom balance picks the one byproduct", CH_AMINE), lead(nbn, "2-benzylisoindole-1,3-dione", "N₂H₄"),
         concepts=AMINE)

    ask(node, "u10-gb-class", "Name the class of amine the Gabriel synthesis gives.",
        [("one", "Primary only", "The phthalimide N takes one alkyl group, then gives it up as R-NH₂."),
         ("two", "Secondary", "A second R never arrives, since the N can be alkylated only once."),
         ("mix", "A mixture", "A mixture is the direct alkylation problem, which Gabriel avoids.")],
        {"one": 1, "two": 2, "mix": "mix"}, n_carbons(bn), "one",
        "A Gabriel synthesis gives one clean primary amine, since the N can be alkylated only once.", prov("Rule S, then the C count on N", CH_AMINE),
        lead(PHTHALIMIDE, "isoindole-1,3-dione", "the phthalimide N-H"), concepts=AMINE)

    target = "NCCCc1ccccc1"
    opts = {"c3": "BrCCCc1ccccc1", "c2": "BrCCc1ccccc1", "c1": S["bnbr"]}
    hits = [s for s in opts.values() if gabriel(s)[1] == canon(target)]
    pick(node, "u10-gb-retro", "A Gabriel synthesis made 3-phenylpropan-1-amine. Pick the bromide it used.",
         [o("c3", opts["c3"], "(3-bromopropyl)benzene", "Its C-Br carbon becomes the CH₂ on N, three carbons from the ring."),
          o("c2", opts["c2"], "(2-bromoethyl)benzene", "(2-Bromoethyl)benzene gives two carbons between ring and N."),
          o("c1", opts["c1"], "(bromomethyl)benzene", "(Bromomethyl)benzene gives benzylamine, one carbon between ring and N.")],
         hits, "c3", "Gabriel swaps Br for NH₂ and adds no carbon, which means the bromide has the same skeleton as the amine.", prov("Rule S run forward on each option", CH_AMINE, SN2_CONV),
         lead(target, "3-phenylpropan-1-amine", "the target amine"), concepts=AMINE + SYN, convention=SN2_CONV)

    opts = {"p": S["bubr"], "t": "CC(C)(C)Br", "a": "Brc1ccccc1"}
    good = [s for s in opts.values() if sn2_ok(s)]
    pick(node, "u10-gb-halide", "Choose the halide the phthalimide anion substitutes well.",
         [o("p", opts["p"], "1-bromobutane", "A primary C-Br is open to backside attack, so the SN2 runs."),
          o("t", opts["t"], "2-bromo-2-methylpropane", "A tertiary carbon blocks backside attack, so the bulky anion eliminates instead."),
          o("a", opts["a"], "bromobenzene", "An aryl C-Br cannot be attacked from behind, which rules out SN2.")],
         good, "p", "Gabriel works through SN2, so it wants a primary halide.",
         prov("halide class read by RDKit", CH_AMINE, SN2_CONV), lead(PHTHALIMIDE, "isoindole-1,3-dione", "KOH, then R-Br"),
         concepts=AMINE, convention=SN2_CONV)


# ---------------------------------------------------------------------------
# u10-azide (branch)
# ---------------------------------------------------------------------------

def node_azide() -> None:
    node = "u10-azide"
    az = azide(S["bubr"])
    pick(node, "u10-az-meet", "Pick the group that replaces Br when NaN₃ reacts with 1-bromobutane.",
         [o("az", az, "1-azidobutane", "Azide displaces bromide by SN2, which makes R-N₃."),
          o("amine", "CCCCN", "butan-1-amine", "The amine needs a reduction step after this."),
          o("cn", "CCCCC#N", "pentanenitrile", "Pentanenitrile is what cyanide gives, while azide adds three N but no carbon.")],
         [az], "az", "Azide is a good SN2 nucleophile, so in step one it replaces the Br. R-Br becomes R-N₃.", prov("Rule S, azide", CH_AMINE, SN2_CONV),
         lead(S["bubr"], "1-bromobutane", "NaN₃"), level=0, concepts=AMINE, convention=SN2_CONV)

    p = azide_red(az)
    pick(node, "u10-az-red", "LiAlH₄, then water, reduces 1-azidobutane. Choose the compound that is left.",
         [o("amine", p, "butan-1-amine", "The N bonded to carbon stays, gaining two H, while the other two N leave as N₂."),
          o("long", "CCCCCN", "pentan-1-amine", "The azide route adds no carbon. Five carbons would need the nitrile route."),
          o("alc", "CCCCO", "butan-1-ol", "The C-N bond is kept, because only N-N bonds break.")],
         [p], "amine", "On reduction the N bonded to carbon stays and the other two leave as N₂. What is left is R-NH₂.", prov("Rule S, azide reduction", CH_AMINE),
         lead(az, "1-azidobutane", "LiAlH₄, then H₂O"), concepts=AMINE)

    leave = byproduct([az, "[H][H]"], [p], {"n2": "N#N", "nh3": "N", "hn3": "N=[N+]=[N-]"})
    ask(node, "u10-az-leaves", "1-Azidobutane reacts with H₂ over Pd. Pick what leaves.",
        [("n2", "N₂", "The two outer N leave together as nitrogen gas, which drives the reduction."),
         ("nh3", "NH₃", "Only one N stays on carbon. The other two leave bonded to each other."),
         ("hn3", "HN₃", "Hydrazoic acid would mean all three N leave and the amine is lost.")],
        {"n2": "n2", "nh3": "nh3", "hn3": "hn3"}, leave, "n2",
        "The two outer N are already bonded to each other. When H₂ turns R-N₃ into R-NH₂, they leave together as N₂.", prov("atom balance on the reduction", CH_AMINE),
        lead(az, "1-azidobutane", "H₂, Pd"), concepts=AMINE,
        tiles={"n2": oc.small("n2"), "nh3": oc.small("ammonia"), "hn3": oc.small("hydrazoic")})

    change = carbons(p) - carbons(S["bubr"])
    ask(node, "u10-az-count", "1-Bromobutane goes through NaN₃, then LiAlH₄. Decide what happens to the carbon count.",
        [("zero", "No change", "Azide brings only N, which leaves the amine with the halide's four carbons."),
         ("plus", "One more carbon", "An extra carbon comes from the cyanide route, but azide brings none."),
         ("minus", "One fewer carbon", "Losing a carbon is what the Hofmann rearrangement does, but nothing is lost here.")],
        {"plus": 1, "zero": 0, "minus": -1}, change, "zero",
        "The azide route keeps the carbon count, because azide brings only N.", prov("carbon counts of start and product", CH_AMINE, SN2_CONV),
        lead(S["bubr"], "1-bromobutane", "NaN₃, then LiAlH₄"), concepts=AMINE + SYN, convention=SN2_CONV)

    p = azide_red(azide(S["bnbr"]))
    pick(node, "u10-az-bn", "Follow benzyl bromide through NaN₃, then H₂ over Pd, to the product.",
         [o("amine", p, "phenylmethanamine", "Br becomes N₃, then NH₂, on the same CH₂."),
          o("long", "NCCc1ccccc1", "2-phenylethan-1-amine", "The extra CH₂ would have to come from cyanide, but azide brings no carbon."),
          o("di", "c1ccc(CNCc2ccccc2)cc1", "N-benzyl-1-phenylmethanamine", "No second benzyl adds, because the alkyl azide is not a nucleophile.")],
         [p], "amine", "Once formed, the alkyl azide is not a nucleophile, so it cannot be alkylated a second time. The azide route gives one clean primary amine.", prov("Rule S, azide then reduction", CH_AMINE, SN2_CONV),
         lead(S["bnbr"], "(bromomethyl)benzene", "NaN₃, then H₂, Pd"), concepts=AMINE, convention=SN2_CONV)

    target = "CCCCCN"
    opts = {"c5": "CCCCCBr", "c4": S["bubr"], "c6": "CCCCCCBr"}
    hits = [s for s in opts.values() if azide_red(azide(s)) == canon(target)]
    pick(node, "u10-az-retro", "The azide route made pentan-1-amine. Work back to the bromide it started from.",
         [o("c5", opts["c5"], "1-bromopentane", "It has the same five carbons, with Br where NH₂ will be."),
          o("c4", opts["c4"], "1-bromobutane", "Four carbons would need cyanide to reach five."),
          o("c6", opts["c6"], "1-bromohexane", "Six carbons is one too many, since the azide route removes none.")],
         hits, "c5", "The route changes no carbon, so working back is a swap. Put Br where the NH₂ is.", prov("azide route run forward on each option", CH_AMINE, SN2_CONV),
         lead(target, "pentan-1-amine", "the target amine"), concepts=AMINE + SYN, convention=SN2_CONV)


# ---------------------------------------------------------------------------
# u10-hofmann-r (branch)
# ---------------------------------------------------------------------------

def node_hofmann_r() -> None:
    node = "u10-hofmann-r"
    p = hofmann_r(S["benzamide"])
    pick(node, "u10-hr-meet", "Identify the amine benzamide gives with Br₂ and NaOH.",
         [o("anil", p, "aniline", "The carbonyl carbon is lost, so the ring ends up bonded straight to N."),
          o("bn", S["bzamine"], "phenylmethanamine", "Keeping the carbon as CH₂ is what LiAlH₄ reduction does. Here the carbon is lost."),
          o("acid", "O=C(O)c1ccccc1", "benzoic acid", "Hydrolysis would lose the N, but here N stays and C leaves.")],
         [p], "anil", "The carbonyl carbon is lost and R ends up bonded to N. R-C(=O)NH₂ becomes R-NH₂, one carbon shorter.", prov("Rule H, Hofmann", CH_AMINE, HOFR_CONV),
         lead(S["benzamide"], "benzamide", "Br₂, NaOH"), level=0, concepts=AMINE, convention=HOFR_CONV)

    a = "NC(=O)CCc1ccccc1"
    p = hofmann_r(a)
    pick(node, "u10-hr-chain", "Add Br₂ and NaOH to 3-phenylpropanamide and choose the amine.",
         [o("short", p, "2-phenylethan-1-amine", "The C=O carbon leaves, so two CH₂ sit between ring and N."),
          o("same", "NCCCc1ccccc1", "3-phenylpropan-1-amine", "3-Phenylpropan-1-amine keeps every carbon, which is what LiAlH₄ would do."),
          o("acid", "O=C(O)CCc1ccccc1", "3-phenylpropanoic acid", "An acid would mean losing the N, but the N stays in the product.")],
         [p], "short", "Count the carbons. The C=O carbon leaves during the rearrangement, so the amine has one fewer than the amide.", prov("Rule H, Hofmann", CH_AMINE, HOFR_CONV),
         lead(a, "3-phenylpropanamide", "Br₂, NaOH"), concepts=AMINE, convention=HOFR_CONV)

    ask(node, "u10-hr-count", "A Hofmann rearrangement takes an amide to an amine. Pick the change in carbon count.",
        [("minus", "One fewer carbon", "The carbonyl carbon leaves, so the amine is one carbon shorter."),
         ("zero", "No change", "Keeping every carbon is what amide reduction with LiAlH₄ does."),
         ("plus", "One more carbon", "Adding a carbon is the nitrile route.")],
        {"plus": 1, "zero": 0, "minus": -1}, carbons(p) - carbons(a), "minus",
        "A Hofmann rearrangement loses the C=O carbon, so the amine has one carbon fewer than the amide.", prov("carbon counts of amide and amine", CH_AMINE, HOFR_CONV),
        lead(a, "3-phenylpropanamide", "Br₂, NaOH"), concepts=AMINE, convention=HOFR_CONV)

    target = S["chxa"]
    opts = {"carb": "NC(=O)C1CCCCC1", "acet": "NC(=O)CC1CCCCC1", "nsub": "CC(=O)NC1CCCCC1"}
    hits = [s for s in opts.values() if hofmann_r(s) == canon(target)]
    pick(node, "u10-hr-retro", "A Hofmann rearrangement made cyclohexanamine. Find the amide it came from.",
         [o("carb", opts["carb"], "cyclohexanecarboxamide", "Its C=O carbon is lost, leaving the ring carbon bonded straight to N."),
          o("acet", opts["acet"], "2-cyclohexylacetamide", "2-Cyclohexylacetamide would leave a CH₂ between ring and N."),
          o("nsub", opts["nsub"], "N-cyclohexylacetamide", "Its N has only one H, so it is not a C(=O)NH₂ and does not rearrange.")],
         hits, "carb", "The rearrangement removed one carbon, the C(=O). So to work back, put a C(=O) between the carbon and the N.",
         prov("Rule H run forward on each option", CH_AMINE, HOFR_CONV), lead(target, "cyclohexanamine", "the target amine"),
         concepts=AMINE + SYN, convention=HOFR_CONV)

    a = "CCCCC(N)=O"
    p = hofmann_r(a)
    pick(node, "u10-hr-pent", "Pentanamide reacts with Br₂ and NaOH. Predict the amine.",
         [o("bu", p, "butan-1-amine", "The amide has five carbons but the amine has four, because the C=O carbon leaves."),
          o("pe", "CCCCCN", "pentan-1-amine", "Pentan-1-amine keeps all five carbons, but the rearrangement loses one."),
          o("acid", "CCCCC(=O)O", "pentanoic acid", "The N is kept. A carbon is what leaves.")],
         [p], "bu", "The C=O carbon leaves every time. Whatever amide you start from, the amine comes out one carbon shorter.", prov("Rule H, Hofmann", CH_AMINE, HOFR_CONV),
         lead(a, "pentanamide", "Br₂, NaOH"), concepts=AMINE, convention=HOFR_CONV)

    opts = {"nme2": "CN(C)C(=O)c1ccccc1", "bz": S["benzamide"], "ac": S["acetamide"]}
    no = [s for s in opts.values() if hofmann_r(s) is None]
    pick(node, "u10-hr-cannot", "Spot the amide that cannot do the Hofmann rearrangement.",
         [o("nme2", opts["nme2"], "N,N-dimethylbenzamide", "With no H on its N, it cannot start the rearrangement."),
          o("bz", opts["bz"], "benzamide", "It is a primary amide, C(=O)NH₂, which rearranges to aniline."),
          o("ac", opts["ac"], "acetamide", "As a primary amide it rearranges, giving methylamine.")],
         no, "nme2", "The N needs its H to start, which means only a primary amide rearranges.", prov("Rule H SMARTS needs C(=O)NH₂", CH_AMINE, HOFR_CONV),
         lead(S["benzamide"], "benzamide", "Br₂, NaOH"), concepts=AMINE, convention=HOFR_CONV)


# ---------------------------------------------------------------------------
# u10-curtius (branch)
# ---------------------------------------------------------------------------

def node_curtius() -> None:
    node = "u10-curtius"
    acyl, iso, amine = curtius(S["bzcl"])
    pick(node, "u10-cu-meet", "In step one, NaN₃ reacts with benzoyl chloride. Find what forms at the acyl carbon.",
         [o("az", acyl, "benzoyl azide", "Azide replaces Cl at the acyl carbon, which makes an acyl azide, C(=O)N₃."),
          o("amide", S["benzamide"], "benzamide", "An amide would need NH₃, but the nucleophile in this step is azide."),
          o("phaz", "[N-]=[N+]=Nc1ccccc1", "azidobenzene", "The C=O carbon is still there at this stage. It leaves in a later step.")],
         [acyl], "az", "In step one, azide replaces Cl at the acyl carbon. What forms is the acyl azide.", prov("Rule H, acyl substitution by azide", CH_AMINE),
         lead(S["bzcl"], "benzoyl chloride", "NaN₃"), level=0, concepts=AMINE)

    pick(node, "u10-cu-iso", "Heat benzoyl azide and find the organic product.",
         [o("iso", iso, "isocyanatobenzene", "As N₂ leaves, the ring moves onto N. The C=O carbon is now in N=C=O."),
          o("anil", S["aniline"], "aniline", "The amine needs water after this step."),
          o("cn", "N#Cc1ccccc1", "benzonitrile", "The O stays on the carbon, in N=C=O.")],
         [iso], "iso", "The acyl azide becomes an isocyanate because N₂ leaves on heating and the ring moves from C to N.", prov("Rule H, acyl azide to isocyanate", CH_AMINE),
         lead(acyl, "benzoyl azide", "heat"), concepts=AMINE)

    leave = byproduct([acyl], [iso], {"n2": "N#N", "nh3": "N", "hn3": "N=[N+]=[N-]"})
    ask(node, "u10-cu-leaves", "Benzoyl azide becomes isocyanatobenzene on heating. Pick what leaves.",
        [("n2", "N₂", "Two of the three azide N leave as nitrogen gas."),
         ("nh3", "NH₃", "No H is on the azide to make NH₃."),
         ("hn3", "HN₃", "One N stays in the product, so all three cannot leave.")],
        {"n2": "n2", "nh3": "nh3", "hn3": "hn3"}, leave, "n2",
        "N₂ is a very stable gas, so losing it is what drives the step.", prov("atom balance on the step", CH_AMINE),
        lead(acyl, "benzoyl azide", "heat"), concepts=AMINE,
        tiles={"n2": oc.small("n2"), "nh3": oc.small("ammonia"), "hn3": oc.small("hydrazoic")})

    side = byproduct([iso, "O"], [amine], {"co2": "O=C=O", "co": "[C-]#[O+]", "hcooh": "O=CO"})
    pick(node, "u10-cu-water", "Give the amine isocyanatobenzene makes with water.",
         [o("anil", amine, "aniline", "Water adds to N=C=O, then the carbon leaves as CO₂, so Ar-NH₂ is what remains."),
          o("amide", S["benzamide"], "benzamide", "The ring is now bonded to N, but an amide would need it bonded to the C=O carbon."),
          o("acid", "O=C(O)c1ccccc1", "benzoic acid", "The ring-N bond is kept. The carbon is what leaves.")],
         [amine] if side == "co2" else None, "anil", "The carbon between N and O is the one that leaves, as CO₂. Water turns R-N=C=O into R-NH₂ and CO₂.",
         prov("Rule H, isocyanate hydrolysis, CO₂ checked by atom balance", CH_AMINE), lead(iso, "isocyanatobenzene", "H₂O"),
         concepts=AMINE)

    ask(node, "u10-cu-count", "Benzoyl chloride goes all the way to aniline. Decide how the carbon count changes.",
        [("minus", "One fewer carbon", "The acyl carbon leaves as CO₂, as in the Hofmann rearrangement."),
         ("zero", "No change", "The C=O carbon does not stay, since it leaves as CO₂."),
         ("plus", "One more carbon", "Nothing in the sequence adds carbon.")],
        {"plus": 1, "zero": 0, "minus": -1}, carbons(amine) - carbons(S["bzcl"]), "minus",
        "The acyl carbon leaves as CO₂, which is why a Curtius, like a Hofmann, ends one carbon shorter.", prov("carbon counts of start and amine", CH_AMINE),
        lead(S["bzcl"], "benzoyl chloride", "NaN₃; heat; H₂O"), concepts=AMINE)

    target = "NC1CCCC1"
    opts = {"c5": "O=C(Cl)C1CCCC1", "c6": "O=C(Cl)C1CCCCC1", "ch2": "O=C(Cl)CC1CCCC1"}
    hits = [s for s in opts.values() if curtius(s)[2] == canon(target)]
    pick(node, "u10-cu-retro", "The Curtius route made cyclopentanamine. Choose the acid chloride.",
         [o("c5", opts["c5"], "cyclopentanecarbonyl chloride", "When its acyl carbon leaves, N ends up on the ring carbon."),
          o("c6", opts["c6"], "cyclohexanecarbonyl chloride", "Cyclohexanecarbonyl chloride gives a six-membered ring on N."),
          o("ch2", opts["ch2"], "2-cyclopentylacetyl chloride", "2-Cyclopentylacetyl chloride would leave a CH₂ between the ring and N.")],
         hits, "c5", "The route removes the acyl carbon. Work back by adding a C(=O)Cl where the N is, so that carbon goes back on.", prov("Rule H Curtius run forward on each option", CH_AMINE),
         lead(target, "cyclopentanamine", "the target amine"), concepts=AMINE + SYN)


# ---------------------------------------------------------------------------
# u10-hofmann-e (branch)
# ---------------------------------------------------------------------------

def node_hofmann_e() -> None:
    node = "u10-hofmann-e"
    q, steps = quaternary(S["pentan2amine"])
    alkenes = hofmann_e(q)
    p = least_subst(alkenes)
    pick(node, "u10-he-meet", "Treat this salt with Ag₂O, then heat. Identify the major alkene.",
         [o("one", p, "pent-1-ene", "Hydroxide takes an H from the less hindered CH₃ end, because the bulky N(CH₃)₃⁺ group crowds the inside CH₂. The result is the less substituted alkene."),
          o("two", "CC=CCC", "pent-2-ene", "Pent-2-ene is the more substituted, Zaitsev product, which a halide gives. Here it is minor."),
          o("alc", "CCCC(C)O", "pentan-2-ol", "Hydroxide acts as a base here, taking an H while heat drives the elimination.")],
         [p] if p else None, "one", "The bulky N(CH₃)₃⁺ leaves the end CH₃ as the easiest H to reach. In a Hofmann elimination the less substituted alkene wins.",
         prov("Rule E, every alkene enumerated, the least substituted picked", CH_AMINE, HOFE_CONV),
         lead(q, "N,N,N-trimethylpentan-2-aminium", "Ag₂O, H₂O, heat"), level=0, concepts=AMINE, convention=HOFE_CONV)

    ask(node, "u10-he-mei", "Pentan-2-amine is to become a quaternary salt. Count the CH₃I it takes.",
        [("three", "Three", "Two N-H to replace, then the lone pair takes a third CH₃."),
         ("two", "Two", "After two the N has no H, but it still has a lone pair for one more."),
         ("one", "One", "One CH₃ only replaces one N-H.")],
        {"three": 3, "two": 2, "one": 1}, steps, "three", "A CH₃ replaces each of its two N-H, and the lone pair takes a third. So a primary amine takes three CH₃ in all.",
        prov("Rule S repeated, steps counted", CH_AMINE, OVERALK_CONV), lead(S["pentan2amine"], "pentan-2-amine", "excess CH₃I"),
        concepts=AMINE, convention=OVERALK_CONV)

    run = exhaust(S["pentan2amine"], METHYL_I)
    pick(node, "u10-he-salt", "Choose where methylation stops when excess CH₃I goes onto pentan-2-amine.",
         [o("q", run[-1], "N,N,N-trimethylpentan-2-aminium", "Exhaustive methylation leaves N with three CH₃, the pentyl group and a + charge."),
          o("one", run[0], "N-methylpentan-2-amine", "Excess CH₃I does not stop at one."),
          o("two", run[1], "N,N-dimethylpentan-2-amine", "The lone pair is still free for a third CH₃.")],
         [run[-1]], "q", "Step one turns the N into N(CH₃)₃⁺. It is set up that way so that it can leave later as neutral N(CH₃)₃.",
         prov("Rule S repeated with CH₃I", CH_AMINE, OVERALK_CONV), lead(S["pentan2amine"], "pentan-2-amine", "excess CH₃I"),
         concepts=AMINE, convention=OVERALK_CONV)

    q2, _ = quaternary("CCC(C)(C)N")
    p2 = least_subst(hofmann_e(q2))
    pick(node, "u10-he-tert", "Give 2-methylbutan-2-amine excess CH₃I, then Ag₂O with heat. Find the major alkene.",
         [o("one", p2, "2-methylbut-1-ene", "There are six H on the two CH₃ against two on the CH₂, and the CH₃ are less hindered, so the C=C forms at the end."),
          o("two", "CC=C(C)C", "2-methylbut-2-ene", "The more substituted alkene is the Zaitsev answer, minor here."),
          o("alc", "CCC(C)(C)O", "2-methylbutan-2-ol", "Hydroxide removes an H here. It does not replace the N.")],
         [p2] if p2 else None, "one", "Hydroxide reaches the less hindered H first, which is why Hofmann elimination prefers the less substituted alkene.",
         prov("Rule E, every alkene enumerated, the least substituted picked", CH_AMINE, HOFE_CONV),
         lead("CCC(C)(C)N", "2-methylbutan-2-amine", "excess CH₃I; Ag₂O, heat"), level=2, concepts=AMINE, convention=HOFE_CONV)

    side = byproduct([q, "[OH-]"], [p, "O"], {"tma": "CN(C)C", "dma": "CNC", "nh3": "N"})
    ask(node, "u10-he-leaves", "Pick the leaving group a Hofmann elimination loses.",
        [("tma", "Trimethylamine, N(CH₃)₃", "When the C-N bond breaks, the N leaves with its three methyls as a neutral amine."),
         ("dma", "Dimethylamine", "No methyl is lost from N. It leaves with all three."),
         ("nh3", "Ammonia", "N keeps its three methyls when it leaves.")],
        {"tma": "tma", "dma": "dma", "nh3": "nh3"}, side, "tma",
        "N(CH₃)₃ leaves as a neutral, stable molecule, so it goes easily.", prov("atom and charge balance", CH_AMINE),
        lead(q, "N,N,N-trimethylpentan-2-aminium", "OH⁻, heat"), concepts=AMINE,
        tiles={"tma": oc.small("trimethylamine"), "dma": oc.small("dimethylamine"), "nh3": oc.small("ammonia")})

    ask(node, "u10-he-count", "Count the different alkenes this salt can give, leaving out E/Z isomers.",
        [("two", "Two", "There are two kinds of β-carbon with H, the CH₃ (C1) and the CH₂ (C3)."),
         ("one", "One", "C1 and C3 are both β to N and both carry H."),
         ("three", "Three", "Only the two β-carbons can lose an H. C4 and C5 are too far away.")],
        {"two": 2, "one": 1, "three": 3}, len(alkenes), "two", "Two alkenes form because two different β-carbons carry H. One is major, the other minor.",
        prov("Rule E, alkenes enumerated", CH_AMINE), lead(q, "N,N,N-trimethylpentan-2-aminium", "Ag₂O, heat"),
        concepts=AMINE)


# ---------------------------------------------------------------------------
# u10-cope (branch)
# ---------------------------------------------------------------------------

def node_cope() -> None:
    node = "u10-cope"
    ox = n_oxide(S["me2chxa"])
    pick(node, "u10-co-meet", "Find what the N of N,N-dimethylcyclohexanamine picks up from H₂O₂.",
         [o("ox", ox, "N,N-dimethylcyclohexanamine N-oxide", "The N lone pair picks up an O, giving N⁺-O⁻, the amine oxide.", text="The N-oxide, R₃N⁺-O⁻"),
          o("dem", S["mechxa"], "N-methylcyclohexanamine", "H₂O₂ adds O to N. It never removes a methyl."),
          o("alc", "OC1CCCCC1", "cyclohexanol", "The C-N bond stays at this step.")],
         [ox], "ox", "The O on N is the base that will take the β-H later. Step one of a Cope elimination makes the N-oxide for that reason.", prov("Rule E, N-oxide", CH_AMINE, COPE_CONV),
         lead(S["me2chxa"], "N,N-dimethylcyclohexanamine", "H₂O₂"), level=0, concepts=AMINE, convention=COPE_CONV)

    alkenes = cope(ox)
    pick(node, "u10-co-heat", "Heat the N-oxide of N,N-dimethylcyclohexanamine and pick the alkene.",
         [o("ene", first(alkenes), "cyclohexene", "The O⁻ takes a β-H as the C-N bond breaks, putting a C=C in the ring."),
          o("alc", "OC1CCCCC1", "cyclohexanol", "The O stays on N, leaving with it."),
          o("back", S["me2chxa"], "N,N-dimethylcyclohexanamine", "Heat breaks the C-N bond. It does not take the O back off.")],
         alkenes, "ene", "As the C-N bond breaks, the O⁻ takes a β-H. Heating the N-oxide gives an alkene and a hydroxylamine.", prov("Rule E, Cope", CH_AMINE),
         lead(ox, "N,N-dimethylcyclohexanamine N-oxide", "heat"), concepts=AMINE)

    cands = {"hyd": "CN(C)O", "dma": "CNC", "tma": "CN(C)C"}
    side = byproduct([ox], [first(alkenes)], cands)
    pick(node, "u10-co-side", "Heating this N-oxide gives an alkene. Choose the byproduct.",
         [o("hyd", cands["hyd"], "N,N-dimethylhydroxylamine", "N leaves with its two methyls and the O, now carrying the β-H as O-H."),
          o("dma", cands["dma"], "N-methylmethanamine", "The O does not leave N, which means the byproduct keeps it."),
          o("tma", cands["tma"], "N,N-dimethylmethanamine", "N,N-Dimethylmethanamine is the Hofmann leaving group, from a quaternary salt.")],
         [cands[side]] if side else None, "hyd", "The O stays on N and picks up the β-H. What a Cope leaves behind is R₂N-OH.", prov("atom balance picks the one byproduct", CH_AMINE),
         lead(ox, "N,N-dimethylcyclohexanamine N-oxide", "heat"), concepts=AMINE)

    ask(node, "u10-co-count", "Count the different alkenes this N-oxide gives on heating.",
        [("one", "One", "Both ring β-carbons give the same cyclohexene, and the methyls have no β-carbon."),
         ("two", "Two", "The two ring β-carbons are mirror images of each other, so they give one product."),
         ("three", "Three", "A methyl on N has no carbon beyond it to lose an H.")],
        {"one": 1, "two": 2, "three": 3}, len(alkenes), "one", "The two ring β-carbons are equivalent. Whichever one gives up its H, the same alkene forms, so there is only one.",
        prov("Rule E, alkenes enumerated", CH_AMINE), lead(ox, "N,N-dimethylcyclohexanamine N-oxide", "heat"), concepts=AMINE)

    opts = {"tert": S["me2chxa"], "sec": S["mechxa"], "prim": S["chxa"]}
    ok = [s for s in opts.values() if n_oxide(s) is not None]
    pick(node, "u10-co-start", "A Cope needs an N-oxide made with H₂O₂. Pick the amine to start from.",
         [o("tert", opts["tert"], "N,N-dimethylcyclohexanamine", "A tertiary amine has no N-H, so the lone pair takes the O cleanly."),
          o("sec", opts["sec"], "N-methylcyclohexanamine", "A secondary amine's N-H changes what H₂O₂ makes, so the Cope needs a tertiary one."),
          o("prim", opts["prim"], "cyclohexanamine", "A primary amine is not taken to an N-oxide this way.")],
         ok, "tert", "With no N-H, a tertiary amine's lone pair takes the O cleanly. A Cope starts from a tertiary amine.", prov("N-oxide SMARTS, tertiary N only", CH_AMINE, COPE_CONV),
         lead("OO", "hydrogen peroxide", "H₂O₂"), concepts=AMINE, convention=COPE_CONV)

    a = "CN(C)CCc1ccccc1"
    got = cope(n_oxide(a))
    pick(node, "u10-co-styrene", "N,N-Dimethyl-2-phenylethan-1-amine takes H₂O₂, then heat. Find the alkene.",
         [o("sty", first(got), "ethenylbenzene", "The only β-H are on the CH₂ next to the ring, so the C=C forms there, conjugated with it."),
          o("alc", "OCCc1ccccc1", "2-phenylethan-1-ol", "No alcohol forms, because the O leaves with N."),
          o("et", "CCc1ccccc1", "ethylbenzene", "A C=C takes the place of the C-N bond. No new C-H forms there.")],
         got, "sty", "Only one β-carbon carries an H the O⁻ can take. That means only one alkene can form.", prov("Rule E, Cope", CH_AMINE, COPE_CONV),
         lead(a, "N,N-dimethyl-2-phenylethan-1-amine", "H₂O₂; heat"), concepts=AMINE, convention=COPE_CONV)


# ---------------------------------------------------------------------------
# u10-azo (branch)
# ---------------------------------------------------------------------------

def node_azo() -> None:
    node = "u10-azo"
    p = azo(BZN2, S["phenol"])
    pick(node, "u10-az2-meet", "Benzenediazonium couples with phenol in mild base. Pick the ring carbon that gains N=N.",
         [o("para", p, "4-(phenyldiazenyl)phenol", "The terminal N bonds to the ring carbon para to OH. The N=N link joins two rings, which makes an azo dye."),
          o("ortho", "Oc1ccccc1N=Nc1ccccc1", "2-(phenyldiazenyl)phenol", "Ortho is open too, but para is less crowded, so it wins."),
          o("ether", "c1ccc(Oc2ccccc2)cc1", "phenoxybenzene", "The nucleophile is the ring carbon, not the O. N₂ is kept as well.")],
         [p] if p else None, "para", "In azo coupling Ar-N₂⁺ is the electrophile. It bonds para to the activating group because para is less crowded than ortho.",
         prov("Rule Z, coupling at the para C counted by RDKit", CH_AMINE, AZO_CONV + "; " + OP_CONV),
         lead(S["phenol"], "phenol", "PhN₂⁺, NaOH"), level=0, concepts=DIAZO + EAS, convention=OP_CONV)

    p = azo(BZN2, S["dma"])
    pick(node, "u10-az2-dma", "Add benzenediazonium to N,N-dimethylaniline. Find where on the ring the N=N lands.",
         [o("para", p, "N,N-dimethyl-4-(phenyldiazenyl)aniline", "NMe₂ activates the ring, so the N=N goes para to it."),
          o("ortho", "CN(C)c1ccccc1N=Nc1ccccc1", "N,N-dimethyl-2-(phenyldiazenyl)aniline", "The bulky NMe₂ crowds its ortho positions, while para is open."),
          o("meta", "CN(C)c1cccc(N=Nc2ccccc2)c1", "N,N-dimethyl-3-(phenyldiazenyl)aniline", "NMe₂ directs ortho and para, which rules out meta.")],
         [p] if p else None, "para", "NR₂ activates the ring the way OH does. So aryl amines couple para, the same as phenols.",
         prov("Rule Z, coupling at the para C", CH_AMINE, AZO_CONV + "; " + OP_CONV), lead(S["dma"], "N,N-dimethylaniline", "PhN₂⁺"),
         concepts=DIAZO + EAS, convention=OP_CONV)

    opts = {"ph": S["phenol"], "bz": "c1ccccc1", "no2": S["nitrobenzene"], "cl": "Clc1ccccc1"}
    ok = [s for s in opts.values() if azo(BZN2, s) is not None]
    pick(node, "u10-az2-partner", "Spot the ring that couples with benzenediazonium.",
         [o("ph", opts["ph"], "phenol", "OH pushes its lone pair into the ring, enough for a weak electrophile like Ar-N₂⁺."),
          o("bz", opts["bz"], "benzene", "Plain benzene is not electron rich enough for this weak electrophile."),
          o("no2", opts["no2"], "nitrobenzene", "NO₂ pulls density out, which makes that ring even less willing than benzene."),
          o("cl", opts["cl"], "chlorobenzene", "Cl deactivates the ring slightly, but this electrophile needs a strong donor.")],
         ok, "ph", "Ar-N₂⁺ is a weak electrophile, and only a strongly activated ring will attack it. The partner needs OH or NR₂ on its ring.", prov("strong donor SMARTS on each ring", CH_AMINE, AZO_CONV),
         lead(BZN2, "benzenediazonium", "the electrophile"), concepts=DIAZO + EWG, convention=AZO_CONV)

    ask(node, "u10-az2-bond", "Two N atoms link the rings of an azo dye. Choose the bond between them.",
        [("double", "A double bond", "Coupling turns N≡N⁺ into N=N, with one bond to each ring and a double bond between the N."),
         ("triple", "A triple bond", "The triple bond belongs to the diazonium ion before it couples."),
         ("single", "A single bond", "An N-N single bond would need two more H. The azo link is N=N.")],
        {"double": 2, "triple": 3, "single": 1}, bond_order_nn(azo(BZN2, S["phenol"])), "double",
        "Coupling gives the outer N a bond to the second ring. The N≡N⁺ of the diazonium ion becomes the N=N of an azo dye.", prov("bond order read off the coupled product", CH_AMINE),
        lead(azo(BZN2, S["phenol"]), "4-(phenyldiazenyl)phenol", "an azo dye"), concepts=DIAZO)

    cresol = "Cc1ccc(O)cc1"
    p = azo(BZN2, cresol)
    pick(node, "u10-az2-blocked", "Benzenediazonium reacts with 4-methylphenol. Decide where it couples.",
         [o("ortho", p, "4-methyl-2-(phenyldiazenyl)phenol", "Para to OH is taken by the methyl, so the N=N goes ortho to OH."),
          o("meta", "Cc1ccc(O)cc1N=Nc1ccccc1", "4-methyl-3-(phenyldiazenyl)phenol", "That is ortho to the methyl but meta to OH, which OH does not direct to."),
          o("lost", "Oc1ccc(N=Nc2ccccc2)cc1", "4-(phenyldiazenyl)phenol", "The methyl is not displaced, but this dye has lost it.")],
         [p] if p else None, "ortho", "OH directs to both ortho and para. With para taken, ortho is the one left, so that is where coupling goes.", prov("Rule Z, para taken so ortho", CH_AMINE, OP_CONV),
         lead(cresol, "4-methylphenol", "PhN₂⁺, NaOH"), concepts=DIAZO + EAS, convention=OP_CONV)

    target = "O=[N+]([O-])c1ccc(N=Nc2ccc(O)cc2)cc1"
    opts = {"p": diazotise("Nc1ccc([N+](=O)[O-])cc1"), "h": BZN2, "m": diazotise("Nc1cccc([N+](=O)[O-])c1")}
    hits = [s for s in opts.values() if azo(s, S["phenol"]) == canon(target)]
    pick(node, "u10-az2-retro", "Phenol is the partner. Work back to the diazonium salt that gives this dye.",
         [o("p", opts["p"], "4-nitrobenzenediazonium", "The ring without OH came from the diazonium salt, so its NO₂ is para to the N."),
          o("h", opts["h"], "benzenediazonium", "Benzenediazonium gives the dye with no NO₂, but the target has one."),
          o("m", opts["m"], "3-nitrobenzenediazonium", "3-Nitrobenzenediazonium would put the NO₂ meta to the N=N.")],
         hits, "p", "Cut the N=N. The ring without OH was the diazonium salt, because the ring with OH is the one activated enough to attack.", prov("Rule Z run forward on each option", CH_AMINE, OP_CONV),
         lead(target, "4-[(4-nitrophenyl)diazenyl]phenol", "the target dye"), concepts=DIAZO + SYN, convention=OP_CONV)


# ---------------------------------------------------------------------------
# Draw it (copied from scripts/u8_pools.py, ids u10-)
# ---------------------------------------------------------------------------

def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str,
         why: str, look_at: str, explanation: str, provenance: str,
         misses: list[tuple[str, str, str, str]], concepts: tuple[str, ...], level: int = 3) -> None:
    """
    One "Draw it" entry, as scripts/u8_pools.py writes it. `answer` is the
    SMILES the model derived, graded on the standard InChI, stereo off. Every
    answer is neutral: whether the drawing tool grades charges is an open owner
    question (UNIT-10-PLAN, open questions), so no answer here carries one.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u10-"):
        fail(f"{id}: ids start u10-")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    if any(a.GetFormalCharge() for a in mol(smi).GetAtoms()):
        fail(f"{id}: the answer carries a charge, which the drawing tool may not grade")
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
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": list(concepts), "levels": [level],
        "prompt": prompt, "brief": brief, "visual": visual,
        "answer": {"smiles": smi, "inchi": key, "name": answer_name, "figure": figure(smi)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    if out_misses:
        beat["misses"] = out_misses
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )


# ---------------------------------------------------------------------------
# u10-diazo-route (NEW 1 Dec 2026, UNIT-10-PLAN lesson block): NH2 as a
# temporary director. Every route below is run step by step by route_n().
# ---------------------------------------------------------------------------

CH_EAS = "ch. 16"
ALKYL_CONV = "an alkyl group (CH3, CH2CH3) directs ortho and para (the Unit 3 rubric)"
STRONGER_CONV = ("with two ortho/para directors on one ring, the stronger activator (NH2 or NHAc over an alkyl) "
                 "sets the position (the Unit 3 two-groups convention)")


def alkyl_op_products(smi: str) -> list[str]:
    """Every single bromination ortho or para to the one alkyl group of an alkylbenzene (ALKYL_CONV)."""
    m = mol(smi)
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("c-[CX4]"))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} alkyl groups on the ring")
    pos = ring_positions(smi, hits[0][0])
    return sorted({canon(put_on(smi, [i], "Br")) for i in with_h(smi, pos["ortho"] + pos["para"])})


def brominate_once(smi: str) -> str | None:
    """One Br on a ring carrying NHAc: para to the N if free, else ortho (OP_CONV, STRONGER_CONV)."""
    pos = ring_positions(smi, donor_ipso(smi))
    for where in ("para", "ortho"):
        sites = with_h(smi, pos[where])
        if sites:
            got = {canon(put_on(smi, [i], "Br")) for i in sites}
            if len(got) != 1:
                fail(f"brominate_once on {smi}: two different {where} products {sorted(got)}")
                return None
            return got.pop()
    return None


def route_n(start: str, steps: list[str]) -> str | None:
    """
    Run named steps: "Ac2O", "Br2" (free aryl NH2: every ortho and para C-H;
    NHAc: once; plain ring: eas_mono), "H3O+" (amide off), "diazotise", or a
    SAND reagent. A step with nothing to act on returns None.
    """
    cur: str | None = start
    for step in steps:
        if cur is None:
            return None
        m = mol(cur)
        if step == "Ac2O":
            got = products("[c:9][NX3;H2;+0:1]>>[c:9][N:1]C(C)=O", cur)
            cur = got[0] if len(got) == 1 else None
        elif step == "Br2":
            if m.HasSubstructMatch(Chem.MolFromSmarts("c[NX3;H2;+0]")):
                cur = brominate_op(cur, "all")
            elif m.HasSubstructMatch(Chem.MolFromSmarts("c[NX3]C(=O)C")):
                cur = brominate_once(cur)
            else:
                cur = eas_mono(cur, "Br")
        elif step == "H3O+":
            got = products("[c:9][N:1]C(=O)[CH3]>>[c:9][N:1]", cur)
            cur = got[0] if len(got) == 1 else None
        elif step == "diazotise":
            cur = diazotise(cur)
        else:
            got = products(f"[c:1][N+]#N>>[c:1]{SAND[step]}" if SAND[step] else "[c:1][N+]#N>>[cH:1]", cur)
            cur = got[0] if len(got) == 1 else None
    return canon(cur) if cur else None


def node_diazo_route() -> None:
    node = "u10-diazo-route"

    toluene = "Cc1ccccc1"
    made = alkyl_op_products(toluene)
    opts = {"meta": "Cc1cccc(Br)c1", "ortho": "Cc1ccccc1Br", "para": "Cc1ccc(Br)cc1"}
    pick(node, "u10-dr-meet", "Toluene reacts with Br₂ and FeBr₃. Spot the product it cannot give.",
         [o("meta", opts["meta"], "1-bromo-3-methylbenzene", "CH₃ sends an incoming group ortho or para to itself, never meta. So this isomer cannot come from toluene by EAS."),
          o("ortho", opts["ortho"], "1-bromo-2-methylbenzene", "Ortho to CH₃ is one of the two places CH₃ sends Br, so toluene does give this."),
          o("para", opts["para"], "1-bromo-4-methylbenzene", "Para to CH₃ is where most of the Br goes, so toluene does give this.")],
         [s for s in opts.values() if canon(s) not in made], "meta",
         "An ortho/para director cannot put a group meta to itself. When a target has a group meta to CH₃, EAS on toluene alone cannot reach it.",
         prov("ortho and para to CH₃ counted by RDKit; the option outside that set is the key", CH_EAS, ALKYL_CONV),
         lead(toluene, "toluene", "Br₂, FeBr₃"), level=0, concepts=EAS + SYN, convention=ALKYL_CONV)

    # Why borrow an NH2: it directs ortho/para (GROUP_CONV), and H3PO2 removes it (Rule Z).
    deleted = route_n("Nc1ccccc1", ["diazotise", "H3PO2"])
    gone = deleted is not None and not any(a.GetSymbol() == "N" for a in mol(deleted).GetAtoms())
    ask(node, "u10-dr-why", "A route puts an NH₂ on the ring, then takes it off later. Say why.",
        [("borrow", "It steers the next group, then leaves as N₂", "NH₂ is a strong ortho/para director, so it places the next group. Then NaNO₂ and HCl, and H₃PO₂, take it off as N₂."),
         ("meta", "NH₂ directs the next group meta", "NH₂ directs ortho and para, not meta. Its use is that it beats a weaker director on the same ring."),
         ("stays", "It ends up in the product", "H₃PO₂ puts H where the N₂ was, so no N is left in the product.")],
        {"borrow": ("op", True), "meta": ("meta", True), "stays": ("op", False)}, ("op", gone), "borrow",
        "The NH₂ is borrowed. It is the strongest ortho/para director on the ring, so it decides where the next group goes, and it can then leave as N₂.",
        prov("NH₂ class from the Unit 3 rubric; NaNO₂ then H₃PO₂ run on aniline and the N counted", CH_AMINE, GROUP_CONV + "; " + SAND_CONV),
        lead("Nc1ccccc1", "aniline", "the borrowed NH₂"), level=1, concepts=DIAZO + SYN + EAS, convention=GROUP_CONV)

    ethyl_amide = "CCc1ccc(NC(C)=O)cc1"
    p = route_n(ethyl_amide, ["Br2"])
    pick(node, "u10-dr-sites", "N-(4-Ethylphenyl)acetamide takes one Br from Br₂. Choose where it goes.",
         [o("nhac", p, "N-(2-bromo-4-ethylphenyl)acetamide", "Para to NHAc is taken by the ethyl group, so the Br goes ortho to NHAc. NHAc is the stronger activator, so it wins over the ethyl."),
          o("ethyl", "CCc1ccc(NC(C)=O)cc1Br", "N-(3-bromo-4-ethylphenyl)acetamide", "This is ortho to the ethyl group. The ethyl is the weaker director, so it does not decide."),
          o("two", "CCc1cc(Br)c(NC(C)=O)c(Br)c1", "N-(2,6-dibromo-4-ethylphenyl)acetamide", "NHAc is calmer than NH₂, so one Br goes on, not two.")],
         [p] if p else None, "nhac",
         "When two groups disagree, the stronger activator decides. NHAc beats an alkyl group, so the Br goes next to the N, which is meta to the ethyl.",
         prov("ortho to NHAc counted by RDKit, para taken", CH_EAS, STRONGER_CONV + "; " + OP_CONV),
         lead(ethyl_amide, "N-(4-ethylphenyl)acetamide", "Br₂"), level=1, concepts=EAS + PROT, convention=STRONGER_CONV)

    salt = route_n("CCc1ccc(N)c(Br)c1", ["diazotise"])
    target = canon("CCc1cccc(Br)c1")
    reagents = {"h": "H3PO2", "oh": "H2O, heat", "br": "CuBr"}
    ask(node, "u10-dr-off", "This diazonium salt must become 1-bromo-3-ethylbenzene. Choose the reagent.",
        [("h", "H₃PO₂", "H₃PO₂ puts H where the N₂ was. The N is gone, and the Br is left meta to the ethyl."),
         ("oh", "H₂O, heat", "Warm water puts OH where the N₂ was, which gives a phenol, not the target."),
         ("br", "CuBr", "CuBr puts a second Br where the N₂ was. The target has only one Br.")],
        {k: route_n(salt, [v]) for k, v in reagents.items()} if salt else {}, target, "h",
        "To delete a borrowed N, use H₃PO₂. The other reagents swap N₂ for a new group instead of for H.",
        prov("Rule Z run per reagent, each product compared with the target", CH_AMINE, SAND_CONV),
        lead(salt or "C", "2-bromo-4-ethylbenzenediazonium", "the salt"), level=1, concepts=DIAZO + SYN, convention=SAND_CONV)

    tol = S["toluidine"]
    p = route_n(tol, ["diazotise", "H3PO2", "Br2"])
    pick(node, "u10-dr-early", "4-Methylaniline gets NaNO₂ and HCl, then H₃PO₂, then Br₂ with FeBr₃. Find the product.",
         [o("para", p, "1-bromo-4-methylbenzene", "The N was gone before the Br came in. Only CH₃ was left to direct, so the Br went para to it."),
          o("meta", "Cc1cccc(Br)c1", "1-bromo-3-methylbenzene", "Getting Br meta to CH₃ needs the N still on the ring when the Br goes on. Here it left first."),
          o("amine", "Cc1ccc(N)c(Br)c1", "2-bromo-4-methylaniline", "H₃PO₂ already took the N off, so there is no NH₂ left to keep.")],
         [p] if p else None, "para",
         "The borrowed N has to steer the Br in before it leaves. Diazotise too early and the ring is just toluene again.",
         prov("each step run in order: Rule Z, the reagent table, then para to CH₃", CH_AMINE, EAS_CONV + "; " + SAND_CONV),
         lead(tol, "4-methylaniline", "NaNO₂, HCl; H₃PO₂; Br₂, FeBr₃"), level=2, concepts=DIAZO + SYN + EAS, convention=EAS_CONV)

    start = "CCc1ccc(N)cc1"
    orders = {"good": ["Ac2O", "Br2", "H3O+", "diazotise", "H3PO2"],
              "noac": ["Br2", "diazotise", "H3PO2"],
              "late": ["Ac2O", "Br2", "diazotise", "H3PO2", "H3O+"],
              "first": ["diazotise", "H3PO2", "Br2"]}
    ask(node, "u10-dr-order", "4-Ethylaniline must become 1-bromo-3-ethylbenzene. Choose the order.",
        [("good", "Protect, brominate, deprotect, diazotise, delete", "NHAc puts one Br next to N. The NH₂ comes back, turns into N₂⁺, and H₃PO₂ deletes it, which leaves Br meta to ethyl."),
         ("noac", "Brominate, diazotise, delete", "Free NH₂ takes a Br at both ortho carbons, so the route ends with two Br."),
         ("late", "Protect, brominate, diazotise, delete, deprotect", "NaNO₂ and HCl need a free NH₂. An amide N cannot become N₂⁺, so the route stops there."),
         ("first", "Diazotise, delete, brominate", "The N leaves before the Br comes in, so only the ethyl directs and the Br goes para.")],
        {k: route_n(start, v) for k, v in orders.items()}, target, "good",
        "Protect so only one Br goes on, brominate while the N steers, then free the NH₂ so it can be diazotised and deleted.",
        prov("each order run step by step: acylation, bromination by OP_CONV, hydrolysis, Rule Z", CH_AMINE, OP_CONV + "; " + SAND_CONV),
        lead(target, "1-bromo-3-ethylbenzene", "the target"),
        brief="Protect = Ac₂O. Brominate = Br₂. Deprotect = H₃O⁺, heat. Diazotise = NaNO₂, HCl. Delete = H₃PO₂.",
        level=2, concepts=DIAZO + SYN + PROT, convention=OP_CONV)

    p = route_n(tol, ["Br2", "diazotise", "H3PO2"])
    mid = route_n(tol, ["Br2"])
    draw(node, "u10-dr-draw", "4-Methylaniline: excess Br₂, then NaNO₂ and HCl at 0 °C, then H₃PO₂. Draw the product.",
         "Follow the NH₂. It sends Br in first, then it leaves.",
         lead(tol, "4-methylaniline", "excess Br₂; NaNO₂, HCl; H₃PO₂"),
         p or "C", "1,3-dibromo-5-methylbenzene",
         "NH₂ puts a Br on both carbons ortho to it, since para holds the CH₃. Then the N leaves as N₂ and H takes its place.",
         "Find the carbons ortho to the NH₂. They end up meta to the CH₃ once the N is gone.",
         "The NH₂ was borrowed: it placed two Br where CH₃ alone never could, then H₃PO₂ took it off.",
         prov("bromination of every free ortho and para C-H, then Rule Z (H₃PO₂)", CH_AMINE, OP_CONV + "; " + SAND_CONV),
         [("kept", mid or "C", "2,6-dibromo-4-methylaniline", "That is the ring before the last two steps. NaNO₂ and HCl, then H₃PO₂, take the NH₂ off."),
          ("one", "Cc1cccc(Br)c1", "1-bromo-3-methylbenzene", "Free NH₂ with excess Br₂ fills both ortho carbons, so there are two Br, not one."),
          ("next", "Cc1c(Br)cccc1Br", "1,3-dibromo-2-methylbenzene", "The NH₂ directs, not the CH₃. The Br went next to the N, which is meta to CH₃.")],
         DIAZO + SYN + EAS)


# ---------------------------------------------------------------------------
# u10-retro (NEW 1 Dec 2026, UNIT-10-PLAN lesson block): planning a route to
# an amine by carbon count and amine class. Every route is run by RDKit.
# ---------------------------------------------------------------------------

def one_product(got: list[str]) -> str | None:
    return canon(got[0]) if len(got) == 1 else None


def amine_route(start: str, how: str) -> str | None:
    """One named route to an amine, run with the unit's templates; None when it does not apply."""
    halide = len(mol(start).GetSubstructMatches(Chem.MolFromSmarts("[#6][Cl,Br,I]"))) == 1
    if how in ("nh3", "azide", "cn", "gabriel") and not halide:
        return None
    if how == "nh3":
        run = exhaust(S["nh3"], start)
        return "mixture" if len(run) > 1 else (canon(run[0]) if run else None)
    if how == "azide":
        a = one_product(products(AZIDE, start)) if sn2_ok(start) else None
        return one_product(products(AZIDE_RED, a)) if a else None
    if how == "cn":
        n = one_product(products(CYANIDE, start)) if sn2_ok(start) else None
        return canon(nitrile_red(n)) if n else None
    if how == "gabriel":
        alk = one_product(products(GABRIEL_ALK, PHTHALIMIDE, start)) if sn2_ok(start) else None
        return one_product(products(GABRIEL_CUT, alk)) if alk else None
    if how == "hofmann":
        return one_product(products(HOF_R, start))
    if how == "lialh4":
        return canon(amide_red(start)) if mol(start).HasSubstructMatch(Chem.MolFromSmarts(AMIDE)) else None
    raise ValueError(how)


def node_retro() -> None:
    node = "u10-retro"

    bubr = S["bubr"]
    ask(node, "u10-re-meet", "1-Bromobutane must become butan-1-amine and nothing else. Choose the route.",
        [("azide", "NaN₃, then LiAlH₄", "Azide replaces Br once, and reduction leaves R-NH₂. One product, with the same four carbons."),
         ("nh3", "NH₃", "The butylamine made is still a nucleophile, so it keeps reacting. You get a mixture of amines."),
         ("cn", "NaCN, then LiAlH₄", "Cyanide adds a carbon, so this gives pentan-1-amine, one carbon too many.")],
        {k: amine_route(bubr, k) for k in ("azide", "nh3", "cn")}, canon("CCCCN"), "azide",
        "For a clean primary amine from R-X, avoid NH₃. Use a route that adds one N once: azide or Gabriel.",
        prov("each route run from the halide: Rule S repeated for NH₃, azide then reduction, cyanide then reduction", CH_AMINE, OVERALK_CONV + "; " + SN2_CONV),
        lead(bubr, "1-bromobutane", "the start"), level=0, concepts=AMINE + SYN, convention=OVERALK_CONV)

    first = amine_route(bubr, "azide")
    again = alkylate_n(first, bubr) is not None if first else None
    ask(node, "u10-re-why-not-nh3", "Explain why NH₃ and 1-bromobutane is not a clean route to butan-1-amine.",
        [("nu", "The amine made attacks the halide too", "Butan-1-amine still has a lone pair and N-H, so it takes more butyl groups, all the way to the quaternary salt."),
         ("no", "NH₃ cannot attack a primary bromide", "NH₃ does attack it. The trouble is that its product attacks as well."),
         ("n2", "The product loses N₂", "Losing N₂ belongs to diazonium and azide chemistry, not to an amine made from NH₃.")],
        {"nu": True, "no": "no", "n2": "n2"}, again, "nu",
        "Every amine the reaction makes is another nucleophile, so NH₃ and R-X give a mixture. The azide and Gabriel routes add N only once.",
        prov("Rule S run on the first product", CH_AMINE, OVERALK_CONV),
        lead("CCCCN", "butan-1-amine", "the first product"), level=1, concepts=AMINE, convention=OVERALK_CONV)

    short = "CC(C)CCBr"
    target = canon("CC(C)CCCN")
    ask(node, "u10-re-count", "1-Bromo-3-methylbutane has one carbon fewer than the target. Choose the route.",
        [("cn", "NaCN, then LiAlH₄", "Cyanide adds one carbon by SN2, and LiAlH₄ turns the C≡N into CH₂NH₂. Five carbons become six."),
         ("azide", "NaN₃, then LiAlH₄", "The azide route adds no carbon, so it stops at 3-methylbutan-1-amine, one short."),
         ("gabriel", "Phthalimide and KOH, then hydrazine", "Gabriel adds no carbon either, so it gives 3-methylbutan-1-amine too.")],
        {k: amine_route(short, k) for k in ("cn", "azide", "gabriel")}, target, "cn",
        "Count first. One carbon more than the start means the nitrile route, because C≡N brings its own carbon.",
        prov("carbons counted by RDKit; each route run from the halide", CH_NITRILE, SN2_CONV),
        lead(target, "4-methylpentan-1-amine", "the target"), level=1, concepts=AMINE + SYN, convention=SN2_CONV)

    amide = "CCCCC(N)=O"
    ask(node, "u10-re-fewer", "Pentanamide must become butan-1-amine, one carbon fewer. Choose the reagents.",
        [("hofmann", "Br₂, NaOH", "The Hofmann rearrangement loses the carbonyl carbon, so five carbons become four."),
         ("lialh4", "LiAlH₄, then H₂O", "LiAlH₄ keeps every carbon. The C=O becomes CH₂, which gives pentan-1-amine."),
         ("azide", "NaN₃, then LiAlH₄", "Azide needs an alkyl halide to displace. Pentanamide has no C-Br.")],
        {k: amine_route(amide, k) for k in ("hofmann", "lialh4")} | {"azide": "none"},
        amine_route(amide, "hofmann"), "hofmann",
        "One carbon fewer than the amide points to the Hofmann rearrangement, the one route that removes a carbon.",
        prov("Rule H and Rule D run on the amide, carbons counted", CH_AMINE, HOFR_CONV),
        lead(amide, "pentanamide", "the start"), level=1, concepts=AMINE + SYN, convention=HOFR_CONV)

    sec = red_am("O=C1CCCC1", "CCN")
    ask(node, "u10-re-class", "This secondary amine is the target. Choose the route that makes it.",
        [("ra", "Cyclopentanone, CH₃CH₂NH₂, NaBH₃CN", "Reductive amination joins the ring carbon to the N of ethylamine. The N ends with two carbons, a secondary amine."),
         ("gabriel", "Bromoethane by the Gabriel route", "Gabriel gives a primary amine, R-NH₂. Here that is ethanamine, with only one carbon on N."),
         ("azide", "Bromoethane, NaN₃, then LiAlH₄", "The azide route also gives only a primary amine, ethanamine.")],
        {"ra": sec, "gabriel": amine_route("CCBr", "gabriel"), "azide": amine_route("CCBr", "azide")},
        canon("CCNC1CCCC1"), "ra",
        "Check the class. Gabriel and azide make primary amines only. A secondary or tertiary amine needs reductive amination or amide reduction.",
        prov("Rule R, Gabriel and azide run; carbons on N counted", CH_AMINE, CNBH3_CONV + "; " + SN2_CONV),
        lead("CCNC1CCCC1", "N-ethylcyclopentanamine", "the target"), level=2, concepts=AMINE + SYN, convention=CNBH3_CONV)

    hexyl = canon("CCCCCCN")
    tries = [("CCCCCCBr", "azide"), ("CCCCCBr", "cn"), ("CCCCCCBr", "cn")]
    reach = sum(1 for s, how in tries if amine_route(s, how) == hexyl)
    ask(node, "u10-re-several", "Count the routes in the brief that reach hexan-1-amine.",
        [("two", "Two", "Route 1 keeps six carbons and Route 2 adds one to five. Route 3 adds one to six, which makes seven."),
         ("one", "One", "More than one route works here. Count carbons on each line before ruling one out."),
         ("three", "Three", "Route 3 starts with six carbons and adds a seventh, so it misses the target.")],
        {"two": 2, "one": 1, "three": 3}, reach, "two",
        "There is often more than one right route. Count carbons and check the class, then keep every route that fits.",
        prov("each route run from its halide; carbons counted. The course outline: several valid routes routinely exist", CH_AMINE, SN2_CONV),
        lead(hexyl, "hexan-1-amine", "the target"),
        brief="1: 1-bromohexane, NaN₃, LiAlH₄. 2: 1-bromopentane, NaCN, LiAlH₄. 3: 1-bromohexane, NaCN, LiAlH₄.",
        level=2, concepts=AMINE + SYN, convention=SN2_CONV)

    # u10-re-routes: was a text match board of four named starts; the starts are
    # molecules a student must count carbons in, so it is now a pick of drawn starts.
    goal = canon("NCCc1ccccc1")
    starts = ["NC(=O)CCc1ccccc1", "NC(=O)Cc1ccccc1", "BrCc1ccccc1", "BrCCc1ccccc1"]
    pick(node, "u10-re-routes", "Choose the start that Br₂ and NaOH turn into 2-phenylethan-1-amine.",
         [o("pp", "NC(=O)CCc1ccccc1", "3-phenylpropanamide", "Nine carbons to eight. The Hofmann rearrangement loses the C=O carbon."),
          o("pa", "NC(=O)Cc1ccccc1", "2-phenylacetamide", "Eight carbons, and Hofmann loses one. That gives seven, benzylamine."),
          o("bn", "BrCc1ccccc1", "benzyl bromide", "Br₂ and NaOH act on an amide, not a bromide. This needs NaCN, then LiAlH₄."),
          o("pe", "BrCCc1ccccc1", "(2-bromoethyl)benzene", "Br₂ and NaOH act on an amide. This one suits the Gabriel route.")],
         [s for s in starts if amine_route(s, "hofmann") == goal], "pp",
         "Count carbons. The target has eight, and the Hofmann rearrangement loses one, so the amide needs nine.",
         prov("the Hofmann route run from each start, only one reaching the target", CH_AMINE, HOFR_CONV),
         lead(goal, "2-phenylethan-1-amine", "the target"), level=2, concepts=AMINE + SYN, convention=HOFR_CONV)


# ---------------------------------------------------------------------------
# The four section quizzes (UNIT-10-PLAN "Checkpoints and test-outs", built 1 Dec 2026)
# ---------------------------------------------------------------------------
# Unit 1's shape, as Units 8 and 9 build it: a quiz is a map node with role
# "quiz" whose own pool plays as one in-a-row run (beats/practice/pools.ts).
# Every item is L2 or L3 with no hint (a brief holds only the pKa values an
# explanation uses, or the reagent legend a route item needs), mixes its
# section's ideas with no idea more than three items in a row, carries the
# plan's two spaced items, and asks nothing a lesson before it has not taught.
# Side quests are never assumed. Drafts, like every entry here. Where the
# plan's item could not be built as written, the substitute is named in a
# comment beside it and in the build report:
# - a drawing whose answer carries a charge (the conjugate acid, the diazonium
#   salt) is a pick from drawn options, since charge grading is an open owner
#   question;
# - a typed synthesis (u10-qb-synth, u10-qd-synth) is a "Draw it" of the
#   route's product, the typed beat being an open owner question;
# - the free-text explain item (u10-qc-explain) is a say-why MCQ;
# - the sort u10-qd-order is an order MCQ, as u10-dr-order is.

QA, QB, QC, QD = "u10-quiz-a", "u10-quiz-b", "u10-quiz-c", "u10-quiz-d"
QUIZ_STAGES = {
    QA: ["u10-basicity", "u10-direct-alk", "u10-hofmann-e"],
    QB: ["u10-red-amination", "u10-amide-red", "u10-nitrile-red", "u10-gabriel", "u10-azide", "u10-hofmann-r"],
    QC: ["u10-nitro-red", "u10-acyl-protect", "u10-diazonium"],
    QD: ["u10-diazo-sub", "u10-diazo-route", "u10-retro"],
}
CH_AMINE_RXN = "ch. 24, section 24.7"
CH_HET = "ch. 24, section 24.9"
HET_CONV = ("pyrrole's N lone pair is two of the six pi electrons of its aromatic ring, so pyrrole is barely basic; "
            "pyridine's lone pair sits outside the pi system (the Unit 2 heterocycle rule)")
IMINE_CONV = "a ketone and a primary amine with mild acid give the imine, water lost; with no reductant it stays an imine (Unit 7)"
ZAITSEV_CONV = "E2 with ethoxide gives the more substituted alkene (Zaitsev, Unit 5)"
SUP = str.maketrans("0123456789-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻")


def power10(n: int) -> str:
    return "10" + str(n).replace("-", MINUS).translate(SUP).replace(MINUS, "⁻")


def n_br(smi: str | None) -> int:
    return 0 if smi is None else sum(1 for a in mol(smi).GetAtoms() if a.GetSymbol() == "Br")


def protonate_basic_n(smi: str) -> str | None:
    """The conjugate acid: H+ on the one most basic N (Rule L); None when two N tie for it."""
    m = mol(smi)
    ns = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N" and a.GetFormalCharge() == 0]
    ranks = {i: BASIC_RANK.get(n_class(smi, i), 9) for i in ns}
    best = min(ranks.values())
    top = [i for i, r in ranks.items() if r == best]
    if len(top) != 1:
        return None
    rw = Chem.RWMol(m)
    a = rw.GetAtomWithIdx(top[0])
    a.SetFormalCharge(1)
    a.SetNumExplicitHs(a.GetTotalNumHs() + 1)
    a.SetNoImplicit(True)
    return one(rw)


def e2_alkenes(halide: str) -> list[str]:
    return products("[C;!H0:1][C:2][Br,I]>>[C:1]=[C:2]", halide)


def quiz_a() -> None:
    """Section A: u10-basicity, u10-direct-alk, u10-hofmann-e."""
    q = QA

    # u10-qa-site (L2): one carbon longer than u10-bas-two's molecule (the plan's species).
    s = "NCCc1ccc(N)cc1"
    by_class = {n_class(s, a.GetIdx()) for a in mol(s).GetAtoms() if a.GetSymbol() == "N"}
    ranked = sorted(by_class, key=lambda c: BASIC_RANK[c])
    derived = ranked[0] if len(ranked) == 2 else "same"
    ask(q, "u10-qa-site", "4-(2-Aminoethyl)aniline meets one H⁺. Decide which N takes it.",
        [("chain", "The N at the end of the CH₂CH₂ chain", "Only sp3 carbons touch that N, so its lone pair stays put. It is the stronger base and takes the H⁺."),
         ("ring", "The NH₂ on the ring", "The ring spreads this N's lone pair into its pi system, so it holds an H⁺ less well."),
         ("same", "Both equally", "One N is on the ring and one is two carbons away from it. Their lone pairs are not alike.")],
        {"chain": "alkyl", "ring": "aryl", "same": "same"}, derived, "chain",
        "Find the N whose lone pair is not spread out. An alkyl N keeps its pair on N, so it bonds to H⁺ before an aryl N does.",
        prov("Rule L on each N of the molecule", CH_AMINE, BASIC_CONV), lead(s, "4-(2-aminoethyl)aniline", "two kinds of N"),
        level=2, concepts=AMINE + RES, convention=BASIC_CONV)

    # u10-qa-mix (L2): NH3 and excess halide, predict and say why. 1-Bromopropane, so it is not u10-da-meet's pair.
    run = exhaust(S["nh3"], "CCCBr")
    ask(q, "u10-qa-mix", "NH₃ meets excess 1-bromopropane. Predict where it ends, and why.",
        [("quat", "At R₄N⁺: each amine made attacks again", "Propylamine, then the secondary and tertiary amines, all keep a lone pair, so each takes one more propyl until N has four."),
         ("one", "At propan-1-amine: NH₃ reacts once", "The propylamine made is still a nucleophile, and there is excess bromide left for it."),
         ("three", "At the tertiary amine: no N-H is left", "No N-H is needed. The lone pair alone attacks once more and gives the quaternary salt.")],
        {"quat": 4, "one": 1, "three": 3}, n_carbons(run[-1]) if run else None, "quat",
        "Every amine the reaction makes still has a lone pair. With the halide in excess, alkylation runs on until N has four carbons and no lone pair.",
        prov("Rule S repeated until N has no lone pair", CH_AMINE_RXN, OVERALK_CONV),
        lead("CCCBr", "1-bromopropane", "NH₃, excess bromide"), level=2, concepts=AMINE, convention=OVERALK_CONV)

    # u10-qa-keq (L2): which acid turns ethanamine fully into its salt. Ladder values only, the subtraction shown.
    amm, ac, et = pka("ammonium"), pka("carboxylic_acid"), pka("alcohol")
    acids = {"acetic": ac, "ethanol": et}
    full = frozenset(k for k, v in acids.items() if amm - v > 0)
    ask(q, "u10-qa-keq", "Pick the acid that turns ethanamine fully into its ammonium salt.",
        [("acetic", "Acetic acid", f"The salt, pKa {amm}, is the weaker acid: {amm} {MINUS} {ac} = {amm - ac}, so Keq is about {power10(amm - ac)}. The proton moves to N."),
         ("ethanol", "Ethanol", f"Ethanol, pKa {et}, is the weaker acid: {amm} {MINUS} {et} = {amm - et}, so Keq is about {power10(amm - et)}. The proton stays on O."),
         ("both", "Both of them", f"Only an acid stronger than the salt, pKa below {amm}, gives its proton up fully. Ethanol is not one.")],
        {"acetic": frozenset({"acetic"}), "ethanol": frozenset({"ethanol"}), "both": frozenset(acids)}, full, "acetic",
        f"An acid-base reaction favours the weaker acid. Keq is 10 to the power (pKa of the salt {MINUS} pKa of the acid). "
        f"Acetic acid: {amm} {MINUS} {ac} = {amm - ac}, Keq about {power10(amm - ac)}, so the amine is fully protonated. "
        f"Ethanol: {amm} {MINUS} {et} = {amm - et}, Keq about {power10(amm - et)}, so almost nothing happens.",
        prov("pKa read from packages/curriculum/src/pka.ts, the side with the weaker acid taken", "ch. 24, section 24.3"),
        lead("CCN", "ethanamine", "CH₃CH₂NH₂"), level=2, concepts=AMINE + PKA,
        brief=f"pKa: ethanaminium ion {amm}, acetic acid {ac}, ethanol {et}.")

    # u10-qa-space-u5-zaitsev (L2, spaced from Unit 5): same alkene choice, opposite answer.
    hal = "CCC(C)Br"
    zs = e2_alkenes(hal)
    zaitsev = max(zs, key=alkene_subst) if zs else None
    salt, _ = quaternary("CCC(C)N")
    hof = least_subst(hofmann_e(salt)) if salt else None
    opposite = zaitsev is not None and hof is not None and alkene_subst(hof) < alkene_subst(zaitsev)
    ask(q, "u10-qa-space-u5-zaitsev", "2-Bromobutane and NaOEt give but-2-ene, its N(CH₃)₃⁺ twin but-1-ene. Say why.",
        [("bulk", "The bulky N(CH₃)₃⁺ leaves the end H easiest", "The big leaving group crowds the inside CH₂, so the base takes an H from the open CH₃ end. That gives the less substituted alkene."),
         ("lg", "Br⁻ cannot leave from a secondary carbon", "Br⁻ leaves fine here. It is the E2 Unit 5 taught, which gives the more substituted alkene."),
         ("base", "Hydroxide always takes the end H","The base is not what flips it. With Br leaving, hydroxide gives mostly but-2-ene too.")],
        {"bulk": True, "lg": "lg", "base": "base"}, opposite, "bulk",
        "Unit 5's rule still holds for a halide: the more substituted alkene wins. With N(CH₃)₃⁺ leaving, its bulk makes the end H the easy one, so the less substituted alkene wins.",
        prov("E2 alkenes enumerated for the bromide (most substituted taken) and Rule E for the salt (least substituted taken)", CH_AMINE_RXN, ZAITSEV_CONV + "; " + HOFE_CONV),
        pair(named(hal, "2-bromobutane"), named(salt or "C", "N,N,N-trimethylbutan-2-aminium")),
        level=2, concepts=AMINE, convention=HOFE_CONV)

    # u10-qa-draw-salt: the plan's F17 drawing of a conjugate acid carries a charge, so it is a pick from drawn ions.
    base = "CC(=O)NCCN"
    acid = protonate_basic_n(base)
    pick(q, "u10-qa-draw-salt", "N-(2-Aminoethyl)acetamide takes one H⁺. Pick the ion it forms.",
         [o("amine", acid or "C", "2-acetamidoethan-1-aminium", "H⁺ goes on the NH₂ at the chain end. Its lone pair is localised, so it is the basic N.", text="H⁺ on the chain-end NH₂"),
          o("amide", "CC(=O)[NH2+]CCN", "N-(2-aminoethyl)-1-oxoethan-1-aminium", "This N is an amide N. The C=O shares its lone pair, so it is barely basic.", text="H⁺ on the amide N"),
          o("lost", "CC(=O)NCC[NH-]", "(2-acetamidoethyl)azanide", "This ion has lost an H⁺. Taking one gives a cation, R-NH₃⁺.", text="H⁺ taken off the NH₂")],
         [acid] if acid else None, "amine",
         "Protonate the N whose lone pair is free. The amide N shares its pair with C=O, so the chain-end NH₂ becomes NH₃⁺.",
         prov("Rule L picks the one non-amide N; H⁺ added there", CH_AMINE, BASIC_CONV), lead(base, "N-(2-aminoethyl)acetamide", "one H⁺"),
         level=2, concepts=AMINE + RES, convention=BASIC_CONV)

    # u10-qa-space-u2-het (L2, spaced from Unit 2): as a why. The base order is not on the course pKa table.
    pyr = S["pyrrole"]
    ask(q, "u10-qa-space-u2-het", "Pyrrole is the weakest base of piperidine, pyridine and pyrrole. Say why.",
        [("sextet", "Its N lone pair is in the aromatic sextet", "The pair is two of pyrrole's six pi electrons. Giving it to H⁺ would cost the ring its aromaticity."),
         ("none", "Its N has no lone pair", "The N does have a lone pair. The trouble is where it sits, inside the pi system."),
         ("ring", "Its pair spreads into a benzene ring", "Pyrrole has no benzene ring. Its own five-membered ring uses the pair to be aromatic.")],
        {"sextet": "pyrrole", "none": "none", "ring": "aryl"}, n_class(pyr, the_n(pyr)), "sextet",
        "Piperidine's lone pair is localised, like any alkyl amine's. Pyridine's sits outside the pi system, still free. Pyrrole's is part of the aromatic sextet, so it is barely basic.",
        prov("Rule L, the pyrrole class from RDKit aromaticity", CH_HET, HET_CONV),
        pair(named("c1ccncc1", "pyridine"), named(pyr, "pyrrole")), level=2, concepts=AMINE + RES, convention=HET_CONV)

    # u10-qa-hofe (L3, draw): Hofmann elimination from an amine no lesson uses.
    am = "CC(C)C(C)N"
    qs, _ = quaternary(am)
    alk = hofmann_e(qs) if qs else []
    p = least_subst(alk)
    draw(q, "u10-qa-hofe", "3-Methylbutan-2-amine: excess CH₃I, then Ag₂O, H₂O and heat. Draw the major alkene.",
         "Draw the alkene only, not the amine that leaves.",
         lead(am, "3-methylbutan-2-amine", "excess CH₃I; Ag₂O, heat"),
         p or "C", "3-methylbut-1-ene",
         "Three CH₃I make the N(CH₃)₃⁺ group. Its bulk leaves the CH₃ end H easiest to reach, so the C=C forms at the end of the chain.",
         "Find the two β-carbons. One is a CH₃, the other a CH with two methyls on it.",
         "Exhaustive methylation, then elimination. With N(CH₃)₃⁺ leaving, the less substituted alkene wins.",
         prov("Rule S repeated with CH₃I, then Rule E, every alkene enumerated, the least substituted picked", CH_AMINE_RXN, HOFE_CONV),
         [("zaitsev", "CC=C(C)C", "2-methylbut-2-ene", "That is the more substituted alkene, Unit 5's halide answer. With N(CH₃)₃⁺ leaving, the end H goes instead."),
          ("alc", "CC(O)C(C)C", "3-methylbutan-2-ol", "Hydroxide takes an H here. It does not replace the N.")],
         AMINE)


def quiz_b() -> None:
    """Section B: u10-red-amination, u10-amide-red, u10-nitrile-red, u10-gabriel, u10-azide, u10-hofmann-r."""
    q = QB

    # u10-qb-count (L2): one target, three starts; the start the Hofmann route needs. Not the guide's
    # u10-retro example (2-cyclohexylethan-1-amine), so the quiz does not replay it.
    target = canon("CCCCCCCN")
    opts = {"hof": "CCCCCCCC(N)=O", "lial": "CCCCCCC(N)=O", "cn": "CCCCCCBr"}
    pick(q, "u10-qb-count", "Br₂ and NaOH must give heptan-1-amine. Pick the start.",
         [o("hof", opts["hof"], "octanamide", "Eight carbons, and the C=O carbon leaves. Seven are left, with N on the end one."),
          o("lial", opts["lial"], "heptanamide", "This amide has the right carbon count for LiAlH₄. Br₂ and NaOH would take one off and give hexan-1-amine."),
          o("cn", opts["cn"], "1-bromohexane", "This is the start for NaCN, then LiAlH₄. Br₂ and NaOH need a C(=O)NH₂.")],
         [s for s in opts.values() if amine_route(s, "hofmann") == target], "hof",
         "Count first. The Hofmann rearrangement loses one carbon, so its amide has one carbon more than the target amine.",
         prov("Rule H run on each start, carbons counted", CH_AMINE, HOFR_CONV), lead(target, "heptan-1-amine", "the target"),
         level=2, concepts=AMINE + SYN, convention=HOFR_CONV)

    # u10-qb-reagent (L2, F16 sub-form 2): the reagent from amide and amine.
    amide, made = "NC(=O)CC1CCCC1", canon("NCC1CCCC1")
    ask(q, "u10-qb-reagent", "Choose what turns 2-cyclopentylacetamide into cyclopentylmethanamine.",
        [("hof", "Br₂, NaOH", "The amine has one carbon fewer than the amide. Only the Hofmann rearrangement removes the C=O carbon."),
         ("lial", "LiAlH₄, then H₂O", "LiAlH₄ keeps every carbon and gives 2-cyclopentylethan-1-amine, one carbon too many."),
         ("cn", "NaBH₃CN", "NaBH₃CN reduces an iminium. It leaves an amide alone.")],
        {"hof": hofmann_r(amide), "lial": canon(amide_red(amide)), "cn": "none"}, made, "hof",
        "Compare carbon counts. One carbon fewer from an amide means the Hofmann rearrangement.",
        prov("Rule H and Rule D run on the amide, products compared", CH_AMINE, HOFR_CONV + "; " + LIAL_CONV),
        pair(named(amide, "2-cyclopentylacetamide"), named(made, "cyclopentylmethanamine")), level=2, concepts=AMINE + SYN, convention=HOFR_CONV)

    # u10-qb-space-u7-imine (L2, spaced from Unit 7): no reductant, so the imine stays.
    ket, am = "O=C1CCCC1", "CN"
    im = imine(ket, am)
    pick(q, "u10-qb-space-u7-imine", "Cyclopentanone and CH₃NH₂ react with mild acid, no reductant. Pick the product.",
         [o("imine", im or "C", "N-cyclopentylidenemethanamine", "A primary amine and a ketone lose water to give C=N. With nothing to reduce it, the imine is the product."),
          o("amine", "CNC1CCCC1", "N-methylcyclopentanamine", "This amine needs a hydride on the C=N. That is reductive amination, and there is no NaBH₃CN here."),
          o("ol", "CNC1(O)CCCC1", "1-(methylamino)cyclopentan-1-ol", "This is the addition step only. Acid carries on until water is lost.")],
         [im] if im else None, "imine",
         "Unit 7's rule: ketone and primary amine give an imine. Reductive amination is the same start plus a reductant in the pot.",
         prov("imine edit on the C=O and the NH₂", "ch. 19, section 19.8", IMINE_CONV), lead(ket, "cyclopentanone", "CH₃NH₂, H⁺, no reductant"),
         level=2, concepts=AMINE, convention=IMINE_CONV)

    # u10-qb-gabriel-no (L2): the amine Gabriel cannot make.
    gab = gabriel("CCCBr")[1]
    opts = {"sec": "CCCNC", "a": "NCC1CCCCC1", "b": "NCCC1CCCC1"}
    pick(q, "u10-qb-gabriel-no", "Spot the amine a Gabriel synthesis cannot make.",
         [o("sec", opts["sec"], "N-methylpropan-1-amine", "Its N carries two carbons. The phthalimide N takes only one alkyl group, so Gabriel gives primary amines only."),
          o("a", opts["a"], "cyclohexylmethanamine", "A primary amine. (Bromomethyl)cyclohexane is a primary bromide, so Gabriel makes it."),
          o("b", opts["b"], "2-cyclopentylethan-1-amine", "A primary amine from a primary bromide, (2-bromoethyl)cyclopentane. Gabriel makes it.")],
         [s for s in opts.values() if gab is not None and n_carbons(s) != n_carbons(gab)], "sec",
         "Gabriel adds one alkyl group to N, then frees R-NH₂. A secondary amine needs reductive amination or amide reduction instead.",
         prov("Gabriel run on a primary bromide, carbons on N counted against each option", CH_AMINE, SN2_CONV),
         lead(PHTHALIMIDE, "isoindole-1,3-dione", "KOH; R-Br; N₂H₄"), level=2, concepts=AMINE + SYN, convention=SN2_CONV)

    # u10-qb-draw (L3): reductive amination of a new pair.
    k2, cy = "CCC(C)=O", S["chxa"]
    p = red_am(k2, cy)
    draw(q, "u10-qb-draw", "Butan-2-one and cyclohexanamine react with NaBH₃CN. Draw the amine.",
         "Draw the organic product only.",
         pair(named(k2, "butan-2-one"), named(cy, "cyclohexanamine")),
         p or "C", "N-(butan-2-yl)cyclohexanamine",
         "The ketone and the amine make an iminium, and NaBH₃CN puts H on its carbon. The old C=O carbon ends bonded to N.",
         "Find the C=O carbon. It becomes the CH that holds the N.",
         "Reductive amination joins the C=O carbon to N. A primary amine comes out secondary.",
         prov("Rule R", CH_AMINE, CNBH3_CONV),
         [("imine", "CCC(C)=NC1CCCCC1", "N-cyclohexylbutan-2-imine", "That C=N forms on the way. NaBH₃CN in the same pot reduces it."),
          ("alc", "CCC(C)O", "butan-2-ol", "NaBH₃CN leaves the ketone alone and reduces the iminium instead.")],
         AMINE)

    # u10-qb-space-overalk (L2, spaced from Section A): why phthalimide, not NH3. The plan named
    # 3-phenylpropan-1-amine, which is u10-gb-retro's drawing, so a new amine stands in.
    hal = "CCC(C)CBr"
    prim = alkylate_n(S["nh3"], hal)
    again = prim is not None and alkylate_n(prim, hal) is not None
    n_alk = gabriel(hal)[0]
    gab_again = bool(n_alk) and bool(products(GABRIEL_ALK, n_alk, hal))
    ask(q, "u10-qb-space-overalk", "Explain why phthalimide, not NH₃, turns 1-bromo-2-methylbutane into its amine.",
        [("mix", "NH₃ gives a mix: the amine made reacts on", "2-Methylbutan-1-amine still has a lone pair and N-H, so it takes more alkyl groups. The phthalimide N takes one and stops."),
         ("sn2", "NH₃ cannot attack a primary bromide", "NH₃ does attack it. The trouble is that its product attacks too."),
         ("carbon", "Phthalimide adds the carbon the amine needs", "Gabriel adds no carbon. The amine has the bromide's five carbons.")],
        {"mix": True, "sn2": "sn2", "carbon": "carbon"}, again and not gab_again, "mix",
        "Section A's lesson: every amine NH₃ makes is another nucleophile. Gabriel's N can be alkylated once only, so one clean primary amine comes out.",
        prov("Rule S run on the first product, and on the N-alkyl phthalimide", CH_AMINE_RXN, OVERALK_CONV),
        lead(hal, "1-bromo-2-methylbutane", "the start"), level=2, concepts=AMINE + SYN, convention=OVERALK_CONV)

    # u10-qb-start (L2, F16 sub-form 3): the start from reagents and product, a nitrile route.
    target = canon("NCCCCc1ccccc1")
    opts = {"c3": "BrCCCc1ccccc1", "c4": "BrCCCCc1ccccc1", "c2": "BrCCc1ccccc1"}
    pick(q, "u10-qb-start", "NaCN, then LiAlH₄, gave 4-phenylbutan-1-amine. Pick the bromide.",
         [o("c3", opts["c3"], "(3-bromopropyl)benzene", "Three chain carbons, plus the cyanide carbon, make the four CH₂ of the target."),
          o("c4", opts["c4"], "(4-bromobutyl)benzene", "Four chain carbons plus cyanide's make five, one too many. This is the azide or Gabriel start."),
          o("c2", opts["c2"], "(2-bromoethyl)benzene", "Two chain carbons plus one from cyanide make three, one short.")],
         [s for s in opts.values() if amine_route(s, "cn") == target], "c3",
         "Cyanide brings a carbon of its own. So the bromide for the nitrile route has one carbon fewer than the amine.",
         prov("SN2 by cyanide, then Rule D, run on each option", CH_NITRILE, SN2_CONV), lead(target, "4-phenylbutan-1-amine", "the target"),
         level=2, concepts=AMINE + SYN, convention=SN2_CONV)

    # u10-qb-synth: the plan's typed synthesis is a "Draw it" of the route's product (typed beat an open owner question).
    hal2 = "CC(C)CBr"
    p = amine_route(hal2, "cn")
    nit = cyanide(hal2)
    draw(q, "u10-qb-synth", "1-Bromo-2-methylpropane: NaCN, then LiAlH₄, then H₂O. Draw the amine.",
         "Draw the organic product only.",
         lead(hal2, "1-bromo-2-methylpropane", "NaCN; LiAlH₄; H₂O"),
         p or "C", "3-methylbutan-1-amine",
         "Cyanide swaps Br for C≡N, one carbon more. LiAlH₄ turns C≡N into CH₂NH₂, so four carbons become five.",
         "Count the carbons. The cyanide carbon stays as the CH₂ next to N.",
         "Halide, then nitrile, then amine: the route adds one carbon and gives a primary amine.",
         prov("SN2 by cyanide, then Rule D, carbons counted", CH_NITRILE, SN2_CONV),
         [("same", "CC(C)CN", "2-methylpropan-1-amine", "That keeps four carbons, as the azide route would. The cyanide carbon stays in the product."),
          ("nitrile", nit or "C", "3-methylbutanenitrile", "That is the halfway point. LiAlH₄ then reduces the C≡N to CH₂NH₂.")],
         AMINE + SYN)


def quiz_c() -> None:
    """Section C: u10-nitro-red, u10-acyl-protect, u10-diazonium."""
    q = QC

    # u10-qc-protect (L2): why acetylate before brominating, on a ring no lesson uses.
    s = "Nc1ccc(F)cc1"
    free = route_n(s, ["Br2"])
    prot = route_n(s, ["Ac2O", "Br2", "H3O+"])
    ask(q, "u10-qc-protect", "One Br is wanted on 4-fluoroaniline, so Ac₂O goes on before Br₂. Say why.",
        [("over", "Free NH₂ would put Br on both ortho carbons", "NH₂ activates the ring so strongly that Br₂ takes every free ortho and para C-H. Para holds F, so two Br go on."),
         ("meta", "NHAc sends the Br meta to the N", "NHAc still directs ortho and para. It only activates less than NH₂."),
         ("block", "Ac₂O stops Br₂ reacting at all", "The ring still reacts once NHAc is on. It just stops after one Br.")],
        {"over": (2, 1), "meta": "meta", "block": (2, 0)}, (n_br(free), n_br(prot)), "over",
        "Free aniline rings brominate at every ortho and para C-H. The acetyl group calms the ring so it takes one Br, then H₃O⁺ gives the NH₂ back.",
        prov("Br₂ run on the free amine and on its acetamide, Br counted", CH_AMINE, OP_CONV + "; " + STRONGER_CONV),
        lead(s, "4-fluoroaniline", "one Br wanted"), level=2, concepts=PROT + EAS, convention=OP_CONV)

    # u10-qc-dz-which (L2): primary aryl among secondary aryl and primary alkyl (a benzylic one).
    opts = {"aryl": "COc1cccc(N)c1", "sec": "CCNc1ccccc1", "bn": S["bzamine"]}
    pick(q, "u10-qc-dz-which", "Pick the amine that NaNO₂ and HCl turn into a usable diazonium salt.",
         [o("aryl", opts["aryl"], "3-methoxyaniline", "A primary NH₂ on the ring carbon itself. Both N-H can go, and the aryl salt lasts in the cold."),
          o("sec", opts["sec"], "N-ethylaniline", "A secondary amine has one N-H. It stops at the N-nitrosamine."),
          o("bn", opts["bn"], "phenylmethanamine", "Its NH₂ is on a CH₂, not on the ring. An alkyl diazonium ion loses N₂ almost at once.")],
         [v for v in opts.values() if diazotise(v) is not None], "aryl",
         "Two checks: a primary NH₂, bonded straight to the aromatic ring. A CH₂ between them makes it an alkyl amine.",
         prov("Rule Z SMARTS, primary aryl NH₂ only", CH_AMINE, DIAZO_CONV + "; " + NITROSO_CONV),
         lead("O=NO", "nitrous acid", "NaNO₂, HCl, 0 to 5 °C"), level=2, concepts=DIAZO + AMINE, convention=DIAZO_CONV)

    # u10-qc-space-u3-order (L2, spaced from Unit 3): u10-no-order's chemistry, asked the other way round.
    target = canon("Nc1ccc(Br)cc1")
    orders = {"brn": ["Br", "NO2", "reduce"], "nbr": ["NO2", "Br", "reduce"], "nrb": ["NO2", "reduce", "Br"]}
    ask(q, "u10-qc-space-u3-order", "Benzene must become 4-bromoaniline. Choose the order of steps.",
        [("brn", "Brominate, nitrate, reduce", "Br goes on first and sends the NO₂ para. Reducing last turns it into NH₂, para to Br."),
         ("nbr", "Nitrate, brominate, reduce", "NO₂ first sends the Br meta. That route gives 3-bromoaniline."),
         ("nrb", "Nitrate, reduce, brominate", "Aniline with Br₂ takes three Br, at both ortho carbons and para.")],
        {k: route("c1ccccc1", v) for k, v in orders.items()}, target, "brn",
        "The group on the ring when the second one arrives sets its place. Br directs ortho and para, so it must go on before the NO₂.",
        prov("each order run step by step: EAS position counted by RDKit, Rule D", CH_EAS, EAS_CONV),
        lead(target, "4-bromoaniline", "the target"),
        brief="Nitrate = HNO₃, H₂SO₄. Brominate = Br₂, FeBr₃. Reduce = Sn, HCl.",
        level=2, concepts=AMINE + SYN + EAS, convention=EAS_CONV)

    # u10-qc-explain: the plan's free-text item (F9) is a say-why MCQ.
    am = "CC(=O)Nc1ccc(C)cc1"
    ask(q, "u10-qc-explain", "NHAc calms the ring, yet still directs ortho and para. Say why.",
        [("pair", "N keeps its lone pair, only shared with C=O", "The pair still reaches the ring, just less of it. So NHAc directs where NH₂ does, but more gently."),
         ("co", "The C=O pushes electrons into the ring", "The C=O pulls on the N lone pair. It does not push into the ring."),
         ("gone", "Acetyl removes the N lone pair", "The lone pair is still on N. With none, NHAc could not direct ortho and para.")],
        {"pair": "amide", "co": "co", "gone": "none"}, n_class(am, the_n(am)), "pair",
        "Sharing is not losing. The C=O takes part of the N lone pair, which calms the ring, and the rest still steers E⁺ ortho and para.",
        prov("Rule L, the amide class", CH_AMINE, RING_CONV), lead(am, "N-(4-methylphenyl)acetamide", "NHAc on a ring"),
        level=2, concepts=PROT + RES, convention=RING_CONV)

    # u10-qc-warm (L2): the salt warmed in water.
    dz = diazotise("Cc1cccc(N)c1")
    p = replace_n2(dz, "H2O, heat") if dz else None
    pick(q, "u10-qc-warm", "3-Methylbenzenediazonium chloride is warmed in water. Pick the main product.",
         [o("oh", p or "C", "3-methylphenol", "Warm, the salt loses N₂, and water takes that ring carbon. OH ends up meta to the methyl."),
          o("nh2", "Cc1cccc(N)c1", "3-methylaniline", "The NH₂ is never given back. Once N₂ leaves, water brings in OH."),
          o("cl", "Cc1cccc(Cl)c1", "1-chloro-3-methylbenzene", "Cl⁻ is only the counter-ion. Without CuCl, water replaces the N₂.")],
         [p] if p else None, "oh",
         "A diazonium salt is kept at 0 to 5 °C. Warm it in water and it turns into the phenol.",
         prov("Rule Z, then water on the diazonium salt", CH_AMINE, WARM_CONV), lead(dz or "C", "3-methylbenzenediazonium", "warmed in water"),
         level=2, concepts=DIAZO, convention=WARM_CONV)

    # u10-qc-space-basicity (L2, spaced from Section A): the amide N against a free aryl N.
    opts = {"anil": S["aniline"], "acet": S["acetanilide"], "bzam": S["benzamide"]}
    low = min(basic_rank(v) for v in opts.values())
    pick(q, "u10-qc-space-basicity", "Pick the stronger base of these three.",
         [o("anil", opts["anil"], "aniline", "Its N lone pair is shared with the ring only. An amide N shares it with a C=O, which pulls harder."),
          o("acet", opts["acet"], "N-phenylacetamide", "The C=O shares this N's lone pair. That is why acetylation calms the ring, and why this N is barely basic."),
          o("bzam", opts["bzam"], "benzamide", "An amide N again. Its lone pair is shared with the C=O beside it.")],
         [v for v in opts.values() if basic_rank(v) == low], "anil",
         "Section A's order: alkyl amine, aryl amine, amide. The amide N that protects the ring in this section is the weakest base of all.",
         prov("Rule L, the lone pair class of each N", CH_AMINE, BASIC_CONV), lead(S["menh2"], "methanamine", "compare each N with CH₃NH₂"),
         level=2, concepts=AMINE + RES, convention=BASIC_CONV)

    # u10-qc-draw: the plan's drawing of a diazonium salt carries a charge, so it is a pick from drawn salts.
    start = "CCc1ccccc1"
    p = route(start, ["NO2", "reduce", "diazotise"])
    pick(q, "u10-qc-draw", "Ethylbenzene: HNO₃ and H₂SO₄, then Sn and HCl, then cold NaNO₂ and HCl. Pick the product.",
         [o("para", p or "C", "4-ethylbenzenediazonium", "Ethyl sends the NO₂ para. Reduction makes NH₂ there, and NaNO₂ with HCl turns it into N≡N⁺."),
          o("meta", "CCc1cccc([N+]#N)c1", "3-ethylbenzenediazonium", "Ethyl directs ortho and para, so the N never goes meta to it."),
          o("amine", "CCc1ccc(N)cc1", "4-ethylaniline", "This is the ring before the last step. Cold NaNO₂ and HCl turn the NH₂ into N≡N⁺.")],
         [p] if p else None, "para",
         "Nitrate where the ring directs, reduce, then diazotise. The N stays on the carbon the NO₂ first went to.",
         prov("EAS position counted by RDKit, Rule D, then Rule Z", CH_AMINE, EAS_CONV + "; " + DIAZO_CONV),
         lead(start, "ethylbenzene", "three steps"), level=2, concepts=DIAZO + SYN + EAS, convention=EAS_CONV)


def quiz_d() -> None:
    """Section D: u10-diazo-sub, u10-diazo-route, u10-retro."""
    q = QD

    # u10-qd-family (L2): one diazonium salt, the products of four reagents as the options.
    dz = diazotise("Nc1cccc(Cl)c1")
    got = {r: replace_n2(dz, r) for r in ("CuCN", "CuBr", "H2O, heat", "KI")} if dz else {}
    pick(q, "u10-qd-family", "3-Chlorobenzenediazonium reacts with CuCN. Pick the product.",
         [o("cn", got.get("CuCN") or "C", "3-chlorobenzonitrile", "CuCN puts CN where the N₂ was, a new C-C bond. The Cl stays meta to it."),
          o("br", got.get("CuBr") or "CC", "1-bromo-3-chlorobenzene", "This is the CuBr product. Each copper salt brings its own group."),
          o("oh", got.get("H2O, heat") or "CCC", "3-chlorophenol", "This is what warm water gives, with no copper salt."),
          o("i", got.get("KI") or "CCCC", "1-chloro-3-iodobenzene", "This is the KI product. Iodide needs no copper.")],
         [got["CuCN"]] if got.get("CuCN") else None, "cn",
         "One diazonium salt, many products: the reagent names the group that replaces N₂. CuCN brings CN.",
         prov("Rule Z run per reagent", CH_AMINE, SAND_CONV), lead(dz or "C", "3-chlorobenzenediazonium", "CuCN"),
         level=2, concepts=DIAZO, convention=SAND_CONV)

    # u10-qd-temp (L2): which target needs a temporary NH2.
    cum = "CC(C)c1ccccc1"
    made = alkyl_op_products(cum)
    opts = {"meta": "CC(C)c1cccc(Br)c1", "para": "CC(C)c1ccc(Br)cc1", "ortho": "CC(C)c1ccccc1Br"}
    pick(q, "u10-qd-temp", "Each target starts from (propan-2-yl)benzene. Pick the one that needs a borrowed NH₂.",
         [o("meta", opts["meta"], "1-bromo-3-(propan-2-yl)benzene", "The alkyl group sends Br ortho and para only. Br meta to it needs an NH₂ to steer, then to be deleted."),
          o("para", opts["para"], "1-bromo-4-(propan-2-yl)benzene", "Para is where the alkyl group sends Br, so Br₂ and FeBr₃ make this directly."),
          o("ortho", opts["ortho"], "1-bromo-2-(propan-2-yl)benzene", "Ortho is one of the places the alkyl group sends Br. No borrowed NH₂ is needed.")],
         [v for v in opts.values() if canon(v) not in made], "meta",
         "A borrowed NH₂ earns its place when the start's own group cannot reach the position. An alkyl group never sends a group meta.",
         prov("ortho and para to the alkyl group counted by RDKit; the option outside that set is the key", CH_EAS, ALKYL_CONV),
         lead(cum, "(propan-2-yl)benzene", "the start"), level=2, concepts=EAS + SYN + DIAZO, convention=ALKYL_CONV)

    # u10-qd-space-count (L2, spaced from Section B): pick the route by carbon count.
    hal = "CC(C)(C)CCBr"
    target = canon("CC(C)(C)CCCN")
    ask(q, "u10-qd-space-count", "1-Bromo-3,3-dimethylbutane must become 4,4-dimethylpentan-1-amine. Choose the route.",
        [("cn", "NaCN, then LiAlH₄", "Cyanide adds one carbon by SN2, and LiAlH₄ makes it CH₂NH₂. Six carbons become seven."),
         ("azide", "NaN₃, then LiAlH₄", "Azide adds no carbon, so this stops at 3,3-dimethylbutan-1-amine, one short."),
         ("gabriel", "Phthalimide and KOH, then N₂H₄", "Gabriel adds no carbon either. It gives the six-carbon amine.")],
        {k: amine_route(hal, k) for k in ("cn", "azide", "gabriel")}, target, "cn",
        "Section B's habit: count the carbons first. One more than the start means the nitrile route.",
        prov("carbons counted by RDKit; each route run from the halide", CH_NITRILE, SN2_CONV),
        lead(target, "4,4-dimethylpentan-1-amine", "the target"), level=2, concepts=AMINE + SYN, convention=SN2_CONV)

    # u10-qd-order: the plan's sort is an order MCQ, as u10-dr-order is.
    start = "CCCc1ccc(N)cc1"
    good = ["Ac2O", "Br2", "H3O+", "diazotise", "H3PO2"]
    target = route_n(start, good)
    orders = {"good": good, "noac": ["Br2", "diazotise", "H3PO2"], "late": ["Ac2O", "Br2", "diazotise", "H3PO2", "H3O+"],
              "first": ["diazotise", "H3PO2", "Br2"]}
    ask(q, "u10-qd-order", "4-Propylaniline must become 1-bromo-3-propylbenzene. Choose the order.",
        [("good", "Protect, brominate, deprotect, diazotise, delete", "NHAc puts one Br beside the N. The NH₂ comes back, becomes N₂⁺, and H₃PO₂ deletes it, so Br ends meta to propyl."),
         ("noac", "Brominate, diazotise, delete", "Free NH₂ takes a Br at both ortho carbons, so the route ends with two Br."),
         ("late", "Protect, brominate, diazotise, delete, deprotect", "NaNO₂ and HCl need a free NH₂. The amide N cannot become N₂⁺, so the route stalls."),
         ("first", "Diazotise, delete, brominate", "The N leaves before the Br arrives, so only propyl directs, and Br goes para.")],
        {k: route_n(start, v) for k, v in orders.items()}, target, "good",
        "Borrow, steer, then delete. Protect so one Br goes on, brominate while the N steers, free the NH₂, then remove it through N₂⁺.",
        prov("each order run step by step: acylation, bromination, hydrolysis, Rule Z", CH_AMINE, OP_CONV + "; " + STRONGER_CONV + "; " + SAND_CONV),
        lead(target or "C", "1-bromo-3-propylbenzene", "the target"),
        brief="Protect = Ac₂O. Brominate = Br₂. Deprotect = H₃O⁺, heat. Diazotise = NaNO₂, HCl. Delete = H₃PO₂.",
        level=2, concepts=DIAZO + SYN + PROT, convention=OP_CONV)

    # u10-qd-reagent (L2, F16 sub-form 2): the reagent between diazonium salt and fluoroarene.
    dz = diazotise("COc1ccc(N)cc1")
    made = canon("COc1ccc(F)cc1")
    reagents = {"hbf4": "HBF4, heat", "cucl": "CuCl", "warm": "H2O, heat"}
    ask(q, "u10-qd-reagent", "Choose what turns 4-methoxybenzenediazonium into 1-fluoro-4-methoxybenzene.",
        [("hbf4", "HBF₄, then heat", "The tetrafluoroborate salt loses N₂ and BF₃ on heating, which leaves F on the ring."),
         ("cucl", "CuCl", "CuCl brings Cl, giving 1-chloro-4-methoxybenzene."),
         ("warm", "H₂O, heat", "Warm water brings OH, giving 4-methoxyphenol.")],
        {k: replace_n2(dz, v) for k, v in reagents.items()} if dz else {}, made, "hbf4",
        "F is the one halogen no copper salt delivers. The diazonium route to an aryl fluoride is HBF₄, then heat.",
        prov("Rule Z run per reagent, each product compared with the target", CH_AMINE, SAND_CONV),
        pair(named(dz or "C", "4-methoxybenzenediazonium"), named(made, "1-fluoro-4-methoxybenzene")),
        level=2, concepts=DIAZO, convention=SAND_CONV)

    # u10-qd-space-protect (L2, spaced from Section C): a route that needs Ac2O before Br2.
    target = canon("Oc1ccc(Br)cc1")
    orders = {"good": ["Ac2O", "Br2", "H3O+", "diazotise", "H2O, heat"], "noac": ["Br2", "diazotise", "H2O, heat"],
              "keep": ["Ac2O", "Br2", "diazotise", "H2O, heat"]}
    ask(q, "u10-qd-space-protect", "Aniline must become 4-bromophenol. Choose the route.",
        [("good", "Protect, brominate, deprotect, diazotise, warm", "NHAc lets one Br on, para. The NH₂ comes back, becomes N₂⁺, and warm water swaps it for OH."),
         ("noac", "Brominate, diazotise, warm", "Free aniline takes three Br, so this route ends at 2,4,6-tribromophenol."),
         ("keep", "Protect, brominate, diazotise, warm", "The acetyl group was never taken off. An amide N cannot become N₂⁺.")],
        {k: route_n(S["aniline"], v) for k, v in orders.items()}, target, "good",
        "Section C's protection still matters here. One Br needs the calmer NHAc ring, and the NH₂ must be free again before NaNO₂ and HCl.",
        prov("each route run step by step: acylation, para bromination, hydrolysis, Rule Z, the reagent table", CH_AMINE, OP_CONV + "; " + SAND_CONV),
        lead(target, "4-bromophenol", "the target"),
        brief="Protect = Ac₂O. Brominate = Br₂. Deprotect = H₃O⁺, heat. Diazotise = NaNO₂, HCl. Warm = H₂O, heat.",
        level=2, concepts=DIAZO + SYN + PROT, convention=OP_CONV)

    # u10-qd-draw (L3): product of a three-step diazonium route.
    s = "Nc1ccc([N+](=O)[O-])cc1"
    p = route(s, ["diazotise", "CuCl", "reduce"])
    draw(q, "u10-qd-draw", "4-Nitroaniline: NaNO₂ and HCl at 0 °C, then CuCl, then Sn and HCl. Draw the product.",
         "Follow each N. One leaves as N₂, the other is reduced.",
         lead(s, "4-nitroaniline", "NaNO₂, HCl; CuCl; Sn, HCl"),
         p or "C", "4-chloroaniline",
         "The NH₂ becomes N₂⁺ and CuCl swaps it for Cl. Then Sn and HCl reduce the NO₂ to a new NH₂, para to the Cl.",
         "Two N groups start on the ring. Only the NH₂ can be diazotised.",
         "Diazotise, substitute, then reduce. The ring's two N groups do different jobs.",
         prov("Rule Z, the reagent table, then Rule D", CH_AMINE, SAND_CONV + "; " + NITRO_CONV),
         [("stop", "O=[N+]([O-])c1ccc(Cl)cc1", "1-chloro-4-nitrobenzene", "That is the ring before the last step. Sn and HCl reduce the NO₂ to NH₂."),
          ("back", "Nc1ccc(N)cc1", "benzene-1,4-diamine", "The first NH₂ left as N₂, and CuCl put Cl there. Only the NO₂ becomes NH₂.")],
         DIAZO + SYN)

    # u10-qd-synth: the plan's typed synthesis is a "Draw it" of the route's product.
    p = route("c1ccccc1", ["NO2", "Br", "reduce", "diazotise", "CuCN"])
    draw(q, "u10-qd-synth", "Benzene: nitrate, brominate, reduce, diazotise, then CuCN. Draw the product.",
         "Nitrate = HNO₃, H₂SO₄. Brominate = Br₂, FeBr₃. Reduce = Sn, HCl. Diazotise = NaNO₂, HCl.",
         lead("c1ccccc1", "benzene", "five steps"),
         p or "C", "3-bromobenzonitrile",
         "NO₂ goes on first and sends Br meta. NO₂ becomes NH₂, then N₂⁺, and CuCN swaps that for CN, meta to Br.",
         "Find the group that was on the ring when Br arrived. It sets where Br goes.",
         "NO₂ placed the Br meta, then turned into CN through the diazonium salt.",
         prov("each step run in order: EAS position counted by RDKit, Rule D, Rule Z, the reagent table", CH_AMINE, EAS_CONV + "; " + SAND_CONV),
         [("para", "N#Cc1ccc(Br)cc1", "4-bromobenzonitrile", "That needs Br on first. Here NO₂ came first and sent the Br meta."),
          ("amine", "Nc1cccc(Br)c1", "3-bromoaniline", "That is the ring before the last two steps. NaNO₂ and HCl, then CuCN, replace the NH₂ with CN.")],
         DIAZO + SYN + EAS)


def quizzes() -> None:
    quiz_a()
    quiz_b()
    quiz_c()
    quiz_d()
    # No quiz question should draw the same molecule as a question of a lesson in its own section (the plan:
    # species checked against every block). A shared drawing is printed for the owner report, not refused.
    for quiz, lessons in QUIZ_STAGES.items():
        seen: dict[str, str] = {}
        for lesson in lessons:
            for e in POOLS.get(lesson, []):
                v = VISUALS.get(e.get("id", ""))
                if v is None:
                    continue
                figs = [v] if v.get("kind") == "structure" else [v["a"], v["b"]] if v.get("kind") == "pair" else []
                for f in figs:
                    seen.setdefault(json.dumps(f["figure"], sort_keys=True), e["id"])
        for e in POOLS.get(quiz, []):
            v = VISUALS.get(e["id"])
            if v is None:
                continue
            figs = [v] if v.get("kind") == "structure" else [v["a"], v["b"]] if v.get("kind") == "pair" else []
            for f in figs:
                hit = seen.get(json.dumps(f["figure"], sort_keys=True))
                if hit:
                    note(f"{e['id']}: its question drawing is also {hit}'s; check the questions differ")


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

def build() -> None:
    node_basicity()
    node_red_amination()
    node_amide_red()
    node_nitrile_red()
    node_nitro_red()
    node_diazonium()
    node_diazo_sub()
    node_acyl_protect()
    node_direct_alk()
    node_gabriel()
    node_azide()
    node_hofmann_r()
    node_curtius()
    node_hofmann_e()
    node_cope()
    node_azo()
    node_diazo_route()
    node_retro()
    import u10_dec04  # 5 Dec 2026 (orgo2-dec04, piece units-10-13): the three route questions, then the chosen exam
    u10_dec04.build_all(sys.modules[__name__])
    quizzes()
    if not COLLECT:
        u10_dec04.finish(sys.modules[__name__])
    check_names()
    for node, entries in POOLS.items():
        if not 6 <= len(entries) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 10 (amines and diazonium chemistry) problem pools, a DRAFT.
 * GENERATED by scripts/u10_pools.py. Do not edit by hand: edit the specs in
 * the script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (reaction SMARTS
 * and graph edits for reductive amination, amide, nitrile, nitro and azide
 * reductions, alkylation at N, Gabriel, Hofmann and Curtius, Hofmann and
 * Cope eliminations, diazotisation, the diazonium substitutions and azo
 * coupling; the lone pair class of each N; pKa from the course table in
 * packages/curriculum/src/pka.ts; atom balance for byproducts; every name
 * read back by OPSIN), and the script refuses to write this file when an
 * authored key disagrees with what it derived. Where an answer rests on an
 * authored convention RDKit cannot check (the basicity order, the reagent
 * table, para before ortho, the Hofmann alkene), the entry's provenance says so.
 *
 * Every pool in U10_POOLS is a LESSON pool: MCQs join the node's recognise
 * step, and the ladder and match boards fill the lesson's order and connect
 * slots (beats/template.ts planLesson). Ladders are built with createProblem
 * and createOrderingAnswer exactly as content/u5/pools.ts does; match boards
 * go through buildMatchBoard, so a bad board throws at import time.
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
    """The ladder() and match() helpers, the same text content/u5/pools.ts carries."""
    src = (REPO / "src" / "game" / "content" / "u5" / "pools.ts").read_text(encoding="utf-8")
    start = src.index("interface Expl {")
    end = src.index("/** Lesson pools keyed by map node id.")
    body = src[start:end].rstrip() + "\n\n"
    return body.replace('"u5-pool"', '"u10-pool"')


def ts(value) -> str:
    return json.dumps(pretty(value), ensure_ascii=False, indent=2)


def emit_table(name: str, nodes: list[str], doc: str) -> list[str]:
    out = [doc, f"export const {name}: UnitPools = {{"]
    for node in nodes:
        out.append(f"  {json.dumps(node)}: [")
        for e in POOLS[node]:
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
    out += emit_table("U10_POOLS", list(POOLS), "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U10_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U10_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    import u10_dec04
    out.append("/** The unit exam's chosen 20, one list per stage, interleaved by beats/practice/pools.ts (UNIT-10-PLAN; scripts/u10_dec04.py). */")
    out.append("export const U10_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u10_dec04.EXAM_SOURCES) + ");" + chr(10))
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U10_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def report_disagreements() -> None:
    """Where RDKit's own model and the course convention could part ways, printed for the owner report."""
    # RDKit's aromaticity flag on each ring N the unit draws, against a pi count done here.
    for name, smi in (("pyrrole", S["pyrrole"]), ("pyridine", "c1ccncc1")):
        m = mol(smi)
        n = m.GetAtomWithIdx(the_n(smi))
        print(f"{name}: RDKit aromatic N {n.GetIsAromatic()}, lone pair class {n_class(smi, the_n(smi))}")
    # Gasteiger charge on N, a crude computed proxy for lone pair availability, beside the course order.
    for name, smi in (("cyclohexanamine", S["chxa"]), ("aniline", S["aniline"]), ("acetamide", S["acetamide"])):
        m = Chem.AddHs(mol(smi))
        rdPartialCharges.ComputeGasteigerCharges(m)
        print(f"{name}: Gasteiger charge on N {m.GetAtomWithIdx(the_n(smi)).GetDoubleProp('_GasteigerCharge'):.4f}")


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
    report_disagreements()
    for n in NOTES:
        print("note: " + n)
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
