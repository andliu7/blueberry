"""The list behind reaction search's Lessons group and the Reactions shelf (design:
documentation/designs/reaction-lessons.md, sections 4 and 5.2).

Writes two files, both loaded only with the search page:
  src/game/tabs/search/lessonIndex.generated.ts    one row per reaction lesson: names, reagents, what it links to
  src/game/tabs/search/lessonThumbs.generated.ts   the small drawing of the starting materials for each row

A lesson gets a row when the game links it to a reaction, in this order:
  1. it has a reaction to watch (watchIndex.generated.ts), so its names and reagents are that reaction's;
  2. the reaction catalogue says the lesson, or the trainer entry it plays, shows one of its rows;
  3. LINKS below names its catalogue row, for lessons written after the catalogue was built;
  4. NAMED below, for a named reaction with a lesson and no catalogue row. The row shows its title and nothing else.
A sandbox mechanism that belongs to no lesson gets a row that opens the sandbox. The Orgo I ones share a row per
family (SN2, SN1, E1, E2).

No chemistry is typed here. Names and reagents are copied from the mechanisms, the reaction wheel and the catalogue;
the drawings are the sandbox list's own, or the catalogue's starting materials laid out by RDKit.

Run:  python scripts/gen_lesson_index.py            (last, after gen_mechanisms.py and gen_reaction_lessons.py)
      python scripts/gen_lesson_index.py --check    (fails if a file on disk is stale)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem

RDLogger.DisableLog("rdApp.*")
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts" / "__pycache__"
CATALOGUE = ROOT / "documentation" / "designs" / "reaction-catalogue.json"
OUT_DIR = ROOT / "src" / "game" / "tabs" / "search"
INDEX_OUT = OUT_DIR / "lessonIndex.generated.ts"
THUMBS_OUT = OUT_DIR / "lessonThumbs.generated.ts"

# Lessons the catalogue does not list yet, and the row each one teaches (matched on the lesson's own title).
LINKS = {
    "u1-hx-dienes": ["1.1"],
    "u1-x2": ["1.2"],
    "u1-da": ["1.4"],
    "u5-pinacol": ["5.8"],
    "u8-hvz": ["8.3"],
    "u9-stork": ["9.15"],
    "u10-direct-alk": ["10.2"],
    "u10-hofmann-e": ["10.8"],
    "u10-gabriel": ["10.4"],
    "u10-azide": ["10.5"],
    "u10-hofmann-r": ["10.7"],
    "u10-curtius": ["10.13"],
    "u10-nitro-red": ["3.9"],
    "u10-azo": ["10.12"],
    "u10-acyl-protect": ["10.9"],
    "u12-da": ["1.4"],
}
# Lessons that teach more than the reaction their trainer draws, read off each lesson's own line on the Path
# (pathwayMap.ts: "Clemmensen, Wolff-Kishner, thioacetal/Raney Ni"). These rows make it findable, and nothing else.
ALSO = {
    "u3-c-to-ch2": ["3.11"],
    "u5-oxidation": ["5.10"],
    "u5-roh-rx": ["5.3", "5.4"],
    "u7-grignard": ["7.3"],
    "u7-to-ch2": ["3.11", "7.21"],
    "u8-acylcl-all": ["8.8", "8.9"],
    "u8-lialh4": ["8.19", "8.24"],
    "u8-nitrile": ["8.16", "8.17"],
}
# Named reactions with a lesson and no catalogue row: findable by their own title.
NAMED = [
    "u1-ied", "u9-directed", "u5-sharpless", "u7-mpv", "u7-hwe", "u8-steglich", "u8-carboxylate-alk", "u8-diazomethane", "u8-kolbe-e",
    "u8-hunsdiecker", "u8-weinreb", "u9-mannich", "u9-knoevenagel", "u9-reformatsky", "u10-cope", "u12-22",
    "u12-electro", "u12-cope", "u12-15h",
]
# The catalogue ties the trainer entry to a row that is not this lesson's reaction. The lesson keeps its title only.
#   u9-halo-base: the lesson is halogenation in base, the row (9.3) is halogenation in acid.
#   u7-to-ch2: the wheel's Wolff-Kishner is on two rows, and 7.18 is only its first half (the hydrazone).
NOT_THIS_ROW = {("u9-halo-base", "9.3"), ("u7-to-ch2", "7.18")}
# A lesson about reading the products of a reaction that has its own lesson beside it.
NOT_A_REACTION = {"u1-da-3d"}

ORGO_ONE = "Orgo I review"
# Words in a reagent line that are not reagents.
NOT_REAGENTS = {"EWG", "C", "°C", "SN1", "SN2", "E1", "E2", "Pyrrole", "Pyridine", "LA", "R", "N", "H", "pH", "Lewis", "Hofmann", "Raney", "Kinetic"}
SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def fail(msg: str) -> None:
    raise SystemExit(f"gen_lesson_index: {msg}")


def plain(s: str) -> str:
    """Subscripts and superscripts as ordinary characters."""
    return unicodedata.normalize("NFKD", s.replace("″", "").replace("′", "")).replace("−", "-")


def reagent_tokens(text: str) -> list[str]:
    """The reagents a line names, as a student would type each one: "1. LDA, -78 C  2. CH3I" gives LDA and CH3I."""
    out = []
    for raw in re.split(r"[\s,;]+", plain(text)):
        t = raw.strip(".:")
        if t.startswith("(") and not re.match(r"\([A-Z][^)]*\)\d", t):  # keep (COCl)2, open up "(or"
            t = t[1:]
        if t.count(")") > t.count("("):
            t = t.rstrip(")")
        if t.startswith("-"):  # "-H2O" is water taken away
            continue
        t = re.sub(r"\((l|aq|g|s)\)$", "", t)
        if not re.search(r"[A-Z]", t) or t in NOT_REAGENTS or re.fullmatch(r"[\d.\-]+", t):
            if t.lower() != "pyridine":
                continue
        if t not in out:
            out.append(t)
    return out


def pretty(text: str) -> str | None:
    """The catalogue's reagent line, first choice only, with its numbers lowered. None when it is a sentence."""
    s = re.sub(r"\s*\((?:this example|kinetic|dilute|from |methyl |aldehyde |or )[^)]*\)", "", text.split(";")[0]).strip()
    if s.startswith("none") or "EWG" in s or len(s) > 44:
        return None
    s = re.sub(r"(?<=[A-Za-z)])\d+", lambda m: m.group().translate(SUB), s)
    s = re.sub(r"(?<=[A-Za-z₀-₉])\+(?=[\s,)]|$)", "⁺", s)
    s = re.sub(r"(?<=[A-Za-z₀-₉])-(?=[\s,)]|$)", "⁻", s)
    return s.replace("-78 C", "−78 °C").replace("5 C", "5 °C")


def line_of(m: dict) -> str:
    """The reagent line of a mechanism, without its short label when the conditions already name everything in it."""
    return m["conditions"] if set(reagent_tokens(m["reagentLabel"])) <= set(reagent_tokens(m["conditions"])) and m["conditions"] else m["line"]


def tidy_name(name: str, tokens: list[str]) -> str:
    """The catalogue's name without a bracket that only lists reagents or a degree: those are searched as reagents."""
    def keep(m: re.Match) -> str:
        inside = m.group(1)
        return "" if "degree" in inside or any(t in tokens for t in reagent_tokens(inside)) else m.group()
    return re.sub(r"\s*\(([^)]*)\)", keep, name).strip()


def state_of(row: dict) -> dict | None:
    """The row's starting materials that hold carbon, laid out by RDKit, in the player's own shape."""
    species = []
    n = 0
    for smi in row["reactants"]:
        m = Chem.MolFromSmiles(smi)
        if m is None:
            fail(f"catalogue row {row['id']}: RDKit cannot read {smi}")
        if not any(a.GetAtomicNum() == 6 for a in m.GetAtoms()) or smi in [s["smiles"] for s in species]:
            continue
        Chem.Kekulize(m, clearAromaticFlags=True)
        AllChem.Compute2DCoords(m, canonOrient=True, bondLength=1.0)
        conf = m.GetConformer()
        Chem.WedgeMolBonds(m, conf)
        table = Chem.GetPeriodicTable()
        atoms = []
        for a in m.GetAtoms():
            used = sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds()) + a.GetTotalNumHs()
            metal = a.GetSymbol() in ("Mg", "Cu", "Li")
            atoms.append({
                "id": f"a{n + a.GetIdx()}", "el": a.GetSymbol(), "charge": a.GetFormalCharge(),
                "lonePairs": 0 if metal else (table.GetNOuterElecs(a.GetAtomicNum()) - used - a.GetFormalCharge()) // 2,
                "h": a.GetTotalNumHs(), "x": conf.GetAtomPosition(a.GetIdx()).x, "y": conf.GetAtomPosition(a.GetIdx()).y,
            })
        bonds = []
        for b in m.GetBonds():
            i, j = sorted((n + b.GetBeginAtomIdx(), n + b.GetEndAtomIdx()))
            wedge = {Chem.BondDir.BEGINWEDGE: "wedge", Chem.BondDir.BEGINDASH: "hash"}.get(b.GetBondDir())
            bonds.append({"id": f"b{i}-{j}", "a": f"a{i}", "b": f"a{j}", "order": int(b.GetBondTypeAsDouble()),
                          **({"stereo": wedge, "stereoFrom": f"a{n + b.GetBeginAtomIdx()}"} if wedge else {})})
        species.append({"smiles": smi, "id": f"s{len(species)}", "atoms": atoms, "bonds": bonds})
        n += m.GetNumAtoms()
    # The starting material comes first in every row. When the partner is a big reagent (the ylide's three rings), the
    # pair is unreadable at this size, so only the starting material is drawn.
    if sum(len(s["atoms"]) for s in species) > 14:
        species = species[:1]
    return {"species": [{k: v for k, v in s.items() if k != "smiles"} for s in species]} if species else None


def main() -> None:
    book = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    rows = book["reactions"]
    group_name = {g["id"]: g["label"].lower() for g in book["functional_groups"]}
    by_row = {r["id"]: r for r in rows}
    CACHE.mkdir(exist_ok=True)
    states = {r["id"]: s for r in rows if (s := state_of(r)) is not None}
    (CACHE / "lesson_index_states.json").write_text(json.dumps(states), encoding="utf-8")
    npx = "npx.cmd" if sys.platform == "win32" else "npx"
    run = subprocess.run([npx, "vitest", "run", "--config", "scripts/lesson_index.vitest.config.ts"], cwd=ROOT, capture_output=True)
    if run.returncode != 0:
        fail("the dump failed:\n" + run.stdout.decode("utf-8", "replace")[-1500:] + run.stderr.decode("utf-8", "replace")[-1500:])
    src = json.loads((CACHE / "lesson_index_sources.json").read_text(encoding="utf-8"))
    nodes = {n["id"]: n for n in src["nodes"]}
    mechs = {m["id"]: m for m in src["mechanisms"]}
    wheel = {w["id"]: w for w in src["wheel"]}
    lessons = {x["node"]: x for x in src["lessons"]}

    for m in src["mechanisms"]:
        if m["catalogue"] is not None and m["catalogue"] not in by_row:
            fail(f"{m['id']}: no catalogue row {m['catalogue']}")
    for node in [*LINKS, *ALSO, *NAMED]:
        if node not in nodes or nodes[node]["play"] is None:
            fail(f"{node} is not a lesson that can be played")
    for want in [*LINKS.values(), *ALSO.values()]:
        for rid in want:
            if rid not in by_row:
                fail(f"no catalogue row {rid}")

    def row_of(key: str, unit: str, title: str, cats: list[str], names: list[str], lines: list[str], shown: str | None, **more) -> dict:
        catalogue = [by_row[c] for c in cats]
        tokens = []
        for line in [*lines, *(r["reagents"] for r in catalogue)]:
            tokens += [t for t in reagent_tokens(line) if t not in tokens]
        said = []
        for name in [*names, *(tidy_name(r["name"], tokens) for r in catalogue)]:
            if plain(name).lower() not in [plain(x).lower() for x in [title, *said]]:
                said.append(name)
        groups = sorted({group_name[g] for r in catalogue for g in r["functional_group_in"] + r["functional_group_out"]})
        return {"id": key, "unit": unit, "title": title, **more, "reagents": shown or "", "names": said, "tokens": tokens, "classes": groups, "catalogue": cats}

    out: list[dict] = []
    thumbs: dict[str, dict] = {}
    notes = []

    # Orgo I: one row per family, opening its first reaction in the sandbox.
    families: dict[str, list[dict]] = {}
    for m in src["mechanisms"]:
        if m["unit"] == 0:
            families.setdefault(m["family"], []).append(m)
    loose = [[m] for m in src["mechanisms"] if m["unit"] > 0 and not m["nodes"]]
    for group in [*families.values(), *loose]:
        first = group[0]
        ids = {m["id"] for m in group}
        cats = [r["id"] for r in rows if ids & set(r["app"]["sandbox_mechanism_ids"])] or sorted({m["catalogue"] for m in group if m["catalogue"]})
        steps = {m["steps"] for m in group}
        key = first["family"] if first["unit"] == 0 else first["id"]
        key = f"sandbox-{key}"
        out.append(row_of(key, f"u{first['unit']}", first["name"], cats, [first["longName"]], [m["line"] for m in group],
                          first["longName"] if first["unit"] == 0 else line_of(first),
                          node=None, steps=steps.pop() if len(steps) == 1 else None, mechs=[m["id"] for m in group]))
        thumbs[key] = first["thumb"]

    for n in src["nodes"]:  # Path order
        nid = n["id"]
        if n["role"] == "quiz" or nid in NOT_A_REACTION or n["play"] is None and nid not in src["watch"]:
            continue
        plays = lessons[nid]["plays"] if nid in src["watch"] else []
        names, lines, cats, mine = [], [], [], []
        shown = None
        for p in plays:
            if p["source"] == "sandbox":
                m = mechs[p["id"]]
                mine.append(m["id"])
                names.append(m["name"])
                lines.append(m["line"])
                shown = shown or line_of(m)
                cats += [m["catalogue"]] if m["catalogue"] else []
            else:
                w = wheel[p["id"]]
                names.append(w["name"])
                lines += [*w["short"], *w["reagents"]]
                shown = shown or ("  " if w["short"][0].startswith("1.") else ", ").join(w["short"])
                hit = [r["id"] for r in rows if p["id"].split("/")[0] in r["app"]["wheel"] and (nid, r["id"]) not in NOT_THIS_ROW]
                cats += [r for r in hit if by_row[r]["unit"] == n["unit"][1:]] or hit
        if nid in LINKS and not cats:
            cats = list(LINKS[nid])
        if not cats:
            entry = (n["play"] or {}).get("id")
            cats = [r["id"] for r in rows if nid in r["app"]["lesson_beat"]
                    or any(o["exact"] and o["id"] == entry and entry in r["app"]["trainer"] for o in r["app"]["opens"])]
            cats = [c for c in cats if (nid, c) not in NOT_THIS_ROW]
        cats = list(dict.fromkeys([*cats, *ALSO.get(nid, [])]))
        tied = any((nid, c) in NOT_THIS_ROW for c in by_row)
        if not plays and not cats and nid not in NAMED and not tied:
            continue
        if shown is None and cats:
            shown = pretty(by_row[cats[0]]["reagents"])
        out.append(row_of(nid, n["unit"], n["title"], cats, list(dict.fromkeys(names)), lines, shown,
                          node=nid, steps=src["watch"].get(nid, {}).get("steps"), mechs=mine))
        if plays:
            first = (mechs if plays[0]["source"] == "sandbox" else wheel)[plays[0]["id"]]
            thumbs[nid] = src["catalogueThumbs"][cats[0]] if first.get("late") and cats and cats[0] in src["catalogueThumbs"] else first["thumb"]
        elif cats and cats[0] in src["catalogueThumbs"]:
            thumbs[nid] = src["catalogueThumbs"][cats[0]]
        else:
            notes.append(f"  no drawing: {nid} ({n['title']})")

    for r in out:
        r["drawn"] = r["id"] in thumbs
    order = {"u0": -1, **{u["id"]: i for i, u in enumerate(src["units"])}}
    out.sort(key=lambda r: order[r["unit"]])  # stable, so Path order holds inside a unit and sandbox rows lead it
    used = {r["unit"] for r in out}
    titles = [{"id": "u0", "label": "Orgo I", "title": ORGO_ONE}] + [
        {"id": u["id"], "label": u["title"].split(" · ")[0], "title": u["title"].split(" · ", 1)[-1]} for u in src["units"]]
    titles = [t for t in titles if t["id"] in used]

    dumps = lambda v: json.dumps(v, separators=(",", ":"), ensure_ascii=False)  # noqa: E731
    head = "// GENERATED by scripts/gen_lesson_index.py. Do not edit; rerun the script.\n"
    files = [
        (INDEX_OUT, head + 'import type { LessonRow, LessonUnit } from "./lessonSearch";\n\n/** The units that hold a reaction lesson, in course order. */\n'
         + "export const LESSON_UNITS: readonly LessonUnit[] = " + dumps(titles) + ";\n\n/** Every reaction lesson, in Path order. */\n"
         + "export const LESSON_ROWS: readonly LessonRow[] = [\n" + "".join(f"  {dumps(r)},\n" for r in out) + "];\n"),
        (THUMBS_OUT, head + 'import type { PackedScene } from "./lessonThumb";\n\n/** The starting materials of each row, by row id. */\n'
         + "export const LESSON_THUMBS: Readonly<Record<string, PackedScene>> = {\n" + "".join(f"  {dumps(k)}:{dumps(v)},\n" for k, v in thumbs.items()) + "};\n"),
    ]
    if "--check" in sys.argv:
        for path, want in files:
            if not path.exists() or path.read_text(encoding="utf-8") != want:
                fail(f"{path.relative_to(ROOT)} is stale; rerun python scripts/gen_lesson_index.py")
        print("gen_lesson_index: up to date", file=sys.stderr)
        return
    for path, want in files:
        path.write_text(want, encoding="utf-8", newline="\n")
    sys.stderr.reconfigure(encoding="utf-8")
    print("\n".join(notes) + f"\n{len(out)} rows, {sum(1 for r in out if r['node'] in src['watch'])} can be watched", file=sys.stderr)


if __name__ == "__main__":
    main()
