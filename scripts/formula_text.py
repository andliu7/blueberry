"""Formulas in question text, written the way a textbook prints them: NH2 becomes NH₂, H+ becomes H⁺, sp3 becomes sp³.

Units 2 and 3 were authored in plain text while later units typed the small numbers by hand, so the same molecule
looked different from one unit to the next. The pool generators pass their entries through `pretty` as they write.
Atom labels (C2, C6) and mechanism names (SN2, E2) keep their full-size numbers. No chemistry is decided here.
"""

from __future__ import annotations

import re

SHOWN = {"prompt", "brief", "text", "why", "explanation", "planarReason", "orbital", "lookAt", "says", "whatHappened", "note", "caption", "title"}
NEVER = {"provenance", "smiles", "inchi", "cite", "id", "source"}
SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
ELEMENTS = "Al|Br|Cl|Cr|Fe|Hg|Li|Mg|Mn|Na|Pd|Pt|Sn|Zn|B|C|F|H|I|K|N|O|P|S"
FORMULA = re.compile(rf"(?<![\w-])((?:(?:{ELEMENTS}|Me|Et|Ph|Ac|R)\d*)*(?:{ELEMENTS}|Me|Et|Ph|Ac|R)\d*)(\+)?(?![\w₀-₉])")
# One atom and its number is a position in the ring or chain, unless it is one of these gases.
LABEL = re.compile(r"(?:C|N|O|S|H)\d+$")
GASES = {"H2", "N2", "O2"}
NAMES = {"SN1", "SN2", "SNAr"}
# These wear a + only as a cation; anywhere else the + is "and".
CATIONS = {"H", "NO2", "H3O", "Br", "Cl", "CH2", "CH3", "C2H3O", "NH4"}


def pretty_text(s: str) -> str:
    def one(m: re.Match) -> str:
        body, plus = m.group(1), m.group(2) or ""
        if body in NAMES:
            return m.group(0)
        if plus and body in CATIONS:
            plus = "⁺"
        if LABEL.match(body) and body not in GASES:
            return body + plus
        return body.translate(SUB) + plus

    s = re.sub(r"\)([2-9])(?=[A-Z])", lambda m: ")" + m.group(1).translate(SUB), s)  # (CH3)2CuLi
    s = s.replace("HSO4-", "HSO₄⁻")
    return re.sub(r"\bsp([23])\b", lambda m: "sp" + "²³"[int(m.group(1)) - 2], FORMULA.sub(one, s))


def pretty(value):
    """The same entry with the text a student reads tidied; ids, SMILES and provenance are left as they are."""
    if isinstance(value, dict):
        return {
            k: v if k in NEVER else pretty_text(v) if isinstance(v, str) and (k in SHOWN or " " in v) else pretty(v)
            for k, v in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [pretty(v) for v in value]
    return value


if __name__ == "__main__":
    for before, after in {
        "The NO2+ adds at C2, then H+ leaves the sp3 carbon.": "The NO₂⁺ adds at C2, then H⁺ leaves the sp³ carbon.",
        "SN2 at C1 of CH3Br, not E2.": "SN2 at C1 of CH₃Br, not E2.",
        "H2 on Pd/C takes NO2 to NH2; N2 leaves.": "H₂ on Pd/C takes NO₂ to NH₂; N₂ leaves.",
        "C6H5CH2 and C2-C3, KMnO4.": "C₆H₅CH₂ and C2-C3, KMnO₄.",
    }.items():
        assert pretty_text(before) == after, (before, pretty_text(before))
    print("formula_text: ok")
