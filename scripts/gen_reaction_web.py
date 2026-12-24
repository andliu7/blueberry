"""The reaction web's data (design: documentation/designs/reaction-web.md).

Reads documentation/designs/reaction-catalogue.json and writes
src/game/sandbox/web/reactionWeb.generated.ts. Nothing chemical is typed into the app by hand:

- every node's picture is a skeletal structure drawn by RDKit from the generic structure in NODE_DRAWINGS
  below, and the script refuses to write if that structure does not match the node's own SMARTS;
- every edge's reactants and products are the catalogue's, drawn by RDKit;
- every product is derived again here: the catalogue row's reaction rule is run on the edge's reactants and
  must give the edge's product (same atoms and bonds). An edge whose rule is not in the JSON is counted and
  listed, and still has both of its groups found in its own example by SMARTS;
- reagent lines, notes and links are copied from the catalogue, never reworded into new chemistry. Where a
  line is shortened for a student (REAGENT_ON_ARROW, student_label) every word kept is one of the catalogue's own;
- a card draws what the reagent line names. The catalogue balances some equations with formal species (H2 for a
  hydride or an oxidant, HOOH for OsO4) and with the water of an aqueous workup; drawn beside the starting
  material those read as hydrogen gas, or as water poured on a Grignard reagent. shown_sides() takes them off
  the picture (never out of the product check, which runs on the catalogue's full equation) and says so.

Run:  python scripts/gen_reaction_web.py          (writes the file)
      python scripts/gen_reaction_web.py --check  (fails if the file on disk is stale)
"""

from __future__ import annotations

import itertools
import json
import re
import sys
from collections import Counter
from pathlib import Path

from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem
from rdkit.Chem.Draw import rdMolDraw2D

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "documentation" / "designs" / "reaction-catalogue.json"
OUT = ROOT / "src" / "game" / "sandbox" / "web" / "reactionWeb.generated.ts"

# One generic structure per functional group, R for "the rest of the molecule". With every R read as a
# methyl group, the structure must match the group's SMARTS in the catalogue (checked in node_drawings()).
NODE_DRAWINGS = {
    "acetal": "*C(O*)O*",
    "acyl_azide": "*C(=O)N=[N+]=[N-]",
    "acyl_chloride": "*C(=O)Cl",
    "alcohol": "*O",
    "aldehyde": "*C=O",
    "alkane": "CCCCC",
    "alkene": "*C=C*",
    "alkyl_azide": "*N=[N+]=[N-]",
    "alkyl_halide": "*Br",
    "alkylbenzene": "*Cc1ccccc1",
    "allyl_halide": "C=CCBr",
    "alpha_halo_carbonyl": "*C(=O)CBr",
    "amide": "*C(N)=O",
    "amine": "*N",
    "ammonium": "*[NH3+]",
    "anhydride": "*C(=O)OC(*)=O",
    "arene": "c1ccccc1",
    "aryl_amine": "Nc1ccccc1",
    "aryl_ether": "*Oc1ccccc1",
    "aryl_halide": "Brc1ccccc1",
    "aryl_ketone": "*C(=O)c1ccccc1",
    "aryl_sulfonic_acid": "OS(=O)(=O)c1ccccc1",
    "azo": "c1ccccc1N=Nc1ccccc1",
    "benzyl_halide": "BrCc1ccccc1",
    "beta_hydroxy_carbonyl": "*C(O)CC(*)=O",
    "carbocation": "*[C+](*)*",
    "carboxylate": "*C(=O)[O-]",
    "carboxylic_acid": "*C(=O)O",
    "cyanohydrin": "*C(O)C#N",
    "cyclohexadiene": "C1=CCC=CC1",
    "cyclohexene": "C1=CCCCC1",
    "diazonium": "N#[N+]c1ccccc1",
    "dicarbonyl_13": "*C(=O)CC(*)=O",
    "dicarbonyl_15": "*C(=O)CCCC(*)=O",
    "diene": "C=CC=C",
    "diol": "*C(O)C(*)O",
    "enamine": "*C=CN(*)*",
    "enol": "*C(O)=C*",
    "enolate": "*C([O-])=C*",
    "enone": "*C(=O)C=C*",
    "epoxide": "*C1OC1",
    "ester": "*C(=O)O*",
    "ether": "*O*",
    "halohydrin": "*C(O)CBr",
    "hemiacetal": "*C(O)O*",
    "heteroarene": "c1ccncc1",
    "hydrate": "*C(O)O",
    "imine": "*C(*)=N*",
    "ketone": "*C(*)=O",
    "nitrile": "*C#N",
    "nitroarene": "O=[N+]([O-])c1ccccc1",
    "organometallic": "*[Mg]Br",
    "phenol": "Oc1ccccc1",
    "phenoxide": "[O-]c1ccccc1",
    "quinone": "O=C1C=CC(=O)C=C1",
    "sulfonate_ester": "*OS(*)(=O)=O",
    "thioacetal": "*C(S*)S*",
    "thiol_sulfide": "*S",
    "vicinal_dihalide": "*C(Br)C(*)Br",
}

# A node's drawing is made to fit this box (px) by shortening its bonds, never its 11 px letters.
NODE_BOX = (124, 42)
NODE_SCALES = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10]  # px per angstrom, largest first

# The eight regions, in the order they sit on the ring (design 4.1), with a short name for a small circle.
REGIONS = [
    ("hydrocarbon", "Hydrocarbons"),
    ("halide", "Halides"),
    ("oxygen", "Alcohols, ethers"),
    ("carbonyl", "Aldehydes, ketones"),
    ("acyl", "Acids and derivatives"),
    ("alpha", "Alpha carbon"),
    ("nitrogen", "Amines"),
    ("arene", "Aromatic ring"),
]

# Eleven catalogue classes drawn as six families (design 4.3), so a line needs only six looks.
FAMILY = {
    "substitution": "substitution",
    "addition": "addition",
    "addition-elimination": "addition",
    "elimination": "elimination",
    "reduction": "redox",
    "oxidation": "redox",
    "redox": "redox",
    "rearrangement": "rearrangement",
    "pericyclic": "rearrangement",
    "acid-base": "acidbase",
    "multistep": "multistep",
}

# Unit names as the trainer design's section 3 heads them. X is the catalogue's own "added from the outline".
UNITS = [
    ("0", "Unit 0: Orgo I review"),
    ("1", "Unit 1: Dienes"),
    ("3", "Unit 3: Aromatic substitution"),
    ("4", "Unit 4: SNAr and benzyne"),
    ("5", "Unit 5: Alcohols, ethers, epoxides"),
    ("7", "Unit 7: Aldehydes and ketones"),
    ("8", "Unit 8: Acids and derivatives"),
    ("9", "Unit 9: Enols and enolates"),
    ("10", "Unit 10: Amines"),
    ("11", "Unit 11: Phenols"),
    ("X", "Extra reactions"),
]

OPENS_KIND = {
    "sandbox mechanism (arrows)": "sandbox",
    "trainer sequence (arrows)": "trainer",
    "reaction wheel path (arrows)": "wheel",
    "reaction drill (predict the product, no arrows)": "drill",
}

# A stage or variant edge inherits its row's class in the catalogue, which is wrong for these (critic, round 1).
# Each override is checked against the edge's own example by class_holds() before it is used.
CLASS_OVERRIDES = {
    "10.8~amine~ammonium": "substitution",  # excess CH3I alkylates the nitrogen (SN2); the elimination is the next step
    "10.13~acyl_chloride~acyl_azide": "substitution",  # azide replaces chloride at the acyl carbon; the rearrangement is the next step
    "7.21~thioacetal~alkane": "reduction",  # Raney Ni swaps both C-S bonds for C-H
    "10.5~alkyl_azide~amine": "reduction",  # LiAlH4 or H2 takes the azide down to the amine
    "9.6~beta_hydroxy_carbonyl~enone": "elimination",  # loss of water from the aldol (the row's own line says E1cB)
    "11.6~quinone~phenol": "reduction",  # the row is the oxidation; this edge runs it backwards
}

# The line on the arrow where the catalogue's own line is prose. Every word here must be in the catalogue's line.
REAGENT_ON_ARROW = {
    "3.8~heteroarene~aryl_halide": "NBS, cold, no Lewis acid",
    "10.11~diazonium~aryl_halide": "CuCl",
}

# Catalogue names that carry the build's own shorthand, as a student should read them.
NAME_REWORDS = [
    (r" \(the failure case\)$", " (acid-base only)"),
    (r", SN1 path \(3 degree\)$", ", SN1 (tertiary alcohol)"),
    (r", SN2 path \(1 degree\)$", ", SN2 (primary alcohol)"),
    (r"\(1 degree amine\)", "(primary amine)"),
    (r"\(2 degree amine\)", "(secondary amine)"),
]
# The same for the line that sets a variant edge apart from its row's main example.
LABEL_REWORDS = [
    (r"^the same reaction on a simple (aldehyde|ketone)$", lambda m: f"on {'an' if m.group(1) == 'aldehyde' else 'a'} {m.group(1)}"),
    (r"^the same equilibrium read backwards$", "the reverse direction"),
    (r"^desulfonation, the reverse run$", "desulfonation"),
    (r"^the alcohol half of the same cleavage$", "the alcohol product"),
    (r"^the oxidized half$", "the oxidized product"),
    (r"^first stage: ", "step 1: "),
    (r"^second stage: ", "step 2: "),
    (r", no arrows$", ""),
    (r" \(Williamson\)$", " (Williamson)"),
]
# Words of the build that must never reach a student.
BUILD_WORDS = re.compile(r"\bstage\b|this example|failure case|read backwards|no arrows|\bpath \(|\d degree|the same reaction|half of|reverse run|course outline|\brow\b|\bD\d+\b")


def fail(msg: str) -> None:
    sys.exit(f"gen_reaction_web: {msg}")


# ---------------------------------------------------------------------------
# Drawing: RDKit's own SVG, packed small. Bonds become one path, wedges another, letters a short list.
# ---------------------------------------------------------------------------

_NUM = re.compile(r"-?\d+\.\d+")


def _pack_path(d: str) -> str:
    d = _NUM.sub(lambda m: f"{float(m.group()):g}", d)
    return re.sub(r"\s*([MLZCQ])\s*", r"\1", d).replace(",", " ").strip()


def draw(smiles: str, bond: int = 22, scale: float | None = None) -> dict:
    """scale is px per angstrom beside 11 px letters (RDKit's own default is 20, a 30 px bond). A node's drawing
    passes a smaller one, so the drawing shrinks to its box and its letters do not."""
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        fail(f"structure does not parse: {smiles}")
    for atom in mol.GetAtoms():
        if atom.GetAtomicNum() == 0:
            atom.SetProp("atomLabel", "R")
    drawer = rdMolDraw2D.MolDraw2DSVG(-1, -1, -1, -1, True)  # letters as <text>, sized by the molecule
    opts = drawer.drawOptions()
    opts.clearBackground = False
    opts.useBWAtomPalette()
    opts.fixedBondLength = bond
    if scale is not None:
        opts.scalingFactor = scale
    opts.bondLineWidth = 1.6
    opts.padding = 0.1
    opts.minFontSize = 11
    opts.maxFontSize = 11
    mol = rdMolDraw2D.PrepareMolForDrawing(mol)  # may add a hydrogen at a stereocenter, so letters are looked up on this copy
    drawer.DrawMolecule(mol)
    drawer.FinishDrawing()
    svg = drawer.GetDrawingText()
    size = re.search(r"width='(\d+)px' height='(\d+)px'", svg)
    lines, fills, letters = [], [], []
    for d, style in re.findall(r"<path[^>]*? d='([^']+)' style='([^']+)'", svg):
        (lines if "fill:none" in style else fills).append(_pack_path(d))
    for x, y, cls, px, ch in re.findall(r"<text x='([\d.-]+)' y='([\d.-]+)' class='atom-(\d+)' style='font-size:(\d+)px[^']*' >([^<]*)</text>", svg):
        atom = mol.GetAtomWithIdx(int(cls))
        el = atom.GetSymbol() if atom.GetAtomicNum() else "R"
        letters.append([float(x), float(y), 1 if int(px) < 10 else 0, ch.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&"), el if el in ("O", "N", "S", "Cl", "Br", "I", "F") else ""])
    return {"w": int(size.group(1)), "h": int(size.group(2)), "b": "".join(lines), "f": "".join(fills), "t": letters}


class Mols:
    """Each distinct structure is drawn once and referred to by its place in the list."""

    def __init__(self) -> None:
        self.index: dict[str, int] = {}
        self.items: list[dict] = []

    def add(self, smiles: str, bond: int = 22) -> int:
        key = f"{bond}|{smiles}"
        if key not in self.index:
            self.index[key] = len(self.items)
            self.items.append(draw(smiles, bond))
        return self.index[key]

    def add_fitted(self, smiles: str) -> int:
        """A node's drawing at the longest bond that fits NODE_BOX, so its letters are not scaled down with it."""
        for scale in NODE_SCALES:
            d = draw(smiles, scale=scale)
            if (d["w"] <= NODE_BOX[0] and d["h"] <= NODE_BOX[1]) or scale == NODE_SCALES[-1]:
                self.index[f"node|{smiles}"] = len(self.items)
                self.items.append(d)
                return len(self.items) - 1
        raise AssertionError

    def side(self, smiles_list: list[str]) -> list[list[int]]:
        """A side of an equation as [structure, how many], in the catalogue's order."""
        counts = Counter(smiles_list)
        return [[self.add(s), counts[s]] for s in dict.fromkeys(smiles_list)]


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------


def flat(smiles: str) -> str:
    """Atoms and bonds only: canonical SMILES with stereo dropped."""
    mol = Chem.MolFromSmiles(smiles)
    return Chem.MolToSmiles(mol, isomericSmiles=False)


def rule_products(smarts: str, reactants: list[str]) -> set[str]:
    """Every product the rule gives on any ordered choice of these reactants, stereo dropped."""
    rxn = AllChem.ReactionFromSmarts(smarts)
    n = rxn.GetNumReactantTemplates()
    found: set[str] = set()
    # Repeats stay in: an acetal takes two of the same alcohol.
    for pick in set(itertools.permutations(reactants, n)) if n <= len(reactants) else []:
        mols = tuple(Chem.MolFromSmiles(s) for s in pick)
        try:
            outcomes = rxn.RunReactants(mols)
        except Exception:  # a rule that does not fit this order of reactants
            continue
        for outcome in outcomes:
            for product in outcome:
                try:
                    Chem.SanitizeMol(product)
                    found.add(Chem.MolToSmiles(product, isomericSmiles=False))
                except Exception:
                    continue
    return found


def node_drawings(groups: list[dict]) -> None:
    ids = {g["id"] for g in groups}
    if ids != set(NODE_DRAWINGS):
        fail(f"NODE_DRAWINGS and the catalogue's groups differ: {sorted(ids ^ set(NODE_DRAWINGS))}")
    for g in groups:
        if g["smarts"] is None:
            continue
        probe = Chem.MolFromSmiles(NODE_DRAWINGS[g["id"]].replace("*", "C"))
        if probe is None or not probe.HasSubstructMatch(Chem.MolFromSmarts(g["smarts"])):
            fail(f"the drawing for {g['id']} ({NODE_DRAWINGS[g['id']]}) does not match its SMARTS {g['smarts']}")


SCRUBBED: list[tuple[str, str]] = []

# A catalogue row number on its own ("7.1", "X.14"). A pH ("pH 4 to 5") or a count has no dot; a temperature has a unit.
ROW_REF = re.compile(r"(?<![\w.,-])(?:\d{1,2}|X)\.\d{1,2}(?![\w%]|\.\d)")


def plain(text: str) -> str:
    """Take the catalogue's own cross-references (row numbers, dispute numbers) out of a line a student reads."""
    out = re.sub(r"; see the row's edges for .*$", "", text)
    out = re.sub(r"\s*\((?:row|see) [^)]*\)", "", out)
    out = re.sub(r",? see (?:\d+\.\d+|D\d+)", "", out)
    out = re.sub(r"[;:,] (?:see )?[^;:,()]*(?:\brow [\dX]+\.\d+|\bD\d+\b|the row's)[^;:,()]*", "", out)
    out = re.sub(r"\s+\)", ")", out).strip()
    if re.search(r"\brow\b|\bD\d+\b", out) or ROW_REF.search(out):
        fail(f"a catalogue cross-reference is still in a student line: {text!r} -> {out!r}")
    if out != text:
        SCRUBBED.append((text, out))
    return out


def reword(text: str, table: list) -> str:
    out = text
    for pattern, to in table:
        out = re.sub(pattern, to, out)
    if out != text:
        SCRUBBED.append((text, out))
    return out


def student(text: str, where: str) -> str:
    if BUILD_WORDS.search(text):
        fail(f"{where}: build wording in a student line: {text!r}")
    return text


def words(text: str) -> set[str]:
    return set(re.findall(r"[A-Za-z0-9+]+", text.lower()))


def reagent_line(e: dict, rows: dict) -> str:
    """The catalogue's reagent line. A line that only points at other rows ("as 7.1 or 7.7") is replaced by the
    reagent line of the row it names whose rule is the one this edge was derived with."""
    text = e["reagents"]
    refs = ROW_REF.findall(text)
    if refs and re.fullmatch(r"(?:as |see )?(?:(?:\d{1,2}|X)\.\d{1,2}(?:,| or| and)? ?)+", text):
        for ref in refs:
            row = rows.get(ref)
            if row is not None and row["reaction_template"]["name"] == e.get("template"):
                SCRUBBED.append((text, row["reagents"]))
                return row["reagents"]
        fail(f"{e['reaction']}: the reagent line {text!r} names rows, and none of them holds this edge's rule {e.get('template')!r}")
    return text


def drop_asides(text: str, least: int) -> str:
    """The text without its bracketed asides of `least` letters or more. Brackets may nest: "(or Cu2O, Cu(NO3)2, H2O)"."""
    out, depth, start = "", 0, 0
    for i, ch in enumerate(text):
        if ch == "(" and (depth > 0 or (i > 0 and text[i - 1] == " ")):
            if depth == 0:
                start = i
            depth += 1
        elif ch == ")" and depth > 0:
            depth -= 1
            if depth == 0:
                inner = text[start : i + 1]
                out = out if len(inner) - 2 >= least else out + inner
                continue
        if depth == 0:
            out += ch
    return re.sub(r"\s{2,}(?!\d\. )", " ", out).replace(" ,", ",").replace(" ;", ";").strip()


def on_arrow(key: str, full: str) -> tuple[str, str]:
    """(the line on the arrow, a note that carries the rest). Long asides in brackets move to the note."""
    if key in REAGENT_ON_ARROW:
        short = REAGENT_ON_ARROW[key]
        extra = words(short) - words(full)
        if extra:
            fail(f"{key}: REAGENT_ON_ARROW adds words the catalogue's line does not have: {sorted(extra)}")
        return short, "" if BUILD_WORDS.search(full) else full
    cut = re.sub(r"\s+([,;])", r"\1", drop_asides(full, 13)).strip()
    if cut != full and cut:
        return cut, full
    return full, ""


def is_h2(mol: Chem.Mol) -> bool:
    return mol.GetNumAtoms() == 2 and all(a.GetAtomicNum() == 1 and a.GetFormalCharge() == 0 for a in mol.GetAtoms())


METALS = {3, 11, 12, 13, 19, 29, 30, 80}  # Li Na Mg Al K Cu Zn Hg


def has_metal(mol: Chem.Mol) -> bool:
    return any(a.GetAtomicNum() in METALS for a in mol.GetAtoms())


def names(reagents: str, formula: str) -> bool:
    """True when the reagent line names this formula as a reagent of its own (H2 in "H2, Pd/C", not in "H2O" or "H2SO4")."""
    return re.search(rf"(?<![A-Za-z0-9]){re.escape(formula)}(?![A-Za-z0-9])", reagents) is not None


DROPPED: list[str] = []
NOT_DRAWN: dict[str, list[str]] = {}


def shown_sides(key: str, reagents: str, reactants: list[str], products: list[str]) -> tuple[list[str], list[str], bool]:
    """The two sides of the equation as a card draws them, and whether anything was left off.

    Left off, each only when the reagent line does not name it:
      - H2 on either side (the catalogue's formal hydrogen for a hydride reagent or an oxidant);
      - HOOH (its formal oxidant for OsO4);
      - water on the reactant side that the line does not name at all;
      - with an organometallic reactant: the water of the workup (the line's own "2. H3O+" step says it), and
        on the product side the metal salts and hydroxide that workup leaves;
      - water on the product side of an equation whose formal H2 was taken off the reactant side.
    """
    def kind(smiles: str) -> str:
        mol = Chem.MolFromSmiles(smiles, sanitize=False) if smiles == "[H][H]" else Chem.MolFromSmiles(smiles)
        if is_h2(mol):
            return "H2"
        can = Chem.MolToSmiles(mol)
        return {"OO": "HOOH", "O": "water", "[OH-]": "hydroxide"}.get(can, "metal" if has_metal(mol) else "")

    organometallic = any(kind(s) == "metal" and "C" in s for s in reactants)
    names_water = names(reagents, "H2O") or "H3O+" in reagents or "water" in reagents.lower()
    gone: list[str] = []

    def keep(smiles: str, side: str) -> bool:
        k = kind(smiles)
        drop = (
            (k == "H2" and not names(reagents, "H2") and "H2/" not in reagents)
            or (k == "HOOH" and not names(reagents, "H2O2"))
            or (k == "water" and side == "reactant" and (organometallic or not names_water))
            or (organometallic and side == "product" and (k in ("metal", "hydroxide") or smiles == "[Li+]"))
        )
        if drop:
            gone.append(f"{k or smiles} ({side})")
        return not drop

    left = [s for s in reactants if keep(s, "reactant")]
    formal_h2 = "H2 (reactant)" in gone
    right = [s for s in products if keep(s, "product")]
    if formal_h2 and any(kind(s) == "water" for s in right):  # the water that balanced the formal hydrogen
        right = [s for s in right if kind(s) != "water"]
        gone.append("water (product)")
    if not left or not right:
        fail(f"{key}: nothing left on one side after taking off the balancing species")
    if gone:
        DROPPED.append(f"{key}: {', '.join(dict.fromkeys(gone))}  [{reagents}]")
        NOT_DRAWN[key] = list(dict.fromkeys(gone))
    return left, right, bool(gone)


def class_holds(cls: str, e: dict, patterns: dict) -> bool:
    """A structural test of a hand-set class against the edge's own example (RDKit, no recall)."""
    def holder(side: list[str], group: str) -> Chem.Mol:
        mols = [Chem.MolFromSmiles(s) for s in side]
        if group not in patterns:  # a group with no SMARTS (alkane): the largest molecule on that side
            return max(mols, key=lambda m: m.GetNumHeavyAtoms())
        return next(m for m in mols if m.HasSubstructMatch(patterns[group]))

    before, after = holder(e["example"]["reactants"], e["from"]), holder(e["example"]["products"], e["to"])
    cc_double = lambda m: len(m.GetSubstructMatches(Chem.MolFromSmarts("[CX3]=[CX3]")))
    halogens = lambda m: sum(a.GetAtomicNum() in (9, 17, 35, 53) for a in m.GetAtoms())
    hetero = lambda m: sum(b.GetBondTypeAsDouble() for b in m.GetBonds() if b.GetBeginAtom().GetAtomicNum() != 6 or b.GetEndAtom().GetAtomicNum() != 6)
    if cls == "reduction":  # fewer bonds to atoms other than carbon and hydrogen, no new C=C, nothing added to the skeleton
        return hetero(after) < hetero(before) and cc_double(after) <= cc_double(before) and after.GetNumHeavyAtoms() <= before.GetNumHeavyAtoms()
    if cls == "elimination":  # a new C=C and a smaller molecule
        return cc_double(after) > cc_double(before) and after.GetNumHeavyAtoms() < before.GetNumHeavyAtoms()
    if cls == "substitution":  # a halide leaves and no C=C is made or used up
        every = [Chem.MolFromSmiles(s) for s in e["example"]["reactants"]]
        return sum(halogens(m) for m in every) > halogens(after) and sum(cc_double(m) for m in every) == cc_double(after)
    return False


SHORT_MAX = 24


def short_reagent(reagents: str, name: str) -> str:
    """The label written on a road: the reagent line if it is short, else a shorter cut of the same line, else the reaction's name."""
    bare = drop_asides(reagents, 0)
    steps = re.match(r"^1\. (.+?)\s+2\. (.+?)(?:\s+3\. (.+))?$", bare)
    choices = []
    if steps:
        parts = [p for p in steps.groups() if p]
        firsts = [re.split(r"[,;]", p)[0] for p in parts]
        choices += [", then ".join(parts), " ".join(f"{i + 1}. {p}" for i, p in enumerate(firsts))]
        bare = parts[0]
    first = re.split(r"; |: |, then ", bare)[0].strip()
    pieces = first.split(", ")
    choices += [bare, first] + [", ".join(pieces[:n]) for n in range(len(pieces) - 1, 0, -1)] + [name, re.split(r" \(|, ", name)[0]]
    for choice in choices:
        if 0 < len(choice) <= SHORT_MAX:
            return choice
    fail(f"no short label for {reagents!r} / {name!r}")


def sandbox_starts() -> dict[str, frozenset[str]]:
    """What each sandbox mechanism starts from, read from the generated mechanism files and rebuilt with RDKit, so
    an edge can open the mechanism that runs on its own example and not a sibling on another substrate."""
    out: dict[str, frozenset[str]] = {}
    for path in sorted((ROOT / "src" / "game" / "sandbox" / "mechanisms").glob("u[0-9]*.generated.ts")):
        if ".index." in path.name:
            continue
        text = path.read_text(encoding="utf8")
        for mech in json.loads(text[text.index("= [") + 2 :].rstrip().rstrip(";")):
            species = []
            try:
                for sp in mech["steps"][0]["from"]["species"]:
                    rw = Chem.RWMol()
                    at = {}
                    for a in sp["atoms"]:
                        atom = Chem.Atom(a["el"])
                        atom.SetFormalCharge(a["charge"])
                        atom.SetNoImplicit(True)
                        atom.SetNumExplicitHs(a["h"])
                        at[a["id"]] = rw.AddAtom(atom)
                    for b in sp["bonds"]:
                        rw.AddBond(at[b["a"]], at[b["b"]], {1: Chem.BondType.SINGLE, 2: Chem.BondType.DOUBLE, 3: Chem.BondType.TRIPLE}[b["order"]])
                    mol = rw.GetMol()
                    Chem.SanitizeMol(mol)
                    species.append(flat(Chem.MolToSmiles(Chem.RemoveHs(mol))))
            except Exception:  # a mechanism this reader cannot rebuild is simply not matched
                continue
            out[mech["id"]] = frozenset(species)
    return out


def covers_line(covers: str | None) -> str:
    if not covers or covers == "every step":
        return ""
    m = re.match(r"(\d+) of the row's (\d+) steps", covers)
    return f"Shows {m.group(1)} of {m.group(2)} steps." if m else ""


CARBONS = ["methyl", "primary", "secondary", "tertiary"]


def needs_line(needs: dict | None) -> str:
    if not needs:
        return ""
    ok = [c for c in CARBONS if c in needs["substrate_carbon"]]
    if len(ok) == len(CARBONS) or not ok:
        return ""
    words = ok[0] if len(ok) == 1 else ", ".join(ok[:-1]) + " or " + ok[-1]
    return f"Works at a {words} carbon only."


def build() -> str:
    cat = json.loads(SRC.read_text(encoding="utf8"))
    groups, edges = cat["functional_groups"], cat["edges"]
    rows = {r["id"]: r for r in cat["reactions"]}
    node_drawings(groups)
    patterns = {g["id"]: Chem.MolFromSmarts(g["smarts"]) for g in groups if g["smarts"]}
    # A rule name can stand for more than one SMARTS across rows, so keep them all; the row's own comes first.
    rules: dict[str, list[str]] = {}
    for r in cat["reactions"]:
        rules.setdefault(r["reaction_template"]["name"], []).append(r["reaction_template"]["smarts"])
    mols = Mols()
    starts = sandbox_starts()
    same_start = 0

    nodes = []
    for g in groups:
        node = {"id": g["id"], "label": g["label"], "region": g["group"], "mol": mols.add_fitted(NODE_DRAWINGS[g["id"]]), "isA": g["is_a"]}
        ring = g.get("ring")
        if ring:
            where = ring.get("directs_next_group")
            lines = ([f"The next group goes {where}."] if where else []) + ([] if ring.get("friedel_crafts_runs") else ["Friedel-Crafts does not run on this ring."])
            if lines:
                node["ring"] = " ".join(lines)
        nodes.append(node)

    out_edges, rederived, not_rederived = [], 0, []
    seen_overrides: set[str] = set()
    for e in edges:
        row = rows[e["reaction"]]
        reactants, products = e["example"]["reactants"], e["example"]["products"]
        key = f"{e['reaction']}~{e['from']}~{e['to']}"
        # Both groups must be in this edge's own example.
        for side, group, label in ((reactants, e["from"], "from"), (products, e["to"], "to")):
            if group in patterns and not any(Chem.MolFromSmiles(s).HasSubstructMatch(patterns[group]) for s in side):
                fail(f"{key}: the '{label}' group {group} is not in the edge's own example")
        # Derive the product again from the rule, where the JSON holds the rule.
        own = row["reaction_template"]
        candidates = ([own["smarts"]] if own["name"] == e.get("template") else []) + rules.get(e.get("template", ""), [])
        if candidates:
            want = {flat(p) for p in products}
            got: set[str] = set()
            for smarts in dict.fromkeys(candidates):
                got |= rule_products(smarts, reactants)
            if e["edge_kind"] == "main":  # the row also records exactly what its rule was fed
                got |= rule_products(own["smarts"], own["fed"])
            if not (got & want):
                fail(f"{key}: rule {e['template']} gives {sorted(got)} on the edge's reactants, the catalogue says {sorted(want)}")
            rederived += 1
        else:
            not_rederived.append(key)

        full = plain(reagent_line(e, rows))
        arrow, aside = on_arrow(key, full)
        shown_r, shown_p, trimmed = shown_sides(key, full, reactants, products)
        for side, group, label in ((shown_r, e["from"], "from"), (shown_p, e["to"], "to")):
            if group in patterns and not any(Chem.MolFromSmiles(s).HasSubstructMatch(patterns[group]) for s in side):
                fail(f"{key}: the '{label}' group {group} is not in what the card draws")
        cls = CLASS_OVERRIDES.get(key, e["class"])
        if key in CLASS_OVERRIDES:
            if not class_holds(cls, e, patterns):
                fail(f"{key}: CLASS_OVERRIDES says {cls}, and the edge's own example does not bear that out")
            seen_overrides.add(key)
        variant = student(reword(plain(e["label"]), LABEL_REWORDS), key)
        if arrow.startswith(variant) or full.startswith(variant):  # the catalogue labels some variants with their reagent alone
            variant = ""
        notes = []
        if aside:
            notes.append(f"Conditions: {aside}.")
        regio = (e.get("regiochemistry") or {}).get("rule")
        if regio:
            notes.append(regio + ".")
        if needs_line(e.get("needs")):
            notes.append(needs_line(e.get("needs")))
        if e["edge_kind"] == "main" and row["stereo"].get("racemic"):
            notes.append("Both mirror images form.")
        if e["equation_kind"].startswith("main product only") or trimmed:
            notes.append("By-products are not drawn.")
        fails = []
        if e["edge_kind"] == "main":
            for case in row["no_reaction_cases"]:
                fails.append({"label": plain(case["label"]), "instead": plain(case["what_happens_instead"]), "reactants": mols.side(case["reactants"])})
        opens = []
        for o in e["opens"]:
            kind = OPENS_KIND.get(o["what"])
            if kind is None:
                fail(f"{key}: unknown link kind {o['what']!r}")
            item = {"kind": kind, "id": o["id"], "exact": bool(o["exact"]), "shows": o.get("shows", "")}
            if kind == "sandbox" and starts.get(o["id"]) == frozenset(flat(r) for r in reactants):
                item["same"] = True
                same_start += 1
            if kind == "drill":
                item["unit"] = o["href"].rsplit("/", 1)[-1]
            if kind == "wheel":
                item["group"] = o["wheel_group"]
            if o.get("instead_shows"):
                item["instead"] = plain(o["instead_shows"])
            if covers_line(o.get("covers")):
                item["covers"] = covers_line(o.get("covers"))
            opens.append(item)
        out_edges.append(
            {
                "key": key,
                "reaction": e["reaction"],
                "name": student(reword(plain(e["name"]), NAME_REWORDS), key),
                "variant": variant,
                "from": e["from"],
                "to": e["to"],
                "reagents": student(arrow, key),
                "short": short_reagent(arrow, student(reword(plain(e["name"]), NAME_REWORDS), key)),
                "cls": cls,
                "family": FAMILY[cls],
                "unit": row["unit"],
                "cc": bool(e["forms_cc_bond"]) and cls != "rearrangement",
                "kind": e["edge_kind"],
                "reactants": mols.side(shown_r),
                "products": mols.side(shown_p),
                "notes": notes,
                "fails": fails,
                "dispute": e["dispute_level"],
                "opens": opens,
            }
        )

    if seen_overrides != set(CLASS_OVERRIDES) or set(REAGENT_ON_ARROW) - {e["key"] for e in out_edges}:
        fail(f"an override names an edge the catalogue no longer has: {sorted((set(CLASS_OVERRIDES) - seen_overrides) | (set(REAGENT_ON_ARROW) - {e['key'] for e in out_edges}))}")
    for e in out_edges:
        for line in e["notes"]:
            student(line, e["key"])
    unit_ids = {u for u, _ in UNITS}
    for e in out_edges:
        if e["unit"] not in unit_ids:
            fail(f"{e['key']}: unit {e['unit']} has no name in UNITS")
    region_ids = {r for r, _ in REGIONS} | {"intermediate"}
    for n in nodes:
        if n["region"] not in region_ids:
            fail(f"{n['id']}: region {n['region']} is not on the ring")

    def js(value) -> str:
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    facts = {"catalogue": cat["generated"], "rdkit": cat["rdkit_version"], "nodes": len(nodes), "edges": len(out_edges), "rederived": rederived, "notRederived": not_rederived, "notDrawn": NOT_DRAWN, "h2": mols.index.get("22|[H][H]", -1), "water": mols.index.get("22|O", -1), "peroxide": mols.index.get("22|OO", -1)}
    for line in DROPPED:
        print(f"  not drawn: {line}")
    for before, after in dict.fromkeys(SCRUBBED):
        print(f"  reworded: {before!r} -> {after!r}")
    print(f"  sandbox mechanisms that start from an edge's own example: {same_start}")
    print(f"gen_reaction_web: {len(nodes)} nodes, {len(out_edges)} edges, {len(mols.items)} drawings; products derived again on {rederived} edges, rule not in the JSON for {len(not_rederived)}")
    return "\n".join(
        [
            "// GENERATED by scripts/gen_reaction_web.py from documentation/designs/reaction-catalogue.json. Do not edit; rerun the script.",
            'import type { WebEdge, WebFacts, WebMol, WebNode, WebRegion, WebUnit } from "./webTypes";',
            "",
            f"export const WEB_FACTS: WebFacts = {js(facts)};",
            f"export const WEB_REGIONS: readonly WebRegion[] = {js([{'id': r, 'label': cat['group_labels'][r], 'short': s} for r, s in REGIONS])};",
            f"export const WEB_UNITS: readonly WebUnit[] = {js([{'id': u, 'label': l} for u, l in UNITS])};",
            f"export const WEB_MOLS: readonly WebMol[] = {js(mols.items)};",
            f"export const WEB_NODES: readonly WebNode[] = {js(nodes)};",
            f"export const WEB_EDGES: readonly WebEdge[] = {js(out_edges)};",
            "",
        ]
    )


def main() -> None:
    text = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf8") != text:
            fail(f"{OUT.relative_to(ROOT)} is stale; run python scripts/gen_reaction_web.py")
        print("gen_reaction_web: up to date")
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf8", newline="\n")
    print(f"gen_reaction_web: wrote {OUT.relative_to(ROOT)} ({len(text.encode('utf8')) // 1024} KB)")


if __name__ == "__main__":
    main()
