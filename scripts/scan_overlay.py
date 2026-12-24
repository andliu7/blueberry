"""What the Sandbox scan adds on top of the reaction catalogue.

gen_scan_templates.py reads this file. The catalogue is a list of reactions,
each checked on one or two examples. The scan lets a student feed ANY molecule
to those rules, so it needs things the catalogue never had to say:

  GROUPS      functional groups the catalogue's list lacks (alkyne, nitroalkane).
              A molecule that carries one is not "plain" and a rule checked on
              plain molecules will not run on it.
  NEEDS       what a molecule must be for a reaction to apply at all (E1 wants
              a tertiary halide). Not met: the reaction is simply not offered.
  GUARDS      molecules a rule would run on but must not (SN2 at a neopentyl
              carbon, a bridgehead). Met: the rule is refused and the student
              is told why in one line.
  NOTES       a line shown beside a product (substitution against elimination).
  LINES       the reagent line a student reads, where the catalogue's line is
              an authoring note or names a molecule the student did not give.
  TAGS        named reagents that cannot be drawn (PCC, NaBH4, heat). A reaction
              whose tag the student did not give is never shown as the answer:
              the page asks.
  EXTRA       more examples for the catalogue's own rules (PCC on a secondary
              alcohol, bromination of toluene). The product is never typed
              here: RDKit runs the rule and the script stores what it gives.
  NEW_RULES   reactions the catalogue does not have (alkynes, ozonolysis).
              Each has a typed example product that RDKit must reproduce.

Every line of chemistry in this file is listed for the owner in
reports/gauntlet-dec21/scan/QUESTIONS.md (Q11 to Q14).
"""

# ------------------------------------------------------------------ groups
EXTRA_GROUPS = [
    ("alkyne", "[CX2]#[CX2]"),
    ("nitroalkane", "[CX4][N+](=O)[O-]"),
    ("allene", "[CX3]=[CX2]=[CX3]"),
    ("alkyl_fluoride", "[CX4]F"),
    ("vinyl_halide", "[CX3]=[CX3][F,Cl,Br,I]"),
    ("three_ring", "[CX4;r3]"),
    ("thiol", "[SX2H]"),
    ("peroxide", "[OX2][OX2]"),
    ("polyhalide", "[CX4]([F,Cl,Br,I])[F,Cl,Br,I]"),
    ("hetero_alkene", "[CX3]=[CX3][OX2,SX2,NX3]"),
    # Any atom outside the ones the catalogue's rules were written for.
    ("unusual_atom", "[!#1;!#6;!#7;!#8;!#9;!#15;!#16;!#17;!#35;!#53;!#3;!#12;!#29]"),
]

# ------------------------------------------------------------------ pieces of SMARTS
HAL = "[Cl,Br,I,$([OX2]S(=O)=O)]"
OH = "[OX2H]"
QUAT = "[CX4;H0;$(C([#6])([#6])([#6])[#6])]"
SMALL_BASE = "[O-;$([OH1-]),$([O-][CH3]),$([O-][CH2][CH3])]"
ALKOXIDE = "[O-;$([O-][CH3]),$([O-][CH2][CH3])]"
PYRIDINE = "n1ccccc1"
BULKY_BASE = "[O-]C([CH3])([CH3])[CH3]"
ANY_BASE = "[O-;$([OH1-]),$([O-][CX4])]"

WHY_NEOPENTYL = "SN2 is strongly disfavored here: the next carbon over is fully substituted and blocks the back side. The rearrangement path is not in our database yet."
WHY_THREE_RING = "Substitution on a three-membered ring carbon is not in our database yet."
WHY_BRIDGEHEAD = "This carbon is a bridgehead. It cannot flatten into a carbocation, and a double bond there would break Bredt's rule."
WHY_BREDT = "The only alkene this could give has its double bond at a bridgehead, which Bredt's rule forbids."
WHY_RING_E2 = "In a ring, E2 needs the hydrogen and the leaving group anti to each other (both axial). Which hydrogen that is depends on wedges this rule does not read."
WHY_METHYL_SHIFT = "A methyl shift is expected here, and that path is not in our database yet."
WHY_TERTIARY_SN2 = "This step is an SN2 at the carbon that holds the halogen, and that carbon is tertiary. The back side is blocked, so the base eliminates instead."
WHY_RING_EXPAND = "The carbocation here sits on or next to a four-membered ring, and it can expand the ring to five. That path is not in our database yet."
WHY_PRIMARY_DEHYDRATION = "A primary alcohol does not form a carbocation. It loses water by an E2 path, and the double bond can then move along the chain, so our rule does not give one product."
WHY_BENZYNE_NO_H = "Benzyne needs a hydrogen on a ring carbon next to the halogen. Both of those carbons carry a group here, so no benzyne can form."
WHY_CLAISEN_NO_H = "The product would have no hydrogen left between its two carbonyls. Pulling that hydrogen off is what drives a Claisen condensation, so this one does not go."
WHY_CLAISEN_BASE = "The base does not match the ester's alkoxy group, so the esters swap groups and give a mixture. Use the alkoxide that matches the ester (NaOEt for an ethyl ester)."
WHY_FISCHER_TERTIARY = "A tertiary alcohol in hot acid loses water to give an alkene before it can form the ester. Fischer esterification is for primary and secondary alcohols."
WHY_TRANS_RING = "Na in NH3 gives the trans alkene in open chains and in rings of ten or more atoms. In a smaller ring the trans alkene is strained, and our rule does not cover it."


def sn2_guards(slot, lg=HAL):
    return [
        {"slot": slot, "smarts": f"[CX4;$(C([#6])([#6])[#6])]{lg}", "why": WHY_TERTIARY_SN2},
        {"slot": slot, "smarts": f"[CX4]({lg}){QUAT}", "why": WHY_NEOPENTYL},
        {"slot": slot, "smarts": f"[CX4;r3]{lg}", "why": WHY_THREE_RING},
        {"slot": slot, "smarts": f"[CX4;x3,x4]{lg}", "why": WHY_BRIDGEHEAD, "bridged": True},
    ]


def cation_guards(slot, lg):
    return [
        {"slot": slot, "smarts": f"[CX4;$(C[C;r4]),r4]{lg}", "why": WHY_RING_EXPAND},
        {"slot": slot, "smarts": f"[CX4;x3,x4]{lg}", "why": WHY_BRIDGEHEAD, "bridged": True},
        {"slot": slot, "smarts": f"[CX4;r3]{lg}", "why": WHY_THREE_RING},
    ]


# An alkene whose carbocation would sit on or next to a four-membered ring (HX, acid hydration).
RING_EXPAND_ALKENE = {"slot": 0, "smarts": "[CX3;$(C[C;r4]),r4]=[CX3]", "why": WHY_RING_EXPAND}
# A product with a double bond on a ring-fusion carbon of a bridged molecule.
BREDT = {"slot": -1, "smarts": "[C;x3,x4]=[C]", "why": WHY_BREDT, "bridged": True}

# A ring carbon with the leaving group, next to a ring carbon that carries a substituent: the anti hydrogen may not be there.
RING_E2 = {"slot": 0, "smarts": f"[CX4;R]({HAL})[CX4;R;H1]", "why": WHY_RING_E2}

# Guards by rule name: every use of the rule gets them.
GUARDS_BY_TEMPLATE = {
    "sn2_cyanide": sn2_guards(0), "sn2_anion": sn2_guards(0), "sn2_azide": sn2_guards(0),
    "sn2_amine_salt": sn2_guards(0), "sn2_amine_free": sn2_guards(0), "gabriel": sn2_guards(0),
    "scan_finkelstein": sn2_guards(0), "scan_acetylide_alkylation": sn2_guards(1), "scan_acetylide_anion_alkylation": sn2_guards(1),
    "roh_hx_sn2": sn2_guards(0, OH), "roh_pbr3": sn2_guards(0, OH), "roh_socl2": sn2_guards(0, OH), "roh_appel": sn2_guards(0, OH),
    "williamson": sn2_guards(1), "enolate_alkylation": sn2_guards(1), "enolate_c_alkylation": sn2_guards(1),
    "malonic": sn2_guards(1), "acetoacetic": sn2_guards(1), "stork": sn2_guards(1),
    "sn1_water": cation_guards(0, HAL), "roh_hx_sn1": cation_guards(0, OH), "scan_roh_hx_secondary": cation_guards(0, OH),
    "e2_zaitsev": [BREDT, RING_E2], "e2_hofmann": [BREDT, RING_E2], "hofmann_elim": [BREDT],
    "dehydration": [BREDT] + cation_guards(0, OH) + [{"slot": 0, "smarts": "[CX4;H2,H3][OX2H]", "why": WHY_PRIMARY_DEHYDRATION}],
    "dehydration_direct": [BREDT] + cation_guards(0, OH), "dehydration_shift_methyl": [BREDT] + cation_guards(0, OH),
    "hx_markovnikov": [RING_EXPAND_ALKENE], "hx_direct": [RING_EXPAND_ALKENE], "hx_shift_hydride": [RING_EXPAND_ALKENE], "hx_shift_methyl": [RING_EXPAND_ALKENE],
    "hydration": [RING_EXPAND_ALKENE],
    "benzyne_nh2": [{"slot": 0, "smarts": "[c;!$(c[cH])][Cl,Br]", "why": WHY_BENZYNE_NO_H}],
    "benzyne_cine": [{"slot": 0, "smarts": "[c;!$(c[cH])][Cl,Br]", "why": WHY_BENZYNE_NO_H}],
    "claisen": [{"slot": -1, "smarts": "O=[CX3][CX4;H0][CX3]=O", "why": WHY_CLAISEN_NO_H}],
    "dieckmann": [{"slot": -1, "smarts": "O=[CX3][CX4;H0][CX3]=O", "why": WHY_CLAISEN_NO_H}],
    "scan_alkyne_na_nh3": [{"slot": 0, "smarts": "[CX2;r5,r6,r7,r8,r9]", "why": WHY_TRANS_RING}],
    "scan_malonic_alkylation": sn2_guards(1), "scan_acetoacetic_alkylation": sn2_guards(1),
    # The no-shift product next to a quaternary carbon is real but minor; it is shown beside the methyl-shift product, never alone.
    "fc_alkyl": [{"slot": 1, "smarts": f"[CH2]([Cl]){QUAT}", "why": WHY_METHYL_SHIFT}],
}

# Guards for one reaction (catalogue id), whatever rule it uses.
GUARDS_BY_RXN = {
    "0.4": cation_guards(0, HAL),
    "0.8": [RING_EXPAND_ALKENE],
    # Fischer esterification: the alcohol is slot 1.
    "8.11": [{"slot": 1, "smarts": "[CX4;$(C([#6])([#6])[#6])][OX2H]", "why": WHY_FISCHER_TERTIARY}],
}

# ------------------------------------------------------------------ needs
# (reaction id, rule name or None for every rule of the reaction) -> [(slot, SMARTS)]
NEEDS = {
    # E1 and SN1 need a carbon that can hold the charge: tertiary only here. Secondary cations rearrange, and the catalogue's rule does not follow them.
    ("0.4", None): [(0, "[CX4;$(C([#6])([#6])[#6])][Cl,Br,I]")],
    # E2 with a small strong base: secondary or tertiary. On a primary halide the same base substitutes.
    ("0.3", "e2_zaitsev"): [(0, f"[CX4;$(C([#6])[#6])]{HAL}")],
    ("X.13", "e2_zaitsev"): [(0, f"[CX4;$(C([#6])[#6])]{HAL}")],
    # The title says which metal.
    ("7.1", None): [(1, "[#6][Mg]")],
    ("7.3", None): [(1, "[#6][Li]")],
    ("X.9", None): [(0, "[C;R]=[C;R][C;R]=[C;R]")],
    ("1.1", None): [(0, "[CH2]=[CH][CH]=[CH2]")],
    ("X.16", None): [(0, "[CH2]=[CX3;H0][CH]=[CH2]")],
    # tert-Butoxide is a base, not a nucleophile: it is offered under E2 only.
    ("0.1", "sn2_anion"): [(1, "[O-,S-;!$([O-]C([#6])([#6])[#6])]")],
    ("X.15", None): [(1, "[C;R]=[C;R]")],
    # SN2 at the methyl only when the other carbon on the O cannot hold a cation (tertiary or secondary benzylic go by SN1: X.17).
    ("5.15", "ether_cleavage_sn2_one"): [(0, "[CH3][OX2][CX4;!H3;!$(C([#6])([#6])[#6]);!$([CH1](c))]")],
    ("5.15", "ether_cleavage_alcohol"): [(0, "[CH3][OX2][CX4;!H3;!$(C([#6])([#6])[#6]);!$([CH1](c))]")],
    ("5.15", "ether_cleavage_excess"): [(0, "[CH3][OX2][CX4;!H3;!$(C([#6])([#6])[#6]);!$([CH1](c))]")],
}

# ------------------------------------------------------------------ co-reactants by class
# A molecule matching one of these may stand beside the reaction without taking a slot (the base).
CO_ANY = {
    ("0.3", "e2_zaitsev"): [SMALL_BASE], ("0.3", "e2_hofmann"): [BULKY_BASE], ("X.13", None): [ANY_BASE],
    ("9.5", None): [SMALL_BASE], ("9.6", None): [SMALL_BASE], ("9.7", None): [SMALL_BASE], ("9.8", None): [SMALL_BASE],
    # Claisen and the ester enolate alkylations take an alkoxide. Hydroxide would saponify the ester.
    ("9.9", None): [ALKOXIDE], ("9.10", None): [ALKOXIDE], ("9.11", None): [ALKOXIDE],
    ("9.13", None): [ALKOXIDE], ("9.14", None): [ALKOXIDE], ("9.16", None): [SMALL_BASE], ("9.19", None): [SMALL_BASE],
    ("S.15", None): [ALKOXIDE], ("S.16", None): [ALKOXIDE],
    # Pyridine drawn beside SOCl2, PBr3, a sulfonyl chloride or an acyl chloride is the base the line names.
    ("5.3", None): [PYRIDINE], ("5.4", None): [PYRIDINE], ("5.6", None): [PYRIDINE], ("8.8", None): [PYRIDINE],
    ("5.17", None): [ANY_BASE], ("7.24", None): ["[OH1-]"], ("8.13", None): ["[OH1-]"], ("8.1", "acid_deprot"): [ANY_BASE],
    ("11.1", None): ["[OH1-]"], ("10.8", "hofmann_elim"): ["[OH1-]"],
    ("5.15", "ether_cleavage_alcohol"): ["[Br,I;H1]"],
}
# Uses whose base is part of the reaction's name (a malonic ester synthesis is one whether or not the student drew the ethoxide).
# Everywhere else a base class that was not given makes the reading a question.
# Claisen and the ester alkylations are not here: without the alkoxide drawn the page asks, because the line would name one.
CO_OPTIONAL = {("9.5", None), ("9.6", None), ("9.7", None), ("9.8", None), ("9.16", None), ("9.19", None),
               ("5.3", None), ("5.6", None), ("8.8", None)}
# A named condition that stands for the co-reactant class (pyridine picked from the list instead of drawn).
# SOCl2 is never shown without pyridine (catalogue dispute D4): without it, drawn or named, the page asks.
CO_TAG = {("5.4", None): "pyridine"}
# Uses offered only when one of their tags is given: the full malonic and acetoacetic syntheses are later steps, and
# without the acid named the alkylated ester (S.15, S.16) is the answer, not a rival to ask about.
TAG_GATED = {("9.13", None), ("9.14", None)}
# Uses whose alkoxide must match the ester's own alkoxy group (slots that hold an ester). A mismatch swaps the groups.
MATCH_BASE = {("9.9", None): [0, 1], ("9.10", None): [0], ("9.11", None): [0, 1], ("9.13", None): [0], ("9.14", None): [0], ("S.15", None): [0], ("S.16", None): [0]}
# Co-reactants added to a use (a reagent the reaction needs that the catalogue's equation leaves out). Not given: the page asks.
CO_ADD = {
    ("7.4", None): ["[NH2-]"], ("8.3", None): ["BrP(Br)Br"], ("8.15", None): ["O"],
}
# Uses where a second copy of the first molecule may stand beside it (two aldehydes in, both Cannizzaro products out).
DOUBLE = {("7.24", None)}
# Uses where one molecule may fill two slots (an ester takes two of the same Grignard). [(from slot, to slot)]
REPEAT = {("8.21", None): [(1, 2)], ("X.14", None): [(1, 2)], ("10.8", "exhaustive_methylation"): [(1, 2), (1, 3)]}
# Uses whose slot's molecule must be drawn twice: "excess HX" is read only when the student drew the acid twice, so one
# HX drawn is one equivalent, and the two readings never compete. {(reaction id, rule): slot}
TWICE = {("5.15", "ether_cleavage_excess"): 1}
# Uses whose product comes apart into separate molecules, each shown.
PIECES = {"diol_cleavage", "scan_ozonolysis", "scan_ether_cleavage_sn1", "scan_aryl_ether_cleavage", "scan_ether_cleavage_primary",
          "scan_saponification", "scan_ester_hydrolysis", "scan_amide_hydrolysis_base"}

# ------------------------------------------------------------------ dropped uses
DROP = {
    ("8.16", "sn2_cyanide"): "the same use as 0.1 SN2 with cyanide; it showed as a second choice with the same product",
    ("10.6", "nitrile_to_amine"): "the same use as 8.24",
    ("X.8", "pyrrole_c2_br"): "listed under 3.8; pyrrole is not a substituted benzene",
    ("X.8", "pyridine_c3_br"): "listed under 3.8; pyridine is not a substituted benzene",
    # Replaced by rules that show every piece (the alcohol too), with the catalogue's examples re-run through them.
    ("8.13", "saponification"): "scan_saponification shows the alcohol as well",
    ("8.12", "acyl_neutral"): "scan_ester_hydrolysis shows the alcohol as well",
    ("X.17", "ether_cleavage_sn1"): "scan_ether_cleavage_sn1 shows the alcohol as well",
}

# ------------------------------------------------------------------ names
NAMES = {
    ("10.5", "sn2_azide"): "Alkyl azide formation (step 1 of the azide route)",
    ("10.5", "azide_to_amine"): "Azide reduction (step 2 of the azide route)",
    ("10.13", "acyl_azide_formation"): "Acyl azide formation (the step before the Curtius rearrangement)",
    ("0.9", None): "Halogenation of an alkene (anti)",
    ("5.9", "ox_secondary_to_ketone"): "PCC oxidation",
    ("5.10", "ox_secondary_to_ketone"): "Jones oxidation",
    ("5.11", "ox_primary_to_aldehyde"): "Swern, Dess-Martin, TEMPO",
    ("8.16", "sn2_cyanide"): "Nitrile formation (SN2 with cyanide)",
    ("8.16", "amide_dehydration"): "Nitrile formation (amide dehydration)",
    ("10.6", None): "Nitrile reduction (LiAlH4) to amine",
    ("3.8", "pyrrole_c2_br"): "EAS on pyrrole",
    ("3.8", "pyridine_c3_br"): "EAS on pyridine",
    ("5.1", "scan_roh_hx_secondary"): "ROH + HX (2 degree)",
    ("X.8", None): "EAS on a substituted benzene",
    # The stage makes a quaternary ammonium salt; nothing is eliminated yet.
    ("10.8", "exhaustive_methylation"): "Exhaustive methylation (the first stage of a Hofmann elimination)",
    ("X.9", None): "Diels-Alder with a cyclic diene (bridged product)",
    ("X.17", None): "Ether cleavage, SN1 at the tertiary or benzylic carbon",
    ("8.15", "scan_amide_hydrolysis_base"): "Amide hydrolysis under base",
    ("0.13", "scan_benzylic_x2"): "Benzylic halogenation (X2, light)",
    ("7.21", "cyclic_acetal"): "Thioacetal formation",
    ("7.7", "scan_hydride_selective"): "NaBH4 reduction (the other group is left alone)",
    ("7.21", "thioacetal_reduction"): "Raney nickel reduction of a thioacetal",
}

# ------------------------------------------------------------------ lines
# The reagent line a student reads. {n} is the student's molecule in slot n, by its reagent name
# (HBr, NaOCH3) when it has one, else the words after the bar. A line never names a molecule the
# student did not give, except a reagent the reaction itself supplies (a catalyst, a workup).
# Key: (reaction id, rule name or None, catalogue line or None).
LINES = {
    ("0.1", "sn2_cyanide", None): "NaCN, polar aprotic solvent",
    ("0.1", "sn2_anion", None): "{1|the nucleophile}, polar aprotic solvent",
    ("0.1", "sn2_amine_free", None): "NH3, large excess",
    ("0.2", None, None): "H2O, warm",
    ("0.3", "e2_zaitsev", None): "A strong small base (NaOH, NaOCH3 or NaOEt), heat",
    ("0.3", "e2_hofmann", None): "KOtBu (a bulky base), heat",
    ("0.4", None, None): "H2O or ROH, heat (no strong base)",
    ("0.6", None, None): "{1|HX}",
    ("0.7", None, None): "HBr, ROOR (peroxide), heat or light",
    ("0.9", None, None): "{1|X2} in CH2Cl2",
    ("0.10", None, None): "{1|X2}, H2O",
    ("1.1", "diene_hx_12", None): "{1|HX}, cold (kinetic)",
    ("1.1", "diene_hx_14", None): "{1|HX}, warm (thermodynamic)",
    ("X.16", "diene_hx_12", None): "{1|HX}, cold (kinetic)",
    ("X.16", "diene_hx_14", None): "{1|HX}, warm (thermodynamic)",
    ("3.4", "eas_so3", None): "SO3, H2SO4 (fuming)",
    ("3.5", None, None): "AlCl3",
    ("3.6", None, None): "AlCl3",
    ("3.8", "pyrrole_c2_br", None): "NBS, cold (no Lewis acid, no strong acid)",
    ("3.8", "pyridine_c3_br", None): "Br2, very high temperature",
    ("4.1", None, None): "{1|the nucleophile} (the ring needs an ortho or para electron-withdrawing group)",
    ("5.1", None, None): "{1|HX}",
    ("5.2", None, None): "{1|HX}",
    ("5.12", None, None): "1. NaH  2. the alkyl halide (methyl or primary)",
    ("5.15", "ether_cleavage_sn2_one", None): "HX (1 equiv.), heat",
    ("5.15", "ether_cleavage_alcohol", None): "HX (1 equiv.), heat",
    ("5.15", "ether_cleavage_excess", None): "HX (excess), heat",
    ("5.15", "cyclic_ether_cleavage_one", None): "HX (1 equiv.), heat",
    ("5.15", "cyclic_ether_cleavage_excess", None): "HX (excess), heat",
    ("5.6", None, None): "{1|The sulfonyl chloride}, pyridine",
    ("7.12", None, None): "TsOH (acid cat.), remove water",
    ("11.4", None, None): "CO2, heat, pressure (H3O+ then gives the acid)",
    ("X.9", None, None): "Heat", ("X.15", None, None): "Heat",
    ("5.18", None, None): "H2SO4 (cat.)",
    ("5.19", None, None): "{1|RO-}, then H3O+ workup",
    ("5.23", None, None): "{1|the thiolate}",
    ("7.1", None, None): "1. the Grignard reagent  2. H3O+",
    ("7.3", None, None): "1. the organolithium  2. H3O+",
    ("7.15", None, None): "Mild acid (pH 4 to 5)",
    ("7.16", None, None): "H+ (cat.)",
    ("7.18", None, None): "H+ (cat.)",
    ("7.19", None, None): "NaBH3CN, pH about 5",
    ("10.3", None, None): "NaBH3CN, pH about 5",
    ("7.21", "cyclic_acetal", None): "BF3",
    ("7.7", "scan_hydride_selective", None): "NaBH4, CH3OH",
    ("7.24", None, None): "Conc. NaOH (two aldehydes with no alpha H: one is reduced, one is oxidized)",
    ("8.5", None, None): "{1|Nu-}",
    ("8.7", "acyl_anion", None): "The carboxylate",
    ("8.7", "acyl_neutral", None): "Pyridine",
    ("8.8", None, None): "Pyridine",
    ("8.9", None, None): "2 equiv. of the amine",
    ("8.10", None, None): "No other reagent",
    ("8.11", None, None): "H2SO4 (cat.), excess alcohol",
    ("8.14", None, None): "Acid or base (cat.)",
    ("8.16", "sn2_cyanide", None): "NaCN, polar aprotic solvent",
    ("8.17", "nitrile_to_acid", None): "H3O+, heat",
    ("8.21", None, None): "1. two equivalents of the Grignard reagent  2. H3O+",
    ("X.14", None, None): "1. two equivalents of the Grignard reagent  2. H3O+",
    ("8.23", None, None): "1. the Grignard reagent  2. H3O+",
    ("8.25", None, None): "DCC",
    ("9.2", "enolate_kinetic", None): "LDA, -78 C (kinetic)",
    ("9.7", None, None): "NaOH (one partner has no alpha H)",
    ("9.12", "enolate_alkylation", None): "1. LDA, -78 C  2. the alkyl halide",
    ("9.12", "enolate_c_alkylation", None): "The alkyl halide (methyl or primary)",
    ("9.9", None, None): "1. {b|NaOEt}  2. H3O+",
    ("9.10", None, None): "1. {b|NaOEt}  2. H3O+",
    ("9.11", None, None): "1. {b|NaOEt}  2. H3O+ (one ester has no alpha H)",
    ("9.13", None, None): "1. {b|NaOEt}  2. the alkyl halide  3. H3O+, heat",
    ("9.14", None, None): "1. {b|NaOEt}  2. the alkyl halide  3. H3O+, heat",
    ("S.15", None, None): "1. {b|NaOEt}  2. the alkyl halide",
    ("S.16", None, None): "1. {b|NaOEt}  2. the alkyl halide",
    ("X.17", None, None): "{1|HX}",
    ("8.15", "scan_amide_hydrolysis_base", None): "NaOH, H2O, heat",
    ("0.13", "scan_benzylic_x2", None): "{1|X2}, light",
    ("9.15", None, None): "1. the alkyl halide  2. H3O+",
    ("9.16", None, None): "NaOEt (cat.)",
    ("9.18", None, None): "1. the Grignard or organolithium reagent  2. H3O+",
    ("9.19", None, None): "NaOH, heat",
    ("10.2", None, None): "No other reagent (the product can alkylate again)",
    ("10.5", "sn2_azide", None): "NaN3",
    ("10.6", None, None): "1. LiAlH4  2. H2O",
    ("10.9", None, None): "No other reagent",
    ("10.11", "diazo_cl", None): "CuCl",
    ("10.12", None, None): "Cold, mild base",
    ("X.3", None, None): "No other reagent",
    ("X.5", None, None): "Heat",
    ("X.8", "eas_nitro", None): "HNO3, H2SO4",
    ("X.10", None, None): "1. the Grignard reagent  2. H3O+",
    ("X.12", None, None): "NaCN, polar aprotic solvent",
    ("X.13", None, None): "KOtBu or NaOEt, heat",
    ("1.4", None, None): "Heat",
}

# ------------------------------------------------------------------ labels (shown only beside another product)
LABELS = {
    ("0.6", "hx_shift_hydride"): "after a hydride shift",
    ("0.6", "hx_shift_methyl"): "after a methyl shift",
    ("0.6", "hx_direct"): "no shift",
    ("3.5", "fc_alkyl"): "no shift",
    ("3.5", "fc_alkyl_shift"): "after a hydride shift",
    ("7.24", "cannizzaro_alcohol"): "the alcohol",
    ("7.24", "cannizzaro_acid"): "the carboxylate",
    ("1.1", "diene_hx_12"): "1,2 product",
    ("1.2", "diene_x2_14"): "1,4 product",
    ("X.8", "eas_nitro_ortho"): "ortho product",
    ("3.1", "eas_br_ortho"): "ortho product", ("3.2", "eas_cl_ortho"): "ortho product",
    ("5.15", "ether_cleavage_sn2_one"): "the alkyl halide", ("5.15", "ether_cleavage_alcohol"): "the alcohol",
    ("5.7", "dehydration_shift_methyl"): "after a methyl shift",
    ("7.16", "enamine"): "less substituted", ("7.16", "enamine_more_substituted"): "more substituted",
    ("9.2", "enolate_kinetic"): "kinetic enolate",
    ("4.2", "benzyne_nh2"): "same carbon", ("4.2", "benzyne_cine"): "next carbon over",
    ("1.3", "nbs_allylic"): "Br where the H was", ("1.3", "scan_nbs_allylic_shift"): "double bond moved",
}

# ------------------------------------------------------------------ notes
NOTE_SN2_SECONDARY = "On a secondary carbon a strong base mostly eliminates. Substitution is the smaller share."
NOTE_E2_SECONDARY = "On a secondary carbon with a strong base, elimination is the larger share."
NOTES = {
    ("0.1", "sn2_anion"): [{"slot": 0, "smarts": f"[CX4;H1]([#6])([#6]){HAL}", "with": (1, ANY_BASE), "text": NOTE_SN2_SECONDARY}],
    ("0.3", "e2_zaitsev"): [{"slot": 0, "smarts": f"[CX4;H1]([#6])([#6]){HAL}", "text": NOTE_E2_SECONDARY}],
}

# ------------------------------------------------------------------ reagents
# The short list beside "Add a molecule". A reagent with "smiles" joins the molecules (it can be
# drawn, so it reacts as a molecule). One without is a condition: it picks between reactions.
# "drawn" lists SMILES that mean this condition when a student draws them (NaBH4 as its anion).
REAGENTS = [
    {"id": "naoh", "label": "NaOH", "smiles": "[OH-]", "set": "Bases and nucleophiles"},
    {"id": "naome", "label": "NaOCH3", "smiles": "C[O-]", "set": "Bases and nucleophiles"},
    {"id": "naoet", "label": "NaOEt", "smiles": "CC[O-]", "set": "Bases and nucleophiles"},
    {"id": "kotbu", "label": "KOtBu", "smiles": "CC(C)(C)[O-]", "set": "Bases and nucleophiles"},
    {"id": "nacn", "label": "NaCN", "smiles": "[C-]#N", "set": "Bases and nucleophiles"},
    {"id": "nan3", "label": "NaN3", "smiles": "[N-]=[N+]=[N-]", "set": "Bases and nucleophiles"},
    {"id": "nai", "label": "NaI", "smiles": "[I-]", "set": "Bases and nucleophiles"},
    {"id": "nash", "label": "NaSH", "smiles": "[SH-]", "set": "Bases and nucleophiles"},
    {"id": "nanh2", "label": "NaNH2", "smiles": "[NH2-]", "set": "Bases and nucleophiles"},
    {"id": "nh3", "label": "NH3", "smiles": "N", "set": "Bases and nucleophiles"},
    {"id": "lda", "label": "LDA", "set": "Bases and nucleophiles", "drawn": ["CC(C)[N-]C(C)C"]},
    {"id": "nah", "label": "NaH", "set": "Bases and nucleophiles", "drawn": ["[H-]"]},
    {"id": "hbr", "label": "HBr", "smiles": "Br", "set": "Acids and water"},
    {"id": "hcl", "label": "HCl", "smiles": "Cl", "set": "Acids and water"},
    {"id": "hi", "label": "HI", "smiles": "I", "set": "Acids and water"},
    {"id": "h2o", "label": "H2O", "smiles": "O", "set": "Acids and water"},
    {"id": "h3o", "label": "H3O+", "set": "Acids and water", "drawn": ["[OH3+]"]},
    {"id": "h2so4", "label": "H2SO4", "set": "Acids and water", "drawn": ["O=S(=O)(O)O"]},
    {"id": "hno3", "label": "HNO3", "smiles": "O=[N+]([O-])O", "set": "Acids and water"},
    {"id": "br2", "label": "Br2", "smiles": "BrBr", "set": "Halogens"},
    {"id": "cl2", "label": "Cl2", "smiles": "ClCl", "set": "Halogens"},
    {"id": "nbs", "label": "NBS", "smiles": "O=C1CCC(=O)N1Br", "set": "Halogens"},
    {"id": "socl2", "label": "SOCl2", "smiles": "O=S(Cl)Cl", "set": "Halogens"},
    {"id": "pbr3", "label": "PBr3", "smiles": "BrP(Br)Br", "set": "Halogens"},
    {"id": "tscl", "label": "TsCl", "smiles": "Cc1ccc(S(=O)(=O)Cl)cc1", "set": "Halogens"},
    {"id": "pcc", "label": "PCC", "set": "Oxidants", "drawn": ["O=[Cr](=O)([O-])Cl"]},
    {"id": "jones", "label": "CrO3, H2SO4 (Jones)", "set": "Oxidants", "drawn": ["O=[Cr](=O)=O", "O=[Cr](=O)(O)O"]},
    {"id": "swern", "label": "Swern or DMP", "set": "Oxidants"},
    {"id": "mcpba", "label": "mCPBA", "smiles": "O=C(OO)c1cccc(Cl)c1", "set": "Oxidants"},
    {"id": "o3", "label": "1. O3  2. (CH3)2S", "set": "Oxidants", "drawn": ["O=[O+][O-]"]},
    {"id": "oso4", "label": "OsO4, NMO", "set": "Oxidants", "drawn": ["O=[Os](=O)(=O)=O"]},
    {"id": "kmno4", "label": "KMnO4, heat", "set": "Oxidants", "drawn": ["O=[Mn](=O)(=O)[O-]"]},
    {"id": "hio4", "label": "HIO4", "set": "Oxidants"},
    {"id": "nabh4", "label": "NaBH4", "set": "Reductants", "drawn": ["[BH4-]"]},
    {"id": "lialh4", "label": "1. LiAlH4  2. H3O+", "set": "Reductants", "drawn": ["[AlH4-]"]},
    {"id": "dibal", "label": "DIBAL-H, -78 C", "set": "Reductants"},
    {"id": "h2pd", "label": "H2, Pd/C", "set": "Reductants", "drawn": ["[H][H]"]},
    {"id": "lindlar", "label": "H2, Lindlar catalyst", "set": "Reductants"},
    {"id": "na_nh3", "label": "Na, NH3 (liquid)", "set": "Reductants"},
    {"id": "nabh3cn", "label": "NaBH3CN", "set": "Reductants"},
    {"id": "znhg", "label": "Zn(Hg), HCl", "set": "Reductants"},
    {"id": "wk", "label": "H2NNH2, KOH, heat", "set": "Reductants"},
    {"id": "fe_hcl", "label": "Fe or Sn, HCl", "set": "Reductants"},
    {"id": "mebr_mg", "label": "CH3MgBr", "smiles": "C[Mg]Br", "set": "Carbon reagents"},
    {"id": "meli", "label": "CH3Li", "smiles": "[Li]C", "set": "Carbon reagents"},
    {"id": "me2cuLi", "label": "(CH3)2CuLi", "smiles": "C[Cu-]C", "set": "Carbon reagents"},
    {"id": "mei", "label": "CH3I", "smiles": "CI", "set": "Carbon reagents"},
    {"id": "hcn", "label": "HCN", "smiles": "C#N", "set": "Carbon reagents"},
    {"id": "co2", "label": "CO2", "smiles": "O=C=O", "set": "Carbon reagents"},
    {"id": "mg", "label": "Mg, ether", "smiles": "[Mg]", "set": "Carbon reagents"},
    {"id": "roor", "label": "ROOR (peroxide)", "set": "Conditions"},
    {"id": "heat", "label": "Heat", "set": "Conditions"},
    {"id": "light", "label": "Light", "set": "Conditions"},
    {"id": "alcl3", "label": "AlCl3", "set": "Conditions", "drawn": ["Cl[Al](Cl)Cl"]},
    {"id": "febr3", "label": "FeBr3", "set": "Conditions", "drawn": ["Br[Fe](Br)Br"]},
    {"id": "bh3", "label": "1. BH3  2. H2O2, NaOH", "set": "Conditions", "drawn": ["B"]},
    {"id": "oxymerc", "label": "1. Hg(OAc)2  2. NaBH4", "set": "Conditions"},
    {"id": "hgso4", "label": "HgSO4, H2SO4, H2O", "set": "Conditions"},
    {"id": "pyridine", "label": "Pyridine", "set": "Conditions"},
    {"id": "nano2", "label": "NaNO2, HCl, 0 C", "set": "Conditions", "drawn": ["O=N[O-]", "O=NO"]},
]
# Counter-ions dropped on the way in: they watch the reaction and take no part.
SPECTATORS = ["[Na+]", "[K+]", "[Li+]"]
# A metal drawn bonded to O, S, N or a cyanide carbon is the salt: NaOH drawn Na-O-H is hydroxide.
SALT_RULES = [
    "[O,S,N;X1,X2:1]-[Na,K]>>[*-:1]",
    "[O,S;X1,X2:1]-[Li]>>[*-:1]",
    "[CX2:1](#[N:2])-[Na,K]>>[C-:1]#[N:2]",
]

# Tags by reaction. "tags": any one of these named conditions picks the reaction, and without one
# the reaction is a question, not an answer. "also": conditions the reaction accepts without needing them.
# Key: (reaction id, rule name or None).
TAGS = {
    ("0.2", None): ([], ["heat"]), ("0.3", None): ([], ["heat"]), ("0.4", None): (["heat"], []),
    ("0.7", None): (["roor"], ["heat", "light"]),
    ("0.8", None): (["h2so4", "h3o"], []), ("0.11", None): (["oxymerc"], []), ("0.12", None): (["bh3"], []),
    ("0.13", None): (["light"], ["heat"]), ("0.14", None): (["h2pd"], []),
    ("1.1", "diene_hx_14"): ([], ["heat"]), ("X.16", "diene_hx_14"): ([], ["heat"]),
    ("1.3", None): ([], ["light", "roor", "heat"]), ("1.4", None): ([], ["heat"]), ("X.9", None): ([], ["heat"]), ("X.15", None): ([], ["heat"]),
    ("3.3", None): ([], ["h2so4"]), ("3.4", "eas_so3"): ([], ["h2so4"]),
    ("3.4", "desulfonation"): (["h3o", "h2so4"], ["heat"]),
    ("3.5", None): ([], ["alcl3"]), ("3.6", None): ([], ["alcl3"]),
    ("3.9", None): (["fe_hcl", "h2pd"], []), ("3.10", None): (["wk"], ["heat"]), ("3.11", None): (["znhg"], []),
    ("3.12", None): ([], ["light", "heat"]), ("3.13", None): (["kmno4"], ["heat", "h3o"]), ("3.14", None): (["na_nh3"], []),
    ("5.3", None): ([], ["pyridine"]), ("5.4", None): ([], ["pyridine"]), ("5.5", None): ([], []), ("5.6", None): ([], ["pyridine"]),
    ("5.7", None): (["h2so4"], ["heat"]), ("5.8", None): (["h2so4"], ["heat"]),
    # The Lewis acid decides ring substitution over the radical path: without it the page asks.
    ("3.1", None): (["febr3"], []), ("3.2", None): (["alcl3"], []), ("X.8", "eas_br"): (["febr3"], []),
    ("8.15", "scan_amide_hydrolysis_base"): (["heat"], []),
    ("5.9", None): (["pcc"], []), ("5.10", None): (["jones"], []), ("5.11", None): (["swern"], []),
    ("5.12", None): (["nah"], []), ("5.13", None): (["oxymerc"], []), ("5.14", None): (["h2so4"], []),
    ("5.15", None): ([], ["heat"]),
    ("5.18", None): (["h2so4", "h3o"], []), ("5.19", None): ([], ["h3o"]), ("5.20", None): (["h3o", "h2so4"], []),
    ("S.17", None): (["lialh4"], []),
    ("5.21", None): (["oso4"], []), ("5.22", None): (["hio4"], []),
    ("7.1", None): ([], ["h3o"]), ("7.3", None): ([], ["h3o"]), ("7.4", None): ([], ["h3o"]), ("7.6", None): ([], ["h3o"]),
    ("7.7", None): (["nabh4", "lialh4"], []), ("7.7", "scan_hydride_selective"): (["nabh4"], []),
    ("7.9", None): ([], ["h3o", "h2so4"]), ("7.10", None): ([], ["h3o", "h2so4"]), ("7.11", None): ([], ["h3o", "h2so4"]), ("7.12", None): ([], ["h3o", "h2so4"]),
    ("7.13", None): (["h3o"], ["heat"]), ("7.14", None): (["h3o", "h2so4"], []),
    ("7.15", None): ([], ["h3o"]), ("7.16", None): ([], ["h3o"]), ("7.18", None): ([], ["h3o"]),
    ("7.17", None): (["h3o"], []), ("7.19", None): (["nabh3cn"], []), ("10.3", None): (["nabh3cn"], []),
    ("7.22", None): (["jones"], []),
    ("8.1", "carboxylate_protonation"): (["h3o"], []),
    ("8.4", None): (["heat"], []), ("8.11", None): ([], ["h2so4", "heat"]), ("8.12", None): (["h3o", "h2so4"], ["heat"]),
    ("8.13", None): ([], ["h3o", "heat"]), ("8.15", None): (["h3o"], ["heat"]),
    ("8.17", "nitrile_to_acid"): (["h3o"], ["heat"]), ("8.17", "nitrile_to_amide"): (["h2so4"], []),
    ("8.18", None): (["lialh4"], []), ("8.19", None): (["lialh4"], []), ("8.20", None): (["dibal"], []),
    ("8.21", None): ([], ["h3o"]), ("X.14", None): ([], ["h3o"]), ("8.23", None): ([], ["h3o"]),
    ("8.24", None): (["lialh4"], []), ("10.6", None): (["lialh4"], []),
    ("9.2", "enolate_kinetic"): (["lda"], []),
    ("9.3", None): ([], ["h3o"]),
    ("9.5", None): ([], []), ("9.6", None): (["heat"], []), ("9.8", None): ([], ["heat"]),
    ("9.9", None): ([], ["h3o"]), ("9.10", None): ([], ["h3o"]), ("9.11", None): ([], ["h3o"]),
    ("9.12", "enolate_alkylation"): (["lda"], []),
    ("9.13", None): (["h3o"], ["heat"]), ("9.14", None): (["h3o"], ["heat"]), ("9.15", None): ([], ["h3o"]),
    ("9.17", None): ([], ["h3o"]), ("9.18", None): ([], ["h3o"]), ("9.19", None): ([], ["heat"]),
    ("10.5", "azide_to_amine"): (["lialh4", "h2pd"], []),
    ("10.8", "hofmann_elim"): ([], ["heat"]),
    ("10.10", None): (["nano2"], []), ("10.13", "curtius"): (["heat"], []),
    ("X.5", None): ([], ["heat"]), ("X.6", None): (["lialh4"], []), ("X.7", None): (["dibal"], []),
    ("X.8", None): ([], ["h2so4", "febr3", "heat"]), ("X.10", None): ([], ["h3o"]),
    ("X.13", None): ([], ["heat"]), ("11.7", None): (["heat"], []),
    ("X.17", None): ([], ["heat"]),
}
# Conditions that must ALL be given, beside one of the tags, before a reading is the answer (acid alone does not
# dehydrate an alcohol; it needs heat too). Each is accepted by the reaction ("also") as well.
NEED = {
    ("5.7", None): ["heat"], ("8.12", None): ["heat"], ("8.15", "amide_hydrolysis"): ["heat"], ("8.17", "nitrile_to_acid"): ["heat"],
    ("9.13", None): ["heat"], ("9.14", None): ["heat"],
}
# Reactions whose several products all form together (pieces of one molecule, or the two halves of a Cannizzaro): the
# page says so instead of "more than one product, not ranked".
TOGETHER = {"7.24", "5.15"}
# Disputes about the ratio of mirror images: shown only when the product has a stereocenter.
DISPUTE_STEREO = {"D1"}
# What a catalogue dispute means, in one line a student can use. A dispute not listed here is not shown: for D2 the note
# beside the product already says it, and only where it applies (a secondary carbon with a strong base).
DISPUTE_LINES = {
    "D1": "Books differ on whether the two mirror-image products form in exactly equal amounts.",
    "D3": "Books differ on which carbon is attacked when the epoxide carbons are primary and secondary.",
    "D4": "Books differ on SOCl2: with pyridine most teach inversion, without it some teach retention.",
    "D9": "Books differ on whether this goes through a bromonium ion or an allylic cation.",
    "D26": "Books differ on the reagent for pyrrole and on how many bromines add.",
    "D28": "Books differ on which product is the main one when no temperature is given.",
    "D29": "Books differ on whether ortho or para is the main product. Both are shown; neither is wrong.",
}

# ------------------------------------------------------------------ more examples for the catalogue's rules
HX3 = ["Cl", "Br", "I"]


def extra_examples():
    """(reaction id, rule name, feed, catalogue line or None). The product is whatever RDKit gives; a use that gives nothing or two things is dropped and printed."""
    out = []
    add = lambda rxn, rule, *feed, line=None: out.append((rxn, rule, list(feed), line))
    # HX on alkenes: every acid on every rule, and the methyl-shift rule the catalogue wrote but did not use.
    for hx in HX3:
        add("0.6", "hx_markovnikov", "C=CC", hx)
        add("0.6", "hx_markovnikov", "CC1=CCCCC1", hx)
        add("0.6", "hx_shift_hydride", "C=CC(C)C", hx)
        add("0.6", "hx_direct", "C=CC(C)C", hx)
        add("0.6", "hx_shift_methyl", "C=CC(C)(C)C", hx)
        add("0.6", "hx_direct", "C=CC(C)(C)C", hx)
        add("0.6", "hx_markovnikov", "C=Cc1ccccc1", hx)
    add("0.7", "hbr_peroxide", "C=Cc1ccccc1", "Br")
    # Halogens on alkenes.
    for x2 in ("BrBr", "ClCl"):
        add("0.9", "x2_addition", "C=CC", x2)
        add("0.9", "x2_addition", "C=Cc1ccccc1", x2)
    add("0.10", "halohydrin", "C=CC", "ClCl", "O")
    add("0.14", "hydrogenation", "C=Cc1ccccc1")
    add("0.12", "hydroboration", "C=Cc1ccccc1", "O")
    # Substitution: more nucleophiles and the allylic and benzylic halides.
    for nu in ("CC[O-]", "[SH-]", "CC(=O)[O-]", "[O-]c1ccccc1"):
        add("0.1", "sn2_anion", "CCCCBr", nu)
    add("0.1", "sn2_anion", "CCC(C)Br", "[OH-]")
    add("0.1", "sn2_anion", "CCC(C)Br", "C[O-]")
    add("0.1", "sn2_anion", "CCC(C)Br", "CC[O-]")
    for rx in ("BrCc1ccccc1", "C=CCBr"):
        add("0.1", "sn2_cyanide", rx, "[C-]#N")
        add("0.1", "sn2_anion", rx, "[OH-]")
        add("0.1", "sn2_anion", rx, "C[O-]")
        add("10.5", "sn2_azide", rx, "[N-]=[N+]=[N-]")
    add("0.1", "sn2_amine_free", "BrCc1ccccc1", "N")
    add("0.1", "sn2_cyanide", "CCCCOS(C)(=O)=O", "[C-]#N")
    # E2: the base may be named or left out; cyclic and benzylic substrates.
    add("0.3", "e2_zaitsev", "BrC1CCCCC1")
    add("0.3", "e2_hofmann", "BrC1CCCCC1")
    add("0.3", "e2_hofmann", "CCC(C)Br")
    add("0.3", "e2_zaitsev", "CCC(C)Br")
    add("0.3", "e2_hofmann", "CCCCBr")
    add("0.3", "e2_zaitsev", "CC(Br)c1ccccc1")
    # Alcohols.
    for hx in HX3:
        add("5.1", "roh_hx_sn1", "CC(C)(C)O", hx)
        add("5.1", "scan_roh_hx_secondary", "CCC(C)O", hx)
        add("5.1", "scan_roh_hx_secondary", "OC1CCCCC1", hx)
    add("5.2", "roh_hx_sn2", "CCCCO", "I")
    add("5.2", "roh_hx_sn2", "OCc1ccccc1", "Br")
    add("5.3", "roh_pbr3", "CCC(C)O", "BrP(Br)Br")
    add("5.3", "roh_pbr3", "OCc1ccccc1", "BrP(Br)Br")
    add("5.4", "roh_socl2", "CCCCO", "O=S(Cl)Cl")
    add("5.4", "roh_socl2", "OCc1ccccc1", "O=S(Cl)Cl")
    add("5.6", "sulfonate_formation", "CCCCO", "Cc1ccc(S(=O)(=O)Cl)cc1")
    add("5.6", "sulfonate_formation", "CCCCO", "CS(=O)(=O)Cl")
    add("5.7", "dehydration", "CC(C)(C)O")
    add("5.7", "dehydration", "CCC(C)O")
    add("5.7", "dehydration", "OC1CCCCC1")
    # Oxidations: each oxidant on primary, secondary and benzylic alcohols.
    for rxn, primary in (("5.9", "ox_primary_to_aldehyde"), ("5.10", "ox_primary_to_acid"), ("5.11", "ox_primary_to_aldehyde")):
        add(rxn, primary, "CCCCO")
        add(rxn, primary, "OCc1ccccc1")
        add(rxn, "ox_secondary_to_ketone", "OC1CCCCC1")
        add(rxn, "ox_secondary_to_ketone", "CC(O)c1ccccc1")
    add("7.22", "aldehyde_to_acid", "O=Cc1ccccc1")
    add("5.16", "epoxidation", "C=CC", "O=C(OO)c1cccc(Cl)c1")
    add("5.16", "epoxidation", "C=Cc1ccccc1", "O=C(OO)c1cccc(Cl)c1")
    add("5.21", "syn_diol", "C=CC")
    add("5.22", "diol_cleavage", "CC(O)C(C)O")
    add("5.22", "diol_cleavage", "CC(O)CO")
    # Carbonyl additions on aryl aldehydes and ketones, and aryl Grignards.
    for co in ("O=Cc1ccccc1", "CC(=O)c1ccccc1"):
        add("7.1", "grignard_add", co, "C[Mg]Br")
        add("7.3", "grignard_add", co, "[Li]C")
        add("7.7", "hydride", co)
        add("7.5", "cyanohydrin", co, "C#N")
    for co in ("CC(C)=O", "C=O", "CCC=O", "O=C1CCCCC1", "O=Cc1ccccc1"):
        add("7.1", "grignard_add", co, "Br[Mg]c1ccccc1")
    add("7.1", "grignard_add", "O=C1CCCCC1", "C[Mg]Br")
    add("7.1", "grignard_add", "C=O", "C[Mg]Br")
    add("7.3", "grignard_add", "O=C1CCCCC1", "[Li]C")
    add("7.7", "hydride", "CC(C)=O")
    add("7.15", "imine", "O=Cc1ccccc1", "CN")
    add("7.15", "imine", "CC(C)=O", "Nc1ccccc1")
    add("7.15", "imine", "O=Cc1ccccc1", "Nc1ccccc1")
    add("7.12", "cyclic_acetal", "O=Cc1ccccc1", "OCCO")
    add("7.8", "wittig", "O=Cc1ccccc1", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1")
    add("7.8", "wittig", "CC(C)=O", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1")
    add("7.2", "grignard_prep", "CCCCBr", "[Mg]")
    # Acid derivatives.
    add("8.21", "two_grignards", "CCOC(C)=O", "C[Mg]Br", "C[Mg]Br")
    add("X.14", "two_grignards", "CC(=O)Cl", "C[Mg]Br", "C[Mg]Br")
    add("8.18", "lah_ester", "CCOC(C)=O")
    add("8.19", "lah_amide", "CC(N)=O")
    add("8.19", "lah_amide", "NC(=O)c1ccccc1")
    add("X.6", "lah_acid", "CC(=O)O")
    add("8.20", "dibal_ester", "CCOC(C)=O")
    add("8.9", "acyl_neutral", "CC(=O)Cl", "N")
    add("8.9", "acyl_neutral", "CC(=O)Cl", "Nc1ccccc1")
    add("8.9", "acyl_neutral", "O=C(Cl)c1ccccc1", "CN")
    add("8.8", "acyl_neutral", "CC(=O)Cl", "Oc1ccccc1")
    add("8.8", "acyl_neutral", "O=C(Cl)c1ccccc1", "CCO")
    add("8.11", "acyl_neutral", "O=C(O)c1ccccc1", "CO")
    add("8.12", "acyl_neutral", "COC(=O)c1ccccc1", "O")
    add("8.13", "saponification", "COC(=O)c1ccccc1")
    add("8.15", "amide_hydrolysis", "NC(=O)c1ccccc1")
    add("8.17", "nitrile_to_acid", "N#Cc1ccccc1")
    add("8.24", "nitrile_to_amine", "N#Cc1ccccc1")
    add("8.4", "decarboxylation", "O=C(O)CC(=O)O")
    add("8.6", "acid_to_chloride", "O=C(O)c1ccccc1", "O=S(Cl)Cl")
    add("8.1", "acid_deprot", "O=C(O)c1ccccc1")
    # Aromatic substitution on rings with one group: para and ortho for donors, meta for acceptors.
    for ring in ("Cc1ccccc1", "COc1ccccc1", "Clc1ccccc1", "Brc1ccccc1", "CCc1ccccc1"):
        add("3.1", "eas_br", ring, "BrBr")
        add("3.1", "eas_br_ortho", ring, "BrBr")
        add("3.2", "eas_cl", ring, "ClCl")
        add("3.2", "eas_cl_ortho", ring, "ClCl")
        add("X.8", "eas_nitro", ring, "O=[N+]([O-])O")
        add("X.8", "eas_nitro_ortho", ring, "O=[N+]([O-])O")
        add("3.6", "fc_acyl", ring, "CC(=O)Cl")
    for ring in ("O=[N+]([O-])c1ccccc1", "CC(=O)c1ccccc1", "O=C(O)c1ccccc1", "N#Cc1ccccc1", "O=Cc1ccccc1", "COC(=O)c1ccccc1"):
        add("X.8", "eas_br", ring, "BrBr", line="Br2, FeBr3")
        add("X.8", "eas_nitro", ring, "O=[N+]([O-])O", line="HNO3, H2SO4, heat")
    add("3.6", "fc_acyl", "c1ccccc1", "O=C(Cl)c1ccccc1")
    add("3.6", "fc_acyl", "c1ccccc1", "CCC(=O)Cl")
    for rcl in ("CC(C)(C)Cl", "CCCl", "CCl"):
        add("3.5", "fc_alkyl", "c1ccccc1", rcl)
    for rcl in ("CCCCl", "CCCCCl", "CC(C)CCl"):
        add("3.5", "fc_alkyl", "c1ccccc1", rcl)
        add("3.5", "fc_alkyl_shift", "c1ccccc1", rcl)
    add("3.9", "nitro_reduction", "Cc1ccc([N+](=O)[O-])cc1")
    add("3.11", "carbonyl_to_ch2", "O=C(CC)c1ccccc1")
    add("3.13", "benzylic_oxidation", "Cc1ccccc1")
    add("3.12", "nbs_benzylic", "Cc1ccccc1", "O=C1CCC(=O)N1Br")
    add("4.1", "snar", "O=[N+]([O-])c1ccc(Cl)cc1", "C[O-]")
    add("4.1", "snar", "O=[N+]([O-])c1ccc(Cl)cc1", "[OH-]")
    add("4.1", "snar", "O=[N+]([O-])c1ccc(F)cc1", "[OH-]")
    # Diels-Alder: more dienophiles.
    for diene in ("C=CC=C", "C=CC(=C)C", "C1=CCC=C1"):
        for phile in ("C=CC(C)=O", "C=CC(=O)OC", "C=CC#N"):
            add("X.9" if diene == "C1=CCC=C1" else "1.4", "diels_alder", diene, phile)
    add("1.4", "diels_alder", "C=CC=C", "C=C")
    add("X.9", "diels_alder", "C1=CCC=C1", "O=C1C=CC(=O)O1")
    # Alpha carbon.
    add("9.3", "alpha_bromination", "CC(C)=O", "BrBr")
    add("9.3", "alpha_bromination", "O=C1CCCCC1", "BrBr")
    add("9.12", "enolate_alkylation", "O=C1CCCCC1", "CCBr")
    add("9.13", "malonic", "CCOC(=O)CC(=O)OCC", "CI")
    add("9.13", "malonic", "CCOC(=O)CC(=O)OCC", "BrCc1ccccc1")
    add("9.14", "acetoacetic", "CCOC(=O)CC(C)=O", "CI")
    add("9.14", "acetoacetic", "CCOC(=O)CC(C)=O", "BrCc1ccccc1")
    add("9.7", "aldol_cond", "CC(=O)c1ccccc1", "O=Cc1ccccc1")
    # Amines.
    add("10.1", "amine_protonation", "CCN", "Cl")
    add("10.1", "amine_protonation", "CCN(CC)CC", "Cl")
    add("10.10", "diazotization", "Cc1ccc(N)cc1")
    # ---- round 3
    # Ether cleavage: HBr as well as HI for the SN2 at the methyl, so both pieces show with either acid.
    add("5.15", "ether_cleavage_sn2_one", "COC1CCCCC1", "Br")
    add("5.15", "ether_cleavage_sn2_one", "COC(C)C", "I")
    add("5.15", "ether_cleavage_sn2_one", "COC(C)C", "Br")
    add("5.15", "ether_cleavage_sn2_one", "CCOC", "I")
    add("5.15", "ether_cleavage_sn2_one", "CCOC", "Br")
    add("5.15", "ether_cleavage_alcohol", "CCOC")
    add("5.15", "ether_cleavage_alcohol", "COC(C)C")
    # SN1 at the tertiary or benzylic carbon: the catalogue's own example, then tert-butyl ethers.
    add("X.17", "scan_ether_cleavage_sn1", "CO[C@@H](C)c1ccccc1", "Br")
    for hx in ("Br", "I"):
        add("X.17", "scan_ether_cleavage_sn1", "COC(C)(C)C", hx)
        add("X.17", "scan_ether_cleavage_sn1", "CCOC(C)(C)C", hx)
    # NBS: the second end of the allyl radical.
    add("1.3", "scan_nbs_allylic_shift", "C=CCC", "O=C1CCC(=O)N1Br")
    add("1.3", "nbs_allylic", "C=CCC", "O=C1CCC(=O)N1Br")
    # Benzylic halogenation with the halogen and light.
    for x2 in ("BrBr", "ClCl"):
        add("0.13", "scan_benzylic_x2", "Cc1ccccc1", x2)
        add("0.13", "scan_benzylic_x2", "CCc1ccccc1", x2)
    # Saponification and acid hydrolysis that show the alcohol too.
    add("8.13", "scan_saponification", "CCOC(C)=O")
    add("8.13", "scan_saponification", "COC(=O)c1ccccc1")
    add("8.12", "scan_ester_hydrolysis", "CCOC(C)=O", "O")
    add("8.12", "scan_ester_hydrolysis", "COC(=O)c1ccccc1", "O")
    # Amide hydrolysis under base.
    add("8.15", "scan_amide_hydrolysis_base", "CC(N)=O", "[OH-]")
    add("8.15", "scan_amide_hydrolysis_base", "NC(=O)c1ccccc1", "[OH-]")
    # Anti-Markovnikov HBr on a trisubstituted alkene.
    add("0.7", "scan_hbr_peroxide_internal", "CC1=CCCCC1", "Br")
    add("0.7", "scan_hbr_peroxide_internal", "CC=C(C)C", "Br")
    # Haloform on methyl ketones without a ring.
    add("9.4", "haloform", "CCC(C)=O")
    add("9.4", "haloform", "CC(C)=O")
    # Reductive amination of an aryl aldehyde.
    add("7.19", "reductive_amination", "O=Cc1ccccc1", "CN")
    add("10.3", "reductive_amination", "O=Cc1ccccc1", "N")
    # Gabriel on plain primary halides.
    add("10.4", "gabriel", "CCCCBr")
    add("10.4", "gabriel", "CCBr")
    # NaBH4 on a ketone that also carries an ester or a nitro group: only the ketone is reduced.
    add("7.7", "scan_hydride_selective", "CCOC(=O)CC(C)=O")
    add("7.7", "scan_hydride_selective", "CC(=O)c1ccc([N+](=O)[O-])cc1")
    add("7.7", "scan_hydride_selective", "COC(=O)CCC(C)=O")
    # Wittig on more carbonyls.
    add("7.8", "wittig", "CCCC=O", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1")
    add("7.8", "wittig", "CCC(C)=O", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1")
    return out


# ------------------------------------------------------------------ reactions the catalogue does not have
# Each rule is tried on its example and must give exactly the typed product, as the catalogue's own rows do.
NOT3 = "!$(C([#6])([#6])[#6])"
BRANCH_NEXT = "$([CH1][CX4;$(C([#6])([#6])[#6])])"
NEW_RULES = {
    "scan_ozonolysis": ["[CX3:1]=[CX3:2]>>([C:1]=O.[C:2]=O)"],
    "scan_finkelstein": [f"[CX4;{NOT3}:1][Cl,Br].[I-:3]>>[C:1][I+0:3]"],
    "scan_roh_hx_secondary": [f"[CX4;H1;$(C([#6])[#6]);!{BRANCH_NEXT}:1][OX2H].[Br,Cl,I;H1:3]>>[C:1][*:3]"],
    "scan_alkyne_h2": ["[CX2:1]#[CX2:2]>>[C:1][C:2]"],
    "scan_alkyne_lindlar": ["[CX2:1]#[CX2:2]>>[C:1]=[C:2]"],
    "scan_alkyne_na_nh3": ["[CX2;H0:1]#[CX2;H0:2]>>[C:1]=[C:2]"],
    "scan_alkyne_hx": ["[CH1:1]#[CX2:2].[Cl,Br;H1:3]>>[C:1]=[C:2][*:3]"],
    "scan_alkyne_hx_two": ["[CH1:1]#[CX2:2].[Cl,Br;H1:3].[Cl,Br;H1:4]>>[C:1][C:2]([*:3])[*:4]"],
    "scan_alkyne_hydration": ["[CH1:1]#[CX2:2].[OH2:3]>>[C:1][C:2]=[O:3]", "[CX2;H0:1]#[CX2;H0:2].[OH2:3]>>[C:1][C:2]=[O:3]"],
    "scan_alkyne_hydroboration": ["[CH1:1]#[CX2:2].[OH2:3]>>[O:3]=[C:1][C:2]"],
    "scan_alkyne_deprotonation": ["[CH1:1]#[CX2:2].[NH2-]>>[C-:1]#[C:2]"],
    "scan_acetylide_alkylation": [f"[CH1:1]#[CX2:2].[CH3,$([CH2][#6]):3][Br,I]>>[C:3][C:1]#[C:2]"],
    "scan_acetylide_anion_alkylation": [f"[C-:1]#[CX2:2].[CH3,$([CH2][#6]):3][Br,I]>>[C:3][C+0:1]#[C:2]"],
    "scan_alkyne_x2": ["[CX2:1]#[CX2:2].[Br,Cl:3][Br,Cl:4]>>[*:3][C:1]=[C:2][*:4]"],
    # Round 3. The allyl radical has two ends: Br lands on either one (1.3 shows both, unranked).
    "scan_nbs_allylic_shift": ["[CX3:1]=[CX3:2][CX4;!H0:3].O=C1CCC(=O)N1[Br:4]>>[Br:4][C:1][C:2]=[C:3]"],
    # Br2 or Cl2 with light at a benzylic C-H.
    "scan_benzylic_x2": ["[CX4;!H0;$(Cc):1].[Br,Cl][Br,Cl:3]>>[C:1][*:3]"],
    # SN1 at a tertiary or secondary benzylic carbon: that carbon takes the halide, the other side leaves as the alcohol.
    "scan_ether_cleavage_sn1": ["[CX4;$(C([#6])([#6])[#6]),$([CH1](c)):1][OX2:2][CX4;H2,H3:3].[I,Br;H1:4]>>([C:1][*:4].[C:3][O:2])"],
    # An aryl C-O bond is not broken: the methyl takes the halide, the ring keeps the O as a phenol.
    "scan_aryl_ether_cleavage": ["[c:1][OX2:2][CH3:3].[I,Br;H1:4]>>([c:1][O:2].[C:3][*:4])"],
    # Two primary carbons, no ring: SN2 at either. Only a symmetrical ether gives one answer.
    "scan_ether_cleavage_primary": ["[CX4;H2;!R;!$(Cc):1][OX2:2][CX4;H2;!R;!$(Cc):3].[I,Br;H1:4]>>([C:1][*:4].[C:3][O:2])"],
    "scan_saponification": ["[CX3:1](=[O:2])[OX2:3][CX4:4]>>([C:1](=[O:2])[O-].[O:3][C:4])"],
    "scan_ester_hydrolysis": ["[CX3:1](=[O:2])[OX2:3][CX4:4].[OH2:5]>>([C:1](=[O:2])[O:5].[O:3][C:4])"],
    "scan_amide_hydrolysis_base": ["[CX3:1](=[O:2])[NX3;H2:3].[OH-:4]>>([C:1](=[O:2])[O-:4].[N:3])"],
    "scan_grignard_water": ["[CX4:1][Mg].[OH2]>>[C:1]", "[c:1][Mg].[OH2]>>[c:1]"],
    # The alkylated ester, before any acid or heat (step 2 of the malonic and acetoacetic syntheses).
    "scan_malonic_alkylation": ["[CX4;H2:1]([CX3:2](=[O:3])[OX2:4][CX4:5])[CX3:6](=[O:7])[OX2:8][CX4:9].[CX4:10][Br,I]>>[C:10][C:1]([C:2](=[O:3])[O:4][C:5])[C:6](=[O:7])[O:8][C:9]"],
    "scan_acetoacetic_alkylation": ["[CX4;H2:1]([CX3;$(C[CH3]):2]=[O:3])[CX3:6](=[O:7])[OX2:8][CX4:9].[CX4:10][Br,I]>>[C:10][C:1]([C:2]=[O:3])[C:6](=[O:7])[O:8][C:9]"],
    # Hydride opens an epoxide at the CH2 (SN2 at the less hindered carbon).
    "scan_epoxide_lah": ["[CH2:1]1[O:2][CX4:3]1>>[C:1][C:3][O:2]"],
    # Anti-Markovnikov HBr on a trisubstituted alkene: Br on the carbon with the H.
    "scan_hbr_peroxide_internal": ["[CX3;H1:1]=[CX3;H0:2].[Br;H1:3]>>[Br:3][C:1][C:2]"],
    # Aniline is so activated that Br2 fills both ortho and the para position, with no Lewis acid.
    "scan_aniline_tribromination": ["[NX3;H2;!$(NC=O):7][c:1]1[cH:2][cH:3][cH:4][cH:5][cH:6]1.[Br][Br]>>[N:7][c:1]1[c:2](Br)[c:3][c:4](Br)[c:5][c:6]1Br"],
    # NaBH4 reduces an aldehyde or ketone and leaves an ester, acid or nitro group alone.
    "scan_hydride_selective": ["[CX3;!$(C[O,N,Cl,S]):1]=[O:2]>>[C:1][O:2]"],
}
# id, name, rule, catalogue-style line, feed, the product RDKit must give, starting groups, (tags, also), co-reactants, label
NEW_ROWS = [
    ("S.1", "Ozonolysis (reductive workup)", "scan_ozonolysis", "1. O3  2. (CH3)2S", ["C1=CCCCC1"], "O=CCCCCC=O", ["alkene"], (["o3"], []), [], ""),
    ("S.1", "Ozonolysis (reductive workup)", "scan_ozonolysis", "1. O3  2. (CH3)2S", ["CC=C(C)C"], "CC(C)=O.CC=O", ["alkene"], (["o3"], []), [], ""),
    ("S.1", "Ozonolysis (reductive workup)", "scan_ozonolysis", "1. O3  2. (CH3)2S", ["C=Cc1ccccc1"], "C=O.O=Cc1ccccc1", ["alkene"], (["o3"], []), [], ""),
    ("S.2", "Finkelstein (halide exchange)", "scan_finkelstein", "NaI, acetone", ["CCCCBr", "[I-]"], "CCCCI", ["alkyl_halide"], ([], []), [], ""),
    ("S.2", "Finkelstein (halide exchange)", "scan_finkelstein", "NaI, acetone", ["CCCCCl", "[I-]"], "CCCCI", ["alkyl_halide"], ([], []), [], ""),
    ("S.3", "Alkyne hydrogenation (to the alkane)", "scan_alkyne_h2", "H2 (excess), Pd/C", ["CC#CC"], "CCCC", ["alkyne"], (["h2pd"], []), [], ""),
    ("S.3", "Alkyne hydrogenation (to the alkane)", "scan_alkyne_h2", "H2 (excess), Pd/C", ["C#CCCCC"], "CCCCCC", ["alkyne"], (["h2pd"], []), [], ""),
    ("S.4", "Lindlar reduction (to the cis alkene)", "scan_alkyne_lindlar", "H2, Lindlar catalyst", ["CC#CC"], "CC=CC", ["alkyne"], (["lindlar"], []), [], ""),
    ("S.4", "Lindlar reduction (to the cis alkene)", "scan_alkyne_lindlar", "H2, Lindlar catalyst", ["C#CCCCC"], "C=CCCCC", ["alkyne"], (["lindlar"], []), [], ""),
    ("S.5", "Dissolving metal reduction (to the trans alkene)", "scan_alkyne_na_nh3", "Na, NH3 (liquid)", ["CC#CC"], "CC=CC", ["alkyne"], (["na_nh3"], []), [], ""),
    ("S.6", "HX addition to a terminal alkyne", "scan_alkyne_hx", "{1|HX} (1 equiv.)", ["C#CC", "Br"], "C=C(C)Br", ["alkyne"], ([], []), [], ""),
    ("S.6", "HX addition to a terminal alkyne", "scan_alkyne_hx", "{1|HX} (1 equiv.)", ["C#CC", "Cl"], "C=C(C)Cl", ["alkyne"], ([], []), [], ""),
    ("S.6", "HX addition to a terminal alkyne", "scan_alkyne_hx_two", "{1|HX} (2 equiv.)", ["C#CC", "Br", "Br"], "CC(C)(Br)Br", ["alkyne"], ([], []), [], ""),
    ("S.7", "Alkyne hydration (Markovnikov, to the ketone)", "scan_alkyne_hydration", "HgSO4, H2SO4, H2O", ["C#CC", "O"], "CC(C)=O", ["alkyne"], (["hgso4"], []), [], ""),
    ("S.7", "Alkyne hydration (Markovnikov, to the ketone)", "scan_alkyne_hydration", "HgSO4, H2SO4, H2O", ["CC#CC", "O"], "CCC(C)=O", ["alkyne"], (["hgso4"], []), [], ""),
    ("S.8", "Alkyne hydroboration-oxidation (to the aldehyde)", "scan_alkyne_hydroboration", "1. R2BH (disiamylborane or 9-BBN)  2. H2O2, NaOH", ["C#CC", "O"], "CCC=O", ["alkyne"], (["bh3"], []), [], ""),
    ("S.9", "Alkyne deprotonation (acetylide formation)", "scan_alkyne_deprotonation", "NaNH2", ["C#CC", "[NH2-]"], "[C-]#CC", ["alkyne"], ([], []), [], ""),
    ("S.10", "Acetylide alkylation", "scan_acetylide_alkylation", "1. NaNH2  2. the alkyl halide (methyl or primary)", ["C#CC", "CCCCBr"], "CCCCC#CC", ["alkyne"], ([], []), ["[NH2-]"], ""),
    ("S.10", "Acetylide alkylation", "scan_acetylide_alkylation", "1. NaNH2  2. the alkyl halide (methyl or primary)", ["C#CC", "CI"], "CC#CC", ["alkyne"], ([], []), ["[NH2-]"], ""),
    ("S.10", "Acetylide alkylation", "scan_acetylide_anion_alkylation", "The alkyl halide (methyl or primary)", ["[C-]#CC", "CCCCBr"], "CCCCC#CC", ["alkyl_halide"], ([], []), [], ""),
    ("S.10", "Acetylide alkylation", "scan_acetylide_anion_alkylation", "The alkyl halide (methyl or primary)", ["[C-]#C", "CCCCBr"], "C#CCCCC", ["alkyl_halide"], ([], []), [], ""),
    ("S.11", "Halogenation of an alkyne (1 equiv., anti)", "scan_alkyne_x2", "{1|X2} (1 equiv.)", ["CC#CC", "BrBr"], "CC(Br)=C(C)Br", ["alkyne"], ([], []), [], ""),
    # Round 3.
    ("S.4", "Lindlar reduction (to the cis alkene)", "scan_alkyne_lindlar", "H2, Lindlar catalyst", ["C(#Cc1ccccc1)c1ccccc1"], "C(=Cc1ccccc1)c1ccccc1", ["alkyne"], (["lindlar"], []), [], ""),
    ("S.4", "Lindlar reduction (to the cis alkene)", "scan_alkyne_lindlar", "H2, Lindlar catalyst", ["C=CC#CC"], "C=CC=CC", ["alkyne"], (["lindlar"], []), [], ""),
    ("S.5", "Dissolving metal reduction (to the trans alkene)", "scan_alkyne_na_nh3", "Na, NH3 (liquid)", ["C(#Cc1ccccc1)c1ccccc1"], "C(=Cc1ccccc1)c1ccccc1", ["alkyne"], (["na_nh3"], []), [], ""),
    ("S.12", "Aryl methyl ether cleavage", "scan_aryl_ether_cleavage", "{1|HX}, heat", ["COc1ccccc1", "I"], "CI.Oc1ccccc1", ["ether"], ([], ["heat"]), [], ""),
    ("S.12", "Aryl methyl ether cleavage", "scan_aryl_ether_cleavage", "{1|HX}, heat", ["COc1ccccc1", "Br"], "CBr.Oc1ccccc1", ["ether"], ([], ["heat"]), [], ""),
    ("S.13", "Ether cleavage with HI or HBr (two primary carbons)", "scan_ether_cleavage_primary", "{1|HX} (1 equiv.), heat", ["CCOCC", "Br"], "CCBr.CCO", ["ether"], ([], ["heat"]), [], ""),
    ("S.13", "Ether cleavage with HI or HBr (two primary carbons)", "scan_ether_cleavage_primary", "{1|HX} (1 equiv.), heat", ["CCOCC", "I"], "CCI.CCO", ["ether"], ([], ["heat"]), [], ""),
    ("S.14", "Grignard reagent + water (protonation)", "scan_grignard_water", "H2O (any O-H or N-H acid)", ["C[Mg]Br", "O"], "C", ["organometallic"], ([], ["h3o"]), [], ""),
    ("S.14", "Grignard reagent + water (protonation)", "scan_grignard_water", "H2O (any O-H or N-H acid)", ["CC[Mg]Br", "O"], "CC", ["organometallic"], ([], ["h3o"]), [], ""),
    ("S.14", "Grignard reagent + water (protonation)", "scan_grignard_water", "H2O (any O-H or N-H acid)", ["Br[Mg]c1ccccc1", "O"], "c1ccccc1", ["organometallic"], ([], ["h3o"]), [], ""),
    ("S.15", "Malonic ester alkylation (before the acid step)", "scan_malonic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(=O)OCC", "CCCCBr"], "CCCCC(C(=O)OCC)C(=O)OCC", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.15", "Malonic ester alkylation (before the acid step)", "scan_malonic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(=O)OCC", "CI"], "CCOC(=O)C(C)C(=O)OCC", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.15", "Malonic ester alkylation (before the acid step)", "scan_malonic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(=O)OCC", "BrCc1ccccc1"], "CCOC(=O)C(Cc1ccccc1)C(=O)OCC", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.16", "Acetoacetic ester alkylation (before the acid step)", "scan_acetoacetic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(C)=O", "CCCCBr"], "CCCCC(C(C)=O)C(=O)OCC", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.16", "Acetoacetic ester alkylation (before the acid step)", "scan_acetoacetic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(C)=O", "CI"], "CCOC(=O)C(C)C(C)=O", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.16", "Acetoacetic ester alkylation (before the acid step)", "scan_acetoacetic_alkylation", "1. NaOEt  2. the alkyl halide", ["CCOC(=O)CC(C)=O", "BrCc1ccccc1"], "CCOC(=O)C(Cc1ccccc1)C(C)=O", ["ester"], ([], []), ["CC[O-]"], ""),
    ("S.17", "Epoxide opening with LiAlH4", "scan_epoxide_lah", "1. LiAlH4  2. H3O+", ["CC1CO1"], "CC(C)O", ["epoxide"], (["lialh4"], []), [], ""),
    ("S.17", "Epoxide opening with LiAlH4", "scan_epoxide_lah", "1. LiAlH4  2. H3O+", ["C1CO1"], "CCO", ["epoxide"], (["lialh4"], []), [], ""),
    ("S.17", "Epoxide opening with LiAlH4", "scan_epoxide_lah", "1. LiAlH4  2. H3O+", ["c1ccc(C2CO2)cc1"], "CC(O)c1ccccc1", ["epoxide"], (["lialh4"], []), [], ""),
    ("S.18", "Bromination of aniline (both ortho and the para position)", "scan_aniline_tribromination", "Br2, H2O (no Lewis acid needed)", ["Nc1ccccc1", "BrBr"], "Nc1c(Br)cc(Br)cc1Br", ["aryl_amine"], ([], []), [], ""),
]
# Slots a rule fills when the student leaves them empty, where the catalogue's examples disagree or the rule is new.
FILL = {
    "hydration": [None, "O"],
    "hx_markovnikov": [None, "Br"], "hx_direct": [None, "Br"], "hx_shift_hydride": [None, "Br"], "hx_shift_methyl": [None, "Br"],
}

# ------------------------------------------------------------------ stereo
# Flat rules decide WHICH product. These decide its wedges, and only these: every other product is drawn flat.
# INVERT: SN2 at a stereocenter inverts it. The script writes the inverting form of the rule and checks it
# against the catalogue's own (R)-2-bromobutane row.
INVERT = ["sn2_cyanide", "sn2_anion", "sn2_azide", "sn2_amine_salt", "sn2_amine_free", "scan_finkelstein", "roh_pbr3", "roh_socl2", "roh_appel"]
# RETAIN: the stereocenter's bonds are not touched (the O-S bond forms, not a bond to carbon).
RETAIN = ["sulfonate_formation", "williamson"]
STEREO_RULES = {
    "scan_alkyne_lindlar": ["[*:3][C:1]#[C:2][*:4]>>[*:3]/[C:1]=[C:2]\\[*:4]"],
    "scan_alkyne_na_nh3": ["[*:3][C:1]#[C:2][*:4]>>[*:3]/[C:1]=[C:2]/[*:4]"],
    "scan_alkyne_x2": ["[*:5][C:1]#[C:2][*:6].[Br,Cl:3][Br,Cl:4]>>[*:5]/[C:1]([*:3])=[C:2](\\[*:4])[*:6]"],
}
# Stereo fixtures: (rule, feed with wedges, the product with wedges). Checked in Python here and in the browser's RDKit by the tests.
STEREO_FIXTURES = [
    ("sn2_cyanide", ["CC[C@@H](C)Br", "[C-]#N"], "CC[C@H](C)C#N"),
    ("sn2_anion", ["CC[C@@H](C)Br", "[OH-]"], "CC[C@H](C)O"),
    ("sn2_anion", ["C[C@H]1CC[C@@H](Br)CC1", "[OH-]"], "C[C@H]1CC[C@H](O)CC1"),
    ("roh_pbr3", ["CC[C@@H](C)O", "BrP(Br)Br"], "CC[C@H](C)Br"),
    ("sulfonate_formation", ["CC[C@@H](C)O", "Cc1ccc(S(=O)(=O)Cl)cc1"], "CC[C@@H](C)OS(=O)(=O)c1ccc(C)cc1"),
    ("williamson", ["CC[C@@H](C)O", "CI"], "CC[C@@H](C)OC"),
    ("scan_alkyne_lindlar", ["CCC#CC"], "CC/C=C\\C"),
    ("scan_alkyne_na_nh3", ["CCC#CC"], "CC/C=C/C"),
    ("scan_alkyne_x2", ["CC#CC", "BrBr"], "C/C(Br)=C(/C)Br"),
]
