"""
Unit 8 (carboxylic acids and their derivatives) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u8_pools.py
Writes:  src/game/content/u8/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u7_pools.py: the figure, naming, entry, emit and graph-edit
basics are copied from it unchanged. Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the hundred and fifty answers. Each is a
graph edit on RDKit molecules; the script never types a product. A nucleophile
is a SMILES with one [*] on the atom that bonds.

S. Acyl substitution: on C(=O)-L the C-L bond is cut and the carbon bonds to
   the nucleophile instead; the C=O stays. L leaves with an H (HCl, an
   alcohol, a carboxylic acid, an amine). Hydrolysis, Fischer, every acyl
   chloride and anhydride reaction, transesterification, amide formation,
   Gilman and the first Grignard addition all run through this one edit.
T. The tetrahedral intermediate: the nucleophile bonds to the acyl carbon and
   the C=O becomes C-O(-), with L still on.
L. The ladder: acyl chloride 5, anhydride 4, ester and acid 3, amide 2,
   carboxylate 1. A conversion runs on its own only downhill, and a free acid
   is the exception: an amine or base takes its proton first, so the acid needs
   activation even to go down (the corpus board org2-match-acyl-synthesis-jobs
   says so: "An amine attacking a carboxylic acid directly mostly makes a
   salt"). The ORDER is an
   authored convention, taken from the course record
   (documentation/COURSE-OUTLINE-ORGO2.md, nucleophilic_acyl_substitution) and
   the corpus ladder org2-order-acyl-reactivity; RDKit cannot rank it.
R. Reductions. LiAlH4: an acid, ester or lactone carbon goes to CH2-OH (L cut
   off), an amide loses its C=O oxygen (CH2-N), a nitrile goes to CH2-NH2.
   DIBAL-H (one equivalent, cold): an ester is cut to the aldehyde, a nitrile
   N is swapped for O. NaBH4: only aldehyde and ketone C=O (convention).
G. Organometallics: a Grignard runs S once (to a ketone) then adds to that
   ketone (u7 rule A). A cuprate or a Weinreb amide stops after S (convention).
N. Nitriles: SN2 swaps the halide for C#N; hydrolysis swaps N for O (and OH);
   amide dehydration removes the C=O oxygen and makes C#N; a Grignard bonds to
   the nitrile carbon and hydrolysis gives the ketone.
D. Decarboxylation: a CO2H whose alpha carbon is bonded to another C=O carbon
   (a beta-keto acid or a malonic acid, the BETA pattern) loses the
   CO2H carbon and its oxygens; the enol is put in its keto form by RDKit's
   tautomer canonicaliser. HVZ swaps an alpha C-H for C-Br. Kolbe joins two
   R groups after both carboxyl carbons leave; Hunsdiecker puts Br where the
   carboxyl carbon was.
B. Byproducts (HCl, SO2, CO, CO2, water, N2, DCU, AgBr, bromide) are keyed by
   RDKit atom and charge balance: only one candidate balances.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing.

What is a CONVENTION, flagged in each entry's provenance and printed by the
run: the ladder order, that LiAlH4 reduces every derivative while NaBH4
leaves esters, amides, acids and nitriles, that DIBAL-H stops at the aldehyde
and a cuprate or Weinreb amide at the ketone, that a Grignard is destroyed by
an O-H, that SN2 wants a primary halide, that diazomethane methylates only the
acid O-H, and Le Chatelier on the Fischer and transesterification equilibria.

CHECK SOURCE, never adapted: OpenStax Organic Chemistry (CC BY-NC-SA 4.0)
chapters 20 to 22 are NAMED as the check for each entry. They were not read in
this drafting run: the check is owed, and the owner report says so.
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
OUT = REPO / "src" / "game" / "content" / "u8" / "pools.ts"

SCRIPT = "scripts/u8_pools.py"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u8_opsin_"))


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
    if not id.startswith("u8-"):
        fail(f"{id}: ids start u8-")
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
        "problemId": "u8-pool-" + id,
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
    `levels` is (1, 2) in a lesson; a stage quiz passes (2,) (1 Dec).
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
# The Unit 8 model: graph edits on the acyl carbon
# ---------------------------------------------------------------------------

TRIPLE = Chem.BondType.TRIPLE


def new_o(rw: Chem.RWMol, c: int, order=DOUBLE) -> int:
    i = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(c, i, order)
    return i

OUTLINE = "documentation/COURSE-OUTLINE-ORGO2.md (nucleophilic_acyl_substitution) and the corpus ladder org2-order-acyl-reactivity"

CLASSES = [
    ("acyl chloride", "[CX3](=[OX1])Cl"),
    ("anhydride", "[CX3](=[OX1])[OX2][CX3]=[OX1]"),
    ("carboxylate", "[CX3](=[OX1])[OX1-]"),
    ("carboxylic acid", "[CX3](=[OX1])[OX2H1]"),
    ("ester", "[CX3](=[OX1])[OX2][#6]"),
    ("amide", "[CX3](=[OX1])[NX3]"),
    ("nitrile", "[CX2]#[NX1]"),
]
# CONVENTION, from the course outline: the ladder, top rung first.
RANK = {"acyl chloride": 5, "anhydride": 4, "ester": 3, "carboxylic acid": 3, "amide": 2, "carboxylate": 1}
LADDER_CONV = "the acyl ladder order (acyl chloride, anhydride, ester and acid, amide, carboxylate) from the course outline"

LEAVE = "[CX3](=[OX1])-[Cl,Br,OX2,NX3]"
ACID = "[CX3](=[OX1])-[OX2H1]"
ESTER_L = "[CX3](=[OX1])-[OX2][#6]"


def acyl_class(smi: str) -> str:
    m = mol(smi)
    for name, sm in CLASSES:
        if m.HasSubstructMatch(Chem.MolFromSmarts(sm)):
            return name
    return "none"


def rank(smi: str) -> int:
    return RANK[acyl_class(smi)]


def sites(smi: str, pattern: str = LEAVE) -> list[tuple[int, int, int]]:
    return [tuple(h[:3]) for h in mol(smi).GetSubstructMatches(Chem.MolFromSmarts(pattern))]


def split(rw: Chem.RWMol, c: int) -> tuple[str, tuple[str, ...]]:
    """(the fragment holding atom c, every other fragment)."""
    m = rw.GetMol()
    m.UpdatePropertyCache(strict=False)
    Chem.SanitizeMol(m)
    groups = Chem.GetMolFrags(m)
    parts = Chem.GetMolFrags(m, asMols=True)
    main = [Chem.MolToSmiles(p) for p, g in zip(parts, groups) if c in g]
    rest = sorted(Chem.MolToSmiles(p) for p, g in zip(parts, groups) if c not in g)
    return main[0], tuple(rest)


def acyl_sub(smi: str, nu: str, pattern: str = LEAVE) -> tuple[str, tuple[str, ...]]:
    """Rule S: cut C-L, bond C-Nu, keep C=O. Refuses when two sites give different products."""
    outs = set()
    for c, _, l in sites(smi, pattern):
        rw, heads, dummies = merge(smi, nu)
        rw.RemoveBond(c, l)
        rw.AddBond(c, heads[0], SINGLE)
        drop(rw, dummies)
        outs.add(split(rw, c))
    if len(outs) != 1:
        raise ValueError(f"{smi} + {nu}: {len(outs)} different substitution outcomes")
    return outs.pop()


def acyl_sub_all(smi: str, nu: str, pattern: str) -> list[str]:
    """Rule S on every site matching `pattern` at once, each with its own copy of the nucleophile."""
    m = mol(smi)
    rw = Chem.RWMol(m)
    dummies = []
    for c, _, l in sites(smi, pattern):
        rw.RemoveBond(c, l)
        nm = mol(nu)
        base = rw.GetNumAtoms()
        rw.InsertMol(nm)
        d = base + [a.GetIdx() for a in nm.GetAtoms() if a.GetAtomicNum() == 0][0]
        rw.AddBond(c, rw.GetAtomWithIdx(d).GetNeighbors()[0].GetIdx(), SINGLE)
        dummies.append(d)
    drop(rw, dummies)
    return frags(rw)


def tet(smi: str, nu: str) -> str:
    """Rule T: the tetrahedral intermediate, L still attached, O negative."""
    c, o, _ = sites(smi)[0]
    rw, heads, dummies = merge(smi, nu)
    rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    rw.GetAtomWithIdx(o).SetFormalCharge(-1)
    rw.AddBond(c, heads[0], SINGLE)
    drop(rw, dummies)
    return one(rw)


def deprotonate(acid: str) -> str:
    """Every CO2H to CO2-."""
    rw = Chem.RWMol(mol(acid))
    for _, _, l in sites(acid, ACID):
        rw.GetAtomWithIdx(l).SetFormalCharge(-1)
    return one(rw)


def hydrolyse(smi: str, pattern: str = LEAVE) -> tuple[str, tuple[str, ...]]:
    return acyl_sub(smi, "[*]O", pattern)


def saponify(smi: str) -> tuple[str, tuple[str, ...]]:
    main, rest = hydrolyse(smi)
    return deprotonate(main), rest


def nu_of(smi: str, smarts: str) -> str:
    return as_nu(smi, smarts)


def fischer(acid: str, alcohol: str) -> tuple[str, tuple[str, ...]]:
    return acyl_sub(acid, nu_of(alcohol, "[OX2H][CX4]"), ACID)


def intramolecular(smi: str, acid_pattern: str, nu_smarts: str) -> tuple[str, tuple[str, ...]]:
    """Rule S inside one molecule: the acyl C bonds to the molecule's own nucleophile atom."""
    m = mol(smi)
    outs = set()
    for c, _, l in sites(smi, acid_pattern):
        for hit in m.GetSubstructMatches(Chem.MolFromSmarts(nu_smarts)):
            n = hit[0]
            if n == l:
                continue
            rw = Chem.RWMol(m)
            rw.RemoveBond(c, l)
            rw.AddBond(c, n, SINGLE)
            outs.add(split(rw, c))
    if len(outs) != 1:
        raise ValueError(f"{smi}: {len(outs)} ring closures")
    return outs.pop()


def lialh4(smi: str) -> list[str]:
    """Rule R with LiAlH4 on every acid, ester, amide, nitrile, aldehyde and ketone."""
    m = mol(smi)
    rw = Chem.RWMol(m)
    gone = []
    for c, o, l in sites(smi, "[CX3](=[OX1])-[Cl,OX2]"):
        rw.RemoveBond(c, l)
        rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    for c, o, _ in sites(smi, "[CX3](=[OX1])-[NX3]"):
        gone.append(o)
    for c, n in m.GetSubstructMatches(Chem.MolFromSmarts("[CX2]#[NX1]")):
        rw.GetBondBetweenAtoms(c, n).SetBondType(SINGLE)
    for c, o in co_sites(smi):
        rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    drop(rw, gone)
    return frags(rw)


def nabh4(smi: str) -> str:
    """CONVENTION: NaBH4 reduces only aldehyde and ketone C=O."""
    return reduce_co(smi)


def dibal(smi: str) -> list[str]:
    """Rule R with one DIBAL-H, cold, then workup: ester cut to aldehyde; nitrile N swapped for O."""
    m = mol(smi)
    rw = Chem.RWMol(m)
    gone = []
    for c, _, l in sites(smi, "[CX3](=[OX1])-[OX2][#6]"):
        rw.RemoveBond(c, l)
    for c, n in m.GetSubstructMatches(Chem.MolFromSmarts("[CX2]#[NX1]")):
        o = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(c, o, DOUBLE)
        gone.append(n)
    for c, _, n in sites(smi, "[CX3](=[OX1])-[NX3]([CH3])[OX2][CH3]"):
        rw.RemoveBond(c, n)
    drop(rw, gone)
    return frags(rw)


def grignard_twice(smi: str, r: str) -> tuple[str, tuple[str, ...]]:
    """Rule G: substitution to the ketone (or aldehyde), then addition to it."""
    ketone, rest = acyl_sub(smi, "[*]" + r)
    return add(ketone, "[*]" + r), rest


def once(smi: str, r: str) -> tuple[str, tuple[str, ...]]:
    """Rule G, stopped after one substitution (cuprate, Weinreb amide): CONVENTION."""
    return acyl_sub(smi, "[*]" + r)


def sn2(halide: str, nu: str) -> tuple[str, tuple[str, ...]]:
    """R-X: the C-X bond is cut and the carbon bonds to the nucleophile."""
    c, x = match_one(halide, "[CX4]-[Cl,Br,I]")
    rw, heads, dummies = merge(halide, nu)
    rw.RemoveBond(c, x)
    rw.AddBond(c, heads[0], SINGLE)
    drop(rw, dummies)
    return split(rw, c)


def nitrile_hydrolysis(smi: str, full: bool = True) -> list[str]:
    c, n = match_one(smi, "[CX2]#[NX1]")
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(c, n)
    new_o(rw, c)
    if full:
        new_o(rw, c, SINGLE)
    else:
        rw.AddBond(c, rw.AddAtom(Chem.Atom(7)), SINGLE)
    return frags(rw)


def dehydrate_amide(smi: str) -> list[str]:
    c, o, n = match_one(smi, "[CX3](=[OX1])[NX3;H2]")
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(c, o)
    rw.GetBondBetweenAtoms(c, n).SetBondType(TRIPLE)
    return frags(rw)


def nitrile_grignard(smi: str, r: str) -> list[str]:
    """Grignard bonds to the nitrile carbon; hydrolysis swaps the N for O."""
    c, n = match_one(smi, "[CX2]#[NX1]")
    rw, heads, dummies = merge(smi, "[*]" + r)
    rw.RemoveBond(c, n)
    rw.AddBond(c, heads[0], SINGLE)
    new_o(rw, c)
    drop(rw, dummies)
    return frags(rw)


BETA = "[OX1]=[CX3][CX4][CX3](=[OX1])[OX2H1]"


def decarboxylate(smi: str) -> list[str]:
    """Rule D: [] when no CO2H has an alpha carbon bonded to another C=O carbon (BETA)."""
    m = mol(smi)
    outs = set()
    for _, _, a, cc, o1, o2 in m.GetSubstructMatches(Chem.MolFromSmarts(BETA)):
        rw = Chem.RWMol(m)
        drop(rw, [cc, o1, o2])
        outs.add(one(rw))
    if len(outs) > 1:
        raise ValueError(f"{smi}: two different decarboxylations")
    return sorted(outs)


def ts_ring(smi: str) -> int:
    """Atoms in the cyclic decarboxylation path: the acid O-H oxygen to the other C=O oxygen, plus the H."""
    m = mol(smi)
    ko, _, _, _, _, oh = m.GetSubstructMatches(Chem.MolFromSmarts(BETA))[0]
    return len(Chem.GetShortestPath(m, oh, ko)) + 1


def alpha_carbon(acid: str) -> int:
    c, _, _ = sites(acid, ACID)[0]
    alphas = [n.GetIdx() for n in mol(acid).GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() == "C"]
    return alphas[0]


def hvz(acid: str) -> list[str]:
    a = alpha_carbon(acid)
    if mol(acid).GetAtomWithIdx(a).GetTotalNumHs() == 0:
        return []
    rw = Chem.RWMol(mol(acid))
    rw.AddBond(a, rw.AddAtom(Chem.Atom(35)), SINGLE)
    return [one(rw)]


def r_group(acid: str) -> tuple[Chem.Mol, int]:
    """The acid with its carboxyl carbon and oxygens removed: (R, the atom that held CO2H)."""
    c, o, l = sites(acid, ACID)[0]
    a = alpha_carbon(acid)
    rw = Chem.RWMol(mol(acid))
    rw.GetAtomWithIdx(a).SetNoImplicit(False)
    for i in sorted([c, o, l], reverse=True):
        rw.RemoveAtom(i)
    shift = sum(1 for i in (c, o, l) if i < a)
    return rw.GetMol(), a - shift


def kolbe(acid1: str, acid2: str) -> str:
    """Rule D (Kolbe): R-R' from two acids, both carboxyl carbons gone."""
    r1m, a1 = r_group(acid1)
    r2m, a2 = r_group(acid2)
    rw = Chem.RWMol(Chem.CombineMols(r1m, r2m))
    rw.AddBond(a1, r1m.GetNumAtoms() + a2, SINGLE)
    return one(rw)


def hunsdiecker(acid: str) -> str:
    rm, a = r_group(acid)
    rw = Chem.RWMol(rm)
    rw.AddBond(a, rw.AddAtom(Chem.Atom(35)), SINGLE)
    return one(rw)


def methylate_acid(acid: str) -> str:
    """Diazomethane: a CH3 on every CO2H oxygen (CONVENTION: not on an alcohol O-H)."""
    rw = Chem.RWMol(mol(acid))
    for _, _, l in sites(acid, ACID):
        rw.AddBond(l, rw.AddAtom(Chem.Atom(6)), SINGLE)
    return one(rw)


def shift(action: str, species: str, left: list[str], right: list[str]) -> str | None:
    """CONVENTION, Le Chatelier: adding a reactant or removing a product runs the equilibrium forward."""
    sp = canon(species)
    side = "left" if sp in {canon(x) for x in left} else "right" if sp in {canon(x) for x in right} else None
    if side is None:
        return None
    return "forward" if (action == "add") == (side == "left") else "backward"


WEINREB = "[CX3](=[OX1])N([CH3])O[CH3]"


def excess_grignard(smi: str, r: str) -> str:
    """Rule G with excess reagent; a Weinreb amide stops after one (CONVENTION)."""
    return once(smi, r)[0] if has(smi, WEINREB) else grignard_twice(smi, r)[0]


def carbons(smi: str) -> int:
    return sum(1 for a in mol(smi).GetAtoms() if a.GetSymbol() == "C")


def has(smi: str, smarts: str) -> bool:
    return mol(smi).HasSubstructMatch(Chem.MolFromSmarts(smarts))


def kind_of(smi: str) -> str:
    """The class a match board's right card names, read by SMARTS."""
    cls = acyl_class(smi)
    if cls != "none":
        return cls
    if has(smi, "[CX4][NX3;H2]"):
        return "primary amine"
    if has(smi, "[CX4][NX3;H0]([CX4])[CX4]"):
        return "tertiary amine"
    if has(smi, "[CX3H1](=O)"):
        return "aldehyde"
    if has(smi, "[CX4H2][OX2H]"):
        return "primary alcohol"
    return "other"


def o(id: str, smi: str, name: str, why: str, text: str | None = None) -> tuple[str, str, str, str, str]:
    """One drawn option. The text defaults to the name with a capital first letter."""
    if text is None:
        text = name if not name[0].isalpha() or name[:2] in ("N,", "N-") else name[0].upper() + name[1:]
    return (id, smi, name, text, why)


CH_ACID = "ch. 20"
CH_DER = "ch. 21"
CH_ALPHA = "ch. 22"
LAD = ("acyl_reactivity_ladder",)
NAS = ("nucleophilic_acyl_substitution",)
ACIDS = ("carboxylic_acids",)
RED = ("oxidation_state_ladder",)
NUCC = ("nucleophilic_addition_carbon",)
SUB = ("substitution_and_elimination",)

S = {
    "acetyl_cl": "CC(=O)Cl",
    "ac2o": "CC(=O)OC(C)=O",
    "etoac": "CCOC(C)=O",
    "meoac": "COC(C)=O",
    "acetamide": "CC(N)=O",
    "acoh": "CC(=O)O",
    "acetate": "CC(=O)[O-]",
    "dma": "CC(=O)N(C)C",
    "phcooh": "OC(=O)c1ccccc1",
    "phcocl": "ClC(=O)c1ccccc1",
    "phcoome": "COC(=O)c1ccccc1",
    "phcooet": "CCOC(=O)c1ccccc1",
    "phcn": "N#Cc1ccccc1",
    "buacid": "CCCC(=O)O",
    "mebut": "CCCC(=O)OC",
    "gbl": "O=C1CCCO1",
    "dvl": "O=C1CCCCO1",
    "succinic": "OC(=O)CCC(=O)O",
    "triacetin": "CC(=O)OCC(COC(C)=O)OC(C)=O",
}


# ---------------------------------------------------------------------------
# u8-ladder
# ---------------------------------------------------------------------------

def node_ladder() -> None:
    node = "u8-ladder"
    four = {"cl": S["acetyl_cl"], "anh": S["ac2o"], "est": S["etoac"], "amd": S["acetamide"]}
    pick(node, "u8-lad-meet", "One of these is an acyl chloride. Find it by the group on its C=O carbon.",
         [o("cl", four["cl"], "acetyl chloride", "Cl sits directly on the C=O carbon. That C-Cl is the leaving group the whole ladder starts from."),
          o("anh", four["anh"], "acetic anhydride", "Two C=O groups share one oxygen. That is an anhydride, one rung below the acyl chloride."),
          o("est", four["est"], "ethyl acetate", "The C=O carbon carries an O-ethyl group, which makes this an ester."),
          o("amd", four["amd"], "acetamide", "N on the C=O carbon makes an amide, near the bottom of the ladder.")],
         [s for s in four.values() if acyl_class(s) == "acyl chloride"], "cl",
         "Start by naming the group on the C=O carbon. When that group is Cl the compound is an acyl chloride, the top rung. Chloride leaves better than anything else on the ladder, so nothing outranks it.",
         prov("SMARTS class of each derivative", CH_DER), lead(S["acoh"], "acetic acid", "four acetyl derivatives"),
         level=0, concepts=LAD)

    three = {"anh": S["ac2o"], "est": S["meoac"], "amd": S["dma"]}
    top = max(three, key=lambda k: rank(three[k]))
    pick(node, "u8-lad-top", "Find the derivative that sits highest on the reactivity ladder.",
         [o("anh", three["anh"], "acetic anhydride", "Its leaving group is a carboxylate, the best of these three. Anhydrides sit one rung under acyl chlorides."),
          o("est", three["est"], "methyl acetate", "Methoxide is a worse leaving group than a carboxylate, so the ester sits one rung lower."),
          o("amd", three["amd"], "N,N-dimethylacetamide", "Nitrogen holds onto the carbonyl hardest, which makes amides the lowest neutral rung.")],
         [three[top]], "anh", "Anhydride sits above ester and ester above amide, because the better the leaving group, the higher the rung.",
         prov("ladder rank looked up by SMARTS class", CH_DER, LADDER_CONV),
         lead(S["acetyl_cl"], "acetyl chloride", "the ladder"), concepts=LAD, convention=LADDER_CONV)

    three = {"amd": S["acetamide"], "est": S["etoac"], "cl": S["phcocl"]}
    low = min(three, key=lambda k: rank(three[k]))
    pick(node, "u8-lad-bottom", "Now the other end of the ladder. Spot the derivative that reacts last.",
         [o("amd", three["amd"], "acetamide", "This is an amide. Nitrogen is the worst leaving group of the three, so it reacts last."),
          o("est", three["est"], "ethyl acetate", "An ester sits above an amide. Hydroxide in water hydrolyses an ester, while an amide needs long heating."),
          o("cl", three["cl"], "benzoyl chloride", "An acyl chloride is the top rung, even with a benzene ring on it.")],
         [three[low]], "amd", "Amides sit lowest of the neutral derivatives. Nitrogen is the worst leaving group among them, which is why they react last.",
         prov("ladder rank looked up by SMARTS class", CH_DER, LADDER_CONV),
         lead(S["acetamide"], "acetamide", "the bottom of the ladder"), concepts=LAD, convention=LADDER_CONV)

    moves = {"down": (S["acetyl_cl"], S["etoac"]), "up": (S["etoac"], S["acetyl_cl"]), "amide": (S["acetamide"], S["etoac"])}
    ask(node, "u8-lad-down", "Only one of these conversions runs downhill with no activating reagent.",
        [("down", "Acetyl chloride to ethyl acetate", "Acyl chloride to ester is a step down the ladder, so ethanol alone does it."),
         ("up", "Ethyl acetate to acetyl chloride", "That climbs two rungs. Chloride is a worse nucleophile than the ethoxide it would push out."),
         ("amide", "Acetamide to ethyl acetate", "That climbs one rung. An amide will not trade its nitrogen for an alcohol on its own.")],
        {k: rank(a) > rank(b) for k, (a, b) in moves.items()}, True, "down",
        "Downhill is free from an acyl chloride, anhydride or ester. A free acid is the exception, because an amine or base takes its proton first. The acid needs activation (SOCl₂ or DCC) even to go down.",
        prov("ladder ranks of start and end compared", CH_DER, LADDER_CONV),
        lead(S["acetyl_cl"], "acetyl chloride", "three conversions"), concepts=LAD, convention=LADDER_CONV)

    opts = {"est": S["meoac"], "anh": S["ac2o"], "acid": S["acoh"]}
    pick(node, "u8-lad-ester", "Now find the ester among these three.",
         [o("est", opts["est"], "methyl acetate", "The C=O carbon carries O-CH₃. That CH₃ is a plain carbon rather than a second C=O, so this is an ester."),
          o("anh", opts["anh"], "acetic anhydride", "Its single-bonded O leads to a second C=O, which makes it an anhydride. An ester's O leads to a plain carbon."),
          o("acid", opts["acid"], "acetic acid", "The O on the C=O carbon carries an H where an ester would carry carbon, which makes this the acid.")],
         [s for s in opts.values() if acyl_class(s) == "ester"], "est",
         "An ester is C(=O)-O-C where the last carbon is not a carbonyl, since a second C=O there would make it an anhydride.",
         prov("SMARTS class of each option", CH_DER), lead(S["etoac"], "ethyl acetate", "three acyl groups"),
         concepts=NAS)

    opts = {"amd": S["dma"], "amine": "CC(=O)CN", "nitrile": "CC#N"}
    pick(node, "u8-lad-amide", "One of these three is an amide. The other two only look close.",
         [o("amd", opts["amd"], "N,N-dimethylacetamide", "N bonds straight to the C=O carbon. That makes it an amide, even with two methyls on N."),
          o("amine", opts["amine"], "1-aminopropan-2-one", "Here N sits one carbon away from the C=O, which makes this a ketone with an amine. An amide has N on the C=O carbon itself."),
          o("nitrile", opts["nitrile"], "acetonitrile", "C≡N with no C=O is a nitrile. It hydrolyses to an amide, but it is not one.")],
         [s for s in opts.values() if acyl_class(s) == "amide"], "amd",
         "An amide's nitrogen is on the C=O carbon itself. That is the only thing to check, because groups on N, such as two methyls, do not change the class.",
         prov("SMARTS class of each option", CH_DER), lead(S["acetamide"], "acetamide", "nitrogen and carbonyls"),
         concepts=NAS)

    rows = [("cl", "CH₃COCl", S["acetyl_cl"]), ("anh", "(CH₃CO)₂O", S["ac2o"]), ("est", "CH₃COOCH₃", S["meoac"]),
            ("amd", "CH₃CONH₂", S["acetamide"])]
    whys = {"acyl chloride": "Cl on the acyl carbon puts it on the top rung.",
            "anhydride": "Two acyl groups sharing one O make an anhydride.",
            "ester": "O-CH₃ on the acyl carbon makes it an ester.",
            "amide": "NH₂ on the acyl carbon puts it on the lowest neutral rung."}
    pairs = [(pid, left, acyl_class(smi).capitalize(), whys[acyl_class(smi)], acyl_class(smi).capitalize()) for pid, left, smi in rows]
    match(node, "u8-lad-match", "Match each formula to its derivative class.",
          "Read the group on the C=O carbon.", pairs,
          "The atom bonded to the acyl carbon names the class, so read that first. Cl means an acyl chloride, O-C(=O) an anhydride, O-R an ester and N an amide.",
          prov("SMARTS class of each formula's structure", CH_DER), LAD)


# ---------------------------------------------------------------------------
# u8-tetrahedral
# ---------------------------------------------------------------------------

def node_tetrahedral() -> None:
    node = "u8-tetrahedral"
    s = S["acetyl_cl"]
    ti = tet(s, "[*]OC")
    hyb = [str(a.GetHybridization()).lower() for a in mol(ti).GetAtoms() if a.GetSymbol() == "C" and a.GetDegree() == 4][0]
    ask(node, "u8-tet-meet", "Methoxide adds to the C=O of acetyl chloride. Say what shape that carbon has now.",
        [("sp3", "Tetrahedral, sp³", "The carbon now has four partners on single bonds (O⁻, OCH₃, Cl, CH₃). Four single bonds make it tetrahedral, which is where the intermediate gets its name."),
         ("sp2", "Flat, sp²", "Flat was the C=O before attack. Once the pi bond breaks the carbon has four groups."),
         ("sp", "Linear, sp", "Linear needs two pi bonds on the carbon. This one has none left.")],
        {"sp3": "sp3", "sp2": "sp2", "sp": "sp"}, hyb, "sp3",
        "Addition makes a tetrahedral carbon. The pi bond opens, which leaves the carbon holding four single bonds. Elimination then makes it flat again.",
        prov("Rule T, RDKit hybridisation of the acyl carbon", CH_DER),
        lead(s, "acetyl chloride", "acetyl chloride + CH₃O⁻"), level=0, concepts=NAS)

    pick(node, "u8-tet-int", "Acetyl chloride and CH₃O⁻ form a tetrahedral intermediate.",
         [o("ti", ti, "1-chloro-1-methoxyethan-1-olate", "Methoxide bonds to the acyl carbon while the pi electrons move onto oxygen. Cl has not left yet.", "C(O⁻)(Cl)(OCH₃)CH₃"),
          o("est", S["meoac"], "methyl acetate", "That is what you get after the intermediate collapses and Cl leaves. The question asks for the moment before.", "Methyl acetate"),
          o("two", "CC(Cl)(OC)OC", "1-chloro-1,1-dimethoxyethane", "Only one methoxide adds. The oxygen keeps its negative charge rather than picking up a second methyl group.", "C(Cl)(OCH₃)₂CH₃")],
         [ti], "ti", "The intermediate keeps every group the carbon had, plus the nucleophile, with O⁻ in place of C=O. Nothing has left yet, which is why Cl is still attached.",
         prov("Rule T", CH_DER), lead(s, "acetyl chloride", "acetyl chloride + CH₃O⁻"), concepts=NAS)

    exits = {"cl": acyl_sub(s, "[*]OC")[0], "ome": s}
    best = min(exits, key=lambda k: rank(exits[k]))
    ask(node, "u8-tet-leave", "That intermediate collapses, and one group leaves. Work out which.",
        [("cl", "Chloride", "Losing Cl⁻ gives methyl acetate, a lower rung. The C=O reforms in the downhill direction."),
         ("ome", "Methoxide", "Losing methoxide gives acetyl chloride back, a higher rung, so that route runs uphill."),
         ("me", "The methyl group", "A C-C bond does not break here, because CH₃⁻ is a hopeless leaving group.")],
        {"cl": best == "cl", "ome": best == "ome", "me": None}, True, "cl",
        "The group that leaves is the one that takes the molecule down the ladder. Losing Cl⁻ gives an ester, a lower rung, so chloride goes and methoxide stays.",
        prov("Rule S both ways; ladder ranks of the two exits compared", CH_DER, LADDER_CONV),
        structure(ti, "1-chloro-1-methoxyethan-1-olate", "tetrahedral intermediate"), concepts=LAD, convention=LADDER_CONV)

    main, rest = acyl_sub(s, "[*]OC")
    pick(node, "u8-tet-product", "The intermediate has collapsed. Find the compound now in the flask.",
         [o("est", main, "methyl acetate", "As the C=O reforms it pushes out chloride. The methoxy group stays put."),
          o("acid", S["acoh"], "acetic acid", "That would need water as the nucleophile. Here the nucleophile was methoxide."),
          o("ether", "COC(C)Cl", "1-chloro-1-methoxyethane", "The C=O does not stay single, since acyl substitution ends with the carbonyl back.")],
         [main], "est", "Add, then eliminate. Chloride is the better leaving group of the two, so the reforming C=O pushes it out. Overall OCH₃ takes the place of Cl and the C=O survives.",
         prov("Rule S", CH_DER), lead(s, "acetyl chloride", "acetyl chloride + CH₃O⁻"), concepts=NAS)

    keeps = has(main, "[CX3]=[OX1]") and not has(main, "Cl")
    ask(node, "u8-tet-net", "Sum up what acyl substitution does to an acyl compound overall.",
        [("swap", "Swaps the group on C=O, keeps the C=O", "Add, then eliminate. The leaving group goes while the nucleophile stays, with the carbonyl back at the end."),
         ("add", "Adds across C=O, like a ketone", "A ketone stops at addition because neither of its groups, C or H, can leave. An acyl compound carries one that can."),
         ("lose", "Removes the C=O oxygen", "The carbonyl oxygen is never lost here. It becomes O⁻ for a moment, then returns as C=O.")],
        {"swap": True, "add": False, "lose": None}, keeps, "swap",
        "The net change is a substitution, because the C=O survives and the group on it changes.",
        prov("Rule S product checked for C=O kept and Cl gone", CH_DER),
        lead(S["meoac"], "methyl acetate", "after the swap"), concepts=NAS)

    ti2 = tet(S["meoac"], "[*]O")
    pick(node, "u8-tet-hydroxide", "Hydroxide adds to methyl acetate. Find the intermediate.",
         [o("ti", ti2, "1-hydroxy-1-methoxyethan-1-olate", "OH is now on the acyl carbon with O⁻ beside it. OCH₃ has not left yet.", "C(O⁻)(OH)(OCH₃)CH₃"),
          o("acid", S["acoh"], "acetic acid", "That is the product after methoxide leaves. The intermediate comes one step earlier.", "Acetic acid"),
          o("two", "COC(C)([O-])OC", "1,1-dimethoxyethan-1-olate", "The nucleophile was hydroxide, so the new group is OH. No second OCH₃ can appear.", "C(O⁻)(OCH₃)₂CH₃")],
         [ti2], "ti", "The pattern is the same every time. The nucleophile is on, O⁻ has formed and the leaving group is still attached, since it only leaves in the next step.",
         prov("Rule T", CH_DER), lead(S["meoac"], "methyl acetate", "methyl acetate + HO⁻"), concepts=NAS)


# ---------------------------------------------------------------------------
# u8-to-acylcl
# ---------------------------------------------------------------------------

SOCL2 = "O=S(Cl)Cl"
OXALYL = "O=C(Cl)C(=O)Cl"


def node_to_acylcl() -> None:
    node = "u8-to-acylcl"
    s = S["buacid"]
    main, _ = acyl_sub(s, "[*]Cl", ACID)
    pick(node, "u8-acl-meet", "Butanoic acid reacts with SOCl₂.",
         [o("cl", main, "butanoyl chloride", "Cl takes the place of the OH on the C=O carbon. The C=O stays."),
          o("alkyl", "CCCCCl", "1-chlorobutane", "That has lost the C=O. SOCl₂ does this to an alcohol, but an acid keeps its carbonyl."),
          o("alpha", "CCC(Cl)C(=O)O", "2-chlorobutanoic acid", "Cl goes where the OH was, on the acyl carbon. The next carbon along never reacts.")],
         [main], "cl", "SOCl₂ turns RCOOH into RCOCl. It trades OH, a poor leaving group, for Cl, which lifts the acid to the top rung of the ladder.",
         prov("Rule S, OH swapped for Cl", CH_DER), lead(s, "butanoic acid", "butanoic acid + SOCl₂"), level=0, concepts=NAS)

    cands = {"so2": "O=S=O.Cl", "h2o": "O.O=S", "so3": "O=S(=O)=O.[HH]"}
    ask(node, "u8-acl-byproducts", "RCOOH reacts with SOCl₂. Besides RCOCl, two byproducts form.",
        [("so2", "SO₂ and HCl", "Count the atoms. S and one O leave as SO₂. The second Cl takes the acid's H with it as HCl, so both byproducts are gases."),
         ("h2o", "Water and SO", "That leaves a chlorine unaccounted for, so the atoms do not balance."),
         ("so3", "SO₃ and H₂", "SOCl₂ has only one O. SO₃ would need oxygen that is not in the flask.")],
        {k: k for k in cands}, byproduct([s, SOCL2], [main], cands), "so2",
        "SOCl₂ ends up as SO₂ plus HCl. Both are gases that escape the flask, which drives the reaction forward.",
        prov("RDKit atom balance over three candidates", CH_DER),
        lead(s, "butanoic acid", "RCOOH + SOCl₂"), concepts=NAS)

    cands = {"three": "[C-]#[O+].O=C=O.Cl", "two": "O=C=O.O=C=O.Cl", "cl2": "O=CC=O.ClCl"}
    ask(node, "u8-acl-oxalyl", "Oxalyl chloride does the same job on RCOOH but leaves different byproducts.",
        [("three", "CO + CO₂ + HCl", "Oxalyl chloride falls apart into two carbon gases plus HCl. The atoms balance exactly."),
         ("two", "Two CO₂ and HCl", "That needs one more oxygen than the flask has."),
         ("cl2", "Ethanedial and Cl₂", "No step here makes an aldehyde. Those atoms do not balance either.")],
        {k: k for k in cands}, byproduct([s, OXALYL], [main], cands), "three",
        "Oxalyl chloride does the same job as SOCl₂. It also leaves only gases, which escape as the acyl chloride forms.",
        prov("RDKit atom balance over three candidates", CH_DER),
        lead(OXALYL, "oxalyl chloride", "RCOOH + (COCl)₂"), concepts=NAS)

    moves = {"acid": (s, main), "ester": (S["acetyl_cl"], S["etoac"]), "sapon": (S["etoac"], S["acetate"])}
    ask(node, "u8-acl-uphill", "Find the change that needs an activating reagent such as SOCl₂.",
        [("acid", "Acid to acyl chloride", "That climbs from the acid rung to the top rung. It needs a reagent that turns OH into a better leaving group."),
         ("ester", "Acyl chloride to ester", "That runs downhill, so an alcohol does it alone."),
         ("sapon", "Ester to carboxylate (NaOH)", "That runs downhill to the bottom rung. Hydroxide manages it with no help.")],
        {k: rank(b) > rank(a) for k, (a, b) in moves.items()}, True, "acid",
        "Uphill moves on the ladder need activation, because OH has to become a better leaving group first. Downhill is free from an acyl chloride, anhydride or ester, but a free acid needs activation even to go down.",
        prov("ladder ranks of start and end compared", CH_DER, LADDER_CONV),
        lead(s, "butanoic acid", "three conversions"), concepts=LAD, convention=LADDER_CONV)

    di = "OC(=O)CCCCC(=O)O"
    got = acyl_sub_all(di, "[*]Cl", ACID)
    pick(node, "u8-acl-diacid", "Hexanedioic acid goes into excess SOCl₂.",
         [o("both", "O=C(Cl)CCCCC(=O)Cl", "hexanedioyl dichloride", "Excess SOCl₂ converts both acids, so each OH becomes Cl."),
          o("one", "O=C(O)CCCCC(=O)Cl", "6-chloro-6-oxohexanoic acid", "With excess reagent there is no reason one acid survives."),
          o("ring", "O=C1CCCCC(=O)O1", "oxepane-2,7-dione", "Closing a seven-membered anhydride is not what SOCl₂ does. It makes acyl chlorides.")],
         got, "both", "With SOCl₂ in excess every CO₂H gets converted, since each acid group reacts as if the other were not there. Both OH groups become Cl.",
         prov("Rule S on every acid site", CH_DER), lead(di, "hexanedioic acid", "diacid + excess SOCl₂"), concepts=NAS)

    pc, _ = acyl_sub(S["phcooh"], "[*]Cl", ACID)
    pe, _ = acyl_sub(pc, "[*]OCC")
    pick(node, "u8-acl-next", "Treat benzoic acid with SOCl₂, then with ethanol.",
         [o("est", pe, "ethyl benzoate", "SOCl₂ climbs to benzoyl chloride, then ethanol takes it one step down to the ester."),
          o("acid", S["phcooh"], "benzoic acid", "Ethanol attacks the acyl chloride. With no water present, the acid has no way back."),
          o("ring", "CCOC(=O)c1ccc(Cl)cc1", "ethyl 4-chlorobenzoate", "Cl sits on the acyl carbon only until ethanol pushes it off. It never reaches the ring.")],
         [pe], "est", "Climb once with SOCl₂, then walk down to whatever derivative you need. From the acyl chloride every step is downhill, so the alcohol alone makes the ester.",
         prov("Rule S twice", CH_DER), lead(S["phcooh"], "benzoic acid", "1. SOCl₂  2. ethanol"), level=2, concepts=NAS)


# ---------------------------------------------------------------------------
# u8-to-anhydride
# ---------------------------------------------------------------------------

def node_to_anhydride() -> None:
    node = "u8-to-anhydride"
    main, _ = acyl_sub(S["acetyl_cl"], "[*]OC(C)=O")
    pick(node, "u8-anm-meet", "Add acetyl chloride to sodium acetate.",
         [o("anh", main, "acetic anhydride", "Acetate's oxygen attacks the acyl carbon, pushing chloride out. Two acetyls now share one O."),
          o("acid", S["acoh"], "acetic acid", "That needs water as the nucleophile, but here the nucleophile is acetate."),
          o("dione", "CC(=O)C(C)=O", "butane-2,3-dione", "Acetate attacks through oxygen, so no C-C bond forms.")],
         [main], "anh", "A carboxylate plus an acyl chloride gives an anhydride. The carboxylate oxygen attacks the acyl carbon and chloride leaves, which puts two acyl groups on one O.",
         prov("Rule S with acetate oxygen as the nucleophile", CH_DER), lead(S["acetyl_cl"], "acetyl chloride", "acetyl chloride + CH₃COO⁻"),
         level=0, concepts=NAS)

    mixed, _ = acyl_sub(S["phcocl"], "[*]OC(C)=O")
    pick(node, "u8-anm-mixed", "Benzoyl chloride reacts with sodium acetate to make an anhydride.",
         [o("mix", mixed, "acetic benzoic anhydride", "Acetate replaces chloride on the benzoyl carbon. With an acetyl on one side of the oxygen and a benzoyl on the other, this is a mixed anhydride."),
          o("ac2o", S["ac2o"], "acetic anhydride", "That has two acetyls. The benzoyl group cannot vanish from the product."),
          o("bz2o", "O=C(OC(=O)c1ccccc1)c1ccccc1", "benzoic anhydride", "That has two benzoyls. Only one benzoyl was in the flask per acetate.")],
         [mixed], "mix", "Two different acyl groups give a mixed anhydride. Acetate replaces chloride on the benzoyl carbon, so one acetyl and one benzoyl share the oxygen.",
         prov("Rule S", CH_DER), lead(S["phcocl"], "benzoyl chloride", "benzoyl chloride + CH₃COO⁻"), concepts=NAS)

    sa, _ = intramolecular(S["succinic"], ACID, "[OX2H1]C=O")
    pick(node, "u8-anm-succinic", "Heat butanedioic acid.",
         [o("anh", sa, "oxolane-2,5-dione", "One acid's OH attacks the other acid's carbon as water leaves. The two acyl groups close a ring through one O."),
          o("lac", S["gbl"], "oxolan-2-one", "That has lost a carbonyl, but heating a diacid keeps both C=O groups."),
          o("ene", "OC(=O)C=CC(=O)O", "but-2-enedioic acid", "Losing H₂ to make a C=C is not what heat does here. Water is what leaves.")],
         [sa], "anh", "A 1,4-diacid closes to a five-membered cyclic anhydride on heating. Four carbons put one acid's OH within reach of the other acid's carbon, so the ring can close as water leaves.",
         prov("Rule S inside one molecule", CH_DER), lead(S["succinic"], "butanedioic acid", "butanedioic acid, heat"), concepts=NAS)

    glut = "OC(=O)CCCC(=O)O"
    ga, _ = intramolecular(glut, ACID, "[OX2H1]C=O")
    size = ring_size_new(glut, ga)
    ask(node, "u8-anm-ring", "Pentanedioic acid closes to its anhydride. Count the atoms in the ring.",
        [("six", "Six-membered", "Count round the ring. Two C=O carbons, the three CH₂ between them, then the shared O. Five carbons plus one O make six."),
         ("five", "Five-membered", "Butanedioic acid gives a five-membered ring. This chain has one more CH₂."),
         ("seven", "Seven-membered", "The carbonyl oxygens sit outside the ring, so only one O is in it.")],
        {"six": 6, "five": 5, "seven": 7}, size, "six",
        "Count the two carbonyl carbons, every atom between them, and the one bridging O, since all of them are ring atoms. Five carbons and one O make six.",
        prov("Rule S inside one molecule; RDKit ring perception", CH_DER), lead(glut, "pentanedioic acid", "pentanedioic acid, heat"),
        concepts=NAS)

    phth = "OC(=O)c1ccccc1C(=O)O"
    pa, _ = intramolecular(phth, ACID, "[OX2H1]C=O")
    pick(node, "u8-anm-phthalic", "Heat benzene-1,2-dicarboxylic acid.",
         [o("anh", pa, "2-benzofuran-1,3-dione", "The two neighbouring CO₂H groups lose a water between them, closing a five-membered anhydride on the ring."),
          o("benz", S["phcooh"], "benzoic acid", "That has lost a whole CO₂. Neither CO₂H has another C=O carbon bonded to its alpha carbon, so it does not decarboxylate."),
          o("lact", "O=C1OCc2ccccc21", "2-benzofuran-1(3H)-one", "That ring has only one C=O, but both carbonyls survive the dehydration.")],
         [pa], "anh", "Two acids on neighbouring ring carbons close to a cyclic anhydride. They sit near enough to lose one water between them, which closes a five-membered ring.",
         prov("Rule S inside one molecule", CH_DER), lead(phth, "benzene-1,2-dicarboxylic acid", "the diacid, heat"), concepts=NAS)

    cands = {"h2o": "O", "co2": "O=C=O", "h2": "[HH]"}
    ask(node, "u8-anm-water", "Butanedioic acid closes to its anhydride, and a small molecule comes off.",
        [("h2o", "Water", "One OH and one H come off as H₂O. The atoms balance."),
         ("co2", "Carbon dioxide", "Both carbonyl carbons stay in the anhydride, so no carbon leaves."),
         ("h2", "Hydrogen gas", "The oxygen of one OH has to go somewhere. H₂ leaves it behind.")],
        {k: k for k in cands}, byproduct([S["succinic"]], [sa], cands), "h2o",
        "Anhydride means 'without water', and the name fits, since the ring closes by losing one H₂O. One acid gives up the OH, the other the H.",
        prov("RDKit atom balance over three candidates", CH_DER), lead(S["succinic"], "butanedioic acid", "the diacid, heat"),
        concepts=NAS,
        tiles={"h2o": oc.small("water"), "co2": oc.small("co2"), "h2": oc.small("h2")})


# ---------------------------------------------------------------------------
# u8-fischer
# ---------------------------------------------------------------------------

def node_fischer() -> None:
    node = "u8-fischer"
    main, _ = fischer(S["acoh"], "CCO")
    pick(node, "u8-fis-meet", "Acetic acid and ethanol react with H₂SO₄ as catalyst to give an ester.",
         [o("est", main, "ethyl acetate", "Ethanol's oxygen bonds to the acyl carbon. The acid's OH leaves as water."),
          o("ether", "CCOCC", "ethoxyethane", "Two ethanols can make an ether, but the question is the ester from the acid."),
          o("anh", S["ac2o"], "acetic anhydride", "That joins two acids, but the acid's partner here is the alcohol.")],
         [main], "est", "In a Fischer esterification an acid and an alcohol, with an acid catalyst, give an ester and water. The alcohol's oxygen bonds to the acyl carbon, so the oxygen that leaves, as water, is the acid's OH.",
         prov("Rule S, acid OH swapped for the alcohol O", CH_DER), lead(S["acoh"], "acetic acid", "acetic acid + ethanol, H⁺"),
         level=0, concepts=NAS)

    cands = {"h2o": "O", "h2": "[HH]", "ene": "C=C"}
    ask(node, "u8-fis-water", "A Fischer esterification gives a second product besides the ester. Pick it.",
        [("h2o", "Water", "The acid's OH leaves with the alcohol's H as H₂O. The atoms balance."),
         ("h2", "Hydrogen gas", "That leaves an oxygen over. The acid's OH has to go somewhere."),
         ("ene", "Ethene", "Ethanol's carbons all end up in the ester, so none are lost.")],
        {k: k for k in cands}, byproduct([S["acoh"], "CCO"], [main], cands), "h2o",
        "Water is the second product because the acid loses its OH and the alcohol loses the H from its O-H. Those two pieces make one H₂O.",
        prov("RDKit atom balance over three candidates", CH_DER), lead(S["acoh"], "acetic acid", "acetic acid + ethanol, H⁺"),
        concepts=NAS,
        tiles={"h2o": oc.small("water"), "h2": oc.small("h2"), "ene": named("C=C", "ethene")})

    target = canon("CCC(=O)OC")
    pairs = {"right": ("CCC(=O)O", "CO"), "swap": (S["acoh"], "CCO"), "form": ("O=CO", "CCCO")}
    ask(node, "u8-fis-retro", "You want methyl propanoate. Work out the acid and alcohol to start from.",
        [("right", "Propanoic acid + methanol", "The C=O side, all three carbons of it, comes from the acid. The O-CH₃ side comes from methanol."),
         ("swap", "Acetic acid + ethanol", "That gives ethyl acetate, an isomer with the same formula. The acyl side has only two carbons."),
         ("form", "Methanoic acid + propan-1-ol", "That gives propyl methanoate, another isomer. The carbons are on the wrong side of the ester O.")],
        {k: fischer(a, b)[0] == target for k, (a, b) in pairs.items()}, True, "right",
        "Split an ester at the single bond between the acyl carbon and O, because that is the bond the reaction made. The acyl half was the acid and the O-alkyl half was the alcohol.",
        prov("Rule S run on each pair and compared with the target", CH_DER), lead(target, "methyl propanoate", "the target ester"),
        level=2, concepts=NAS,
        tiles={"right": oc.together(named(pairs["right"][0], "propanoic acid"), named(pairs["right"][1], "methanol")),
               "swap": oc.together(named(pairs["swap"][0], "acetic acid"), named(pairs["swap"][1], "ethanol")),
               "form": oc.together(named(pairs["form"][0], "methanoic acid"), named(pairs["form"][1], "propan-1-ol"))})

    ha = "OCCCC(=O)O"
    lac, _ = intramolecular(ha, ACID, "[OX2H1][CX4]")
    pick(node, "u8-fis-lactone", "4-Hydroxybutanoic acid carries an OH and a CO₂H. Add an acid catalyst.",
         [o("lac", lac, "oxolan-2-one", "The molecule's own OH attacks its acyl carbon. Out goes water, leaving a five-membered ring ester called a lactone."),
          o("thf", "C1CCOC1", "oxolane", "That has lost the C=O. Fischer keeps the carbonyl, losing only the acid's OH."),
          o("ene", "C=CCC(=O)O", "but-3-enoic acid", "That is dehydration of the alcohol. With an acid in the same molecule, the ester closes instead.")],
         [lac], "lac", "An intramolecular Fischer esterification gives a lactone, since the molecule's own OH attacks its acyl carbon and the ester closes as a ring.",
         prov("Rule S inside one molecule", CH_DER), lead(ha, "4-hydroxybutanoic acid", "hydroxy acid, H⁺"), concepts=NAS)

    size = ring_size_new(ha, lac)
    ask(node, "u8-fis-ring", "Count the atoms in that lactone's ring.",
        [("five", "Five-membered", "Four carbons plus the ring O make the ring. The C=O oxygen sits outside it."),
         ("four", "Four-membered", "Count the ring O as well as the four carbons."),
         ("six", "Six-membered", "Six would need one more CH₂, as in 5-hydroxypentanoic acid.")],
        {"five": 5, "four": 4, "six": 6}, size, "five",
        "Ring size counts the carbons from C1 to the OH carbon, plus the ring oxygen. The C=O oxygen hangs off the ring rather than sitting in it, so it does not count.",
        prov("RDKit ring perception on the Rule S product", CH_DER), structure(lac, "oxolan-2-one", "the lactone"), concepts=NAS)

    # CONVENTION: Le Chatelier. Removing a product or adding a reactant lowers Q below K, so the forward reaction runs.
    left, right = [S["acoh"], "CCO"], [S["etoac"], "O"]
    forward = {"dry": shift("remove", "O", left, right), "wet": shift("add", "O", left, right),
               "ester": shift("add", S["etoac"], left, right)}
    ask(node, "u8-fis-drive", "One of these changes pushes a Fischer esterification toward more ester.",
        [("dry", "Remove the water as it forms", "Water is a product. Taking it out keeps the equilibrium shifting toward ester."),
         ("wet", "Add more water", "Water is a product. Adding it pushes the equilibrium back toward the starting materials."),
         ("ester", "Add some ester at the start", "The ester is a product too, so adding it shifts the equilibrium backward.")],
        forward, "forward", "dry",
        "Fischer is an equilibrium. Take a product away and it shifts to make more, so removing water as it forms, or using excess alcohol, pulls it toward the ester.",
        prov("Le Chatelier on the balanced equation", CH_DER, "Le Chatelier's principle on the Fischer equilibrium"),
        lead(S["etoac"], "ethyl acetate", "acid + alcohol ⇌ ester + water"), concepts=NAS,
        convention="Le Chatelier's principle on the Fischer equilibrium")

    mb, _ = fischer(S["phcooh"], "CO")
    pick(node, "u8-fis-benzoate", "Benzoic acid and methanol react with H₂SO₄.",
         [o("mb", mb, "methyl benzoate", "The benzoyl carbon keeps its C=O and gains O-CH₃."),
          o("pa", "CC(=O)Oc1ccccc1", "phenyl acetate", "The formula is the same but the ester is the wrong way round, with the ring on the O and acetyl as the acyl part."),
          o("anis", "COc1ccccc1", "methoxybenzene", "That has lost the carbonyl carbon entirely.")],
         [mb], "mb", "The acid supplies the C=O half of the ester, since its OH is the group that leaves. Methanol supplies the O-CH₃ half, so benzoic acid keeps its C=O and gains O-CH₃.",
         prov("Rule S", CH_DER), lead(S["phcooh"], "benzoic acid", "benzoic acid + methanol, H⁺"), concepts=NAS)


# ---------------------------------------------------------------------------
# u8-acylcl-all
# ---------------------------------------------------------------------------

def node_acylcl_all() -> None:
    node = "u8-acylcl-all"
    s = S["acetyl_cl"]
    acid, _ = acyl_sub(s, "[*]O")
    pick(node, "u8-all-meet", "Drop acetyl chloride into water.",
         [o("acid", acid, "acetic acid", "Water swaps in for chloride while the C=O stays. That takes the acyl chloride down two rungs to the acid."),
          o("ald", "CC=O", "acetaldehyde", "An aldehyde needs a hydride. Water can only bring OH."),
          o("anh", S["ac2o"], "acetic anhydride", "An anhydride needs acetate as the nucleophile. Here the nucleophile is water.")],
         [acid], "acid", "Water turns an acyl chloride into the acid. Chloride is the best leaving group on the ladder, so plain water is enough to push it out while the C=O stays.",
         prov("Rule S", CH_DER), lead(s, "acetyl chloride", "acetyl chloride + H₂O"), level=0, concepts=NAS)

    est, _ = acyl_sub(s, "[*]OCC")
    pick(node, "u8-all-ester", "Add ethanol to acetyl chloride.",
         [o("est", est, "ethyl acetate", "Ethanol's O bonds to the acyl carbon, which pushes chloride off."),
          o("ket", "CCC(C)=O", "butan-2-one", "Ethanol attacks through its O, so no C-C bond forms."),
          o("chl", "CCCl", "chloroethane", "Chloride does not end up on the ethyl group. It leaves as HCl.")],
         [est], "est", "An acyl chloride plus an alcohol gives an ester. An ester sits lower on the ladder than an acyl chloride, so the alcohol needs no help to swap in for chloride.",
         prov("Rule S", CH_DER), lead(s, "acetyl chloride", "acetyl chloride + ethanol"), concepts=NAS)

    amd, rest = acyl_sub(s, "[*]N")
    pick(node, "u8-all-amide", "Acetyl chloride reacts with ammonia.",
         [o("amd", amd, "acetamide", "NH₃ takes chloride's place on the acyl carbon, losing one N-H on the way. That gives an amide."),
          o("amine", "CCN", "ethanamine", "The C=O stays, because reducing to an amine would take LiAlH₄."),
          o("imide", "CC(=O)NC(C)=O", "N-acetylacetamide", "One NH₃ takes one acetyl group. The amide N is far too weak a nucleophile to be acylated again here.")],
         [amd], "amd", "An acyl chloride plus ammonia gives a primary amide. NH₃ gives up only one of its three H when it bonds to the acyl carbon, so two H stay on the N.",
         prov("Rule S", CH_DER), lead(s, "acetyl chloride", "acetyl chloride + NH₃"), concepts=NAS)

    dm, _ = acyl_sub(S["phcocl"], nu_of("CNC", "[NX3;H1]"))
    pick(node, "u8-all-dimethyl", "Benzoyl chloride and dimethylamine make an amide. Look at what stays on the N.",
         [o("dm", dm, "N,N-dimethylbenzamide", "The amine's N bonds to the acyl carbon with both methyls still on it, which gives a tertiary amide."),
          o("nm", "CNC(=O)c1ccccc1", "N-methylbenzamide", "Both methyls stay on N, since nothing here removes one."),
          o("ring", "CN(C)c1ccccc1", "N,N-dimethylaniline", "N bonds to the acyl carbon, not the ring, so the C=O carbon is still there in the product.")],
         [dm], "dm", "A secondary amine gives an N,N-disubstituted amide, since the N keeps both of its carbon groups when it bonds to the acyl carbon.",
         prov("Rule S", CH_DER), lead(S["phcocl"], "benzoyl chloride", "benzoyl chloride + (CH₃)₂NH"), concepts=NAS)

    hcl = byproduct([s, "N"], [amd], {"hcl": "Cl", "cl2": "ClCl", "h2": "[HH]"})
    ask(node, "u8-all-two", "Making acetamide from acetyl chloride takes two NH₃. Find the reason.",
        [("hcl", "HCl forms and ties up the second NH₃", "Each substitution releases HCl. A second NH₃ takes that proton as NH₄⁺ so the first is not used up."),
         ("cl2", "Cl₂ forms and needs trapping", "The atoms left over add up to HCl. No Cl₂ forms."),
         ("h2", "Both NH₃ bond to the acyl carbon", "The C=O comes back after one substitution, so only one N ends on the carbon.")],
        {"hcl": "hcl", "cl2": "cl2", "h2": None}, hcl, "hcl",
        "Amines are bases, so a second equivalent (or pyridine) mops up the HCl.",
        prov("RDKit atom balance names HCl; ammonia as the base", CH_DER, "a second equivalent of amine neutralises the HCl"),
        lead(s, "acetyl chloride", "acetyl chloride + 2 NH₃"), level=2, concepts=NAS,
        convention="a second equivalent of amine neutralises the HCl")

    rows = [("w", "H₂O", "[*]O"), ("a", "CH₃OH", "[*]OC"), ("n", "CH₃NH₂", "[*]NC"), ("c", "CH₃COO⁻", "[*]OC(C)=O")]
    whys = {"carboxylic acid": "Water's O ends on the acyl carbon as OH, which makes the acid.", "ester": "The alcohol's O bonds to the acyl carbon with its CH₃ still attached, which makes an ester.",
            "amide": "The amine's N bonds to the acyl carbon. N on a C=O is an amide.", "anhydride": "The carboxylate brings a second acyl group on its O. Two acyls on one O make an anhydride."}
    pairs = []
    for pid, left, nu in rows:
        k = acyl_class(acyl_sub(s, nu)[0])
        pairs.append((pid, left, k.capitalize(), whys[k], k.capitalize()))
    match(node, "u8-all-match", "Match each partner to what acetyl chloride makes with it.",
          "Every one is downhill from the top rung.", pairs,
          "Acyl chlorides sit on the top rung, so they make every lower derivative. The partner decides which one, whether acid, ester, amide or anhydride.",
          prov("Rule S on each pair; product class read by SMARTS", CH_DER), NAS)


# ---------------------------------------------------------------------------
# u8-anhydride
# ---------------------------------------------------------------------------

def node_anhydride() -> None:
    node = "u8-anhydride"
    s = S["ac2o"]
    est, rest = acyl_sub(s, "[*]OC")
    pick(node, "u8-anh-meet", "Stir acetic anhydride with methanol.",
         [o("est", est, "methyl acetate", "Methanol attacks one acyl carbon. The other half leaves as acetic acid."),
          o("di", "COC(C)(C)OC", "2,2-dimethoxypropane", "The C=O reforms after the leaving group goes, so no second methanol adds."),
          o("acid", S["acoh"], "acetic acid", "Acetic acid is the leaving group here. The ester is the other product.")],
         [est], "est", "Anhydrides acylate alcohols the way acyl chlorides do, only a little slower, since they sit one rung lower. The alcohol attacks one acyl carbon and the other half leaves as the carboxylic acid.",
         prov("Rule S", CH_DER), lead(s, "acetic anhydride", "acetic anhydride + methanol"), level=0, concepts=NAS)

    pick(node, "u8-anh-waste", "Only one acetyl of the anhydride ends up in methyl acetate. Track the other one.",
         [o("acid", rest[0], "acetic acid", "The leaving group is acetate, which picks up methanol's H. One acetyl is spent as acetic acid."),
          o("meoh", "CO", "methanol", "Methanol was the nucleophile, so its O ends up in the ester."),
          o("ald", "CC=O", "acetaldehyde", "No hydride is present, so the leaving half stays an acid with its C=O intact.")],
         list(rest), "acid", "One acyl group goes to waste as the carboxylic acid. It is the leaving group, which means only the other acyl ends up in the product.",
         prov("Rule S leaving fragment", CH_DER), lead(s, "acetic anhydride", "acetic anhydride + methanol"), concepts=NAS)

    amd, _ = acyl_sub(s, "[*]N")
    pick(node, "u8-anh-amide", "Ammonia reacts with acetic anhydride.",
         [o("amd", amd, "acetamide", "N bonds to an acyl carbon as acetate leaves, which gives an amide."),
          o("imide", "CC(=O)NC(C)=O", "N-acetylacetamide", "Only one acyl group transfers per NH₃. The other leaves as acetate."),
          o("amine", "CCN", "ethanamine", "The C=O stays through acyl substitution.")],
         [amd], "amd", "Anhydride plus amine gives amide plus carboxylic acid. The amide sits two rungs below the anhydride, so the step runs on its own, with one acyl group bonding to N while the other leaves.",
         prov("Rule S", CH_DER), lead(s, "acetic anhydride", "acetic anhydride + NH₃"), concepts=NAS)

    main, rest = acyl_sub(s, "[*]O")
    prods = sorted([main, *rest])
    ask(node, "u8-anh-water", "Leave acetic anhydride in water and see what is in the flask afterwards.",
        [("two", "Two acetic acid", "Water attacks one acyl carbon. The acetate that leaves picks up an H, so both halves end as acetic acid."),
         ("one", "One acetic acid and ethanol", "Nothing here reduces an acyl carbon, so both halves keep their C=O."),
         ("est", "Ethyl acetate", "That needs ethanol. Water can only split the anhydride.")],
        {"two": sorted([S["acoh"], S["acoh"]]), "one": None, "est": None}, [canon(x) for x in prods], "two",
        "Hydrolysis of a symmetric anhydride gives two of the same acid, since water turns one acyl into the acid and the leaving acetate picks up an H to become the other.",
        prov("Rule S", CH_DER), lead(s, "acetic anhydride", "acetic anhydride + H₂O"), concepts=NAS,
        tiles={"two": oc.together(named(S["acoh"], "acetic acid"), named(S["acoh"], "acetic acid")),
               "one": oc.together(named(S["acoh"], "acetic acid"), named("CCO", "ethanol")),
               "est": named("CCOC(C)=O", "ethyl acetate")})

    sal = "OC(=O)c1ccccc1O"
    asp, _ = acyl_sub(s, nu_of(sal, "[OX2H]c"))
    pick(node, "u8-anh-aspirin", "2-Hydroxybenzoic acid reacts with acetic anhydride.",
         [o("asp", asp, "2-(acetyloxy)benzoic acid", "The phenol O attacks an acyl carbon of the anhydride, so the ring O ends up acetylated. The product is aspirin."),
          o("me", "COC(=O)c1ccccc1O", "methyl 2-hydroxybenzoate", "No methanol is present, so no methyl can go on the acid. The acetyl goes on the phenol."),
          o("fc", "CC(=O)c1ccc(O)c(C(=O)O)c1", "5-acetyl-2-hydroxybenzoic acid", "Acetyl on the ring carbon needs Friedel-Crafts with AlCl₃. Here the O-H is the nucleophile.")],
         [asp], "asp", "Anhydrides acylate phenols at oxygen. The phenol O is the nucleophile here, which is why the ring O ends up carrying the acetyl.",
         prov("Rule S with the phenol O as the nucleophile", CH_DER), lead(sal, "2-hydroxybenzoic acid", "+ acetic anhydride"),
         level=2, concepts=NAS)

    half, _ = acyl_sub("O=C1CCC(=O)O1", "[*]OC")
    pick(node, "u8-anh-cyclic", "Oxolane-2,5-dione is a cyclic anhydride. Methanol reacts with it.",
         [o("half", half, "4-methoxy-4-oxobutanoic acid", "Methanol opens the ring at one acyl carbon. The leaving acid stays attached, so one molecule holds the ester and the acid."),
          o("di", "COC(=O)CCC(=O)OC", "dimethyl butanedioate", "That needs a second methanol on the acid end, a Fischer step this does not do."),
          o("lac", S["gbl"], "oxolan-2-one", "That ring has one C=O. Methanol opens the anhydride without reducing it.")],
         [half], "half", "A cyclic anhydride opens to one molecule that is an ester at one end and an acid at the other, because the leaving carboxylate stays tied to the same chain.",
         prov("Rule S; the leaving group stays in the same molecule", CH_DER), lead("O=C1CCC(=O)O1", "oxolane-2,5-dione", "cyclic anhydride + methanol"),
         level=2, concepts=NAS)

    pair = {"cl": S["acetyl_cl"], "anh": S["ac2o"], "est": S["etoac"]}
    best = max(pair, key=lambda k: rank(pair[k]))
    pick(node, "u8-anh-vs", "All three can acetylate an amine. Find the fastest.",
         [o("cl", pair["cl"], "acetyl chloride", "It sits on the top rung. Chloride is the best leaving group here, so it reacts fastest."),
          o("anh", pair["anh"], "acetic anhydride", "The anhydride is close behind, one rung lower. Chemists often pick it anyway because it is easier to handle."),
          o("est", pair["est"], "ethyl acetate", "An ester sits lower still, because ethoxide is a poor leaving group.")],
         [pair[best]], "cl", "Speed follows the leaving group. Chloride leaves best, a carboxylate next and ethoxide worst, so acetyl chloride is fastest, then the anhydride, then the ester.",
         prov("ladder rank looked up by SMARTS class", CH_DER, LADDER_CONV), lead(s, "acetic anhydride", "three acetylating agents"),
         concepts=LAD, convention=LADDER_CONV)


# ---------------------------------------------------------------------------
# u8-hydrolysis
# ---------------------------------------------------------------------------

def node_hydrolysis() -> None:
    node = "u8-hydrolysis"
    s = S["etoac"]
    acid, rest = hydrolyse(s)
    pick(node, "u8-hyd-meet", "Heat ethyl acetate with H₃O⁺ and name the acid that comes out.",
         [o("acid", acid, "acetic acid", "Water attacks the acyl carbon while ethanol leaves. That is Fischer esterification run backwards."),
          o("ald", "CC=O", "acetaldehyde", "Hydrolysis keeps the oxidation level. Making an aldehyde would need a reducing agent."),
          o("ether", "CCOCC", "ethoxyethane", "The C=O carbon is not reduced, since all water does is swap the OEt for OH.")],
         [acid], "acid", "In acid hydrolysis an ester and water give an acid and an alcohol. It is Fischer esterification run backwards, which is why it is reversible.",
         prov("Rule S with water", CH_DER), lead(s, "ethyl acetate", "ethyl acetate + H₃O⁺, heat"), level=0, concepts=NAS)

    carb, _ = saponify(S["phcoome"])
    pick(node, "u8-hyd-sapon", "Methyl benzoate goes into hot NaOH. Name the organic anion there before workup.",
         [o("carb", carb, "benzoate", "Hydroxide swaps OCH₃ for OH, then the base pulls the acid's proton off straight away. Benzoate stays until workup."),
          o("acid", S["phcooh"], "benzoic acid", "In NaOH the acid cannot survive, because it loses its proton. Benzoic acid only appears after acid workup."),
          o("alc", "OCc1ccccc1", "phenylmethanol", "That is a reduction product. Hydroxide cannot deliver hydride.")],
         [carb], "carb", "Saponification ends at the carboxylate. The base takes the new acid's proton straight away, so the anion stays until workup.",
         prov("Rule S with water, then the CO2H deprotonated", CH_DER), lead(S["phcoome"], "methyl benzoate", "an aryl ester + NaOH"),
         concepts=NAS)

    ladder_ok = rank(carb) == min(RANK.values())
    ask(node, "u8-hyd-irrev", "Explain why saponification does not run backwards.",
        [("bottom", "The carboxylate is the ladder's bottom rung", "A carboxylate has no leaving group to lose. Its negative charge also repels nucleophiles, so nothing pulls it back up to the ester."),
         ("boil", "The alcohol boils off", "The alcohol stays in the flask, so nothing is lost. The reason lies with the carboxylate."),
         ("cat", "NaOH is only a catalyst", "Each ester consumes one hydroxide, which is why it is not catalytic.")],
        {"bottom": True, "boil": None, "cat": False}, ladder_ok, "bottom",
        "Saponification ends at a carboxylate, the bottom rung. Nothing pushes it back up to the ester, since it has no leaving group to lose and its negative charge repels nucleophiles.",
        prov("ladder rank of the Rule S product", CH_DER, LADDER_CONV),
        structure(carb, "benzoate", "the end of saponification"), concepts=LAD, convention=LADDER_CONV)

    pa = "CCCOC(C)=O"
    _, rest = hydrolyse(pa)
    pick(node, "u8-hyd-alcohol", "Hydrolysis splits propyl acetate into an acid and an alcohol. Find the alcohol.",
         [o("pr", "CCCO", "propan-1-ol", "The O-propyl side leaves with its oxygen. Once it picks up an H, it is propan-1-ol."),
          o("et", "CCO", "ethanol", "Ethanol would come from an ethyl ester. The two-carbon part here is the acetyl, which becomes the acid."),
          o("ipr", "CC(C)O", "propan-2-ol", "The O is on the end carbon of the propyl group, so the alcohol is primary.")],
         list(rest), "pr", "Hydrolysis returns the alcohol that made the ester, since the O-alkyl side leaves with its oxygen and picks up an H.",
         prov("Rule S leaving fragment", CH_DER), lead(pa, "propyl acetate", "propyl acetate + H₃O⁺"), concepts=NAS)

    hyd, _ = saponify(S["dvl"])
    pick(node, "u8-hyd-lactone", "Heat oxan-2-one with NaOH.",
         [o("open", hyd, "5-hydroxypentanoate", "The ring ester opens. Because the leaving O is in the same molecule, one chain ends up with the carboxylate at one end, the OH at the other."),
          o("diol", "OCCCCCO", "pentane-1,5-diol", "LiAlH₄ would give this, but hydroxide does not reduce."),
          o("acid", "CCCCC(=O)[O-]", "pentanoate", "The ring oxygen stays as an OH on C5. It does not leave the molecule.")],
         [hyd], "open", "Saponifying a lactone gives a hydroxy carboxylate. The leaving O belongs to the same molecule, so one chain ends up holding both the carboxylate and the OH.",
         prov("Rule S with water on the ring ester, then deprotonation", CH_DER), lead(S["dvl"], "oxan-2-one", "lactone + NaOH"),
         concepts=NAS)

    got = acyl_sub_all(S["triacetin"], "[*]O", ESTER_L)
    n_acid = sum(1 for g in got if acyl_class(g) == "carboxylic acid")
    ask(node, "u8-hyd-fat", "Saponify propane-1,2,3-triyl triacetate. Count the acetates one molecule gives.",
        [("three", "Three acetates per molecule", "Base hydrolyses all three esters. Glycerol is left behind, alongside three acetate ions."),
         ("one", "One acetate per molecule", "With excess base all three ester groups react."),
         ("two", "Two acetates per molecule", "Count the C=O groups. There are three ester carbonyls.")],
        {"three": 3, "one": 1, "two": 2}, n_acid, "three",
        "Each ester gives one carboxylate, so three esters make three acetates. The backbone is left as glycerol.",
        prov("Rule S on every ester site", CH_DER), lead(S["triacetin"], "propane-1,2,3-triyl triacetate", "a triester + NaOH"),
        level=2, concepts=NAS)

    gly = [g for g in got if acyl_class(g) == "none"]
    pick(node, "u8-hyd-glycerol", "Saponify propane-1,2,3-triyl triacetate and one alcohol is left over.",
         [o("gly", "OCC(O)CO", "propane-1,2,3-triol", "Every ester O stays on the three-carbon backbone as an OH, which makes glycerol."),
          o("diol", "CC(O)CO", "propane-1,2-diol", "All three carbons carried an ester O, so all three end with OH."),
          o("prop", "CCCO", "propan-1-ol", "Two of the OH groups are missing, yet each ester gives back its own OH.")],
         gly, "gly", "Saponify a glycerol triester and glycerol is the backbone left, because every ester O stays on the three-carbon chain and becomes an OH.",
         prov("Rule S on every ester site", CH_DER), lead(S["triacetin"], "propane-1,2,3-triyl triacetate", "the triester backbone"),
         concepts=NAS)


# ---------------------------------------------------------------------------
# u8-transester
# ---------------------------------------------------------------------------

def node_transester() -> None:
    node = "u8-transester"
    s = S["meoac"]
    est, rest = acyl_sub(s, "[*]OCC", ESTER_L)
    pick(node, "u8-tre-meet", "Methyl acetate is left in ethanol with H⁺, and a new ester forms.",
         [o("est", est, "ethyl acetate", "Ethanol's O replaces methanol's O on the acyl carbon. That keeps the compound on the same rung with a new alkyl group."),
          o("acid", S["acoh"], "acetic acid", "The acid would need water as the nucleophile. Here it is ethanol."),
          o("same", "CCC(=O)OC", "methyl propanoate", "The acyl part does not grow, because the swap is on the O side.")],
         [est], "est", "Transesterification swaps the alkoxy group of an ester. The new alcohol's O replaces the old one on the acyl carbon, so the compound stays an ester with a different alkyl group.",
         prov("Rule S", CH_DER), lead(s, "methyl acetate", "CH₃COOCH₃ + ethanol, H⁺"), level=0, concepts=NAS)

    pick(node, "u8-tre-out", "Methyl acetate has become ethyl acetate. Name the alcohol that came off.",
         [o("meoh", rest[0], "methanol", "The old OCH₃ leaves, then picks up an H."),
          o("etoh", "CCO", "ethanol", "Ethanol went in. Its O is now part of the ester."),
          o("acid", "CC(=O)O", "acetic acid", "No water is present to make the acid, so the reaction only trades one alcohol for another.")],
         list(rest), "meoh", "One alcohol goes in and the other comes out. Ethanol takes the old OCH₃'s place on the acyl carbon, so that OCH₃ leaves and picks up an H to become methanol.",
         prov("Rule S leaving fragment", CH_DER), lead(s, "methyl acetate", "methyl acetate + ethanol, H⁺"), concepts=NAS)

    eb, _ = acyl_sub(S["phcoome"], "[*]OCC", ESTER_L)
    pick(node, "u8-tre-base", "This time it is base. Methyl benzoate is in ethanol with NaOCH₂CH₃.",
         [o("eb", eb, "ethyl benzoate", "Ethoxide adds, then methoxide leaves. Base works as well as acid for this swap."),
          o("carb", "O=C([O-])c1ccccc1", "benzoate", "No water or hydroxide is present, so the acid salt cannot form."),
          o("ket", "CCC(=O)c1ccccc1", "1-phenylpropan-1-one", "Ethoxide attacks through O. A C-C bond would need a carbon nucleophile.")],
         [eb], "eb", "Alkoxide in its own alcohol gives transesterification. Ethoxide adds and methoxide leaves, and because ethanol is the solvent, its huge excess pushes the equilibrium to the ethyl ester.",
         prov("Rule S", CH_DER), lead(S["phcoome"], "methyl benzoate", "C₆H₅COOCH₃ + CH₃CH₂O⁻"), concepts=NAS)

    ask(node, "u8-tre-excess", "You need all the methyl acetate turned into ethyl acetate. Decide how.",
        [("solvent", "Use ethanol as the solvent", "The swap is an equilibrium. A huge excess of ethanol shifts it toward the ethyl ester."),
         ("meoh", "Add extra methanol", "Methanol is a product, so adding it pushes back toward methyl acetate."),
         ("heat", "Use one equivalent of ethanol", "One to one leaves a mixture, because an equilibrium needs a push to go to one side.")],
        {"solvent": shift("add", "CCO", [s, "CCO"], [est, "CO"]), "meoh": shift("add", "CO", [s, "CCO"], [est, "CO"]), "heat": None},
        "forward", "solvent",
        "Transesterification is an equilibrium, so a large excess of the new alcohol drives it forward.",
        prov("Le Chatelier on the balanced equation", CH_DER, "Le Chatelier's principle on the transesterification equilibrium"),
        lead(s, "methyl acetate", "ester ⇌ ester"), concepts=NAS,
        convention="Le Chatelier's principle on the transesterification equilibrium")

    got = acyl_sub_all(S["triacetin"], "[*]OC", ESTER_L)
    n_me = sum(1 for g in got if canon(g) == canon(S["meoac"]))
    ask(node, "u8-tre-biodiesel", "Excess methanol and acid act on propane-1,2,3-triyl triacetate.",
        [("three", "Three methyl acetate and glycerol", "Each of the three esters swaps to a methyl ester, leaving the backbone as glycerol. Fats make biodiesel by the same swap."),
         ("one", "One methyl acetate and a diester", "Excess methanol takes all three esters."),
         ("acid", "Three acetic acid and glycerol", "That is hydrolysis, but with methanol the products are methyl esters.")],
        {"three": 3, "one": 1, "acid": 0}, n_me, "three",
        "Transesterifying a glycerol triester with methanol gives three methyl esters and glycerol, since each ester swaps its backbone O for OCH₃.",
        prov("Rule S on every ester site", CH_DER), lead(S["triacetin"], "propane-1,2,3-triyl triacetate", "triester + CH₃OH, H⁺"),
        level=2, concepts=NAS)

    pp, _ = acyl_sub("CCOC(=O)CC", "[*]OCCC", ESTER_L)
    pick(node, "u8-tre-propyl", "Ethyl propanoate reacts with excess propan-1-ol and H⁺.",
         [o("pp", pp, "propyl propanoate", "Propanol's O replaces the ethoxy group. The acyl part, propanoyl, stays as it was."),
          o("ep", "CCCC(=O)OCC", "ethyl butanoate", "The formula is the same, but here the acyl chain grew. The swap happens on the O side."),
          o("pac", "CCCOC(C)=O", "propyl acetate", "The acyl group stays propanoyl, since only the alkoxy part changes.")],
         [pp], "pp", "Keep the acyl part and trade the alkoxy part, because the new alcohol only replaces the group on the single-bonded O.",
         prov("Rule S", CH_DER), lead("CCOC(=O)CC", "ethyl propanoate", "+ propan-1-ol, H⁺"), concepts=NAS)


# ---------------------------------------------------------------------------
# u8-amide-hyd
# ---------------------------------------------------------------------------

def node_amide_hyd() -> None:
    node = "u8-amide-hyd"
    s = S["acetamide"]
    acid, rest = hydrolyse(s)
    pick(node, "u8-amh-meet", "Acetamide sits in hot H₃O⁺ for a long time.",
         [o("acid", acid, "acetic acid", "Water replaces NH₂ on the acyl carbon. In acid, the NH₃ that leaves ends up as NH₄⁺."),
          o("amine", "CCN", "ethanamine", "That reduces C=O to CH₂, which takes LiAlH₄."),
          o("nitrile", "CC#N", "acetonitrile", "That removes water from the amide, the opposite of hydrolysis.")],
         [acid], "acid", "Amide hydrolysis gives the acid and the amine. The amine is a base, so in H₃O⁺ it ends up as its ammonium salt.",
         prov("Rule S with water", CH_DER), lead(s, "acetamide", "acetamide + H₃O⁺, heat"), level=0, concepts=NAS)

    nmb = "CNC(=O)c1ccccc1"
    _, rest = hydrolyse(nmb)
    pick(node, "u8-amh-amine", "Heat N-methylbenzamide in NaOH. Name the amine that comes off.",
         [o("mea", rest[0], "methanamine", "Hydrolysis cuts the C-N bond to the acyl carbon. The N leaves with its methyl as CH₃NH₂."),
          o("ani", "Nc1ccccc1", "aniline", "The ring is on the acyl side, so it ends in the benzoate and never in the amine."),
          o("bza", "NCc1ccccc1", "phenylmethanamine", "That would need the C=O reduced to CH₂, whereas hydrolysis cuts the C-N bond.")],
         list(rest), "mea", "The amine half is whatever was on the nitrogen, since hydrolysis cuts only the bond from N to the acyl carbon. Everything else on N leaves with it.",
         prov("Rule S leaving fragment", CH_DER), lead(nmb, "N-methylbenzamide", "N-methylbenzamide + NaOH, heat"), concepts=NAS)

    lact = "O=C1CCCN1"
    op, _ = saponify(lact)
    pick(node, "u8-amh-lactam", "Pyrrolidin-2-one is a lactam, a ring amide. Heat it in NaOH.",
         [o("open", op, "4-aminobutanoate", "The ring amide opens. The N stays in the same molecule as an NH₂ on the end carbon."),
          o("ring", "C1CCNC1", "pyrrolidine", "LiAlH₄ would give this, taking C=O to CH₂ with the ring intact."),
          o("acid", "CCCC(=O)[O-]", "butanoate", "The nitrogen stays in the chain as NH₂. It never leaves the molecule.")],
         [op], "open", "Hydrolysing a lactam gives an amino carboxylate. The N was part of the ring, so when the ring amide opens it stays on the same chain, as an NH₂ at the far end.",
         prov("Rule S with water on the ring amide, then deprotonation", CH_DER), lead(lact, "pyrrolidin-2-one", "lactam + NaOH, heat"),
         concepts=NAS)

    dip = "CC(NC(=O)CN)C(=O)O"
    main, rest = hydrolyse(dip, "[CX3](=[OX1])-[NX3]")
    halves = sorted(canon(x) for x in [main, *rest])
    ask(node, "u8-amh-peptide", "Hydrolyse this dipeptide and name the two products.",
        [("aa", "Glycine and alanine", "Cutting the one amide bond gives glycine from the acyl half, alanine from the amine half."),
         ("gly", "Two glycine", "The right-hand residue carries a CH₃ on its alpha carbon, so it is alanine."),
         ("one", "One amino acid and NH₃", "The N stays on the alanine half, so it does not leave as ammonia.")],
        {"aa": sorted([canon("NCC(=O)O"), canon("CC(N)C(=O)O")]), "gly": [canon("NCC(=O)O")] * 2, "one": None}, halves, "aa",
        "A peptide bond is an amide, so hydrolysis splits it into the two amino acids.",
        prov("Rule S on the amide", CH_DER), lead(dip, "2-[(2-aminoacetyl)amino]propanoic acid", "a dipeptide + H₃O⁺"),
        level=2, concepts=NAS)

    pair = {"amd": S["acetamide"], "est": S["etoac"]}
    ask(node, "u8-amh-why", "Esters hydrolyse more easily than amides. Find the reason on the ladder.",
        [("lower", "Amides sit a rung lower on the ladder", "The amide is lower, because its nitrogen is a worse leaving group that also donates more into the C=O."),
         ("same", "They sit on the same rung", "They do not. Ester and acid share a rung, with amides below them."),
         ("higher", "Amides sit a rung higher", "Higher would mean faster, but amides are the slowest neutral derivative.")],
        {"lower": "lower", "same": "same", "higher": "higher"},
        "lower" if rank(pair["amd"]) < rank(pair["est"]) else "same" if rank(pair["amd"]) == rank(pair["est"]) else "higher", "lower",
        "An amide's nitrogen is a worse leaving group than an ester's oxygen, and it donates more into the C=O. That puts amides a rung lower, which is why they need long heating to hydrolyse.",
        prov("ladder ranks compared", CH_DER, LADDER_CONV), lead(S["acetamide"], "acetamide", "amide and ester"),
        concepts=LAD, convention=LADDER_CONV)

    cards = [
        ("cl", "Acetyl chloride", S["acetyl_cl"], "acetyl chloride", "Chloride leaves best, so it tops the ladder."),
        ("anh", "Acetic anhydride", S["ac2o"], "acetic anhydride", "Carboxylate leaves here, one rung down."),
        ("est", "Ethyl acetate", S["etoac"], "ethyl acetate", "An alkoxide leaves, which puts it mid-ladder."),
        ("amd", "Acetamide", S["acetamide"], "acetamide", "Nitrogen leaves worst of the neutral ones."),
        ("carb", "Acetate", S["acetate"], "acetate", "Negative, with no leaving group, it is the bottom."),
    ]
    ladder(node, "u8-amh-ladder", cards, lambda s: -rank(s),
           "Rank by reactivity toward nucleophiles, most reactive first.",
           "Name the group on the C=O carbon, then place it. The carboxylate goes below the amide.",
           "acyl_reactivity", ("Most reactive", "Least reactive"),
           "Rank the five acetyl compounds on the cards (acetyl chloride, acetic anhydride, ethyl acetate, acetamide, acetate) by reactivity toward nucleophilic acyl substitution, most reactive first.",
           ("The order runs acyl chloride, anhydride, ester, amide, carboxylate, which follows their leaving groups from best to worst.",
            "The better the leaving group, the higher the rung, so chloride sits on top and carboxylate, which has none, sits at the bottom.",
            "Look at the atom bonded to the acyl carbon, because that atom is the leaving group."),
           [("reversed", ["carb", "amd", "est", "anh", "cl"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "Acyl chlorides react fastest.", "Put acetyl chloride first.")),
            ("amd-carb", ["cl", "anh", "est", "carb", "amd"], "ordering_one_adjacent_pair_swapped",
             ("Carboxylate above amide.", "A carboxylate is negative and has no leaving group, so it is the bottom rung.", "Compare acetamide and acetate."))],
           "Every downhill step on this ladder runs on its own, which is why reactions come to rest on the amide or carboxylate rung at the bottom.",
           prov("ladder rank per card", CH_DER, LADDER_CONV), LAD, "nucleophilic_acyl_substitution")


# ---------------------------------------------------------------------------
# u8-nitrile
# ---------------------------------------------------------------------------

def node_nitrile() -> None:
    node = "u8-nitrile"
    br = "CCCCBr"
    nit, _ = sn2(br, "[*]C#N")
    pick(node, "u8-nit-meet", "1-Bromobutane reacts with NaCN.",
         [o("nit", nit, "pentanenitrile", "Cyanide's carbon displaces bromide in an SN2, so the chain gains the C≡N carbon."),
          o("short", "CCCC#N", "butanenitrile", "That forgets the cyanide carbon. The new C-C bond adds one."),
          o("iso", "CCCC[N+]#[C-]", "1-isocyanobutane", "That bonds through N, but cyanide attacks through carbon here.")],
         [nit], "nit", "R-X plus cyanide gives a nitrile one carbon longer, because cyanide's carbon displaces the halide in an SN2 and stays on the chain.",
         prov("SN2 edit: C-Br swapped for C-CN", CH_ACID), lead(br, "1-bromobutane", "1-bromobutane + NaCN"), level=0, concepts=SUB)

    ask(node, "u8-nit-count", "1-Bromobutane becomes a nitrile. Count its carbons now.",
        [("five", "Five carbons", "Four carbons come from the butyl group, plus one from cyanide."),
         ("four", "Four carbons", "The nitrile carbon is a new carbon, so the count goes up."),
         ("six", "Six carbons", "Only one cyanide adds, which means one new carbon.")],
        {"five": 5, "four": 4, "six": 6}, carbons(nit), "five",
        "Cyanide is a one-carbon chain extension, since its carbon stays bonded to the chain. Four carbons come from the butyl group and the fifth is the C≡N carbon.",
        prov("RDKit carbon count of the SN2 product", CH_ACID), lead(br, "1-bromobutane", "1-bromobutane + NaCN"), concepts=SUB)

    acid = [x for x in nitrile_hydrolysis(nit) if acyl_class(x) == "carboxylic acid"]
    pick(node, "u8-nit-acid", "Heat pentanenitrile in H₃O⁺.",
         [o("acid", acid[0], "pentanoic acid", "Full hydrolysis gives the nitrile carbon a C=O plus an OH. The N leaves as ammonium."),
          o("amine", "CCCCCN", "pentan-1-amine", "LiAlH₄ would give this amine. Aqueous acid cannot reduce anything."),
          o("short", "CCCC(=O)O", "butanoic acid", "The nitrile carbon stays and becomes the carboxyl carbon.")],
         acid, "acid", "A nitrile heated with water gives the acid. Water adds to the C≡N carbon twice, so it ends with C=O and OH while the nitrogen leaves as ammonium.",
         prov("Rule N, N swapped for O and OH", CH_ACID), lead(nit, "pentanenitrile", "pentanenitrile + H₃O⁺, heat"), concepts=ACIDS)

    part = [x for x in nitrile_hydrolysis(S["phcn"], full=False) if acyl_class(x) == "amide"]
    pick(node, "u8-nit-partial", "Benzonitrile is only partly hydrolysed. Find where it stops.",
         [o("amd", part[0], "benzamide", "One water adds, turning C≡N into C(=O)NH₂. That amide is halfway to the acid."),
          o("acid", S["phcooh"], "benzoic acid", "That is full hydrolysis, one step further."),
          o("amine", "NCc1ccccc1", "phenylmethanamine", "That is a reduction, whereas water adds O.")],
         part, "amd", "The amide is the halfway point between nitrile and acid, because one water turns C≡N into C(=O)NH₂ and the acid needs a second step.",
         prov("Rule N, partial", CH_ACID), lead(S["phcn"], "benzonitrile", "benzonitrile + H₂O"), concepts=ACIDS)

    dn = dehydrate_amide("CCCC(N)=O")
    pick(node, "u8-nit-dehyd", "Butanamide reacts with SOCl₂.",
         [o("nit", [x for x in dn if x != "O"][0], "butanenitrile", "SOCl₂ pulls the C=O oxygen off a primary amide, which turns the C-N into C≡N."),
          o("cl", "CCCC(=O)Cl", "butanoyl chloride", "An amide's NH₂ does not swap for Cl, because SOCl₂ dehydrates a primary amide instead."),
          o("amine", "CCCCN", "butan-1-amine", "Nothing here adds hydride, so the carbon keeps three bonds to N.")],
         dn, "nit", "Dehydrating a primary amide gives the nitrile. SOCl₂ pulls off the C=O oxygen and the C-N becomes C≡N, which is the amide minus one water.",
         prov("Rule N, the amide's C=O oxygen removed", CH_ACID), lead("CCCC(N)=O", "butanamide", "butanamide + SOCl₂"), concepts=ACIDS)

    k = [x for x in nitrile_grignard(S["phcn"], "C") if x != "N"]
    pick(node, "u8-nit-grignard", "Treat benzonitrile with CH₃MgBr, then H₃O⁺, and find the compound you isolate.",
         [o("ket", k[0], "1-phenylethan-1-one", "Methyl adds to the nitrile carbon once, which gives an imine anion. Workup hydrolyses the imine to the ketone."),
          o("alc", "CC(C)(O)c1ccccc1", "2-phenylpropan-2-ol", "A second methyl cannot add, because the imine anion is negative and does not react again."),
          o("amine", "CC(N)c1ccccc1", "1-phenylethan-1-amine", "Workup is a hydrolysis, swapping the N for an O. With no hydride present there is no reduction.")],
         k, "ket", "A Grignard on a nitrile gives a ketone after hydrolysis. The Grignard adds once to give an imine anion, which workup hydrolyses to the C=O.",
         prov("Rule N, one carbon nucleophile then N swapped for O", CH_ACID), lead(S["phcn"], "benzonitrile", "1. CH₃MgBr  2. H₃O⁺"),
         level=2, concepts=NUCC)


# ---------------------------------------------------------------------------
# u8-lialh4
# ---------------------------------------------------------------------------

LAH_CONV = "LiAlH4 reduces every acid derivative and nitrile"


def node_lialh4() -> None:
    node = "u8-lialh4"
    got = lialh4(S["mebut"])
    pick(node, "u8-lah-meet", "Reduce methyl butanoate with LiAlH₄, then H₃O⁺.",
         [o("ol", "CCCCO", "butan-1-ol", "Two hydrides reach the acyl carbon. The first cuts the ester to the aldehyde, pushing out methanol. The second takes that aldehyde on to CH₂OH."),
          o("ald", "CCCC=O", "butanal", "The aldehyde forms on the way but LiAlH₄ is strong enough to reduce it at once."),
          o("acid", S["buacid"], "butanoic acid", "The acid would come from hydrolysis. Hydride takes the carbon down an oxidation level and never sideways.")],
         got, "ol", "LiAlH₄ takes an ester all the way to the primary alcohol. The first hydride gives an aldehyde, which LiAlH₄ is strong enough to reduce again at once, so it ends as CH₂OH.",
         prov("Rule R with LiAlH4", CH_DER, LAH_CONV), lead(S["mebut"], "methyl butanoate", "methyl butanoate + LiAlH₄"),
         level=0, concepts=RED, convention=LAH_CONV)

    got = lialh4(S["phcooh"])
    pick(node, "u8-lah-acid", "Add LiAlH₄ to benzoic acid, then H₃O⁺.",
         [o("ol", "OCc1ccccc1", "phenylmethanol", "LiAlH₄ takes the acid carbon down to CH₂OH. Few reagents are strong enough to reduce an acid."),
          o("ald", "O=Cc1ccccc1", "benzaldehyde", "The aldehyde does not survive LiAlH₄, which reduces it further."),
          o("tol", "Cc1ccccc1", "toluene", "The oxygen stays as OH, since hydride does not remove it.")],
         got, "ol", "Acids reduce to primary alcohols with LiAlH₄, one of the few reagents strong enough for an acid. Any aldehyde formed on the way gets reduced too, which is why the acid carbon ends as CH₂OH.",
         prov("Rule R with LiAlH4", CH_ACID, LAH_CONV), lead(S["phcooh"], "benzoic acid", "benzoic acid + LiAlH₄"),
         concepts=RED, convention=LAH_CONV)

    amd = "CN(C)C(=O)c1ccccc1"
    got = lialh4(amd)
    pick(node, "u8-lah-amide", "Reduce N,N-dimethylbenzamide with LiAlH₄, then add H₂O.",
         [o("amine", got[0], "N,N-dimethyl-1-phenylmethanamine", "An amide loses its C=O oxygen. The carbon becomes CH₂ with the N still on it, which makes an amine."),
          o("alc", "OCc1ccccc1", "phenylmethanol", "The N is not lost. Amides keep their C-N bond, losing the O instead."),
          o("ald", "O=Cc1ccccc1", "benzaldehyde", "That would cut the C-N bond and stop. LiAlH₄ on an amide goes all the way to the amine.")],
         got, "amine", "LiAlH₄ takes the C=O oxygen off an amide but leaves the C-N bond alone. Since the N is still on that carbon, now a CH₂, the product is an amine.",
         prov("Rule R with LiAlH4, amide O removed", CH_DER, LAH_CONV), lead(amd, "N,N-dimethylbenzamide", "amide + LiAlH₄"),
         concepts=RED, convention=LAH_CONV)

    got = lialh4("CCCC#N")
    pick(node, "u8-lah-nitrile", "LiAlH₄ reduces butanenitrile, and H₂O works it up.",
         [o("amine", got[0], "butan-1-amine", "Two hydrides add across C≡N, leaving CH₂ on the carbon, NH₂ on the nitrogen."),
          o("ald", "CCCC=O", "butanal", "DIBAL-H gives this after hydrolysis, but LiAlH₄ keeps going."),
          o("short", "CCCN", "propan-1-amine", "The nitrile carbon stays and becomes the CH₂ next to N.")],
         got, "amine", "Nitriles reduce to primary amines, since two hydrides add across C≡N and leave CH₂ on carbon and NH₂ on nitrogen.",
         prov("Rule R with LiAlH4, C≡N to CH2-NH2", CH_ACID, LAH_CONV), lead("CCCC#N", "butanenitrile", "nitrile + LiAlH₄"),
         concepts=RED, convention=LAH_CONV)

    got = lialh4(S["gbl"])
    pick(node, "u8-lah-lactone", "Oxolan-2-one is a ring ester. Reduce it with LiAlH₄, then H₃O⁺.",
         [o("diol", got[0], "butane-1,4-diol", "Hydride cuts the ring ester, turning the acyl carbon into CH₂OH. The ring O stays on the other end as an OH."),
          o("thf", "C1CCOC1", "oxolane", "That keeps the ring, minus the C=O oxygen. Esters do not lose O the way amides do."),
          o("acid", "OCCCC(=O)O", "4-hydroxybutanoic acid", "That is hydrolysis, whereas hydride reduces the acyl carbon.")],
         got, "diol", "A lactone reduces to a diol. It is an ester, so its acyl carbon goes to CH₂OH like any ester's, and the ring O is left as an OH on the other end of the chain.",
         prov("Rule R with LiAlH4 on the ring ester", CH_DER, LAH_CONV), lead(S["gbl"], "oxolan-2-one", "lactone + LiAlH₄"),
         concepts=RED, convention=LAH_CONV)

    rows = [("e", "Ethyl acetate", S["etoac"]), ("a", "N,N-Dimethylacetamide", S["dma"]), ("n", "Acetonitrile", "CC#N"),
            ("k", "Acetic acid", S["acoh"])]
    whys = {"primary alcohol": "An ester or acid carbon goes to CH₂OH.", "tertiary amine": "C=O goes to CH₂ while the N keeps both methyls.",
            "primary amine": "Two hydrides add across C≡N, which takes it to CH₂NH₂."}
    pairs = []
    names = {"primary alcohol": "Ethanol", "tertiary amine": "Tertiary amine", "primary amine": "Primary amine"}
    for pid, left, smi in rows:
        prods = [p for p in lialh4(smi) if p != "O"]
        kinds = sorted({kind_of(p) for p in prods})
        derived = names[kinds[0]] if len(kinds) == 1 else None
        if derived == "Ethanol" and len(prods) == 2:
            derived = "Ethanol (two of it)"
        right = "Ethanol (two of it)" if pid == "e" else {"a": "Tertiary amine", "n": "Primary amine", "k": "Ethanol"}[pid]
        why = "Both halves of ethyl acetate end as ethanol." if pid == "e" else whys[kinds[0]]
        pairs.append((pid, left, right, why, derived))
    match(node, "u8-lah-match", "Match each compound to what LiAlH₄ makes from it.",
          "Esters and acids keep the C=O oxygen in CH₂OH. Amides lose it and keep the N, and nitriles keep the N too.", pairs,
          "LiAlH₄ reduces every rung. Acids and esters end as alcohols. Amides and nitriles hold on to their nitrogen, so they end as amines.",
          prov("Rule R on each; product class read by SMARTS", CH_DER, LAH_CONV), RED)


# ---------------------------------------------------------------------------
# u8-dibal
# ---------------------------------------------------------------------------

DIBAL_CONV = "one equivalent of DIBAL-H at -78 C stops an ester at the aldehyde"


def node_dibal() -> None:
    node = "u8-dibal"
    got = dibal(S["phcoome"])
    pick(node, "u8-dib-meet", "Methyl benzoate takes one DIBAL-H at −78 °C, then H₂O.",
         [o("ald", "O=Cc1ccccc1", "benzaldehyde", "One hydride adds. In the cold the intermediate holds until workup, which releases the aldehyde."),
          o("alc", "OCc1ccccc1", "phenylmethanol", "LiAlH₄ would give this alcohol. One equivalent of DIBAL-H, cold, stops a rung earlier."),
          o("acid", S["phcooh"], "benzoic acid", "Hydride reduces. An acid sits at the same oxidation level as the ester.")],
         got, "ald", "One equivalent of DIBAL-H, cold, takes an ester to an aldehyde. In the cold the intermediate holds after one hydride and only releases the aldehyde at workup, which is why the reduction stops there.",
         prov("Rule R with DIBAL-H", CH_DER, DIBAL_CONV), lead(S["phcoome"], "methyl benzoate", "ester + DIBAL-H, −78 °C"),
         level=0, concepts=RED, convention=DIBAL_CONV)

    got = dibal("CCCC#N")
    pick(node, "u8-dib-nitrile", "Treat butanenitrile with DIBAL-H rather than LiAlH₄, then H₃O⁺.",
         [o("ald", [g for g in got if g != "N"][0], "butanal", "One hydride makes an imine anion. Aqueous acid then hydrolyses it to the aldehyde."),
          o("amine", "CCCCN", "butan-1-amine", "That takes two hydrides, the LiAlH₄ result."),
          o("alc", "CCCCO", "butan-1-ol", "The aldehyde forms during workup, after the hydride is gone, so it is not reduced.")],
         got, "ald", "DIBAL-H on a nitrile gives an aldehyde. One hydride makes an imine anion, which aqueous acid hydrolyses to the C=O only after the hydride is gone, so nothing reduces it further.",
         prov("Rule R with DIBAL-H, N swapped for O", CH_ACID, DIBAL_CONV), lead("CCCC#N", "butanenitrile", "nitrile + DIBAL-H"),
         concepts=RED, convention=DIBAL_CONV)

    got = dibal("CCCCC(=O)OCC")
    pick(node, "u8-dib-alcohol", "Cold DIBAL-H cuts ethyl pentanoate in two. One piece is an alcohol.",
         [o("et", "CCO", "ethanol", "The O-ethyl group comes off the acyl carbon as ethanol."),
          o("pent", "CCCCCO", "pentan-1-ol", "This is the acyl side fully reduced, but DIBAL-H stops it at pentanal."),
          o("me", "CO", "methanol", "Methanol would come from a methyl ester. This one is ethyl.")],
         got, "et", "In the ester, ethanol's oxygen is the one bonded to the acyl carbon. When the cold intermediate breaks up at workup, the acyl side becomes pentanal and the O-ethyl piece comes off as ethanol. The alcohol comes from that O side alone, so any ethyl ester gives ethanol.",
         prov("Rule R with DIBAL-H", CH_DER, DIBAL_CONV), lead("CCCCC(=O)OCC", "ethyl pentanoate", "ester + DIBAL-H, cold"),
         concepts=RED, convention=DIBAL_CONV)

    c_ester = c_ox_state(S["phcoome"], sites(S["phcoome"], ESTER_L)[0][0])
    c_ald = c_ox_state("O=Cc1ccccc1", match_one("O=Cc1ccccc1", "[CX3H1]=O")[0])
    ask(node, "u8-dib-ox", "DIBAL-H turns an ester into an aldehyde. Pick the change in its carbon's oxidation number.",
        [("two", "Down two, from +3 to +1", "Three bonds to O became two bonds to O plus one H, so the oxidation number falls by two."),
         ("one", "Down one, from +3 to +2", "Gaining a C-H lowers the number by one. Losing a C-O lowers it by one more, two in total."),
         ("none", "No change", "Hydride added, so this is a reduction.")],
        {"two": 2, "one": 1, "none": 0}, c_ester - c_ald, "two",
        "The ester carbon has three bonds to O. The aldehyde carbon has two bonds to O and one to H. Losing a C-O bond lowers the oxidation number by one and gaining a C-H lowers it by one more, so it goes from +3 to +1. That is one rung on the acid, aldehyde, alcohol ladder.",
        prov("carbon oxidation state computed before and after", CH_DER), lead(S["phcoome"], "methyl benzoate", "ester to aldehyde"),
        level=2, concepts=RED)

    e = S["phcoome"]
    reagents = {"dibal": kind_of([g for g in dibal(e) if g != "CO"][0]),
                "lah": kind_of([g for g in lialh4(e) if g != "CO"][0]),
                "nabh4": acyl_class(nabh4(e))}
    ask(node, "u8-dib-choose", "You want an aldehyde from an ester, and no further. Name the reagent.",
        [("dibal", "One DIBAL-H at −78 °C", "A single, bulky hydride at low temperature stops at the aldehyde."),
         ("lah", "Excess LiAlH₄", "LiAlH₄ reduces the aldehyde as soon as it forms, so it gives the primary alcohol."),
         ("nabh4", "NaBH₄", "NaBH₄ is too mild to reduce an ester at all.")],
        reagents, "aldehyde", "dibal",
        "The aldehyde reagent is DIBAL-H, used cold with one equivalent. It delivers a single bulky hydride, and at low temperature the intermediate holds until workup, so the reduction stops after one addition.",
        prov("Rule R per reagent", CH_DER, DIBAL_CONV + "; NaBH4 leaves esters"), lead(S["phcoome"], "methyl benzoate", "ester to aldehyde"),
        concepts=RED, convention=DIBAL_CONV + "; NaBH4 leaves esters")

    cards = [
        ("est", "Methyl butanoate (C1)", S["mebut"], "methyl butanoate", "Three bonds to O on C1 put it at the top."),
        ("ald", "Butanal", "CCCC=O", "butanal", "Two bonds to O plus one H. DIBAL-H stops here."),
        ("alc", "Butan-1-ol", "CCCCO", "butan-1-ol", "One bond to O, where LiAlH₄ ends."),
        ("ane", "Butane", "CCCC", "butane", "With no bonds to O, it sits at the bottom."),
    ]
    ladder(node, "u8-dib-ladder", cards, lambda s: -c_ox_state(s, sites(s, ESTER_L)[0][0]) if acyl_class(s) == "ester" else -ox_c1(s),
           "Rank by oxidation level of C1, most oxidised first.",
           "Count bonds to O minus bonds to H on C1. DIBAL-H steps down once, LiAlH₄ twice.",
           "oxidation_level", ("Most oxidised", "Least oxidised"),
           "Rank methyl butanoate, butanal, butan-1-ol and butane by the oxidation level of C1, most oxidised first.",
           ("Ester, aldehyde, alcohol, alkane, since C1 loses one bond to O at each step.",
            "Each hydride swaps a bond to O for a bond to H, which lowers the oxidation level.",
            "Count bonds to oxygen on C1, because each one raises its oxidation level."),
           [("reversed", ["ane", "alc", "ald", "est"], "ordering_is_reversed",
             ("The ladder read from the bottom.", "More bonds to O means more oxidised.", "Put the ester first.")),
            ("ald-alc", ["est", "alc", "ald", "ane"], "ordering_one_adjacent_pair_swapped",
             ("Alcohol above aldehyde.", "The aldehyde has two bonds to O, the alcohol one.", "Compare C1 in butanal and butan-1-ol."))],
           "DIBAL-H stops one step down, while LiAlH₄ goes two, because LiAlH₄ reduces the aldehyde as soon as it forms.",
           prov("carbon oxidation state computed per card", CH_DER), RED, "oxidation_and_reduction_ladder")


# ---------------------------------------------------------------------------
# u8-organomet
# ---------------------------------------------------------------------------

def node_organomet() -> None:
    node = "u8-organomet"
    p, _ = grignard_twice(S["meoac"], "C")
    pick(node, "u8-org-meet", "Add excess CH₃MgBr to methyl acetate, then H₃O⁺.",
         [o("t", p, "2-methylpropan-2-ol", "The first methyl substitutes for OCH₃ to give propanone. Ketones are more reactive than esters, so a second methyl adds at once."),
          o("k", "CC(C)=O", "propan-2-one", "The ketone forms but cannot be stopped, because it reacts faster than the ester."),
          o("e", "CCO", "ethanol", "This would be a reduction product. A Grignard adds carbon and has no hydride to give.")],
         [p], "t", "Esters take two Grignards and give tertiary alcohols. The first one makes a ketone, and a ketone is more reactive than the ester, so the second adds at once.",
         prov("Rule G: substitution then addition", CH_DER), lead(S["meoac"], "methyl acetate", "ester + excess CH₃MgBr"),
         level=0, concepts=NUCC)

    p, _ = grignard_twice(S["phcooet"], "CC")
    pick(node, "u8-org-benzoate", "Ethyl benzoate reacts with excess CH₃CH₂MgBr, then H₃O⁺.",
         [o("t", p, "3-phenylpentan-3-ol", "Both ethyls land on the old acyl carbon, which keeps its phenyl and gains an OH."),
          o("k", "CCC(=O)c1ccccc1", "1-phenylpropan-1-one", "That ketone is only the halfway point. Excess Grignard adds to it again."),
          o("s", "CCC(O)c1ccccc1", "1-phenylpropan-1-ol", "That has only one ethyl. An ester takes two.")],
         [p], "t", "Two identical groups on the carbinol carbon is the fingerprint of ester plus Grignard, because both of them came from the same reagent.",
         prov("Rule G", CH_DER), lead(S["phcooet"], "ethyl benzoate", "ester + excess CH₃CH₂MgBr"), concepts=NUCC)

    added = carbons(grignard_twice(S["meoac"], "C")[0]) - (carbons(S["meoac"]) - 1)
    ask(node, "u8-org-count", "Count how many CH₃MgBr add to one methyl acetate.",
        [("two", "Two", "One substitutes for the OCH₃. The second adds to the ketone that forms."),
         ("one", "One", "One would stop at the ketone, which is more reactive than the ester and does not survive."),
         ("three", "Three", "After two additions there is no C=O left to attack.")],
        {"two": 2, "one": 1, "three": 3}, added, "two",
        "Esters consume two equivalents of Grignard, since one replaces the OR and the second adds to the ketone that forms.",
        prov("RDKit carbon count before and after Rule G", CH_DER), lead(S["meoac"], "methyl acetate", "ester + CH₃MgBr"), concepts=NUCC)

    p, _ = grignard_twice("CCOC=O", "c1ccccc1")
    pick(node, "u8-org-formate", "A formate this time. Ethyl methanoate reacts with excess C₆H₅MgBr, then H₃O⁺.",
         [o("s", p, "diphenylmethanol", "The acyl carbon of a formate carries H. Two phenyls add, so it ends as a secondary alcohol."),
          o("t", "OC(c1ccccc1)(c1ccccc1)c1ccccc1", "triphenylmethanol", "Only two phenyls add, because the third group on that carbon is the formate's H."),
          o("a", "O=Cc1ccccc1", "benzaldehyde", "The aldehyde is only the halfway point. The second phenyl attacks it too.")],
         [p], "s", "A formate ester gives a secondary alcohol with two identical groups. Its acyl carbon carries an H, which stays through both additions.",
         prov("Rule G", CH_DER), lead("CCOC=O", "ethyl formate", "formate + excess C₆H₅MgBr"), level=2, concepts=NUCC)

    target = canon("CCC(C)(O)CC")
    pairs = {"r": (S["meoac"], "CC"), "w": ("CCC(=O)OC", "C"), "x": ("CCC(=O)OCC", "CC")}
    ask(node, "u8-org-retro", "Work out the ester and Grignard pair that makes 3-methylpentan-3-ol.",
        [("r", "Methyl acetate + excess CH₃CH₂MgBr", "The acyl methyl stays put. Both ethyls come from the Grignard."),
         ("w", "Methyl propanoate + excess CH₃MgBr", "This pair gives 2-methylbutan-2-ol, with two methyls and one ethyl."),
         ("x", "Ethyl propanoate + excess CH₃CH₂MgBr", "This pair gives 3-ethylpentan-3-ol, which has three ethyls.")],
        {k: grignard_twice(a, r)[0] == target for k, (a, r) in pairs.items()}, True, "r",
        "The two identical groups came from the Grignard, which leaves the odd one out as the acyl group.",
        prov("Rule G on each pair, compared with the target", CH_DER), lead(target, "3-methylpentan-3-ol", "the target"),
        level=2, concepts=NUCC)

    acidic = has(S["acoh"], "[OX2H]")
    ask(node, "u8-org-acid", "Drop CH₃MgBr into acetic acid and work out what happens first.",
        [("base", "Methane forms and the acid becomes a salt", "The Grignard is a strong base, the O-H acidic. Proton transfer wins before any addition."),
         ("add", "Methyl adds to the C=O", "The Grignard takes the O-H proton first. A carboxylate will not accept a Grignard after that."),
         ("none", "Nothing happens", "Something does happen, fast, because the O-H destroys the Grignard.")],
        {"base": True, "add": False, "none": None}, acidic, "base",
        "A Grignard reagent never survives an O-H. It is a strong base, so proton transfer from the acid wins before any addition can happen.",
        prov("SMARTS for the acidic O-H", CH_ACID, "a Grignard is destroyed by any O-H"), lead(S["acoh"], "acetic acid", "acid + CH₃MgBr"),
        concepts=NUCC, convention="a Grignard is destroyed by any O-H")

    p, _ = grignard_twice(S["gbl"], "C")
    pick(node, "u8-org-lactone", "Oxolan-2-one is an ester in a ring. Give it excess CH₃MgBr, then H₃O⁺.",
         [o("diol", p, "4-methylpentane-1,4-diol", "The ring opens at the acyl carbon, which then takes a second methyl. The old ring O ends as a primary OH."),
          o("ring", "CC1(C)CCCO1", "2,2-dimethyloxolane", "After workup the ring O is an OH. Nothing closes the ring again."),
          o("ket", "CC(=O)CCCO", "5-hydroxypentan-2-one", "The second methyl attacks this ketone too, so it does not survive.")],
         [p], "diol", "A lactone plus excess Grignard gives a diol, since the acyl carbon takes two methyls and becomes an alcohol while the old ring O ends as a second OH.",
         prov("Rule G on the ring ester", CH_DER), lead(S["gbl"], "oxolan-2-one", "lactone + excess CH₃MgBr"), level=2, concepts=NUCC)


# ---------------------------------------------------------------------------
# u8-gilman
# ---------------------------------------------------------------------------

GILMAN_CONV = "a cuprate adds once to an acyl chloride and stops at the ketone"


def node_gilman() -> None:
    node = "u8-gilman"
    k, _ = once(S["phcocl"], "C")
    pick(node, "u8-gil-meet", "Treat benzoyl chloride with (CH₃)₂CuLi.",
         [o("k", k, "1-phenylethan-1-one", "The cuprate's methyl replaces Cl. Cuprates do not add to the ketone, so it stops there."),
          o("t", "CC(C)(O)c1ccccc1", "2-phenylpropan-2-ol", "Excess Grignard would give this alcohol, whereas a cuprate stops after one addition."),
          o("a", "O=Cc1ccccc1", "benzaldehyde", "A cuprate delivers carbon and has no hydride to give.")],
         [k], "k", "Gilman reagents turn acyl chlorides into ketones. A cuprate replaces Cl and does not add to the ketone it makes, so the reaction stops there.",
         prov("Rule G stopped after substitution", CH_DER, GILMAN_CONV), lead(S["phcocl"], "benzoyl chloride", "acyl chloride + (CH₃)₂CuLi"),
         level=0, concepts=NUCC, convention=GILMAN_CONV)

    k, _ = once("CCC(=O)Cl", "CC")
    pick(node, "u8-gil-pent", "Propanoyl chloride reacts with (CH₃CH₂)₂CuLi. Choose the product.",
         [o("k", k, "pentan-3-one", "An ethyl replaces Cl, which puts an ethyl on both sides of the C=O."),
          o("t", "CCC(O)(CC)CC", "3-ethylpentan-3-ol", "That is two additions, the Grignard outcome."),
          o("b", "CCCC(C)=O", "pentan-2-one", "Same formula, but the C=O has moved. The new bond is at the old acyl carbon.")],
         [k], "k", "The ketone's two groups are the acyl group and one group from the cuprate, which here puts an ethyl on each side of the C=O.",
         prov("Rule G stopped after substitution", CH_DER, GILMAN_CONV), lead("CCC(=O)Cl", "propanoyl chloride", "+ (CH₃CH₂)₂CuLi"),
         concepts=NUCC, convention=GILMAN_CONV)

    s = "CCCC(=O)Cl"
    outs = {"cu": once(s, "C")[0], "mg": grignard_twice(s, "C")[0], "lah": lialh4(s)[0]}
    ask(node, "u8-gil-choose", "You need a methyl ketone from butanoyl chloride. Decide which reagent to use.",
        [("cu", "(CH₃)₂CuLi", "The cuprate adds one methyl and stops, which gives pentan-2-one."),
         ("mg", "Excess CH₃MgBr", "The Grignard adds twice and gives the tertiary alcohol."),
         ("lah", "LiAlH₄", "This reagent adds hydride where you want a methyl. The product is butan-1-ol.")],
        {k: bool(co_sites(v)) for k, v in outs.items()}, True, "cu",
        "Use a cuprate for the ketone and a Grignard for the alcohol, because the cuprate adds once and stops while the Grignard goes on to add to the ketone.",
        prov("Rule G and Rule R per reagent; product checked for a ketone C=O", CH_DER, GILMAN_CONV),
        lead(s, "butanoyl chloride", "three reagents"), concepts=NUCC, convention=GILMAN_CONV)

    target = canon("CCC(C)=O")
    pairs = {"x": ("CC(=O)Cl", "C"), "a": ("CCC(=O)Cl", "C"), "b": ("CC(=O)Cl", "CC")}
    ask(node, "u8-gil-retro", "Two of these pairs make butan-2-one. Spot the pair that does not.",
        [("x", "Acetyl chloride + (CH₃)₂CuLi", "That joins two methyls to the C=O and gives propanone, one carbon short."),
         ("a", "Propanoyl chloride + (CH₃)₂CuLi", "This pair works. Ethyl comes from the acyl chloride, methyl from the cuprate."),
         ("b", "Acetyl chloride + (CH₃CH₂)₂CuLi", "This pair works too, because the methyl can come from the acyl chloride, the ethyl from the cuprate.")],
        {k: once(a, r)[0] != target for k, (a, r) in pairs.items()}, True, "x",
        "A ketone has two disconnections, because either side can come from the cuprate.",
        prov("Rule G stopped after substitution, each pair compared with the target", CH_DER, GILMAN_CONV),
        lead(target, "butan-2-one", "the target ketone"), level=2, concepts=NUCC, convention=GILMAN_CONV)

    p, _ = grignard_twice(s, "C")
    pick(node, "u8-gil-vs", "Use excess CH₃MgBr on butanoyl chloride instead of a cuprate.",
         [o("t", p, "2-methylpentan-2-ol", "The Grignard substitutes, then adds to the ketone it made, which puts two methyls on the old acyl carbon."),
          o("k", "CCCC(C)=O", "pentan-2-one", "A cuprate would stop at this ketone, but a Grignard does not."),
          o("s", "CCCC(C)O", "pentan-2-ol", "That has only one methyl, plus an H that came from nowhere.")],
         [p], "t", "The ketone forms while Grignard is still in the flask, and a second methyl adds to it. That gives the tertiary alcohol, which is why chemists use a cuprate to stop at the ketone.",
         prov("Rule G", CH_DER), lead(s, "butanoyl chloride", "acyl chloride + excess CH₃MgBr"), concepts=NUCC)

    cc = "O=C(Cl)C1CCCCC1"
    k, _ = once(cc, "C")
    pick(node, "u8-gil-ring", "Cyclohexanecarbonyl chloride reacts with (CH₃)₂CuLi.",
         [o("k", k, "1-cyclohexylethan-1-one", "Methyl replaces Cl. The ring stays on the other side of the C=O."),
          o("ring", "CC1(C(=O)Cl)CCCCC1", "1-methylcyclohexane-1-carbonyl chloride", "The cuprate attacks the acyl carbon, never the ring."),
          o("ch", "CC1CCCCC1", "methylcyclohexane", "The C=O carbon stays, because the cuprate replaces only Cl.")],
         [k], "k", "The rule is the same on any acyl chloride. The ring sits away from the acyl carbon, so it changes nothing. Cl leaves and R takes its place.",
         prov("Rule G stopped after substitution", CH_DER, GILMAN_CONV), lead(cc, "cyclohexanecarbonyl chloride", "+ (CH₃)₂CuLi"),
         concepts=NUCC, convention=GILMAN_CONV)


# ---------------------------------------------------------------------------
# u8-decarb
# ---------------------------------------------------------------------------

def node_decarb() -> None:
    node = "u8-decarb"
    s = "CC(=O)CC(=O)O"
    got = decarboxylate(s)
    pick(node, "u8-dec-meet", "Warm 3-oxobutanoic acid.",
         [o("k", got[0], "propan-2-one", "The CO₂H sits beta to the ketone C=O, so it leaves as CO₂. The enol left behind tautomerises to propanone."),
          o("acid", S["acoh"], "acetic acid", "The carbon lost is the carboxyl carbon, so the ketone part stays."),
          o("ald", "CCC=O", "propanal", "The C=O stays where the ketone was, on C2.")],
         got, "k", "Beta-keto acids lose CO₂ on gentle heating, because the ketone C=O sits beta to the CO₂H and a six-membered cyclic path is open.",
         prov("Rule D", CH_ALPHA), lead(s, "3-oxobutanoic acid", "β-keto acid, heat"), level=0, concepts=ACIDS)

    # The alpha-keto acid is the misreading the audit (23 Oct, 2a #3) named: a C=O ON the alpha carbon,
    # which the BETA pattern rejects. Its keeping its CO2H is the textbook convention, not an RDKit result.
    three = {"beta": s, "gamma": "CC(=O)CCC(=O)O", "plain": S["buacid"], "alpha": "CC(=O)C(=O)O"}
    pick(node, "u8-dec-which", "Only one of these acids loses CO₂ on gentle heating.",
         [o("beta", three["beta"], "3-oxobutanoic acid", "Its alpha carbon bonds to a second C=O carbon (the ketone sits beta to the CO₂H), so a six-membered cyclic path is available."),
          o("gamma", three["gamma"], "4-oxopentanoic acid", "The ketone is one carbon too far away, so there is no six-membered path."),
          o("plain", three["plain"], "butanoic acid", "This acid has no second C=O at all. Simple acids keep their CO₂H."),
          o("alpha", three["alpha"], "2-oxopropanoic acid", "Here the C=O is on the alpha carbon itself (an alpha-keto acid). The six-membered path needs that C=O one carbon further out, so it keeps its CO₂H.")],
         [k for k in three.values() if decarboxylate(k)], "beta",
         "Only a CO₂H whose alpha carbon bonds to another C=O carbon (a beta-keto acid or a malonic acid) loses CO₂ easily, since that second C=O is what makes the six-membered cyclic path possible.",
         prov("SMARTS for a C=O carbon bonded to the alpha carbon of a CO2H", CH_ALPHA), lead(S["buacid"], "butanoic acid", "four acids, heat"),
         concepts=ACIDS)

    mal = "CC(C(=O)O)C(=O)O"
    got = decarboxylate(mal)
    pick(node, "u8-dec-malonic", "Heat 2-methylpropanedioic acid and see what is left.",
         [o("p", got[0], "propanoic acid", "One CO₂H is beta to the other's C=O, so one leaves as CO₂. The other stays."),
          o("e", "CC", "ethane", "Only one CO₂ is lost, because the second acid has no beta C=O left."),
          o("a", S["acoh"], "acetic acid", "The methyl branch stays, so three carbons remain.")],
         got, "p", "A malonic acid loses one CO₂ to give a substituted acetic acid. One CO₂H is beta to the other's C=O, so one leaves and the other stays.",
         prov("Rule D", CH_ALPHA), lead(mal, "2-methylpropanedioic acid", "malonic acid, heat"), concepts=ACIDS)

    ask(node, "u8-dec-ring", "Decarboxylation runs through a cyclic path. Count the atoms in that ring.",
        [("six", "Six atoms", "Start at the H, then the acid O, the carboxyl C, the alpha C, the ketone C, the ketone O. That is six atoms."),
         ("four", "Four atoms", "Count from the O-H all the way round to the ketone oxygen."),
         ("five", "Five atoms", "That leaves out the H that moves. It is one of the six atoms in the ring.")],
        {"six": 6, "four": 4, "five": 5}, ts_ring(s), "six",
        "Go round from the acid H to the ketone O and you pass six atoms. A beta-keto acid can close that six-membered ring, and the open path is what lets it lose CO₂ so easily.",
        prov("RDKit shortest path from the acid O to the ketone O, plus the H", CH_ALPHA), lead(s, "3-oxobutanoic acid", "the cyclic path"),
        level=2, concepts=ACIDS)

    cands = {"co2": "O=C=O", "co": "[C-]#[O+]", "h2o": "O"}
    ask(node, "u8-dec-gas", "Decarboxylation releases one small molecule. Work out which from the atoms.",
        [("co2", "Carbon dioxide", "The carboxyl carbon leaves with both its oxygens. The atoms balance."),
         ("co", "Carbon monoxide", "That leaves an O behind, but two oxygens go with the carbon."),
         ("h2o", "Water", "No carbon would be lost, yet the product has one fewer.")],
        {k: k for k in cands}, byproduct([s], got_keto(s), cands), "co2",
        "Decarboxylation releases CO₂, since the carboxyl carbon leaves together with both of its oxygens.",
        prov("RDKit atom balance over three candidates", CH_ALPHA), lead(s, "3-oxobutanoic acid", "β-keto acid, heat"), concepts=ACIDS,
        tiles={"co2": oc.small("co2"), "co": oc.small("co"), "h2o": oc.small("water")})

    enol = "C=C(C)O"
    pick(node, "u8-dec-enol", "The first product is prop-1-en-2-ol, an enol. It does not stay that way.",
         [o("k", keto_form(enol), "propan-2-one", "An enol tautomerises, which means its O-H proton moves to carbon, leaving a C=O."),
          o("ol", "CC(C)O", "propan-2-ol", "Tautomerism only moves a proton. It cannot add H₂."),
          o("ald", "CCC=O", "propanal", "The C=O forms on the carbon that held the OH, C2.")],
         [keto_form(enol)], "k", "An enol does not last. Its O-H proton moves to carbon and a C=O forms on C2, the carbon that held the OH, so propanone is what you isolate.",
         prov("RDKit tautomer canonicaliser on the enol", CH_ALPHA), lead(enol, "prop-1-en-2-ol", "the enol"), concepts=ACIDS)

    ring = "O=C1CCCCC1C(=O)O"
    got = decarboxylate(ring)
    pick(node, "u8-dec-ring-acid", "Heating 2-oxocyclohexane-1-carboxylic acid gives one main product.",
         [o("k", got[0], "cyclohexanone", "The CO₂H is on the carbon next to the ring C=O. It leaves as CO₂."),
          o("acid", "OC(=O)C1CCCCC1", "cyclohexanecarboxylic acid", "That has lost the ketone O, whereas heat removes only CO₂."),
          o("ene", "O=C1CCCC=C1", "cyclohex-2-en-1-one", "No H₂ is lost. The alpha carbon takes an H instead.")],
         got, "k", "Ring or chain, a beta-keto acid loses CO₂, since all it needs is the CO₂H on the carbon next to the C=O.",
         prov("Rule D", CH_ALPHA), lead(ring, "2-oxocyclohexane-1-carboxylic acid", "β-keto acid, heat"), level=2, concepts=ACIDS)


def got_keto(s: str) -> list[str]:
    return decarboxylate(s)


# ---------------------------------------------------------------------------
# Side quests
# ---------------------------------------------------------------------------

DCC = "C1CCC(CC1)N=C=NC1CCCCC1"
DCU = "O=C(NC1CCCCC1)NC1CCCCC1"


SALT_CONV = ("an amine and a free carboxylic acid make the ammonium carboxylate salt, not the amide "
             "(corpus board org2-match-acyl-synthesis-jobs: an amine attacking a carboxylic acid directly mostly makes a salt)")


def proton_transfer(acid: str, base: str) -> str:
    """The acid's CO2H proton moves to the base's N: the carboxylate and the ammonium ion, as one salt SMILES."""
    rw = Chem.RWMol(mol(acid + "." + base))
    _, _, oh = sites(acid, ACID)[0]
    n = [a.GetIdx() for a in rw.GetAtoms() if a.GetSymbol() == "N" and a.GetIdx() >= mol(acid).GetNumAtoms()][0]
    for i, charge, dh in ((oh, -1, -1), (n, 1, 1)):
        a = rw.GetAtomWithIdx(i)
        a.SetNumExplicitHs(a.GetTotalNumHs() + dh)
        a.SetNoImplicit(True)
        a.SetFormalCharge(charge)
    m = rw.GetMol()
    Chem.SanitizeMol(m)
    return Chem.MolToSmiles(m)


def node_steglich() -> None:
    node = "u8-steglich"
    mb, _ = fischer(S["phcooh"], "CO")
    pick(node, "u8-ste-meet", "Stir benzoic acid and methanol with DCC and DMAP.",
         [o("mb", mb, "methyl benzoate", "DCC activates the acid so methanol's O can bond to the acyl carbon. You get the same ester Fischer would give, without the strong acid."),
          o("anh", "O=C(OC(=O)c1ccccc1)c1ccccc1", "benzoic anhydride", "Methanol is there to catch the activated acid, so the ester forms."),
          o("anis", "COc1ccccc1", "methoxybenzene", "The acyl carbon stays, because only the OH gets swapped out.")],
         [mb], "mb", "Steglich esterification joins an acid to an alcohol using DCC with DMAP. DCC activates the acid, so the ester forms without strong acid.",
         prov("Rule S, acid OH swapped for the alcohol O", CH_DER), lead(S["phcooh"], "benzoic acid", "+ CH₃OH, DCC, DMAP"), level=0, concepts=NAS)

    pick(node, "u8-ste-dcu", "That esterification uses up DCC. Find what it ends up as.",
         [o("dcu", DCU, "1,3-dicyclohexylurea", "DCC takes up the water the ester releases, turning into the urea DCU, which precipitates."),
          o("dcc", DCC, "N,N'-dicyclohexylcarbodiimide", "This is DCC itself. The reaction consumes it."),
          o("amine", "NC1CCCCC1", "cyclohexanamine", "The C=N bonds become a C=O plus two N-H. The rings stay on N.")],
         [p for p in [DCU] if balances([DCC, "O"], [DCU])], "dcu",
         "DCC plus the elements of water gives DCU. It takes up the water that ester formation releases, which is how it drives the esterification, and the urea it becomes precipitates.",
         prov("RDKit atom balance: DCC plus water against DCU", CH_DER), lead(DCC, "N,N'-dicyclohexylcarbodiimide", "DCC"), concepts=NAS)

    # Audit 23 Oct, 2a #4: the trap the ladder rule used to get wrong, practised alone before DCC fixes it.
    salt = proton_transfer(S["acoh"], "CN")
    wrong_amide, _ = acyl_sub(S["acoh"], nu_of("CN", "[NX3;H2]"), ACID)
    pick(node, "u8-ste-salt", "Mix acetic acid with CH₃NH₂ at room temperature.",
         [o("salt", salt, "methylammonium acetate", "The amine is a base. The acid's O-H reacts fastest, so the proton moves to N to make a salt."),
          o("amd", wrong_amide, "N-methylacetamide", "Acid to amide is downhill, but the amine takes the acid's proton first. The salt needs strong heat or DCC to become the amide."),
          o("est", S["meoac"], "methyl acetate", "No methanol is present. The amine's carbon never ends up on O either.")],
         [salt] if balances([S["acoh"], "CN"], [salt]) and balances([S["acoh"], "CN"], [wrong_amide, "O"]) else None, "salt",
         "A free acid and an amine make a salt first, so the acid needs activation (SOCl₂ or DCC) even to go down.",
         prov("proton moved from the acid O-H to the amine N; RDKit atom balance of salt and of amide plus water", CH_DER, SALT_CONV),
         lead(S["acoh"], "acetic acid", "+ CH₃NH₂, room temperature"), concepts=NAS, convention=SALT_CONV)

    amd, _ = acyl_sub(S["acoh"], nu_of("NCc1ccccc1", "[NX3;H2]"), ACID)
    pick(node, "u8-ste-amide", "Acetic acid and phenylmethanamine again, this time with DCC.",
         [o("amd", amd, "N-benzylacetamide", "The amine's N catches the activated acid, giving an amide. Peptide bonds form the same way."),
          o("salt", "CC(=O)OCc1ccccc1", "benzyl acetate", "There is no benzyl alcohol here. The amine bonds through its N."),
          o("imine", "CC=NCc1ccccc1", "N-benzylethanimine", "An imine needs an aldehyde, but the acid keeps its oxidation level.")],
         [amd], "amd", "With an amine instead of an alcohol, DCC makes an amide. DCC only activates the acid, so whatever nucleophile is there catches it, an amine's N here where an alcohol's O would give the ester.",
         prov("Rule S", CH_DER), lead(S["acoh"], "acetic acid", "+ PhCH₂NH₂, DCC"), concepts=NAS)

    tb, _ = fischer(S["acoh"], "CC(C)(C)O")
    pick(node, "u8-ste-tbu", "Mix acetic acid and 2-methylpropan-2-ol under DCC/DMAP.",
         [o("tb", tb, "tert-butyl acetate", "Steglich is mild, so even a bulky tertiary alcohol forms its ester."),
          o("ene", "C=C(C)C", "2-methylprop-1-ene", "No strong acid is present, so the tertiary alcohol is not dehydrated."),
          o("ib", "CC(=O)OCC(C)C", "2-methylpropyl acetate", "The O stays on the central carbon, since nothing rearranges.")],
         [tb], "tb", "Steglich conditions are mild, which is why they suit acid-sensitive or bulky alcohols. Even a tertiary alcohol forms its ester.",
         prov("Rule S", CH_DER, "Steglich tolerates tertiary alcohols where Fischer fails"), lead(S["acoh"], "acetic acid", "+ (CH₃)₃COH, DCC, DMAP"),
         concepts=NAS, convention="Steglich tolerates tertiary alcohols where Fischer fails")

    cands = {"h2o": "O", "hcl": "Cl", "co2": "O=C=O"}
    ask(node, "u8-ste-water", "DCC turns into DCU. Work out what it picked up from the reaction.",
        [("h2o", "The elements of water", "DCC plus H₂O balances to DCU exactly. That water is what ester formation gives off."),
         ("hcl", "HCl", "There is no chlorine anywhere in the flask."),
         ("co2", "CO₂", "DCU has one carbonyl carbon, which DCC already had.")],
        {k: k for k in cands}, ([k for k, v in cands.items() if balances([DCC, v], [DCU])] + [None])[0]
        if sum(balances([DCC, v], [DCU]) for v in cands.values()) == 1 else None, "h2o",
        "Add H₂O to DCC and the atoms match DCU exactly, so water is what DCC took. Joining the acid to the alcohol gives off that water, and taking it up is how DCC drives the ester to form.",
        prov("RDKit atom balance over three candidates", CH_DER), structure(DCU, "1,3-dicyclohexylurea", "DCU"), concepts=NAS)

    pa, _ = acyl_sub("CCC(=O)O", nu_of("Nc1ccccc1", "[NX3;H2]"), ACID)
    pick(node, "u8-ste-anilide", "Propanoic acid reacts with aniline and DCC. Find what aniline ends up bonded to.",
         [o("amd", pa, "N-phenylpropanamide", "Aniline's N catches the activated acid, which puts the amide on the ring N."),
          o("ring", "CCC(=O)c1ccc(N)cc1", "1-(4-aminophenyl)propan-1-one", "Acylating a ring carbon needs Friedel-Crafts conditions. Here the NH₂ is the nucleophile."),
          o("acid", "CCC(=O)O", "propanoic acid", "DCC makes the acid reactive enough for the amine.")],
         [pa], "amd", "Left alone, aniline would only take the acid's proton and stop at a salt. DCC activates the acid first, so aniline's N can bond to the acyl carbon and the amide ends up on the ring N.",
         prov("Rule S", CH_DER), lead("CCC(=O)O", "propanoic acid", "+ aniline, DCC"), level=2, concepts=NAS)


DZM = "C=[N+]=[N-]"
DZM_CONV = "diazomethane methylates a CO2H but not an alcohol O-H"


def node_diazomethane() -> None:
    node = "u8-diazomethane"
    mb = methylate_acid(S["phcooh"])
    pick(node, "u8-dzm-meet", "Benzoic acid reacts with CH₂N₂. Follow where the new carbon goes.",
         [o("mb", mb, "methyl benzoate", "The acid protonates diazomethane, then the carboxylate takes the CH₃. That makes a methyl ester."),
          o("homo", "OC(=O)Cc1ccccc1", "phenylacetic acid", "CH₂ is not inserted into the chain, because the new CH₃ lands on O."),
          o("tol", "Cc1ccccc1", "toluene", "The carboxyl group stays. Only its H changes, to CH₃.")],
         [mb], "mb", "Diazomethane turns an acid into its methyl ester. The acid protonates CH₂N₂, and the carboxylate left behind takes the CH₃, which pushes out N₂.",
         prov("acid O-H swapped for O-CH3", CH_ACID, DZM_CONV), lead(S["phcooh"], "benzoic acid", "+ CH₂N₂"), level=0, concepts=ACIDS,
         convention=DZM_CONV)

    cands = {"n2": "N#N", "nh3": "N", "h2": "[HH]"}
    ask(node, "u8-dzm-gas", "An acid reacts with CH₂N₂ and a gas bubbles off. Pick the gas.",
        [("n2", "Nitrogen, N₂", "Both N atoms leave as N₂, which is why the reaction is quantitative. It is also why the reaction is dangerous."),
         ("nh3", "Ammonia", "There is not enough H for NH₃, so an N would be left over."),
         ("h2", "Hydrogen", "Both nitrogens would be unaccounted for.")],
        {k: k for k in cands}, byproduct([S["phcooh"], DZM], [mb], cands), "n2",
        "The only byproduct is N₂ gas, since both nitrogens of CH₂N₂ leave together and everything else ends up in the ester.",
        prov("RDKit atom balance over three candidates", CH_ACID),
        # figure() closes the end N up into "NNH2", which is a different molecule, so the lead uses the card drawing.
        {"kind": "structure", "figure": oc.small("diazomethane")["figure"], "name": "CH₂N₂"}, concepts=ACIDS,
        tiles={"n2": oc.small("n2"), "nh3": oc.small("ammonia"), "h2": oc.small("h2")})

    di = methylate_acid(S["succinic"])
    pick(node, "u8-dzm-diacid", "Butanedioic acid has two CO₂H groups, and the CH₂N₂ is in excess.",
         [o("di", di, "dimethyl butanedioate", "Both CO₂H groups pick up a methyl, which gives the diester."),
          o("mono", "COC(=O)CCC(=O)O", "4-methoxy-4-oxobutanoic acid", "With excess reagent both acids react."),
          o("anh", "O=C1CCC(=O)O1", "oxolane-2,5-dione", "Ring closure needs heat. All diazomethane does is methylate.")],
         [di], "di", "With CH₂N₂ in excess there is enough to methylate every CO₂H, so a diacid ends as the diester.",
         prov("every acid O-H swapped for O-CH3", CH_ACID, DZM_CONV), lead(S["succinic"], "butanedioic acid", "+ excess CH₂N₂"),
         concepts=ACIDS, convention=DZM_CONV)

    s = "OCc1ccc(cc1)C(=O)O"
    p = methylate_acid(s)
    pick(node, "u8-dzm-select", "4-(Hydroxymethyl)benzoic acid has two O-H groups. Add one equivalent of CH₂N₂.",
         [o("ester", p, "methyl 4-(hydroxymethyl)benzoate", f"Only the acid O-H, pKa {pk('carboxylic_acid')}, is acidic enough to protonate diazomethane. The alcohol never reacts."),
          o("ether", "COCc1ccc(cc1)C(=O)O", "4-(methoxymethyl)benzoic acid", f"An alcohol O-H, pKa {pk('alcohol')}, is far less acidic and does not react."),
          o("both", "COCc1ccc(cc1)C(=O)OC", "methyl 4-(methoxymethyl)benzoate", "With one equivalent, only the acid reacts.")],
         [p], "ester",
         "Diazomethane picks the acid out of a molecule, because only an O-H that acidic can protonate it. An alcohol O-H is left alone. "
         f"The acid O-H is pKa {pk('carboxylic_acid')} and the alcohol O-H is {pk('alcohol')}. "
         f"That gap of {PKA_TABLE['alcohol'] - PKA_TABLE['carboxylic_acid']:g} units makes the acid about 10^{PKA_TABLE['alcohol'] - PKA_TABLE['carboxylic_acid']:g} times more acidic.",
         prov("acid O-H swapped for O-CH3", CH_ACID, DZM_CONV), lead(s, "4-(hydroxymethyl)benzoic acid", "+ CH₂N₂"), level=2,
         concepts=ACIDS, convention=DZM_CONV,
         brief=f"pKa: carboxylic acid O-H {pk('carboxylic_acid')}, alcohol O-H {pk('alcohol')}.")

    added = carbons(mb) - carbons(S["phcooh"])
    ask(node, "u8-dzm-carbons", "Count the carbons CH₂N₂ adds to an acid.",
        [("one", "One, as the O-CH₃", "The CH₂ picks up the acid's proton and becomes the ester's methyl."),
         ("two", "Two", "Diazomethane has only one carbon."),
         ("zero", "None", "The methyl group of the ester is new.")],
        {"one": 1, "two": 2, "zero": 0}, added, "one",
        "One carbon goes in, and it goes on the oxygen. The CH₂ picks up the acid's proton, which makes it the ester's CH₃.",
        prov("RDKit carbon count before and after", CH_ACID), lead(S["phcooh"], "benzoic acid", "+ CH₂N₂"), concepts=ACIDS)

    ma = methylate_acid(S["acoh"])
    pick(node, "u8-dzm-acetic", "Acetic acid reacts with CH₂N₂. Choose the organic product.",
         [o("ma", ma, "methyl acetate", "CH₃ on the acid O makes the methyl ester."),
          o("ea", S["etoac"], "ethyl acetate", "Diazomethane brings only one carbon. An ethyl ester would need two."),
          o("pa", "CCC(=O)O", "propanoic acid", "The formula is the same, but here the carbon went into the chain. It belongs on O.")],
         [ma], "ma", "Diazomethane makes methyl esters and nothing longer, since the one carbon it carries is all it can give.",
         prov("acid O-H swapped for O-CH3", CH_ACID, DZM_CONV), lead(S["acoh"], "acetic acid", "+ CH₂N₂"), concepts=ACIDS, convention=DZM_CONV)


SN2_CONV = "SN2 works on methyl and primary halides, not tertiary or aryl ones"


def o_alkylate(carboxylate: str, halide: str) -> tuple[str, tuple[str, ...]]:
    """SN2 with the carboxylate O: the acid form's O-H oxygen is the atom that bonds."""
    acid = canon(carboxylate.replace("[O-]", "O"))
    return sn2(halide, nu_of(acid, "[OX2H1][CX3]=O"))


def node_carboxylate_alk() -> None:
    node = "u8-carboxylate-alk"
    bz = "O=C([O-])c1ccccc1"
    p, _ = o_alkylate(bz, "CI")
    pick(node, "u8-cxa-meet", "Benzoate reacts with iodomethane. Choose the product.",
         [o("mb", p, "methyl benzoate", "The carboxylate O attacks CH₃ in an SN2, pushing iodide out. That gives a methyl ester."),
          o("ket", "CC(=O)c1ccccc1", "1-phenylethan-1-one", "The nucleophile is O. The acyl carbon is an electrophile and cannot attack."),
          o("acid", S["phcooh"], "benzoic acid", "Nothing supplies a proton, so the O bonds to the CH₃.")],
         [p], "mb", "Carboxylate plus a methyl or primary halide gives an ester. The negative carboxylate O is the nucleophile, so it attacks the carbon in an SN2 and the halide leaves.",
         prov("SN2 edit with the carboxylate O", CH_ACID, SN2_CONV), lead(bz, "benzoate", "benzoate + CH₃I"), level=0, concepts=SUB,
         convention=SN2_CONV)

    hal = {"p": "CCCCBr", "t": "CC(C)(C)Br", "a": "Brc1ccccc1"}
    kinds = {k: ("aryl" if mol(h).GetAtomWithIdx(match_one(h, "[#6]Br")[0]).GetIsAromatic()
                 else ["methyl", "primary", "secondary", "tertiary"][cdeg(mol(h), match_one(h, "[#6]Br")[0])]) for k, h in hal.items()}
    pick(node, "u8-cxa-halide", "Only one of these halides gives a clean ester with acetate.",
         [o("p", hal["p"], "1-bromobutane", "This halide is primary, so the back side is open for an SN2."),
          o("t", hal["t"], "2-bromo-2-methylpropane", "This halide is tertiary. Three groups block the back side, so no SN2 happens there."),
          o("a", hal["a"], "bromobenzene", "An aryl C-Br cannot be attacked from behind, so no SN2 happens.")],
         [hal[k] for k, v in kinds.items() if v in ("methyl", "primary")], "p",
         "Only methyl and primary halides work. The carboxylate attacks by SN2, which needs an open back side.",
         prov("RDKit degree of the C-Br carbon", CH_ACID, SN2_CONV), lead(S["acetate"], "acetate", "acetate + three halides"),
         concepts=SUB, convention=SN2_CONV)

    p, _ = o_alkylate(S["acetate"], "BrCc1ccccc1")
    pick(node, "u8-cxa-benzyl", "Acetate reacts with (bromomethyl)benzene. Follow where the O ends up.",
         [o("ba", p, "benzyl acetate", "The O bonds to the CH₂ as bromide leaves."),
          o("ket", "CC(=O)Cc1ccccc1", "1-phenylpropan-2-one", "A C-C bond would need a carbon nucleophile. Acetate attacks through O."),
          o("pa", "CC(=O)Oc1ccccc1", "phenyl acetate", "The O lands on the CH₂, because that is the carbon holding the bromide.")],
         [p], "ba", "It is the same SN2 with a different halide. The CH₂Br carbon is primary, so its back side is open, and the O bonds there as bromide leaves.",
         prov("SN2 edit with the carboxylate O", CH_ACID, SN2_CONV), lead("BrCc1ccccc1", "(bromomethyl)benzene", "+ acetate"), concepts=SUB,
         convention=SN2_CONV)

    p, rest = o_alkylate(S["acetate"], "CCBr")
    cands = {"br": "[Br-]", "hbr": "Br", "br2": "BrBr"}
    ask(node, "u8-cxa-leaving", "Acetate attacks bromoethane. Say what leaves.",
        [("br", "Bromide ion", "The C-Br electrons go with Br, so it leaves as Br⁻. Atoms balance. So does charge."),
         ("hbr", "HBr", "No H is lost from either partner, so HBr cannot form."),
         ("br2", "Br₂", "Bromoethane holds only one Br, and Br₂ would need two.")],
        {k: k for k in cands}, byproduct([S["acetate"], "CCBr"], [p], cands), "br",
        "The halide leaves as its anion, since the electrons of the C-Br bond go with bromine.",
        prov("RDKit atom and charge balance", CH_ACID), lead("CCBr", "bromoethane", "acetate + bromoethane"), concepts=SUB)

    on_o = has(p, "[CX3](=O)O[CH2]C")
    ask(node, "u8-cxa-which", "Acetate bonds to the ethyl group through one of its atoms.",
        [("o", "A carboxylate oxygen", "The negative charge sits on the oxygens, so an O is the nucleophile."),
         ("c", "The carbonyl carbon", "The carbonyl carbon is an electrophile, so it cannot be the atom that attacks."),
         ("me", "The methyl carbon", "The methyl carbon has no lone pair to share.")],
        {"o": True, "c": False, "me": None}, on_o, "o",
        "Carboxylate alkylation is O-alkylation. The negative charge sits on the oxygens, which makes an O the nucleophile.",
        prov("SMARTS on the SN2 product", CH_ACID), lead(S["acetate"], "acetate", "acetate + CH₃CH₂Br"), concepts=SUB)

    s = "[O-]C(=O)CCCBr"
    m = mol(s)
    rw = Chem.RWMol(m)
    c, x = match_one(s, "[CX4]-Br")
    on = match_one(s, "[OX1-]")[0]
    rw.RemoveBond(c, x)
    rw.AddBond(on, c, SINGLE)
    rw.GetAtomWithIdx(on).SetFormalCharge(0)
    rw.GetAtomWithIdx(x).SetFormalCharge(-1)
    lac, _ = split(rw, c)
    pick(node, "u8-cxa-ring", "4-Bromobutanoate cyclises in an SN2. Find the ring that closes.",
         [o("lac", lac, "oxolan-2-one", "The carboxylate O attacks its own CH₂Br, which closes a five-membered ring ester, a lactone."),
          o("thf", "C1CCOC1", "oxolane", "The C=O stays, because only the C-Br bond changes."),
          o("cpa", "OC(=O)C1CC1", "cyclopropanecarboxylic acid", "That would need a carbon nucleophile, but the O is what attacks.")],
         [lac], "lac", "Intramolecular O-alkylation makes a lactone. The carboxylate O attacks the CH₂Br on its own chain, which closes a five-membered ring ester.",
         prov("SN2 edit inside one molecule", CH_ACID, SN2_CONV), lead(s, "4-bromobutanoate", "intramolecular SN2"), level=2, concepts=SUB,
         convention=SN2_CONV)


WEIN = "CON(C)C(=O)c1ccccc1"
WEIN_CONV = "a Weinreb amide takes one organometallic or hydride and stops at the ketone or aldehyde"


def node_weinreb() -> None:
    node = "u8-weinreb"
    w, _ = acyl_sub(S["phcocl"], nu_of("CNOC", "[NX3;H1]"))
    pick(node, "u8-wei-meet", "Benzoyl chloride and CH₃NHOCH₃ make a Weinreb amide.",
         [o("w", w, "N-methoxy-N-methylbenzamide", "The N bonds to the acyl carbon as Cl leaves. That N still carries its OCH₃ plus a CH₃, which makes this a Weinreb amide."),
          o("est", S["phcoome"], "methyl benzoate", "The OCH₃ oxygen already has two partners, N plus CH₃, so it cannot hand an OCH₃ to the acyl carbon. The N-H is the only nucleophile, which is why the amide forms."),
          o("nm", "CNC(=O)c1ccccc1", "N-methylbenzamide", "The N keeps its OCH₃, since nothing here removes it.")],
         [w], "w", "A Weinreb amide is an N-methoxy-N-methyl amide. It forms like any amide from an acyl chloride, because its N-H is the nucleophile, bonding to the acyl carbon as Cl leaves.",
         prov("Rule S", CH_DER), lead(S["phcocl"], "benzoyl chloride", "+ CH₃NHOCH₃"), level=0, concepts=NAS)

    k, rest = once(WEIN, "C")
    pick(node, "u8-wei-ketone", "Add CH₃MgBr to that Weinreb amide, then H₃O⁺.",
         [o("k", k, "1-phenylethan-1-one", "One methyl adds. A chelate holds the intermediate until workup, which releases the ketone."),
          o("t", "CC(C)(O)c1ccccc1", "2-phenylpropan-2-ol", "An ester would end here, but the Weinreb amide stops after one addition."),
          o("a", "O=Cc1ccccc1", "benzaldehyde", "The Grignard adds a methyl and has no hydride to give.")],
         [k], "k", "Weinreb amide plus Grignard gives a ketone, because a chelate holds the intermediate after one addition and only workup releases the C=O.",
         prov("Rule G stopped after substitution", CH_DER, WEIN_CONV), lead(WEIN, "N-methoxy-N-methylbenzamide", "+ CH₃MgBr"),
         concepts=NUCC, convention=WEIN_CONV)

    got = dibal(WEIN)
    pick(node, "u8-wei-aldehyde", "Give that Weinreb amide one DIBAL-H instead, then H₃O⁺.",
         [o("a", [g for g in got if acyl_class(g) == "none" and "c1" in g][0], "benzaldehyde", "One hydride adds and stops. Workup then releases the aldehyde."),
          o("alc", "OCc1ccccc1", "phenylmethanol", "That takes two hydrides. The Weinreb amide stops after one."),
          o("amine", "CN(OC)Cc1ccccc1", "N-methoxy-N-methyl-1-phenylmethanamine", "That would remove the C=O oxygen, as LiAlH₄ does to an ordinary amide.")],
         got, "a", "Weinreb amide plus hydride gives an aldehyde. The same chelate that stops a Grignard holds the intermediate after one hydride, so workup releases the aldehyde.",
         prov("Rule R with DIBAL-H on the Weinreb amide", CH_DER, WEIN_CONV), lead(WEIN, "N-methoxy-N-methylbenzamide", "+ DIBAL-H"),
         concepts=RED, convention=WEIN_CONV)

    _, rest = once(WEIN, "C")
    pick(node, "u8-wei-out", "That ketone forms and an amine comes off. Name the amine.",
         [o("ho", rest[0], "N-methoxymethanamine", "The whole N(OCH₃)CH₃ group leaves, then picks up an H."),
          o("mea", "CN", "methanamine", "The OCH₃ stays on the N, so the amine leaves as one piece."),
          o("hy", "CON", "O-methylhydroxylamine", "The N keeps its CH₃ as well as the OCH₃.")],
         list(rest), "ho", "The Weinreb N group leaves intact, since the whole N(OCH₃)CH₃ comes off the acyl carbon and picks up an H.",
         prov("Rule S leaving fragment", CH_DER), lead(WEIN, "N-methoxy-N-methylbenzamide", "Weinreb amide + CH₃MgBr"), concepts=NAS)

    subs = {"w": WEIN, "e": S["phcoome"], "c": S["phcocl"]}
    stops = {k: bool(co_sites(excess_grignard(v, "C"))) for k, v in subs.items()}
    ask(node, "u8-wei-choose", "Each of these gets excess CH₃MgBr. Only one still gives a ketone.",
        [("w", "The Weinreb amide", "Its chelated intermediate does not collapse until workup, so the ketone never meets the Grignard."),
         ("e", "Methyl benzoate", "The ketone forms in the flask while Grignard is still there. A second addition then gives a tertiary alcohol."),
         ("c", "Benzoyl chloride", "Here too the ketone appears in the flask, where a second Grignard turns it into a tertiary alcohol.")],
        stops, True, "w",
        "Only the Weinreb amide protects the ketone from a second addition. Its chelated intermediate does not collapse until workup, which means the ketone never sees the Grignard.",
        prov("Rule G per substrate, with the Weinreb stop", CH_DER, WEIN_CONV), lead(WEIN, "N-methoxy-N-methylbenzamide", "three substrates"),
        level=2, concepts=NUCC, convention=WEIN_CONV)

    target = canon("CCC(=O)c1ccccc1")
    pairs = {"x": ("CON(C)C(C)=O", "c1ccccc1"), "a": (WEIN, "CC"), "b": ("CCC(=O)N(C)OC", "c1ccccc1")}
    ask(node, "u8-wei-retro", "Two of these pairs make 1-phenylpropan-1-one. One fails.",
        [("x", "Weinreb acetamide + C₆H₅MgBr", "This pair gives 1-phenylethan-1-one, because the acyl part is only two carbons."),
         ("a", "Weinreb benzamide + CH₃CH₂MgBr", "The amide supplies the phenyl, the Grignard the ethyl, so this pair works."),
         ("b", "Weinreb propanamide + C₆H₅MgBr", "This pair works too, because the amide can carry the ethyl instead, leaving the phenyl to the Grignard.")],
        {k: once(a, r)[0] != target for k, (a, r) in pairs.items()}, True, "x",
        "Either side of the ketone can come from the Grignard, so two pairs work, as long as the other side arrives as the acyl part with all of its carbons.",
        prov("Rule G stopped after substitution, each pair compared with the target", CH_DER, WEIN_CONV),
        lead(target, "1-phenylpropan-1-one", "the target ketone"), level=2, concepts=NUCC, convention=WEIN_CONV)


NAB_CONV = "NaBH4 reduces aldehydes and ketones but not esters, amides, acids or nitriles"


def node_nabh4() -> None:
    node = "u8-nabh4"
    s = "COC(=O)CC(C)=O"
    p = nabh4(s)
    pick(node, "u8-nab-meet", "Methyl 3-oxobutanoate has a ketone and an ester. NaBH₄ reduces one of them.",
         [o("ol", p, "methyl 3-hydroxybutanoate", "NaBH₄ reduces the ketone but leaves the ester alone."),
          o("diol", "CC(O)CCO", "butane-1,3-diol", "That reduces both groups, the LiAlH₄ result."),
          o("ald", "CC(=O)CC=O", "3-oxobutanal", "NaBH₄ cannot touch the ester at all, so no aldehyde forms from it.")],
         [p], "ol", "NaBH₄ is a mild hydride. An ester sits too low on the ladder for it, so only the ketone becomes an alcohol.",
         prov("Rule R with NaBH4", CH_DER, NAB_CONV), lead(s, "methyl 3-oxobutanoate", "keto ester + NaBH₄"), level=0, concepts=RED,
         convention=NAB_CONV)

    s = "CC(=O)c1ccc(cc1)C(N)=O"
    p = nabh4(s)
    pick(node, "u8-nab-amide", "Treat 4-acetylbenzamide with NaBH₄.",
         [o("ol", p, "4-(1-hydroxyethyl)benzamide", "The ketone becomes a secondary alcohol, while the amide is far too unreactive for NaBH₄."),
          o("amine", "CC(=O)c1ccc(CN)cc1", "1-[4-(aminomethyl)phenyl]ethan-1-one", "That reduces the amide and spares the ketone, the reverse of NaBH₄'s choice."),
          o("both", "CC(O)c1ccc(CN)cc1", "1-[4-(aminomethyl)phenyl]ethan-1-ol", "That is LiAlH₄ on both groups.")],
         [p], "ol", "Amides survive NaBH₄ because they are far too unreactive for it. Only the ketone changes.",
         prov("Rule R with NaBH4", CH_DER, NAB_CONV), lead(s, "4-acetylbenzamide", "+ NaBH₄"), concepts=RED, convention=NAB_CONV)

    s = "O=Cc1ccc(cc1)C(=O)O"
    p = nabh4(s)
    pick(node, "u8-nab-acid", "4-Formylbenzoic acid reacts with NaBH₄, then H₃O⁺.",
         [o("ol", p, "4-(hydroxymethyl)benzoic acid", "The aldehyde becomes CH₂OH. The acid stays as it was."),
          o("ald", "O=Cc1ccc(CO)cc1", "4-(hydroxymethyl)benzaldehyde", "That reduces the acid and keeps the aldehyde, the opposite of what NaBH₄ does."),
          o("diol", "OCc1ccc(CO)cc1", "[4-(hydroxymethyl)phenyl]methanol", "Reducing the acid as well takes LiAlH₄.")],
         [p], "ol", "Acids survive NaBH₄, since it reduces only aldehydes and ketones. The aldehyde goes to CH₂OH.",
         prov("Rule R with NaBH4", CH_ACID, NAB_CONV), lead(s, "4-formylbenzoic acid", "+ NaBH₄"), concepts=RED, convention=NAB_CONV)

    s = "N#CC1CCC(=O)CC1"
    p = nabh4(s)
    pick(node, "u8-nab-nitrile", "Add NaBH₄ to 4-oxocyclohexane-1-carbonitrile.",
         [o("ol", p, "4-hydroxycyclohexane-1-carbonitrile", "The ring ketone becomes CH-OH. The nitrile is left alone."),
          o("amine", "NCC1CCC(=O)CC1", "4-(aminomethyl)cyclohexan-1-one", "Reducing C≡N needs LiAlH₄."),
          o("ane", "N#CC1CCCCC1", "cyclohexanecarbonitrile", "NaBH₄ adds hydride to C=O without removing the oxygen.")],
         [p], "ol", "Nitriles survive NaBH₄ too, which leaves the ring ketone as the only group it can reduce.",
         prov("Rule R with NaBH4", CH_ACID, NAB_CONV), lead(s, "4-oxocyclohexane-1-carbonitrile", "+ NaBH₄"), level=2, concepts=RED,
         convention=NAB_CONV)

    groups = {"ester": "COC(C)=O", "ketone": "CC(C)=O", "ald": "CC=O"}
    untouched = {k: canon(nabh4(v)) == canon(v) for k, v in groups.items()}
    ask(node, "u8-nab-group", "NaBH₄ leaves one of these groups alone. Spot it.",
        [("ester", "An ester", "The ester sits too low on the ladder for a mild hydride."),
         ("ketone", "A ketone", "NaBH₄ takes a ketone to a secondary alcohol."),
         ("ald", "An aldehyde", "Aldehydes react with NaBH₄ fastest of all.")],
        untouched, True, "ester",
        "NaBH₄ is for aldehydes and ketones only, because an ester sits too low on the ladder for a mild hydride.",
        prov("Rule R with NaBH4 on each group", CH_DER, NAB_CONV), lead("COC(C)=O", "methyl acetate", "three carbonyls + NaBH₄"),
        concepts=RED, convention=NAB_CONV)

    s = "COC(=O)CC(C)=O"
    got = [g for g in lialh4(s) if g != "CO"]
    pick(node, "u8-nab-lah", "Now give methyl 3-oxobutanoate LiAlH₄ in place of NaBH₄.",
         [o("diol", got[0], "butane-1,3-diol", "LiAlH₄ reduces both groups. The ketone goes to CH-OH, the ester to CH₂OH."),
          o("ol", "COC(=O)CC(C)O", "methyl 3-hydroxybutanoate", "NaBH₄ would stop here, but LiAlH₄ takes the ester too."),
          o("acid", "CC(O)CC(=O)O", "3-hydroxybutanoic acid", "Hydride attacks the ester here. Water plays no part.")],
         got, "diol", "Swap NaBH₄ for LiAlH₄ and the ester goes too, since LiAlH₄ reduces both groups, the ketone to CH-OH and the ester to CH₂OH.",
         prov("Rule R with LiAlH4", CH_DER, LAH_CONV), lead(s, "methyl 3-oxobutanoate", "keto ester + LiAlH₄"), concepts=RED,
         convention=LAH_CONV)


def node_hvz() -> None:
    node = "u8-hvz"
    s = "CCC(=O)O"
    got = hvz(s)
    pick(node, "u8-hvz-meet", "Propanoic acid takes Br₂ and PBr₃, then H₂O. Work out where the Br goes.",
         [o("a", got[0], "2-bromopropanoic acid", "Br replaces one H on the alpha carbon, next to the C=O. The acid comes back on workup."),
          o("b", "OC(=O)CCBr", "3-bromopropanoic acid", "HVZ brominates the carbon next to the carbonyl, which is the alpha carbon. The end carbon never reacts."),
          o("c", "CCC(=O)Br", "propanoyl bromide", "The acyl bromide forms along the way, but water turns it back into the acid.")],
         got, "a", "HVZ puts one Br on the alpha carbon of an acid. It lands next to the C=O because the reaction runs through the enol of the acyl bromide, and the acid group comes back on workup.",
         prov("Rule D (HVZ): an alpha C-H swapped for C-Br", CH_ALPHA), lead(s, "propanoic acid", "1. Br₂, PBr₃  2. H₂O"), level=0, concepts=ACIDS)

    three = {"piv": "CC(C)(C)C(=O)O", "but": S["buacid"], "iso": "CC(C)C(=O)O"}
    pick(node, "u8-hvz-none", "HVZ cannot brominate one of these acids. Find it.",
         [o("piv", three["piv"], "2,2-dimethylpropanoic acid", "Its alpha carbon carries three methyls and no H, so there is nothing to replace."),
          o("but", three["but"], "butanoic acid", "Its alpha carbon is a CH₂, which has H to swap."),
          o("iso", three["iso"], "2-methylpropanoic acid", "Its alpha carbon still carries one H.")],
         [v for v in three.values() if not hvz(v)], "piv",
         "Without an alpha H there is no HVZ, since the Br has to replace an H on that carbon and here there is none.",
         prov("RDKit H count on the alpha carbon", CH_ALPHA), lead(S["buacid"], "butanoic acid", "three acids, Br₂/PBr₃"), concepts=ACIDS)

    br = got[0]
    ala, _ = sn2(br, "[*]N")
    pick(node, "u8-hvz-amino", "Leave 2-bromopropanoic acid in excess NH₃.",
         [o("ala", ala, "2-aminopropanoic acid", "NH₃ displaces bromide at the alpha carbon, which gives an amino acid, alanine."),
          o("amd", "CC(Br)C(N)=O", "2-bromopropanamide", "The alpha C-Br is the target here, an SN2. The acid stays."),
          o("ol", "CC(O)C(=O)O", "2-hydroxypropanoic acid", "That needs water or hydroxide as the nucleophile.")],
         [ala], "ala", "The alpha bromide is a handle for SN2, and here that SN2 makes an amino acid. NH₃ displaces bromide at the alpha carbon, which puts NH₂ where the Br was.",
         prov("SN2 edit on the HVZ product", CH_ALPHA), lead(br, "2-bromopropanoic acid", "+ excess NH₃"), level=2, concepts=SUB)

    ask(node, "u8-hvz-where", "HVZ adds one Br to butanoic acid. Say which carbon takes it.",
        [("alpha", "C2, next to the C=O", "HVZ works through the enol of the acyl bromide, which reacts at the alpha carbon."),
         ("c1", "C1, the carbonyl carbon", "C1 already has three bonds to O plus one to C. Br sits on C1 only in the acyl bromide intermediate."),
         ("end", "C4, the far end", "That is radical chemistry, whereas HVZ is selective for the alpha carbon.")],
        {"alpha": True, "c1": False, "end": None}, has(hvz(S["buacid"])[0], "Br[CX4][CX3](=O)[OX2H]"),
        "alpha", "HVZ brominates the alpha carbon only, because it works through the enol of the acyl bromide and that enol reacts at the alpha carbon.",
        prov("Rule D (HVZ) product read by SMARTS", CH_ALPHA), lead(S["buacid"], "butanoic acid", "butanoic acid + Br₂, PBr₃"), concepts=ACIDS)

    pa = "OC(=O)Cc1ccccc1"
    got = hvz(pa)
    pick(node, "u8-hvz-phenyl", "Run an HVZ on phenylacetic acid (Br₂ and PBr₃, then H₂O).",
         [o("a", got[0], "2-bromo-2-phenylacetic acid", "The CH₂ between the ring and the C=O is the alpha carbon. Br goes there."),
          o("ring", "OC(=O)Cc1ccc(Br)cc1", "2-(4-bromophenyl)acetic acid", "Ring bromination needs FeBr₃. HVZ targets the alpha carbon."),
          o("ab", "O=C(Br)Cc1ccccc1", "2-phenylacetyl bromide", "Water at the end returns the acid.")],
         got, "a", "The CH₂ between the ring and the C=O is the alpha carbon, and the enol of the acyl bromide reacts there. The ring would need FeBr₃ to pick up a Br, so it stays as it was.",
         prov("Rule D (HVZ)", CH_ALPHA), lead(pa, "phenylacetic acid", "1. Br₂, PBr₃  2. H₂O"), concepts=ACIDS)

    ask(node, "u8-hvz-stereo", "HVZ makes 2-bromopropanoic acid. Decide what that means for its stereochemistry.",
        [("rac", "Racemic", "The new stereocentre forms from achiral starting materials, so both enantiomers form equally."),
         ("one", "One enantiomer", "Nothing chiral is in the flask to favour one."),
         ("none", "No stereocentre", "C2 carries four different groups (H, Br, CH₃, CO₂H), so it is a stereocentre.")],
        {"rac": ("racemic", 1), "one": ("single", 1), "none": ("racemic", 0)}, outcome(br, s), "rac",
        "Achiral starting materials give a racemic product, so the new stereocentre forms as both enantiomers in equal amounts.",
        prov("RDKit stereocentre count; reactants achiral", CH_ALPHA), lead(s, "propanoic acid", "propanoic acid + Br₂, PBr₃"),
        level=2, concepts=ACIDS)


def node_kolbe() -> None:
    node = "u8-kolbe-e"
    p = kolbe(S["acoh"], S["acoh"])
    pick(node, "u8-kol-meet", "Run a Kolbe electrolysis on acetate.",
         [o("e", p, "ethane", "Each acetate loses CO₂ to give a methyl radical. Two methyls join to make ethane."),
          o("m", "CCCC", "butane", "Two methyls give two carbons, whereas butane would need two ethyls."),
          o("pr", "CCC", "propane", "Two methyls make two carbons. Propane needs a third.")],
         [p], "e", "In a Kolbe electrolysis two R-CO₂⁻ give R-R and two CO₂. Each carboxylate loses CO₂ to leave an R radical, so the product is two of those radicals joined.",
         prov("Rule D (Kolbe): R-R after both carboxyl carbons leave", CH_ACID), lead(S["acetate"], "acetate", "acetate, electrolysis"),
         level=0, concepts=ACIDS)

    p = kolbe("CCC(=O)O", "CCC(=O)O")
    pick(node, "u8-kol-prop", "Electrolyse propanoate.",
         [o("b", p, "butane", "Two ethyl radicals join, which makes four carbons."),
          o("h", "CCCCCC", "hexane", "Each propanoate loses its carboxyl carbon first, so the radicals that join are two ethyls."),
          o("e", "CC", "ethane", "Two ethyls join, so the chain doubles.")],
         [p], "b", "The R groups double while the carboxyl carbons leave, so two ethyls from propanoate make a four-carbon chain.",
         prov("Rule D (Kolbe)", CH_ACID), lead("CCC(=O)[O-]", "propanoate", "propanoate, electrolysis"), concepts=ACIDS)

    a, b = S["acoh"], "CCC(=O)O"
    mix = sorted({kolbe(a, a), kolbe(a, b), kolbe(b, b)})
    ask(node, "u8-kol-mixed", "Electrolyse acetate and propanoate in one cell. Name everything that comes out.",
        [("all", "Ethane + propane + butane", "The two kinds of radical pair at random, so all three pairings happen (methyl-methyl, methyl-ethyl, ethyl-ethyl)."),
         ("cross", "Propane only", "Nothing makes the radicals pick a partner of the other kind."),
         ("homo", "Ethane and butane only", "A methyl radical can also meet an ethyl, which gives propane.")],
        {"all": sorted([canon("CC"), canon("CCC"), canon("CCCC")]), "cross": [canon("CCC")], "homo": sorted([canon("CC"), canon("CCCC")])},
        mix, "all", "A mixed Kolbe gives a statistical mixture, because the two kinds of radical pair up at random.",
        prov("Rule D (Kolbe) on every pairing", CH_ACID), lead("CCC(=O)[O-]", "propanoate", "acetate + propanoate"), level=2, concepts=ACIDS)

    def atoms_no_charge(smis: list[str]) -> dict[str, int]:
        return {k: v for k, v in atoms_of(smis).items() if k != "charge"}
    cands = {"co2": "O=C=O.O=C=O", "co": "[C-]#[O+].[C-]#[O+].O.O", "h2o": "O.O"}
    hits = [k for k, v in cands.items() if atoms_no_charge([S["acoh"], S["acoh"]]) == atoms_no_charge([kolbe(S["acoh"], S["acoh"]), v, "[HH]"])]
    ask(node, "u8-kol-gas", "At the anode, each carboxylate gives off the same gas.",
        [("co2", "Carbon dioxide", "The carboxyl carbon leaves with both oxygens as CO₂."),
         ("co", "Carbon monoxide", "That leaves an oxygen behind with nowhere to go."),
         ("h2o", "Water", "No carbon would be lost, but the product has fewer carbons.")],
        {k: k for k in cands}, hits[0] if len(hits) == 1 else None, "co2",
        "Kolbe loses one CO₂ per carboxylate, since the carboxyl carbon leaves with both of its oxygens.",
        prov("RDKit atom balance for two acetic acids against ethane, H2 at the cathode and each candidate", CH_ACID),
        lead(S["acetate"], "acetate", "acetate at the anode"), concepts=ACIDS,
        tiles={"co2": oc.small("co2"), "co": oc.small("co"), "h2o": oc.small("water")})

    p = kolbe("CCCCC(=O)O", "CCCCC(=O)O")
    ask(node, "u8-kol-count", "Pentanoate goes through Kolbe electrolysis. Count the carbons in the product.",
        [("eight", "Eight", "Each pentanoate loses one carbon as CO₂, which leaves butyl. Two butyls make eight carbons."),
         ("ten", "Ten", "The carboxyl carbons leave, so each of the two pentanoates brings only four."),
         ("four", "Four", "The radicals join in pairs, so the count doubles.")],
        {"eight": 8, "ten": 10, "four": 4}, carbons(p), "eight",
        "Each pentanoate loses its carboxyl carbon as CO₂ and is left as a four-carbon radical. The radicals join in pairs, so the product has eight carbons.",
        prov("RDKit carbon count of the Kolbe product", CH_ACID), lead("CCCCC(=O)[O-]", "pentanoate", "pentanoate, electrolysis"), concepts=ACIDS)

    p = kolbe("OC(=O)C1CCCCC1", "OC(=O)C1CCCCC1")
    pick(node, "u8-kol-ring", "Run cyclohexanecarboxylate through Kolbe electrolysis.",
         [o("bi", p, "1,1'-bi(cyclohexane)", "Each ring loses its CO₂, leaving two ring radicals that join by one bond."),
          o("ch", "C1CCCCC1", "cyclohexane", "The radicals join each other rather than picking up H."),
          o("me", "CC1CCCCC1", "methylcyclohexane", "The carboxyl carbon leaves as CO₂. It does not stay behind as a methyl.")],
         [p], "bi", "Kolbe joins any two R groups, rings included, since all it needs is the radical left when CO₂ goes. Here the two ring radicals join through one new bond.",
         prov("Rule D (Kolbe)", CH_ACID), lead("[O-]C(=O)C1CCCCC1", "cyclohexanecarboxylate", "electrolysis"), level=2, concepts=ACIDS)


def node_hunsdiecker() -> None:
    node = "u8-hunsdiecker"
    s = S["buacid"]
    p = hunsdiecker(s)
    pick(node, "u8-hun-meet", "Treat silver butanoate with Br₂. Work out where the Br ends up.",
         [o("p", p, "1-bromopropane", "The carboxyl carbon leaves as CO₂, with Br taking its place, so the chain is one carbon shorter."),
          o("b", "CCCCBr", "1-bromobutane", "The carboxyl carbon does not stay, since the chain loses it."),
          o("hvz", "CCC(Br)C(=O)O", "2-bromobutanoic acid", "That is the HVZ product, whereas Hunsdiecker removes the CO₂H.")],
         [p], "p", "In a Hunsdiecker reaction RCO₂Ag and Br₂ give R-Br. The carboxyl carbon leaves as CO₂ and Br goes where it was, so the chain is one carbon shorter.",
         prov("Rule D (Hunsdiecker): Br where the carboxyl carbon was", CH_ACID), lead("CCCC(=O)[O-]", "butanoate", "silver butanoate + Br₂"),
         level=0, concepts=ACIDS)

    ask(node, "u8-hun-count", "A Hunsdiecker reaction changes the carbon count. Say how.",
        [("minus", "One fewer carbon", "The carboxyl carbon leaves as CO₂."),
         ("same", "No change", "The CO₂H carbon is lost, so the count drops."),
         ("plus", "One more carbon", "Nothing here adds carbon. The only change in carbon count is the CO₂ that leaves.")],
        {"minus": -1, "same": 0, "plus": 1}, carbons(p) - carbons(s), "minus",
        "The product is one carbon shorter every time, because the carboxyl carbon leaves as CO₂.",
        prov("RDKit carbon count before and after", CH_ACID), lead("CCCC(=O)[O-]", "butanoate", "silver butanoate + Br₂"), concepts=ACIDS)

    salt = "CCCC(=O)O[Ag]"
    cands = {"co2": "O=C=O.Br[Ag]", "co": "[C-]#[O+].O[Ag]", "hbr": "Br.O=C=O"}
    ask(node, "u8-hun-byproducts", "Silver butanoate reacts with Br₂. Name the byproducts.",
        [("co2", "CO₂ and AgBr", "The carboxyl group leaves as CO₂. Silver ends up with the second bromine."),
         ("co", "CO and silver hydroxide", "Neither oxygen of the carboxyl is left behind on silver."),
         ("hbr", "HBr and CO₂", "There is no H to lose here. Silver also has to go somewhere.")],
        {k: k for k in cands}, byproduct([salt, "BrBr"], [p], cands), "co2",
        "CO₂ and AgBr are the byproducts. The carboxyl group leaves as CO₂ and silver takes the second bromine, which leaves the alkyl bromide as the product.",
        prov("RDKit atom balance over three candidates", CH_ACID), lead("CCCC(=O)[O-]", "butanoate", "silver butanoate + Br₂"), concepts=ACIDS)

    ring = "OC(=O)C1CCCCC1"
    p2 = hunsdiecker(ring)
    pick(node, "u8-hun-ring", "Silver cyclohexanecarboxylate reacts with Br₂.",
         [o("br", p2, "bromocyclohexane", "The CO₂H carbon leaves. Br bonds to the ring carbon that held it."),
          o("bm", "BrCC1CCCCC1", "(bromomethyl)cyclohexane", "That keeps the carboxyl carbon as CH₂, but it is lost as CO₂."),
          o("acid", "OC(=O)C1(Br)CCCCC1", "1-bromocyclohexane-1-carboxylic acid", "That is HVZ, which keeps the acid.")],
         [p2], "br", "The same rule holds on a ring, because the reaction only touches the carboxyl carbon. It leaves as CO₂, and Br bonds to the ring carbon that held it.",
         prov("Rule D (Hunsdiecker)", CH_ACID), lead("[O-]C(=O)C1CCCCC1", "cyclohexanecarboxylate", "the silver salt + Br₂"), concepts=ACIDS)

    target = canon("CCCCBr")
    opts = {"pent": "CCCCC(=O)O", "but": S["buacid"], "hex": "CCCCCC(=O)O"}
    ask(node, "u8-hun-retro", "Work out which acid's silver salt gives 1-bromobutane.",
        [("pent", "Pentanoic acid", "Five carbons go in. Losing the carboxyl carbon leaves four, with Br on the end."),
         ("but", "Butanoic acid", "This acid gives 1-bromopropane, which is one carbon too few."),
         ("hex", "Hexanoic acid", "This acid gives 1-bromopentane, which is one carbon too many.")],
        {k: hunsdiecker(v) == target for k, v in opts.items()}, True, "pent",
        "Work backwards by adding one carbon as CO₂H where the Br is, because the forward reaction removed exactly that carbon.",
        prov("Rule D (Hunsdiecker) on each, compared with the target", CH_ACID), lead(target, "1-bromobutane", "the target"),
        level=2, concepts=ACIDS)

    changes = {"huns": carbons(hunsdiecker(s)) - carbons(s), "hvz": carbons(hvz(s)[0]) - carbons(s)}
    ask(node, "u8-hun-vs", "Both use Br₂ on an acid. Find what Hunsdiecker does that HVZ does not.",
        [("lose", "Removes the CO₂H carbon", "Hunsdiecker loses one carbon as CO₂, while HVZ keeps every carbon, acid group included."),
         ("alpha", "Puts Br on the alpha carbon", "That describes HVZ, whereas Hunsdiecker puts Br where the carboxyl was."),
         ("keep", "Keeps the carboxylic acid", "HVZ keeps the acid, while Hunsdiecker destroys it.")],
        {"lose": changes["huns"] < 0 and changes["hvz"] == 0, "alpha": False, "keep": None}, True, "lose",
        "Both use Br₂ on an acid, but only Hunsdiecker shortens the chain, because it loses the carboxyl carbon as CO₂. HVZ keeps every carbon and the acid group.",
        prov("RDKit carbon counts of both products", CH_ACID), lead(s, "butanoic acid", "Br₂ on an acid, two ways"), level=2, concepts=ACIDS)
# ---------------------------------------------------------------------------
# "Draw it" items (beats/draw), in Units 1 to 4 and 7's shape (added 1 Dec)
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
    One "Draw it" entry, copied from scripts/u7_pools.py. `answer` is the SMILES
    the model derived, graded on the standard InChI RDKit writes here, stereo
    off. misses: (id, SMILES, name, coach line), each a structure a student is
    likely to draw instead; every name is read back by OPSIN like any other.
    Every answer is neutral: the drawing tool's charges are an open owner
    question (UNIT-8-PLAN, open questions), so no answer here carries one.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u8-"):
        fail(f"{id}: ids start u8-")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    if Chem.GetFormalCharge(mol(smi)) != 0 or any(a.GetFormalCharge() for a in mol(smi).GetAtoms()):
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
# u8-acidity (NEW, 1 Dec): why a carboxylic acid is an acid. UNIT-8-PLAN, lesson block u8-acidity.
# Every pKa is read from packages/curriculum/src/pka.ts (PKA_TABLE); every
# explanation that leans on one shows the values and the subtraction.
# ---------------------------------------------------------------------------

PKA_SRC = "the course pKa ladder, packages/curriculum/src/pka.ts"
OH_CONV = "an organometallic is destroyed by any O-H (course pKa ladder)"
SUPER = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")


def gap(high: str, low: str) -> str:
    """The subtraction an explanation shows, from the ladder (a negative value in brackets)."""
    lo = pk(low) if PKA_TABLE[low] >= 0 else f"({pk(low).replace('-', MINUS)})"
    return f"{pk(high)} {MINUS} {lo} = {PKA_TABLE[high] - PKA_TABLE[low]:g}"


def odds(high: str, low: str) -> str:
    """How far an equilibrium leans for a pKa gap, written out: 10 to the gap, two figures."""
    d = abs(PKA_TABLE[high] - PKA_TABLE[low])
    if d >= 6 and float(d).is_integer():
        return "10" + str(int(d)).translate(SUPER)
    v = float(f"{10 ** d:.2g}")
    return f"{v:,.0f}"


def acid_site(smi: str) -> str:
    """The course ladder entry for the one acidic O-H in a neutral molecule, read by SMARTS."""
    if has(smi, ACID):
        return "carboxylic_acid"
    if has(smi, "c[OX2H1]"):
        return "phenol"
    if has(smi, "[CX4][OX2H1]"):
        return "alcohol"
    raise ValueError(f"{smi}: no O-H the course ladder covers")


def pka_of(smi: str) -> float:
    return PKA_TABLE[acid_site(smi)]


def lose_h(smi: str) -> str:
    """The conjugate base: the H comes off the acidic O-H (the CO2H, the phenol or the alcohol)."""
    pat = {"carboxylic_acid": ACID, "phenol": "c[OX2H1]", "alcohol": "[CX4][OX2H1]"}[acid_site(smi)]
    hits = mol(smi).GetSubstructMatches(Chem.MolFromSmarts(pat))
    if len(hits) != 1:
        raise ValueError(f"{smi}: {len(hits)} acidic O-H groups")
    rw = Chem.RWMol(mol(smi))
    rw.GetAtomWithIdx(hits[0][-1]).SetFormalCharge(-1)
    return one(rw)


def gain_h(anion: str) -> str:
    """The conjugate acid of an O⁻ anion: the H goes back on the oxygen."""
    rw = Chem.RWMol(mol(anion))
    for a in rw.GetAtoms():
        if a.GetSymbol() == "O" and a.GetFormalCharge() == -1:
            a.SetFormalCharge(0)
            a.SetNumExplicitHs(a.GetNumExplicitHs() + 1)
    return one(rw)


def charged_oxygens(anion: str) -> int:
    """How many oxygens carry the minus charge across the anion's resonance structures (RDKit)."""
    seen = set()
    for res in Chem.ResonanceMolSupplier(mol(anion), Chem.KEKULE_ALL):
        for a in res.GetAtoms():
            if a.GetSymbol() == "O" and a.GetFormalCharge() == -1:
                seen.add(a.GetIdx())
    return len(seen)


def node_acidity() -> None:
    node = "u8-acidity"
    pa = "CCC(=O)O"
    sites_pka = {"oh": PKA_TABLE["carboxylic_acid"] if has(pa, ACID) else None,
                 "ch3": PKA_TABLE["alkane_ch"] if has(pa, "[CH3][CH2]") else None, "ch2": None}
    ask(node, "u8-acd-meet", "Find the most acidic H in propanoic acid.",
        [("oh", "The H on the O of the CO₂H group",
          f"Losing it leaves the minus charge on oxygen, shared between two O atoms. That is why this O-H has pKa {pk('carboxylic_acid')}."),
         ("ch3", "An H on the CH₃ at the far end",
          f"Losing it would put the charge on carbon with nothing to spread it. An alkane C-H has pKa {pk('alkane_ch')}, far less acidic."),
         ("ch2", "An H on the CH₂ next to the C=O",
          "Its base would still put the charge on carbon. The O-H base puts it on oxygen and shares it over two O, which is far more stable.")],
        sites_pka, min(v for v in sites_pka.values() if v is not None), "oh",
        f"Judge an acid by the base it leaves behind. Taking the O-H proton leaves a carboxylate, its charge shared over two oxygens. The O-H has pKa {pk('carboxylic_acid')} and an alkane C-H {pk('alkane_ch')}, and {gap('alkane_ch', 'carboxylic_acid')}, so the O-H wins by a mile.",
        prov("acidic sites found by SMARTS, each read off the course pKa ladder", "ch. 20, section 20.2", PKA_SRC),
        lead(pa, "propanoic acid", "propanoic acid"), level=0, concepts=("pka_keq_viability",),
        brief=f"pKa: carboxylic acid O-H {pk('carboxylic_acid')}, alkane C-H {pk('alkane_ch')}.")

    acetate, ethoxide = lose_h(S["acoh"]), lose_h("CCO")
    spread = {"two": charged_oxygens(acetate) > charged_oxygens(ethoxide), "bond": False, "atom": None}
    ask(node, "u8-acd-why-res", "Acetic acid is far more acidic than ethanol. Choose why.",
        [("two", "Acetate shares its charge over two O",
          "Acetate has two resonance structures, with the minus charge on a different oxygen in each. Ethoxide has only one, and keeps the charge on one O."),
         ("bond", "Acetic acid's O-H bond is weaker",
          "Both are O-H bonds and their strength is not the point. What decides acidity is how stable the base left behind is."),
         ("atom", "Ethoxide's charge sits on a bigger atom",
          "Both charges sit on oxygen, so the atom is the same size. The difference is how many oxygens share the charge.")],
        spread, True, "two",
        f"Compare the bases, not the acids. Acetate spreads its charge over two oxygens by resonance, while ethoxide keeps it on one, so acetate is the more stable base. The pKa values are {pk('carboxylic_acid')} and {pk('alcohol')}, and {gap('alcohol', 'carboxylic_acid')}, so acetic acid gives up its proton about {odds('alcohol', 'carboxylic_acid')} times more readily.",
        prov(f"RDKit resonance structures: the charge sits on {charged_oxygens(acetate)} O in acetate and {charged_oxygens(ethoxide)} in ethoxide", "ch. 20, section 20.2", PKA_SRC),
        pair(named(acetate, "acetate"), named(ethoxide, "ethanolate", "ethoxide")), concepts=("resonance_delocalisation",),
        brief=f"pKa: acetic acid {pk('carboxylic_acid')}, ethanol {pk('alcohol')}. Look at the two bases.")

    benz, cres = S["phcooh"], "Cc1ccc(O)cc1"
    to_water = [lose_h(x) for x in (benz, cres) if pka_of(x) < PKA_TABLE["carbonic_acid"]]
    pick(node, "u8-acd-bicarb", "Shake both in ether with aqueous NaHCO₃. Find what moves into the water layer.",
         [o("benz", lose_h(benz), "benzoate",
            f"Benzoic acid (pKa {pk('carboxylic_acid')}) is stronger than carbonic acid (pKa {pk('carbonic_acid')}), so bicarbonate takes its proton. The charged salt dissolves in water."),
          o("cres", lose_h(cres), "4-methylphenolate",
            f"A phenol has pKa {pk('phenol')}, weaker than carbonic acid at {pk('carbonic_acid')}. Bicarbonate cannot take its proton, so no phenolate forms."),
          o("acid", benz, "benzoic acid",
            "Neutral benzoic acid prefers ether. In the funnel it is turned into its salt, and only the salt crosses into water.", "Benzoic acid, unchanged")],
         to_water, "benz",
         f"Compare each acid with carbonic acid, pKa {pk('carbonic_acid')}, the acid bicarbonate turns into. Benzoic acid: {gap('carbonic_acid', 'carboxylic_acid')}, so the salt side wins about {odds('carbonic_acid', 'carboxylic_acid')} to 1 and benzoate goes into the water. The phenol is weaker than carbonic acid, so it stays in the ether.",
         prov("each O-H's pKa read off the course ladder and compared with carbonic acid; the base made by RDKit", "ch. 20, section 20.3", PKA_SRC),
         pair(named(benz, "benzoic acid"), named(cres, "4-methylphenol")), level=2, concepts=("pka_keq_viability",),
         brief=f"pKa: carboxylic acid {pk('carboxylic_acid')}, carbonic acid {pk('carbonic_acid')}, phenol {pk('phenol')}.")

    stays = "above" if pka_of(cres) > PKA_TABLE["carbonic_acid"] else "below"
    ask(node, "u8-acd-why-bicarb", "In that wash the 4-methylphenol stays in the ether. Choose why.",
        [("above", f"Its pKa, {pk('phenol')}, is above carbonic acid's",
          "An acid-base equilibrium settles on the side of the weaker acid. Here the phenol is the weaker acid, so it keeps its proton."),
         ("noacid", "A phenol has no acidic H at all",
          f"It does: the ring O-H has pKa {pk('phenol')}. NaOH, a stronger base, would pull it into water. Bicarbonate is too weak a base to."),
         ("ring", "The ring makes it too big to dissolve in water",
          "Size is not what stops it. Benzoate has a ring too and still dissolves, because it is a charged salt. The phenol never becomes one.")],
        {"above": "above", "noacid": None, "ring": "size"}, stays, "above",
        f"The equilibrium lies on the side of the weaker acid. For the phenol, {gap('phenol', 'carbonic_acid')}, so the phenol is the weaker acid and stays as it is: only about 1 in {odds('phenol', 'carbonic_acid')} molecules lose a proton. A base only pulls an acid into water when its own conjugate acid is weaker than that acid.",
        prov("the phenol's pKa compared with carbonic acid's on the course ladder", "ch. 20, section 20.3", PKA_SRC),
        pair(named(lose_h(benz), "benzoate", "benzoate, in the water"), named(cres, "4-methylphenol", "4-methylphenol, in the ether")),
        level=2, concepts=("pka_keq_viability",),
        brief=f"pKa: carbonic acid {pk('carbonic_acid')}, phenol {pk('phenol')}.")

    # The acid-amine salt trap, practised here before any coupling (plan: u8-ste-salt moves here).
    # u8-ste-salt stays in u8-steglich, which would fall under six items without it; this is its twin.
    salt = proton_transfer(pa, "CCN")
    amide, _ = acyl_sub(pa, nu_of("CCN", "[NX3;H2]"), ACID)
    favoured = [salt] if PKA_TABLE["carboxylic_acid"] < PKA_TABLE["ammonium"] and balances([pa, "CCN"], [salt]) else [pa]
    pick(node, "u8-acd-salt", "Mix propanoic acid with ethanamine at room temperature.",
         [o("salt", salt, "ethylammonium propanoate",
            "The amine is a base and the acid's O-H is the most acidic H in the flask. The proton moves to N and a salt forms.", "A salt: the proton moves to N"),
          o("amd", amide, "N-ethylpropanamide",
            "The amine takes the acid's proton before it can attack the C=O. Turning that salt into the amide needs strong heat or DCC.", "An amide: N bonds to the C=O carbon"),
          o("none", pa, "propanoic acid",
            "Something does happen, and fast. An acid meeting a base always trades a proton first.", "No change")],
         favoured, "salt",
         f"The acid's O-H has pKa {pk('carboxylic_acid')} and ethylammonium, the amine's conjugate acid, has pKa {pk('ammonium')}. {gap('ammonium', 'carboxylic_acid')}, so the equilibrium leans about {odds('ammonium', 'carboxylic_acid')} to 1 toward the salt. That is why a free acid needs activation (SOCl₂ or DCC) to make an amide.",
         prov("proton moved from the acid O-H to the amine N; both pKa values read off the course ladder; RDKit atom balance", CH_ACID, SALT_CONV),
         pair(named(pa, "propanoic acid"), named("CCN", "ethanamine")), concepts=("pka_keq_viability",), convention=SALT_CONV,
         brief=f"pKa: carboxylic acid {pk('carboxylic_acid')}, ammonium ion {pk('ammonium')}.")

    bra = "OC(=O)CCBr"
    dies = has(bra, ACID) and PKA_TABLE["carboxylic_acid"] < PKA_TABLE["alkane_ch"]
    ask(node, "u8-acd-grignard", "3-Bromopropanoic acid and Mg never give a usable Grignard. Choose why.",
        [("oh", "Its own O-H protonates the new C-Mg carbon",
          f"A Grignard carbon is a very strong base: its conjugate acid, an alkane, has pKa {pk('alkane_ch')}. The acid O-H, pKa {pk('carboxylic_acid')}, hands over its proton at once."),
         ("primary", "A primary C-Br does not react with Mg",
          "Primary bromides make Grignards well. 1-Bromopropane does it in dry ether. The trouble is the O-H in this molecule."),
         ("water", "Mg needs water as the solvent",
          "Grignards are made in dry ether. Water would destroy one for the same reason this O-H does: it gives up a proton.")],
        {"oh": True, "primary": False, "water": None}, dies, "oh",
        f"A Grignard reagent cannot be made on a molecule that holds an acidic proton. The carbon-Mg end is a base whose conjugate acid has pKa {pk('alkane_ch')}, and the CO₂H has pKa {pk('carboxylic_acid')}. {gap('alkane_ch', 'carboxylic_acid')}, so the proton moves to carbon as soon as the reagent forms.",
        prov("SMARTS for the acidic O-H; both pKa values read off the course ladder", "ch. 20, section 20.5", OH_CONV),
        lead(bra, "3-bromopropanoic acid", "3-bromopropanoic acid, with Mg in dry ether"), level=2,
        concepts=("pka_keq_viability",), convention=OH_CONV,
        brief=f"pKa: carboxylic acid O-H {pk('carboxylic_acid')}, alkane C-H {pk('alkane_ch')}.")

    cards = [("benz", "Benzoic acid", S["phcooh"], "benzoic acid",
              f"A carboxylic acid, pKa {pk('carboxylic_acid')}. Its base, benzoate, shares the charge over two O."),
             ("phen", "Phenol", "Oc1ccccc1", "phenol",
              f"A phenol, pKa {pk('phenol')}. Its base spreads the charge into the ring, which helps less than a second O."),
             ("eth", "Ethanol", "CCO", "ethanol",
              f"An alcohol, pKa {pk('alcohol')}. Its base, ethoxide, keeps the charge on one O with nowhere to spread it.")]
    ladder(node, "u8-acd-rank", cards, pka_of,
           "Rank by acidity, most acidic first.",
           f"pKa: carboxylic acid {pk('carboxylic_acid')}, phenol {pk('phenol')}, alcohol {pk('alcohol')}. Name each class first.",
           "acidity", ("Most acidic", "Least acidic"),
           "Rank benzoic acid, phenol and ethanol by acidity, most acidic first.",
           ("The order is benzoic acid, then phenol, then ethanol: the lower the pKa, the stronger the acid.",
            "Each base left behind decides it. Two O share a carboxylate's charge, a phenoxide spreads it into the ring, and an alkoxide keeps it on one O.",
            "Find the O-H in each, then name its class: CO₂H, ring O-H or chain O-H."),
           [("reversed", ["eth", "phen", "benz"], "ordering_is_reversed",
             ("The list runs least acidic first.", "A high pKa means a weak acid, so ethanol belongs last.", "Put benzoic acid first.")),
            ("benz-phen", ["phen", "benz", "eth"], "ordering_one_adjacent_pair_swapped",
             ("Phenol placed above benzoic acid.", f"The ring helps phenoxide, but two oxygens help more: pKa {pk('phenol')} against {pk('carboxylic_acid')}.", "Compare benzoic acid with phenol."))],
           f"Lower pKa means stronger acid. Benzoic acid is {pk('carboxylic_acid')}, phenol {pk('phenol')} and ethanol {pk('alcohol')}: {gap('phenol', 'carboxylic_acid')} and {gap('alcohol', 'phenol')} pKa units between neighbours.",
           prov("each card's class found by SMARTS, its pKa read off the course ladder", "ch. 20, section 20.2", PKA_SRC),
           ("pka_keq_viability",), "carboxylic_acids")

    carb = "CC(C)C(=O)[O-]"
    back = gain_h(carb)
    draw(node, "u8-acd-draw", "2-Methylpropanoate is in the water layer. Draw what H₃O⁺ turns it into.",
         f"pKa: H₃O⁺ {pk('hydronium').replace('-', MINUS)}, carboxylic acid {pk('carboxylic_acid')}. Acid only adds a proton.",
         structure(carb, "2-methylpropanoate", "2-methylpropanoate, in the water layer"), back, "2-methylpropanoic acid",
         "H₃O⁺ puts a proton back on the carboxylate oxygen, giving the neutral acid, which leaves the water and can be extracted back into ether.",
         "Keep all four carbons and the branch on C2. Change only the O⁻ to OH.",
         f"Getting the acid back is a separate step after the extraction. H₃O⁺ (pKa {pk('hydronium').replace('-', MINUS)}) is far stronger than the acid (pKa {pk('carboxylic_acid')}), and {gap('carboxylic_acid', 'hydronium')}, so the carboxylate takes the proton and the neutral 2-methylpropanoic acid forms.",
         prov("the proton put back on the carboxylate O by RDKit; both pKa values read off the course ladder", "ch. 20, section 20.3", PKA_SRC),
         [("chain", "CCCC(=O)O", "butanoic acid",
           "That chain is straight. The methyl branch on C2 stays where it was, because acid only moves a proton."),
          ("alc", "CC(C)CO", "2-methylpropan-1-ol",
           "That has lost the C=O. A proton cannot reduce anything, so the C=O stays.")],
         ("carboxylic_acids",))


# ---------------------------------------------------------------------------
# u8-naming (NEW, 1 Dec): name to structure. The owner's choice of 30 Nov
# (CURRICULUM-OVERVIEW question 2, option a): a six-question lesson, every
# structure drawn. UNIT-8-PLAN, lesson block u8-naming.
# ---------------------------------------------------------------------------

NAMING = ("iupac_nomenclature",)
NAME_SEC = "ch. 21, section 21.1"
ROOTS = {"meth": 1, "eth": 2, "prop": 3, "but": 4, "pent": 5}


def ester_sides(smi: str) -> tuple[int, int]:
    """(carbons on the O side, carbons in the acid part) of a simple ester, counted by RDKit."""
    c, _, o_ = match_one(smi, "[CX3](=[OX1])-[OX2][#6]")[:3]
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(c, o_)
    parts = Chem.GetMolFrags(rw.GetMol(), asMols=False)
    acyl = [p for p in parts if c in p][0]
    oside = [p for p in parts if o_ in p][0]
    count = lambda p: sum(1 for i in p if rw.GetAtomWithIdx(i).GetSymbol() == "C")  # noqa: E731
    return count(oside), count(acyl)


def node_naming() -> None:
    """
    Six items, every one name to structure (the direction the Act 2 exam asks,
    outline D9 and form F5). Each key is the option whose drawing equals the
    structure OPSIN reads from the asked name, and every tile's own name is
    read back by OPSIN too, so name and drawing cannot disagree.
    """
    node = "u8-naming"
    pv = prov("name to structure; each key is the option equal to OPSIN's reading of the asked name, canonicalised by RDKit", NAME_SEC)

    def parent(smi: str, name: str, role: str) -> dict:
        return structure(smi, name, f"{name}, {role}")

    pick(node, "u8-nm-ester", "Pick propyl ethanoate.",
         [("key", "CCCOC(C)=O", "propyl ethanoate", "Propyl on the O, two-carbon acid part",
           "The first word, propyl, is the group on the O. The second, ethanoate, is a two-carbon acid part ending in C=O."),
          ("swap", "CCOC(=O)CC", "ethyl propanoate", "Ethyl on the O, three-carbon acid part",
           "This swaps the two words. Here ethyl sits on the O and the acid part has three carbons, which is ethyl propanoate."),
          ("acid", "CCCCC(=O)O", "pentanoic acid", "A five-carbon acid with an O-H",
           "Five carbons in one chain ending in CO₂H is an acid, pentanoic acid. An ester has an alkyl group on the O instead of H.")],
         [opsin_smiles("propyl ethanoate")], "key",
         "An ester's name is two words. The first is the alkyl group on the O. The second is the acid part, with -oate in place of -oic acid, so propyl ethanoate is a propyl on the O of a two-carbon acid part.",
         pv, parent("CC(=O)O", "ethanoic acid", "the acid part"), level=0, concepts=NAMING,
         brief="Two words: the first is the group on the O.")

    o_side, acyl_side = ester_sides(opsin_smiles("propyl ethanoate"))
    word = {"first": ROOTS["prop"], "second": ROOTS["eth"]}
    on_o = [k for k, v in word.items() if v == o_side]
    ask(node, "u8-nm-why-first", "Find the word in propyl ethanoate that names the group on the O.",
        [("first", "Propyl, the first word",
          "The alkyl group on the O always comes first, as its own word ending in -yl. Here that is propyl, three carbons."),
         ("second", "Ethanoate, the second word",
          "The -oate word is the acid part: the C=O carbon and the chain attached to it. It never names the group on the O."),
         ("both", "Both words, read together",
          "The two words name two different pieces. One is the alkyl on the O, the other is the acid part with the C=O.")],
        {"first": "first", "second": "second", "both": None}, on_o[0] if len(on_o) == 1 and acyl_side == ROOTS["eth"] else None, "first",
        f"The first word of an ester's name is the alkyl group on the O. The acid part is the word ending in -oate. Propyl ethanoate has {o_side} carbons on the O and {acyl_side} in the acid part.",
        prov("RDKit splits OPSIN's structure at the ester O and counts the carbons on each side", NAME_SEC),
        structure(opsin_smiles("propyl ethanoate"), "propyl ethanoate"), concepts=NAMING)

    pick(node, "u8-nm-amide", "Pick N-methylpropanamide.",
         [("key", "CCC(=O)NC", "N-methylpropanamide", "Three-carbon chain, CH₃ on the N",
           "Propanamide is a three-carbon chain ending in C(=O)N. N-methyl puts the methyl on the nitrogen."),
          ("chain", "CCCC(N)=O", "butanamide", "Four-carbon chain, NH₂ on the C=O",
           "This counts the methyl into the chain, giving four carbons, butanamide. The N locant keeps the methyl on nitrogen."),
          ("c2", "CC(C)C(N)=O", "2-methylpropanamide", "Methyl on C2, NH₂ on the C=O",
           "This puts the methyl on carbon 2. A number puts a group on a chain carbon. The letter N puts it on nitrogen.")],
         [opsin_smiles("N-methylpropanamide")], "key",
         "An amide ends in -amide. A group on the nitrogen takes the locant N, not a number, so N-methylpropanamide is a three-carbon amide with one methyl on N.",
         pv, parent("CCC(N)=O", "propanamide", "the parent"), concepts=NAMING,
         brief="A number means a chain carbon. The letter N means the nitrogen.")

    pick(node, "u8-nm-acid", "Pick 3-methylbutanoic acid.",
         [("key", "CC(C)CC(=O)O", "3-methylbutanoic acid", "Four-carbon chain, methyl on C3",
           "Count from the CO₂H carbon as C1. C3 is two carbons further along, and the methyl sits there."),
          ("wrong", "CCC(C)C(=O)O", "2-methylbutanoic acid", "Four-carbon chain, methyl on C2",
           "This puts the methyl on C2, which is what counting from the wrong end gives. In an acid the C=O carbon is always C1."),
          ("five", "CCCCC(=O)O", "pentanoic acid", "Five carbons in a straight chain",
           "This folds the methyl into the chain, giving five carbons. The name says a four-carbon chain with a branch.")],
         [opsin_smiles("3-methylbutanoic acid")], "key",
         "An acid ends in -oic acid, and its C=O carbon is C1. It is always C1, so the name never writes that number. Count from it: butanoic is four carbons, and 3-methyl hangs a methyl on C3.",
         pv, parent("CCCC(=O)O", "butanoic acid", "the parent"), concepts=NAMING,
         brief="The C=O carbon of an acid is C1. Count from there.")

    pick(node, "u8-nm-nn", "Pick N-ethyl-N-methylbutanamide.",
         [("key", "CCCC(=O)N(C)CC", "N-ethyl-N-methylbutanamide", "Four-carbon chain, ethyl and methyl on N",
           "Butanamide is the four-carbon chain with C(=O)N. Both prefixes carry the locant N, so both groups sit on the nitrogen."),
          ("chain", "CCCCC(=O)NCC", "N-ethylpentanamide", "Five-carbon chain, ethyl on N",
           "This moves the methyl off N into the chain, making five carbons. N-methyl means the methyl stays on nitrogen."),
          ("c2", "CCC(C)C(=O)NCC", "N-ethyl-2-methylbutanamide", "Ethyl on N, methyl on C2",
           "Here the methyl went to C2. Only a number would put it on the chain. Its locant is N, so it belongs on nitrogen.")],
         [opsin_smiles("N-ethyl-N-methylbutanamide")], "key",
         "Two groups on the same nitrogen each get the locant N, written N-ethyl-N-methyl in alphabetical order. The chain is the acid part only, here butanamide, four carbons.",
         pv, parent("CCCC(N)=O", "butanamide", "the parent"), level=2, concepts=NAMING)

    target = opsin_smiles("ethyl 2-methylpropanoate")
    draw(node, "u8-nm-draw", "Draw ethyl 2-methylpropanoate.",
         "Two words: ethyl goes on the O. Then build the acid part.",
         parent("CCC(=O)O", "propanoic acid", "the parent acid"), target, "ethyl 2-methylpropanoate",
         "Ethyl sits on the single-bonded O. The acid part is three carbons counted from the C=O carbon, with a methyl on C2, the carbon next to it.",
         "Put the ethyl on the O first, then a three-carbon acid part with a methyl on C2.",
         "The first word, ethyl, is the group on the O. The second, 2-methylpropanoate, is the acid part: propanoate is three carbons from the C=O carbon, and 2-methyl adds a methyl on C2.",
         prov("the answer is OPSIN's reading of the name, canonicalised by RDKit; each miss is named and read back the same way", NAME_SEC),
         [("swap", "CC(=O)OCC(C)C", "2-methylpropyl ethanoate",
           "This swaps the words: the branched group went on the O and the acid part is ethanoate. The first word, ethyl, is the group on the O."),
          ("chain", "CCCC(=O)OCC", "ethyl butanoate",
           "That acid part is a straight four-carbon chain. The methyl is a branch on C2 of a three-carbon acid part, not part of the chain.")],
         NAMING)


# ---------------------------------------------------------------------------
# u8-synthesis (NEW, 1 Dec): routes on the ladder. UNIT-8-PLAN, lesson block u8-synthesis.
# Every step is a rule this unit, or Unit 5 or 7, has already taught alone.
# ---------------------------------------------------------------------------

SYN = ("multistep_synthesis",)
SYN_SEC = "ch. 21, section 21.10"


def jones(smi: str) -> str:
    """Unit 5's oxidation of a primary alcohol by CrO3/H2SO4 (Jones): CH2-OH to C(=O)OH."""
    c, o_ = match_one(smi, "[CH2][OX2H1]")
    rw = Chem.RWMol(mol(smi))
    new_o(rw, c)
    return one(rw)


def run_route(start: str, steps: list[str]) -> str | None:
    """
    A route as this unit's rules run it. State is a SMILES, or ("RMgBr", R)
    for a Grignard. A step that has nothing to act on, or meets an O-H it
    cannot survive, ends the route (None).
    """
    state: object = start
    dummy = Chem.MolFromSmarts("[#0]")
    for step in steps:
        if step == "Mg":
            if not isinstance(state, str) or not has(state, "[CX4]Br"):
                return None
            # The Grignard carbon is written [*]: R with its C-Mg end open.
            r = Chem.ReplaceSubstructs(mol(state), Chem.MolFromSmarts("Br"), Chem.MolFromSmiles("*"), replaceAll=True)[0]
            state = ("RMgBr", Chem.MolToSmiles(r))
        elif step == "CO2":
            if not isinstance(state, tuple):
                return None
            # Unit 7's carbonation: the Grignard carbon bonds to CO2's carbon, giving the carboxylate.
            m = Chem.ReplaceSubstructs(Chem.MolFromSmiles(state[1]), dummy, mol("C(=O)[O-]"), replaceAll=True)[0]
            Chem.SanitizeMol(m)
            state = Chem.MolToSmiles(m)
        elif step == "H3O+":
            if isinstance(state, tuple):
                # The Grignard carbon takes a proton: the alkane.
                rw = Chem.RWMol(Chem.MolFromSmiles(state[1]))
                drop(rw, [a.GetIdx() for a in rw.GetAtoms() if a.GetAtomicNum() == 0])
                state = one(rw)
            elif has(state, "[CX3](=[OX1])[OX1-]"):
                state = gain_h(state)
        elif step == "SOCl2":
            if not isinstance(state, str) or not has(state, ACID):
                return None
            state = acyl_sub(state, "[*]Cl", ACID)[0]
        elif step == "Me2CuLi":
            if not isinstance(state, str) or acyl_class(state) != "acyl chloride":
                return None
            state = once(state, "C")[0]
        else:
            raise ValueError(step)
    return canon(state) if isinstance(state, str) else None


def node_synthesis() -> None:
    node = "u8-synthesis"
    pv = lambda what, conv=None: prov(what, SYN_SEC, conv)  # noqa: E731

    acid = "CCCCC(=O)O"
    made = {"socl2": acyl_sub(acid, "[*]Cl", ACID)[0], "naoh": lose_h(acid), "lah": lialh4(acid)[0]}
    check_name(made["lah"], "pentan-1-ol", "u8-syn-meet option lah")
    ask(node, "u8-syn-meet", "Pentanoic acid must become pentanoyl chloride. Choose the reagent.",
        [("socl2", "SOCl₂", "Thionyl chloride swaps the acid's OH for Cl, the climb to the top rung. SO₂ and HCl leave as gases."),
         ("naoh", "NaOH", "Hydroxide only takes the acid's proton and gives the carboxylate, the bottom rung."),
         ("lah", "1. LiAlH₄ 2. H₂O", "LiAlH₄ reduces the acid all the way to pentan-1-ol. No chlorine ever arrives.")],
        {k: canon(v) for k, v in made.items()}, canon("CCCCC(=O)Cl"), "socl2",
        "Going up the ladder needs activation, and SOCl₂ is the reagent that climbs from the acid to the acyl chloride. From there every lower derivative is one easy step down.",
        pv("rule S with Cl on the acid; NaOH and LiAlH4 each run through their own rule"),
        pair(named(acid, "pentanoic acid"), named("CCCCC(=O)Cl", "pentanoyl chloride")), level=0, concepts=SYN)

    web = {"acid": "CCC(=O)O", "cl": "CCC(=O)Cl", "est": "CCC(=O)OCC", "amd": "CCC(N)=O"}
    def socl2(s): return acyl_sub(s, "[*]Cl", ACID)[0] if has(s, ACID) else None
    def etoh(s): return acyl_sub(s, "[*]OCC")[0] if acyl_class(s) in ("acyl chloride", "anhydride") else None
    def naoh(s): return gain_h(lose_h(hydrolyse(s)[0])) if acyl_class(s) in ("acyl chloride", "anhydride", "ester") else None
    def nh3(s): return acyl_sub(s, "[*]N")[0] if acyl_class(s) in ("acyl chloride", "anhydride") else None
    reagents = {"SOCl₂": socl2, "Ethanol, pyridine": etoh, "NaOH, then H₃O⁺": naoh, "Two NH₃": nh3}

    def reagent_for(a: str, b: str) -> str | None:
        hits = [r for r, f in reagents.items() if (p := f(web[a])) is not None and canon(p) == canon(web[b])]
        return hits[0] if len(hits) == 1 else None

    arrows = [("up", "Acid to acyl chloride", "acid", "cl", "SOCl₂", "Only SOCl₂ climbs, by swapping the acid's OH for Cl."),
              ("est", "Acyl chloride to ester", "cl", "est", "Ethanol, pyridine", "Ethanol takes the acyl chloride one step down. Pyridine mops up the HCl."),
              ("back", "Ester to acid", "est", "acid", "NaOH, then H₃O⁺", "Saponification gives the carboxylate, and the acid workup is its own step."),
              ("amd", "Acyl chloride to amide", "cl", "amd", "Two NH₃", "One NH₃ forms the amide, the second takes the HCl.")]
    match(node, "u8-syn-web", "Match each arrow on the propanoic acid web to its reagent.",
          "Climb with SOCl₂. Every other arrow runs downhill.",
          [(pid, left, right, why, reagent_for(a, b)) for pid, left, a, b, right, why in arrows],
          "The web is the ladder drawn as a map. SOCl₂ is the one way up, from the acid to the acyl chloride. From the top every arrow runs downhill on its own: an alcohol gives the ester, ammonia the amide, and hydroxide then acid takes an ester back to the acid.",
          pv("each reagent run on each arrow's start by rule S; the authored reagent is the only one that lands on the arrow's end", LADDER_CONV),
          SYN)

    tgt = "CCCC(=O)O"
    routes = {"jones": ("CCCCO", jones("CCCCO")),
              "co2": ("CCCBr", run_route("CCCBr", ["Mg", "CO2", "H3O+"])),
              "cn": ("CCCBr", [p for p in nitrile_hydrolysis(sn2("CCCBr", "[*]C#N")[0]) if carbons(p) > 1][0])}
    for k, (_, end) in routes.items():
        if end is None or canon(end) != canon(tgt):
            fail(f"u8-syn-carbons: route {k} does not reach butanoic acid ({end})")
    none_added = [k for k, (st, _) in routes.items() if carbons(st) == carbons(tgt)]
    ask(node, "u8-syn-carbons", "Each route makes butanoic acid. Pick the one that adds no carbon.",
        [("jones", "Butan-1-ol, then CrO₃, H₂SO₄ (Jones)",
          f"Butan-1-ol already has {carbons('CCCCO')} carbons, as many as the target. Oxidation only turns CH₂OH into CO₂H."),
         ("co2", "1-Bromopropane: 1. Mg 2. CO₂ 3. H₃O⁺",
          f"1-Bromopropane has {carbons('CCCBr')} carbons. CO₂ adds the fourth, which becomes the CO₂H carbon."),
         ("cn", "1-Bromopropane: 1. NaCN 2. H₃O⁺, heat",
          f"1-Bromopropane has {carbons('CCCBr')} carbons. Cyanide adds the fourth, and hydrolysis turns C≡N into CO₂H.")],
        {"jones": "jones", "co2": "co2", "cn": "cn"}, none_added[0] if len(none_added) == 1 else None, "jones",
        f"Count carbons first. The target has {carbons(tgt)}. Oxidation adds none, so it needs a start that already has {carbons(tgt)}. CO₂ on a Grignard and cyanide each add exactly one, so both start one carbon short.",
        pv("each route run through its rule (Unit 5 oxidation, carbonation, SN2 then nitrile hydrolysis); RDKit counts carbons at both ends"),
        lead(tgt, "butanoic acid", "the target, butanoic acid"), level=2, concepts=SYN)

    nit, ket = "CCCCC#N", "CCCCC(C)=O"
    gr = [p for p in nitrile_grignard(nit, "C") if carbons(p) > 1]
    lah = lialh4(nit)
    check_name(lah[0], "pentan-1-amine", "u8-syn-reagent option lah")
    vals = {"mg": canon(gr[0]) if len(gr) == 1 else None, "cu": None, "lah": canon(lah[0])}
    ask(node, "u8-syn-reagent", "Pentanenitrile became hexan-2-one. Choose the reagents.",
        [("mg", "1. CH₃MgBr 2. H₃O⁺",
          "The methyl bonds to the nitrile carbon, and workup turns the C=N into C=O. Five carbons plus one methyl make hexan-2-one."),
         ("cu", "(CH₃)₂CuLi",
          "Cuprates are used on acyl chlorides in this unit. On a nitrile they give nothing the course counts on."),
         ("lah", "1. LiAlH₄ 2. H₂O",
          "LiAlH₄ adds hydride, not carbon. A nitrile goes to the amine, pentan-1-amine, with no C=O.")],
        vals, canon(ket), "mg",
        "The product gained one carbon, a methyl, on the old nitrile carbon, which is now a C=O. A Grignard bonds to the nitrile carbon, and the acid workup, its own step, turns the C=N into C=O.",
        pv("rule N (Grignard on a nitrile, then hydrolysis) and rule R with LiAlH4, run on pentanenitrile"),
        pair(named(nit, "pentanenitrile"), named(ket, "hexan-2-one")), level=2, concepts=SYN)

    tpm = "OC(c1ccccc1)(c1ccccc1)c1ccccc1"
    esters = {"bz": "CCOC(=O)c1ccccc1", "ac": "CCOC(C)=O", "pa": "COC(=O)Cc1ccccc1"}
    hits = [s for s in esters.values() if canon(grignard_twice(s, "c1ccccc1")[0]) == canon(tpm)]
    check_name(grignard_twice(esters["ac"], "c1ccccc1")[0], "1,1-diphenylethan-1-ol", "u8-syn-start option ac")
    check_name(grignard_twice(esters["pa"], "c1ccccc1")[0], "1,1,2-triphenylethan-1-ol", "u8-syn-start option pa")
    pick(node, "u8-syn-start", "Excess C₆H₅MgBr, then H₃O⁺, gave triphenylmethanol. Pick the ester.",
         [o("bz", esters["bz"], "ethyl benzoate",
            "Two phenyls add to its C=O carbon, which already carries the third phenyl. Three phenyls on the OH carbon."),
          o("ac", esters["ac"], "ethyl acetate",
            "Two phenyls add, but the C=O carbon carries a methyl, so you get 1,1-diphenylethan-1-ol."),
          o("pa", esters["pa"], "methyl 2-phenylacetate",
            "Here a CH₂ sits between the ring and the C=O, so the product keeps an extra carbon: 1,1,2-triphenylethan-1-ol.")],
         hits, "bz",
         "Work backwards. An ester takes two identical groups from excess Grignard, both on the old C=O carbon. Take two phenyls off triphenylmethanol and one phenyl is left on that carbon, so the ester was a benzoate.",
         pv("rule G (substitution, then addition) run with phenyl on each ester; only one reaches the target"),
         lead(tpm, "triphenylmethanol", "the product, triphenylmethanol"), level=2, concepts=SYN)

    # The plan's sort used LiAlH(OtBu)3 to stop at the aldehyde. No built lesson teaches that reagent yet
    # (its items in u8-dibal are still planned), so the route ends on the cuprate u8-gilman teaches; see the build report.
    st5, tg5 = "CC(C)CBr", "CC(=O)CC(C)C"
    orders = {"right": ["Mg", "CO2", "H3O+", "SOCl2", "Me2CuLi"],
              "early": ["Mg", "H3O+", "CO2", "SOCl2", "Me2CuLi"],
              "late": ["Mg", "CO2", "H3O+", "Me2CuLi", "SOCl2"]}
    ask(node, "u8-syn-order", "1-Bromo-2-methylpropane to 4-methylpentan-2-one. Pick the order.",
        [("right", "1. Mg 2. CO₂ 3. H₃O⁺ 4. SOCl₂ 5. (CH₃)₂CuLi",
          "Grignard, then CO₂ for the new carbon, workup to the acid, SOCl₂ up to the acyl chloride, and the cuprate adds the methyl and stops."),
         ("early", "1. Mg 2. H₃O⁺ 3. CO₂ 4. SOCl₂ 5. (CH₃)₂CuLi",
          "Acid before CO₂ protonates the Grignard, leaving 2-methylpropane. Nothing is left for CO₂ to react with."),
         ("late", "1. Mg 2. CO₂ 3. H₃O⁺ 4. (CH₃)₂CuLi 5. SOCl₂",
          "The cuprate meets the free acid, not an acyl chloride. It has no acyl chloride to attack, so the ketone never forms.")],
        {k: run_route(st5, r) for k, r in orders.items()}, canon(tg5), "right",
        "Each step needs what the step before made. Mg makes the Grignard, CO₂ adds the carbon, H₃O⁺ is its own workup step and gives the acid, SOCl₂ climbs to the acyl chloride, and only then can the cuprate add its methyl.",
        pv("each order run through this unit's rules; only one order ends at the target", OH_CONV),
        pair(named(st5, "1-bromo-2-methylpropane"), named(tg5, "4-methylpentan-2-one")), level=2, concepts=SYN,
        convention=OH_CONV)

    acl = run_route(st5, ["Mg", "CO2", "H3O+", "SOCl2"])
    twice = canon(grignard_twice(acl, "C")[0])
    check_name(twice, "2,4-dimethylpentan-2-ol", "u8-syn-why-cuprate option again")
    reason = "again" if canon(once(acl, "C")[0]) == canon(tg5) and twice != canon(tg5) else None
    ask(node, "u8-syn-why-cuprate", "The last step uses (CH₃)₂CuLi, not CH₃MgBr. Choose why.",
        [("again", "CH₃MgBr would add twice, to an alcohol",
          "A Grignard swaps out the Cl to make the ketone, then adds to that ketone too. You would get 2,4-dimethylpentan-2-ol."),
         ("cannot", "CH₃MgBr cannot attack an acyl chloride",
          "It attacks it readily. The trouble is that it does not stop at the ketone it makes."),
         ("two", "A cuprate adds two methyls at once",
          "A cuprate adds one methyl and stops at the ketone. That stop is exactly why it is used here.")],
        {"again": "again", "cannot": None, "two": "two"}, reason, "again",
        "A cuprate replaces the Cl and stops at the ketone. A Grignard makes the same ketone but then adds to it as well, so the route would end at a tertiary alcohol instead of the target.",
        pv("rule G run both ways on 3-methylbutanoyl chloride: stopped after substitution, and run to the second addition", GILMAN_CONV),
        pair(named(acl, "3-methylbutanoyl chloride"), named(tg5, "4-methylpentan-2-one")), level=2, concepts=SYN,
        convention=GILMAN_CONV)

    pac = "OC(=O)Cc1ccccc1"
    pcl = acyl_sub(pac, "[*]Cl", ACID)[0]
    prod = once(pcl, "C")[0]
    draw(node, "u8-syn-draw", "Draw what 2-phenylacetic acid gives with 1. SOCl₂ 2. (CH₃)₂CuLi.",
         "Climb to the acyl chloride, then let the cuprate swap Cl for CH₃.",
         structure(pac, "2-phenylacetic acid", "2-phenylacetic acid"), prod, "1-phenylpropan-2-one",
         "SOCl₂ turns the CO₂H into C(=O)Cl. The cuprate then puts a methyl where the Cl was and stops, leaving a ketone.",
         "Keep the ring and its CH₂. The old CO₂H carbon becomes a C=O with a CH₃ on it.",
         "Two steps, each already met alone. SOCl₂ lifts the acid to 2-phenylacetyl chloride, and (CH₃)₂CuLi replaces the Cl with a methyl and stops at the ketone, 1-phenylpropan-2-one.",
         pv("rule S with Cl, then rule G stopped after substitution", GILMAN_CONV),
         [("over", grignard_twice(pcl, "C")[0], "2-methyl-1-phenylpropan-2-ol",
           "Two methyls on the old C=O carbon is what excess CH₃MgBr gives. A cuprate adds one and stops at the ketone."),
          ("half", pcl, "2-phenylacetyl chloride",
           "That is only the halfway point, after SOCl₂. The cuprate step still swaps the Cl for a methyl.")],
         SYN)


# ---------------------------------------------------------------------------
# The five stage quizzes (UNIT-8-PLAN "Checkpoints and test-outs", built 1 Dec 2026)
# ---------------------------------------------------------------------------
# Unit 1's shape, as Unit 7 builds it (scripts/u7_pools.py quiz_a to quiz_d): a
# quiz is a map node with role "quiz" whose own pool plays as one in-a-row run
# (beats/practice/pools.ts). Every item is L2 or L3, no MCQ carries a brief
# (the plan: no hint), each quiz mixes its stage's ideas, carries the plan's
# spaced items, ends on a drawing, and asks nothing a lesson before it has not
# taught. Side quests are never assumed. Where the plan's species would repeat
# a lesson's question on the same molecule, a new molecule stands in, named in
# a comment. Drafts, like every entry here.

QA, QB, QC, QD, QE = "u8-quiz-a", "u8-quiz-b", "u8-quiz-c", "u8-quiz-d", "u8-quiz-e"
# u8-quiz-b is 7, not 6: u8-qb-space-name plays because u8-naming is built above it (owner, 30 Nov).
# u8-quiz-c is 6 without u6-nmr-prod-fischer, which no pool holds (see the build report).
QUIZ_SIZES = {QA: 6, QB: 7, QC: 6, QD: 6, QE: 8}
LE_CHAT = "Le Chatelier: removing a product drives an equilibrium forward (OpenStax ch. 21, as u8-fis-drive and u8-tre-excess state it)"
FISCHER_CONV = "the Fischer mechanism order: protonate C=O, the alcohol adds, a proton moves to an OH, water leaves, the C=O reforms (OpenStax ch. 21)"
SAPON_CONV = "in saponification the additions and losses can run back; only the last proton transfer, with its large pKa gap, is one way (OpenStax ch. 21)"
KETONE_FIRST = "a ketone is attacked by a Grignard faster than an ester (u8-org-count; OpenStax ch. 21)"
DONATE_CONV = "nitrogen shares its lone pair with the C=O more than an ester oxygen does (OpenStax ch. 21)"
BENZYLIC_CONV = "hot KMnO4 oxidises a ring CH3 to CO2H (Unit 3, benzylic oxidation)"
FISCHER_STEPS = ["protonate", "add", "proton moves", "water leaves", "reform"]


def mpk(site: str) -> str:
    """A ladder pKa with a typographic minus, for words a student reads."""
    return pk(site).replace("-", MINUS)


def oh_to_cl(alc: str) -> str:
    """Unit 5's SOCl2 on an alcohol: the C-OH becomes C-Cl."""
    c, o_ = match_one(alc, "[CX4][OX2H1]")
    rw = Chem.RWMol(mol(alc))
    rw.ReplaceAtom(o_, Chem.Atom(17))
    return one(rw)


def kmno4(smi: str) -> str:
    """Unit 3's side-chain oxidation: the one ring CH3 becomes CO2H (CONVENTION, BENZYLIC_CONV)."""
    c, _ = match_one(smi, "[CH3]c")
    rw = Chem.RWMol(mol(smi))
    new_o(rw, c)
    new_o(rw, c, SINGLE)
    return one(rw)


def n_plus_contributor(smi: str) -> str | None:
    """RDKit's charge-separated resonance structure (N+ or O+ with O-): a lone pair shared into the C=O. None if RDKit finds none."""
    for res in Chem.ResonanceMolSupplier(mol(smi), Chem.ALLOW_CHARGE_SEPARATION | Chem.KEKULE_ALL):
        if any(a.GetSymbol() in ("N", "O") and a.GetFormalCharge() == 1 for a in res.GetAtoms()):
            return Chem.MolToSmiles(res)
    return None


def quiz_a() -> None:
    """Stage A: u8-acidity, u8-tetrahedral, u8-ladder, u8-naming."""
    q = QA

    # u8-qa-rank (sort L2): a new family, the benzoyl ladder.
    cards = [("cl", "Benzoyl chloride", S["phcocl"], "benzoyl chloride", "Chloride leaves best of the four, so this is the top rung."),
             ("anh", "Benzoic anhydride", "O=C(OC(=O)c1ccccc1)c1ccccc1", "benzoic anhydride", "A carboxylate leaves here, one rung below the acyl chloride."),
             ("est", "Methyl benzoate", S["phcoome"], "methyl benzoate", "Methoxide leaves, a worse leaving group, so the ester sits mid-ladder."),
             ("amd", "Benzamide", "NC(=O)c1ccccc1", "benzamide", "Nitrogen leaves worst of the four, so the amide reacts last.")]
    ladder(q, "u8-qa-rank", cards, lambda s: -rank(s),
           "Rank by reactivity toward nucleophiles, most reactive first.",
           "Four benzoyl compounds, one ladder.",
           "acyl_reactivity", ("Most reactive", "Least reactive"),
           "Rank benzoyl chloride, benzoic anhydride, methyl benzoate and benzamide by reactivity toward nucleophiles, most reactive first.",
           ("The order is benzoyl chloride, benzoic anhydride, methyl benzoate, then benzamide.",
            "The ring is the same on all four, so only the group on the C=O carbon decides. The better it leaves, the higher the rung.",
            "Name the group on each C=O carbon: Cl, O-C(=O), O-CH₃ or NH₂."),
           [("reversed", ["amd", "est", "anh", "cl"], "ordering_is_reversed",
             ("The list runs least reactive first.", "Benzamide reacts last, so it belongs at the end.", "Put benzoyl chloride first.")),
            ("anh-est", ["cl", "est", "anh", "amd"], "ordering_one_adjacent_pair_swapped",
             ("Ester placed above anhydride.", "A carboxylate leaves better than methoxide, so the anhydride sits higher.", "Compare the anhydride with the ester."))],
           "Same ring, four groups on the C=O carbon. Chloride leaves best, then a carboxylate, then methoxide, then nitrogen, so the order is acyl chloride, anhydride, ester, amide.",
           prov("each card's class found by SMARTS and ranked on the ladder", CH_DER, LADDER_CONV), LAD, "nucleophilic_acyl_substitution")

    # u8-qa-tet-why (L2): after hydroxide adds, which one can lose a group.
    est, ket = "CCC(=O)OC", "CCC(C)=O"
    leaves = {"est": bool(sites(est)), "ket": bool(sites(ket))}
    got = "est" if leaves["est"] and not leaves["ket"] else "both" if all(leaves.values()) else None
    ask(q, "u8-qa-tet-why", "Hydroxide adds to methyl propanoate and to butan-2-one. Pick which then loses a group.",
        [("est", "The ester: CH₃O⁻ can leave",
          "Its tetrahedral carbon holds OCH₃, which can leave as methoxide. The C=O reforms, and that is substitution."),
         ("ket", "The ketone: an ethyl group can leave",
          "A ketone's carbon holds only carbon groups. CH₃CH₂⁻ is far too strong a base to leave, so the ketone stays added."),
         ("both", "Both, each loses a group",
          "Only the ester carries a group that can leave. The ketone keeps every group it had.")],
        {"est": "est", "ket": "ket", "both": "both"}, got, "est",
        "After addition, the C=O can only reform by pushing a group out. The ester carries OCH₃, which leaves as methoxide. The ketone carries only carbon groups, and a carbanion never leaves, so it stops at addition.",
        prov("SMARTS finds a leaving group (Cl, O or N) on the acyl carbon of the ester and none on the ketone", CH_DER),
        pair(named(est, "methyl propanoate"), named(ket, "butan-2-one")), level=2, concepts=NAS)

    # u8-qa-space-u7-co2 (L2, spaced from Unit 7). The plan's bromobenzene would give benzoic acid, and
    # u8-acd-bicarb already washes benzoic acid with bicarbonate; 2-bromobutane stands in.
    st = "CCC(C)Br"
    acid = run_route(st, ["Mg", "CO2", "H3O+"])
    if acid is None or canon(acid) != canon("CCC(C)C(=O)O"):
        fail(f"u8-qa-space-u7-co2: the route gives {acid}, not 2-methylbutanoic acid")
    check_name(acid, "2-methylbutanoic acid", "u8-qa-space-u7-co2 product")
    pka_a = pka_of(acid)
    ask(q, "u8-qa-space-u7-co2", "2-Bromobutane: 1. Mg 2. CO₂ 3. H₃O⁺. Pick the wash that pulls the acid into water.",
        [("bicarb", "Aqueous NaHCO₃",
          f"Bicarbonate's conjugate acid, carbonic acid, has pKa {pk('carbonic_acid')}, above the acid's {pk('carboxylic_acid')}. So it takes the acid's proton, and the salt dissolves in water."),
         ("water", "Water alone",
          f"Water's conjugate acid, H₃O⁺, has pKa {mpk('hydronium')}, far below {pk('carboxylic_acid')}. Water barely takes the proton, so the neutral acid stays in the ether."),
         ("hcl", "Aqueous HCl",
          "An acid adds protons, it does not remove them. The carboxylic acid stays neutral and stays in the ether.")],
        {"bicarb": PKA_TABLE["carbonic_acid"] > pka_a, "water": PKA_TABLE["hydronium"] > pka_a, "hcl": None}, True, "bicarb",
        f"The Grignard adds to CO₂ and workup gives 2-methylbutanoic acid, one carbon longer (Unit 7). To pull it into water a base must take its proton. With bicarbonate, {gap('carbonic_acid', 'carboxylic_acid')}, so the salt side wins about {odds('carbonic_acid', 'carboxylic_acid')} to 1. Water's conjugate acid is stronger than the acid, so water alone cannot.",
        prov("Unit 7's carbonation run on 2-bromobutane; each base's conjugate acid compared with the product's pKa on the course ladder", "ch. 20, section 20.3", PKA_SRC),
        lead(st, "2-bromobutane", f"2-bromobutane. pKa: carboxylic acid {pk('carboxylic_acid')}, carbonic acid {pk('carbonic_acid')}, H₃O⁺ {mpk('hydronium')}"),
        level=2, concepts=("pka_keq_viability", "nucleophilic_addition_carbon"))

    # u8-qa-down (L2): which conversion needs activation; one option is the acid-to-amide salt trap.
    moves = {"acid": ("CCCC(=O)O", "CCCC(N)=O"), "cl": ("CCCC(=O)Cl", "CCCC(N)=O"), "anh": ("CCCC(=O)OC(=O)CCC", "CCCC(=O)OCC")}
    ask(q, "u8-qa-down", "Pick the conversion that needs an activating reagent before it will go.",
        [("acid", "Butanoic acid to butanamide",
          "That is downhill, but the amine takes the acid's O-H proton first and a salt forms. The acid has to be activated, with SOCl₂ or DCC."),
         ("cl", "Butanoyl chloride to butanamide",
          "Acyl chloride to amide runs downhill, so ammonia alone does it."),
         ("anh", "Butanoic anhydride to ethyl butanoate",
          "Anhydride to ester is one step down. Ethanol alone does it.")],
        {k: has(a, ACID) or rank(a) <= rank(b) for k, (a, b) in moves.items()}, True, "acid",
        "Every downhill step runs on its own from an acyl chloride, an anhydride or an ester. A free acid is the exception: the amine is a base, so it takes the acid's proton before it can attack, and the salt goes no further without activation.",
        prov("ladder ranks of start and end compared; a CO2H start found by SMARTS", CH_DER, LADDER_CONV + "; " + SALT_CONV),
        lead("CCCC(=O)O", "butanoic acid", "three conversions"), level=2, concepts=LAD, convention=LADDER_CONV)

    # u8-qa-space-u2-keq (L2, spaced from Unit 2, the cross-cutting item for a unit's first quiz).
    acoh, eto = S["acoh"], lose_h("CCO")
    wins = "right" if pka_of("CCO") > pka_of(acoh) else "left"
    ask(q, "u8-qa-space-u2-keq", f"Acetic acid (pKa {pk('carboxylic_acid')}) meets ethoxide. Ethanol has pKa {pk('alcohol')}. Pick the side that wins.",
        [("right", "Acetate and ethanol",
          f"Ethanol, pKa {pk('alcohol')}, is the weaker acid, so the side holding it wins. Acetate is the weaker base."),
         ("left", "Acetic acid and ethoxide",
          f"That side holds the stronger acid, acetic acid at pKa {pk('carboxylic_acid')}. Equilibrium runs away from the stronger acid."),
         ("none", "No reaction: ethoxide takes no proton",
          "Ethoxide is a strong base, and the acid's O-H is the most acidic H here. The proton moves.")],
        {"right": "right", "left": "left", "none": None}, wins, "right",
        f"Equilibrium favours the side with the weaker acid. Acetic acid has pKa {pk('carboxylic_acid')} and ethanol {pk('alcohol')}: {gap('alcohol', 'carboxylic_acid')}, so acetate and ethanol win by about {odds('alcohol', 'carboxylic_acid')} to 1. That is Unit 2's rule, used on a carboxylic acid.",
        prov("both pKa values read off the course ladder and compared, as Unit 2 does", "ch. 20, section 20.2", PKA_SRC),
        pair(named(acoh, "acetic acid"), named(eto, "ethanolate", "ethoxide")), level=2, concepts=("pka_keq_viability",))

    # u8-qa-draw (L3): an ester and excess ammonia.
    s = "COC(=O)C(C)C"
    ans = acyl_sub(s, "[*]N")[0]
    draw(q, "u8-qa-draw", "Draw what methyl 2-methylpropanoate gives with excess NH₃.",
         "Draw one neutral organic product.",
         structure(s, "methyl 2-methylpropanoate", "methyl 2-methylpropanoate + excess NH₃"), ans, "2-methylpropanamide",
         "NH₃ adds to the C=O carbon, then the C=O reforms and pushes out methoxide. Ester to amide is a step down the ladder.",
         "Keep the four-carbon acyl part. Swap the OCH₃ for NH₂.",
         "Add, then eliminate. Ammonia adds to the ester's C=O carbon, the tetrahedral intermediate collapses, and methoxide leaves because amide sits below ester on the ladder. The product is 2-methylpropanamide.",
         prov("Rule S with NH3 on the ester", CH_DER, LADDER_CONV),
         [("acid", "CC(C)C(=O)O", "2-methylpropanoic acid",
           "That is what water would give. Here ammonia is the nucleophile, so N takes the place of OCH₃."),
          ("nme", "CNC(=O)C(C)C", "N,2-dimethylpropanamide",
           "The methyl leaves with its oxygen, as methanol. It never moves onto the N.")],
         NAS)


def quiz_b() -> None:
    """Stage B: u8-to-acylcl, u8-acylcl-all, u8-to-anhydride, u8-anhydride. HVZ and Steglich are not assumed."""
    q = QB

    # u8-qb-route (L2). The plan's N,N-dimethylbenzamide is u8-all-dimethyl's product; 3-methylbutanoic acid stands in.
    acid = "CC(C)CC(=O)O"
    acl = acyl_sub(acid, "[*]Cl", ACID)[0]
    amide = acyl_sub(acl, nu_of("CNC", "[NX3;H1]"))[0]
    target = opsin_smiles("N,N,3-trimethylbutanamide")
    ask(q, "u8-qb-route", "3-Methylbutanoic acid must become N,N,3-trimethylbutanamide. Pick the route.",
        [("socl2", "1. SOCl₂ 2. two HN(CH₃)₂",
          "SOCl₂ climbs to the acyl chloride. One dimethylamine makes the amide and the second takes the HCl."),
         ("amine", "Two HN(CH₃)₂, no SOCl₂",
          "The amine takes the acid's proton and the two make a salt. The acid has to climb first."),
         ("meoh", "1. SOCl₂ 2. CH₃OH",
          "The climb is right, but methanol makes the methyl ester, not the amide.")],
        {"socl2": canon(amide), "amine": canon(proton_transfer(acid, "CNC")), "meoh": canon(acyl_sub(acl, "[*]OC")[0])},
        canon(target), "socl2",
        "Climb once, then walk down. SOCl₂ turns the acid into its acyl chloride, the top rung. Dimethylamine then takes it down to the amide, and a second equivalent mops up the HCl so the first is not lost as a salt.",
        prov("rule S with Cl, then with dimethylamine; the salt by proton transfer; the key equals OPSIN's reading of the target name", CH_DER, SALT_CONV),
        pair(named(acid, "3-methylbutanoic acid"), named(target, "N,N,3-trimethylbutanamide", "N,N,3-trimethylbutanamide, the target")),
        level=2, concepts=NAS, convention=SALT_CONV)

    # u8-qb-space-u5-socl2 (L2, spaced from Unit 5). Butanoic acid and SOCl₂ is u8-acl-meet; hexanoic acid stands in.
    alc, acid6 = "CCCCCCO", "CCCCCC(=O)O"
    rcl = oh_to_cl(alc)
    acl6 = acyl_sub(acid6, "[*]Cl", ACID)[0]
    pick(q, "u8-qb-space-u5-socl2", "SOCl₂ turns hexan-1-ol into 1-chlorohexane. Pick what it makes from hexanoic acid.",
         [o("acl", acl6, "hexanoyl chloride", "Same job as on the alcohol: the OH is swapped for Cl. The C=O stays."),
          o("alkyl", rcl, "1-chlorohexane", "That has lost the C=O. On the acid only the OH is swapped, and the carbonyl stays."),
          o("acid", acid6, "hexanoic acid", "SOCl₂ reacts with any OH it meets, the acid's included.", "No change")],
         [acl6], "acl",
         "SOCl₂ does one job on both: it turns an OH into a leaving group and puts Cl in its place. On an alcohol that gives an alkyl chloride (Unit 5). On an acid the C=O stays, so you get the acyl chloride.",
         prov("Unit 5's SOCl2 step on the alcohol (C-OH to C-Cl), rule S with Cl on the acid", CH_DER),
         pair(named(alc, "hexan-1-ol", "hexan-1-ol + SOCl₂ (Unit 5)"), named(acid6, "hexanoic acid", "hexanoic acid + SOCl₂")),
         level=2, concepts=("substitution_and_elimination", "nucleophilic_acyl_substitution"))

    # u8-qb-anh-vs-cl (L2): an anhydride's byproduct against an acyl chloride's.
    anh = "CCCC(=O)OC(=O)CCC"
    main, _ = acyl_sub(anh, nu_of("CN", "[NX3;H2]"))
    cands = {"acid": "CCCC(=O)O", "hcl": "Cl", "h2o": "O"}
    ask(q, "u8-qb-anh-vs-cl", "Butanoic anhydride and CH₃NH₂ make N-methylbutanamide. Pick the byproduct.",
        [("acid", "Butanoic acid",
          "The anhydride's other half leaves as a carboxylate and picks up the H from N. One acyl group is wasted."),
         ("hcl", "HCl",
          "HCl comes off when an acyl chloride is the partner. An anhydride has no Cl to lose."),
         ("h2o", "Water",
          "No oxygen leaves as water here. The leaving group is the anhydride's second acyl half.")],
        {k: k for k in cands}, byproduct([anh, "CN"], [main], cands), "acid",
        "Same amine, two partners, two byproducts. An acyl chloride loses Cl and gives HCl. An anhydride loses its other half, a carboxylate, which ends up as butanoic acid, so half the acyl groups are wasted.",
        prov("RDKit atom balance over three candidates", CH_DER),
        lead(anh, "butanoic anhydride", "butanoic anhydride + CH₃NH₂"), level=2, concepts=NAS,
        tiles={"acid": named(cands["acid"], "butanoic acid"), "hcl": oc.small("hcl"), "h2o": oc.small("water")})

    # u8-qb-space-name (L2): the plan's held item, played because u8-naming is built above it (owner, 30 Nov).
    key = opsin_smiles("N,N-diethylpropanamide")
    if not COLLECT and key != canon("CCC(=O)N(CC)CC"):
        fail(f"u8-qb-space-name: OPSIN reads N,N-diethylpropanamide as {key}")
    pick(q, "u8-qb-space-name", "Pick N,N-diethylpropanamide.",
         [("key", "CCC(=O)N(CC)CC", "N,N-diethylpropanamide", "Three-carbon chain, two ethyls on N",
           "Propanamide is the three-carbon chain with C(=O)N. N,N-diethyl puts both ethyls on the nitrogen."),
          ("one", "CCNC(=O)CC", "N-ethylpropanamide", "Three-carbon chain, one ethyl on N",
           "N,N- means two groups on the nitrogen, here two ethyls. This one has only one."),
          ("chain", "CCCCC(=O)NCC", "N-ethylpentanamide", "Five-carbon chain, one ethyl on N",
           "This moves one ethyl off N into the chain, giving five carbons. Both ethyls carry the locant N.")],
         [key], "key",
         "Each group on the nitrogen takes the locant N, so N,N-diethyl means two ethyls, both on N. The chain is the acid part only: propanamide, three carbons ending in C(=O)N.",
         prov("name to structure; the key is the option equal to OPSIN's reading of the asked name, canonicalised by RDKit", NAME_SEC),
         structure("CCC(N)=O", "propanamide", "propanamide, the parent"), level=2, concepts=NAMING)

    # u8-qb-byproduct (L2): which reagent gives CO₂, CO and HCl, on a new acid.
    acid = "OC(=O)C1CCCCC1"
    main = acyl_sub(acid, "[*]Cl", ACID)[0]
    gases = ["O=C=O", "[C-]#[O+]", "Cl"]
    ask(q, "u8-qb-byproduct", "This acid becomes its acyl chloride and gives off CO₂, CO and HCl. Pick the reagent.",
        [("oxalyl", "Oxalyl chloride, (COCl)₂",
          "Oxalyl chloride does SOCl₂'s job and falls apart into CO₂, CO and HCl. The atoms balance."),
         ("socl2", "SOCl₂",
          "SOCl₂ does the same job but gives off SO₂ and HCl. It has no carbon to lose as CO or CO₂."),
         ("hcl", "HCl",
          "HCl cannot swap the acid's OH for Cl, and it has no carbon to give off.")],
        {"oxalyl": balances([acid, OXALYL], [main] + gases), "socl2": balances([acid, SOCL2], [main] + gases),
         "hcl": balances([acid, "Cl"], [main] + gases)}, True, "oxalyl",
        "Both reagents climb from the acid to the acyl chloride and both leave only gases. Count the atoms to tell them apart: only oxalyl chloride carries the two extra carbons that leave as CO₂ and CO.",
        prov("RDKit atom balance of each reagent against the acyl chloride plus CO2, CO and HCl", CH_DER),
        lead(acid, "cyclohexanecarboxylic acid", "cyclohexanecarboxylic acid"), level=2, concepts=NAS,
        tiles={"oxalyl": oc.small("oxalyl"), "socl2": oc.small("socl2"), "hcl": oc.small("hcl")})

    # u8-qb-space-ladder (L2, Stage A in Stage B): why the acid makes a salt and the acyl chloride an amide.
    acoh, acl2 = S["acoh"], S["acetyl_cl"]
    ask(q, "u8-qb-space-ladder", "With ethanamine, acetic acid gives a salt but acetyl chloride an amide. Choose why.",
        [("proton", "The acid's O-H proton goes to N first",
          "Ethanamine is a base. Acetic acid hands it a proton before N can attack the C=O, and the salt stops there. Acetyl chloride has no O-H to give."),
         ("nuc", "Ethanamine cannot attack a C=O",
          "It attacks acetyl chloride's C=O readily, which is how the amide forms."),
         ("rung", "Acetic acid sits above acetyl chloride",
          "It is the other way round: the acyl chloride is the top rung and the acid sits lower.")],
        {"proton": has(acoh, ACID) and not has(acl2, ACID), "nuc": None, "rung": rank(acoh) > rank(acl2)}, True, "proton",
        "Both could swap the group on the C=O for N. But ethanamine is a base and acetic acid carries an acidic O-H, so the proton moves first and the salt forms. Acetyl chloride has no O-H, so the amine attacks the C=O and the amide forms.",
        prov("SMARTS finds the CO2H on the acid and none on the acyl chloride; ladder ranks compared", CH_DER, SALT_CONV),
        pair(named(acoh, "acetic acid"), named(acl2, "acetyl chloride")), level=2, concepts=LAD, convention=SALT_CONV)

    # u8-qb-draw (L3): climb, then down to the amide.
    acid = "CCC(=O)O"
    acl = acyl_sub(acid, "[*]Cl", ACID)[0]
    ans = acyl_sub(acl, nu_of("CCN", "[NX3;H2]"))[0]
    draw(q, "u8-qb-draw", "Draw what propanoic acid gives with 1. SOCl₂ 2. excess ethanamine.",
         "Draw one neutral organic product.",
         structure(acid, "propanoic acid", "propanoic acid: 1. SOCl₂ 2. excess CH₃CH₂NH₂"), ans, "N-ethylpropanamide",
         "SOCl₂ climbs to propanoyl chloride. Ethanamine then swaps the Cl for N, and the extra amine takes the HCl.",
         "Keep the three-carbon acyl part. Put an NH with an ethyl on the C=O carbon.",
         "Two steps, each met alone. SOCl₂ turns the acid's OH into Cl, the top rung. Ethanamine then adds and chloride leaves, giving N-ethylpropanamide; the second equivalent of amine takes the HCl.",
         prov("rule S with Cl, then rule S with ethanamine", CH_DER),
         [("half", acl, "propanoyl chloride",
           "That is only the halfway point, after SOCl₂. The amine still swaps the Cl for N."),
          ("ester", "CCOC(=O)CC", "ethyl propanoate",
           "Ethanamine brings N, not O. The N bonds to the acyl carbon.")],
         NAS)


def quiz_c() -> None:
    """Stage C: u8-fischer, u8-hydrolysis, u8-transester. Carboxylate alkylation and diazomethane are not assumed."""
    q = QC

    # u8-qc-drive (L2): which change pushes a transesterification to completion.
    s = "CCCCC(=O)OC"
    main, rest = acyl_sub(s, nu_of("CCCO", "[OX2H]"))
    left, right = [s, "CCCO"], [main, *rest]
    ask(q, "u8-qc-drive", "Methyl pentanoate meets propan-1-ol and H⁺. Pick the change that pushes it to the end.",
        [("remove", "Distil off the methanol as it forms",
          "Methanol is a product. Taking it out as it forms pulls the equilibrium toward propyl pentanoate."),
         ("add", "Add more methanol",
          "Methanol is a product, so adding it pushes the equilibrium back toward methyl pentanoate."),
         ("cat", "Add more acid catalyst",
          "A catalyst speeds both directions equally. The reaction gets to the same mixture, only sooner.")],
        {"remove": shift("remove", "CO", left, right), "add": shift("add", "CO", left, right), "cat": None}, "forward", "remove",
        "Transesterification is an equilibrium: the two esters are about equal, so it stops part way. Taking a product out as it forms, here the low-boiling methanol, pulls it forward. A catalyst moves nothing.",
        prov("rule S with propan-1-ol; the shift of each change read off which side methanol is on", CH_DER, LE_CHAT),
        pair(named(s, "methyl pentanoate"), named(main, "propyl pentanoate", "propyl pentanoate, the target")),
        level=2, concepts=NAS, convention=LE_CHAT)

    # u8-qc-arrows (L2, F12): the one one-way step in saponification.
    s = "CCOC(=O)C(C)C"
    ret = PKA_TABLE["alcohol"] - PKA_TABLE["carboxylic_acid"]
    ask(q, "u8-qc-arrows", f"Ethyl 2-methylpropanoate in NaOH: acid pKa {pk('carboxylic_acid')}, ethanol pKa {pk('alcohol')}. Pick the one-way step.",
        [("deprot", "The new acid hands its proton to ethoxide",
          f"An acid-base step with a big gap: pKa {pk('carboxylic_acid')} against {pk('alcohol')}. The carboxylate it makes cannot take the proton back."),
         ("add", "Hydroxide adds to the C=O",
          "That step can run back: the intermediate can push hydroxide out again."),
         ("leave", "Ethoxide leaves the intermediate",
          "That step can run back too: ethoxide can add to the acid's C=O again.")],
        {"deprot": ret >= 5, "add": False, "leave": False}, True, "deprot",
        f"Every step before the last can run back. The last is an acid-base step: the new acid hands its proton to ethoxide. {gap('alcohol', 'carboxylic_acid')}, so it leans about {odds('alcohol', 'carboxylic_acid')} to 1 toward the carboxylate. That is the one-way arrow.",
        prov("both pKa values read off the course ladder and subtracted", CH_DER, SAPON_CONV),
        lead(s, "ethyl 2-methylpropanoate", "ethyl 2-methylpropanoate + NaOH"), level=2,
        concepts=("pka_keq_viability", "nucleophilic_acyl_substitution"), convention=SAPON_CONV)

    # u8-qc-space-acl (L2, Stage B in Stage C): which route needs excess ethanol.
    acid, est = S["phcooh"], S["phcooet"]
    acl = acyl_sub(acid, "[*]Cl", ACID)[0]
    if canon(fischer(acid, "CCO")[0]) != canon(est) or canon(acyl_sub(acl, "[*]OCC")[0]) != canon(est):
        fail("u8-qc-space-acl: a route does not reach ethyl benzoate")
    ask(q, "u8-qc-space-acl", "Two routes make ethyl benzoate from benzoic acid. Pick the one that needs excess ethanol.",
        [("fis", "Ethanol, H₂SO₄ (Fischer)",
          "Acid and ester sit on the same rung, so Fischer stops at an equilibrium. Excess ethanol pushes it toward the ester."),
         ("socl2", "1. SOCl₂ 2. ethanol, pyridine",
          "Acyl chloride to ester runs downhill and does not come back, so one equivalent of ethanol is enough."),
         ("neither", "Neither, both run to the end alone",
          "Fischer does not. Acid and ester sit on the same rung, so it needs a push.")],
        {"fis": rank(acid) == rank(est), "socl2": rank(acl) == rank(est), "neither": None}, True, "fis",
        "Look at where each last step starts on the ladder. Fischer goes from acid to ester, the same rung, so it settles at an equilibrium and needs excess ethanol or water removed. The acyl chloride starts at the top, so its step down to the ester is one way.",
        prov("rule S both ways; ladder ranks of the start and end of each last step compared", CH_DER, LADDER_CONV + "; " + LE_CHAT),
        pair(named(acid, "benzoic acid"), named(est, "ethyl benzoate")), level=2, concepts=LAD, convention=LE_CHAT)

    # u8-qc-mech-order (L2). The plan's sort of every Fischer step needs a card per protonated intermediate, which
    # the ladder helper cannot rank from a SMILES; this MCQ asks the step a student most often skips, the proton transfer.
    after = FISCHER_STEPS[FISCHER_STEPS.index("add") + 1]
    ask(q, "u8-qc-mech-order", "Fischer: methanol has just added to butanoic acid's protonated C=O. Pick the next step.",
        [("pt", "A proton moves onto one of the OH groups",
          "Water can only leave once an OH has been protonated. This proton transfer sets it up."),
         ("water", "Water leaves at once",
          "Without a proton on it, the group would have to leave as OH⁻, a poor leaving group. A proton moves onto it first."),
         ("reform", "The C=O reforms and pushes out methanol",
          "That runs the addition backwards. Going forward, a proton moves first, then water leaves.")],
        {"pt": "proton moves", "water": "water leaves", "reform": "back"}, after, "pt",
        "Fischer under acid moves protons on and off between the bond-making steps: protonate the C=O, add the alcohol, move a proton onto an OH, lose water, then lose the last proton from the C=O. Water leaves only as H₂O, never as OH⁻.",
        prov("the step after addition, read off the Fischer step order", CH_DER, FISCHER_CONV),
        lead("CCCC(=O)O", "butanoic acid", "butanoic acid + methanol, H⁺"), level=2, concepts=NAS, convention=FISCHER_CONV)

    # u8-qc-space-acid (L2, Stage A in Stage C): why the saponification product is drawn as the carboxylate.
    s = "CCOC(=O)CC(C)C"
    carb = saponify(s)[0]
    check_name(carb, "3-methylbutanoate", "u8-qc-space-acid product")
    ask(q, "u8-qc-space-acid", f"In excess NaOH (water pKa {pk('water')}), the acid (pKa {pk('carboxylic_acid')}) is drawn as its anion. Choose why.",
        [("base", "Hydroxide takes the acid's O-H proton",
          f"Water, hydroxide's conjugate acid, has pKa {pk('water')}, far above the acid's {pk('carboxylic_acid')}. So the proton moves to hydroxide."),
         ("na", "Sodium bonds to the acid's carbon",
          "Na⁺ only sits beside the O⁻ as a counter-ion. No bond to carbon forms."),
         ("never", "The acid never forms, the ester stays",
          "Hydroxide does hydrolyse the ester. The acid forms, then loses its proton at once.")],
        {"base": PKA_TABLE["water"] > PKA_TABLE["carboxylic_acid"], "na": None, "never": False}, True, "base",
        f"In excess hydroxide the solution sits far above pH {pk('carboxylic_acid')}. {gap('water', 'carboxylic_acid')}, so hydroxide pulls the acid's proton off, and the product stays as 3-methylbutanoate until acid workup.",
        prov("rule S with water then deprotonation; both pKa values read off the course ladder", "ch. 20, section 20.3", PKA_SRC),
        pair(named(s, "ethyl 3-methylbutanoate", "ethyl 3-methylbutanoate + excess NaOH"), named(carb, "3-methylbutanoate", "the product, as drawn")),
        level=2, concepts=("pka_keq_viability",))

    # u8-qc-draw (L3): saponify, then work up.
    s = "COC(=O)c1ccc(C)cc1"
    ans = gain_h(saponify(s)[0])
    draw(q, "u8-qc-draw", "Draw what methyl 4-methylbenzoate gives with 1. NaOH, heat 2. H₃O⁺.",
         "Draw the neutral product after workup.",
         structure(s, "methyl 4-methylbenzoate", "methyl 4-methylbenzoate: 1. NaOH, heat 2. H₃O⁺"), ans, "4-methylbenzoic acid",
         "Hydroxide swaps the OCH₃ for O⁻ and the carboxylate forms. The H₃O⁺ workup, its own step, puts the proton back.",
         "Keep the ring and both groups on it. Turn the CO₂CH₃ into CO₂H.",
         "Saponification ends at the carboxylate, 4-methylbenzoate, because base takes the new acid's proton. Acid workup then gives the neutral 4-methylbenzoic acid, and methanol comes off.",
         prov("rule S with water, deprotonation, then the proton put back at workup", CH_DER),
         [("ester", s, "methyl 4-methylbenzoate",
           "That is the start. Hydroxide swaps the OCH₃ for O⁻, and workup adds the H."),
          ("alc", "Cc1ccc(CO)cc1", "(4-methylphenyl)methanol",
           "Hydroxide never delivers hydride, so the C=O stays.")],
         NAS)


def quiz_d() -> None:
    """Stage D: u8-amide-hyd, u8-nitrile, u8-decarb. Kolbe and Hunsdiecker are not assumed."""
    q = QD

    # u8-qd-carbons (L2). 1-Bromobutane and NaCN is u8-nit-meet and u8-nit-count; 1-bromo-3-methylbutane stands in.
    st, tgt = "CC(C)CCBr", "CC(C)CCC(=O)O"
    by_cn = [p for p in nitrile_hydrolysis(sn2(st, "[*]C#N")[0]) if carbons(p) > 1][0]
    by_co2 = run_route(st, ["Mg", "CO2", "H3O+"])
    if canon(by_cn) != canon(tgt) or by_co2 is None or canon(by_co2) != canon(tgt):
        fail(f"u8-qd-carbons: the routes give {by_cn} and {by_co2}")
    added = {carbons(by_cn) - carbons(st), carbons(by_co2) - carbons(st)}
    ask(q, "u8-qd-carbons", "Two routes turn 1-bromo-3-methylbutane into 4-methylpentanoic acid. Pick what they share.",
        [("one", "Each adds exactly one carbon",
          f"The start has {carbons(st)} carbons and the acid {carbons(tgt)}. Cyanide brings one in one route, CO₂ in the other."),
         ("two", "Each adds two carbons",
          f"Count them: {carbons(st)} at the start, {carbons(tgt)} at the end. Only one carbon is new."),
         ("none", "Neither adds a carbon",
          "The CO₂H carbon is new in both: from cyanide in one route, from CO₂ in the other.")],
        {"one": 1, "two": 2, "none": 0}, added.pop() if len(added) == 1 else None, "one",
        f"Count carbons: the start has {carbons(st)}, the acid {carbons(tgt)}. Cyanide's carbon becomes the CO₂H after hydrolysis. CO₂'s carbon becomes the CO₂H after the Grignard adds to it and workup. Same new carbon, two ways in.",
        prov("SN2 then nitrile hydrolysis, and carbonation, each run on the bromide; RDKit counts carbons at both ends", CH_ACID),
        pair(named(st, "1-bromo-3-methylbutane", "1-bromo-3-methylbutane: NaCN, then H₃O⁺, heat; or Mg, CO₂, H₃O⁺"),
             named(tgt, "4-methylpentanoic acid")), level=2, concepts=ACIDS)

    # u8-qd-beta (L2): which acid loses CO2 on gentle heating.
    opts = [o("beta", "O=C(O)CC(=O)c1ccccc1", "3-oxo-3-phenylpropanoic acid",
              "The ketone C=O is on the carbon next to the CH₂ that holds the CO₂H. That spacing lets a six-membered ring form, and CO₂ leaves."),
            o("gamma", "CC(=O)CCC(=O)O", "4-oxopentanoic acid",
              "Here the ketone is one carbon too far away. The ring would be seven atoms, so CO₂ stays."),
            o("alpha", "CCC(=O)C(=O)O", "2-oxobutanoic acid",
              "The ketone sits right next to the CO₂H, too close for the six-membered ring."),
            o("plain", "CCCCC(=O)O", "pentanoic acid",
              "There is no second C=O at all, so nothing can take the acid's H in a ring.")]
    got = [s for _, s, _, _, _ in opts if decarboxylate(s)]
    if len(got) == 1 and ts_ring(got[0]) != 6:
        fail(f"u8-qd-beta: the cyclic path has {ts_ring(got[0])} atoms")
    pick(q, "u8-qd-beta", "Pick the acid that loses CO₂ on gentle heating.", opts, got, "beta",
         "Only a CO₂H whose alpha carbon bonds to another C=O carbon loses CO₂ easily. That C=O oxygen takes the acid's H through a six-membered ring. In the others the second C=O is too close, too far, or missing.",
         prov("Rule D on each option; the cyclic path counted by RDKit", CH_ALPHA),
         lead("O=C=O", "carbon dioxide", "four acids, gentle heat"), level=2, concepts=ACIDS)

    # u8-qd-amide-why (L2): the resonance argument, drawn. u8-amh-why asks the ladder reason; this asks the lone pair.
    amd, est = "CNC(C)=O", S["meoac"]
    res = n_plus_contributor(amd)
    if res is None:
        fail("u8-qd-amide-why: RDKit finds no N+ resonance structure for the amide")
    ask(q, "u8-qd-amide-why", "A peptide bond lasts in water but an ester linkage does not. Choose why.",
        [("lone", "N shares its lone pair into the C=O",
          "The second structure drawn puts C=N⁺ and O⁻. Nitrogen gives up its lone pair more than an ester's O does, so the C=O carbon is less positive."),
         ("plus", "The amide's C=O carbon is more positive",
          "It is less positive. The lone pair from N feeds into the C=O and soaks up some of the carbon's positive charge."),
         ("water", "Water cannot reach the amide's C=O",
          "Water reaches it fine. The C=O carbon is just a poor target, so hydrolysis needs strong acid or base and heat.")],
        {"lone": res is not None and n_plus_contributor(est) is None, "plus": False, "water": None}, True, "lone",
        "Draw the amide's second resonance structure: N's lone pair forms C=N⁺ and pushes the pi electrons onto O. Nitrogen shares its lone pair more readily than oxygen, so this matters more for an amide than an ester. The C=O carbon is less positive, and water alone cannot hydrolyse it.",
        prov("RDKit ResonanceMolSupplier, charge separation allowed, finds the N+ / O- structure for the amide and none for the ester", CH_DER, DONATE_CONV),
        pair(named(amd, "N-methylacetamide"), named(res or amd, "N-methylacetamide", "N-methylacetamide, second resonance structure", check=False)),
        level=2, concepts=("resonance_delocalisation",), convention=DONATE_CONV)

    # u8-qd-space-sapon (L2, Stage C in Stage D): both products end as anions.
    s = "CC(=O)Oc1ccccc1"
    carb, rest = saponify(s)
    phen = [r for r in rest if has(r, "c[OX2H1]")]
    phen_off = bool(phen) and pka_of(phen[0]) < PKA_TABLE["water"]
    got = ("acetate" if has(carb, "[CX3](=O)[O-]") else "acetic acid", "phenoxide" if phen_off else "phenol")
    ask(q, "u8-qd-space-sapon", f"Phenyl acetate meets excess NaOH. Phenol pKa {pk('phenol')}, water pKa {pk('water')}. Pick the two products.",
        [("both", "Acetate and phenoxide",
          f"Hydroxide hydrolyses the ester, and both pieces are acids. Phenol, pKa {pk('phenol')}, is stronger than water, {pk('water')}, so it loses its proton too."),
         ("phenol", "Acetate and phenol, neutral",
          f"Phenol is an acid, pKa {pk('phenol')}. Excess hydroxide, whose conjugate acid has pKa {pk('water')}, takes its proton."),
         ("acid", "Acetic acid and phenoxide",
          f"Acetic acid, pKa {pk('carboxylic_acid')}, is the stronger acid of the two. In excess base it is the first to lose its proton.")],
        {"both": ("acetate", "phenoxide"), "phenol": ("acetate", "phenol"), "acid": ("acetic acid", "phenoxide")}, got, "both",
        f"Hydroxide hydrolyses the ester, and the acetic acid loses its proton at once. Phenol comes off too, and it is also an acid: {gap('water', 'phenol')}, so excess hydroxide takes its proton about {odds('water', 'phenol')} to 1. Both organic products end as anions.",
        prov("rule S with water on the ester; each product's pKa read off the course ladder and compared with water's", CH_DER, PKA_SRC),
        lead(s, "phenyl acetate", "phenyl acetate + excess NaOH"), level=2, concepts=("pka_keq_viability",),
        tiles={"both": oc.together(named("CC(=O)[O-]", "acetate"), named("[O-]c1ccccc1", "phenoxide")),
               "phenol": oc.together(named("CC(=O)[O-]", "acetate"), named("Oc1ccccc1", "phenol")),
               "acid": oc.together(named(S["acoh"], "acetic acid"), named("[O-]c1ccccc1", "phenoxide"))})

    # u8-qd-space-u3-ox (L2, spaced from Unit 3): which route to benzoic acid adds a carbon.
    tol, brb = "Cc1ccccc1", "Brc1ccccc1"
    made = {"kmno4": kmno4(tol), "co2": carbonate("c1ccccc1")}
    for k, p in made.items():
        if canon(p) != canon(S["phcooh"]):
            fail(f"u8-qd-space-u3-ox: route {k} gives {p}")
    adds = {"kmno4": carbons(made["kmno4"]) - carbons(tol), "co2": carbons(made["co2"]) - carbons(brb)}
    one_c = [k for k, v in adds.items() if v == 1]
    ask(q, "u8-qd-space-u3-ox", "Both routes give benzoic acid. Pick the one that adds a carbon to its start.",
        [("co2", "The bromobenzene route",
          f"Bromobenzene has {carbons(brb)} carbons and benzoic acid {carbons(S['phcooh'])}. CO₂ brings the new one."),
         ("kmno4", "The toluene route",
          f"Toluene already has {carbons(tol)} carbons. KMnO₄ only oxidises its CH₃ to CO₂H (Unit 3)."),
         ("both", "Both add one carbon",
          f"Only one does. Toluene has {carbons(tol)} carbons, the same as benzoic acid.")],
        {"co2": "co2", "kmno4": "kmno4", "both": "both"}, one_c[0] if len(one_c) == 1 else None, "co2",
        f"Count carbons. Toluene and benzoic acid both have {carbons(tol)}, so KMnO₄ adds none: it turns the CH₃ already there into CO₂H. Bromobenzene has {carbons(brb)}, and CO₂ on its Grignard adds the seventh.",
        prov("Unit 3's side-chain oxidation and Unit 7's carbonation, each run; RDKit counts carbons", CH_ACID, BENZYLIC_CONV),
        pair(named(tol, "toluene", "toluene, hot KMnO₄ (Unit 3)"), named(brb, "bromobenzene", "bromobenzene: 1. Mg 2. CO₂ 3. H₃O⁺")),
        level=2, concepts=("multistep_synthesis",), convention=BENZYLIC_CONV)

    # u8-qd-draw (L3): a beta-keto acid, heated.
    s = "CC(=O)C(C)C(=O)O"
    got = decarboxylate(s)
    if len(got) != 1:
        fail("u8-qd-draw: rule D gives no single product")
    draw(q, "u8-qd-draw", "Draw what 2-methyl-3-oxobutanoic acid gives on gentle heating.",
         "Draw one neutral organic product.",
         structure(s, "2-methyl-3-oxobutanoic acid", "2-methyl-3-oxobutanoic acid, heat"), got[0], "butan-2-one",
         "The CO₂H sits on the carbon next to the ketone's C=O, so it leaves as CO₂ through a six-membered ring. The enol formed then settles into the ketone.",
         "Remove the whole CO₂H. Keep the ketone and the four carbons left.",
         "A beta-keto acid loses CO₂ on gentle heating. The ketone oxygen takes the acid's H in a six-membered ring, CO₂ leaves, and the enol tautomerises to butan-2-one.",
         prov("Rule D; the cyclic path counted by RDKit", CH_ALPHA),
         [("enol", "CC(O)=CC", "but-2-en-2-ol",
           "That is the enol, the form CO₂ leaves behind. It tautomerises to the ketone, which is what you isolate."),
          ("kept", "CC(=O)C(C)C", "3-methylbutan-2-one",
           "That keeps five carbons. The carboxyl carbon leaves as CO₂, so four are left.")],
         ACIDS)


def quiz_e() -> None:
    """Stage E: u8-lialh4, u8-dibal, u8-organomet, u8-gilman, u8-synthesis. NaBH4 and Weinreb are not assumed."""
    q = QE

    # u8-qe-reagent-pick (L2): to the aldehyde, or on to the alcohol.
    s, ald = "CCCCCC(=O)OC", "CCCCCC=O"
    d = [x for x in dibal(s) if carbons(x) > 1]
    lah = [x for x in lialh4(s) if carbons(x) > 1]
    ask(q, "u8-qe-reagent-pick", "Methyl hexanoate must become hexanal and stop there. Pick the reagent.",
        [("dibal", "One DIBAL-H at −78 °C, then H₂O",
          "Cold and one equivalent, DIBAL-H cuts the ester to the aldehyde and stops."),
         ("lah", "LiAlH₄, then H₃O⁺",
          "LiAlH₄ does not stop at the aldehyde. It takes the ester on to hexan-1-ol."),
         ("nabh4", "NaBH₄ in methanol",
          "NaBH₄ leaves an ester alone (Unit 7), so nothing happens.")],
        {"dibal": canon(d[0]) if len(d) == 1 else None, "lah": canon(lah[0]) if len(lah) == 1 else None, "nabh4": canon(nabh4(s))},
        canon(ald), "dibal",
        "An ester to an aldehyde is one step down the oxidation ladder, and most hydrides go further. One equivalent of DIBAL-H in the cold stops at the aldehyde. LiAlH₄ reduces it again, to the primary alcohol.",
        prov("rule R with DIBAL-H, LiAlH4 and NaBH4 run on the ester", CH_DER, DIBAL_CONV + "; " + NAB_CONV),
        pair(named(s, "methyl hexanoate"), named(ald, "hexanal", "hexanal, the target")), level=2, concepts=RED, convention=DIBAL_CONV)

    # u8-qe-cuprate-vs-grignard (L2, the near-miss pair). Butanoyl chloride with excess CH₃MgBr is u8-gil-vs;
    # pentanoyl chloride stands in.
    s = "CCCCC(=O)Cl"
    p = grignard_twice(s, "C")[0]
    k = once(s, "C")[0]
    pick(q, "u8-qe-cuprate-vs-grignard", "Pentanoyl chloride takes excess CH₃MgBr, then H₃O⁺. Pick the product.",
         [o("alc", p, "2-methylhexan-2-ol", "Two methyls: one swaps out the Cl, the second adds to the ketone that forms."),
          o("ket", k, "hexan-2-one", "That is where (CH₃)₂CuLi stops. Excess Grignard adds again to the ketone."),
          o("sec", "CCCCC(C)O", "hexan-2-ol", "Only one methyl and an H would need a hydride. Here both new groups are methyls.")],
         [p], "alc",
         "A Grignard first swaps out the Cl, giving hexan-2-one. That ketone is open to attack too, so a second methyl adds and workup gives the tertiary alcohol. To stop at the ketone, use the cuprate.",
         prov("Rule G run to the second addition; the cuprate's stop shown for contrast", CH_DER, GILMAN_CONV),
         lead(s, "pentanoyl chloride", "pentanoyl chloride + excess CH₃MgBr"), level=2, concepts=NUCC, convention=GILMAN_CONV)

    # u8-qe-space-u7-hydride (L2, spaced from Unit 7): NaBH4 on a formyl ester.
    s = "COC(=O)c1ccc(C=O)cc1"
    nab = nabh4(s)
    diol = [x for x in lialh4(s) if carbons(x) > 1][0]
    pick(q, "u8-qe-space-u7-hydride", "Methyl 4-formylbenzoate takes NaBH₄ in methanol. Pick the product.",
         [o("nab", nab, "methyl 4-(hydroxymethyl)benzoate", "NaBH₄ reduces the aldehyde to CH₂OH and leaves the ester."),
          o("lah", diol, "[4-(hydroxymethyl)phenyl]methanol", "That is LiAlH₄'s product: it reduces the ester as well."),
          o("swap", "O=Cc1ccc(CO)cc1", "4-(hydroxymethyl)benzaldehyde", "That reduces the ester and keeps the aldehyde, the opposite of NaBH₄'s choice.")],
         [nab], "nab",
         "NaBH₄ is the mild hydride (Unit 7): it reduces aldehydes and ketones and leaves esters. Only the CHO becomes CH₂OH. LiAlH₄ would reduce both groups, giving the diol.",
         prov("rule R with NaBH4 (aldehyde only) and with LiAlH4 (both groups)", CH_DER, NAB_CONV),
         lead(s, "methyl 4-formylbenzoate", "methyl 4-formylbenzoate + NaBH₄"), level=2, concepts=RED, convention=NAB_CONV)

    # u8-qe-web (match L2, F15): a benzoic acid web with five arrows.
    web = {"acid": S["phcooh"], "cl": S["phcocl"], "est": S["phcoome"], "amd": "NC(=O)c1ccccc1",
           "alc": "OCc1ccccc1", "ket": "CC(=O)c1ccccc1"}

    def main_of(frs: list[str]) -> str | None:
        big = [f for f in frs if carbons(f) > 1]
        return big[0] if len(big) == 1 else None

    reagents = {
        "SOCl₂": lambda s: acyl_sub(s, "[*]Cl", ACID)[0] if has(s, ACID) else None,
        "Methanol, pyridine": lambda s: acyl_sub(s, "[*]OC")[0] if acyl_class(s) in ("acyl chloride", "anhydride") else None,
        "Two NH₃": lambda s: acyl_sub(s, "[*]N")[0] if acyl_class(s) in ("acyl chloride", "anhydride") else None,
        "LiAlH₄, then H₂O": lambda s: main_of(lialh4(s)),
        "(CH₃)₂CuLi": lambda s: once(s, "C")[0] if acyl_class(s) == "acyl chloride" else None,
    }

    def reagent_for(a: str, b: str) -> str | None:
        hits = [r for r, f in reagents.items() if (p_ := f(web[a])) is not None and canon(p_) == canon(web[b])]
        return hits[0] if len(hits) == 1 else None

    arrows = [("up", "Acid to acyl chloride", "acid", "cl", "SOCl₂", "Only SOCl₂ climbs, by swapping the acid's OH for Cl."),
              ("est", "Acyl chloride to ester", "cl", "est", "Methanol, pyridine", "Methanol takes the acyl chloride one step down. Pyridine takes the HCl."),
              ("amd", "Acyl chloride to amide", "cl", "amd", "Two NH₃", "One NH₃ makes the amide, the second takes the HCl."),
              ("red", "Ester to primary alcohol", "est", "alc", "LiAlH₄, then H₂O", "LiAlH₄ reduces the ester past the aldehyde to the CH₂OH."),
              ("ket", "Acyl chloride to ketone", "cl", "ket", "(CH₃)₂CuLi", "The cuprate swaps Cl for CH₃ and stops at the ketone.")]
    match(q, "u8-qe-web", "Match each arrow on the benzoic acid web to its reagent.",
          "Each reagent is used once.",
          [(pid, left, right, why, reagent_for(a, b)) for pid, left, a, b, right, why in arrows],
          "SOCl₂ is the one way up, from the acid to the acyl chloride. From the top, an alcohol gives the ester, ammonia the amide and a cuprate the ketone, each one step down. LiAlH₄ then takes the ester past the aldehyde to the alcohol.",
          prov("each reagent run on each arrow's start; the authored reagent is the only one that lands on the arrow's end", CH_DER, LADDER_CONV + "; " + GILMAN_CONV),
          SYN, levels=(2,))

    # u8-qe-over (L2): one equivalent of Grignard on an ester. Methyl acetate is u8-org-count's; ethyl propanoate stands in.
    s = "CCOC(=O)CC"
    twice = grignard_twice(s, "C")[0]
    per_ester = carbons(twice) - carbons(acyl_sub(s, "[*]O")[0])
    check_name(twice, "2-methylbutan-2-ol", "u8-qe-over alcohol")
    ask(q, "u8-qe-over", "Ethyl propanoate takes one equivalent of CH₃MgBr, then H₃O⁺. Pick what the flask holds.",
        [("mix", "2-Methylbutan-2-ol and leftover ester",
          "The ketone that forms is attacked faster than the ester, so it takes the next methyl. Half the ester ends as the alcohol, half is untouched."),
         ("ket", "Butan-2-one only",
          "The ketone does form, but it is more reactive than the ester and grabs the next methyl before it can build up."),
         ("alc", "2-Methylbutan-2-ol only",
          "Each alcohol uses two methyls, so one equivalent can only turn half the ester into it.")],
        {"mix": 2, "ket": 1, "alc": None}, per_ester, "mix",
        "One equivalent is one methyl per ester. The first methyl turns an ester into butan-2-one, and a ketone is more reactive than an ester, so the next methyl goes to that ketone. Each alcohol uses two methyls, so half the ester is left over.",
        prov("Rule G: RDKit counts the methyls one ester takes", CH_DER, KETONE_FIRST),
        lead(s, "ethyl propanoate", "ethyl propanoate + one CH₃MgBr"), level=2, concepts=NUCC, convention=KETONE_FIRST)

    # u8-qe-space-nitrile (L2, Stage D in Stage E). Pentanenitrile to hexan-2-one is u8-syn-reagent; butanenitrile
    # with a phenyl Grignard stands in.
    nit = "CCCC#N"
    tgt = [x for x in nitrile_grignard(nit, "c1ccccc1") if carbons(x) > 1]
    vals = {"mg": canon(tgt[0]) if len(tgt) == 1 else None,
            "lah": canon(lialh4(nit)[0]),
            "h3o": canon([x for x in nitrile_hydrolysis(nit) if carbons(x) > 1][0])}
    ask(q, "u8-qe-space-nitrile", "Butanenitrile must become 1-phenylbutan-1-one. Pick the reagents.",
        [("mg", "1. C₆H₅MgBr 2. H₃O⁺",
          "The phenyl bonds to the nitrile carbon, and workup turns the C=N into C=O."),
         ("lah", "1. LiAlH₄ 2. H₂O",
          "LiAlH₄ adds hydride, not carbon. The nitrile becomes butan-1-amine."),
         ("h3o", "H₃O⁺, heat",
          "Acid and heat hydrolyse the nitrile to butanoic acid. No phenyl arrives.")],
        vals, canon("CCCC(=O)c1ccccc1"), "mg",
        "The product gained a phenyl on the old nitrile carbon, which is now a C=O. A Grignard bonds to the nitrile carbon, and the acid workup, its own step, turns the C=N into C=O.",
        prov("rule N with phenyl, rule R with LiAlH4, and nitrile hydrolysis, each run on butanenitrile", CH_ACID),
        pair(named(nit, "butanenitrile"), named("CCCC(=O)c1ccccc1", "1-phenylbutan-1-one", "1-phenylbutan-1-one, the target")),
        level=2, concepts=SYN)

    # u8-qe-synth (L2). The plan's typed synthesis waits on the open question about the synthesis checker, and its
    # benzoic acid to 1-phenylethan-1-one repeats u8-gil-meet's last step; a route pick on a new acid stands in.
    acid, tg = "CC(C)(C)C(=O)O", "CC(=O)C(C)(C)C"
    acl = acyl_sub(acid, "[*]Cl", ACID)[0]
    check_name(grignard_twice(acl, "C")[0], "2,3,3-trimethylbutan-2-ol", "u8-qe-synth option grig")
    ask(q, "u8-qe-synth", "2,2-Dimethylpropanoic acid must become 3,3-dimethylbutan-2-one. Pick the route.",
        [("right", "1. SOCl₂ 2. (CH₃)₂CuLi",
          "SOCl₂ climbs to the acyl chloride, and the cuprate swaps Cl for CH₃ and stops at the ketone."),
         ("grig", "1. SOCl₂ 2. excess CH₃MgBr 3. H₃O⁺",
          "The Grignard adds twice and gives 2,3,3-trimethylbutan-2-ol, past the ketone."),
         ("cu", "(CH₃)₂CuLi alone",
          "The cuprate needs an acyl chloride. The acid only loses its O-H proton to it.")],
        {"right": run_route(acid, ["SOCl2", "Me2CuLi"]), "grig": canon(grignard_twice(acl, "C")[0]), "cu": run_route(acid, ["Me2CuLi"])},
        canon(tg), "right",
        "Count carbons first: the ketone has one more, a methyl, on the old CO₂H carbon. Climb to the acyl chloride, then add one methyl and stop. Only the cuprate stops at the ketone.",
        prov("each route run through this unit's rules; only one ends at the target", SYN_SEC, GILMAN_CONV),
        pair(named(acid, "2,2-dimethylpropanoic acid"), named(tg, "3,3-dimethylbutan-2-one", "3,3-dimethylbutan-2-one, the target")),
        level=2, concepts=SYN, convention=GILMAN_CONV)

    # u8-qe-draw (L3). Pyrrolidine is drawn in u8-amh-lactam as "what LiAlH₄ would give"; piperidin-2-one stands in.
    lact = "O=C1CCCCN1"
    got = lialh4(lact)
    draw(q, "u8-qe-draw", "Draw what piperidin-2-one gives with 1. LiAlH₄ 2. H₂O.",
         "Draw one neutral organic product.",
         structure(lact, "piperidin-2-one", "piperidin-2-one: 1. LiAlH₄ 2. H₂O"), got[0], "piperidine",
         "LiAlH₄ takes the amide's C=O oxygen away completely and keeps the C-N bond, so the ring stays shut. The lactam becomes a cyclic amine.",
         "Keep the six-membered ring with its N. Turn the C=O into CH₂.",
         "An amide keeps its nitrogen and loses its oxygen under LiAlH₄. In a ring that means the ring survives, and the C=O becomes a CH₂: piperidine.",
         prov("Rule R with LiAlH4, amide O removed", CH_DER, LAH_CONV),
         [("open", "NCCCCCO", "5-aminopentan-1-ol",
           "That cuts the C-N bond, which is what an ester does. An amide keeps its C-N bond and loses only the C=O oxygen."),
          ("ol", "OC1CCCCN1", "piperidin-2-ol",
           "LiAlH₄ removes the amide's oxygen completely, so no OH is left on that carbon.")],
         RED)


def check_quizzes() -> None:
    """The plan's quiz rules: sizes, every item at L2 or L3, no brief on an MCQ, and a drawing last."""
    for node, size in QUIZ_SIZES.items():
        pool = POOLS.get(node, [])
        if len(pool) != size:
            fail(f"{node}: {len(pool)} items, the plan's size is {size}")
        for e in pool:
            item = e.get("item", {})
            beat = item.get("beat", {}) or e.get("beat", {})
            if beat.get("levels") and min(beat["levels"]) < 2:
                fail(f"{e.get('id') or beat.get('id')}: a quiz item below level 2")
            if item.get("kind") == "mcq" and "brief" in beat:
                fail(f"{e.get('id')}: a quiz MCQ with a hint")
        if pool and pool[-1].get("item", {}).get("kind") != "draw":
            fail(f"{node}: does not end on a drawing")


# ---------------------------------------------------------------------------
# Held-out twins, for test-outs only
# ---------------------------------------------------------------------------

# Audit 23 Oct (top-25 "close behind", section 6 "exam-only twins"): the section tests and the unit exam
# replayed lesson screens word for word. Each twin asks a level 2 lesson item's skill on a new molecule, is
# derived by the same rule, and is written to U8_TEST_ONLY, which no lesson plays (testOutPool.ts reads it).
HELD: set[str] = set()


def node_held() -> None:
    before = set(IDS)

    pc, _ = acyl_sub("CCC(=O)O", "[*]Cl", ACID)
    pe, _ = acyl_sub(pc, "[*]OC")
    pick("u8-to-acylcl", "u8-held-acl-next", "Propanoic acid goes through SOCl₂, then methanol.",
         [o("est", pe, "methyl propanoate", "SOCl₂ climbs to propanoyl chloride, then methanol takes it one step down to the ester."),
          o("cl", pc, "propanoyl chloride", "The acyl chloride is only the halfway point. Methanol then attacks it, pushing chloride out."),
          o("acid", "CCC(=O)O", "propanoic acid", "With no water in the flask, nothing turns the acyl chloride back into the acid. Methanol attacks it instead.")],
         [pe], "est", "Climb once with SOCl₂, then walk down to whatever derivative you need. From the acyl chloride every step is downhill, so the alcohol alone makes the ester.",
         prov("Rule S twice", CH_DER), lead("CCC(=O)O", "propanoic acid", "1. SOCl₂  2. methanol"), level=2, concepts=NAS)

    ring = "O=C1CCCC1C(=O)O"
    got = decarboxylate(ring)
    pick("u8-decarb", "u8-held-dec-ring", "Heat 2-oxocyclopentane-1-carboxylic acid.",
         [o("k", got[0], "cyclopentanone", "The CO₂H is on the carbon next to the ring C=O. It leaves as CO₂, after which the enol settles into the ketone."),
          o("acid", "OC(=O)C1CCCC1", "cyclopentanecarboxylic acid", "That has lost the ketone O. Heat takes off CO₂, nothing else."),
          o("ene", "O=C1C=CCC1", "cyclopent-2-en-1-one", "No H₂ is lost here. The alpha carbon gains an H.")],
         got, "k", "Ring or chain, a beta-keto acid loses CO₂, since all it needs is the CO₂H on the carbon next to the C=O.",
         prov("Rule D", CH_ALPHA), lead(ring, "2-oxocyclopentane-1-carboxylic acid", "β-keto acid, heat"), level=2, concepts=ACIDS)

    p, _ = grignard_twice("CCC(=O)OC", "c1ccccc1")
    pick("u8-organomet", "u8-held-org-phenyl", "Methyl propanoate takes excess C₆H₅MgBr, then H₃O⁺.",
         [o("t", p, "1,1-diphenylpropan-1-ol", "Both phenyls land on the old acyl carbon, next to its ethyl and new OH."),
          o("k", "CCC(=O)c1ccccc1", "1-phenylpropan-1-one", "A ketone forms on the way, yet excess Grignard adds to it again."),
          o("s", "CCC(O)c1ccccc1", "1-phenylpropan-1-ol", "Only one phenyl there. An ester takes two.")],
         [p], "t", "Two identical groups on the carbinol carbon is the fingerprint of ester plus Grignard, because both of them came from the same reagent.",
         prov("Rule G", CH_DER), lead("CCC(=O)OC", "methyl propanoate", "ester + excess C₆H₅MgBr"), level=2, concepts=NUCC)

    amd = "CCN(CC)C(C)=O"
    got = lialh4(amd)
    pick("u8-lialh4", "u8-held-lah-amide", "Reduce N,N-diethylacetamide with LiAlH₄, then H₂O.",
         [o("a", got[0], "N,N-diethylethanamine", "LiAlH₄ removes the amide's C=O oxygen while the C-N bond stays, which gives a tertiary amine."),
          o("alc", "CCO", "ethanol", "That cuts the C-N bond, the ester outcome. An amide keeps its N and loses its O."),
          o("sec", "CCNCC", "N-ethylethanamine", "The acetyl carbon is not cut off. It stays on N as a third ethyl.")],
         got, "a", "LiAlH₄ turns an amide into an amine with the same carbons, because it removes only the C=O oxygen and the C-N bond stays.",
         prov("Rule R with LiAlH4, amide O removed", CH_DER, LAH_CONV), lead(amd, "N,N-diethylacetamide", "amide + LiAlH₄"),
         level=2, concepts=RED, convention=LAH_CONV)

    est = "CCCOC(=O)c1ccc(C)cc1"
    carb, _ = saponify(est)
    pick("u8-hydrolysis", "u8-held-hyd-sapon", "Heat propyl 4-methylbenzoate with NaOH. One organic anion is left before workup.",
         [o("carb", carb, "4-methylbenzoate", "Hydroxide swaps the propoxy group for OH, then base takes the acid's proton. The carboxylate stays until workup."),
          o("acid", "Cc1ccc(C(=O)O)cc1", "4-methylbenzoic acid", "In NaOH the acid cannot survive, because it loses its proton. The acid only appears after acid workup."),
          o("alc", "Cc1ccc(CO)cc1", "(4-methylphenyl)methanol", "Hydroxide never delivers hydride, so no reduction product can form.")],
         [carb], "carb", "Saponification ends at the carboxylate. Base pulls the proton off the new acid at once, so the anion stays until workup.",
         prov("Rule S with water, then the CO2H deprotonated", CH_DER), lead(est, "propyl 4-methylbenzoate", "an aryl ester + NaOH"),
         level=2, concepts=NAS)

    HELD.update(IDS - before)


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

# u8-ladder's drafted items are WIRED (audit 23 Oct, top-25 #3): its lesson opened on the level 2-3 acyl
# sort with nothing before it. They now play as the lesson's meet, recognise and connect steps, and the
# authored sort (beats/template.ts LADDER_FOR_NODE) stays its order step, the way u5-oxidation was wired on
# 2026-10-20. The sort's four cards are drawn from the table below.
ACYL_SORT = "sort-acyl-reactivity"


def acyl_sort_figures() -> None:
    """Drawings for the authored acyl sort (beats/sort/ladders.ts), keyed by its card ids, one acetyl compound each."""
    cards = {"acid-chloride": (S["acetyl_cl"], "acetyl chloride"), "anhydride": (S["ac2o"], "acetic anhydride"),
             "ester": (S["etoac"], "ethyl acetate"), "amide": (S["acetamide"], "acetamide")}
    want = {"acid-chloride": "acyl chloride", "anhydride": "anhydride", "ester": "ester", "amide": "amide"}
    for card, (smi, _) in cards.items():
        if acyl_class(smi) != want[card]:
            fail(f"{ACYL_SORT} card {card}: {smi} is a {acyl_class(smi)}")
    SORT_FIGURES[ACYL_SORT] = {card: named(smi, name) for card, (smi, name) in cards.items()}


def build() -> None:
    # 1 Dec 2026: the plan's five stages in order, each closed by its quiz; side quests after their stage.
    # Stage A
    node_acidity()
    node_tetrahedral()
    node_ladder()
    node_naming()
    quiz_a()
    # Stage B
    node_to_acylcl()
    node_acylcl_all()
    node_to_anhydride()
    node_anhydride()
    node_hvz()
    node_steglich()
    quiz_b()
    # Stage C
    node_fischer()
    node_hydrolysis()
    node_transester()
    node_carboxylate_alk()
    node_diazomethane()
    quiz_c()
    # Stage D
    node_amide_hyd()
    node_nitrile()
    node_decarb()
    node_kolbe()
    node_hunsdiecker()
    quiz_d()
    # Stage E
    node_lialh4()
    node_dibal()
    node_organomet()
    node_gilman()
    node_synthesis()
    # 5 Dec 2026 (orgo2-dec04, piece units-8-9): route questions in u8-synthesis and the chosen exam (scripts/u8_dec04.py).
    import u8_dec04
    u8_dec04.build_all(sys.modules[__name__])
    node_nabh4()
    node_weinreb()
    quiz_e()
    node_held()
    acyl_sort_figures()
    check_quizzes()
    u8_dec04.finish(sys.modules[__name__])
    check_names()
    for node, entries in lesson_pools().items():
        if not 6 <= len(entries) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 8 (carboxylic acids and their derivatives) problem pools, a DRAFT.
 * GENERATED by scripts/u8_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (graph edits for
 * acyl substitution, the tetrahedral intermediate, reductions, organometallic
 * additions, nitrile chemistry, decarboxylation, HVZ, Kolbe and Hunsdiecker;
 * RDKit atom balance for byproducts; every name read back by OPSIN), and the
 * script refuses to write this file when an authored key disagrees with what
 * it derived. Where an answer rests on an authored convention RDKit cannot
 * check (the reactivity ladder order, which hydride or organometallic stops
 * where, Le Chatelier), the entry's provenance says so.
 *
 * Every pool in U8_POOLS is a LESSON pool: MCQs join the node's recognise
 * step, and the ladders and match boards fill the lesson's order and connect
 * slots (beats/template.ts planLesson). u8-ladder's pool opens its lesson,
 * and its authored sort ladder (LADDER_FOR_NODE) stays the order step, drawn
 * from U8_SORT_FIGURES["sort-acyl-reactivity"]. U8_TEST_ONLY holds held-out
 * twins of level 2 items (same rule, new molecule) that only test-outs draw.
 * Ladders are built with createProblem and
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
    # 1 Dec: a board is built at its first declared level, as content/u1/stage-cd.active.ts does, so the
    # stage quiz's level 2 board (u8-qe-web) plays at level 2. Lesson boards declare (1, 2), so they stay at 1.
    old = "buildMatchBoard(spec.beat, 1)"
    if old not in body:
        raise ValueError("content/u5/pools.ts match() helper changed; update ladder_helpers")
    return body.replace('"u5-pool"', '"u8-pool"').replace(old, "buildMatchBoard(spec.beat, spec.beat.levels[0] ?? 1)")


def ts(value) -> str:
    return json.dumps(pretty(value), ensure_ascii=False, indent=2)


def lesson_pools() -> dict[str, list[dict]]:
    return {n: [e for e in es if e.get("id") not in HELD] for n, es in POOLS.items()}


def held_pools() -> dict[str, list[dict]]:
    out = {n: [e for e in es if e.get("id") in HELD] for n, es in POOLS.items()}
    return {n: es for n, es in out.items() if es}


def emit_table(name: str, pools: dict[str, list[dict]], doc: str) -> list[str]:
    out = [doc, f"export const {name}: UnitPools = {{"]
    for node, entries in pools.items():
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
    out += emit_table("U8_POOLS", lesson_pools(), "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */")
    out += emit_table("U8_TEST_ONLY", held_pools(),
                      "/** Held-out twins keyed by the lesson they twin: test-outs only (tabs/pathway/testOutPool.ts), never a lesson. */")
    import u8_dec04
    out.append("/** The unit exam's sources, one list per stage, in lists beats/practice/pools.ts interleaves (UNIT-8-PLAN; scripts/u8_dec04.py). */")
    out.append("export const U8_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u8_dec04.EXAM_SOURCES) + ");" + chr(10))
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U8_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U8_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U8_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()
    HELD.clear()


def report_disagreements() -> None:
    """Where RDKit's own numbers and the ladder convention part ways, printed for the owner report."""
    four = [("acetyl chloride", S["acetyl_cl"]), ("acetic anhydride", S["ac2o"]), ("ethyl acetate", S["etoac"]), ("acetamide", S["acetamide"])]
    def charge(smi: str) -> float:
        m = Chem.AddHs(mol(smi))
        rdPartialCharges.ComputeGasteigerCharges(m)
        return max(m.GetAtomWithIdx(c).GetDoubleProp("_GasteigerCharge") for c, _, _ in sites(smi))
    by_gasteiger = [n for n, s in sorted(four, key=lambda t: -charge(t[1]))]
    by_ladder = [n for n, s in sorted(four, key=lambda t: -rank(t[1]))]
    print("acyl C Gasteiger charge: " + ", ".join(f"{n} {charge(s):.4f}" for n, s in four))
    if by_gasteiger != by_ladder:
        print(f"DISAGREES: Gasteiger order {by_gasteiger}, ladder order {by_ladder}")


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
    for node, entries in lesson_pools().items():
        print(f"{node}: {len(entries)}")
        total += len(entries)
    print(f"total: {total}")
    print(f"held-out twins (test-outs only): {len(HELD)}")
    print("answer slot spread: " + ", ".join(f"{s}: {CORRECT_INDEX.count(s)}" for s in range(4)))
    print("entries resting on an authored convention:")
    for k, v in CONVENTIONS.items():
        print(f"  {k}: {v}")
    report_disagreements()
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
