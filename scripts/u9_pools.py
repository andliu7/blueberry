"""
Unit 9 (enols and enolates, alpha-carbon chemistry) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u9_pools.py
Writes:  src/game/content/u9/pools.ts (never edit it by hand: edit the specs
         below and rerun). The owner's report for this unit is written by hand
         beside the run, from what this script prints.

Built on scripts/u8_pools.py: the figure, naming, entry, emit and graph-edit
basics are copied from it unchanged. Every entry is `placeholder: true`.

THE MODEL. Check these rules, not the hundred and sixty answers. Each is a
graph edit on RDKit molecules; the script never types a product. An alpha
carbon is an sp3 carbon with at least one H bonded to an aldehyde, ketone or
ester C=O carbon.

E. Enol and enolate: the C=O goes single and the C-alpha bond goes double (the
   O takes the H back, or carries the minus charge). Enolate C=C substitution
   is a count of heavy atoms on the two alkene carbons.
P. pKa: each proton is classified by SMARTS into a site of the course's own pKa
   table, packages/curriculum/src/pka.ts (PKA_TABLE), which this script READS
   (value and source) rather than restating. A base deprotonates a site fully
   when its conjugate acid's pKa is above the site's.
H. Alpha halogenation and alkylation: one alpha C-H becomes C-X or C-R. Under
   base every H on that carbon goes (convention); a methyl ketone then cleaves
   C(=O)-CX3 to a carboxylate and HCX3 (haloform).
A. Aldol: a donor's alpha carbon bonds to an aldehyde or ketone C=O carbon,
   whose C=O becomes C-OH. Condensation removes that OH with an H on the
   carbon next to the C=O, making the conjugated C=C.
C. Claisen: a donor's alpha carbon bonds to an ester's acyl carbon and the OR
   leaves (acyl substitution with a carbon nucleophile). Dieckmann and the
   intramolecular aldol are the same edits inside one molecule; ring sizes are
   RDKit ring counts and a bridged product is set aside.
M. Malonic and acetoacetic: alkylate (H), hydrolyse every ester (acyl C-OR cut,
   OH put on), then decarboxylate a CO2H whose alpha carbon carries another
   C=O (the CO2H carbon and its oxygens leave as CO2).
K. Conjugate addition: on C=C-C=O (or C=C-C#N) the nucleophile bonds to the
   beta carbon and the C=C goes single. 1,2-addition bonds to the C=O carbon.
   Which reagents add 1,4 (cuprates, stabilized enolates, enamines) and which
   add 1,2 (Grignards) is a convention.
N. Enamine and iminium: a secondary amine N replaces the C=O oxygen; the
   enamine carbon bonds to the electrophile, and hydrolysis swaps the C=N(+)
   back to C=O. Mannich is an enol on the iminium of CH2O and a secondary
   amine. Reformatsky bonds the C-Br carbon of a bromo ester to a C=O.
B. Byproducts are keyed by RDKit atom and charge balance: only one candidate
   balances.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing.

What is a CONVENTION, flagged in each entry's provenance and printed by the
run: kinetic (LDA, cold, the alpha carbon with more H) versus thermodynamic
(alkoxide, equilibrating, the more substituted enolate), mono halogenation
under acid at the more substituted carbon versus runaway under base, that
5- and 6-membered rings win, which partner a crossed reaction uses as the
acceptor, SN2 wanting a primary halide, which reagents add 1,4, and that the
base for a Claisen matches the ester's alkoxide.

CHECK SOURCE, never adapted: OpenStax Organic Chemistry (CC BY-NC-SA 4.0)
chapters 22 and 23 are NAMED as the check for each entry. They were not read in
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
OUT = REPO / "src" / "game" / "content" / "u9" / "pools.ts"

SCRIPT = "scripts/u9_pools.py"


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
OPSIN_DIR = Path(tempfile.mkdtemp(prefix="u9_opsin_"))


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
                # 6 Dec 2026 (orgo2-dec04, piece units-8-9): the charge sits upper right unless a bond leaves
                # the atom that way (propanal's enolate drew its minus on the C-O bond); then upper left, then
                # whichever corner is farthest from every bond.
                x, y = at(i)
                w = 9 if len(labels[-1]["t"]) == 1 else 13
                nbr = [math.atan2(ny - y, nx - x) for nx, ny in (at(n.GetIdx()) for n in a.GetNeighbors() if n.GetIdx() not in hidden)]

                def clear(dx: float, dy: float) -> float:
                    th = math.atan2(dy, dx)
                    return min((abs((th - b + math.pi) % (2 * math.pi) - math.pi) for b in nbr), default=math.pi)
                corners = [(w, -6.0), (-w, -6.0), (w, 6.0), (-w, 6.0)]
                fine = [c for c in corners if clear(*c) >= math.radians(50)]
                dx, dy = fine[0] if fine else max(corners, key=lambda c: clear(*c))
                x, y = x + dx, y + dy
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
    if not id.startswith("u9-"):
        fail(f"{id}: ids start u9-")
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
        "problemId": "u9-pool-" + id,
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
# Unit 9 graph edits (the MODEL in the header). Nothing below types a product.
# ---------------------------------------------------------------------------

def o(id: str, smi: str, name: str, why: str, text: str | None = None) -> tuple[str, str, str, str, str]:
    """One drawn option, as in scripts/u8_pools.py. The text defaults to the name with a capital first letter."""
    if text is None:
        text = name if not name[0].isalpha() or name[:2] in ("N,", "N-") else name[0].upper() + name[1:]
    return (id, smi, name, text, why)


CH_ALPHA = "ch. 22"
CH_COND = "ch. 23"
CH_CONJ = "ch. 19"

ENOL = ("enols_and_enolates",)
ALDOL = ("aldol_and_claisen",)
ALK = ("alpha_alkylation",)
CONJ = ("conjugate_addition",)
SYN = ("multistep_synthesis",)
NADD = ("nucleophilic_addition_nitrogen",)
PKA = ("pka_keq_viability",)
KVT = ("kinetic_vs_thermodynamic_control",)
RES = ("resonance_delocalisation",)

# Alpha carbon of an aldehyde or ketone, and of an ester. A match starts (alpha C, carbonyl C, O).
ALPHA_KETO = "[CX4;!H0][CX3;!$(C-[!#6;!#1])]=[OX1]"
ALPHA_ESTER = "[CX4;!H0][CX3](=[OX1])[OX2][#6]"
ESTER = "[CX3](=[OX1])[OX2][#6]"


from rdkit.Chem import rdMolDescriptors  # noqa: E402


def hits(smi: str, smarts: str) -> list[tuple[int, ...]]:
    return [tuple(h) for h in mol(smi).GetSubstructMatches(Chem.MolFromSmarts(smarts))]


def combine(*smis: str) -> tuple[Chem.RWMol, list[int]]:
    """Several molecules in one editable molecule, with each one's first atom index."""
    m = mol(smis[0])
    offsets = [0]
    for s in smis[1:]:
        offsets.append(m.GetNumAtoms())
        m = Chem.CombineMols(m, mol(s))
    return Chem.RWMol(m), offsets


def largest(got: list[str]) -> str:
    return max(got, key=lambda s: (mol(s).GetNumHeavyAtoms(), s))


def unique(products, what: str) -> str | None:
    got = sorted({canon(p) for p in products})
    if len(got) != 1:
        fail(f"{what}: {len(got)} distinct products {got}")
        return None
    return got[0]


# -- Rule E: enols and enolates

def alpha_sites(smi: str, ester: bool = False) -> list[tuple[int, int, int]]:
    """(alpha C, carbonyl C, carbonyl O) for every alpha C-H next to a ketone or aldehyde C=O (or an ester's)."""
    if ester:
        return [(h[0], h[1], h[2]) for h in hits(smi, ALPHA_ESTER)]
    return [(h[0], h[1], h[2]) for h in hits(smi, ALPHA_KETO)]


def enol_at(smi: str, a: int, c: int, o: int, charge: int = 0) -> str:
    rw = Chem.RWMol(mol(smi))
    rw.GetBondBetweenAtoms(c, o).SetBondType(SINGLE)
    rw.GetBondBetweenAtoms(a, c).SetBondType(DOUBLE)
    if charge:
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
    return flat(one(rw))


def enols(smi: str, charge: int = 0) -> list[str]:
    """Every distinct enol (or enolate) of an aldehyde or ketone, E and Z not told apart."""
    return sorted({enol_at(smi, a, c, o, charge) for a, c, o in alpha_sites(smi)})


def h_on(smi: str, i: int) -> int:
    return mol(smi).GetAtomWithIdx(i).GetTotalNumHs()


def c_subst(smi: str, a: int, c: int) -> int:
    """Carbon neighbours of the alpha carbon other than the carbonyl carbon: what makes its enol C=C more substituted."""
    return sum(1 for n in mol(smi).GetAtomWithIdx(a).GetNeighbors() if n.GetSymbol() == "C" and n.GetIdx() != c)


KINETIC_CONV = ("LDA at -78 C removes the alpha H on the carbon with more H (kinetic); an alkoxide, warm, "
                "equilibrates to the more substituted enolate (thermodynamic)")


def best_alphas(smi: str, mode: str) -> list[tuple[int, int, int]]:
    """mode 'kinetic': the alpha carbons with the most H. 'thermo': the most substituted ones."""
    sites = alpha_sites(smi)
    if not sites:
        return []
    score = (lambda s: h_on(smi, s[0])) if mode == "kinetic" else (lambda s: c_subst(smi, s[0], s[1]))
    top = max(score(s) for s in sites)
    return [s for s in sites if score(s) == top]


def enolate(smi: str, mode: str) -> str | None:
    return unique([enol_at(smi, a, c, o, -1) for a, c, o in best_alphas(smi, mode)], f"{mode} enolate of {smi}")


def neg_atoms(smi: str) -> list[str]:
    """The atoms (by element, one entry per atom) that carry the minus charge across RDKit's resonance forms."""
    seen: set[tuple[int, str]] = set()
    for form in Chem.ResonanceMolSupplier(mol(smi)):
        for a in form.GetAtoms():
            if a.GetFormalCharge() < 0:
                seen.add((a.GetIdx(), a.GetSymbol()))
    return sorted(s for _, s in seen)


def hybrid(smi: str, i: int) -> str:
    return str(mol(smi).GetAtomWithIdx(i).GetHybridization())


# -- Rule P: pKa, read from the course table

def read_pka_table() -> dict[str, tuple[float, str]]:
    src = (REPO / "packages" / "curriculum" / "src" / "pka.ts").read_text(encoding="utf-8")
    rows = re.findall(r'id: "(\w+)",\s*label: "[^"]*",\s*pka: (-?[\d.]+),\s*source: "(\w+)"', src)
    if len(rows) < 10:
        raise ValueError("could not read PKA_TABLE from packages/curriculum/src/pka.ts")
    return {k: (float(v), s) for k, v, s in rows}


PKA_TABLE = read_pka_table()

# First match wins per atom: the more specific site comes first.
SITE_SMARTS = [
    ("carboxylic_acid", "[OX2H1][CX3]=[OX1]"),
    ("phenol", "[OX2H1]c"),
    ("alcohol", "[OX2H1][CX4]"),
    ("water", "[OX2H2]"),
    # Two esters: MALONATE_PKA in pka.ts, near 13, not the ladder's class value of 10.
    ("malonate_ch", "[CX4;!H0]([CX3](=[OX1])[OX2][#6])[CX3](=[OX1])[OX2][#6]"),
    ("beta_dicarbonyl_alpha_ch", "[CX4;!H0]([CX3]=[OX1])[CX3]=[OX1]"),
    ("ketone_alpha_ch", ALPHA_KETO),
    ("ester_alpha_ch", ALPHA_ESTER),
    ("terminal_alkyne_ch", "[CX2H1]#C"),
    ("amine_nh", "[NX3;!H0;!$(NC=O)]"),
    ("vinylic_or_aromatic_ch", "[#6;X3;!H0]"),
    ("alkane_ch", "[CX4;!H0]"),
]


def sites_of(smi: str) -> dict[int, str]:
    """Each H-bearing heavy atom to its pKa site id."""
    out: dict[int, str] = {}
    for site, smarts in SITE_SMARTS:
        for h in hits(smi, smarts):
            out.setdefault(h[0], site)
    return out


def most_acidic(smi: str) -> str:
    return min(set(sites_of(smi).values()), key=lambda s: PKA_TABLE[s][0])


def pka_of(smi: str) -> float:
    return PKA_TABLE[most_acidic(smi)][0]


# A base and its conjugate acid's site in the course table.
BASES = {
    "LDA": "amine_nh",        # diisopropylamine N-H
    "NaOEt": "alcohol",       # ethanol O-H
    "NaOH": "water",
    "NaHCO3": "carbonic_acid",
}


def pk(site: str) -> str:
    """A course pKa as the student reads it, for a stem or a worked explanation."""
    return f"{PKA_TABLE[site][0]:g}"


def keq_line(formed: str, used: str) -> str:
    """Worked Keq for a proton transfer: pKa of the acid formed minus pKa of the acid used up."""
    gap = round(PKA_TABLE[formed][0] - PKA_TABLE[used][0], 1)
    return f"Keq ≈ 10^({pk(formed)} − {pk(used)}) = 10^{gap:g}"


def deprotonates_fully(base: str, site: str) -> bool:
    """Rule P: the base takes the proton fully when its conjugate acid's pKa is above the site's."""
    return PKA_TABLE[BASES[base]][0] > PKA_TABLE[site][0]


# -- Rule H: alpha halogenation and alkylation

def add_x(smi: str, i: int, x: str, n: int = 1) -> str:
    rw = Chem.RWMol(mol(smi))
    for _ in range(n):
        j = rw.AddAtom(Chem.Atom(x))
        rw.AddBond(i, j, SINGLE)
    return one(rw)


def halo_acid(smi: str, x: str) -> str | None:
    """Acid: one X on the alpha carbon of the more substituted enol (convention)."""
    return unique([add_x(smi, a, x) for a, _, _ in best_alphas(smi, "thermo")], f"acid halogenation of {smi}")


HALO_CONV = ("acid stops at one halogen, on the more substituted alpha carbon; base with excess halogen "
             "replaces every H on a methyl ketone's methyl, then cleaves (haloform)")
METHYL_KETONE = "[CH3][CX3](=[OX1])[#6]"


def is_methyl_ketone(smi: str) -> bool:
    return bool(hits(smi, METHYL_KETONE))


def trihalo(smi: str, x: str) -> str:
    """Base, excess X2: every H on the methyl of a methyl ketone."""
    return add_x(smi, match_one(smi, METHYL_KETONE)[0], x, 3)


def haloform(smi: str, x: str) -> list[str]:
    """Trihalogenate, then cut C(=O)-CX3: a carboxylate and HCX3."""
    t = trihalo(smi, x)
    h = match_one(t, f"[CX4]([{x}])([{x}])([{x}])[CX3](=[OX1])[#6]")
    cx3, c = h[0], h[4]
    rw = Chem.RWMol(mol(t))
    rw.RemoveBond(cx3, c)
    k = rw.AddAtom(Chem.Atom(8))
    rw.GetAtomWithIdx(k).SetFormalCharge(-1)
    rw.AddBond(c, k, SINGLE)
    return frags(rw)


HALIDE = "[CX4][Cl,Br,I]"


def alkylate(smi: str, a: int, halide: str, which: int = 0) -> str:
    """SN2 by the alpha carbon on one C-X carbon of the halide; X leaves as the anion."""
    rw, off = combine(smi, halide)
    cx = hits(halide, HALIDE)[which]
    rw.AddBond(a, off[1] + cx[0], SINGLE)
    rw.RemoveBond(off[1] + cx[0], off[1] + cx[1])
    rw.GetAtomWithIdx(off[1] + cx[1]).SetFormalCharge(-1)
    return largest(frags(rw))


def alkylate_intra(smi: str, a: int) -> str:
    """The second SN2 of a dihalide, inside one molecule: alpha carbon a onto the one C-X left."""
    cx = hits(smi, HALIDE)
    if len(cx) != 1:
        raise ValueError(f"{smi}: {len(cx)} C-X left")
    rw = Chem.RWMol(mol(smi))
    rw.AddBond(a, cx[0][0], SINGLE)
    rw.RemoveBond(cx[0][0], cx[0][1])
    rw.GetAtomWithIdx(cx[0][1]).SetFormalCharge(-1)
    return largest(frags(rw))


def alkylated(smi: str, mode: str, halide: str) -> str | None:
    return unique([alkylate(smi, a, halide) for a, _, _ in best_alphas(smi, mode)], f"alkylation of {smi}")


SN2_CONV = "SN2 by an enolate wants a methyl or primary halide; a tertiary halide eliminates and an aryl halide does not react"


def halide_class(halide: str) -> str:
    """methyl, primary, secondary, tertiary or aryl, read from the carbon that carries X."""
    if hits(halide, "c[Cl,Br,I]"):
        return "aryl"
    c = hits(halide, HALIDE)[0][0]
    return ["methyl", "primary", "secondary", "tertiary"][cdeg(mol(halide), c)]


# -- Rule A: aldol

def aldol(donor: str, a: int, acceptor: str, site: tuple[int, int] | None = None) -> str:
    rw, off = combine(donor, acceptor)
    c, o = site or the_co(acceptor)
    rw.AddBond(a, off[1] + c, SINGLE)
    rw.GetBondBetweenAtoms(off[1] + c, off[1] + o).SetBondType(SINGLE)
    return flat(one(rw))


def aldols(donor: str, acceptor: str, mode: str | None = None) -> list[str]:
    sites = alpha_sites(donor) if mode is None else best_alphas(donor, mode)
    return sorted({aldol(donor, a, acceptor) for a, _, _ in sites})


def aldol_one(donor: str, acceptor: str, mode: str | None = None) -> str | None:
    return unique(aldols(donor, acceptor, mode), f"aldol {donor} on {acceptor}")


BETA_OH = "[OX2H1][CX4][CX4;!H0][CX3]=[OX1]"


def condense(smi: str | None) -> list[str]:
    """E1cb: the beta OH leaves with an H from the carbon next to the C=O, giving the conjugated C=C."""
    if smi is None:
        return []
    out = set()
    for h in hits(smi, BETA_OH):
        oh, cb, ca = h[0], h[1], h[2]
        rw = Chem.RWMol(mol(smi))
        rw.GetBondBetweenAtoms(cb, ca).SetBondType(DOUBLE)
        rw.RemoveAtom(oh)
        out.add(flat(one(rw)))
    return sorted(out)


def condensed(smi: str | None) -> str | None:
    return unique(condense(smi), f"condensation of {smi}")


def retro_aldol(smi: str) -> list[str]:
    """The reverse edit: cut C(OH)-C(alpha); the C-OH becomes C=O."""
    h = match_one(smi, "[OX2H1][CX4][CX4][CX3]=[OX1]")
    oh, cb, ca = h[0], h[1], h[2]
    rw = Chem.RWMol(mol(smi))
    rw.RemoveBond(cb, ca)
    rw.GetBondBetweenAtoms(cb, oh).SetBondType(DOUBLE)
    return frags(rw)


def intra_aldols(smi: str) -> dict[int, set[str]]:
    """Every intramolecular aldol: an alpha carbon onto another C=O of the same molecule, keyed by new ring size."""
    out: dict[int, set[str]] = {}
    for a, c1, _ in alpha_sites(smi):
        for c2, o2 in co_sites(smi):
            if c2 == c1 or mol(smi).GetBondBetweenAtoms(a, c2) is not None:
                continue
            rw = Chem.RWMol(mol(smi))
            rw.AddBond(a, c2, SINGLE)
            rw.GetBondBetweenAtoms(c2, o2).SetBondType(SINGLE)
            p = flat(one(rw))
            size = ring_size_new(smi, p)
            if size is None or rdMolDescriptors.CalcNumBridgeheadAtoms(mol(p)) > 0:
                continue  # a bridged bicycle is set aside (header, rule C)
            out.setdefault(size, set()).add(p)
    return out


RING_CONV = "five- and six-membered rings form; three-, four- and seven-membered rings do not compete"


def favored(sizes: dict[int, set[str]]) -> tuple[int | None, str | None]:
    """The one 5- or 6-membered ring (convention), and its one product."""
    ok = [s for s in sizes if s in (5, 6)]
    if len(ok) != 1:
        return None, None
    got = sorted(sizes[ok[0]])
    return (ok[0], got[0]) if len(got) == 1 else (ok[0], None)


# -- Rule C: Claisen

def claisen(donor: str, a: int, acceptor: str) -> list[str]:
    """The alpha carbon onto the ester's acyl carbon; the OR leaves (as the alcohol after workup)."""
    rw, off = combine(donor, acceptor)
    h = hits(acceptor, ESTER)[0]
    c, oal = h[0], h[2]
    rw.AddBond(a, off[1] + c, SINGLE)
    rw.RemoveBond(off[1] + c, off[1] + oal)
    return frags(rw)


def claisen_main(donor: str, acceptor: str, ester: bool = True, mode: str | None = None) -> str | None:
    sites = alpha_sites(donor, ester=ester) if mode is None else best_alphas(donor, mode)
    return unique([largest(claisen(donor, a, acceptor)) for a, _, _ in sites], f"Claisen {donor} on {acceptor}")


def dieckmanns(smi: str) -> dict[int, set[str]]:
    out: dict[int, set[str]] = {}
    for a, c1, _ in alpha_sites(smi, ester=True):
        for h in hits(smi, ESTER):
            c2, oal = h[0], h[2]
            if c2 == c1:
                continue
            rw = Chem.RWMol(mol(smi))
            rw.AddBond(a, c2, SINGLE)
            rw.RemoveBond(c2, oal)
            p = largest(frags(rw))
            size = ring_size_new(smi, p)
            if size is not None:
                out.setdefault(size, set()).add(flat(p))
    return out


BETA_KETO_CH = "[CX4;!H0]([CX3]=[OX1])[CX3]=[OX1]"
CLAISEN_CONV = "an alkoxide Claisen is pulled forward only when the product keeps an H between its two C=O to lose"
BASE_MATCH_CONV = "the alkoxide base matches the ester's OR, so transesterification changes nothing"


def claisen_driven(product: str | None) -> bool:
    return product is not None and bool(hits(product, BETA_KETO_CH))


# -- Rule M: malonic and acetoacetic

def hydrolyse(smi: str) -> list[str]:
    """Every ester: cut acyl C-OR, put OH on the acyl carbon; the OR leaves as its alcohol."""
    rw = Chem.RWMol(mol(smi))
    for h in hits(smi, ESTER):
        c, oal = h[0], h[2]
        rw.RemoveBond(c, oal)
        k = rw.AddAtom(Chem.Atom(8))
        rw.AddBond(c, k, SINGLE)
    return frags(rw)


BETA_ACID = "[OX2H1][CX3](=[OX1])[CX4][CX3]=[OX1]"


def decarboxylate(smi: str) -> tuple[str, int]:
    """Lose CO2 from each CO2H whose alpha carbon carries another C=O, until none is left."""
    lost = 0
    while hits(smi, BETA_ACID):
        h = hits(smi, BETA_ACID)[0]
        rw = Chem.RWMol(mol(smi))
        for i in sorted((h[0], h[1], h[2]), reverse=True):
            rw.RemoveAtom(i)
        smi = one(rw)
        lost += 1
    return smi, lost


def hydrolyse_decarb(smi: str) -> str:
    return decarboxylate(largest(hydrolyse(smi)))[0]


MALONATE = "CCOC(=O)CC(=O)OCC"
ACAC_ESTER = "CCOC(=O)CC(C)=O"


def central(smi: str) -> int:
    return match_one(smi, BETA_KETO_CH)[0]


def malonic(halides: list[str], donor: str = MALONATE) -> tuple[str, str]:
    """Alkylate the central carbon once per halide, then hydrolyse and decarboxylate: (alkylated, final)."""
    s = donor
    for h in halides:
        s = alkylate(s, central(s), h)
    return s, hydrolyse_decarb(s)


# -- Rule K: conjugate addition

ACCEPTOR = "[CX3]=[CX3]-[$([CX3]=[OX1]),$([CX2]#N)]"


def is_acceptor(smi: str) -> bool:
    return bool(hits(smi, ACCEPTOR))


def with_dummy(smi: str, i: int) -> str:
    rw = Chem.RWMol(mol(smi))
    d = rw.AddAtom(Chem.Atom(0))
    rw.AddBond(i, d, SINGLE)
    return one(rw)


def conj_add(smi: str, nu: str) -> str:
    """1,4: the nucleophile bonds to the beta carbon and the C=C goes single (the alpha carbon takes H at workup)."""
    h = hits(smi, ACCEPTOR)[0]
    beta, alpha = h[0], h[1]
    rw, heads, dummies = merge(smi, nu)
    rw.AddBond(beta, heads[0], SINGLE)
    rw.GetBondBetweenAtoms(beta, alpha).SetBondType(SINGLE)
    drop(rw, dummies)
    return flat(one(rw))


def michael(donor: str, acceptor: str) -> str:
    """A 1,3-dicarbonyl's central carbon (its most acidic C-H) adds 1,4."""
    return conj_add(acceptor, with_dummy(donor, central(donor)))


CONJ_CONV = "cuprates and stabilized enolates add 1,4; Grignard and organolithium reagents add 1,2"


# -- Rule N: enamines, iminium ions, Mannich, Reformatsky

def enamine(ketone: str, amine: str) -> list[str]:
    """The secondary amine N replaces the C=O oxygen and the C-alpha bond goes double."""
    out = set()
    c, o = the_co(ketone)
    n = match_one(amine, "[NX3;H1]")[0]
    for a, _, _ in alpha_sites(ketone):
        rw, off = combine(ketone, amine)
        rw.AddBond(c, off[1] + n, SINGLE)
        rw.GetBondBetweenAtoms(a, c).SetBondType(DOUBLE)
        rw.RemoveAtom(o)
        out.add(flat(one(rw)))
    return sorted(out)


def stork(ketone: str, amine: str, electrophile: str, michael_acceptor: bool = False) -> tuple[str | None, list[str]]:
    """Enamine; its C=C carbon not on N bonds to the electrophile; the C=N+ then hydrolyses to C=O."""
    en = unique(enamine(ketone, amine), "enamine")
    if en is None:
        return None, []
    n_c, n, c_nu = match_one(en, "[CX3](-[NX3])=[CX3]")
    rw, off = combine(en, electrophile)
    if michael_acceptor:
        h = hits(electrophile, ACCEPTOR)[0]
        rw.AddBond(c_nu, off[1] + h[0], SINGLE)
        rw.GetBondBetweenAtoms(off[1] + h[0], off[1] + h[1]).SetBondType(SINGLE)
    else:
        cx = hits(electrophile, HALIDE)[0]
        rw.AddBond(c_nu, off[1] + cx[0], SINGLE)
        rw.RemoveBond(off[1] + cx[0], off[1] + cx[1])
        rw.GetAtomWithIdx(off[1] + cx[1]).SetFormalCharge(-1)
    # C=C goes single (the iminium forms), then water swaps the C=N+ for C=O and frees the amine
    rw.GetBondBetweenAtoms(n_c, c_nu).SetBondType(SINGLE)
    rw.RemoveBond(n_c, n)
    k = rw.AddAtom(Chem.Atom(8))
    rw.AddBond(n_c, k, DOUBLE)
    got = [g for g in frags(rw) if g not in ("[Br-]", "[I-]", "[Cl-]")]
    return en, [flat(g) for g in got]


def iminium(amine: str) -> str:
    """Formaldehyde and a secondary amine: the N replaces the O, CH2=N+."""
    rw, off = combine("C=O", amine)
    n = off[1] + match_one(amine, "[NX3;H1]")[0]
    rw.AddBond(0, n, DOUBLE)
    rw.GetAtomWithIdx(n).SetFormalCharge(1)
    rw.RemoveAtom(1)
    return one(rw)


def mannich(ketone: str, amine: str) -> str | None:
    ion = iminium(amine)
    c, n = match_one(ion, "[CH2]=[N+]")
    out = []
    for a, _, _ in alpha_sites(ketone):
        rw, off = combine(ketone, ion)
        rw.AddBond(a, off[1] + c, SINGLE)
        rw.GetBondBetweenAtoms(off[1] + c, off[1] + n).SetBondType(SINGLE)
        rw.GetAtomWithIdx(off[1] + n).SetFormalCharge(0)
        out.append(flat(one(rw)))
    return unique(out, f"Mannich on {ketone}")


def reformatsky(bromoester: str, carbonyl: str) -> str:
    """The C-Br carbon bonds to the C=O carbon; Br leaves (on zinc); the C=O becomes C-OH at workup."""
    cb, br = match_one(bromoester, "[CX4][Br]")
    c, o = the_co(carbonyl)
    rw, off = combine(bromoester, carbonyl)
    rw.AddBond(cb, off[1] + c, SINGLE)
    rw.RemoveBond(cb, br)
    rw.GetAtomWithIdx(br).SetFormalCharge(-1)
    rw.GetBondBetweenAtoms(off[1] + c, off[1] + o).SetBondType(SINGLE)
    return flat(largest(frags(rw)))


def bonds_between(smi: str, i: int, j: int) -> int:
    return len(Chem.GetShortestPath(mol(smi), i, j)) - 1


def x_position(smi: str, x_smarts: str) -> str:
    """Where a group sits relative to the nearest C=O carbon: on the alpha, beta or gamma carbon."""
    m = mol(smi)
    carrier = hits(smi, x_smarts)[0][1]
    cs = [h[0] for h in hits(smi, "[CX3]=[OX1]")]
    d = min(bonds_between(smi, carrier, c) for c in cs)
    return {0: "carbonyl", 1: "alpha", 2: "beta", 3: "gamma"}.get(d, "other")


def same_formula(a: str, b: str) -> bool:
    return formula(a) == formula(b)


# ---------------------------------------------------------------------------
# Shared structures (each is drawn and named where it is used)
# ---------------------------------------------------------------------------

S = {
    "acetone": "CC(C)=O", "butanone": "CCC(C)=O", "chx": "O=C1CCCCC1", "mechx": "CC1CCCCC1=O",
    "acetal": "CC=O", "propanal": "CCC=O", "phcho": "O=Cc1ccccc1", "acphen": "CC(=O)c1ccccc1",
    "etoac": "CCOC(C)=O", "etprop": "CCOC(=O)CC", "etbz": "CCOC(=O)c1ccccc1", "acac": "CC(=O)CC(C)=O",
    "carbonate": "CCOC(=O)OCC", "formate": "CCOC=O", "oxalate": "CCOC(=O)C(=O)OCC", "mvk": "C=CC(C)=O",
    "chxenone": "O=C1C=CCCC1", "adipate": "CCOC(=O)CCCCC(=O)OCC", "pimelate": "CCOC(=O)CCCCCC(=O)OCC",
    "glutarate": "CCOC(=O)CCCC(=O)OCC", "hex25": "CC(=O)CCC(C)=O", "hep26": "CC(=O)CCCC(C)=O",
    "oct27": "CC(=O)CCCCC(C)=O", "pyrr": "C1CCNC1", "me2nh": "CNC", "brac": "CCOC(=O)CBr",
    "mei": "CI", "etbr": "CCBr", "bnbr": "BrCc1ccccc1", "buBr": "CCCCBr", "prBr": "CCCBr", "tbubr": "CC(C)(C)Br",
    "phbr": "Brc1ccccc1", "acn": "C=CC#N", "mea": "C=CC(=O)OC", "acoh": "CC(=O)O", "etoh": "CCO",
    "phoh": "Oc1ccccc1", "isobut": "CC(C)C=O", "pinac": "CC(=O)C(C)(C)C",
}


def first(got: list[str]) -> str:
    return got[0] if got else "C"


# ---------------------------------------------------------------------------
# u9-tautomer
# ---------------------------------------------------------------------------

def node_tautomer() -> None:
    node = "u9-tautomer"
    pick(node, "u9-tau-meet", "A trace of acid lets propan-2-one tautomerize. Spot its enol.",
         [o("enol", "C=C(C)O", "prop-1-en-2-ol", "An α-H moves to the oxygen as the C=O becomes C=C. The atoms stay the same; only one H and one π bond move."),
          o("alc", "CC(C)O", "propan-2-ol", "Propan-2-ol has two more H, so it is a reduction product. A tautomer keeps the formula."),
          o("allyl", "C=CCO", "prop-2-en-1-ol", "The OH has moved to a different carbon. In an enol the OH sits on the carbon that held the C=O.")],
         enols(S["acetone"]), "enol", "An enol is the C=C-OH partner of a C=O. Only one H and one π bond move, which is why the formula stays the same.",
         prov("Rule E on each alpha C-H", CH_ALPHA), lead(S["acetone"], "propan-2-one", "propan-2-one"),
         level=0, concepts=ENOL)

    n = len(enols(S["butanone"]))
    ask(node, "u9-tau-count", "Count the different enols butan-2-one can form, leaving out E/Z isomers.",
        [("two", "Two", "Each side of the C=O has α-H. Because one side is a CH₃ and the other a CH₂, the two enols are different."),
         ("one", "One", "That counts one side only. Both the CH₃ and the CH₂ carry α-H."),
         ("three", "Three", "There are only two α-carbons. The ethyl CH₃ is β, too far from the C=O.")],
        {"one": 1, "two": 2, "three": 3}, n, "two", "Each enol's C=C runs from the C=O carbon out to one α-carbon. Count the distinct α-carbons that carry an H, since each one gives its own enol.",
        prov("distinct enols counted by Rule E", CH_ALPHA), lead(S["butanone"], "butan-2-one", "butan-2-one"),
        concepts=ENOL)

    cands = {"phcho": S["phcho"], "acetal": S["acetal"], "chx": S["chx"], "etoac": S["etoac"]}
    none = [k for k, s in cands.items() if not alpha_sites(s) and not alpha_sites(s, ester=True)]
    pick(node, "u9-tau-none", "Find the compound here that has no enol form.",
         [o("phcho", S["phcho"], "benzaldehyde", "The C=O carbon's only carbon neighbour is a ring carbon with no H. Without an α-H there is nothing to move, so there is no enol."),
          o("acetal", S["acetal"], "acetaldehyde", "Its CH₃ is an α-carbon with three H, any of which can go to make the enol."),
          o("chx", S["chx"], "cyclohexanone", "Both ring CH₂ groups next to the C=O carry α-H."),
          o("etoac", S["etoac"], "ethyl acetate", "The acetyl CH₃ is α to the ester C=O and has H.")],
         [cands[k] for k in none], "phcho", "Both the enol and the enolate start by taking an H off the α-carbon. So a compound with no α-H can form neither.",
         prov("alpha C-H counted by SMARTS", CH_ALPHA), lead("CC(C)(C)C=O", "2,2-dimethylpropanal", "an aldehyde with no α-H"),
         concepts=ENOL)

    pick(node, "u9-tau-keto", "Cyclohex-1-en-1-ol settles to its keto form. Pick that keto form.",
         [o("k", S["chx"], "cyclohexanone", "The H on the OH returns to the α-carbon as the C=C becomes C=O."),
          o("ol", "OC1CCCCC1", "cyclohexanol", "Cyclohexanol has two more H, but tautomerization only moves one."),
          o("enone", "O=C1C=CCCC1", "cyclohex-2-en-1-one", "Two H are missing here, but a tautomer keeps the formula.")],
         [keto_form("OC1=CCCCC1")], "k", "The keto form is the favored tautomer. Left to itself, a simple enol settles back to it.",
         prov("keto form from RDKit's tautomer canonicaliser", CH_ALPHA), lead("OC1=CCCCC1", "cyclohex-1-en-1-ol", "the enol"),
         concepts=ENOL)

    conj = [e for e in enols(S["acac"]) if hits(e, "C=C-C=O")]
    pick(node, "u9-tau-acac", "Find the enol of pentane-2,4-dione that puts its C=C in conjugation with the other C=O.",
         [o("mid", "CC(=O)C=C(C)O", "4-hydroxypent-3-en-2-one", "The CH₂ between the carbonyls gives up its H, so the new C=C sits right beside the other C=O, in conjugation with it."),
          o("end", "C=C(O)CC(C)=O", "4-hydroxypent-4-en-2-one", "This enol forms at an end CH₃, so its C=C is one carbon away from the other C=O, too far to be conjugated with it."),
          o("diol", "CC(O)CC(C)O", "pentane-2,4-diol", "Four more H than the dione makes this a reduction product. A tautomer keeps the formula.")],
         conj, "mid", "Enolise toward the middle carbon and the new C=C sits right beside the second C=O, close enough to be conjugated with it. An enol at an end CH₃ puts it one carbon too far away.",
         prov("Rule E, conjugation read by SMARTS C=C-C=O", CH_ALPHA), lead(S["acac"], "pentane-2,4-dione", "pentane-2,4-dione"),
         concepts=ENOL + RES)

    same = {"formula": same_formula(S["acetone"], "C=C(C)O"),
            "co": len(hits(S["acetone"], "C=O")) == len(hits("C=C(C)O", "C=O")),
            "sp2": sum(1 for a in mol(S["acetone"]).GetAtoms() if str(a.GetHybridization()) == "SP2")
            == sum(1 for a in mol("C=C(C)O").GetAtoms() if str(a.GetHybridization()) == "SP2")}
    ask(node, "u9-tau-same", "Propan-2-one and prop-1-en-2-ol are tautomers. Decide what the two share.",
        [("formula", "The molecular formula", "Both are C₃H₆O. Tautomers are constitutional isomers that differ in where one H and one π bond sit."),
         ("co", "A C=O group", "The enol has C=C and O-H instead of the C=O."),
         ("sp2", "The same number of sp² atoms", "The enol's CH₂ carbon is sp², but in the ketone that carbon is sp³.")],
        {k: True if k == "formula" else None for k in same}, True if same["formula"] and not same["co"] and not same["sp2"] else None, "formula",
        "Tautomers share one formula because all that moves between them is an H and a double bond.",
        prov("formula and hybridization compared by RDKit", CH_ALPHA),
        pair(named(S["acetone"], "propan-2-one"), named("C=C(C)O", "prop-1-en-2-ol")), concepts=ENOL)


# ---------------------------------------------------------------------------
# u9-pka
# ---------------------------------------------------------------------------

def node_pka() -> None:
    node = "u9-pka"
    sites = sites_of(S["acac"])
    mid = central(S["acac"])
    end = [i for i, s in sites.items() if s == "ketone_alpha_ch"][0]
    best = most_acidic(S["acac"])
    ask(node, "u9-pka-meet", "Point to the most acidic H in pentane-2,4-dione.",
        [("mid", "An H on the CH₂ between the two C=O", "Both C=O groups share its carbanion. The course table puts this C-H near pKa 10."),
         ("end", "An H on an end CH₃", "An end CH₃ gives a carbanion stabilized by one C=O only, near pKa 20."),
         ("none", "None, since C-H bonds are not acidic", "A C-H next to a C=O is acidic, because the C=O holds the negative charge.")],
        {"mid": sites[mid], "end": sites[end], "none": None}, best, "mid",
        "Both C=O groups share the charge of its carbanion. That means the C-H between two carbonyls is the most acidic one in the unit.",
        prov("protons classified by SMARTS, pKa read from packages/curriculum/src/pka.ts", CH_ALPHA),
        lead(S["acac"], "pentane-2,4-dione", "pentane-2,4-dione"), level=0, concepts=PKA)

    site = most_acidic(S["acetone"])
    full = [b for b in ("LDA", "NaOEt", "NaOH", "NaHCO3") if deprotonates_fully(b, site)]
    ask(node, "u9-pka-acetone", "Pick the base that turns propan-2-one into its enolate completely.",
        [("LDA", "LDA", f"Its conjugate acid, diisopropylamine, is pKa {pk('amine_nh')}, far above the α-H at {pk(site)}. {keq_line('amine_nh', site)}."),
         ("NaOEt", "NaOEt", f"Ethanol is pKa {pk('alcohol')}, below {pk(site)}. {keq_line('alcohol', site)}, so only a small share of enolate forms."),
         ("NaOH", "NaOH", f"Water is pKa {pk('water')}, also below {pk(site)}. {keq_line('water', site)}, which leaves the equilibrium on the ketone side."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid is pKa {pk('carbonic_acid')}. {keq_line('carbonic_acid', site)}, which makes bicarbonate far too weak a base for a C-H.")],
        {b: (b if b in full else None) for b in ("LDA", "NaOEt", "NaOH", "NaHCO3")}, full[0] if len(full) == 1 else "x", "LDA",
        "The proton always ends up on the weaker acid. So for full deprotonation, the base's conjugate acid has to be weaker than the C-H. "
        f"Weaker means a higher pKa than the α-H at {pk(site)}. Only diisopropylamine, at {pk('amine_nh')}, clears it: {keq_line('amine_nh', site)}. "
        f"Ethanol ({pk('alcohol')}), water ({pk('water')}) and carbonic acid ({pk('carbonic_acid')}) all sit below {pk(site)}.",
        prov("Rule P on the course pKa table", CH_ALPHA), lead(S["acetone"], "propan-2-one", "propan-2-one"), concepts=PKA,
        brief=f"pKa: ketone α-H {pk(site)}, diisopropylamine {pk('amine_nh')}, ethanol {pk('alcohol')}, water {pk('water')}, carbonic acid {pk('carbonic_acid')}.")

    site = most_acidic(MALONATE)
    opts = ("NaOEt", "NaHCO3")
    full = [b for b in opts if deprotonates_fully(b, site)]
    ask(node, "u9-pka-malonate", "Choose a base strong enough to deprotonate diethyl malonate fully.",
        [("NaOEt", "NaOEt", f"The CH₂ between two esters is pKa {pk(site)}. Ethanol, pKa {pk('alcohol')}, is the weaker acid, so the equilibrium lands on the enolate: {keq_line('alcohol', site)}."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid, pKa {pk('carbonic_acid')}, is a stronger acid than the C-H at {pk(site)}. {keq_line('carbonic_acid', site)}, so the proton stays put."),
         ("H2O", "Water alone", f"The acid formed would be hydronium, pKa {pk('hydronium')}, far stronger than the C-H at {pk(site)}. {keq_line('hydronium', site)}, so water barely removes it.")],
        {"NaOEt": "NaOEt" if "NaOEt" in full else None, "NaHCO3": "NaHCO3" if "NaHCO3" in full else None, "H2O": None},
        full[0] if len(full) == 1 else "x", "NaOEt",
        "A doubly activated C-H needs only an alkoxide. At about pKa 13, malonate is a stronger acid than ethanol, so ethoxide takes nearly every proton. "
        f"The C-H is pKa {pk(site)} and ethanol is {pk('alcohol')}. Ethanol has the higher pKa, so it is the weaker acid: {keq_line('alcohol', site)}.",
        prov("Rule P on the course pKa table", CH_ALPHA), lead(MALONATE, "diethyl propanedioate", "diethyl malonate"), concepts=PKA,
        brief=f"pKa: malonate CH₂ {pk(site)}, ethanol {pk('alcohol')}, carbonic acid {pk('carbonic_acid')}, hydronium {pk('hydronium')}.")

    cands = {"acoh": S["acoh"], "etoh": S["etoh"], "acetone": S["acetone"], "phoh": S["phoh"]}
    ch = [k for k, s in cands.items() if most_acidic(s).endswith("_ch")]
    pick(node, "u9-pka-ch", "Spot the compound whose most acidic H sits on carbon.",
         [o("acetone", S["acetone"], "propan-2-one", "With no O-H at all, its most acidic H is the one α to the C=O, near pKa 20."),
          o("acoh", S["acoh"], "acetic acid", "The O-H, near pKa 5, beats its α-C-H by far."),
          o("etoh", S["etoh"], "ethanol", "The O-H, near 16, is its most acidic H."),
          o("phoh", S["phoh"], "phenol", "The phenol O-H, near 10, is the acidic one.")],
         [cands[k] for k in ch], "acetone", "With no O-H in the molecule, the α-C-H takes over as the acidic site. It can lose its H because the C=O next to it holds the charge.",
         prov("protons classified by SMARTS, pKa read from pka.ts", CH_ALPHA), lead("CC(=O)CC", "butan-2-one", "a ketone"),
         concepts=PKA)

    k, e = pka_of(S["acetone"]), pka_of(S["etoac"])
    ask(node, "u9-pka-ester", "Compare the α-H of propan-2-one with ethyl acetate's and decide which is more acidic.",
        [("ketone", "Propan-2-one's", "Near pKa 20 against about 25. The ester's OR donates into the C=O, so it holds the charge less well."),
         ("ester", "Ethyl acetate's", "The ester's α-H is the weaker acid, near 25. That gap is what makes a crossed Claisen controllable."),
         ("same", "About the same", "The course table puts them five units apart.")],
        {"ketone": "ketone", "ester": "ester", "same": "same"}, "ketone" if k < e else "ester" if e < k else "same", "ketone",
        "Ketone α-H near 20, ester α-H near 25. The ester is the weaker acid because its OR donates into the C=O, which then holds the charge less well.", prov("pKa read from pka.ts", CH_ALPHA),
        pair(named(S["acetone"], "propan-2-one"), named(S["etoac"], "ethyl acetate")), concepts=PKA)

    cards = [
        ("acid", "Acetic acid", S["acoh"], "acetic acid", "Carboxylic acid O-H, near pKa 5."),
        ("dione", "Pentane-2,4-dione", S["acac"], "pentane-2,4-dione", "C-H between two C=O, near pKa 10."),
        ("etoh", "Ethanol", S["etoh"], "ethanol", "Alcohol O-H, near pKa 16."),
        ("ketone", "Propan-2-one", S["acetone"], "propan-2-one", "Ketone α-H, near pKa 20."),
        ("ester", "Ethyl acetate", S["etoac"], "ethyl acetate", "Ester α-H, near pKa 25."),
    ]
    ladder(node, "u9-pka-ladder", cards, pka_of,
           "Rank by the most acidic H in each, most acidic first.",
           "Find each molecule's best acidic H first, then compare those.",
           "acidity", ("Most acidic", "Least acidic"),
           "Rank acetic acid, pentane-2,4-dione, ethanol, propan-2-one and ethyl acetate by acidity, most acidic first.",
           ("Acetic acid is the most acidic and ethyl acetate the least. In between come the dione, then ethanol, then propan-2-one.",
            "Each step down has a conjugate base that holds its charge less well, so its H is harder to remove.",
            "Look for the O-H or C-H whose anion is best stabilized, since that H is the most acidic one."),
           [("reversed", ["ester", "ketone", "etoh", "dione", "acid"], "ordering_is_reversed",
             ("This order reads the ladder from the bottom.", "Lower pKa is more acidic.", "Put the carboxylic acid first.")),
            ("etoh-dione", ["acid", "etoh", "dione", "ketone", "ester"], "ordering_one_adjacent_pair_swapped",
             ("This order puts ethanol above the dione.", "The dione's C-H, near 10, beats the alcohol O-H, near 16.", "Compare the dione's middle C-H with ethanol's O-H."))],
           "Two C=O near 10, one ketone near 20, one ester near 25. Each step down has an anion that holds its charge less well, so its H is harder to remove.",
           prov("pKa read per card from pka.ts", CH_ALPHA), PKA, "enols_and_enolates")


# ---------------------------------------------------------------------------
# u9-enolate-res
# ---------------------------------------------------------------------------

def node_enolate_res() -> None:
    node = "u9-enolate-res"
    pick(node, "u9-res-meet", "A base removes an α-H from cyclohexanone. Pick the enolate that is left.",
         [o("enolate", "[O-]C1=CCCCC1", "cyclohex-1-en-1-olate", "The C-H pair of electrons becomes the C=C while the C=O electrons move onto O. That puts the charge on O."),
          o("alkoxide", "[O-]C1CCCCC1", "cyclohexanolate", "Cyclohexanolate is an alkoxide, which would need a hydride added to the C=O first."),
          o("enone", "O=C1C=CCCC1", "cyclohex-2-en-1-one", "That has lost two H yet carries no charge, while an enolate has lost a single proton.")],
         enols(S["chx"], -1), "enolate", "An enolate is what is left when the α-H leaves as a proton. It is drawn C=C-O⁻ ↔ ⁻C-C=O because O and the α-carbon share the charge.",
         prov("Rule E with charge", CH_ALPHA), lead(S["chx"], "cyclohexanone", "cyclohexanone"), level=0, concepts=ENOL)

    atoms = neg_atoms("C=C(C)[O-]")
    ask(node, "u9-res-atoms", "Propan-2-one's enolate spreads its negative charge. Point to the atoms that share it.",
        [("oc", "The O and the α-carbon", "There are two resonance forms, C=C-O⁻ and ⁻C-C=O. The charge sits on O in one and on the α-carbon in the other."),
         ("ocarb", "The O and the carbonyl carbon", "The carbonyl carbon is the middle of the three-atom system. It never carries the charge."),
         ("o", "The O only", "The form with the charge on the α-carbon counts too. It is the one that makes new C-C bonds.")],
        {"oc": ["C", "O"], "ocarb": ["C", "O", "x"], "o": ["O"]}, atoms, "oc",
        "Because the charge sits on both O and the α-carbon, an enolate can react at either one, which is what ambident means.",
        prov("resonance forms enumerated by RDKit ResonanceMolSupplier", CH_ALPHA), lead("C=C(C)[O-]", "prop-1-en-2-olate", "the enolate"),
        concepts=ENOL + RES)

    hyb = hybrid("C=C(C)[O-]", 0)
    ask(node, "u9-res-hyb", "Decide the hybridization of an α-carbon once it is part of an enolate.",
        [("sp2", "sp²", "It is part of the C=C-O π system, so it is trigonal planar and its p orbital overlaps the C=O."),
         ("sp3", "sp³", "That was the α-carbon before the proton left. Once it joins the π system it flattens."),
         ("sp", "sp", "That would need two π bonds on one carbon.")],
        {"sp2": "SP2", "sp3": "SP3", "sp": "SP"}, hyb, "sp2",
        "Deprotonation leaves the enolate carbon planar. A stereocentre at that carbon is lost as a result.",
        prov("hybridization from RDKit", CH_ALPHA), lead("C=C(C)[O-]", "prop-1-en-2-olate", "the enolate"), concepts=ENOL)

    e = "C=C(C)[O-]"
    c_alk = alkylate(S["acetone"], alpha_sites(S["acetone"])[0][0], S["mei"])
    pick(node, "u9-res-c", "Propan-2-one's enolate attacks CH₃I with its carbon end. Choose what forms.",
         [o("c", c_alk, "butan-2-one", "The α-carbon attacks the CH₃ in SN2, so the ketone grows by one carbon through a new C-C bond."),
          o("o", "C=C(C)OC", "2-methoxyprop-1-ene", "That is O-alkylation, where the oxygen end attacked, but the question asks for the carbon end."),
          o("alc", "CC(C)(C)O", "2-methylpropan-2-ol", "That is what CH₃MgBr does to the C=O. CH₃I is an electrophile, which the enolate attacks.")],
         [c_alk], "c", "Part of the enolate's charge sits on the α-carbon, which is what lets that carbon act as the nucleophile. In C-alkylation it is the atom that bonds.",
         prov("Rule H alkylation at the alpha carbon", CH_ALPHA, "carbon is the usual site for alkyl halides"), lead(e, "prop-1-en-2-olate", "enolate + CH₃I"),
         concepts=ENOL + ALK, convention="carbon is the usual site for alkyl halides")

    rw = Chem.RWMol(mol("[O-]C1=CCCCC1"))
    j = rw.AddAtom(Chem.Atom(6))
    rw.AddBond(0, j, SINGLE)
    rw.GetAtomWithIdx(0).SetFormalCharge(0)
    o_alk = one(rw)
    pick(node, "u9-res-o", "Cyclohexanone's enolate reacts on oxygen with a methyl group. Identify the product.",
         [o("o", o_alk, "1-methoxycyclohex-1-ene", "The O end bonds to CH₃ while the C=C stays, so the product is an enol ether."),
          o("c", "CC1CCCCC1=O", "2-methylcyclohexan-1-one", "That is C-alkylation, at the carbon end, while the question asks for the oxygen end."),
          o("ether", "COC1CCCCC1", "methoxycyclohexane", "Methoxycyclohexane has no C=C, but O-alkylation keeps the enolate's double bond.")],
         [o_alk], "o", "O-alkylation gives an enol ether because the C=C stays. C-alkylation gives a ketone because the C=O comes back.",
         prov("Rule E then an O-C bond to methyl", CH_ALPHA), lead("[O-]C1=CCCCC1", "cyclohex-1-en-1-olate", "the enolate"),
         concepts=ENOL)

    n = len(neg_atoms("CC(=O)C=C(C)[O-]"))
    ask(node, "u9-res-acac", "Count the atoms that share the charge in pentane-2,4-dione's enolate.",
        [("three", "Three", "Both oxygens and the middle carbon each hold it in one of three resonance forms. That spread is why its pKa is near 10."),
         ("two", "Two", "That is a simple enolate, whereas here a second C=O adds a third form."),
         ("five", "Five", "The end carbons and carbonyl carbons never hold the charge.")],
        {"two": 2, "three": 3, "five": 5}, n, "three", "In the dione's anion three atoms share the charge, against two in a simple enolate. That extra sharing puts its C-H near pKa 10, where a ketone's is near 20.",
        prov("resonance forms enumerated by RDKit", CH_ALPHA), lead("CC(=O)C=C(C)[O-]", "4-oxopent-2-en-2-olate", "the enolate"),
        concepts=ENOL + RES)


# ---------------------------------------------------------------------------
# u9-kvt-enolate
# ---------------------------------------------------------------------------

def node_kvt() -> None:
    node = "u9-kvt-enolate"
    k = enolate(S["mechx"], "kinetic")
    t = enolate(S["mechx"], "thermo")
    pick(node, "u9-kvt-meet", "Add 2-methylcyclohexanone to LDA at −78 °C and pick the enolate that forms.",
         [o("k", k, "6-methylcyclohex-1-en-1-olate", "LDA is bulky and the flask is cold, so it takes the most reachable H, on the CH₂ side. This is the kinetic enolate."),
          o("t", t, "2-methylcyclohex-1-en-1-olate", "That is the more substituted, thermodynamic enolate, which needs equilibrating conditions."),
          o("alk", "CC1CCCCC1[O-]", "2-methylcyclohexan-1-olate", "This is an alkoxide, which LDA cannot make. It removes a proton and has no hydride to add.")],
         [k], "k", "A bulky base grabs the easiest H to reach, and at −78 °C the cold stops it going back. So you are left with the kinetic enolate, on the side with more H.",
         prov("Rule E at the alpha carbon with more H", CH_ALPHA, KINETIC_CONV), lead(S["mechx"], "2-methylcyclohexan-1-one", "LDA, −78 °C"),
         level=0, concepts=KVT + ENOL, convention=KINETIC_CONV)

    pick(node, "u9-kvt-thermo", "2-Methylcyclohexanone sits with NaOEt in warm ethanol. Find the major enolate.",
         [o("t", t, "2-methylcyclohex-1-en-1-olate", "Ethoxide deprotonates reversibly, so the enolates equilibrate. The more substituted C=C wins."),
          o("k", k, "6-methylcyclohex-1-en-1-olate", "That forms faster, but under reversible conditions it reverts, ending up as the more stable one."),
          o("alk", "CC1CCCCC1[O-]", "2-methylcyclohexan-1-olate", "This cannot form with no hydride present, because an alkoxide base only moves protons.")],
         [t], "t", "Under warm, reversible conditions the enolates swap back and forth. The more substituted one is the more stable, so it builds up and becomes the thermodynamic enolate.",
         prov("Rule E at the more substituted alpha carbon", CH_ALPHA, KINETIC_CONV), lead(S["mechx"], "2-methylcyclohexan-1-one", "NaOEt, warm"),
         concepts=KVT + ENOL, convention=KINETIC_CONV)

    kb = enolate(S["butanone"], "kinetic")
    pick(node, "u9-kvt-butanone", "Add LDA to butan-2-one at −78 °C, then choose the enolate that forms.",
         [o("k", kb, "but-1-en-2-olate", "The CH₃ has three H against the CH₂'s two, and it is less hindered. LDA takes one of those."),
          o("t", "CC=C([O-])C", "but-2-en-2-olate", "That is the internal, more substituted enolate, which is the thermodynamic one."),
          o("alk", "CCC(C)[O-]", "butan-2-olate", "That is an alkoxide. It would come from a reduction, but LDA only deprotonates.")],
         [kb], "k", "With three H, the methyl side is the easiest for a bulky base to reach. Kinetic deprotonation happens there.",
         prov("Rule E at the alpha carbon with more H", CH_ALPHA, KINETIC_CONV), lead(S["butanone"], "butan-2-one", "LDA, −78 °C"),
         concepts=KVT + ENOL, convention=KINETIC_CONV)

    ka, kc, _ = best_alphas(S["mechx"], "kinetic")[0]
    ta, tc, _ = best_alphas(S["mechx"], "thermo")[0]
    more = "subst" if c_subst(S["mechx"], ta, tc) > c_subst(S["mechx"], ka, kc) else None
    ask(node, "u9-kvt-why", "Explain why 2-methylcyclohex-1-en-1-olate is the more stable enolate.",
        [("subst", "Its C=C carries more alkyl groups", "Like alkenes, a more substituted enolate C=C is more stable. That is what equilibration finds."),
         ("acid", "Its α-H was more acidic to begin with", "Both α-H sit near pKa 20. Stability of the product, not speed of removal, decides here."),
         ("fast", "It forms faster", "The one that forms faster is the kinetic enolate, on the other side. Here speed and stability point to different carbons.")],
        {"subst": "subst", "acid": None, "fast": None}, more, "subst",
        "Thermodynamic means most stable, which for an enolate is the most substituted C=C. Alkyl groups stabilize it the same way they stabilize an alkene.",
        prov("alkene substitution counted on each enolate", CH_ALPHA, KINETIC_CONV),
        lead(t, "2-methylcyclohex-1-en-1-olate", "the thermodynamic enolate"), concepts=KVT, convention=KINETIC_CONV)

    site = most_acidic(S["acetone"])
    irrev = {b: deprotonates_fully(b, site) for b in ("LDA", "NaOEt", "NaOH")}
    ask(node, "u9-kvt-conditions", "The kinetic enolate has to stay put once it forms. Choose the conditions.",
        [("LDA", "LDA in THF at −78 °C", f"Diisopropylamine, pKa {pk('amine_nh')}, is a far weaker acid than the α-H at {pk(site)}. {keq_line('amine_nh', site)}, so deprotonation is complete. Nothing reverses it."),
         ("NaOEt", "NaOEt in ethanol, reflux", f"Ethanol, pKa {pk('alcohol')}, is a stronger acid than the α-H at {pk(site)}, so it can give the proton back. The enolates equilibrate until the thermodynamic one wins."),
         ("NaOH", "NaOH in water, warm", f"Water, pKa {pk('water')}, is also a stronger acid than the α-H at {pk(site)}, so it equilibrates the enolates too.")],
        {b: ("irreversible" if irrev[b] else "reversible") for b in irrev}, "irreversible", "LDA",
        "Kinetic control needs a base whose conjugate acid cannot hand the proton back. Otherwise the enolates swap back and forth until they equilibrate. "
        f"Diisopropylamine ({pk('amine_nh')}) sits {PKA_TABLE['amine_nh'][0] - PKA_TABLE[site][0]:g} units above the α-H ({pk(site)}), so {keq_line('amine_nh', site)} and the step is one way. "
        f"Ethanol ({pk('alcohol')}) and water ({pk('water')}) sit below {pk(site)}, so they hand the proton back.",
        prov("Rule P on the course pKa table", CH_ALPHA, KINETIC_CONV), lead(S["mechx"], "2-methylcyclohexan-1-one", "2-methylcyclohexanone"),
        concepts=KVT + PKA, convention=KINETIC_CONV,
        brief=f"pKa: ketone α-H {pk(site)}, diisopropylamine {pk('amine_nh')}, ethanol {pk('alcohol')}, water {pk('water')}.")

    dm = "CC1(C)CCCCC1=O"
    one_side = enols(dm, -1)
    pick(node, "u9-kvt-blocked", "Work out the enolate LDA makes from 2,2-dimethylcyclohexanone.",
         [o("e", first(one_side), "6,6-dimethylcyclohex-1-en-1-olate", "C2 has no H at all, so only the CH₂ side can lose a proton. Kinetic and thermodynamic give the same enolate."),
          o("alk", "CC1(C)CCCCC1[O-]", "2,2-dimethylcyclohexan-1-olate", "An alkoxide would need a hydride added to the C=O, but LDA only removes a proton."),
          o("k", dm, "2,2-dimethylcyclohexan-1-one", "LDA is strong enough to deprotonate it, so the ketone does not survive unchanged.")],
         one_side, "e", "A quaternary α-carbon cannot enolise, so only one enolate exists.",
         prov("Rule E on every alpha C-H; one exists", CH_ALPHA), lead(dm, "2,2-dimethylcyclohexan-1-one", "LDA"),
         concepts=KVT + ENOL)


# ---------------------------------------------------------------------------
# u9-halo-acid
# ---------------------------------------------------------------------------

def node_halo_acid() -> None:
    node = "u9-halo-acid"
    p = halo_acid(S["acetone"], "Br")
    pick(node, "u9-ha-meet", "Propan-2-one gets one Br₂ in acetic acid. Count the bromines that go on.",
         [o("mono", p, "1-bromopropan-2-one", "The enol attacks Br₂ once, then the reaction stops at one bromine. That is what acid gives."),
          o("tri", "CC(=O)C(Br)(Br)Br", "1,1,1-tribromopropan-2-one", "Three bromines is the base outcome. Under acid the first Br slows the next enol."),
          o("alc", "CC(C)Br", "2-bromopropane", "The C=O is still there in the product, because bromine replaces an α-H and leaves the oxygen alone.")],
         [p], "mono", "Under acid the enol is what reacts. Only one halogen goes on, because the first one slows the next enol.",
         prov("Rule H, one X at the alpha carbon", CH_ALPHA, HALO_CONV), lead(S["acetone"], "propan-2-one", "Br₂, CH₃CO₂H"),
         level=0, concepts=ENOL, convention=HALO_CONV)

    p = halo_acid(S["butanone"], "Br")
    pick(node, "u9-ha-butanone", "Butan-2-one has two α-carbons. Pick the one that gains Br with Br₂ and acid.",
         [o("int", p, "3-bromobutan-2-one", "Acid forms the more substituted enol, toward the CH₂. Bromine lands there."),
          o("end", "CCC(=O)CBr", "1-bromobutan-2-one", "1-Bromobutan-2-one comes from the less substituted enol, but under acid the internal enol dominates."),
          o("di", "CC(=O)C(C)(Br)Br", "3,3-dibromobutan-2-one", "Acid stops at one bromine, but this product has two.")],
         [p], "int", "Acid halogenation follows the more substituted enol, so the halogen lands on the more substituted α-carbon.",
         prov("Rule H via the more substituted enol", CH_ALPHA, HALO_CONV), lead(S["butanone"], "butan-2-one", "Br₂, H⁺"),
         concepts=ENOL + KVT, convention=HALO_CONV)

    p = halo_acid(S["mechx"], "Br")
    pick(node, "u9-ha-ring", "Br₂ in acetic acid brominates 2-methylcyclohexanone. Find the carbon that takes the Br.",
         [o("t", p, "2-bromo-2-methylcyclohexan-1-one", "The more substituted enol puts its C=C toward C2, so Br bonds to the carbon that has the methyl."),
          o("k", "CC1CCCC(Br)C1=O", "2-bromo-6-methylcyclohexan-1-one", "That is the less substituted side, the one LDA would choose."),
          o("di", "CC1(Br)CCCC(Br)C1=O", "2,6-dibromo-2-methylcyclohexan-1-one", "This product has two bromines, but one Br₂ under acid puts on only one.")],
         [p], "t", "The more substituted enol has its C=C toward the more substituted α-carbon. The halogen bonds to that enol carbon, so that is where it ends up.",
         prov("Rule H via the more substituted enol", CH_ALPHA, HALO_CONV), lead(S["mechx"], "2-methylcyclohexan-1-one", "Br₂, CH₃CO₂H"),
         concepts=ENOL, convention=HALO_CONV)

    by = byproduct([S["acetone"], "BrBr"], [halo_acid(S["acetone"], "Br")], {"HBr": "Br", "H2": "[HH]", "H2O": "O", "Br-": "[Br-]"})
    ask(node, "u9-ha-byproduct", "Propan-2-one and Br₂ give 1-bromopropan-2-one. Name the other product.",
        [("HBr", "HBr", "One Br bonds to carbon. The other leaves with the α-H as HBr, which also feeds the acid catalysis."),
         ("H2", "H₂", "No H-H bond forms, since the α-H leaves as a proton."),
         ("H2O", "H₂O", "No water can form, because the oxygen stays in the ketone."),
         ("Br-", "Br⁻ alone", "Bromide alone leaves the H and the charge unbalanced.")],
        {"HBr": "HBr", "H2": "H2", "H2O": "H2O", "Br-": "Br-"}, by, "HBr",
        "Br₂ has two Br. One replaces the α-H and the other pairs up with that H, so HBr comes off.", prov("atom and charge balance", CH_ALPHA),
        lead(S["acetone"], "propan-2-one", "propan-2-one + Br₂"), concepts=ENOL)

    def charge_on(smi: str, i: int) -> float:
        m = Chem.AddHs(mol(smi))
        rdPartialCharges.ComputeGasteigerCharges(m)
        return m.GetAtomWithIdx(i).GetDoubleProp("_GasteigerCharge")
    enol0 = "C=C(C)O"
    enol1 = "BrC=C(C)O"
    c0 = charge_on(enol0, 0)
    c1 = charge_on(enol1, 1)
    slower = "less" if c1 > c0 else "more"
    ask(node, "u9-ha-stop", "Explain why acid halogenation stops after one bromine.",
        [("less", "Br makes the next enol's C=C less electron rich", "Bromine pulls electron density out of the C=C, so the bromo-enol attacks Br₂ more slowly than the first enol did."),
         ("more", "Br makes the next enol react faster", "That is the base story, where Br speeds the next deprotonation. Under acid the nucleophile is the enol, which Br slows down."),
         ("gone", "No α-H is left", "1-Bromopropan-2-one still has five α-H.")],
        {"less": "less", "more": "more", "gone": None}, slower, "less",
        "Under acid each halogen pulls electrons out of the enol's C=C, which is why the next step is slower. Under base it does the opposite and speeds the next deprotonation.",
        prov("Gasteiger charge on the nucleophilic enol carbon, with and without Br, computed by RDKit", CH_ALPHA, HALO_CONV),
        pair(named(enol0, "prop-1-en-2-ol"), named(enol1, "1-bromoprop-1-en-2-ol")), concepts=ENOL, convention=HALO_CONV)

    k = enols(S["acetone"])[0]
    ask(node, "u9-ha-enol", "Decide which species attacks Br₂ under acid.",
        [("enol", "The neutral enol", "Acid speeds up tautomerization to the enol, whose C=C is the nucleophile. The ketone itself does not attack Br₂."),
         ("enolate", "The enolate anion", "An enolate needs base to form, so under acid almost none of it exists."),
         ("ketone", "The ketone's C=O", "The C=O is an electrophile. It needs to become the enol to act as a nucleophile.")],
        {"enol": Chem.GetFormalCharge(mol(k)), "enolate": -1, "ketone": None}, 0, "enol",
        "The ketone itself is not the nucleophile, so it has to become the enol first. The acid route runs ketone, enol, then halogen.", prov("Rule E, the enol is neutral", CH_ALPHA, HALO_CONV),
        lead(k, "prop-1-en-2-ol", "under acid"), concepts=ENOL, convention=HALO_CONV)


# ---------------------------------------------------------------------------
# u9-halo-base
# ---------------------------------------------------------------------------

def node_halo_base() -> None:
    node = "u9-halo-base"
    tri = trihalo(S["acetone"], "Br")
    pick(node, "u9-hb-meet", "Excess Br₂ and NaOH work on propan-2-one. Stop before any cleavage and count the Br.",
         [o("tri", tri, "1,1,1-tribromopropan-2-one", "Each Br makes the H left on that carbon more acidic, so the same carbon is hit again and again."),
          o("mono", "CC(=O)CBr", "1-bromopropan-2-one", "Under base it does not stop, because the second deprotonation is faster than the first."),
          o("spread", "BrCC(=O)CBr", "1,3-dibromopropan-2-one", "The brominated carbon is now the most acidic, so the same carbon reacts again.")],
         [tri], "tri", "Under base, halogenation runs away on one carbon because each Br makes the H left there more acidic.",
         prov("Rule H, every H on the methyl", CH_ALPHA, HALO_CONV), lead(S["acetone"], "propan-2-one", "excess Br₂, NaOH"),
         level=0, concepts=ENOL, convention=HALO_CONV)

    def h_charge(smi: str, c: int) -> float:
        m = Chem.AddHs(mol(smi))
        rdPartialCharges.ComputeGasteigerCharges(m)
        return max(n.GetDoubleProp("_GasteigerCharge") for n in m.GetAtomWithIdx(c).GetNeighbors() if n.GetSymbol() == "H")
    more = "br" if h_charge("CC(=O)CBr", 3) > h_charge(S["acetone"], 0) else None
    ask(node, "u9-hb-why", "Say why the second bromination is faster than the first under base.",
        [("br", "Br makes the remaining α-H more acidic", "Bromine pulls electron density, so the H on the CH₂Br carbon is more positive and its anion more stable."),
         ("enol", "The bromo-enol is more nucleophilic", "Under base the step that matters is deprotonation, and Br speeds that."),
         ("less", "There are fewer H to remove", "Fewer H to remove would make it slower, but the second step is faster.")],
        {"br": "br", "enol": None, "less": None}, more, "br",
        "Each halogen acidifies the next α-H, so base runs to CX₃.",
        prov("Gasteiger charge on the alpha H with and without Br, computed by RDKit", CH_ALPHA, HALO_CONV),
        pair(named(S["acetone"], "propan-2-one"), named("CC(=O)CBr", "1-bromopropan-2-one")), concepts=ENOL + PKA, convention=HALO_CONV)

    got = haloform(S["acetone"], "Br")
    anion = [g for g in got if "-" in g][0]
    pick(node, "u9-hb-cleave", "Add NaOH to 1,1,1-tribromopropan-2-one. Pick the organic anion that forms.",
         [o("ac", anion, "acetate", "Hydroxide adds to the C=O, then ⁻CBr₃ leaves, because three Br make it a good enough leaving group. The acid then gives up its proton."),
          o("enolate", "BrC(Br)=C([O-])C", "1,1-dibromoprop-1-en-2-olate", "The CBr₃ carbon has no H left to lose. The next step is attack at the C=O."),
          o("brac", "O=C([O-])CBr", "bromoacetate", "The cut is between C=O and CBr₃, so all three Br leave together.")],
         [anion], "ac", "Hydroxide cuts the CBr₃ carbon off as the leaving group. The methyl ketone has lost a carbon, which leaves a carboxylate one carbon shorter.",
         prov("Rule H then the C(=O)-CX3 cut", CH_ALPHA, HALO_CONV), lead(tri, "1,1,1-tribromopropan-2-one", "NaOH"),
         concepts=ENOL, convention=HALO_CONV)

    one_c = [g for g in got if "-" not in g][0]
    pick(node, "u9-hb-cbr3", "Propan-2-one goes through the haloform cleavage. Name the one-carbon product.",
         [o("chbr3", one_c, "tribromomethane", "The ⁻CBr₃ that leaves takes a proton and becomes CHBr₃, bromoform.", text="CHBr₃ (bromoform)"),
          o("ch3br", "CBr", "bromomethane", "All three Br stay on the leaving carbon.", text="CH₃Br"),
          o("ch2br2", "BrCBr", "dibromomethane", "The leaving carbon carried three Br, one more than this.", text="CH₂Br₂")],
         [one_c], "chbr3", "The CX₃ group leaves as an anion. It then picks up a proton, which is why the byproduct is HCX₃.", prov("Rule H cut, the CX3 fragment", CH_ALPHA, HALO_CONV),
         lead(tri, "1,1,1-tribromopropan-2-one", "after NaOH"), concepts=ENOL, convention=HALO_CONV)

    t2 = trihalo(S["butanone"], "Br")
    pick(node, "u9-hb-butanone", "Butan-2-one, excess Br₂, NaOH. Choose the product formed before any cleavage.",
         [o("tri", t2, "1,1,1-tribromobutan-2-one", "Under base the methyl side is the one that runs away, since each Br there acidifies the next H until it is CBr₃."),
          o("int", "CC(=O)C(C)(Br)Br", "3,3-dibromobutan-2-one", "The CH₂ side is the acid-catalysed site, whereas under base the methyl ends up as CBr₃."),
          o("mono", "CCC(=O)CBr", "1-bromobutan-2-one", "Base does not stop at one Br, because each Br makes the next H more acidic.")],
         [t2], "tri", "Under base a methyl ketone's CH₃ becomes CX₃, since each halogen makes the next H on that carbon more acidic. CX₃ is then ready for the haloform cut.",
         prov("Rule H, every H on the methyl", CH_ALPHA, HALO_CONV), lead(S["butanone"], "butan-2-one", "excess Br₂, NaOH"),
         concepts=ENOL, convention=HALO_CONV)

    rows = [("a", "Propan-2-one, Br₂, H⁺", "1-Bromopropan-2-one", "Acid goes through the enol, once.", lambda: halo_acid(S["acetone"], "Br")),
            ("b", "Propan-2-one, excess Br₂, NaOH", "Acetate and CHBr₃", "Base runs to CBr₃, then hydroxide cleaves.", lambda: haloform(S["acetone"], "Br")),
            ("c", "Acetophenone, excess I₂, NaOH", "Benzoate and CHI₃", "The same haloform, with iodine, on an aryl methyl ketone.", lambda: haloform(S["acphen"], "I"))]
    labels = {canon("CC(=O)CBr"): "1-Bromopropan-2-one",
              tuple(sorted(canon(s) for s in ("CC(=O)[O-]", "BrC(Br)Br"))): "Acetate and CHBr₃",
              tuple(sorted(canon(s) for s in ("O=C([O-])c1ccccc1", "IC(I)I"))): "Benzoate and CHI₃"}
    pairs = []
    for pid, left, right, why, run in rows:
        got = run()
        keyv = canon(got) if isinstance(got, str) else tuple(sorted(canon(s) for s in got))
        pairs.append((pid, left, right, why, labels.get(keyv)))
    match(node, "u9-hb-match", "Match each set of conditions to what forms.",
          "Acid stops at one halogen. Base with excess halogen runs a methyl ketone to the haloform cleavage.", pairs,
          "Acid stops at one X because each halogen slows the next enol. Base runs on to CX₃, then cleaves to a carboxylate and HCX₃.",
          prov("Rule H run on each row", CH_ALPHA, HALO_CONV), ENOL)


# ---------------------------------------------------------------------------
# u9-haloform (branch)
# ---------------------------------------------------------------------------

def node_haloform() -> None:
    node = "u9-haloform"
    got = haloform(S["acphen"], "I")
    one_c = [g for g in got if "-" not in g][0]
    anion = [g for g in got if "-" in g][0]
    pick(node, "u9-hf-meet", "Acetophenone gets excess I₂ and NaOH. Name the one-carbon piece that leaves.",
         [o("chi3", one_c, "triiodomethane", "The methyl picks up three iodines, then hydroxide cuts it off as CHI₃, iodoform.", text="CHI₃ (iodoform)"),
          o("ch3i", "CI", "iodomethane", "The methyl gains three I before it leaves, but this has only one.", text="CH₃I"),
          o("i2", "II", "diiodine", "I₂ is the reagent. It ends up on carbon and as iodide.", text="I₂")],
         [one_c], "chi3", "Base puts three I on the CH₃, and then hydroxide cuts it off. That is how a methyl ketone gives CHI₃ in the iodoform test.",
         prov("Rule H with I, then the C(=O)-CI3 cut", CH_ALPHA, HALO_CONV), lead(S["acphen"], "1-phenylethan-1-one", "I₂, NaOH"),
         level=0, concepts=ENOL, convention=HALO_CONV)

    pick(node, "u9-hf-anion", "Identify the carboxylate formed from acetophenone with excess I₂ and NaOH.",
         [o("bz", anion, "benzoate", "The ring keeps the carbonyl carbon, which becomes CO₂⁻. The methyl leaves as CHI₃."),
          o("pa", "O=C([O-])Cc1ccccc1", "2-phenylacetate", "2-Phenylacetate keeps an extra CH₂, but the carbon lost is the methyl itself."),
          o("ac", "CC(=O)[O-]", "acetate", "The ring side is not cut, because the bond that breaks is C(=O)-CI₃.")],
         [anion], "bz", "The methyl carbon leaves as CHI₃. The carboxylate keeps the rest, one carbon fewer than the methyl ketone.",
         prov("Rule H cut", CH_ALPHA, HALO_CONV), lead(S["acphen"], "1-phenylethan-1-one", "acetophenone"),
         concepts=ENOL, convention=HALO_CONV)

    cands = {"butanone": S["butanone"], "pent3": "CCC(=O)CC", "chx": S["chx"], "bzph": "O=C(c1ccccc1)c1ccccc1"}
    yes = [k for k, s in cands.items() if is_methyl_ketone(s)]
    pick(node, "u9-hf-which", "Spot the ketone that gives a positive iodoform test.",
         [o("butanone", S["butanone"], "butan-2-one", "It has a CH₃ on the C=O, so it can be triply iodinated and cleaved."),
          o("pent3", "CCC(=O)CC", "pentan-3-one", "Both sides are ethyl, which leaves no CH₃ on the C=O."),
          o("chx", S["chx"], "cyclohexanone", "Its α-carbons are ring CH₂ groups, but the test needs a methyl."),
          o("bzph", "O=C(c1ccccc1)c1ccccc1", "diphenylmethanone", "It has no α-H at all, which leaves nothing to iodinate.")],
         [cands[k] for k in yes], "butanone", "Only a CH₃ can carry the three iodines that make it a leaving group. So only a methyl ketone, CH₃-C=O, passes.",
         prov("methyl ketone read by SMARTS", CH_ALPHA, HALO_CONV), lead("CC(=O)C1CCCCC1", "1-cyclohexylethan-1-one", "a methyl ketone"),
         concepts=ENOL, convention=HALO_CONV)

    a = [g for g in haloform(S["pinac"], "Br") if "-" in g][0]
    pick(node, "u9-hf-pinac", "3,3-Dimethylbutan-2-one, excess Br₂, NaOH. Predict the carboxylate.",
         [o("piv", a, "2,2-dimethylpropanoate", "The tert-butyl side has no α-H, so all the bromination is on the methyl, which then leaves as CHBr₃."),
          o("long", "CC(C)(C)CC(=O)[O-]", "3,3-dimethylbutanoate", "3,3-Dimethylbutanoate keeps the methyl carbon, which the haloform reaction removes."),
          o("ac", "CC(=O)[O-]", "acetate", "The tert-butyl group has no α-H, so it is never the side that leaves.")],
         [a], "piv", "Hydroxide breaks the C(=O)-CX₃ bond. So the old methyl carbon leaves as CX₃, and the rest of the ketone becomes the acid.",
         prov("Rule H cut", CH_ALPHA, HALO_CONV), lead(S["pinac"], "3,3-dimethylbutan-2-one", "Br₂, NaOH"),
         concepts=ENOL, convention=HALO_CONV)

    n = h_on(S["acphen"], match_one(S["acphen"], METHYL_KETONE)[0])
    ask(node, "u9-hf-count", "Count the iodines that bond to acetophenone's methyl before cleavage.",
        [("three", "Three", "Iodine replaces all three methyl H. The CI₃ that results can then leave as ⁻CI₃."),
         ("one", "One", "One is the acid outcome. Under base each I speeds the next, so it does not stop there."),
         ("two", "Two", "A third H is still there, and with two I beside it that H is now the most acidic one.")],
        {"one": 1, "two": 2, "three": 3}, n, "three", "Each halogen makes the next H easier to remove. That means every methyl H is gone before the C-C bond breaks.",
        prov("H counted on the methyl", CH_ALPHA, HALO_CONV), lead(S["acphen"], "1-phenylethan-1-one", "acetophenone"),
        concepts=ENOL, convention=HALO_CONV)

    target = "O=C([O-])C1CCCCC1"
    opts = {"cy": "CC(=O)C1CCCCC1", "cyp": "CCC(=O)C1CCCCC1", "chx": S["chx"]}
    ok = [k for k, s in opts.items() if is_methyl_ketone(s) and canon(target) in {canon(g) for g in haloform(s, "I")}]
    pick(node, "u9-hf-retro", "An iodoform reaction gave cyclohexanecarboxylate. Work back to the ketone.",
         [o("cy", opts["cy"], "1-cyclohexylethan-1-one", "Its methyl leaves as CHI₃, while the ring carbon keeps the new CO₂⁻."),
          o("cyp", opts["cyp"], "1-cyclohexylpropan-1-one", "An ethyl ketone has no methyl on the C=O, so it gives no haloform."),
          o("chx", S["chx"], "cyclohexanone", "Cyclohexanone has no methyl on the C=O, so the ring would have to break.")],
         [opts[k] for k in ok], "cy", "The CH₃ is what left as CHI₃. Put it back on the acid's carbon and you have the methyl ketone.",
         prov("forward haloform run on each option", CH_ALPHA, HALO_CONV), lead(target, "cyclohexanecarboxylate", "the target"),
         concepts=ENOL + SYN, convention=HALO_CONV)


# ---------------------------------------------------------------------------
# u9-aldol
# ---------------------------------------------------------------------------

def node_aldol() -> None:
    node = "u9-aldol"
    p = aldol_one(S["acetal"], S["acetal"])
    pick(node, "u9-ald-meet", "Identify the aldol product of two ethanal molecules with NaOH in the cold.",
         [o("ald", p, "3-hydroxybutanal", "One ethanal's enolate adds to the other's C=O. The new C-C bond links the α-carbon to the carbonyl carbon."),
          o("cond", "CC=CC=O", "but-2-enal", "But-2-enal is the condensation product, but cold conditions stop at the β-hydroxy aldehyde."),
          o("ester", "CCOC(C)=O", "ethyl acetate", "Ethyl acetate joins the carbons through an O, whereas an aldol makes a C-C bond.")],
         [p], "ald", "The enolate's α-carbon adds to a C=O, and that oxygen becomes the OH. The OH sits on the carbon next to the α-carbon, which makes the product a β-hydroxy carbonyl.",
         prov("Rule A, self aldol", CH_COND), lead(S["acetal"], "acetaldehyde", "2 × ethanal, NaOH"), level=0, concepts=ALDOL)

    p = aldol_one(S["propanal"], S["propanal"])
    pick(node, "u9-ald-propanal", "Cold NaOH joins two propanal molecules. Give the aldol product.",
         [o("ald", p, "3-hydroxy-2-methylpentanal", "The α-carbon is C2, which carries the CH₃. It bonds to the other propanal's C1."),
          o("lin", "CCC(O)CCC=O", "4-hydroxyhexanal", "For this chain the bond would start from C3, the β-carbon, but only the α-carbon is nucleophilic."),
          o("cond", "CCC=C(C)C=O", "2-methylpent-2-enal", "Water has already left here, but cold conditions keep the OH.")],
         [p], "ald", "Nothing on the α-carbon is lost when it bonds, so its CH₃ comes along and ends up as a branch next to the new C-C bond.",
         prov("Rule A, self aldol", CH_COND), lead(S["propanal"], "propanal", "2 × propanal, NaOH"), concepts=ALDOL)

    p = aldol_one(S["acetone"], S["acetone"])
    pick(node, "u9-ald-acetone", "Predict the aldol product from two propan-2-one molecules and base.",
         [o("ald", p, "4-hydroxy-4-methylpentan-2-one", "A methyl α-carbon adds to the other ketone's C=O. That carbon becomes a tertiary C-OH."),
          o("pinacol", "CC(C)(O)C(C)(C)O", "2,3-dimethylbutane-2,3-diol", "That joins the two carbonyl carbons, a reductive coupling. An aldol joins α-carbon to C=O."),
          o("lin", "CC(=O)CCC(C)=O", "hexane-2,5-dione", "No new OH means no addition to a C=O took place.")],
         [p], "ald", "Ketones do the aldol too. The attacked C=O carbon already had two carbon groups, which is why their product carries a tertiary alcohol.",
         prov("Rule A, self aldol", CH_COND), lead(S["acetone"], "propan-2-one", "2 × propan-2-one, base"), concepts=ALDOL)

    back = retro_aldol(p)
    pick(node, "u9-ald-retro", "Warm 4-hydroxy-4-methylpentan-2-one with base and pick the retro-aldol product.",
         [o("ac", first(back), "propan-2-one", "The C(OH)-C bond breaks as the alkoxide re-forms its C=O, pushing out the enolate. Each half ends up as propan-2-one."),
          o("acetal", S["acetal"], "acetaldehyde", "Retro-aldol returns the pieces that went in, both three carbons here."),
          o("cond", "CC(=O)C=C(C)C", "4-methylpent-3-en-2-one", "4-Methylpent-3-en-2-one is the dehydration product, the forward condensation. The retro step breaks a C-C bond instead.")],
         back, "ac", "The aldol is reversible. That means base can cut the new C-C bond again and hand back the two carbonyl compounds.",
         prov("Rule A reversed", CH_COND), lead(p, "4-hydroxy-4-methylpentan-2-one", "base, warm"), concepts=ALDOL)

    pos = x_position(aldol_one(S["acetal"], S["acetal"]), "[OX2H1][CX4]")
    ask(node, "u9-ald-beta", "Every aldol addition product carries an OH. Point to the carbon it sits on.",
        [("beta", "On the β-carbon", "The acceptor's C=O carbon becomes the C-OH, two bonds from the donor's carbonyl carbon, which is the β position."),
         ("alpha", "On the α-carbon", "The α-carbon is the one that made the new bond. It carries no OH."),
         ("carbonyl", "On the carbonyl carbon", "An OH on the carbonyl carbon would make a hydrate, but the donor's C=O survives as C=O.")],
        {"beta": "beta", "alpha": "alpha", "carbonyl": "carbonyl"}, pos, "beta",
        "The attacked C=O carbon ends up two carbons from the donor's C=O. That puts the OH on the β-carbon, so aldol products are β-hydroxy aldehydes or ketones.", prov("bond count from the OH carbon to the C=O carbon", CH_COND),
        lead(aldol_one(S["acetal"], S["acetal"]), "3-hydroxybutanal", "an aldol product"), concepts=ALDOL)

    rw_a, c_a, _ = alpha_sites(S["acetal"])[0]
    ask(node, "u9-ald-bond", "The aldol makes one new C-C bond. Decide which two carbons it joins.",
        [("ac", "Donor α-carbon to acceptor C=O carbon", "The enolate's nucleophilic α-carbon attacks the electrophilic carbonyl carbon."),
         ("cc", "Two carbonyl carbons", "Both carbonyl carbons are electrophiles, so they have no electron pair to bond with each other."),
         ("aa", "Two α-carbons", "Two nucleophiles do not bond to each other either.")],
        {"ac": ("alpha", "carbonyl"), "cc": ("carbonyl", "carbonyl"), "aa": ("alpha", "alpha")}, ("alpha", "carbonyl"), "ac",
        "The bond runs from α-carbon to C=O carbon because one is the nucleophile and the other the electrophile.", prov("Rule A, the bond the edit adds", CH_COND),
        lead(aldol_one(S["acetal"], S["acetal"]), "3-hydroxybutanal", "the new C-C bond"), concepts=ALDOL)


# ---------------------------------------------------------------------------
# u9-aldol-cond
# ---------------------------------------------------------------------------

def node_aldol_cond() -> None:
    node = "u9-aldol-cond"
    a = aldol_one(S["acetal"], S["acetal"])
    p = condensed(a)
    pick(node, "u9-cond-meet", "Find where the new C=C sits when NaOH and heat act on 3-hydroxybutanal.",
         [o("enal", p, "but-2-enal", "The α-H leaves to make an enolate, which pushes out the β-OH. The new C=C is in conjugation with the C=O."),
          o("enol", "C=CCC=O", "but-3-enal", "The C=C in but-3-enal is not next to the C=O, but E1cb puts it between α and β."),
          o("back", S["acetal"], "acetaldehyde", "Acetaldehyde is the retro-aldol product, but heat with base here drives dehydration.")],
         [p], "enal", "Condensation is aldol plus loss of water by E1cb. The OH leaves from the enolate, which is why the C=C ends up next to the C=O.", prov("Rule A then E1cb", CH_COND),
         lead(a, "3-hydroxybutanal", "NaOH, heat"), level=0, concepts=ALDOL)

    p = condensed(aldol_one(S["propanal"], S["propanal"]))
    pick(node, "u9-cond-propanal", "Heat two propanal molecules with NaOH and pick the product.",
         [o("enal", p, "2-methylpent-2-enal", "Aldol to the β-hydroxy aldehyde, then water leaves between C2 and C3."),
          o("ald", "CCC(O)C(C)C=O", "3-hydroxy-2-methylpentanal", "That is the addition product, which heat takes one step further."),
          o("lin", "CCC=CCC=O", "hex-3-enal", "Hex-3-enal has no branch, but the α-carbon's CH₃ has to become a branch.")],
         [p], "enal", "With heat, the β-hydroxy aldehyde loses water as soon as it forms. That leaves a C=C between α and β, so the product is the α,β-unsaturated aldehyde.", prov("Rule A then E1cb", CH_COND),
         lead(S["propanal"], "propanal", "2 × propanal, NaOH, heat"), concepts=ALDOL)

    p = condensed(aldol_one(S["acetone"], S["acetone"]))
    pick(node, "u9-cond-acetone", "Two propan-2-one molecules condense with heat. Decide what becomes of the aldol's OH.",
         [o("enone", p, "4-methylpent-3-en-2-one", "After the aldol the tertiary OH leaves with an α-H, which gives the conjugated enone."),
          o("ald", "CC(=O)CC(C)(C)O", "4-hydroxy-4-methylpentan-2-one", "That still carries the OH, which heat removes."),
          o("dk", "CC(=O)CC(C)=O", "pentane-2,4-dione", "A dione would need an oxidation, but a condensation only loses water.")],
         [p], "enone", "A ketone's aldol product has the same α-H and β-OH, and they can leave as water. So ketones condense to enones as well.", prov("Rule A then E1cb", CH_COND),
         lead(S["acetone"], "propan-2-one", "2 × propan-2-one, heat"), concepts=ALDOL)

    a = aldol_one(S["acetone"], S["acetone"])
    by = byproduct([a], [condensed(a)], {"H2O": "O", "H2": "[HH]", "MeOH": "CO", "OH-": "[OH-]"})
    ask(node, "u9-cond-water", "An aldol product condenses. Pick what it loses along the way.",
        [("H2O", "Water", "An α-H and the β-OH leave together as water. Losing water is what makes it a condensation."),
         ("H2", "Hydrogen gas", "Nothing gets oxidized here. Removing H₂ would need a catalyst or an oxidant."),
         ("MeOH", "Methanol", "No carbon leaves, so all of them stay in the enone."),
         ("OH-", "Hydroxide alone", "Hydroxide does leave the enolate, but the base took an α-H first, so the net loss is H₂O and the base comes back.")],
        {"H2O": "H2O", "H2": "H2", "MeOH": "MeOH", "OH-": "OH-"}, by, "H2O",
        "The α-H and the β-OH sit on neighbouring carbons, which lets them leave together as water. The C=C forms between those two carbons.", prov("atom balance", CH_COND), lead(a, "4-hydroxy-4-methylpentan-2-one", "heat"), concepts=ALDOL,
        tiles={"H2O": oc.small("water"), "H2": oc.small("h2"), "MeOH": oc.small("methanol"), "OH-": oc.small("hydroxide")})

    p = condensed(aldol_one(S["acetal"], S["acetal"]))
    conj = "conj" if hits(p, "C=C-C=O") else None
    ask(node, "u9-cond-why", "Explain why the new C=C forms between the α- and β-carbons.",
        [("conj", "It is in conjugation with the C=O", "The α,β C=C overlaps with the C=O. That conjugation lowers the energy, so the equilibrium shifts toward the enal."),
         ("less", "It is the less substituted alkene", "Conjugation with the C=O decides this one. How substituted the alkene is does not."),
         ("ring", "It avoids forming a ring", "An open-chain condensation makes no ring.")],
        {"conj": "conj", "less": None, "ring": None}, conj, "conj",
        "The C=C forms between α and β because that is where it can be conjugated with the C=O.", prov("conjugation read by SMARTS C=C-C=O", CH_COND),
        lead(p, "but-2-enal", "the condensation product"), concepts=ALDOL + RES)

    p = condensed(aldol_one(S["chx"], S["chx"]))
    pick(node, "u9-cond-chx", "Two cyclohexanone molecules condense with base and heat. Show what links the two rings.",
         [o("e", p, "2-cyclohexylidenecyclohexan-1-one", "One ring's α-carbon adds to the other's C=O. Losing water puts a C=C between the two rings."),
          o("ald", "O=C1CCCCC1C1(O)CCCCC1", "2-(1-hydroxycyclohexyl)cyclohexan-1-one", "This is where the addition stops, but with heat the water leaves too."),
          o("bi", "O=C1CCCCC1C1CCCCC1", "2-cyclohexylcyclohexan-1-one", "That has two extra H where the C=C should be.")],
         [p], "e", "The α-carbon of one ring and the old C=O carbon of the other lose water between them. That leaves the two rings joined by a C=C.", prov("Rule A then E1cb", CH_COND),
         lead(S["chx"], "cyclohexanone", "2 × cyclohexanone, heat"), concepts=ALDOL)

    cands = {"q": aldol_one(S["isobut"], S["phcho"]), "a": aldol_one(S["acetal"], S["acetal"]), "k": aldol_one(S["acetone"], S["acetone"])}
    stuck = [s for s in cands.values() if s is not None and not condense(s)]
    pick(node, "u9-cond-stuck", "Spot the aldol product that cannot dehydrate by E1cb.",
         [o("q", cands["q"], "3-hydroxy-2,2-dimethyl-3-phenylpropanal", "Its α-carbon has two methyls and no H. With no α-H there is no enolate, so the OH cannot leave by E1cb."),
          o("a", cands["a"], "3-hydroxybutanal", "Its α-CH₂ has H, so it dehydrates to but-2-enal."),
          o("k", cands["k"], "4-hydroxy-4-methylpentan-2-one", "Its α-CH₂ has the H that E1cb needs, so it dehydrates to the enone.")],
         stuck, "q", "The OH can only leave once the enolate has formed, which means E1cb needs an α-H.", prov("E1cb run on each option", CH_COND),
         lead(S["isobut"], "2-methylpropanal", "an aldehyde with one α-H"), concepts=ALDOL)


# ---------------------------------------------------------------------------
# u9-crossed
# ---------------------------------------------------------------------------

CROSS_CONV = "in a crossed aldol the partner with no alpha H can only be the acceptor"


def node_crossed() -> None:
    node = "u9-crossed"
    p = condensed(aldol_one(S["acetone"], S["phcho"]))
    pick(node, "u9-cx-meet", "Heat benzaldehyde and propan-2-one with NaOH. Give the crossed product.",
         [o("e", p, "4-phenylbut-3-en-2-one", "Benzaldehyde has no α-H, so it is only the acceptor. Propan-2-one's enolate adds, then water leaves."),
          o("self", "CC(=O)C=C(C)C", "4-methylpent-3-en-2-one", "To get this, one propan-2-one has to attack another. An aldehyde C=O is a better target than a ketone's, so the enolate goes to benzaldehyde instead."),
          o("ald", "CC(=O)CC(O)c1ccccc1", "4-hydroxy-4-phenylbutan-2-one", "The addition stops here only in the cold, because heat dehydrates it to the enone.")],
         [p], "e", "A crossed aldol runs clean when one partner has no α-H. That partner cannot form an enolate, so it can only be attacked.", prov("Rule A then E1cb", CH_COND, CROSS_CONV),
         pair(named(S["phcho"], "benzaldehyde"), named(S["acetone"], "propan-2-one")), level=0, concepts=ALDOL, convention=CROSS_CONV)

    cands = {"phcho": S["phcho"], "acetal": S["acetal"], "acetone": S["acetone"], "propanal": S["propanal"]}
    acc = [s for s in cands.values() if not alpha_sites(s)]
    pick(node, "u9-cx-acceptor", "Find the partner that can only ever be the acceptor.",
         [o("phcho", S["phcho"], "benzaldehyde", "Without an α-H it cannot form an enolate, which leaves it only able to be attacked."),
          o("acetal", S["acetal"], "acetaldehyde", "Its CH₃ has α-H, so it can be donor or acceptor."),
          o("acetone", S["acetone"], "propan-2-one", "With six α-H it can be the donor."),
          o("propanal", S["propanal"], "propanal", "Its CH₂ has α-H, which lets it enolise and be the donor.")],
         acc, "phcho", "An enolate needs an α-H to lose. So a partner with none can only be the acceptor.", prov("alpha H counted by SMARTS", CH_COND, CROSS_CONV),
         lead("CC(C)(C)C=O", "2,2-dimethylpropanal", "a partner with no α-H"), concepts=ALDOL, convention=CROSS_CONV)

    def count(a: str, b: str) -> int:
        prods: set[str] = set()
        for d in (a, b):
            for acc_ in (a, b):
                prods |= set(aldols(d, acc_))
        return len(prods)
    pairs_ = {"bz": (S["phcho"], S["acetone"]), "ep": (S["acetal"], S["propanal"]), "pb": (S["propanal"], "CCCC=O")}
    counts = {k: count(*v) for k, v in pairs_.items()}
    fewest = min(counts, key=counts.get) if sorted(counts.values())[0] < sorted(counts.values())[1] else None
    ask(node, "u9-cx-pair", "Choose the pair of partners with the fewest possible aldol addition products.",
        [("bz", "Benzaldehyde and propan-2-one", "Only propan-2-one can be the donor, so at most two products form. The crossed one dominates."),
         ("ep", "Acetaldehyde and propanal", "Both have α-H and both are good acceptors, which allows four products."),
         ("pb", "Propanal and butanal", "Each one can enolise and each can accept, so four products are possible.")],
        {"bz": "bz", "ep": "ep", "pb": "pb"}, fewest, "bz",
        "Count donors times acceptors. A partner with no α-H cannot be a donor, so it halves the count.",
        prov("every donor-acceptor aldol enumerated by Rule A", CH_COND, CROSS_CONV),
        lead(S["phcho"], "benzaldehyde", "choosing a partner"), concepts=ALDOL, convention=CROSS_CONV,
        tiles={"bz": oc.together(named(pairs_["bz"][0], "benzaldehyde"), named(pairs_["bz"][1], "propan-2-one")),
               "ep": oc.together(named(pairs_["ep"][0], "acetaldehyde"), named(pairs_["ep"][1], "propanal")),
               "pb": oc.together(named(pairs_["pb"][0], "propanal"), named(pairs_["pb"][1], "butanal"))})

    p = aldol_one(S["isobut"], "C=O")
    pick(node, "u9-cx-hcho", "2-Methylpropanal and methanal react with base. Predict the crossed aldol product.",
         [o("p", p, "3-hydroxy-2,2-dimethylpropanal", "Methanal has no α-H and is a very reactive acceptor. The enolate's α-carbon gains a CH₂OH."),
          o("self", "CC(C)C(O)C(C)(C)C=O", "3-hydroxy-2,2,4-trimethylpentanal", "This needs one 2-methylpropanal to accept from another. Methanal's C=O has no carbon group on it at all, which makes it the easier target."),
          o("red", "CC(C)CO", "2-methylpropan-1-ol", "No C-C bond formed here, which makes this a reduction product.")],
         [p], "p", "Methanal is the best acceptor of all. It has no α-H, so it never competes as the donor.", prov("Rule A", CH_COND, CROSS_CONV),
         pair(named(S["isobut"], "2-methylpropanal"), named("C=O", "methanal")), concepts=ALDOL, convention=CROSS_CONV)

    p = aldol_one(S["chx"], S["phcho"])
    pick(node, "u9-cx-lda", "Cyclohexanone goes through LDA, then benzaldehyde, then H₂O. Find the new C-C bond.",
         [o("p", p, "2-[hydroxy(phenyl)methyl]cyclohexan-1-one", "LDA turns all the ketone into enolate first, so only the crossed addition can happen."),
          o("self", "O=C1CCCCC1C1(O)CCCCC1", "2-(1-hydroxycyclohexyl)cyclohexan-1-one", "No free ketone is left to be attacked once LDA has acted."),
          o("alc", "OC(c1ccccc1)C1CCCCC1", "cyclohexyl(phenyl)methanol", "The ring C=O survives, because the bond was made by the enolate carbon and the C=O carbon was left alone.")],
         [p], "p", "LDA turns all of the ketone into its enolate before the aldehyde goes in. So the ketone is already the donor before the two ever meet.", prov("Rule A on the preformed enolate", CH_COND),
         pair(named(S["chx"], "cyclohexanone"), named(S["phcho"], "benzaldehyde")), concepts=ALDOL)

    p = condensed(aldol_one(S["acphen"], S["phcho"]))
    pick(node, "u9-cx-chalcone", "Heat acetophenone and benzaldehyde with NaOH and choose the product.",
         [o("p", p, "1,3-diphenylprop-2-en-1-one", "Acetophenone's methyl is the only α-carbon, so it adds to benzaldehyde. Water then leaves."),
          o("ald", "O=C(CC(O)c1ccccc1)c1ccccc1", "3-hydroxy-1,3-diphenylpropan-1-one", "That still has its OH, which heat removes as water."),
          o("bz", "O=C(c1ccccc1)c1ccccc1", "diphenylmethanone", "No C-C bond would be made that way, but the product must hold both partners' carbons.")],
         [p], "p", "Benzaldehyde has no α-H, which is why acetophenone has to be the donor here. Heat then takes the aldol on to the enone.", prov("Rule A then E1cb", CH_COND, CROSS_CONV),
         pair(named(S["acphen"], "1-phenylethan-1-one"), named(S["phcho"], "benzaldehyde")), concepts=ALDOL, convention=CROSS_CONV)


# ---------------------------------------------------------------------------
# u9-intra
# ---------------------------------------------------------------------------

def node_intra() -> None:
    node = "u9-intra"
    rings = intra_aldols(S["hex25"])
    size, a = favored(rings)
    p = condensed(a)
    small = first(sorted(rings.get(3, set())))
    pick(node, "u9-in-meet", "Base and heat turn hexane-2,5-dione into a ring. Choose which ring.",
         [o("five", p, "3-methylcyclopent-2-en-1-one", "A terminal α-carbon reaches the other C=O, closing a five-membered ring. Water leaves to give the enone."),
          o("three", small, "1-(2-hydroxy-2-methylcyclopropyl)ethan-1-one", "The inner α-carbon could only close a strained three-membered ring. It does not compete."),
          o("open", "CC(=O)C=CC(C)=O", "hex-3-ene-2,5-dione", "Hex-3-ene-2,5-dione is an oxidation product, whereas the aldol here closes a ring.")],
         [p], "five", "The smaller rings an inner α-carbon could close are too strained. That means five- and six-membered rings win the intramolecular aldol.",
         prov("every intramolecular aldol enumerated, ring size by RDKit", CH_COND, RING_CONV), lead(S["hex25"], "hexane-2,5-dione", "base, heat"),
         level=0, concepts=ALDOL, convention=RING_CONV)

    rings6 = intra_aldols(S["hep26"])
    size6, a6 = favored(rings6)
    p6 = condensed(a6)
    four = first(sorted(rings6.get(4, set())))
    pick(node, "u9-in-hep", "Heating heptane-2,6-dione with base closes a ring. Choose the ring that wins.",
         [o("six", p6, "3-methylcyclohex-2-en-1-one", "A terminal methyl attacks the far C=O, closing a six-membered ring that then loses water to the conjugated enone."),
          o("four", four, "1-(2-hydroxy-2-methylcyclobutyl)ethan-1-one", "The inner CH₂ could only make a four-membered ring, which is too strained to compete."),
          o("five", "CC1=CC(=O)CC1", "3-methylcyclopent-2-en-1-one", "A five-membered ring comes from hexane-2,5-dione, but this chain is one carbon longer.")],
         [p6], "six", "Count atoms to see which ring closes. Here the terminal CH₃ closes six and the inner CH₂ only four, so six wins.", prov("every intramolecular aldol enumerated", CH_COND, RING_CONV),
         lead(S["hep26"], "heptane-2,6-dione", "base, heat"), concepts=ALDOL, convention=RING_CONV)

    ask(node, "u9-in-size", "Hexane-2,5-dione closes a ring in its aldol. Count the atoms in that ring.",
        [("five", "Five", "C1 attacks C5, so all five carbons from C1 to C5 make up the ring."),
         ("six", "Six", "Six needs one more carbon in the chain, as in heptane-2,6-dione."),
         ("three", "Three", "The C3 enolate could only make a three-membered ring, which is too strained.")],
        {"three": 3, "five": 5, "six": 6}, size, "five", "The α-carbon and the attacked C=O carbon end up bonded to each other. Number the ring atoms from one to the other to get the ring size.",
        prov("ring size by RDKit", CH_COND, RING_CONV), lead(S["hex25"], "hexane-2,5-dione", "the dione"), concepts=ALDOL, convention=RING_CONV)

    other = sorted(s for s in intra_aldols(S["hep26"]) if s != size6)
    ask(node, "u9-in-other", "In heptane-2,6-dione, decide the ring size the inner α-carbon would make.",
        [("four", "Four", "Joining C3 to C6 would close a four-membered ring, which is why it loses."),
         ("six", "Six", "Six comes from the terminal C1 attacking C6."),
         ("seven", "Seven", "No pair of atoms here is seven apart.")],
        {"four": 4, "six": 6, "seven": 7}, other[0] if len(other) == 1 else None, "four",
        "The inner α-carbon loses because the ring it would close has four atoms, which is too strained.", prov("every intramolecular aldol enumerated", CH_COND, RING_CONV),
        lead(S["hep26"], "heptane-2,6-dione", "the inner α-carbon"), concepts=ALDOL, convention=RING_CONV)

    s8, a8 = favored(intra_aldols(S["oct27"]))
    p8 = condensed(a8)
    pick(node, "u9-in-oct", "Predict what octane-2,7-dione forms when heated with base.",
         [o("five", p8, "1-(2-methylcyclopent-1-en-1-yl)ethan-1-one", "The inner CH₂ at C3 attacks C7 to close a five-membered ring, because the terminal CH₃ would have to make seven."),
          o("seven", "CC1=CC(=O)CCCC1", "3-methylcyclohept-2-en-1-one", "Seven-membered rings close too slowly to compete with five."),
          o("six", "CC1=CC(=O)CCC1", "3-methylcyclohex-2-en-1-one", "A six-membered ring like that needs heptane-2,6-dione.")],
         [p8], "five", "The inner CH₂ would close a five-membered ring and the CH₃ a seven-membered one. Five- and six-membered rings win, so the CH₂ is the carbon that reacts.", prov("every intramolecular aldol enumerated", CH_COND, RING_CONV),
         lead(S["oct27"], "octane-2,7-dione", "base, heat"), level=2, concepts=ALDOL, convention=RING_CONV)

    cands = {"hex": S["hex25"], "hep": S["hep26"], "oct": S["oct27"]}
    six = [s for s in cands.values() if favored(intra_aldols(s))[0] == 6]
    pick(node, "u9-in-which", "Spot the dione that closes a six-membered ring.",
         [o("hep", S["hep26"], "heptane-2,6-dione", "Its terminal CH₃ is five bonds from the far C=O, which closes six."),
          o("hex", S["hex25"], "hexane-2,5-dione", "Hexane-2,5-dione closes a five-membered ring."),
          o("oct", S["oct27"], "octane-2,7-dione", "Octane-2,7-dione closes five as well, using an inner α-carbon.")],
         six, "hep", "A terminal α-carbon of a 1,5-diketone sits five bonds from the far C=O. When those two bond, the ring is six-membered.", prov("ring size by RDKit", CH_COND, RING_CONV),
         lead("O=C1CCCC1", "cyclopentanone", "the ring to compare"), concepts=ALDOL, convention=RING_CONV)


# ---------------------------------------------------------------------------
# u9-claisen
# ---------------------------------------------------------------------------

def node_claisen() -> None:
    node = "u9-claisen"
    p = claisen_main(S["etoac"], S["etoac"])
    pick(node, "u9-cl-meet", "Two ethyl acetate molecules react with NaOEt, then H₃O⁺. Choose what they join into.",
         [o("p", p, "ethyl 3-oxobutanoate", "One ester's enolate attacks the other's C=O. When ethoxide leaves, the result is a β-keto ester."),
          o("ald", "CCOC(=O)CC(C)(O)OCC", "ethyl 3-ethoxy-3-hydroxybutanoate", "This is the tetrahedral intermediate. Ethoxide leaves from it, as in any acyl substitution."),
          o("acid", "CC(=O)O", "acetic acid", "Acetic acid would come from hydrolysis, but no water is present until the end.")],
         [p], "p", "An ester enolate attacks another ester and the OEt leaves, an acyl substitution. The product keeps a C=O where the OEt was.", prov("Rule C, self Claisen", CH_COND),
         lead(S["etoac"], "ethyl acetate", "2 × ethyl acetate, NaOEt"), level=0, concepts=ALDOL)

    p = claisen_main(S["etprop"], S["etprop"])
    pick(node, "u9-cl-prop", "Two ethyl propanoate molecules get NaOEt, then H₃O⁺. Find the carbon that bonds.",
         [o("p", p, "ethyl 2-methyl-3-oxopentanoate", "The α-carbon, carrying CH₃, bonds to the other ester's acyl carbon."),
          o("lin", "CCOC(=O)CCC(=O)CC", "ethyl 4-oxohexanoate", "That bond starts from the β-carbon, which is not acidic."),
          o("ket", "CCC(=O)CC", "pentan-3-one", "That would follow hydrolysis and decarboxylation, which this step does not include.")],
         [p], "p", "The α-carbon is the atom that bonds to the other ester's acyl carbon. So whatever it carries comes along and ends up between the two C=O.", prov("Rule C, self Claisen", CH_COND),
         lead(S["etprop"], "ethyl propanoate", "2 × ethyl propanoate, NaOEt"), concepts=ALDOL)

    got = claisen(S["etoac"], alpha_sites(S["etoac"], ester=True)[0][0], S["etoac"])
    small = [g for g in got if g != largest(got)]
    by = byproduct([S["etoac"], S["etoac"]], [largest(got)], {"EtOH": "CCO", "H2O": "O", "MeOH": "CO", "CO2": "O=C=O"})
    ask(node, "u9-cl-lg", "The Claisen of ethyl acetate releases a small molecule. Pick it.",
        [("EtOH", "Ethanol", "The OEt on the attacked ester leaves as ethoxide, which ends up as ethanol."),
         ("H2O", "Water", "Water is what an aldol condensation loses, while a Claisen loses the alkoxy group."),
         ("MeOH", "Methanol", "Methanol would come from a methyl ester, but these are ethyl esters."),
         ("CO2", "CO₂", "No carbon is lost in the Claisen itself.")],
        {"EtOH": "EtOH", "H2O": "H2O", "MeOH": "MeOH", "CO2": "CO2"}, by, "EtOH",
        "To get its C=O back, the attacked acyl carbon has to lose its OR. The leaving group is the ester's own alkoxide.", prov("atom balance", CH_COND),
        lead(S["etoac"], "ethyl acetate", "2 × ethyl acetate"), concepts=ALDOL,
        tiles={"EtOH": oc.small("ethanol"), "H2O": oc.small("water"), "MeOH": oc.small("methanol"), "CO2": oc.small("co2")})

    cands = {"iso": "CCOC(=O)C(C)C", "ac": S["etoac"], "pr": S["etprop"], "bu": "CCCC(=O)OCC"}
    dead = [s for s in cands.values() if not claisen_driven(claisen_main(s, s))]
    pick(node, "u9-cl-dead", "Pick the ester whose self-Claisen with NaOEt does not go.",
         [o("iso", cands["iso"], "ethyl 2-methylpropanoate", "Its product's carbon between the two C=O has no H, so ethoxide cannot deprotonate it. Nothing pulls the equilibrium."),
          o("ac", cands["ac"], "ethyl acetate", "Its product has a CH₂ between the C=O groups, which ethoxide deprotonates."),
          o("pr", cands["pr"], "ethyl propanoate", "Its product keeps one H between the C=O groups, which is enough for ethoxide to remove."),
          o("bu", cands["bu"], "ethyl butanoate", "One H is left between the C=O groups of its product, enough for ethoxide to pull the reaction forward.")],
         dead, "iso", "A Claisen needs two α-H on the donor. One is lost to make the enolate, and ethoxide takes the other at the end, which is what pulls the reaction forward.",
         prov("Rule C, then the product's C-H between the carbonyls checked", CH_COND, CLAISEN_CONV),
         lead("CCOC(=O)C(C)(C)C(=O)C(C)C", "ethyl 2,2,4-trimethyl-3-oxopentanoate", "the product it would need"),
         level=2, concepts=ALDOL + PKA, convention=CLAISEN_CONV)

    prod = claisen_main(S["etoac"], S["etoac"])
    drive = "deprot" if PKA_TABLE[most_acidic(prod)][0] < PKA_TABLE["alcohol"][0] else None
    ask(node, "u9-cl-drive", "The early steps of a Claisen are uphill. Decide what pulls it forward.",
        [("deprot", "Ethoxide deprotonates the β-keto ester", f"The CH₂ between two C=O, pKa {pk(most_acidic(prod))}, is far more acidic than ethanol, pKa {pk('alcohol')}. {keq_line('alcohol', most_acidic(prod))}, so that last step is downhill and pulls the rest along."),
         ("lg", "Ethoxide is an excellent leaving group", "Ethoxide is a fair leaving group, but its loss alone is not downhill enough."),
         ("ket", "A ketone is more stable than an ester", "The ketone is less stabilized than the ester, which is why the earlier steps are uphill.")],
        {"deprot": "deprot", "lg": None, "ket": None}, drive, "deprot",
        "You need a full equivalent of base because the last step uses it up, deprotonating the β-keto ester. "
        f"That C-H, between the two C=O, is pKa {pk(most_acidic(prod))} and ethanol is {pk('alcohol')}, "
        f"so ethanol is the weaker acid and {keq_line('alcohol', most_acidic(prod))}. That one downhill step pulls the uphill ones along.", prov("pKa of the product read from pka.ts", CH_COND, CLAISEN_CONV),
        lead(prod, "ethyl 3-oxobutanoate", "the product"), concepts=ALDOL + PKA, convention=CLAISEN_CONV,
        brief=f"pKa: C-H between two C=O {pk(most_acidic(prod))}, ethanol {pk('alcohol')}.")

    or_ = canon(hydrolyse(S["etprop"])[0]) if canon(hydrolyse(S["etprop"])[0]) != canon("CCC(=O)O") else canon(hydrolyse(S["etprop"])[1])
    alcohols = {"NaOEt": canon("CCO"), "NaOMe": canon("CO"), "NaOH": canon("O")}
    match_ = [b for b, a in alcohols.items() if a == or_]
    ask(node, "u9-cl-base", "Ethyl propanoate is set up for a Claisen. Choose the base that belongs with it.",
        [("NaOEt", "NaOEt", "It matches the ester's OEt. Any attack by the base on the ester swaps OEt for OEt and changes nothing."),
         ("NaOMe", "NaOMe", "Methoxide would swap some OEt for OMe and leave a mixture of esters."),
         ("NaOH", "NaOH", "Hydroxide saponifies the ester to a carboxylate, which cannot do a Claisen.")],
        {b: (b if b in match_ else None) for b in alcohols}, match_[0] if len(match_) == 1 else None, "NaOEt",
        "Match the alkoxide to the ester's alkoxy group. Then any exchange at the ester puts back the same OR, so the ester comes through unchanged.", prov("the ester's alcohol from Rule M hydrolysis compared with each base", CH_COND, BASE_MATCH_CONV),
        lead(S["etprop"], "ethyl propanoate", "choosing the base"), concepts=ALDOL, convention=BASE_MATCH_CONV)


# ---------------------------------------------------------------------------
# u9-dieckmann
# ---------------------------------------------------------------------------

def node_dieckmann() -> None:
    node = "u9-dieckmann"
    d6 = dieckmanns(S["adipate"])
    size, p = favored(d6)
    pick(node, "u9-dk-meet", "With NaOEt, then H₃O⁺, diethyl hexanedioate closes a ring. Pick that ring.",
         [o("p", p, "ethyl 2-oxocyclopentane-1-carboxylate", "One end's α-carbon attacks the other end's ester C=O. Because both ends are in one molecule, this Claisen closes a five-membered ring."),
          o("six", "CCOC(=O)C1CCCCC1=O", "ethyl 2-oxocyclohexane-1-carboxylate", "A six-membered ring comes from the seven-carbon diester, but this one has six carbons in its chain."),
          o("open", "CCOC(=O)CCCCC(=O)O", "6-ethoxy-6-oxohexanoic acid", "That is hydrolysis of one ester, which NaOEt cannot do.")],
         [p] if p else None, "p", "Think of a Dieckmann as a Claisen inside one molecule. Since the enolate and the ester it attacks belong to the same chain, the β-keto ester comes out as a ring.",
         prov("Rule C inside one molecule; ring size by RDKit", CH_COND, RING_CONV), lead(S["adipate"], "diethyl hexanedioate", "NaOEt"),
         level=0, concepts=ALDOL, convention=RING_CONV)

    s7, p7 = favored(dieckmanns(S["pimelate"]))
    pick(node, "u9-dk-pim", "Run diethyl heptanedioate through NaOEt, then H₃O⁺, and work out which ring forms.",
         [o("p", p7, "ethyl 2-oxocyclohexane-1-carboxylate", "One more carbon in the chain closes a six-membered ring."),
          o("five", "CCOC(=O)C1CCCC1=O", "ethyl 2-oxocyclopentane-1-carboxylate", "A five-membered ring comes from the hexanedioate, which is one carbon shorter."),
          o("k", S["chx"], "cyclohexanone", "That would need hydrolysis and decarboxylation after the ring closes.")],
         [p7] if p7 else None, "p", "A seven-carbon diester closes a six-membered ring, not a seven. That is because C1 stays outside, as the ester hanging off the ring.", prov("Rule C inside one molecule", CH_COND, RING_CONV),
         lead(S["pimelate"], "diethyl heptanedioate", "NaOEt"), concepts=ALDOL, convention=RING_CONV)

    ask(node, "u9-dk-size", "Diethyl hexanedioate closes one ring in its Dieckmann. Count the atoms in the ring.",
        [("five", "Five", "The α-carbon C2 attacks C6, so the ring holds the five carbons from C2 through C6."),
         ("six", "Six", "The ring runs C2 to C6, five atoms, while C1 stays outside the ring as the ester."),
         ("seven", "Seven", "The ester O atoms are not in the ring.")],
        {"five": 5, "six": 6, "seven": 7}, size, "five", "Start counting at the α-carbon and stop at the carbonyl carbon it attacks. Those two bond to each other, so they sit side by side in the new ring.",
        prov("ring size by RDKit", CH_COND, RING_CONV), lead(S["adipate"], "diethyl hexanedioate", "the diester"), concepts=ALDOL, convention=RING_CONV)

    got = None
    for a, c1, _ in alpha_sites(S["adipate"], ester=True)[:1]:
        for h in hits(S["adipate"], ESTER):
            if h[0] != c1:
                rw = Chem.RWMol(mol(S["adipate"]))
                rw.AddBond(a, h[0], SINGLE)
                rw.RemoveBond(h[0], h[2])
                got = frags(rw)
                break
    by = byproduct([S["adipate"]], [largest(got)], {"EtOH": "CCO", "H2O": "O", "CO2": "O=C=O"}) if got else None
    ask(node, "u9-dk-by", "Pick the small molecule the Dieckmann of diethyl hexanedioate releases.",
        [("EtOH", "Ethanol", "The attacked ester loses its OEt, as in any Claisen."),
         ("H2O", "Water", "No OH is lost, because this is acyl substitution and the group that leaves is OEt."),
         ("CO2", "CO₂", "The ester carbon stays in the ring as the ketone C=O.")],
        {"EtOH": "EtOH", "H2O": "H2O", "CO2": "CO2"}, by, "EtOH", "A Dieckmann is a Claisen inside one molecule, so the attacked ester loses its OEt here too. That OEt ends up as ethanol, the byproduct in both.",
        prov("atom balance", CH_COND), lead(S["adipate"], "diethyl hexanedioate", "NaOEt"), concepts=ALDOL,
        tiles={"EtOH": oc.small("ethanol"), "H2O": oc.small("water"), "CO2": oc.small("co2")})

    cands = {"pim": S["pimelate"], "adi": S["adipate"], "glu": S["glutarate"]}
    six = [s for s in cands.values() if favored(dieckmanns(s))[0] == 6]
    pick(node, "u9-dk-which", "A Dieckmann has to give a six-membered ring. Choose the diester.",
         [o("pim", S["pimelate"], "diethyl heptanedioate", "With seven carbons in the chain, the α-carbon and the far C=O are five bonds apart."),
          o("adi", S["adipate"], "diethyl hexanedioate", "Six carbons in the chain close a five-membered ring."),
          o("glu", S["glutarate"], "diethyl pentanedioate", "Five carbons would close a strained four-membered ring.")],
         six, "pim", "One ester carbon stays outside the ring, which means ring size is chain length minus one.", prov("ring size by RDKit", CH_COND, RING_CONV),
         lead(S["chx"], "cyclohexanone", "the ring wanted"), concepts=ALDOL, convention=RING_CONV)

    k = hydrolyse_decarb(p) if p else None
    pick(node, "u9-dk-decarb", "Heat ethyl 2-oxocyclopentane-1-carboxylate with H₃O⁺ and find what remains.",
         [o("k", k, "cyclopentanone", "The ester hydrolyses to a β-keto acid, which loses CO₂ through a six-atom ring."),
          o("acid", "O=C(O)C1CCCC1=O", "2-oxocyclopentane-1-carboxylic acid", "This acid is hydrolysis only. With heat the β-keto acid also loses CO₂."),
          o("ol", "OC1CCCC1", "cyclopentanol", "The C=O stays, because nothing here reduces the ketone.")],
         [k] if k else None, "k", "Hydrolysis leaves a CO₂H next to the ring C=O, and a β-keto acid loses CO₂ on heating. After Dieckmann and decarboxylation, a cyclic ketone is what remains.",
         prov("Rule M hydrolysis then decarboxylation", CH_COND), lead(p, "ethyl 2-oxocyclopentane-1-carboxylate", "H₃O⁺, heat"),
         concepts=ALDOL + ALK)


# ---------------------------------------------------------------------------
# u9-crossed-claisen
# ---------------------------------------------------------------------------

DONOR_CONV = "the partner with the more acidic alpha H is the donor"


def node_crossed_claisen() -> None:
    node = "u9-crossed-claisen"
    p = claisen_main(S["etoac"], S["etbz"])
    pick(node, "u9-cc-meet", "Ethyl benzoate and ethyl acetate get NaOEt, then H₃O⁺. Pick the crossed product.",
         [o("p", p, "ethyl 3-oxo-3-phenylpropanoate", "Ethyl benzoate has no α-H, so only ethyl acetate makes an enolate. It attacks the benzoate."),
          o("self", "CCOC(=O)CC(C)=O", "ethyl 3-oxobutanoate", "Ethyl acetate can attack another ethyl acetate. With the benzoate in excess, the benzoate is the ester the enolate usually finds, so this stays minor."),
          o("rev", "CCOC(=O)C(C(C)=O)c1ccccc1", "ethyl 3-oxo-2-phenylbutanoate", "Ethyl benzoate cannot be the donor, because its carbonyl has no α-carbon with H.")],
         [p], "p", "An ester with no α-H cannot form an enolate, so it can only be the acceptor. That is what makes a crossed Claisen work.", prov("Rule C, crossed", CH_COND, CROSS_CONV),
         pair(named(S["etbz"], "ethyl benzoate"), named(S["etoac"], "ethyl acetate")), level=0, concepts=ALDOL, convention=CROSS_CONV)

    cands = {"carb": S["carbonate"], "ac": S["etoac"], "pr": S["etprop"], "bu": "CCCC(=O)OCC"}
    acc = [s for s in cands.values() if not alpha_sites(s, ester=True)]
    pick(node, "u9-cc-acceptor", "Spot the ester that can only be the acceptor.",
         [o("carb", S["carbonate"], "diethyl carbonate", "Its carbonyl carbon has only O neighbours. With no α-carbon there is no enolate."),
          o("ac", S["etoac"], "ethyl acetate", "Its CH₃ is α and has H, which lets it form an enolate."),
          o("pr", S["etprop"], "ethyl propanoate", "Its CH₂ is α and has H, which makes it a possible donor."),
          o("bu", cands["bu"], "ethyl butanoate", "Its CH₂ next to the C=O has H.")],
         acc, "carb", "No carbonate, formate, benzoate or oxalate has an α-H, so each can only be an acceptor.", prov("alpha H counted by SMARTS", CH_COND, CROSS_CONV),
         lead(S["formate"], "ethyl formate", "another no-α-H ester"), concepts=ALDOL, convention=CROSS_CONV)

    p = claisen_main(S["chx"], S["carbonate"], ester=False)
    pick(node, "u9-cc-carbonate", "Cyclohexanone and diethyl carbonate react with NaOEt. Find what ends up on the α-carbon.",
         [o("p", p, "ethyl 2-oxocyclohexane-1-carboxylate", "The ketone enolate attacks the carbonate C=O, then one OEt leaves. That puts a CO₂Et on the α-carbon."),
          o("ether", "CCOC1=CCCCC1", "1-ethoxycyclohex-1-ene", "1-Ethoxycyclohex-1-ene would come from O-alkylation. Here carbon attacks the carbonate at its C=O."),
          o("carb", "CCOC(=O)OC1=CCCCC1", "cyclohex-1-en-1-yl ethyl carbonate", "The acyl substitution is done by the enolate's carbon end, but here the oxygen end has reacted.")],
         [p], "p", "The enolate attacks the carbonate's C=O and one OEt leaves. What stays on the α-carbon is an ester group.", prov("Rule C with a ketone donor", CH_COND),
         pair(named(S["chx"], "cyclohexanone"), named(S["carbonate"], "diethyl carbonate")), concepts=ALDOL)

    p = claisen_main(S["etoac"], S["formate"])
    pick(node, "u9-cc-formate", "Ethyl acetate and ethyl formate get NaOEt, then H₃O⁺. Say what the acetate α-carbon gains.",
         [o("p", p, "ethyl 3-oxopropanoate", "The formate has no α-H. The acetate enolate adds an aldehyde CHO to its α-carbon."),
          o("self", "CCOC(=O)CC(C)=O", "ethyl 3-oxobutanoate", "This is one ethyl acetate attacking another. The formate's C=O carries an H where the acetate's carries a CH₃, much as an aldehyde differs from a ketone, so the formate is the more reactive acceptor."),
          o("ald", "CC=O", "acetaldehyde", "The formate transfers a CHO group. Nothing gets reduced, so acetaldehyde cannot form.")],
         [p], "p", "When ethyl formate loses its OEt, the carbon left behind carries only an H. It arrives on the α-carbon as a formyl group.", prov("Rule C, crossed", CH_COND, CROSS_CONV),
         pair(named(S["etoac"], "ethyl acetate"), named(S["formate"], "ethyl formate")), concepts=ALDOL, convention=CROSS_CONV)

    k, e = pka_of(S["acetone"]), pka_of(S["etoac"])
    donor = "ketone" if k < e else "ester"
    p = claisen_main(S["acetone"], S["etoac"], ester=False)
    pick(node, "u9-cc-ketone", "Mix propan-2-one and ethyl acetate with NaOEt, then H₃O⁺, and decide which is the donor.",
         [o("p", p, "pentane-2,4-dione", f"Ketone α-H, pKa {k:g}, beats ester α-H, pKa {e:g}, so the ketone is the donor. Its enolate attacks the ester."),
          o("rev", "CCOC(=O)CC(C)(C)O", "ethyl 3-hydroxy-3-methylbutanoate", f"Here the ester would be the donor, adding to the ketone. The ketone's α-H ({k:g}) is more acidic than the ester's ({e:g}), so the roles are the other way round."),
          o("self", "CCOC(=O)CC(C)=O", "ethyl 3-oxobutanoate", f"For this the ester would have to make the enolate. The ketone's α-H, pKa {k:g}, comes off long before the ester's, pKa {e:g}.")],
         [p] if donor == "ketone" else None, "p",
         "The base makes the enolate of the more acidic partner first. Since the enolate is the nucleophile, that partner becomes the donor. "
         f"The ketone α-H is pKa {k:g} and the ester α-H is pKa {e:g}. "
         f"The ketone's pKa is {e - k:g} units lower, so its α-H is about 10^{e - k:g} times more acidic, and ethoxide takes it first.",
         prov("pKa from pka.ts picks the donor; Rule C", CH_COND, DONOR_CONV),
         pair(named(S["acetone"], "propan-2-one"), named(S["etoac"], "ethyl acetate")), level=2, concepts=ALDOL + PKA, convention=DONOR_CONV,
         brief=f"pKa: ketone α-H {k:g}, ester α-H {e:g}.")

    p = claisen_main(S["etprop"], S["oxalate"])
    pick(node, "u9-cc-oxalate", "Diethyl oxalate and ethyl propanoate react with NaOEt, then H₃O⁺. Find the new C-C bond.",
         [o("p", p, "diethyl 2-methyl-3-oxobutanedioate", "The propanoate enolate attacks one oxalate C=O, then an OEt leaves. Oxalate has no α-H, so it can only be the acceptor."),
          o("self", "CCOC(=O)C(C)C(=O)CC", "ethyl 2-methyl-3-oxopentanoate", "Here one propanoate attacks another. Oxalate has no enolate of its own to make and is the more reactive acceptor, so the propanoate enolate goes to it."),
          o("di", "CCOC(=O)C(=O)C(=O)C(=O)OCC", "diethyl 2,3-dioxobutanedioate", "It holds no propanoate carbons, but the product must contain the donor.")],
         [p], "p", "The enolate attacks only one of oxalate's two esters. The other comes along unchanged, so the group added is CO-CO₂Et.", prov("Rule C, crossed", CH_COND, CROSS_CONV),
         pair(named(S["oxalate"], "diethyl oxalate"), named(S["etprop"], "ethyl propanoate")), concepts=ALDOL, convention=CROSS_CONV)


# ---------------------------------------------------------------------------
# u9-feasible (NEW 30 Nov 2026, UNIT-9-PLAN "u9-feasible"): will it go?
# Four checks before any product: an alpha H at all, the base against that H
# (pKa values shown, Keq worked as a number, since the exam asks for one), two
# alpha H for a self-Claisen, and a stronger base when the first is too weak.
# u9-fe-draw (draw the LDA enolate) is not built: the plan's question on whether
# the drawing tool grades charges has no proposal beside it.
# ---------------------------------------------------------------------------

FE_PHPROP = "CCOC(=O)C(C)c1ccccc1"    # ethyl 2-phenylpropanoate: one alpha H
FE_PHAC = "CCOC(=O)Cc1ccccc1"         # ethyl 2-phenylacetate: two alpha H


def can_enolise(smi: str) -> bool:
    """An alpha C-H next to an aldehyde, ketone or ester C=O, by SMARTS."""
    return bool(alpha_sites(smi) or alpha_sites(smi, ester=True))


def conj_pka(base: str) -> float:
    return PKA_TABLE[BASES[base]][0]


def node_feasible() -> None:
    node = "u9-feasible"

    cands = {"chx": S["chx"], "piv": "CC(C)(C)C=O", "bzph": "O=C(c1ccccc1)c1ccccc1"}
    pick(node, "u9-fe-meet", "Only one of these can form an enolate. Find it.",
         [o("chx", S["chx"], "cyclohexanone", "Both CH₂ groups beside the C=O carry H, so a base can take one and leave an enolate."),
          o("piv", cands["piv"], "2,2-dimethylpropanal", "Its α-carbon holds three CH₃ groups and no H. The aldehyde H sits on the C=O carbon itself, which is not α."),
          o("bzph", cands["bzph"], "diphenylmethanone", "Both carbons beside the C=O are ring carbons with no H to give, so no enolate can form.")],
         [s for s in cands.values() if can_enolise(s)], "chx",
         "An enolate is made by taking an H off the α-carbon. With no α-H there is nothing to take, so no enolate forms.",
         prov("alpha H counted by SMARTS", CH_ALPHA), lead("CCC(C)=O", "butan-2-one", "first, count the α-H"),
         level=0, concepts=ENOL)

    site = most_acidic(ACAC_ESTER)
    bases = ("NaHCO3", "NaOEt", "LDA")
    full = [b for b in bases if deprotonates_fully(b, site)]
    weakest = min(full, key=conj_pka) if full else None
    ask(node, "u9-fe-base", "Choose the weakest base here that fully deprotonates ethyl acetoacetate.",
        [("NaOEt", "NaOEt", f"Ethanol, pKa {pk('alcohol')}, is a weaker acid than the C-H at {pk(site)}, so the proton moves to ethoxide: {keq_line('alcohol', site)}."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid, pKa {pk('carbonic_acid')}, is a stronger acid than the C-H at {pk(site)}. {keq_line('carbonic_acid', site)}, so the proton stays on carbon."),
         ("LDA", "LDA", f"LDA works too, {keq_line('amine_nh', site)}, but it is far stronger than this C-H needs. Ethoxide already does the job.")],
        {b: b for b in bases}, weakest, "NaOEt",
        "The proton goes fully to the base when the base's conjugate acid has the higher pKa. "
        f"The C-H between the two C=O is pKa {pk(site)}. Ethanol is {pk('alcohol')}, so {keq_line('alcohol', site)}. "
        f"Carbonic acid is {pk('carbonic_acid')}, so {keq_line('carbonic_acid', site)}, too small.",
        prov("Rule P on the course pKa table", CH_ALPHA), lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "ethyl acetoacetate"),
        concepts=PKA + ENOL,
        brief=f"pKa: C-H between two C=O {pk(site)}, carbonic acid {pk('carbonic_acid')}, ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}.")

    has = {k: can_enolise(s) for k, s in {"bz": S["etbz"], "ph": FE_PHPROP}.items()}
    sets = {"ph": (False, True), "bz": (True, False), "both": (True, True), "none": (False, False)}
    ask(node, "u9-fe-circle", "LDA is added to each ester. Pick the set that forms an enolate.",
        [("ph", "Only ethyl 2-phenylpropanoate", "It has one α-H, and one is all LDA needs to make an enolate."),
         ("bz", "Only ethyl benzoate", "Ethyl benzoate's C=O sits on a ring carbon that has no H, so even LDA finds nothing to take."),
         ("both", "Both", "Ethyl benzoate has no α-H at all, so no base can make its enolate."),
         ("none", "Neither", "Ethyl 2-phenylpropanoate keeps one α-H, which is enough for LDA.")],
        sets, (has["bz"], has["ph"]), "ph",
        "A strong base can only take an H that is there. One α-H is enough for an enolate, and none means no enolate with any base.",
        prov("alpha H counted by SMARTS on each ester", CH_ALPHA),
        pair(named(S["etbz"], "ethyl benzoate"), named(FE_PHPROP, "ethyl 2-phenylpropanoate")), concepts=ENOL)

    used, formed = most_acidic(S["etoac"]), "alcohol"
    gap = round(PKA_TABLE[formed][0] - PKA_TABLE[used][0], 1)
    exps = {"right": gap, "flip": -gap, "one": -PKA_TABLE[used][0]}
    ask(node, "u9-fe-keq", "Ethyl acetate meets NaOEt. Find Keq for taking its α-H.",
        [("right", f"Keq ≈ 10^{exps['right']:g}", f"The acid formed is ethanol, pKa {pk(formed)}. The acid used up is the α-H, pKa {pk(used)}. {keq_line(formed, used)}, so the ester side wins."),
         ("flip", f"Keq ≈ 10^{exps['flip']:g}", f"That subtracts the wrong way round. Keq is 10 to the pKa of the acid formed minus the pKa of the acid used up, so {keq_line(formed, used)}."),
         ("one", f"Keq ≈ 10^{exps['one']:g}", f"That is the α-H's own Ka, with no base in it. The base matters, through ethanol's pKa of {pk(formed)}: {keq_line(formed, used)}.")],
        exps, gap, "right",
        f"Keq for a proton transfer is 10 raised to the pKa of the acid formed minus the pKa of the acid used up. "
        f"Ethanol is {pk(formed)} and the ester α-H is {pk(used)}, so {keq_line(formed, used)}. "
        f"So the ester side wins by a factor of about 10^{-gap:g}.",
        prov("Keq from the course pKa table, pKa(acid formed) minus pKa(acid used up)", CH_ALPHA),
        lead(S["etoac"], "ethyl acetate", "ethyl acetate, NaOEt"), level=2, concepts=PKA + ENOL,
        brief=f"pKa: ester α-H {pk(used)}, ethanol {pk(formed)}.")

    cands = {"php": FE_PHPROP, "pha": FE_PHAC, "bu": "CCCC(=O)OCC"}
    dead = [s for s in cands.values() if can_enolise(s) and not claisen_driven(claisen_main(s, s))]
    pick(node, "u9-fe-self", "Each ester gets NaOEt, then H₃O⁺. Spot the one whose self-Claisen fails.",
         [o("php", FE_PHPROP, "ethyl 2-phenylpropanoate", "It has one α-H. That H goes into the new C-C bond, so the product has no H left between its two C=O."),
          o("pha", FE_PHAC, "ethyl 2-phenylacetate", "Its CH₂ has two α-H. One makes the enolate and one is left in the product for ethoxide to take."),
          o("bu", cands["bu"], "ethyl butanoate", "Its CH₂ beside the C=O has two H, so the product keeps one between its C=O and the reaction is pulled forward.")],
         dead, "php",
         "A self-Claisen needs two α-H on the donor carbon. One is lost making the enolate, and the second is taken from the product at the end, which is what pulls the reaction forward.",
         prov("Rule C run on each ester, then the product's C-H between the carbonyls checked", CH_COND, CLAISEN_CONV),
         lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "a Claisen product that goes"), level=2, concepts=ALDOL + ENOL,
         convention=CLAISEN_CONV)

    site = most_acidic(S["etoac"])
    bases = ("LDA", "NaOEt", "NaOH", "NaHCO3")
    full = [b for b in bases if deprotonates_fully(b, site)]
    ask(node, "u9-fe-strong", "NaOEt leaves ethyl acetate barely enolised. Pick a base that enolises it fully.",
        [("LDA", "LDA", f"Diisopropylamine, pKa {pk('amine_nh')}, is far weaker as an acid than the α-H at {pk(site)}: {keq_line('amine_nh', site)}."),
         ("NaOEt", "NaOEt", f"Ethanol, pKa {pk('alcohol')}, is the stronger acid here. {keq_line('alcohol', site)}, so almost no enolate forms."),
         ("NaOH", "NaOH", f"Water, pKa {pk('water')}, is also the stronger acid. {keq_line('water', site)}, and hydroxide attacks the ester's C=O as well."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid, pKa {pk('carbonic_acid')}, gives {keq_line('carbonic_acid', site)}. That is weaker still.")],
        {b: b for b in bases}, full[0] if len(full) == 1 else None, "LDA",
        "Compare the base's conjugate acid with the α-H's own pKa, not with hydroxide. "
        f"The ester α-H is {pk(site)}. Diisopropylamine is {pk('amine_nh')}, so {keq_line('amine_nh', site)} and LDA takes it fully. "
        f"Ethanol at {pk('alcohol')} gives only {keq_line('alcohol', site)}.",
        prov("Rule P on the course pKa table", CH_ALPHA), lead(S["etoac"], "ethyl acetate", "ethyl acetate"),
        concepts=PKA + ENOL,
        brief=f"pKa: ester α-H {pk(site)}, diisopropylamine {pk('amine_nh')}, ethanol {pk('alcohol')}, water {pk('water')}, carbonic acid {pk('carbonic_acid')}.")

    prod = claisen_main(FE_PHPROP, FE_PHPROP)
    reason = None
    if can_enolise(FE_PHPROP) and not claisen_driven(prod):
        reason = "nohleft"
    ask(node, "u9-fe-explain", "Ethyl 2-phenylpropanoate does no self-Claisen with NaOEt. Pick the reason.",
        [("nohleft", "Its product has no H between the C=O", "The product's carbon between its two C=O holds no H, so ethoxide has nothing to take and nothing pulls the uphill steps along."),
         ("noalpha", "It has no α-H, so no enolate forms", "It has one α-H, so a little enolate does form. The trouble comes at the end, in the product."),
         ("weak", "Ethoxide cannot touch any ester α-H", "Ethoxide makes a small amount of ester enolate, enough for ethyl acetate's Claisen to go.")],
        {"nohleft": "nohleft", "noalpha": "noalpha", "weak": "weak"}, reason, "nohleft",
        "The Claisen is pulled forward only when ethoxide can take the H between the product's two C=O. One α-H on the donor is used up in the new C-C bond, so none is left for that last step.",
        prov("Rule C run forward, then the product's C-H between the carbonyls checked", CH_COND, CLAISEN_CONV),
        lead(prod, "ethyl 2-methyl-3-oxo-2,4-diphenylpentanoate", "the product it would need"), level=2,
        concepts=ALDOL + PKA, convention=CLAISEN_CONV)


# ---------------------------------------------------------------------------
# u9-alkylation
# ---------------------------------------------------------------------------

def node_alkylation() -> None:
    node = "u9-alkylation"
    p = alkylated(S["chx"], "kinetic", S["mei"])
    pick(node, "u9-alk-meet", "Follow cyclohexanone through LDA, then CH₃I, to the product.",
         [o("p", p, "2-methylcyclohexan-1-one", "LDA makes the enolate fully. Its α-carbon then attacks CH₃I in SN2."),
          o("o", "COC1=CCCCC1", "1-methoxycyclohex-1-ene", "That is O-alkylation, but with CH₃I it is the carbon end that reacts."),
          o("alc", "CC1(O)CCCCC1", "1-methylcyclohexan-1-ol", "1-Methylcyclohexan-1-ol is a Grignard result at the C=O, but an enolate keeps its C=O.")],
         [p], "p", "The new C-C bond forms at the α-carbon because in the SN2 that carbon is the nucleophile.", prov("Rule H alkylation", CH_ALPHA, SN2_CONV),
         lead(S["chx"], "cyclohexanone", "LDA, then CH₃I"), level=0, concepts=ALK, convention=SN2_CONV)

    p = alkylated(S["mechx"], "kinetic", S["mei"])
    pick(node, "u9-alk-kin", "2-Methylcyclohexanone, LDA at −78 °C, then CH₃I. Decide where the methyl goes.",
         [o("p", p, "2,6-dimethylcyclohexan-1-one", "LDA cold makes the kinetic enolate on the CH₂ side, so the new methyl goes to C6."),
          o("t", "CC1(C)CCCCC1=O", "2,2-dimethylcyclohexan-1-one", "That comes from the thermodynamic enolate, at the carbon that already has CH₃."),
          o("none", S["mechx"], "2-methylcyclohexan-1-one", "LDA and CH₃I do react, so the ketone cannot come out unchanged.")],
         [p], "p", "The new bond forms at whichever α-carbon lost its H. Pick the enolate and you have picked where the alkyl group goes.", prov("Rule H at the kinetic site", CH_ALPHA, KINETIC_CONV),
         lead(S["mechx"], "2-methylcyclohexan-1-one", "LDA, −78 °C, then CH₃I"), concepts=ALK + KVT, convention=KINETIC_CONV)

    cands = {"bu": S["buBr"], "tbu": S["tbubr"], "ph": S["phbr"]}
    ok = [s for s in cands.values() if halide_class(s) in ("methyl", "primary")]
    pick(node, "u9-alk-halide", "Choose a halide that alkylates a ketone enolate cleanly.",
         [o("bu", S["buBr"], "1-bromobutane", "Its C-Br carbon is primary, so SN2 is fast and elimination is minor."),
          o("tbu", S["tbubr"], "2-bromo-2-methylpropane", "With a tertiary halide the enolate acts as a base, so E2 gives an alkene."),
          o("ph", S["phbr"], "bromobenzene", "An aryl C-Br cannot be attacked from the back side, which rules out SN2.")],
         ok, "bu", "The alkylation is an SN2, so enolates need methyl or primary halides. Anything more hindered eliminates instead.", prov("halide carbon class read by RDKit", CH_ALPHA, SN2_CONV),
         lead(S["chx"], "cyclohexanone", "enolate + R-X"), concepts=ALK, convention=SN2_CONV)

    p = alkylated(S["acetone"], "kinetic", S["bnbr"])
    pick(node, "u9-alk-benzyl", "Pick where the benzyl group ends up when propan-2-one gets LDA, then benzyl bromide.",
         [o("p", p, "4-phenylbutan-2-one", "The enolate carbon attacks the CH₂Br carbon, which adds a CH₂Ph to the α-carbon."),
          o("o", "C=C(C)OCc1ccccc1", "(prop-1-en-2-yloxymethyl)benzene", "That is O-alkylation, the minor path with a soft halide."),
          o("alc", "CC(C)(O)Cc1ccccc1", "2-methyl-1-phenylpropan-2-ol", "A Grignard on the C=O would give this alcohol, whereas the enolate keeps its C=O.")],
         [p], "p", "A benzylic halide is a very good SN2 partner, which lets the enolate carbon alkylate cleanly.", prov("Rule H alkylation", CH_ALPHA, SN2_CONV),
         pair(named(S["acetone"], "propan-2-one"), named(S["bnbr"], "(bromomethyl)benzene")), concepts=ALK, convention=SN2_CONV)

    li = "[Li+].C=C(C)[O-]"
    by = byproduct([li, S["mei"]], [alkylate(S["acetone"], alpha_sites(S["acetone"])[0][0], S["mei"])],
                   {"LiI": "[Li+].[I-]", "HI": "I", "I2": "II", "CH3Li": "[Li]C"})
    ask(node, "u9-alk-salt", "The lithium enolate of propan-2-one reacts with CH₃I. Name the inorganic product.",
        [("LiI", "LiI", "Iodide leaves in the SN2, then pairs with the lithium that was on the enolate."),
         ("HI", "HI", "No proton comes off in this step, since LDA took it earlier."),
         ("I2", "I₂", "Iodide leaves as the anion, since nothing gets oxidized here."),
         ("CH3Li", "CH₃Li", "The methyl ends on carbon, in the ketone.")],
        {"LiI": "LiI", "HI": "HI", "I2": "I2", "CH3Li": "CH3Li"}, by, "LiI",
        "The halide leaves the SN2 as an anion. Its partner in the byproduct is the counterion that came with the enolate.", prov("atom and charge balance", CH_ALPHA),
        lead(li, "lithium prop-1-en-2-olate", "the lithium enolate"), concepts=ALK)

    p = alkylated(S["butanone"], "kinetic", S["mei"])
    pick(node, "u9-alk-butanone", "Butan-2-one gets LDA at −78 °C, then CH₃I. Choose the side that gains the methyl.",
         [o("p", p, "pentan-3-one", "The kinetic enolate is on the CH₃ side. Adding CH₃ there makes an ethyl group, so the product is pentan-3-one."),
          o("t", "CC(=O)C(C)C", "3-methylbutan-2-one", "That is alkylation on the CH₂ side, from the thermodynamic enolate."),
          o("di", "CCC(=O)C(C)C", "2-methylpentan-3-one", "One CH₃I adds one methyl, but this product has gained two.")],
         [p], "p", "Alkylation happens where the enolate is. LDA in the cold makes the kinetic enolate on the less substituted side, so that is where the methyl goes.", prov("Rule H at the kinetic site", CH_ALPHA, KINETIC_CONV),
         lead(S["butanone"], "butan-2-one", "LDA, −78 °C, then CH₃I"), concepts=ALK + KVT, convention=KINETIC_CONV)


# ---------------------------------------------------------------------------
# u9-malonic
# ---------------------------------------------------------------------------

DECARB_CONV = "a beta-keto or malonic acid loses CO2 on heating"


def node_malonic() -> None:
    node = "u9-malonic"
    alk, fin = malonic([S["etbr"]])
    pick(node, "u9-mal-meet", "NaOEt, then bromoethane, alkylates diethyl malonate. Name the carbon that takes the ethyl.",
         [o("p", alk, "diethyl 2-ethylpropanedioate", "Ethoxide removes the CH₂ proton between the esters. That carbon then attacks bromoethane."),
          o("o", "CCOC(=O)C=C(OCC)OCC", "ethyl 3,3-diethoxyprop-2-enoate", "That is O-alkylation, with the oxygen end attacking, but carbon is the nucleophilic end in this route."),
          o("acid", "CCC(C(=O)O)C(=O)O", "2-ethylpropanedioic acid", "That needs hydrolysis, which comes later with H₃O⁺.")],
         [alk], "p", "The central carbon's H sits between two C=O, so it is the acidic one. Step one of the malonic synthesis alkylates there.", prov("Rule H on the central carbon", CH_ALPHA, SN2_CONV),
         lead(MALONATE, "diethyl propanedioate", "NaOEt, then CH₃CH₂Br"), level=0, concepts=ALK, convention=SN2_CONV)

    pick(node, "u9-mal-final", "Heat diethyl 2-ethylmalonate with H₃O⁺. Find the final product.",
         [o("p", fin, "butanoic acid", "Both esters hydrolyse to a diacid, then one CO₂H leaves as CO₂. The ethyl group plus CH₂CO₂H remain."),
          o("diacid", "CCC(C(=O)O)C(=O)O", "2-ethylpropanedioic acid", "Hydrolysis alone stops here, but heat goes on to remove one CO₂."),
          o("short", "CCC(=O)O", "propanoic acid", "The central carbon stays, since only one carboxyl carbon is lost.")],
         [fin], "p", "At the end, one of the two carboxyl carbons leaves as CO₂. That is how the malonic synthesis turns R-X into R-CH₂-CO₂H.", prov("Rule M hydrolysis and decarboxylation", CH_ALPHA, DECARB_CONV),
         lead(alk, "diethyl 2-ethylpropanedioate", "H₃O⁺, heat"), concepts=ALK, convention=DECARB_CONV)

    target = canon("CCCCCC(=O)O")
    opts = {"bu": S["buBr"], "pe": "CCCCCBr", "pr": S["prBr"]}
    ok = [s for s in opts.values() if malonic([s])[1] == target]
    pick(node, "u9-mal-retro", "Hexanoic acid is the target of a malonic ester route. Pick the halide it needs.",
         [o("bu", S["buBr"], "1-bromobutane", "In R-CH₂-CO₂H the halide supplies four carbons and malonate supplies two."),
          o("pe", "CCCCCBr", "1-bromopentane", "Five carbons plus two gives heptanoic acid."),
          o("pr", S["prBr"], "1-bromopropane", "Three plus two gives pentanoic acid.")],
         ok, "bu", "Malonic synthesis adds CH₂CO₂H to the halide's R. So to work backwards, take those two carbons off the target and R is what remains.", prov("forward route run on each option", CH_ALPHA, DECARB_CONV),
         lead("CCCCCC(=O)O", "hexanoic acid", "the target"), concepts=ALK + SYN, convention=DECARB_CONV)

    _, two = malonic([S["mei"], S["mei"]])
    pick(node, "u9-mal-twice", "Diethyl malonate gets two methylations, then H₃O⁺ and heat. Name the acid you end with.",
         [o("p", two, "2-methylpropanoic acid", "The central carbon carries two methyls, so after decarboxylation it is CH(CH₃)₂ on CO₂H."),
          o("one", "CCC(=O)O", "propanoic acid", "Propanoic acid is the result of one methylation, but there were two."),
          o("di", "CC(C)(C(=O)O)C(=O)O", "2,2-dimethylpropanedioic acid", "Heat removes one CO₂ from this diacid.")],
         [two], "p", "After the first alkylation the central carbon still has one acidic H. A second alkylation can use it to put on another branch.", prov("Rule H twice then Rule M", CH_ALPHA, DECARB_CONV),
         lead(MALONATE, "diethyl propanedioate", "2 × (NaOEt, CH₃I), then H₃O⁺, heat"), concepts=ALK, convention=DECARB_CONV)

    site = most_acidic(MALONATE)
    ask(node, "u9-mal-base", "Say why NaOEt is strong enough for diethyl malonate.",
        [("two", "Its central C-H is near pKa 13", f"Ethanol, pKa {pk('alcohol')}, is the weaker acid, so nearly every malonate becomes its enolate: {keq_line('alcohol', site)}."),
         ("twenty", "Its C-H is near pKa 20", f"A pKa near {pk('ketone_alpha_ch')} is a simple ketone α-H, and ethanol at {pk('alcohol')} would sit below it. Two C=O make this one far more acidic."),
         ("strong", "NaOEt is as strong as LDA", f"It is much weaker, since ethanol is pKa {pk('alcohol')} and diisopropylamine {pk('amine_nh')}.")],
        {"two": "malonate_ch", "twenty": "ketone_alpha_ch", "strong": None}, site if deprotonates_fully("NaOEt", site) else None, "two",
        "With two ester carbonyls beside it, the C-H drops to about pKa 13, below ethanol. That means a mild base is enough. "
        f"Ethanol, the acid ethoxide forms, is {pk('alcohol')} and the C-H is {pk(site)}. "
        f"Ethanol has the higher pKa, so it is the weaker acid: {keq_line('alcohol', site)}.", prov("Rule P on the course pKa table", CH_ALPHA),
        lead(MALONATE, "diethyl propanedioate", "diethyl malonate"), concepts=ALK + PKA,
        brief=f"pKa: ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}.")

    diacid = largest(hydrolyse(alk))
    prod, lost = decarboxylate(diacid)
    by = byproduct([diacid], [prod], {"CO2": "O=C=O", "CO": "[C-]#[O+]", "H2O": "O", "EtOH": "CCO"})
    ask(node, "u9-mal-gas", "Heating 2-ethylpropanedioic acid drives off a gas. Pick it.",
        [("CO2", "CO₂", "One carboxyl carbon and its two O leave as CO₂ through a six-atom ring."),
         ("CO", "CO", "Two O leave with that carbon, but CO has only one."),
         ("H2O", "Water", "No condensation happens here. The acid group is lost whole."),
         ("EtOH", "Ethanol", "Ethanol left earlier, in the hydrolysis.")],
        {"CO2": "CO2", "CO": "CO", "H2O": "H2O", "EtOH": "EtOH"}, by, "CO2",
        "One carbon and two oxygens leave together, all from the carboxyl group, so the gas is CO₂.", prov("atom balance", CH_ALPHA, DECARB_CONV),
        lead(diacid, "2-ethylpropanedioic acid", "heat"), concepts=ALK, convention=DECARB_CONV,
        tiles={"CO2": oc.small("co2"), "CO": oc.small("co"), "H2O": oc.small("water"), "EtOH": oc.small("ethanol")})

    s = alkylate(MALONATE, central(MALONATE), "BrCCCCBr")
    ring = hydrolyse_decarb(alkylate_intra(s, central(s)))
    pick(node, "u9-mal-ring", "Diethyl malonate, 2 NaOEt, 1,4-dibromobutane, then H₃O⁺ and heat. Pick the product.",
         [o("p", ring, "cyclopentanecarboxylic acid", "One end of the dihalide alkylates the central carbon, then the other end does, which closes a five-membered ring. The usual decarboxylation follows."),
          o("chain", "O=C(O)CCCCCBr", "6-bromohexanoic acid", "The second NaOEt lets the same carbon attack the other C-Br, closing the ring."),
          o("six", "O=C(O)C1CCCCC1", "cyclohexanecarboxylic acid", "Four CH₂ plus the central carbon make five ring atoms, one short of this ring.")],
         [ring], "p", "The central carbon has two H, so it can attack once at each end of a dihalide. Doing both closes a ring.", prov("Rule H twice, the second inside the molecule, then Rule M", CH_ALPHA, SN2_CONV),
         lead("BrCCCCBr", "1,4-dibromobutane", "with diethyl malonate"), level=2, concepts=ALK, convention=SN2_CONV)


# ---------------------------------------------------------------------------
# u9-acetoacetic
# ---------------------------------------------------------------------------

def node_acetoacetic() -> None:
    node = "u9-acetoacetic"
    alk, fin = malonic([S["mei"]], ACAC_ESTER)
    pick(node, "u9-aa-meet", "Ethyl acetoacetate reacts with NaOEt, then CH₃I. Pick the carbon that gains the CH₃.",
         [o("p", alk, "ethyl 2-methyl-3-oxobutanoate", "The CH₂ between the ketone and the ester is the acidic one, which is why it gains the methyl."),
          o("end", "CCOC(=O)CC(=O)CC", "ethyl 3-oxopentanoate", f"The terminal CH₃ is far less acidic, pKa {pk('ketone_alpha_ch')} against {pk('beta_dicarbonyl_alpha_ch')}."),
          o("o", "CCOC(=O)C=C(C)OC", "ethyl 3-methoxybut-2-enoate", "That is O-alkylation. Carbon is the reactive end with CH₃I in this route.")],
         [alk], "p",
         "Step one alkylates the CH₂ between the two carbonyls. Near pKa 10, it is the most acidic C-H in acetoacetate, so the base takes its H first. "
         f"The end CH₃ is {pk('ketone_alpha_ch')}. Ethanol, the acid ethoxide forms, is {pk('alcohol')}: above {pk('beta_dicarbonyl_alpha_ch')}, "
         f"so {keq_line('alcohol', 'beta_dicarbonyl_alpha_ch')} and the CH₂ is deprotonated fully, but below {pk('ketone_alpha_ch')}, so the CH₃ is not.",
         prov("Rule H on the central carbon", CH_ALPHA, SN2_CONV),
         lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "NaOEt, then CH₃I"), level=0, concepts=ALK, convention=SN2_CONV,
         brief=f"pKa: C-H between two C=O {pk('beta_dicarbonyl_alpha_ch')}, C-H next to one C=O {pk('ketone_alpha_ch')}, ethanol {pk('alcohol')}.")

    pick(node, "u9-aa-final", "Ethyl 2-methyl-3-oxobutanoate goes into hot H₃O⁺. Choose what survives the heat.",
         [o("p", fin, "butan-2-one", "The ester hydrolyses to a β-keto acid, which loses CO₂. What remains is a methyl ketone."),
          o("acid", "CC(=O)C(C)C(=O)O", "2-methyl-3-oxobutanoic acid", "This acid is hydrolysis only. Heat then removes the CO₂."),
          o("ac", S["acetone"], "propan-2-one", "The methyl added earlier stays on its carbon, but this product has lost it.")],
         [fin], "p", "The ester carbon leaves as CO₂ and the acetyl group stays. Because that acetyl is CH₃C=O, the acetoacetic synthesis ends in a methyl ketone every time.", prov("Rule M hydrolysis and decarboxylation", CH_ALPHA, DECARB_CONV),
         lead(alk, "ethyl 2-methyl-3-oxobutanoate", "H₃O⁺, heat"), concepts=ALK, convention=DECARB_CONV)

    _, bn = malonic([S["bnbr"]], ACAC_ESTER)
    pick(node, "u9-aa-benzyl", "Ethyl acetoacetate, NaOEt, benzyl bromide, then H₃O⁺ and heat. Work out the product.",
         [o("p", bn, "4-phenylbutan-2-one", "Benzyl joins the central carbon. Decarboxylation then leaves CH₃-CO-CH₂-CH₂Ph."),
          o("acid", "O=C(O)CCc1ccccc1", "3-phenylpropanoic acid", "3-Phenylpropanoic acid is what a malonic ester would give, while acetoacetate ends at a ketone."),
          o("short", S["acphen"], "1-phenylethan-1-one", "The CH₂ of the acetoacetate stays in the chain.")],
         [bn], "p", "The ester carbon is lost as CO₂ and R stays on the central carbon, which is why R-X becomes CH₃COCH₂R.", prov("Rule H then Rule M", CH_ALPHA, DECARB_CONV),
         lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "NaOEt, PhCH₂Br, then H₃O⁺, heat"), concepts=ALK, convention=DECARB_CONV)

    target = canon("CCCCC(C)=O")
    opts = {"pr": S["prBr"], "bu": S["buBr"], "et": S["etbr"]}
    ok = [s for s in opts.values() if malonic([s], ACAC_ESTER)[1] == target]
    pick(node, "u9-aa-retro", "Choose the halide that makes hexan-2-one by the acetoacetic route.",
         [o("pr", S["prBr"], "1-bromopropane", "CH₃COCH₂ supplies three carbons, which leaves propyl to supply the other three."),
          o("bu", S["buBr"], "1-bromobutane", "Butyl is one carbon too long and gives heptan-2-one."),
          o("et", S["etbr"], "bromoethane", "Ethyl is one carbon too short and gives pentan-2-one.")],
         ok, "pr", "Those three carbons, CH₃COCH₂, always come from the acetoacetate. Take them off the target and R is what is left.", prov("forward route run on each option", CH_ALPHA, DECARB_CONV),
         lead("CCCCC(C)=O", "hexan-2-one", "the target"), concepts=ALK + SYN, convention=DECARB_CONV)

    cls = "methyl" if is_methyl_ketone(fin) else None
    ask(node, "u9-aa-class", "Decide what kind of product the acetoacetic ester route always gives.",
        [("methyl", "A methyl ketone", "The acetyl CH₃-C=O of acetoacetate survives every step."),
         ("acid", "A carboxylic acid", "A carboxylic acid is what the malonic route gives, where both ends were esters."),
         ("ald", "An aldehyde", "The C=O has a carbon on each side, so it is a ketone.")],
        {"methyl": "methyl", "acid": None, "ald": None}, cls, "methyl",
        "Each route keeps the one C=O that is not lost as CO₂. For malonic that is an acid, and for acetoacetic a methyl ketone.", prov("methyl ketone read by SMARTS on the product", CH_ALPHA),
        lead(fin, "butan-2-one", "a product of the route"), concepts=ALK)

    sites = sites_of(ACAC_ESTER)
    mid = central(ACAC_ESTER)
    best = most_acidic(ACAC_ESTER)
    ask(node, "u9-aa-proton", "Point to the H that NaOEt removes from ethyl acetoacetate.",
        [("mid", "An H on the CH₂ between the two C=O", f"The ketone and the ester C=O both share its anion, which puts this H at pKa {pk(best)}."),
         ("me", "An H on the acetyl CH₃", f"Only one C=O stabilizes that anion, which puts this H at pKa {pk('ketone_alpha_ch')}."),
         ("et", "An H on the ethyl group", f"That H is not next to a C=O at all, so nothing stabilizes its anion. It is an alkane C-H, pKa {pk('alkane_ch')}.")],
        {"mid": sites[mid], "me": "ketone_alpha_ch", "et": "alkane_ch"}, best, "mid",
        "Both C=O groups share the anion of the carbon between them, which is why that carbon loses its H and reacts. "
        f"That C-H is pKa {pk(best)}, against {pk('ketone_alpha_ch')} for the acetyl CH₃ and {pk('alkane_ch')} for the ethyl group. "
        f"Ethanol, the acid ethoxide forms, is {pk('alcohol')}. Only the CH₂ sits below it: {keq_line('alcohol', best)}.", prov("protons classified by SMARTS, pKa from pka.ts", CH_ALPHA),
        lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "ethyl acetoacetate"), concepts=ALK + PKA,
        brief=f"pKa: C-H between two C=O {pk(best)}, C-H next to one C=O {pk('ketone_alpha_ch')}, alkane C-H {pk('alkane_ch')}, ethanol {pk('alcohol')}.")


# ---------------------------------------------------------------------------
# u9-michael
# ---------------------------------------------------------------------------

def node_michael() -> None:
    node = "u9-michael"
    p = michael(MALONATE, S["mvk"])
    pick(node, "u9-mi-meet", "Identify the Michael product of diethyl malonate and but-3-en-2-one with NaOEt.",
         [o("p", p, "diethyl 2-(3-oxobutyl)propanedioate", "The malonate carbon adds to the β-carbon, the CH₂ end of the C=C. The ketone survives."),
          o("12", "CCOC(=O)C(C(=O)OCC)C(C)(O)C=C", "diethyl 2-(2-hydroxybut-3-en-2-yl)propanedioate", "This is 1,2-addition at the C=O, but stabilized enolates add 1,4.", text="The 1,2-adduct"),
          o("alk", "C=CC(C)=O", "but-3-en-2-one", "The reagents do combine, so the product contains both.")],
         [p], "p", "Conjugation with the C=O leaves the β-carbon electron-poor. In a Michael addition, a soft, stabilized nucleophile adds there.", prov("Rule K", CH_COND, CONJ_CONV),
         pair(named(MALONATE, "diethyl propanedioate"), named(S["mvk"], "but-3-en-2-one")), level=0, concepts=CONJ, convention=CONJ_CONV)

    beta = hits(S["mvk"], ACCEPTOR)[0][0]
    kind = "beta" if h_on(S["mvk"], beta) == 2 else None
    ask(node, "u9-mi-site", "Point to the atom of but-3-en-2-one where a Michael donor bonds.",
        [("beta", "The CH₂ end of the C=C (β)", "Resonance puts a partial positive charge on the β-carbon, two atoms from the C=O carbon."),
         ("co", "The carbonyl carbon", "Attack there is 1,2-addition, which is what hard nucleophiles like Grignards do."),
         ("alpha", "The CH of the C=C (α)", "The α-carbon is not attacked, though it gains a proton afterwards.")],
        {"beta": "beta", "co": None, "alpha": None}, kind, "beta",
        "Conjugate addition is at the β-carbon, because resonance with the C=O puts a partial positive charge there.", prov("Rule K, the beta carbon of the acceptor", CH_COND, CONJ_CONV),
        lead(S["mvk"], "but-3-en-2-one", "the acceptor"), concepts=CONJ, convention=CONJ_CONV)

    cands = {"mvk": S["mvk"], "ene": "C=CCC", "ket": S["butanone"], "ol": "C=CCCO"}
    acc = [s for s in cands.values() if is_acceptor(s)]
    pick(node, "u9-mi-acceptor", "Spot the Michael acceptor among these.",
         [o("mvk", S["mvk"], "but-3-en-2-one", "Its C=C is in conjugation with C=O, which makes the β-carbon electrophilic."),
          o("ene", "C=CCC", "but-1-ene", "A plain alkene has no C=O to pull electrons."),
          o("ket", S["butanone"], "butan-2-one", "With no C=C, 1,2-addition is all it can do."),
          o("ol", "C=CCCO", "but-3-en-1-ol", "The C=C is not conjugated with anything electron-poor.")],
         acc, "mvk", "A Michael acceptor is C=C-C=O (or C=C-C≡N). The far end of its C=C is electrophilic because the electron-poor group is in conjugation with it.", prov("acceptor read by SMARTS", CH_COND),
         lead("C=CC#N", "prop-2-enenitrile", "another acceptor"), concepts=CONJ)

    p = michael(ACAC_ESTER, S["acn"])
    pick(node, "u9-mi-acn", "Ethyl acetoacetate adds to prop-2-enenitrile with NaOEt. Find where it bonds.",
         [o("p", p, "ethyl 2-acetyl-4-cyanobutanoate", "The central carbon adds to the CH₂ end of the C=C. A nitrile works as the acceptor's pull."),
          o("cn", "CCOC(=O)C(C(C)=O)C(C)C#N", "ethyl 2-acetyl-3-cyanobutanoate", "That bonds to the carbon next to the nitrile, the α-carbon, while a Michael donor bonds to β."),
          o("o", "CCOC(=O)C=C(C)OCCC#N", "ethyl 3-(2-cyanoethoxy)but-2-enoate", "Here the oxygen end has attacked, but carbon is the nucleophile in a Michael.")],
         [p], "p", "C≡N pulls electrons out of the C=C the way a C=O does, so the β-carbon is electron-poor here too. That makes an unsaturated nitrile a Michael acceptor.", prov("Rule K", CH_COND, CONJ_CONV),
         pair(named(ACAC_ESTER, "ethyl 3-oxobutanoate"), named(S["acn"], "prop-2-enenitrile")), concepts=CONJ, convention=CONJ_CONV)

    cands = {"mal": MALONATE, "ac": S["acetone"], "etoh": S["etoh"]}
    best = min(cands, key=lambda k: pka_of(cands[k]) if most_acidic(cands[k]).endswith("_ch") else 99)
    pick(node, "u9-mi-donor", "NaOEt is the base. Pick the best Michael donor.",
         [o("mal", MALONATE, "diethyl propanedioate", f"Its C-H is pKa {pk('malonate_ch')}, below ethanol's {pk('alcohol')}, so ethoxide makes the stabilized enolate fully. That enolate adds 1,4."),
          o("ac", S["acetone"], "propan-2-one", f"Its C-H, pKa {pk('ketone_alpha_ch')}, sits above ethanol's {pk('alcohol')}, so ethoxide deprotonates it only partly: {keq_line('alcohol', 'ketone_alpha_ch')}."),
          o("etoh", S["etoh"], "ethanol", "Its acidic H is on O, so it gives ethoxide, an O nucleophile.")],
         [cands[best]], "mal",
         "A mild base deprotonates a 1,3-dicarbonyl fully, and its stabilized enolate adds 1,4. That is why Michael donors are usually 1,3-dicarbonyls. "
         f"Ethoxide forms ethanol, pKa {pk('alcohol')}. The malonate C-H is pKa {pk('malonate_ch')}, so {keq_line('alcohol', 'malonate_ch')} and it is deprotonated fully. "
         f"The ketone C-H is pKa {pk('ketone_alpha_ch')}, so {keq_line('alcohol', 'ketone_alpha_ch')} and only a trace forms.", prov("most acidic C-H from pka.ts", CH_COND, CONJ_CONV),
         lead(S["mvk"], "but-3-en-2-one", "the acceptor"), concepts=CONJ + PKA, convention=CONJ_CONV,
         brief=f"pKa: malonate C-H {pk('malonate_ch')}, ketone α-H {pk('ketone_alpha_ch')}, ethanol {pk('alcohol')}.")

    p = michael(S["acac"], S["mea"])
    pick(node, "u9-mi-dione", "Pentane-2,4-dione and methyl prop-2-enoate react with base. Show where the two join.",
         [o("p", p, "methyl 4-acetyl-5-oxohexanoate", "The dione's central carbon adds to the CH₂ end of the acrylate."),
          o("ester", "COC(=O)CC(C(C)=O)C(C)=O", "methyl 3-acetyl-4-oxopentanoate", "That chain is one carbon short. The acrylate brings two carbons plus the ester carbon."),
          o("alpha", "COC(=O)C(C)C(C(C)=O)C(C)=O", "methyl 3-acetyl-2-methyl-4-oxopentanoate", "That bonds to the acrylate's α-carbon. Michael donors bond to the β-carbon, the CH₂ end.")],
         [p], "p", "An ester C=O pulls on the C=C the same way a ketone's does, so the acrylate's β-carbon is where the dione's carbon adds.", prov("Rule K", CH_COND, CONJ_CONV),
         pair(named(S["acac"], "pentane-2,4-dione"), named(S["mea"], "methyl prop-2-enoate")), concepts=CONJ, convention=CONJ_CONV)


# ---------------------------------------------------------------------------
# u9-cuprate
# ---------------------------------------------------------------------------

def node_cuprate() -> None:
    node = "u9-cuprate"
    p = conj_add(S["chxenone"], "[*]C")
    pick(node, "u9-cu-meet", "Follow cyclohex-2-en-1-one through (CH₃)₂CuLi, then H₂O, to the product.",
         [o("p", p, "3-methylcyclohexan-1-one", "The cuprate delivers CH₃ to the β-carbon, then workup protonates the enolate back to the ketone."),
          o("12", "CC1(O)C=CCCC1", "1-methylcyclohex-2-en-1-ol", "That is 1,2-addition, which is what a Grignard does."),
          o("both", "CC1(O)CCCC(C)C1", "1,3-dimethylcyclohexan-1-ol", "A cuprate adds only once, leaving the C=O alone.")],
         [p], "p", "A cuprate is soft, so it adds 1,4. The methyl goes to the β-carbon, and the C=O comes back on workup.", prov("Rule K with methyl", CH_CONJ, CONJ_CONV), lead(S["chxenone"], "cyclohex-2-en-1-one", "(CH₃)₂CuLi"),
         level=0, concepts=CONJ, convention=CONJ_CONV)

    g = add(S["chxenone"], "[*]C")
    pick(node, "u9-cu-grignard", "Add CH₃MgBr, then H₃O⁺, to cyclohex-2-en-1-one and decide where the methyl adds.",
         [o("g", g, "1-methylcyclohex-2-en-1-ol", "A Grignard is a hard nucleophile, so it attacks the C=O carbon directly in a 1,2-addition."),
          o("14", "CC1CCCC(=O)C1", "3-methylcyclohexan-1-one", "That is what a cuprate gives, by adding 1,4."),
          o("red", "OC1C=CCCC1", "cyclohex-2-en-1-ol", "Cyclohex-2-en-1-ol needs a hydride, but the Grignard adds a carbon.")],
         [g], "g", "Here the reagent decides 1,2 against 1,4. A Grignard is hard, so it goes straight for the C=O carbon.", prov("Rule A at the C=O", CH_CONJ, CONJ_CONV),
         lead(S["chxenone"], "cyclohex-2-en-1-one", "CH₃MgBr"), concepts=CONJ, convention=CONJ_CONV)

    ask(node, "u9-cu-reagent", "A methyl has to add 1,4 to an enone. Choose the reagent.",
        [("cu", "(CH₃)₂CuLi", "The Gilman reagent is the dedicated 1,4 carbon nucleophile."),
         ("mg", "CH₃MgBr", "Grignards add 1,2 to enones, at the C=O carbon."),
         ("li", "CH₃Li", "Organolithiums are harder still, so they add 1,2.")],
        {"cu": "14", "mg": "12", "li": "12"}, "14", "cu", "The soft cuprate goes to the β-carbon, while the hard Grignard and RLi go to the C=O carbon. Reach for the cuprate for 1,4 and the Grignard or RLi for 1,2.",
        prov("the course's reagent rule", CH_CONJ, CONJ_CONV), lead(S["chxenone"], "cyclohex-2-en-1-one", "1,4 or 1,2"),
        concepts=CONJ, convention=CONJ_CONV)

    p = conj_add(S["mvk"], "[*]CC")
    pick(node, "u9-cu-mvk", "(CH₃CH₂)₂CuLi, then H₂O, adds to but-3-en-2-one. Show where the ethyl goes.",
         [o("p", p, "hexan-2-one", "Ethyl bonds to the CH₂ end of the C=C, which extends the chain to six carbons."),
          o("12", "C=CC(C)(O)CC", "3-methylpent-1-en-3-ol", "The ethyl has gone to the C=O carbon here. That 1,2-addition is what a Grignard gives."),
          o("short", "CCCC(C)=O", "pentan-2-one", "Ethyl brings two carbons, but this product gained only one.")],
         [p], "p", "In any C=C-C=O the β-carbon is electron-poor, ring or no ring. So a cuprate adds 1,4 to this acyclic enone as well.", prov("Rule K with ethyl", CH_CONJ, CONJ_CONV),
         lead(S["mvk"], "but-3-en-2-one", "(CH₃CH₂)₂CuLi"), concepts=CONJ, convention=CONJ_CONV)

    target = canon("O=C1CCCC(c2ccccc2)C1")
    opts = {"ph": "[*]c1ccccc1", "me": "[*]C", "bn": "[*]Cc1ccccc1"}
    ok = [k for k, nu in opts.items() if canon(conj_add(S["chxenone"], nu)) == target]
    ask(node, "u9-cu-retro", "Choose the cuprate that turns cyclohex-2-en-1-one into 3-phenylcyclohexan-1-one.",
        [("ph", "(C₆H₅)₂CuLi", "The phenyl group lands on the β-carbon, C3."),
         ("me", "(CH₃)₂CuLi", "(CH₃)₂CuLi puts a methyl at C3, where the target has a phenyl."),
         ("bn", "(C₆H₅CH₂)₂CuLi", "That would add a benzyl, one CH₂ too many.")],
        {k: k for k in opts}, ok[0] if len(ok) == 1 else None, "ph",
        "The group on copper is the group that arrives, so read the cuprate off the new substituent at C3.", prov("Rule K run for each cuprate", CH_CONJ, CONJ_CONV),
        lead("O=C1CCCC(c2ccccc2)C1", "3-phenylcyclohexan-1-one", "the target"), concepts=CONJ + SYN, convention=CONJ_CONV)

    s = "CC(=O)C=C(C)C"
    p = conj_add(s, "[*]C")
    pick(node, "u9-cu-quat", "4-Methylpent-3-en-2-one gets (CH₃)₂CuLi, then H₂O. Find where the new methyl goes.",
         [o("p", p, "4,4-dimethylpentan-2-one", "The β-carbon already carries two methyls. A third makes a quaternary carbon, which cuprates can do."),
          o("12", "CC(C)=CC(C)(C)O", "2,4-dimethylpent-3-en-2-ol", "This is 1,2-addition at the C=O, but a cuprate adds 1,4."),
          o("none", "CC(=O)CC(C)C", "4-methylpentan-2-one", "That adds an H where the methyl should be. The cuprate delivers carbon.")],
         [p], "p", "A cuprate still adds to a β-carbon that already carries two groups. A 1,4-addition can build a quaternary carbon that way.", prov("Rule K", CH_CONJ, CONJ_CONV),
         lead(s, "4-methylpent-3-en-2-one", "(CH₃)₂CuLi"), level=2, concepts=CONJ, convention=CONJ_CONV)

    # Each right card names the site AND the group that arrives, so no two are true for the same reagent.
    # The site is read off the derived product: a ketone C=O left means the group went to the beta-carbon.
    def site(p: str) -> str:
        return "β-carbon" if hits(p, "[#6][CX3](=[OX1])[#6]") else "C=O carbon"
    products = {"14": conj_add(S["chxenone"], "[*]C"), "12": add(S["chxenone"], "[*]C"),
                "14m": michael(MALONATE, S["chxenone"])}
    groups = {"14": "a CH₃", "12": "a CH₃", "14m": "CH(CO₂Et)₂"}
    derived = {k: f"{site(p)} gains {groups[k]}" if p else None for k, p in products.items()}
    rows = [("cu", "(CH₃)₂CuLi on an enone", "β-carbon gains a CH₃", "A cuprate is a soft nucleophile, which adds 1,4.", "14"),
            ("mg", "CH₃MgBr on an enone", "C=O carbon gains a CH₃", "A Grignard is hard, so it adds 1,2.", "12"),
            ("mal", "Malonate enolate on an enone", "β-carbon gains CH(CO₂Et)₂", "A stabilized enolate adds 1,4, which is a Michael addition.", "14m")]
    match(node, "u9-cu-match", "Match each nucleophile to where it adds on an enone.",
          "Here the reagent decides, since soft ones add 1,4 and hard ones 1,2.",
          [(pid, left, right, why, derived[k]) for pid, left, right, why, k in rows],
          "Cuprates and stabilized enolates add 1,4 because they are soft. Grignards are hard, so they add 1,2.",
          prov("Rule K and Rule A run on cyclohexenone", CH_CONJ, CONJ_CONV), CONJ)


# ---------------------------------------------------------------------------
# u9-robinson
# ---------------------------------------------------------------------------

ROB_CONV = RING_CONV + "; the Robinson donor is the ketone's alpha carbon, and then the MVK methyl attacks the ring C=O"


def robinson(donor: str) -> tuple[str | None, str | None, int | None]:
    """Michael at the donor's most acidic alpha carbon, then the intramolecular aldol to the 6 ring, then E1cb."""
    sites = [central(donor)] if hits(donor, BETA_KETO_CH) else [a for a, _, _ in alpha_sites(donor)]
    m = unique([conj_add(S["mvk"], with_dummy(donor, a)) for a in sites], f"Michael of {donor}")
    if m is None:
        return None, None, None
    size, a = favored(intra_aldols(m))
    return m, condensed(a) if a else None, size


def node_robinson() -> None:
    node = "u9-robinson"
    m, p, size = robinson(S["chx"])
    pick(node, "u9-rob-meet", "Heat cyclohexanone and but-3-en-2-one with base and pick the annulation product.",
         [o("p", p, "4,4a,5,6,7,8-hexahydronaphthalen-2(3H)-one", "Michael addition first, then the new chain's methyl attacks the ring C=O and closes a six-membered ring. Water leaves last.", text="The fused bicyclic enone"),
          o("m", m, "2-(3-oxobutyl)cyclohexan-1-one", "The open-chain diketone is the Michael product only, but heat with base carries on to the ring.", text="The open-chain diketone"),
          o("cond", "CC(=O)C=C1CCCCC1", "1-cyclohexylidenepropan-2-one", "That is a plain aldol condensation, with no conjugate addition.", text="A cyclohexylidene ketone")],
         [p], "p", "A Robinson annulation is a Michael addition followed by an intramolecular aldol condensation. The Michael step makes a 1,5-diketone, which is why the new ring has six atoms.",
         prov("Rule K then the intramolecular aldol, ring size by RDKit, then E1cb", CH_COND, ROB_CONV),
         pair(named(S["chx"], "cyclohexanone"), named(S["mvk"], "but-3-en-2-one")), level=0, concepts=CONJ + ALDOL, convention=ROB_CONV)

    pick(node, "u9-rob-michael", "Spot the intermediate the Robinson annulation of cyclohexanone passes through.",
         [o("m", m, "2-(3-oxobutyl)cyclohexan-1-one", "The enolate adds 1,4 to but-3-en-2-one, which makes a 1,5-diketone."),
          o("12", "C=CC(C)(O)C1CCCCC1=O", "2-(2-hydroxybut-3-en-2-yl)cyclohexan-1-one", "That is 1,2-addition to the C=O, while the enolate adds 1,4."),
          o("ald", "CC(=O)CC1(O)CCCCC1", "1-(1-hydroxycyclohexyl)propan-2-one", "That is an aldol, the second step's type, while the first step is conjugate addition.")],
         [m], "m", "Step one is a Michael addition, which makes a 1,5-diketone because the enolate adds to the β-carbon of the enone.", prov("Rule K", CH_COND, CONJ_CONV),
         pair(named(S["chx"], "cyclohexanone"), named(S["mvk"], "but-3-en-2-one")), concepts=CONJ, convention=CONJ_CONV)

    dione = "CC1C(=O)CCCC1=O"
    wm, wp, _ = robinson(dione)
    wald = first(sorted(intra_aldols(wm).get(6, set()))) if wm else "C"
    pick(node, "u9-rob-wm", "2-Methylcyclohexane-1,3-dione, but-3-en-2-one, base, heat. Predict the product.",
         [o("p", wp, "8a-methyl-3,4,8,8a-tetrahydronaphthalene-1,6(2H,7H)-dione", "The carbon between the two C=O is the Michael donor. Then the new chain's methyl closes a six-membered ring onto a ring C=O.", text="Wieland-Miescher ketone (fused)"),
          o("m", wm, "2-methyl-2-(3-oxobutyl)cyclohexane-1,3-dione", "The triketone is the Michael product only, but heat carries on to the ring.", text="The triketone from the Michael step"),
          o("ald", wald, "4a-hydroxy-8a-methyloctahydronaphthalene-1,6(2H,7H)-dione", "This is the ring-closed aldol before water leaves, but heat with base removes that water.", text="The ring-closed β-hydroxy ketone")],
         [wp], "p", "This is the Wieland-Miescher ketone, the classic Robinson product. The carbon between the two C=O is the donor because it is the most acidic.",
         prov("Rule K at the most acidic C-H, the fused intramolecular aldol, then E1cb", CH_COND, ROB_CONV),
         pair(named(dione, "2-methylcyclohexane-1,3-dione"), named(S["mvk"], "but-3-en-2-one")), level=2, concepts=CONJ + ALDOL, convention=ROB_CONV)

    ask(node, "u9-rob-size", "A Robinson annulation adds one new ring. Count the atoms in it.",
        [("six", "Six", "The 1,5-diketone's methyl attacks the ring C=O, which closes a ring of six atoms."),
         ("five", "Five", "Five rings come from 1,4-diketones, but the Michael step makes a 1,5-diketone."),
         ("four", "Four", "Four-membered rings are too strained to form this way.")],
        {"four": 4, "five": 5, "six": 6}, size, "six", "The Michael step makes a 1,5-diketone, and its aldol closes a six-membered ring. A Robinson annulation adds a cyclohexenone.",
        prov("ring size by RDKit", CH_COND, ROB_CONV), lead(p, "4,4a,5,6,7,8-hexahydronaphthalen-2(3H)-one", "the annulation product"),
        concepts=ALDOL, convention=ROB_CONV)

    ring_after = ring_size_new(m, first(sorted(intra_aldols(m).get(6, {"C"})))) if m else None
    ring_first = ring_size_new(S["chx"], m) if m else None
    order = "mich_then_ald" if ring_first is None and ring_after == 6 else None
    ask(node, "u9-rob-order", "Two reactions make up a Robinson annulation. Put them in order.",
        [("mich_then_ald", "Michael, then aldol condensation", "The Michael step joins the chains with no new ring. The aldol then closes the six-membered ring, losing water."),
         ("ald_then_mich", "Aldol, then Michael", "There is no 1,5-diketone for an aldol until the Michael has made one."),
         ("claisen", "Claisen, then Michael", "A Claisen needs an ester, but there is none here.")],
        {"mich_then_ald": "mich_then_ald", "ald_then_mich": None, "claisen": None}, order, "mich_then_ald",
        "The Michael comes first because it joins the two pieces. Only then is there a diketone for the aldol to close into a ring.", prov("ring count after each edit by RDKit", CH_COND, ROB_CONV),
        lead(m, "2-(3-oxobutyl)cyclohexan-1-one", "after step one"), concepts=CONJ + ALDOL, convention=ROB_CONV)

    a6 = first(sorted(intra_aldols(m).get(6, set()))) if m else None
    by = byproduct([a6], [p], {"H2O": "O", "MeOH": "CO", "H2": "[HH]"}) if a6 and p else None
    ask(node, "u9-rob-water", "Pick what the ring-closing step of the Robinson annulation loses.",
        [("H2O", "Water", "The aldol makes a β-hydroxy ketone. E1cb then removes the OH with an α-H."),
         ("MeOH", "Methanol", "No methoxy group is present. The methyl stays as ring CH₂ after the aldol."),
         ("H2", "H₂", "No H₂ comes off, because nothing in this step gets oxidized.")],
        {"H2O": "H2O", "MeOH": "MeOH", "H2": "H2"}, by, "H2O", "The ring-closing aldol leaves a β-OH with an α-H beside it. Those two leave together as water, which is the condensation half of the annulation.",
        prov("atom balance", CH_COND), lead(m, "2-(3-oxobutyl)cyclohexan-1-one", "base, heat"), concepts=ALDOL,
        tiles={"H2O": oc.small("water"), "MeOH": oc.small("methanol"), "H2": oc.small("h2")})


# ---------------------------------------------------------------------------
# u9-retro
# ---------------------------------------------------------------------------

def node_retro() -> None:
    node = "u9-retro"
    t = canon("CC(=O)CC(C)(C)O")
    opts = {"aa": (S["acetone"], S["acetone"]), "eb": (S["acetal"], S["butanone"]), "pp": (S["propanal"], S["propanal"])}
    ok = [k for k, (d, a) in opts.items() if t in {canon(x) for x in aldols(d, a) + aldols(a, d)}]
    ask(node, "u9-re-aldol", "4-Hydroxy-4-methylpentan-2-one came from an aldol. Work back to the partners.",
        [("aa", "Two propan-2-one", "Cut the bond between the C-OH carbon and the α-carbon. Both halves are propan-2-one."),
         ("eb", "Ethanal and butan-2-one", "No pairing gives this target, because butan-2-one's enolate on ethanal gives a secondary OH, and ethanal's enolate on butan-2-one gives an aldehyde with an ethyl and a methyl on the C-OH carbon. The target is a ketone with two methyls on the C-OH carbon."),
         ("pp", "Two propanal", "Two propanal give an aldehyde product, but the target is a ketone.")],
        {k: k for k in opts}, ok[0] if len(ok) == 1 else None, "aa",
        "The aldol made the bond from the α-carbon to the β-carbon. Disconnect that bond and you are back at the two partners.", prov("forward aldol run on each option", CH_COND),
        lead("CC(=O)CC(C)(C)O", "4-hydroxy-4-methylpentan-2-one", "the target"), level=0, concepts=SYN + ALDOL,
        tiles={"aa": oc.together(named(opts["aa"][0], "propan-2-one"), named(opts["aa"][1], "propan-2-one")),
               "eb": oc.together(named(opts["eb"][0], "ethanal"), named(opts["eb"][1], "butan-2-one")),
               "pp": oc.together(named(opts["pp"][0], "propanal"), named(opts["pp"][1], "propanal"))})

    t = canon("CC(=O)C=Cc1ccccc1")
    opts = {"ba": (S["acetone"], S["phcho"]), "aa": (S["acphen"], S["acetal"]), "bb": (S["butanone"], S["phcho"])}
    ok = [k for k, (d, a) in opts.items() if t in {canon(x) for y in aldols(d, a) for x in condense(y)}]
    ask(node, "u9-re-enone", "An aldol condensation made 4-phenylbut-3-en-2-one. Choose the starting materials.",
        [("ba", "Propan-2-one and benzaldehyde", "Cut the C=C. The C=O side came from propan-2-one and the other side from benzaldehyde."),
         ("aa", "Acetophenone and ethanal", "Acetophenone would put the phenyl on the C=O carbon, which makes a different enone."),
         ("bb", "Butan-2-one and benzaldehyde", "Butan-2-one would leave an extra carbon in the product.")],
        {k: k for k in opts}, ok[0] if len(ok) == 1 else None, "ba",
        "An enone's C=C marks the aldol bond, so cut there. The C=O side was the donor.", prov("forward aldol and E1cb run on each option", CH_COND),
        lead("CC(=O)C=Cc1ccccc1", "4-phenylbut-3-en-2-one", "the target"), concepts=SYN + ALDOL,
        tiles={"ba": oc.together(named(opts["ba"][0], "propan-2-one"), named(opts["ba"][1], "benzaldehyde")),
               "aa": oc.together(named(opts["aa"][0], "acetophenone"), named(opts["aa"][1], "ethanal")),
               "bb": oc.together(named(opts["bb"][0], "butan-2-one"), named(opts["bb"][1], "benzaldehyde"))})

    t = canon("CCOC(=O)CC(=O)c1ccccc1")
    opts = {"ba": (S["etoac"], S["etbz"]), "ab": (S["etbz"], S["etoac"]), "pp": (S["etprop"], S["etbz"])}
    ok = [k for k, (d, a) in opts.items() if alpha_sites(d, ester=True) and claisen_main(d, a) == t]
    ask(node, "u9-re-claisen", "Ethyl 3-oxo-3-phenylpropanoate came from a Claisen. Work back to the partners.",
        [("ba", "Ethyl acetate donor, ethyl benzoate acceptor", "Cut between the CH₂ and the ketone C=O, which shows the CH₂CO₂Et came from ethyl acetate."),
         ("ab", "Ethyl benzoate donor, ethyl acetate acceptor", "Ethyl benzoate has no α-H, so it cannot be the donor."),
         ("pp", "Ethyl propanoate and ethyl benzoate", "Ethyl propanoate would put a methyl between the two C=O.")],
        {k: k for k in opts}, ok[0] if len(ok) == 1 else None, "ba",
        "The Claisen formed the bond from the α-carbon to the ketone C=O. In a β-keto ester, that is the one to cut.", prov("forward Claisen run on each option", CH_COND),
        lead("CCOC(=O)CC(=O)c1ccccc1", "ethyl 3-oxo-3-phenylpropanoate", "the target"), concepts=SYN + ALDOL)

    t = canon("CCCC(C)=O")
    opts = {"et": S["etbr"], "pr": S["prBr"], "me": S["mei"]}
    ok = [k for k, h in opts.items() if malonic([h], ACAC_ESTER)[1] == t]
    pick(node, "u9-re-aa", "Pentan-2-one is the target of an acetoacetic ester route. Choose the halide.",
         [o("et", S["etbr"], "bromoethane", "Pentan-2-one is CH₃CO-CH₂-CH₂CH₃, so removing CH₃COCH₂ leaves an ethyl."),
          o("pr", S["prBr"], "1-bromopropane", "Propyl is one carbon too long and gives hexan-2-one."),
          o("me", S["mei"], "iodomethane", "Methyl is one carbon short and gives butan-2-one.")],
         [opts[k] for k in ok], "et", "Find the methyl ketone, then the R on its α-carbon. CH₃COCH₂ is always the acetoacetate's part, which means that R came from the halide.", prov("forward route run on each option", CH_ALPHA, DECARB_CONV),
         lead("CCCC(C)=O", "pentan-2-one", "the target"), concepts=SYN + ALK, convention=DECARB_CONV)

    t = canon("O=C(O)CCc1ccccc1")
    opts = {"bn": S["bnbr"], "ph": S["phbr"], "pe": "BrCCc1ccccc1"}
    ok = [k for k, h in opts.items() if halide_class(h) != "aryl" and malonic([h])[1] == t]
    pick(node, "u9-re-mal", "3-Phenylpropanoic acid is made by the malonic ester route. Pick the halide that goes in.",
         [o("bn", S["bnbr"], "(bromomethyl)benzene", "Remove CH₂CO₂H from the target and a benzyl group is left."),
          o("ph", S["phbr"], "bromobenzene", "An aryl halide does not do SN2, so the malonate cannot be alkylated with it."),
          o("pe", "BrCCc1ccccc1", "(2-bromoethyl)benzene", "(2-Bromoethyl)benzene adds one CH₂ too many and gives 4-phenylbutanoic acid.")],
         [opts[k] for k in ok], "bn", "Two carbons of the target acid, the CH₂CO₂H, come from the malonate every time. Everything else on it was the halide's R.", prov("forward route run on each option", CH_ALPHA, SN2_CONV),
         lead("O=C(O)CCc1ccccc1", "3-phenylpropanoic acid", "the target"), concepts=SYN + ALK, convention=SN2_CONV)

    t = canon("O=C1CCCC(CC)C1")
    opts = {"et": "[*]CC", "me": "[*]C", "pr": "[*]CCC"}
    ok = [k for k, nu in opts.items() if canon(conj_add(S["chxenone"], nu)) == t]
    ask(node, "u9-re-cuprate", "3-Ethylcyclohexan-1-one is to be made from an enone. Decide on the reagents.",
        [("et", "Cyclohex-2-en-1-one, then (CH₃CH₂)₂CuLi", "The ethyl sits β to the C=O, so a 1,4-addition put it there."),
         ("me", "Cyclohex-2-en-1-one, then (CH₃)₂CuLi", "A methyl cuprate gives 3-methylcyclohexanone."),
         ("pr", "Cyclohex-2-en-1-one, then (CH₃CH₂CH₂)₂CuLi", "A propyl cuprate gives 3-propylcyclohexanone.")],
        {k: k for k in opts}, ok[0] if len(ok) == 1 else None, "et",
        "A cuprate attacks an enone at the β-carbon. So a group β to a ketone hints that a conjugate addition put it there.", prov("Rule K run for each option", CH_CONJ, CONJ_CONV),
        lead("O=C1CCCC(CC)C1", "3-ethylcyclohexan-1-one", "the target"), concepts=SYN + CONJ, convention=CONJ_CONV)


# ---------------------------------------------------------------------------
# u9-stork (branch)
# ---------------------------------------------------------------------------

STORK_CONV = "a secondary amine gives an enamine; a primary amine gives an imine; the enamine carbon is the nucleophile"


def node_stork() -> None:
    node = "u9-stork"
    en = unique(enamine(S["chx"], S["pyrr"]), "enamine")
    pick(node, "u9-st-meet", "Cyclohexanone and pyrrolidine react with a trace of acid. Spot the enamine.",
         [o("e", en, "1-(cyclohex-1-en-1-yl)pyrrolidine", "The N replaces the O. The ring then loses an α-H to make the C=C next to N."),
          o("im", "C1CCC(=[N+]2CCCC2)CC1", "1-cyclohexylidenepyrrolidin-1-ium", "This is the iminium on the way. It loses an α-H to become the neutral enamine."),
          o("am", "C1CCC(N2CCCC2)CC1", "1-cyclohexylpyrrolidine", "1-Cyclohexylpyrrolidine is the reductive amination product, which needs a hydride.")],
         [en], "e", "A ketone and a secondary amine give an enamine. Once the amine has bonded, its N has no H left to lose, so an α-H goes instead.", prov("Rule N", CH_COND, STORK_CONV),
         pair(named(S["chx"], "cyclohexanone"), named(S["pyrr"], "pyrrolidine")), level=0, concepts=NADD + ALK, convention=STORK_CONV)

    by = byproduct([S["chx"], S["pyrr"]], [en], {"H2O": "O", "H2": "[HH]", "NH3": "N"})
    ask(node, "u9-st-water", "Enamine formation gives one byproduct. Pick it.",
        [("H2O", "Water", "The C=O oxygen leaves with the N-H and an α-H, which adds up to one water."),
         ("H2", "H₂", "No H₂ comes off, because enamine formation oxidizes nothing."),
         ("NH3", "Ammonia", "The pyrrolidine N stays in the enamine.")],
        {"H2O": "H2O", "H2": "H2", "NH3": "NH3"}, by, "H2O", "Enamine formation is a condensation, so the C=O oxygen leaves as water.", prov("atom balance", CH_COND),
        lead(en, "1-(cyclohex-1-en-1-yl)pyrrolidine", "the enamine"), concepts=NADD,
        tiles={"H2O": oc.small("water"), "H2": oc.small("h2"), "NH3": oc.small("ammonia")})

    _, got = stork(S["chx"], S["pyrr"], S["mei"])
    k = [g for g in got if g != canon(S["pyrr"])]
    pick(node, "u9-st-mei", "The pyrrolidine enamine of cyclohexanone gets CH₃I, then H₃O⁺. Predict the product.",
         [o("p", first(k), "2-methylcyclohexan-1-one", "The enamine's β-carbon attacks CH₃I. Hydrolysis then turns the iminium back into the ketone."),
          o("n", "C[N+]1(C2=CCCCC2)CCCC1", "1-(cyclohex-1-en-1-yl)-1-methylpyrrolidin-1-ium", "N-alkylation happens a little, but that salt is not the product after workup."),
          o("chx", S["chx"], "cyclohexanone", "The methyl went on before hydrolysis, so it stays.")],
         k, "p", "In the Stork route you alkylate the enamine and then hydrolyse it. The net result is an alkylated ketone, because hydrolysis turns the iminium back into C=O.", prov("Rule N then hydrolysis", CH_COND, STORK_CONV),
         lead(en, "1-(cyclohex-1-en-1-yl)pyrrolidine", "CH₃I, then H₃O⁺"), level=2, concepts=NADD + ALK, convention=STORK_CONV)

    _, got = stork(S["chx"], S["pyrr"], S["mvk"], michael_acceptor=True)
    k = [g for g in got if g != canon(S["pyrr"])]
    # 30 Nov 2026 (UNIT-9-PLAN u9-stork): u9-st-mvk moves to u9-michael. It is a Michael addition, and u9-stork now
    # sits in Section B, before conjugate addition is taught.
    pick("u9-michael", "u9-st-mvk", "Cyclohexanone's pyrrolidine enamine adds to but-3-en-2-one, then H₃O⁺. Say where it ends.",
         [o("p", first(k), "2-(3-oxobutyl)cyclohexan-1-one", "Enamines are soft nucleophiles, so they add 1,4 to the enone. Hydrolysis then returns the ring ketone."),
          o("12", "C=CC(C)(O)C1CCCCC1=O", "2-(2-hydroxybut-3-en-2-yl)cyclohexan-1-one", "This is the 1,2-adduct, but an enamine adds 1,4."),
          o("ring", "O=C1CCC2CCCCC2=C1", "4,4a,5,6,7,8-hexahydronaphthalen-2(3H)-one", "Ring closure needs base and heat afterwards, so this sequence stops at the diketone.", text="The fused bicyclic enone")],
         k, "p", "A Stork enamine is a soft carbon nucleophile, like a stabilized enolate, so it does Michael additions too.", prov("Rule N with Rule K, then hydrolysis", CH_COND, STORK_CONV),
         lead(en, "1-(cyclohex-1-en-1-yl)pyrrolidine", "but-3-en-2-one, then H₃O⁺"), concepts=NADD + CONJ, convention=STORK_CONV)

    nh = {"pyrr": h_on(S["pyrr"], match_one(S["pyrr"], "[NX3]")[0]), "mea": 2, "tea": 0}
    ok = [k for k, n in nh.items() if n == 1]
    pick(node, "u9-st-amine", "A ketone is to become an enamine. Choose the amine for the job.",
         [o("pyrr", S["pyrr"], "pyrrolidine", "A secondary amine has one N-H. After it bonds, the N has no H to lose, so an α-H leaves and makes the C=C of the enamine."),
          o("mea", "CN", "methanamine", "A primary amine still has an N-H after it bonds. Losing that H gives a C=N imine instead."),
          o("tea", "CCN(CC)CC", "N,N-diethylethanamine", "A tertiary amine has no N-H to start condensation.")],
         [S["pyrr"]] if ok == ["pyrr"] else None, "pyrr", "A primary amine has a second N-H to lose and a secondary amine does not. The primary amine gives an imine, the secondary one an enamine.",
         prov("N-H counted by RDKit", CH_COND, STORK_CONV), lead(S["chx"], "cyclohexanone", "+ an amine"), concepts=NADD, convention=STORK_CONV)

    n_c, n, c_nu = match_one(en, "[CX3](-[NX3])=[CX3]")
    kind = "beta" if c_nu not in (n_c, n) and mol(en).GetBondBetweenAtoms(c_nu, n) is None else None
    ask(node, "u9-st-site", "Point to the nucleophilic carbon of an enamine.",
        [("beta", "The C=C carbon not bonded to N", "The N lone pair pushes into the C=C, so the far carbon carries the electron density, like an enolate α-carbon."),
         ("alpha", "The C=C carbon bonded to N", "The carbon bonded to N becomes the iminium carbon, the electrophilic end."),
         ("n", "A pyrrolidine CH₂ next to N", "Those CH₂ groups are not part of the π system.")],
        {"beta": "beta", "alpha": None, "n": None}, kind, "beta",
        "An enamine is an enolate equivalent. The carbon two atoms from N is the one that attacks, because the N lone pair pushes electron density onto it.", prov("Rule N, the C=C carbon off N", CH_COND, STORK_CONV),
        lead(en, "1-(cyclohex-1-en-1-yl)pyrrolidine", "the enamine"), concepts=NADD + ALK, convention=STORK_CONV)

    # NEW 30 Nov 2026 (UNIT-9-PLAN u9-stork, promoted to the main line): the why item and the drawing. The plan's
    # why also says the iminium "will not react again"; that half waits on its OpenStax 23.11 check, so it is left out.
    _, got = stork(S["chx"], S["pyrr"], S["mei"])
    via_st = [g for g in got if g != canon(S["pyrr"])]
    via_lda = alkylated(S["chx"], "kinetic", S["mei"])
    stork_reagents = ("pyrrolidine", "H+", "CH3I", "H3O+")
    reason = "nobase" if via_st and canon(via_st[0]) == canon(via_lda) and not set(stork_reagents) & set(BASES) else None
    ask(node, "u9-st-why-mild", "Stork and LDA routes both methylate cyclohexanone at the α-carbon. Choose why use Stork.",
        [("nobase", "It needs no strong base at all", "An amine and a trace of acid make the enamine, a neutral carbon nucleophile. No strong base ever goes in."),
         ("faster", "The enamine reacts faster than an enolate", "Speed is not the point. What the route avoids is a strong base, which some molecules cannot survive."),
         ("ncarbon", "Its nitrogen does the attacking", "The N only pushes its lone pair into the C=C. The carbon two atoms from N makes the new bond.")],
        {"nobase": "nobase", "faster": None, "ncarbon": None}, reason, "nobase",
        "Both routes give 2-methylcyclohexan-1-one. The Stork route gets there with no strong base: the enamine is neutral, yet its carbon attacks like an enolate's, and water then gives back the C=O.",
        prov("Rule N then hydrolysis, against Rule H on the kinetic enolate: the same product, and no base on the Stork side", CH_COND, STORK_CONV),
        pair(named(S["chx"], "cyclohexanone"), named(S["mei"], "iodomethane")), level=2, concepts=NADD + ALK, convention=STORK_CONV)

    _, got = stork(S["chx"], S["pyrr"], S["bnbr"])
    bn = [g for g in got if g != canon(S["pyrr"])]
    draw(node, "u9-st-draw", "Cyclohexanone: 1. pyrrolidine, H⁺ 2. benzyl bromide 3. H₃O⁺. Draw the product.",
         "Draw the main organic product after step 3.",
         pair(named(S["chx"], "cyclohexanone"), named(S["bnbr"], "(bromomethyl)benzene")),
         first(bn), "2-benzylcyclohexan-1-one",
         "The enamine's carbon attacks the CH₂Br and Br⁻ leaves. Water then swaps the C=N⁺ back to C=O, so the benzyl sits on the α-carbon of the ketone.",
         "Put the new group on the carbon beside the C=O, then bring the C=O back.",
         "Enamine, then alkylation, then hydrolysis: the net change is one α-H swapped for a benzyl group.",
         prov("Rule N, then the enamine carbon on the C-Br carbon, then hydrolysis", CH_COND, STORK_CONV),
         [("en", "C1=C(N2CCCC2)CCCC1", "1-(cyclohex-1-en-1-yl)pyrrolidine", "That is the enamine from step 1. Steps 2 and 3 add the benzyl and bring back the C=O."),
          ("alc", "OC1(Cc2ccccc2)CCCCC1", "1-benzylcyclohexan-1-ol", "That adds the benzyl to the C=O carbon, as a Grignard would. The enamine's α-carbon is the one that bonds.")],
         NADD + ALK, level=3)


# ---------------------------------------------------------------------------
# u9-mannich (branch)
# ---------------------------------------------------------------------------

def node_mannich() -> None:
    node = "u9-mannich"
    p = mannich(S["acetone"], S["me2nh"])
    carbons = lambda smi: sum(1 for a in mol(smi).GetAtoms() if a.GetSymbol() == "C")
    if p and carbons(p) != carbons("C=C(C)N(C)C") + 1:
        fail("u9-ma-meet: the Mannich product should have one carbon more than the enamine")
    pick(node, "u9-ma-meet", "In acid, propan-2-one reacts with methanal and dimethylamine. Find the Mannich product.",
         [o("p", p, "4-(dimethylamino)butan-2-one", "Methanal and the amine make an iminium ion. The ketone's enol attacks its CH₂, adding CH₂N(CH₃)₂."),
          o("ald", "CC(=O)CCO", "4-hydroxybutan-2-one", "4-Hydroxybutan-2-one is the aldol with methanal. The amine turns methanal into a better electrophile first."),
          o("en", "C=C(C)N(C)C", "N,N-dimethylprop-1-en-2-amine", "This is the enamine of propan-2-one, which has no carbon from methanal. The Mannich product gains one CH₂.")],
         [p], "p", "In a Mannich reaction an enol adds to an iminium ion. The product is a β-amino ketone because the iminium carbon ends up between the α-carbon and the N.", prov("Rule N, Mannich", CH_COND),
         lead(S["acetone"], "propan-2-one", "CH₂O, (CH₃)₂NH, H⁺"), level=0, concepts=NADD + ALDOL)

    ion = iminium(S["me2nh"])
    pick(node, "u9-ma-ion", "Pick the electrophile that methanal and dimethylamine form.",
         [o("i", ion, "N-methyl-N-methylidenemethanaminium", "The amine adds to methanal, then water leaves to give CH₂=N⁺(CH₃)₂.", text="CH₂=N⁺(CH₃)₂, an iminium ion"),
          o("am", "CN(C)CO", "(dimethylamino)methanol", "That is the first adduct, which loses water to become the iminium.", text="(CH₃)₂NCH₂OH"),
          o("tma", "CN(C)C", "N,N-dimethylmethanamine", "Trimethylamine would need a hydride, but none is present.", text="(CH₃)₃N")],
         [ion], "i", "C=N⁺ is more electrophilic than C=O. In a Mannich, the enol attacks the iminium carbon.", prov("Rule N, iminium", CH_COND),
         pair(named("C=O", "methanal"), named(S["me2nh"], "N-methylmethanamine")), concepts=NADD)

    p2 = mannich(S["chx"], S["me2nh"])
    pick(node, "u9-ma-chx", "Cyclohexanone reacts with methanal and dimethylamine in acid. Say what the α-carbon gains.",
         [o("p", p2, "2-[(dimethylamino)methyl]cyclohexan-1-one", "The enol attacks the iminium ion, so the α-carbon gains a CH₂N(CH₃)₂."),
          o("n", "CN(C)C1CCCCC1", "N,N-dimethylcyclohexanamine", "That is reductive amination at the C=O, whereas the Mannich keeps the C=O."),
          o("ald", "O=C1CCCCC1CO", "2-(hydroxymethyl)cyclohexan-1-one", "This is the methanal aldol, but the amine is part of the product.")],
         [p2], "p", "The enol's nucleophilic carbon is the α-carbon, and the iminium brings CH₂N(CH₃)₂. Put together, the α-carbon gains that group.", prov("Rule N, Mannich", CH_COND),
         lead(S["chx"], "cyclohexanone", "CH₂O, (CH₃)₂NH, H⁺"), concepts=NADD)

    by = byproduct(["C=O", S["me2nh"], "[H+]"], [ion], {"H2O": "O", "H2": "[HH]", "MeOH": "CO"})
    ask(node, "u9-ma-water", "Methanal and dimethylamine form the iminium under acid. Pick what leaves.",
        [("H2O", "Water", "The methanal oxygen leaves as water once protonated."),
         ("H2", "H₂", "Giving off H₂ would be an oxidation, but nothing here gets oxidized."),
         ("MeOH", "Methanol", "The methanal carbon stays as the iminium CH₂.")],
        {"H2O": "H2O", "H2": "H2", "MeOH": "MeOH"}, by, "H2O", "Iminium formation is a condensation, so the methanal oxygen leaves as water.", prov("atom and charge balance", CH_COND),
        pair(named("C=O", "methanal"), named(S["me2nh"], "N-methylmethanamine")), concepts=NADD,
        tiles={"H2O": oc.small("water"), "H2": oc.small("h2"), "MeOH": oc.small("methanol")})

    pos = x_position(p, "[NX3]-[CH2]")
    ask(node, "u9-ma-beta", "A Mannich product carries one nitrogen. Point to the carbon it sits on.",
        [("beta", "On the β-carbon", "The new CH₂ sits on the α-carbon, with the N hanging off that CH₂. That makes it a β-amino ketone."),
         ("alpha", "On the α-carbon", "The α-carbon made the C-C bond, so the N is one carbon further on."),
         ("carbonyl", "On the carbonyl carbon", "The C=O survives, so its carbon gains no new bond.")],
        {"beta": "beta", "alpha": "alpha", "carbonyl": "carbonyl"}, pos, "beta",
        "The N sits on the new CH₂, one carbon past the α-carbon. That makes a Mannich base a β-amino carbonyl compound.", prov("bond count from the N carbon to the C=O carbon", CH_COND),
        lead(p, "4-(dimethylamino)butan-2-one", "the product"), concepts=NADD)

    ask(node, "u9-ma-elec", "Point to the atom the enol attacks in the Mannich reaction.",
        [("c", "The iminium CH₂ carbon", "C=N⁺ is more electrophilic than C=O, so the enol bonds to that carbon."),
         ("n", "The iminium nitrogen", "N⁺ has no empty orbital to accept a pair. Resonance spreads the charge onto carbon."),
         ("co", "Another ketone's C=O carbon", "That would be an aldol, which the more electrophilic iminium outcompetes.")],
        {"c": "c", "n": None, "co": None}, "c" if match_one(ion, "[CH2]=[N+]") else None, "c",
        "Of everything in the flask, the iminium carbon is the best electrophile, better than any C=O. So that is the carbon the enol attacks in a Mannich reaction.", prov("Rule N, the bond the edit adds", CH_COND),
        lead(ion, "N-methyl-N-methylidenemethanaminium", "the iminium"), concepts=NADD)


# ---------------------------------------------------------------------------
# u9-knoevenagel (branch)
# ---------------------------------------------------------------------------

def knoev(donor: str, aldehyde: str) -> str | None:
    a = central(donor) if hits(donor, BETA_KETO_CH) else match_one(donor, "[CH2](C#N)C=O")[0]
    return condensed(aldol(donor, a, aldehyde))


def node_knoevenagel() -> None:
    node = "u9-knoevenagel"
    p = knoev(MALONATE, S["phcho"])
    pick(node, "u9-kn-meet", "Heat diethyl malonate and benzaldehyde with piperidine. Pick the bond that joins them.",
         [o("p", p, "diethyl 2-benzylidenepropanedioate", "The doubly activated CH₂ adds to the aldehyde, then water leaves to form a C=C."),
          o("ald", "CCOC(=O)C(C(=O)OCC)C(O)c1ccccc1", "diethyl 2-[hydroxy(phenyl)methyl]propanedioate", "That is the addition product, which loses water on heating."),
          o("mi", "CCOC(=O)C(Cc1ccccc1)C(=O)OCC", "diethyl 2-benzylpropanedioate", "Diethyl 2-benzylpropanedioate has two extra H, but nothing here is a reducing agent.")],
         [p], "p", "A Knoevenagel is an aldol condensation with a stabilized donor, which is why a weak amine base is enough.", prov("Rule A then E1cb", CH_COND),
         pair(named(MALONATE, "diethyl propanedioate"), named(S["phcho"], "benzaldehyde")), level=0, concepts=ALDOL)

    p2 = knoev(S["acac"], S["phcho"])
    pick(node, "u9-kn-dione", "Pentane-2,4-dione and benzaldehyde condense with a weak amine base. Predict the product.",
         [o("p", p2, "3-benzylidenepentane-2,4-dione", "The central carbon joins the aldehyde carbon with a C=C."),
          o("end", "CC(=O)CC(=O)C=Cc1ccccc1", "6-phenylhex-5-ene-2,4-dione", f"An end CH₃ is pKa {pk('ketone_alpha_ch')}, but the central C-H, pKa {pk('beta_dicarbonyl_alpha_ch')}, is the one that reacts."),
          o("ald", "CC(=O)C(C(C)=O)C(O)c1ccccc1", "3-[hydroxy(phenyl)methyl]pentane-2,4-dione", "That still holds the OH, which the condensation removes.")],
         [p2], "p",
         "A weak base reaches only the most acidic carbon. That carbon becomes the enolate, so it is the one that condenses. "
         f"A weak amine base forms a protonated amine, pKa {pk('ammonium')}. The central C-H is pKa {pk('beta_dicarbonyl_alpha_ch')}, so {keq_line('ammonium', 'beta_dicarbonyl_alpha_ch')}, a useful amount. "
         f"An end CH₃ is pKa {pk('ketone_alpha_ch')}, so {keq_line('ammonium', 'ketone_alpha_ch')}, almost none.", prov("Rule A then E1cb", CH_COND),
         pair(named(S["acac"], "pentane-2,4-dione"), named(S["phcho"], "benzaldehyde")), concepts=ALDOL,
         brief=f"pKa: C-H between two C=O {pk('beta_dicarbonyl_alpha_ch')}, C-H next to one C=O {pk('ketone_alpha_ch')}, protonated amine {pk('ammonium')}.")

    cands = {"mal": MALONATE, "ac": S["acetone"], "et": S["etoac"]}
    best = [s for s in cands.values() if most_acidic(s) == "malonate_ch"]
    pick(node, "u9-kn-donor", "A Knoevenagel uses a weak amine base. Pick the donor that base can enolise.",
         [o("mal", MALONATE, "diethyl propanedioate", f"Its C-H, pKa {pk('malonate_ch')}, is only a little above the protonated amine at {pk('ammonium')}, so a weak base makes a little enolate at a time, and it is used up as it forms."),
          o("ac", S["acetone"], "propan-2-one", f"Its α-H is pKa {pk('ketone_alpha_ch')}. {keq_line('ammonium', 'ketone_alpha_ch')}, too weak an acid for a weak amine base to touch."),
          o("et", S["etoac"], "ethyl acetate", f"Its α-H is pKa {pk('ester_alpha_ch')}, even less acidic than a ketone's.")],
         best, "mal",
         "Knoevenagel donors sit between two withdrawing groups, because a weak amine base needs a C-H that is far more acidic than a plain ketone's. "
         f"A weak amine base forms a protonated amine, pKa {pk('ammonium')}. Malonate: {keq_line('ammonium', 'malonate_ch')}, a little enolate at a time, and it is used up as it forms. "
         f"Ketone: {keq_line('ammonium', 'ketone_alpha_ch')}. Ester: {keq_line('ammonium', 'ester_alpha_ch')}.", prov("most acidic site from pka.ts", CH_COND),
         lead(S["phcho"], "benzaldehyde", "the acceptor"), concepts=ALDOL + PKA,
         brief=f"pKa: malonate C-H {pk('malonate_ch')}, ketone α-H {pk('ketone_alpha_ch')}, ester α-H {pk('ester_alpha_ch')}, protonated amine {pk('ammonium')}.")

    by = byproduct([MALONATE, S["phcho"]], [p], {"H2O": "O", "EtOH": "CCO", "CO2": "O=C=O"})
    ask(node, "u9-kn-water", "Diethyl malonate and benzaldehyde do a Knoevenagel. Pick the byproduct.",
        [("H2O", "Water", "The aldehyde O leaves with the two H from the CH₂, as water."),
         ("EtOH", "Ethanol", "Both esters survive, since nothing substitutes at the ester."),
         ("CO2", "CO₂", "Decarboxylation cannot happen without hydrolysis first.")],
        {"H2O": "H2O", "EtOH": "EtOH", "CO2": "CO2"}, by, "H2O", "The aldehyde's O and the two H from the CH₂ leave together as water, so this is a condensation.", prov("atom balance", CH_COND),
        lead(p, "diethyl 2-benzylidenepropanedioate", "the product"), concepts=ALDOL,
        tiles={"H2O": oc.small("water"), "EtOH": oc.small("ethanol"), "CO2": oc.small("co2")})

    p3 = knoev("CCOC(=O)CC#N", S["phcho"])
    pick(node, "u9-kn-cyano", "Ethyl cyanoacetate and benzaldehyde condense with piperidine. Show the bond that forms.",
         [o("p", p3, "ethyl 2-cyano-3-phenylprop-2-enoate", "The CH₂ between C≡N and the ester is the donor. The new C=C joins it to the aldehyde carbon."),
          o("ald", "CCOC(=O)C(C#N)C(O)c1ccccc1", "ethyl 2-cyano-3-hydroxy-3-phenylpropanoate", "The OH is still there. Under these conditions water leaves and the C=C forms."),
          o("amide", "CCOC(=O)CC(N)=O", "ethyl 3-amino-3-oxopropanoate", "The nitrile is not hydrolysed under these conditions.")],
         [p3], "p", "A nitrile activates a CH₂ the way a C=O does. With C≡N on one side and the ester on the other, that CH₂ is acidic enough to be the donor.", prov("Rule A then E1cb", CH_COND),
         pair(named("CCOC(=O)CC#N", "ethyl cyanoacetate"), named(S["phcho"], "benzaldehyde")), concepts=ALDOL)

    p4 = knoev(MALONATE, S["propanal"])
    pick(node, "u9-kn-propanal", "Diethyl malonate and propanal condense with piperidine. Work out the product.",
         [o("p", p4, "diethyl 2-propylidenepropanedioate", "The malonate carbon and the aldehyde carbon end up joined by a C=C."),
          o("self", "CCC=C(C)C=O", "2-methylpent-2-enal", f"2-Methylpent-2-enal is propanal with itself. The malonate, pKa {pk('malonate_ch')}, is far more acidic than propanal's α-H at {pk('ketone_alpha_ch')}, so it is the donor."),
          o("ald", "CCOC(=O)C(C(=O)OCC)C(O)CC", "diethyl 2-(1-hydroxypropyl)propanedioate", "The OH from the addition step is still there, but the condensation goes on to lose water.")],
         [p4], "p",
         "Aliphatic aldehydes work as acceptors too. The malonate is so much more acidic that propanal never gets to be the donor. "
         f"Piperidine forms a protonated amine, pKa {pk('ammonium')}. "
         f"The malonate C-H is pKa {pk('malonate_ch')}, so {keq_line('ammonium', 'malonate_ch')}. Propanal's α-H is pKa {pk('ketone_alpha_ch')}, so {keq_line('ammonium', 'ketone_alpha_ch')}.", prov("Rule A then E1cb", CH_COND),
         pair(named(MALONATE, "diethyl propanedioate"), named(S["propanal"], "propanal")), concepts=ALDOL,
         brief=f"pKa: malonate CH₂ {pk('malonate_ch')}, aldehyde α-H {pk('ketone_alpha_ch')}, protonated amine {pk('ammonium')}.")


# ---------------------------------------------------------------------------
# u9-reformatsky (branch)
# ---------------------------------------------------------------------------

def node_reformatsky() -> None:
    node = "u9-reformatsky"
    p = reformatsky(S["brac"], S["acetone"])
    pick(node, "u9-rf-meet", "Follow ethyl bromoacetate through zinc, then propan-2-one, then H₃O⁺ to the product.",
         [o("p", p, "ethyl 3-hydroxy-3-methylbutanoate", "Zinc inserts into C-Br to make a zinc enolate. Its carbon adds to the ketone C=O."),
          o("cl", "CCOC(=O)CC(C)=O", "ethyl 3-oxobutanoate", "That is a Claisen product. The zinc enolate adds to the ketone and leaves the other ester alone."),
          o("alk", "CCOC(=O)CC(C)C", "ethyl 3-methylbutanoate", "It has no OH, but the ketone C=O has to become C-OH.")],
         [p], "p", "A zinc ester enolate adds to the ketone or aldehyde. The C=O it attacks becomes a C-OH.", prov("Rule N, Reformatsky", CH_COND),
         pair(named(S["brac"], "ethyl bromoacetate"), named(S["acetone"], "propan-2-one")), level=0, concepts=ALDOL)

    p2 = reformatsky(S["brac"], S["phcho"])
    pick(node, "u9-rf-phcho", "Ethyl bromoacetate gets zinc, then benzaldehyde, then H₃O⁺. Find where the OH ends up.",
         [o("p", p2, "ethyl 3-hydroxy-3-phenylpropanoate", "The CH₂ that held Br bonds to the aldehyde carbon, which becomes CH(OH)."),
          o("cin", "CCOC(=O)C=Cc1ccccc1", "ethyl 3-phenylprop-2-enoate", "Water has left here, but a Reformatsky stops at the β-hydroxy ester."),
          o("bz", "OCc1ccccc1", "phenylmethanol", "Phenylmethanol needs a hydride, but zinc gives a carbon nucleophile.")],
         [p2], "p", "The attacked C=O carbon ends up bonded to the ester's α-carbon, which puts the new OH on the β-carbon. The product is a β-hydroxy ester.", prov("Rule N, Reformatsky", CH_COND),
         pair(named(S["brac"], "ethyl bromoacetate"), named(S["phcho"], "benzaldehyde")), concepts=ALDOL)

    pos = x_position(p, "[OX2H1][CX4]")
    ask(node, "u9-rf-beta", "A Reformatsky product has one OH. Decide which carbon carries it.",
        [("beta", "On the β-carbon", "The former C-Br carbon is α, and the former C=O carbon, now C-OH, is next to it, which makes it β."),
         ("alpha", "On the α-carbon", "The α-carbon is the one that held the Br. It now bonds to the new carbon."),
         ("gamma", "On the γ-carbon", "Only one carbon separates the C-OH from the ester carbonyl.")],
        {"beta": "beta", "alpha": "alpha", "gamma": "gamma"}, pos, "beta",
        "Reformatsky products are β-hydroxy esters, like an ester aldol, since the C-OH carbon is the one bonded to the ester's α-carbon.", prov("bond count from the OH carbon to the C=O carbon", CH_COND),
        lead(p, "ethyl 3-hydroxy-3-methylbutanoate", "the product"), concepts=ALDOL)

    p3 = reformatsky("CCOC(=O)C(C)Br", S["chx"])
    pick(node, "u9-rf-chx", "Ethyl 2-bromopropanoate, zinc, then cyclohexanone, then H₃O⁺. Pick the product.",
         [o("p", p3, "ethyl 2-(1-hydroxycyclohexyl)propanoate", "The CH that held Br bonds to the ring C=O carbon, which becomes a tertiary C-OH."),
          o("lin", "CCOC(=O)CCC1(O)CCCCC1", "ethyl 3-(1-hydroxycyclohexyl)propanoate", "That bond starts from the CH₃, which never held the Br."),
          o("chx", "OC1CCCCC1", "cyclohexanol", "Cyclohexanol needs a hydride, but the zinc reagent delivers carbon.")],
         [p3], "p", "Zinc goes into the C-Br bond and turns that carbon into the nucleophile. The carbon that held Br is the one that bonds.", prov("Rule N, Reformatsky", CH_COND),
         pair(named("CCOC(=O)C(C)Br", "ethyl 2-bromopropanoate"), named(S["chx"], "cyclohexanone")), concepts=ALDOL)

    p4 = condensed(p2)
    pick(node, "u9-rf-dehyd", "Find where the C=C forms as ethyl 3-hydroxy-3-phenylpropanoate loses water.",
         [o("p", p4, "ethyl 3-phenylprop-2-enoate", "The OH and an α-H leave, putting the C=C in conjugation with both the ring and the ester."),
          o("beta", "CCOC(=O)CC=Cc1ccccc1", "ethyl 4-phenylbut-3-enoate", "Ethyl 4-phenylbut-3-enoate has one more carbon, but dehydration does not change the chain."),
          o("acid", "OC(=O)C=Cc1ccccc1", "3-phenylprop-2-enoic acid", "The ester is not hydrolysed in a dehydration.")],
         [p4], "p", "The OH and an α-H leave from neighbouring carbons. A β-hydroxy ester dehydrates that way to the α,β-unsaturated ester.", prov("E1cb", CH_COND),
         lead(p2, "ethyl 3-hydroxy-3-phenylpropanoate", "dehydration"), concepts=ALDOL)

    t = canon("CCOC(=O)C(C)C(C)(C)O")
    opts = {"a2": "CCOC(=O)C(C)Br", "a1": S["brac"], "b3": "CCOC(=O)CCBr"}
    ok = [k for k, b in opts.items() if canon(reformatsky(b, S["acetone"])) == t]
    pick(node, "u9-rf-retro", "Propan-2-one must give ethyl 3-hydroxy-2,3-dimethylbutanoate. Choose the bromo ester.",
         [o("a2", opts["a2"], "ethyl 2-bromopropanoate", "The target's α-carbon carries a methyl, so the C-Br carbon must carry one too."),
          o("a1", opts["a1"], "ethyl bromoacetate", "That gives ethyl 3-hydroxy-3-methylbutanoate, with no methyl on the α-carbon."),
          o("b3", opts["b3"], "ethyl 3-bromopropanoate", "Its Br is on the β-carbon. The new bond would land one carbon too far from the ester.")],
         [opts[k] for k in ok], "a2", "The carbon beside the C-OH is the one that held the Br. Start there when you work back.", prov("forward Reformatsky run on each option", CH_COND),
         lead(t, "ethyl 3-hydroxy-2,3-dimethylbutanoate", "the target"), concepts=ALDOL + SYN)


# ---------------------------------------------------------------------------
# u9-directed (branch)
# ---------------------------------------------------------------------------

def node_directed() -> None:
    node = "u9-directed"
    p = aldol_one(S["butanone"], S["acetal"], "kinetic")
    pick(node, "u9-di-meet", "Butan-2-one gets LDA at −78 °C, then ethanal, then H₂O. Find the α-carbon that bonds.",
         [o("p", p, "5-hydroxyhexan-3-one", "LDA makes the kinetic enolate on the CH₃ side. That carbon then adds to ethanal."),
          o("t", "CC(=O)C(C)C(C)O", "4-hydroxy-3-methylpentan-2-one", "That comes from the more substituted enolate, which cold LDA does not make."),
          o("self", "CC(O)CC=O", "3-hydroxybutanal", "Ethanal never makes its own enolate, because it goes in after the ketone is fully enolised.")],
         [p], "p", "Make one enolate fully, then add the acceptor. The acceptor never meets base, so it cannot turn into a donor.", prov("Rule A at the kinetic site", CH_COND, KINETIC_CONV),
         lead(S["butanone"], "butan-2-one", "LDA, −78 °C, then CH₃CHO"), level=0, concepts=ALDOL + KVT, convention=KINETIC_CONV)

    t = aldol_one(S["butanone"], S["acetal"], "thermo")
    pick(node, "u9-di-thermo", "Suppose butan-2-one's more substituted enolate added to ethanal. Pick that aldol product.",
         [o("t", t, "4-hydroxy-3-methylpentan-2-one", "The CH₂ side carbon, carrying a CH₃, bonds to ethanal, which puts a branch next to the C=O."),
          o("k", "CCC(=O)CC(C)O", "5-hydroxyhexan-3-one", "That is the kinetic, methyl-side product."),
          o("cond", "CC=C(C)C(C)=O", "3-methylpent-3-en-2-one", "Water has left here, but an addition keeps the OH.")],
         [t], "t", "The new C-C bond starts from the enolate's carbon. Whichever carbon that is sets the product's skeleton.", prov("Rule A at the more substituted site", CH_COND, KINETIC_CONV),
         lead(S["butanone"], "butan-2-one", "the internal enolate"), concepts=ALDOL + KVT, convention=KINETIC_CONV)

    site = most_acidic(S["butanone"])
    ask(node, "u9-di-why", "Explain why the aldehyde goes in only after LDA has acted.",
        [("full", "LDA turns all the ketone into enolate first", f"Diisopropylamine, pKa {pk('amine_nh')}, is a far weaker acid than the α-H at {pk(site)}, so it cannot reprotonate the enolate. With no free ketone or free aldehyde enolate, only one aldol can happen."),
         ("cold", "Cold stops the aldehyde from reacting", "Cold slows things but does not stop the aldehyde from enolising if base were still present."),
         ("lda", "LDA reacts with the aldehyde C=O", "LDA is too hindered to add to a C=O. It only removes protons.")],
        {"full": "full" if deprotonates_fully("LDA", site) else None, "cold": None, "lda": None}, "full", "full",
        "Form the enolate fully and irreversibly first, so that one partner can give only one product. "
        f"LDA forms diisopropylamine, pKa {pk('amine_nh')}. The ketone α-H is pKa {pk(site)}, so {keq_line('amine_nh', site)}: every ketone becomes enolate and none comes back.", prov("Rule P on the course pKa table", CH_COND, KINETIC_CONV),
        lead(S["butanone"], "butan-2-one", "LDA, −78 °C"), concepts=ALDOL + PKA, convention=KINETIC_CONV,
        brief=f"pKa: ketone α-H {pk(site)}, diisopropylamine {pk('amine_nh')}.")

    p2 = aldol_one(S["chx"], S["propanal"], "kinetic")
    pick(node, "u9-di-chx", "Cyclohexanone gets LDA, then propanal, then H₂O. Decide which carbonyl is the donor.",
         [o("p", p2, "2-(1-hydroxypropyl)cyclohexan-1-one", "The ring enolate adds to propanal, whose carbon becomes CH(OH)CH₂CH₃."),
          o("self", "CCC(O)C(C)C=O", "3-hydroxy-2-methylpentanal", "Propanal's own enolate never forms, since no base is left by the time it goes in."),
          o("ring", "O=C1CCCCC1C1(O)CCCCC1", "2-(1-hydroxycyclohexyl)cyclohexan-1-one", "No free cyclohexanone is left to be attacked.")],
         [p2], "p", "The enolate is made first and the aldehyde goes in second. By then no base is left over, so the aldehyde never enolises.", prov("Rule A", CH_COND, KINETIC_CONV),
         pair(named(S["chx"], "cyclohexanone"), named(S["propanal"], "propanal")), concepts=ALDOL, convention=KINETIC_CONV)

    p3 = aldol_one(S["mechx"], S["phcho"], "kinetic")
    pick(node, "u9-di-mechx", "2-Methylcyclohexanone, LDA at −78 °C, then benzaldehyde, then H₂O. Find the product.",
         [o("p", p3, "2-[hydroxy(phenyl)methyl]-6-methylcyclohexan-1-one", "The kinetic enolate is on the CH₂ side, so the new bond is at C6, away from the methyl.", text="New CH(OH)Ph on the CH₂ side"),
          o("t", "CC1(C(O)c2ccccc2)CCCCC1=O", "2-[hydroxy(phenyl)methyl]-2-methylcyclohexan-1-one", "The carbon with the methyl is the thermodynamic side, which cold LDA does not choose.", text="New CH(OH)Ph on the methyl carbon"),
          o("cond", "CC1CCCC(=Cc2ccccc2)C1=O", "2-benzylidene-6-methylcyclohexan-1-one", "That has lost water, but in the cold the addition product stays.")],
         [p3], "p", "The aldol bond lands where the enolate is, since the enolate carbon is the nucleophile. The kinetic enolate forms on the less substituted side.", prov("Rule A at the kinetic site", CH_COND, KINETIC_CONV),
         lead(S["mechx"], "2-methylcyclohexan-1-one", "LDA, −78 °C, then PhCHO"), level=2, concepts=ALDOL + KVT, convention=KINETIC_CONV)

    p4 = aldol_one(S["acphen"], S["acetone"], "kinetic")
    pick(node, "u9-di-ketone", "Follow acetophenone through LDA, then propan-2-one, then H₂O to the product.",
         [o("p", p4, "3-hydroxy-3-methyl-1-phenylbutan-1-one", "The acetophenone enolate adds to propan-2-one's C=O, which becomes a tertiary C-OH."),
          o("self", "CC(=O)CC(C)(C)O", "4-hydroxy-4-methylpentan-2-one", "A self-aldol would need propan-2-one's enolate, but only acetophenone lost a proton."),
          o("rev", "CC(O)(CC(C)=O)c1ccccc1", "4-hydroxy-4-phenylpentan-2-one", "Here the partners have swapped roles, with propan-2-one as the donor.")],
         [p4], "p", "The enolate is already made and has nothing else to attack. Even a ketone acceptor works in a directed aldol.", prov("Rule A on the preformed enolate", CH_COND),
         pair(named(S["acphen"], "1-phenylethan-1-one"), named(S["acetone"], "propan-2-one")), level=2, concepts=ALDOL)  # L2 retag, UNIT-9-PLAN


# ---------------------------------------------------------------------------
# The five section quizzes (UNIT-9-PLAN "Checkpoints and test-outs", built 30 Nov 2026)
# ---------------------------------------------------------------------------
# Unit 1's shape, as Units 3, 4, 6 and 7 build it: a quiz is a map node with
# role "quiz" whose own pool plays as one in-a-row run (beats/practice/pools.ts).
# Every item is L2 or L3, carries no hint (a brief holds only the pKa values an
# explanation uses), mixes its section's ideas with no idea more than three
# items in a row, carries the plan's spaced items, and asks nothing a lesson
# before it has not taught. Side quests are never assumed. Drafts, like every
# entry here. Where the plan's item could not be built as written, the
# substitute is named in a comment beside it and in the build report.

QA, QB, QC, QD, QE = "u9-quiz-a", "u9-quiz-b", "u9-quiz-c", "u9-quiz-d", "u9-quiz-e"
QUIZ_STAGES = {
    QA: ["u9-tautomer", "u9-pka", "u9-enolate-res", "u9-kvt-enolate"],
    QB: ["u9-halo-acid", "u9-halo-base", "u9-alkylation", "u9-stork", "u9-malonic", "u9-acetoacetic"],
    QC: ["u9-aldol", "u9-aldol-cond", "u9-crossed", "u9-directed", "u9-intra"],
    QD: ["u9-claisen", "u9-dieckmann", "u9-crossed-claisen", "u9-feasible"],
    QE: ["u9-michael", "u9-cuprate", "u9-robinson", "u9-retro"],
}
HVZ_CONV = "Br2 with a little PBr3 brominates a carboxylic acid on its alpha carbon, through the acid bromide's enol (Unit 8, u8-hvz)"
ALD_ACCEPT_CONV = "in a crossed reaction an aldehyde C=O is the acceptor ahead of an ester C=O"
TRAP_CONV = "the enolate a 1,4-addition leaves sits on the old alpha carbon, and an alkyl halide added before water traps it there"
HALO_ORDER_CONV = HALO_CONV + "; a carboxylate has no ketone or aldehyde alpha carbon, so no aldol follows"


def inchi_of(smi: str) -> str:
    out = Chem.MolToInchi(mol(smi))
    if not out.startswith("InChI=1S/"):
        fail(f"no standard InChI for {smi}")
    return out


def draw(node: str, id: str, prompt: str, brief: str, visual: dict, answer: str, answer_name: str,
         why: str, look_at: str, explanation: str, provenance: str,
         misses: list[tuple[str, str, str, str]], concepts: tuple[str, ...], level: int = 3, charged: bool = False) -> None:
    """
    One "Draw it" entry, as scripts/u7_pools.py writes it. `answer` is the SMILES
    the model derived, graded on the standard InChI RDKit writes here, stereo
    off. misses: (id, SMILES, name, coach line), each a structure a student is
    likely to draw instead; every name is read back by OPSIN like any other.
    Neutral answers by default. `charged` (5 Dec 2026, scripts/u9_dec04.py,
    owner default Q11) lets a charged answer through only when every named
    miss has its own standard InChI (the grader keeps /q and the H layer), at
    least one miss is the neutral species, and src/game/test/u9Pools.test.ts
    pins each miss wrong through beats/draw/grade.ts.
    """
    if id in IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("u9-"):
        fail(f"{id}: ids start u9-")
    IDS.add(id)
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"])
    lint_copy(f"{id} brief", brief, CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        lint_copy(f"{id} {where}", text, CAPS["why"])
    smi = canon(answer)
    if any(a.GetFormalCharge() for a in mol(smi).GetAtoms()):
        if not charged:
            fail(f"{id}: a drawn answer must carry no charge")
        elif not any(not any(a.GetFormalCharge() for a in mol(canon(m)).GetAtoms()) for _, m, _, _ in misses):
            fail(f"{id}: a charged answer needs a neutral named miss, so the charge check is pinned")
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


def neg_idx(smi: str) -> frozenset[int]:
    """The atom indices that carry the minus charge across RDKit's resonance forms."""
    out: set[int] = set()
    for form in Chem.ResonanceMolSupplier(mol(smi)):
        for a in form.GetAtoms():
            if a.GetFormalCharge() < 0:
                out.add(a.GetIdx())
    return frozenset(out)


def halide_kind(halide: str) -> str:
    """halide_class, plus the vinyl case its SMARTS cannot reach."""
    if hits(halide, "[CX3]=[CX3][Cl,Br,I]"):
        return "vinyl"
    return halide_class(halide)


def intra_from(smi: str, a: int) -> dict[int, set[str]]:
    """intra_aldols, but only for the one alpha carbon a."""
    out: dict[int, set[str]] = {}
    for a_, c1, _ in alpha_sites(smi):
        if a_ != a:
            continue
        for c2, o2 in co_sites(smi):
            if c2 == c1 or mol(smi).GetBondBetweenAtoms(a, c2) is not None:
                continue
            rw = Chem.RWMol(mol(smi))
            rw.AddBond(a, c2, SINGLE)
            rw.GetBondBetweenAtoms(c2, o2).SetBondType(SINGLE)
            p = flat(one(rw))
            size = ring_size_new(smi, p)
            if size is None or rdMolDescriptors.CalcNumBridgeheadAtoms(mol(p)) > 0:
                continue
            out.setdefault(size, set()).add(p)
    return out


def ring_enones(dione: str) -> set[str]:
    """Every 5- or 6-ring intramolecular aldol condensation product of one dione."""
    out: set[str] = set()
    for size, prods in intra_aldols(dione).items():
        if size in (5, 6):
            for p in prods:
                out |= {canon(x) for x in condense(p)}
    return out


def all_aldols(a: str, b: str) -> frozenset[str]:
    """Every aldol addition product of two partners mixed with base: each donor on each acceptor."""
    got: set[str] = set()
    for d in (a, b):
        for acc in (a, b):
            got |= {canon(x) for x in aldols(d, acc)}
    return frozenset(got)


def quiz_a() -> None:
    """Section A: u9-tautomer, u9-pka, u9-enolate-res, u9-kvt-enolate."""
    q = QA

    # u9-qa-site (L2): the most acidic H in a keto ester, argued from the conjugate base, no numbers.
    s = "CCOC(=O)CC(=O)CC"
    sites = sites_of(s)
    mid = central(s)
    ket = [i for i, v in sites.items() if v == "ketone_alpha_ch"][0]
    och2 = match_one(s, "[CH3][CH2][OX2]")[1]
    ask(q, "u9-qa-site", "Ethyl 3-oxopentanoate meets one base. Point to the H it takes first.",
        [("mid", "An H on the CH₂ between the two C=O", "Take that H and both C=O groups share the charge left behind, so this anion is the most stable one."),
         ("ket", "An H on the CH₂ of the ethyl ketone side", "Its anion is shared with one C=O only. One C=O spreads the charge less than two."),
         ("och2", "An H on the O-CH₂ of the ester", "That carbon is not next to any C=O, so nothing spreads the charge of its anion.")],
        {"mid": sites[mid], "ket": sites[ket], "och2": sites[och2]}, most_acidic(s), "mid",
        "Judge an acid by its conjugate base. The anion from the CH₂ between the ketone and the ester spreads its charge onto both C=O oxygens, which no other anion here can do.",
        prov("protons classified by SMARTS onto the course pKa sites, the lowest taken", CH_ALPHA),
        lead(s, "ethyl 3-oxopentanoate", "a keto ester"), level=2, concepts=PKA + ENOL)

    # u9-qa-kvt (L2, F16 sub-form 2): the conditions from the enolate they give.
    s = "CCC1CCCCC1=O"
    k, t = enolate(s, "kinetic"), enolate(s, "thermo")
    ask(q, "u9-qa-kvt", "This enolate of 2-ethylcyclohexan-1-one is the one you want. Pick the conditions.",
        [("naoet", "NaOEt in ethanol, warm", "Ethoxide moves protons back and forth, so the enolates swap until the more substituted C=C builds up."),
         ("lda", "LDA in THF at −78 °C", "Cold LDA takes the H on the CH₂ side and keeps it there. That gives the other enolate, on the side away from the ethyl."),
         ("either", "Either set, the result is the same", "The two conditions give different enolates here, because the two α-carbons are not alike.")],
        {"naoet": t, "lda": k, "either": t if k == t else "x"}, t, "naoet",
        "The C=C in the drawing sits on the carbon that carries the ethyl, so it is the more substituted, thermodynamic enolate. That one needs conditions that can swap enolates back and forth: an alkoxide, warm.",
        prov("Rule E at each alpha carbon, kinetic and thermodynamic", CH_ALPHA, KINETIC_CONV),
        lead(t, "2-ethylcyclohex-1-en-1-olate", "the enolate wanted"), level=2, concepts=KVT + ENOL, convention=KINETIC_CONV)

    # u9-qa-base (L2): the weakest base that fully forms a named enolate. pKa values shown, subtraction worked.
    s = "O=C1CCCC(=O)C1"
    site = most_acidic(s)
    bases = ("NaHCO3", "NaOEt", "LDA")
    full = [b for b in bases if deprotonates_fully(b, site)]
    weakest = min(full, key=conj_pka) if full else None
    ask(q, "u9-qa-base", "Pick the weakest base here that turns cyclohexane-1,3-dione fully into its enolate.",
        [("NaOEt", "NaOEt", f"Ethanol, pKa {pk('alcohol')}, is the weaker acid next to the C-H at {pk(site)}: {keq_line('alcohol', site)}."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid, pKa {pk('carbonic_acid')}, is the stronger acid: {keq_line('carbonic_acid', site)}, so the proton stays on carbon."),
         ("LDA", "LDA", f"LDA also works, {keq_line('amine_nh', site)}, but it is far stronger than this C-H needs.")],
        {b: b for b in bases}, weakest, "NaOEt",
        "A base takes a proton fully when its conjugate acid has the higher pKa. "
        f"The C-H between the two C=O is pKa {pk(site)}. Ethanol is {pk('alcohol')}, so {keq_line('alcohol', site)}. "
        f"Carbonic acid is {pk('carbonic_acid')}, so {keq_line('carbonic_acid', site)}, too small.",
        prov("Rule P on the course pKa table", CH_ALPHA), lead(s, "cyclohexane-1,3-dione", "cyclohexane-1,3-dione"),
        level=2, concepts=PKA + ENOL,
        brief=f"pKa: C-H between two C=O {pk(site)}, carbonic acid {pk('carbonic_acid')}, ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}.")

    # u9-qa-space-u1-kvt (L2, spaced from Unit 1): the same word, a new molecule. The plan set it on
    # 2-methylcyclohexanone, which u9-kvt-thermo asks the same way, so it moves to 2-methylcyclopentanone.
    s = "CC1CCCC1=O"
    k, t = enolate(s, "kinetic"), enolate(s, "thermo")
    pick(q, "u9-qa-space-u1-kvt", "In Unit 1, thermodynamic meant the more stable diene product. Pick this ketone's.",
         [o("t", t, "2-methylcyclopent-1-en-1-olate", "Its C=C carries the methyl, so it is the more substituted, more stable enolate. Same word as Unit 1: the stable one."),
          o("k", k, "5-methylcyclopent-1-en-1-olate", "This one forms fastest, on the CH₂ side. That makes it the kinetic enolate, the fast one, like Unit 1's 1,2 product."),
          o("alk", "CC1CCCC1[O-]", "2-methylcyclopentan-1-olate", "This is an alkoxide. It needs a hydride added to the C=O, and no enolate is made that way.")],
         [t], "t",
         "Same words, new molecule. Kinetic is still the one that forms fastest, and thermodynamic is still the most stable. For an enolate, the most stable is the one with the more substituted C=C.",
         prov("Rule E at the more substituted alpha carbon", CH_ALPHA, KINETIC_CONV),
         lead(s, "2-methylcyclopentan-1-one", "its two enolates"), level=2, concepts=KVT + ENOL, convention=KINETIC_CONV)

    # u9-qa-res (L2): which atoms share the charge in a cross-conjugated enolate.
    e = "C=C([O-])C=C(C)C"
    shared = neg_idx(e)
    ch2, o_, ch, cme2 = 0, 2, 3, 4
    ask(q, "u9-qa-res", "Base takes an H off the CH₃ of 4-methylpent-3-en-2-one. Pick where the charge goes.",
        [("oc", "The O and the CH₂ carbon", "Two forms carry the charge, one on O and one on the CH₂ carbon. The C=C on the far side is conjugated with the C=O, not with that CH₂."),
         ("oc4", "The O, the CH₂ and the C(CH₃)₂ carbon", "Putting minus on the C(CH₃)₂ carbon would need the C=C to push toward an atom that is already full. No form does that."),
         ("oc3", "The O, the CH₂ and the CH carbon", "The CH carbon is next to the carbonyl carbon, not across from the CH₂. No form puts the charge there.")],
        {"oc": frozenset({o_, ch2}), "oc4": frozenset({o_, ch2, cme2}), "oc3": frozenset({o_, ch2, ch})}, shared, "oc",
        "Follow the arrows from the CH₂ that lost its H. The charge can sit there or on O, as in any enolate. The other C=C hangs off the carbonyl carbon, so the charge never reaches it.",
        prov("resonance forms enumerated by RDKit ResonanceMolSupplier", CH_ALPHA),
        lead(e, "4-methylpenta-1,3-dien-2-olate", "the enolate"), level=2, concepts=ENOL + RES)

    # u9-qa-space-u7-enamine (L2, spaced from Unit 7). The plan's item labels an enamine "kinetic", which waits on
    # the Unit 7 plan's open question with no proposal. The substitute spaces Unit 7's enamine formation instead.
    s, am = "O=C1CCCC1", "C1COCCN1"
    en = unique(enamine(s, am), "morpholine enamine")
    pick(q, "u9-qa-space-u7-enamine", "Cyclopentanone and morpholine react with acid, water removed. Pick the product.",
         [o("e", en, "4-(cyclopent-1-en-1-yl)morpholine", "Morpholine is a secondary amine. After it bonds, its N has no H left, so an α-H leaves and the C=C forms beside N."),
          o("ol", "OC1(N2CCOCC2)CCCC1", "1-(morpholin-4-yl)cyclopentan-1-ol", "This is the addition step only. Acid and water removal carry on until water is lost."),
          o("am", "C1CCC(N2CCOCC2)C1", "4-cyclopentylmorpholine", "This has two more H. It needs a hydride, as in a reductive amination.")],
         [en], "e",
         "Unit 7's rule: a ketone and a secondary amine give an enamine. It is the nitrogen version of an enol, and it reacts at the same carbon an enolate does.",
         prov("Rule N, the enamine edit", "ch. 19, section 19.8", STORK_CONV),
         pair(named(s, "cyclopentanone"), named(am, "morpholine")), level=2, concepts=NADD + ENOL, convention=STORK_CONV)

    # u9-qa-enolate (L2): the plan's u9-qa-draw falls back to "pick the drawn structure", as the plan says it must
    # while the drawing tool's grading of charges is an open question.
    s = "CC(=O)C(C)C"
    k, t = enolate(s, "kinetic"), enolate(s, "thermo")
    pick(q, "u9-qa-enolate", "3-Methylbutan-2-one meets LDA at −78 °C. Pick the enolate that forms.",
         [o("k", k, "3-methylbut-1-en-2-olate", "The CH₃ side has three H and nothing in the way, so cold, bulky LDA takes one there."),
          o("t", t, "3-methylbut-2-en-2-olate", "That is the more substituted enolate. It needs warm, reversible conditions, and LDA at −78 °C gives none."),
          o("alk", "CC([O-])C(C)C", "3-methylbutan-2-olate", "That alkoxide needs a hydride. LDA only takes a proton.")],
         [k], "k",
         "LDA is bulky and the cold stops any swapping back. It takes the easiest H to reach, on the CH₃ side, and that kinetic enolate is what stays.",
         prov("Rule E at the alpha carbon with more H", CH_ALPHA, KINETIC_CONV),
         lead(s, "3-methylbutan-2-one", "LDA, −78 °C"), level=2, concepts=KVT + ENOL, convention=KINETIC_CONV)


def quiz_b() -> None:
    """Section B: u9-halo-acid, u9-halo-base, u9-alkylation, u9-stork, u9-malonic, u9-acetoacetic."""
    q = QB

    # u9-qb-acid-base-x (L2): one ketone, acid against base.
    s = "CCCC(C)=O"
    acid_p = halo_acid(s, "Br")
    base_p = trihalo(s, "Br")
    pick(q, "u9-qb-acid-base-x", "Pentan-2-one takes one Br₂ in acetic acid. Pick the product.",
         [o("acid", acid_p, "3-bromopentan-2-one", "In acid the more substituted enol forms, and one Br makes the next enol harder to form. So it stops at one, on C3."),
          o("base", base_p, "1,1,1-tribromopentan-2-one", "That is the base result. In base each Br makes the next H easier to take, so the CH₃ goes all the way."),
          o("end", "CCCC(=O)CBr", "1-bromopentan-2-one", "That puts the Br on the CH₃. In acid the Br goes to the more substituted α-carbon.")],
         [acid_p], "acid",
         "Acid and base part ways after the first Br. In acid, the Br slows the next enol, so one Br goes on, at the more substituted α-carbon. In base, the Br speeds the next deprotonation, so it runs on.",
         prov("Rule H, acid halogenation at the more substituted alpha carbon", CH_ALPHA, HALO_CONV),
         lead(s, "pentan-2-one", "Br₂, acetic acid"), level=2, concepts=ENOL, convention=HALO_CONV)

    # u9-qb-space-pka (L2, spaced from Section A): NaOEt for malonate, LDA for a ketone.
    ms, ks = most_acidic(MALONATE), most_acidic(S["chx"])
    why = "gap" if deprotonates_fully("NaOEt", ms) and not deprotonates_fully("NaOEt", ks) and deprotonates_fully("LDA", ks) else None
    ask(q, "u9-qb-space-pka", "NaOEt alkylates diethyl malonate, but cyclohexanone needs LDA. Choose why.",
        [("gap", "Ethanol's pKa lies between the two C-H", f"Ethanol, {pk('alcohol')}, sits above the malonate C-H at {pk(ms)} and below the ketone C-H at {pk(ks)}."),
         ("weak", "NaOEt cannot take any C-H", f"It takes the malonate C-H fully: {keq_line('alcohol', ms)}."),
         ("ester", "LDA attacks esters, so malonate needs NaOEt", "The reason is the pKa gap, not a side reaction. LDA would deprotonate malonate fully too.")],
        {"gap": "gap", "weak": "weak", "ester": "ester"}, why, "gap",
        "Compare each C-H with ethanol, the acid that ethoxide forms. "
        f"Malonate: {keq_line('alcohol', ms)}, so ethoxide takes it fully. "
        f"Cyclohexanone: {keq_line('alcohol', ks)}, so only a trace forms. LDA's diisopropylamine fixes that: {keq_line('amine_nh', ks)}.",
        prov("Rule P on the course pKa table", CH_ALPHA), pair(named(MALONATE, "diethyl propanedioate"), named(S["chx"], "cyclohexanone")),
        level=2, concepts=PKA + ALK,
        brief=f"pKa: malonate C-H {pk(ms)}, ketone α-H {pk(ks)}, ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}.")

    # u9-qb-halide (L2): which halide alkylates, with tertiary and vinyl as distractors.
    cands = {"pr": "CCCI", "tbu": "CC(C)(C)I", "vin": "C=CBr"}
    ok = [s_ for s_ in cands.values() if halide_kind(s_) in ("methyl", "primary")]
    pick(q, "u9-qb-halide", "The enolate of cyclopentanone needs an alkyl group. Choose the halide that works.",
         [o("pr", "CCCI", "1-iodopropane", "Its C-I carbon is primary, open to attack from the back side, so the SN2 runs cleanly."),
          o("tbu", "CC(C)(C)I", "2-iodo-2-methylpropane", "Its C-I carbon is tertiary. The enolate cannot reach its back side and takes an H instead, giving an alkene."),
          o("vin", "C=CBr", "bromoethene", "Its C-Br carbon is part of a C=C. An sp² C-X carbon does not do SN2.")],
         ok, "pr",
         "Enolate alkylation is an SN2, so it needs a methyl or primary halide. Tertiary halides eliminate, and a halide on a C=C carbon does not react.",
         prov("halide carbon class read by RDKit", CH_ALPHA, SN2_CONV),
         lead("O=C1CCCC1", "cyclopentanone", "LDA, then R-X"), level=2, concepts=ALK, convention=SN2_CONV)

    # u9-qb-mal-retro (L2, F16 sub-form 3): the halide from the target acid.
    target = canon("CC(C)CCC(=O)O")
    opts = {"ib": "CC(C)CBr", "ip": "CC(C)Br", "ia": "CC(C)CCBr"}
    ok = [s_ for s_ in opts.values() if halide_kind(s_) in ("methyl", "primary") and malonic([s_])[1] == target]
    pick(q, "u9-qb-mal-retro", "A malonic ester route made 4-methylpentanoic acid. Pick the halide it used.",
         [o("ib", "CC(C)CBr", "1-bromo-2-methylpropane", "Take CH₂CO₂H off the target and an isobutyl group is left. Its C-Br carbon is primary."),
          o("ip", "CC(C)Br", "2-bromopropane", "That gives 3-methylbutanoic acid, one carbon short, and its C-Br carbon is secondary."),
          o("ia", "CC(C)CCBr", "1-bromo-3-methylbutane", "That gives 5-methylhexanoic acid, one carbon too long.")],
         ok, "ib",
         "The malonate always supplies the CH₂CO₂H. Remove those two carbons from the target and the rest is the halide's R group.",
         prov("forward route run on each option", CH_ALPHA, DECARB_CONV),
         lead("CC(C)CCC(=O)O", "4-methylpentanoic acid", "the target"), level=2, concepts=ALK + SYN, convention=DECARB_CONV)

    # u9-qb-space-u8-hvz (L2, spaced from Unit 8): HVZ, the same alpha carbon reached through an acid bromide's enol.
    s = "CCCC(=O)O"
    a = match_one(s, "[CX4;!H0][CX3](=[OX1])[OX2H1]")[0]
    p = add_x(s, a, "Br")
    pick(q, "u9-qb-space-u8-hvz", "Butanoic acid takes Br₂ and a little PBr₃, then H₂O. Pick the product.",
         [o("p", p, "2-bromobutanoic acid", "PBr₃ makes the acid bromide, which enolises. Its enol attacks Br₂ at the α-carbon, and water returns the acid."),
          o("beta", "CC(Br)CC(=O)O", "3-bromobutanoic acid", "That Br is on the β-carbon. The enol reacts at the carbon next to the C=O."),
          o("acyl", "CCCC(=O)Br", "butanoyl bromide", "That is the first intermediate. Br₂ then brominates it, and water turns it back into an acid.")],
         [p], "p",
         "Same α-carbon, new carbonyl. Unit 8's HVZ goes through an enol just like the ketone halogenations here, so the Br lands next to the C=O.",
         prov("one alpha C-H of the acid becomes C-Br", "ch. 22, section 22.4", HVZ_CONV),
         lead(s, "butanoic acid", "Br₂, PBr₃, then H₂O"), level=2, concepts=ENOL, convention=HVZ_CONV)

    # u9-qb-stork-or-lda (L2): the milder of two routes to one 2-alkyl ketone.
    allyl = "C=CCBr"
    _, got = stork(S["chx"], S["pyrr"], allyl)
    via_st = [g for g in got if g != canon(S["pyrr"])]
    via_lda = alkylated(S["chx"], "kinetic", allyl)
    same = bool(via_st) and canon(via_st[0]) == canon(via_lda)
    mild = "stork" if same else None
    ask(q, "u9-qb-stork-or-lda", "Pick the route to 2-(prop-2-en-1-yl)cyclohexan-1-one that uses no strong base.",
        [("stork", "Pyrrolidine, H⁺, then allyl bromide, then H₃O⁺", "The enamine is a neutral carbon nucleophile, so no base ever takes a C-H."),
         ("lda", "LDA, then allyl bromide", "LDA is the strongest base in this unit. It works, but the question asks for the route without one."),
         ("naoh", "NaOH and allyl bromide, warm", "Hydroxide is a strong base too, and it leaves most of the ketone unenolised.")],
        {"stork": "stork", "lda": "lda", "naoh": "naoh"}, mild, "stork",
        "The Stork route makes the ketone's carbon nucleophilic with a neutral amine instead of a base. The enamine attacks the halide, and water then gives back the C=O, now with the new group beside it.",
        prov("Rule N then hydrolysis, against Rule H on the kinetic enolate: the same product", CH_COND, STORK_CONV),
        lead(via_lda, "2-(prop-2-en-1-yl)cyclohexan-1-one", "the target"), level=2, concepts=NADD + ALK, convention=STORK_CONV)

    # u9-qb-synth (L3 FB). The plan asks for a typed route; there is no typed synthesis beat, so the student draws the
    # end of the acetoacetic route instead, with workup and heat as their own steps.
    h = "BrCC1CCCCC1"
    alk, fin = malonic([h], ACAC_ESTER)
    acid = largest(hydrolyse(alk))
    draw(q, "u9-qb-synth", "Ethyl acetoacetate: 1. NaOEt 2. (bromomethyl)cyclohexane 3. H₃O⁺ 4. heat. Draw it.",
         "Draw the main organic product after step 4.",
         pair(named(ACAC_ESTER, "ethyl 3-oxobutanoate"), named(h, "(bromomethyl)cyclohexane")),
         fin, "4-cyclohexylbutan-2-one",
         "The CH₂ between the two C=O takes the cyclohexylmethyl. Acid hydrolyses the ester, and heat drives off CO₂, which leaves a methyl ketone.",
         "Find the CH₃C=O the route always keeps, then the new group on the next carbon.",
         "The acetoacetic route turns R-X into CH₃COCH₂R. Here R is the cyclohexylmethyl group, so the product is 4-cyclohexylbutan-2-one.",
         prov("Rule H on the central carbon, then Rule M", CH_ALPHA, DECARB_CONV),
         [("ester", alk, "ethyl 2-(cyclohexylmethyl)-3-oxobutanoate", "That is the product after step 2. Steps 3 and 4 still hydrolyse the ester and drive off CO₂."),
          ("acid", acid, "2-(cyclohexylmethyl)-3-oxobutanoic acid", "That is after step 3. Heat in step 4 takes the CO₂H off as CO₂."),
          ("mal", "OC(=O)CCC1CCCCC1", "3-cyclohexylpropanoic acid", "That is the malonic ester ending. Acetoacetate keeps its CH₃C=O, so the product is a ketone.")],
         ALK + SYN)

    # u9-qb-draw (L3 FB): the malonic product after two alkylations.
    alk2, two = malonic([S["bnbr"], S["mei"]])
    _, once = malonic([S["bnbr"]])
    draw(q, "u9-qb-draw", "Diethyl malonate: NaOEt, benzyl bromide, NaOEt, CH₃I, then H₃O⁺ and heat. Draw it.",
         "Draw the final acid.",
         lead(MALONATE, "diethyl propanedioate", "two alkylations, then H₃O⁺, heat"),
         two, "2-methyl-3-phenylpropanoic acid",
         "The central carbon takes a benzyl, then a methyl. Hydrolysis and loss of one CO₂ leave CH(CH₃)(CH₂Ph) on a single CO₂H.",
         "Count what sits on the central carbon before the heat: two new groups and one CO₂H left after.",
         "Each NaOEt and halide pair adds one group to the central carbon, which starts with two H. The ending then leaves one CO₂H on that carbon.",
         prov("Rule H twice on the central carbon, then Rule M", CH_ALPHA, DECARB_CONV),
         [("once", once, "3-phenylpropanoic acid", "That is one alkylation. The second NaOEt and CH₃I put a methyl on the same carbon."),
          ("diacid", "CC(Cc1ccccc1)(C(=O)O)C(=O)O", "2-benzyl-2-methylpropanedioic acid", "That is before the heat. One of the two CO₂H leaves as CO₂.")],
         ALK)


def quiz_c() -> None:
    """Section C: u9-aldol, u9-aldol-cond, u9-crossed, u9-directed, u9-intra. Knoevenagel is not assumed."""
    q = QC

    # u9-qc-crossed (L2): which pair gives the cleanest crossed aldol.
    pairs_ = {"bz": (S["phcho"], "O=C1CCCC1"), "pp": (S["propanal"], S["isobut"]), "eb": (S["acetal"], S["butanone"])}
    counts = {k: len(all_aldols(*v)) for k, v in pairs_.items()}
    ranked = sorted(counts.values())
    fewest = min(counts, key=counts.get) if ranked[0] < ranked[1] else None
    ask(q, "u9-qc-crossed", "Choose the pair best suited to a clean crossed aldol with NaOH.",
        [("bz", "Benzaldehyde and cyclopentanone", "Benzaldehyde has no α-H, so only cyclopentanone can be the donor. That cuts the possible products to two."),
         ("pp", "Propanal and 2-methylpropanal", "Both have an α-H and both are aldehydes, so each can be donor and acceptor. Four products are possible."),
         ("eb", "Ethanal and butan-2-one", "Both can enolise, and butan-2-one on two sides. That allows six products.")],
        {"bz": "bz", "pp": "pp", "eb": "eb"}, fewest, "bz",
        "Count the donors and the acceptors. A partner with no α-H can only accept, so it removes the self reactions on its side and the mix stays small.",
        prov("every donor and acceptor aldol enumerated by Rule A", CH_COND, CROSS_CONV),
        lead(S["phcho"], "benzaldehyde", "picking a partner"), level=2, concepts=ALDOL, convention=CROSS_CONV,
        tiles={"bz": oc.together(named(pairs_["bz"][0], "benzaldehyde"), named(pairs_["bz"][1], "cyclopentanone")),
               "pp": oc.together(named(pairs_["pp"][0], "propanal"), named(pairs_["pp"][1], "2-methylpropanal")),
               "eb": oc.together(named(pairs_["eb"][0], "ethanal"), named(pairs_["eb"][1], "butan-2-one"))})

    # u9-qc-space-kvt (L2, spaced from Section A). The plan set it on butan-2-one and ethanal, which u9-di-meet
    # now asks the same way in this section, so it moves to pentan-2-one.
    s = "CCCC(C)=O"
    k = aldol_one(s, S["acetal"], "kinetic")
    t = aldol_one(s, S["acetal"], "thermo")
    pick(q, "u9-qc-space-kvt", "Pentan-2-one gets LDA at −78 °C, then ethanal, then H₂O. Pick the product.",
         [o("k", k, "2-hydroxyheptan-4-one", "Cold LDA makes the kinetic enolate on the CH₃ side. That carbon adds to ethanal."),
          o("t", t, "3-(1-hydroxyethyl)pentan-2-one", "That bond starts from the CH₂ side, the more substituted enolate, which cold LDA does not make."),
          o("self", "CC(O)CC=O", "3-hydroxybutanal", "Ethanal only goes in once the ketone is all enolate, so it never meets base and never acts as a donor.")],
         [k], "k",
         "Section A decides it. LDA at −78 °C takes an H from the CH₃, the side with more H, and the aldol bond forms where that enolate carbon is.",
         prov("Rule A at the kinetic site", CH_COND, KINETIC_CONV),
         lead(s, "pentan-2-one", "LDA, −78 °C, then CH₃CHO"), level=2, concepts=ALDOL + KVT, convention=KINETIC_CONV)

    # u9-qc-ring (L2): which alpha carbon closes the ring.
    s = "CC(=O)CCCC(=O)c1ccccc1"
    me = match_one(s, "[CH3][CX3]=[OX1]")[0]
    c3 = match_one(s, "[CH3][CX3](=[OX1])[CH2]")[3]
    c5 = match_one(s, "[CH2][CX3](=[OX1])c")[0]
    sizes = {k_: {sz for sz in intra_from(s, a).keys()} for k_, a in {"me": me, "c3": c3, "c5": c5}.items()}
    good = [k_ for k_, v in sizes.items() if v & {5, 6}]
    ask(q, "u9-qc-ring", "1-Phenylhexane-1,5-dione closes a ring in base. Pick the α-carbon that attacks.",
        [("me", "The CH₃ beside the C=O", "Its carbon reaches the phenyl ketone's C=O and closes a ring of six atoms."),
         ("c3", "The CH₂ beside the CH₃ ketone's C=O", "From there the other C=O is only three bonds away, which would close a strained four-membered ring."),
         ("c5", "The CH₂ beside the phenyl ketone's C=O", "That carbon reaches the other C=O through a four-membered ring too, which does not compete.")],
        {k_: k_ for k_ in sizes}, good[0] if len(good) == 1 else None, "me",
        "Count the ring each α-carbon would make with the other C=O. Only the CH₃ gives a six-membered ring, so it attacks, and the product loses water to 3-phenylcyclohex-2-en-1-one.",
        prov("every intramolecular aldol from each alpha carbon, ring size by RDKit", CH_COND, RING_CONV),
        lead(s, "1-phenylhexane-1,5-dione", "NaOH, heat"), level=2, concepts=ALDOL, convention=RING_CONV)

    # u9-qc-mech (L2). The plan's u9-qc-mech-order is a sort of the condensation steps; a step order is authored, not
    # derived, so the item asks for the species the E1cb step starts from, which Rule A and E1cb derive.
    s = "CCCCC=O"
    ald = aldol_one(s, s)
    oh, cb, ca, c, o_ = hits(ald, BETA_OH)[0][:5]
    en = enol_at(ald, ca, c, o_, -1)
    pick(q, "u9-qc-mech", "Pentanal's aldol product dehydrates in NaOH. Pick the species that loses OH⁻.",
         [o("en", en, "3-hydroxy-2-propylhept-1-en-1-olate", "Base takes the α-H first. The enolate's electrons then push out the OH⁻ next door. That is E1cb."),
          o("ald", ald, "3-hydroxy-2-propylheptanal", "Neutral, the OH is too poor a leaving group to go. The α-H must leave first."),
          o("enal", condensed(ald), "2-propylhept-2-enal", "That is the product after OH⁻ has left, not the species that loses it.")],
         [en], "en",
         "In base, the OH cannot leave on its own. The α-H goes first to make an enolate, and that anion then pushes out OH⁻. Anion first, then the leaving group: E1cb.",
         prov("Rule A, then the enolate at the carbon between the C=O and the C-OH", CH_COND),
         lead(ald, "3-hydroxy-2-propylheptanal", "NaOH, heat"), level=2, concepts=ALDOL + ENOL)

    # u9-qc-directed (L2 FB): the LDA order with two enolisable ketones.
    cp = "O=C1CCCC1"
    tgt = canon(unique(aldols(cp, S["acetone"]), "cyclopentanone on propanone"))
    routes = {"cp": frozenset({canon(aldol_one(cp, S["acetone"], "kinetic"))}),
              "ac": frozenset({canon(aldol_one(S["acetone"], cp, "kinetic"))}),
              "naoh": all_aldols(cp, S["acetone"])}
    ask(q, "u9-qc-directed", "Join cyclopentanone's α-carbon to propan-2-one's C=O. Pick the order.",
        [("cp", "1. LDA, cyclopentanone 2. propan-2-one 3. H₂O", "Cyclopentanone becomes all enolate first, so it can only be the donor. Propan-2-one goes in as the only C=O."),
         ("ac", "1. LDA, propan-2-one 2. cyclopentanone 3. H₂O", "That makes propan-2-one the donor, so its CH₃ bonds to the ring C=O instead."),
         ("naoh", "Both ketones with NaOH at once", "Both ketones can enolise and both can accept, so four aldols compete.")],
        routes, frozenset({tgt}), "cp",
        "Make the donor's enolate fully first, then add the acceptor. Whichever ketone meets LDA first is the donor, so the order of addition decides the product.",
        prov("Rule A on each route; only one route gives the one product", CH_COND, KINETIC_CONV),
        pair(named(cp, "cyclopentanone"), named(S["acetone"], "propan-2-one")), level=2, concepts=ALDOL, convention=KINETIC_CONV)

    # u9-qc-space-halo (L2, spaced from Section B): base and excess Br2 before an aldol step.
    s = "CC(=O)C1CCCC1"
    got = [g for g in haloform(s, "Br") if g != canon("BrC(Br)Br")]
    carb = largest(got)
    ok_aldol = bool(alpha_sites(carb))
    pick(q, "u9-qc-space-halo", "1-Cyclopentylethan-1-one gets excess Br₂ and NaOH, then benzaldehyde. Pick the result.",
         [o("c", carb, "cyclopentanecarboxylate", "Base brominates the CH₃ three times and cuts it off as CHBr₃. The carboxylate left has no ketone α-carbon for an aldol."),
          o("ald", "O=C(C=Cc1ccccc1)C1CCCC1", "1-cyclopentyl-3-phenylprop-2-en-1-one", "That is the aldol product you get if benzaldehyde goes in first. Here Br₂ and NaOH came first."),
          o("tri", "O=C(C1CCCC1)C(Br)(Br)Br", "2,2,2-tribromo-1-cyclopentylethan-1-one", "Hydroxide does not stop here. It attacks the C=O and cuts off the CBr₃.")],
         [carb] if not ok_aldol else None, "c",
         "Order matters. Excess Br₂ in base runs away on a methyl ketone and cleaves it, which destroys the CH₃ the aldol needed. Do the aldol first if you want both steps.",
         prov("Rule H in base, the haloform cut, then no alpha carbon left for Rule A", CH_ALPHA, HALO_ORDER_CONV),
         lead(s, "1-cyclopentylethan-1-one", "excess Br₂, NaOH, then PhCHO"), level=2, concepts=ENOL + ALDOL + SYN,
         convention=HALO_ORDER_CONV)

    # u9-qc-reverse (L2, F16 sub-form 3): the dione that gave a cyclic enone.
    tgt = canon("CC1=CC(=O)CC(C)(C)C1")
    opts = {"k": "CC(=O)CC(C)(C)CC(C)=O", "h": S["hep26"], "w": "CC(=O)C(C)(C)CCC(C)=O"}
    gave = [s_ for s_ in opts.values() if tgt in ring_enones(s_)]
    pick(q, "u9-qc-reverse", "Base and heat closed one dione into 3,5,5-trimethylcyclohex-2-en-1-one. Pick it.",
         [o("k", opts["k"], "4,4-dimethylheptane-2,6-dione", "One CH₃ attacks the other C=O and closes six atoms. The CMe₂ sits between the two C=O, where the target has it."),
          o("h", opts["h"], "heptane-2,6-dione", "This closes the same ring but has no CMe₂, so it gives 3-methylcyclohex-2-en-1-one."),
          o("w", opts["w"], "3,3-dimethylheptane-2,6-dione", "Its CMe₂ sits beside a C=O, so the ring it closes carries the two methyls next to the ketone, not at C5.")],
         gave, "k",
         "Work back by finding the new C=C. Its far carbon was a C=O, and its near carbon was the CH₃ that attacked. Open that bond and the dione appears.",
         prov("every 5- and 6-ring intramolecular aldol condensation run on each option", CH_COND, RING_CONV),
         lead(tgt, "3,5,5-trimethylcyclohex-2-en-1-one", "the ring product"), level=2, concepts=ALDOL + SYN, convention=RING_CONV)

    # u9-qc-draw (L3 FB): a crossed aldol condensation product.
    cp = "O=C1CCCC1"
    p = condensed(aldol_one(cp, S["phcho"]))
    a = aldol_one(cp, S["phcho"])
    draw(q, "u9-qc-draw", "Cyclopentanone and one benzaldehyde are heated with NaOH. Draw the product.",
         "Draw the main organic product. E or Z is not graded.",
         pair(named(cp, "cyclopentanone"), named(S["phcho"], "benzaldehyde")),
         p, "2-benzylidenecyclopentan-1-one",
         "Cyclopentanone's enolate adds to benzaldehyde, which has no α-H. Heat then removes water, and the new C=C runs from the ring to the CH of benzaldehyde.",
         "Find the ring carbon next to the C=O. That is where the C=C to the CHPh starts.",
         "Benzaldehyde can only accept, so cyclopentanone gives the enolate. The aldol adds, and heat takes it on to the conjugated enone.",
         prov("Rule A then E1cb", CH_COND, CROSS_CONV),
         [("ald", a, "2-[hydroxy(phenyl)methyl]cyclopentan-1-one", "That is the addition product. Heat with NaOH removes water to make the C=C."),
          ("bis", "O=C1C(=Cc2ccccc2)CCC1=Cc1ccccc1", "2,5-dibenzylidenecyclopentan-1-one", "That needs two benzaldehydes. Only one was used."),
          ("self", "O=C1CCCC1=C1CCCC1", "2-cyclopentylidenecyclopentan-1-one", "That is cyclopentanone with itself. Benzaldehyde is the better acceptor here.")],
         ALDOL)


def quiz_d() -> None:
    """Section D: u9-claisen, u9-dieckmann, u9-crossed-claisen, u9-feasible. Reformatsky is not assumed."""
    q = QD

    # u9-qd-last (L2). The plan's u9-qd-mech-order is a sort of the Claisen steps; a step order is authored, not
    # derived, so the item asks for the H the driving step takes, which the product's pKa sites derive.
    s = "CCCCC(=O)OCC"
    prod = claisen_main(s, s)
    best = most_acidic(prod)
    ask(q, "u9-qd-last", "Ethyl pentanoate's Claisen ends with one more deprotonation. Pick the H ethoxide takes.",
        [("mid", "An H between the product's two C=O", f"That C-H is pKa {pk('beta_dicarbonyl_alpha_ch')}, below ethanol's {pk('alcohol')}: {keq_line('alcohol', 'beta_dicarbonyl_alpha_ch')}."),
         ("ket", "An H on the CH₂ beside the new ketone only", f"That C-H is pKa {pk('ketone_alpha_ch')}, above ethanol's {pk('alcohol')}: {keq_line('alcohol', 'ketone_alpha_ch')}."),
         ("ester", "An α-H of another ethyl pentanoate", f"That is how the reaction starts. At pKa {pk('ester_alpha_ch')} it is the hardest H here to take: {keq_line('alcohol', 'ester_alpha_ch')}.")],
        {"mid": "beta_dicarbonyl_alpha_ch", "ket": "ketone_alpha_ch", "ester": "ester_alpha_ch"}, best, "mid",
        "The last step takes the H between the two C=O of the product. "
        f"Ethanol is {pk('alcohol')} and that C-H is {pk('beta_dicarbonyl_alpha_ch')}, so {keq_line('alcohol', 'beta_dicarbonyl_alpha_ch')}. "
        "That one-way step pulls the uphill steps before it along.",
        prov("Rule C, then the product's protons classified onto the course pKa sites", CH_COND, CLAISEN_CONV),
        lead(prod, "ethyl 3-oxo-2-propylheptanoate", "the Claisen product"), level=2, concepts=ALDOL + PKA, convention=CLAISEN_CONV,
        brief=f"pKa: C-H between two C=O {pk('beta_dicarbonyl_alpha_ch')}, ketone α-H {pk('ketone_alpha_ch')}, ester α-H {pk('ester_alpha_ch')}, ethanol {pk('alcohol')}.")

    # u9-qd-feasible (L2): does a self-Claisen go.
    s = "CCOC(=O)C(C)C"
    p = claisen_main(s, s)
    verdict = "noh" if can_enolise(s) and not claisen_driven(p) else ("yes" if claisen_driven(p) else "noalpha")
    ask(q, "u9-qd-feasible", "Ethyl 2-methylpropanoate gets NaOEt, then H₃O⁺. Decide if its self-Claisen goes.",
        [("noh", "No: its product keeps no H between the C=O", "Its one α-H goes into the new C-C bond, so ethoxide finds nothing to take at the end and nothing pulls the reaction."),
         ("yes", "Yes: it has an α-H, so it goes", "One α-H starts the reaction, but the last, driving step needs a second one."),
         ("noalpha", "No: it has no α-H at all", "Its CH carbon beside the C=O still holds one H.")],
        {"noh": "noh", "yes": "yes", "noalpha": "noalpha"}, verdict, "noh",
        "A self-Claisen with an alkoxide needs two α-H on the donor carbon: one to make the enolate, and one left in the product for the step that pulls it forward.",
        prov("Rule C run on the ester, then the product's C-H between the carbonyls checked", CH_COND, CLAISEN_CONV),
        lead(s, "ethyl 2-methylpropanoate", "NaOEt, then H₃O⁺"), level=2, concepts=ALDOL + ENOL, convention=CLAISEN_CONV)

    # u9-qd-space-aldol (L2, spaced from Section C): an aldehyde and an ester; which C=O accepts.
    is_ald = bool(hits(S["phcho"], "[CX3H1]=[OX1]")) and not alpha_sites(S["phcho"])
    ask(q, "u9-qd-space-aldol", "Ethyl acetate's enolate forms beside benzaldehyde with NaOEt. Pick the C=O it attacks.",
        [("ald", "Benzaldehyde's C=O", "An aldehyde C=O has only one carbon group on it and no OR to share its electrons, so it is the better target."),
         ("ester", "Another ethyl acetate's C=O", "The ester's OR donates into its C=O, which makes it a weaker target than the aldehyde."),
         ("none", "Neither, since enolates add only to ketones", "Enolates add to aldehydes readily. That is the aldol of Section C.")],
        {"ald": True, "ester": False, "none": None}, is_ald, "ald",
        "Section C's rule carries over. The aldehyde with no α-H can only accept, and an aldehyde C=O is a better acceptor than an ester's, so the ester enolate adds to benzaldehyde.",
        prov("alpha H and aldehyde C-H read by SMARTS", CH_COND, ALD_ACCEPT_CONV),
        pair(named(S["etoac"], "ethyl acetate"), named(S["phcho"], "benzaldehyde")), level=2, concepts=ALDOL, convention=ALD_ACCEPT_CONV)

    # u9-qd-crossed (L2): the donor in a ketone plus ester mix.
    cp = "O=C1CCCC1"
    donor = min((cp, S["etoac"]), key=pka_of)
    acceptor = S["etoac"] if donor == cp else cp
    p = claisen_main(donor, S["etoac"], ester=False) if donor == cp else None
    pick(q, "u9-qd-crossed", "Cyclopentanone and ethyl acetate react with NaOEt, then H₃O⁺. Pick the main product.",
         [o("p", "CC(=O)C1CCCC1=O", "2-acetylcyclopentan-1-one", "The ketone's α-H is the more acidic, so its enolate attacks the ester's C=O and ethoxide leaves."),
          o("self", ACAC_ESTER, "ethyl 3-oxobutanoate", "That is ethyl acetate with itself. Its α-H is the less acidic one, so its enolate is the minor one."),
          o("ald", "CCOC(=O)CC1(O)CCCC1", "ethyl 2-(1-hydroxycyclopentyl)acetate", "That needs the ester enolate adding to the ketone. The ketone enolate forms far more readily.")],
         [p] if p else None, "p",
         "In a ketone and ester mix, the partner with the more acidic α-H is the donor. "
         f"Ketone α-H is {pk('ketone_alpha_ch')} and ester α-H is {pk('ester_alpha_ch')}. "
         f"An ester enolate meeting the ketone swaps its charge over: {keq_line('ester_alpha_ch', 'ketone_alpha_ch')}.",
         prov("pKa sites from pka.ts pick the donor, then Rule C", CH_COND, DONOR_CONV),
         pair(named(cp, "cyclopentanone"), named(S["etoac"], "ethyl acetate")), level=2, concepts=ALDOL + PKA, convention=DONOR_CONV,
         brief=f"pKa: ketone α-H {pk('ketone_alpha_ch')}, ester α-H {pk('ester_alpha_ch')}, ethanol {pk('alcohol')}.")

    # u9-qd-base (L2): the base for a methyl ester.
    s = "COC(=O)Cc1ccccc1"
    alcohol = [f for f in hydrolyse(s) if f != largest(hydrolyse(s))][0]
    bases = {"NaOMe": "CO", "NaOEt": "CCO", "NaOH": "O"}
    verdict = {b: ("match" if canon(a) == canon(alcohol) else "water" if a == "O" else "swap") for b, a in bases.items()}
    ask(q, "u9-qd-base", "Methyl 2-phenylacetate is to do a self-Claisen. Pick the base.",
        [("NaOMe", "NaOMe", "Methoxide matches the ester's OCH₃. If it adds to the C=O and an OCH₃ leaves, the ester is unchanged."),
         ("NaOEt", "NaOEt", "Ethoxide can swap into the ester's OR, so you get a mix of methyl and ethyl esters."),
         ("NaOH", "NaOH", "Hydroxide hydrolyses the ester to its carboxylate, which no longer does a Claisen.")],
        {b: verdict[b] for b in bases}, "match", "NaOMe",
        "Use the alkoxide that matches the ester's OR. Any swap it makes gives back the same ester, so nothing is scrambled.",
        prov("the ester's alcohol from Rule M's hydrolysis edit, compared with each base's conjugate acid", CH_COND, BASE_MATCH_CONV),
        lead(s, "methyl 2-phenylacetate", "self-Claisen"), level=2, concepts=ALDOL, convention=BASE_MATCH_CONV)

    # u9-qd-explain (L2 FB, F9): the conjugate-base reason, short.
    a1, a2 = "CCOC(=O)C=C(C)[O-]", "C=C([O-])OCC"
    more = "share" if len(neg_idx(a1)) > len(neg_idx(a2)) else None
    ask(q, "u9-qd-explain", "Ethyl acetoacetate's CH₂ is far more acidic than ethyl acetate's CH₃. Choose why.",
        [("share", "Two C=O share its anion's charge", "Its anion spreads the charge over the CH carbon and both oxygens. Ethyl acetate's anion has one C=O to use."),
         ("moreo", "The molecule holds more O atoms", "Count the O atoms near the carbon that loses H, through the anion. It is the C=O that matter, by sharing the charge."),
         ("weak", "Its C-H bond is simply weaker", "Acidity is judged on the anion left behind, not on the bond alone.")],
        {"share": "share", "moreo": None, "weak": None}, more, "share",
        "Argue from the conjugate base. "
        f"The CH₂ between two C=O is pKa {pk('beta_dicarbonyl_alpha_ch')} and the ester CH₃ is {pk('ester_alpha_ch')}, "
        f"a gap of {PKA_TABLE['ester_alpha_ch'][0]:g} − {PKA_TABLE['beta_dicarbonyl_alpha_ch'][0]:g} = {PKA_TABLE['ester_alpha_ch'][0] - PKA_TABLE['beta_dicarbonyl_alpha_ch'][0]:g} units, because two C=O share its anion's charge.",
        prov("resonance forms enumerated by RDKit on both anions", CH_ALPHA),
        pair(named(ACAC_ESTER, "ethyl 3-oxobutanoate"), named(S["etoac"], "ethyl acetate")), level=2, concepts=PKA + RES,
        brief=f"pKa: C-H between two C=O {pk('beta_dicarbonyl_alpha_ch')}, ester α-H {pk('ester_alpha_ch')}.")

    # u9-qd-space-aa (L2, spaced from Section B): the Claisen makes the acetoacetic starting material. The plan's
    # CH3I is u9-aa-meet's halide, so this uses 1-bromobutane.
    aa = claisen_main(S["etoac"], S["etoac"])
    fin = malonic([S["buBr"]], aa)[1]
    pick(q, "u9-qd-space-aa", "Ethyl acetate's Claisen product: NaOEt, 1-bromobutane, then H₃O⁺, heat. Pick the end.",
         [o("p", fin, "heptan-2-one", "The Claisen makes ethyl acetoacetate. Its CH₂ takes the butyl, and the ester leaves as CO₂, so CH₃COCH₂-butyl is left."),
          o("acid", "CCCCCC(=O)O", "hexanoic acid", "That is the malonic ending. Acetoacetate keeps its CH₃C=O, so the product is a ketone."),
          o("short", "CCCCC(C)=O", "hexan-2-one", "That has one carbon too few. Butyl brings four carbons and CH₃COCH₂ brings three.")],
         [fin], "p",
         "The Claisen of ethyl acetate is how ethyl acetoacetate is made. Run Section B's route on it and R-X becomes CH₃COCH₂R.",
         prov("Rule C on ethyl acetate, then Rule H and Rule M", CH_COND, DECARB_CONV),
         lead(S["etoac"], "ethyl acetate", "NaOEt, H₃O⁺, then the route"), level=2, concepts=ALDOL + ALK + SYN, convention=DECARB_CONV)

    # u9-qd-draw (L3 FB): a Dieckmann product.
    s = "CCOC(=O)CCC(C)CCC(=O)OCC"
    size, p = favored(dieckmanns(s))
    draw(q, "u9-qd-draw", "Diethyl 4-methylheptanedioate takes NaOEt, then H₃O⁺. Draw the product.",
         "Draw the cyclic β-keto ester. Wedges are not graded.",
         lead(s, "diethyl 4-methylheptanedioate", "NaOEt, then H₃O⁺"),
         p or "C", "ethyl 5-methyl-2-oxocyclohexane-1-carboxylate",
         "An α-carbon attacks the other ester's C=O, inside the molecule, and ethoxide leaves. Six ring atoms close, and the methyl ends two carbons from the CO₂Et carbon.",
         "Count from the α-carbon to the other C=O carbon: that is the ring.",
         "A Dieckmann is a Claisen inside one molecule. This diester closes a six-membered ring, and the methyl rides along on its ring carbon.",
         prov("Rule C inside the molecule, ring size by RDKit", CH_COND, RING_CONV),
         [("diacid", "OC(=O)CCC(C)CCC(=O)O", "4-methylheptanedioic acid", "That is hydrolysis. NaOEt makes a carbon nucleophile, and H₃O⁺ only protonates at the end."),
          ("decarb", "CC1CCC(=O)CC1", "4-methylcyclohexan-1-one", "That has lost the CO₂Et, which takes hot acid. Plain workup keeps it.")],
         ALDOL)


def quiz_e() -> None:
    """Section E: u9-michael, u9-cuprate, u9-robinson, u9-retro."""
    q = QE

    # u9-qe-12v14 (L2): one enone, cuprate against Grignard.
    s = "O=C1C=CCCCC1"
    p14, p12 = conj_add(s, "[*]CC"), add(s, "[*]CC")
    pick(q, "u9-qe-12v14", "Cyclohept-2-en-1-one takes (CH₃CH₂)₂CuLi, then H₃O⁺. Pick the product.",
         [o("p", p14, "3-ethylcycloheptan-1-one", "The cuprate is soft, so the ethyl goes to the β-carbon and the C=O returns on workup."),
          o("g", p12, "1-ethylcyclohept-2-en-1-ol", "That is what CH₃CH₂MgBr gives. A Grignard is hard and adds to the C=O carbon."),
          o("both", "CCC1(O)CCCCC(CC)C1", "1,3-diethylcycloheptan-1-ol", "A cuprate adds once and leaves the C=O alone.")],
         [p14], "p",
         "On an enone the reagent decides. A cuprate adds 1,4, at the β-carbon; a Grignard adds 1,2, at the C=O carbon.",
         prov("Rule K with ethyl, against Rule A at the C=O", CH_CONJ, CONJ_CONV),
         lead(s, "cyclohept-2-en-1-one", "(CH₃CH₂)₂CuLi"), level=2, concepts=CONJ, convention=CONJ_CONV)

    # u9-qe-space-feasible (L2, spaced from Section D): is NaOEt enough for the Michael donor.
    site = most_acidic(S["acac"])
    ok = "yes" if deprotonates_fully("NaOEt", site) else "no"
    ask(q, "u9-qe-space-feasible", "Pentane-2,4-dione is the Michael donor and NaOEt the base. Decide if that works.",
        [("yes", "Yes, ethoxide takes its C-H fully", f"Ethanol, pKa {pk('alcohol')}, is the weaker acid next to the C-H at {pk(site)}: {keq_line('alcohol', site)}."),
         ("no", "No, it needs LDA", "LDA would work, but it is not needed. The C-H between two C=O is acidic enough for an alkoxide."),
         ("ester", "No, NaOEt only works on esters", "The base cares about the pKa of the C-H, not about which carbonyl it sits beside.")],
        {"yes": "yes", "no": "no", "ester": "ester"}, ok, "yes",
        "Section D's question first: does this base win this proton. "
        f"The dione C-H is {pk(site)} and ethanol is {pk('alcohol')}, so {keq_line('alcohol', site)}. Ethoxide makes the donor fully.",
        prov("Rule P on the course pKa table", CH_COND), lead(S["acac"], "pentane-2,4-dione", "NaOEt"), level=2, concepts=PKA + CONJ,
        brief=f"pKa: C-H between two C=O {pk(site)}, ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}.")

    # u9-qe-michael-retro (L2): donor and acceptor for a 1,5-dicarbonyl.
    tgt = canon("CC(=O)CCC(C(C)=O)C(C)=O")
    pairs_ = {"am": (S["acac"], S["mvk"]), "ap": (S["acac"], "C=CC=O"), "mm": (MALONATE, S["mvk"])}
    ask(q, "u9-qe-michael-retro", "3-Acetylheptane-2,6-dione came from a Michael addition. Pick the partners.",
        [("am", "Pentane-2,4-dione and but-3-en-2-one", "Cut the bond from the carbon between two C=O to the chain. The dione is the donor and the enone the acceptor."),
         ("ap", "Pentane-2,4-dione and propenal", "Propenal would end the chain in an aldehyde. The target ends in a methyl ketone."),
         ("mm", "Diethyl malonate and but-3-en-2-one", "Malonate would leave two CO₂Et groups, and the target has two acetyl groups.")],
        {k_: canon(michael(d, a_)) for k_, (d, a_) in pairs_.items()}, tgt, "am",
        "Find the 1,5-dicarbonyl and cut the bond from its middle carbon to the β-carbon. The side with the most acidic C-H was the donor; the other side was the enone.",
        prov("Rule K run forward on each pair", CH_COND, CONJ_CONV),
        lead(tgt, "3-acetylheptane-2,6-dione", "the target"), level=2, concepts=CONJ + SYN, convention=CONJ_CONV,
        tiles={"am": oc.together(named(pairs_["am"][0], "pentane-2,4-dione"), named(pairs_["am"][1], "but-3-en-2-one")),
               "ap": oc.together(named(pairs_["ap"][0], "pentane-2,4-dione"), named(pairs_["ap"][1], "propenal")),
               "mm": oc.together(named(pairs_["mm"][0], "diethyl malonate"), named(pairs_["mm"][1], "but-3-en-2-one"))})

    # u9-qe-robinson (L2): the annulation product from a 2-substituted 1,3-dione.
    dione = "CC1C(=O)CCC1=O"
    m, p, size = robinson(dione)
    pick(q, "u9-qe-robinson", "2-Methylcyclopentane-1,3-dione, but-3-en-2-one, base, heat. Pick the product.",
         [o("p", p, "7a-methyl-2,3,7,7a-tetrahydro-1H-indene-1,5(6H)-dione", "Michael at the carbon between the C=O, then the new chain's CH₃ closes a six-membered ring onto a ring C=O, and water leaves.", text="The fused bicyclic enone"),
          o("m", m, "2-methyl-2-(3-oxobutyl)cyclopentane-1,3-dione", "That is the Michael product only. Base and heat carry on to the ring.", text="The triketone from the Michael step"),
          o("12", "C=CC(C)(O)C1(C)C(=O)CCC1=O", "2-(2-hydroxybut-3-en-2-yl)-2-methylcyclopentane-1,3-dione", "That adds 1,2 to the enone's C=O. A stabilized enolate adds 1,4.", text="A 1,2-adduct")],
         [p] if p else None, "p",
         "Robinson is Michael, then an intramolecular aldol condensation. The 1,5-relationship the Michael step makes is why the new ring has six atoms.",
         prov("Rule K at the most acidic C-H, the fused intramolecular aldol, then E1cb", CH_COND, ROB_CONV),
         pair(named(dione, "2-methylcyclopentane-1,3-dione"), named(S["mvk"], "but-3-en-2-one")), level=2, concepts=CONJ + ALDOL, convention=ROB_CONV)

    # u9-qe-space-cond (L2, spaced from Section C): the E1cb step inside a Robinson.
    m0, p0, _ = robinson(S["chx"])
    a6 = first(sorted(intra_aldols(m0).get(6, set()))) if m0 else "C"
    oh, cb, ca, c, o_ = hits(a6, BETA_OH)[0][:5]
    en = enol_at(a6, ca, c, o_, -1)
    pick(q, "u9-qe-space-cond", "The last step of cyclohexanone's Robinson annulation is an E1cb. Pick what loses OH⁻.",
         [o("en", en, "8a-hydroxy-3,4,4a,5,6,7,8,8a-octahydronaphthalen-2-olate", "Base first takes the α-H between the C=O and the C-OH. That enolate then pushes out OH⁻.", text="The enolate of the ring aldol"),
          o("ald", a6, "8a-hydroxyoctahydronaphthalen-2(1H)-one", "Neutral, the OH cannot leave in base. An α-H has to go first.", text="The ring aldol, neutral"),
          o("m", m0, "2-(3-oxobutyl)cyclohexan-1-one", "That is the Michael product, before the ring closes. No OH is there yet.", text="The Michael diketone")],
         [en], "en",
         "Section C's condensation runs here too. The ring aldol has a β-OH, base makes the enolate beside it, and the anion pushes out OH⁻ to give the enone.",
         prov("the ring aldol from Rule A, then the enolate at the carbon between the C=O and the C-OH", CH_COND, ROB_CONV),
         lead(a6, "8a-hydroxyoctahydronaphthalen-2(1H)-one", "base, heat"), level=2, concepts=ALDOL + CONJ, convention=ROB_CONV)

    # u9-qe-route (L2 FB): acetoacetic against cuprate for one methyl ketone.
    tgt = canon("CCC(C)CC(C)=O")
    enone = "CC=CC(C)=O"
    ok = {"cu": canon(conj_add(enone, "[*]CC")) == tgt,
          "aa": malonic(["CCC(C)Br"], ACAC_ESTER)[1] == tgt and halide_kind("CCC(C)Br") in ("methyl", "primary"),
          "gr": canon(add(enone, "[*]CC")) == tgt}
    ask(q, "u9-qe-route", "4-Methylhexan-2-one is the target. Pick the route the course would use.",
        [("cu", "Pent-3-en-2-one, then (CH₃CH₂)₂CuLi", "The ethyl lands on the β-carbon, C4, beside the methyl already there. One clean step."),
         ("aa", "Acetoacetic ester with 2-bromobutane", "It reaches the same skeleton, but 2-bromobutane is a secondary halide, and SN2 by an enolate wants methyl or primary."),
         ("gr", "Pent-3-en-2-one, then CH₃CH₂MgBr", "A Grignard adds 1,2, to the C=O carbon, which gives an alcohol, not this ketone.")],
        {k_: v for k_, v in ok.items()}, True, "cu",
        "Look for the branch β to the C=O. A cuprate can put a group there in one step. The acetoacetic route would need a secondary halide for the same carbons.",
        prov("Rule K, Rule A and the acetoacetic route run on each option, with the halide class read by RDKit", CH_CONJ, CONJ_CONV + "; " + SN2_CONV),
        lead(tgt, "4-methylhexan-2-one", "the target"), level=2, concepts=SYN + CONJ, convention=CONJ_CONV + "; " + SN2_CONV)

    # u9-qe-synth (L3 FB). The plan asks for a typed three-step route; there is no typed synthesis beat, so the
    # student draws the end of a Michael and malonic route.
    mi = michael(MALONATE, S["chxenone"])
    fin = hydrolyse_decarb(mi)
    diacid = largest(hydrolyse(mi))
    draw(q, "u9-qe-synth", "Diethyl malonate: 1. NaOEt, cyclohex-2-en-1-one 2. H₃O⁺ 3. heat. Draw the product.",
         "Draw the main organic product after step 3.",
         pair(named(MALONATE, "diethyl propanedioate"), named(S["chxenone"], "cyclohex-2-en-1-one")),
         fin, "2-(3-oxocyclohexyl)acetic acid",
         "The malonate carbon adds to C3 of the enone. Acid hydrolyses both esters, and heat takes one CO₂H off, leaving CH₂CO₂H on C3.",
         "Find C3, the β-carbon. Everything new hangs from there.",
         "Michael first, then the malonic ending. Most of the carbons come from the ring you started with, and the malonate adds a CH₂CO₂H.",
         prov("Rule K, then Rule M", CH_CONJ, CONJ_CONV + "; " + DECARB_CONV),
         [("adduct", mi, "diethyl 2-(3-oxocyclohexyl)propanedioate", "That is the product after step 1. Steps 2 and 3 hydrolyse it and drive off CO₂."),
          ("diacid", diacid, "2-(3-oxocyclohexyl)propanedioic acid", "That is after step 2. Heat in step 3 takes one CO₂H off as CO₂.")],
         CONJ + SYN)

    # u9-qe-draw (L3 FB): cuprate, then an alkyl halide traps the enolate.
    s = "O=C1C=CCC1"
    c = conj_add(s, "[*]CC")
    a = match_one(c, "[CX4;!H0]([CX3]=[OX1])[CX4;H1][CH2][CH3]")[0]
    p = alkylate(c, a, S["mei"])
    draw(q, "u9-qe-draw", "Cyclopent-2-en-1-one: (CH₃CH₂)₂CuLi, then CH₃I, then H₂O. Draw the product.",
         "Draw the main organic product. Wedges are not graded.",
         lead(s, "cyclopent-2-en-1-one", "(CH₃CH₂)₂CuLi, then CH₃I"),
         p, "3-ethyl-2-methylcyclopentan-1-one",
         "The cuprate puts the ethyl on C3 and leaves an enolate on C2. CH₃I goes in before water, so that enolate takes the methyl.",
         "Put the ethyl on the β-carbon first, then the methyl on the carbon right beside it.",
         "The 1,4-addition leaves an enolate, not a ketone. Until water arrives it is a nucleophile at C2, so an alkyl halide traps it there.",
         prov("Rule K, then Rule H at the enolate carbon Rule K leaves", CH_CONJ, TRAP_CONV),
         [("one", c, "3-ethylcyclopentan-1-one", "That is the product if water came before CH₃I. Here CH₃I traps the enolate first."),
          ("far", "CCC1CC(C)C(=O)C1", "4-ethyl-2-methylcyclopentan-1-one", "That methyl is on the other α-carbon. The enolate the cuprate leaves sits beside the ethyl.")],
         CONJ + ALK)


def quizzes() -> None:
    quiz_a()
    quiz_b()
    quiz_c()
    quiz_d()
    quiz_e()
    # No quiz question may draw the same molecule as a question of a lesson in its own section (the plan: species
    # checked against every block before use). Shared reagents in options are fine; the question drawing is not.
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
            if v is None or v.get("kind") != "structure":
                continue
            hit = seen.get(json.dumps(v["figure"], sort_keys=True))
            if hit:
                note(f"{e['id']}: its question drawing is also {hit}'s; check the questions differ")


# ---------------------------------------------------------------------------
# Build and emit
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Level 2, audit 23 Oct (documentation/CONTENT-AUDIT-OCT-23.md section 6): two
# L2 items per spine node, so pace +1 has something harder to play. Seven
# items already hard were re-tagged level=2 in place (u9-in-oct, u9-cl-dead,
# u9-rob-wm, u9-mal-ring, u9-cc-ketone, u9-cu-quat, u9-di-mechx), and
# u9-kvt-enolate already carries mcq-kvt-enolate-lda at L2 in beats/mcq/content.ts.
# Every item below uses only parts its node or an earlier node teaches.
# ---------------------------------------------------------------------------

def protonate(smi: str) -> str:
    """Acid workup: every O- takes an H back."""
    rw = Chem.RWMol(mol(smi))
    for a in rw.GetAtoms():
        if a.GetSymbol() == "O" and a.GetFormalCharge() == -1:
            a.SetFormalCharge(0)
            a.SetNoImplicit(False)
    return one(rw)


def loses_centre(smi: str) -> bool:
    """A stereocentre that some enol (Rule E) makes flat: the ketone racemises through it."""
    return any(centres(e) < centres(smi) for e in enols(smi))


def l2_tautomer() -> None:
    node = "u9-tautomer"
    bk = S["butanone"]
    n = sum(h_on(bk, a) for a in {s[0] for s in alpha_sites(bk)})
    ask(node, "u9-tau-hd", "Butan-2-one sits in D₂O with a trace of NaOD. Count the H that swap for D.",
        [("five", "Five", "Every α-H comes off as the enolate forms and goes back on as D, three on the CH₃ and two on the CH₂."),
         ("three", "Three", "That counts only the CH₃. The CH₂ on the other side of the C=O is α too, so its two H swap as well."),
         ("eight", "Eight", "The ethyl CH₃ is β to the C=O. Its H never sit next to the carbanion, so they stay H."),
         ("two", "Two", "The CH₂ is only part of it. The CH₃ on the C=O is α as well.")],
        {"two": 2, "three": 3, "five": 5, "eight": 8}, n, "five",
        "Each α-H exchanges because it comes off to make the enolate and goes back on as D. The other C-H bonds never take part.",
        prov("alpha C-H found by SMARTS, H counted by RDKit", CH_ALPHA), lead(bk, "butan-2-one", "D₂O, NaOD"),
        level=2, concepts=ENOL)

    names = {"rac": "(S)-3-methylpentan-2-one", "beta": "(S)-4-methylhexan-2-one", "quat": "(S)-3-methyl-3-phenylpentan-2-one"}
    smis = {k: opsin_smiles(v) for k, v in names.items()}
    pick(node, "u9-tau-rac", "Spot the ketone that loses its optical activity in dilute acid.",
         [o("rac", smis["rac"], names["rac"], "Its stereocentre is the α-carbon, which carries an H. The enol makes that carbon flat, so the H can return to either face. The result is a racemate."),
          o("beta", smis["beta"], names["beta"], "The stereocentre is β. The enol's C=C forms at C1 or C3, never at C4, so C4 keeps its configuration."),
          o("quat", smis["quat"], names["quat"], "The stereocentre is α but has no H to lose, so no enol forms toward it and it stays as it was.")],
         [flat(s) for s in smis.values() if loses_centre(flat(s))], "rac",
         "Through the enol, that α-carbon goes flat. When the H comes back it can land on either face, so the stereocentre racemises.",
         prov("stereocentres counted by RDKit before and after Rule E", CH_ALPHA), lead(S["acetone"], "propan-2-one", "dilute H₃O⁺"),
         flat_key=True, level=2, concepts=ENOL)


def l2_pka() -> None:
    node = "u9-pka"
    dione, ketone = most_acidic(S["acac"]), most_acidic(S["acetone"])
    bases = ("NaOEt", "LDA", "NaHCO3")
    ask(node, "u9-pka-window", "Choose the base that fully deprotonates pentane-2,4-dione but not propan-2-one.",
        [("NaOEt", "NaOEt", f"Ethanol, pKa {pk('alcohol')}, sits between the two, above the dione's C-H at {pk(dione)} and below the ketone's α-H at {pk(ketone)}."),
         ("LDA", "LDA", f"Diisopropylamine, pKa {pk('amine_nh')}, is above both, so LDA deprotonates both fully."),
         ("NaHCO3", "NaHCO₃", f"Carbonic acid, pKa {pk('carbonic_acid')}, is below both, so neither C-H is taken fully.")],
        {b: (deprotonates_fully(b, dione), deprotonates_fully(b, ketone)) for b in bases}, (True, False), "NaOEt",
        "Acid-base equilibria lie on the side of the weaker acid. That means a base takes a proton fully only when its conjugate acid has the higher pKa. "
        f"With ethoxide, the dione gives {keq_line('alcohol', dione)}, so it is deprotonated fully, "
        f"and the ketone gives {keq_line('alcohol', ketone)}, so it is not. "
        f"LDA clears both ({pk('amine_nh')} is above {pk(ketone)}), and bicarbonate clears neither ({pk('carbonic_acid')} is below {pk(dione)}).",
        prov("Rule P on the course pKa table", CH_ALPHA), pair(named(S["acac"], "pentane-2,4-dione"), named(S["acetone"], "propan-2-one")),
        level=2, concepts=PKA,
        brief=f"pKa: dione C-H {pk(dione)}, ketone α-H {pk(ketone)}, ethanol {pk('alcohol')}, diisopropylamine {pk('amine_nh')}, carbonic acid {pk('carbonic_acid')}.")

    lev = "CC(=O)CCC(=O)O"
    ask(node, "u9-pka-first", "4-Oxopentanoic acid gets one equivalent of NaOEt. Point to the H the base removes.",
        [("acid", "The carboxylic acid O-H", f"At pKa {pk('carboxylic_acid')}, it is by far the most acidic H, so the one equivalent of base is spent there."),
         ("alpha", "An α-H next to the ketone", f"At pKa {pk('ketone_alpha_ch')}, that C-H loses to the O-H at {pk('carboxylic_acid')}. The base never reaches it."),
         ("ch2", "An H on the CH₂ next to the CO₂H", "That C-H is α to the acid, but the acid's own O-H, far more acidic, goes first.")],
        {"acid": "carboxylic_acid", "alpha": "ketone_alpha_ch", "ch2": None}, most_acidic(lev), "acid",
        "One equivalent of base goes on the O-H before any C-H reacts. That is because a base always takes the most acidic H first. "
        f"The O-H is pKa {pk('carboxylic_acid')} and the ketone α-H is {pk('ketone_alpha_ch')}. "
        f"Ethoxide forms ethanol, pKa {pk('alcohol')}, so on the O-H {keq_line('alcohol', 'carboxylic_acid')}, and on the α-H only {keq_line('alcohol', 'ketone_alpha_ch')}.",
        prov("protons classified by SMARTS, pKa read from pka.ts", CH_ALPHA), lead(lev, "4-oxopentanoic acid", "4-oxopentanoic acid"),
        level=2, concepts=PKA,
        brief=f"pKa: carboxylic acid O-H {pk('carboxylic_acid')}, ketone α-H {pk('ketone_alpha_ch')}, ethanol {pk('alcohol')}.")


def l2_enolate_res() -> None:
    node = "u9-enolate-res"
    anion = "CCOC(=O)[CH-]C(=O)OCC"
    ask(node, "u9-res-mal", "Diethyl malonate's enolate spreads its charge over several atoms. Point to them.",
        [("cOO", "The central C and both C=O oxygens", "The carbanion delocalizes into each C=O, so the charge sits on carbon and on both carbonyl oxygens."),
         ("cO", "The central C and one oxygen", "Both C=O groups take part, which is why this C-H is far more acidic than a simple ester's."),
         ("all", "The central C and all four oxygens", "The OCH₂CH₃ oxygens have no π bond to the carbanion. They donate electrons and do not take the charge.")],
        {"cOO": ["C", "O", "O"], "cO": ["C", "O"], "all": ["C", "O", "O", "O", "O"]}, neg_atoms(anion), "cOO",
        "Count an atom only if it carries the minus charge in at least one resonance form. The OEt oxygens never do, because they have no π bond to the carbanion.",
        prov("RDKit resonance forms of the enolate", CH_ALPHA), lead(MALONATE, "diethyl propanedioate", "diethyl malonate"),
        level=2, concepts=ENOL + RES)

    n = len(neg_atoms("[CH2-]C=CC=O"))
    ask(node, "u9-res-gamma", "A base removes an H from the CH₃ of but-2-enal. Count the atoms that share the charge.",
        [("three", "Three", "The carbanion on C4 pushes through the C=C into the C=O, so the charge sits on C4 in one form, on C2 in another and on the oxygen in the third."),
         ("two", "Two", "The C=C between them relays it, which puts the charge on C2 too. C2 sits between C4 and the oxygen."),
         ("four", "Four", "C1 and C3 never carry it. In each form the charge sits on every other atom, which is C4, then C2, then O.")],
        {"two": 2, "three": 3, "four": 4}, n, "three",
        "The C=C between the carbanion and the C=O passes the charge along. That means oxygen shares it with C4 and C2.",
        prov("RDKit resonance forms of the anion", CH_ALPHA), lead("CC=CC=O", "but-2-enal", "but-2-enal"),
        level=2, concepts=ENOL + RES)


def l2_kvt() -> None:
    node = "u9-kvt-enolate"
    ketone = "CCC(=O)C(C)C"
    k = enolate(ketone, "kinetic")
    pick(node, "u9-kvt-ipr", "Predict the enolate from 2-methylpentan-3-one and LDA at −78 °C.",
         [o("k", k, "4-methylpent-2-en-3-olate", "Because LDA is bulky, it takes the more exposed H, on the ethyl's CH₂ with two H instead of the lone CH. In the cold the enolate stays where it formed."),
          o("t", enolate(ketone, "thermo"), "2-methylpent-2-en-3-olate", "That is the more substituted enolate, the one a warm alkoxide equilibrates to."),
          o("enol", "CC=C(O)C(C)C", "4-methylpent-2-en-3-ol", "That is an enol, with H on the oxygen. LDA leaves the lithium enolate, which nothing protonates at −78 °C.")],
         [k], "k", "Even when both sides carry substituents, LDA still reaches the side with more H more easily. So the kinetic enolate forms there.",
         prov("Rule E at the alpha carbon with more H", CH_ALPHA, KINETIC_CONV), lead(ketone, "2-methylpentan-3-one", "LDA, −78 °C"),
         level=2, concepts=KVT + ENOL, convention=KINETIC_CONV)


def l2_halo_acid() -> None:
    node = "u9-halo-acid"
    s = "CC(=O)C(C)C"
    pick(node, "u9-ha-ipr", "3-Methylbutan-2-one reacts with Br₂ in acetic acid. Find the major product.",
         [o("p", halo_acid(s, "Br"), "3-bromo-3-methylbutan-2-one", "Acid goes through the more substituted enol, the C=C toward the CH. Bromine lands on that tertiary carbon."),
          o("m", "BrCC(=O)C(C)C", "1-bromo-3-methylbutan-2-one", "That is the methyl side, the less substituted enol. Under acid the more substituted enol is the one that reacts."),
          o("di", "BrCC(=O)C(C)(C)Br", "1,3-dibromo-3-methylbutan-2-one", "Acid stops at one bromine, because the first Br makes the next enol slower to form.")],
         [halo_acid(s, "Br")], "p", "Under acid the more substituted enol forms and only one halogen goes on. Since the halogen bonds to the enol's C=C carbon, it lands at the more substituted α-carbon.",
         prov("Rule H through the more substituted enol", CH_ALPHA, HALO_CONV), lead(s, "3-methylbutan-2-one", "Br₂, CH₃CO₂H"),
         level=2, concepts=ENOL, convention=HALO_CONV)

    s = "CC(=O)Cc1ccccc1"
    pick(node, "u9-ha-benzyl", "1-Phenylpropan-2-one reacts with Br₂ and acid. Pick the major product.",
         [o("p", halo_acid(s, "Br"), "1-bromo-1-phenylpropan-2-one", "The enol forms toward the CH₂ that carries the ring, the more substituted side, so Br goes on the carbon next to the phenyl."),
          o("me", "BrCC(=O)Cc1ccccc1", "1-bromo-3-phenylpropan-2-one", "Here the bromine is on the CH₃ side, which would need the less substituted enol."),
          o("ring", "CC(=O)Cc1ccc(Br)cc1", "1-(4-bromophenyl)propan-2-one", "Ring bromination needs FeBr₃. Here the nucleophile is the enol's C=C, and the ring is left alone.")],
         [halo_acid(s, "Br")], "p", "Count the ring as a substituent on the enol's C=C. Under acid the more substituted enol forms, so it points toward the carbon that carries the ring.",
         prov("Rule H through the more substituted enol", CH_ALPHA, HALO_CONV), lead(s, "1-phenylpropan-2-one", "Br₂, H⁺"),
         level=2, concepts=ENOL, convention=HALO_CONV)


def l2_halo_base() -> None:
    node = "u9-halo-base"
    s = "CC(=O)CC(C)C"
    acid = protonate(largest(haloform(s, "Br")))
    pick(node, "u9-hb-acid", "4-Methylpentan-2-one gets excess Br₂ and NaOH, then acid. Work out the organic acid.",
         [o("p", acid, "3-methylbutanoic acid", "The CH₃ on the C=O becomes CBr₃ and leaves as CHBr₃. The rest keeps the carbonyl carbon and becomes the acid, one carbon shorter."),
          o("same", "CC(C)CCC(=O)O", "4-methylpentanoic acid", "4-Methylpentanoic acid keeps all six carbons, but the haloform cut removes the methyl carbon as bromoform."),
          o("short", "CC(C)C(=O)O", "2-methylpropanoic acid", "Two carbons are gone here, but only the CBr₃ carbon leaves.")],
         [acid], "p", "The CH₃ on the C=O leaves as CHBr₃ and takes one carbon with it, so the acid left behind is one carbon shorter than the methyl ketone.",
         prov("Rule H with haloform cleavage, then the carboxylate protonated", CH_ALPHA, HALO_CONV),
         lead(s, "4-methylpentan-2-one", "excess Br₂, NaOH, then H₃O⁺"), level=2, concepts=ENOL, convention=HALO_CONV)

    cands = {"p3": "CCC(=O)CC", "p2": "CCCC(C)=O", "acp": S["acphen"], "ipr": "CC(=O)C(C)C"}
    pick(node, "u9-hb-noform", "Spot the ketone that gives no CHBr₃ with excess Br₂ and NaOH.",
         [o("p3", cands["p3"], "pentan-3-one", "Both sides are ethyl. With no CH₃ on the C=O, no CBr₃ forms to leave."),
          o("p2", cands["p2"], "pentan-2-one", "It has a CH₃ on the C=O, which picks up three Br and leaves as bromoform."),
          o("acp", cands["acp"], "acetophenone", "The CH₃ on the C=O makes it a methyl ketone, so it reacts. The ring does not get in the way."),
          o("ipr", cands["ipr"], "3-methylbutan-2-one", "It has a CH₃ on the C=O, which is all the haloform needs. The isopropyl side plays no part.")],
         [s for s in cands.values() if not is_methyl_ketone(s)], "p3", "To leave as CX₃, a carbon needs three H to trade for halogens, and only a CH₃ has them. So only a methyl ketone gives the haloform products.",
         prov("methyl ketone read by SMARTS", CH_ALPHA, HALO_CONV), lead(S["acetone"], "propan-2-one", "excess Br₂, NaOH"),
         level=2, concepts=ENOL, convention=HALO_CONV)


def l2_aldol() -> None:
    node = "u9-aldol"
    s = "CC(C)CC=O"
    p = aldol_one(s, s)
    pick(node, "u9-ald-ival", "Two 3-methylbutanal molecules react with cold NaOH. Find the aldol product.",
         [o("p", p, "3-hydroxy-5-methyl-2-(propan-2-yl)hexanal", "C2, the only α-carbon, bonds to the other molecule's CHO carbon, which becomes CH-OH. The isopropyl rides along on C2."),
          o("c", "CC(C)CC=C(C=O)C(C)C", "5-methyl-2-(propan-2-yl)hex-2-enal", "This is the condensed enal, but cold base stops at the β-hydroxy aldehyde."),
          o("b", "CC(C)(CC=O)C(O)CC(C)C", "4-hydroxy-3,3,6-trimethylheptanal", "Here the bond comes from C3, the CH that carries the methyls. Only C2, next to the C=O, is the α-carbon.")],
         [p], "p", "Whatever the α-carbon carried comes with it into the new bond. Here that is the isopropyl, which ends up on C2.", prov("Rule A, self aldol", CH_COND),
         lead(s, "3-methylbutanal", "2 × 3-methylbutanal, NaOH"), level=2, concepts=ALDOL)

    t = canon("CCCC(O)C(CC)C=O")
    opts = {"bu": "CCCC=O", "pr": "CCC=O", "pe": "CCCCC=O"}
    ask(node, "u9-ald-which", "A self-aldol gave 2-ethyl-3-hydroxyhexanal. Work back to the aldehyde.",
        [("bu", "Butanal", "Cut C2-C3. The C2 side with its ethyl branch and the CHO is one butanal, and the CH(OH) side with its propyl is the other."),
         ("pr", "Propanal", "Its aldol is 3-hydroxy-2-methylpentanal, with a methyl branch and six carbons in all."),
         ("pe", "Pentanal", "Pentanal would give a propyl branch and ten carbons in all.")],
        {k: t in {canon(x) for x in aldols(a, a)} for k, a in opts.items()}, True, "bu",
        "Cut the bond between the α-carbon and the C-OH carbon. It is the only bond the aldol made, so breaking it gives back the two partners.", prov("forward aldol run on each option", CH_COND),
        lead(t, "2-ethyl-3-hydroxyhexanal", "the target"), level=2, concepts=SYN + ALDOL)


def l2_aldol_cond() -> None:
    node = "u9-aldol-cond"
    s = "CCCC=O"
    a = aldol_one(s, s)
    p = condensed(a)
    pick(node, "u9-cond-butanal", "Two butanal molecules react with NaOH on heating. Locate the C=C in what forms.",
         [o("p", p, "2-ethylhex-2-enal", "The aldol bond forms at C2, then E1cb removes the OH with the α-H, so the C=C sits between C2 and C3, conjugated with the CHO."),
          o("add", a, "2-ethyl-3-hydroxyhexanal", "2-Ethyl-3-hydroxyhexanal is the aldol before water leaves, but heat with base carries on past it."),
          o("deconj", "CCC=CC(CC)C=O", "2-ethylhex-3-enal", "That C=C is not conjugated with the C=O, whereas E1cb forms the C=C at the α-carbon.")],
         [p], "p", "E1cb takes the α-H and the β-OH out as water. With heat, the aldol becomes the conjugated enal.", prov("Rule A then E1cb", CH_COND),
         lead(s, "butanal", "2 × butanal, NaOH, heat"), level=2, concepts=ALDOL)

    s = S["acphen"]
    a = aldol_one(s, s)
    p = condensed(a)
    pick(node, "u9-cond-acphen", "Heat two acetophenone molecules with base. Choose the condensation product.",
         [o("p", p, "1,3-diphenylbut-2-en-1-one", "One ketone's CH₃ enolate adds to the other's C=O, then water leaves to give the conjugated enone."),
          o("ald", a, "3-hydroxy-1,3-diphenylbutan-1-one", "This is the aldol addition product, but heat goes on to remove its OH."),
          o("chal", "O=C(C=Cc1ccccc1)c1ccccc1", "1,3-diphenylprop-2-en-1-one", "That needs benzaldehyde. The acceptor here is a ketone, so its carbon keeps a CH₃.")],
         [p], "p", "A ketone can be the acceptor too. Its C=O carbon keeps both groups, which is why the CH₃ is still on the alkene carbon.", prov("Rule A then E1cb", CH_COND),
         lead(s, "1-phenylethan-1-one", "2 × acetophenone, base, heat"), level=2, concepts=ALDOL)


def l2_crossed() -> None:
    node = "u9-crossed"
    mono = condensed(aldol_one(S["acetone"], S["phcho"]))
    two = condensed(aldol_one(mono, S["phcho"])) if mono else None
    pick(node, "u9-cx-dba", "Heat propan-2-one with two benzaldehyde and NaOH, then count the C=C that form.",
         [o("p", two, "1,5-diphenylpenta-1,4-dien-3-one", "Both CH₃ groups of propan-2-one have α-H. Each condenses with one benzaldehyde, so two C=C form."),
          o("mono", mono, "4-phenylbut-3-en-2-one", "That uses one benzaldehyde. The other CH₃ still has α-H, so it reacts with the second benzaldehyde too."),
          o("self", "CC(C)=CC(C)=O", "4-methylpent-3-en-2-one", "Given a ketone C=O and an aldehyde C=O, the enolate goes to the aldehyde. Benzaldehyde's C=O has an H where propan-2-one has a second carbon group, so the enolate attacks it first.")],
         [two] if two else None, "p", "Propan-2-one has H on both of its α-carbons, and each can do its own condensation. So it ends up with a benzaldehyde on each side.", prov("Rule A then E1cb, run twice", CH_COND, CROSS_CONV),
         pair(named(S["acetone"], "propan-2-one"), named(S["phcho"], "benzaldehyde")), level=2, concepts=ALDOL, convention=CROSS_CONV)

    piv = "CC(C)(C)C=O"
    a = aldol_one(S["acphen"], piv)
    p = condensed(a)
    pick(node, "u9-cx-piv", "Heat 2,2-dimethylpropanal and acetophenone with NaOH, then identify the product.",
         [o("p", p, "4,4-dimethyl-1-phenylpent-2-en-1-one", "The aldehyde has no α-H, so only acetophenone's CH₃ makes an enolate. It adds to the aldehyde C=O and water leaves."),
          o("self", "CC(=CC(=O)c1ccccc1)c1ccccc1", "1,3-diphenylbut-2-en-1-one", "That uses acetophenone's own ketone C=O as the target. Aldehydes are more reactive than ketones, so the enolate adds to 2,2-dimethylpropanal."),
          o("ald", a, "3-hydroxy-4,4-dimethyl-1-phenylpentan-1-one", "That is the addition product, which loses its OH on heating with base.")],
         [p], "p", "One partner has no α-H, so it can never be the donor. With only one possible donor left, the crossed reaction stays clean.", prov("Rule A then E1cb", CH_COND, CROSS_CONV),
         pair(named(piv, "2,2-dimethylpropanal"), named(S["acphen"], "1-phenylethan-1-one")), level=2, concepts=ALDOL, convention=CROSS_CONV)


def l2_intra() -> None:
    node = "u9-intra"
    s = "CC(=O)CC1CCCCC1=O"
    size, a = favored(intra_aldols(s))
    p = condensed(a) if a else None
    pick(node, "u9-in-fused", "Identify what 2-(2-oxopropyl)cyclohexan-1-one gives on heating with base.",
         [o("p", p, "1,4,5,6,7,7a-hexahydro-2H-inden-2-one", "The side chain's CH₃ attacks the ring C=O, closing a five-membered ring. Water then leaves to give the conjugated enone."),
          o("ald", a, "7a-hydroxyoctahydro-2H-inden-2-one", "This is the ring-closed aldol before water leaves, but heat with base removes that water."),
          o("iso", "O=C1CC2=C(CCCC2)C1", "1,3,4,5,6,7-hexahydro-2H-inden-2-one", "That C=C sits between the two ring-fusion carbons, away from the C=O. E1cb puts it in conjugation.")],
         [p] if p else None, "p", "In a 1,4-diketone the end α-carbon and the far C=O carbon become neighbours in the new ring. That ring is five-membered.",
         prov("Rule A inside one molecule, ring size by RDKit, then E1cb", CH_COND, RING_CONV),
         lead(s, "2-(2-oxopropyl)cyclohexan-1-one", "base, heat"), level=2, concepts=ALDOL, convention=RING_CONV)


def l2_claisen() -> None:
    node = "u9-claisen"
    t = canon("CCOC(=O)C(C)C(=O)CC")
    opts = {"prop": S["etprop"], "ac": S["etoac"], "but": "CCCC(=O)OCC", "mep": "CCC(=O)OC"}
    ask(node, "u9-cl-which", "A self-Claisen gave ethyl 2-methyl-3-oxopentanoate. Work back to the ester.",
        [("prop", "Ethyl propanoate", "Cut between C2 and the ketone C=O. Each half is CH₃CH₂C(=O)-, so both partners are ethyl propanoate."),
         ("ac", "Ethyl acetate", "Ethyl acetate gives ethyl 3-oxobutanoate, with no methyl at C2."),
         ("but", "Ethyl butanoate", "Ethyl butanoate would give an ethyl branch at C2 and a propyl ketone."),
         ("mep", "Methyl propanoate", "The skeleton is right but the ester is wrong, because the product would keep a methyl ester.")],
        {k: claisen_main(e, e) == t for k, e in opts.items()}, True, "prop",
        "Cut the bond from the α-carbon to the ketone C=O, because that is the bond the Claisen made. Keep the ester's OR as it is.", prov("forward Claisen run on each option", CH_COND),
        lead(t, "ethyl 2-methyl-3-oxopentanoate", "the target"), level=2, concepts=SYN + ALDOL)


def l2_dieckmann() -> None:
    node = "u9-dieckmann"
    ke = first(sorted(dieckmanns(S["pimelate"]).get(6, set())))
    p = hydrolyse_decarb(ke)
    pick(node, "u9-dk-ketone", "Diethyl heptanedioate gets NaOEt, then H₃O⁺ and heat. Predict the final product.",
         [o("p", p, "cyclohexanone", "Dieckmann closes a six-membered β-keto ester. Hot acid hydrolyses the ester, then the β-keto acid loses CO₂."),
          o("ke", ke, "ethyl 2-oxocyclohexane-1-carboxylate", "That is the Dieckmann product. Hot acid carries on with hydrolysis, then loss of CO₂."),
          o("c5", "O=C1CCCC1", "cyclopentanone", "That comes from the hexanedioate, whereas heptanedioate's chain closes a six-membered ring.")],
         [p], "p", "The ester group that closed the ring does not stay. Hydrolysis turns it into a CO₂H, which decarboxylation then removes as CO₂, and a cyclic ketone is what remains.",
         prov("Rule C inside one molecule, then Rule M", CH_COND, RING_CONV), lead(S["pimelate"], "diethyl heptanedioate", "NaOEt, then H₃O⁺, heat"),
         level=2, concepts=ALDOL, convention=RING_CONV)

    d = "CCOC(=O)C(C)CCCC(=O)OCC"
    five = dieckmanns(d).get(5, set())
    driven = sorted(x for x in five if claisen_driven(x))
    pick(node, "u9-dk-methyl", "Identify the main product of diethyl 2-methylhexanedioate with NaOEt, then H₃O⁺.",
         [o("p", "CCOC(=O)C1CCC(C)C1=O", "ethyl 3-methyl-2-oxocyclopentane-1-carboxylate", "The CH₂ end's α-carbon attacks. That product keeps an H between its two C=O, so ethoxide can remove it and pull the reaction forward."),
          o("q", "CCOC(=O)C1(C)CCCC1=O", "ethyl 1-methyl-2-oxocyclopentane-1-carboxylate", "The CH(CH₃) end can attack too, but that product has no H left between its two C=O. Nothing pulls it forward, so it reverts."),
          o("dec", "CC1CCCC1=O", "2-methylcyclopentan-1-one", "That needs heat in acid to lose CO₂, because cold H₃O⁺ workup only protonates the enolate.")],
         driven if len(driven) == 1 else None, "p", "The Dieckmann that wins keeps an acidic H between its two C=O. Ethoxide takes that H, which is what pulls the equilibrium forward.",
         prov("Rule C inside one molecule, both ring closures run, the driven one kept", CH_COND, CLAISEN_CONV),
         lead(d, "diethyl 2-methylhexanedioate", "NaOEt, then H₃O⁺"), level=2, concepts=ALDOL + PKA, convention=CLAISEN_CONV)


def l2_crossed_claisen() -> None:
    node = "u9-crossed-claisen"
    p = claisen_main(S["chx"], S["formate"], ester=False)
    pick(node, "u9-cc-formyl", "Cyclohexanone and ethyl formate get NaOEt, then H₃O⁺. Name the group the α-carbon gains.",
         [o("p", p, "2-oxocyclohexane-1-carbaldehyde", "The ketone's enolate attacks the formate's C=O and ethoxide leaves, so a CHO lands on the α-carbon. Ethyl formate has no α-H, so it is only ever the acceptor."),
          o("est", "CCOC(=O)C1CCCCC1=O", "ethyl 2-oxocyclohexane-1-carboxylate", "That needs diethyl carbonate. Ethyl formate delivers H-C=O, which is an aldehyde group."),
          o("ald", "O=C1CCCCC1C1(O)CCCCC1", "2-(1-hydroxycyclohexyl)cyclohexan-1-one", "This is cyclohexanone's self-aldol. The formate's C=O is the more reactive acceptor. Its Claisen product also has an acidic C-H, which pulls that reaction forward.")],
         [p], "p", "A ketone enolate attacking an ester with no α-H is a crossed Claisen. It is clean because the ester cannot make an enolate of its own.", prov("Rule C with a ketone donor", CH_COND, CROSS_CONV),
         pair(named(S["chx"], "cyclohexanone"), named(S["formate"], "ethyl formate")), level=2, concepts=ALDOL, convention=CROSS_CONV)


def l2_alkylation() -> None:
    node = "u9-alkylation"
    s = "CC(=O)C(C)C"
    p = alkylated(s, "kinetic", S["etbr"])
    pick(node, "u9-alk-ipr", "Pick the α-carbon of 3-methylbutan-2-one that LDA at −78 °C, then bromoethane, ethylates.",
         [o("p", p, "2-methylhexan-3-one", "LDA takes an H from the CH₃, the side with more H. That carbon then attacks bromoethane."),
          o("t", "CCC(C)(C)C(C)=O", "3,3-dimethylpentan-2-one", "The CH is the thermodynamic site, but LDA in the cold works on the CH₃."),
          o("o", "C=C(OCC)C(C)C", "2-ethoxy-3-methylbut-1-ene", "That is O-alkylation. With an alkyl bromide the enolate's carbon is the nucleophile.")],
         [p], "p", "LDA in the cold makes the kinetic enolate, on the side with more H. Here that is the CH₃, so the CH₃ carbon is the one that attacks bromoethane.", prov("Rule H at the kinetic alpha carbon", CH_ALPHA, KINETIC_CONV),
         lead(s, "3-methylbutan-2-one", "LDA, −78 °C, then CH₃CH₂Br"), level=2, concepts=ALK + KVT, convention=KINETIC_CONV)

    m1 = alkylated(S["chx"], "kinetic", S["mei"])
    p = alkylated(m1, "kinetic", S["mei"]) if m1 else None
    pick(node, "u9-alk-twice", "Run LDA then CH₃I on cyclohexanone twice over. Show where the second methyl goes.",
         [o("p", p, "2,6-dimethylcyclohexan-1-one", "The second LDA takes the more exposed H, on the CH₂ on the other side, and leaves the CH that already holds a methyl."),
          o("gem", "CC1(C)CCCCC1=O", "2,2-dimethylcyclohexan-1-one", "That puts the second methyl on the substituted carbon, the thermodynamic site. LDA chooses the CH₂."),
          o("mono", m1, "2-methylcyclohexan-1-one", "This is the ketone after one round, before the second LDA and CH₃I add another methyl.")],
         [p] if p else None, "p", "After the first round the methylated carbon is a CH with one H, while the other α-carbon is still a CH₂. The second LDA picks the side with more H, so the second methyl goes on the CH₂.", prov("Rule H at the kinetic alpha carbon, run twice", CH_ALPHA, KINETIC_CONV),
         lead(S["chx"], "cyclohexanone", "LDA, CH₃I, twice"), level=2, concepts=ALK + KVT, convention=KINETIC_CONV)


def l2_malonic() -> None:
    node = "u9-malonic"
    t = canon("CCC(C)C(=O)O")
    opts = {"me_et": ["CI", "CCBr"], "et_et": ["CCBr", "CCBr"], "pr": ["CCCBr"], "me_pr": ["CI", "CCCBr"]}
    ask(node, "u9-mal-pair", "2-Methylbutanoic acid is the target of a malonic ester route. Choose the halides.",
        [("me_et", "CH₃I and CH₃CH₂Br", "C2 of the acid carries a methyl and an ethyl. Each came from one alkylation of the malonate's central carbon."),
         ("et_et", "Two CH₃CH₂Br", "Two ethyl groups give 2-ethylbutanoic acid, which has two ethyl branches."),
         ("pr", "One CH₃CH₂CH₂Br", "One alkylation with propyl gives pentanoic acid, a straight chain."),
         ("me_pr", "CH₃I and CH₃CH₂CH₂Br", "With methyl and propyl the acid is 2-methylpentanoic acid, one carbon too long.")],
        {k: canon(malonic(hs)[1]) == t for k, hs in opts.items()}, True, "me_et",
        "C2 of the acid was the malonate's central carbon. Each group on it came from its own alkylation, so count them to count the rounds.", prov("malonic route run for each option", CH_ALPHA, SN2_CONV),
        lead(t, "2-methylbutanoic acid", "the target"), level=2, concepts=ALK + SYN, convention=SN2_CONV)


def l2_acetoacetic() -> None:
    node = "u9-acetoacetic"
    mid, p = malonic(["CI", "CCBr"], ACAC_ESTER)
    pick(node, "u9-aa-two", "Ethyl acetoacetate gets a methyl, then an ethyl, then heat in acid. Find the product.",
         [o("p", p, "3-methylpentan-2-one", "Both groups go on the central carbon. Hydrolysis and loss of CO₂ leave a methyl ketone with both on C3."),
          o("one", "CCCC(C)=O", "pentan-2-one", "Pentan-2-one keeps only the ethyl. The methyl went on the same carbon, so it stays too."),
          o("est", mid, "ethyl 2-acetyl-2-methylbutanoate", "This is the ester before the acid and heat, which remove the ester carbon by hydrolysis and decarboxylation.")],
         [p], "p", "Two alkylations go on the same central carbon, because it has two acidic H. Hydrolysis and decarboxylation then leave the ketone.", prov("Rule H twice, then Rule M", CH_ALPHA, SN2_CONV),
         lead(ACAC_ESTER, "ethyl 3-oxobutanoate", "NaOEt, CH₃I; NaOEt, CH₃CH₂Br; H₃O⁺, heat"), level=2, concepts=ALK, convention=SN2_CONV)

    t = canon("CC(=O)CCC(C)C")
    opts = {"iso": "CC(C)CBr", "tbu": "CC(C)(C)Br", "ipr": "CC(C)Br", "bu": "CCCCBr"}
    ask(node, "u9-aa-iso", "You want 5-methylhexan-2-one by the acetoacetic route. Work back to the halide.",
        [("iso", "1-Bromo-2-methylpropane", "Cut the bond to C3 of the ketone. The piece on it is CH₂CH(CH₃)₂, a primary halide that does SN2 well."),
         ("tbu", "2-Bromo-2-methylpropane", "A tertiary halide eliminates instead of doing SN2. Its skeleton would give 4,4-dimethylpentan-2-one anyway."),
         ("ipr", "2-Bromopropane", "2-Bromopropane gives 4-methylpentan-2-one, one CH₂ short."),
         ("bu", "1-Bromobutane", "1-Bromobutane gives heptan-2-one, an unbranched chain.")],
        {k: canon(malonic([h], ACAC_ESTER)[1]) == t and halide_class(h) in ("methyl", "primary") for k, h in opts.items()}, True, "iso",
        "C3 of the methyl ketone is the carbon that did the SN2. The group on it is the halide's carbon chain.", prov("acetoacetic route run for each option", CH_ALPHA, SN2_CONV),
        lead(t, "5-methylhexan-2-one", "the target"), level=2, concepts=ALK + SYN, convention=SN2_CONV)


def l2_michael() -> None:
    node = "u9-michael"
    p = michael(ACAC_ESTER, S["chxenone"])
    pick(node, "u9-mi-chxenone", "With NaOEt, ethyl acetoacetate adds to cyclohex-2-en-1-one. Pick the ring carbon.",
         [o("p", p, "ethyl 3-oxo-2-(3-oxocyclohexyl)butanoate", "The central carbon of the β-keto ester adds to C3 of the enone, the β-carbon. The ring keeps its C=O."),
          o("12", "CCOC(=O)C(C(C)=O)C1(O)C=CCCC1", "ethyl 2-(1-hydroxycyclohex-2-en-1-yl)-3-oxobutanoate", "That is 1,2-addition to the ring C=O, whereas a stabilized enolate adds 1,4.", text="The ring alcohol from 1,2-addition"),
          o("alpha", "CCOC(=O)C(C(C)=O)C1CCCCC1=O", "ethyl 3-oxo-2-(2-oxocyclohexyl)butanoate", "C2 is the α-carbon, but the β-carbon is the electrophilic end.")],
         [p], "p", "In a cyclic enone, C3 is the β-carbon of the C=C-C=O. A Michael donor adds there.", prov("Rule K", CH_COND, CONJ_CONV),
         pair(named(ACAC_ESTER, "ethyl 3-oxobutanoate"), named(S["chxenone"], "cyclohex-2-en-1-one")), level=2, concepts=CONJ, convention=CONJ_CONV)

    m = michael(MALONATE, S["mvk"])
    p = hydrolyse_decarb(m)
    pick(node, "u9-mi-acid", "Diethyl malonate and but-3-en-2-one get NaOEt, then H₃O⁺ and heat. Give the product.",
         [o("p", p, "5-oxohexanoic acid", "Michael addition first, then both esters hydrolyse and one CO₂H leaves, as in the malonic ester route."),
          o("m", m, "diethyl 2-(3-oxobutyl)propanedioate", "This is the Michael product before hot acid. Hydrolysis and loss of CO₂ follow."),
          o("di", "CC(=O)CCC(C(=O)O)C(=O)O", "2-(3-oxobutyl)propanedioic acid", "Heat removes one CO₂H from a carbon that holds two.")],
         [p], "p", "Michael, then the malonic ester ending. Hot acid hydrolyses both esters, and one CO₂H leaves because two sit on the same carbon.", prov("Rule K, then Rule M", CH_COND, CONJ_CONV),
         pair(named(MALONATE, "diethyl propanedioate"), named(S["mvk"], "but-3-en-2-one")), level=2, concepts=CONJ + ALK, convention=CONJ_CONV)


def l2_cuprate() -> None:
    node = "u9-cuprate"
    c = conj_add(S["chxenone"], "[*]C")
    # The enolate the cuprate leaves sits on the old alpha carbon: the one between the C=O and the carbon that took CH3.
    a = match_one(c, "[CX4;!H0]([CX3]=[OX1])[CX4;H1][CH3]")[0]
    p = alkylate(c, a, S["mei"])
    pick(node, "u9-cu-trap", "Cyclohex-2-en-1-one gets (CH₃)₂CuLi, then CH₃I. Show where each methyl lands.",
         [o("p", p, "2,3-dimethylcyclohexan-1-one", "The cuprate puts CH₃ on C3 and leaves an enolate on C2. That enolate attacks CH₃I, so the second methyl lands on C2."),
          o("one", c, "3-methylcyclohexan-1-one", "That is the product after water. Here CH₃I traps the enolate instead of a proton."),
          o("other", "CC1CCC(C)C(=O)C1", "2,5-dimethylcyclohexan-1-one", "That methylates the other α-carbon. The enolate the cuprate leaves sits at C2, beside C3.")],
         [p], "p", "Until water goes in, the enolate left by a 1,4-addition is still a nucleophile at C2. An alkyl halide added then can trap it.",
         prov("Rule K, then Rule H at the enolate carbon Rule K leaves", CH_CONJ, CONJ_CONV),
         lead(S["chxenone"], "cyclohex-2-en-1-one", "(CH₃)₂CuLi, then CH₃I"), level=2, concepts=CONJ + ALK, convention=CONJ_CONV)


def l2_robinson() -> None:
    node = "u9-robinson"
    m, p, size = robinson("O=C1CCCC1")
    pick(node, "u9-rob-c5", "Heat cyclopentanone and but-3-en-2-one with base. Find the annulation product.",
         [o("p", p, "1,2,3,6,7,7a-hexahydro-5H-inden-5-one", "Michael addition first, then the new chain's methyl attacks the ring C=O and closes a six-membered ring. Water leaves last.", text="The fused bicyclic enone"),
          o("m", m, "2-(3-oxobutyl)cyclopentan-1-one", "The open-chain diketone is the Michael product only, but heat with base carries on to the ring.", text="The open-chain diketone"),
          o("cond", "CC(=O)C=C1CCCC1", "1-cyclopentylidenepropan-2-one", "That is a plain aldol condensation, with no conjugate addition.", text="A cyclopentylidene ketone")],
         [p] if p else None, "p", "Whatever ring you start on, the Michael step makes a 1,5-diketone. The ring the annulation adds is six-membered every time.",
         prov("Rule K then the intramolecular aldol, ring size by RDKit, then E1cb", CH_COND, ROB_CONV),
         pair(named("O=C1CCCC1", "cyclopentanone"), named(S["mvk"], "but-3-en-2-one")), level=2, concepts=CONJ + ALDOL, convention=ROB_CONV)


def l2_retro() -> None:
    node = "u9-retro"
    t = canon("CC(=O)CCc1ccccc1")
    routes = {"aa": canon(malonic([S["bnbr"]], ACAC_ESTER)[1]), "mal": canon(malonic([S["bnbr"]])[1]),
              "ald": canon(condensed(aldol_one(S["acetone"], S["phcho"])) or "C")}
    ask(node, "u9-re-route", "4-Phenylbutan-2-one is the target. Choose the route that makes it.",
        [("aa", "Acetoacetic ester, NaOEt, PhCH₂Br, H₃O⁺, heat", "The benzyl goes on the central carbon, then the ester carbon leaves as CO₂. What remains is CH₃C(=O)CH₂CH₂Ph."),
         ("mal", "Malonic ester, NaOEt, PhCH₂Br, H₃O⁺, heat", "The alkylation is the same, but the malonic route ends at a carboxylic acid, 3-phenylpropanoic acid."),
         ("ald", "Propan-2-one, benzaldehyde, NaOH, heat", "Propan-2-one and benzaldehyde give 4-phenylbut-3-en-2-one, which still has its C=C.")],
        {k: v == t for k, v in routes.items()}, True, "aa",
        "Each route keeps the C=O that is not lost as CO₂. A methyl ketone target points to acetoacetic, and an acid target to malonic.", prov("each route run forward", CH_COND, SN2_CONV),
        lead(t, "4-phenylbutan-2-one", "the target"), level=2, concepts=SYN + ALK, convention=SN2_CONV)

    t = canon("CCC1CCCCC1=O")
    routes = {"lda": canon(alkylated(S["chx"], "kinetic", S["etbr"]) or "C"), "cu": canon(conj_add(S["chxenone"], "[*]CC")),
              "ald": canon(condensed(aldol_one(S["chx"], S["acetal"])) or "C")}
    ask(node, "u9-re-ethyl", "Find the route that makes 2-ethylcyclohexan-1-one.",
        [("lda", "Cyclohexanone, LDA, then CH₃CH₂Br", "The enolate's α-carbon attacks bromoethane, so the ethyl lands on C2."),
         ("cu", "Cyclohexenone, (CH₃CH₂)₂CuLi, then H₂O", "The cuprate adds at the β-carbon, so that gives 3-ethylcyclohexan-1-one."),
         ("ald", "Cyclohexanone, ethanal, NaOH, heat", "An aldol with ethanal condenses to 2-ethylidenecyclohexan-1-one, where the C=C is still there.")],
        {k: v == t for k, v in routes.items()}, True, "lda",
        "Which carbon the new group lands on picks the route. Alkylating an enolate puts it on the α-carbon, while a cuprate puts it on the β-carbon.", prov("each route run forward", CH_COND, SN2_CONV),
        lead(t, "2-ethylcyclohexan-1-one", "the target"), level=2, concepts=SYN + ALK, convention=SN2_CONV)


def level_two() -> None:
    l2_tautomer()
    l2_pka()
    l2_enolate_res()
    l2_kvt()
    l2_halo_acid()
    l2_halo_base()
    l2_aldol()
    l2_aldol_cond()
    l2_crossed()
    l2_intra()
    l2_claisen()
    l2_dieckmann()
    l2_crossed_claisen()
    l2_alkylation()
    l2_malonic()
    l2_acetoacetic()
    l2_michael()
    l2_cuprate()
    l2_robinson()
    l2_retro()


def build() -> None:
    node_tautomer()
    node_pka()
    node_enolate_res()
    node_kvt()
    node_halo_acid()
    node_halo_base()
    node_aldol()
    node_aldol_cond()
    node_crossed()
    node_intra()
    node_claisen()
    node_dieckmann()
    node_crossed_claisen()
    node_feasible()
    node_alkylation()
    node_malonic()
    node_acetoacetic()
    node_michael()
    node_cuprate()
    node_robinson()
    node_retro()
    level_two()
    node_haloform()
    node_stork()
    node_mannich()
    node_knoevenagel()
    node_reformatsky()
    node_directed()
    # 5 Dec 2026 (orgo2-dec04, piece units-8-9): the enolate worked example and drawing, the directed aldol drawing
    # and the chosen exam (scripts/u9_dec04.py). Before the quizzes, so the quiz molecule check sees them.
    import u9_dec04
    u9_dec04.build_all(sys.modules[__name__])
    quizzes()
    u9_dec04.finish(sys.modules[__name__])
    check_names()
    for node, entries in POOLS.items():
        if not 6 <= len(entries) <= 12:
            fail(f"{node}: {len(entries)} items, outside 6 to 12")
    for slot in range(4):
        share = CORRECT_INDEX.count(slot) / max(1, len(CORRECT_INDEX))
        if share > 0.5:
            fail(f"{share:.0%} of MCQs put the answer in slot {slot}")


HEADER = '''/**
 * Unit 9 (enols and enolates, alpha-carbon chemistry) problem pools, a DRAFT.
 * GENERATED by scripts/u9_pools.py. Do not edit by hand: edit the specs in the
 * script and rerun it.
 *
 * EVERY ENTRY IS A DRAFT (`placeholder: true`) for the owner's review, never
 * presented as done. Each answer was derived by the script (graph edits for
 * enols, enolates, alpha halogenation, the haloform cut, aldol, E1cb,
 * Claisen, Dieckmann, alkylation, malonic and acetoacetic routes, conjugate
 * addition, enamines, Mannich and Reformatsky; pKa from the course table in
 * packages/curriculum/src/pka.ts; RDKit resonance forms, ring sizes,
 * hybridization and atom balance; every name read back by OPSIN), and the
 * script refuses to write this file when an authored key disagrees with what
 * it derived. Where an answer rests on an authored convention RDKit cannot
 * check (kinetic against thermodynamic enolates, acid against base
 * halogenation, which ring sizes win, which reagents add 1,4), the entry's
 * provenance says so.
 *
 * Every pool in U9_POOLS is a LESSON pool: MCQs join the node's recognise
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
    return body.replace('"u5-pool"', '"u9-pool"')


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
    out += emit_table("U9_POOLS", list(POOLS), "/** Lesson pools keyed by map node id (beats/practice/pools.ts). */")
    import u9_dec04
    out.append("/** The unit exam's sources, one list per stage, in lists beats/practice/pools.ts interleaves (UNIT-9-PLAN; scripts/u9_dec04.py). */")
    out.append("export const U9_EXAM_SOURCES: readonly (readonly string[])[] = Object.freeze(" + ts(u9_dec04.EXAM_SOURCES) + ");" + chr(10))
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U9_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. All or nothing per beat. */")
    out.append("export const U9_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U9_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORT_FIGURES) + ";\n")
    return "\n".join(out)


def reset() -> None:
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES):
        seq.clear()
    IDS.clear()


def report_disagreements() -> None:
    """Where RDKit's own model and the course convention could part ways, printed for the owner report."""
    # RDKit's tautomer canonicaliser against the course's "keto form wins" for a 1,3-dicarbonyl.
    acac = keto_form("CC(=O)C=C(C)O")
    print(f"RDKit canonical tautomer of pentane-2,4-dione's enol: {acac}"
          + ("" if canon(acac) == canon(S["acac"]) else "  DISAGREES with the diketone the course draws"))
    # Gasteiger charge on the two alpha carbons of 2-methylcyclohexanone, for the kinetic site.
    m = Chem.AddHs(mol(S["mechx"]))
    rdPartialCharges.ComputeGasteigerCharges(m)
    for a, c, _ in alpha_sites(S["mechx"]):
        print(f"2-methylcyclohexanone alpha C{a}: {h_on(S['mechx'], a)} H, Gasteiger {m.GetAtomWithIdx(a).GetDoubleProp('_GasteigerCharge'):.4f}")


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
