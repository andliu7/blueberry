"""
Writes src/game/content/intro/lessonIntro.generated.ts: the intro screen every
Orgo II lesson opens on (owner, 4 Dec 2026, replacing the concept-map preview):

    Today you'll learn   2 or 3 short items (r3: three, so the picture fits)
    How it works         one or two plain lines
    Keep in mind         2 or 3 background ideas, each a tappable refresher

learn, how  Read from src/game/content/intro/lessonIntroTable.md, one block per
            lesson, written once and checked for accuracy so the owner can
            review and change any line there. Round 1 scraped these from
            worked-example explanations and copied one problem's answer as a
            general rule ("water would turn the reagent into benzene"); a
            general line has to be written, not scraped.
keep        The table's own "keep:" line when it has one; otherwise scored
            from the lesson's concept ids and from words in its own questions
            and explanations (content/intro/keepInMind.ts is the glossary).
            Either way the RELEVANCE RULES below are applied and checked:
            a pKa lesson carries Acidity, a basicity lesson Basicity, an
            oxidation or reduction lesson Oxidation level, and an anion lesson
            never carries Carbocation. test/lessonIntro.test.ts pins the same.

pic         One skeletal scheme at the top of the intro (critic r2: both bars
            open on the reaction itself). Taken from the lesson's own guide
            example (src/game/guide/u*Guide.figures.ts, drawn with RDKit by
            scripts/guide_uN.py, every product checked against that unit's
            pool), first row only: start, the arrow with its reagent, product.
            Every SMILES is parsed again here with RDKit and the row is fitted
            to a 390px phone (one scale per lesson, so every bond has one
            length). Written to lessonIntroScheme.generated.ts, which the
            intro loads lazily; the row here keeps only the height to reserve.
            A lesson with no guide reaction (Unit 13, energy diagrams) falls
            back to the drawing on one of its own questions (mcqVisualFor),
            first-meeting questions first.

Every lesson on the path must have a block, and no block may name a lesson
that is not on the path; the script stops otherwise.

The table is words, checked by hand; the only chemistry here is the picture,
which comes from RDKit drawings and is re-parsed with RDKit.

Run:  PYTHONIOENCODING=utf-8 python scripts/gen_lesson_intro.py
      (add --no-dump to reuse the last dump)
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DUMP = REPO / "scripts" / "__pycache__" / "lesson_intro_sources.json"
OUT = REPO / "src" / "game" / "content" / "intro" / "lessonIntro.generated.ts"
GLOSSARY = REPO / "src" / "game" / "content" / "intro" / "keepInMind.ts"
TABLE = REPO / "src" / "game" / "content" / "intro" / "lessonIntroTable.md"
SCHEME_OUT = REPO / "src" / "game" / "content" / "intro" / "lessonIntroScheme.generated.ts"
GUIDES = REPO / "src" / "game" / "guide"

# The intro picture's box on a 390 phone: 390 less the stage gutters and the card's padding.
PIC_WIDTH = 330
# The tallest the drawing may be at 390, in px, so the screen still fits 844 with a chip open.
PIC_HEIGHT = 92
# Largest and smallest scale (guide units to px; one bond is 24 units, so 1.0 is a 24px bond).
SCALE_MAX = 1.0
SCALE_MIN = 0.5

# Relevance rules, read against the lesson TITLE (and blurb where noted).
# A chip a lesson must carry: (pattern, chip).
REQUIRE = [
    (r"pKa|acidity|the acid is an acid", "acidity"),
    (r"basicity", "basicity"),
    (r"(?<!ep)oxidation|oxidi[sz]|oxidative|reduc", "oxidation"),
    (r"naming", "functional-groups"),
]
# Same, but the pattern may match the blurb too.
REQUIRE_BLURB = [
    (r"radical|\bNBS\b", "radical"),
]
# Same, read against the lesson's own learn and how lines.
REQUIRE_TEXT = [
    (r"syn|anti", "stereochemistry"),  # its refresher names syn and anti
]
# A chip a lesson must not carry because its own learn or how lines contradict it.
FORBID_TEXT = [
    (r"no carbocation", "carbocation"),
]
# A chip a lesson must not carry, because the lesson contradicts it.
FORBID = [
    (r"anion|enolate", "carbocation"),  # the alkyl trend flips for anions
    (r"\bbas(e|ic)\b", "acid-catalysis"),  # a lesson run in base
    (r"naming", "carbanion"),
    (r"naming", "carbocation"),
]

# Concept id -> glossary ids it leans on (weight 3 each).
CONCEPT_KEEP = {
    "ewg_edg_rubric": ["ewg-edg", "resonance"],
    "resonance_delocalisation": ["resonance"],
    "oxidation_state_ladder": ["oxidation"],
    "pka_keq_viability": ["acidity"],
    "conjugate_base_stability_argument": ["acidity", "electronegativity"],
    "amines": ["basicity", "nucleophile"],
    "aldol_and_claisen": ["acidity", "carbonyl"],
    "nucleophilic_acyl_substitution": ["leaving-group", "carbonyl"],
    "acyl_reactivity_ladder": ["leaving-group", "resonance"],
    "kinetic_vs_thermodynamic_control": ["kinetic-thermo"],
    "carbocation_rearrangement": ["carbocation"],
    "carbanion_stability": ["carbanion", "resonance"],
    "nucleophilic_addition_carbon": ["carbonyl", "nucleophile"],
    "nucleophilic_addition_oxygen": ["carbonyl", "acid-catalysis"],
    "nucleophilic_addition_nitrogen": ["carbonyl", "acid-catalysis"],
    "alpha_alkylation": ["acidity", "sn2-e2"],
    "enols_and_enolates": ["acidity", "resonance"],
    "carbonyl_chemistry": ["carbonyl", "electronegativity"],
    "conjugate_addition": ["conjugation", "carbonyl"],
    "eas_directing_effects": ["ewg-edg", "resonance"],
    "aromaticity": ["aromaticity"],
    "anti_addition_geometry": ["stereochemistry"],
    "syn_addition_geometry": ["stereochemistry"],
    "prochirality_re_si": ["stereochemistry", "carbonyl"],
    "diels_alder_geometry": ["stereochemistry", "conjugation"],
    "spectroscopy_nmr": ["symmetry", "electronegativity"],
    "spectroscopy_ir": ["electronegativity"],
    "diazonium_chemistry": ["leaving-group", "ewg-edg"],
    "substitution_and_elimination": ["sn2-e2", "leaving-group"],
    "radical_stability": ["resonance"],
    "carboxylic_acids": ["acidity", "resonance"],
    "structure_determination": ["symmetry"],
    "degrees_of_unsaturation": [],
    "multistep_synthesis": [],
    "protecting_group_strategy": [],
    "structure_and_bonding": [],
    "iupac_nomenclature": [],
}

# Words in a lesson's own text that point at a glossary idea (weight 1 per hit, capped).
KEEP_WORDS = {
    "stereochemistry": r"\b(stereo\w*|wedge|dash|cis|trans|syn|anti|inversion|retention|enantiomer\w*|diastereomer\w*|chiral\w*|face)\b",
    "ewg-edg": r"\b(withdraw\w*|donat\w*|donor\w*|EWG|EDG|activat\w*|deactivat\w*)\b",
    "resonance": r"\b(resonance|delocali[sz]\w*|contributor\w*)\b",
    "electronegativity": r"\b(electronegativ\w*|polar|partly positive|pulls)\b",
    "sterics": r"\b(steric\w*|bulky|hindered|crowded|less substituted)\b",
    "carbocation": r"(carbocation\w*|C⁺|cation\b|\bshift\w*)",
    "carbanion": r"\b(carbanion\w*|negative charge|carbon anion)\b",
    "acidity": r"\b(pKa|acidic|acidity|conjugate base)\b",
    "basicity": r"\b(basicity|weaker base|stronger base|lone pair)\b",
    "leaving-group": r"\b(leaving group|leaves|tosylate|mesylate)\b",
    "nucleophile": r"\b(nucleophil\w*|electrophil\w*)\b",
    "carbonyl": r"(C=O|\bcarbonyl\b)",
    "aromaticity": r"\b(aromatic\w*|benzene|4n\s*\+\s*2|Hückel)\b",
    "arrows": r"\b(arrow\w*|mechanism)\b",
    "kinetic-thermo": r"\b(kinetic\w*|thermodynamic\w*)\b",
    "oxidation": r"\b(oxidi[sz]\w*|oxidation|reduc\w*)\b",
    "acid-catalysis": r"(H⁺|H₃O⁺|\bprotonat\w*|\bacid catal\w*)",
    "conjugation": r"\b(conjugat\w*|enone|diene\w*)\b",
    "sn2-e2": r"\b(SN2|E2|backside|back of)\b",
    "symmetry": r"\b(symmetr\w*|equivalent|signals?)\b",
}

# A row that still has fewer than two keep ideas borrows its unit's, then these.
FALLBACK_KEEP = ["electronegativity", "resonance", "nucleophile"]

# A row that still has fewer than two keep ideas borrows its unit's.
UNIT_KEEP = {
    "u1": ["resonance", "carbocation"],
    "u2": ["resonance", "electronegativity"],
    "u3": ["ewg-edg", "resonance"],
    "u4": ["ewg-edg", "resonance"],
    "u5": ["leaving-group", "carbocation"],
    "u6": ["symmetry", "electronegativity"],
    "u7": ["carbonyl", "nucleophile"],
    "u8": ["leaving-group", "carbonyl"],
    "u9": ["acidity", "carbonyl"],
    "u10": ["basicity", "nucleophile"],
    "u11": ["acidity", "resonance"],
    "u12": ["conjugation", "stereochemistry"],
    "u13": ["carbonyl", "stereochemistry"],
    "u14": ["acidity", "carbonyl"],
    "u15": ["electronegativity", "acidity"],
}

def run_dump() -> None:
    done = subprocess.run(
        "npx vitest run --config scripts/lesson_intro.vitest.config.ts",
        cwd=REPO, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if done.returncode != 0 or not DUMP.exists():
        sys.exit(f"dump failed:\n{done.stdout[-2000:]}\n{done.stderr[-2000:]}")


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("**", "")).strip()


def read_table(glossary: set[str]) -> dict[str, dict]:
    """The reviewed table: '## <id> · <title>' then '- learn:', '- how:', '- keep:' lines."""
    rows: dict[str, dict] = {}
    current = None
    for n, line in enumerate(TABLE.read_text(encoding="utf-8").splitlines(), 1):
        head = re.match(r"^## (\S+) · ", line)
        if head:
            current = head.group(1)
            if current in rows:
                sys.exit(f"table line {n}: {current} twice")
            rows[current] = {}
            continue
        field = re.match(r"^- (learn|how|keep): (.+)$", line)
        if field and current:
            rows[current][field.group(1)] = field.group(2).strip()
    out = {}
    errors = []
    for lid, row in rows.items():
        if "learn" not in row or "how" not in row:
            sys.exit(f"table: {lid} needs both learn and how")
        learn = [x.strip() for x in row["learn"].split("|")]
        how = row["how"]
        problems = []
        if not 2 <= len(learn) <= 3 or len(set(learn)) != len(learn):
            problems.append("learn needs 2 or 3 distinct items (r3: three lines so the picture fits)")
        problems += [f"learn item over 60: {x}" for x in learn if len(x) > 60]
        if len(how) > 160:
            problems.append(f"how over 160 ({len(how)})")
        for text in [*learn, how]:
            if "—" in text or "–" in text.replace("Diels–Alder", ""):
                problems.append(f"dash in: {text}")
        for sentence in re.split(r"(?<=[.;])\s+", how):
            if len(sentence.split()) > 20:
                problems.append(f"sentence over 20 words: {sentence}")
        keep = [k.strip() for k in row["keep"].split(",")] if "keep" in row else None
        if keep is not None:
            unknown = [k for k in keep if k not in glossary]
            if unknown:
                problems.append(f"keep ids not in keepInMind.ts: {unknown}")
        if problems:
            errors.append(f"table: {lid}: " + "; ".join(problems))
        out[lid] = {"learn": learn, "how": how, "keep": keep}
    if errors:
        sys.exit("\n".join(errors))
    return out


def apply_rules(lid: str, title: str, blurb: str, keep: list[str], written: bool, said: str = "") -> list[str]:
    """Add the chips a lesson must carry and drop the ones that contradict it.
    A hand-written keep line that breaks a rule stops the script instead.
    `said` is the lesson's own learn and how lines."""
    need = [chip for pattern, chip in REQUIRE if re.search(pattern, title, re.I)]
    need += [chip for pattern, chip in REQUIRE_BLURB if re.search(pattern, f"{title} {blurb}", re.I)]
    need += [chip for pattern, chip in REQUIRE_TEXT if re.search(pattern, said, re.I)]
    banned = {chip for pattern, chip in FORBID if re.search(pattern, title, re.I)}
    banned |= {chip for pattern, chip in FORBID_TEXT if re.search(pattern, said, re.I)}
    if written:
        missing = [c for c in need if c not in keep]
        bad = [c for c in keep if c in banned]
        if missing or bad:
            sys.exit(f"table: {lid} keep breaks a relevance rule (missing {missing}, contradicts {bad})")
        return keep
    out = [c for c in dict.fromkeys([*need, *keep]) if c not in banned]
    return out[:3]


def keep_for(lesson: dict, unit: str) -> list[str]:
    """Scored keep chips, for a lesson whose table block has no keep line."""
    text = " ".join([lesson["blurb"], *lesson["texts"]])
    score: Counter[str] = Counter()
    for concept in lesson["concepts"]:
        for gid in CONCEPT_KEEP.get(concept, []):
            score[gid] += 3
    for gid, pattern in KEEP_WORDS.items():
        hits = len(re.findall(pattern, text, re.I))
        score[gid] += min(hits, 4)
    picked = [gid for gid, value in sorted(score.items(), key=lambda kv: (-kv[1], kv[0])) if value >= 4][:3]
    for gid in [*UNIT_KEEP.get(unit, []), *FALLBACK_KEEP]:
        if len(picked) >= 2:
            break
        if gid not in picked:
            picked.append(gid)
    return picked


def load_guides() -> dict[str, dict]:
    """Every unit guide's example, by lesson id (the generated *Guide.figures.ts files are JSON after the '=')."""
    examples: dict[str, dict] = {}
    for path in sorted(GUIDES.glob("u*Guide.figures.ts")):
        text = path.read_text(encoding="utf-8")
        found = re.search(r"Record<string, GuideExample>> = (\{.*\});\s*$", text, re.S)
        if not found:
            sys.exit(f"cannot read {path.name}")
        examples.update(json.loads(found.group(1)))
    return examples


# Lessons whose guide row was too wide for the phone, reported at the end.
NARROW: list[str] = []

# Width in px each non-structure part takes in the row (the arrow grows with its reagent text).
OP_WIDTH = {"plus": 18, "resonance": 40, "beats": 22}


def arrow_width(panel: dict) -> int:
    longest = max(len(panel.get("over", "")), len(panel.get("under", "") or ""))
    return min(84, max(44, 7 * longest + 12))  # IntroScheme.tsx caps the arrow at 84px and wraps its text


def guide_rows(example: dict) -> list[list[dict]]:
    """The guide example split at its 'break' panels into rows."""
    rows: list[list[dict]] = [[]]
    for panel in example["panels"]:
        if panel["kind"] == "break":
            rows.append([])
        else:
            rows[-1].append(panel)
    return [row for row in rows if row]


def canon(smiles: str) -> str:
    from rdkit import Chem
    mol = Chem.MolFromSmiles(smiles)
    return Chem.MolToSmiles(mol) if mol is not None else smiles


def chained_rows(rows: list[list[dict]]) -> list[list[dict]]:
    """The first row and every row after it that starts from the row before's product.

    A row chains when it is one structure (the last structure of the row before,
    same canonical SMILES), one arrow, then its products. A row that adds a second
    reactant before its arrow, or starts from something else, ends the chain.
    Critic r3: a named two-step lesson (Hofmann, Curtius, Robinson, malonic) has to
    show the step it is named for, not stop at the intermediate."""
    chain = [rows[0]]
    for row in rows[1:]:
        before = [panel for panel in chain[-1] if panel["kind"] == "mol"]
        if len(row) < 3 or row[0]["kind"] != "mol" or row[1]["kind"] != "arrow" or not before:
            break
        if canon(row[0]["smiles"]) != canon(before[-1]["smiles"]):
            break
        chain.append(row)
    return chain


def row_scale(row: list[dict]) -> float:
    """The one scale that fits the row into the 390 phone's picture box."""
    mols = [panel for panel in row if panel["kind"] == "mol"]
    width = sum(panel["figure"]["w"] for panel in mols)
    height = max(panel["figure"]["h"] for panel in mols)
    ops = sum(arrow_width(panel) if panel["kind"] == "arrow" else OP_WIDTH.get(panel["kind"], 0) for panel in row)
    ops += 6 * (len(row) - 1)  # the gaps
    return min(SCALE_MAX, (PIC_WIDTH - ops) / width, PIC_HEIGHT / height)


# The whole chain with its intermediate is drawn only when it stays this large;
# below it the intermediate is dropped so start and final product read.
SCALE_FULL_CHAIN = 0.6
MAX_ARROWS = 2

# Lessons whose picture must reach the named reaction's product (critic r3),
# checked with RDKit on the drawn final product: (SMARTS that must match, SMARTS that must not).
PRODUCT_CHECKS = {
    "u10-hofmann-e": ("[CX3]=[CX3]", "[#7]"),
    "u10-curtius": ("N=C=O", "[N-]=[N+]"),
    "u9-robinson": ("O=C1C=CCCC1", None),
    "u9-malonic": ("[CX4][CX3](=O)[OX2H1]", "C(=O)[CX4]C(=O)"),
    "u9-acetoacetic": ("[CH3]C(=O)[CX4]", "C(=O)[CX4]C(=O)"),
    "u10-cope": ("[CX3]=[CX3]", "[#7]"),
    "u10-gabriel": ("[NX3H2][CX4]", None),
    "u10-azide": ("[NX3H2][CX4]", "N=[N+]"),
    "u7-acetal": ("[CX4](O[CH3])O[CH3]", "[OX2H1]"),
    "u9-stork": ("[CH3][CX4]C(=O)", "[#7]"),
}


def check_product(lid: str, row: list[dict]) -> None:
    from rdkit import Chem
    if lid not in PRODUCT_CHECKS:
        return
    last_arrow = max(at for at, panel in enumerate(row) if panel["kind"] == "arrow")
    products = [panel for panel in row[last_arrow + 1:] if panel["kind"] == "mol"]
    must, must_not = PRODUCT_CHECKS[lid]
    mol = Chem.MolFromSmiles(products[0]["smiles"])
    if not mol.HasSubstructMatch(Chem.MolFromSmarts(must)):
        sys.exit(f"{lid}: drawn product {products[0]['smiles']} lacks {must}")
    if must_not and mol.HasSubstructMatch(Chem.MolFromSmarts(must_not)):
        sys.exit(f"{lid}: drawn product {products[0]['smiles']} still has {must_not}")


def guide_scheme(lid: str, example: dict) -> dict | None:
    """The lesson's guide example as one row, fitted to the phone. None when it draws no structure.

    A chained example (each row starts from the row before's product) is drawn
    whole: start, arrow, intermediate, arrow, final product. When that is too
    wide for the phone the intermediate goes: start, arrow 1, arrow 2, final
    product. Only when even that fails does the first row alone stand in."""
    from rdkit import Chem  # only the picture needs RDKit

    rows = guide_rows(example)
    if not rows:
        return None
    first = rows[0]
    if any(panel["kind"] not in ("mol", "arrow", "plus", "resonance", "beats") for panel in first):
        return None
    if not any(panel["kind"] == "mol" for panel in first):
        return None
    for row in rows:
        for panel in row:
            if panel["kind"] == "mol" and Chem.MolFromSmiles(panel["smiles"]) is None:
                sys.exit(f"{lid}: RDKit cannot parse the guide SMILES {panel['smiles']}")

    candidates: list[tuple[list[dict], float]] = []
    chain = chained_rows(rows)
    if len(chain) > 1 and all(panel["kind"] in ("mol", "arrow", "plus") for row in chain for panel in row):
        full = list(chain[0]) + [panel for row in chain[1:] for panel in row[1:]]
        # The start and its reagents, then every arrow, then the last row's products.
        collapsed = [panel for panel in chain[0] if panel is not chain[0][-1]]
        while collapsed and collapsed[-1]["kind"] != "arrow":
            collapsed.pop()
        collapsed += [row[1] for row in chain[1:]] + chain[-1][2:]
        for row, floor in ((full, SCALE_FULL_CHAIN), (collapsed, SCALE_MIN)):
            if sum(panel["kind"] == "arrow" for panel in row) <= MAX_ARROWS:
                candidates.append((row, floor))
    candidates.append((first, SCALE_MIN))

    row = None
    scale = 0.0
    for option, floor in candidates:
        scale = row_scale(option)
        if scale >= floor:
            row = option
            break
    if row is None:
        # Too wide to read at 390 (a bond under 12px): the lesson's own question drawing stands in.
        NARROW.append(f"{lid} ({scale:.2f})")
        return None
    if len(chain) > 1 and row is first:
        CUT_SHORT.append(lid)
    if any(panel["kind"] == "arrow" for panel in row):
        check_product(lid, row)
    height = max(panel["figure"]["h"] for panel in row if panel["kind"] == "mol")
    scale = int(scale * 100) / 100
    parts = []
    for panel in row:
        if panel["kind"] == "mol":
            parts.append({"k": "mol", "f": panel["figure"], "smi": canon(panel["smiles"])})
        elif panel["kind"] == "arrow":
            part = {"k": "arrow", "over": panel["over"]}
            if panel.get("under"):
                part["under"] = panel["under"]
            parts.append(part)
        else:
            parts.append({"k": panel["kind"]})
    return {"s": scale, "h": round(height * scale), "caption": example["caption"], "parts": parts}


# Chained examples that still had to stop at the first row (reported at the end).
CUT_SHORT: list[str] = []


def write_schemes(schemes: dict[str, dict]) -> None:
    lines = [
        "/**",
        " * GENERATED by scripts/gen_lesson_intro.py. Do not edit by hand.",
        " * The picture at the top of each lesson's intro: the lesson's guide example",
        " * as one row, a chained two-step example to its final product (drawn with",
        " * RDKit by scripts/guide_uN.py, products checked",
        " * against the unit's pool), re-parsed with RDKit and fitted to a 390px phone.",
        " * `s` is the one scale for every structure in the row (guide units to px),",
        " * `h` the drawing's height at that scale. Loaded lazily by beats/IntroScheme.tsx.",
        " */",
        'import type { GuideFigure } from "../../guide/types";',
        "",
        "export type IntroPart =",
        '  | { readonly k: "mol"; readonly f: GuideFigure; readonly smi: string }',
        '  | { readonly k: "arrow"; readonly over: string; readonly under?: string }',
        '  | { readonly k: "plus" | "resonance" | "beats" };',
        "",
        "export interface IntroScheme {",
        "  readonly s: number;",
        "  readonly h: number;",
        "  readonly caption: string;",
        "  readonly parts: readonly IntroPart[];",
        "}",
        "",
        "export const LESSON_INTRO_SCHEME: Readonly<Record<string, IntroScheme>> = {",
    ]
    for lid, scheme in schemes.items():
        lines.append(f"  {ts_string(lid)}: {json.dumps(scheme, ensure_ascii=False, separators=(',', ':'))},")
    lines.append("};")
    SCHEME_OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")


def ts_string(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def main() -> None:
    if "--no-dump" not in sys.argv:
        run_dump()
    data = json.loads(DUMP.read_text(encoding="utf-8"))
    glossary = set(re.findall(r'^  "?([a-z0-9-]+)"?: \{', GLOSSARY.read_text(encoding="utf-8"), re.M))
    table = read_table(glossary)
    on_path = {lesson["id"] for unit in data["units"] for lesson in unit["lessons"]}
    missing = sorted(on_path - table.keys())
    extra = sorted(table.keys() - on_path)
    if missing or extra:
        sys.exit(f"table out of step with the path: missing {missing}, not on the path {extra}")
    lines = [
        "/**",
        " * GENERATED by scripts/gen_lesson_intro.py from the reviewed table",
        " * content/intro/lessonIntroTable.md and each lesson's own content.",
        " * Do not edit by hand: edit the table (or the script) and rerun",
        " *   PYTHONIOENCODING=utf-8 python scripts/gen_lesson_intro.py",
        " * The intro screen every Orgo II lesson opens on (beats/LessonPreview.tsx).",
        " * learn: \"Today you'll learn\"; how: \"How it works\"; keep: ids in keepInMind.ts.",
        " */",
        'import type { KeepId } from "./keepInMind";',
        "",
        "/**",
        " * pic: the picture at the top. { h } is a guide scheme in lessonIntroScheme.generated.ts",
        " * (loaded lazily; h is the px height to hold for it), { beat } the drawing on one of the",
        " * lesson's own questions (mcqVisualFor), null for none.",
        " */",
        "export type LessonIntroPic = { readonly h: number } | { readonly beat: string } | null;",
        "",
        "export interface LessonIntroRow {",
        "  readonly learn: readonly string[];",
        "  readonly how: string;",
        "  readonly keep: readonly KeepId[];",
        "  readonly pic: LessonIntroPic;",
        "}",
        "",
        "export const LESSON_INTRO: Readonly<Record<string, LessonIntroRow>> = {",
    ]
    guides = load_guides()
    schemes: dict[str, dict] = {}
    count = 0
    for unit in data["units"]:
        for lesson in unit["lessons"]:
            written = table[lesson["id"]]
            keep = written["keep"] if written["keep"] is not None else keep_for(lesson, unit["id"])
            said = " ".join([*written["learn"], written["how"]])
            keep = apply_rules(lesson["id"], clean(lesson["title"]), clean(lesson["blurb"] or ""), keep, written["keep"] is not None, said)
            if not 2 <= len(keep) <= 3 or len(set(keep)) != len(keep):
                sys.exit(f"{lesson['id']}: needs 2 or 3 distinct keep chips, has {keep}")
            row = {"learn": written["learn"], "how": written["how"], "keep": keep}
            count += 1
            lines.append(f"  {ts_string(lesson['id'])}: {{")
            lines.append("    learn: [" + ", ".join(ts_string(x) for x in row["learn"]) + "],")
            lines.append(f"    how: {ts_string(row['how'])},")
            lines.append("    keep: [" + ", ".join(ts_string(x) for x in row["keep"]) + "],")
            scheme = guide_scheme(lesson["id"], guides[lesson["id"]]) if lesson["id"] in guides else None
            if scheme is not None:
                schemes[lesson["id"]] = scheme
                lines.append(f"    pic: {{ h: {scheme['h']} }},")
            elif lesson.get("visuals"):
                lines.append(f"    pic: {{ beat: {ts_string(lesson['visuals'][0]['id'])} }},")
            else:
                lines.append("    pic: null,")
            lines.append("  },")
    lines.append("};")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    write_schemes(schemes)
    if NARROW:
        print("guide row too wide, question drawing used instead: " + ", ".join(NARROW))
    if CUT_SHORT:
        print("chained example too wide, first row only: " + ", ".join(CUT_SHORT))
    print(f"wrote {OUT.relative_to(REPO)}: {count} lessons; {SCHEME_OUT.relative_to(REPO)}: {len(schemes)} schemes")


if __name__ == "__main__":
    main()
