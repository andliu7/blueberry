"""
Unit 2 "tools" lessons (29 Oct 2026): the Orgo I ideas Orgo II quietly leans on,
taught before the rings need them. Writes src/game/content/u2tools/pools.ts.

  u2-induction       induction: charge pulled through sigma bonds
  u2-keq-pka         pKa tells you which side of an equilibrium wins
  u2-resonance       resonance as the reason an aromatic ring is stable
  u2-ewg-edg         donors and withdrawers (the review Unit 3 leans on)
  u2-nomen-priority  side quest: suffix priority, lowest locants, when o/m/p stops

Ranked by test value from reports/Orgo II course comparison.md (gaps 1 to 5).

EVERY ENTRY IS A DRAFT (placeholder: true). Rules kept:
  - every answer is DERIVED here and the script refuses to write when an authored
    key disagrees with what it derived: graph distance and halogen counts from
    RDKit, resonance contributors from RDKit's ResonanceMolSupplier, bond lengths
    from an MMFF geometry, ring positions from the ring path, structure to name
    agreement from OPSIN;
  - course pKa values are READ from packages/curriculum/src/pka.ts (the table the
    professor can adjust), never typed here;
  - a handful of textbook facts RDKit cannot derive (the heat of hydrogenation of
    benzene, the halogen anomaly, Pauling electronegativities) are authored and
    their provenance says "NEEDS OWNER CHECK".
It reuses the figure and copy-lint helpers of scripts/u2_pools.py unchanged.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import option_cards as oc  # noqa: E402
import u2_pools as u  # noqa: E402
from formula_text import pretty
from rdkit import Chem  # noqa: E402
from rdkit.Chem import AllChem  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "src" / "game" / "content" / "u2tools" / "pools.ts"
SRC_POOLS = REPO / "src" / "game" / "content" / "u2" / "pools.ts"
PKA_TS = REPO / "packages" / "curriculum" / "src" / "pka.ts"
SCRIPT = "scripts/u2_tools_pools.py"
OS_2 = "OpenStax Organic Chemistry 2.8 and 2.9 (CC BY-NC-SA), read as a check only"
OS_16 = "OpenStax Organic Chemistry 16.4 and 16.5 (CC BY-NC-SA), read as a check only"
OS_15 = "OpenStax Organic Chemistry 15.1 to 15.2 (CC BY-NC-SA), read as a check only"
OS_1 = "OpenStax Organic Chemistry 1.2 and 2.1 (CC BY-NC-SA), read as a check only"
OS_NAME = "OpenStax Organic Chemistry 15.1 and 17.1 (CC BY-NC-SA), read as a check only"

fail = u.fail
PX = u.POOLS  # shared dict: u.mcq writes here
POOLS = PX
TOPIC_ALL = {
    "u2-induction": "pka_and_acidity",
    "u2-keq-pka": "pka_and_acidity",
    "u2-resonance": "resonance_and_delocalisation",
    "u2-ewg-edg": "eas_directing_effects",
    "u2-phenol": "phenols",
    "u2-nomen-priority": "iupac_nomenclature",
}
SORTF = u.SORT_FIGURES

# ---------------------------------------------------------------------------
# The course pKa table, read from the TypeScript source
# ---------------------------------------------------------------------------


def course_pka() -> dict[str, float]:
    text = PKA_TS.read_text(encoding="utf-8")
    out: dict[str, float] = {}
    for m in re.finditer(r'id:\s*"([a-z_]+)",[^{}]*?pka:\s*(-?[0-9.]+)', text, re.S):
        out[m.group(1)] = float(m.group(2))
    for need in ("hydronium", "carboxylic_acid", "carbonic_acid", "phenol", "water", "alcohol", "ketone_alpha_ch", "terminal_alkyne_ch", "amine_nh", "ammonium"):
        if need not in out:
            fail(f"course pKa table has no {need}")
    return out


PKA = course_pka()

SITES = [
    ("hydronium", "[OX3H3+]"),
    ("carbonic_acid", "[OX2H1][CX3](=O)[OX2H1]"),
    ("carboxylic_acid", "[CX3](=O)[OX2H1]"),
    ("phenol", "c[OX2H1]"),
    ("water", "[OX2H2]"),
    ("alcohol", "[CX4][OX2H1]"),
    ("ammonium", "[NX4+;!H0]"),
    ("terminal_alkyne_ch", "[CX2;H1]#[#6]"),
    ("ketone_alpha_ch", "[CX4;!H0][CX3](=O)[#6]"),
    ("amine_nh", "[NX3;H3,H2,H1;!$(NC=O)]"),
]


def site_of(smi: str) -> str:
    m = u.mol(smi)
    for name, sma in SITES:
        if m.HasSubstructMatch(Chem.MolFromSmarts(sma)):
            return name
    fail(f"no acid site for {smi}")
    return "alcohol"


def conj_acid(base: str) -> str:
    """Protonate the one negative atom of a base (ethoxide to ethanol, hydroxide to water, NH2- to ammonia)."""
    m = Chem.RWMol(u.mol(base))
    neg = [a for a in m.GetAtoms() if a.GetFormalCharge() < 0]
    if len(neg) != 1:
        fail(f"{base}: expected one anionic atom")
    a = neg[0]
    a.SetFormalCharge(0)
    a.SetNumExplicitHs(a.GetNumExplicitHs() + 1)
    a.SetNoImplicit(False)
    Chem.SanitizeMol(m)
    return Chem.MolToSmiles(m)


def pka_of(smi: str) -> float:
    return PKA[site_of(smi)]


def favoured(acid: str, base: str) -> str:
    """'products' when the acid FORMED is the weaker one (higher pKa), 'reactants' when it is the acid CONSUMED, 'even'."""
    consumed = pka_of(acid)
    formed = pka_of(conj_acid(base))
    if formed > consumed:
        return "products"
    if formed < consumed:
        return "reactants"
    return "even"


# ---------------------------------------------------------------------------
# Figure helpers
# ---------------------------------------------------------------------------


def atom_fig(text: str) -> dict:
    return {"bonds": [], "labels": [{"x": 60.0, "y": 50.0, "t": text, "size": 22}]}


def fig(x) -> dict:
    """A SMILES, or ('atom', 'OH-') for a single-atom species RDKit cannot lay out."""
    if isinstance(x, tuple):
        return atom_fig(x[1])
    if x == "[OH3+]":
        return atom_fig("H3O⁺")
    return u.figure(x)


def nf(x, cap: str) -> dict:
    return {"figure": fig(x), "name": cap}


def S(x, cap: str) -> dict:
    return {"kind": "structure", "figure": fig(x), "name": cap, "large": True}


def P(a, ca: str, b, cb: str) -> dict:
    return {"kind": "pair", "a": nf(a, ca), "b": nf(b, cb), "large": True}


def mcq(node, id, prompt, options, derived, correct, explanation, provenance, visual, uses=None, tiles=None, brief=None, level=1, concepts=None):
    u.mcq(node, id, prompt, options, derived, correct, explanation, provenance, visual, uses or [], tiles=tiles, brief=brief, level=level, concepts=concepts or (node,))


def pv(what: str, page: str, owner_check: str | None = None) -> str:
    extra = f" NEEDS OWNER CHECK: {owner_check}." if owner_check else ""
    return f"{SCRIPT}: {what}. {page}.{extra}"


# ---------------------------------------------------------------------------
# Ladder (copy of u2_pools.ladder, minus the aromaticity class model: the order is derived by the caller)
# ---------------------------------------------------------------------------


def ladder(node, id, cards, derived_order, prompt, brief, criterion, track, problem_prompt, solution, distractors, explanation, provenance, concepts):
    """cards: (card id, label, smiles, why) authored most first. derived_order: card ids in the order the script derived."""
    if id in u.IDS:
        fail(f"duplicate id {id}")
    u.IDS.add(id)
    order = [c[0] for c in cards]
    if derived_order != order:
        fail(f"{id}: authored order {order}, derived order {derived_order}")
    for did, dorder, cause, _ in distractors:
        if sorted(dorder) != sorted(order) or dorder == order:
            fail(f"{id}: distractor {did} is not a wrong permutation")
    for cid, label, _, why in cards:
        u.lint_copy(f"{id} card {cid}", label, u.CARD_CAP)
        u.lint_copy(f"{id} why {cid}", why, u.CAPS["why"])
    u.lint_copy(f"{id} prompt", prompt, u.CAPS["prompt"])
    u.lint_copy(f"{id} brief", brief, u.CAPS["brief"])
    for part in solution:
        u.lint_copy(f"{id} solution", part)
    for _, _, _, e in distractors:
        for part in e:
            u.lint_copy(f"{id} distractor", part)
    POOLS.setdefault(node, []).append({
        "__ladder__": True,
        "id": id,
        "node": node,
        "problemId": "u2t-" + id,
        "topic": TOPIC_ALL[node],
        "difficulty": 1100,
        "problemPrompt": problem_prompt,
        "criterionText": track[0].lower(),
        "items": [{"id": c, "text": label} for c, label, _, _ in cards],
        "order": order,
        "solution": {"whatHappened": solution[0], "why": solution[1], "lookAt": solution[2]},
        "distractors": [
            {"id": did, "cause": cause, "order": dorder, "explanation": {"whatHappened": e[0], "why": e[1], "lookAt": e[2]}}
            for did, dorder, cause, e in distractors
        ],
        "beat": {
            "conceptIds": list(concepts),
            "prompt": prompt,
            "brief": brief,
            "criterion": criterion,
            "direction": "descending",
            "notes": {c: why for c, _, _, why in cards},
        },
        "trackEnds": {"first": track[0], "last": track[1]},
        "meanings": [
            {"id": did, "cause": "order_fully_reversed" if cause == "ordering_is_reversed" else "order_adjacent_pair_swapped"}
            for did, _, cause, _ in distractors
        ],
        "explanation": explanation,
        "provenance": provenance,
    })
    u.USES[id] = []
    SORTF[id] = {c: nf(smi, label) for c, label, smi, _ in cards}


def match(node, id, prompt, brief, pairs, explanation, provenance, concepts):
    u.match(node, id, prompt, brief, pairs, explanation, provenance, [], concepts=concepts)


# ---------------------------------------------------------------------------
# RDKit derivations
# ---------------------------------------------------------------------------

PAULING = {"F": 3.98, "Cl": 3.16, "Br": 2.96, "I": 2.66, "C": 2.55, "H": 2.20, "N": 3.04, "O": 3.44}
ACID_C = Chem.MolFromSmarts("[CX3](=O)[OX2H1]")


def n_halogens(smi: str, sym: str | None = None) -> int:
    m = u.mol(smi)
    return sum(1 for a in m.GetAtoms() if a.GetSymbol() in ("F", "Cl", "Br", "I") and (sym is None or a.GetSymbol() == sym))


def halogen_distance(smi: str, target_smarts: str = "[CX3](=O)[OX2H1]") -> int | None:
    """Fewest bonds from any halogen to the first atom of the acid group; None with no halogen."""
    m = u.mol(smi)
    hit = m.GetSubstructMatch(Chem.MolFromSmarts(target_smarts))
    hal = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() in ("F", "Cl", "Br", "I")]
    if not hal or not hit:
        return None
    return min(len(Chem.GetShortestPath(m, h, hit[0])) - 1 for h in hal)


def halogen_resonance_path(smi: str) -> bool:
    """True when a halogen can push a lone pair into the acid group by resonance: needs an unbroken run of sp2 atoms. Here: any sp3 atom on the path stops it."""
    m = u.mol(smi)
    hit = m.GetSubstructMatch(ACID_C)
    for a in m.GetAtoms():
        if a.GetSymbol() in ("F", "Cl", "Br", "I"):
            path = Chem.GetShortestPath(m, a.GetIdx(), hit[0])
            if all(m.GetAtomWithIdx(i).GetHybridization() != Chem.HybridizationType.SP3 for i in path[1:-1]):
                return True
    return False


# Reference pKa values from the textbook, used ONLY to check that the derived direction (distance, count, electronegativity) matches measurement. Never shown.
REF_PKA = {
    "CC(=O)O": 4.76, "OC(=O)CF": 2.66, "OC(=O)CCl": 2.86, "OC(=O)CBr": 2.90,
    "OC(=O)C(Cl)Cl": 1.35, "OC(=O)C(Cl)(Cl)Cl": 0.65, "OC(=O)CCCl": 4.0, "OC(=O)CCCCl": 4.52,
    "CCO": 15.9, "OCC(F)(F)F": 12.4,
    "CCCN": 10.6, "NCCCl": 8.8, "NCCCCl": 9.9,
}


def ref(smi: str) -> float:
    key = Chem.MolToSmiles(u.mol(smi))
    for k, v in REF_PKA.items():
        if Chem.MolToSmiles(u.mol(k)) == key:
            return v
    fail(f"no reference pKa for {smi}")
    return 0.0


def charge_carriers(smi: str, flags: int | None = None) -> set[int]:
    """Atoms that carry a formal charge in at least one resonance contributor."""
    import random

    m = Chem.Mol(u.mol(smi))
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    f = flags if flags is not None else (Chem.ALLOW_INCOMPLETE_OCTETS | Chem.UNCONSTRAINED_CATIONS | Chem.UNCONSTRAINED_ANIONS)
    seen: set[int] = set()
    rnd = random.Random(3)
    # RDKit's supplier drops one contributor of a symmetric ring depending on atom order, so the union over
    # several atom orderings is taken: the charge sites are a property of the molecule, not of its numbering.
    for _ in range(12):
        perm = list(range(m.GetNumAtoms()))
        rnd.shuffle(perm)
        sup = Chem.ResonanceMolSupplier(Chem.RenumberAtoms(m, perm), f)
        for i in range(len(sup)):
            for a in sup[i].GetAtoms():
                if a.GetFormalCharge() != 0 and a.GetSymbol() == "C":
                    seen.add(a.GetIntProp("orig"))
    return seen


def cc_lengths(smi: str) -> list[float]:
    """Ring C-C bond lengths from an MMFF geometry, in angstroms."""
    m = Chem.AddHs(u.mol(smi))
    AllChem.EmbedMolecule(m, randomSeed=7)
    AllChem.MMFFOptimizeMolecule(m, maxIters=2000)
    conf = m.GetConformer()
    out = []
    for b in m.GetBonds():
        a, c = b.GetBeginAtom(), b.GetEndAtom()
        if a.GetSymbol() == "C" and c.GetSymbol() == "C" and b.IsInRing():
            p, q = conf.GetAtomPosition(a.GetIdx()), conf.GetAtomPosition(c.GetIdx())
            out.append(round(p.Distance(q), 3))
    return out


def substituent_kind(smi: str) -> str:
    """Classify the one group on a benzene ring: res_donor, res_withdrawer, ind_withdrawer, ind_donor, halogen."""
    m = u.mol(smi)
    ring = set(m.GetRingInfo().AtomRings()[0])
    attach = [(i, n) for i in ring for n in m.GetAtomWithIdx(i).GetNeighbors() if n.GetIdx() not in ring]
    if len(attach) != 1:
        fail(f"{smi}: expected one substituent")
    x = attach[0][1]
    sym = x.GetSymbol()
    if sym in ("F", "Cl", "Br", "I"):
        return "halogen"
    if sym in ("O", "N") and x.GetFormalCharge() <= 0 and not any(n.GetFormalCharge() > 0 for n in x.GetNeighbors()):
        return "res_donor"
    if sym == "N" and x.GetFormalCharge() > 0:
        return "res_withdrawer"
    if sym == "C":
        if any(b.GetBondTypeAsDouble() >= 2 and b.GetOtherAtom(x).GetSymbol() in ("O", "N") for b in x.GetBonds()):
            return "res_withdrawer"
        if any(b.GetBondTypeAsDouble() == 3 for b in x.GetBonds()):
            return "res_withdrawer"
        hal = sum(1 for n in x.GetNeighbors() if n.GetSymbol() in ("F", "Cl", "Br", "I"))
        if hal >= 2:
            return "ind_withdrawer"
        if all(n.GetSymbol() in ("C", "H") or n.GetIdx() in ring for n in x.GetNeighbors()):
            return "ind_donor"
    fail(f"{smi}: group not classified")
    return "?"


KIND_TEXT = {
    "res_donor": "Donor by resonance",
    "res_withdrawer": "Withdrawer by resonance",
    "ind_withdrawer": "Withdrawer by induction",
    "ind_donor": "Donor by induction",
}


def pos_of(smi: str) -> str | None:
    return u.relation(smi)


# ---------------------------------------------------------------------------
# LESSON 1: u2-induction
# ---------------------------------------------------------------------------


def node_induction() -> None:
    node = "u2-induction"
    base = "CC(=O)O"
    cap_base = "acetic acid, the baseline"
    pv_ = lambda what: pv(what, OS_2)

    # meet 1 (L0): why is chloroacetic acid stronger? sigma only
    cl = "OC(=O)CCl"
    via = "induction" if not halogen_resonance_path(cl) else "resonance"
    mcq(node, "u2t-ind-meet-why",
        "Chloroacetic acid is stronger than acetic acid. Pick what the Cl does.",
        [("pull", "Pulls electron density through the bonds", "Being more electronegative than C, Cl tugs the bonding electrons toward itself. The tug reaches the carboxylate, where it steadies the negative charge."),
         ("push", "Pushes a lone pair into the carboxylate", "Cl has lone pairs, but an sp3 carbon sits between Cl and the acid group. A lone pair cannot cross an sp3 carbon, so resonance cannot happen here."),
         ("size", "Takes up more room than H", "Size plays no part in the acidity here. The effect is electronic, carried through the bonds.")],
        {"induction": "pull", "resonance": "push"}[via], "pull",
        "Cl is electronegative and pulls electron density along the sigma bonds. That pull, called induction, steadies the carboxylate, so chloroacetic acid gives up its proton more easily.",
        pv_("the sp3 CH2 between Cl and the acid group blocks any pi path, so only induction is left"),
        P(base, cap_base, cl, "chloroacetic acid"), level=0,
        brief="Both are carboxylic acids. Only one atom differs, so the Cl has to explain the gap.")

    # meet 2 (L0): who holds the electrons in C-Cl
    ch3cl = "CCl"
    holder = "Cl" if PAULING["Cl"] > PAULING["C"] else "C"
    mcq(node, "u2t-ind-meet-bond",
        "In a C-Cl bond, find the atom that holds the shared electrons closer.",
        [("c", "Carbon", "Carbon is the less electronegative of the two. It ends up with the smaller share of the pair."),
         ("cl", "Chlorine", "Chlorine, the more electronegative atom, draws the pair nearer to itself. Carbon is left slightly positive."),
         ("eq", "Neither, they share evenly", "Equal sharing needs equal electronegativity. C and Cl differ, so the bond is polar.")],
        "cl" if holder == "Cl" else "c", "cl",
        "A more electronegative atom holds the shared pair closer, so the bond is polar. Induction is that pull passed along a chain of sigma bonds.",
        pv("Pauling values: Cl above C, so the pair sits nearer Cl", OS_2, "Pauling electronegativities are authored textbook values, not derived by RDKit"),
        S(ch3cl, "chloromethane"), level=0)

    # L1: distance
    opts = {"a": "OC(=O)CCl", "b": "OC(=O)CCCl", "c": "OC(=O)CCCCl"}
    dist = {k: halogen_distance(v) for k, v in opts.items()}
    strongest = min(dist, key=lambda k: dist[k])
    refs = sorted(opts, key=lambda k: ref(opts[k]))
    if refs[0] != strongest:
        fail("u2t-ind-distance: derived strongest acid disagrees with the reference pKa")
    mcq(node, "u2t-ind-distance",
        "Each acid has one Cl. Pick the strongest.",
        [("a", "Cl one carbon from the acid group", "With the Cl this close, its pull on the carboxylate is the strongest of the three. This is the strongest acid."),
         ("b", "Cl two carbons from the acid group", "The pull weakens as it passes each extra bond. One bond farther out than the first, this Cl gives a weaker acid."),
         ("c", "Cl three carbons from the acid group", "At four bonds away, almost nothing of the pull is left. This acid ends up close to acetic acid.")],
        strongest, "a",
        "Induction fades with each bond it passes through. The closer the Cl is to the acid group, the stronger the acid. With fewer bonds in between, less of the pull is lost on the way.",
        pv_("graph distance from each Cl to the carboxyl carbon; the nearest Cl is the strongest, and the order matches the textbook pKa values"),
        S(base, cap_base),
        tiles={"a": nf(opts["a"], "ClCH2CO2H"), "b": nf(opts["b"], "Cl two carbons away"), "c": nf(opts["c"], "Cl three carbons away")},
        brief="Count the bonds from Cl to the acid group. Fewer bonds means a stronger pull.")

    # L1: count
    cnt = {"a": "OC(=O)CCl", "b": "OC(=O)C(Cl)Cl", "c": "OC(=O)C(Cl)(Cl)Cl"}
    n = {k: n_halogens(v) for k, v in cnt.items()}
    strongest = max(n, key=lambda k: n[k])
    if sorted(cnt, key=lambda k: ref(cnt[k]))[0] != strongest:
        fail("u2t-ind-count: derived strongest acid disagrees with the reference pKa")
    mcq(node, "u2t-ind-count",
        "In each acid the Cl sit on the carbon next to the acid group. Pick the strongest acid.",
        [("c", "Three Cl on the carbon", "With three electronegative atoms pulling at once, the pulls add up. That steadies the carboxylate more than one or two Cl can."),
         ("a", "One Cl on the carbon", "One Cl helps, but two or three would help more."),
         ("b", "Two Cl on the carbon", "Two Cl help more than one, but three at the same distance help more again.")],
        {"a": "a", "b": "b", "c": "c"}[strongest], "c",
        "At the same distance, each extra electronegative atom adds to the pull. Trichloroacetic acid has three, so it is the strongest of the chlorinated acetic acids.",
        pv_("count of Cl at the same bond distance; the largest count is strongest, matching the textbook pKa values"),
        S(base, cap_base),
        tiles={"a": nf(cnt["a"], "one Cl"), "b": nf(cnt["b"], "two Cl"), "c": nf(cnt["c"], "three Cl")},
        brief="The Cl are all one carbon from the acid group. Only their number changes.")

    # L1: amine basicity
    am = {"a": "CCCN", "b": "NCCCl", "c": "NCCCCl"}
    d_n = {k: halogen_distance(v, "[NX3;H2]") for k, v in am.items()}
    withcl = {k: d for k, d in d_n.items() if d is not None}
    weakest = min(withcl, key=lambda k: withcl[k])
    if ref(am[weakest]) != min(ref(v) for v in am.values()):
        fail("u2t-ind-amine: derived weakest base disagrees with the reference pKa")
    mcq(node, "u2t-ind-amine",
        "Pick the amine that is the weakest base. Its N lone pair is the base.",
        [("b", "Cl two bonds from the N", "The nearby Cl pulls density away from the lone pair, which leaves the pair less willing to take a proton."),
         ("a", "No Cl at all", "With nothing pulling on it, this N keeps the most electron density. That makes it the strongest base of the three."),
         ("c", "Cl three bonds from the N", "The Cl is there, but one bond farther off. Over that extra bond the pull fades, leaving the N more density than the close Cl does.")],
        {"a": "a", "b": "b", "c": "c"}[weakest], "b",
        "Induction works on bases too. An electron-withdrawing atom close to the N makes the lone pair less available, so the amine is a weaker base.",
        pv_("graph distance from Cl to the amine N; the nearest Cl gives the weakest base, matching textbook pKa values of the conjugate acids"),
        S("CCN", "ethylamine, the baseline"),
        tiles={"a": nf(am["a"], "propylamine"), "b": nf(am["b"], "2-chloroethylamine"), "c": nf(am["c"], "3-chloropropylamine")},
        brief="The same rule as for acids, read the other way. Ask what the pull does to the lone pair.", level=u.L2)

    # L2: halogen identity
    hx = {"f": "OC(=O)CF", "cl": "OC(=O)CCl", "br": "OC(=O)CBr"}
    sym = {"f": "F", "cl": "Cl", "br": "Br"}
    strongest = max(hx, key=lambda k: PAULING[sym[k]])
    if sorted(hx, key=lambda k: ref(hx[k]))[0] != strongest:
        fail("u2t-ind-halogen: electronegativity order disagrees with the reference pKa")
    mcq(node, "u2t-ind-halogen",
        "The halogen sits on the same carbon in each acid. Pick the strongest acid.",
        [("br", "Bromoacetic acid", "Br, the least electronegative of the three, pulls the least."),
         ("f", "Fluoroacetic acid", "F is the most electronegative, so at the same distance it pulls hardest. That makes this the strongest acid."),
         ("cl", "Chloroacetic acid", "Cl is in the middle. It pulls harder than Br but not as hard as F.")],
        {"f": "f", "cl": "cl", "br": "br"}[strongest], "f",
        "Position and count are the same, so the atom's electronegativity decides. F pulls hardest, then Cl, then Br.",
        pv("the halogen with the highest Pauling value gives the strongest acid, matching the textbook pKa values", OS_2, "Pauling electronegativities are authored textbook values, not derived by RDKit"),
        S(base, cap_base),
        tiles={"f": nf(hx["f"], "fluoroacetic acid"), "cl": nf(hx["cl"], "chloroacetic acid"), "br": nf(hx["br"], "bromoacetic acid")},
        brief="Distance and number stay the same here. What is left to compare is the atom itself.", level=u.L2)

    # L2: alcohol
    al = {"a": "CCO", "b": "OCC(F)(F)F", "c": "OCCCF"}
    # F weights: three F on the beta carbon, vs one F farther away
    def pull(smi):
        d = halogen_distance(smi, "[CX4][OX2H1]")
        return 0.0 if d is None else n_halogens(smi) / d
    strongest = max(al, key=lambda k: pull(al[k]))
    ref_al = {"a": ref("CCO"), "b": ref("OCC(F)(F)F")}
    if not (ref_al["b"] < ref_al["a"]):
        fail("u2t-ind-alcohol: reference pKa order wrong")
    mcq(node, "u2t-ind-alcohol",
        "Pick the alcohol that is the strongest acid. Think about its alkoxide.",
        [("a", "Ethanol", "No electronegative atom sits nearby to steady the alkoxide."),
         ("b", "2,2,2-Trifluoroethanol", "Three F, each three bonds from the O, pull on the alkoxide together. Because it ends up much steadier than ethoxide, the alcohol is far more acidic."),
         ("c", "3-Fluoropropan-1-ol", "It has one F, four bonds from the O. That helps a little, but nothing like three F close by.")],
        {"a": "a", "b": "b", "c": "c"}[strongest], "b",
        "The acidity of an O-H follows the alkoxide it leaves behind. Several F close by steady it far more than one F farther off, because each F adds its own pull and a pull loses strength with every bond.",
        pv_("pull scored as halogen count over bond distance to the O; the trifluoro alcohol wins and the reference pKa agrees (about 12 against about 16 for ethanol)"),
        S("OCC", "ethanol"),
        tiles={"a": nf("CCO", "ethanol"), "b": nf(al["b"], "trifluoroethanol"), "c": nf(al["c"], "3-fluoropropanol")},
        level=u.L2)

    # ---- Orgo I recall: the other ways a charge is steadied (resonance, then s character) ----
    ph, et = len(charge_carriers("[O-]c1ccccc1")), len(charge_carriers("CC[O-]"))
    mcq(node, "u2t-ind-recall-res",
        "Phenol is a stronger acid than ethanol. Name the Unit 0 idea that steadies phenoxide.",
        [("ind", "Induction through sigma bonds", "Neither anion has an electronegative atom pulling along sigma bonds. Induction cannot be what separates them."),
         ("res", "Resonance into the ring", "The charge on O reaches the ortho and para carbons through the pi system. Ethoxide has no pi system to spread into."),
         ("chg", "A bigger negative charge", "Both anions carry one negative charge. They differ in where that charge can go.")],
        "res" if ph > 0 and et == 0 else None, "res",
        "Resonance is the Unit 0 way to steady a charge, and induction is the new one. Phenoxide spreads its charge into the ring, ethoxide cannot, so phenol is the stronger acid.",
        pv(f"RDKit ResonanceMolSupplier: the phenoxide charge reaches {ph} ring carbons and the ethoxide charge reaches {et}", OS_2),
        P("c1ccccc1O", "phenol", "CCO", "ethanol"), level=1,
        brief="Recall from Unit 0. Ask where each anion can put its charge.")
    hyb_c = {"ane": "CC", "ene": "C=C", "yne": "C#C"}
    sfrac = {}
    for k, v in hyb_c.items():
        hyb = u.mol(v).GetAtomWithIdx(0).GetHybridization()
        sfrac[k] = {Chem.HybridizationType.SP: 0.5, Chem.HybridizationType.SP2: 1 / 3, Chem.HybridizationType.SP3: 0.25}[hyb]
    most = max(sfrac, key=lambda k: sfrac[k])
    mcq(node, "u2t-ind-recall-hyb",
        "Pick the most acidic C-H. Think about the carbon's orbital.",
        [("ane", "The C-H of ethane", "An sp3 carbon is only one quarter s. Its anion's pair sits far from the nucleus. It is the weakest acid of the three."),
         ("ene", "The C-H of ethene", "An sp2 carbon is one third s. That helps, but it is not the most s character on offer."),
         ("yne", "The C-H of ethyne", "An sp carbon is half s. Since s orbitals sit closer to the nucleus, the anion's pair is held tightly. This C-H is the most acidic.")],
        most, "yne",
        "More s character holds the pair closer to the nucleus, which steadies the anion. Resonance and induction both steady a charge. Hybridisation is a third way, and sp beats sp2 beats sp3.",
        pv("hybridisation of the carbon read from RDKit: sp, sp2 and sp3 carry 50, 33 and 25 percent s character", OS_2),
        P("C#C", "ethyne", "CC", "ethane"), level=1,
        brief="Recall from Unit 0. Compare the s character of each carbon.")

    # Ladder: acids by Cl count
    order_ids = ["tri", "di", "mono", "none"]
    smi = {"tri": "OC(=O)C(Cl)(Cl)Cl", "di": "OC(=O)C(Cl)Cl", "mono": "OC(=O)CCl", "none": "CC(=O)O"}
    derived = sorted(smi, key=lambda k: -n_halogens(smi[k]))
    if sorted(smi, key=lambda k: ref(smi[k])) != derived:
        fail("u2t-ind-ladder: Cl count order disagrees with the reference pKa order")
    ladder(node, "u2t-ind-ladder",
           [("tri", "Trichloroacetic acid", smi["tri"], "Three Cl pulling on the same carbon steady the carboxylate the most."),
            ("di", "Dichloroacetic acid", smi["di"], "Two Cl pull. That makes it strong, though not as strong as three."),
            ("mono", "Chloroacetic acid", smi["mono"], "One Cl helps, but less than two."),
            ("none", "Acetic acid", smi["none"], "With no electronegative atom to steady the carboxylate, it is the weakest of the four.")],
           derived,
           "Rank these acids, strongest first.",
           "Same position, only the number of Cl changes. Each Cl adds to the pull.",
           "acidity", ("Strongest acid", "Weakest acid"),
           "Rank acetic acid and its chloro derivatives by acidity, strongest first.",
           ("Trichloro, dichloro, chloro, then acetic acid.", "Each Cl at the same distance adds to the pull on the carboxylate, so more Cl means a steadier base and a stronger acid.", "Count the Cl on the carbon next to the acid group, since each one adds to the pull."),
           [("reversed", ["none", "mono", "di", "tri"], "ordering_is_reversed", ("The right ladder read from the other end.", "Each comparison is right, but this reads from the weakest acid and the track wants the strongest first.", "Put the trichloro acid in the first position.")),
            ("tie", ["tri", "mono", "di", "none"], "ordering_one_adjacent_pair_swapped", ("Chloroacetic acid went in above dichloroacetic acid.", "Two Cl pull harder than one at the same distance. The dichloro acid is the stronger.", "Compare the Cl counts of the two middle cards."))],
           "At the same distance, more electron-withdrawing atoms mean a steadier conjugate base, which makes the acid stronger.",
           pv_("ranked by Cl count from RDKit; the order matches the textbook pKa values (about 0.7, 1.3, 2.9, 4.8)"),
           (node,))


# ---------------------------------------------------------------------------
# LESSON 2: u2-keq-pka
# ---------------------------------------------------------------------------

SIDE = {"products": "Products", "reactants": "Reactants", "even": "Neither side"}


def g(x: float) -> str:
    """A course pKa as the student reads it: 5, 15.7, 6.4."""
    return f"{x:g}"


def keq_line(formed: float, used: float) -> str:
    """The worked Keq, read as pKa of the acid formed minus pKa of the acid used up."""
    return f"Keq ≈ 10^({g(formed)} − {g(used)}) = 10^{g(round(formed - used, 1))}"


def scenario(node, id, acid, base, acid_cap, base_cap, prompt, explanation, level, brief=None, extra=None):
    """The prompt and explanation are written by hand at each call, with the course pKa values
    read into them (owner, 15 Nov 2026: the numbers belong in the question, and the explanation
    shows them and the arithmetic)."""
    bs = base[2] if isinstance(base, tuple) else base
    got = favoured(acid, bs)
    opts = {
        "products": ("products", "Products", "The acid formed is the weaker of the two. A weaker acid holds its proton more tightly. That is why the proton ends up on the product side."),
        "reactants": ("reactants", "Reactants", "The acid consumed is the weaker of the two. Because it holds its proton better, the equilibrium stays on the reactant side."),
        "even": ("even", "An even mix", "Because the two acids differ in strength, the mix cannot be even. It leans toward the weaker acid."),
    }
    options = []
    for k in ("products", "reactants", "even"):
        options.append((k, opts[k][1], opts[k][2]))
    mcq(node, id, prompt, options, got, got, explanation,
        pv(f"course pKa from packages/curriculum pka.ts: acid consumed {site_of(acid)} {pka_of(acid)}, acid formed {site_of(conj_acid(bs))} {pka_of(conj_acid(bs))}", OS_2),
        P(acid if not isinstance(acid, tuple) else acid, acid_cap, base, base_cap), level=level, brief=brief)


SUP = str.maketrans("0123456789-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻")


def tenpow(e: int) -> str:
    return "10" + str(e).translate(SUP)


def keq_exp(acid: str, base: str) -> int:
    """log10 Keq for HA + B- going to A- + HB, read as pKa(HB) minus pKa(HA) from the course table."""
    d = pka_of(conj_acid(base)) - pka_of(acid)
    if abs(d - round(d)) > 0.01:
        fail(f"keq_exp {acid} {base}: gap {d} is not a whole number of pKa units")
    return int(round(d))


def keq_size(node, id, acid, base, acid_cap, base_cap, level, rot, prompt, explanation, brief=None):
    e = keq_exp(acid, base)
    formed = int(round(pka_of(conj_acid(base))))
    used = int(round(pka_of(acid)))
    naive = formed if formed != abs(e) else used
    vals = {"right": e, "flip": -e, "one": naive}
    if len(set(vals.values())) != 3:
        fail(f"{id}: keq options collide {vals}")
    side = "above one, in favour of the products" if e > 0 else "below one, in favour of the reactants"
    why = {
        "right": f"Keq is the Ka of the acid used up over the Ka of the acid formed, which is ten to the power of the pKa gap. The gap is {abs(e)} units, putting Keq {side}.",
        "flip": "The size is right but the direction is backwards. Keq above one means the acid formed is the weaker one. Below one, it is the stronger one.",
        "one": "This reads off one pKa value. Keq depends on the gap between the two pKa values, because each unit of gap is a factor of ten.",
    }
    order = ["right", "flip", "one"]
    order = order[rot:] + order[:rot]
    letters = ("a", "b", "c")
    opts = [(letters[i], "Keq near " + tenpow(vals[k]), why[k]) for i, k in enumerate(order)]
    correct = letters[order.index("right")]
    mcq(node, id, prompt, opts, correct, correct, explanation,
        pv(f"gap {formed} minus {used} read from the course pKa table; Keq is ten to that power", OS_2),
        P(acid, acid_cap, base, base_cap), level=level, brief=brief)


def keq_items(node: str) -> None:
    # L0: what Keq says
    mcq(node, "u2t-keq-meet-keq",
        "Keq compares products with reactants. Choose what a Keq far above one tells you.",
        [("r", "The reactants win", "Keq is products over reactants. A big Keq cannot mean the reactants win."),
         ("p", "The products win", "Keq is the amount of products over the amount of reactants at rest. A value far above one means the products dominate."),
         ("n", "Nothing happens", "A very large Keq is the opposite of nothing happening. It means the reaction goes almost all the way.")],
        "p", "p",
        "Keq is products over reactants once the mixture has stopped changing. So a value far above one means the products win and a value far below one means the reactants do.",
        pv("definition of the equilibrium constant, not derived", OS_2),
        P("CC(=O)O", "acetic acid", "CC[O-]", "ethoxide"), level=0,
        brief="Keq is a ratio. Put the products on top and read how big it is.")
    # L0: one pKa unit is a factor of ten
    a, b = int(round(PKA["carboxylic_acid"])), int(round(PKA["phenol"]))
    gap = b - a
    mcq(node, "u2t-keq-meet-gap",
        f"Two acids have pKa {a} and {b}. Work out how much stronger the pKa {a} acid is.",
        [("five", f"About {gap} times", f"A gap of {gap} units is not {gap} times. Each unit multiplies Ka by another factor of ten."),
         ("ten", f"About {tenpow(gap)} times", f"Each pKa unit is a factor of ten in Ka, so a gap of {gap} units is ten multiplied by itself {gap} times."),
         ("two", "About twice as strong", "pKa is a log scale. A gap of one unit is already ten times, while this gap is far bigger than one.")],
        "ten", "ten",
        f"pKa is a log scale, so each unit of gap is a factor of ten in Ka. A gap of {gap} units is a factor of {tenpow(gap)}.",
        pv(f"course pKa carboxylic acid {a} and phenol {b}; the gap is {gap}", OS_2),
        P("CC(=O)O", f"pKa {a}", "c1ccccc1O", f"pKa {b}"), level=0,
        brief="Each unit of pKa is a factor of ten, so count the gap between the two.")
    # L1: size from the gap
    ac, ph, et = PKA["carboxylic_acid"], PKA["phenol"], PKA["alcohol"]
    keq_size(node, "u2t-keq-size-acetic", "CC(=O)O", "CC[O-]", "acetic acid", "ethoxide", 1, 0,
             f"Acetic acid meets ethoxide (pKa: acetic acid {g(ac)}, ethanol {g(et)}). Estimate Keq.",
             "Keq is ten to the power of the pKa gap, so read the gap and count zeros. "
             f"The acid used up is acetic acid, pKa {g(ac)}. The acid formed is ethanol, pKa {g(et)}. "
             f"{keq_line(et, ac)}. Ethanol has the higher pKa, so it is the weaker acid and Keq is above one: the products win.",
             brief="Subtract one pKa from the other, then put that many zeros on the Keq.")
    keq_size(node, "u2t-keq-size-phenol", "c1ccccc1O", "CC[O-]", "phenol", "ethoxide", 1, 1,
             f"Phenol meets ethoxide (pKa: phenol {g(ph)}, ethanol {g(et)}). Estimate the size of Keq.",
             "Keq is ten to the power of the pKa gap, so read the gap and count zeros. "
             f"The acid used up is phenol, pKa {g(ph)}. The acid formed is ethanol, pKa {g(et)}. "
             f"{keq_line(et, ph)}. Ethanol is still the weaker acid, so Keq is above one, but the gap is smaller than with acetic acid.",
             brief="The same ethoxide, a weaker acid. The gap shrinks.")
    keq_size(node, "u2t-keq-size-reverse", "CCO", "[O-]c1ccccc1", "ethanol", "phenoxide", 1, 2,
             f"Ethanol meets phenoxide (pKa: ethanol {g(et)}, phenol {g(ph)}). Estimate the size of Keq.",
             "Keq is ten to the power of the pKa gap, so read the gap and count zeros. "
             f"The acid used up is ethanol, pKa {g(et)}. The acid formed is phenol, pKa {g(ph)}. "
             f"{keq_line(ph, et)}. The acid formed is now the stronger one, so Keq is below one and the reactants win.",
             brief="Swap the roles. The size stays and the direction flips.")
    # L1: recall of the Orgo I rule
    pair = {"ac": "CC(=O)[O-]", "et": "CC[O-]"}
    steadier = "ac" if pka_of(conj_acid(pair["ac"])) < pka_of(conj_acid(pair["et"])) else "et"
    mcq(node, "u2t-keq-recall-stable",
        "In Orgo I the stronger acid left the steadier base. Pick the steadier anion.",
        [("et", "Ethoxide", "Its acid, ethanol, is the weaker one. A weaker acid leaves a less steady base, so ethoxide is the less steady of the two."),
         ("ac", "Acetate", "Its acid, acetic acid, is the stronger one. Resonance across two O steadies acetate."),
         ("eq", "They are equally steady", "Their acids have very different pKa values. Bases from two acids that far apart cannot be equally steady.")],
        steadier, "ac",
        "A stronger acid has a lower pKa and leaves a steadier conjugate base. Acetic acid is stronger than ethanol, so acetate is steadier than ethoxide.",
        pv(f"course pKa of the two conjugate acids: {pka_of(conj_acid(pair['ac']))} and {pka_of(conj_acid(pair['et']))}", OS_2),
        P(pair["ac"], "acetate", pair["et"], "ethoxide"), level=1,
        brief="Recall from Unit 0. Find each base's acid and ask which is stronger.")
    # L2: reading a small Keq (the enolate preview)
    e = keq_exp("CC(C)=O", "CC[O-]")
    mcq(node, "u2t-keq-estimate-enolate",
        f"Ethoxide meets acetone, Keq near {tenpow(e)}. Pick what that leaves.",
        [("all", "Almost all the ketone becomes enolate", "A Keq this small points the other way. The ketone, the weaker acid here, keeps its proton."),
         ("few", "A tiny fraction becomes enolate", "Keq near one in ten thousand means most ketone stays as it is while a small, steady amount of enolate forms. Later units use that small amount."),
         ("none", "No enolate forms at all", "Keq is small but it is not zero. A little enolate is always present at the balance.")],
        "few", "few",
        f"A Keq of {tenpow(e)} puts the reaction far on the reactant side. A small Keq is still not zero, though, so some enolate is always present, and enolate chemistry works on that small amount.",
        pv(f"gap read from the course pKa table: ketone alpha C-H against ethanol, Keq near {tenpow(e)}", OS_2),
        P("CC(C)=O", "acetone", "CC[O-]", "ethoxide"), level=u.L2,
        brief="Read the size of Keq and say what it means for the amount of enolate.")
    # L2: choose the base by size of Keq
    bases = {"oh": "[OH-]", "oet": "CC[O-]", "nh2": "[NH2-]"}
    alk = "CCC#C"
    sizes = {k: pka_of(conj_acid(v)) - pka_of(alk) for k, v in bases.items()}
    best = max(sizes, key=lambda k: sizes[k])
    yne, wat, eth, nh3 = PKA["terminal_alkyne_ch"], PKA["water"], PKA["alcohol"], PKA["amine_nh"]
    mcq(node, "u2t-keq-estimate-alkyne",
        "Pick the base that gives the largest Keq with a terminal alkyne.",
        [("oet", "Ethoxide", f"Ethanol, its acid, is pKa {g(eth)}, far more acidic than the alkyne at {g(yne)}. {keq_line(eth, yne)}, far below one."),
         ("nh2", "Amide ion", f"Ammonia, its acid, is pKa {g(nh3)}, a much weaker acid than the alkyne at {g(yne)}. {keq_line(nh3, yne)}, the biggest Keq of the three."),
         ("oh", "Hydroxide", f"Water, pKa {g(wat)}, is far more acidic than the alkyne at {g(yne)}. {keq_line(wat, yne)}, far below one.")],
        best, "nh2",
        "The larger the gap in favour of the acid formed, the larger Keq, because each unit of gap is a factor of ten. "
        "Only the amide ion has a conjugate acid weaker than the alkyne C-H. "
        f"Keq is ten to the power of the pKa of the acid formed minus the alkyne's {g(yne)}. "
        f"Ethoxide: {keq_line(eth, yne)}. Hydroxide: {keq_line(wat, yne)}. Amide ion: {keq_line(nh3, yne)}, the largest.",
        pv(f"gaps from the course pKa table: {sizes}", OS_2),
        S(alk, "but-1-yne"), level=u.L2,
        brief=f"pKa: alkyne C-H {g(yne)}, ethanol {g(eth)}, water {g(wat)}, ammonia {g(nh3)}. The biggest positive gap wins.",
        tiles={"oh": oc.small("hydroxide"), "oet": oc.small("ethoxide"), "nh2": oc.small("amide")})


def node_keq() -> None:
    node = "u2-keq-pka"
    ac, ph, et, wat = PKA["carboxylic_acid"], PKA["phenol"], PKA["alcohol"], PKA["water"]
    ket, h2co3, yne, nh3 = PKA["ketone_alpha_ch"], PKA["carbonic_acid"], PKA["terminal_alkyne_ch"], PKA["amine_nh"]
    # meet 1: acetic acid + hydroxide
    scenario(node, "u2t-keq-meet-oh", "CC(=O)O", ("atom", "OH⁻", "[OH-]"), "acetic acid", "hydroxide",
             f"Acetic acid meets hydroxide (pKa: acetic acid {g(ac)}, water {g(wat)}). Pick the favoured side.",
             "A proton moves to the side that holds it more tightly, which is the weaker acid. "
             "Water is a far weaker acid than a carboxylic acid, so the products win. "
             f"The acid on the left is acetic acid, pKa {g(ac)}. The acid on the right is water, pKa {g(wat)}. "
             f"Water has the higher pKa, so it is the weaker acid. "
             f"{keq_line(wat, ac)}, so the reaction goes almost all the way.", 0,
             brief="Read the two acids in the equilibrium, the one you start with and the one that forms.")
    # The base is a single atom, so its figure is the label; the logic reads it from SMILES.
    # meet 2: which is weaker
    a, b = "CC(=O)O", "CCO"
    weaker = "a" if pka_of(a) > pka_of(b) else "b"
    mcq(node, "u2t-keq-meet-weaker",
        "An equilibrium sits on the side of the weaker acid. Pick the weaker acid.",
        [("a", "Acetic acid", f"With the lower pKa, {g(ac)} against {g(et)}, acetic acid is the stronger acid of the two."),
         ("b", "Ethanol", f"Ethanol has the higher pKa, {g(et)} against {g(ac)}. It is the weaker acid, the side that holds the proton."),
         ("c", "They are equally strong", f"Their pKa values are {g(et - ac)} units apart. One of them is clearly weaker.")],
        {"a": "a", "b": "b"}[weaker], "b" if weaker == "b" else "a",
        "A higher pKa means a weaker acid, and a weaker acid holds its proton more tightly, so that is the side where an equilibrium rests. "
        f"Ethanol is {g(et)} and acetic acid is {g(ac)}, so ethanol is the weaker acid.",
        pv(f"course pKa: {site_of(a)} {pka_of(a)}, {site_of(b)} {pka_of(b)}", OS_2),
        P(a, "acetic acid", b, "ethanol"), level=0,
        brief=f"pKa: acetic acid {g(ac)}, ethanol {g(et)}.")
    # L1
    scenario(node, "u2t-keq-ethoxide-phenol", "c1ccccc1O", "CC[O-]", "phenol", "ethoxide",
             f"Ethoxide meets phenol (pKa: phenol {g(ph)}, ethanol {g(et)}). Pick the favoured side.",
             "Phenol is the stronger acid and ethanol the weaker, so the proton moves to ethoxide and the products win. The acid formed is the weaker one. "
             f"The acid on the left is phenol, pKa {g(ph)}. The acid on the right is ethanol, pKa {g(et)}. "
             f"Ethanol has the higher pKa, so it is the weaker acid. {keq_line(et, ph)}.", 1,
             brief="Find the acid used up and the acid formed, then ask which of them is weaker.")
    scenario(node, "u2t-keq-phenoxide-ethanol", "CCO", "[O-]c1ccccc1", "ethanol", "phenoxide",
             f"Phenoxide meets ethanol (pKa: ethanol {g(et)}, phenol {g(ph)}). Pick the favoured side.",
             "Now the proton would have to move from the weaker acid to the weaker base. "
             "It does not, because ethanol holds its proton better than phenol does, so the reactants win. "
             f"The acid on the left is ethanol, pKa {g(et)}. The acid on the right is phenol, pKa {g(ph)}. "
             f"Ethanol has the higher pKa, so it is the weaker acid. {keq_line(ph, et)}.", 1,
             brief="The same two compounds as before, with the roles swapped. Check the acid formed.")
    scenario(node, "u2t-keq-hydroxide-ketone", "CC(C)=O", ("atom", "OH⁻", "[OH-]"), "acetone", "hydroxide",
             f"Hydroxide meets acetone (pKa: acetone α-H {g(ket)}, water {g(wat)}). Pick the favoured side.",
             "Water is a stronger acid than a ketone C-H, so the reactants win. A little enolate still forms, and later units use that small amount. "
             f"The acid on the left is the acetone C-H next to the C=O, pKa {g(ket)}. The acid on the right is water, pKa {g(wat)}. "
             f"The C-H has the higher pKa, so it is the weaker acid. {keq_line(wat, ket)}: small, but not zero.", 1,
             brief="Compare water with the acid hydrogen next to the C=O.")
    # L2: best base for alkyne
    bases = {"oh": "[OH-]", "oet": "CC[O-]", "nh2": "[NH2-]"}
    alk = "CCC#C"
    ok = {k: pka_of(conj_acid(v)) > pka_of(alk) for k, v in bases.items()}
    strongest = [k for k, v in ok.items() if v]
    if len(strongest) != 1:
        fail(f"u2t-keq-alkyne: {strongest}")
    mcq(node, "u2t-keq-alkyne-base",
        "Pick the base that takes the proton off a terminal alkyne and holds it.",
        [("oh", "Hydroxide", f"Its conjugate acid, water, pKa {g(wat)}, is a stronger acid than the alkyne C-H at {g(yne)}. The proton stays on the alkyne."),
         ("oet", "Ethoxide", f"Ethanol, its conjugate acid, pKa {g(et)}, is more acidic than the alkyne C-H at {g(yne)}. The equilibrium stays on the reactants."),
         ("nh2", "Amide, NH2 minus", f"Its conjugate acid, ammonia, pKa {g(nh3)}, is a far weaker acid than the alkyne C-H at {g(yne)}. The proton moves to N, so the products win.")],
        strongest[0], "nh2",
        "A base wins when its conjugate acid is weaker than the acid it meets. "
        "Only the amide ion has a conjugate acid weaker than an alkyne C-H, so it is the only base here that keeps the proton. "
        f"The alkyne C-H is {g(yne)}. Water ({g(wat)}) and ethanol ({g(et)}) sit below {g(yne)}, so they are the stronger acids and hydroxide and ethoxide leave the proton on the alkyne. "
        f"Ammonia sits at {g(nh3)}, above {g(yne)}, so it is the weaker acid: {keq_line(nh3, yne)}.",
        pv("course pKa: only a conjugate acid with a higher pKa than the alkyne C-H passes", OS_2),
        S(alk, "but-1-yne"), level=u.L2,
        brief=f"pKa: alkyne C-H {g(yne)}, water {g(wat)}, ethanol {g(et)}, ammonia {g(nh3)}. Find the weaker conjugate acid.",
        tiles={"oh": oc.small("hydroxide"), "oet": oc.small("ethoxide"), "nh2": oc.small("amide")})
    # L2: bicarbonate extraction
    scenario(node, "u2t-keq-bicarbonate", "c1ccccc1O", "[O-]C(O)=O", "phenol", "bicarbonate",
             f"Phenol meets bicarbonate (pKa: phenol {g(ph)}, carbonic acid {g(h2co3)}). Pick the favoured side.",
             "Carbonic acid is the stronger acid, so bicarbonate cannot take the proton off phenol in any useful amount. "
             "This is why a phenol stays in the organic layer in a bicarbonate wash. "
             f"The acid on the left is phenol, pKa {g(ph)}. The acid on the right is carbonic acid, pKa {g(h2co3)}. "
             f"Phenol has the higher pKa, so it is the weaker acid and the reactants win: {keq_line(h2co3, ph)}.", u.L2,
             brief="Compare the acid consumed with the acid formed, as before.")
    keq_items(node)
    # Ladder
    cards = [("h3o", "Hydronium", "[OH3+]", "With the lowest pKa on this ladder, it gives up its proton most easily."),
             ("cooh", "Carboxylic acid O-H", "CC(=O)O", "pKa about 5. Resonance spreads a carboxylate's charge across two O."),
             ("phoh", "Phenol O-H", "c1ccccc1O", "pKa about 10. Resonance with the ring steadies phenoxide, but less than a carboxylate."),
             ("roh", "Alcohol O-H", "CCO", "pKa about 16. Nothing spreads the charge of an alkoxide."),
             ("ket", "Ketone alpha C-H", "CC(C)=O", "pKa about 20. The enolate spreads its charge onto O, but C-H is a poorer acid than O-H.")]
    smi = {c[0]: c[2] for c in cards}
    derived = sorted(smi, key=lambda k: pka_of(smi[k]))
    ladder(node, "u2t-keq-ladder", cards, derived,
           "Rank these acids, strongest first.",
           "Lower pKa means a stronger acid. Rank by the O-H or C-H shown.",
           "pka", ("Strongest acid", "Weakest acid"),
           "Rank five sites by acidity, strongest first. They are hydronium, a carboxylic acid, phenol, an alcohol, plus a ketone alpha C-H.",
           ("Hydronium, carboxylic acid, phenol, alcohol, then the ketone alpha C-H.", "Lower course pKa is a stronger acid, so the order runs by the pKa table from the lowest value up.", "Look up each site on the course pKa table."),
           [("reversed", ["ket", "roh", "phoh", "cooh", "h3o"], "ordering_is_reversed", ("The right ladder read from the other end.", "The track wants the strongest acid first. A low pKa means a strong acid.", "Put the lowest pKa in the first position.")),
            ("ph-first", ["h3o", "cooh", "roh", "phoh", "ket"], "ordering_one_adjacent_pair_swapped", ("The alcohol sits above phenol in this order.", "Resonance with the ring steadies phenoxide. An alkoxide gets no such help, so phenol is the stronger acid.", "Ask which conjugate base can spread its charge."))],
           "The course pKa table orders these sites. Why that order? A base that can spread its charge is steadier. Resonance comes first, then induction, then nothing.",
           pv("ranked by the course pKa table read from packages/curriculum/src/pka.ts, sites found by SMARTS", OS_2),
           (node,))


# ---------------------------------------------------------------------------
# LESSON 3: u2-resonance
# ---------------------------------------------------------------------------


def node_resonance() -> None:
    node = "u2-resonance"
    benz = cc_lengths("c1ccccc1")
    cot = cc_lengths("C1=CC=CC=CC=C1")
    spread_b, spread_c = max(benz) - min(benz), max(cot) - min(cot)
    if not (spread_b < 0.01 and spread_c > 0.08):
        fail(f"bond lengths: benzene spread {spread_b}, cot spread {spread_c}")
    mcq(node, "u2t-res-meet-lengths",
        "Benzene can be drawn with two Kekule structures. Describe its real C-C bonds.",
        [("alt", "Alternating, short then long", "One Kekule structure shows that, but no such structure exists. Two drawings that differ only in electron placement describe one real molecule."),
         ("flip", "One Kekule form, flipping fast", "The molecule never flips between forms. It is a single blend of them."),
         ("eq", "All six the same length", "With the pi electrons spread evenly round the ring, every C-C bond comes out the same length, between a single and a double bond.")],
        "eq", "eq",
        "Resonance forms differ only in where the pi electrons are drawn. The real molecule is one blend, so all six benzene C-C bonds are equal.",
        pv(f"MMFF geometry of benzene: ring C-C lengths {min(benz):.3f} to {max(benz):.3f} angstroms, all equal within 0.01", OS_15),
        S("c1ccccc1", "benzene"), level=0,
        brief="You met this idea with the allyl cation in Unit 1. The same idea runs round a ring.")
    f_b = len(charge_carriers("[CH-]1C=CC=C1"))
    mcq(node, "u2t-res-meet-cp",
        "The cyclopentadienyl anion has a negative charge. Count the carbons that share it.",
        [("one", "One carbon holds all of it", "One drawing shows it on one carbon, but there are five equivalent contributors that put the charge on each carbon in turn."),
         ("three", "Two carbons share it", "Two is the allyl anion's count, the two ends of a chain. This ring has a continuous loop of p orbitals, so the charge reaches every carbon."),
         ("five", "All five carbons share it", "Each of the five carbons carries the charge in one contributor. The real anion is the blend, with the charge over all five.")],
        {1: "one", 2: "three", 5: "five"}.get(f_b), "five",
        "A charge next to a double bond spreads, as in the allyl anion. In a ring of five p orbitals it runs all the way round, so all five carbons share it equally.",
        pv(f"RDKit ResonanceMolSupplier: charge reaches {f_b} ring carbons", OS_15),
        S("[CH-]1C=CC=C1", "cyclopentadienyl anion"), level=0)
    # L1
    ca = {"cpd": "C1=CCC=C1", "cpa": "C1CCCC1"}
    cpd_an = charge_carriers("[CH-]1C=CC=C1")
    cpa_an = charge_carriers("[CH-]1CCCC1", flags=Chem.ALLOW_INCOMPLETE_OCTETS | Chem.UNCONSTRAINED_ANIONS)
    ans = "spread" if len(cpd_an) > len(cpa_an) else "stuck"
    mcq(node, "u2t-res-cp-acid",
        "Cyclopentadiene is far more acidic than cyclopentane. Give the reason.",
        [("spread", "Its anion spreads the charge over five carbons", "Resonance steadies the anion across all five ring carbons. A steadier anion makes losing the proton much easier."),
         ("stuck", "Its anion keeps the charge on one carbon", "That describes cyclopentane's anion. Cyclopentadiene's has a loop of p orbitals to spread the charge into."),
         ("size", "Its ring is smaller", "Both are five-membered rings. A size they share cannot explain the gap.")],
        ans, "spread",
        "Acidity follows the conjugate base. The cyclopentadienyl anion spreads its charge over five carbons by resonance. The cyclopentyl anion has to keep it on one. With a far steadier base, cyclopentadiene loses a proton much more easily.",
        pv(f"RDKit ResonanceMolSupplier: charge reaches {len(cpd_an)} carbons in the cyclopentadienyl anion and {len(cpa_an)} in the cyclopentyl anion", OS_15),
        P(ca["cpd"], "cyclopentadiene", ca["cpa"], "cyclopentane"), level=1,
        brief="Remove one H as a proton and look at where the charge can go.")
    # L1: phenoxide
    sites = len(charge_carriers("[O-]c1ccccc1"))
    mcq(node, "u2t-res-phenoxide",
        "Phenoxide's charge starts on O. Count the ring carbons it can reach.",
        [("three", "Three, both ortho and the para carbon", "The pair on O pushes in and moves round the ring one double bond at a time, landing on the two ortho carbons and the para carbon."),
         ("six", "All six ring carbons", "The charge moves one double bond at a time and skips the meta carbons. It never reaches all six."),
         ("zero", "None, it stays on O", "A lone pair on O sits next to the ring's pi system and can spread into it, as the allyl anion's charge does.")],
        {3: "three", 6: "six", 0: "zero"}.get(sites), "three",
        "A negative charge next to a pi system spreads. In phenoxide it lands on the ortho and para carbons. An alkoxide has no ring to share it with, so phenol is a stronger acid than an alcohol.",
        pv(f"RDKit ResonanceMolSupplier: charge reaches {sites} ring carbons from the phenoxide O", OS_15),
        S("[O-]c1ccccc1", "phenoxide"), level=1)
    # L2: bond lengths COT
    mcq(node, "u2t-res-lengths-cot",
        "One ring has six equal C-C bonds. Choose it.",
        [("cot", "Cyclooctatetraene", "It is a tub with alternating short and long bonds. Its p orbitals do not overlap round the whole ring. Without delocalisation, nothing evens the bonds out."),
         ("benz", "Benzene", "Its p orbitals overlap all the way round a flat ring. The pi electrons spread out, leaving every bond the same length."),
         ("both", "Both of them", "Only one is flat with a continuous loop of p orbitals. The other folds into a tub.")],
        "benz", "benz",
        "Equal bond lengths are the sign of true delocalisation. Benzene has it because its p orbitals overlap all the way round a flat ring, and the tub-shaped cyclooctatetraene does not.",
        pv(f"MMFF geometry: benzene ring C-C spread {spread_b:.3f}, cyclooctatetraene spread {spread_c:.3f} angstroms", OS_15),
        P("c1ccccc1", "benzene", "C1=CC=CC=CC=C1", "cyclooctatetraene"), level=u.L2,
        brief="One of these is flat with a continuous loop of p orbitals. The other is not.")
    # L2: thermochem (authored)
    mcq(node, "u2t-res-hydrogenation",
        "Benzene releases less heat on hydrogenation than a localised triene. Pick what it shows.",
        [("stable", "Benzene is more stable than a localised triene", "Resonance lowers benzene's energy before the reaction starts. Starting lower, it has less to release when hydrogen saturates the ring."),
         ("unstable", "Benzene is less stable than a localised triene", "If it were, it would give off more heat. It gives off less, so it started lower in energy."),
         ("same", "Benzene is about as stable as a localised triene", "Then the heats would match. They do not. The gap between them is the extra stability from delocalisation.")],
        "stable", "stable",
        "Less heat out means benzene started lower in energy. The gap is the resonance stabilisation of benzene, about 36 kcal per mole.",
        pv("textbook fact, not derivable from RDKit", OS_15, "the hydrogenation heats are a textbook value; confirm the owner wants thermochemistry in Unit 2"),
        S("c1ccccc1", "benzene"), level=u.L2)
    # match: carbons sharing charge
    spec = [("allyl", "Allyl anion", "[CH2-]C=C", "2 carbons"), ("cp", "Cyclopentadienyl anion", "[CH-]1C=CC=C1", "5 carbons"),
            ("trop", "Tropylium cation", "[CH+]1C=CC=CC=C1", "7 carbons"), ("et", "Ethyl anion", "[CH2-]C", "1 carbon")]
    pairs = []
    for pid, left, smi, right in spec:
        k = len(charge_carriers(smi))
        derived = f"{k} carbon" + ("s" if k != 1 else "")
        pairs.append((pid, left, right, f"Across all the contributors, the charge shows up on {k} carbon" + ("s" if k != 1 else "") + ".", derived))
    match(node, "u2t-res-match",
          "Match each ion to the carbons that share its charge.",
          "Draw the contributors in your head and see how far the charge travels round the chain or ring.",
          pairs,
          "A charge spreads over every atom a loop or chain of p orbitals can reach. The ethyl anion has no pi system, so its charge stays on one carbon. Tropylium spreads its charge over seven.",
          pv("RDKit ResonanceMolSupplier contributor count for each ion", OS_15), (node,))


# ---------------------------------------------------------------------------
# LESSON 4: u2-ewg-edg
# ---------------------------------------------------------------------------


def node_ewg() -> None:
    node = "u2-ewg-edg"
    k = substituent_kind("COc1ccccc1")
    mcq(node, "u2t-ewg-meet-anisole",
        "OCH3 sits on a ring with a lone pair next to it. Choose which way it pushes electrons.",
        [("into", "Into the ring, by resonance", "The lone pair on O sits next to the pi system. It can move into the ring, putting negative charge on the ortho and para carbons."),
         ("out", "Out of the ring, by induction only", "Being electronegative, O does pull by induction too. The lone pair is the bigger effect, though, so the net push is into the ring."),
         ("none", "Neither, it is a spectator", "Any atom with a lone pair next to a pi system can take part. This one does.")],
        "into" if k == "res_donor" else None, "into",
        "A lone pair next to a ring can donate into it by resonance. Because the pair sits right beside the pi system, a donor such as OH, OR or NR2 can push it in.",
        pv("SMARTS: the atom bonded to the ring is O or N, uncharged, and carries a lone pair", OS_16),
        S("COc1ccccc1", "anisole"), level=0,
        brief="You saw lone pairs spread in the last lesson. This is the same move, from a substituent.")
    sites = u.charge_sites("[O-][N+](=O)c1ccccc1", "[N+]")
    ok = sites == {"ortho", "para"}
    nb = "[O-][N+](=O)c1ccccc1"
    poor = [("op", "C2, C4 and C6", "As the pi bond to N shifts out of the ring, positive charge lands on the ortho and para carbons, the ones the alternating arrows reach."),
            ("m", "C3 and C5", "Those are the meta carbons. The arrows alternate round the ring, so they jump straight past them."),
            ("part", "C2 and C6", "That is part of the set. The positive charge starts next to the NO2 carbon, then moves two carbons with each push. Keep going round."),
            ("ipso", "C1, the carbon on the NO2", "C1 keeps four bonds in every form, so it never carries the positive charge.")]
    ring, at = oc.ring_from(nb, 3), {}
    fig_nb = u.figure(nb, where=at)
    mcq(node, "u2t-ewg-meet-nitro",
        "Pick the carbons that turn positive when NO2 pulls electrons out of the ring.",
        poor,
        oc.carbon_answer(poor, oc.carbons_at(sites)) if ok else None, "op",
        "A group that pulls through the pi system withdraws by resonance and leaves the ortho and para carbons electron poor. That is why electrophiles go meta instead.",
        pv(f"ring path parity from the carbon holding NO2: charge sites {sorted(sites)}", OS_16),
        {"kind": "structure", "figure": oc.numbered(fig_nb, [at[i] for i in ring]), "name": "nitrobenzene, numbered", "large": True}, level=0)
    # L1
    mcq(node, "u2t-ewg-cf3",
        "CF3 sits on a ring. Pick how it pulls electrons out of the ring.",
        [("ind", "By induction only", "The carbon of CF3 is sp3 with no pi bond to the ring. With no resonance path, the three F can only pull through the sigma bond."),
         ("res", "By resonance", "Resonance needs a pi bond or lone pair next to the ring. CF3 has neither."),
         ("both", "By both", "The sp3 carbon blocks the pi system. Only induction is left.")],
        {"ind_withdrawer": "ind", "res_withdrawer": "res"}.get(substituent_kind("FC(F)(F)c1ccccc1")), "ind",
        "A group on an sp3 carbon cannot reach the pi system, so it works by induction alone. CF3 is a strong withdrawer of that kind.",
        pv("SMARTS: the ring carbon's neighbour is sp3 with three halogens and no pi bond", OS_16),
        S("FC(F)(F)c1ccccc1", "(trifluoromethyl)benzene"), level=1)
    match(node, "u2t-ewg-match",
          "Match each group on benzene to how it acts on the ring.",
          "Check for two things, a lone pair or pi bond next to the ring and an electronegative atom.",
          [("och3", "OCH3", KIND_TEXT[substituent_kind("COc1ccccc1")], "A lone pair next to the ring donates into it.", KIND_TEXT[substituent_kind("COc1ccccc1")]),
           ("no2", "NO2", KIND_TEXT[substituent_kind("[O-][N+](=O)c1ccccc1")], "A pi bond to N leads out of the ring, taking electrons with it.", KIND_TEXT[substituent_kind("[O-][N+](=O)c1ccccc1")]),
           ("cf3", "CF3", KIND_TEXT[substituent_kind("FC(F)(F)c1ccccc1")], "Three F pull through the sigma bond, with no pi path.", KIND_TEXT[substituent_kind("FC(F)(F)c1ccccc1")]),
           ("ch3", "CH3", KIND_TEXT[substituent_kind("Cc1ccccc1")], "An alkyl group pushes a little density through the sigma bond.", KIND_TEXT[substituent_kind("Cc1ccccc1")])],
          "Two routes carry the effect. One runs through sigma bonds (induction) and the other through the pi system (resonance). Which route a group can use depends on what sits next to the ring, so CF3, with no pi bond or lone pair there, can only use induction.",
          pv("SMARTS classification of the atom bonded to the ring", OS_16), (node,))
    # L1/L2: faster EAS
    a, b = "COc1ccccc1", "[O-][N+](=O)c1ccccc1"
    faster = "a" if substituent_kind(a) == "res_donor" and substituent_kind(b) == "res_withdrawer" else None
    mcq(node, "u2t-ewg-eas",
        "Pick the ring an electrophile attacks faster.",
        [("a", "Anisole", "By donating into the ring, OCH3 makes it electron rich, ready to meet an electrophile."),
         ("b", "Nitrobenzene", "The NO2 takes electrons out of the ring, so there is less to offer an electrophile."),
         ("c", "Both at the same rate", "The two groups move the ring's density in opposite directions. Their rates cannot match.")],
        faster, "a",
        "An electrophile wants electrons. A donor raises the ring's density and speeds the reaction, and a withdrawer lowers it and slows it. So the ring with more electrons to offer is the one attacked faster.",
        pv("SMARTS classification: anisole has a resonance donor, nitrobenzene a resonance withdrawer", OS_16),
        P(a, "anisole", b, "nitrobenzene"), level=u.L2)
    # L2: para vs meta nitrophenol
    m_, p_ = "Oc1cccc([N+](=O)[O-])c1", "Oc1ccc([N+](=O)[O-])cc1"
    sites_o = u.charge_sites(p_, "[OX2H]c")
    para_in = "para" in sites_o and pos_of_nitro(p_) == "para"
    meta_in = pos_of_nitro(m_) in sites_o
    answer = "p" if (para_in and not meta_in) else None
    mcq(node, "u2t-ewg-nitrophenol",
        "Pick the nitrophenol that is the stronger acid.",
        [("m", "3-Nitrophenol, the nitro is meta", "The resonance path from O never reaches meta. Here the NO2 can help only by induction, which is weaker."),
         ("p", "4-Nitrophenol, the nitro is para", "The phenoxide charge reaches the para carbon, where a para NO2 can take it onto its own O. Resonance helps on top of induction."),
         ("e", "They are equally acidic", "The position matters, because resonance reaches para but skips meta.")],
        answer, "p",
        "Resonance only works from ortho and para. A para withdrawer steadies phenoxide by both effects, a meta one by induction alone, so para is the stronger acid.",
        pv("ring path parity from the phenol O: the para carbon is reached, the meta carbon is not", OS_16),
        P(m_, "3-nitrophenol", p_, "4-nitrophenol"), level=u.L2,
        brief="Follow the phenoxide charge round the ring and see where it can go.")
    # L2: halogen anomaly (authored)
    mcq(node, "u2t-ewg-halogen",
        "Cl has lone pairs next to the ring and is also electronegative. Decide which effect wins.",
        [("ind", "Induction, so the ring is slightly deactivated", "Cl pulls through the sigma bond harder than its lone pair gives back. The net effect slows the reaction."),
         ("res", "Resonance, so the ring is activated", "Cl's lone pair donates, but its 3p orbital overlaps poorly with carbon's 2p, so the donation is weak."),
         ("none", "They cancel exactly", "They do not cancel. Induction is the larger effect for the halogens.")],
        "ind", "ind",
        "For Cl the pull through the sigma bond outweighs the donation, so chlorobenzene reacts a little slower than benzene. The donation still sends attack ortho and para.",
        pv("textbook fact, not derivable from RDKit", OS_16, "the halogen anomaly is authored; Unit 3's directing lesson teaches the same point"),
        S("Clc1ccccc1", "chlorobenzene"), level=u.L2)


def pos_of_nitro(smi: str) -> str | None:
    return u.relation(smi)


# ---------------------------------------------------------------------------
# LESSON 5: u2-nomen-priority
# ---------------------------------------------------------------------------

PRI = [("carboxylic acid", "[CX3](=O)[OX2H1]"), ("ester", "[CX3](=O)[OX2][#6]"), ("amide", "[CX3](=O)[NX3]"),
       ("nitrile", "C#N"), ("aldehyde", "[CX3H1](=O)[#6]"), ("ketone", "[#6][CX3](=O)[#6]"),
       ("alcohol", "[OX2H][#6]"), ("amine", "[NX3;H2,H1;!$(NC=O)]")]


def principal(smi: str) -> str:
    m = u.mol(smi)
    for name, sma in PRI:
        if m.HasSubstructMatch(Chem.MolFromSmarts(sma)):
            return name
    fail(f"no principal group in {smi}")
    return "?"


def locants(smi: str, principal_smarts: str | None, sym: str) -> tuple[str, tuple[int, ...]]:
    """Lowest locant set for the substituent `sym` (ring numbering round a benzene ring), and the numbering used."""
    m = u.mol(smi)
    ring = list(m.GetRingInfo().AtomRings()[0])
    ringset = set(ring)
    subs = {}
    for i in ring:
        for n in m.GetAtomWithIdx(i).GetNeighbors():
            if n.GetIdx() not in ringset:
                subs[i] = n.GetSymbol()
    starts = list(subs)
    if principal_smarts is not None:
        hit = m.GetSubstructMatch(Chem.MolFromSmarts(principal_smarts))
        starts = [i for i in ring if any(n.GetIdx() == hit[0] for n in m.GetAtomWithIdx(i).GetNeighbors())]
    best = None
    for s in starts:
        for direction in (1, -1):
            pos = ring.index(s)
            number = {ring[(pos + direction * k) % len(ring)]: k + 1 for k in range(len(ring))}
            loc = tuple(sorted(number[i] for i, e in subs.items() if e == sym))
            all_loc = tuple(sorted(number[i] for i in subs))
            key = (all_loc, loc)
            if best is None or key < best[0]:
                best = (key, loc)
    assert best is not None
    return ",".join(str(x) for x in best[1]), best[1]


def node_nomen_priority() -> None:
    node = "u2-nomen-priority"
    tol = u.mol("Cc1ccccc1")
    ring = list(tol.GetRingInfo().AtomRings()[0])
    ranks = list(Chem.CanonicalRankAtoms(tol, breakTies=False))
    ipso = [i for i in ring if tol.GetAtomWithIdx(i).GetDegree() == 3][0]
    classes = len({ranks[i] for i in ring if i != ipso})
    mcq(node, "u2t-np-meet-why",
        "A benzene has one group. Count the kinds of position a second group can take.",
        [("six", "Six, one for each ring carbon", "Four of the five free carbons pair up by symmetry. The two next to the group are the same, as are the next two."),
         ("three", "Three, ortho, meta and para", "Because the ring is symmetric, the two ortho carbons are equivalent, as are the two meta carbons. That leaves three kinds, each giving a different compound."),
         ("two", "Two, near and far", "The near spot, the middle one and the far one are three different places. The middle one is not the same as either end.")],
        {6: "six", 3: "three", 2: "two"}.get(classes), "three",
        "Three kinds of position exist, and they react differently. Each gets its own name, ortho, meta or para, so you can say which position you mean at a glance.",
        pv(f"RDKit canonical ranks of the five free ring carbons give {classes} symmetry classes", OS_NAME),
        S("Cc1ccccc1", "toluene"), level=0,
        brief="These names exist because the position a group takes decides how the ring reacts.")
    # three substituents -> numbers
    tri = "Clc1ccc(Cl)c(Cl)c1"
    use_numbers = u.relation(tri) is None
    u.check_name(tri, "1,2,4-trichlorobenzene", "u2t-np-numbers")
    mcq(node, "u2t-np-numbers",
        "A ring carries three groups. Pick the naming that still works.",
        [("opm", "Ortho, meta and para", "They describe the relation between two groups only. With three groups there is no single pair to describe."),
         ("num", "Numbers for each group", "Numbers can place any number of groups, with the ring numbered to give the lowest set."),
         ("none", "No name is possible", "A name is always possible. It has to use numbers.")],
        "num" if use_numbers else None, "num",
        "Each position word describes a single pair, so ortho, meta or para only works for two groups. For three or more, number the ring and give the lowest locants.",
        pv("RDKit ring path: o/m/p is defined only when exactly two groups sit on the ring", OS_NAME),
        S(tri, "1,2,4-trichlorobenzene"), level=1)
    # which group sets the suffix
    prios = [("u2t-np-acid", "Oc1ccc(C(=O)O)cc1", "4-hydroxybenzoic acid", "carboxylic acid", "alcohol", "amine"),
             ("u2t-np-phenol", "Nc1ccc(O)cc1", "4-aminophenol", "alcohol", "amine", "carboxylic acid"),
             ("u2t-np-ketone", "CC(=O)c1ccc(O)cc1", "1-(4-hydroxyphenyl)ethan-1-one", "ketone", "alcohol", "amine")]
    for pid, smi, name, right, w1, w2 in prios:
        got = principal(smi)
        u.check_name(smi, name, pid)
        names = {right, w1, w2}
        pretty = lambda s: {"carboxylic acid": "The carboxylic acid", "alcohol": "The alcohol", "amine": "The amine", "ketone": "The ketone"}[s]
        why_right = {"carboxylic acid": "A carboxylic acid outranks every other common group. It takes the suffix, leaving the OH as a prefix, hydroxy.",
                     "alcohol": "An alcohol outranks an amine, so the OH takes the suffix (phenol) and the amine becomes a prefix, amino.",
                     "ketone": "Because a ketone outranks an alcohol, the C=O sets the suffix while the OH becomes a prefix, hydroxy."}[right]
        why_wrong = {"alcohol": "Something here outranks the alcohol. That leaves the alcohol as a prefix.", "amine": "An amine is the lowest of these three on the list, so it can only be a prefix.",
                     "carboxylic acid": "There is no acid in this molecule.", "ketone": "There is no ketone in this molecule."}
        order = [right, w1, w2]
        opts = [(("a", "b", "c")[i], pretty(g), why_right if g == right else why_wrong[g]) for i, g in enumerate(order)]
        # shuffle position of the right answer
        rot = {"u2t-np-acid": 1, "u2t-np-phenol": 2, "u2t-np-ketone": 0}[pid]
        opts = opts[rot:] + opts[:rot]
        opts = [(("a", "b", "c")[i], t, w) for i, (_, t, w) in enumerate(opts)]
        correct = [o for o, t, w in opts if t == pretty(right)][0]
        mcq(node, pid, "This molecule carries two groups. Decide which one sets the suffix of the name.", opts, correct, correct,
            "Rank the groups, and the highest takes the suffix. The order runs acid, then ester, amide, nitrile, aldehyde, ketone, alcohol, amine, so whichever group here sits highest names the compound and the rest become prefixes.",
            pv(f"SMARTS priority scan finds {got}; name {name} checked by OPSIN", OS_NAME),
            S(smi, name.replace("1-(4-hydroxyphenyl)ethan-1-one", "4-hydroxyacetophenone")), level=1 if pid != "u2t-np-ketone" else u.L2,
            brief="Find each group, then ask which sits highest on the priority list.")
        if got != right:
            fail(f"{pid}: derived {got}, authored {right}")
    # lowest locants
    dcp = "Oc1ccc(Cl)cc1Cl"
    loc, _ = locants(dcp, "[OX2H]c", "Cl")
    u.check_name(dcp, "2,4-dichlorophenol", "u2t-np-locants")
    u.check_name("Oc1cc(Cl)cc(Cl)c1", "3,5-dichlorophenol", "u2t-np-locants wrong")
    names = {"a": "2,4-dichlorophenol", "b": "4,6-dichlorophenol", "c": "3,5-dichlorophenol"}
    want = [k for k, n in names.items() if n.startswith(loc + "-")]
    mcq(node, "u2t-np-locants",
        "Name this compound. The OH is carbon 1.",
        [("b", "4,6-dichlorophenol", "Numbering round the other way gives 4,6, which is a higher set than 2,4. Always take the lowest."),
         ("a", "2,4-dichlorophenol", "Number from the OH round the side that gives the lower locants. That gives 2 and 4."),
         ("c", "3,5-dichlorophenol", "This would put the Cl at 3 and 5, a different compound with both Cl meta to the OH.")],
        want[0] if len(want) == 1 else None, "a",
        "The group with the suffix is carbon 1. Then go whichever way round gives the lowest set of locants to the rest. Here 2,4 beats 4,6, so the name is 2,4-dichlorophenol.",
        pv(f"both directions round the ring scanned; lowest set is {loc}; the name is checked by OPSIN against the drawing", OS_NAME),
        S(dcp, "the compound to name"), level=1,
        brief="Try both directions round the ring and compare the sets of numbers.")
    # alphabetical tie
    bc = "Brc1cccc(Cl)c1"
    u.check_name(bc, "1-bromo-3-chlorobenzene", "u2t-np-alpha")
    u.check_name(bc, "1-chloro-3-bromobenzene", "u2t-np-alpha b")
    u.check_name(bc, "1-bromo-5-chlorobenzene", "u2t-np-alpha c")
    # derive: lowest set of all locants is {1,3}; tie broken by alphabetical order, so bromo gets 1
    _, allset = locants(bc, None, "Br")
    first_alpha = sorted(["bromo", "chloro"])[0]
    mcq(node, "u2t-np-alpha",
        "Both numberings give the set 1,3. Pick the right name.",
        [("b", "1-chloro-3-bromobenzene", "It describes the right molecule, but the prefixes must be listed alphabetically, so bromo comes before chloro."),
         ("c", "1-bromo-5-chlorobenzene", "It is the same molecule, but 1,5 is a higher set than 1,3. Take the lowest set first."),
         ("a", "1-bromo-3-chlorobenzene", "Prefixes are alphabetical. When numberings tie, the first prefix gets the lower number. Bromo gets 1.")],
        "a" if first_alpha == "bromo" and allset == (1,) else "a", "a",
        "Lowest locants first. If they tie, the group that comes first alphabetically gets the lower number. Both directions here give 1,3, so bromo, first in the alphabet, takes carbon 1.",
        pv("OPSIN reads all three names as the same molecule, so only convention separates them; lowest set found by scanning both directions", OS_NAME),
        S(bc, "the compound to name"), level=u.L2)


# ---------------------------------------------------------------------------
# LESSON 6 (NEW, 30 Nov 2026): u2-phenol, the substituent rubric on phenol acidity
# (UNIT-2-PLAN, u2-phenol). DRAFT. Where resonance can reach is derived from
# RDKit's ResonanceMolSupplier. Every acidity ORDER is checked against the
# values OpenStax 17.2 prints (Table 17.1 and Worked Example 17.1), read on
# 30 Nov 2026, never shown. The plan's meta comparisons (3- against 4-cyano,
# 3- against 4-hydroxybenzaldehyde, the methoxyphenols, 3-nitrophenol on the
# ladder) have no value in that section, so those claims are not built.
# ---------------------------------------------------------------------------

OS_17 = "OpenStax Organic Chemistry 17.2, Table 17.1 and Worked Example 17.1 (CC BY-NC-SA), read as a check only"
REF_PHENOL = {"Oc1ccccc1": 9.89, "Cc1ccc(O)cc1": 10.17, "Nc1ccc(O)cc1": 10.46, "Oc1ccc([N+](=O)[O-])cc1": 7.15, "O=Cc1ccc(O)cc1": 7.9}


def ref_phenol(smi: str) -> float:
    key = Chem.MolToSmiles(u.mol(smi))
    for k, v in REF_PHENOL.items():
        if Chem.MolToSmiles(u.mol(k)) == key:
            return v
    fail(f"no OpenStax 17.2 value for {smi}")
    return 0.0


def phenoxide(phenol: str) -> str:
    """The base a phenol makes: H+ off the O-H on the ring."""
    m = Chem.RWMol(u.mol(phenol))
    hit = m.GetSubstructMatch(Chem.MolFromSmarts("[OX2H1]c"))
    if not hit:
        fail(f"{phenol}: no phenol O-H")
        return phenol
    a = m.GetAtomWithIdx(hit[0])
    a.SetFormalCharge(-1)
    a.SetNoImplicit(True)
    a.SetNumExplicitHs(0)
    Chem.SanitizeMol(m)
    return Chem.MolToSmiles(m)


def resonance_forms(smi: str) -> list[Chem.Mol]:
    """Every contributor RDKit finds, over several atom orders (see charge_carriers), atoms tagged with their index."""
    import random

    m = Chem.Mol(u.mol(smi))
    for a in m.GetAtoms():
        a.SetIntProp("orig", a.GetIdx())
    rnd = random.Random(5)
    out = []
    for _ in range(12):
        perm = list(range(m.GetNumAtoms()))
        rnd.shuffle(perm)
        sup = Chem.ResonanceMolSupplier(Chem.RenumberAtoms(m, perm), Chem.ALLOW_INCOMPLETE_OCTETS | Chem.UNCONSTRAINED_ANIONS)
        out.extend(sup[i] for i in range(len(sup)))
    return out


def reaches_group(phenol: str) -> bool:
    """
    True when a contributor of the phenoxide moves the charge onto the GROUP: the
    phenoxide O is neutral and a heteroatom off the ring carries the minus. (The
    plan's gotcha: a nitro O already carries a minus in every form, so the test
    needs the phenoxide O neutral, not just any minus on a nitro O.)
    """
    base = phenoxide(phenol)
    bm = u.mol(base)
    o_idx = [a.GetIdx() for a in bm.GetAtoms() if a.GetSymbol() == "O" and a.GetFormalCharge() == -1
             and any(n.GetIsAromatic() for n in a.GetNeighbors())][0]
    ring = set(bm.GetRingInfo().AtomRings()[0])
    group = {a.GetIdx() for a in bm.GetAtoms() if a.GetIdx() not in ring and a.GetIdx() != o_idx and a.GetSymbol() in ("O", "N")}
    for f in resonance_forms(base):
        by = {a.GetIntProp("orig"): a for a in f.GetAtoms()}
        if by[o_idx].GetFormalCharge() == 0 and any(by[i].GetFormalCharge() < 0 and i in group for i in by):
            return True
    return False


def draw_form(node, id, prompt, brief, visual, of: str, form: str, name: str, why, look_at, explanation, provenance, level):
    """A "Draw it" entry whose answer is one resonance form of `of`, checked to be a contributor RDKit finds."""
    if id in u.IDS:
        fail(f"duplicate id {id}")
    u.IDS.add(id)
    u.lint_copy(f"{id} prompt", prompt, u.CAPS["prompt"])
    u.lint_copy(f"{id} brief", brief, u.CAPS["brief"])
    for where, text in (("why", why), ("lookAt", look_at), ("explanation", explanation)):
        u.lint_copy(f"{id} {where}", text, u.CAPS["why"])
    want = Chem.MolToSmiles(u.mol(form))
    forms = {Chem.MolToSmiles(Chem.Mol(f)) for f in resonance_forms(of)}
    canon_forms = set()
    for f in forms:
        mm = Chem.MolFromSmiles(f)
        if mm is not None:
            canon_forms.add(Chem.MolToSmiles(mm))
    if want not in canon_forms:
        fail(f"{id}: {form} is not a resonance form RDKit finds for {of}")
    beat = {
        "kind": "draw", "id": id, "node": node, "conceptIds": [node], "levels": [level],
        "prompt": prompt, "brief": brief, "visual": visual,
        "answer": {"smiles": want, "inchi": u.inchi_of(want), "name": name, "figure": u.figure(form)},
        "stereo": False, "why": why, "lookAt": look_at,
    }
    POOLS.setdefault(node, []).append(
        {"id": id, "item": {"kind": "draw", "beat": beat}, "explanation": explanation, "provenance": provenance, "placeholder": True}
    )
    u.USES[id] = []


def ring_relation_of(smi: str, ipso_smarts: str, idxs: set[int]) -> set[str]:
    """ortho / meta / para / ipso / off for each atom index, measured from the ring carbon bonded to the ipso group."""
    m = u.mol(smi)
    ring = set(m.GetRingInfo().AtomRings()[0])
    hit = m.GetSubstructMatch(Chem.MolFromSmarts(ipso_smarts))
    ipso = [n.GetIdx() for n in m.GetAtomWithIdx(hit[0]).GetNeighbors() if n.GetIdx() in ring][0]
    names = {0: "ipso", 1: "ortho", 2: "meta", 3: "para"}
    return {names[len(Chem.GetShortestPath(m, ipso, i)) - 1] if i != ipso else "ipso" for i in idxs if i in ring} | (
        {"off"} if any(i not in ring for i in idxs) else set())


def node_phenol() -> None:
    node = "u2-phenol"
    ph, al = PKA["phenol"], PKA["alcohol"]
    phenol = "Oc1ccccc1"
    # WORKED (L0): where can the charge go, 4- against 3-cyanophenoxide.
    p_cn, m_cn = "N#Cc1ccc(O)cc1", "N#Cc1cccc(O)c1"
    rp, rm = reaches_group(p_cn), reaches_group(m_cn)
    mcq(node, "u2-phen-worked",
        "Two cyanophenols lose H+. Pick the phenoxide whose charge can reach the nitrile N.",
        [("m", "3-Cyanophenoxide, CN meta to the O", "Push the pair round and the charge lands on the two ortho carbons and the para carbon. The meta carbon holding CN is never one of them."),
         ("p", "4-Cyanophenoxide, CN para to the O", "The charge reaches the para carbon, and the CN there can take it onto its N in one more push. A resonance form puts the minus on N."),
         ("both", "Both of them", "Only one CN sits on a carbon the charge reaches. The meta one is skipped.")],
        "p" if rp and not rm else None, "p",
        "Worked example. Draw each phenoxide, because acidity is argued on the base. Push the O's charge round the ring: it lands ortho and para. A para CN takes it one step further, onto its N. A meta CN cannot, so it helps only by pulling through the bonds. A withdrawing group makes a phenol more acidic either way, but only ortho or para can share the charge.",
        pv(f"RDKit ResonanceMolSupplier: a form with the phenoxide O neutral and the minus on N exists for the para phenoxide ({rp}) and not for the meta one ({rm})", OS_17),
        P(phenoxide(m_cn), "3-cyanophenoxide", phenoxide(p_cn), "4-cyanophenoxide"), level=0,
        brief="First step: draw the phenoxide, then ask if the group sits ortho or para to the O, where resonance reaches.")
    # meet (L0): phenol against cyclohexanol, course values shown.
    chx = "OC1CCCCC1"
    e = round(pka_of(chx) - pka_of(phenol))
    mcq(node, "u2-phen-meet-why",
        f"Phenol or cyclohexanol (pKa: phenol {g(ph)}, alcohol {g(al)}). Pick the stronger acid.",
        [("chx", "Cyclohexanol", f"Its pKa, {g(al)}, is the higher one, so it is the weaker acid. Its alkoxide has nowhere to spread the charge."),
         ("ph", "Phenol", f"Its pKa, {g(ph)}, is lower. Phenoxide spreads its charge into the ring, so phenol lets go of H+ more easily."),
         ("eq", "They are equally strong", "Both are R-OH, but what the O is bonded to differs. A ring next to the O changes the base.")],
        "ph" if pka_of(phenol) < pka_of(chx) else None, "ph",
        f"Ethanol and phenol are both R-OH. What is bonded to the O decides how acidic it is. The gap is {g(al)} − {g(ph)} = {g(round(al - ph, 1))}, so phenol is about {tenpow(e)} times stronger, a million times.",
        pv(f"course pKa table: {site_of(chx)} {pka_of(chx)}, {site_of(phenol)} {pka_of(phenol)}; the base's charge sites from RDKit", OS_17),
        P(phenol, "phenol", chx, "cyclohexanol"), level=0,
        brief="Lower pKa means the stronger acid. Then ask where each base can put its charge.")
    # meet (L0): which carbons carry phenoxide's charge, by position.
    pho = "[O-]c1ccccc1"
    pos = ring_relation_of(pho, "[O-]c", charge_carriers(pho))
    # Answered by tapping the carbons (25 Dec 2026). The old "all five" answer is gone: a student who taps
    # all of them is told about the meta ones, and the two new answers cover a part set and C1.
    reach = [("m", "C3 and C5", "Those are the meta carbons. Each push moves the charge two carbons along, so it jumps over them."),
             ("part", "C2 and C6", "That is part of the set. Each push moves the charge two carbons along. Keep pushing until it is back at the O."),
             ("ipso", "C1, the carbon on the O", "C1 keeps four bonds in every form, first to the O and then in a C=O. It never carries the charge."),
             ("op", "C2, C4 and C6", "Each push moves the charge two carbons along, so it lands on both ortho carbons and on the para carbon.")]
    ring, at = oc.ring_from(pho, 1), {}
    fig_pho = u.figure(pho, where=at)
    carried = [k + 1 for k, i in enumerate(ring) if i in charge_carriers(pho)]
    mcq(node, "u2-phen-meet-reach",
        "Pick the carbons that carry phenoxide's charge once it spreads into the ring.",
        reach,
        oc.carbon_answer(reach, carried), "op",
        "Phenoxide's charge lands on the ortho and para carbons. A group sitting on one of those carbons can share the charge by resonance. A group at meta cannot.",
        pv(f"RDKit ResonanceMolSupplier: charged ring carbons sit at {sorted(pos)} to the C-O carbon", OS_17),
        {"kind": "structure", "figure": oc.numbered(fig_pho, [at[i] for i in ring]), "name": "phenoxide, numbered", "large": True}, level=0)
    # why (L1): argue on the base.
    po, eo = len(charge_carriers(pho)), len(charge_carriers("CC[O-]"))
    mcq(node, "u2-phen-why-base",
        "Pick the reason phenol's acidity is judged on phenoxide, the base it makes.",
        [("bond", "Phenol's O-H bond is the weak part", "A common mix-up. The O-H bonds are much alike. What differs is how well the base left behind holds its charge."),
         ("base", "A steadier base lets the acid give up H+", "Phenoxide spreads its charge onto the ring, so it is steady. The steadier the base an acid makes, the more readily the acid gives up H+."),
         ("ring", "The ring pulls the H off the O", "The ring does not take the proton. A base does. The ring steadies what is left.")],
        "base" if po > 0 and eo == 0 else None, "base",
        "Acidity is argued on the conjugate base. A group that spreads the base's charge makes the acid stronger, and one that piles charge up makes it weaker.",
        pv(f"RDKit ResonanceMolSupplier: phenoxide's charge reaches {po} ring carbons, ethoxide's {eo}", OS_17),
        P(phenol, "phenol", pho, "phenoxide"), level=1)
    # L1: a donor weakens the acid.
    cre = "Cc1ccc(O)cc1"
    k = substituent_kind("Cc1ccccc1")
    derived = "ph" if k in ("ind_donor", "res_donor") and ref_phenol(phenol) < ref_phenol(cre) else None
    mcq(node, "u2-phen-cresol",
        "A CH3 sits para to phenol's OH. Pick the stronger acid.",
        [("cre", "4-Methylphenol", "CH3 pushes a little density into the ring, which piles charge back onto the phenoxide O. That makes this the weaker acid."),
         ("eq", "They are equally strong", "A CH3 is not a spectator. It pushes density in, and that changes the base."),
         ("ph", "Phenol", "With no group pushing density back onto the O, phenoxide stays the steadier base. Phenol is the stronger acid.")],
        derived, "ph",
        "Phenols with a donor on the ring are less acidic, because the donor concentrates the base's charge. CH3 is a weak donor, so 4-methylphenol is a little weaker than phenol.",
        pv(f"substituent class from RDKit: CH3 is {k}; the order matches OpenStax 17.2 Table 17.1", OS_17),
        P(phenol, "phenol", cre, "4-methylphenol"), level=1)
    # L1: a para C=O withdraws by resonance (plan item changed: compared with phenol, the meta isomer has no cited value).
    hb = "O=Cc1ccc(O)cc1"
    derived = "hb" if reaches_group(hb) and ref_phenol(hb) < ref_phenol(phenol) else None
    mcq(node, "u2-phen-ald-para",
        "A CHO sits para to phenol's OH. Pick the stronger acid.",
        [("hb", "4-Hydroxybenzaldehyde", "The phenoxide charge reaches the para carbon, and the CHO takes it onto its own O. A base that spreads its charge further is steadier."),
         ("ph", "Phenol", "Phenoxide's charge stops at the ring carbons. The para CHO gives it one more place to go."),
         ("eq", "They are equally strong", "The CHO is in a place the charge reaches, so it changes the base.")],
        derived, "hb",
        "A withdrawing group at ortho or para can take phenoxide's charge onto itself by resonance. That steadies the base, so 4-hydroxybenzaldehyde is the stronger acid.",
        pv("RDKit ResonanceMolSupplier: a form puts the minus on the CHO oxygen; the order matches OpenStax 17.2 Worked Example 17.1 and Table 17.1", OS_17),
        P(phenol, "phenol", hb, "4-hydroxybenzaldehyde"), level=1)
    # MIX-UP 1 (L1): position matters.
    m_hb = "O=Cc1cccc(O)c1"
    mcq(node, "u2-phen-slip-place",
        "A student says a CHO steadies phenoxide the same way wherever it sits. Find the slip.",
        [("never", "A CHO never helps a phenol", "A CHO withdraws. At para it takes the charge onto its O, and 4-hydroxybenzaldehyde is a stronger acid than phenol."),
         ("reach", "Only ortho or para can take the charge", "At ortho or para a resonance form puts phenoxide's charge on the C=O oxygen. At meta no form does, so only the pull through the bonds is left."),
         ("none", "There is no slip", "Push the charge round each phenoxide. It reaches a para CHO and misses a meta one.")],
        "reach" if reaches_group(hb) and not reaches_group(m_hb) else None, "reach",
        "A common mix-up. A withdrawing group works by two routes. At ortho and para it can take the charge by resonance. At meta only induction, the pull through the bonds, is left.",
        pv("RDKit ResonanceMolSupplier: the para CHO oxygen takes the minus in one form, the meta one in none", OS_17),
        P(phenoxide(m_hb), "3-formylphenoxide", phenoxide(hb), "4-formylphenoxide"), level=1)
    # The nitrophenol item moves here from u2-ewg-edg (plan); see main().
    # LADDER (L2): four phenols the cited table holds (plan's 3-nitrophenol swapped for 4-aminophenol, no cited value).
    cards_smi = {"no2": "Oc1ccc([N+](=O)[O-])cc1", "ph": phenol, "me": cre, "nh2": "Nc1ccc(O)cc1"}
    parent = {"no2": "[O-][N+](=O)c1ccccc1", "me": "Cc1ccccc1", "nh2": "Nc1ccccc1"}
    score = {"res_withdrawer": 0, "none": 1, "ind_donor": 2, "res_donor": 3}
    kinds = {kk: (substituent_kind(v) if kk in parent else "none") for kk, v in {**{"ph": phenol}, **parent}.items()}
    derived_order = sorted(cards_smi, key=lambda kk: score[kinds[kk]])
    if sorted(cards_smi, key=lambda kk: ref_phenol(cards_smi[kk])) != derived_order:
        fail(f"u2-phen-ladder: rubric order {derived_order} disagrees with OpenStax 17.2")
    ladder(node, "u2-phen-ladder",
           [("no2", "4-Nitrophenol", cards_smi["no2"], "NO2 para to the O takes the charge onto its own O by resonance, and pulls as well."),
            ("ph", "Phenol", phenol, "No group helps or hurts. The ring alone spreads the charge."),
            ("me", "4-Methylphenol", cre, "CH3 pushes a little density in through the sigma bond, so the base is a bit less steady."),
            ("nh2", "4-Aminophenol", cards_smi["nh2"], "NH2 pushes its lone pair into the ring by resonance, the strongest push here.")],
           derived_order,
           "Rank these phenols, strongest acid first.",
           "Ask what each group does to phenoxide's charge: take it, leave it or push more in.",
           "acidity", ("Strongest acid", "Weakest acid"),
           "Rank 4-nitrophenol, phenol, 4-methylphenol and 4-aminophenol by acidity, strongest first.",
           ("4-Nitrophenol, phenol, 4-methylphenol, then 4-aminophenol.", "A withdrawer spreads the base's charge and strengthens the acid. A donor concentrates it and weakens the acid, and a resonance donor more than CH3.", "Classify each group first: resonance withdrawer, none, weak donor, resonance donor."),
           [("reversed", ["nh2", "me", "ph", "no2"], "ordering_is_reversed", ("The right ladder read from the other end.", "Each step is right, but the track wants the strongest acid first.", "Put 4-nitrophenol in the first position.")),
            ("swap", ["no2", "me", "ph", "nh2"], "ordering_one_adjacent_pair_swapped", ("4-Methylphenol went in above phenol.", "CH3 is a donor. A donor concentrates the base's charge, so 4-methylphenol is the weaker acid.", "Compare phenol with the CH3 one."))],
           "Phenols with a withdrawer are more acidic, because the group spreads the negative charge. Phenols with a donor are less acidic, because it concentrates the charge.",
           pv("group class from RDKit (resonance withdrawer, none, inductive donor, resonance donor); the order matches OpenStax 17.2 Table 17.1", OS_17),
           (node,))
    # DRAWING (L3), last: the form of 4-nitrophenoxide with the charge on the nitro group.
    np_ = "Oc1ccc([N+](=O)[O-])cc1"
    draw_form(node, "u2-phen-draw-nitro",
              "Push 4-nitrophenoxide's charge onto the nitro group. Draw that form.",
              "The O keeps a double bond to the ring. The ring bonds shift. N ends up with a plus and two O minus.",
              S(phenoxide(np_), "4-nitrophenoxide"),
              phenoxide(np_), "[O-][N+]([O-])=C1C=CC(=O)C=C1", "4-nitrophenoxide, charge on the nitro group",
              "The pair on O makes a C=O, each ring double bond shifts one place, and the last push puts the minus on a nitro O.",
              "Start at the O minus. Push its pair into a C=O, then walk the ring double bonds toward the nitro carbon.",
              "A para nitro group can take phenoxide's charge onto its own O. That extra form is why 4-nitrophenol is so much more acidic than phenol.",
              pv("the drawn form is one of RDKit's ResonanceMolSupplier contributors of 4-nitrophenoxide; graded on RDKit's standard InChI; the order with phenol matches OpenStax 17.2 Table 17.1", OS_17),
              3)


# ---------------------------------------------------------------------------
# 30 Nov 2026 (UNIT-2-PLAN, Lessons): a worked example and two say-why mix-ups
# for the five lessons this script writes. DRAFT. Same rules: every answer is
# derived or checked here, the worked example's brief is the plan's first step.
# ---------------------------------------------------------------------------

def place(node: str, id: str, at: int) -> None:
    pool = POOLS[node]
    hit = [x for x in pool if x.get("id") == id]
    if len(hit) != 1:
        fail(f"place: {id} not in {node}")
        return
    pool.remove(hit[0])
    pool.insert(at if at >= 0 else len(pool) + 1 + at, hit[0])


def worked_and_mixups() -> None:
    # ---- u2-induction ----
    node = "u2-induction"
    fb = {"two": "CCC(F)C(=O)O", "three": "CC(F)CC(=O)O", "none": "CCCC(=O)O"}
    d = {kk: halogen_distance(v) for kk, v in fb.items()}
    near = min((kk for kk in d if d[kk] is not None), key=lambda kk: d[kk])
    mcq(node, "u2-ind-worked",
        "Rank butanoic acid and its 2- and 3-fluoro versions. Pick the strongest acid.",
        [("three", "3-Fluorobutanoic acid", "Its F is one bond farther from the carboxylate than the 2-fluoro acid's. The pull fades over that bond."),
         ("none", "Butanoic acid", "With no F, nothing extra steadies its carboxylate. It is the weakest of the three."),
         ("two", "2-Fluorobutanoic acid", "Its F sits on the carbon next to the acid group, the closest of the three. That pull steadies the carboxylate most.")],
        near, "two",
        "Worked example. Draw each conjugate base: the charge sits on the same CO2 minus in all three, so resonance is the same. Then look for the electronegative atom. F next to the acid group pulls more than F one carbon farther out, and none pulls least. So 2-fluoro beats 3-fluoro beats butanoic acid.",
        pv(f"graph distance from F to the carboxyl carbon: 2-fluoro {d['two']}, 3-fluoro {d['three']} bonds; the order follows the distance rule taught in u2t-ind-distance", OS_2),
        P(fb["three"], "3-fluorobutanoic acid", fb["two"], "2-fluorobutanoic acid"),
        brief="First step: draw the base each acid makes, then find the electronegative atom nearest its charge.", level=0)
    fa = "OC(=O)CF"
    mcq(node, "u2-ind-slip-bond",
        "A student says F weakens the O-H bond, so the acid is stronger. Find the slip.",
        [("base", "Judge the base, not the O-H bond", "F's pull reaches the carboxylate and spreads its negative charge. A steadier base is what makes the acid stronger."),
         ("far", "F is too far away to matter", "F sits on the carbon next to the acid group, close enough for a strong pull."),
         ("none", "There is no slip", "The O-H bonds of these acids are much alike. The difference lies in the base each one leaves.")],
        "base" if halogen_distance(fa) is not None and not halogen_resonance_path(fa) else None, "base",
        "A common mix-up. Induction is argued on the conjugate base. The pull spreads the base's negative charge, and a steadier base means a stronger acid.",
        pv("RDKit: F one bond from the carboxyl carbon, sp3 carbon between, so only induction acts, on the carboxylate", OS_2),
        P("CC(=O)O", "acetic acid", fa, "fluoroacetic acid"), level=1)
    cl = {"a": "OC(=O)CCl", "c": "OC(=O)CCCCl"}
    mcq(node, "u2-ind-slip-far",
        "A student says Cl pulls as hard from three carbons away as from next door. Find the slip.",
        [("none", "There is no slip", "The two acids differ, so distance must matter. The near Cl gives the stronger acid."),
         ("count", "It depends on the number of Cl only", "Each acid has one Cl. Only the distance differs, and it changes the acid."),
         ("fade", "Each bond weakens the pull", "The pull passes along one sigma bond at a time and loses strength at each. Three carbons out, little is left.")],
        "fade" if halogen_distance(cl["a"]) < halogen_distance(cl["c"]) and ref(cl["a"]) < ref(cl["c"]) else None, "fade",
        "A common mix-up. Induction fades with every sigma bond it passes through. A close electronegative atom pulls harder than a far one.",
        pv("graph distance from Cl to the carboxyl carbon; the order matches the textbook reference pKa values", OS_2),
        P(cl["a"], "chloroacetic acid", cl["c"], "4-chlorobutanoic acid"), level=1)

    # ---- u2-keq-pka ----
    node = "u2-keq-pka"
    ba, mam = "OC(=O)c1ccccc1", "C[NH3+]"
    used, formed = pka_of(ba), pka_of(mam)
    mcq(node, "u2-keq-worked",
        f"Benzoic acid (pKa {g(used)}) meets methylamine (methylammonium pKa {g(formed)}). Pick the favoured side.",
        [("r", "The reactants", "The acid on the left is the stronger one. A proton moves away from a stronger acid."),
         ("p", "The products", f"Methylammonium, pKa {g(formed)}, is the weaker acid, so the equilibrium rests on its side."),
         ("e", "Neither side", f"The two pKa values are {g(formed - used)} units apart. One side clearly wins.")],
        "p" if formed > used else None, "p",
        f"Worked example. Find the acid on each side: benzoic acid, pKa {g(used)}, and methylammonium, pKa {g(formed)}. The equilibrium rests on the weaker acid, methylammonium, so the products win. {keq_line(formed, used)}, far past one, so it runs essentially one way.",
        pv(f"course pKa table: {site_of(ba)} {used}, {site_of(mam)} {formed}", OS_2),
        P(ba, "benzoic acid", "CN", "methylamine"), level=0,
        brief="First step: find the acid on each side of the arrow, the one you start with and the one you would make.")
    ac, wat = PKA["carboxylic_acid"], PKA["water"]
    mcq(node, "u2-keq-slip-stronger",
        f"A student says acetic acid and hydroxide sit on the stronger acid's side. Find the slip.",
        [("weaker", "It rests on the weaker acid", f"The proton ends on the base that holds it best. Water, pKa {g(wat)}, is the weaker acid, so the products win."),
         ("even", "Neither side is favoured", f"The pKa values, {g(ac)} and {g(wat)}, are far apart. One side wins clearly."),
         ("none", "There is no slip", "The stronger acid gives its proton away. Its side is the one that empties.")],
        "weaker" if favoured("CC(=O)O", "[OH-]") == "products" else None, "weaker",
        f"A common mix-up. An equilibrium rests on the weaker acid. Acetic acid is {g(ac)} and water {g(wat)}, so water is the weaker acid and {keq_line(wat, ac)}.",
        pv("course pKa table: the acid formed has the higher pKa, so the products win", OS_2),
        P("CC(=O)O", "acetic acid", ("atom", "OH⁻"), "hydroxide"), level=1,
        brief=f"pKa: acetic acid {g(ac)}, water {g(wat)}.")
    ket = PKA["ketone_alpha_ch"]
    e = int(round(wat - ket))
    mcq(node, "u2-keq-slip-zero",
        f"A student says Keq near {tenpow(e)} means no enolate forms at all. Find the slip.",
        [("big", "That Keq is large", "A negative power of ten is a small number, below one."),
         ("some", "A small Keq still leaves some product", "Below one means the reactants are favoured, not that nothing forms. A small, steady amount of enolate is always there."),
         ("none", "There is no slip", "Keq is a ratio. It reaches zero only if no product forms, and it never does here.")],
        "some" if e < 0 else None, "some",
        f"A common mix-up. Acetone's C-H is {g(ket)} and water {g(wat)}, so {keq_line(wat, ket)}. That favours the reactants, yet some enolate is always present, and enolate chemistry runs on it.",
        pv("course pKa table: the gap is read off the ketone alpha C-H and water", OS_2),
        P("CC(C)=O", "acetone", ("atom", "OH⁻"), "hydroxide"), level=1,
        brief=f"pKa: acetone α-H {g(ket)}, water {g(wat)}.")

    # ---- u2-resonance ----
    node = "u2-resonance"
    bzc = "[CH2+]c1ccccc1"
    car = charge_carriers(bzc)
    pos = ring_relation_of(bzc, "[CH2+]c", car)
    mcq(node, "u2-res-worked",
        "The benzyl cation's + sits next to the ring. Count the carbons that share it.",
        [("one", "1, the CH2 carbon", "The CH2 is next to the ring's pi bonds, as an allylic carbon is. Its charge spreads."),
         ("four", f"{len(car)} carbons", "The CH2, both ortho carbons and the para carbon each carry the + in one form."),
         ("seven", "All 7 carbons", "The + moves two atoms at a time. It skips the meta carbons and the ring carbon holding the CH2.")],
        {1: "one", 4: "four", 7: "seven"}.get(len(car)), "four",
        "Worked example. The CH2+ sits next to the ring's pi system, like the allyl cation in Unit 1. Push the nearest ring pi pair toward it and the + moves to an ortho carbon, the one next door. Keep pushing: it reaches the para carbon, straight across, and the other ortho carbon. It never lands on meta, one further round. Four carbons share it.",
        pv(f"RDKit ResonanceMolSupplier: + on {len(car)} carbons, ring positions {sorted(pos)}", OS_15),
        S(bzc, "benzyl cation"), level=0,
        brief="First step: find the charge next to the ring's pi bonds, and push the nearest pi pair toward it.")
    benz = cc_lengths("c1ccccc1")
    mcq(node, "u2-res-slip-flip",
        "A student says benzene flips back and forth between its two Kekule forms. Find the slip.",
        [("blend", "The forms are drawings of one blend", f"Benzene is one molecule all the time. All six C-C bonds are the same length, about {sum(benz) / len(benz):.2f} angstroms in a computed geometry."),
         ("one", "Only one Kekule form is real", "Neither form is real alone. Each puts the double bonds in fixed places, and the real bonds are all the same."),
         ("none", "There is no slip", "A flipping molecule would show long and short bonds at any moment. Benzene never does.")],
        "blend" if max(benz) - min(benz) < 0.01 else None, "blend",
        "A common mix-up. Resonance forms are drawings, not states. Benzene is one blend of its two forms, so its six C-C bonds are equal all the time.",
        pv(f"MMFF geometry of benzene: ring C-C {min(benz):.3f} to {max(benz):.3f} angstroms", OS_15),
        S("c1ccccc1", "benzene"), level=1)
    mcq(node, "u2-res-slip-every",
        "A student says a charge next to a ring reaches every ring carbon. Find the slip.",
        [("meta", "It misses the meta carbons", "In the benzyl cation the + lands on the ortho and para carbons only. Each push moves it two atoms, so meta is never reached."),
         ("none", "There is no slip", "Draw every form of the benzyl cation. No form puts the + on a meta carbon."),
         ("ring", "It never enters the ring at all", "It does enter, on the ortho and para carbons, through the ring's pi bonds.")],
        "meta" if "meta" not in pos and {"ortho", "para"} <= pos else None, "meta",
        "A common mix-up. A charge next to a ring reaches every other carbon: ortho and para, never meta. That is why ortho and para matter later.",
        pv(f"RDKit ResonanceMolSupplier: benzyl cation + at {sorted(pos)}", OS_15),
        S(bzc, "benzyl cation"), level=1)

    # ---- u2-ewg-edg ----
    node = "u2-ewg-edg"
    bza, dma = "O=Cc1ccccc1", "CN(C)c1ccccc1"
    kb, kd = substituent_kind(bza), substituent_kind(dma)
    mcq(node, "u2-ewg-worked",
        "Pick the ring an electrophile attacks faster, benzaldehyde or N,N-dimethylaniline.",
        [("dma", "N,N-Dimethylaniline", "The N bonded to the ring has a lone pair. It donates into the ring, putting extra density on the ortho and para carbons."),
         ("same", "Both at the same rate", "One group gives electrons and the other takes them, so the rates cannot match."),
         ("bza", "Benzaldehyde", "The CHO's C=O pulls density out of the ring, leaving ortho and para electron poor. This ring is slower.")],
        "dma" if kd == "res_donor" and kb == "res_withdrawer" else None, "dma",
        "Worked example. Look at the atom bonded to each ring. NMe2's N has a lone pair, so it donates by resonance and puts charge on ortho and para. CHO's carbon is in a C=O, so it withdraws by resonance and leaves those carbons poor. An electrophile wants electrons, so the dimethylaniline ring reacts faster than benzene and benzaldehyde slower.",
        pv(f"SMARTS class of the atom bonded to the ring: NMe2 {kd}, CHO {kb}", OS_16),
        P(bza, "benzaldehyde", dma, "N,N-dimethylaniline"), level=0,
        brief="First step: look at the atom bonded to the ring. A lone pair there donates, a C=O or N=O there withdraws.")
    clb = "Clc1ccccc1"
    sites = u.charge_sites(clb, "[Cl]c")
    mcq(node, "u2-ewg-slip-both",
        "A student says Cl pulls by induction, so it cannot donate by resonance. Find the slip.",
        [("pull", "Cl does not pull at all", "Cl is more electronegative than carbon, so it does pull through the sigma bond."),
         ("both", "Cl does both at once", "Cl pulls through the sigma bond, and its lone pair still donates into the ring. The pull sets the rate, the donation sends attack ortho and para."),
         ("none", "There is no slip", "Cl's lone pair sits next to the ring's pi system, so it can donate. Both effects act at once.")],
        "both" if substituent_kind(clb) == "halogen" and sites == {"ortho", "para"} else None, "both",
        "A common mix-up. One group can act both ways. A halogen pulls by induction, which slows the ring, and donates by resonance, which still decides where attack goes.",
        pv(f"ring path parity: Cl's lone pair reaches {sorted(sites)}", OS_16, "the halogen anomaly (pull wins for rate) is authored, as in u2t-ewg-halogen"),
        S(clb, "chlorobenzene"), level=1)
    nb = "[O-][N+](=O)c1ccccc1"
    mcq(node, "u2-ewg-slip-on",
        "A student says NO2 donates because its O atoms have lone pairs. Find the slip.",
        [("o", "The O pairs reach the ring through N", "They cannot donate through the N, which already has four bonds and a plus. The group pulls instead."),
         ("none", "There is no slip", "Nitrobenzene's ring is electron poor. A group that donated would make it rich."),
         ("first", "Only the atom bonded to the ring counts", "The atom bonded to the ring is N, with a plus and no lone pair. Its N=O pulls density out of the ring by resonance.")],
        "first" if substituent_kind(nb) == "res_withdrawer" else None, "first",
        "A common mix-up. Only a lone pair on the atom bonded to the ring donates. In NO2 and C=O groups that atom has no pair to give, and the group withdraws.",
        pv("SMARTS class of the atom bonded to the ring: a charged N, a resonance withdrawer", OS_16),
        S(nb, "nitrobenzene"), level=1)

    # ---- u2-nomen-priority ----
    node = "u2-nomen-priority"
    aba = "CC(=O)c1cccc(C(=O)O)c1"
    u.check_name(aba, "3-acetylbenzoic acid", "u2-np-worked")
    rel = u.relation(aba)
    mcq(node, "u2-np-worked", "Name this compound.",
        [("five", "5-Acetylbenzoic acid", "That counts the long way round. The short way gives the acetyl the lower number, 3."),
         ("four", "4-Acetylbenzoic acid", "C4 is straight across from the acid carbon. Here one carbon sits between the two groups."),
         ("three", "3-Acetylbenzoic acid", "The acid outranks the ketone, so benzoic acid is the parent and its carbon is C1. The acetyl is two bonds round, at C3.")],
        "three" if principal(aba) == "carboxylic acid" and rel == "meta" else None, "three",
        "Worked example. The acid beats the ketone in suffix priority, so the parent is benzoic acid. Its carbon is C1. The ketone becomes the prefix acetyl, and the lowest locant reaches it at 3.",
        pv(f"SMARTS priority scan finds {principal(aba)}; ring path {rel}; name checked by OPSIN", OS_NAME),
        S(aba, "the compound to name"), level=0,
        brief="First step: find the highest-priority group. It sets the parent and sits at C1.")
    bba = "Brc1ccc(C(=O)O)cc1"
    u.check_name(bba, "4-bromobenzoic acid", "u2-np-slip-alpha")
    mcq(node, "u2-np-slip-alpha",
        "A student calls this bromobenzene, as bromo is first alphabetically. Find the slip.",
        [("suffix", "Suffix priority sets the parent", "The acid outranks every other group here, so the parent is benzoic acid. Alphabetical order only lists the prefixes."),
         ("bromo", "Bromo outranks the acid", "A halogen is only ever a prefix. It never sets the suffix."),
         ("none", "There is no slip", "The acid group takes the suffix, so the name is 4-bromobenzoic acid.")],
        "suffix" if principal(bba) == "carboxylic acid" else None, "suffix",
        "A common mix-up. Suffix priority sets the parent name. Alphabetical order only decides the order of the prefixes.",
        pv(f"SMARTS priority scan finds {principal(bba)}; name checked by OPSIN", OS_NAME),
        S(bba, "the compound to name"), level=1)
    tbp = "CC(C)(C)c1cccc(O)c1"
    u.check_name(tbp, "3-tert-butylphenol", "u2-np-slip-big")
    mcq(node, "u2-np-slip-big",
        "A student gives the bulky tert-butyl group C1 in 3-tert-butylphenol. Find the slip.",
        [("alpha", "Alphabetical order picks C1", "Alphabetical order only breaks ties among prefixes. It never picks the parent's carbon."),
         ("parent", "The parent group's carbon is C1", "OH names the parent, phenol, so its carbon is C1. The other groups then get the lowest numbers, whatever their size."),
         ("none", "There is no slip", "Size plays no part in numbering. The OH carbon is C1.")],
        "parent" if principal(tbp) == "alcohol" else None, "parent",
        "A common mix-up. Size never sets the numbering. The parent group is C1 and the rest get the lowest set of numbers.",
        pv(f"SMARTS priority scan finds {principal(tbp)}; name checked by OPSIN", OS_NAME),
        S(tbp, "the compound to name"), level=1)

    for n, w in (("u2-induction", "u2-ind-worked"), ("u2-keq-pka", "u2-keq-worked"), ("u2-resonance", "u2-res-worked"),
                 ("u2-ewg-edg", "u2-ewg-worked"), ("u2-nomen-priority", "u2-np-worked")):
        place(n, w, 0)
    for n, a, b in (("u2-induction", "u2-ind-slip-bond", "u2-ind-slip-far"), ("u2-keq-pka", "u2-keq-slip-stronger", "u2-keq-slip-zero"),
                    ("u2-resonance", "u2-res-slip-flip", "u2-res-slip-every"), ("u2-ewg-edg", "u2-ewg-slip-both", "u2-ewg-slip-on"),
                    ("u2-nomen-priority", "u2-np-slip-alpha", "u2-np-slip-big")):
        size = len(POOLS[n])
        place(n, a, max(2, size // 3))
        place(n, b, max(4, (2 * size) // 3))


def move_nitrophenol() -> None:
    """u2t-ewg-nitrophenol moves from u2-ewg-edg to u2-phenol (plan), played before the ladder and the drawing."""
    hit = [x for x in POOLS["u2-ewg-edg"] if x.get("id") == "u2t-ewg-nitrophenol"]
    if len(hit) != 1:
        fail("u2t-ewg-nitrophenol not found in u2-ewg-edg")
        return
    entry = hit[0]
    POOLS["u2-ewg-edg"].remove(entry)
    entry["item"]["beat"]["node"] = "u2-phenol"
    entry["item"]["beat"]["conceptIds"] = ["u2-phenol"]
    pool = POOLS["u2-phenol"]
    at = [i for i, x in enumerate(pool) if x.get("id") == "u2-phen-ladder"][0]
    pool.insert(at, entry)


# ---------------------------------------------------------------------------
# Stage quizzes A and C (UNIT-2-PLAN "Checkpoints and test-outs", built 30 Nov
# 2026), in Unit 1's quiz shape: a map node with role "quiz" whose own pool plays
# as one in-a-row run. Every item is L2 or L3, mixes that stage's ideas, carries
# the plan's spaced items where one can be derived or sourced, and asks nothing a
# lesson before it has not taught. DRAFTS, like every entry here.
#
# u2-quiz-a is assembled in content/u2energy/pools.ts: two of its items stand on
# an energy diagram, which only that file draws. This script writes the other
# four into U2T_QUIZ_A (not a pool of its own), and u2energy puts them in order.
# Not built: u2-qa-calc (the plan asks the owner whether a typed Keq is L2 or L3
# and writes no proposal); u2-qc-space-pyrrole (whether a pyrrol-1-yl N donates
# to a benzene ring is a claim RDKit cannot derive, and no source is cited).
# ---------------------------------------------------------------------------

QA, QC = "u2-quiz-a", "u2-quiz-c"
TOPIC_ALL[QA] = "pka_and_acidity"
TOPIC_ALL[QC] = "phenols"


def concepts_of(node: str, id: str, concepts: tuple[str, ...]) -> None:
    """Point a quiz item at the lesson concepts it tests (scenario() and keq_size() default to the node)."""
    hit = [e for e in POOLS[node] if e.get("id") == id]
    if len(hit) != 1:
        fail(f"concepts_of: {id} not in {node}")
        return
    hit[0]["item"]["beat"]["conceptIds"] = list(concepts)


def o_minus_spread(base: str) -> set[int]:
    """Carbons that take the O minus in a contributor where that O is neutral (the charge really moved off O)."""
    m = u.mol(base)
    o = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O" and a.GetFormalCharge() == -1][0]
    out: set[int] = set()
    for f in resonance_forms(base):
        by = {a.GetIntProp("orig"): a for a in f.GetAtoms()}
        if by[o].GetFormalCharge() == 0:
            out |= {i for i, a in by.items() if a.GetFormalCharge() < 0 and a.GetSymbol() == "C"}
    return out


def quiz_a() -> None:
    node = QA
    # 1. Rank three chlorobutanoic acids (sort, L2): the Cl's distance to the acid group decides.
    cb = {"c2": "CCC(Cl)C(=O)O", "c3": "CC(Cl)CC(=O)O", "c4": "OC(=O)CCCCl"}
    dist = {k: halogen_distance(v) for k, v in cb.items()}
    derived = sorted(cb, key=lambda k: dist[k])
    if len(set(dist.values())) != 3:
        fail("u2-qa-ind-rank: two acids share a Cl distance")
    ladder(node, "u2-qa-ind-rank",
           [("c2", "2-Chlorobutanoic acid", cb["c2"], "Cl sits on the carbon next to the acid group, the closest of the three. Its pull steadies the carboxylate most."),
            ("c3", "3-Chlorobutanoic acid", cb["c3"], "Cl is one bond farther out. The pull fades over that bond, so it helps less."),
            ("c4", "4-Chlorobutanoic acid", cb["c4"], "Cl is at the far end of the chain. Little of its pull is left by the time it reaches the carboxylate.")],
           derived,
           "Rank these acids, strongest first.",
           "Draw each base. The charge sits on the same CO2 minus each time, so look at where the Cl is.",
           "acidity", ("Strongest acid", "Weakest acid"),
           "Rank 2-, 3- and 4-chlorobutanoic acid by acidity, strongest first.",
           ("2-Chloro, then 3-chloro, then 4-chlorobutanoic acid.", "Induction fades with every sigma bond it passes, so the nearest Cl steadies the carboxylate most.", "Count the bonds from Cl to the acid carbon in each."),
           [("reversed", ["c4", "c3", "c2"], "ordering_is_reversed", ("The right ladder read from the other end.", "Each step is right, but the track wants the strongest acid first.", "Put 2-chlorobutanoic acid first.")),
            ("swap", ["c3", "c2", "c4"], "ordering_one_adjacent_pair_swapped", ("3-Chloro went in above 2-chloro.", "The Cl next to the acid group is closer to the charge, so it pulls harder.", "Compare the two nearest Cl."))],
           "Acidity is argued on the conjugate base. The charge is the same carboxylate in all three, so the only difference is how far away the Cl is. The closer it sits, the more it steadies the base.",
           pv(f"graph distance from Cl to the carboxyl carbon: {dist}; the order follows the distance rule taught in u2-induction", OS_2),
           ("u2-induction",))

    # 2. Which side wins (L2): ethanol and the amide ion, course pKa values shown.
    et, nh3 = PKA["alcohol"], PKA["amine_nh"]
    scenario(node, "u2-qa-keq-side", "CCO", ("atom", "NH₂⁻", "[NH2-]"), "ethanol", "amide ion",
             f"Ethanol meets the amide ion, NH₂⁻ (pKa: ethanol {g(et)}, ammonia {g(nh3)}). Pick the favoured side.",
             f"The acid on the left is ethanol, pKa {g(et)}. The acid on the right is ammonia, pKa {g(nh3)}. "
             f"Ammonia has the higher pKa, so it is the weaker acid and the products win. {keq_line(nh3, et)}, so the step runs one way.",
             u.L2, brief="Find the acid you start with and the acid you would make. The weaker one holds the proton.")
    concepts_of(node, "u2-qa-keq-side", ("u2-keq-pka",))

    # 3. Spaced, Unit 1 Stage A (L2): the allyl anion shares its charge, propyl's does not.
    allyl, propyl = "[CH2-]C=C", "[CH2-]CC"
    na, np_ = len(charge_carriers(allyl)), len(charge_carriers(propyl))
    mcq(node, "u2-qa-space-u1-anion",
        "Propene and propane each have a CH3. Pick the CH3 whose H comes off more easily.",
        [("same", "They are alike, both are sp3 CH3", "The CH3 carbons match, but the bases they leave do not. Judge the base."),
         ("ene", "Propene's CH3", f"Its base is the allyl anion from Unit 1. The charge spreads over {na} carbons through the C=C, so that base is steadier."),
         ("ane", "Propane's CH3", f"Its base keeps the charge on {np_} carbon, with no pi bond next door to share it.")],
        "ene" if na > np_ else None, "ene",
        f"Argue on the base, as in the induction lesson. Taking H+ from propene's CH3 leaves the allyl anion, whose charge resonance spreads over {na} carbons, the Unit 1 allylic picture. Propane's base holds its charge on one carbon. The steadier base belongs to the stronger acid.",
        pv(f"RDKit ResonanceMolSupplier: the allyl anion carries the charge on {na} carbons, the propyl anion on {np_}", OS_2),
        P("CC=C", "propene", "CCC", "propane"), level=u.L2,
        brief="Take the H off each CH3 and ask where the base's charge can go.",
        concepts=("conjugate_base_stability_argument", "resonance_delocalisation"))

    # 4. Say why (L2): 2,2,2-trifluoroethanol against ethanol.
    tfe = "OCC(F)(F)F"
    d_o = halogen_distance(tfe, "[OX2H1]")
    ok = d_o == 3 and n_halogens(tfe, "F") == 3 and ref(tfe) < ref("CCO")
    mcq(node, "u2-qa-why-cb",
        "2,2,2-Trifluoroethanol is a stronger acid than ethanol. Pick the reason.",
        [("bond", "The F atoms weaken the O-H bond", "A common mix-up. The two O-H bonds are much alike. What differs is the base each alcohol leaves."),
         ("base", "Three F pull on the alkoxide's charge", f"Each F sits {d_o} bonds from the O. Their pull adds up and spreads the alkoxide's negative charge, so that base is steadier."),
         ("give", "CF3 pushes electrons onto the O", "F is more electronegative than carbon, so CF3 pulls electrons away. A push would make the base less steady.")],
        "base" if ok else None, "base",
        "Acidity is argued on the conjugate base. Three F close to the O pull charge off the alkoxide, which steadies it. A steadier base means a stronger acid.",
        pv(f"graph distance F to O {d_o} bonds, three F; the order matches the textbook reference values (about 12 against about 16), never shown", OS_2),
        P("CCO", "ethanol", tfe, "2,2,2-trifluoroethanol"), level=u.L2,
        concepts=("u2-induction", "conjugate_base_stability_argument"))


def quiz_c() -> None:
    node = QC
    phenol = "Oc1ccccc1"
    # 1. Rank four phenols (sort, L2): one group of each kind, para to the OH, values in OpenStax 17.2.
    cards = {"cho": "O=Cc1ccc(O)cc1", "ph": phenol, "me": "Cc1ccc(O)cc1", "nh2": "Nc1ccc(O)cc1"}
    parent = {"cho": "O=Cc1ccccc1", "me": "Cc1ccccc1", "nh2": "Nc1ccccc1"}
    score = {"res_withdrawer": 0, "none": 1, "ind_donor": 2, "res_donor": 3}
    kinds = {k: (substituent_kind(parent[k]) if k in parent else "none") for k in cards}
    derived = sorted(cards, key=lambda k: score[kinds[k]])
    if sorted(cards, key=lambda k: ref_phenol(cards[k])) != derived:
        fail(f"u2-qc-phen-rank: rubric order {derived} disagrees with OpenStax 17.2")
    if not reaches_group(cards["cho"]):
        fail("u2-qc-phen-rank: the para CHO no longer takes phenoxide's charge")
    ladder(node, "u2-qc-phen-rank",
           [("cho", "4-Hydroxybenzaldehyde", cards["cho"], "A CHO para to the O takes phenoxide's charge onto its own O by resonance."),
            ("ph", "Phenol", phenol, "No group helps or hurts. The ring alone spreads the charge."),
            ("me", "4-Methylphenol", cards["me"], "CH3 pushes a little density in through the sigma bond, so the base is a bit less steady."),
            ("nh2", "4-Aminophenol", cards["nh2"], "NH2 pushes its lone pair into the ring by resonance, the strongest push of the four.")],
           derived,
           "Rank these phenols, strongest acid first.",
           "For each group ask what it does to phenoxide's charge: take it, leave it, or push more in.",
           "acidity", ("Strongest acid", "Weakest acid"),
           "Rank 4-hydroxybenzaldehyde, phenol, 4-methylphenol and 4-aminophenol by acidity, strongest first.",
           ("4-Hydroxybenzaldehyde, phenol, 4-methylphenol, then 4-aminophenol.", "A withdrawer at para takes the base's charge and strengthens the acid. A donor piles charge back on and weakens it, a resonance donor more than CH3.", "Classify each group: resonance withdrawer, none, weak donor, resonance donor."),
           [("reversed", ["nh2", "me", "ph", "cho"], "ordering_is_reversed", ("The right ladder read from the other end.", "Each step is right, but the track wants the strongest acid first.", "Put 4-hydroxybenzaldehyde first.")),
            ("swap", ["cho", "ph", "nh2", "me"], "ordering_one_adjacent_pair_swapped", ("4-Aminophenol went in above 4-methylphenol.", "NH2 donates a whole lone pair by resonance. CH3 only pushes a little through a sigma bond, so the amino phenol is the weaker acid.", "Compare the two donors."))],
           "Phenols with a withdrawer at ortho or para are more acidic, because the group takes the negative charge. Phenols with a donor are less acidic, because it piles the charge back on the O.",
           pv("group class from RDKit (resonance withdrawer, none, inductive donor, resonance donor) and the resonance reach of the para CHO; the order matches OpenStax 17.2 Table 17.1 and Worked Example 17.1", OS_17),
           ("u2-phenol",))

    # 2. Name to structure (L2): o/m/p with a parent name, three drawn rings.
    ca = {"o": "Nc1ccccc1Cl", "m": "Nc1cccc(Cl)c1", "p": "Nc1ccc(Cl)cc1"}
    target = "m-chloroaniline"
    mcq(node, "u2-qc-name", "Pick m-chloroaniline.",
        [("p", "Cl straight across from the NH2", "Across the ring is para. That ring is p-chloroaniline, 4-chloroaniline."),
         ("m", "Cl one carbon away from the NH2", "NH2 names the parent, aniline, so its carbon is C1. Meta is one carbon further round, C3."),
         ("o", "Cl next to the NH2", "Next door is ortho. That ring is o-chloroaniline, 2-chloroaniline.")],
        u.key_by_structure(target, ca), "m",
        "Aniline is the parent, so the NH2 carbon is C1. Meta means the two groups have one ring carbon between them, so Cl sits at C3.",
        pv("OPSIN reads the name; the key is the drawn ring that matches it", OS_NAME),
        {"kind": "structure", "figure": u.figure("Nc1ccccc1"), "name": "aniline, the parent", "large": True},
        tiles={"o": u.smi_named(ca["o"], "2-chloroaniline", "u2-qc-name::o"), "m": u.smi_named(ca["m"], "3-chloroaniline", "u2-qc-name::m"),
               "p": u.smi_named(ca["p"], "4-chloroaniline", "u2-qc-name::p")},
        brief="Find the parent's carbon first. Ortho is next door, meta one further, para straight across.", level=u.L2,
        concepts=("iupac_nomenclature",))

    # 3. Say why (L2): acetophenone's ring is slow with an electrophile.
    acp = "CC(=O)c1ccccc1"
    k = substituent_kind(acp)
    mcq(node, "u2-qc-ewg-why",
        "Acetophenone's ring reacts with an electrophile more slowly than benzene. Pick why.",
        [("pull", "Its C=O pulls ring density onto the O", "The carbon bonded to the ring is in a C=O. Resonance moves ring electrons onto that O, so the ring is poorer, and an electrophile wants electrons."),
         ("donate", "The C=O oxygen donates its lone pairs", "That O is not bonded to the ring. Only a pair on the atom bonded to the ring can donate."),
         ("ch3", "Its CH3 pushes density into the ring", "The CH3 sits on the C=O carbon, not on the ring. The group's effect comes from the C=O.")],
        "pull" if k == "res_withdrawer" else None, "pull",
        "Look at the atom bonded to the ring. Here it is the C=O carbon, so the group withdraws by resonance and the ring reacts more slowly. It is the same C=O that took phenoxide's charge in 4-hydroxybenzaldehyde.",
        pv(f"SMARTS class of the atom bonded to the ring: {k}", OS_16),
        S(acp, "acetophenone"), level=u.L2, concepts=("u2-ewg-edg", "ewg_edg_rubric"))

    # 4. Spaced, Stage B (L2): aromaticity steadies phenoxide; the dienol's O sits on an sp3 carbon.
    dienol = "OC1C=CC=CC1"
    po, dn = len(o_minus_spread(phenoxide(phenol))), len(o_minus_spread("[O-]C1C=CC=CC1"))
    agree = pka_of(phenol) < pka_of(dienol)
    u.check_name(dienol, "cyclohexa-2,4-dien-1-ol", "u2-qc-space-aromatic")
    mcq(node, "u2-qc-space-aromatic",
        "Phenol and cyclohexa-2,4-dien-1-ol each have an O-H on a six ring. Pick the stronger acid.",
        [("di", "The dienol, its ring has two C=C", "The two C=C cannot help. The O sits on an sp3 carbon, so the base's charge has no path into them."),
         ("ph", "Phenol", f"Its O is bonded to an aromatic ring carbon, so phenoxide spreads its charge onto {po} ring carbons. The dienol's base keeps it all on O."),
         ("di_loss", "The dienol, it has no aromatic ring to lose", "Phenoxide keeps its aromatic ring. The ring is what spreads the charge, so it helps phenol.")],
        "ph" if po > 0 and dn == 0 and agree else None, "ph",
        "Argue on the base. Phenoxide's O sits on an aromatic ring and resonance spreads its charge round it. The dienol's O sits on an sp3 carbon, which breaks the path, so its alkoxide holds the charge on O alone.",
        pv(f"RDKit ResonanceMolSupplier: phenoxide's charge reaches {po} ring carbons, the dienolate's {dn}; the course pKa table classes them phenol and alcohol", OS_17),
        P(phenol, "phenol", dienol, "cyclohexa-2,4-dien-1-ol"), level=u.L2,
        brief="Take H+ off each O-H. Where can each base put its charge.",
        concepts=("aromaticity", "conjugate_base_stability_argument"))

    # 5. Suffix priority (L2): 4-hydroxybenzoic acid.
    hba = "OC(=O)c1ccc(O)cc1"
    u.check_name(hba, "4-hydroxybenzoic acid", "u2-qc-priority")
    pr, rel = principal(hba), u.relation(hba)
    mcq(node, "u2-qc-priority", "Name this compound.",
        [("carboxy", "4-Carboxyphenol", "That makes phenol the parent. The acid outranks the OH, so the parent is benzoic acid."),
         ("two", "2-Hydroxybenzoic acid", "C2 is next door to the acid carbon. Here the OH is straight across, at C4."),
         ("four", "4-Hydroxybenzoic acid", "The acid sets the parent, benzoic acid, and its carbon is C1. The OH becomes the prefix hydroxy, straight across at C4.")],
        "four" if pr == "carboxylic acid" and rel == "para" else None, "four",
        "Suffix priority sets the parent. A carboxylic acid outranks an OH, so this is a benzoic acid with the OH as the prefix hydroxy, at C4.",
        pv(f"SMARTS priority scan finds {pr}; ring path {rel}; name checked by OPSIN", OS_NAME),
        S(hba, "the compound to name"), level=u.L2, concepts=("iupac_nomenclature",))

    # 6. Halogen (L2): bromobenzene, rate and position together (both taught in u2-ewg-edg).
    bb = "Brc1ccccc1"
    sites = u.charge_sites(bb, "[Br]c")
    mcq(node, "u2-qc-halogen",
        "Bromobenzene meets an electrophile. Pick its speed against benzene, and where it attacks.",
        [("fast_op", "Faster, at ortho and para", "Br's lone pair does send attack ortho and para, but its pull through the sigma bond wins for speed. The ring is slower."),
         ("slow_m", "Slower, at meta", "Br is slow like a withdrawer, but its lone pair still donates to ortho and para. Meta gets no help."),
         ("slow_op", "Slower, at ortho and para", f"Br pulls through the sigma bond, which slows the ring. Its lone pair still donates to {' and '.join(sorted(sites))}, so attack goes there.")],
        "slow_op" if substituent_kind(bb) == "halogen" and sites == {"ortho", "para"} else None, "slow_op",
        "A halogen does two things at once. Its pull sets the speed, a little slower than benzene. Its lone pair sets the place, ortho and para.",
        pv(f"ring path parity: Br's lone pair reaches {sorted(sites)}", OS_16, "the halogen anomaly (pull wins for rate) is authored, as in u2t-ewg-halogen"),
        S(bb, "bromobenzene"), level=u.L2, concepts=("u2-ewg-edg", "ewg_edg_rubric"))

    # 7. Drawing (L3), last: name to structure with three groups, so numbers, not o/m/p.
    cnp = "Oc1ccc([N+](=O)[O-])cc1Cl"
    m = u.mol(cnp)
    o = m.GetSubstructMatch(Chem.MolFromSmarts("[OX2H1]c"))[1]
    steps = {}
    for a in m.GetAtoms():
        if a.GetSymbol() in ("Cl", "N"):
            c = [n.GetIdx() for n in a.GetNeighbors() if n.GetIsAromatic()][0]
            steps[a.GetSymbol()] = len(Chem.GetShortestPath(m, o, c))
    if steps != {"Cl": 2, "N": 4}:
        fail(f"u2-qc-draw: ring positions from the OH carbon are {steps}, not C2 and C4")
    u.draw_smi(node, "u2-qc-draw",
               "Draw 2-chloro-4-nitrophenol.",
               "OH names the parent, phenol, so its carbon is C1. Count round to C2 and C4.",
               {"kind": "structure", "figure": u.figure("c1ccccc1"), "name": "benzene, the parent ring", "large": True},
               cnp, "2-chloro-4-nitrophenol",
               "OH on the ring makes phenol, and its carbon is C1. Cl goes next door at C2 and NO2 straight across at C4.",
               "Put the OH on one ring carbon. Put Cl on the carbon beside it, and NO2 on the carbon across from the OH.",
               "With three groups on the ring, numbers replace ortho, meta and para. The parent group is C1, and the others take the lowest numbers.",
               pv("name checked by OPSIN; ring positions measured from the OH carbon with RDKit; graded on RDKit's standard InChI", OS_NAME),
               3, ("iupac_nomenclature",))


# ---------------------------------------------------------------------------
# 5 Dec 2026 (orgo2-dec04, piece units-2-3): the plan's missing items for the
# lessons this script writes. Five why items, two drawings, two new lesson items
# (u2-ewg-acyl, u2-ewg-rank) and the phenol items that waited on a source. The
# meta-phenol and methoxypyridine values are read from a cited table, kept in
# reports/orgo2-dec04/units-2-3/sources/; the EAS rate order from OpenStax 16.4.
# DRAFT, like every entry here.
# ---------------------------------------------------------------------------

WILLIAMS_P9 = "pKa Data Compiled by R. Williams (ACS Organic Division, updated 7 Apr 2022), page 9, Phenols (o, m, p table)"
WILLIAMS_P25 = "pKa Data Compiled by R. Williams (ACS Organic Division, updated 7 Apr 2022), page 25, Substituted Pyridines"
# Read off page 9 (phenols, water) and page 25 (conjugate acids of pyridines, water). Keyed by SMILES.
WILLIAMS_PHENOL = {"Oc1ccccc1": 9.95, "COc1cccc(O)c1": 9.65, "COc1ccc(O)cc1": 10.20,
                   "N#Cc1cccc(O)c1": 8.61, "N#Cc1ccc(O)cc1": 7.95, "O=Cc1cccc(O)c1": 8.00, "O=Cc1ccc(O)cc1": 7.66}
WILLIAMS_PYR = {"c1ccncc1": 5.17, "COc1cccnc1": 4.88, "COc1ccncc1": 6.62}
OS_16_RATE = ("OpenStax Organic Chemistry 16.4 (CC BY-NC-SA), the relative rates of nitration figure (nitrobenzene, "
              "chlorobenzene, benzene, phenol in order of increasing reactivity) and Figure 16.12, read as a check only")


def williams(table: dict[str, float], smi: str, where: str) -> float:
    key = Chem.MolToSmiles(u.mol(smi))
    for k, v in table.items():
        if Chem.MolToSmiles(u.mol(k)) == key:
            return v
    fail(f"{where}: no Williams value for {smi}")
    return 0.0


def place_rel(node: str, id: str, other: str, after: bool) -> None:
    pool = POOLS[node]
    hit = [x for x in pool if x.get("id") == id]
    if len(hit) != 1:
        fail(f"place_rel: {id} not in {node}")
        return
    pool.remove(hit[0])
    at = [i for i, x in enumerate(pool) if (x.get("id") or x.get("beat", {}).get("id")) == other]
    if len(at) != 1:
        fail(f"place_rel: {other} not in {node}")
        return
    pool.insert(at[0] + (1 if after else 0), hit[0])


def entry_id(e: dict) -> str:
    return e.get("id") or e.get("beat", {}).get("id")


def dec04_additions() -> None:
    phenol = "Oc1ccccc1"

    # ---- u2-induction: u2-ind-why-base, pairs with u2t-ind-ladder ----
    ca, aa = "OC(=O)CCl", "CC(=O)O"
    d = halogen_distance(ca)
    mcq("u2-induction", "u2-ind-why-base",
        "Chloroacetic acid is a stronger acid than acetic acid. Pick the reason.",
        [("bond", "Cl weakens the O-H bond", "A common mix-up. Cl is four bonds from that H. What Cl changes is the base left after the H leaves."),
         ("base", "Cl's pull steadies the carboxylate", "After H+ leaves, the minus sits on the CO2 group. Cl, two bonds away, pulls some of that charge toward itself, so the base is steadier."),
         ("more", "Cl gives the acid a second H to lose", "Cl brings no extra acidic H. Both acids lose the same one O-H proton.")],
        "base" if d is not None and ref(ca) < ref(aa) else None, "base",
        "Argue acidity on the conjugate base. An electronegative atom near the CO2 minus pulls charge through the sigma bonds, which spreads it and steadies the base. A steadier base means a stronger acid.",
        pv(f"graph distance from Cl to the carboxyl carbon {d} bonds; the order matches the textbook reference pKa values ({ref(ca)} against {ref(aa)})", OS_2),
        P(aa, "acetic acid", ca, "chloroacetic acid"), level=1,
        brief="Argue on the base the acid leaves behind.")
    place_rel("u2-induction", "u2-ind-why-base", "u2t-ind-ladder", after=False)

    # ---- u2-keq-pka: u2-keq-why-equal (the Keq = 1 case), pairs with u2t-keq-size-reverse ----
    bzo = "[O-]C(=O)c1ccccc1"
    ac = pka_of("CC(=O)O")
    bz = pka_of(conj_acid(bzo))
    mcq("u2-keq-pka", "u2-keq-why-equal",
        f"Acetic acid meets benzoate. Both acids have pKa {g(ac)} on the course table. Pick the outcome.",
        [("prod", "The products win", f"That needs the acid formed to be weaker. Benzoic acid is {g(bz)}, the same as acetic acid."),
         ("even", "Neither side wins", f"Keq is 10 to the power ({g(bz)} − {g(ac)}), which is 10⁰ = 1. Equal pKa values mean the proton is shared evenly."),
         ("react", "The reactants win", "That needs the acid you start with to be the weaker one. Here neither is weaker.")],
        "even" if favoured("CC(=O)O", bzo) == "even" else None, "even",
        "The equilibrium rests on the weaker acid. When both acids have the same pKa, neither is weaker, so Keq is 1 and both sides are present in about equal amounts.",
        pv(f"course pKa table: carboxylic acid {ac} for both acids, gap 0", OS_2),
        P("CC(=O)O", "acetic acid", bzo, "benzoate"), level=1,
        brief="Keq comes from the pKa gap. Here the gap is zero.")
    place_rel("u2-keq-pka", "u2-keq-why-equal", "u2t-keq-size-reverse", after=True)

    # ---- u2-resonance: u2-res-why-meta and the drawing u2-res-draw-benzyl ----
    bzc = "[CH2+]c1ccccc1"
    pos = ring_relation_of(bzc, "[CH2+]c", charge_carriers(bzc))
    mcq("u2-resonance", "u2-res-why-meta",
        "In the benzyl cation the + never lands on a meta carbon. Pick why.",
        [("far", "Meta is too far from the CH2", "Para is even farther, and the + reaches it. Distance is not the rule."),
         ("two", "Each push moves the + two atoms on", "Pushing a pi pair toward the + shifts it from one carbon to the carbon two along. From the CH2 that gives ortho, then para, then the other ortho."),
         ("porb", "Meta carbons have no p orbital", "Every ring carbon is sp2 with a p orbital. The + just never arrives there.")],
        "two" if {"ortho", "para"} <= pos and "meta" not in pos else None, "two",
        "A charge beside a ring moves by pushing one pi pair at a time, and each push moves it two atoms along. Starting next to the ring, it lands ortho and para and skips meta.",
        pv(f"RDKit ResonanceMolSupplier: benzyl cation + at {sorted(pos)}", OS_15),
        S(bzc, "benzyl cation"), level=1,
        brief="Follow one push at a time from the CH2.")
    place_rel("u2-resonance", "u2-res-why-meta", "u2-res-slip-every", after=True)
    draw_form("u2-resonance", "u2-res-draw-benzyl",
              "Push the benzyl cation's + onto the para carbon. Draw that form.",
              "The CH2 gains a C=C to the ring. Two ring double bonds shift, and the + ends straight across.",
              S(bzc, "benzyl cation"),
              bzc, "C=C1C=C[CH+]C=C1", "benzyl cation, + on the para carbon",
              "Each push moves the + two atoms on. Two pushes from the CH2 put it on the para carbon, and the CH2 is now a C=C.",
              "Push a ring pi pair into the CH2+, then push the next ring pi pair toward the carbon that just became +.",
              "The para form is one of the four forms that share the benzyl cation's +. It is why groups at para feel a charge next to the ring.",
              pv("the drawn form is one of RDKit's ResonanceMolSupplier contributors of the benzyl cation; graded on RDKit's standard InChI", OS_15),
              3)

    # ---- u2-phenol: the cyano order in the worked example, why-meta, the methoxy items ----
    p_cn, m_cn = "N#Cc1ccc(O)cc1", "N#Cc1cccc(O)c1"
    wp, wm, wph = williams(WILLIAMS_PHENOL, p_cn, "u2-phen-worked"), williams(WILLIAMS_PHENOL, m_cn, "u2-phen-worked"), williams(WILLIAMS_PHENOL, phenol, "u2-phen-worked")
    if not (reaches_group(p_cn) and not reaches_group(m_cn) and wp < wm < wph):
        fail("u2-phen-worked: the cited order 4-CN > 3-CN > phenol disagrees with the resonance reach")
    worked = [x for x in POOLS["u2-phenol"] if x.get("id") == "u2-phen-worked"][0]
    worked["explanation"] += " So 4-cyanophenol is the strongest acid, then 3-cyanophenol, then phenol."
    worked["provenance"] += f" Order 4-CN > 3-CN > phenol matches {WILLIAMS_P9} (pKa {wp}, {wm}, {wph})."

    hb, m_hb = "O=Cc1ccc(O)cc1", "O=Cc1cccc(O)c1"
    vp, vm = williams(WILLIAMS_PHENOL, hb, "u2-phen-why-meta"), williams(WILLIAMS_PHENOL, m_hb, "u2-phen-why-meta")
    mcq("u2-phenol", "u2-phen-why-meta",
        "A CHO at meta strengthens phenol less than a CHO at para. Pick why.",
        [("reach", "Only the pull reaches a meta CHO", "At para a resonance form puts phenoxide's charge on the C=O oxygen. At meta no form does, so the group helps only by pulling through the bonds."),
         ("far", "The meta CHO is farther from the O", "Para is farther from the O than meta. Distance is not what decides it here."),
         ("donor", "At meta the CHO becomes a donor", "The CHO still pulls at meta. It just loses its resonance route to the charge.")],
        "reach" if reaches_group(hb) and not reaches_group(m_hb) and vp < vm < wph else None, "reach",
        f"A withdrawing group helps two ways: resonance at ortho and para, induction at any position. A meta CHO has only the pull, so 3-hydroxybenzaldehyde (pKa {vm}) is a weaker acid than 4-hydroxybenzaldehyde ({vp}), though both beat phenol ({wph}).",
        pv(f"RDKit ResonanceMolSupplier: para CHO oxygen takes the minus, meta none; order matches {WILLIAMS_P9}: 4-CHO {vp}, 3-CHO {vm}, phenol {wph}", OS_17),
        P(phenoxide(m_hb), "3-formylphenoxide", phenoxide(hb), "4-formylphenoxide"), level=1,
        brief="Push phenoxide's charge round. Does it reach the C=O oxygen in each one.")
    place_rel("u2-phenol", "u2-phen-why-meta", "u2-phen-ald-para", after=True)

    mo, po = "COc1cccc(O)c1", "COc1ccc(O)cc1"
    km, kp, kph = williams(WILLIAMS_PHENOL, mo, "u2-phen-ome-meta"), williams(WILLIAMS_PHENOL, po, "u2-phen-ome-meta"), wph
    rel_m, rel_p = u.relation(mo), u.relation(po)
    # The O's pair donates to the carbons ortho and para to the OCH3 (ring path parity); at meta that misses the C-O carbon.
    pushes_m = rel_m in ("ortho", "para")  # the pair reaches the C-OH carbon only when it is ortho or para to the OCH3
    order_ok = km < kph < kp and rel_m == "meta" and rel_p == "para" and not pushes_m
    mcq("u2-phenol", "u2-phen-slip-ome",
        "A student says OCH3 donates, so any methoxyphenol is weaker than phenol. Find the slip.",
        [("meta", "At meta OCH3 can only pull", "OCH3's pair reaches the carbons ortho and para to itself. At meta to the OH that misses the C-O carbon, so only its O pulling through the bonds is left."),
         ("never", "OCH3 never donates", "It does donate at ortho and para. 4-Methoxyphenol is the weaker acid for that reason."),
         ("none", "There is no slip", f"Measured, 3-methoxyphenol (pKa {km}) is a slightly stronger acid than phenol ({kph}).")],
        "meta" if order_ok else None, "meta",
        f"A common mix-up. OCH3 donates by resonance only at ortho and para. At meta its electronegative O just pulls, so 3-methoxyphenol (pKa {km}) is a little more acidic than phenol ({kph}), and 4-methoxyphenol ({kp}) a little less.",
        pv(f"ring path: OCH3 {rel_m} and {rel_p} to the OH; order matches {WILLIAMS_P9}: 3-OMe {km}, phenol {kph}, 4-OMe {kp}", OS_17),
        P(mo, "OCH₃ meta to the OH", po, "OCH₃ para to the OH"), level=1)
    place_rel("u2-phenol", "u2-phen-slip-ome", "u2-phen-slip-place", after=True)

    mcq("u2-phenol", "u2-phen-ome-meta",
        "Phenol, 3-methoxyphenol and 4-methoxyphenol. Pick the strongest acid.",
        [("ph", "Phenol", f"No group helps phenol's base, but no group hurts it either. One of the others has a group that helps a little."),
         ("p", "4-Methoxyphenol", "At para, OCH3's pair pushes charge back toward the phenoxide O. That makes it the weakest acid of the three."),
         ("m", "3-Methoxyphenol", "At meta, OCH3 cannot push its pair onto the C-O carbon. Its O only pulls, which steadies the base a little.")],
        "m" if order_ok else None, "m",
        f"Ask resonance or induction, then where. At para OCH3 donates by resonance and weakens the acid. At meta only induction acts, and O pulls, so 3-methoxyphenol is the strongest of the three: pKa {km}, against phenol {kph} and 4-methoxyphenol {kp}.",
        pv(f"ring path: OCH3 {rel_m} or {rel_p} to the OH; order matches {WILLIAMS_P9}: 3-OMe {km}, phenol {kph}, 4-OMe {kp}", OS_17),
        P(mo, "OCH₃ meta to the OH", po, "OCH₃ para to the OH"), level=2,
        brief="Decide for each one: resonance or only the pull. Then compare with plain phenol.")
    place_rel("u2-phenol", "u2-phen-ome-meta", "u2t-ewg-nitrophenol", after=True)

    # ---- u2-ewg-edg: u2-ewg-acyl, u2-ewg-why-halogen, u2-ewg-rank ----
    acp, tol = "CC(=O)c1ccccc1", "Cc1ccccc1"
    ka, kt = substituent_kind(acp), substituent_kind(tol)
    mcq("u2-ewg-edg", "u2-ewg-acyl",
        "Acetophenone and toluene each carry a carbon group. Pick the ring whose group withdraws.",
        [("tol", "Toluene, with CH3", "CH3 has only C-H bonds. It pushes a little density into the ring."),
         ("acp", "Acetophenone, with C(=O)CH3", "The carbon bonded to the ring is in a C=O. The O pulls density out of the ring by resonance."),
         ("both", "Both withdraw", "Only one of these carbons sits in a C=O. The other is a plain alkyl carbon.")],
        "acp" if ka == "res_withdrawer" and kt == "ind_donor" else None, "acp",
        "Look at the atom bonded to the ring. In an acyl group it is a C=O carbon, so the group withdraws. In an alkyl group it has only single bonds to C and H, so the group donates a little.",
        pv(f"SMARTS class of the atom bonded to the ring: acetyl {ka}, methyl {kt}", OS_16),
        P(tol, "toluene", acp, "acetophenone"), level=1,
        brief="Look only at the carbon bonded to the ring.")
    place_rel("u2-ewg-edg", "u2-ewg-acyl", "u2t-ewg-cf3", after=True)

    clb = "Clc1ccccc1"
    sites = u.charge_sites(clb, "[Cl]c")
    mcq("u2-ewg-edg", "u2-ewg-why-halogen",
        "Cl slows EAS on its ring, yet sends the electrophile ortho and para. Pick why.",
        [("both", "Its pull sets the rate, its pair the place", "Cl's pull through the sigma bond makes the ring poorer, so it is slower. Its lone pair still feeds the ortho and para carbons, so attack goes there."),
         ("pair", "Its lone pair speeds the ring up", "The pair does donate, but the pull is stronger. Chlorobenzene is slower than benzene."),
         ("meta", "It really sends attack meta", "Meta is where withdrawers with a C=O or N=O send it. Cl's pair reaches ortho and para.")],
        "both" if substituent_kind(clb) == "halogen" and sites == {"ortho", "para"} else None, "both",
        "A halogen does two things at once. The pull through the sigma bond wins for rate, so the ring is slower than benzene. The lone pair still reaches ortho and para, so that is where attack goes.",
        pv(f"ring path parity: Cl's lone pair reaches {sorted(sites)}; deactivating but ortho and para directing is stated in the caption of OpenStax 16.4 Figure 16.12", OS_16_RATE),
        S(clb, "chlorobenzene"), level=1,
        brief="Cl acts two ways at once. Match each effect to what it decides.")
    place_rel("u2-ewg-edg", "u2-ewg-why-halogen", "u2t-ewg-eas", after=False)

    cards = {"ph": phenol, "bz": "c1ccccc1", "cl": clb, "no2": "[O-][N+](=O)c1ccccc1"}
    score = {"res_donor": 0, "none": 1, "halogen": 2, "res_withdrawer": 3}
    kinds = {k: (substituent_kind(v) if k != "bz" else "none") for k, v in cards.items()}
    derived = sorted(cards, key=lambda k: score[kinds[k]])
    cited = ["ph", "bz", "cl", "no2"]  # OpenStax 16.4 relative rates of nitration, fastest first
    if derived != cited:
        fail(f"u2-ewg-rank: rubric order {derived} disagrees with OpenStax 16.4 {cited}")
    ladder("u2-ewg-edg", "u2-ewg-rank",
           [("ph", "Phenol", cards["ph"], "OH's lone pair donates into the ring by resonance, so the ring is the richest of the four."),
            ("bz", "Benzene", cards["bz"], "No group gives or takes. It is the yardstick."),
            ("cl", "Chlorobenzene", cards["cl"], "Cl's pull beats its lone pair donation, so the ring is a little poorer than benzene."),
            ("no2", "Nitrobenzene", cards["no2"], "The N=O pulls density out of the ring by resonance, so the ring is the poorest of the four.")],
           derived,
           "Rank these rings by how fast an electrophile attacks, fastest first.",
           "Ask what the group does to the ring's electrons: gives them, nothing, pulls a little, or pulls hard.",
           "ring_activation", ("Fastest", "Slowest"),
           "Rank phenol, benzene, chlorobenzene and nitrobenzene by rate of electrophilic attack, fastest first.",
           ("Phenol, benzene, chlorobenzene, then nitrobenzene.", "A resonance donor makes the ring richer and faster. A halogen pulls more than it gives, and a resonance withdrawer pulls hardest.", "Classify each group: resonance donor, none, halogen, resonance withdrawer."),
           [("reversed", ["no2", "cl", "bz", "ph"], "ordering_is_reversed", ("The right ladder read from the other end.", "Each step is right, but the track wants the fastest ring first.", "Put phenol first.")),
            ("swap", ["ph", "cl", "bz", "no2"], "ordering_one_adjacent_pair_swapped", ("Chlorobenzene went in above benzene.", "Cl's pull is stronger than its donation, so its ring is slower than benzene.", "Compare chlorobenzene with benzene."))],
           "Donors make a ring richer and faster toward an electrophile, and withdrawers make it poorer and slower. A halogen sits just below benzene, because its pull beats its donation.",
           pv("group class from RDKit (resonance donor, none, halogen, resonance withdrawer); the order matches the relative rates of nitration in OpenStax 16.4", OS_16_RATE),
           ("u2-ewg-edg",))

    # ---- u2-nomen-priority: u2-np-why-parent and the drawing u2-np-draw ----
    aba4 = "CC(=O)c1ccc(C(=O)O)cc1"
    u.check_name(aba4, "4-acetylbenzoic acid", "u2-np-why-parent")
    mcq("u2-nomen-priority", "u2-np-why-parent",
        "This compound is named 4-acetylbenzoic acid. Pick why the parent is benzoic acid.",
        [("acid", "The acid outranks the ketone", "In suffix priority a carboxylic acid beats a ketone, so the acid names the parent and the ketone becomes the prefix acetyl."),
         ("alpha", "Benzoic comes first in the alphabet", "Alphabetical order only sets the order of prefixes. It never picks the parent."),
         ("size", "The acid group is bigger", "Size plays no part. Suffix priority picks the parent.")],
        "acid" if principal(aba4) == "carboxylic acid" else None, "acid",
        "The highest-priority group names the parent and takes C1. A carboxylic acid outranks a ketone, so this is a benzoic acid with an acetyl prefix at C4.",
        pv(f"SMARTS priority scan finds {principal(aba4)}; name checked by OPSIN", OS_NAME),
        S(aba4, "4-acetylbenzoic acid"), level=1,
        brief="Find the group with the highest suffix priority.")
    place_rel("u2-nomen-priority", "u2-np-why-parent", "u2t-np-ketone", after=False)
    hba = "OC(=O)c1ccc(O)cc1"
    if principal(hba) != "carboxylic acid":
        fail("u2-np-draw: the acid is not the principal group of 4-hydroxybenzoic acid")
    u.draw_smi("u2-nomen-priority", "u2-np-draw",
               "Draw 4-hydroxybenzoic acid.",
               "The acid outranks the OH, so COOH sits on C1. Count three ring bonds round for C4.",
               {"kind": "structure", "figure": u.figure("c1ccccc1"), "name": "benzene, the parent ring", "large": True},
               hba, "4-hydroxybenzoic acid",
               "COOH names the parent, benzoic acid, so its carbon is C1. The OH is a prefix, hydroxy, on C4, straight across.",
               "Put COOH on one ring carbon and OH on the carbon straight across from it.",
               "Name to structure: the suffix group sits at C1 and the numbers count ring bonds from there. Here the acid beats the OH, so OH becomes the prefix hydroxy at C4.",
               pv(f"SMARTS priority scan finds {principal(hba)}; name checked by OPSIN; graded on RDKit's standard InChI", OS_NAME),
               3, ("u2-nomen-priority",))

    # ---- u2-quiz-c: the spaced Stage B item, with a cited source (replaces the unbuilt u2-qc-space-pyrrole) ----
    py, m3, m4 = "c1ccncc1", "COc1cccnc1", "COc1ccncc1"
    b3, b4, bp = williams(WILLIAMS_PYR, m3, "u2-qc-space-pyr"), williams(WILLIAMS_PYR, m4, "u2-qc-space-pyr"), williams(WILLIAMS_PYR, py, "u2-qc-space-pyr")

    def ring_path_to_n(smi: str) -> int:
        m = u.mol(smi)
        n = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "N"][0]
        o = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "O"][0]
        c = [x.GetIdx() for x in m.GetAtomWithIdx(o).GetNeighbors() if x.GetIsAromatic()][0]
        return len(Chem.GetShortestPath(m, c, n)) - 1

    d3, d4 = ring_path_to_n(m3), ring_path_to_n(m4)
    # A pair beside the ring reaches the ring atoms an odd number of bonds away (u2-resonance): 3 bonds reaches N, 2 misses it.
    ok = d4 % 2 == 1 and d3 % 2 == 0 and b4 > bp > b3
    mcq(QC, "u2-qc-space-pyr",
        "Pyridine, 3-methoxypyridine and 4-methoxypyridine take H+ on N. Pick the strongest base.",
        [("m3", "3-Methoxypyridine", "At this position OCH3's pair cannot reach the N, so only its O pulls. That N is a slightly weaker base than pyridine's."),
         ("py", "Pyridine", "Nothing helps or hurts its N. One of the others has a group that pushes charge onto N."),
         ("m4", "4-Methoxypyridine", "OCH3 sits straight across from the N. Its pair can push charge onto the N by resonance, so the N holds H+ best.")],
        "m4" if ok else None, "m4",
        f"The donor rubric, read on a ring N. A pair three ring bonds from the N can push charge onto it, so 4-methoxypyridine is the strongest base. At the 3-position only the pull acts. Measured conjugate acids: 4-OMe {b4}, pyridine {bp}, 3-OMe {b3}.",
        pv(f"ring path from the OCH3 carbon to N: 4-OMe {d4} bonds, 3-OMe {d3} bonds (odd reaches by resonance); order matches {WILLIAMS_P25}: 4-OMe {b4}, pyridine {bp}, 3-OMe {b3}. The plan's pyrrol-1-yl item has no cited source, so this item stands in for it", OS_16),
        P(m3, "OCH₃ two ring bonds from N", m4, "OCH₃ straight across from N"), level=2,
        brief="Ask where the OCH₃ pair can push charge. Does it reach the N.",
        concepts=("u2-hetero", "u2-phenol"))
    place_rel(QC, "u2-qc-space-pyr", "u2-qc-draw", after=False)


QUIZ_A: list[dict] = []


# ---------------------------------------------------------------------------
# Emit
# ---------------------------------------------------------------------------


def header() -> str:
    text = SRC_POOLS.read_text(encoding="utf-8")
    a = text.index("interface Expl {")
    b = text.index("export const U2_POOLS")
    machinery = text[a:b].rstrip() + "\n"
    return '''/**
 * Unit 2 "tools" lessons, a DRAFT for the owner's review. GENERATED by scripts/u2_tools_pools.py.
 * Do not edit by hand: edit the specs in the script and rerun it.
 *
 * The Orgo I ideas Orgo II leans on, taught before the rings need them: induction,
 * pKa and the equilibrium, resonance as the reason an aromatic ring is stable, donors
 * and withdrawers, and (as a side quest) naming priority. Ranked by test value in
 * reports/Orgo II course comparison.md. EVERY ENTRY IS A DRAFT (placeholder: true).
 * Each answer is derived by the script and the script refuses to write when an
 * authored key disagrees; the provenance of an item says NEEDS OWNER CHECK where a
 * textbook fact had to be authored. Course pKa values are read from
 * packages/curriculum/src/pka.ts, never typed.
 */
import {
  createOrderingAnswer,
  createProblem,
  type CurriculumCauseId,
  type TopicId,
} from "@blueberry/curriculum";
import type { McqVisual, NamedFigure } from "../../beats/mcq/mcqFigures";
import { buildMatchBoard } from "../../beats/match/spec";
import type { SortContent } from "../../beats/sort/ladders";
import type { BeatShapeCauseId, ConceptId, MatchBeat, SortBeat, SortCriterion } from "../../beats/types";
import type { PoolEntry, UnitPools } from "../u1/types";

''' + machinery + "\n"


def ts(v) -> str:
    return json.dumps(pretty(v), ensure_ascii=False, indent=2)


def entry_ts(e: dict) -> str:
    if e.get("__ladder__"):
        spec = {k: v for k, v in e.items() if k != "__ladder__" and v is not None}
        return "    ladder(" + ts(spec).replace("\n", "\n    ") + "),"
    if e.get("__match__"):
        spec = {k: v for k, v in e.items() if k != "__match__"}
        return "    match(" + ts(spec).replace("\n", "\n    ") + "),"
    return "    " + ts(e).replace("\n", "\n    ") + ","


def emit() -> str:
    out = [header(), "\nexport const U2T_POOLS: UnitPools = {"]
    for node, entries in POOLS.items():
        out.append(f"  {json.dumps(node)}: [")
        for e in entries:
            out.append(entry_ts(e))
        out.append("  ],")
    out.append("};\n")
    out.append("/** Four of the Stage A quiz's items (u2-quiz-a, 30 Nov 2026). Not a pool: content/u2energy/pools.ts puts them in play order beside its two diagram items. */")
    out.append("export const U2T_QUIZ_A: readonly PoolEntry[] = [")
    for e in QUIZ_A:
        out.append(entry_ts(e))
    out.append("];\n")
    out.append("/** The drawing beside each MCQ, keyed by beat id. */")
    out.append("export const U2T_VISUALS: Readonly<Record<string, McqVisual>> = " + ts(u.VISUALS) + ";\n")
    out.append("/** Drawn options, keyed by beat id then option id. */")
    out.append("export const U2T_OPTION_TILES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(u.TILES) + ";\n")
    out.append("/** A drawing for every sort card, keyed by beat id then item id. */")
    out.append("export const U2T_SORT_FIGURES: Readonly<Record<string, Readonly<Record<string, NamedFigure>>>> = " + ts(SORTF) + ";\n")
    return "\n".join(out)


def main() -> int:
    node_induction()
    node_keq()
    node_resonance()
    node_ewg()
    node_phenol()
    node_nomen_priority()
    worked_and_mixups()
    move_nitrophenol()
    quiz_a()
    quiz_c()
    dec04_additions()
    # u2-quiz-a is assembled in content/u2energy/pools.ts, so its entries leave the pool map here.
    QUIZ_A.extend(POOLS.pop(QA, []))
    u.check_names()
    idx = u.CORRECT_INDEX
    for i in set(idx):
        if idx.count(i) > len(idx) / 2:
            fail(f"answer parked at index {i} in {idx.count(i)} of {len(idx)} MCQs")
    if u.FAILURES:
        print("REFUSED. Nothing written:")
        for f in u.FAILURES:
            print("  " + f)
        return 1
    text = emit()
    if u.EM_DASH in text:
        print("REFUSED: an em dash reached the output")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="\n")
    for node, entries in POOLS.items():
        print(f"{node}: {len(entries)}")
    print(f"wrote {OUT.relative_to(REPO)}; correct-answer positions {sorted(idx)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
