"""
Unit 9, the 5 Dec 2026 build (orgo2-dec04, piece units-8-9). A DRAFT, like every
entry in scripts/u9_pools.py, which imports this file and calls build_all() from
its own build() (before the quizzes) and finish() after them. Nothing here runs
on its own.

WHAT IT ADDS, through u9_pools.py's own rules (E with charge, A at the kinetic
site, the condensation step) and RDKit's resonance enumerator:

1. u9-res-worked, the plan's worked example for u9-enolate-res (cyclopentanone's
   enolate, both contributors), every step written out, and u9-res-draw, the
   plan's drawing: the carbon-centred contributor of propanal's enolate, charge
   and all. WHY A DRAWING AND NOT A PICK (owner default Q11): a charged drawing
   stays a pick unless a test proves the grader checks charges. Standard InChI
   keeps the charge (/q) and the H positions, so the carbanion contributor, the
   O- contributor, the wrong-carbon carbanion, the enol and the neutral aldehyde
   are five different keys; the generator refuses the item if any two collide,
   and src/game/test/u9Pools.test.ts runs each named miss through the real
   grader (beats/draw/grade.ts) and pins it wrong. The O- form is a different
   key from the carbanion form, so the item asks for one named contributor,
   never "any contributor" (the grader takes one answer).
2. u9-di-draw, the plan's directed aldol drawing (pentan-2-one, LDA at -78 C,
   then benzaldehyde, then water), neutral, kinetic CH3 side, stereo ungraded.
3. Three route questions (10 Dec 2026), two ending u9-alkylation and one ending u9-cuprate, on Unit 8's
   table builder (scripts/route_table.py), modelled on Chad's Prep 21.10.
4. The plan's chosen 20-item unit exam (UNIT-9-PLAN "Unit exam sources"), one
   list per stage, written as U9_EXAM_SOURCES. Side quests stay off the base
   exam (the owner's 24 Oct rule). Swaps from the plan sit beside EXAM_SOURCES.
"""

from __future__ import annotations

import types

from rdkit import Chem

import route_table

g: types.ModuleType  # u9_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


def place(node: str, id: str, after: str | None) -> None:
    """Move entry `id` to sit just after `after` (None: the end)."""
    pool = g.POOLS[node]
    hit = [e for e in pool if e.get("id") == id]
    if len(hit) != 1:
        g.fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    at = len(pool)
    if after is not None:
        idx = [i for i, e in enumerate(pool) if e.get("id") == after]
        if len(idx) != 1:
            g.fail(f"place: {after} not in {node}")
        else:
            at = idx[0] + 1
    pool.insert(at, hit[0])


def contributors(smi: str) -> set[str]:
    """Every resonance contributor RDKit enumerates for one species, canonical SMILES."""
    out = set()
    for form in Chem.ResonanceMolSupplier(g.mol(smi), Chem.ALLOW_CHARGE_SEPARATION):
        out.add(g.canon(Chem.MolToSmiles(form)))
    return out


def carbon_form(o_form: str) -> str | None:
    """The one contributor of an O- enolate whose minus charge sits on carbon."""
    got = [s for s in contributors(o_form)
           if any(a.GetFormalCharge() < 0 and a.GetSymbol() == "C" for a in g.mol(s).GetAtoms())]
    return got[0] if len(got) == 1 else None


# ---------------------------------------------------------------------------
# 1. Enolate resonance: the worked example and the drawing
# ---------------------------------------------------------------------------

def enolate_res() -> None:
    node = "u9-enolate-res"
    cp = "O=C1CCCC1"
    made = g.enols(cp, -1)
    if len(made) != 1:
        g.fail(f"u9-res-worked: cyclopentanone should give one enolate, got {made}")
        return
    o_form = made[0]
    c_form = carbon_form(o_form)
    far = "O=C1C[CH-]CC1"
    if c_form is None or g.canon(far) in contributors(o_form):
        g.fail(f"u9-res-worked: contributors of {o_form} are {contributors(o_form)}")
        return
    g.pick(node, "u9-res-worked", "Worked example. Push the arrows in cyclopentanone's enolate. Pick its other contributor.",
           [g.o("c2", c_form, "2-oxocyclopentan-1-ide", "The O lone pair makes C=O, and the C=C pair moves onto C2. Same atoms, same H, charge now on C2.",
                text="C=O back, minus charge on C2"),
            g.o("c3", far, "3-oxocyclopentan-1-ide", "The C=C pair can only move onto the carbon it already touches. C3 is one bond too far.",
                text="C=O back, minus charge on C3"),
            g.o("ketone", cp, "cyclopentanone", "That has gained an H back. A contributor moves electrons only, never a proton.",
                text="No charge at all")],
           [c_form], "c2",
           "Worked example. Step 1: start from the enolate as made: a C=C in the ring and O⁻ on C1. "
           "Step 2: one lone pair on O moves in to make the C=O again. "
           "Step 3: C1 cannot hold five bonds, so the C=C pair moves out onto C2. C2 now carries the minus charge. "
           "Step 4: check that no atom moved and no H changed. Only electrons moved, so both drawings are the same enolate. "
           "Most of the charge sits on O, the more electronegative atom, but C2 is the end that bonds to carbon electrophiles.",
           g.prov("Rule E with charge; contributors enumerated by RDKit ResonanceMolSupplier", g.CH_ALPHA),
           g.lead(o_form, "cyclopent-1-en-1-olate", "the enolate, charge on O"), level=0, concepts=g.ENOL + g.RES,
           brief="First step: move one lone pair on O in to make C=O.")
    place(node, "u9-res-worked", "u9-res-meet")

    # u9-res-draw (L3): the plan's drawing, propanal's enolate redrawn with the charge on carbon.
    made = g.enols(g.S["propanal"], -1)
    if len(made) != 1:
        g.fail(f"u9-res-draw: propanal should give one enolate, got {made}")
        return
    o_form = made[0]
    c_form = carbon_form(o_form)
    far = "[CH2-]CC=O"
    if c_form is None or g.canon(far) in contributors(o_form):
        g.fail(f"u9-res-draw: contributors of {o_form} are {contributors(o_form)}")
        return
    g.draw(node, "u9-res-draw", "Redraw propanal's enolate with the minus charge on carbon.",
           "Same atoms and the same H. Move electrons only, and put the charge on the right carbon.",
           g.structure(o_form, "prop-1-en-1-olate", "propanal's enolate, charge on O"),
           c_form, "1-oxopropan-2-ide",
           "The O lone pair moves in to make C=O. The C=C pair then moves onto the carbon next to the C=O, which now carries the minus charge.",
           "Keep three carbons and one O. The C=O comes back, and the carbon that lost the α-H holds the charge.",
           "Both drawings are one enolate. In the O⁻ form the charge sits on oxygen. In this one it sits on the α-carbon, the end that bonds to CH₃I or a C=O.",
           g.prov("Rule E with charge; the carbon contributor read from RDKit ResonanceMolSupplier; graded on the standard InChI, "
                  "which keeps the charge and the H positions (each named miss is a different key)", g.CH_ALPHA),
           [("oform", o_form, "prop-1-en-1-olate", "That is the drawing you started from, charge on O. Move the electrons so the charge ends on carbon."),
            ("far", far, "3-oxopropan-1-ide", "The charge went one carbon too far. It can only reach the carbon the C=C touched."),
            ("enol", "CC=CO", "prop-1-en-1-ol", "That puts an H on O, which is the enol. A contributor keeps every H where it was."),
            ("neutral", g.S["propanal"], "propanal", "That carries no charge. The enolate lost a proton, so it keeps a minus charge.")],
           g.ENOL + g.RES, charged=True)


# ---------------------------------------------------------------------------
# 2. The directed aldol drawing
# ---------------------------------------------------------------------------

def directed_draw() -> None:
    node = "u9-directed"
    k = "CCCC(C)=O"
    p = g.aldol_one(k, g.S["phcho"], "kinetic")
    t = g.aldol_one(k, g.S["phcho"], "thermo")
    if p is None or t is None or g.canon(p) == g.canon(t):
        g.fail(f"u9-di-draw: kinetic {p}, thermodynamic {t}")
        return
    cond = g.condensed(p)
    if cond is None:
        g.fail(f"u9-di-draw: no condensation product for {p}")
        return
    g.draw(node, "u9-di-draw", "Draw the product: pentan-2-one, LDA at −78 °C, then benzaldehyde, then H₂O.",
           "Cold LDA picks one α-carbon. Find it, then bond it to the benzaldehyde C=O carbon.",
           g.structure(k, "pentan-2-one", "LDA, −78 °C, then PhCHO, then H₂O"),
           p, "1-hydroxy-1-phenylhexan-3-one",
           "Cold LDA removes an H from the CH₃, the side with more H. That carbon adds to the benzaldehyde C=O, and water then protonates the new O⁻.",
           "The CH₃ side carbon bonds to the old CHO carbon, which keeps its OH. Stereo is not graded here.",
           "LDA at −78 °C makes the kinetic enolate on the CH₃ side, fully, before benzaldehyde goes in. That one enolate adds once, so the product is the β-hydroxy ketone with the new bond at the old CH₃.",
           g.prov("Rule A at the kinetic site; the condensation step for the miss", g.CH_COND, g.KINETIC_CONV),
           [("thermo", t, "3-[hydroxy(phenyl)methyl]pentan-2-one", "That bond starts from the CH₂ side, the more substituted enolate. Cold LDA takes the H from the CH₃."),
            ("cond", cond, "1-phenylhex-1-en-3-one", "Water has left here. In the cold with a plain water workup the addition product keeps its OH.")],
           g.ALDOL + g.KVT)


# ---------------------------------------------------------------------------
# 3. Route questions (10 Dec 2026, critic round 1: "U9 has no route question at all")
# ---------------------------------------------------------------------------
# Owner default Q12, on the same table builder as Unit 8 (scripts/route_table.py): an ordered list of steps, each
# picked from one long vertical list of reagents, graded step by step, every route the model reaches accepted, and
# the step count always the model's shortest route. Modelled on Chad's Prep 21.10's open problems (cyclohexanone to
# 3-ethylcyclohexanone, cyclohexanol to 2-acetylcyclohexanone), easier first: two steps, three, then four.
# The model runs every reagent on every molecule a student can reach. A reagent that would do something this unit's
# routes never use names what it would do and makes nothing, so no note claims "no reaction" where one happens.

U9_REAGENTS = [
    ("mei", "CH₃I", "ring"),
    ("etbr", "CH₃CH₂Br", "ring"),
    ("accl", "CH₃COCl", "ring"),
    ("cuprate", "(CH₃CH₂)₂CuLi", "ring"),
    ("etmgbr", "CH₃CH₂MgBr", "ring"),
    ("lda", "LDA, THF, −78 °C", "change"),
    ("naoet", "NaOEt, EtOH", "change"),
    ("br2", "Br₂, CH₃CO₂H", "change"),
    ("pyr", "pyridine, heat", "change"),
    ("pcc", "PCC, CH₂Cl₂", "change"),
    ("jones", "Na₂Cr₂O₇, H₂SO₄, H₂O", "change"),
    ("h3o", "H₃O⁺", "change"),
]
U9_LABELS = {"ring": "Add carbons", "change": "Change a group"}
U9_OUT_OF_REACH = "That step works, but from here the target is out of reach in the steps left."
ROUTE_CONV9 = ("workup is its own numbered step; LDA makes the whole enolate, at the carbon with more H, and an alkoxide base "
               "is not used for alkylation; an LDA enolate takes an acyl chloride at carbon; Br2 in acid adds one Br on the "
               "more substituted alpha carbon; pyridine and heat remove HBr from an alpha-bromo ketone to give the enone; "
               "cuprates add 1,4 and Grignard reagents add 1,2")

ENOLATE9 = "[OX1-][CX3]=[CX3]"
ALKOXIDE9 = "[OX1-][CX4]"
OH9 = "[OX2H1][CX4]"
CH_OH9 = "[OX2H1][CX4;!H0]"
DIKETO9 = "[CX4;!H0]([CX3]=[OX1])[CX3]=[OX1]"
ALPHA_BR9 = "[CX4](Br)[CX3;!$(C-[!#6;!#1])]=[OX1]"


def _has(s: str, smarts: str) -> bool:
    return bool(g.hits(s, smarts))


def _anion(s: str) -> bool:
    return _has(s, ENOLATE9) or _has(s, ALKOXIDE9)


def trap(s: str, group: str | None) -> str:
    """An enolate's carbon end bonds to `group` ([*]-tagged), or takes H (None, the workup): the C=O comes back."""
    got = g.hits(s, ENOLATE9)
    if len(got) != 1:
        raise ValueError(f"{s}: {len(got)} enolate units")
    o, c, a = got[0]
    if group is None:
        rw = Chem.RWMol(g.mol(s))
        dummies: list[int] = []
    else:
        rw, heads, dummies = g.merge(s, group)
        rw.AddBond(a, heads[0], g.SINGLE)
    rw.GetAtomWithIdx(o).SetFormalCharge(0)
    rw.GetBondBetweenAtoms(c, o).SetBondType(g.DOUBLE)
    rw.GetBondBetweenAtoms(c, a).SetBondType(g.SINGLE)
    g.drop(rw, dummies)
    return g.flat(g.one(rw))


def neutral_o(s: str) -> str:
    """Workup of an alkoxide: O- takes an H."""
    rw = Chem.RWMol(g.mol(s))
    for at in rw.GetAtoms():
        if at.GetSymbol() == "O" and at.GetFormalCharge() == -1:
            at.SetFormalCharge(0)
            at.SetNoImplicit(False)
            at.SetNumExplicitHs(0)
    return g.flat(g.one(rw))


def oxidise(s: str, to_acid: bool) -> list[str]:
    """Each C-OH carbon that carries an H becomes C=O; with chromic acid a CH2OH goes on to CO2H."""
    out = set()
    for o, c in g.hits(s, CH_OH9):
        rw = Chem.RWMol(g.mol(s))
        rw.GetBondBetweenAtoms(o, c).SetBondType(g.DOUBLE)
        if to_acid and g.mol(s).GetAtomWithIdx(c).GetTotalNumHs() == 2:
            k = rw.AddAtom(Chem.Atom(8))
            rw.AddBond(c, k, g.SINGLE)
        out.add(g.flat(g.one(rw)))
    return sorted(out)


def enone_of(s: str) -> list[str]:
    """E2 on an alpha-bromo ketone: Br leaves with an H from a neighbouring sp3 carbon (not the C=O carbon)."""
    out = set()
    m = g.mol(s)
    for cbr, br, cco, _ in g.hits(s, ALPHA_BR9):
        for n in m.GetAtomWithIdx(cbr).GetNeighbors():
            if n.GetSymbol() != "C" or n.GetIdx() == cco or n.GetTotalNumHs() == 0 or n.GetHybridization() != Chem.HybridizationType.SP3:
                continue
            rw = Chem.RWMol(m)
            rw.GetBondBetweenAtoms(cbr, n.GetIdx()).SetBondType(g.DOUBLE)
            rw.RemoveAtom(br)
            out.add(g.flat(g.one(rw)))
    return sorted(out)


def conj_enolate(s: str) -> list[str]:
    """1,4: the ethyl bonds to the beta carbon and the charge ends on O, as the enolate that waits for workup."""
    out = set()
    m = g.mol(s)
    for beta, alpha, cco, _ in g.hits(s, "[CX3]=[CX3]-[CX3]=[OX1]"):
        o = [n.GetIdx() for n in m.GetAtomWithIdx(cco).GetNeighbors()
             if n.GetSymbol() == "O" and m.GetBondBetweenAtoms(cco, n.GetIdx()).GetBondType() == g.DOUBLE][0]
        rw, heads, dummies = g.merge(s, "[*]CC")
        rw.AddBond(beta, heads[0], g.SINGLE)
        rw.GetBondBetweenAtoms(beta, alpha).SetBondType(g.SINGLE)
        rw.GetBondBetweenAtoms(alpha, cco).SetBondType(g.DOUBLE)
        rw.GetBondBetweenAtoms(cco, o).SetBondType(g.SINGLE)
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
        g.drop(rw, dummies)
        out.add(g.flat(g.one(rw)))
    return sorted(out)


WORKUP_FIRST = "This anion needs its H₃O⁺ workup first. Workup is its own step."


def u9_step(s: str, rid: str) -> tuple[list[str], str | None]:
    """(products, note) for one reagent on one molecule, by this unit's rules."""
    enol = _has(s, ENOLATE9)
    alkox = _has(s, ALKOXIDE9)
    oh = _has(s, OH9)
    diketo = _has(s, DIKETO9)
    abr = _has(s, ALPHA_BR9)
    sites = g.alpha_sites(s) if not (enol or alkox) else []
    cos = g.co_sites(s)
    enone = _has(s, "[CX3]=[CX3]-[CX3]=[OX1]")
    if rid in ("mei", "etbr"):
        if enol:
            return [trap(s, "[*]C" if rid == "mei" else "[*]CC")], None
        if alkox:
            return [], "An alkoxide would swap out the halide and make an ether. Routes here give an alkoxide its H₃O⁺ workup."
        if cos:
            return [], "An alkyl halide needs a nucleophile, and a neutral ketone is not one. Its α-carbon becomes one in the enolate."
        return [], "An alkyl halide needs a nucleophile such as an enolate, and this molecule is not one."
    if rid == "accl":
        if enol:
            return [trap(s, "[*]C(C)=O")], None
        if alkox or oh:
            return [], "CH₃COCl would turn the O into an acetate ester, which no route here needs."
        return [], "CH₃COCl needs a nucleophile such as an enolate, and this molecule is not one."
    if rid == "cuprate":
        if enone and not (enol or alkox):
            return conj_enolate(s), None
        return [], "Routes here use (CH₃CH₂)₂CuLi only to add to the β-carbon of a C=C beside a C=O, and this molecule has none."
    if rid == "etmgbr":
        if oh:
            return [], "The O-H protonates CH₃CH₂MgBr and destroys it before it can add."
        if diketo:
            return [], "The H between the two C=O is acidic enough to destroy CH₃CH₂MgBr."
        if enol or alkox or not cos:
            return [], "CH₃CH₂MgBr needs a C=O to add to, and this molecule has none."
        return sorted({g.flat(g.add(s, "[*]CC", site, alkoxide=True)) for site in cos}), None
    if rid == "lda":
        if enol or alkox:
            return [], "This is already an anion, so LDA has nothing to take."
        if oh:
            return [], "LDA takes the O-H proton first and gives only the alkoxide. Routes here make the ketone before the enolate."
        if diketo:
            return [], "LDA would take the H between the two C=O. Routes here stop at the 1,3-dicarbonyl."
        if abr:
            return [], "Routes here use base on an α-bromo ketone only to remove HBr, with pyridine and heat."
        if not sites:
            return [], "LDA needs an α-H beside a C=O, and this molecule has none."
        return sorted({g.enol_at(s, a, c, o, -1) for a, c, o in g.best_alphas(s, "kinetic")}), None
    if rid == "naoet":
        if enol or alkox:
            return [], "This is already an anion, so NaOEt has nothing to take."
        if abr:
            return [], "An alkoxide on an α-bromo ketone can rearrange it (Favorskii). Routes here remove HBr with pyridine and heat."
        if diketo:
            return [], "NaOEt would take the H between the two C=O. Routes here stop at the 1,3-dicarbonyl."
        if sites:
            return [], "NaOEt turns only a little ketone into enolate, so the rest adds to itself (aldol). Routes here use LDA."
        if oh:
            return [], "NaOEt and an alcohol only trade a proton, and nothing new forms."
        return [], "NaOEt needs an α-H beside a C=O, and this molecule has none."
    if rid == "br2":
        if enol:
            return [trap(s, "[*]Br")], None
        if alkox:
            return [], WORKUP_FIRST
        if g.hits(s, "[CX3]=[CX3]"):
            return [], "Br₂ would add across the C=C, which no route here needs."
        if abr:
            return [], "In acid, bromination stops at one Br beside the C=O."
        if not sites:
            return [], "Br₂ in acid puts Br beside a C=O, and this molecule has no α-H beside one."
        return sorted({g.flat(g.add_x(s, a, "Br")) for a, _, _ in g.best_alphas(s, "thermo")}), None
    if rid == "pyr":
        if enol or alkox:
            return [], WORKUP_FIRST
        if not abr:
            return [], "Pyridine and heat remove HBr from an α-bromo ketone, and this molecule has no C-Br beside a C=O."
        got = enone_of(s)
        if not got:
            return [], "The C-Br carbon has no H-bearing neighbour to lose, so no C=C can form."
        return got, None
    if rid in ("pcc", "jones"):
        if enol or alkox:
            return [], WORKUP_FIRST
        if not oh:
            return [], "This oxidises an alcohol, and this molecule has no O-H."
        got = oxidise(s, to_acid=rid == "jones")
        if not got:
            return [], "The C-OH carbon has no H, so a tertiary alcohol is not oxidised."
        return got, None
    if rid == "h3o":
        if enol:
            return [trap(s, None)], None
        if alkox:
            return [neutral_o(s)], None
        return [], "Nothing here waits for workup: no anion to protonate."
    g.fail(f"u9_step: unknown reagent {rid}")
    return [], None


def u9_route(node: str, id: str, prompt: str, brief: str, start: tuple[str, str], goal: tuple[str, str], steps: int,
             intended: list[str], explanation: str, what: str, section: str, concepts: tuple[str, ...], min_routes: int = 1) -> None:
    route_table.build(g, node=node, id=id, prompt=prompt, brief=brief, start=start, goal=goal, steps=steps,
                      intended=intended, explanation=explanation, provenance=g.prov(what, section, ROUTE_CONV9), level=2,
                      concepts=concepts, step=u9_step, reagents=U9_REAGENTS, labels=U9_LABELS,
                      out_of_reach=U9_OUT_OF_REACH, min_routes=min_routes)


def routes() -> None:
    """Three route questions, easier first. Not in u9-retro: its produce step is the synthesis gap, and the template
    gives each slot one step, so a route there would never play. They end the two lessons whose chemistry they use,
    where the produce step plays the node's drawings and routes before the mechanism."""
    u9_route("u9-alkylation", "u9-syn-route-methyl",
             "Make 2-methylcyclohexan-1-one from cyclohexanone in two steps. Pick each step.",
             "One carbon goes on the carbon beside the C=O. Make that carbon a nucleophile first.",
             (g.S["chx"], "cyclohexanone"), (g.S["mechx"], "2-methylcyclohexan-1-one"), 2, ["lda", "mei"],
             "Step 1: LDA at −78 °C takes an α-H and turns all of the ketone into its enolate. "
             "Step 2: the enolate's α-carbon attacks CH₃I by SN2, and iodide leaves. The product is neutral, so no workup step is needed. "
             "NaOEt would leave most of the ketone un-enolised, and that ketone would add to itself.",
             "every step run through the enolate, SN2 alkylation and workup steps", g.CH_ALPHA, g.SYN + g.ALK)
    u9_route("u9-alkylation", "u9-syn-route-acetyl",
             "Make 2-acetylcyclohexan-1-one from cyclohexanol in three steps. Pick each step.",
             "The start has no C=O yet. Count what must change before any carbon can go on.",
             ("OC1CCCCC1", "cyclohexanol"), ("CC(=O)C1CCCCC1=O", "2-acetylcyclohexan-1-one"), 3, ["pcc", "lda", "accl"],
             "Step 1: PCC oxidises the secondary alcohol to cyclohexanone. Chromic acid (Na₂Cr₂O₇, H₂SO₄) does the same here, so it counts too. "
             "Step 2: LDA turns the ketone into its enolate. "
             "Step 3: the enolate's α-carbon attacks CH₃COCl, and Cl leaves, giving the 1,3-diketone. "
             "LDA on the alcohol would only take the O-H proton.",
             "every step run through the oxidation, enolate and acylation steps; Chad's Prep 21.10 asks for this target",
             g.CH_ALPHA, g.SYN + g.ALK, min_routes=2)
    u9_route("u9-cuprate", "u9-syn-route-ethyl",
             "Make 3-ethylcyclohexan-1-one from cyclohexanone in four steps. Pick each step.",
             "The ethyl sits two carbons from the C=O. Work out what the ring needs before the ethyl can land there.",
             (g.S["chx"], "cyclohexanone"), ("CCC1CCCC(=O)C1", "3-ethylcyclohexan-1-one"), 4, ["br2", "pyr", "cuprate", "h3o"],
             "Step 1: Br₂ in acetic acid puts one Br on an α-carbon. "
             "Step 2: pyridine and heat remove HBr, which gives cyclohex-2-en-1-one with its C=C beside the C=O. "
             "Step 3: (CH₃CH₂)₂CuLi adds the ethyl to the β-carbon (1,4), which leaves an enolate. "
             "Step 4: H₃O⁺ puts an H on the α-carbon and the C=O comes back. "
             "CH₃CH₂MgBr would add to the C=O carbon instead (1,2), and LDA then CH₃CH₂Br would put the ethyl on C2.",
             "every step run through acid bromination, E2, conjugate addition and workup; Chad's Prep 21.10 asks for this target",
             g.CH_CONJ, g.SYN + g.CONJ)


# ---------------------------------------------------------------------------
# 4. The unit exam
# ---------------------------------------------------------------------------

# UNIT-9-PLAN "Unit exam sources", one list per stage, easier first in each; the feasibility list plays second so
# the run opens on pKa and feasibility. Swaps from the plan, each reversible:
#   u9-re-synth2 and u9-ex-space-u2-keq were never built: u9-re-route and u9-qe-synth (the section E quiz's
#   synthesis drawing) take their places, so the exam ends on a drawn synthesis.
#   u9-hf-why-cleave and u9-kn-why-weak were never built, and their side quests have no level 2 item to lend;
#   the two new drawings, u9-res-draw and u9-di-draw, take those places.
EXAM_SOURCES = [
    ["u9-pka-first", "u9-kvt-ipr", "u9-qa-space-u1-kvt", "u9-res-draw"],
    ["u9-fe-self", "u9-fe-keq", "u9-cc-ketone", "u9-qd-space-aa"],
    ["u9-hb-noform", "u9-qb-space-pka", "u9-mal-pair"],
    ["u9-cx-piv", "u9-in-fused", "u9-qc-space-halo", "u9-di-draw"],
    ["u9-cu-trap", "u9-rob-wm", "u9-re-route", "u9-qe-space-feasible", "u9-qe-synth"],
]
SIDE_QUESTS = ("u9-haloform", "u9-mannich", "u9-knoevenagel", "u9-reformatsky")


def levels_of(e: dict) -> list[int]:
    item = e.get("item", {})
    return list((item.get("beat") or item.get("spec") or {}).get("levels") or e.get("levels") or [2])


def check_exam() -> None:
    where = {}
    for node, pool in g.POOLS.items():
        for e in pool:
            eid = e.get("id") or (e.get("beat") or {}).get("id")
            if eid:
                where[eid] = (node, e)
    flat = [x for group in EXAM_SOURCES for x in group]
    if len(flat) != 20 or len(set(flat)) != 20:
        g.fail(f"U9_EXAM_SOURCES must be 20 distinct ids, has {len(flat)} ({len(set(flat))} distinct)")
    for x in flat:
        hit = where.get(x)
        if hit is None:
            g.fail(f"exam id {x} is not a pool entry")
            continue
        node, e = hit
        if node in SIDE_QUESTS:
            g.fail(f"exam id {x} is from the side quest {node}")
        if min(levels_of(e)) < 2:
            g.fail(f"exam id {x} is below level 2")
    if where.get(flat[-1], (None, {}))[1].get("item", {}).get("kind") != "draw":
        g.fail("the exam's last list must end on a drawing")


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in (enolate_res, directed_draw, routes):
        try:
            fn()
        except Exception as exc:
            if module.COLLECT:
                continue
            g.fail(f"{fn.__name__}: {type(exc).__name__}: {exc}")


def finish(module: types.ModuleType) -> None:
    _bind(module)
    if not module.COLLECT:
        check_exam()
