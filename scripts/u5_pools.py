"""
Unit 5 (alcohols, diols, ethers and epoxides) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u5_pools.py
Writes:  src/game/content/u5/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u4_pools.py: the figure, naming, entry and emit helpers are
copied from it, with one addition: figures now draw wedge and hash bonds
(RDKit's WedgeMolBonds) so a stereo answer is never shown flat. Every entry is
`placeholder: true`.

THE MODEL. Check these rules, not the hundred answers. Each is applied by a
graph edit on RDKit molecules; the script never types a product.

S. Activation then SN2 (PBr3, Appel, a tosylate plus a nucleophile): the
   leaving group comes off the C-O carbon and the nucleophile bonds there.
   Stereo is built in 3D: the carbon is pushed through the plane of its other
   three groups and the nucleophile placed behind it, then RDKit reads the
   configuration back from the coordinates (AssignStereochemistryFrom3D).

T. Sulfonylation, silylation and alkylation on O (TsCl, MsCl, TBSCl, NaH then
   CH3I or BnBr): only the O-H changes, so the stereo tag on carbon is carried.

C. Cations (HX, acid dehydration, acid-catalysed ether formation): a cation
   forms on the carbon that loses water and moves once if a neighbouring H
   (first choice) or methyl moving over leaves a carbon with more carbon
   neighbours. Carbon-neighbour count is the computed stand-in for cation
   stability. E1 products are enumerated from the final cation and the one
   with most carbons on the C=C is taken (Zaitsev, a convention). POCl3 and
   pyridine run the same enumeration with no cation and so no shift.

O. Oxidation: a mild oxidant (PCC, Dess-Martin, Swern, TEMPO) moves a C-OH
   carbon that holds an H up one level; a strong aqueous one (Jones) takes a
   primary alcohol on to the acid. No H on the carbon, no reaction. Which
   reagent belongs to which group is the course's own equivalence table
   (documentation/COURSE-OUTLINE-ORGO2.md section 6), a convention.

W. Williamson: the halide carbon must be sp3 and methyl or primary; any
   alkoxide will do. A tertiary halide gives the E2 alkene instead.

E. Epoxides. Formation and dihydroxylation are built in 3D: O or OH groups
   placed on one face (syn) or opposite faces (anti) of the C=C, both faces
   run, so the product SET comes out and meso versus racemic is read by
   comparing each product with its mirror image. Opening: under acid the
   nucleophile takes the carbon with more carbon neighbours, under base the
   one with fewer, always from behind (3D placement as in rule S).

M. Alkoxymercuration: OR to the alkene carbon with more carbon neighbours,
   H to the other, no shift. The acid-catalysed version runs rule C's shift.

X. Ether cleavage with HX: one equivalent cuts the C-O bond to a tertiary
   carbon (SN1) or else the one to the least substituted carbon (SN2); an
   aryl C-O never breaks; excess HX cuts every sp3 C-O and turns each alcohol
   so formed into the halide.

D. HIO4: the C-C bond between two C-OH carbons is cut and each becomes C=O.

R. Pinacol: the OH whose carbon has more carbon neighbours leaves; one group
   on the other carbon moves over and that carbon's OH becomes C=O. The
   script refuses a case where groups of two kinds could move (migratory
   aptitude is a convention RDKit cannot derive).

Mass balance. Where an item asks for byproducts (SOCl2, Appel, Swern), the
right set is the only one whose atoms and charge balance, counted by RDKit.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing. Stereo names are found the same way: each R/S
combination is read by OPSIN and the one that matches the drawing is kept.

CHECK SOURCES, never adapted: OpenStax Organic Chemistry (CC BY-NC-SA 4.0)
sections 8.7, 8.8, 17.6 to 17.8 and 18.2 to 18.8 are NAMED as the check for
each entry. They were not read in this drafting run: the check is owed, and
the owner report says so.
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
OUT = REPO / "src" / "game" / "content" / "u5" / "pools.ts"

SCRIPT = "scripts/u5_pools.py"


def read_pka_table() -> dict[str, float]:
    """The course pKa ladder, read from packages/curriculum/src/pka.ts (never typed here)."""
    src = (REPO / "packages" / "curriculum" / "src" / "pka.ts").read_text(encoding="utf-8")
    rows = re.findall(r'id: "(\w+)",\s*label: "[^"]*",\s*pka: (-?[\d.]+),', src)
    if len(rows) < 10:
        raise ValueError("could not read PKA_TABLE from packages/curriculum/src/pka.ts")
    return {k: float(v) for k, v in rows}


PKA_TABLE = read_pka_table()


def pk(site: str) -> str:
    return f"{PKA_TABLE[site]:g}"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u5_opsin_"))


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
            # A side bond into a centred "OH" ran through the letters (critic, 5 Dec 2026: it read like
            # a theta). On a one-bond OH or NH2 the heteroatom letter sits on the atom, and the H is
            # written on the side away from the bond, as Unit 1's condensed NO2 already is.
            dx = x - at(a.GetNeighbors()[0].GetIdx())[0] if hs and a.GetDegree() == 1 else 0.0
            if dx > 3:
                labels.append({"x": r1(x - 4.5), "y": r1(y + 5), "t": t, "size": 13, "anchor": "start"})
            elif dx < -3:
                left = "H" + (f"_{hs}" if hs > 1 else "") + sym
                labels.append({"x": r1(x + 4.5), "y": r1(y + 5), "t": left, "size": 13, "anchor": "end"})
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
    if not id.startswith("u5-"):
        fail(f"{id}: ids start u5-")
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
        "problemId": "u5-pool-" + id,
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
# The Unit 5 model: graph edits for the constitution, 3D placement for stereo
# ---------------------------------------------------------------------------



def fixed(m: Chem.Mol) -> Chem.RWMol:
    """An editable copy whose H counts are pinned, so bond edits never move a hydrogen."""
    rw = Chem.RWMol(m)
    for a in rw.GetAtoms():
        n = a.GetTotalNumHs()
        a.SetNoImplicit(True)
        a.SetNumExplicitHs(n)
    return rw


def set_h(rw: Chem.RWMol, i: int, delta: int) -> None:
    a = rw.GetAtomWithIdx(i)
    if a.GetNumExplicitHs() + delta < 0:
        raise ValueError(f"atom {i} has no H to remove")
    a.SetNumExplicitHs(a.GetNumExplicitHs() + delta)


def finish(rw: Chem.RWMol) -> str:
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    return Chem.MolToSmiles(out)


def add_frag(rw: Chem.RWMol, at: int, frag: str, order=Chem.BondType.SINGLE) -> int:
    """Bond fragment `frag` (first atom attaches; written so its H count already allows the new bond) to atom `at`."""
    f = fixed(mol(frag))
    # frag is a neutral molecule (HBr as "Br", methanol as "OC"); its first atom gives up one H for the new bond
    if f.GetAtomWithIdx(0).GetNumExplicitHs() > 0:
        set_h(f, 0, -1)
    base = rw.GetNumAtoms()
    for a in f.GetAtoms():
        rw.AddAtom(a)
    for b in f.GetBonds():
        rw.AddBond(base + b.GetBeginAtomIdx(), base + b.GetEndAtomIdx(), b.GetBondType())
    rw.AddBond(at, base, order)
    return base


def cdeg(m: Chem.Mol, i: int) -> int:
    """Carbon neighbours of atom i: 0 methyl, 1 primary, 2 secondary, 3 tertiary."""
    return sum(1 for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C")


def match_one(smi: str, smarts: str) -> tuple[int, ...]:
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts(smarts))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} matches for {smarts}")
    return hits[0]


def hydroxyls(smi: str) -> list[tuple[int, int]]:
    """(sp3 carbon, O) for every C-OH."""
    return list(mol(smi).GetSubstructMatches(Chem.MolFromSmarts("[CX4][OX2H]")))


def the_oh(smi: str) -> tuple[int, int]:
    hits = hydroxyls(smi)
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} C-OH groups")
    return hits[0]


def alcohol_class(smi: str) -> int:
    c, _ = the_oh(smi)
    return cdeg(mol(smi), c)


def drop_fragment(rw: Chem.RWMol, keep: int) -> Chem.RWMol:
    """Delete every atom not connected to atom `keep` (the leaving group, once its bond is cut)."""
    m = rw.GetMol()
    frags = Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False)
    mine = [f for f in frags if keep in f][0]
    for i in sorted(set(range(m.GetNumAtoms())) - set(mine), reverse=True):
        rw.RemoveAtom(i)
    return rw


# -- Rule O: oxidation. Mild (PCC, DMP, Swern, TEMPO) moves one level; strong (Jones) goes on to the acid.

def oxidize(smi: str, strong: bool) -> list[str]:
    """Every C-OH whose carbon carries an H is oxidised; a tertiary one is left alone. Empty: no reaction."""
    m = mol(smi)
    sites = [(c, o) for c, o in hydroxyls(smi) if m.GetAtomWithIdx(c).GetTotalNumHs() > 0]
    if not sites:
        return []
    rw = fixed(m)
    for c, o in sites:
        primary = rw.GetAtomWithIdx(c).GetNumExplicitHs() == 2
        rw.GetBondBetweenAtoms(c, o).SetBondType(Chem.BondType.DOUBLE)
        set_h(rw, c, -1)
        set_h(rw, o, -1)
        if strong and primary:
            add_frag(rw, c, "O")
            set_h(rw, c, -1)
    return [finish(rw)]


# -- Rule C: cations. A cation forms on the carbon that loses its leaving group. It shifts once if a
#    neighbour's H (first choice) or methyl moving over leaves a more substituted cation. Substitution
#    count is the computed stand-in for cation stability.

def shifted(m: Chem.Mol, c: int) -> tuple[int, int | None, str]:
    """(final cation carbon, migrating carbon or None, 'none' | 'H' | 'C')."""
    best = (cdeg(m, c), c, None, "none")
    for n in m.GetAtomWithIdx(c).GetNeighbors():
        j = n.GetIdx()
        if n.GetSymbol() == "C" and n.GetTotalNumHs() > 0 and cdeg(m, j) > best[0]:
            best = (cdeg(m, j), j, None, "H")
    if best[3] == "none":
        for n in m.GetAtomWithIdx(c).GetNeighbors():
            j = n.GetIdx()
            if n.GetSymbol() != "C":
                continue
            for g in n.GetNeighbors():
                if g.GetIdx() != c and g.GetSymbol() == "C" and g.GetDegree() == 1 and cdeg(m, j) - 1 > best[0]:
                    best = (cdeg(m, j) - 1, j, g.GetIdx(), "C")
                    break
    return best[1], best[2], best[3]


def sn1(smi: str, c: int, lg: int, nu: str, allow_shift: bool = True) -> str:
    """Leaving group off, shift if it pays, nucleophile on the final cation carbon (constitution only)."""
    rw, final = _core(smi, c, lg, allow_shift)
    add_frag(rw, final, nu)
    return finish(rw)


def _core(smi: str, c: int, lg: int, allow_shift: bool = True) -> tuple[Chem.RWMol, int]:
    m = mol(smi)
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    final, group, kind = shifted(m, c) if allow_shift else (c, None, "none")
    rw = fixed(m)
    rw.RemoveBond(c, lg)
    if kind == "H":
        set_h(rw, final, -1)
        set_h(rw, c, 1)
    elif kind == "C":
        rw.RemoveBond(final, group)
        rw.AddBond(c, group, Chem.BondType.SINGLE)
    rw = drop_fragment(rw, final)
    idx = [a.GetIdx() for a in rw.GetAtoms() if a.GetIntProp("orig") == final][0]
    return rw, idx


def e1(smi: str, c: int, lg: int, allow_shift: bool = True) -> list[str]:
    """Every alkene from the (possibly shifted) cation, by loss of one beta H."""
    base, final = _core(smi, c, lg, allow_shift)
    base = base.GetMol()
    out = []
    for n in base.GetAtomWithIdx(final).GetNeighbors():
        if n.GetSymbol() == "C" and n.GetNumExplicitHs() > 0:
            rw = Chem.RWMol(base)
            rw.GetBondBetweenAtoms(final, n.GetIdx()).SetBondType(Chem.BondType.DOUBLE)
            set_h(rw, n.GetIdx(), -1)
            out.append(finish(rw))
    return sorted(set(canon(s) for s in out))


def alkene_subst(smi: str) -> int:
    """Carbon substituents on the C=C carbons (the Zaitsev count)."""
    m = mol(smi)
    a, b = match_one(smi, "C=C")
    return cdeg(m, a) + cdeg(m, b) - 2


def zaitsev(products: list[str]) -> str | None:
    """The one most substituted alkene; None on a tie or nothing."""
    ranked = sorted(products, key=alkene_subst, reverse=True)
    if not ranked or (len(ranked) > 1 and alkene_subst(ranked[0]) == alkene_subst(ranked[1])):
        return None
    return ranked[0]


def swap(smi: str, c: int, lg: int, nu: str) -> str:
    """Constitution of a substitution at c: lg (and all it holds) off, nu on. No stereo."""
    m = mol(smi)
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    rw = fixed(m)
    rw.RemoveBond(c, lg)
    rw = drop_fragment(rw, c)
    idx = [a.GetIdx() for a in rw.GetAtoms() if a.GetIntProp("orig") == c][0]
    add_frag(rw, idx, nu)
    return finish(rw)


# -- Stereo by placement in 3D. Each product is built on a 3D conformer with the new atom put where
#    the mechanism puts it (behind the leaving group for SN2, on one face of the C=C for an addition),
#    then RDKit reads the configuration back from the coordinates. No R or S is typed by hand.

def embed(smi: str, seed: int = 11) -> Chem.Mol:
    m = Chem.AddHs(mol(smi))
    if AllChem.EmbedMolecule(m, randomSeed=seed) != 0:
        raise ValueError(f"could not embed {smi}")
    return m


def pos(m: Chem.Mol, i: int) -> np.ndarray:
    p = m.GetConformer().GetAtomPosition(i)
    return np.array([p.x, p.y, p.z])


def read_3d(rw: Chem.RWMol) -> str:
    m = rw.GetMol()
    for a in m.GetAtoms():
        if a.GetAtomicNum() != 1:
            a.SetNoImplicit(False)
            a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    Chem.AssignStereochemistryFrom3D(m)
    return Chem.MolToSmiles(Chem.RemoveHs(m))


def sn2_3d(smi: str, c: int, lg: int, nu: str, keep_lg: bool = False, invert: bool = True) -> str:
    """
    nu (one heavy atom plus whatever it carries, written as SMILES) onto carbon c,
    behind the leaving atom (invert) or exactly where it was (retain). keep_lg:
    the leaving atom stays in the molecule and takes an H (an epoxide oxygen).
    """
    m = embed(smi)
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    pc, pl = pos(m, c), pos(m, lg)
    d = (pl - pc) / np.linalg.norm(pl - pc)
    if invert:
        # Walden inversion: the carbon passes through the plane of its other three
        # groups (the umbrella flips) and the nucleophile bonds on the far side.
        rest = [pos(m, n.GetIdx()) for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetIdx() != lg]
        g = sum(rest) / 3
        new_c = 2 * g - pc
        out_dir = (new_c - g) / np.linalg.norm(new_c - g)
        m.GetConformer().SetAtomPosition(c, new_c.tolist())
        where = new_c + out_dir * 1.9
    else:
        where, out_dir = pl, d
    rw = Chem.RWMol(m)
    rw.RemoveBond(c, lg)
    if keep_lg:
        h = rw.AddAtom(Chem.Atom(1))
        rw.AddBond(lg, h, Chem.BondType.SINGLE)
        rw.GetConformer().SetAtomPosition(h, (pl + d).tolist())
    else:
        rw = drop_fragment(rw, c)
    idx = [a.GetIdx() for a in rw.GetAtoms() if a.HasProp("orig") and a.GetIntProp("orig") == c][0]
    frag = Chem.AddHs(mol(nu))
    base = rw.GetNumAtoms()
    for a in frag.GetAtoms():
        rw.AddAtom(a)
    for b in frag.GetBonds():
        rw.AddBond(base + b.GetBeginAtomIdx(), base + b.GetEndAtomIdx(), b.GetBondType())
    rw.AddBond(idx, base, Chem.BondType.SINGLE)
    conf = rw.GetConformer()
    for k in range(base, rw.GetNumAtoms()):
        conf.SetAtomPosition(k, (where + out_dir * 1.5 * (k - base)).tolist())
    # the attaching atom gave up one H for the new bond
    hs = [n.GetIdx() for n in rw.GetAtomWithIdx(base).GetNeighbors() if n.GetAtomicNum() == 1]
    if hs:
        rw.RemoveAtom(hs[0])
    return read_3d(rw)


def stereo_set(smis: list[str]) -> list[str]:
    return sorted(set(canon(s) for s in smis))


def add_across(smi: str, mode: str) -> list[str]:
    """
    syn or anti OH,OH across the one C=C, or an epoxide O, from both faces, so
    the product SET comes out: one meso compound, or a pair of enantiomers.
    """
    out = []
    for face in (1.0, -1.0):
        m = embed(smi)
        a, b = m.GetSubstructMatch(Chem.MolFromSmarts("C=C"))
        pa, pb = pos(m, a), pos(m, b)
        other = [n.GetIdx() for n in m.GetAtomWithIdx(a).GetNeighbors() if n.GetIdx() != b][0]
        nrm = np.cross(pb - pa, pos(m, other) - pa)
        nrm = face * nrm / np.linalg.norm(nrm)
        rw = Chem.RWMol(m)
        rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
        rw.GetBondBetweenAtoms(a, b).SetStereo(Chem.BondStereo.STEREONONE)
        conf = rw.GetConformer()
        if mode == "epoxide":
            o = rw.AddAtom(Chem.Atom(8))
            rw.AddBond(a, o, Chem.BondType.SINGLE)
            rw.AddBond(b, o, Chem.BondType.SINGLE)
            conf.SetAtomPosition(o, ((pa + pb) / 2 + 1.2 * nrm).tolist())
        else:
            for atom, p, sign in ((a, pa, 1.0), (b, pb, 1.0 if mode == "syn" else -1.0)):
                o = rw.AddAtom(Chem.Atom(8))
                rw.AddBond(atom, o, Chem.BondType.SINGLE)
                conf.SetAtomPosition(o, (p + sign * 1.4 * nrm).tolist())
        out.append(read_3d(rw))
    return stereo_set(out)


def mirror(smi: str) -> str:
    return canon(smi.replace("@@", "!").replace("@", "@@").replace("!", "@"))


def describe_set(products: list[str]) -> str:
    """'meso', 'enantiomers', 'achiral' or 'one enantiomer'."""
    if len(products) == 1:
        p = products[0]
        if "@" not in p:
            return "achiral"
        return "meso" if mirror(p) == canon(p) else "one enantiomer"
    if len(products) == 2 and mirror(products[0]) == canon(products[1]):
        return "enantiomers"
    return "mixture"


def cip(smi: str) -> str:
    m = mol(smi)
    rdCIPLabeler.AssignCIPLabels(m)
    return ",".join(f"{a.GetIdx()}{a.GetSymbol()}:{a.GetProp('_CIPCode')}" for a in m.GetAtoms() if a.HasProp("_CIPCode"))


def epoxide_atoms(smi: str) -> tuple[int, int, int]:
    """(carbon a, carbon b, O) of the one epoxide."""
    a, o, b = match_one(smi, "[#6;r3]1[#8;r3][#6;r3]1")
    return a, b, o


def open_epoxide(smi: str, acidic: bool, nu: str, racemic: bool = True) -> list[str]:
    """
    Acid: the nucleophile takes the MORE substituted carbon; base: the LESS
    substituted. Backside attack; the epoxide O stays on the other carbon as OH.
    An achiral or meso epoxide is opened at both equivalent carbons, so the set
    holds both enantiomers of the product, as the racemate forms.
    """
    out = []
    starts = [canon(smi)] if not racemic or mirror(smi) == canon(smi) else [canon(smi), mirror(smi)]
    for s in starts:
        m = mol(s)
        a, b, o = epoxide_atoms(s)
        da, db = cdeg(m, a), cdeg(m, b)
        if da == db:
            targets = [a, b]
        else:
            more, less = (a, b) if da > db else (b, a)
            targets = [more if acidic else less]
        for t in targets:
            out.append(sn2_3d(s, t, o, nu, keep_lg=True))
    if racemic:
        out += [mirror(p) for p in out]
    return stereo_set(out)


# -- Mass balance: a byproduct option is right only if the equation balances, atom for atom and charge.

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


# ---------------------------------------------------------------------------
# Unit 5 helpers built on the model
# ---------------------------------------------------------------------------

def flat(smi: str) -> str:
    """Canonical SMILES with stereo removed, for constitution-only keys."""
    m = mol(smi)
    Chem.RemoveStereochemistry(m)
    return Chem.MolToSmiles(m)


def key_flat(options: dict[str, str], wanted: list[str]) -> str | None:
    """key_in on constitution only: the one option whose skeleton is in the derived set."""
    want = {flat(s) for s in wanted}
    hits = [o for o, smi in options.items() if flat(smi) in want]
    return hits[0] if len(hits) == 1 else None


def no_rxn(smi: str, got: list[str]) -> list[str]:
    """A reaction that derives nothing leaves the starting material: the 'no reaction' tile is the start drawn again."""
    return got if got else [canon(smi)]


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
    mcq(node, id, prompt, [(o, t, w) for o, _, _, t, w in opts], key, correct, explanation, provenance, visual,
        tiles=tiles, **kw)


def tosylate(smi: str, group: str = "S(=O)(=O)c1ccc(C)cc1") -> str:
    """O-H to O-SO2R: the C-O bond is never touched, so the carbon keeps its configuration."""
    _, o = the_oh(smi)
    rw = fixed(mol(smi))
    set_h(rw, o, -1)
    add_frag(rw, o, group)
    return finish(rw)


def o_alkylate(smi: str, group: str) -> str:
    """Alkoxide O onto a methyl or primary carbon (Williamson, benzyl, silyl): O-H becomes O-R, C-O untouched."""
    return tosylate(smi, group)


def tosylate_atoms(smi: str) -> tuple[int, int]:
    """(carbon, the O bonded to S) of a sulfonate ester."""
    c, o, _ = match_one(smi, "[CX4][OX2][SX4]")
    return c, o


def williamson_ok(alkoxide_side: str, halide: str) -> bool:
    """Rule W: the halide carbon must be methyl or primary and sp3; any alkoxide will do."""
    m = mol(halide)
    c, _ = match_one(halide, "[#6][Br,I,Cl]")
    a = m.GetAtomWithIdx(c)
    return (not a.GetIsAromatic()) and a.GetHybridization() == Chem.HybridizationType.SP3 and cdeg(m, c) <= 1


def silyl_off(smi: str) -> str:
    """TBAF: cut every Si-O bond, the O takes back its H. Nothing else is touched."""
    m = mol(smi)
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    rw = fixed(m)
    pairs = [(b.GetBeginAtomIdx(), b.GetEndAtomIdx()) for b in m.GetBonds()
             if {b.GetBeginAtom().GetSymbol(), b.GetEndAtom().GetSymbol()} == {"Si", "O"}]
    keep = None
    for i, j in pairs:
        o = i if m.GetAtomWithIdx(i).GetSymbol() == "O" else j
        rw.RemoveBond(i, j)
        set_h(rw, o, 1)
        keep = o
    rw = drop_fragment(rw, keep)
    return finish(rw)


def benzyl_off(smi: str) -> list[str]:
    """H2, Pd/C: cut each O-CH2Ph bond, H onto both ends. Returns both pieces."""
    m = mol(smi)
    o, ch2 = match_one(smi, "[OX2]-[CH2]c1ccccc1")[:2]
    rw = fixed(m)
    rw.RemoveBond(o, ch2)
    set_h(rw, o, 1)
    set_h(rw, ch2, 1)
    return components(finish(rw))


def components(smi: str) -> list[str]:
    return sorted(Chem.MolToSmiles(f) for f in Chem.GetMolFrags(mol(smi), asMols=True))


def thp_ether(alcohol: str) -> str:
    """Rule P: the alcohol O bonds to the C=C carbon next to the ring O (the oxocarbenium carbon); H goes on the other."""
    dhp = mol("C1=COCCC1")
    a, b = match_one("C1=COCCC1", "[CH1;$(C-O)]=[CH1]")  # wrong order guard below
    combo = Chem.CombineMols(dhp, mol(alcohol))
    rw = fixed(combo)
    ring_o_side = [x for x in (a, b) if any(n.GetSymbol() == "O" for n in dhp.GetAtomWithIdx(x).GetNeighbors())][0]
    other = b if ring_o_side == a else a
    off = dhp.GetNumAtoms()
    _, oh = the_oh(alcohol)
    rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
    set_h(rw, other, 1)
    set_h(rw, off + oh, -1)
    rw.AddBond(ring_o_side, off + oh, Chem.BondType.SINGLE)
    return finish(rw)


def alkene_carbons(m: Chem.Mol) -> tuple[int, int]:
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("C=C"))
    if len(hits) != 1:
        raise ValueError(f"{Chem.MolToSmiles(m)}: {len(hits)} C=C")
    return hits[0]


def markovnikov(alkene: str, nu: str, allow_shift: bool) -> str:
    """
    Rule M: H goes to the C=C carbon with fewer carbon neighbours, the other
    carbon carries the charge (a cation if allow_shift, a mercurinium-bound
    carbon that never shifts if not), then the nucleophile bonds there.
    """
    m = mol(alkene)
    a, b = alkene_carbons(m)
    if cdeg(m, a) == cdeg(m, b):
        raise ValueError(f"{alkene}: no Markovnikov preference")
    less, more = (a, b) if cdeg(m, a) < cdeg(m, b) else (b, a)
    rw = fixed(m)
    rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
    set_h(rw, less, 1)
    site = more
    if allow_shift:
        tmp = rw.GetMol()
        tmp.UpdatePropertyCache(strict=False)
        final, group, kind = shifted(tmp, more)
        if kind == "H":
            set_h(rw, final, -1)
            set_h(rw, more, 1)
        elif kind == "C":
            rw.RemoveBond(final, group)
            rw.AddBond(more, group, Chem.BondType.SINGLE)
        site = final
    add_frag(rw, site, nu)
    return finish(rw)


def ether_cleave(smi: str, hx: str, excess: bool) -> list[str]:
    """
    Rule X. One equivalent: the C-O bond to a tertiary carbon breaks (SN1); with
    none, the one to the less substituted carbon (SN2). An aryl C-O never breaks.
    Excess: every sp3 C-O breaks, and each alcohol so formed goes on to C-X.
    Returns the organic products (water left out).
    """
    patt = Chem.MolFromSmarts("[CX4]-[OX2]")
    cur = [canon(smi)]
    for _ in range(6):
        nxt: list[str] = []
        changed = False
        for s in cur:
            m = mol(s)
            bonds = m.GetSubstructMatches(patt)
            ethers = [(c, o) for c, o in bonds if m.GetAtomWithIdx(o).GetTotalNumHs() == 0]
            alcohols = [(c, o) for c, o in bonds if m.GetAtomWithIdx(o).GetTotalNumHs() == 1]
            if ethers and (excess or not changed and s == canon(smi)):
                tert = [(c, o) for c, o in ethers if cdeg(m, c) == 3]
                c, o = tert[0] if tert else min(ethers, key=lambda p: cdeg(m, p[0]))
                rw = fixed(m)
                rw.RemoveBond(c, o)
                set_h(rw, o, 1)
                add_frag(rw, c, hx)
                nxt += components(finish(rw))
                changed = True
            elif excess and alcohols:
                c, o = alcohols[0]
                nxt.append(swap(s, c, o, hx))
                changed = True
            else:
                nxt.append(s)
        cur = sorted(set(nxt))
        if not changed or not excess:
            return cur
    return cur


def diol_cleave(smi: str) -> list[str]:
    """Rule D: HIO4 cuts the C-C bond between two C-OH carbons; each carbon becomes C=O."""
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts("[OX2H]-[CX4]-[CX4]-[OX2H]"))
    if not hits:
        return []
    o1, c1, c2, o2 = hits[0]
    rw = fixed(mol(smi))
    rw.RemoveBond(c1, c2)
    for c, o in ((c1, o1), (c2, o2)):
        rw.GetBondBetweenAtoms(c, o).SetBondType(Chem.BondType.DOUBLE)
        set_h(rw, o, -1)
    return components(finish(rw))


def pinacol(smi: str) -> tuple[str, str, int]:
    """
    Rule R. The OH on the carbon with more carbon neighbours leaves (the more
    substituted cation); one group on the other carbon moves over, and that
    carbon's OH becomes C=O. Returns (product, 'H' or 'C', cation carbon's
    substitution). Refuses a choice between two different kinds of group, which
    rests on migratory aptitude, a convention RDKit cannot derive.
    """
    m = mol(smi)
    o1, c1, c2, o2 = match_one(smi, "[OX2H]-[CX4]-[CX4]-[OX2H]")
    if cdeg(m, c1) == cdeg(m, c2):
        cat, nb, lg, keep_o = c1, c2, o1, o2
    elif cdeg(m, c1) > cdeg(m, c2):
        cat, nb, lg, keep_o = c1, c2, o1, o2
    else:
        cat, nb, lg, keep_o = c2, c1, o2, o1
    groups = [n for n in m.GetAtomWithIdx(nb).GetNeighbors() if n.GetIdx() not in (cat, keep_o)]
    hs = m.GetAtomWithIdx(nb).GetTotalNumHs()
    kinds = {("ar" if g.GetIsAromatic() else "alkyl") for g in groups} | ({"H"} if hs else set())
    if len(kinds) != 1:
        raise ValueError(f"{smi}: groups of different kinds could move ({kinds}); needs migratory aptitude")
    rw = fixed(m)
    rw.RemoveBond(cat, lg)
    if hs:
        kind = "H"
        set_h(rw, nb, -1)
        set_h(rw, cat, 1)
    else:
        kind = "C"
        g = groups[0].GetIdx()
        rw.RemoveBond(nb, g)
        rw.AddBond(cat, g, Chem.BondType.SINGLE)
    rw.GetBondBetweenAtoms(nb, keep_o).SetBondType(Chem.BondType.DOUBLE)
    set_h(rw, keep_o, -1)
    rw = drop_fragment(rw, nb)
    return finish(rw), kind, cdeg(m, cat)


def s_level(smi: str) -> int:
    """O atoms double bonded to the one S: 0 sulfide or thiol, 1 sulfoxide, 2 sulfone."""
    m = mol(smi)
    s = [a for a in m.GetAtoms() if a.GetSymbol() == "S"]
    if len(s) != 1:
        raise ValueError(f"{smi}: {len(s)} S atoms")
    return sum(1 for b in s[0].GetBonds() if b.GetBondTypeAsDouble() == 2 and b.GetOtherAtom(s[0]).GetSymbol() == "O")


def s_oxidize(smi: str, steps: int) -> str:
    """One step: sulfide to sulfoxide (S=O). Two: on to the sulfone."""
    rw = fixed(mol(smi))
    s = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "S"][0]
    for _ in range(steps):
        o = rw.AddAtom(Chem.Atom(8))
        rw.GetAtomWithIdx(o).SetNoImplicit(True)
        rw.AddBond(s, o, Chem.BondType.DOUBLE)
    return finish(rw)


def c_ox_state(smi: str, c: int) -> int:
    """Oxidation state of one carbon: +1 per bond order to O, -1 per H."""
    a = mol(smi).GetAtomWithIdx(c)
    up = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds() if b.GetOtherAtom(a).GetSymbol() == "O")
    return up - a.GetTotalNumHs()


def key_word(options: dict[str, object], value: object) -> str | None:
    hits = [o for o, v in options.items() if v == value]
    return hits[0] if len(hits) == 1 else None


def nm(smi: str, name: str, caption: str | None = None, **kw) -> dict:
    """A drawn, OPSIN-checked tile."""
    return named(canon(smi), name, caption, **kw)


S = {
    "butanol": "CCCCO",
    "r2butanol": "C[C@@H](O)CC",
    "tbuoh": "CC(C)(C)O",
    "3mb2ol": "CC(C)C(C)O",
    "pentanol": "CCCCCO",
    "cyhexol": "OC1CCCCC1",
    "2mb2ol": "CCC(C)(C)O",
    "1mecyhexol": "CC1(O)CCCCC1",
    "33dmb2ol": "CC(O)C(C)(C)C",
    "2mecyhexol": "CC1CCCCC1O",
    "propanol": "CCCO",
    "cyhexmeoh": "OCC1CCCCC1",
    "cyhexene": "C1=CCCCC1",
    "zbut": "C/C=C\\C",
    "ebut": "C/C=C/C",
    "mecyhexene": "CC1=CCCCC1",
    "dmox": "CC1(C)CO1",
    "pox": "CC1CO1",
    "rpox": "C[C@@H]1CO1",
    "chox": "C1CCC2OC2C1",
    "mechox": "CC12CCCCC1O2",
    "limonene": "CC1=CCC(CC1)C(C)=C",
}


def lead(smi: str, name: str, caption: str) -> dict:
    return structure(canon(smi), name, caption)


ROH = "17.6"
OXI = "17.7"
PROT = "17.8"
ETH = "18.2"
CLV = "18.3"
EPX = "18.5"
EPO = "18.6"
THI = "18.8"
ALK = "8.7"
CUT = "8.8"

LG = ("conjugate_base_stability_argument",)
REARR = ("carbocation_rearrangement",)
OXL = ("oxidation_state_ladder",)
GEOM = ("anti_addition_geometry",)
# Epoxidation and OsO4 add both new bonds to one face (audit 23 Oct 2b): tagged syn, not anti.
SYN = ("syn_addition_geometry",)
PROTECT = ("protecting_group_strategy",)
DEPROT = ("pka_keq_viability",)


# ---------------------------------------------------------------------------
# u5-roh-rx: alcohol to alkyl halide
# ---------------------------------------------------------------------------

def node_roh_rx() -> None:
    node = "u5-roh-rx"
    s = S["butanol"]
    c, o = the_oh(s)
    pick(node, "u5-rx-meet", "Butan-1-ol reacts with PBr₃, and the product depends on which carbon the bromine reaches.",
         [("br", swap(s, c, o, "Br"), "1-bromobutane", "1-Bromobutane",
           "PBr₃ turns the OH into a leaving group on phosphorus. Bromide then pushes it out from behind, leaving Br on the carbon that held OH."),
          ("ene", "C=CCC", "but-1-ene", "But-1-ene",
           "Nothing here is a strong base. A primary carbon also makes no cation that could lose a proton, which leaves substitution as the only path."),
          ("shift", "CCC(C)Br", "2-bromobutane", "2-Bromobutane",
           "Br on C2 would need a cation and a shift. PBr₃ works by backside attack, which never makes a cation for anything to move toward.")],
         [swap(s, c, o, "Br")], "br",
         "PBr₃ is the no-cation route. Bromide displaces the activated oxygen from behind, so the C-O carbon becomes the C-Br carbon.",
         prov("Rule S: PBr3 swaps OH for Br at the same carbon by SN2", ROH),
         lead(s, "butan-1-ol", "butan-1-ol + PBr₃"), level=0, concepts=LG)

    s = S["r2butanol"]
    c, o = the_oh(s)
    inv, ret = sn2_3d(s, c, o, "Br"), sn2_3d(s, c, o, "Br", invert=False)
    pick(node, "u5-rx-invert", "This time the alcohol is (R)-butan-2-ol, so the carbon PBr₃ works on is a stereocentre.",
         [("inv", inv, "(S)-2-bromobutane", "(S)-2-Bromobutane",
           "Bromide attacks the back of the C-O carbon as the activated oxygen leaves, so the other three groups flip like an umbrella."),
          ("ret", ret, "(R)-2-bromobutane", "(R)-2-Bromobutane",
           "Retention would need Br to arrive from the same side the oxygen leaves. Backside attack puts it on the opposite side."),
          ("ene", "CC=CC", "but-2-ene", "But-2-ene",
           "PBr₃ gives a substitution, because no strong base is present to take a proton.")],
         [inv], "inv",
         "Bromide can only come in on the side away from the leaving oxygen. As it bonds, the other three groups fold over to the far side, which is how (R) comes out as (S).",
         prov("Rule S: Br placed behind the leaving O on a 3D conformer, configuration read back by RDKit", ROH),
         lead(s, "(R)-butan-2-ol", "(R)-butan-2-ol + PBr₃"), concepts=LG)

    s = S["tbuoh"]
    c, o = the_oh(s)
    pick(node, "u5-rx-tert", "Think about what is left behind when water leaves 2-methylpropan-2-ol in HCl.",
         [("cl", sn1(s, c, o, "Cl"), "2-chloro-2-methylpropane", "2-Chloro-2-methylpropane",
           "Once acid protonates the OH, water leaves from a tertiary carbon. Chloride then traps the cation right where it formed."),
          ("prim", "CC(C)CCl", "1-chloro-2-methylpropane", "1-Chloro-2-methylpropane",
           "Cl on the CH₂ would need the cation to move to a primary carbon. A primary cation is less stable, so the charge stays on the tertiary carbon."),
          ("ene", "C=C(C)C", "2-methylprop-1-ene", "2-Methylpropene",
           "Loss of H⁺ does compete. With chloride in excess, though, chloride catches the cation first.")],
         [sn1(s, c, o, "Cl")], "cl",
         "Water leaves this alcohol easily in HX because the cation it leaves behind is tertiary, propped up by three neighbouring carbons. Chloride then bonds right where that cation sits.",
         prov("Rule C: OH off as water, cation at the tertiary carbon, no shift improves it, Cl on", ROH,
              "with excess halide the cation is trapped by substitution, not elimination"),
         lead(s, "2-methylpropan-2-ol", "2-methylpropan-2-ol + HCl"), concepts=REARR)

    s = S["3mb2ol"]
    c, o = the_oh(s)
    shifted_p, plain = sn1(s, c, o, "Br"), swap(s, c, o, "Br")
    pick(node, "u5-rx-shift", "Follow 3-methylbutan-2-ol through HBr, from the moment water leaves to the C-Br bond.",
         [("shift", shifted_p, "2-bromo-2-methylbutane", "2-Bromo-2-methylbutane",
           "Water leaves a secondary cation beside a carbon that holds one H plus three carbon neighbours. One hydride shift makes the cation tertiary, where Br then bonds."),
          ("plain", plain, "2-bromo-3-methylbutane", "2-Bromo-3-methylbutane",
           "That is Br where the OH was, which skips the shift. A secondary cation one hydride away from a tertiary one shifts first."),
          ("ene", "CC=C(C)C", "2-methylbut-2-ene", "2-Methylbut-2-ene",
           "Bromide, present in excess, catches the cation before H⁺ can leave.")],
         [shifted_p], "shift",
         "A tertiary cation is more stable than a secondary one, and here a tertiary C-H sits right next door. One hydride shift gets the charge there before bromide arrives, which is why Br lands on the branched carbon.",
         prov("Rule C: hydride shift from C3 (three carbon neighbours) to C2 (two), Br on the tertiary carbon", ROH,
              "with excess halide the cation is trapped by substitution, not elimination"),
         lead(s, "3-methylbutan-2-ol", "3-methylbutan-2-ol + HBr"), level=2, concepts=REARR)

    pick(node, "u5-rx-noshift", "Swap HBr for PBr₃ and run 3-methylbutan-2-ol again.",
         [("plain", plain, "2-bromo-3-methylbutane", "2-Bromo-3-methylbutane",
           "PBr₃ never makes a cation. Bromide displaces the activated oxygen right at C2 and the skeleton stays as drawn."),
          ("shift", shifted_p, "2-bromo-2-methylbutane", "2-Bromo-2-methylbutane",
           "A hydride shift needs a cation to move toward. With PBr₃ there is none, so Br stays on C2."),
          ("ene", "CC=C(C)C", "2-methylbut-2-ene", "2-Methylbut-2-ene",
           "Nothing in the flask is a strong base that could take a proton. PBr₃ substitutes instead.")],
         [swap(s, c, o, "Br")], "plain",
         "Fresh from the HBr question, you might expect the same hydride shift. A shift needs a cation to move toward, though. HBr makes one and PBr₃ never does, which is the whole reason one alcohol gives two different bromides.",
         prov("Rule S: PBr3 swaps OH for Br at the same carbon, no cation, no shift", ROH),
         lead(s, "3-methylbutan-2-ol", "3-methylbutan-2-ol + PBr₃"), level=2, concepts=REARR)

    s = S["pentanol"]
    c, o = the_oh(s)
    prod = swap(s, c, o, "Cl")
    left = [s, "O=S(Cl)Cl"]
    sets = {"so2": [prod, "O=S=O", "Cl"], "cl2": [prod, "O=S=O", "ClCl"], "h2so3": [prod, "OS(O)=O", "Cl"]}
    good = [k for k, v in sets.items() if balances(left, v)]
    mcq(node, "u5-rx-socl2", "Pentan-1-ol reacts with SOCl₂ and pyridine. Two byproducts leave along with the chloride.",
        [("so2", "SO₂ and HCl", "Every atom balances this way. The O-H hydrogen leaves with one Cl as HCl, S keeps two oxygens as SO₂, then pyridine soaks up the HCl."),
         ("cl2", "SO₂ and Cl₂", "This set fails the hydrogen count. The alcohol's O-H hydrogen has to end up somewhere, yet Cl₂ has no H to carry it."),
         ("h2so3", "H₂SO₃ and HCl", "That needs three H on the right but the alcohol gives up only one. The equation does not balance.")],
        good[0] if len(good) == 1 else None, "so2",
        "SOCl₂ turns C-OH into C-Cl and sheds SO₂ gas and HCl, which is why the reaction runs one way.",
        prov("mass balance computed atom by atom over each candidate set", ROH),
        lead(s, "pentan-1-ol", "pentan-1-ol + SOCl₂"), concepts=LG)

    cands = {"shift": S["3mb2ol"], "sec": "CCC(C)O", "cy": S["cyhexol"], "tert": S["2mb2ol"]}
    moves = [k for k, v in cands.items() if shifted(mol(v), the_oh(v)[0])[2] != "none"]
    pick(node, "u5-rx-which-shifts", "All four alcohols react with HBr, and exactly one rearranges on the way.",
         [("shift", cands["shift"], "3-methylbutan-2-ol", "3-Methylbutan-2-ol",
           "Its cation is secondary with a tertiary C-H next door. One hydride shift makes it tertiary."),
          ("sec", cands["sec"], "butan-2-ol", "Butan-2-ol",
           "Its cation is secondary, and no carbon next door is any better. A shift would gain nothing."),
          ("cy", cands["cy"], "cyclohexanol", "Cyclohexanol",
           "Every ring neighbour is also secondary. Moving the charge around the ring changes nothing."),
          ("tert", cands["tert"], "2-methylbutan-2-ol", "2-Methylbutan-2-ol",
           "Its cation is already tertiary. There is nothing better one shift away.")],
         [cands[moves[0]]] if len(moves) == 1 else None, "shift",
         "Look one carbon over from the cation. A shift that makes it more substituted also makes it more stable, so it happens. Any other shift gains nothing.",
         prov("Rule C: shift test on each alcohol's cation", ROH),
         lead("CCC(C)O", "butan-2-ol", "four alcohols + HBr"), level=2, concepts=REARR)


# ---------------------------------------------------------------------------
# u5-tosylate: sulfonate esters
# ---------------------------------------------------------------------------

def node_tosylate() -> None:
    node = "u5-tosylate"
    s = S["butanol"]
    ots = tosylate(s)
    pick(node, "u5-ts-meet", "Mix butan-1-ol with TsCl and pyridine. Sulfur could bond to its oxygen or to a carbon.",
         [("ots", ots, "butyl 4-methylbenzenesulfonate", "Butyl tosylate",
           "The alcohol's O attacks sulfur, pushing chloride off S. The O-H gives up its H, while the C-O bond stays whole."),
          ("cl", "CCCCCl", "1-chlorobutane", "1-Chlorobutane",
           "Chloride leaves sulfur, then pyridine sweeps it up as pyridinium chloride. It never replaces the O on carbon here."),
          ("cs", "CCCCS(=O)(=O)c1ccc(C)cc1", "1-(butane-1-sulfonyl)-4-methylbenzene", "Butyl tolyl sulfone",
           "That bonds S to carbon. The nucleophile is the alcohol's oxygen, and that is where S ends up.")],
         [ots], "ots",
         "The alcohol's oxygen is the nucleophile, and it attacks sulfur, so the C-O bond never breaks. You get the same carbon chain with a far better leaving group sitting on its oxygen.",
         prov("Rule T: O-H becomes O-SO2Ar, the C-O bond is kept", ROH),
         lead(s, "butan-1-ol", "butan-1-ol + TsCl, pyridine"), level=0, concepts=LG)

    s = S["r2butanol"]
    ots = tosylate(s)
    pick(node, "u5-ts-retain", "TsCl and pyridine turn (R)-butan-2-ol into its tosylate, and the R label is what to watch.",
         [("ret", ots, "(2R)-butan-2-yl 4-methylbenzenesulfonate", "(R)-Butan-2-yl tosylate",
           "Only the O-H bond reacts. The stereocentre's four bonds stay as they were and it keeps its configuration."),
          ("inv", mirror(ots), "(2S)-butan-2-yl 4-methylbenzenesulfonate", "(S)-Butan-2-yl tosylate",
           "Inversion needs an attack at carbon. Here oxygen attacks sulfur, leaving the carbon as a bystander."),
          ("cl", sn2_3d(s, *the_oh(s), "Cl"), "(S)-2-chlorobutane", "(S)-2-Chlorobutane",
           "Pyridine holds the chloride as a salt. The product is the sulfonate ester.")],
         [ots], "ret",
         "Only the O-H bond reacts, and none of the four bonds to the stereocentre breaks, so R stays R. Inversion waits for the next step, when a nucleophile pushes the tosylate out.",
         prov("Rule T: the C-O bond is kept, so RDKit's stereo tag on carbon is carried unchanged", ROH),
         lead(s, "(R)-butan-2-ol", "(R)-butan-2-ol + TsCl, pyridine"), concepts=LG)

    c, o = tosylate_atoms(ots)
    cn_inv, cn_ret = sn2_3d(ots, c, o, "C#N"), sn2_3d(ots, c, o, "C#N", invert=False)
    pick(node, "u5-ts-cyanide", "(R)-Butan-2-yl tosylate reacts with cyanide in DMSO, right at its stereocentre.",
         [("inv", cn_inv, "(2S)-2-methylbutanenitrile", "(S)-2-Methylbutanenitrile",
           "Cyanide attacks behind the C-OTs bond as tosylate leaves. That is SN2 at a secondary carbon, with inversion."),
          ("ret", cn_ret, "(2R)-2-methylbutanenitrile", "(R)-2-Methylbutanenitrile",
           "That keeps the configuration, which needs a front side attack. The backside is the only open path in SN2."),
          ("ene", "CC=CC", "but-2-ene", "But-2-ene",
           "Cyanide is a good nucleophile but a weak base. DMSO speeds SN2 as well, so substitution wins.")],
         [cn_inv], "inv",
         "Tosylate is the leaving group the alcohol could not be. Cyanide displaces it from behind, so the stereocentre inverts.",
         prov("Rule S: CN placed behind the leaving O on a 3D conformer, configuration read back by RDKit", ROH,
              "cyanide in DMSO substitutes rather than eliminates at a secondary carbon"),
         lead(ots, "(2R)-butan-2-yl 4-methylbenzenesulfonate", "(R)-butan-2-yl tosylate + NaCN"), concepts=LG)

    br_inv = sn2_3d(ots, c, o, "Br")
    pick(node, "u5-ts-two-step", "(R)-Butan-2-ol reacts with TsCl and pyridine, then with NaBr.",
         [("inv", br_inv, "(S)-2-bromobutane", "(S)-2-Bromobutane",
           "Step one keeps R (only O-H reacts). Step two is SN2 at carbon, which inverts it."),
          ("ret", sn2_3d(ots, c, o, "Br", invert=False), "(R)-2-bromobutane", "(R)-2-Bromobutane",
           "One inversion happens, in the bromide step. Retention would need both steps to keep or both to invert."),
          ("ots", ots, "(2R)-butan-2-yl 4-methylbenzenesulfonate", "The tosylate, unchanged",
           "The second step does go. Bromide is a good nucleophile, while tosylate is a very good leaving group.")],
         [br_inv], "inv",
         "Count inversions step by step. Tosylation keeps the configuration and SN2 inverts it, so the net is one inversion.",
         prov("Rule T then Rule S, each built on a 3D conformer", ROH),
         lead(S["r2butanol"], "(R)-butan-2-ol", "(R)-butan-2-ol, then TsCl, then NaBr"), level=2, concepts=LG)

    s = S["butanol"]
    _, o = the_oh(s)
    prod = mol(tosylate(s))
    kept_co = prod.HasSubstructMatch(Chem.MolFromSmarts("[CH2][OX2][SX4]"))
    lost_oh = not prod.HasSubstructMatch(Chem.MolFromSmarts("[OX2H]"))
    derived = "oh" if kept_co and lost_oh else None
    mcq(node, "u5-ts-bond", "An alcohol becomes a tosylate, and one bond in the alcohol breaks along the way.",
        [("oh", "The O-H bond", "Pyridine takes the alcohol's H while O bonds to S. Carbon keeps its O, which is why its configuration survives."),
         ("co", "The C-O bond", "If C-O broke, carbon would lose its oxygen. The product would then not be an O-tosyl compound at all."),
         ("ch", "A C-H bond", "No C-H bond takes part. Only the oxygen's H is acidic enough for pyridine to remove.")],
        derived, "oh",
        "Pyridine can only pull off a proton that is acidic enough, and in an alcohol that means the O-H one. So the O-H bond breaks, and the carbon is left alone until a nucleophile arrives later.",
        prov("graph comparison: product keeps the C-O bond and has no O-H", ROH),
        lead(ots, "(2R)-butan-2-yl 4-methylbenzenesulfonate", "a tosylate"), concepts=LG)

    s = S["cyhexol"]
    oms = tosylate(s, "S(=O)(=O)C")
    pick(node, "u5-ts-mesyl", "Swap TsCl for MsCl and pyridine for Et₃N, then run the same reaction on cyclohexanol.",
         [("oms", oms, "cyclohexyl methanesulfonate", "Cyclohexyl mesylate",
           "MsCl works like TsCl. The alcohol's O bonds to S, while Et₃N takes the H, ending up as Et₃NH⁺Cl⁻."),
          ("cl", "ClC1CCCCC1", "chlorocyclohexane", "Chlorocyclohexane",
           "The chloride ends up as Et₃NH⁺Cl⁻. The new group sits on oxygen."),
          ("ene", "C1=CCCCC1", "cyclohexene", "Cyclohexene",
           "Et₃N only takes the O-H proton here. Elimination needs a later, stronger push.")],
         [oms], "oms",
         "MsCl reacts at the O-H the same way TsCl did, so the ring carbon keeps its oxygen. A mesylate carries a methyl on sulfur where a tosylate carries a tolyl ring, and it does the same job.",
         prov("Rule T with a methanesulfonyl group", ROH),
         lead(s, "cyclohexanol", "cyclohexanol + MsCl, Et₃N"), concepts=LG)


# ---------------------------------------------------------------------------
# u5-dehydration
# ---------------------------------------------------------------------------

def node_dehydration() -> None:
    node = "u5-dehydration"
    s = S["cyhexol"]
    c, o = the_oh(s)
    pick(node, "u5-dh-meet", "Heat cyclohexanol in H₂SO₄. The heat is part of the answer.",
         [("ene", zaitsev(e1(s, c, o)) or "C", "cyclohexene", "Cyclohexene",
           "Acid turns the OH into water, which leaves. The cation then loses a neighbouring H to make the C=C."),
          ("one", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "That would be an oxidation, which sulfuric acid cannot do. It removes water, not H₂ from the C-O carbon."),
          ("ether", "C1CCC(CC1)OC1CCCCC1", "(cyclohexyloxy)cyclohexane", "Dicyclohexyl ether",
           "Ethers form at lower temperature. With heat, loss of water to the alkene wins.")],
         e1(s, c, o), "ene",
         "Acid turns the OH into water, which can leave. The cation left behind then loses an H from the next carbon over, and that makes the C=C. Heat tips the balance toward this alkene rather than the ether.",
         prov("Rule C then E1: every beta H loss enumerated, one product", ROH,
              "heat favours the alkene over the ether"),
         lead(s, "cyclohexanol", "cyclohexanol, H₂SO₄, heat"), level=0, concepts=REARR)

    s = S["2mb2ol"]
    c, o = the_oh(s)
    pick(node, "u5-dh-zaitsev", "In hot H₂SO₄, 2-methylbutan-2-ol can lose an H from more than one neighbour.",
         [("tri", "CC=C(C)C", "2-methylbut-2-ene", "2-Methylbut-2-ene",
           "Its C=C carries three carbons. The more substituted alkene is the more stable one, so it is the major product."),
          ("di", "C=C(C)CC", "2-methylbut-1-ene", "2-Methylbut-1-ene",
           "This forms too, but its C=C carries only two carbons. Being less stable, it is the minor product."),
          ("shift", "C=CC(C)C", "3-methylbut-1-ene", "3-Methylbut-1-ene",
           "That would need a C=C away from the cation carbon. The double bond forms at the cation.")],
         [zaitsev(e1(s, c, o))] if zaitsev(e1(s, c, o)) else None, "tri",
         "The cation has two kinds of H in reach, on a CH₃ and on the CH₂. Losing the CH₂ hydrogen puts three carbons on the C=C, the more stable alkene, and that one is major.",
         prov("E1 products enumerated, ranked by carbons on the C=C", ROH, "Zaitsev: the most substituted alkene is major"),
         lead(s, "2-methylbutan-2-ol", "2-methylbutan-2-ol, H₂SO₄, heat"), concepts=REARR)

    s = S["1mecyhexol"]
    c, o = the_oh(s)
    pick(node, "u5-dh-ring", "Heated with H₃PO₄, 1-methylcyclohexan-1-ol can put its C=C in the ring or outside it.",
         [("endo", "CC1=CCCCC1", "1-methylcyclohex-1-ene", "1-Methylcyclohexene",
           "The C=C inside the ring carries three carbons. That beats the two-carbon exocyclic alkene."),
          ("exo", "C=C1CCCCC1", "methylidenecyclohexane", "Methylenecyclohexane",
           "Losing an H from the methyl gives a C=C with only two carbons on it, which makes it the minor product."),
          ("far", "CC1CC=CCC1", "4-methylcyclohex-1-ene", "4-Methylcyclohexene",
           "The double bond has to start at the cation carbon, C1. This one is three carbons away.")],
         [zaitsev(e1(s, c, o))] if zaitsev(e1(s, c, o)) else None, "endo",
         "Inside the ring the C=C carries three carbons. Out on the methyl it carries only two. More carbons on the double bond means a more stable alkene, so the ring alkene is what you mostly get.",
         prov("E1 products enumerated, ranked by carbons on the C=C", ROH, "Zaitsev: the most substituted alkene is major"),
         lead(s, "1-methylcyclohexan-1-ol", "1-methylcyclohexanol, H₃PO₄, heat"), concepts=REARR)

    s = S["33dmb2ol"]
    c, o = the_oh(s)
    pick(node, "u5-dh-shift", "Heat 3,3-dimethylbutan-2-ol in H₂SO₄ and follow its cation all the way to the alkene.",
         [("tetra", "CC(C)=C(C)C", "2,3-dimethylbut-2-ene", "2,3-Dimethylbut-2-ene",
           "The secondary cation sits next to a carbon with three methyls. A methyl shift makes it tertiary, then the most substituted C=C forms."),
          ("plain", "C=CC(C)(C)C", "3,3-dimethylbut-1-ene", "3,3-Dimethylbut-1-ene",
           "That alkene comes from the unshifted cation. A methyl shift that turns secondary into tertiary happens first."),
          ("hof", "C=C(C)C(C)C", "2,3-dimethylbut-1-ene", "2,3-Dimethylbut-1-ene",
           "This has the right skeleton after the shift, but its C=C carries two carbons. The four-carbon alkene is major.")],
         [zaitsev(e1(s, c, o))] if zaitsev(e1(s, c, o)) else None, "tetra",
         "The first cation is secondary, and the carbon beside it holds three methyls. One methyl moves over to make the cation tertiary, and only then does an H leave, from the side that puts four carbons on the C=C.",
         prov("Rule C: methyl shift to the tertiary carbon, then E1 products ranked", ROH, "Zaitsev: the most substituted alkene is major"),
         lead(s, "3,3-dimethylbutan-2-ol", "3,3-dimethylbutan-2-ol, H₂SO₄, heat"), level=2, concepts=REARR)

    pick(node, "u5-dh-pocl3", "3,3-Dimethylbutan-2-ol again, but this time with POCl₃ in pyridine.",
         [("plain", "C=CC(C)(C)C", "3,3-dimethylbut-1-ene", "3,3-Dimethylbut-1-ene",
           "POCl₃ turns the OH into a leaving group, and pyridine removes a beta H in the same step. With no cation there is no shift. Only the CH₃ side has an H to remove."),
          ("tetra", "CC(C)=C(C)C", "2,3-dimethylbut-2-ene", "2,3-Dimethylbut-2-ene",
           "That needs the methyl shift. A shift needs a cation, which the POCl₃ route never makes."),
          ("hof", "C=C(C)C(C)C", "2,3-dimethylbut-1-ene", "2,3-Dimethylbut-1-ene",
           "This skeleton has moved too. Without a cation the carbons stay where they are.")],
         e1(s, c, o, allow_shift=False), "plain",
         "On the POCl₃ route pyridine takes the H in the same step the oxygen leaves, so no cation ever forms and nothing can rearrange. The only H in reach is on the CH₃, and that decides where the C=C goes.",
         prov("E2 with no cation: beta H loss enumerated from the unshifted carbon", ROH),
         lead(s, "3,3-dimethylbutan-2-ol", "3,3-dimethylbutan-2-ol, POCl₃, pyridine"), level=2, concepts=REARR)

    cands = {"tert": S["tbuoh"], "sec": "CCC(C)O", "prim": S["butanol"]}
    fastest = max(cands, key=lambda k: alcohol_class(cands[k]))
    pick(node, "u5-dh-rate", "Three alcohols race to dehydrate in hot H₂SO₄.",
         [("tert", cands["tert"], "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "Its cation is tertiary, the most stabilised by neighbouring carbons. The slow step, losing water, is easiest here."),
          ("sec", cands["sec"], "butan-2-ol", "Butan-2-ol",
           "A secondary cation forms, but more slowly than a tertiary one."),
          ("prim", cands["prim"], "butan-1-ol", "Butan-1-ol",
           "A primary cation is too unstable to form freely. This one needs the harshest conditions.")],
         [cands[fastest]], "tert",
         "Losing water to make the cation is the slow step, so the alcohol that makes the most stable cation gets there first. That puts tertiary ahead of secondary, and secondary ahead of primary.",
         prov("alcohol class counted as carbon neighbours of the C-OH carbon", ROH,
              "E1 rate follows cation substitution"),
         lead("CCC(C)O", "butan-2-ol", "three alcohols, H₂SO₄"), concepts=REARR)

    s = S["2mecyhexol"]
    c, o = the_oh(s)
    pick(node, "u5-dh-hshift", "Heat 2-methylcyclohexan-1-ol in H₂SO₄, and check if a hydride shift changes anything.",
         [("tri", "CC1=CCCCC1", "1-methylcyclohex-1-ene", "1-Methylcyclohexene",
           "Whether or not the hydride shifts to make the tertiary cation, the best C=C to form carries three carbons."),
          ("di", "CC1CCCC=C1", "3-methylcyclohex-1-ene", "3-Methylcyclohexene",
           "This alkene forms by losing the H on the other side. Its C=C has only two carbons."),
          ("exo", "C=C1CCCCC1", "methylidenecyclohexane", "Methylenecyclohexane",
           "This is only possible from the shifted cation via the methyl H. Its C=C has two carbons, which makes it minor.")],
         [zaitsev(e1(s, c, o))] if zaitsev(e1(s, c, o)) else None, "tri",
         "Shift or no shift, the best C=C you can make carries three carbons. That trisubstituted alkene is the most stable, so it is major.",
         prov("Rule C: hydride shift to the tertiary carbon, E1 products ranked", ROH, "Zaitsev: the most substituted alkene is major"),
         lead(s, "2-methylcyclohexan-1-ol", "2-methylcyclohexanol, H₂SO₄, heat"), level=2, concepts=REARR)


# ---------------------------------------------------------------------------
# u5-oxidation
# ---------------------------------------------------------------------------

def node_oxidation() -> None:
    node = "u5-oxidation"
    s = S["propanol"]
    pick(node, "u5-ox-meet", "PCC in CH₂Cl₂ oxidises propan-1-ol, a primary alcohol.",
         [("ald", "CCC=O", "propanal", "Propanal",
           "PCC removes one H from O, one from the C-O carbon, then stops. With no water around, the aldehyde goes no further."),
          ("acid", "CCC(=O)O", "propanoic acid", "Propanoic acid",
           "Going on to the acid needs water to make the hydrate. PCC runs dry and stops at the aldehyde."),
          ("ene", "C=CC", "prop-1-ene", "Propene",
           "A dehydration would give that. PCC is an oxidant, which removes H₂ instead.")],
         no_rxn(s, oxidize(s, strong=False)), "ald",
         "PCC takes a primary alcohol one level up, to the aldehyde. It stops there because without water no hydrate forms to oxidise again.",
         prov("Rule O: one level for a mild oxidant", OXI),
         lead(s, "propan-1-ol", "propan-1-ol + PCC"), level=0, concepts=OXL)

    s = S["butanol"]
    pick(node, "u5-ox-jones", "Jones reagent (CrO₃, H₂SO₄, water) oxidises butan-1-ol. The water matters here.",
         [("acid", "CCCC(=O)O", "butanoic acid", "Butanoic acid",
           "In water the aldehyde forms its hydrate, a new C-OH that Jones oxidises again. That makes two levels, alcohol to acid."),
          ("ald", "CCCC=O", "butanal", "Butanal",
           "That is where PCC stops. Jones runs in water, so the aldehyde keeps going."),
          ("ket", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "A ketone needs the OH on an inner carbon. Here it is on C1.")],
         no_rxn(s, oxidize(s, strong=True)), "acid",
         "The aldehyde does form first. In water it adds H₂O to make a hydrate with a fresh C-OH, and Jones oxidises that too, which takes it two steps up the ladder to the carboxylic acid.",
         prov("Rule O: a strong oxidant goes on to the acid", OXI),
         lead(s, "butan-1-ol", "butan-1-ol + Jones reagent"), concepts=OXL)

    s = "CCC(C)O"
    pick(node, "u5-ox-sec", "PCC oxidises butan-2-ol, where the OH sits on an inner carbon.",
         [("ket", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "A secondary alcohol has one H on its C-OH carbon. Removing it with the O-H gives the ketone."),
          ("ald", "CCCC=O", "butanal", "Butanal",
           "An aldehyde needs the oxygen on an end carbon. Oxidation never moves the oxygen."),
          ("acid", "CCC(C)C(=O)O", "2-methylbutanoic acid", "2-Methylbutanoic acid",
           "That adds a carbon, which no oxidant does. An oxidant only changes the bonds to O or H on the carbon that already holds the O.")],
         no_rxn(s, oxidize(s, strong=False)), "ket",
         "The C-OH carbon in butan-2-ol has only one H. Take that H and the O-H hydrogen away and you have a ketone. No C-H is left on that carbon, so it can go no further.",
         prov("Rule O: one level for a secondary alcohol", OXI),
         lead(s, "butan-2-ol", "butan-2-ol + PCC"), concepts=OXL)

    s = S["tbuoh"]
    pick(node, "u5-ox-tert", "Add Jones reagent to 2-methylpropan-2-ol and look at the carbon that holds the OH.",
         [("none", s, "2-methylpropan-2-ol", "No reaction",
           "The C-OH carbon has no H to lose. Breaking a C-C bond is beyond these conditions."),
          ("ald", "CC(C)C=O", "2-methylpropanal", "2-Methylpropanal",
           "That moves the oxygen to another carbon. Oxidation works on the carbon that holds the O."),
          ("acid", "CC(C)C(=O)O", "2-methylpropanoic acid", "2-Methylpropanoic acid",
           "Going to an acid needs two C-H bonds on the C-OH carbon. A tertiary alcohol has none.")],
         no_rxn(s, oxidize(s, strong=True)), "none",
         "Every oxidant in this lesson works by taking an H off the C-OH carbon. This one holds three methyls and the OH, so it has no H to give, and the alcohol comes through unchanged.",
         prov("Rule O: the C-OH carbon has no H, nothing is oxidised", OXI),
         lead(s, "2-methylpropan-2-ol", "2-methylpropan-2-ol + Jones reagent"), concepts=OXL)

    s = S["cyhexmeoh"]
    pick(node, "u5-ox-pcc-ring", "Cyclohexylmethanol reacts with PCC. Classify the alcohol before you look at the options.",
         [("ald", "O=CC1CCCCC1", "cyclohexanecarbaldehyde", "Cyclohexanecarbaldehyde",
           "The OH is on a CH₂, so this is a primary alcohol. PCC takes it one level, to the aldehyde."),
          ("acid", "OC(=O)C1CCCCC1", "cyclohexanecarboxylic acid", "Cyclohexanecarboxylic acid",
           "Jones would make this. PCC has no water to make the hydrate."),
          ("ket", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "That drops the CH₂ carbon, whereas oxidation keeps every carbon.")],
         no_rxn(s, oxidize(s, strong=False)), "ald",
         "The OH sits on a CH₂ outside the ring, and that CH₂ has only one carbon neighbour, which makes this a primary alcohol. PCC takes a primary alcohol one level, to the aldehyde.",
         prov("Rule O: one level for a mild oxidant", OXI),
         lead(s, "cyclohexylmethanol", "cyclohexylmethanol + PCC"), concepts=OXL)

    cands = {"sec": S["cyhexol"], "prim": S["cyhexmeoh"], "tert": S["1mecyhexol"]}
    ketone = [k for k, v in cands.items() if oxidize(v, strong=True) and mol(oxidize(v, True)[0]).HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]"))]
    pick(node, "u5-ox-which-ketone", "Run Jones reagent over all three alcohols. Only one stops at a ketone.",
         [("sec", cands["sec"], "cyclohexanol", "Cyclohexanol",
           "It is secondary, with one H on the C-OH carbon. Losing that H gives cyclohexanone, where it stops."),
          ("prim", cands["prim"], "cyclohexylmethanol", "Cyclohexylmethanol",
           "Jones takes a primary alcohol like this past the aldehyde to the carboxylic acid."),
          ("tert", cands["tert"], "1-methylcyclohexan-1-ol", "1-Methylcyclohexanol",
           "It is tertiary. With no H on the C-OH carbon, nothing happens.")],
         [cands[ketone[0]]] if len(ketone) == 1 else None, "sec",
         "A secondary carbinol carbon has only one H to lose. That is why ketones come from secondary alcohols, whatever the oxidant.",
         prov("Rule O applied to each alcohol, product class read by SMARTS", OXI),
         lead(S["cyhexol"], "cyclohexanol", "three alcohols + Jones reagent"), concepts=OXL)


# ---------------------------------------------------------------------------
# u5-williamson
# ---------------------------------------------------------------------------

def node_williamson() -> None:
    node = "u5-williamson"
    prod = swap("CI", 0, 1, "OCC")
    pick(node, "u5-wl-meet", "Sodium ethoxide and iodomethane share a flask. One atom attacks and another leaves.",
         [("ether", prod, "methoxyethane", "Methoxyethane",
           "Ethoxide's O attacks the CH₃ carbon from behind, pushing out iodide. That SN2 step makes the C-O-C bond."),
          ("diethyl", "CCOCC", "ethoxyethane", "Ethoxyethane",
           "Each partner brings one carbon group. Ethoxide gives the ethyl, iodomethane the methyl."),
          ("ene", "C=C", "ethene", "Ethene",
           "Iodomethane has no carbon next door to lose an H from. It cannot eliminate.")],
         [prod], "ether",
         "Ethoxide's oxygen comes in behind the CH₃ carbon and pushes iodide out the other side. That backside attack only works on an uncrowded carbon, which is why a Williamson needs a methyl or primary halide.",
         prov("Rule W: alkoxide O onto the halide carbon", ETH),
         lead("CC[O-].[Na+]", "sodium ethoxide", "sodium ethoxide + CH₃I"), level=0, concepts=DEPROT)

    pairs = {"good": ("CC(C)(C)[O-]", "CI"), "bad": ("C[O-]", "CC(C)(C)Br"), "none": ("CO", "CC(C)(C)O")}
    ok = [k for k, (alk, hal) in pairs.items() if k != "none" and williamson_ok(alk, hal)]
    mcq(node, "u5-wl-pair", "Plan 2-methoxy-2-methylpropane by Williamson. Only one pair of partners will work.",
        [("good", "(CH₃)₃CO⁻ with CH₃I", "The halide carbon is a methyl, the best SN2 target. The bulky part rides on the alkoxide, where bulk does no harm."),
         ("bad", "CH₃O⁻ with (CH₃)₃CBr", "A tertiary halide cannot be attacked from behind. Methoxide acts as a base and makes 2-methylpropene."),
         ("none", "CH₃OH with (CH₃)₃COH", "These are two neutral alcohols. Neither carries a leaving group, and you have no alkoxide to attack with.")],
        ok[0] if len(ok) == 1 else None, "good",
        "On paper, methoxide plus tert-butyl bromide joins the same two halves, so it looks as good as the right pair. It fails because a tertiary carbon cannot be attacked from behind, so methoxide acts as a base and makes 2-methylpropene instead. Bulk is harmless on the attacking side, but the carbon being hit has to be open, so the tert-butyl goes on oxygen and the methyl on iodine.",
        prov("Rule W tested on each disconnection: the halide carbon must be methyl or primary sp3", ETH),
        lead("COC(C)(C)C", "2-methoxy-2-methylpropane", "the target ether"), concepts=DEPROT,
        tiles={"good": oc.together(named(pairs["good"][0], "2-methylpropan-2-olate"), named(pairs["good"][1], "iodomethane")),
               "bad": oc.together(named(pairs["bad"][0], "methoxide"), named(pairs["bad"][1], "2-bromo-2-methylpropane")),
               "none": oc.together(named(pairs["none"][0], "methanol"), named(pairs["none"][1], "2-methylpropan-2-ol"))})

    s = "CC(C)(C)Br"
    c, x = match_one(s, "[CX4]Br")
    ene = e1(s, c, x, allow_shift=False)
    pick(node, "u5-wl-e2", "Mix sodium methoxide with 2-bromo-2-methylpropane, a tertiary halide.",
         [("ene", ene[0] if ene else "C", "2-methylprop-1-ene", "2-Methylpropene",
           "Three methyls block the back of the C-Br carbon, so methoxide takes a beta H instead, which is an E2."),
          ("ether", "COC(C)(C)C", "2-methoxy-2-methylpropane", "2-Methoxy-2-methylpropane",
           "That ether needs backside attack at a tertiary carbon, which is too crowded."),
          ("alc", "CC(C)(C)O", "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "There is no water or hydroxide here to supply the OH.")],
         ene if not williamson_ok("C[O-]", s) else None, "ene",
         "Three methyls wall off the back of the C-Br carbon, so methoxide cannot get in to substitute. It grabs a neighbouring H instead, and that E2 gives the alkene.",
         prov("Rule W fails (tertiary halide carbon); E2 products enumerated", ETH,
              "a tertiary halide with an alkoxide eliminates"),
         lead(s, "2-bromo-2-methylpropane", "2-bromo-2-methylpropane + NaOCH₃"), concepts=DEPROT)

    s = "OCCCCBr"
    m = mol(s)
    o = match_one(s, "[OX2H]")[0]
    c, x = match_one(s, "[CX4]Br")
    rw = fixed(m)
    set_h(rw, o, -1)
    rw.RemoveBond(c, x)
    rw.AddBond(o, c, Chem.BondType.SINGLE)
    rw = drop_fragment(rw, o)
    ring = finish(rw)
    pick(node, "u5-wl-ring", "4-Bromobutan-1-ol has OH at one end of the chain and Br at the other. Now add NaH.",
         [("thf", ring, "oxolane", "Oxolane (THF)",
           "NaH removes the O-H proton. The alkoxide reaches back to the C-Br carbon of its own chain and closes a five-membered ring."),
          ("ene", "C=CCCO", "but-3-en-1-ol", "But-3-en-1-ol",
           "The C-Br carbon is primary, which favours SN2. A five-membered ring also closes fast."),
          ("ald", "O=CCCCBr", "4-bromobutanal", "4-Bromobutanal",
           "NaH is a base, not an oxidant. All it does is take H⁺ from O.")],
         [ring], "thf",
         "The alkoxide can reach back to a C-Br carbon on its own chain, so a Williamson can happen inside one molecule. Count atoms to see the ring size.",
         prov("Rule W applied intramolecularly: O-H off, O bonded to the C-Br carbon", ETH,
              "a five-membered ring closes faster than the molecule finds a partner"),
         lead(s, "4-bromobutan-1-ol", "4-bromobutan-1-ol + NaH"), level=2, concepts=DEPROT)

    pairs = {"good": ("[O-]c1ccccc1", "CI"), "aryl": ("C[O-]", "Brc1ccccc1")}
    ok = [k for k, (alk, hal) in pairs.items() if williamson_ok(alk, hal)]
    mcq(node, "u5-wl-aryl", "Build methoxybenzene from an alkoxide and a halide.",
        [("good", "PhO⁻ with CH₃I", "Phenoxide's O attacks the methyl carbon. Methyl is the ideal SN2 partner."),
         ("aryl", "CH₃O⁻ with PhBr", "Bromobenzene's C-Br carbon is sp² and inside the ring, so nothing can attack it from behind."),
         ("none", "PhOH with CH₃OH", "Neither partner has a leaving group, nor is either one an alkoxide.")],
        ok[0] if len(ok) == 1 else None, "good",
        "Bromobenzene's C-Br carbon is sp² and sits inside the ring, so nothing can reach its back side. Put the ring on the oxygen instead and let phenoxide attack a methyl.",
        prov("Rule W: the halide carbon must be sp3 methyl or primary; aromatic carbon fails", ETH),
        lead("COc1ccccc1", "methoxybenzene", "the target ether"), concepts=DEPROT,
        tiles={"good": oc.together(named(pairs["good"][0], "phenoxide"), named(pairs["good"][1], "iodomethane")),
               "aryl": oc.together(named(pairs["aryl"][0], "methoxide"), named(pairs["aryl"][1], "bromobenzene")),
               "none": oc.together(named("Oc1ccccc1", "phenol"), named("CO", "methanol"))})

    s = S["r2butanol"]
    eth = o_alkylate(s, "C")
    pick(node, "u5-wl-retain", "First NaH, then CH₃I, on (R)-butan-2-ol. The SN2 step hits only one carbon.",
         [("ret", eth, "(2R)-2-methoxybutane", "(R)-2-Methoxybutane",
           "The new bond is O-CH₃. The stereocentre's C-O bond is never broken, so R stays R."),
          ("inv", mirror(eth), "(2S)-2-methoxybutane", "(S)-2-Methoxybutane",
           "Inversion can only happen at the carbon the nucleophile hits, and here that is the CH₃ of iodomethane, which is not a stereocentre."),
          ("ene", "CC=CC", "but-2-ene", "But-2-ene",
           "With no neighbouring carbon on iodomethane, there is no H for a base to pull off in an elimination.")],
         [eth], "ret",
         "The carbon that gets attacked is the CH₃ of iodomethane, not the stereocentre. The stereocentre's C-O bond never breaks, so R stays R.",
         prov("Rule W: O-H becomes O-CH3, the stereocentre's bonds are untouched", ETH),
         lead(s, "(R)-butan-2-ol", "(R)-butan-2-ol, NaH, then CH₃I"), concepts=DEPROT)


# ---------------------------------------------------------------------------
# u5-protecting
# ---------------------------------------------------------------------------

TBS = "[SiH](C)(C)C(C)(C)C"


def node_protecting() -> None:
    node = "u5-protecting"
    s = S["butanol"]
    tbs = o_alkylate(s, TBS)
    pick(node, "u5-pg-meet", "TBSCl and imidazole react with butan-1-ol. Watch what happens to the O-H.",
         [("tbs", tbs, "butoxy(tert-butyl)dimethylsilane", "The TBS ether",
           "The alcohol's O bonds to silicon as chloride leaves Si. The OH is now masked as O-Si."),
          ("cl", "CCCCCl", "1-chlorobutane", "1-Chlorobutane",
           "Chloride leaves silicon, ending up with imidazole as a salt. The carbon is never touched."),
          ("none", s, "butan-1-ol", "No reaction",
           "The reaction does go. Imidazole helps the O attack silicon, which forms a strong Si-O bond.")],
         [tbs], "tbs",
         "The alcohol's oxygen attacks silicon as chloride leaves, turning O-H into O-SiR₃. That ether survives bases and Grignards, because the O-H proton a Grignard would grab is gone.",
         prov("Rule P: O-H becomes O-Si, the C-O bond is kept", PROT),
         lead(s, "butan-1-ol", "butan-1-ol + TBSCl, imidazole"), level=0, concepts=PROTECT)

    pick(node, "u5-pg-tbaf", "Fluoride from TBAF reaches the TBS ether of butan-1-ol.",
         [("oh", silyl_off(tbs), "butan-1-ol", "Butan-1-ol",
           "Fluoride attacks silicon, breaking the Si-O bond. The alcohol comes back unchanged."),
          ("f", "CCCCF", "1-fluorobutane", "1-Fluorobutane",
           "Fluoride goes to silicon, never to carbon. The C-O bond is never touched."),
          ("same", tbs, "butoxy(tert-butyl)dimethylsilane", "The TBS ether, unchanged",
           "TBAF is the standard way off, because the Si-F bond formed is stronger than the Si-O bond lost.")],
         [silyl_off(tbs)], "oh",
         "The Si-F bond fluoride makes is stronger than the Si-O bond it breaks, so fluoride goes for silicon and leaves carbon alone. The alcohol comes back exactly as it was before you protected it.",
         prov("Rule P: TBAF cuts Si-O only", PROT, "fluoride removes silyl ethers selectively"),
         lead(tbs, "butoxy(tert-butyl)dimethylsilane", "the TBS ether + TBAF"), concepts=PROTECT)

    s = "OCCCCBr"
    protic = mol(s).HasSubstructMatch(Chem.MolFromSmarts("[O,N;!H0]"))
    mcq(node, "u5-pg-why", "You plan to make a Grignard from 4-bromobutan-1-ol, and something may need masking first.",
        [("oh", "The OH group", "A Grignard is a strong base. Formed next to an O-H, it takes that proton, destroying itself."),
         ("br", "The C-Br bond", "C-Br is where magnesium inserts. Masking it would stop the Grignard forming at all."),
         ("none", "Nothing, it works as drawn", f"The O-H proton, pKa {pk('alcohol')}, is far more acidic than the Grignard's conjugate acid, an alkane C-H at {pk('alkane_ch')}, so it quenches the reagent.")],
        "oh" if protic else None, "oh",
        "The C-Br looks like the end to worry about, but that is where magnesium has to insert, so it must stay free. The OH is the problem. "
        "A Grignard is a strong base, and an O-H proton is far more acidic than the Grignard's conjugate acid. "
        "Leave the OH bare and the reagent takes that proton and destroys itself, which is why you protect any O-H or N-H before making a Grignard or organolithium. "
        f"In numbers: the Grignard's conjugate acid is an alkane C-H, pKa {pk('alkane_ch')}, and the O-H is pKa {pk('alcohol')}. "
        f"The alkane is the weaker acid, so Keq ≈ 10^({pk('alkane_ch')} − {pk('alcohol')}) = 10^{PKA_TABLE['alkane_ch'] - PKA_TABLE['alcohol']:g}.",
        prov("protic H found by SMARTS on O or N", PROT, "a Grignard is destroyed by any O-H or N-H in the same molecule"),
        lead(s, "4-bromobutan-1-ol", "4-bromobutan-1-ol, then Mg"), concepts=PROTECT,
        brief=f"pKa: alcohol O-H {pk('alcohol')}, alkane C-H {pk('alkane_ch')} (the Grignard's conjugate acid).")

    s = S["cyhexol"]
    bn = o_alkylate(s, "Cc1ccccc1")
    pick(node, "u5-pg-benzyl", "NaH, then benzyl bromide, on cyclohexanol. The benzyl could end up on O or on C.",
         [("bn", bn, "(benzyloxy)cyclohexane", "Benzyl cyclohexyl ether",
           "NaH makes the alkoxide, which attacks the benzylic CH₂ by SN2. This is a Williamson that installs a protecting group."),
          ("br", "BrC1CCCCC1", "bromocyclohexane", "Bromocyclohexane",
           "Bromide is the leaving group. It stays off carbon in this step."),
          ("cbn", "OC1(Cc2ccccc2)CCCCC1", "1-benzylcyclohexan-1-ol", "1-Benzylcyclohexanol",
           "Because the nucleophile is the oxygen, the benzyl group ends up on O and the ring carbon gains nothing.")],
         [bn], "bn",
         "The alkoxide attacks the benzylic CH₂ by SN2, so a benzyl ether forms by Williamson. Once on, the benzyl group rides through acid or base, and most oxidants leave it alone too.",
         prov("Rule W: alkoxide O onto the benzylic CH2", PROT),
         lead(s, "cyclohexanol", "cyclohexanol, NaH, then BnBr"), concepts=PROTECT)

    pieces = benzyl_off(bn)
    pick(node, "u5-pg-h2", "Benzyl cyclohexyl ether sits under H₂ with Pd/C, and one C-O bond breaks.",
         [("oh", S["cyhexol"], "cyclohexanol", "Cyclohexanol",
           "H₂ on Pd cuts the benzylic C-O bond. The cyclohexyl side keeps its O, gaining an H, while the benzyl side leaves as toluene."),
          ("bnoh", "OCc1ccccc1", "phenylmethanol", "Benzyl alcohol",
           "That would cut the other C-O bond. Hydrogenolysis breaks the bond to the benzylic carbon."),
          ("ring", "C1CCC(CC1)COC1CCCCC1", "(cyclohexylmethoxy)cyclohexane", "Ring reduced, ether kept",
           "Pd/C with H₂ at room conditions cleaves the benzylic C-O bond long before it reduces a benzene ring.")],
         pieces, "oh",
         "Of the two C-O bonds, H₂ on Pd cuts the one to the benzylic CH₂, and each end picks up an H. The cyclohexyl side keeps its oxygen and comes off as the alcohol, while the benzyl side leaves as toluene.",
         prov("Rule P: the O-CH2Ph bond is cut, H onto both ends", PROT, "H2, Pd/C cleaves benzylic C-O before reducing the ring"),
         lead(bn, "(benzyloxy)cyclohexane", "the benzyl ether + H₂, Pd/C"), concepts=PROTECT)

    both = o_alkylate("OCCCCOCc1ccccc1", TBS)
    off = silyl_off(both)
    pick(node, "u5-pg-orthogonal", "This molecule carries a TBS ether and a benzyl ether, and the only reagent is TBAF.",
         [("tbs", off, "4-(benzyloxy)butan-1-ol", "Benzyl kept, TBS removed",
           "TBAF attacks only silicon. The benzyl ether has none and comes through intact."),
          ("both", "OCCCCO", "butane-1,4-diol", "Both groups removed",
           "Each group comes off with its own reagent. TBAF does not remove a benzyl ether, but H₂ on Pd does."),
          ("bn", "OCCCCO" + TBS.replace("[SiH]", "[Si]"), "4-[(tert-butyldimethylsilyl)oxy]butan-1-ol", "TBS kept, benzyl removed",
           "You would need H₂ on Pd to take the benzyl off. Fluoride cannot cut a C-O bond.")],
         [off], "tbs",
         "Fluoride attacks only silicon, and the benzyl ether has none, so it sits through TBAF untouched. It would take H₂ on Pd to cut that benzylic C-O. Chemists call groups that come off with separate reagents like this orthogonal.",
         prov("Rule P: TBAF cuts Si-O only", PROT, "fluoride removes silyl ethers and leaves benzyl ethers"),
         lead(both, "tert-butyl[4-(benzyloxy)butoxy]dimethylsilane", "TBS and benzyl ethers + TBAF"), level=2, concepts=PROTECT)

    thp = thp_ether(S["butanol"])
    pick(node, "u5-pg-thp", "A trace of acid joins butan-1-ol to dihydropyran, and a cation decides where they bond.",
         [("c2", thp, "2-butoxyoxane", "2-Butoxyoxane (THP ether)",
           "Acid protonates the C=C to put the cation next to the ring O, where O can share its lone pair. The alcohol bonds to that carbon."),
          ("c3", "CCCCOC1CCCOC1", "3-butoxyoxane", "3-Butoxyoxane",
           "A cation on that carbon gets no help from the ring oxygen, so it does not form."),
          ("none", S["butanol"], "butan-1-ol", "No reaction",
           "A trace of acid is all it takes, because the oxygen-stabilised cation forms easily.")],
         [thp], "c2",
         "A THP ether is an acetal. The alcohol bonds to the carbon beside the ring O, the one carbon where that oxygen can stabilise the cation with its lone pair.",
         prov("Rule P: alcohol O onto the C=C carbon bonded to ring O, H onto the other", PROT,
              "the cation forms on the carbon next to the ring oxygen"),
         lead("C1=COCCC1", "3,4-dihydro-2H-pyran", "butan-1-ol + dihydropyran, H⁺"), concepts=PROTECT)


# ---------------------------------------------------------------------------
# u5-epoxidation
# ---------------------------------------------------------------------------

def node_epoxidation() -> None:
    node = "u5-epoxidation"
    s = S["cyhexene"]
    ep = add_across(s, "epoxide")
    pick(node, "u5-ep-meet", "mCPBA is a peracid with one oxygen to hand over, and cyclohexene is the alkene.",
         [("ep", ep[0], "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "Cyclohexene oxide",
           "The peracid hands one O to both alkene carbons at once, from one face. A three-membered C-O-C ring forms."),
          ("diol", add_across(s, "anti")[0], "(1R,2R)-cyclohexane-1,2-diol", "trans-Cyclohexane-1,2-diol",
           "The diol needs a second step, aqueous acid to open the epoxide. mCPBA alone stops at the epoxide."),
          ("one", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "One oxygen goes across the C=C, bonded to both carbons, so no C=O forms.")],
         ep, "ep",
         "The peracid hands one oxygen to both alkene carbons at the same moment, from one face. That single O bonded to both carbons closes a three-membered C-O-C ring, which is the epoxide.",
         prov("O placed on one face of the C=C in 3D, both faces run, configuration read back", ALK),
         lead(s, "cyclohexene", "cyclohexene + mCPBA"), level=0, concepts=SYN)

    z, e = add_across(S["zbut"], "epoxide"), add_across(S["ebut"], "epoxide")
    pick(node, "u5-ep-cis", "mCPBA epoxidises (Z)-but-2-ene, whose two methyls start out cis.",
         [("cis", z[0], "(2R,3S)-2,3-dimethyloxirane", "cis-2,3-Dimethyloxirane",
           "Both C-O bonds form at once on the same face, so the two methyls that were cis stay cis, which makes the product meso."),
          ("trans", e[0], cip_name(e[0], "2,3-dimethyloxirane", ("2", "3")), "trans-2,3-Dimethyloxirane",
           "Trans methyls would need rotation about the C-C bond mid reaction. A concerted addition gives no time to rotate."),
          ("ethyl", "CCC1CO1", "2-ethyloxirane", "2-Ethyloxirane",
           "The O bridges C2 and C3, the two carbons of the original C=C. The skeleton does not change.")],
         z, "cis",
         "Both C-O bonds form in the same instant, so there is no moment when the old C=C could rotate. Methyls that start cis finish cis, and a cis alkene always gives a cis epoxide. That is what stereospecific means.",
         prov("O placed on each face of the (Z) alkene in 3D; meso read back by comparing mirror images", ALK),
         lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene + mCPBA"), concepts=SYN)

    pick(node, "u5-ep-trans", "mCPBA again, now on (E)-but-2-ene. The product forms along with its mirror image.",
         [("trans", e[0], cip_name(e[0], "2,3-dimethyloxirane", ("2", "3")), "trans-2,3-Dimethyloxirane",
           "Trans methyls stay trans. Attack on either face gives one of the two mirror images, so the product is racemic."),
          ("cis", z[0], "(2R,3S)-2,3-dimethyloxirane", "cis-2,3-Dimethyloxirane",
           "Cis would mean the methyls swapped sides, which a one-step addition cannot do."),
          ("one", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "That is a rearranged, oxidised product. A peracid only adds O across the C=C.")],
         e, "trans",
         "The methyls start trans and never get a chance to swap, so the epoxide is trans too. The peracid can add from the top face or the bottom, and each face gives one of the two mirror images.",
         prov("O placed on each face of the (E) alkene in 3D; two enantiomers read back", ALK),
         lead(S["ebut"], "(E)-but-2-ene", "(E)-but-2-ene + mCPBA"), concepts=SYN)

    s = S["mecyhexene"]
    ep = add_across(s, "epoxide")
    pick(node, "u5-ep-methyl", "mCPBA epoxidises 1-methylcyclohexene (product shown as one enantiomer).",
         [("ep", ep[0], cip_name(ep[0], "1-methyl-7-oxabicyclo[4.1.0]heptane", ("1", "6")), "1-Methylcyclohexene oxide",
           "O bridges C1 and C2, the two carbons of the C=C. The methyl stays on C1."),
          ("one", "CC1CCCCC1=O", "2-methylcyclohexan-1-one", "2-Methylcyclohexanone",
           "No C=O forms, because the peracid adds one O to both alkene carbons."),
          ("diol", add_across(s, "syn")[0], cip_name(add_across(s, "syn")[0], "1-methylcyclohexane-1,2-diol"), "1,2-Diol, both OH on the same face",
           "A diol needs two oxygens, from OsO₄ or from opening the epoxide later. mCPBA delivers only one.")],
         ep, "ep",
         "The peracid only touches the two alkene carbons, adding its O to both. The methyl is on C1 before the reaction and stays there after, and the epoxide forms right where the C=C was.",
         prov("O placed on each face of the C=C in 3D", ALK),
         lead(s, "1-methylcyclohex-1-ene", "1-methylcyclohexene + mCPBA"), concepts=SYN)

    s = "OC1CCCCC1Br"
    o = match_one(s, "[OX2H]")[0]
    c, x = match_one(s, "[CX4]Br")
    rw = fixed(mol(s))
    set_h(rw, o, -1)
    rw.RemoveBond(c, x)
    rw.AddBond(o, c, Chem.BondType.SINGLE)
    rw = drop_fragment(rw, o)
    closed = finish(rw)
    chox = add_across(S["cyhexene"], "epoxide")[0]
    pick(node, "u5-ep-halohydrin", "Add NaOH to trans-2-bromocyclohexan-1-ol, whose OH sits right next to the C-Br carbon.",
         [("ep", chox, "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "Cyclohexene oxide",
           "Hydroxide removes the O-H proton. The alkoxide then pushes out bromide from the next carbon, closing the ring."),
          ("diol", "OC1CCCCC1O", "cyclohexane-1,2-diol", "Cyclohexane-1,2-diol",
           "Hydroxide could attack C-Br from outside, but the alkoxide is already in place next door, so ring closing wins."),
          ("one", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "Nothing here oxidises the C-OH carbon. The base only removes the O-H proton.")],
         [closed], "ep",
         "Halohydrin plus base is the second way into an epoxide. The base makes an alkoxide, which pushes out the halide next door by an intramolecular SN2.",
         prov("Rule W applied intramolecularly: O-H off, O bonded to the C-Br carbon", EPX,
              "the neighbouring alkoxide closes the ring faster than hydroxide substitutes"),
         lead("O[C@@H]1CCCC[C@H]1Br", "(1R,2R)-2-bromocyclohexan-1-ol", "trans-2-bromocyclohexanol + NaOH"),
         flat_key=True, concepts=GEOM)

    s = S["limonene"]
    m = mol(s)
    alkenes = m.GetSubstructMatches(Chem.MolFromSmarts("C=C"))
    def ep_at(a: int, b: int) -> str:
        rw = fixed(m)
        rw.GetBondBetweenAtoms(a, b).SetBondType(Chem.BondType.SINGLE)
        o = rw.AddAtom(Chem.Atom(8))
        rw.GetAtomWithIdx(o).SetNoImplicit(True)
        rw.AddBond(a, o, Chem.BondType.SINGLE)
        rw.AddBond(b, o, Chem.BondType.SINGLE)
        return finish(rw)
    ranked = sorted(alkenes, key=lambda ab: cdeg(m, ab[0]) + cdeg(m, ab[1]), reverse=True)
    best = ep_at(*ranked[0]) if cdeg(m, ranked[0][0]) + cdeg(m, ranked[0][1]) > cdeg(m, ranked[1][0]) + cdeg(m, ranked[1][1]) else None
    pick(node, "u5-ep-select", "Limonene has two C=C bonds, but there is only one equivalent of mCPBA.",
         [("ring", ep_at(*ranked[0]), "1-methyl-4-(prop-1-en-2-yl)-7-oxabicyclo[4.1.0]heptane", "The ring C=C epoxidised",
           "The ring alkene carries three carbons, the side chain alkene two. More alkyl groups make a C=C richer in electrons, which the peracid reacts with first."),
          ("side", ep_at(*ranked[1]), "2-methyl-2-(4-methylcyclohex-3-en-1-yl)oxirane", "The side chain C=C epoxidised",
           "That alkene has only two carbon groups, so it reacts more slowly. With one equivalent it mostly survives."),
          ("both", "CC12CCC(CC1O2)C1(C)CO1", "1-methyl-4-(2-methyloxiran-2-yl)-7-oxabicyclo[4.1.0]heptane", "Both C=C epoxidised",
           "One equivalent of mCPBA delivers one oxygen per molecule.")],
         [best] if best else None, "ring",
         "Alkyl groups make a C=C richer in electrons, and the ring alkene carries three carbons to the side chain's two. The peracid reacts with the richer one first, and one equivalent runs out before the other gets much.",
         prov("each C=C counted for carbon substituents, the epoxide built on the higher count", EPX,
              "a more substituted alkene reacts faster with a peracid"),
         lead(s, "1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene", "limonene + mCPBA (one equivalent)"), level=2, concepts=SYN)


# ---------------------------------------------------------------------------
# u5-ep-acid
# ---------------------------------------------------------------------------

def node_ep_acid() -> None:
    node = "u5-ep-acid"
    s = S["dmox"]
    acid, base = open_epoxide(s, True, "OC"), open_epoxide(s, False, "OC")
    pick(node, "u5-ea-meet", "In CH₃OH with a trace of H₂SO₄, 2,2-dimethyloxirane can open at either of two carbons.",
         [("more", acid[0], "2-methoxy-2-methylpropan-1-ol", "2-Methoxy-2-methylpropan-1-ol",
           "Acid protonates the epoxide O. The C-O bond to the tertiary carbon is the weakest, carrying the most + charge, so methanol attacks there."),
          ("less", base[0], "1-methoxy-2-methylpropan-2-ol", "1-Methoxy-2-methylpropan-2-ol",
           "Methoxide in base would give this by hitting the less crowded CH₂. Under acid, charge decides where the nucleophile goes."),
          ("diol", "CC(C)(O)CO", "2-methylpropane-1,2-diol", "2-Methylpropane-1,2-diol",
           "The nucleophile is the solvent, methanol, which makes the new group OCH₃.")],
         acid, "more",
         "The open CH₂ looks like the obvious target, since that is where an SN2 would go. Acid changes that. Once acid protonates the ring oxygen, the C-O bond to the tertiary carbon stretches and that carbon carries most of the + charge. Methanol follows the charge rather than the open space, so OCH₃ ends up on the tertiary carbon.",
         prov("Rule E: acid sends the nucleophile to the carbon with more carbon neighbours", EPO),
         lead(s, "2,2-dimethyloxirane", "2,2-dimethyloxirane + CH₃OH, H⁺"), level=0, concepts=GEOM)

    hbr = open_epoxide(s, True, "Br")
    pick(node, "u5-ea-hbr", "Add one equivalent of dry HBr to 2,2-dimethyloxirane.",
         [("more", hbr[0], "2-bromo-2-methylpropan-1-ol", "2-Bromo-2-methylpropan-1-ol",
           "Once HBr protonates the O, bromide attacks the tertiary carbon, which best holds the developing + charge."),
          ("less", open_epoxide(s, False, "Br")[0], "1-bromo-2-methylpropan-2-ol", "1-Bromo-2-methylpropan-2-ol",
           "Br on the CH₂ is the pattern for a basic, SN2-like opening. Here HBr protonates the epoxide first."),
          ("di", "CC(C)(Br)CBr", "1,2-dibromo-2-methylpropane", "1,2-Dibromo-2-methylpropane",
           "One equivalent of HBr opens the ring once. The OH left behind would need more HBr.")],
         hbr, "more",
         "Bromide follows the same rule as any nucleophile under acid. The more substituted carbon best holds the developing + charge, so that is where it bonds.",
         prov("Rule E: acid sends the nucleophile to the carbon with more carbon neighbours", EPO),
         lead(s, "2,2-dimethyloxirane", "2,2-dimethyloxirane + HBr"), concepts=GEOM)

    s = S["chox"]
    trans = open_epoxide(s, True, "O")
    cis = add_across(S["cyhexene"], "syn")
    pick(node, "u5-ea-trans", "Cyclohexene oxide sits in H₃O⁺ (the product comes as a pair of mirror images).",
         [("trans", trans[0], "(1R,2R)-cyclohexane-1,2-diol", "trans-Cyclohexane-1,2-diol",
           "Water attacks the back of the protonated C-O bond, so the new OH ends up on the face opposite the old one, which is trans."),
          ("cis", cis[0], "(1R,2S)-cyclohexane-1,2-diol", "cis-Cyclohexane-1,2-diol",
           "Cis needs both OH groups on one face. Backside attack puts them on opposite faces."),
          ("ene", "OC1CCCC=C1", "cyclohex-2-en-1-ol", "Cyclohex-2-en-1-ol",
           "Water is the nucleophile here. It opens the protonated epoxide without making any alkene.")],
         trans, "trans",
         "Water has to come in from the back of the protonated C-O bond, on the side away from the oxygen. The new OH and the old one finish on opposite faces, which on a ring means trans.",
         prov("Rule E: nucleophile placed behind the C-O bond in 3D, configuration read back", EPO),
         lead(add_across(S["cyhexene"], "epoxide")[0], "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "cyclohexene oxide + H₃O⁺"), concepts=GEOM)

    s = add_across(S["mecyhexene"], "epoxide")[0]
    a_set = open_epoxide(s, True, "OC")
    b_set = open_epoxide(s, False, "OC")
    a, b_, o = epoxide_atoms(s)
    more = a if cdeg(mol(s), a) > cdeg(mol(s), b_) else b_
    same_face = sn2_3d(s, more, o, "OC", keep_lg=True, invert=False)
    pick(node, "u5-ea-ring", "1-Methylcyclohexene oxide opens in CH₃OH with H⁺. Settle the carbon, then the face.",
         [("right", a_set[0], cip_name(a_set[0], "2-methoxy-2-methylcyclohexan-1-ol"), "OCH₃ on the tertiary C, trans to OH",
           "Under acid methanol attacks the more substituted carbon, C1, from the back. OCH₃ and OH end up trans."),
          ("regio", b_set[0], cip_name(b_set[0], "2-methoxy-1-methylcyclohexan-1-ol"), "OCH₃ on the CH, trans to OH",
           "Attack at the less crowded carbon is what base does. Acid favours the carbon that holds + charge better."),
          ("cis", same_face, cip_name(same_face, "2-methoxy-2-methylcyclohexan-1-ol"), "OCH₃ on the tertiary C, cis to OH",
           "The carbon is right but the face is wrong. The nucleophile comes in opposite the C-O bond that breaks, so the groups are trans.")],
         a_set, "right",
         "C1 carries the methyl, so it holds + charge better than C2, and under acid methanol goes there. It arrives from the back, opposite the C-O bond that breaks, which leaves OCH₃ trans to the OH.",
         prov("Rule E: regiochemistry by carbon neighbours, anti by 3D placement", EPO),
         lead(s, cip_name(s, "1-methyl-7-oxabicyclo[4.1.0]heptane", ("1", "6")), "1-methylcyclohexene oxide + CH₃OH, H⁺"),
         level=2, concepts=GEOM)

    s = S["dmox"]
    conds = {"acid": open_epoxide(s, True, "OC")[0], "base": open_epoxide(s, False, "OC")[0]}
    tert = [k for k, p in conds.items() if mol(p).HasSubstructMatch(Chem.MolFromSmarts("CO[CX4](C)(C)C"))]
    mcq(node, "u5-ea-conditions", "You want OCH₃ on the tertiary carbon of 2,2-dimethyloxirane, not the CH₂.",
        [("acid", "CH₃OH with H₂SO₄", "Protonating the O first lets the tertiary C-O bond stretch and carry + charge, which is why methanol bonds there."),
         ("base", "NaOCH₃ in CH₃OH", "Methoxide attacks without help from acid. Crowding decides, and it goes to the CH₂ carbon."),
         ("neutral", "CH₃OH with no catalyst", "Neutral methanol is too weak a nucleophile to open an unprotonated epoxide.")],
        tert[0] if len(tert) == 1 else None, "acid",
        "Under acid the tertiary carbon wins because it holds the most charge. Under base methoxide goes to the open CH₂ because crowding decides there. That is how one epoxide opens at opposite ends.",
        prov("Rule E run under each condition, product read by SMARTS", EPO, "neutral methanol does not open the epoxide"),
        lead(s, "2,2-dimethyloxirane", "2,2-dimethyloxirane"), concepts=GEOM)

    # Replaces u5-ea-charge and u5-ea-water (cut in the fix round): same rule, a new substrate.
    s = "CCC1(C)CO1"
    pick(node, "u5-ea-ethyl", "Now the epoxide is 2-ethyl-2-methyloxirane, in CH₃CH₂OH with H₂SO₄.",
         [("more", "CCOC(C)(CC)CO", "2-ethoxy-2-methylbutan-1-ol", "2-Ethoxy-2-methylbutan-1-ol",
           "After acid protonates the epoxide O, ethanol bonds to the tertiary carbon, the one with more carbon neighbours."),
          ("less", "CCOCC(C)(O)CC", "1-ethoxy-2-methylbutan-2-ol", "1-Ethoxy-2-methylbutan-2-ol",
           "Ethoxy on the CH₂ is the basic pattern, ethoxide attacking the less crowded carbon, but here acid acts first."),
          ("diol", "CCC(C)(O)CO", "2-methylbutane-1,2-diol", "2-Methylbutane-1,2-diol",
           "Ethanol doubles as the nucleophile here, which makes the new group OCH₂CH₃.")],
         open_epoxide(s, True, "OCC"), "more",
         "Swapping methanol for ethanol changes the group that adds, not where it adds. The protonated epoxide still puts the most + charge on the tertiary carbon, which is why ethanol bonds there.",
         prov("Rule E: acid sends the nucleophile to the carbon with more carbon neighbours; constitution compared", EPO),
         lead(s, "2-ethyl-2-methyloxirane", "2-ethyl-2-methyloxirane + CH₃CH₂OH, H⁺"), flat_key=True, concepts=GEOM)


def cip_name(smi: str, stem: str, locants: tuple[str, ...] = ("1", "2")) -> str:
    """
    The stereo name for a drawn structure, found by round trip: every R/S
    combination on the given locants is read by OPSIN, and the one that reads
    back as exactly this structure is kept. No R or S is typed by hand.
    """
    import itertools
    names = [f"({','.join(l + x for l, x in zip(locants, combo))})-{stem}" for combo in itertools.product("RS", repeat=len(locants))]
    for n in names:
        if opsin_smiles(n) == canon(smi):
            return n
    if not COLLECT:
        fail(f"no R/S combination of {stem} on {locants} reads back as {canon(smi)}")
    return names[0]


# ---------------------------------------------------------------------------
# u5-ep-base
# ---------------------------------------------------------------------------

def node_ep_base() -> None:
    node = "u5-ep-base"
    s = S["dmox"]
    base, acid = open_epoxide(s, False, "OC"), open_epoxide(s, True, "OC")
    pick(node, "u5-eb-meet", "NaOCH₃ opens 2,2-dimethyloxirane in CH₃OH, with no acid to help.",
         [("less", base[0], "1-methoxy-2-methylpropan-2-ol", "1-Methoxy-2-methylpropan-2-ol",
           "Methoxide attacks by SN2, so it goes to the less crowded CH₂. The ring O stays on the tertiary carbon, picking up H."),
          ("more", acid[0], "2-methoxy-2-methylpropan-1-ol", "2-Methoxy-2-methylpropan-1-ol",
           "Acid would give this one. With no acid, nothing builds + charge on the tertiary carbon. Crowding decides instead."),
          ("diol", "CC(C)(O)CO", "2-methylpropane-1,2-diol", "2-Methylpropane-1,2-diol",
           "Methoxide is the nucleophile here. It brings OCH₃, not OH.")],
         base, "less",
         "With no acid, nothing builds up + charge on the tertiary carbon, so methoxide has to get in by plain SN2. Two methyls guard the tertiary end while the CH₂ is open, and that is where OCH₃ goes.",
         prov("Rule E: base sends the nucleophile to the carbon with fewer carbon neighbours", EPO),
         lead(s, "2,2-dimethyloxirane", "2,2-dimethyloxirane + NaOCH₃"), level=0, concepts=GEOM)

    s = S["pox"]
    cn = open_epoxide(s, False, "C#N")
    pick(node, "u5-eb-cyanide", "Cyanide from NaCN attacks 2-methyloxirane, and H₃O⁺ works up the result.",
         [("less", flat(cn[0]), "3-hydroxybutanenitrile", "3-Hydroxybutanenitrile",
           "Cyanide attacks the CH₂ end. The new C-C bond adds one carbon, then workup protonates the alkoxide."),
          ("more", "CC(C#N)CO", "3-hydroxy-2-methylpropanenitrile", "3-Hydroxy-2-methylpropanenitrile",
           "That is attack at the CH carbon. In basic SN2 the less crowded CH₂ wins."),
          ("cyano", "CCC(O)C#N", "2-hydroxybutanenitrile", "2-Hydroxybutanenitrile",
           "That puts OH and CN on one carbon, a cyanohydrin from a carbonyl. The epoxide gives them on neighbouring carbons.")],
         cn, "less",
         "Cyanide opens the ring the way methoxide does, by SN2 at the CH₂ end, since the other end carries a methyl in the way. The new C-C bond adds a carbon, which is how a three-carbon epoxide becomes a butanenitrile.",
         prov("Rule E: base sends the nucleophile to the carbon with fewer carbon neighbours", EPO),
         lead(s, "2-methyloxirane", "2-methyloxirane + NaCN, then H₃O⁺"), flat_key=True, concepts=GEOM)

    s = add_across(S["cyhexene"], "epoxide")[0]
    tr = open_epoxide(s, False, "OC")
    a, b_, o = epoxide_atoms(s)
    cisp = sn2_3d(s, a, o, "OC", keep_lg=True, invert=False)
    pick(node, "u5-eb-trans", "Methoxide from NaOCH₃ attacks cyclohexene oxide (the product forms with its mirror image).",
         [("trans", tr[0], cip_name(tr[0], "2-methoxycyclohexan-1-ol"), "trans-2-Methoxycyclohexanol",
           "Methoxide attacks from the face opposite the epoxide O. Once the ring opens, the OCH₃ sits on the face opposite the OH."),
          ("cis", cisp, cip_name(cisp, "2-methoxycyclohexan-1-ol"), "cis-2-Methoxycyclohexanol",
           "Putting both groups on the same face would need a front side attack, and SN2 always comes from behind."),
          ("lost", "COC1CCCCC1", "methoxycyclohexane", "Methoxycyclohexane",
           "The epoxide O is not lost. It stays on the other carbon and becomes the OH.")],
         tr, "trans",
         "Methoxide comes in on the face opposite the epoxide oxygen. When the ring opens, that oxygen stays put and becomes the OH, so the OCH₃ ends up on the opposite face from it, which is trans.",
         prov("Rule E: nucleophile placed behind the C-O bond in 3D, configuration read back", EPO),
         lead(s, "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "cyclohexene oxide + NaOCH₃"), concepts=GEOM)

    s = S["pox"]
    gr = open_epoxide(s, False, "C")
    pick(node, "u5-eb-grignard", "Add CH₃MgBr to 2-methyloxirane, followed by H₃O⁺. Count the carbons as you go.",
         [("less", flat(gr[0]), "butan-2-ol", "Butan-2-ol",
           "The Grignard's carbon attacks the CH₂ end. CH₃ adds there, leaving the O on the CH as an OH after workup."),
          ("more", "CC(C)CO", "2-methylpropan-1-ol", "2-Methylpropan-1-ol",
           "That puts the new CH₃ on the more crowded CH carbon. A Grignard opens at the less hindered end."),
          ("noC", "CC(C)O", "propan-2-ol", "Propan-2-ol",
           "This product has no new C-C bond. The Grignard carbon bonds to the epoxide carbon, which adds one carbon.")],
         gr, "less",
         "The Grignard's carbon opens the ring by SN2, which sends it to the less hindered CH₂. Seen from the Grignard's side, it gains a two-carbon piece with an OH on the far carbon.",
         prov("Rule E: base sends the nucleophile (CH3) to the carbon with fewer carbon neighbours", EPO,
              "a Grignard opens an epoxide like any strong nucleophile, by SN2"),
         lead(s, "2-methyloxirane", "2-methyloxirane + CH₃MgBr, then H₃O⁺"), flat_key=True, concepts=GEOM)

    s = S["dmox"]
    h = open_epoxide(s, False, "[H][H]")
    pick(node, "u5-eb-hydride", "LiAlH₄ reduces 2,2-dimethyloxirane, then H₃O⁺. Hydride is the nucleophile this time.",
         [("tert", h[0], "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "Hydride attacks the CH₂ end, which becomes CH₃. The O stays on the tertiary carbon."),
          ("prim", "CC(C)CO", "2-methylpropan-1-ol", "2-Methylpropan-1-ol",
           "That needs hydride at the tertiary carbon, the more hindered end, which SN2 avoids."),
          ("diol", "CC(C)(O)CO", "2-methylpropane-1,2-diol", "2-Methylpropane-1,2-diol",
           "Hydride brings H but no oxygen. Only one O is present, from the epoxide.")],
         h, "tert",
         "LiAlH₄ delivers hydride by SN2, so it behaves like methoxide or cyanide and hits the open CH₂, which becomes a CH₃. The oxygen stays on the tertiary carbon, and workup turns it into a tertiary alcohol.",
         prov("Rule E: base sends the nucleophile (H) to the carbon with fewer carbon neighbours", EPO,
              "LiAlH4 delivers hydride by SN2 to the less hindered carbon"),
         lead(s, "2,2-dimethyloxirane", "2,2-dimethyloxirane + LiAlH₄"), concepts=GEOM)

    s = S["rpox"]
    keep = open_epoxide(s, False, "OC", racemic=False)
    acidish = open_epoxide(s, True, "OC", racemic=False)
    pick(node, "u5-eb-stereo", "Methoxide (NaOCH₃) attacks (R)-2-methyloxirane, and the R label may or may not survive.",
         [("keep", keep[0], cip_name(keep[0], "1-methoxypropan-2-ol", ("2",)), "(R)-1-Methoxypropan-2-ol",
           "Methoxide attacks the CH₂, which is not a stereocentre. The stereocentre's bonds stay intact, so it keeps its arrangement."),
          ("inv", mirror(keep[0]), cip_name(mirror(keep[0]), "1-methoxypropan-2-ol", ("2",)), "(S)-1-Methoxypropan-2-ol",
           "Inversion happens only where the nucleophile attacks, the CH₂. The stereocentre is a bystander."),
          ("more", acidish[0], cip_name(acidish[0], "2-methoxypropan-1-ol", ("2",)), "2-Methoxypropan-1-ol",
           "That is attack at the CH, the acid pattern. Methoxide picks the less hindered CH₂.")],
         keep, "keep",
         "Only the carbon that gets attacked can invert, and methoxide goes for the CH₂, which is not a stereocentre. The stereocentre's bonds never break, so it keeps its arrangement.",
         prov("Rule E run on the single (R) enantiomer in 3D, configuration read back", EPO),
         lead(s, "(2R)-2-methyloxirane", "(R)-2-methyloxirane + NaOCH₃"), level=2, concepts=GEOM)

    s = add_across(S["mecyhexene"], "epoxide")[0]
    b_set, a_set = open_epoxide(s, False, "OC"), open_epoxide(s, True, "OC")
    a, b_, o = epoxide_atoms(s)
    less = a if cdeg(mol(s), a) < cdeg(mol(s), b_) else b_
    same_face = sn2_3d(s, less, o, "OC", keep_lg=True, invert=False)
    pick(node, "u5-eb-ring", "This time 1-methylcyclohexene oxide sees NaOCH₃ instead of acid.",
         [("right", b_set[0], cip_name(b_set[0], "2-methoxy-1-methylcyclohexan-1-ol"), "OCH₃ on the CH, trans to OH",
           "Methoxide attacks the less hindered ring carbon, the CH, from the back. The OCH₃ therefore ends up trans to the OH."),
          ("regio", a_set[0], cip_name(a_set[0], "2-methoxy-2-methylcyclohexan-1-ol"), "OCH₃ on the tertiary C, trans to OH",
           "You would get this under acid. With methoxide, crowding steers it to the CH carbon."),
          ("cis", same_face, cip_name(same_face, "2-methoxy-1-methylcyclohexan-1-ol"), "OCH₃ on the CH, cis to OH",
           "The carbon is right but the face is wrong, because SN2 comes from behind the breaking C-O bond.")],
         b_set, "right",
         "Without acid there is no charge to follow, so methoxide goes where there is room, the CH rather than the carbon carrying the methyl. It still comes in from behind, and that leaves OCH₃ trans to the OH.",
         prov("Rule E: regiochemistry by carbon neighbours, anti by 3D placement", EPO),
         lead(s, cip_name(s, "1-methyl-7-oxabicyclo[4.1.0]heptane", ("1", "6")), "1-methylcyclohexene oxide + NaOCH₃"), level=2, concepts=GEOM)


# ---------------------------------------------------------------------------
# u5-syn-diol and u5-anti-diol, taught as a pair
# ---------------------------------------------------------------------------

SET_TEXT = {"meso": "One meso compound", "enantiomers": "A pair of enantiomers", "one enantiomer": "A single enantiomer"}


def node_syn_diol() -> None:
    node = "u5-syn-diol"
    s = S["cyhexene"]
    syn, anti = add_across(s, "syn"), add_across(s, "anti")
    pick(node, "u5-sd-meet", "OsO₄, then NMO, on cyclohexene. Watch which faces the oxygens end up on.",
         [("cis", syn[0], "(1R,2S)-cyclohexane-1,2-diol", "cis-Cyclohexane-1,2-diol",
           "OsO₄ adds both oxygens at once from one face, through a cyclic osmate ester. Both OH groups end up on the same face."),
          ("trans", anti[0], "(1R,2R)-cyclohexane-1,2-diol", "trans-Cyclohexane-1,2-diol",
           "Trans comes from the two-step route, epoxide then acid. OsO₄ delivers both O from one side."),
          ("ep", add_across(s, "epoxide")[0], "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "Cyclohexene oxide",
           "A peracid makes this epoxide. OsO₄ gives two C-OH bonds where a peracid gives one bridging O.")],
         syn, "cis",
         "OsO₄ grabs both alkene carbons at once from one side, forming a cyclic osmate ester, so both oxygens land on the face the osmium came from. The two OH groups end up cis, which is what syn dihydroxylation means.",
         prov("two OH placed on one face of the C=C in 3D, both faces run, configuration read back", ALK),
         lead(s, "cyclohexene", "cyclohexene + OsO₄, NMO"), level=0, concepts=SYN)

    zs, es = add_across(S["zbut"], "syn"), add_across(S["ebut"], "syn")
    pick(node, "u5-sd-z", "OsO₄, then NMO, dihydroxylates (Z)-but-2-ene.",
         [("meso", zs[0], "(2R,3S)-butane-2,3-diol", "meso-Butane-2,3-diol",
           "Syn addition to a cis alkene gives a product with a mirror plane through the middle, which makes it meso."),
          ("chiral", es[0], "(2R,3R)-butane-2,3-diol", "(2R,3R)-Butane-2,3-diol",
           "That one comes from syn addition to the trans alkene, or anti addition to this cis one."),
          ("12", "CCC(O)CO", "butane-1,2-diol", "Butane-1,2-diol",
           "The OH groups go on C2 and C3, the two carbons of the C=C.")],
         zs, "meso",
         "Both OH groups go onto the same face of a cis alkene, so the two halves of the diol come out as mirror images of each other. A mirror plane runs through the middle of the molecule, and that makes it meso.",
         prov("syn OH placement on the (Z) alkene in 3D; meso read back by comparing mirror images", ALK),
         lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene + OsO₄"), concepts=SYN)

    pick(node, "u5-sd-e", "With OsO₄, then NMO, (E)-but-2-ene gives the product shown plus its mirror image.",
         [("chiral", es[0], "(2R,3R)-butane-2,3-diol", "(2R,3R)-Butane-2,3-diol",
           "Syn addition to a trans alkene gives a chiral diol. The two faces give the two enantiomers equally."),
          ("meso", zs[0], "(2R,3S)-butane-2,3-diol", "meso-Butane-2,3-diol",
           "Meso comes from the cis alkene with syn addition. Starting trans changes the answer."),
          ("one", "CC(=O)C(C)O", "3-hydroxybutan-2-one", "3-Hydroxybutan-2-one",
           "NMO only regenerates OsO₄. Nothing in the flask oxidises the diol further.")],
         es, "chiral",
         "Starting from the trans alkene, syn addition leaves the diol with no mirror plane, so it is chiral. Nothing in the flask is chiral either, so OsO₄ adds to the top and bottom faces alike and you get the racemic pair.",
         prov("syn OH placement on the (E) alkene in 3D, two enantiomers read back", ALK),
         lead(S["ebut"], "(E)-but-2-ene", "(E)-but-2-ene + OsO₄"), concepts=SYN)

    s = S["mecyhexene"]
    syn, anti = add_across(s, "syn"), add_across(s, "anti")
    pick(node, "u5-sd-kmno4", "Try cold, dilute KMnO₄ with NaOH on 1-methylcyclohexene.",
         [("cis", syn[0], cip_name(syn[0], "1-methylcyclohexane-1,2-diol"), "1,2-Diol, both OH on the same face",
           "Cold permanganate works like OsO₄. A cyclic manganate ester delivers both O from one face."),
          ("trans", anti[0], cip_name(anti[0], "1-methylcyclohexane-1,2-diol"), "1,2-Diol, OH on opposite faces",
           "OH on opposite faces needs the epoxide route. Permanganate adds both O together."),
          ("one", "CC1CCCCC1=O", "2-methylcyclohexan-1-one", "2-Methylcyclohexanone",
           "Cold, dilute, basic conditions stop at the diol, so neither carbon becomes C=O.")],
         syn, "cis",
         "Permanganate forms a cyclic manganate ester the way OsO₄ forms an osmate ester, and that ring hands both oxygens to one face. Kept cold and dilute in base, it stops at the diol with both OH on the same face.",
         prov("syn OH placement in 3D, configuration read back", ALK, "cold dilute basic KMnO4 stops at the cis diol"),
         lead(s, "1-methylcyclohex-1-ene", "1-methylcyclohexene + cold KMnO₄"), concepts=SYN)

    for oid, alk, label in (("u5-sd-set-z", S["zbut"], "(Z)"), ("u5-sd-set-e", S["ebut"], "(E)")):
        got = describe_set(add_across(alk, "syn"))
        key = {"meso": "meso", "enantiomers": "pair", "one enantiomer": "single"}.get(got)
        right = key
        whys = {
            "meso": ("One meso compound", "Syn addition to a cis alkene sets the OH groups in mirror positions, the CH₃ groups too, so the molecule is its own mirror image."),
            "pair": ("A pair of enantiomers", "Syn addition to a trans alkene gives a chiral diol. Each face of the C=C gives one mirror image, in equal amounts."),
            "single": ("A single enantiomer", "Nothing chiral is present to favour one face, so both faces react equally."),
        }
        correct = "meso" if label == "(Z)" else "pair"
        stem = ("Add OsO₄ to (Z)-but-2-ene. Describe the product set." if label == "(Z)"
                else "Now the alkene is (E)-but-2-ene, again with OsO₄. Describe the product set.")
        mcq(node, oid, stem,
            [(k, t, w) for k, (t, w) in sorted(whys.items(), key=lambda kv: kv[0] != correct)],
            right, correct,
            "Pair the alkene geometry with the addition mode. Cis with syn, or trans with anti, gives meso, because those pairings set the two halves of the diol as mirror images.",
            prov("both faces run in 3D; meso or enantiomer pair read back by comparing mirror images", ALK),
            lead(alk, f"{label}-but-2-ene", f"{label}-but-2-ene + OsO₄"),
            level=2, concepts=SYN)


def node_anti_diol() -> None:
    node = "u5-anti-diol"
    s = S["cyhexene"]
    syn, anti = add_across(s, "syn"), add_across(s, "anti")
    ep = add_across(s, "epoxide")[0]
    via = open_epoxide(ep, True, "O")
    if via != anti:
        fail(f"u5-anti-diol: epoxide then H3O+ gives {via}, anti addition gives {anti}")
    pick(node, "u5-ad-meet", "Two steps on cyclohexene, mCPBA then H₃O⁺. The product comes with its mirror image.",
         [("trans", anti[0], "(1R,2R)-cyclohexane-1,2-diol", "trans-Cyclohexane-1,2-diol",
           "Step one puts an O on one face. In step two water attacks from the opposite face, so the two OH groups end up trans."),
          ("cis", syn[0], "(1R,2S)-cyclohexane-1,2-diol", "cis-Cyclohexane-1,2-diol",
           "Cis is the OsO₄ answer. Opening an epoxide is always backside, so this route gives trans."),
          ("ep", ep, "(1R,6S)-7-oxabicyclo[4.1.0]heptane", "Cyclohexene oxide",
           "This is where step one stops. Aqueous acid still has to open the epoxide.")],
         anti, "trans",
         "mCPBA puts the first oxygen on one face. Water then opens the protonated epoxide from the other face, so the two OH groups finish on opposite sides of the ring. That two-step route is anti dihydroxylation.",
         prov("epoxide built in 3D then opened from the back; matches anti OH placement", ALK),
         lead(s, "cyclohexene", "cyclohexene, mCPBA, then H₃O⁺"), level=0, concepts=GEOM)

    za, ea = add_across(S["zbut"], "anti"), add_across(S["ebut"], "anti")
    pick(node, "u5-ad-z", "(Z)-But-2-ene through mCPBA, then H₃O⁺. Both mirror images of the product form.",
         [("chiral", za[0], "(2R,3R)-butane-2,3-diol", "(2R,3R)-Butane-2,3-diol",
           "Anti addition to a cis alkene gives the chiral diol. Attack at either epoxide carbon gives one of the two enantiomers."),
          ("meso", add_across(S["zbut"], "syn")[0], "(2R,3S)-butane-2,3-diol", "meso-Butane-2,3-diol",
           "Meso from the cis alkene needs syn addition, the OsO₄ route."),
          ("ep", add_across(S["zbut"], "epoxide")[0], "(2R,3S)-2,3-dimethyloxirane", "cis-2,3-Dimethyloxirane",
           "That is the intermediate, which H₃O⁺ opens to the diol.")],
         za, "chiral",
         "Water can open the cis epoxide at either carbon, and the two choices give mirror-image diols. Anti addition to a cis alkene leaves no mirror plane, so they really are two enantiomers, formed in equal amounts.",
         prov("anti OH placement on the (Z) alkene in 3D, two enantiomers read back", ALK),
         lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene, mCPBA, then H₃O⁺"), concepts=GEOM)

    pick(node, "u5-ad-e", "Now start from (E)-but-2-ene and run the same two steps, mCPBA then H₃O⁺.",
         [("meso", ea[0], "(2R,3S)-butane-2,3-diol", "meso-Butane-2,3-diol",
           "Anti addition to a trans alkene gives the meso diol, because both routes of attack lead to the same achiral product."),
          ("chiral", add_across(S["ebut"], "syn")[0], "(2R,3R)-butane-2,3-diol", "(2R,3R)-Butane-2,3-diol",
           "That is syn addition to the trans alkene, whereas anti addition flips one centre."),
          ("12", "CCC(O)CO", "butane-1,2-diol", "Butane-1,2-diol",
           "The OH groups land on C2 and C3, the carbons of the C=C.")],
         ea, "meso",
         "Water can still open the epoxide at either carbon, but starting from the trans alkene both choices land on the same molecule. That diol has a mirror plane through its middle, so it is meso.",
         prov("anti OH placement on the (E) alkene in 3D; meso read back by comparing mirror images", ALK),
         lead(S["ebut"], "(E)-but-2-ene", "(E)-but-2-ene, mCPBA, then H₃O⁺"), concepts=GEOM)

    s = S["mecyhexene"]
    syn, anti = add_across(s, "syn"), add_across(s, "anti")
    pick(node, "u5-ad-methyl", "Run 1-methylcyclohexene through mCPBA, then H₃O⁺, and place both oxygens.",
         [("trans", anti[0], cip_name(anti[0], "1-methylcyclohexane-1,2-diol"), "1,2-Diol, OH on opposite faces",
           "Water opens the protonated epoxide from the back, at the tertiary carbon. The two OH groups end up on opposite faces."),
          ("cis", syn[0], cip_name(syn[0], "1-methylcyclohexane-1,2-diol"), "1,2-Diol, both OH on the same face",
           "Both OH on one face is the OsO₄ result. The epoxide route always gives anti."),
          ("one", "CC1CCCCC1=O", "2-methylcyclohexan-1-one", "2-Methylcyclohexanone",
           "Opening an epoxide with water gives a diol. No C=O forms.")],
         anti, "trans",
         "mCPBA puts the first oxygen on from one face. Water opens the protonated epoxide at the tertiary carbon from the opposite face, which on a ring leaves the two OH groups trans.",
         prov("anti OH placement in 3D, configuration read back", ALK),
         lead(s, "1-methylcyclohex-1-ene", "1-methylcyclohexene, mCPBA, then H₃O⁺"), concepts=GEOM)

    got = describe_set(add_across(S["zbut"], "anti"))
    mcq(node, "u5-ad-set", "Describe the product set when (Z)-but-2-ene is taken through mCPBA, then H₃O⁺.",
        [("pair", "A pair of enantiomers", "Anti addition to a cis alkene gives a chiral diol, formed as both mirror images in equal amounts."),
         ("meso", "One meso compound", "Meso needs cis with syn, or trans with anti. This is cis with anti."),
         ("single", "A single enantiomer", "No chiral reagent is present, so both enantiomers form equally.")],
        {"meso": "meso", "enantiomers": "pair", "one enantiomer": "single"}.get(got), "pair",
        "Geometry and mode together decide meso or racemic. Cis with anti is not one of the meso pairings, so this route gives the racemic pair.",
        prov("both routes run in 3D; enantiomer pair read back by comparing mirror images", ALK),
        lead(S["zbut"], "(Z)-but-2-ene", "(Z)-but-2-ene, epoxide route"), level=2, concepts=GEOM)

    routes = {
        "match": (add_across(S["ebut"], "anti"), add_across(S["zbut"], "syn")),
        "e_both": (add_across(S["ebut"], "anti"), add_across(S["ebut"], "syn")),
        "z_both": (add_across(S["zbut"], "anti"), add_across(S["zbut"], "syn")),
    }
    same = [k for k, (x, y) in routes.items() if x == y]
    mcq(node, "u5-ad-same", "Two of these routes make the same butane-2,3-diol.",
        [("match", "(E) via epoxide, and (Z) with OsO₄", "Both give meso. One is trans with anti, the other cis with syn."),
         ("e_both", "(E) via epoxide, and (E) with OsO₄", "It is the same alkene with opposite modes. One gives meso, the other the chiral pair."),
         ("z_both", "(Z) via epoxide, and (Z) with OsO₄", "Opposite modes on the same alkene give different products. One route makes the chiral pair, the other meso.")],
        same[0] if len(same) == 1 else None, "match",
        "Flip the alkene geometry and flip the mode, and the product comes out the same, since trans with anti and cis with syn both give meso.",
        prov("product sets from the four routes built in 3D and compared", ALK),
        lead(S["zbut"], "(Z)-but-2-ene", "but-2-ene, four routes"), level=2, concepts=GEOM + SYN)



# ---------------------------------------------------------------------------
# u5-appel (side quest)
# ---------------------------------------------------------------------------

PPH3 = "c1ccc(P(c2ccccc2)c2ccccc2)cc1"
PPH3O = "O=P(c1ccccc1)(c1ccccc1)c1ccccc1"


def node_appel() -> None:
    node = "u5-appel"
    s = S["butanol"]
    c, o = the_oh(s)
    pick(node, "u5-ap-meet", "The Appel conditions, CBr₄ with PPh₃, act on butan-1-ol.",
         [("br", swap(s, c, o, "Br"), "1-bromobutane", "1-Bromobutane",
           "CBr₄ with PPh₃ turns the OH into O-PPh₃⁺, a superb leaving group. Bromide then displaces it from behind."),
          ("ene", "C=CCC", "but-1-ene", "But-1-ene",
           "No strong base is present, and a primary carbon does not eliminate easily either. Substitution wins."),
          ("ether", "CCCCOCCCC", "1-butoxybutane", "Dibutyl ether",
           "The nucleophile that attacks carbon is bromide, the most available one. A second alcohol does not compete.")],
         [swap(s, c, o, "Br")], "br",
         "CBr₄ and PPh₃ turn the OH into O-PPh₃⁺, a group that leaves very easily. Bromide pushes it out from behind, so Br lands on the carbon that held the OH and no cation ever forms.",
         prov("Rule S: the activated O is swapped for Br at the same carbon", ROH,
              "Appel conditions substitute by SN2 at the C-O carbon"),
         lead(s, "butan-1-ol", "butan-1-ol + CBr₄, PPh₃"), level=0, concepts=LG)

    s = S["r2butanol"]
    c, o = the_oh(s)
    inv, ret = sn2_3d(s, c, o, "Br"), sn2_3d(s, c, o, "Br", invert=False)
    pick(node, "u5-ap-invert", "Run the Appel (CBr₄, PPh₃) on (R)-butan-2-ol and compare it with what PBr₃ did.",
         [("inv", inv, "(S)-2-bromobutane", "(S)-2-Bromobutane",
           "Bromide attacks behind the C-O bond as Ph₃P=O leaves, so the stereocentre inverts, as it does with PBr₃."),
          ("ret", ret, "(R)-2-bromobutane", "(R)-2-Bromobutane",
           "Retention would need Br to arrive on the side the oxygen leaves from. SN2 comes in from behind."),
          ("ene", "CC=CC", "but-2-ene", "But-2-ene",
           "Bromide is a good nucleophile but a weak base, which means it substitutes.")],
         [inv], "inv",
         "Bromide comes in behind the C-O bond while the oxygen leaves as Ph₃P=O, and the other three groups flip through. R goes in and S comes out, the same flip PBr₃ gives.",
         prov("Rule S: Br placed behind the leaving O on a 3D conformer, configuration read back", ROH,
              "Appel conditions substitute by SN2 at the C-O carbon"),
         lead(s, "(R)-butan-2-ol", "(R)-butan-2-ol + CBr₄, PPh₃"), concepts=LG)

    s = S["butanol"]
    prod = swap(s, *the_oh(s), "Br")
    left = [s, "BrC(Br)(Br)Br", PPH3]
    sets = {"good": [prod, PPH3O, "BrC(Br)Br"], "hbr": [prod, PPH3O, "Br"], "noox": [prod, PPH3, "BrC(Br)Br", "O"]}
    good = [k for k, v in sets.items() if balances(left, v)]
    mcq(node, "u5-ap-byproducts", "Butan-1-ol with CBr₄ plus PPh₃ gives 1-bromobutane. Name the byproducts.",
        [("good", "Ph₃P=O and CHBr₃", "Every atom balances. The alcohol's O ends on phosphorus, its H on the CBr₃ fragment, while the strong P=O bond pays for the reaction."),
         ("hbr", "Ph₃P=O and HBr", "CBr₄ brought one carbon in. HBr has none, so the carbons in this equation do not balance."),
         ("noox", "PPh₃ back, with CHBr₃ plus H₂O", "The right side has two more H than the left. The O goes to phosphorus instead of into water.")],
        good[0] if len(good) == 1 else None, "good",
        "Phosphorus ends up as Ph₃P=O, holding the oxygen the alcohol gave up. That P=O bond is strong, so forming it pays for the reaction.",
        prov("mass balance computed atom by atom over each candidate set", ROH),
        lead(s, "butan-1-ol", "butan-1-ol + CBr₄ + PPh₃"), concepts=LG)

    s = S["pentanol"]
    c, o = the_oh(s)
    pick(node, "u5-ap-ccl4", "This time CCl₄ stands in for CBr₄, with pentan-1-ol and PPh₃.",
         [("cl", swap(s, c, o, "Cl"), "1-chloropentane", "1-Chloropentane",
           "It is the same reaction with CCl₄. The halide comes from the tetrahalomethane, which here supplies chloride."),
          ("br", "CCCCCBr", "1-bromopentane", "1-Bromopentane",
           "There is no bromine in this flask. The halide that arrives is the one CCl₄ supplies."),
          ("ald", "CCCCC=O", "pentanal", "Pentanal",
           "Nothing here oxidises the alcohol. Its O goes to phosphorus.")],
         [swap(s, c, o, "Cl")], "cl",
         "The halide that attacks carbon comes from the tetrahalomethane. With CCl₄ in the flask that halide is chloride, so the Appel gives 1-chloropentane.",
         prov("Rule S: the activated O is swapped for Cl at the same carbon", ROH,
              "Appel conditions substitute by SN2 at the C-O carbon"),
         lead(s, "pentan-1-ol", "pentan-1-ol + CCl₄, PPh₃"), concepts=LG)

    s = S["3mb2ol"]
    c, o = the_oh(s)
    pick(node, "u5-ap-noshift", "3-Methylbutan-2-ol rearranged in HBr. Now it reacts with CBr₄ and PPh₃ instead.",
         [("plain", swap(s, c, o, "Br"), "2-bromo-3-methylbutane", "2-Bromo-3-methylbutane",
           "No cation forms in the Appel, so nothing can shift. Br takes the place of the activated oxygen on C2."),
          ("shift", sn1(s, c, o, "Br"), "2-bromo-2-methylbutane", "2-Bromo-2-methylbutane",
           "HBr gives this, by way of a cation and a hydride shift. The Appel never makes the cation."),
          ("ene", "CC=C(C)C", "2-methylbut-2-ene", "2-Methylbut-2-ene",
           "Bromide substitutes here. Without acid, nothing drives loss of water.")],
         [swap(s, c, o, "Br")], "plain",
         "A hydride shift needs a cation, and the Appel never makes one, so Br takes the activated oxygen's place on C2. That is the reason to reach for Appel or PBr₃ when a skeleton must not rearrange.",
         prov("Rule S: no cation, so no shift test", ROH, "Appel conditions substitute by SN2 at the C-O carbon"),
         lead(s, "3-methylbutan-2-ol", "3-methylbutan-2-ol + CBr₄, PPh₃"), level=2, concepts=REARR)

    s = S["cyhexol"]
    c, o = the_oh(s)
    pick(node, "u5-ap-ring", "The Appel on a secondary alcohol, this time cyclohexanol with CBr₄ and PPh₃.",
         [("br", swap(s, c, o, "Br"), "bromocyclohexane", "Bromocyclohexane",
           "The secondary C-O carbon is still open to backside attack, so bromide replaces the activated O."),
          ("ene", "C1=CCCCC1", "cyclohexene", "Cyclohexene",
           "Bromide is a weak base. Without acid or a strong base around, elimination stays minor."),
          ("one", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "The O moves to phosphorus while the carbon gains Br. Nothing gets oxidised.")],
         [swap(s, c, o, "Br")], "br",
         "Primary and secondary carbons are both open to backside attack, so the Appel turns either kind of alcohol into the alkyl bromide.",
         prov("Rule S: the activated O is swapped for Br at the same carbon", ROH,
              "Appel conditions substitute by SN2 at the C-O carbon"),
         lead(s, "cyclohexanol", "cyclohexanol + CBr₄, PPh₃"), concepts=LG)


# ---------------------------------------------------------------------------
# u5-swern (side quest): reagent choice among the mild oxidants
# ---------------------------------------------------------------------------

def node_swern() -> None:
    node = "u5-swern"
    s = S["butanol"]
    pick(node, "u5-sw-meet", "In a Swern, butan-1-ol sees (COCl)₂ and DMSO at minus 78 °C, then Et₃N.",
         [("ald", "CCCC=O", "butanal", "Butanal",
           "The Swern is a mild oxidation. Activated DMSO takes the alcohol's H atoms, and with no water present it stops at the aldehyde."),
          ("acid", "CCCC(=O)O", "butanoic acid", "Butanoic acid",
           "Over-oxidation needs water to form the hydrate. The Swern runs dry."),
          ("cl", "CCCCCl", "1-chlorobutane", "1-Chlorobutane",
           "Oxalyl chloride only activates DMSO. The alcohol carbon gets oxidised, with nothing substituting on it.")],
         no_rxn(s, oxidize(s, strong=False)), "ald",
         "There is no water in a Swern flask, so the aldehyde never forms a hydrate and has no new C-OH to oxidise. It stops at butanal, as it would with Dess-Martin or TEMPO.",
         prov("Rule O: one level for a mild oxidant", OXI, "the Swern belongs with the mild oxidants"),
         lead(s, "butan-1-ol", "butan-1-ol, Swern conditions"), level=0, concepts=OXL)

    s = S["cyhexol"]
    pick(node, "u5-sw-dmp", "Dess-Martin periodinane, a mild reagent, oxidises cyclohexanol.",
         [("ket", "O=C1CCCCC1", "cyclohexanone", "Cyclohexanone",
           "A secondary alcohol goes up one level to the ketone. The ketone has no C-H left on that carbon, so it stops."),
          ("ene", "C1=CCCCC1", "cyclohexene", "Cyclohexene",
           "Dess-Martin is an oxidant. It takes off H₂, leaving the oxygen in place."),
          ("acid", "OC(=O)CCCCC(=O)O", "hexanedioic acid", "Hexanedioic acid",
           "Breaking the ring needs a harsh oxidant and heat, whereas Dess-Martin is mild.")],
         no_rxn(s, oxidize(s, strong=False)), "ket",
         "Mild oxidants and strong ones agree on a secondary alcohol. Either way it becomes the ketone, since that carbon then has no C-H left to remove.",
         prov("Rule O: one level for a secondary alcohol", OXI, "Dess-Martin belongs with the mild oxidants"),
         lead(s, "cyclohexanol", "cyclohexanol + Dess-Martin"), concepts=OXL)

    s = S["2mb2ol"]
    pick(node, "u5-sw-tert", "Try Swern conditions on 2-methylbutan-2-ol, a tertiary alcohol.",
         [("none", s, "2-methylbutan-2-ol", "No reaction",
           "The C-OH carbon has no H. Every oxidant here removes an H from that carbon, so nothing happens."),
          ("ald", "CCC(C)C=O", "2-methylbutanal", "2-Methylbutanal",
           "That puts the O on a different carbon. Oxidation never moves the oxygen."),
          ("ene", "CC=C(C)C", "2-methylbut-2-ene", "2-Methylbut-2-ene",
           "Dehydrating a tertiary alcohol takes hot acid, the opposite of a cold, basic Swern.")],
         no_rxn(s, oxidize(s, strong=False)), "none",
         "The C-OH carbon here holds three carbons and the OH, which leaves no place for an H. Without that H the Swern has nothing to remove, so the alcohol comes back as it went in.",
         prov("Rule O: no H on the C-OH carbon, nothing is oxidised", OXI),
         lead(s, "2-methylbutan-2-ol", "2-methylbutan-2-ol, Swern conditions"), concepts=OXL)

    s = S["butanol"]
    left = [s, "O=C(Cl)C(=O)Cl", "CS(C)=O", "CCN(CC)CC", "CCN(CC)CC"]
    salt = "CC[NH+](CC)CC.[Cl-]"
    sets = {
        "good": ["CCCC=O", "CSC", "[C-]#[O+]", "O=C=O", salt, salt],
        "sulfone": ["CCCC=O", "CS(C)(=O)=O", "[C-]#[O+]", salt, salt],
        "twoco2": ["CCCC=O", "CSC", "O=C=O", "O=C=O", salt, salt],
    }
    good = [k for k, v in sets.items() if balances(left, v)]
    mcq(node, "u5-sw-byproducts", "Name the byproducts of a Swern oxidation of butan-1-ol.",
        [("good", "Me₂S, CO, CO₂, Et₃NH⁺Cl⁻", "Atoms balance only this way. Dimethyl sulfide, the famous smell, is DMSO after giving up its O."),
         ("sulfone", "Me₂SO₂, CO, Et₃NH⁺Cl⁻", "DMSO is the oxidant, so its S drops to Me₂S rather than climbing to a sulfone. The atoms do not balance either."),
         ("twoco2", "Me₂S, two CO₂, Et₃NH⁺Cl⁻", "Two CO₂ need one more O than the reagents supply.")],
        good[0] if len(good) == 1 else None, "good",
        "The Swern trades DMSO's oxygen for two of the alcohol's H atoms, which is why Me₂S comes out along with the small gases CO and CO₂.",
        prov("mass balance computed atom by atom and charge over each candidate set", OXI),
        lead("CS(C)=O", "(methanesulfinyl)methane", "DMSO, the Swern oxidant"), concepts=OXL)

    s = S["pentanol"]
    mild, strong = oxidize(s, False)[0], oxidize(s, True)[0]
    names = {canon("CCCCC=O"): "pentanal", canon("CCCCC(=O)O"): "pentanoic acid"}
    pair_key = (names.get(mild), names.get(strong))
    opts = {"split": ("pentanal", "pentanoic acid"), "acid": ("pentanoic acid", "pentanoic acid"), "ald": ("pentanal", "pentanal")}
    mcq(node, "u5-sw-pair", "Pentan-1-ol is split between two flasks, one running a Swern and one with Jones reagent.",
        [("split", "Pentanal, then pentanoic acid", "The dry Swern stops at the aldehyde. Jones has water, which turns the aldehyde into a hydrate that oxidises on to the acid."),
         ("acid", "Pentanoic acid from both", "Swern has no water, so no hydrate forms. The aldehyde survives."),
         ("ald", "Pentanal from both", "Jones runs in aqueous acid, which lets the aldehyde go on to the acid.")],
        key_word(opts, pair_key), "split",
        "Water is the difference. Jones runs in aqueous acid, so its aldehyde turns into a hydrate and gets oxidised again to pentanoic acid, while the dry Swern leaves pentanal alone.",
        prov("Rule O run twice, mild and strong", OXI),
        lead(s, "pentan-1-ol", "pentan-1-ol, two oxidants"), level=2, concepts=OXL)

    s = "OCCc1ccccc1"
    pick(node, "u5-sw-tempo", "TEMPO and NaOCl oxidise 2-phenylethan-1-ol, which also carries a benzene ring.",
         [("ald", "O=CCc1ccccc1", "2-phenylacetaldehyde", "2-Phenylacetaldehyde",
           "TEMPO is a mild, selective oxidant. The primary CH₂OH becomes CHO, while the ring stays untouched."),
          ("acid", "OC(=O)Cc1ccccc1", "2-phenylacetic acid", "2-Phenylacetic acid",
           "Chemists reach for the mild reagents because they stop at the aldehyde. Going on to the acid takes a strong aqueous oxidant."),
          ("ket", "CC(=O)c1ccccc1", "1-phenylethan-1-one", "Acetophenone",
           "That puts C=O on the benzylic carbon, which holds no O here. Oxidation stays on the C-OH carbon.")],
         no_rxn(s, oxidize(s, strong=False)), "ald",
         "TEMPO is a mild oxidant like PCC or the Swern, so it takes a primary alcohol to the aldehyde and stops.",
         prov("Rule O: one level for a mild oxidant", OXI, "TEMPO with bleach belongs with the mild oxidants"),
         lead(s, "2-phenylethan-1-ol", "2-phenylethanol + TEMPO, NaOCl"), concepts=OXL)


# ---------------------------------------------------------------------------
# u5-alkoxymerc (side quest)
# ---------------------------------------------------------------------------

def node_alkoxymerc() -> None:
    node = "u5-alkoxymerc"
    s = "C=CC"
    pick(node, "u5-am-meet", "Propene takes Hg(OAc)₂ in CH₃OH, then NaBH₄. Methanol could bond to either alkene carbon.",
         [("mark", markovnikov(s, "OC", False), "2-methoxypropane", "2-Methoxypropane",
           "Methanol attacks the mercurinium ion at the carbon that holds + charge better, the CH. NaBH₄ then swaps Hg for H."),
          ("anti", "COCCC", "1-methoxypropane", "1-Methoxypropane",
           "That is anti-Markovnikov. Alkoxymercuration puts OR on the more substituted carbon."),
          ("alc", "CC(C)O", "propan-2-ol", "Propan-2-ol",
           "The solvent is methanol, so the O that adds carries a CH₃. Water would give the alcohol.")],
         [markovnikov(s, "OC", False)], "mark",
         "Alkoxymercuration-demercuration makes a Markovnikov ether with no rearrangement, because the alcohol attacks the mercurinium ion where + charge sits best and no free cation ever forms.",
         prov("Rule M: OR to the alkene carbon with more carbon neighbours, H to the other, no shift", ETH),
         lead(s, "propene", "propene, Hg(OAc)₂, CH₃OH, then NaBH₄"), level=0, concepts=REARR)

    s = "C=C(C)C"
    pick(node, "u5-am-tert", "2-Methylpropene reacts with Hg(OAc)₂ in ethanol, then NaBH₄.",
         [("mark", markovnikov(s, "OCC", False), "2-ethoxy-2-methylpropane", "2-Ethoxy-2-methylpropane",
           "Ethanol bonds to the carbon carrying two methyls, the one best able to hold the partial + charge."),
          ("anti", "CCOCC(C)C", "1-ethoxy-2-methylpropane", "1-Ethoxy-2-methylpropane",
           "OR on the CH₂ end is the anti-Markovnikov pattern, which this reaction does not give."),
          ("alc", "CC(C)(C)O", "2-methylpropan-2-ol", "2-Methylpropan-2-ol",
           "Ethanol is the nucleophile here, which makes the group that adds ethoxy.")],
         [markovnikov(s, "OCC", False)], "mark",
         "The carbon with two methyls holds the partial + charge on the mercurinium ion best, so ethanol bonds there. It is the same carbon H⁺ would have put a cation on.",
         prov("Rule M: OR to the alkene carbon with more carbon neighbours", ETH),
         lead(s, "2-methylprop-1-ene", "2-methylpropene, Hg(OAc)₂, EtOH, then NaBH₄"), concepts=REARR)

    s = S["mecyhexene"]
    pick(node, "u5-am-ring", "Hg(OAc)₂ in CH₃OH, then NaBH₄, on 1-methylcyclohexene this time.",
         [("mark", markovnikov(s, "OC", False), "1-methoxy-1-methylcyclohexane", "1-Methoxy-1-methylcyclohexane",
           "C1 carries the methyl plus two ring carbons, so it holds + charge best. Methanol bonds there."),
          ("anti", "COC1CCCCC1C", "1-methoxy-2-methylcyclohexane", "1-Methoxy-2-methylcyclohexane",
           "That puts OCH₃ on the less substituted alkene carbon."),
          ("alc", "CC1(O)CCCCC1", "1-methylcyclohexan-1-ol", "1-Methylcyclohexanol",
           "Water as the solvent would give this alcohol. In methanol the ether forms.")],
         [markovnikov(s, "OC", False)], "mark",
         "C1 carries the methyl and two ring carbons, more than C2 has, so it holds + charge best and methanol bonds there. Being in a ring changes nothing.",
         prov("Rule M: OR to the alkene carbon with more carbon neighbours", ETH),
         lead(s, "1-methylcyclohex-1-ene", "1-methylcyclohexene, Hg(OAc)₂, CH₃OH"), concepts=REARR)

    s = "C=CC(C)(C)C"
    hg, acid = markovnikov(s, "OC", False), markovnikov(s, "OC", True)
    pick(node, "u5-am-noshift", "Run 3,3-dimethylbut-1-ene through Hg(OAc)₂ in CH₃OH, then NaBH₄. Mind the skeleton.",
         [("plain", hg, "2-methoxy-3,3-dimethylbutane", "2-Methoxy-3,3-dimethylbutane",
           "Mercury bridges the two alkene carbons, so no free cation forms for a methyl to shift toward. OCH₃ ends up on C2."),
          ("shift", acid, "2-methoxy-2,3-dimethylbutane", "2-Methoxy-2,3-dimethylbutane",
           "That skeleton needs a methyl shift, which needs a free cation. The mercurinium ion never becomes one."),
          ("anti", "COCCC(C)(C)C", "1-methoxy-3,3-dimethylbutane", "1-Methoxy-3,3-dimethylbutane",
           "OR on the CH₂ is anti-Markovnikov, which this reaction does not give.")],
         [hg], "plain",
         "Mercury bridges both alkene carbons, so there is never a free cation for a methyl to shift toward. The skeleton stays as drawn and OCH₃ goes on C2, which is why chemists choose mercury here.",
         prov("Rule M without a shift (mercurinium bridge)", ETH, "the mercurinium ion does not rearrange"),
         lead(s, "3,3-dimethylbut-1-ene", "3,3-dimethylbut-1-ene, Hg(OAc)₂, CH₃OH"), level=2, concepts=REARR)

    pick(node, "u5-am-acid", "Without mercury, 3,3-dimethylbut-1-ene sits in CH₃OH with H₂SO₄.",
         [("shift", acid, "2-methoxy-2,3-dimethylbutane", "2-Methoxy-2,3-dimethylbutane",
           "Acid makes a free secondary cation next to a carbon with three methyls. A methyl shifts to make it tertiary, then methanol bonds."),
          ("plain", hg, "2-methoxy-3,3-dimethylbutane", "2-Methoxy-3,3-dimethylbutane",
           "Mercury gives this unshifted ether. With acid, a real cation forms and shifts before methanol arrives."),
          ("anti", "COCCC(C)(C)C", "1-methoxy-3,3-dimethylbutane", "1-Methoxy-3,3-dimethylbutane",
           "Protonation puts H on the CH₂ end. OR never goes there.")],
         [acid], "shift",
         "Acid-catalysed ether formation can rearrange because it makes a free cation. Alkoxymercuration cannot, since the mercurinium ion never becomes one.",
         prov("Rule M with Rule C's shift test", ETH),
         lead(s, "3,3-dimethylbut-1-ene", "3,3-dimethylbut-1-ene, CH₃OH, H₂SO₄"), level=2, concepts=REARR)

    s = "C=Cc1ccccc1"
    pick(node, "u5-am-styrene", "One alkene carbon of styrene sits next to the ring. Add Hg(OAc)₂ in CH₃OH, then NaBH₄.",
         [("mark", markovnikov(s, "OC", False), "(1-methoxyethyl)benzene", "(1-Methoxyethyl)benzene",
           "The carbon next to the ring holds + charge best, and that is where methanol bonds."),
          ("anti", "COCCc1ccccc1", "(2-methoxyethyl)benzene", "(2-Methoxyethyl)benzene",
           "OCH₃ on the end CH₂ is anti-Markovnikov."),
          ("alc", "CC(O)c1ccccc1", "1-phenylethan-1-ol", "1-Phenylethanol",
           "Methanol, the solvent, is also the nucleophile, which makes the product an ether.")],
         [markovnikov(s, "OC", False)], "mark",
         "The benzylic carbon is the more substituted alkene carbon here and holds + charge best, so OCH₃ goes there.",
         prov("Rule M: OR to the alkene carbon with more carbon neighbours", ETH),
         lead(s, "ethenylbenzene", "styrene, Hg(OAc)₂, CH₃OH"), concepts=REARR)


# ---------------------------------------------------------------------------
# u5-cleavage (side quest): ethers with HX
# ---------------------------------------------------------------------------

def node_cleavage() -> None:
    node = "u5-cleavage"
    s = "CCOCC"
    got = ether_cleave(s, "I", excess=True)
    pick(node, "u5-cl-meet", "Heat ethoxyethane with excess HI, more than enough for one cleavage.",
         [("ei", "CCI", "iodoethane", "Iodoethane (two of them)",
           "HI protonates the O so iodide can cut one C-O bond. More HI then turns the ethanol made into iodoethane."),
          ("eoh", "CCO", "ethanol", "Ethanol",
           "With one equivalent, ethanol would be left. Excess HI converts it to iodoethane too."),
          ("ene", "C=C", "ethene", "Ethene",
           "Iodide substitutes, because it is an excellent nucleophile and a weak base.")],
         got, "ei",
         "Excess HX turns every alkyl C-O into C-X, because the alcohol made in the first cleavage reacts again with more HX.",
         prov("Rule X with excess HX: every sp3 C-O cut, alcohols carried on to C-I", CLV),
         lead(s, "ethoxyethane", "diethyl ether + excess HI, heat"), level=0, concepts=LG)

    s = "COc1ccccc1"
    got = ether_cleave(s, "I", excess=True)
    pick(node, "u5-cl-aryl", "Heat methoxybenzene with excess HI. One of its C-O bonds belongs to a ring carbon.",
         [("phenol", "Oc1ccccc1", "phenol", "Phenol",
           "Iodide attacks the CH₃ carbon. The ring carbon is sp² and cannot be attacked from behind, so the O stays on the ring."),
          ("phi", "Ic1ccccc1", "iodobenzene", "Iodobenzene",
           "That needs substitution at the ring carbon, which neither SN2 nor SN1 can do."),
          ("ring", "COc1ccc(I)cc1", "1-iodo-4-methoxybenzene", "4-Iodoanisole",
           "HI cleaves ethers. It never puts iodine on the ring.")],
         got, "phenol",
         "Aryl alkyl ethers cleave to a phenol and an alkyl halide. The aryl halide never forms, because the sp² ring carbon cannot be attacked from behind.",
         prov("Rule X: aryl C-O never cut, the methyl C-O cut", CLV),
         lead(s, "methoxybenzene", "anisole + excess HI, heat"), concepts=LG)

    s = "CCOC"
    got = ether_cleave(s, "I", excess=False)
    halide = [p for p in got if "I" in p]
    pick(node, "u5-cl-sn2", "Methoxyethane is given one equivalent of HI, enough to cut one C-O bond.",
         [("mei", "CI", "iodomethane", "Iodomethane",
           "Neither carbon can make a stable cation, so iodide attacks by SN2 at the less crowded one, the CH₃."),
          ("eti", "CCI", "iodoethane", "Iodoethane",
           "SN2 favours the least hindered carbon, and CH₃ is less hindered than CH₂."),
          ("none", s, "methoxyethane", "No reaction",
           "The cleavage does go, because HI is strong enough to protonate the ether and iodide is an excellent nucleophile.")],
         halide if halide else None, "mei",
         "With one equivalent and no carbon that can hold a stable cation, cleavage follows SN2, so iodide goes to the smaller group.",
         prov("Rule X, one equivalent: no tertiary carbon, so the less substituted C-O is cut", CLV),
         lead(s, "methoxyethane", "ethyl methyl ether + HI (one equivalent)"), concepts=LG)

    s = "COC(C)(C)C"
    got = ether_cleave(s, "I", excess=False)
    halide = [p for p in got if "I" in p]
    pick(node, "u5-cl-sn1", "Add one equivalent of HI to 2-methoxy-2-methylpropane. Look at both sides of the oxygen.",
         [("tbu", "CC(C)(C)I", "2-iodo-2-methylpropane", "2-Iodo-2-methylpropane",
           "Protonation lets the tertiary C-O bond break on its own to give a tertiary cation. Iodide bonds there, which is SN1."),
          ("mei", "CI", "iodomethane", "Iodomethane",
           "That is the SN2 answer. With a tertiary carbon on one side, the cation route is faster."),
          ("iso", "CC(C)CI", "1-iodo-2-methylpropane", "1-Iodo-2-methylpropane",
           "That puts I on a carbon that was never bonded to O.")],
         halide if halide else None, "tbu",
         "Once acid protonates the oxygen, the bond to the tertiary carbon can break on its own and leave a tertiary cation. That route is faster than SN2 at the methyl, so iodide ends up on the tertiary carbon.",
         prov("Rule X, one equivalent: the tertiary C-O is cut", CLV),
         lead(s, "2-methoxy-2-methylpropane", "tert-butyl methyl ether + HI (one equivalent)"), level=2, concepts=REARR)

    s = "C1CCOC1"
    got = ether_cleave(s, "Br", excess=True)
    pick(node, "u5-cl-thf-excess", "Oxolane (THF) is a ring ether, heated here with excess HBr.",
         [("di", "BrCCCCBr", "1,4-dibromobutane", "1,4-Dibromobutane",
           "Cutting a ring C-O bond opens the ring into one chain. Excess HBr then turns the new OH into Br as well."),
          ("one", "OCCCCBr", "4-bromobutan-1-ol", "4-Bromobutan-1-ol",
           "That is where one equivalent stops. Excess HBr carries on to the dibromide."),
          ("mono", "CCCCBr", "1-bromobutane", "1-Bromobutane",
           "Both ends of the chain held the O, so both end up with Br. No new C-H forms.")],
         got, "di",
         "Cutting one ring C-O bond opens THF into a single chain, with Br at one end and OH at the other. Excess HBr then turns that OH into Br too, so both ends that once held the ring O finish as C-Br.",
         prov("Rule X with excess HX on a ring", CLV),
         lead(s, "oxolane", "THF + excess HBr, heat"), concepts=LG)

    s = "C1CCOC1"
    got = ether_cleave(s, "I", excess=False)
    pick(node, "u5-cl-thf-one", "This time oxolane (THF) sees only a single equivalent of HI.",
         [("one", "OCCCCI", "4-iodobutan-1-ol", "4-Iodobutan-1-ol",
           "Iodide opens the protonated ring at one CH₂. The other end keeps the O as an OH."),
          ("di", "ICCCCI", "1,4-diiodobutane", "1,4-Diiodobutane",
           "Turning the OH into I needs a second equivalent of HI."),
          ("ene", "C=CCCO", "but-3-en-1-ol", "But-3-en-1-ol",
           "Iodide substitutes, because it is far too weak a base to eliminate.")],
         got, "one",
         "Iodide opens the protonated ring at one CH₂, and the other end keeps the oxygen as an OH. Turning that OH into I would take a second equivalent of HI, so with one you stop at the iodo alcohol.",
         prov("Rule X, one equivalent, on a ring", CLV),
         lead(s, "oxolane", "THF + HI (one equivalent)"), concepts=LG)


# ---------------------------------------------------------------------------
# u5-diol-cleave (side quest): HIO4
# ---------------------------------------------------------------------------

def node_diol_cleave() -> None:
    node = "u5-diol-cleave"
    s = "CC(O)C(C)O"
    pick(node, "u5-dc-meet", "Add HIO₄ to butane-2,3-diol, a 1,2-diol.",
         [("ald", "CC=O", "acetaldehyde", "Ethanal (two of them)",
           "Periodate bridges the two OH groups as a cyclic ester, then cuts the C-C bond between them. Each carbon becomes C=O."),
          ("dione", "CC(=O)C(C)=O", "butane-2,3-dione", "Butane-2,3-dione",
           "That oxidises each C-OH but keeps the C-C bond, the one bond periodate breaks."),
          ("acid", "CC(=O)O", "acetic acid", "Ethanoic acid",
           "Periodate stops at the carbonyl level. It does not add another O to the aldehyde.")],
         diol_cleave(s), "ald",
         "Periodate bridges the two OH groups as a cyclic ester, then cuts the C-C bond between them. Each carbon that held an OH comes away as a C=O, so one diol gives two molecules of ethanal.",
         prov("Rule D: the C-C bond between the two C-OH carbons is cut, each C-OH becomes C=O", CUT),
         lead(s, "butane-2,3-diol", "butane-2,3-diol + HIO₄"), level=0, concepts=OXL)

    s = "OC1CCCCC1O"
    pick(node, "u5-dc-ring", "Now the 1,2-diol sits inside a ring. Add HIO₄ to cyclohexane-1,2-diol.",
         [("dial", "O=CCCCCC=O", "hexanedial", "Hexanedial",
           "Cutting the bond inside a ring opens it into one six-carbon chain with CHO at each end."),
          ("dione", "O=C1CCCCC1=O", "cyclohexane-1,2-dione", "Cyclohexane-1,2-dione",
           "That keeps the C1-C2 bond, which periodate cleaves."),
          ("acid", "OC(=O)CCCCC(=O)O", "hexanedioic acid", "Hexanedioic acid",
           "Periodate gives aldehydes from CH(OH) carbons. Going on to acids takes a stronger oxidant.")],
         diol_cleave(s), "dial",
         "The C1-C2 bond periodate cuts is a ring bond, so cutting it opens the ring instead of splitting off two pieces. You get one six-carbon chain with a CHO at each end.",
         prov("Rule D on a ring", CUT),
         lead(s, "cyclohexane-1,2-diol", "cyclohexane-1,2-diol + HIO₄"), concepts=OXL)

    s = "CC(O)C(C)(C)O"
    got = diol_cleave(s)
    ket = [p for p in got if mol(p).HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]"))]
    pick(node, "u5-dc-ketone", "HIO₄ cleaves 2-methylbutane-2,3-diol. Follow the half that becomes a ketone.",
         [("acetone", "CC(C)=O", "propan-2-one", "Propanone",
           "C2 carries two methyls plus an OH. After the cut it keeps both methyls as it becomes C=O, which is acetone."),
          ("butanone", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "That keeps four carbons together. Periodate cuts the C2-C3 bond, splitting the chain."),
          ("hk", "CC(=O)C(C)(C)O", "3-hydroxy-3-methylbutan-2-one", "3-Hydroxy-3-methylbutan-2-one",
           "Oxidising one OH without the cut is not what periodate does, because periodate cleaves the C-C bond.")],
         ket, "acetone",
         "Only the C2-C3 bond breaks, so each carbon keeps everything else it was holding. C2 has two methyls, and a C=O with two alkyl groups is a ketone. A carbon with one alkyl group, like C3, gives an aldehyde.",
         prov("Rule D, products read by SMARTS", CUT),
         lead(s, "2-methylbutane-2,3-diol", "2-methylbutane-2,3-diol + HIO₄"), concepts=OXL)

    cands = {"13": "OCCCO", "12": "OCCO", "23": "CC(O)C(C)O", "ring": "OC1CCCCC1O"}
    inert = [k for k, v in cands.items() if not diol_cleave(v)]
    pick(node, "u5-dc-which", "HIO₄ cuts three of these diols and leaves one alone.",
         [("13", cands["13"], "propane-1,3-diol", "Propane-1,3-diol",
           "Its OH groups are on C1 and C3. Periodate needs them on neighbouring carbons to form the cyclic ester."),
          ("12", cands["12"], "ethane-1,2-diol", "Ethane-1,2-diol",
           "With its OH groups on neighbouring carbons, it splits into two formaldehydes."),
          ("23", cands["23"], "butane-2,3-diol", "Butane-2,3-diol",
           "A 1,2-diol like this is cut into two acetaldehydes."),
          ("ring", cands["ring"], "cyclohexane-1,2-diol", "Cyclohexane-1,2-diol",
           "This 1,2-diol is in a ring. Cutting it opens the ring to hexanedial.")],
         [cands[inert[0]]] if len(inert) == 1 else None, "13",
         "Periodate has to grab both OH groups at once as a cyclic ester, which only works when they sit on neighbouring carbons. In propane-1,3-diol they are on C1 and C3, so it is the one left intact.",
         prov("Rule D: SMARTS test for HO-C-C-OH", CUT),
         lead("OCCO", "ethane-1,2-diol", "four diols + HIO₄"), concepts=OXL)

    s = "CC1(O)CCCCC1O"
    pick(node, "u5-dc-keto-ald", "HIO₄ opens 1-methylcyclohexane-1,2-diol, whose two carbinol carbons are not alike.",
         [("ka", "CC(=O)CCCCC=O", "6-oxoheptanal", "6-Oxoheptanal",
           "The ring opens. C1, with its methyl, becomes a ketone while C2, with an H, becomes an aldehyde."),
          ("dial", "O=CCCCCCC=O", "heptanedial", "Heptanedial",
           "C1 carries a methyl where an aldehyde carbon needs an H, so it cannot become CHO. It becomes a methyl ketone."),
          ("acid", "CC(=O)CCCCC(=O)O", "6-oxoheptanoic acid", "6-Oxoheptanoic acid",
           "Periodate stops at the aldehyde.")],
         diol_cleave(s), "ka",
         "C2 has an H, so it comes out of the cut as a CHO. C1 has a methyl in that spot instead and becomes a ketone, which makes the opened ring 6-oxoheptanal.",
         prov("Rule D on a ring", CUT),
         lead(s, "1-methylcyclohexane-1,2-diol", "1-methylcyclohexane-1,2-diol + HIO₄"), level=2, concepts=OXL)

    s = "OCC(O)c1ccccc1"
    got = diol_cleave(s)
    arom = [p for p in got if mol(p).HasSubstructMatch(Chem.MolFromSmarts("c"))]
    pick(node, "u5-dc-aryl", "1-Phenylethane-1,2-diol is cut by HIO₄. Follow the piece that keeps the ring.",
         [("bzh", "O=Cc1ccccc1", "benzaldehyde", "Benzaldehyde",
           "The C-C bond between the two carbinol carbons breaks. The ring side keeps one carbon, now a CHO, while the other leaves as formaldehyde."),
          ("acph", "CC(=O)c1ccccc1", "1-phenylethan-1-one", "Acetophenone",
           "That keeps both carbons together, but periodate cuts between them."),
          ("bzoh", "OC(=O)c1ccccc1", "benzoic acid", "Benzoic acid",
           "Periodate stops at the aldehyde. It never makes the acid.")],
         arom, "bzh",
         "Find the C-C bond between the two OH carbons. Periodate breaks only that bond, so everything else, the ring included, rides along.",
         prov("Rule D, aromatic piece read by SMARTS", CUT),
         lead(s, "1-phenylethane-1,2-diol", "1-phenylethane-1,2-diol + HIO₄"), concepts=OXL)


# ---------------------------------------------------------------------------
# u5-pinacol (side quest)
# ---------------------------------------------------------------------------

def node_pinacol() -> None:
    node = "u5-pinacol"
    s = "CC(C)(O)C(C)(C)O"
    prod, kind, _ = pinacol(s)
    pick(node, "u5-pn-meet", "Heat pinacol (2,3-dimethylbutane-2,3-diol) with H₂SO₄.",
         [("one", prod, "3,3-dimethylbutan-2-one", "3,3-Dimethylbutan-2-one",
           "One OH leaves as water. A methyl shifts to the cation, then the other C-OH becomes C=O, which gives pinacolone."),
          ("ald", "CC(C)(C)CC=O", "3,3-dimethylbutanal", "3,3-Dimethylbutanal",
           "An aldehyde needs an H on the C=O carbon. The carbon that keeps its O still carries a methyl after the shift, so it becomes a ketone."),
          ("ene", "C=C(C)C(C)(C)O", "2,3-dimethylbut-3-en-2-ol", "2,3-Dimethylbut-3-en-2-ol",
           "Losing H⁺ next to the cation competes, but the shift gives an O-stabilised cation that ends as C=O.")],
         [prod], "one",
         "One OH leaves as water, and a methyl from the next carbon moves over to the cation. The charge now sits on the carbon that still has its OH, where the oxygen's lone pair steadies it, and that carbon ends as the C=O of pinacolone.",
         prov("Rule R: graph edit for the 1,2-shift, both carbons tertiary so either OH may leave", ROH),
         lead(s, "2,3-dimethylbutane-2,3-diol", "pinacol + H₂SO₄, heat"), level=0, concepts=REARR)

    mcq(node, "u5-pn-moves", "One group shifts when pinacol rearranges. Check what sits on the carbon next door.",
        [("me", "A methyl group", "The carbon next to the cation carries two methyls besides its OH. A methyl moves over with its bonding pair."),
         ("h", "A hydride", "No H is on that carbon, only two methyls plus the OH, so a hydride cannot move."),
         ("oh", "The OH group", "The OH stays put to become the C=O. Its lone pair is what stabilises the new cation.")],
        {"C": "me", "H": "h"}.get(kind), "me",
        "Only the carbon next to the cation can send a group over, and that carbon holds two methyls and an OH. A methyl moves, and the OH it leaves behind uses its lone pair to steady the new cation.",
        prov("Rule R: migrating group read off the graph", ROH),
        lead(s, "2,3-dimethylbutane-2,3-diol", "pinacol, H₂SO₄"), concepts=REARR)

    s = "CC(C)(O)CO"
    prod, kind, cat_deg = pinacol(s)
    pick(node, "u5-pn-hshift", "Heat 2-methylpropane-1,2-diol in H₂SO₄.",
         [("ald", prod, "2-methylpropanal", "2-Methylpropanal",
           "The tertiary OH leaves, then a hydride moves from the CH₂OH carbon, which becomes CHO."),
          ("ket", "CCC(C)=O", "butan-2-one", "Butan-2-one",
           "That needs the primary OH to leave and a methyl to move. A primary cation does not form."),
          ("ene", "C=C(C)CO", "2-methylprop-2-en-1-ol", "2-Methylprop-2-en-1-ol",
           "With an OH next door, the shift to an O-stabilised cation beats simple loss of H⁺.")],
         [prod], "ald",
         "Water leaves from the tertiary carbon, since a primary cation would not form. The CH₂OH carbon next door has only H atoms to offer, so a hydride moves over, and that carbon, still holding its O, becomes the CHO.",
         prov("Rule R: the OH on the carbon with more carbon neighbours leaves; only H can move", ROH),
         lead(s, "2-methylpropane-1,2-diol", "2-methylpropane-1,2-diol + H₂SO₄"), level=2, concepts=REARR)

    m = mol(s)
    o1, c1, c2, o2 = match_one(s, "[OX2H]-[CX4]-[CX4]-[OX2H]")
    leaves = "tert" if max(cdeg(m, c1), cdeg(m, c2)) == 3 and cdeg(m, c1) != cdeg(m, c2) else None
    mcq(node, "u5-pn-which-oh", "In H₂SO₄, only one OH of 2-methylpropane-1,2-diol leaves as water.",
        [("tert", "The OH on the tertiary carbon", "Losing that water leaves a tertiary cation, far more stable than a primary one."),
         ("prim", "The OH on the CH₂", "That would leave a primary cation, which is too unstable to form."),
         ("both", "Both leave together", "Only one water leaves. The other O stays behind to become the C=O.")],
        leaves, "tert",
        "Losing the tertiary OH leaves a tertiary cation. Losing the CH₂ one would leave a primary cation, which is too unstable to form, so the better cation decides which water goes.",
        prov("Rule R: carbon neighbours of each C-OH carbon compared", ROH),
        lead(s, "2-methylpropane-1,2-diol", "2-methylpropane-1,2-diol, H⁺"), concepts=REARR)

    s = "OC1(CCCC1)C1(O)CCCC1"
    prod, kind, _ = pinacol(s)
    pick(node, "u5-pn-expand", "Heat 1,1'-bi(cyclopentane)-1,1'-diol with acid. Only ring bonds can shift.",
         [("spiro", prod, "spiro[4.5]decan-6-one", "Spiro[4.5]decan-6-one",
           "A ring C-C bond is the group that shifts. Its ring grows from five carbons to six while keeping the C=O."),
          ("small", "O=C1CCCC12CCCC2", "spiro[4.4]nonan-1-one", "Spiro[4.4]nonan-1-one",
           "That loses a carbon, but when a ring bond moves, the ring takes the cation carbon in and grows."),
          ("ene", "OC1(CCCC1)C1=CCCC1", "1-(cyclopent-1-en-1-yl)cyclopentan-1-ol", "Dehydrated without a shift",
           "The shift gives an O-stabilised cation, which wins over losing a ring H.")],
         [prod], "spiro",
         "Besides its OH, the carbon next to the cation carries only ring carbons, so a ring C-C bond does the shifting. That pulls the cation carbon into the ring, and the five-membered ring grows to six with the C=O in it.",
         prov("Rule R: the migrating group is a ring C-C bond; graph edit gives the larger ring", ROH),
         lead(s, "[1,1'-bi(cyclopentane)]-1,1'-diol", "the bicyclopentyl diol + H⁺"), level=2, concepts=REARR)

    s = "CC(C)(O)C(C)(C)O"
    prod, _, _ = pinacol(s)
    is_ket = mol(prod).HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]"))
    is_ald = mol(prod).HasSubstructMatch(Chem.MolFromSmarts("[CX3H1](=O)"))
    mcq(node, "u5-pn-class", "Name the functional group pinacol becomes in hot acid.",
        [("ket", "A ketone", "The carbon that keeps its O also keeps a methyl, so the new C=O has carbon on both sides."),
         ("ald", "An aldehyde", "An aldehyde needs an H on the C=O carbon. That carbon carries two methyls before the shift, one after."),
         ("ep", "An epoxide", "The O ends as a C=O, so no three-membered ring forms.")],
        "ket" if is_ket and not is_ald else ("ald" if is_ald else None), "ket",
        "Every pinacol rearrangement ends at a C=O. The C=O carbon here keeps one methyl and stays bonded to its neighbour, so it has carbon on both sides and is a ketone.",
        prov("Rule R product read by SMARTS", ROH),
        lead(s, "2,3-dimethylbutane-2,3-diol", "pinacol, H⁺, heat"), concepts=REARR)


# ---------------------------------------------------------------------------
# u5-thiols (side quest)
# ---------------------------------------------------------------------------

def node_thiols() -> None:
    node = "u5-thiols"
    cands = {"thiol": "CCS", "sulfide": "CCSCC", "alcohol": "CCO", "sulfoxide": "CS(C)=O"}
    thiols = [k for k, v in cands.items() if mol(v).HasSubstructMatch(Chem.MolFromSmarts("[SX2H1]"))]
    pick(node, "u5-th-meet", "Only one of these four is a thiol.",
         [("thiol", cands["thiol"], "ethanethiol", "Ethanethiol",
           "The S-H on a carbon makes it a thiol, the sulfur cousin of an alcohol."),
          ("sulfide", cands["sulfide"], "(ethylsulfanyl)ethane", "Diethyl sulfide",
           "Sulfur sits between two carbons with no S-H. This is the sulfur cousin of an ether."),
          ("alcohol", cands["alcohol"], "ethanol", "Ethanol",
           "It has O-H where a thiol has S-H. The shape is the same but the element differs."),
          ("sulfoxide", cands["sulfoxide"], "(methanesulfinyl)methane", "Dimethyl sulfoxide",
           "S=O with two carbons on sulfur makes this an oxidised sulfide. It has no S-H at all.")],
         [cands[thiols[0]]] if len(thiols) == 1 else None, "thiol",
         "A thiol is R-SH, the sulfur version of an alcohol, so the thiol is the one with an S-H. A sulfide is R-S-R, and a sulfoxide or sulfone adds one or two S=O.",
         prov("SMARTS test for S-H", THI),
         lead("CCS", "ethanethiol", "sulfur and oxygen compounds"), level=0, concepts=DEPROT)

    s = "CCCCBr"
    c, x = match_one(s, "[CX4]Br")
    pick(node, "u5-th-nash", "Stir NaSH with 1-bromobutane.",
         [("sh", swap(s, c, x, "S"), "butane-1-thiol", "Butane-1-thiol",
           "HS⁻ is a strong nucleophile on a primary carbon, which makes for a clean SN2. Br leaves as SH takes its place."),
          ("oh", "CCCCO", "butan-1-ol", "Butan-1-ol",
           "The nucleophile is HS⁻, and sulfur is the atom that bonds to carbon."),
          ("ene", "C=CCC", "but-1-ene", "But-1-ene",
           "HS⁻ is a weak base but a good nucleophile. At a primary carbon it substitutes.")],
         [swap(s, c, x, "S")], "sh",
         "Since HS⁻ is a strong nucleophile and a primary halide carbon is open to attack, SN2 runs cleanly and gives the thiol.",
         prov("Rule S: SH swapped in for Br", THI),
         lead(s, "1-bromobutane", "1-bromobutane + NaSH"), concepts=DEPROT)

    s = "CI"
    pick(node, "u5-th-sulfide", "Mix sodium ethanethiolate with iodomethane, and compare it with the Williamson you know.",
         [("ses", swap(s, 0, 1, "SCC"), "(methylsulfanyl)ethane", "Ethyl methyl sulfide",
           "Thiolate S attacks the CH₃ carbon, pushing out iodide. It is a Williamson done with sulfur."),
          ("dis", "CCSSCC", "(ethyldisulfanyl)ethane", "Diethyl disulfide",
           "An S-S bond needs an oxidant. Here sulfur makes a bond to carbon."),
          ("mesh", "CS", "methanethiol", "Methanethiol",
           "The thiolate brings its ethyl group along. The product keeps both carbon groups.")],
         [swap(s, 0, 1, "SCC")], "ses",
         "A thiolate runs the Williamson's SN2 with sulfur in place of oxygen, so a methyl or primary halide gives a sulfide.",
         prov("Rule W with sulfur: S onto the halide carbon", THI),
         lead("CC[S-].[Na+]", "sodium ethanethiolate", "sodium ethanethiolate + CH₃I"), concepts=DEPROT)

    s = "CCSCC"
    pick(node, "u5-th-ox1", "One equivalent of H₂O₂ oxidises diethyl sulfide.",
         [("sox", s_oxidize(s, 1), "(ethanesulfinyl)ethane", "Diethyl sulfoxide",
           "One equivalent of oxidant adds one oxygen, giving the sulfur one S=O."),
          ("sone", s_oxidize(s, 2), "(ethanesulfonyl)ethane", "Diethyl sulfone",
           "A second S=O needs a second equivalent of oxidant."),
          ("thiol", "CCS", "ethanethiol", "Ethanethiol",
           "Oxidation adds O to sulfur. It does not break a C-S bond.")],
         [s_oxidize(s, 1)], "sox",
         "Sulfide goes to sulfoxide and then sulfone, one O at a time, so one equivalent of H₂O₂ stops at the sulfoxide.",
         prov("one S=O added by graph edit", THI, "one equivalent of H2O2 stops at the sulfoxide"),
         lead(s, "(ethylsulfanyl)ethane", "diethyl sulfide + H₂O₂ (one equivalent)"), concepts=OXL)

    cands = {"sone": "CCS(=O)(=O)CC", "sox": "CCS(=O)CC", "sulfide": "CCSCC", "thiol": "CCS"}
    sones = [k for k, v in cands.items() if s_level(v) == 2]
    pick(node, "u5-th-sulfone", "One of these four sulfur compounds is a sulfone.",
         [("sone", cands["sone"], "(ethanesulfonyl)ethane", "Diethyl sulfone",
           "Two S=O bonds on a sulfur between two carbons make it the most oxidised of the four."),
          ("sox", cands["sox"], "(ethanesulfinyl)ethane", "Diethyl sulfoxide",
           "One S=O makes a sulfoxide, one step short of the sulfone."),
          ("sulfide", cands["sulfide"], "(ethylsulfanyl)ethane", "Diethyl sulfide",
           "With no S=O at all, this is the sulfide, where oxidation starts."),
          ("thiol", cands["thiol"], "ethanethiol", "Ethanethiol",
           "S-H with no S=O makes it a thiol.")],
         [cands[sones[0]]] if len(sones) == 1 else None, "sone",
         "A sulfone has two S=O bonds on its sulfur, a sulfoxide one and a sulfide none, so counting the S=O bonds is enough to tell them apart.",
         prov("S=O bonds counted on each S", THI),
         lead("CCS(=O)CC", "(ethanesulfinyl)ethane", "four sulfur compounds"), concepts=OXL)

    s = "CCS"
    rw = fixed(Chem.CombineMols(mol(s), mol(s)))
    ss = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "S"]
    for i in ss:
        set_h(rw, i, -1)
    rw.AddBond(ss[0], ss[1], Chem.BondType.SINGLE)
    disulfide = finish(rw)
    pick(node, "u5-th-disulfide", "Br₂ acts as a mild oxidant toward ethanethiol here.",
         [("dis", disulfide, "(ethyldisulfanyl)ethane", "Diethyl disulfide",
           "Each S loses its H, then the two sulfurs bond to each other. Two thiols become one disulfide."),
          ("sulfide", "CCSCC", "(ethylsulfanyl)ethane", "Diethyl sulfide",
           "A sulfide has one S. Joining two thiols keeps both sulfurs."),
          ("br", "CCBr", "bromoethane", "Bromoethane",
           "Br₂ oxidises the S-H here. It does not cut the C-S bond.")],
         [disulfide], "dis",
         "Thiols oxidise to disulfides because a mild oxidant takes the H off each S, leaving the two sulfurs to bond. That S-S link is what holds proteins in shape.",
         prov("graph edit: two S-H off, one S-S on", THI, "mild oxidants such as Br2 or I2 couple thiols to disulfides"),
         lead(s, "ethanethiol", "ethanethiol + Br₂"), concepts=OXL)


# ---------------------------------------------------------------------------
# u5-exam: ladders and a board for the checkpoint (unwired, as Units 3 and 4)
# ---------------------------------------------------------------------------

def exam_items() -> None:
    def ox_of(smi: str) -> int:
        m = mol(smi)
        cs = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and any(n.GetSymbol() == "O" for n in a.GetNeighbors())]
        return max(c_ox_state(smi, c) for c in cs) if cs else c_ox_state(smi, 0)

    cards = [
        ("acid", "Ethanoic acid", "CC(=O)O", "acetic acid", "Three bonds to O on C1 put it at the top of the ladder."),
        ("ald", "Ethanal", "CC=O", "acetaldehyde", "Two bonds to O, one H on C1."),
        ("alc", "Ethanol", "CCO", "ethanol", "One bond to O, two H on C1."),
        ("ane", "Ethane", "CC", "ethane", "No bonds to O puts it at the bottom of the ladder."),
    ]
    ladder("u5-exam", "u5-ox-ladder", cards, lambda s: -ox_of(s),
           "Rank by oxidation level of C1, most oxidised first.",
           "Count bonds to O minus bonds to H on the carbon that changes.",
           "oxidation_level", ("Most oxidised", "Least oxidised"),
           "Rank ethanoic acid, ethanal, ethanol, ethane by the oxidation level of C1, most oxidised first.",
           ("Acid, then aldehyde, then alcohol, then alkane, since each one down has one fewer bond to O on C1.",
            "Each step up swaps a C-H for one more bond to O, so C1 is more oxidised at every rung.",
            "Count bonds to oxygen on C1. That count sets the rung."),
           [("reversed", ["ane", "alc", "ald", "acid"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "More bonds to O means more oxidised.", "Put the acid first.")),
            ("ald-up", ["ald", "acid", "alc", "ane"], "ordering_one_adjacent_pair_swapped",
             ("Aldehyde above acid.", "The acid has one more bond to O than the aldehyde.", "Compare C1 in the aldehyde and the acid."))],
           "Each new bond to oxygen replaces a C-H, and every one of them moves the carbon up a level.",
           prov("carbon oxidation state computed per card", OXI),
           OXL, "oxidation_and_reduction_ladder")

    cards = [
        ("me", "CH₃Br", "CBr", "bromomethane", "With no carbon neighbours, the back of the C-Br bond is wide open."),
        ("prim", "1-Bromobutane", "CCCCBr", "1-bromobutane", "One carbon neighbour leaves it open but a little slower."),
        ("sec", "2-Bromobutane", "CCC(C)Br", "2-bromobutane", "Two carbon neighbours crowd the back side, so it reacts slowly while E2 competes."),
        ("tert", "2-Bromo-2-methylpropane", "CC(C)(C)Br", "2-bromo-2-methylpropane", "Three carbon neighbours block the back side. An alkoxide eliminates instead."),
    ]
    ladder("u5-exam", "u5-wl-ladder", cards, lambda s: cdeg(mol(s), match_one(s, "[CX4]Br")[0]),
           "Rank as Williamson partners for NaOCH₃, best first.",
           "Look at how crowded the C-Br carbon is.",
           "sn2_rate", ("Best partner", "Worst partner"),
           "Rank bromomethane, 1-bromobutane, 2-bromobutane and 2-bromo-2-methylpropane by SN2 rate with methoxide, fastest first.",
           ("Methyl first, then primary, secondary, tertiary. Each added carbon neighbour crowds the back side more.",
            "SN2 needs the back of the C-Br bond, so each carbon neighbour that blocks more of it slows the reaction.",
            "Count carbon neighbours on the C-Br carbon, since each one crowds the back side."),
           [("reversed", ["tert", "sec", "prim", "me"], "ordering_is_reversed",
             ("The SN1 order.", "Cation stability does not matter in SN2. Open access to the back side does.", "Put the methyl first.")),
            ("prim-up", ["prim", "me", "sec", "tert"], "ordering_one_adjacent_pair_swapped",
             ("Primary above methyl.", "Methyl has no carbon neighbours at all, so it is the least crowded.", "Compare CH₃Br with the primary halide."))],
           "Every carbon neighbour on the halide carbon slows SN2, which is why a Williamson works on methyl and primary halides.",
           prov("carbon neighbours of each C-Br carbon counted", ETH, "SN2 rate falls with substitution at the attacked carbon"),
           DEPROT, "ethers")

    cards = [
        ("sone", "Diethyl sulfone", "CCS(=O)(=O)CC", "(ethanesulfonyl)ethane", "Two S=O make this the most oxidised sulfur here."),
        ("sox", "Diethyl sulfoxide", "CCS(=O)CC", "(ethanesulfinyl)ethane", "One S=O, one step below the sulfone."),
        ("sulfide", "Diethyl sulfide", "CCSCC", "(ethylsulfanyl)ethane", "No S=O, so this is where oxidation starts."),
    ]
    ladder("u5-exam", "u5-s-ladder", cards, lambda s: -s_level(s),
           "Rank by how oxidised the sulfur is, most first.",
           "Count S=O bonds.",
           "oxidation_level", ("Most oxidised", "Least oxidised"),
           "Rank diethyl sulfone, diethyl sulfoxide, diethyl sulfide by sulfur oxidation level, most oxidised first.",
           ("Sulfone, then sulfoxide, then sulfide, since each has one S=O fewer than the one before.",
            "Each oxidation adds one S=O, so more S=O bonds mean a more oxidised sulfur.",
            "Count S=O bonds on each sulfur. Each one marks a step of oxidation."),
           [("reversed", ["sulfide", "sox", "sone"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "More S=O bonds means more oxidised.", "Put the sulfone first.")),
            ("sox-up", ["sox", "sone", "sulfide"], "ordering_one_adjacent_pair_swapped",
             ("Sulfoxide above sulfone.", "The sulfone has one more S=O.", "Compare the sulfoxide and the sulfone."))],
           "Each oxidation adds one S=O, so sulfur climbs in steps, from sulfide to sulfoxide to sulfone.",
           prov("S=O bonds counted per card", THI),
           OXL, "oxidation_and_reduction_ladder")

    def describe(smi: str, strong: bool) -> str:
        got = oxidize(smi, strong)
        if not got:
            return "no reaction"
        p = mol(got[0])
        if p.HasSubstructMatch(Chem.MolFromSmarts("[CX3](=O)[OX2H]")):
            return "carboxylic acid"
        if p.HasSubstructMatch(Chem.MolFromSmarts("[CX3H1](=O)")):
            return "aldehyde"
        if p.HasSubstructMatch(Chem.MolFromSmarts("[#6][CX3](=O)[#6]")):
            return "ketone"
        return "other"

    pairs = [
        ("p-pcc", "primary alcohol + PCC", "aldehyde", "PCC moves one level, then stops with no water to make the hydrate.", describe(S["butanol"], False)),
        ("p-jones", "primary alcohol + Jones", "carboxylic acid", "Jones runs in water, so the aldehyde goes on to the acid.", describe(S["butanol"], True)),
        ("s-pcc", "secondary alcohol + PCC", "ketone", "With one C-H on the carbinol carbon it goes up one level and stops.", describe("CCC(C)O", False)),
        ("t-jones", "tertiary alcohol + Jones", "no reaction", "The carbinol carbon has no C-H, so there is nothing to remove.", describe(S["tbuoh"], True)),
    ]
    match("u5-exam", "u5-exam-match-ox", "Match each alcohol and oxidant to its product.",
          "Classify the alcohol, then ask if the oxidant stops at one level.", pairs,
          "A primary alcohol gives the aldehyde with a mild oxidant and the acid with a strong one, since only a strong aqueous oxidant goes on through the hydrate. A secondary alcohol gives the ketone. A tertiary one has no H on its carbinol carbon and does not react.",
          prov("Rule O applied to each pair, product class read by SMARTS", OXI), OXL)


def build() -> None:
    node_roh_rx()
    node_tosylate()
    node_dehydration()
    node_oxidation()
    node_williamson()
    node_protecting()
    node_epoxidation()
    node_ep_acid()
    node_ep_base()
    node_syn_diol()
    node_anti_diol()
    node_appel()
    node_swern()
    node_alkoxymerc()
    node_cleavage()
    node_diol_cleave()
    node_pinacol()
    node_thiols()
    exam_items()
    # 30 Nov 2026: worked examples, why items, stereo picks and u5-synthesis (scripts/u5_pools_nov30.py).
    import u5_pools_nov30
    u5_pools_nov30.build_all(sys.modules[__name__])
    # 5 Dec 2026 (orgo2-dec04, piece units-4-5): the pinacol worked example, Sharpless (Q17), the chosen exam.
    import u5_dec04
    u5_dec04.build_all(sys.modules[__name__])
    check_names()
    for node, entries in POOLS.items():
        if node != "u5-exam" and not 6 <= len(entries) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 5 (alcohols, diols, ethers and epoxides) problem pools, a DRAFT.
 * GENERATED by scripts/u5_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (graph edits for
 * substitution, oxidation, cleavage and the pinacol shift; 3D placement for
 * inversion and syn or anti addition, read back by RDKit; mass balance for
 * byproducts; every name read back by OPSIN), and the script refuses to write
 * this file when an authored key disagrees with what it derived. Where an
 * answer rests on an authored convention RDKit cannot check (Zaitsev, which
 * reagents count as mild oxidants, migratory aptitude), the entry's
 * provenance says so.
 *
 * U5_UNWIRED holds the unit's sort ladders and match board under `u5-exam`,
 * which is not a map node. NOTHING PLAYS THEM YET: pool ladders and boards
 * only play in an in-a-row run, Unit 5 has no practice node, and the Unit 5
 * checkpoint keeps its derived mix. Wiring them is an
 * owner decision, listed in the unit's owner report.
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
    return body.replace('"u2-pool"', '"u5-pool"')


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
    lessons = [n for n in POOLS if n != "u5-exam"]
    out += emit_table("U5_POOLS", lessons, "/** Lesson pools keyed by map node id. Each lesson plays its MCQs (beats/practice/pools.ts). */")
    out += emit_table("U5_UNWIRED", ["u5-exam"], "/** Ladders and boards drafted for the checkpoint. Nothing plays them yet: see the header. */")
    import u5_dec04
    out.append("/** The Unit 5 exam's 20 chosen entries (UNIT-5-PLAN, 5 Dec 2026), one list per stage, never a side quest. */")
    out.append("export const U5_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u5_dec04.EXAM_SOURCES) + ");" + chr(10))
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U5_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U5_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U5_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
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
