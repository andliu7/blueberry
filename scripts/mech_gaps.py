"""Sandbox mechanisms for lessons that named a reaction no student could draw (units 1, 7, 8, 9 and 12; 26 Dec 2026).
gen_mechanisms.py runs and checks every entry the same way as its own: RDKit sanitizes each species, the arrows are
found by diffing bonds and lone pairs, and the end must be the product of the reaction catalogue's own template. A
reaction the catalogue has no row for (the 1,4 addition, and unit 12) brings its own rule for its product, written
apart from its steps.

Conventions, the ones gen_mechanisms.py already keeps, plus:
  - the pair of a Grignard comes from the C-Mg bond, and a hydride's from the B-H or Al-H bond;
  - a metal salt (MgBr+, BH3, AlH3) leaves the picture before the acid is added;
  - in a step where pairs move round a ring of carbons and oxygens, either direction is right (grade.ts accepts both).

Sources were opened and read for this file on 26 Dec 2026, except OpenStax 19.5, 23.1 and 23.3, which were read for
earlier work (gen_mechanisms.py and the reaction catalogue). Checking only; nothing is copied.
"""

import math

import gen_reaction_wheel as W
from rdkit.Chem import rdMolTransforms  # noqa: F401  (loads Chem.rdMolTransforms)

MOC = "Master Organic Chemistry"
H3O, H3O_OUT, C_O = W.H3O, W.H3O_OUT, W.C_O
DEPROT = W.deprotonate_oxonium().smarts
WORKUP = f"([O-;$([O-]-[CX4]):1].{H3O})>>([O+0:1]-[#1:7].{H3O_OUT})"

# --- Attack on a C=O by a pair held in a bond -------------------------------------------------------------------
GRIGNARD_ON_CO = f"({C_O}.[CX4:3]-[Mg+0:4])>>([C:1](-[C:3])-[O-:2].[Mg+:4])"
GRIGNARD_ON_ESTER = "([C:1](=[O+0:2])-[O+0;X2:5]-[CX4:6].[CX4:3]-[Mg+0:4])>>([C:1](-[O-:2])(-[O:5]-[C:6])-[C:3].[Mg+:4])"
ALH_ON_CO = f"({C_O}.[Al-:3]-[#1:4])>>([C:1](-[#1:4])-[O-:2].[Al+0:3])"
ALH_ON_ESTER = "([C:1](=[O+0:2])-[O+0;X2:5]-[CX4:6].[Al-:3]-[#1:4])>>([C:1](-[O-:2])(-[O:5]-[C:6])-[#1:4].[Al+0:3])"
OR_LEAVES = "([O-:1]-[CX4:2]-[O+0;X2:4]-[CX4:5])>>([O+0:1]=[C:2].[O-:4]-[C:5])"
CL_LEAVES = "([O-:1]-[CX4:2]-[Cl:3])>>([O+0:1]=[C:2].[Cl-:3])"

# --- Enolates, hydroxide as the base ----------------------------------------------------------------------------
ENOLATE = "([CX4:9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])"
ENOLATE_ON_CO = f"([O-:1]-[C:2]=[C:3].{C_O.replace(':1]', ':4]').replace(':2]', ':5]')})>>([O+0:1]=[C:2]-[C:3]-[C:4]-[O-:5])"
ALKOXIDE_TAKES_WATER = "([O-;$([O-]-[CX4]):1].[#1:2]-[O+0;X2:3]-[#1:4])>>([O+0:1]-[#1:2].[O-:3]-[#1:4])"
ALDOL_ENOLATE = ("([CX4:9](-[#1:10])(-[C:1]=[O+0:2])-[C:11]-[O+0:12]-[#1:13].[O-:8]-[#1:6])"
                 ">>([C:9](=[C:1]-[O-:2])-[C:11]-[O+0:12]-[#1:13].[#1:10]-[O+0:8]-[#1:6])")
E1CB = "([O-:1]-[C:2]=[C:3]-[C:4]-[O+0:5]-[#1:6])>>([O+0:1]=[C:2]-[C:3]=[C:4].[O-:5]-[#1:6])"

CAP_ENOLATE = "takes an H next to C=O. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which holds the minus."
CAP_ENOLATE_ON_CO = "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to the electron-poor C=O carbon of {}. Its pi pair moves to oxygen."
CAP_WATER = "The O⁻ gives a lone pair to an H of water, and the O-H pair stays behind as hydroxide."
WON_ENOLATE = "That is the enolate. The carbon that lost the H is electron-rich."
WON_CC = "The new C-C bond is made, and oxygen holds the extra pair as O⁻."
WON_TET = "This is the tetrahedral intermediate. The old C=O oxygen holds the extra pair as O⁻."
CAP_COLLAPSE = "The O⁻ gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the {} pair leaves with {}."
CAP_WORKUP = "The O⁻ gives a lone pair to an H of H₃O⁺. The O-H pair stays on oxygen, which leaves water."


def ring_layout(w, before, after, shown):
    """Places for a cyclic step that starts a mechanism: RDKit lays out the ring its atoms sit in, with every bond the
    step breaks or makes drawn in, so a diene is already bent round and the bond to come has a gap where it goes."""
    disp = w.display_mol(after, shown)
    _l0, b0 = w.graph(before)
    idx = {w.mapno(a): a.GetIdx() for a in disp.GetAtoms()}
    rw = w.Chem.RWMol(disp)
    for b in rw.GetBonds():
        b.SetBondType(w.Chem.BondType.SINGLE)
    for i, j in b0:
        if i in idx and j in idx and rw.GetBondBetweenAtoms(idx[i], idx[j]) is None:
            rw.AddBond(idx[i], idx[j], w.Chem.BondType.SINGLE)
    m = rw.GetMol()
    m.UpdatePropertyCache(strict=False)
    return w.free_layout(m)


def make_trans(m, conf=None) -> int:
    """Marks each open-chain C=C that has one group and one H at each end as trans, and says how many it marked. With a
    conformer, only when at least one of them sits cis in it. The atoms' own cis or trans is never overruled: a C=C
    whose SMILES gave its geometry is left alone."""
    Chem = W.Chem
    m.UpdatePropertyCache(strict=False)
    Chem.FastFindRings(m)
    found = []
    for b in m.GetBonds():
        x, y = b.GetBeginAtom(), b.GetEndAtom()
        if b.GetBondType() != Chem.BondType.DOUBLE or b.IsInRing() or b.GetStereo() != Chem.BondStereo.STEREONONE:
            continue
        ends = [[n.GetIdx() for n in a.GetNeighbors() if n.GetIdx() != o.GetIdx() and n.GetAtomicNum() != 1] for a, o in ((x, y), (y, x))]
        if x.GetSymbol() == y.GetSymbol() == "C" and all(len(e) == 1 for e in ends):
            found.append((b, ends[0][0], ends[1][0]))
    if conf is not None:
        turn = [abs(Chem.rdMolTransforms.GetDihedralDeg(conf, i, b.GetBeginAtomIdx(), b.GetEndAtomIdx(), j)) for b, i, j in found]
        if not any(t < 90 for t in turn):
            return 0
    for b, i, j in found:
        b.SetStereoAtoms(i, j)
        b.SetStereo(Chem.BondStereo.STEREOTRANS)
    return len(found)


def trans_layout(w, disp):
    m = w.Chem.Mol(disp)
    make_trans(m)
    return w.free_layout(m)


def part_hydroxyls(w, disp, pos):
    """An O-H whose H landed on another atom's letter is turned about its oxygen to where it has the most room."""
    pos = dict(pos)
    for h in disp.GetAtoms():
        if h.GetAtomicNum() != 1 or h.GetNeighbors()[0].GetSymbol() != "O":
            continue
        i, o = w.mapno(h), w.mapno(h.GetNeighbors()[0])
        r = math.dist(pos[i], pos[o])
        others = [p for k, p in pos.items() if k not in (i, o)]
        if min(math.dist(pos[i], p) for p in others) >= 0.75 * r:
            continue
        spots = [(pos[o][0] + r * math.cos(t), pos[o][1] + r * math.sin(t)) for t in (math.radians(10 * k) for k in range(36))]
        pos[i] = max(spots, key=lambda q: min(math.dist(q, p) for p in others))
    return pos


def _aldol_steps(Step, base_q, attack_q, target, condense=False, h_line=None, wheel_enolate=ENOLATE):
    steps = [
        Step("proton_transfer", wheel_enolate, h_line or f"Hydroxide {CAP_ENOLATE}", f"Step 1 · {base_q}", won_line=WON_ENOLATE),
        Step("nucleophilic_attack", ENOLATE_ON_CO, CAP_ENOLATE_ON_CO.format(target), f"Step 2 · {attack_q}", won_line=WON_CC),
        Step("proton_transfer", ALKOXIDE_TAKES_WATER, CAP_WATER + (" That is the aldol." if condense else ""),
             "Step 3 · How does the O⁻ lose its charge?", won_line="One carbon holds OH, two carbons away from C=O. With heat it loses water." if condense else None),
    ]
    if condense:
        steps += [
            Step("proton_transfer", ALDOL_ENOLATE, "Hydroxide takes the H between C=O and C-OH. The C-H pair becomes the C=C, and the pi pair moves to oxygen.",
                 "Step 4 · Water has to leave. Which H does hydroxide take first?",
                 won_line="The enolate is electron-rich right next to the carbon that holds OH.", tidy=True),
            Step("leaving_group_departure", E1CB, "The O⁻ pushes a pair down to C=O, and the C=C pair shifts over to make a new C=C. Hydroxide leaves with the C-O pair. This is E1cB.",
                 "Step 5 · How does the enolate get rid of the OH?", tidy=True),
        ]
    return steps


def _unit1(Entry, Step, Mistake):
    def protonate(where):
        return Step("proton_transfer", "([CH2:1]=[CH:2]-[CH:3]=[CH2:4].[#1:5]-[Br:6])>>([#1:5]-[C:1]-[C+:2]-[C:3]=[C:4].[Br-:6])",
                    "An end C=C gives its pi pair to the H of HBr, and Br keeps the H-Br pair. The next carbon is left with a plus.",
                    f"Step 1 · {where} How does the diene react with HBr?", forms=True,
                    won_line="Two carbons share the plus, because the other C=C is right next door.")

    src = f"{MOC}, reactions of dienes: 1,2 and 1,4 addition (2017)"
    near = "([Br-:1].[C+:2]-[C:3]=[C:4])>>([Br+0:1]-[C+0:2]-[C:3]=[C:4])"
    far = "([Br-:1].[C+:2]-[C:3]=[C:4])>>([C+0:2]=[C:3]-[C:4]-[Br+0:1])"
    return [
        Entry(
            id="diene-hbr-cold", name="Cold HBr", long_name="Butadiene and HBr at low temperature",
            family="diene-hx", unit=1, title="1,3-Butadiene and HBr, cold",
            brief="Two steps. Cold gives the product that forms fastest.",
            reactants=["C=CC=C", "Br"], reagent_label="HBr", conditions="HBr, −80 °C", source_ref=src,
            success_line="The diene took H⁺, and bromide bonded to the carbon next door. That is 1,2-addition, the product that forms fastest.",
            product_ref=None, catalogue="1.1", pathway_nodes=["u1-12v14", "u1-hx-dienes"],
            trunk=[
                protonate("One end carbon takes an H."),
                Step("nucleophilic_attack", near, "Bromide gives a lone pair to the carbon with the plus, next to the new C-H bond. The other C=C stays where it was.",
                     "Step 2 · It is cold, so the fastest product wins. Where does bromide add?",
                     mistakes=[Mistake(far, "That is 1,4-addition.", "You bonded bromide to the far end carbon.",
                                       "That product is more stable, but it forms more slowly. It needs warmth to win.",
                                       "The carbon right next to the new C-H bond.")]),
            ],
        ),
        Entry(
            id="diene-hbr-warm", name="Warm HBr", long_name="Butadiene and HBr with time to reach the most stable product",
            family="diene-hx", unit=1, title="1,3-Butadiene and HBr, warm",
            brief="Two steps. Warmth gives the product that is most stable.",
            reactants=["C=CC=C", "Br"], reagent_label="HBr", conditions="HBr, 40 °C", source_ref=src,
            success_line="Bromide bonded to the far end carbon, so the C=C moved to the middle. That is 1,4-addition, and its C=C is more substituted.",
            product_ref=None, template="[CH2:1]=[CH:2][CH:3]=[CH2:4].[Br;H1:5]>>[C:1][C:2]=[C:3][C:4][*:5]", pathway_nodes=["u1-12v14", "u1-hx-dienes"],
            trunk=[
                protonate("One end carbon takes an H."),
                Step("nucleophilic_attack", far, "Bromide gives a lone pair to the far end carbon. The pi pair shifts over to the carbon with the plus, so the C=C is now in the middle.",
                     "Step 2 · It is warm, so the most stable product wins. Where does bromide add?",
                     mistakes=[Mistake(near, "That is 1,2-addition.", "You bonded bromide to the carbon next to the new C-H bond.",
                                       "That product forms faster, but its C=C is less substituted. When it is warm, bromide can leave again and the stable one builds up.",
                                       "The end carbon on the far side of the C=C.")]),
            ],
        ),
        Entry(
            id="diels-alder-butadiene-acrolein", name="Diels-Alder", long_name="A diene and a dienophile close a six-membered ring",
            family="diels-alder", unit=1, title="1,3-Butadiene and propenal",
            brief="One step. Every pair moves at once.",
            reactants=["C=CC=C", "C=CC=O"], reagent_label="heat", conditions="heat",
            source_ref=f"{MOC}, the Diels-Alder reaction (2017)",
            success_line="Three pi pairs moved round the ring in one step. Two became the new C-C bonds, and one became the new C=C in the ring.",
            product_ref=None, catalogue="1.4", pathway_nodes=["u1-da", "u1-da-predict", "u12-da"],
            trunk=[Step("pericyclic_step",
                        "([CH2:1]=[CH:2]-[CH:3]=[CH2:4].[CH2:5]=[CH:6]-[C:7]=[O:8])>>([C:1]1-[C:2]=[C:3]-[C:4]-[C:5]-[C:6]-1-[C:7]=[O:8])",
                        "The diene and the dienophile trade three pi pairs round a ring of six carbons. Two new C-C bonds and one new C=C form at once.",
                        "Step 1 · The two molecules join in one step. Which pairs move, and where?", either_way=True)],
        ),
    ]


def _unit7(Entry, Step, Mistake):
    grignard_src = f"{MOC}, reactions of Grignard reagents (2015)"
    return [
        Entry(
            id="grignard-acetone", name="Grignard addition", long_name="A Grignard reagent makes a new C-C bond to a ketone",
            family="grignard", unit=7, title="Acetone and CH₃MgBr, then acid",
            brief="Two steps: make the C-C bond, then add acid.",
            reactants=["CC(C)=O", "C[Mg]Br"], reagent_label="CH₃MgBr", conditions="1. CH₃MgBr  2. H₃O⁺", source_ref=grignard_src,
            success_line="The C-Mg pair made a new C-C bond, and acid gave the O⁻ an H. A ketone and a Grignard reagent give a tertiary alcohol.",
            product_ref=None, catalogue="7.1", pathway_nodes=["u7-grignard"],
            trunk=[
                Step("nucleophilic_attack", GRIGNARD_ON_CO,
                     "The C-Mg pair bonds to acetone's electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · Carbon holds the C-Mg pair tightly. How does CH₃MgBr react with acetone?", won_line=WON_CC),
                Step("proton_transfer", WORKUP, CAP_WORKUP, "Step 2 · Acid is added. How does the O⁻ lose its charge?", add=["[OH3+]"], drop=["[Mg+]Br"]),
            ],
        ),
        Entry(
            id="hydride-cyclohexanone-nabh4", name="Hydride reduction", long_name="Sodium borohydride turns a ketone into an alcohol",
            family="hydride", unit=7, title="Cyclohexanone and NaBH₄ in methanol",
            brief="Two steps: hydride adds, then oxygen takes an H.",
            reactants=["O=C1CCCCC1", "[BH4-]"], reagent_label="NaBH₄", conditions="NaBH₄, CH₃OH",
            source_ref=f"{MOC}, sodium borohydride (2011)",
            success_line="The B-H pair carried an H to the C=O carbon, and methanol gave the O⁻ its H. The ketone is now a secondary alcohol.",
            product_ref=None, catalogue="7.7", pathway_nodes=["u7-hydride"],
            trunk=[
                Step("nucleophilic_attack", f"({C_O}.[B-:3]-[#1:4])>>([C:1](-[#1:4])-[O-:2].[B+0:3])",
                     "A B-H pair bonds to the electron-poor C=O carbon and brings its H along. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · BH₄⁻ has no lone pair on boron. How does it react with the ketone?",
                     won_line="The H came with both electrons of the B-H bond. Oxygen holds the extra pair as O⁻."),
                Step("proton_transfer", "([O-;$([O-]-[CX4;R]):1].[#1:2]-[O+0:3]-[CX4:4])>>([O+0:1]-[#1:2].[O-:3]-[C:4])",
                     "The O⁻ gives a lone pair to the H of methanol's OH. The O-H pair stays on oxygen, which leaves methoxide.",
                     "Step 2 · Methanol is the solvent. How does the O⁻ lose its charge?", add=["CO"], drop=["B"]),
            ],
        ),
        Entry(
            id="grignard-cyclohexenone", name="Enone Grignard", long_name="A Grignard reagent and a C=O next to a C=C",
            family="grignard", unit=7, title="2-Cyclohexenone and CH₃MgBr, then acid",
            brief="Two steps. Two carbons here can take a pair.",
            reactants=["O=C1C=CCCC1", "C[Mg]Br"], reagent_label="CH₃MgBr", conditions="1. CH₃MgBr  2. H₃O⁺", source_ref=grignard_src,
            success_line="The C-Mg pair bonded straight to the C=O carbon, which is 1,2-addition. The C=C never moved, so the product is an allylic alcohol.",
            product_ref=None, catalogue="9.18", pathway_nodes=["u7-12v14"],
            trunk=[
                Step("nucleophilic_attack", GRIGNARD_ON_CO,
                     "The C-Mg pair bonds to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · Which carbon of the enone does a Grignard reagent attack?", won_line="The new C-C bond is on the C=O carbon, and the C=C is still there.",
                     mistakes=[Mistake("([C:1](=[O+0:2])-[C:5]=[C:6].[CX4:3]-[Mg+0:4])>>([C:1](-[O-:2])=[C:5]-[C:6]-[C:3].[Mg+:4])",
                                       "That is 1,4-addition.", "You bonded the CH₃ to the far end of the C=C.",
                                       "That is where a cuprate (R₂CuLi) adds. A Grignard reagent goes for the C=O carbon itself.",
                                       "The carbon double bonded to oxygen.")]),
                Step("proton_transfer", WORKUP, CAP_WORKUP, "Step 2 · Acid is added. How does the O⁻ lose its charge?", add=["[OH3+]"], drop=["[Mg+]Br"]),
            ],
        ),
    ]


def _hydrate_base(Entry, Step, Mistake):
    return [Entry(
        id="hydrate-formaldehyde-hydroxide", name="Hydrate formation in base", long_name="Hydroxide adds to an aldehyde, then the O⁻ takes H⁺",
        family="hydrate", unit=7, title="Formaldehyde and hydroxide in water",
        brief="Two steps, the pattern most C=O reactions follow.",
        reactants=["C=O", "[OH-]", "O"], reagent_label="NaOH, H₂O", conditions="NaOH (cat.), H₂O",
        source_ref="OpenStax Organic Chemistry, 19.5 (nucleophilic addition of H2O: hydration)",
        success_line="Hydroxide gave a lone pair to the C=O carbon, and the O⁻ took H⁺ from water. Hydroxide is back, so it is a catalyst.",
        product_ref=None, catalogue="7.9", pathway_nodes=["u7-mechanism", "u7-hydration"],
        trunk=[
            Step("nucleophilic_attack", f"({C_O}.[O-:3]-[#1:4])>>([C:1](-[O+0:3]-[#1:4])-[O-:2])",
                 "Hydroxide gives a lone pair to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                 "Step 1 · How does hydroxide react with the aldehyde?", won_line="The new C-O bond is made, and the old C=O oxygen holds the extra pair as O⁻."),
            Step("proton_transfer", ALKOXIDE_TAKES_WATER, CAP_WATER, "Step 2 · How does the O⁻ lose its charge?"),
        ],
    )]


def _baeyer_villiger(Entry, Step, Mistake):
    return [Entry(
        id="baeyer-villiger-cyclohexanone", name="Baeyer-Villiger", long_name="A peroxyacid puts an O next to a C=O",
        family="baeyer-villiger", unit=7, title="Cyclohexanone and a peroxyacid",
        brief="Four steps: add, move H⁺, shift a carbon, lose H⁺.",
        reactants=["O=C1CCCCC1", "CC(=O)OO"], reagent_label="CH₃CO₃H", conditions="CH₃CO₃H (a peroxyacid)",
        source_ref=f"{MOC}, the Baeyer-Villiger reaction (2018)",
        success_line="A ring carbon moved from C to O as the weak O-O bond broke. The ring now holds an O, so the ketone became a cyclic ester.",
        product_ref=None, catalogue="7.23", pathway_nodes=["u7-bv"],
        trunk=[
            Step("nucleophilic_attack", f"({C_O}.[#1:3]-[O+0:4]-[O:5]-[C:6]=[O:7])>>([C:1](-[O+:4](-[#1:3])-[O:5]-[C:6]=[O:7])-[O-:2])",
                 "The OH oxygen of the peroxyacid gives a lone pair to the electron-poor C=O carbon. The pi pair moves to the ketone's oxygen.",
                 "Step 1 · How does the peroxyacid react with the ketone?", won_line="One oxygen carries a plus and the other a minus."),
            Step("proton_transfer", "([O-:1]-[C:2]-[O+:3]-[#1:4])>>([O+0:1](-[#1:4])-[C:2]-[O+0:3])",
                 "The O⁻ uses a lone pair to take the H from the O⁺, and the O-H pair drops onto that oxygen. Both are neutral now.",
                 "Step 2 · How do both charges go away?", won_line="This is the Criegee intermediate. Its O-O bond is weak."),
            Step("alkyl_shift", "([O+0:1](-[#1:9])-[C:2](-[CX4:3])-[O+0:4]-[O+0:5]-[C:6]=[O:7])>>([O+:1](-[#1:9])=[C:2]-[O+0:4]-[C:3].[O-:5]-[C:6]=[O:7])",
                 "The OH gives a lone pair to make C=O⁺. The ring's C-C pair moves over to the next O, and the O-O pair leaves with the carboxylate.",
                 "Step 3 · The weak O-O bond breaks. Which carbon group moves to oxygen as it does?",
                 won_line="The ring carbon is bonded to O now, so the ring has seven atoms."),
            Step("proton_transfer", "([O+:1]-[#1:2].[O-:3]-[C:4]=[O:5])>>([O+0:1].[#1:2]-[O+0:3]-[C:4]=[O:5])",
                 "The carboxylate takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. That gives a neutral cyclic ester, a lactone.",
                 "Step 4 · How does the O⁺ lose its charge?"),
        ],
    )]


def _unit8_acyl(Entry, Step, Mistake):
    src = f"{MOC}, nucleophilic acyl substitution (2011)"
    amide_src = f"{MOC}, amides: properties and synthesis (2018), and nucleophilic acyl substitution (2011)"
    return [
        Entry(
            id="acyl-chloride-methoxide", name="Acyl chloride to ester", long_name="An alkoxide takes the place of chloride",
            family="acyl-substitution", unit=8, title="Acetyl chloride and methoxide",
            brief="Two steps: add, then eliminate. Push each one.",
            reactants=["CC(=O)Cl", "C[O-]"], reagent_label="NaOCH₃", conditions="NaOCH₃", source_ref=src,
            success_line="Methoxide added to the C=O carbon, and chloride left. Chloride is a very weak base, so it leaves easily and the reaction runs one way.",
            product_ref=None, catalogue="8.5", pathway_nodes=["u8-tetrahedral", "u8-acylcl-all"],
            trunk=[
                Step("nucleophilic_attack", "([C:1](=[O+0:2])-[Cl:3].[O-:4]-[CH3:5])>>([C:1](-[O-:2])(-[Cl:3])-[O+0:4]-[C:5])",
                     "Methoxide gives a lone pair to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · How does methoxide react with the acyl chloride?", won_line=WON_TET),
                Step("leaving_group_departure", CL_LEAVES, CAP_COLLAPSE.format("C-Cl", "chloride"), "Step 2 · The intermediate does not last. What happens next?"),
            ],
        ),
        Entry(
            id="acyl-chloride-methylamine", name="Acyl chloride to amide", long_name="An amine takes the place of chloride",
            family="acyl-substitution", unit=8, title="Acetyl chloride and methylamine, two equivalents",
            brief="Three steps: add, eliminate, then lose H⁺.",
            reactants=["CC(=O)Cl", "CN"], reagent_label="CH₃NH₂ (2 equiv.)", conditions="CH₃NH₂ (2 equiv.)", source_ref=amide_src,
            success_line="One amine added and chloride left. A second amine took the extra H⁺, which is why this reaction needs two equivalents.",
            product_ref=None, catalogue="8.9",  # no lesson link: u8-acylcl-all draws oxygen attacking, and the lesson check wants the same bonds
            trunk=[
                Step("nucleophilic_attack", "([C:1](=[O+0:2])-[Cl:3].[N+0;X3:4]-[CH3:5])>>([C:1](-[O-:2])(-[Cl:3])-[N+:4]-[C:5])",
                     "The amine gives its lone pair to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · How does the amine react with the acyl chloride?", won_line="Nitrogen shared its lone pair, so it carries a plus. The oxygen holds a minus."),
                Step("leaving_group_departure", CL_LEAVES, CAP_COLLAPSE.format("C-Cl", "chloride"), "Step 2 · The intermediate does not last. What happens next?",
                     won_line="Chloride is gone and the C=O is back. Nitrogen still carries a plus."),
                Step("proton_transfer", "([N+:1]-[#1:2].[N+0;X3:3]-[CH3:4])>>([N+0:1].[#1:2]-[N+:3]-[C:4])",
                     "A second amine takes H⁺ with its lone pair, and the N-H pair drops onto the N⁺. The amide is neutral.",
                     "Step 3 · A second amine is in the flask. How does the N⁺ lose its charge?", add=["CN"], drop=["[Cl-]"]),
            ],
        ),
        Entry(
            id="anhydride-from-acetate", name="Making an anhydride", long_name="A carboxylate and an acyl chloride",
            family="acyl-substitution", unit=8, title="Acetyl chloride and acetate",
            brief="Two steps: add, then eliminate. Push each one.",
            reactants=["CC(=O)Cl", "CC(=O)[O-]"], reagent_label="CH₃CO₂Na", conditions="CH₃CO₂Na", source_ref=src,
            success_line="Acetate's oxygen added to the C=O carbon, and chloride left. One oxygen now joins two C=O groups, so this is an anhydride.",
            product_ref=None, catalogue="8.7", pathway_nodes=["u8-to-anhydride", "u8-acylcl-all"],
            trunk=[
                Step("nucleophilic_attack", "([C:1](=[O+0:2])-[Cl:3].[O-:4]-[C:5]=[O:6])>>([C:1](-[O-:2])(-[Cl:3])-[O+0:4]-[C:5]=[O:6])",
                     "Acetate's O⁻ gives a lone pair to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · How does acetate react with the acyl chloride?", won_line=WON_TET),
                Step("leaving_group_departure", CL_LEAVES, CAP_COLLAPSE.format("C-Cl", "chloride"), "Step 2 · The intermediate does not last. What happens next?"),
            ],
        ),
        Entry(
            id="anhydride-methylamine", name="Anhydride to amide", long_name="An amine takes the place of a carboxylate",
            family="acyl-substitution", unit=8, title="Acetic anhydride and methylamine",
            brief="Three steps: add, eliminate, then lose H⁺.",
            reactants=["CC(=O)OC(C)=O", "CN"], reagent_label="CH₃NH₂", conditions="CH₃NH₂", source_ref=amide_src,
            success_line="The amine kept one acyl group, and the other left as acetate. The same steps as an acyl chloride, with a slower leaving group.",
            product_ref=None, catalogue="8.10", pathway_nodes=["u8-anhydride"],
            trunk=[
                Step("nucleophilic_attack", "([C:1](=[O+0:2])-[O+0;X2:3]-[C:6]=[O:7].[N+0;X3:4]-[CH3:5])>>([C:1](-[O-:2])(-[O:3]-[C:6]=[O:7])-[N+:4]-[C:5])",
                     "The amine gives its lone pair to one electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · How does the amine react with the anhydride?", won_line="Nitrogen shared its lone pair, so it carries a plus. The oxygen holds a minus."),
                Step("leaving_group_departure", "([O-:1]-[CX4:2]-[O+0;X2:4]-[C:5]=[O:6])>>([O+0:1]=[C:2].[O-:4]-[C:5]=[O:6])",
                     CAP_COLLAPSE.format("C-O", "acetate"), "Step 2 · The intermediate does not last. What happens next?",
                     won_line="Acetate left, and resonance spreads its minus over two oxygens. Nitrogen still carries a plus."),
                Step("proton_transfer", "([N+:1]-[#1:2].[O-:3]-[C:4]=[O:5])>>([N+0:1].[#1:2]-[O+0:3]-[C:4]=[O:5])",
                     "Acetate takes H⁺ with a lone pair, and the N-H pair drops onto the N⁺. That leaves a neutral amide and acetic acid.",
                     "Step 3 · How does the N⁺ lose its charge?"),
            ],
        ),
    ]


def _unit8_metals(Entry, Step, Mistake):
    return [
        Entry(
            id="ester-grignard-twice", name="Ester Grignard", long_name="An ester takes two equivalents of a Grignard reagent",
            family="ester-grignard", unit=8, title="Ethyl acetate and CH₃MgBr, then acid",
            brief="Four steps. The first product reacts again.",
            reactants=["CCOC(C)=O", "C[Mg]Br"], reagent_label="CH₃MgBr (2 equiv.)", conditions="1. CH₃MgBr (2 equiv.)  2. H₃O⁺",
            source_ref=f"{MOC}, reactions of Grignard reagents (2015)",
            success_line="Ethoxide left, which made a ketone, and a ketone reacts faster than an ester. So a second Grignard added, giving a tertiary alcohol.",
            product_ref=None, catalogue="8.21", fed=["CCOC(C)=O", "C[Mg]Br", "C[Mg]Br"], pathway_nodes=["u8-organomet"],
            trunk=[
                Step("nucleophilic_attack", GRIGNARD_ON_ESTER,
                     "The C-Mg pair bonds to the ester's electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 1 · How does CH₃MgBr react with the ester?", won_line=WON_TET),
                Step("leaving_group_departure", OR_LEAVES, CAP_COLLAPSE.format("C-O", "ethoxide"),
                     "Step 2 · This carbon holds an O⁻ and an OEt. What happens next?", drop=["[Mg+]Br"],
                     won_line="Ethoxide left. This is a ketone, and it reacts faster than the ester did."),
                Step("nucleophilic_attack", GRIGNARD_ON_CO,
                     "The second C-Mg pair bonds to the ketone's electron-poor C=O carbon, and the pi pair moves to oxygen.",
                     "Step 3 · More CH₃MgBr is in the flask. What does it do?", add=["C[Mg]Br"], drop=["CC[O-]"],
                     won_line="This carbon has two new CH₃ groups, and there is no leaving group left on it."),
                Step("proton_transfer", WORKUP, CAP_WORKUP, "Step 4 · Acid is added. How does the O⁻ lose its charge?", add=["[OH3+]"], drop=["[Mg+]Br"]),
            ],
        ),
        Entry(
            id="ester-lialh4", name="Ester and LiAlH₄", long_name="An ester takes two hydrides",
            family="ester-hydride", unit=8, title="Methyl propanoate and LiAlH₄, then acid",
            brief="Four steps. The first product reacts again.",
            reactants=["CCC(=O)OC", "[AlH4-]"], reagent_label="LiAlH₄", conditions="1. LiAlH₄  2. H₃O⁺",
            source_ref=f"{MOC}, LiAlH4, lithium aluminum hydride (2023)",
            success_line="The first hydride gave an aldehyde, which reacts faster than the ester. So a second hydride added, giving a primary alcohol.",
            product_ref=None, catalogue="8.18", fed=["CCC(=O)OC"], pathway_nodes=["u8-lialh4"],
            trunk=[
                Step("nucleophilic_attack", ALH_ON_ESTER,
                     "An Al-H pair bonds to the electron-poor C=O carbon and brings its H along. The pi pair moves to oxygen, since carbon can hold only 8 electrons.",
                     "Step 1 · How does AlH₄⁻ react with the ester?", won_line=WON_TET),
                Step("leaving_group_departure", OR_LEAVES, CAP_COLLAPSE.format("C-O", "methoxide"),
                     "Step 2 · This carbon holds an O⁻ and an OCH₃. What happens next?", drop=["[AlH3]"],
                     won_line="Methoxide left. This is an aldehyde, and it reacts faster than the ester did."),
                Step("nucleophilic_attack", ALH_ON_CO,
                     "Another Al-H pair bonds to the aldehyde's electron-poor C=O carbon and brings its H along. The pi pair moves to oxygen.",
                     "Step 3 · More AlH₄⁻ is in the flask. What does it do?", add=["[AlH4-]"], drop=["C[O-]"],
                     won_line="The carbon has two new H atoms, and there is no leaving group left on it."),
                Step("proton_transfer", WORKUP, CAP_WORKUP, "Step 4 · Acid is added. How does the O⁻ lose its charge?", add=["[OH3+]"], drop=["[AlH3]"]),
            ],
        ),
        Entry(
            id="decarboxylation-acetoacetic-acid", name="Loss of CO₂", long_name="Decarboxylation of a β-keto acid",
            family="decarboxylation", unit=8, title="Acetoacetic acid in warm acid",
            brief="Three steps. Three pairs move in the first one.",
            reactants=["CC(=O)CC(=O)O"], reagent_label="heat", conditions="H₃O⁺, heat",
            source_ref=f"{MOC}, decarboxylation (2022), and keto-enol tautomerism (2022)",
            success_line="The ketone's C=O took the acid's H as CO₂ left, which made an enol. Two proton transfers turned the enol into a ketone.",
            product_ref=None, catalogue="8.4", pathway_nodes=["u8-decarb"],
            trunk=[
                Step("pericyclic_step", "([O+0:1]=[C:2]-[C:3]-[C:4](=[O+0:5])-[O+0:6]-[#1:7])>>([#1:7]-[O+0:1]-[C:2]=[C:3].[O+0:5]=[C:4]=[O+0:6])",
                     "The ketone's pi pair takes the acid's H. The O-H pair becomes a C=O of CO₂, and the C-C pair becomes the enol's C=C as CO₂ leaves.",
                     "Step 1 · With heat the acid loses CO₂ in one step. Which three pairs move?", en_pivot=True,
                     won_line="CO₂ left, and the C-C pair stayed behind as the enol's C=C."),
                Step("proton_transfer", f"([#1:9]-[O+0:1]-[C:2]=[C:3].{H3O})>>([#1:9]-[O+:1]=[C:2]-[C:3]-[#1:7].{H3O_OUT})",
                     "The enol's oxygen pushes a lone pair down to make C=O⁺, and the C=C pair takes H⁺ from H₃O⁺. The O-H pair stays with water.",
                     "Step 2 · An enol turns into a ketone. In acid, what happens first?", add=["[OH3+]"], drop=["O=C=O"],
                     won_line="The carbon has its H. The oxygen shared a lone pair, so it carries a plus."),
                Step("proton_transfer", DEPROT, "Water takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The ketone is neutral, and H₃O⁺ is back.",
                     "Step 3 · How does the O⁺ lose its charge?"),
            ],
        ),
    ]


def _unit9_halogen(Entry, Step, Mistake):
    take = "([CX4;!$(C-[#0]):9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])"
    onto = "([O-:1]-[C:2]=[C:3].[I:4]-[I:5])>>([O+0:1]=[C:2]-[C:3]-[I:4].[I-:5])"
    halo = "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to one I of I₂. The I-I pair leaves with iodide."
    rounds = []
    for n, (cap, q, won_h, won_i) in enumerate([
        (f"Hydroxide {CAP_ENOLATE}", "Hydroxide is a base. What does it do to the ketone?", WON_ENOLATE,
         "One I is on. It pulls electrons away, so the next H comes off more easily."),
        ("Hydroxide takes a second H. The I pulls electrons away, so this H comes off faster. The C-H pair becomes the C=C, and the pi pair moves to O.",
         "The I made the next H more acidic. What does hydroxide do now?", "That is the enolate again, with one I on its carbon.",
         "Two I atoms are on, so the last H comes off faster still."),
        ("Hydroxide takes the last H on that carbon. The C-H pair becomes the C=C, and the pi pair moves to oxygen.",
         "One H is left on that carbon. What does hydroxide do?", "The enolate once more, with two I atoms on its carbon.",
         "The carbon holds three I atoms and no H, so no more enolate can form."),
    ]):
        first = n == 0
        rounds += [
            Step("proton_transfer", take, cap, f"Step {2 * n + 1} · {q}", won_line=won_h, add=[] if first else ["[OH-]"], drop=[] if first else ["[I-]"]),
            Step("nucleophilic_attack", onto, halo, f"Step {2 * n + 2} · {'I₂ is added. How does the enolate react with it?' if first else 'More I₂ is there. What does the enolate do?'}",
                 won_line=won_i, add=["II"], drop=["O"]),
        ]
    return [
        Entry(
            id="alpha-bromination-acetone-acid", name="α-Bromination in acid", long_name="A ketone swaps one α H for Br, through its enol",
            family="alpha-halogenation", unit=9, title="Acetone and Br₂ in acid",
            brief="Four steps: make the enol, then add bromine.",
            reactants=["CC(C)=O", "[OH3+]"], reagent_label="Br₂, H₃O⁺", conditions="Br₂, H₃O⁺ (cat.)",
            source_ref=f"{MOC}, keto-enol tautomerism: key points (2022)",
            success_line="The enol's C=C gave its pair to Br₂. The new Br pulls electrons away, so the next enol forms more slowly and it stops at one Br.",
            product_ref=None, catalogue="9.3", fed=["CC(C)=O", "BrBr"], pathway_nodes=["u9-halo-acid"],
            trunk=[
                Step("proton_transfer", W.protonate_carbonyl().smarts,
                     "Acetone's oxygen uses a lone pair to take H⁺ from H₃O⁺. The new O⁺ pulls electrons toward it, so an H on the next carbon comes off more easily.",
                     "Step 1 · The acid is the catalyst. What does it do to the ketone first?", won_line="The O⁺ pulls electrons away from the carbons around it."),
                Step("proton_transfer", W.ENOL_ACID[1].smarts,
                     "Water takes an H from the CH₃ next door. The C-H pair becomes the C=C, and the C=O pi pair moves onto the O⁺, which cancels its plus.",
                     "Step 2 · How does the enol's C=C form?", won_line="That is the enol. Its C=C is electron-rich."),
                Step("nucleophilic_attack", "([O+0:1](-[#1:9])-[C:2]=[C:3].[Br:4]-[Br:5])>>([O+:1](-[#1:9])=[C:2]-[C:3]-[Br:4].[Br-:5])",
                     "The enol's oxygen pushes a lone pair down to make C=O⁺, and the C=C pair bonds to one Br. The Br-Br pair leaves with bromide.",
                     "Step 3 · Bromine is added. How does the enol react with it?", add=["BrBr"], won_line="The Br is on the α carbon. The oxygen shared a lone pair, so it carries a plus."),
                Step("proton_transfer", "([O+;$([O+]=[#6]):1]-[#1:2].[Br-:3])>>([O+0:1].[#1:2]-[Br+0:3])",
                     "Bromide takes H⁺ with a lone pair, and the O-H pair drops onto the O⁺. The ketone is neutral, with one Br next to its C=O.",
                     "Step 4 · How does the O⁺ lose its charge?"),
            ],
        ),
        Entry(
            id="haloform-acetophenone-iodine", name="Haloform reaction", long_name="A methyl ketone, I₂ and base make a carboxylate and CHI₃",
            family="haloform", unit=9, title="Acetophenone, I₂ and hydroxide",
            brief="Nine steps: put on three I atoms, then break the C-C bond.",
            reactants=["[9*]C(C)=O", "[OH-]"], reagent_label="I₂, NaOH", conditions="I₂, NaOH (excess)",
            source_ref=f"{MOC}, haloform reaction of methyl ketones (2020)",
            success_line="Three I atoms made CI₃⁻ stable enough to leave. The methyl ketone became a carboxylate, and CHI₃ is the yellow solid you see.",
            product_ref=None, catalogue="9.4", pathway_nodes=["u9-haloform", "u9-halo-base"],
            trunk=rounds + [
                Step("nucleophilic_attack", f"({C_O}.[O-:3]-[#1:4])>>([C:1](-[O+0:3]-[#1:4])-[O-:2])",
                     "Hydroxide gives a lone pair to the electron-poor C=O carbon. Carbon can't hold more than 8 electrons, so the pi pair moves to oxygen.",
                     "Step 7 · There is no H left to take. What does hydroxide attack instead?", add=["[OH-]"], drop=["[I-]"],
                     won_line="The C=O carbon now holds an O⁻, an OH and a CI₃."),
                Step("leaving_group_departure", "([O-:1]-[C:2](-[O+0:3]-[#1:4])-[C:5](-[I:6])(-[I:7])-[I:8])>>([O+0:1]=[C:2]-[O+0:3]-[#1:4].[C-:5](-[I:6])(-[I:7])-[I:8])",
                     "The O⁻ gives a lone pair to make C=O again. Carbon can't hold more than 8 electrons, so the C-C pair leaves with CI₃⁻.",
                     "Step 8 · The intermediate does not last. What happens next?", won_line="Three I atoms pull on the minus, so carbon can leave with the pair."),
                Step("proton_transfer", "([O+0:1](-[#1:2])-[C:3]=[O:4].[C-:5])>>([O-:1]-[C:3]=[O:4].[C+0:5]-[#1:2])",
                     "CI₃⁻ gives its lone pair to the acid's H, and the O-H pair stays on oxygen. That leaves a carboxylate and CHI₃.",
                     "Step 9 · A carboxylic acid and CI₃⁻ are in the same flask. What happens?"),
            ],
        ),
    ]


def _unit9_aldol(Entry, Step, Mistake):
    src = f"{MOC}, aldol addition and condensation (2022)"
    openstax = "OpenStax Organic Chemistry, 23.{}; " + src
    return [
        Entry(
            id="aldol-acetaldehyde", name="Aldol addition", long_name="One aldehyde's enolate adds to another's C=O",
            family="aldol", unit=9, title="Acetaldehyde, twice, with hydroxide",
            brief="Three steps. Push each one; the next waits until you draw it.",
            reactants=["CC=O", "CC=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, H₂O, cold",
            source_ref=openstax.format("1 (the aldol reaction)"),
            success_line="One aldehyde became an enolate, and its carbon gave a pair to the other's C=O carbon. The product holds an OH and a C=O, an aldol.",
            product_ref=None, catalogue="9.5", pathway_nodes=["u9-aldol"],
            trunk=_aldol_steps(Step, "Hydroxide is a base. What does it do to one acetaldehyde?", "How does the enolate react with the second acetaldehyde?", "the second acetaldehyde"),
        ),
        Entry(
            id="aldol-condensation-acetaldehyde", name="Aldol condensation", long_name="An aldol addition, then water leaves",
            family="aldol", unit=9, title="Acetaldehyde, twice, with hydroxide and heat",
            brief="Five steps: an aldol addition, then two more to lose water.",
            reactants=["CC=O", "CC=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, H₂O, heat",
            source_ref=openstax.format("3 (dehydration of aldol products)"),
            success_line="After the aldol, hydroxide took the H between C=O and C-OH, and the OH left. The new C=C is conjugated with C=O.",
            product_ref=None, catalogue="9.6", pathway_nodes=["u9-aldol-cond"],
            trunk=_aldol_steps(Step, "Hydroxide is a base. What does it do to one acetaldehyde?", "How does the enolate react with the second acetaldehyde?", "the second acetaldehyde", True),
        ),
        Entry(
            id="crossed-aldol-acetone-benzaldehyde", name="Crossed aldol", long_name="Two different partners, one with no α hydrogen",
            family="aldol", unit=9, title="Acetone and benzaldehyde with hydroxide",
            brief="Five steps. Only one of these partners can make an enolate.",
            reactants=["CC(C)=O", "[9*]C=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, H₂O, heat", source_ref=src,
            success_line="Benzaldehyde has no H on a carbon next to C=O, so it can only take electrons. That is why one main product forms.",
            product_ref=None, catalogue="9.7", pathway_nodes=["u9-crossed"],
            trunk=_aldol_steps(Step, "Hydroxide is a base. Which partner can it turn into an enolate?", "How does the enolate react with benzaldehyde?", "benzaldehyde", True),
        ),
        Entry(
            id="intramolecular-aldol-hexanedione", name="Intramolecular aldol", long_name="An aldol condensation inside one molecule closes a ring",
            family="aldol", unit=9, title="2,5-Hexanedione with hydroxide",
            brief="Five steps. Both C=O groups are on one chain.",
            reactants=["CC(=O)CCC(C)=O", "[OH-]"], reagent_label="NaOH", conditions="NaOH, H₂O, heat", source_ref=src,
            success_line="The end carbon reached the other C=O, which closed a five-membered ring. Then water left, giving a conjugated ring ketone.",
            product_ref=None, catalogue="9.8", pathway_nodes=["u9-intra"],
            trunk=[
                Step("proton_transfer", "([CH3:9](-[#1:10])-[C:1]=[O+0:2].[O-:8]-[#1:6])>>([C:9]=[C:1]-[O-:2].[#1:10]-[O+0:8]-[#1:6])",
                     "Hydroxide takes an H from an end CH₃. The C-H pair becomes the C=C, and the pi pair moves to oxygen, which holds the minus.",
                     "Step 1 · A five-membered ring is the goal. Which H does hydroxide take?",
                     won_line="The carbon that lost the H and the other C=O carbon are atoms 1 and 5, so a bond between them closes a five-membered ring."),
                Step("ring_closure", "([O-:1]-[C:2]=[CH2:3].[C;!$(C=[#6]):4]=[O+0:5])>>([O+0:1]=[C:2]-[C:3]-[C:4]-[O-:5])",
                     "The O⁻ pushes a pair down to C=O, and the C=C pair bonds to the other electron-poor C=O carbon. Its pi pair moves to O, and a ring closes.",
                     "Step 2 · How does the enolate close the ring?", won_line="The ring is closed. The old C=O oxygen holds the extra pair as O⁻."),
                *_aldol_steps(Step, "", "", "", True)[2:],
            ],
        ),
    ]


def _unit12(Entry, Step, Mistake):
    sigma = f"{MOC}, the Cope and Claisen rearrangements (2017)"
    return [
        Entry(
            id="electrocyclic-hexatriene", name="Electrocyclic ring closure", long_name="A triene closes to a ring on heating",
            family="electrocyclic", unit=12, title="1,3,5-Hexatriene, heated",
            brief="One step. Every pair moves at once.",
            reactants=["C=C/C=C\\C=C"], reagent_label="heat", conditions="heat",
            source_ref=f"{MOC}, electrocyclic ring opening and closure, 6 or 8 pi electrons (2020)",
            success_line="Three pi pairs moved round. Two are still pi bonds, one place over, and the third became the C-C bond that closes the ring.",
            product_ref=None, template="[CH2:1]=[CH:2][CH:3]=[CH:4][CH:5]=[CH2:6]>>[C:1]1[C:2]=[C:3][C:4]=[C:5][C:6]1", pathway_nodes=["u12-electro"],
            trunk=[Step("pericyclic_step", "([CH2:1]=[CH:2]-[CH:3]=[CH:4]-[CH:5]=[CH2:6])>>([C:1]1-[C:2]=[C:3]-[C:4]=[C:5]-[C:6]-1)",
                        "Two pi pairs shift one place over. The third makes a new bond between the two end carbons, so the ring closes.",
                        "Step 1 · The two ends join in one step. Which pairs move, and where?", either_way=True)],
        ),
        Entry(
            id="cope-3-methyl-1-5-hexadiene", name="Cope rearrangement", long_name="A 1,5-diene becomes a more stable 1,5-diene",
            family="cope", unit=12, title="3-Methyl-1,5-hexadiene, heated",
            brief="One step. One C-C bond breaks as another forms.",
            reactants=["C=CC(C)CC=C"], reagent_label="heat", conditions="heat", source_ref=sigma,
            success_line="One C-C bond broke as another formed, and both C=C bonds moved. The new C=C holds the CH₃, so it is more substituted and more stable.",
            product_ref=None, template="[CH2:1]=[CH:2][CH1:3][CH2:4][CH:5]=[CH2:6]>>[C:3]=[C:2][C:1][C:6][C:5]=[C:4]", pathway_nodes=["u12-cope"],
            trunk=[Step("pericyclic_step", "([CH2:1]=[CH:2]-[CX4;H1:3]-[CX4;H2:4]-[CH:5]=[CH2:6])>>([C:3]=[C:2]-[C:1]-[C:6]-[C:5]=[C:4])",
                        "The bond in the middle breaks as the two end carbons join. Both pi pairs shift, so each C=C sits one place over.",
                        "Step 1 · Six carbons sit in a ring shape. Which three pairs move?", either_way=True)],
        ),
        Entry(
            id="claisen-rearrangement-allyl-vinyl-ether", name="Claisen rearrangement", long_name="An allyl vinyl ether becomes a carbonyl compound",
            family="claisen-rearrangement", unit=12, title="Allyl vinyl ether, heated",
            brief="One step. A C-O bond breaks as a C-C bond forms.",
            reactants=["C=COCC=C"], reagent_label="heat", conditions="heat", source_ref=sigma,
            success_line="The C-O bond broke as a C-C bond formed. The new C=O is much stronger than the C=C it replaced, so this runs one way.",
            product_ref=None, template="[CH2:1]=[CH:2][O:3][CH2:4][CH:5]=[CH2:6]>>[O:3]=[C:2][C:1][C:6][C:5]=[C:4]", pathway_nodes=["u12-claisen"],
            trunk=[Step("pericyclic_step", "([CH2:1]=[CH:2]-[O+0:3]-[CX4;H2:4]-[CH:5]=[CH2:6])>>([O+0:3]=[C:2]-[C:1]-[C:6]-[C:5]=[C:4])",
                        "The C-O bond breaks as the two end carbons join. Both pi pairs shift, which leaves a C=O and a C=C.",
                        "Step 1 · Six atoms sit in a ring shape. Which three pairs move?", either_way=True)],
        ),
    ]


def place(entries, Entry, Step, Mistake) -> None:
    """Sets the new entries into the list where the course meets them, beside the ones already there."""
    def put(before: str, new: list) -> None:
        at = next(k for k, e in enumerate(entries) if e.id == before)
        entries[at:at] = new

    kit = (Entry, Step, Mistake)
    put("cyanohydrin-acetone", _unit7(*kit) + _hydrate_base(*kit))
    put("fischer-esterification-acetic-acid-ethanol", _baeyer_villiger(*kit) + _unit8_acyl(*kit))
    put("enol-acetone-acid", _unit8_metals(*kit))
    put("enolate-alkylation-cyclohexanone", _unit9_halogen(*kit))
    put("claisen-ethyl-acetate", _unit9_aldol(*kit))
    entries += _unit1(*kit) + _unit12(*kit)


def held(Entry, from_wheel) -> list:
    """Imine and enamine formation run clean, but the catalogue lists which step comes first as an open question (D6:
    the amine attacks, or acid protonates the C=O). These follow the wheel's order, acid first, until a chemist picks."""
    prompts = ["The acid is the catalyst. What does it do to the ketone first?", "How does the amine react with the protonated ketone?",
               "How does the N⁺ lose its charge?", "Water has to leave. Where does H⁺ go to make that possible?", "How does water leave?"]
    out = []
    for eid, name, amine, row, nodes, enamine, last in [
        ("imine-cyclohexanone-methylamine", "Imine formation", "CN", "7.15", ["u7-imine"], False, "How does the N⁺ lose its charge?"),
        ("enamine-cyclohexanone-pyrrolidine", "Enamine formation", "C1CCNC1", "7.16", ["u7-enamine"], True, "This N⁺ holds no H. Which H comes off instead?"),
    ]:
        start, steps = W.amine_route(amine, "#6", enamine, False)
        out.append(Entry(
            id=eid, name=name, long_name="An amine adds to a ketone and water leaves", family="imine", unit=7, title=name,
            brief="Six steps.", reactants=["O=C1CCCCC1", *start], reagent_label="amine", conditions="pH 4 to 5",
            source_ref=f"{MOC}, imine formation (2022)", success_line="The amine added and water left.", product_ref=None, catalogue=row,
            pathway_nodes=nodes, review="unsure", trunk=from_wheel(steps, prompts + [last], [None] * 6)))
    return out
