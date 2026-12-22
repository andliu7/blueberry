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
     lift     the flat drawing eases into RDKit's stretched-out 3-D chain
     fold     the chain turns about its single bonds (17 Dec 2026, see _fold):
              RDKit conformers (ETKDG, MMFF), a folded one with the closing O
              within NEAR_ATTACK of the carbonyl carbon, and in between only
              the turns about the ring path's single bonds change, checked in
              3-D: every bond length and every bond angle is kept, and no two
              atoms collide. Seen from the front, so each frame also carries
              each atom's depth
     flatten  the folded shape lies down onto the curled drawing
     curled   the closing O sits next to the carbonyl carbon on the flat page.
              The arrows are drawn HERE, where the O is close enough to
              attack: on the open zigzag the arrow would cross the molecule
     settle   bond lengths and angles ease to the regular ring
     ring     the ring drawing u13_pools.figure makes for close()'s product
   The curled and settle frames are built from bond lengths and turning
   angles, so a bond is a rigid stick on the flat page. One carbon's turn has to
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

import numpy as np
from rdkit import Chem
from rdkit.Chem import AllChem, rdMolTransforms
from rdkit.Chem.rdMolDescriptors import CalcMolFormula
from rdkit.Geometry import Point3D

g: types.ModuleType  # u13_pools, bound by bind()

SINGLE = Chem.BondType.SINGLE

BOND = 20.0          # the length every backbone bond is scaled to, in the player's drawing units
H_OUT = 9.6          # how far an H sits from its O: one letter's width at the label size the drawings use
GAP_CURLED = 1.5     # how far the closing O stops from the carbonyl carbon at the end of the curl, in bond lengths
SETTLE_FRAMES = 5    # keyframes from the curled chain to the regular ring
RING_TOL = 0.01      # the ring's bonds must agree to within this share of a bond length
NEAR = 5.0           # two atoms closer than this in any frame is a collision (the swing-over is the one exception)
H_CLEAR_COS = 0.5    # an H level with its O must be at least 60 degrees off each of that O's bonds
UPRIGHT = 0.34       # the same threshold u13_pools.figure uses to put an H left or right of its O
CAPTION_CAP = 80

# THE FOLD (owner, 17 Dec 2026: "draw/animate the folding of the molecule ... the molecule can undergo rotation
# about single bonds and by chance it can fold close enough that it feels the partial positive"). Real 3-D shapes
# from RDKit (ETKDG conformers, MMFF-relaxed), and in between them only turns about the chain's single bonds.
SEED = 20261217      # the conformer search's fixed seed, so a rerun writes the same frames
CONFORMERS = 300     # how many conformers RDKit is asked for
NEAR_ATTACK = 3.2    # a conformer counts as folded when the closing O is this close to the carbonyl carbon, in angstroms
CLASH = 2.3          # no two heavy atoms three or more bonds apart may come closer than this during the turn, in angstroms
LIFT_FRAMES = 3      # keyframes from the flat open drawing to the stretched-out 3-D chain
FOLD_FRAMES = 16     # keyframes of the turn about the single bonds
FLATTEN_FRAMES = 4   # keyframes from the folded 3-D shape, seen from the front, to the flat curled drawing

MECH_CONV = ("the ring forms by intramolecular nucleophilic addition of an OH to the carbonyl (OpenStax 25.5, which gives "
             "the overall reaction only); the steps drawn are that addition with no acid or base shown, and the proton is "
             "drawn moving in one hop, which in water the solvent carries")

DELTA_PLUS = "δ+"
DELTA_MINUS = "δ−"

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


# ---------------------------------------------------------------------------
# 2b. The fold: the chain turning about its single bonds, from RDKit conformers
# ---------------------------------------------------------------------------

def _kabsch(p: np.ndarray, q: np.ndarray, w: list[float]) -> np.ndarray:
    """The turn (never a mirror) that best lays the points p over the points q, both centred on their weighted mean."""
    wt = np.asarray(w, float)[:, None]
    pc = (p * wt).sum(0) / wt.sum()
    qc = (q * wt).sum(0) / wt.sum()
    u, _, vt = np.linalg.svd(((p - pc) * wt).T @ (q - qc))
    d = np.sign(np.linalg.det(vt.T @ u.T)) or 1.0
    return vt.T @ np.diag([1.0, 1.0, d]) @ u.T


def _quat(r: np.ndarray) -> np.ndarray:
    """A turn written as a unit quaternion (w, x, y, z), so two views can be blended the short way round."""
    t = np.trace(r)
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [0.25 * s, (r[2, 1] - r[1, 2]) / s, (r[0, 2] - r[2, 0]) / s, (r[1, 0] - r[0, 1]) / s]
    else:
        i = int(np.argmax([r[0, 0], r[1, 1], r[2, 2]]))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = math.sqrt(1.0 + r[i, i] - r[j, j] - r[k, k]) * 2
        q = [0.0] * 4
        q[0] = (r[k, j] - r[j, k]) / s
        q[1 + i] = 0.25 * s
        q[1 + j] = (r[j, i] + r[i, j]) / s
        q[1 + k] = (r[k, i] + r[i, k]) / s
    v = np.asarray(q)
    return v / np.linalg.norm(v)


def _slerp(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    """The turn a share t of the way from view a to view b, as a matrix."""
    qa, qb = _quat(a), _quat(b)
    dot = float(qa @ qb)
    if dot < 0:
        qb, dot = -qb, -dot
    if dot > 0.9995:
        q = qa + (qb - qa) * t
    else:
        th = math.acos(dot)
        q = (math.sin((1 - t) * th) * qa + math.sin(t * th) * qb) / math.sin(th)
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def _fold(where: str, open_m: Chem.Mol, s: str, n: int, co: int, o_co: int, ok: int, path: list[int],
          open_xy: dict[int, tuple[float, float]], curled_xy: dict[int, tuple[float, float]]) -> dict | None:
    """The chain folding, as RDKit shapes seen from the front.

    1. RDKit makes CONFORMERS 3-D shapes of the open chain (ETKDG, fixed seed) and relaxes each (MMFF).
    2. A shape counts as FOLDED when the closing O is within NEAR_ATTACK of the carbonyl carbon: close enough
       for its lone pair to feel that carbon's partial positive charge.
    3. Each folded shape gets a STRETCHED twin: the same shape with every turn along the ring path set to the
       flat value the open drawing shows (180 for a zigzag, 0 where the drawing bends back). Bond lengths and
       angles are the folded shape's own, so only the turns differ.
    4. The film's in-between shapes change ONLY those turns, each a share t of the way the short way round:
       rotation about single bonds, nothing else. A shape that makes two atoms collide on the way is refused.
    5. Of the shapes left, the one whose front view lies closest to the flat curled drawing is used, so the
       last step down onto the page is short.
    Returns the 3-D frames already projected to the page (y down), with each atom's depth, or None.
    """
    tors = [(o_co, path[0], path[1], path[2])] + [(path[i - 1], path[i], path[i + 1], path[i + 2]) for i in range(1, len(path) - 2)]

    def side(p, a, b):
        return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

    flat = [0.0 if side(open_xy[a], open_xy[b], open_xy[c]) * side(open_xy[d], open_xy[b], open_xy[c]) > 0 else math.pi
            for a, b, c, d in tors]

    mh = Chem.AddHs(open_m)
    params = AllChem.ETKDGv3()
    params.randomSeed = SEED
    cids = list(AllChem.EmbedMultipleConfs(mh, CONFORMERS, params))
    if not cids:
        g.fail(f"{where}: RDKit made no 3-D shape of the open chain")
        return None
    energies = AllChem.MMFFOptimizeMoleculeConfs(mh, maxIters=2000)
    apart = Chem.GetDistanceMatrix(open_m)
    far_pairs = [(i, j) for i in range(n) for j in range(i + 1, n) if apart[i][j] >= 3]
    unit = BOND / (sum(math.dist(*(tuple(mh.GetConformer(cids[0]).GetAtomPosition(i)) for i in ab)) for ab in
                       [(a, b) for a, b in zip(path, path[1:]) if b != ok]) / (len(path) - 2))

    def heavy_xyz(conf: Chem.Conformer) -> np.ndarray:
        return np.array([list(conf.GetAtomPosition(i)) for i in range(n)])

    def turned(base: Chem.Conformer, start: list[float], end: list[float], t: float) -> Chem.Conformer:
        c = Chem.Conformer(base)
        for (a, b, c_, d), x, y in zip(tors, start, end):
            rdMolTransforms.SetDihedralRad(c, a, b, c_, d, x + _wrap(y - x) * t)
        return c

    def page(xy: dict[int, tuple[float, float]]) -> np.ndarray:
        # The page's y points down and RDKit's up, so the drawing is flipped going in and out of 3-D.
        return np.array([[xy[i][0] / unit, -xy[i][1] / unit, 0.0] for i in range(n)])

    weights = [3.0 if i in path else 1.0 for i in range(n)]

    def front(x: np.ndarray, r: np.ndarray) -> tuple[dict[int, tuple[float, float]], list[float]]:
        y = (r @ (x - x.mean(0)).T).T * unit
        return {i: (float(y[i][0]), float(-y[i][1])) for i in range(n)}, [float(y[i][2]) for i in range(n)]

    best = None
    for cid, (_, energy) in zip(cids, energies):
        folded = mh.GetConformer(cid)
        gap = (folded.GetAtomPosition(ok) - folded.GetAtomPosition(co)).Length()
        if gap > NEAR_ATTACK:
            continue
        end = [rdMolTransforms.GetDihedralRad(folded, *t) for t in tors]
        stretched = turned(folded, end, flat, 1.0)
        tightest = min(float(np.linalg.norm(x[i] - x[j])) for k in range(FOLD_FRAMES + 1)
                       for x in [heavy_xyz(turned(stretched, flat, end, k / FOLD_FRAMES))] for i, j in far_pairs)
        if tightest < CLASH:
            continue
        r_end = _kabsch(heavy_xyz(folded), page(curled_xy), weights)
        seen, _ = front(heavy_xyz(folded), r_end)
        seen = _fit(seen, curled_xy)
        miss = math.sqrt(sum(math.dist(seen[i], curled_xy[i]) ** 2 for i in range(n)) / n)
        rank = (round(miss, 6), round(energy, 6), cid)
        if best is None or rank < best[0]:
            best = (rank, cid, gap, end, stretched, tightest)
    if best is None:
        g.fail(f"{where}: no conformer folds the closing O within {NEAR_ATTACK} A of the carbonyl carbon without a clash")
        return None
    (miss, energy, cid), _, gap, end, stretched, tightest = best
    folded = mh.GetConformer(cid)

    # RDKit must read the folded shape back as the same sugar, wedges and all.
    check = Chem.Mol(mh)
    check.RemoveAllConformers()
    check.AddConformer(Chem.Conformer(folded), assignId=True)
    Chem.AssignStereochemistryFrom3D(check)
    if g.canon(Chem.MolToSmiles(Chem.RemoveHs(check))) != s:
        g.fail(f"{where}: RDKit does not read the folded conformer back as the open chain")

    r_start = _kabsch(heavy_xyz(stretched), page(open_xy), weights)
    r_end = _kabsch(heavy_xyz(folded), page(curled_xy), weights)
    frames = []
    for k in range(FOLD_FRAMES + 1):
        t = k / FOLD_FRAMES
        xy, z = front(heavy_xyz(turned(stretched, flat, end, t)), _slerp(r_start, r_end, t))
        frames.append({"xy": xy, "z": z, "x3": heavy_xyz(turned(stretched, flat, end, t)) * unit})
    return {
        "frames": frames,
        "info": {
            "conformers": len(cids),
            "seed": SEED,
            "distance": round(gap, 2),
            "clash": round(tightest, 2),
            "torsions": [[a, b, c, d, round(math.degrees(x)), round(math.degrees(y))] for (a, b, c, d), x, y in zip(tors, flat, end)],
        },
    }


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

    # THE FOLD (17 Dec 2026). The open drawing lifts into RDKit's stretched-out 3-D chain, the chain turns about
    # its single bonds into a folded conformer (see _fold), and that shape, seen from the front, lies down onto
    # the flat curled drawing the arrows are drawn on. The curled drawing is the old curl's last frame.
    curled_flat = _blend(a_int, b_int, u_curled, 0.0)
    fold = _fold(where, open_m, s, n, co, o_co, ok, path, open_xy, curled_flat)
    if fold is None:
        return None
    turn = fold["frames"]
    # (tag, xy, depth or None): each frame laid over the one before, so the molecule never spins or drifts.
    frames: list[dict[int, tuple[float, float]]] = [open_xy]
    depths: list[list[float] | None] = [None]
    tags = ["open"]
    lifted = _fit(turn[0]["xy"], open_xy)
    for j in range(1, LIFT_FRAMES + 1):
        t_ = j / LIFT_FRAMES
        frames.append({i: (open_xy[i][0] + (lifted[i][0] - open_xy[i][0]) * t_, open_xy[i][1] + (lifted[i][1] - open_xy[i][1]) * t_) for i in range(n)})
        depths.append([z * t_ for z in turn[0]["z"]])
        tags.append("lift")
    fold_from = len(frames) - 1
    for j in range(1, FOLD_FRAMES + 1):
        frames.append(_fit(turn[j]["xy"], frames[-1]))
        depths.append(turn[j]["z"])
        tags.append("folded" if j == FOLD_FRAMES else "fold")
    folded_at = len(frames) - 1
    folded_xy = frames[-1]
    curled_xy = _fit(curled_flat, folded_xy)
    for j in range(1, FLATTEN_FRAMES + 1):
        t_ = j / FLATTEN_FRAMES
        frames.append({i: (folded_xy[i][0] + (curled_xy[i][0] - folded_xy[i][0]) * t_, folded_xy[i][1] + (curled_xy[i][1] - folded_xy[i][1]) * t_) for i in range(n)})
        depths.append(None if j == FLATTEN_FRAMES else [z * (1 - t_) for z in turn[-1]["z"]])
        tags.append("curled" if j == FLATTEN_FRAMES else "flatten")
    curled_at = len(frames) - 1
    for j in range(1, SETTLE_FRAMES + 1):
        frames.append(_fit(_blend(a_int, b_int, u_curled + (1 - u_curled) * j / SETTLE_FRAMES, j / SETTLE_FRAMES), frames[-1]))
        depths.append(None)
        tags.append("ring" if j == SETTLE_FRAMES else "settle")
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
    # During the turn only turns about single bonds change: in 3-D every bond keeps its length and every angle
    # its size, in every frame of the fold.
    x0 = turn[0]["x3"]
    angles = [(a, b, c) for b in range(n) for a in range(n) for c in range(a + 1, n)
              if a != b and c != b and tuple(sorted((a, b))) in set(every_bond) and tuple(sorted((b, c))) in set(every_bond)]

    def angle_at(x, a, b, c):
        u_, v_ = x[a] - x[b], x[c] - x[b]
        return math.degrees(math.acos(max(-1.0, min(1.0, float(u_ @ v_ / (np.linalg.norm(u_) * np.linalg.norm(v_)))))))

    for j, fr in enumerate(turn):
        x = fr["x3"]
        for a, b in every_bond:
            if abs(float(np.linalg.norm(x[a] - x[b]) - np.linalg.norm(x0[a] - x0[b]))) > 0.05:
                g.fail(f"{where}: bond {a}-{b} changes length during the fold (frame {j})")
        for a, b, c in angles:
            if abs(angle_at(x, a, b, c) - angle_at(x0, a, b, c)) > 0.1:
                g.fail(f"{where}: the angle {a}-{b}-{c} changes during the fold (frame {j})")
    # No two atoms meet: in 3-D (depth included) while the chain is off the page, on the page otherwise.
    for j, xy in enumerate(frames):
        z = depths[j] or [0.0] * n
        for a in range(n):
            for b in range(a + 1, n):
                if tuple(sorted((a, b))) in flip_bonds and j > curled_at:
                    continue
                if math.dist((*xy[a], z[a]), (*xy[b], z[b])) < NEAR:
                    g.fail(f"{where}: atoms {a} and {b} collide in frame {j}")
    heavy_open = Chem.RemoveHs(open_m)
    if _reads_as(heavy_open, frames[0], open_w) != s:
        g.fail(f"{where}: RDKit does not read the open frame with its wedges back as the open chain")
    if _reads_as(hemi_heavy, frames[-1], ring_w) != ring_smi:
        g.fail(f"{where}: RDKit does not read the ring frame with its wedges back as the ring")

    # --- where each O's H sits, frame by frame --------------------------------------------------------------
    oxygens = [i for i in range(n) if open_m.GetAtomWithIdx(i).GetSymbol() == "O"]
    keyframes = []
    for j, tag in enumerate(tags):
        xy = frames[j]
        h: list[list[float] | None] = [None] * n
        for o in oxygens:
            nb = [x.GetIdx() for x in open_m.GetAtomWithIdx(o).GetNeighbors() if x.GetIdx() < n]
            end = _h_spot(xy, o, nb)
            if o == ok:
                # The closing O's H sits level with its letter, on the side away from the carbonyl carbon, in every
                # frame (owner, 17 Dec 2026: drawn on top of its O it read as "HƆ"). Level, it is one letter's width
                # off and the two letters never touch; away from the carbonyl it is out of the attack's way and never
                # has to cross over the O. Its own bond to C5 must leave the H's side clear.
                end = (-H_OUT, 0.0) if xy[co][0] > xy[o][0] else (H_OUT, 0.0)
                # Checked up to the curled frame: the H has hopped away before the ring settles.
                if j <= curled_at and _unit(xy[o], xy[ck])[0] * end[0] / H_OUT > H_CLEAR_COS:
                    g.fail(f"{where}: the closing O's H sits on its bond to C{k} in frame {j}")
            h[o] = [g.r1(end[0]), g.r1(end[1])]
        frame = {"tag": tag, "xy": [[round(xy[i][0], 2), round(xy[i][1], 2)] for i in range(n)], "h": h}
        if depths[j] is not None:
            # How far each atom sits toward the viewer (positive) or away, in drawing units, while the chain is 3-D.
            frame["z"] = [round(v, 2) for v in depths[j]]
        keyframes.append(frame)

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
        "rotate": "The chain rotates about its single bonds, so its shape keeps changing.",
        "fold": f"By chance it folds so the O on carbon {k} comes close to the carbonyl carbon, C{c_num}.",
        "polar": f"The O pulls the carbonyl's electrons its way: O is {DELTA_MINUS} and C{c_num} is {DELTA_PLUS}.",
        "reach": f"Close enough now, a lone pair on the C{k} O feels the {DELTA_PLUS} on C{c_num} and reaches out.",
        "attack": f"That lone pair attacks carbon {c_num}, the carbonyl carbon.",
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
        "foldFrom": fold_from,
        "folded": folded_at,
        "curled": curled_at,
        "fold": fold["info"],
        "flips": flips,
        "mirrored": mirrored,
        "swapped": swapped,
        "wedges": {"open": [[a, b, kind] for (a, b), kind in sorted(open_w.items())],
                   "ring": [[a, b, kind] for (a, b), kind in sorted(ring_w.items())]},
        "count": [{"atom": i, "number": numbers[i]} for i in ring_c] + [{"atom": ok, "number": None}],
        "box": box,
        "captions": captions,
        "provenance": g.prov("Rule C as three RDKit molecules (open chain, zwitterion, hemiacetal): formula and charge kept at "
                             "each step, the last equal to close(); the fold is RDKit conformers (ETKDG, MMFF) joined by turns about "
                             "single bonds only; flat frames blended from the open and ring drawings",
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
