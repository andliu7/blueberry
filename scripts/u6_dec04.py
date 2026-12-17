"""
Unit 6, the 5 Dec 2026 build (orgo2-dec04, piece units-6-7). A DRAFT, like every
entry in scripts/u6_pools.py, which imports this file and calls build_all() from
its own build(). Nothing here runs on its own.

WHAT IT ADDS, through u6_pools.py's own helpers and rules (no number is typed):

1. Six worked examples (UNIT-6-PLAN "Worked example" per lesson), each an L0
   question that opens its lesson: the brief is the plan's first-step line and
   the explanation walks every step. The headline one, u6-solve-worked, reads a
   structure from the formula, IR, 13C and 1H together. Every count comes from
   dou, c_signals, quaternary_classes, pattern, ir_bands and co_band; every
   range from the cited table (rng); every key is the one option the data fit.
2. The ppm-range board, u6-shift-board. Owner question 21 says only the ORDER of
   shifts is graded, so the board matches five kinds of H to their place left to
   right, not to numbers. The order is read off the cited ranges (they must not
   overlap) and checked against the additive predictor by 1.0 ppm or more. The
   ranges themselves appear only in the why lines.
3. The topicity drawing, u6-top-draw: draw the one C4H9Cl whose CH2 holds
   diastereotopic H, decided by rule 9 (D replacement in 3-D) over all four
   isomers. Graded without stereo, so it needs no wedge grader (owner Q11).
"""

from __future__ import annotations

import types

g: types.ModuleType  # u6_pools, bound by build_all()


def _bind(module: types.ModuleType) -> None:
    global g
    g = module


def place_first(node: str, id: str) -> None:
    """Move one entry to the front of its pool (a worked example opens its lesson)."""
    pool = g.POOLS[node]
    hit = [e for e in pool if g.entry_id(e) == id]
    if len(hit) != 1:
        g.fail(f"place_first: {id} not in {node}")
        return
    pool.remove(hit[0])
    pool.insert(0, hit[0])


def fits_key(options: dict[str, str], fits) -> str | None:
    hits = [k for k, s in options.items() if fits(s)]
    return hits[0] if len(hits) == 1 else None


def sing(n: int, one: str, many: str) -> str:
    return f"{g.WORD.get(n, str(n)).lower()} {one if n == 1 else many}"


# ---------------------------------------------------------------------------
# 1. Worked examples
# ---------------------------------------------------------------------------

def solve_worked() -> None:
    """UNIT-6-PLAN u6-solve: 3,3-dimethylbutan-2-one from C6H12O, IR, 13C and 1H."""
    node = "u6-solve"
    key = "CC(=O)C(C)(C)C"
    opts = {"key": key, "ald": "CC(C)(C)CC=O", "hex": "CCCCC(C)=O"}
    names = {"key": "3,3-dimethylbutan-2-one", "ald": "3,3-dimethylbutanal", "hex": "hexan-2-one"}
    want = g.pattern(key)
    n_dou, band, n_c, n_q = g.dou(key), g.co_band(key), g.c_signals(key), g.quaternary_classes(key)
    if want != [(9, "Singlet"), (3, "Singlet")] or n_dou != 1 or "alcohol O-H" in g.ir_bands(key):
        g.fail(f"u6-solve-worked: the data card says 9 H s, 3 H s, one degree, no O-H; RDKit gives {want}, {n_dou}")

    def fits(s: str) -> bool:
        return (g.formula(s) == g.formula(key) and g.dou(s) == 1 and not g.has_oh(s) and "C=O" in g.ir_bands(s)
                and g.c_signals(s) == n_c and g.pattern(s) == want)

    for k, s in opts.items():
        if g.formula(s) != g.formula(key):
            g.fail(f"u6-solve-worked: option {k} is {g.formula(s)}")
    if n_q != 2:
        g.fail(f"u6-solve-worked: the steps say two carbons carry no H; rule 4 gives {n_q}")
    tbu, me = g.piece("tert-Butyl"), g.piece("CH₃ with no H next door")
    # The two bare carbons' MEASURED shifts (NMRShiftDB2, the numbers the plot draws), each
    # checked inside its cited 13C range: the C=O in c-ketone, the quaternary C in c-alkane.
    bare = sorted((p["at"] for p in g.c13_panel(key)["peaks"] if p["h"] < 0.5), reverse=True)
    rows = {r[0]: r for r in g.gen_spectra.C13_TABLE}
    co_rng, cc_rng = rows["c-ketone"], rows["c-alkane"]
    if len(bare) != 2 or not co_rng[6] <= bare[0] <= co_rng[5] or not cc_rng[6] <= bare[1] <= cc_rng[5]:
        g.fail(f"u6-solve-worked: the bare carbons {bare} are not one C=O and one alkane C by the cited ranges")
        bare = [0.0, 0.0]
    # Round 3 (10 Dec 2026, critic): the flagship was a 3-option pick under the spectra, so a
    # student could eliminate rather than solve. It is now a drawing (graded on the InChI), with
    # the steps there to reveal one at a time; rule 10 runs over nine C6H12O isomers.
    cands = [key, opts["ald"], opts["hex"], "CCCC(=O)CC", "CC(C)CC(C)=O", "CCC(=O)C(C)C",
             "CCCCCC=O", "CCC(C)(C)C=O", "OC1CCCCC1"]
    g.draw(node, "u6-solve-worked", "Worked example. C₆H₁₂O with its IR, ¹³C and ¹H. Draw the structure.",
           "First step: degrees of unsaturation from the formula, before you look at any spectrum.",
           g.spectra_visual(key, ("ir", "c13", "h1"), "the data",
                            steps=[(f"The formula: C₆H₁₂O has {sing(n_dou, 'degree', 'degrees')} of unsaturation, one ring or one pi bond.", None),
                                   (f"IR: a strong dip near {band} cm⁻¹ and no broad O-H dip near 3400. A ketone C=O uses the degree.", "ir"),
                                   (f"¹³C: {sing(n_c, 'stick', 'sticks')}. The {g.WORD[n_q].lower()} short ones are carbons with no H: the C=O far left at {bare[0]:.0f} ppm, "
                                    f"and one at {bare[1]:.0f} ppm, inside the {cc_rng[6]} to {cc_rng[5]} ppm range for a C with only C around it.", "c13"),
                                   ("¹H: two singlets. The integration reads 9 H and 3 H. A 9 H singlet is a tert-butyl; a 3 H singlet is a CH₃ on an atom with no H.", "h1"),
                                   ("Check the formula: C₄H₉ plus CH₃ plus C=O is C₆H₁₂O, nothing missing.", None),
                                   ("Join: both signals are singlets, so neither group touches an H-bearing carbon. The C=O sits between them. Draw it.", "h1")]),
           key, "3,3-dimethylbutan-2-one",
           f"One degree and a C=O band near {band} make a ketone. The 9 H singlet is a tert-butyl, the 3 H singlet a CH₃, and the C=O sits between them.",
           "Two singlets: neither group has an H-bearing neighbour. Put the C=O between them.",
           f"One degree, a C=O band near {band} and no O-H: a ketone. The 9 H singlet is a tert-butyl and the 3 H singlet a CH₃. "
           "Both are singlets, so the C=O sits between them: 3,3-dimethylbutan-2-one.",
           g.prov(f"rule 10 over nine C6H12O isomers: rule 1 degrees, the cited C=O band, rule 4 13C classes ({n_c}, {n_q} with no H), rules 2 and 3 for the 1H pattern "
                  f"(pieces {g.pattern_text(tbu)} and {g.pattern_text(me)}); graded on the standard InChI", g.S_STRUCT, g.OUTLINE),
           g.ST_C, cands, fits,
           misses=[(opts["ald"], names["ald"], f"An aldehyde: its ¹H would show {g.pattern_text(g.pattern(opts['ald']))}. The data have only two singlets."),
                   (opts["hex"], names["hex"], f"A ketone too, but its chain gives {g.WORD[g.h_signals(opts['hex'])].lower()} ¹H signals and {g.WORD[g.c_signals(opts['hex'])].lower()} ¹³C signals.")],
           level=0)
    place_first(node, "u6-solve-worked")


# Round 3 (10 Dec 2026, critic: Chad 15.6a-e work full spectra to an unaided structure).
# Five drawings in u6-solve, easier first: the formula and the drawn spectra only, no data
# card, no options, no step count. Every shift on the plots is measured (u6_nmr_reference);
# "Show the steps" walks every step with the plotted numbers. Rule 10 runs over a listed set of isomers on
# exactly what the student is shown: formula, IR bands, 13C count (when 13C is shown), and
# for 1H the H count, the n + 1 pattern and the cited environment of each chain signal, plus
# the number of ring H (ring H overlap on a real spectrum, so their splitting is not graded).

def seen(s: str, kinds: tuple[str, ...]) -> tuple:
    chain = sorted((n, mult, g.h_env(s, c)[0]) for n, mult, c in g.h_sets(s) if c in g.chain_atoms(s))
    return (g.formula(s), g.ir_bands(s), g.c_signals(s) if "c13" in kinds else None, chain, g.ring_h(s))


def signal_lines(key: str) -> list[str]:
    """'2 H quartet at 2.4 ppm' for each chain signal, left to right, at the plotted (measured) shift."""
    out = []
    for n, mult, c in sorted(g.h_sets(key), key=lambda t: -g.h_shift_plotted(key, t[2])):
        if c not in g.chain_atoms(key):
            continue
        out.append(f"{n} H {mult.lower()} at {g.h_shift_plotted(key, c):.1f} ppm")
    return out


UNAIDED = [
    # (id, key, name, kinds, level, isomers, misses, pieces line, join line, brief)
    ("u6-solve-spec-pentanone", "CCC(=O)CC", "pentan-3-one", ("ir", "c13", "h1"), 1,
     ["CCCC(C)=O", "CC(C)C(C)=O", "CCCCC=O", "CC(C)(C)C=O", "OC1CCCC1", "C1CCOCC1"],
     [("CCCC(C)=O", "pentan-2-one", "A ketone too, but its chain gives a 3 H singlet and three more signals.")],
     "Only two ¹H signals for ten H: the molecule has a mirror plane. A 4 H quartet and a 6 H triplet are two equal ethyls.",
     "Two ethyls and a C=O make C₅H₁₀O, and the CH₂ sit near 2.4 ppm, next to the C=O. The C=O joins the two ethyls.",
     "First step: degrees of unsaturation from the formula."),
    ("u6-solve-spec-butanone", "CCC(C)=O", "butan-2-one", ("ir", "c13", "h1"), 2,
     ["CCCC=O", "OC1CCC1", "C1CCOC1"],
     [("CCCC=O", "butanal", "An aldehyde would show its CHO H near 9.7 ppm. Nothing on this plot sits past 3 ppm.")],
     "A 3 H singlet is a CH₃ with no H next door. A 2 H quartet and a 3 H triplet split each other: an ethyl.",
     "CH₃ plus ethyl plus C=O is C₄H₈O. The singlet and the quartet both sit in the range for H next to a C=O, so the C=O joins them.",
     "Degrees first, then the IR, then turn the ¹H signals into pieces."),
    ("u6-solve-spec-ester", "CCOC(C)=O", "ethyl acetate", ("ir", "c13", "h1"), 2,
     ["CCC(=O)OC", "CCCOC=O", "CC(C)OC=O", "CCCC(=O)O", "CC(C)C(=O)O", "C1COCCO1"],
     [("CCC(=O)OC", "methyl propanoate", "Same pieces, joined the other way. Its CH₃ singlet would sit on the O near 3.7 ppm, and the CH₂ quartet near 2.3 ppm."),
      ("CCCC(=O)O", "butanoic acid", "An acid shows a very broad O-H band from 2500 to 3300. This IR has none.")],
     "The 2 H quartet and 3 H triplet are an ethyl. The 3 H singlet is a CH₃ with no H next door.",
     "The quartet sits near 4.1 ppm, so its CH₂ is on the ester O. The singlet sits near 2.0 ppm, so its CH₃ is on the C=O.",
     "Two O and a C=O band near 1735: think ester, then ask which group sits on the O."),
    ("u6-solve-spec-benzyl", "OCc1ccccc1", "phenylmethanol", ("ir", "h1"), 2,
     ["COc1ccccc1", "Cc1ccccc1O", "Cc1cccc(O)c1", "Cc1ccc(O)cc1"],
     [("COc1ccccc1", "methoxybenzene", "No O-H band here would fit it, and this IR has one. Its CH₃ would also be 3 H, not 2 H."),
      ("Cc1ccc(O)cc1", "4-methylphenol", "It has only four ring H, and its CH₃ would be 3 H.")],
     "Five ring H mean one group on the ring. The 2 H singlet is a CH₂ with no H-bearing neighbour, and the broad O-H band plus the broad 1 H hump is an OH.",
     "C₆H₅ plus CH₂ plus OH is C₇H₈O. The CH₂ sits near 4.6 ppm, on the O, so the ring, the CH₂ and the OH join in a line.",
     "Four degrees with five ring H: a benzene ring with one group. Find the group."),
    ("u6-solve-spec-acph", "CC(=O)c1ccccc1", "1-phenylethan-1-one", ("ir", "h1"), 3,
     ["O=CCc1ccccc1", "Cc1ccccc1C=O", "Cc1cccc(C=O)c1", "Cc1ccc(C=O)cc1"],
     [("O=CCc1ccccc1", "2-phenylacetaldehyde", "An aldehyde would show its CHO H near 9.7 ppm, and its CH₂ would be 2 H."),
      ("Cc1ccc(C=O)cc1", "4-methylbenzaldehyde", "It has four ring H and a CHO H near 10 ppm. This plot has five ring H and nothing past 8.")],
     "Five ring H mean one group on the ring. The only other signal is a 3 H singlet: a CH₃ with no H next door.",
     "C₆H₅ plus CH₃ plus C=O is C₈H₈O. The C=O band sits near 1690, lower than a plain ketone, because the ring conjugates with it; the C=O joins the ring and the CH₃.",
     "Five degrees: a ring takes four. The fifth is in the IR."),
]


def solve_unaided() -> None:
    node = "u6-solve"
    for id, key, name, kinds, level, isomers, misses, pieces, join, brief in UNAIDED:
        want = seen(key, kinds)
        n_dou = g.dou(key)
        bands = g.ir_bands(key)
        ir_line = (f"IR: a strong C=O dip near {g.co_band(key)} cm⁻¹" if "C=O" in bands else "IR: no C=O dip")
        ir_line += ", and a broad O-H dip near 3400." if g.has_oh(key) else ", and no broad O-H dip."
        sigs = signal_lines(key)
        steps = [(f"The formula: {g.pretty(key)} has {sing(n_dou, 'degree', 'degrees')} of unsaturation.", None), (ir_line, "ir")]
        if "c13" in kinds:
            steps.append((f"¹³C: {sing(g.c_signals(key), 'stick', 'sticks')}, so {sing(g.c_signals(key), 'kind', 'kinds')} of carbon.", "c13"))
        ring = g.ring_h(key)
        steps.append((f"¹H, left to right: " + ("" if not ring else f"{ring} ring H, then ") + "; ".join(sigs) + ".", "h1"))
        steps += [(pieces, "h1"), (join, None)]
        g.draw(node, id, f"{g.pretty(key)}. Read the spectra and draw the structure.", brief,
               g.spectra_visual(key, kinds, "the spectra", steps=steps),
               key, name,
               join,
               "Count degrees, read the IR for C=O and O-H, then turn each ¹H signal into a piece and join them.",
               f"{pieces} {join}",
               g.prov(f"rule 10 over {len(isomers) + 1} {g.pretty(key)} isomers on exactly what is shown: formula, the cited IR bands, "
                      + ("rule 4 13C count, " if "c13" in kinds else "")
                      + "rules 2 and 3 with each chain signal's cited environment, and the ring H count; measured shifts from scripts/u6_nmr_reference.json; graded on the standard InChI",
                      g.S_STRUCT, g.OUTLINE),
               g.ST_C + (g.IR_C if g.has_oh(key) else ()), [key] + isomers, lambda s, w=want, k=kinds: seen(s, k) == w,
               misses=misses, level=level)


def shift_worked() -> None:
    """u6-shift: three H environments with cited ranges that do not overlap, ordered left to right."""
    node = "u6-shift"
    smi = "Cc1ccc(C=O)cc1"
    m = g.mol(smi)
    cho = [a.GetIdx() for a in m.GetAtoms() if g.is_carbonyl_c(a)][0]
    me = [a.GetIdx() for a in m.GetAtoms() if a.GetSymbol() == "C" and not a.GetIsAromatic() and a.GetTotalNumHs() == 3][0]
    ring = [a.GetIdx() for a in m.GetAtoms() if a.GetIsAromatic() and a.GetTotalNumHs() == 1][0]
    sites = {"cho": cho, "ring": ring, "me": me}
    env = {k: g.h_env(smi, c) for k, c in sites.items()}
    order = sorted(sites, key=lambda k: -env[k][1])
    for a, b in zip(order, order[1:]):
        if env[a][1] <= env[b][2]:
            g.fail(f"u6-shift-worked: cited ranges overlap {env}")
        if g.predicted(smi, sites[a]) - g.predicted(smi, sites[b]) < 1.0:
            g.fail("u6-shift-worked: the predictor does not keep the order by 1.0 ppm")
    text = {"cho": "CHO", "ring": "ring H", "me": "CH₃"}
    orders = {"right": ["cho", "ring", "me"], "ring1": ["ring", "cho", "me"], "me1": ["me", "ring", "cho"]}
    g.mcq(node, "u6-shift-worked", "Worked example. Order 4-methylbenzaldehyde's H from left to right.",
          [("right", "CHO, then ring H, then CH₃", f"CHO at {g.rng(smi, cho)}, ring H at {g.rng(smi, ring)}, CH₃ on the ring at {g.rng(smi, me)}."),
           ("ring1", "Ring H, then CHO, then CH₃", f"Ring H sit far left, at {g.rng(smi, ring)}, but the H on the C=O carbon sits further, {g.rng(smi, cho)}."),
           ("me1", "CH₃, then ring H, then CHO", "That runs right to left. Downfield, the left end, is where the most deshielded H sit.")],
          next((k for k, v in orders.items() if v == order), None), "right",
          f"Worked example. Step 1: name what each H's carbon holds. The CHO H sits on the C=O carbon, the ring H on the ring, the CH₃ on a ring carbon. "
          f"Step 2: read each range from the chart: CHO {g.rng(smi, cho)}, ring H {g.rng(smi, ring)}, CH₃ next to a ring {g.rng(smi, me)}. "
          f"Step 3: the ranges do not overlap, so the order left to right is {', '.join(text[k] for k in order)}. "
          "Only the order matters here; the exact ppm of each signal is not needed.",
          g.prov("rule 8: each environment by RDKit, its range from the cited table; ranges must not overlap and the predictor must keep the order by 1.0 ppm", g.S_SHIFT, g.PAVIA),
          {**g.structure(smi, "4-methylbenzaldehyde"), "steps": g.steps_out([
              ("Name what each H's carbon holds: the CHO H is on the C=O carbon, the ring H on the ring, the CH₃ on a ring carbon.", None),
              (f"Read each range from the chart: CHO {g.rng(smi, cho)}, ring H {g.rng(smi, ring)}, CH₃ on a ring {g.rng(smi, me)}.", None),
              ("The ranges do not overlap, so left to right is CHO, then ring H, then CH₃.", None)])},
          brief="First step: for each H, name what sits on its carbon: O, halogen, C=O, a ring, or only carbon.",
          level=0, concepts=g.NMR_C, convention=g.PAVIA)
    place_first(node, "u6-shift-worked")


def pieces_worked() -> None:
    """u6-pieces: 3-methylbutan-2-one, C5H10O, read as an isopropyl, a C=O and a CH3."""
    node = "u6-pieces"
    key = "CC(C)C(C)=O"
    opts = {"ipr": ["Isopropyl", "CH₃ with no H next door"], "et": ["Ethyl", "Ethyl"], "pr": ["Propyl", "CH₃ with no H next door"]}
    hits = [k for k, names in opts.items() if g.pieces_fit(key, names)]
    p = g.pattern(key)
    band, n = g.co_band(key), g.dou(key)
    g.mcq(node, "u6-pc-worked", "Worked example. C₅H₁₀O, a C=O band, and the ¹H shown. Pick its pieces.",
          [("ipr", "Isopropyl, CH₃ and a C=O", "The 6 H doublet and 1 H septet split each other: an isopropyl. The 3 H singlet is a CH₃ on the C=O."),
           ("et", "Two ethyls and a C=O", f"Two ethyls would give {g.pattern_text(g.piece('Ethyl'))}, twice. There is no triplet or quartet here."),
           ("pr", "Propyl, CH₃ and a C=O", f"A propyl would give {g.pattern_text(g.piece('Propyl'))}. There is no septet in that.")],
          hits[0] if len(hits) == 1 else None, "ipr",
          f"Worked example. Step 1: C₅H₁₀O has {sing(n, 'degree', 'degrees')}, and the band near {band} cm⁻¹ says a ketone uses it. "
          f"Step 2: scale the signals to the formula's 10 H: {g.pattern_text(p)}. "
          "Step 3: the 6 H doublet and the 1 H septet split each other, so they are one isopropyl. "
          "Step 4: the 3 H singlet is a CH₃ on an atom with no H, here the C=O. "
          "Step 5: isopropyl plus C=O plus CH₃ is C₅H₁₀O, so the formula checks. The answer is 3-methylbutan-2-one.",
          g.prov("rule 11 pieces against rules 2 and 3 on the target, the cited C=O band, rule 1 degrees", g.S_STRUCT, g.PIECE),
          g.spectra_visual(key, ("ir", "h1"), "the data",
                           card=["C_5H_{10}O", f"C=O band {band}", "6 H, doublet", "3 H, singlet", "1 H, septet"],
                           steps=[(f"IR: the strong dip near {band} cm⁻¹ is a C=O. C₅H₁₀O has {sing(n, 'degree', 'degrees')}, and the C=O uses it.", "ir"),
                                  (f"¹H: read each step of the integration curve: {g.pattern_text(p)}.", "h1"),
                                  ("Count lines: the 6 H signal has two lines and the 1 H signal seven. They split each other, so they are one isopropyl.", "h1"),
                                  ("The 3 H singlet is a CH₃ on an atom with no H, here the C=O.", "h1"),
                                  ("Isopropyl plus C=O plus CH₃ is C₅H₁₀O, so the formula checks.", None)]),
          brief="First step: scale the integration to the formula, then match each signal pair to a piece.",
          level=0, concepts=g.ST_C, convention=g.PIECE)
    if p != [(6, "Doublet"), (3, "Singlet"), (1, "Septet")]:
        g.fail(f"u6-pc-worked: the data card does not match RDKit's pattern {p}")
    place_first(node, "u6-pc-worked")


def isomers_worked() -> None:
    """u6-isomers: three C3H6O2 isomers told apart by IR first, then the 1H count."""
    node = "u6-isomers"
    opts = {"mac": "COC(C)=O", "efo": "CCOC=O", "acid": "CCC(=O)O"}
    names = {"mac": "methyl acetate", "efo": "ethyl formate", "acid": "propanoic acid"}
    if len({g.formula(s) for s in opts.values()}) != 1:
        g.fail("u6-iso-worked: the three are not one formula")

    def fits(s: str) -> bool:
        return "acid O-H" not in g.ir_bands(s) and not g.has_oh(s) and g.pattern(s) == [(3, "Singlet"), (3, "Singlet")]

    pe, pa = g.pattern(opts["efo"]), g.pattern(opts["acid"])
    g.mcq(node, "u6-iso-worked", "Worked example. A C₃H₆O₂ isomer: no O-H band, two 3 H singlets. Pick it.",
          [("mac", "Methyl acetate", "No O-H, and its two CH₃ groups sit on an O and on the C=O, which carry no H. Two singlets."),
           ("efo", "Ethyl formate", f"No O-H either, but its C-H give {g.pattern_text(pe)}: an ethyl and a lone H."),
           ("acid", "Propanoic acid", "Its acid O-H gives a very broad band, which the data rule out.")],
          fits_key(opts, fits), "mac",
          "Worked example. Step 1, IR first: only propanoic acid has an O-H, so its very broad band would show. No O-H band leaves the two esters. "
          f"Step 2, ¹H on C-H: methyl acetate gives {g.pattern_text(g.pattern(opts['mac']))}, ethyl formate gives {g.pattern_text(pe)}. "
          f"Step 3: two 3 H singlets match methyl acetate only. Propanoic acid's C-H would give {g.pattern_text(pa)} plus the O-H.",
          g.ir_prov("the cited acid O-H band by RDKit substructure match, then rules 2 and 3 on each isomer's C-H"),
          g.spectra_visual(opts["mac"], ("ir", "h1"), "the data",
                           card=["C_3H_6O_2", "no O-H band", "3 H, singlet", "3 H, singlet"],
                           steps=[("IR first: no broad dip from 2500 to 3600, so no O-H. That rules out the acid.", "ir"),
                                  (f"¹H: two singlets, 3 H each. Methyl acetate gives {g.pattern_text(g.pattern(opts['mac']))}; ethyl formate gives {g.pattern_text(pe)}.", "h1"),
                                  ("Two 3 H singlets fit methyl acetate only.", None)]),
          tiles={k: g.tile(s, names[k]) for k, s in opts.items()},
          brief="First step: check IR for an O-H band. It splits the isomers into families before any NMR.",
          level=0, concepts=g.ST_C + g.IR_C, convention=g.IR_SOURCE)
    place_first(node, "u6-iso-worked")


def rxn_worked() -> None:
    """u6-rxn-spectra: 2,2-dimethylpropan-1-ol with PCC, the product read from formula, IR and 1H."""
    node = "u6-rxn-spectra"
    start = "CC(C)(C)CO"
    prod = g.u5_oxidize(start, strong=False)
    if prod is None:
        return
    if prod != g.canon("CC(C)(C)C=O"):
        g.fail(f"u6-rx-worked: Unit 5's rule O gives {prod}")
    acid = "CC(C)(C)C(=O)O"
    opts = {"ald": prod, "acid": acid, "same": g.canon(start)}
    names = {"ald": "2,2-dimethylpropanal", "acid": "2,2-dimethylpropanoic acid", "same": "2,2-dimethylpropan-1-ol"}
    ps, pp = g.pattern(start), g.pattern(prod)
    cho = [a.GetIdx() for a in g.mol(prod).GetAtoms() if g.is_carbonyl_c(a)][0]
    lost = g.ir_bands(start) - g.ir_bands(prod)
    gained = g.ir_bands(prod) - g.ir_bands(start)

    def fits(s: str) -> bool:
        return g.formula(s) == g.formula(prod) and "C=O" in g.ir_bands(s) and not g.has_oh(s) and g.pattern(s) == pp

    if pp != [(9, "Singlet"), (1, "Singlet")]:
        g.fail(f"u6-rx-worked: the data card says 9 H s, 1 H s; RDKit gives {pp}")
    if lost != frozenset({"alcohol O-H"}) or gained != frozenset({"C=O"}):
        g.fail(f"u6-rx-worked: IR change is {lost} lost, {gained} gained")
    g.mcq(node, "u6-rx-worked", "Worked example. PCC oxidises 2,2-dimethylpropan-1-ol to the data shown. Pick the product.",
          [("ald", "2,2-Dimethylpropanal", f"Two H lost, O-H band gone, C=O band in, and ¹H {g.pattern_text(pp)}: the CH₂OH became CHO."),
           ("acid", "2,2-Dimethylpropanoic acid", f"PCC stops at the aldehyde. The acid would also be {g.pretty(acid)}, not {g.pretty(prod)}, and keep an O-H band."),
           ("same", "No change", f"The start shows an O-H band and ¹H {g.pattern_text(ps)}. The product spectrum has neither.")],
          fits_key({k: v for k, v in opts.items()}, fits), "ald",
          f"Worked example. Step 1, compare formulas: {g.pretty(start)} becomes {g.pretty(prod)}, two H lost, so degrees go from {g.dou(start)} to {g.dou(prod)}. "
          "Step 2, the IR change: the alcohol O-H band goes and a C=O band appears, so the OH became a C=O. "
          f"Step 3, the ¹H change: {g.pattern_text(ps)} becomes {g.pattern_text(pp)}. The 2 H singlet is now a 1 H singlet far left, at {g.rng(prod, cho)}, an aldehyde H. "
          "So PCC made 2,2-dimethylpropanal.",
          g.ir_prov("the product from scripts/u5_pools.py rule O (PCC, mild); bands gained and lost by RDKit substructure match; rules 2 and 3 for both 1H patterns; the CHO range from the cited table"),
          g.spectra_visual(prod, ("ir", "h1"), "the product's data",
                           card=[f"{g.fig_formula(prod)}", "O-H band gone", "C=O band in", "9 H s, 1 H s"],
                           steps=[(f"Formulas: {g.pretty(start)} became {g.pretty(prod)}. Two H were lost.", None),
                                  ("IR of the product: no broad O-H dip near 3400, and a strong C=O dip near 1730. The OH became a C=O.", "ir"),
                                  (f"¹H of the product: a 9 H singlet and a 1 H singlet far left, in the aldehyde range {g.rng(prod, cho)}.", "h1"),
                                  ("A CHO next to a tert-butyl: 2,2-dimethylpropanal.", None)]),
          tiles={k: g.tile(s, names[k]) for k, s in opts.items()},
          brief="First step: compare the two formulas and say what was added or lost.",
          level=0, concepts=g.ST_C + g.IR_C, convention=g.IR_SOURCE)
    place_first(node, "u6-rx-worked")


def topicity_worked() -> None:
    """u6-topicity: 1-chlorobutane's CH2Cl (enantiotopic) beside 2-chlorobutane's C3 (diastereotopic)."""
    node = "u6-topicity"
    a, b = "CCCCCl", "CC[C@@H](C)Cl"
    ta = g.topicity(a, 3)
    tb = {g.topicity(b, 1), g.topicity("CC[C@H](C)Cl", 1)}
    derived = "ed" if ta == "enantiotopic" and tb == {"diastereotopic"} else None
    g.mcq(node, "u6-top-worked", "Worked example. Swap each circled H for D in turn. Name each pair.",
          [("ed", "Left enantiotopic, right diastereotopic", "Left: the two swaps give mirror images. Right: the CH₂ sits next to a stereocentre, so the swaps give diastereomers."),
           ("ee", "Both enantiotopic", "On the right a stereocentre already sits next door, so the two D compounds are not mirror images. They are diastereomers."),
           ("hd", "Left homotopic, right diastereotopic", "Homotopic would need both swaps to give one compound. On the left each swap makes a new stereocentre, one the mirror of the other.")],
          derived, "ed",
          "Worked example. Step 1: swap one H of the pair for D, then the other, and compare. "
          "Step 2, 1-chlorobutane's CH₂Cl: each swap makes a new stereocentre, and the two D compounds are mirror images. The H are enantiotopic, one signal. "
          "Step 3, 2-chlorobutane's CH₂: the carbon next door is already a stereocentre, so the two D compounds are stereoisomers that are not mirror images. The H are diastereotopic and can give two signals.",
          g.prov("rule 9, D replacement on an RDKit 3-D embedding, on 1-chlorobutane and on both enantiomers of 2-chlorobutane", g.S_TOP, g.TOPIC),
          {**g.pair(g.named(a, "1-chlorobutane", "1-chlorobutane, CH₂Cl circled", marks=[3]),
                    g.named("CCC(C)Cl", "2-chlorobutane", "2-chlorobutane, CH₂ circled", marks=[1])),
           "steps": g.steps_out([
               ("Swap one H of the pair for D, then the other, and compare the two molecules.", None),
               ("1-Chlorobutane's CH₂Cl: each swap makes a new stereocentre, and the two D compounds are mirror images. Enantiotopic: one signal.", None),
               ("2-Chlorobutane's CH₂: the carbon next door is already a stereocentre, so the two D compounds are diastereomers. Diastereotopic: can give two signals.", None)])},
          brief="First step: swap one H for D, then the other, and compare the two molecules.",
          level=0, concepts=g.NMR_C, convention=g.TOPIC)
    place_first(node, "u6-top-worked")


# ---------------------------------------------------------------------------
# 2. The ppm-range board (order only, owner question 21)
# ---------------------------------------------------------------------------

BOARD = [
    # (pair id, left card, probe SMILES, SMARTS for the H-bearing carbon)
    ("cho", "H on a C=O carbon, CHO", "CCCC=O", "[CX3H1]=O"),
    ("ar", "H on a benzene ring", "Cc1ccccc1", "[cH1]"),
    ("och2", "CH₂ on an ester O", "CCOC(C)=O", "[CH2]OC=O"),
    ("coch3", "CH₃ beside a C=O", "CCOC(C)=O", "[CH3]C=O"),
    ("alk", "CH₃ with only C next door", "CCCC", "[CH3]"),
]
PLACES = ["Furthest left", "Second from left", "Middle", "Second from right", "Furthest right"]


def shift_board() -> None:
    node = "u6-shift"
    from rdkit import Chem
    rows = []
    for pid, left, smi, sma in BOARD:
        c = g.mol(smi).GetSubstructMatches(Chem.MolFromSmarts(sma))[0][0]
        env, lo, hi = g.h_env(smi, c)
        rows.append((pid, left, smi, c, lo, hi))
    ranked = sorted(rows, key=lambda r: -r[4])
    for x, y in zip(ranked, ranked[1:]):
        if x[4] <= y[5]:
            g.fail(f"u6-shift-board: cited ranges overlap, {x[0]} {x[4]}-{x[5]} and {y[0]} {y[4]}-{y[5]}")
        if g.predicted(x[2], x[3]) - g.predicted(y[2], y[3]) < 1.0:
            g.fail(f"u6-shift-board: the predictor does not keep {x[0]} left of {y[0]} by 1.0 ppm")
    place = {r[0]: PLACES[i] for i, r in enumerate(ranked)}
    why = {
        "cho": "The C=O's O and its pi electrons deshield this H the most",
        "ar": "The ring's circulating pi electrons deshield ring H",
        "och2": "An O on the carbon itself pulls density away",
        "coch3": "The C=O is one bond further away, so the pull is weaker",
        "alk": "Only carbon around it, so it stays shielded",
    }
    pairs = [(pid, left, f"{why[pid]}: {g.fmt(lo)} to {g.fmt(hi)} ppm on the chart.", place[pid])
             for pid, left, _, _, lo, hi in rows]
    # Authored places, written in the plan's left-to-right order, must equal the derived ones.
    authored = dict(zip([b[0] for b in BOARD], PLACES))
    if authored != place:
        g.fail(f"u6-shift-board: authored places {authored} disagree with the cited ranges {place}")
    g.match(node, "u6-shift-board", "Place each kind of H on the spectrum, left to right.",
            "Left is downfield. Ask what pulls electron density off each H.",
            [(pid, left, authored[pid], w, d) for pid, left, w, d in pairs],
            "Order by what sits on or beside each H's carbon. A C=O carbon's own H is furthest left, then ring H, then H on a carbon bonded to O, then H beside a C=O, and plain alkane H furthest right.",
            g.prov("rule 8: each kind's range from the cited table by RDKit environment on a probe molecule; ranges must not overlap and the predictor must keep the order by 1.0 ppm; only the order is graded (owner question 21)", g.S_SHIFT, g.PAVIA),
            g.NMR_C)
    # Round 2 (critic, 5 Dec): queued before the drawing, a student who answered well never met the board,
    # because the lesson clears after three counted answers and the drawing. It now plays right after the
    # worked example, as the lesson's first counted item.
    pool = g.POOLS[node]
    board = pool.pop()
    if g.entry_id(pool[0]) != "u6-shift-worked":
        g.fail("u6-shift-board: the worked example no longer opens u6-shift")
    pool.insert(1, board)


# ---------------------------------------------------------------------------
# 3. The topicity drawing
# ---------------------------------------------------------------------------

C4H9CL = {"CCCCCl": "1-chlorobutane", "CCC(C)Cl": "2-chlorobutane", "CC(C)CCl": "1-chloro-2-methylpropane", "CC(C)(C)Cl": "2-chloro-2-methylpropane"}


def has_dia_ch2(smi: str) -> bool:
    """Rule 9 over every CH2 of the constitution, on each stereoisomer (both enantiomers where there is a stereocentre)."""
    from rdkit import Chem
    from rdkit.Chem.EnumerateStereoisomers import EnumerateStereoisomers
    forms = [Chem.MolToSmiles(x) for x in EnumerateStereoisomers(g.mol(smi))]
    ch2 = [a.GetIdx() for a in g.mol(smi).GetAtoms() if a.GetSymbol() == "C" and a.GetTotalNumHs() == 2]
    return any(g.topicity(f, c) == "diastereotopic" for f in forms for c in ch2)


def topicity_draw() -> None:
    node = "u6-topicity"
    key = "CCC(C)Cl"
    g.draw(node, "u6-top-draw", "This C₄H₉Cl has a CH₂ whose two H are diastereotopic. Draw it.",
           None,
           g.data_visual(["C_4H_9Cl", "a CH₂ with", "diastereotopic H"], "the data"),
           key, "2-chlorobutane",
           "A CH₂ next to a stereocentre holds diastereotopic H. In 2-chlorobutane the CH bearing Cl is that stereocentre, and the CH₂ sits beside it.",
           "Diastereotopic H need a stereocentre next door. Find the C₄H₉Cl that has one.",
           "Of the four C₄H₉Cl isomers only 2-chlorobutane has a stereocentre, so only its CH₂ gives two diastereomers when each H is swapped for D.",
           g.prov("rule 10 over all four C4H9Cl isomers, rule 9 D replacement on every CH2 of every stereoisomer; graded on the standard InChI, stereo off", g.S_TOP, g.TOPIC),
           g.NMR_C, list(C4H9CL), has_dia_ch2,
           misses=[("CCCCCl", "1-chlorobutane", "No stereocentre here, so each CH₂'s two swaps give mirror images: enantiotopic, not diastereotopic."),
                   ("CC(C)CCl", "1-chloro-2-methylpropane", "Its CH₂Cl sits next to a CH carrying two CH₃ groups, which is no stereocentre. The H are enantiotopic.")],
           level=3)


# ---------------------------------------------------------------------------
# 4. Round 2 (critic, 5 Dec): mass spectrum fragmentation, Chad 14.6a-c
# ---------------------------------------------------------------------------
# Every m/z below is cut by RDKit: a bond is broken on the molecule graph and the
# piece that keeps the charge is weighed on the commonest isotopes. Alpha cleavage
# breaks a bond to the C=O carbon (the acylium ion keeps the charge) or a C-C bond
# beside a C-O (the oxonium ion keeps it); McLafferty moves a gamma H to the C=O O
# and breaks the alpha-beta bond, and the enol piece keeps the charge. These rules
# are the textbook's (Chad 14.6, OpenStax 12.3); peak heights are not derivable,
# so the plot draws every peak the same height and says so.

MS_RULES = ("alpha cleavage breaks a bond to the C=O carbon (acylium ion) or a C-C bond next to the C-O carbon (oxonium ion); "
            "McLafferty moves a gamma H to the carbonyl O and breaks the alpha-beta bond, the enol radical cation keeping the charge "
            "(Chad's Prep 14.6 as the Unit 6 plan cites it; OpenStax Organic Chemistry 12.3)")
MS_CAPTION = "Peak positions from the structure. Heights not to scale."


def nominal(m, atoms: set[int], extra_h: int = 0) -> int:
    from rdkit import Chem
    pt = Chem.GetPeriodicTable()
    total = extra_h
    for i in atoms:
        a = m.GetAtomWithIdx(i)
        total += round(pt.GetMostCommonIsotopeMass(a.GetSymbol())) + a.GetTotalNumHs()
    return total


def side(m, keep: int, cut: tuple[int, int]) -> set[int]:
    """The atoms still joined to `keep` once the bond `cut` is broken."""
    seen, todo = {keep}, [keep]
    while todo:
        a = todo.pop()
        for n in m.GetAtomWithIdx(a).GetNeighbors():
            j = n.GetIdx()
            if {a, j} == set(cut) or j in seen:
                continue
            seen.add(j)
            todo.append(j)
    return seen


def carbonyl(m) -> tuple[int, int]:
    from rdkit import Chem
    hits = m.GetSubstructMatches(Chem.MolFromSmarts("[#6][CX3](=[OX1])[#6]"))
    if len({h[1] for h in hits}) != 1:
        g.fail(f"{Chem.MolToSmiles(m)}: not one ketone C=O")
    return hits[0][1], hits[0][2]


def alpha_ions(smi: str) -> dict[int, int]:
    """Acylium m/z -> m/z of the radical lost, one per C(=O)-C bond."""
    m = g.mol(smi)
    c, _ = carbonyl(m)
    out = {}
    for n in m.GetAtomWithIdx(c).GetNeighbors():
        if n.GetSymbol() != "C":
            continue
        ion = side(m, c, (c, n.GetIdx()))
        out[nominal(m, ion)] = nominal(m, set(range(m.GetNumAtoms())) - ion)
    return out


def mclafferty(smi: str) -> set[int]:
    """The enol radical cation m/z for every C=O, alpha, beta, gamma-H chain."""
    m = g.mol(smi)
    c, o = carbonyl(m)
    out = set()
    for a in m.GetAtomWithIdx(c).GetNeighbors():
        if a.GetIdx() == o or a.GetSymbol() != "C":
            continue
        for b in a.GetNeighbors():
            if b.GetIdx() == c or b.GetSymbol() != "C":
                continue
            for gm in b.GetNeighbors():
                if gm.GetIdx() == a.GetIdx() or gm.GetSymbol() != "C" or gm.GetTotalNumHs() == 0:
                    continue
                out.add(nominal(m, side(m, c, (a.GetIdx(), b.GetIdx())), extra_h=1))
    return out


def ketone_peaks(smi: str) -> list[int]:
    return sorted({g.m_plus(smi), *alpha_ions(smi), *mclafferty(smi)})


def ms_visual(smi: str, name: str, peaks: list[int], caption: str = "the mass spectrum", show_structure: bool = True) -> dict:
    top = max(peaks)
    panel = {"kind": "ms", "min": 10 * (min(peaks) // 10) - 10 if min(peaks) > 20 else 10, "max": 10 * (top // 10) + 20,
             "peaks": [{"at": x, "h": 0.4 if x == g.m_plus(smi) else 0.8, "label": str(x)} for x in peaks]}
    base = g.structure(smi, name) if show_structure else g.cue_visual("m/z", caption)
    return {**base, "spectra": {"panels": [panel], "caption": MS_CAPTION}}


def ms_items() -> None:
    node = "u6-ms"
    pv = lambda what: g.prov(what, g.S_MS, MS_RULES)  # noqa: E731
    hx = "CCCCC(C)=O"
    a = alpha_ions(hx)
    mcl = mclafferty(hx)
    mp = g.m_plus(hx)
    acyl_small = min(a)  # CH3CO+, the butyl radical lost
    acyl_big = max(a)
    if len(a) != 2 or len(mcl) != 1:
        g.fail(f"u6-ms-alpha: hexan-2-one gives {a}, McLafferty {mcl}")
    mc = next(iter(mcl))
    g.mcq(node, "u6-ms-alpha", "Hexan-2-one breaks between the C=O carbon and the butyl. Pick the cation's m/z.",
          [("small", f"m/z {acyl_small}", f"The charge stays on the C=O piece, CH₃C≡O⁺, and the butyl leaves as a radical of mass {a[acyl_small]}."),
           ("big", f"m/z {acyl_big}", f"That acylium forms when the other bond breaks and a CH₃ radical leaves, mass {a[acyl_big]}."),
           ("rad", f"m/z {a[acyl_small]}", "That is the mass of the butyl piece. It leaves as a neutral radical, which the spectrometer never sees."),
           ("mc", f"m/z {mc}", "That peak needs an H moved onto the O first. It is the McLafferty peak, not a plain break.")],
          g.key_val({"small": acyl_small, "big": acyl_big, "rad": a[acyl_small], "mc": mc}, acyl_small), "small",
          f"Alpha cleavage breaks a bond to the C=O carbon. The C=O piece keeps the charge as an acylium ion, R-C≡O⁺, which resonance holds steady. "
          f"Losing the butyl leaves CH₃CO⁺ at m/z {acyl_small}; losing the CH₃ instead leaves m/z {acyl_big}. The molecular ion is m/z {mp}.",
          pv(f"both C(=O)-C bonds cut on the RDKit graph, the C=O piece weighed on the commonest isotopes ({a})"),
          ms_visual(hx, "hexan-2-one", ketone_peaks(hx)),
          brief="The C=O piece keeps the charge. Add up its atoms.", level=1, concepts=g.MS_C, convention=MS_RULES)

    g.mcq(node, "u6-ms-mclafferty", "Pick the McLafferty peak in hexan-2-one's mass spectrum.",
          [("mc", f"m/z {mc}", "A gamma H moves to the O and the alpha-beta bond breaks. The enol piece keeps the charge, and propene leaves."),
           ("small", f"m/z {acyl_small}", "That is CH₃CO⁺ from alpha cleavage. No H moves in that break."),
           ("big", f"m/z {acyl_big}", "That is the acylium left when a CH₃ radical breaks off. No H moves."),
           ("m", f"m/z {mp}", "That is the molecular ion, the whole molecule with one electron gone.")],
          g.key_val({"mc": mc, "small": acyl_small, "big": acyl_big, "m": mp}, mc), "mc",
          f"Step 1: find the gamma carbon, three carbons from the C=O carbon along the chain. It carries H. "
          f"Step 2: that H moves to the C=O O through a six-membered ring, and the bond between the alpha and beta carbons breaks. "
          f"Step 3: the piece holding the C=O, now an enol, keeps the charge: m/z {mc}. The beta and gamma carbons leave as a neutral alkene. "
          f"An even-mass fragment from a molecule with no N is the McLafferty sign.",
          pv(f"every C=O, alpha, beta, gamma-H chain found on the RDKit graph, the alpha-beta bond cut, the C=O side weighed plus the moved H ({sorted(mcl)})"),
          ms_visual(hx, "hexan-2-one", ketone_peaks(hx)),
          brief="Look for the carbon three away from the C=O carbon. Its H moves to the O.", level=2, concepts=g.MS_C, convention=MS_RULES)

    opts = {"p2": "CCCC(C)=O", "p3": "CCC(=O)CC", "mb": "CC(C)C(C)=O"}
    names = {"p2": "pentan-2-one", "p3": "pentan-3-one", "mb": "3-methylbutan-2-one"}
    shown = ketone_peaks(opts["p2"])
    fits = [k for k, sm in opts.items() if ketone_peaks(sm) == shown]
    if any(g.formula(sm) != g.formula(opts["p2"]) for sm in opts.values()):
        g.fail("u6-ms-isomer: the three are not one formula")
    pk = {k: ", ".join(str(x) for x in ketone_peaks(sm) if x != g.m_plus(sm)) for k, sm in opts.items()}
    g.mcq(node, "u6-ms-isomer", "This C₅H₁₀O ketone gives the fragments shown. Pick it.",
          [("p2", "Pentan-2-one", f"Alpha cleavage on each side gives two acylium ions, and its gamma H gives a McLafferty peak: {pk['p2']}."),
           ("p3", "Pentan-3-one", f"Both sides are ethyl, so both breaks give the same acylium. It shows only {pk['p3']}."),
           ("mb", "3-Methylbutan-2-one", f"The same two acylium ions, {pk['mb']}, but no gamma H, so no McLafferty peak.")],
          fits[0] if len(fits) == 1 else None, "p2",
          f"Read the peaks against each isomer. Pentan-3-one breaks the same way on both sides, so it gives one acylium. "
          f"Pentan-2-one and 3-methylbutan-2-one both give two, but only pentan-2-one has an H three carbons from the C=O, "
          f"so only it shows the even McLafferty peak at m/z {next(iter(mclafferty(opts['p2'])))}.",
          pv(f"alpha cleavage and McLafferty run on all three isomers by RDKit; only one matches the plotted set {shown}"),
          ms_visual(opts["p2"], names["p2"], shown, show_structure=False),
          tiles={k: g.tile(sm, names[k]) for k, sm in opts.items()},
          level=2, concepts=g.MS_C, convention=MS_RULES)


# ---------------------------------------------------------------------------
# 5. Round 2 (critic, 5 Dec): complex splitting, Chad 15.7
# ---------------------------------------------------------------------------
# A splitting tree, built line by line: each coupling splits every line into n + 1
# with Pascal heights, J apart. The J values are the textbook's typical ones
# (trans 12 to 18 Hz, cis 6 to 12 Hz on an alkene; vicinal sp3 about 7 Hz), not
# measurements, and the entries say so.

TREE_RULE = ("first-order splitting tree: each set of n equivalent neighbours splits every line into n + 1 with Pascal heights, "
             "J apart; different J give a doublet of doublets and so on, named with the larger J first; J values are typical "
             "ones (trans 12 to 18 Hz, cis 6 to 12 Hz), not measurements (Chad's Prep 15.7 as the Unit 6 plan cites it; OpenStax 13.11)")


def tree_lines(couplings: list[tuple[int, float]]) -> list[tuple[float, float]]:
    import math
    lines = [(0.0, 1.0)]
    for n, j in couplings:
        new: dict[float, float] = {}
        for x, w in lines:
            for k in range(n + 1):
                key = round(x + (k - n / 2) * j, 3)
                new[key] = new.get(key, 0.0) + w * math.comb(n, k)
        lines = sorted(new.items())
    return lines


def tree_name(couplings: list[tuple[int, float]]) -> str:
    """'Doublet of triplets': the larger J first; equal J merge into one n + 1 multiplet."""
    merged: dict[float, int] = {}
    for n, j in couplings:
        merged[j] = merged.get(j, 0) + n
    parts = [g.SPLIT[n + 1] for j, n in sorted(merged.items(), key=lambda t: -t[0])]
    return " of ".join([parts[0]] + [p.lower() + "s" for p in parts[1:]])


def tree_visual(couplings: list[tuple[int, float]], caption: str) -> dict:
    """The tree as a figure: the unsplit line on top, one row per coupling, the final lines with their heights."""
    import math
    rows = [[(0.0, 1.0)]]
    for i in range(len(couplings)):
        rows.append(tree_lines(couplings[: i + 1]))
    span = max(abs(x) for x, _ in rows[-1]) or 1.0
    scale = 46 / span
    ys = [10 + 22 * i for i in range(len(rows))]
    bonds = []
    for i in range(1, len(rows)):
        n, j = couplings[i - 1]
        for x, _ in rows[i - 1]:
            for k in range(n + 1):
                cx = x + (k - n / 2) * j
                bonds.append({"x1": round(60 + x * scale, 1), "y1": float(ys[i - 1]), "x2": round(60 + cx * scale, 1), "y2": float(ys[i])})
    base = ys[-1] + 26
    if base > 82:
        g.fail(f"tree {couplings}: too tall for the figure")
    top = max(w for _, w in rows[-1])
    for x, w in rows[-1]:
        bonds.append({"x1": round(60 + x * scale, 1), "y1": float(base), "x2": round(60 + x * scale, 1), "y2": round(base - 22 * w / top, 1)})
    fig = {"bonds": bonds}
    g.check_bounds(fig, caption)
    return {"kind": "structure", "figure": fig, "name": caption}


def split_items() -> None:
    node = g.SPLIT_NODE
    dd = [(1, 16.0), (1, 10.0)]
    lines = tree_lines(dd)
    heights = {round(w, 6) for _, w in lines}
    g.mcq(node, "u6-split-dd", "An alkene H has a trans neighbour (J 16 Hz) and a cis one (J 10 Hz). Name its signal.",
          [("dd", "Doublet of doublets", "The trans H splits the line in two, 16 Hz apart. The cis H splits each of those in two, 10 Hz apart. Four equal lines."),
           ("t", "Triplet", "A triplet needs two neighbours with the same J. These two differ, so the middle lines do not stack."),
           ("q", "Quartet", f"A quartet is 1 : 3 : 3 : 1 from three equal neighbours. These four lines are equal, since each split is 1 : 1.")],
          "dd" if len(lines) == 4 and len(heights) == 1 and tree_name(dd) == "Doublet of doublets" else None, "dd",
          "Step 1: split by the larger J first. The trans H gives a doublet, 16 Hz apart. "
          "Step 2: the cis H splits each line again, 10 Hz apart. Step 3: the J differ, so no lines land on each other: four lines of equal height, a doublet of doublets.",
          g.prov(f"tree built line by line ({len(lines)} lines, heights {sorted(heights)})", g.S_NMR, TREE_RULE),
          tree_visual(dd, "the splitting tree"),
          brief="Split by one neighbour, then split each line again by the other.", level=1, concepts=g.NMR_C, convention=TREE_RULE)

    dt = [(1, 10.0), (2, 4.0)]
    lines = tree_lines(dt)
    td = [(2, 10.0), (1, 4.0)]
    g.mcq(node, "u6-split-dt", "An H couples to one H with J 10 Hz and to two equal H with J 4 Hz. Name the signal.",
          [("dt", "Doublet of triplets", f"The 10 Hz neighbour makes a doublet, and the two 4 Hz neighbours split each line into a triplet: {len(lines)} lines."),
           ("td", "Triplet of doublets", f"That is two neighbours at the larger J and one at the smaller. Here the single H has the larger J, giving {len(tree_lines(td))} lines in a different order."),
           ("q", "Quartet", "A quartet comes from three neighbours with one shared J. Here one J is 10 Hz and two are 4 Hz, so the lines do not stack that way.")],
          "dt" if (tree_name(dt) == "Doublet of triplets" and tree_name(td) == "Triplet of doublets" and len(lines) == 6
                and tree_name([(sum(n for n, _ in dt), 4.0)]) == "Quartet") else None, "dt",
          f"Name a complex signal by its larger J first. The single 10 Hz neighbour splits the line into a doublet. "
          f"The two equal 4 Hz neighbours split each half into a 1 : 2 : 1 triplet. That gives {len(lines)} lines: a doublet of triplets. "
          "A plain n + 1 count over all three neighbours would say quartet, which only holds when every J is the same.",
          g.prov(f"tree built line by line ({len(lines)} lines), named with the larger J first", g.S_NMR, TREE_RULE),
          tree_visual(dt, "the splitting tree"),
          level=2, concepts=g.NMR_C, convention=TREE_RULE)


def build_all(module: types.ModuleType) -> None:
    _bind(module)
    for fn in (solve_worked, solve_unaided, shift_worked, pieces_worked, isomers_worked, rxn_worked, topicity_worked, shift_board, topicity_draw,
               ms_items, split_items):
        fn()
