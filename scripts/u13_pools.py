"""
Unit 13 (carbohydrates) problem pools, a DRAFT, derived with RDKit.

Run:     python scripts/u13_pools.py
Writes:  src/game/content/u13/pools.ts (never edit it by hand: edit the specs
         below and rerun).
         Also src/game/content/u13/ringClosing.ts and hintLadders.ts (14 Dec
         2026): the ring-closing hint animation's frames and the reworded
         question each ring question shows on the first Hint press, both made
         in scripts/u13_ring_closing.py.

Built 1 Dec 2026 from documentation/unit-plans/UNIT-13-PLAN.md. The figure,
naming, entry and emit basics are copied unchanged from scripts/u10_pools.py
(the newest unit generator). Every entry is `placeholder: true`.

DRAWINGS (5 Dec 2026, owner default Q10). Stage A and the Kiliani-Fischer
and Wohl side quests draw open chains as Fischer projections; u13-anomers, two
quiz B items and u13-periodic draw rings as Haworth projections. Each
projection is a 3-D model RDKit reads back as the sugar
(scripts/u13_projections.py), then checked against rules D and A here. Every
other drawing is a skeletal structure with wedges, made by RDKit.

HELD FOR OWNER QUESTION 10 (1 Dec 2026), RELEASED 5 Dec 2026. Q10 is
"renderer" now, so u13-fischer, u13-anomers and u13-quiz-a are built on the
projections above. Q10 = None holds them again.

THE MODEL. Each rule below is a graph edit or a computed property. The script
never types a product, a label or a count.

N. Numbering: the carbon chain is walked from the end nearest a C=O carbon.
S. Stereocenters and R/S: RDKit's CIP labeler.
D. D or L: the stereocenter farthest from the C=O is cut out with its
   neighbors and rebuilt as glyceraldehyde; R there is D (OpenStax 25.3 names
   (R)-glyceraldehyde as D). The run also checks that every D sugar it draws
   has R at that center, which is what the lesson tells the student.
C. Ring closure: an OH oxygen bonds to the C=O carbon and the C=O becomes
   C-OH (a hemiacetal). Ring size is RDKit's ring count. Both anomers are
   enumerated at the new stereocenter.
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
M. Meso: a molecule with stereocenters whose mirror image is itself.

Names. Every drawn structure is named, and OPSIN must read the name back as
exactly the drawing. Starting sugars are built FROM their OPSIN names.

SOURCES. OpenStax Organic Chemistry (CC BY-NC-SA 4.0) ch. 25, sections 25.2,
25.3, 25.5 and 25.6, read on 1 Dec 2026 to check each rule an item states.
No wording or problem was copied. Each entry's provenance names its section.

QUIZZES. u13-quiz-a, -b and -c close the plan's three sections (overview
question 4), built 1 Dec 2026 in Unit 1's quiz shape: see quiz_a below.

ADDED 5 Dec 2026 (scripts/u13_dec04.py). u13-periodic, on a sugar rule from
Jackson and Hudson (J. Am. Chem. Soc. 1937, 59, 994) and Bobbitt's review
(Adv. Carbohydr. Chem. 1956, 11, 1); OpenStax ch. 25 has none. The five side
quests: u13-protect, u13-tests, u13-kiliani, u13-wohl (Wohl only, no Ruff),
u13-osazone (E. Fischer, Ber. 1884, 17, 579). Quiz C still asks nothing on
periodic acid or the side quests.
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
# 5 Dec 2026 (orgo2-dec04, piece units-10-13): the owner default is "renderer": Fischer and Haworth projections, as
# McMurry draws them, each derived from a 3-D model RDKit reads back (scripts/u13_projections.py). Stage A and
# u13-anomers are built on them.
Q10: str | None = "renderer"
HELD = () if Q10 in ("wedges", "renderer") else ("u13-fischer", "u13-anomers", "u13-quiz-a")
# Which drawing named() makes for a sugar while a node is built: None (skeletal with wedges), "fischer" (an open
# chain as a Fischer projection) or "haworth" (a ring as a Haworth projection, an open chain as Fischer).
PROJECTION: str | None = None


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

# Label geometry for figure(), in viewBox units, for the size 13 semibold letters StructureFigure.tsx draws.
LETTER_HALF_W = 4.8   # half the width of one capital letter (an O is about 9.6 wide)
LETTER_HALF_H = 4.8   # half its height
UPRIGHT = 0.34        # a bond within about 20 degrees of straight up or down counts as vertical
# ONE GAP FOR EVERY LABEL (owner, 13 Dec 2026, second note: some OH sat too far from their bond). Every bond end
# stops with exactly this much air between its ink and the letter it points at, whether it is a line, a double
# bond, a wedge or a hash. The ink is what StructureFigure.tsx draws: a line's round cap, a wedge's wide end.
LABEL_GAP = 2.0
LINE_HALF = 1.3       # half a bond line's width (STROKE 2.6 in StructureFigure.tsx)
DOUBLE_OFF = 3.1      # how far each line of a centered double bond sits from the bond's axis
WEDGE_HALF = 3.4      # half the width of a wedge's or hash's wide end (figures.ts)
SEEN_BOND = 7.5       # the least bond left showing in front of a lettered end atom
PUSH_MAX = 6.0        # the most a lettered end atom is moved out along its bond to keep that much showing
# Carbon numbers (owner, 13 Dec 2026): a small number beside each chain or ring carbon.
NUMBER_SIZE = 7
NUMBER_CLEAR = 1.0    # the least air between a number and any bond, wedge or label
NUMBER_TONE = "number"  # the label kind StructureFigure.tsx draws in the sky-blue number ink


# trim_for's answers, kept between figures: the same letter met from the same direction needs the same trim.
_TRIMS: dict[tuple, float] = {}


def _ellipse(cx: float, cy: float, half_w: float, half_h: float) -> list[tuple[float, float]]:
    """Points round one letter, which is treated as an ellipse."""
    return [(cx + half_w * math.cos(k * math.pi / 36), cy + half_h * math.sin(k * math.pi / 36)) for k in range(72)]


def _letters_of(lab: dict) -> list[list[tuple[float, float]]]:
    """One outline per full-size letter of a label, where StructureFigure.tsx draws it (subscripts are skipped)."""
    size = lab.get("size", 15)
    w = LETTER_HALF_W * 2 * size / 13
    chars = []
    t = lab["t"]
    k = 0
    while k < len(t):
        if t[k] in "_^":
            chars.append(0.68)
            k += 2
        else:
            chars.append(1.0)
            k += 1
    total = sum(w * c for c in chars)
    x = lab["x"] if lab.get("anchor") == "start" else lab["x"] - total if lab.get("anchor") == "end" else lab["x"] - total / 2
    out = []
    for c in chars:
        if c == 1.0:
            out.append(_ellipse(x + w / 2, lab["y"] - 4.7 * size / 13, w / 2, LETTER_HALF_H * size / 13))
        x += w * c
    return out


def _bond_end_ink(x: float, y: float, ux: float, uy: float, kind: str) -> list[tuple[float, float, float]]:
    """The ink at a bond's end (x, y) as circles (x, y, radius). (ux, uy) is the bond's direction."""
    nx, ny = -uy, ux
    if kind == "stereo":  # the wide end of a wedge or a hash's last rung
        return [(x, y, 0.6), (x + nx * WEDGE_HALF, y + ny * WEDGE_HALF, 0.6), (x - nx * WEDGE_HALF, y - ny * WEDGE_HALF, 0.6)]
    if kind == "double":
        return [(x + nx * DOUBLE_OFF, y + ny * DOUBLE_OFF, LINE_HALF), (x - nx * DOUBLE_OFF, y - ny * DOUBLE_OFF, LINE_HALF),
                (x, y, LINE_HALF)]
    return [(x, y, LINE_HALF)]


def _ink_gap(ink: list[tuple[float, float, float]], outlines: list[list[tuple[float, float]]]) -> float:
    """The air between a bond end's ink and the nearest letter outline (below zero: they overlap)."""
    best = 1e9
    for (x, y, r) in ink:
        for pts in outlines:
            cx = sum(q[0] for q in pts) / len(pts)
            cy = sum(q[1] for q in pts) / len(pts)
            d = min(math.hypot(x - qx, y - qy) for qx, qy in pts)
            # inside the letter: the distance counts as negative
            hw = max(abs(q[0] - cx) for q in pts)
            hh = max(abs(q[1] - cy) for q in pts)
            if ((x - cx) / hw) ** 2 + ((y - cy) / hh) ** 2 < 1:
                d = -d
            best = min(best, d - r)
    return best


def _seg_dist(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    """Distance from a point to a line segment."""
    dx, dy = x2 - x1, y2 - y1
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / L2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def _label_rect(lab: dict) -> tuple[float, float, float, float]:
    """The box a label's letters fill: (left, top, right, bottom)."""
    size = lab.get("size", 15)
    width = sum((0.68 if lv else 1.0) for lv in _levels(lab["t"])) * LETTER_HALF_W * 2 * size / 13
    left = lab["x"] if lab.get("anchor") == "start" else lab["x"] - width if lab.get("anchor") == "end" else lab["x"] - width / 2
    return (left, lab["y"] - 0.74 * size, left + width, lab["y"] + (0.2 * size if "_" in lab["t"] else 0.02 * size))


def _levels(t: str) -> list[int]:
    """For each visible character of a label: 0 on the line, 1 for a subscript or superscript."""
    out = []
    k = 0
    while k < len(t):
        if t[k] in "_^":
            out.append(1)
            k += 2
        else:
            out.append(0)
            k += 1
    return out


def number_clearance(fig: dict, lab: dict, side_doubles: bool = True) -> float:
    """The least air between one carbon number and every bond, wedge and other label of its figure.
    `side_doubles` is False for a Fischer or Haworth projection: no bond end meets its double bond, so
    StructureFigure.tsx always draws that bond's two lines centered and never to one side."""
    left, top, right, bottom = _label_rect(lab)
    corners = [(left, top), (right, top), (left, bottom), (right, bottom), ((left + right) / 2, (top + bottom) / 2),
               ((left + right) / 2, top), ((left + right) / 2, bottom), (left, (top + bottom) / 2), (right, (top + bottom) / 2)]
    best = 1e9
    for b in fig.get("bonds", []):
        x1, y1, x2, y2 = b["x1"], b["y1"], b["x2"], b["y2"]
        L = math.hypot(x2 - x1, y2 - y1) or 1.0
        nx, ny = -(y2 - y1) / L, (x2 - x1) / L
        if b.get("stereo"):
            # a wedge or hash is a triangle: narrow at (x1, y1), WEDGE_HALF wide at (x2, y2)
            edges = [((x1, y1), (x2 + nx * WEDGE_HALF, y2 + ny * WEDGE_HALF)), ((x1, y1), (x2 - nx * WEDGE_HALF, y2 - ny * WEDGE_HALF)),
                     ((x2 + nx * WEDGE_HALF, y2 + ny * WEDGE_HALF), (x2 - nx * WEDGE_HALF, y2 - ny * WEDGE_HALF)), ((x1, y1), (x2, y2))]
            half = 0.8
        elif b.get("order", 1) > 1:
            # the second line may be drawn to either side (StructureFigure.tsx SIDE_GAP 5.4), so both are kept clear
            edges = [((x1 + nx * o, y1 + ny * o), (x2 + nx * o, y2 + ny * o))
                     for o in ((0.0, 5.4, -5.4) if side_doubles else (DOUBLE_OFF, -DOUBLE_OFF))]
            half = LINE_HALF
        else:
            edges = [((x1, y1), (x2, y2))]
            half = LINE_HALF * (2 if b.get("bold") else 1)
        for (ax, ay), (bx, by) in edges:
            best = min(best, min(_seg_dist(px, py, ax, ay, bx, by) for px, py in corners) - half)
            # a bond end inside the number's box
            for ex, ey in ((ax, ay), (bx, by)):
                if left <= ex <= right and top <= ey <= bottom:
                    best = min(best, -half)
    for other in fig.get("labels", []):
        if other is lab:
            continue
        l2, t2, r2, b2 = _label_rect(other)
        gx = max(l2 - right, left - r2, 0.0)
        gy = max(t2 - bottom, top - b2, 0.0)
        best = min(best, math.hypot(gx, gy) if (gx or gy) else -1.0)
    for r in fig.get("rings", []):
        d = min(abs(math.hypot(px - r["x"], py - r["y"]) - r["r"]) for px, py in corners)
        best = min(best, d - 0.9)
    return best


def check_numbers(fig: dict, what: str, side_doubles: bool = True) -> None:
    """Refuses a figure whose carbon number touches a bond, a wedge or another label, or leaves the drawing."""
    for lab in fig.get("labels", []):
        if lab.get("tone") != NUMBER_TONE:
            continue
        got = number_clearance(fig, lab, side_doubles)
        if got < NUMBER_CLEAR - 0.05:
            fail(f"figure {what}: carbon number {lab['t']} has {got:.2f} of air, under {NUMBER_CLEAR}")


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


def figure(smi: str, marks: list[int] | None = None, h_on: list[int] | None = None,
           atoms: dict[int, tuple[float, float]] | None = None,
           wedges: dict[tuple[int, int], str] | None = None) -> dict:
    """
    A skeletal drawing in Unit 1's format. Off-ring heteroatoms are condensed
    with their H count (OH, NH_2); charges sit beside their atom; `marks`
    circles atoms; `h_on` draws one explicit H on each listed carbon (the
    sigma complex's sp3 C-H is the point of an arenium question).
    `atoms`, when given, is filled with where each atom of mol(smi) was drawn
    (atom index -> x, y in the drawing's own units), for a tap-the-atom
    question (tap_visual below).
    `wedges`, when given, is filled with every wedge or hash the drawing made:
    (stereocenter atom, other atom) -> "wedge" or "hash", for the ring-closing
    animation (scripts/u13_ring_closing.py), which draws the same bonds itself.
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

    def at0(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H_FIG / 2 + 2 + (pts[i][1] - cy) * scale)

    def bond_kind(b: Chem.Bond) -> str:
        """How a bond's end is inked: "stereo" (a wedge or hash), "double" or "line"."""
        if b.GetBondDir() in (Chem.BondDir.BEGINWEDGE, Chem.BondDir.BEGINDASH):
            return "stereo"
        return "double" if b.GetBondTypeAsDouble() > 1 else "line"

    def letter_at(i: int, x: float, y: float, upright: bool, leftward: bool) -> list[list[tuple[float, float]]]:
        """The outline of the letters drawn for lettered atom i if it sat at (x, y). An end atom with H (OH)
        keeps its heavy letter on the atom, so that one letter is all a bond can meet."""
        a = m.GetAtomWithIdx(i)
        hs = a.GetTotalNumHs()
        if a.GetDegree() == 1 and hs:
            return [_ellipse(x, y + 0.3, LETTER_HALF_W, LETTER_HALF_H)]
        chars = len(a.GetSymbol()) + (1 if hs else 0)
        return [_ellipse(x + (2 * k - chars + 1) * LETTER_HALF_W, y + 0.3, LETTER_HALF_W, LETTER_HALF_H) for k in range(chars)]

    def trim_for(i: int, ux: float, uy: float, kind: str) -> float:
        """How far from lettered atom i a bond arriving along (ux, uy) stops, so LABEL_GAP of air is left between
        the bond's ink and the letter. Found by bisection, because a wedge's wide end and a round letter have no
        tidy formula."""
        a_ = m.GetAtomWithIdx(i)
        key = (a_.GetSymbol(), a_.GetTotalNumHs(), a_.GetDegree() == 1, round(ux, 3), round(uy, 3), kind)
        if key in _TRIMS:
            return _TRIMS[key]
        outline = letter_at(i, 0.0, 0.0, False, False)
        lo, hi = 0.0, 30.0
        for _ in range(30):
            mid = (lo + hi) / 2
            if _ink_gap(_bond_end_ink(-ux * mid, -uy * mid, ux, uy, kind), outline) < LABEL_GAP:
                lo = mid
            else:
                hi = mid
        _TRIMS[key] = hi
        return hi

    # SPREAD THE LETTERS OUT (owner, 13 Dec 2026: OH labels sat on their wedges, dashes and lines). A lettered atom
    # at the end of one bond (OH, =O, NH2) is moved out along that bond, just far enough that SEEN_BOND of the
    # bond still shows once it has stopped LABEL_GAP short of the letter. Only the drawing moves, never the molecule.
    pushed: dict[int, tuple[float, float]] = {}
    for a in m.GetAtoms():
        if a.GetSymbol() == "C" or a.GetDegree() != 1:
            continue
        nb = a.GetNeighbors()[0].GetIdx()
        (ax, ay), (bx, by) = at0(a.GetIdx()), at0(nb)
        d = math.hypot(ax - bx, ay - by) or 1.0
        ux, uy = (ax - bx) / d, (ay - by) / d
        need = trim_for(a.GetIdx(), ux, uy, bond_kind(m.GetBondBetweenAtoms(a.GetIdx(), nb))) + SEEN_BOND - d
        push = max(0.0, min(PUSH_MAX, need))
        pushed[a.GetIdx()] = (ax + ux * push, ay + uy * push)

    def at(i: int) -> tuple[float, float]:
        """Where atom i is drawn, in viewBox units (after the end push above)."""
        return pushed.get(i) or at0(i)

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

    labeled = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() != "C"}

    def side_of(i: int) -> str:
        """Which way a lettered end atom's H trails: "start" (OH, the H runs right), "end" (HO, the H runs left)
        or "middle" (no H to place, or the atom sits inside a chain or ring). The heavy-atom letter always sits
        on the atom, so the bond meets the O and the H is on the far side of it."""
        a = m.GetAtomWithIdx(i)
        seen = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() not in hidden]
        if a.GetTotalNumHs() == 0 or len(seen) != 1:
            return "middle"
        (x, y), (nx_, ny_) = at(i), at(seen[0])
        ux = (x - nx_) / (math.hypot(x - nx_, y - ny_) or 1.0)
        # a bond arriving from the right puts the H on the left; from the left, or straight up or down, on the right
        return "end" if ux < -UPRIGHT else "start"

    bonds = []
    for b in m.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        if i in hidden or j in hidden:
            continue
        (x1, y1), (x2, y2) = at(i), at(j)
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        ux, uy = dx / length, dy / length
        direction = b.GetBondDir()
        stereo = direction in (Chem.BondDir.BEGINWEDGE, Chem.BondDir.BEGINDASH)
        # Each lettered end stops LABEL_GAP short of its letter. Only a bond too short to survive that (two labels
        # close together, S=O in a crowded sulfonate) trims less, so it never vanishes.
        kind = bond_kind(b)
        both_ends = i in labeled and j in labeled
        cap = length * (0.3 if both_ends else 0.7)
        if i in labeled:
            # the wide end of a wedge is at j, so the narrow begin end is inked like a line
            t = min(trim_for(i, -ux, -uy, "line" if kind == "stereo" else kind), cap)
            x1, y1 = x1 + ux * t, y1 + uy * t
        if j in labeled:
            t = min(trim_for(j, ux, uy, kind), cap)
            x2, y2 = x2 - ux * t, y2 - uy * t
        order = int(b.GetBondTypeAsDouble())
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        if order > 1:
            bond["order"] = order
        if stereo:
            # the narrow end sits on the stereocenter, which RDKit makes the bond's begin atom
            if m.GetAtomWithIdx(i).GetChiralTag() == Chem.ChiralType.CHI_UNSPECIFIED:
                fail(f"figure {smi}: a wedge does not start at a stereocenter")
            bond["stereo"] = "wedge" if direction == Chem.BondDir.BEGINWEDGE else "hash"
            if wedges is not None:
                wedges[(i, j)] = bond["stereo"]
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
        if i in labeled:
            x, y = at(i)
            hs = a.GetTotalNumHs()
            h = ("H" if hs else "") + (f"_{hs}" if hs > 1 else "")
            side = side_of(i)
            if side == "start":
                # OH: the text starts half a letter left of the atom, so the O is centered on it
                labels.append({"x": r1(x - LETTER_HALF_W), "y": r1(y + 5), "t": sym + h, "size": 13, "anchor": "start"})
            elif side == "end":
                # HO: the text ends half a letter right of the atom, so the O is centered on it
                labels.append({"x": r1(x + LETTER_HALF_W), "y": r1(y + 5), "t": h + sym, "size": 13, "anchor": "end"})
            else:
                labels.append({"x": r1(x), "y": r1(y + 5), "t": sym + h, "size": 13})
        mark = "+" if a.GetFormalCharge() > 0 else MINUS if a.GetFormalCharge() < 0 else None
        if mark is not None:
            if sym == "C":
                x, y = out(i, 8, theta)
            else:
                # the charge sits up and to the right of the letters, wherever the label's anchor put them
                x, y = at(i)
                last = labels[-1]
                width = 2 * LETTER_HALF_W * len(last["t"].replace("_", ""))
                right = last["x"] + (width if last.get("anchor") == "start" else 0 if last.get("anchor") == "end" else width / 2)
                x = right + 4 if last.get("anchor") else x + (9 if len(last["t"]) == 1 else 13)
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

    # CARBON NUMBERS (owner, 13 Dec 2026: "the stem says C1 and the student does not remember the numbering").
    # Each chain or ring carbon gets its number from carbon_numbers (rule N), set in the widest free gap beside the
    # atom. Several spots are tried, nearest first, and the first with NUMBER_CLEAR of air all round is kept.
    placed: list[dict] = []
    crowded = False
    for i, n in sorted(carbon_numbers(smi).items(), key=lambda kv: kv[1]):
        x, y = at(i)
        nbr = sorted(math.atan2(ny_ - y, nx_ - x) for nx_, ny_ in (at(q.GetIdx()) for q in m.GetAtomWithIdx(i).GetNeighbors()))
        gaps = sorted((((nbr[(k + 1) % len(nbr)] - nbr[k]) % (2 * math.pi) or 2 * math.pi, nbr[k]) for k in range(len(nbr))), reverse=True)
        spots = []
        for dist in (6.5, 7.5, 8.5, 10.0, 12.0):
            for width, start in gaps:
                for frac in (0.5, 0.35, 0.65, 0.25, 0.75):
                    spots.append((dist, start + width * frac))
        best = None
        for dist, theta in spots:
            lab = {"x": r1(x + math.cos(theta) * dist), "y": r1(y + math.sin(theta) * dist + 0.36 * NUMBER_SIZE), "t": str(n),
                   "size": NUMBER_SIZE, "tone": NUMBER_TONE}
            if not (3 <= lab["x"] <= W - 3 and 7 <= lab["y"] <= H_FIG - 1):
                continue
            trial = {**fig, "labels": fig.get("labels", []) + placed + [lab]}
            got = number_clearance(trial, lab)
            if got >= NUMBER_CLEAR:
                best = lab
                break
        if best is None:
            crowded = True
            break
        placed.append(best)
    # All or nothing: a drawing too crowded to number every carbon cleanly (a pentaacetate) carries no numbers,
    # because a half-numbered chain misleads. mcq() lists the question if its words needed them.
    if placed and not crowded:
        fig["labels"] = fig.get("labels", []) + placed
    check_numbers(fig, smi)
    check_bounds(fig, smi)
    if atoms is not None:
        # the same at() every bond and label above was drawn from; hydrogens added for a wedge are left out
        atoms.update({i: at(i) for i in range(base.GetNumAtoms()) if i not in hidden})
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


def lint_copy(where: str, text: str, cap: int | None = None, question: bool = False) -> None:
    """Checks one authored string. `question` is for an MCQ prompt (owner, 13 Dec 2026): it must be ONE question,
    ending in its only question mark, with no "Pick ..." instruction. Every other string may not ask anything."""
    if cap is not None and len(text) > cap:
        fail(f"{where}: {len(text)} characters, over {cap}: {text}")
    if question:
        if text.count("?") != 1 or not text.endswith("?"):
            fail(f"{where}: an MCQ prompt is one question, ending in its only question mark: {text}")
        if re.search(r"\b[Pp]ick\b", text):
            fail(f"{where}: an MCQ prompt asks its question, with no Pick instruction: {text}")
        if "C=O" in text:
            fail(f"{where}: say carbonyl in a prompt: {text}")
    elif "?" in text:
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


def named(smi: str, name: str, caption: str | None = None, check: bool = True,
          atoms: dict[int, tuple[float, float]] | None = None, **kw) -> dict:
    """One captioned drawing. `atoms`, when given, is filled with where each atom of mol(smi) was drawn."""
    if check:
        check_name(smi, name, caption or name)
    if PROJECTION is not None and not kw and not COLLECT:
        fig = projected(smi, atoms)
        if fig is not None:
            return {"figure": fig, "name": caption or name}
    return {"figure": figure(smi, atoms=atoms, **kw), "name": caption or name}


def projected(smi: str, atoms: dict[int, tuple[float, float]] | None = None) -> dict | None:
    """The Fischer or Haworth projection of a sugar (scripts/u13_projections.py), checked against rules D and A.
    None for a molecule that is not an open sugar chain (Fischer) or a sugar ring (Haworth).
    `atoms`, when given, is filled with where the projection drew each atom it places. The indices are mol(s)'s
    for the canonical s below, which is why tap_visual hands this a canonical SMILES."""
    import u13_projections as P
    s = canon(smi)
    m = mol(s)
    try:
        if m.GetRingInfo().NumRings() == 0:
            try:
                p = chain(s)
            except ValueError:  # not one carbon chain (formaldehyde, CO2): drawn skeletal
                return None
            if not stereo_positions(s):
                return None
            fig = P.fischer_figure(s, p, numbers=True, atoms=atoms)
            right = P.fischer_sides(s, p)
            far = far_position(s)
            if (dl(s) == "D") != (right.get(far) == "OH"):
                fail(f"{s}: rule D says {dl(s)}, and the Fischer drawing puts {right.get(far)} right at C{far}")
        elif PROJECTION == "haworth":
            fig = P.haworth_figure(s, numbers=carbon_numbers(s), clearance=lambda f, lab: number_clearance(f, lab, False),
                                   atoms=atoms)
            faces = P.haworth_faces(s)
            ch2 = [k for k, (u, d) in enumerate(faces) if "CH_2OH" in (u, d)]
            anom_up = faces[0][0] in ("OH", "OCH_3")
            ref = ch2[-1] if ch2 else None
            if ref is not None and ref != 0:
                ch2_up = faces[ref][0] == "CH_2OH"
                if can_open(s) and (dl(open_ring(s)) == "D") != ch2_up:
                    fail(f"{s}: a D sugar must put its CH2OH up in the Haworth drawing")
                if can_open(s) and (alpha_beta(s) == "beta") != (anom_up == ch2_up):
                    fail(f"{s}: rule A says {alpha_beta(s)}, and the Haworth drawing disagrees")
        else:
            return None
    except P.ProjectionError as exc:
        fail(f"projection of {s}: {exc}")
        return None
    check_numbers(fig, s, side_doubles=False)
    check_bounds(fig, s)
    return fig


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
    lint_copy(f"{id} prompt", prompt, CAPS["prompt"], question=True)
    lint_arith(f"{id} prompt", prompt)
    if brief is not None:
        lint_copy(f"{id} brief", brief, CAPS["brief"])
        lint_arith(f"{id} brief", brief)
    for o, t, w in options:
        lint_copy(f"{id} option {o}", t, CAPS["option"])
        lint_copy(f"{id} why {o}", w, CAPS["why"])
    lint_copy(f"{id} explanation", explanation)
    # A tap-the-atom question offers every sensible atom on the drawing, so it may run to TAP_MAX options.
    if not 3 <= len(options) <= (TAP_MAX if visual.get("atoms") else 4):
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
    # CARBON NUMBERS go on a question's drawings only when its words name a carbon by number (C1, C5): there the
    # student has to find that carbon. Elsewhere they would be clutter, so they are taken off again.
    words = " ".join([prompt, brief or "", explanation] + [t + " " + w for _, t, w in options])
    if visual.get("atoms") or re.search(r"\bC[1-9]\b|\bcarbon [1-9]\b", words):
        if not _has_numbers(visual) and not (tiles is not None and all(_has_numbers(t) for t in tiles.values())):
            UNNUMBERED.append(id)
    else:
        visual = _without_numbers(visual)
        tiles = None if tiles is None else {k: _without_numbers(t) for k, t in tiles.items()}
    if visual.get("atoms") and set(visual["atoms"]) != {o for o, _, _ in options}:
        fail(f"{id}: the atoms to tap {sorted(visual['atoms'])} do not match the options")
    if visual.get("numbering"):
        lint_copy(f"{id} numbering", visual["numbering"], CAPS["brief"])
    VISUALS[id] = visual
    if tiles is not None:
        if set(tiles) != set(ids):
            fail(f"{id}: tiles {sorted(tiles)} do not match options")
        TILES[id] = tiles
    if convention:
        CONVENTIONS[id] = convention


# Questions whose words name a carbon by number but whose drawings could not be numbered (rule N gives no single
# answer for an alditol, an acid, an osazone or a disaccharide). Printed at the end of a run for the owner.
UNNUMBERED: list[str] = []


def _has_numbers(obj) -> bool:
    """Does any figure inside this visual or tile carry a carbon number."""
    if isinstance(obj, dict):
        if any(isinstance(lab, dict) and lab.get("tone") == NUMBER_TONE for lab in obj.get("labels", []) or []):
            return True
        return any(_has_numbers(v) for v in obj.values())
    return isinstance(obj, list) and any(_has_numbers(v) for v in obj)


def _without_numbers(obj):
    """A copy of a visual or tile with every carbon number taken off (the original may be shared by other questions)."""
    if isinstance(obj, dict):
        out = {k: _without_numbers(v) for k, v in obj.items()}
        if isinstance(out.get("labels"), list):
            out["labels"] = [lab for lab in out["labels"] if not (isinstance(lab, dict) and lab.get("tone") == NUMBER_TONE)]
        return out
    if isinstance(obj, list):
        return [_without_numbers(v) for v in obj]
    return obj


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


def carbon_numbers(smi: str) -> dict[int, int]:
    """Rule N for a drawing: atom index -> carbon number, for the sugar backbone of `smi` (indices as mol(smi)
    gives them). The backbone is the run of carbons joined carbon to carbon that holds the carbonyl carbon, or
    in a ring the anomeric carbon, which IS the open chain's carbonyl carbon; it is numbered from the end nearer
    that carbon. So a ring keeps its open chain's numbers, and a methyl or acetyl group hung on an O is never
    numbered. Empty when the molecule gives no single answer (an alditol or an acid has no carbonyl to start
    from, a disaccharide has two anomeric carbons): nothing is numbered by guesswork."""
    if COLLECT:
        return {}
    m = mol(smi)
    roots = [c for c, _ in m.GetSubstructMatches(Chem.MolFromSmarts("[CX3;!$(C-[OX2])]=[OX1]"))]
    for a in m.GetAtoms():
        if a.GetSymbol() == "C" and a.IsInRing() and not a.GetIsAromatic():
            ring_o = [n for n in a.GetNeighbors() if n.GetSymbol() == "O" and n.IsInRing()
                      and m.GetRingInfo().AreAtomsInSameRing(a.GetIdx(), n.GetIdx())]
            exo_o = [n for n in a.GetNeighbors() if n.GetSymbol() == "O" and not n.IsInRing()]
            if ring_o and exo_o:
                roots.append(a.GetIdx())
    if len(roots) != 1:
        return {}
    root = roots[0]

    def cn(i: int) -> list[int]:
        return [n.GetIdx() for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C"]

    comp = {root}
    todo = [root]
    while todo:
        for j in cn(todo.pop()):
            if j not in comp:
                comp.add(j)
                todo.append(j)
    ends = sorted(i for i in comp if len(cn(i)) == 1)
    if len(comp) < 3 or len(ends) != 2 or any(len(cn(i)) > 2 for i in comp):
        return {}
    paths = []
    for e in ends:
        path = [e]
        while len(path) < len(comp):
            path.append([j for j in cn(path[-1]) if j not in path][0])
        paths.append(path)
    if paths[0].index(root) == paths[1].index(root):
        return {}
    path = min(paths, key=lambda q: q.index(root))
    out = {i: k + 1 for k, i in enumerate(path)}
    # the same answer the unit's own two numbering functions give, wherever they apply
    if not m.GetRingInfo().NumRings():
        try:
            if chain(smi) != path:
                fail(f"{smi}: carbon_numbers and chain() number the chain differently")
        except ValueError:
            pass
    elif can_open(smi):
        try:
            if anomeric_position(smi) != out[root]:
                fail(f"{smi}: carbon_numbers puts the anomeric carbon at C{out[root]}, anomeric_position at C{anomeric_position(smi)}")
        except (ValueError, IndexError):
            pass
    return out


def stereo_atoms(smi: str) -> list[int]:
    return [i for i, _ in Chem.FindMolChiralCenters(mol(smi), includeUnassigned=True, useLegacyImplementation=False)]


def stereo_positions(smi: str) -> list[int]:
    """Chain positions (C1 = 1) of every stereocenter, assigned or not."""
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
    """The stereocenter farthest from the C=O, as a chain position."""
    return stereo_positions(smi)[-1]


def dl(smi: str) -> str:
    """Rule D: rebuild the far stereocenter as glyceraldehyde; R is D (OpenStax 25.3)."""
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
        fail(f"{smi}: the far center did not rebuild as glyceraldehyde")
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
    """Rule C: the OH on chain carbon k adds to the C=O. Returns the ring (new center unset) and its size."""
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
    """Both configurations at the one unset stereocenter."""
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
        return canon(ring_smi)  # an acetal has no OH to become the carbonyl: it stays shut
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
    center = pts.mean(axis=0)
    normal = np.linalg.svd(pts - center)[2][2]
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


# ---------------------------------------------------------------------------
# Tap the atom (owner, 14 Dec 2026)
# ---------------------------------------------------------------------------
# A question answered by tapping an atom on the drawing instead of reading options. The drawing carries one
# target per option: where that atom was drawn and what it is. The screen (src/game/beats/mcq/AtomPickCard.tsx)
# puts a marker on each target. Nothing here is typed by hand: the atom is found by RDKit from its carbon number
# (rule N), and its spot is the one the drawing itself used.

TAP_MAX = 6        # the most atoms one question offers: a hexose has six carbons
TAP_APART = 11.0   # the least distance between two targets, in drawing units, so two markers never sit on each other
TAP_NUMBERING_CHAIN = "Carbons are numbered from the end nearest the carbonyl."
TAP_NUMBERING_RING = "Carbons keep their open-chain numbers, counted from the carbonyl end."


def tap_atom(s: str, what: str, k: int | None) -> int:
    """The atom a target names, as an index into mol(s). `what` is "C" (carbon k), "OH" (the OH oxygen on carbon
    k) or "ring" (the ring O). Raises ValueError when the molecule has no such atom, or more than one."""
    m = mol(s)
    by_number = {n: i for i, n in carbon_numbers(s).items()}
    if what == "ring":
        hits = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O" and a.IsInRing()]
        if len(hits) != 1:
            raise ValueError(f"{s}: {len(hits)} ring O atoms")
        return hits[0]
    if k not in by_number:
        raise ValueError(f"{s}: rule N gives no carbon {k}")
    return by_number[k] if what == "C" else oh_on(m, by_number[k])


def tap_visual(smi: str, name: str, caption: str, targets: dict[str, tuple[str, int | None]]) -> dict:
    """big(), plus the atoms a student can tap. `targets` maps each option id to ("C", k), ("OH", k) or
    ("ring", None), as tap_atom reads them. Each becomes {x, y, element, carbon} on the visual's `atoms`: x and y
    are where the drawing put that atom, and `carbon` is the carbon's own number or, for an OH, the number of the
    carbon it hangs on (the ring O has none)."""
    s = canon(smi)
    spots: dict[int, tuple[float, float]] = {}
    visual = {"kind": "structure", **named(s, name, caption, atoms=spots), "large": True}
    if COLLECT:  # the name-collecting pass runs on placeholder structures: there is nothing to locate yet
        return visual
    m = mol(s)
    atoms: dict[str, dict] = {}
    for oid, (what, k) in targets.items():
        try:
            i = tap_atom(s, what, k)
        except ValueError as exc:
            fail(f"tap target {oid}: {exc}")
            continue
        if i not in spots:
            fail(f"tap target {oid}: the drawing of {s} does not place atom {i}")
            continue
        x, y = spots[i]
        if not (0 <= x <= W and 0 <= y <= H_FIG):
            fail(f"tap target {oid}: ({x:.1f}, {y:.1f}) is outside the drawing")
        atoms[oid] = {"x": r1(x), "y": r1(y), "element": m.GetAtomWithIdx(i).GetSymbol()}
        if k is not None:
            atoms[oid]["carbon"] = k
    spots_used = list(atoms.items())
    for a in range(len(spots_used)):
        for b in range(a + 1, len(spots_used)):
            (ida, ta), (idb, tb) = spots_used[a], spots_used[b]
            if math.hypot(ta["x"] - tb["x"], ta["y"] - tb["y"]) < TAP_APART:
                fail(f"tap targets {ida} and {idb} on {s} are closer than {TAP_APART}")
    visual["atoms"] = atoms
    # One line under the drawing on why the numbers run the way they do (owner, 14 Dec 2026: "show why it shows
    # in this order: because of the carbonyl"). It restates rule N, which carbon_numbers() has already checked
    # against chain() for an open chain and against anomeric_position() for a ring that can open. A molecule
    # rule N cannot number, or a ring that cannot open, gets no line.
    if carbon_numbers(s):
        if not m.GetRingInfo().NumRings():
            visual["numbering"] = TAP_NUMBERING_CHAIN
        elif can_open(s):
            visual["numbering"] = TAP_NUMBERING_RING
    return visual


S252 = "ch. 25, section 25.2"
S253 = "ch. 25, section 25.3"
S255 = "ch. 25, section 25.5"
S256 = "ch. 25, section 25.6"

STEREO = ("structure_and_bonding",)
CARB = ("carbonyl_chemistry",)
ACETAL = ("nucleophilic_addition_oxygen",)
OX = ("oxidation_state_ladder",)

FISCHER_CONV = "in a Fischer projection the horizontal bonds point toward the viewer and the vertical bonds away (OpenStax 25.2)"
DL_CONV = ("D or L is read at the stereocenter farthest from the carbonyl; (R)-glyceraldehyde is D; D and L say nothing about "
           "the sign of optical rotation (OpenStax 25.3)")
RING_CONV = "five- and six-membered cyclic hemiacetals are nearly strain-free and particularly stable (OpenStax 25.5)"
# Five or six (owner, 17 Dec 2026: "i dont think it's clear why it's 5 and not 6 ... I suppose it's the kinetics").
# OpenStax 25.5 gives the stability side: both rings are nearly strain-free, glucose is mainly the six-membered ring,
# and fructose in water is mainly its six-membered ring (C6 OH onto C2) with less of the five (C5 OH onto C2).
# OpenStax says nothing on rates, so the rate side rests on a second source: ring closures in general run fastest
# for five-membered rings, k5 > k6, because fewer single bonds have to be held in line to reach the closing step
# (Clayden, Organic Chemistry, OUP 2001, p. 454, and Streitwieser, Heathcock and Kosower, Introduction to Organic
# Chemistry, 4th ed., p. 198, as cited at en.wikipedia.org/wiki/Intramolecular_reaction, read 17 Dec 2026). That
# rate order is measured on ring closures in general, not on sugars, so the copy says "usually" and claims no number.
RING_RATE_CONV = ("five- and six-membered cyclic hemiacetals are nearly strain-free; glucose is mainly the six-membered "
                  "pyranose and fructose in water mainly its six-membered pyranose (OpenStax 25.5); in ring closures in "
                  "general a five-membered ring closes faster than a six-membered one, k5 > k6, from the smaller entropy "
                  "cost of holding the chain in line (Clayden, Organic Chemistry, OUP 2001, p. 454; Streitwieser, "
                  "Heathcock and Kosower, Introduction to Organic Chemistry, 4th ed., p. 198; both as cited at "
                  "en.wikipedia.org/wiki/Intramolecular_reaction, read 17 Dec 2026); OpenStax 25.5 itself says nothing on rates")
# Which of its two stable rings glucose prefers is a measured fact, not something rule C can derive.
GLC_RING_CONV = ("glucose in water is mainly the six-membered pyranose ring, made when the C5 OH adds to the C1 carbonyl; "
                 "five- and six-membered cyclic hemiacetals are nearly strain-free and particularly stable (OpenStax 25.5)")
AB_CONV = ("alpha has the anomeric OH cis to the reference OH in the Fischer projection; a D sugar's CH2OH is on the top face, "
           "so in a D sugar alpha is opposite the CH2OH and beta is on its face (OpenStax 25.5)")
MUTA_CONV = ("each anomer opens to the chain and recloses; glucose settles at 37 alpha to 63 beta; slow at neutral pH, "
             "catalyzed by acid and base (OpenStax 25.5)")
GLY_CONV = ("a glycoside is an acetal: stable in neutral water, not in equilibrium with the open chain, no mutarotation, "
            "hydrolyzed by aqueous acid; it is nonreducing (OpenStax 25.6)")
MIX_CONV = "methanol and acid turn beta-D-glucopyranose into a mixture of the alpha and beta methyl glycosides, about 66% and 33% (OpenStax 25.6)"
RED_CONV = "NaBH4 reduces an aldose (a sugar whose carbonyl is a CHO) to an alditol, through the open chain in equilibrium with the ring (OpenStax 25.6)"
OXR_CONV = ("Br2 in buffered water oxidizes the CHO to an aldonic acid; warm dilute HNO3 oxidizes both chain ends to an "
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
    """The lesson says a D sugar's far center is R. Check it on every open sugar the unit draws."""
    for key in ("glc", "glc_l", "gal", "man", "gul_l", "ery", "thr", "thr_l", "gly_d", "gly_l", "fru", "fru_l"):
        smi = sg(key)
        want = "L" if NAMES[key].split("-")[-2].endswith("L") or NAMES[key].startswith("L-") or "-L-" in NAMES[key] else "D"
        got = dl(smi)
        if got != want:
            fail(f"{NAMES[key]}: rule D gives {got}, the name says {want}")
        far = cip_at(smi, far_position(smi))
        if (got == "D") != (far == "R"):
            fail(f"{NAMES[key]}: {got} sugar with {far} at its far center, so 'D is R there' does not hold")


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

def fischer_turn(smi: str, position: int) -> tuple[str, str]:
    """At a Fischer stereocenter with OH and H on the side bonds and the C=O end on top: (the drawn turn of
    OH, top, bottom, and the real one). H points toward the reader, so the real turn is the drawn one reversed."""
    import u13_projections as P
    side = P.fischer_sides(canon(smi), chain(canon(smi))).get(position)
    if side not in ("OH", "H"):
        fail(f"{smi}: C{position} has {side} on the right")
    drawn = "counterclockwise" if side == "OH" else "clockwise"
    real = "clockwise" if drawn == "counterclockwise" else "counterclockwise"
    if (real == "clockwise") != (cip_at(smi, position) == "R"):
        fail(f"{smi}: the Fischer turn at C{position} reads {real}, RDKit says {cip_at(smi, position)}")
    return drawn, real


def node_fischer() -> None:
    global PROJECTION
    PROJECTION = "fischer"
    try:
        _node_fischer()
    finally:
        PROJECTION = None


def _node_fischer() -> None:
    node = "u13-fischer"
    glc = sg("glc")
    chain_vis = big(glc, NAMES["glc"], "D-glucose, Fischer projection")

    far = far_position(glc)
    # TAP THE ATOM (14 Dec 2026): every chain carbon is offered on the drawing. The reasons say C2 to C5 are
    # stereocenters and C1 and C6 are not, and that C1 is the carbonyl carbon; RDKit and rule N must agree.
    if stereo_positions(glc) != [2, 3, 4, 5] or chain(glc).index(carbonyl(glc)[0]) + 1 != 1:
        fail("u13-fi-meet: the reasons say C2 to C5 are glucose's stereocenters and C1 its carbonyl carbon, and RDKit disagrees")
    ask(node, "u13-fi-meet", "Which stereocenter sets D or L in D-glucose?",
        [("far", "C5, the stereocenter farthest from the carbonyl", "D or L is read at the stereocenter farthest from the carbonyl carbon. Here that is C5."),
         ("near", "C2, the stereocenter next to the carbonyl", "C2 is the closest stereocenter to the carbonyl, not the farthest. It does not set D or L."),
         ("end", "C6, the CH₂OH carbon", "C6 carries two H, so it is not a stereocenter at all."),
         ("c1", "C1, the carbonyl carbon", "C1 is the carbonyl carbon. It holds only three groups, so it is not a stereocenter."),
         ("c3", "C3, a middle stereocenter", "C3 is a stereocenter, but C4 and C5 sit farther from the carbonyl."),
         ("c4", "C4, a middle stereocenter", "C4 is a stereocenter, but C5 sits farther from the carbonyl.")],
        {"far": 5, "near": 2, "end": 6, "c1": 1, "c3": 3, "c4": 4}, far, "far",
        "A **D or L label** names a sugar's family. It is read at the stereocenter farthest from the carbonyl. "
        "In glucose that is C5, since C6 is a CH₂ and not a stereocenter.",
        prov("Rule N and RDKit stereocenters on the open chain", S253, DL_CONV),
        tap_visual(glc, NAMES["glc"], "D-glucose, Fischer projection",
                   {"c1": ("C", 1), "near": ("C", 2), "c3": ("C", 3), "c4": ("C", 4), "far": ("C", 5), "end": ("C", 6)}),
        level=0, concepts=STEREO, convention=DL_CONV)

    gly = sg("gly_d")
    drawn, real = fischer_turn(gly, 2)
    ask(node, "u13-fi-glyc-rs", "Is D-glyceraldehyde's stereocenter R or S?",
        [("r", "R configuration", f"OH ranks first, CHO second, CH₂OH third, H last. The drawn turn is {drawn}, and H points at you, so it reverses: R."),
         ("s", "S configuration", f"The drawing turns {drawn}, but H sits on a side bond, toward you. Reverse the turn when H points at you."),
         ("none", "Neither, it has no stereocenter", "The middle carbon holds four different groups: OH, CHO, CH₂OH and H.")],
        {"r": "R", "s": "S", "none": None}, cip_at(gly, 2), "r",
        "Rank by the first atom, then the next ones out. OH beats CHO, and CHO (two bonds to O) beats CH₂OH. "
        f"OH to CHO to CH₂OH runs {drawn} on the page. In a Fischer projection H is on a side bond, toward you, so the real turn is {real}: R. "
        "R-glyceraldehyde is the D form.",
        prov("RDKit CIP labels", S253, DL_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde"), concepts=STEREO, convention=DL_CONV)

    ask(node, "u13-fi-horizontal", "Where do the side bonds of a Fischer projection point?",
        [("toward", "Toward you, out of the page", "In a Fischer projection the horizontal bonds come toward you, like wedges."),
         ("away", "Away from you, into the page", "That is the vertical bonds. They go back, like hashes."),
         ("flat", "Flat in the plane of the page", "No bond in the cross is flat. Each one points toward you or away.")],
        {"toward": "toward", "away": "away", "flat": "flat"}, "toward", "toward",
        "A **Fischer projection** draws each stereocenter as a cross. Side bonds point toward you, and up and down bonds point away. "
        "So a side bond reads like a wedge.",
        prov("the Fischer convention, stated with its source", S252, FISCHER_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde, Fischer projection"),
        concepts=STEREO, convention=FISCHER_CONV)

    n_centers = len(stereo_positions(glc))
    ask(node, "u13-fi-count", "How many stereocenters does D-glucose have?",
        [("four", "Four, C2 to C5", "C2, C3, C4 and C5 each hold four different groups."),
         ("six", "Six, one on every carbon", "C1 is a flat carbonyl carbon and C6 carries two H. Neither is a stereocenter."),
         ("five", "Five, C1 to C5", "C1 is a carbonyl carbon with three groups in the chain. It is not a stereocenter yet.")],
        {"four": 4, "six": 6, "five": 5}, n_centers, "four",
        "A stereocenter needs four different groups. In the open chain only C2 to C5 qualify. "
        "C1 is flat, and C6 has two H.",
        prov("RDKit stereocenters", S253), chain_vis, concepts=STEREO)

    opts = [o("l", sg("thr_l"), NAMES["thr_l"], "Its far center is S, the mirror of D-glyceraldehyde's R. So it is an L sugar."),
            o("d_ery", sg("ery"), NAMES["ery"], "Its far center is R, set like D-glyceraldehyde. So it is a D sugar."),
            o("d_thr", sg("thr"), NAMES["thr"], "Its far center is R, like D-glyceraldehyde. It is a D sugar, the mirror of the L one.")]
    opts = lettered("u13-fi-dl-pick", opts, "Sugar")
    derived = [s for _, s, _, _, _ in opts if dl(s) == "L"]
    pick(node, "u13-fi-dl-pick", "Which of these is an L sugar?", opts, derived, "l",
         "In a Fischer projection, look at the stereocenter at the bottom, farthest from the carbonyl. OH on the right, as in D-glyceraldehyde, is D. OH on the left is L.",
         prov("Rule D on each option", S253, DL_CONV), big(gly, NAMES["gly_d"], "D-glyceraldehyde, the reference"),
         concepts=STEREO, convention=DL_CONV)

    ask(node, "u13-fi-far-rs", "Is C5, D-glucose's far stereocenter, R or S?",
        [("r", "R, the same as D-glyceraldehyde", "C5 ranks OH, then C4, then CH₂OH, then H, the same pattern as glyceraldehyde. In a D sugar that is R."),
         ("s", "S, the opposite of D-glyceraldehyde", "S at the far center would make the sugar L."),
         ("depends", "It changes with how it is drawn", "R or S belongs to the molecule. Turning the drawing does not change it.")],
        {"r": "R", "s": "S", "depends": None}, cip_at(glc, far), "r",
        "At C5 the groups rank OH, then the chain carbon, then CH₂OH, then H. That is glyceraldehyde's pattern. "
        "So a D sugar has R at its far center.",
        prov("RDKit CIP label at the far center, checked against rule D", S253, DL_CONV), chain_vis, concepts=STEREO, convention=DL_CONV)

    glc_l = sg("glc_l")
    flips = sum(1 for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(glc_l, k))
    ask(node, "u13-fi-mirror", "What happens to D-glucose's stereocenters in its mirror image, L-glucose?",
        [("all", "All four flip, R to S and S to R", "A mirror image inverts every stereocenter, so all four labels change."),
         ("c5", "Only C5 flips", "Flipping only C5 gives a different sugar, a diastereomer of glucose, not its mirror image."),
         ("none", "None flip, only the name changes", "D and L name real molecules. L-glucose cannot lie on top of D-glucose.")],
        {"all": 4, "c5": 1, "none": 0}, flips, "all",
        "**Enantiomers** are mirror images, so every stereocenter is inverted: every OH swaps sides. Changing just one center gives a **diastereomer**, a stereoisomer that is not a mirror image.",
        prov("RDKit CIP labels on both enantiomers", S253), both((glc, NAMES["glc"], "D-glucose"), (glc_l, NAMES["glc_l"], "L-glucose")),
        concepts=STEREO)

    ask(node, "u13-fi-rotation", "What does the D in D-glucose tell you?",
        [("far", "D only says how the far center is set", "D or L names the far stereocenter's arrangement, nothing more."),
         ("right", "Every D sugar turns light to the right", "Some D sugars turn light right and some turn it left. D does not tell you."),
         ("all", "D means every OH sits on one side", "In D-glucose the OHs are not all on one side. Only the far one is set.")],
        {"far": "far", "right": "rotation", "all": "all"}, "far", "far",
        "D and L describe how the far stereocenter is arranged. The direction a sugar turns light is measured, not read from the letter.",
        prov("the D and L definition, stated with its source", S253, DL_CONV), chain_vis, concepts=STEREO, convention=DL_CONV)

    gal = sg("gal")
    diff = [k for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(gal, k)]
    man = sg("man")
    if [k for k in stereo_positions(glc) if cip_at(glc, k) != cip_at(man, k)] != [2]:
        fail("u13-fi-galactose: the C2 option says mannose differs from glucose at C2 only, and RDKit disagrees")
    ask(node, "u13-fi-galactose", "At which stereocenter do D-galactose and D-glucose differ?",
        [("c4", "C4", "Only C4 is inverted. Two sugars that differ at one stereocenter are called epimers."),
         ("c2", "C2", "C2 is set the same way in both. Mannose is the sugar that differs from glucose at C2."),
         ("c5", "C5", "C5 is the same in both, which is why both are D sugars.")],
        {"c4": [4], "c2": [2], "c5": [5]}, diff, "c4",
        "Compare each center in turn. Only C4 differs, so galactose is the C4 **epimer** of glucose: a sugar that differs at one stereocenter.",
        prov("RDKit CIP labels compared center by center", S253),
        both((glc, NAMES["glc"], "D-glucose"), (gal, NAMES["gal"], "D-galactose")), level=2, concepts=STEREO)


# ---------------------------------------------------------------------------
# u13-hemiacetal: the ring is Unit 7's hemiacetal inside one molecule (Stage B)
# ---------------------------------------------------------------------------

def node_hemiacetal() -> None:
    """u13-hemiacetal. Copy rewritten 13 Dec 2026 to the owner's rules: one question per prompt, the stem never
    names the answer, "carbonyl" not the bond formula, the numbering of sugar carbons is explained in the
    reasons (students have not met it yet), and a ring-size option is the bare number."""
    node = "u13-hemiacetal"
    glc = sg("glc")
    fru = sg("fru")
    # Rule C run with each OH that can reach C1: the ring each one closes, and its size counted by RDKit.
    rings = {k: close(glc, k) for k in (3, 4, 5, 6)}
    pyr, six = rings[5]
    fur, five = rings[4]
    if {k: size for k, (_, size) in rings.items()} != {3: 4, 4: 5, 5: 6, 6: 7}:
        fail("u13-hemiacetal: the reasons say the C3, C4, C5 and C6 OH close 4, 5, 6 and 7 rings, and RDKit disagrees")
    # The reasons tell the student how sugar carbons are numbered. Rule N must agree: C1 in glucose, C2 in fructose.
    if chain(glc).index(carbonyl(glc)[0]) + 1 != 1 or chain(fru).index(carbonyl(fru)[0]) + 1 != 2:
        fail("u13-hemiacetal: the reasons say glucose's carbonyl carbon is C1 and fructose's is C2, and rule N disagrees")
    chain_vis = big(glc, NAMES["glc"], "D-glucose, open chain")
    ring_vis = big(pyr, "D-glucopyranose", "Glucose ring form")

    # Four drawn rings, one per OH, so every wrong answer is a real closure. The key is the C5 closure (rule C);
    # that glucose prefers it over the C4 closure rests on GLC_RING_CONV.
    opts = [o("pyr", pyr, "D-glucopyranose",
              "Glucose closes to this six-membered ring. Number the carbons from the carbonyl end, with the carbonyl carbon as C1. "
              "The OH on C5 adds to C1, and the carbonyl becomes C-OH."),
            o("fur", fur, "D-glucofuranose",
              "The OH on C4 would close this five-membered ring. It is a stable size, but glucose in water closes mainly to the six-membered ring."),
            o("sept", rings[6][0], "D-glucoseptanose",
              "The OH on C6 would close this seven-membered ring. Sugars settle into five- and six-membered rings, which are nearly strain-free."),
            o("oxet", rings[3][0], "D-glucooxetose",
              "The OH on C3 would close this four-membered ring. A ring that small is strained, so glucose does not close this way.")]
    opts = lettered("u13-hc-meet", opts, "Ring")
    pick(node, "u13-hc-meet", "Which ring does glucose form when it closes?", opts, [pyr], "pyr",
         "A **hemiacetal** is a carbon holding one OH and one OR. Number glucose's carbons from the carbonyl end: the carbonyl carbon is C1. "
         "The OH on C5 adds to C1, so the OR is the ring O and the ring has six atoms.",
         prov("Rule C with each OH from C3 to C6, the key being the C5 closure", S255, GLC_RING_CONV), chain_vis, level=0,
         concepts=ACETAL + CARB, convention=GLC_RING_CONV)

    ask(node, "u13-hc-ringsize", "How many atoms form the ring?",
        [("six", "6", "Five carbons and one O. Number the carbons from the carbonyl end, with the carbonyl carbon as C1. "
                      "The ring holds C1, C2, C3, C4, C5 and the O that joins C5 to C1."),
         ("five", "5", "The ring O is a ring atom too. Counting only the carbons gives five."),
         ("seven", "7", "The last carbon, C6, hangs off the ring as CH₂OH. It is not a ring atom.")],
        {"six": 6, "five": 5, "seven": 7}, six, "six",
        "Count from the carbonyl carbon, C1, to the carbon whose OH closed the ring, C5, then add the O. Five carbons plus one O makes six.",
        prov("Rule C, ring size counted by RDKit", S255), ring_vis, concepts=ACETAL)

    group = c1_group(pyr)
    ask(node, "u13-hc-group", "Which group does C1 carry after the ring closes?",
        [("hemi", "A hemiacetal: one OH and one OR", "C1 holds an OH and the ring O. One of each is a hemiacetal."),
         ("acetal", "An acetal: two OR groups", "An acetal needs two OR groups. C1 still has a free OH."),
         ("ketone", "A ketone carbonyl", "The carbonyl is gone. Its O became the OH on C1.")],
        {"hemi": "hemiacetal", "acetal": "acetal", "ketone": "ketone"}, group, "hemi",
        "This is the first half of Unit 7's acetal. An alcohol adds to a carbonyl and gives a hemiacetal. Here the alcohol is in the same molecule.",
        prov("Rule C, then a SMARTS match at C1", S255), ring_vis, concepts=ACETAL)

    # TAP THE ATOM (14 Dec 2026): every OH on the chain is offered on the drawing. Rule C is run with each one,
    # and each reason states the ring size RDKit counted for it.
    oh_rings = {k: close(glc, k)[1] for k in (2, 3, 4, 5, 6)}
    if oh_rings != {2: 3, 3: 4, 4: 5, 5: 6, 6: 7}:
        fail("u13-hc-which-oh: the reasons say the C2 to C6 OH close 3, 4, 5, 6 and 7 rings, and RDKit disagrees")
    k5 = [k for k, size in oh_rings.items() if size == 5]
    ask(node, "u13-hc-which-oh", "Which OH would close a five-membered ring onto C1?",
        [("c4", "The OH on C4", "C1, C2, C3, C4 and the O make five ring atoms."),
         ("c5", "The OH on C5", "The C5 OH makes six ring atoms: C1 to C5 and the O."),
         ("c3", "The OH on C3", "The C3 OH would make a four-membered ring: C1 to C3 and the O."),
         ("c2", "The OH on C2", "The C2 OH would make a three-membered ring: C1, C2 and the O."),
         ("c6", "The OH on C6", "The C6 OH would make a seven-membered ring: C1 to C6 and the O.")],
        {"c4": [4], "c5": [5], "c3": [3], "c2": [2], "c6": [6]}, k5, "c4",
        "The ring size is the number of carbons from C1, the carbonyl carbon, to the OH carbon, plus one O. Five atoms needs the OH on C4.",
        prov("Rule C run with each OH, ring sizes counted by RDKit", S255),
        tap_visual(glc, NAMES["glc"], "D-glucose, open chain", {f"c{k}": ("OH", k) for k in (2, 3, 4, 5, 6)}),
        concepts=ACETAL)

    # TAP THE ATOM (14 Dec 2026): every carbon of the ring form is offered on the drawing. Each carbon is
    # "new" (a stereocenter in the ring and not in the chain), "old" (one in both) or "none" (one in neither),
    # read from RDKit's stereocenters before and after rule C; the reasons below claim exactly that.
    before = set(stereo_positions(glc))
    ring_numbers = carbon_numbers(pyr)
    after = {ring_numbers[i] for i in stereo_atoms(pyr) if i in ring_numbers}
    centre = {f"c{k}": "new" if k in after and k not in before else "old" if k in after and k in before else
              "none" if k not in after and k not in before else "lost" for k in range(1, 7)}
    claimed = {"c1": "new", "c2": "old", "c3": "old", "c4": "old", "c5": "old", "c6": "none"}
    if centre != claimed:
        fail(f"u13-hc-new-centre: the reasons claim {claimed}, and RDKit's stereocenters give {centre}")
    ask(node, "u13-hc-new-centre", "Which carbon becomes a new stereocenter when the ring closes?",
        [("c1", "C1, the old carbonyl carbon", "C1 now holds OH, the ring O, C2 and H: four different groups."),
         ("c5", "C5, which gave its OH", "C5 was already a stereocenter in the chain. It stays one."),
         ("c6", "C6, the CH₂OH", "C6 still has two H, so it cannot be a stereocenter."),
         ("c2", "C2, next to C1", "C2 was already a stereocenter in the chain. It stays one."),
         ("c3", "C3, a ring carbon", "C3 was already a stereocenter in the chain. It stays one."),
         ("c4", "C4, a ring carbon", "C4 was already a stereocenter in the chain. It stays one.")],
        centre, "new", "c1",
        "The flat carbonyl carbon becomes a carbon with four different groups, so C1 is new. It is called the **anomeric carbon**. "
        "It can be set two ways, and the two rings, alpha and beta, are called **anomers**.",
        prov("RDKit stereocenters before and after rule C", S255),
        tap_visual(pyr, "D-glucopyranose", "Glucose ring form", {f"c{k}": ("C", k) for k in range(1, 7)}),
        concepts=STEREO + ACETAL)

    ask(node, "u13-hc-why-six", "Why do five- and six-membered sugar rings form easily?",
        [("strain", "Their bond angles are nearly strain-free", "Five- and six-membered rings can keep close to normal bond angles, so they form readily."),
         ("arom", "They are aromatic", "There are no double bonds in the ring, so it cannot be aromatic."),
         ("only", "C5 has the only free OH", "C2, C3, C4 and C6 carry OH groups too. The ring size is the reason, not a lack of OH.")],
        {"strain": "strain", "arom": "aromatic", "only": "only"}, "strain", "strain",
        "Five- and six-membered hemiacetal rings are nearly strain-free and particularly stable. That is why sugars close to these sizes. "
        "Both rings form. The six-membered ring is usually the more stable one, so it wins given time. That is thermodynamics. "
        "The five-membered ring usually closes faster, because fewer single bonds have to line up for its ends to meet. That is kinetics. "
        "So which ring you see depends on which OH reaches the carbonyl carbon, and how long the mixture sits.",
        prov("the ring-size reason, stated with its sources", S255, RING_RATE_CONV), ring_vis,
        concepts=ACETAL, convention=RING_CONV)

    _, fsize = close(fru, 5)
    ask(node, "u13-hc-ketose", "How many atoms form the ring when fructose's C5 OH closes it?",
        [("five", "5", "Carbons are numbered from the end nearest the carbonyl, and fructose's carbonyl carbon is C2. "
                       "The ring holds C2, C3, C4, C5 and the O."),
         ("six", "6", "Six is glucose's count. Carbons are numbered from the end nearest the carbonyl. Glucose's carbonyl carbon is C1, "
                      "the end of the chain. Fructose's is C2, one carbon in. So C1 stays outside the ring, and the ring is one atom smaller."),
         ("four", "4", "The carbonyl carbon, C2, is a ring atom. The count starts there, not at C3.")],
        {"five": 5, "six": 6, "four": 4}, fsize, "five",
        "Always count from the carbonyl carbon. In fructose that is C2, so C2 to C5 plus the O gives a five-membered ring. "
        "The question asks about the C5 OH, which is why the answer is 5. "
        "Fructose's C6 OH can close too, and that gives a six-membered ring. In water most fructose ends up as that six-membered ring, "
        "the more stable one. The five-membered ring is the one that usually closes faster.",
        prov("Rule C on fructose, ring size counted by RDKit", S255, RING_RATE_CONV), big(fru, NAMES["fru"], "D-fructose, open chain"),
        level=2, concepts=ACETAL + CARB)


# ---------------------------------------------------------------------------
# u13-anomers: the new stereocenter, alpha and beta (Stage B)
# ---------------------------------------------------------------------------

def node_anomers() -> None:
    global PROJECTION
    PROJECTION = "haworth"
    try:
        _node_anomers()
    finally:
        PROJECTION = None


def _node_anomers() -> None:
    node = "u13-anomers"
    glc = sg("glc")
    pyr, _ = close(glc, 5)
    pair_ = anomer_pair(pyr)
    a_glc, b_glc = sg("a_glc"), sg("b_glc")
    if sorted([a_glc, b_glc]) != pair_:
        fail("rule C's two anomers are not OPSIN's alpha- and beta-D-glucopyranose")

    an_pos = f"C{anomeric_position(b_glc)}"
    # TAP THE ATOM (14 Dec 2026): every carbon is offered on the drawing. The reasons say how many O atoms each
    # carbon is bonded to and which carbons are in the ring; both are counted by RDKit here.
    bm = mol(canon(b_glc))
    b_numbers = {n: i for i, n in carbon_numbers(canon(b_glc)).items()}
    o_count = {k: sum(1 for x in bm.GetAtomWithIdx(i).GetNeighbors() if x.GetSymbol() == "O") for k, i in b_numbers.items()}
    in_ring = sorted(k for k, i in b_numbers.items() if bm.GetAtomWithIdx(i).IsInRing())
    c5_ring_o = any(x.GetSymbol() == "O" and x.IsInRing() for x in bm.GetAtomWithIdx(b_numbers.get(5, 0)).GetNeighbors())
    if o_count != {1: 2, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1} or in_ring != [1, 2, 3, 4, 5] or not c5_ring_o:
        fail("u13-an-meet: the reasons say only C1 is bonded to two O, C5 holds the ring O and C6 is outside the ring, and RDKit disagrees")
    ask(node, "u13-an-meet", "Which carbon is the anomeric carbon in glucose's ring?",
        [("c1", "C1, bonded to the ring O and an OH", "C1 was the carbonyl carbon. It now carries the ring O and an OH."),
         ("c5", "C5, bonded to the ring O and CH₂OH", "C5 is bonded to the ring O, but its other group is CH₂OH, not OH."),
         ("c6", "C6, outside the ring", "C6 is the CH₂OH hanging off C5."),
         ("c2", "C2, next to C1", "C2 is bonded to one O, its own OH. The anomeric carbon is bonded to two."),
         ("c3", "C3, a ring carbon", "C3 is bonded to one O, its own OH. The anomeric carbon is bonded to two."),
         ("c4", "C4, a ring carbon", "C4 is bonded to one O, its own OH. The anomeric carbon is bonded to two.")],
        {f"c{k}": f"C{k}" for k in range(1, 7)}, an_pos, "c1",
        "A **Haworth projection** draws the ring flat, seen from the side, with the front edge thick and every group straight up or down. "
        "The **anomeric carbon** is the old carbonyl carbon, the one ring carbon bonded to two O atoms. It sits to the right of the ring O.",
        prov("the carbon bonded to the ring O and an exocyclic O, found by RDKit", S255),
        tap_visual(b_glc, NAMES["b_glc"], "Glucose, Haworth projection", {f"c{k}": ("C", k) for k in range(1, 7)}),
        level=0, concepts=ACETAL + STEREO)

    ask(node, "u13-an-name", "Is this D-glucose ring the alpha or the beta anomer?",
        [("alpha", "Alpha anomer", "The C1 OH points down and the CH₂OH up: opposite faces. In a D sugar that is alpha."),
         ("beta", "Beta anomer", "Beta has the C1 OH on the same face as CH₂OH. Here they are on opposite faces."),
         ("none", "Neither, C1 is not a stereocenter", "C1 holds OH, the ring O, C2 and H. It is a stereocenter.")],
        {"alpha": "alpha", "beta": "beta", "none": None}, alpha_beta(a_glc), "alpha",
        "The two **anomers** differ only at C1. In a D sugar, alpha puts the C1 OH on the face opposite CH₂OH. Beta puts it on the same face.",
        prov("Rule A in 3-D, checked against the OPSIN name", S255, AB_CONV), big(a_glc, NAMES["a_glc"], "D-glucopyranose, one anomer"),
        concepts=STEREO + ACETAL, convention=AB_CONV)

    ask(node, "u13-an-count", "How many stereocenters does glucose's ring form have?",
        [("five", "Five, C1 to C5", "C2 to C5 come from the chain. C1 joins them when the ring closes."),
         ("four", "Four, C2 to C5", "Four is the open chain's count. The ring adds C1."),
         ("six", "Six, every ring carbon and C6", "C6 is CH₂OH with two H. It is not a stereocenter.")],
        {"five": 5, "four": 4, "six": 6}, len(stereo_atoms(b_glc)), "five",
        "The chain had four stereocenters. Closing the ring turns C1 into a fifth.",
        prov("RDKit stereocenters", S255), big(b_glc, NAMES["b_glc"], "Glucose, Haworth projection"), concepts=STEREO)

    rel = relation(a_glc, b_glc)
    ask(node, "u13-an-related", "How are the two glucose anomers related?",
        [("dia", "Diastereomers, different only at C1", "Only C1 differs. Stereoisomers that are not mirror images are diastereomers."),
         ("enant", "Enantiomers, mirror images", "A mirror image would invert all five centers. Only C1 differs here."),
         ("same", "The same molecule drawn twice", "The C1 OH points to a different face in each, so they are different molecules.")],
        {"dia": "diastereomers", "enant": "enantiomers", "same": "same"}, rel, "dia",
        "Anomers differ at the anomeric carbon only. One center out of five changes, so they are diastereomers, not mirror images.",
        prov("RDKit: canonical SMILES and mirror image compared", S255),
        both((a_glc, NAMES["a_glc"], "One anomer"), (b_glc, NAMES["b_glc"], "The other anomer")), concepts=STEREO)

    b_gal = sg("b_gal")
    same = all(alpha_beta(s) == "beta" for s in (b_glc, b_gal))
    ask(node, "u13-an-rule", "Which anomer of a D sugar has its C1 OH on the same face as CH₂OH?",
        [("beta", "The beta anomer", "In a D sugar, beta has the C1 OH on the CH₂OH face."),
         ("alpha", "The alpha anomer", "Alpha puts the C1 OH on the face opposite CH₂OH."),
         ("depends", "It changes from sugar to sugar", "For every D sugar the rule is the same. Only the label D or L flips it.")],
        {"beta": True, "alpha": False, "depends": None}, same, "beta",
        "In a Haworth projection a D sugar's CH₂OH points up. Beta's C1 OH points up with it, and alpha's points down.",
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
    pick(node, "u13-an-galacto", "Which ring is alpha-D-galactopyranose?", opts, alpha_gal, "a_gal",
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

    pick(node, "u13-mu-meet", "Which chain forms when the alpha ring opens?",
         [o("glc", glc, NAMES["glc"], "Breaking the C1 to ring O bond gives back the carbonyl at C1. Every other center is kept.", "D-glucose, open chain"),
          o("man", sg("man"), NAMES["man"], "Mannose differs at C2. Opening the ring touches only C1.", "D-mannose, open chain"),
          o("glc_l", sg("glc_l"), NAMES["glc_l"], "L-glucose would need every center inverted. Opening the ring inverts none.", "L-glucose, open chain")],
         [open_ring(a_glc)], "glc",
         "Glucose's two rings, alpha and beta, are **anomers**: they differ only at C1, the **anomeric carbon**. "
         "**Mutarotation** is a ring opening to the chain and closing again. Opening undoes the hemiacetal: the C1 to O bond breaks and the carbonyl returns.",
         prov("Rule O on alpha-D-glucopyranose", S255, MUTA_CONV), big(a_glc, NAMES["a_glc"], "alpha-D-glucopyranose"),
         level=0, concepts=ACETAL)

    ask(node, "u13-mu-same", "What do the alpha and beta rings give when they open?",
        [("same", "The same open chain from both", "The anomers differ only at C1, and C1 becomes a flat carbonyl. So both give one chain."),
         ("two", "Two different chains", "The only difference sat at C1. Once C1 is a flat carbonyl there is no difference left."),
         ("none", "No chain, the rings cannot open", "A hemiacetal ring can open. The C1 OH becomes the carbonyl again.")],
        {"same": True, "two": False, "none": None}, open_ring(a_glc) == open_ring(b_glc), "same",
        "Both anomers open to one chain, because C1 is flat in the chain. Closing again can set C1 either way.",
        prov("Rule O on both anomers, canonical SMILES compared", S255, MUTA_CONV),
        both((a_glc, NAMES["a_glc"], "alpha anomer"), (b_glc, NAMES["b_glc"], "beta anomer")), concepts=ACETAL + STEREO)

    ask(node, "u13-mu-how", "How does pure alpha-glucose in water slowly gain some beta?",
        [("open", "The ring opens, then closes on the other face", "The chain's flat carbonyl can be attacked from either face, so beta forms."),
         ("flip", "C1 swaps its OH without opening", "A stereocenter cannot invert by itself here. The ring must open first."),
         ("water", "Water replaces the whole ring", "The ring atoms stay. Only the C1 to O bond breaks and forms again.")],
        {"open": "open", "flip": "flip", "water": "water"}, "open", "open",
        "Each anomer opens to the same chain and recloses. The C5 O can reach C1 from either face, so both anomers form.",
        prov("the mutarotation path, stated with its source", S255, MUTA_CONV), big(a_glc, NAMES["a_glc"], "alpha-D-glucopyranose"),
        concepts=ACETAL, convention=MUTA_CONV)

    ask(node, "u13-mu-mix", "Glucose settles at 37 alpha to 63 beta in water. What does that say about K?",
        [("beta", "K, beta over alpha, is above 1", "63 over 37 is above 1, so beta is favored at equilibrium."),
         ("alpha", "Alpha is favored, K is below 1", "There is more beta than alpha, so K for alpha to beta is above 1."),
         ("equal", "Both are equal, K is 1", "Equal would be 50 to 50. The measured mix is 37 to 63.")],
        {"beta": "beta", "alpha": "alpha", "equal": "equal"}, "beta" if 63 / 37 > 1 else "alpha", "beta",
        "Read it like any equilibrium from Unit 2: K is products over reactants. Beta over alpha is 63 over 37, above 1, so beta wins.",
        prov("the measured ratio from the source, K read from it", S255, MUTA_CONV),
        both((a_glc, NAMES["a_glc"], "alpha, 37"), (b_glc, NAMES["b_glc"], "beta, 63")), concepts=ACETAL, convention=MUTA_CONV)

    ask(node, "u13-mu-catalyst", "What speeds up mutarotation in neutral water?",
        [("acid", "A little acid or base", "Acid or base speeds up the ring opening and closing."),
         ("light", "Light alone", "Nothing here absorbs light to open the ring."),
         ("nabh", "NaBH₄", "NaBH₄ reduces the chain's carbonyl. It changes the sugar instead of mixing the anomers.")],
        {"acid": "acid", "light": "light", "nabh": "nabh"}, "acid", "acid",
        "Acid and base catalyze the ring opening and closing. A catalyst speeds the trip to equilibrium. It does not move where it ends.",
        prov("the catalysis, stated with its source", S255, MUTA_CONV), big(b_glc, NAMES["b_glc"], "beta-D-glucopyranose"),
        concepts=ACETAL, convention=MUTA_CONV)

    b_frf = sg("b_frf")
    fru = sg("fru")
    pick(node, "u13-mu-fructose", "Which chain forms when beta-D-fructofuranose opens?",
         [o("fru", fru, NAMES["fru"], "The ring O lets go of C2, and C2 becomes the carbonyl again.", "D-fructose, open chain"),
          o("glc", glc, NAMES["glc"], "Glucose has its carbonyl at C1. Opening fructose's ring puts the carbonyl back at C2.", "D-glucose, open chain"),
          o("fru_l", sg("fru_l"), NAMES["fru_l"], "Opening the ring inverts no stereocenter, so the sugar stays D.", "L-fructose, open chain")],
         [open_ring(b_frf)], "fru",
         "Opening works on any hemiacetal ring. The anomeric carbon, here C2, gets its carbonyl back and every other center stays.",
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

    pick(node, "u13-gl-meet", "Which glycoside forms from glucose, methanol and acid?",
         [o("gly", me_flat, "methyl D-glucopyranoside", "The C1 OH is swapped for OCH₃. C1 now holds two OR groups.", "OCH₃ on C1"),
          o("c6", opsin_smiles("6-O-methyl-D-glucopyranose"), "6-O-methyl-D-glucopyranose",
            "C6's OH is an ordinary alcohol. Acid and methanol swap the hemiacetal OH, the one on C1.", "OCH₃ on C6"),
          o("ring", pyr, "D-glucopyranose", "This is the hemiacetal before methanol reacts. C1 still has its OH.", "No change, OH on C1")],
         [me_flat], "gly",
         "A **glycoside** is a sugar whose C1 OH became OR. It is the second half of Unit 7's acetal. Both anomers form, mostly alpha.",
         prov("Rule G at the anomeric O", S256, GLY_CONV + "; " + MIX_CONV), big(pyr, "D-glucopyranose", "Glucose ring; CH₃OH, H⁺"),
         level=0, concepts=ACETAL)

    ask(node, "u13-gl-group", "Which group does C1 carry in this methyl glycoside?",
        [("acetal", "An acetal: two OR groups", "C1 holds OCH₃ and the ring O. Two OR groups on one carbon make an acetal."),
         ("hemi", "A hemiacetal: one OH and one OR", "The OH on C1 is gone. It became OCH₃."),
         ("ether", "Just an ether, one O on C1", "C1 holds two O atoms: the ring O and OCH₃.")],
        {"acetal": "acetal", "hemi": "hemiacetal", "ether": "ether"}, c1_group(me_b), "acetal",
        "Count the O atoms on C1 and look for an H on them. Two O, no OH: an acetal, exactly the group Unit 7 built.",
        prov("Rule G, then a SMARTS match at C1", S256), big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside"), concepts=ACETAL)

    ask(node, "u13-gl-open", "What happens to this methyl glycoside's ring in neutral water?",
        [("shut", "It stays shut: an acetal needs acid to open", "A glycoside has no C1 OH to turn back into the carbonyl. Without acid and water the acetal holds."),
         ("opens", "It opens like any sugar ring", "Opening needs an OH on C1 to become the carbonyl. Here C1 carries OCH₃."),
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
    # TAP THE ATOM (14 Dec 2026): every O of the ring form is offered on one drawing of glucose before the
    # reaction (the old Before and After pair showed the answer). The reasons call the C1 OH the hemiacetal OH
    # and the others ordinary alcohols: a hemiacetal carbon is the one bonded to two O, counted by RDKit here.
    am = mol(canon(a_glc))
    a_numbers = {n: i for i, n in carbon_numbers(canon(a_glc)).items()}
    two_o = sorted(k for k, i in a_numbers.items() if sum(1 for x in am.GetAtomWithIdx(i).GetNeighbors() if x.GetSymbol() == "O") == 2)
    if two_o != [1] or sorted(a_numbers) != [1, 2, 3, 4, 5, 6]:
        fail("u13-gl-which-o: the reasons say only the C1 OH is a hemiacetal OH, and RDKit disagrees")
    ask(node, "u13-gl-which-o", "Which O gains the CH₃ when glucose becomes a methyl glycoside?",
        [("c1", "The O on C1, the anomeric OH", "The hemiacetal OH on C1 is the one swapped, as in Unit 7's acetal."),
         ("c6", "The O on C6", "C6's OH is an ordinary alcohol. Acid and methanol swap only the hemiacetal OH."),
         ("ring", "The ring O", "The ring O already holds two carbons. It stays as it is."),
         ("c2", "The O on C2", "C2's OH is an ordinary alcohol. Acid and methanol swap only the hemiacetal OH."),
         ("c3", "The O on C3", "C3's OH is an ordinary alcohol. Acid and methanol swap only the hemiacetal OH."),
         ("c4", "The O on C4", "C4's OH is an ordinary alcohol. Acid and methanol swap only the hemiacetal OH.")],
        {"c1": True, "c6": False, "ring": None, "c2": False, "c3": False, "c4": False}, on_c1 and bool(gained), "c1",
        "Only the anomeric OH, the one on C1, is part of a hemiacetal. That is the OH acid and an alcohol swap, as in Unit 7.",
        prov("Rule G, then the O that gained a carbon located by RDKit", S256, GLY_CONV),
        tap_visual(a_glc, NAMES["a_glc"], "Glucose, ring form",
                   {"c1": ("OH", 1), "c2": ("OH", 2), "c3": ("OH", 3), "c4": ("OH", 4), "c6": ("OH", 6), "ring": ("ring", None)}),
        concepts=ACETAL)

    ask(node, "u13-gl-mutarot", "Does a pure methyl glycoside anomer mutarotate in water?",
        [("no", "No, it has no C1 OH to open", "Mutarotation runs through the open chain, and an acetal cannot open in neutral water."),
         ("yes", "Yes, like glucose itself", "Glucose mutarotates because its hemiacetal opens. The glycoside's acetal does not."),
         ("base", "Only once base is added", "Base does not open an acetal. Aqueous acid does.")],
        {"no": False, "yes": True, "base": "base"}, can_open(me_a), "no",
        "No opening, no mutarotation. The glycoside is locked as the anomer it was made as.",
        prov("Rule G, then whether C1 keeps an OH", S256, GLY_CONV), big(me_a, "methyl alpha-D-glucopyranoside", "A methyl glycoside"),
        concepts=ACETAL + STEREO, convention=GLY_CONV)

    ask(node, "u13-gl-undo", "What turns a methyl glycoside back into glucose and methanol?",
        [("acid", "Aqueous acid", "Acid and water hydrolyze the acetal, the same way they undo Unit 7's acetals."),
         ("water", "Neutral water alone", "A glycoside is stable in neutral water. It needs acid."),
         ("nabh", "NaBH₄", "NaBH₄ reduces a carbonyl. The glycoside has none to reduce.")],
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
    pick(node, "u13-gl-locked", "Which ring cannot open to a chain in neutral water?", opts,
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

    pick(node, "u13-rd-meet", "What does NaBH₄, then water, make from D-glucose?",
         [o("ol", glucitol, "D-glucitol", "C1's CHO becomes CH₂OH. Every stereocenter stays as it was."),
          o("acid", br2_water(glc), "D-gluconic acid", "This is an oxidation. NaBH₄ adds H, so the CHO goes down to CH₂OH."),
          o("man", nabh4(sg("man")), "D-mannitol", "Mannitol comes from mannose. Glucose's C2 is kept as it was.")],
         [glucitol], "ol",
         "Glucose is an **aldose**, a sugar whose carbonyl is a CHO at C1. "
         "An **alditol** is the sugar with its carbonyl reduced to CH₂OH. Every carbon now carries an OH. It is Unit 7's hydride step on a sugar.",
         prov("Rule R, NaBH4", S256, RED_CONV), big(glc, NAMES["glc"], "D-glucose; NaBH₄, then H₂O"), level=0, concepts=OX + CARB)

    ox = (c_ox_state(glc, chain(glc)[0]), c_ox_state(glucitol, chain(glucitol)[0]))
    ask(node, "u13-rd-what", "What changes when NaBH₄ reduces glucose?",
        [("c1", "C1's CHO becomes CH₂OH", "Hydride adds to the carbonyl carbon, then water gives the OH. Only C1 changes."),
         ("c6", "C6's CH₂OH becomes CHO", "That would be an oxidation. NaBH₄ reduces."),
         ("all", "Every OH becomes H", "NaBH₄ adds to the carbonyl. It leaves C-OH groups alone.")],
        {"c1": (1, -1), "c6": "c6", "all": "all"}, ox, "c1",
        "C1 goes from +1, an aldehyde carbon, to -1, an alcohol carbon. That drop in oxidation level is the reduction.",
        prov("Rule R, then C1's oxidation state before and after", S256, RED_CONV),
        both((glc, NAMES["glc"], "Before"), (glucitol, "D-glucitol", "After")), concepts=OX)

    ask(node, "u13-rd-ring", "Glucose is nearly all ring, with no carbonyl. How does NaBH₄ reduce all of it?",
        [("chain", "It reduces the open chain, which keeps refilling", "Ring and chain interconvert. As the chain is used up, more ring opens to replace it."),
         ("ring", "It attacks the ring's hemiacetal directly", "NaBH₄ needs a carbonyl. The ring has none."),
         ("never", "It cannot, only the chain share reacts", "The ring keeps opening as the chain is used, so all of it reacts in time.")],
        {"chain": "chain", "ring": "ring", "never": "never"}, "chain", "chain",
        "This is mutarotation's open chain at work. NaBH₄ uses up the chain, the equilibrium makes more, and the whole sample is reduced.",
        prov("the route through the open chain, stated with its source", S256, RED_CONV),
        big(sg("b_glc"), NAMES["b_glc"], "Glucose ring form"), concepts=OX + ACETAL, convention=RED_CONV)

    me_b = glycoside(sg("b_glc"))
    pick(node, "u13-rd-glycoside", "What happens when a methyl glycoside meets NaBH₄?",
         [o("same", me_b, "methyl beta-D-glucopyranoside", "The acetal cannot open, so there is no carbonyl for NaBH₄ to reduce.", "No reaction"),
          o("ol", glucitol, "D-glucitol", "Glucitol needs the chain's carbonyl. The glycoside never opens to show one."),
          o("open", sg("glc"), NAMES["glc"], "NaBH₄ cannot open an acetal. That takes aqueous acid.", "The open chain")],
         [nabh4(me_b)], "same",
         "NaBH₄ reaches a sugar through its open chain. A glycoside cannot open in neutral solution, so nothing happens.",
         prov("Rule R on the glycoside: no carbonyl, no change", S256, GLY_CONV + "; " + RED_CONV),
         big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside; NaBH₄"), concepts=OX + ACETAL, convention=RED_CONV)

    galactitol = nabh4(gal)
    ask(node, "u13-rd-meso", "Is the alditol from D-galactose and NaBH₄ chiral?",
        [("meso", "No, it is meso and its own mirror image", "Both ends are CH₂OH now, and the centers mirror each other. The molecule matches its mirror image."),
         ("d", "Yes, it stays a D sugar alcohol", "It still has four stereocenters, but its mirror image is the same molecule. That makes it achiral."),
         ("l", "Yes, it turns into an L sugar alcohol", "Reduction inverts no stereocenter. It changes only C1.")],
        {"meso": True, "d": "D", "l": "L"}, is_meso(galactitol), "meso",
        "A **meso** compound has stereocenters but is its own mirror image, so it is achiral. Making both ends CH₂OH gave galactitol that symmetry.",
        prov("Rule R, then RDKit mirror image compared", S256, RED_CONV), big(gal, NAMES["gal"], "D-galactose; NaBH₄, then H₂O"),
        level=2, concepts=STEREO + OX)

    gul = sg("gul_l")
    opts = [o("gul", gul, NAMES["gul_l"], "Reduce it and turn the chain end to end. It is the same alditol as glucose gives."),
            o("man", sg("man"), NAMES["man"], "Mannose gives mannitol, which differs from glucitol at C2."),
            o("gal", gal, NAMES["gal"], "Galactose gives galactitol, which is meso. Glucitol is not.")]
    opts = lettered("u13-rd-partner", opts, "Sugar")
    pick(node, "u13-rd-partner", "Which aldose gives the same alditol as D-glucose?", opts,
         [s for _, s, _, _, _ in opts if nabh4(s) == glucitol], "gul",
         "After reduction both ends are CH₂OH, so the chain can be read from either end. L-Gulose's chain, read backwards, is D-glucose's.",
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

    pick(node, "u13-ox-meet", "What does Br₂ in water make from D-glucose?",
         [o("aldonic", gluconic, "D-gluconic acid", "Only the CHO changes. It becomes CO₂H, and C6 stays CH₂OH."),
          o("aldaric", glucaric, "D-glucaric acid", "Both ends oxidized is what warm HNO₃ does. Br₂ water stops at the CHO."),
          o("ol", nabh4(glc), "D-glucitol", "That is the NaBH₄ product, a reduction.")],
         [gluconic], "aldonic",
         "Glucose is an **aldose**, a sugar whose carbonyl is a CHO at C1. An **aldonic acid** is an aldose with its CHO oxidized to CO₂H. Br₂ in water is mild enough to touch only that end.",
         prov("Rule R, Br2 in water", S256, OXR_CONV), big(glc, NAMES["glc"], "D-glucose; Br₂, H₂O"), level=0, concepts=OX)

    pick(node, "u13-ox-hno3", "What does warm dilute HNO₃ make from D-glucose?",
         [o("aldaric", glucaric, "D-glucaric acid", "Both chain ends become CO₂H: the CHO and the CH₂OH."),
          o("aldonic", gluconic, "D-gluconic acid", "Only one end oxidized is Br₂ water's product. HNO₃ is stronger and takes C6 too."),
          o("uronic", opsin_smiles("D-glucuronic acid"), "D-glucuronic acid", "This has only C6 oxidized and keeps the CHO. HNO₃ oxidizes both ends.")],
         [glucaric], "aldaric",
         "An **aldaric acid** has CO₂H at both ends. Warm dilute HNO₃ is strong enough to oxidize the CH₂OH end as well as the CHO.",
         prov("Rule R, warm dilute HNO3", S256, OXR_CONV), big(glc, NAMES["glc"], "D-glucose; warm HNO₃"), concepts=OX)

    b_glc = sg("b_glc")
    ask(node, "u13-ox-why-reducing", "Beta-D-glucopyranose has no CHO. Why is it still a reducing sugar?",
        [("opens", "Its ring opens to a chain with a CHO", "The hemiacetal opens, and the chain's CHO is oxidized by the test reagent."),
         ("c6", "Its C6 OH is easy to oxidize", "The test reagents work on the CHO. C6 is not the reason."),
         ("ring_o", "Its ring O reduces the reagent", "The ring O is an ether-like O. It does not react with the test reagent.")],
        {"opens": True, "c6": "c6", "ring_o": "ring_o"}, can_open(b_glc), "opens",
        "A **reducing sugar** can open to a chain with a CHO, which reduces Tollens' Ag⁺ or Benedict's Cu²⁺. A hemiacetal ring can do that.",
        prov("whether C1 is a hemiacetal, by SMARTS", S256, OXR_CONV), big(b_glc, NAMES["b_glc"], "beta-D-glucopyranose"),
        concepts=OX + ACETAL, convention=OXR_CONV)

    me_b = glycoside(b_glc)
    opts = [o("gly", me_b, "methyl beta-D-glucopyranoside", "C1 is an acetal. It cannot open in the basic test, so no CHO forms."),
            o("ring", b_glc, NAMES["b_glc"], "C1 is a hemiacetal. It opens, and the chain's CHO is oxidized."),
            o("gal", sg("a_gal"), NAMES["a_gal"], "This is a hemiacetal too. It opens and gives a positive test.")]
    opts = lettered("u13-ox-negative", opts, "Ring")
    pick(node, "u13-ox-negative", "Which ring tests negative with Tollens' reagent?", opts,
         [s for _, s, _, _, _ in opts if not can_open(s)], "gly",
         "Look at C1. A hemiacetal opens and tests positive. A glycoside's acetal stays shut in base, so it tests negative.",
         prov("whether C1 is a hemiacetal, by SMARTS on each option", S256, OXR_CONV + "; " + GLY_CONV),
         big(sg("glc"), NAMES["glc"], "D-glucose, the chain the test needs"), concepts=OX + ACETAL, convention=GLY_CONV)

    ask(node, "u13-ox-ladder", "What is C1's oxidation level after Br₂ water turns it into CO₂H?",
        [("p3", "+3, a carboxylic acid carbon", "C1 now has three bonds to O and no H."),
         ("p1", "+1, an aldehyde carbon", "+1 is where C1 started, as the CHO."),
         ("m1", "-1, an alcohol carbon", "-1 is the alditol's C1, after NaBH₄.")],
        {"p3": 3, "p1": 1, "m1": -1}, c_ox_state(gluconic, chain(gluconic)[0]), "p3",
        "Count bonds to O as plus and H as minus. Alditol C1 is -1, the CHO carbon of the sugar is +1, aldonic acid C1 is +3. Each step is a two-electron change.",
        prov("RDKit oxidation state at C1", S256), big(gluconic, "D-gluconic acid", "The product, an aldonic acid"), concepts=OX)

    ask(node, "u13-ox-glyc-why", "Why does a methyl glycoside fail the Tollens test?",
        [("shut", "Its acetal does not open in base", "No opening means no CHO, and the CHO is what the reagent oxidizes."),
         ("no_oh", "It has no OH groups at all", "It still has OH on C2, C3, C4 and C6. Only C1 lost its OH."),
         ("methyl", "The CH₃ blocks the silver ion", "Size is not the issue. The missing CHO is.")],
        {"shut": False, "no_oh": "no_oh", "methyl": "methyl"}, can_open(me_b), "shut",
        "Tollens' test runs in base. An acetal survives base, so the ring never opens and no CHO appears.",
        prov("whether C1 is a hemiacetal, by SMARTS", S256, GLY_CONV), big(me_b, "methyl beta-D-glucopyranoside", "A methyl glycoside"),
        concepts=OX + ACETAL, convention=GLY_CONV)

    galactaric = hno3(gal)
    ask(node, "u13-ox-meso", "Is the aldaric acid from D-galactose and warm HNO₃ chiral?",
        [("meso", "No, it is meso", "Both ends are CO₂H, and the centers mirror each other, so it is its own mirror image."),
         ("d", "Yes, it is still a D acid", "It has four stereocenters, but its mirror image is the same molecule."),
         ("l", "Yes, it turns L", "Oxidation changes the chain ends, not the stereocenters.")],
        {"meso": True, "d": "D", "l": "L"}, is_meso(galactaric), "meso",
        "The same symmetry as galactitol. Matching ends turn galactose's chain into a meso compound.",
        prov("Rule R, then RDKit mirror image compared", S256, OXR_CONV), big(gal, NAMES["gal"], "D-galactose; warm HNO₃"),
        level=2, concepts=STEREO + OX)

    b_glc_ = b_glc
    rows = [("br2", "Br₂ in water", "An aldonic acid", br2_water(glc), "Br₂ water oxidizes only the CHO, to CO₂H."),
            ("hno3", "Warm dilute HNO₃", "An aldaric acid", hno3(glc), "Warm HNO₃ oxidizes both ends to CO₂H."),
            ("nabh4", "NaBH₄, then water", "An alditol", nabh4(glc), "NaBH₄ reduces the CHO to CH₂OH."),
            ("meoh", "CH₃OH with acid", "A methyl glycoside", glycoside(b_glc_), "Acid and methanol turn the C1 OH into OCH₃.")]
    match(node, "u13-ox-match", "Match each reagent on D-glucose with what it gives.",
          "Each reagent touches one part of the sugar. Think about which end, or which OH.",
          [(pid, left, right, why, kind_of(product)) for pid, left, right, product, why in rows],
          "Br₂ water and HNO₃ oxidize, NaBH₄ reduces, and acid with an alcohol makes the acetal. Each product name says what changed.",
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


def centers_differ(a: str, b: str) -> list[int]:
    """Chain positions whose CIP label differs between two open sugars of one chain."""
    return [k for k in stereo_positions(a) if cip_at(a, k) != cip_at(b, k)]


def quiz_a() -> None:
    global PROJECTION
    PROJECTION = "fischer"
    try:
        _quiz_a()
    finally:
        PROJECTION = None


def _quiz_a() -> None:
    """Stage A: u13-fischer only. R/S, D or L, counting centers, epimers and enantiomers on new sugars."""
    q = QA
    fru = sg("fru")
    far = far_position(fru)
    ask(q, "u13-qa-ketose-far", "Which stereocenter sets D or L in D-fructose?",
        [("c5", "C5, the one farthest from the carbonyl", "C3, C4 and C5 are the stereocenters. C5 is farthest from the carbonyl, so it sets D or L."),
         ("c3", "C3, the one nearest the carbonyl", "C3 is the closest stereocenter to the carbonyl. D or L is read at the farthest one."),
         ("c6", "C6, the last carbon", "C6 is a CH₂OH with two H, so it is not a stereocenter.")],
        {"c5": 5, "c3": 3, "c6": 6}, far, "c5",
        "Fructose is a **ketose**, a sugar whose carbonyl sits inside the chain. The rule is the same. Find the stereocenters, C3 to C5 here, and read D or L at the one farthest from the carbonyl.",
        prov("Rule N and RDKit stereocenters on fructose", S253, DL_CONV), big(fru, NAMES["fru"], "D-fructose, open chain"),
        level=2, concepts=STEREO, convention=DL_CONV)

    glc = sg("glc")
    c2 = cip_at(glc, 2)
    drawn, real = fischer_turn(glc, 2)
    ask(q, "u13-qa-c2-rs", "Is C2 of D-glucose R or S?",
        [("r", "R configuration", f"OH ranks first, the CHO second, C3 third, H last. The page turn is {drawn}; H points at you, so it is {real}."),
         ("s", "S configuration", "Rank again: the CHO carbon has two bonds to O, so it beats C3, which has one."),
         ("none", "Neither, C2 is not a stereocenter", "C2 holds OH, CHO, C3 and H: four different groups.")],
        {"r": "R", "s": "S", "none": None}, c2, "r",
        "Rank by first atom, then the atoms next out. OH beats both carbons. The CHO carbon (O, O, H) beats C3 (O, C, H). "
        "OH to CHO to C3 runs " + drawn + " on the page. H sits on a side bond, toward you, so the real turn is " + real + ": C2 is R.",
        prov("RDKit CIP label at C2", S253), big(glc, NAMES["glc"], "D-glucose, open chain"), level=2, concepts=STEREO)

    rib = opsin_smiles("aldehydo-D-ribose")
    n_rib = len(stereo_positions(rib))
    ask(q, "u13-qa-ribose-count", "How many stereocenters does D-ribose have?",
        [("three", "Three, C2 to C4", "C2, C3 and C4 each hold four different groups."),
         ("four", "Four, C2 to C5", "C5 is the CH₂OH end with two H. It is not a stereocenter."),
         ("five", "Five, one on every carbon", "C1 is the flat carbonyl carbon and C5 has two H. Neither counts.")],
        {"three": 3, "four": 4, "five": 5}, n_rib, "three",
        "A stereocenter needs four different groups. The carbonyl carbon and the CH₂OH end never qualify, so a five-carbon aldose has three.",
        prov("RDKit stereocenters on ribose", S253), big(rib, "aldehydo-D-ribose", "D-ribose, open chain"), level=2, concepts=STEREO)

    opts = [o("d", sg("gal"), NAMES["gal"], "Its far center, C5, is R, set like D-glyceraldehyde. So it is a D sugar."),
            o("l_gal", opsin_smiles("aldehydo-L-galactose"), "aldehydo-L-galactose", "Its far center is S, the mirror of D-glyceraldehyde. So it is L."),
            o("l_man", opsin_smiles("aldehydo-L-mannose"), "aldehydo-L-mannose", "Its far center is S. However the other centers sit, S there makes it L.")]
    opts = lettered("u13-qa-dl", opts, "Sugar")
    pick(q, "u13-qa-dl", "Which of these is a D sugar?", opts,
         [s for _, s, _, _, _ in opts if dl(s) == "D"], "d",
         "Only the far center decides. R there, like D-glyceraldehyde, is D. S there is L, whatever the other centers do.",
         prov("Rule D on each option", S253, DL_CONV), big(sg("gly_d"), NAMES["gly_d"], "D-glyceraldehyde, the reference"),
         level=2, concepts=STEREO, convention=DL_CONV)

    allo = opsin_smiles("aldehydo-D-allose")
    diff = centers_differ(glc, allo)
    ask(q, "u13-qa-allose", "At which stereocenter do D-allose and D-glucose differ?",
        [("c3", "C3", "Only C3 is inverted, so allose is the C3 epimer of glucose."),
         ("c2", "C2", "C2 is set the same way in both. The C2 epimer of glucose is mannose."),
         ("c4", "C4", "C4 is the same in both. The C4 epimer of glucose is galactose.")],
        {"c3": [3], "c2": [2], "c4": [4]}, diff, "c3",
        "Compare the two sugars center by center. Only C3 differs, so they are **epimers**, sugars that differ at one stereocenter.",
        prov("RDKit CIP labels compared center by center", S253),
        both((glc, NAMES["glc"], "D-glucose"), (allo, "aldehydo-D-allose", "D-allose")), level=2, concepts=STEREO)

    ery, thr = sg("ery"), sg("thr")
    if centers_differ(ery, thr) != [2]:
        fail("u13-qa-tetroses: the text says erythrose and threose differ at C2 only, and RDKit disagrees")
    ask(q, "u13-qa-tetroses", "D-erythrose and D-threose differ only at C2. How are they related?",
        [("dia", "Diastereomers, not mirror images", "One of two centers differs. Mirror images would differ at both."),
         ("enant", "Enantiomers, mirror images", "Both are D, so C3 is set the same way. A mirror image inverts every center."),
         ("same", "The same sugar drawn twice", "C2 is set differently, so they cannot lie on top of each other.")],
        {"dia": "diastereomers", "enant": "enantiomers", "same": "same"}, relation(ery, thr), "dia",
        "Enantiomers differ at every stereocenter. These two share C3 and differ only at C2, so they are diastereomers.",
        prov("RDKit: canonical SMILES and mirror image compared", S253),
        both((ery, NAMES["ery"], "D-erythrose"), (thr, NAMES["thr"], "D-threose")), level=2, concepts=STEREO)


def quiz_b_held(q: str, a_man: str) -> None:
    """Two quiz B items held with u13-anomers and Stage A (owner question 10): alpha or beta, and D or L."""
    if alpha_beta(a_man) != "alpha":
        fail("u13-qb-man-anomer: rule A does not give alpha for alpha-D-mannopyranose")
    ask(q, "u13-qb-man-anomer", "Is this D-mannose ring the alpha or the beta anomer?",
        [("alpha", "Alpha anomer", "The C1 OH and the CH₂OH sit on opposite faces. In a D sugar that is alpha."),
         ("beta", "Beta anomer", "Beta puts the C1 OH on the CH₂OH face. Here they are on opposite faces."),
         ("none", "Neither, C1 is not a stereocenter", "C1 holds OH, the ring O, C2 and H. It is a stereocenter.")],
        {"alpha": "alpha", "beta": "beta", "none": None}, alpha_beta(a_man), "alpha",
        "Find C1, the carbon with two O atoms. In a D sugar, a C1 OH opposite the CH₂OH is alpha and one on the same face is beta.",
        prov("Rule A in 3-D, checked against the OPSIN name", S255, AB_CONV), big(a_man, "alpha-D-mannopyranose", "D-mannopyranose, one anomer"),
        level=2, concepts=STEREO + ACETAL, convention=AB_CONV)

    b_lglc = opsin_smiles("beta-L-glucopyranose")
    got = dl(open_ring(b_lglc))
    ask(q, "u13-qb-space-dl", "Is this ring a D sugar or an L sugar?",
        [("l", "L, its far center is S", "Opening changes only C1. C5 keeps its S label, the mirror of D-glyceraldehyde, so the sugar is L."),
         ("d", "D, like most sugars", "Most natural sugars are D, but this one's C5 is S. S at the far center is L."),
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
    ask(q, "u13-qb-ribose-ring", "How many atoms form the ring when D-ribose's C4 OH closes it?",
        [("five", "5", "Carbons are numbered from the carbonyl end, so the carbonyl carbon is C1. The ring holds C1, C2, C3, C4 and the O that joins C4 to C1."),
         ("six", "6", "Six is glucose's ring, closed by its C5 OH. Here the C4 OH closes, so the ring is one atom smaller."),
         ("four", "4", "C1 to C4 is four carbons. The ring O is a ring atom too, which makes five.")],
        {"five": 5, "six": 6, "four": 4}, rsize, "five",
        "Count from the carbonyl carbon to the carbon whose OH closes the ring, then add the O. C1 to C4 is four carbons, plus O makes five.",
        prov("Rule C on ribose with the C4 OH, ring size counted by RDKit", S255, RING_CONV),
        big(rib, "aldehydo-D-ribose", "D-ribose, open chain"), level=2, concepts=ACETAL)

    a_man = opsin_smiles("alpha-D-mannopyranose")
    if Q10 in ("wedges", "renderer"):  # held with u13-anomers and Stage A: these two items test what those lessons teach
        global PROJECTION
        PROJECTION = "haworth"
        try:
            quiz_b_held(q, a_man)
        finally:
            PROJECTION = None

    man = sg("man")
    mpyr, _ = close(man, 5)
    et_flat = glycoside(mpyr, "CC")
    pick(q, "u13-qb-man-ethyl", "Which glycoside forms from D-mannose, ethanol and acid?",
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
    ask(q, "u13-qb-gal-both", "What forms over time from pure beta-D-galactopyranose in water?",
        [("both", "Alpha and beta, as the ring opens and recloses", "The chain's flat carbonyl can close from either face, so alpha forms beside beta."),
         ("beta", "Only beta, the form it started as", "Opening makes C1 flat. Closing can set it either way, so alpha appears too."),
         ("chain", "Only the open chain, which stays open", "The chain closes again. Mutarotation is opening and closing, back and forth.")],
        {"both": ["alpha", "beta"], "beta": ["beta"], "chain": []}, reformed, "both",
        "The ring opens to the chain, and C1 becomes a flat carbonyl. Closing again can set C1 either way, so both anomers form.",
        prov("Rule O, then rule C at the C5 OH, then rule A on both rings", S255, MUTA_CONV),
        big(b_gal0, NAMES["b_gal"], "beta-D-galactopyranose"), level=2, concepts=ACETAL + STEREO, convention=MUTA_CONV)

    a_gal = sg("a_gal")
    gal = sg("gal")
    pick(q, "u13-qb-gal-open", "Which chain forms when this galactose ring opens?",
         [o("gal", gal, NAMES["gal"], "Only the C1 to ring O bond breaks. C2 to C5 keep their settings, so it is D-galactose.", "D-galactose, open chain"),
          o("glc", sg("glc"), NAMES["glc"], "Glucose differs at C4. Opening the ring touches only C1.", "D-glucose, open chain"),
          o("l_gal", opsin_smiles("aldehydo-L-galactose"), "aldehydo-L-galactose", "L-galactose would need every center inverted. Opening inverts none.", "L-galactose, open chain")],
         [open_ring(a_gal)], "gal",
         "Opening a hemiacetal ring undoes the ring closing. The carbonyl comes back at C1 and every other center is kept.",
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
    pick(q, "u13-qb-mutarotates", "Which ring mutarotates in neutral water?", opts,
         [s for _, s, _, _, _ in opts if can_open(s)], "ring",
         "Mutarotation runs through the open chain, so the ring has to open. Only a hemiacetal, an OH on C1, can. A glycoside's acetal stays shut.",
         prov("whether C1 keeps an OH, by SMARTS on each option", S256, GLY_CONV + "; " + MUTA_CONV),
         big(sg("glc"), NAMES["glc"], "The open chain mutarotation needs"), level=2, concepts=ACETAL + STEREO, convention=GLY_CONV)

    fru = sg("fru")
    _, fsize = close(fru, 6)
    ask(q, "u13-qb-fru-six", "How many atoms form the ring when fructose's C6 OH closes it?",
        [("six", "6", "Fructose's carbonyl carbon is C2. The ring holds C2, C3, C4, C5, C6 and the O."),
         ("seven", "7", "C1 sits outside the ring as CH₂OH. The count starts at the carbonyl carbon, C2."),
         ("five", "5", "Five is the ring the C5 OH closes. The C6 OH reaches one carbon further.")],
        {"six": 6, "seven": 7, "five": 5}, fsize, "six",
        "Always count from the carbonyl carbon to the OH carbon, then add the O. C2 to C6 is five carbons, plus O makes six.",
        prov("Rule C on fructose with the C6 OH, ring size counted by RDKit", S255, RING_CONV),
        big(fru, NAMES["fru"], "D-fructose, open chain"), level=2, concepts=ACETAL + CARB)

    b_gal = sg("b_gal")
    ask(q, "u13-qb-gal-fix", "How are the two galactose anomers related?",
        [("dia", "They differ only at C1: diastereomers", "C2 to C5 match. Mirror images would differ at all five centers."),
         ("right", "They are mirror images: enantiomers", "Both are D, so C5 is set the same way in each. They are not mirror images."),
         ("same", "They are one molecule drawn two ways", "The C1 OH points to a different face, so they are different molecules.")],
        {"dia": "diastereomers", "right": "enantiomers", "same": "same"}, relation(a_gal, b_gal), "dia",
        "Anomers differ at the anomeric carbon only. One center out of five changes, so they are diastereomers.",
        prov("RDKit: canonical SMILES and mirror image compared", S255),
        both((a_gal, NAMES["a_gal"], "One anomer"), (b_gal, NAMES["b_gal"], "The other anomer")), level=2, concepts=STEREO)


def quiz_c() -> None:
    """Stage C: u13-reduction, u13-oxidation, with spaced Stage A and B items. u13-periodic is not built, so it is not asked."""
    q = QC
    man = sg("man")
    glc = sg("glc")
    mannitol = nabh4(man)
    pick(q, "u13-qc-man-red", "What does NaBH₄, then water, make from D-mannose?",
         [o("ol", mannitol, "D-mannitol", "C1's CHO becomes CH₂OH. C2 to C5 stay as mannose had them."),
          o("acid", br2_water(man), "D-mannonic acid", "That is an oxidation, Br₂ water's product. NaBH₄ adds H."),
          o("glc", nabh4(glc), "D-glucitol", "Glucitol comes from glucose. Mannose's C2 is kept as it was.")],
         [mannitol], "ol",
         "NaBH₄ reduces the carbonyl to CH₂OH and touches no stereocenter. The alditol keeps mannose's centers, so it is D-mannitol.",
         prov("Rule R, NaBH4", S256, RED_CONV), big(man, NAMES["man"], "D-mannose; NaBH₄, then H₂O"), level=2, concepts=OX + CARB, convention=RED_CONV)

    a_man = opsin_smiles("alpha-D-mannopyranose")
    me_man = opsin_smiles("methyl beta-D-mannopyranoside")
    opts = [o("gly", me_man, "methyl beta-D-mannopyranoside", "C1 is an acetal. It stays shut in the basic test, so no CHO forms."),
            o("ring", a_man, "alpha-D-mannopyranose", "C1 is a hemiacetal. The ring opens and the CHO is oxidized."),
            o("chain", sg("gal"), NAMES["gal"], "The chain already has a free CHO, so it tests positive.")]
    opts = lettered("u13-qc-space-tollens", opts, "Sugar")
    pick(q, "u13-qc-space-tollens", "Which sugar tests negative with Benedict's reagent?", opts,
         [s for _, s, _, _, _ in opts if not can_open(s)], "gly",
         "A sugar that can show a CHO reduces the reagent. A free chain or a hemiacetal ring can. A glycoside, an acetal at C1, cannot open, so it tests negative.",
         prov("whether each option can open, by SMARTS", S256, OXR_CONV + "; " + GLY_CONV),
         big(man, NAMES["man"], "D-mannose, open chain"), level=2, concepts=OX + ACETAL, convention=GLY_CONV)

    gal = sg("gal")
    galactonic = br2_water(gal)
    pick(q, "u13-qc-gal-br2", "What does Br₂ in water make from D-galactose?",
         [o("aldonic", galactonic, "D-galactonic acid", "Only the CHO becomes CO₂H. C6 stays CH₂OH."),
          o("aldaric", hno3(gal), "galactaric acid", "Both ends oxidized is warm HNO₃'s product. Br₂ water stops at the CHO."),
          o("ol", nabh4(gal), "galactitol", "That is the NaBH₄ product. Br₂ water oxidizes.")],
         [galactonic], "aldonic",
         "Br₂ water is mild. It oxidizes the CHO to CO₂H and leaves the CH₂OH end, so the product is an aldonic acid.",
         prov("Rule R, Br2 in water", S256, OXR_CONV), big(gal, NAMES["gal"], "D-galactose; Br₂, H₂O"), level=2, concepts=OX, convention=OXR_CONV)

    allo = opsin_smiles("aldehydo-D-allose")
    opts = [o("allo", allo, "aldehydo-D-allose", "Reduced, both ends are CH₂OH and the centers mirror each other. Allitol is meso."),
            o("glc", glc, NAMES["glc"], "Glucitol has no mirror plane. Its mirror image is a different molecule, so it is chiral."),
            o("man", man, NAMES["man"], "Mannitol has matching ends, but its centers do not mirror each other. It is chiral.")]
    opts = lettered("u13-qc-meso", opts, "Sugar")
    pick(q, "u13-qc-meso", "Which aldose gives a meso alditol with NaBH₄?", opts,
         [s for _, s, _, _, _ in opts if is_meso(nabh4(s))], "allo",
         "Reduction makes both ends CH₂OH. The alditol is **meso** only if the centers then mirror each other top to bottom, so it is its own mirror image.",
         prov("Rule R on each option, then RDKit mirror image compared", S256, RED_CONV),
         big(gal, NAMES["gal"], "D-galactose, whose alditol is meso"), level=2, concepts=STEREO + OX, convention=RED_CONV)

    n_mannitol = len(stereo_atoms(mannitol))
    ask(q, "u13-qc-space-count", "How many stereocenters does D-mannitol have?",
        [("four", "Four, C2 to C5", "C2 to C5 each still hold four different groups. Reduction changed only C1."),
         ("three", "Three, one was lost", "No center is lost. C1 becomes CH₂OH, which is not a stereocenter, but it was not one before either."),
         ("five", "Five, C1 joins them", "C1 is now CH₂OH, with two H. It is not a stereocenter.")],
        {"four": 4, "three": 3, "five": 5}, n_mannitol, "four",
        "The chain had four stereocenters, C2 to C5. NaBH₄ changes only C1, which becomes CH₂OH, so four remain.",
        prov("Rule R, then RDKit stereocenters", S256, RED_CONV), big(mannitol, "D-mannitol", "D-mannitol"), level=2, concepts=STEREO + OX)

    glucaric = hno3(glc)
    c6 = (c_ox_state(glc, chain(glc)[-1]), c_ox_state(glucaric, chain(glucaric)[-1]))
    ask(q, "u13-qc-c6-level", "How does C6's oxidation level change when warm HNO₃ turns it into CO₂H?",
        [("m1p3", "From −1 to +3", "C6 starts as CH₂OH: one bond to O, two H, so −1. As CO₂H it has three bonds to O and no H, so +3."),
         ("p1p3", "From +1 to +3", "+1 is an aldehyde carbon, C1's start. C6 starts as an alcohol carbon."),
         ("m1p1", "From −1 to +1", "+1 would stop at an aldehyde. HNO₃ takes C6 all the way to the acid.")],
        {"m1p3": (-1, 3), "p1p3": (1, 3), "m1p1": (-1, 1)}, c6, "m1p3",
        "Count each bond to O as plus one and each H as minus one. CH₂OH is −1 and CO₂H is +3, a four-electron oxidation at C6.",
        prov("RDKit oxidation state at C6 before and after rule R", S256, OXR_CONV),
        both((glc, NAMES["glc"], "Before"), (glucaric, "D-glucaric acid", "After")), level=2, concepts=OX, convention=OXR_CONV)

    b_gal = sg("b_gal")
    galactitol = nabh4(open_ring(b_gal))
    pick(q, "u13-qc-ring-red", "What does NaBH₄, then water, make from this galactose ring?",
         [o("ol", galactitol, "galactitol", "The hemiacetal opens to the chain, and NaBH₄ reduces the chain's CHO. All of it ends as the alditol."),
          o("same", b_gal, NAMES["b_gal"], "The ring has no carbonyl, but it opens to a chain that does. It does not stay unchanged.", "No reaction"),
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
    "u13-glycoside": ["u13-gl-group", "u13-gl-open", "u13-gl-locked", "u13-gl-undo"],
    "u13-reduction": ["u13-rd-what", "u13-rd-glycoside", "u13-rd-meso"],
    "u13-oxidation": ["u13-ox-hno3", "u13-ox-negative", "u13-ox-why-reducing", "u13-ox-ladder"],
}
# 5 Dec 2026 (orgo2-dec04, piece units-10-13): with u13-anomers built (Q10 default) the exam has 18; the task raises it
# to 20, so u13-gl-undo and u13-ox-why-reducing join, each a level 1 or 2 item from Stage B or C (the plan keeps the
# exam to Stages B and C). check_exam holds the count at 20.
EXAM_SIZE = 20


def check_exam() -> None:
    flat = [i for node, ids in EXAM.items() if node not in HELD for i in ids]
    if not HELD and (len(flat) != EXAM_SIZE or len(set(flat)) != EXAM_SIZE):
        fail(f"exam: {len(flat)} items ({len(set(flat))} distinct), the exam size is {EXAM_SIZE}")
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

import u13_dec04 as D  # noqa: E402  5 Dec 2026 (orgo2-dec04): u13-periodic and the five side quests
import u13_ring_closing as RC  # noqa: E402  14 Dec 2026: the ring-closing hint animation and the hint ladder

# The ring-closing animations by id, and the hint ladder of each question that has one (u13_ring_closing.build).
RING_CLOSINGS: dict[str, dict] = {}
HINT_LADDERS: dict[str, dict] = {}
OUT_RING = OUT.parent / "ringClosing.ts"
OUT_LADDERS = OUT.parent / "hintLadders.ts"


def hint_ladders() -> None:
    """The reworded question each ring question shows on the first Hint press, and the animation behind its
    second. Run after node_hemiacetal, whose questions it reads the right answers from."""
    keys: dict[str, str] = {}
    for entry in POOLS.get("u13-hemiacetal", []):
        beat = entry["item"].get("beat") if not entry.get("__match__") else None
        if beat:
            keys[beat["id"]] = [o["text"] for o in beat["options"] if o["id"] == beat["correctOptionId"]][0]
    RC.bind(sys.modules[__name__])
    try:
        closings, ladders = RC.build(sg("glc"), sg("fru"), keys)
    except Exception as exc:  # noqa: BLE001
        if not COLLECT:
            fail(f"hint ladders: {type(exc).__name__}: {exc}")
        return
    for beat_id in ladders:
        if not COLLECT and beat_id not in keys:
            fail(f"hint ladder {beat_id}: no such question in u13-hemiacetal")
    RING_CLOSINGS.update(closings)
    HINT_LADDERS.update(ladders)


def dec04(node: str, builder, projection: str | None) -> None:
    """One u13_dec04 lesson, drawn as `projection` (None, "fischer" or "haworth"). An error is a refusal, not a crash."""
    global PROJECTION
    PROJECTION = projection
    try:
        builder()
    except Exception as exc:  # noqa: BLE001
        if not COLLECT:
            fail(f"{node}: {type(exc).__name__}: {exc}")
    finally:
        PROJECTION = None


def build() -> None:
    check_d_is_r()
    check_anomer_names()
    # The plan's three sections in order, each closed by its quiz (1 Dec 2026).
    # u13-fischer, quiz A and u13-anomers wait on owner question 10 (HELD, see the docstring).
    if "u13-fischer" not in HELD:
        node_fischer()
        quiz_a()
    node_hemiacetal()
    hint_ladders()
    if "u13-anomers" not in HELD:
        node_anomers()
    node_mutarotation()
    node_glycoside()
    D.bind(sys.modules[__name__])
    dec04("u13-protect", D.node_protect, None)
    quiz_b()
    node_reduction()
    dec04("u13-kiliani", D.node_kiliani, "fischer")
    dec04("u13-wohl", D.node_wohl, "fischer")
    node_oxidation()
    dec04("u13-tests", D.node_tests, None)
    dec04("u13-osazone", D.node_osazone, None)
    dec04("u13-periodic", D.node_periodic, "haworth")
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
 * RDKit stereocenters and CIP labels, D or L rebuilt as glyceraldehyde, ring
 * closure and opening as graph edits, alpha or beta from a 3-D embedding,
 * glycoside, NaBH4, Br2 water and HNO3 as graph edits, meso by mirror image,
 * every name read back by OPSIN), and the script refuses to write this file
 * when an authored key disagrees with what it derived. Every rule a student
 * reads carries its OpenStax ch. 25 section in the entry's provenance.
 *
 * Open chains in Stage A, u13-kiliani and u13-wohl are Fischer projections,
 * rings in u13-anomers and u13-periodic Haworth projections, each a 3-D model
 * RDKit reads back as the sugar (owner default Q10, 5 Dec 2026); the rest are
 * skeletal structures with wedges. u13-periodic and the five side quests come
 * from scripts/u13_dec04.py.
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


RING_HEADER = '''/**
 * The ring-closing hint animations of Unit 13: every step and every frame.
 * GENERATED by scripts/u13_pools.py (the work is in scripts/u13_ring_closing.py).
 * Do not edit by hand: edit the script and rerun it.
 *
 * Each entry is one sugar closing one ring. `states` are the three molecules
 * of the closure as RDKit made them (open chain, zwitterion, hemiacetal), each
 * checked for the same formula and the same total charge, the last one equal
 * to the ring the unit's own ring-closure rule derives. `keyframes` hold the
 * same atoms in the same order from the open chain to the regular ring, so
 * the player moves atoms and never cross-fades two drawings. The type, and
 * what every field means, is in beats/mcq/ringClosing.ts.
 *
 * Loaded only when a student asks for the animation (RingClosingPlayer.tsx),
 * so none of this rides on the lesson's first load.
 */
import type { RingClosing } from "../../beats/mcq/ringClosing";
'''

LADDER_HEADER = '''/**
 * The hint ladders of Unit 13: for each question that has one, the reworded
 * question the first Hint press shows, and the id of the animation the second
 * press ("Show me") opens.
 * GENERATED by scripts/u13_pools.py (the words are in scripts/u13_ring_closing.py).
 * Do not edit by hand: edit the script and rerun it.
 *
 * Read by beats/mcq/hint.ts (hintLadderFor). The animations themselves are in
 * ringClosing.ts, which is loaded only when one is opened.
 */
import type { HintLadder } from "../../beats/mcq/hint";
'''


def emit_ring() -> str:
    return "\n".join([RING_HEADER, "/** The animations, keyed by the id a hint ladder names. */",
                      "export const U13_RING_CLOSINGS: Readonly<Record<string, RingClosing>> = "
                      + json.dumps(RING_CLOSINGS, ensure_ascii=False, indent=1) + ";\n"])


def emit_ladders() -> str:
    return "\n".join([LADDER_HEADER, "/** The ladders, keyed by question id. */",
                      "export const U13_HINT_LADDERS: Readonly<Record<string, HintLadder>> = " + ts(HINT_LADDERS) + ";\n"])


def reset() -> None:
    RING_CLOSINGS.clear()
    HINT_LADDERS.clear()
    for table in (POOLS, VISUALS, TILES, SORT_FIGURES, CONVENTIONS):
        table.clear()
    for seq in (CORRECT_INDEX, NAME_CHECKS, FAILURES, NOTES, UNNUMBERED):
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
    extra = {OUT_RING: emit_ring(), OUT_LADDERS: emit_ladders()}
    if any(EM_DASH in t for t in extra.values()):
        print("REFUSED: an em dash reached the output")
        return 1
    if check:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == text
        same = same and all(path.exists() and path.read_text(encoding="utf-8") == t for path, t in extra.items())
        print("up to date" if same else f"STALE: {OUT.relative_to(REPO)} differs from the script")
        return 0 if same else 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    for path, t in extra.items():
        path.write_text(t, encoding="utf-8", newline="\n")
    total = 0
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
        total += len(entries)
    print(f"total: {total}")
    print("answer slot spread: " + ", ".join(f"{s}: {CORRECT_INDEX.count(s)}" for s in range(4)))
    print("entries resting on a cited rule:")
    for k, v in CONVENTIONS.items():
        print(f"  {k}: {v}")
    print("questions that name a carbon by number, with no numbered drawing (rule N has no single answer there): "
          + (", ".join(UNNUMBERED) or "none"))
    print("ring-closing animations: " + (", ".join(RING_CLOSINGS) or "none")
          + "; hint ladders: " + ", ".join(f"{k} ({v.get('animation', 'words only')})" for k, v in HINT_LADDERS.items()))
    for n_ in NOTES:
        if n_.startswith("ring closing"):
            print("  " + n_)
    print(f"wrote {OUT.relative_to(REPO)}")
    print(f"wrote {OUT_RING.relative_to(REPO)} and {OUT_LADDERS.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
