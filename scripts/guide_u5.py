"""
Unit 5 guidebook drawings, derived with RDKit.

    python scripts/guide_u5.py          writes src/game/guide/u5Guide.figures.ts
    python scripts/guide_u5.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 5 lesson in the
guidebook. Every starting material is a SMILES, mostly from scripts/u5_pools.py's
S table, and every product is made by that script's own rules: swap() and
sn1() for substitution, sn2_3d() for a backside attack placed in 3D, e1() and
zaitsev() for dehydration, oxidize(), tosylate(), o_alkylate(), silyl_off(),
markovnikov(), ether_cleave(), add_across() and open_epoxide(), diol_cleave(),
pinacol() and s_oxidize(). So the guide and the questions follow one rule.
Where the pool carries stereochemistry the drawing has wedges, and Unit 1's
mol() reads each wedge drawing back with RDKit before it is written. Every
name, R and S included, is read back by OPSIN as the drawing. A failed check
stops the script and nothing is written.

A fused epoxide carbon has no bond outside its rings to wedge, so cyclohexene
oxide is drawn flat: a three-membered ring on a six-membered one can only be
cis-fused, which is how the textbook draws it too.

WHAT IT DOES NOT OWN. The words: src/game/guide/u5Guide.ts, where every line
quotes a Unit 5 pool entry word for word (test/guideU5.test.ts holds that).
The drawing rules are Unit 1's (guide_u1.py, through guide_kit.py).

Every example is a draft (placeholder: true) until the owner signs it off.
"""
from __future__ import annotations

import sys

import u5_pools as u5
from guide_kit import charge_edit, draw, mol, react, PLUS, arrow, canon, focus, header, named, only, opsin, run, show_pairs

BREAK = {"kind": "break"}
S = u5.S


def oh(smiles: str) -> tuple[int, int]:
    return u5.the_oh(smiles)


def read_diol_names() -> None:
    """Every R/S name the diols below can take, read in one OPSIN run.
    Asked one at a time, each name starts Java again and the check takes minutes."""
    names = [f"({a}{x},{b}{y})-{stem}" for stem, a, b in (
        ("cyclohexane-1,2-diol", 1, 2), ("cyclopentane-1,2-diol", 1, 2), ("butane-2,3-diol", 2, 3),
    ) for x in "RS" for y in "RS"]
    for name, smiles in zip(names, u5.run_opsin(names)):
        assert smiles, name
        u5._OPSIN[name] = canon(smiles)


def build() -> dict:
    read_diol_names()
    ex: dict[str, dict] = {}

    # STAGE A: alcohols.
    r2 = S["r2butanol"]
    inverted = canon(u5.sn2_3d(r2, *oh(r2), "Br"))
    m3 = S["3mb2ol"]
    hbr = canon(u5.sn1(m3, *oh(m3), "Br"))
    ex["u5-roh-rx"] = {
        "caption": "PBr₃ never makes a cation. Bromide attacks from behind, so R becomes S. HBr goes through a cation, which shifts once to become tertiary.",
        "panels": [
            named(r2, "(R)-Butan-2-ol"), arrow("PBr₃"), focus(named(inverted, "(S)-2-Bromobutane", hi=("Br",))),
            BREAK,
            named(canon(m3), "3-Methylbutan-2-ol"), arrow("HBr"), focus(named(hbr, "2-Bromo-2-methylbutane", hi=("Br",))),
        ],
    }

    ex["u5-appel"] = {
        "caption": "No cation forms in the Appel, so nothing can shift. Br takes the place of the activated oxygen on C2.",
        "panels": [named(canon(m3), "3-Methylbutan-2-ol"), arrow("CBr₄", "PPh₃"), focus(named(canon(u5.swap(m3, *oh(m3), "Br")), "2-Bromo-3-methylbutane", hi=("Br",)))],
    }

    ots = canon(u5.tosylate(r2))
    c, o = u5.tosylate_atoms(ots)
    nitrile = canon(u5.sn2_3d(ots, c, o, "C#N"))
    ex["u5-tosylate"] = {
        "caption": "Only the O-H bond reacts, so the tosylate keeps R. Cyanide then attacks from behind, which is SN2 with inversion.",
        "panels": [
            named(r2, "(R)-Butan-2-ol"), arrow("TsCl", "pyridine"),
            focus(named(ots, "(R)-Butan-2-yl 4-methylbenzenesulfonate", label="(R)-Butan-2-yl tosylate", hi=("[CX4]O[SX4]",))),
            BREAK,
            named(ots, "(R)-Butan-2-yl 4-methylbenzenesulfonate", label="(R)-Butan-2-yl tosylate"), arrow("NaCN", "DMSO"),
            focus(named(nitrile, "(S)-2-Methylbutanenitrile", hi=("[CX4:1]-[C:2]#[N:3]",))),
        ],
    }

    dm = S["33dmb2ol"]
    acid_ene = u5.zaitsev(u5.e1(dm, *oh(dm)))
    pocl3_ene = only(u5.e1(dm, *oh(dm), allow_shift=False))
    ex["u5-dehydration"] = {
        "caption": "In hot acid the cation shifts a methyl, then the most substituted C=C forms. POCl₃ in pyridine makes no cation, so nothing shifts.",
        "panels": [
            named(canon(dm), "3,3-Dimethylbutan-2-ol"), arrow("H₂SO₄", "heat"), focus(named(canon(acid_ene), "2,3-Dimethylbut-2-ene", hi=("C=C",))),
            BREAK,
            named(canon(dm), "3,3-Dimethylbutan-2-ol"), arrow("POCl₃", "pyridine"), focus(named(canon(pocl3_ene), "3,3-Dimethylbut-1-ene", hi=("C=C",))),
        ],
    }

    pinacol = "CC(C)(O)C(C)(C)O"
    pinacolone, moved, _ = u5.pinacol(pinacol)
    assert moved == "C"
    cation = only(react("[C:1](-[OH])-[C:2]-[OH:3]>>[C+:1]-[C:2]-[OH:3]", pinacol))
    held_ion = only(react("[C+:1]-[C:2](-[OH:3])-[CH3:4]>>[C+0:1](-[C:4])-[C:2]=[OH+:3]", cation))
    assert charge_edit(held_ion, "O", 1, 0) == canon(pinacolone)
    ex["u5-pinacol"] = {
        "caption": "One OH leaves as water, a methyl shifts to the cation, and the other C-OH becomes C=O.",
        "panels": [
            named(pinacol, "2,3-Dimethylbutane-2,3-diol"), arrow("H₂SO₄", "−H₂O"), mol(cation, "Tertiary cation"),
            BREAK,
            mol(cation, "Tertiary cation"), arrow("CH₃ shifts"), mol(held_ion, "O holds the +", hi=("C=[OH+]",)),
            BREAK,
            mol(held_ion, "O holds the +"), arrow("−H⁺"), focus(named(canon(pinacolone), "3,3-Dimethylbutan-2-one", hi=("C=O",))),
        ],
    }

    pr = S["propanol"]
    ex["u5-oxidation"] = {
        "caption": "PCC takes a primary alcohol one level, to the aldehyde. Jones has water, so it goes on to the acid.",
        "panels": [
            named(pr, "Propan-1-ol"), arrow("PCC", "CH₂Cl₂"), focus(named(canon(only(u5.oxidize(pr, strong=False))), "Propanal", hi=("C=O",))),
            BREAK,
            named(pr, "Propan-1-ol"), arrow("CrO₃, H₂SO₄", "water"), focus(named(canon(only(u5.oxidize(pr, strong=True))), "Propanoic acid", hi=("C(=O)O",))),
        ],
    }

    pent = S["pentanol"]
    ex["u5-swern"] = {
        "caption": "Swern is dry and mild, so a primary alcohol stops at the aldehyde.",
        "panels": [named(pent, "Pentan-1-ol"), arrow("(COCl)₂, DMSO", "then Et₃N"), focus(named(canon(only(u5.oxidize(pent, strong=False))), "Pentanal", hi=("C=O",)))],
    }

    bromo = "CCCCBr"
    sulfide = "CCSCC"
    ex["u5-thiols"] = {
        "caption": "HS⁻ is a strong nucleophile, so Br leaves and SH takes its place. One equivalent of oxidant adds one S=O.",
        "panels": [
            named(bromo, "1-Bromobutane"), arrow("NaSH"), focus(named(canon(u5.swap(bromo, 3, 4, "S")), "Butane-1-thiol", hi=("[SH]",))),
            BREAK,
            named(sulfide, "Diethyl sulfide"), arrow("H₂O₂", "1 equiv"), focus(named(canon(u5.s_oxidize(sulfide, 1)), "Diethyl sulfoxide", hi=("S=O",))),
        ],
    }
    assert u5.s_level(u5.s_oxidize(sulfide, 1)) == 1

    # STAGE B: ethers.
    tbuo = "CC(C)(C)[O-]"
    assert u5.williamson_ok(tbuo, "CI") and not u5.williamson_ok("C[O-]", "CC(C)(C)Br")
    ether = canon(u5.swap("CI", 0, 1, "OC(C)(C)C"))
    methoxy = canon(u5.o_alkylate(r2, "C"))
    ex["u5-williamson"] = {
        "caption": "The bulky part rides on the alkoxide and the halide carbon is a methyl. The stereocenter's C-O bond is never broken, so R stays R.",
        "panels": [
            named(tbuo, "2-Methylpropan-2-olate"), PLUS, named("CI", "Iodomethane"), arrow("SN2"),
            focus(named(ether, "2-Methoxy-2-methylpropane", hi=("[CH3]O",))),
            BREAK,
            named(r2, "(R)-Butan-2-ol"), arrow("1. NaH", "2. CH₃I"), focus(named(methoxy, "(R)-2-Methoxybutane", hi=("[CH3]O",))),
        ],
    }

    alkene = "C=CC(C)(C)C"
    ex["u5-alkoxymerc"] = {
        "caption": "Mercury bridges the two alkene carbons, so no methyl can shift. Acid makes a free cation, and a methyl does shift.",
        "panels": [
            named(alkene, "3,3-Dimethylbut-1-ene"), arrow("1. Hg(OAc)₂, CH₃OH", "2. NaBH₄"),
            focus(named(canon(u5.markovnikov(alkene, "OC", allow_shift=False)), "2-Methoxy-3,3-dimethylbutane", hi=("[CH3]O",))),
            BREAK,
            named(alkene, "3,3-Dimethylbut-1-ene"), arrow("CH₃OH", "H₂SO₄"),
            focus(named(canon(u5.markovnikov(alkene, "OC", allow_shift=True)), "2-Methoxy-2,3-dimethylbutane", hi=("[CH3]O",))),
        ],
    }

    anisole, mtbe = "COc1ccccc1", "COC(C)(C)C"
    phenol, mei = sorted(u5.ether_cleave(anisole, "I", excess=True), key=lambda x: "c" not in x)
    assert canon(mei) == canon("CI"), mei
    tbui, meoh = sorted(u5.ether_cleave(mtbe, "I", excess=False), key=lambda x: len(x), reverse=True)
    assert canon(meoh) == canon("CO"), meoh
    ex["u5-cleavage"] = {
        "caption": "Iodide attacks the CH₃ carbon, so the O stays on the ring. A tertiary carbon cleaves by cation, which is SN1.",
        "panels": [
            named(anisole, "Methoxybenzene"), arrow("HI", "excess, heat"),
            focus(named(canon(phenol), "Phenol", hi=("[OH]",))), PLUS, focus(named(canon(mei), "Iodomethane", hi=("I",))),
            BREAK,
            named(mtbe, "2-Methoxy-2-methylpropane"), arrow("HI", "1 equiv"),
            focus(named(canon(tbui), "2-Iodo-2-methylpropane", hi=("I",))), PLUS, focus(named(canon(meoh), "Methanol")),
        ],
    }

    bu = S["butanol"]
    tbs = canon(u5.o_alkylate(bu, u5.TBS))
    assert canon(u5.silyl_off(tbs)) == canon(bu)
    ex["u5-protecting"] = {
        "caption": "The alcohol's O bonds to silicon, which masks the OH. Fluoride attacks silicon and the alcohol comes back unchanged.",
        "panels": [
            named(bu, "Butan-1-ol"), arrow("TBSCl", "imidazole"), focus(named(tbs, "tert-Butyl(butoxy)dimethylsilane", label="TBS ether", hi=("O[Si]",))),
            BREAK,
            named(tbs, "tert-Butyl(butoxy)dimethylsilane", label="TBS ether"), arrow("TBAF"), focus(named(canon(u5.silyl_off(tbs)), "Butan-1-ol", hi=("[OH]",))),
        ],
    }

    # STAGE C: epoxides and diols.
    z_ep = only(u5.add_across(S["zbut"], "epoxide"))
    assert u5.describe_set([z_ep]) == "meso"
    chox = only(u5.add_across(S["cyhexene"], "epoxide"))
    ex["u5-epoxidation"] = {
        "caption": "Both C-O bonds form at once on the same face, so the two methyls that were cis stay cis.",
        "panels": [
            named(canon(S["zbut"]), "(Z)-But-2-ene"), arrow("mCPBA"),
            focus(named(canon(z_ep), "(2R,3S)-2,3-Dimethyloxirane", label="cis-2,3-Dimethyloxirane", hi=("C1OC1",))),
            BREAK,
            named(S["cyhexene"], "Cyclohexene"), arrow("mCPBA"), focus(named(u5.flat(chox), "7-Oxabicyclo[4.1.0]heptane", label="Cyclohexene oxide", hi=("C1OC1",))),
        ],
    }

    # u5-sharpless (5 Dec 2026, owner default Q17): the allylic C=C of geraniol, found by u5_dec04's SMARTS. Drawn flat:
    # which mirror image a tartrate gives is cited in the lesson, never drawn here.
    import u5_dec04 as dec04
    dec04._bind(u5)
    ger_ep = dec04.allylic_epoxide_flat(dec04.GERANIOL)
    ex["u5-sharpless"] = {
        "caption": "Sharpless epoxidation reacts only with the allylic C=C, the one next to the OH. The other C=C stays.",
        "panels": [
            named(canon(dec04.GERANIOL), "(2E)-3,7-Dimethylocta-2,6-dien-1-ol", label="Geraniol"), arrow("Ti(OiPr)₄, TBHP", "(+)-DET"),
            focus(named(ger_ep, "[3-Methyl-3-(4-methylpent-3-en-1-yl)oxiran-2-yl]methanol", label="Epoxy alcohol", hi=("C1OC1",))),
        ],
    }

    dmox = S["dmox"]
    acid_open = only(u5.open_epoxide(dmox, True, "OC"))
    trans_set = u5.open_epoxide(chox, True, "O")
    assert u5.describe_set(trans_set) == "enantiomers"
    ex["u5-ep-acid"] = {
        "caption": "Under acid, methanol attacks the tertiary carbon. Water attacks from the back, so the two OH end up trans. One enantiomer of two is drawn.",
        "panels": [
            named(canon(dmox), "2,2-Dimethyloxirane"), arrow("CH₃OH", "H₂SO₄"), focus(named(canon(acid_open), "2-Methoxy-2-methylpropan-1-ol", hi=("[CH3]O",))),
            BREAK,
            named(u5.flat(chox), "7-Oxabicyclo[4.1.0]heptane", label="Cyclohexene oxide"), arrow("H₃O⁺"),
            focus(named(trans_set[0], u5.cip_name(trans_set[0], "cyclohexane-1,2-diol"), label="trans-Cyclohexane-1,2-diol, one enantiomer of two", hi=("[OH]",))),
        ],
    }

    base_open = only(u5.open_epoxide(dmox, False, "OC"))
    rpox = S["rpox"]
    kept = only(u5.open_epoxide(rpox, False, "OC", racemic=False))
    ex["u5-ep-base"] = {
        "caption": "Methoxide attacks by SN2 at the less crowded CH₂. That carbon is not a stereocenter, so the stereocenter keeps its arrangement.",
        "panels": [
            named(canon(dmox), "2,2-Dimethyloxirane"), arrow("NaOCH₃", "CH₃OH"), focus(named(canon(base_open), "1-Methoxy-2-methylpropan-2-ol", hi=("[CH3]O",))),
            BREAK,
            named(canon(rpox), "(R)-2-Methyloxirane"), arrow("NaOCH₃", "CH₃OH"), focus(named(canon(kept), "(R)-1-Methoxypropan-2-ol", hi=("[CH3]O",))),
        ],
    }

    z_syn = only(u5.add_across(S["zbut"], "syn"))
    assert u5.describe_set([z_syn]) == "meso"
    cis_diol = only(u5.add_across(S["cyhexene"], "syn"))
    ex["u5-syn-diol"] = {
        "caption": "OsO₄ adds both oxygens from one face. On a cis alkene that gives meso, and on a ring it puts both OH on the same face. NMO goes in with it and turns the used osmium back into OsO₄.",
        "panels": [
            named(canon(S["zbut"]), "(Z)-But-2-ene"), arrow("OsO₄, NMO"),
            focus(named(canon(z_syn), "(2R,3S)-Butane-2,3-diol", label="meso-Butane-2,3-diol", hi=("[OH]",))),
            BREAK,
            named(S["cyhexene"], "Cyclohexene"), arrow("OsO₄, NMO"),
            focus(named(canon(cis_diol), u5.cip_name(cis_diol, "cyclohexane-1,2-diol"), label="cis-Cyclohexane-1,2-diol", hi=("[OH]",))),
        ],
    }

    butanediol, ring_diol = "CC(O)C(C)O", "CC1(O)CCCCC1O"
    ethanal = set(u5.diol_cleave(butanediol))
    assert ethanal == {canon("CC=O")}, ethanal
    ex["u5-diol-cleave"] = {
        "caption": "HIO₄ cuts the C-C bond between the two OH carbons. In a ring the chain opens, and C1, with its methyl, becomes a ketone while C2 becomes an aldehyde.",
        "panels": [
            named(butanediol, "Butane-2,3-diol"), arrow("HIO₄"), focus(named(canon("CC=O"), "Ethanal", "two of them", hi=("C=O",))),
            BREAK,
            named(ring_diol, "1-Methylcyclohexane-1,2-diol"), arrow("HIO₄"), focus(named(canon(only(u5.diol_cleave(ring_diol))), "6-Oxoheptanal", hi=("C=O",))),
        ],
    }

    e_anti = u5.add_across(S["ebut"], "anti")
    assert u5.describe_set(e_anti) == "meso" and e_anti == u5.open_epoxide(u5.add_across(S["ebut"], "epoxide")[0], True, "O")
    z_anti = u5.add_across(S["zbut"], "anti")
    assert u5.describe_set(z_anti) == "enantiomers"
    rr, ss = sorted(z_anti, key=lambda x: u5.cip_name(x, "butane-2,3-diol", ("2", "3")) != "(2R,3R)-butane-2,3-diol")
    ex["u5-anti-diol"] = {
        "caption": "Epoxide then acid adds the two OH anti. A trans alkene gives meso, and a cis alkene gives the pair of enantiomers.",
        "panels": [
            named(canon(S["ebut"]), "(E)-But-2-ene"), arrow("1. mCPBA", "2. H₃O⁺"),
            focus(named(only(e_anti), "(2R,3S)-Butane-2,3-diol", label="meso-Butane-2,3-diol", hi=("[OH]",))),
            BREAK,
            named(canon(S["zbut"]), "(Z)-But-2-ene"), arrow("1. mCPBA", "2. H₃O⁺"),
            focus(named(rr, "(2R,3R)-Butane-2,3-diol", label="(2R,3R)", hi=("[OH]",))), PLUS,
            focus(named(ss, "(2S,3S)-Butane-2,3-diol", label="(2S,3S)", hi=("[OH]",))),
        ],
    }

    # u5-synthesis (30 Nov 2026): the lesson's worked route, run through scripts/u5_pools_nov30.run_route.
    import u5_pools_nov30 as nov30
    nov30._bind(u5)
    cpol = "OC1CCCC1"
    cpe = only(nov30.run_route(cpol, ["H2SO4"]))
    cpo = only(nov30.run_route(cpol, ["H2SO4", "mCPBA"]))
    route = nov30.run_route(cpol, ["H2SO4", "mCPBA", "H3O+"])
    assert route == u5.add_across("C1=CCCC1", "anti") and u5.describe_set(route) == "enantiomers", route
    ex["u5-synthesis"] = {
        "caption": "Work back from the target. Two OH on opposite faces come from opening an epoxide, the epoxide from an alkene, and the alkene from the alcohol. One enantiomer of two is drawn.",
        "panels": [
            named(canon(cpol), "Cyclopentanol"), arrow("H₂SO₄", "heat"), named(canon(cpe), "Cyclopentene"),
            BREAK,
            arrow("mCPBA"), named(u5.flat(cpo), "6-Oxabicyclo[3.1.0]hexane", label="Cyclopentene oxide"), arrow("H₃O⁺"),
            focus(named(route[0], u5.cip_name(route[0], "cyclopentane-1,2-diol"), label="trans-Cyclopentane-1,2-diol, one enantiomer of two", hi=("[OH]",))),
        ],
    }
    assert not u5.FAILURES, u5.FAILURES
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    r2, m3, dm = S["r2butanol"], S["3mb2ol"], S["33dmb2ol"]
    second = only(react("[C;H1:1]-[OH]>>[C+:1]", m3))
    shifted = only(react("[C+;H1:1]-[CX4;H1:2]>>[CH2+0:1]-[CH0+:2]", second))
    draw(ex, "u5-roh-rx", "shift", mol(second, "Secondary cation"), arrow("H shifts"), focus(mol(shifted, "Tertiary cation")))
    draw(ex, "u5-appel", "oxide", focus(named("O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "Triphenylphosphine oxide", hi=("P=O",))))
    ms = only(react("[OH:1]>>[O:1]S(C)(=O)=O", r2))
    draw(ex, "u5-tosylate", "mesylate", focus(named(ms, "(R)-Butan-2-yl methanesulfonate", label="(R)-Butan-2-yl mesylate", hi=("[CX4]O[SX4]",))))
    dm_cat = only(react("[C;H1:1]-[OH]>>[C+:1]", dm))
    dm_shift = only(react("[C+:1]-[C:2](-[CH3:3])(-[CH3:4])-[CH3:5]>>[C+0:1](-[C:3])-[C+:2](-[C:4])-[C:5]", dm_cat))
    draw(ex, "u5-dehydration", "shift", mol(dm_cat, "Secondary cation"), arrow("CH₃ shifts"), focus(mol(dm_shift, "Tertiary cation")))
    pentanal = canon(only(u5.oxidize(S["pentanol"], strong=False)))
    hydrate = only(react("[CX3H1:1]=[O:2]>>[C:1](-O)-[O:2]", pentanal))
    draw(ex, "u5-swern", "hydrate", named(pentanal, "Pentanal"), arrow("H₂O"), named(hydrate, "Pentane-1,1-diol", label="The hydrate", hi=("[OH]",)), BREAK,
         named(hydrate, "Pentane-1,1-diol", label="The hydrate"), arrow("CrO₃, H₂SO₄"), focus(named("CCCCC(=O)O", "Pentanoic acid", hi=("C(=O)O",))))
    draw(ex, "u5-thiols", "sulfone", named(canon(u5.s_oxidize("CCSCC", 1)), "Diethyl sulfoxide"), arrow("H₂O₂", "excess"), focus(named(canon(u5.s_oxidize("CCSCC", 2)), "Diethyl sulfone", hi=("S=O",))))
    thiol = "CCCCS"
    draw(ex, "u5-thiols", "disulfide", named(thiol, "Butane-1-thiol", label="Butane-1-thiol, two"), arrow("I₂", "mild oxidant"), focus(named(only(react("[SH:1].[SH:2]>>[S:1]-[S:2]", thiol, thiol)), "1-(Butyldisulfanyl)butane", label="A disulfide", hi=("S-S",))))
    bu = canon(S["butanol"])
    benzyl = only(react("[OH:1]>>[O:1]-Cc1ccccc1", bu))
    draw(ex, "u5-protecting", "benzyl", named(benzyl, "(Butoxymethyl)benzene", label="A benzyl ether", hi=("O-[CH2]-[#6;R]",)), arrow("H₂", "Pd/C"), focus(named(bu, "Butan-1-ol", hi=("[OH]",))), PLUS, named("Cc1ccccc1", "Toluene"))
    thp = only(react("[OH:1]>>[O:1]-C1CCCCO1", bu))
    draw(ex, "u5-protecting", "thp", named(bu, "Butan-1-ol"), PLUS, named("C1=COCCC1", "3,4-Dihydro-2H-pyran", label="Dihydropyran"), arrow("H⁺"), focus(named(thp, "2-Butoxyoxane", label="THP ether", hi=("[O]-[CH1]-[O]",))))
    draw(ex, "u5-alkoxymerc", "bridge", mol("CC(=O)O[Hg+]1CC1C(C)(C)C", "Mercury holds both carbons", hi=("[Hg]1CC1",)))
    propane_ox = "CC1CO1"
    draw(ex, "u5-epoxidation", "halohydrin", named("CC(O)CCl", "1-Chloropropan-2-ol", label="A halohydrin"), arrow("NaOH", "−Cl⁻"), focus(named(only(react("[OH:1]-[C:2]-[CH2:3]-Cl>>[O:1]1-[C:2]-[C:3]-1", "CC(O)CCl")), "2-Methyloxirane", hi=("C1OC1",))))
    draw(ex, "u5-ep-base", "grignard", named("C1CO1", "Oxirane"), arrow("1. CH₃CH₂MgBr", "2. H₃O⁺"), focus(named(only(react("[C:1]1-[O:2]-[C:3]-1>>[O:2]-[C:1]-[C:3]-CC", "C1CO1")), "Butan-1-ol", hi=("[OH]-[CH2]-[CH2]",))))
    dmox = canon(S["dmox"])
    draw(ex, "u5-ep-acid", "oxonium", mol(only(react("[C:1]1-[O:2]-[C:3]-1>>[C:1]1-[OH+:2]-[C:3]-1", dmox)), "O protonated", hi=("[CX4H0:1]-[OH+:2]",)), PLUS, show_pairs(named("CO", "Methanol"), "[OH]"))
    z_syn = only(u5.add_across(S["zbut"], "syn"))
    osmate = only(react("[C:1](-[OH:2])-[C:3]-[OH:4]>>[C:1]1-[O:2]-[Os](=O)(=O)-[O:4]-[C:3]-1", z_syn))
    draw(ex, "u5-syn-diol", "osmate", named(canon(S["zbut"]), "(Z)-But-2-ene"), arrow("OsO₄"), mol(osmate, "Osmate ester", hi=("[O;R]",)), BREAK,
         mol(osmate, "Osmate ester"), arrow("NMO, H₂O"), focus(named(canon(z_syn), "(2R,3S)-Butane-2,3-diol", label="meso-Butane-2,3-diol", hi=("[OH]",))))
    pair = sorted(u5.add_across(S["ebut"], "syn"), key=lambda x: u5.cip_name(x, "butane-2,3-diol", ("2", "3")) != "(2R,3R)-butane-2,3-diol")
    assert u5.describe_set(pair) == "enantiomers"
    draw(ex, "u5-syn-diol", "trans", named(canon(S["ebut"]), "(E)-But-2-ene"), arrow("OsO₄, NMO"), focus(named(pair[0], "(2R,3R)-Butane-2,3-diol", label="(2R,3R)", hi=("[OH]",))), PLUS, focus(named(pair[1], "(2S,3S)-Butane-2,3-diol", label="(2S,3S)", hi=("[OH]",))))
    ester = only(react("[C:1](-[OH:2])-[C:3]-[OH:4]>>[C:1]1-[O:2]-I(=O)(=O)(-O)-[O:4]-[C:3]-1", "CC(O)C(C)O"))
    draw(ex, "u5-diol-cleave", "ester", mol(ester, "The cyclic ester", hi=("[I;R]", "[C;R]-[C;R]")))
    ipa = "CC(C)O"
    draw(ex, "u5-oxidation", "ketone", named(ipa, "Propan-2-ol"), arrow("PCC"), focus(named(canon(only(u5.oxidize(ipa, strong=False))), "Propan-2-one", hi=("C=O",))))
    tbubr = "CC(C)(C)Br"
    draw(ex, "u5-williamson", "elimination", named(tbubr, "2-Bromo-2-methylpropane"), arrow("CH₃O⁻", "E2"), focus(named(only(react("[Br]-[C:1]-[CH3:2]>>[C:1]=[C:2]", tbubr)), "2-Methylprop-1-ene", hi=("C=C",))))
    mtbe_h = only(react("[CH3:1]-[O:2]-[CX4H0:3]>>[CH3:1]-[OH+:2]-[C:3]", "COC(C)(C)C"))
    draw(ex, "u5-cleavage", "cation", mol(mtbe_h, "O protonated", hi=("[CX4H0]-[O+]",)), arrow("C-O breaks"), focus(mol(only(react("[CH3]-[OH+]-[C:3]>>[C+:3]", mtbe_h)), "Tertiary cation")), PLUS, named("CO", "Methanol"))
    pair_ox = u5.add_across(S["ebut"], "epoxide")
    assert u5.describe_set(pair_ox) == "enantiomers", pair_ox
    trans_ox = next(x for x in pair_ox if canon(x) == opsin(["(2R,3R)-2,3-dimethyloxirane"])[0])
    draw(ex, "u5-anti-diol", "epoxide", named(canon(S["ebut"]), "(E)-But-2-ene"), arrow("mCPBA"), named(trans_ox, "(2R,3R)-2,3-Dimethyloxirane", label="trans-Epoxide, one of a pair", hi=("C1OC1",)), BREAK,
         named(trans_ox, "(2R,3R)-2,3-Dimethyloxirane", label="trans-Epoxide, one of a pair"), arrow("H₃O⁺", "from behind"), focus(named(canon(only(u5.add_across(S["ebut"], "anti"))), "(2R,3S)-Butane-2,3-diol", label="meso-Butane-2,3-diol", hi=("[OH]",))))
    # The activated oxygen each lesson talks about, made from the alcohol, and bromide pushing it out.
    lit = only(react("[OH:1]>>[OH+:1]-P(Br)Br", r2))
    draw(ex, "u5-roh-rx", "activated", mol(lit, "The activated oxygen", hi=("[OH+]-P",)), arrow("Br⁻", "from behind"), focus(named(canon(u5.sn2_3d(r2, *oh(r2), "Br")), "(S)-2-Bromobutane", hi=("Br",))))
    phos = only(react("[OH:1]>>[O:1]-[P+](c1ccccc1)(c1ccccc1)c1ccccc1", m3))
    draw(ex, "u5-appel", "activated", mol(phos, "The activated oxygen, on P", hi=("O-[P+]",)), arrow("Br⁻", "from behind"), focus(named(canon(u5.swap(m3, *oh(m3), "Br")), "2-Bromo-3-methylbutane", hi=("Br",))))
    return ex


HEAD = header("Unit 5", "scripts/guide_u5.py", "test/guideU5.test.ts", "U5_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u5Guide.figures.ts", HEAD))
