"""
New questions for the Orgo I draft: Units B (resonance), C (acids) and G (substitution and elimination).

Run:     PYTHONUTF8=1 python scripts/o1_pools.py
Writes:  src/game/orgo1/pools.generated.ts   the questions, their drawings and tap targets
Never edit the generated file by hand: edit the specs below and rerun.

WHERE AN ANSWER COMES FROM. Compounds start as names that OPSIN turns into structures; ions and products are made
from those by RDKit edits. Each question passes a `derived` answer worked out here, and the shared writer
(scripts/u0_pools.py mcq, ladder) refuses to write when the written key differs. The tables used are all already in
this repo, and each question names the one it used:
  pKa      packages/curriculum/src/pka.ts, plus HCl from scripts/u0_pools.py PKA
  EN, size src/game/tabs/periodic/pubchemElements.ts (PubChem, public domain)
  SN/E     scripts/u0_pools.py SN_TABLE, which the owner has flagged for a chemist
  mixtures documentation/designs/reaction-catalogue.json rows 0.2 and 0.3
Rules RDKit cannot check (solvent, crowding, nucleophile order) are written once below as RULE lines, and every
question that leans on one says so in its provenance, which is the list for the chemist.
"""
from __future__ import annotations

import json
import re
import sys

import u0_pools as u
from rdkit import Chem
from rdkit.Chem import AllChem
from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers

OUT = u.REPO / "src" / "game" / "orgo1" / "pools.generated.ts"
u.SCRIPT = "scripts/o1_pools.py"
CARDS: dict[str, dict[str, str]] = {}
_figure = u.figure


def halide_figure(smi: str, *args, **kw) -> dict:
    """u0's drawing, plus the four lone pairs of a lone halide ion, which it leaves out."""
    fig = _figure(smi, *args, **kw)
    m = u.mol(smi)
    if kw.get("pairs") and m.GetNumAtoms() == 1 and u.lone_pairs(m.GetAtomWithIdx(0)) == 4:
        at = fig["labels"][0]
        x, y, wide = at["x"], at["y"], 4 * (len(at["t"]) - 1)
        for label in fig["labels"][1:]:
            label["x"], label["y"] = x + 19 + wide, y - 7
        fig["labels"] += [{"x": x, "y": y - 13, "t": "··", "size": 13}, {"x": x, "y": y + 9, "t": "··", "size": 13},
                          {"x": x - 11 - wide, "y": y - 1, "t": ":", "size": 13}, {"x": x + 11 + wide, "y": y - 1, "t": ":", "size": 13}]
    return fig


u.figure = halide_figure
S, figure, named, structure, pair, fail = u.species, u.figure, u.named, u.structure, u.pair, u.fail


def new_id(id: str) -> None:
    if id in u.IDS:
        fail(f"duplicate id {id}")
    if not id.startswith("o1q-"):
        fail(f"{id}: ids start o1q-")
    u.IDS.add(id)


def lone_pairs(a: Chem.Atom) -> int:
    """As in u0_pools.py, for any main group atom (that one has no aluminium)."""
    return (PT.GetNOuterElecs(a.GetAtomicNum()) - a.GetFormalCharge() - a.GetTotalValence()) // 2


u.new_id = new_id
u.lone_pairs = lone_pairs

# --------------------------------------------------------------------------- tables read from the repo
PKA_TS = (u.REPO / "packages" / "curriculum" / "src" / "pka.ts").read_text(encoding="utf-8")
PKA = {m[1]: float(m[2]) for m in re.finditer(r'id:\s*"([a-z_]+)",[^{}]*?pka:\s*(-?[0-9.]+)', PKA_TS, re.S)}
PKA["hcl"] = u.PKA["hcl"][0]
ROWS = [json.loads(m) for m in re.findall(r'^\s*(\["\d+".*\]),?$', (u.REPO / "src/game/tabs/periodic/pubchemElements.ts").read_text(encoding="utf-8"), re.M)]
EN = {r[1]: float(r[6]) for r in ROWS if r[6]}
SIZE = {r[1]: float(r[7]) for r in ROWS if r[7]}
PT = Chem.GetPeriodicTable()

R_FORMS = "RULE contributors: full octets first, then fewest charges, then minus on the more electronegative atom"
R_LG = "RULE leaving groups: the weaker the base that leaves, the better it leaves (pKa of its acid; size down the halogens)"
R_NUC = "RULE nucleophiles: a charged atom beats its neutral acid; the stronger base wins on one atom; in protic solvent the larger halide wins; crowding slows attack"
R_SOLV = "RULE solvents: an O-H or N-H donor is protic; protic helps SN1 and slows SN2 with an anion, polar aprotic helps SN2"
R_CROWD = "RULE SN2 rate falls with each carbon on the carbon attacked, and with branching next door"
R_BULKY = "RULE a bulky base takes the least crowded H; a small base gives the most substituted alkene; trans is favoured over cis (catalogue row 0.3)"
R_ANTI = "RULE E2 needs H and the leaving group anti, so both axial on a chair"
R_SN1 = "RULE SN1 gives both configurations, often with slightly more inversion (catalogue row 0.2)"
T_SN = "the app's SN1/SN2/E1/E2 table (scripts/u0_pools.py SN_TABLE)"
T_PKA = "pKa values from packages/curriculum/src/pka.ts"
T_EL = "element values from src/game/tabs/periodic/pubchemElements.ts (PubChem)"


def src(*parts: str) -> str:
    return f"{u.SCRIPT}: " + "; ".join(parts) + "."


# --------------------------------------------------------------------------- species
NAMES: dict[str, tuple[str, str]] = {
    "bf3": ("trifluoroborane", "BF₃"), "alcl3": ("trichloroalumane", "AlCl₃"),
    "acetaldehyde": ("acetaldehyde", "acetaldehyde"), "dme": ("methoxymethane", "dimethyl ether"),
    "formamide": ("formamide", "formamide"),
    "chloroacetic": ("chloroacetic acid", "chloroacetic acid"), "acetonitrile": ("acetonitrile", "acetonitrile"),
    "imine": ("N-methylpropan-2-imine", "an imine"), "ethanethiol": ("ethanethiol", "ethanethiol"),
    "h2s": ("hydrogen sulfide", "hydrogen sulfide"),
    "butyne": ("but-1-yne", "but-1-yne"), "butane": ("butane", "butane"),
    "glycolic": ("hydroxyacetic acid", "hydroxyacetic acid"), "aminoethanol": ("2-aminoethan-1-ol", "2-aminoethanol"),
    "pentynamine": ("pent-4-yn-1-amine", "pent-4-yn-1-amine"), "butynol": ("but-3-yn-1-ol", "but-3-yn-1-ol"),
    "hmphenol": ("4-(hydroxymethyl)phenol", "4-(hydroxymethyl)phenol"),
    "chlorobutane": ("1-chlorobutane", "1-chlorobutane"), "butanol": ("butan-1-ol", "butan-1-ol"), "butanamine": ("butan-1-amine", "butan-1-amine"),
    "fluoropropane": ("1-fluoropropane", "1-fluoropropane"), "chloropropane": ("1-chloropropane", "1-chloropropane"),
    "bromopropane": ("1-bromopropane", "1-bromopropane"), "iodopropane": ("1-iodopropane", "1-iodopropane"),
    "dmso": ("dimethyl sulfoxide", "DMSO"), "hexane": ("hexane", "hexane"),
    "pentanenitrile": ("pentanenitrile", "pentanenitrile"), "butanenitrile": ("butanenitrile", "butanenitrile"),
    "neopentyl": ("1-bromo-2,2-dimethylpropane", "1-bromo-2,2-dimethylpropane"),
    "bromopentane1": ("1-bromopentane", "1-bromopentane"), "bromopentane2": ("2-bromopentane", "2-bromopentane"),
    "tamylbr": ("2-bromo-2-methylbutane", "2-bromo-2-methylbutane"),
    "r_bromobutane2": ("(R)-2-bromobutane", "(R)-2-bromobutane"),
    "s_mbn": ("(S)-2-methylbutanenitrile", "the (S) nitrile"), "r_mbn": ("(R)-2-methylbutanenitrile", "the (R) nitrile"),
    "s_iodobutane": ("(S)-2-iodobutane", "(S)-2-iodobutane"), "r_iodobutane": ("(R)-2-iodobutane", "(R)-2-iodobutane"),
    "cis_brmecp": ("cis-1-bromo-3-methylcyclopentane", "cis-1-bromo-3-methylcyclopentane"),
    "trans_cnmecp": ("trans-3-methylcyclopentane-1-carbonitrile", "trans nitrile"),
    "cis_cnmecp": ("cis-3-methylcyclopentane-1-carbonitrile", "cis nitrile"),
    "mecpene": ("3-methylcyclopent-1-ene", "3-methylcyclopentene"),
    "cis_brmech": ("cis-1-bromo-4-methylcyclohexane", "cis-1-bromo-4-methylcyclohexane"),
    "trans_cnmech": ("trans-4-methylcyclohexane-1-carbonitrile", "trans nitrile"),
    "cis_cnmech": ("cis-4-methylcyclohexane-1-carbonitrile", "cis nitrile"),
    "mechexene4": ("4-methylcyclohex-1-ene", "4-methylcyclohexene"),
    "r_bmop": ("(R)-2-bromo-1-methoxypropane", "(R)-2-bromo-1-methoxypropane"),
    "s_bmh": ("(S)-3-bromo-3-methylhexane", "(S)-3-bromo-3-methylhexane"),
    "r_mhol": ("(R)-3-methylhexan-3-ol", "(R)-3-methylhexan-3-ol"), "s_mhol": ("(S)-3-methylhexan-3-ol", "(S)-3-methylhexan-3-ol"),
    "bromocyclohexane": ("bromocyclohexane", "bromocyclohexane"), "ethoxycyclohexane": ("ethoxycyclohexane", "ethoxycyclohexane"),
    "mb2ene": ("2-methylbut-2-ene", "2-methylbut-2-ene"), "mb1ene": ("2-methylbut-1-ene", "2-methylbut-1-ene"), "mb1ene3": ("3-methylbut-1-ene", "3-methylbut-1-ene"),
    "e_pentene": ("(E)-pent-2-ene", "(E)-pent-2-ene"), "z_pentene": ("(Z)-pent-2-ene", "(Z)-pent-2-ene"), "pent1ene": ("pent-1-ene", "pent-1-ene"),
    "tbuoxypentane": ("2-[(2-methylpropan-2-yl)oxy]pentane", "the ether"),
    "cis_tbu": ("cis-1-bromo-4-tert-butylcyclohexane", "cis"), "trans_tbu": ("trans-1-bromo-4-tert-butylcyclohexane", "trans"),
    "trans_2me": ("trans-1-bromo-2-methylcyclohexane", "trans-1-bromo-2-methylcyclohexane"),
    "mechexene1": ("1-methylcyclohex-1-ene", "1-methylcyclohexene"), "mechexene3": ("3-methylcyclohex-1-ene", "3-methylcyclohexene"),
    "exoch": ("methylidenecyclohexane", "methylenecyclohexane"),
    "tbume": ("2-methoxy-2-methylpropane", "2-methoxy-2-methylpropane"),
    "ethoxybutane1": ("1-ethoxybutane", "1-ethoxybutane"),
}


def build_species() -> None:
    u.opsin_all([n for n, _ in NAMES.values()])
    u.build_species()
    for key, (name, shown) in NAMES.items():
        if u.OPSIN[name] is None:
            fail(f"OPSIN could not parse {name}")
        else:
            u.add_species(key, u.OPSIN[name], shown, f"OPSIN {name}")
    if u.FAILURES:
        return
    made = [
        ("methylammonium", u.conj_acid(S("methylamine"), "[NX3]"), "methylammonium"),
        ("methylamide", u.conj_base(S("methylamine"), "[NX3]"), "methylamide"),
        ("ma_ylide", u.conj_base(u.conj_acid(S("methylamine"), "[NX3]"), "[CH3]"), "H⁺ taken from C"),
        ("methyloxonium", u.conj_acid(S("methanol"), "[OX2H1]"), "methanol plus H⁺"),
        ("hydrosulfide", u.conj_base(S("h2s"), "[SX2]"), "hydrosulfide"),
        ("amide_ion", u.conj_base(S("ammonia"), "[NX3]"), "amide ion"),
        ("methyl_anion", u.conj_base(S("methane"), "[CH4]"), "methyl anion"),
        ("ethynyl", u.conj_base(S("ethyne"), "[CH]"), "ethynyl anion"),
        ("vinyl", u.conj_base(S("ethene"), "[CH2]"), "vinyl anion"),
        ("ethyl_anion", u.conj_base(S("ethane"), "[CH3]"), "ethyl anion"),
        ("butynide", u.conj_base(S("butyne"), "[CH]"), "but-1-yn-1-ide"),
        ("chloroacetate", u.conj_base(S("chloroacetic"), "[OX2H1]"), "chloroacetate"),
        ("bicarbonate", u.conj_base(S("carbonic_acid"), "[OX2H1]"), "bicarbonate"),
        ("butoxonium", u.conj_acid(S("butanol"), "[OX2H1]"), "butan-1-ol plus H⁺"),
        ("tbu_oxonium", u.conj_acid(S("tbuoh"), "[OX2H1]"), "tert-butanol plus H⁺"),
        ("ald_enolate", u.conj_base(S("acetaldehyde"), "[CH3]"), "acetaldehyde minus H⁺"),
        ("oxocarbenium", hydride_off(S("dme")), "dimethyl ether minus H⁻"),
        ("mh_cation", u.heterolysis(Chem.MolToSmiles(u.mol(S("s_bmh")), isomericSmiles=False)), "the cation"),
    ]
    for x in ("fluoride", "chloride", "iodide"):
        made.append((x, {"fluoride": "[F-]", "chloride": "[Cl-]", "iodide": "[I-]"}[x], x))
    for key, smi, shown in made:
        u.add_species(key, smi, shown, "made in RDKit")


def hydride_off(smi: str) -> str:
    """Take H with its two electrons off the first CH3: carbon is left with a plus."""
    rw = Chem.RWMol(u.mol(smi))
    a = rw.GetAtomWithIdx(u.site(smi, "[CH3]"))
    a.SetNoImplicit(True)
    a.SetNumExplicitHs(2)
    a.SetFormalCharge(1)
    Chem.SanitizeMol(rw)
    return Chem.MolToSmiles(rw)


# --------------------------------------------------------------------------- what RDKit is asked
def octet_short(a: Chem.Atom) -> bool:
    if a.GetSymbol() == "H":
        return False
    return 2 * a.GetTotalValence() + 2 * u.lone_pairs(a) < 8


def electrons_around(a: Chem.Atom) -> int:
    return int(2 * a.GetTotalValence() + 2 * u.lone_pairs(a))


def forms(key: str) -> list[Chem.Mol]:
    flags = Chem.ALLOW_INCOMPLETE_OCTETS | Chem.ALLOW_CHARGE_SEPARATION
    out: dict[str, Chem.Mol] = {}
    for m in Chem.ResonanceMolSupplier(u.mol(S(key)), flags):
        m = Chem.Mol(m)
        Chem.SanitizeMol(m, Chem.SANITIZE_ALL ^ Chem.SANITIZE_KEKULIZE)
        out[Chem.MolToSmiles(m, canonical=False) + str([a.GetFormalCharge() for a in m.GetAtoms()])] = m
    if key in PUSH:  # the supplier leaves these out: move one pair by hand, as the arrow would
        c, o, order, qc, qo = PUSH[key]
        rw = Chem.RWMol(u.mol(S(key)))
        i, j = u.site(S(key), c), u.site(S(key), o)
        rw.GetBondBetweenAtoms(i, j).SetBondType(order)
        rw.GetAtomWithIdx(i).SetFormalCharge(qc)
        rw.GetAtomWithIdx(j).SetFormalCharge(qo)
        for a in rw.GetAtoms():
            a.SetNumExplicitHs(u.mol(S(key)).GetAtomWithIdx(a.GetIdx()).GetTotalNumHs())
            a.SetNoImplicit(True)
        Chem.SanitizeMol(rw)
        out["pushed"] = rw.GetMol()
    return list(out.values())


# key: carbon, oxygen, the C-O bond after the push, and the two charges after it
PUSH = {"formaldehyde": ("[CX3]", "[OX1]", Chem.BondType.SINGLE, 1, -1), "oxocarbenium": ("[CX3+]", "[OX2]", Chem.BondType.DOUBLE, 0, 1)}


def form_score(m: Chem.Mol) -> tuple:
    """Lower is better (R_FORMS)."""
    q = [(a.GetFormalCharge(), EN[a.GetSymbol()]) for a in m.GetAtoms() if a.GetFormalCharge()]
    return (sum(octet_short(a) for a in m.GetAtoms()), len(q), round(sum(c * e for c, e in q), 3))


def form_with(key: str, test) -> Chem.Mol:
    hits = [m for m in forms(key) if test(m)]
    if not hits:
        fail(f"{key}: no contributor passes the test, of {[Chem.MolToSmiles(m) for m in forms(key)]}")
        return u.mol(S(key))
    return hits[0]


def charge_on(sym: str, sign: int):
    return lambda m: any(a.GetSymbol() == sym and a.GetFormalCharge() == sign for a in m.GetAtoms())


def form_fig(key: str, m: Chem.Mol, name: str) -> dict:
    return {"figure": figure(S(key), source=m, pairs=True), "name": name}


HYB = {Chem.HybridizationType.SP: "sp", Chem.HybridizationType.SP2: "sp2", Chem.HybridizationType.SP3: "sp3"}
S_SHARE = {"sp": 50, "sp2": 33, "sp3": 25}


def hyb(key: str) -> str:
    return HYB[u.charged_atom(S(key)).GetHybridization()]


def halogen_near(key: str) -> bool:
    m = u.mol(S(key))
    c = u.charged_atom(S(key)).GetIdx()
    return any(a.GetSymbol() in ("F", "Cl", "Br") and len(Chem.GetShortestPath(m, c, a.GetIdx())) - 1 <= 4 for a in m.GetAtoms() if a.GetIdx() != c)


def factor(a: str, b: str) -> str | None:
    """The one thing that differs between two anions, or None when it is not exactly one."""
    diff = []
    if u.charged_atom(S(a)).GetSymbol() != u.charged_atom(S(b)).GetSymbol():
        diff.append("atom")
    if (u.resonance_count(S(a)) > 1) != (u.resonance_count(S(b)) > 1):
        diff.append("resonance")
    if halogen_near(a) != halogen_near(b):
        diff.append("induction")
    if not diff and hyb(a) != hyb(b):  # a shared lone pair is sp2 by definition, so this is asked last
        diff.append("orbital")
    return diff[0] if len(diff) == 1 else None


def sn2_flip(smi: str, nu: str) -> str:
    """Backside attack at the C-Br carbon: swap Br for the nucleophile's atom in place, then invert the centre."""
    m = u.mol(smi)
    c, br = u.site(smi, "[CX4][Br]"), u.site(smi, "[Br]")
    rw = Chem.RWMol(m)
    rw.ReplaceAtom(br, Chem.Atom({"CN": "C", "I": "I"}[nu]))
    if nu == "CN":
        rw.AddBond(br, rw.AddAtom(Chem.Atom("N")), Chem.BondType.TRIPLE)
    rw.GetAtomWithIdx(c).InvertChirality()
    Chem.SanitizeMol(rw)
    return Chem.MolToSmiles(rw)


def same_up_to_mirror(a: str, b: str) -> bool:
    return u.canon(a) in (u.canon(b), u.mirror(b))


def alkenes(key: str) -> list[str]:
    """Every alkene loss of H and Br can give, E and Z counted apart."""
    out = set()
    flat = Chem.MolToSmiles(u.mol(S(key)), isomericSmiles=False)
    for products in u.react(u.E2_SMARTS, flat):
        alkene = next(p for p in products if "Br" not in p)
        for iso in EnumerateStereoisomers(u.mol(alkene)):
            out.add(Chem.MolToSmiles(iso))
    return sorted(out)


def flat(smi: str) -> str:
    return Chem.MolToSmiles(u.mol(smi), isomericSmiles=False)


def main_alkene(key: str, bulky: bool, options: dict[str, str]) -> str | None:
    """The option that is the most (small base) or least (bulky base) substituted alkene this halide can give."""
    made = {flat(a) for a in alkenes(key)}
    rank = {a: u.alkene_subst(a) for a in made}
    want = min(rank.values()) if bulky else max(rank.values())
    best = [a for a, n in rank.items() if n == want]
    hits = [o for o, k in options.items() if flat(S(k)) in best]
    return hits[0] if len(best) == 1 and len(hits) == 1 else None


def anti_carbons(key: str, lowest_only: bool) -> set[int]:
    """Carbons next to C-Br that hold an H anti to Br (dihedral over 160) in a relaxed ring shape."""
    m = Chem.AddHs(u.mol(S(key)))
    ids = AllChem.EmbedMultipleConfs(m, 60, randomSeed=7)
    energies = [e for _, e in AllChem.MMFFOptimizeMoleculeConfs(m, maxIters=2000)]
    low = min(energies)
    br = next(a for a in m.GetAtoms() if a.GetSymbol() == "Br")
    c = br.GetNeighbors()[0]
    out = set()
    for cid, e in zip(ids, energies):
        if e - low > (0.5 if lowest_only else 6.0):
            continue
        conf = m.GetConformer(cid)
        for b in c.GetNeighbors():
            if b.GetSymbol() != "C":
                continue
            for h in b.GetNeighbors():
                if h.GetSymbol() == "H" and abs(AllChem.GetDihedralDeg(conf, h.GetIdx(), b.GetIdx(), c.GetIdx(), br.GetIdx())) > 160:
                    out.add(b.GetIdx())
    return out


SITES = [("carboxylic_acid", "[OX2H1][CX3]=O"), ("phenol", "[OX2H1]c"), ("alcohol", "[OX2H1][CX4]"), ("terminal_alkyne_ch", "[CX2;H1]#C"),
         ("amine_nh", "[NX3;H2,H1][CX4]"), ("alkane_ch", "[CX4;H1,H2,H3]")]


def site_pka(smi: str, idx: int) -> float | None:
    for name, sma in SITES:
        if idx in {hit[0] for hit in u.mol(smi).GetSubstructMatches(Chem.MolFromSmarts(sma))}:
            return PKA[name] if name in PKA else fail(f"no pKa row {name}")
    return None


# --------------------------------------------------------------------------- the four question shapes
Opt = tuple[str, str, str]


def q(node: str, id: str, prompt: str, opts: list[Opt], derived: str | None, expl: str, source: str, visual: dict | None = None,
      tiles: dict[str, str] | dict[str, dict] | None = None, brief: str | None = None, level: int = 1, concept: str = "structure_and_bonding",
      pairs: bool = True) -> None:
    """One question. The first option written is the right one; the writer moves it to another slot."""
    drawn = None
    if tiles is not None:
        drawn = {o: (named(t, pairs=pairs) if isinstance(t, str) else t) for o, t in tiles.items()}
    u.mcq(node, id, prompt, opts, derived, opts[0][0], expl, source, visual, brief=brief, concept=concept, tiles=drawn, levels=[level])


def versus(node: str, id: str, prompt: str, a: tuple[str, str], b: tuple[str, str], tie: tuple[str, str], score, expl: str, source: str,
           names: tuple[str, str] | None = None, figs: tuple[dict, dict] | None = None, answer: str = "a", **kw) -> None:
    """Two drawn cards and a worded tie. a and b are (species key, why); the higher score wins and equal scores tie."""
    sa, sb = score(a[0]), score(b[0])
    derived = "tie" if sa == sb else "a" if sa > sb else "b"
    na, nb = names or (u.name_of(a[0]), u.name_of(b[0]))
    cap = lambda s: s[:1].upper() + s[1:]
    rows = {"a": ("a", cap(na), a[1]), "b": ("b", cap(nb), b[1]), "tie": ("tie", tie[0], tie[1])}
    opts = [rows[answer]] + [r for k, r in rows.items() if k != answer]
    fa, fb = figs or (named(a[0], pairs=True), named(b[0], pairs=True))
    # The written right answer is always card a, so half the questions swap sides (by id, so a rerun gives the same file).
    swap = sum(map(ord, id)) // 3 % 2 == 1
    q(node, id, prompt, opts, derived, expl, source, visual=pair(fb, fa) if swap else pair(fa, fb), **kw)
    CARDS[id] = {"a": "b", "b": "a"} if swap else {"a": "a", "b": "b"}


def tap(node: str, id: str, prompt: str, key: str, spots: list[tuple[str, int, str, str]], derived: str | None, expl: str, source: str,
        pairs: bool = True, **kw) -> None:
    """Tap the atom. spots: (option id, atom index in the species' SMILES, name, why), the right one first."""
    where: dict[int, tuple[float, float]] = {}
    fig = figure(S(key), pairs=pairs, where=where)
    m = u.mol(S(key))
    visual = {"kind": "structure", "large": True, "figure": fig, "name": u.name_of(key),
              "atoms": {o: {"x": where[i][0], "y": where[i][1], "element": m.GetAtomWithIdx(i).GetSymbol(), "name": name} for o, i, name, _ in spots}}
    q(node, id, prompt, [(o, name, why) for o, _, name, why in spots], derived, expl, source, visual=visual, **kw)


def order(node: str, id: str, prompt: str, brief: str, cards: list[tuple[str, str, str]], score, ends: tuple[str, str], criterion: str, topic: str,
          why: str, look: str, source: str, pairs: bool = True) -> None:
    """A rank question. cards: (species key, label, why), first to last."""
    names = [label for _, label, _ in cards]
    said = ", then ".join(n[0].lower() + n[1:] for n in names)
    u.ladder(node, id, [(f"c{i + 1}", label, key, note) for i, (key, label, note) in enumerate(cards)], score, prompt, brief, criterion, topic, ends,
             prompt, (f"The order is {said}.", why, look), ("You swapped the top two.", cards[0][2], look), why, source, topic, {"pairs": pairs})


# --------------------------------------------------------------------------- Unit B: resonance and charge
def unit_b() -> None:
    n, c = "o1-major-contributor", "resonance_and_delocalisation"

    def contest(id, prompt, key, ta, tb, na, nb, wa, wb, wt, expl, **kw):
        fa, fb = form_with(key, ta), form_with(key, tb)
        sa, sb = form_score(fa), form_score(fb)
        versus(n, id, prompt, ("a", wa), ("b", wb), ("They count the same", wt), lambda k: 1 if sa == sb else -(sa if k == "a" else sb)[0] * 100 - (sa if k == "a" else sb)[1] * 10 - (sa if k == "a" else sb)[2],
               expl, src("contributors from ResonanceMolSupplier", R_FORMS, T_EL), names=(na, nb), figs=(form_fig(key, fa, na), form_fig(key, fb, nb)), concept=c, **kw)

    contest("o1q-maj-enolate", "These are two forms of one ion. Pick the one that counts more.", "ald_enolate", charge_on("O", -1), charge_on("C", -1),
            "Minus on O", "Minus on C", "Oxygen pulls harder on electrons than carbon, so it holds the minus better.",
            "Every atom has its octet here too, but carbon holds a minus less well than oxygen.",
            "The two forms put the minus on different atoms, so they do not count the same.",
            "Both forms have full octets and one charge. The tie breaker is the atom that holds the minus, and oxygen beats carbon.")
    contest("o1q-maj-carbonyl", "These are two forms of formaldehyde. Pick the one that counts more.", "formaldehyde",
            lambda m: not any(a.GetFormalCharge() for a in m.GetAtoms()), lambda m: charge_on("O", -1)(m) and charge_on("C", 1)(m),
            "No charges", "Plus on C, minus on O", "Every atom has an octet and nothing is charged.",
            "Carbon has only six electrons here, and two charges had to be made.",
            "One form has a full octet on carbon and the other does not.",
            "Full octets come first, then fewer charges. The form with C=O wins on both. The other form still counts a little, and it shows why the carbon is short of electrons.")
    contest("o1q-maj-oxocarbenium", "These are two forms of one cation. Pick the one that counts more.", "oxocarbenium", charge_on("O", 1), charge_on("C", 1),
            "Plus on O", "Plus on C", "The plus sits on oxygen, but every atom has a full octet.",
            "Carbon has only six electrons in this form.",
            "Count the electrons around the CH2 carbon in each form. They differ.",
            "A full octet matters more than which atom holds the plus. Oxygen shares a lone pair, so carbon gets its octet.", level=2)
    ac = [m for m in forms("acetate") if form_score(m) == min(form_score(x) for x in forms("acetate"))]
    minus_at = lambda m: next(a.GetIdx() for a in m.GetAtoms() if a.GetFormalCharge() < 0)
    ox = sorted({minus_at(m) for m in ac})
    if len(ox) != 2:
        fail(f"acetate: best contributors put the minus on {ox}")
    versus(n, "o1q-maj-acetate", "These are two forms of acetate. Pick the one that counts more.",
           ("a", "It has the same atoms, bonds and charge as the other form, only turned over."), ("b", "It has the same atoms, bonds and charge as the other form, only turned over."),
           ("They count the same", "The two oxygens are alike, so neither form is better."), lambda k: 0 if len({form_score(m) for m in ac}) == 1 else 1,
           "The two forms differ only in which oxygen holds the minus. The oxygens are alike, so the real ion is an even blend.",
           src("both best contributors scored the same", R_FORMS), names=("Minus on one O", "Minus on the other O"),
           figs=(form_fig("acetate", next(m for m in ac if minus_at(m) == ox[0]), "Minus on one O"), form_fig("acetate", next(m for m in ac if minus_at(m) == ox[1]), "Minus on the other O")),
           answer="tie", concept=c)
    contest("o1q-maj-amide", "These are two forms of formamide. Pick the one that counts more.", "formamide",
            lambda m: not any(a.GetFormalCharge() for a in m.GetAtoms()), lambda m: charge_on("O", -1)(m) and charge_on("N", 1)(m),
            "No charges", "Plus on N, minus on O", "Every atom has an octet and nothing is charged.",
            "Every atom has an octet, but the pair moving out of N made two charges.",
            "Both have full octets, so count the charges next. One has none and one has two.",
            "When every atom has its octet in both forms, the form with fewer charges counts more. The charged form still matters, and it is why N shares its pair.", level=2)
    f_o, f_c = form_with("ald_enolate", charge_on("O", -1)), form_with("ald_enolate", charge_on("C", -1))
    q(n, "o1q-maj-why", "The form with the minus on O counts more. Pick why.",
      [("en", "Oxygen pulls harder on electrons", "Oxygen is more electronegative than carbon, so a minus sits there more easily."),
       ("octet", "Only that form gives every atom an octet", "Check the other form. Carbon has a lone pair and three bonds, which is eight."),
       ("size", "Oxygen is the larger atom", "Oxygen is a little smaller than carbon. Size decides down a column, not along a row.")],
      "octet" if form_score(f_o)[0] != form_score(f_c)[0] else "en" if EN["O"] > EN["C"] else None,
      "Both forms pass the octet test, so the choice comes down to the atom that carries the minus.",
      src("octets counted in RDKit", T_EL), visual=pair(form_fig("ald_enolate", f_o, "Minus on O"), form_fig("ald_enolate", f_c, "Minus on C")), concept=c)

    n = "o1-ario-atom"
    order(n, "o1q-atom-row", "Rank these ions, steadiest first.", "All four charged atoms are in the same row.",
          [("fluoride", "Fluoride", "Fluorine pulls hardest on electrons, so it holds a minus best."),
           ("hydroxide", "Hydroxide", "Oxygen comes next after fluorine."),
           ("amide_ion", "Amide ion", "Nitrogen pulls less than oxygen, so its minus is less steady."),
           ("methyl_anion", "Methyl anion", "Carbon pulls least of the four, so its minus is the least steady.")],
          lambda k: EN[u.charged_atom(S(k)).GetSymbol()], ("Steadiest", "Least steady"), "basicity", "structure_and_bonding",
          "Along a row the atoms are close in size, so the one that pulls hardest on electrons holds a minus best.",
          "Find each charged atom in its row and read left to right.", src("charged atoms ranked by electronegativity", T_EL))
    versus(n, "o1q-atom-sulfur", "Pick the steadier ion.", ("hydrosulfide", "Sulfur is much larger than oxygen, so the charge has more room."),
           ("hydroxide", "Oxygen is more electronegative, but it is small and the charge is crowded."),
           ("They are equally steady", "The charge sits on two different atoms, and their sizes differ a lot."), lambda k: SIZE[u.charged_atom(S(k)).GetSymbol()],
           "Oxygen and sulfur are in one column. Down a column, size decides, and the larger atom holds the charge better.",
           src("charged atoms are in one column, ranked by radius", T_EL))
    order(n, "o1q-atom-halides", "Rank these ions, steadiest first.", "All four are in the same column.",
          [("iodide", "Iodide", "Iodine is the largest, so the charge is spread over the most space."),
           ("bromide", "Bromide", "Bromine is smaller than iodine and larger than chlorine."),
           ("chloride", "Chloride", "Chlorine is small, so its charge is more crowded."),
           ("fluoride", "Fluoride", "Fluorine is the smallest, so its charge is the most crowded.")],
          lambda k: SIZE[u.charged_atom(S(k)).GetSymbol()], ("Steadiest", "Least steady"), "basicity", "structure_and_bonding",
          "Down a column the atoms get larger, and a larger atom spreads the charge over more space.",
          "All four are halogens, so compare size.", src("charged atoms ranked by radius", T_EL))
    en_pick, size_pick = max("OS", key=EN.get), max("OS", key=SIZE.get)
    q(n, "o1q-atom-which-rule", "Oxygen and sulfur share a column. Pick what decides which holds a minus better.",
      [("size", "Which atom is larger", "Down a column size wins, so sulfur holds a minus better."),
       ("en", "Which atom is more electronegative", "That rule would choose oxygen. It works along a row, not down a column."),
       ("pairs", "Which atom has more lone pairs", "Both ions have three lone pairs on the charged atom, so that cannot decide it.")],
      "size" if en_pick != size_pick and u.lone_pairs(u.charged_atom(S("hydroxide"))) == u.lone_pairs(u.charged_atom(S("hydrosulfide"))) else None,
      "Use electronegativity along a row and size down a column. They point opposite ways for oxygen and sulfur, and size is right.",
      src("the two rules point at different atoms, lone pairs are equal", T_EL), visual=pair(named("hydroxide", pairs=True), named("hydrosulfide", pairs=True)))
    versus(n, "o1q-atom-on", "Pick the steadier ion.", ("methoxide", "Oxygen pulls harder than nitrogen, so it holds the minus better."),
           ("methylamide", "Nitrogen is next to oxygen in the row and pulls less."),
           ("They are equally steady", "The charge sits on oxygen in one and nitrogen in the other."), lambda k: EN[u.charged_atom(S(k)).GetSymbol()],
           "Oxygen and nitrogen are neighbours in a row, so the more electronegative one holds the minus better.",
           src("one row, ranked by electronegativity", T_EL, "agrees with " + T_PKA if PKA["alcohol"] < PKA["amine_nh"] else fail("pKa disagrees")))

    n = "o1-ario-orbital"
    share = lambda k: S_SHARE[hyb(k)]
    order(n, "o1q-orb-ladder", "Rank these ions, steadiest first.", "The minus is on carbon each time. Only the orbital changes.",
          [("ethynyl", "Ethynyl anion", "The pair is in an sp orbital, half s, so it sits closest to the nucleus."),
           ("vinyl", "Vinyl anion", "The pair is in an sp2 orbital, one third s."),
           ("ethyl_anion", "Ethyl anion", "The pair is in an sp3 orbital, one quarter s, so it sits farthest out.")],
          share, ("Steadiest", "Least steady"), "carbanion_stability", "structure_and_bonding",
          "More s in the orbital holds the pair closer to the nucleus, and a pair held closer is steadier.",
          "Count the bonds between the two carbons, then name the orbital.", src("hybridisation from RDKit", "order agrees with " + T_PKA))
    nit = {"nitrile": S("acetonitrile"), "imine": S("imine"), "amine": S("methylamine")}
    at_n = {k: HYB[next(a for a in u.mol(v).GetAtoms() if a.GetSymbol() == "N").GetHybridization()] for k, v in nit.items()}
    q(n, "o1q-orb-nitrogen", "Pick the molecule whose N holds its lone pair closest.",
      [("nitrile", "Acetonitrile", "Its N is sp, half s, so the pair sits closest."),
       ("imine", "The imine", "Its N is sp2, one third s. The pair sits farther out than in an sp orbital."),
       ("amine", "Methylamine", "Its N is sp3, one quarter s. That pair sits farthest out of the three.")],
      max(at_n, key=lambda k: S_SHARE[at_n[k]]), "A triple bond makes N sp. The more s in the orbital, the closer the lone pair sits.",
      src(f"nitrogen hybridisation from RDKit {at_n}"), tiles={"nitrile": "acetonitrile", "imine": "imine", "amine": "methylamine"})

    n = "o1-ario-mixed"
    opts = {"atom": "The atom", "resonance": "Resonance", "induction": "Induction", "orbital": "The orbital"}

    def which(id, a, b, right, whys, expl):
        q(n, id, "Pick the one factor that sets these two ions apart.",
          [(right, opts[right], whys[right])] + [(k, opts[k], whys[k]) for k in opts if k != right], factor(a, b), expl,
          src("charged atom, resonance, nearby halogens and orbital compared in RDKit, and only one differs"), visual=pair(named(a, pairs=True), named(b, pairs=True)))

    which("o1q-mix-resonance", "acetate", "ethoxide", "resonance",
          {"resonance": "Acetate shares its minus over two oxygens. Ethoxide keeps it on one.", "atom": "The minus is on oxygen in both.",
           "induction": "Neither ion has an electronegative atom off to the side.", "orbital": "The orbital changes only because acetate's pair is shared. The sharing is the reason."},
          "The atom is oxygen in both, so look for a pi bond next to the charge. Only acetate has one.")
    which("o1q-mix-induction", "chloroacetate", "acetate", "induction",
          {"induction": "Chlorine pulls electrons through the bonds and eases the charge.", "atom": "The minus is on oxygen in both.",
           "resonance": "Both ions share the minus over two oxygens, so resonance does not separate them.", "orbital": "The charge sits in the same kind of orbital in both."},
          "Atom and resonance match in these two ions. What differs is the chlorine one carbon away.")
    app = {"butynide": -PKA["terminal_alkyne_ch"], "methylamide": -PKA["amine_nh"], "acetate": -PKA["carboxylic_acid"], "phenoxide": -PKA["phenol"], "methoxide": -PKA["alcohol"]}
    versus(n, "o1q-mix-alkynide", "Pick the steadier ion. Use the pKa of the acid each one comes from.",
           ("butynide", "It comes from the stronger acid, pKa 25, so it is the steadier base."), ("methylamide", "Nitrogen pulls harder than carbon, but this ion comes from the weaker acid, pKa 35."),
           ("They are equally steady", "The two acids are ten pKa units apart."), lambda k: app[k],
           "The atom points to nitrogen and the orbital points to carbon. Here the sp orbital wins, and the pKa values show it.",
           src(T_PKA), brief="pKa: alkyne C-H 25, amine N-H 35.", level=2, concept="pka_and_acidity")
    won = "orbital" if app["butynide"] > app["methylamide"] and EN["N"] > EN["C"] and hyb("butynide") == "sp" else None
    q(n, "o1q-mix-who-won", "The minus on carbon is steadier here. Pick the factor that won.",
      [("orbital", "The orbital", "Carbon's pair is in an sp orbital, held close to the nucleus."),
       ("atom", "The atom", "The atom rule favours nitrogen, so it lost this one."),
       ("resonance", "Resonance", "Neither ion has a second resonance form.")], won,
      "Atom, resonance, induction, orbital is an order to check things in. It is not a law, and pKa settles a clash.",
      src(T_PKA, T_EL, "hybridisation from RDKit"), visual=pair(named("butynide", pairs=True), named("methylamide", pairs=True)), brief="pKa: alkyne C-H 25, amine N-H 35.", level=2)
    order(n, "o1q-mix-ladder", "Rank these ions, steadiest first.", "Look at the atom, then look for resonance.",
          [("acetate", "Acetate", "Its minus is on oxygen and shared by a second oxygen."),
           ("phenoxide", "Phenoxide", "Its minus is on oxygen and shared with ring carbons, which hold it less well."),
           ("methoxide", "Methoxide", "Its minus is on oxygen with nowhere to go."),
           ("methylamide", "Methylamide", "Its minus is on nitrogen with nowhere to go.")],
          lambda k: app[k], ("Steadiest", "Least steady"), "basicity", "pka_and_acidity",
          "Oxygen beats nitrogen, and among the oxygens the ones that share the charge come first. Sharing with oxygen beats sharing with carbon.",
          "Sort by atom first, then compare how each oxygen shares its charge.", src(T_PKA))


# --------------------------------------------------------------------------- Unit C: acids and bases
def unit_c() -> None:
    c = "pka_and_acidity"
    n = "o1-conj-base"
    q(n, "o1q-cb-ammonium", "Methylammonium gives one H⁺ away. Pick what is left.",
      [("amine", "Methylamine", "The H⁺ leaves N and its bonding pair stays behind as a lone pair."),
       ("amide", "Methylamide", "That is two H⁺ gone. A conjugate base has lost exactly one."),
       ("ylide", "The H⁺ came off carbon", "The H⁺ comes off N, where the plus charge is.")],
      u.key_where({"amine": S("methylamine"), "amide": S("methylamide"), "ylide": S("ma_ylide")}, u.conj_base(S("methylammonium"), "[NX4]")),
      "Take one H⁺ off N and leave its electrons. The charge drops by one, from plus one to zero.",
      src("H+ taken off N in RDKit"), visual=structure("methylammonium", pairs=True), tiles={"amine": "methylamine", "amide": "methylamide", "ylide": "ma_ylide"}, concept=c)
    q(n, "o1q-ca-methanol", "Methanol takes one H⁺ on its oxygen. Pick what forms.",
      [("onium", "Plus on O, two H on O", "One H⁺ joined through a lone pair, so the charge went up by one."),
       ("oxide", "Methoxide", "That is methanol after LOSING one H⁺. This time it gained one."),
       ("same", "Methanol, unchanged", "Taking on H⁺ adds a bond to O and a plus charge.")],
      u.key_where({"onium": S("methyloxonium"), "oxide": S("methoxide"), "same": S("methanol")}, u.conj_acid(S("methanol"), "[OX2H1]")),
      "Adding H⁺ uses one of oxygen's lone pairs and raises the charge by one. The result is methanol's conjugate acid.",
      src("H+ added at O in RDKit"), tiles={"onium": "methyloxonium", "oxide": "methoxide", "same": "methanol"}, concept=c)

    n = "o1-proton-arrows"
    both = pair(named("hydroxide", pairs=True), named("acetic_acid", pairs=True))
    giver = "lp" if u.lone_pairs(u.charged_atom(S("hydroxide"))) > 0 else None
    q(n, "o1q-pt-tail", "Hydroxide takes H⁺ from acetic acid. Pick where the first arrow starts.",
      [("lp", "A lone pair on hydroxide's O", "An arrow starts at electrons, and this pair makes the new O-H bond."),
       ("h", "The H of the acid", "The H has no electrons to give. Arrows start at electrons."),
       ("bond", "The O-H bond of the acid", "That is the second arrow. It shows where the old bond's electrons go.")], giver,
      "The base brings the electrons. Its lone pair reaches out, so the arrow starts there.",
      src("the base's charged atom has lone pairs"), visual=both, concept=c)
    prod = u.conj_base(S("acetic_acid"), "[OX2H1]")
    q(n, "o1q-pt-head", "Now pick where that first arrow ends.",
      [("h", "The H on the acid's O", "The new bond forms between hydroxide's O and this H."),
       ("c", "The C=O carbon", "That would make a bond to carbon. Here the base only takes a proton."),
       ("o", "The O that holds the H", "Two oxygens are not joining. The H between them is what moves.")],
      "h" if prod == S("acetate") else None, "An arrow ends where the new bond forms, which is at the acidic H.",
      src("product is acetate, so only the O-H hydrogen moved"), visual=both, concept=c)
    q(n, "o1q-pt-second", "The acid's O-H bond breaks. Pick where its two electrons go.",
      [("o", "Onto the O they came from", "They stay as a lone pair, which gives acetate its minus."),
       ("h", "Onto the H", "Then H would leave with a pair, as hydride. In a proton transfer it leaves with none."),
       ("base", "Onto hydroxide", "Hydroxide gives electrons here. It takes only the H⁺.")],
      "o" if u.charged_atom(S("acetate")).GetSymbol() == "O" else None, "H⁺ leaves without electrons, so the bond's pair stays on oxygen.",
      src("acetate carries its minus on O"), visual=structure("acetic_acid", pairs=True), concept=c)
    q(n, "o1q-pt-count", "Pick how many arrows one proton transfer needs.",
      [("two", "Two", "One arrow makes the new bond to H and one breaks the old bond."),
       ("one", "One", "With one arrow H would have two bonds. The old one has to break too."),
       ("three", "Three", "One bond forms and one breaks. Nothing is left for a third arrow.")],
      {2: "two", 1: "one", 3: "three"}[1 + 1], "One bond forms and one breaks, so there are two arrows, drawn in the same step.",
      src("one bond made plus one bond broken"), visual=both, concept=c)

    n = "o1-lewis-acid"
    can = {k: any(octet_short(a) for a in u.mol(S(k)).GetAtoms()) for k in ("bf3", "ammonia", "water")}
    q(n, "o1q-lew-pick", "Pick the molecule that can accept a pair of electrons.",
      [("bf3", "BF₃", "Boron has only six electrons around it, so there is room for a pair."),
       ("ammonia", "Ammonia", "Nitrogen has a full octet and a pair to give. It donates."),
       ("water", "Water", "Oxygen has a full octet and two pairs to give. It donates.")],
      next(iter([k for k, v in can.items() if v])) if sum(can.values()) == 1 else None,
      "A Lewis acid accepts a pair. Look for an atom short of an octet, such as boron or aluminium with three bonds.",
      src(f"atoms short of an octet counted in RDKit {can}"), tiles={k: k for k in can}, concept=c)
    al = next(a for a in u.mol(S("alcl3")).GetAtoms() if a.GetSymbol() == "Al")
    q(n, "o1q-lew-count", "Count the electrons around aluminium in AlCl₃.",
      [("six", "Six", "Three bonds hold two electrons each, and aluminium has no lone pair."),
       ("eight", "Eight", "That would need a fourth pair. Aluminium has three bonds and no lone pair."),
       ("three", "Three", "That counts one electron per bond. Both electrons in a bond count toward the octet.")],
      {6: "six", 8: "eight", 3: "three"}.get(electrons_around(al)), "Three bonds give six electrons. Two more would fill the octet, so aluminium accepts a pair.",
      src("2 x bonds + 2 x lone pairs in RDKit"), visual=structure("alcl3", pairs=True), concept=c)
    q(n, "o1q-lew-why", "BF₃ has no H to give away. Pick why it is still an acid.",
      [("accept", "Its boron accepts a pair", "Accepting a pair is what makes a Lewis acid. No H is needed."),
       ("fluoride", "It gives away F⁻", "That would be giving electrons away, which is the opposite job."),
       ("lone", "It has lone pairs to share", "Fluorine has them, but sharing a pair is what a base does.")],
      "accept" if can["bf3"] and not any(a.GetTotalNumHs() for a in u.mol(S("bf3")).GetAtoms()) else None,
      "An acid in the Lewis sense takes a pair. H⁺ fits that too, so every proton acid is one case of a wider idea.",
      src("no H in BF3, boron short of an octet"), visual=structure("bf3", pairs=True), concept=c)
    giver = {"n": lambda: u.lone_pairs(u.mol(S("ammonia")).GetAtomWithIdx(0)) > 0 and can["bf3"] and not can["ammonia"]}
    q(n, "o1q-lew-arrow", "Ammonia meets BF₃. Pick the arrow that makes the new bond.",
      [("n", "From N's lone pair to B", "Nitrogen has the pair and boron has the room."),
       ("b", "From B to N", "Boron has no pair to give. An arrow starts at electrons."),
       ("f", "From an F lone pair to N", "Nitrogen already has a full octet, so it cannot take another pair.")],
      "n" if giver["n"]() else None, "The arrow runs from the lone pair to the atom that is short of electrons.",
      src("lone pair on N, empty place on B, both from RDKit"), visual=pair(named("ammonia", pairs=True), named("bf3", pairs=True)), concept=c)
    adduct = u.react("[NX3:1].[BX3:2]>>[N+:1][B-:2]", S("ammonia"), S("bf3"))[0][0]
    qb = next(a.GetFormalCharge() for a in u.mol(adduct).GetAtoms() if a.GetSymbol() == "B")
    q(n, "o1q-lew-charge", "Ammonia's N has bonded to the B of BF₃. Pick the charge on B now.",
      [("minus", "−1", "Boron owns four electrons now, one from each bond, and it started with three."),
       ("zero", "0", "Boron was neutral with three bonds. A fourth bond changes the count."),
       ("plus", "+1", "Boron gained a share of electrons, so it cannot turn positive. N is the one with the plus.")],
      {-1: "minus", 0: "zero", 1: "plus"}.get(qb), "The atom that gave the pair ends with a plus and the atom that took it ends with a minus.",
      src(f"formal charge on B in the product is {qb}"), visual=pair(named("ammonia", pairs=True), named("bf3", pairs=True)), concept=c, level=2)

    n = "o1-pka-ladder"
    versus(n, "o1q-lad-smaller", "Pick the acid that gives up H⁺ more easily.", ("acetic_acid", "A smaller pKa means a stronger acid."),
           ("ethanol", "Its pKa is larger, and a larger pKa means a weaker acid."), ("They are the same", "Their pKa values are eleven units apart."),
           lambda k: -{"acetic_acid": PKA["carboxylic_acid"], "ethanol": PKA["alcohol"]}[k], "The smaller the pKa, the stronger the acid.",
           src(T_PKA), brief="pKa: acetic acid 5, ethanol 16.", concept=c)
    order(n, "o1q-lad-weak", "Rank these acids, strongest first.", "pKa: 10, 15.7, 25 and 35, in no order.",
          [("phenol", "Phenol", "Its O-H has a pKa of 10, the smallest here."), ("water", "Water", "Its pKa is 15.7."),
           ("butyne", "But-1-yne", "Its alkyne C-H has a pKa of 25."), ("methylamine", "Methylamine", "Its N-H has a pKa of 35, the largest here.")],
          lambda k: -{"phenol": PKA["phenol"], "water": PKA["water"], "butyne": PKA["terminal_alkyne_ch"], "methylamine": PKA["amine_nh"]}[k],
          ("Strongest acid", "Weakest acid"), "acidity", c, "The smaller the pKa, the stronger the acid. These four are landmarks worth knowing.",
          "Give each molecule its pKa, then read from small to large.", src(T_PKA))

    n = "o1-acid-ario"
    more = {k: u.resonance_count(S(k)) for k in ("acetate", "ethoxide")}
    q(n, "o1q-aa-why", "Acetic acid is a stronger acid than ethanol. Pick why.",
      [("base", "Its base shares the charge over two O", "Acetate is steadier than ethoxide, so H⁺ leaves more easily."),
       ("h", "It has more H atoms to give", "They have different numbers of H, but only the O-H one leaves in each."),
       ("en", "Its O is a stronger puller than ethanol's", "Both H are on oxygen, so the atom is the same. Compare the bases they leave.")],
      "base" if more["acetate"] > more["ethoxide"] and PKA["carboxylic_acid"] < PKA["alcohol"] else None,
      "Draw the base each acid leaves. The steadier base belongs to the stronger acid.",
      src(f"contributors {more}", T_PKA), visual=pair(named("acetate", pairs=True), named("ethoxide", pairs=True)), concept=c)
    size = {"ethanethiol": SIZE["S"], "ethanol": SIZE["O"]}
    versus(n, "o1q-aa-thiol", "Pick the stronger acid. Picture the base each one leaves.", ("ethanethiol", "Its base holds the minus on sulfur, a larger atom, so that base is steadier."),
           ("ethanol", "Its base holds the minus on oxygen. In this column the larger atom does better."),
           ("They are the same", "Their bases put the charge on atoms of different size."), lambda k: size[k],
           "The two bases differ in one thing, the atom. Oxygen and sulfur share a column, so size decides.", src("S and O in one column, ranked by radius", T_EL), concept=c)
    versus(n, "o1q-aa-alkyne", "Pick the stronger acid. Picture the base each one leaves.", ("butyne", "Its base holds the pair in an sp orbital, close to the nucleus."),
           ("butane", "Its base holds the pair in an sp3 orbital, farther out."), ("They are the same", "Both lose H from carbon, but from different orbitals."),
           lambda k: -{"butyne": PKA["terminal_alkyne_ch"], "butane": PKA["alkane_ch"]}[k],
           "Carbon holds the charge both times, so look at the orbital. An sp pair is steadier than an sp3 pair.", src(T_PKA), concept=c)

    n = "o1-acidic-site"

    def acidic(id, key, brief, spots, expl, level=1):
        smi = S(key)
        rows, pk = [], {}
        for o, sma, name, why in spots:
            i = u.site(smi, sma)
            rows.append((o, i, name, why))
            pk[o] = site_pka(smi, i)
        vals = [v for v in pk.values() if v is not None]
        best = [o for o, v in pk.items() if v == min(vals)]
        tap(n, id, "Tap the atom that holds the most acidic H.", key, rows, best[0] if len(best) == 1 else None, expl, src(T_PKA, f"sites {pk}"), brief=brief, level=level, concept=c)

    acidic("o1q-site-glycolic", "glycolic", "pKa: acid O-H 5, alcohol O-H 16.",
           [("acid", "[OX2H1][CX3]=O", "The O-H beside C=O", "Its base shares the charge with the C=O oxygen."),
            ("alcohol", "[OX2H1][CX4]", "The O-H on the CH2", "It is an O-H too, but its base keeps the charge on one oxygen."),
            ("ch2", "[CX4]", "The CH2 carbon", "A charge on carbon is far less steady than one on oxygen."),
            ("co", "[OX1]=C", "The C=O oxygen", "This oxygen holds no H, so it has none to give.")],
           "Two O-H groups, one answer. Draw the base each one leaves, and only one of them can share its charge.")
    acidic("o1q-site-aminoethanol", "aminoethanol", "pKa: alcohol O-H 16, amine N-H 35.",
           [("o", "[OX2H1]", "The O", "Oxygen holds the leftover minus better than nitrogen."), ("n", "[NX3]", "The N", "Nitrogen pulls less than oxygen, so its N-H is a weaker acid."),
            ("c1", "[CX4][OX2]", "The carbon beside O", "A minus on carbon is less steady than one on oxygen or nitrogen."), ("c2", "[CX4][NX3]", "The carbon beside N", "A minus on carbon is less steady than one on oxygen or nitrogen.")],
           "Compare the atoms that would hold the charge. Oxygen beats nitrogen, and both beat carbon.")
    acidic("o1q-site-butynol", "butynol", "pKa: alcohol O-H 16, alkyne C-H 25.",
           [("o", "[OX2H1]", "The O", "Its H has the smaller pKa."), ("yne", "[CX2;H1]#C", "The end alkyne carbon", "This C-H is acidic for a C-H, but the O-H still goes first."),
            ("ch2", "[CX4][OX2]", "The carbon beside O", "This is an ordinary sp3 C-H, the least acidic kind here."), ("mid", "[CX2;H0]", "The inner alkyne carbon", "This carbon holds no H.")],
           "An alkyne C-H is unusually acidic for carbon. An alcohol O-H is still nine units stronger.")
    acidic("o1q-site-hmp", "hmphenol", "pKa: phenol O-H 10, alcohol O-H 16.",
           [("ph", "[OX2H1]c", "The O on the ring", "Its base spreads the charge into the ring."), ("alc", "[OX2H1][CX4]", "The O on the CH2", "The CH2 cuts it off from the ring, so its charge stays put."),
            ("ch2", "[CX4]", "The CH2 carbon", "A minus here is on carbon, and both oxygens do better.")],
           "Both are O-H groups. Only the one bonded straight to the ring can share its charge with it.", level=2)
    acidic("o1q-site-pentynamine", "pentynamine", "pKa: alkyne C-H 25, amine N-H 35.",
           [("yne", "[CX2;H1]#C", "The end alkyne carbon", "Its sp orbital holds the pair so close that it beats nitrogen."), ("n", "[NX3]", "The N", "Nitrogen usually beats carbon, but an sp carbon is the exception."),
            ("ch2", "[CX4][NX3]", "The carbon beside N", "This is an ordinary sp3 C-H, the least acidic kind here."), ("mid", "[CX2;H0]", "The inner alkyne carbon", "This carbon holds no H.")],
           "Do not stop at the first N-H. The pKa values put the alkyne C-H ten units ahead.", level=2)

    n = "o1-choose-base"
    base = {"amide": ("amide_ion", PKA["amine_nh"]), "hydroxide": ("hydroxide", PKA["water"]), "acetate": ("acetate", PKA["carboxylic_acid"]), "bicarb": ("bicarbonate", PKA["carbonic_acid"])}
    full = [k for k in ("amide", "hydroxide", "acetate") if base[k][1] - PKA["alcohol"] > 5]
    q(n, "o1q-base-ethanol", "Pick the base that turns almost all the ethanol into ethoxide.",
      [("amide", "Amide ion", "Its acid, ammonia, has pKa 35. That is far weaker than ethanol, so the H⁺ stays on N."),
       ("hydroxide", "Hydroxide", "Its acid, water, has pKa 15.7, almost the same as ethanol. You get a mixture."),
       ("acetate", "Acetate", "Its acid has pKa 5, far stronger than ethanol. Almost nothing happens.")],
      full[0] if len(full) == 1 else None, "Pick a base whose own acid has a much larger pKa than the acid you start with.",
      src(T_PKA, "gap over 5 units counts as almost all"), tiles={k: base[k][0] for k in ("amide", "hydroxide", "acetate")}, brief="pKa: ethanol 16, ammonia 35, water 15.7, acetic acid 5.", concept=c)
    sel = [k for k in ("bicarb", "hydroxide", "amide") if base[k][1] > PKA["carboxylic_acid"] and base[k][1] < PKA["phenol"]]
    q(n, "o1q-base-selective", "Pick the base that takes H⁺ from acetic acid but mostly leaves phenol alone.",
      [("bicarb", "Bicarbonate", "Its acid has pKa 6.4, which sits between acetic acid and phenol."),
       ("hydroxide", "Hydroxide", "Its acid has pKa 15.7, above both, so it takes H⁺ from both."),
       ("amide", "Amide ion", "Its acid has pKa 35, above both, so it takes H⁺ from both.")],
      sel[0] if len(sel) == 1 else None, "The base's own acid has to fall between the two pKa values. Then one acid gives up H⁺ and the other keeps it.",
      src(T_PKA), tiles={"bicarb": "bicarbonate", "hydroxide": "hydroxide", "amide": "amide_ion"}, brief="pKa: acetic acid 5, carbonic acid 6.4, phenol 10, water 15.7, ammonia 35.", level=2, concept=c)
    q(n, "o1q-base-alkyne-oh", "Hydroxide meets but-1-yne. Pick what you find in the flask.",
      [("start", "Almost all starting material", "Water is the stronger acid of the two, so the H⁺ stays on the alkyne."),
       ("ion", "Almost all the alkyne ion", "That needs a base whose acid is weaker than the alkyne, pKa above 25."),
       ("even", "An even mix", "An even mix needs equal pKa values. These are nine units apart.")],
      "start" if PKA["water"] < PKA["terminal_alkyne_ch"] - 5 else None, "The side with the weaker acid wins, and here that is the alkyne side. Hydroxide is too weak for this job.",
      src(T_PKA), visual=pair(named("hydroxide", pairs=True), named("butyne")), brief="pKa: alkyne C-H 25, water 15.7.", concept=c)


# --------------------------------------------------------------------------- Unit G: substitution and elimination
def path_of(key: str, reagent: str) -> str:
    return u.mechanism(S(key), reagent)


def degree(key: str) -> int:
    return u.carbon_degree(S(key), u.lg_carbon(S(key)))


def protic(key: str) -> bool:
    return u.mol(S(key)).HasSubstructMatch(Chem.MolFromSmarts("[O,N;!H0]"))


def unit_g() -> None:
    c, k = "nucleophiles_and_leaving_groups", "substitution_and_elimination"

    n = "o1-leaving-group"
    lg = lambda key: SIZE[next(a.GetSymbol() for a in u.mol(S(key)).GetAtoms() if a.GetSymbol() in ("F", "Cl", "Br", "I"))]
    order(n, "o1q-lg-halides", "Rank these by how well the halide leaves, best first.", "All four halogens are in one column.",
          [("iodopropane", "1-Iodopropane", "Iodide is the largest and the weakest base, so it leaves best."), ("bromopropane", "1-Bromopropane", "Bromide is a weak base and leaves well."),
           ("chloropropane", "1-Chloropropane", "Chloride leaves, but more slowly than bromide."), ("fluoropropane", "1-Fluoropropane", "Fluoride is small and holds on. It is a very poor leaving group.")],
          lg, ("Leaves best", "Leaves worst"), "sn2_rate", c, "A good leaving group is steady on its own once it takes the bond's electrons. Down the column, the larger ion is steadier.",
          "Compare the four ions that would leave.", src(R_LG, T_EL), pairs=False)
    leaves = {"cl": PKA["hcl"], "oh": PKA["water"], "nh2": PKA["amine_nh"]}
    q(n, "o1q-lg-pick", "Pick the molecule with the best leaving group.",
      [("cl", "1-Chlorobutane", "Chloride is a very weak base. Its acid, HCl, is strong."), ("oh", "Butan-1-ol", "It would have to leave as hydroxide, a strong base."),
       ("nh2", "Butan-1-amine", "It would have to leave as the amide ion, an even stronger base.")],
      min(leaves, key=leaves.get), "Weak bases make good leaving groups. Look up the acid of what leaves. The stronger that acid, the better the group leaves.",
      src(R_LG, T_PKA, "HCl from scripts/u0_pools.py PKA"), tiles={"cl": "chlorobutane", "oh": "butanol", "nh2": "butanamine"}, brief="pKa of the acid of what leaves: HCl −7, water 15.7, ammonia 35.", concept=c)
    q(n, "o1q-lg-why-oh", "An alcohol's O-H group is a poor leaving group. Pick why.",
      [("base", "It would leave as a strong base", "Hydroxide is a strong base, so it is not steady enough on its own to leave."),
       ("bond", "The C-O bond has no polarity", "Oxygen pulls hard on that bond, so it is polar. What matters is what leaves."),
       ("size", "Oxygen is too large to leave", "Oxygen is small. Large ions such as iodide leave better.")],
      "base" if PKA["water"] > 0 and SIZE["O"] < SIZE["I"] and EN["O"] > EN["C"] else None, "Picture what leaves on its own, with the bond's electrons. If it is a strong base, it stays put.",
      src(R_LG, T_PKA, T_EL), visual=structure("butanol", pairs=True), concept=c)
    q(n, "o1q-lg-acid", "Acid puts an H⁺ on this alcohol's O. Pick what can leave now.",
      [("water", "Water", "Water is a weak base and steady on its own, so it leaves well."), ("oh", "Hydroxide", "That was the poor leaving group before the acid was added."),
       ("oxide", "Oxide, O²⁻", "This carries even more charge than hydroxide. It never leaves.")],
      u.key_where({"water": S("water"), "oh": S("hydroxide"), "oxide": S("oxide")}, next(p for p in u.react("[CX4:1][O+:2]>>[C+:1].[O+0:2]", S("butoxonium"))[0] if "C" not in p)),
      "One H⁺ turns a strong base into a neutral molecule. This is why alcohols react in acid.", src("C-O bond broken in RDKit with both electrons on O", R_LG),
      visual=structure("butoxonium", pairs=True), concept=c)

    n = "o1-nuc-strength"
    versus(n, "o1q-nuc-charge", "Pick the stronger nucleophile.", ("hydroxide", "Its full charge makes its lone pair quicker to reach out."), ("water", "It has lone pairs, but no charge to push them."),
           ("They are the same", "Both use oxygen, but only one of them is charged."), lambda key: -sum(a.GetFormalCharge() for a in u.mol(S(key)).GetAtoms()),
           "The same atom with a minus beats the same atom without one.", src(R_NUC), concept=c)
    acid = {"ethoxide": PKA["alcohol"], "acetate": PKA["carboxylic_acid"]}
    versus(n, "o1q-nuc-same-atom", "Pick the stronger nucleophile.", ("ethoxide", "Its minus stays on one oxygen, ready to attack."), ("acetate", "Its minus is shared by two oxygens, so each is less eager."),
           ("They are the same", "Both attack through oxygen, but the charge is spread out in only one."), lambda key: acid[key],
           "When the attacking atom is the same, the stronger base is the stronger nucleophile.", src(R_NUC, T_PKA), concept=c)
    order(n, "o1q-nuc-protic", "Rank these nucleophiles in methanol, strongest first.", "Methanol forms hydrogen bonds to small ions.",
          [("iodide", "Iodide", "It is large, so methanol holds it loosely and it is free to attack."), ("bromide", "Bromide", "It is held a little more tightly than iodide."),
           ("chloride", "Chloride", "It is smaller, so methanol holds it tightly."), ("fluoride", "Fluoride", "It is the smallest and the most tightly held.")],
          lambda key: SIZE[u.charged_atom(S(key)).GetSymbol()], ("Strongest", "Weakest"), "nucleophilicity", c,
          "Methanol surrounds a small ion with hydrogen bonds, and the ion has to shake them off to attack. This is the reverse of base strength.",
          "Ask which ion the solvent holds most loosely.", src(R_NUC, T_EL))
    crowd = {key: u.mol(S(key)).GetAtomWithIdx(u.charged_atom(S(key)).GetNeighbors()[0].GetIdx()).GetDegree() for key in ("ethoxide", "tbuo")}
    versus(n, "o1q-nuc-bulk", "Pick the stronger nucleophile.", ("ethoxide", "It is slim enough to reach a carbon."), ("tbuo", "Three methyl groups next to the O get in the way of reaching carbon."),
           ("They are the same", "Both have a minus on one oxygen, but one is far more crowded."), lambda key: -crowd[key],
           "Bases only need to touch an H at the edge of a molecule. Nucleophiles have to reach a carbon, so crowding matters to them.", src(R_NUC, f"groups on the carbon next to O {crowd}"), concept=c)

    n = "o1-solvent"
    aprotic = [x for x in ("dmso", "methanol", "water") if not protic(x)]
    q(n, "o1q-solv-aprotic", "Pick the solvent with no O-H or N-H to donate.",
      [("dmso", "DMSO", "It is polar, but every H in it is on carbon. It is polar aprotic."), ("methanol", "Methanol", "It has an O-H, so it is protic."), ("water", "Water", "It has two O-H bonds, so it is protic.")],
      aprotic[0] if len(aprotic) == 1 else None, "Protic means the solvent has an H on O or N that can hydrogen bond. Polar aprotic solvents have none.",
      src("O-H and N-H bonds searched in RDKit"), tiles={x: x for x in ("dmso", "methanol", "water")}, concept=c)
    q(n, "o1q-solv-slow", "Methanol slows an SN2 by a small ion such as chloride. Pick how.",
      [("cage", "It surrounds the ion with hydrogen bonds", "The ion has to break free of them before it can attack."), ("react", "It uses up the ion in a reaction", "Methanol only holds the ion. It does not bond to it for good."),
       ("block", "It sticks to the carbon and blocks it", "Methanol gathers around the charged ion, not around the C-X carbon.")],
      "cage" if protic("methanol") else None, "A protic solvent calms the nucleophile. An aprotic one leaves it bare and quick.", src(R_SOLV), visual=pair(named("chloride", pairs=True), named("methanol", pairs=True)), concept=c)
    q(n, "o1q-solv-sn2", "1-Bromobutane reacts with cyanide by SN2. Pick the solvent that helps most.",
      [("dmso", "DMSO", "It is polar enough to dissolve the salt and leaves cyanide bare."), ("methanol", "Methanol", "Its O-H holds onto cyanide and slows it."), ("hexane", "Hexane", "It is not polar, so the cyanide salt does not dissolve in it.")],
      "dmso" if not protic("dmso") and protic("methanol") and not any(a.GetSymbol() != "C" for a in u.mol(S("hexane")).GetAtoms()) else None,
      "SN2 with a charged nucleophile wants a polar aprotic solvent.", src(R_SOLV), tiles={x: x for x in ("dmso", "methanol", "hexane")}, concept=c)
    q(n, "o1q-solv-sn1", "tert-Butyl bromide reacts by SN1. Pick the solvent that helps most.",
      [("water", "Water", "It steadies both ions as they part, the cation and the bromide."), ("acetone", "Acetone", "It is polar, but it has no O-H to steady the bromide that leaves."), ("hexane", "Hexane", "It is not polar, so it cannot steady ions at all.")],
      "water" if protic("water") and not protic("acetone") and not protic("hexane") else None, "SN1 makes ions in its slow step, so it wants a polar protic solvent to steady them.",
      src(R_SOLV), visual=structure("tbubr"), tiles={x: x for x in ("water", "acetone", "hexane")}, concept=c)

    n = "o1-nuc-vs-base"
    prim = {"bulky_base": path_of("bromobutane1", "bulky_base"), "good_nuc": path_of("bromobutane1", "good_nuc")}
    q(n, "o1q-nvb-base", "Pick the reagent that takes H far more often than it attacks carbon.",
      [("tbuo", "tert-Butoxide", "It is a strong base and too crowded to reach most carbons."), ("cyanide", "Cyanide", "It is slim and quick to attack carbon, and only a modest base."), ("iodide", "Iodide", "It attacks carbon well and is a very weak base.")],
      "tbuo" if prim["bulky_base"] == "E2" and prim["good_nuc"] == "SN2" else None, "Strong and bulky means base. Even with an open primary halide, tert-butoxide mostly takes H.",
      src(T_SN), tiles={x: x for x in ("tbuo", "cyanide", "iodide")}, concept=c)
    sec = {"strong_base": path_of("bromopropane2", "strong_base"), "good_nuc": path_of("bromopropane2", "good_nuc"), "bulky_base": path_of("bromopropane2", "bulky_base")}
    q(n, "o1q-nvb-nuc", "Pick the reagent that attacks carbon but is a very weak base.",
      [("iodide", "Iodide", "Its large, loose electron cloud attacks well. Its acid is strong, so it hardly ever takes H."), ("hydroxide", "Hydroxide", "It attacks carbon, but it is a strong base too."), ("tbuo", "tert-Butoxide", "It is a strong base and a poor nucleophile.")],
      "iodide" if sec["good_nuc"] == "SN2" and sec["strong_base"] == "E2" and sec["bulky_base"] == "E2" else None, "A good nucleophile that is a weak base gives clean substitution.",
      src(T_SN), tiles={x: x for x in ("iodide", "hydroxide", "tbuo")}, concept=c)
    q(n, "o1q-nvb-why", "tert-Butoxide is a strong base but a poor nucleophile. Pick why.",
      [("bulk", "Its three methyl groups block its O", "An H at the edge of a molecule is easy to reach. A carbon behind other groups is not."), ("pair", "Its O has no lone pair to give", "It has three. It uses one of them every time it takes an H."),
       ("weak", "Its charge is shared by resonance", "It has no pi bond, so its charge stays on one oxygen.")],
      "bulk" if crowd["tbuo"] == 4 and u.lone_pairs(u.charged_atom(S("tbuo"))) == 3 and u.resonance_count(S("tbuo")) == 1 else None,
      "Taking H and attacking carbon both use a lone pair. The difference here is how much room each one needs.", src("groups, lone pairs and contributors counted in RDKit", R_NUC), visual=structure("tbuo", pairs=True), concept=c)
    q(n, "o1q-nvb-both", "Hydroxide meets an alkyl halide. Pick what it can do.",
      [("both", "Attack carbon or take an H", "It is a strong base and a strong nucleophile, so the halide decides which job it does."), ("attack", "Only attack carbon", "It attacks bromomethane, but with tert-butyl bromide it takes an H."),
       ("take", "Only take an H", "It takes H from tert-butyl bromide, but with bromomethane it attacks carbon.")],
      "both" if {path_of("bromomethane", "strong_base"), path_of("tbubr", "strong_base")} == {"SN2", "E2"} else None, "Small strong bases can do both jobs. Look at the carbon to see which one wins.",
      src(T_SN), visual=structure("hydroxide", pairs=True), concept=c)

    n = "o1-sn2"
    cn = u.only(u.react(u.SN2_SMARTS["C-"], S("bromobutane1"), S("cyanide")), "sn2 cyanide")
    q(n, "o1q-sn2-product", "1-Bromobutane reacts with cyanide in DMSO. Pick the product.",
      [("five", "Pentanenitrile", "Cyanide's carbon joins the chain, so there are five carbons now."), ("four", "Butanenitrile", "Count the carbons. Four came from the halide and one from cyanide."), ("ene", "But-1-ene", "Cyanide is a weak base, so it attacks carbon and leaves the H alone.")],
      next((o for o, x in (("five", "pentanenitrile"), ("four", "butanenitrile"), ("ene", "but1ene")) if S(x) in cn), None), "Cyanide takes bromide's place, and the chain grows by one carbon.",
      src("SN2 run as a reaction in RDKit", T_SN), visual=structure("bromobutane1"), tiles={"five": "pentanenitrile", "four": "butanenitrile", "ene": "but1ene"}, concept=k)
    q(n, "o1q-sn2-steps", "Pick how many steps an SN2 takes.",
      [("one", "One", "The new bond forms while the old one breaks."), ("two", "Two", "Two steps would mean the halide leaves first and makes a cation. That is SN1."), ("three", "Three", "There is only one step, with two arrows drawn in it.")],
      "one" if path_of("bromomethane", "strong_base") == "SN2" else None, "Everything happens at once in SN2, so no cation ever forms.", src("definition of SN2, one concerted step"), visual=pair(named("hydroxide", pairs=True), named("bromomethane", pairs=True)), concept=k)
    q(n, "o1q-sn2-side", "Pick where the nucleophile meets the carbon in SN2.",
      [("back", "Opposite the leaving group", "The electrons go into the empty side behind the C-Br bond."), ("front", "On the same side as the leaving group", "The bromine and its electrons are in the way there."), ("any", "On either side", "That happens in SN1, once the leaving group has gone.")],
      "back" if u.canon(sn2_flip(S("r_bromobutane2"), "CN")) == S("s_mbn") else None, "Attack from behind pushes the leaving group out of the front.", src("the known product, catalogue row 0.1, is the inverted one"), visual=structure("bromoethane", pairs=True), concept=k)
    q(n, "o1q-sn2-rate", "You double the amount of cyanide in an SN2. Pick what happens to the rate.",
      [("double", "It doubles", "The halide and cyanide meet in the only step, so both amounts count."), ("same", "It stays the same", "That is SN1, where the nucleophile waits for the cation."), ("four", "It goes up four times", "One cyanide takes part in the step, so doubling it only doubles the rate.")],
      "double", "The 2 in SN2 means two molecules meet in the slow step.", src("rate = k[halide][nucleophile], the definition of SN2"), visual=pair(named("bromobutane1"), named("cyanide", pairs=True)), concept=k)

    n = "o1-sn2-crowding"
    order(n, "o1q-crowd-ladder", "Rank these by how fast SN2 happens, fastest first.", "Count the carbons on the carbon that holds Br.",
          [("bromomethane", "Bromomethane", "No carbons crowd the back of this carbon."), ("bromoethane", "Bromoethane", "One carbon is in the way."), ("bromopropane2", "2-Bromopropane", "Two carbons are in the way."),
           ("tbubr", "tert-Butyl bromide", "Three carbons block the back completely.")], lambda key: -degree(key), ("Fastest", "Slowest"), "sn2_rate", k,
          "The nucleophile has to reach the back of the carbon. Each carbon attached there slows it down.", "Look only at the carbon that holds Br and count its carbon neighbours.", src(R_CROWD, "carbon neighbours counted in RDKit"), pairs=False)
    tri = {x: degree(x) for x in ("bromopentane1", "bromopentane2", "tamylbr")}
    q(n, "o1q-crowd-pick", "All three have five carbons and one Br. Pick the one that reacts fastest by SN2.",
      [("bromopentane1", "1-Bromopentane", "Its Br is on a carbon with only one carbon neighbour."), ("bromopentane2", "2-Bromopentane", "Its C-Br carbon has two carbon neighbours."), ("tamylbr", "2-Bromo-2-methylbutane", "Its C-Br carbon has three carbon neighbours, so SN2 does not happen.")],
      min(tri, key=tri.get), "Chain length hardly matters. What sits on the carbon with Br does.", src(R_CROWD, f"carbon neighbours {tri}"), tiles={x: x for x in tri}, concept=k)

    def branch(key: str) -> int:
        m = u.mol(S(key))
        a = m.GetAtomWithIdx(u.lg_carbon(S(key)))
        return degree(key) * 10 + max(sum(1 for y in x.GetNeighbors() if y.GetSymbol() == "C") - 1 for x in a.GetNeighbors() if x.GetSymbol() == "C")

    versus(n, "o1q-crowd-neopentyl", "Both of these are primary. Pick the one that reacts faster by SN2.", ("bromobutane1", "Nothing bulky sits next to the C-Br carbon."),
           ("neopentyl", "The next carbon carries three methyl groups, and they hang over the back of the C-Br bond."), ("They react at the same rate", "Both C-Br carbons are primary, but one has a very crowded neighbour."),
           lambda key: -branch(key), "Primary is usually quick, but a crowded neighbour can block the way in too.", src(R_CROWD, "branches one carbon out counted in RDKit"), level=2, concept=k)

    n = "o1-sn2-inversion"
    flip = sn2_flip(S("r_bromobutane2"), "CN")
    q(n, "o1q-inv-butane", "This halide reacts with cyanide in DMSO. Pick the product.",
      [("flip", "The flipped nitrile", "Cyanide came in from behind, so the carbon turned inside out."), ("keep", "The nitrile with its shape kept", "That would need cyanide to come in where Br leaves. SN2 comes from behind."), ("ene", "But-2-ene", "Cyanide is a weak base. It attacks carbon here.")],
      u.key_where({"flip": S("s_mbn"), "keep": S("r_mbn"), "ene": S("but2ene")}, u.canon(flip)), "Backside attack flips the carbon, like an umbrella in the wind.",
      src("centre inverted in RDKit, matches catalogue row 0.1", T_SN), visual=structure("r_bromobutane2", "the halide"), tiles={"flip": named("s_mbn", "flipped"), "keep": named("r_mbn", "kept"), "ene": named("but2ene")}, concept=k)
    ring = sn2_flip(S("cis_brmech"), "CN")
    q(n, "o1q-inv-ring", "The Br and the CH₃ start cis. Cyanide reacts by SN2. Pick the product.",
      [("trans", "CN and CH₃ trans", "Only the C-Br carbon flipped, so the two groups are now on opposite faces."), ("cis", "CN and CH₃ still cis", "The attacked carbon has to flip. The groups cannot stay on one face."), ("ene", "4-Methylcyclohexene", "Cyanide is a weak base. It attacks carbon here.")],
      "trans" if same_up_to_mirror(ring, S("trans_cnmech")) else "cis" if same_up_to_mirror(ring, S("cis_cnmech")) else None, "On a ring, a flip at one carbon turns cis into trans.", src("centre inverted in RDKit", T_SN),
      visual=structure("cis_brmech", "the halide"), tiles={"trans": named("trans_cnmech"), "cis": named("cis_cnmech"), "ene": named("mechexene4")}, concept=k)
    keep = sn2_flip(S("r_bmop"), "CN")
    u.add_species("bmop_product", keep, "after", "SN2 with inversion in RDKit")
    labels = (list(u.cip_atoms(S("r_bmop")).values()), list(u.cip_atoms(keep).values()))
    q(n, "o1q-inv-label", "This SN2 flipped the carbon, yet both drawings are R. Pick why.",
      [("rank", "The priority order of the groups changed", "Br ranked first. CN ranks below the CH₂OCH₃ group, so the label is read in a new order."), ("kept", "The carbon kept its shape", "SN2 always flips the carbon it attacks. The label is a separate thing."), ("mix", "The product is a mixture", "SN2 gives one configuration here, since every attack comes from behind.")],
      "rank" if labels == (["R"], ["R"]) else None, "R and S come from ranking the groups. Change a group and the ranking can change, so follow the wedge and not the letter.",
      src(f"CIP labels before and after inversion {labels}"), visual=pair(named("r_bmop", "before"), named("bmop_product", "after")), level=2, concept=k)

    n = "o1-sn1"
    q(n, "o1q-sn1-first", "tert-Butyl bromide sits in water. Pick what forms in the first step.",
      [("cation", "The tert-butyl cation", "Br leaves with both electrons of the bond, so carbon is left with a plus."), ("oxonium", "tert-Butanol with an extra H⁺", "Water attacks in the second step, once there is a cation to attack."), ("alkene", "2-Methylpropene", "Losing an H comes later, if it happens. The C-Br bond breaks first.")],
      u.key_where({"cation": S("tbu_cation"), "oxonium": S("tbu_oxonium"), "alkene": S("isobutylene")}, u.heterolysis(S("tbubr"))), "SN1 starts with the leaving group going by itself. That is the slow step.",
      src("C-Br bond broken in RDKit with both electrons on Br", T_SN), visual=structure("tbubr"), tiles={"cation": "tbu_cation", "oxonium": "tbu_oxonium", "alkene": "isobutylene"}, concept=k)
    q(n, "o1q-sn1-last", "Water has joined the cation. Pick what happens last.",
      [("lose", "Another water takes an H⁺ off the O", "That leaves the neutral alcohol."), ("oh", "Hydroxide leaves", "That would undo the reaction. The O needs to lose an H, not leave."), ("gain", "The O picks up one more H⁺", "It already has a plus charge, so it gives H⁺ away.")],
      "lose" if u.conj_base(S("tbu_oxonium"), "[OX3+]") == S("tbuoh") else None, "Do not stop at the charged oxygen. One quick proton transfer finishes the job.", src("H+ removed from O in RDKit gives tert-butanol"), visual=structure("tbu_oxonium", pairs=True), concept=k)
    q(n, "o1q-sn1-rate", "You double the nucleophile in an SN1. Pick what happens to the rate.",
      [("same", "It stays the same", "The slow step is the halide coming apart alone. The nucleophile waits for it."), ("double", "It doubles", "That is SN2, where the two meet in the only step."), ("half", "It halves", "More nucleophile does not slow the C-X bond from breaking.")],
      "same", "The 1 in SN1 means one molecule takes part in the slow step.", src("rate = k[halide], the definition of SN1"), visual=structure("tbubr"), concept=k)
    cat = {x: u.carbon_degree(u.heterolysis(S(x)), u.charged_atom(u.heterolysis(S(x))).GetIdx()) for x in ("tbubr", "bromopropane2", "bromobutane1")}
    q(n, "o1q-sn1-fastest", "Pick the halide that reacts fastest by SN1.",
      [("tbubr", "tert-Butyl bromide", "It makes a tertiary cation, the steadiest of the three."), ("bromopropane2", "2-Bromopropane", "Its cation is secondary, so it is slower to form."), ("bromobutane1", "1-Bromobutane", "Its cation would be primary. That is too unsteady to form.")],
      max(cat, key=cat.get), "The slow step makes a cation, so the steadiest cation wins. This order is the reverse of SN2.", src(f"cation degrees {cat}"), tiles={x: x for x in cat}, concept=k)

    n = "o1-sn1-stereo"
    q(n, "o1q-s1s-shape", "Pick the shape of the carbon with the plus charge.",
      [("flat", "Flat, with open faces above and below", "It is sp2 with an empty p orbital, so attack can come from either face."), ("tet", "A pyramid, like before Br left", "With only three groups the carbon flattens out."), ("line", "A straight line", "That is sp, with two groups. This carbon has three.")],
      {"sp2": "flat", "sp3": "tet", "sp": "line"}[HYB[u.charged_atom(S("mh_cation")).GetHybridization()]], "Three groups spread out flat. The old wedge is gone once the cation forms.", src("cation carbon is sp2 in RDKit"), visual=structure("mh_cation"), concept=k)
    made = {S("r_mhol"), S("s_mhol")}
    both_c = {Chem.MolToSmiles(x) for x in EnumerateStereoisomers(u.mol(flat(S("r_mhol"))))}
    q(n, "o1q-s1s-count", "This halide reacts with water by SN1. Pick how many alcohols form.",
      [("two", "Two, mirror images of each other", "Water can join either face of the flat cation."), ("one", "One, with the wedge flipped", "That is SN2. It cannot happen at a tertiary carbon."), ("same", "One, with the wedge kept", "The cation is flat, so it does not remember where Br was.")],
      "two" if both_c == made and u.mirror(S("r_mhol")) == S("s_mhol") else None, "A flat cation has two faces, and each face gives one mirror image.", src("both faces counted in RDKit", T_SN, R_SN1), visual=structure("s_bmh", "the halide"), concept=k)
    q(n, "o1q-s1s-mix", "Pick the best description of the two alcohols an SN1 makes.",
      [("near", "Both form, often a little more of the flipped", "The leaving group can linger near its old face and block it for a moment."), ("half", "Always exactly half and half", "It is often close to that, but real mixtures are usually a little uneven."), ("flip", "Only the flipped one", "That is SN2. A flat cation can be attacked from both faces.")],
      "near", "Expect both, and do not promise an even split.", src(R_SN1), visual=pair(named("s_mhol", "one"), named("r_mhol", "the other")), concept=k, level=2)
    t = len(u.stereocentres(S("tbuoh")))
    versus(n, "o1q-s1s-achiral", "Each makes an alcohol with water by SN1. Pick the one that gives two mirror images.", ("s_bmh", "Its carbon has four different groups, so the two faces give different alcohols."),
           ("tamylbr", "Two of its groups are both methyl, so both faces give the same alcohol."), ("Both do", "Check the four groups on each C-Br carbon. One of them has two that match."),
           lambda key: len(u.stereocentres(u.react(u.SN1_WATER, flat(S(key)), S("water"))[0][0] if "Br" not in u.react(u.SN1_WATER, flat(S(key)), S("water"))[0][0] else u.react(u.SN1_WATER, flat(S(key)), S("water"))[0][1])),
           "Two faces matter only when the carbon ends up with four different groups.", src("stereocentres in each SN1 product counted in RDKit"), concept=k)

    n = "o1-e2"
    b1 = S("bromobutane1")
    m = u.mol(b1)
    c1 = u.lg_carbon(b1)
    c2 = next(x.GetIdx() for x in m.GetAtomWithIdx(c1).GetNeighbors() if x.GetSymbol() == "C")
    c3 = next(x.GetIdx() for x in m.GetAtomWithIdx(c2).GetNeighbors() if x.GetIdx() != c1)
    c4 = next(x.GetIdx() for x in m.GetAtomWithIdx(c3).GetNeighbors() if x.GetIdx() != c2)
    lost = {hit[0] for hit in m.GetSubstructMatches(Chem.MolFromSmarts("[CX4;!H0][CX4][Br]"))}
    tap(n, "o1q-e2-which-h", "tert-Butoxide does an E2 here. Tap the carbon that loses an H.", "bromobutane1",
        [("next", c2, "The carbon next door to C-Br", "The C=C forms between this carbon and the one that loses Br."), ("own", c1, "The carbon that holds Br", "This carbon loses Br. The H comes from its neighbour."),
         ("far", c3, "The carbon two away", "It is too far away to make a C=C with the carbon that loses Br."), ("end", c4, "The far end carbon", "It is too far away to make a C=C with the carbon that loses Br.")],
        "next" if lost == {c2} else None, "Br and H leave from neighbouring carbons, and the double bond forms between them.", src("H-C-C-Br pattern matched in RDKit", T_SN), pairs=False, concept=k)
    formed, broken = u.bond_changes("[CX4:1]([H:5])[CX4:2][Br:3].[O-:4]>>[C:1]=[C:2].[Br-:3].[O+0:4][H:5]")
    arrows = 3  # base to H, C-H pair to C=C, C-Br pair to Br: one arrow for each pair that moves
    q(n, "o1q-e2-arrows", "Pick how many arrows an E2 needs.",
      [("three", "Three", "One from the base to H, one from C-H to the new C=C, one from C-Br to Br."), ("two", "Two", "That is SN2. E2 also has to make a C=C."), ("one", "One", "One arrow moves one pair. Three pairs move here.")],
      {3: "three", 2: "two", 1: "one"}[arrows] if len(broken) == 2 else None, "Three pairs of electrons move at once, so there are three arrows in a single step.",
      src("one arrow per pair: the base's pair, the C-H pair and the C-Br pair"), visual=pair(named("ethoxide", pairs=True), named("bromopropane2", pairs=True)), concept=k)
    ringene = alkenes("bromocyclohexane")
    q(n, "o1q-e2-ring", "Bromocyclohexane reacts with sodium ethoxide. Pick the main product.",
      [("ene", "Cyclohexene", "Ethoxide takes an H next door while Br leaves."), ("ether", "Ethoxycyclohexane", "Some of this SN2 product forms too, but a strong base on a secondary carbon mostly takes H."), ("ane", "Cyclohexane", "That would mean swapping Br for H. Nothing here adds an H to carbon.")],
      "ene" if path_of("bromocyclohexane", "strong_base") == "E2" and ringene == [S("cyclohexene")] else None, "A secondary halide with a strong base mostly gives the alkene.", src("alkene made in RDKit", T_SN),
      visual=structure("bromocyclohexane"), tiles={"ene": "cyclohexene", "ether": "ethoxycyclohexane", "ane": "cyclohexane"}, concept=k)

    n = "o1-zaitsev"
    three = {"tri": "mb2ene", "di": "mb1ene", "mono": "mb1ene3"}
    q(n, "o1q-zai-tamyl", "Sodium ethoxide reacts with this halide. Pick the main alkene.",
      [("tri", "2-Methylbut-2-ene", "Its C=C carries three carbon groups, the most it can have here."), ("di", "2-Methylbut-1-ene", "This forms too, but its C=C carries only two carbon groups."), ("mono", "3-Methylbut-1-ene", "Its C=C is not next to the carbon that lost Br, so it cannot form this way.")],
      main_alkene("tamylbr", False, three), "A small base gives the alkene with the most carbon groups on the C=C. That is Zaitsev's rule.", src("alkenes made and their carbon groups counted in RDKit", R_BULKY),
      visual=structure("tamylbr"), tiles=three, concept=k)
    zs = alkenes("bromobutane2")
    q(n, "o1q-zai-count", "Losing HBr from 2-bromobutane can give several alkenes. Pick how many.",
      [("three", "Three", "But-1-ene, (E)-but-2-ene and (Z)-but-2-ene."), ("two", "Two", "Those are the two places for the C=C. One of them comes in an E and a Z form."), ("one", "One", "There are H atoms on two different neighbours, so there is a choice.")],
      {3: "three", 2: "two", 1: "one"}.get(len(zs)), "First find each neighbour with an H. Then check each new C=C for E and Z.", src(f"alkenes counted in RDKit {zs}"), visual=structure("bromobutane2"), concept=k)
    q(n, "o1q-zai-trans", "2-Bromopentane reacts with sodium ethoxide. Pick the main alkene.",
      [("e", "Trans pent-2-ene", "It has two carbon groups on the C=C, and they are on opposite sides."), ("z", "Cis pent-2-ene", "Its two carbon groups are on one side and bump into each other."), ("one", "Pent-1-ene", "Its C=C carries only one carbon group.")],
      "e" if main_alkene("bromopentane2", False, {"in": "e_pentene", "end": "pent1ene"}) == "in" and "E" in u.cip_bonds(S("e_pentene")).values() else None,
      "Pick the more substituted C=C first, then the trans form.", src("carbon groups counted and E checked in RDKit", R_BULKY), visual=structure("bromopentane2"), tiles={"e": "e_pentene", "z": "z_pentene", "one": "pent1ene"}, level=2, concept=k)

    n = "o1-bulky-base"
    ends = {"one": "but1ene", "two": "but2ene"}
    q(n, "o1q-bulk-butane", "2-Bromobutane reacts with potassium tert-butoxide. Pick the main product.",
      [("one", "But-1-ene", "The bulky base takes an H from the open CH₃ end."), ("two", "But-2-ene", "That is the main product with a small base. Here the inner H is harder to reach."), ("ether", "An ether, by SN2", "tert-Butoxide is too crowded to attack this carbon.")],
      main_alkene("bromobutane2", True, ends) if path_of("bromobutane2", "bulky_base") == "E2" else None, "A bulky base takes the H it can reach. That usually gives the less substituted alkene.", src(R_BULKY, T_SN),
      visual=structure("bromobutane2"), tiles={"one": named("but1ene"), "two": named("but2ene"), "ether": {"figure": figure(u.react("[C:1][Br].[O-:2]>>[C:1][O+0:2]", flat(S("bromobutane2")), S("tbuo"))[0][0]), "name": "the ether"}}, concept=k)
    q(n, "o1q-bulk-tamyl", "This halide reacts with potassium tert-butoxide. Pick the main alkene.",
      [("di", "2-Methylbut-1-ene", "The H on a CH₃ is the easiest for a bulky base to reach."), ("tri", "2-Methylbut-2-ene", "That is the main alkene with a small base. Its H sits deeper in the molecule."), ("mono", "3-Methylbut-1-ene", "Its C=C is not next to the carbon that lost Br, so it cannot form this way.")],
      main_alkene("tamylbr", True, three), "The same halide gives a different main alkene when the base is bulky.", src(R_BULKY, "alkenes made in RDKit"), visual=structure("tamylbr"), tiles=three, concept=k)
    q(n, "o1q-bulk-why", "tert-Butoxide gives more of the end alkene. Pick why.",
      [("reach", "Hydrogens on the end carbon are easier to reach", "The bulky base bumps into the chain when it tries for an inner H."), ("stable", "The end alkene is the steadier one", "It is the less steady one. It wins because it forms faster here."), ("weak", "tert-Butoxide is too weak for an inner H", "It is a strong base. Room is the problem, not strength.")],
      "reach" if u.alkene_subst(S("but1ene")) < u.alkene_subst(S("but2ene")) and crowd["tbuo"] == 4 else None, "Zaitsev's rule is for small bases. A bulky base goes for the open H.", src(R_BULKY), visual=pair(named("tbuo", pairs=True), named("bromobutane2")), concept=k)
    q(n, "o1q-bulk-choose", "You want but-1-ene from 2-bromobutane. Pick the base.",
      [("tbuo", "tert-Butoxide", "It is bulky, so it takes an H from the open end."), ("ethoxide", "Ethoxide", "It is small, so it gives mostly but-2-ene."), ("hydroxide", "Hydroxide", "It is small, so it gives mostly but-2-ene.")],
      "tbuo" if main_alkene("bromobutane2", True, ends) == "one" and main_alkene("bromobutane2", False, ends) == "two" else None, "Choose the base by the alkene you want. Bulky gives the end one and small gives the inner one.", src(R_BULKY),
      visual=structure("but1ene", "the alkene you want"), tiles={x: x for x in ("tbuo", "ethoxide", "hydroxide")}, concept=k)

    n = "o1-e2-anti"
    q(n, "o1q-anti-angle", "Look along the C-C bond in an E2. Pick how the H and the Br point.",
      [("anti", "Opposite ways, 180° apart", "The C-H pair can slide straight in behind the C-Br bond."), ("gauche", "To one side, 60° apart", "The two bonds do not line up, so the new pi bond cannot form."), ("side", "At a right angle, 90° apart", "Bonds at a right angle do not overlap, so the new pi bond cannot form.")],
      "anti", "E2 wants H and the leaving group anti. A chain can turn until they are.", src(R_ANTI), visual=structure("bromoethane"), concept=k)
    ax = {x: len(anti_carbons(x, True)) for x in ("cis_tbu", "trans_tbu")}
    q(n, "o1q-anti-axial", "On a chair, pick how Br and the H it leaves with must sit.",
      [("ax", "Both axial", "One points up and one points down, exactly opposite."), ("eq", "Both equatorial", "Equatorial bonds on neighbouring carbons sit about 60° apart."), ("one", "One axial and one equatorial", "Those also sit about 60° apart, so they do not line up.")],
      "ax" if ax["cis_tbu"] > 0 and ax["trans_tbu"] == 0 else None, "Groups on neighbouring chair carbons are anti only when both are axial.", src(R_ANTI, "H-C-C-Br angles measured on RDKit's lowest chairs"), visual=structure("bromocyclohexane"), concept=k)
    versus(n, "o1q-anti-tbu", "The tert-butyl group always sits equatorial. Pick the one that does E2 faster.", ("cis_tbu", "With tert-butyl equatorial, Br has to be axial, and an axial H is right next door."),
           ("trans_tbu", "With tert-butyl equatorial, Br is equatorial too, so no H is anti to it."), ("They are the same", "Work out where Br sits in each chair. It is axial in only one."),
           lambda key: ax[key], "tert-Butyl locks the chair. Cis on carbons 1 and 4 means one axial and one equatorial.", src(R_ANTI, f"neighbours with an anti H in the lowest chair {ax}"), names=("Br and tert-butyl cis", "Br and tert-butyl trans"),
           figs=(named("cis_tbu", "cis"), named("trans_tbu", "trans")), level=2, concept=k)
    tm = S("trans_2me")
    mt = u.mol(tm)
    holds = anti_carbons("trans_2me", False)
    me_c = next(x.GetIdx() for x in mt.GetAtomWithIdx(u.lg_carbon(tm)).GetNeighbors() if x.GetSymbol() == "C" and x.GetDegree() == 3)
    other = next(x.GetIdx() for x in mt.GetAtomWithIdx(u.lg_carbon(tm)).GetNeighbors() if x.GetSymbol() == "C" and x.GetDegree() == 2)
    q(n, "o1q-anti-2me", "Br and CH₃ are trans here. Sodium ethoxide does an E2. Pick the alkene.",
      [("three", "3-Methylcyclohexene", "Only the plain CH₂ next door has an axial H when Br is axial."), ("one", "1-Methylcyclohexene", "This needs the H on the carbon with CH₃. When Br is axial, that H is equatorial."), ("exo", "Methylenecyclohexane", "That would take an H from the CH₃, which is too far from the C-Br carbon.")],
      "three" if holds == {other} else "one" if me_c in holds else None, "Find the axial H first and apply Zaitsev after. Here there is only one H to choose.", src(R_ANTI, "carbons with an anti H found over every RDKit chair"),
      visual=structure("trans_2me", "the halide"), tiles={"three": named("mechexene3"), "one": named("mechexene1"), "exo": named("exoch")}, level=2, concept=k)

    n = "o1-e1"
    q(n, "o1q-e1-first", "E1 and SN1 begin with the same step. Pick it.",
      [("leave", "The leaving group goes, making a cation", "Both paths wait for this slow step."), ("base", "A base takes an H", "In E1 that comes second, once the cation is there."), ("attack", "Water attacks carbon", "That is the second step of SN1. Nothing attacks until the cation forms.")],
      "leave" if path_of("tbubr", "weak") == "SN1 and E1" else None, "One cation, two endings. It picks up a nucleophile, or it loses an H.", src(T_SN), visual=structure("tbubr"), concept=k)
    e1 = {flat(p[0]) for p in u.react(u.E1_SMARTS, u.heterolysis(flat(S("tamylbr"))))}
    top = [a for a in e1 if u.alkene_subst(a) == max(map(u.alkene_subst, e1))]
    q(n, "o1q-e1-alkene", "This halide is warmed in ethanol with no strong base. Pick the main alkene.",
      [("tri", "2-Methylbut-2-ene", "The cation loses the H that gives the most substituted C=C."), ("di", "2-Methylbut-1-ene", "This forms too, but its C=C carries fewer carbon groups."), ("mono", "3-Methylbut-1-ene", "Its C=C is not next to the carbon that lost Br.")],
      u.key_where({o: flat(S(x)) for o, x in three.items()}, top[0]) if len(top) == 1 else None, "The base that takes H here is only ethanol, which is small. So the more substituted alkene leads.", src("H+ lost from the cation in RDKit", R_BULKY, T_SN),
      visual=structure("tamylbr"), tiles=three, concept=k)
    q(n, "o1q-e1-conditions", "Pick the conditions that let tert-butyl bromide react by E1.",
      [("warm", "Warm ethanol, no strong base", "With nothing to pull the H off, the Br leaves by itself first."), ("eto", "Sodium ethoxide in ethanol", "A strong base takes the H at once. That is E2."), ("tbuok", "Potassium tert-butoxide", "This is a strong base too, so it goes by E2.")],
      "warm" if "E1" in path_of("tbubr", "weak") and path_of("tbubr", "strong_base") == path_of("tbubr", "bulky_base") == "E2" else None, "Strong base means E2. E1 needs a tertiary halide left with weak bases only.", src(T_SN), visual=structure("tbubr"), concept=k)

    n = "o1-sn1-sn2"
    word = {"SN1": ("SN1", "SN1"), "SN2": ("SN2", "SN2"), "no": ("no", "Neither one")}

    def subst(id, prompt, key, reagent, right, whys, expl, **kw):
        got = path_of(key, reagent)
        q(n, id, prompt, [(right, word[right][1], whys[right])] + [(o, word[o][1], whys[o]) for o in word if o != right],
          "SN2" if got == "SN2" else "SN1" if got.startswith("SN1") else "no" if got == "no reaction" else None, expl, src(T_SN), visual=structure(key), concept=k, **kw)

    subst("o1q-s12-ipr", "2-Bromopropane meets sodium cyanide in DMSO. Pick the path.", "bromopropane2", "good_nuc", "SN2",
          {"SN2": "Cyanide is a strong nucleophile, and DMSO leaves it free to attack.", "SN1": "A secondary cation is slow to form, and cyanide does not wait for it.", "no": "A secondary carbon is open enough for a strong nucleophile."},
          "A secondary carbon can go either way. A strong nucleophile in an aprotic solvent settles it.")
    subst("o1q-s12-tbu", "tert-Butyl bromide sits in methanol. Pick the path.", "tbubr", "weak", "SN1",
          {"SN1": "The tertiary cation forms, and methanol joins it.", "SN2": "Three carbons block the back of this carbon.", "no": "Methanol is a weak nucleophile, but a cation is easy to attack."},
          "A tertiary carbon rules SN2 out before you even look at the reagent.")
    subst("o1q-s12-water", "1-Bromobutane sits in water at room temperature. Pick what happens at first.", "bromobutane1", "weak", "no",
          {"no": "Water is a weak nucleophile and a primary cation is too unsteady to form.", "SN1": "That needs a primary cation, which is too unsteady.", "SN2": "The carbon is open, but water is too weak a nucleophile to do this at a useful rate."},
          "SN2 needs a strong nucleophile and SN1 needs a steady cation. This has neither.", level=2)
    q(n, "o1q-s12-look", "Pick what to look at first when you choose between SN1 and SN2.",
      [("carbon", "The carbon that holds the leaving group", "Methyl and primary rule out SN1. Tertiary rules out SN2."), ("reagent", "The name of the reagent", "The reagent matters most for a secondary carbon. Start with the carbon."), ("length", "The length of the chain", "Chain length hardly changes either path.")],
      "carbon" if "SN2" not in {path_of("tbubr", r) for r in ("strong_base", "good_nuc", "weak")} and not any("SN1" in path_of("bromobutane1", r) for r in ("strong_base", "good_nuc", "weak")) else None,
      "Classify the carbon, and half the choices disappear.", src(T_SN), visual=structure("bromobutane2"), concept=k)

    n = "o1-subst-elim"
    four = {"SN2": "SN2", "E2": "E2", "SN1": "SN1 with some E1", "none": "No reaction"}

    def choose(id, prompt, key, reagent, right, whys, expl, **kw):
        got = path_of(key, reagent)
        q(n, id, prompt, [(right, four[right], whys[right])] + [(o, four[o], whys[o]) for o in four if o != right],
          "SN1" if got == "SN1 and E1" else "none" if got == "no reaction" else got, expl, src(T_SN), visual=structure(key), concept=k, **kw)

    choose("o1q-se-prim-small", "1-Bromobutane meets sodium methoxide. Pick the main path.", "bromobutane1", "strong_base", "SN2",
           {"SN2": "The carbon is open and methoxide is slim, so it attacks.", "E2": "A little of this happens. An open primary carbon mostly gets attacked.", "SN1": "A primary cation is too unsteady to form.", "none": "Methoxide is a strong nucleophile and the carbon is open."},
           "Primary carbon and a small strong nucleophile give SN2.")
    choose("o1q-se-prim-bulky", "1-Bromobutane meets potassium tert-butoxide. Pick the main path.", "bromobutane1", "bulky_base", "E2",
           {"E2": "tert-Butoxide is too crowded to attack, so it takes an H.", "SN2": "The carbon is open, but this base is too crowded to reach it well.", "SN1": "A primary cation is too unsteady to form.", "none": "tert-Butoxide is a strong base, and there is an H next door to take."},
           "The same halide switches from SN2 to E2 when the base is bulky.")
    choose("o1q-se-sec-nuc", "2-Bromopropane meets sodium iodide in acetone. Pick the main path.", "bromopropane2", "good_nuc", "SN2",
           {"SN2": "Iodide attacks well and is a very weak base, so it leaves the H alone.", "E2": "Iodide is far too weak a base to pull off an H.", "SN1": "Acetone does not steady ions well, and iodide does not wait for a cation.", "none": "A secondary carbon is open enough for iodide."},
           "A good nucleophile that is a weak base gives substitution, even on a secondary carbon.")
    choose("o1q-se-sec-base", "2-Bromopropane meets sodium ethoxide. Pick the main path.", "bromopropane2", "strong_base", "E2",
           {"E2": "The carbon is a little crowded and ethoxide is a strong base, so taking an H leads.", "SN2": "Some of this happens alongside. The alkene is the larger share.", "SN1": "Ethoxide reacts before a cation has time to form.", "none": "Ethoxide is a strong base, and there is an H next door to take."},
           "A secondary halide with a strong base gives a mixture. E2 leads and SN2 comes second.", level=2)
    choose("o1q-se-tert-weak", "tert-Butyl bromide sits in ethanol. Pick the main path.", "tbubr", "weak", "SN1",
           {"SN1": "The cation forms first. Most of it picks up ethanol, and some loses an H.", "E2": "Ethanol is too weak a base to pull an H off in one step.", "SN2": "Three carbons block the back of this carbon.", "none": "A tertiary halide forms its cation in a polar protic solvent."},
           "Weak base, weak nucleophile and a tertiary carbon mean a cation, with two endings.")

    n = "o1-predict-mixed"
    inv = u.canon(sn2_flip(S("r_bromobutane2"), "I"))
    q(n, "o1q-pred-iodide", "This halide reacts with sodium iodide in acetone. Pick the main product.",
      [("flip", "The iodide, flipped", "A good nucleophile and weak base give SN2, and SN2 flips the carbon."), ("keep", "The iodide, shape kept", "The path is right, but SN2 attacks from behind."), ("ene", "But-2-ene", "Iodide is too weak a base to take an H.")],
      u.key_where({"flip": S("s_iodobutane"), "keep": S("r_iodobutane"), "ene": S("but2ene")}, inv) if path_of("r_bromobutane2", "good_nuc") == "SN2" else None, "Choose the path first. Then let the path tell you what happens to the wedge.",
      src(T_SN, "centre inverted in RDKit"), visual=structure("r_bromobutane2", "the halide"), tiles={"flip": named("s_iodobutane", "flipped"), "keep": named("r_iodobutane", "kept"), "ene": named("but2ene")}, level=2, concept=k)
    r5 = sn2_flip(S("cis_brmecp"), "CN")
    q(n, "o1q-pred-ring", "This halide reacts with sodium cyanide in DMSO. Pick the main product.",
      [("trans", "CN and CH₃ trans", "SN2 flips the carbon it attacks, so cis becomes trans."), ("cis", "CN and CH₃ cis", "The path is right, but the attacked carbon has to flip."), ("ene", "3-Methylcyclopentene", "Cyanide is a weak base, so it attacks carbon here.")],
      "trans" if same_up_to_mirror(r5, S("trans_cnmecp")) and path_of("cis_brmecp", "good_nuc") == "SN2" else None, "Secondary carbon, good nucleophile, weak base, aprotic solvent. That is SN2 with a flip.",
      src(T_SN, "centre inverted in RDKit"), visual=structure("cis_brmecp", "the halide"), tiles={"trans": named("trans_cnmecp"), "cis": named("cis_cnmecp"), "ene": named("mecpene")}, level=2, concept=k)
    q(n, "o1q-pred-bulky", "2-Bromopentane reacts with potassium tert-butoxide. Pick the main product.",
      [("one", "Pent-1-ene", "A bulky strong base gives E2 and takes the H at the open end."), ("e", "Trans pent-2-ene", "That is the main alkene with a small base."), ("ether", "The ether", "tert-Butoxide is too crowded to attack a secondary carbon.")],
      "one" if main_alkene("bromopentane2", True, {"one": "pent1ene", "e": "e_pentene"}) == "one" and path_of("bromopentane2", "bulky_base") == "E2" else None, "Bulky base means E2, and it also decides which alkene leads.",
      src(T_SN, R_BULKY), visual=structure("bromopentane2"), tiles={"one": "pent1ene", "e": "e_pentene", "ether": "tbuoxypentane"}, level=2, concept=k)
    eth = u.only(u.react(u.SN2_SMARTS["O-"], S("bromobutane1"), S("ethoxide")), "ethoxide sn2")
    q(n, "o1q-pred-ether", "1-Bromobutane reacts with sodium ethoxide. Pick the main product.",
      [("ether", "1-Ethoxybutane", "An open primary carbon and a small strong nucleophile give SN2."), ("ene", "But-1-ene", "A little forms. You would need a bulky base to make it the main product."), ("oh", "Butan-1-ol", "Ethoxide brings its two carbons along, so the product is an ether.")],
      "ether" if S("ethoxybutane1") in eth and path_of("bromobutane1", "strong_base") == "SN2" else None, "Ethoxide is a strong base too, but a primary carbon is so open that attack wins.",
      src(T_SN, "SN2 run in RDKit"), visual=structure("bromobutane1"), tiles={"ether": "ethoxybutane1", "ene": "but1ene", "oh": "butanol"}, level=2, concept=k)
    me = u.react("[CX3+:1].[OX2H1:2][CH3:3]>>[C+0:1][O:2][C:3]", S("tbu_cation"), S("methanol"))[0]
    q(n, "o1q-pred-solvent", "tert-Butyl bromide sits in methanol at room temperature. Pick the main product.",
      [("ether", "2-Methoxy-2-methylpropane", "The cation forms and methanol joins it, then an H⁺ leaves."), ("oh", "tert-Butanol", "That needs water. The solvent here is methanol."), ("ene", "2-Methylpropene", "Some of this E1 product forms. Heat would raise its share.")],
      "ether" if S("tbume") in me and path_of("tbubr", "weak") == "SN1 and E1" else None, "When the solvent is the nucleophile, look at what it brings with it. Methanol leaves a methyl ether.",
      src(T_SN, "methanol added to the cation in RDKit"), visual=structure("tbubr"), tiles={"ether": "tbume", "oh": "tbuoh", "ene": "isobutylene"}, level=2, concept=k)


HEADER = u.POOLS_HEADER.replace("Unit 0 (\"Start here\") practice pools. GENERATED by scripts/u0_pools.py with RDKit.", "New questions for the Orgo I draft (Units B, C and G). GENERATED by scripts/o1_pools.py with RDKit.")
HEADER = HEADER.replace("scripts/u0_pools_report.md lists them\n * under OWNER FLAGS.", "each entry's\n * provenance names the table or RULE it rests on.").replace("../u1/types", "../content/u1/types").replace('"../../beats', '"../beats').replace("u0-pool", "o1-pool")


def main() -> int:
    build_species()
    if not u.FAILURES:
        unit_b()
        unit_c()
        unit_g()
    if u.FAILURES:
        print("REFUSED")
        for f in u.FAILURES:
            print(" ", f)
        return 1
    out = [HEADER, "\nexport const O1_POOLS: UnitPools = {"]
    for node, entries in u.POOLS.items():
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            body = {a: b for a, b in e.items() if not a.startswith("__")}
            call = ("ladder(", "),") if "__ladder__" in e else ("", ",")
            out.append("    " + call[0] + u.ts(body).replace("\n", "\n    ") + call[1])
        out.append("  ],")
    out.append("};\n")
    fig = "Readonly<Record<string, NamedFigure>>"
    for name, kind, value in (("O1_VISUALS", "Readonly<Record<string, McqVisual>>", u.VISUALS), ("O1_OPTION_TILES", f"Readonly<Record<string, {fig}>>", u.TILES),
                              ("O1_SORT_FIGURES", f"Readonly<Record<string, {fig}>>", u.SORT_FIGURES), ("O1_CARDS", 'Readonly<Record<string, Readonly<Record<string, "a" | "b">>>>', CARDS)):
        out.append(f"export const {name}: {kind} = {u.ts(value)};\n")
    text = "\n".join(out)
    text = re.sub(r"\n/\*\* One match board.*?\n}\n", "\n", text, flags=re.S).replace('import { buildMatchBoard } from "../beats/match/spec";\n', "").replace("MatchBeat, ", "")
    text = text.replace("; match boards go through buildMatchBoard", "")
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print({k: len(v) for k, v in u.POOLS.items()}, "total", sum(map(len, u.POOLS.values())))
    if "-v" in sys.argv:
        for line in u.DERIVED:
            print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
