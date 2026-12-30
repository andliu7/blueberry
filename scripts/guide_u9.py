"""
Unit 9 guidebook drawings, derived with RDKit.

    python scripts/guide_u9.py          writes src/game/guide/u9Guide.figures.ts
    python scripts/guide_u9.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 9 lesson in the
guidebook. Each starting material is a SMILES; each product is MADE from it by
an RDKit reaction template (enolisation, alkylation, aldol, Claisen, Michael,
decarboxylation...), the graph edits scripts/u9_pools.py derives its answers
with. Every drawn structure carries the name the Unit 9 pool uses for it, and
OPSIN must read that name back as exactly the drawing, so the guide shows the
pool's own answer. A mismatch stops the script and nothing is written.

Where a rule picks between products (the kinetic enolate on the side with more
H, the thermodynamic one with the more substituted C=C, acid halogenation on
the more substituted enol, base halogenation running to CX3 on one carbon),
the rule is the pool's own, quoted in the guide words, and applied here by
counting atoms.

WHAT IT DOES NOT OWN. The words: src/game/guide/u9Guide.ts, where every line
quotes a Unit 9 pool entry word for word (test/guideU9.test.ts holds that).
The drawing rules are Unit 1's (guide_u1.py, through guide_kit.py).

Every example is a draft (placeholder: true) until the owner signs it off.
"""
from __future__ import annotations

import re
import sys

from rdkit import Chem

from guide_kit import NAME_CHECKS, PLUS, RES, ROOT, arrow, draw, focus, forms, header, mol, mol_panel, named, only, react, run, show_pairs

# A ketone or aldehyde C=O with an alpha carbon that carries an H.
ENOLISABLE = "[C;!H0:3]-[CX3:1]=[OX1:2]"


# Methanal and dimethylamine, joined with loss of water.
IMINIUM = only(react("[CH2:1]=O.[NH:2]>>[C:1]=[N+:2]", "C=O", "CNC"))


def pka(site: str) -> int:
    """The course's own number for this acid, read from packages/curriculum/src/pka.ts, so the drawing cannot drift from the questions."""
    text = (ROOT / "packages" / "curriculum" / "src" / "pka.ts").read_text(encoding="utf-8")
    at = text.index("export const MALONATE_PKA") if site == "MALONATE" else text.index(f"  {site}: Object.freeze")
    return int(re.search(r"pka: (\d+)", text[at:]).group(1))


def alpha_carbons(carbonyl: str) -> list[tuple[int, int]]:
    """(alpha carbon index, its H count) for every alpha carbon with an H."""
    m = Chem.MolFromSmiles(carbonyl)
    return sorted({(a, m.GetAtomWithIdx(a).GetTotalNumHs()) for a, _, _ in m.GetSubstructMatches(Chem.MolFromSmarts(ENOLISABLE.replace(":3", "").replace(":1", "").replace(":2", "")))})


def enol_at(carbonyl: str, alpha: int, charge: str = "") -> str:
    """The enol (or with charge '-', the enolate) whose C=C runs to this alpha carbon."""
    rw = Chem.RWMol(Chem.MolFromSmiles(carbonyl))
    c = next(n.GetIdx() for n in rw.GetAtomWithIdx(alpha).GetNeighbors()
             if any(b.GetBondType() == Chem.BondType.DOUBLE and b.GetOtherAtom(n).GetSymbol() == "O" for b in n.GetBonds()))
    o = next(b.GetOtherAtomIdx(c) for b in rw.GetAtomWithIdx(c).GetBonds() if b.GetBondType() == Chem.BondType.DOUBLE)
    rw.GetBondBetweenAtoms(c, o).SetBondType(Chem.BondType.SINGLE)
    rw.GetBondBetweenAtoms(c, alpha).SetBondType(Chem.BondType.DOUBLE)
    if charge == "-":
        rw.GetAtomWithIdx(o).SetFormalCharge(-1)
    for a in rw.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(rw)
    return Chem.MolToSmiles(rw)


def enol_beside(carbonyl: str, name: str, enols: list[tuple[int, str, str]], hi: str = "C=O") -> list[dict]:
    """A ketone and its enols, each enol drawn on the ketone's own atoms, so all of them come out one size and
    turned one way and only the coloured bonds differ. `enols` is (alpha carbon, name, the words shown under it)."""
    ketone, at = mol_panel(carbonyl, name, hi=(hi,))
    NAME_CHECKS.append((carbonyl, name))
    m = Chem.MolFromSmiles(carbonyl)
    out = [ketone]
    for alpha, enol_name, shown in enols:
        enol = enol_at(carbonyl, alpha)
        e = Chem.MolFromSmiles(enol)
        # The enol's C=C-OH, laid over the ketone's alpha carbon, C=O carbon and O; then every other atom follows.
        bare = Chem.RWMol(m)
        for b in bare.GetBonds():
            b.SetBondType(Chem.BondType.SINGLE)
        plain = Chem.RWMol(e)
        for b in plain.GetBonds():
            b.SetBondType(Chem.BondType.SINGLE)
        ca, cc, _ = e.GetSubstructMatch(Chem.MolFromSmarts("C=C[OH]"))
        match = next(k for k in plain.GetSubstructMatches(bare, uniquify=False) if k[alpha] == ca and e.GetAtomWithIdx(k[alpha]).GetSymbol() == "C" and k[_carbonyl_carbon(m, alpha)] == cc)
        pts = at.copy()
        for i, j in enumerate(match):
            pts[j] = at[i]
        NAME_CHECKS.append((enol, enol_name))
        out.append(mol_panel(enol, shown, pts, hi=("C=C[OH]",))[0])
    return out


def _carbonyl_carbon(m: Chem.Mol, alpha: int) -> int:
    """The C=O carbon this alpha carbon sits beside."""
    return next(c for a, c, _ in m.GetSubstructMatches(Chem.MolFromSmarts("[#6]-[CX3]=[OX1]")) if a == alpha)


def groups_on_double_bond(enol: str) -> int:
    """How many carbon groups sit on the enol's C=C. The OH is left out, since every enol has it."""
    m = Chem.MolFromSmiles(enol)
    a, b, _ = m.GetSubstructMatch(Chem.MolFromSmarts("C=C[OH]"))
    return sum(1 for i in (a, b) for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetSymbol() == "C" and n.GetIdx() not in (a, b))


def kinetic_alpha(carbonyl: str) -> int:
    """The pool's kinetic rule: the alpha carbon with more H (less hindered)."""
    sites = alpha_carbons(carbonyl)
    best = max(h for _, h in sites)
    picks = [a for a, h in sites if h == best]
    assert len(picks) == 1 or len({enol_at(carbonyl, a) for a in picks}) == 1, sites
    return picks[0]


def substituted_alpha(carbonyl: str) -> int:
    """The thermodynamic (and acid halogenation) rule: the more substituted
    enol C=C, so the alpha carbon with fewer H."""
    sites = alpha_carbons(carbonyl)
    fewest = min(h for _, h in sites)
    picks = [a for a, h in sites if h == fewest]
    assert len(picks) == 1, sites
    return picks[0]


def spread_ion(ion: str) -> list[dict]:
    """The dione's anion: the charge on each O and on the carbon between."""
    ends = []

    def name(m: Chem.Mol, atom: Chem.Atom) -> str:
        if atom.GetSymbol() == "C":
            return "On the carbon"
        ends.append(atom.GetIdx())
        return "On one O" if len(ends) == 1 else "On the other O"

    return forms(ion, name)


def on_alpha(carbonyl: str, alpha: int, group: str) -> str:
    """Bond `group` (a SMILES fragment, first atom attaches) to this alpha carbon."""
    rw = Chem.RWMol(Chem.MolFromSmiles(carbonyl))
    frag = Chem.MolFromSmiles(group)
    offset = rw.GetNumAtoms()
    combo = Chem.RWMol(Chem.CombineMols(rw, frag))
    combo.AddBond(alpha, offset, Chem.BondType.SINGLE)
    for a in combo.GetAtoms():
        a.SetNoImplicit(False)
        a.SetNumExplicitHs(0)
    Chem.SanitizeMol(combo)
    return Chem.MolToSmiles(combo)


def ring_size_formed(product: str, reactant: str) -> int:
    """The size of the one ring the product has beyond the reactant's rings."""
    p, r = Chem.MolFromSmiles(product), Chem.MolFromSmiles(reactant)
    new = [len(x) for x in p.GetRingInfo().AtomRings()]
    old = [len(x) for x in r.GetRingInfo().AtomRings()]
    for size in old:
        new.remove(size)
    assert len(new) == 1, (product, new)
    return new[0]


# Templates.
ALDOL_ADD = "[C;!H0:3]-[CX3:1]=[OX1:2].[CX3:4]=[OX1:5]>>[C:4](-[O:5])-[C:3]-[C:1]=[O:2]"
ALDOL_COND = "[C;H2,H3:3]-[CX3:1]=[OX1:2].[CX3:4]=[OX1:5]>>[C:4]=[C:3]-[C:1]=[O:2]"
CLAISEN = "[#6:1]-[CX3:2](=[OX1:3])-O-[CH2]-[CH3].[CH3:4]-[CX3:5](=[OX1:6])-[OX2:7]-[CH2:8]-[CH3:9]>>[#6:1]-[C:2](=[O:3])-[C:4]-[C:5](=[O:6])-[O:7]-[C:8]-[C:9]"
ACTIVE_CH2 = "[CH2:1](-[CX3:2]=[OX1:3])-[CX3:4]=[OX1:5]"
DECARBOX_ESTER = "[C:1](-[CX3:2](=[OX1:3])-O-C-C)-C(=O)-O-C-C>>[C:1]-[C:2](=[O:3])-O"
KETO_ESTER_TO_KETONE = "[CX3:1](=[OX1:2])-[C:3]-C(=O)-O-C-C>>[C:1](=[O:2])-[C:3]"

# Colours.
NEW_CC = ("[OH:3]-[CX4:1]-[CX4:2]-[CX3]=O",)
NEW_ACYL = ("[#6][CX3:1](=O)-[CX4:2]-C(=O)O",)
ENONE = ("C=CC=O",)


def build() -> dict:
    ex: dict[str, dict] = {}
    acetone = "CC(C)=O"
    butanone = "CCC(C)=O"
    cyclohexanone = "O=C1CCCCC1"
    methylcyclohexanone = "CC1CCCCC1=O"

    # STAGE A: enols and enolates.
    # One size and one way up for both (owner, 29 Dec 2026): the bonds that change are in colour instead of drawn larger.
    keto, enol = enol_beside(acetone, "Propan-2-one", [(alpha_carbons(acetone)[0][0], "Prop-1-en-2-ol", "Prop-1-en-2-ol")])
    ex["u9-tautomer"] = {
        "caption": "An α-H moves to the oxygen and the C=O becomes C=C. The atoms are the same, and only one H and one π bond have moved.",
        "panels": [keto, arrow("trace H⁺"), enol],
    }
    ex["u9-pka"] = {
        "caption": "The colored carbon holds the H that leaves. Two ketone C=O groups hold the charge best, two ester C=O groups a little less, and one C=O least.",
        "panels": [
            focus(named("CC(=O)CC(C)=O", "Pentane-2,4-dione", f"near pKa {pka('beta_dicarbonyl_alpha_ch')}", hi=("[C:2](=O)[CH2:1][C:3]=O",))), {"kind": "break"},
            focus(named("CCOC(=O)CC(=O)OCC", "Diethyl malonate", f"near pKa {pka('MALONATE')}", hi=("[C:2](=O)[CH2:1][C:3]=O",))), {"kind": "break"},
            focus(named(acetone, "Propan-2-one", f"near pKa {pka('ketone_alpha_ch')}", hi=("[CH3:1]-[C:2]=O",))), {"kind": "break"},
            focus(named("CCOC(C)=O", "Ethyl acetate", f"near pKa {pka('ester_alpha_ch')}", hi=("[CH3:1]-[C:2]=O",))),
        ],
    }
    enolate = enol_at(cyclohexanone, alpha_carbons(cyclohexanone)[0][0], "-")
    base = Chem.MolFromSmiles(enolate)
    forms = [m for m in Chem.ResonanceMolSupplier(base)]
    assert len(forms) == 2, enolate

    def charged_on(m: Chem.Mol) -> str:
        atom = next(a for a in m.GetAtoms() if a.GetFormalCharge() != 0)
        return "Charge on O" if atom.GetSymbol() == "O" else "Charge on C"

    first, coords = mol_panel(Chem.MolToSmiles(forms[0]), charged_on(forms[0]), source=forms[0])
    second, _ = mol_panel(Chem.MolToSmiles(forms[1]), charged_on(forms[1]), coords, source=forms[1])
    assert {first["name"], second["name"]} == {"Charge on O", "Charge on C"}
    ex["u9-enolate-res"] = {
        "caption": "An enolate is one ion drawn two ways, with the charge on O or on the α-carbon, and both ends can attack.",
        "panels": [focus(first), RES, focus(second)],
    }
    kinetic = enol_at(methylcyclohexanone, kinetic_alpha(methylcyclohexanone), "-")
    thermo = enol_at(methylcyclohexanone, substituted_alpha(methylcyclohexanone), "-")
    assert kinetic != thermo
    ex["u9-kvt-enolate"] = {
        "caption": "Cold, bulky LDA takes the most reachable H and gives the kinetic enolate. Warm, reversible ethoxide lets the enolates settle on the more substituted C=C.",
        "panels": [
            named(methylcyclohexanone, "2-Methylcyclohexanone"), arrow("LDA", "−78 °C"), focus(named(kinetic, "6-Methylcyclohex-1-en-1-olate", label="Kinetic", hi=("C=C[O-]",))),
            {"kind": "break"},
            named(methylcyclohexanone, "2-Methylcyclohexanone"), arrow("NaOEt", "warm EtOH"), focus(named(thermo, "2-Methylcyclohex-1-en-1-olate", label="Thermodynamic", hi=("C=C[O-]",))),
        ],
    }
    more_enol = enol_at(butanone, substituted_alpha(butanone))
    ex["u9-halo-acid"] = {
        "caption": "Acid forms the more substituted enol, toward the CH₂, and it attacks Br₂ once, which puts one bromine on that carbon.",
        "panels": [
            named(butanone, "Butan-2-one"), arrow("acetic acid"), named(more_enol, "But-2-en-2-ol", label="Its enol", hi=("C=C[OH]",)),
            {"kind": "break"},
            named(more_enol, "But-2-en-2-ol", label="Its enol"), arrow("Br₂"), focus(named(on_alpha(butanone, substituted_alpha(butanone), "Br"), "3-Bromobutan-2-one", hi=("[#6]-Br",))),
        ],
    }
    tribromo = only(react("[CH3:1]-[CX3:2]=[OX1:3]>>[C:1](-Br)(-Br)(-Br)-[C:2]=[O:3]", acetone))
    ex["u9-halo-base"] = {
        "caption": "Under base each Br makes the H left on that carbon more acidic, so the same carbon is hit until it is CBr₃. The tribromide does not last. Hydroxide cuts the CBr₃ off and leaves the carboxylate.",
        "panels": [
            named(acetone, "Propan-2-one"), arrow("excess Br₂", "NaOH"), named(tribromo, "1,1,1-Tribromopropan-2-one", label="Tribromide, not isolated", hi=("C(Br)(Br)Br",)),
            {"kind": "break"},
            named(tribromo, "1,1,1-Tribromopropan-2-one", label="Tribromide, not isolated"), arrow("HO⁻"),
            focus(named(only(react("[CX3:1](=[OX1:2])-C(Br)(Br)Br>>[C:1](=[O:2])-[O-]", tribromo)), "Acetate", hi=("C(=O)[O-]",))), PLUS,
            focus(named(only(react("C(=O)-[C:1](-[Br:2])(-[Br:3])-[Br:4]>>[C:1](-[Br:2])(-[Br:3])-[Br:4]", tribromo)), "Bromoform")),
        ],
    }
    acetophenone = "CC(=O)c1ccccc1"
    ex["u9-haloform"] = {
        "caption": "A methyl ketone's CH₃ is iodinated three times, then cut off as iodoform. The ring keeps the carbonyl carbon as a carboxylate.",
        "panels": [
            named(acetophenone, "Acetophenone"), arrow("excess I₂", "NaOH"),
            focus(named(only(react("[CH3]-[CX3:1](=[OX1:2])-[c:3]>>[O-]-[C:1](=[O:2])-[c:3]", acetophenone)), "Benzoate")), PLUS,
            focus(named(only(react("[CH3:1]-[CX3](=O)-c1ccccc1>>[C:1](-I)(-I)-I", acetophenone)), "Iodoform", hi=("C(I)(I)I",))),
        ],
    }

    # STAGE B: aldol and Claisen.
    ex["u9-aldol"] = {
        "caption": "One ethanal's enolate adds to the other's C=O. The new C-C bond joins the α-carbon to the carbonyl carbon, which makes a β-hydroxy aldehyde.",
        "panels": [named("CC=O", "Ethanal"), PLUS, named("CC=O", "Ethanal"), arrow("NaOH", "cold"), focus(named(only(react(ALDOL_ADD, "CC=O", "CC=O")), "3-Hydroxybutanal", hi=NEW_CC))],
    }
    acetone_enol = enol_at(acetone, alpha_carbons(acetone)[0][0])
    ex["u9-mannich"] = {
        "caption": "Methanal and dimethylamine make an iminium ion, and the ketone's enol attacks its CH₂, which gives a β-amino ketone.",
        "panels": [
            named(acetone, "Propan-2-one"), arrow("H⁺"), named(acetone_enol, "Prop-1-en-2-ol", label="Its enol", hi=("C=C[OH]",)),
            {"kind": "break"},
            named(acetone_enol, "Prop-1-en-2-ol", label="Its enol"), PLUS, mol(IMINIUM, "Iminium ion", hi=("C=[N+]",)), arrow("then base"),
            focus(show_pairs(named(on_alpha(acetone, alpha_carbons(acetone)[0][0], "CN(C)C"), "4-(Dimethylamino)butan-2-one", hi=("C(=O)[CH2:1]-[CH2:2]-[N:3]",)), "[#7]")),
        ],
    }
    ex["u9-aldol-cond"] = {
        "caption": "Heat takes the aldol further. The α-H and the β-OH leave as water, and the new C=C sits in conjugation with the C=O.",
        "panels": [named("CCC=O", "Propanal"), PLUS, named("CCC=O", "Propanal"), arrow("NaOH", "heat"), focus(named(only(react(ALDOL_COND.replace("[C;H2,H3:3]", "[CH2:3]"), "CCC=O", "CCC=O")), "2-Methylpent-2-enal", hi=ENONE))],
    }
    ex["u9-knoevenagel"] = {
        "caption": "The doubly activated CH₂ adds to the aldehyde, then water leaves. This is an aldol condensation with a stabilized donor.",
        "panels": [
            named("CCOC(=O)CC(=O)OCC", "Diethyl malonate"), PLUS, named("O=Cc1ccccc1", "Benzaldehyde"), arrow("piperidine", "heat"),
            focus(named(only(react(f"{ACTIVE_CH2}.[CX3H1:6]=[OX1]>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])=[C:6]", "CCOC(=O)CC(=O)OCC", "O=Cc1ccccc1")), "Diethyl 2-benzylidenepropanedioate", hi=("[C:1]=[C:2](C=O)C=O",))),
        ],
    }
    ex["u9-crossed"] = {
        "caption": "Benzaldehyde has no α-H, so it can only be the acceptor. Propan-2-one's enolate adds, then water leaves.",
        "panels": [named("O=Cc1ccccc1", "Benzaldehyde"), PLUS, named(acetone, "Propan-2-one"), arrow("NaOH", "heat"), focus(named(only(react(ALDOL_COND, acetone, "O=Cc1ccccc1")), "4-Phenylbut-3-en-2-one", hi=ENONE))],
    }
    # The template bonds the CH3 side; the kinetic rule must pick that same side.
    assert Chem.MolFromSmiles(butanone).GetAtomWithIdx(kinetic_alpha(butanone)).GetTotalNumHs() == 3
    directed = only(react(ALDOL_ADD.replace("[C;!H0:3]", "[CH3:3]"), butanone, "CC=O"))
    ex["u9-directed"] = {
        "caption": "LDA at −78 °C turns all the ketone into its kinetic enolate first, on the CH₃ side. The aldehyde is added only then, so one partner gives one product.",
        "panels": [named(butanone, "Butan-2-one"), arrow("1. LDA, −78 °C", "2. CH₃CHO, 3. H₂O"), focus(named(directed, "5-Hydroxyhexan-3-one", hi=NEW_CC))],
    }
    dione = "CC(=O)CCC(C)=O"
    ring = only(react("[CH3:1]-[CX3:2](=[OX1:3])-[CH2:4]-[CH2:5]-[CX3:6](=[OX1])-[CH3:8]>>[C:2]1(=[O:3])-[C:1]=[C:6](-[C:8])-[C:5]-[C:4]-1", dione))
    assert ring_size_formed(ring, dione) == 5
    ex["u9-intra"] = {
        "caption": "A terminal α-carbon reaches the other C=O and closes a five-membered ring, then water leaves to give the enone.",
        "panels": [named(dione, "Hexane-2,5-dione"), arrow("base", "heat"), focus(named(ring, "3-Methylcyclopent-2-en-1-one", hi=ENONE))],
    }
    etoac = "CCOC(C)=O"
    ex["u9-claisen"] = {
        "caption": "One ester's enolate attacks the other's C=O and ethoxide leaves, which makes a β-keto ester.",
        "panels": [named(etoac, "Ethyl acetate"), PLUS, named(etoac, "Ethyl acetate"), arrow("1. NaOEt", "2. H₃O⁺"), focus(named(only(react(CLAISEN, etoac, etoac)), "Ethyl 3-oxobutanoate", hi=NEW_ACYL))],
    }
    ex["u9-reformatsky"] = {
        "caption": "Zinc inserts into C-Br to make a zinc enolate, mild enough not to self-condense. Its carbon adds to the ketone and gives a β-hydroxy ester.",
        "panels": [
            named("CCOC(=O)CBr", "Ethyl bromoacetate"), arrow("1. Zn, 2. propan-2-one", "3. H₃O⁺"),
            focus(named(only(react("[CH2:1]-Br.[CX3:4]=[OX1:5]>>[C:4](-[O:5])-[C:1]", "CCOC(=O)CBr", acetone)), "Ethyl 3-hydroxy-3-methylbutanoate", hi=NEW_CC)),
        ],
    }
    adipate = "CCOC(=O)CCCCC(=O)OCC"
    dieck = only(react("[CH2:1](-[CX3:2](=[OX1:3])-[OX2:4]-[CH2:10]-[CH3:11])-[CH2:5]-[CH2:6]-[CH2:7]-[CX3:8](=[OX1:9])-O-C-C>>[C:8]1(=[O:9])-[C:1](-[C:2](=[O:3])-[O:4]-[C:10]-[C:11])-[C:5]-[C:6]-[C:7]-1", adipate))
    assert ring_size_formed(dieck, adipate) == 5
    ex["u9-dieckmann"] = {
        "caption": "This is a Claisen inside one molecule. One end's α-carbon attacks the other end's ester C=O and closes a five-membered ring.",
        "panels": [named(adipate, "Diethyl hexanedioate"), arrow("1. NaOEt", "2. H₃O⁺"), focus(named(dieck, "Ethyl 2-oxocyclopentane-1-carboxylate", hi=NEW_ACYL))],
    }
    ex["u9-crossed-claisen"] = {
        "caption": "Ethyl benzoate has no α-H, so only ethyl acetate makes an enolate, and it attacks the benzoate.",
        "panels": [named("CCOC(=O)c1ccccc1", "Ethyl benzoate"), PLUS, named(etoac, "Ethyl acetate"), arrow("1. NaOEt", "2. H₃O⁺"), focus(named(only(react(CLAISEN, "CCOC(=O)c1ccccc1", etoac)), "Ethyl 3-oxo-3-phenylpropanoate", hi=NEW_ACYL))],
    }

    # u9-feasible (NEW 30 Nov 2026): three esters, each labelled by its alpha H count, counted by SMARTS.
    def alpha_h(ester: str) -> int:
        m = Chem.MolFromSmiles(ester)
        hits = m.GetSubstructMatches(Chem.MolFromSmarts("[CX4][CX3](=[OX1])[OX2][#6]"))
        return sum(m.GetAtomWithIdx(h[0]).GetTotalNumHs() for h in hits)

    words = {0: "No α-H", 1: "One α-H", 2: "Two α-H"}
    trio = [("CCOC(=O)c1ccccc1", "Ethyl benzoate"), ("CCOC(=O)C(C)c1ccccc1", "Ethyl 2-phenylpropanoate"), ("CCOC(=O)Cc1ccccc1", "Ethyl 2-phenylacetate")]
    counts = [alpha_h(s) for s, _ in trio]
    assert counts == [0, 1, 2], counts
    ex["u9-feasible"] = {
        "caption": "Count the α-H first. None means no enolate, and one means no self-Claisen with NaOEt, so only the ester with two goes.",
        "panels": [p for (s, n), c in zip(trio, counts) for p in ({"kind": "break"}, named(s, n, label=words[c]))][1:],
    }

    # STAGE C: building C-C bonds.
    ex["u9-alkylation"] = {
        "caption": "LDA makes the enolate fully, and its α-carbon attacks CH₃I in an SN2, which makes a new C-C bond at the α-carbon.",
        "panels": [
            named(cyclohexanone, "Cyclohexanone"), arrow("LDA", "−78 °C"), named(enolate, "Cyclohex-1-en-1-olate", label="Its enolate", hi=("C=C[O-]",)),
            {"kind": "break"},
            named(enolate, "Cyclohex-1-en-1-olate", label="Its enolate"), arrow("CH₃I", "SN2"), focus(named(on_alpha(cyclohexanone, alpha_carbons(cyclohexanone)[0][0], "C"), "2-Methylcyclohexan-1-one", hi=("[CH3]-[#6]",))),
        ],
    }
    enamine = only(react("[CX3:1](=[OX1])-[C;!H0:3]>>[C:1](-N1CCCC1)=[C:3]", cyclohexanone))
    stork = only(react("[NX3]1(-[C:2]=[C:3])CCCC1>>O=[C:2]-[C:3]-C", enamine))
    ex["u9-stork"] = {
        "caption": "The enamine's β-carbon attacks CH₃I like an enolate would, and hydrolysis turns the iminium back into the ketone.",
        "panels": [
            named(cyclohexanone, "Cyclohexanone"), arrow("pyrrolidine", "trace H⁺"), focus(show_pairs(named(enamine, "1-(Cyclohex-1-en-1-yl)pyrrolidine", hi=("N-C=C",)), "[#7]")),
            {"kind": "break"},
            show_pairs(named(enamine, "1-(Cyclohex-1-en-1-yl)pyrrolidine"), "[#7]"), arrow("1. CH₃I", "2. H₃O⁺"), focus(named(stork, "2-Methylcyclohexan-1-one", hi=("[CH3]-[#6]",))),
        ],
    }
    malonate = "CCOC(=O)CC(=O)OCC"
    ethylated = only(react(f"{ACTIVE_CH2}>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])-C-C", malonate))
    ex["u9-malonic"] = {
        "caption": "Alkylate the carbon between the two esters, then hydrolyze and lose one CO₂. That turns R-X into R-CH₂-CO₂H.",
        "panels": [
            named(malonate, "Diethyl malonate"), arrow("1. NaOEt", "2. CH₃CH₂Br"), focus(named(ethylated, "Diethyl 2-ethylpropanedioate", hi=("C(=O)[CH1:1]([CH2:2][CH3:3])C=O",))),
            {"kind": "break"},
            named(ethylated, "Diethyl 2-ethylpropanedioate"), arrow("H₃O⁺", "heat, −CO₂"), focus(named(only(react(DECARBOX_ESTER, ethylated)), "Butanoic acid", hi=("[CH3:3][CH2:2]-[CH2:1]C(=O)O",))),
        ],
    }
    eaa = "CCOC(=O)CC(C)=O"
    methylated = only(react(f"{ACTIVE_CH2}>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])-C", eaa))
    ex["u9-acetoacetic"] = {
        "caption": "The same three steps work on ethyl acetoacetate: alkylate between the carbonyls, hydrolyze, lose CO₂. The product is a methyl ketone.",
        "panels": [
            named(eaa, "Ethyl acetoacetate"), arrow("1. NaOEt", "2. CH₃I"), focus(named(methylated, "Ethyl 2-methyl-3-oxobutanoate", hi=("[CH3]-[CH1]",))),
            {"kind": "break"},
            named(methylated, "Ethyl 2-methyl-3-oxobutanoate"), arrow("H₃O⁺", "heat, −CO₂"), focus(named(only(react(KETO_ESTER_TO_KETONE, methylated)), "Butan-2-one", hi=("[CH3:2]-[CH2:1]C=O",))),
        ],
    }
    mvk = "C=CC(C)=O"
    ex["u9-michael"] = {
        "caption": "The malonate carbon adds to the β-carbon, the CH₂ end of the C=C, and the ketone survives.",
        "panels": [
            named(malonate, "Diethyl malonate"), PLUS, named(mvk, "But-3-en-2-one"), arrow("NaOEt"),
            focus(named(only(react(f"{ACTIVE_CH2}.[CH2:6]=[CH1:7]-[CX3:8]=[OX1:9]>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])-[C:6]-[C:7]-[C:8]=[O:9]", malonate, mvk)), "Diethyl 2-(3-oxobutyl)propanedioate", hi=("C(=O)[CH1:1](C=O)-[CH2:2]",))),
        ],
    }
    ex["u9-cuprate"] = {
        "caption": "The cuprate delivers its ethyl to the β-carbon, 1,4, and the chain grows to six carbons with the ketone intact.",
        "panels": [named(mvk, "But-3-en-2-one"), arrow("1. (CH₃CH₂)₂CuLi", "2. H₂O"), focus(named(only(react("[CH2:3]=[C:2]-[C:1]=[O:4]>>[C:3](-C-C)-[C:2]-[C:1]=[O:4]", mvk)), "Hexan-2-one", hi=("[CH2]-[CH2]-[CH3]",)))],
    }
    michael = only(react("[CH2:3]1-[CX3:1](=[OX1:2])-[CH2:9]-[CH2:10]-[CH2:11]-[CH2:12]-1.[CH2:6]=[CH1:7]-[CX3:8]=[OX1:13]>>[C:3]1(-[C:6]-[C:7]-[C:8]=[O:13])-[C:1](=[O:2])-[C:9]-[C:10]-[C:11]-[C:12]-1", cyclohexanone, mvk))
    annulated = only(react("[CH3:1]-[CX3:2](=[OX1:3])-[CH2:4]-[CH2:5]-[CH1:6]-[CX3:7]=[OX1]>>[C:2]1(=[O:3])-[C:1]=[C:7]-[C:6]-[C:5]-[C:4]-1", michael))
    assert ring_size_formed(annulated, michael) == 6
    ex["u9-robinson"] = {
        "caption": "Michael addition first gives a 1,5-diketone. Then the new chain's methyl attacks the ring C=O and water leaves, which closes a new six-membered ring.",
        "panels": [
            named(cyclohexanone, "Cyclohexanone"), PLUS, named(mvk, "But-3-en-2-one"), arrow("base", "Michael"), focus(named(michael, "2-(3-Oxobutyl)cyclohexan-1-one", hi=("[CH1;R:1]-[CH2:2]-[CH2]C=O",))),
            {"kind": "break"},
            named(michael, "2-(3-Oxobutyl)cyclohexan-1-one"), arrow("base, heat", "aldol, −H₂O"), focus(named(annulated, "4,4a,5,6,7,8-Hexahydronaphthalen-2(3H)-one", label="Fused bicyclic enone", hi=ENONE)),
        ],
    }
    ethyl_on = only(react(f"{ACTIVE_CH2}>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])-C-C", eaa))
    target = only(react(KETO_ESTER_TO_KETONE, ethyl_on))
    ex["u9-retro"] = {
        "caption": "Find the methyl ketone, then the R on its α-carbon. Pentan-2-one is CH₃COCH₂ plus an ethyl, so bromoethane goes on acetoacetate.",
        "panels": [named(eaa, "Ethyl acetoacetate"), PLUS, named("CCBr", "Bromoethane"), arrow("1. NaOEt", "2. H₃O⁺, heat"), focus(named(target, "Pentan-2-one", hi=("[CH2]-[CH2]-[CH3]",)))],
    }
    return add_draws(ex)


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    acetone, butanone, cyclohexanone = "CC(C)=O", "CCC(C)=O", "O=C1CCCCC1"
    # One carbon more than propan-2-one, so its two sides differ and it has two enols. Which C=C is the more
    # substituted (and so the more stable) is counted off the graph.
    inner, outer = substituted_alpha(butanone), kinetic_alpha(butanone)
    more, fewer = enol_at(butanone, inner), enol_at(butanone, outer)
    assert (groups_on_double_bond(more), groups_on_double_bond(fewer)) == (2, 1)
    ketone4, enol_more, enol_fewer = enol_beside(butanone, "Butan-2-one", [
        (inner, "But-2-en-2-ol", "2 groups"), (outer, "But-1-en-2-ol", "1 group")], hi="[CH3][CH2]")
    # Propan-2-one is laid on butan-2-one's own atoms, so the added carbon is the only difference between the two pictures.
    big = Chem.MolFromSmiles(butanone)
    ketone3 = mol_panel(acetone, "Propan-2-one: 3 carbons", mol_panel(butanone)[1][list(big.GetSubstructMatch(Chem.MolFromSmiles(acetone)))])[0]
    NAME_CHECKS.append((acetone, "Propan-2-one"))
    draw(ex, "u9-tautomer", "two", ketone3, {"kind": "break"}, {**ketone4, "name": "Butan-2-one: 4 carbons"}, {"kind": "break"},
         enol_more, {"kind": "beats"}, enol_fewer)
    draw(ex, "u9-kvt-enolate", "amine", show_pairs(named("CC(C)NC(C)C", "N-(Propan-2-yl)propan-2-amine", label="Diisopropylamine"), "[#7]"))
    ion = enol_at(cyclohexanone, alpha_carbons(cyclohexanone)[0][0], "-")
    o_alkyl = only(react("[O-:1]>>[O+0:1]-C", ion))
    c_alkyl = on_alpha(cyclohexanone, alpha_carbons(cyclohexanone)[0][0], "C")
    draw(ex, "u9-enolate-res", "two", focus(named(o_alkyl, "1-Methoxycyclohex-1-ene", label="From O: an enol ether", hi=("[CH3]O",))), {"kind": "break"},
         focus(named(c_alkyl, "2-Methylcyclohexan-1-one", label="From C: a ketone", hi=("[CH3]-[#6]",))))
    dione_ion = enol_at("CC(=O)CC(C)=O", 3, "-")
    draw(ex, "u9-enolate-res", "three", *spread_ion(dione_ion))
    enamine = only(react("[CX3:1](=[OX1])-[C;!H0:3]>>[C:1](-N1CCCC1)=[C:3]", cyclohexanone))
    iminium = only(react("[NX3:4]-[CX3:2]=[CX3:3]>>[N+:4]=[C:2]-[C:3]-C", enamine))
    draw(ex, "u9-stork", "iminium", mol(iminium, "The iminium", hi=("C=[N+]",)), arrow("H₃O⁺"), focus(named(c_alkyl, "2-Methylcyclohexan-1-one", hi=("C=O",))), PLUS, named("C1CC[NH2+]C1", "Pyrrolidinium"))
    draw(ex, "u9-mannich", "iminium", named("C=O", "Methanal"), PLUS, show_pairs(named("CNC", "Dimethylamine"), "[#7]"), arrow("H⁺", "−H₂O"), focus(mol(IMINIUM, "Iminium ion", hi=("C=[N+]",))))
    # Malonic, after the alkylation: both esters off, then one CO2 out through the six-membered path, by way of the enol.
    diacid = "CCC(C(=O)O)C(=O)O"
    draw(ex, "u9-malonic", "loss", named(diacid, "2-Ethylpropanedioic acid", label="The diacid"), arrow("heat", "−CO₂"),
         mol(only(react("[C:1](-[CX3:2](=[OX1:3])-[OX2:4])-C(=O)[OH]>>[C:1]=[C:2](-[O:3])-[O:4]", diacid)), "Its enol", hi=("C=C([OH])[OH]",)), {"kind": "break"},
         mol(only(react("[C:1](-[CX3:2](=[OX1:3])-[OX2:4])-C(=O)[OH]>>[C:1]=[C:2](-[O:3])-[O:4]", diacid)), "Its enol"), arrow("H⁺ moves to C"), focus(named("CCCC(=O)O", "Butanoic acid", hi=("C(=O)O",))))
    malonate = "CCOC(=O)CC(=O)OCC"
    twice = only(react(f"{ACTIVE_CH2}>>[C:1](-[C:2]=[O:3])(-[C:4]=[O:5])(-C)-C-C", malonate))
    draw(ex, "u9-malonic", "base", named(malonate, "Diethyl malonate"), arrow("NaOEt"), focus(mol(enol_at(malonate, alpha_carbons(malonate)[0][0], "-"), "Malonate enolate", hi=("C=C[O-]",))))
    draw(ex, "u9-malonic", "twice", focus(named(twice, "Diethyl 2-ethyl-2-methylpropanedioate", label="Two alkyl groups on", hi=("[CX4H0:1](-[CH3:2])-[CH2:3]-[CH3:4]",))))
    closed = only(react(f"{ACTIVE_CH2}>>[C:1]1(-[C:2]=[O:3])(-[C:4]=[O:5])-C-C-C-C-1", malonate))
    draw(ex, "u9-malonic", "ring", named("BrCCCCBr", "1,4-Dibromobutane"), PLUS, named(malonate, "Diethyl malonate"), arrow("2 NaOEt"), focus(named(closed, "Diethyl cyclopentane-1,1-dicarboxylate", hi=("[C;R]",))))
    draw(ex, "u9-aldol", "ion", mol(enol_at("CC=O", 0, "-"), "Ethanal's enolate", hi=("[CH2:1]=C[O-]",)), PLUS, named("CC=O", "Ethanal", hi=("[CX3:1]=O",)))
    aldol = only(react(ALDOL_ADD, "CCC=O", "CCC=O"))
    ion3 = only(react("[C:1](-[O:2])-[C:3]-[CH1:4]=[O:5]>>[C:1](-[O:2])-[C:3]=[C:4]-[O-:5]", aldol))
    draw(ex, "u9-aldol-cond", "e1cb", mol(ion3, "The aldol's enolate", hi=("C=C[O-]",)), arrow("−HO⁻"), focus(named(only(react("[C:1](-[OH])-[C:3]=[C:4]-[O-:5]>>[C:1]=[C:3]-[C:4]=[O+0:5]", ion3)), "2-Methylpent-2-enal", hi=ENONE)))
    draw(ex, "u9-knoevenagel", "nitrile", focus(named("CCOC(=O)CC#N", "Ethyl cyanoacetate", hi=("C(=O)[CH2:1]C#N",))))
    draw(ex, "u9-crossed", "methanal", named("C=O", "Methanal"))
    draw(ex, "u9-directed", "ion", mol(enol_at(butanone, kinetic_alpha(butanone), "-"), "The preformed enolate", hi=("[CH2:1]=C[O-]",)), PLUS, named("CC=O", "Ethanal", hi=("[CX3:1]=O",)))
    diketone = "CC(=O)CCCC(C)=O"
    six = only(react("[CH3:1]-[CX3:2](=[OX1:3])-[CH2:4]-[CH2:5]-[CH2:7]-[CX3:6](=[OX1])-[CH3:8]>>[C:2]1(=[O:3])-[C:1]=[C:6](-[C:8])-[C:7]-[C:5]-[C:4]-1", diketone))
    assert ring_size_formed(six, diketone) == 6
    draw(ex, "u9-intra", "six", named(diketone, "Heptane-2,6-dione"), arrow("base", "heat"), focus(named(six, "3-Methylcyclohex-2-en-1-one", hi=ENONE)))
    etoac = "CCOC(C)=O"
    keto_ester = only(react(CLAISEN, etoac, etoac))
    draw(ex, "u9-claisen", "last", named(keto_ester, "Ethyl 3-oxobutanoate"), arrow("EtO⁻"), focus(mol(enol_at(keto_ester, next(a for a, h in alpha_carbons(keto_ester) if h == 2), "-"), "Its enolate", hi=("C=C[O-]",))))
    draw(ex, "u9-crossed-claisen", "acceptors", named("CCOC(=O)OCC", "Diethyl carbonate"), {"kind": "break"}, named("CCOC=O", "Ethyl formate"), {"kind": "break"},
         named("CCOC(=O)c1ccccc1", "Ethyl benzoate"), {"kind": "break"}, named("CCOC(=O)C(=O)OCC", "Diethyl oxalate"))
    ring_ester = "CCOC(=O)C1CCCC1=O"
    ring_acid = only(react("[CX3:1](=[OX1:2])-O-C-C>>[C:1](=[O:2])-O", ring_ester))
    draw(ex, "u9-dieckmann", "ketone", named(ring_ester, "Ethyl 2-oxocyclopentane-1-carboxylate", label="The β-keto ester"), arrow("H₃O⁺", "heat"), named(ring_acid, "2-Oxocyclopentane-1-carboxylic acid", label="The β-keto acid"), {"kind": "break"},
         named(ring_acid, "2-Oxocyclopentane-1-carboxylic acid", label="The β-keto acid"), arrow("−CO₂"), focus(named(only(react("[C:1]-C(=O)[OH]>>[C:1]", ring_acid)), "Cyclopentanone", hi=("C=O",))))
    draw(ex, "u9-reformatsky", "zinc", mol("CCOC(=O)C[Zn]Br", "The zinc reagent", hi=("[CH2]-[Zn]",)))
    draw(ex, "u9-michael", "acceptors", named("C=CC(C)=O", "But-3-en-2-one", hi=("[CH2:1]=C",)), {"kind": "break"}, named("C=CC#N", "Prop-2-enenitrile", hi=("[CH2:1]=C",)))
    crowded = "CC1=CC(=O)CCC1"
    draw(ex, "u9-cuprate", "quaternary", named(crowded, "3-Methylcyclohex-2-en-1-one"), arrow("1. (CH₃)₂CuLi", "2. H₂O"), focus(named(only(react("[C:3]=[C:2]-[C:1]=[O:4]>>[C:3](-C)-[C:2]-[C:1]=[O:4]", crowded)), "3,3-Dimethylcyclohexan-1-one", hi=("[CX4H0](-[CH3])-[CH3]",))))
    blocked = "CC1(C)CCCCC1=O"
    sites = alpha_carbons(blocked)
    assert len(sites) == 1, sites
    draw(ex, "u9-kvt-enolate", "quaternary", named(blocked, "2,2-Dimethylcyclohexan-1-one", hi=("[CX4H0](-[CH3])-[CH3]",)), arrow("LDA"), focus(mol(enol_at(blocked, sites[0][0], "-"), "The only enolate", hi=("C=C[O-]",))))
    acetophenone = "CC(=O)c1ccccc1"
    triiodo = only(react("[CH3:1]-[CX3:2]=[OX1:3]>>[C:1](-I)(-I)(-I)-[C:2]=[O:3]", acetophenone))
    draw(ex, "u9-haloform", "cut", named(triiodo, "2,2,2-Triiodo-1-phenylethan-1-one", label="CI₃ on, ready to leave", hi=("C(I)(I)I",)), arrow("HO⁻"), focus(named(only(react("[c:3]-[CX3:1](=[OX1:2])-C(I)(I)I>>[O-]-[C:1](=[O:2])-[c:3]", triiodo)), "Benzoate", hi=("C(=O)[O-]",))), PLUS, named("IC(I)I", "Iodoform"))
    draw(ex, "u9-stork", "which", named(cyclohexanone, "Cyclohexanone"), arrow("CH₃NH₂"), show_pairs(named(only(react("[CX3:1]=[OX1]>>[C:1]=N-C", cyclohexanone)), "N-Methylcyclohexanimine", label="1° amine: imine", hi=("C=N",)), "[#7]"), {"kind": "break"},
         named(cyclohexanone, "Cyclohexanone"), arrow("pyrrolidine"), show_pairs(named(enamine, "1-(Cyclohex-1-en-1-yl)pyrrolidine", label="2° amine: enamine", hi=("N-C=C",)), "[#7]"))
    enone = Chem.MolFromSmiles("C=CC(C)=O")
    base, at = mol_panel(Chem.MolToSmiles(enone), "But-3-en-2-one", source=enone)
    plus = Chem.MolFromSmiles("[CH2+]C=C(C)[O-]")
    draw(ex, "u9-michael", "beta", base, RES, focus(mol_panel(Chem.MolToSmiles(plus), "+ on the β-carbon", at, source=plus)[0]))
    draw(ex, "u9-retro", "aldol", named("CC(O)CC(C)=O", "4-Hydroxypentan-2-one", label="Cut the colored bond", hi=("[CH1](O)-[CH2]",)))
    draw(ex, "u9-retro", "enone", named("CC(=O)C=Cc1ccccc1", "4-Phenylbut-3-en-2-one", label="Cut the C=C", hi=("C=C",)))
    # The acetoacetic route after the alkylation: the acid, the enol CO2 leaves behind, then the ketone.
    keto_acid = only(react("[CX3:1](=[OX1:2])-O-C-C>>[C:1](=[O:2])-O", "CCOC(=O)C(C)C(C)=O"))
    left = only(react("[CX3:1](=[OX1:2])-[C:3]-C(=O)[OH]>>[C:1](-[O:2])=[C:3]", keto_acid))
    draw(ex, "u9-acetoacetic", "loss", named(keto_acid, "2-Methyl-3-oxobutanoic acid", label="The β-keto acid"), arrow("heat", "−CO₂"), named(left, "But-2-en-2-ol", label="Its enol", hi=("C=C[OH]",)), {"kind": "break"},
         named(left, "But-2-en-2-ol", label="Its enol"), arrow("H⁺ moves to C"), focus(named(butanone, "Butan-2-one", hi=("C=O",))))
    draw(ex, "u9-claisen", "attack", mol(enol_at(etoac, alpha_carbons(etoac)[0][0], "-"), "The ester enolate", hi=("C=C[O-]",)), PLUS, named(etoac, "Ethyl acetate", hi=("[CX3:1]=[O:2]",)), arrow("−EtO⁻"), focus(named(keto_ester, "Ethyl 3-oxobutanoate", hi=NEW_ACYL)))
    draw(ex, "u9-michael", "donor", focus(mol(enol_at(malonate, alpha_carbons(malonate)[0][0], "-"), "Malonate's enolate", hi=("C=C[O-]",))))
    return ex


HEAD = header("Unit 9", "scripts/guide_u9.py", "test/guideU9.test.ts", "U9_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u9Guide.figures.ts", HEAD))
