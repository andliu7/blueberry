"""
"Draw it from the name": every item of the question type, built from one spec.

WHY ONE SPEC. A name-to-structure question fails in the worst way when the
name on the screen and the structure it is graded against disagree. So neither
is typed here. A spec says "open chain of 4, an OH on carbon 1, a methyl on
carbon 2", and this script builds BOTH from it:

  * the molecule, atom by atom, with RDKit (build), and
  * the name, by the naming rules the Naming page teaches (name_of).

Then three independent checks, and an item that fails any of them is not
written:

  1. Numbering. Every way of numbering the same molecule is in the list of
     specs, so the one kept is the one the rules pick: the longest chain that
     holds the main group, the main group's number as low as it goes, then the
     substituents' numbers, then alphabetical order (best_spec).
  2. OPSIN reads the name back and must give the same molecule (name -> structure).
  3. PubChem's IUPAC name for the molecule must be the same text
     (structure -> name). Answers are kept in scripts/name_draw_pubchem.json so
     a rerun needs no network. Only an InChIKey is ever sent.

The student's drawing is graded by standard InChI with the stereo layers off
(the names here carry no R/S or E/Z, so any wedge or double-bond geometry the
student happens to draw is accepted). Ketcher's Indigo and RDKit call the same
InChI library, so the key is computed once, here.

The same pass writes the "known structures" table: every checked molecule in
the family, asked or not. When a student draws the wrong molecule and it is in
that table, the app can say which molecule it is and what differs from the
one asked (src/game/naming/draw/diff.ts), without any chemistry on the device.

Writes:
  src/game/naming/draw/nameDraw.generated.ts     items and known structures
  src/game/test/nameDrawCases.generated.json     RDKit-written drawings and what each must grade as
  scripts/name_draw_report.md                    what was dropped and why
  src/game/naming/draw/ringTemplates.generated.ts   the three rings the keypad places (see write_templates)

Run from the repo root:  python scripts/gen_name_draw.py
  --offline          use only the saved PubChem answers (anything not saved is dropped)
  --templates-only   write only ringTemplates.generated.ts and stop
"""

from __future__ import annotations

import argparse
import itertools
import json
import math
import os
import random
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from rdkit import Chem, RDLogger, rdBase
from rdkit.Geometry import Point2D
from rdkit.Chem import rdDepictor
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parent.parent
OUT_TS = ROOT / "src" / "game" / "naming" / "draw" / "nameDraw.generated.ts"
OUT_CASES = ROOT / "src" / "game" / "test" / "nameDrawCases.generated.json"
OUT_REPORT = Path(__file__).resolve().parent / "name_draw_report.md"
OUT_TEMPLATES = ROOT / "src" / "game" / "naming" / "draw" / "ringTemplates.generated.ts"
PUBCHEM_CACHE = Path(__file__).resolve().parent / "name_draw_pubchem.json"

ROOTS = {1: "meth", 2: "eth", 3: "prop", 4: "but", 5: "pent", 6: "hex", 7: "hept"}
# Substituents, which are only ever prefixes. Listed in alphabetical order, the order they are written in a name.
SUB_KINDS = ["bromo", "ethyl", "methyl"]
# Main groups, which give the ending. None is a plain alkane, ring or benzene.
GROUPS = [None, "ol", "amine", "one", "al", "oic", "ene", "yne"]

# The largest chain in the family, asked or recognized.
MAX_CHAIN = 6
RING_SIZES = [5, 6]


# --------------------------------------------------------------------------
# A spec is a plain tuple so it can be a dict key:
#   (parent, n, group, group_position, ((locant, kind), ...))
# parent is "chain", "ring" or "benzene"; n is the number of parent carbons.
# --------------------------------------------------------------------------


def build(spec) -> tuple[Chem.Mol, list[int]] | None:
    """The molecule a spec describes, and which atom is parent carbon 1, 2, ... None if it cannot exist."""
    parent, n, group, gp, subs = spec
    m = Chem.RWMol()
    carbons = [m.AddAtom(Chem.Atom(6)) for _ in range(n)]
    single, double, triple = Chem.BondType.SINGLE, Chem.BondType.DOUBLE, Chem.BondType.TRIPLE
    if parent == "benzene":
        for i in range(6):
            m.AddBond(carbons[i], carbons[(i + 1) % 6], double if i % 2 == 0 else single)
    else:
        for i in range(n - 1):
            m.AddBond(carbons[i], carbons[i + 1], single)
        if parent == "ring":
            m.AddBond(carbons[n - 1], carbons[0], single)

    def add(to: int, element: int, order=single) -> int:
        new = m.AddAtom(Chem.Atom(element))
        m.AddBond(to, new, order)
        return new

    if group is not None:
        at = carbons[gp - 1]
        if group == "ol":
            add(at, 8)
        elif group == "amine":
            add(at, 7)
        elif group in ("one", "al"):
            add(at, 8, double)
        elif group == "oic":
            if parent == "benzene":
                # Benzoic acid: the acid carbon hangs off ring carbon 1.
                at = add(at, 6)
            add(at, 8, double)
            add(at, 8)
        elif group in ("ene", "yne"):
            bond = m.GetBondBetweenAtoms(carbons[gp - 1], carbons[gp % n])
            bond.SetBondType(double if group == "ene" else triple)
    for locant, kind in subs:
        at = carbons[locant - 1]
        if kind == "bromo":
            add(at, 35)
        elif kind == "methyl":
            add(at, 6)
        elif kind == "ethyl":
            add(add(at, 6), 6)
    mol = m.GetMol()
    try:
        Chem.SanitizeMol(mol)
    except Exception:
        return None
    return mol, carbons


def flat_inchi(mol: Chem.Mol) -> str:
    """Standard InChI with no stereo: what a drawing is graded against."""
    m = Chem.Mol(mol)
    Chem.RemoveStereochemistry(m)
    return Chem.MolToInchi(m)


def longest_carbon_path(mol: Chem.Mol, through: list[int]) -> int:
    """The number of carbons in the longest open carbon chain that passes through every atom in `through`."""
    carbon = {a.GetIdx() for a in mol.GetAtoms() if a.GetSymbol() == "C"}
    nbrs = {i: [x.GetIdx() for x in mol.GetAtomWithIdx(i).GetNeighbors() if x.GetIdx() in carbon] for i in carbon}
    best = 0

    def walk(i: int, seen: list[int]) -> None:
        nonlocal best
        if all(t in seen for t in through):
            best = max(best, len(seen))
        for j in nbrs[i]:
            if j not in seen:
                walk(j, seen + [j])

    for start in carbon:
        walk(start, [start])
    return best


def legal(spec) -> bool:
    """Is the parent in this spec the one the rules pick? (Numbering direction is settled later, by best_spec.)"""
    parent, n, group, gp, subs = spec
    built = build(spec)
    if built is None:
        return False
    mol, carbons = built
    if parent != "chain":
        # A 5 or 6 ring with methyl, ethyl or bromo on it: the ring is always the parent.
        return True
    if group in (None, "ene", "yne"):
        # The parent must be the longest chain in the whole molecule. For an alkene this also keeps
        # out the cases where the old rule (chain must hold the C=C) and the 2013 rule (longest
        # chain first) give different names.
        return longest_carbon_path(mol, []) == n
    # The parent must be the longest chain that holds the main group's carbon.
    return longest_carbon_path(mol, [carbons[gp - 1]]) == n


def sort_key(spec):
    """Lower is the numbering the rules pick, among specs for the SAME molecule."""
    _parent, _n, _group, gp, subs = spec
    locants = sorted(loc for loc, _ in subs)
    # First point of difference in name order: the first-cited prefix gets the lower number.
    cited = [loc for kind in SUB_KINDS for loc in sorted(l for l, k in subs if k == kind)]
    return (-len(subs), gp or 0, locants, cited)


def name_of(spec) -> str:
    parent, n, group, gp, subs = spec
    if parent == "benzene" and group is None and subs == ((1, "methyl"),):
        # The one retained name used: the lessons and PubChem both say toluene.
        return "toluene"
    pieces = []
    lone = len(subs) == 1 and group is None and (parent != "chain" or n <= 2)
    for kind in SUB_KINDS:
        locs = sorted(loc for loc, k in subs if k == kind)
        if not locs:
            continue
        count = {1: "", 2: "di"}[len(locs)]
        # One substituent on a ring, on benzene, or on a one or two carbon chain needs no number.
        pieces.append(f"{count}{kind}" if lone else f"{','.join(map(str, locs))}-{count}{kind}")
    prefix = "-".join(pieces)
    if parent == "benzene":
        return prefix + {None: "benzene", "ol": "phenol", "amine": "aniline", "oic": "benzoic acid"}[group]
    stem = ("cyclo" if parent == "ring" else "") + ROOTS[n]
    if group is None:
        return f"{prefix}{stem}ane"
    if group in ("ene", "yne"):
        if parent == "ring" or n == 2:
            return f"{prefix}{stem}{group}"
        return f"{prefix}{stem}-{gp}-{group}"
    if group == "al":
        return f"{prefix}{stem}anal"
    if group == "oic":
        return f"{prefix}{stem}anoic acid"
    # ol, amine, one: the number sits just before the ending.
    needs_number = (parent == "chain" and n >= 3) or (parent == "ring" and len(subs) > 0)
    return f"{prefix}{stem}an-{gp}-{group}" if needs_number else f"{prefix}{stem}an{group}"


def all_specs():
    """Every spec in the family, legal or not, every numbering direction included."""
    def sub_sets(locants, kinds, most):
        places = [(loc, kind) for loc in locants for kind in kinds]
        yield ()
        for one in places:
            yield (one,)
        if most >= 2:
            for a, b in itertools.combinations_with_replacement(places, 2):
                # An ethyl beside a second substituent is past what the lessons ask.
                if "ethyl" in (a[1], b[1]):
                    continue
                yield (a, b)

    for n in range(1, MAX_CHAIN + 1):
        for group in GROUPS:
            if group is None:
                positions = [None]
            elif group in ("ol", "amine"):
                positions = range(1, n + 1)
            elif group == "one":
                positions = range(2, n)
            elif group in ("al", "oic"):
                positions = [1]
            else:
                positions = range(1, n)
            for gp in positions:
                # A main group with two substituents is only recognized on short chains, to keep the table small.
                most = 2 if group is None or n <= 4 else 1
                for subs in sub_sets(range(1, n + 1), SUB_KINDS, most):
                    yield ("chain", n, group, gp, subs)
    for n in RING_SIZES:
        for group in (None, "ol", "amine", "one", "ene"):
            gp = None if group is None else 1
            # A cycloalkene's double bond is always carbons 1 and 2 here, so the lowest number left for one
            # substituent is the right one (3-methylcyclohexene). Two substituents on it are past the lessons.
            most = 2 if group is None else 1
            for subs in sub_sets(range(1, n + 1), SUB_KINDS, most):
                yield ("ring", n, group, gp, subs)
    for group in (None, "ol", "amine", "oic"):
        gp = None if group is None else 1
        for subs in sub_sets(range(1, 7), SUB_KINDS, 2 if group is None else 1):
            yield ("benzene", 6, group, gp, subs)


# --------------------------------------------------------------------------
# The two outside checks.
# --------------------------------------------------------------------------


def opsin(names: list[str]) -> list[str | None]:
    """Flat InChI of what OPSIN reads each name as; None when it cannot read it."""
    from py2opsin import py2opsin

    here = os.getcwd()
    # py2opsin writes a temp file where it stands, so it runs in a private folder.
    os.chdir(tempfile.mkdtemp(prefix="name_draw_opsin_"))
    try:
        out: list[str | None] = []
        for start in range(0, len(names), 400):
            got = py2opsin(names[start : start + 400])
            got = list(got) if isinstance(got, list) else [got]
            for smiles in got:
                parsed = Chem.MolFromSmiles(smiles) if smiles else None
                out.append(flat_inchi(parsed) if parsed is not None else None)
    finally:
        os.chdir(here)
    return out


def pubchem_names(keys: list[str], offline: bool) -> dict[str, list[str]]:
    """InChIKey -> PubChem's IUPAC names for it ([] when PubChem has no such compound)."""
    cache: dict[str, list[str]] = json.loads(PUBCHEM_CACHE.read_text(encoding="utf-8")) if PUBCHEM_CACHE.exists() else {}
    missing = [k for k in keys if k not in cache]
    if missing and not offline:
        print(f"asking PubChem about {len(missing)} structures", file=sys.stderr)
        for count, key in enumerate(missing, 1):
            url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchikey/{key}/property/IUPACName/JSON"
            for attempt in range(4):
                try:
                    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "name-check-script"}), timeout=30) as res:
                        rows = json.load(res)["PropertyTable"]["Properties"]
                    cache[key] = sorted({row["IUPACName"] for row in rows if "IUPACName" in row})
                    break
                except urllib.error.HTTPError as error:
                    if error.code == 404:
                        cache[key] = []
                        break
                    time.sleep(2 + 2 * attempt)
                except Exception:
                    time.sleep(2 + 2 * attempt)
            # PubChem asks for no more than five requests a second.
            time.sleep(0.22)
            if count % 50 == 0:
                PUBCHEM_CACHE.write_text(json.dumps(cache, indent=0, sort_keys=True) + "\n", encoding="utf-8")
                print(f"  {count} of {len(missing)}", file=sys.stderr)
        PUBCHEM_CACHE.write_text(json.dumps(cache, indent=0, sort_keys=True) + "\n", encoding="utf-8")
    return cache


# --------------------------------------------------------------------------
# The answer's drawing, in the app's figure vocabulary (onboarding/figures.ts).
# --------------------------------------------------------------------------

W, H = 120, 84


def r1(x: float) -> float:
    return round(x, 1)


def figure(mol: Chem.Mol, numbered: list[int]) -> dict:
    """A skeletal drawing with OH and NH2 written out and the parent carbons numbered."""
    m = Chem.Mol(mol)
    Chem.Kekulize(m, clearAromaticFlags=True)
    rdDepictor.SetPreferCoordGen(False)
    # Laid out the way the board draws it, so "Yours" and the answer read as
    # one hand. An open chain is pinned as a zigzag running right from carbon 1,
    # every bond 30 degrees off level, and RDKit places what hangs off it.
    # A ring is RDKit's own, turned so its bonds sit at multiples of 30 degrees.
    # An alkyne is left to RDKit as well: the carbons either side of a triple
    # bond lie in a straight line, which a pinned zigzag would bend.
    is_chain = len(numbered) == 2 or (len(numbered) > 2 and m.GetBondBetweenAtoms(numbered[0], numbered[-1]) is None)
    has_triple = any(b.GetBondType() == Chem.BondType.TRIPLE for b in m.GetBonds())
    if is_chain and not has_triple:
        step, rise = 1.5 * math.cos(math.pi / 6), 1.5 * math.sin(math.pi / 6)
        pinned = {atom: Point2D(k * step, rise if k % 2 else 0.0) for k, atom in enumerate(numbered)}
        rdDepictor.Compute2DCoords(m, coordMap=pinned)
    else:
        rdDepictor.Compute2DCoords(m, canonOrient=True)
        rdDepictor.StraightenDepiction(m)
    conf = m.GetConformer()
    pts = [(conf.GetAtomPosition(i).x, -conf.GetAtomPosition(i).y) for i in range(m.GetNumAtoms())]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    lengths = [math.dist(pts[b.GetBeginAtomIdx()], pts[b.GetEndAtomIdx()]) for b in m.GetBonds()]
    unit = sum(lengths) / len(lengths)
    scale = min(20.0 / unit, 78.0 / (max(xs) - min(xs) or 1.0), 46.0 / (max(ys) - min(ys) or 1.0))
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2

    def at(i: int) -> tuple[float, float]:
        return (W / 2 + (pts[i][0] - cx) * scale, H / 2 + (pts[i][1] - cy) * scale)

    hetero = {a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() != "C"}
    bonds = []
    for b in m.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        (x1, y1), (x2, y2) = at(i), at(j)
        length = math.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / length, (y2 - y1) / length
        if i in hetero:
            x1, y1 = x1 + ux * 7.5, y1 + uy * 7.5
        if j in hetero:
            x2, y2 = x2 - ux * 7.5, y2 - uy * 7.5
        bond = {"x1": r1(x1), "y1": r1(y1), "x2": r1(x2), "y2": r1(y2)}
        order = int(b.GetBondTypeAsDouble())
        if order > 1:
            bond["order"] = order
        bonds.append(bond)

    labels = []
    for a in m.GetAtoms():
        i = a.GetIdx()
        x, y = at(i)
        if i in hetero:
            hs = a.GetTotalNumHs()
            h = "" if hs == 0 else "H" if hs == 1 else f"H_{hs}"
            nx = sum(at(n.GetIdx())[0] for n in a.GetNeighbors()) / a.GetDegree()
            symbol = a.GetSymbol()
            if h == "" and len(symbol) == 1:
                labels.append({"x": r1(x), "y": r1(y + 4.6), "t": symbol, "size": 13})
            elif x < nx - 2:
                # The atom is left of what it is bonded to: write it "HO" so the O sits on the bond.
                labels.append({"x": r1(x + 4.8), "y": r1(y + 4.6), "t": (h + symbol) if h else symbol, "size": 13, "anchor": "end"})
            else:
                labels.append({"x": r1(x - 4.8), "y": r1(y + 4.6), "t": symbol + h, "size": 13, "anchor": "start"})
    for number, i in enumerate(numbered, 1):
        x, y = at(i)
        angles = sorted(math.atan2(ny - y, nx - x) for nx, ny in (at(n.GetIdx()) for n in m.GetAtomWithIdx(i).GetNeighbors()))
        if len(angles) == 1:
            theta = angles[0] + math.pi
        else:
            gaps = [((angles[(k + 1) % len(angles)] - angles[k]) % (2 * math.pi) or 2 * math.pi, angles[k]) for k in range(len(angles))]
            width, start = max(gaps)
            theta = start + width / 2
        labels.append({"x": r1(x + math.cos(theta) * 9), "y": r1(y + math.sin(theta) * 9 + 3.4), "t": str(number), "size": 9.5, "tone": "number"})
    return {"bonds": bonds, "labels": labels}


# --------------------------------------------------------------------------
# Which checked structures are asked, and at what level.
# --------------------------------------------------------------------------


def tier(spec) -> int | None:
    """1: one thing to place. 2: a main group and a substituent, or two substituents. 3: rings and benzene. None: not asked.

    Everything not asked is still in the known-structure table, so a wrong drawing can be named."""
    parent, n, group, gp, subs = spec
    kinds = [k for _, k in subs]
    if "ethyl" in kinds and (len(kinds) > 1 or group is not None or parent != "chain"):
        return None
    if "bromo" in kinds:
        # A bromine beside an amine, or on the carbon that holds the OH, is not a compound a lesson shows.
        if group in ("amine", "yne", "al"):
            return None
        if group == "ol" and any(loc == gp for loc, k in subs if k == "bromo"):
            return None
    if parent == "chain":
        if not 3 <= n <= 6:
            return None
        if len(subs) == 0:
            return 1 if group is not None else None
        if group is None and len(subs) == 1:
            return 1
        if group == "yne" or not 4 <= n <= 5:
            return None
        if group is None:
            return 2 if len(subs) == 2 else None
        return 2 if len(subs) == 1 else None
    if group is None and len(subs) == 0:
        return None
    return 3


def stereo_forms(mol: Chem.Mol) -> list[Chem.Mol]:
    """The molecule with wedges and double-bond geometry filled in, every way (a few at most)."""
    return list(itertools.islice(EnumerateStereoisomers(mol), 6))


def ts_spec(spec) -> dict:
    parent, n, group, gp, subs = spec
    return {"parent": parent, "n": n, "group": group, "at": gp, "subs": [[loc, kind] for loc, kind in sorted(subs)]}


# The rings the keypad can place in one tap. Every ring parent in the family is one of these.
RING_KEYS = [("ring5", "Cyclopentane", "C1CCCC1"), ("ring6", "Cyclohexane", "C1CCCCC1"), ("benzene", "Benzene", "c1ccccc1")]


def write_templates() -> None:
    """
    The molfile behind each ring key, written by RDKit so the ring a key places
    is never typed by hand. Benzene is written with alternating double bonds
    (Kekule form), the way a student draws it. Each ring is turned so one
    carbon points straight up.
    """
    out = {}
    for key, title, smiles in RING_KEYS:
        mol = Chem.MolFromSmiles(smiles)
        Chem.Kekulize(mol, clearAromaticFlags=True)
        rdDepictor.Compute2DCoords(mol)
        conf = mol.GetConformer()
        n = mol.GetNumAtoms()
        cx = sum(conf.GetAtomPosition(i).x for i in range(n)) / n
        cy = sum(conf.GetAtomPosition(i).y for i in range(n)) / n
        first = conf.GetAtomPosition(0)
        turn = math.pi / 2 - math.atan2(first.y - cy, first.x - cx)
        for i in range(n):
            p = conf.GetAtomPosition(i)
            x, y = p.x - cx, p.y - cy
            conf.SetAtomPosition(i, (round(x * math.cos(turn) - y * math.sin(turn), 4), round(x * math.sin(turn) + y * math.cos(turn), 4), 0.0))
        mol.SetProp("_Name", title)
        block = Chem.MolToMolBlock(mol)
        # Read the molfile back: it must be the molecule the key says it is.
        assert flat_inchi(Chem.MolFromMolBlock(block)) == flat_inchi(Chem.MolFromSmiles(smiles)), key
        # The second header line carries a program stamp that changes run to run; blank it so the file is stable.
        lines = block.split("\n")
        lines[1] = "  RDKit          2D"
        out[key] = {"inchi": flat_inchi(mol), "molfile": "\n".join(lines)}
    OUT_TEMPLATES.write_text(
        f"// GENERATED by scripts/gen_name_draw.py with RDKit {rdBase.rdkitVersion}. Do not edit; rerun the script.\n"
        "// The ring each ring key places on the board, as a molfile, with the InChI it must read back as.\n"
        'export type RingKey = "ring5" | "ring6" | "benzene";\n\n'
        "export const RING_TEMPLATES: Readonly<Record<RingKey, { readonly inchi: string; readonly molfile: string }>> = "
        + json.dumps(out, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(f"wrote {len(out)} ring templates", file=sys.stderr)


def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--offline", action="store_true")
    args.add_argument("--templates-only", action="store_true")
    parsed = args.parse_args()
    offline = parsed.offline
    write_templates()
    if parsed.templates_only:
        return

    # 1. Every legal spec, grouped by the molecule it builds; the rules pick one numbering per molecule.
    by_inchi: dict[str, list] = {}
    for spec in all_specs():
        if not legal(spec):
            continue
        mol, _ = build(spec)
        by_inchi.setdefault(flat_inchi(mol), []).append(spec)
    chosen = {inchi: min(specs, key=sort_key) for inchi, specs in by_inchi.items()}
    print(f"{len(chosen)} distinct molecules in the family", file=sys.stderr)

    # 2. OPSIN: the name must read back as the molecule.
    rows = sorted(chosen.items(), key=lambda row: (row[1][0], row[1][1], name_of(row[1])))
    names = [name_of(spec) for _, spec in rows]
    read = opsin(names)
    dropped: list[str] = []
    kept = []
    for (inchi, spec), name, back in zip(rows, names, read, strict=True):
        if back != inchi:
            dropped.append(f"- `{name}`: OPSIN reads it as {'nothing' if back is None else 'a different molecule'}")
            continue
        kept.append((inchi, spec, name))
    if len({name for _, _, name in kept}) != len(kept):
        sys.exit("two different molecules were given the same name")

    # 3. PubChem: its IUPAC name for the molecule must be this name.
    keys = {inchi: Chem.InchiToInchiKey(inchi) for inchi, _, _ in kept}
    pubchem = pubchem_names(sorted(keys.values()), offline)
    checked = []
    for inchi, spec, name in kept:
        theirs = pubchem.get(keys[inchi])
        if theirs is None:
            dropped.append(f"- `{name}`: not looked up on PubChem yet (rerun without --offline)")
        elif not theirs:
            dropped.append(f"- `{name}`: PubChem has no compound for it")
        elif name not in [t.lower() for t in theirs]:
            dropped.append(f"- `{name}`: PubChem names it `{theirs[0]}`")
        else:
            checked.append((inchi, spec, name))
    print(f"{len(checked)} pass OPSIN and PubChem; {len(dropped)} dropped", file=sys.stderr)

    # 4. Write the items and the known-structure table.
    items = []
    cases = []
    known = []
    for inchi, spec, name in checked:
        known.append({"inchi": inchi, "name": name, "spec": ts_spec(spec)})
        level = tier(spec)
        if level is None:
            continue
        mol, carbons = build(spec)
        item_id = "nd-" + name.replace(" ", "-").replace(",", "_")
        items.append(
            {
                "id": item_id,
                "name": name,
                "tier": level,
                "smiles": Chem.MolToSmiles(mol),
                "inchi": inchi,
                "spec": ts_spec(spec),
                "figure": figure(mol, carbons),
            }
        )
        # Drawings that must all grade right: other atom orders, every H drawn, and every wedge or E/Z a student might add.
        # `right` is RDKit's InChI of each; `smiles` and `molfile` are the same drawings for Indigo to read
        # (src/game/test/nameDrawIndigo.test.ts), since Indigo is what reads the board in the browser.
        drawings = set()
        written = set()
        for form in [mol, *stereo_forms(mol)]:
            drawings.add(Chem.MolToInchi(form))
            for smiles in Chem.MolToRandomSmilesVect(form, 2, randomSeed=7):
                drawings.add(Chem.MolToInchi(Chem.MolFromSmiles(smiles)))
                written.add(smiles)
        with_h = Chem.AddHs(mol)
        drawings.add(Chem.MolToInchi(with_h))
        written.add(Chem.MolToSmiles(with_h, allHsExplicit=True))
        # A molfile with the atoms in a scrambled order and the double bonds written out, as an editor saves it.
        order = list(range(mol.GetNumAtoms()))
        random.Random(len(items)).shuffle(order)
        scrambled = Chem.RenumberAtoms(mol, order)
        Chem.Kekulize(scrambled, clearAromaticFlags=True)
        rdDepictor.Compute2DCoords(scrambled)
        cases.append({"id": item_id, "right": sorted(drawings), "smiles": sorted(written), "molfile": Chem.MolToMolBlock(scrambled)})

    # Drawings that are in no table: the miss must still say something counted.
    strangers = [{"smiles": smi, "inchi": Chem.MolToInchi(Chem.MolFromSmiles(smi))} for smi in ["CCOC(C)=O", "CC(C)CC[O-]", "CCC(C)CO.O", "CCC(C)C(O)O", "ClCCCC"]]

    head = (
        f"// GENERATED by scripts/gen_name_draw.py with RDKit {rdBase.rdkitVersion}. Do not edit; rerun the script.\n"
        "// Every name was built from the same spec as its structure, read back by OPSIN, and matched to PubChem's IUPAC name.\n"
        'import type { NameDrawItem, KnownStructure } from "./types";\n\n'
    )
    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS.write_text(
        head
        + "export const NAME_DRAW_ITEMS: readonly NameDrawItem[] = "
        + json.dumps(items, separators=(",", ":"))
        + ";\n\n"
        + "export const KNOWN_STRUCTURES: readonly KnownStructure[] = "
        + json.dumps(known, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    OUT_CASES.write_text(json.dumps({"rdkit": rdBase.rdkitVersion, "cases": cases, "strangers": strangers}, separators=(",", ":")) + "\n", encoding="utf-8")
    OUT_REPORT.write_text(
        "# Draw from the name: generator report\n\n"
        f"Written by scripts/gen_name_draw.py. {len(chosen)} molecules in the family, {len(checked)} passed both checks, "
        f"{len(items)} are asked.\n\n## Dropped\n\n" + "\n".join(sorted(dropped)) + "\n",
        encoding="utf-8",
    )
    per_tier = {t: sum(1 for i in items if i["tier"] == t) for t in (1, 2, 3)}
    print(f"wrote {len(items)} items {per_tier} and {len(known)} known structures", file=sys.stderr)


if __name__ == "__main__":
    main()
