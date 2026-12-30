"""
Unit 8 guidebook drawings, derived with RDKit.

    python scripts/guide_u8.py          writes src/game/guide/u8Guide.figures.ts
    python scripts/guide_u8.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 8 lesson in the
guidebook. Each starting material is a SMILES; each product is MADE from it by
an RDKit reaction template (acyl substitution, reduction, decarboxylation...),
the same graph edits scripts/u8_pools.py derives its answers with. Every drawn
structure carries the name the Unit 8 pool uses for it, and OPSIN must read
that name back as exactly the drawing, so the guide shows the pool's own
answer. A mismatch stops the script and nothing is written.

WHAT IT DOES NOT OWN. The words: src/game/guide/u8Guide.ts, where every line
quotes a Unit 8 pool entry word for word (test/guideU8.test.ts holds that).
The drawing rules are Unit 1's (guide_u1.py, through guide_kit.py).

Every example is a draft (placeholder: true) until the owner signs it off.
"""
from __future__ import annotations

import sys

from guide_kit import RES, draw, forms, held, show_pairs, PLUS, arrow, focus, header, mol, named, only, react, run
from rdkit import Chem

# An acyl carbon with its leaving group L: C(=O)-L.
ACID = "[CX3:1](=[OX1:2])-[OX2H1]"
ACYL_CL = "[CX3:1](=[OX1:2])-Cl"
METHYL_ESTER = "[CX3:1](=[OX1:2])-[OX2]-[CH3]"
# A ketone C=O: the carbon has two carbon neighbours.
KETONE = "[CX3;$(C([#6])[#6]):1]=[OX1:2]"
ALCOHOL = "[OX2H1:3]-[#6:4]"

# What each example colours: the acyl group's new partner and the bond to it.
NEW_O = ("[CX3:1](=O)-[OX2:2]-[#6]",)
NEW_N = ("[CX3:1](=O)-[#7:2]",)
NEW_CH3 = ("[CX3:1](=O)-[CH3:2]",)


def substitute(acyl: str, leaving: str, nu: str, *partner: str) -> str:
    """Acyl substitution: `leaving` goes, `nu` takes its place, C=O stays.
    `partner` is the reactant the nucleophile comes from, when it is drawn."""
    return only(react(f"{leaving}{'.' + ALCOHOL if partner else ''}>>[C:1](=[O:2])-{nu}", acyl, *partner))


def build() -> dict:
    ex: dict[str, dict] = {}
    acetyl_cl = "CC(=O)Cl"
    ethanol = "CCO"

    # NEW 1 Dec (UNIT-8-PLAN): the acidity, naming and route lessons, each the plan's worked example.
    butanoic = "CCCC(=O)O"
    ex["u8-acidity"] = {
        "caption": "NaHCO₃ takes the acid's proton, because carbonic acid is the weaker acid. Butanoate is a salt, so it moves into the water. Butan-1-ol keeps its proton and stays in the ether.",
        "panels": [
            named(butanoic, "Butanoic acid"), arrow("NaHCO₃(aq)"), focus(named(only(react(f"{ACID}>>[C:1](=[O:2])[O-]", butanoic)), "Butanoate", hi=("C(=O)[O-]",))),
            {"kind": "break"},
            named("CCCCO", "Butan-1-ol"), arrow("NaHCO₃(aq)"), focus(named("CCCCO", "Butan-1-ol", note="stays in ether")),
        ],
    }
    ex["u8-naming"] = {
        "caption": "Two words make an ester. Methyl is the group on the O. 3-Methylbutanoate is the acid part, four carbons counted from the C=O carbon with a methyl on C3.",
        "panels": [focus(named("COC(=O)CC(C)C", "Methyl 3-methylbutanoate", hi=("[CH3]-O-C(=O)",)))],
    }
    bromide = "BrC1CCCCC1"
    cyc_acid = only(react("[CX4:1]-Br>>[C:1]-C(=O)O", bromide))
    cyc_cl = substitute(cyc_acid, ACID, "Cl")
    ex["u8-synthesis"] = {
        "caption": "Count carbons: six become eight. CO₂ on the Grignard adds one, SOCl₂ climbs to the acyl chloride, and the cuprate adds the methyl and stops at the ketone.",
        "panels": [
            named(bromide, "Bromocyclohexane"), arrow("1. Mg, ether", "2. CO₂ 3. H₃O⁺"), focus(named(cyc_acid, "Cyclohexanecarboxylic acid", hi=("[#6;R:1]-[C:2](=[O:3])[O:4]",))),
            {"kind": "break"},
            named(cyc_acid, "Cyclohexanecarboxylic acid"), arrow("1. SOCl₂", "2. (CH₃)₂CuLi"), focus(named(substitute(cyc_cl, ACYL_CL, "C"), "1-Cyclohexylethan-1-one", hi=NEW_CH3)),
        ],
    }

    # STAGE A: the ladder and the mechanism.
    ethyl_acetate = substitute(acetyl_cl, ACYL_CL, "[O:3]-[#6:4]", ethanol)
    ex["u8-ladder"] = {
        "caption": "Acyl chloride to ester is a step down the ladder, so ethanol alone does it. Uphill would need an activating reagent.",
        "panels": [named(acetyl_cl, "Acetyl chloride"), PLUS, named(ethanol, "Ethanol"), arrow("no activator"), focus(named(ethyl_acetate, "Ethyl acetate", hi=NEW_O))],
    }
    tetrahedral = only(react(f"{ACYL_CL}>>[C:1](-[O-:2])(-Cl)-O-C", acetyl_cl))
    methyl_acetate = only(react("[C:1](-[O-:2])(-Cl)-[O:3]>>[C:1](=[O+0:2])-[O:3]", tetrahedral))
    ex["u8-tetrahedral"] = {
        "caption": "Methoxide adds and the carbon goes tetrahedral, still holding Cl. The C=O reforms and pushes chloride out: add, then eliminate.",
        "panels": [
            named(acetyl_cl, "Acetyl chloride"), arrow("CH₃O⁻"), focus(mol(tetrahedral, "Tetrahedral intermediate", hi=("[O-:3][CX4:1]([Cl])-[OX2:2]",))),
            {"kind": "break"},
            mol(tetrahedral, "Tetrahedral intermediate"), arrow("−Cl⁻"), focus(named(methyl_acetate, "Methyl acetate", hi=NEW_O)),
        ],
    }
    ex["u8-to-acylcl"] = {
        "caption": "SOCl₂ swaps the acid's OH for Cl and the C=O stays: a climb to the top rung. SO₂ and HCl leave as gases.",
        "panels": [named("CCCC(=O)O", "Butanoic acid"), arrow("SOCl₂"), focus(named(substitute("CCCC(=O)O", ACID, "Cl"), "Butanoyl chloride", hi=("C(=O)Cl",)))],
    }
    ex["u8-hvz"] = {
        "caption": "HVZ puts one Br on the alpha carbon, next to the C=O, and the acid comes back on workup.",
        "panels": [
            named("CCC(=O)O", "Propanoic acid"), arrow("Br₂, PBr₃", "then H₂O"),
            focus(named(only(react("[C;!H0:5]-[CX3:1](=[OX1:2])-[OX2H1:3]>>[C:5](-Br)-[C:1](=[O:2])-[O:3]", "CCC(=O)O")), "2-Bromopropanoic acid", hi=("[#6]-Br",))),
        ],
    }
    succinic = "O=C(O)CCC(=O)O"
    anhydride = only(react("[OH]-[C:1](=[O:2])-[C:3]-[C:4]-[C:5](=[O:6])-[OH:7]>>[C:1]1(=[O:2])-[C:3]-[C:4]-[C:5](=[O:6])-[O:7]-1", succinic))
    ex["u8-to-anhydride"] = {
        "caption": "Heat a 1,4-diacid and one OH attacks the other acid's carbon: water leaves and a five-membered cyclic anhydride closes.",
        "panels": [named(succinic, "Butanedioic acid"), arrow("heat", "−H₂O"), focus(named(anhydride, "Oxolane-2,5-dione", hi=("C(=O)OC(=O)",)))],
    }

    # STAGE B: making and breaking esters and amides.
    ex["u8-fischer"] = {
        "caption": "Fischer: acid plus alcohol with an acid catalyst gives ester plus water, an equilibrium driven by excess alcohol or removing water.",
        "panels": [named("CC(=O)O", "Acetic acid"), PLUS, named(ethanol, "Ethanol"), arrow("H₂SO₄"), focus(named(substitute("CC(=O)O", ACID, "[O:3]-[#6:4]", ethanol), "Ethyl acetate", hi=NEW_O))],
    }
    ex["u8-steglich"] = {
        "caption": "Steglich is mild: DCC and DMAP make the ester with no strong acid, so even a bulky tertiary alcohol works.",
        "panels": [named("CC(=O)O", "Acetic acid"), PLUS, named("CC(C)(C)O", "2-Methylpropan-2-ol"), arrow("DCC, DMAP"), focus(named(substitute("CC(=O)O", ACID, "[O:3]-[#6:4]", "CC(C)(C)O"), "tert-Butyl acetate", hi=NEW_O))],
    }
    ex["u8-diazomethane"] = {
        "caption": "Diazomethane turns an acid into its methyl ester, and the only byproduct is N₂ gas.",
        "panels": [named("O=C(O)c1ccccc1", "Benzoic acid"), arrow("CH₂N₂", "−N₂"), focus(named(substitute("O=C(O)c1ccccc1", ACID, "O-C"), "Methyl benzoate", hi=("[#6;R]-C(=O)-O-[CH3]",)))],
    }
    ex["u8-acylcl-all"] = {
        "caption": "An acyl chloride makes every lower derivative: water gives the acid, an alcohol the ester, ammonia the amide.",
        "panels": [
            named(acetyl_cl, "Acetyl chloride"), arrow("H₂O"), focus(named(substitute(acetyl_cl, ACYL_CL, "O"), "Acetic acid")),
            {"kind": "break"},
            named(acetyl_cl, "Acetyl chloride"), arrow("CH₃CH₂OH"), focus(named(substitute(acetyl_cl, ACYL_CL, "O-C-C"), "Ethyl acetate", hi=NEW_O)),
            {"kind": "break"},
            named(acetyl_cl, "Acetyl chloride"), arrow("2 NH₃"), focus(named(substitute(acetyl_cl, ACYL_CL, "N"), "Acetamide", hi=NEW_N)),
        ],
    }
    ac2o = "CC(=O)OC(C)=O"
    opened = "[CX3:1](=[OX1:2])-[OX2:3]-[CX3:4]=[OX1:5].[OX2H1:6]-[CH3:7]>>[C:1](=[O:2])-[O:6]-[C:7].[O:3]-[C:4]=[O:5]"
    ex["u8-anhydride"] = {
        "caption": "Methanol attacks one acyl carbon of the anhydride. The other half leaves and ends as acetic acid: one acyl group is wasted.",
        "panels": [
            named(ac2o, "Acetic anhydride"), PLUS, named("CO", "Methanol"), arrow("no catalyst needed"),
            focus(named(only(react(opened, ac2o, "CO")), "Methyl acetate", hi=NEW_O)), PLUS,
            focus(named(only(react(opened, ac2o, "CO", product=1)), "Acetic acid")),
        ],
    }
    benzoate = substitute("COC(=O)c1ccccc1", METHYL_ESTER, "[O-]")
    ex["u8-hydrolysis"] = {
        "caption": "Hydroxide swaps OCH₃ for OH, then base takes the acid's proton at once: saponification ends at the carboxylate, the bottom rung.",
        "panels": [named("COC(=O)c1ccccc1", "Methyl benzoate"), arrow("NaOH, H₂O", "heat"), focus(named(benzoate, "Benzoate", hi=("C(=O)[O-]",)))],
    }
    ex["u8-transester"] = {
        "caption": "Ethanol's O replaces methanol's O on the acyl carbon: same rung, new alkyl group. Excess ethanol pushes it over.",
        "panels": [named("COC(C)=O", "Methyl acetate"), arrow("CH₃CH₂OH (solvent)", "H⁺"), focus(named(substitute("COC(C)=O", METHYL_ESTER, "O-C-C"), "Ethyl acetate", hi=NEW_O)), PLUS, focus(named("CO", "Methanol"))],
    }
    ex["u8-carboxylate-alk"] = {
        "caption": "The carboxylate oxygen attacks CH₃ in an SN2 and iodide leaves: a methyl ester. Methyl and primary halides only.",
        "panels": [
            named(benzoate, "Benzoate"), PLUS, named("CI", "Iodomethane"), arrow("SN2"),
            focus(named(only(react("[CX3:1](=[OX1:2])-[O-:3].[CH3:4]-I>>[C:1](=[O:2])-[O+0:3]-[C:4]", benzoate, "CI")), "Methyl benzoate", hi=("C(=O)-O-[CH3]",))),
        ],
    }
    ex["u8-amide-hyd"] = {
        "caption": "Amides are low on the ladder, so hydrolysis needs a long time in hot acid. Water replaces NH₂ and the acid forms. The N ends as NH₄⁺, because the flask is acidic.",
        "panels": [named("CC(N)=O", "Acetamide"), arrow("H₃O⁺", "heat, a long time"), focus(named(substitute("CC(N)=O", "[CX3:1](=[OX1:2])-[NH2]", "O"), "Acetic acid", hi=("C(=O)[OH]",))), PLUS, named(only(react("[NH3:1]>>[NH4+:1]", "N")), "Ammonium")],
    }
    nitrile = only(react("[CH2:1]-Br>>[C:1]-C#N", "CCCCBr"))
    ex["u8-nitrile"] = {
        "caption": "Cyanide displaces bromide in an SN2, one carbon longer. Heated in acid, the nitrile goes all the way to the carboxylic acid.",
        "panels": [
            named("CCCCBr", "1-Bromobutane"), arrow("NaCN", "SN2"), focus(named(nitrile, "Pentanenitrile", hi=("[CH2:1]-[C:2]#[N:3]",))),
            {"kind": "break"},
            named(nitrile, "Pentanenitrile"), arrow("H₃O⁺", "heat"), focus(named(only(react("[C:1]#N>>[C:1](=O)O", nitrile)), "Pentanoic acid", hi=("C(=O)O",))),
        ],
    }

    # STAGE C: reductions and organometallics.
    amide = "CN(C)C(=O)c1ccccc1"
    ex["u8-lialh4"] = {
        "caption": "LiAlH₄ takes the amide's C=O oxygen away: the carbon becomes CH₂ and keeps the N, so the amide becomes an amine.",
        "panels": [named(amide, "N,N-Dimethylbenzamide"), arrow("1. LiAlH₄", "2. H₂O"), focus(named(only(react("[CX3:1](=[OX1])-[NX3:3]>>[C:1]-[N:3]", amide)), "N,N-Dimethyl-1-phenylmethanamine", hi=("[CH2]-N",)))],
    }
    keto_ester = "COC(=O)CC(C)=O"
    ex["u8-nabh4"] = {
        "caption": "NaBH₄ reduces the ketone to CH-OH and leaves the ester alone.",
        "panels": [named(keto_ester, "Methyl 3-oxobutanoate"), arrow("NaBH₄"), focus(named(only(react(f"{KETONE}>>[C:1]-[O:2]", keto_ester)), "Methyl 3-hydroxybutanoate", hi=("[CX4]-[OH]",)))],
    }
    ex["u8-dibal"] = {
        "caption": "One DIBAL-H at −78 °C adds one hydride and holds there until workup, which releases the aldehyde.",
        "panels": [named("COC(=O)c1ccccc1", "Methyl benzoate"), arrow("1. DIBAL-H, −78 °C", "2. H₂O"), focus(named(only(react(f"{METHYL_ESTER}>>[C:1]=[O:2]", "COC(=O)c1ccccc1")), "Benzaldehyde", hi=("[CH]=O",)))],
    }
    ketone = substitute("COC(C)=O", METHYL_ESTER, "C")
    tertiary = only(react(f"{KETONE}>>[C:1](-C)-[O:2]", ketone))
    ex["u8-organomet"] = {
        "caption": "The first methyl swaps out the OCH₃ to give a ketone, and the ketone takes a second methyl at once: a tertiary alcohol.",
        "panels": [named("COC(C)=O", "Methyl acetate"), arrow("1. excess CH₃MgBr", "2. H₃O⁺"), focus(named(tertiary, "2-Methylpropan-2-ol", hi=("[CX4]-[OH]",)))],
    }
    weinreb = "CON(C)C(=O)c1ccccc1"
    ex["u8-weinreb"] = {
        "caption": "One methyl adds to the Weinreb amide and a chelate holds the intermediate until workup, so the ketone never meets a second Grignard.",
        "panels": [
            named(weinreb, "N-Methoxy-N-methylbenzamide", label="Weinreb amide"), arrow("CH₃MgBr"), held("CC(c1ccccc1)(O[Mg:1]Br)N(C)[O:2]C", "The chelate"),
            {"kind": "break"},
            held("CC(c1ccccc1)(O[Mg:1]Br)N(C)[O:2]C", "The chelate"), arrow("H₃O⁺", "workup"), focus(named(substitute(weinreb, "[CX3:1](=[OX1:2])-N(-C)-O-C", "C"), "1-Phenylethan-1-one", hi=NEW_CH3)),
        ],
    }
    butanoyl = "CCCC(=O)Cl"
    gilman = substitute(butanoyl, ACYL_CL, "C")
    overshoot = only(react(f"{KETONE}>>[C:1](-C)-[O:2]", gilman))
    ex["u8-gilman"] = {
        "caption": "A cuprate adds one methyl and stops at the ketone. Excess Grignard overshoots: it adds again and gives the tertiary alcohol.",
        "panels": [
            named(butanoyl, "Butanoyl chloride"), arrow("(CH₃)₂CuLi"), focus(named(gilman, "Pentan-2-one", hi=NEW_CH3)),
            {"kind": "break"},
            named(butanoyl, "Butanoyl chloride"), arrow("1. excess CH₃MgBr", "2. H₃O⁺"), focus(named(overshoot, "2-Methylpentan-2-ol", hi=("[OH:3]-[CX4:1]-[CH3:2]",))),
        ],
    }

    # STAGE D: losing CO2.
    keto_acid = "CC(=O)CC(=O)O"
    # The CO2H's H lands on the ketone O as the C-C bond breaks, so the enol comes first.
    DECARB_ENOL = only(react("[CX3:1](=[OX1:2])-[C:3]-C(=O)[OH]>>[C:1](-[O:2])=[C:3]", keto_acid))
    ex["u8-decarb"] = {
        "caption": "The CO₂H sits beta to the ketone C=O, so on gentle warming it leaves as CO₂ through a six-membered path. The enol settles as the ketone.",
        "panels": [
            named(keto_acid, "3-Oxobutanoic acid"), arrow("warm", "−CO₂"), named(DECARB_ENOL, "Prop-1-en-2-ol", label="The enol", hi=("C=C[OH]",)),
            {"kind": "break"},
            named(DECARB_ENOL, "Prop-1-en-2-ol", label="The enol"), arrow("H⁺ moves to C"), focus(named(only(react("[CX3:1](=[OX1:2])-[C:3]-C(=O)[OH]>>[C:1](=[O:2])-[C:3]", keto_acid)), "Propan-2-one", hi=("C=O",))),
        ],
    }
    propanoate = "CCC(=O)[O-]"
    ex["u8-kolbe-e"] = {
        "caption": "Each propanoate loses CO₂ at the anode to give an ethyl radical, and two ethyls join: butane.",
        "panels": [named(propanoate, "Propanoate"), arrow("electrolysis", "−2 CO₂"), focus(named(only(react("[C:1]-C(=O)[O-].[C:2]-C(=O)[O-]>>[C:1]-[C:2]", propanoate, propanoate)), "Butane"))],
    }
    ex["u8-hunsdiecker"] = {
        "caption": "The carboxyl carbon leaves as CO₂ and Br goes where it was: one carbon shorter.",
        "panels": [named("CCCC(=O)[O-]", "Butanoate"), arrow("Ag⁺ salt, Br₂", "−CO₂, −AgBr"), focus(named(only(react("[C:1]-C(=O)[O-]>>[C:1]-Br", "CCCC(=O)[O-]")), "1-Bromopropane", hi=("[#6]-Br",)))],
    }
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    brk = {"kind": "break"}
    acetate, count = "CC(=O)[O-]", []

    def one_o(m: Chem.Mol, atom: Chem.Atom) -> str:
        count.append(atom.GetIdx())
        return "Acetate, − on one O" if len(count) == 1 else "− on the other O"

    draw(ex, "u8-acidity", "bases", *forms(acetate, one_o), brk, named("CC[O-]", "Ethoxide", "− stays on one O"))
    draw(ex, "u8-ladder", "rungs", named("CC(=O)Cl", "Acetyl chloride", "top"), brk, named("CC(=O)OC(C)=O", "Acetic anhydride"), brk,
         named("CC(=O)OCC", "Ethyl acetate"), brk, named("CC(N)=O", "Acetamide"))
    draw(ex, "u8-naming", "locant", focus(named("CCC(=O)NC", "N-Methylpropanamide", hi=("N-[CH3]",))))
    draw(ex, "u8-naming", "count", focus(named("CC(C)CC(=O)O", "3-Methylbutanoic acid", hi=("C(=O)O",))))
    acyl_br = "CCC(=O)Br"
    enol = only(react("[C;!H0:1]-[CX3:2]=[OX1:3]>>[C:1]=[C:2]-[O:3]", acyl_br))
    draw(ex, "u8-hvz", "enol", mol(enol, "Enol of the acyl bromide", hi=("C=C[OH]",)), arrow("Br₂"), focus(named("CC(Br)C(=O)Br", "2-Bromopropanoyl bromide", hi=("[CX4]-Br",))))
    draw(ex, "u8-hvz", "amino", named("CC(Br)C(=O)O", "2-Bromopropanoic acid"), arrow("excess NH₃"), focus(named(only(react("[CX4:1]-Br>>[C:1]-N", "CC(Br)C(=O)O")), "2-Aminopropanoic acid", label="Alanine", hi=("[CX4]-[NH2]",))))
    joined = only(react(f"{ACYL_CL}.[O-:3]-[CX3:4]=[OX1:5]>>[C:1](=[O:2])-[O+0:3]-[C:4]=[O:5]", "CC(=O)Cl", acetate))
    draw(ex, "u8-to-anhydride", "salt", named(acetate, "Acetate"), PLUS, named("CC(=O)Cl", "Acetyl chloride"), arrow("−Cl⁻"), focus(named(joined, "Acetic anhydride", hi=("C(=O)OC(=O)",))))
    # The same swap with oxalyl chloride. The atoms on both sides must match: CO, CO2 and HCl leave.
    count = lambda *s: sorted(a.GetSymbol() for x in s for a in Chem.AddHs(Chem.MolFromSmiles(x)).GetAtoms())  # noqa: E731
    oxalyl, made = "O=C(Cl)C(=O)Cl", substitute("CCCC(=O)O", ACID, "Cl")
    assert count("CCCC(=O)O", oxalyl) == count(made, "[C-]#[O+]", "O=C=O", "Cl")
    draw(ex, "u8-to-acylcl", "oxalyl", named("CCCC(=O)O", "Butanoic acid"), PLUS, named(oxalyl, "Oxalyl chloride"), arrow("−CO, −CO₂", "−HCl"), focus(named(made, "Butanoyl chloride", hi=("C(=O)Cl",))))
    draw(ex, "u8-acylcl-all", "secondary", named("CC(=O)Cl", "Acetyl chloride"), PLUS, show_pairs(named("CCNCC", "N-Ethylethanamine", label="Diethylamine, 2 equiv"), "[#7]"), arrow("−HCl"),
         focus(named(substitute("CC(=O)Cl", ACYL_CL, "N(CC)CC"), "N,N-Diethylacetamide", hi=NEW_N)))
    half = only(react("[CX3;R:1](=[OX1:2])-[OX2;R:3].[OH:4]-[CH3:5]>>([C:1](=[O:2])-[O:4]-[C:5].[O:3])", "O=C1CCC(=O)O1", "CO"))
    draw(ex, "u8-anhydride", "cyclic", named("O=C1CCC(=O)O1", "Oxolane-2,5-dione"), PLUS, named("CO", "Methanol"), arrow("opens"), focus(named(half, "4-Methoxy-4-oxobutanoic acid", label="Ester one end, acid the other")))
    lactone = only(react("[OH:1]-[CH2:2]-[C:3]-[C:4]-[C:5]-[C:6](=[O:7])-[OH]>>[O:1]1-[C:2]-[C:3]-[C:4]-[C:5]-[C:6]1=[O:7]", "OCCCCC(=O)O"))
    draw(ex, "u8-fischer", "lactone", named("OCCCCC(=O)O", "5-Hydroxypentanoic acid"), arrow("H⁺", "−H₂O"), focus(named(lactone, "Oxan-2-one", label="A lactone", hi=("C(=O)-[O;R]",))))
    draw(ex, "u8-carboxylate-alk", "lactone", named("O=C([O-])CCCCBr", "5-Bromopentanoate"), arrow("−Br⁻"), focus(named(lactone, "Oxan-2-one", label="A lactone", hi=("[O;R]-[CH2]",))))
    draw(ex, "u8-hydrolysis", "lactone", named(lactone, "Oxan-2-one"), arrow("NaOH"), focus(named(only(react("[CX3;R:1](=[OX1:2])-[OX2;R:3]>>([C:1](=[O:2])-[O-].[O:3])", lactone)), "5-Hydroxypentanoate", hi=("C(=O)[O-]",))))
    diazo, benzoic = "C=[N+]=[N-]", "O=C(O)c1ccccc1"
    draw(ex, "u8-diazomethane", "steps", named(benzoic, "Benzoic acid"), PLUS, mol(diazo, "Diazomethane"), arrow("H⁺ moves"), named("O=C([O-])c1ccccc1", "Benzoate"), PLUS, mol("C[N+]#N", "Methyldiazonium"), brk,
         show_pairs(named("O=C([O-])c1ccccc1", "Benzoate"), "[O-]"), PLUS, mol("C[N+]#N", "Methyldiazonium"), arrow("−N₂"), focus(named("COC(=O)c1ccccc1", "Methyl benzoate", hi=("O-[CH3]",))))
    peptide = "NCC(=O)NCC(=O)O"
    split = react("[CX3:1](=[OX1:2])-[NH:3]>>([C:1](=[O:2])-O.[N:3])", peptide)
    pieces = sorted(set(only(split).split(".")))
    assert pieces == ["NCC(=O)O"], pieces
    draw(ex, "u8-amide-hyd", "peptide", named(peptide, "2-(2-aminoacetamido)acetic acid", label="Glycylglycine", hi=("[CH2]C(=O)[NH:1]", "[C:1](=O)[NH]",)), arrow("H₃O⁺", "heat"), focus(named("[NH3+]CC(=O)O", "Carboxymethanaminium", label="Glycine as its salt, two")))
    draw(ex, "u8-amide-hyd", "lactam", named("O=C1CCCN1", "Pyrrolidin-2-one", label="A lactam"), arrow("NaOH", "heat"), focus(named(only(react("[CX3;R:1](=[OX1:2])-[N;R:3]>>([C:1](=[O:2])-[O-].[N:3])", "O=C1CCCN1")), "4-Aminobutanoate", hi=("[NH2]",))))
    nitrile = "CCCCC#N"
    amide = only(react("[C:1]#[N:2]>>[C:1](=O)-[N:2]", nitrile))
    draw(ex, "u8-nitrile", "halfway", named(nitrile, "Pentanenitrile"), arrow("H₂O", "H⁺, heat"), named(amide, "Pentanamide", hi=("C(=O)[NH2]",)), brk, named(amide, "Pentanamide"), arrow("H₂O", "H⁺, heat"), focus(named("CCCCC(=O)O", "Pentanoic acid", hi=("C(=O)O",))))
    imine_ion = only(react("[C:1]#[N:2]>>[C:1](-C)=[N-:2]", nitrile))
    draw(ex, "u8-nitrile", "grignard", named(nitrile, "Pentanenitrile"), arrow("CH₃MgBr"), mol(imine_ion, "Imine anion", hi=("C=[N-]",)), brk, mol(imine_ion, "Imine anion"), arrow("H₃O⁺"),
         focus(named(only(react("[C:1]=[N-]>>[C:1]=O", imine_ion)), "Hexan-2-one", hi=("C=O",))))
    draw(ex, "u8-decarb", "path", held("CC(=[O:2])CC(=O)O[H:1]", "The six atoms in the ring"))
    draw(ex, "u8-kolbe-e", "radical", named("CCC(=O)[O-]", "Propanoate"), arrow("−e⁻, −CO₂"), focus(mol("[CH2]C", "Ethyl radical")))
    benzonitrile = "N#Cc1ccccc1"
    draw(ex, "u8-lialh4", "nitrile", named(benzonitrile, "Benzonitrile"), arrow("1. LiAlH₄", "2. H₂O"), focus(named(only(react("[C:1]#[N:2]>>[C:1]-[N:2]", benzonitrile)), "Phenylmethanamine", hi=("[CH2]-[NH2]",))))
    draw(ex, "u8-lialh4", "lactone", named(lactone, "Oxan-2-one"), arrow("1. LiAlH₄", "2. H₂O"), focus(named(only(react("[CX3;R:1](=[OX1:2])-[OX2;R:3]>>([C:1]-[O:2].[O:3])", lactone)), "Pentane-1,5-diol", hi=("[OH]",))))
    both = only(react(f"{METHYL_ESTER}>>[C:1]-[O:2]", only(react(f"{KETONE}>>[C:1]-[O:2]", "COC(=O)CC(C)=O"))))
    draw(ex, "u8-nabh4", "both", named("COC(=O)CC(C)=O", "Methyl 3-oxobutanoate"), arrow("1. LiAlH₄", "2. H₂O"), focus(named(both, "Butane-1,3-diol", hi=("[OH]",))))
    draw(ex, "u8-dibal", "held", mol("COC([O-])c1ccccc1", "Held until workup", hi=("[CH1]-[O-]",)), arrow("H₂O", "workup"), focus(named("O=Cc1ccccc1", "Benzaldehyde", hi=("[CH]=O",))))
    draw(ex, "u8-dibal", "nitrile", named(benzonitrile, "Benzonitrile"), arrow("1. DIBAL-H", "2. H₂O"), focus(named(only(react("[C:1]#N>>[C:1]=O", benzonitrile)), "Benzaldehyde", hi=("[CH]=O",))))
    draw(ex, "u8-organomet", "between", named("COC(C)=O", "Methyl acetate"), arrow("CH₃MgBr"), named("CC(C)=O", "Propan-2-one", label="The ketone, more reactive", hi=("C=O",)), brk, named("CC(C)=O", "Propan-2-one", label="The ketone, more reactive"), arrow("1. CH₃MgBr", "2. H₃O⁺"), focus(named("CC(C)(C)O", "2-Methylpropan-2-ol", hi=("[CX4]-[OH]",))))
    draw(ex, "u8-organomet", "formate", named("COC=O", "Methyl formate"), arrow("1. excess CH₃MgBr", "2. H₃O⁺"), focus(named(only(react("[CX3H1:1](=[OX1:2])-O-C>>[C:1](-C)(-C)-[O:2]", "COC=O")), "Propan-2-ol", hi=("[CX4]-[OH]",))))
    draw(ex, "u8-weinreb", "hydride", named("CON(C)C(=O)c1ccccc1", "N-Methoxy-N-methylbenzamide", label="Weinreb amide"), arrow("1. LiAlH₄, cold", "2. H₃O⁺"), focus(named("O=Cc1ccccc1", "Benzaldehyde", hi=("[CH]=O",))))
    draw(ex, "u8-acidity", "phenol", named("Oc1ccccc1", "Phenol", "keeps its H, stays in ether", hi=("[OH]",)))
    dcc = "C(=NC1CCCCC1)=NC1CCCCC1"
    draw(ex, "u8-steglich", "dcc", named(dcc, "Dicyclohexylcarbodiimide", label="DCC", hi=("N=C=N",)), arrow("takes up H₂O"), focus(named(only(react("[N:1]=[C:2]=[N:3]>>[N:1]-[C:2](=O)-[N:3]", dcc)), "1,3-Dicyclohexylurea", label="The urea it becomes", hi=("NC(=O)N",))))
    ring_acid = "O=C(O)C1CCCCC1"
    chloride = only(react("[C:1](=[O:2])-[OH]>>[C:1](=[O:2])-Cl", ring_acid))
    draw(ex, "u8-synthesis", "climb", named(ring_acid, "Cyclohexanecarboxylic acid"), arrow("SOCl₂"), named(chloride, "Cyclohexanecarbonyl chloride", hi=("C(=O)Cl",)), arrow("(CH₃)₂CuLi"), focus(named(only(react("[C:1](=[O:2])-Cl>>[C:1](=[O:2])-C", chloride)), "1-Cyclohexylethan-1-one", hi=("C(=O)[CH3]",))))
    return ex


HEAD = header("Unit 8", "scripts/guide_u8.py", "test/guideU8.test.ts", "U8_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u8Guide.figures.ts", HEAD))
