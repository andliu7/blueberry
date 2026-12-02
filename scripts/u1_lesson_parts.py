"""
Write src/game/content/u1/lessonParts.ts: the four-part shape of each Unit 1
lesson (Starter, Learn, Practice, Wrap). Design: documentation/designs/lesson-parts.md.

NO NEW CHEMISTRY IS MADE HERE. Every takeaway, hint 2 and key word is backed by
words copied from the lesson's own questions, explanations or explainer cards,
and this script REFUSES a row whose quote it cannot find. What a person wrote
in ROWS below is: which idea each question tests (a tag, not chemistry), which
questions open the lesson, where-to-look hints that point at the picture, and
the takeaway sentence with the quotes that back it.

Every row ships placeholder: true. The owner signs each takeaway before that
comes off (owner decision 14).

How it reads the game's content: it runs scripts/u1_lesson_sources.dump.ts
under vitest, which writes scripts/__pycache__/u1_lesson_sources.json (every
Unit 1 question with its options, right answer and explanation, each lesson's
priming row and explainer cards, and the path order).

A row is REFUSED (the lesson then plays as it did before, and the reason is
written to U1_PARTS_REFUSED) when:
  - a quote is not in its source, or a starter source is not an MCQ of the lesson
  - the takeaway's question has no generated drawing
  - the takeaway is over 20 words, joins two rules, uses a term that is not one
    of its key words, or says "always" or "never"
  - a hint holds the right option's text, or does not say where to look
  - Practice has fewer than 2 x clearAt questions the Starter did not use, or
    fewer than 2 ideas, or (a hard drawing lesson) no drawing, or no quick
    question on the takeaway's idea
  - a question has no idea tag, or a tag names a question the lesson lacks
  - an explanation says "pKa" and its prompt shows no value

NOT BUILT YET (reported at the end of a run, never silently skipped): the
per-stage-quiz check that every takeaway idea has a quiz question. Quiz
questions carry no idea tags to check against.

Run from the repo root:  python scripts/u1_lesson_parts.py
     skip the dump step:  python scripts/u1_lesson_parts.py --no-dump
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DUMP = REPO / "scripts" / "__pycache__" / "u1_lesson_sources.json"
OUT = REPO / "src" / "game" / "content" / "u1" / "lessonParts.ts"

CLEAR_AT = {"simple": 2, "hard": 3}
STARTER_STEPS = {"simple": 2, "hard": 3}

# Terms a takeaway may use only when a key word card defines them (TEXT-RULES rule 3).
TERMS = ("HOMO", "LUMO", "MO", "MOs", "TS", "endo", "exo", "ψ", "s character", "suprafacial", "hyperconjugation", "regioisomer")
# TEXT-RULES rule 17, the words a hint or takeaway written here could slip in.
BANNED = ("simply", "just", "obviously", "clearly", "easy", "of course", "as you know", "crucial", "essentially", "remember that", "careful")
STOP = {"this", "that", "with", "from", "then", "each", "pick", "find", "look", "choose", "name", "which", "what", "they", "them", "their", "have", "does", "into", "onto", "when", "where", "there", "here", "more", "most", "than", "only", "both", "these", "those", "your", "next", "over", "under", "about"}

# The lessons the design names as playable, with its Level column. A lesson
# with no row in ROWS is reported with what it is short of.
LEVELS = {
    "u1-allylic": "simple", "u1-rank-cation": "hard", "u1-rank-anion": "hard", "u1-rank-radical": "hard",
    "u1-12v14": "hard", "u1-kvt": "hard", "u1-energy-diagram": "simple", "u1-hx-dienes": "hard", "u1-x2": "hard",
    "u1-nbs": "simple", "u1-nbs-practice": "hard", "u1-mo": "hard", "u1-da": "simple", "u1-dienes": "simple",
    "u1-dienophiles": "hard", "u1-da-predict": "hard", "u1-da-stereo": "hard", "u1-da-3d": "hard",
}

# ---------------------------------------------------------------------------
# The rows. `ideas` is (label, [question ids that test it]). `starter` is
# (question id, hint 1: where to look). Hint 2 is chosen by the script from the
# question's own explanation. `prior` is "<earlier lesson>#<its priming idea>".
# ---------------------------------------------------------------------------

ROWS: dict[str, dict] = {
    "u1-allylic": dict(
        takeaway=dict(
            text="A charge next to a C=C is shared by two carbons, as one blend of both contributors.",
            idea=1,
            sources=["u1-allylic-moves", "u1-allylic-where"],
            quotes=["It is one blend of all of them", "the two END carbons share the charge"],
        ),
        ideas=[
            ("A charge next to a C=C", ["u1-allylic-pick", "u1-allylic-plus-carbon", "u1-allylic-draw-cation"]),
            ("Two contributors", ["u1-allylic-where", "u1-allylic-where-c4"]),
            ("Where electrons are drawn", ["u1-allylic-moves"]),
        ],
        starter=[
            ("u1-allylic-pick", "Look at each drawing. Find the + and count the bonds from it to the C=C."),
            ("u1-allylic-moves", "Look at the two drawings. Find what sits in the same place in both."),
        ],
    ),
    "u1-rank-cation": dict(
        takeaway=dict(
            text="Resonance is worth about one extra carbon of substitution, so 1° allylic sits near 2° alkyl.",
            idea=2,
            sources=["u1-cat-tbu-vs-allyl"],
            quotes=["Resonance is worth about one extra carbon of substitution, so 1° allylic sits near 2° alkyl"],
        ),
        ideas=[
            ("Each carbon on C⁺", ["u1-cat-hyperconj", "u1-cat-ladder-alkyl", "u1-cat-draw-protonate"]),
            ("Resonance", ["u1-cat-pentadienyl", "u1-cat-major", "u1-cat-ladder-allylic", "u1-cat-vinyl"]),
            ("Score both effects", ["u1-cat-allyl-vs-2", "u1-cat-3allyl-vs-3", "u1-cat-count-both", "u1-cat-tbu-vs-allyl", "u1-cat-middle-methyl", "u1-cat-ladder-ring"]),
        ],
        prior="u1-allylic#1",
        starter=[
            ("u1-cat-pentadienyl", "Look at the + and the C=C bonds beside it. Find every carbon the + can move to."),
            ("u1-cat-allyl-vs-2", "Look at the carbon with the + in each cation. Find the one with a C=C next door."),
            ("u1-cat-tbu-vs-allyl", "Look at each charged carbon. Count the carbons bonded to it, then look for a C=C next door."),
        ],
    ),
    "u1-rank-anion": dict(
        takeaway=dict(
            text="For a carbanion the alkyl trend flips to methyl > 1° > 2° > 3°.",
            idea=0,
            sources=["u1-ani-flip"],
            quotes=["For a carbanion the alkyl trend flips to methyl > 1° > 2° > 3°"],
        ),
        ideas=[
            ("Alkyl groups donate density", ["u1-ani-why-alkyl", "u1-ani-flip", "u1-ani-vs-cation", "u1-ani-least", "u1-ani-ladder-alkyl"]),
            ("Resonance still helps", ["u1-ani-major", "u1-ani-allyl-vs-methyl", "u1-ani-ladder-res", "u1-ani-ring", "u1-ani-draw-pentene"]),
            ("More s character", ["u1-ani-why-sp", "u1-ani-sp2-sp3", "u1-ani-ladder-s"]),
        ],
        starter=[
            ("u1-ani-why-alkyl", "Look at the carbon with the lone pair. Find how full it already is."),
            ("u1-ani-allyl-vs-methyl", "Look at the carbon with the lone pair in each anion. Find the one with a C=C next door."),
            ("u1-ani-flip", "Look at the carbon with the lone pair in each anion. Count the alkyl groups on it."),
        ],
    ),
    "u1-rank-radical": dict(
        takeaway=dict(
            text="For radicals, allylic and benzylic resonance beats substitution, so a benzylic radical is more stable than a 3° alkyl one.",
            idea=2,
            sources=["u1-rad-benzyl-vs-3"],
            quotes=["For radicals, allylic and benzylic resonance beats substitution, so a benzylic radical is more stable than a 3° alkyl one"],
        ),
        ideas=[
            ("The cation trend, 3° best", ["u1-rad-trend", "u1-rad-why", "u1-rad-alkyl", "u1-rad-least", "u1-rad-draw-bromination"]),
            ("Allylic and benzylic resonance", ["u1-rad-allyl", "u1-rad-benzyl", "u1-rad-major", "u1-rad-ring-h"]),
            ("Even a 3° alkyl radical", ["u1-rad-vs-cation", "u1-rad-allylic-vs-tbu", "u1-rad-benzyl-vs-3", "u1-rad-ring"]),
        ],
        starter=[
            ("u1-rad-trend", "Look at the radical carbon. Find how many electrons sit around it."),
            ("u1-rad-allyl", "Look at each radical carbon. Find the one with a C=C next door."),
            ("u1-rad-benzyl-vs-3", "Look at each radical carbon. Find what sits right next to it."),
        ],
    ),
    "u1-kvt": dict(
        takeaway=dict(
            text="When the reaction is warm and reversible, the more stable product takes over.",
            idea=2,
            sources=["mcq-kvt-statement", "u1-kvt-define-conditions"],
            quotes=["It is the more stable of the two", "It takes over when the reaction is warm and reversible"],
        ),
        ideas=[
            ("The kinetic product", ["u1-kvt-define-kinetic", "u1-kvt-read-both"]),
            ("Cold", ["mcq-kvt-cold"]),
            ("Warm and reversible", ["u1-kvt-define-conditions", "mcq-kvt-warm", "mcq-kvt-statement", "u1-kvt-settle", "u1-kvt-back-easy", "u1-kvt-draw-warm"]),
        ],
        starter=[
            ("u1-kvt-define-kinetic", "Look at the three options. Find the one about how fast a product forms."),
            ("mcq-kvt-cold", "Look at the temperature. Find which product has time to form when nothing goes back."),
            ("mcq-kvt-statement", "Look at the C=C in the 1,4 product. Count the carbons on it."),
        ],
    ),
    "u1-energy-diagram": dict(
        takeaway=dict(
            text="On an energy diagram, the lower hump forms its product faster.",
            idea=0,
            sources=["u1-ed-faster"],
            quotes=["the lower hump forms its product faster"],
        ),
        ideas=[
            ("Hump height", ["u1-ed-faster", "u1-ed-gap", "u1-ed-equal-ts"]),
            ("Well depth", ["u1-ed-stable", "u1-ed-uphill", "u1-ed-equal-depth", "u1-ed-disagree"]),
            ("The lower hump", ["u1-ed-cold", "u1-ed-switch", "u1-ed-draw-cold"]),
            ("The deeper well", ["u1-ed-warm", "u1-ed-both", "u1-ed-goes-back"]),
        ],
        prior="u1-kvt#0",
        starter=[
            ("u1-ed-stable", "Look at where each product line ends. Find the lower one."),
            ("u1-ed-faster", "Look at the two humps. Find the one that is a shorter climb from the start."),
        ],
    ),
    "u1-hx-dienes": dict(
        making=True,
        takeaway=dict(
            text="When HX adds to a diene, protonate the end carbon that leaves the best allylic cation.",
            idea=0,
            sources=["u1-hx-isoprene-site"],
            quotes=["Protonate the end carbon that leaves the best allylic cation"],
        ),
        ideas=[
            ("The best allylic cation", ["u1-hx-isoprene-site", "u1-hx-pentadiene-site", "u1-hx-pentadiene"]),
            ("The 1,2 product", ["u1-hx-label-kinetic", "u1-hx-mp2-cold", "u1-hx-dmb-cold", "u1-hx-hexadiene-cold", "u1-hx-draw-isoprene-cold"]),
            ("The more substituted alkene", ["u1-hx-label-thermo", "u1-hx-dmb-warm", "u1-hx-chd", "u1-hx-mp4-warm", "u1-hx-too-close"]),
        ],
        starter=[
            ("u1-hx-pentadiene-site", "Look at the two end carbons of the diene. Build the cation each one leaves."),
            ("u1-hx-label-kinetic", "Look at where the new H sits. Find the charged carbon right beside it."),
            ("u1-hx-isoprene-site", "Look at the two end carbons of the diene. Build the cation each one leaves."),
        ],
    ),
    "u1-x2": dict(
        making=True,
        takeaway=dict(
            text="When X₂ adds to a diene, one X goes on C1 and the charge is shared by C2 and C4.",
            idea=0,
            sources=["u1-x2-pick-14"],
            quotes=["One X goes on C1, which leaves the charge shared by C2 and C4"],
        ),
        ideas=[
            ("X on C1", ["u1-x2-why-14", "u1-x2-pick-14", "u1-x2-chd-14", "u1-x2-pentadiene-14", "u1-x2-two-equiv"]),
            ("The 1,2 dihalide", ["u1-x2-cold-cl", "u1-x2-isoprene-cold", "u1-x2-dmb-cold"]),
            ("The more substituted alkene", ["u1-x2-warm-br", "u1-x2-isoprene-warm", "u1-x2-dmb-warm", "u1-x2-chd-warm", "u1-x2-draw-warm"]),
        ],
        starter=[
            ("u1-x2-why-14", "Look at the cation after the first X adds. Find the carbons that carry the +."),
            ("u1-x2-cold-cl", "Look at the temperature. Find which product has time to form when nothing goes back."),
            ("u1-x2-pick-14", "Look at the numbered diene. Find C1 and C4."),
        ],
    ),
    "u1-nbs-practice": dict(
        making=True,
        takeaway=dict(
            text="With NBS, two products only appear when the allylic radical's two ends differ.",
            idea=3,
            sources=["u1-cd-nbsp-cyclohexene-count"],
            quotes=["Two products only appear when the radical's two ends differ"],
        ),
        ideas=[
            ("The allylic H", ["u1-cd-nbsp-hexene-site", "u1-cd-nbsp-mch-sites"]),
            ("An allylic radical", ["u1-cd-nbsp-abstractor", "u1-cd-nbsp-nbs-job", "u1-cd-nbsp-reagents"]),
            ("Either of its two ends", ["u1-cd-nbsp-hexene-shifted", "u1-cd-nbsp-butene2", "u1-cd-nbsp-methylenecyclohexane"]),
            ("The two ends differ", ["u1-cd-nbsp-cyclohexene-count", "u1-cd-nbsp-tetramethyl-count", "u1-cd-nbsp-cyclopentene", "u1-cd-nbsp-isobutylene", "u1-cd-nbs-draw-cyclopentene"]),
        ],
        starter=[
            ("u1-cd-nbsp-hexene-site", "Look at the C=C. Find the sp3 carbon bonded to it."),
            ("u1-cd-nbsp-hexene-shifted", "Look at the radical on C3. Find the other carbon it spreads to."),
            ("u1-cd-nbsp-cyclohexene-count", "Look at the circled carbons. Find whether the radical's two ends are the same."),
        ],
    ),
    "u1-mo": dict(
        takeaway=dict(
            text="Longer conjugation means a smaller HOMO to LUMO gap.",
            idea=3,
            sources=["u1-cd-mo-gap"],
            quotes=["Longer conjugation means a smaller HOMO to LUMO gap"],
        ),
        ideas=[
            ("n π MOs", ["u1-cd-mo-count", "u1-cd-mo-antibonding"]),
            ("ψk has k minus 1 nodes", ["u1-cd-mo-ethene-lumo", "u1-cd-mo-allyl-node", "u1-cd-mo-psi2-ends"]),
            ("The HOMO and LUMO", ["u1-cd-mo-bd-homo", "u1-cd-mo-bd-lumo", "u1-cd-mo-hex-homo", "u1-cd-mo-allyl-anion"]),
            ("The HOMO to LUMO gap", ["u1-cd-mo-gap", "u1-cd-mo-longest", "u1-cd-mo-isolated", "u1-cd-mo-draw-conjugated"]),
        ],
        keyWords=[
            ("MO", "n p orbitals make n pi molecular orbitals, called MOs.", "Butadiene has four p orbitals, so it has four MOs."),
            ("HOMO", "The highest filled MO is the HOMO.", "So the HOMO is ψ2 (one node) and the LUMO is ψ3 (two nodes)."),
            ("LUMO", "LUMO is the lowest empty MO.", "For butadiene that is ψ3, one step above the HOMO ψ2, because the four pi electrons stop at ψ2."),
        ],
        starter=[
            ("u1-cd-mo-count", "Look at the carbons in the pi system. Count their p orbitals."),
            ("u1-cd-mo-bd-homo", "Look at the ladder. Fill it from the lowest level, two electrons per level."),
            ("u1-cd-mo-gap", "Look at the highest filled level and the lowest empty one. Find the gap between them."),
        ],
    ),
    "u1-da-predict": dict(
        making=True,
        takeaway=dict(
            text="To draw a Diels-Alder product, join C1 to C6 and C4 to C5, with the new C=C at C2-C3.",
            idea=0,
            sources=["u1-cd-pred-acrolein", "u1-cd-pred-anhydride"],
            quotes=["The new bonds are C1-C6 and C4-C5, which leaves the new C=C at C2-C3", "at the diene's old C2-C3"],
        ),
        ideas=[
            ("C1-C6 and C4-C5", ["u1-cd-pred-acrolein", "u1-cd-pred-anhydride", "u1-cd-pred-dmb-acn", "u1-cd-pred-dmad"]),
            ("The old C2-C3", ["u1-cd-pred-which-bond", "u1-cd-pred-retro-cn", "u1-cd-pred-draw-diene"]),
            ("1,2 or 1,4 on the ring", ["u1-cd-pred-delta-minus", "u1-cd-pred-delta-plus", "u1-cd-pred-ortho-acrolein", "u1-cd-pred-para-ester", "u1-cd-pred-ortho-ome", "u1-cd-pred-para-ome", "u1-cd-pred-retro-para", "u1-cd-pred-retro-ortho", "u1-cd-pred-draw-para"]),
        ],
        starter=[
            ("u1-cd-pred-acrolein", "Look at the diene's two end carbons. Find the two new bonds they make to the dienophile."),
            ("u1-cd-pred-dmb-acn", "Look at the two diene carbons that carry a CH3. Find where they end up in the product."),
            ("u1-cd-pred-anhydride", "Look at the diene's middle bond, C2-C3. Find it in the new ring."),
        ],
    ),
    "u1-da-3d": dict(
        making=True,
        takeaway=dict(
            text="In a Diels-Alder, the ring keeps the dienophile's cis or trans relationship.",
            idea=0,
            sources=["u1-cd-3d-fumarate"],
            quotes=["the ring keeps the dienophile's cis or trans relationship"],
        ),
        ideas=[
            ("Cis or trans carries over", ["u1-cd-3d-maleate", "u1-cd-3d-fumarate", "u1-cd-3d-hexadiene", "u1-cd-3d-draw-fumarate"]),
            ("Endo or exo", ["u1-cd-3d-endo-where", "u1-cd-3d-exo-heat", "u1-cd-3d-fumarate-cp", "u1-cd-3d-junction"]),
            ("Fused or bridged", ["u1-cd-3d-fused", "u1-cd-3d-which-bridged"]),
            ("Meso or racemate", ["u1-cd-3d-cis-meso", "u1-cd-3d-trans-racemate", "u1-cd-3d-one-centre"]),
        ],
        starter=[
            ("u1-cd-3d-maleate", "Look at the two esters on the dienophile. Find which side of the C=C each one is on."),
            ("u1-cd-3d-fused", "Look at the two rings in the product. Count the atoms they share."),
            ("u1-cd-3d-fumarate", "Look at the two esters on the dienophile. Find whether they sit on the same side of the C=C."),
        ],
    ),
}


# ---------------------------------------------------------------------------
# Reading the dump
# ---------------------------------------------------------------------------


def load(no_dump: bool) -> dict:
    if not no_dump:
        done = subprocess.run("npx vitest run --config scripts/u1_lesson_sources.vitest.config.ts", cwd=REPO, shell=True, capture_output=True, text=True)
        if done.returncode != 0:
            print(done.stdout[-2000:])
            print(done.stderr[-2000:])
            raise SystemExit("REFUSED: could not read the lesson sources")
    return json.loads(DUMP.read_text(encoding="utf-8"))


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def words(text: str) -> list[str]:
    return [w for w in re.split(r"\s+", text.strip()) if w]


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9(])", text.strip()) if s.strip()]


def content_words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9°₂=+\-]{4,}", text.lower()) if w not in STOP}


def correct_option(entry: dict) -> dict | None:
    m = entry.get("mcq")
    if m is None:
        return None
    return next((o for o in m["options"] if o["id"] == m["correct"]), None)


def quotable(entry: dict) -> str:
    """The text a quote may be copied from: the explanation and the RIGHT option's words (beats/priming.ts quotableText)."""
    right = correct_option(entry)
    return " | ".join([entry.get("explanation") or "", (right or {}).get("text") or "", (right or {}).get("why") or ""])


def gives_away(hint: str, entry: dict) -> bool:
    """A hint may not hold the right option's text, word for word or as all of its content words."""
    right = correct_option(entry)
    if right is None:
        return False
    answer = right["text"]
    # A short label ("A", "C1") must match as a whole word, in its own case, or every "a" would trip it.
    if len(norm(answer)) <= 3:
        if re.search(rf"(?<![A-Za-z0-9]){re.escape(norm(answer))}(?![A-Za-z0-9])", hint):
            return True
    elif norm(answer).lower() in norm(hint).lower():
        return True
    need = content_words(answer)
    return len(need) >= 2 and need <= content_words(hint)


def lint(where: str, text: str, problems: list[str]) -> None:
    if "—" in text or ";" in text:
        problems.append(f"{where}: an em dash or semicolon")
    low = f" {text.lower()} "
    for bad in BANNED:
        if f" {bad} " in low:
            problems.append(f'{where}: uses "{bad}"')
    for s in sentences(text):
        if len(words(s)) > 20:
            problems.append(f"{where}: a sentence over 20 words")


def earlier_on_path(nodes: dict[str, dict], node: str) -> list[str]:
    out, at = [], nodes[node]["previous"]
    while at is not None and at not in out:
        out.append(at)
        at = nodes[at]["previous"]
    return out


# ---------------------------------------------------------------------------
# One row
# ---------------------------------------------------------------------------


def build_row(node: str, row: dict, nodes: dict[str, dict]) -> tuple[dict | None, list[str]]:
    src = nodes[node]
    entries = {e["id"]: e for e in src["entries"]}
    problems: list[str] = []
    difficulty = LEVELS[node]
    clear_at = CLEAR_AT[difficulty]

    # Idea tags: every question tagged once, no tag for a question the lesson lacks.
    idea_of: dict[str, int] = {}
    for at, (_, ids) in enumerate(row["ideas"]):
        for qid in ids:
            if qid not in entries:
                problems.append(f"idea tag names {qid}, which is not in the lesson")
            elif qid in idea_of:
                problems.append(f"{qid} is tagged twice")
            else:
                idea_of[qid] = at
    for qid, entry in entries.items():
        # A match board carries no idea tag today and is left out of Practice.
        if qid not in idea_of and entry["kind"] != "match":
            problems.append(f"{qid} has no idea tag")

    # Takeaway.
    t = row["takeaway"]
    text = t["text"]
    if len(words(text)) > 20:
        problems.append("takeaway is over 20 words")
    if len(sentences(text)) != 1 or ", and " in text or " while " in text:
        problems.append("takeaway joins two rules")
    if re.search(r"\b(always|never)\b", text, re.I):
        problems.append('takeaway says "always" or "never"')
    key_terms = {k[0] for k in row.get("keyWords", [])}
    for term in TERMS:
        if re.search(rf"(?<![A-Za-z]){re.escape(term)}(?![A-Za-z])", text) and term not in key_terms:
            problems.append(f'takeaway uses "{term}" with no key word card')
    lint("takeaway", text, problems)
    if not (0 <= t["idea"] < len(row["ideas"])):
        problems.append("takeaway idea is out of range")
    if len(t["sources"]) != len(t["quotes"]):
        problems.append("takeaway needs one quote per source")
    for source, quote in zip(t["sources"], t["quotes"]):
        if source not in entries:
            problems.append(f"takeaway source {source} is not in the lesson")
        elif norm(quote) not in norm(quotable(entries[source])):
            problems.append(f"takeaway quote is not in {source}")

    # The picture: the takeaway question's own generated drawing.
    figure = t["sources"][0]
    if figure in entries and not ((entries[figure].get("mcq") or {}).get("hasVisual")):
        problems.append(f"no generated drawing for {figure}: no picture, no lesson")

    # Starter.
    steps_in = row["starter"]
    if len(steps_in) != STARTER_STEPS[difficulty]:
        problems.append(f"starter has {len(steps_in)} steps, a {difficulty} lesson takes {STARTER_STEPS[difficulty]}")
    if steps_in and steps_in[-1][0] not in t["sources"]:
        problems.append("the last starter step is not the question the takeaway answers")
    priming_quotes: dict[str, list[str]] = {}
    for idea in (src["priming"] or {}).get("ideas", []):
        priming_quotes.setdefault(idea["source"], []).append(idea["quote"])
    steps: list[dict] = []
    for source, where in steps_in:
        entry = entries.get(source)
        if entry is None or entry.get("mcq") is None:
            problems.append(f"starter source {source} is not a multiple-choice question of this lesson")
            continue
        if not re.match(r"^(Look at|Find|Watch)\b", where):
            problems.append(f"hint 1 for {source} does not say where to look")
        lint(f"hint 1 for {source}", where, problems)
        if gives_away(where, entry):
            problems.append(f"hint 1 for {source} holds the right option's text")
        # Hint 2: the rule, in the course's own words. The first candidate that does not hand over the answer.
        rule = None
        for cand in [*priming_quotes.get(source, []), *sentences(entry.get("explanation") or (correct_option(entry) or {}).get("why") or "")]:
            cand = norm(cand)
            if not cand or gives_away(cand, entry) or len(words(cand)) > 20:
                continue
            cand = cand[0].upper() + cand[1:]
            rule = cand if cand[-1] in ".!?" else cand + "."
            break
        steps.append({"source": source, "hints": [where] + ([rule] if rule else [])})

    # Order: Starter first only when step 1 leans on an idea an earlier lesson taught.
    order = "learn-first"
    prior = row.get("prior")
    if prior and steps:
        earlier, _, at = prior.partition("#")
        ideas = ((nodes.get(earlier) or {}).get("priming") or {}).get("ideas", [])
        step_one = entries[steps[0]["source"]]
        if earlier not in earlier_on_path(nodes, node):
            problems.append(f"prior idea {prior}: {earlier} is not earlier on the path")
        elif not at.isdigit() or int(at) >= len(ideas):
            problems.append(f"prior idea {prior}: no such idea")
        else:
            idea = ideas[int(at)]
            shared = content_words(idea["label"] + " " + idea["quote"]) & content_words(step_one["mcq"]["prompt"] + " " + quotable(step_one))
            if len(shared) >= 2:
                order = "starter-first"
                steps[0]["priorIdea"] = prior
            else:
                print(f"  note {node}: step 1 shares too few words with {prior} ({sorted(shared)}), so it runs Learn first")

    # Learn: key words and the worked example.
    corpus = norm(" | ".join([quotable(e) for e in entries.values()] + [c["body"] for c in (src["explainer"] or {}).get("cards", [])]))
    key_words = []
    if len(row.get("keyWords", [])) > 3:
        problems.append("more than 3 key words")
    for term, means, example in row.get("keyWords", []):
        for part in (means, example):
            if norm(part) not in corpus:
                problems.append(f'key word {term}: "{part[:40]}" is not in the lesson\'s own words')
            if len(words(part)) > 45:
                problems.append(f"key word {term}: over 45 words")
        key_words.append({"term": term, "means": means, "example": example})
    worked = None
    explainer = src["explainer"]
    if explainer is not None and explainer["worked"]:
        cards = explainer["cards"][:-1]  # the last card is the old "Take this with you"; the takeaway replaces it
        fits = all(len(words(c["body"])) <= 45 and len(sentences(c["body"])) <= 3 for c in cards)
        if fits and len(cards) - 1 <= 4:
            worked = {"id": node, "taps": len(cards) - 1}
        else:
            print(f"  note {node}: its worked example does not fit 4 taps of 45 words, so Learn shows the ideas in order")

    # Practice: what the Starter did not use.
    used = {s["source"] for s in steps}
    practice = [qid for qid in idea_of if qid not in used and qid in entries]
    if len(practice) < 2 * clear_at:
        problems.append(f"Practice has {len(practice)} unseen questions, needs {2 * clear_at}")
    # ADDED 30 Nov: Practice opens on the takeaway's idea (beats/parts/plan.ts), so it must hold such a question.
    if not any(idea_of[qid] == t["idea"] and entries[qid]["kind"] != "draw" for qid in practice):
        problems.append("Practice has no quick question on the takeaway's idea")
    if len({idea_of[qid] for qid in practice}) < 2:
        problems.append("Practice has fewer than 2 ideas")
    if row.get("making") and not any(entries[qid]["kind"] == "draw" for qid in practice):
        problems.append("a hard drawing lesson with no drawing in Practice")

    # pKa: a question whose explanation leans on pKa shows the values it needs.
    for qid, entry in entries.items():
        if "pka" in (entry.get("explanation") or "").lower():
            prompt = ((entry.get("mcq") or {}).get("prompt") or entry.get("prompt") or "") + " " + ((entry.get("mcq") or {}).get("brief") or "")
            if not re.search(r"\d", prompt):
                problems.append(f"{qid} explains with pKa and shows no value")

    if problems:
        return None, problems
    out: dict = {
        "takeaway": {"text": text, "idea": t["idea"], "sources": t["sources"], "quotes": t["quotes"]},
        "order": order,
        "starter": {"steps": steps},
        "learn": {"figure": figure, "keyWords": key_words, **({"worked": worked} if worked else {})},
        "difficulty": difficulty,
        **({"making": True} if row.get("making") else {}),
        "ideas": [label for label, _ in row["ideas"]],
        "ideaOf": {qid: idea_of[qid] for qid in entries if qid in idea_of},
        "placeholder": True,
    }
    return out, []


HEADER = '''/**
 * GENERATED by scripts/u1_lesson_parts.py. Do not edit: change the script and rerun it.
 *
 * The four-part shape of each Unit 1 lesson (documentation/designs/lesson-parts.md).
 * No chemistry is written here: every takeaway, rule hint and key word is backed
 * by words copied from the lesson's own questions, and the script refuses a row
 * whose quote it cannot find. Every row is a draft (placeholder: true) until the
 * owner signs its takeaway.
 *
 * U1_PARTS_REFUSED lists the lessons that have no row yet and why. They play as
 * they did before.
 */
import type { LessonParts } from "../../beats/parts/types";

'''


def main() -> int:
    data = load("--no-dump" in sys.argv)
    nodes = {n["id"]: n for n in data["nodes"]}
    rows: dict[str, dict] = {}
    refused: dict[str, list[str]] = {}
    for node, level in LEVELS.items():
        if node not in nodes:
            refused[node] = ["not on the Unit 1 path"]
            continue
        if node not in ROWS:
            have = len([e for e in nodes[node]["entries"] if e["kind"] != "match"])
            need = STARTER_STEPS[level] + 2 * CLEAR_AT[level]
            refused[node] = [f"{have} questions, a {level} lesson needs {need} ({STARTER_STEPS[level]} for the Starter and {2 * CLEAR_AT[level]} unseen for Practice). Add variants in the pool generator"] if have < need else ["no row written yet"]
            continue
        row, problems = build_row(node, ROWS[node], nodes)
        if row is None:
            refused[node] = problems
        else:
            rows[node] = row

    body = HEADER
    body += "export const U1_LESSON_PARTS: Readonly<Record<string, LessonParts>> = " + json.dumps(rows, ensure_ascii=False, indent=2) + ";\n\n"
    body += "/** Lessons with no parts yet, and what each is short of. */\n"
    body += "export const U1_PARTS_REFUSED: Readonly<Record<string, readonly string[]>> = " + json.dumps(refused, ensure_ascii=False, indent=2) + ";\n"
    if "—" in body:
        print("REFUSED: an em dash reached the output")
        return 1
    OUT.write_text(body, encoding="utf-8", newline="\n")
    for node, row in rows.items():
        print(f"{node}: {row['difficulty']}, {row['order']}, {len(row['starter']['steps'])} starter steps, {len(row['ideaOf'])} tagged")
    for node, why in refused.items():
        print(f"REFUSED {node}: " + " | ".join(why))
    print("NOT CHECKED: one stage-quiz question per takeaway idea (quiz questions carry no idea tags)")
    print(f"wrote {OUT.relative_to(REPO)}: {len(rows)} lessons with parts, {len(refused)} without")
    return 0


if __name__ == "__main__":
    sys.exit(main())
