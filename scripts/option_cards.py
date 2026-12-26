"""
Drawings for answer cards the unit generators share (owner, 25 Dec 2026: an
answer that is a molecule is drawn, the way an exam draws it).

Three kinds:

  small(key)       one small molecule or ion from SMALL (water, CO2, N2 ...).
                   A one-atom molecule is drawn with its H as bonds, so it reads
                   as a structure and not as a formula.
  together(a, b)   two drawings on one card with a plus between them, for an
                   answer that is a pair of molecules.
  numbered(fig)    a ring with C1 to C6 written on it, for "Pick the carbons"
                   questions (src/game/beats/mcq/carbonPick.ts).

The drawing itself is scripts/u0_pools.py figure(), from RDKit. SMALL gives each
molecule's formula beside its SMILES and RDKit has to agree, so a wrong SMILES
stops the run. No reaction is decided here: each generator still derives its key.

Imported by scripts/u2_tools_pools.py, u3, u5, u7, u8, u9 and u10_pools.py.
"""
from __future__ import annotations

import math
import re

from rdkit import Chem
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

import u0_pools as u0

W, H = u0.W, u0.H_FIG

# key: (SMILES, name shown after the answer, formula RDKit must agree with)
SMALL: dict[str, tuple[str, str, str]] = {
    "water": ("O", "water", "H2O"),
    "hydroxide": ("[OH-]", "hydroxide", "HO-"),
    "amide": ("[NH2-]", "amide ion", "H2N-"),
    "ammonia": ("N", "ammonia", "H3N"),
    "h2s": ("S", "hydrogen sulfide", "H2S"),
    "hcl": ("Cl", "hydrogen chloride", "HCl"),
    "h2": ("[H][H]", "hydrogen", "H2"),
    "n2": ("N#N", "nitrogen", "N2"),
    "co2": ("O=C=O", "carbon dioxide", "CO2"),
    "co": ("[C-]#[O+]", "carbon monoxide", "CO"),
    "methanol": ("CO", "methanol", "CH4O"),
    "ethanol": ("CCO", "ethanol", "C2H6O"),
    "ethoxide": ("CC[O-]", "ethoxide", "C2H5O-"),
    "dimethylamine": ("CNC", "dimethylamine", "C2H7N"),
    "trimethylamine": ("CN(C)C", "trimethylamine", "C3H9N"),
    "diazomethane": ("C=[N+]=[N-]", "diazomethane", "CH2N2"),
    "hydrazoic": ("N=[N+]=[N-]", "hydrazoic acid", "HN3"),
    "nitrite": ("O=N[O-]", "nitrite", "NO2-"),
    "nitrate": ("O=[N+]([O-])[O-]", "nitrate", "NO3-"),
    "nitric": ("O=[N+]([O-])O", "nitric acid", "HNO3"),
    "nitronium": ("O=[N+]=O", "nitronium ion", "NO2+"),
    "acylium": ("CC#[O+]", "acylium ion", "C2H3O+"),
    "acetyl_anion": ("C[C-]=O", "acetyl anion", "C2H3O-"),
    "acetyl_radical": ("C[C]=O", "acetyl radical", "C2H3O"),
    "socl2": ("ClS(Cl)=O", "thionyl chloride", "Cl2OS"),
    "oxalyl": ("O=C(Cl)C(=O)Cl", "oxalyl chloride", "C2Cl2O2"),
}

# Written with every atom shown: a skeletal corner in the middle of a straight line cannot be seen.
STRAIGHT = {"co2", "co", "n2", "acylium"}


def small(key: str) -> dict:
    """One molecule of SMALL, drawn and named."""
    smi, name, formula = SMALL[key]
    m = u0.mol(smi)
    if CalcMolFormula(m) != formula:
        raise ValueError(f"option card {key}: RDKit reads {smi} as {CalcMolFormula(m)}, the table says {formula}")
    before = len(u0.FAILURES)
    if key == "h2":
        # RDKit's coordinate builder has no layout for two hydrogens alone, so the one bond is laid flat here.
        fig = {"bonds": [{"x1": 51.0, "y1": 44.0, "x2": 69.0, "y2": 44.0}],
               "labels": [{"x": x, "y": 49.0, "t": "H", "size": 13} for x in (45.0, 75.0)]}
    else:
        fig = u0.figure(smi, explicit_h=key in STRAIGHT and key != "acylium")
    if key == "acylium":
        fig = _name_corner(smi, fig)
    if any(a.GetNumRadicalElectrons() for a in m.GetAtoms()):
        fig = _odd_electron(smi, fig)
    if len(u0.FAILURES) != before:
        raise ValueError(f"option card {key}: {u0.FAILURES[before:]}")
    return {"figure": fig, "name": name}


def _where(smi: str) -> dict[int, tuple[float, float]]:
    at: dict[int, tuple[float, float]] = {}
    u0.figure(smi, where=at)
    return at


def _name_corner(smi: str, fig: dict) -> dict:
    """Write the C on the middle carbon of a straight C-C#O, and trim its two bonds to clear the letter."""
    m = u0.mol(smi)
    c = next(a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and a.GetDegree() == 2)
    x, y = _where(smi)[c]
    bonds = []
    for b in fig["bonds"]:
        b = dict(b)
        for p, q in (("1", "2"), ("2", "1")):
            if abs(b["x" + p] - x) < 0.2 and abs(b["y" + p] - y) < 0.2:
                dx, dy = b["x" + q] - x, b["y" + q] - y
                far = (dx * dx + dy * dy) ** 0.5
                b["x" + p], b["y" + p] = round(x + 6 * dx / far, 1), round(y + 6 * dy / far, 1)
        bonds.append(b)
    return {**fig, "bonds": bonds, "labels": [{"x": x, "y": round(y + 5, 1), "t": "C", "size": 13}, *fig["labels"]]}


def _odd_electron(smi: str, fig: dict) -> dict:
    """One dot beside the radical carbon, in the open side of its angle."""
    m = u0.mol(smi)
    c = next(a for a in m.GetAtoms() if a.GetNumRadicalElectrons())
    at = _where(smi)
    x, y = at[c.GetIdx()]
    nx = sum(at[n.GetIdx()][0] - x for n in c.GetNeighbors())
    ny = sum(at[n.GetIdx()][1] - y for n in c.GetNeighbors())
    far = (nx * nx + ny * ny) ** 0.5
    return {**fig, "labels": [*fig["labels"], {"x": round(x - 8 * nx / far, 1), "y": round(y - 8 * ny / far + 4.5, 1), "t": "•", "size": 13}]}


# ---------------------------------------------------------------------------
# Two molecules on one card
# ---------------------------------------------------------------------------

GAP = 26.0  # room for the plus between the two molecules


def _span(fig: dict) -> tuple[float, float, float, float]:
    """The box the ink fills. A group such as NH2 is written away from its bond (H2N on the left), as the app draws it."""
    xs, ys = [], []
    for b in fig["bonds"]:
        xs += [b["x1"], b["x2"]]
        ys += [b["y1"], b["y2"]]
    ends = [(b[f"x{k}"], b[f"y{k}"], b[f"x{3 - k}"]) for b in fig["bonds"] for k in (1, 2)]
    for lab in fig.get("labels", []):
        text = lab["t"]
        wide = sum(5.0 if c.isdigit() else 9.0 for c in text.replace("_", ""))
        anchor = lab.get("anchor", "")
        lo = {"start": 0.0, "end": -wide}.get(anchor, -4.5 if len(text) > 1 else -wide / 2)
        if not anchor and len(text) > 1 and ends:
            near = min(ends, key=lambda e: math.hypot(e[0] - lab["x"], e[1] - lab["y"] + 5))
            if near[2] > near[0] + 3:
                lo = 4.5 - wide
        xs += [lab["x"] + lo, lab["x"] + lo + wide]
        ys += [lab["y"] - 11, lab["y"] + 1]
    return min(xs), min(ys), max(xs), max(ys)


def _moved(fig: dict, scale: float, dx: float, dy: float) -> dict:
    """The same drawing, scaled about the origin then shifted. Letters keep their size; their middle is what moves."""
    out = {"bonds": [], "labels": []}
    for b in fig["bonds"]:
        out["bonds"].append({**b, **{k: round(b[k] * scale + (dx if k[0] == "x" else dy), 1) for k in ("x1", "y1", "x2", "y2")}})
    for lab in fig.get("labels", []):
        nudge = {"start": -4.5, "end": 4.5}.get(lab.get("anchor", ""), 0.0)  # an anchored label starts 4.5 before its atom
        out["labels"].append({**lab, "x": round((lab["x"] - nudge) * scale + dx + nudge, 1), "y": round((lab["y"] - 5) * scale + dy + 5, 1)})
    return out


def together(a: dict, b: dict) -> dict:
    """Two named drawings side by side with a plus between, both at one scale, inside the 120 by 84 box."""
    fa, fb = a["figure"], b["figure"]
    (ax1, ay1, ax2, ay2), (bx1, by1, bx2, by2) = _span(fa), _span(fb)
    scale = min(1.0, (W - 6 - GAP) / ((ax2 - ax1) + (bx2 - bx1)), (H - 14) / max(ay2 - ay1, by2 - by1))
    wide = scale * ((ax2 - ax1) + (bx2 - bx1)) + GAP
    left = (W - wide) / 2
    mid = H / 2
    one = _moved(fa, scale, left - ax1 * scale, mid - (ay1 + ay2) / 2 * scale)
    plus_x = left + (ax2 - ax1) * scale + GAP / 2
    two = _moved(fb, scale, plus_x + GAP / 2 - bx1 * scale, mid - (by1 + by2) / 2 * scale)
    fig = {"bonds": one["bonds"] + two["bonds"],
           "labels": one["labels"] + two["labels"] + [{"x": round(plus_x, 1), "y": round(mid + 5, 1), "t": "+", "size": 13}]}
    before = len(u0.FAILURES)
    u0.check_bounds(fig, f"{a['name']} + {b['name']}")
    if len(u0.FAILURES) != before:
        raise ValueError(f"option card: {u0.FAILURES[before:]}")
    return {"figure": fig, "name": f"{a['name']} + {b['name']}"}


# ---------------------------------------------------------------------------
# A ring numbered C1 to C6, for a question answered by tapping carbons
# ---------------------------------------------------------------------------

def ring_from(smi: str, first: int) -> list[int]:
    """The six ring atoms in order, starting at atom `first`: C1, C2, C3 and on round."""
    m = u0.mol(smi)
    ring = next(r for r in m.GetRingInfo().AtomRings() if first in r)
    k = ring.index(first)
    return list(ring[k:] + ring[:k])


def _with_numbers(fig: dict, spots: list[tuple[float, float]]) -> dict:
    """
    The drawing with 1, 2, 3 ... written beside the ring corners at `spots`.
    Each number goes straight out from the ring, to one side of a group or a
    charge that is already there, or inside the ring when both sides are taken.
    """
    cx, cy = sum(x for x, _ in spots) / len(spots), sum(y for _, y in spots) / len(spots)
    labels = list(fig.get("labels", []))

    def room(x: float, y: float) -> float:
        near = [math.hypot(lab["x"] - x, lab["y"] - 4.5 - y) - 2 for lab in labels]
        for b in fig["bonds"]:
            dx, dy = b["x2"] - b["x1"], b["y2"] - b["y1"]
            t = max(0.0, min(1.0, ((x - b["x1"]) * dx + (y - b["y1"]) * dy) / (dx * dx + dy * dy)))
            near.append(math.hypot(b["x1"] + t * dx - x, b["y1"] + t * dy - y))
        return min(near)

    ends = [(b[f"x{k}"], b[f"y{k}"]) for b in fig["bonds"] for k in (1, 2)]

    def own(px: float, py: float, x: float, y: float) -> bool:
        """The app puts the tap marker on the bond end nearest the number, so that has to be this corner.
        It measures from the foot of the number, 4 below its middle."""
        near = min(ends, key=lambda e: math.hypot(e[0] - px, e[1] - py - 4))
        return math.hypot(near[0] - x, near[1] - y) < 1

    for n, (x, y) in enumerate(spots, start=1):
        out = math.atan2(y - cy, x - cx)
        tries = [(x + 9 * math.cos(out + math.radians(d)), y + 9 * math.sin(out + math.radians(d))) for d in (0, 50, -50, 65, -65, 180)]
        clear = [p for p in tries if room(*p) >= 6.5 and own(*p, x, y)]
        if not clear:
            raise ValueError(f"option card: no room for the number {n}")
        px, py = clear[0]
        labels.append({"x": round(px, 1), "y": round(py + 4, 1), "t": str(n), "size": 10})
    return {**fig, "labels": labels}


def numbered(fig: dict, spots: list[tuple[float, float]]) -> dict:
    """The ring with its corners numbered, moved to the middle of the box and shrunk only as far as the numbers need."""
    for scale in (1.0, 0.95, 0.9, 0.85, 0.8, 0.75):
        x1, y1, x2, y2 = _span(_with_numbers(fig, spots))
        dx, dy = W / 2 - (x1 + x2) / 2 * scale, H / 2 - (y1 + y2) / 2 * scale
        out = _with_numbers(_moved(fig, scale, dx, dy), [(x * scale + dx, y * scale + dy) for x, y in spots])
        before = len(u0.FAILURES)
        u0.check_bounds(out, "numbered ring")
        if len(u0.FAILURES) == before:
            return out
        del u0.FAILURES[before:]
    raise ValueError("option card: the numbered ring does not fit its box")


def carbons_at(relations: set[str]) -> list[int]:
    """Ring positions in numbers, counted from C1: ortho is C2 and C6, meta C3 and C5, para C4."""
    where = {"ipso": (1,), "ortho": (2, 6), "meta": (3, 5), "para": (4,)}
    return sorted(n for r in relations for n in where[r])


def carbon_answer(options: list[tuple[str, str, str]], carbons: list[int]) -> str | None:
    """The one option whose words name exactly the derived carbons: "C2, C4 and C6" is [2, 4, 6]."""
    hits = [o for o, text, _ in options if [int(n) for n in re.findall(r"\bC(\d+)\b", text)] == sorted(carbons)]
    return hits[0] if len(hits) == 1 else None
