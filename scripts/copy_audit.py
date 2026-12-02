"""Shared text audit for one Blueberry unit's student-facing lesson copy.

What it measures: it reads every string literal in a unit's content files
(src/game/content/u<n>*/ : pools, stages, lessonPath, explainers, primers,
priming, mixups, and the *.generated / script-emitted pools those folders
hold) and its guide (src/game/guide/u<n>Guide.ts), keeps the strings a
student reads, and sorts them by the field they sit in:

  stems         the question asked (prompt, problemPrompt)
  feedback      per-option lines (options[].why, sort-card notes, a ladder
                distractor's whatHappened / why / lookAt)
  explanations  the why after an answer (explanation, a ladder solution's
                fields), guide ideas and fixes, explainer bodies, walkthrough
                step text
  other         titles, headings, briefs, narration, option text and the like:
                counted, and scanned for slop patterns, but not in the ratios

Then it counts the tics two earlier rewrite rounds lost on: repeated stem
openers, connective habits in feedback, explanations that state a bare rule
with no reason, very short explanations, repeated three-word sentence frames,
and the text-detectable patterns named in the writing skill
(~/.claude/skills/writing, humanizer and no-ai-slop).

This is a guide for a human judge, not the judge. A low count does not make
copy good and a high count does not make it wrong ("so" is often the right
word). Use it so every builder and critic in a run counts the same way, then
read the lines.

Usage:
  python scripts/copy_audit.py u7            one unit (u0 .. u10)
  python scripts/copy_audit.py u2 --json     machine-readable
  python scripts/copy_audit.py all           every unit, one block each
  python scripts/copy_audit.py u7 --show frames   print the lines behind a metric
                                             (frames, bare, short, patterns)

Stdlib only. u2 includes content/u2energy, content/u2tools and content/u23.
Files named *figures* are drawings and are skipped.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src" / "game"
UNITS = [f"u{n}" for n in range(11)]
EXTRA_DIRS = {"u2": ["u2energy", "u2tools", "u23"]}


# ---------------------------------------------------------------- tokenizer
# A small TS scanner: enough to pull out string literals together with the
# object key they are the value of and the chain of keys around them. It is
# not a parser; it only needs to survive the content files.

_REGEX_PREV = set("(,=:[!&|?{};+-*%<>~^") | {"", "return", "typeof", "case"}


class Lit:
    __slots__ = ("text", "key", "path", "call", "arg")

    def __init__(self, text, key, path, call, arg):
        self.text, self.key, self.path, self.call, self.arg = text, key, path, call, arg


class _Frame:
    __slots__ = ("kind", "label", "cur", "argi", "call")

    def __init__(self, kind, label, call=None):
        self.kind, self.label, self.cur, self.argi, self.call = kind, label, None, 0, call


def scan(src: str) -> list[Lit]:
    out: list[Lit] = []
    stack = [_Frame("{", None)]
    prev = ""  # previous significant token
    i, n = 0, len(src)

    def emit(text: str) -> None:
        top = stack[-1]
        path = tuple(f.label for f in stack if f.label)
        if top.kind == "{":
            out.append(Lit(text, top.cur, path, None, None))
        elif top.kind == "[":
            out.append(Lit(text, top.label, path, None, None))
        else:
            out.append(Lit(text, None, path, top.call, top.argi))

    def read_quoted(j: int, q: str) -> tuple[str, int]:
        buf = []
        j += 1
        while j < n and src[j] != q:
            if src[j] == "\\" and j + 1 < n:
                nxt = src[j + 1]
                buf.append({"n": " ", "t": " "}.get(nxt, nxt))
                j += 2
                continue
            buf.append(src[j])
            j += 1
        return "".join(buf), j + 1

    def read_template(j: int) -> tuple[str, int]:
        buf = []
        j += 1
        while j < n and src[j] != "`":
            if src[j] == "\\" and j + 1 < n:
                buf.append(src[j + 1])
                j += 2
                continue
            if src[j] == "$" and j + 1 < n and src[j + 1] == "{":
                depth, j = 1, j + 2
                while j < n and depth:
                    c = src[j]
                    if c in "\"'":
                        _, j = read_quoted(j, c)
                        continue
                    if c == "`":
                        _, j = read_template(j)
                        continue
                    depth += (c == "{") - (c == "}")
                    j += 1
                buf.append("X")
                continue
            buf.append(src[j])
            j += 1
        return "".join(buf), j + 1

    while i < n:
        c = src[i]
        if c in " \t\r\n":
            i += 1
            continue
        if src.startswith("//", i):
            j = src.find("\n", i)
            i = n if j < 0 else j
            continue
        if src.startswith("/*", i):
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c == "/" and prev in _REGEX_PREV:
            j, cls = i + 1, False
            while j < n and src[j] != "\n":
                if src[j] == "\\":
                    j += 2
                    continue
                if src[j] == "[":
                    cls = True
                elif src[j] == "]":
                    cls = False
                elif src[j] == "/" and not cls:
                    break
                j += 1
            i, prev = j + 1, "re"
            continue
        if c in "\"'`":
            text, j = read_quoted(i, c) if c != "`" else read_template(i)
            k = j
            while k < n and src[k] in " \t\r\n":
                k += 1
            top = stack[-1]
            if k < n and src[k] == ":" and top.kind == "{" and prev in ("{", ","):
                top.cur, prev, i = text, "key", k + 1
                continue
            emit(text)
            i, prev = j, "str"
            continue
        if c.isalpha() or c in "_$":
            j = i
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            word = src[i:j]
            k = j
            while k < n and src[k] in " \t\r\n":
                k += 1
            top = stack[-1]
            if (k < n and src[k] == ":" and not src.startswith("::", k)
                    and top.kind == "{" and prev in ("{", ",")):
                top.cur, prev, i = word, "key", k + 1
                continue
            i, prev = j, word
            continue
        if c in "{[(":
            top = stack[-1]
            label = top.cur if top.kind == "{" else top.label
            call = prev if c == "(" and prev and (prev[0].isalpha() or prev[0] in "_$") else None
            stack.append(_Frame(c, label if c != "(" else None, call))
            prev, i = c, i + 1
            continue
        if c in "}])":
            if len(stack) > 1:
                stack.pop()
            prev, i = c, i + 1
            continue
        if c == ",":
            top = stack[-1]
            if top.kind == "{":
                top.cur = None
            elif top.kind == "(":
                top.argi += 1
        if c == ";" and stack[-1].kind == "{":
            stack[-1].cur = None
        prev, i = c, i + 1
    return out


# ------------------------------------------------------------ classification

def unit_files(unit: str) -> list[Path]:
    dirs = [unit] + EXTRA_DIRS.get(unit, [])
    files: list[Path] = []
    for d in dirs:
        p = GAME / "content" / d
        if p.is_dir():
            files += sorted(f for f in p.glob("*.ts") if "figures" not in f.name)
    g = GAME / "guide" / f"{unit}Guide.ts"
    if g.exists():
        files.append(g)
    return files


EXPL_FIELDS = {"whatHappened", "why", "lookAt"}
OTHER_KEYS = {
    "title", "heading", "brief", "narration", "bloomIntro", "bloomOutro",
    "bigIdea", "label", "text", "mistake", "criterionText", "says", "blurb",
    "note", "hint", "verdict", "planarReason", "reason",
}


def classify(lit: Lit, guide: bool) -> str | None:
    """Return 'stem' | 'feedback' | 'explanation' | 'other' | None (not student copy)."""
    k, path = lit.key, lit.path
    if lit.call == "step":
        return "explanation" if lit.arg == 1 else ("other" if lit.arg == 0 else None)
    if k in ("prompt", "problemPrompt"):
        return "stem"
    if path and path[-1] == "notes" and k not in ("notes",):
        return "feedback"
    if k in EXPL_FIELDS and "distractors" in path:
        return "feedback"
    if k == "why" and ("options" in path or "choices" in path):
        return "feedback"
    if k == "explanation":
        return "explanation"
    if k in EXPL_FIELDS and ("solution" in path or k in ("whatHappened", "lookAt")):
        return "explanation"
    if k == "why":
        return "feedback"
    if guide and k == "text" and "ideas" in path:
        return "explanation"
    if k == "fix":
        return "explanation"
    if k == "body":
        return "explanation"
    if k in OTHER_KEYS:
        return "other"
    return None


_WORDY = re.compile(r"[A-Za-z]{2,}")


def collect(unit: str) -> dict[str, list[str]]:
    buckets: dict[str, list[str]] = {"stem": [], "feedback": [], "explanation": [], "other": []}
    for f in unit_files(unit):
        guide = f.parent.name == "guide"
        for lit in scan(f.read_text(encoding="utf-8")):
            t = " ".join(lit.text.split())
            # skip type unions, ids, placeholders: student copy has a space and words
            if " " not in t or not _WORDY.search(t):
                continue
            c = classify(lit, guide)
            if c:
                buckets[c].append(t)
    return buckets


def debug_keys(unit: str) -> None:
    """Print key/path pairs that classify() drops, to keep the field map honest."""
    cnt: Counter = Counter()
    for f in unit_files(unit):
        for lit in scan(f.read_text(encoding="utf-8")):
            t = " ".join(lit.text.split())
            if " " in t and _WORDY.search(t) and classify(lit, f.parent.name == "guide") is None:
                cnt[(f.name, lit.key, lit.path[-2:], lit.call, lit.arg)] += 1
    for k, v in cnt.most_common(40):
        print(v, k)


# ------------------------------------------------------------------- metrics

CONNECTIVES = {
    "so": r"\bso\b", "and": r"\band\b", "but": r"\bbut\b", "because": r"\bbecause\b",
    "which": r"\bwhich\b", "since": r"\bsince\b", ", so": r",\s+so\b", ", and": r",\s+and\b",
}
REASON = re.compile(
    r"\b(because|since|so|which|that means|as a result|due to|in order to|otherwise|unless)\b"
    r"|\bif\b.*\bthen\b", re.I)

# Text-detectable patterns from ~/.claude/skills/writing (humanizer numbers in brackets).
AI_WORDS = (
    "actually additionally crucial crucially delve emphasizing enduring enhance fostering foster "
    "garner interplay intricate intricacies landscape pivotal showcase showcasing tapestry testament "
    "underscore underscores valuable vibrant leverage utilize facilitate empower streamline robust "
    "realm beacon multifaceted meticulous paramount transformative elevate embark harness seamless"
).split()
PATTERNS: dict[str, str] = {
    "em dash [14]": "—",
    "en dash [14]": "–",
    "double hyphen [14]": r"\s--\s",
    "not just/only X but Y [9]": r"\bnot (just|only|merely)\b[^.]*\bbut\b",
    "isn't X, it's Y [9]": r"\b(isn't|is not|not)\b[^.]{1,50}[.,;] (it's|it is|this is)\b",
    "tailing negation ', no X.' [9]": r",\s+no\s+\w+\.?$",
    "it's worth noting / important to note [23]": r"\b(it'?s|it is) (worth noting|important to note)\b",
    "rule-of-three list [10]": r"\b\w+(?: \w+)?, \w+(?: \w+)?,? and \w+",
    "AI vocabulary [7]": r"\b(" + "|".join(AI_WORDS) + r")\b",
    "key (adjective) [7]": r"\bkey (role|step|idea|point|feature|insight|takeaway|factor)\b",
    "significance puffery [1]": r"\b(plays? an? (vital|crucial|key|pivotal|central) role|testament to|stands as|serves as)\b",
    "superficial -ing [3]": r",\s+(highlighting|underscoring|emphasizing|ensuring|reflecting|symbolizing|showcasing|contributing to|fostering)\b",
    "copula avoidance [8]": r"\b(serves as|stands as|boasts|represents a)\b",
    "filler phrase [23]": r"\b(in order to|due to the fact|at this point in time|has the ability to|when it comes to|in terms of|with regard to)\b",
    "hedging [24]": r"\b(could potentially|might possibly|may potentially|arguably)\b",
    "authority trope [27]": r"\b(the real question|what really matters|at its core|fundamentally|the heart of the matter|the key is)\b",
    "signposting [28]": r"\b(let'?s (dive|explore|break|look)|here'?s what|now let'?s|without further ado)\b",
    "rhetorical opener [33]": r"(\bhonestly\?|\bhere'?s the thing\b|\bthe thing is\b|\blet'?s be honest\b|^look,)",
    "sycophancy [22]": r"\b(great question|absolutely right|excellent point|you nailed it)\b",
    "aphorism formula [32]": r"\b(is the (language|currency|architecture) of|becomes a trap)\b",
    "empty adverb (no-ai-slop)": r"\b(just|simply|literally|truly|honestly|importantly|inherently|inevitably)\b",
    "interpretive metadiscourse (no-ai-slop)": r"\b(the key point is|as you can see|this distinction matters|in other words|note that)\b",
    "colon reveal (no-ai-slop)": r"\b[A-Za-z][\w ]{2,40}: [a-z]",
    "curly quotes [19]": "[“”‘’]",
    "emoji [18]": "[\U0001F300-\U0001FAFF☀-➿]",
    "passive, rough [13]": r"\b(is|are|was|were|been|being)\s+\w+ed\b",
}
_PAT = {k: re.compile(v, re.I | re.M) for k, v in PATTERNS.items()}
_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9(])")
_FUNC = set("a an the of to in on at by for from with as is are be it its this that these those "
            "and or but so if then than one two".split())


def words(s: str) -> list[str]:
    # keeps HO⁻, CH₃MgBr, C=O and 2,4-DNP whole, so chemistry reads as one word
    return re.findall(r"[A-Za-z0-9⁰-₟][\w'′+\-=,°⁰-₟]*(?<![,])", s)


def sentences(s: str) -> list[str]:
    return [x.strip() for x in _SENT.split(s) if x.strip()]


def frame_of(sent: str) -> list[str]:
    """Three-word frames: the sentence's opening three words, plus 'X <verb> Y'
    for short sentences (6 words or fewer) whose first lowercase content word
    after the subject is the hinge, the shape of 'Propanone meets hydroxide.'"""
    w = words(sent)
    out = []
    if len(w) >= 3:
        out.append("open: " + " ".join(x.lower() for x in w[:3]))
    if 3 <= len(w) <= 6:
        for x in w[1:-1]:
            if x.islower() and x not in _FUNC and x.isalpha():
                out.append(f"X {x} Y")
                break
    return out


def share(n: int, d: int) -> float:
    return round(100.0 * n / d, 1) if d else 0.0


def audit(unit: str) -> dict:
    b = collect(unit)
    stems, fb, ex = b["stem"], b["feedback"], b["explanation"]
    every = stems + fb + ex + b["other"]

    first = Counter((words(s)[0].lower() if words(s) else "") for s in stems)
    conn = {k: sum(1 for s in fb if re.search(p, s, re.I)) for k, p in CONNECTIVES.items()}
    reasoned = [s for s in ex if REASON.search(s)]
    short = [s for s in ex if len(words(s)) <= 7]

    sents = [t for s in stems + fb + ex for t in sentences(s)]
    frames: Counter = Counter()
    for t in sents:
        frames.update(frame_of(t))
    pats = {k: sum(len(p.findall(s)) for s in every) for k, p in _PAT.items()}

    return {
        "unit": unit,
        "files": [str(f.relative_to(ROOT)).replace("\\", "/") for f in unit_files(unit)],
        "counts": {"stems": len(stems), "feedback": len(fb), "explanations": len(ex), "other": len(b["other"])},
        "stemFirstWords": [[w, c, share(c, len(stems))] for w, c in first.most_common(5)],
        "feedbackConnectives": sorted(([k, c, share(c, len(fb))] for k, c in conn.items()),
                                      key=lambda r: -r[1])[:5],
        "explanationsWithReason": [len(reasoned), share(len(reasoned), len(ex))],
        "explanationsShort7": [len(short), share(len(short), len(ex))],
        "frames": [[f, c, share(c, len(sents))] for f, c in frames.most_common(5) if c > 1],
        "sentences": len(sents),
        "patterns": {k: v for k, v in pats.items()},
        "_lines": {"bare": [s for s in ex if not REASON.search(s)], "short": short,
                   "frames": frames, "sents": sents, "every": every},
    }


# -------------------------------------------------------------------- output

def fmt_rows(rows) -> str:
    return ", ".join(f'"{w}" {c} ({p}%)' for w, c, p in rows) or "-"


def render(r: dict) -> str:
    c = r["counts"]
    lines = [
        f"== {r['unit']}  ({len(r['files'])} files, {r['sentences']} sentences in stems+feedback+explanations)",
        f"  counts          stems {c['stems']}, feedback {c['feedback']}, explanations {c['explanations']}, other {c['other']}",
        f"  stem openers    {fmt_rows(r['stemFirstWords'])}",
        f"  fb connectives  {fmt_rows(r['feedbackConnectives'])}  (share of feedback lines containing it)",
        f"  expl w/ reason  {r['explanationsWithReason'][0]} ({r['explanationsWithReason'][1]}%)",
        f"  expl <=7 words  {r['explanationsShort7'][0]} ({r['explanationsShort7'][1]}%)",
        f"  top frames      {fmt_rows(r['frames'])}  (share of sentences)",
        "  slop patterns   " + (", ".join(f"{k} {v}" for k, v in r["patterns"].items() if v) or "none"),
    ]
    return "\n".join(lines)


def show(r: dict, what: str) -> None:
    L = r["_lines"]
    if what in ("bare", "short"):
        for s in L[what]:
            print("-", s)
    elif what == "frames":
        for f, _ in L["frames"].most_common(5):
            print(f"## {f}")
            for t in L["sents"]:
                if f in frame_of(t):
                    print("  -", t)
    elif what == "patterns":
        for k, p in _PAT.items():
            hits = [s for s in L["every"] if p.search(s)]
            if hits:
                print(f"## {k} ({len(hits)} strings)")
                for s in hits[:15]:
                    print("  -", s)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Shared text audit for one unit's lesson copy (a guide, not the judge).")
    ap.add_argument("unit", help="u0 .. u10, or all")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--show", choices=["bare", "short", "frames", "patterns"])
    a = ap.parse_args(argv)
    units = UNITS if a.unit == "all" else [a.unit]
    if any(u not in UNITS for u in units):
        ap.error(f"unknown unit {a.unit}; expected one of {', '.join(UNITS)} or all")
    results = [audit(u) for u in units]
    if a.show:
        for r in results:
            show(r, a.show)
        return 0
    if a.json:
        clean = [{k: v for k, v in r.items() if k != "_lines"} for r in results]
        print(json.dumps(clean if len(clean) > 1 else clean[0], indent=2, ensure_ascii=False))
        return 0
    print("\n\n".join(render(r) for r in results))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(main())
