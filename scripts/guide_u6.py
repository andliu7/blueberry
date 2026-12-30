"""
Unit 6 guidebook drawings, derived with RDKit.

    python scripts/guide_u6.py          writes src/game/guide/u6Guide.figures.ts
    python scripts/guide_u6.py --check  rebuilds it in memory and fails if the file on disk differs

WHAT THIS SCRIPT OWNS. The mini example drawn under each Unit 6 lesson in the
guidebook. Unit 6 is spectroscopy, so the examples are molecules with a
number under each: degrees of unsaturation, signal counts, integration,
splitting, DEPT, the molecular ion and its isotope peaks, COSY and HSQC
counts, conjugated pi bonds. Every number is computed by scripts/u6_pools.py's
own functions (dou, h_signals, c_signals, ratio, split, quaternary_classes,
two_tallest, m2_pattern, m_plus, cosy_pairs, hsqc_peaks, conjugated_pi), the
same ones that key the Unit 6 questions. No number is typed by hand. Every
name is read back by OPSIN. A failed check stops the script and nothing is
written.

WHAT IT DOES NOT OWN. The words: src/game/guide/u6Guide.ts, where every line
quotes a Unit 6 pool entry word for word (test/guideU6.test.ts holds that).
The drawing rules are Unit 1's (guide_u1.py, through guide_kit.py).

Every example is a draft (placeholder: true) until the owner signs it off.
"""
from __future__ import annotations

import sys

from rdkit import Chem
from rdkit.Chem import Descriptors

import u6_dec04 as dec04
import u6_pools as u6
from guide_kit import draw, only, react, arrow, canon, focus, header, mol, named, run, show_pairs

BREAK = {"kind": "break"}


def count(n: int, one: str, many: str) -> str:
    """'1 signal' or '3 signals'."""
    return f"{n} {one if n == 1 else many}"


def carbon(smiles: str, smarts: str) -> int:
    """The one atom index the first atom of `smarts` matches."""
    hits = {m[0] for m in u6.mol(smiles).GetSubstructMatches(Chem.MolFromSmarts(smarts))}
    assert len(hits) == 1, (smiles, smarts, hits)
    return hits.pop()


def build() -> dict:
    ex: dict[str, dict] = {}

    # STAGE A: reading a formula and an NMR spectrum.
    dou_rows = [("CCc1ccccc1", "Ethylbenzene"), ("CC(C)=O", "Propan-2-one"), ("C1CCCCC1", "Cyclohexane")]
    panels = []
    for smiles, name in dou_rows:
        n = u6.dou(smiles)
        panels += [focus(named(canon(smiles), name, f"{u6.pretty(smiles)}, {count(n, 'degree', 'degrees')}")), BREAK]
    ex["u6-dou"] = {
        "caption": "Each ring and each pi bond is one degree. A benzene ring holds four; a C=O or a ring alone is one.",
        "panels": panels[:-1],
    }

    # u6-ir: the C=O band read from the 1715 ketone, lowest to highest. co_band is the
    # pool script's own RDKit match against the cited OpenStax table.
    co_rows = [("CC(=O)c1ccccc1", "Acetophenone"), ("CCC(C)=O", "Butan-2-one"), ("CCOC(C)=O", "Ethyl acetate")]
    assert [u6.co_band(s) for s, _ in co_rows] == sorted(u6.co_band(s) for s, _ in co_rows)
    panels = []
    for smiles, name in co_rows:
        panels += [focus(named(canon(smiles), name, f"C=O near {u6.co_band(smiles)} cm⁻¹", hi=("C=O",))), BREAK]
    ex["u6-ir"] = {
        "caption": "Read C=O from the 1715 ketone: conjugation with a ring lowers it, an ester's O raises it.",
        "panels": panels[:-1],
    }

    two_butanone, three_pentanone, chloro = "CCC(C)=O", "CCC(=O)CC", "CC(C)Cl"
    ch = carbon(chloro, "[CH1]Cl")
    # 30 Nov 2026: the septet panel moved to u6-split with the splitting items.
    ex["u6-hnmr"] = {
        "caption": "Butan-2-one has three sets of H. Pentan-3-one's two ethyl groups are one environment, so it has two.",
        "panels": [
            focus(named(two_butanone, "Butan-2-one", count(u6.h_signals(two_butanone), "signal", "signals"))),
            BREAK,
            focus(named(three_pentanone, "Pentan-3-one", count(u6.h_signals(three_pentanone), "signal", "signals"))),
            BREAK,
            focus(named("COC(C)(C)C", "2-Methoxy-2-methylpropane", f"ratio {u6.ratio('COC(C)(C)C')}", hi=("[CH3]O",))),
        ],
    }

    # STAGES B AND C, added 30 Nov 2026 with the seven new lessons.
    chloroethane_ = "CCCl"
    acetate = "CC(=O)OCC"
    ex["u6-split"] = {
        "caption": "Count the H on the carbons next door, never the set's own, then add one. A C=O carbon with no H leaves its neighbor a singlet.",
        "panels": [
            focus(named(chloroethane_, "Chloroethane", f"CH₃ is a {u6.split(chloroethane_, 0).lower()}", hi=("[CH3]",))),
            BREAK,
            focus(named(chloro, "2-Chloropropane", f"CH is a {u6.split(chloro, ch).lower()}", hi=("[CH1]Cl",))),
            BREAK,
            focus(named(acetate, "Ethyl acetate", f"acetyl CH₃ is a {u6.split(acetate, 0).lower()}", hi=("[CH3]C=O",))),
        ],
    }

    cp, ma, bal = "CCCCl", "COC(C)=O", "CCCC=O"
    ex["u6-shift"] = {
        "caption": "An electronegative atom on the carbon pulls its H left. Ranges come from the Spectra tab's cited chart.",
        "panels": [
            focus(named(cp, "1-Chloropropane", f"CH₂Cl at {u6.rng(cp, 2)}", hi=("[CH2]Cl",))),
            BREAK,
            focus(named(ma, "Methyl acetate", f"OCH₃ at {u6.rng(ma, 0)}", hi=("[CH3]O",))),
            BREAK,
            focus(named(bal, "Butanal", f"CHO at {u6.rng(bal, 3)}", hi=("[CH1]=O",))),
        ],
    }

    top_rows = [("CCC", 1, "Propane", "[CH2]"), ("CCBr", 1, "Bromoethane", "[CH2]Br"), ("CC[C@@H](C)Cl", 1, "2-Chlorobutane", "[CH2]")]
    panels = []
    for smiles, c, name, smarts in top_rows:
        flat = Chem.MolToSmiles(Chem.MolFromSmiles(smiles), isomericSmiles=False)
        t = u6.topicity(smiles, c)
        assert t is not None
        panels += [focus(named(canon(flat), name, f"CH₂ H {t}", hi=(smarts,))), BREAK]
    ex["u6-topicity"] = {
        "caption": "Swap each H of the CH₂ for D. Same compound: homotopic. Mirror images: enantiotopic. Diastereomers: diastereotopic, and the H can differ.",
        "panels": panels[:-1],
    }

    piece_rows = [("CCCl", "Chloroethane", "Ethyl"), ("CC(C)Cl", "2-Chloropropane", "Isopropyl"), ("CC(C)(C)Cl", "2-Chloro-2-methylpropane", "tert-Butyl")]
    panels = []
    for smiles, name, piece in piece_rows:
        assert u6.PIECES[piece][0] == smiles
        panels += [focus(named(canon(smiles), name, u6.pattern_text(u6.piece(piece)))), BREAK]
    ex["u6-pieces"] = {
        "caption": "Each common piece has its own pattern: an ethyl, an isopropyl, a tert-butyl.",
        "panels": panels[:-1],
    }

    iso_rows = [("CCCO", "Propan-1-ol"), ("CC(C)O", "Propan-2-ol"), ("CCOC", "Methoxyethane")]
    assert len({u6.formula(s) for s, _ in iso_rows}) == 1
    panels = []
    for smiles, name in iso_rows:
        band = "O-H band" if u6.has_oh(smiles) else "no O-H band"
        panels += [focus(named(canon(smiles), name, f"{band}, {count(u6.h_signals(smiles), 'C-H signal', 'C-H signals')}")), BREAK]
    ex["u6-isomers"] = {
        "caption": "Three C₃H₈O isomers. IR splits the alcohols from the ether, then the signal count picks the alcohol.",
        "panels": panels[:-1],
    }

    tbuoh, cumene = "CC(C)(C)O", "CC(C)c1ccccc1"
    ex["u6-solve"] = {
        "caption": "Degrees first, then IR, then pieces. Zero degrees and an O-H make an alcohol; four degrees and five ring H make a benzene ring with one group.",
        "panels": [
            focus(named(tbuoh, "2-Methylpropan-2-ol", f"{count(u6.dou(tbuoh), 'degree', 'degrees')}, {u6.pattern_text(u6.pattern(tbuoh))}")),
            BREAK,
            focus(named(cumene, "Propan-2-ylbenzene", f"{count(u6.dou(cumene), 'degree', 'degrees')}, {u6.ring_h(cumene)} ring H")),
        ],
    }

    start = "OC1CCCCC1"
    product = u6.u5_oxidize(start, strong=True)
    assert product == canon("O=C1CCCCC1"), product
    ex["u6-rxn-spectra"] = {
        "caption": "Jones turns cyclohexanol into cyclohexanone. Both give four ¹³C signals, so the IR shows the change: the O-H band goes, a C=O band appears.",
        "panels": [
            focus(named(start, "Cyclohexanol", f"O-H band, {count(u6.c_signals(start), '¹³C signal', '¹³C signals')}")),
            BREAK,
            focus(named(product, "Cyclohexanone", f"C=O near {u6.co_band(product)} cm⁻¹, {count(u6.c_signals(product), '¹³C signal', '¹³C signals')}", hi=("C=O",))),
        ],
    }

    xylenes = [("Cc1ccccc1C", "1,2-Dimethylbenzene"), ("Cc1cccc(C)c1", "1,3-Dimethylbenzene"), ("Cc1ccc(C)cc1", "1,4-Dimethylbenzene")]
    assert len({u6.formula(s) for s, _ in xylenes}) == 1
    panels = []
    for smiles, name in xylenes:
        panels += [focus(named(canon(smiles), name, f"{u6.c_signals(smiles)} ¹³C signals")), BREAK]
    tbb = "CC(C)(C)c1ccccc1"
    panels.append(focus(named(tbb, "tert-Butylbenzene", f"{u6.quaternary_classes(tbb)} vanish in DEPT-135", hi=("[CX4H0]-[#6;R]",))))
    ex["u6-cnmr"] = {
        "caption": "One formula, three isomers, different ¹³C counts: symmetry tells them apart. Carbons with no H vanish in DEPT-135.",
        "panels": panels,
    }

    bromomethane, chloroethane, amine = "CBr", "CCCl", "CCCN"
    assert u6.m_plus(amine) % 2 == 1
    # Alpha cleavage: the lighter acylium is the one u6-ms-alpha asks for. The ion drawn has to weigh what the pool's own cut gives.
    dec04._bind(u6)
    hexanone = "CCCCC(C)=O"
    acyl_mz = min(dec04.alpha_ions(hexanone))
    acylium = canon("CC#[O+]")
    assert round(Descriptors.ExactMolWt(u6.mol(acylium))) == acyl_mz, acyl_mz
    ex["u6-ms"] = {
        "caption": "One Br gives two molecular ion peaks two units apart, nearly the same height. One Cl gives an M+2 about a third of M. One N makes M odd. Hexan-2-one loses its butyl by alpha cleavage and leaves CH₃C≡O⁺.",
        "panels": [
            focus(named(bromomethane, "Bromomethane", u6.two_tallest(bromomethane), hi=("Br",))),
            BREAK,
            focus(named(chloroethane, "Chloroethane", u6.m2_pattern(chloroethane), hi=("Cl",))),
            BREAK,
            focus(named(amine, "Propan-1-amine", f"M⁺ at m/z {u6.m_plus(amine)}", hi=("N",))),
            BREAK,
            named(hexanone, "Hexan-2-one"),
            arrow("α cleavage", "−C₄H₉•"),
            focus(show_pairs(mol(acylium, f"Acylium ion: m/z {acyl_mz}", hi=("C#[O+]",)), "[O+]")),
        ],
    }

    # STAGE B (side quests): 2D NMR and UV.
    chloropropane = "CCCCl"
    ex["u6-2d"] = {
        "caption": "COSY pairs H on bonded carbons. HSQC links each H to the carbon it sits on, so the C=O carbon has no peak.",
        "panels": [
            focus(named(chloropropane, "1-Chloropropane", count(u6.cosy_pairs(chloropropane), "COSY pair", "COSY pairs"))),
            BREAK,
            focus(named(two_butanone, "Butan-2-one", count(u6.hsqc_peaks(two_butanone), "HSQC peak", "HSQC peaks"), hi=("C=O",))),
        ],
    }

    def conj(smiles: str) -> str:
        n = u6.conjugated_pi(smiles)
        return "isolated" if n == 1 else f"{n} π conjugated"

    uv_rows = [("C=CCC=C", "Penta-1,4-diene"), ("C=CC=CC", "Penta-1,3-diene"), ("C=CC=CC=C", "Hexa-1,3,5-triene")]
    panels = []
    for smiles, name in uv_rows:
        panels += [focus(named(canon(smiles), name, conj(smiles), hi=("C=C",))), BREAK]
    ex["u6-uv"] = {
        "caption": "A single bond between two C=C conjugates them; a CH₂ isolates them. More conjugated pi bonds, longer wavelength.",
        "panels": panels[:-1],
    }
    assert not u6.FAILURES, u6.FAILURES
    return add_draws(ex)


def acid_pair() -> dict:
    """Two acetic acids held by two hydrogen bonds: the eight-membered ring they
    make is laid out as a ring, and the two held contacts are drawn dashed."""
    from rdkit.Chem import rdDepictor
    from guide_kit import mol_panel

    keep = Chem.SmilesParserParams()
    keep.removeHs = False
    two = Chem.MolFromSmiles("CC(=O)O[H].CC(=O)O[H]", keep)
    keto = [m[0] for m in two.GetSubstructMatches(Chem.MolFromSmarts("[OX1]"))]
    acid = [m[0] for m in two.GetSubstructMatches(Chem.MolFromSmarts("[#1]"))]
    links = ((acid[0], keto[1]), (acid[1], keto[0]))
    ring = Chem.RWMol(two)
    for a, b in links:
        ring.AddBond(a, b, Chem.BondType.SINGLE)
    ring = ring.GetMol()
    ring.UpdatePropertyCache(strict=False)
    Chem.FastFindRings(ring)
    rdDepictor.SetPreferCoordGen(False)
    rdDepictor.Compute2DCoords(ring)
    pts = ring.GetConformer().GetPositions()[:, :2].copy()
    pts[:, 1] *= -1
    return mol_panel("CC(=O)O.CC(=O)O", "Two acetic acids, held by two H bonds", pts, source=two, links=links, ester_label=False)[0]


def add_draws(ex: dict) -> dict:
    """The drawings behind "More on this": each ion, step or product an idea names and the main drawing leaves out."""
    hexanone = "CCCCC(C)=O"
    enol = only(react("[CX3:1](=[OX1:2])-[CH2:3]-[CH2:4]-[CH2:5]>>[C:1](-[O:2])=[C:3]", hexanone))
    draw(ex, "u6-ms", "mclafferty", named(hexanone, "Hexan-2-one", hi=("[CH2:1][CH2]CC=O",)), arrow("McLafferty", "−propene"), focus(named(enol, "Prop-1-en-2-ol", f"the enol piece, m/z {u6.m_plus(enol)}", hi=("C=C[OH]",))))
    draw(ex, "u6-split", "sextet", named("CCCCl", "1-Chloropropane", "the middle CH₂ has six lines", hi=("[CH3:1]-[CH2:2]-[CH2]",)))
    draw(ex, "u6-ir", "pair", acid_pair())
    return ex


HEAD = header("Unit 6", "scripts/guide_u6.py", "test/guideU6.test.ts", "U6_GUIDE_EXAMPLES")

if __name__ == "__main__":
    sys.exit(run(build, "u6Guide.figures.ts", HEAD))
