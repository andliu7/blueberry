"""
Make the lesson molecules the sandbox can open: "From your lessons".

Owner, 13 Dec 2026: "for sandbox the top suggestions should be ones that they
recently saw in their lessons or cards". The sandbox's own set is 16 fixed
molecules (scripts/gen_stereo_set.py). This script adds the molecules a student
has actually met: the structures in each lesson's intro picture.

What it reads
  src/game/content/intro/lessonIntroScheme.generated.ts
      Written by scripts/gen_lesson_intro.py. One line per lesson, JSON after
      the lesson id; each drawn structure is a part {k:"mol", smi:<canonical
      SMILES>}. Read as written, so this script shows exactly the molecules the
      intro shows and needs no vitest dump of its own.
  src/game/guide/u*Guide.figures.ts
      Written by scripts/guide_uN.py. Every drawn structure there carries the
      caption the guide prints under it. That caption is the only place a name
      can come from (see NAMES below).

What it writes, all under src/game/sandbox/lessonSet/
  u1.generated.ts ... u13.generated.ts
      One file per unit, each a list of StereoMolecule rows built by
      gen_stereo_set.build(): the same RDKit 3-D coordinates, wedges, CIP
      labels and checked priority walk as the fixed set. The page imports one
      of these only when a student opens a molecule from that unit.
  index.generated.ts
      Small, loaded with the sandbox page: which molecules each lesson shows,
      and for each molecule its chip name and the unit file that holds it.

A molecule is written once. If two lessons show it, both lessons point at the
one row, kept in the file of the first unit (in path order) that shows it. If
it is already one of the 16 fixed molecules, the lesson points at the fixed id
and nothing is built.

Skipped, each one printed with its reason
  * fewer than 4 heavy atoms (water, HBr, methanol: reagents, nothing to turn)
  * ions and salts (a net charge, or more than one fragment) and radicals
  * anything RDKit cannot embed in 3-D, and anything gen_stereo_set.build()
    stops on (its priority walk must agree with RDKit's CIP labeller, so a
    molecule that needs a rule the walk does not teach never reaches a student)
  * anything whose build runs past BUILD_SECONDS or whose row is over
    MAX_ROW_KB. Both have one cause: the teaching walk in gen_stereo_set.py
    gives every empty spot three empty spots of its own at each step out, so
    a molecule whose ties are only broken far from the atom makes a walk (and
    a row) that triples per step. Each molecule is built in its own Python
    process so a runaway one can be stopped without stopping the run.

NAMES. Nothing is named from memory. A molecule gets a name only when
  1. a guide caption in the repo is drawn under that exact structure, and
  2. OPSIN reads that caption back as that exact structure (canonical SMILES
     equal, stereo included).
Step 2 is what tells a chemical name ("Benzaldehyde") from a role caption
("Br at the shifted end"). R and S descriptors are then dropped from the shown
name, because the sandbox asks the student for R or S and the title must not
give it away; the label a student checks against still comes from RDKit.
Everything else is labelled with its molecular formula, computed by RDKit.

Run from the repo root:  PYTHONIOENCODING=utf-8 python scripts/gen_sandbox_lessons.py
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from rdkit import Chem, RDLogger, rdBase
from rdkit.Chem import Descriptors, rdMolDescriptors

import gen_stereo_set as fixed_set

ROOT = Path(__file__).resolve().parent.parent
SCHEMES = ROOT / "src" / "game" / "content" / "intro" / "lessonIntroScheme.generated.ts"
GUIDES = ROOT / "src" / "game" / "guide"
OUT_DIR = ROOT / "src" / "game" / "sandbox" / "lessonSet"
INDEX = OUT_DIR / "index.generated.ts"

# Below this many heavy atoms a structure is a reagent, not something to study in 3-D.
MIN_HEAVY = 4
# The longest one molecule's build may run, and the largest row it may write.
# The fixed set's rows average under 8 kB; a row far past that is a runaway walk.
BUILD_SECONDS = 45
MAX_ROW_KB = 40
# How many molecules are built at once (each in its own process).
WORKERS = 6

SUBSCRIPT = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def canon(smiles: str) -> str | None:
    """RDKit's canonical SMILES, or None when RDKit cannot read the input."""
    mol = Chem.MolFromSmiles(smiles)
    return Chem.MolToSmiles(mol) if mol is not None else None


def lesson_pictures() -> list[tuple[str, list[str]]]:
    """(lesson id, the SMILES its intro picture draws), in path order as the scheme file lists them."""
    text = SCHEMES.read_text(encoding="utf-8")
    out: list[tuple[str, list[str]]] = []
    for found in re.finditer(r'^  "([^"]+)": (\{.*\}),$', text, re.M):
        scheme = json.loads(found.group(2))
        out.append((found.group(1), [part["smi"] for part in scheme["parts"] if part["k"] == "mol"]))
    if not out:
        sys.exit(f"no lesson schemes read from {SCHEMES.name}; has its layout changed?")
    return out


def guide_captions() -> dict[str, list[str]]:
    """Canonical SMILES -> every caption a unit guide prints under that structure (name candidates)."""
    captions: dict[str, list[str]] = {}
    for path in sorted(GUIDES.glob("u*Guide.figures.ts")):
        found = re.search(r"Record<string, GuideExample>> = (\{.*\});\s*$", path.read_text(encoding="utf-8"), re.S)
        if not found:
            sys.exit(f"cannot read {path.name}")
        for example in json.loads(found.group(1)).values():
            for panel in example["panels"]:
                if panel["kind"] != "mol" or not panel.get("name"):
                    continue
                key = canon(panel["smiles"])
                if key is None:
                    continue
                # guide_kit.named() prints "Name: note"; the part before the colon is the name.
                for candidate in (panel["name"], panel["name"].split(":")[0].strip()):
                    if candidate not in captions.setdefault(key, []):
                        captions[key].append(candidate)
    return captions


def opsin(names: list[str]) -> list[str | None]:
    """What OPSIN reads each name as, canonical; None when it cannot. Runs in a
    private folder because py2opsin writes a temp file where it stands (the
    same care scripts/guide_kit.py takes)."""
    if not names:
        return []
    from py2opsin import py2opsin

    here = os.getcwd()
    os.chdir(tempfile.mkdtemp(prefix="sandbox_lessons_opsin_"))
    try:
        got = py2opsin(names)
    finally:
        os.chdir(here)
    got = list(got) if isinstance(got, list) else [got]
    return [canon(smiles) if smiles else None for smiles in got]


def without_hand(name: str) -> str:
    """The name with its R and S descriptors taken out: "(2R,3E)-x" becomes
    "(3E)-x", "(S)-x" becomes "x". E and Z stay; the sandbox never asks those."""

    def trim(group: re.Match[str]) -> str:
        kept = [token for token in group.group(1).split(",") if not re.fullmatch(r"\d*[RSrs]", token.strip())]
        return f"({','.join(kept)}){group.group(2)}" if kept else ""

    out = re.sub(r"\(((?:\d*[RSEZrs])(?:,\d*[RSEZrs])*)\)(-?)", trim, name)
    return out[:1].upper() + out[1:] if name[:1].isupper() else out


def checked_names(wanted: list[str], captions: dict[str, list[str]]) -> dict[str, str]:
    """Canonical SMILES -> a name, for each structure that has a guide caption OPSIN reads back as it."""
    # py2opsin hands OPSIN a file in the machine's own code page, so a caption with
    # a Greek letter or a degree sign cannot be asked; those are role captions anyway.
    asked = [(smiles, caption) for smiles in wanted for caption in captions.get(smiles, []) if caption.isascii()]
    read = opsin([caption for _, caption in asked])
    if len(read) != len(asked):
        sys.exit(f"OPSIN answered {len(read)} of {len(asked)} names; cannot pair them up")
    names: dict[str, str] = {}
    for (smiles, caption), got in zip(asked, read):
        if got == smiles and smiles not in names:
            names[smiles] = without_hand(caption)
    return names


def formula(mol: Chem.Mol) -> str:
    """RDKit's molecular formula with the counts as subscripts, the fallback chip label."""
    return rdMolDescriptors.CalcMolFormula(mol).translate(SUBSCRIPT)


def skip_reason(mol: Chem.Mol) -> str | None:
    """Why this structure is left out before any 3-D work, or None to build it."""
    if len(Chem.GetMolFrags(mol)) > 1:
        return "a salt or a pair (more than one fragment)"
    if Chem.GetFormalCharge(mol) != 0:
        return "an ion (net charge)"
    if Descriptors.NumRadicalElectrons(mol) != 0:
        return "a radical"
    if mol.GetNumHeavyAtoms() < MIN_HEAVY:
        return f"fewer than {MIN_HEAVY} heavy atoms"
    return None


def unit_of(lesson_id: str) -> str:
    """ "u13-fischer" -> "u13". Lesson ids start with their unit."""
    return lesson_id.split("-")[0]


def write_ts(path: Path, text: str) -> None:
    """Write through a temp file and a rename, so a crash never leaves half a file."""
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def build_one(mid: str, smiles: str) -> tuple[dict | None, str]:
    """Build one molecule's row in a separate Python process: (row, "") or (None, why not).

    The child is this same script run with --build-one; it prints the row as
    JSON. A child still running after BUILD_SECONDS is killed."""
    try:
        done = subprocess.run(
            [sys.executable, str(Path(__file__).resolve()), "--build-one", mid, smiles],
            capture_output=True, text=True, encoding="utf-8", timeout=BUILD_SECONDS,
            cwd=Path(__file__).resolve().parent,
        )
    except subprocess.TimeoutExpired:
        return None, f"build ran past {BUILD_SECONDS} s (runaway priority walk)"
    if done.returncode != 0:
        said = (done.stderr.strip().splitlines() or ["no message"])[-1]
        return None, said
    if len(done.stdout.encode("utf-8")) > MAX_ROW_KB * 1024:
        return None, f"row is {len(done.stdout.encode('utf-8')) / 1024:.0f} kB, over {MAX_ROW_KB} kB (runaway priority walk)"
    return json.loads(done.stdout), ""


def child_build(mid: str, smiles: str) -> None:
    """The --build-one child: print the row gen_stereo_set.build() makes, or stop with its message."""
    RDLogger.DisableLog("rdApp.*")
    # The name is filled in by the parent, which knows it; argv is no place for subscripts.
    sys.stdout.write(json.dumps(fixed_set.build(mid, "", smiles), separators=(",", ":")))


def main() -> None:
    RDLogger.DisableLog("rdApp.warning")
    pictures = lesson_pictures()
    captions = guide_captions()

    # The fixed 16, by canonical SMILES, so a lesson that shows one points at it.
    fixed_ids: dict[str, str] = {}
    for mid, _name, smiles in fixed_set.MOLECULES:
        fixed_ids.setdefault(canon(smiles), mid)

    # Pass 1: decide, for every distinct structure, whether it is built and where it lives.
    home: dict[str, str] = {}  # canonical SMILES -> unit whose file holds it
    skipped: dict[str, str] = {}  # canonical SMILES -> reason
    for lesson_id, smiles_list in pictures:
        for raw in smiles_list:
            smiles = canon(raw)
            if smiles is None:
                sys.exit(f"{lesson_id}: RDKit cannot parse {raw}")
            if smiles in fixed_ids or smiles in home or smiles in skipped:
                continue
            reason = skip_reason(Chem.MolFromSmiles(smiles))
            if reason is not None:
                skipped[smiles] = reason
                print(f"skip  {lesson_id:28s} {smiles:40s} {reason}")
            else:
                home[smiles] = unit_of(lesson_id)

    names = checked_names(list(home), captions)

    # Pass 2: build each one with the fixed set's own builder. It stops (SystemExit)
    # on anything it will not vouch for; here that is a skip, not a failed run.
    rows: dict[str, dict] = {}
    wanted = list(home)
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        built = list(pool.map(lambda smiles: build_one("les-" + hashlib.sha1(smiles.encode()).hexdigest()[:8], smiles), wanted))
    for smiles, (row, why_not) in zip(wanted, built):
        if row is None:
            skipped[smiles] = why_not
            print(f"skip  {home[smiles]:28s} {smiles:40s} not built: {why_not}")
            continue
        row["name"] = names.get(smiles) or formula(Chem.MolFromSmiles(smiles))
        rows[smiles] = row
    ids = [row["id"] for row in rows.values()]
    if len(set(ids)) != len(ids):
        sys.exit("two molecules were given the same id; lengthen the hash")

    # One file per unit.
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    units: dict[str, list[dict]] = {}
    for smiles, row in rows.items():
        units.setdefault(home[smiles], []).append(row)
    header = f"// GENERATED by scripts/gen_sandbox_lessons.py with RDKit {rdBase.rdkitVersion}. Do not edit; rerun the script.\n"
    written = set()
    for unit, unit_rows in units.items():
        path = OUT_DIR / f"{unit}.generated.ts"
        write_ts(
            path,
            header
            + 'import type { StereoMolecule } from "../stereoTypes";\n\n'
            + "export const LESSON_SET: readonly StereoMolecule[] = "
            + json.dumps(unit_rows, separators=(",", ":"), ensure_ascii=False)
            + ";\n",
        )
        written.add(path.name)
    # A unit file from an earlier run that no longer holds anything would be a stale chunk.
    for stale in OUT_DIR.glob("u*.generated.ts"):
        if stale.name not in written:
            stale.unlink()

    # The index: lesson -> molecule ids (fixed ids included), and id -> name and unit.
    lessons: dict[str, list[str]] = {}
    for lesson_id, smiles_list in pictures:
        seen: list[str] = []
        for raw in smiles_list:
            smiles = canon(raw)
            mid = fixed_ids.get(smiles) or (rows[smiles]["id"] if smiles in rows else None)
            if mid is not None and mid not in seen:
                seen.append(mid)
        if seen:
            lessons[lesson_id] = seen
    molecules = {row["id"]: {"name": row["name"], "unit": home[smiles]} for smiles, row in rows.items()}
    write_ts(
        INDEX,
        header
        + "// Which molecules each lesson's intro picture shows, and where each one's 3-D data lives.\n"
        + "// An id that is not in LESSON_MOLECULES is one of the fixed set (stereoSet.generated.ts).\n\n"
        + "/** Molecule id -> its chip name and the unit file (lessonSet/<unit>.generated.ts) that holds it. */\n"
        + "export const LESSON_MOLECULES: Readonly<Record<string, { readonly name: string; readonly unit: string }>> = "
        + json.dumps(molecules, separators=(",", ":"), ensure_ascii=False)
        + ";\n\n"
        + "/** Lesson id -> the molecule ids its intro picture shows, in drawing order. */\n"
        + "export const LESSON_PICTURE_MOLECULES: Readonly<Record<string, readonly string[]>> = "
        + json.dumps(lessons, separators=(",", ":"), ensure_ascii=False)
        + ";\n",
    )

    # Report.
    named = sum(1 for smiles in rows if smiles in names)
    print()
    for unit, unit_rows in units.items():
        size = (OUT_DIR / f"{unit}.generated.ts").stat().st_size
        real = sum(1 for smiles, row in rows.items() if home[smiles] == unit and smiles in names)
        print(f"{unit:5s} {len(unit_rows):3d} molecules ({real} named)  {size / 1024:7.1f} kB")
    in_fixed = sorted({mid for seen in lessons.values() for mid in seen if mid not in molecules})
    print(f"total {len(rows)} molecules in {len(units)} unit files; {named} with an OPSIN-checked guide name, {len(rows) - named} labelled by formula")
    print(f"skipped {len(skipped)}; lessons with at least one molecule: {len(lessons)} of {len(pictures)}; fixed-set molecules a lesson shows: {in_fixed or 'none'}")
    print(f"index {INDEX.stat().st_size / 1024:.1f} kB")


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "--build-one":
        child_build(sys.argv[2], sys.argv[3])
    else:
        main()
