"""
Fischer and Haworth projections for Unit 13 (5 Dec 2026, orgo2-dec04, piece
units-10-13; owner default Q10: draw both, as McMurry does). Imported by
scripts/u13_pools.py through u13_dec04.py. Nothing here runs on its own.

HOW A DRAWING IS DERIVED, NEVER TYPED. Each projection is a 3-D model first.

Fischer. The chain is laid on an arc that bulges toward the viewer (+z), so at
every stereocenter both chain neighbors sit behind it and the two side
groups sit in front, to the left and right: the Fischer convention (side bonds
toward you, up and down bonds away). Every left/right choice of the side
groups is tried; RDKit reads the stereocenters back from 3-D
(AssignStereochemistryFrom3D), and the one choice whose isomeric SMILES is the
sugar's own is drawn. Exactly one choice may match, or the build stops.

Haworth. The ring is laid flat in a horizontal plane, ring O at the back
right (back for a five-membered ring), the anomeric carbon to its right, and
every ring carbon carries one group straight up and one straight down. Every
up/down choice is tried the same way, and the one RDKit reads back as the
sugar is drawn. The 2-D picture is that 3-D model seen from the front and a
little above, so the front edge is lower on the page; the front bonds are
drawn bold.

Labels are condensed from the atoms they stand for (OH, H, CH_2OH, CHO,
CO_2H, OCH_3); an atom group with no rule here stops the build.
"""
from __future__ import annotations

import itertools
import math

from rdkit import Chem
from rdkit.Geometry import Point3D

W, H_FIG = 120, 84


class ProjectionError(ValueError):
    pass


# Carbon numbers (owner, 13 Dec 2026): a small number beside each chain or ring carbon, so a student can find
# "C5" on the drawing. u13_pools.py supplies the numbers (rule N) and checks that none touches a bond or a label.
NUMBER_SIZE = 6
NUMBER_TONE = "number"  # the label kind StructureFigure.tsx draws in the sky-blue number ink

# ONE GAP FOR EVERY LABEL (owner, 13 Dec 2026): the same air between a bond's ink and the letter it points at as
# u13_pools.py leaves in a skeletal drawing. A line's round cap reaches LINE_HALF past its end, so a label sits
# REACH beyond the end of its bond. A letter is about 0.74 em wide and 0.73 em tall.
LABEL_GAP = 2.0
LINE_HALF = 1.3
REACH = LINE_HALF + LABEL_GAP
LETTER_W = 0.74
LETTER_H = 0.73


def _text_width(text: str, size: float) -> float:
    """About how wide a label prints: 0.74 em a letter, a subscript or superscript 0.68 of that."""
    n = 0.0
    k = 0
    while k < len(text):
        if text[k] in "_^":
            n += 0.68
            k += 2
        else:
            n += 1.0
            k += 1
    return 0.74 * size * n


def _number(n: int, x: float, y: float, anchor: str) -> dict:
    """One carbon number as a figure label, its baseline at y."""
    lab = {"x": round(x, 1), "y": round(y, 1), "t": str(n), "size": NUMBER_SIZE, "tone": NUMBER_TONE}
    if anchor != "middle":
        lab["anchor"] = anchor
    return lab


def _number_by_c(n: int, lab: dict, above: bool) -> dict:
    """A carbon number over or under the first letter of a group label whose first letter is that carbon."""
    width = _text_width(lab["t"], lab["size"])
    left = lab["x"] if lab.get("anchor") == "start" else lab["x"] - width if lab.get("anchor") == "end" else lab["x"] - width / 2
    cx = left + 0.37 * lab["size"]
    y = lab["y"] - 0.74 * lab["size"] - 1.3 if above else lab["y"] + 0.25 * lab["size"] + 1.3 + 0.72 * NUMBER_SIZE
    return _number(n, cx, y, "middle")


def _number_right_of(n: int, lab: dict) -> dict:
    """A carbon number just right of a group label: the last resort when every spot by its C is taken."""
    width = _text_width(lab["t"], lab["size"])
    left = lab["x"] if lab.get("anchor") == "start" else lab["x"] - width if lab.get("anchor") == "end" else lab["x"] - width / 2
    return _number(n, left + width + 1.6, lab["y"], "start")


def _number_left_of(n: int, lab: dict) -> dict:
    """A carbon number just left of a group label whose first letter is that carbon (CHO, CH_2OH, CO_2H)."""
    width = _text_width(lab["t"], lab["size"])
    left = lab["x"] if lab.get("anchor") == "start" else lab["x"] - width if lab.get("anchor") == "end" else lab["x"] - width / 2
    return _number(n, left - 1.6, lab["y"], "end")


def _canon(smi: str) -> str:
    return Chem.MolToSmiles(Chem.MolFromSmiles(smi))


def _stereo_atoms(m: Chem.Mol) -> list[int]:
    return [i for i, _ in Chem.FindMolChiralCenters(m, includeUnassigned=True, useLegacyImplementation=False)]


def group_label(m: Chem.Mol, root: int, came_from: int) -> str:
    """A condensed label for the branch of `m` (explicit H) hanging off `came_from` at `root`."""
    a = m.GetAtomWithIdx(root)
    sym = a.GetSymbol()
    nbrs = [n for n in a.GetNeighbors() if n.GetIdx() != came_from]
    hs = sum(1 for n in nbrs if n.GetSymbol() == "H")
    heavy = [n for n in nbrs if n.GetSymbol() != "H"]
    if sym == "H":
        return "H"
    if sym == "O":
        if hs == 1 and not heavy:
            return "OH"
        if not hs and len(heavy) == 1 and heavy[0].GetSymbol() == "C" and heavy[0].GetDegree() == 4 \
                and sum(1 for x in heavy[0].GetNeighbors() if x.GetSymbol() == "H") == 3:
            return "OCH_3"
        if a.GetFormalCharge() == -1 and not hs and not heavy:
            return "O^-"
    if sym == "C":
        os_ = [n for n in heavy if n.GetSymbol() == "O"]
        others = [n for n in heavy if n.GetSymbol() != "O"]
        if others:
            raise ProjectionError(f"no label rule for a carbon branch with {[o.GetSymbol() for o in others]}")
        dbl = [n for n in os_ if m.GetBondBetweenAtoms(root, n.GetIdx()).GetBondType() == Chem.BondType.DOUBLE]
        single = [n for n in os_ if n not in dbl]
        if hs == 2 and len(single) == 1 and not dbl and group_label(m, single[0].GetIdx(), root) == "OH":
            return "CH_2OH"
        if hs == 1 and len(dbl) == 1 and not single:
            return "CHO"
        if hs == 0 and len(dbl) == 1 and len(single) == 1 and group_label(m, single[0].GetIdx(), root) == "OH":
            return "CO_2H"
        if hs == 3 and not os_:
            return "CH_3"
    raise ProjectionError(f"no label rule for the {sym} branch at atom {root}")


def _place_rest(m: Chem.Mol, pos: dict[int, tuple[float, float, float]]) -> None:
    """Atoms the model does not care about (H on O, O of CHO...) go near their placed neighbor, each at its own spot."""
    k = 0
    changed = True
    while changed:
        changed = False
        for a in m.GetAtoms():
            i = a.GetIdx()
            if i in pos:
                continue
            placed = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() in pos]
            if placed:
                x, y, z = pos[placed[0]]
                k += 1
                pos[i] = (x + 0.3 * math.cos(k), y + 0.3 * math.sin(k), z + 0.25 + 0.01 * k)
                changed = True
    if len(pos) != m.GetNumAtoms():
        raise ProjectionError("an atom could not be placed")


def _reads_back(m: Chem.Mol, pos: dict[int, tuple[float, float, float]], want: str) -> bool:
    mm = Chem.Mol(m)
    mm.RemoveAllConformers()
    conf = Chem.Conformer(mm.GetNumAtoms())
    for i, (x, y, z) in pos.items():
        conf.SetAtomPosition(i, Point3D(x, y, z))
    mm.AddConformer(conf, assignId=True)
    for a in mm.GetAtoms():
        a.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
    Chem.AssignStereochemistryFrom3D(mm)
    return _canon(Chem.MolToSmiles(Chem.RemoveHs(mm))) == want


# ---------------------------------------------------------------------------
# Fischer
# ---------------------------------------------------------------------------

def fischer_model(smi: str, chain: list[int]) -> dict:
    """The derived Fischer layout: for each chain carbon its top-to-bottom row, and for each stereocenter which
    group is on the right. `chain` is the open chain's carbons, C1 first (scripts/u13_pools.py rule N)."""
    want = _canon(smi)
    m = Chem.AddHs(Chem.MolFromSmiles(smi))
    n = len(chain)
    centers = [c for c in chain if c in _stereo_atoms(m)]
    in_chain = set(chain)
    side_groups: dict[int, tuple[int, int]] = {}
    for c in centers:
        subs = [x.GetIdx() for x in m.GetAtomWithIdx(c).GetNeighbors() if x.GetIdx() not in in_chain]
        if len(subs) != 2:
            raise ProjectionError(f"chain stereocenter {c} has {len(subs)} side groups")
        side_groups[c] = (subs[0], subs[1])
    R = 6.0
    step = 0.32
    theta = {c: (n - 1) / 2 * step - k * step for k, c in enumerate(chain)}  # top carbon has the largest angle
    hits = []
    for combo in itertools.product((1, -1), repeat=len(centers)):
        pos: dict[int, tuple[float, float, float]] = {}
        for c in chain:
            t = theta[c]
            pos[c] = (0.0, R * math.sin(t), R * math.cos(t))
        for c, sgn in zip(centers, combo):
            t = theta[c]
            nx, ny, nz = 0.0, math.sin(t), math.cos(t)  # outward normal, toward the viewer
            x0, y0, z0 = pos[c]
            a, b = side_groups[c]
            pos[a] = (x0 + sgn * 1.0, y0 + 0.7 * ny, z0 + 0.7 * nz)
            pos[b] = (x0 - sgn * 1.0, y0 + 0.7 * ny, z0 + 0.7 * nz)
        # every other non-chain neighbor of a chain carbon (ends, C=O) points outward, in front
        for c in chain:
            for x in m.GetAtomWithIdx(c).GetNeighbors():
                i = x.GetIdx()
                if i in in_chain or i in pos:
                    continue
                t = theta[c]
                k = sum(1 for y in m.GetAtomWithIdx(c).GetNeighbors() if y.GetIdx() in pos and y.GetIdx() not in in_chain)
                pos[i] = (0.4 * (k + 1) * (1 if k % 2 == 0 else -1), pos[c][1] + 0.9 * math.sin(t), pos[c][2] + 0.9 * math.cos(t))
        _place_rest(m, pos)
        if _reads_back(m, pos, want):
            hits.append(combo)
    if len(hits) != 1:
        raise ProjectionError(f"{smi}: {len(hits)} Fischer layouts read back as the sugar, not exactly one")
    right = {c: side_groups[c][0] if s == 1 else side_groups[c][1] for c, s in zip(centers, hits[0])}
    left = {c: side_groups[c][1] if s == 1 else side_groups[c][0] for c, s in zip(centers, hits[0])}
    return {"mol": m, "chain": chain, "right": right, "left": left}


def fischer_sides(smi: str, chain: list[int]) -> dict[int, str]:
    """Chain position (C1 = 1) -> the label on the right at each stereocenter ("OH" or "H"...)."""
    fm = fischer_model(smi, chain)
    m = fm["mol"]
    return {k + 1: group_label(m, fm["right"][c], c) for k, c in enumerate(chain) if c in fm["right"]}


def fischer_figure(smi: str, chain: list[int], numbers: bool = False,
                   atoms: dict[int, tuple[float, float]] | None = None) -> dict:
    """The Fischer projection as a Figure: one vertical line, a cross at each stereocenter, labels at the ends.
    `numbers` adds each carbon's number: `chain` is C1 first, so the number is the carbon's place in it.
    `atoms`, when given, is filled with where each chain carbon is drawn (atom index -> x, y), for a
    tap-the-atom question (u13_pools.py tap_visual): an inner carbon is where its row crosses the chain line,
    an end carbon is the C written first in its end label."""
    fm = fischer_model(smi, chain)
    m, right, left = fm["mol"], fm["right"], fm["left"]
    n = len(chain)
    rows = n - 2  # the two chain ends are labels, every inner carbon is a row
    size = 9.5 if rows <= 4 else 8.5
    gap = min(13.0, (H_FIG - 24) / max(1, rows + 1))
    x0 = W / 2
    # 13 Dec 2026: the end labels sit a little further from the line now, so the chain starts a touch higher
    top_y = (H_FIG - gap * (rows + 1)) / 2 - 0.2
    bonds: list[dict] = []
    labels: list[dict] = []
    top_label = group_label(m, chain[0], chain[1])
    bottom_label = group_label(m, chain[-1], chain[-2])
    # Each end label starts half a letter left of the chain line, so its first letter, the carbon, sits on the line.
    end_x = round(x0 - LETTER_W * size / 2, 1)
    labels.append({"x": end_x, "y": round(top_y - REACH, 1), "t": top_label, "size": size, "anchor": "start"})
    y_end = top_y + gap * (rows + 1)
    bonds.append({"x1": x0, "y1": round(top_y, 1), "x2": x0, "y2": round(y_end, 1)})
    labels.append({"x": end_x, "y": round(y_end + REACH + LETTER_H * size, 1), "t": bottom_label, "size": size, "anchor": "start"})
    if atoms is not None:
        # each end label's first letter is its carbon, set on the chain line, half a letter's height above its baseline
        atoms[chain[0]] = (x0, top_y - REACH - LETTER_H * size / 2)
        atoms[chain[-1]] = (x0, y_end + REACH + LETTER_H * size / 2)
    numbered: list[dict] = []
    if numbers:
        # the two end carbons are written inside their labels, so their numbers sit just left of the label
        numbered.append(_number_left_of(1, labels[0]))
        numbered.append(_number_left_of(n, labels[1]))
    arm = 13.0
    for k, c in enumerate(chain[1:-1], start=1):
        y = round(top_y + gap * k, 1)
        if atoms is not None:
            atoms[c] = (x0, y)
        if c in right:
            bonds.append({"x1": round(x0 - arm, 1), "y1": y, "x2": round(x0 + arm, 1), "y2": y})
            labels.append({"x": round(x0 + arm + REACH, 1), "y": round(y + size * 0.35, 1), "t": group_label(m, right[c], c), "size": size, "anchor": "start"})
            labels.append({"x": round(x0 - arm - REACH, 1), "y": round(y + size * 0.35, 1), "t": group_label(m, left[c], c), "size": size, "anchor": "end"})
            if numbers:
                # in the free corner above the right arm, beside the chain line; a touch smaller than the other
                # numbers, so it also clears a ketone's double bond on the row above
                numbered.append({**_number(k + 1, x0 + 3.4, y - 2.4, "start"), "size": 5.5})
            continue
        # an inner carbon that is not a stereocenter: a ketone C=O, drawn to the right
        o = [x for x in m.GetAtomWithIdx(c).GetNeighbors()
             if x.GetSymbol() == "O" and m.GetBondBetweenAtoms(c, x.GetIdx()).GetBondType() == Chem.BondType.DOUBLE]
        if len(o) != 1:
            raise ProjectionError(f"inner chain carbon {c} is neither a stereocenter nor a C=O")
        bonds.append({"x1": x0, "y1": y, "x2": round(x0 + arm, 1), "y2": y, "order": 2})
        labels.append({"x": round(x0 + arm + REACH, 1), "y": round(y + size * 0.35, 1), "t": "O", "size": size, "anchor": "start"})
        if numbers:
            # a ketone carbon has nothing on its left, so its number goes there, level with the carbon
            numbered.append(_number(k + 1, x0 - 3.4, y + 2.2, "end"))
    return {"bonds": bonds, "labels": labels + numbered}


# ---------------------------------------------------------------------------
# Haworth
# ---------------------------------------------------------------------------

def _ring_order(m: Chem.Mol) -> list[int]:
    """The sugar ring from its O: [O, anomeric C, ..., the C bonded back to O]."""
    rings = [r for r in m.GetRingInfo().AtomRings() if any(m.GetAtomWithIdx(i).GetSymbol() == "O" for i in r)]
    if len(rings) != 1:
        raise ProjectionError("not one O-containing ring")
    ring = set(rings[0])
    o = [i for i in ring if m.GetAtomWithIdx(i).GetSymbol() == "O"][0]
    ends = [x.GetIdx() for x in m.GetAtomWithIdx(o).GetNeighbors() if x.GetIdx() in ring]

    def exo_o(c: int) -> int:
        return sum(1 for x in m.GetAtomWithIdx(c).GetNeighbors() if x.GetSymbol() == "O" and x.GetIdx() not in ring)
    anom = [c for c in ends if exo_o(c) >= 1]
    if len(anom) != 1:
        raise ProjectionError("cannot tell the anomeric carbon")
    order = [o, anom[0]]
    while len(order) < len(ring):
        nxt = [x.GetIdx() for x in m.GetAtomWithIdx(order[-1]).GetNeighbors() if x.GetIdx() in ring and x.GetIdx() not in order]
        order.append(nxt[0])
    return order


def haworth_model(smi: str) -> dict:
    want = _canon(smi)
    m = Chem.AddHs(Chem.MolFromSmiles(smi))
    order = _ring_order(m)
    ring = set(order)
    n = len(order)
    start = -60.0 if n == 6 else -90.0
    ang = {a: math.radians(start + k * 360.0 / n) for k, a in enumerate(order)}
    rad = 2.0
    base = {a: (rad * math.cos(ang[a]), 0.0, rad * math.sin(ang[a])) for a in order}  # +z is the front
    subs: dict[int, tuple[int, int]] = {}
    for c in order[1:]:
        s = [x.GetIdx() for x in m.GetAtomWithIdx(c).GetNeighbors() if x.GetIdx() not in ring]
        if len(s) != 2:
            raise ProjectionError(f"ring carbon {c} has {len(s)} groups off the ring")
        subs[c] = (s[0], s[1])
    carbons = order[1:]
    hits = []
    for combo in itertools.product((1, -1), repeat=len(carbons)):
        pos = dict(base)
        for c, sgn in zip(carbons, combo):
            x, y, z = base[c]
            ox, oz = 0.25 * math.cos(ang[c]), 0.25 * math.sin(ang[c])
            a, b = subs[c]
            pos[a] = (x + ox, y + sgn * 1.0, z + oz)
            pos[b] = (x + ox, y - sgn * 1.0, z + oz)
        _place_rest(m, pos)
        if _reads_back(m, pos, want):
            hits.append(combo)
    if len(hits) != 1:
        raise ProjectionError(f"{smi}: {len(hits)} Haworth layouts read back as the sugar, not exactly one")
    up = {c: subs[c][0] if s == 1 else subs[c][1] for c, s in zip(carbons, hits[0])}
    down = {c: subs[c][1] if s == 1 else subs[c][0] for c, s in zip(carbons, hits[0])}
    return {"mol": m, "order": order, "angle": ang, "up": up, "down": down}


def haworth_faces(smi: str) -> list[tuple[str, str]]:
    """Ring carbons from the anomeric one round: (label up, label down)."""
    hm = haworth_model(smi)
    m = hm["mol"]
    return [(group_label(m, hm["up"][c], c), group_label(m, hm["down"][c], c)) for c in hm["order"][1:]]


def _label_box(lab: dict) -> tuple[float, float, float, float]:
    """The rough box a label's letters fill: (left, top, right, bottom), at about 0.6 em per visible character."""
    size = lab.get("size", 15)
    width = 0.6 * size * len(lab["t"].replace("_", "").replace("^", ""))
    left = lab["x"] if lab.get("anchor") == "start" else lab["x"] - width if lab.get("anchor") == "end" else lab["x"] - width / 2
    return (left, lab["y"] - size * 0.75, left + width, lab["y"])


def _boxes_touch(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> bool:
    """Do two label boxes overlap, or sit closer than one unit side by side."""
    return a[0] < b[2] + 1.0 and b[0] < a[2] + 1.0 and a[1] < b[3] and b[1] < a[3]


def _no_label_overlap(labels: list[dict], what: str) -> None:
    """Stops the build when two labels of one projection would print on top of, or run into, each other."""
    boxes = [_label_box(lab) for lab in labels]
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            if _boxes_touch(boxes[i], boxes[j]):
                raise ProjectionError(f"{what}: labels {labels[i]['t']} and {labels[j]['t']} overlap")


def haworth_figure(smi: str, show_h: bool = True, numbers: dict[int, int] | None = None, clearance=None,
                   atoms: dict[int, tuple[float, float]] | None = None) -> dict:
    """The Haworth projection as a Figure. Front ring bonds are bold; every ring carbon has one group up, one down.
    `numbers` maps an atom index of the SMILES to its carbon number (u13_pools.py carbon_numbers); each numbered
    carbon then carries its number on the outer side of the ring, clear of its two stems. `clearance(figure,
    label)` is u13_pools.py's measure of the air round a number; given, it also keeps a label carbon's number
    off the bonds. `atoms`, when given, is filled with where each drawn atom sits (atom index -> x, y), for a
    tap-the-atom question (u13_pools.py tap_visual): a ring atom is its corner of the ring, and the first atom
    of a group (the O of OH, the C of CH_2OH) is the first letter of that group's label."""
    hm = haworth_model(smi)
    m, order, ang, up, down = hm["mol"], hm["order"], hm["angle"], hm["up"], hm["down"]
    n = len(order)
    # 10 Dec 2026: the ring was too flat (rz 11) for stems of 11, so a front carbon's up group and a back carbon's
    # down group met in the middle of the ring (critic shots, units-10-13). The ring now drops 19 on the page and a
    # stem pointing into the ring is short, as McMurry draws it.
    rx, rz = 30.0, 19.0  # half-width, and how far the front edge drops on the page
    cx, cy = W / 2, H_FIG / 2 + 2
    pt = {a: (cx + rx * math.cos(ang[a]), cy + rz * math.sin(ang[a])) for a in order}
    # 13 Dec 2026: the labels moved out to the one gap, so the stems are a little shorter to keep the drawing in its box
    # and the two labels inside the ring apart.
    stem, inner = 9.0, 5.5
    size = 8.0
    if atoms is not None:
        atoms.update(pt)
    bonds: list[dict] = []
    labels: list[dict] = []
    for k in range(n):
        a, b = order[k], order[(k + 1) % n]
        (x1, y1), (x2, y2) = pt[a], pt[b]
        front = math.sin(ang[a]) > 0.05 and math.sin(ang[b]) > 0.05
        if m.GetAtomWithIdx(a).GetSymbol() == "O" or m.GetAtomWithIdx(b).GetSymbol() == "O":
            # stop REACH short of the O label's edge (the letter is treated as an ellipse round the ring O's spot)
            length = math.hypot(x2 - x1, y2 - y1)
            ux, uy = (x2 - x1) / length, (y2 - y1) / length
            cut = 1.0 / math.sqrt((ux / (LETTER_W * size / 2)) ** 2 + (uy / (LETTER_H * size / 2)) ** 2) + REACH
            if a == order[0]:
                x1, y1 = x1 + ux * cut, y1 + uy * cut
            else:
                x2, y2 = x2 - ux * cut, y2 - uy * cut
        bond = {"x1": round(x1, 1), "y1": round(y1, 1), "x2": round(x2, 1), "y2": round(y2, 1)}
        if front:
            bond["bold"] = True
        bonds.append(bond)
    ox, oy = pt[order[0]]
    labels.append({"x": round(ox, 1), "y": round(oy + size * 0.35, 1), "t": "O", "size": size})
    numbers = numbers or {}
    numbered: list[dict] = []
    pending: list[tuple[int, dict, bool]] = []
    for c in order[1:]:
        x, y = pt[c]
        if c in numbers:
            # outward from the ring, and on the side of the carbon away from its short inner stem:
            # below a front carbon, above a back one, level with a side one
            side = 1 if math.cos(ang[c]) > 0 else -1
            ny = y + 7.6 if math.sin(ang[c]) > 0.05 else y - 3.0 if math.sin(ang[c]) < -0.05 else y + 2.2
            numbered.append(_number(numbers[c], x + side * 3.4, ny, "start" if side > 0 else "end"))
        for grp, sgn in ((up[c], -1), (down[c], 1)):
            text = group_label(m, grp, c)
            if text == "H" and not show_h:
                continue
            into_ring = (sgn < 0 and math.sin(ang[c]) > 0.05) or (sgn > 0 and math.sin(ang[c]) < -0.05)
            y2 = y + sgn * (inner if into_ring else stem)
            bonds.append({"x1": round(x, 1), "y1": round(y, 1), "x2": round(x, 1), "y2": round(y2, 1)})
            # the label sits REACH beyond the stem's end: above an up stem, below a down stem
            ly = y2 - REACH if sgn < 0 else y2 + REACH + LETTER_H * size
            half = LETTER_W * size / 2  # half a letter: puts one letter of the label squarely on the stem
            # SPREAD THE LETTERS OUT (owner, 13 Dec 2026). A side carbon's labels run outward from its stem, and a
            # front carbon's label inside the ring runs toward the ring's middle, so the two never sit side by side
            # as one word (a furanose's "OH CH2OH" at the anomeric carbon was the case that showed it).
            # The first letter sits on the stem and the rest runs right; on the left side of the ring, and for a
            # label inside the ring right of its middle, the last letter sits on the stem and the rest runs left.
            anchor, lx = "start", x - half
            if math.cos(ang[c]) < -0.6 or (into_ring and 0.05 < math.cos(ang[c]) <= 0.6):
                anchor, lx = "end", x + half
            lab = {"x": round(lx, 1), "y": round(ly, 1), "t": text, "size": size}
            if anchor != "middle":
                lab["anchor"] = anchor
            labels.append(lab)
            if atoms is not None and text != "H":
                # the group's own atom is the label's first letter: on the stem when the label runs right from it,
                # at the label's far left when it runs left
                first_x = x if anchor == "start" else lx - _text_width(text, size) + half
                atoms[grp] = (first_x, ly - LETTER_H * size / 2)
            if grp in numbers:
                # a carbon written inside its label (the C of CH_2OH): the number sits over that C on an up
                # group and under it on a down group, the side its stem does not come from
                pending.append((numbers[grp], lab, sgn < 0))
    # Those label numbers are placed last, when every other label is known: the usual spot first, then just left
    # of the label, then the other side of it, taking the first that overlaps nothing.
    for n_c, lab, above in pending:
        tries = [_number_by_c(n_c, lab, above), _number_left_of(n_c, lab), _number_by_c(n_c, lab, not above),
                 _number_right_of(n_c, lab)]
        free = [t for t in tries if not any(_boxes_touch(_label_box(t), _label_box(o)) for o in labels + numbered)]
        if clearance is not None:
            free = [t for t in free if clearance({"bonds": bonds, "labels": labels + numbered + [t]}, t) >= 1.0]
        if free:  # a carbon with no clean spot goes unnumbered, and u13_pools.py then reports the question
            numbered.append(free[0])
    labels += numbered
    _no_label_overlap(labels, smi)
    return {"bonds": bonds, "labels": labels}
