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
import math
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_reaction_wheel as W  # noqa: E402  (prepare, seal, combine, apply_step, graph, derive_arrows, layout, writer helpers)

# ---------------------------------------------------------------------------
# Aromatic rings and iron (units 3 and 4, 26 Dec 2026). Set on the wheel's module here, so the wheel's own script and
# its generated file are untouched; the units that have neither come out byte for byte the same.
# ---------------------------------------------------------------------------

_WHEEL_LONE_PAIRS = W.lone_pairs


def _lone_pairs(a: Chem.Atom) -> int:
    """No lone pairs are drawn on a metal (design section 7.1), and iron's d electrons are never counted."""
    return 0 if a.GetSymbol() == "Fe" else _WHEEL_LONE_PAIRS(a)


def _seal(m: Chem.Mol) -> Chem.Mol:
    """W.seal, with a ring kept as the single and double bonds it is drawn with. An arrow needs a pair to start from,
    so a benzene ring stays the one Kekule form RDKit wrote, from the first step to the last."""
    for a in m.GetAtoms():
        a.SetNoImplicit(True)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m, Chem.SanitizeFlags.SANITIZE_ALL ^ Chem.SanitizeFlags.SANITIZE_SETAROMATICITY)
    for a in m.GetAtoms():
        if a.GetNumRadicalElectrons():
            raise SystemExit(f"step leaves a radical on {a.GetSymbol()}{W.mapno(a)}")
    return m


_WHEEL_FREE_LAYOUT = W.free_layout


def _free_layout(m: Chem.Mol) -> dict[int, tuple[float, float]]:
    """CoordGen gives no places to a molecule made only of H (hydride, H2), so those are laid out as F- and F2: one
    letter, or two letters and a bond, the same picture."""
    bare = [f for f in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False) if all(m.GetAtomWithIdx(i).GetAtomicNum() == 1 for i in f)]
    if bare:
        m = Chem.Mol(m)
        for f in bare:
            for i in f:
                m.GetAtomWithIdx(i).SetAtomicNum(9)
    return _WHEEL_FREE_LAYOUT(m)


W.lone_pairs = _lone_pairs
W.seal = _seal
W.free_layout = _free_layout


def kekule_mol(smiles: str) -> Chem.Mol:
    m = W.mol(smiles)
    Chem.Kekulize(m, clearAromaticFlags=True)
    return m

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "src" / "game" / "sandbox" / "mechanisms"
OUT = OUT_DIR / "u0.generated.ts"
CATALOGUE = ROOT / "documentation" / "designs" / "reaction-catalogue.json"
MODEL_SEED = 0xB10B  # the sandbox's own seed for 3-D models (gen_stereo_set.py)
# A few hundred bytes: which mechanism draws which reaction-table row, so Reactions mode can link to the arrows
# without loading every step of every mechanism.
INDEX_OUT = ROOT / "src" / "game" / "sandbox" / "mechanisms" / "u0.index.generated.ts"
TABLE = ROOT / "src" / "game" / "sandbox" / "reactions.generated.ts"

# ---------------------------------------------------------------------------
# Step templates (design section 9.2). Hydrogens are explicit, so a proton that moves is a mapped atom.
# ---------------------------------------------------------------------------

IONIZE = "([CX4:1]-[Br:2])>>([C+:1].[Br-:2])"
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
class Mistake:
    """A wrong move students are known to make on a step, with the answer sheet's words for it. `smarts` is the wrong
    change, run on the step's own start: the bond it would make is the arrow's target the sheet answers (whatever the
    arrow starts from). Matched on that bond, never on prose."""
    smarts: str
    headline: str
    what: str
    why: str
    look_at: str
    every: bool = False  # the same wrong move from any equivalent atom (either end of the bond) reads the same words
    place: str = ""  # on a ring with a group: which carbon this was, so "Why this position?" can open on it


@dataclass
class Step:
    kind: str
    smarts: str
    caption: str  # the player's line, after the step has played
    prompt: str  # the one question above the canvas while the student draws
    won_line: str | None = None
    add: list[str] = field(default_factory=list)  # species that join the flask before this step (SMILES)
    drop: list[str] = field(default_factory=list)  # finished by-products that leave the picture before this step
    en_pivot: bool = False  # a cyclic step has two arrow sets; the named rule "more electronegative pivots" picks one
    mistakes: list[Mistake] = field(default_factory=list)
    forms: bool = False  # the ion this step makes has resonance forms: write them for the player's own card
    # Atoms RDKit calls the same only when handedness or the drawn double bonds are set aside: either carbon of a meso
    # epoxide ("mirror"), either ortho H of a halobenzene ("ring"). They grade as the same answer.
    alike: str = ""
    mover: str = ""  # a pattern whose first atom is the group that shifts: the bond it leaves with is the bond it makes
    pin: str = ""  # a pattern whose first atom is one of those equivalent atoms: the step is run on the lowest numbered one
    partners: list[str] = field(default_factory=list)  # each pattern finds atoms that grade as one (mech_eas_sub.py: a meta carbon's C=C partner)
    tidy: bool = False  # the end is drawn with a new open-chain C=C trans, and an O-H turned off its neighbours
    either_way: bool = False  # a ring of carbon and oxygen pairs moving at once: its arrows run either way round, and both are right


@dataclass
class Route:
    id: str
    label: str
    family: str  # chem-core MechanismRoute
    favored: bool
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
    product_ref: tuple[str, str] | None
    trunk: list[Step]
    fork: Fork | None = None
    pathway_nodes: list[str] = field(default_factory=list)
    review: str = "standard"
    unit: int = 0
    # A reaction outside the sandbox reaction table is checked against the reaction catalogue instead
    # (documentation/designs/reaction-catalogue.json): the row's own template, run here on `fed`, must give the
    # product this mechanism ends at. `fed` is the row's reactants unless the entry uses other ones.
    catalogue: str | None = None
    fed: list[str] | None = None
    # The product's stereochemistry is checked too: the end must be the catalogue's stored product or its mirror image.
    stereo: bool = False
    # On a ring that is attacked by its pi pair, draw only the H that leaves. All six carbons are the same, so it gives
    # nothing away, and six H letters would crowd the ring.
    quiet_ring: bool = False
    # On a ring that already holds a group the six carbons differ, so every ring H is drawn and none points at the answer.
    ring_h: bool = False
    # An entry that stops before the catalogue row's product (or that the catalogue lists for reference only) brings its
    # own rule for its end, run on `fed`. `then` carries that end on, and must reach the row's product (from `then_from`).
    template: str | None = None
    then: str | None = None
    then_from: list[str] | None = None
    # The line on a card the player shows before step 1: the two resonance forms of the starting carbonyl. Forms are
    # drawings of one molecule, so they are never a step (gen_reaction_wheel.py start_forms, the Wittig ylide).
    start_caption: str | None = None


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
        brief="Draw an arrow for each pair of electrons that moves.",
        reactants=[sub, nu], reagent_label=nu_label, conditions="",
        source_ref="OpenStax Organic Chemistry, 11.2 (the SN2 reaction)",
        success_line=success, product_ref=(pair, "sn2"),
        trunk=[Step(SN2_STEP, SN2_INV if inv else SN2_ACH,
                    f"{nu_name.capitalize()} attacks from the back as bromide leaves, in one step.",
                    f"Step 1 · How does {nu_name} react with {in_text(sub_name)}?")],
        pathway_nodes=list(nodes),
    )


def sn1_e1(eid, favored, sub_name, sub, pair, zaitsev):
    """Entries 3 to 6: ionize, then a fork at the cation. SN1 (25 C) favors capture; E1 (heat) favors losing H+."""
    sn1 = favored == "sn1"
    capture = Route(
        id="capture", label="Capture by water", family="sn1", favored=sn1,
        why=("Water is a weak base and a willing nucleophile, and without heat it reaches the empty carbon faster than it takes a proton."
             if sn1 else "Water can still capture the cation, but heat favors losing a proton, which makes two particles from one."),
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
        id="e1", label="Lose a proton, E1", family="e1", favored=not sn1,
        why=("Heat favors elimination, and water is base enough to take an H from a carbon next to the cation."
             if not sn1 else "Losing a proton is a real exit, and the one heat pushes toward. Without heat, water captures faster than it takes a proton."),
        cause=None if not sn1 else "elimination_not_favoured_under_conditions",
        steps=[Step("proton_transfer", E1_ZAI if zaitsev else E1_ANY,
                    "Water takes an H from a carbon next to the cation, and that C-H pair becomes the new C=C.", "")],
        product_ref=(pair, "e1"),
    )
    if sn1:
        success = "Ionize, capture, deprotonate: three steps, with the cation waiting between them. The last proton transfer gives the alcohol."
    elif zaitsev:
        success = "Water took the H from the CH₂, so the more substituted alkene forms (Zaitsev)."
    else:
        success = "Ionize, then lose a proton next door: the C=C forms where the cation was."
    return Entry(
        id=eid,
        name="Sₙ1" if sn1 else "E1",
        long_name="Nucleophilic substitution, unimolecular" if sn1 else "Elimination, unimolecular",
        family=favored,
        title=f"{sub_name} in water{'' if sn1 else ', heated'}",
        brief="Push each step, one at a time. The next waits until you draw it.",
        reactants=[sub, "O", "O"], reagent_label="H₂O",
        conditions="H₂O, 25 °C" if sn1 else "H₂O, heat",
        source_ref="OpenStax Organic Chemistry, 11.4 (the SN1 reaction)" if sn1 else "OpenStax Organic Chemistry, 11.10 (the E1 reaction)",
        success_line=success, product_ref=(pair, favored),
        trunk=[Step("leaving_group_departure", IONIZE, "The C-Br pair leaves with bromine, and the carbon is left with a plus.",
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
        "Hydroxide's lone pair bonds to the carbon. Carbon can't hold more than 8 electrons, so the C-Br pair leaves with Br."),
    sn2("sn2-2-bromobutane-cyanide", "(R)-2-Bromobutane", "C[C@@H](Br)CC", "cyanide", "[C-]#N", "NaCN", True, "2-bromobutane~cyanide",
        "Cyanide comes in on the side opposite Br and pushes the other three groups over, so R becomes S. Turn the model to see it."),
    sn1_e1("sn1-tert-butyl-bromide-water", "sn1", "tert-Butyl bromide", "CC(C)(C)Br", "tert-butyl-bromide~water", False),
    sn1_e1("sn1-2-bromo-2-methylbutane-water", "sn1", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "2-bromo-2-methylbutane~water", True),
    sn1_e1("e1-tert-butyl-bromide-water", "e1", "tert-Butyl bromide", "CC(C)(C)Br", "tert-butyl-bromide~water", False),
    sn1_e1("e1-2-bromo-2-methylbutane-water", "e1", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "2-bromo-2-methylbutane~water", True),
    e2("e2-2-bromopropane-hydroxide", "2-Bromopropane", "CC(C)Br", "hydroxide", "[OH-]", "NaOH", "2-bromopropane~hydroxide", False,
       "Hydroxide takes an H from the carbon next to the one holding Br. That C-H pair becomes the C=C, and Br leaves in the same step."),
    e2("e2-2-bromo-2-methylbutane-methoxide", "2-Bromo-2-methylbutane", "CCC(C)(C)Br", "methoxide", "C[O-]", "NaOCH₃",
       "2-bromo-2-methylbutane~methoxide", True,
       "The base took the H from the CH₂, so the more substituted alkene forms (Zaitsev)."),
    sn2("sn2-bromomethane-methoxide", "Bromomethane", "CBr", "methoxide", "C[O-]", "NaOCH₃", False, "bromomethane~methoxide",
        "Methoxide's lone pair bonds to the carbon as the C-Br pair leaves with Br. Making an ether this way is called the Williamson synthesis.",
        nodes=["u5-williamson"]),
]

# ---------------------------------------------------------------------------
# Carbonyl mechanisms (units 7, 8 and 9). These reactions are not in the sandbox reaction table, so each entry names
# its row in the reaction catalogue, and the catalogue's own template must give the product the steps end at.
#
# Conventions, the reaction wheel's (owner-approved 3 Dec 2026), so one reaction reads the same in both places:
#   - an enolate is drawn with the minus on oxygen and a C=C, and attacks through that C=C;
#   - acid is H3O+, and a proton moves in two visible steps (on from H3O+, off to water), never a hidden shuffle;
#   - metal counter-ions (Na+) are left out, as in the Sn2 and E2 entries above.
# Every sourceRef below was opened and read for this file (OpenStax Organic Chemistry, the text of the section and
# its mechanism figure's description), 22 Dec 2026. Checking only; nothing is copied.
# ---------------------------------------------------------------------------

H3O = W.H3O
H3O_OUT = W.H3O_OUT
# Protonated ethanol, the acid catalyst of a Fischer esterification run in ethanol, and the ethanol it leaves.
ETOH2 = "[#1:7]-[O+:8](-[#1:5])-[CH2:6]"
ETOH2_OUT = "[O+0:8](-[#1:5])-[C:6]"
ALKOXIDE = "[O-;$([O-]-[CX4]):8]"  # an alkoxide used as a base or a leaving group's twin

# An alkoxide takes the H next to an ester C=O: the ester enolate.
ESTER_ENOLATE = f"([CX4:9](-[#1:10])-[C:1](=[O+0:2])-[O+0;X2:3].{ALKOXIDE})>>([C:9]=[C:1](-[O-:2])-[O:3].[#1:10]-[O+0:8])"
# The enolate's C=C attacks an ester C=O carbon (never its own): the tetrahedral intermediate.
ENOLATE_ON_ESTER = ("([O-:1]-[C:2](-[O+0:10])=[C:3].[C;!$(C=C):4](=[O+0:5])-[O+0;X2:6]-[CX4:7])"
                    ">>([O+0:1]=[C:2](-[O:10])-[C:3]-[C:4](-[O-:5])-[O:6]-[C:7])")
# The O- pushes back down and an alkoxide leaves.
COLLAPSE = "([O-:1]-[CX4:2]-[O+0;X2:4]-[CX4:5])>>([O+0:1]=[C:2].[O-:4]-[C:5])"
# An alkoxide takes the H between a ketone C=O and an ester C=O. The minus is drawn on the ketone oxygen.
BETWEEN_KETO_ESTER = (f"([CX4:9](-[#1:10])(-[C:1](=[O+0:2])-[#6,#0:20])-[C:11](=[O:12])-[O+0;X2:13].{ALKOXIDE})"
                      ">>([C:9](=[C:1](-[O-:2])-[*:20])-[C:11](=[O:12])-[O:13].[#1:10]-[O+0:8])")
# An alkoxide takes the H between two ester C=O groups (a malonate).
BETWEEN_TWO_ESTERS = (f"([CX4:9](-[#1:10])(-[C:1](=[O+0:2])-[O+0;X2:20])-[C:11](=[O:12])-[O+0;X2:13].{ALKOXIDE})"
                      ">>([C:9](=[C:1](-[O-:2])-[O:20])-[C:11](=[O:12])-[O:13].[#1:10]-[O+0:8])")
# Acid workup of an enolate: the C=C takes H+ from H3O+ and the C=O comes back.
ENOLATE_TAKES_H3O = f"([O-:1]-[C:2]=[C:3].{H3O})>>([O+0:1]=[C:2]-[C:3]-[#1:7].{H3O_OUT})"
# 1,4 (conjugate) attack: the enolate's C=C bonds to the far carbon of C=C-C=O, and the electrons run through to O.
MICHAEL = "([O-:1]-[C:2]=[C:3].[CH2:4]=[CH:5]-[C:6]=[O+0:7])>>([O+0:1]=[C:2]-[C:3]-[C:4]-[C:5]=[C:6]-[O-:7])"
# The classic wrong answer to a Michael step: the enolate's carbon bonds to the C=O carbon (1,2-addition).
MICHAEL_12 = Mistake(
    "([O-:1]-[C:2]=[C:3].[CH2:4]=[CH:5]-[C:6]=[O+0:7])>>([O+0:1]=[C:2]-[C:3]-[C:6](-[O-:7])-[C:5]=[C:4])",
    "That is 1,2-addition.",
    "You bonded the enolate's carbon to the enone's C=O carbon.",
    "That carbon is electron-poor too, but the bond to it breaks again easily. The 1,4 product keeps the strong C=O, so this enolate adds 1,4.",
    "The CH₂ at the end of the C=C. The C=O pulls electrons through the C=C, which leaves that CH₂ electron-poor.",
)

CLAISEN_SRC = "OpenStax Organic Chemistry, 23.7 (the Claisen condensation reaction)"


def claisen_steps(kind_of_attack: str, base_line: str, attack_caption: str, attack_prompt: str) -> list[Step]:
    """The five steps of a Claisen condensation, as OpenStax 23.7 lists them: alpha proton off, the enolate adds,
    ethoxide is expelled, the product is deprotonated between its two C=O groups, acid puts the proton back."""
    return [
        Step("proton_transfer", ESTER_ENOLATE, "Ethoxide gives a lone pair to the H next to C=O. The C-H pair becomes the C=C, and the pi pair moves to oxygen. That is the ester enolate.",
             base_line, won_line="That is the enolate. The carbon that lost the H is electron-rich."),
        Step(kind_of_attack, ENOLATE_ON_ESTER, attack_caption, attack_prompt,
             won_line="The new C-C bond is made, and the attacked ester's oxygen holds the extra pair as O⁻."),
        Step("leaving_group_departure", COLLAPSE, "The O⁻ gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with ethoxide.",
             "Step 3 · This carbon holds an O⁻ and an OEt. What happens next?",
             won_line="Ethoxide left with the C-O pair, and the C=O is back. This is a β-keto ester."),
        Step("proton_transfer", BETWEEN_KETO_ESTER, "Ethoxide takes the H between the two C=O groups. The C-H pair becomes the C=C, and the ketone's pi pair moves to oxygen.",
             "Step 4 · Ethoxide is still a base. What does it do to the β-keto ester?",
             won_line="Both C=O groups share the minus. That enolate is so stable that it pulls the whole reaction forward."),
        Step("proton_transfer", ENOLATE_TAKES_H3O, "The O⁻ pushes a pair down to C=O, and the C=C pair takes H⁺ from H₃O⁺. The O-H pair stays on oxygen, which leaves water.",
             "Step 5 · Acid is added. How does the enolate become the β-keto ester?", add=["[OH3+]"], drop=["CCO"]),
    ]


def from_wheel(sts: list, prompts: list[str], won: list[str | None], captions: list[str | None] | None = None) -> list[Step]:
    """Steps the reaction wheel already plays (owner-approved 3 Dec 2026), as trainer steps: the wheel's own template
    and caption, plus the one question the student is asked and the line they read on winning the step. `captions`
    replaces a wheel caption that fits the wheel's reaction but not this one (None keeps the wheel's)."""
    if not len(sts) == len(prompts) == len(won):
        fail("from_wheel: one prompt and one won line (or None) per step")
    caps = captions if captions is not None else [None] * len(sts)
    if len(caps) != len(sts):
        fail("from_wheel: one caption (or None) per step")
    return [Step(st.kind, st.smarts, c or st.caption, f"Step {k + 1} · {q}", won_line=w, add=list(st.add), drop=list(st.drop), en_pivot=st.en_pivot)
            for k, (st, q, w, c) in enumerate(zip(sts, prompts, won, caps))]


ACETAL_SRC = "OpenStax Organic Chemistry, 19.10 (nucleophilic addition of alcohols: acetal formation)"
ACETAL_PROMPTS = [
    "The acid is the catalyst. What does it do to the ketone first?",
    "How does the alcohol react with the protonated ketone?",
    "How does the O⁺ lose its charge?",
    "Water has to leave. Where does H⁺ go to make that possible?",
    "How does water leave?",
    "The carbon is open to attack again. What adds to it now?",
    "How does the O⁺ lose its charge?",
]
ACETAL_WON = [
    "The plus on oxygen makes the C=O carbon more electron-poor.",
    "The alcohol bonded. Its oxygen shared a lone pair, so it carries a plus.",
    "That is the hemiacetal, and it is neutral. In acid it keeps going.",
    "The OH is now OH₂⁺, a good leaving group.",
    "Water left with its pair. The O⁺ pulls on the double bond, so the carbon is electron-poor again.",
    "The carbon now holds two C-O bonds, and one oxygen still carries a plus.",
    None,
]


def acetal_captions(ketone: str, first: str, donor: str, second: str, closes: str) -> list[str]:
    """The player's line for each of the seven steps, naming who gives electrons and who takes them."""
    return [
        f"{ketone} oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ makes the C=O carbon more electron-poor.",
        f"{first} gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
        "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That gives the neutral hemiacetal.",
        "The OH uses a lone pair to take H⁺ from H₃O⁺. Water is a weaker base than OH⁻, so it leaves more easily.",
        f"The {donor} oxygen gives a lone pair to make C=O⁺. Carbon can't hold more than 8 electrons, so the C-O pair leaves with water.",
        f"{second} gives a lone pair to the electron-poor carbon. The pi pair moves onto the O⁺{closes}.",
        "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The acetal is neutral, and H₃O⁺ is back.",
    ]

# Acid hydrolysis of an ester, one proton move at a time (the same six templates the acetoacetic ester synthesis uses).
ESTER_PROTONATE = f"([C:1](=[O+0:2])-[O+0;X2:3]-[CX4:4].{H3O})>>([C:1](=[O+:2]-[#1:7])-[O:3]-[C:4].{H3O_OUT})"
WATER_ON_ESTER = ("([C:1](=[O+:2]-[#1:9])-[O+0;X2:3]-[CX4:10].[#1:4]-[O+0;X2:5]-[#1:6])"
                  ">>([C:1](-[O+0:2]-[#1:9])(-[O:3]-[C:10])-[O+:5](-[#1:4])-[#1:6])")
OR_PROTONATE = f"([C:1](-[O+0;X2:2]-[CX4:3])-[O+0:9]-[#1:10].{H3O})>>([C:1](-[O+:2](-[#1:7])-[C:3])-[O:9]-[#1:10].{H3O_OUT})"
ALCOHOL_LEAVES = "([C:1](-[O+:2](-[#1:3])-[CX4:4])-[O+0:5]-[#1:6])>>([C:1]=[O+:5]-[#1:6].[O+0:2](-[#1:3])-[C:4])"

CARBONYL = [
    # --- Unit 7 -----------------------------------------------------------------------------------------------
    Entry(
        id="cyanohydrin-acetone", name="Cyanohydrin formation", long_name="Cyanide adds to a ketone, then the O⁻ takes H⁺",
        family="cyanohydrin", unit=7, title="Acetone and HCN, cyanide catalyst",
        brief="Two steps. Push each one; the next waits until you draw it.",
        reactants=["CC(C)=O", "[C-]#N", "C#N"], reagent_label="HCN", conditions="HCN, NaCN (cat.)",
        source_ref="OpenStax Organic Chemistry, 19.6 (nucleophilic addition of HCN: cyanohydrin formation)",
        success_line="Cyanide's carbon gave a lone pair to the C=O carbon, and the O⁻ took H⁺ from HCN. One carbon now holds OH and CN, so this is a cyanohydrin.",
        product_ref=None, catalogue="7.5", fed=["CC(C)=O", "C#N"], pathway_nodes=["u7-cyanohydrin"],
        trunk=[
            Step("nucleophilic_attack", "([C-:1]#[N:2].[C:3]=[O+0:4])>>([C+0:1](#[N:2])-[C:3]-[O-:4])",
                 "Cyanide's carbon gives a lone pair to acetone's electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                 "Step 1 · How does cyanide react with the ketone?",
                 won_line="The new C-C bond is made, and oxygen holds the extra pair as O⁻."),
            Step("proton_transfer", "([O-:1].[#1:2]-[C:3]#[N:4])>>([O+0:1]-[#1:2].[C-:3]#[N:4])",
                 "The O⁻ gives a lone pair to the H of HCN. The C-H pair stays on carbon, which gives cyanide back.",
                 "Step 2 · How does the O⁻ lose its charge?"),
        ],
    ),
    Entry(
        id="hydrate-formaldehyde-water", name="Hydrate formation", long_name="Water adds to an aldehyde, acid catalyst",
        family="hydrate", unit=7, title="Formaldehyde and water",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["C=O", "O", "[OH3+]"], reagent_label="H₂O", conditions="H₂O, H₃O⁺ (cat.)",
        source_ref="OpenStax Organic Chemistry, 19.5 (nucleophilic addition of H2O: hydration)",
        success_line="Acid made the C=O carbon more electron-poor, so water could add faster. That carbon now holds two OH groups, a hydrate, and H₃O⁺ is back.",
        product_ref=None, catalogue="7.9", pathway_nodes=["u7-hydration"],
        trunk=from_wheel(W.HYDRATE_ACID,
                         ["The acid is the catalyst. What does it do to the aldehyde first?",
                          "How does water react with the protonated aldehyde?",
                          "How does the O⁺ lose its charge?"],
                         ["The plus on oxygen makes the C=O carbon more electron-poor.", "Water bonded. Its oxygen shared a lone pair, so it carries a plus.", None],
                         ["Formaldehyde's oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ makes the C=O carbon more electron-poor.",
                          "Water gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
                          "A second water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The hydrate is neutral, and H₃O⁺ is back."]),
    ),
    Entry(
        id="hemiacetal-acetaldehyde-methanol", name="Hemiacetal formation", long_name="An alcohol adds to an aldehyde, acid catalyst",
        family="hemiacetal", unit=7, title="Acetaldehyde and methanol",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["CC=O", "CO", "[OH3+]"], reagent_label="CH₃OH", conditions="CH₃OH, H₃O⁺ (cat.)",
        source_ref="OpenStax Organic Chemistry, 19.10 (nucleophilic addition of alcohols: acetal formation)",
        success_line="Acid made the C=O carbon more electron-poor, so methanol could add faster. That carbon now holds an OH and an OCH₃, a hemiacetal.",
        product_ref=None, catalogue="7.10", pathway_nodes=["u7-acetal"],
        trunk=[
            Step("proton_transfer", W.protonate_carbonyl().smarts, "Acetaldehyde's C=O oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ makes the C=O carbon more electron-poor.",
                 "Step 1 · The acid is the catalyst. What does it do to the aldehyde first?",
                 won_line="The plus on oxygen makes the C=O carbon more electron-poor."),
            Step("nucleophilic_attack", W.attack_on_protonated("O", "#6", "").smarts, "Methanol gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
                 "Step 2 · How does methanol react with the protonated aldehyde?",
                 won_line="Methanol bonded. Its oxygen shared a lone pair, so it carries a plus."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The hemiacetal is neutral, and H₃O⁺ is back.",
                 "Step 3 · How does the O⁺ lose its charge?"),
        ],
    ),
    Entry(
        id="acetal-acetone-methanol", name="Acetal formation", long_name="Two alcohols add to a ketone and water leaves, acid catalyst",
        family="acetal", unit=7, title="Acetone and methanol, twice",
        brief="Seven steps. The first three make the hemiacetal; the next four swap its OH for a second OR.",
        reactants=["CC(C)=O", "[OH3+]", "CO", "CO"], reagent_label="CH₃OH", conditions="CH₃OH (excess), H₃O⁺ (cat.)",
        source_ref=ACETAL_SRC,
        success_line="Acid turned the hemiacetal's OH into water, which left. A second methanol gave its pair to the carbon, which now holds two OCH₃ groups, an acetal.",
        product_ref=None, catalogue="7.11", pathway_nodes=["u7-acetal"],
        trunk=from_wheel(W.acetal_route("CO", "O", False)[1], ACETAL_PROMPTS, ACETAL_WON,
                         acetal_captions("Acetone's", "Methanol", "OCH₃", "The second methanol", ", which cancels its plus")),
    ),
    Entry(
        id="cyclic-acetal-cyclohexanone-ethylene-glycol", name="Cyclic acetal", long_name="A diol adds twice to a ketone and closes a ring",
        family="acetal", unit=7, title="Cyclohexanone and ethylene glycol",
        brief="Seven steps, the same as an acetal. Both OH groups are on one molecule.",
        reactants=["O=C1CCCCC1", "[OH3+]", "OCCO"], reagent_label="HOCH₂CH₂OH", conditions="HOCH₂CH₂OH, H₃O⁺ (cat.)",
        source_ref=ACETAL_SRC,
        success_line="One OH of the diol added and water left. The other OH then gave its pair to the same carbon, which closed a five-membered ring.",
        product_ref=None, catalogue="7.12", pathway_nodes=["u7-protect"],
        trunk=from_wheel(W.acetal_route("OCCO", "O", True)[1], ACETAL_PROMPTS, ACETAL_WON,
                         acetal_captions("Cyclohexanone's", "One OH of the diol", "OCH₂", "The free OH on the same chain", ", and the ring closes")),
    ),
    # --- Unit 8 -----------------------------------------------------------------------------------------------
    Entry(
        id="fischer-esterification-acetic-acid-ethanol", name="Fischer esterification", long_name="An acid and an alcohol make an ester, acid catalyst",
        family="fischer", unit=8, title="Acetic acid and ethanol",
        brief="Six steps. In ethanol the acid catalyst is protonated ethanol.",
        reactants=["CC(=O)O", "CCO", "CCO", "CC[OH2+]"], reagent_label="CH₃CH₂OH", conditions="CH₃CH₂OH, H₂SO₄ (cat.)",
        source_ref="OpenStax Organic Chemistry, 21.3 (reactions of carboxylic acids: Fischer esterification)",
        success_line="Acid made the C=O carbon electron-poor, so ethanol added. Acid then turned an OH into water, which left. The product is an ester.",
        product_ref=None, catalogue="8.11", pathway_nodes=["u8-fischer"],
        trunk=[
            Step("proton_transfer", f"([C:1](=[O+0:2])-[O+0;X2:3]-[#1:4].{ETOH2})>>([C:1](=[O+:2]-[#1:7])-[O:3]-[#1:4].{ETOH2_OUT})",
                 "Acetic acid's C=O oxygen uses a lone pair to take H⁺ from protonated ethanol. The new O⁺ makes the C=O carbon more electron-poor.",
                 "Step 1 · The acid is the catalyst. What does it do to acetic acid first?",
                 won_line="The plus on oxygen makes the C=O carbon more electron-poor."),
            Step("nucleophilic_attack", "([C:1](=[O+:2]-[#1:9])-[O+0;X2:3]-[#1:10].[#1:4]-[O+0;X2:5]-[CH2:6])>>([C:1](-[O+0:2]-[#1:9])(-[O:3]-[#1:10])-[O+:5](-[#1:4])-[C:6])",
                 "Ethanol gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
                 "Step 2 · How does ethanol react with the protonated acid?",
                 won_line="Ethanol bonded. Its oxygen shared a lone pair, so it carries a plus."),
            Step("proton_transfer", f"({W.OXONIUM}.[#1:5]-[O+0;X2:8]-[CH2:6])>>([O+0:3].[#1:4]-[O+:8](-[#1:5])-[C:6])",
                 "Another ethanol takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That oxygen is neutral now.",
                 "Step 3 · How does the O⁺ lose its charge?",
                 won_line="The carbon now holds two OH groups and one OEt, all neutral."),
            Step("proton_transfer", f"([CX4:1](-[O+0:2]-[#1:3])-[O+0:9]-[CX4:10].{ETOH2})>>([C:1](-[O+:2](-[#1:3])-[#1:7])-[O:9]-[C:10].{ETOH2_OUT})",
                 "One OH uses a lone pair to take H⁺ from protonated ethanol. Water is a weaker base than OH⁻, so it leaves more easily.",
                 "Step 4 · Water has to leave. Where does H⁺ go to make that possible?",
                 won_line="That OH is now OH₂⁺, a good leaving group."),
            Step("leaving_group_departure", "([C:1](-[O+:2](-[#1:3])-[#1:4])-[O+0:5]-[#1:6])>>([C:1]=[O+:5]-[#1:6].[O+0:2](-[#1:3])-[#1:4])",
                 "The other OH gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with water.",
                 "Step 5 · How does water leave?",
                 won_line="Water left with its pair. The C=O is back, with a plus on its oxygen."),
            Step("proton_transfer", "([C:1]=[O+:2]-[#1:3].[#1:5]-[O+0;X2:8]-[CH2:6])>>([C:1]=[O+0:2].[#1:3]-[O+:8](-[#1:5])-[C:6])",
                 "Ethanol takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The ester is neutral, and protonated ethanol is back.",
                 "Step 6 · How does the O⁺ lose its charge?"),
        ],
    ),
    Entry(
        id="ester-hydrolysis-ethyl-acetate-acid", name="Ester hydrolysis in acid", long_name="An ester and water make an acid and an alcohol",
        family="ester-hydrolysis", unit=8, title="Ethyl acetate in aqueous acid",
        brief="Six steps. Every proton move is its own step.",
        reactants=["CCOC(C)=O", "[OH3+]", "O"], reagent_label="H₃O⁺", conditions="H₃O⁺, heat",
        source_ref="OpenStax Organic Chemistry, 21.6 (chemistry of esters: acid-catalyzed ester hydrolysis)",
        success_line="Acid made the C=O carbon electron-poor, so water added. Acid then let OEt leave as ethanol. The product is a carboxylic acid.",
        product_ref=None, catalogue="8.12", pathway_nodes=["u8-hydrolysis"],
        trunk=[
            Step("proton_transfer", ESTER_PROTONATE, "The ester's C=O oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ makes the C=O carbon more electron-poor.",
                 "Step 1 · The acid is the catalyst. What does it do to the ester first?",
                 won_line="The plus on oxygen makes the C=O carbon more electron-poor."),
            Step("nucleophilic_attack", WATER_ON_ESTER, "Water gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
                 "Step 2 · How does water react with the protonated ester?",
                 won_line="Water bonded. Its oxygen shared a lone pair, so it carries a plus."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "A second water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That oxygen is neutral, and H₃O⁺ is back.",
                 "Step 3 · How does the O⁺ lose its charge?",
                 won_line="The carbon now holds two OH groups and one OEt, all neutral."),
            Step("proton_transfer", OR_PROTONATE, "The OEt oxygen uses a lone pair to take H⁺ from H₃O⁺. Ethanol is a weaker base than ethoxide, so it leaves more easily.",
                 "Step 4 · Ethanol has to leave. Where does H⁺ go to make that possible?",
                 won_line="The OEt oxygen carries a plus, so it is a good leaving group."),
            Step("leaving_group_departure", ALCOHOL_LEAVES, "An OH gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with ethanol.",
                 "Step 5 · How does ethanol leave?",
                 won_line="Ethanol left with its pair. The C=O is back, with a plus on its oxygen."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The carboxylic acid is neutral, and H₃O⁺ is back.",
                 "Step 6 · How does the O⁺ lose its charge?"),
        ],
    ),
    Entry(
        id="saponification-ethyl-acetate", name="Saponification", long_name="An ester and hydroxide make a carboxylate and an alcohol",
        family="saponification", unit=8, title="Ethyl acetate and hydroxide",
        brief="Three steps: add, eliminate, then one proton transfer.",
        reactants=["CCOC(C)=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, H₂O",
        source_ref="OpenStax Organic Chemistry, 21.6 (chemistry of esters: base-induced ester hydrolysis)",
        success_line="Hydroxide added, and ethoxide left. Ethoxide then took the acid's H⁺, and the carboxylate is so stable that the reaction doesn't run back.",
        product_ref=None, catalogue="8.13", pathway_nodes=["u8-hydrolysis"],
        trunk=[
            Step("nucleophilic_attack", "([C:1](=[O+0:2])-[O+0;X2:3]-[CX4:6].[O-:4]-[#1:5])>>([C:1](-[O-:2])(-[O:3]-[C:6])-[O+0:4]-[#1:5])",
                 "Hydroxide gives a lone pair to the ester's electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                 "Step 1 · How does hydroxide react with the ester?",
                 won_line="This is the tetrahedral intermediate. The old C=O oxygen holds the extra pair as O⁻."),
            Step("leaving_group_departure", COLLAPSE, "The O⁻ gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with ethoxide.",
                 "Step 2 · The intermediate does not last. What happens next?",
                 won_line="Ethoxide left with the C-O pair. That is a carboxylic acid beside a strong base."),
            Step("proton_transfer", f"([C:1](=[O:2])-[O+0:3]-[#1:4].{ALKOXIDE})>>([C:1](=[O:2])-[O-:3].[#1:4]-[O+0:8])",
                 "Ethoxide gives a lone pair to the acid's H, and the O-H pair stays on oxygen. Resonance spreads that minus over two oxygens.",
                 "Step 3 · A carboxylic acid and ethoxide are in the same flask. What happens?"),
        ],
    ),
    Entry(
        id="transesterification-ethyl-acetate-methoxide", name="Transesterification", long_name="One ester into another, with an alkoxide",
        family="transesterification", unit=8, title="Ethyl acetate and methoxide",
        brief="Two steps: add, then eliminate. Push each one.",
        reactants=["CCOC(C)=O", "C[O-]"], reagent_label="NaOCH₃", conditions="NaOCH₃, CH₃OH",
        source_ref="OpenStax Organic Chemistry, 21.2 and 21.6 (nucleophilic acyl substitution; chemistry of esters)",
        success_line="Methoxide gave its pair to the C=O carbon, and ethoxide left with the C-O pair. OCH₃ is now where OEt was. This is nucleophilic acyl substitution.",
        product_ref=None, catalogue="8.14", pathway_nodes=["u8-transester"],
        trunk=[
            Step("nucleophilic_attack", "([C:1](=[O+0:2])-[O+0;X2:3].[O-;$([O-]-[CH3]):4])>>([C:1](-[O-:2])(-[O:3])-[O+0:4])",
                 "Methoxide gives a lone pair to the ester's electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                 "Step 1 · How does methoxide react with the ester?",
                 won_line="This is the tetrahedral intermediate. The old C=O oxygen holds the extra pair as O⁻."),
            Step("leaving_group_departure", "([O-:1]-[CX4:2]-[O+0;X2:4]-[CH2:5])>>([O+0:1]=[C:2].[O-:4]-[C:5])",
                 "The O⁻ gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with ethoxide.",
                 "Step 2 · The intermediate does not last. What happens to give the new ester?"),
        ],
    ),
    # --- Unit 9 -----------------------------------------------------------------------------------------------
    Entry(
        id="enol-acetone-acid", name="Keto-enol tautomerism", long_name="A ketone becomes its enol, acid catalyst",
        family="enol", unit=9, title="Acetone in acid",
        brief="Two steps, both proton transfers.",
        reactants=["CC(C)=O", "[OH3+]"], reagent_label="H₃O⁺", conditions="H₃O⁺ (cat.)",
        source_ref="OpenStax Organic Chemistry, 22.1 (keto-enol tautomerism)",
        success_line="Water took an H from the CH₃, and that gave the enol. H₃O⁺ is back. Only a trace is enol at any moment, but that trace is what reacts.",
        product_ref=None, catalogue="9.1", pathway_nodes=["u9-tautomer"],
        start_caption="These are two drawings of one molecule, and nothing has reacted yet. The second shows why O is δ− and C is δ+, so O's lone pair takes the H⁺.",
        trunk=from_wheel(W.ENOL_ACID,
                         ["The acid is the catalyst. What does it do to the ketone first?",
                          "The enol has a C=C. Which H has to come off to make it?"],
                         ["The O⁺ pulls electrons away from the carbons around it.", None],
                         # The wheel's line says the carbon is "even more open to attack"; in tautomerism nothing
                         # attacks (24 Dec critic). The point here is the H next door.
                         ["Acetone's oxygen uses a lone pair to take H⁺ from H₃O⁺. The new O⁺ pulls electrons toward it, so the H on the next carbon comes off more easily.",
                          "Water takes an H from the CH₃ next door. The C-H pair becomes the C=C, and the C=O pi pair moves onto the O⁺, which cancels its plus."]),
    ),
    Entry(
        id="enolate-alkylation-cyclohexanone", name="Enolate alkylation", long_name="An enolate and an alkyl halide make a new C-C bond",
        family="alkylation", unit=9, title="Cyclohexanone, LDA, then iodomethane",
        brief="Two steps: make the enolate, then an Sₙ2.",
        reactants=["O=C1CCCCC1", "CC(C)[N-]C(C)C"], reagent_label="LDA", conditions="1. LDA, −78 °C  2. CH₃I",
        source_ref="OpenStax Organic Chemistry, 22.7 (alkylation of enolate ions: direct alkylation of ketones)",
        success_line="LDA took the H next to C=O, which left that carbon electron-rich. The carbon then gave its pair to CH₃ as iodide left.",
        product_ref=None, catalogue="9.12", pathway_nodes=["u9-alkylation"],
        trunk=[
            Step("proton_transfer", "([CX4;R:9](-[#1:10])-[C;R:1]=[O+0:2].[N-:8])>>([C:9]=[C:1]-[O-:2].[#1:10]-[N+0:8])",
                 "LDA's nitrogen gives a lone pair to the H next to C=O. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which holds the minus.",
                 "Step 1 · LDA is a strong, bulky base. Which H does it take?",
                 won_line="That is the enolate. The carbon that lost the H is electron-rich."),
            Step("concerted_substitution", "([O-:1]-[C:2]=[C:3].[CH3:4]-[I:5])>>([O+0:1]=[C:2]-[C:3]-[C:4].[I-:5])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to CH₃ from the back. Iodide leaves with the C-I pair, so this is an Sₙ2.",
                 "Step 2 · Iodomethane is added. How does the enolate react with it?", add=["CI"], drop=["CC(C)NC(C)C"],
                 won_line="The methyl is on."),
        ],
    ),
    Entry(
        id="claisen-ethyl-acetate", name="Claisen condensation", long_name="Two esters make a β-keto ester",
        family="claisen", unit=9, title="Ethyl acetate, twice, with ethoxide",
        brief="Five steps. Push each one; the next waits until you draw it.",
        reactants=["CCOC(C)=O", "CCOC(C)=O", "CC[O-]"], reagent_label="NaOEt", conditions="1. NaOEt  2. H₃O⁺",
        source_ref=CLAISEN_SRC,
        success_line="One ester's enolate gave its pair to the other ester's C=O carbon, and ethoxide left. Two esters became one β-keto ester.",
        product_ref=None, catalogue="9.9", pathway_nodes=["u9-claisen"],
        trunk=claisen_steps("nucleophilic_attack", "Step 1 · Ethoxide is a strong base. What does it do to ethyl acetate?",
                            "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to the second ester's electron-poor C=O carbon. Its pi pair moves to oxygen.",
                            "Step 2 · How does the enolate react with the second ester?"),
    ),
    Entry(
        id="crossed-claisen-ethyl-benzoate", name="Crossed Claisen", long_name="Two different esters, one with no α hydrogen",
        family="claisen", unit=9, title="Ethyl acetate and ethyl benzoate",
        brief="Five steps. Only one of these esters can make an enolate.",
        reactants=["CCOC(C)=O", "[9*]C(=O)OCC", "CC[O-]"], reagent_label="NaOEt", conditions="1. NaOEt  2. H₃O⁺",
        source_ref="OpenStax Organic Chemistry, 23.7 and 23.8 (the Claisen condensation; mixed Claisen condensations)",
        success_line="Ethyl benzoate has no H next to its C=O, so it can only take electrons. Ethyl acetate can still react with itself, so use excess benzoate.",
        product_ref=None, catalogue="9.11", pathway_nodes=["u9-crossed-claisen"],
        trunk=claisen_steps("nucleophilic_attack", "Step 1 · Ethoxide is a strong base. Which H can it take?",
                            "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to ethyl benzoate's electron-poor C=O carbon. Its pi pair moves to oxygen.",
                            "Step 2 · How does the enolate react with ethyl benzoate?"),
    ),
    Entry(
        id="dieckmann-diethyl-adipate", name="Dieckmann condensation", long_name="A Claisen inside one molecule closes a ring",
        family="claisen", unit=9, title="Diethyl hexanedioate with ethoxide",
        brief="Five steps. Both esters are in the same molecule.",
        reactants=["CCOC(=O)CCCCC(=O)OCC", "CC[O-]"], reagent_label="NaOEt", conditions="1. NaOEt  2. H₃O⁺",
        source_ref="OpenStax Organic Chemistry, 23.9 (intramolecular Claisen condensations: the Dieckmann cyclization)",
        success_line="An enolate at one end of the chain gave its pair to the C=O carbon at the other end. A 1,6-diester closes a five-membered ring this way.",
        product_ref=None, catalogue="9.10", pathway_nodes=["u9-dieckmann"],
        trunk=claisen_steps("ring_closure", "Step 1 · Ethoxide is a strong base. What does it do to the diester?",
                            "The O⁻ pushes a pair down, and the C=C pair bonds to the other ester's electron-poor C=O carbon. Its pi pair moves to oxygen, and a ring closes.",
                            "Step 2 · How does the enolate react with the ester at the other end?"),
    ),
    Entry(
        id="michael-diethyl-malonate-mvk", name="Michael addition", long_name="An enolate adds 1,4 to an enone",
        family="michael", unit=9, title="Diethyl malonate and 3-buten-2-one",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["CCOC(=O)CC(=O)OCC", "C=CC(C)=O", "CC[O-]"], reagent_label="NaOEt", conditions="NaOEt (cat.), EtOH",
        source_ref="OpenStax Organic Chemistry, 23.10 (conjugate carbonyl additions: the Michael reaction)",
        success_line="The malonate carbon gave its pair to the enone's far CH₂, which resonance with C=O makes electron-poor. Ethoxide came back, so it is a catalyst.",
        product_ref=None, catalogue="9.16", fed=["C=CC(C)=O", "CCOC(=O)CC(=O)OCC"], pathway_nodes=["u9-michael"],
        trunk=[
            Step("proton_transfer", BETWEEN_TWO_ESTERS, "Ethoxide takes the H between the two C=O groups. The C-H pair becomes the C=C, the pi pair moves to oxygen, and both C=O groups share the minus.",
                 "Step 1 · Ethoxide is a base. Which H does it take?",
                 won_line="That is the enolate. The carbon that lost the H is electron-rich."),
            Step("nucleophilic_attack", MICHAEL, "The O⁻ pushes its pair down, so the C=C pair bonds to the enone's electron-poor CH₂. The enone's pi pairs shift along and end on its oxygen.",
                 "Step 2 · How does the enolate add to the enone?",
                 won_line="The new C-C bond is on the far carbon. The enone's oxygen holds the extra pair, so it is an enolate now.", mistakes=[MICHAEL_12]),
            Step("proton_transfer", "([O-:1]-[C:2]=[C:3].[#1:4]-[O+0:5]-[CX4:6])>>([O+0:1]=[C:2]-[C:3]-[#1:4].[O-:5]-[C:6])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair takes H⁺ from ethanol. The O-H pair stays on oxygen, which gives ethoxide back.",
                 "Step 3 · How does the new enolate become a ketone?"),
        ],
    ),
    Entry(
        id="robinson-cyclohexanone-mvk", name="Robinson annulation", long_name="A Michael addition, then an aldol condensation in the same molecule",
        family="robinson", unit=9, title="Cyclohexanone and 3-buten-2-one",
        brief="Eight steps: a Michael addition, then a ring-closing aldol condensation.",
        reactants=["O=C1CCCCC1", "C=CC(C)=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, heat",
        source_ref="OpenStax Organic Chemistry, 23.12 with 23.10 and 23.3 (the Robinson annulation; the Michael reaction; dehydration of aldol products)",
        success_line="The ring's enolate added to the enone's far CH₂. A second enolate gave its pair to the ring's C=O carbon, and losing water made the new C=C.",
        product_ref=None, catalogue="9.19", pathway_nodes=["u9-robinson"],
        trunk=[
            Step("proton_transfer", "([CX4;R:9](-[#1:10])-[C;R:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])",
                 "Hydroxide takes an H next to the ring's C=O. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which holds the minus.",
                 "Step 1 · Hydroxide is a base. What does it do to cyclohexanone?",
                 won_line="That is the enolate. The carbon that lost the H is electron-rich."),
            Step("nucleophilic_attack", MICHAEL, "The O⁻ pushes its pair down, so the C=C pair bonds to the enone's electron-poor CH₂. The enone's pi pairs shift along and end on its oxygen.",
                 "Step 2 · How does the enolate add to the enone?",
                 won_line="That was the Michael addition. The enone's oxygen holds the extra pair, so it is an enolate now.", mistakes=[MICHAEL_12]),
            Step("proton_transfer", "([O-:1]-[C:2]=[C:3].[#1:4]-[O+0;X2:5]-[#1:6])>>([O+0:1]=[C:2]-[C:3]-[#1:4].[O-:5]-[#1:6])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair takes H⁺ from water. The O-H pair stays on oxygen, which gives hydroxide back.",
                 "Step 3 · How does this enolate become a ketone?",
                 won_line="That is a 1,5-diketone. The aldol half starts here."),
            Step("proton_transfer", "([CH3:9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])",
                 "Hydroxide takes an H from the CH₃ next to C=O. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which makes a new enolate.",
                 "Step 4 · A six-membered ring is the goal. Which H does hydroxide take now?",
                 won_line="The carbon that lost the H and the ring's C=O carbon are atoms 1 and 6, so a bond between them closes a six-membered ring."),
            Step("ring_closure", "([O-:1]-[C:2]=[CH2:3].[C;R:4]=[O+0:5])>>([O+0:1]=[C:2]-[C:3]-[C:4]-[O-:5])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to the ring's electron-poor C=O carbon. Its pi pair moves to oxygen, and a ring closes.",
                 "Step 5 · How does the enolate close the ring?",
                 won_line="The ring is closed. The old C=O oxygen holds the extra pair as O⁻."),
            Step("proton_transfer", "([O-;$([O-]-[CX4]):1].[#1:2]-[O+0;X2:3]-[#1:4])>>([O+0:1]-[#1:2].[O-:3]-[#1:4])",
                 "The O⁻ gives a lone pair to an H of water, and the O-H pair stays behind as hydroxide. That is the aldol, a β-hydroxy ketone.",
                 "Step 6 · How does the O⁻ lose its charge?",
                 won_line="A β-hydroxy ketone. With heat it loses water."),
            Step("proton_transfer", "([CX4:9](-[#1:10])(-[C:1]=[O+0:2])-[C:11]-[O+0:12]-[#1:13].[O-:8]-[#1:6])>>([C:9](=[C:1]-[O-:2])-[C:11]-[O+0:12]-[#1:13].[#1:10]-[O+0:8]-[#1:6])",
                 "Hydroxide takes the H between C=O and C-OH. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which holds the minus.",
                 "Step 7 · Water has to leave. Which H does hydroxide take first?",
                 won_line="The enolate is electron-rich right next to the carbon that holds OH."),
            Step("leaving_group_departure", "([O-:1]-[C:2]=[C:3]-[C:4]-[O+0:5]-[#1:6])>>([O+0:1]=[C:2]-[C:3]=[C:4].[O-:5]-[#1:6])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair shifts over to make a new C=C. Hydroxide leaves with the C-O pair. This is E1cB.",
                 "Step 8 · How does the enolate get rid of the OH?"),
        ],
    ),
    Entry(
        id="acetoacetic-ester-1-bromobutane", name="Acetoacetic ester synthesis", long_name="An alkyl halide becomes a methyl ketone",
        family="acetoacetic", unit=9, title="Ethyl acetoacetate and 1-bromobutane",
        brief="Eleven steps in three parts: alkylate, hydrolyze the ester, lose CO₂.",
        reactants=["CCOC(=O)CC(C)=O", "CC[O-]"], reagent_label="NaOEt", conditions="1. NaOEt  2. CH₃CH₂CH₂CH₂Br  3. H₃O⁺, heat",
        source_ref="OpenStax Organic Chemistry, 22.7 and 21.6 (alkylation of enolate ions; chemistry of esters)",
        success_line="The enolate's carbon gave its pair to the CH₂ holding Br. Acid turned the ester into an acid, which lost CO₂ and left a methyl ketone.",
        product_ref=None, catalogue="9.14", fed=["CCOC(=O)CC(C)=O", "CCCCBr"], pathway_nodes=["u9-acetoacetic"],
        trunk=[
            Step("proton_transfer", BETWEEN_KETO_ESTER, "Ethoxide takes the H between the two C=O groups. The C-H pair becomes the C=C, and the ketone's pi pair moves to oxygen.",
                 "Step 1 · Ethoxide is a base. Which H does it take?",
                 won_line="Both C=O groups share the minus, and the carbon between them is electron-rich."),
            Step("concerted_substitution", "([O-:1]-[C:2]=[C:3].[CH2:4]-[Br:5])>>([O+0:1]=[C:2]-[C:3]-[C:4].[Br-:5])",
                 "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to the electron-poor CH₂ from the back. Bromide leaves with the C-Br pair (Sₙ2).",
                 "Step 2 · 1-Bromobutane is added. How does the enolate react with it?", add=["CCCCBr"], drop=["CCO"],
                 won_line="The butyl group is on. Next the ester is hydrolyzed in acid."),
            Step("proton_transfer", f"([C:1](=[O+0:2])-[O+0;X2:3]-[CX4:4].{H3O})>>([C:1](=[O+:2]-[#1:7])-[O:3]-[C:4].{H3O_OUT})",
                 "The ester's C=O oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ makes the C=O carbon more electron-poor.",
                 "Step 3 · Acid and water are added. What does H₃O⁺ do to the ester first?", add=["[OH3+]", "O"], drop=["[Br-]"],
                 won_line="The plus on oxygen makes the C=O carbon more electron-poor."),
            Step("nucleophilic_attack", "([C:1](=[O+:2]-[#1:9])-[O+0;X2:3]-[CX4:10].[#1:4]-[O+0;X2:5]-[#1:6])>>([C:1](-[O+0:2]-[#1:9])(-[O:3]-[C:10])-[O+:5](-[#1:4])-[#1:6])",
                 "Water gives a lone pair to the electron-poor C=O carbon. The pi pair moves onto the O⁺, which cancels its plus.",
                 "Step 4 · How does water react with the protonated ester?",
                 won_line="Water bonded. Its oxygen shared a lone pair, so it carries a plus."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "A second water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That oxygen is neutral, and H₃O⁺ is back.",
                 "Step 5 · How does the O⁺ lose its charge?",
                 won_line="The carbon now holds two OH groups and one OEt, all neutral."),
            Step("proton_transfer", f"([C:1](-[O+0;X2:2]-[CX4:3])-[O+0:9]-[#1:10].{H3O})>>([C:1](-[O+:2](-[#1:7])-[C:3])-[O:9]-[#1:10].{H3O_OUT})",
                 "The OEt oxygen uses a lone pair to take H⁺ from H₃O⁺. Ethanol is a weaker base than ethoxide, so it leaves more easily.",
                 "Step 6 · Ethanol has to leave. Where does H⁺ go to make that possible?",
                 won_line="The OEt oxygen carries a plus, so it is a good leaving group."),
            Step("leaving_group_departure", "([C:1](-[O+:2](-[#1:3])-[CX4:4])-[O+0:5]-[#1:6])>>([C:1]=[O+:5]-[#1:6].[O+0:2](-[#1:3])-[C:4])",
                 "An OH gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-O pair leaves with ethanol.",
                 "Step 7 · How does ethanol leave?",
                 won_line="Ethanol left with its pair. The C=O is back, with a plus on its oxygen."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That is the neutral β-keto acid.",
                 "Step 8 · How does the O⁺ lose its charge?", drop=["CCO"],
                 won_line="A β-keto acid. With heat it loses CO₂."),
            Step("pericyclic_step", "([O+0:1]=[C:2]-[C:3]-[C:4](=[O+0:5])-[O+0:6]-[#1:7])>>([#1:7]-[O+0:1]-[C:2]=[C:3].[O+0:5]=[C:4]=[O+0:6])",
                 "The ketone's pi pair takes the acid's H. The O-H pair becomes a C=O of CO₂, and the C-C pair becomes the enol's C=C as CO₂ leaves.",
                 "Step 9 · With heat the acid loses CO₂ in one step. Which three pairs move?", en_pivot=True,
                 won_line="CO₂ left, and the C-C pair stayed behind as the enol's C=C."),
            Step("proton_transfer", f"([#1:9]-[O+0:1]-[C:2]=[C:3].{H3O})>>([#1:9]-[O+:1]=[C:2]-[C:3]-[#1:7].{H3O_OUT})",
                 "The enol's oxygen pushes a lone pair down to make C=O⁺, and the C=C pair takes H⁺ from H₃O⁺. The O-H pair stays with water.",
                 "Step 10 · An enol turns into a ketone. In acid, what happens first?", drop=["O=C=O"],
                 won_line="The carbon has its H. The oxygen shared a lone pair, so it carries a plus."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts, "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The methyl ketone is neutral, and H₃O⁺ is back.",
                 "Step 11 · How does the O⁺ lose its charge?"),
        ],
    ),
]

ENTRIES += CARBONYL

# ---------------------------------------------------------------------------
# Aromatic substitution, alcohols, ethers and epoxides (units 3, 4 and 5; the catalogue has no unit 6 reaction).
# 26 Dec 2026. Same conventions as above, plus:
#   - a benzene ring is drawn as one set of single and double bonds, so each arrow has a pair to start from;
#   - the ion an aromatic ring makes carries its resonance forms, which the player shows when that step ends;
#   - AlCl4- and FeBr4- give up H-X the way Master Organic Chemistry draws it: the metal-halogen pair takes the H.
# Each sourceRef was opened and read for this file. Checking only; nothing is copied.
# ---------------------------------------------------------------------------

RING_KEEPS = "([CX4;R:4](-[#1:3])-[C+:5].[{x}:1]-[{m}-:2])>>([C:4]=[C+0:5].[{x}:1]-[#1:3].[{m}+0:2])"
RING_STEP = "How does the ring get its third double bond back?"


def metal_halide_takes_h(metal: str, x: str, caption: str) -> Step:
    """The last step of a Lewis acid catalysed substitution. A lone pair on the halogen is the other common way to
    draw it, so that arrow gets its own words instead of a bare miss."""
    return Step("proton_transfer", RING_KEEPS.format(x=x, m=metal), caption, f"Step {{n}} · {RING_STEP}",
                mistakes=[Mistake(f"([CX4;R:4](-[#1:3])-[C+:5].[{x}:1]-[{metal}-:2])>>([C:4]=[C+0:5].[{metal}-:2]-[{x}+:1]-[#1:3])",
                                  f"Right H. Check where the H-{x} pair starts.",
                                  f"You drew a new bond between {x} and the ring's H.",
                                  f"Here the pair comes from the {metal}-{x} bond, so {x} leaves {metal} as H{x}. A lone pair from {x} would leave {x} on both.",
                                  f"The {metal}-{x} bond, then the C-H bond on the ring.", every=True)])


def numbered(steps: list[Step]) -> list[Step]:
    for k, st in enumerate(steps):
        st.prompt = st.prompt.replace("{n}", str(k + 1))
    return steps


EAS_WON = "The ring gave up two electrons, so it carries a plus. Three ring carbons share that plus."

ARENES = [
    # --- Unit 3 -----------------------------------------------------------------------------------------------
    Entry(
        id="eas-bromination-benzene", name="Bromination", long_name="Benzene swaps an H for Br, iron(III) bromide catalyst",
        family="eas-bromination", unit=3, title="Benzene and Br₂ with FeBr₃",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["BrBr", "Br[Fe](Br)Br"], reagent_label="Br₂, FeBr₃", conditions="Br₂, FeBr₃ (cat.)",
        source_ref="OpenStax Organic Chemistry, 16.1 (bromination); Master Organic Chemistry, EAS 1: halogenation (arrows)",
        success_line="FeBr₃ pulled on Br₂ until benzene's pi pair could take one Br. The ring then lost H⁺, which made it aromatic again.",
        product_ref=None, catalogue="3.1", fed=["c1ccccc1", "BrBr"], pathway_nodes=["u3-halo"], quiet_ring=True,
        trunk=numbered([
            Step("nucleophilic_attack", "([Br:1]-[Br:2].[Fe+0:3])>>([Br:1]-[Br+:2]-[Fe-:3])",
                 "One Br gives a lone pair to iron, which is short of electrons. That Br now carries a plus and pulls on the Br-Br pair.",
                 "Step 1 · FeBr₃ is a Lewis acid. How does Br₂ react with it?",
                 won_line="The Br with the plus is a good leaving group, so the other Br is ready to be attacked."),
            Step("nucleophilic_attack", "([C;R:1]=[C;R:2].[Br:3]-[Br+:4]-[Fe-:5])>>([C:1](-[Br:3])-[C+:2].[Br+0:4]-[Fe-:5])",
                 "A pi pair of the ring bonds to the electron-poor end Br. Br can't keep both bonds, so the Br-Br pair leaves with FeBr₄⁻.",
                 "Step 2 · Benzene is added. How does it react with the activated bromine?", add=["c1ccccc1"], won_line=EAS_WON, forms=True),
            metal_halide_takes_h("Fe", "Br", "An Fe-Br pair takes the H, which leaves as HBr. The C-H pair drops into the ring as a C=C, so the ring is aromatic again."),
        ]),
    ),
    Entry(
        id="eas-nitration-benzene", name="Nitration", long_name="Benzene swaps an H for NO₂",
        family="eas-nitration", unit=3, title="Benzene and HNO₃ with H₂SO₄",
        brief="Four steps. The first two make the electrophile, NO₂⁺.",
        reactants=["O[N+](=O)[O-]", "OS(=O)(=O)O"], reagent_label="HNO₃, H₂SO₄", conditions="HNO₃, H₂SO₄",
        source_ref="OpenStax Organic Chemistry, 16.2 (aromatic nitration); Master Organic Chemistry, EAS 2: nitration (arrows)",
        success_line="Sulfuric acid turned HNO₃ into NO₂⁺, which took a pi pair from benzene. The ring then lost H⁺, which made it aromatic again.",
        product_ref=None, catalogue="3.3", fed=["c1ccccc1", "O[N+](=O)[O-]"], pathway_nodes=["u3-nitration", "u3-arenium"], quiet_ring=True,
        trunk=[
            Step("proton_transfer", "([O+0;X2;$(O-[N+]):1].[#1:2]-[O+0:3]-[S:4])>>([O+:1]-[#1:2].[O-:3]-[S:4])",
                 "The OH of nitric acid uses a lone pair to take H⁺ from H₂SO₄, which keeps the O-H pair. Water leaves more easily than OH⁻.",
                 "Step 1 · Sulfuric acid is the stronger acid. What does it do to nitric acid?",
                 won_line="The OH is now OH₂⁺, a good leaving group."),
            Step("leaving_group_departure", "([O-:1]-[N+:2]-[O+;X3:3])>>([O+0:1]=[N+:2].[O+0:3])",
                 "The O⁻ gives a lone pair to make a second N=O. Nitrogen can't hold more than 8 electrons, so the N-O pair leaves with water.",
                 "Step 2 · How does water leave?",
                 won_line="That is the nitronium ion, NO₂⁺. Its nitrogen is very electron-poor."),
            Step("nucleophilic_attack", "([C;R:1]=[C;R:2].[O+0:3]=[N+:4]=[O+0:5])>>([C:1](-[N+:4](=[O:5])-[O-:3])-[C+:2])",
                 "A pi pair of the ring bonds to the electron-poor nitrogen. Nitrogen can't hold more than 8 electrons, so an N=O pi pair moves to oxygen.",
                 "Step 3 · Benzene is added. How does it react with NO₂⁺?", add=["c1ccccc1"], drop=["O"], won_line=EAS_WON, forms=True),
            Step("proton_transfer", "([O-;$([O-]-S):1].[#1:2]-[CX4;R:3]-[C+:4])>>([O+0:1]-[#1:2].[C:3]=[C+0:4])",
                 "HSO₄⁻ gives a lone pair to the H. The C-H pair drops into the ring as a C=C, so the ring is aromatic again and H₂SO₄ is back.",
                 f"Step 4 · {RING_STEP}"),
        ],
    ),
    Entry(
        id="eas-alkylation-benzene-2-chloropropane", name="Friedel-Crafts alkylation", long_name="Benzene swaps an H for an alkyl group, AlCl₃ catalyst",
        family="friedel-crafts-alkylation", unit=3, title="Benzene and 2-chloropropane with AlCl₃",
        brief="Four steps. The first two make the electrophile, a carbocation.",
        reactants=["CC(C)Cl", "Cl[Al](Cl)Cl"], reagent_label="AlCl₃", conditions="(CH₃)₂CHCl, AlCl₃ (cat.)",
        source_ref="OpenStax Organic Chemistry, 16.3 (the Friedel-Crafts alkylation); Master Organic Chemistry, Friedel-Crafts (arrows)",
        success_line="AlCl₃ helped Cl leave, and benzene's pi pair took the secondary cation. The ring then lost H⁺, which made it aromatic again.",
        product_ref=None, catalogue="3.5", fed=["c1ccccc1", "CC(C)Cl"], pathway_nodes=["u3-fc-alkyl"], quiet_ring=True,
        trunk=numbered([
            Step("nucleophilic_attack", "([CX4:1]-[Cl+0:2].[Al+0:3])>>([C:1]-[Cl+:2]-[Al-:3])",
                 "Chlorine gives a lone pair to aluminum, which has only six electrons. Cl now carries a plus and pulls on the C-Cl pair.",
                 "Step 1 · AlCl₃ is a Lewis acid. How does 2-chloropropane react with it?",
                 won_line="The Cl with the plus is a good leaving group."),
            Step("leaving_group_departure", "([CX4:1]-[Cl+:2]-[Al-:3])>>([C+:1].[Cl+0:2]-[Al-:3])",
                 "The C-Cl pair leaves with chlorine as AlCl₄⁻. That gives a secondary carbocation.",
                 "Step 2 · What happens to the C-Cl bond now?",
                 won_line="That is the electrophile, a secondary cation. Its carbon has only six electrons."),
            Step("nucleophilic_attack", "([C;R:1]=[C;R:2].[C+;!R:3])>>([C:1](-[C+0:3])-[C+:2])",
                 "A pi pair of the ring bonds to the cation's carbon, which had only six electrons. One ring carbon is left short, so the plus is on the ring.",
                 "Step 3 · Benzene is added. How does it react with the cation?", add=["c1ccccc1"], won_line=EAS_WON, forms=True),
            metal_halide_takes_h("Al", "Cl", "An Al-Cl pair takes the H, which leaves as HCl. The C-H pair drops into the ring as a C=C, so the ring is aromatic again."),
        ]),
    ),
    Entry(
        id="eas-acylation-benzene-acetyl-chloride", name="Friedel-Crafts acylation", long_name="Benzene swaps an H for an acyl group, AlCl₃",
        family="friedel-crafts-acylation", unit=3, title="Benzene and acetyl chloride with AlCl₃",
        brief="Four steps. The first two make the electrophile, an acylium ion.",
        reactants=["CC(=O)Cl", "Cl[Al](Cl)Cl"], reagent_label="AlCl₃", conditions="CH₃COCl, AlCl₃",
        source_ref="OpenStax Organic Chemistry, 16.3 (the Friedel-Crafts acylation); Master Organic Chemistry, Friedel-Crafts (arrows)",
        success_line="AlCl₃ took Cl from acetyl chloride, and benzene's pi pair took the acylium ion. The ring then lost H⁺, which gives an aryl ketone.",
        product_ref=None, catalogue="3.6", fed=["c1ccccc1", "CC(=O)Cl"], pathway_nodes=["u3-fc-acyl"], quiet_ring=True,
        trunk=numbered([
            Step("nucleophilic_attack", "([CX3:1](=[O:4])-[Cl+0:2].[Al+0:3])>>([C:1](=[O:4])-[Cl+:2]-[Al-:3])",
                 "Chlorine gives a lone pair to aluminum, which has only six electrons. Cl now carries a plus and pulls on the C-Cl pair.",
                 "Step 1 · AlCl₃ is a Lewis acid. How does the chlorine of acetyl chloride react with it?",
                 won_line="The Cl with the plus is a good leaving group."),
            Step("leaving_group_departure", "([C:1](=[O+0:4])-[Cl+:2]-[Al-:3])>>([C:1]#[O+:4].[Cl+0:2]-[Al-:3])",
                 "Oxygen gives a lone pair to make a C≡O⁺ triple bond. Carbon can't hold more than 8 electrons, so the C-Cl pair leaves as AlCl₄⁻.",
                 "Step 2 · Oxygen helps chlorine leave. Which two pairs move?",
                 won_line="That is the acylium ion. Oxygen carries the plus, and it makes the carbon electron-poor.", forms=True),
            Step("nucleophilic_attack", "([C;R:1]=[C;R:2].[C:3]#[O+:4])>>([C:1](-[C:3]=[O+0:4])-[C+:2])",
                 "A pi pair of the ring bonds to the acylium carbon. Carbon can't hold more than 8 electrons, so one C≡O pi pair moves onto the O⁺.",
                 "Step 3 · Benzene is added. How does it react with the acylium ion?", add=["c1ccccc1"], won_line=EAS_WON, forms=True),
            metal_halide_takes_h("Al", "Cl", "An Al-Cl pair takes the H, which leaves as HCl. The C-H pair drops into the ring as a C=C, so the ring is aromatic again."),
        ]),
    ),
    # --- Unit 4 -----------------------------------------------------------------------------------------------
    Entry(
        id="snar-4-fluoronitrobenzene-methoxide", name="SₙAr", long_name="Nucleophilic aromatic substitution, addition then elimination",
        family="snar", unit=4, title="4-Fluoronitrobenzene and methoxide",
        brief="Two steps: add, then eliminate. Push each one.",
        reactants=["O=[N+]([O-])c1ccc(F)cc1", "C[O-]"], reagent_label="NaOCH₃", conditions="NaOCH₃, CH₃OH",
        source_ref="OpenStax Organic Chemistry, 16.6 (nucleophilic aromatic substitution); Master Organic Chemistry, NAS (arrows)",
        success_line="Methoxide added to the carbon holding F, and the nitro group held the extra pair. Fluoride then left, and the ring is aromatic again.",
        product_ref=None, catalogue="4.1", pathway_nodes=["u4-snar", "u4-mechanism"],
        trunk=[
            # The extra pair is drawn where the Path lesson (u4-mechanism) draws it, on a nitro oxygen: the best form.
            Step("nucleophilic_attack", "([O-;$([O-]-[CH3]):1].[C;R:2](-[F:3])=[C;R:4]-[C;R:5]=[C;R:6]-[N+:7]=[O+0:8])"
                 ">>([O+0:1]-[C:2](-[F:3])-[C:4]=[C:5]-[C:6]=[N+:7]-[O-:8])",
                 "Methoxide gives a lone pair to the electron-poor carbon holding F. Three pi pairs shift over, and the last one lands on a nitro oxygen.",
                 "Step 1 · How does methoxide add, with the extra pair ending on a nitro oxygen?",
                 won_line="This is the Meisenheimer complex. The nitro group and three ring carbons share the extra pair.", forms=True),
            Step("leaving_group_departure", "([O-:8]-[N+:7]=[C;R:6]-[C;R:5]=[C;R:4]-[C;R:2]-[F:3])>>([O+0:8]=[N+:7]-[C:6]=[C:5]-[C:4]=[C:2].[F-:3])",
                 "The O⁻ pushes its pair back, and the pi pairs shift toward the carbon holding F. It can't hold more than 8 electrons, so fluoride leaves.",
                 "Step 2 · How does the ring become aromatic again?"),
        ],
    ),
    Entry(
        id="benzyne-chlorobenzene-amide", name="Benzyne", long_name="Elimination then addition, through benzyne",
        family="benzyne", unit=4, title="Chlorobenzene and amide ion",
        brief="Three steps: eliminate, add, then one proton transfer.",
        reactants=["Clc1ccccc1", "[NH2-]", "[NH2-]"], reagent_label="KNH₂", conditions="KNH₂, NH₃ (l)",
        source_ref="OpenStax Organic Chemistry, 16.7 (benzyne); Master Organic Chemistry, NAS 2: the benzyne mechanism (arrows)",
        success_line="Amide took an H and chloride left, which made benzyne. A second amide added to the triple bond, and the ring took H⁺ from NH₃.",
        product_ref=None, catalogue="4.2", fed=["Clc1ccccc1", "[NH2-]"], pathway_nodes=["u4-benzyne"],
        trunk=[
            Step("concerted_elimination", "([N-:1].[#1:2]-[C;R:3]=[C;R:4]-[Cl:5])>>([N+0:1]-[#1:2].[C:3]#[C:4].[Cl-:5])",
                 "Amide gives a lone pair to an H next to the C-Cl carbon. The C-H pair becomes a third C-C bond as the C-Cl pair leaves with chloride.",
                 "Step 1 · No nitro group helps this ring. What does the strong base do to chlorobenzene?", alike="ring",
                 won_line="That is benzyne. Its triple bond is bent inside the ring, so it is weak and reacts fast."),
            Step("nucleophilic_attack", "([N-:1].[C;R:2]#[C;R:3])>>([N+0:1]-[C:2]=[C-:3])",
                 "The second amide gives a lone pair to one carbon of the triple bond. The weak third pair moves to the other carbon, which holds the minus.",
                 "Step 2 · How does the second amide react with benzyne?", drop=["[Cl-]"],
                 won_line="The new C-N bond is made. The pair on carbon points away from the ring, so the ring can't share it."),
            Step("proton_transfer", "([C-;R:1].[#1:2]-[N+0;$(N(-[#1])(-[#1])-[#1]):3])>>([C+0:1]-[#1:2].[N-:3])",
                 "The ring carbon gives its pair to an H of NH₃. The N-H pair stays on nitrogen, so an amide ion is back.",
                 "Step 3 · How does the ring carbon lose its minus?"),
        ],
    ),
    # --- Unit 5 -----------------------------------------------------------------------------------------------
    Entry(
        id="alcohol-hbr-1-butanol", name="Alcohol to bromide, HBr", long_name="A primary alcohol and HBr, by Sₙ2",
        family="alcohol-hx", unit=5, title="1-Butanol and HBr",
        brief="Two steps: turn OH into a good leaving group, then an Sₙ2.",
        reactants=["CCCCO", "Br"], reagent_label="HBr", conditions="HBr, heat",
        source_ref="Master Organic Chemistry, making alkyl halides from alcohols, part 2 (primary alcohols with HX, SN2)",
        success_line="Acid turned the OH into water, a much better leaving group. Bromide then gave its pair to the CH₂ from the back as water left.",
        product_ref=None, catalogue="5.2", pathway_nodes=["u5-roh-rx"],
        trunk=[
            Step("proton_transfer", "([O+0;X2:1]-[CX4:2].[#1:3]-[Br:4])>>([O+:1](-[C:2])-[#1:3].[Br-:4])",
                 "The alcohol's oxygen uses a lone pair to take H⁺ from HBr, and Br keeps the H-Br pair. Water leaves more easily than OH⁻.",
                 "Step 1 · OH⁻ is a poor leaving group. What does HBr do to the alcohol first?",
                 won_line="The OH is now OH₂⁺, a good leaving group."),
            Step("concerted_substitution", "([Br-:1].[CX4:2]-[O+:3])>>([Br+0:1]-[C:2].[O+0:3])",
                 "Bromide gives a lone pair to the CH₂ from the back. Carbon can't hold more than 8 electrons, so the C-O pair leaves with water.",
                 "Step 2 · A primary cation is too unstable to form. How does bromide react instead?"),
        ],
    ),
    Entry(
        id="alcohol-pbr3-1-butanol", name="Alcohol to bromide, PBr₃", long_name="A primary alcohol and phosphorus tribromide",
        family="alcohol-pbr3", unit=5, title="1-Butanol and PBr₃",
        brief="Two steps: turn OH into a good leaving group, then an Sₙ2.",
        reactants=["CCCCO", "BrP(Br)Br"], reagent_label="PBr₃", conditions="PBr₃",
        source_ref="OpenStax Organic Chemistry, 17.6 (conversion of alcohols into alkyl halides); Master Organic Chemistry, PBr3 and SOCl2 (arrows)",
        success_line="Phosphorus took a pair from oxygen, which made a good leaving group. Bromide then attacked the CH₂ from the back, an Sₙ2.",
        product_ref=None, catalogue="5.3",
        trunk=[
            Step("nucleophilic_attack", "([O+0;X2:1]-[CX4:2].[P:3]-[Br:4])>>([O+:1](-[C:2])-[P:3].[Br-:4])",
                 "The alcohol's oxygen gives a lone pair to phosphorus, which is electron-poor. The P-Br pair leaves with bromide.",
                 "Step 1 · How does the alcohol react with PBr₃?",
                 won_line="Oxygen now carries a plus and holds PBr₂, so it is a good leaving group."),
            Step("concerted_substitution", "([Br-:1].[CX4:2]-[O+:3])>>([Br+0:1]-[C:2].[O+0:3])",
                 "Bromide gives a lone pair to the CH₂ from the back. Carbon can't hold more than 8 electrons, so the C-O pair leaves with HOPBr₂.",
                 "Step 2 · The bromide that left is a good nucleophile. What does it do?"),
        ],
    ),
    Entry(
        id="dehydration-2-3-dimethyl-2-butanol", name="Acid dehydration", long_name="A tertiary alcohol loses water in acid, by E1",
        family="dehydration", unit=5, title="2,3-Dimethyl-2-butanol in acid, heated",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["CC(O)(C)C(C)C", "[OH3+]"], reagent_label="H₃O⁺", conditions="H₂SO₄, H₂O, heat",
        source_ref="OpenStax Organic Chemistry, 17.6 (dehydration of alcohols to yield alkenes)",
        success_line="Acid turned the OH into water, which left a tertiary cation. Losing the H next door gives the more substituted C=C (Zaitsev).",
        product_ref=None, catalogue="5.7", fed=["CC(O)(C)C(C)C"], pathway_nodes=["u5-dehydration"],
        trunk=[
            Step("proton_transfer", f"([O+0;X2:1]-[CX4:2].{H3O})>>([O+:1](-[C:2])-[#1:7].{H3O_OUT})",
                 "The OH uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. Water leaves more easily than OH⁻.",
                 "Step 1 · OH⁻ is a poor leaving group. What does the acid do to the alcohol first?",
                 won_line="The OH is now OH₂⁺, a good leaving group."),
            Step("leaving_group_departure", "([CX4:1]-[O+:2])>>([C+:1].[O+0:2])",
                 "The C-O pair leaves with water, which cancels oxygen's plus. The carbon is left with only six electrons.",
                 "Step 2 · What happens to the C-O bond now?",
                 won_line="Water left with its pair. This cation is tertiary, so it is stable enough to form."),
            Step("proton_transfer", "([C+:1]-[CX4;$(C(-[#6])(-[#6])-[#6]):2]-[#1:3].[O+0;X2;$(O(-[#1])-[#1]):4])>>([C+0:1]=[C:2].[#1:3]-[O+:4])",
                 "Water gives a lone pair to an H on the next carbon. The C-H pair becomes the C=C, which gives the cation its eight electrons.",
                 "Step 3 · The more substituted alkene forms. How does the cation get there?"),
        ],
    ),
    Entry(
        id="williamson-ethanol-iodomethane", name="Williamson ether synthesis", long_name="An alcohol becomes an alkoxide, then an ether",
        family="williamson", unit=5, title="Ethanol, NaH, then iodomethane",
        brief="Two steps: make the alkoxide, then an Sₙ2.",
        reactants=["CCO", "[H-]"], reagent_label="NaH", conditions="1. NaH  2. CH₃I",
        source_ref="OpenStax Organic Chemistry, 18.2 (preparing ethers: the Williamson ether synthesis)",
        success_line="Hydride took the alcohol's H, which left an alkoxide. Its oxygen gave a pair to CH₃ from the back as iodide left.",
        product_ref=None, catalogue="5.12", fed=["CCO", "CI"], pathway_nodes=["u5-williamson"],
        trunk=[
            Step("proton_transfer", "([H-:1].[#1:2]-[O+0;X2:3])>>([H+0:1]-[#1:2].[O-:3])",
                 "Hydride gives its lone pair to the alcohol's H. The O-H pair stays on oxygen, and H₂ bubbles away.",
                 "Step 1 · Hydride is a very strong base. What does it do to ethanol?",
                 won_line="That is ethoxide. An O⁻ is a much better nucleophile than an OH."),
            Step("concerted_substitution", "([O-:1].[CX4;$(C(-[#1])(-[#1])-[#1]):2]-[I:3])>>([O+0:1]-[C:2].[I-:3])",
                 "Ethoxide gives a lone pair to CH₃ from the back. Carbon can't hold more than 8 electrons, so the C-I pair leaves with iodide.",
                 "Step 2 · Iodomethane is added. How does ethoxide react with it?", add=["CI"], drop=["[H][H]"]),
        ],
    ),
    Entry(
        id="ether-cleavage-methoxycyclohexane-hi", name="Ether cleavage", long_name="HI splits an ether into an alkyl iodide and an alcohol",
        family="ether-cleavage", unit=5, title="Methoxycyclohexane and HI",
        brief="Two steps: protonate, then an Sₙ2 at the less crowded carbon.",
        reactants=["COC1CCCCC1", "I"], reagent_label="HI", conditions="HI (1 equiv.), heat",
        source_ref="OpenStax Organic Chemistry, 18.3 (reactions of ethers: acidic cleavage)",
        success_line="Acid made the oxygen part of a good leaving group. Iodide then attacked CH₃, the less crowded carbon, and the ring kept the OH.",
        product_ref=None, catalogue="5.15", pathway_nodes=["u5-cleavage"],
        trunk=[
            Step("proton_transfer", "([O+0;X2:1](-[CX4:2])-[CX4:5].[#1:3]-[I:4])>>([O+:1](-[C:2])(-[C:5])-[#1:3].[I-:4])",
                 "The ether's oxygen uses a lone pair to take H⁺ from HI, and the H-I pair stays with I. An alcohol leaves more easily than an alkoxide.",
                 "Step 1 · An alkoxide is a poor leaving group. What does HI do to the ether first?",
                 won_line="Oxygen carries a plus, so either C-O bond could break as an alcohol leaves."),
            Step("concerted_substitution", "([I-:1].[CX4;$(C(-[#1])(-[#1])-[#1]):2]-[O+:3])>>([I+0:1]-[C:2].[O+0:3])",
                 "Iodide gives a lone pair to CH₃ from the back, where there is the most room. The C-O pair leaves with the alcohol.",
                 "Step 2 · Two carbons are bonded to the O⁺. How does iodide react?"),
        ],
    ),
    Entry(
        id="epoxide-opening-methoxide", name="Epoxide opening in base", long_name="Methoxide opens an epoxide at the less crowded carbon",
        family="epoxide-base", unit=5, title="2,2-Dimethyloxirane and methoxide",
        brief="Two steps: open the ring, then one proton transfer.",
        reactants=["CC1(C)CO1", "C[O-]"], reagent_label="NaOCH₃", conditions="NaOCH₃, CH₃OH",
        source_ref="OpenStax Organic Chemistry, 18.5 (reactions of epoxides: base-catalyzed ring-opening)",
        success_line="Methoxide attacked the CH₂, the less crowded carbon, and the strained ring opened. The O⁻ then took H⁺ from methanol.",
        product_ref=None, catalogue="5.19", pathway_nodes=["u5-ep-base"],
        trunk=[
            Step("concerted_substitution", "([O-;$([O-]-[#6]):1].[CX4;R;$(C(-[#1])-[#1]):2]-[O+0;R:3])>>([O+0:1]-[C:2].[O-:3])",
                 "Methoxide gives a lone pair to the CH₂ from the back. Carbon can't hold more than 8 electrons, so the C-O pair moves to oxygen and the ring opens.",
                 "Step 1 · Methoxide is a strong nucleophile. How does it open the ring?",
                 won_line="The ring is open, and the old ring oxygen holds the extra pair as O⁻."),
            Step("proton_transfer", "([O-:1].[#1:2]-[O+0;X2:3])>>([O+0:1]-[#1:2].[O-:3])",
                 "The O⁻ gives a lone pair to the H of methanol. The O-H pair stays on oxygen, so methoxide is back.",
                 "Step 2 · Methanol is the solvent. How does the O⁻ lose its charge?", add=["CO"]),
        ],
    ),
    Entry(
        id="epoxide-opening-water-acid", name="Epoxide opening in acid", long_name="Water opens an epoxide in acid to give a trans diol",
        family="epoxide-acid", unit=5, title="Cyclohexene oxide in aqueous acid",
        brief="Three steps. Push each one; the next waits until you draw it.",
        reactants=["C1CC[C@H]2O[C@H]2C1", "[OH3+]", "O"], reagent_label="H₃O⁺", conditions="H₂O, H₃O⁺ (cat.)",
        source_ref="OpenStax Organic Chemistry, 18.5 (reactions of epoxides: acid-catalyzed ring-opening)",
        success_line="Acid put a plus on the ring oxygen, so water could open the ring from the back. The two OH groups end up trans, on opposite faces.",
        product_ref=None, catalogue="5.20", stereo=True, pathway_nodes=["u5-anti-diol"],
        trunk=[
            Step("proton_transfer", f"([O+0;X2;R:1].{H3O})>>([O+:1]-[#1:7].{H3O_OUT})",
                 "The epoxide's oxygen uses a lone pair to take H⁺ from H₃O⁺, which keeps the O-H pair. The new O⁺ pulls on both C-O pairs.",
                 "Step 1 · The acid is the catalyst. What does it do to the epoxide first?", alike="mirror",
                 won_line="The O⁺ pulls electrons from both ring carbons, and the three-membered ring is strained."),
            Step("concerted_substitution", "([O+0;X2;$(O(-[#1])-[#1]):1].[99CX4@:2]-[O+:3])>>([O+:1]-[99C@@:2].[O+0:3])",
                 "Water gives a lone pair to a ring carbon from the back, opposite the C-O bond. That C-O pair moves onto the O⁺ and the ring opens.",
                 "Step 2 · How does water open the protonated epoxide?", alike="mirror", pin="[CX4;R;$(C-[O+])]",
                 won_line="Water came in from the back, so the two oxygens are on opposite faces."),
            Step("proton_transfer", W.deprotonate_oxonium().smarts,
                 "Another water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The diol is neutral, and H₃O⁺ is back.",
                 "Step 3 · How does the O⁺ lose its charge?"),
        ],
    ),
]

ENTRIES += ARENES
import mech_amines  # noqa: E402  (unit 10)
ENTRIES += mech_amines.entries(Entry, Step, Mistake)
import mech_gaps  # noqa: E402  (units 1, 7, 8, 9 and 12)
mech_gaps.place(ENTRIES, Entry, Step, Mistake)
import mech_eas_sub  # noqa: E402  (unit 3, a ring that already holds a group)
ENTRIES += mech_eas_sub.entries(Entry, Step, Mistake, metal_halide_takes_h, numbered)

# Entries that run clean but wait for the owner's chemist. Never written to a shipped file.
HELD: list[Entry] = mech_gaps.held(Entry, from_wheel)

# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

# Units drawn with every H of an OH2+ shown and the Sn2 nucleophile walked round to the back.
TEXTBOOK_UNITS = {3, 4, 5, 10}
STEP_KINDS = {"concerted_substitution", "concerted_elimination", "leaving_group_departure", "nucleophilic_attack", "proton_transfer",
              "ring_closure", "pericyclic_step", "alkyl_shift"}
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


_CATALOGUE_ROWS: dict | None = None


def catalogue_product(row_id: str, fed: list[str] | None, where: str) -> str:
    """The product the reaction catalogue's own template gives for these reactants. Run here with RDKit, so the
    mechanism's end is checked against a rule written apart from its steps. With the row's own reactants the result
    must also be the product the catalogue stores."""
    global _CATALOGUE_ROWS
    if _CATALOGUE_ROWS is None:
        _CATALOGUE_ROWS = {r["id"]: r for r in json.loads(CATALOGUE.read_text(encoding="utf-8"))["reactions"]}
    row = _CATALOGUE_ROWS.get(row_id)
    if row is None:
        fail(f"{where}: the reaction catalogue has no row {row_id}")
    if not row["rdkit"]["product_derived_by_template"] or row["dispute_level"] == "outcome":
        fail(f"{where}: catalogue row {row_id} is not settled (product not derived, or sources disagree on the product)")
    smarts = row["reaction_template"]["smarts"]
    reactants = fed if fed is not None else row["reaction_template"]["fed"]
    rxn = AllChem.ReactionFromSmarts(smarts)
    if rxn.GetNumReactantTemplates() != len(reactants):
        fail(f"{where}: catalogue template {row_id} wants {rxn.GetNumReactantTemplates()} reactants, fed {len(reactants)}")
    seen = set()
    for ps in rxn.RunReactants(tuple(W.mol(x) for x in reactants)):
        try:
            main = W.drill.gsr.fix_h(ps[0])
        except Exception:  # noqa: BLE001  (a product RDKit will not sanitize is no product)
            continue
        flat = Chem.Mol(main)
        Chem.RemoveStereochemistry(flat)
        seen.add(Chem.MolToSmiles(W.mol(Chem.MolToSmiles(flat))))
    if len(seen) != 1:
        fail(f"{where}: catalogue template {row_id} gives {len(seen)} products for {reactants}: {sorted(seen)}")
    got = next(iter(seen))
    if fed is None:
        stored = Chem.Mol(W.mol(row["products"][0]))
        Chem.RemoveStereochemistry(stored)
        if Chem.MolToSmiles(stored) != got:
            fail(f"{where}: catalogue row {row_id} stores {Chem.MolToSmiles(stored)}, its template gives {got}")
    return got


def one_product(smarts: str, reactants: list[str], where: str) -> str:
    rxn = AllChem.ReactionFromSmarts(smarts)
    seen = set()
    for ps in rxn.RunReactants(tuple(W.mol(x) for x in reactants)):
        seen.add(Chem.MolToSmiles(W.mol(Chem.MolToSmiles(W.drill.gsr.fix_h(ps[0])))))
    if len(seen) != 1:
        fail(f"{where}: the entry's own rule gives {len(seen)} products for {reactants}: {sorted(seen)}")
    return next(iter(seen))


def entry_product(entry: Entry, where: str) -> str:
    """What the steps must end at: the catalogue row's product, or the entry's own rule checked against the row."""
    if entry.template is None:
        if entry.catalogue is None:
            fail(f"{where}: an entry outside the reaction table names its catalogue row")
        return catalogue_product(entry.catalogue, entry.fed, where)
    got = one_product(entry.template, entry.fed or entry.reactants, where)
    if entry.catalogue is not None:
        want = catalogue_product(entry.catalogue, entry.then_from or entry.fed, where)
        end = one_product(entry.then, [got], where)
        if end != want:
            fail(f"{where}: the end carried on gives {end}, catalogue row {entry.catalogue} gives {want}")
    return got


def model_3d(smiles: str, where: str) -> dict:
    """The product as a 3-D model: ETKDGv3 then MMFF, centred, every H included (the sandbox's own recipe)."""
    h = Chem.AddHs(W.mol(smiles))
    params = AllChem.ETKDGv3()
    params.randomSeed = MODEL_SEED
    if AllChem.EmbedMolecule(h, params) != 0:
        fail(f"{where}: no 3-D model for {smiles}")
    # An open-chain C=C with no geometry in its SMILES is embedded either way at random: the model shows the trans one.
    if mech_gaps.make_trans(h, h.GetConformer()) and AllChem.EmbedMolecule(h, params) != 0:
        fail(f"{where}: no trans 3-D model for {smiles}")
    AllChem.MMFFOptimizeMolecule(h, maxIters=2000)
    conf = h.GetConformer()
    pts = [conf.GetAtomPosition(i) for i in range(h.GetNumAtoms())]
    cx, cy, cz = (sum(getattr(q, k) for q in pts) / len(pts) for k in ("x", "y", "z"))
    atoms = [{"el": a.GetSymbol(), "x": round(pts[a.GetIdx()].x - cx, 3), "y": round(pts[a.GetIdx()].y - cy, 3), "z": round(pts[a.GetIdx()].z - cz, 3)}
             for a in h.GetAtoms()]
    bonds = [{"a": b.GetBeginAtomIdx(), "b": b.GetEndAtomIdx(), "order": b.GetBondTypeAsDouble() if b.GetIsAromatic() else int(b.GetBondTypeAsDouble())}
             for b in h.GetBonds()]
    return {"smiles": smiles, "atoms": atoms, "bonds": bonds}


# ---------------------------------------------------------------------------
# Running a path
# ---------------------------------------------------------------------------

def start_state(entry: Entry) -> tuple[Chem.Mol, list[int]]:
    """The reactants as one explicit-hydrogen graph, and the next free atom number (in a list, so `run` can move it on
    when a later step adds a reagent)."""
    state, nxt = None, 1
    for smi in entry.reactants:
        m, nxt = W.prepare(kekule_mol(smi), nxt)
        state = m if state is None else W.combine(state, m)
    return W.seal(state), [nxt]


def alike_ranks(m: Chem.Mol, how: str) -> list[int]:
    c = Chem.Mol(m)
    if how == "ring":
        Chem.GetSymmSSSR(c)
        Chem.SetAromaticity(c)
    return list(Chem.CanonicalRankAtoms(c, breakTies=False, includeChirality=how != "mirror"))


def pinned_step(before: Chem.Mol, st: Step, where: str) -> Chem.Mol:
    """One of several equivalent atoms reacts. RDKit must agree they are equivalent; the lowest numbered one is marked
    (isotope 99, which the template asks for) while the template runs, and unmarked after."""
    hits = sorted({h[0] for h in before.GetSubstructMatches(Chem.MolFromSmarts(st.pin))}, key=lambda i: W.mapno(before.GetAtomWithIdx(i)))
    ranks = alike_ranks(before, st.alike)
    if not hits or len({ranks[i] for i in hits}) != 1:
        fail(f"{where}: the pin must match equivalent atoms, matched {len(hits)}")
    marked = Chem.Mol(before)
    marked.GetAtomWithIdx(hits[0]).SetIsotope(99)
    after = W.apply_step(marked, st.smarts, where)
    for a in after.GetAtoms():
        a.SetIsotope(0)
    return after


def run(state: Chem.Mol, steps: list[Step], where: str, counter: list[int] | None = None) -> tuple[list[tuple], Chem.Mol]:
    runs = []
    for k, st in enumerate(steps):
        sw = f"{where} step {k + 1}"
        if st.kind not in STEP_KINDS:
            fail(f"{sw}: unknown step kind {st.kind}")
        if st.drop:
            state = W.drop_fragments(state, st.drop, set())
            Chem.GetSymmSSSR(state)  # the rings are found again, for a template that asks for one
        for smi in st.add:
            if counter is None:
                fail(f"{sw}: a fork route cannot add a reagent")
            m, counter[0] = W.prepare(kekule_mol(smi), counter[0])
            state = W.seal(W.combine(state, m))
        before = state
        after = pinned_step(before, st, sw) if st.pin else W.apply_step(before, st.smarts, sw)
        lp0, b0 = W.graph(before)
        lp1, b1 = W.graph(after)
        if sorted(lp0) != sorted(lp1):
            fail(f"{sw}: atoms not conserved")
        if sum(a.GetFormalCharge() for a in before.GetAtoms()) != sum(a.GetFormalCharge() for a in after.GetAtoms()):
            fail(f"{sw}: charge not conserved")
        en = {W.mapno(a): W.PAULING.get(a.GetSymbol(), 2.55) for a in before.GetAtoms()} if st.en_pivot else None
        if st.mover:
            hit = {h[0] for h in before.GetSubstructMatches(Chem.MolFromSmarts(st.mover))}
            if len(hit) != 1:
                fail(f"{sw}: the mover pattern must match one group, matched {len(hit)}")
            en = {W.mapno(a): float(a.GetIdx() in hit) for a in before.GetAtoms()}
        arrows = W.derive_arrows(lp0, b0, lp1, b1, sw, st.en_pivot or bool(st.mover) or st.either_way, en)
        runs.append((st, before, after, arrows))
        state = after
    return runs, state


def end_check(state: Chem.Mol, want: list[str], where: str) -> None:
    frags = set()
    for f in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False):
        fm = Chem.RemoveHs(W.frag_mol(state, f))
        if any(a.GetAtomicNum() == 0 for a in fm.GetAtoms()):
            fm = W.concrete(fm)  # a ring written as Ph is compared as the ring
        Chem.AssignStereochemistry(fm, cleanIt=True, force=True)
        smi = Chem.MolToSmiles(fm)
        frags.add(smi)
        again = Chem.MolFromSmiles(smi)  # a drawn ring is compared as the aromatic ring it is
        if again is not None:
            frags.add(Chem.MolToSmiles(again))
    if want[0] not in frags:
        fail(f"{where}: the mechanism ends at {sorted(frags)}, the product table says {want[0]}")


def mirror_image(smiles: str) -> str:
    m = Chem.MolFromSmiles(smiles)
    for a in m.GetAtoms():
        a.InvertChirality()
    return Chem.MolToSmiles(m)


def stereo_product(entry: Entry, flat: str) -> list[str]:
    """The catalogue's stored product with its stereochemistry, and its mirror image: the two a racemic product is."""
    stored = Chem.MolToSmiles(Chem.MolFromSmiles(_CATALOGUE_ROWS[entry.catalogue]["products"][0]))
    m = Chem.MolFromSmiles(stored)
    Chem.RemoveStereochemistry(m)
    if Chem.MolToSmiles(m) != flat or stored == flat:
        fail(f"{entry.id}: catalogue row {entry.catalogue} stores no stereochemistry for {flat}")
    return [stored, mirror_image(stored)]


def heavy_id(m: Chem.Mol) -> dict[int, Chem.Atom]:
    return {W.mapno(a): a for a in m.GetAtoms()}


def shown_hydrogens(all_runs: list[tuple], quiet_ring: bool = False, whole_water: bool = False) -> set[int]:
    """Which H atoms are drawn as atoms (every other H is written into its atom's label or left implicit, as skeletal
    structures do). Drawing only the H that moves would point at the answer, so for every H an arrow moves, every H a
    student could take instead is drawn too: all H on its own atom and on every other neighbour of the atom it ends
    up bonded through (the other beta carbons of an elimination). The carbon an Sn2 turns inside out also shows its H,
    so the umbrella flip can be seen. The symmetry classes then grade equivalent H as the same answer."""
    out: set[int] = set()

    def hs(atom: Chem.Atom) -> set[int]:
        return {W.mapno(n) for n in atom.GetNeighbors() if n.GetAtomicNum() == 1}

    for st, before, after, arrows in all_runs:
        atoms = heavy_id(before)
        hit = W.arrow_atoms(arrows)
        heavy_hit = {i for i in hit if atoms[i].GetAtomicNum() > 1}
        for i in hit:
            a = atoms[i]
            if a.GetAtomicNum() != 1:
                continue
            out.add(i)
            if a.GetDegree() == 0:
                continue  # a hydride: the H is the whole ion
            x = a.GetNeighbors()[0]
            out |= hs(x)
            if quiet_ring and x.IsInRingSize(6):
                continue
            if whole_water:  # an acid gives its H to an O-H: that oxygen's own H is drawn too, so OH2+ reads as one group
                for ar in arrows:
                    ends = [int(e[1:]) for e in ar["sink"].get("between", [])]
                    out |= {h for e in ends if i in ends and e != i for h in hs(atoms[e])}
            for y in x.GetNeighbors():
                if W.mapno(y) in heavy_hit:
                    for z in y.GetNeighbors():
                        if z.GetAtomicNum() > 1:
                            out |= hs(z)
        _lp0, b0 = W.graph(before)
        _lp1, b1 = W.graph(after)
        # 22 Dec: a base taking an H from carbon. With only that carbon's H drawn, "which H?" had one place to look
        # (the critic's crossed Claisen). So every other molecule in the flask also shows the H on any carbon a
        # student could fairly pick instead: one next to a C=O, or one bonded to an oxygen. The base keeps its own.
        for ar in arrows:
            s, t = ar["source"], ar["sink"]
            if "lonePair" not in s or "between" not in t:
                continue
            base = int(s["lonePair"][1:])
            taken = next((int(x[1:]) for x in t["between"] if int(x[1:]) != base), None)
            if taken is None or atoms[taken].GetAtomicNum() != 1 or atoms[taken].GetNeighbors()[0].GetSymbol() != "C":
                continue
            base_frag = next(set(f) for f in Chem.GetMolFrags(before, asMols=False, sanitizeFrags=False) if atoms[base].GetIdx() in f)
            for c in before.GetAtoms():
                if c.GetIdx() in base_frag or c.GetSymbol() != "C" or c.GetDegree() != 4 or not hs(c):
                    continue
                heavy_n = [n for n in c.GetNeighbors() if n.GetAtomicNum() > 1]
                next_to_carbonyl = any(n.GetSymbol() == "C" and any(b.GetBondTypeAsDouble() == 2 and b.GetOtherAtom(n).GetSymbol() == "O" for b in n.GetBonds())
                                       for n in heavy_n)
                on_oxygen = any(n.GetSymbol() == "O" for n in heavy_n)
                if next_to_carbonyl or on_oxygen:
                    out |= hs(c)
        for i in heavy_hit:
            # Nothing turns inside out in a cyclic step, or at the carbon a metal hands over: its H stay unwritten.
            if atoms[i].GetSymbol() != "C" or st.either_way or any(n.GetSymbol() == "Mg" for n in atoms[i].GetNeighbors()):
                continue
            mine = [k for k in set(b0) | set(b1) if i in k]
            loses = any(b1.get(k, 0) < b0.get(k, 0) for k in mine)
            gains = any(b1.get(k, 0) > b0.get(k, 0) for k in mine)
            if loses and gains and all(b1.get(k, 0) <= 1 for k in mine):
                out |= hs(atoms[i])
    return out


def symmetry(m: Chem.Mol, shown: set[int], alike: str = "") -> dict[str, int]:
    ranks = alike_ranks(m, alike)
    out = {}
    for a in m.GetAtoms():
        if a.GetAtomicNum() == 1 and W.mapno(a) not in shown:
            continue
        out[f"a{W.mapno(a)}"] = ranks[a.GetIdx()]
    return out


def polar_marks(m: Chem.Mol, near: set[int], shown: set[int]) -> list[dict]:
    """Polar bonds between two uncharged atoms, with an atom no more than one bond from an atom the path's arrows touch.
    A bond to an H the drawing folds into its atom's label (OH) is left out: there is no atom to put the sign beside."""
    atoms = heavy_id(m)
    near = {i for i in near if i in atoms}  # a reagent that joins later, or a by-product that has left
    reach = set(near)
    for i in near:
        reach |= {W.mapno(n) for n in atoms[i].GetNeighbors()}
    out = []
    for b in m.GetBonds():
        a1, a2 = b.GetBeginAtom(), b.GetEndAtom()
        if a1.GetFormalCharge() or a2.GetFormalCharge():
            continue
        x, y = W.mapno(a1), W.mapno(a2)
        if any(a.GetAtomicNum() == 1 and W.mapno(a) not in shown for a in (a1, a2)):
            continue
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


def mark_stereo(m: Chem.Mol, species: list[dict], shown: set[int], pos: dict, arrowed: set[int], where: str, on_oxygen: bool = False) -> None:
    """One wedge or hash per stereocentre, so an SN2 inversion reads on the page (owner, 17 Dec 2026). RDKit picks it:
    the drawing's 2-D places plus the candidate wedge must give the centre's own CIP label, and the other kind the
    opposite one. Never on an H (stereoRule.ts): the bond goes to a heavy neighbour, one no arrow touches first, so the
    same bond carries it before and after the step. `on_oxygen` puts it on the C-O bond first, the way an epoxide and
    the trans diol it opens to are drawn: two wedges, then a wedge and a hash."""
    full = Chem.Mol(m)
    full.UpdatePropertyCache(strict=False)
    Chem.AssignStereochemistry(full, cleanIt=True, force=True)
    bonds = {b["id"]: b for sp in species for b in sp["bonds"]}
    for c in full.GetAtoms():
        if not c.HasProp("_CIPCode"):
            continue
        cid, want = W.mapno(c), c.GetProp("_CIPCode")
        flip = {"R": "S", "S": "R"}[want]
        heavy = sorted((n for n in c.GetNeighbors() if n.GetAtomicNum() > 1), key=lambda n: (on_oxygen and n.GetAtomicNum() != 8, W.mapno(n) in arrowed, W.mapno(n)))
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


# ---------------------------------------------------------------------------
# Posing (22 Dec 2026). CoordGen draws each molecule alone and sets them down left to right, which drew every Sn2 as
# a front-side attack (nucleophile-C-Br at 33 to 56 degrees), both E2s with the H and the Br on the same side, and a
# decarboxylation's six-atom ring as an open chain. The steps below only turn and move what RDKit drew: whole
# molecules, or whole branches about one atom. No atom, bond, charge or arrow is decided here.
# ---------------------------------------------------------------------------

NEAR = 2.2  # how far apart, in bond lengths, two atoms about to bond are set (the player's own approach range ends at 2.4)
CLEAR = 1.3  # the closest two atoms of different molecules may sit, in bond lengths
CLEAR_H = 0.95  # the same when one of the two is a drawn hydrogen: its letter is small and it carries no lone pairs


def bond_unit(disp: Chem.Mol, pos: dict) -> float:
    """The drawing's own bond length (the layout's coordinates are not one unit per bond): the median over its bonds."""
    lens = sorted(math.hypot(pos[W.mapno(b.GetBeginAtom())][0] - pos[W.mapno(b.GetEndAtom())][0],
                             pos[W.mapno(b.GetBeginAtom())][1] - pos[W.mapno(b.GetEndAtom())][1]) for b in disp.GetBonds())
    return lens[len(lens) // 2] if lens and lens[len(lens) // 2] > 0.05 else 1.0
SN2_FAN = [105.0, 265.0, 225.0]  # where a carbon's other groups sit, in degrees round from its leaving group at 0


def _ang(p, q) -> float:
    return math.atan2(q[1] - p[1], q[0] - p[0])


def _turn_about(pos: dict, ids, centre, th: float) -> None:
    c, sn = math.cos(th), math.sin(th)
    cx, cy = centre
    for i in ids:
        x, y = pos[i][0] - cx, pos[i][1] - cy
        pos[i] = (cx + c * x - sn * y, cy + sn * x + c * y)


def _branch(disp: Chem.Mol, root: int, start: int) -> set[int] | None:
    """Map numbers of everything hanging off `start`, walking away from `root`. None when the walk comes back to
    `root` (a ring), because a ring cannot be turned about one of its atoms."""
    idx = {W.mapno(a): a for a in disp.GetAtoms()}
    seen, todo = {root, start}, [start]
    while todo:
        k = todo.pop()
        for n in idx[k].GetNeighbors():
            j = W.mapno(n)
            if j == root and k != start:
                return None
            if j not in seen:
                seen.add(j)
                todo.append(j)
    seen.discard(root)
    return seen


def _frags(disp: Chem.Mol) -> list[set[int]]:
    return [{W.mapno(disp.GetAtomWithIdx(i)) for i in f} for f in Chem.GetMolFrags(disp, asMols=False, sanitizeFrags=False)]


def _open_side(disp: Chem.Mol, pos: dict, i: int) -> float | None:
    """The middle of the widest gap between an atom's bonds: the side it is open on. None for an atom with no bond."""
    a = next(x for x in disp.GetAtoms() if W.mapno(x) == i)
    angs = sorted(_ang(pos[i], pos[W.mapno(n)]) % math.tau for n in a.GetNeighbors())
    if not angs:
        return None
    best, mid = -1.0, 0.0
    for k, lo in enumerate(angs):
        hi = angs[k + 1] if k + 1 < len(angs) else angs[0] + math.tau
        if hi - lo > best:
            best, mid = hi - lo, (lo + hi) / 2
    return mid


CROWDED = 50.0  # two heavy groups on one atom drawn closer than this many degrees apart are spread


def spread_crowded(disp: Chem.Mol, pos: dict) -> dict:
    """CoordGen can draw two groups on a carbon with four bonds about 40 degrees apart (the O- and the OEt of a
    tetrahedral intermediate sat on top of each other's lone pairs). The smaller of two such groups is turned, whole,
    into the middle of the widest gap round that atom. Rings and hydrogens are left alone."""
    out = dict(pos)
    Chem.GetSymmSSSR(disp)
    for atom in disp.GetAtoms():
        c = W.mapno(atom)
        heavy = [W.mapno(n) for n in atom.GetNeighbors() if n.GetAtomicNum() != 1]
        if atom.GetDegree() < 3 or len(heavy) < 2:
            continue
        for _ in range(3):
            ang = {n: _ang(out[c], out[n]) for n in heavy}
            pairs = sorted((abs(math.atan2(math.sin(ang[a] - ang[b]), math.cos(ang[a] - ang[b]))), a, b)
                           for k, a in enumerate(heavy) for b in heavy[k + 1:])
            if not pairs or math.degrees(pairs[0][0]) >= CROWDED:
                break
            _sep, a, b = pairs[0]
            branches = {n: _branch(disp, c, n) for n in (a, b)}
            movable = [n for n in (a, b) if branches[n] is not None]
            if not movable:
                break
            n = min(movable, key=lambda x: len(branches[x]))
            others = sorted(_ang(out[c], out[W.mapno(x)]) % math.tau for x in atom.GetNeighbors() if W.mapno(x) != n)
            best, mid = -1.0, 0.0
            for k, lo in enumerate(others):
                hi = others[k + 1] if k + 1 < len(others) else others[0] + math.tau
                if hi - lo > best:
                    best, mid = hi - lo, (lo + hi) / 2
            if best / 2 <= pairs[0][0]:
                break
            _turn_about(out, branches[n], out[c], mid - ang[n])
    return out


METAL_BOND = 1.35  # a metal-halogen bond is longer than a C-C bond, and is drawn so


def square_metal(disp: Chem.Mol, pos: dict) -> dict:
    """Aluminum or iron with four halogens, drawn as an even cross. CoordGen bunches three of them about 50 degrees
    apart, and the lone pairs of neighbouring halogens then sit on top of each other. The bonds are drawn METAL_BOND
    long, so the drawing screen's bigger lone pairs clear each other too. The biggest branch keeps its direction."""
    out = dict(pos)
    unit = bond_unit(disp, out)
    for atom in disp.GetAtoms():
        if atom.GetSymbol() not in ("Al", "Fe") or atom.GetDegree() != 4:
            continue
        c = W.mapno(atom)
        branches = {W.mapno(n): _branch(disp, c, W.mapno(n)) for n in atom.GetNeighbors()}
        lead = max(branches, key=lambda n: (len(branches[n]), -n))
        base = _ang(out[c], out[lead])
        rest = sorted((n for n in branches if n != lead), key=lambda n: (_ang(out[c], out[n]) - base) % math.tau)
        for k, n in enumerate(rest):
            _turn_about(out, branches[n], out[c], base + (k + 1) * math.pi / 2 - _ang(out[c], out[n]))
        for n in branches:
            r = math.hypot(out[n][0] - out[c][0], out[n][1] - out[c][1])
            dx, dy = ((out[n][k] - out[c][k]) / r * (METAL_BOND * unit - r) for k in (0, 1))
            for i in branches[n]:
                out[i] = (out[i][0] + dx, out[i][1] + dy)
    return out


def _to_segment(p, a, b) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1.0)))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def _inside(p, poly) -> bool:
    hit = False
    j = len(poly) - 1
    for i in range(len(poly)):
        a, b = poly[i], poly[j]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            hit = not hit
        j = i
    return hit


LOOSE_SHORT = 0.75  # a bond drawn shorter than this many bond lengths is redrawn
LOOSE_NEAR = 0.5  # a lettered atom nearer than this to a bond it is not on is moved
LOOSE_NEAR_H = 0.75  # or nearer than this to another atom's drawn hydrogen


def place_loose_ends(disp: Chem.Mol, pos: dict) -> dict:
    """A group on the end of a chain (an O, an O-, a methyl) set back where the layout squeezed it. The Robinson's
    aldol left its alkoxide 0.5 bonds from its carbon, inside the new ring, the minus on a ring bond (24 Dec critic).
    Such a group, with whatever hangs off it, is turned into the widest gap round its carbon and set one bond out.
    Rings are never moved."""
    out = dict(pos)
    unit = bond_unit(disp, out)
    Chem.FastFindRings(disp)
    rings = [[W.mapno(disp.GetAtomWithIdx(k)) for k in r] for r in disp.GetRingInfo().AtomRings()]
    heavy_bonds = [(W.mapno(b.GetBeginAtom()), W.mapno(b.GetEndAtom())) for b in disp.GetBonds()
                   if b.GetBeginAtom().GetAtomicNum() != 1 and b.GetEndAtom().GetAtomicNum() != 1]
    for atom in disp.GetAtoms():
        if atom.GetAtomicNum() == 1:
            continue
        i = W.mapno(atom)
        heavy_nb = [n for n in atom.GetNeighbors() if n.GetAtomicNum() != 1]
        if len(heavy_nb) != 1:
            continue
        parent = W.mapno(heavy_nb[0])
        length = math.hypot(out[i][0] - out[parent][0], out[i][1] - out[parent][1]) / unit
        near = min((_to_segment(out[i], out[a], out[b]) / unit for a, b in heavy_bonds if i not in (a, b)), default=9.0)
        own = {W.mapno(n) for n in atom.GetNeighbors()}
        # A drawn hydrogen of another atom pressed against the letter reads as part of it ("H O⁻ H" read as water).
        near_h = min((math.hypot(out[i][0] - out[W.mapno(x)][0], out[i][1] - out[W.mapno(x)][1]) / unit
                      for x in disp.GetAtoms() if x.GetAtomicNum() == 1 and W.mapno(x) not in own), default=9.0)
        if length >= LOOSE_SHORT and near >= LOOSE_NEAR and near_h >= LOOSE_NEAR_H:
            continue
        branch = _branch(disp, parent, i)
        if branch is None:
            continue
        p_atom = heavy_nb[0]
        others = sorted(_ang(out[parent], out[W.mapno(x)]) % math.tau for x in p_atom.GetNeighbors()
                        if W.mapno(x) != i and x.GetAtomicNum() != 1)
        if not others:
            continue
        # Every direction at least 60 degrees from the carbon's other bonds, scored by how far the group would sit
        # from every other atom and bond; the widest gap's middle breaks ties.
        far_bonds = [(a, b) for a, b in heavy_bonds if a not in branch and b not in branch]
        far_atoms = [W.mapno(x) for x in disp.GetAtoms() if W.mapno(x) not in branch and W.mapno(x) != parent]

        def gap(th: float) -> float:
            return min(abs(math.atan2(math.sin(th - o), math.cos(th - o))) for o in others)

        def room(th: float) -> float:
            q = (out[parent][0] + unit * math.cos(th), out[parent][1] + unit * math.sin(th))
            if any(_inside(q, [out[j] for j in ring]) for ring in rings):
                return -9.0  # never inside a ring: it reads as a ring atom
            d_b = min((_to_segment(q, out[a], out[b]) for a, b in far_bonds if parent not in (a, b)), default=9.0)
            d_a = min((math.hypot(q[0] - out[j][0], q[1] - out[j][1]) for j in far_atoms), default=9.0)
            return min(d_b, d_a) / unit + 0.05 * gap(th)

        tries = [k * math.tau / 72 for k in range(72)]
        tries = [th for th in tries if gap(th) >= math.radians(60)] or tries
        mid = max(tries, key=room)
        _turn_about(out, branch, out[parent], mid - _ang(out[parent], out[i]))
        tx = out[parent][0] + unit * math.cos(mid) - out[i][0]
        ty = out[parent][1] + unit * math.sin(mid) - out[i][1]
        for j in branch:
            out[j] = (out[j][0] + tx, out[j][1] + ty)
        _ease_hydrogens(disp, out, i, own | branch, unit)
    return out


def _ease_hydrogens(disp: Chem.Mol, out: dict, i: int, skip: set[int], unit: float) -> None:
    """A drawn hydrogen of another atom left against the letter at `i` is turned about its own atom, the least that
    clears it, never nearer than 45 degrees to that atom's other bonds. The fusion carbon of the Robinson's new ring has
    room for its O⁻ only between two ring hydrogens."""
    for h in disp.GetAtoms():
        j = W.mapno(h)
        if h.GetAtomicNum() != 1 or j in skip or h.GetDegree() != 1:
            continue
        if math.hypot(out[j][0] - out[i][0], out[j][1] - out[i][1]) / unit >= LOOSE_NEAR_H:
            continue
        c_atom = h.GetNeighbors()[0]
        c = W.mapno(c_atom)
        others = [_ang(out[c], out[W.mapno(x)]) for x in c_atom.GetNeighbors() if W.mapno(x) != j]
        base = _ang(out[c], out[j])
        r = math.hypot(out[j][0] - out[c][0], out[j][1] - out[c][1])
        best = None
        for k in range(1, 13):
            for sign in (1, -1):
                th = base + sign * math.radians(5 * k)
                if others and min(abs(math.atan2(math.sin(th - o), math.cos(th - o))) for o in others) < math.radians(45):
                    continue
                q = (out[c][0] + r * math.cos(th), out[c][1] + r * math.sin(th))
                d = math.hypot(q[0] - out[i][0], q[1] - out[i][1]) / unit
                if best is None or d > best[0] + 1e-9:
                    best = (d, q)
                if d >= LOOSE_NEAR_H:
                    break
            if best is not None and best[0] >= LOOSE_NEAR_H:
                break
        if best is not None:
            out[j] = best[1]


def fan_sn2(disp: Chem.Mol, pos: dict, c: int, lg: int) -> None:
    """The carbon an Sn2 turns inside out, drawn the way a textbook draws it: the leaving group on one side and the
    other three groups leaning away from it, which leaves the back side open for the nucleophile."""
    atom = next(x for x in disp.GetAtoms() if W.mapno(x) == c)
    others = sorted((n for n in atom.GetNeighbors() if W.mapno(n) != lg), key=lambda n: (n.GetAtomicNum() == 1, W.mapno(n)))
    if not 1 <= len(others) <= 3:
        return
    branches = [_branch(disp, c, W.mapno(n)) for n in others]
    if any(b is None or lg in b for b in branches):
        return
    base = _ang(pos[c], pos[lg])
    best = None
    for sign in (1, -1):
        turns = []
        for n, slot in zip(others, SN2_FAN):
            want = base + sign * math.radians(slot)
            d = want - _ang(pos[c], pos[W.mapno(n)])
            turns.append(math.atan2(math.sin(d), math.cos(d)))
        cost = sum(abs(t) for t in turns)
        if best is None or cost < best[0]:
            best = (cost, turns)
    for b, t in zip(branches, best[1]):
        _turn_about(pos, b, pos[c], t)


def anti_e2(disp: Chem.Mol, pos: dict, h: int, cb: int, ca: int, lg: int) -> None:
    """E2 drawn anti: the H the base takes and the leaving group on opposite sides of the C-C bond between them. The H
    trades places with whichever other group on its carbon already points that way."""
    def side(q, o):
        ax, ay = pos[ca][0] - pos[cb][0], pos[ca][1] - pos[cb][1]
        return ax * (pos[q][1] - pos[o][1]) - ay * (pos[q][0] - pos[o][0])

    if side(h, cb) * side(lg, ca) < 0:
        return
    atom = next(x for x in disp.GetAtoms() if W.mapno(x) == cb)
    swaps = [W.mapno(n) for n in atom.GetNeighbors() if W.mapno(n) not in (h, ca) and side(W.mapno(n), cb) * side(lg, ca) < 0]
    if not swaps:
        return
    # the group lying most nearly opposite the leaving group
    other = max(swaps, key=lambda j: abs(side(j, cb)))
    bh, bo = _branch(disp, cb, h), _branch(disp, cb, other)
    if bh is None or bo is None:
        return
    ah, ao = _ang(pos[cb], pos[h]), _ang(pos[cb], pos[other])
    _turn_about(pos, bh, pos[cb], ao - ah)
    _turn_about(pos, bo, pos[cb], ah - ao)


def fold_for(after: Chem.Mol, shown: set[int], nxt_before: Chem.Mol, nxt_after: Chem.Mol) -> dict | None:
    """A layout of `after` with one molecule already folded for the ring the NEXT step closes or passes electrons
    round (a Dieckmann, the Robinson's aldol, a decarboxylation's six atoms): RDKit lays the molecule out with the
    coming bond in place, and the bond is then taken away again. None when the next step closes nothing."""
    _l0, b0 = W.graph(nxt_before)
    _l1, b1 = W.graph(nxt_after)
    disp = W.display_mol(after, shown)
    have = {W.mapno(a) for a in disp.GetAtoms()}
    frag_of = {i: k for k, f in enumerate(_frags(disp)) for i in f}
    new = [(i, j) for (i, j) in b1 if (i, j) not in b0 and i in have and j in have and frag_of[i] == frag_of[j]]
    if len(new) != 1:
        return None
    i, j = new[0]
    idx = {W.mapno(a): a.GetIdx() for a in disp.GetAtoms()}
    rw = Chem.RWMol(disp)
    if rw.GetBondBetweenAtoms(idx[i], idx[j]) is not None:
        return None
    rw.AddBond(idx[i], idx[j], Chem.BondType.SINGLE)
    shaped = rw.GetMol()
    shaped.UpdatePropertyCache(strict=False)
    return W.free_layout(shaped)


def glide(m: Chem.Mol, prev: dict, fresh: dict | None = None) -> dict:
    """W.glide_layout, with the fresh shapes handed in when a molecule is to be folded (fold_for)."""
    if fresh is None:
        return W.glide_layout(m, prev)
    out: dict = {}
    right = max((p[0] for p in prev.values()), default=0.0) + 1.6
    for frag in Chem.GetMolFrags(m, asMols=False, sanitizeFrags=False):
        ids = [W.mapno(m.GetAtomWithIdx(i)) for i in frag]
        shared = [i for i in ids if i in prev]
        if len(shared) >= 2:
            f = W.kabsch([fresh[i] for i in shared], [prev[i] for i in shared])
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
    return W.separate(m, out)


def pose_partners(before: Chem.Mol, after: Chem.Mol, arrows: list[dict], shown: set[int], pos: dict, kind: str,
                  keep: set[int], reshape: set[int]) -> dict:
    """Two molecules about to bond, set down facing each other: the atom that takes the new bond has its partner on
    its open side, and on the side straight across from a group that leaves in the same step (the back side of an
    Sn2, the far end of a C-H a base is taking). `keep` holds atoms that must stay where they are (the step that just
    played worked on them); `reshape` holds atoms of molecules drawn fresh for this step, whose branches may be
    turned (the Sn2 fan, the E2 anti arrangement). Returns the new places; `pos` itself is not changed."""
    out = dict(pos)
    disp = W.display_mol(before, shown)
    have = {W.mapno(a) for a in disp.GetAtoms()}
    frags = _frags(disp)
    frag_of = {i: k for k, f in enumerate(frags) for i in f}
    _l0, b0 = W.graph(before)
    _l1, b1 = W.graph(after)
    lost = [(i, j) for (i, j) in b0 if b0[(i, j)] == 1 and (i, j) not in b1 and i in have and j in have]
    new = [(i, j) for (i, j) in b1 if (i, j) not in b0 and i in have and j in have]

    if kind == "concerted_elimination":
        # H-Cb-Ca-LG: the H is the one the base's new bond goes to.
        for i, j in new:
            h = i if next(a for a in disp.GetAtoms() if W.mapno(a) == i).GetAtomicNum() == 1 else j
            cb = next((y if x == h else x for (x, y) in lost if h in (x, y)), None)
            pi = next(((x, y) for (x, y) in b1 if b1[(x, y)] == 2 and b0.get((x, y)) == 1 and cb in (x, y)), None)
            if cb is None or pi is None:
                continue
            ca = pi[0] if pi[1] == cb else pi[1]
            lg = next((y if x == ca else x for (x, y) in lost if ca in (x, y) and h not in (x, y)), None)
            if lg is not None and {h, cb, ca, lg} <= reshape:
                anti_e2(disp, out, h, cb, ca, lg)

    inter = [(i, j) for (i, j) in new if frag_of[i] != frag_of[j]]
    if len(inter) != 1:
        return out
    i, j = inter[0]
    # The donor is the end of the new bond that the arrow's electrons come from.
    donor = None
    for ar in arrows:
        t = ar["sink"]
        if "between" not in t or {int(t["between"][0][1:]), int(t["between"][1][1:])} != {i, j}:
            continue
        src = ar["source"]
        ends = {int(src["lonePair"][1:])} if "lonePair" in src else {int(x) for x in src["bond"][1:].split("-")}
        donor = i if i in ends else j if j in ends else None
    if donor is None:
        return out
    taker = j if donor == i else i
    leaving = next((y if x == taker else x for (x, y) in lost if taker in (x, y)), None)
    if kind == "concerted_substitution" and leaving is not None and taker in reshape:
        fan_sn2(disp, out, taker, leaving)

    fd, ft = frags[frag_of[donor]], frags[frag_of[taker]]

    def stay(f: set[int]) -> int:
        return (1000 if f & keep else 0) + len(f)

    if fd & keep and ft & keep:
        return out
    mover, m_atom, f_atom = (fd, donor, taker) if stay(fd) <= stay(ft) else (ft, taker, donor)

    def facing(atom: int) -> float | None:
        """The way this atom looks out toward its partner."""
        if atom == taker and leaving is not None:
            return _ang(out[leaving], out[taker])
        return _open_side(disp, out, atom)

    look_f = facing(f_atom)
    if look_f is None:
        look_f = _ang(out[f_atom], out[m_atom])
    look_m = facing(m_atom)
    fixed_frag = ft if mover is fd else fd
    # Molecules that take no part in this step. They are in the way only if they may not move: when the two partners
    # cannot be set down clear of them, the partners are set down anyway and the free bystanders step aside.
    bystanders = [f for f in frags if f is not mover and f is not fixed_frag]
    exact = kind == "concerted_substitution" and leaving is not None
    unit = bond_unit(disp, out)
    hydrogens = {W.mapno(a) for a in disp.GetAtoms() if a.GetAtomicNum() == 1}
    best = None
    for aside in (False, True):
        if best is not None:
            break
        rest = [k for k in have if k not in mover and (not aside or k in fixed_frag or any(k in f and f & keep for f in bystanders))]
        best = _best_pose(out, mover, m_atom, f_atom, look_f, look_m, rest, exact, unit, hydrogens)
        if best is not None and aside:
            out.update(best)
            _step_aside(out, [f for f in bystanders if not f & keep], mover | fixed_frag | {k for f in bystanders if f & keep for k in f}, unit)
            return out
    if best is not None:
        out.update(best)
    return out


def _step_aside(pos: dict, movable: list[set[int]], placed: set[int], unit: float) -> None:
    """Each free bystander slides straight away from the posed pair until it is clear of everything set down so far."""
    placed = set(placed)
    cx = sum(pos[k][0] for k in placed) / len(placed)
    cy = sum(pos[k][1] for k in placed) / len(placed)
    for f in sorted(movable, key=lambda f: (-len(f), min(f))):
        fx = sum(pos[k][0] for k in f) / len(f)
        fy = sum(pos[k][1] for k in f) / len(f)
        dx, dy = fx - cx, fy - cy
        n = math.hypot(dx, dy)
        dx, dy = (dx / n, dy / n) if n > 1e-6 else (1.0, 0.0)
        for _ in range(200):
            if min(math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]) for a in f for b in placed) >= 1.7 * unit:
                break
            for k in f:
                pos[k] = (pos[k][0] + dx * 0.15 * unit, pos[k][1] + dy * 0.15 * unit)
        placed |= f


def _best_pose(out: dict, mover: set[int], m_atom: int, f_atom: int, look_f: float, look_m: float | None, rest: list[int], exact: bool,
               unit: float, hydrogens: set[int]) -> dict | None:
    best = None
    # An Sn2 keeps to the back side (within 20 degrees, so the drawn angle stays near 180); anything else may come in
    # from further round. The mover may also turn a little about its own atom to get its groups out of the way.
    devs = [0.0, 15.0, -15.0, 30.0, -30.0, 45.0, -45.0, 60.0, -60.0, 75.0, -75.0, 90.0, -90.0]
    # The twist is what takes an Sn2 off the straight line through its leaving group, so there it stays under 25 degrees.
    twists = (0.0, 12.0, -12.0, 24.0, -24.0) if exact else (0.0, 30.0, -30.0, 60.0, -60.0)
    for dev, dist, mirror, twist in ((a, b, c, d) for a in devs
                                     for b in (NEAR * unit, (NEAR + 0.2) * unit, (NEAR + 0.5) * unit, (NEAR + 0.9) * unit, (NEAR + 1.4) * unit, (NEAR + 2.0) * unit)
                                     for c in (False, True) for d in twists):
        for _once in (0,):
            for _once2 in (0,):
                th = look_f + math.radians(dev)
                spot = (out[f_atom][0] + math.cos(th) * dist, out[f_atom][1] + math.sin(th) * dist)
                trial = {}
                mx, my = out[m_atom]
                # The mover looks back along the line: its open side turns to face the fixed atom.
                lm = look_m
                for k in mover:
                    x, y = out[k][0] - mx, out[k][1] - my
                    if mirror:
                        y = -y
                    trial[k] = (x, y)
                if lm is not None and mirror:
                    lm = -lm
                rot = (0.0 if lm is None else (th + math.pi) - lm) + math.radians(twist)
                c, sn = math.cos(rot), math.sin(rot)
                for k in mover:
                    x, y = trial[k]
                    trial[k] = (spot[0] + c * x - sn * y, spot[1] + sn * x + c * y)
                # How far inside its allowed clearance the closest pair sits (negative: something is too close).
                gap = min((math.hypot(trial[a][0] - out[b][0], trial[a][1] - out[b][1]) - (CLEAR_H if a in hydrogens or b in hydrogens else CLEAR) * unit
                           for a in mover for b in rest if not (a == m_atom and b == f_atom)), default=9.0)
                if gap < 0:
                    continue
                moved = sum(math.hypot(trial[k][0] - out[k][0], trial[k][1] - out[k][1]) for k in mover) / len(mover)
                cost = abs(dev) / 15 + (dist / unit - NEAR) * 4 + moved / unit * 0.05 + (0.2 if mirror else 0) + abs(twist) / (6 if exact else 30)
                if best is None or cost < best[0]:
                    best = (cost, trial)
    return None if best is None else best[1]


def lay_out(runs: list[tuple], shown: set[int], pos: dict, near: set[int], where: str, on_oxygen: bool = False,
            back_side: bool = False) -> tuple[list[dict], dict]:
    """The wheel's layout (CoordGen for the first state, then each fragment glides onto where it was), with the
    molecules posed for what they are about to do (pose_partners, fold_for)."""
    out = []
    for k, (st, before, after, arrows) in enumerate(runs):
        disp0 = W.display_mol(before, shown)
        # A by-product that has left takes its place with it, so a reagent that joins now is set down beside what is
        # still in the flask, not beyond an empty spot (the acid sat a screen away from the ester it protonates).
        here = {W.mapno(a) for a in before.GetAtoms()}
        pos = {i: p for i, p in pos.items() if i in here}
        first = not pos
        fresh_atoms = {W.mapno(a) for a in disp0.GetAtoms() if W.mapno(a) not in pos}
        # A cyclic step is drawn as the ring its atoms sit in, before and after (a diene bent round to its partner).
        ring = mech_gaps.ring_layout(W, before, after, shown) if st.kind == "pericyclic_step" and first else None
        pos0 = (ring or W.free_layout(disp0)) if first else W.glide_layout(disp0, pos)
        if first:
            pos0 = W.pre_associate(before, after, pos0, shown)
        else:
            pos0 = {i: pos.get(i, p) for i, p in pos0.items()}
        if fresh_atoms:
            # Molecules drawn for the first time at this step are set down ready for it. Everything already on the
            # page stays where the last step left it.
            keep = set() if first else {i for i in pos0 if i not in fresh_atoms}
            pos0 = pose_partners(before, after, arrows, shown, pos0, st.kind, keep, fresh_atoms)
        hit = W.arrow_atoms(arrows)
        fold = None
        if k + 1 < len(runs) and not runs[k + 1][0].add and runs[k + 1][0].kind != "alkyl_shift":
            fold = fold_for(after, shown, runs[k + 1][1], runs[k + 1][2])
        disp1 = W.display_mol(after, shown)
        shape = ring if st.either_way else mech_gaps.trans_layout(W, disp1) if st.tidy else fold
        pos1 = square_metal(disp1, place_loose_ends(disp1, spread_crowded(disp1, glide(disp1, pos0, shape))))
        if st.tidy:
            pos1 = mech_gaps.part_hydroxyls(W, disp1, pos1)
        if k + 1 < len(runs):
            nst, nbefore, nafter, narrows = runs[k + 1]
            # The next step's partner comes over while this step plays, so its attack arrow is short. Only a molecule
            # this step did not touch moves. A reagent that only joins at the next step is posed when it arrives.
            # An Sn2 next (`back_side`) also moves what this step touched: the bromide HBr just let go of has to travel
            # round to the back of the carbon it attacks, or the caption's "from the back" is drawn from the front.
            free = back_side and nst.kind == "concerted_substitution"
            pos1 = pose_partners(nbefore_known(nbefore, pos1), nafter, narrows, shown, pos1, nst.kind,
                                 set() if free else set(hit), set(pos1) if free else set())
        from_species = W.gen_species(before, shown, pos0, hit)
        to_species = W.gen_species(after, shown, pos1, hit)
        mark_stereo(before, from_species, shown, pos0, hit, f"{where} step {k + 1} start", on_oxygen)
        mark_stereo(after, to_species, shown, pos1, hit, f"{where} step {k + 1} end", on_oxygen)
        out.append({
            "kind": st.kind,
            "caption": text(st.caption, f"{where} step {k + 1} caption"),
            "from": {"species": from_species},
            "to": {"species": to_species},
            "arrows": arrows,
            "symmetry": mech_eas_sub.one_class(symmetry(before, shown, st.alike), before, st.partners),
            **({"mistakes": mistakes_for(before, st, f"{where} step {k + 1}")} if st.mistakes else {}),
            "polar": polar_marks(before, near, shown),
            **({"resonance": resonance_rows(after, shown, pos1, set(hit), f"{where} step {k + 1}")} if st.forms else {}),
            "_step": st,
        })
        pos = pos1
    return out, pos


def resonance_rows(state: Chem.Mol, shown: set[int], pos: dict, hit: set[int], where: str) -> list[dict]:
    """The resonance forms of the ion a step made, the drawn one first, in the wheel's shape so its player shows them.
    The wheel's own moves make them (W.moves) and RDKit sanitizes each. Two forms that differ only in which end O of a
    nitro group holds its minus are written once: that swap says nothing about the ring."""
    frag = next(f for f in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False)
                if any(W.mapno(state.GetAtomWithIdx(i)) in hit for i in f) and any(state.GetAtomWithIdx(i).GetSymbol() == "C" for i in f)
                and sum(state.GetAtomWithIdx(i).GetFormalCharge() for i in f))
    first = W.frag_mol(state, frag)
    cap = sum(1 for a in first.GetAtoms() if a.GetFormalCharge())
    ends = {W.mapno(a) for a in first.GetAtoms() if a.GetSymbol() == "O" and a.GetDegree() == 1 and a.GetNeighbors()[0].GetSymbol() == "N"}

    def key(m: Chem.Mol) -> tuple:
        return (tuple(sorted((W.mapno(b.GetBeginAtom()), W.mapno(b.GetEndAtom()), int(b.GetBondTypeAsDouble())) for b in m.GetBonds()
                             if not {W.mapno(b.GetBeginAtom()), W.mapno(b.GetEndAtom())} & ends)),
                tuple(sorted((W.mapno(a), a.GetFormalCharge()) for a in m.GetAtoms() if W.mapno(a) not in ends)),
                sum(a.GetFormalCharge() for a in m.GetAtoms() if W.mapno(a) in ends))

    # Every form, then the one nearest the drawn form (fewest bonds changed) for each place the charge can sit.
    # An anion's forms never leave a carbon short of electrons.
    anion = sum(a.GetFormalCharge() for a in first.GetAtoms()) < 0
    every, frontier = {W.form_key(first): first}, [first]
    while frontier:
        nxt = []
        for g in frontier:
            for h in W.moves(g):
                charged = [a for a in h.GetAtoms() if a.GetFormalCharge()]
                if W.form_key(h) in every or len(charged) > cap or (anion and any(a.GetSymbol() == "C" and a.GetFormalCharge() > 0 for a in charged)):
                    continue
                every[W.form_key(h)] = h
                nxt.append(h)
        frontier = nxt
    b_first = W.graph(first)[1]
    near: dict[tuple, Chem.Mol] = {}
    for m in every.values():
        far = sum(1 for k, v in W.graph(m)[1].items() if v != b_first[k])
        if key(m) not in near or far < sum(1 for k, v in W.graph(near[key(m)])[1].items() if v != b_first[k]):
            near[key(m)] = m
    mols = [first] + [m for k, m in near.items() if k != key(first)]
    if len(mols) < 2:
        fail(f"{where}: no resonance forms found")
    scores = [W.score(m) for m in mols]
    # A carbocation off a ring: when the rules tie, the form with its plus on the more substituted carbon counts more.
    plus = [[a for a in m.GetAtoms() if a.GetSymbol() == "C" and a.GetFormalCharge() > 0] for m in mols]
    chain = len(set(scores)) == 1 and all(len(p) == 1 and not p[0].IsInRing() for p in plus)
    if chain:
        scores = [(*s, -sum(1 for n in p[0].GetNeighbors() if n.GetSymbol() == "C")) for s, p in zip(scores, plus)]
    best = min(scores)
    tie = scores.count(best) > 1
    ranked = sorted(zip(scores, range(len(mols))))
    lp0, b0 = W.graph(first)
    rows = []
    for n, m in enumerate(mols):
        if tie:
            if any(s != best for s in scores):
                fail(f"{where}: a tie for best among unequal forms needs its own words")
            sign = "plus" if sum(a.GetFormalCharge() for a in m.GetAtoms()) > 0 else "minus"
            why = f"The {sign} sits on this ring carbon here. {'Three' if len(mols) == 3 else len(mols)} ring carbons share it."
        elif chain:
            why = ("The plus sits on the more substituted carbon here, so this form counts more." if scores[n] == best
                   else "The plus sits on a less substituted carbon here, so this form counts less.")
        elif scores[n] == best:
            other = mols[ranked[1][1]]
            why = W.why_major(best, scores[ranked[1][1]], m, other)
        else:
            why = W.why_minor(scores[n], best, m)
        lp1, b1 = W.graph(m)
        rows.append({"species": W.species_rows(m, shown, pos), "arrows": [] if n == 0 else W.derive_arrows(lp0, b0, lp1, b1, f"{where} resonance", True),
                     "contributes": "major" if scores[n] == best else "minor", "why": text(why, f"{where} resonance")})
    return rows


def start_forms(entry: Entry, before: Chem.Mol, shown: set[int], first_step: dict) -> dict:
    """The starting carbonyl's two resonance forms, on the atoms step 1 is drawn on: C=O first, then C⁺ with O⁻. The
    second is made by moving the pi pair onto O, and the wheel's own rules say which form counts more."""
    where = f"{entry.id} start forms"
    pos = {int(a["id"][1:]): (a["x"], a["y"]) for sp in first_step["from"]["species"] for a in sp["atoms"]}
    split = W.apply_step(before, "([C+0:1]=[O+0:2])>>([C+:1]-[O-:2])", where)

    def carbonyl(state: Chem.Mol) -> Chem.Mol:
        frags = [f for f in Chem.GetMolFrags(state, asMols=False, sanitizeFrags=False) if any(state.GetAtomWithIdx(i).GetSymbol() == "C" for i in f)]
        if len(frags) != 1:
            fail(f"{where}: one molecule with carbon expected, got {len(frags)}")
        return W.frag_mol(state, frags[0])

    first, second = carbonyl(before), carbonyl(split)
    best, less = W.score(first), W.score(second)
    if not best < less:
        fail(f"{where}: the C=O form should count more")
    arrows = W.derive_arrows(*W.graph(first), *W.graph(second), where, False)
    return {
        "startForms": [
            {"species": W.species_rows(first, shown, pos), "arrows": [], "contributes": "major", "why": text(W.why_major(best, less, first, second), where)},
            {"species": W.species_rows(second, shown, pos), "arrows": arrows, "contributes": "minor", "why": text(W.why_minor(less, best, second), where)},
        ],
        "startCaption": text(entry.start_caption, where),
    }


def mistakes_for(before: Chem.Mol, st: Step, where: str) -> list[dict]:
    """Each known wrong move on this step, as the bond it would make (atom ids) and the sheet's words."""
    out = []
    _lp0, b0 = W.graph(before)
    for n, mk in enumerate(st.mistakes):
        wrong = W.apply_step(before, mk.smarts, f"{where} mistake {n + 1}")
        _lp1, b1 = W.graph(wrong)
        new = [pair for pair in b1 if pair not in b0]
        if len(new) != 1:
            fail(f"{where} mistake {n + 1}: the wrong change must make exactly one new bond, made {len(new)}")
        i, j = new[0]
        pairs = [(i, j)]
        if mk.every:
            ranks = {W.mapno(a): r for a, r in zip(before.GetAtoms(), alike_ranks(before, st.alike))}
            pairs = [(x, y) for x in ranks for y in ranks if ranks[x] == ranks[i] and ranks[y] == ranks[j]]
        out += [{
            "between": [f"a{x}", f"a{y}"],
            "headline": text(mk.headline, f"{where} mistake headline"),
            "what": text(mk.what, f"{where} mistake what"),
            "why": text(mk.why, f"{where} mistake why"),
            "lookAt": text(mk.look_at, f"{where} mistake look"),
            **({"place": mk.place} if mk.place else {}),
        } for x, y in pairs]
    return out


def nbefore_known(nbefore: Chem.Mol, pos1: dict) -> Chem.Mol:
    """The next step's start, less any reagent that only joins then (it has no place yet, and is posed when it arrives)."""
    rw = Chem.RWMol(nbefore)
    for a in sorted((a.GetIdx() for a in nbefore.GetAtoms() if W.mapno(a) not in pos1 and (a.GetAtomicNum() > 1 or a.GetDegree() == 0)), reverse=True):
        # take the newcomer's hydrogens with it
        for n in sorted((n.GetIdx() for n in rw.GetAtomWithIdx(a).GetNeighbors() if n.GetAtomicNum() == 1), reverse=True):
            rw.RemoveAtom(n)
            if n < a:
                a -= 1
        rw.RemoveAtom(a)
    out = rw.GetMol()
    out.UpdatePropertyCache(strict=False)
    return out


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
    start, counter = start_state(entry)
    trunk_runs, after_trunk = run(start, entry.trunk, f"{where} trunk", counter)
    product_smiles = None
    route_runs: dict[str, tuple[list, Chem.Mol]] = {}
    if entry.fork is not None:
        fav = [r for r in entry.fork.routes if r.favored]
        if len(fav) != 1:
            fail(f"{where}: a fork needs exactly one favored route")
        for r in entry.fork.routes:
            if not r.favored and r.cause not in CAUSES:
                fail(f"{where} route {r.id}: an unfavored route names a known cause")
            runs, end = run(after_trunk, r.steps, f"{where} route {r.id}")
            end_check(end, table_products(table, *r.product_ref), f"{where} route {r.id}")
            route_runs[r.id] = (runs, end)
    elif entry.product_ref is not None:
        end_check(after_trunk, table_products(table, *entry.product_ref), where)
    else:
        product_smiles = entry_product(entry, where)
        if entry.stereo:
            both = stereo_product(entry, product_smiles)
            ends = {Chem.MolToSmiles(Chem.RemoveHs(W.frag_mol(after_trunk, f))) for f in Chem.GetMolFrags(after_trunk, asMols=False, sanitizeFrags=False)}
            product_smiles = next((p for p in both if p in ends), both[0])
        end_check(after_trunk, [product_smiles], where)

    all_runs = trunk_runs + [x for runs, _ in route_runs.values() for x in runs]
    shown = shown_hydrogens(all_runs, entry.quiet_ring, whole_water=entry.unit in TEXTBOOK_UNITS)
    if entry.ring_h:
        shown |= mech_eas_sub.ring_hydrogens(all_runs)
    # Equivalent atoms look the same: if one water shows its H, every water does. Checked on the start, and on the
    # state each later reagent joins.
    for state in [start] + [before for st, before, _a, _ar in all_runs if st.add]:
        ranks = list(Chem.CanonicalRankAtoms(state, breakTies=False))
        shown_on = {ranks[n.GetIdx()] for a in state.GetAtoms() if W.mapno(a) in shown for n in a.GetNeighbors()}
        for a in state.GetAtoms():
            if a.GetAtomicNum() > 1 and ranks[a.GetIdx()] in shown_on and not (entry.quiet_ring and a.IsInRingSize(6)):
                shown |= {W.mapno(n) for n in a.GetNeighbors() if n.GetAtomicNum() == 1}
    near = set()
    for _st, _b, _a, arrows in all_runs:
        near |= W.arrow_atoms(arrows)

    trunk_rows, pos = lay_out(trunk_runs, shown, {}, near, where, entry.stereo, back_side=entry.unit in TEXTBOOK_UNITS)
    steps = finish(trunk_rows, "s", 0)
    if entry.fork is not None:
        fav = next(r for r in entry.fork.routes if r.favored)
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
                "favored": r.favored,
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
        for st in (s["from"], s["to"]):
            if not all(math.isfinite(a[k]) for sp in st["species"] for a in sp["atoms"] for k in ("x", "y")):
                fail(f"{where} {s['id']}: an atom has no place on the page")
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
        "unit": entry.unit,
        **({"productRef": {"pair": entry.product_ref[0], "family": entry.product_ref[1]}} if entry.product_ref is not None else {}),
        **({**({"catalogue": entry.catalogue} if entry.catalogue is not None else {}), "product3d": model_3d(product_smiles, where)} if product_smiles is not None else {}),
        "pathwayNodes": entry.pathway_nodes,
        "sourceRef": entry.source_ref,
        "review": entry.review,
        "steps": steps,
        **(start_forms(entry, trunk_runs[0][1], shown, steps[0]) if entry.start_caption is not None else {}),
    }
    if not re.search(r"\d", entry.source_ref):
        fail(f"{where}: source_ref must name a section")
    if entry.review == "unsure":
        fail(f"{where}: an unsure mechanism is not shipped")
    return out


def render_index() -> str:
    rows = [{"id": e.id, "pair": e.product_ref[0], "family": e.product_ref[1]} for e in ENTRIES if e.product_ref is not None]
    return (
        "// GENERATED by scripts/gen_mechanisms.py. Do not edit; rerun the script.\n"
        + "/** Which sandbox mechanism draws the arrows for a reaction-table pair and outcome family. */\n"
        + "export const MECHANISM_INDEX_U0: readonly { readonly id: string; readonly pair: string; readonly family: string }[] = "
        + json.dumps(rows, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    )


def render(unit: int, table: dict) -> str:
    body = [build(e, table) for e in ENTRIES if e.unit == unit]
    return (
        "// GENERATED by scripts/gen_mechanisms.py with RDKit " + rdBase.rdkitVersion + ". Do not edit; rerun the script.\n"
        + 'import type { SandboxMechanism } from "../mechanismTypes";\n\n'
        + f"export const MECHANISMS_U{unit}: readonly SandboxMechanism[] = "
        + json.dumps(body, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    )


def main() -> None:
    table = product_table()
    ids = [e.id for e in ENTRIES + HELD]
    if len(set(ids)) != len(ids):
        fail("duplicate entry ids")
    # A held entry (one a chemist has not checked) still has to run clean, so it is ready the day it is cleared.
    for e in HELD:
        if e.review != "unsure":
            fail(f"{e.id}: a held entry is marked unsure")
        build(Entry(**{**e.__dict__, "review": "standard"}), table)
    units = sorted({e.unit for e in ENTRIES})
    files = [(OUT_DIR / f"u{u}.generated.ts", render(u, table)) for u in units] + [(INDEX_OUT, render_index())]
    files += mech_eas_sub.why_files(sys.modules[__name__])
    if "--check" in sys.argv:
        for path, want in files:
            old = path.read_text(encoding="utf-8") if path.exists() else ""
            if old != want:
                fail(f"{path.relative_to(ROOT)} is stale; rerun python scripts/gen_mechanisms.py")
        print("gen_mechanisms: up to date", file=sys.stderr)
        return
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for path, want in files:
        path.write_text(want, encoding="utf-8")
        print(f"wrote {path.relative_to(ROOT)}: {len(want) // 1024} KB", file=sys.stderr)
    print(f"{len(ENTRIES)} entries shipped, {len(HELD)} held for a chemist", file=sys.stderr)


if __name__ == "__main__":
    main()
