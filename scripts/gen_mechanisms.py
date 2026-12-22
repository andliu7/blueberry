"""Sandbox reaction trainer, first slice: SN2, SN1, E1 and E2 (design: documentation/designs/sandbox-reaction-trainer.md,
sections 8 and 9).

Writes src/game/sandbox/mechanisms/u0.generated.ts. Nothing chemical is typed by hand here:

- every species comes from a SMILES string that RDKit sanitizes;
- every step is one grouped reaction SMARTS run on the explicit-hydrogen graph (the wheel's engine, imported from
  gen_reaction_wheel.py so there is one copy of it);
- every curved arrow is found by diffing bonds and lone pairs before and after the step (derive_arrows), so the
  template says what changes and the solver says which arrows did it;
- lone pairs come from RDKit's periodic table;
- which atoms a student may swap for each other (any of the nine H on a tert-butyl cation, either water) comes
  from RDKit's canonical ranks with ties kept;
- the partial charges (delta plus and delta minus) come from the Pauling table on polar bonds near the reaction;
- the last state of each route must contain the product the sandbox reaction table already made for that pair
  (reactions.generated.ts, from gen_sandbox_reactions.py), stereo included.

Run:  python scripts/gen_mechanisms.py          (writes the file)
      python scripts/gen_mechanisms.py --check  (fails if the file on disk is stale)

Phase 1 of the design (moving the engine into scripts/mech_engine.py) is not done: this script imports the wheel's
functions instead, so the wheel's generated file cannot move.
"""

from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

from rdkit import Chem, rdBase

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_reaction_wheel as W  # noqa: E402  (prepare, seal, combine, apply_step, graph, derive_arrows, layout, writer helpers)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "game" / "sandbox" / "mechanisms" / "u0.generated.ts"
# A few hundred bytes: which mechanism draws which reaction-table row, so Reactions mode can link to the arrows
# without loading every step of every mechanism.
INDEX_OUT = ROOT / "src" / "game" / "sandbox" / "mechanisms" / "u0.index.generated.ts"
TABLE = ROOT / "src" / "game" / "sandbox" / "reactions.generated.ts"

# ---------------------------------------------------------------------------
# Step templates (design section 9.2). Hydrogens are explicit, so a proton that moves is a mapped atom.
# ---------------------------------------------------------------------------

IONISE = "([CX4:1]-[Br:2])>>([C+:1].[Br-:2])"
ATTACK_W = "([C+:1].[#1:3]-[O+0;X2:4]-[#1:5])>>([C+0:1]-[O+:4](-[#1:3])-[#1:5])"
E1_ANY = "([C+:1]-[CX4:2]-[#1:3].[#1:5]-[O+0;X2:4]-[#1:6])>>([C+0:1]=[C:2].[#1:3]-[O+:4](-[#1:5])-[#1:6])"
# Zaitsev pin: the beta carbon must carry a carbon of its own, which picks the CH2 over the methyls.
E1_ZAI = "([C+:1]-[CX4;$(C(-[#6])-[#6]):2]-[#1:3].[#1:5]-[O+0;X2:4]-[#1:6])>>([C+0:1]=[C:2].[#1:3]-[O+:4](-[#1:5])-[#1:6])"
SN2_ACH = "([C-,O-:1].[CX4:2]-[Br:3])>>([*+0:1]-[C:2].[Br-:3])"
SN2_INV = "([C-,O-:1].[CX4@:2]-[Br:3])>>([*+0:1]-[C@@:2].[Br-:3])"
E2_ANY = "([O-:1].[#1:2]-[CX4:3]-[CX4:4]-[Br:5])>>([#1:2]-[O+0:1].[C:3]=[C:4].[Br-:5])"
E2_ZAI = "([O-:1].[#1:2]-[CX4;$(C(-[#6])-[#6]):3]-[CX4:4]-[Br:5])>>([#1:2]-[O+0:1].[C:3]=[C:4].[Br-:5])"
DEPROT = W.deprotonate_oxonium().smarts


@dataclass
class Step:
    kind: str
    smarts: str
    caption: str  # the player's line, after the step has played
    prompt: str  # the one question above the canvas while the student draws
    won_line: str | None = None


@dataclass
class Route:
    id: str
    label: str
    family: str  # chem-core MechanismRoute
    favoured: bool
    why: str
    steps: list[Step]
    product_ref: tuple[str, str]
    cause: str | None = None


@dataclass
class Fork:
    prompt: str
    routes: list[Route]


@dataclass
class Entry:
    id: str
    name: str
    long_name: str
    family: str
    title: str
    brief: str
    reactants: list[str]
    reagent_label: str
    conditions: str
    source_ref: str
    success_line: str
    product_ref: tuple[str, str]
    trunk: list[Step]
    fork: Fork | None = None
    pathway_nodes: list[str] = field(default_factory=list)
    review: str = "standard"


# ---------------------------------------------------------------------------
# The nine entries of design section 9.1. Copy: one question per step, nothing that names the answer.
# ---------------------------------------------------------------------------

SN2_STEP = "concerted_substitution"


def in_text(name: str) -> str:
    """A name inside a sentence: "Bromomethane" becomes "bromomethane"; "(R)-2-Bromobutane" keeps its locants."""
    return re.sub(r"(^|-)([A-Z])([a-z])", lambda m: m.group(1) + m.group(2).lower() + m.group(3), name)


def sn2(eid, sub_name, sub, nu_name, nu, nu_label, inv, pair, success, nodes=()):
    return Entry(
        id=eid, name="Sₙ2", long_name="Nucleophilic substitution, bimolecular", family="sn2",
        title=f"{sub_name} and {nu_name}",
        brief="One step. Push every arrow that moves.",
        reactants=[sub, nu], reagent_label=nu_label, conditions="",
        source_ref="OpenStax Organic Chemistry, 11.2 (the SN2 reaction)",
        success_line=success, product_ref=(pair, "sn2"),
        trunk=[Step(SN2_STEP, SN2_INV if inv else SN2_ACH,
                    f"{nu_name.capitalize()} attacks from the back as bromide leaves, in one step.",
                    f"Step 1 · How does {nu_name} react with {in_text(sub_name)}?")],
        pathway_nodes=list(nodes),
    )


def sn1_e1(eid, favoured, sub_name, sub, pair, zaitsev):
    """Entries 3 to 6: ionise, then a fork at the cation. SN1 (25 C) favours capture; E1 (heat) favours losing H+."""
    sn1 = favoured == "sn1"
    capture = Route(
        id="capture", label="Capture by water", family="sn1", favoured=sn1,
        why=("Water is a weak base and a willing nucleophile, and without heat it reaches the empty carbon faster than it takes a proton."
             if sn1 else "Water can still capture the cation, but heat favours losing a proton, which makes two particles from one."),
        cause=None if sn1 else "substitution_not_favoured_under_conditions",
        steps=[
            Step("nucleophilic_attack", ATTACK_W, "A water lone pair bonds to the empty carbon, so the oxygen carries the plus.",
                 "", won_line="Water is on, and its oxygen now carries the plus."),
            Step("proton_transfer", DEPROT, "A second water takes H⁺ off the O⁺, leaving the alcohol.",
                 "Step 3 · How does the O⁺ lose its charge?"),
        ],
        product_ref=(pair, "sn1"),
    )
    e1 = Route(
        id="e1", label="Lose a proton, E1", family="e1", favoured=not sn1,
        why=("Heat favours elimination, and water is base enough to take an H from a carbon next to the cation."
             if not sn1 else "Losing a proton is a real exit, and the one heat pushes toward. Without heat, water captures faster than it takes a proton."),
        cause=None if not sn1 else "elimination_not_favoured_under_conditions",
        steps=[Step("proton_transfer", E1_ZAI if zaitsev else E1_ANY,
                    "Water takes an H from a carbon next to the cation, and that C-H pair becomes the new C=C.", "")],
        product_ref=(pair, "e1"),
    )
    if sn1:
        success = "Ionise, capture, deprotonate: three steps, with the cation waiting between them. The last proton transfer gives the alcohol."
    elif zaitsev:
        success = "Water took the H from the CH₂, so the more substituted alkene forms (Zaitsev)."
    else:
        success = "Ionise, then lose a proton next door: the C=C forms where the cation was."
    return Entry(
        id=eid,
        name="Sₙ1" if sn1 else "E1",
        long_name="Nucleophilic substitution, unimolecular" if sn1 else "Elimination, unimolecular",
        family=favoured,
        title=f"{sub_name} in water{'' if sn1 else ', heated'}",
        brief="Push each step, one at a time. The next waits until you draw it.",
        reactants=[sub, "O", "O"], reagent_label="H₂O",
        conditions="H₂O, 25 °C" if sn1 else "H₂O, heat",
        source_ref="OpenStax Organic Chemistry, 11.4 (the SN1 reaction)" if sn1 else "OpenStax Organic Chemistry, 11.10 (the E1 reaction)",
        success_line=success, product_ref=(pair, favoured),
        trunk=[Step("leaving_group_departure", IONISE, "The C-Br pair leaves with bromine, and the carbon is left with a plus.",
                    "Step 1 · In water alone, what happens first?",
                    won_line="Bromine left with the pair. The cation waits for you.")],
        fork=Fork(prompt="Step 2 · The cation has two ways out. Which one does water take here?",
                  routes=[capture, e1] if sn1 else [e1, capture]),
    )


def e2(eid, sub_name, sub, base_name, base, base_label, pair, zaitsev, success):
    return Entry(
        id=eid, name="E2", long_name="Elimination, bimolecular", family="e2",
        title=f"{sub_name} and {base_name}",
        brief="A strong base, one step. Push every arrow that moves.",
        reactants=[sub, base], reagent_label=base_label, conditions="",
        source_ref="OpenStax Organic Chemistry, 11.7 and 11.8 (Zaitsev's rule, the E2 reaction)",
        success_line=success, product_ref=(pair, "e2"),
        trunk=[Step("concerted_elimination", E2_ZAI if zaitsev else E2_ANY,
                    "The base takes an H, that C-H pair becomes the C=C, and bromide leaves, all at once.",
                    f"Step 1 · How does {base_name} react with {in_text(sub_name)}?")],
    )


ENTRIES = [
    sn2("sn2-bromomethane-hydroxide", "Bromomethane", "CBr", "hydroxide", "[OH-]", "NaOH", False, "bromomethane~hydroxide",
        "One step, two arrows: the C-O bond forms as the C-Br bond breaks, and bromide leaves with the pair."),
    sn2("sn2-2-bromobutane-cyanide", "(R)-2-Bromobutane", "C[C@@H](Br)CC", "cyanide", "[C-]#N", "NaCN", True, "2-bromobutane~cyanide",
        "One step from the back side: the carbon turns inside out, so R goes in and S comes out. Turn the model to see it."),
    sn1_e1("sn1-tert-butyl-bromide-water", "sn1", "tert-Butyl bromide", "CC(C)(C)Br", "tert-butyl-bromide~water", False),
    sn1_e1("sn1-2-bromo-2-methylbutane-water", "sn1", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "2-bromo-2-methylbutane~water", True),
    sn1_e1("e1-tert-butyl-bromide-water", "e1", "tert-Butyl bromide", "CC(C)(C)Br", "tert-butyl-bromide~water", False),
    sn1_e1("e1-2-bromo-2-methylbutane-water", "e1", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "2-bromo-2-methylbutane~water", True),
    e2("e2-2-bromopropane-hydroxide", "2-Bromopropane", "CC(C)Br", "hydroxide", "[OH-]", "NaOH", "2-bromopropane~hydroxide", False,
       "One step, three arrows: the H, the C=C and the bromide all move together. That is E2."),
    e2("e2-2-bromo-2-methylbutane-methoxide", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "methoxide", "C[O-]", "NaOCH₃",
       "2-bromo-2-methylbutane~methoxide", True,
       "The base took the H from the CH₂, so the more substituted alkene forms (Zaitsev)."),
    sn2("sn2-bromomethane-methoxide", "Bromomethane", "CBr", "methoxide", "C[O-]", "NaOCH₃", False, "bromomethane~methoxide",
        "One step, two arrows: the C-O bond forms as the C-Br bond breaks. That is the Williamson ether synthesis.",
        nodes=["u5-williamson"]),
]

# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

STEP_KINDS = {"concerted_substitution", "concerted_elimination", "leaving_group_departure", "nucleophilic_attack", "proton_transfer"}
CAUSES = {"substitution_not_favoured_under_conditions", "elimination_not_favoured_under_conditions"}
POLAR_MIN = 0.4  # Pauling difference marked with delta signs (C-Br at 0.41 is marked, C-H at 0.35 is not)


def fail(msg: str) -> None:
    raise SystemExit(f"gen_mechanisms: {msg}")


def text(s: str, where: str) -> str:
    if "--" in s or "—" in s:
        fail(f"{where}: no em dashes or double hyphens in student text")
    if re.search(r"\bnot\b[^.]*\bbut\b", s):
        fail(f"{where}: no 'not X but Y' turns in student text")
    return W.text_ok(s, where)


def product_table() -> dict:
    raw = TABLE.read_text(encoding="utf-8")
    body = raw[raw.index("= ") + 2: raw.rstrip().rindex(";")]
    return json.loads(body)


def table_products(table: dict, pair: str, family: str) -> list[str]:
    species = {s["id"]: s for s in table["species"]}
    row = next((p for p in table["pairs"] if p["id"] == pair), None)
    if row is None:
        fail(f"product table has no pair {pair}")
    out = next((o for o in row["outcomes"] if o["family"] == family), None)
    if out is None:
        fail(f"product table pair {pair} has no {family} outcome")
    return [Chem.MolToSmiles(Chem.MolFromSmiles(species[p["species"]]["smiles"])) for p in out["products"]]


# ---------------------------------------------------------------------------
# Running a path
# ---------------------------------------------------------------------------

def start_state(entry: Entry) -> Chem.Mol:
    state, nxt = None, 1
    for smi in entry.reactants:
        m, nxt = W.prepare(W.mol(smi), nxt)
        state = m if state is None else W.combine(state, m)
    return W.seal(state)


def run(state: Chem.Mol, steps: list[Step], where: str) -> tuple[list[tuple], Chem.Mol]:
    runs = []
    for k, st in enumerate(steps):
        sw = f"{where} step {k + 1}"
        if st.kind not in STEP_KINDS:
            fail(f"{sw}: unknown step kind {st.kind}")
        before = state
        after = W.apply_step(before, st.smarts, sw)
        lp0, b0 = W.graph(before)
        lp1, b1 = W.graph(after)
        if sorted(lp0) != sorted(lp1):
            fail(f"{sw}: atoms not conserved")
        if sum(a.GetFormalCharge() for a in before.GetAtoms()) != sum(a.GetFormalCharge() for a in after.GetAtoms()):
            fail(f"{sw}: charge not conserved")
        arrows = W.derive_arrows(lp0, b0, lp1, b1, sw, False)
        runs.append((st, before, after, arrows))
        state = after
    return runs, state


def end_check(state: Chem.Mol, want: list[str], where: str) -> None:
    frags = set()
    for f in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False):
        fm = Chem.RemoveHs(W.frag_mol(state, f))
        Chem.AssignStereochemistry(fm, cleanIt=True, force=True)
        frags.add(Chem.MolToSmiles(fm))
    if want[0] not in frags:
        fail(f"{where}: the mechanism ends at {sorted(frags)}, the product table says {want[0]}")


def heavy_id(m: Chem.Mol) -> dict[int, Chem.Atom]:
    return {W.mapno(a): a for a in m.GetAtoms()}


def shown_hydrogens(all_runs: list[tuple]) -> set[int]:
    """Which H atoms are drawn as atoms (every other H is written into its atom's label or left implicit, as skeletal
    structures do). Drawing only the H that moves would point at the answer, so for every H an arrow moves, every H a
    student could take instead is drawn too: all H on its own atom and on every other neighbour of the atom it ends
    up bonded through (the other beta carbons of an elimination). The carbon an Sn2 turns inside out also shows its H,
    so the umbrella flip can be seen. The symmetry classes then grade equivalent H as the same answer."""
    out: set[int] = set()

    def hs(atom: Chem.Atom) -> set[int]:
        return {W.mapno(n) for n in atom.GetNeighbors() if n.GetAtomicNum() == 1}

    for _st, before, after, arrows in all_runs:
        atoms = heavy_id(before)
        hit = W.arrow_atoms(arrows)
        heavy_hit = {i for i in hit if atoms[i].GetAtomicNum() > 1}
        for i in hit:
            a = atoms[i]
            if a.GetAtomicNum() != 1:
                continue
            x = a.GetNeighbors()[0]
            out |= hs(x)
            for y in x.GetNeighbors():
                if W.mapno(y) in heavy_hit:
                    for z in y.GetNeighbors():
                        if z.GetAtomicNum() > 1:
                            out |= hs(z)
        _lp0, b0 = W.graph(before)
        _lp1, b1 = W.graph(after)
        for i in heavy_hit:
            if atoms[i].GetSymbol() != "C":
                continue
            mine = [k for k in set(b0) | set(b1) if i in k]
            loses = any(b1.get(k, 0) < b0.get(k, 0) for k in mine)
            gains = any(b1.get(k, 0) > b0.get(k, 0) for k in mine)
            if loses and gains and all(b1.get(k, 0) <= 1 for k in mine):
                out |= hs(atoms[i])
    return out


def symmetry(m: Chem.Mol, shown: set[int]) -> dict[str, int]:
    ranks = list(Chem.CanonicalRankAtoms(m, breakTies=False, includeChirality=True))
    out = {}
    for a in m.GetAtoms():
        if a.GetAtomicNum() == 1 and W.mapno(a) not in shown:
            continue
        out[f"a{W.mapno(a)}"] = ranks[a.GetIdx()]
    return out


def polar_marks(m: Chem.Mol, near: set[int]) -> list[dict]:
    """Polar bonds between two uncharged atoms, with an atom no more than one bond from an atom the path's arrows touch."""
    atoms = heavy_id(m)
    reach = set(near)
    for i in near:
        reach |= {W.mapno(n) for n in atoms[i].GetNeighbors()}
    out = []
    for b in m.GetBonds():
        a1, a2 = b.GetBeginAtom(), b.GetEndAtom()
        if a1.GetFormalCharge() or a2.GetFormalCharge():
            continue
        x, y = W.mapno(a1), W.mapno(a2)
        if x not in reach and y not in reach:
            continue
        e1, e2 = W.PAULING.get(a1.GetSymbol()), W.PAULING.get(a2.GetSymbol())
        if e1 is None or e2 is None or abs(e1 - e2) < POLAR_MIN:
            continue
        pos, neg = (x, y) if e1 < e2 else (y, x)
        lo, hi = sorted((x, y))
        out.append({"bond": f"b{lo}-{hi}", "pos": f"a{pos}", "neg": f"a{neg}"})
    out.sort(key=lambda r: r["bond"])
    return out


def wedge_cip(m: Chem.Mol, shown: set[int], pos: dict, centre: int, other: int, kind: str) -> str | None:
    """The CIP label RDKit reads off the drawing: the drawn atoms at their 2-D places, every other bond plain, and one
    wedge (or hash) from the centre to `other`. None when RDKit sees no stereocentre there (a flat or straight-on draw)."""
    disp = W.display_mol(m, shown)
    rw = Chem.RWMol(disp)
    for a in rw.GetAtoms():
        a.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
        a.SetNoImplicit(False)
    idx = {W.mapno(a): a.GetIdx() for a in rw.GetAtoms()}
    ci, oi = idx[centre], idx[other]
    rw.RemoveBond(ci, oi)
    rw.AddBond(ci, oi, Chem.BondType.SINGLE)
    rw.GetBondBetweenAtoms(ci, oi).SetBondDir(Chem.BondDir.BEGINWEDGE if kind == "wedge" else Chem.BondDir.BEGINDASH)
    conf = Chem.Conformer(rw.GetNumAtoms())
    for a in rw.GetAtoms():
        x, y = pos[W.mapno(a)]
        conf.SetAtomPosition(a.GetIdx(), (x, y, 0.0))
    out = rw.GetMol()
    out.UpdatePropertyCache(strict=False)
    Chem.GetSymmSSSR(out)
    out.RemoveAllConformers()
    out.AddConformer(conf, assignId=True)
    Chem.AssignChiralTypesFromBondDirs(out)
    Chem.AssignStereochemistry(out, cleanIt=True, force=True)
    a = out.GetAtomWithIdx(ci)
    return a.GetProp("_CIPCode") if a.HasProp("_CIPCode") else None


def mark_stereo(m: Chem.Mol, species: list[dict], shown: set[int], pos: dict, arrowed: set[int], where: str) -> None:
    """One wedge or hash per stereocentre, so an SN2 inversion reads on the page (owner, 17 Dec 2026). RDKit picks it:
    the drawing's 2-D places plus the candidate wedge must give the centre's own CIP label, and the other kind the
    opposite one. Never on an H (stereoRule.ts): the bond goes to a heavy neighbour, one no arrow touches first, so the
    same bond carries it before and after the step."""
    full = Chem.Mol(m)
    full.UpdatePropertyCache(strict=False)
    Chem.AssignStereochemistry(full, cleanIt=True, force=True)
    bonds = {b["id"]: b for sp in species for b in sp["bonds"]}
    for c in full.GetAtoms():
        if not c.HasProp("_CIPCode"):
            continue
        cid, want = W.mapno(c), c.GetProp("_CIPCode")
        flip = {"R": "S", "S": "R"}[want]
        heavy = sorted((n for n in c.GetNeighbors() if n.GetAtomicNum() > 1), key=lambda n: (W.mapno(n) in arrowed, W.mapno(n)))
        for n in heavy:
            nid = W.mapno(n)
            got = {k: wedge_cip(m, shown, pos, cid, nid, k) for k in ("wedge", "hash")}
            kind = next((k for k, v in got.items() if v == want), None)
            other = "hash" if kind == "wedge" else "wedge"
            if kind is None or got[other] != flip:
                continue
            bond = bonds[f"b{min(cid, nid)}-{max(cid, nid)}"]
            bond["stereo"] = kind
            bond["stereoFrom"] = f"a{cid}"
            break
        else:
            fail(f"{where}: no wedge or hash on a heavy bond gives centre a{cid} its {want}")


def lay_out(runs: list[tuple], shown: set[int], pos: dict, near: set[int], where: str) -> tuple[list[dict], dict]:
    """The wheel's layout: CoordGen for the first state, then each fragment glides onto where it was."""
    out = []
    for k, (st, before, after, arrows) in enumerate(runs):
        disp0 = W.display_mol(before, shown)
        pos0 = W.free_layout(disp0) if not pos else W.glide_layout(disp0, pos)
        if pos:
            pos0 = {i: pos.get(i, p) for i, p in pos0.items()}
        else:
            pos0 = W.pre_associate(before, after, pos0, shown)
        pos1 = W.glide_layout(W.display_mol(after, shown), pos0)
        hit = W.arrow_atoms(arrows)
        from_species = W.gen_species(before, shown, pos0, hit)
        to_species = W.gen_species(after, shown, pos1, hit)
        mark_stereo(before, from_species, shown, pos0, hit, f"{where} step {k + 1} start")
        mark_stereo(after, to_species, shown, pos1, hit, f"{where} step {k + 1} end")
        out.append({
            "kind": st.kind,
            "caption": text(st.caption, f"{where} step {k + 1} caption"),
            "from": {"species": from_species},
            "to": {"species": to_species},
            "arrows": arrows,
            "symmetry": symmetry(before, shown),
            "polar": polar_marks(before, near),
            "_step": st,
        })
        pos = pos1
    return out, pos


def finish(rows: list[dict], prefix: str, first_index: int) -> list[dict]:
    done = []
    for n, row in enumerate(rows):
        st: Step = row.pop("_step")
        row = {"id": f"{prefix}-{first_index + n + 1}", **row}
        if st.prompt:
            row["prompt"] = text(st.prompt, f"{row['id']} prompt")
        if st.won_line:
            row["wonLine"] = text(st.won_line, f"{row['id']} won line")
        done.append(row)
    return done


def build(entry: Entry, table: dict) -> dict:
    where = entry.id
    start = start_state(entry)
    trunk_runs, after_trunk = run(start, entry.trunk, f"{where} trunk")
    route_runs: dict[str, tuple[list, Chem.Mol]] = {}
    if entry.fork is not None:
        fav = [r for r in entry.fork.routes if r.favoured]
        if len(fav) != 1:
            fail(f"{where}: a fork needs exactly one favoured route")
        for r in entry.fork.routes:
            if not r.favoured and r.cause not in CAUSES:
                fail(f"{where} route {r.id}: an unfavoured route names a known cause")
            runs, end = run(after_trunk, r.steps, f"{where} route {r.id}")
            end_check(end, table_products(table, *r.product_ref), f"{where} route {r.id}")
            route_runs[r.id] = (runs, end)
    else:
        end_check(after_trunk, table_products(table, *entry.product_ref), where)

    all_runs = trunk_runs + [x for runs, _ in route_runs.values() for x in runs]
    shown = shown_hydrogens(all_runs)
    # Equivalent atoms look the same: if one water shows its H, every water does.
    ranks = list(Chem.CanonicalRankAtoms(start, breakTies=False))
    shown_on = {ranks[n.GetIdx()] for a in start.GetAtoms() if W.mapno(a) in shown for n in a.GetNeighbors()}
    for a in start.GetAtoms():
        if a.GetAtomicNum() > 1 and ranks[a.GetIdx()] in shown_on:
            shown |= {W.mapno(n) for n in a.GetNeighbors() if n.GetAtomicNum() == 1}
    near = set()
    for _st, _b, _a, arrows in all_runs:
        near |= W.arrow_atoms(arrows)

    trunk_rows, pos = lay_out(trunk_runs, shown, {}, near, where)
    steps = finish(trunk_rows, "s", 0)
    if entry.fork is not None:
        fav = next(r for r in entry.fork.routes if r.favoured)
        laid = {}
        for r in entry.fork.routes:
            rows, _ = lay_out(route_runs[r.id][0], shown, dict(pos), near, f"{where} route {r.id}")
            laid[r.id] = finish(rows, r.id, len(steps))
        fav_rows = laid[fav.id]
        fork = {
            "prompt": text(entry.fork.prompt, f"{where} fork prompt"),
            "conditions": entry.conditions,
            "routes": [],
        }
        for r in entry.fork.routes:
            route = {
                "id": r.id,
                "label": text(r.label, f"{where} route label"),
                "route": r.family,
                "favoured": r.favoured,
                "why": text(r.why, f"{where} route {r.id} why"),
                "step": laid[r.id][0],
            }
            if r.cause:
                route["cause"] = r.cause
            fork["routes"].append(route)
        first = dict(fav_rows[0])
        first["fork"] = fork
        steps.append(first)
        steps += fav_rows[1:]
    if not steps[0].get("prompt"):
        fail(f"{where}: step 1 needs its question")
    for s in steps:
        if "fork" not in s and not s.get("prompt"):
            fail(f"{where} {s['id']}: every step outside a fork asks its question")

    out = {
        "id": entry.id,
        "name": entry.name,
        "longName": entry.long_name,
        "family": entry.family,
        "title": text(entry.title, f"{where} title"),
        "brief": text(entry.brief, f"{where} brief"),
        "reagentLabel": entry.reagent_label,
        "conditions": entry.conditions,
        "successLine": text(entry.success_line, f"{where} success"),
        "productRef": {"pair": entry.product_ref[0], "family": entry.product_ref[1]},
        "pathwayNodes": entry.pathway_nodes,
        "sourceRef": entry.source_ref,
        "review": entry.review,
        "steps": steps,
    }
    if not re.search(r"\d", entry.source_ref):
        fail(f"{where}: source_ref must name a section")
    if entry.review == "unsure":
        fail(f"{where}: an unsure mechanism is not shipped")
    return out


def render_index() -> str:
    rows = [{"id": e.id, "pair": e.product_ref[0], "family": e.product_ref[1]} for e in ENTRIES]
    return (
        "// GENERATED by scripts/gen_mechanisms.py. Do not edit; rerun the script.\n"
        + "/** Which sandbox mechanism draws the arrows for a reaction-table pair and outcome family. */\n"
        + "export const MECHANISM_INDEX_U0: readonly { readonly id: string; readonly pair: string; readonly family: string }[] = "
        + json.dumps(rows, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    )


def render() -> str:
    table = product_table()
    ids = [e.id for e in ENTRIES]
    if len(set(ids)) != len(ids):
        fail("duplicate entry ids")
    body = [build(e, table) for e in ENTRIES]
    return (
        "// GENERATED by scripts/gen_mechanisms.py with RDKit " + rdBase.rdkitVersion + ". Do not edit; rerun the script.\n"
        + 'import type { SandboxMechanism } from "../mechanismTypes";\n\n'
        + "export const MECHANISMS_U0: readonly SandboxMechanism[] = "
        + json.dumps(body, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    )


def main() -> None:
    text_out = render()
    index_out = render_index()
    if "--check" in sys.argv:
        for path, want in ((OUT, text_out), (INDEX_OUT, index_out)):
            old = path.read_text(encoding="utf-8") if path.exists() else ""
            if old != want:
                fail(f"{path.relative_to(ROOT)} is stale; rerun python scripts/gen_mechanisms.py")
        print("gen_mechanisms: up to date", file=sys.stderr)
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text_out, encoding="utf-8")
    INDEX_OUT.write_text(index_out, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(ENTRIES)} entries, {len(text_out) // 1024} KB", file=sys.stderr)


if __name__ == "__main__":
    main()
