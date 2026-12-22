"""Checks that the owner's stereo rule keeps every centre's R or S.

src/game/onboarding/stereoRule.ts, at draw time, takes any wedge or dash that
ends on an H off it (the H goes implicit) and puts a wedge or dash on one of
the centre's heavy bonds instead. This script rebuilds every figure as a
molecule from its drawn 2-D coordinates and wedges, once as authored (the H
as an explicit atom) and once as drawn, and compares the CIP label RDKit
gives every atom. Any difference fails, and so does any wedge or dash left
ending on an H.

    python scripts/check_stereo_rule.py

It runs scripts/stereo_rule.dump.ts under vitest first, to read the
game's TypeScript figures. Element symbols are read loosely from the labels
(an "OH" is O, a "CO_2CH_3" is C); both readings use the same rule, so a
loose reading can hide a centre from the check but cannot make one disagree.
"""
from __future__ import annotations

import collections
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import rdCIPLabeler

RDLogger.DisableLog("rdApp.*")
ROOT = Path(__file__).resolve().parent.parent
PT = Chem.GetPeriodicTable()
SAME_ATOM = 0.6


def element(text: str) -> str:
    t = re.sub(r"[_^{}+\-]", "", text)
    if t == "H":
        return "H"
    if t.startswith("H") and len(t) > 1:
        t = t[1:].lstrip("0123456789")
    m = re.match(r"[A-Z][a-z]?", t)
    if m:
        try:
            if PT.GetAtomicNumber(m.group(0)) > 0:
                return m.group(0)
        except Exception:
            pass
        if m.group(0)[0] in "CNOSPFI":
            return m.group(0)[0]
    return "C"


def label_centre(label: dict) -> tuple[float, float]:
    size = label.get("size", 15)
    width = len(re.sub(r"[_^{}]", "", label["t"])) * 0.6 * size
    anchor = label.get("anchor", "middle")
    x = label["x"] + width / 2 if anchor == "start" else label["x"] - width / 2 if anchor == "end" else label["x"]
    return x, label["y"] - size * 0.35


def cip_labels(fig: dict) -> tuple[dict[tuple[float, float], str] | None, int]:
    """CIP label per atom position, read by RDKit from the drawn coordinates and wedges,
    and how many wedge or dash bonds end on an H."""
    bonds = [b for b in fig.get("bonds", []) if not b.get("arrow")]
    labels = [l for l in fig.get("labels", []) if l.get("tone") != "number"]
    atoms: list[list] = []

    def find(p: tuple[float, float]) -> int:
        for i, a in enumerate(atoms):
            if math.hypot(a[0] - p[0], a[1] - p[1]) < SAME_ATOM:
                return i
        atoms.append([p[0], p[1], "C"])
        return len(atoms) - 1

    ends = [(find((b["x1"], b["y1"])), find((b["x2"], b["y2"]))) for b in bonds]
    degree = collections.Counter(i for e in ends for i in e)
    lengths = sorted(math.hypot(b["x2"] - b["x1"], b["y2"] - b["y1"]) for b in bonds) or [15.0]
    typical = lengths[len(lengths) // 2]
    # A bond stops short of its letter, so a free end near a label is that label's atom;
    # two free ends near one label (an epoxide O) are the same atom.
    merged: dict[int, int] = {}
    owner: dict[int, int] = {}
    for i, a in enumerate(atoms):
        if degree[i] != 1:
            continue
        best = None
        for j, label in enumerate(labels):
            cx, cy = label_centre(label)
            d = math.hypot(cx - a[0], cy - a[1])
            if d < typical and (best is None or d < best[0]):
                best = (d, j)
        if best is not None:
            if best[1] in owner:
                merged[i] = owner[best[1]]
            else:
                owner[best[1]] = i
                a[2] = element(labels[best[1]]["t"])
    stereo_to_h = sum(
        1 for b, (u, v) in zip(bonds, ends)
        if b.get("stereo") and atoms[merged.get(v, v)][2] == "H"
    )

    keep = [i for i in range(len(atoms)) if i not in merged]
    index = {i: k + 1 for k, i in enumerate(keep)}
    for i, j in merged.items():
        index[i] = index[j]
    lines, seen = [], set()
    for b, (u, v) in zip(bonds, ends):
        pair = frozenset((index[u], index[v]))
        if index[u] == index[v] or pair in seen:
            continue
        seen.add(pair)
        stereo = {"wedge": 1, "hash": 6}.get(b.get("stereo"), 0)
        lines.append(f"{index[u]:>3}{index[v]:>3}{b.get('order', 1):>3}{stereo:>3}")
    block = ["", "  stereo-partners", "", f"{len(keep):>3}{len(lines):>3}  0  0  0  0  0  0  0  0999 V2000"]
    for i in keep:
        x, y, el = atoms[i]
        # SVG y grows down; the molfile's grows up.
        block.append(f"{x / 10:>10.4f}{-y / 10:>10.4f}{0:>10.4f} {el:<3} 0  0  0  0  0  0  0  0  0  0  0  0")
    block += lines + ["M  END"]
    mol = Chem.MolFromMolBlock("\n".join(block), sanitize=False, removeHs=False)
    if mol is None:
        return None, stereo_to_h
    mol.UpdatePropertyCache(strict=False)
    Chem.AssignChiralTypesFromBondDirs(mol)
    Chem.AssignStereochemistry(mol, cleanIt=True, force=True)
    try:
        Chem.SanitizeMol(mol, Chem.SanitizeFlags.SANITIZE_ALL ^ Chem.SanitizeFlags.SANITIZE_PROPERTIES)
        rdCIPLabeler.AssignCIPLabels(mol)
    except Exception:
        return None, stereo_to_h
    return {
        (round(atoms[keep[a.GetIdx()]][0], 1), round(atoms[keep[a.GetIdx()]][1], 1)): a.GetProp("_CIPCode")
        for a in mol.GetAtoms()
        if a.HasProp("_CIPCode")
    }, stereo_to_h


def main() -> int:
    tally: collections.Counter = collections.Counter()
    with tempfile.TemporaryDirectory() as tmp:
        dump = Path(tmp) / "stereo_rule.json"
        npx = "npx.cmd" if os.name == "nt" else "npx"
        subprocess.run(
            [npx, "vitest", "run", "--config", "scripts/stereo_rule.vitest.config.ts"],
            cwd=ROOT, check=True, env={**os.environ, "STEREO_DUMP": str(dump)}, stdout=subprocess.DEVNULL,
        )
        figures = json.loads(dump.read_text(encoding="utf-8"))

    problems = []
    for entry in figures:
        if not entry["centres"]:
            continue
        tally["figures"] += 1
        tally["drawn centres"] += len(entry["centres"])
        tally["centres moved"] += sum(1 for c in entry["centres"] if c["moved"])
        tally["centres stuck"] += sum(1 for c in entry["centres"] if c.get("stuck"))
        before, on_h_before = cip_labels(entry["fig"])
        after, on_h_after = cip_labels(entry["after"])
        tally["wedges on H, authored"] += on_h_before
        tally["wedges on H, drawn"] += on_h_after
        if before is None or after is None:
            problems.append(f"{entry['where']}: RDKit could not read the drawing")
            continue
        tally["centres compared"] += len(before)
        for at, label in before.items():
            if after.get(at) != label:
                problems.append(f"{entry['where']} @ {at}: {label} before, {after.get(at)} after")
        for at, label in after.items():
            if at not in before:
                problems.append(f"{entry['where']} @ {at}: new stereocentre {label}")
    if tally["wedges on H, drawn"]:
        problems.append(f"{tally['wedges on H, drawn']} wedge or dash bond(s) still end on an H")
    print(", ".join(f"{k} {v}" for k, v in tally.items()))
    for line in problems:
        print("  " + line)
    print("OK: every R and S is unchanged" if not problems else f"FAILED: {len(problems)} difference(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
