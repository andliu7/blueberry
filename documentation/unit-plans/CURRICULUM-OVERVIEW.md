# Curriculum overview, Units 2 to 10 and 13 (13 Nov 2026)

For Andrew, to sign off one unit at a time. Lesson detail is in `UNIT-2-PLAN.md` to
`UNIT-10-PLAN.md` beside this file, and a short lesson list for carbohydrates in
`UNIT-13-PLAN.md`.

Spine lessons are the main line. Side quests hang off it, and no spine lesson needs one. "Built" means a learner can play it today. Every built item in
Units 2 to 10 is still marked draft. Built counts were taken on 13 Nov from
`src/game/demo/pathwayMap.ts` and each unit's `pools.ts`.

## How to sign off

Your 25 questions are one numbered list at the foot, most consequential first. Each unit names
the ones that change it. A yes to a unit approves its stages, lessons and order as written here.

The plans also hold about 400 smaller ASK items (where an item goes, which file a primer lives
in, whether a wording needs a source). Until you answer one, this default applies:

1. If the plan writes a proposal beside the question, the builder builds the proposal and lists
   it in the build report, so you can reverse it.
2. If there is no proposal, that part is not built.
3. If the question is a chemical claim RDKit cannot derive, no student sees the claim until a
   source is cited.

Question 2 (naming in Units 7 and 8) has no default. Nothing in it is built until you pick.

## Unit order: what can unlock early

Your CHEM 241 teaches IR and NMR first and alcohols before any pi chemistry; the game has them
as Units 6 and 5. The 9 Nov page said either could unlock from the start with nothing
breaking. That was wrong:

- **Unit 5** needs `u2:keq-pka` (Unit 2, Stage A) in u5-williamson and u5-protecting, and two
  Unit 0 primers the Unit 3 plan proposes and nobody has written (`u0:oxidation-level`,
  `u0:rearrangement`). Unit 6's Stage C and all of Unit 7 lean on Unit 5. The Unit 5 plan keeps
  the order and asks nothing about moving it.
- **Unit 6, Stage C** plays a Friedel-Crafts acylation (Unit 3), two Unit 5 oxidations and a
  Jones item in u6-rxn-spectra, and its quiz carries a Unit 5 PCC and Jones item.
- **Unit 6, Stage B** needs `u2:induction` in u6-shift.
- **Unit 6, Stage A** (u6-dou, u6-ir, u6-cnmr) needs only Unit 0 primers and one Unit 1 quiz
  item.

So the real choice is the one the Unit 6 plan asks (question 9):

- **Keep the numbering.** Nothing moves.
- **Unlock Unit 6 Stage A at the start of Orgo II.** Three things move first. The primers
  `u0:functional-groups` and `u0:symmetry` (new in the Unit 6 plan) and `u0:hybridization`
  (new in the Unit 2 plan) are written into Unit 0. Quiz A's conjugation item
  (`u6-qa-space-u1-conj`) moves to quiz B, since it needs Unit 1. The UV side quest stays behind
  Unit 1. Stage B stays behind Unit 2 and Stage C behind Unit 5.

Unlocking all of Unit 5 or Unit 6 early would also need Unit 2's Stage A moved ahead. No plan
proposes that.

---

## Unit 2: Aromaticity and benzene

**Teaches, in order.** Stage A rebuilds three Orgo I tools: induction, pKa and which side of an
equilibrium wins, energy diagrams. Stage B is the ring: resonance round a ring, the aromaticity
tests, charged rings, annulenes, heterocycles and which lone pair counts. Stage C is what a group
on the ring does (phenol acidity, donors and withdrawers), and only then what the positions are
called.

**Lessons.** 13: 12 spine, one side quest (the NMR ring current).

**Built (30 Nov).** 13 lessons: 12 in the main path (u2-phenol is new) and the NMR ring current
as an optional lesson. 214 questions, three sections, three section quizzes (6, 6 and 7
questions) and a 12-question unit exam. Most lessons gained a worked example and two say-why
mix-ups; the naming lesson is cut to the plan's 14 plus a worked example, two mix-ups and a
drawing. All draft.

**Planned, not built (30 Nov).** The [14]annulene worked example (waits on your planarity
ruling). Nine new why items, u2-res-draw-benzyl and u2-np-draw. Held until a source is cited:
u2-phen-ome-meta, u2-phen-why-meta, u2-ewg-rank, u2-qb-space-keq, u2-qc-space-pyrrole and
u2-qb-space-ind (no cited pyridinium pKa). u2-qa-calc (typed Keq, no proposal). New primers,
the match boards at level 2, and the plan's 20-question unit exam.

**Questions that change it.** 3, 5 (u2-phenol), 15, 20.

## Unit 3: Electrophilic aromatic substitution

**Teaches, in order.** Stage A: the arenium mechanism, where a second group goes, fast and slow
rings, two groups at once. Stage B: halogenation, nitration, sulfonation, Friedel-Crafts
alkylation, then acylation. Stage C: changing a group once it is on (nitro to amine, C=O to CH2,
benzylic oxidation). Stage D: order of operations, blocking groups, using a flip on purpose,
then a full route.

**Lessons.** 20: 16 spine, 4 side quests (pyrrole and pyridine, Gattermann-Koch, benzylic
bromination, Birch).

**Built (30 Nov).** 20 lessons: 16 in the main path (new: u3-activation, u3-two-groups,
u3-seq-flip, u3-synthesis) and 4 optional (new: pyrrole and pyridine, Gattermann-Koch). 165
questions, four section quizzes (8, 8, 8 and 9 questions). The unit exam still plays its mixed
set. Gattermann-Hopf, Vilsmeier, Kolbe and Reimer are off the map (Kolbe and Reimer stay in
Unit 11). All draft.

**Planned, not built (30 Nov).** The three synthesis gaps moved into u3-synthesis (they sit in
the lesson engine). u3-het-draw and the pyrrole and pyridine mix-ups. The arenium resonance
trainer and quiz B's mechanism item (no proposal). The "why HCOCl is not used directly" item.
The 20-question unit exam.

**Questions that change it.** 5, 6, 8, 17, 19. Benzylic oxidation fell off your instructor's
topic list. It stays on the spine, as built, because Stage D's flips use it.

## Unit 4: Nucleophilic aromatic substitution and benzyne

**Teaches, in order.** Stage A: SNAr in two steps, where the charge goes, where the withdrawing
group must sit, why F leaves fastest. Stage B: benzyne, the mixtures it gives, and choosing
between SNAr, benzyne and no reaction. Stage C: predict in three directions, plan a route, push
the full mechanism.

**Lessons.** 12: 10 spine, 2 side quests (the isotope label, the Dow process).

**Built (30 Nov).** 12 lessons: 10 in the main path (new: u4-activation, u4-bz-regio,
u4-route, u4-predict, u4-synthesis, u4-mechanism; benzyne moved onto the main path) and 2
optional (the isotope label, the Dow process). 106 questions, three section quizzes (8, 8 and 9
questions) and a 17-question unit exam that still draws on SNAr, Meisenheimer and the
leaving-group order only. All draft.

**Planned, not built (30 Nov).** The two synthesis gaps (nitroanisole, anisidine), which sit in
the lesson engine. The plan's 20-question unit exam. Drawings for u4-snar, u4-lg-order and the
tert-butyl benzyne, and u4-bz-orbital. Held until a source is cited: the two CF3 items and
u4-act-dinitro-meta (nitro displacement).

**Questions that change it.** 5, 6, 7 (benzyne), 11, 24. The CF3 item stays hidden until a
source is cited (default 3).

## Unit 5: Alcohols, diols, ethers and epoxides

**Teaches, in order.** Stage A: making OH leave (HX, PBr3, SOCl2, tosylates, dehydration).
Stage B: the O-H as a handle (oxidation ladder, Williamson, protecting groups). Stage C: making
and breaking ethers, then making the epoxide. Stage D: opening epoxides under base, then acid,
then syn and anti diols, then a full route with no Grignard step.

**Lessons.** 20: 14 spine, 6 side quests.

**Built (30 Nov).** 19 lessons: 14 in the main path (new: u5-synthesis; alkoxymercuration and
ether cleavage moved onto it, base opening now before acid opening) and 5 optional. 195
questions, four section quizzes (7, 7, 7 and 8 questions). Most lessons gained a worked
example and a why item. The stereo drawings are "pick the drawn structure" while question 11 is
open. The unit exam still plays its mixed set. Sharpless is still an empty stub. All draft.

**Planned, not built (30 Nov).** Sharpless (build or drop, question 17). The pinacol worked
example. The non-stereo drawings and the plan's other new items (u5-ts-diol, u5-dh-set,
u5-ox-chemo, the u5-cl and u5-eb extras, u5-ea-spectator). Say-why mix-ups outside
u5-synthesis. The 20-question unit exam. Held until a source is cited: u5-th-why-acid (thiol
pKa).

**Questions that change it.** 6, 7 (ether cleavage and alkoxymercuration), 8 (base opening
first), 11 (most hard items here are wedge drawings), 13.

## Unit 6: Spectroscopy and structure determination

**Teaches, in order.** Stage A: degrees of unsaturation, IR, 13C NMR. Stage B: 1H NMR as three
lessons (how many signals and H, splitting, chemical shift). Stage C: integration to pieces, one
formula with several spectra, the full structure problem, then reading a reaction's product from
its spectrum.

**Lessons.** 14: 10 spine, 4 side quests (mass spec, UV-Vis, topicity, 2D NMR).

**Built (30 Nov).** 14 lessons: 10 in the main path (new: u6-split, u6-shift, u6-pieces,
u6-isomers, u6-solve, u6-rxn-spectra; the five old checkpoints are now lessons) and 4 optional
(mass spec, UV-Vis, topicity, 2D NMR; mass spec moved off the main path). 128 questions, three
section quizzes (7, 8 and 8 questions) and a 20-question unit exam. All draft.

**Planned, not built (30 Nov).** Worked examples, primers and videos for the new lessons.
u6-shift-board (it would grade ppm values; question 21 says only the order is graded). The
topicity drawing. New cause ids and the symmetry primer.

**Questions that change it.** 1, 3, 9, 20, 21, 22, 23.

## Unit 7: Aldehydes and ketones

**Teaches, in order.** Stage A: the addition step, Grignard and acetylide, hydrides, then Re and
Si faces. Stage B: hydrates, acetals, the acetal as a protecting group. Stage C: imines,
enamines, C=O to CH2. Stage D: Wittig, 1,2 against 1,4, then a full route.

**Lessons.** 21: 13 spine, 8 side quests. 22 with the naming lesson.

**Built (30 Nov).** 22 lessons: 14 in the main path (new: u7-naming, u7-faces, u7-synthesis)
and 8 optional. 170 questions, four section quizzes (8, 7, 7 and 8 questions). u7-bisulfite is
now a mention only, with no lesson. The unit exam still plays its mixed set. All draft.

**Planned, not built (30 Nov).** u7-fa-draw (a wedge drawing; question 11). A typed synthesis
answer (question 12). Worked examples and primers for the three new lessons. The 20-question
unit exam. u7-qc-ph is held, because no lesson teaches the pH 4 to 5 optimum yet.

**Questions that change it.** 2, 5 (u7-faces), 6, 8, 13 (the enamine label).

## Unit 8: Carboxylic acids and derivatives

**Teaches, in order.** Stage A: why the acid is an acid, the tetrahedral intermediate, the
reactivity ladder. Stage B: up to the acyl chloride and every way down. Stage C: esters by
equilibrium (Fischer, hydrolysis, transesterification). Stage D: amides, nitriles,
decarboxylation. Stage E: LiAlH4, DIBAL, Grignards on esters, cuprates, then routes.

**Lessons.** 26: 18 spine, 8 side quests. 27 with the naming lesson.

**Built (30 Nov).** 27 lessons: 19 in the main path (new: u8-acidity, u8-naming,
u8-synthesis) and 8 optional. 206 questions, five section quizzes (6, 7, 6, 6 and 8
questions). The unit exam still plays its mixed set. The Kolbe and Hunsdiecker lessons stay as
built unless you drop them. All draft.

**Planned, not built (30 Nov).** A typed synthesis with two accepted routes (question 11).
A level 1 item for u8-synthesis (no proposal). Worked examples and primers. The 20-question
unit exam and u8-ex-space-u6-ir. The spaced item u6-nmr-prod-fischer (no such question exists).

**Questions that change it.** 2, 5 (u8-acidity), 6, 8, 16.

## Unit 9: Enols and enolates

**Teaches, in order.** Stage A: keto and enol, alpha acidity and base choice, the two ends of an
enolate, kinetic against thermodynamic. Stage B: alpha halogenation, alkylation, the Stork
enamine, malonic and acetoacetic syntheses. Stage C: the aldol, condensation, crossed, directed,
intramolecular. Stage D: Claisen, Dieckmann, crossed Claisen, and "will it go?". Stage E:
Michael, cuprates, Robinson, then the C-C disconnection.

**Lessons.** 27: 23 spine, 4 side quests.

**Built (30 Nov).** 27 lessons: 23 in the main path (new: u9-feasible; Stork and the directed
aldol moved onto it; alkylation, malonic and acetoacetic moved up beside halogenation) and 4
optional. 240 questions, five sections, five section quizzes (7, 8, 8, 8 and 8 questions). The
unit exam still plays its mixed set. All draft.

**Planned, not built (30 Nov).** u9-fe-draw (draw a charged enolate; question 11). The
20-question unit exam. u9-di-draw.

**Questions that change it.** 5 (u9-feasible), 7 (Stork, directed aldol), 8, 13, 20 (your exam
asks for Keq as a number).

## Unit 10: Amines

**Teaches, in order.** Stage A: the N lone pair as a base, as a nucleophile that keeps reacting,
and Hofmann elimination. Stage B: clean routes to an amine sorted by carbon count (reductive
amination, amide and nitrile reduction, Gabriel, azide, Hofmann rearrangement). Stage C: aniline
from nitro, calming the ring by acetylation, making the diazonium salt. Stage D: swapping N2 for
other groups (Sandmeyer, Schiemann), NH2 as a temporary director, planning a route.

**Lessons.** 18: 15 spine, 3 side quests.

**Built (30 Nov).** 18 lessons: 15 in the main path (new: u10-diazo-route, u10-retro; five
promoted: direct alkylation, Hofmann elimination, Gabriel, azide, Hofmann rearrangement) and 3
optional (Cope, Curtius, azo). 150 questions, four sections, four section quizzes (7, 8, 7 and
8 questions). The unit exam still plays its mixed set. All draft.

**Planned, not built (30 Nov).** The three typed synthesis questions (u10-dr-synth,
u10-re-synth, u10-re-synth2; no proposal). The 20-question unit exam. Charged drawings (they
are picks from drawn options; question 11). Moving u10-ds-route and u10-ds-order. Retitling
u10-basicity.

**Questions that change it.** 6, 7 (five promotions), 8, 11, 16. No full arrow-pushing amine
mechanism is planned unless you ask for one. Your exams never asked for one.

## Unit 13: Carbohydrates

Your CHEM 241 ends Exam 3 with Ch 25, so this unit now has a lesson list. It branches off Unit 7
and nothing later waits on it.

**Teaches, in order.** Stage A: reading a Fischer projection, R/S and D/L. Stage B: the ring as
Unit 7's hemiacetal made inside one molecule, the two anomers, mutarotation, then the glycoside
as a full acetal. Stage C: reduction to an alditol, oxidation and the reducing-sugar idea, then
periodic acid on a sugar. A unit exam mixes B and C last.

**Lessons.** 8 spine plus the exam; 5 side quests already on the map (sugar tests, protecting
groups, Kiliani-Fischer, Wohl and Ruff, osazones). u13-hemiacetal and u13-periodic are new.

**Built (30 Nov).** 5 lessons: u13-hemiacetal, u13-mutarotation, u13-glycoside,
u13-reduction, u13-oxidation. 48 questions, two section quizzes (B and C, 7 questions each) and
a 15-question unit exam. All draft.

**Planned, not built (30 Nov).** u13-fischer, u13-anomers and quiz A: built, then held, because
question 10 (Fischer and Haworth drawings, or wedges) has no proposal. u13-periodic: held until
a source is cited. The five optional lessons (they wait on your yes). A guide. Original note: u13-periodic does not reuse the diol-only rule from side
quest u5-diol-cleave: on an open-chain sugar that rule misses the cut next to the C=O. Its first
step is a sugar rule worded from a cited source (OpenStax ch. 25), and no spine lesson depends on
the side quest. Two lessons need Fischer and
Haworth drawings, the capability gap the outline cites for deferring the topic; the other six use
skeletal drawings with wedges.

**Questions that change it.** 4, 7 (u5-diol-cleave), 10, 13.

---

## Where every outline topic lands

One row per topic in `documentation/COURSE-OUTLINE-ORGO2.md` section 3.

| Outline topic | Unit and lessons | State |
|---|---|---|
| `pka_and_acidity` | U2 u2-induction, u2-keq-pka, u2-energy; reused in U8 u8-acidity and U9 u9-pka | Built; u8-acidity planned |
| `spectroscopy_nmr`, `spectroscopy_ir`, `degrees_of_unsaturation` | U6 u6-dou, u6-ir, u6-cnmr, u6-hnmr, u6-split, u6-shift | Four built; split and shift planned |
| `structure_determination` | U6 u6-pieces, u6-isomers, u6-solve, u6-rxn-spectra | Planned |
| `resonance_and_delocalisation` | U0 primers; U1 u1-allylic; U2 u2-resonance | Built |
| `carbocation_stability_and_rearrangement` | U0 primer; U1 u1-rank-cation; U5 u5-dehydration | Built |
| `nucleophiles_and_leaving_groups` | U0 primers named in the Unit 4 and Unit 5 plans | Planned |
| `alcohol_leaving_groups` | U5 u5-roh-rx, u5-tosylate, u5-dehydration | Built |
| `oxidation_and_reduction_ladder` | U5 u5-oxidation; U7 u7-hydride; U8 u8-lialh4, u8-dibal | Built |
| `ethers` | U5 u5-williamson, u5-alkoxymerc, u5-cleavage | Built |
| `epoxides` | U5 u5-epoxidation, u5-ep-base, u5-ep-acid, u5-syn-diol, u5-anti-diol | Built |
| `allylic_halogenation` | U1 u1-nbs, u1-nbs-practice | Built |
| `conjugation_and_mo` | U1 u1-mo; U6 u6-uv (side quest) | Built |
| `diene_addition` | U1 u1-12v14, u1-kvt, u1-hx-dienes, u1-x2 | Built |
| `diels_alder` | U1 u1-da, u1-dienes, u1-dienophiles, u1-da-predict, u1-da-stereo | Built |
| `iupac_nomenclature` | U2 u2-nomen, u2-nomen-priority; U7 u7-naming; U8 u8-naming; the naming reference at `#/app/naming` and its flashcards | U2 and the reference built; u7-naming and u8-naming held for question 2 |
| `phenols` | U2 u2-phenol; U3 u3-activation; U5 u5-williamson (phenoxide) | u2-phenol and u3-activation planned |
| `aromaticity` | U2 u2-huckel, u2-charged, u2-annulene, u2-hetero | Built |
| `aromatic_substitution` | U3 u3-arenium, u3-halo, u3-nitration, u3-sulfo, u3-fc-alkyl, u3-fc-acyl, u3-gk | Built except u3-gk |
| `eas_directing_effects` | U3 u3-directing, u3-activation, u3-two-groups, u3-hetero-eas, u3-sequencing, u3-blocking, u3-seq-flip, u3-synthesis | Three built, five planned; u3-hetero-eas waits on question 19 |
| `nucleophilic_aromatic_substitution` | U4, every lesson | Six built, six planned |
| `arene_side_chain_chemistry` | U3 u3-benzylic-ox, u3-benzylic-br, u3-birch | Built |
| `carbonyl_chemistry` | U7 u7-mechanism | Built |
| `nucleophilic_addition_carbon` | U7 u7-grignard, u7-cyanohydrin, u7-hydride, u7-wittig | Built |
| `nucleophilic_addition_oxygen` | U7 u7-hydration, u7-acetal, u7-protect | Built |
| `nucleophilic_addition_nitrogen` | U7 u7-imine, u7-enamine, u7-to-ch2, u7-derivative-tests; U10 u10-red-amination | Built |
| `prochirality_re_si` | U7 u7-faces | Planned |
| `carboxylic_acids` | U8 u8-acidity, u8-hvz, u8-decarb | u8-acidity planned |
| `nucleophilic_acyl_substitution` | U8 u8-tetrahedral through u8-gilman | Built |
| `enols_and_enolates` | U9 Stage A, u9-halo-acid, u9-halo-base, u9-feasible | Built except u9-feasible |
| `aldol_and_claisen` | U9 Stages C and D | Built |
| `alpha_alkylation` | U9 u9-alkylation, u9-stork, u9-malonic, u9-acetoacetic | Built |
| `conjugate_addition` | U7 u7-12v14; U9 u9-michael, u9-cuprate, u9-robinson | Built |
| `amines` | U10 Stages A and B, u10-acyl-protect | Built |
| `diazonium_chemistry` | U10 u10-diazonium, u10-diazo-sub, u10-diazo-route, u10-azo | Built except u10-diazo-route |
| `multistep_synthesis` | u3-synthesis, u4-synthesis, u5-synthesis, u7-synthesis, u8-synthesis, u9-retro, u10-retro | Only u9-retro built |

Deferred by the outline: carbohydrates (now a lesson list in Unit 13, because your syllabus
examines them), and, with no plan, amino acids and peptides, lipids, pericyclic reactions beyond
Diels-Alder, and the optional phenol reactions.

## Your CHEM 241 order, chapter by chapter

Chapter and topic names only, from your syllabus.

| Exam | Chapter and topics | Unit and lessons |
|---|---|---|
| 1 | Ch 2, acid-base review | U2 Stage A (u2-keq-pka, u2-energy) |
| 1 | Ch 12-13, IR and NMR review | U6 (question 9 on unlocking Stage A early) |
| 1 | Ch 17, alcohols as leaving groups, dehydration, HX, oxidation | U5 Stages A and B |
| 1 | Ch 18, ether cleavage; epoxide formation and opening by Nu, Grignard, RLi and acid | U5 Stages C and D (u5-cleavage; the Grignard opening is item u5-eb-grignard in u5-ep-base) |
| 1 | Ch 14, NBS, dienes, kinetic and thermodynamic, MO, Diels-Alder | U1 |
| 1 | Ch 15, phenol acidity, o/m/p, aromaticity, EAS, NAS | U2 (u2-phenol planned), U3, U4 |
| 1 | Ch 19, carbonyl intro and naming, nucleophilic addition | U7 Stage A; naming is question 2 |
| 2 | Ch 19, Grignard and RLi, hydrides, acetals, imines, enamines, enamine alkylation, Wittig, Wolff-Kishner | U7; enamine alkylation is U9 u9-stork |
| 2 | Ch 20, acid acidity, Grignard carbonation, LiAlH4, Fischer, acid halides, decarboxylation | U8 (u8-acidity planned); carbonation is taught in U7 u7-grignard |
| 2 | Ch 21, derivative reactivity, hydrolysis, acyl substitution, organometallics and hydrides | U8 Stages A to E |
| 2 | Ch 22, alpha halogenation, enolates and enamines, aldol and mixed aldol | U9 Stages A to C |
| 3 | Ch 22, Claisen, Dieckmann, acetoacetic and malonic, Michael, Robinson | U9 Stages B, D, E |
| 3 | Ch 24, amines, alkylation, Gabriel, diazonium, Schiemann, Sandmeyer, Hofmann and Cope elimination | U10 (Cope is side quest u10-cope; Schiemann sits in u10-diazo-sub) |
| 3 | Ch 25, carbohydrates, periodic acid oxidation | U13 u13-fischer to u13-glycoside (glucose hemiacetal is u13-hemiacetal), u13-reduction, u13-oxidation, u13-periodic; periodic acid first appears in U5 side quest u5-diol-cleave |

Every chapter now has a unit and lessons. Unit 13 is a lesson list only, nothing built, and two
of its lessons wait on question 10.

## Against Khan Academy

Read from the live course, `khanacademy.org/science/organic-chemistry`, in a browser on 13 Nov
2026. The builder did not re-read it in the next round; the gauntlet critic did, and the table
still matches. Khan's course has 14 units; Units 1 to 6 are first semester.

| Khan unit | Its lessons | Here |
|---|---|---|
| 7. Alcohols, ethers, epoxides, sulfides | Alcohols made and reacted, ethers, epoxides, sulfides | Unit 5; hydride and Grignard routes to alcohols are Unit 7 |
| 8. Conjugated systems | Diels-Alder only | Unit 1 |
| 9. Aromatic compounds | Naming, stability and heterocycles, EAS, directing effects, Birch and benzylic, SNAr | Units 2, 3 and 4 |
| 10. Aldehydes and ketones | Hydrates to acetals, imines and enamines, carbon and hydride nucleophiles, Tollens | Unit 7 |
| 11. Carboxylic acids and derivatives | Naming, Fischer, acid chlorides, anhydrides, DCC amides, acid reduction, decarboxylation, hydrolysis, beta-lactams | Unit 8 (DCC is side quest u8-steglich; beta-lactams are item u8-amh-lactam) |
| 12. Alpha carbon chemistry | Enolates, kinetic and thermodynamic, the aldol family | Unit 9, Stages A and C |
| 13. Amines | Naming only | Unit 10 and the naming reference |
| 14. Spectroscopy | IR, UV/Vis, proton NMR | Unit 6 |

What differs:

- **No home in any plan.** Nitrate esters, biological redox, symmetric and asymmetric
  stretching, coupling constant, and complex splitting. The Unit 6 plan teaches first-order
  n + 1 splitting only and asks whether complex splitting becomes a later side quest
  (question 22). Crown ethers is an open question in the Unit 5 plan, on the default (left out).
- **Left out on purpose.** Physical properties: Khan Unit 10's "Physical properties of aldehydes
  and ketones" and the properties half of the Unit 11 acid, ester and amide videos. The Unit 5
  plan drops alcohol properties and the Unit 8 plan drops acid boiling points, both for low exam
  return; no plan teaches carbonyl properties.
- **Side quest only.** Diamagnetic anisotropy is taught only in the Unit 2 ring-current side
  quest (u2-nmr). Unit 6 recalls it in one spaced quiz item and assumes it nowhere.
- **Order.** Khan puts alcohols before conjugation and aromatics, and spectroscopy last. See
  "Unit order" above.
- **SNAr.** Khan gives it two videos inside aromatics. The game gives it a unit (question 24).
- **Naming.** Khan has a naming lesson in most of these units. The plans keep naming to Unit 2,
  the reference and flashcards, by your rule, plus the two short lessons in question 2.
- **Past Khan.** Khan has no Claisen, alkylation, Michael or Robinson lesson, no amine
  reactions, no 13C NMR or mass spec, and no structure solved from several spectra.

---

## Your questions, most consequential first

Each takes a word or two. Everything else runs on the default above.

1. **Unit 6.** Build the seven missing lessons, Stage C first? (yes / Stage C only / no)
2. **Naming in Units 7 and 8.** Name to structure is 6 points on every Act 2 exam. (a) a
   six-question lesson in each unit, (b) those questions added to the Unit 2 naming lesson, or
   (c) no graded naming, reference and flashcards only? (a / b / c)
3. **Units 2 and 6** play as lesson units with stages, not checkpoints? (yes / no)
4. **Stage quizzes**, one per stage, 35 in Units 2 to 10 and 3 in Unit 13, none built. Builder drafts them for your review?
   (yes / no)
5. **New spine lessons**: u2-phenol, u3-activation, u3-two-groups, u3-seq-flip, the six Unit 4
   lessons, u7-faces, u8-acidity, u9-feasible, u10-diazo-route. Later Unit 3 and Unit 10
   lessons assume u3-activation and u3-two-groups, and a Unit 4 quiz item uses u2-phenol.
   (all / name the cuts)
6. **A route lesson** to end each reaction unit: u3-, u4-, u5-, u7- and u8-synthesis,
   u10-retro. (yes / no)
7. **Promote to spine** side quests your outline or syllabus lists: u4-benzyne, u5-alkoxymerc,
   u5-cleavage, u5-diol-cleave (periodic acid, Ch 25), u9-stork, u9-directed, and in Unit 10
   direct alkylation, Hofmann elimination, Gabriel, azide, Hofmann rearrangement.
   (all / name the cuts)
8. **Reorders**: base opening before acid (U5), carbon and hydride nucleophiles first (U7),
   acidity and the ladder first (U8), alkylation before the aldol (U9), Hofmann elimination
   into Stage A (U10), blocking into Stage D (U3). (all / name the cuts)
9. **Unlock Unit 6 Stage A** at the start of Orgo II, with the moves listed under "Unit order"?
   (yes / no)
10. **Unit 13, carbohydrates** (your Exam 3). Build a Fischer and Haworth renderer for
    u13-fischer and u13-anomers, or teach those two with skeletal wedges only? (renderer / wedges)
11. **Drawing tool**: grade wedges and hashes, charges and two-structure answers? Unit 5's hard
    items wait on it. (yes / no)
12. Does an **order-the-steps** sort count as a hard synthesis item, or must routes be typed?
    (sort / typed)
13. **Rules the script states but cannot derive** (Zaitsev, migratory aptitude, cuprates add
    1,4, five- and six-membered rings win, "HCl and HF do not cleave ethers", the "kinetic,
    major" enamine). Keep each with a cited source, or drop the items? (keep / drop)
14. **pKa values** off your course ladder (H2, thiols, TsOH, HCN, HCl, piperidinium, the
    beta-ketoester, anilinium, pyridinium, phthalimide). Add them with a citation? (yes / no)
15. **Antiaromatic.** RDKit says only aromatic or not. Accept one rule-based ruling for the
    16 items it cannot check? And [10]annulene: keep or drop? (yes / no; keep / drop)
16. **Taught twice**: amide and nitrile reduction (U8, U10), nitro reduction (U3, U10). Teach
    once and review later? (once / twice)
17. **Empty stubs**: drop u3-ghh, u3-vilsmeier, u5-sharpless and u7-bisulfite, keep Kolbe-Schmitt
    and Reimer-Tiemann in Unit 11 only? (yes / no)
18. **Units 11, 12, 14 and 15** on the map with no plan. (leave / hide)
19. **Pyrrole and pyridine**: extend the generator to draw N-ring arenium forms, or strike the
    line from the outline? (extend / strike)
20. **Arithmetic** where your exam asks for it: degrees of unsaturation, integration ratios, one
    numeric Keq? (allow / words only)
21. **Chemical shift numbers** shown as cited ranges, with only the order graded? (yes / no)
22. **Coupling constants, complex splitting, mass-spec fragmentation**. (later side quests /
    leave out)
23. **Mass spec** a side quest? It has no measured exam weight. (yes / no)
24. **Unit 4** in three stages, or two? SNAr has no exam weight of its own. (three / two)
25. **New Unit 0 primers**, about twenty across the plans. All in Unit 0's own primer file?
    (yes / no)
