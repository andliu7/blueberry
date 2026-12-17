"""
Unit 13, the ring-closing hint animation (owner, 14 Dec 2026: "if they need
more help there should be an animation with the formation of the ring").

scripts/u13_pools.py imports this file and calls build() from its own build().
Nothing here runs on its own. It writes nothing itself: u13_pools.py emits what
build() returns into src/game/content/u13/ringClosing.ts (the frames) and
src/game/content/u13/hintLadders.ts (the reworded questions).

WHAT IT MAKES, for one sugar and one OH (glucose C5, fructose C5):

1. THE STEPS, each a real RDKit molecule made by a graph edit on the one
   before, so the atoms keep their index from the first frame to the last:
     open      the open chain, with the H of the closing OH made explicit
     zwitter   the OH oxygen bonds to the carbonyl carbon and the carbonyl
               double bond becomes single: the ring O carries + and the old
               carbonyl O carries -
     hemi      that H leaves the ring O and lands on the O-: no charges
   Checked at every step: same molecular formula, same total charge, same
   heavy atoms. The last step must equal what u13_pools.close() derives (rule
   C), and its ring size must be the one close() counted.
   The two curved arrows are READ OFF the first edit (the bond that formed,
   the bond that lost an order, which atom gained which charge), not typed.

2. THE FRAMES, one list of keyframes with the same atoms in the same order:
     open     the drawing the question already shows (u13_pools.figure)
     curl     the chain bends until the closing O sits next to the carbonyl
              carbon; every bond keeps its open-chain length. The arrows are
              drawn HERE, on the curled chain, where the O is close enough to
              attack: on the open zigzag the arrow would cross the molecule
     settle   bond lengths and angles ease to the regular ring
     ring     the ring drawing u13_pools.figure makes for close()'s product
   The in-between frames are built from bond lengths and turning angles, so a
   bond is a rigid stick while the chain curls. One carbon's turn has to
   change sign (a zigzag bends both ways, a ring only one). Its OH cannot get
   to the other side in the plane without crossing a bond, so it swings over
   the top: drawn as the bond shortening to nothing and growing back on the
   other side, the way a rotation out of the page looks from above.

3. WEDGES. The open frame and the ring frame carry the wedges and hashes of
   their own drawings, and RDKit reads each one back as the right molecule.
   The frames in between carry none: a wedge is only true for one layout.

SOURCE. OpenStax Organic Chemistry 25.5 (CC BY-NC-SA) states the overall
reaction only: an intramolecular nucleophilic addition of the C5 OH to the C1
carbonyl of glucose, and of the C5 OH to the C2 carbonyl of fructose for the
five-membered ring. It gives no stepwise mechanism. The order of the steps
drawn here (attack, then one proton moving) is the owner's brief of 14 Dec
2026, not a quotation: see MECH_CONV, which every entry's provenance carries.
"""
from __future__ import annotations

import math
import re
import types

from rdkit import Chem
from rdkit.Chem.rdMolDescriptors import CalcMolFormula
from rdkit.Geometry import Point3D

g: types.ModuleType  # u13_pools, bound by bind()

SINGLE = Chem.BondType.SINGLE

BOND = 20.0          # the length every backbone bond is scaled to, in the player's drawing units
H_OUT = 9.6          # how far an H sits from its O: one letter's width at the label size the drawings use
GAP_CURLED = 1.5     # how far the closing O stops from the carbonyl carbon at the end of the curl, in bond lengths
CURL_FRAMES = 12     # keyframes from the open chain to the curled chain
SETTLE_FRAMES = 5    # keyframes from the curled chain to the regular ring
RING_TOL = 0.01      # the ring's bonds must agree to within this share of a bond length
NEAR = 5.0           # two atoms closer than this in any frame is a collision (the swing-over is the one exception)
UPRIGHT = 0.34       # the same threshold u13_pools.figure uses to put an H left or right of its O
CAPTION_CAP = 80

MECH_CONV = ("the ring forms by intramolecular nucleophilic addition of an OH to the carbonyl (OpenStax 25.5, which gives "
             "the overall reaction only); the steps drawn are that addition with no acid or base shown, and the proton is "
             "drawn moving in one hop, which in water the solvent carries")

NUMBER_WORD = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven"}


def bind(module: types.ModuleType) -> None:
    global g
    g = module


# ---------------------------------------------------------------------------
# Small geometry helpers. A point is (x, y) in screen units, y pointing down.
# ---------------------------------------------------------------------------

def _wrap(a: float) -> float:
    """An angle brought into (-pi, pi]."""
    while a > math.pi:
        a -= 2 * math.pi
    while a <= -math.pi:
        a += 2 * math.pi
    return a


def _ang(p: tuple[float, float], q: tuple[float, float]) -> float:
    """The direction from p to q."""
    return math.atan2(q[1] - p[1], q[0] - p[0])


def _unit(p: tuple[float, float], q: tuple[float, float]) -> tuple[float, float]:
    d = math.dist(p, q) or 1.0
    return ((q[0] - p[0]) / d, (q[1] - p[1]) / d)


def _arc(a: float, b: float, t: float) -> float:
    """From angle a to angle b the short way round, a share t of the way."""
    return a + _wrap(b - a) * t


def _fit(move: dict[int, tuple[float, float]], onto: dict[int, tuple[float, float]]) -> dict[int, tuple[float, float]]:
    """`move` turned and slid (never mirrored) to lie as close to `onto` as it can: the least-squares fit."""
    keys = sorted(move)
    mx = sum(move[k][0] for k in keys) / len(keys)
    my = sum(move[k][1] for k in keys) / len(keys)
    ox = sum(onto[k][0] for k in keys) / len(keys)
    oy = sum(onto[k][1] for k in keys) / len(keys)
    dot = cross = 0.0
    for k in keys:
        px, py = move[k][0] - mx, move[k][1] - my
        qx, qy = onto[k][0] - ox, onto[k][1] - oy
        dot += px * qx + py * qy
        cross += px * qy - py * qx
    th = math.atan2(cross, dot)
    c, s = math.cos(th), math.sin(th)
    return {k: (ox + (move[k][0] - mx) * c - (move[k][1] - my) * s, oy + (move[k][0] - mx) * s + (move[k][1] - my) * c) for k in keys}


# ---------------------------------------------------------------------------
# 1. The steps, as molecules
# ---------------------------------------------------------------------------

def _steps(s: str, k: int) -> dict:
    """The three molecules of one closure, atoms indexed as mol(s) with the closing OH's H added last."""
    m0 = g.mol(s)
    p = g.chain(s)
    co, o_co = g.carbonyl(s)
    ck = p[k - 1]
    ok = g.oh_on(m0, ck)
    n = m0.GetNumAtoms()
    open_m = Chem.AddHs(m0, onlyOnAtoms=(ok,))
    h = n
    if open_m.GetNumAtoms() != n + 1 or open_m.GetAtomWithIdx(h).GetSymbol() != "H":
        raise ValueError(f"{s}: the closing OH did not gain exactly one explicit H")

    # Edit 1: the OH oxygen bonds to the carbonyl carbon; the carbonyl double bond becomes single.
    rw = Chem.RWMol(open_m)
    rw.GetBondBetweenAtoms(co, o_co).SetBondType(SINGLE)
    rw.AddBond(ok, co, SINGLE)
    rw.GetAtomWithIdx(ok).SetFormalCharge(1)
    rw.GetAtomWithIdx(o_co).SetFormalCharge(-1)
    rw.GetAtomWithIdx(co).SetChiralTag(g.UNSPEC)
    zwit = rw.GetMol()
    Chem.SanitizeMol(zwit)

    # Edit 2: the H leaves the ring O and lands on the O-.
    rw = Chem.RWMol(zwit)
    rw.RemoveBond(ok, h)
    rw.AddBond(o_co, h, SINGLE)
    rw.GetAtomWithIdx(ok).SetFormalCharge(0)
    rw.GetAtomWithIdx(o_co).SetFormalCharge(0)
    hemi = rw.GetMol()
    Chem.SanitizeMol(hemi)
    return {"mols": [("open", open_m), ("zwitterion", zwit), ("hemiacetal", hemi)], "n": n, "h": h,
            "co": co, "o_co": o_co, "ck": ck, "ok": ok, "chain": p}


def _heavy_bonds(m: Chem.Mol, n: int) -> dict[tuple[int, int], int]:
    return {tuple(sorted((b.GetBeginAtomIdx(), b.GetEndAtomIdx()))): int(b.GetBondTypeAsDouble())
            for b in m.GetBonds() if b.GetBeginAtomIdx() < n and b.GetEndAtomIdx() < n}


def _state(name: str, m: Chem.Mol, n: int) -> dict:
    """One step as data: its bonds, charges and H counts over the heavy atoms, and what RDKit says it is."""
    return {
        "name": name,
        "smiles": g.canon(Chem.MolToSmiles(Chem.RemoveHs(m))),
        "formula": CalcMolFormula(m),
        "charge": sum(a.GetFormalCharge() for a in m.GetAtoms()),
        "bonds": [[a, b, order] for (a, b), order in sorted(_heavy_bonds(m, n).items())],
        "charges": [m.GetAtomWithIdx(i).GetFormalCharge() for i in range(n)],
        "hs": [m.GetAtomWithIdx(i).GetTotalNumHs(includeNeighbors=True) for i in range(n)],
        "pairs": [_lone_pairs(m.GetAtomWithIdx(i)) for i in range(n)],
    }


def _lone_pairs(atom: Chem.Atom) -> int:
    """How many lone pairs RDKit's bookkeeping leaves on an atom: its outer electrons, less its charge, less one
    electron for every bond it makes (H included), halved. O in C=O: (6 - 0 - 2) / 2 = 2. O-: 3. Oxonium: 1."""
    left = Chem.GetPeriodicTable().GetNOuterElecs(atom.GetAtomicNum()) - atom.GetFormalCharge() - atom.GetTotalValence()
    if left < 0 or left % 2:
        raise ValueError(f"atom {atom.GetIdx()} has {left} nonbonding electrons, not a whole number of pairs")
    return left // 2


def _arrows(a: Chem.Mol, b: Chem.Mol, n: int) -> list[dict]:
    """The curved arrows of the edit a -> b, read off what changed. A bond that formed starts at a lone pair on
    the end that became more positive; a bond that lost an order lands on the end that became more negative."""
    ba, bb = _heavy_bonds(a, n), _heavy_bonds(b, n)

    def dq(i: int) -> int:
        return b.GetAtomWithIdx(i).GetFormalCharge() - a.GetAtomWithIdx(i).GetFormalCharge()

    out = []
    for (i, j) in sorted(set(bb) - set(ba)):
        donors = [x for x in (i, j) if dq(x) == 1]
        if len(donors) != 1:
            raise ValueError("a new bond with no single lone-pair donor")
        out.append({"from": {"lonePair": donors[0]}, "to": j if donors[0] == i else i})
    for (i, j) in sorted(set(ba) & set(bb)):
        if bb[(i, j)] == ba[(i, j)] - 1:
            sinks = [x for x in (i, j) if dq(x) == -1]
            if len(sinks) != 1:
                raise ValueError("a bond lost an order with no single atom taking the pair")
            out.append({"from": {"bond": [i, j]}, "to": sinks[0]})
    return out


# ---------------------------------------------------------------------------
# 2. The frames
# ---------------------------------------------------------------------------

def _scaled(spots: dict[int, tuple[float, float]], pairs: list[tuple[int, int]]) -> dict[int, tuple[float, float]]:
    """A layout scaled so the mean length of `pairs` is BOND."""
    unit = sum(math.dist(spots[a], spots[b]) for a, b in pairs) / len(pairs)
    return {i: (x * BOND / unit, y * BOND / unit) for i, (x, y) in spots.items()}


class _Internal:
    """A layout written as lengths and angles along the ring path, so two layouts can be blended bond by bond.

    The ring path is carbonyl carbon ... closing carbon, closing O. Along it: one length per bond and one signed
    turn per inner atom. Hanging off it: every other heavy atom, as a length and an angle from its parent.
    """

    def __init__(self, xy: dict[int, tuple[float, float]], path: list[int], kids: dict[int, list[int]]):
        self.path, self.kids = path, kids
        self.seg = [math.dist(xy[path[i]], xy[path[i + 1]]) for i in range(len(path) - 1)]
        self.turn = [_wrap(_ang(xy[path[i]], xy[path[i + 1]]) - _ang(xy[path[i - 1]], xy[path[i]])) for i in range(1, len(path) - 1)]
        self.sub: dict[int, tuple[float, float]] = {}
        for i, a in enumerate(path):
            for c in kids.get(a, []):
                self.sub[c] = (math.dist(xy[a], xy[c]), _wrap(_ang(xy[a], xy[c]) - self._ref(xy, i)))
                self._deeper(xy, a, c)

    def _deeper(self, xy, parent: int, atom: int) -> None:
        for c in self.kids.get(atom, []):
            self.sub[c] = (math.dist(xy[atom], xy[c]), _wrap(_ang(xy[atom], xy[c]) - _ang(xy[parent], xy[atom])))
            self._deeper(xy, atom, c)

    def _ref(self, xy, i: int) -> float:
        """The direction a group on path atom i is measured from. At the first atom: straight on from the bond
        arriving from the second. At an inner atom: straight out of the bend, away from both path neighbors."""
        p = self.path
        if i == 0:
            return _ang(xy[p[1]], xy[p[0]])
        u1, u2 = _unit(xy[p[i]], xy[p[i - 1]]), _unit(xy[p[i]], xy[p[i + 1]])
        vx, vy = -(u1[0] + u2[0]), -(u1[1] + u2[1])
        if math.hypot(vx, vy) < 1e-6:  # dead straight: either side is as good, so take the left
            return _ang(xy[p[i - 1]], xy[p[i]]) + math.pi / 2
        return math.atan2(vy, vx)


def _blend(a: _Internal, b: _Internal, u: float, w: float) -> dict[int, tuple[float, float]]:
    """The layout a share u of the way from a to b in its ANGLES and a share w of the way in its LENGTHS.
    A group on a carbon whose turn changes sign shortens as the bend flattens and grows back on the other side
    (the swing over the top, see the header)."""
    path = a.path
    seg = [x + (y - x) * w for x, y in zip(a.seg, b.seg)]
    turn = [x + (y - x) * u for x, y in zip(a.turn, b.turn)]
    xy: dict[int, tuple[float, float]] = {path[0]: (0.0, 0.0)}
    heading = 0.0
    for i in range(len(path) - 1):
        if i > 0:
            heading += turn[i - 1]
        x, y = xy[path[i]]
        xy[path[i + 1]] = (x + seg[i] * math.cos(heading), y + seg[i] * math.sin(heading))

    def place(parent: int, atom: int, ref: float, shrink: float) -> None:
        la, ta = a.sub[atom]
        lb, tb = b.sub[atom]
        th = ref + _arc(ta, tb, u)
        ln = (la + (lb - la) * w) * shrink
        xy[atom] = (xy[parent][0] + ln * math.cos(th), xy[parent][1] + ln * math.sin(th))
        for c in a.kids.get(atom, []):
            place(atom, c, _ang(xy[parent], xy[atom]) if ln > 1e-6 else th, 1.0)

    for i, atom in enumerate(path):
        shrink = 1.0
        if 0 < i < len(path) - 1:
            ta, tb, tn = a.turn[i - 1], b.turn[i - 1], turn[i - 1]
            if ta * tb < 0:
                # 2 sin(turn / 2) is how far "straight out of the bend" reaches; it is 0 when the bend is flat.
                full = min(abs(math.sin(ta / 2)), abs(math.sin(tb / 2)))
                shrink = min(1.0, abs(math.sin(tn / 2)) / full)
        for c in a.kids.get(atom, []):
            place(atom, c, a._ref(xy, i), shrink)
    return xy


def _h_spot(xy: dict[int, tuple[float, float]], o: int, nbrs: list[int]) -> tuple[float, float]:
    """Where an O's H sits, as an offset from the O. On an end O it trails left or right of the letter, the rule
    u13_pools.figure uses for OH and HO. On an O with two neighbors it points straight out between them."""
    if len(nbrs) == 1:
        ux = _unit(xy[nbrs[0]], xy[o])[0]
        return (-H_OUT, 0.0) if ux < -UPRIGHT else (H_OUT, 0.0)
    u1, u2 = _unit(xy[o], xy[nbrs[0]]), _unit(xy[o], xy[nbrs[1]])
    vx, vy = -(u1[0] + u2[0]), -(u1[1] + u2[1])
    d = math.hypot(vx, vy) or 1.0
    return (H_OUT * vx / d, H_OUT * vy / d)


def _reads_as(m_heavy: Chem.Mol, xy: dict[int, tuple[float, float]], wedges: dict[tuple[int, int], str]) -> str:
    """The molecule RDKit reads from a flat drawing: these atoms at these spots with these wedges and hashes."""
    rw = Chem.RWMol(m_heavy)
    for a in rw.GetAtoms():
        a.SetChiralTag(g.UNSPEC)
    for (center, other), kind in wedges.items():
        # RDKit puts the narrow end of a wedge on the bond's begin atom, so the bond is rebuilt center first.
        rw.RemoveBond(center, other)
        rw.AddBond(center, other, SINGLE)
        rw.GetBondBetweenAtoms(center, other).SetBondDir(Chem.BondDir.BEGINWEDGE if kind == "wedge" else Chem.BondDir.BEGINDASH)
    conf = Chem.Conformer(rw.GetNumAtoms())
    for i in range(rw.GetNumAtoms()):
        conf.SetAtomPosition(i, Point3D(xy[i][0], -xy[i][1], 0.0))  # RDKit's y points up, the screen's down
    rw.AddConformer(conf, assignId=True)
    out = rw.GetMol()
    Chem.SanitizeMol(out)
    Chem.AssignChiralTypesFromBondDirs(out)
    Chem.AssignStereochemistry(out, cleanIt=True, force=True)
    return g.canon(Chem.MolToSmiles(out))


def ring_closing(key: str, open_smi: str, k: int, sugar_word: str) -> dict | None:
    """Everything the player needs for one closure, or None (with a note) when a check refuses it."""
    s = g.canon(open_smi)
    st = _steps(s, k)
    n, co, o_co, ck, ok = st["n"], st["co"], st["o_co"], st["ck"], st["ok"]
    (_, open_m), (_, zwit), (_, hemi) = st["mols"]
    states = [_state(name, m, n) for name, m in st["mols"]]
    where = f"ring closing {key}"

    # --- the chemistry checks -------------------------------------------------------------------------------
    ring_smi, ring_size = g.close(s, k)
    if len({x["formula"] for x in states}) != 1:
        g.fail(f"{where}: the steps do not keep one formula: {[x['formula'] for x in states]}")
    if any(x["charge"] != states[0]["charge"] for x in states):
        g.fail(f"{where}: the total charge changes between steps")
    if len({sum(x["hs"]) for x in states}) != 1:
        g.fail(f"{where}: the H count changes between steps")
    if states[0]["smiles"] != s:
        g.fail(f"{where}: the first step is not the open chain")
    if states[2]["smiles"] != ring_smi:
        g.fail(f"{where}: the last step {states[2]['smiles']} is not what close() derives, {ring_smi}")
    zq = states[1]["charges"]
    if [i for i, q in enumerate(zq) if q] != sorted((ok, o_co)) or zq[ok] != 1 or zq[o_co] != -1:
        g.fail(f"{where}: the middle step should carry + on the ring O and - on the old carbonyl O, and nothing else")
    # The lone pairs the film draws (owner, 15 Dec 2026: every pair on an atom that shows one). The closing O
    # spends one pair on the new bond and gets it back when its O-H bond leaves with the proton; the carbonyl O
    # gains the double bond's second pair, then spends one on the proton.
    lp = [(x["pairs"][ok], x["pairs"][o_co]) for x in states]
    if lp != [(2, 2), (1, 3), (2, 2)]:
        g.fail(f"{where}: the lone pairs on the closing O and the carbonyl O should go (2, 2), (1, 3), (2, 2): {lp}")
    if zwit.GetAtomWithIdx(ok).GetDegree() != 3 or zwit.GetAtomWithIdx(o_co).GetDegree() != 1:
        g.fail(f"{where}: the middle step's ring O should have three bonds and its O- one")
    arrows = _arrows(open_m, zwit, n)
    if arrows != [{"from": {"lonePair": ok}, "to": co}, {"from": {"bond": sorted((co, o_co))}, "to": o_co}]:
        g.fail(f"{where}: the first edit should read as two arrows, lone pair to carbonyl carbon and carbonyl bond to O: {arrows}")
    rings = [r for r in hemi.GetRingInfo().AtomRings() if co in r]
    if len(rings) != 1 or len(rings[0]) != ring_size:
        g.fail(f"{where}: the ring RDKit finds in the last step is not the {ring_size}-ring close() counted")
        return None
    numbers = g.carbon_numbers(s)
    ring_c = sorted((i for i in rings[0] if hemi.GetAtomWithIdx(i).GetSymbol() == "C"), key=lambda i: numbers[i])
    ring_o = [i for i in rings[0] if hemi.GetAtomWithIdx(i).GetSymbol() == "O"]
    if ring_o != [ok] or len(ring_c) != ring_size - 1 or ring_c[0] != co or ring_c[-1] != ck:
        g.fail(f"{where}: the ring should be the carbons from the carbonyl carbon to C{k}, then the closing O")
    c_num = numbers[co]

    # --- the two drawings the question screens already show -------------------------------------------------
    open_spots: dict[int, tuple[float, float]] = {}
    open_w: dict[tuple[int, int], str] = {}
    g.figure(s, atoms=open_spots, wedges=open_w)
    ring_spots_own: dict[int, tuple[float, float]] = {}
    ring_w_own: dict[tuple[int, int], str] = {}
    g.figure(ring_smi, atoms=ring_spots_own, wedges=ring_w_own)
    # The ring drawing's atoms are numbered as mol(ring_smi); find each one among this file's atoms.
    hemi_heavy = Chem.RemoveHs(hemi)
    hits = hemi_heavy.GetSubstructMatches(g.mol(ring_smi), useChirality=True, uniquify=False)
    if len(hits) != 1:
        g.fail(f"{where}: {len(hits)} ways to lay the ring drawing over the open chain's atoms, not 1")
        return None
    to_mine = dict(enumerate(hits[0]))
    if any(i >= n for i in open_spots) or len(open_spots) != n or len(ring_spots_own) != n:
        g.fail(f"{where}: a drawing does not place exactly the heavy atoms")
        return None
    ring_spots = {to_mine[i]: xy for i, xy in ring_spots_own.items()}
    ring_w = {(to_mine[a], to_mine[b]): kind for (a, b), kind in ring_w_own.items()}

    path = [i for i in st["chain"][c_num - 1:k]] + [ok]
    if path[0] != co or path[-2] != ck:
        g.fail(f"{where}: the ring path does not run from the carbonyl carbon to C{k}")
    path_bonds = list(zip(path, path[1:]))
    cc = [(a, b) for a, b in path_bonds if b != ok]
    open_xy = _scaled(open_spots, cc)
    ring_xy = _scaled(ring_spots, path_bonds + [(ok, co)])

    # every heavy atom off the path hangs from it, as a tree read off the open chain (which has no ring)
    on_path = set(path)
    kids: dict[int, list[int]] = {}
    seen = set(path)
    todo = list(path)
    while todo:
        a = todo.pop(0)
        for nb in open_m.GetAtomWithIdx(a).GetNeighbors():
            j = nb.GetIdx()
            if j < n and j not in seen:
                seen.add(j)
                kids.setdefault(a, []).append(j)
                todo.append(j)
    if seen != set(range(n)):
        g.fail(f"{where}: not every atom hangs off the ring path")

    a_int = _Internal(open_xy, path, kids)
    # A ring can be drawn turning either way: mirror the drawing and swap every wedge with a hash and it is the
    # same molecule. Take the way that makes fewer carbons change the side they bend to.
    mirror_xy = {i: (-x, y) for i, (x, y) in ring_xy.items()}
    b_plain, b_mirror = _Internal(ring_xy, path, kids), _Internal(mirror_xy, path, kids)

    def cost(b: _Internal) -> float:
        return sum(abs(x - y) for x, y in zip(a_int.turn, b.turn))

    mirrored = cost(b_mirror) < cost(b_plain)
    b_int = b_mirror if mirrored else b_plain
    if mirrored:
        ring_xy = mirror_xy
        ring_w = {key_: ("hash" if kind == "wedge" else "wedge") for key_, kind in ring_w.items()}
    flips = [path[i + 1] for i, (x, y) in enumerate(zip(a_int.turn, b_int.turn)) if x * y < 0]
    # The old carbonyl carbon is not a set stereocenter in close()'s ring (both anomers form), so when it carries
    # two groups the drawing may put either one on either spot. Take the way round that lets the two groups
    # travel without crossing each other. The frame is then no longer the ring drawing atom for atom, so that
    # one check is skipped below; RDKit still has to read the frame back as the ring.
    swapped = False
    pair_ = kids.get(co, [])
    if len(pair_) == 2 and hemi_heavy.GetAtomWithIdx(co).GetChiralTag() == g.UNSPEC:
        p0, p1 = pair_

        def sweep(x: int, y: int) -> float:
            return abs(_wrap(b_int.sub[x][1] - a_int.sub[p0][1])) + abs(_wrap(b_int.sub[y][1] - a_int.sub[p1][1]))

        if sweep(p1, p0) < sweep(p0, p1):
            b_int.sub[p0], b_int.sub[p1] = b_int.sub[p1], b_int.sub[p0]
            swapped = True

    def gap(u: float) -> float:
        xy = _blend(a_int, b_int, u, 0.0)
        return math.dist(xy[ok], xy[co])

    # The curl stops where the closing O is GAP_CURLED bonds from the carbonyl carbon (found by halving).
    if not gap(1.0) < GAP_CURLED * BOND < gap(0.0):
        g.fail(f"{where}: the closing O never comes within {GAP_CURLED} bonds of the carbonyl carbon")
        return None
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if gap(mid) > GAP_CURLED * BOND else (lo, mid)
    u_curled = hi

    samples = [("open" if j == 0 else "curled" if j == CURL_FRAMES else "curl", u_curled * j / CURL_FRAMES, 0.0) for j in range(CURL_FRAMES + 1)]
    samples += [("ring" if j == SETTLE_FRAMES else "settle", u_curled + (1 - u_curled) * j / SETTLE_FRAMES, j / SETTLE_FRAMES)
                for j in range(1, SETTLE_FRAMES + 1)]
    frames: list[dict[int, tuple[float, float]]] = []
    for tag, u, w in samples:
        xy = _blend(a_int, b_int, u, w)
        # each frame is laid over the one before, so the molecule as a whole never spins or drifts
        frames.append(_fit(xy, open_xy if not frames else frames[-1]))
    if max(math.dist(frames[0][i], open_xy[i]) for i in range(n)) > 0.05:
        g.fail(f"{where}: the first frame is not the open-chain drawing")
    ring_fit = _fit(ring_xy, frames[-1])
    if not swapped and max(math.dist(frames[-1][i], ring_fit[i]) for i in range(n)) > 0.05:
        g.fail(f"{where}: the last frame is not the ring drawing")

    # --- the geometry checks --------------------------------------------------------------------------------
    ring_bonds = path_bonds + [(ok, co)]
    lens = [math.dist(frames[-1][a], frames[-1][b]) for a, b in ring_bonds]
    if max(lens) - min(lens) > RING_TOL * BOND:
        g.fail(f"{where}: the ring's bonds are not equal: {[round(x, 2) for x in lens]}")
    every_bond = [tuple(b[:2]) for b in states[0]["bonds"]]
    flip_bonds = {tuple(sorted((a, c))) for a in flips for c in kids.get(a, [])}
    for j, (tag, _, _) in enumerate(samples[:CURL_FRAMES + 1]):
        for a, b in every_bond:
            if (a, b) in flip_bonds:
                continue
            if abs(math.dist(frames[j][a], frames[j][b]) - math.dist(frames[0][a], frames[0][b])) > 0.05:
                g.fail(f"{where}: bond {a}-{b} changes length during the curl (frame {j})")
    for j, xy in enumerate(frames):
        for a in range(n):
            for b in range(a + 1, n):
                if tuple(sorted((a, b))) in flip_bonds:
                    continue
                if math.dist(xy[a], xy[b]) < NEAR:
                    g.fail(f"{where}: atoms {a} and {b} collide in frame {j}")
    heavy_open = Chem.RemoveHs(open_m)
    if _reads_as(heavy_open, frames[0], open_w) != s:
        g.fail(f"{where}: RDKit does not read the open frame with its wedges back as the open chain")
    if _reads_as(hemi_heavy, frames[-1], ring_w) != ring_smi:
        g.fail(f"{where}: RDKit does not read the ring frame with its wedges back as the ring")

    # --- where each O's H sits, frame by frame --------------------------------------------------------------
    oxygens = [i for i in range(n) if open_m.GetAtomWithIdx(i).GetSymbol() == "O"]
    keyframes = []
    for j, (tag, _, _) in enumerate(samples):
        xy = frames[j]
        h: list[list[float] | None] = [None] * n
        for o in oxygens:
            nb = [x.GetIdx() for x in open_m.GetAtomWithIdx(o).GetNeighbors() if x.GetIdx() < n]
            end = _h_spot(xy, o, nb)
            if o == ok:
                # The closing O is an end atom until the bond forms, then a ring atom: its H turns from beside
                # the letter to straight out of the ring over the last part of the curl.
                out = _h_spot(xy, o, [ck, co])
                share = max(0.0, min(1.0, (j / CURL_FRAMES - 0.6) / 0.4))
                th = _arc(math.atan2(end[1], end[0]), math.atan2(out[1], out[0]), share)
                end = (H_OUT * math.cos(th), H_OUT * math.sin(th))
            h[o] = [g.r1(end[0]), g.r1(end[1])]
        keyframes.append({"tag": tag, "xy": [[round(xy[i][0], 2), round(xy[i][1], 2)] for i in range(n)], "h": h})

    # One box that holds every frame, so the player never rescales while the chain moves.
    xs = [p[0] for f in keyframes for p in f["xy"]]
    ys = [p[1] for f in keyframes for p in f["xy"]]
    pad = 22.0
    box = {"x": g.r1(min(xs) - pad), "y": g.r1(min(ys) - pad), "w": g.r1(max(xs) - min(xs) + 2 * pad), "h": g.r1(max(ys) - min(ys) + 2 * pad)}

    # --- the words under the drawing, one short sentence per beat -------------------------------------------
    size_word = NUMBER_WORD[ring_size]
    captions = {
        "mark": f"Number the carbons from the carbonyl end, so the target is carbon {c_num}.",
        "pairs": f"The O on carbon {k} has {NUMBER_WORD.get(lp[0][0], lp[0][0])} lone pairs, and so does the carbonyl O.",
        "ripple": f"The carbonyl O pulls electrons its way, leaving carbon {c_num} electron-poor.",
        "curl": f"The chain curls around, bringing that O next to carbon {c_num}.",
        "pull": f"The lone pairs and the electron-poor carbon {c_num} pull on each other.",
        "attack": f"One lone pair attacks carbon {c_num}, the carbonyl carbon.",
        "carbonyl": "The carbonyl's second bond moves up onto its O.",
        "bond": f"The new bond holds the ring shut, and the carbonyl O now has {NUMBER_WORD.get(lp[1][1], lp[1][1])} lone pairs.",
        "charges": "The ring O is positive and the old carbonyl O is negative.",
        "proton": "A proton hops from the ring O to the negative O, and both charges clear.",
        "settle": "The bonds even out into a regular ring.",
        "count": f"Count the carbons in the ring, starting at carbon {c_num}.",
        "last": f"Carbon {k} is the last carbon in the ring.",
        "ringO": f"The O is a ring atom too, so the ring has {size_word} atoms.",
    }
    for beat, text in captions.items():
        g.lint_copy(f"{where} caption {beat}", text, CAPTION_CAP)
        if text.count(".") != 1 or not text.endswith(".") or "!" in text:
            g.fail(f"{where} caption {beat}: one plain sentence, ending in its only full stop: {text}")

    return {
        "id": key,
        "sugar": sugar_word,
        "atoms": [{"element": open_m.GetAtomWithIdx(i).GetSymbol(), **({"carbon": numbers[i]} if i in numbers else {})} for i in range(n)],
        "donor": ok,
        "carbonylC": co,
        "carbonylO": o_co,
        "ringSize": ring_size,
        "states": states,
        "arrows": arrows,
        "keyframes": keyframes,
        "curled": CURL_FRAMES,
        "flips": flips,
        "mirrored": mirrored,
        "swapped": swapped,
        "wedges": {"open": [[a, b, kind] for (a, b), kind in sorted(open_w.items())],
                   "ring": [[a, b, kind] for (a, b), kind in sorted(ring_w.items())]},
        "count": [{"atom": i, "number": numbers[i]} for i in ring_c] + [{"atom": ok, "number": None}],
        "box": box,
        "captions": captions,
        "provenance": g.prov("Rule C as three RDKit molecules (open chain, zwitterion, hemiacetal): formula and charge kept at "
                             "each step, the last equal to close(); frames blended from the open and ring drawings",
                             g.S255, MECH_CONV),
    }


# ---------------------------------------------------------------------------
# 3. The hint ladder: a reworded question first, the animation second
# ---------------------------------------------------------------------------

def _ladder(beat_id: str, question: str, animation: str | None, key_text: str) -> dict:
    """One question's ladder. The reworded question must be a question and must never say the answer."""
    where = f"hint ladder {beat_id}"
    if question.count("?") != 1 or not question.endswith("?"):
        g.fail(f"{where}: the first hint is one question, ending in its only question mark: {question}")
    if len(question) > 130 or g.EM_DASH in question or "!" in question or "C=O" in question:
        g.fail(f"{where}: the first hint breaks the copy rules: {question}")
    low, key = question.lower(), key_text.strip().lower()
    said = low.find(key) >= 0 if len(key) > 3 else any(tok == key for tok in re.findall(r"\w+", low))
    if key and said:
        g.fail(f"{where}: the first hint says the answer ({key_text}): {question}")
    out = {"question": question}
    if animation is not None:
        out["animation"] = animation
    return out


def build(glc: str, fru: str, key_texts: dict[str, str]) -> tuple[dict, dict]:
    """(the animations by id, the ladders by question id). `key_texts` is each question's right option, as the
    student reads it, so a hint can be checked for giving it away."""
    if g.COLLECT:
        return {}, {}
    closings: dict[str, dict] = {}
    for key, smi, k, word in (("glucose-c5", glc, 5, "glucose"), ("fructose-c5", fru, 5, "fructose")):
        try:
            made = ring_closing(key, smi, k, word)
        except Exception as exc:  # noqa: BLE001  a sugar the method cannot draw gets no animation, and says so
            made = None
            g.note(f"ring closing {key}: {type(exc).__name__}: {exc}")
        if made is not None:
            closings[key] = made
    c_glc = g.chain(glc).index(g.carbonyl(glc)[0]) + 1
    c_fru = g.chain(fru).index(g.carbonyl(fru)[0]) + 1
    glc_anim = "glucose-c5" if "glucose-c5" in closings else None
    fru_anim = "fructose-c5" if "fructose-c5" in closings else None
    ladders = {
        "u13-hc-meet": _ladder(
            "u13-hc-meet",
            f"If the lone pair on the C5 OH grabs C{c_glc}, how many atoms end up in the ring it makes?",
            glc_anim, key_texts["u13-hc-meet"]),
        "u13-hc-ringsize": _ladder(
            "u13-hc-ringsize",
            f"The O on C5 bonded to C{c_glc}. Going round from C{c_glc} to C5 and through that O, how many atoms do you pass?",
            glc_anim, key_texts["u13-hc-ringsize"]),
        "u13-hc-which-oh": _ladder(
            "u13-hc-which-oh",
            f"The ring holds C{c_glc}, each carbon up to the one with the OH, and that O. Which OH makes the count five?",
            glc_anim, key_texts["u13-hc-which-oh"]),
        "u13-hc-ketose": _ladder(
            "u13-hc-ketose",
            f"Fructose's carbonyl carbon is C{c_fru}. If the lone pair on the C5 OH grabs C{c_fru}, which atoms does the ring hold?",
            fru_anim, key_texts["u13-hc-ketose"]),
    }
    return closings, ladders
