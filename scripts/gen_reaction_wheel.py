"""
Derive the reaction wheel's data (gauntlet 3 Dec 2026, pieces A1 and A2).

Owner rule: derive, never assert. Every structure the wheel or its mechanism
player shows a student is made HERE by RDKit and written to
src/game/cards/wheel/aldehydesKetones.generated.ts. That file is generated; do
not edit it, change this script and rerun:

    PYTHONIOENCODING=utf-8 python scripts/gen_reaction_wheel.py

What is derived, and how
  * Spokes (A1). Each reaction is a reaction SMARTS run with RDKit on the
    general substrate (R, R', R'' are RDKit dummy atoms [1*], [2*], [3*]; Ph is
    [9*]; a halogen drawn as X is [7*]) and on the general reagent. The first
    product template is the product, the rest are byproducts (water, N2, Ph3P=O).
    "No reaction" is derived too: the template finds nothing on that substrate.
  * The derivation check. Every template is run again on a concrete model
    (R = CH3, R' = CH2CH3, R'' = CH3, Ph = phenyl, X = Br) and its product must
    equal the general product with the same substitution. Where the reaction
    drill (gen_reaction_drill.py) has the family, its own template (imported,
    not copied) is run on the same concrete substrate and must agree. Where
    src/data/reactions.ts has the row, the template run on the row's reactants
    must give the row's product (the drill's pin, same rule).
  * Mechanisms (A2). The one hand judgement per step is a mapped reaction SMARTS
    (STEPS below, for the owner to read). RDKit runs it on the previous state,
    with every hydrogen as an explicit atom so a proton can be followed. The
    curved arrows are NOT typed: the script diffs bond orders and lone pairs
    between the two states and finds the one set of 1-4 two-electron arrows that
    explains the change (a lone pair can only go into a bond from its own atom;
    a bond can only go to one of its atoms or into a bond that shares an atom).
    A step whose change no arrows explain, or two arrow sets explain (outside a
    pericyclic step), stops the script.
  * Resonance (A2). For each charged intermediate the script pushes electrons
    by four written moves (lone pair into a neighbouring pi bond, lone pair into
    an electron-poor neighbour, a pi bond onto its positive or P/S end, a pi bond
    into a neighbouring cation), keeps the forms RDKit sanitizes and that give no
    C, N or O more than 8 electrons, and ranks them by RULES (octets, then no
    C=P/C=S pi bond, then fewest charges, then the negative charge on the more
    electronegative atom). Traps are generated beside them and marked "none":
    the form with 10 electrons on C (a lone pair pushed into a carbon that has
    four bonds) and, where a step asks for it, the tautomer RDKit's
    TautomerEnumerator gives (an H moved, so it is a different molecule).
  * Coordinates. Each state is laid out by RDKit (CoordGen); each fragment of
    the next state is then rotated and moved onto where its atoms were, so atoms
    glide between steps. Bond length 1, y up.

The gate (a failure stops the script): everything sanitizes; the derivation
checks and pins agree; every product differs from its reactant; atoms and charge
are conserved in every step; arrows explain every step; every intermediate's
resonance set has exactly one major form or a stated tie; every student string
passes the text rules (no em dash, no "not X but Y", short).
"""

from __future__ import annotations

import itertools
import json
import math
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdDepictor
from rdkit.Chem.MolStandardize import rdMolStandardize

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_reaction_drill as drill  # noqa: E402  (drawn(), curriculum rows, the drill's Unit 7/9 templates)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "game" / "cards" / "wheel" / "aldehydesKetones.generated.ts"

rdBase.DisableLog("rdApp.warning")
rdBase.DisableLog("rdApp.error")

PT = Chem.GetPeriodicTable()

# Dummy-atom isotope -> the label the drawing writes, and the concrete group used for the derivation check.
R_LABEL = {1: "R", 2: "R′", 3: "R″", 9: "Ph", 7: "X"}
CONCRETE = {1: "C", 2: "CC", 3: "C", 9: "c1ccccc1", 7: "Br"}

# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def mol(smi: str) -> Chem.Mol:
    m = Chem.MolFromSmiles(smi)
    if m is None:
        raise SystemExit(f"bad SMILES {smi}")
    return m


def canon(m: Chem.Mol) -> str:
    return Chem.MolToSmiles(Chem.RemoveHs(m))


def flat(m: Chem.Mol) -> str:
    c = Chem.Mol(Chem.RemoveHs(m))
    Chem.RemoveStereochemistry(c)
    return Chem.MolToSmiles(c)


def concrete(m: Chem.Mol) -> Chem.Mol:
    """Swap every dummy atom for its concrete group (the derivation check's model)."""
    out = Chem.Mol(m)
    for iso, smi in CONCRETE.items():
        q = Chem.MolFromSmarts(f"[{iso}#0]")
        if out.HasSubstructMatch(q):
            out = Chem.ReplaceSubstructs(out, q, mol(smi), replaceAll=True)[0]
    Chem.SanitizeMol(out)
    return mol(Chem.MolToSmiles(out))


def run_template(template: str, reactants: list[Chem.Mol]) -> list[list[Chem.Mol]]:
    """Every distinct outcome (a list of product molecules), RDKit sanitized, de-duplicated."""
    rxn = AllChem.ReactionFromSmarts(template)
    if rxn.GetNumReactantTemplates() != len(reactants):
        raise SystemExit(f"template wants {rxn.GetNumReactantTemplates()} reactants: {template}")
    seen: dict[str, list[Chem.Mol]] = {}
    for ps in rxn.RunReactants(tuple(reactants)):
        try:
            pieces = [drill.gsr.fix_h(p) for p in ps]
            pieces = [mol(Chem.MolToSmiles(p)) for p in pieces]
        except Exception:  # noqa: BLE001  (a product RDKit will not sanitize is no product)
            continue
        key = ".".join(canon(p) for p in pieces)
        seen.setdefault(key, pieces)
    return list(seen.values())


TEXT_BANNED = [("—", "em dash"), (" -- ", "double hyphen")]


def text_ok(s: str, where: str, limit: int = 150) -> str:
    for bad, why in TEXT_BANNED:
        if bad in s:
            raise SystemExit(f"text rule ({why}) in {where}: {s}")
    if re.search(r"\bnot\b[^.]*\bbut\b", s, re.I):
        raise SystemExit(f"text rule (not X but Y) in {where}: {s}")
    if len(s) > limit:
        raise SystemExit(f"text rule (over {limit} characters) in {where}: {s}")
    return s


# ---------------------------------------------------------------------------
# Drawings (A1): the drill's drawn(), plus the R labels and a real InChI
# ---------------------------------------------------------------------------

MOLS: dict[str, dict] = {}


def wheel_mol(m: Chem.Mol) -> str:
    sid = drill.drawn(Chem.MolToSmiles(m))
    if sid not in MOLS:
        row = dict(next(r for r in drill.SPECIES.values() if r["id"] == sid))
        base = mol(row["smiles"])
        labels = {}
        for i, a in enumerate(base.GetAtoms()):
            if a.GetAtomicNum() == 0:
                labels[str(i)] = R_LABEL[a.GetIsotope()]
        # drawn() lays out the same canonical SMILES, so atom order matches.
        if labels:
            row["rLabels"] = labels
            row["inchi"] = Chem.MolToInchi(concrete(base))
            row["mirrorInchi"] = None
        MOLS[sid] = row
    return sid


# ---------------------------------------------------------------------------
# The reaction table (A1)
# ---------------------------------------------------------------------------

CO = "[C;!$(C-[#7,#8,#16]):1]=[O:2]"  # an aldehyde or ketone C=O, never an acid, ester or amide

ALD = "[1*]C=O"
KET = "[1*]C(=O)[2*]"
ALD_A = "[1*]CC=O"  # alpha ring: the carbon next to C=O is drawn
KET_A = "[1*]CC(=O)[2*]"


@dataclass
class Var:
    reactant: str = ""
    reagents: list[str] = field(default_factory=list)  # SMILES of the reagent molecules the template takes
    self_twice: bool = False  # the substrate reacts with a second copy of itself
    none: str | None = None  # student line when the template must find nothing
    note: str | None = None
    choose: Callable | None = None  # picks one outcome when the template gives several
    template: str | None = None  # this variant's own template (an aldehyde's H migrates in Baeyer-Villiger)
    # (competing reaction id, student line): the template DOES run, but the named competing reaction also runs on
    # this substrate and wins, so the spoke shows no reaction. The gate checks both templates find something.
    loses_to: tuple[str, str] | None = None
    # Short line printed under the product at the rim when this variant starts from something other than the drawn
    # centre (a concrete R, an R' fixed as CH3). Required by a gate whenever the reactant differs from the centre.
    rim: str | None = None


@dataclass
class Alt:
    """A reagent line that offers a choice ("or LiAlH₄", "R″MgBr or R″Li", "H⁺ or OH⁻"). Every such line is run
    through RDKit with its own template and reagents, and must give the same drawn product as the main reagents
    (or find nothing where the spoke says no reaction)."""

    line: str
    template: str | None = None  # None: the spoke's own template (a catalyst choice, same reagents)
    reagents: list[str] | None = None  # None: the spoke's own reagents


@dataclass
class Rx:
    id: str
    ring: str
    name: str
    family: str
    reagents: list[str]
    template: str
    ald: Var
    ket: Var
    sources: list[str]
    related: list[str] = field(default_factory=list)
    reverse: tuple[str, list[str]] | None = None
    second: str | None = None  # template for a second stage, run on the first product (thioacetal then Raney Ni)
    drill_fam: str | None = None  # the drill family whose template must agree on the concrete model
    drill_reagent: str | None = None  # concrete reagent for that check when R'' = CH3 is not what the drill uses
    drill_variants: tuple[str, ...] = ("aldehyde", "ketone")  # the drill's aldol templates take an aldehyde acceptor only
    pin_template: str | None = None  # template for the curriculum pin when the row uses another reagent shape
    pin_reagents: list[str] | None = None
    alts: list[Alt] = field(default_factory=list)


def ba_regio(outcomes: list[list[Chem.Mol]]) -> list[Chem.Mol]:
    """Baeyer-Villiger: O goes in beside the group that migrates best (RULES: H > 3° > 2°, aryl > 1° > CH3).
    Scored on the concrete model, where R' (ethyl) and R (methyl) are real carbons."""

    def aptitude(o: list[Chem.Mol]) -> int:
        p = concrete(o[0])
        best = -1
        patt = Chem.MolFromSmarts("[CX3](=O)-[OX2]-[#6:1]")
        for match in p.GetSubstructMatches(patt):
            c = p.GetAtomWithIdx(match[3])
            if c.GetIsAromatic():
                best = max(best, 3)
            else:
                best = max(best, {0: 1, 1: 2, 2: 3, 3: 4}[sum(1 for n in c.GetNeighbors() if n.GetSymbol() == "C")])
        return best

    scored = sorted(outcomes, key=aptitude, reverse=True)
    if len(scored) > 1 and aptitude(scored[0]) == aptitude(scored[1]):
        raise SystemExit("Baeyer-Villiger: the migration rule cannot decide")
    return scored[0]


REACTIONS: list[Rx] = [
    Rx(
        "hydride-reduction", "carbonyl", "Hydride reduction", "add-hc", ["NaBH₄, CH₃OH", "or 1. LiAlH₄  2. H₃O⁺"],
        f"{CO}>>[C:1]-[O:2]",
        Var(ALD), Var(KET),
        ["MOC reaction guide: NaBH₄ and LiAlH₄ reductions", "Chad's Prep 19.6", "Chad's Prep summary wheel", "ChemTube3D borohydride addition"],
        related=["grignard"], drill_fam="nabh4-reduction",
        alts=[Alt("or 1. LiAlH₄  2. H₃O⁺", f"{CO}.[Al-]>>[C:1]-[O:2]", ["[AlH4-]"])],
    ),
    Rx(
        "grignard", "carbonyl", "Grignard", "add-hc", ["1. R″MgBr or R″Li", "2. H₃O⁺"],
        f"{CO}.[#0,#6:3]-[Mg]Br>>[C:1](-[*:3])-[O:2]",
        Var(ALD, ["[3*][Mg]Br"], note="R″ bonds to the C=O carbon, a new C-C bond. An aldehyde gives a 2° alcohol."),
        Var(KET, ["[3*][Mg]Br"], note="R″ bonds to the C=O carbon, a new C-C bond. A ketone gives a 3° alcohol."),
        ["MOC reaction guide: Grignard and organolithium additions", "Chad's Prep 19.7", "Chad's Prep summary wheel", "ChemTube3D Grignard addition"],
        related=["hydride-reduction", "acetylide"], drill_fam="grignard-addition-ketone", pin_reagents=["C[Mg]Br"],
        alts=[Alt("1. R″MgBr or R″Li", f"{CO}.[#0,#6:3]-[Li]>>[C:1](-[*:3])-[O:2]", ["[3*][Li]"])],
    ),
    Rx(
        "acetylide", "carbonyl", "Acetylide addition", "add-hc", ["1. R″C≡C⁻ Na⁺", "2. H₃O⁺"],
        f"{CO}.[C-:3]#[C:4]>>[C:1](-[C+0:3]#[C:4])-[O:2]",
        Var(ALD, ["[3*]C#[C-]"]), Var(KET, ["[3*]C#[C-]"]),
        ["Chad's Prep 19.7", "Chad's Prep summary wheel"],
        related=["grignard"], drill_fam="acetylide-addition", pin_reagents=["CC#[C-]"],
    ),
    Rx(
        "cyanohydrin", "carbonyl", "Cyanohydrin", "add-hc", ["HCN (NaCN, HCl)"],
        f"{CO}.[CH1:3]#[N:4]>>[C:1](-[C:3]#[N:4])-[O:2]",
        Var(ALD, ["C#N"]), Var(KET, ["C#N"]),
        ["MOC reaction guide: cyanohydrin", "Chad's Prep 19.7", "Chad's Prep summary wheel", "ChemTube3D cyanohydrin formation"],
        drill_fam="cyanohydrin", pin_reagents=["C#N"],
    ),
    Rx(
        "hydrate", "carbonyl", "Hydrate", "add-o", ["H₂O, H⁺ or OH⁻"],
        f"{CO}.[OH2:3]>>[C:1](-[O:3])-[O:2]",
        Var(ALD, ["O"], note="Favoured only for very reactive aldehydes such as H₂C=O."),
        Var(KET, ["O"], note="Reversible. For most ketones very little hydrate is there at equilibrium."),
        ["MOC reaction guide: hydrate", "Chad's Prep 19.3", "Chad's Prep summary wheel"],
        related=["hemiacetal"],
        alts=[Alt("H₂O, H⁺ or OH⁻")],
    ),
    Rx(
        "hemiacetal", "carbonyl", "Hemiacetal", "add-o", ["R″OH, H⁺ or R″O⁻"],
        f"{CO}.[OX2H1:3]-[#0,#6:4]>>[C:1](-[O:3]-[*:4])-[O:2]",
        Var(ALD, ["[3*]O"]), Var(KET, ["[3*]O"], note="From a ketone this is called a hemiketal."),
        ["Chad's Prep 19.4", "Chad's Prep summary wheel", "ChemTube3D hemiacetal formation"],
        related=["hydrate", "acetal"],
        alts=[Alt("R″OH, H⁺ or R″O⁻", f"{CO}.[O-:3]-[#0,#6:4]>>[C:1](-[O+0:3]-[*:4])-[O:2]", ["[3*][O-]"])],
    ),
    Rx(
        "acetal", "carbonyl", "Acetal", "add-o", ["2 R″OH, H⁺", "(−H₂O)"],
        f"{CO}.[OX2H1:3]-[#0,#6:4].[OX2H1:5]-[#0,#6:6]>>[C:1](-[O:3]-[*:4])-[O:5]-[*:6].[O:2]",
        Var(ALD, ["[3*]O", "[3*]O"]), Var(KET, ["[3*]O", "[3*]O"], note="From a ketone this is called a ketal."),
        ["MOC reaction guide: acetal formation and hydrolysis", "Chad's Prep 19.4", "Chad's Prep summary wheel", "ChemTube3D acetal formation"],
        related=["hemiacetal", "cyclic-acetal", "thioacetal-raney"], reverse=("Acetal hydrolysis", ["H₃O⁺"]),
    ),
    Rx(
        # Ethylene glycol: both OH groups are on one molecule, so the acetal closes a five-membered ring (1,3-dioxolane).
        "cyclic-acetal", "carbonyl", "Cyclic acetal", "add-o", ["HOCH₂CH₂OH, H⁺", "(−H₂O)"],
        f"{CO}.[OH:3][CH2:4][CH2:5][OH:6]>>[C:1]1[O:3][C:4][C:5][O:6]1.[O:2]",
        Var(ALD, ["OCCO"], note="Used to protect a C=O. H₃O⁺ takes it off again."),
        Var(KET, ["OCCO"], note="Used to protect a C=O. H₃O⁺ takes it off again."),
        ["MOC reaction guide: acetal formation and hydrolysis", "Chad's Prep 19.4", "Chad's Prep summary wheel"],
        related=["acetal", "thioacetal-raney"], reverse=("Acetal hydrolysis", ["H₃O⁺"]),
        drill_fam="acetal-protection", drill_reagent="OCCO", pin_reagents=["OCCO"],
    ),
    Rx(
        "imine", "carbonyl", "Imine", "add-n", ["R″NH₂, H⁺ (cat.)", "(−H₂O)"],
        f"{CO}.[NX3H2:3]-[#0,#6:4]>>[C:1]=[N:3]-[*:4].[O:2]",
        Var(ALD, ["[3*]N"]), Var(KET, ["[3*]N"]),
        ["MOC reaction guide: imine formation and hydrolysis", "Chad's Prep 19.5", "Chad's Prep summary wheel", "ChemTube3D imine formation"],
        related=["enamine", "wolff-kishner"], reverse=("Imine hydrolysis", ["H₃O⁺"]),
        drill_fam="imine-formation", pin_reagents=["CN"],
    ),
    Rx(
        "wittig", "carbonyl", "Wittig", "olefin", ["Ph₃P=CR″₂"],
        f"{CO}.[C:3]=[P:4]>>[C:1]=[C:3].[O:2]=[P:4]",
        Var(ALD, ["[3*]C([3*])=P([9*])([9*])[9*]"]), Var(KET, ["[3*]C([3*])=P([9*])([9*])[9*]"]),
        ["MOC reaction guide: Wittig", "Chad's Prep 19.7", "Chad's Prep summary wheel", "ChemTube3D Wittig reaction"],
        drill_fam="wittig-olefination", drill_reagent="C=P(c1ccccc1)(c1ccccc1)c1ccccc1",
        pin_reagents=["C=P(c1ccccc1)(c1ccccc1)c1ccccc1"],
    ),
    Rx(
        "wolff-kishner", "carbonyl", "Wolff-Kishner", "deoxy", ["1. H₂NNH₂, H⁺ (cat.)", "2. KOH, heat"],
        f"{CO}.[NH2:3]-[NH2:4]>>[C:1].[N:3]#[N:4].[O:2]",
        Var(ALD, ["NN"]), Var(KET, ["NN"]),
        ["MOC reaction guide: Wolff-Kishner", "Chad's Prep 19.5", "ChemTube3D Wolff-Kishner"],
        related=["imine", "clemmensen", "thioacetal-raney"], drill_fam="wolff-kishner", pin_reagents=["NN"],
    ),
    Rx(
        "clemmensen", "carbonyl", "Clemmensen", "deoxy", ["Zn(Hg), HCl, heat"],
        f"{CO}>>[C:1].[O:2]",
        Var(ALD), Var(KET),
        ["MOC reaction guide: Clemmensen"],
        related=["wolff-kishner", "thioacetal-raney"], drill_fam="clemmensen",
    ),
    Rx(
        "thioacetal-raney", "carbonyl", "Thioacetal, then Raney Ni", "deoxy", ["1. HS(CH₂)₃SH, H⁺", "2. H₂, Raney Ni"],
        f"{CO}.[SH:3][C:4][C:5][C:6][SH:7]>>[C:1]1[S:3][C:4][C:5][C:6][S:7]1.[O:2]",
        Var(ALD, ["SCCCS"], note="In step 2 the S atoms stay on the nickel, and the CH₂CH₂CH₂ leaves as propane."),
        Var(KET, ["SCCCS"], note="In step 2 the S atoms stay on the nickel, and the CH₂CH₂CH₂ leaves as propane."),
        ["MOC reaction guide: thioacetal formation", "Chad's Prep 19.6", "Chad's Prep summary wheel"],
        related=["acetal", "wolff-kishner", "clemmensen"],
        second="[C:1]1[S:2][C:3][C:4][C:5][S:6]1>>[C:1].[C:3][C:4][C:5]",
    ),
    Rx(
        "aldehyde-oxidation", "carbonyl", "Oxidation to acid", "oxidation", ["H₂CrO₄ (Jones)", "or Ag₂O (Tollens)", "or KMnO₄"],
        "[CX3H1;!$(C-[#7,#8,#16]):1]=[O:2]>>[C:1](=[O:2])O",
        Var(ALD), Var(KET, none="Ketones have no H on the C=O carbon, so nothing happens."),
        ["MOC reaction guide: oxidation of aldehydes, Tollens, KMnO₄", "Chad's Prep 19.8"],
        related=["baeyer-villiger", "cannizzaro"],
        alts=[Alt("or Ag₂O (Tollens)"), Alt("or KMnO₄")],
    ),
    Rx(
        "baeyer-villiger", "carbonyl", "Baeyer-Villiger", "oxidation", ["R″CO₃H (mCPBA)"],
        "[C;!$(C-[#7,#8,#16]):1](=[O:2])-[#0,#1,#6:3]>>[C:1](=[O:2])-O-[*:3]",
        Var(ALD, note="H moves best of all, so the O goes in on the H side and the acid forms.",
            template="[CX3H1;!$(C-[#7,#8,#16]):1]=[O:2]>>[C:1](=[O:2])O"),
        Var(KET, note="O goes in beside the group that moves best, the more substituted one. Here R′ stands for that group.", choose=ba_regio),
        ["MOC reaction guide: Baeyer-Villiger", "Chad's Prep 19.8"],
        related=["aldehyde-oxidation"],
    ),
    Rx(
        "cannizzaro", "carbonyl", "Cannizzaro", "oxidation", ["conc. NaOH, heat"],
        "[CX3H1;!$(C-[#7,#8,#16]);!$(C-[#6;!H0]):1]=[O:2].[CX3H1;!$(C-[#7,#8,#16]):3]=[O:4]>>[C:3](=[O:4])[O-].[C:1]-[O:2]",
        # The carboxylate is the drawn product (the oxidized half, so it matches the family colour); the alcohol is a byproduct.
        Var("[9*]C=O", self_twice=True, rim="R = Ph", note="Needs an aldehyde with no H on the next carbon, such as Ph-CHO. One is oxidized to this carboxylate, the other is reduced to Ph-CH₂OH."),
        Var(KET, self_twice=True, none="No Cannizzaro: a ketone has no H on the C=O carbon to pass along. With an α H it does aldol instead (see the α-carbon ring)."),
        ["MOC reaction guide: Cannizzaro"],
        related=["aldehyde-oxidation", "hydride-reduction"],
    ),
    # ---------------- ring 2: the alpha carbon ----------------
    Rx(
        "keto-enol", "alpha", "Enol (tautomer)", "alpha", ["H⁺ or OH⁻ (cat.)"],
        "[CX4;!H0:1]-[C:2]=[O:3]>>[C:1]=[C:2]-[O:3]",
        Var(ALD_A, note="The keto form is far ahead at equilibrium."), Var(KET_A, note="The keto form is far ahead at equilibrium."),
        ["MOC reaction guide: keto-enol tautomerism"],
        related=["alpha-halogenation", "enolate-alkylation", "aldol"],
        alts=[Alt("H⁺ or OH⁻ (cat.)")],
    ),
    Rx(
        "alpha-halogenation", "alpha", "α-Halogenation", "alpha", ["X₂, H₃O⁺", "(or CH₃CO₂H)"],
        "[CX4;!H0:1]-[C:2]=[O:3].[#0,Br:4]-[#0,Br:5]>>[*:4]-[C:1]-[C:2]=[O:3].[*:5]-[#1]",  # the α H leaves with the second X as HX
        Var(ALD_A, ["[7*][7*]"]), Var(KET_A, ["[7*][7*]"]),
        ["MOC reaction guide: halogenation of ketones via the enol"],
        related=["keto-enol", "haloform"], drill_fam="alpha-halogenation", drill_reagent="BrBr", pin_reagents=["BrBr"],
        alts=[Alt("(or CH₃CO₂H)")],  # the acid catalyst choice; same X₂, same product
    ),
    Rx(
        "haloform", "alpha", "Haloform", "alpha", ["1. X₂ (3 equiv.), NaOH", "2. H₃O⁺"],
        "[CH3:1]-[C;!$(C-[#7,#8,#16]):2](=[O:3])-[#0,#6:4].[#0,Br:5]-[#0,Br:6].[#0,Br:7]-[#0,Br:8].[#0,Br:9]-[#0,Br:10]"
        ">>[*:4]-[C:2](=[O:3])O.[C:1](-[*:5])(-[*:7])-[*:9]",
        Var(ALD_A, ["[7*][7*]"] * 3, none="Only methyl ketones and acetaldehyde (CH₃CHO) react. R-CH₂-CHO has no CH₃ on the C=O."),
        # The alpha ring's centre is R-CH2-CO-R'; a methyl ketone is that centre with R' = CH3. The CH3 side leaves as
        # CHX3, so the acid kept is R-CH2-COOH (the R side of the centre).
        Var("[1*]CC(C)=O", ["[7*][7*]"] * 3, rim="R′ = CH₃",
            note="Needs a methyl ketone, so R′ is CH₃ here. The CH₃ leaves as CHX₃ and the R-CH₂ side becomes the acid."),
        ["MOC reaction guide: haloform reaction"],
        related=["alpha-halogenation"],
    ),
    Rx(
        "aldol", "alpha", "Aldol addition", "alpha", ["NaOH (cat.), H₂O"],
        "[C;!$(C-[#7,#8,#16]):1]=[O:2].[CX4;!H0:3]-[CX3:4]=[O:5]>>[C:1](-[O:2])-[C:3]-[C:4]=[O:5]",
        Var(ALD_A, self_twice=True), Var(KET_A, self_twice=True, note="For ketones the equilibrium lies on the start side, so little of this forms."),
        ["MOC reaction guide: aldol addition"],
        related=["aldol-condensation", "keto-enol"], drill_fam="aldol-addition", drill_variants=("aldehyde",),
    ),
    Rx(
        "aldol-condensation", "alpha", "Aldol condensation", "alpha", ["NaOH, heat"],
        "[C;!$(C-[#7,#8,#16]):1]=[O:2].[CX4;H2,H3:3]-[CX3:4]=[O:5]>>[C:1]=[C:3]-[C:4]=[O:5].[O:2]",
        Var(ALD_A, self_twice=True), Var(KET_A, self_twice=True),
        ["MOC reaction guide: aldol condensation"],
        related=["aldol"], drill_fam="aldol-condensation", drill_variants=("aldehyde",),
    ),
    Rx(
        "enolate-alkylation", "alpha", "Enolate alkylation", "alpha", ["1. LDA", "2. R″CH₂Br"],
        "[CX4;!H0:1]-[C:2]=[O:3].[CH2:4](-[#0,#6:6])-[Br]>>[C:1](-[C:4]-[*:6])-[C:2]=[O:3]",
        Var(ALD_A, ["[3*]CBr"], loses_to=("aldol", "Aldehydes do aldol first. Use an enamine instead.")),
        Var(KET_A, ["[3*]CBr"], note="LDA takes H⁺ from the less substituted α carbon. If R′ is CH₃, the new group goes there."),
        ["MOC reaction guide: enolate alkylation"],
        related=["keto-enol", "enamine"],
    ),
    # Enamine sits on the alpha ring: it needs an H on the carbon next to C=O, and the C=C it makes is at that carbon,
    # so its reactant is the alpha ring's centre R-CH2-CO-R' (the C=O ring's centre has no alpha carbon drawn).
    Rx(
        "enamine", "alpha", "Enamine", "add-n", ["R″₂NH, H⁺ (cat.)", "(−H₂O)"],
        "[CX4;!H0:5]-[C;!$(C-[#7,#8,#16]):1]=[O:2].[NX3H1:3](-[#0,#6:4])-[#0,#6:6]>>[C:5]=[C:1]-[N:3](-[*:4])-[*:6].[O:2]",
        Var(ALD_A, ["[3*]N[3*]"]), Var(KET_A, ["[3*]N[3*]"]),
        ["MOC reaction guide: enamine formation", "Chad's Prep 19.5", "Chad's Prep summary wheel", "ChemTube3D enamine formation"],
        related=["imine", "enolate-alkylation"], reverse=("Enamine hydrolysis", ["H₃O⁺"]),
    ),
]

REACTIONS_BY_ID = {r.id: r for r in REACTIONS}

# The general reagents in short form, drawn along every arrow on a phone (the full lines stay in the path card).
# One or two lines each. A gate checks every word here also appears in the spoke's full reagent lines, so the short
# form can never name a reagent the spoke does not use.
SHORT: dict[str, list[str]] = {
    "hydride-reduction": ["NaBH₄"],
    "grignard": ["1. R″MgBr", "2. H₃O⁺"],
    "acetylide": ["1. R″C≡C⁻", "2. H₃O⁺"],
    "cyanohydrin": ["HCN"],
    "hydrate": ["H₂O"],
    "hemiacetal": ["R″OH"],
    "acetal": ["2 R″OH, H⁺"],
    "cyclic-acetal": ["HOCH₂CH₂OH", "H⁺"],
    "imine": ["R″NH₂, H⁺"],
    "wittig": ["Ph₃P=CR″₂"],
    "wolff-kishner": ["H₂NNH₂, KOH"],
    "clemmensen": ["Zn(Hg), HCl"],
    "thioacetal-raney": ["1. HS(CH₂)₃SH", "2. Raney Ni"],
    "aldehyde-oxidation": ["H₂CrO₄"],
    "baeyer-villiger": ["mCPBA"],
    "cannizzaro": ["conc. NaOH"],
    "keto-enol": ["H⁺ or OH⁻"],
    "alpha-halogenation": ["X₂", "H₃O⁺"],
    "haloform": ["1. X₂, NaOH", "2. H₃O⁺"],
    "aldol": ["NaOH", "H₂O"],
    "aldol-condensation": ["NaOH", "heat"],
    "enolate-alkylation": ["1. LDA", "2. R″CH₂Br"],
    "enamine": ["R″₂NH", "H⁺"],
}


def short_reagents(rx: Rx) -> list[str]:
    lines = SHORT.get(rx.id)
    if not lines or len(lines) > 2:
        raise SystemExit(f"{rx.id}: needs one or two short reagent lines in SHORT")
    full = " ".join(rx.reagents)
    for line in lines:
        for word in re.split(r"[ ,]+", line):
            if word and word not in full:
                raise SystemExit(f"{rx.id}: short reagent '{word}' is not in the full reagents {rx.reagents}")
        text_ok(line, f"{rx.id}.short", 24)
    return lines


def cannizzaro_ketone_check() -> str:
    """The Cannizzaro ketone none-line says a ketone with an alpha H does aldol in the same base. Derive it: the aldol
    condensation template runs on the alpha ring's ketone, and the Cannizzaro template finds nothing on any ketone."""
    if not run_template(REACTIONS_BY_ID["aldol-condensation"].template, [mol(KET_A), mol(KET_A)]):
        raise SystemExit("cannizzaro: the ketone line points to aldol, but aldol condensation finds nothing on R-CH2-CO-R'")
    if run_template(REACTIONS_BY_ID["cannizzaro"].template, [mol(KET_A), mol(KET_A)]):
        raise SystemExit("cannizzaro: the template should find nothing on a ketone")
    return "ketone gives no Cannizzaro, and aldol condensation runs on R-CH2-CO-R'"

FAMILIES = [
    ("add-hc", "Add H or C", "H⁻ or a carbon nucleophile adds to the C=O carbon, then O⁻ picks up H⁺."),
    ("add-o", "Add O", "Water or an alcohol adds to the C=O carbon. Each step can run backward."),
    ("add-n", "Add N, lose water", "An amine adds to the C=O carbon, then water leaves."),
    ("olefin", "C=O to C=C", "A phosphorus ylide trades its carbon for the O."),
    ("deoxy", "C=O to CH₂", "The O comes off completely and the carbon ends as CH₂."),
    ("oxidation", "Oxidation", "The C=O carbon gains a bond to O."),
    ("alpha", "α-carbon", "The carbon next to C=O reacts, through an enol or an enolate."),
]

RINGS = [
    ("carbonyl", "C=O", ALD, KET),
    ("alpha", "α-carbon", ALD_A, KET_A),
]

# ---------------------------------------------------------------------------
# A1: run every spoke
# ---------------------------------------------------------------------------


def outcome(rx: Rx, v: Var, template: str, sub: Chem.Mol, reagents: list[Chem.Mol]) -> list[Chem.Mol] | None:
    reactants = [sub, sub] if v.self_twice else [sub, *reagents]
    outs = run_template(template, reactants)
    if not outs:
        return None
    if len(outs) > 1:
        if v.choose is None:
            raise SystemExit(f"{rx.id}: {len(outs)} different outcomes {[[canon(p) for p in o] for o in outs]}")
        return v.choose(outs)
    return outs[0]


def spoke(rx: Rx, vid: str, v: Var, rows: dict) -> dict:
    sub = mol(v.reactant)
    reagents = [mol(s) for s in v.reagents]
    template = v.template or rx.template
    got = outcome(rx, v, template, sub, reagents)
    if v.loses_to:
        comp_id, line = v.loses_to
        if got is None:
            raise SystemExit(f"{rx.id} {vid}: loses_to set, but the template finds nothing (use 'none')")
        comp = next((r for r in REACTIONS if r.id == comp_id), None)
        if comp is None:
            raise SystemExit(f"{rx.id} {vid}: loses to unknown reaction {comp_id}")
        cv = comp.ald if vid == "aldehyde" else comp.ket
        if canon(mol(cv.reactant)) != canon(sub):
            raise SystemExit(f"{rx.id} {vid}: {comp_id} is drawn on another substrate")
        if outcome(comp, cv, cv.template or comp.template, sub, [mol(s) for s in cv.reagents]) is None:
            raise SystemExit(f"{rx.id} {vid}: says {comp_id} wins, but its template finds nothing here")
        return {"none": text_ok(line, f"{rx.id}.{vid}.none"), "_checks": [f"{comp_id} template also runs here and wins"]}
    if got is None:
        if v.none is None:
            raise SystemExit(f"{rx.id} {vid}: the template finds nothing and no 'none' line says why")
        return {"none": text_ok(v.none, f"{rx.id}.{vid}.none")}
    if v.none is not None:
        raise SystemExit(f"{rx.id} {vid}: says no reaction, but the template made {[canon(p) for p in got]}")
    product, byproducts = got[0], got[1:]
    if flat(product) == flat(sub):
        raise SystemExit(f"{rx.id} {vid}: product is the reactant")
    # The derivation check on the concrete model.
    c_sub = concrete(sub)
    c_reag = [concrete(r) for r in reagents]
    c_got = outcome(rx, v, template, c_sub, c_reag)
    if c_got is None or flat(c_got[0]) != flat(concrete(product)):
        raise SystemExit(f"{rx.id} {vid}: concrete model gives {c_got and canon(c_got[0])}, general says {canon(concrete(product))}")
    for b, cb in zip(byproducts, c_got[1:]):
        if flat(concrete(b)) != flat(cb):
            raise SystemExit(f"{rx.id} {vid}: concrete byproduct {canon(cb)} against {canon(concrete(b))}")
    checks = [f"concrete: {canon(c_sub)} gives {canon(c_got[0])}"]
    # The drill's own template on the same concrete substrate.
    if rx.drill_fam and vid in rx.drill_variants:
        fam =next(f for f in drill.FAMILIES if f.id == rx.drill_fam)
        partner = mol(rx.drill_reagent) if rx.drill_reagent else (c_sub if v.self_twice else None)
        made = {flat(m) for m in drill.run_family(fam.templates, c_sub, partner, fam.keep)}
        if rx.drill_reagent:
            want = outcome(rx, v, rx.pin_template or rx.template, c_sub, [mol(rx.drill_reagent)])
            want_flat = flat(want[0]) if want else None
        else:
            want_flat = flat(c_got[0])
        if want_flat not in made:
            raise SystemExit(f"{rx.id} {vid}: drill family {fam.id} makes {made}, the wheel {want_flat}")
        checks.append(f"drill {fam.id} agrees")
    second = None
    if rx.second:
        outs = run_template(rx.second, [product])
        if len(outs) != 1:
            raise SystemExit(f"{rx.id} {vid}: second stage gives {len(outs)} outcomes")
        second = outs[0]
        if flat(concrete(second[0])) != flat(concrete(mol(v.reactant.replace("C=O", "C").replace("C(=O)", "C")))):
            raise SystemExit(f"{rx.id} {vid}: second stage did not end at CH₂")
    row = {
        "reactant": wheel_mol(sub),
        "product": wheel_mol(second[0] if second else product),
        # A lone dummy (a bare X) is dropped; HX (dummy + H) is kept. Second-stage leftovers (propane from Raney Ni) are added.
        "byproducts": [wheel_mol(b) for b in [*byproducts, *(second[1:] if second else [])] if b.GetNumHeavyAtoms() > 0 or b.GetNumAtoms() > 1],
    }
    if second:
        row["intermediate"] = wheel_mol(product)
    if v.note:
        row["note"] = text_ok(v.note, f"{rx.id}.{vid}.note")
    row["_checks"] = checks
    return row


def alternatives(rx: Rx, variants: dict) -> list[dict]:
    """Every reagent line with a choice in it is declared as an Alt and run through RDKit on its own. Each choice
    must draw the same product the spoke draws (or find nothing where the spoke says no reaction)."""
    declared = {a.line for a in rx.alts}
    for s in rx.reagents:
        if re.search(r"\bor\b", s) and s not in declared:
            raise SystemExit(f"{rx.id}: reagent line '{s}' offers a choice that no Alt checks")
    out = []
    for a in rx.alts:
        if a.line not in rx.reagents:
            raise SystemExit(f"{rx.id}: Alt '{a.line}' is not one of the spoke's reagent lines")
        products = {}
        for vid, v in (("aldehyde", rx.ald), ("ketone", rx.ket)):
            sub = mol(v.reactant)
            reag = [mol(s) for s in (a.reagents if a.reagents is not None else v.reagents)]
            got = outcome(rx, v, a.template or v.template or rx.template, sub, reag)
            row = variants[vid]
            if "none" in row:
                if got is not None and not v.loses_to:
                    raise SystemExit(f"{rx.id} {vid}: '{a.line}' reacts, but the spoke says no reaction")
                continue
            if got is None:
                raise SystemExit(f"{rx.id} {vid}: '{a.line}' gives nothing in RDKit")
            drawn = row.get("intermediate") or row["product"]
            drawn_smiles = MOLS[drawn]["smiles"]
            if flat(got[0]) != flat(mol(drawn_smiles)) or flat(concrete(got[0])) != flat(concrete(mol(drawn_smiles))):
                raise SystemExit(f"{rx.id} {vid}: '{a.line}' gives {canon(got[0])}, the spoke draws {drawn_smiles}")
            products[vid] = row["product"]
        out.append({"reagents": a.line, "products": products})
    return out


def haloform_acetaldehyde_check() -> str:
    """The haloform none-line names acetaldehyde as the one aldehyde that reacts. Derive it: the methyl-carbonyl
    template, with H allowed as the other C=O group, run on CH₃CHO and 3 Br₂, gives formic acid and CHBr₃."""
    rxn = ("[CH3:1]-[CX3H1:2]=[O:3].[Br:5]-[Br:6].[Br:7]-[Br:8].[Br:9]-[Br:10]"
           ">>[C:2](=[O:3])O.[C:1](-[*:5])(-[*:7])-[*:9]")
    outs = run_template(rxn, [mol("CC=O"), mol("BrBr"), mol("BrBr"), mol("BrBr")])
    got = sorted({".".join(sorted(canon(p) for p in o)) for o in outs})
    want = ".".join(sorted([canon(mol("O=CO")), canon(mol("BrC(Br)Br"))]))
    if got != [want]:
        raise SystemExit(f"haloform: acetaldehyde gives {got}, expected {want}")
    if run_template(REACTIONS_BY_ID["haloform"].template, [mol(ALD_A)] + [mol("[7*][7*]")] * 3):
        raise SystemExit("haloform: the methyl-ketone template should find nothing on R-CH2-CHO")
    return f"acetaldehyde gives {want}"


def pin(rx: Rx, rows: dict) -> dict | None:
    row_ids = {
        "hydride-reduction": "nabh4-reduction",
        "grignard": "grignard-addition-ketone",
        "acetylide": "acetylide-addition",
        "cyanohydrin": "cyanohydrin",
        "cyclic-acetal": "acetal-protection",
        "imine": "imine-formation",
        "wittig": "wittig-olefination",
        "wolff-kishner": "wolff-kishner",
        "clemmensen": "clemmensen",
        "alpha-halogenation": "alpha-halogenation",
        "aldol": "aldol-addition",
        "aldol-condensation": "aldol-condensation",
    }
    rid = row_ids.get(rx.id)
    if rid is None:
        return None
    row = rows[rid]
    reactants = [mol(s) for s in row["reactants"]]
    extra = [mol(s) for s in (rx.pin_reagents or [])]
    allr = reactants + extra if len(reactants) == 1 else reactants
    outs = run_template(rx.pin_template or rx.template, allr)
    want = flat(mol(row["product"]))
    if want not in {flat(o[0]) for o in outs}:
        raise SystemExit(f"pin {rx.id}: on {row['reactants']} the template makes {[canon(o[0]) for o in outs]}, row {rid} says {row['product']}")
    return {"reaction": rx.id, "row": rid, "reactants": row["reactants"], "product": row["product"]}


# ---------------------------------------------------------------------------
# A2: the mechanism engine
# ---------------------------------------------------------------------------

METALS = {"Li", "Na", "K", "Mg"}
MAX_E = {1: 2, 2: 8}


def outer(a: Chem.Atom) -> int:
    return PT.GetNOuterElecs(a.GetAtomicNum()) if a.GetAtomicNum() else 0


def bond_sum(a: Chem.Atom) -> int:
    return sum(int(b.GetBondTypeAsDouble()) for b in a.GetBonds())


def lone_pairs(a: Chem.Atom) -> int:
    if a.GetAtomicNum() == 0:
        return 0
    n = outer(a) - a.GetFormalCharge() - bond_sum(a)
    if n < 0 or n % 2:
        raise SystemExit(f"odd or negative nonbonding count on {a.GetSymbol()} (charge {a.GetFormalCharge()})")
    return n // 2


def electrons(a: Chem.Atom) -> int:
    return 2 * lone_pairs(a) + 2 * bond_sum(a)


def mapno(a: Chem.Atom) -> int:
    return a.GetIntProp("mapno")


def prepare(m: Chem.Mol, start: int) -> tuple[Chem.Mol, int]:
    m = Chem.AddHs(m)
    for a in m.GetAtoms():
        a.SetIntProp("mapno", start)
        a.SetNoImplicit(True)
        start += 1
    return m, start


def seal(m: Chem.Mol) -> Chem.Mol:
    for a in m.GetAtoms():
        a.SetNoImplicit(True)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    for a in m.GetAtoms():
        if a.GetNumRadicalElectrons():
            raise SystemExit(f"step leaves a radical on {a.GetSymbol()}{mapno(a)}")
    return m


def combine(a: Chem.Mol, b: Chem.Mol) -> Chem.Mol:
    out = Chem.CombineMols(a, b)
    # CombineMols keeps atom props
    return out


def state_key(m: Chem.Mol) -> str:
    c = Chem.Mol(m)
    for a in c.GetAtoms():
        a.SetAtomMapNum(0)
    return Chem.MolToSmiles(Chem.RemoveHs(c, sanitize=False))


def apply_step(state: Chem.Mol, smarts: str, where: str) -> Chem.Mol:
    rxn = AllChem.ReactionFromSmarts(smarts)
    if rxn.GetNumReactantTemplates() != 1 or rxn.GetNumProductTemplates() != 1:
        raise SystemExit(f"{where}: a step template must be one grouped reactant and one grouped product")
    maps = [mapno(a) for a in state.GetAtoms()]
    found: dict[str, Chem.Mol] = {}
    for ps in rxn.RunReactants((state,)):
        p = Chem.RWMol(ps[0])
        seen = set()
        for a in p.GetAtoms():
            if not a.HasProp("react_atom_idx"):
                raise SystemExit(f"{where}: the template makes a new atom")
            i = a.GetIntProp("react_atom_idx")
            a.SetIntProp("mapno", maps[i])
            seen.add(i)
        out = p.GetMol()
        # RDKit drops fragments the template did not touch; carry them over unchanged.
        missing = [i for i in range(state.GetNumAtoms()) if i not in seen]
        if missing:
            keep = Chem.RWMol(state)
            for i in sorted(set(range(state.GetNumAtoms())) - set(missing), reverse=True):
                keep.RemoveAtom(i)
            out = combine(out, keep.GetMol())
        try:
            out = seal(out)
        except SystemExit:
            raise
        except Exception:  # noqa: BLE001
            continue
        if out.GetNumAtoms() != state.GetNumAtoms():
            raise SystemExit(f"{where}: atoms not conserved")
        found.setdefault(state_key(out), out)
    if not found:
        raise SystemExit(f"{where}: the step template does not match")
    if len(found) > 1:
        raise SystemExit(f"{where}: the step template gives {len(found)} different results {list(found)}")
    return next(iter(found.values()))


def graph(m: Chem.Mol) -> tuple[dict[int, int], dict[tuple[int, int], int]]:
    lp = {mapno(a): lone_pairs(a) for a in m.GetAtoms()}
    bonds = {}
    for b in m.GetBonds():
        x, y = sorted((mapno(b.GetBeginAtom()), mapno(b.GetEndAtom())))
        bonds[(x, y)] = int(b.GetBondTypeAsDouble())
    return lp, bonds


PAULING = {"H": 2.20, "C": 2.55, "N": 3.04, "O": 3.44, "F": 3.98, "P": 2.19, "S": 2.58, "Cl": 3.16, "Br": 2.96, "I": 2.66,
           "B": 2.04, "Li": 0.98, "Na": 0.93, "Mg": 1.31, "Al": 1.61, "Si": 1.90, "K": 0.82, "Zn": 1.65, "Cr": 1.66, "Mn": 1.55}


def derive_arrows(lp0, b0, lp1, b1, where: str, ambiguous_ok: bool, en: dict | None = None) -> list[dict]:
    """The one set of two-electron arrows that turns graph 0 into graph 1.

    `en` (atom index -> Pauling electronegativity), when given, settles an ambiguous step: a bond's pair moving to
    a neighbouring bond pivots on the atom the two bonds share, and the set whose pivots are the more
    electronegative atoms wins (dec04 r3: Wittig ring collapse, the C-P pair to C=C and the C-O pair to P=O, as
    most texts draw it, instead of the crossed O-C to C=C and P-C to P=O).
    """
    src, snk = [], []
    for a in sorted(set(lp0) | set(lp1)):
        d = lp1.get(a, 0) - lp0.get(a, 0)
        src += [("lp", a)] * max(0, -d)
        snk += [("atom", a)] * max(0, d)
    for k in sorted(set(b0) | set(b1)):
        d = b1.get(k, 0) - b0.get(k, 0)
        src += [("bond", k)] * max(0, -d)
        snk += [("between", k)] * max(0, d)
    if len(src) != len(snk):
        raise SystemExit(f"{where}: electrons not conserved ({len(src)} sources, {len(snk)} sinks)")
    if not 1 <= len(src) <= 4:
        raise SystemExit(f"{where}: {len(src)} arrows is outside 1-4")

    def ok(s, t) -> bool:
        if s[0] == "lp":
            return t[0] == "between" and s[1] in t[1]
        if t[0] == "atom":
            return t[1] in s[1]
        return len(set(s[1]) & set(t[1])) == 1

    sols = set()
    for perm in itertools.permutations(range(len(snk))):
        pairs = tuple(sorted((src[i], snk[j]) for i, j in enumerate(perm)))
        if all(ok(s, t) for s, t in pairs):
            sols.add(pairs)
    if not sols:
        raise SystemExit(f"{where}: no curved arrows explain this step")
    sols = sorted(sols)
    if len(sols) > 1 and not ambiguous_ok:
        raise SystemExit(f"{where}: {len(sols)} arrow sets explain this step")
    if en is not None and len(sols) > 1:
        def pivot_en(sol) -> float:
            return sum(en[next(iter(set(s[1]) & set(t[1])))] for s, t in sol if s[0] == "bond" and t[0] == "between")
        best = max(pivot_en(x) for x in sols)
        tops = [x for x in sols if pivot_en(x) == best]
        if len(tops) > 1:
            raise SystemExit(f"{where}: electronegativity leaves {len(tops)} arrow sets tied")
        sols = tops
    pairs = list(sols[0])

    # Order: an arrow comes before one whose source sits on its sink (push order), lone pairs first.
    def atoms_of(x):
        return {x[1]} if x[0] in ("lp", "atom") else set(x[1])

    ordered = []
    rest = sorted(pairs, key=lambda p: (p[0][0] != "lp", str(p)))
    while rest:
        for p in rest:
            blockers = [q for q in rest if q is not p and atoms_of(q[1]) & atoms_of(p[0]) and not (atoms_of(p[1]) & atoms_of(q[0]))]
            if not blockers:
                break
        else:
            p = rest[0]
        ordered.append(p)
        rest.remove(p)
    arrows = []
    for i, (s, t) in enumerate(ordered):
        source = {"lonePair": f"a{s[1]}"} if s[0] == "lp" else {"bond": f"b{s[1][0]}-{s[1][1]}"}
        sink = {"atom": f"a{t[1]}"} if t[0] == "atom" else {"between": [f"a{t[1][0]}", f"a{t[1][1]}"]}
        arrows.append({"id": f"e{i + 1}", "electrons": 2, "source": source, "sink": sink})
    return arrows


# ---------------------------------------------------------------------------
# Layout: CoordGen per state, fragments glide onto the previous state
# ---------------------------------------------------------------------------

SCALE = 1 / 1.5  # RDKit bond length 1.5 -> 1


def display_mol(m: Chem.Mol, shown_h: set[int]) -> Chem.Mol:
    rw = Chem.RWMol(m)
    for a in sorted((a.GetIdx() for a in m.GetAtoms() if a.GetAtomicNum() == 1 and mapno(a) not in shown_h), reverse=True):
        rw.RemoveAtom(a)
    out = rw.GetMol()
    out.UpdatePropertyCache(strict=False)
    return out


# Exo bonds on a small ring atom fan out round the outside bisector. CoordGen spreads two substituents on a
# 4-ring corner evenly over the 270 degrees outside, which puts each one straight on from a ring bond: the
# oxaphosphetane came out as a # grid with no ring to see. Textbooks draw them pinched toward the bisector.
RING_FAN = {3: 25.0, 4: 25.0, 5: 30.0, 6: 30.0}


def fan_ring_substituents(s: Chem.Mol, xy: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Keep the ring as RDKit drew it; turn each substituent (with everything behind it) about its ring atom so
    one substituent sits on the outside bisector and two sit at +/- RING_FAN degrees from it."""
    out = list(xy)
    Chem.GetSymmSSSR(s)  # unsanitized fragments carry no ring info until asked
    ri = s.GetRingInfo()
    for ring in ri.AtomRings():
        if len(ring) not in RING_FAN or any(s.GetAtomWithIdx(i).GetIsAromatic() for i in ring):
            continue
        rset = set(ring)
        for at in ring:
            if ri.NumAtomRings(at) != 1:
                continue
            a = s.GetAtomWithIdx(at)
            rn = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() in rset]
            ex = [n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() not in rset]
            if len(rn) != 2 or not 1 <= len(ex) <= 2:
                continue
            cx, cy = out[at]
            u = [(out[n][0] - cx, out[n][1] - cy) for n in rn]
            u = [(p[0] / math.hypot(*p), p[1] / math.hypot(*p)) for p in u]
            bx, by = -(u[0][0] + u[1][0]), -(u[0][1] + u[1][1])
            if math.hypot(bx, by) < 1e-6:
                continue
            base = math.atan2(by, bx)
            # everything hanging off each substituent; a branch that reaches back into the ring is left alone
            subs = []
            for e in ex:
                seen, todo = {at, e}, [e]
                while todo:
                    k = todo.pop()
                    for n in s.GetAtomWithIdx(k).GetNeighbors():
                        if n.GetIdx() not in seen:
                            seen.add(n.GetIdx())
                            todo.append(n.GetIdx())
                seen.discard(at)
                if seen & rset:
                    subs = []
                    break
                rel = math.atan2(out[e][1] - cy, out[e][0] - cx) - base
                subs.append((math.atan2(math.sin(rel), math.cos(rel)), e, seen))
            if not subs:
                continue
            subs.sort()
            fan = math.radians(RING_FAN[len(ring)])
            targets = [0.0] if len(subs) == 1 else [-fan, fan]
            for (rel, e, branch), t in zip(subs, targets):
                turn = base + t - math.atan2(out[e][1] - cy, out[e][0] - cx)
                c, sn = math.cos(turn), math.sin(turn)
                for k in branch:
                    x, y = out[k][0] - cx, out[k][1] - cy
                    out[k] = (cx + c * x - sn * y, cy + sn * x + c * y)
    return out


def free_layout(m: Chem.Mol) -> dict[int, tuple[float, float]]:
    """Each fragment laid out alone, then placed left to right in the order of its first atom."""
    pos: dict[int, tuple[float, float]] = {}
    x0 = 0.0
    frags = Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False)
    for frag in sorted(frags, key=lambda f: min(mapno(m.GetAtomWithIdx(i)) for i in f)):
        sub = Chem.RWMol(m)
        for i in sorted(set(range(m.GetNumAtoms())) - set(frag), reverse=True):
            sub.RemoveAtom(i)
        s = sub.GetMol()
        s.UpdatePropertyCache(strict=False)
        rdDepictor.SetPreferCoordGen(True)
        rdDepictor.Compute2DCoords(s)
        conf = s.GetConformer()
        xy = fan_ring_substituents(s, [(conf.GetAtomPosition(i).x, conf.GetAtomPosition(i).y) for i in range(s.GetNumAtoms())])
        xs = [p[0] * SCALE for p in xy]
        ys = [p[1] * SCALE for p in xy]
        dx = x0 - min(xs)
        cy = (min(ys) + max(ys)) / 2
        for i, a in enumerate(s.GetAtoms()):
            pos[mapno(a)] = (xs[i] + dx, ys[i] - cy)
        x0 = max(xs) + dx + 1.6
    return pos


def kabsch(src: list[tuple[float, float]], dst: list[tuple[float, float]]):
    """Best rigid 2-D fit of src onto dst (rotation, optional mirror, translation)."""
    n = len(src)
    sx = sum(p[0] for p in src) / n
    sy = sum(p[1] for p in src) / n
    dx = sum(p[0] for p in dst) / n
    dy = sum(p[1] for p in dst) / n
    best = None
    for mirror in (1, -1):
        a = b = 0.0
        for (x, y), (u, v) in zip(src, dst):
            x, y = x - sx, (y - sy) * mirror
            u, v = u - dx, v - dy
            a += x * u + y * v
            b += x * v - y * u
        th = math.atan2(b, a)
        c, s = math.cos(th), math.sin(th)

        def f(p, c=c, s=s, mirror=mirror):
            x, y = p[0] - sx, (p[1] - sy) * mirror
            return (c * x - s * y + dx, s * x + c * y + dy)

        err = sum((f(p)[0] - q[0]) ** 2 + (f(p)[1] - q[1]) ** 2 for p, q in zip(src, dst))
        if best is None or err < best[0] - 1e-9:
            best = (err, f)
    return best[1]


def glide_layout(m: Chem.Mol, prev: dict[int, tuple[float, float]]) -> dict[int, tuple[float, float]]:
    fresh = free_layout(m)
    out: dict[int, tuple[float, float]] = {}
    right = max((p[0] for p in prev.values()), default=0.0) + 1.6
    for frag in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False):
        ids = [mapno(m.GetAtomWithIdx(i)) for i in frag]
        shared = [i for i in ids if i in prev]
        if len(shared) >= 2:
            f = kabsch([fresh[i] for i in shared], [prev[i] for i in shared])
            for i in ids:
                out[i] = f(fresh[i])
        else:
            if shared:
                ax, ay = prev[shared[0]]
                bx, by = fresh[shared[0]]
            else:
                xs = [fresh[i][0] for i in ids]
                ax, ay, bx, by = right, 0.0, min(xs), 0.0
                right += max(xs) - min(xs) + 1.6
            for i in ids:
                out[i] = (fresh[i][0] - bx + ax, fresh[i][1] - by + ay)
    return separate(m, out)


def pre_associate(before: Chem.Mol, after: Chem.Mol, pos0: dict[int, tuple[float, float]], shown_h: set[int]) -> dict[int, tuple[float, float]]:
    """A step that joins two molecules by two new bonds at once (the Wittig [2+2]) starts with both molecules
    already shaped and turned as they sit in the ring they make: each fragment takes its atoms' places from
    RDKit's own layout of the product, the bigger one fitted onto where it was, the smaller one held 0.9 bonds
    further out than bonding distance. Laid out alone, the ylide put its C between the ketone's O and the P, so
    the O-P arrow had to cross the C and its bonds (round 3 critic)."""
    frags = [[mapno(before.GetAtomWithIdx(i)) for i in f] for f in Chem.GetMolFrags(before, asMols=False, sanitizeFrags=False)]
    frag_of = {i: k for k, f in enumerate(frags) for i in f}
    _, b0 = graph(before)
    _, b1 = graph(after)
    new = [(i, j) for (i, j) in b1 if (i, j) not in b0 and frag_of.get(i) != frag_of.get(j) and i in frag_of and j in frag_of]
    pairs = {tuple(sorted((frag_of[i], frag_of[j]))) for i, j in new}
    if len(new) < 2 or len(pairs) != 1:
        return pos0
    fa, fb = next(iter(pairs))
    big, small = (frags[fa], frags[fb]) if len(frags[fa]) >= len(frags[fb]) else (frags[fb], frags[fa])
    p1 = free_layout(display_mol(after, shown_h))
    big = [i for i in big if i in p1 and i in pos0]
    small = [i for i in small if i in p1 and i in pos0]
    if len(big) < 2 or not small:
        return pos0
    f = kabsch([p1[i] for i in big], [pos0[i] for i in big])
    out = dict(pos0)
    for i in big + small:
        out[i] = f(p1[i])
    bx = sum(out[i][0] for i in big) / len(big)
    by = sum(out[i][1] for i in big) / len(big)
    sx = sum(out[i][0] for i in small) / len(small)
    sy = sum(out[i][1] for i in small) / len(small)
    n = math.hypot(sx - bx, sy - by) or 1.0
    push = 0.9 * SCALE * 1.0  # CoordGen draws a bond about 1.0 before SCALE
    for i in small:
        out[i] = (out[i][0] + (sx - bx) / n * push, out[i][1] + (sy - by) / n * push)
    return out


GAP = 1.3  # closest two atoms of different fragments may sit, in bond lengths


def separate(m: Chem.Mol, pos: dict[int, tuple[float, float]]) -> dict[int, tuple[float, float]]:
    """Fitting fragments onto where their atoms were can stack a new adduct on a bystander (a water).
    Keep the biggest fragment where it is and slide each smaller one straight away until it clears."""
    frags = sorted(
        ([mapno(m.GetAtomWithIdx(i)) for i in f] for f in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False)),
        key=lambda ids: (-len(ids), min(ids)),
    )
    placed: list[int] = []
    out = dict(pos)
    for ids in frags:
        if placed:
            pcx = sum(out[i][0] for i in placed) / len(placed)
            pcy = sum(out[i][1] for i in placed) / len(placed)
            fcx = sum(out[i][0] for i in ids) / len(ids)
            fcy = sum(out[i][1] for i in ids) / len(ids)
            dx, dy = fcx - pcx, fcy - pcy
            n = math.hypot(dx, dy)
            dx, dy = (dx / n, dy / n) if n > 1e-6 else (1.0, 0.0)
            for _ in range(200):
                close = min(math.hypot(out[i][0] - out[j][0], out[i][1] - out[j][1]) for i in ids for j in placed)
                if close >= GAP:
                    break
                for i in ids:
                    out[i] = (out[i][0] + dx * 0.15, out[i][1] + dy * 0.15)
        placed += ids
    return out


# ---------------------------------------------------------------------------
# Writing states
# ---------------------------------------------------------------------------


def label_of(a: Chem.Atom) -> str | None:
    return R_LABEL[a.GetIsotope()] if a.GetAtomicNum() == 0 else None


def gen_species(m: Chem.Mol, shown_h: set[int], pos: dict[int, tuple[float, float]], arrowed: set[int]) -> list[dict]:
    disp = display_mol(m, shown_h)
    full = {mapno(a): a for a in m.GetAtoms()}
    out = []
    for frag in Chem.GetMolFrags(disp, asMols=False, sanitizeFrags=False):
        ids = sorted(mapno(disp.GetAtomWithIdx(i)) for i in frag)
        atoms = []
        for i in ids:
            a = full[i]
            hidden = sum(1 for n in a.GetNeighbors() if n.GetAtomicNum() == 1 and mapno(n) not in shown_h)
            row = {
                "id": f"a{i}",
                "el": "*" if a.GetAtomicNum() == 0 else a.GetSymbol(),
                "charge": a.GetFormalCharge(),
                "lonePairs": lone_pairs(a),
                "h": hidden,
                "x": round(pos[i][0], 2),
                "y": round(pos[i][1], 2),
            }
            lab = label_of(a)
            if lab:
                row["label"] = lab
            atoms.append(row)
        idset = set(ids)
        bonds = []
        for b in m.GetBonds():
            x, y = sorted((mapno(b.GetBeginAtom()), mapno(b.GetEndAtom())))
            if x in idset and y in idset:
                bonds.append({"id": f"b{x}-{y}", "a": f"a{x}", "b": f"a{y}", "order": int(b.GetBondTypeAsDouble())})
        sp = {"id": f"s{ids[0]}", "atoms": atoms, "bonds": bonds}
        if any(full[i].GetSymbol() in METALS for i in ids) and not (idset & arrowed):
            sp["spectator"] = True
        out.append(sp)
    out.sort(key=lambda s: int(s["id"][1:]))
    return out


def arrow_atoms(arrows: list[dict]) -> set[int]:
    out = set()
    for ar in arrows:
        s, t = ar["source"], ar["sink"]
        if "lonePair" in s:
            out.add(int(s["lonePair"][1:]))
        else:
            x, y = s["bond"][1:].split("-")
            out |= {int(x), int(y)}
        if "atom" in t:
            out.add(int(t["atom"][1:]))
        else:
            out |= {int(t["between"][0][1:]), int(t["between"][1][1:])}
    return out


# ---------------------------------------------------------------------------
# Resonance: written moves, RDKit sanitizes, RULES rank
# ---------------------------------------------------------------------------

EN = {"C": 2.55, "N": 3.04, "O": 3.44, "S": 2.58, "P": 2.19, "B": 2.04, "Br": 2.96, "H": 2.2, "*": 2.55}


def max_e(a: Chem.Atom) -> int:
    if a.GetAtomicNum() == 1:
        return 2
    return 8 if PT.GetRow(a.GetAtomicNum()) == 2 else 12


def try_form(m: Chem.Mol, edits: list[tuple]) -> Chem.Mol | None:
    """Apply bond-order and charge edits, then let RDKit sanitize. None when it is not a legal structure."""
    rw = Chem.RWMol(m)
    for e in edits:
        if e[0] == "bond":
            _, i, j, d = e
            b = rw.GetBondBetweenAtoms(i, j)
            order = int(b.GetBondTypeAsDouble()) + d
            if order < 1 or order > 3:
                return None
            b.SetBondType({1: Chem.BondType.SINGLE, 2: Chem.BondType.DOUBLE, 3: Chem.BondType.TRIPLE}[order])
        else:
            _, i, d = e
            a = rw.GetAtomWithIdx(i)
            a.SetFormalCharge(a.GetFormalCharge() + d)
    out = rw.GetMol()
    try:
        out = seal(out)
        for a in out.GetAtoms():
            if a.GetAtomicNum() and electrons(a) > max_e(a):
                return None
            if a.GetSymbol() in ("N", "O") and electrons(a) < 8:
                return None
    except BaseException:  # noqa: BLE001  (SystemExit from seal/lone_pairs means: not a legal form)
        return None
    return out


def moves(m: Chem.Mol) -> list[Chem.Mol]:
    out = []
    for a in m.GetAtoms():
        if a.GetAtomicNum() <= 1:
            continue
        i = a.GetIdx()
        for nb in a.GetNeighbors():
            j = nb.GetIdx()
            if nb.GetAtomicNum() <= 1:
                continue
            bij = m.GetBondBetweenAtoms(i, j)
            # a. lone pair on a into a-j, while a pi bond j=k goes onto k
            if lone_pairs(a) and bij.GetBondTypeAsDouble() == 1:
                for nb2 in nb.GetNeighbors():
                    k = nb2.GetIdx()
                    if k == i:
                        continue
                    if m.GetBondBetweenAtoms(j, k).GetBondTypeAsDouble() >= 2:
                        f = try_form(m, [("bond", i, j, 1), ("bond", j, k, -1), ("charge", i, 1), ("charge", k, -1)])
                        if f:
                            out.append(f)
            # b. lone pair on a into an electron-poor neighbour j
            if lone_pairs(a) and electrons(nb) < max_e(nb) and nb.GetFormalCharge() > 0:
                f = try_form(m, [("bond", i, j, 1), ("charge", i, 1), ("charge", j, -1)])
                if f:
                    out.append(f)
            # c. a pi bond a=j moves onto j, when j is positive (C=O⁺H to C⁺-OH) or a is P/S and j is C (ylide)
            if bij.GetBondTypeAsDouble() >= 2 and (nb.GetFormalCharge() > 0 or (a.GetSymbol() in ("P", "S") and nb.GetSymbol() == "C")):
                f = try_form(m, [("bond", i, j, -1), ("charge", i, 1), ("charge", j, -1)])
                if f:
                    out.append(f)
            # d. a pi bond j=k shifts toward a cation a
            if a.GetFormalCharge() > 0 and electrons(a) < max_e(a):
                for nb2 in nb.GetNeighbors():
                    k = nb2.GetIdx()
                    if k == i:
                        continue
                    if m.GetBondBetweenAtoms(j, k).GetBondTypeAsDouble() >= 2:
                        f = try_form(m, [("bond", i, j, 1), ("bond", j, k, -1), ("charge", i, -1), ("charge", k, 1)])
                        if f:
                            out.append(f)
    return out


def form_key(m: Chem.Mol) -> tuple:
    return tuple(sorted((mapno(b.GetBeginAtom()), mapno(b.GetEndAtom()), int(b.GetBondTypeAsDouble())) for b in m.GetBonds())) + tuple(
        sorted((mapno(a), a.GetFormalCharge()) for a in m.GetAtoms())
    )


OCTET_ATOMS = ("C", "N", "O", "S", "P")


def expanded(m: Chem.Mol) -> list[str]:
    """Third-row atoms (P, S) drawn with more than 8 electrons: the P=C ylide form puts 10 on P."""
    return [a.GetSymbol() for a in m.GetAtoms() if a.GetSymbol() in ("P", "S") and electrons(a) > 8]


def score(m: Chem.Mol) -> tuple[int, int, int, float]:
    """RULES, in order (one rule set for every atom, so the why lines never disagree):
    1. every C, N, O, S and P has a full octet (no atom short of 8);
    2. no atom past 8 (an expanded octet on P or S counts less);
    3. fewest formal charges;
    4. negative charge on the more electronegative atom (and positive on the less)."""
    deficit = sum(1 for a in m.GetAtoms() if a.GetSymbol() in OCTET_ATOMS and electrons(a) < 8)
    over = len(expanded(m))
    charges = sum(1 for a in m.GetAtoms() if a.GetFormalCharge())
    en = sum(EN.get(a.GetSymbol(), 2.5) * a.GetFormalCharge() for a in m.GetAtoms() if a.GetFormalCharge())
    return (deficit, over, charges, round(en, 3))


def octet_list(m: Chem.Mol) -> str:
    syms = [s for s in OCTET_ATOMS if any(a.GetSymbol() == s for a in m.GetAtoms())]
    return syms[0] if len(syms) == 1 else ", ".join(syms[:-1]) + " and " + syms[-1]


def why_major(best, runner, m, runner_mol=None) -> str:
    if runner is None:
        return "This is the only form that counts."
    if best[0] < runner[0]:
        return f"Every {octet_list(m)} atom has a full octet here."
    if best[1] < runner[1]:
        over = expanded(runner_mol) if runner_mol is not None else []
        return f"No atom goes past 8 electrons here. The other form puts 10 on {over[0] if over else 'P or S'}, so this one counts more."
    if best[2] < runner[2]:
        return "It has the fewest charges."
    neg = [a.GetSymbol() for a in m.GetAtoms() if a.GetFormalCharge() < 0]
    if neg:
        return f"The negative charge sits on {neg[0]}, the more electronegative atom."
    pos = [a.GetSymbol() for a in m.GetAtoms() if a.GetFormalCharge() > 0]
    return f"The positive charge sits on {pos[0] if pos else 'the less electronegative atom'}, which holds it best."


def why_minor(sc, best, m) -> str:
    if sc[0] > best[0]:
        poor = [a.GetSymbol() for a in m.GetAtoms() if a.GetSymbol() in OCTET_ATOMS and electrons(a) < 8]
        return f"{poor[0]} has only six electrons here, so this form counts less."
    if sc[1] > best[1]:
        return f"{expanded(m)[0]} has 10 electrons here, past its octet, so this form counts less."
    if sc[2] > best[2]:
        return "It has more charges, so it counts less."
    neg = [a.GetSymbol() for a in m.GetAtoms() if a.GetFormalCharge() < 0]
    if neg:
        return f"The negative charge sits on {neg[0]}, the less electronegative atom, so it counts less."
    return "The positive charge sits on the more electronegative atom, so it counts less."


def ten_electron_trap(m: Chem.Mol) -> tuple[Chem.Mol, str] | None:
    """The classic wrong push: a lone pair on X⁻ into a neighbouring carbon that already has four bonds."""
    for a in m.GetAtoms():
        if a.GetFormalCharge() < 0 and lone_pairs(a) and a.GetSymbol() in ("O", "N", "C"):
            for nb in a.GetNeighbors():
                if nb.GetSymbol() == "C" and bond_sum(nb) == 4 and all(b.GetBondTypeAsDouble() == 1 for b in nb.GetBonds()):
                    rw = Chem.RWMol(m)
                    rw.GetBondBetweenAtoms(a.GetIdx(), nb.GetIdx()).SetBondType(Chem.BondType.DOUBLE)
                    rw.GetAtomWithIdx(a.GetIdx()).SetFormalCharge(a.GetFormalCharge() + 1)
                    # Five bonds and no lone pair on C: formal charge 4 - 0 - 5 = -1, so the net charge is kept.
                    rw.GetAtomWithIdx(nb.GetIdx()).SetFormalCharge(nb.GetFormalCharge() - 1)
                    t = rw.GetMol()
                    if sum(x.GetFormalCharge() for x in t.GetAtoms()) != sum(x.GetFormalCharge() for x in m.GetAtoms()):
                        raise SystemExit("10-electron trap changed the net charge")
                    t.UpdatePropertyCache(strict=False)
                    return t, "C would have 10 electrons. C, N and O hold at most 8, so this form does not exist."
    return None


def frag_mol(m: Chem.Mol, frag: tuple[int, ...]) -> Chem.Mol:
    rw = Chem.RWMol(m)
    for i in sorted(set(range(m.GetNumAtoms())) - set(frag), reverse=True):
        rw.RemoveAtom(i)
    out = rw.GetMol()
    out.UpdatePropertyCache(strict=False)
    return out


def species_rows(m: Chem.Mol, shown_h, pos) -> dict:
    rows = gen_species(m, shown_h, pos, set())
    assert len(rows) == 1
    return rows[0]


def resonance_for(state: Chem.Mol, shown_h: set[int], pos, where: str, tautomer: bool, seen: set[str]) -> list[dict] | None:
    """Forms of the key species of a state: its charged, non-metal fragments with 3+ heavy atoms.
    The 10-electron trap is shown once per mechanism (the first alkoxide), so it teaches without repeating."""
    out = []
    for frag in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False):
        f = frag_mol(state, frag)
        heavy = [a for a in f.GetAtoms() if a.GetAtomicNum() != 1]
        charged = any(a.GetFormalCharge() for a in f.GetAtoms())
        if len(heavy) < 3 or any(a.GetSymbol() in METALS for a in f.GetAtoms()):
            continue
        if not charged and not tautomer:
            continue
        forms = {form_key(f): f}
        frontier = [f]
        n0 = sum(1 for a in f.GetAtoms() if a.GetFormalCharge())
        cap = n0 + (2 if n0 == 0 else 0)  # an ion's forms never add charges; a neutral one may split one pair
        for _ in range(3):
            nxt = []
            for g in frontier:
                for h in moves(g):
                    k = form_key(h)
                    if k not in forms and sum(1 for a in h.GetAtoms() if a.GetFormalCharge()) <= cap:
                        forms[k] = h
                        nxt.append(h)
            frontier = nxt
        # A form with C⁺ and C⁻ at once is two pushes from anything a student would draw: leave it out.
        valid = [g for g in forms.values() if not ({a.GetFormalCharge() for a in g.GetAtoms() if a.GetSymbol() == "C"} >= {1, -1})]
        # Keep the drawn form and the two best others, so a card row stays readable.
        drawn_key = form_key(f)
        others = sorted((g for g in valid if form_key(g) != drawn_key), key=score)[:2]
        valid = [f, *others]
        traps = []
        t = ten_electron_trap(f) if "10e" not in seen else None
        if t:
            traps.append(t)
            seen.add("10e")
        if tautomer and not charged:
            enum = rdMolStandardize.TautomerEnumerator()
            plain = Chem.RemoveHs(f)
            canon_t = enum.Canonicalize(plain)
            if Chem.MolToSmiles(canon_t) != Chem.MolToSmiles(plain):
                traps.append(("TAUT", canon_t))
        if len(valid) == 1 and not traps:
            continue
        scored = sorted(valid, key=lambda g: (score(g), form_key(g) != drawn_key))
        best = score(scored[0])
        runner = score(scored[1]) if len(scored) > 1 else None
        runner_mol = scored[1] if len(scored) > 1 else None
        tie = runner is not None and runner == best
        lp0, b0 = graph(f)
        rows = []
        for g in sorted(valid, key=lambda g: form_key(g) != drawn_key):
            sc = score(g)
            if sc == best:
                contributes = "major"
                why = "Both forms have full octets and the same number of charges, so both count as major." if tie else why_major(best, runner, g, runner_mol)
            else:
                contributes = "minor"
                why = why_minor(sc, best, g)
            arrows = []
            if form_key(g) != drawn_key:
                lp1, b1 = graph(g)
                arrows = derive_arrows(lp0, b0, lp1, b1, f"{where} resonance", True)
            sp = species_rows(g, shown_h, pos)
            rows.append({"species": sp, "arrows": arrows, "contributes": contributes, "why": text_ok(why, where)})
        for trap in traps:
            if trap[0] == "TAUT":
                taut = trap[1]
                sp = taut_species(taut, f, pos)
                rows.append({"species": sp, "arrows": [], "contributes": "none", "why": "An H moved, so this is a different molecule. Resonance never moves atoms."})
            else:
                g, why = trap
                lp_bad = {mapno(a): max(0, (outer(a) - a.GetFormalCharge() - bond_sum(a)) // 2) if a.GetAtomicNum() else 0 for a in g.GetAtoms()}
                _, b1 = graph_loose(g)
                arrows = derive_arrows(lp0, b0, lp_bad, b1, f"{where} trap", True)
                sp = species_rows_loose(g, shown_h, pos, lp_bad)
                rows.append({"species": sp, "arrows": arrows, "contributes": "none", "why": why})
        majors = sum(1 for r in rows if r["contributes"] == "major")
        if majors != 1 and not tie:
            raise SystemExit(f"{where}: {majors} major forms and no tie")
        out.extend(rows)
    return out or None


def graph_loose(m):
    bonds = {}
    for b in m.GetBonds():
        x, y = sorted((mapno(b.GetBeginAtom()), mapno(b.GetEndAtom())))
        bonds[(x, y)] = int(b.GetBondTypeAsDouble())
    return None, bonds


def species_rows_loose(g: Chem.Mol, shown_h, pos, lp_bad) -> dict:
    """A trap form RDKit cannot sanitize (10 electrons on C): written from the same atoms, charges as pushed."""
    full = {mapno(a): a for a in g.GetAtoms()}
    ids = sorted(i for i, a in full.items() if a.GetAtomicNum() != 1 or i in shown_h)
    atoms = []
    for i in ids:
        a = full[i]
        hidden = sum(1 for n in a.GetNeighbors() if n.GetAtomicNum() == 1 and mapno(n) not in shown_h)
        row = {"id": f"a{i}", "el": "*" if a.GetAtomicNum() == 0 else a.GetSymbol(), "charge": a.GetFormalCharge(), "lonePairs": lp_bad[i], "h": hidden, "x": round(pos[i][0], 2), "y": round(pos[i][1], 2)}
        if label_of(a):
            row["label"] = label_of(a)
        atoms.append(row)
    idset = set(ids)
    bonds = []
    for b in g.GetBonds():
        x, y = sorted((mapno(b.GetBeginAtom()), mapno(b.GetEndAtom())))
        if x in idset and y in idset:
            bonds.append({"id": f"b{x}-{y}", "a": f"a{x}", "b": f"a{y}", "order": int(b.GetBondTypeAsDouble())})
    return {"id": f"s{ids[0]}", "atoms": atoms, "bonds": bonds}


def taut_species(taut: Chem.Mol, f: Chem.Mol, pos) -> dict:
    """The tautomer RDKit's enumerator gives, drawn on the same heavy atoms (H counts written beside the letters)."""
    heavy = [a for a in f.GetAtoms() if a.GetAtomicNum() > 1 or a.GetAtomicNum() == 0]
    if taut.GetNumAtoms() != len(heavy):
        raise SystemExit("tautomer changed the heavy atoms")
    atoms = []
    for a, t in zip(heavy, taut.GetAtoms()):
        if a.GetSymbol() != t.GetSymbol():
            raise SystemExit("tautomer atom order moved")
        i = mapno(a)
        row = {"id": f"a{i}", "el": "*" if t.GetAtomicNum() == 0 else t.GetSymbol(), "charge": t.GetFormalCharge(), "lonePairs": 0 if t.GetAtomicNum() == 0 else (outer(t) - t.GetFormalCharge() - bond_sum(t) - t.GetTotalNumHs()) // 2, "h": t.GetTotalNumHs(), "x": round(pos[i][0], 2), "y": round(pos[i][1], 2)}
        if label_of(t):
            row["label"] = label_of(t)
        atoms.append(row)
    ids = [mapno(a) for a in heavy]
    bonds = []
    for b in taut.GetBonds():
        x, y = sorted((ids[b.GetBeginAtomIdx()], ids[b.GetEndAtomIdx()]))
        bonds.append({"id": f"b{x}-{y}", "a": f"a{x}", "b": f"a{y}", "order": int(b.GetBondTypeAsDouble())})
    return {"id": f"s{min(ids)}", "atoms": atoms, "bonds": bonds}


# ---------------------------------------------------------------------------
# STEPS: the one hand judgement per elementary step (a mapped reaction SMARTS)
# ---------------------------------------------------------------------------


@dataclass
class St:
    kind: str
    caption: str
    smarts: str
    add: list[str] = field(default_factory=list)  # species that join the scene before this step
    drop: list[str] = field(default_factory=list)  # finished byproducts that leave the scene before this step
    ambiguous_ok: bool = False
    tautomer: bool = False
    en_pivot: bool = False  # settle an ambiguous arrow set by electronegativity (see derive_arrows)


C_O = "[C;!$(C-[#7,#8,#16]);!$(C=[#6]):1]=[O+0:2]"
H3O = "[#1:7]-[O+:8](-[#1:5])-[#1:6]"
H3O_OUT = "[O+0:8](-[#1:5])-[#1:6]"
WATER = "[#1:7]-[O+0;X2:8]-[#1:6]"  # used as a base: H7 is the one it keeps
WATER_ACID = "[#1:7]-[O+:8](-[#1:5])-[#1:6]"
OXONIUM = "[O+;!$([O+](-[#1])(-[#1])-[#1]):3]-[#1:4]"  # an O⁺-H that is not H₃O⁺


def deprotonate_oxonium(caption="Water takes H⁺ off the O⁺.") -> St:
    return St("proton_transfer", caption, f"({OXONIUM}.[#1:5]-[O+0;X2:8]-[#1:6])>>([O+0:3].[#1:4]-[O+:8](-[#1:5])-[#1:6])")


def protonate_carbonyl() -> St:
    return St("proton_transfer", "H₃O⁺ puts H⁺ on the C=O oxygen. Now the carbon is even more open to attack.",
              f"({C_O}.{H3O})>>([C:1]=[O+:2]-[#1:7].{H3O_OUT})")


def attack_on_protonated(nu_el: str, nu_r: str, caption: str) -> St:
    """A neutral X-H nucleophile (X = O, N or S) adds to a protonated C=O or C=X⁺."""
    return St("nucleophilic_attack", caption,
              f"([C:1]=[O+:2]-[#1:9].[#1:3]-[{nu_el}+0:4]-[{nu_r}:5])>>([C:1](-[{nu_el}+:4](-[#1:3])-[*:5])-[O+0:2]-[#1:9])")


WORKUP = St("proton_transfer", "Acid workup: the O⁻ takes H⁺ from H₃O⁺.",
            f"([O-;!$([O-]-[#1]):1].{H3O})>>([O+0:1]-[#1:7].{H3O_OUT})", add=["[OH3+]"])


def amine_route(amine: str, nr: str, enamine: bool, hydrazine: bool) -> tuple[list[str], list[St]]:
    who = "The hydrazine N" if hydrazine else "The amine N"
    steps = [
        protonate_carbonyl(),
        St("nucleophilic_attack", f"{who} attacks the C=O carbon.",
           f"([C:1]=[O+:2]-[#1:3].[N+0;X3:4](-[#1:5])-[{nr}:6])>>([C:1](-[N+:4](-[#1:5])-[*:6])-[O+0:2]-[#1:3])"),
        St("proton_transfer", "Water takes H⁺ off the N⁺.",
           "([N+:4]-[#1:5].[#1:7]-[O+0;X2:8]-[#1:6])>>([N+0:4].[#1:5]-[O+:8](-[#1:7])-[#1:6])"),
        St("proton_transfer", "H₃O⁺ puts H⁺ on the OH, so it can leave as water.",
           f"([C:1](-[O+0:2]-[#1:3])-[N+0:9].{H3O})>>([C:1](-[O+:2](-[#1:3])-[#1:7])-[N:9].{H3O_OUT})"),
        St("leaving_group_departure", "The N lone pair pushes in and water leaves. That makes an iminium ion.",
           "([C:1](-[O+:2](-[#1:3])-[#1:4])-[N+0:5])>>([C:1]=[N+:5].[O+0:2](-[#1:3])-[#1:4])"),
    ]
    if enamine:
        steps.append(St("proton_transfer", "Water takes H⁺ from the carbon next door. The C=N⁺ electrons go to N, giving C=C.",
                        "([CX4:9](-[#1:10])-[C:1]=[N+:2].[#1:7]-[O+0;X2:8]-[#1:6])>>([C:9]=[C:1]-[N+0:2].[#1:10]-[O+:8](-[#1:7])-[#1:6])"))
    else:
        steps.append(St("proton_transfer", "Water takes H⁺ off the N⁺. The C=N is done.",
                        "([C:1]=[N+:2]-[#1:3].[#1:7]-[O+0;X2:8]-[#1:6])>>([C:1]=[N+0:2].[#1:3]-[O+:8](-[#1:7])-[#1:6])"))
    return ["[OH3+]", amine], steps


def acetal_route(nu: str, el: str, ring: bool) -> tuple[list[str], list[St]]:
    word = "thiol S" if el == "S" else "alcohol O"
    start = ["[OH3+]", nu] if ring else ["[OH3+]", nu, nu]
    steps = [
        protonate_carbonyl(),
        attack_on_protonated(el, "#6,#0", f"The {word} attacks the C=O carbon."),
        deprotonate_oxonium(f"Water takes H⁺ off the {el}⁺."),
        St("proton_transfer", "H₃O⁺ puts H⁺ on the OH, so it can leave as water.",
           f"([C:1](-[O+0:2]-[#1:3])-[{el}+0:9].{H3O})>>([C:1](-[O+:2](-[#1:3])-[#1:7])-[{el}:9].{H3O_OUT})"),
        St("leaving_group_departure", f"The {el} lone pair pushes in and water leaves.",
           f"([C:1](-[O+:2](-[#1:3])-[#1:4])-[{el}+0:5])>>([C:1]=[{el}+:5].[O+0:2](-[#1:3])-[#1:4])"),
        St("ring_closure" if ring else "nucleophilic_attack",
           (f"The other {'SH' if el == 'S' else 'OH'} on the same chain attacks the C={el}⁺ carbon. The ring closes."
            if ring else f"The second alcohol attacks the C={el}⁺ carbon."),
           f"([C:1]=[{el}+:2].[#1:3]-[{el}+0:4]-[#6,#0:5])>>([C:1](-[{el}+:4](-[#1:3])-[*:5])-[{el}+0:2])"),
        deprotonate_oxonium(f"Water takes H⁺ off the {el}⁺. The {'thioacetal' if el == 'S' else 'acetal'} is done.") if el == "O" else
        St("proton_transfer", "Water takes H⁺ off the S⁺. The thioacetal is done.",
           "([S+:3]-[#1:4].[#1:5]-[O+0;X2:8]-[#1:6])>>([S+0:3].[#1:4]-[O+:8](-[#1:5])-[#1:6])"),
    ]
    if el == "S":
        steps[2] = St("proton_transfer", "Water takes H⁺ off the S⁺.",
                      "([S+:3]-[#1:4].[#1:5]-[O+0;X2:8]-[#1:6])>>([S+0:3].[#1:4]-[O+:8](-[#1:5])-[#1:6])")
    return start, steps


HYDRATE_ACID = [
    protonate_carbonyl(),
    attack_on_protonated("O", "#1", "Water attacks the C=O carbon."),
    deprotonate_oxonium("A second water takes H⁺ off the O⁺."),
]

ENOL_ACID = [
    protonate_carbonyl(),
    St("proton_transfer", "Water takes H⁺ from the carbon next to C=O. The C=O⁺ electrons go to O, giving the enol.",
       "([CX4:9](-[#1:10])-[C:1]=[O+:2].[#1:7]-[O+0;X2:8]-[#1:6])>>([C:9]=[C:1]-[O+0:2].[#1:10]-[O+:8](-[#1:7])-[#1:6])"),
]

ENOLATE = St("proton_transfer", "OH⁻ takes H⁺ from the carbon next to C=O. That makes the enolate.",
             "([CX4:9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])")


def mechanisms(rx_id: str, vid: str) -> list[tuple[str, str, list[str], list[St]]] | dict:
    """(condition id, label, starting species after the substrate, steps), or {"unknown": line}."""
    if rx_id == "hydride-reduction":
        return [("neutral", "With NaBH₄", ["[BH4-]", "[Na+]"], [
            St("nucleophilic_attack", "A B-H bond hands H⁻ to the C=O carbon. The pi electrons go to O.",
               f"({C_O}.[B-:3]-[#1:4])>>([C:1](-[#1:4])-[O-:2].[B+0:3])"),
            St("proton_transfer", "The O⁻ takes H⁺ from methanol.",
               "([O-;$([O-]-C):1].[#1:2]-[O+0:3]-[CX4:4])>>([O+0:1]-[#1:2].[O-:3]-[C:4])", add=["CO"]),
        ]), ("lialh4", "With LiAlH₄, then acid", ["[AlH4-]", "[Li+]"], [
            St("nucleophilic_attack", "An Al-H bond hands H⁻ to the C=O carbon. The pi electrons go to O.",
               f"({C_O}.[Al-:3]-[#1:4])>>([C:1](-[#1:4])-[O-:2].[Al+0:3])"),
            WORKUP,
        ])]
    if rx_id == "grignard":
        return [("neutral", "Grignard, then acid", ["[3*][Mg]Br"], [
            St("nucleophilic_attack", "The C-Mg bond attacks the C=O carbon. The pi electrons go to O.",
               f"({C_O}.[#0,#6:3]-[Mg+0:4])>>([C:1](-[*:3])-[O-:2].[Mg+:4])"),
            WORKUP,
        ])]
    if rx_id == "acetylide":
        return [("neutral", "Acetylide, then acid", ["[3*]C#[C-]", "[Na+]"], [
            St("nucleophilic_attack", "The C⁻ of the acetylide attacks the C=O carbon.",
               f"({C_O}.[C-:3]#[C:4])>>([C:1](-[C+0:3]#[C:4])-[O-:2])"),
            WORKUP,
        ])]
    if rx_id == "cyanohydrin":
        return [("neutral", "With CN⁻ and HCN", ["[C-]#N", "C#N", "[Na+]"], [
            St("nucleophilic_attack", "CN⁻ attacks the C=O carbon. The pi electrons go to O.",
               f"({C_O}.[C-:3]#[N:4])>>([C:1](-[C+0:3]#[N:4])-[O-:2])"),
            St("proton_transfer", "The O⁻ takes H⁺ from HCN. That makes a new CN⁻.",
               "([O-:1].[#1:2]-[C+0:3]#[N:4])>>([O+0:1]-[#1:2].[C-:3]#[N:4])"),
        ])]
    if rx_id == "hydrate":
        return [
            ("acid", "In acid", ["[OH3+]", "O", "O"], HYDRATE_ACID),
            ("base", "In base", ["[OH-]", "O", "[Na+]"], [
                St("nucleophilic_attack", "OH⁻ attacks the C=O carbon. The pi electrons go to O.",
                   f"({C_O}.[O-:3]-[#1:4])>>([C:1](-[O+0:3]-[#1:4])-[O-:2])"),
                St("proton_transfer", "The O⁻ takes H⁺ from water, giving OH⁻ back.",
                   "([O-;$([O-]-C):1].[#1:2]-[O+0;X2:3]-[#1:4])>>([O+0:1]-[#1:2].[O-:3]-[#1:4])"),
            ]),
        ]
    if rx_id == "hemiacetal":
        return [
            ("acid", "In acid", ["[OH3+]", "[3*]O"], [
                protonate_carbonyl(),
                attack_on_protonated("O", "#0", "The alcohol O attacks the C=O carbon."),
                deprotonate_oxonium("Water takes H⁺ off the O⁺. The hemiacetal is done."),
            ]),
            ("base", "In base", ["[3*][O-]", "[3*]O", "[Na+]"], [
                St("nucleophilic_attack", "The alkoxide R″O⁻ attacks the C=O carbon.",
                   f"({C_O}.[O-:3]-[#0:4])>>([C:1](-[O+0:3]-[*:4])-[O-:2])"),
                St("proton_transfer", "The O⁻ takes H⁺ from the alcohol, giving R″O⁻ back.",
                   "([O-;$([O-]-C(-O)):1].[#1:2]-[O+0:3]-[#0:4])>>([O+0:1]-[#1:2].[O-:3]-[*:4])"),
            ]),
        ]
    if rx_id == "acetal":
        start, steps = acetal_route("[3*]O", "O", False)
        return [("acid", "In acid", start, steps)]
    if rx_id == "cyclic-acetal":
        start, steps = acetal_route("OCCO", "O", True)
        return [("acid", "In acid", start, steps)]
    if rx_id == "thioacetal-raney":
        start, steps = acetal_route("SCCCS", "S", True)
        return [("acid", "Step 1, in acid", start, steps, "Step 2 happens on the nickel surface and is not shown.")]
    if rx_id == "imine":
        start, steps = amine_route("[3*]N", "#0", False, False)
        return [("acid", "Mild acid", start, steps)]
    if rx_id == "enamine":
        start, steps = amine_route("[3*]N[3*]", "#0", True, False)
        return [("acid", "Mild acid", start, steps)]
    if rx_id == "wolff-kishner":
        start, steps = amine_route("NN", "N", False, True)
        steps = steps + [
            St("proton_transfer", "KOH is added. OH⁻ takes H⁺ from the leftover H₃O⁺, so the acid is used up.",
               "([O-;X1:1]-[#1:2].[#1:3]-[O+:4](-[#1:5])-[#1:6])>>([O+0:1](-[#1:2])-[#1:3].[O+0:4](-[#1:5])-[#1:6])",
               add=["[OH-]", "[K+]"]),
            St("proton_transfer", "OH⁻ takes H⁺ off the NH₂.",
               "([N+0:1](-[#1:2])(-[#1:9])-[N:3]=[C:4].[O-:5]-[#1:6])>>([N-:1](-[#1:9])-[N:3]=[C:4].[#1:2]-[O+0:5]-[#1:6])",
               add=["[OH-]", "[K+]"]),
            St("proton_transfer", "The carbon takes H⁺ from water. N=N forms.",
               "([N-:1]-[N:3]=[C:4].[#1:5]-[O+0;X2:6]-[#1:7])>>([N+0:1]=[N:3]-[C:4]-[#1:5].[O-:6]-[#1:7])"),
            St("proton_transfer", "OH⁻ takes the last H⁺ off N.",
               "([N+0:1](-[#1:2])=[N:3]-[C:4].[O-:5]-[#1:6])>>([N-:1]=[N:3]-[C:4].[#1:2]-[O+0:5]-[#1:6])"),
            St("leaving_group_departure", "N₂ leaves as a gas. The C-N electrons stay on carbon.",
               "([N-:1]=[N:3]-[C:4])>>([N+0:1]#[N:3].[C-:4])"),
            St("proton_transfer", "The C⁻ takes H⁺ from water. The carbon is now CH₂ (CH₃ from an aldehyde).",
               "([C-:1].[#1:2]-[O+0;X2:3]-[#1:4])>>([C+0:1]-[#1:2].[O-:3]-[#1:4])"),
        ]
        return [("base", "Hydrazone in mild acid, then hot base", start, steps)]
    if rx_id == "clemmensen":
        return {"unknown": "This happens on the zinc surface, and how is still not settled, so no mechanism is shown."}
    if rx_id == "wittig":
        return [("neutral", "Ylide", ["[3*]C([3*])=P([9*])([9*])[9*]"], [
            St("electron_delocalisation", "The ylide can be drawn as P=C or as P⁺-C⁻. The C⁻ form shows the nucleophile.",
               "([C:1]=[P:2])>>([C-:1]-[P+:2])"),
            St("pericyclic_step", "The C⁻ bonds to the C=O carbon as O bonds to P⁺. A four-membered ring forms.",
               f"({C_O}.[C-:3]-[P+:4])>>([C:1]1-[C+0:3]-[P+0:4]-[O+0:2]-1)"),
            St("pericyclic_step", "The ring falls apart into C=C and Ph₃P=O. The strong P=O bond drives it.",
               "([C:1]1-[C:3]-[P:4]-[O:2]-1)>>([C:1]=[C:3].[P:4]=[O:2])", ambiguous_ok=True, en_pivot=True),
        ])]
    if rx_id == "aldehyde-oxidation":
        if vid == "ketone":
            return []
        return [("acid", "With H₂CrO₄", ["[OH3+]", "O", "O"], HYDRATE_ACID + [
            St("proton_transfer", "H₃O⁺ puts H⁺ on an OH of chromic acid.",
               f"([Cr:1]-[O+0:2]-[#1:3].{H3O})>>([Cr:1]-[O+:2](-[#1:3])-[#1:7].{H3O_OUT})", add=["O[Cr](=O)(=O)O"]),
            St("concerted_substitution", "An OH of the hydrate bonds to Cr as water leaves Cr.",
               "([C:1](-[O+0:2]-[#1:3])(-[O+0:9])-[#1:10].[Cr:4]-[O+:5](-[#1:6])-[#1:11])>>([C:1](-[O+:2](-[#1:3])-[Cr:4])(-[O+0:9])-[#1:10].[O+0:5](-[#1:6])-[#1:11])"),
            St("proton_transfer", "Water takes H⁺ off the O⁺. This is the chromate ester.",
               "([O+:3](-[#1:4])-[Cr:9].[#1:5]-[O+0;X2:8]-[#1:6])>>([O+0:3]-[Cr:9].[#1:4]-[O+:8](-[#1:5])-[#1:6])"),
            St("concerted_elimination", "Water takes the H on carbon. C=O forms and the O-Cr electrons go to Cr.",
               "([C:1](-[#1:10])-[O+0:2]-[Cr:4].[#1:7]-[O+0;X2:8]-[#1:6])>>([C:1]=[O+0:2].[Cr-:4].[#1:10]-[O+:8](-[#1:7])-[#1:6])"),
        ], "Only the chromic acid steps are shown. Tollens (Ag⁺) and KMnO₄ give the same acid.")]
    if rx_id == "baeyer-villiger":
        mig = "[#1:3]" if vid == "aldehyde" else "[2#0:3]"
        who = "The H" if vid == "aldehyde" else "R′, taken here as the more substituted group,"
        return [("neutral", "With a peroxyacid", ["[3*]C(=O)OO"], [
            St("nucleophilic_attack", "The OH oxygen of the peroxyacid attacks the C=O carbon.",
               f"({C_O}.[#1:3]-[O+0:4]-[O:5]-[C:6]=[O:7])>>([C:1](-[O+:4](-[#1:3])-[O:5]-[C:6]=[O:7])-[O-:2])"),
            St("proton_transfer", "H⁺ moves from O⁺ to O⁻. This is the Criegee intermediate.",
               "([O-:1]-[C:2]-[O+:3]-[#1:4])>>([O+0:1](-[#1:4])-[C:2]-[O+0:3])"),
            St("alkyl_shift" if vid == "ketone" else "hydride_shift", f"{who} moves from C to O as the weak O-O bond breaks.",
               f"([O+0:1](-[#1:9])-[C:2](-{mig})-[O+0:4]-[O+0:5]-[C:6]=[O:7])>>([O+:1](-[#1:9])=[C:2]-[O+0:4]-[*:3].[O-:5]-[C:6]=[O:7])"),
            St("proton_transfer", "The carboxylate takes H⁺ off the O⁺.",
               "([O+:1]-[#1:2].[O-:3]-[C:4]=[O:5])>>([O+0:1].[#1:2]-[O+0:3]-[C:4]=[O:5])"),
        ])]
    if rx_id == "cannizzaro":
        if vid == "ketone":
            return []
        return [("base", "In conc. NaOH", ["[9*]C=O", "[OH-]", "[Na+]"], [
            St("nucleophilic_attack", "OH⁻ attacks one aldehyde's C=O carbon.",
               f"({C_O}.[O-:3]-[#1:4])>>([C:1](-[O+0:3]-[#1:4])-[O-:2])"),
            St("hydride_shift", "The O⁻ pushes back down and hands H⁻ to the second aldehyde.",
               f"([O-:1]-[C:2](-[#1:3])-[O+0:4]-[#1:5].[C;!$(C-[#7,#8,#16]):6]=[O+0:7])>>([O+0:1]=[C:2]-[O+0:4]-[#1:5].[C:6](-[#1:3])-[O-:7])"),
            St("proton_transfer", "The acid gives H⁺ to the alkoxide. A carboxylate and an alcohol are left.",
               "([O+0:1](-[#1:2])-[C:3]=[O:4].[O-:5]-[CX4:6])>>([O-:1]-[C:3]=[O:4].[#1:2]-[O+0:5]-[C:6])"),
        ])]
    if rx_id == "keto-enol":
        return [
            ("acid", "In acid", ["[OH3+]", "O"], ENOL_ACID[:1] + [St(**{**ENOL_ACID[1].__dict__, "tautomer": True})]),
            ("base", "In base", ["[OH-]", "[Na+]"], [
                ENOLATE,
                St("proton_transfer", "The O⁻ takes H⁺ from water. That is the enol.",
                   "([O-:1]-[C:2]=[C:3].[#1:4]-[O+0;X2:5]-[#1:6])>>([O+0:1](-[#1:4])-[C:2]=[C:3].[O-:5]-[#1:6])", tautomer=True),
            ]),
        ]
    if rx_id == "alpha-halogenation":
        return [("acid", "In acid", ["[OH3+]", "O", "BrBr"], ENOL_ACID + [
            St("pi_bond_attack", "The enol C=C attacks Br₂ (one X₂). Br⁻ leaves.",
               "([O+0:1](-[#1:9])-[C:2]=[C:3].[Br:4]-[Br:5])>>([O+:1](-[#1:9])=[C:2]-[C:3]-[Br:4].[Br-:5])"),
            deprotonate_oxonium("Water takes H⁺ off the O⁺. One Br is on the α carbon."),
        ])]
    if rx_id == "haloform":
        if vid == "aldehyde":
            return []
        steps: list[St] = []
        for n in range(3):
            steps.append(St("proton_transfer", f"OH⁻ takes an H⁺ from the CH{'₃₂'[n] if n < 2 else ''} next to C=O." if n < 2 else "OH⁻ takes the last H⁺ from that carbon. Each Br makes the next H easier to take.",
                            "([CX4;!$(C-[#0]):9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])",
                            add=["[OH-]"], drop=["O", "[Br-]"]))
            steps.append(St("pi_bond_attack", "The enolate C=C attacks Br₂. Br⁻ leaves.",
                            "([O-:1]-[C:2]=[C:3].[Br:4]-[Br:5])>>([O+0:1]=[C:2]-[C:3]-[Br:4].[Br-:5])", add=["BrBr"]))
        steps += [
            St("nucleophilic_attack", "OH⁻ attacks the C=O carbon.",
               f"({C_O}.[O-:3]-[#1:4])>>([C:1](-[O+0:3]-[#1:4])-[O-:2])", add=["[OH-]"], drop=["O", "[Br-]"]),
            St("leaving_group_departure", "The O⁻ pushes back down and CBr₃⁻ leaves. It is stable enough to go.",
               "([O-:1]-[C:2](-[O+0:3]-[#1:4])-[C:5](-[Br:6])(-[Br:7])-[Br:8])>>([O+0:1]=[C:2]-[O+0:3]-[#1:4].[C-:5](-[Br:6])(-[Br:7])-[Br:8])"),
            St("proton_transfer", "CBr₃⁻ takes H⁺ from the acid. That makes CHBr₃ and the carboxylate.",
               "([O+0:1](-[#1:2])-[C:3]=[O:4].[C-:5])>>([O-:1]-[C:3]=[O:4].[C+0:5]-[#1:2])"),
            St("proton_transfer", "Acid workup: the carboxylate takes H⁺ from H₃O⁺.",
               f"([O-:1]-[C:2]=[O:3].{H3O})>>([O+0:1](-[#1:7])-[C:2]=[O:3].{H3O_OUT})", add=["[OH3+]"]),
        ]
        return [("base", "In base, then acid", ["[Na+]"], steps)]
    if rx_id in ("aldol", "aldol-condensation"):
        sub = ALD_A if vid == "aldehyde" else KET_A
        steps = [
            ENOLATE,
            St("nucleophilic_attack", "The enolate's α carbon attacks the C=O carbon of a second molecule.",
               f"([O-:1]-[C:2]=[C:3].{C_O.replace(':1]', ':4]').replace(':2]', ':5]')})>>([O+0:1]=[C:2]-[C:3]-[C:4]-[O-:5])"),
            St("proton_transfer", "The O⁻ takes H⁺ from water. The aldol is done.",
               "([O-;$([O-]-[CX4]):1].[#1:2]-[O+0;X2:3]-[#1:4])>>([O+0:1]-[#1:2].[O-:3]-[#1:4])"),
        ]
        if rx_id == "aldol-condensation":
            steps += [
                St("proton_transfer", "With heat, OH⁻ takes H⁺ from the carbon between C=O and C-OH.",
                   "([CX4:9](-[#1:10])(-[C:1]=[O+0:2])-[C:11]-[O+0:12]-[#1:13].[O-:8]-[#1:6])>>([C:9](=[C:1]-[O-:2])-[C:11]-[O+0:12]-[#1:13].[#1:10]-[O+0:8]-[#1:6])"),
                St("leaving_group_departure", "The enolate pushes OH⁻ out (E1cB). C=C forms next to C=O.",
                   "([O-:1]-[C:2]=[C:3]-[C:4]-[O+0:5]-[#1:6])>>([O+0:1]=[C:2]-[C:3]=[C:4].[O-:5]-[#1:6])"),
            ]
        return [("base", "In base", [sub, "[OH-]", "O", "[Na+]"], steps)]
    if rx_id == "enolate-alkylation":
        return [("base", "LDA, then R″CH₂Br", ["CC(C)[N-]C(C)C", "[Li+]"], [
            St("proton_transfer", "LDA takes H⁺ from the carbon next to C=O. That makes the enolate.",
               "([CX4:9](-[#1:10])-[C:1]=[O+0:2].[N-:8])>>([C:9]=[C:1]-[O-:2].[#1:10]-[N+0:8])"),
            St("concerted_substitution", "The enolate's α carbon attacks the CH₂ from the back. Br⁻ leaves (Sₙ2).",
               "([O-:1]-[C:2]=[C:3].[CX4:4]-[Br:5])>>([O+0:1]=[C:2]-[C:3]-[C:4].[Br-:5])", add=["[3*]CBr"]),
        ])]
    raise SystemExit(f"no mechanism entry for {rx_id}")


def drop_fragments(state: Chem.Mol, smiles: list[str], keep_maps: set[int]) -> Chem.Mol:
    if not smiles:
        return state
    targets = {Chem.MolToSmiles(mol(s)) for s in smiles}
    rw = Chem.RWMol(state)
    remove = []
    for frag in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False):
        if Chem.MolToSmiles(Chem.RemoveHs(frag_mol(state, frag), sanitize=False)) in targets:
            remove += list(frag)
    for i in sorted(remove, reverse=True):
        rw.RemoveAtom(i)
    out = rw.GetMol()
    out.UpdatePropertyCache(strict=False)
    return out


def build_mechanism(rx: Rx, vid: str, v: Var, cond, product_smiles: str) -> dict:
    cid, label, extra, steps = cond[:4]
    note = cond[4] if len(cond) > 4 else None
    where = f"{rx.id}.{vid}.{cid}"
    state, nxt = prepare(mol(v.reactant), 1)
    for s in extra:
        m, nxt = prepare(mol(s), nxt)
        state = combine(state, m)
    state = seal(state)
    # 1. run every step on the explicit-H graph
    runs = []
    for k, st in enumerate(steps):
        st_where = f"{where} step {k + 1}"
        state = drop_fragments(state, st.drop, set())
        for s in st.add:
            m, nxt = prepare(mol(s), nxt)
            state = seal(combine(state, m))
        before = state
        after = apply_step(before, st.smarts, st_where)
        lp0, b0 = graph(before)
        lp1, b1 = graph(after)
        if sorted(lp0) != sorted(lp1):
            raise SystemExit(f"{st_where}: atoms not conserved")
        if sum(a.GetFormalCharge() for a in before.GetAtoms()) != sum(a.GetFormalCharge() for a in after.GetAtoms()):
            raise SystemExit(f"{st_where}: charge not conserved")
        en = {mapno(a): PAULING.get(a.GetSymbol(), 2.55) for a in before.GetAtoms()} if st.en_pivot else None
        arrows = derive_arrows(lp0, b0, lp1, b1, st_where, st.ambiguous_ok or st.kind == "pericyclic_step", en)
        runs.append((st, before, after, arrows))
        state = after
    # The mechanism must end at the spoke's product.
    final_frags = {Chem.MolToSmiles(Chem.RemoveHs(frag_mol(state, f))) for f in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False)}
    pm = mol(product_smiles)
    if pm.HasSubstructMatch(Chem.MolFromSmarts("[7#0]")):  # the spoke writes X; the worked mechanism uses Br
        pm = Chem.ReplaceSubstructs(pm, Chem.MolFromSmarts("[7#0]"), mol("Br"), replaceAll=True)[0]
        Chem.SanitizeMol(pm)
    want = Chem.MolToSmiles(mol(Chem.MolToSmiles(pm)))
    if want not in final_frags:
        raise SystemExit(f"{where}: the mechanism ends at {sorted(final_frags)}, the spoke's product is {want}")
    # 2. which H atoms ever move (they are drawn; the rest are written beside their atom)
    shown_h = set()
    for st, before, after, arrows in runs:
        for i in arrow_atoms(arrows):
            if before.GetAtoms()[[mapno(a) for a in before.GetAtoms()].index(i)].GetAtomicNum() == 1:
                shown_h.add(i)
    # 3. lay out and write
    out_steps = []
    pos: dict[int, tuple[float, float]] = {}
    seen_traps: set[str] = set()
    # Resonance is never a step: forms do not turn into each other over time. A mechanism that opens on an
    # electron shift (the Wittig ylide, P=C to P+-C-) gets that shift as start forms, a card the player
    # shows before step 1, and step 1 starts from the shifted form. A shift anywhere else is an error.
    start_forms = None
    start_caption = None
    for k, (st, *_rest) in enumerate(runs):
        if st.kind == "electron_delocalisation" and k > 0:
            raise SystemExit(f"{where} step {k + 1}: an electron shift mid-mechanism is resonance, not a step")
    for k, (st, before, after, arrows) in enumerate(runs):
        if k == 0 and st.kind == "electron_delocalisation":
            disp0 = display_mol(before, shown_h)
            pos0 = free_layout(disp0)
            pos1 = glide_layout(display_mol(after, shown_h), pos0)
            start_forms = resonance_for(after, shown_h, pos1, f"{where} start forms", False, seen_traps)
            if not start_forms:
                raise SystemExit(f"{where}: the opening electron shift has no resonance forms to show")
            start_caption = text_ok(st.caption, f"{where} start forms")
            pos = pos1
            continue
        disp0 = display_mol(before, shown_h)
        pos0 = free_layout(disp0) if not pos else glide_layout(disp0, pos)
        if pos:
            # atoms already placed keep their place; new arrivals come from the glide layout
            pos0 = {i: pos.get(i, p) for i, p in pos0.items()}
        if not out_steps:
            # Only before anything is drawn moving: a later step's molecules must start where the last one left them.
            pos0 = pre_associate(before, after, pos0, shown_h)
        disp1 = display_mol(after, shown_h)
        pos1 = glide_layout(disp1, pos0)
        hit = arrow_atoms(arrows)
        row = {
            "id": f"{cid}-{len(out_steps) + 1}",
            "kind": st.kind,
            "caption": text_ok(st.caption, f"{where} step {k + 1}"),
            "from": {"species": gen_species(before, shown_h, pos0, hit)},
            "to": {"species": gen_species(after, shown_h, pos1, hit)},
            "arrows": arrows,
        }
        res = resonance_for(after, shown_h, pos1, f"{where} step {k + 1}", st.tautomer, seen_traps)
        if res:
            row["resonance"] = res
        out_steps.append(row)
        pos = pos1
    mech = {"id": cid, "label": label, "steps": out_steps}
    if start_forms:
        mech["startForms"] = start_forms
        mech["startCaption"] = start_caption
    if note:
        mech["note"] = text_ok(note, f"{where}.note")
    return mech


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main() -> None:
    rows = drill.curriculum_rows()
    drill.SPECIES.clear()
    MOLS.clear()
    ids = [r.id for r in REACTIONS]
    if len(set(ids)) != len(ids):
        raise SystemExit("duplicate reaction ids")
    fam_ids = {f[0] for f in FAMILIES}
    reactions = []
    pins = []
    order = {"carbonyl": 0, "alpha": 0}
    for rx in REACTIONS:
        if rx.family not in fam_ids:
            raise SystemExit(f"{rx.id}: unknown family {rx.family}")
        for rel in rx.related:
            if rel not in ids:
                raise SystemExit(f"{rx.id}: related id {rel} is not a reaction")
        variants = {}
        centre_of = {r[0]: {"aldehyde": r[2], "ketone": r[3]} for r in RINGS}
        for vid, v in (("aldehyde", rx.ald), ("ketone", rx.ket)):
            row = spoke(rx, vid, v, rows)
            # The wheel draws the ring's centre as every spoke's start. A spoke that starts from anything else must say
            # so at the rim, or a product appears with atoms the drawn centre does not have.
            same = canon(mol(v.reactant)) == canon(mol(centre_of[rx.ring][vid]))
            if "none" not in row and not same and not v.rim:
                raise SystemExit(f"{rx.id} {vid}: starts from {v.reactant}, the {rx.ring} centre is {centre_of[rx.ring][vid]}; add a rim line")
            if same and v.rim:
                raise SystemExit(f"{rx.id} {vid}: rim line set, but the reactant is the centre")
            if v.rim and "none" not in row:
                row["rim"] = text_ok(v.rim, f"{rx.id}.{vid}.rim", 16)
            checks = row.pop("_checks", [])
            if "none" not in row:
                mech = mechanisms(rx.id, vid)
                if isinstance(mech, dict):
                    row["mechanism"] = {"unknown": text_ok(mech["unknown"], f"{rx.id}.unknown")}
                else:
                    product_mol = next(m for m in MOLS.values() if m["id"] == (row.get("intermediate") or row["product"]))
                    row["mechanism"] = {"conditions": [build_mechanism(rx, vid, v, c, product_mol["smiles"]) for c in mech]}
                print(f"  {rx.id:20s} {vid:8s} {'; '.join(checks)}  mechanism: {len(mech) if isinstance(mech, list) else 'unknown'}")
            else:
                print(f"  {rx.id:20s} {vid:8s} no reaction (derived)")
            variants[vid] = row
        p = pin(rx, rows)
        if p:
            pins.append(p)
        order[rx.ring] += 1
        entry = {
            "id": rx.id,
            "ring": rx.ring,
            "order": order[rx.ring],
            "name": text_ok(rx.name, rx.id),
            "family": rx.family,
            "reagents": [text_ok(s, rx.id) for s in rx.reagents],
            "short": short_reagents(rx),
            "related": rx.related,
            "sources": rx.sources,
            "variants": variants,
        }
        if rx.reverse:
            entry["reverse"] = {"name": rx.reverse[0], "reagents": rx.reverse[1]}
        alts = alternatives(rx, variants)
        if alts:
            entry["alternatives"] = alts
        reactions.append(entry)
    print(f"  haloform: {haloform_acetaldehyde_check()}")
    print(f"  cannizzaro: {cannizzaro_ketone_check()}")

    rings = []
    for rid, label, ald, ket in RINGS:
        rings.append({"id": rid, "label": label, "centre": {"aldehyde": wheel_mol(mol(ald)), "ketone": wheel_mol(mol(ket))}})
    body = {
        "id": "aldehydes-ketones",
        "title": "Aldehydes and ketones",
        "variants": [
            {"id": "aldehyde", "label": "Aldehyde", "toggleMark": "(H)"},
            {"id": "ketone", "label": "Ketone", "toggleMark": ""},
        ],
        "rings": rings,
        "families": [{"id": f, "name": n, "blurb": text_ok(b, f)} for f, n, b in FAMILIES],
        "reactions": reactions,
        "mols": sorted(MOLS.values(), key=lambda r: int(r["id"][1:])),
        "pins": pins,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// GENERATED by scripts/gen_reaction_wheel.py with RDKit "
        + rdBase.rdkitVersion
        + ". Do not edit; rerun the script.\n"
        + 'import type { WheelGroup } from "./types";\n\n'
        + "export const GROUP: WheelGroup = "
        + json.dumps(body, separators=(",", ":"), ensure_ascii=False)
        + ";\n",
        encoding="utf-8",
    )
    n_steps = sum(
        len(c["steps"])
        for r in reactions
        for v in r["variants"].values()
        if "mechanism" in v and "conditions" in v["mechanism"]
        for c in v["mechanism"]["conditions"]
    )
    print(f"wrote {OUT.relative_to(ROOT)}: {len(reactions)} reactions, {len(MOLS)} drawings, {len(pins)} pins, {n_steps} mechanism steps", file=sys.stderr)


if __name__ == "__main__":
    main()
