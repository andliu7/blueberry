"""
Derive the stereo core data for the sandbox and the stereocenter walk question.

Owner rule: derive, never assert. Every stereocenter flag, CIP label, priority
ranking and sphere-by-sphere tie-break step that src/game/sandbox/ shows a
student is computed HERE with Python RDKit and written to
src/game/sandbox/stereoSet.generated.ts. That file is generated; do not edit it.

Why build time and not RDKit.js: the repo ships no RDKit.js, and RDKit's
MinimalLib (the browser build) has no 3-D embedder, so a turnable model needs
coordinates made here anyway. A curated set keeps the page free of a multi-MB
wasm download. Add a molecule by adding a row to MOLECULES and rerunning.

What each molecule carries:
  * atoms: every atom including every H, with 3-D coordinates (ETKDGv3 then
    MMFF) and, for the atoms a skeletal drawing shows (heavy atoms plus the H
    on each stereocenter), 2-D coordinates (y up, RDKit units).
  * bonds: order, and a wedge or dash from RDKit's own WedgeMolBonds.
  * stereocenters: from RDKit FindPotentialStereo; CIP label from the new
    labeler (rdCIPLabeler); the neighbour ranking and the sphere steps from the
    hierarchical digraph walk below.
  * candidates: a verdict for every heavy atom, for "is this a stereocenter?".

THE WALK IS CHECKED AGAINST RDKIT, NOT TRUSTED. The digraph walk (rule 1a:
atomic number, duplicate atoms for multiple bonds and ring closures, phantom
atoms of Z 0) is a teaching re-enactment of CIP. For every labelled
stereocenter the ranking it gives, applied to the 3-D coordinates, must give
the same R or S as rdCIPLabeler; and for every sp3 atom "four different groups"
must agree with FindPotentialStereo. Any disagreement stops the script, so a
molecule that needs a rule the walk does not teach (isotopes, rule 3-5 stereo
tie-breaks, pseudoasymmetry) cannot reach a student.

Run from the repo root:  python scripts/gen_stereo_set.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdCIPLabeler, rdDepictor

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "game" / "sandbox" / "stereoSet.generated.ts"

# id, plain name, SMILES. Names are plain words only; the R/S in any label a
# student sees comes from RDKit, never from this table.
MOLECULES: list[tuple[str, str, str]] = [
    ("butan-2-ol-a", "2-butanol", "C[C@@H](O)CC"),
    ("butan-2-ol-b", "2-butanol", "C[C@H](O)CC"),
    ("butan-2-ol-flat", "2-butanol, no 3-D shown", "CC(O)CC"),
    ("alanine", "alanine", "N[C@@H](C)C(=O)O"),
    ("bromobutane", "2-bromobutane", "C[C@@H](Br)CC"),
    ("methylhexane", "3-methylhexane", "CCC[C@@H](C)CC"),
    ("glyceraldehyde", "glyceraldehyde", "OC[C@@H](O)C=O"),
    ("lactic-acid", "lactic acid", "C[C@@H](O)C(=O)O"),
    ("methylcyclohexanone", "3-methylcyclohexanone", "C[C@@H]1CCCC(=O)C1"),
    ("methylcyclohexane", "methylcyclohexane", "CC1CCCCC1"),
    ("propan-2-ol", "2-propanol", "CC(C)O"),
    ("pentan-3-ol", "3-pentanol", "CCC(O)CC"),
    ("ibuprofen", "ibuprofen", "CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O"),
    ("menthol", "menthol", "CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O"),
    ("limonene", "limonene", "CC1=CC[C@@H](CC1)C(=C)C"),
    ("carvone", "carvone", "CC1=CC[C@@H](CC1=O)C(=C)C"),
]

SEED = 0xB10B
MAX_SPHERES = 16


# ---------------------------------------------------------------------------
# The hierarchical digraph walk (CIP rule 1a)
# ---------------------------------------------------------------------------

class Node:
    """One node of the digraph rooted at a stereocenter.

    `atom` is the real atom index, or -1 for a phantom (Z 0). `dup` marks a
    duplicate atom (a multiple bond or a ring closure): it carries the Z of the
    atom it copies and only phantom children.
    """

    __slots__ = ("atom", "z", "dup", "parent", "path", "_kids")

    def __init__(self, atom: int, z: int, dup: bool, parent: "Node | None", path: frozenset[int]):
        self.atom = atom
        self.z = z
        self.dup = dup
        self.parent = parent
        self.path = path
        self._kids: list[Node] | None = None


def children(mol: Chem.Mol, node: Node) -> list[Node]:
    if node._kids is not None:
        return node._kids
    kids: list[Node] = []
    if node.atom < 0 or node.dup:
        kids = [Node(-1, 0, False, node, node.path) for _ in range(3)]
    else:
        atom = mol.GetAtomWithIdx(node.atom)
        parent_atom = node.parent.atom if node.parent is not None else -2
        skipped_parent = False
        for bond in atom.GetBonds():
            other = bond.GetOtherAtom(atom)
            oi = other.GetIdx()
            extra = {Chem.BondType.DOUBLE: 1, Chem.BondType.TRIPLE: 2}.get(bond.GetBondType(), 0)
            if oi == parent_atom and not skipped_parent:
                skipped_parent = True
                # The bond back to the parent still adds duplicates for its extra order.
                for _ in range(extra):
                    kids.append(Node(oi, other.GetAtomicNum(), True, node, node.path))
                continue
            if oi in node.path:
                kids.append(Node(oi, other.GetAtomicNum(), True, node, node.path))
            else:
                kids.append(Node(oi, other.GetAtomicNum(), False, node, node.path | {oi}))
            for _ in range(extra):
                kids.append(Node(oi, other.GetAtomicNum(), True, node, node.path))
        # Lone pairs and missing valence are phantoms, so every set has three members.
        while len(kids) < 3:
            kids.append(Node(-1, 0, False, node, node.path))
    kids.sort(key=lambda k: -k.z)
    node._kids = kids
    return kids


def kid_set(mol: Chem.Mol, node: Node) -> tuple[int, ...]:
    return tuple(k.z for k in children(mol, node))


def ordered_level(mol: Chem.Mol, level: list[Node]) -> list[Node]:
    """The next sphere's nodes, in exploration order.

    Nodes keep their parent's order; under one parent they go highest Z
    first, ties broken by their own set one sphere further out.
    """
    out: list[Node] = []
    for node in level:
        kids = list(children(mol, node))
        kids.sort(key=lambda k: (-k.z, tuple(-z for z in kid_set(mol, k))))
        out.extend(kids)
    return out


def branch_spheres(mol: Chem.Mol, center: int, nb: int) -> list[list[Node]]:
    """Sphere 1 is the neighbour itself; sphere k+1 the children of sphere k, in order."""
    root = Node(center, mol.GetAtomWithIdx(center).GetAtomicNum(), False, None, frozenset({center}))
    first = Node(nb, mol.GetAtomWithIdx(nb).GetAtomicNum(), False, root, frozenset({center, nb}))
    spheres = [[first]]
    for _ in range(MAX_SPHERES - 1):
        nxt = ordered_level(mol, spheres[-1])
        if all(n.atom < 0 for n in nxt):
            break
        spheres.append(nxt)
    return spheres


def sphere_key(mol: Chem.Mol, spheres: list[list[Node]], k: int) -> tuple:
    """What is compared at sphere k (0-based): sphere 0 compares the atom; sphere k
    compares, set by set in exploration order, the children of sphere k-1's nodes.
    """
    if k == 0:
        return ((spheres[0][0].z,),)
    if k - 1 >= len(spheres):
        return ()
    return tuple(kid_set(mol, n) for n in spheres[k - 1])


def rank_neighbours(mol: Chem.Mol, center: int):
    """Rank the centre's neighbours, recording what each sphere decided.

    Returns (groups, steps). `groups` is a list of tie groups, highest first;
    four singletons means four different groups. `steps` is one dict per
    sphere that did any work.
    """
    atom = mol.GetAtomWithIdx(center)
    nbs = [n.GetIdx() for n in atom.GetNeighbors()]
    sph = {nb: branch_spheres(mol, center, nb) for nb in nbs}
    groups: list[list[int]] = [nbs]
    steps = []
    for k in range(MAX_SPHERES):
        active = [g for g in groups if len(g) > 1]
        if not active:
            break
        explored = sorted({nb for g in active for nb in g}) if k > 0 else nbs
        new_groups: list[list[int]] = []
        for g in groups:
            if len(g) == 1:
                new_groups.append(g)
                continue
            keyed = sorted(g, key=lambda nb: sphere_key(mol, sph[nb], k), reverse=True)
            run: list[int] = [keyed[0]]
            for nb in keyed[1:]:
                if sphere_key(mol, sph[nb], k) == sphere_key(mol, sph[run[0]], k):
                    run.append(nb)
                else:
                    new_groups.append(run)
                    run = [nb]
            new_groups.append(run)
        branches = []
        for nb in explored:
            s = sph[nb]
            if k == 0:
                nodes = s[0]
                sets = [[mol.GetAtomWithIdx(nb).GetSymbol()]]
                bonds = [[center, nb]]
            elif k - 1 < len(s):
                nodes = [c for n in s[k - 1] for c in children(mol, n)]
                sets = [[symbol(c) for c in children(mol, n)] for n in s[k - 1]]
                bonds = [[n.atom, c.atom] for n in s[k - 1] for c in children(mol, n) if c.atom >= 0 and not c.dup and n.atom >= 0 and not n.dup]
            else:
                nodes, sets, bonds = [], [], []
            branches.append({
                "from": nb,
                "atoms": [{"atom": n.atom, "dup": n.dup} for n in nodes if n.atom >= 0],
                "bonds": bonds,
                "sets": sets,
            })
        decided = new_groups != groups
        steps.append({"sphere": k + 1, "branches": branches, "groups": new_groups, "decided": decided})
        groups = new_groups
        if k > 0 and all(not any(n.atom >= 0 for n in (sph[nb][k] if k < len(sph[nb]) else [])) for g in groups if len(g) > 1 for nb in g):
            break
    return groups, steps


def symbol(node: Node) -> str:
    if node.atom < 0:
        return "0"
    return Chem.GetPeriodicTable().GetElementSymbol(node.z)


# ---------------------------------------------------------------------------
# Geometry check: ranking + coordinates -> R or S
# ---------------------------------------------------------------------------

def handedness(pos, center: int, ranking: list[int]) -> str:
    """R or S from 3-D positions: look with priority 4 away and read 1 -> 2 -> 3."""
    c = pos[center]
    a, b, d = (sub(pos[ranking[i]], c) for i in range(3))
    # With 4 behind, 1 -> 2 -> 3 clockwise makes (a x b) . d... use the signed volume of 1,2,3.
    v = dot(cross(a, b), d)
    return "S" if v > 0 else "R"


def sub(p, q):
    return (p[0] - q[0], p[1] - q[1], p[2] - q[2])


def cross(u, v):
    return (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])


def dot(u, v):
    return u[0] * v[0] + u[1] * v[1] + u[2] * v[2]


# ---------------------------------------------------------------------------
# Build one molecule
# ---------------------------------------------------------------------------

def build(mid: str, name: str, smiles: str) -> dict:
    base = Chem.MolFromSmiles(smiles)
    if base is None:
        raise SystemExit(f"{mid}: bad SMILES {smiles}")
    infos = Chem.FindPotentialStereo(base)
    centers = sorted(i.centeredOn for i in infos if i.type == Chem.StereoType.Atom_Tetrahedral)
    # 2-D molecule: heavy atoms plus the H on each stereocenter (textbook drawing).
    mol2d = Chem.AddHs(base, onlyOnAtoms=tuple(centers)) if centers else Chem.Mol(base)
    n2d = mol2d.GetNumAtoms()
    full = Chem.AddHs(mol2d)  # keeps mol2d's indices, appends the rest of the H
    rdCIPLabeler.AssignCIPLabels(full)

    # 3-D
    params = AllChem.ETKDGv3()
    params.randomSeed = SEED
    if AllChem.EmbedMolecule(full, params) != 0:
        raise SystemExit(f"{mid}: 3-D embed failed")
    AllChem.MMFFOptimizeMolecule(full, maxIters=2000)
    conf3 = full.GetConformer()
    pos = [tuple(conf3.GetAtomPosition(i)) for i in range(full.GetNumAtoms())]
    centre3 = [sum(p[k] for p in pos) / len(pos) for k in range(3)]
    pos = [(p[0] - centre3[0], p[1] - centre3[1], p[2] - centre3[2]) for p in pos]

    # 3-D must keep the stereo the SMILES asked for.
    check = Chem.Mol(full)
    Chem.AssignStereochemistryFrom3D(check)
    rdCIPLabeler.AssignCIPLabels(check)
    for c in centers:
        want = full.GetAtomWithIdx(c).GetPropsAsDict().get("_CIPCode")
        got = check.GetAtomWithIdx(c).GetPropsAsDict().get("_CIPCode")
        if want is not None and want != got:
            raise SystemExit(f"{mid}: 3-D conformer changed atom {c} from {want} to {got}")

    # 2-D with RDKit's own wedges.
    rdDepictor.SetPreferCoordGen(True)
    rdDepictor.Compute2DCoords(mol2d)
    conf2 = mol2d.GetConformer()
    Chem.WedgeMolBonds(mol2d, conf2)
    xs = [conf2.GetAtomPosition(i).x for i in range(n2d)]
    ys = [conf2.GetAtomPosition(i).y for i in range(n2d)]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2

    # Walk on a Kekule copy, so aromatic rings give the duplicates CIP uses.
    walk = Chem.Mol(full)
    Chem.Kekulize(walk, clearAromaticFlags=True)

    atoms = []
    for i, a in enumerate(full.GetAtoms()):
        row = {
            "el": a.GetSymbol(),
            "x": r3(pos[i][0]), "y": r3(pos[i][1]), "z": r3(pos[i][2]),
        }
        if i < n2d:
            row["x2"] = r3(xs[i] - cx)
            row["y2"] = r3(ys[i] - cy)
            a2 = mol2d.GetAtomWithIdx(i)
            row["h"] = a2.GetTotalNumHs()
        if a.GetFormalCharge():
            row["charge"] = a.GetFormalCharge()
        atoms.append(row)

    bonds = []
    for b in full.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        order = {Chem.BondType.SINGLE: 1, Chem.BondType.DOUBLE: 2, Chem.BondType.TRIPLE: 3, Chem.BondType.AROMATIC: 1.5}[b.GetBondType()]
        row = {"a": i, "b": j, "order": order}
        if i < n2d and j < n2d:
            b2 = mol2d.GetBondBetweenAtoms(i, j)
            d = b2.GetBondDir()
            if d in (Chem.BondDir.BEGINWEDGE, Chem.BondDir.BEGINDASH):
                row["a"], row["b"] = b2.GetBeginAtomIdx(), b2.GetEndAtomIdx()
                row["wedge"] = "wedge" if d == Chem.BondDir.BEGINWEDGE else "dash"
        else:
            row["hidden"] = True
        bonds.append(row)

    stereo = []
    for c in centers:
        groups, steps = rank_neighbours(walk, c)
        if any(len(g) > 1 for g in groups):
            raise SystemExit(f"{mid}: RDKit calls atom {c} a stereocenter but the walk ties {groups}; needs a rule the walk does not teach")
        ranking = [g[0] for g in groups]
        label = full.GetAtomWithIdx(c).GetPropsAsDict().get("_CIPCode")
        if label is not None:
            mine = handedness(pos, c, ranking)
            if mine != label:
                raise SystemExit(f"{mid}: walk ranking gives {mine} at atom {c}, rdCIPLabeler says {label}")
        stereo.append({"atom": c, "label": label, "ranking": ranking, "steps": steps})

    candidates = []
    for a in base.GetAtoms():
        i = a.GetIdx()
        if a.GetDegree() + a.GetTotalNumHs() != 4 or a.GetHybridization() != Chem.HybridizationType.SP3:
            candidates.append({"atom": i, "verdict": "notFourGroups", "groups": a.GetDegree() + a.GetTotalNumHs()})
            continue
        if i in centers:
            candidates.append({"atom": i, "verdict": "stereocenter"})
            continue
        groups, steps = rank_neighbours(walk, i)
        same = next((g for g in groups if len(g) > 1), None)
        if same is None:
            raise SystemExit(f"{mid}: walk finds four different groups on atom {i} but RDKit does not call it a stereocenter")
        candidates.append({"atom": i, "verdict": "twoSame", "same": same, "steps": steps})

    return {
        "id": mid,
        "name": name,
        "smiles": smiles,  # input order: atom indices below refer to it
        "shown": n2d,
        "atoms": atoms,
        "bonds": bonds,
        "stereocenters": stereo,
        "candidates": candidates,
    }


def r3(v: float) -> float:
    return round(float(v), 3)


def main() -> None:
    rows = [build(*m) for m in MOLECULES]
    for row in rows:
        labels = ", ".join(f"{s['atom']}:{s['label']}" for s in row["stereocenters"]) or "none"
        print(f"{row['id']:22s} {row['smiles']:40s} stereocenters {labels}")
    body = json.dumps(rows, separators=(",", ":"))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// GENERATED by scripts/gen_stereo_set.py with RDKit "
        + rdBase.rdkitVersion
        + ". Do not edit; rerun the script.\n"
        + 'import type { StereoMolecule } from "./stereoTypes";\n\n'
        + "export const STEREO_SET: readonly StereoMolecule[] = "
        + body
        + ";\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT.relative_to(ROOT)} ({len(rows)} molecules)", file=sys.stderr)


if __name__ == "__main__":
    main()
