"""
Unit 7 (aldehydes and ketones: nucleophilic addition) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u7_pools.py
Writes:  src/game/content/u7/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u5_pools.py: the figure, naming, entry and emit helpers are
copied from it unchanged. Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the hundred answers. Each is a graph edit on
RDKit molecules; the script never types a product. A nucleophile is written as
a SMILES with one [*] marking the atom that bonds (two for a diol or dithiol).

A. Addition: the nucleophile bonds to the aldehyde or ketone carbon, the C=O
   becomes C-O, and workup puts H on the O (or leaves the alkoxide, when an
   item asks for the intermediate). Grignard, organolithium, hydride, cyanide,
   water and one alcohol all run through this one edit.

C. Condensation: the C=O oxygen leaves (as water) and the carbonyl carbon bonds
   to the nucleophile instead: one double bond (C=N for an imine, oxime,
   hydrazone; C=C for a Wittig or HWE alkene) or two single bonds (an acetal or
   thioacetal; one ring when both ends belong to one diol).

E. Enamine: a secondary amine bonds by a single bond, the oxygen leaves, and a
   C=C forms to each alpha carbon that carries an H, so every constitutional
   enamine comes out. A tertiary amine has no N-H and gives nothing.

H. Hydrolysis runs C or E backwards: the C=N, the enamine N-C, or both acetal
   C-O bonds are cut and the carbon gets its C=O back.

R. Reductions: hydride turns C=O into CH-OH. LiAlH4 also cuts an ester's acyl
   C-O bond and reduces the acyl carbon to CH2-OH. To CH2 (Clemmensen,
   Wolff-Kishner, Raney Ni on a thioacetal): the oxygen (or both sulfurs) is
   removed and the carbon takes H in its place.

K. 1,4 addition: on C=C-C=O the nucleophile bonds to the far alkene carbon,
   that C=C becomes single and the C=O stays (the keto form; the enol and keto
   forms are compared with RDKit's tautomer scoring where an item asks).

B. Baeyer-Villiger: an O is inserted between the carbonyl carbon and the group
   that moves. Which group moves is migratory aptitude (H > 3 > 2 = aryl > 1 >
   methyl), an authored convention; the script refuses a ketone where two
   groups of different kinds tie.

O. Aldehyde oxidation inserts O into the aldehyde C-H. No C-H, no reaction.
   Cannizzaro (an aldehyde with no alpha H) gives one alcohol (rule R) and one
   carboxylate. MPV and Oppenauer are rule R and its reverse with propan-2-ol
   and acetone as the partners.

Mass balance. Where an item asks for a byproduct (water, N2, Ph3PO, a
phosphate, acetone), the right one is the only candidate whose atoms balance,
counted by RDKit.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing.

What is a CONVENTION, flagged in each entry's provenance and printed by the
run: which carbonyl is more reactive or more hydrated (counted from alkyl and
halogen substituents; RDKit's Gasteiger charges disagree, see the owner
report), hard nucleophiles add 1,2 and cuprates 1,4, NaBH4 leaves an ester,
acetals survive base and fall apart in aqueous acid, an HWE gives the E alkene,
migratory aptitude, which reagents oxidise only aldehydes (Tollens), and that
formaldehyde is the one oxidised in a crossed Cannizzaro.

CHECK SOURCE, never adapted: OpenStax Organic Chemistry (CC BY-NC-SA 4.0)
chapter 19 is NAMED as the check for each entry. It was not read in this
drafting run: the check is owed, and the owner report says so.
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
OUT = REPO / "src" / "game" / "content" / "u7" / "pools.ts"

SCRIPT = "scripts/u7_pools.py"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u7_opsin_"))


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
        brs = [n.GetIdx() for n in a.GetNeighbors() if n.GetSymbol() == "Br"]
        if a.GetSymbol() == "Mg" and a.GetDegree() == 2 and len(brs) == 1:
            # a Grignard made in a route (u7_dec04 "mg") is written MgBr, as a textbook writes it
            condensed[a.GetIdx()] = ("MgBr", "BrMg")
            hidden |= set(brs)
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
        # Round 3 (critic, c-rt-r4.png): a centred two-letter label (Cl, Br) is about 16 wide, so a diagonal
        # bond trimmed by 6 still ran into its second letter. Stop the bond where it leaves the label's box.
        def trim_at(k: int) -> float:
            if m.GetAtomWithIdx(k).GetSymbol() in ("Cl", "Br") and abs(ux) > 0.3:
                return min(max(trim, min(8.5 / abs(ux), 5.5 / max(abs(uy), 1e-6))), length * 0.5)
            return trim
        if i in labelled:
            t_i = trim_at(i)
            x1, y1 = x1 + ux * t_i, y1 + uy * t_i
        if j in labelled:
            t_j = trim_at(j)
            x2, y2 = x2 - ux * t_j, y2 - uy * t_j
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
            nbs = [n.GetIdx() for n in a.GetNeighbors()]
            dx = x - at(nbs[0])[0] if hs == 1 and len(nbs) == 1 else 0.0  # OH, SH, NH; an NH_2 stays centred to fit the box
            # 10 Dec 2026 (critic, rt-r2.png): a centred "OH" whose bond leaves to the right ran through
            # the H. A terminal group is written from its atom away from the bond, as condensed ones are.
            if dx > 3:
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": t, "size": 13, "anchor": "start"})
            elif dx < -3:
                t = "H" + (f"_{hs}" if hs > 1 else "") + sym
                labels.append({"x": r1(x + 4.5), "y": r1(y + 5), "t": t, "size": 13, "anchor": "end"})
            else:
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
    if not id.startswith("u7-"):
        fail(f"{id}: ids start u7-")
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
        "problemId": "u7-pool-" + id,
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
# The Unit 7 model: graph edits on the aldehyde or ketone C=O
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


ESTER = Chem.MolFromSmarts("[CX3](=[OX1])[OX2][#6]")


def lialh4(smi: str) -> list[str]:
    """Rule R with LiAlH4: ketones and aldehydes to alcohols, each ester to two alcohols."""
    m = mol(reduce_co(smi)) if co_sites(smi) else mol(smi)
    rw = Chem.RWMol(m)
    for c, o, oa, _ in m.GetSubstructMatches(ESTER):
        rw.RemoveBond(c, oa)
        rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    return frags(rw)


# -- Rule C: condensation

def condense(smi: str, nu: str, site: tuple[int, int] | None = None) -> str:
    c, o = site or the_co(smi)
    rw, heads, dummies = merge(smi, nu)
    if len(heads) == 1:
        rw.AddBond(c, heads[0], DOUBLE)
    else:
        for h in heads:
            rw.AddBond(c, h, SINGLE)
    drop(rw, dummies + [o])
    return one(rw)


def amine_hs(smi: str) -> int:
    n = match_one(smi, "[NX3;!$(N-C=O)]")
    return mol(smi).GetAtomWithIdx(n[0]).GetTotalNumHs()


def enamines(smi: str, nu: str) -> list[str]:
    """Rule E: one product per alpha carbon that carries an H."""
    c, o = the_co(smi)
    m = mol(smi)
    alphas = [n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors()
              if n.GetSymbol() == "C" and not n.GetIsAromatic() and n.GetTotalNumHs() > 0]
    out = set()
    for a in alphas:
        rw, heads, dummies = merge(smi, nu)
        rw.AddBond(c, heads[0], SINGLE)
        rw.GetBondBetweenAtoms(c, a).SetBondType(DOUBLE)
        drop(rw, dummies + [o])
        out.add(one(rw))
    return sorted(out)


def with_amine(smi: str, amine: str) -> list[str]:
    """Primary amine: the imine. Secondary: every enamine. Tertiary: nothing."""
    hs = amine_hs(amine)
    if hs == 2:
        return [condense(smi, as_nu(amine, "[NX3;H2]"))]
    if hs == 1:
        return enamines(smi, as_nu(amine, "[NX3;H1]"))
    return []


# -- Rule H: hydrolysis

def new_o(rw: Chem.RWMol, c: int, order=DOUBLE) -> int:
    i = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(c, i, order)
    return i


def hydrolyse_imine(smi: str) -> list[str]:
    c, n = match_one(smi, "[CX3]=[NX2]")
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(c, n)
    new_o(rw, c)
    return frags(rw)


def hydrolyse_enamine(smi: str) -> list[str]:
    n, c, a = match_one(smi, "[NX3]-[CX3]=[CX3]")
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(n, c)
    rw.GetBondBetweenAtoms(c, a).SetBondType(SINGLE)
    new_o(rw, c)
    return frags(rw)


def hydrolyse_acetal(smi: str) -> list[str]:
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts("[CX4]([OX2,SX2;!H1][#6])[OX2,SX2;!H1][#6]"))
    centres = {h[0] for h in hits}
    if len(centres) != 1:
        raise ValueError(f"{smi}: {len(centres)} acetal carbons")
    c = hits[0][0]
    rw = Chem.RWMol(mol(smi))
    for h in [x for x in (hits[0][1], hits[0][3])]:
        rw.RemoveBond(c, h)
    new_o(rw, c)
    return frags(rw)


# -- Rule R, to CH2

def to_ch2(smi: str) -> str:
    c, o = the_co(smi)
    rw = Chem.RWMol(mol(smi))
    drop(rw, [o])
    return one(rw)


def raney(smi: str) -> list[str]:
    """Every sulfur removed; each carbon it held takes an H instead."""
    rw = Chem.RWMol(mol(smi))
    drop(rw, [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "S"])
    return frags(rw)


# -- Rule K: 1,4 addition

def conj(smi: str, nu: str) -> str:
    b, a, c, o = match_one(smi, "[CX3]=[CX3]-[CX3]=[OX1]")
    rw, heads, dummies = merge(smi, nu)
    rw.GetBondBetweenAtoms(b, a).SetBondType(SINGLE)
    rw.AddBond(b, heads[0], SINGLE)
    drop(rw, dummies)
    return one(rw)


def keto_form(smi: str) -> str:
    return Chem.MolToSmiles(rdMolStandardize.TautomerEnumerator().Canonicalize(mol(smi)))


# -- Rule B: Baeyer-Villiger; rule O: oxidation

APTITUDE = {"H": 5, "tertiary": 4, "secondary": 3, "aryl": 3, "primary": 2, "methyl": 1}


def group_kind(m: Chem.Mol, c: int, g: int | None) -> str:
    if g is None:
        return "H"
    a = m.GetAtomWithIdx(g)
    if a.GetIsAromatic():
        return "aryl"
    return ["methyl", "primary", "secondary", "tertiary"][cdeg(m, g) - 1]


def insert_o(smi: str, c: int, g: int | None, charge: int = 0) -> str:
    rw = Chem.RWMol(mol(smi))
    if g is None:
        o = new_o(rw, c, SINGLE)
        rw.GetAtomWithIdx(o).SetFormalCharge(charge)
    else:
        rw.RemoveBond(c, g)
        o = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(c, o, SINGLE)
        rw.AddBond(o, g, SINGLE)
    return one(rw)


def bv(smi: str) -> tuple[str, str] | None:
    """(product, kind of group that moved), or None when two groups of different kinds tie."""
    c, o = the_co(smi)
    m = mol(smi)
    groups: list[int | None] = [n.GetIdx() for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetIdx() != o]
    if m.GetAtomWithIdx(c).GetTotalNumHs():
        groups.append(None)
    kinds = {g: group_kind(m, c, g) for g in groups}
    best = max(APTITUDE[k] for k in kinds.values())
    top = [g for g, k in kinds.items() if APTITUDE[k] == best]
    if len({kinds[g] for g in top}) != 1:
        return None
    products = {insert_o(smi, c, g) for g in top}
    if len(products) != 1:
        return None
    return products.pop(), kinds[top[0]]


def oxidise_ald(smi: str, charge: int = 0) -> list[str]:
    c, o = the_co(smi)
    if mol(smi).GetAtomWithIdx(c).GetTotalNumHs() == 0:
        return []
    return [insert_o(smi, c, None, charge)]


def alpha_h(smi: str) -> int:
    c, _ = the_co(smi)
    a = mol(smi).GetAtomWithIdx(c)
    return sum(n.GetTotalNumHs() for n in a.GetNeighbors()
               if n.GetSymbol() == "C" and n.GetHybridization() == Chem.HybridizationType.SP3)


def cannizzaro(smi: str) -> list[str]:
    """No alpha H: one molecule to the alcohol, one to the carboxylate. Else nothing."""
    if alpha_h(smi) > 0:
        return []
    return sorted([reduce_co(smi), oxidise_ald(smi, charge=-1)[0]])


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


def reactivity(smi: str) -> tuple[int, int]:
    """CONVENTION: halogens on the alpha carbons first, then fewer carbons on the C=O carbon, means more reactive."""
    c, _ = the_co(smi)
    m = mol(smi)
    hal = sum(1 for n in m.GetAtomWithIdx(c).GetNeighbors() for x in n.GetNeighbors() if x.GetSymbol() in ("F", "Cl", "Br"))
    return (hal, -cdeg(m, c))


def gasteiger_c(smi: str) -> float:
    c, _ = the_co(smi)
    m = Chem.AddHs(mol(smi))
    rdPartialCharges.ComputeGasteigerCharges(m)
    return m.GetAtomWithIdx(c).GetDoubleProp("_GasteigerCharge")


def label_ez(smi: str, want: str) -> str:
    """The stereoisomer of `smi` whose one C=C RDKit labels `want` (E or Z) by CIP."""
    for iso in EnumerateStereoisomers(mol(smi)):
        Chem.AssignStereochemistry(iso, cleanIt=True, force=True)
        labels = [b.GetStereo() for b in iso.GetBonds() if b.GetStereo() != Chem.BondStereo.STEREONONE]
        if len(labels) != 1:
            continue
        rdCIPLabeler.AssignCIPLabels(iso)
        cip = [b.GetProp("_CIPCode") for b in iso.GetBonds() if b.HasProp("_CIPCode")]
        if cip == [want]:
            return Chem.MolToSmiles(iso)
    raise ValueError(f"{smi}: no {want} isomer")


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


CH = "ch. 19"
CH_ACID = "ch. 20"
CARB = ("carbonyl_chemistry",)
NUC = ("nucleophilic_addition_carbon",)
OXY = ("nucleophilic_addition_oxygen",)
NIT = ("nucleophilic_addition_nitrogen",)
PROT = ("protecting_group_strategy",)
RED = ("oxidation_state_ladder",)
EWG = ("carbonyl_chemistry", "ewg_edg_rubric")
CONJ = ("conjugate_addition",)

S = {
    "hcho": "C=O",
    "mecho": "CC=O",
    "etcho": "CCC=O",
    "acetone": "CC(C)=O",
    "butanone": "CCC(C)=O",
    "chx": "O=C1CCCCC1",
    "cpn": "O=C1CCCC1",
    "phcho": "O=Cc1ccccc1",
    "acph": "CC(=O)c1ccccc1",
    "pent3": "CCC(=O)CC",
    "pinacolone": "CC(=O)C(C)(C)C",
    "chloral": "O=CC(Cl)(Cl)Cl",
    "pivald": "CC(C)(C)C=O",
    "chxenone": "O=C1C=CCCC1",
    "mvk": "C=CC(C)=O",
    "mesityl": "CC(=O)C=C(C)C",
    "keto_ester": "CC(=O)CCC(=O)OC",
}


# ---------------------------------------------------------------------------
# u7-mechanism
# ---------------------------------------------------------------------------

def node_mechanism() -> None:
    node = "u7-mechanism"
    s = S["acetone"]
    c, o = the_co(s)
    m = Chem.AddHs(mol(s))
    rdPartialCharges.ComputeGasteigerCharges(m)
    plus = "C" if m.GetAtomWithIdx(c).GetDoubleProp("_GasteigerCharge") > 0 > m.GetAtomWithIdx(o).GetDoubleProp("_GasteigerCharge") else "O"
    ask(node, "u7-mech-meet", "A nucleophile attacks propanone's C=O. Choose the atom it bonds to.",
        [("c", "The carbonyl carbon", "Oxygen pulls the shared electrons toward itself, so the carbon is electron poor (partial plus). Electron-rich nucleophiles go there."),
         ("o", "The carbonyl oxygen", "The oxygen is the electron-rich end (partial minus). That end attracts acids, not nucleophiles."),
         ("me", "A methyl carbon", "A methyl carbon has only C-H and C-C bonds. With no pi bond to break, a nucleophile has nowhere to put its electrons.")],
        {"c": "C", "o": "O", "me": "Me"}, plus, "c",
        "Because oxygen pulls the shared C=O electrons toward itself, the carbon is left partly positive, and that electron-poor carbon is where an electron-rich nucleophile bonds.",
        prov("Gasteiger partial charges: carbonyl C positive, O negative", CH),
        lead(s, "propan-2-one", "propanone"), level=0, concepts=CARB)

    pick(node, "u7-mech-alkoxide", "CH₃MgBr has added to propanone, but no acid has gone in. Find what the flask holds.",
         [("alk", add(s, "[*]C", alkoxide=True), "2-methylpropan-2-olate", "2-Methylpropan-2-olate",
           "The methyl bonds to the carbonyl carbon as the pi electrons move onto oxygen. Nothing has protonated that oxygen yet, so it is an alkoxide."),
          ("alc", "CC(C)(C)O", "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "The alcohol only appears after workup. Until you add acid, a Grignard flask holds no proton source."),
          ("h", "CC(C)[O-]", "propan-2-olate", "Propan-2-olate",
           "Propan-2-olate has an H where the new group should be. The Grignard brings a methyl, so the new bond is C-CH₃.")],
         [add(s, "[*]C", alkoxide=True)], "alk",
         "The oxygen stays negative until a separate workup step, because a Grignard flask has nothing that can give it a proton.",
         prov("Rule A, alkoxide left unprotonated", CH),
         lead(s, "propan-2-one", "propanone + CH₃MgBr"), concepts=NUC)

    alk = add(s, "[*]C", alkoxide=True)
    pick(node, "u7-mech-workup", "H₃O⁺ goes into the alkoxide from propanone and CH₃MgBr. Name the product.",
         [("alc", "CC(C)(C)O", "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "Workup only adds a proton to the negative oxygen. The carbon skeleton is already complete."),
          ("ene", "C=C(C)C", "2-methylprop-1-ene", "2-Methylpropene",
           "Getting there means losing water, a dehydration. Cold dilute workup only protonates the alkoxide and does not eliminate."),
          ("ket", s, "propan-2-one", "Propanone",
           "The methyl does not leave again. A carbanion is a very poor leaving group, so the addition is not reversed.")],
         [canon(alk.replace("[O-]", "O"))], "alc",
         "Workup is a separate step, and its only job is to put a proton on the negative oxygen, because the methyl has already added and the skeleton is complete before any acid goes in.",
         prov("Rule A, then the O- protonated", CH),
         structure(alk, "2-methylpropan-2-olate", "alkoxide + H₃O⁺"), concepts=NUC)

    prod = add(s, "[*]C")
    pm = mol(prod)
    cc = [a for a in pm.GetAtoms() if a.GetSymbol() == "C" and any(n.GetSymbol() == "O" for n in a.GetNeighbors())][0]
    hyb = str(cc.GetHybridization()).lower()
    ask(node, "u7-mech-sp3", "State the hybridisation of the old carbonyl carbon after addition.",
        [("sp3", "sp³, four single bonds", "It now bonds to O, to the nucleophile, to both of its old groups. Four sigma bonds make it tetrahedral."),
         ("sp2", "sp², still trigonal", "The pi bond is gone, so nothing keeps it flat. Trigonal was the starting carbonyl."),
         ("sp", "sp, linear", "sp needs two pi bonds, as in a nitrile or alkyne carbon. This carbon has none.")],
        {"sp3": "sp3", "sp2": "sp2", "sp": "sp"}, hyb, "sp3",
        "After addition the carbon has four sigma bonds (to O, to the nucleophile and to its two old groups) and no pi bond, which makes it tetrahedral sp³ instead of flat sp².",
        prov("RDKit hybridisation of the carbinol carbon in the product", CH),
        lead(prod, "2-methylpropan-2-ol", "after addition"), concepts=CARB)

    trio = {"hcho": S["hcho"], "mecho": S["mecho"], "acetone": S["acetone"]}
    best = max(trio, key=lambda k: reactivity(trio[k]))
    pick(node, "u7-mech-reactive", "Find the carbonyl that a nucleophile attacks fastest.",
         [("hcho", S["hcho"], "formaldehyde", "Methanal",
           "With no alkyl groups, nothing crowds the carbon or feeds it electrons, so it is the most electrophilic."),
          ("mecho", S["mecho"], "acetaldehyde", "Ethanal",
           "One methyl gives the carbon a little electron density plus a little bulk. Ethanal stays reactive, though less so than methanal."),
          ("acetone", S["acetone"], "propan-2-one", "Propanone",
           "Two alkyl groups crowd the carbon while donating electrons to it. That makes ketones the least reactive of the three.")],
         [trio[best]], "hcho",
         "Every alkyl group on the carbonyl carbon feeds it electron density. It also gets in the nucleophile's way. Methanal has none, ethanal has one and propanone has two, which is why the rates fall in that order.",
         prov("carbon neighbours of each carbonyl carbon counted", CH, "fewer alkyl groups on C=O means more reactive"),
         lead(S["mecho"], "acetaldehyde", "three carbonyls"), level=2, concepts=EWG,
         convention="fewer alkyl groups on C=O means more reactive")

    p = add(S["mecho"], "[*]CC")
    ask(node, "u7-mech-racemic", "Ethanal takes CH₃CH₂MgBr, then H₃O⁺. Describe the butan-2-ol you get.",
        [("rac", "Racemic butan-2-ol", "Both enantiomers form. The ethyl reaches the flat carbonyl carbon equally well from either face."),
         ("one", "One enantiomer of butan-2-ol", "Making one enantiomer needs something chiral in the flask. Nothing here is."),
         ("none", "Butan-2-ol with no stereocentre", "C2 carries four different groups (H, OH, methyl, ethyl), which makes it a stereocentre.")],
        {"rac": ("racemic", 1), "one": ("single", 1), "none": ("racemic", 0)}, outcome(p, S["mecho"], "CC[Mg]Br"), "rac",
        "A flat carbonyl carbon has two faces and the ethyl reaches both equally well. With nothing chiral in the flask to tip the balance, the two enantiomers come out in equal amounts, which is a racemic mixture.",
        prov("Rule A, then RDKit counts stereocentres in the product; reactants are achiral", CH),
        lead(S["mecho"], "acetaldehyde", "ethanal + CH₃CH₂MgBr"), level=2, concepts=("prochirality_re_si",))


# ---------------------------------------------------------------------------
# u7-hydration
# ---------------------------------------------------------------------------

def node_hydration() -> None:
    node = "u7-hydration"
    s = S["chx"]
    pick(node, "u7-hyd-meet", "Cyclohexanone sits in water with a trace of acid. Choose the hydrate it forms.",
         [("gem", hydrate(s), "cyclohexane-1,1-diol", "Cyclohexane-1,1-diol",
           "Water adds across the C=O, OH to the carbon, H to the oxygen. That leaves both OH groups on one carbon, which is what a gem-diol is."),
          ("vic", "OC1CCCCC1O", "cyclohexane-1,2-diol", "Cyclohexane-1,2-diol",
           "OH on two neighbouring carbons comes from alkene chemistry. Here water adds to the one carbonyl carbon."),
          ("ol", "OC1CCCCC1", "cyclohexanol", "Cyclohexanol",
           "Cyclohexanol would take a reduction, which puts H on the carbon. Water brings an OH to that carbon instead.")],
         [hydrate(s)], "gem",
         "When water adds across the C=O, its OH lands on the carbon and its H on the oxygen, which leaves one carbon holding two OH groups, the arrangement called a gem-diol.",
         prov("Rule A with water", CH), lead(s, "cyclohexanone", "cyclohexanone + H₂O"), level=0, concepts=OXY)

    s = S["hcho"]
    pick(node, "u7-hyd-hcho", "Most of the methanal in a water solution is not methanal at all. Identify what it is.",
         [("diol", hydrate(s), "methanediol", "Methanediol",
           "Water adds across the C=O to give CH₂(OH)₂. For methanal this hydrate is most of what is in the flask."),
          ("meoh", "CO", "methanol", "Methanol",
           "Methanol needs a hydride to put H on the carbon. Water can only give the carbon an OH."),
          ("acid", "O=CO", "formic acid", "Methanoic acid",
           "Getting to the acid takes an oxidation. Adding water leaves the carbon's oxidation level where it was.")],
         [hydrate(s)], "diol",
         "Water adding across the C=O gives CH₂(OH)₂, which leaves the carbon with two bonds to oxygen, the same number it started with. Methanol would need a reduction and methanoic acid an oxidation, and adding water is neither.",
         prov("Rule A with water", CH), lead(s, "formaldehyde", "methanal in water"), concepts=OXY)

    trio = {"chloral": S["chloral"], "mecho": S["mecho"], "acetone": S["acetone"]}
    best = max(trio, key=lambda k: reactivity(trio[k]))
    pick(node, "u7-hyd-chloral", "Put these three carbonyls in water. Find the one with the most hydrate at equilibrium.",
         [("chloral", S["chloral"], "2,2,2-trichloroacetaldehyde", "Trichloroethanal",
           "Three chlorines pull electron density away from the carbonyl carbon. That makes the C=O less stable, which is why the hydrate wins."),
          ("mecho", S["mecho"], "acetaldehyde", "Ethanal",
           "Ethanal has a plain methyl where trichloroethanal has CCl₃. Without the chlorines the C=O holds on better, so less hydrate forms."),
          ("acetone", S["acetone"], "propan-2-one", "Propanone",
           "Two alkyl groups stabilise the C=O. They also crowd the hydrate, so very little of it forms.")],
         [trio[best]], "chloral",
         "The CCl₃ group pulls electron density off the carbonyl carbon, which makes the C=O less stable than its hydrate. Ethanal's methyl and propanone's two alkyl groups push the other way, toward the carbonyl.",
         prov("halogens on the alpha carbon and alkyl groups on C=O counted", CH, "electron-withdrawing groups favour the hydrate"),
         lead(S["chloral"], "2,2,2-trichloroacetaldehyde", "three carbonyls in water"), level=2, concepts=EWG,
         convention="electron-withdrawing groups favour the hydrate")

    # 18O exchange: the hydrate's two OH are equal, so losing either one is allowed.
    s = S["acetone"]
    hyd = add(s, "[*][18OH]")
    rw = mol(hyd)
    gem = match_one(hyd, "[CX4]([OX2H])[OX2H]")
    backs = set()
    for leave in (gem[1], gem[2]):
        e = Chem.RWMol(rw)
        keep = gem[2] if leave == gem[1] else gem[1]
        e.GetAtomWithIdx(keep).SetNumExplicitHs(0)
        e.GetBondBetweenAtoms(gem[0], keep).SetBondType(DOUBLE)
        drop(e, [leave])
        backs.add(one(e))
    labelled = canon("[18O]=C(C)C") in backs
    ask(node, "u7-hyd-label", "Propanone sits in H₂¹⁸O with a trace of acid. Follow the ¹⁸O.",
        [("co", "In the C=O of propanone", "The hydrate has two equal OH groups, one of them ¹⁸O. Losing the ordinary OH gives back propanone carrying ¹⁸O."),
         ("water", "Only in the water", "For the label to stay in the water, the hydrate would always have to lose the labelled OH. But the two OH groups are equivalent, and either one can leave."),
         ("ch3", "On a methyl carbon", "No step touches the methyl groups, because only the carbonyl carbon gains and loses oxygen.")],
        {"co": True, "water": False, "ch3": "methyl"}, labelled, "co",
        "The hydrate holds one ordinary OH and one ¹⁸OH on the same carbon. The two are equivalent, and either can leave. Hydration is reversible, so each time the ordinary OH goes, the propanone that re-forms carries the label.",
        prov("Rule A with H2(18)O, then each OH removed in turn and the products compared", CH),
        lead(s, "propan-2-one", "propanone in H₂¹⁸O"), concepts=OXY)

    diff = {k: atoms_of([hydrate(S["butanone"])]).get(k, 0) - atoms_of([S["butanone"]]).get(k, 0) for k in ("H", "O")}
    ask(node, "u7-hyd-atoms", "Compare butanone with its hydrate atom by atom. Work out what the ketone gained.",
        [("h2o", "H₂O, H to O and OH to C", "Compared with butanone, the hydrate has two extra H plus one extra O. That is one water split across the C=O."),
         ("h2", "H₂, one H to each atom", "Adding H₂ is a reduction, to butan-2-ol. The hydrate has also gained an oxygen, and H₂ cannot supply one."),
         ("o", "One O, nothing else", "An extra O alone would be an oxidation, but the hydrate also has two more H than butanone.")],
        {"h2o": {"H": 2, "O": 1}, "h2": {"H": 2, "O": 0}, "o": {"H": 0, "O": 1}}, diff, "h2o",
        "Two extra H and one extra O add up to one water molecule, which splits with H going to the oxygen and OH to the carbon.",
        prov("Rule A with water; atoms counted on both sides", CH),
        lead(S["butanone"], "butan-2-one", "butanone + H₂O"), concepts=OXY)

    trio = {"hfa": "FC(F)(F)C(=O)C(F)(F)F", "acetone": S["acetone"], "pent3": S["pent3"]}
    best = max(trio, key=lambda k: reactivity(trio[k]))
    pick(node, "u7-hyd-fluoro", "In water, one of these ketones is mostly hydrate. Spot it.",
         [("hfa", trio["hfa"], "1,1,1,3,3,3-hexafluoropropan-2-one", "Hexafluoropropanone",
           "Six fluorines strip electron density from the carbonyl carbon. The C=O is so destabilised that the hydrate dominates."),
          ("acetone", trio["acetone"], "propan-2-one", "Propanone",
           "Two methyls feed electron density to the carbonyl carbon, which stabilises the C=O. The hydrate stays a tiny fraction."),
          ("pent3", trio["pent3"], "pentan-3-one", "Pentan-3-one",
           "Two ethyls donate as much as propanone's methyls, with more bulk around the carbon, so even less hydrate forms.")],
         [trio[best]], "hfa",
         "Six fluorines pull so much electron density off the carbonyl carbon that the hydrate takes over, while the electron-donating alkyl groups of propanone and pentan-3-one hold on to the C=O.",
         prov("halogens on the alpha carbons counted", CH, "electron-withdrawing groups favour the hydrate"),
         lead(S["acetone"], "propan-2-one", "three ketones in water"), level=2, concepts=EWG,
         convention="electron-withdrawing groups favour the hydrate")


def hydrate(smi: str) -> str:
    return add(smi, "[*]O")


# ---------------------------------------------------------------------------
# u7-acetal
# ---------------------------------------------------------------------------

def node_acetal() -> None:
    node = "u7-acetal"
    s = S["etcho"]
    hemi = add(s, "[*]OC")
    acetal = condense(s, "[*]OC.[*]OC")
    pick(node, "u7-acl-meet", "One CH₃OH adds to propanal with a trace of acid. Name the first adduct that forms.",
         [("hemi", hemi, "1-methoxypropan-1-ol", "1-Methoxypropan-1-ol",
           "One alcohol adds across the C=O, leaving OCH₃ beside OH on the same carbon. That pairing is a hemiacetal."),
          ("acetal", acetal, "1,1-dimethoxypropane", "1,1-Dimethoxypropane",
           "Getting there takes a second methanol plus the loss of water. With one equivalent, the first adduct is the hemiacetal."),
          ("ester", "CCC(=O)OC", "methyl propanoate", "Methyl propanoate",
           "An ester still has a C=O, but addition uses the C=O up. Nothing here oxidises the carbon either.")],
         [hemi], "hemi",
         "With only one methanol to add, the C=O opens once, which leaves the old carbonyl carbon holding one OCH₃ and one OH. A carbon with an OR and an OH is a hemiacetal; the acetal needs a second methanol and the loss of water.",
         prov("Rule A with methanol", CH), lead(s, "propanal", "propanal + CH₃OH"), level=0, concepts=OXY)

    pick(node, "u7-acl-acetal", "Propanal in excess CH₃OH and acid, water removed as it forms. Find the product.",
         [("acetal", acetal, "1,1-dimethoxypropane", "1,1-Dimethoxypropane",
           "Acid protonates the hemiacetal's OH, which leaves as water. A second methanol takes its place, and one carbon carrying two OR groups is an acetal."),
          ("hemi", hemi, "1-methoxypropan-1-ol", "1-Methoxypropan-1-ol",
           "Excess alcohol with the water taken out pushes the reaction past the hemiacetal to the acetal."),
          ("ether", "CCCOC", "1-methoxypropane", "1-Methoxypropane",
           "Only one C-O bond is left on the old carbonyl carbon of this ether. An acetal keeps two there.")],
         [acetal], "acetal",
         "Acid protonates the hemiacetal's OH and it leaves as water. A second methanol bonds where it was. Excess methanol pushes that step forward, and so does taking the water out.",
         prov("Rule C with two methanols", CH), lead(s, "propanal", "propanal + excess CH₃OH"), concepts=OXY)

    s = S["chx"]
    cyc = condense(s, "[*]OCCO[*]")
    pick(node, "u7-acl-diol", "Cyclohexanone reacts with ethane-1,2-diol and acid. Pick out what you isolate.",
         [("cyc", cyc, "1,4-dioxaspiro[4.5]decane", "1,4-Dioxaspiro[4.5]decane",
           "Both OH groups of one diol bond to the carbonyl carbon, closing a five-membered ring. That ring is a cyclic acetal."),
          ("open", "OCCOC1(O)CCCCC1", "1-(2-hydroxyethoxy)cyclohexan-1-ol", "Open hemiacetal",
           "The open hemiacetal forms on the way. Its second OH sits close by, so it closes the ring as water leaves."),
          ("ether", "OCCOC1CCCCC1", "2-(cyclohexyloxy)ethan-1-ol", "2-(Cyclohexyloxy)ethanol",
           "Here the ring carbon has traded an oxygen for an H, which would take a reducing agent. None is present.")],
         [cyc], "cyc",
         "Once the first OH has added, the diol's second OH sits close by, which is why it closes the ring as water leaves. Both OH groups end up on the same carbon, giving a cyclic acetal with a five-membered 1,3-dioxolane ring.",
         prov("Rule C with both ends of one diol", CH), lead(s, "cyclohexanone", "cyclohexanone + HOCH₂CH₂OH"), concepts=OXY)

    s = "OCCCCC=O"
    lactol = intramolecular_hemiacetal(s)
    pick(node, "u7-acl-lactol", "5-Hydroxypentanal closes on itself to a cyclic hemiacetal. Find the ring it makes.",
         [("six", lactol, "oxan-2-ol", "Oxan-2-ol",
           "The OH on C5 reaches the C1 carbonyl, so the ring holds C1 to C5 plus the O, six atoms in all."),
          ("five", "OC1CCCO1", "oxolan-2-ol", "Oxolan-2-ol",
           "A five-membered ring needs the OH on C4. Here it is on C5, so the ring is one atom bigger."),
          ("diol", "OCCCCCO", "pentane-1,5-diol", "Pentane-1,5-diol",
           "Pentane-1,5-diol is what a reducing agent would make. Closing the ring only adds O-H across the C=O inside one molecule.")],
         [lactol], "six",
         "Five- and six-membered rings are the ones that form. Here the OH on C5 reaches the C1 carbonyl through five carbons and the oxygen, which makes a six-membered ring, the lactol oxan-2-ol.",
         prov("Rule A inside one molecule; RDKit ring size read", CH), lead(s, "5-hydroxypentanal", "5-hydroxypentanal"),
         level=2, concepts=OXY)

    s = "COC(C)(C)OC"
    back = hydrolyse_acetal(s)
    pick(node, "u7-acl-hydrolysis", "2,2-Dimethoxypropane in aqueous acid gives back a carbonyl compound. Name it.",
         [("acetone", "CC(C)=O", "propan-2-one", "Propanone",
           "Both C-OCH₃ bonds break, giving the carbon its C=O back. It held two methyls, so the carbonyl is propanone."),
          ("ester", "COC(C)=O", "methyl acetate", "Methyl acetate",
           "Methyl acetate still has one OCH₃ on that carbon. With water in excess, both methoxy groups come off."),
          ("ald", "CCC=O", "propanal", "Propanal",
           "The carbon skeleton does not rearrange. The acetal carbon had two methyls, so it returns as a ketone.")],
         back, "acetone",
         "In aqueous acid the steps that made the acetal run backwards. Both C-OCH₃ bonds break and the methoxy groups leave as methanol. The carbon held two methyls, which makes the carbonyl that comes back propanone.",
         prov("Rule H on the acetal", CH), lead(s, "2,2-dimethoxypropane", "2,2-dimethoxypropane + H₃O⁺"), concepts=OXY)

    left = [S["etcho"], "CO", "CO"]
    cand = {"water": "O", "oh": "[OH-]", "meoh": "CO"}
    ask(node, "u7-acl-water", "Propanal and two CH₃OH give the dimethyl acetal and one other product. Pick it.",
        [("water", "Water", "Once acid protonates it, the carbonyl oxygen leaves as water. Removing that water is what drives the acetal to form."),
         ("oh", "Hydroxide ion", "In acid, the OH picks up a proton first, then leaves as neutral water. Hydroxide is a poor leaving group, so it never comes off here."),
         ("meoh", "Methanol", "No methanol is given back while the acetal forms, because both are built into it.")],
        {k: k for k in cand}, byproduct(left, [acetal], cand), "water",
        "The carbonyl oxygen is the one atom of propanal the acetal does not keep. After acid protonates it, it leaves as water, which is why taking that water out pulls the reaction toward the acetal.",
        prov("Rule C, then RDKit atom balance over each candidate", CH),
        lead(acetal, "1,1-dimethoxypropane", "the acetal"), concepts=OXY,
        tiles={"water": oc.small("water"), "oh": oc.small("hydroxide"), "meoh": oc.small("methanol")})

    s = "OCCCC=O"
    lac = intramolecular_hemiacetal(s)
    ring = ring_size_new(s, lac)
    ask(node, "u7-acl-ring", "4-Hydroxybutanal closes to a lactol; count the atoms in its ring.",
        [("five", "Five-membered ring", "C1 to C4 plus the attacking O make five ring atoms. Rings of five or six form easily."),
         ("four", "Four-membered ring", "Four is the carbon count alone. The oxygen that attacks sits in the ring as well."),
         ("six", "Six-membered ring", "A six-membered ring needs the OH on C5. Here the chain stops at C4.")],
        {"five": 5, "four": 4, "six": 6}, ring, "five",
        "Since the attacking oxygen becomes a ring atom, the ring is C1 to C4 plus that O, five atoms in all.",
        prov("Rule A inside one molecule; RDKit ring size read", CH), lead(s, "4-hydroxybutanal", "4-hydroxybutanal"),
        concepts=OXY)


def intramolecular_hemiacetal(smi: str) -> str:
    c, o = the_co(smi)
    oh = match_one(smi, "[CX4][OX2H]")[1]
    rw = Chem.RWMol(mol(smi))
    rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    rw.AddBond(c, oh, SINGLE)
    return one(rw)


# ---------------------------------------------------------------------------
# u7-protect
# ---------------------------------------------------------------------------

def node_protect() -> None:
    node = "u7-protect"
    s = S["acph"]
    prot = condense(s, "[*]OCCO[*]")
    pick(node, "u7-pro-meet", "You protect acetophenone with ethane-1,2-diol and acid. Name the protected ketone.",
         [("diox", prot, "2-methyl-2-phenyl-1,3-dioxolane", "2-Methyl-2-phenyl-1,3-dioxolane",
           "The diol closes a five-membered acetal on the ketone carbon. No C=O is left for a nucleophile."),
          ("hemi", "CC(O)(OCCO)c1ccccc1", "1-(2-hydroxyethoxy)-1-phenylethan-1-ol", "Open hemiacetal",
           "The reaction does not stop at this hemiacetal. Acid turns its OH into water, which leaves, so the diol's second OH can close the five-membered ring."),
          ("ether", "CC(OCCO)c1ccccc1", "2-(1-phenylethoxy)ethan-1-ol", "Ether alcohol",
           "This ether has only one oxygen left on the old ketone carbon, and protection keeps both.")],
         [prot], "diox",
         "The diol closes a five-membered acetal ring on the ketone carbon. That is the point of protecting it, because with the C=O gone a nucleophile or a base has nothing to attack.",
         prov("Rule C with ethane-1,2-diol", CH), lead(s, "1-phenylethan-1-one", "acetophenone + diol"), level=0, concepts=PROT)

    # u7-pro-ester and u7-pro-grignard used to sit here. They lean on LiAlH4 on
    # esters and on Grignard formation, taught later, so they now close
    # u7-hydride and u7-grignard (audit 23 Oct, top-25 #18): see the
    # protect_capstone_* functions below.
    # Two single-step items take their place: put the acetal on (u7-pro-ring, played
    # before u7-pro-off so the acetal is formed before it is taken off), and see
    # that base leaves it on (u7-pro-base).
    ring_s = S["chx"]
    ring = condense(ring_s, "[*]OCCO[*]")
    pick(node, "u7-pro-ring", "Ethane-1,2-diol and acid protect cyclohexanone. Find the ring that forms.",
         [("five", ring, "1,4-dioxaspiro[4.5]decane", "1,4-Dioxaspiro[4.5]decane",
           "Two O plus the diol's two CH₂ close a five-membered ring on the old carbonyl carbon."),
          ("six", "C1CCC2(CC1)OCCCO2", "1,5-dioxaspiro[5.5]undecane", "1,5-Dioxaspiro[5.5]undecane",
           "A six-membered acetal ring needs three CH₂ between the oxygens, from propane-1,3-diol. This diol has two."),
          ("hemi", "OCCOC1(O)CCCCC1", "2-[(1-hydroxycyclohexyl)oxy]ethan-1-ol", "Open hemiacetal",
           "In acid this hemiacetal goes on to the ring. Its OH gets protonated and leaves as water, then the second OH closes up.")],
         [ring], "five",
         "Since ethane-1,2-diol puts two carbons between its oxygens, the ring has five atoms once you add the two oxygens and the old carbonyl carbon.",
         prov("Rule C with ethane-1,2-diol", CH), lead(ring_s, "cyclohexanone", "cyclohexanone + diol"), concepts=PROT)

    back = hydrolyse_acetal(prot)
    pick(node, "u7-pro-off", "You stir 2-methyl-2-phenyl-1,3-dioxolane in H₃O⁺. Name what you isolate.",
         [("ket", s, "1-phenylethan-1-one", "Acetophenone",
           "Aqueous acid runs acetal formation backwards, which breaks both C-O bonds and returns the ketone."),
          ("alc", "CC(O)c1ccccc1", "1-phenylethan-1-ol", "1-Phenylethanol",
           "Getting an alcohol would take a hydride. Deprotection only swaps the two C-O bonds back for one C=O."),
          ("diol", "CC(O)(O)c1ccccc1", "1-phenylethane-1,1-diol", "The hydrate",
           "The hydrate sits in equilibrium with the ketone, losing water to give it back. What you isolate is the ketone.")],
         back, "ket",
         "This is deprotection. Aqueous acid runs acetal formation in reverse, so both C-O bonds to the diol break and the ketone carbon gets its C=O back as acetophenone.",
         prov("Rule H on the acetal", CH), structure(prot, "2-methyl-2-phenyl-1,3-dioxolane", "protected ketone + H₃O⁺"),
         concepts=PROT)

    s, prot = ring_s, ring
    got = no_rxn(prot, [])
    pick(node, "u7-pro-base", "You warm 1,4-dioxaspiro[4.5]decane in aqueous NaOH. Decide what you recover.",
         [("same", prot, "1,4-dioxaspiro[4.5]decane", "The acetal, unchanged",
           "Base has no proton to put on an acetal oxygen, so no oxygen can leave. Surviving base is what makes the acetal a protecting group."),
          ("ket", s, "cyclohexanone", "Cyclohexanone",
           "Opening the ring to the ketone takes aqueous acid. Hydroxide cannot open an acetal."),
          ("hemi", "OCCOC1(O)CCCCC1", "2-[(1-hydroxycyclohexyl)oxy]ethan-1-ol", "Open hemiacetal",
           "Opening the ring needs an acetal oxygen protonated first. In base nothing is.")],
         got, "same",
         "Acetals survive base and come off only in aqueous acid. An acetal oxygen has to be protonated before it can leave. Base has no proton to give it, so the acetal comes through unchanged.",
         prov("No rule applies: the acetal is drawn again", CH, "acetals survive base and fall apart in aqueous acid"),
         structure(prot, "1,4-dioxaspiro[4.5]decane", "protected ketone + NaOH, water"), level=2, concepts=PROT,
         convention="acetals survive base and fall apart in aqueous acid")

    s = S["keto_ester"]
    hit = {"ket": len(co_sites(s)) == 1, "ester": False, "both": len(co_sites(s)) == 2}
    ask(node, "u7-pro-site", "You add ethane-1,2-diol and acid to methyl 4-oxopentanoate. Find the C=O that reacts.",
        [("ket", "The ketone C=O", "A ketone carbon has only carbon groups on it, so it adds the diol to close the acetal."),
         ("ester", "The ester C=O", "The ester's OCH₃ shares a lone pair with its C=O, which makes that carbon a poor electrophile. It forms no acetal."),
         ("both", "Both C=O groups", "Only aldehydes and ketones form acetals, which leaves the ester as it is.")],
        {"ket": True, "ester": hit["ester"], "both": hit["both"]}, hit["ket"], "ket",
        "Only the ketone takes the diol, because the ester's OCH₃ feeds a lone pair into its own C=O and leaves the ester carbon too poor an electrophile to form an acetal.",
        prov("SMARTS for an aldehyde or ketone C=O, which excludes the ester", CH, "esters do not form acetals"),
        lead(s, "methyl 4-oxopentanoate", "keto ester + diol"), concepts=PROT, convention="esters do not form acetals")

    s = "CC(=O)CCC=O"
    sites = co_sites(s)
    m = mol(s)
    pref = max(sites, key=lambda site: -cdeg(m, site[0]))
    once = condense(s, "[*]OCCO[*]", site=pref)
    pick(node, "u7-pro-which", "4-Oxopentanal takes one equivalent of ethane-1,2-diol. Find the main product.",
         [("ald", once, "4-(1,3-dioxolan-2-yl)butan-2-one", "Aldehyde protected",
           "The aldehyde carbon carries one alkyl group, the ketone two. Fewer alkyl groups make the aldehyde the more reactive C=O, so it gets protected first."),
          ("ket", condense(s, "[*]OCCO[*]", site=[x for x in sites if x != pref][0]), "3-(2-methyl-1,3-dioxolan-2-yl)propanal", "Ketone protected",
           "The ketone is more crowded and less electrophilic. With only one equivalent it is left for last."),
          ("both", condense(once, "[*]OCCO[*]"), "2-methyl-2-[2-(1,3-dioxolan-2-yl)ethyl]-1,3-dioxolane", "Both protected",
           "Protecting both takes two equivalents of diol. With only one, the faster carbonyl gets it.")],
         [once], "ald",
         "With one equivalent, the faster carbonyl gets the diol. That is the aldehyde, since its carbon carries one alkyl group to the ketone's two and is less crowded and less fed with electron density.",
         prov("Rule C at the carbonyl with fewer carbon neighbours", CH, "aldehydes react faster than ketones"),
         lead(s, "4-oxopentanal", "keto aldehyde + one diol"), level=2, concepts=PROT,
         convention="aldehydes react faster than ketones")

    # 30 Nov 2026 (UNIT-7-PLAN, u7-protect "moved"): the two three-step payoffs come home. In the plan's order
    # Stage A (Grignard, hydride) sits before this lesson, so both steps they lean on are taught by now.
    protect_capstone_grignard(node)
    protect_capstone_ester(node)


def protect_capstone_ester(node: str) -> None:
    """u7-pro-ester, closing u7-protect since 30 Nov: it needs LiAlH4 on an ester (u7-hdr-lah-ester, Stage A) first."""
    s = S["keto_ester"]
    step1 = condense(s, "[*]OCCO[*]")
    step2 = [f for f in lialh4(step1) if f != "CO"]
    step3 = [f for f in hydrolyse_acetal(step2[0]) if f != "OCCO"]
    pick(node, "u7-pro-ester", "Methyl 4-oxopentanoate gets diol and H⁺, then LiAlH₄, then H₃O⁺. Find the product.",
         [("target", step3[0], "5-hydroxypentan-2-one", "5-Hydroxypentan-2-one",
           "The ketone hides as an acetal while LiAlH₄ reduces only the ester to CH₂OH. Acid then brings the ketone back."),
          ("diol", "CC(O)CCCO", "pentane-1,4-diol", "Pentane-1,4-diol",
           "LiAlH₄ gives this with no protection, because it reduces both carbonyls."),
          ("keto", "CC(O)CCC(=O)OC", "methyl 4-hydroxypentanoate", "Methyl 4-hydroxypentanoate",
           "This reduces the ketone but keeps the ester, which is backwards twice over. The ketone was hidden as an acetal, while LiAlH₄ reduces esters.")],
         step3, "target",
         "The ketone comes through untouched because it sat as an acetal while LiAlH₄ reduced the ester, which is the whole idea of protect, react elsewhere, deprotect.",
         prov("Rule C, then rule R with LiAlH4, then rule H, applied in turn", CH, "acetals survive LiAlH4 and fall apart in aqueous acid"),
         lead(s, "methyl 4-oxopentanoate", "keto ester, three steps"), level=2, concepts=PROT,
         convention="acetals survive LiAlH4 and fall apart in aqueous acid")


def protect_capstone_grignard(node: str) -> None:
    """u7-pro-grignard, closing u7-protect since 30 Nov, after u7-grg-mg (Stage A) has made a Grignard from Mg."""
    # Grignard on a protected bromoaldehyde.
    s = "BrCCCC=O"
    p1 = condense(s, "[*]OCCO[*]")
    nu = Chem.RWMol(mol(p1))
    br = [a.GetIdx() for a in nu.GetAtoms() if a.GetSymbol() == "Br"][0]
    nu.ReplaceAtom(br, Chem.Atom(0))
    rnu = one(nu)
    p2 = add(S["acetone"], rnu)
    p3 = [f for f in hydrolyse_acetal(p2) if f != "OCCO"]
    # The question stops before the acid step: the open chain 5-hydroxy aldehyde
    # could close to a lactol (see u7-acl-lactol), so it is not asked for here.
    pick(node, "u7-pro-grignard", "Protected 4-bromobutanal goes through Mg, propanone, then neutral water. Find the result.",
         [("acetal", p2, "5-(1,3-dioxolan-2-yl)-2-methylpentan-2-ol", "Still protected",
           "With the aldehyde hidden, Mg makes a Grignard at C-Br, which adds to propanone. Water then protonates the alkoxide without touching the acetal."),
          ("diol", "CC(C)(O)CCCCO", "5-methylhexane-1,5-diol", "5-Methylhexane-1,5-diol",
           "Reaching this diol means taking the acetal off and then reducing the aldehyde. None of these steps is a hydride source."),
          ("target", p3[0], "5-hydroxy-5-methylhexanal", "5-Hydroxy-5-methylhexanal",
           "Taking the acetal off needs aqueous acid, so neutral water leaves it on.")],
         [p2], "acetal",
         "A Grignard and an aldehyde cannot share a molecule unless you protect the aldehyde first. As an acetal it has no C=O, so the Grignard has nothing to add to.",
         prov("Rule C, Br to MgBr, rule A on propanone, applied in turn", CH, "acetals survive Grignard reagents and a neutral workup"),
         lead(s, "4-bromobutanal", "4-bromobutanal, three steps"), level=2, concepts=PROT,
         convention="acetals survive Grignard reagents and a neutral workup")


# ---------------------------------------------------------------------------
# u7-imine
# ---------------------------------------------------------------------------

def node_imine() -> None:
    node = "u7-imine"
    s = S["chx"]
    imine = with_amine(s, "CN")
    pick(node, "u7-imn-meet", "Choose the structure cyclohexanone and CH₃NH₂ give with a trace of acid.",
         [("imine", imine[0], "N-methylcyclohexanimine", "N-Methylcyclohexanimine",
           "First the amine adds. The carbinolamine then loses water, leaving N double bonded to the old carbonyl carbon. That C=N is an imine."),
          ("carb", "CNC1(O)CCCCC1", "1-(methylamino)cyclohexan-1-ol", "The carbinolamine",
           "The carbinolamine is only an intermediate. Acid protonates its OH, which leaves as water to give the C=N."),
          ("amine", "CNC1CCCCC1", "N-methylcyclohexanamine", "N-Methylcyclohexanamine",
           "This amine is what reductive amination makes, and that takes a reducing agent. Without one the C=N stays.")],
         imine, "imine",
         "The amine adds to the C=O first, giving a carbinolamine. Acid then helps its OH leave as water. The nitrogen ends up double bonded to the old carbonyl carbon, which is an imine.",
         prov("Rule C with a primary amine", CH), lead(s, "cyclohexanone", "cyclohexanone + CH₃NH₂"), level=0, concepts=NIT)

    s = S["phcho"]
    imine = with_amine(s, "Nc1ccccc1")
    pick(node, "u7-imn-aniline", "Work out what benzaldehyde and aniline give with a trace of acid.",
         [("imine", imine[0], "N-benzylideneaniline", "N-Benzylideneaniline",
           "Aniline is a primary amine. Like any primary amine it loses water and ends as C=N-Ph."),
          ("amide", "O=C(Nc1ccccc1)c1ccccc1", "N-phenylbenzamide", "N-Phenylbenzamide",
           "An amide keeps its C=O, which takes an acid derivative to make. An aldehyde loses its oxygen here."),
          ("amine", "c1ccc(CNc2ccccc2)cc1", "N-benzylaniline", "N-Benzylaniline",
           "Two H added across the C=N would take a reducing agent. None is present.")],
         imine, "imine",
         "The phenyl on aniline's nitrogen changes nothing here, because imine formation only needs two H on N (one for the addition, one for the C=N) and aniline has both.",
         prov("Rule C with a primary amine", CH), lead(s, "benzaldehyde", "benzaldehyde + aniline"), concepts=NIT)

    amines = {"prim": "CCCN", "sec": "CCNCC", "tert": "CCN(CC)CC"}
    gives = {k: (lambda p: "imine" if p and mol(p[0]).HasSubstructMatch(Chem.MolFromSmarts("C=N")) else "other")(with_amine(S["acetone"], v)) for k, v in amines.items()}
    pick(node, "u7-imn-which", "Say which of these amines turns propanone into an imine.",
         [("prim", amines["prim"], "propan-1-amine", "Propan-1-amine",
           "A primary amine has two H on N. One goes in the carbinolamine step and the other in the last step, which forms C=N."),
          ("sec", amines["sec"], "N-ethylethanamine", "Diethylamine",
           "A secondary amine has no H left on N after addition. It cannot form C=N, so it makes an enamine instead."),
          ("tert", amines["tert"], "N,N-diethylethanamine", "Triethylamine",
           "A tertiary amine has no N-H at all. Without one, the addition cannot finish to an imine or an enamine.")],
         [amines[k] for k, v in gives.items() if v == "imine"], "prim",
         "Imine formation spends two N-H bonds, one in the carbinolamine step and one when the C=N forms. Propan-1-amine is the only primary amine here, which makes it the only one with two to spend.",
         prov("Rule E/C on each amine, product read for C=N", CH), lead(S["acetone"], "propan-2-one", "propanone + three amines"),
         concepts=NIT)

    s = "CCCN=C(C)C"
    back = hydrolyse_imine(s)
    pick(node, "u7-imn-hydrolysis", "Aqueous acid hydrolyses N-propylpropan-2-imine. Name the carbonyl you get.",
         [("acetone", "CC(C)=O", "propan-2-one", "Propanone",
           "Water adds to the C=N, then the amine leaves. The carbon side becomes the C=O; it holds two methyls, so the ketone is propanone."),
          ("propanal", "CCC=O", "propanal", "Propanal",
           "Propanal would have to come from the propyl group on nitrogen. The C=O forms on the carbon that held the C=N."),
          ("amide", "CCCNC(C)=O", "N-propylacetamide", "N-Propylacetamide",
           "An amide would need a carbon to be oxidised. Hydrolysis only swaps =N for =O.")],
         back, "acetone",
         "Hydrolysis splits the C=N at the double bond. The carbon half takes water's oxygen and becomes the carbonyl, which is propanone since it carries two methyls, while the N half leaves as the amine.",
         prov("Rule H on the imine", CH), lead(s, "N-propylpropan-2-imine", "imine + H₃O⁺"), concepts=NIT)

    target = canon("C(=NC1CCCCC1)c1ccccc1")
    pairs = {"right": (S["phcho"], "NC1CCCCC1"), "swap": (S["chx"], "NCc1ccccc1"), "acid": ("OC(=O)c1ccccc1", "NC1CCCCC1")}
    made = {}
    for k, (carb, am) in pairs.items():
        try:
            made[k] = with_amine(carb, am)
        except ValueError:
            made[k] = []
    ask(node, "u7-imn-retro", "Work out which pair makes N-benzylidenecyclohexanamine.",
        [("right", "Benzaldehyde + cyclohexanamine", "Cut the C=N in two. The CH carbon came from the aldehyde; the N with its cyclohexyl came from the amine."),
         ("swap", "Cyclohexanone + benzylamine", "This pair puts the C=N inside the ring and gives N-benzylcyclohexanimine, a different imine."),
         ("acid", "Benzoic acid + cyclohexanamine", "No imine forms here, since an acid has no aldehyde or ketone C=O to add to.")],
        {k: (made[k] == [target]) for k in pairs}, True, "right",
        "An imine is a carbonyl and a primary amine joined with loss of water, so you can undo it on paper by cutting the C=N and putting O back on the carbon. The CH side was benzaldehyde, and the N with its cyclohexyl was cyclohexanamine.",
        prov("Rule C run on each pair and compared with the target", CH),
        lead(target, "N-benzylidenecyclohexanamine", "the target imine"), level=2, concepts=NIT,
        tiles={"right": oc.together(named(pairs["right"][0], "benzaldehyde"), named(pairs["right"][1], "cyclohexanamine")),
               "swap": oc.together(named(pairs["swap"][0], "cyclohexanone"), named(pairs["swap"][1], "benzylamine")),
               "acid": oc.together(named(pairs["acid"][0], "benzoic acid"), named(pairs["acid"][1], "cyclohexanamine"))})

    s = "CC(=O)CCCN"
    rw = Chem.RWMol(mol(s))
    c, o = the_co(s)
    n = match_one(s, "[NX3H2]")[0]
    rw.AddBond(c, n, DOUBLE)
    drop(rw, [o])
    cyc = one(rw)
    pick(node, "u7-imn-ring", "5-Aminopentan-2-one cyclises. Identify the product and its ring size.",
         [("five", cyc, "5-methyl-3,4-dihydro-2H-pyrrole", "5-Methyl-3,4-dihydro-2H-pyrrole",
           "N on C5 reaches the C2 carbonyl. Four carbons (C2 to C5) plus N close a five-membered ring with the C=N inside it."),
          ("six", "CC1=NCCCC1", "6-methyl-2,3,4,5-tetrahydropyridine", "Six-membered cyclic imine",
           "A six-membered ring needs one more CH₂ between the C=O and the NH₂."),
          ("amine", "CC1CCCN1", "2-methylpyrrolidine", "2-Methylpyrrolidine",
           "The saturated ring would need a reduction. Without a hydride source the C=N stays.")],
         [cyc], "five",
         "N on C5 reaches the C2 carbonyl, which closes a ring of four carbons (C2 to C5) plus N, five atoms with the C=N inside. An amine and a ketone in one chain cyclise like this when the ring comes out at five or six.",
         prov("Rule C inside one molecule; ring size read by RDKit", CH), lead(s, "5-aminopentan-2-one", "5-aminopentan-2-one"),
         level=2, concepts=NIT)

    cand = {"water": "O", "nh3": "N", "oh": "[OH-]"}
    left = [S["chx"], "CN"]
    ask(node, "u7-imn-water", "Cyclohexanone and CH₃NH₂ give the imine plus one small molecule. Name that molecule.",
        [("water", "Water", "The carbonyl O leaves with two H, one from N plus one lent by the acid catalyst (which gets it back). The net loss is water."),
         ("nh3", "Ammonia", "The nitrogen stays in the imine. Losing NH₃ would remove the very atom that makes the C=N."),
         ("oh", "Hydroxide ion", "The trace of acid protonates the carbinolamine OH, so it leaves as neutral water and never has to leave as hydroxide.")],
        {k: k for k in cand}, byproduct(left, with_amine(S["chx"], "CN"), cand), "water",
        "The carbonyl oxygen is what leaves, taking two H with it, one from the nitrogen and one lent by the acid catalyst, which gets a proton back at the end. One O and two H make water.",
        prov("Rule C, then RDKit atom balance over each candidate", CH),
        lead(S["chx"], "cyclohexanone", "cyclohexanone + CH₃NH₂"), concepts=NIT)


# ---------------------------------------------------------------------------
# u7-enamine
# ---------------------------------------------------------------------------

def node_enamine() -> None:
    node = "u7-enamine"
    s = S["chx"]
    en = with_amine(s, "C1CCNC1")
    pick(node, "u7-enm-meet", "Cyclohexanone and pyrrolidine react with acid while you remove water. Find the product.",
         [("en", en[0], "1-(cyclohex-1-en-1-yl)pyrrolidine", "1-(Cyclohex-1-enyl)pyrrolidine",
           "After the amine adds, water leaves, giving an iminium with no N-H. It loses an alpha C-H instead, so the C=C forms beside N."),
          ("sat", "C1CCC(N2CCCC2)CC1", "1-cyclohexylpyrrolidine", "1-Cyclohexylpyrrolidine",
           "Here there is neither a C=C nor a C=N left. Getting there would take a reducing agent."),
          ("allyl", "C1=CC(N2CCCC2)CCC1", "1-(cyclohex-2-en-1-yl)pyrrolidine", "1-(Cyclohex-2-enyl)pyrrolidine",
           "The C=C must touch the carbon bonded to N, because it forms by losing the H next to the iminium carbon.")],
         en, "en",
         "Pyrrolidine is a secondary amine, so the iminium it forms has no N-H left to lose. A proton comes off an alpha carbon instead, and the C=C that forms beside N gives an enamine, N-C=C.",
         prov("Rule E with pyrrolidine", CH), lead(s, "cyclohexanone", "cyclohexanone + pyrrolidine"), level=0, concepts=NIT)

    amines = {"sec": "C1CCNC1", "prim": "CCCN", "tert": "CN1CCCC1"}
    kind = {}
    for k, v in amines.items():
        p = with_amine(S["chx"], v)
        kind[k] = "enamine" if p and mol(p[0]).HasSubstructMatch(Chem.MolFromSmarts("[NX3]C=C")) else "other"
    pick(node, "u7-enm-which", "Tell which of these amines turns cyclohexanone into an enamine.",
         [("sec", amines["sec"], "pyrrolidine", "Pyrrolidine",
           "A secondary amine uses its one N-H in the addition. The iminium left has no N-H, which is why it loses an alpha C-H to form C=C."),
          ("prim", amines["prim"], "propan-1-amine", "Propan-1-amine",
           "With a primary amine, N still has an H at the end. Losing that one forms C=N, an imine."),
          ("tert", amines["tert"], "1-methylpyrrolidine", "1-Methylpyrrolidine",
           "A tertiary amine has no N-H, which stops the addition from finishing to a neutral product.")],
         [amines[k] for k, v in kind.items() if v == "enamine"], "sec",
         "A secondary amine has exactly one N-H, and the addition uses it up. Pyrrolidine is the secondary amine here. With no N-H left it cannot form a C=N, so the C=C forms instead.",
         prov("Rule E/C on each amine, product read for N-C=C", CH), lead(S["chx"], "cyclohexanone", "cyclohexanone + three amines"),
         concepts=NIT)

    # the iminium from a secondary amine has no N-H, so the last H must come off carbon
    c, o = the_co(S["chx"])
    rw, heads, dummies = merge(S["chx"], as_nu("C1CCNC1", "[NX3;H1]"))
    rw.AddBond(c, heads[0], DOUBLE)
    rw.GetAtomWithIdx(heads[0]).SetFormalCharge(1)
    drop(rw, dummies + [o])
    iminium = one(rw)
    nh = mol(iminium).GetAtomWithIdx(match_one(iminium, "[N+]")[0]).GetTotalNumHs()
    ask(node, "u7-enm-site", "The iminium from cyclohexanone and pyrrolidine loses H⁺. Say which atom gives it up.",
        [("alpha", "A carbon next to the C=N⁺ carbon", "The N⁺ carries no H, so the base takes an alpha C-H. Those electrons form the C=C, neutralising the N."),
         ("n", "The nitrogen", "In this iminium the N holds two ring carbons plus the C=N, with no H left. A primary amine would leave one H there, which gives an imine."),
         ("cn", "The C=N⁺ carbon itself", "Its bonds go to N and two ring carbons, which leaves it no H to give up.")],
        {"alpha": 0, "n": 1, "cn": -1}, nh, "alpha",
        "The last proton lost decides the product. Take N-H and you get an imine. This N⁺ has no H, which is why the alpha C-H goes and an enamine forms.",
        prov("Iminium built by rule C with N+, then RDKit counts H on N", CH),
        structure(iminium, "1-cyclohexylidenepyrrolidin-1-ium", "the iminium ion"), concepts=NIT)

    s = S["etcho"]
    en = with_amine(s, "CNC")
    pick(node, "u7-enm-ald", "Propanal and dimethylamine form an enamine (acid, water removed). Name it.",
         [("en", en[0], "N,N-dimethylprop-1-en-1-amine", "N,N-Dimethylprop-1-en-1-amine",
           "The N bonds to C1. The C=C then runs from C1 to C2, the only alpha carbon with H."),
          ("allyl", "C=CCN(C)C", "N,N-dimethylprop-2-en-1-amine", "N,N-Dimethylprop-2-en-1-amine",
           "Here the C=C is not on the carbon bonded to N. An enamine's C=C starts at the N-bearing carbon."),
          ("imine", "CCC=[N+](C)C", "N-methyl-N-propylidenemethanaminium", "The iminium ion",
           "The iminium is the step before. Losing an alpha H turns it into the neutral enamine.")],
         en, "en", "An aldehyde works as well as a ketone, provided an alpha carbon has an H to lose. In propanal that is C2, so the C=C runs from C1, which holds the N, to C2.",
         prov("Rule E with dimethylamine", CH), lead(s, "propanal", "propanal + (CH₃)₂NH"), flat_key=True, concepts=NIT)

    s = "C1=C(CCCC1)N1CCOCC1"
    back = hydrolyse_enamine(s)
    pick(node, "u7-enm-hydrolysis", "4-(Cyclohex-1-enyl)morpholine sits in aqueous acid. Name the carbonyl you get back.",
         [("ket", S["chx"], "cyclohexanone", "Cyclohexanone",
           "Protonating the alpha carbon gives back the iminium. Water adds to that, then morpholine leaves to return the ketone."),
          ("ol", "OC1CCCCC1", "cyclohexanol", "Cyclohexanol",
           "Hydrolysis restores the C=O. With no hydride present, nothing can reduce it."),
          ("enol", "OC1=CCCCC1", "cyclohex-1-en-1-ol", "The enol",
           "The enol is a tautomer that turns into the ketone. What you isolate is cyclohexanone.")],
         back, "ket",
         "Aqueous acid runs enamine formation backwards. Protonating the alpha carbon rebuilds the iminium, which water attacks before morpholine leaves and cyclohexanone comes back.",
         prov("Rule H on the enamine", CH), lead(s, "4-(cyclohex-1-en-1-yl)morpholine", "enamine + H₃O⁺"), concepts=NIT)

    s = "CC1CCCCC1=O"
    ens = with_amine(s, "C1CCNC1")
    ask(node, "u7-enm-count", "Count the enamines 2-methylcyclohexanone can form with pyrrolidine.",
        [("two", "Two, one on each side", "Both alpha carbons carry H, the CH with the methyl as well as the ring CH₂. Each can lose one to form the C=C."),
         ("one", "One only", "One is the count for a single side. The carbonyl has an alpha carbon on each side, and both carry an H."),
         ("three", "Three", "Each alpha carbon gives one C=C position. There are only two alpha carbons.")],
        {"two": 2, "one": 1, "three": 3}, len(ens), "two",
        "Each alpha carbon with an H can host the enamine C=C. Count the alpha carbons that carry one. Which enamine dominates is a separate question.",
        prov("Rule E enumerated over alpha carbons; distinct products counted", CH),
        lead(s, "2-methylcyclohexan-1-one", "2-methylcyclohexanone + pyrrolidine"), level=2, concepts=NIT)


# ---------------------------------------------------------------------------
# u7-grignard
# ---------------------------------------------------------------------------

def alc_kind(smi: str) -> str:
    m = mol(smi)
    if m.HasSubstructMatch(Chem.MolFromSmarts("[CX3](=O)[OX2H1]")):
        return "carboxylic acid"
    c, _ = match_one(smi, "[CX4][OX2H]")
    return ["methanol", "primary alcohol", "secondary alcohol", "tertiary alcohol"][cdeg(m, c)]


def grignard_reagent(smi: str) -> str:
    """The one C-Br bond cut and Mg put between the two atoms: R-Br to R-Mg-Br."""
    c, br = match_one(smi, "[#6]Br")
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(c, br)
    mg = rw.AddAtom(Chem.Atom(12))
    rw.AddBond(c, mg, SINGLE)
    rw.AddBond(mg, br, SINGLE)
    return one(rw)


def node_grignard() -> None:
    node = "u7-grignard"
    s = S["hcho"]
    p = grignard(s, "CC")
    pick(node, "u7-grg-meet", "Methanal takes CH₃CH₂MgBr, then H₃O⁺. Name the alcohol.",
         [("p", p, "propan-1-ol", "Propan-1-ol",
           "The ethyl bonds to the carbonyl carbon, which had only H. After workup the OH sits on a CH₂, which makes a primary alcohol with three carbons."),
          ("e", "CCO", "ethanol", "Ethanol",
           "Ethanol leaves out the methanal carbon. The new C-C bond adds one carbon to the ethyl."),
          ("s", "CC(C)O", "propan-2-ol", "Propan-2-ol",
           "The OH stays on the old carbonyl carbon, which is at the end of the new chain.")],
         [p], "p", "Methanal's carbon carries nothing but H, which is why it ends as CH₂OH. After the ethyl adds and workup protonates the oxygen, you have a primary alcohol one carbon longer than the Grignard.",
         prov("Rule A with an ethyl nucleophile", CH), lead(s, "formaldehyde", "methanal + CH₃CH₂MgBr"), level=0, concepts=NUC)

    s = S["etcho"]
    p = grignard(s, "C")
    pick(node, "u7-grg-ald", "Propanal gets CH₃MgBr and then H₃O⁺. Identify the product.",
         [("p", p, "butan-2-ol", "Butan-2-ol",
           "Methyl adds to C1 of propanal. That carbon now bears two carbon groups (ethyl, methyl) beside its OH, which makes a secondary alcohol."),
          ("one", "CCCCO", "butan-1-ol", "Butan-1-ol",
           "A primary alcohol would need methanal. The aldehyde carbon keeps its ethyl, so it ends secondary."),
          ("ket", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "Workup only protonates the alkoxide. Nothing in the flask could oxidise it to a ketone.")],
         [p], "p", "Propanal's carbonyl carbon already holds an ethyl, and the Grignard adds a methyl. Two carbon groups on the carbon bearing the OH make a secondary alcohol, which is what every aldehyde except methanal gives.",
         prov("Rule A with a methyl nucleophile", CH), lead(s, "propanal", "propanal + CH₃MgBr"), concepts=NUC)

    s = S["acetone"]
    p = grignard(s, "c1ccccc1")
    pick(node, "u7-grg-ket", "Propanone takes C₆H₅MgBr, with H₃O⁺ as the workup. Find the alcohol.",
         [("p", p, "2-phenylpropan-2-ol", "2-Phenylpropan-2-ol",
           "Phenyl bonds to the ketone carbon, which keeps both methyls. With three carbon groups on the OH carbon, the alcohol is tertiary."),
          ("ring", "CC(C)c1ccc(O)cc1", "4-(propan-2-yl)phenol", "4-Isopropylphenol",
           "The phenyl is the nucleophile here, so it bonds to carbon. The OH ends on the old carbonyl carbon."),
          ("sec", "CC(O)c1ccccc1", "1-phenylethan-1-ol", "1-Phenylethanol",
           "1-Phenylethanol is a methyl short. Addition keeps both of the ketone's groups.")],
         [p], "p", "The ketone already had two methyls on that carbon and the Grignard adds a phenyl, which puts three carbon groups on the OH carbon and makes the alcohol tertiary.",
         prov("Rule A with a phenyl nucleophile", CH), lead(s, "propan-2-one", "propanone + C₆H₅MgBr"), concepts=NUC)

    p = carbonate("c1ccccc1")
    pick(node, "u7-grg-co2", "C₆H₅MgBr reacts with CO₂, then H₃O⁺. Name the product.",
         [("acid", p, "benzoic acid", "Benzoic acid",
           "Phenyl adds to the CO₂ carbon. One C=O becomes C-O⁻, a carboxylate, which workup turns into the acid."),
          ("ald", "O=Cc1ccccc1", "benzaldehyde", "Benzaldehyde",
           "CO₂ brings two oxygens, both of which stay. An aldehyde has only one."),
          ("phenol", "Oc1ccccc1", "phenol", "Phenol",
           "Phenol would need O to bond to the ring, and the new bond here is C-C, to the CO₂ carbon.")],
         [p], "acid", "The phenyl carbon bonds to the CO₂ carbon and one C=O opens to a carboxylate. Both oxygens stay, so once workup protonates the carboxylate the ring has gained one carbon as COOH.",
         prov("Rule A on one C=O of CO2", CH_ACID), lead("c1ccccc1Br", "bromobenzene", "PhMgBr + CO₂"), concepts=NUC)

    target = canon("CCC(C)(C)O")
    pairs = {"a": (S["acetone"], "CC"), "b": (S["butanone"], "C"), "c": (S["etcho"], "CC")}
    gives = {k: grignard(c, r) == target for k, (c, r) in pairs.items()}
    ask(node, "u7-grg-retro", "Two of these pairs make 2-methylbutan-2-ol. Find the one that does not.",
        [("c", "Propanal + CH₃CH₂MgBr", "This pair gives pentan-3-ol. The aldehyde carbon ends with one H, so the alcohol is secondary."),
         ("a", "Propanone + CH₃CH₂MgBr", "This pair works. The ketone brings two methyls, the Grignard brings the ethyl."),
         ("b", "Butanone + CH₃MgBr", "This pair works too. The ketone supplies a methyl plus the ethyl; the Grignard supplies the second methyl.")],
        {k: (not v) for k, v in gives.items()}, True, "c",
        "Any of the three groups on the alcohol carbon could have come from the Grignard, with the other two on the ketone. That is how two different pairs both work. Propanal fails because an aldehyde carbon keeps its H and ends up secondary.",
        prov("Rule A run on each pair and compared with the target", CH),
        lead(target, "2-methylbutan-2-ol", "the target alcohol"), level=2, concepts=NUC)

    subs = {"oh": "CC(=O)CCO", "ome": "COCCC(C)=O", "plain": S["butanone"]}
    acidic = {k: mol(v).HasSubstructMatch(Chem.MolFromSmarts("[OX2H,NX3;!H0]")) for k, v in subs.items()}
    pick(node, "u7-grg-proton", "CH₃MgBr fails to add cleanly to one of these ketones. Find the problem substrate.",
         [("oh", subs["oh"], "4-hydroxybutan-2-one", "4-Hydroxybutan-2-one",
           "Its O-H is an acid. The Grignard, a strong base, grabs that proton first, turning into methane."),
          ("ome", subs["ome"], "4-methoxybutan-2-one", "4-Methoxybutan-2-one",
           "An ether has no O-H to quench the Grignard, which is free to reach the ketone."),
          ("plain", subs["plain"], "butan-2-one", "Butan-2-one",
           "With no O-H or N-H to quench it, the Grignard adds to the C=O. Workup then gives a tertiary alcohol.")],
         [subs[k] for k, v in acidic.items() if v], "oh",
         "A Grignard is a strong base as well as a nucleophile, so it takes the proton from any O-H or N-H first and turns into methane before it can reach the C=O.",
         prov("SMARTS for O-H or N-H on each substrate", CH, "a Grignard is destroyed by any O-H or N-H"),
         lead(subs["oh"], "4-hydroxybutan-2-one", "three ketones + CH₃MgBr"), level=2, concepts=NUC,
         convention="a Grignard is destroyed by any O-H or N-H")

    rows = [("hcho", "Methanal + CH₃MgBr", S["hcho"]), ("ald", "Ethanal + CH₃MgBr", S["mecho"]),
            ("ket", "Propanone + CH₃MgBr", S["acetone"]), ("co2", "CO₂ + CH₃MgBr", None)]
    pairs = []
    whys = {"primary alcohol": "Methanal's carbon had two H, which is why it ends as CH₂OH.",
            "secondary alcohol": "An aldehyde carbon keeps one H, which makes the alcohol secondary.",
            "tertiary alcohol": "A ketone carbon keeps two carbon groups, which makes the alcohol tertiary.",
            "carboxylic acid": "CO₂ keeps both oxygens and becomes COOH after workup."}
    for pid, left, carb in rows:
        prod = carbonate("C") if carb is None else grignard(carb, "C")
        kind = alc_kind(prod)
        pairs.append((pid, left, kind.capitalize(), whys[kind], kind.capitalize()))
    match(node, "u7-grg-match", "Match each carbonyl to what CH₃MgBr makes from it.",
          "Count the H on the carbonyl carbon before you add.", pairs,
          "Count the groups already on the carbonyl carbon, because the Grignard adds one more. Methanal gives a primary alcohol, any other aldehyde a secondary one, a ketone a tertiary one and CO₂ a carboxylic acid.",
          prov("Rule A on each pair; product class read by SMARTS", CH), NUC)

    # Making the Grignard comes before the protected-bromoaldehyde capstone
    # that needs it (audit 23 Oct, top-25 #18).
    s = "Brc1ccccc1"
    rgx = grignard_reagent(s)
    pick(node, "u7-grg-mg", "Bromobenzene and Mg in dry ether give one main species. Name it.",
         [("rmgx", rgx, "phenylmagnesium bromide", "Phenylmagnesium bromide",
           "Mg slips into the C-Br bond to give C-Mg-Br. The ring carbon now carries the electron density of a carbanion."),
          ("bz", "c1ccccc1", "benzene", "Benzene",
           "Benzene is what the Grignard turns into if water gets in, since it pulls an H off the water. Dry ether keeps water out."),
          ("biph", "c1ccc(-c2ccccc2)cc1", "biphenyl", "Biphenyl",
           "Two phenyls joining is only a minor side reaction. Most of the bromobenzene becomes the Grignard reagent.")],
         [rgx], "rmgx", "R-Br plus Mg in dry ether gives R-MgBr, the Grignard reagent. Mg inserts into the C-Br bond, which leaves that carbon with the electron density of a carbanion. The ether has to be dry because water would turn the reagent into benzene.",
         prov("Mg inserted into the C-Br bond", CH, "dry ether; water destroys the reagent"),
         lead(s, "bromobenzene", "bromobenzene + Mg, ether"), concepts=NUC,
         convention="dry ether; water destroys the reagent")

    # 30 Nov 2026 (UNIT-7-PLAN, "Moved out"): u7-pro-grignard closes u7-protect now. The plan's order puts
    # this lesson in Stage A, before acetals are taught, so it can no longer ask about one.


# ---------------------------------------------------------------------------
# u7-hydride
# ---------------------------------------------------------------------------

def node_hydride() -> None:
    node = "u7-hydride"
    s = S["chx"]
    pick(node, "u7-hdr-meet", "Find what NaBH₄ in methanol makes from cyclohexanone.",
         [("ol", reduce_co(s), "cyclohexanol", "Cyclohexanol",
           "Hydride adds to the carbonyl carbon, then the alkoxide takes H from methanol. A secondary alcohol is left."),
          ("ane", "C1CCCCC1", "cyclohexane", "Cyclohexane",
           "Removing the oxygen entirely takes Clemmensen or Wolff-Kishner, whereas hydride stops at the alcohol."),
          ("oxide", "[O-]C1CCCCC1", "cyclohexanolate", "The alkoxide",
           "The alkoxide is the halfway point, right after hydride adds. Methanol hands an H to the O, so what you isolate is the alcohol.")],
         [reduce_co(s)], "ol", "The hydride adds to a carbon that already holds two carbon groups, which is why the product is a secondary alcohol. Methanol then protonates the alkoxide to give cyclohexanol.",
         prov("Rule R", CH), lead(s, "cyclohexanone", "cyclohexanone + NaBH₄"), level=0, concepts=RED)

    s = S["phcho"]
    pick(node, "u7-hdr-lah", "LiAlH₄ reduces benzaldehyde, then H₃O⁺ goes in. Name the product.",
         [("ol", reduce_co(s), "phenylmethanol", "Phenylmethanol",
           "Hydride adds to the aldehyde carbon, which ends as CH₂OH, a primary alcohol."),
          ("tol", "Cc1ccccc1", "toluene", "Toluene",
           "Toluene has no oxygen left at all. LiAlH₄ on an aldehyde stops at the alcohol."),
          ("acid", "OC(=O)c1ccccc1", "benzoic acid", "Benzoic acid",
           "Benzoic acid would be an oxidation, the opposite of what a hydride does.")],
         [reduce_co(s)], "ol", "The aldehyde carbon starts with one H and the hydride brings a second, which leaves a CH₂OH on the ring and makes phenylmethanol a primary alcohol.",
         prov("Rule R", CH), lead(s, "benzaldehyde", "benzaldehyde + LiAlH₄"), concepts=RED)

    s = S["keto_ester"]
    nab = [reduce_co(s)]
    lah = lialh4(s)
    # Para keto ester: the new OH and the ester sit across a benzene ring, so the
    # product cannot close to a lactone (methyl 4-oxopentanoate's product can).
    para = "COC(=O)c1ccc(C(C)=O)cc1"
    para_nab = [reduce_co(para)]
    para_diol = [f for f in lialh4(para) if f != "CO"][0]
    pick(node, "u7-hdr-nabh4-ester", "You add NaBH₄ to methyl 4-acetylbenzoate. Pick the structure you get.",
         [("keto", para_nab[0], "methyl 4-(1-hydroxyethyl)benzoate", "Methyl 4-(1-hydroxyethyl)benzoate",
           "NaBH₄ is mild enough to reduce the ketone while leaving the ester."),
          ("diol", para_diol, "1-[4-(hydroxymethyl)phenyl]ethan-1-ol", "Both reduced",
           "LiAlH₄ would give this product, because it reduces the ester too."),
          ("ald", "CC(=O)c1ccc(CO)cc1", "1-[4-(hydroxymethyl)phenyl]ethan-1-one", "Ester reduced, ketone kept",
           "This product has the ester reduced and the ketone spared, the reverse of what NaBH₄ does.")],
         para_nab, "keto", "NaBH₄ reduces only the ketone. It is mild, and the ester's OR group shares a lone pair with its C=O, which makes that carbon too poor an electrophile for NaBH₄.",
         prov("Rule R on the ketone only", CH, "NaBH4 leaves an ester alone"),
         lead(para, "methyl 4-acetylbenzoate", "keto ester + NaBH₄"), level=2, concepts=RED,
         convention="NaBH4 leaves an ester alone")

    pick(node, "u7-hdr-lah-ester", "Methyl 4-oxopentanoate gets LiAlH₄, then H₃O⁺. Name the main product.",
         [("diol", "CC(O)CCCO", "pentane-1,4-diol", "Pentane-1,4-diol",
           "LiAlH₄ reduces both groups. The ketone goes to CH-OH and the ester to CH₂OH, which releases methanol."),
          ("keto", nab[0], "methyl 4-hydroxypentanoate", "Methyl 4-hydroxypentanoate",
           "NaBH₄ would stop here, but LiAlH₄ is strong enough to reduce esters too."),
          ("acid", "CC(O)CCC(=O)O", "4-hydroxypentanoic acid", "4-Hydroxypentanoic acid",
           "An acid would need the ester hydrolysed. LiAlH₄ reduces it instead, taking the ester carbon down to CH₂OH.")],
         lah, "diol", "Unlike NaBH₄, LiAlH₄ reduces esters as well as ketones. That means the ketone becomes CH-OH and the ester carbon CH₂OH. The ester's OR leaves as methanol.",
         prov("Rule R with LiAlH4: ketone and ester", CH, "LiAlH4 reduces esters"),
         lead(s, "methyl 4-oxopentanoate", "keto ester + LiAlH₄"), concepts=RED,
         convention="LiAlH4 reduces esters")

    p = reduce_co(S["butanone"])
    ask(node, "u7-hdr-racemic", "NaBH₄ reduces butanone to butan-2-ol. Choose the right description of it.",
        [("rac", "Racemic butan-2-ol", "Both enantiomers form, since hydride reaches the flat carbonyl from either face equally."),
         ("one", "One enantiomer of butan-2-ol", "Nothing favours one face, because neither NaBH₄ nor butanone is chiral."),
         ("none", "Butan-2-ol with no stereocentre", "Count what C2 holds after reduction. H, OH, a methyl, an ethyl make four different groups.")],
        {"rac": ("racemic", 1), "one": ("single", 1), "none": ("racemic", 0)}, outcome(p, S["butanone"]), "rac",
        "C2 of butan-2-ol is a new stereocentre, and the hydride that makes it reaches the flat carbonyl from either face equally. Since attack from both faces is equally likely, the product is a racemate.",
        prov("Rule R, then RDKit counts stereocentres; reactants achiral", CH),
        lead(S["butanone"], "butan-2-one", "butanone + NaBH₄"), level=2, concepts=("prochirality_re_si",))

    cards = [
        ("acid", "Butanoic acid", "CCCC(=O)O", "butanoic acid", "Three bonds to O on C1, so it sits at the top."),
        ("ald", "Butanal", "CCCC=O", "butanal", "Two bonds to O plus one H on C1."),
        ("alc", "Butan-1-ol", "CCCCO", "butan-1-ol", "One bond to O, two H on C1."),
        ("ane", "Butane", "CCCC", "butane", "No bonds to O at all, which puts it at the bottom."),
    ]
    ladder(node, "u7-hdr-ladder", cards, lambda s: -ox_c1(s),
           "Rank by oxidation level of C1, most oxidised first.",
           "Count bonds to O minus bonds to H on C1. Hydride walks a carbon down this ladder.",
           "oxidation_level", ("Most oxidised", "Least oxidised"),
           "Rank butanoic acid, butanal, butan-1-ol and butane by the oxidation level of C1, most oxidised first.",
           ("Acid, aldehyde, alcohol, alkane, because the bonds to O on C1 fall from three to none.", "Each hydride step swaps one bond to O for a bond to H, so every step moves C1 one rung down.",
            "Count bonds to oxygen on C1, which is the number that sets the order."),
           [("reversed", ["ane", "alc", "ald", "acid"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "More bonds to O means more oxidised.", "Put the acid first.")),
            ("ald-alc", ["acid", "alc", "ald", "ane"], "ordering_one_adjacent_pair_swapped",
             ("Alcohol above aldehyde.", "The aldehyde has two bonds to O, the alcohol one.", "Compare C1 in butanal with C1 in butan-1-ol."))],
           "Every rung down swaps one of C1's bonds to O for a bond to H. A hydride makes exactly that swap, which is why reduction walks C1 down the ladder one rung at a time.",
           prov("carbon oxidation state computed per card", CH), RED, "oxidation_and_reduction_ladder")

    # 30 Nov 2026 (UNIT-7-PLAN, "Moved out"): u7-pro-ester closes u7-protect now, which follows this lesson in
    # the plan's order. In its place, the plan's NEW u7-hdr-draw (L3), species exactly as the plan names them.
    s = "CC(=O)c1ccc(Br)cc1"
    draw(node, "u7-hdr-draw", "Draw what NaBH₄ in methanol makes from 1-(4-bromophenyl)ethan-1-one.",
         "Find the C=O first. Hydride goes to its carbon.",
         structure(s, "1-(4-bromophenyl)ethan-1-one", "1-(4-bromophenyl)ethan-1-one + NaBH₄"),
         reduce_co(s), "1-(4-bromophenyl)ethan-1-ol",
         "Hydride adds to the ketone carbon and the oxygen picks up H from the solvent, so C=O becomes CH-OH. The ring and its Br stay as they were.",
         "Change only the C=O: the carbon gains an H and the oxygen becomes OH.",
         "NaBH₄ puts H on the carbonyl carbon and the methanol gives the oxygen its H, so the ketone becomes a secondary alcohol. A C-Br bond on a ring is not a C=O, so hydride leaves it alone.",
         prov("Rule R on the one ketone C=O; the aryl C-Br is not an aldehyde or ketone C=O", CH),
         [("debrom", "CC(O)c1ccccc1", "1-phenylethan-1-ol",
           "The Br has gone. NaBH₄ reduces the C=O and leaves the ring's C-Br bond in place."),
          ("ketone", s, "1-(4-bromophenyl)ethan-1-one",
           "That is the starting ketone. Hydride adds to the C=O carbon, so the C=O becomes CH-OH.")],
         concepts=RED)


# ---------------------------------------------------------------------------
# u7-wittig
# ---------------------------------------------------------------------------

def wittig(smi: str, alkylidene: str) -> str:
    return condense(smi, "[*]" + alkylidene)


def node_wittig() -> None:
    node = "u7-wittig"
    s = S["chx"]
    p = wittig(s, "C")
    pick(node, "u7-wit-meet", "Ph₃P=CH₂ turns cyclohexanone into an alkene. Name the alkene.",
         [("exo", p, "methylidenecyclohexane", "Methylenecyclohexane",
           "The ylide carbon takes the place of the carbonyl oxygen, so C=O becomes C=CH₂, exactly where the C=O was."),
          ("endo", "CC1=CCCCC1", "1-methylcyclohex-1-ene", "1-Methylcyclohexene",
           "1-Methylcyclohexene has its C=C inside the ring, but a Wittig always puts the double bond where the C=O was."),
          ("alc", "CC1(O)CCCCC1", "1-methylcyclohexan-1-ol", "1-Methylcyclohexanol",
           "An OH left on that carbon is what a Grignard gives. In a Wittig the ylide's oxygen-loving P removes the O completely.")],
         [p], "exo", "Because the ylide carbon takes the oxygen's place on the same carbon, the new C=C sits exactly where the C=O was, outside the ring as C=CH₂.",
         prov("Rule C with a CH2 alkylidene", CH), lead(s, "cyclohexanone", "cyclohexanone + Ph₃P=CH₂"), level=0, concepts=NUC)

    s = S["phcho"]
    p = wittig(s, "CC")
    pick(node, "u7-wit-ald", "Benzaldehyde reacts with Ph₃P=CHCH₃. Leave E and Z aside and find the alkene.",
         [("p", p, "prop-1-en-1-ylbenzene", "Prop-1-enylbenzene",
           "The aldehyde carbon becomes one end of the C=C, the ylide carbon the other. Together they give Ph-CH=CH-CH₃."),
          ("allyl", "C=CCc1ccccc1", "prop-2-en-1-ylbenzene", "Allylbenzene",
           "Allylbenzene has the C=C one carbon too far out. The new double bond joins the two carbons that met."),
          ("alc", "CCC(O)c1ccccc1", "1-phenylpropan-1-ol", "1-Phenylpropan-1-ol",
           "No OH survives a Wittig, because the oxygen leaves with phosphorus.")],
         [p], "p", "Join the old carbonyl carbon to the ylide carbon with a double bond and let each keep its own groups. Benzaldehyde brings PhCH= and the ylide brings =CHCH₃, which together make Ph-CH=CH-CH₃.",
         prov("Rule C with an ethylidene", CH), lead(s, "benzaldehyde", "benzaldehyde + Ph₃P=CHCH₃"), flat_key=True, concepts=NUC)

    left = [S["chx"], "C=P(c1ccccc1)(c1ccccc1)c1ccccc1"]
    cand = {"tppo": "O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "tpp": "P(c1ccccc1)(c1ccccc1)c1ccccc1", "water": "O"}
    ask(node, "u7-wit-byproduct", "Cyclohexanone and Ph₃P=CH₂ give the alkene and one more product. Find that product.",
        [("tppo", "Ph₃P=O", "The carbonyl oxygen ends on phosphorus. The very strong P=O bond is what drives the reaction."),
         ("tpp", "Ph₃P", "Ph₃P leaves the carbonyl oxygen with nowhere to go. It has to end up in one product, bonded to P."),
         ("water", "Water", "The oxygen leaves bonded to phosphorus and takes no hydrogens with it, so no water forms.")],
        {k: k for k in cand}, byproduct(left, [wittig(S["chx"], "C")], cand), "tppo",
        "In every Wittig the carbonyl oxygen ends on phosphorus as triphenylphosphine oxide, because forming that very strong P=O bond is what drives the reaction.",
        prov("Rule C, then RDKit atom balance over each candidate", CH),
        lead(S["chx"], "cyclohexanone", "cyclohexanone + Ph₃P=CH₂"), concepts=NUC)

    target = canon("CCC=C1CCCCC1")
    pairs = {"a": (S["chx"], "CCC"), "b": (S["etcho"], "C1CCCCC1"), "c": ("O=CC1CCCCC1", "CC")}
    gives = {k: wittig(c, r) == target for k, (c, r) in pairs.items()}
    ask(node, "u7-wit-retro", "Find the pair that cannot make propylidenecyclohexane by a Wittig.",
        [("c", "Cyclohexanecarbaldehyde + Ph₃P=CHCH₃", "This pair gives prop-1-enylcyclohexane, whose C=C ends one carbon outside the ring."),
         ("a", "Cyclohexanone + Ph₃P=CHCH₂CH₃", "This pair works. The ring carbon is the C=O, the propylidene is the ylide."),
         ("b", "Propanal + the cyclohexylidene ylide", "This pair works too, because either side of a C=C can be the carbonyl.")],
        {k: (not v) for k, v in gives.items()}, True, "c",
        "Cut the target's C=C in two. One side was the carbonyl and the other the ylide, and either side can play either role. Cyclohexanecarbaldehyde fails because its C=O carbon sits outside the ring, and the C=C it makes lands there too.",
        prov("Rule C run on each pair and compared with the target", CH),
        lead(target, "propylidenecyclohexane", "the target alkene"), level=2, concepts=NUC)

    s = S["acetone"]
    p = wittig(s, "Cc1ccccc1")
    pick(node, "u7-wit-benzyl", "Propanone and Ph₃P=CHC₆H₅ give an alkene. Identify it.",
         [("p", p, "(2-methylprop-1-en-1-yl)benzene", "(2-Methylprop-1-enyl)benzene",
           "The ketone carbon with its two methyls joins the ylide's CH-Ph: (CH₃)₂C=CH-Ph."),
          ("q", "C=C(C)Cc1ccccc1", "(2-methylprop-2-en-1-yl)benzene", "(2-Methylallyl)benzene",
           "This joins the ketone carbon to one of its own methyls. The new C=C goes to the ylide carbon, where the C=O was."),
          ("r", "CC(C)(O)Cc1ccccc1", "2-methyl-1-phenylpropan-2-ol", "2-Methyl-1-phenylpropan-2-ol",
           "An OH means the oxygen stayed, but in a Wittig it leaves with phosphorus.")],
         [p], "p", "A ketone is as good a Wittig partner as an aldehyde. The C=C forms at the old C=O carbon, which keeps both methyls, and the ylide supplies the CH-Ph end.",
         prov("Rule C with a benzylidene", CH), lead(s, "propan-2-one", "propanone + Ph₃P=CHPh"), concepts=NUC)

    target = wittig(S["chx"], "C")
    ylides = {"ch2": "C", "ethyl": "CC", "o": None}
    made = {k: (wittig(S["chx"], v) if v else None) for k, v in ylides.items()}
    ask(node, "u7-wit-ylide", "Choose the ylide that turns cyclohexanone into methylenecyclohexane.",
        [("ch2", "Ph₃P=CH₂", "Its carbon carries two H, which become the two H of the new =CH₂ end."),
         ("ethyl", "Ph₃P=CHCH₃", "This ylide gives ethylidenecyclohexane, whose alkene end carries a methyl."),
         ("o", "Ph₃P=O", "Triphenylphosphine oxide is what a Wittig leaves behind. It has no carbon to give.")],
        {k: (v == target) for k, v in made.items()}, True, "ch2",
        "Because the ylide carbon becomes the alkene carbon, its groups read straight onto the new alkene end, and two H on the ylide give =CH₂.",
        prov("Rule C run with each ylide and compared with the target", CH),
        lead(target, "methylidenecyclohexane", "the target alkene"), concepts=NUC)


# ---------------------------------------------------------------------------
# u7-12v14
# ---------------------------------------------------------------------------

def node_12v14() -> None:
    node = "u7-12v14"
    s = S["chxenone"]
    p12 = grignard(s, "C")
    p14 = conj(s, "[*]C")
    pick(node, "u7-cj-meet", "CH₃MgBr adds to cyclohex-2-enone, then H₃O⁺. Name the product.",
         [("12", p12, "1-methylcyclohex-2-en-1-ol", "1-Methylcyclohex-2-en-1-ol",
           "A Grignard is a hard nucleophile, so it goes straight to the carbonyl carbon. That 1,2-addition gives an allylic alcohol."),
          ("14", p14, "3-methylcyclohexan-1-one", "3-Methylcyclohexanone",
           "This ketone comes from 1,4-addition, the cuprate route. CH₃MgBr goes to the C=O carbon instead."),
          ("alpha", "CC1CCCCC1=O", "2-methylcyclohexan-1-one", "2-Methylcyclohexanone",
           "Neither pathway puts the methyl on the alpha carbon. It lands on C1 or C3.")],
         [p12], "12", "CH₃MgBr is a hard nucleophile, and hard nucleophiles such as Grignards and organolithiums go straight for the carbonyl carbon. That means a 1,2-addition, which leaves the C=C alone and gives an allylic alcohol.",
         prov("Rule A at the C=O", CH, "hard nucleophiles add 1,2"), lead(s, "cyclohex-2-en-1-one", "cyclohexenone + CH₃MgBr"),
         level=0, concepts=CONJ, convention="hard nucleophiles add 1,2")

    pick(node, "u7-cj-cuprate", "Cyclohex-2-enone reacts with (CH₃)₂CuLi before an H₃O⁺ workup. Find the product.",
         [("14", p14, "3-methylcyclohexan-1-one", "3-Methylcyclohexanone",
           "A cuprate is soft, so it adds to the far alkene carbon (C3). The enolate then takes H at the alpha carbon, which leaves the ketone."),
          ("12", p12, "1-methylcyclohex-2-en-1-ol", "1-Methylcyclohex-2-en-1-ol",
           "A Grignard would give this alcohol, but a cuprate skips the carbonyl carbon."),
          ("alc", "CC1CCCC(O)C1", "3-methylcyclohexan-1-ol", "3-Methylcyclohexanol",
           "The C=O survives conjugate addition, because nothing in the flask reduces it.")],
         [p14], "14", "A cuprate is soft, and soft nucleophiles add 1,4, here to C3 at the far end of the C=C. The carbonyl carbon is never touched, which is why the C=O is still there after workup.",
         prov("Rule K", CH, "cuprates add 1,4"), lead(s, "cyclohex-2-en-1-one", "cyclohexenone + (CH₃)₂CuLi"),
         concepts=CONJ, convention="cuprates add 1,4")

    s = S["mvk"]
    p14 = conj(s, "[*]C")
    pick(node, "u7-cj-mvk", "(CH₃)₂CuLi adds to but-3-en-2-one, then H₃O⁺. Say where the methyl ends up.",
         [("14", p14, "pentan-2-one", "Pentan-2-one",
           "Methyl bonds to C4, the end of the C=C, while the ketone stays. The result is a five-carbon ketone."),
          ("12", grignard(s, "C"), "2-methylbut-3-en-2-ol", "2-Methylbut-3-en-2-ol",
           "An alcohol here would mean 1,2-addition, and cuprates leave the carbonyl carbon alone."),
          ("a", "CC(=O)C(C)C", "3-methylbutan-2-one", "3-Methylbutan-2-one",
           "In this one the methyl sits on C3, the alpha carbon. Conjugate addition hits the beta carbon.")],
         [p14], "14", "Cuprates add 1,4, which puts the methyl on C4, the beta carbon at the end of the C=C. The ketone survives and the chain grows from four carbons to five.",
         prov("Rule K", CH, "cuprates add 1,4"), lead(s, "but-3-en-2-one", "but-3-en-2-one + (CH₃)₂CuLi"),
         concepts=CONJ, convention="cuprates add 1,4")

    # Tag the enone's atoms, add, and read which tagged carbon the new methyl is bonded to.
    tagged = Chem.RWMol(mol(s))
    for a in tagged.GetAtoms():
        a.SetAtomMapNum(a.GetIdx() + 1)
    b, a, c, o = match_one(s, "[CX3]=[CX3]-[CX3]=[OX1]")
    role = {b + 1: "beta", a + 1: "alpha", c + 1: "carbonyl"}
    pm = mol(conj(Chem.MolToSmiles(tagged), "[*]C"))
    new_c = [x for x in pm.GetAtoms() if x.GetSymbol() == "C" and x.GetAtomMapNum() == 0][0]
    where = role.get(new_c.GetNeighbors()[0].GetAtomMapNum(), "other")
    ask(node, "u7-cj-site", "A cuprate adds to but-3-en-2-one. Say which carbon it bonds to.",
        [("beta", "C4, the far end of the C=C", "C=C-C=O spreads the positive charge out to C4, which is where soft cuprates go."),
         ("carb", "C2, the carbonyl carbon", "The carbonyl carbon is the 1,2 site, the one a Grignard or a hydride uses."),
         ("alpha", "C3, next to the C=O", "C3 is electron rich in the enolate that forms. It is where H⁺ goes at workup.")],
        {"beta": "beta", "carb": "carbonyl", "alpha": "alpha"}, where, "beta",
        "Soft cuprates go to the beta carbon because C=C-C=O spreads the carbonyl's positive charge out to it, and that is what conjugate addition means.",
        prov("Rule K; RDKit checks the new C-C bond is to the terminal alkene carbon", CH, "cuprates add 1,4"),
        lead(s, "but-3-en-2-one", "but-3-en-2-one"), concepts=CONJ, convention="cuprates add 1,4")

    s = S["mesityl"]
    p14 = conj(s, "[*]c1ccccc1")
    pick(node, "u7-cj-phenyl", "4-Methylpent-3-en-2-one takes (C₆H₅)₂CuLi, followed by H₃O⁺. Find the product.",
         [("14", p14, "4-methyl-4-phenylpentan-2-one", "4-Methyl-4-phenylpentan-2-one",
           "Phenyl adds to C4, the far end of the C=C, even though it already holds two methyls. The ketone stays."),
          ("12", grignard(s, "c1ccccc1"), "4-methyl-2-phenylpent-3-en-2-ol", "4-Methyl-2-phenylpent-3-en-2-ol",
           "PhMgBr would give this alcohol, but cuprates do not add to the C=O."),
          ("a", "CC(=O)C(c1ccccc1)C(C)C", "4-methyl-3-phenylpentan-2-one", "4-Methyl-3-phenylpentan-2-one",
           "C3 is the alpha carbon. The new bond forms one carbon further out, at the beta carbon.")],
         [p14], "14", "The two methyls on C4 do not stop the cuprate, which still bonds to that beta carbon. C4 ends up holding four carbon groups, which shows that 1,4-addition can build a quaternary carbon.",
         prov("Rule K", CH, "cuprates add 1,4"), lead(s, "4-methylpent-3-en-2-one", "enone + (C₆H₅)₂CuLi"), level=2,
         concepts=CONJ, convention="cuprates add 1,4")

    enol = "CC1CCCC(O)=C1"
    keto = keto_form(enol)
    pick(node, "u7-cj-keto", "After 1,4-addition the enol 3-methylcyclohex-1-en-1-ol forms. Say what it becomes.",
         [("keto", keto, "3-methylcyclohexan-1-one", "3-Methylcyclohexanone",
           "An enol moves its O-H proton to the alpha carbon and becomes the ketone, which is far more stable."),
          ("enol", enol, "3-methylcyclohex-1-en-1-ol", "It stays the enol",
           "Simple enols are only a tiny fraction at equilibrium, which means the C=O form wins."),
          ("alc", "CC1CCCC(O)C1", "3-methylcyclohexan-1-ol", "3-Methylcyclohexanol",
           "3-Methylcyclohexanol has two extra H. Tautomerisation only moves one H from O to C.")],
         [keto], "keto", "Tautomerisation moves one H, from the enol's O to the alpha carbon. That gives the ketone, which is far more stable than a simple enol. It is also why 1,4-addition products are drawn as ketones.",
         prov("RDKit tautomer canonicalisation of the enol", CH), lead(enol, "3-methylcyclohex-1-en-1-ol", "the enol after addition"),
         concepts=CONJ)


# ---------------------------------------------------------------------------
# u7-to-ch2
# ---------------------------------------------------------------------------

def node_to_ch2() -> None:
    node = "u7-to-ch2"
    s = S["acph"]
    pick(node, "u7-ch2-meet", "Acetophenone goes into hot Zn(Hg) and HCl. Name the product.",
         [("ane", to_ch2(s), "ethylbenzene", "Ethylbenzene",
           "Clemmensen removes the carbonyl oxygen completely, which turns C=O into CH₂."),
          ("ol", "CC(O)c1ccccc1", "1-phenylethan-1-ol", "1-Phenylethanol",
           "NaBH₄ would stop at this alcohol, whereas Clemmensen goes past it to CH₂."),
          ("cl", "CC(Cl)c1ccccc1", "(1-chloroethyl)benzene", "(1-Chloroethyl)benzene",
           "HCl is only the acid here, so it puts no Cl on carbon. C-H bonds take the place of both C-O bonds.")],
         [to_ch2(s)], "ane", "This is the Clemmensen reduction. Zn(Hg) in hot HCl strips the oxygen off the carbonyl carbon and puts C-H bonds where both C-O bonds were, which turns acetophenone's C=O into the CH₂ of ethylbenzene.",
         prov("Rule R, to CH2", CH), lead(s, "1-phenylethan-1-one", "acetophenone + Zn(Hg), HCl"), level=0, concepts=RED)

    s = S["chx"]
    hz = condense(s, "[*]NN")
    pick(node, "u7-ch2-wk", "Heat cyclohexanone with H₂NNH₂ and KOH, then pick the product.",
         [("ane", to_ch2(s), "cyclohexane", "Cyclohexane",
           "The hydrazone forms first. Hot base then pulls off N₂, leaving CH₂. That sequence is the Wolff-Kishner reduction."),
          ("hz", hz, "cyclohexylidenehydrazine", "The hydrazone",
           "The hydrazone is the intermediate. Strong base and heat take it on to the alkane."),
          ("ol", "OC1CCCCC1", "cyclohexanol", "Cyclohexanol",
           "No hydride is present to stop things at an alcohol. The reaction strips the oxygen off entirely.")],
         [to_ch2(s)], "ane", "Wolff-Kishner takes C=O to CH₂ in hot base in two steps, since the hydrazone has to form before the base can pull off N₂ and leave the CH₂.",
         prov("Rule C with hydrazine, then rule R to CH2", CH), lead(s, "cyclohexanone", "cyclohexanone + H₂NNH₂, KOH"),
         concepts=RED)

    cand = {"n2": "N#N", "nh3": "N", "water": "O"}
    ask(node, "u7-ch2-n2", "A gas bubbles off as the hydrazone of cyclohexanone becomes cyclohexane. Pick the gas.",
        [("n2", "N₂", "Both nitrogens leave together as N₂, a very stable molecule. Its escape drives the reaction."),
         ("nh3", "NH₃", "Count the atoms. The two N leave together, with too few H for two NH₃."),
         ("water", "Water", "The oxygen already left when the hydrazone formed, so this step can only lose nitrogen.")],
        {k: k for k in cand}, byproduct([hz], [to_ch2(s)], cand), "n2",
        "Both nitrogens of the hydrazone leave together as N₂, and because that gas is very stable, its escape drives the Wolff-Kishner forward.",
        prov("RDKit atom balance over each candidate", CH), structure(hz, "cyclohexylidenehydrazine", "the hydrazone, hot base"),
        concepts=RED,
        tiles={"n2": oc.small("n2"), "nh3": oc.small("ammonia"), "water": oc.small("water")})

    s = "CC(=O)CCC1OCCO1"
    acid_sensitive = mol(s).HasSubstructMatch(Chem.MolFromSmarts("[CX4]([OX2][#6])[OX2][#6]"))
    ask(node, "u7-ch2-acetal", "Choose the method that takes the ketone in 4-(1,3-dioxolan-2-yl)butan-2-one to CH₂.",
        [("wk", "Wolff-Kishner, hot base", "The acetal survives base, so the ketone goes to CH₂ while the protected aldehyde stays hidden."),
         ("clem", "Clemmensen, hot HCl", "Hot aqueous acid opens the acetal too, exposing the aldehyde."),
         ("nabh4", "NaBH₄", "NaBH₄ stops at the alcohol and never reaches CH₂.")],
        {"wk": True, "clem": False, "nabh4": None}, acid_sensitive, "wk",
        "The acetal survives base but opens in hot aqueous acid. Wolff-Kishner runs in hot base, so it reduces the ketone and leaves the protected aldehyde hidden. Clemmensen, in hot HCl, would expose it.",
        prov("SMARTS finds the acetal", CH, "acetals survive base and fall apart in aqueous acid"),
        lead(s, "4-(1,3-dioxolan-2-yl)butan-2-one", "ketone with an acetal"), level=2, concepts=RED,
        convention="acetals survive base and fall apart in aqueous acid")

    # The thioacetal side quest is optional, so the lesson makes the thioacetal
    # itself before Raney Ni takes it on (audit 23 Oct, top-25 #18).
    s = S["chx"]
    thio = condense(s, "[*]SCCS[*]")
    pick(node, "u7-ch2-thio", "Cyclohexanone reacts with ethane-1,2-dithiol and BF₃. Identify the product.",
         [("t", thio, "1,4-dithiaspiro[4.5]decane", "The thioacetal",
           "Both SH groups bond to the carbonyl carbon as water leaves. That closes a five-membered ring with two S on the old C=O carbon."),
          ("o", "C1CCC2(CC1)OCCO2", "1,4-dioxaspiro[4.5]decane", "The oxygen acetal",
           "Oxygens in the ring come from ethane-1,2-diol. A dithiol puts sulfur in their place."),
          ("half", "OC1(SCCS)CCCCC1", "2-[(1-hydroxycyclohexyl)sulfanyl]ethane-1-thiol", "One S added, OH kept",
           "This is as far as the first SH gets. The OH then leaves as water, letting the second SH close the ring.")],
         [thio], "t", "A dithiol makes a thioacetal the way a diol makes an acetal. Both SH groups bond to the carbonyl carbon, which is why its oxygen has to leave, as water.",
         prov("Rule C with ethane-1,2-dithiol", CH), lead(s, "cyclohexanone", "cyclohexanone + HSCH₂CH₂SH"), concepts=OXY)

    out = raney(thio)
    pick(node, "u7-ch2-raney", "Raney nickel goes onto cyclohexanone's thioacetal. Find what is left.",
         [("ane", "C1CCCCC1", "cyclohexane", "Cyclohexane",
           "Raney Ni replaces both C-S bonds with C-H, so the old carbonyl carbon ends as CH₂."),
          ("ket", s, "cyclohexanone", "Cyclohexanone",
           "Taking the thioacetal off to the ketone needs a hydrolysis (Hg²⁺). Raney Ni reduces instead."),
          ("thiol", "SC1CCCCC1", "cyclohexanethiol", "Cyclohexanethiol",
           "No sulfur stays on the ring, because Raney nickel breaks both C-S bonds.")],
         out, "ane", "Raney Ni swaps both C-S bonds for C-H, which leaves the old carbonyl carbon as a CH₂ and the ring as plain cyclohexane. Clemmensen gets there in acid and Wolff-Kishner in base. The thioacetal route is the neutral third way.",
         prov("Rule R: every S removed", CH), structure(thio, "1,4-dithiaspiro[4.5]decane", "thioacetal + Raney Ni"),
         concepts=RED)

    # u7-ch2-ester (Clemmensen for a keto ester) was removed in the critic fix
    # round: hot HCl also hydrolyses an ester, so neither method truly spares it.
    # See the Unit 7 owner report. This plain Wolff-Kishner item takes its place.
    s = "CC(=O)CCc1ccccc1"
    p = to_ch2(s)
    pick(node, "u7-ch2-chain", "You heat 4-phenylbutan-2-one with H₂NNH₂ and KOH. Name the product.",
         [("ane", p, "butylbenzene", "Butylbenzene",
           "The C=O carbon becomes CH₂. The chain keeps all four carbons, in the same order."),
          ("ol", "CC(O)CCc1ccccc1", "4-phenylbutan-2-ol", "4-Phenylbutan-2-ol",
           "NaBH₄ would give this alcohol, while Wolff-Kishner removes the oxygen entirely."),
          ("hz", condense(s, "[*]NN"), "(4-phenylbutan-2-ylidene)hydrazine", "The hydrazone",
           "The hydrazone is the intermediate. Hot KOH takes it on to CH₂ as N₂ is lost.")],
         [p], "ane", "Wolff-Kishner removes the oxygen and nothing else. The C=O carbon becomes CH₂ and the four-carbon chain keeps its order, which gives butylbenzene.",
         prov("Rule C with hydrazine, then rule R to CH2", CH), lead(s, "4-phenylbutan-2-one", "ketone + H₂NNH₂, KOH"),
         concepts=RED)


# ---------------------------------------------------------------------------
# u7-cyanohydrin
# ---------------------------------------------------------------------------

def nitrile_to_acid(smi: str) -> str:
    c, n = match_one(smi, "[CX2]#[NX1]")
    rw = Chem.RWMol(mol(smi))
    drop(rw, [n])
    new_o(rw, c, DOUBLE)
    new_o(rw, c, SINGLE)
    return one(rw)


def node_cyanohydrin() -> None:
    node = "u7-cyanohydrin"
    s = S["acetone"]
    p = add(s, "[*]C#N")
    pick(node, "u7-cyn-meet", "Propanone goes into HCN with a little NaCN. Name the product.",
         [("p", p, "2-hydroxy-2-methylpropanenitrile", "2-Hydroxy-2-methylpropanenitrile",
           "Cyanide's carbon bonds to the carbonyl carbon. The alkoxide then takes H from HCN, leaving OH beside CN on one carbon."),
          ("n", "CC(C)C#N", "2-methylpropanenitrile", "2-Methylpropanenitrile",
           "2-Methylpropanenitrile has no oxygen left, and addition keeps it as the OH."),
          ("iso", "CC(C)(O)N", "2-aminopropan-2-ol", "2-Aminopropan-2-ol",
           "Cyanide bonds through carbon and keeps its C≡N, since nothing here reduces it to an amine.")],
         [p], "p", "Cyanide's carbon bonds to the carbonyl carbon, and the alkoxide that forms takes an H from HCN. The old carbonyl carbon now holds both OH and CN, which is what a cyanohydrin is.",
         prov("Rule A with cyanide", CH), lead(s, "propan-2-one", "propanone + HCN"), level=0, concepts=NUC)

    s = S["phcho"]
    p = add(s, "[*]C#N")
    pick(node, "u7-cyn-phcho", "You mix benzaldehyde with HCN and NaCN. Choose the structure that results.",
         [("p", p, "2-hydroxy-2-phenylacetonitrile", "2-Hydroxy-2-phenylacetonitrile",
           "CN adds to the aldehyde carbon. That carbon keeps its H and its phenyl, now with OH and CN as well."),
          ("ring", "N#Cc1ccc(C=O)cc1", "4-formylbenzonitrile", "4-Formylbenzonitrile",
           "Cyanide attacks the C=O carbon, not the ring, so no aldehyde survives in the product."),
          ("amide", "NC(=O)C(O)c1ccccc1", "2-hydroxy-2-phenylacetamide", "2-Hydroxy-2-phenylacetamide",
           "The amide needs a hydrolysis of the nitrile. HCN addition alone keeps the C≡N.")],
         [p], "p", "Aldehydes form cyanohydrins readily, since an aldehyde C=O is more reactive than a ketone's. CN adds to the aldehyde carbon, which ends up holding OH and CN beside its H and its old group.",
         prov("Rule A with cyanide", CH), lead(s, "benzaldehyde", "benzaldehyde + HCN"), concepts=NUC)

    gain = sum(1 for a in mol(p).GetAtoms() if a.GetSymbol() == "C") - sum(1 for a in mol(s).GetAtoms() if a.GetSymbol() == "C")
    ask(node, "u7-cyn-carbon", "Compare the carbon count of benzaldehyde with that of its cyanohydrin.",
        [("one", "One carbon more", "Cyanide brings exactly one carbon, its C≡N carbon, bonded to the old carbonyl carbon."),
         ("same", "No change", "The C≡N carbon came from HCN, so the product has one carbon the aldehyde did not."),
         ("two", "Two carbons more", "HCN has only one carbon to give. The N is not a carbon.")],
        {"one": 1, "same": 0, "two": 2}, gain, "one",
        "Because cyanide bonds through its own carbon, the C≡N carbon joins the molecule and the cyanohydrin ends up one carbon longer than the aldehyde.",
        prov("RDKit counts carbons before and after rule A", CH), lead(s, "benzaldehyde", "benzaldehyde + HCN"), concepts=NUC)

    p = add(S["etcho"], "[*]C#N")
    ask(node, "u7-cyn-racemic", "HCN and NaCN add to propanal. Describe the new carbon's stereochemistry.",
        [("rac", "A racemic cyanohydrin", "The new carbon carries four different groups. CN reaches both faces equally, so both enantiomers form."),
         ("one", "One enantiomer", "Nothing chiral is present to favour one face over the other."),
         ("none", "No stereocentre", "Four different groups sit on that carbon, which makes it a stereocentre.")],
        {"rac": ("racemic", 1), "one": ("single", 1), "none": ("racemic", 0)}, outcome(p, S["etcho"], "C#N"), "rac",
        "Propanal's flat carbonyl carbon becomes a stereocentre when CN adds. Cyanide reaches both faces equally and nothing chiral is present to favour one, which makes the product racemic.",
        prov("Rule A, then RDKit counts stereocentres", CH), lead(S["etcho"], "propanal", "propanal + HCN"), level=2,
        concepts=("prochirality_re_si",))

    cy = add(S["acetone"], "[*]C#N")
    acid = nitrile_to_acid(cy)
    pick(node, "u7-cyn-acid", "Heat propanone cyanohydrin in H₃O⁺, then name what you isolate.",
         [("acid", acid, "2-hydroxy-2-methylpropanoic acid", "2-Hydroxy-2-methylpropanoic acid",
           "Hot aqueous acid turns C≡N into COOH while the OH stays, which gives an alpha-hydroxy acid."),
          ("back", S["acetone"], "propan-2-one", "Propanone",
           "Losing HCN is the reverse reaction, while hot acid hydrolyses the nitrile instead."),
          ("amine", "CC(C)(O)CN", "1-amino-2-methylpropan-2-ol", "1-Amino-2-methylpropan-2-ol",
           "Reducing C≡N to CH₂NH₂ takes a hydride source. Aqueous acid is not one.")],
         [acid], "acid", "Hot aqueous acid hydrolyses the C≡N to COOH but leaves the OH on the same carbon alone, which gives an alpha-hydroxy acid, an OH on the carbon next to a COOH.",
         prov("Rule A, then C≡N to COOH", CH_ACID, "hot aqueous acid hydrolyses a nitrile to the acid"),
         structure(cy, "2-hydroxy-2-methylpropanenitrile", "cyanohydrin + H₃O⁺, heat"), level=2, concepts=NUC,
         convention="hot aqueous acid hydrolyses a nitrile to the acid")

    s = S["chx"]
    p = add(s, "[*]C#N")
    pick(node, "u7-cyn-ring", "HCN and NaCN go into cyclohexanone. Find the product.",
         [("p", p, "1-hydroxycyclohexane-1-carbonitrile", "1-Hydroxycyclohexane-1-carbonitrile",
           "OH and CN end on the same ring carbon, the old carbonyl carbon."),
          ("vic", "N#CC1CCCCC1O", "2-hydroxycyclohexane-1-carbonitrile", "2-Hydroxycyclohexane-1-carbonitrile",
           "Here OH and CN sit on neighbouring carbons. Both belong on the old carbonyl carbon."),
          ("n", "N#CC1CCCCC1", "cyclohexanecarbonitrile", "Cyclohexanecarbonitrile",
           "Without the OH this is a plain nitrile. Addition never removes the carbonyl oxygen; it stays on as the OH.")],
         [p], "p", "Ketones form cyanohydrins too. OH and CN end up on the same ring carbon, since cyanide bonds to the carbonyl carbon and the oxygen stays on it as OH.",
         prov("Rule A with cyanide", CH), lead(s, "cyclohexanone", "cyclohexanone + HCN"), concepts=NUC)


# ---------------------------------------------------------------------------
# u7-thioacetal
# ---------------------------------------------------------------------------

def node_thioacetal() -> None:
    node = "u7-thioacetal"
    s = S["chx"]
    t = condense(s, "[*]SCCS[*]")
    pick(node, "u7-thi-meet", "Cyclohexanone sits in ethane-1,2-dithiol with BF₃. Name the compound it gives.",
         [("t", t, "1,4-dithiaspiro[4.5]decane", "1,4-Dithiaspiro[4.5]decane",
           "Both SH groups bond to the carbonyl carbon, then water leaves. The result is a five-membered thioacetal ring."),
          ("o", "C1CCC2(CC1)OCCO2", "1,4-dioxaspiro[4.5]decane", "The oxygen acetal",
           "The oxygen acetal comes from ethane-1,2-diol. With the dithiol, sulfur takes the place of oxygen."),
          ("sh", "SCCSC1CCCCC1", "2-(cyclohexylsulfanyl)ethane-1-thiol", "Thioether thiol",
           "Swapping the oxygen for an H is a reduction. Instead, the second SH closes the ring.")],
         [t], "t", "Dithiols make thioacetals exactly as diols make acetals, because an SH adds to C=O the way an OH does. Both SH groups bond to the carbonyl carbon and the oxygen leaves as water.",
         prov("Rule C with ethane-1,2-dithiol", CH), lead(s, "cyclohexanone", "cyclohexanone + HSCH₂CH₂SH"), level=0, concepts=OXY)

    s = S["phcho"]
    t = condense(s, "[*]SCCCS[*]")
    pick(node, "u7-thi-dithiane", "Benzaldehyde condenses with propane-1,3-dithiol and acid. Identify the product.",
         [("t", t, "2-phenyl-1,3-dithiane", "2-Phenyl-1,3-dithiane",
           "Count the ring atoms. The chain gives three CH₂, the sulfurs two more, the old carbonyl carbon one, six in all."),
          ("five", "c1ccc(C2SCCS2)cc1", "2-phenyl-1,3-dithiolane", "2-Phenyl-1,3-dithiolane",
           "A five-membered ring needs a two-carbon dithiol. This one has three carbons."),
          ("o", "c1ccc(C2OCCCO2)cc1", "2-phenyl-1,3-dioxane", "2-Phenyl-1,3-dioxane",
           "A diol would give this oxygen ring. The dithiol puts sulfur there.")],
         [t], "t", "Since the ring is the chain between the two SH groups plus both S and the old carbonyl carbon, three CH₂ make it six.",
         prov("Rule C with propane-1,3-dithiol", CH), lead(s, "benzaldehyde", "benzaldehyde + HS(CH₂)₃SH"), concepts=OXY)

    out = raney(t)
    pick(node, "u7-thi-raney", "Raney nickel acts on 2-phenyl-1,3-dithiane. Name the aromatic compound left.",
         [("tol", "Cc1ccccc1", "toluene", "Toluene",
           "Both C-S bonds become C-H, so the old aldehyde carbon ends as CH₃ on the ring."),
          ("ald", S["phcho"], "benzaldehyde", "Benzaldehyde",
           "Getting the aldehyde back needs hydrolysis, whereas Raney Ni reduces."),
          ("half", "SCCCSCc1ccccc1", "3-(benzylsulfanyl)propane-1-thiol", "One C-S bond cut",
           "Raney Ni cuts every C-S bond, so no sulfur stays on the old aldehyde carbon.")],
         out, "tol", "Raney Ni replaces both C-S bonds with C-H. The old aldehyde carbon already had one H, and with two more it becomes CH₃. That means two steps have turned the CHO into a methyl.",
         prov("Rule R: every S removed", CH), structure(t, "2-phenyl-1,3-dithiane", "dithiane + Raney Ni"), concepts=RED)

    left = [S["chx"], "SCCS"]
    cand = {"water": "O", "h2s": "S", "oh": "[OH-]"}
    ask(node, "u7-thi-water", "Cyclohexanone and ethane-1,2-dithiol form the thioacetal. Pick the small molecule lost.",
        [("water", "Water", "The carbonyl oxygen leaves with the two SH hydrogens."),
         ("h2s", "H₂S", "Both sulfurs stay in the ring, which means the oxygen is the atom that has to leave."),
         ("oh", "Hydroxide ion", "The Lewis acid takes hold of the O first. That lets it leave as water, carrying the two SH hydrogens, never as free hydroxide.")],
        {k: k for k in cand}, byproduct(left, [condense(S["chx"], "[*]SCCS[*]")], cand), "water",
        "Since both sulfurs stay in the ring, the atom that leaves has to be the oxygen. It takes the H from each SH with it and goes as water, the same as in acetal formation.",
        prov("Rule C, then RDKit atom balance over each candidate", CH),
        lead(S["chx"], "cyclohexanone", "cyclohexanone + dithiol"), concepts=OXY,
        tiles={"water": oc.small("water"), "h2s": oc.small("h2s"), "oh": oc.small("hydroxide")})

    s = S["acph"]
    two_step = raney(condense(s, "[*]SCCS[*]"))
    clem = to_ch2(s)
    ask(node, "u7-thi-same", "Acetophenone goes to its thioacetal, then Raney Ni. Find the route with the same end.",
        [("clem", "Clemmensen, Zn(Hg) and HCl", "Both routes turn C=O into CH₂, so you get ethylbenzene either way, by acid or by sulfur."),
         ("nabh4", "NaBH₄, then H₃O⁺", "NaBH₄ stops at 1-phenylethanol, with the O still on."),
         ("wittig", "Ph₃P=CH₂", "A Wittig builds a C=C. That alkene is a different compound from ethylbenzene.")],
        {"clem": clem in two_step, "nabh4": reduce_co(s) in two_step, "wittig": wittig(s, "C") in two_step}, True, "clem",
        "Thioacetal plus Raney Ni is the neutral way to take C=O to CH₂. A Clemmensen on the same ketone gives the same product, since both routes leave CH₂ where the C=O was.",
        prov("Rule C then rule R compared with Clemmensen, NaBH4 and Wittig products", CH),
        lead(s, "1-phenylethan-1-one", "acetophenone, two steps"), level=2, concepts=RED)

    s = "CC(=O)CC"
    t = condense(s, "[*]SCCS[*]")
    pick(node, "u7-thi-butanone", "Ethane-1,2-dithiol and BF₃ act on butanone. Find the product.",
         [("t", t, "2-ethyl-2-methyl-1,3-dithiolane", "2-Ethyl-2-methyl-1,3-dithiolane",
           "The ketone carbon keeps its methyl and ethyl, gaining two S in a five-membered ring."),
          ("thiol", "CCC(C)(S)SCCS", "2-[(2-sulfanylethyl)sulfanyl]butane-2-thiol", "Open dithio adduct",
           "One SH is still free here. The second SH closes the ring as water leaves, and no H₂S forms."),
          ("ald", "CCCCC1SCCS1", "2-butyl-1,3-dithiolane", "2-Butyl-1,3-dithiolane",
           "Pentanal would give this one. Butanone's carbonyl carbon holds two groups, so the ring carbon does too.")],
         [t], "t", "Ketones form thioacetals too. The carbonyl carbon keeps both of its carbon groups, because only the oxygen gets swapped out, for two S.",
         prov("Rule C with ethane-1,2-dithiol", CH), lead(s, "butan-2-one", "butanone + dithiol"), concepts=OXY)


# ---------------------------------------------------------------------------
# u7-derivative-tests
# ---------------------------------------------------------------------------

DNP = "[*]NNc1ccc(cc1[N+](=O)[O-])[N+](=O)[O-]"


def derivative_kind(smi: str) -> str:
    m = mol(smi)
    if m.HasSubstructMatch(Chem.MolFromSmarts("C=N[OX2H]")):
        return "oxime"
    if m.HasSubstructMatch(Chem.MolFromSmarts("C=NNc")):
        return "2,4-DNP hydrazone"
    if m.HasSubstructMatch(Chem.MolFromSmarts("C=NNC(=O)N")):
        return "semicarbazone"
    if m.HasSubstructMatch(Chem.MolFromSmarts("C=N[NX3H2]")):
        return "hydrazone"
    return "other"


def node_derivatives() -> None:
    node = "u7-derivative-tests"
    s = S["acetone"]
    p = condense(s, "[*]NO")
    pick(node, "u7-der-meet", "Propanone and hydroxylamine, NH₂OH, react together. Name the product.",
         [("ox", p, "N-propan-2-ylidenehydroxylamine", "Propanone oxime",
           "NH₂OH acts like a primary amine, so its N ends double bonded to the carbonyl carbon as water leaves. C=N-OH is an oxime."),
          ("carb", "CC(C)(O)NO", "2-(hydroxyamino)propan-2-ol", "The addition product",
           "The addition product is only the intermediate. It loses water to give C=N."),
          ("ether", "CC(C)ON", "O-propan-2-ylhydroxylamine", "O-Isopropylhydroxylamine",
           "The nitrogen is the nucleophile in NH₂OH, so the new bond is C=N. Nothing bonds through oxygen.")],
         [p], "ox", "Hydroxylamine's nitrogen behaves like a primary amine's, so it condenses with the C=O exactly as in imine formation. Water leaves and the product is C=N-OH, an oxime.",
         prov("Rule C with hydroxylamine", CH), lead(s, "propan-2-one", "propanone + NH₂OH"), level=0, concepts=NIT)

    s = S["chx"]
    p = condense(s, DNP)
    pick(node, "u7-der-dnp", "2,4-Dinitrophenylhydrazine goes into a sample of cyclohexanone. Identify the product.",
         [("dnp", p, "1-cyclohexylidene-2-(2,4-dinitrophenyl)hydrazine", "Cyclohexanone 2,4-DNP hydrazone",
           "The terminal NH₂ of the hydrazine condenses with the C=O. The C=N-NH-Ar that forms is a hydrazone."),
          ("ring", "O=C1CCCCC1NNc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]", "2-[2-(2,4-dinitrophenyl)hydrazinyl]cyclohexan-1-one", "Substituted on the ring",
           "Here N has bonded to the alpha carbon and the C=O is still there. The reaction happens at the carbonyl carbon."),
          ("amine", "C1CCC(CC1)NNc1ccc(cc1[N+](=O)[O-])[N+](=O)[O-]", "1-cyclohexyl-2-(2,4-dinitrophenyl)hydrazine", "Reduced hydrazine",
           "This one has H added across the C=N, and nothing here is a reducing agent.")],
         [p], "dnp", "2,4-DNP gives the hydrazone by the same imine logic, since its terminal NH₂ behaves like a primary amine. That NH₂ condenses with the C=O and water leaves.",
         prov("Rule C with 2,4-dinitrophenylhydrazine", CH), lead(s, "cyclohexanone", "cyclohexanone + 2,4-DNP"), concepts=NIT)

    s = S["acetone"]
    p = condense(s, "[*]NNC(N)=O")
    pick(node, "u7-der-semi", "Propanone condenses with semicarbazide, H₂NNHC(O)NH₂. Find the condensation product.",
         [("sc", p, "(propan-2-ylideneamino)urea", "Propanone semicarbazone",
           "Only the terminal NH₂ on the hydrazine end condenses, which gives C=N-NH-C(O)NH₂."),
          ("amide", "CC(C)=NC(=O)NN", "N-propan-2-ylidenehydrazinecarboxamide", "Joined at the amide N",
           "The amide NH₂ is a poor nucleophile because it shares its lone pair with the C=O. The hydrazine NH₂ reacts instead."),
          ("hz", "CC(C)=NN", "propan-2-ylidenehydrazine", "Propanone hydrazone",
           "A plain hydrazone is missing the urea part. Semicarbazide keeps all of it in the product.")],
         [p], "sc", "Semicarbazide has two NH₂ groups and only one is a good nucleophile. The amide NH₂ shares its lone pair with the C=O beside it. That leaves the NH₂ on the hydrazine end to do the condensing, which gives C=N-NH-C(O)NH₂.",
         prov("Rule C at the terminal hydrazine N", CH, "the hydrazine NH2, not the amide NH2, condenses"),
         lead(s, "propan-2-one", "propanone + semicarbazide"), level=2, concepts=NIT,
         convention="the hydrazine NH2, not the amide NH2, condenses")

    s = S["phcho"]
    p = condense(s, "[*]NN")
    pick(node, "u7-der-hz", "One equivalent of hydrazine, H₂NNH₂, reacts with benzaldehyde. Decide what forms.",
         [("hz", p, "benzylidenehydrazine", "Benzaldehyde hydrazone",
           "One NH₂ condenses with the C=O to give C=N-NH₂, the Wolff-Kishner intermediate."),
          ("azine", "C(=NN=Cc1ccccc1)c1ccccc1", "1,2-dibenzylidenehydrazine", "The azine",
           "The azine uses both NH₂ groups, one on each of two aldehydes. With one equivalent of each, the reaction stops at the hydrazone."),
          ("amine", "NNCc1ccccc1", "benzylhydrazine", "Benzylhydrazine",
           "Benzylhydrazine is the reduced product, and with no hydride present it cannot form.")],
         [p], "hz", "Hydrazine condenses the way a primary amine does. With one equivalent of each partner, only one of its NH₂ groups reaches a C=O, which is why the product stops at the hydrazone, C=N-NH₂.",
         prov("Rule C with hydrazine", CH), lead(s, "benzaldehyde", "benzaldehyde + H₂NNH₂"), concepts=NIT)

    rows = [("nh2oh", "NH₂OH", "[*]NO"), ("hz", "H₂NNH₂", "[*]NN"), ("dnp", "2,4-DNP", DNP), ("sc", "Semicarbazide", "[*]NNC(N)=O")]
    whys = {"oxime": "A C=N carrying N-OH is an oxime.", "hydrazone": "N-NH₂ on the C=N makes it a hydrazone.",
            "2,4-DNP hydrazone": "N-NH-aryl with two nitro groups marks the 2,4-DNP hydrazone.",
            "semicarbazone": "With N-NH-C(O)NH₂ on the C=N, it is a semicarbazone."}
    pairs = []
    for pid, left, nu in rows:
        kind = derivative_kind(condense(S["acetone"], nu))
        label = {"oxime": "Oxime", "hydrazone": "Hydrazone", "2,4-DNP hydrazone": "2,4-DNP hydrazone", "semicarbazone": "Semicarbazone"}.get(kind, kind)
        pairs.append((pid, left + " + propanone", label, whys.get(kind, "unknown"), label))
    match(node, "u7-der-match", "Match each reagent to the derivative it makes from propanone.",
          "Read what hangs off the nitrogen of the new C=N.", pairs,
          "Every derivative is a C=N, because each reagent condenses through an NH₂, and the group left on N gives it its name.",
          prov("Rule C on each pair; product named by SMARTS", CH), NIT)

    subs = {"ket": S["butanone"], "alc": "CCC(C)O", "ester": "CCOC(C)=O"}
    has = {k: len(co_sites(v)) == 1 for k, v in subs.items()}
    pick(node, "u7-der-which", "You add 2,4-DNP to each of these compounds. Find the one that reacts.",
         [("ket", subs["ket"], "butan-2-one", "Butan-2-one",
           "It has a ketone C=O, which condenses with the hydrazine to the hydrazone."),
          ("alc", subs["alc"], "butan-2-ol", "Butan-2-ol",
           "An alcohol has no C=O to condense with."),
          ("ester", subs["ester"], "ethyl acetate", "Ethyl acetate",
           "The OR group stabilises an ester's C=O, so it does not form the hydrazone under test conditions.")],
         [subs[k] for k, v in has.items() if v], "ket",
         "2,4-DNP condenses with aldehydes and ketones. The OR group stabilises an ester's C=O, so ethyl acetate gives no hydrazone. Butan-2-ol has no C=O at all.",
         prov("SMARTS for an aldehyde or ketone C=O on each compound", CH, "esters and acids do not give a DNP test"),
         lead(subs["ket"], "butan-2-one", "three compounds + 2,4-DNP"), concepts=NIT,
         convention="esters and acids do not give a DNP test")


# ---------------------------------------------------------------------------
# u7-hwe
# ---------------------------------------------------------------------------

PHOS = "[*]CC(=O)OCC"


def node_hwe() -> None:
    node = "u7-hwe"
    s = S["phcho"]
    flatp = condense(s, PHOS)
    e = label_ez(flatp, "E")
    z = label_ez(flatp, "Z")
    pick(node, "u7-hwe-meet", "Benzaldehyde and (EtO)₂P(O)CH₂CO₂Et with NaH give mostly one product. Name it.",
         [("e", e, "ethyl (2E)-3-phenylprop-2-enoate", "Ethyl (E)-3-phenylpropenoate",
           "The phosphonate carbanion adds, then the phosphate leaves to form the C=C. With an ester on the carbanion the E alkene dominates."),
          ("z", z, "ethyl (2Z)-3-phenylprop-2-enoate", "Ethyl (Z)-3-phenylpropenoate",
           "Same connectivity, but this is the Z isomer, phenyl on the same side of the C=C as the ester. A stabilised phosphonate gives mostly E, where they sit on opposite sides."),
          ("ald", "CCOC(=O)CC(O)c1ccccc1", "ethyl 3-hydroxy-3-phenylpropanoate", "Ethyl 3-hydroxy-3-phenylpropanoate",
           "This is the addition step without the elimination. The phosphate still has to leave, and it takes the oxygen with it.")],
         [e], "e", "The phosphonate carbanion adds to the C=O, then the phosphate leaves and takes the oxygen with it, which forms the C=C. With an ester stabilising the carbanion, the E alkene is the main product.",
         prov("Rule C; E isomer chosen by RDKit CIP label", CH, "a stabilised HWE gives the E alkene"),
         lead(s, "benzaldehyde", "benzaldehyde + phosphonate, NaH"), level=0, concepts=NUC,
         convention="a stabilised HWE gives the E alkene")

    s = S["chx"]
    p = condense(s, PHOS)
    pick(node, "u7-hwe-ketone", "Cyclohexanone reacts with (EtO)₂P(O)CH₂CO₂Et and NaH. Find the product.",
         [("p", p, "ethyl 2-cyclohexylideneacetate", "Ethyl cyclohexylideneacetate",
           "The ring carbon that held the C=O now holds C=CH-CO₂Et. A symmetric ketone gives no E or Z."),
          ("endo", "CCOC(=O)CC1=CCCCC1", "ethyl 2-(cyclohex-1-en-1-yl)acetate", "C=C inside the ring",
           "The new C=C forms where the C=O was, outside the ring."),
          ("ol", "CCOC(=O)CC1(O)CCCCC1", "ethyl 2-(1-hydroxycyclohexyl)acetate", "The hydroxy ester",
           "The hydroxy ester still has the carbonyl oxygen. In an HWE that oxygen leaves with phosphorus.")],
         [p], "p", "HWE works on ketones too, and because cyclohexanone has two identical groups on its carbon, there is no E or Z to choose.",
         prov("Rule C with the phosphonate carbanion", CH), lead(s, "cyclohexanone", "cyclohexanone + phosphonate"), concepts=NUC)

    left = [S["chx"], "CCOC(=O)[CH-]P(=O)(OCC)OCC"]
    cand = {"phos": "CCOP(=O)([O-])OCC", "tppo": "O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "water": "O"}
    ask(node, "u7-hwe-byproduct", "Name the second product of the phosphonate carbanion and cyclohexanone.",
        [("phos", "Diethyl phosphate anion", "The oxygen ends on phosphorus as (EtO)₂PO₂⁻, a salt that washes out in water."),
         ("tppo", "Ph₃P=O", "Triphenylphosphine oxide is the Wittig byproduct. This reagent carries OEt groups on P where a Wittig ylide carries phenyls."),
         ("water", "Water", "No H is free to leave with the O. It bonds to phosphorus.")],
        {k: k for k in cand}, byproduct(left, [condense(S["chx"], PHOS)], cand), "phos",
        "The carbonyl oxygen ends on phosphorus as a phosphate salt. It washes out in water, which makes it easier to remove than Ph₃P=O.",
        prov("Rule C, then RDKit atom and charge balance over each candidate", CH),
        lead(S["chx"], "cyclohexanone", "cyclohexanone + phosphonate anion"), concepts=NUC)

    s = S["etcho"]
    flatp = condense(s, PHOS)
    e = label_ez(flatp, "E")
    pick(node, "u7-hwe-propanal", "With NaH, (EtO)₂P(O)CH₂CO₂Et turns propanal into one main alkene. Find it.",
         [("e", e, "ethyl (2E)-pent-2-enoate", "Ethyl (E)-pent-2-enoate",
           "Three carbons from propanal plus two from the phosphonate make a five-carbon enoate, E."),
          ("z", label_ez(flatp, "Z"), "ethyl (2Z)-pent-2-enoate", "Ethyl (Z)-pent-2-enoate",
           "The Z isomer is minor with a stabilised phosphonate."),
          ("short", label_ez(condense(S["mecho"], PHOS), "E"), "ethyl (2E)-but-2-enoate", "Ethyl (E)-but-2-enoate",
           "Ethanal would give the but-2-enoate. Propanal keeps its ethyl, so its product is one carbon longer.")],
         [e], "e", "Only the carbanion carbon and its ester stay once the phosphorus part leaves, which means propanal's three carbons plus those two make a five-carbon enoate, and a stabilised phosphonate makes it the E isomer.",
         prov("Rule C; E isomer chosen by RDKit CIP label", CH, "a stabilised HWE gives the E alkene"),
         lead(s, "propanal", "propanal + phosphonate"), level=2, concepts=NUC,
         convention="a stabilised HWE gives the E alkene")

    target = canon(label_ez(condense(S["mecho"], PHOS), "E"))
    alds = {"mecho": S["mecho"], "hcho": S["hcho"], "etcho": S["etcho"]}
    made = {k: flat(condense(v, PHOS)) for k, v in alds.items()}
    pick(node, "u7-hwe-retro", "Work back from ethyl but-2-enoate. Find the aldehyde its HWE started from.",
         [("mecho", S["mecho"], "acetaldehyde", "Ethanal",
           "Cut the C=C in two. The CH₃-CH= half was the aldehyde, which makes it ethanal."),
          ("hcho", S["hcho"], "formaldehyde", "Methanal",
           "Methanal gives ethyl propenoate, which ends in CH₂=."),
          ("etcho", S["etcho"], "propanal", "Propanal",
           "Propanal brings one carbon too many and gives ethyl pent-2-enoate.")],
         [alds[k] for k, v in made.items() if v == flat(target)], "mecho",
         "Cut ethyl but-2-enoate at the C=C. The half carrying the ester came from the phosphonate, and the other half, CH₃-CH=, keeps every group the aldehyde had, which makes the aldehyde ethanal.",
         prov("Rule C run on each aldehyde and compared with the target", CH),
         lead(target, "ethyl (2E)-but-2-enoate", "the target enoate"), concepts=NUC)

    s = S["phcho"]
    p = condense(s, PHOS)
    pm = mol(p)
    dbl = [b for b in pm.GetBonds() if b.GetBondType() == DOUBLE and {b.GetBeginAtom().GetSymbol(), b.GetEndAtom().GetSymbol()} == {"C"}]

    def end_kind(x: Chem.Atom) -> str:
        if any(n.GetIsAromatic() for n in x.GetNeighbors()):
            return "aldehyde carbon"
        if any(n.GetSymbol() == "C" and any(y.GetSymbol() == "O" for y in n.GetNeighbors()) for n in x.GetNeighbors()):
            return "carbanion carbon"
        return "other"
    ends = sorted(end_kind(x) for b in dbl for x in (b.GetBeginAtom(), b.GetEndAtom()))
    ask(node, "u7-hwe-where", "In the HWE of benzaldehyde, say which two carbons the new C=C joins.",
        [("right", "The aldehyde C and the P-CH₂ carbon", "The carbanion carbon, the one between P and the ester, bonds to the aldehyde carbon. Those two become the C=C."),
         ("ester", "The aldehyde C and the ester C=O carbon", "The ester carbon keeps its C=O; nothing happens to it."),
         ("ring", "Two ring carbons", "The new bond has to be outside the ring, because the ring stays aromatic.")],
        {"right": ["aldehyde carbon", "carbanion carbon"], "ester": ["aldehyde carbon", "ester carbon"], "ring": ["ring", "ring"]}, ends, "right",
        "Olefinations join the carbonyl carbon to the carbanion carbon. The carbanion carbon attacks the C=O, which is why those same two atoms become the C=C.",
        prov("Rule C; RDKit reads the neighbours of each end of the new C=C", CH),
        lead(s, "benzaldehyde", "benzaldehyde + phosphonate"), concepts=NUC)


# ---------------------------------------------------------------------------
# u7-bv
# ---------------------------------------------------------------------------

def node_bv() -> None:
    node = "u7-bv"
    s = S["chx"]
    p, _ = bv(s)
    pick(node, "u7-bv-meet", "Work out what mCPBA does to cyclohexanone.",
         [("lac", p, "oxepan-2-one", "Oxepan-2-one",
           "An O slips in beside the carbonyl carbon, so the six-membered ring grows to a seven-membered lactone."),
          ("ep", "C1CCC2OC2C1", "7-oxabicyclo[4.1.0]heptane", "Cyclohexene oxide",
           "mCPBA epoxidises alkenes, but cyclohexanone has no C=C. With a ketone it inserts O instead."),
          ("acid", "O=C(O)CCCCC(=O)O", "hexanedioic acid", "Hexanedioic acid",
           "Cutting the ring open to a diacid takes a much harsher oxidation. Baeyer-Villiger keeps the ring.")],
         [p], "lac", "mCPBA slips one O into the ring beside the carbonyl carbon. Because that O becomes a ring atom, six-membered cyclohexanone turns into a seven-membered lactone, and a Baeyer-Villiger grows any cyclic ketone by one atom the same way.",
         prov("Rule B; both ring bonds give the same product", CH), lead(s, "cyclohexanone", "cyclohexanone + mCPBA"), level=0,
         concepts=RED)

    s = S["cpn"]
    p, _ = bv(s)
    pick(node, "u7-bv-five", "Stir cyclopentanone with mCPBA and work out what forms.",
         [("six", p, "oxan-2-one", "Oxan-2-one",
           "Five ring atoms plus the inserted O make a six-membered lactone."),
          ("five", "O=C1CCCO1", "oxolan-2-one", "Oxolan-2-one",
           "Oxolan-2-one has the same ring size as the ketone, but inserting O always adds one atom."),
          ("open", "OCCCCC(=O)O", "5-hydroxypentanoic acid", "5-Hydroxypentanoic acid",
           "The hydroxy acid is the lactone opened by water. mCPBA only inserts the O. Nothing here hydrolyses the ring.")],
         [p], "six", "Because the inserted O becomes a ring atom, the five ring carbons plus that O make a six-membered lactone.",
         prov("Rule B; ring size read by RDKit", CH), lead(s, "cyclopentanone", "cyclopentanone + mCPBA"), concepts=RED)

    s = S["pent3"]
    p, _ = bv(s)
    pick(node, "u7-bv-sym", "Pentan-3-one and mCPBA react. Choose the compound you isolate.",
         [("p", p, "ethyl propanoate", "Ethyl propanoate",
           "Both groups are ethyl, so whichever moves gives the same ester, CH₃CH₂C(O)OCH₂CH₃."),
          ("acid", "CCC(=O)O", "propanoic acid", "Propanoic acid",
           "The inserted O stays bonded to the migrating ethyl. The whole ester is the product."),
          ("ether", "CCCOCC", "1-ethoxypropane", "1-Ethoxypropane",
           "The C=O stays. The only change is an O added next to it.")],
         [p], "p", "Pentan-3-one has an ethyl on each side of the C=O. Whichever one migrates, the O lands between the C=O and an ethyl. So only one ester is possible, ethyl propanoate.",
         prov("Rule B; both groups give the same product", CH), lead(s, "pentan-3-one", "pentan-3-one + mCPBA"), concepts=RED)

    for id, smi, nm1, txt, other, nm2, txt2, why_r, why_w, cap, acid, nm3, txt3 in [
        ("u7-bv-tbu", S["pinacolone"], "tert-butyl acetate", "tert-Butyl acetate",
         "CC(C)(C)C(=O)OC", "methyl 2,2-dimethylpropanoate", "Methyl 2,2-dimethylpropanoate",
         "The tertiary group migrates far better than methyl, so the O ends on the tert-butyl carbon.",
         "Here methyl would have migrated, and methyl is the worst migrator of all.", "3,3-dimethylbutan-2-one",
         "CC(C)(C)C(=O)O", "2,2-dimethylpropanoic acid", "2,2-Dimethylpropanoic acid"),
        ("u7-bv-ph", S["acph"], "phenyl acetate", "Phenyl acetate",
         "COC(=O)c1ccccc1", "methyl benzoate", "Methyl benzoate",
         "Phenyl migrates in preference to methyl, so the O ends between the C=O and the ring.",
         "Methyl benzoate is what methyl migrating would give, but aryl beats methyl.", "1-phenylethan-1-one",
         "OC(=O)c1ccccc1", "benzoic acid", "Benzoic acid"),
        ("u7-bv-chx", "CC(=O)C1CCCCC1", "cyclohexyl acetate", "Cyclohexyl acetate",
         "COC(=O)C1CCCCC1", "methyl cyclohexanecarboxylate", "Methyl cyclohexanecarboxylate",
         "The secondary cyclohexyl migrates in preference to methyl, so the O ends on the ring carbon.",
         "Methyl migrating would give this, but a secondary group beats methyl.", "1-cyclohexylethan-1-one",
         "OC(=O)C1CCCCC1", "cyclohexanecarboxylic acid", "Cyclohexanecarboxylic acid"),
    ]:
        got = bv(smi)
        shown = "acetophenone" if smi == S["acph"] else cap  # the name other lessons use
        stem = {"u7-bv-tbu": "{} reacts with mCPBA. Find the main product.",
                "u7-bv-ph": "mCPBA turns {} into one main product. Name it.",
                "u7-bv-chx": "With mCPBA, {} gives mostly one product. Identify it."}[id]
        # Written one by one: the three used to share a stamped first sentence.
        expl = {"u7-bv-tbu": "In a Baeyer-Villiger the new O goes next to whichever group migrates better, and the order runs H, 3°, 2° and aryl, 1°, then methyl. Tert-butyl is tertiary and methyl comes last, so the O lands on the tert-butyl carbon.",
                "u7-bv-ph": "Aryl ranks with secondary groups on the migration list (H > 3° > 2° = aryl > 1° > methyl), well above methyl. So phenyl moves, and the O ends up between the C=O and the ring.",
                "u7-bv-chx": "The ring carbon bonded to the C=O is secondary, and methyl is the poorest migrator of all (H > 3° > 2° = aryl > 1° > methyl). The ring carbon moves, which puts the O on it."}[id]
        kwhy = {"u7-bv-tbu": "Losing the methyl carbon is what a haloform reaction does. mCPBA keeps every carbon while inserting one O.",
                "u7-bv-ph": "Benzoic acid is one carbon short. A Baeyer-Villiger never cuts a carbon off; it only slips one O into the molecule.",
                "u7-bv-chx": "Count the carbons. The acid has lost the methyl, yet mCPBA keeps every carbon in place, inserting a single O."}[id]
        pick(node, id, stem.format(nm_cap(shown) if stem.startswith("{}") else shown),
             [("r", got[0] if got else smi, nm1, txt, why_r),
              ("w", other, nm2, txt2, why_w),
              ("k", acid, nm3, txt3, kwhy)],
             [got[0]] if got else None, "r",
             expl,
             prov(f"Rule B: the {got[1] if got else '?'} group moves", CH, "migratory aptitude H > 3 > 2 = aryl > 1 > methyl"),
             lead(smi, cap, f"{cap} + mCPBA"), level=2, concepts=RED,
             convention="migratory aptitude H > 3 > 2 = aryl > 1 > methyl")


def nm_cap(name: str) -> str:
    """Sentence case for a name that may open with locants: 3,3-dimethyl... -> 3,3-Dimethyl..."""
    i = next((k for k, ch in enumerate(name) if ch.isalpha()), 0)
    return name[:i] + name[i].upper() + name[i + 1:]


# ---------------------------------------------------------------------------
# u7-ald-to-acid
# ---------------------------------------------------------------------------

def node_ald_to_acid() -> None:
    node = "u7-ald-to-acid"
    s = "CCCC=O"
    p = oxidise_ald(s)
    pick(node, "u7-ox-meet", "Jones reagent (CrO₃, H₂SO₄, water) oxidises butanal. Identify the product.",
         [("acid", p[0], "butanoic acid", "Butanoic acid",
           "The aldehyde C-H becomes C-OH. That is one more bond to oxygen, which makes a carboxylic acid."),
          ("alc", "CCCCO", "butan-1-ol", "Butan-1-ol",
           "Butan-1-ol would need a reduction, and Jones reagent is an oxidant."),
          ("ester", "CCCC(=O)OCCCC", "butyl butanoate", "Butyl butanoate",
           "An ester needs an alcohol partner. Jones in water stops at the acid.")],
         p, "acid", "Aldehydes oxidise easily to carboxylic acids because the carbonyl carbon still carries a C-H, which becomes C-OH, one more bond to oxygen.",
         prov("Rule O: O inserted into the aldehyde C-H", CH), lead(s, "butanal", "butanal + Jones reagent"), level=0,
         concepts=RED)

    subs = {"ald": S["phcho"], "ket": S["acph"], "alc": "OCc1ccccc1"}
    pos = {k: bool(co_sites(v)) and bool(oxidise_ald(v)) for k, v in subs.items()}
    pick(node, "u7-ox-tollens", "Tollens reagent oxidises one of these and leaves the others alone. Spot which.",
         [("ald", subs["ald"], "benzaldehyde", "Benzaldehyde",
           "Its aldehyde C-H turns into C-OH, giving the acid, while Ag⁺ goes down to silver."),
          ("ket", subs["ket"], "1-phenylethan-1-one", "Acetophenone",
           "A ketone has no H on its carbonyl carbon, so mild Tollens cannot oxidise it."),
          ("alc", subs["alc"], "phenylmethanol", "Phenylmethanol",
           "Only aldehydes react, because Tollens is too mild to oxidise an alcohol.")],
         [subs[k] for k, v in pos.items() if v], "ald",
         "Tollens reagent is mild. It can turn an aldehyde's C-H into C-OH, but it cannot touch a ketone, which has no H on its carbonyl carbon, or an alcohol, which needs a stronger oxidant.",
         prov("SMARTS finds an aldehyde C-H; rule O", CH, "Tollens oxidises aldehydes only"),
         lead(subs["ald"], "benzaldehyde", "three compounds + Tollens"), concepts=RED,
         convention="Tollens oxidises aldehydes only")

    s = S["acph"]
    got = no_rxn(s, oxidise_ald(s))
    pick(node, "u7-ox-ketone", "You try Tollens reagent on acetophenone. Say what happens.",
         [("none", s, "1-phenylethan-1-one", "No reaction",
           "The carbonyl carbon holds two carbon groups and no H. There is no C-H to turn into C-OH."),
          ("acid", "OC(=O)c1ccccc1", "benzoic acid", "Benzoic acid",
           "Benzoic acid would mean breaking a C-C bond, which Tollens cannot do."),
          ("ester", "CC(=O)Oc1ccccc1", "phenyl acetate", "Phenyl acetate",
           "Phenyl acetate is the Baeyer-Villiger product, and that takes a peracid.")],
         got, "none", "Tollens needs an aldehyde C-H to turn into C-OH. Acetophenone's carbonyl carbon holds two carbon groups and no H, so there is nothing there to oxidise.",
         prov("Rule O: no C-H on the carbonyl carbon", CH), lead(s, "1-phenylethan-1-one", "acetophenone + Tollens"),
         concepts=RED)

    s = "O=CC1CCCCC1"
    p = oxidise_ald(s)
    pick(node, "u7-ox-ring", "Jones reagent oxidises cyclohexanecarbaldehyde. Pick out the product.",
         [("acid", p[0], "cyclohexanecarboxylic acid", "Cyclohexanecarboxylic acid",
           "The CHO becomes COOH. The ring is left as it was."),
          ("ket", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "Cyclohexanone is one carbon short. This oxidation keeps every carbon, the CHO carbon included."),
          ("alc", "OCC1CCCCC1", "cyclohexylmethanol", "Cyclohexylmethanol",
           "A reduction with NaBH₄ would give this alcohol. Jones reagent oxidises.")],
         p, "acid", "Jones reagent oxidises only the aldehyde C-H, turning it into C-OH. The ring and every carbon stay where they were, so the CHO becomes COOH and nothing else changes.",
         prov("Rule O", CH), lead(s, "cyclohexanecarbaldehyde", "cyclohexanecarbaldehyde + Jones"), concepts=RED)

    s = S["phcho"]
    p = oxidise_ald(s, charge=-1)
    pick(node, "u7-ox-tollens-product", "Benzaldehyde reacts with Tollens reagent (Ag⁺, NH₃, water). Name the product.",
         [("ate", p[0], "benzoate", "Benzoate",
           "Tollens oxidises the aldehyde. In basic ammonia solution, the acid exists as its carboxylate."),
          ("alc", "OCc1ccccc1", "phenylmethanol", "Phenylmethanol",
           "Silver gets reduced here, which means the organic partner must be oxidised."),
          ("acid", "OC(=O)c1ccccc1", "benzoic acid", "Benzoic acid",
           "The oxidation is right but the form is wrong. In the basic ammonia solution the acid loses its proton; benzoic acid only appears after acid workup.")],
         p, "ate", "Tollens runs in basic ammonia, so the acid it makes sits there as the carboxylate until an acid workup gives the acid itself.",
         prov("Rule O, then the acid drawn as its anion in basic solution", CH),
         lead(s, "benzaldehyde", "benzaldehyde + Tollens"), level=2, concepts=RED)

    cards = [
        ("co2", "Carbon dioxide", "O=C=O", "carbon dioxide", "Four bonds to O, as oxidised as carbon gets."),
        ("acid", "Methanoic acid", "O=CO", "formic acid", "Three bonds to O, one H."),
        ("ald", "Methanal", "C=O", "formaldehyde", "Two bonds to O with two H."),
        ("alc", "Methanol", "CO", "methanol", "Only one bond to O, three H, which puts it at the bottom here."),
    ]
    ladder(node, "u7-ox-ladder", cards, lambda s: -head_ox(s),
           "Rank one-carbon compounds by oxidation level, most oxidised first.",
           "Count bonds to O minus bonds to H on the carbon.",
           "oxidation_level", ("Most oxidised", "Least oxidised"),
           "Rank four one-carbon compounds (carbon dioxide, methanoic acid, methanal, methanol) by oxidation level, most oxidised first.",
           ("CO₂, acid, aldehyde, alcohol, because the bonds to O fall from four to one down that list.", "Each step up swaps a C-H for another bond to O, so the carbon gets more oxidised.",
            "Count bonds to oxygen on the one carbon. It has four bonds in all, so every bond to O is one fewer bond to H."),
           [("reversed", ["alc", "ald", "acid", "co2"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "More bonds to O means more oxidised.", "Put carbon dioxide first.")),
            ("ald-acid", ["co2", "ald", "acid", "alc"], "ordering_one_adjacent_pair_swapped",
             ("Aldehyde above acid.", "The acid has one more bond to O.", "Compare methanal with methanoic acid."))],
           "Going from aldehyde to acid swaps the C-H on the carbon for C-OH, which adds one more bond to oxygen. That is one rung up the ladder.",
           prov("carbon oxidation state computed per card", CH), RED, "oxidation_and_reduction_ladder")


# ---------------------------------------------------------------------------
# u7-cannizzaro
# ---------------------------------------------------------------------------

def node_cannizzaro() -> None:
    node = "u7-cannizzaro"
    alds = {"phcho": S["phcho"], "mecho": S["mecho"], "etcho": S["etcho"]}
    pick(node, "u7-can-meet", "Find the aldehyde that does a Cannizzaro reaction in concentrated NaOH.",
         [("phcho", S["phcho"], "benzaldehyde", "Benzaldehyde",
           "Its carbonyl carbon sits on a ring carbon with no H, so no enolate can form. Hydroxide adds to the C=O instead."),
          ("mecho", S["mecho"], "acetaldehyde", "Ethanal",
           "Its methyl carries three alpha H. Once base removes one, an aldol follows instead."),
          ("etcho", S["etcho"], "propanal", "Propanal",
           "The CH₂ next to the C=O carries alpha H, so base makes the enolate. Aldol chemistry wins from there.")],
         [alds[k] for k, v in alds.items() if alpha_h(v) == 0], "phcho",
         "Cannizzaro needs an aldehyde with no alpha H, because without one no enolate can form and hydroxide adds to the C=O instead.",
         prov("RDKit counts H on sp3 alpha carbons", CH), lead(S["phcho"], "benzaldehyde", "three aldehydes + conc. NaOH"),
         level=0, concepts=RED)

    s = S["phcho"]
    got = cannizzaro(s)
    ask(node, "u7-can-pair", "Benzaldehyde left in concentrated NaOH gives a pair of products. Pick them.",
        [("both", "Phenylmethanol and benzoate", "One aldehyde goes down to the alcohol while the other goes up to the carboxylate."),
         ("alc", "Two phenylmethanol", "Something must be oxidised for one aldehyde to be reduced. Hydride comes from the other aldehyde."),
         ("acid", "Two benzoate", "Two benzoates would need an outside oxidant, and none is present.")],
        {"both": sorted([canon("OCc1ccccc1"), canon("[O-]C(=O)c1ccccc1")]), "alc": [canon("OCc1ccccc1")] * 2,
         "acid": [canon("[O-]C(=O)c1ccccc1")] * 2}, [canon(x) for x in got], "both",
        "Cannizzaro is a disproportionation. One aldehyde goes up in oxidation level while the other goes down. So the products always come as a pair, one carboxylate with one alcohol.",
        prov("Rule O for Cannizzaro", CH), lead(s, "benzaldehyde", "benzaldehyde + conc. NaOH"), concepts=RED,
        tiles={"both": oc.together(named("OCc1ccccc1", "phenylmethanol"), named("[O-]C(=O)c1ccccc1", "benzoate")),
               "alc": oc.together(named("OCc1ccccc1", "phenylmethanol"), named("OCc1ccccc1", "phenylmethanol")),
               "acid": oc.together(named("[O-]C(=O)c1ccccc1", "benzoate"), named("[O-]C(=O)c1ccccc1", "benzoate"))})

    s = S["pivald"]
    got = cannizzaro(s)
    ox = [g for g in got if "-" in g]
    pick(node, "u7-can-piv", "2,2-Dimethylpropanal goes into concentrated NaOH. Find the oxidised product.",
         [("ate", ox[0] if ox else s, "2,2-dimethylpropanoate", "2,2-Dimethylpropanoate",
           "The alpha carbon is quaternary, so no enolate forms. Half the aldehyde becomes this carboxylate."),
          ("alc", "CC(C)(C)CO", "2,2-dimethylpropan-1-ol", "2,2-Dimethylpropan-1-ol",
           "The alcohol is the reduced half. The question asks for the oxidised one."),
          ("aldol", "CC(C)(C)C(O)C(C)(C)C=O", "3-hydroxy-2,2,4,4-tetramethylpentanal", "An aldol",
           "An aldol needs an alpha H to make the enolate. This aldehyde has none.")],
         ox, "ate", "With three methyls and no H on the alpha carbon, no enolate can form, so hydroxide adds to the C=O instead, the Cannizzaro takes over, and half the aldehyde ends as the carboxylate.",
         prov("Rule O for Cannizzaro", CH), lead(s, "2,2-dimethylpropanal", "2,2-dimethylpropanal + NaOH"), concepts=RED)

    ask(node, "u7-can-crossed", "Benzaldehyde and excess methanal sit in concentrated NaOH. Say what benzaldehyde becomes.",
        [("alc", "Phenylmethanol", "Methanal is the more reactive aldehyde, so hydroxide adds to it first. Methanal then delivers the hydride, which benzaldehyde takes to become the alcohol."),
         ("ate", "Benzoate", "Benzoate is what forms when benzaldehyde reacts with itself, but with methanal present it is methanal that gets oxidised."),
         ("same", "Unchanged benzaldehyde", "It does react, because it is the hydride acceptor here.")],
        {"alc": "reduced", "ate": "oxidised", "same": "none"},
        "reduced" if reactivity(S["hcho"]) > reactivity(S["phcho"]) else "oxidised", "alc",
        "In a crossed Cannizzaro, methanal ends up as formate. It is the more reactive aldehyde, so hydroxide adds to it first. Methanal then hands its hydride to benzaldehyde, which becomes phenylmethanol.",
        prov("reactivity counted from carbons on each C=O", CH, "the more reactive aldehyde is the one oxidised"),
        lead(S["phcho"], "benzaldehyde", "benzaldehyde + methanal, NaOH"), level=2, concepts=RED,
        convention="the more reactive aldehyde is the one oxidised")

    s = S["phcho"]
    c, _ = the_co(s)
    start = c_ox_state(s, c)
    got = cannizzaro(s)
    deltas = [c_ox_state(g, [a.GetIdx() for a in mol(g).GetAtoms() if a.GetSymbol() == "C" and any(n.GetSymbol() == "O" for n in a.GetNeighbors())][0]) - start for g in got]
    states = sorted((d > 0) - (d < 0) for d in deltas)
    ask(node, "u7-can-redox", "Track the two carbonyl carbons through the Cannizzaro of benzaldehyde.",
        [("split", "One oxidised, one reduced", "The alcohol carbon drops one oxidation level while the carboxylate carbon rises one."),
         ("down", "Both reduced", "With no outside reductant present, one aldehyde has to be the reductant for the other."),
         ("none", "Neither changes", "The alcohol carbon has gained an H, the carboxylate carbon an O, so both have changed level.")],
        {"split": [-1, 1], "down": [-1, -1], "none": [0, 0]}, states, "split",
        "In a disproportionation the same starting level goes both ways, because one aldehyde hands a hydride to the other. The alcohol carbon drops one oxidation level and the carboxylate carbon rises one.",
        prov("RDKit carbon oxidation states before and after", CH), lead(s, "benzaldehyde", "benzaldehyde, Cannizzaro"),
        level=2, concepts=RED)

    alds = {"fur": "O=Cc1ccco1", "but": "CCCC=O", "chx": "O=CC1CCCCC1"}
    pick(node, "u7-can-furfural", "Spot the one aldehyde here that can do a Cannizzaro reaction.",
         [("fur", alds["fur"], "furan-2-carbaldehyde", "Furan-2-carbaldehyde",
           "Its CHO sits on an aromatic ring carbon with no H, so no enolate is possible."),
          ("but", alds["but"], "butanal", "Butanal",
           "C2 has two alpha H, which base removes to give the aldol instead."),
          ("chx", alds["chx"], "cyclohexanecarbaldehyde", "Cyclohexanecarbaldehyde",
           "The ring CH next to the CHO has one alpha H, enough for an enolate.")],
         [alds[k] for k, v in alds.items() if alpha_h(v) == 0], "fur",
         "A Cannizzaro needs an aldehyde with no alpha H, since an alpha H lets base make an enolate instead. Furan-2-carbaldehyde's CHO sits on an aromatic carbon with no H; butanal and cyclohexanecarbaldehyde each have one.",
         prov("RDKit counts H on sp3 alpha carbons", CH), lead(alds["chx"], "cyclohexanecarbaldehyde", "three aldehydes"),
         concepts=RED)


# ---------------------------------------------------------------------------
# u7-mpv
# ---------------------------------------------------------------------------

def node_mpv() -> None:
    node = "u7-mpv"
    s = S["chx"]
    p = reduce_co(s)
    pick(node, "u7-mpv-meet", "Cyclohexanone sits in propan-2-ol with Al(OiPr)₃. Name the compound that comes out.",
         [("ol", p, "cyclohexanol", "Cyclohexanol",
           "A hydride moves from the isopropoxide's C-H to the ketone carbon, which reduces the ketone."),
          ("ether", "CC(C)OC1CCCCC1", "(propan-2-yloxy)cyclohexane", "Isopropyl cyclohexyl ether",
           "No C-O bond forms between the two partners, since only a hydride moves across."),
          ("ipr", "CC(C)C1(O)CCCCC1", "1-(propan-2-yl)cyclohexan-1-ol", "Isopropyl added",
           "No C-C bond forms, because the isopropoxide gives a hydride from its C-H and keeps its carbon chain.")],
         [p], "ol", "In an MPV reduction, propan-2-ol is the hydride source. Its isopropoxide passes the H on its carbon to the ketone carbon, which reduces the ketone.",
         prov("Rule R", CH), lead(s, "cyclohexanone", "cyclohexanone + Al(OiPr)₃"), level=0, concepts=RED)

    left = [S["chx"], "CC(C)O"]
    cand = {"acetone": "CC(C)=O", "h2": "[H][H]", "water": "O"}
    ask(node, "u7-mpv-byproduct", "Propan-2-ol reduces cyclohexanone (MPV). Pick what the propan-2-ol becomes.",
        [("acetone", "Propanone", "Propan-2-ol gives up the H on its carbon, becoming the ketone. Distilling propanone out drives the reaction."),
         ("h2", "Hydrogen gas", "No H₂ is set free. The hydride goes straight from propan-2-ol's carbon to the ketone carbon."),
         ("water", "Water", "No oxygen leaves, because both partners keep theirs.")],
        {k: k for k in cand}, byproduct(left, [reduce_co(S["chx"])], cand), "acetone",
        "One hydride moves from propan-2-ol to cyclohexanone, which reduces the ketone to cyclohexanol. Propan-2-ol has given up the H on its carbon, so it becomes propanone.",
        prov("Rule R, then RDKit atom balance over each candidate", CH),
        lead(S["chx"], "cyclohexanone", "cyclohexanone + propan-2-ol"), concepts=RED,
        tiles={"acetone": named(cand["acetone"], "propanone"), "h2": oc.small("h2"), "water": oc.small("water")})

    s = "OC1CCCCC1"
    pick(node, "u7-mpv-oppenauer", "Cyclohexanol reacts with Al(OtBu)₃ and excess propanone (Oppenauer). Find the product.",
         [("ket", S["chx"], "cyclohexanone", "Cyclohexanone",
           "This is MPV run backwards. The alcohol gives its C-H hydride to the excess propanone, becoming the ketone itself."),
          # Two near misses replace a dehydration product and "No reaction" (audit 23 Oct, 2b).
          ("hemi", "CC(C)(O)OC1CCCCC1", "2-(cyclohexyloxy)propan-2-ol", "Hemiketal",
           "The alcohol can add to propanone's C=O, but that hemiketal is a reversible dead end. The aluminium passes a hydride instead, turning the alcohol carbon into C=O."),
          ("diacid", "OC(=O)CCCCC(=O)O", "hexanedioic acid", "Hexanedioic acid",
           "Hexanedioic acid needs a ring C-C bond broken. Oppenauer only moves a hydride, so it stops at the ketone.")],
         [the_reverse("OC1CCCCC1")], "ket", "Oppenauer is MPV run backwards. The alcohol hands its C-H hydride to propanone and becomes the ketone. It runs this way because the excess of propanone pushes the equilibrium.",
         prov("Rule R reversed", CH, "excess propanone drives the equilibrium"), lead(s, "cyclohexanol", "cyclohexanol + propanone, Al(OtBu)₃"),
         concepts=RED, convention="excess propanone drives the equilibrium")

    s = "O=C/C=C/c1ccccc1"
    p = reduce_co(s)
    pick(node, "u7-mpv-enal", "Al(OiPr)₃ in propan-2-ol reduces (E)-3-phenylprop-2-enal. Decide what survives.",
         [("ol", p, "(2E)-3-phenylprop-2-en-1-ol", "(E)-3-Phenylprop-2-en-1-ol",
           "The C=C survives because the hydride goes only to the C=O carbon, through the aluminium complex."),
          ("sat", "O=CCCc1ccccc1", "3-phenylpropanal", "3-Phenylpropanal",
           "3-Phenylpropanal has the C=C reduced and the C=O kept, the opposite selectivity."),
          ("both", "OCCCc1ccccc1", "3-phenylpropan-1-ol", "3-Phenylpropan-1-ol",
           "MPV delivers hydride only to the C=O carbon, through the aluminium complex. The conjugated C=C stays, so this fully reduced alcohol cannot form.")],
         [p], "ol", "The aluminium complex delivers the hydride to the carbonyl carbon and nowhere else, which is why the C=O becomes CH₂OH while the conjugated C=C comes through intact.",
         prov("Rule R on the C=O only", CH, "MPV leaves C=C alone"), lead(s, "(2E)-3-phenylprop-2-enal", "cinnamaldehyde + Al(OiPr)₃"),
         level=2, concepts=RED, convention="MPV leaves C=C alone")

    s = S["acph"]
    p = reduce_co(s)
    pick(node, "u7-mpv-acph", "Al(OiPr)₃ in propan-2-ol acts on acetophenone. Choose the outcome.",
         [("ol", p, "1-phenylethan-1-ol", "1-Phenylethanol",
           "The ketone carbon takes a hydride; after workup, the oxygen takes an H."),
          ("ane", "CCc1ccccc1", "ethylbenzene", "Ethylbenzene",
           "MPV stops at the alcohol. Removing the O takes Clemmensen or Wolff-Kishner."),
          ("ipr", "CC(C)C(C)(O)c1ccccc1", "3-methyl-2-phenylbutan-2-ol", "Isopropyl added",
           "No C-C bond forms. The isopropoxide hands over a hydride and keeps its carbon chain.")],
         [p], "ol", "Acetophenone is a ketone like cyclohexanone, so the isopropoxide hands it a hydride from its C-H in the same way. After workup the oxygen carries an H, giving 1-phenylethanol.",
         prov("Rule R", CH), lead(s, "1-phenylethan-1-one", "acetophenone + Al(OiPr)₃"), concepts=RED)

    def kinds(smis: list[str]) -> list[str]:
        out = []
        for x in smis:
            m = mol(x)
            out.append("ketone" if m.HasSubstructMatch(KETO) else "alcohol" if m.HasSubstructMatch(Chem.MolFromSmarts("[CX4][OX2H]")) else "other")
        return sorted(out)
    left = kinds([S["chx"], "CC(C)O"])
    right = kinds([reduce_co(S["chx"]), "CC(C)=O"])
    ask(node, "u7-mpv-why", "MPV runs easily in both directions. Choose the reason.",
        [("same", "Each side is one ketone and one alcohol", "Swapping a hydride between two ketone and alcohol pairs changes little energy, so the equilibrium is set by concentrations."),
         ("gas", "A gas is lost on one side", "Nothing leaves as a gas; both directions run in solution."),
         ("water", "Water forms, then gets removed", "No water forms, because neither partner loses an oxygen.")],
        {"same": True, "gas": False, "water": None}, left == right, "same",
        "MPV and Oppenauer are one equilibrium. Swapping a hydride between two ketone and alcohol pairs changes little energy, so whichever ketone or alcohol is in excess decides the direction.",
        prov("Rule R; RDKit classifies each species as ketone or alcohol on both sides", CH),
        lead(S["chx"], "cyclohexanone", "MPV equilibrium"), level=2, concepts=RED)


def the_reverse(alcohol: str) -> str:
    """Oppenauer: CH-OH back to C=O (the reverse of rule R)."""
    c, o = match_one(alcohol, "[CX4;H1][OX2H]")
    rw = Chem.RWMol(mol(alcohol))
    rw.GetBondBetweenAtoms(c, o).SetBondType(DOUBLE)
    return one(rw)


# ---------------------------------------------------------------------------
# "Draw it" items (beats/draw), in Units 1 to 4's shape (added 30 Nov)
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
    One "Draw it" entry. `answer` is the SMILES the model derived, graded on
    the standard InChI RDKit writes here, stereo off. misses: (id, SMILES,
    name, coach line), each a structure a student is likely to draw instead;
    every name is read back by OPSIN like any other.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u7-"):
        fail(f"{id}: ids start u7-")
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
# u7-naming (NEW, 30 Nov): name to structure, the owner's option 1 of 30 Nov
# ---------------------------------------------------------------------------

NAMING = ("iupac_nomenclature",)
NAME_SEC = "ch. 19, section 19.1"


def node_naming() -> None:
    """
    Six items, every one name to structure (the direction the Act 2 exam asks,
    outline D9 and form F5). Every key is the option whose drawing equals the
    structure OPSIN reads from the name in the prompt, and every tile's own
    name is read back by OPSIN too, so name and drawing cannot disagree.
    """
    node = "u7-naming"
    pv = prov("name to structure; each key is the option equal to OPSIN's reading of the asked name, canonicalised by RDKit", NAME_SEC)

    def parent(chain: str, name: str) -> dict:
        return structure(chain, name, f"{name}, the parent chain")

    al = {"al": ("CCCCC=O", "pentanal"), "one": ("CCCC(C)=O", "pentan-2-one"), "ol": ("CCCCCO", "pentan-1-ol")}
    pick(node, "u7-nm-al", "Pick pentanal.",
         [("al", *al["al"], "C=O at the end of a five-carbon chain",
           "The -al ending means an aldehyde: a C=O at the very end of the chain, with an H on that carbon. Pentan says five carbons."),
          ("one", *al["one"], "C=O on the second carbon",
           "A C=O inside the chain, with carbon on both sides, is a ketone. Ketones end in -one, so this is pentan-2-one."),
          ("ol", *al["ol"], "OH at the end of the chain",
           "An OH on the chain end is an alcohol, which ends in -ol. Pentanal keeps the C=O.")],
         [opsin_smiles("pentanal")], "al",
         "Read the ending first. The -al ending means an aldehyde, so the C=O sits at the end of the chain, and pentan- says the chain has five carbons.",
         pv, parent("CCCCC", "pentane"), level=0, concepts=NAMING,
         brief="Read the ending first. It names the group.")

    one_ = {"two": ("CCCC(C)=O", "pentan-2-one"), "three": ("CCC(=O)CC", "pentan-3-one"), "al": ("CCCCC=O", "pentanal")}
    pick(node, "u7-nm-one", "Pick pentan-2-one.",
         [("two", *one_["two"], "C=O on C2 of five carbons",
           "The -one ending means a ketone, and the 2 puts its C=O on the second carbon from the nearer end."),
          ("three", *one_["three"], "C=O on the middle carbon",
           "Here the C=O is on C3, the middle of the chain, whichever end you count from. That is pentan-3-one."),
          ("al", *one_["al"], "C=O at the chain end",
           "A C=O at the chain end with an H on it is an aldehyde, named -al. A ketone's C=O always has carbon on both sides.")],
         [opsin_smiles("pentan-2-one")], "two",
         "The -one ending means a ketone, a C=O with carbon on both sides. The 2 is its place: count from the nearer chain end and put the C=O on the second carbon.",
         pv, parent("CCCCC", "pentane"), concepts=NAMING)

    ald = mol(opsin_smiles("pentanal"))
    c_ald, _ = the_co(Chem.MolToSmiles(ald))
    ket = opsin_smiles("pentan-2-one")
    c_ket, _ = the_co(ket)
    where = "end" if cdeg(ald, c_ald) == 1 and cdeg(mol(ket), c_ket) == 2 else "inside"
    ask(node, "u7-nm-why-number", "Pentanal has no number, but pentan-2-one has a 2. Choose why.",
        [("end", "An aldehyde's C=O carbon is always C1",
          "An aldehyde's C=O carbon carries an H, so it can only sit at the end of a chain. It is always C1, and a number would say nothing new."),
         ("any", "The aldehyde may sit anywhere, so it is skipped",
          "An aldehyde cannot sit anywhere. Its C=O carbon has an H and one carbon neighbour, which puts it at a chain end every time."),
         ("short", "Only ketones may carry a number",
          "Any group that can move along the chain gets a number. A ketone can sit on C2 or C3, so it needs one; an aldehyde cannot move.")],
        {"end": "end", "any": "anywhere", "short": "ketone only"}, where, "end",
        "An aldehyde's C=O carbon has an H and only one carbon neighbour, so it is always the chain end, C1, and needs no number. A ketone's C=O carbon has carbon on both sides and can sit at C2 or C3, so its number is written.",
        prov("RDKit counts carbon neighbours of each C=O carbon: one for pentanal, two for pentan-2-one", NAME_SEC),
        pair(named("CCCCC=O", "pentanal"), named("CCCC(C)=O", "pentan-2-one")), concepts=NAMING)

    br = {"key": ("CC(=O)CC(C)C", "4-methylpentan-2-one"), "near": ("CCC(C)C(C)=O", "3-methylpentan-2-one"),
          "al": ("CC(C)CCC=O", "4-methylpentanal")}
    pick(node, "u7-nm-branch", "Pick 4-methylpentan-2-one.",
         [("key", *br["key"], "C=O on C2, methyl on C4",
           "Number from the end nearer the C=O, so it takes C2. Two carbons further on, C4 carries the methyl."),
          ("near", *br["near"], "C=O on C2, methyl on C3",
           "The methyl here sits on C3, right beside the C=O carbon. The name puts it on C4, one carbon further along."),
          ("al", *br["al"], "C=O at the chain end, methyl on C4",
           "This C=O is at the chain end, an aldehyde. The -2-one ending asks for a ketone on C2.")],
         [opsin_smiles("4-methylpentan-2-one")], "key",
         "The group in the ending sets the numbering, so count from the end that gives the C=O the lowest number, C2. The methyl then takes what is left, C4.",
         pv, parent("CCCCC", "pentane"), level=1, concepts=NAMING,
         brief="The C=O gets the lowest number first. The methyl takes what is left.")

    oxo = {"key": ("CC(=O)CCCC=O", "5-oxohexanal"), "wrong": ("CCCCC(=O)C=O", "2-oxohexanal"),
           "short": ("CC(=O)CCC=O", "4-oxopentanal")}
    pick(node, "u7-nm-oxo", "Pick 5-oxohexanal.",
         [("key", *oxo["key"], "CHO at C1, ketone C=O at C5",
           "The aldehyde takes the ending, so its carbon is C1. Count six carbons and put the ketone's C=O on C5."),
          ("wrong", *oxo["wrong"], "CHO at C1, ketone C=O at C2",
           "This puts the ketone right beside the aldehyde, which is counting 5 from the far end. The aldehyde carbon is always C1, so start there."),
          ("short", *oxo["short"], "Five carbons, ketone at C4",
           "This chain has five carbons, which is pentanal. Hexanal asks for six.")],
         [opsin_smiles("5-oxohexanal")], "key",
         "Only one group gets the ending. The aldehyde outranks the ketone, so the name ends in -al, the aldehyde carbon is C1, and the ketone is written oxo in front with its number, 5.",
         pv, parent("CCCCCC", "hexane"), level=2, concepts=NAMING,
         brief="Oxo is a ketone C=O that lost the ending to a higher group.")

    target = opsin_smiles("2-methylpentan-3-one")
    draw(node, "u7-nm-draw", "Draw 2-methylpentan-3-one.",
         "Find the C=O first, then place the methyl.",
         parent("CCCCC", "pentane"), target, "2-methylpentan-3-one",
         "Five carbons in the chain, the ketone C=O on C3 in the middle, and a methyl on C2, the carbon beside it.",
         "Count five chain carbons, put the C=O on the third, then the methyl on the second.",
         "Pentan- is five carbons, -3-one puts the ketone C=O on C3, and 2-methyl hangs a methyl on C2. The C=O sits in the middle, so either end gives it 3, and the methyl then takes 2.",
         prov("the answer is OPSIN's reading of the name, canonicalised by RDKit; each miss is named and read back the same way", NAME_SEC),
         [("al", "CCCC(C)C=O", "2-methylpentanal", "That C=O is at the chain end, an aldehyde. The -one ending asks for a ketone, inside the chain."),
          ("chain", "CCCC(=O)CC", "hexan-3-one", "That is a straight six-carbon chain. The methyl is a branch off a five-carbon chain, not part of it.")],
         concepts=NAMING)


# ---------------------------------------------------------------------------
# u7-faces (NEW, 30 Nov): Re and Si, read back from 3-D
# ---------------------------------------------------------------------------

from rdkit.Geometry import Point3D  # noqa: E402

FACE_SEC = "ch. 19, section 19.7"
FACES = ("prochirality_re_si",)


def flat_drawing(smi: str) -> Chem.Mol:
    """The molecule with the 2-D coordinates figure() draws it with (same calls, same order)."""
    base = Chem.Mol(mol(smi))
    Chem.Kekulize(base, clearAromaticFlags=True)
    rdDepictor.Compute2DCoords(base)
    return base


def face_attack(smi: str, nu: str, front: bool) -> tuple[str, str, bool]:
    """
    THE FACE PROBE. Lay the ketone flat as figure() draws it (the page is the
    plane, +z points at the reader), bond the nucleophile to the carbonyl carbon
    from the front (+z) or the back, read the stereocentre back from those 3-D
    positions with AssignStereochemistryFrom3D, and label it with the new CIP
    labeler. nu is "H" or a carbon SMILES written attaching atom first ("CC").
    Returns (isomeric product SMILES, its R/S label, whether the new group
    ranks lowest of the four).
    """
    base = flat_drawing(smi)
    c, o = the_co(smi)
    conf = base.GetConformer()
    rw = Chem.RWMol(base)
    rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    start = rw.GetNumAtoms()
    if nu == "H":
        rw.AddAtom(Chem.Atom(1))
        rw.AddBond(c, start, SINGLE)
    else:
        piece = mol(nu)
        for a in piece.GetAtoms():
            rw.AddAtom(Chem.Atom(a.GetAtomicNum()))
        for b in piece.GetBonds():
            rw.AddBond(start + b.GetBeginAtomIdx(), start + b.GetEndAtomIdx(), b.GetBondType())
        rw.AddBond(c, start, SINGLE)
    m = rw.GetMol()
    for a in m.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    z = 1.0 if front else -1.0
    xyz = Chem.Conformer(m.GetNumAtoms())
    for i in range(base.GetNumAtoms()):
        p = conf.GetAtomPosition(i)
        xyz.SetAtomPosition(i, Point3D(p.x, p.y, 0.0))
    # the old three groups fold away from the newcomer, so the centre is tetrahedral
    for n in base.GetAtomWithIdx(c).GetNeighbors():
        p = conf.GetAtomPosition(n.GetIdx())
        xyz.SetAtomPosition(n.GetIdx(), Point3D(p.x, p.y, -0.35 * z))
    cp = conf.GetAtomPosition(c)
    for k in range(m.GetNumAtoms() - start):
        xyz.SetAtomPosition(start + k, Point3D(cp.x + 0.4 * k, cp.y + 0.4 * k, z * (1.1 + 0.9 * k)))
    m.RemoveAllConformers()
    m.AddConformer(xyz, assignId=True)
    Chem.AssignStereochemistryFrom3D(m)
    rdCIPLabeler.AssignCIPLabels(m)
    label = m.GetAtomWithIdx(c).GetProp("_CIPCode") if m.GetAtomWithIdx(c).HasProp("_CIPCode") else "none"
    # which of the four groups ranks lowest: the legacy CIP ranks, on the same molecule
    ranked = Chem.Mol(m)
    legacy_ranks(ranked)
    nbrs = [n.GetIdx() for n in ranked.GetAtomWithIdx(c).GetNeighbors()]
    low = min(nbrs, key=lambda i: int(ranked.GetAtomWithIdx(i).GetProp("_CIPRank")))
    return Chem.MolToSmiles(Chem.RemoveHs(m)), label, low == start


def front_face(smi: str) -> str:
    """
    The name of the face the reader sees in figure()'s drawing. By definition a
    face is Re when its three groups, in CIP order, turn clockwise toward the
    reader. Hydride ranks last, so in the alcohol made by hydride from the
    front the CIP reading is taken from behind, where that same turn runs the
    other way: front-face hydride giving S means the front face is Re.
    """
    _, label, _ = face_attack(smi, "H", True)
    return {"S": "Re", "R": "Si"}.get(label, "none")


def legacy_ranks(m: Chem.Mol) -> None:
    """Write RDKit's legacy CIP ranks (_CIPRank) on every atom, leaving the global setting as it was."""
    was = Chem.GetUseLegacyStereoPerception()
    Chem.SetUseLegacyStereoPerception(True)
    try:
        Chem.AssignStereochemistry(m, cleanIt=True, force=True, flagPossibleStereoCenters=True)
    finally:
        Chem.SetUseLegacyStereoPerception(was)


def group_order(smi: str) -> list[str]:
    """The three groups on the C=O carbon, highest CIP rank first, read from the hydride product's legacy ranks."""
    base = flat_drawing(smi)
    c, _ = the_co(smi)
    rw = Chem.RWMol(mol(smi))
    rw.GetBondBetweenAtoms(c, the_co(smi)[1]).SetBondType(SINGLE)
    h = rw.AddAtom(Chem.Atom(1))
    rw.AddBond(c, h, SINGLE)
    m = rw.GetMol()
    for a in m.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    legacy_ranks(m)
    words = {}
    for n in base.GetAtomWithIdx(c).GetNeighbors():
        i = n.GetIdx()
        if n.GetSymbol() == "O":
            words[i] = "O"
        else:
            tail = sum(1 for x in n.GetNeighbors() if x.GetIdx() != c and x.GetSymbol() == "C")
            words[i] = {0: "methyl", 1: "ethyl"}.get(tail, "other") if not n.GetIsAromatic() else "phenyl"
    # the H is appended, so index i is the same atom in m as in the ketone
    order = sorted(words, key=lambda i: -int(m.GetAtomWithIdx(i).GetProp("_CIPRank")))
    return [words[i] for i in order]


def attack_on(smi: str, nu: str, face: str) -> tuple[str, str, bool]:
    return face_attack(smi, nu, front_face(smi) == face)


def turn_of(face: str) -> str:
    return "clockwise" if face == "Re" else "counterclockwise"


def node_faces() -> None:
    node = "u7-faces"
    pent = "CCCC(C)=O"
    but = "CCC(C)=O"
    acph = S["acph"]
    pv = lambda what: prov(f"face probe: {what}; R and S read back from 3-D with rdCIPLabeler", FACE_SEC)  # noqa: E731

    # u7-fa-both (pretest): two faces, two different products.
    re_p, re_l, _ = attack_on(pent, "H", "Re")
    si_p, si_l, _ = attack_on(pent, "H", "Si")
    n_products = len({canon(re_p), canon(si_p)})
    ask(node, "u7-fa-both", "NaBH₄ reduces pentan-2-one. Count the stereoisomers that form.",
        [("two", "Two: (R)- and (S)-pentan-2-ol", "C2 becomes a stereocentre. Hydride can reach the flat C=O from either face, and each face gives one of the two mirror images."),
         ("one", "One: a single pentan-2-ol", "One product would need hydride to reach only one face. Nothing in this flask blocks either face, so both are reached."),
         ("none", "None: the product has no stereocentre", "C2 of pentan-2-ol carries H, OH, methyl and propyl, four different groups. That makes it a stereocentre.")],
        {"two": 2, "one": 1, "none": 0}, n_products if centres(re_p) == 1 else 0, "two",
        "The carbonyl carbon is flat, so hydride can arrive from the face above or the face below. Each face gives one mirror image of pentan-2-ol, so both the R and the S alcohol form.",
        pv(f"hydride on each face of pentan-2-one gives {re_l} and {si_l}, two different products"),
        lead(pent, "pentan-2-one", "pentan-2-one + NaBH₄"), level=0, concepts=FACES,
        brief="A flat C=O has two faces, one above the page and one below.")

    # u7-fa-label: which face of the drawing points at the reader.
    face = front_face(but)
    if group_order(but) != ["O", "ethyl", "methyl"]:
        fail(f"u7-fa-label: the words rank O, ethyl, methyl; CIP gives {group_order(but)}")
    turn = turn_of(face)
    other = "Si" if face == "Re" else "Re"
    ask(node, "u7-fa-label", "Butan-2-one lies flat on the page. Name the face turned toward you.",
        [("re", "The Re face", f"Rank the groups: O, then ethyl, then methyl. From your side they turn {turn}, and {'clockwise is Re' if face == 'Re' else 'Re would need clockwise'}."),
         ("si", "The Si face", f"Rank the groups: O, then ethyl, then methyl. From your side they turn {turn}, and {'counterclockwise is Si' if face == 'Si' else 'Si would need counterclockwise'}."),
         ("same", "Neither, the two faces are alike", "The carbon carries O, ethyl and methyl, three different groups. Its two faces are mirror images, so they get different names.")],
        {"re": "Re", "si": "Si", "same": "none"}, face, face.lower(),
        f"Rank the three groups on the C=O carbon: O first, then ethyl, then methyl. Seen from your side they turn {turn}, so the face toward you is {face} and the face behind the page is {other}.",
        pv(f"the drawn face of butan-2-one is {face}: hydride from the reader's side gives the {'S' if face == 'Re' else 'R'} alcohol, so the ranked groups turn {turn} toward the reader"),
        lead(but, "butan-2-one", "butan-2-one, seen from the front"), level=1, concepts=FACES,
        brief="Rank the groups on C, O first. Clockwise toward you is Re, counterclockwise is Si.")

    # u7-fa-why-both: the say-why pair of u7-fa-both.
    ask(node, "u7-fa-why-both", "NaBH₄ gives both enantiomers of pentan-2-ol. Choose why.",
        [("faces", "Hydride reaches both faces equally", "The C=O is flat and nothing chiral is in the flask, so neither face is favoured. Half the molecules are hit from each face."),
         ("twice", "Each molecule takes hydride from both sides", "Each carbonyl takes one hydride and becomes an alcohol. Once it is sp³, there is no C=O left to add to again."),
         ("flip", "The alcohol flips after it forms", "Nothing here breaks a bond at the new stereocentre, so it cannot flip. Both forms come from the addition itself.")],
        {"faces": ("racemic", 1), "twice": ("racemic", 2), "flip": ("single", 1)}, outcome(re_p, pent, "[BH4-]"), "faces",
        "Pentan-2-one is flat at the C=O and NaBH₄ is not chiral, so nothing makes one face better than the other. Hydride hits each face equally often, which gives the R and S alcohols in equal amounts.",
        pv("reactants have no stereocentre (RDKit), the product has one, and the two faces give the two enantiomers"),
        lead(pent, "pentan-2-one", "pentan-2-one + NaBH₄"), level=1, concepts=FACES)

    # u7-fa-product: the product of attack at a named face.
    si_but, si_label, _ = attack_on(but, "H", "Si")
    prod = {"r": ("(R)-butan-2-ol", "One wedge: the (R) alcohol"), "s": ("(S)-butan-2-ol", "The other wedge: the (S) alcohol"),
            "both": ("butan-2-ol", "No wedge: both forms")}
    pick(node, "u7-fa-product", "Hydride adds to the Si face of butan-2-one. Pick the alcohol.",
         [("r", opsin_smiles(prod["r"][0]), prod["r"][0], prod["r"][1],
           "From the Si face, O, ethyl and methyl turn counterclockwise. H arrives on your side, so read R and S from behind it: the turn flips to clockwise, which is R."),
          ("s", opsin_smiles(prod["s"][0]), prod["s"][0], prod["s"][1],
           "This is the Re face product. Hydride on the Si face puts H where this drawing has OH, giving the mirror image."),
          ("both", opsin_smiles(prod["both"][0]), prod["both"][0], prod["both"][1],
           "Both forms appear only when both faces are reached. The question fixes one face, so one enantiomer forms.")],
         [si_but], "r",
         f"A named face gives one enantiomer. From the Si face the groups turn counterclockwise, and the new H sits on your side, so reading from behind it flips the turn. That makes the product {si_label}-butan-2-ol.",
         pv(f"hydride on the Si face of butan-2-one gives the {si_label} alcohol"),
         lead(but, "butan-2-one", "butan-2-one + NaBH₄ at the Si face"), level=2, concepts=FACES)

    # u7-fa-reverse: given the product, name the face (the outline's fourth direction).
    s_pent = opsin_smiles("(S)-pentan-2-ol")
    hit = "Re" if canon(re_p) == canon(s_pent) else "Si" if canon(si_p) == canon(s_pent) else "none"
    ask(node, "u7-fa-reverse", "(S)-Pentan-2-ol came from hydride and pentan-2-one. Name the face hit.",
        [("re", "The Re face", "Hydride from the Re face puts H on the side where O, propyl and methyl turn clockwise. Read from behind the H, that turn runs counterclockwise, which is S."),
         ("si", "The Si face", "Si-face hydride gives the R alcohol. With H toward you the counterclockwise turn reads clockwise from behind it."),
         ("both", "Both faces at once", "Each molecule is hit from one face only. Both faces together give a racemate, not pure (S).")],
        {"re": "Re", "si": "Si", "both": "both"}, hit, "re",
        "Hydride ranks last, so it points away when you read R or S, and the reading comes from the side opposite the face it hit. An S product read that way means the face it hit turned clockwise, which is the Re face.",
        pv(f"Re-face hydride on pentan-2-one gives {re_l}, Si-face gives {si_l}"),
        structure(s_pent, "(S)-pentan-2-ol", "(S)-pentan-2-ol"), level=2, concepts=FACES)

    # u7-fa-why-not-rs: the say-why pair of u7-fa-reverse. Re does not mean R.
    _, et_label, et_low = attack_on(acph, "CC", "Re")
    _, h_label, h_low = attack_on(but, "H", "Re")
    if (et_label, h_label) != ("R", "S"):
        fail(f"u7-fa-why-not-rs: the prompt says R then S, the probe gives {et_label} then {h_label}")
    why_key = "rank" if et_low != h_low else "none"
    ask(node, "u7-fa-why-not-rs", "Re attack gives R on the left but S on the right. Choose why.",
        [("rank", "The new group ranks differently", "Hydride brings H, which always ranks last. Ethyl outranks the methyl already there, so on the left the lowest group is the old methyl. Which group ranks last sets R or S."),
         ("face", "Re means another face for a Grignard", "Re names a face by how O and the other two groups turn. What attacks it does not change that name."),
         ("rule", "One label is wrong, since Re gives R", "Both labels were read from the finished 3-D products. Re names a face of the flat start and R a finished centre, and no rule ties them.")],
        {"rank": "rank", "face": "reagent", "rule": "rule"}, why_key, "rank",
        "Re and Si name a face of the flat ketone, while R and S name the product. Whether Re gives R depends on where the new group ranks: H always ranks last, but ethyl outranks methyl, so the lowest group changes and so does the label.",
        pv(f"Re-face ethyl on acetophenone gives {et_label} (new group lowest: {et_low}); Re-face hydride on butan-2-one gives {h_label} (new group lowest: {h_low})"),
        pair(named(acph, "acetophenone", "acetophenone + CH₃CH₂MgBr, Re face"), named(but, "butan-2-one", "butan-2-one + NaBH₄, Re face")),
        level=2, concepts=FACES)


# ---------------------------------------------------------------------------
# u7-synthesis (NEW, 30 Nov): which bond was made, which reagent, which start
# ---------------------------------------------------------------------------

SYN = ("multistep_synthesis",)
OUTLINE = "COURSE-OUTLINE-ORGO2.md, exam boilerplate"


def carbons(smi: str) -> int:
    return sum(1 for a in mol(smi).GetAtoms() if a.GetSymbol() == "C")


def has_alcohol(smi: str) -> bool:
    return mol(smi).HasSubstructMatch(Chem.MolFromSmarts("[CX4;H1,H2][OX2H]"))


def run_route(start: str, steps: list[str]) -> str:
    """
    The unit's model, step by step: a Grignard adds to an aldehyde or ketone
    C=O and leaves the alkoxide (rule A); H3O+ protonates an alkoxide; PCC
    turns a CH-OH into C=O (the reverse of rule R, Unit 5's oxidation). A step
    with nothing to act on leaves the molecule as it was.
    """
    cur = canon(start)
    for step in steps:
        if step.startswith("RMgBr:"):
            if co_sites(cur):
                cur = add(cur, "[*]" + step.split(":", 1)[1], alkoxide=True)
        elif step == "H3O+":
            cur = canon(cur.replace("[O-]", "O"))
        elif step == "PCC":
            if has_alcohol(cur):
                cur = the_reverse(cur)
    return canon(cur)


def node_synthesis() -> None:
    node = "u7-synthesis"
    pv = lambda what, conv=None: prov(what, CH, conv)  # noqa: E731

    # u7-sy-meet (pretest): which bond did the reaction make.
    st, tg = S["etcho"], "CCC(O)CC"
    made = {"cc": grignard(st, "CC"), "ch": reduce_co(st), "oh": add(st, "[*]O")}
    ask(node, "u7-sy-meet", "Propanal became pentan-3-ol. Choose the bond the reaction made.",
        [("cc", "A C-C bond to an ethyl group", "Three carbons became five, so two arrived together as an ethyl. They bonded to the old C=O carbon, which is what a Grignard does."),
         ("ch", "A C-H bond from hydride", "Hydride adds H, not carbon. Propanal plus hydride is propan-1-ol, still three carbons."),
         ("oh", "A second C-O bond from water", "Water adds OH and no carbon. That gives a hydrate with three carbons, not five.")],
        {k: canon(v) for k, v in made.items()}, canon(tg), "cc",
        "Count the carbons first: propanal has three and pentan-3-ol has five, so a two-carbon piece was added. It bonded to the old carbonyl carbon, so the reaction made a new C-C bond, the Grignard bond.",
        pv(f"rule A with each nucleophile on propanal; only the ethyl gives pentan-3-ol ({carbons(st)} to {carbons(tg)} carbons)"),
        pair(named(st, "propanal"), named(tg, "pentan-3-ol")), level=0, concepts=SYN,
        brief="Count the carbons in both. The difference is the piece you added.")

    # u7-sy-reagent: fill in step 1 (F16 sub-form 2).
    st2, tg2 = S["chx"], "CCCC1(O)CCCCC1"
    opts = {"pr": grignard(st2, "CCC"), "et": grignard(st2, "CC"), "h": reduce_co(st2)}
    ask(node, "u7-sy-reagent", "Cyclohexanone became 1-propylcyclohexan-1-ol. Pick step 1; step 2 is H₃O⁺.",
        [("pr", "CH₃CH₂CH₂MgBr", "Propyl is three carbons, which is the piece the product gained on the old C=O carbon."),
         ("et", "CH₃CH₂MgBr", "Ethyl brings two carbons and gives 1-ethylcyclohexan-1-ol. The product gained three."),
         ("h", "NaBH₄", "Hydride adds H, not carbon, and gives cyclohexanol. The product gained a propyl group.")],
        {k: canon(v) for k, v in opts.items()}, canon(tg2), "pr",
        "The product carries a three-carbon propyl on the old carbonyl carbon, next to the OH. A Grignard bonds its carbon there, so step 1 is propylmagnesium bromide, and H₃O⁺ is its own step 2.",
        pv("rule A with each reagent on cyclohexanone; only propyl gives the target"),
        pair(named(st2, "cyclohexanone"), named(tg2, "1-propylcyclohexan-1-ol")), level=1, concepts=SYN)

    # u7-sy-start: give the starting material (F16 sub-form 3).
    tg3 = "CCC(C)(O)c1ccccc1"
    starts = {"acph": (S["acph"], "acetophenone", "A methyl ketone on the ring"),
              "phcho": (S["phcho"], "benzaldehyde", "An aldehyde on the ring"),
              "p2": ("CC(=O)Cc1ccccc1", "1-phenylpropan-2-one", "A ketone one carbon off the ring")}
    derived = [s for s, _, _ in starts.values() if canon(grignard(s, "CC")) == canon(tg3)]
    pick(node, "u7-sy-start", "Step 1 CH₃CH₂MgBr, step 2 H₃O⁺, gave 2-phenylbutan-2-ol. Pick the start.",
         [("acph", starts["acph"][0], starts["acph"][1], starts["acph"][2],
           "Take the ethyl off the OH carbon and put back a C=O. What is left is a methyl and a phenyl on that carbon: acetophenone."),
          ("phcho", starts["phcho"][0], starts["phcho"][1], starts["phcho"][2],
           "Ethyl on benzaldehyde gives 1-phenylpropan-1-ol, a secondary alcohol. The target's OH carbon holds no H."),
          ("p2", starts["p2"][0], starts["p2"][1], starts["p2"][2],
           "Here a CH₂ sits between the ring and the C=O, so the product would carry it too. The target's ring is bonded straight to the OH carbon.")],
         derived, "acph",
         "Work backwards: remove the group the Grignard added from the OH carbon and turn that carbon back into C=O. Ethyl comes off, leaving methyl and phenyl on a C=O, which is acetophenone.",
         pv("rule A with ethyl on each candidate; only acetophenone gives the target"),
         lead(tg3, "2-phenylbutan-2-ol", "the product, 2-phenylbutan-2-ol"), level=2, concepts=SYN)

    # u7-sy-carbons: the course's carbon rule on the synthesis page.
    tg4 = "CCC(C)(O)C1CCCCC1"
    cand = {"k8": ("CC(=O)C1CCCCC1", "1-cyclohexylethan-1-one", "Cyclohexyl methyl ketone, add ethyl"),
            "k9": ("CCC(=O)C1CCCCC1", "1-cyclohexylpropan-1-one", "Cyclohexyl ethyl ketone, add methyl"),
            "k4": ("CCC(C)=O", "butan-2-one", "Butan-2-one, add cyclohexyl")}
    reach = {k: any(canon(grignard(s, r)) == canon(tg4) for r in ("C", "CC", "C1CCCCC1")) for k, (s, _, _) in cand.items()}
    if not all(reach.values()):
        fail(f"u7-sy-carbons: not every start reaches the target with one Grignard: {reach}")
    bars = [k for k, (s, _, _) in cand.items() if not 2 * carbons(s) > carbons(tg4)]
    pick(node, "u7-sy-carbons", "Each start reaches the target with one Grignard. Pick the start the course bars.",
         [("k4", cand["k4"][0], cand["k4"][1], cand["k4"][2],
           f"Butan-2-one has {carbons(cand['k4'][0])} of the target's {carbons(tg4)} carbons. Most of the product would come from the reagent, which the course's carbon rule does not allow."),
          ("k8", cand["k8"][0], cand["k8"][1], cand["k8"][2],
           f"This start brings {carbons(cand['k8'][0])} of the {carbons(tg4)} carbons, most of the product, so the route is allowed."),
          ("k9", cand["k9"][0], cand["k9"][1], cand["k9"][2],
           f"This start brings {carbons(cand['k9'][0])} of the {carbons(tg4)} carbons, so it supplies most of the product and is allowed.")],
         [cand[k][0] for k in bars] if len(bars) == 1 else None, "k4",
         "On the course's synthesis page the starting material must supply most of the product's carbons. All three routes work chemically, but butan-2-one brings fewer than half, so the cyclohexyl Grignard would be doing most of the building.",
         pv("rule A shows all three starts reach the target; RDKit counts each start's carbons against the target's",
            "the course outline's synthesis rule: in Acts 2 and 3 the starting material supplies the majority of the product's carbons"),
         lead(tg4, "2-cyclohexylbutan-2-ol", "the target, 2-cyclohexylbutan-2-ol"), level=2, concepts=SYN,
         convention=f"{OUTLINE}: the starting material supplies the majority of the product's carbons (Acts 2 and 3)")

    # u7-sy-order: put the steps in order (an MCQ in place of the plan's sort; see the build report).
    st5, tg5 = S["etcho"], "CCCC(=O)CC"
    routes = {"right": ["RMgBr:CCC", "H3O+", "PCC"], "pcc1": ["PCC", "RMgBr:CCC", "H3O+"], "pcc2": ["RMgBr:CCC", "PCC", "H3O+"]}
    ask(node, "u7-sy-order", "Propanal to hexan-3-one. Pick the order of steps.",
        [("right", "1. CH₃CH₂CH₂MgBr 2. H₃O⁺ 3. PCC", "The Grignard adds three carbons to the aldehyde, workup makes hexan-3-ol, and PCC turns that CH-OH into the ketone."),
         ("pcc1", "1. PCC 2. CH₃CH₂CH₂MgBr 3. H₃O⁺", "PCC oxidises an alcohol, and propanal has no OH yet. The route then ends at hexan-3-ol, not the ketone."),
         ("pcc2", "1. CH₃CH₂CH₂MgBr 2. PCC 3. H₃O⁺", "Before workup the oxygen is an alkoxide with no O-H for PCC to act on. Workup then leaves hexan-3-ol.")],
        {k: run_route(st5, r) for k, r in routes.items()}, canon(tg5), "right",
        "Each step needs what the step before made. The Grignard needs the aldehyde's C=O, workup turns the alkoxide into hexan-3-ol, and only then is there an alcohol for PCC to oxidise to hexan-3-one.",
        pv("each order run through rule A, protonation and Unit 5's alcohol oxidation; only one order ends at the target"),
        pair(named(st5, "propanal"), named(tg5, "hexan-3-one")), level=2, concepts=SYN)

    # u7-sy-why-order: the say-why pair of u7-sy-order.
    reason = "needs" if not has_alcohol(st5) and co_sites(st5) and carbons(the_reverse("CCCC(O)CC")) == carbons("CCCC(O)CC") else "other"
    ask(node, "u7-sy-why-order", "The route puts PCC after the Grignard, not before. Choose why.",
        [("needs", "The alcohol PCC needs exists only later", "Propanal has a C=O for the Grignard but no OH for PCC. The alcohol appears only after the Grignard and workup."),
         ("adds", "PCC adds the missing carbons", "PCC adds no carbon. It turns CH-OH into C=O, so the carbon count stays the same."),
         ("last", "PCC has to come after workup in any route", "There is no such rule. PCC comes last here only because the alcohol it oxidises is made by the steps before it.")],
        {"needs": "needs", "adds": "adds", "last": "always"}, reason, "needs",
        "Each reagent needs a group to act on. The Grignard needs propanal's C=O, and PCC needs an alcohol, which exists only once the Grignard and workup have made hexan-3-ol. So the Grignard comes first and PCC last.",
        pv("RDKit finds no alcohol in propanal and one C=O; PCC on hexan-3-ol keeps the carbon count"),
        pair(named(st5, "propanal"), named("CCCC(O)CC", "hexan-3-ol")), level=2, concepts=SYN)


# ---------------------------------------------------------------------------
# The four stage quizzes (UNIT-7-PLAN "Checkpoints and test-outs", built 30 Nov 2026)
# ---------------------------------------------------------------------------
# Unit 1's shape, as Units 3, 4 and 6 build it: a quiz is a map node with role
# "quiz" whose own pool plays as one in-a-row run (beats/practice/pools.ts).
# Every item is L2 or L3, carries no brief on an MCQ (the plan: no hint), uses
# a species no lesson of its stage uses for the same question, mixes its
# stage's ideas, carries the plan's spaced items, and asks nothing a lesson
# before it has not taught. Side quests are never assumed. Drafts, like every
# entry here. Where the plan's item could not be built as written, the
# substitute is named in a comment beside it and in the build report.

QA, QB, QC, QD = "u7-quiz-a", "u7-quiz-b", "u7-quiz-c", "u7-quiz-d"
QUIZ_SIZES = {QA: 8, QB: 7, QC: 7, QD: 8}
PKA_TS = REPO / "packages" / "curriculum" / "src" / "pka.ts"
SEC_ALCOHOL = "ch. 19, section 19.7"


def pka(site: str) -> float:
    """A course pKa, read from packages/curriculum/src/pka.ts, never typed here."""
    src = PKA_TS.read_text(encoding="utf-8")
    m = re.search(r"\n  " + re.escape(site) + r": Object\.freeze\(\{[^}]*?pka: (-?[0-9.]+),", src)
    if not m:
        raise ValueError(f"pKa site {site} is not on the course ladder")
    return float(m.group(1))


def pcc(smi: str) -> str:
    """Unit 5's PCC step: one CH-OH or CH2-OH to C=O, stopping at the aldehyde. No alcohol, no change."""
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts("[CX4;H1,H2][OX2H]"))
    if len(hits) != 1:
        return canon(smi)
    rw = Chem.RWMol(mol(smi))
    rw.GetBondBetweenAtoms(*hits[0]).SetBondType(DOUBLE)
    return one(rw)


def e1_alkenes(alc: str) -> dict[str, int]:
    """Unit 5's E1 on a tertiary or secondary alcohol: every alkene, with the carbons on its C=C."""
    c, o = match_one(alc, "[CX4][OX2H]")
    m = mol(alc)
    out: dict[str, int] = {}
    for n in m.GetAtomWithIdx(c).GetNeighbors():
        if n.GetSymbol() != "C" or n.GetTotalNumHs() == 0:
            continue
        rw = Chem.RWMol(m)
        rw.GetBondBetweenAtoms(c, n.GetIdx()).SetBondType(DOUBLE)
        drop(rw, [o])
        p = one(rw)
        pm = mol(p)
        b = [x for x in pm.GetBonds() if x.GetBondType() == DOUBLE and x.GetBeginAtom().GetSymbol() == "C" and x.GetEndAtom().GetSymbol() == "C"][0]
        out[canon(p)] = cdeg(pm, b.GetBeginAtomIdx()) + cdeg(pm, b.GetEndAtomIdx()) - 2
    return out


def amine_result(carbonyl: str, amine: str) -> str:
    """Rule C or E with one amine: 'imine', 'enamine', or 'none' (no N-H)."""
    got = with_amine(carbonyl, amine)
    if not got:
        return "none"
    return "imine" if mol(got[0]).HasSubstructMatch(Chem.MolFromSmarts("[CX3]=[NX2]")) else "enamine"


def quiz_a() -> None:
    """Stage A: u7-mechanism, u7-naming, u7-grignard, u7-hydride, u7-faces. MPV and Cannizzaro are not assumed."""
    q = QA

    # u7-qa-alcohol-class (L2): the carbonyl and Grignard pair for a named 2-degree alcohol.
    tg = "CC(O)C(C)C"
    pairs = {"et_ipr": ("CC=O", "C(C)C"), "ace_et": ("CC(C)=O", "CC"), "hcho_sbu": ("C=O", "C(C)CC"), "mek_me": ("CCC(C)=O", "C")}
    ask(q, "u7-qa-alcohol-class", "Pick the pair that makes the secondary alcohol 3-methylbutan-2-ol after H₃O⁺.",
        [("et_ipr", "Ethanal and (CH₃)₂CHMgBr", "The isopropyl bonds to ethanal's C=O carbon, which keeps its H. That carbon ends up with H, OH, a methyl and an isopropyl."),
         ("ace_et", "Propanone and CH₃CH₂MgBr", "A ketone carbon has no H, so the alcohol it gives is tertiary. This pair makes 2-methylbutan-2-ol."),
         ("hcho_sbu", "Methanal and CH₃CH₂CH(CH₃)MgBr", "Methanal gives a primary alcohol, a CH₂OH. This pair makes 2-methylbutan-1-ol."),
         ("mek_me", "Butan-2-one and CH₃MgBr", "Butan-2-one is a ketone too, so this gives the tertiary alcohol 2-methylbutan-2-ol.")],
        {k: canon(grignard(c, r)) for k, (c, r) in pairs.items()}, canon(tg), "et_ipr",
        "A secondary alcohol carbon holds one H, so it comes from an aldehyde other than methanal. Ethanal brings that CH and a methyl, and the Grignard brings the isopropyl. 2-Methylpropanal with CH₃MgBr would work too; it is not offered here.",
        prov("rule A with each pair; only ethanal and the isopropyl Grignard give the target", SEC_ALCOHOL),
        lead(tg, "3-methylbutan-2-ol", "the target"), level=2, concepts=NUC)

    # u7-qa-space-u5-ox (L2, spaced from Unit 5): PCC, then a Grignard.
    s = "CCCCCO"
    ald = pcc(s)
    prod = grignard(ald, "C")
    if canon(prod) != canon("CCCCC(C)O"):
        fail(f"u7-qa-space-u5-ox: the route gives {prod}, the plan says hexan-2-ol")
    pick(q, "u7-qa-space-u5-ox", "Pentan-1-ol takes PCC, then CH₃MgBr, then H₃O⁺. Pick the product.",
         [("key", prod, "hexan-2-ol", "Hexan-2-ol",
           "PCC stops at pentanal (Unit 5). The methyl then adds to the aldehyde carbon, and workup gives a secondary alcohol six carbons long."),
          ("acid", "CCCCC(=O)O", "pentanoic acid", "Pentanoic acid",
           "PCC stops at the aldehyde, so no acid forms. An acid would only lose its O-H proton to the Grignard, which adds no carbon."),
          ("ketone", "CCCCC(C)=O", "hexan-2-one", "Hexan-2-one",
           "That would need a second oxidation after the Grignard. PCC came first, and workup leaves the alcohol."),
          ("end", "CCCCCCO", "hexan-1-ol", "Hexan-1-ol",
           "The methyl bonds to pentanal's C=O carbon, so the OH ends up on the second carbon of the new chain, not at its end.")],
         [prod], "key",
         "PCC takes the primary alcohol only as far as pentanal, the Unit 5 rule. CH₃MgBr then adds its methyl to that C=O carbon and H₃O⁺ protonates the alkoxide. The OH carbon now carries a methyl and a butyl: hexan-2-ol.",
         prov("Unit 5's PCC step (CH2-OH to CH=O, stopping at the aldehyde), then rule A with methyl, then workup", SEC_ALCOHOL,
              "PCC stops at the aldehyde (Unit 5, oxidation ladder)"),
         lead(s, "pentan-1-ol", "pentan-1-ol, three steps"), level=2, concepts=("oxidation_state_ladder", "nucleophilic_addition_carbon"),
         convention="PCC stops at the aldehyde (Unit 5, oxidation ladder)")

    # u7-qa-face (L2): name the face of a new ketone, where an aryl group outranks an alkyl one.
    s = canon("CCC(=O)c1ccccc1")
    # group_order reads the Kekule drawing, where the ring carbon is "other" (three carbon neighbours): the phenyl.
    if group_order(s) != ["O", "other", "ethyl"]:
        fail(f"u7-qa-face: the words rank O, phenyl, ethyl; CIP gives {group_order(s)}")
    face = front_face(s)
    turn = turn_of(face)
    ask(q, "u7-qa-face", "1-Phenylpropan-1-one lies flat on the page. Name the face turned toward you.",
        [("re", "The Re face", f"Rank the groups: O, then phenyl, then ethyl. From your side they turn {turn}, and {'clockwise is Re' if face == 'Re' else 'Re would need clockwise'}."),
         ("si", "The Si face", f"Rank the groups: O, then phenyl, then ethyl. From your side they turn {turn}, and {'counterclockwise is Si' if face == 'Si' else 'Si would need counterclockwise'}."),
         ("same", "Neither, the two faces are alike", "The carbon carries O, phenyl and ethyl, three different groups, so its two faces are mirror images with different names.")],
        {"re": "Re", "si": "Si", "same": "none"}, face, face.lower(),
        f"Phenyl outranks ethyl: its first carbon carries three carbons (the ring double bond counts twice), while ethyl's carries one. So the order is O, phenyl, ethyl. Seen from your side that order turns {turn}, so the face toward you is {face}.",
        prov(f"face probe: hydride from the reader's side gives the {'S' if face == 'Re' else 'R'} alcohol, read back from 3-D with rdCIPLabeler, so the drawn face is {face}", FACE_SEC),
        lead(s, "1-phenylpropan-1-one", "1-phenylpropan-1-one, seen from the front"), level=2, concepts=FACES)

    # u7-qa-chemo (L2): NaBH4 or LiAlH4 on a keto ester.
    s = "CCOC(=O)CC(C)=O"
    tgt = reduce_co(s)
    lah = [f for f in lialh4(s) if canon(f) != canon("CCO")]
    same = canon(tgt) == canon(lah[0])
    ask(q, "u7-qa-chemo", "Ethyl 3-oxobutanoate must become ethyl 3-hydroxybutanoate. Pick the reagent.",
        [("nabh4", "NaBH₄ in methanol", "NaBH₄ reaches the ketone and leaves the ester, so only the ketone's C=O becomes CH-OH."),
         ("lah", "LiAlH₄, then H₃O⁺", "LiAlH₄ reduces the ester too, down to CH₂OH. You would get butane-1,3-diol and lose the ester."),
         ("either", "Either one, they reduce the same groups", "They match only on aldehydes and ketones. LiAlH₄ also reaches the ester, and NaBH₄ does not.")],
        {"nabh4": canon(tgt), "lah": canon(lah[0]), "either": canon(tgt) if same else "differs"}, canon(tgt), "nabh4",
        "Both reagents reduce the ketone, but only LiAlH₄ goes on to the ester. To keep the ester, use the milder NaBH₄.",
        prov("rule R with NaBH4 (aldehyde and ketone C=O only) and with LiAlH4 (the ester too); only NaBH4 gives the target", SEC_ALCOHOL,
             "NaBH4 leaves an ester alone"),
        pair(named(s, "ethyl 3-oxobutanoate"), named(tgt, "ethyl 3-hydroxybutanoate", "ethyl 3-hydroxybutanoate, the target")),
        level=2, concepts=RED, convention="NaBH4 leaves an ester alone")

    # u7-qa-space-u2-keq (L2, spaced from Unit 2): why a Grignard addition stays added, from the ladder.
    alk, alc = pka("alkane_ch"), pka("alcohol")
    gap = alk - alc
    ask(q, "u7-qa-space-u2-keq", f"CH₃MgBr adds to propanone. Alkane C-H pKa {alk:g}, alcohol O-H pKa {alc:g}. Say why it is one way.",
        [("base", "Going back would expel CH₃⁻, a far stronger base", f"CH₄ (pKa {alk:g}) is a far weaker acid than an alcohol (pKa {alc:g}), so CH₃⁻ is the far stronger base. A step that would push it out does not run."),
         ("alkox", "The alkoxide is the stronger base, so it stays", f"The alcohol (pKa {alc:g}) is the stronger acid, so its alkoxide is the weaker base. The weaker base is the side that wins."),
         ("mg", "Mg holds the oxygen too tightly to let go", "Mg does pair with the oxygen, but the pKa values decide it: CH₃⁻ is far the stronger base, so it never leaves.")],
        {"base": "carbanion", "alkox": "alkoxide", "mg": "metal"}, "carbanion" if alk > alc else "alkoxide", "base",
        f"Subtract the two pKa values: {alk:g} {MINUS} {alc:g} = {gap:g}. Equilibrium favours the side with the weaker base, the alkoxide, by a factor of about 10 to the {gap:g}, so the methyl never comes off again. That is Unit 2's rule, used on a new reaction.",
        prov(f"pKa values read from packages/curriculum/src/pka.ts (alkane_ch {alk:g}, alcohol {alc:g}), compared as Unit 2 does", SEC_ALCOHOL),
        lead("CC(C)=O", "propan-2-one", "propanone + CH₃MgBr"), level=2, concepts=("pka_keq_viability",))

    # u7-qa-space-name (L2): the plan's held item, played because u7-naming is built above it (owner, 30 Nov, option 1).
    key = opsin_smiles("4-oxohexanal")
    if not COLLECT and key != canon("CCC(=O)CCC=O"):
        fail(f"u7-qa-space-name: OPSIN reads 4-oxohexanal as {key}")
    pick(q, "u7-qa-space-name", "Pick 4-oxohexanal.",
         [("key", "CCC(=O)CCC=O", "4-oxohexanal", "CHO at C1, ketone C=O at C4",
           "The aldehyde takes the ending, so its carbon is C1. Count along a six-carbon chain and put the ketone's C=O on C4."),
          ("three", "CCCC(=O)CC=O", "3-oxohexanal", "CHO at C1, ketone C=O at C3",
           "The ketone here is on C3. Start at the aldehyde carbon, C1, and the oxo sits one carbon further along, on C4."),
          ("ol", "CCC(O)CCC=O", "4-hydroxyhexanal", "CHO at C1, OH at C4",
           "Oxo means a C=O. An OH on C4 would be named hydroxy.")],
         [key], "key",
         "Only one group takes the ending. The aldehyde outranks the ketone, so the name ends in -al and the aldehyde carbon is C1. The ketone is written oxo, with its number, 4.",
         prov("name to structure; the key is the option equal to OPSIN's reading of the asked name, canonicalised by RDKit", NAME_SEC),
         structure("CCCCCC", "hexane", "hexane, the parent chain"), level=2, concepts=NAMING)

    # u7-qa-why-oneway (L2): why a hydride addition does not reverse.
    s = S["cpn"]
    c, _ = the_co(s)
    after = mol(reduce_co(s))
    gained = "H" if after.GetAtomWithIdx(c).GetTotalNumHs() - mol(s).GetAtomWithIdx(c).GetTotalNumHs() == 1 else "other"
    ask(q, "u7-qa-why-oneway", "NaBH₄ turns cyclopentanone into its alkoxide. Choose why that step never runs back.",
        [("h", "Going back would mean H⁻ leaving", "The only bond the reverse could break is the new C-H, which would push out H⁻. H⁻ is a very strong base, so it does not leave."),
         ("stable", "The alkoxide is too stable to change", "The alkoxide is reactive: it takes a proton at workup. What it cannot do is push out hydride."),
         ("boron", "Boron holds on to the hydride", "Boron carries the H in, but once it is bonded to carbon, reversing would mean H⁻ leaving, and it does not.")],
        {"h": "H", "stable": "alkoxide", "boron": "boron"}, gained, "h",
        "Undoing the addition would mean the new C-H bond breaking with H⁻ leaving. Like a carbanion, hydride is far too strong a base to leave, so the addition only runs forward.",
        prov("rule R: the carbonyl carbon gains exactly one H, so the reverse would expel H-", SEC_ALCOHOL,
             "hydride, like a carbanion, is too strong a base to leave (OpenStax ch. 19, section 19.7)"),
        lead(s, "cyclopentanone", "cyclopentanone + NaBH₄"), level=2, concepts=RED,
        convention="hydride, like a carbanion, is too strong a base to leave")

    # u7-qa-draw (L3 FB): a Grignard product with a new stereocentre. The drawing tool grades no wedges, so
    # "as both enantiomers" is carried by the explanation, not graded.
    s = "CC(C)C=O"
    ans = grignard(s, "c1ccccc1")
    draw(q, "u7-qa-draw", "Draw what C₆H₅MgBr, then H₃O⁺, makes from 2-methylpropanal.",
         "Draw one structure. Wedges are not graded.",
         structure(s, "2-methylpropanal", "2-methylpropanal + C₆H₅MgBr"),
         ans, "2-methyl-1-phenylpropan-1-ol",
         "The phenyl bonds to the aldehyde carbon and workup puts H on the oxygen. That carbon now holds H, OH, phenyl and isopropyl, so it is a stereocentre, and both enantiomers form.",
         "Put the phenyl on the old C=O carbon, then make that oxygen an OH.",
         "The Grignard's phenyl adds to the C=O carbon from either face of the flat aldehyde, and H₃O⁺ protonates the alkoxide. The new stereocentre forms as both enantiomers in equal amounts.",
         prov("rule A with phenyl, then workup; RDKit counts one stereocentre, reactants achiral", SEC_ALCOHOL),
         [("ketone", "CC(C)C(=O)c1ccccc1", "2-methyl-1-phenylpropan-1-one",
           "That still has a C=O. The Grignard adds to the C=O, and workup turns the oxygen into OH."),
          ("hydride", "CC(C)CO", "2-methylpropan-1-ol",
           "That is what hydride would make. The Grignard brings a phenyl, so the carbon gains C₆H₅, not H.")],
         concepts=("nucleophilic_addition_carbon", "prochirality_re_si"))


def quiz_b() -> None:
    """Stage B: u7-hydration, u7-acetal, u7-protect. Cyanohydrin and thioacetal (side quests) are not assumed."""
    q = QB

    # u7-qb-space-faces (L2, spaced from Stage A). The plan set it on propanal and HCN, but the cyanohydrin is a
    # side quest no spine lesson may assume, and u7-cyn-racemic already asks that pair. The same face idea on a
    # Stage B adduct: a hemiacetal.
    s = "CCCC=O"
    hemi = add(s, "[*]OC")
    n_iso = len(list(EnumerateStereoisomers(mol(hemi))))
    ask(q, "u7-qb-space-faces", "One CH₃OH adds to butanal. Count the stereoisomers of the hemiacetal that form.",
        [("two", "Two, one from each face", "C1 now holds H, OH, OCH₃ and propyl, four different groups. Methanol reaches the flat C=O from either face, so both mirror images form."),
         ("one", "One, a single hemiacetal", "One form would need one face blocked. Nothing in the flask is chiral, so both faces are reached equally."),
         ("none", "None, two oxygens rule it out", "The two oxygens differ, one OH and one OCH₃. With H and propyl as well, C1 holds four different groups.")],
        {"two": 2, "one": 1, "none": 0}, n_iso if centres(hemi) == 1 and outcome(hemi, s, "CO")[0] == "racemic" else 0, "two",
        "The new carbon carries H, OH, OCH₃ and a propyl, so it is a stereocentre. Methanol reaches the flat C=O equally from both faces, which gives the two enantiomers in equal amounts.",
        prov(f"rule A with methanol; RDKit finds one stereocentre and {n_iso} stereoisomers; reactants achiral", CH),
        lead(s, "butanal", "butanal + one CH₃OH"), level=2, concepts=("prochirality_re_si", "nucleophilic_addition_oxygen"))

    # u7-qb-acetal-stoich (L2): what the acetal costs and what it gives off, by atom balance.
    s = "CCCC=O"
    acetal = condense(s, "[*]OCC.[*]OCC")
    vals = {"two_w": balances([s, "CCO", "CCO"], [acetal, "O"]), "one_w": balances([s, "CCO"], [acetal, "O"]),
            "two": balances([s, "CCO", "CCO"], [acetal])}
    ask(q, "u7-qb-acetal-stoich", "Butanal becomes 1,1-diethoxybutane in ethanol and acid. Choose what that takes.",
        [("two_w", "Two CH₃CH₂OH in, one H₂O out", "Each ethanol puts one OCH₂CH₃ on the carbon, and the C=O oxygen leaves as water."),
         ("one_w", "One CH₃CH₂OH in, one H₂O out", "One ethanol only reaches the hemiacetal, with one OCH₂CH₃. The acetal carries two."),
         ("two", "Two CH₃CH₂OH in, nothing out", "The C=O oxygen is not in the acetal. It leaves as water, and taking that water out drives the reaction.")],
        vals, True, "two_w",
        "The acetal carbon holds two OCH₂CH₃ groups, one from each ethanol. The old C=O oxygen is gone, and it leaves as water: two ethanols in, one water out.",
        prov("rule C with two ethanols; RDKit atom balance over each choice", CH),
        pair(named(s, "butanal"), named(acetal, "1,1-diethoxybutane")), level=2, concepts=OXY)

    # u7-qb-hydrate-rank (L2). The plan asks for a sort ladder, but the sort beat has no hydrate criterion and adding
    # one is engine work; built as a pick that needs the whole order: name the one that comes second.
    trio = {"tfa": ("O=CC(F)(F)F", "2,2,2-trifluoroacetaldehyde", "Trifluoroethanal"),
            "prop": ("CCC=O", "propanal", "Propanal"), "pent": ("CCCC(C)=O", "pentan-2-one", "Pentan-2-one")}
    order = sorted(trio, key=lambda k: reactivity(trio[k][0]), reverse=True)
    keys = [reactivity(trio[k][0]) for k in order]
    second = trio[order[1]][0] if len(set(keys)) == 3 else None
    pick(q, "u7-qb-hydrate-rank", "Rank these by how much hydrate forms in water, most first. Pick the one in the middle.",
         [("prop", *trio["prop"][:2], trio["prop"][2],
           "Propanal has one alkyl group on its C=O carbon, so it forms more hydrate than the ketone. It has no halogens, so it forms less than trifluoroethanal."),
          ("tfa", *trio["tfa"][:2], trio["tfa"][2],
           "Three fluorines pull electron density off the carbonyl carbon, so this one forms the most hydrate. It goes first, not in the middle."),
          ("pent", *trio["pent"][:2], trio["pent"][2],
           "A ketone carbon carries two alkyl groups, which feed it electrons and crowd the hydrate. It forms the least, so it goes last.")],
         [second] if second else None, "prop",
         "Electron-withdrawing groups favour the hydrate and alkyl groups favour the C=O. So the order is trifluoroethanal, then propanal, then pentan-2-one, and propanal sits in the middle.",
         prov("halogens on the alpha carbon, then alkyl groups on C=O, counted for each", CH, "electron-withdrawing groups favour the hydrate"),
         lead("CCC=O", "propanal", "three carbonyls in water"), level=2, concepts=EWG,
         convention="electron-withdrawing groups favour the hydrate")

    # u7-qb-pg (L2): which conditions take a dioxolane off.
    s = "CCC1(C)OCCO1"
    back = [f for f in hydrolyse_acetal(s) if canon(f) != canon("OCCO")]
    ask(q, "u7-qb-pg", "Pick the conditions that turn 2-ethyl-2-methyl-1,3-dioxolane back into butan-2-one.",
        [("acid", "H₃O⁺, acid in water", "Acid protonates an acetal oxygen so it can leave. With water in excess the acetal falls apart to the ketone and the diol."),
         ("base", "NaOH in water, warm", "Base has no proton to put on an acetal oxygen, so nothing can leave. The acetal survives."),
         ("hyd", "NaBH₄, then water", "The acetal has no C=O for hydride to reach. It comes through unchanged.")],
        {"acid": canon(back[0]), "base": canon(s), "hyd": canon(s)}, canon(S["butanone"]), "acid",
        "An acetal comes off only in aqueous acid, which protonates one of its oxygens so it can leave. That is why it survives base and hydride and is used as a protecting group.",
        prov("rule H in aqueous acid; no rule applies in base or with hydride", CH, "acetals survive base and fall apart in aqueous acid"),
        pair(named(s, "2-ethyl-2-methyl-1,3-dioxolane"), named(S["butanone"], "butan-2-one", "butan-2-one, the target")),
        level=2, concepts=PROT, convention="acetals survive base and fall apart in aqueous acid")

    # u7-qb-arrows (L2): every step of acetal formation runs both ways.
    s = "COC1(OC)CCCC1"
    fwd = condense(S["cpn"], "[*]OC.[*]OC")
    back = hydrolyse_acetal(s)
    both = "all" if canon(fwd) == canon(s) and canon(S["cpn"]) in {canon(f) for f in back} else "none"
    ask(q, "u7-qb-arrows", "Acid makes 1,1-dimethoxycyclopentane, and acid in water takes it apart. Choose why.",
        [("all", "Every step can run both ways", "Each step of acetal formation is reversible. Take water out and the acetal builds up; add plenty of water and the same steps run back."),
         ("first", "Only the first addition can reverse", "The water-loss step reverses too: water adds back to the cation. If it did not, acid in water could not give the ketone back."),
         ("two", "Two different catalysts are at work", "H⁺ is the catalyst both times. What changes is how much water there is, and that sets the direction.")],
        {"all": "all", "first": "first", "two": "two"}, both, "all",
        "Acetal formation is a chain of reversible steps, each catalysed by acid. Removing water pulls it toward the acetal, and excess water pushes the same steps back to cyclopentanone and methanol.",
        prov("rule C on cyclopentanone gives the acetal, and rule H on the acetal gives cyclopentanone back", CH),
        structure(s, "1,1-dimethoxycyclopentane"), level=2, concepts=OXY)

    # u7-qb-space-grg (L2, spaced from Stage A): Grignard carboxylation inside a protection.
    s = "CC(=O)CCCBr"
    p1 = condense(s, "[*]OCCO[*]")
    nu = Chem.RWMol(mol(p1))
    br = [a.GetIdx() for a in nu.GetAtoms() if a.GetSymbol() == "Br"][0]
    nu.ReplaceAtom(br, Chem.Atom(0))
    acid_on = add("O=C=O", one(nu), site=(1, 0))
    final = [f for f in hydrolyse_acetal(acid_on) if canon(f) != canon("OCCO")]
    if canon(final[0]) != canon("CC(=O)CCCC(=O)O"):
        fail(f"u7-qb-space-grg: the route gives {final}, the plan says 5-oxohexanoic acid")
    pick(q, "u7-qb-space-grg", "5-Bromopentan-2-one: diol and H⁺, then Mg, then CO₂, then H₃O⁺. Pick the product.",
         [("key", final[0], "5-oxohexanoic acid", "5-Oxohexanoic acid",
           "The acetal hides the ketone while Mg makes the Grignard at C-Br and CO₂ adds one carbon as COO⁻. H₃O⁺ then gives the acid and takes the acetal off."),
          ("prot", acid_on, "4-(2-methyl-1,3-dioxolan-2-yl)butanoic acid", "Acid made, acetal still on",
           "H₃O⁺ is acid in water, which takes the acetal off in the same step that protonates the carboxylate."),
          ("short", "CC(=O)CCC(=O)O", "4-oxopentanoic acid", "4-Oxopentanoic acid",
           "That has five carbons. CO₂ adds a sixth, as the COOH, where the Br was.")],
         final, "key",
         "Without the acetal the Grignard would attack its own ketone. Protected, it adds to CO₂ instead, one new carbon, and the aqueous acid workup both protonates the carboxylate and removes the acetal.",
         prov("rule C with the diol, Br to MgBr, rule A on CO2, then rule H, applied in turn", CH,
              "acetals survive Grignard reagents and fall apart in aqueous acid"),
         lead(s, "5-bromopentan-2-one", "5-bromopentan-2-one, four steps"), level=2, concepts=("protecting_group_strategy", "nucleophilic_addition_carbon"),
         convention="acetals survive Grignard reagents and fall apart in aqueous acid")

    # u7-qb-synth (L3 FB). The plan asks for a typed route; the game has no typed synthesis beat, so the student
    # draws the end product of protect, react, deprotect instead (the drawing tool grades it).
    s = "CCOC(=O)c1cccc(C(C)=O)c1"
    step1 = condense(s, "[*]OCCO[*]")
    step2 = [f for f in lialh4(step1) if canon(f) != canon("CCO")]
    step3 = [f for f in hydrolyse_acetal(step2[0]) if canon(f) != canon("OCCO")]
    draw(q, "u7-qb-synth", "Ethyl 3-acetylbenzoate: diol and H⁺, then LiAlH₄, then H₃O⁺. Draw the product.",
         "Draw only the final organic product.",
         structure(s, "ethyl 3-acetylbenzoate", "ethyl 3-acetylbenzoate, three steps"),
         step3[0], "1-[3-(hydroxymethyl)phenyl]ethan-1-one",
         "The diol hides the ketone as an acetal. LiAlH₄ then reduces only the ester, to CH₂OH, and H₃O⁺ takes the acetal off, giving the ketone back.",
         "Keep the ketone. Turn only the ester into CH₂OH.",
         "Protect, react, deprotect: the ketone sits as an acetal while LiAlH₄ reduces the ester, then aqueous acid restores the C=O. The two groups are meta on a ring, so no ring can close between them.",
         prov("rule C with the diol, rule R with LiAlH4, rule H, applied in turn; the groups are meta on a benzene ring, so no lactol can close", CH,
              "acetals survive LiAlH4 and fall apart in aqueous acid"),
         [("both", "CC(O)c1cccc(CO)c1", "1-[3-(hydroxymethyl)phenyl]ethan-1-ol",
           "Both C=O groups were reduced, as if the ketone had no acetal on it. The acetal hides the ketone from LiAlH₄."),
          ("still", step2[0], "[3-(2-methyl-1,3-dioxolan-2-yl)phenyl]methanol",
           "The acetal is still on. H₃O⁺ in the last step takes it off and gives the ketone back.")],
         concepts=PROT)


def quiz_c() -> None:
    """Stage C: u7-imine, u7-enamine, u7-to-ch2. Derivative tests and aldehyde oxidation (side quests) are not assumed."""
    q = QC

    # u7-qc-amine-class (L2): 1, 2 or 3 degree amine on one ketone.
    s = S["cpn"]
    got = tuple(amine_result(s, a) for a in ("CN", "CNC", "CN(C)C"))
    ask(q, "u7-qc-amine-class", "Cyclopentanone meets CH₃NH₂, (CH₃)₂NH or (CH₃)₃N with acid. Match each to its result.",
        [("right", "Imine, enamine, no product", "CH₃NH₂ has two N-H, so N can end up double bonded to C. (CH₃)₂NH has one, so the last H leaves from carbon and C=C forms. (CH₃)₃N has none."),
         ("swap", "Enamine, imine, no product", "A C=N needs the nitrogen to lose two H. Only CH₃NH₂ has two N-H, so it is the one that gives the imine."),
         ("all", "Imine, enamine, enamine", "(CH₃)₃N has no N-H at all, so it cannot lose the proton either path needs, and no stable product forms.")],
        {"right": ("imine", "enamine", "none"), "swap": ("enamine", "imine", "none"), "all": ("imine", "enamine", "enamine")}, got, "right",
        "Count the N-H. Two lets the nitrogen form C=N, an imine. One means the final H comes off the next carbon, giving C=C, an enamine. None means the amine adds and can go no further.",
        prov("rule C with the primary amine, rule E with the secondary, and no N-H on the tertiary", CH),
        lead(s, "cyclopentanone", "cyclopentanone + three amines"), level=2, concepts=NIT)

    # u7-qc-mech (L2). The plan's u7-qc-mech-order is a sort of the imine steps; a step order is authored, not
    # derived, and the sort beat has no mechanism criterion, so the mechanism slot asks for the intermediate instead.
    nu = as_nu("CCN", "[NX3;H2]")
    carb = add(s, nu)
    pick(q, "u7-qc-mech", "Cyclopentanone and CH₃CH₂NH₂ give an imine. Pick the intermediate that loses water.",
         [("carb", carb, "1-(ethylamino)cyclopentan-1-ol", "N and OH on one carbon",
           "N adds to the C=O carbon and proton transfers leave N-H and O-H on that carbon. Acid then turns the OH into water, which leaves."),
          ("hyd", "OC1(O)CCCC1", "cyclopentane-1,1-diol", "The hydrate",
           "The hydrate comes from water, not from the amine. The nitrogen must be bonded to the carbon before water leaves."),
          ("enam", "CCNC1=CCCC1", "N-ethylcyclopent-1-en-1-amine", "N on a C=C",
           "This has already lost water, so it comes after that step, not before it.")],
         [carb], "carb",
         "The amine adds to the C=O just as water does to make a hydrate. After proton transfers, N and OH sit on the same carbon. Acid protonates that OH, water leaves, and the C=N forms.",
         prov("rule A with the amine's nitrogen as the nucleophile; the hydrate and enamine drawn for comparison", CH),
         lead(s, "cyclopentanone", "cyclopentanone + CH₃CH₂NH₂"), level=2, concepts=NIT)

    # u7-qc-space-u3-ch2 (L2, spaced from Unit 3): same error, new costume.
    import u3_pools as u3  # Unit 3's Friedel-Crafts rule, imported unchanged
    bz = "c1ccccc1"
    acyl = u3.attach(bz, u3.ring_sites(bz)[0], "C(=O)CCC")
    via_wk = to_ch2(acyl)
    via_alk = u3.fc_alkylation(bz, "CCCCCl")
    target = "CCCCc1ccccc1"
    why = "shift" if canon(via_wk) == canon(target) and canon(via_alk) != canon(target) else "none"
    ask(q, "u7-qc-space-u3-ch2", "To make butylbenzene, the route acylates, then uses H₂NNH₂ and KOH. Choose why.",
        [("shift", "1-Chlorobutane would give a shifted chain", "Its cation shifts to the secondary carbon (Unit 3), so alkylation gives mainly (butan-2-yl)benzene. The acylium ion does not shift, and Wolff-Kishner then takes C=O to CH₂."),
         ("fast", "Acylation is the faster reaction", "Speed is not the point. The straight chain survives only on the acyl route, because an acylium ion does not rearrange."),
         ("none", "Benzene does not react with 1-chlorobutane", "It does react with AlCl₃ present, but the cation rearranges first, so the chain arrives branched.")],
        {"shift": "shift", "fast": "fast", "none": "none-reacts"}, why, "shift",
        "Two units, one trap. A primary cation shifts to a secondary one before it reaches the ring, which is Unit 3's rearrangement. An acyl group goes on unchanged, and Wolff-Kishner then turns its C=O into CH₂, so the chain stays straight.",
        prov(f"u3_pools.fc_alkylation gives {canon(via_alk)}; acylation then this unit's to-CH2 rule gives {canon(via_wk)}", CH),
        pair(named(target, "butylbenzene", "butylbenzene, the target"), named(via_alk, "(butan-2-yl)benzene", "from 1-chlorobutane and AlCl₃")),
        level=2, concepts=("carbocation_rearrangement", "oxidation_state_ladder"))

    # u7-qc-retro (L2). The plan's u7-qc-ph turns on imine formation being fastest near pH 4 to 5, which no u7-imine
    # pool item teaches, so it is held. In its slot: run an enamine backwards to its carbonyl.
    en = "CC(C)=CN1CCCC1"
    back = [f for f in hydrolyse_enamine(en) if canon(f) != canon("C1CCNC1")]
    pick(q, "u7-qc-retro", "This enamine came from pyrrolidine and one carbonyl. Pick the carbonyl.",
         [("key", "CC(C)C=O", "2-methylpropanal", "2-Methylpropanal",
           "Put the C=O back where N sits and give the far alkene carbon its H back. N sat on a CH, so the carbonyl is an aldehyde with two methyls next door."),
          ("ace", "CC(C)=O", "propan-2-one", "Propanone",
           "Propanone's enamine has N on a carbon that also holds a methyl, with CH₂ at the far end. Here N sits on a CH."),
          ("but", "CCCC=O", "butanal", "Butanal",
           "Butanal's chain is straight, so its enamine would end CH=CHCH₂CH₃. This one has two methyls on the far alkene carbon.")],
         back, "key",
         "Run enamine formation backwards: water puts the C=O back on the carbon that holds N, and the other alkene carbon takes back its H. That carbon holds two methyls, so the carbonyl is 2-methylpropanal.",
         prov("rule H on the enamine", CH),
         structure(en, "1-(2-methylprop-1-en-1-yl)pyrrolidine", "the enamine"), level=2, concepts=NIT)

    # u7-qc-ch2-choice (L2): Clemmensen against Wolff-Kishner with an acid-sensitive group on board.
    s = "CC(=O)CCC(OC)OC"
    wk = to_ch2(s)
    clem = [f for f in hydrolyse_acetal(wk) if canon(f) != canon("CO")]
    ask(q, "u7-qc-ch2-choice", "Take the ketone of 5,5-dimethoxypentan-2-one to CH₂ and keep the acetal. Pick the method.",
        [("wk", "H₂NNH₂, KOH, heat", "Wolff-Kishner runs in base, and an acetal survives base. The ketone goes to CH₂ and the acetal stays."),
         ("clem", "Zn(Hg), HCl, heat", "Clemmensen runs in hot aqueous acid, which takes the acetal off too."),
         ("hyd", "NaBH₄ in methanol", "NaBH₄ stops at the alcohol, CH-OH. It never reaches CH₂.")],
        {"wk": canon(wk), "clem": canon(clem[0]), "hyd": canon(reduce_co(s))}, canon(wk), "wk",
        "Both Clemmensen and Wolff-Kishner take C=O to CH₂. The rest of the molecule decides: an acetal falls apart in acid and survives base, so the basic Wolff-Kishner is the one to use.",
        prov("to-CH2 rule on the ketone; rule H on the acetal in acid; rule R for NaBH4", CH, "acetals survive base and fall apart in aqueous acid"),
        pair(named(s, "5,5-dimethoxypentan-2-one"), named(wk, "1,1-dimethoxypentane", "1,1-dimethoxypentane, the target")),
        level=2, concepts=("oxidation_state_ladder", "protecting_group_strategy"), convention="acetals survive base and fall apart in aqueous acid")

    # u7-qc-space-acetal (L2, spaced from Stage B): an acetal and an imine in one molecule, in aqueous acid. The
    # plan's NaBH4 half would reduce the imine (reductive amination, Unit 10), so only the acid half is asked.
    im = condense("CC(=O)CCC1OCCO1", as_nu("CCCN", "[NX3;H2]"))
    a = [f for f in hydrolyse_imine(im) if canon(f) != canon("CCCN")]
    both = [f for f in hydrolyse_acetal(a[0]) if canon(f) != canon("OCCO")]
    pick(q, "u7-qc-space-acetal", "This imine also carries an acetal. Pick what you isolate after H₃O⁺ and water.",
         [("both", "CC(=O)CCC=O", "4-oxopentanal", "4-Oxopentanal",
           "Aqueous acid cuts both: the C=N goes back to C=O, and the acetal gives back its aldehyde."),
          ("imine", "CC(=O)CCC1OCCO1", "4-(1,3-dioxolan-2-yl)butan-2-one", "Ketone back, acetal kept",
           "The acetal falls apart in aqueous acid too, the same conditions that cut the C=N."),
          ("acetal", "CCCN=C(C)CCC=O", "4-(propylimino)pentanal", "Aldehyde back, imine kept",
           "The C=N is cut by aqueous acid as well. Water adds to it and propylamine leaves.")],
         both, "both",
         "Imines and acetals are both made by losing water, and both come apart when acid and plenty of water push those steps back. One flask of H₃O⁺ undoes both.",
         prov("rule H on the imine, then rule H on the acetal", CH, "acetals survive base and fall apart in aqueous acid"),
         structure(im, "4-(1,3-dioxolan-2-yl)-N-propylbutan-2-imine", "the imine"), level=2, concepts=("nucleophilic_addition_nitrogen", "protecting_group_strategy"),
         convention="acetals survive base and fall apart in aqueous acid")

    # u7-qc-draw (L3 FB): draw an enamine.
    s = S["pent3"]
    ens = enamines(s, as_nu("C1CCNC1", "[NX3;H1]"))
    if len(ens) != 1:
        fail(f"u7-qc-draw: pentan-3-one should give one constitutional enamine, got {ens}")
    draw(q, "u7-qc-draw", "Draw the enamine pentan-3-one gives with pyrrolidine, acid, and water removed.",
         "E and Z are not graded.",
         structure(s, "pentan-3-one", "pentan-3-one + pyrrolidine"),
         ens[0], "1-(pent-2-en-3-yl)pyrrolidine",
         "Pyrrolidine's N bonds to the old C=O carbon and the oxygen leaves as water. With no N-H left, an H leaves from the next carbon, so the C=C sits beside the N.",
         "N on the old C=O carbon, and a C=C from that carbon to its neighbour.",
         "A secondary amine has one N-H. After the oxygen leaves as water, the last proton must come from an alpha carbon, which puts a C=C next to the nitrogen. Both alpha carbons of pentan-3-one are alike, so there is one enamine.",
         prov("rule E: one product per alpha carbon with an H; RDKit finds one", CH),
         [("hemi", "CCC(O)(CC)N1CCCC1", "3-(pyrrolidin-1-yl)pentan-3-ol",
           "That still has its OH. Acid turns it into water, which leaves, and an H leaves from the next carbon to make the C=C."),
          ("far", "C=CC(CC)N1CCCC1", "1-(pent-1-en-3-yl)pyrrolidine",
           "Here the C=C does not touch the carbon holding N. In an enamine the N sits on one end of the C=C.")],
         concepts=NIT)


def quiz_d() -> None:
    """Stage D: u7-wittig, u7-12v14, u7-synthesis. HWE and Baeyer-Villiger (side quests) are not assumed."""
    q = QD

    # u7-qd-wittig-retro (L2).
    tg = "C(=C1CCCC1)c1ccccc1"
    pairs = {"key": (S["cpn"], "Cc1ccccc1"), "hex": (S["chx"], "Cc1ccccc1"), "ald": (S["phcho"], "C")}
    ask(q, "u7-qd-wittig-retro", "Pick the pair that makes benzylidenecyclopentane by a Wittig reaction.",
        [("key", "Cyclopentanone and Ph₃P=CHC₆H₅", "The ylide's CHC₆H₅ takes the place of the ketone's O, so the C=C joins the ring carbon to the benzyl carbon."),
         ("hex", "Cyclohexanone and Ph₃P=CHC₆H₅", "Right ylide, wrong ring: this gives benzylidenecyclohexane, a six-membered ring."),
         ("ald", "Benzaldehyde and Ph₃P=CH₂", "This swaps benzaldehyde's O for CH₂ and gives ethenylbenzene. No cyclopentane ring comes in.")],
        {k: canon(wittig(c, y)) for k, (c, y) in pairs.items()}, canon(tg), "key",
        "Cut the C=C in two. One half came from the carbonyl and the other from the ylide. Cyclopentanone with the benzyl ylide works; so would benzaldehyde with the cyclopentylidene ylide, which is not offered here.",
        prov("rule C (Wittig) on each pair; only one gives the target", "ch. 19, section 19.11"),
        lead(tg, "benzylidenecyclopentane", "the target"), level=2, concepts=NUC)

    # u7-qd-space-dh (L2, spaced from Stage A and Unit 5): E1 after a Grignard, against the Wittig.
    s = S["cpn"]
    alc = grignard(s, "C")
    alkenes = e1_alkenes(alc)
    best = max(alkenes.values())
    major = [k for k, v in alkenes.items() if v == best]
    exo = wittig(s, "C")
    if canon(exo) not in alkenes or len(alkenes) != 2:
        fail(f"u7-qd-space-dh: E1 set {alkenes}, Wittig {exo}")
    pick(q, "u7-qd-space-dh", "Cyclopentanone takes CH₃MgBr, H₃O⁺, then hot H₂SO₄. Pick the main alkene.",
         [("endo", "CC1=CCCC1", "1-methylcyclopent-1-ene", "1-Methylcyclopentene",
           "E1 loses water to give a cation, then an H leaves to make the more substituted C=C (Unit 5). This one carries three carbons."),
          ("exo", exo, "methylidenecyclopentane", "Methylenecyclopentane",
           "This C=C carries only two carbons, so E1 makes less of it. Ph₃P=CH₂ on cyclopentanone gives it alone, which is why the Wittig is used for it."),
          ("ol", alc, "1-methylcyclopentan-1-ol", "1-Methylcyclopentanol",
           "That is the alcohol after step 2. Hot H₂SO₄ then takes water out of it.")],
         major if len(major) == 1 else None, "endo",
         "The Grignard and workup give 1-methylcyclopentanol. Hot acid removes water by E1, and the main alkene is the one with more carbons on its C=C. A Wittig, by contrast, puts the C=C exactly where the C=O was.",
         prov(f"rule A, then Unit 5's E1: RDKit enumerates both alkenes, carbons on the C=C {sorted(alkenes.values())}", CH,
              "E1 gives mainly the more substituted alkene (Unit 5)"),
         lead(s, "cyclopentanone", "cyclopentanone, three steps"), level=2, concepts=("nucleophilic_addition_carbon", "multistep_synthesis"),
         convention="E1 gives mainly the more substituted alkene (Unit 5)")

    # u7-qd-12v14-pair (L2): one enone, Grignard against cuprate.
    en = "CC=CC(C)=O"
    g12 = grignard(en, "CC")
    c14 = conj(en, "[*]CC")
    ask(q, "u7-qd-12v14-pair", "Pent-3-en-2-one takes CH₃CH₂MgBr or (CH₃CH₂)₂CuLi, then H₃O⁺. Match the products.",
        [("gx", "Grignard gives X, cuprate gives Y", "The Grignard adds to the C=O carbon and leaves the C=C, which is X. The cuprate adds to the far alkene carbon and keeps the C=O, which is Y."),
         ("gy", "Grignard gives Y, cuprate gives X", "This is the swap. A Grignard is a hard nucleophile and goes 1,2, straight to the C=O. Cuprates go 1,4."),
         ("both", "Both give Y", "Only the cuprate adds 1,4. The Grignard goes to the C=O carbon, so its product keeps the C=C.")],
        {"gx": (canon(g12), canon(c14)), "gy": (canon(c14), canon(g12)), "both": (canon(c14), canon(c14))},
        (canon(g12), canon(c14)), "gx",
        "Same enone, two sites. The Grignard adds 1,2, to the C=O carbon, giving the alcohol X. The cuprate adds 1,4, to the far end of the C=C, and the C=O comes back as a ketone, Y.",
        prov("rule A (1,2) and rule K (1,4) on the enone", "ch. 19, section 19.13", "hard nucleophiles add 1,2, cuprates 1,4"),
        pair(named(g12, "3-methylhex-4-en-3-ol", "X, 3-methylhex-4-en-3-ol"), named(c14, "4-methylhexan-2-one", "Y, 4-methylhexan-2-one")),
        level=2, concepts=CONJ, convention="hard nucleophiles add 1,2, cuprates 1,4")

    # u7-qd-start (L2, F16 sub-form 3): give the starting material.
    tg = "CC1CCC(=O)C1"
    cands = {"key": ("O=C1C=CCC1", "cyclopent-2-en-1-one", "Cyclopent-2-en-1-one"),
             "sat": (S["cpn"], "cyclopentanone", "Cyclopentanone"),
             "far": ("O=C1CC=CC1", "cyclopent-3-en-1-one", "Cyclopent-3-en-1-one")}

    def via_cuprate(smi: str) -> str:
        try:
            return canon(conj(smi, "[*]C"))
        except ValueError:
            return canon(smi)

    pick(q, "u7-qd-start", "(CH₃)₂CuLi, then H₃O⁺, gave 3-methylcyclopentan-1-one. Pick the start.",
         [("key", *cands["key"][:2], cands["key"][2],
           "The C=C sits next to the C=O, so the cuprate adds its methyl to the far alkene carbon, C3, and the C=O stays."),
          ("sat", *cands["sat"][:2], cands["sat"][2],
           "Cyclopentanone has no C=C. A cuprate needs one beside the C=O to add 1,4."),
          ("far", *cands["far"][:2], cands["far"][2],
           "This C=C is one carbon too far from the C=O, so it is not conjugated and the cuprate has no 1,4 path.")],
         [c for c, _, _ in cands.values() if via_cuprate(c) == canon(tg)], "key",
         "Work backwards from a 1,4 addition: the new methyl sits on C3, two carbons from the C=O, so the start had a C=C between C2 and C3. That is cyclopent-2-en-1-one.",
         prov("rule K with methyl on each candidate; only the conjugated enone gives the target", "ch. 19, section 19.13", "cuprates add 1,4"),
         lead(tg, "3-methylcyclopentan-1-one", "the product"), level=2, concepts=("conjugate_addition", "multistep_synthesis"),
         convention="cuprates add 1,4")

    # u7-qd-space-imine (L2, spaced from Stage C): cut a C=N, then use the carbonyl in a Wittig.
    im = "CN=Cc1ccccc1"
    ald = [f for f in hydrolyse_imine(im) if canon(f) != canon("CN")]
    alkene = wittig(ald[0], "C")
    pick(q, "u7-qd-space-imine", "This imine goes into H₃O⁺, then its carbonyl meets Ph₃P=CH₂. Pick the end product.",
         [("sty", alkene, "ethenylbenzene", "Ethenylbenzene",
           "Acid and water cut the C=N back to benzaldehyde. The ylide then swaps that O for CH₂."),
          ("ald", ald[0], "benzaldehyde", "Benzaldehyde",
           "That is the product of step 1. The Wittig then turns its C=O into C=CH₂."),
          ("imine", im, "N-methyl-1-phenylmethanimine", "The imine, unchanged",
           "Aqueous acid cuts a C=N: water adds and methylamine leaves, giving the C=O the ylide needs.")],
         [alkene], "sty",
         "Step 1 runs imine formation backwards: H₃O⁺ hydrolyses the imine to benzaldehyde and methylamine. Step 2 is a Wittig on that aldehyde, which puts C=CH₂ where the C=O was.",
         prov("rule H on the imine, then rule C (Wittig) on the aldehyde", CH),
         structure(im, "N-methyl-1-phenylmethanimine", "the imine, two steps"), level=2, concepts=("nucleophilic_addition_nitrogen", "multistep_synthesis"))

    # u7-qd-carbons (L2): the course's carbon rule.
    tg = "CCCC(C)(O)c1ccccc1"
    cand = {"k8": (S["acph"], "acetophenone", "Acetophenone, add propyl"),
            "k10": ("CCCC(=O)c1ccccc1", "1-phenylbutan-1-one", "1-Phenylbutan-1-one, add methyl"),
            "k5": ("CCCC(C)=O", "pentan-2-one", "Pentan-2-one, add phenyl")}
    reach = {k: any(canon(grignard(s, r)) == canon(tg) for r in ("C", "CCC", "c1ccccc1")) for k, (s, _, _) in cand.items()}
    if not all(reach.values()):
        fail(f"u7-qd-carbons: not every start reaches the target with one Grignard: {reach}")
    bars = [k for k, (s, _, _) in cand.items() if not 2 * carbons(s) > carbons(tg)]
    pick(q, "u7-qd-carbons", "Each start reaches 2-phenylpentan-2-ol with one Grignard. Pick the start the course bars.",
         [("k5", cand["k5"][0], cand["k5"][1], cand["k5"][2],
           f"Pentan-2-one has {carbons(cand['k5'][0])} of the target's {carbons(tg)} carbons, fewer than half. The reagent would be doing most of the building."),
          ("k8", cand["k8"][0], cand["k8"][1], cand["k8"][2],
           f"Acetophenone brings {carbons(cand['k8'][0])} of the {carbons(tg)} carbons, most of the product, so the route is allowed."),
          ("k10", cand["k10"][0], cand["k10"][1], cand["k10"][2],
           f"This start brings {carbons(cand['k10'][0])} of the {carbons(tg)} carbons, so it supplies most of the product and is allowed.")],
         [cand[k][0] for k in bars] if len(bars) == 1 else None, "k5",
         "All three routes work as chemistry. On the course's synthesis page, though, the starting material must supply most of the product's carbons, and pentan-2-one brings fewer than half.",
         prov("rule A shows all three starts reach the target; RDKit counts each start's carbons against the target's", CH,
              "the course outline's synthesis rule: in Acts 2 and 3 the starting material supplies the majority of the product's carbons"),
         lead(tg, "2-phenylpentan-2-ol", "the target, 2-phenylpentan-2-ol"), level=2, concepts=SYN,
         convention=f"{OUTLINE}: the starting material supplies the majority of the product's carbons (Acts 2 and 3)")

    # u7-qd-synth (L3 FB). The plan asks for a typed three-step route with workup; there is no typed synthesis beat,
    # so the student runs the three steps and draws the end product.
    s = "CCCCC=O"
    ans = run_route(s, ["RMgBr:c1ccccc1", "H3O+", "PCC"])
    draw(q, "u7-qd-synth", "Pentanal: 1. C₆H₅MgBr 2. H₃O⁺ 3. PCC. Draw the final product.",
         "Draw only the final organic product.",
         structure(s, "pentanal", "pentanal, three steps"),
         ans, "1-phenylpentan-1-one",
         "The phenyl adds to the aldehyde carbon, workup gives the secondary alcohol, and PCC turns that CH-OH into a ketone.",
         "Add the phenyl to the C=O carbon first, then turn the new OH into C=O.",
         "Each step needs what the one before made. The Grignard needs the aldehyde's C=O, workup makes 1-phenylpentan-1-ol, and PCC oxidises that secondary alcohol to the ketone.",
         prov("each step run through rule A, protonation and Unit 5's alcohol oxidation", CH),
         [("alc", "CCCCC(O)c1ccccc1", "1-phenylpentan-1-ol",
           "That is the product after step 2. PCC then turns the CH-OH into C=O."),
          ("acid", "CCCCC(=O)O", "pentanoic acid",
           "PCC never meets pentanal here. The Grignard adds first, and PCC oxidises the alcohol it leaves.")],
         concepts=SYN)

    # u7-qd-draw (L3 FB): the cuprate product.
    s = "CC(=O)C=Cc1ccccc1"
    ans = conj(s, "[*]C")
    draw(q, "u7-qd-draw", "Draw what (CH₃)₂CuLi, then H₃O⁺, makes from 4-phenylbut-3-en-2-one.",
         "Find the C=C next to the C=O first.",
         structure(s, "4-phenylbut-3-en-2-one", "4-phenylbut-3-en-2-one + (CH₃)₂CuLi"),
         ans, "4-phenylpentan-2-one",
         "The cuprate adds its methyl to the far alkene carbon, the one holding the phenyl. The C=C is used up and the C=O comes back as a ketone.",
         "Put the methyl on the carbon that holds the phenyl, keep the C=O, and remove the C=C.",
         "A cuprate is a soft nucleophile and adds 1,4: its methyl bonds to the far end of the C=C, the enolate takes a proton at workup, and the keto form wins. The C=O stays; the C=C is gone.",
         prov("rule K with methyl; the keto form drawn", "ch. 19, section 19.13", "cuprates add 1,4"),
         [("12", "CC(C)(O)C=Cc1ccccc1", "2-methyl-4-phenylbut-3-en-2-ol",
           "That is 1,2 addition, the Grignard pattern. A cuprate adds to the far end of the C=C."),
          ("keep", "CC(=O)C=C(C)c1ccccc1", "4-phenylpent-3-en-2-one",
           "The C=C is gone after a 1,4 addition: the methyl and an H add across it, and the C=O stays.")],
         concepts=CONJ)


def check_quizzes() -> None:
    """The plan's quiz rules: sizes, every item at L2 or L3, no brief on an MCQ, and a production item last."""
    for node, size in QUIZ_SIZES.items():
        pool = POOLS.get(node, [])
        if len(pool) != size:
            fail(f"{node}: {len(pool)} items, the plan's size is {size}")
        for e in pool:
            item = e.get("item", {})
            beat = item.get("beat", {})
            if beat and min(beat.get("levels", [0])) < 2:
                fail(f"{e.get('id')}: a quiz item below level 2")
            if item.get("kind") == "mcq" and "brief" in beat:
                fail(f"{e.get('id')}: a quiz MCQ with a hint")
        if pool and pool[-1].get("item", {}).get("kind") != "draw":
            fail(f"{node}: does not end on a drawing")


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

def build() -> None:
    # 30 Nov 2026: the plan's four stages in order, each closed by its quiz; side quests after their stage.
    # Stage A
    node_mechanism()
    node_naming()
    node_grignard()
    node_hydride()
    node_faces()
    node_mpv()
    node_cannizzaro()
    quiz_a()
    # Stage B
    node_hydration()
    node_acetal()
    node_protect()
    node_cyanohydrin()
    node_thioacetal()
    quiz_b()
    # Stage C
    node_imine()
    node_enamine()
    node_to_ch2()
    node_derivatives()
    node_ald_to_acid()
    quiz_c()
    # Stage D
    node_wittig()
    node_12v14()
    node_synthesis()
    node_hwe()
    node_bv()
    quiz_d()
    # 5 Dec 2026 (orgo2-dec04, piece units-6-7): the faces worked example and drawing, route questions.
    import u7_dec04
    u7_dec04.build_all(sys.modules[__name__])
    check_quizzes()
    check_names()
    # Round 3 (10 Dec 2026, orgo2-dec04 units-6-7): the synthesis lesson is the unit's capstone and carries
    # eight route questions (Chad's Wittig and imine retrosyntheses added), so it may hold 14.
    cap = {"u7-synthesis": 14}
    for node, entries in POOLS.items():
        if not 6 <= len(entries) <= cap.get(node, 12):
            fail(f"{node}: {len(entries)} items, outside 6 to {cap.get(node, 12)}")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")
    u7_dec04.finish(sys.modules[__name__])


HEADER = '''/**
 * Unit 7 (aldehydes and ketones: nucleophilic addition) problem pools, a DRAFT.
 * GENERATED by scripts/u7_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (graph edits for
 * addition, condensation, hydrolysis, reduction, 1,4-addition, Baeyer-Villiger
 * and Cannizzaro; RDKit atom balance for byproducts; every name read back by
 * OPSIN), and the script refuses to write this file when an authored key
 * disagrees with what it derived. Where an answer rests on an authored
 * convention RDKit cannot check (hard 1,2 against soft 1,4, migratory
 * aptitude, E-selective HWE, which carbonyl is more reactive), the entry's
 * provenance says so.
 *
 * Every pool here is a LESSON pool: MCQs join the node's recognise step, and
 * the few ladders and match boards fill the lesson's order and connect slots
 * (beats/template.ts planLesson). Ladders are built with createProblem and
 * createOrderingAnswer exactly as content/u5/pools.ts does; match boards go
 * through buildMatchBoard, so a bad board throws at import time.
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
    return body.replace('"u5-pool"', '"u7-pool"')


def ts(value) -> str:
    return json.dumps(pretty(value), ensure_ascii=False, indent=2)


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
    out += emit_table("U7_POOLS", list(POOLS), "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U7_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U7_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    import u7_dec04
    out.append("/** The unit exam's sources, one list per stage, in lists beats/practice/pools.ts interleaves (UNIT-7-PLAN; scripts/u7_dec04.py). */")
    out.append("export const U7_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u7_dec04.EXAM_SOURCES) + ");\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U7_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def report_disagreements() -> None:
    """Where RDKit's own numbers and the textbook convention part ways, printed for the owner report."""
    trio = [("formaldehyde", S["hcho"]), ("acetaldehyde", S["mecho"]), ("acetone", S["acetone"])]
    by_gasteiger = [n for n, _ in sorted(trio, key=lambda t: -gasteiger_c(t[1]))]
    by_convention = [n for n, _ in sorted(trio, key=lambda t: reactivity(t[1]), reverse=True)]
    print("carbonyl C Gasteiger charge: " + ", ".join(f"{n} {gasteiger_c(s):.4f}" for n, s in trio))
    if by_gasteiger != by_convention:
        print(f"DISAGREES: Gasteiger order {by_gasteiger}, convention order {by_convention}")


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
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
