"""Which Path lessons can be watched, and what each still drawing in the Intermediates strip is called (design:
documentation/designs/reaction-lessons.md, sections 3.2, 3.3 and 9).

Writes two files:
  src/game/pathway-sheet/watchIndex.generated.ts        what the node sheet needs: is there something to watch, how
                                                        many steps, and which sandbox mechanism "Push the arrows" opens
  src/game/pathway-sheet/play/reactionPlays.generated.ts  the lazy play sheet's list, in Path order

Two sources, both already drawn by RDKit: the sandbox mechanisms (gen_mechanisms.py, linked by their pathway_nodes)
and the aldehyde and ketone wheel (gen_reaction_wheel.py, linked by WHEEL_LINKS below). No structure is made here.

What is checked with RDKit, against the lesson's own trainer steps (dumped from the game by reaction_lessons.dump.ts):
every bond change between heavy atoms in the lesson must happen in the linked mechanism too, in the same order. A
link that fails stops the script. A lesson with no drawn step of its own has nothing to compare, and is printed for
the chemist.

Names on the strip are only ever words from the reaction catalogue's `intermediates` field. RDKit decides which still
a word belongs to: the word's own pattern (PATTERNS) must be found in the molecule that step made. No match, no name.

Run:  python scripts/gen_reaction_lessons.py            (after gen_mechanisms.py or gen_reaction_wheel.py)
      python scripts/gen_reaction_lessons.py --check    (fails if a file on disk is stale)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

from rdkit import Chem, RDLogger

RDLogger.DisableLog("rdApp.*")
ROOT = Path(__file__).resolve().parent.parent
DUMP = ROOT / "scripts" / "__pycache__" / "reaction_lessons_sources.json"
SANDBOX = ROOT / "src" / "game" / "sandbox" / "mechanisms"
WHEEL = ROOT / "src" / "game" / "cards" / "wheel" / "aldehydesKetones.generated.ts"
CATALOGUE = ROOT / "documentation" / "designs" / "reaction-catalogue.json"
INDEX_OUT = ROOT / "src" / "game" / "pathway-sheet" / "watchIndex.generated.ts"
PLAYS_OUT = ROOT / "src" / "game" / "pathway-sheet" / "play" / "reactionPlays.generated.ts"

# Lesson, wheel reaction, wheel variant, wheel condition. The variant is the lesson's own substrate (methanal is an
# aldehyde, propanone a ketone).
WHEEL_LINKS = [
    ("u3-c-to-ch2", "wolff-kishner", "ketone", "base"),
    ("u7-grignard", "grignard", "aldehyde", "neutral"),
    ("u7-hydride", "hydride-reduction", "aldehyde", "neutral"),
    ("u7-hydride", "hydride-reduction", "aldehyde", "lialh4"),
    ("u7-cannizzaro", "cannizzaro", "aldehyde", "base"),
    ("u7-hydration", "hydrate", "aldehyde", "base"),
    ("u7-thioacetal", "thioacetal-raney", "ketone", "acid"),
    ("u7-imine", "imine", "aldehyde", "acid"),
    ("u7-ald-to-acid", "aldehyde-oxidation", "aldehyde", "acid"),
    ("u7-enamine", "enamine", "aldehyde", "acid"),
    ("u7-to-ch2", "wolff-kishner", "ketone", "base"),
    ("u7-bv", "baeyer-villiger", "ketone", "neutral"),
    ("u9-tautomer", "keto-enol", "ketone", "base"),
    ("u9-halo-acid", "alpha-halogenation", "ketone", "acid"),
    ("u9-haloform", "haloform", "ketone", "base"),
    ("u9-aldol", "aldol", "ketone", "base"),
    ("u9-aldol-cond", "aldol-condensation", "ketone", "base"),
]
# Where a lesson has the same reaction in acid and in base, the two keys say only that.
SHORT = {"hydrate-formaldehyde-water": "In acid", "enol-acetone-acid": "In acid"}
# Left out on purpose: u7-wittig. The lesson draws a betaine first (two steps); the wheel closes the four-membered
# ring in one. A student would meet two different mechanisms on one sheet, so a chemist picks one first.

# The catalogue's words for intermediates, and what each one looks like. A protonated C=O is not called an
# oxocarbenium here unless a second oxygen or a carbon sits on the plus, so the word never lands on the wrong still.
PATTERNS = {
    "enolate": ["[O-]-[#6]=[#6]"],
    "new enolate": ["[O-]-[#6]=[#6]"],
    "stabilised enolate": ["[O-]-[#6]=[#6]-[#6]=O"],
    "enol": ["[OX2H]-[#6]=[#6;!$(C=O)]"],
    "alkoxide": ["[O-]-[CX4]"],
    "carbocation": ["[C+;X3]"],
    "oxonium": ["[OX3+;!$(O=*)]"],
    "oxocarbenium": ["[O+]=[#6]-[O]", "[#6]-[O+]=[#6]"],
    "tetrahedral": ["[CX4]([O])([O,N,Cl])"],
    "carboxylate": ["[O-]-C=O"],
    "hemiacetal": ["[OX2H]-[CX4]-[OX2;+0]-[#6,#0]"],
    "carbinolamine": ["[NX3;+0]-[CX4]-[OX2H]"],
    "iminium": ["[N+]=[#6]"],
    "zwitterion": ["[N+;X4]-[CX4]-[O-]"],
    "hydrazone": ["[NX3;+0]-[N;+0]=[#6]"],
    "diazene": ["[#7;+0;H1]=[#7;+0]"],
    "carbanion": ["[#6-]"],
    "Criegee intermediate": ["[OX2H]-[CX4]-[OX2;+0]-[OX2]"],
    "trihalo ketone": ["O=[#6]-[CX4]([Cl,Br,I])([Cl,Br,I])[Cl,Br,I]"],
    "Michael adduct": ["O=[#6]-[CX4]-[CX4]-[CX4]-[#6]=O"],
}
SAID = {"tetrahedral": "tetrahedral intermediate"}  # the catalogue's own fuller wording, row 8.5


def fail(msg: str) -> None:
    print(msg, file=sys.stderr)
    sys.exit(1)


def ts_json(path: Path, opener: str):
    s = path.read_text(encoding="utf-8")
    return json.loads(s[s.index("= " + opener) + 2:].strip().rstrip(";"))


def mol(sp: dict) -> Chem.Mol:
    """A generated species as an RDKit molecule. An R group is a dummy atom, and written hydrogens are folded in."""
    rw = Chem.RWMol()
    at = {}
    for a in sp["atoms"]:
        atom = Chem.Atom(a["el"] if a["el"] != "*" else 0)
        atom.SetFormalCharge(a.get("charge", a.get("q", 0)))
        atom.SetNumExplicitHs(a.get("h") or 0)
        atom.SetNoImplicit(True)
        at[a["id"]] = rw.AddAtom(atom)
    order = {1: Chem.BondType.SINGLE, 2: Chem.BondType.DOUBLE, 3: Chem.BondType.TRIPLE}
    for b in sp["bonds"]:
        rw.AddBond(at[b["a"]], at[b["b"]], order[b["order"]])
    m = rw.GetMol()
    Chem.SanitizeMol(m, catchErrors=True)
    return Chem.RemoveHs(m, sanitize=False)


def bonds(species: list[dict]) -> dict:
    """Bond order by atom pair, between heavy atoms only."""
    el = {a["id"]: a["el"] for sp in species for a in sp["atoms"]}
    return {frozenset((b["a"], b["b"])): b["order"] for sp in species for b in sp["bonds"] if "H" not in (el[b["a"]], el[b["b"]])}


def changes(step: dict) -> Counter:
    """What a step does to heavy-atom bonds: (elements, order before, order after), counted. An R group reads as C, and any halogen
    as X: iodomethane and bromomethane are the same reaction."""
    f = step["from"] if isinstance(step["from"], list) else step["from"]["species"]
    t = step["to"] if isinstance(step["to"], list) else step["to"]["species"]
    alias = {"*": "C", "Cl": "X", "Br": "X", "I": "X"}
    el = {a["id"]: alias.get(a["el"], a["el"]) for sp in f + t for a in sp["atoms"]}
    was, now = bonds(f), bonds(t)
    return Counter((tuple(sorted(el[i] for i in p)), was.get(p, 0), now.get(p, 0)) for p in set(was) | set(now) if was.get(p, 0) != now.get(p, 0))


def follows(lesson: list[dict], mech: list[dict]) -> bool:
    """Every lesson step's bond changes happen in the mechanism, in the lesson's order."""
    at = 0
    for st in lesson:
        want = changes(st)
        if not want:
            continue  # a proton transfer with no other bond change: the route (acid or base) may differ
        while at < len(mech) and want - changes(mech[at]):
            at += 1
        if at == len(mech):
            return False
        at += 1
    return True


def smiles(species: list[dict]) -> set[str]:
    return {Chem.MolToSmiles(mol(sp)) for sp in species}


def main_species(step: dict) -> Chem.Mol:
    """The molecule the step made: the biggest one (heavy atoms) that an arrow touched."""
    touched = set()
    for ar in step["arrows"]:
        src, sink = ar["source"], ar["sink"]
        touched |= {src["lonePair"]} if "lonePair" in src else {f"a{n}" for n in src["bond"][1:].split("-")}
        touched |= {sink["atom"]} if "atom" in sink else set(sink["between"])
    hit = [sp for sp in step["to"]["species"] if any(a["id"] in touched for a in sp["atoms"])]
    return max((mol(sp) for sp in hit), key=lambda m: m.GetNumHeavyAtoms())


def names_for(mech_steps: list[dict], row: dict | None) -> list[str | None]:
    """The catalogue's word for each step's end but the last, or None."""
    said = "" if row is None else (row.get("mechanism") or {}).get("intermediates") or ""
    words = [w.strip() for w in re.split(r",| or ", re.sub(r"\([^)]*\)", "", said))]
    words = [w for w in words if w in PATTERNS]
    used: list[str] = []
    out: list[str | None] = []
    for st in mech_steps[:-1]:
        m = main_species(st)
        m.UpdatePropertyCache(strict=False)
        fits = [w for w in words if any(m.HasSubstructMatch(Chem.MolFromSmarts(p)) for p in PATTERNS[w])]
        fresh = [w for w in fits if w not in used]
        pick = fresh[0] if fresh else next((w for w in reversed(used) if w in fits), None)
        if pick is not None:
            used.append(pick)
            text = SAID.get(pick, pick)
            pick = text[0].upper() + text[1:]
        out.append(pick)
    return out


def main() -> None:
    npx = "npx.cmd" if sys.platform == "win32" else "npx"
    run = subprocess.run([npx, "vitest", "run", "--config", "scripts/reaction_lessons.vitest.config.ts"], cwd=ROOT, capture_output=True)
    if run.returncode != 0:
        fail("the Path dump failed:\n" + run.stdout.decode("utf-8", "replace")[-1500:])
    nodes = json.loads(DUMP.read_text(encoding="utf-8"))
    by_id = {n["id"]: n for n in nodes}
    rows = json.loads(CATALOGUE.read_text(encoding="utf-8"))["reactions"]

    plays: dict[str, list[dict]] = {}
    notes = []

    def add(node_id: str, play: dict, steps: list[dict], row: dict | None) -> None:
        node = by_id.get(node_id)
        if node is None:
            fail(f"{play['id']}: no Path node {node_id}")
        if node["role"] == "quiz":
            fail(f"{node_id}: a checkpoint is never a reaction lesson")
        if node["steps"]:
            if not follows(node["steps"], steps):
                fail(f"{node_id} and {play['id']}: the lesson's own steps are not in this mechanism")
            same = smiles(node["steps"][0]["from"]) <= smiles(steps[0]["from"]["species"])
            how = "same starting materials" if same else "same bond changes, different molecules"
        else:
            how = "the lesson draws no step, so nothing to compare"
        play = {**play, "steps": len(steps), "ends": names_for(steps, row)}
        plays.setdefault(node_id, []).append(play)
        notes.append(f"  {node_id:20} {play['source']:8} {play['id']:46} {how}; {play['ends']}")

    for path in sorted(SANDBOX.glob("u*.generated.ts"), key=lambda p: p.name):
        if ".index." in path.name:
            continue
        for m in ts_json(path, "["):
            row = next((r for r in rows if r["id"] == m.get("catalogue") or any(o["id"] == m["id"] for o in r["app"]["opens"])), None)
            for node_id in m["pathwayNodes"]:
                add(node_id, {"source": "sandbox", "id": m["id"], "label": SHORT.get(m["id"], m["name"])}, m["steps"], row)
    group = ts_json(WHEEL, "{")
    for node_id, rid, variant, cond in WHEEL_LINKS:
        rx = next(r for r in group["reactions"] if r["id"] == rid)
        mech = next(c for c in rx["variants"][variant]["mechanism"]["conditions"] if c["id"] == cond)
        row = next((r for r in rows if rid in r["app"]["wheel"]), None)
        add(node_id, {"source": "wheel", "id": f"{rid}/{variant}/{cond}", "label": mech["label"]}, mech["steps"], row)

    lessons = []
    for n in nodes:  # Path order
        if n["id"] not in plays:
            continue
        mine = plays[n["id"]]
        # The mechanism whose steps line up one for one with the lesson's own comes first; "Push the arrows" opens it.
        if n["steps"]:
            mine.sort(key=lambda p: (p["source"] != "sandbox", p["steps"] != len(n["steps"])))
        lessons.append({"node": n["id"], "title": n["title"], "plays": mine})

    head = "// GENERATED by scripts/gen_reaction_lessons.py. Do not edit; rerun the script.\n"
    index = {}
    for les in lessons:
        push = next((p["id"] for p in les["plays"] if p["source"] == "sandbox"), None)
        index[les["node"]] = {"steps": les["plays"][0]["steps"], **({"push": push} if push else {})}
    dumps = lambda v: json.dumps(v, separators=(",", ":"), ensure_ascii=False)  # noqa: E731
    files = [
        (INDEX_OUT, head + "/** The lessons with a reaction to watch: its step count, and the sandbox mechanism that draws its arrows, if there is one. */\n"
         + "export const WATCH_INDEX: Readonly<Record<string, { readonly steps: number; readonly push?: string }>> = " + dumps(index) + ";\n"),
        (PLAYS_OUT, head + 'import type { ReactionLesson } from "./playModel";\n\n/** Every lesson with a reaction to watch, in Path order. */\n'
         + "export const REACTION_LESSONS: readonly ReactionLesson[] = [\n" + "".join(f"  {dumps(les)},\n" for les in lessons) + "];\n"),
    ]
    if "--check" in sys.argv:
        for path, want in files:
            if not path.exists() or path.read_text(encoding="utf-8") != want:
                fail(f"{path.relative_to(ROOT)} is stale; rerun python scripts/gen_reaction_lessons.py")
        print("gen_reaction_lessons: up to date", file=sys.stderr)
        return
    for path, want in files:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(want, encoding="utf-8", newline="\n")
    sys.stderr.reconfigure(encoding="utf-8")
    print("\n".join(notes) + f"\n{len(lessons)} lessons can be watched", file=sys.stderr)


if __name__ == "__main__":
    main()
