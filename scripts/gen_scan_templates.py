"""Reaction rules for the Sandbox scan ("react these together"), written from
the reaction catalogue and scripts/scan_overlay.py. No chemistry is typed in
this file except the three "no reaction" classes at the bottom, each of which
quotes the catalogue's own basis line and is checked against the catalogue's
own example.

    python scripts/gen_scan_templates.py            write the two files
    python scripts/gen_scan_templates.py --check    fail if the files on disk are out of date

Reads
  documentation/designs/reaction-catalogue.json     every reaction, its example, reagents, links
  <catalogue build>/templates.py                    the ordered rule list behind each template name
  scripts/scan_overlay.py                           what the scan adds: guards, student lines, named
                                                    reagents, more examples, a few new reactions

Why the second file: the catalogue stores, for each row, only the one SMARTS
that fired on that row's example. A rule is really an ordered list (Zaitsev
tries the beta carbon with one hydrogen first, then two, then three), and the
order is the regiochemistry. Running one SMARTS without the ones before it
would give a confident wrong product on another molecule. So this script takes
the full list from the catalogue build, and refuses to run unless every SMARTS
the catalogue says fired is in the list it names.

Writes
  src/game/sandbox/scan/scanTemplates.generated.ts   what the browser runs
  src/game/test/sandboxScanCases.generated.json      what the tests replay

Every rule use written here was run on its own example with RDKit and gave
exactly the catalogue's product. A use that does not is dropped and listed on
the console.
"""
import argparse
import importlib.util
import itertools
import json
import sys
from pathlib import Path

from rdkit import Chem, RDLogger, rdBase
from rdkit.Chem import rdChemReactions

RDLogger.DisableLog("rdApp.*")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import scan_overlay as OV  # noqa: E402
CATALOGUE = ROOT / "documentation" / "designs" / "reaction-catalogue.json"
DEFAULT_TEMPLATES = ROOT.parent / "reports" / "gauntlet-dec21" / "catalogue" / "templates.py"
OUT_TS = ROOT / "src" / "game" / "sandbox" / "scan" / "scanTemplates.generated.ts"
OUT_CASES = ROOT / "src" / "game" / "test" / "sandboxScanCases.generated.json"


def flat(smi):
    """Canonical SMILES with the stereo dropped. None if RDKit cannot read it."""
    m = Chem.MolFromSmiles(smi)
    if m is None:
        return None
    return Chem.MolToSmiles(Chem.MolFromSmiles(Chem.MolToSmiles(m, isomericSmiles=False)), isomericSmiles=False)


_RXN = {}


def rxn_of(smarts):
    if smarts not in _RXN:
        r = rdChemReactions.ReactionFromSmarts(smarts)
        r.Initialize()
        _RXN[smarts] = r
    return _RXN[smarts]


def run_stereo(smarts, feed):
    """One SMARTS on a feed with its wedges kept. The set of products, canonical, wedges kept."""
    rxn = rxn_of(smarts)
    mols = [Chem.MolFromSmiles(s) for s in feed]
    if rxn.GetNumReactantTemplates() != len(mols) or any(m is None for m in mols):
        return None
    found = set()
    for prods in rxn.RunReactants(tuple(mols)):
        if len(prods) != 1:
            return None
        p = Chem.RWMol(prods[0])
        try:
            Chem.SanitizeMol(p)
        except Exception:
            continue
        m = Chem.MolFromSmiles(Chem.MolToSmiles(p))
        if m is not None:
            found.add(Chem.MolToSmiles(m))
    return found


def inverting(smarts):
    """The SN2 rule with its carbon turned inside out: the reactant carbon is written one way round, the product carbon the other."""
    left, right = smarts.split(">>")
    if not left.startswith("[CX4") or "[C:1]" not in right:
        sys.exit(f"Cannot write the inverting form of {smarts}")
    return "[C@X4" + left[4:] + ">>" + right.replace("[C:1]", "[C@@:1]", 1)


def run_one(smarts, feed):
    """One SMARTS on one feed. Returns the set of products, each the whole
    product molecule (every fragment), sanitized, stereo dropped. This is what
    the browser can see: the RDKit build for the web does not expose which
    fragment holds map number 1."""
    rxn = rxn_of(smarts)
    mols = [Chem.MolFromSmiles(flat(s)) for s in feed]
    if rxn.GetNumReactantTemplates() != len(mols):
        return None
    found = set()
    for prods in rxn.RunReactants(tuple(mols)):
        if len(prods) != 1:
            return None
        p = Chem.RWMol(prods[0])
        try:
            Chem.SanitizeMol(p)
        except Exception:
            continue
        s = flat(Chem.MolToSmiles(p, isomericSmiles=False))
        if s:
            found.add(s)
    return found


def derive(alternates, feed):
    """The ordered list: the first SMARTS that gives anything wins."""
    for smarts in alternates:
        got = run_one(smarts, feed)
        if got is None:
            return None
        if got:
            return got
    return set()


def has_ch(smi):
    m = Chem.AddHs(Chem.MolFromSmiles(smi))
    return any(b.GetBeginAtom().GetSymbol() + b.GetEndAtom().GetSymbol() in ("CH", "HC") for b in m.GetBonds())


def has_cc(smi):
    m = Chem.MolFromSmiles(smi)
    return any(b.GetBeginAtom().GetSymbol() == "C" and b.GetEndAtom().GetSymbol() == "C" for b in m.GetBonds())


# Rows that are not a reaction a student sets up. Their reagent line points at other rows.
SKIP_ROWS = {
    "0.5": "a carbocation shift is a step inside other reactions; nobody scans a carbocation",
    "7.20": "a concept row (which face is attacked); its reagent line is 'as 7.1 or 7.7'",
}


def fill_ok(smi):
    """A slot the student may leave empty: a small reagent with no C-H bond
    (water, HBr, Br2, cyanide, hydroxide, CO2). The result names it under
    "With", so nothing is added silently."""
    m = Chem.MolFromSmiles(smi)
    return m.GetNumHeavyAtoms() <= 3 and not has_ch(smi)


# ---------------------------------------------------------------- "no reaction" classes
# The catalogue lists cases where a rule gives nothing AND the course says "no
# reaction". A case alone is one molecule. To say "no reaction" for another
# molecule the app needs the class the case stands for. Each class below is the
# catalogue's basis line turned into one SMARTS, and the script checks it
# against the catalogue's own molecule. Owner check: QUESTIONS.md Q4.
def no_reaction_classes(T_module):
    acceptor = T_module.ACCEPTOR
    return {
        # basis: "Friedel-Crafts reactions do not succeed on a ring that carries a strongly electron-withdrawing group"
        "fc_alkyl": {"slot": 0, "smarts": f"[cH]1[cH][cH][c;{acceptor}][cH][cH]1", "why": "The ring carries a strong electron-withdrawing group, so Friedel-Crafts does not run on it."},
        "fc_acyl": {"slot": 0, "smarts": f"[cH]1[cH][cH][c;{acceptor}][cH][cH]1", "why": "The ring carries a strong electron-withdrawing group, so Friedel-Crafts does not run on it."},
        # basis: "tertiary alcohols do not normally react with most oxidizing agents"
        "ox_primary_to_aldehyde": {"slot": 0, "smarts": "[CX4;H0]([#6])([#6])([#6])[OX2H]", "why": "A tertiary alcohol has no hydrogen on the carbon that holds the OH, so this oxidant leaves it alone."},
        "ox_primary_to_acid": {"slot": 0, "smarts": "[CX4;H0]([#6])([#6])([#6])[OX2H]", "why": "A tertiary alcohol has no hydrogen on the carbon that holds the OH, so this oxidant leaves it alone."},
        "ox_secondary_to_ketone": {"slot": 0, "smarts": "[CX4;H0]([#6])([#6])([#6])[OX2H]", "why": "A tertiary alcohol has no hydrogen on the carbon that holds the OH, so this oxidant leaves it alone."},
        # basis: "tertiary does not react" (no N-H to lose)
        "imine": {"slot": 1, "smarts": "[NX3;H0;+0;!$(NC=O)]([CX4])([CX4])[CX4]", "why": "A tertiary amine has no N-H to lose, so no imine or enamine forms."},
    }


def pick(table, rxn, rule, default=None):
    """An overlay entry for one use: the rule's own entry first, then the reaction's."""
    if (rxn, rule) in table:
        return table[(rxn, rule)]
    return table.get((rxn, None), default)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--templates", default=str(DEFAULT_TEMPLATES))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    tpath = Path(args.templates)
    if not tpath.exists():
        sys.exit(f"The catalogue's rule file is not at {tpath}. Pass --templates <path to templates.py>.")
    spec = importlib.util.spec_from_file_location("catalogue_templates", tpath)
    TM = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(TM)
    T = dict(TM.T)
    clash = set(T) & set(OV.NEW_RULES)
    if clash:
        sys.exit(f"The overlay's new rules reuse catalogue rule names: {sorted(clash)}")
    T.update(OV.NEW_RULES)

    cat = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    # Groups that only say where another group sits, not what the molecule can do. "cyclohexene" is an alkene in a
    # six ring: with it in, a rule checked on propene would refuse cyclohexene. The alkene group still counts.
    SHAPE_ONLY = {"cyclohexene"}
    FG = [(f["id"], f["smarts"]) for f in cat["functional_groups"] if f["smarts"] and f["id"] not in SHAPE_ONLY]
    FG += [g for g in OV.EXTRA_GROUPS if g[0] not in {i for i, _ in FG}]
    FGQ = {i: Chem.MolFromSmarts(s) for i, s in FG}
    for i, q in FGQ.items():
        if q is None:
            sys.exit(f"Group {i}: RDKit cannot read its SMARTS")

    def groups(smi):
        m = Chem.MolFromSmiles(smi)
        return sorted(i for i, q in FGQ.items() if m.HasSubstructMatch(q))

    def check_smarts(s, what):
        if Chem.MolFromSmarts(s) is None:
            sys.exit(f"{what}: RDKit cannot read the SMARTS {s}")
        return s

    reagent_name = {flat(r["smiles"]): r["label"] for r in OV.REAGENTS if "smiles" in r}
    tag_ids = {r["id"] for r in OV.REAGENTS if "smiles" not in r}

    def line_for(rxn, rule, cat_line):
        for key in ((rxn, rule, cat_line), (rxn, rule, None), (rxn, None, cat_line), (rxn, None, None)):
            if key in OV.LINES:
                return OV.LINES[key]
        return cat_line

    dropped, entries, seen = [], [], set()

    def link(row):
        # Only a link that opens this very reaction. One that opens a neighbour (the Wolff-Kishner card for a hydrazone) is left out.
        opens = [o for o in (row["app"].get("opens") or []) if o.get("exact")]
        # The arrow trainer first, then the sandbox mechanism, then the wheel, then the product drill.
        rank = lambda o: 0 if o["what"].startswith("trainer") else 1 if "mechanism" in o["what"] else 2 if "arrows" in o["what"] else 3
        best = sorted(opens, key=rank)[:1]
        return ({"href": best[0]["href"], "kind": "arrows" if "(arrows)" in best[0]["what"] else "drill"} if best else None)

    def add(rxn, name, tname, feed, product, cat_line, label, source, co=(), groups_in=(), dispute="none", tags=None, row_co_add=(), dispute_ids=()):
        """One rule use. product None: take what RDKit gives (it must give exactly one thing)."""
        if (rxn, tname) in OV.DROP:
            return
        if tname not in T:
            dropped.append(f"{rxn} {source}: no rule list named '{tname}'")
            return
        feed_flat = [flat(s) for s in feed]
        if any(f is None for f in feed_flat):
            dropped.append(f"{rxn} {source}: RDKit cannot read {feed}")
            return
        got = derive(T[tname], feed_flat)
        if product is None:
            if not got or len(got) != 1:
                dropped.append(f"{rxn} {source}: '{tname}' on {feed_flat} gives {sorted(got) if got else got}; an example must give exactly one product")
                return
            want = next(iter(got))
        else:
            want = flat(product)
            if got is None or got != {want}:
                dropped.append(f"{rxn} {source}: '{tname}' on {feed_flat} gives {sorted(got) if got else got}, expected {want}")
                return
        if "." in want and tname not in OV.PIECES:
            dropped.append(f"{rxn} {source}: '{tname}' on {feed_flat} gives loose pieces {want}")
            return
        line = line_for(rxn, tname, cat_line)
        key = (rxn, tname, line, tuple(feed_flat))
        if key in seen:
            return
        seen.add(key)
        slot_groups = [groups(s) for s in feed_flat]
        # A slot whose example has no functional group and no carbon chain is a reagent (hydroxide, HBr, water):
        # only that exact reagent may stand there, because the reagent line names it.
        exact = [not g and not has_cc(s) for g, s in zip(slot_groups, feed_flat)]
        t_tags, t_also = tags if tags is not None else pick(OV.TAGS, rxn, tname, ([], []))
        need = list(pick(OV.NEED, rxn, tname, []))
        t_also = list(t_also) + [n for n in need if n not in t_tags and n not in t_also]
        for t in list(t_tags) + list(t_also):
            if t not in tag_ids:
                sys.exit(f"{rxn} {tname}: tag '{t}' is not a condition in the overlay's reagent list")
        guards = list(OV.GUARDS_BY_TEMPLATE.get(tname, [])) + list(OV.GUARDS_BY_RXN.get(rxn, []))
        for g in guards:
            check_smarts(g["smarts"], f"guard on {tname}")
        needs = [{"slot": s, "smarts": check_smarts(q, f"needs on {rxn}")} for s, q in pick(OV.NEEDS, rxn, tname, [])]
        notes = []
        for n in pick(OV.NOTES, rxn, tname, []):
            note = {"slot": n["slot"], "smarts": check_smarts(n["smarts"], "note"), "text": n["text"]}
            if "with" in n:
                note["withSlot"], note["withSmarts"] = n["with"][0], check_smarts(n["with"][1], "note")
            notes.append(note)
        over_label = OV.LABELS.get((rxn, tname))
        label = over_label if over_label is not None else label
        if tname in ("eas_br", "eas_cl", "eas_nitro"):
            # The directing rule tries benzene, then para to a donor, then meta to an acceptor. Only the para answer has an ortho twin to tell apart.
            fired = next(i for i, sm in enumerate(T[tname]) if run_one(sm, feed_flat))
            label = "para product" if fired == 1 else ""
        any_co = [check_smarts(c, "coAny") for c in pick(OV.CO_ANY, rxn, tname, [])]
        # A co-reactant that is a second equivalent of a fed molecule, or one of the base class, is not named one by one.
        co = [c for c in co if c not in feed_flat and not any(Chem.MolFromSmiles(c).HasSubstructMatch(Chem.MolFromSmarts(q)) for q in any_co)]
        entries.append({"rxn": rxn, "name": pick(OV.NAMES, rxn, tname, name), "conditions": line, "template": tname, "feed": feed_flat, "product": want,
                        "groups": slot_groups, "exact": exact,
                        "label": label if label and len(label) <= 28 else "", "co": sorted(set(co) | {flat(c) for c in pick(OV.CO_ADD, rxn, tname, [])} | set(row_co_add)),
                        "coAny": any_co, "coNeeded": bool(any_co) and (rxn, tname) not in OV.CO_OPTIONAL and (rxn, None) not in OV.CO_OPTIONAL,
                        "groupsIn": list(groups_in), "dispute": dispute, "needs": needs,
                        "guards": [{"slot": g["slot"], "smarts": g["smarts"], "why": g["why"], "bridged": bool(g.get("bridged"))} for g in guards],
                        "notes": notes, "tags": list(t_tags), "also": list(t_also),
                        "double": (rxn, tname) in OV.DOUBLE or (rxn, None) in OV.DOUBLE,
                        "repeat": [list(p) for p in pick(OV.REPEAT, rxn, tname, [])], "pieces": tname in OV.PIECES,
                        "coTag": pick(OV.CO_TAG, rxn, tname, None), "twice": pick(OV.TWICE, rxn, tname, None),
                        "need": need, "gated": (rxn, tname) in OV.TAG_GATED or (rxn, None) in OV.TAG_GATED, "matchBase": list(pick(OV.MATCH_BASE, rxn, tname, [])),
                        "disagree": next((OV.DISPUTE_LINES[d] for d in dispute_ids if d in OV.DISPUTE_LINES), None),
                        "disagreeStereo": next((d in OV.DISPUTE_STEREO for d in dispute_ids if d in OV.DISPUTE_LINES), False),
                        "together": tname in OV.PIECES or rxn in OV.TOGETHER,
                        "source": source, "raw_feed": list(feed), "catalogue_line": cat_line})

    by_id = {r["id"]: r for r in cat["reactions"]}

    def add_row(r, tname, feed, product, cat_line, label, source, co=()):
        add(r["id"], r["name"], tname, feed, product, cat_line, label, source, co=co, groups_in=r["functional_group_in"], dispute=r["dispute_level"], dispute_ids=r.get("disputes") or [])

    for r in cat["reactions"]:
        t = r["reaction_template"]
        if r["id"] in SKIP_ROWS:
            continue
        if t["smarts"] not in T.get(t["name"], []):
            sys.exit(f"Row {r['id']}: the catalogue says '{t['smarts']}' fired, but it is not in the rule list '{t['name']}'. The two files are out of step: rebuild the catalogue.")
        fed_flat = [flat(s) for s in t["fed"]]
        rest = [flat(s) for s in r["reactants"]]
        for f in fed_flat:
            if f in rest:
                rest.remove(f)
        add_row(r, t["name"], t["fed"], r["products"][0], r["reagents"], "", "row", co=rest)
        for kind in ("outcomes", "other_examples"):
            for v in r[kind]:
                # The example may list a base or counter-ion beside what the rule takes: find the part the rule runs on.
                tn, want = v["derived_by"], flat(v["product"])
                n = rxn_of(T[tn][0]).GetNumReactantTemplates() if tn in T else 0
                for feed in itertools.permutations(v["reactants"], n):
                    if derive(T[tn], [flat(s) for s in feed]) == {want}:
                        rest = [flat(s) for s in v["reactants"]]
                        for f in feed:
                            rest.remove(flat(f))
                        add_row(r, tn, list(feed), v["product"], v.get("conditions") or r["reagents"], v.get("label", ""), kind, co=rest)
                        break
                else:
                    dropped.append(f"{r['id']} {kind} '{v.get('label', '')}': no part of {v['reactants']} gives {want} by '{tn}'")
    for e in cat["edges"]:
        if e["edge_kind"] not in ("edge", "also_from", "stage") or not e.get("template") or e["template"] not in T:
            continue
        r = by_id[e["reaction"]]
        if r["id"] in SKIP_ROWS:
            continue
        n = rxn_of(T[e["template"]][0]).GetNumReactantTemplates()
        want = flat(e["example"]["products"][0])
        for feed in itertools.permutations(e["example"]["reactants"], n):
            if derive(T[e["template"]], [flat(s) for s in feed]) == {want}:
                add_row(r, e["template"], list(feed), want, e["reagents"], "", "edge:" + e["edge_kind"])
                break
        else:
            dropped.append(f"{r['id']} edge {e['from']}>{e['to']}: no feed order gives the edge's product")
    from_catalogue = len(entries)

    # ---- the overlay: more examples for the catalogue's rules, then the reactions it adds
    for rxn, tname, feed, cat_line in OV.extra_examples():
        r = by_id.get(rxn)
        if r is None:
            sys.exit(f"Overlay example for {rxn}: no such reaction in the catalogue")
        if cat_line is None:
            # The line of a catalogue use of the same rule in the same reaction, else the row's line.
            same = [e for e in entries[:from_catalogue] if e["rxn"] == rxn and e["template"] == tname]
            cat_line = same[0]["catalogue_line"] if same else r["reagents"]
        co = next((e["co"] for e in entries[:from_catalogue] if e["rxn"] == rxn and e["template"] == tname), [])
        add_row(r, tname, feed, None, cat_line, "", "overlay", co=[c for c in co if flat(c) not in [flat(f) for f in feed]])
    for rxn, name, tname, cat_line, feed, product, groups_in, tags, co, label in OV.NEW_ROWS:
        if rxn in by_id:
            sys.exit(f"Overlay reaction id {rxn} is already a catalogue id")
        add(rxn, name, tname, feed, product, cat_line, label, "overlay:new", co=[flat(c) for c in co], groups_in=groups_in, tags=tags)
    # The rules in use.
    used = sorted({e["template"] for e in entries})
    templates = {}
    for name in used:
        slots = rxn_of(T[name][0]).GetNumReactantTemplates()
        templates[name] = {"smarts": T[name], "slots": slots, "fill": [None] * slots, "stereo": []}
    # Which slots may be left empty: only where every catalogue example of the rule feeds
    # the same small reagent there (the overlay's examples do not vote, or adding HCl
    # beside HBr would take the default away).
    for name, t in templates.items():
        voters = [e for e in entries[:from_catalogue] if e["template"] == name] or [e for e in entries if e["template"] == name]
        for i in range(t["slots"]):
            fed = {e["feed"][i] for e in voters}
            if len(fed) == 1 and fill_ok(next(iter(fed))) and t["slots"] > 1:
                t["fill"][i] = next(iter(fed))
        if name in OV.FILL:
            t["fill"] = [None if f is None else flat(f) for f in OV.FILL[name]]
        # never every slot: at least one molecule must be the student's
        if all(f is not None for f in t["fill"]):
            t["fill"][0] = None

    # ---- stereo: the few rules whose wedges are worked out
    for name in OV.INVERT:
        if name in templates:
            templates[name]["stereo"] = [inverting(s) for s in T[name]]
    for name in OV.RETAIN:
        if name in templates:
            templates[name]["stereo"] = list(T[name])
    for name, rules in OV.STEREO_RULES.items():
        if name in templates:
            templates[name]["stereo"] = list(rules)

    def stereo_product(name, feed):
        for s in templates[name]["stereo"]:
            got = run_stereo(s, feed)
            if got:
                return got
        return set()

    def iso(s):
        return Chem.MolToSmiles(Chem.MolFromSmiles(s))

    stereo_cases = []
    for name, feed, want in OV.STEREO_FIXTURES:
        got = stereo_product(name, feed)
        if got != {iso(want)}:
            sys.exit(f"Stereo fixture: '{name}' on {feed} gives {sorted(got)}, expected {iso(want)}")
        stereo_cases.append({"template": name, "feed": feed, "product": iso(want)})
    # Every catalogue row with wedges on a rule that works them out must come back as the catalogue drew it.
    for r in cat["reactions"]:
        t = r["reaction_template"]
        if t["name"] in templates and templates[t["name"]]["stereo"] and any(c in "".join(t["fed"]) for c in "@/\\"):
            got = stereo_product(t["name"], t["fed"])
            if got != {iso(r["products"][0])}:
                sys.exit(f"Row {r['id']}: the stereo form of '{t['name']}' gives {sorted(got)}, the catalogue drew {iso(r['products'][0])}")
            stereo_cases.append({"template": t["name"], "feed": t["fed"], "product": iso(r["products"][0])})

    # ---- no reaction
    classes = no_reaction_classes(TM)
    none_rules = []
    for r in cat["reactions"]:
        for c in r["no_reaction_cases"]:
            if not c["derived"] or not c["what_happens_instead"].startswith("no reaction"):
                continue
            tname = c["how"].split("'")[1]
            cls = classes.get(tname)
            if cls is None or tname not in templates:
                dropped.append(f"{r['id']} no-reaction '{c['label']}': no class written for rule '{tname}'")
                continue
            feed = [flat(s) for s in c["reactants"]]
            if derive(T[tname], feed) != set():
                sys.exit(f"{r['id']}: '{c['label']}' is a no-reaction case but '{tname}' gives a product")
            if not Chem.MolFromSmiles(feed[cls["slot"]]).HasSubstructMatch(Chem.MolFromSmarts(cls["smarts"])):
                sys.exit(f"{r['id']}: the class written for '{tname}' does not match the catalogue's own case {feed}")
            t_tags, t_also = pick(OV.TAGS, r["id"], tname, ([], []))
            none_rules.append({"rxn": r["id"], "name": pick(OV.NAMES, r["id"], tname, r["name"]), "conditions": line_for(r["id"], tname, r["reagents"]), "template": tname, "slot": cls["slot"], "smarts": cls["smarts"],
                               "groups": [groups(s) for s in feed], "why": cls["why"], "basis": c["basis"], "feed": feed, "label": c["label"], "tags": list(t_tags), "also": list(t_also)})

    links = {r["id"]: link(r) for r in cat["reactions"]}

    reagents = []
    for r in OV.REAGENTS:
        item = {"id": r["id"], "label": r["label"], "set": r["set"], "smiles": None, "drawn": []}
        if "smiles" in r:
            item["smiles"] = flat(r["smiles"])
            if item["smiles"] is None:
                sys.exit(f"Reagent {r['id']}: RDKit cannot read {r['smiles']}")
        for d in r.get("drawn", []):
            f = flat(d)
            if f is None:
                sys.exit(f"Reagent {r['id']}: RDKit cannot read the drawn form {d}")
            item["drawn"].append(f)
        reagents.append(item)
    for s in OV.SALT_RULES:
        rxn_of(s)

    # ---------------------------------------------------------------- write
    keep = ("rxn", "name", "conditions", "template", "feed", "product", "label", "co", "coAny", "coNeeded", "groups", "exact", "groupsIn", "dispute", "needs", "guards", "notes", "tags", "also", "double", "repeat", "pieces", "coTag", "twice", "need", "gated", "matchBase", "disagree", "disagreeStereo", "together")
    ts_entries = [{k: e[k] for k in keep} for e in entries]
    ts_templates = {n: {"smarts": t["smarts"], "fill": t["fill"], "stereo": t["stereo"]} for n, t in templates.items()}
    data = {"catalogueDate": cat["generated"], "rdkit": rdBase.rdkitVersion, "groups": [{"id": i, "smarts": s} for i, s in FG], "templates": ts_templates,
            "entries": ts_entries, "none": [{k: n[k] for k in ("rxn", "name", "conditions", "template", "slot", "smarts", "groups", "why", "tags", "also")} for n in none_rules],
            "links": {k: v for k, v in links.items() if v}, "reagents": reagents, "spectators": [flat(s) for s in OV.SPECTATORS], "saltRules": list(OV.SALT_RULES)}
    ts = ("// GENERATED by scripts/gen_scan_templates.py from documentation/designs/reaction-catalogue.json and scripts/scan_overlay.py.\n"
          "// Do not edit by hand: change the catalogue or the overlay and run the script again.\n"
          "// Every rule use below was run on its own example with RDKit " + rdBase.rdkitVersion + ".\n"
          'import type { ScanData } from "./types";\n\n'
          "export const SCAN_DATA: ScanData = " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n")

    # Test cases: every use replayed on its own example (as the catalogue wrote
    # it, stereo marks and all), every no-reaction case, and a cross-check grid:
    # each rule run on a spread of the catalogue's own molecules, so the
    # browser's RDKit build is held to this one molecule by molecule.
    pool = sorted({s for e in entries for s in e["feed"]})
    grid = []
    for name, t in sorted(templates.items()):
        example = next(e for e in entries if e["template"] == name)
        for j, probe in enumerate(pool):
            if (j + len(name)) % 7:
                continue
            feed = [probe] + example["feed"][1:]
            got = derive(T[name], feed)
            grid.append({"template": name, "feed": feed, "products": sorted(got) if got else []})
    # A use offered only under its named condition is replayed with that condition.
    cases = {"replay": [{"rxn": e["rxn"], "template": e["template"], "conditions": e["conditions"], "feed": e["raw_feed"] + ([e["raw_feed"][e["twice"]]] if e["twice"] is not None else []), "product": e["product"], "source": e["source"],
                         "tags": e["tags"][:1] if (e["rxn"], e["template"]) in OV.TAG_GATED or (e["rxn"], None) in OV.TAG_GATED else []} for e in entries],
             "none": [{"rxn": n["rxn"], "conditions": n["conditions"], "feed": n["feed"], "label": n["label"]} for n in none_rules],
             "stereo": stereo_cases,
             "grid": grid}
    cases_text = json.dumps(cases, indent=0, ensure_ascii=False) + "\n"

    print(f"{len(entries)} rule uses ({from_catalogue} from the catalogue, {len(entries) - from_catalogue} from the overlay) over {len(templates)} rules from {len({e['rxn'] for e in entries})} reactions; "
          f"{len(none_rules)} no-reaction rules; {len(stereo_cases)} stereo checks; {len(grid)} grid runs; {len(dropped)} dropped")
    for d in dropped:
        print("  dropped:", d)
    if args.check:
        stale = [p.name for p, text in ((OUT_TS, ts), (OUT_CASES, cases_text)) if not p.exists() or p.read_text(encoding="utf-8") != text]
        if stale:
            sys.exit("Out of date: " + ", ".join(stale) + ". Run python scripts/gen_scan_templates.py")
        print("Up to date.")
        return
    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS.write_text(ts, encoding="utf-8", newline="\n")
    OUT_CASES.write_text(cases_text, encoding="utf-8", newline="\n")
    print("wrote", OUT_TS.relative_to(ROOT), "and", OUT_CASES.relative_to(ROOT))


if __name__ == "__main__":
    main()
