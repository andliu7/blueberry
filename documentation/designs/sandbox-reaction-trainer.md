# Sandbox reaction trainer: design

| | |
|---|---|
| State | Revised draft, ready to build the first slice (sections 9 and 10). Nothing is built |
| Written | 16 Dec 2026; revised the same day from the Goldfish review |
| Review | `sandbox-reaction-trainer.review.md` (8 reviewers, 8 blockers, 27 majors). Its "Review response" section maps every finding to where it is fixed or deferred |
| Brainstorm | Waived: the owner's request and his answers to the 16 questions fixed the direction, and the review covered the alternatives (section 13.2) |
| Board card | d116, "Sandbox reaction trainer for every Orgo II reaction" (`src/game/admin/TaskBoard.tsx`) |
| Answered 16 Dec | Q19: he meant the CHARGES, not arrows. Every time a problem has full or partial charges, colour them in: + in the positive colour, − in the negative colour, δ+ and δ− likewise. Section 7.4 is superseded by this; the "demo" reading is dropped |

GoldfishContext for a second review (paths under `grignard/grignard-app-source/`):
`documentation/CLAUDE-blueberry-game.md`, `documentation/DATA-MODEL.md`,
`documentation/STATUS.md`, `documentation/INHERITED-DECISIONS.md`,
`documentation/designs/SANDBOX.md`.

This design supersedes SANDBOX.md section 4b, checkpoint one, for the mechanism screen only:
there the sandbox's arrows had "no right or wrong", and here they are graded. The no hearts and
no XP rule of SANDBOX.md section 4b still holds.

## 0. The request and the owner's answers

The owner's request of 16 Dec 2026, paraphrased (not his exact words): the Sandbox is the
biggest selling point, so every reaction in Orgo II should be built there with its animation.
The animation must not play straight away. The student starts on the starting material, with
the 3-D product on the right, and negatively charged species show their lone pairs. The student
draws arrows atom to atom, negative to positive, and the right one advances. SN1 forms the
cation first, then another step, which fixes "too fast to see". On replay there is a video-style
player bar that shows only while playing or when the mouse is at the bottom, a draggable
scrubber, and a speed toggle at the top right with at least 0.25x, 0.5x, 0.75x, 1x, 1.25x and
1.5x. Once the student gets it, or gives up and plays it, the reactive parts light up before the
step runs. Partially charged atoms show δ+ and δ−, or the dipole arrow with a crossed tail
pointing at the more electronegative atom. The reaction's name shows: SN1, SN2, E1, E2,
oxymercuration, hydroboration, halogenation, alkylation, Gattermann-Koch, Friedel-Crafts and
the rest.

His answers to the draft's questions, 16 Dec 2026, recorded in full in section 12:

- No rule against curved arrows anywhere. The earlier arrowless ruling is gone site-wide.
- Resonance arrows are always shown, very clean, with smooth animation.
- Students can pause, rewind and scrub while working through the steps, as well as on replay.
- Kinetic vs thermodynamic control (1,2 vs 1,4) gets build-up teaching first.
- Mechanisms the author is unsure of go to the owner, who checks them with a chemist.
- δ+/δ− by default, with the dipole arrow as a setting.
- SN1, SN2, E1 and E2 are free. The rest is decided later.
- Extras are included only where data exists, plus transesterification and diol cleavage.
- Every reaction in the course outline is included.
- Every other question takes the draft's recommended default.
- Later input: each mechanism is also reachable from the lesson path, through a second, slightly
  greyed button above the lesson's start button on nodes with a matching mechanism.

Standing rules this design must meet, each from the owner:

| Rule | Source |
|---|---|
| All lone pairs on an atom or none; new pairs animate in; pairs are two dots side by side, a hydride's included; unstable pairs may wiggle | owner, 15 Dec 2026 (kept in Claude's memory as "mechanism animation rules") |
| Count first: number the atoms that matter, mark target carbons, then move | same |
| Colour roles: lone pairs dark blue, cations and electron-poor centres orange red, target carbons yellow; pairs and the positive centre pull on each other before the arrow fires | same, built as `src/game/render/mechanismColors.ts` |
| A bond weakened by electronegativity shows a ripple toward the more electronegative atom | same |
| Draw skeletal structures, never formulas; stereocentres show a wedge and a dash (H on the dash, OH on the wedge) | owner, autumn 2026 (memory "draw structures, not formulas") |
| Chemistry shown to a student is derived with RDKit, never recalled. This covers every structure and every arrow | `AGENTS.md`; owner, 16 Dec 2026 |
| The Arrow Pusher cabinet is the bar for arrow-pushing feel, and the student's drag style setting is honoured | owner, 29 Sep 2026 (memory "Arrow Pusher is the bar"), `src/game/settings/arrowStyle.ts` |
| PMechDB and RMechDB are CC BY-NC-ND and must not be used; mech-USPTO-31K is CC BY 4.0 | `documentation/PROBLEM-SOURCES.md` |

## 1. Goals, non-goals and measures

### 1.1 What it is, in a student's words

"I pick a reaction, for example SN1 on tert-butyl bromide in water. I see the starting
material on the left and the finished product turning slowly in 3-D on the right, so I know
where I am going. I drag from a lone pair or a bond to the atom it attacks. If I'm right, that
step plays slowly and the cation sits there, waiting for me. I can pause it, drag it back and
watch again. Then I do the next step. If I'm stuck I ask for a hint or give up and watch.
Afterwards I can scrub through the whole thing at quarter speed like a video."

### 1.2 Goals

1. Every reaction in the Orgo II outline, plus the extras the owner named, can be pushed step by
   step in the sandbox, with every arrow derived by RDKit.
2. Each step holds on screen until the student draws it, so nothing is "too fast to see".
3. Every animation can be paused, rewound, scrubbed and slowed to 0.25x, during the steps and on
   replay.
4. The same mechanism opens from the Sandbox, from "Push it" in reaction mode, and from the
   lesson path.

### 1.3 Non-goals

- A mechanism for a molecule the student drew. SANDBOX.md section 4b, checkpoint two, still
  holds; chem-core does not compute products from arrows.
- Transition states. The outline defers them (section 8, representation gap).
- AI feedback. Every wrong arrow resolves from data (section 5.3), with no model call.
- Progress synced to the account. Progress stays on the device (section 11.1).
- Units 12 and 13 (pericyclic beyond Diels-Alder, carbohydrates), per Q2.

### 1.4 Measures

Read from the device progress record (section 11.1) during owner testing, since nothing is sent
to a server:

| Measure | Target for the slice |
|---|---|
| Mechanisms finished without a level-3 hint, out of those opened | above half, in the owner's own test group |
| Give-ups per mechanism opened | below a quarter |
| Model calls per session (DESIGN-FIRST token-cost row) | zero; grading and feedback are data |

## 2. What already exists

Most of the machinery is built. What is missing is coverage (most Orgo II reactions have no
arrow data), the step-by-step flow on one screen with the 3-D product, the player controls the
owner asked for, and the polarity layer.

| Piece | Where | State |
|---|---|---|
| Sandbox page and reaction mode | `src/game/sandbox/SandboxPage.tsx`, `ReactionMode.tsx` (`#/app/sandbox/react`) | Built 30 Nov. "Type it" plays atoms sliding from reactants to product; "Push it" (`PushIt`, `ReactionMode.tsx:591-659`) hosts `TrainerScreen` for 8 distinct targets, chosen by `PUSH_EXACT`, `PUSH_FAMILY` and `PUSH_FIRST_STEP` in `scripts/gen_sandbox_reactions.py` |
| Sandbox product table | `scripts/gen_sandbox_reactions.py` writes `src/game/sandbox/reactions.generated.ts` (156 KB). Pair ids are `<substrate>~<reagent>` | Built. Ten families (sn2, sn1, e2, e1, hx, hydration, x2, grignard, hydride, diels_alder), products by RDKit reaction SMARTS, atom sources kept, stereo checked, 3-D coordinates. Products only, no arrows |
| Turnable 3-D model | `src/game/sandbox/SandboxModel3D.tsx`; `ProductModels` in `ReactionMode.tsx:511-574` wraps it with before and after, zoom and racemate chips | Built. Plain SVG projection, no 3-D library, RDKit ETKDGv3 + MMFF coordinates, reduced motion |
| Trainer engine (the arrow-pushing code) | `src/game/tabs/trainer/engine/` (`TrainerScreen`, `TrainerCanvas`, `StepStrip`, `ForkChooser`, `forkModel.ts`, `question.ts`), `src/game/tabs/trainer/grade.ts`, `equivalence.ts`, `hitLayout.ts`, `packages/chem-core`, `packages/interaction` | Built. Grades a drawn arrow set against an authored `MechanismStep` when the student presses CHECK; legality from chem-core; atoms with identical neighbours are accepted as equivalent; forks are chosen in `ForkChooser` before drawing; tap-tap and keyboard input through `packages/interaction` (`selectTarget`, `clearSelection`, `undo`). Draws ball-and-capsule atoms, not skeletal structures |
| Hand-authored mechanisms | `src/game/demo/reactions.ts` (30 one-step reactions), `src/game/demo/sequences.ts` (42 sequences), `demo/forks/`, `demo/acidDehydration.ts`, `demo/dielsAlder.ts`, `demo/resonance.ts` | Built by hand through chem-core constructors, arrows included. Several are compressed (section 3.13) |
| Mechanisms written through `seq_gen.py` | `scripts/seq_gen.py` (shared TypeScript writer), `scripts/u4_benzyne_seq.py` -> `src/game/demo/benzyne.generated.ts`, `scripts/u5_pinacol_seq.py` -> `src/game/demo/pinacol.generated.ts` | Species, charges and H counts from RDKit, but the arrows and coordinates are typed by hand (`u4_benzyne_seq.py:47-68`), and lone pairs come from a six-element table (`VALENCE_E`, `seq_gen.py:19`). Only the TypeScript writer (`render`, `write`) is reused |
| Arrow derivation from state changes | `scripts/gen_reaction_wheel.py`, section "A2: the mechanism engine" (`prepare`, `apply_step`, `graph`, `derive_arrows`, `glide_layout`, `resonance_for`, `PAULING`, the `St` step class) -> `src/game/cards/wheel/aldehydesKetones.generated.ts` | Built 3 Dec. All hydrogens explicit, atoms tracked by a `mapno` property. Each step is one grouped reaction SMARTS; the script diffs bond orders and lone pairs and finds the one set of 1 to 4 two-electron arrows that explains the change. Lone pairs from RDKit's periodic table. The only arrow derivation in the repo |
| Mechanism player | `src/game/cards/wheel/MechanismPlayer.tsx`, `playerModel.ts` (pure clock: `ANIM_MS` 3200, `HOLD_MS` 800, `RESONANCE_HOLD_MS` 2600, `SPEEDS = [0.5, 1, 2]`), `skeletalScene.ts` (`PHASE`), `SkeletalStep.tsx`, `wheelSteps.ts` (wheel step to chem-core `MechanismStep`) | Built. Reads `WheelMechanism`, not `TrainerSequence`. Its `MechanismTimeline` listens for keys on the whole window and becomes stills under reduced motion |
| Ring-closing film | `src/game/beats/mcq/ringClosing.ts`, `RingClosingPlayer.tsx`, from `scripts/u13_ring_closing.py` | Built 14 Dec. Already draws δ+ and δ− (`RingClosingPlayer.tsx:209-220`), the pull, the ripple and the wiggle of unstable pairs, with pair-dot constants (`PAIR_DOT_HALF_GAP`, `PAIR_DOT_R`, `pairDots`) |
| Colour roles | `src/game/render/mechanismColors.ts` | Built 15 Dec. lonePair, electronPoor, target, light and dark themes, contrast tested at 3:1 |
| Node sheet Challenge card | `src/game/pathway-sheet/NodeSheet.tsx:303-365`, `nodeSheetModel.ts` (`offersChallenge`, `SheetNode.noChallenge`), `mount.tsx` (`onChallenge`) | Built. The pattern the lesson-path button copies (section 4.3) |
| Product templates per family | `scripts/gen_reaction_drill.py` (`FAMILIES`, about 45 families) | Built. RDKit templates and concrete substrates; products only |
| Curriculum reactions | `src/data/reactions.ts` from `scripts/build_curriculum.py` | Built. 43 reactions, reagents drawn from RDKit SVGs |

The owner's 16 Dec answer removes the arrowless ruling recorded in
`src/game/tabs/trainer/engine/question.ts` (`curvedArrowsFor`). The sandbox trainer draws curved
arrows from the slice on. The rest of the site switches in Phase 9, after its hand-authored
mechanisms are regenerated (section 10.2), so no hand-typed arrow is ever drawn for a student.

## 3. Reaction inventory

### 3.1 How to read this table

- **Unit** is the pathway unit in `src/game/demo/pathwayMap.ts` (Unit 1 Conjugation and dienes,
  3 EAS, 4 SNAr and benzyne, 5 Alcohols, ethers and epoxides, 7 Aldehydes and ketones, 8
  Carboxylic acids and derivatives, 9 Enols and enolates, 10 Amines, 11 Phenols). The topic id
  is the course outline's (`documentation/COURSE-OUTLINE-ORGO2.md`, section 3). Unit 0 holds the
  Orgo I reactions the outline says Act 1 assumes (section 2) and that "the reaction database
  must carry" (section 8). Units 2 and 6 (aromaticity, spectroscopy) have no reactions to push.
- **Steps** is the authoring plan, written here from the outline's wording plus a textbook
  mechanism. It is a plan, not a fact shown to a student. Every step is re-derived and checked
  by the generator (section 8) and each mechanism carries a `source_ref` to the textbook section
  it was checked against. Where the plan and the check disagree, the check wins and this table
  gets corrected.
- **Draws** says what the student drags per step. `lp` is a lone pair, `π` a pi bond, `σ` a
  sigma bond, `→` points from source to sink. "Workup" is its own step, as the course grades it
  (outline section 7: "include any water or acid workup steps as separate steps").
- **In repo** uses the ids in section 2. "seq-x (2)" means an authored sequence with 2 steps.
  "product only" means RDKit already makes the product but no arrows exist. "beat" means a
  lesson screen exists without pushable arrows.
- **Kind**: `M` full mechanism to push; `P` pointer to another row (shared mechanism, its own
  substrate); `N` no arrows (the course gives no mechanism, or it is a surface or radical
  process the course does not draw); the student sees the reaction and the product and a one
  line reason, the same pattern as the wheel's Clemmensen ("how is still not settled, so no
  mechanism is shown"). `M*` needs single-electron (fishhook) arrows (batch C8); `M + N` is a
  pushed part then a no-arrows part; `M + M` is two pushed parts; `M or N` depends on the
  reagent chosen.
- **In repo** ids follow the prefix legend in section 14.
- **Chemist check** in a flag means the row is a candidate for `review: "unsure"` (section 8.6).
- **Row ids** are cited as "row 5.4" elsewhere, so they are not confused with section numbers.
- **Flag** marks where the outline is ambiguous, silent, or disagrees with the app.

### 3.2 Unit 0, Orgo I carried into Orgo II

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 0.1 | SN2 | M | 1: concerted backside attack | none (transition state not drawn) | lp(Nu) → C; σ C-LG → LG | `sn2`, sandbox push exact | |
| 0.2 | SN1 | M | 3: ionise, attack, deprotonate (neutral Nu) | carbocation, oxonium | 1: σ C-LG → LG. 2: lp(O) → C+. 3: lp(base) → H; σ O-H → O | `seq-sn1` (2, with `SN1_FORK_WATER` at step 2), sandbox push exact | Repo stops at the oxonium; its success line narrates the last proton transfer instead of letting the student draw it. Outline (section 2) says SN1/SN2/E1/E2 appear only embedded in sequences |
| 0.3 | E2 | M | 1: concerted | none | lp(base) → H; σ C-H → C-C π; σ C-LG → LG | `e2` | |
| 0.4 | E1 | M | 2: ionise, deprotonate β-H | carbocation | 1: σ C-LG → LG. 2: lp(base) → H; σ C-H → C+ | the E1 route of the fork at step 2 of `seq-sn1`; sandbox `PUSH_FAMILY` sends e1 there | Shares the cation with 0.2; in the new trainer it is the same fork, entered from either name |
| 0.5 | Carbocation rearrangement (1,2-H or 1,2-methyl shift) | M | 1 inserted step, a fork after ionisation | the more stable cation | σ C-H (or C-C) → C+ | inside `seq-benzylic-*` forks and `seq-acid-dehydration` | Shared as a fork, see section 5.5 |
| 0.6 | HX addition to an alkene (Markovnikov) | M | 2: protonate, attack | carbocation | 1: π → H; σ H-X → X. 2: lp(X−) → C+ | `alkene-protonation` (step 1 only), product family `hx` | |
| 0.7 | HBr with peroxide (anti-Markovnikov) | M* | radical chain: initiation, 2 propagation steps | bromine radical, carbon radical | single-electron (fishhook) arrows | none | *chem-core arrows are two-electron (`fromBond`, `fromLonePair`). Needs fishhooks. Q4 |
| 0.8 | Acid-catalysed hydration | M | 3: protonate, attack, deprotonate | carbocation, oxonium | as 0.6, then lp(H2O) → C+, then lp(H2O) → H; σ O-H → O | product family `hydration` | |
| 0.9 | Halogenation of an alkene (Br2, anti) | M | 2: bromonium, backside opening | bromonium ion | 1: π → Br; σ Br-Br → Br; lp(Br) → C. 2: lp(Br−) → C; σ C-Br+ → Br | product family `x2` with anti face check | Step 1 is three arrows on a three-membered ring; check the arrow solver accepts it |
| 0.10 | Halohydrin formation | M | 3: bromonium, water opens at the more substituted carbon, deprotonate | bromonium, oxonium | as 0.9 step 1; lp(O) → C; lp(H2O) → H | none | Outline names it only as the epoxide precursor (epoxides topic) |
| 0.11 | Oxymercuration-demercuration | M + N | 3 + demercuration: mercurinium, water attack, deprotonate; then NaBH4 replaces Hg (no arrows) | mercurinium ion, organomercurial | as 0.10 with Hg(OAc)2 | none | Owner named it. Outline lists only the ether version (5.13). Demercuration is radical and not drawn: Q5. Chemist check (8.6) |
| 0.12 | Hydroboration-oxidation | M + M | 1 concerted syn addition; oxidation: HOO− attacks B, 1,2-shift to O, repeat, hydrolysis | trialkylborane, borate | 1: π → B; σ B-H → C (4-centre). Oxidation steps as two-electron arrows | none (`gen_spectra.py` only mentions the word) | Owner named it. Outline lists it as an Orgo I building block (section 8). Oxidation is long; Q6 (one round drawn, later rounds Draw it or Play it). Chemist check for the oxidation |
| 0.13 | Radical halogenation of an alkane | M* | initiation, 2 propagation | carbon radical | fishhooks | none | *Fishhooks, Q4. Outline section 8 lists it |
| 0.14 | Catalytic hydrogenation | N | surface process | | | none | Outline section 8 lists it; no arrows |

### 3.3 Unit 1, conjugation, dienes and Diels-Alder

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 1.1 | HX + conjugated diene, 1,2 and 1,4 | M | 2: protonate to the allylic cation, attack; fork at step 2 (C2 or C4) | allylic cation with both resonance forms | 1: π → H; σ H-X → X. 2: lp(X−) → C2 or C4 | `seq-diene` (warm), `seq-diene-cold` | Fork graded by temperature, kinetic vs thermodynamic, gated on the Unit 1 lessons (Q20, Phase 11). Outline requires both contributors shown |
| 1.2 | Br2 + conjugated diene, 1,4 | M | 2 | the outline does not say: bromonium or allylic cation | as 0.9 or as 1.1 | `seq-diene-br2` | Ambiguous intermediate. Allylic cation, so it shares 1.1's resonance (Q7). Chemist check |
| 1.3 | Allylic bromination (NBS, light) | M* | initiation, 2 propagation, plus Br2 regeneration from NBS | allylic radical, delocalised | fishhooks | beats `u1-nbs`, `u1-nbs-practice`; product family `nbs-allylic` | *Fishhooks, Q4 |
| 1.4 | Diels-Alder | M | 1 concerted, 3 arrows (pericyclic) | none | π(diene C1=C2) → C2-C3; π(C3=C4) → C4-dienophile; π(dienophile) → C1 | `diels-alder`, `demo/dielsAlder.ts`, beat `u1-da-3d` (3-D products), product family `diels_alder` | Arrow solver must allow a 3-arrow cyclic set; the wheel solver already exempts pericyclic steps from the "two sets explain it" stop |

### 3.4 Unit 3, electrophilic aromatic substitution and arene side chains

The EAS rows share one skeleton: electrophile generation (k steps), ring π attacks E (arenium),
base removes the ipso H (aromaticity back). Only generation differs.

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 3.1 | Bromination (Br2, FeBr3) | M | 3: activate Br2 on FeBr3, attack, deprotonate | Br-Br-FeBr3 complex, arenium | 1: lp(Br) → Fe. 2: π → Br; σ Br-Br → Br. 3: lp(FeBr4−) → H; σ C-H → ring | `seq-eas-br` (2) | Repo omits activation |
| 3.2 | Chlorination (Cl2, AlCl3 or FeCl3) | P | as 3.1 | | | product only (drill `eas-bromination` pattern) | |
| 3.3 | Nitration (HNO3, H2SO4) | M | 4: protonate HNO3, lose water to NO2+, attack, deprotonate | nitronium, arenium | 1: lp(O) → H. 2: σ N-O → O. 3: π → N; π N=O → O. 4: lp(HSO4−) → H | `seq-eas` (2) | Repo starts at NO2+. Nitronium's two oxygens are equivalent (`equivalence.ts` handles this) |
| 3.4 | Sulfonation and desulfonation | M | 3 forward; reverse is its own authored run | SO3 or HSO3+, arenium | as 3.1 with SO3 | `seq-sulfonation` (2) | Reverse must be authored, not played backwards (arrows differ) |
| 3.5 | Friedel-Crafts alkylation | M | 3: R-Cl to AlCl3, attack, deprotonate; fork for 1,2-H shift of the alkylating agent | carbocation (or complex), arenium | as 3.1 | beat `u3-fc-alkyl` | Rearrangement fork uses 0.5 |
| 3.6 | Friedel-Crafts acylation | M | 4: acyl Cl to AlCl3, acylium forms, attack, deprotonate | acylium (resonance), arenium | 1: lp(Cl) → Al. 2: σ C-Cl → Cl. 3: π → C. 4: lp → H | `seq-fc-acyl` (2) | |
| 3.7 | Gattermann-Koch formylation | M | 3: formyl cation from CO + HCl + AlCl3 (CuCl), attack, deprotonate | formyl cation, arenium | as 3.6 | beat `u3-gk` | Outline says only "formylation, taught here as a named extra" and does not name the method; the pathway node says Gattermann-Koch. How the formyl cation forms is the part to check against a source |
| 3.8 | EAS on pyrrole and pyridine | P | as 3.1 or 3.3, fork on position | arenium, positive charge position decides | | beat `u3-hetero-eas` | Outline: "directing effects on heteroaromatics" |
| 3.9 | Nitro reduction (Fe or Sn with HCl, or H2/Pd) | N | | | | beat `u3-nitro-red`, drill | No mechanism in the course |
| 3.10 | Wolff-Kishner | M | 5 to 6: hydrazone formation (as 7.15), deprotonate N, tautomerise, deprotonate, lose N2, protonate | hydrazone, diazene, carbanion | two-electron arrows per step | `wolff-extrusion` (last step), wheel `wolff-kishner` (full) | Wheel data reusable |
| 3.11 | Clemmensen | N | | | | wheel `clemmensen` (unknown line) | |
| 3.12 | Benzylic bromination (NBS) | P | as 1.3 | benzylic radical | fishhooks | beat `u3-benzylic-br` | Fishhooks, Q4 |
| 3.13 | Benzylic oxidation (KMnO4) | N | | | | beat `u3-benzylic-ox` | Outline: weight "low and falling" |
| 3.14 | Birch reduction | M* | electron, protonation, electron, protonation | radical anion, radical, carbanion | single electrons from Na | beat `u3-birch` | *Single-electron transfer, Q4 |

### 3.5 Unit 4, nucleophilic aromatic substitution and benzyne

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 4.1 | SNAr, addition-elimination | M | 2: addition, elimination | Meisenheimer complex (resonance onto the nitro O) | 1: lp(Nu) → C; π → ring. 2: lp(C−) back to π; σ C-LG → LG | `seq-snar` (2), `res-meisenheimer` | Outline D6: examined, not lectured |
| 4.2 | Benzyne, elimination-addition | M | 3: E2 to benzyne, amide adds, protonate | benzyne, aryl anion | 1: lp(N) → H; σ C-H → C≡C; σ C-Cl → Cl. 2: lp(N) → C; π → C. 3: lp(C−) → H; σ N-H → N | `seq-benzyne` (3), generated | Substituted benzyne gives a mixture: one step whose end is a product set (section 5.5, Q8). Chemist check |

### 3.6 Unit 5, alcohols, ethers and epoxides

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 5.1 | ROH + HX, SN1 path (3°) | M | 3: protonate OH, ionise, attack | oxonium, carbocation | 1: lp(O) → H; σ H-X → X. 2: σ C-O → O. 3: lp(X−) → C+ | `seq-roh-hbr` (2) | Fork with 5.2 on substrate class |
| 5.2 | ROH + HX, SN2 path (1°) | M | 2: protonate, SN2 | oxonium | | none | |
| 5.3 | PBr3 | M | 2: O attacks P, Br− does SN2 | phosphite-activated alcohol | 1: lp(O) → P; σ P-Br → Br. 2: lp(Br−) → C; σ C-O → O | drill `alcohol-pbr3`, product only | |
| 5.4 | SOCl2 with pyridine | M | 3: O attacks S, lose Cl−, pyridine deprotonates, Cl− does SN2 (4 steps total) | chlorosulfite | | none (the drill `alcohol-to-halide` is HBr, not SOCl2) | Outline places halide reagents under "Path A, activation with retention at carbon", and SOCl2 with pyridine then inverts at carbon by SN2. Read as activation at O; teach inversion (Q9). Chemist check |
| 5.5 | Appel (PPh3, CBr4) | M | about 4 | phosphonium | | beat `u5-appel` | Outline lists Appel in the halide equivalence group only |
| 5.6 | Tosylate or mesylate formation | M | 2: O attacks S, base deprotonates | | | `seq-mesylate` (2) | Retention at carbon, as the outline says |
| 5.7 | Acid dehydration (E1, Zaitsev) | M | 3: protonate, lose water, deprotonate; fork for rearrangement | oxonium, carbocation | | `seq-acid-dehydration` (3), `seq-benzylic-dehydration`, `seq-benzylic-hcl` (forks) | |
| 5.8 | Pinacol rearrangement | M | 5 | oxonium, cation, oxocarbenium | | `seq-pinacol` (5), generated | Not named in the outline; it is "rearrangement before elimination" in the alcohol block and a pathway node |
| 5.9 | PCC oxidation (stop at aldehyde) | M | 2 to 3: chromate ester, E2-like elimination | chromate ester | | drill `pcc-oxidation`, beat `u5-oxidation` | Outline teaches the oxidation ladder as a reagent idea; Mechanism (Q10) |
| 5.10 | Jones oxidation (to the acid) | M | chromate ester, eliminate, hydrate (gem diol), second oxidation | aldehyde, gem diol | | drill `jones-oxidation`, wheel `aldehyde-oxidation` | Outline names the gem diol as the intermediate |
| 5.11 | Swern, Dess-Martin, TEMPO | N | | | | beat `u5-swern` | In the outline's equivalence group only. Included as reagent-level rows with no arrows (Q10, Q23) |
| 5.12 | Williamson ether synthesis | M | 2: deprotonate ROH (NaH), SN2 | alkoxide | 1: lp(H−) → H; σ O-H → O. 2: as 0.1 | `williamson` (SN2 step only) | Hydride's pair drawn beside the H (rule) |
| 5.13 | Alkoxymercuration-demercuration | P | as 0.11 with ROH | | | beat `u5-alkoxymerc` | |
| 5.14 | Acid-catalysed addition of ROH to an alkene | P | as 0.8 with ROH | | | none | |
| 5.15 | Ether cleavage with HI or HBr | M | SN2 branch: protonate, SN2 at the less crowded C. SN1 branch (benzylic, 3°): protonate, ionise, attack | oxonium, cation on SN1 branch | | beat `u5-cleavage`, drill `ether-cleavage` | Outline's decision procedure is a fork: "check for SN1, if no then SN2". With excess HX the alcohol goes on to the halide: one more run of 5.1 or 5.2 |
| 5.16 | Epoxidation with mCPBA | M | 1 concerted (butterfly), 4 to 5 arrows | none | π → O; σ O-O → O; lp → H; π C=O → ... | `epoxidation` | Check the solver accepts it as pericyclic |
| 5.17 | Halohydrin to epoxide (base) | M | 2: deprotonate OH, intramolecular SN2 | alkoxide | | none | |
| 5.18 | Epoxide opening under acid | M | 3: protonate, neutral Nu attacks the more substituted C (anti), deprotonate | protonated epoxide | | `epoxide-acidic` (1) | |
| 5.19 | Epoxide opening under base | M | 2: Nu attacks the less hindered C (anti), workup protonation | alkoxide | | `epoxide-basic` (1) | Same substrate as 5.18 with opposite regiochemistry: a near-miss pair, show both from one start (near-miss chip, section 7.7) |
| 5.20 | Anti-dihydroxylation (epoxide + H3O+) | P | as 5.18 with water | | | via `epoxide-acidic` | |
| 5.21 | Syn-dihydroxylation (OsO4) | M | 1 concerted [3+2] osmate ester, then hydrolysis | osmate ester | | beat `u5-syn-diol` | Osmium arrows need Os in chem-core's element table; check |
| 5.22 | Oxidative cleavage of a diol (HIO4) | M | cyclic periodate ester, fragmentation | | | beat `u5-diol-cleave`, drill `periodic-cleavage` | Not in the outline's alcohol topic; pathway node only. Included (owner, Q15). Chemist check |
| 5.23 | Thiolate SN2 (thiols and sulfides) | P | as 0.1 | | | beat `u5-thiols` | Not in the outline. Open (Q26) |

### 3.7 Unit 7, aldehydes and ketones

Every row marked "wheel" already has an RDKit-derived mechanism in
`aldehydesKetones.generated.ts`. Those are the cheapest to bring in.

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 7.1 | Grignard addition + workup | M | 2: C− attacks C=O, workup protonation | alkoxide | 1: σ C-Mg (shown as C− lp) → C; π C=O → O. 2: lp(O−) → H; σ O-H → O | `grignard-methyl`, wheel `grignard`, sandbox push exact | Repo draws `[CH3-]`; the reagent label says CH3MgBr (see draw-structures memory) |
| 7.2 | Grignard preparation (Mg insertion) | N | | | | none | Surface radical process |
| 7.3 | Organolithium addition | P | as 7.1 | | | none | |
| 7.4 | Acetylide addition | M | 3: deprotonate the alkyne (NaNH2), attack, workup | acetylide, alkoxide | | wheel `acetylide` | |
| 7.5 | Cyanohydrin formation | M | 2: CN− attacks, protonate | alkoxide | | `cyanohydrin`, wheel `cyanohydrin` | |
| 7.6 | Carbonation of a Grignard (CO2) | M | 2: attack CO2, workup | carboxylate | | none | |
| 7.7 | Hydride reduction (NaBH4, LiAlH4) | M | 2: H− attacks, protonate | alkoxide | lp(H−) beside the H → C | `hydride-reduction`, wheel, sandbox push exact | Hydride pair side by side (rule) |
| 7.8 | Wittig olefination | M | ylide: SN2 of PPh3 on RX, deprotonate; then [2+2] to oxaphosphetane, collapse | phosphonium, ylide (resonance), oxaphosphetane | | `seq-wittig` (2), wheel `wittig` | E/Z by ylide stabilisation is in the outline; the 3-D product shows it |
| 7.9 | Hydrate (gem diol), base and acid | M | base 2; acid 3 | alkoxide or oxocarbenium | | `seq-hydration` (2), wheel `hydrate` | Acid and base as condition switch (wheel already has it) |
| 7.10 | Hemiacetal formation | M | base 2 or acid 3: (protonate C=O), ROH attacks, proton transfer | oxonium | | `seq-hemiacetal` (2), wheel `hemiacetal` | Owner listed it (16 Dec 2026). In outline: `nucleophilic_addition_oxygen` |
| 7.11 | Acetal formation (excess ROH, H+) | M | 7: protonate, attack, deprotonate, protonate OH, lose water, attack, deprotonate | hemiacetal, oxocarbenium | | wheel `acetal` | Long; the strongest case for step-by-step |
| 7.12 | Cyclic acetal (diol) | P | as 7.11, second attack intramolecular | | | wheel `cyclic-acetal` | |
| 7.13 | Acetal hydrolysis (deprotection) | M | 7, the reverse sequence authored forward | | | none | Must be authored, not reversed playback |
| 7.14 | Lactol (intramolecular hemiacetal) | P | as 7.10 | | | Unit 13 `RingClosingPlayer` does this for sugars | |
| 7.15 | Imine formation (1° amine) | M | 6: attack, proton transfer to carbinolamine, protonate OH, lose water, iminium, deprotonate N | zwitterion, carbinolamine, iminium | | `imine-attack` (step 1), wheel `imine` | Outline: every proton transfer drawn |
| 7.16 | Enamine formation (2° amine) | M | 6: as 7.15 to the iminium, then deprotonate α-C; fork with 7.15 at the last step | iminium | | `enamine-attack` (step 1), wheel `enamine` | Outline's crux: "the split at the final deprotonation site". Fork |
| 7.17 | Imine hydrolysis | M | 6, authored forward | | | none | Outline: "run explicitly rather than asserted as the reverse" |
| 7.18 | Oxime and hydrazone | P | as 7.15 with NH2OH or H2NNH2 | | | wheel `wolff-kishner` (hydrazone part) | |
| 7.19 | Reductive amination | M | imine (7.15) then hydride on iminium | iminium | | `iminium-reduction` | Also Unit 10 |
| 7.20 | Re or Si face attack | P | a face choice inside 7.1 or 7.7, picked on the 3-D panel | | | stereo sandbox | Not a separate mechanism, see section 7.6 |
| 7.21 | Thioacetal then Raney Ni | M + N | thioacetal as 7.11; desulfurisation no arrows | | | wheel `thioacetal-raney` | Outline lists it in the carbonyl-to-methylene group |
| 7.22 | Aldehyde oxidation (H2CrO4) | P | as 5.10 | | | wheel `aldehyde-oxidation` | |
| 7.23 | Baeyer-Villiger | M | 3: peracid attacks, migration, lose carboxylate | Criegee intermediate | | wheel `baeyer-villiger` | Not in the outline. Included, data exists (Q15) |
| 7.24 | Cannizzaro | M | 3 | | | wheel `cannizzaro` | Not in the outline. Included, data exists (Q15) |

### 3.8 Unit 8, carboxylic acids and derivatives

The acyl substitution rows share one skeleton: attack to the tetrahedral intermediate, collapse
expels the leaving group, proton transfer. Acid catalysis adds a protonation at the front and a
deprotonation at the end.

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 8.1 | Carboxylic acid + base (salt, extraction) | M | 1 proton transfer | carboxylate (resonance) | | `proton-transfer` pattern, `res-acetate` | |
| 8.2 | Grignard + carboxylic acid (the failure case) | M | 1 proton transfer | | | `seq-grignard-acid` (1) | Outline: "why can this not be done" |
| 8.3 | Alpha halogenation of the acid (HVZ) | M | 5: acyl bromide by PBr3, enolise, brominate, exchange, hydrolysis | acyl bromide, enol | | `seq-halo-acid` (2) | Repo compressed |
| 8.4 | Decarboxylation of a β-keto or malonic acid | M | 2: cyclic 6-centre loss of CO2, tautomerise | enol | | `decarboxylation` | Pericyclic step |
| 8.5 | General acyl substitution | M | 2: attack, collapse | tetrahedral intermediate | | `seq-acyl` (2) | Template for 8.6 to 8.24 |
| 8.6 | Acid to acyl chloride (SOCl2) | M | 3 or 4 | chlorosulfite | | `seq-socl2` (3) | |
| 8.7 | Acid to anhydride | M | 2 | tetrahedral | | `seq-anhydride-make` (2) | |
| 8.8 | Acyl chloride + alcohol to ester | M | 3: attack, collapse, deprotonate | tetrahedral | | none | |
| 8.9 | Acyl chloride + amine to amide | M | 3 | tetrahedral | | drill `acidchloride-to-amide` | |
| 8.10 | Anhydride + amine | M | 3 | tetrahedral | | `seq-anhydride` (3) | |
| 8.11 | Fischer esterification | M | 6: protonate C=O, attack, proton transfer, lose water, deprotonate (plus a tautomer-like shuffle) | oxocarbenium, tetrahedral | | `seq-fischer` (3) | Repo compressed |
| 8.12 | Ester acidic hydrolysis | M | 6, authored forward | | | drill `ester-acidic-hydrolysis` | |
| 8.13 | Saponification | M | 3: attack, collapse, acid-base (irreversible) | tetrahedral, carboxylate | | `seq-sapon` (3) | |
| 8.14 | Transesterification | M | 2 (base) or 6 (acid) | tetrahedral | | `seq-transester` (2) | Owner listed it. The outline mentions it only as the failure from a base and ester mismatch (`alpha_alkylation`), not as a reaction taught for itself. Included (owner, Q15) |
| 8.15 | Amide hydrolysis (forcing) | M | 3 base or 6 acid | tetrahedral | | `seq-amide-hyd` (3) | |
| 8.16 | Nitrile formation | P | SN2 with CN− (0.1), or amide dehydration | | | drill `nitrile-formation` | Outline says "formation" without naming a route. SN2 with cyanide (Q11) |
| 8.17 | Nitrile hydrolysis, partial and full | M | about 5 to the amide, then 8.15 | imidic acid | | drill `nitrile-basic-hydrolysis` | |
| 8.18 | LiAlH4 on an ester | M | 4: hydride, collapse, second hydride, workup | aldehyde, alkoxide | | `seq-lialh4` (3) | |
| 8.19 | LiAlH4 on an amide | M | 4 | iminium | | `amide-iminium-reduction` (step 2 only) | |
| 8.20 | DIBAL-H to the aldehyde | M | 3: hydride at low T, stable tetrahedral, workup | | | `dibal-ester` | Outline: "the one equivalent low temperature case" |
| 8.21 | Two Grignards on an ester | M | 4 | ketone, alkoxide | | `seq-grignard-ester` (3) | |
| 8.22 | Gilman cuprate + acyl chloride to ketone | M | 2 | tetrahedral | | `seq-gilman` | Near-miss with 8.21 |
| 8.23 | Grignard + nitrile to ketone | M | 2 + hydrolysis of the imine (as 7.17) | imine salt | | `grignard-nitrile` (1) | |
| 8.24 | Nitrile reduction (LiAlH4) to amine | M | 4 | imine anion | | `nitrile-hydride` (1) | Also Unit 10 |
| 8.25 | DCC coupling | M | about 4 | O-acylisourea | | none | Outline lists DCC in an equivalence group only. Included (Q23). Chemist check |

### 3.9 Unit 9, enols and enolates

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 9.1 | Keto-enol tautomerism, acid and base | M | 2 each | enol or enolate (resonance) | | `seq-tautomer` (2), `res-enolate`, wheel `keto-enol` | |
| 9.2 | Kinetic vs thermodynamic enolate (LDA cold vs alkoxide) | M | 1, fork on which α-H | enolate | lp(N) → H; σ C-H → C=C | none | Fork graded by conditions |
| 9.3 | Alpha halogenation under acid (mono) | M | 3: enolise (2), attack X2 and deprotonate | enol, oxocarbenium | | `alpha-bromination` (from enolate), wheel `alpha-halogenation` | |
| 9.4 | Alpha halogenation under base and the haloform | M | enolate and X2 three times, OH− attacks, CX3− leaves, proton transfer | trihalo ketone, tetrahedral | | wheel `haloform` | Long; repetition is one taught step played three times, see section 5.5 (Draw it or Play it per round) |
| 9.5 | Aldol addition | M | 3: enolate, attack, protonate | enolate, alkoxide | | `seq-aldol` (2), wheel `aldol` | |
| 9.6 | Aldol condensation (E1cB) | M | 5: 9.5 then enolate again, OH− leaves | enolate | | `seq-condensation` (2), wheel `aldol-condensation` | |
| 9.7 | Crossed aldol | P | as 9.5 with a partner that has no α-H, or a preformed enolate | | | `seq-crossed-aldol` (2) | Owner asked it sit beside 9.5 and 9.6 |
| 9.8 | Intramolecular aldol | P | as 9.6, ring forming (5 or 6) | | | `intra-aldol` | |
| 9.9 | Claisen condensation | M | 5: enolate, attack, collapse expels RO−, RO− deprotonates the β-ketoester, workup | tetrahedral, stabilised enolate | | `seq-claisen` (2) | Repo compressed; the deprotonation is the driving force and must be drawn |
| 9.10 | Dieckmann condensation | P | as 9.9, intramolecular | | | `seq-dieckmann` (2) | Owner listed it. In outline |
| 9.11 | Crossed Claisen | P | as 9.9 with a non-enolisable ester partner | | | none | Owner listed it. In outline ("crossed Claisen and its control") |
| 9.12 | Enolate alkylation | M | 2: LDA forms the enolate, SN2 on RX | enolate | | `enolate-alkylation`, wheel `enolate-alkylation` | |
| 9.13 | Malonic ester synthesis | M | deprotonate, SN2, saponify both esters (8.13 x2), acidify, decarboxylate (8.4), tautomerise | enolate, diacid, enol | | `seq-malonic` (2) | Long chain of shared steps; offered as chapters (section 5.5). Owner asked it sit beside 9.14 |
| 9.14 | Acetoacetic ester synthesis | P | as 9.13, ends at the methyl ketone | | | none | Owner listed it. In outline |
| 9.15 | Stork enamine alkylation | P | 7.16, then SN2, then 7.17 | iminium | | `enamine-attack` (step 1) | Outline: "the enamine as a masked enol" |
| 9.16 | Michael addition | M | 3: enolate (1,3-dicarbonyl), 1,4 attack, protonate (tautomerise) | enolate, new enolate | | `michael-addition`, wheel none | Owner listed it. In outline (`conjugate_addition`) |
| 9.17 | Cuprate 1,4-addition | M | 2: 1,4 attack, workup | enolate | | `cuprate-conjugate`, `seq-gilman-enone` | |
| 9.18 | 1,2 addition to an enone (hard Nu) | M | 2 | alkoxide | | `grignard-12` | Fork with 9.17: "the nucleophile decides" |
| 9.19 | Robinson annulation | M | 9.16 then 9.8 (intramolecular aldol condensation): about 8 | Michael adduct, enolate | | `seq-robinson` (3) | Owner listed it. The outline describes it ("Michael then intramolecular aldol condensation, forming a new ring") without naming it |

### 3.10 Unit 10, amines and diazonium salts

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 10.1 | Amine as a base | M | 1 proton transfer | ammonium | | `proton-transfer` | |
| 10.2 | Direct alkylation and over-alkylation | M | SN2, deprotonate, repeated | ammonium | | none | Repetition as in section 5.5 |
| 10.3 | Reductive amination | P | 7.19 | | | `iminium-reduction` | |
| 10.4 | Gabriel (phthalimide) synthesis | M | deprotonate, SN2, release (hydrazine) | phthalimide anion | | lesson `u10` only | Release step is long; Draw it or Play it per round, as Q6 |
| 10.5 | Azide route | M + N | SN2 with N3−, then reduction (no arrows) | alkyl azide | | none | |
| 10.6 | Nitrile, amide and nitro reductions | P | 8.24, 8.19, 3.9 | | | as listed | |
| 10.7 | Hofmann rearrangement | M | 6: deprotonate amide, N-bromination, deprotonate, rearrange to isocyanate, water adds, lose CO2 | N-bromoamide, isocyanate, carbamic acid | | none | |
| 10.8 | Hofmann elimination | M | 3 SN2 methylations, Ag2O, E2 to the less substituted alkene | quaternary ammonium | | product regio in `reactions.generated.ts` (bulky base) | |
| 10.9 | Acylation of aniline (protection) | P | 8.9 | | | none | |
| 10.10 | Diazonium formation | M | 6: nitrosonium from HONO (2), N attacks NO+, proton shuffles, lose water | N-nitrosamine, diazohydroxide | | `diazonium-first` (step 1) | |
| 10.11 | Diazonium substitutions (CuCl, CuBr, CuCN, KI, HBF4 heat, H2O heat, H3PO2) | M or N | H2O heat: SN1-like loss of N2; Sandmeyer: single-electron, no two-electron arrows | aryl cation (H2O) | | `seq-diazo-sub` (2) | Outline: a selection list, never one group. Sandmeyer needs fishhooks (Q4, batch C8) |
| 10.12 | Azo coupling | M | 2: arene attacks N, deprotonate | arenium | | none | EAS skeleton |
| 10.13 | Curtius rearrangement | M | | | | lesson text only | Not in the outline. Out (Q15) |

### 3.11 Unit 11, phenols

| # | Reaction | Kind | Steps | Intermediates | Draws per step | In repo | Flag |
|---|---|---|---|---|---|---|---|
| 11.1 | Phenol deprotonation | M | 1 | phenoxide (resonance) | | none | Outline teaches phenols before EAS (D3) |
| 11.2 | Phenoxide Williamson | M | 2 | phenoxide | | `phenoxide-alkylation` | |
| 11.3 | Bromination of phenol, no Lewis acid | P | EAS skeleton three times | | | none | Pathway node, implied by "phenol as a strongly activated ring" |
| 11.4 | Kolbe-Schmitt | M | | | | none | Outline: optional and unexamined. Included (Q23). Chemist check |
| 11.5 | Reimer-Tiemann | M | | | | none | Outline: optional and unexamined. Included (Q23). Chemist check |
| 11.6 | Quinone and hydroquinone redox | N | | | | none | Outline: optional and unexamined. Included as a no-arrows row (Q23) |
| 11.7 | Claisen rearrangement (aryl allyl ether) | M | 1 concerted [3,3], tautomerise | dienone | | beat `u12-claisen` | Not in the outline (pericyclic, deferred except Diels-Alder) |

### 3.12 Outside the outline's scope

The outline defers pericyclic chemistry beyond Diels-Alder and the reference's topics 13 to 15
(section 8). The app has built some of it anyway: Unit 12 beats (Cope, Claisen, electrocyclic,
[2+2], [1,5]-H shift) and all of Unit 13 (hemiacetal ring closing, anomers, mutarotation,
glycosides, reduction to alditols, Kiliani-Fischer, Wohl, oxidation, osazone, periodic acid).
These are not in the inventory, and stay out of this queue (Q2).

### 3.13 Count

| Unit | Rows | M (full mechanism) | P (pointer) | N (no arrows) |
|---|---|---|---|---|
| 0, Orgo I carried | 14 | 13 (2 need fishhooks) | 0 | 1 |
| 1, dienes and Diels-Alder | 4 | 4 (1 needs fishhooks) | 0 | 0 |
| 3, EAS and side chains | 14 | 8 (1 needs single electrons) | 3 | 3 |
| 4, SNAr and benzyne | 2 | 2 | 0 | 0 |
| 5, alcohols, ethers, epoxides | 23 | 18 | 4 | 1 |
| 7, aldehydes and ketones | 24 | 17 | 6 | 1 |
| 8, acids and derivatives | 25 | 24 | 1 | 0 |
| 9, enols and enolates | 19 | 13 | 6 | 0 |
| 10, amines | 13 | 10 | 3 | 0 |
| 11, phenols | 7 | 5 | 1 | 1 |
| **Total** | **145** | **114** | **24** | **7** |

Rows with "M + N" or "M or N" count as M. Of the 145 rows, 73 point at trainer arrow data that
exists today (often only the first step), and 11 more have RDKit-derived arrows only in the
reaction wheel. 61 have no arrows anywhere. The split may move by a row or two when Phase 13
recounts (review N1).

"Compressed" means the table's step count is greater than the repo's. By that rule the
compressed sequences are `seq-sn1`, `seq-eas`, `seq-eas-br`, `seq-fc-acyl`, `seq-fischer`,
`seq-claisen`, `seq-malonic`, `seq-robinson`, `seq-halo-acid`, `seq-roh-hbr`,
`seq-sulfonation`, `seq-aldol`, `seq-condensation`, `seq-dieckmann`, `seq-wittig`,
`seq-lialh4`, `seq-grignard-ester` and `seq-crossed-aldol`, and the first-step-only reactions
are `imine-attack`, `enamine-attack`, `epoxide-acidic`, `alkene-protonation`, `grignard-methyl`
and `hydride-reduction`. Phase 8 regenerates all of them.

The owner's list of 16 Dec, checked: Michael addition (9.16), Robinson annulation (9.19,
described in the outline, not named), acetoacetic ester synthesis (9.14), crossed Claisen
(9.11), Dieckmann (9.10), transesterification (8.14, mentioned in the outline only as a side
reaction), hemiacetal formation (7.10). Malonic ester synthesis (9.13) and the aldol family
(9.5 to 9.8) sit beside them. All are in the outline except as flagged.

## 4. Entry points

Every way in opens the same screen at the same route, `#/app/sandbox/mechanism/<id>`.

| Way in | What the student taps | Opens in | Back goes to | In the slice |
|---|---|---|---|---|
| Sandbox list | the "Push arrows" mode link on the sandbox page, then a row | `setup` | the list | yes |
| "Push it" in reaction mode | Push it on a pair whose `push.kind` is `"mechanism"` | `setup` | the pair, `#/app/sandbox/react/<pair>` | yes |
| Lesson path | the trainer button on a node sheet (section 4.3) | `setup` | the path, through browser Back | yes, one node |
| Near-miss chip | "compare: E2" under the name chip | `setup` of the partner | the mechanism it came from | no, Phase 12 |

### 4.1 Route and parser

`routes.ts` today has `SandboxMode = "molecule" | "react"`, and its parser sends every other
second segment to molecule mode (`routes.ts:163-164, 269-271`). The change:

```ts
/** The sandbox's three modes: build one molecule, react two, or push a mechanism's arrows. */
export type SandboxMode = "molecule" | "react" | "mechanism";
const SANDBOX_MODES: ReadonlySet<string> = new Set<SandboxMode>(["molecule", "react", "mechanism"]);

if (head === "sandbox") {
  const named = parts[1] !== undefined && SANDBOX_MODES.has(parts[1]);
  const mode: SandboxMode = named ? (parts[1] as SandboxMode) : "molecule";
  return { kind: "sandbox", mode, id: named ? (parts[2] ?? null) : null };
}
```

Molecule and react routes parse exactly as before. `hrefForSandbox("mechanism", id)` needs no
change. `useDocumentTitle.ts:82` already titles every `app/sandbox/` path "Sandbox", so no new
row is needed. `SandboxPage.tsx` gains a third lazy branch, `mode === "mechanism"`, that loads
`MechanismMode.tsx`, and a third mode link beside Molecule and React.

| URL | Shows |
|---|---|
| `#/app/sandbox/mechanism` | the list (section 4.2) |
| `#/app/sandbox/mechanism/<known id>` | the screen, in `setup` |
| `#/app/sandbox/mechanism/<unknown id>` | the list, with the line "That reaction is not in the sandbox yet." above it |
| a known id whose data fails to load | the `failed` state: "This reaction did not load. Try again." with a Retry button and a link to the list |

### 4.2 The list

The slice's list is plain: one group per name (Sₙ2, Sₙ1, E1, E2), one row per entry with the
substrate and reagent written as a chemist writes them ("2-bromobutane + NaCN"), and a mark from
the progress record: a filled dot for done, a hollow dot for done with a level-3 hint, an eye for
watched. "Next reaction" on `allDone` opens the next row of the same group, then the first row of
the next group. N rows (no arrows), fishhook rows and locked rows arrive with the batches that
bring them (section 10.2); each gets its look then. The list does not search; SANDBOX.md's
reaction search stays in react mode, and its Push it button is the bridge.

### 4.3 The lesson-path button

On a node sheet whose node has a matching mechanism, a second button sits above Start (the
owner's "play lesson" button). It copies the Challenge card's pieces rather than adding new ones:

| Piece | Reused from | For the trainer button |
|---|---|---|
| Look | the resting card `ns-card ns-card--rest` with the enabled chip `ns-chip ns-card--go` and `ChevronGlyph` (`NodeSheet.tsx:303-365`) | the same classes, so it reads as the quieter second button |
| "No card at all" rule | `offersChallenge` from `SheetNode.noChallenge` (`nodeSheetModel.ts:72, 159-165, 239, 285`) | `SheetNode.mechanismId?: string` and a model flag `offersTrainer`; no button when there is no match |
| Handler | `onChallenge` through `mount.tsx:37, 102` | `onTrainer(node)`, which navigates to `hrefForSandbox("mechanism", node.mechanismId)` |
| Where the flag is set | `PathwayTab.tsx:492` sets the challenge flag | the same place sets `mechanismId` from the generated node map |
| Tests | `pathwaySheetContract.test.ts`, `nodeSheetModel.test.ts` | the button's contract pinned in both |

Its label is **Push the arrows**. "Challenge" already names the no-second-chances rerun, and
`challengesModel.ts` names an unrelated road of journal goals, so the word stays out of it.

Rules:

- The button is optional and never counts toward clearing the node.
- It sits in a new slot above Start. The Challenge card stays below Start. `challengeable()`
  (`src/game/beats/template.ts:682-706`) gives no Challenge card to lessons with a mechanism step,
  so most nodes with the trainer button will show one optional card. A node with both shows the
  trainer button above Start and Challenge below it.
- The match comes from data. Each mechanism entry lists `pathway_nodes`; the generator writes a
  node-to-mechanism map, and a test checks every node id exists in `src/game/demo/pathwayMap.ts`.
  A node lists at most one mechanism; with several candidates the entry author picks the one whose
  substrate the lesson uses.
- Paid gate: the four slice reactions are free. When a later gate covers other mechanisms, a
  gated button draws in the resting style with a one-line reason, the way a disabled Challenge
  card does, and the gate itself is enforced on the server (section 11.2).

In the slice one node gets the button: `u5-williamson` ("Williamson ether synthesis", "Alkoxide +
1° halide, SN2"), matched by the ninth slice entry, bromomethane with methoxide (section 9.1).
None of the four slice reactions has a node of its own on the path; the Orgo I nodes do not exist.

### 4.4 "Push it" hand-off

"Push it" in reaction mode navigates to the new route instead of mounting the trainer inline. In
`scripts/gen_sandbox_reactions.py`:

- `RxPush.kind` (`reactionTypes.ts`) gains `"mechanism"`.
- `PUSH_EXACT` rows for the slice's pairs point at mechanism ids: `bromomethane~hydroxide` sn2,
  `2-bromobutane~cyanide` sn2, `2-bromopropane~hydroxide` e2, `tert-butyl-bromide~water` sn1 and
  e1, `2-bromo-2-methylbutane~water` sn1 and e1, `2-bromo-2-methylbutane~methoxide` e2,
  `bromomethane~methoxide` sn2.
- `PUSH_FAMILY` for sn2, sn1, e1 and e2 points at the slice's simplest entry of that family.
- `PUSH_FIRST_STEP` is unchanged (its three ids are not in the slice).
- The water reagent's conditions line changes from "warm" to "25 °C", so the table and the Sₙ1
  entry agree (review B5).
- Regenerate with `python scripts/gen_sandbox_reactions.py`, then run
  `npx vitest run src/game/test/sandboxReactions.test.ts`.

`PushIt` (`ReactionMode.tsx:591-659`) keeps hosting `TrainerScreen` for the pushes that still
point at hand-authored ids, and is deleted when Phase 8 moves the last of them.

## 5. Interaction model

### 5.1 Screen layout

```
+----------------------------------------------------------------------+
|  [Sₙ1]  Nucleophilic substitution, unimolecular  step 1 of 3  [Hint]|   name chip, step count
+--------------------------------------------+-------------------------+
|                                            |                         |
|   starting material, lone pairs on every   |   product, 3-D,         |
|   heteroatom and charged atom, δ+/δ−       |   turnable              |
|                                            |   (ProductModels)       |
|   (draw canvas: TrainerCanvas)             |   "Where you are going" |
+--------------------------------------------+-------------------------+
|  step strip     [Watch steps so far]   [Give up]   [Check]           |
+----------------------------------------------------------------------+
```

On a phone (390 px wide) the 3-D product becomes a card above the canvas, collapsed to 96 px
high, tap to grow. The canvas keeps the width, because it holds the hit targets. The long name
must fit at 390 px; if it does not, it wraps to two lines under the chip.

### 5.2 Who owns what

| Job | Owner | Renders with |
|---|---|---|
| The flow (every state in 5.3) | `src/game/sandbox/MechanismMode.tsx`, driven by the pure reducer `src/game/sandbox/mechanismFlow.ts` with typed events | |
| Drawing one step, CHECK, the fork chooser, wrong-arrow feedback | `TrainerScreen` with new optional props (below), fed through the existing `questionFromSequence` | `TrainerCanvas` from the path's `sequence` |
| The step that just played, the look-back, the demo, the replay | `MechanismPlayer` with a step range | `SkeletalStep` from the path's `playback` |
| The 3-D product | `ProductModels`, moved out of `ReactionMode.tsx` into `src/game/sandbox/ProductModels.tsx` and exported | `SandboxModel3D` from the product table row named by `productRef` |

One renderer draws every animation, so `stepPlay` and replay look the same and share one clock.
TrainerScreen's own win tween (`WIN_TWEEN_MS`) does not run in the sandbox.

New optional props on `TrainerScreen` (existing callers pass none and do not change):

| Prop | Does |
|---|---|
| `curvedArrows?: boolean` | overrides `curvedArrowsFor(kind)`; the sandbox passes true |
| `onStepWon?: (step: number, routeId: string \| null) => void` | when present, a correct CHECK calls it instead of the win tween and CONTINUE; the host takes over |
| `hintLevel?: 0 \| 1 \| 2 \| 3` | painted through `TrainerCanvas` marks (5.3, `hint`) |
| `aside?: ReactNode` | the 3-D panel slot beside the canvas |
| `polar?: readonly PolarMark[]`, `polarMode?: "delta" \| "dipole"` | the polarity marks for this step, drawn by `TrainerCanvas` (section 7.3) |
| `recordMistakes?: boolean` | default true; the sandbox passes false, so sandbox misses do not reach the mistake journal (`TrainerScreen.tsx:430-449`) |

CHECK stays. The student draws the arrows they think the step needs and presses Check, as
everywhere else in the trainer. The draft's "graded on its own once the set is complete" is
dropped: it would need the screen to know the answer's arrow count, which gives part of it away.

### 5.3 States

The reducer's state, with `path` (the route id the student is on, the favoured one until a fork
is decided) and `watched` (steps played instead of drawn) carried alongside:

| State | What is on screen | Leaves to |
|---|---|---|
| `loading` | skeleton of the layout | `setup`, `failed` |
| `failed` | "This reaction did not load. Try again." Retry and a link to the list | `loading` |
| `setup` | Reactants and reagent, conditions over the arrow, product in 3-D, name chip. Lone pairs on every heteroatom and charged atom; δ marks per section 7.3. No yellow targets and no numbers yet | `demo(1)` the first time a problem has charges and Q19 reads "demo"; otherwise `drawing(1)`, on first touch or after 1 s |
| `demo(k)` | Only under the Q19 "demo" reading: step k's curved arrows play in the player, with the controls live; then the canvas returns to step k's start | `drawing(k)`, where the student redraws them |
| `drawing(k)` | Step k live in `TrainerScreen`. On a fork step the chooser opens first, as it does today. "k of n" in the header | `stepPlay(k)` on a won step, `hint`, `giveUpConfirm`, `lookBack` |
| `hint` | Hint ladder for this step: 1 lights the source atom, 2 lights source and sink and turns the target carbon yellow, 3 draws the arrows ghosted to trace. The level only rises | `drawing(k)` |
| `giveUpConfirm` | Sheet: "Show me the rest?" with Yes and No | Yes: `stepPlay(k)` and every later step marked watched. No: back to `drawing(k)` with the hint level kept |
| `stepPlay(k)` | The highlight phase, then step k's animation, in the player at the student's speed, with pause, rewind and scrub over steps 1 to k | `drawing(k+1)` when it ends or on Next; `allDone` after the last step |
| `lookBack` | From `drawing(k)`, "Watch steps so far" opens the player over steps 1 to k−1. The canvas keeps the student's unfinished arrows | `drawing(k)` on close |
| `allDone` | Product drawn flat on the left; strip complete; Play the reaction, Try again, Next reaction | `replay`, `setup`, the next entry |
| `replay` | The player over the whole path, from step 1 | `allDone` on close |

A fork step returns `onStepWon(k, routeId)`. When the chosen route is not the path the reducer is
on, the reducer switches `path` before `stepPlay(k)`, so the steps after the fork come from that
route (section 5.5). An unfavoured route drawn correctly is TrainerScreen's existing
`not_favoured` verdict: the sheet shows the cause and "Right arrows, but here the other route
wins: {favoured}." and the student chooses again. It never calls `onStepWon`.

Leaving mid-mechanism and coming back starts at `setup`; the slice does not resume mid-step.

The progress record (section 11.1) gets `done` when every step was drawn with hints below level
3, `helped` when any step used level 3, `watched` when any step was given up. The best status
ever reached is kept.

### 5.4 What counts as a correct arrow

An arrow is a source and a sink in chem-core's vocabulary (`createArrow` with `fromLonePair` or
`fromBond`, and `toAtom` or `toBondBetween`). A lone pair dropped on an atom maps to a
between-atoms sink, and a bond source needs the end handle (`arrowInference.ts:108-155`).

| Source | Sink | Example |
|---|---|---|
| lone pair on atom A | between A and B (forms A-B) | water's O pair to the cation |
| lone pair on atom A | bond A-B (raises its order) | alkoxide reforming C=O |
| bond A-B | atom A or B (heterolysis) | C-Br to Br |
| bond A-B | between B and C (forms B-C) | C-H bond to the C=C of an elimination |
| bond A-B | bond B-C | enolate π shift |

The owner said "negative to positive". The rule enforced is electron flow: the source must hold
the electrons and the sink must accept them. A reversed arrow already fails legality with
`arrow_source_has_no_electrons` (`legality.ts:280`), whose line the student sees.

Grading changes, because several drawings are right (review B4):

- **Equivalent atoms.** The generator writes an RDKit symmetry class per atom (canonical rank with
  ties kept, `Chem.CanonicalRankAtoms(m, breakTies=False)`, chirality included) on each step's
  start state. `equivalence.ts` uses those classes when the step carries them, in place of its
  identical-neighbour rule. Any of the nine H of the t-butyl cation, either water, and either
  methyl's H on 2-bromopropane then grade the same. Checked on 16 Dec: all nine H of the t-butyl
  cation share one class.
- **Other valid sets.** The solver returns every arrow set that explains a step. After merging
  sets that differ only by symmetry, any that remain are written as `accepted` sets on the step,
  and `gradeDrawing(step, drawn, accepted)` returns correct when the drawing equals the authored
  set or any accepted set. Other bases present, resonance contributors and the two directions of
  a cyclic set land here as the batches need them.
- **Which set animates.** When more than one set remains, the entry must name a rule from a
  closed list (`en_pivot`, the wheel's existing electronegativity rule, is the first). With no
  rule named, the generator stops. Sort order never picks.
- **Cap.** The solver's 1-to-4 arrow limit rises to 6, for mCPBA's five.

None of the nine slice steps has more than one set after merging (section 9.2), so the slice
ships the machinery with a test fixture and uses only the symmetry classes for real.

Touch targets stay as they are today: every lone pair is a target from the first frame, and the
44 pt floor applies on touch (`hitLayout.ts`).

### 5.5 Multi-step and branching mechanisms

- **Steps.** A path is an ordered list of steps, each with its own start and end state. Sₙ1 is
  three steps, so the cation sits on screen as its own state until the student pushes the next
  arrow.
- **Forks branch to sub-sequences.** A fork sits at the step where the routes part. Each route
  carries its own steps from there to its own end product, so the E1 route ends at the alkene
  and the Sₙ1 route goes on to its deprotonation. The generator writes one full path per route
  (the shared steps, then the route's own), and the fork on the shared step lists every route's
  first step, as `StepFork` does now. Each entry has its own conditions and exactly one favoured
  route under them, so `favouredRoute` and its registry test keep working unchanged.
- **Two products both favoured** (substituted benzyne, both enantiomers from a flat cation) are
  one state whose end carries a set of products, checked against the product table's full set of
  stereoisomers. Attack on either face is the same arrows in 2-D, so a racemate is a product set,
  not a fork. The slice avoids it: its Sₙ1 substrates give achiral alcohols. Phase 12 builds it.
- **Repeated steps** (three halogenations in the haloform, over-alkylation, the second hydride on
  an ester): each round offers "Draw it" or "Play it". A played round counts as drawn, since the
  student has already drawn that round once. Batch C4 builds it.
- **Long chains** (malonic ester, Robinson, acetal): chapter names group steps on the strip
  ("Enolate", "SN2", "Saponify", "Decarboxylate"). Data only; no unlocks.
- **Resonance** keeps the wheel's rule that a resonance form is never a step. Where a step lands
  on a species with resonance forms, the player draws the resonance arrows and morphs between the
  forms (Phase 10). The slice's cations have no resonance forms.

### 5.6 Keyboard

One table for the screen. Each key acts only inside the region that has focus, so the canvas and
the player never fight over a key. `MechanismTimeline`'s window-level listener
(`MechanismPlayer.tsx:223-239`) moves onto the player region; the wheel keeps its current keys.

| Key | Canvas has focus | Player has focus |
|---|---|---|
| Tab / Shift+Tab | into and out of the region | into and out of the region |
| Arrow keys | move between targets (atoms, lone pairs, bonds), nearest in that direction | Left / Right: previous or next step boundary |
| Enter or Space | pick the source; again on the sink commits (tap-tap uses the same model, through `selectTarget`) | Space: play or pause |
| Escape | drop the armed source (`clearSelection`) | close the player |
| Backspace | remove the last arrow of this step (`undo`) | |
| H | hint | |
| G | give up (opens the confirm) | |
| Home / End | | start or end of the playable range |

Every target has an accessible name from the data ("O3, two lone pairs", "bond C2 to Br").
Feedback lines go to an `aria-live="polite"` region, as `ReactionMode.tsx` does now. The fuller
video table (J and L, comma and full stop, digits, < and >) is Phase 12.

### 5.7 Reduced motion

From the phone's setting or the app's own switch (prop `reducedMotion`):

- the highlight phase and every wiggle, pull and ripple are off; colours and charges appear at
  once
- `stepPlay`, `demo` and replay become stills, one per step end, with Back and Next, as
  `MechanismTimeline` already does
- the 3-D product never turns on its own (already true of `SandboxModel3D`)

## 6. The player

### 6.1 One player

`MechanismPlayer` with its clock (`playerModel.ts`) plays every animation on this screen. It
gains a `range` prop (first and last step it may show), so `stepPlay(k)` and `lookBack` limit it
to finished steps and the student never scrubs ahead of what they have drawn.

| Opens as | Range | Starts at |
|---|---|---|
| `demo(k)` | step k only | step k's start |
| `stepPlay(k)` | steps 1 to k | step k's start |
| `lookBack` from `drawing(k)` | steps 1 to k−1 | step k−1's start |
| `replay` | every step of the path | step 1 |

### 6.2 Show and hide

| Input | Rule |
|---|---|
| Mouse | The bar and the speed pill show while paused. While playing they show when the pointer is in the stage's bottom 72 px or a control has focus |
| Touch | A tap on the stage shows or hides the bar and the speed pill together. While paused they stay shown |
| Keyboard | Focus on any control shows them |

The speed pill sits at the top right, as the owner asked. The finer timers (fade 2 s after the
pointer leaves) are Phase 12.

### 6.3 Scrubber, step ticks and the highlight phase

The clock is `playerModel.ts`: `t` in milliseconds over segments, each an animation (`ANIM_MS`
3200 at 1x) and a hold (`HOLD_MS` 800, `RESONANCE_HOLD_MS` 2600 when forms show).

- Step boundaries are tick marks on the track, with the step's short name on hover or focus.
- Dragging the thumb seeks continuously; Back and Next jump to the previous or next boundary.
- `Segment` gains `pre` (milliseconds, default 0) at the front of each segment. The wheel builds
  segments with `pre: 0`, so its timing does not move. The sandbox sets 600 ms. During `pre` the
  step's source atoms light in the lone-pair colour, the sink in the electron-poor colour and the
  target carbon in yellow; then the arrows draw and the atoms move, as `PHASE` in
  `skeletalScene.ts` already splits them. The reactive atoms come from the step's arrows, never
  from typing.

### 6.4 Speeds and the speed store

- `SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const` in `playerModel.ts` (Q12 keeps 2x).
  `Speed` stays typed from it.
- A new store `src/game/settings/playerSpeed.ts` follows `createArrowStyle`: key
  `blueberry.playerSpeed.v1`, value one of `SPEEDS` written as a string, default 1, anything else
  read as 1.
- The wheel's player reads the same store, so one choice holds everywhere.
- The speed label prints every value the same way ("0.25x", "1x"), replacing the special case
  for 0.5.

## 7. Visual layer

### 7.1 Lone pairs

- Drawn on every heteroatom and every charged atom from the first frame, all of an atom's pairs
  or none. Drawing them only on the atoms that react would point at the answer.
- Counted by RDKit: `lone_pairs` in the shared engine, (outer electrons − charge − bond order
  sum) / 2, from RDKit's periodic table. The engine stops on an odd or negative count.
- Metals: no lone pairs are drawn on a metal, and AlCl₃ is the drawn Lewis acid wherever the
  course allows it. This keeps FeBr₃ and Hg out of the electron count. Batch C1 decides how the
  mercurinium is drawn, then sends it to the chemist check.
- Two dots side by side, dark blue (`mechanismColors.lonePair`), using `pairDots`,
  `PAIR_DOT_HALF_GAP` and `PAIR_DOT_R` from `ringClosing.ts`. The hydride's pair sits beside the
  H like any other pair.

### 7.2 Formal charges

Circled + and −, as in `SkeletalStep.tsx` and the ring-closing player. Cation centres take the
`electronPoor` colour.

### 7.3 Partial charges and the dipole arrow

The drawing is ported, not new. `RingClosingPlayer.tsx:209-220` already draws δ+ in the
electron-poor colour and δ− in the ink, beside the atom at `CHARGE_OUT`. That code moves into
`src/game/render/polarityMarks.ts`, which both the ring-closing player and the sandbox call, and
the ring-closing tests stay green.

- Which bonds: polar bonds in the reacting region, meaning bonds with an atom no more than one
  bond from any atom an arrow of the mechanism touches. Marking only the bond that breaks would
  point at the answer.
- Direction and threshold: `PAULING` from the shared engine, the wheel's existing table
  (`gen_reaction_wheel.py:798`). Pauling values are a physical constant, not recalled chemistry.
  A difference of at least 0.4 is marked, so C-H is not, and C-Br (2.96 − 2.55 = 0.41) is.
- Data: `polar` per step, in chem-core atom ids: `{ bond, pos, neg }`.
- Modes, from the setting `blueberry.polarity.v1` (`"delta"` or `"dipole"`, default `"delta"`, in
  `src/game/settings/polarity.ts`, shown as a row beside the arrow style setting): δ+ and δ− in
  small italic beside the atoms, or the dipole arrow along the bond, head at the negative end,
  crossed tail at the positive end.

### 7.4 Charges are always coloured (Q19, answered 16 Dec: every problem with full or partial charges shows them coloured; the old "first time, show the arrows" reading is dropped)

A problem has charges when its start state has a formal charge or a δ mark. Every slice entry has
a δ on C-Br, so in practice this is the first mechanism a student opens on the device. The flag
is `blueberry.sandbox.firstCharges.v1`, `{ v: 1, at: <ms> }`, written when that first problem
reaches `allDone` or is left.

The owner's meaning is not settled, so the slice builds both readings behind one constant in
`src/game/sandbox/mechanismFlow.ts`:

```ts
/** Q19, pending: what the first problem with charges shows. One line to switch. */
export const FIRST_CHARGES_SHOW: "demo" | "dipole" = "demo";
```

- `"demo"`: that problem opens on `demo(1)`. Step 1's curved arrows play in the player, then the
  student redraws them in `drawing(1)`.
- `"dipole"`: that problem draws the dipole arrow instead of δ+/δ−, whatever the setting says;
  later problems follow the setting.

`mechanismFlow.test.ts` covers both values, so switching is the one line and nothing else.

### 7.5 Colour roles and what shows when

From `mechanismColors.ts`, no new values. Lone pairs dark blue, cations and electron-poor centres
orange red, target carbons yellow (deep gold in the light theme). Yellow targets appear only from
hint level 2, in `pre` before a step plays, and on replay; shown at setup they would give the
answer away. The count-first beat (numbers landing one by one) is Phase 12; until then numbers
appear with hint level 1 on the atoms the hint lights.

### 7.6 The 3-D product panel and stereo

`ProductModels`, moved to its own file, with the pair and outcome named by the entry's
`productRef`. It already has before and after, zoom and the racemate chips; its `marks` ring the
changed atoms at `allDone`. Spectators (Br⁻, water) are not shown in 3-D.

Sₙ2 inversion shows in the slice through the 3-D panel's before and after with R and S labels:
(R)-2-bromobutane in, (S)-2-methylbutanenitrile out, both from the product table. The flat
wedge-and-dash rule ("H on the dash, heteroatom on the wedge", with a fallback for quaternary
centres, ring centres and centres with two or no heteroatoms), the umbrella frames and Re or Si
face choice on the 3-D model (row 7.20) are Phase 12.

### 7.7 Reaction name chip

The chip shows the course's name (Sₙ1, E2, Friedel-Crafts acylation, Gattermann-Koch), with the
long name under it ("Nucleophilic substitution, unimolecular"). The name is data on the entry.
The near-miss chip ("compare: E2") is Phase 12.

## 8. Data model and pipeline

### 8.1 One shared engine

The wheel's section A2 moves out of `scripts/gen_reaction_wheel.py` into
`scripts/mech_engine.py`: `prepare`, `seal`, `combine`, `state_key`, `apply_step`, `graph`,
`lone_pairs`, `derive_arrows` (returning every set, section 5.4), `glide_layout`,
`resonance_for`, `PAULING`, and the `St` step class with its `kind`, `caption`, `smarts`, `add`,
`drop`, `ambiguous_ok`, `tautomer` and `en_pivot` fields. The wheel script imports it; there is no
second copy. The acceptance test for the move is that the wheel regenerates byte for byte.

From `seq_gen.py` only the TypeScript writer (`render`, `write` and their helpers) is taken.
Its hand table `VALENCE_E` and its hand-typed arrows are not used.

Conventions, all the wheel's:

- Every hydrogen is an explicit atom (`Chem.AddHs`), and each atom carries a `mapno` property
  set by `prepare` in input order. A step template's own atom maps are local to the template;
  `apply_step` carries `mapno` across.
- Each step is one grouped reaction SMARTS, `(A.B)>>(C.D)`. A template that matches two
  different results stops the script; a template that matches the same result through
  equivalent atoms does not.
- chem-core ids are minted from `mapno`: atom `a<n>`, bond `b<n>-<m>` with n < m, as the wheel
  writes them. The same atom keeps its id in every step.
- 2-D coordinates come from CoordGen per state, with each fragment fitted onto its place in the
  previous state (`glide_layout`). The writer turns them into `LayoutHints` for the trainer and
  `GenAtom.x`, `y` for the player.
- Each step's `identity` for chem-core: `elementaryStep` from the step's `kind`, `route` from the
  entry's family ("sn1", "e1"), `reactionCenters` from the atoms the arrows touch.

### 8.2 Authoring: one Python file per unit

`scripts/mech_u0.py`, and later `mech_u1.py` to `mech_u11.py`. Each entry:

```python
Mechanism(
    id="sn1-tert-butyl-bromide-water",
    name="Sₙ1",
    long_name="Nucleophilic substitution, unimolecular",
    unit=0,
    topic="carbocation_stability_and_rearrangement",
    start="CC(C)(C)Br.O.O",
    conditions="H₂O, 25 °C",
    product_ref=("tert-butyl-bromide~water", "sn1"),
    trunk=[St("ionisation", ..., IONISE)],
    fork=Fork(prompt=..., routes=[
        Route("capture", "Capture by water", "sn1", favoured=True, why=..., steps=[St(...ATTACK_W), deprotonate_oxonium(...)]),
        Route("e1", "Lose a proton, E1", "e1", favoured=False, cause="elimination_not_favoured_under_conditions",
              why=..., steps=[St(...E1_ANY)], product_ref=("tert-butyl-bromide~water", "e1")),
    ]),
    copy=Copy(title=..., brief=..., success_line=...),   # step briefs, hints and won lines sit on each St
    source_ref="OpenStax Organic Chemistry, 11.4",
    review="standard",                                     # "standard" | "unsure" | "chemist_checked"
    pathway_nodes=[],
    near_miss="e1-tert-butyl-bromide-water",
)
```

`St` gains three copy fields, `step_brief`, `hint` and `won_line`, next to its existing
`caption`. Arrows are never typed: the template says what changes and the solver says which
arrows did it.

### 8.3 Checks (any failure stops the script)

1. Every species sanitizes in RDKit.
2. Per step: same atoms by `mapno`, same H count, same total charge.
3. Arrow sets: after merging by symmetry, one set, or the entry names the rule that picks the
   animated set (section 5.4).
4. Every lone-pair count is whole and not negative (the engine's own check).
5. The last state of each route, maps and spectators removed, has the same constitution as the
   product table's outcome named by `product_ref`.
6. Stereo: the end state's CIP labels at sp³ centres equal the product table's (`centre.after`);
   for a product set, the sets are equal.
7. `source_ref` is present and names a section. Reading a textbook to check a mechanism carries
   no licence exposure (PROBLEM-SOURCES.md).
8. `review` is not `"unsure"` for any entry written to the shipped file.
9. Student strings pass the wheel's `text_ok`: no em dash, no " -- ", no "not X but Y" turn, and
   at most 150 characters.

`--check` runs everything and compares against the files on disk without writing them; it fails
when the generated files are stale. Two more checks run in vitest, because they need chem-core:

10. Every path grades its own authored arrows correct through the interaction store, the
    `playable.test.ts` pattern, with every path of every entry in `ALL_PLAYABLE` (not only the
    favoured one).
11. For every step, `wheelStepToMechanismStep(playback step)` (`wheelSteps.ts`) has the same
    arrows, charges and lone pairs as the `sequence` step. This pins the two shapes to each other.

### 8.4 Output

`src/game/sandbox/mechanisms/u0.generated.ts`, one file per unit, typed by
`src/game/sandbox/mechanismTypes.ts`:

```ts
export interface SandboxMechanism {
  readonly id: string;                    // "sn1-tert-butyl-bromide-water"
  readonly name: string;                  // the chip: "Sₙ1"
  readonly longName: string;
  readonly unit: number;
  readonly conditions: string;            // over the reaction arrow
  readonly productRef: { readonly pair: string; readonly family: Family }; // the 3-D panel and check 5
  readonly favouredPath: string;          // a key of `paths`
  readonly paths: Readonly<Record<string, MechanismPath>>;
  readonly pathwayNodes: readonly string[];
  readonly nearMiss?: string;
  readonly sourceRef: string;
  readonly review: { readonly state: "standard" | "chemist_checked"; readonly by?: string; readonly on?: string };
}

export interface MechanismPath {
  readonly productRef: { readonly pair: string; readonly family: Family };
  readonly sequence: TrainerSequence;     // drawing: TrainerScreen through questionFromSequence
  readonly playback: WheelMechanism;      // demo, stepPlay, lookBack, replay: MechanismPlayer
  readonly polar: readonly (readonly PolarMark[])[]; // one list per step, chem-core atom ids
  readonly chapters?: readonly { readonly name: string; readonly from: number }[];
}

export interface PolarMark { readonly bond: string; readonly pos: string; readonly neg: string; }
```

The draft's top-level `forks` list is gone; the fork lives on the shared step of each path's
`sequence`, where `TrainerScreen` already reads it. Resonance rides on `WheelStep.resonance` in
`playback`. `TrainerSequence` steps gain two optional fields, `accepted` (other correct arrow
sets) and `symmetry` (atom id to class), and `TrainerQuestionStep` in `question.ts` gains
`accepted`, copied by `questionFromSequence`. `QuestionKind` does not change.

### 8.5 Loading and the paid gate

`src/game/sandbox/mechanisms/index.ts` exports `MECHANISMS_U0` as a static import (the free
four) and one loader for everything else:

```ts
export function loadMechanisms(unit: number): Promise<readonly SandboxMechanism[]>;
```

Today it is `import()` of the unit's generated file. When the owner decides what is paid (Q14),
the same function becomes a fetch from a Supabase Edge Function or a storage bucket read under
RLS, so a gate can be enforced on the server without touching the screen. Free entries never go
through it.

### 8.6 Chemist check

`review` on every entry: `"standard"` for a textbook mechanism the author has checked against
`source_ref`, `"unsure"` for one the author is not sure of, `"chemist_checked"` once the owner's
chemist has signed it off (with who and when). Check 8 keeps unsure entries out of the shipped
files. Candidates for "unsure" now: rows 0.11, 0.12 (oxidation), 1.2, 3.1 (activation), 3.3,
3.7, 4.2, 5.4, 5.16, 5.21, 5.22, 8.3, 8.25, 10.7, 10.10, 11.4, 11.5. The slice's four textbook
mechanisms are `"standard"`.

### 8.7 Seeding from data sources

| Source | Licence | Use |
|---|---|---|
| mech-USPTO-31K (Figshare) | CC BY 4.0, verified 28 Sep 2026 | Real substrates and arrow source-sink pairs on atom maps. A cross-check of the solver's arrows on the same transformation class, and a pool of real substrates for "try another". Attribution line on the sandbox's about sheet. Review material, not finished content: the dataset's own paper reports 74 of 100 sampled mechanisms correct on expert review |
| Lowe USPTO corpus | CC0 | Substrates only |
| OpenStax Organic Chemistry | CC BY-NC-SA 4.0 | Check only (the `source_ref`), never copied |
| Xin Liu, Organic Chemistry II (Kwantlen) | Open, NC; permission email suggested in PROBLEM-SOURCES.md | Check only until permission |
| PMechDB, RMechDB | CC BY-NC-ND | Do not use, not even as a check that shapes data |
| The owner's course materials | private | Structure only, as the outline already does |
| `rxnmapper` | MIT | Atom-map a reaction a source gives unmapped |

## 9. The first slice: Sₙ2, Sₙ1, E1 and E2

These four share one substrate class (alkyl halides), the product table already has all four
families, and together they exercise every new piece: a one-step three-arrow step (E2), a cation
that holds (Sₙ1, E1), a fork that branches to different later steps (Sₙ1 vs E1), Zaitsev pinning
(E1 and E2 on 2-bromo-2-methylbutane), stereo (Sₙ2 inversion on 2-bromobutane) and equivalent
atoms (nine H on the t-butyl cation, six on 2-bromopropane, two waters).

### 9.1 Entries

| # | Entry id | Substrate | Reagent | Conditions | `product_ref` | Fork |
|---|---|---|---|---|---|---|
| 1 | `sn2-bromomethane-hydroxide` | bromomethane `CBr` | NaOH `[OH-]` | none | `bromomethane~hydroxide`, sn2 | |
| 2 | `sn2-2-bromobutane-cyanide` | (R)-2-bromobutane `C[C@@H](Br)CC` | NaCN `[C-]#N` | none | `2-bromobutane~cyanide`, sn2 (S product) | |
| 3 | `sn1-tert-butyl-bromide-water` | tert-butyl bromide `CC(C)(C)Br` | H₂O, two molecules `O.O` | H₂O, 25 °C | `tert-butyl-bromide~water`, sn1 | yes, Sₙ1 favoured |
| 4 | `sn1-2-bromo-2-methylbutane-water` | 2-bromo-2-methylbutane `CCC(C)(C)Br` | H₂O `O.O` | H₂O, 25 °C | `2-bromo-2-methylbutane~water`, sn1 | yes, Sₙ1 favoured |
| 5 | `e1-tert-butyl-bromide-water` | tert-butyl bromide | H₂O `O.O` | H₂O, heat | `tert-butyl-bromide~water`, e1 | yes, E1 favoured |
| 6 | `e1-2-bromo-2-methylbutane-water` | 2-bromo-2-methylbutane | H₂O `O.O` | H₂O, heat | `2-bromo-2-methylbutane~water`, e1 | yes, E1 favoured |
| 7 | `e2-2-bromopropane-hydroxide` | 2-bromopropane `CC(C)Br` | NaOH `[OH-]` | none | `2-bromopropane~hydroxide`, e2 | |
| 8 | `e2-2-bromo-2-methylbutane-methoxide` | 2-bromo-2-methylbutane | NaOCH₃ `C[O-]` | none | `2-bromo-2-methylbutane~methoxide`, e2 | |
| 9 | `sn2-bromomethane-methoxide` | bromomethane | NaOCH₃ `C[O-]` | none | `bromomethane~methoxide`, sn2 | none; `pathway_nodes=["u5-williamson"]` |

Choices behind the pairs:

- Every pair exists in `reactions.generated.ts` with the matching family as an outcome, so check
  5 has something to compare against.
- The 2° Sₙ2 uses cyanide. Hydroxide on a 2° halide is E2-main in `plan()`.
- Both Sₙ1 substrates give achiral alcohols, so the slice has no racemate and no "both hands"
  (section 5.5).
- E1 on a halide uses water and heat. Sulfuric acid and heat belong to alcohol dehydration
  (row 5.7).
- 2-bromo-2-methylbutane appears under Sₙ1, E1 and E2, so the student sees one substrate go three
  ways as the conditions change.
- Entry 9 exists to put the lesson-path button on a real node.

### 9.2 Step templates

All nine entries were run through the current wheel engine on 16 Dec 2026 (`prepare`,
`apply_step`, `derive_arrows` imported from `gen_reaction_wheel.py`). Every step matched, the
solver found exactly one arrow set per step, and every route's end contained the product table's
product. The arrow counts are what the solver found.

```python
IONISE   = "([CX4:1]-[Br:2])>>([C+:1].[Br-:2])"
ATTACK_W = "([C+:1].[#1:3]-[O+0;X2:4]-[#1:5])>>([C+0:1]-[O+:4](-[#1:3])-[#1:5])"
DEPROT   = deprotonate_oxonium()   # the wheel's: a second water takes H⁺ off the O⁺
E1_ANY   = "([C+:1]-[CX4:2]-[#1:3].[#1:5]-[O+0;X2:4]-[#1:6])>>([C+0:1]=[C:2].[#1:3]-[O+:4](-[#1:5])-[#1:6])"
E1_ZAI   = "([C+:1]-[CX4;$(C(-[#6])-[#6]):2]-[#1:3].[#1:5]-[O+0;X2:4]-[#1:6])>>([C+0:1]=[C:2].[#1:3]-[O+:4](-[#1:5])-[#1:6])"
SN2_ACH  = "([C-,O-:1].[CX4:2]-[Br:3])>>([*+0:1]-[C:2].[Br-:3])"
SN2_INV  = "([C-,O-:1].[CX4@:2]-[Br:3])>>([*+0:1]-[C@@:2].[Br-:3])"
E2_ANY   = "([O-:1].[#1:2]-[CX4:3]-[CX4:4]-[Br:5])>>([#1:2]-[O+0:1].[C:3]=[C:4].[Br-:5])"
E2_ZAI   = "([O-:1].[#1:2]-[CX4;$(C(-[#6])-[#6]):3]-[CX4:4]-[Br:5])>>([#1:2]-[O+0:1].[C:3]=[C:4].[Br-:5])"
```

| Entry | Path | Steps (arrows found) | End contains |
|---|---|---|---|
| 1 | single | `SN2_ACH` (2) | CO, Br⁻ |
| 2 | single | `SN2_INV` (2) | CC[C@H](C)C#N (the table's S product), Br⁻ |
| 3, 5 | capture | `IONISE` (1), `ATTACK_W` (1), `DEPROT` (2) | CC(C)(C)O, Br⁻, H₃O⁺ |
| 3, 5 | e1 | `IONISE` (1), `E1_ANY` (2) | C=C(C)C, Br⁻, H₃O⁺, H₂O |
| 4, 6 | capture | `IONISE` (1), `ATTACK_W` (1), `DEPROT` (2) | CCC(C)(C)O, Br⁻, H₃O⁺ |
| 4, 6 | e1 | `IONISE` (1), `E1_ZAI` (2) | CC=C(C)C, Br⁻, H₃O⁺, H₂O |
| 7 | single | `E2_ANY` (3) | C=CC, H₂O, Br⁻ |
| 8 | single | `E2_ZAI` (3) | CC=C(C)C, CH₃OH, Br⁻ |
| 9 | single | `SN2_ACH` (2) | COC, Br⁻ |

The draft's example SMARTS failed for three reasons, all fixed above: the templates were not
grouped, hydrogens were implicit so the deprotonation had no H to move, and there was one water,
so step 3 had no base.

### 9.3 Zaitsev pinning and geometry

On 2-bromo-2-methylbutane the β-carbons are two methyls and one CH₂. An unpinned template gives
two different alkenes, and `apply_step` stops; this was checked: `E1_ANY` on entry 6 stops with
"the step template gives 2 different results". The pin is in the template: the β-carbon must
carry a carbon of its own, `[CX4;$(C(-[#6])-[#6])]`. That selects the CH₂ and gives
2-methyl-2-butene, the more substituted alkene, which is the table's `regio: "zaitsev"` outcome.
On tert-butyl bromide and 2-bromopropane every β-H is equivalent, so the unpinned templates give
one result and the symmetry classes accept any of those H.

Anti-periplanar geometry is not checked in the slice, because neither E2 product depends on it
(2-methyl-2-butene and propene have no E or Z). It becomes a check in the batch that first
eliminates where E and Z both exist (2-bromobutane, ring halides).

### 9.4 Fork table

One fork shape, shared by entries 3 to 6, at step 2 (the cation).

| | Entries 3 and 4 (Sₙ1) | Entries 5 and 6 (E1) |
|---|---|---|
| `prompt` | Step 2 · The cation has two ways out. Which one does water take here? | same |
| `conditions` | H₂O, 25 °C, no added base | H₂O, heat |
| Route "capture" | label "Capture by water", favoured, why: "Water is a weak base and a willing nucleophile, and without heat it reaches the empty carbon faster than it takes a proton." | label "Capture by water", not favoured, cause `substitution_not_favoured_under_conditions`, why: "Water can still capture the cation, but heat favours losing a proton, which makes two particles from one." |
| Route "e1" | label "Lose a proton, E1", not favoured, cause `elimination_not_favoured_under_conditions`, why: "Losing a proton is a real exit, and the one heat pushes toward. Without heat, water captures faster than it takes a proton." | label "Lose a proton, E1", favoured, why: "Heat favours elimination, and water is base enough to take an H from a carbon next to the cation." |

Both causes exist in `packages/chem-core/src/causes.ts:119-120`. The Sₙ1 lines are
`SN1_FORK_WATER`'s (`sequences.ts:398-424`), reused.

### 9.5 Student copy

Every string passes check 9. `{n}` is the step count from the data.

| Entry | Field | Text |
|---|---|---|
| 1, 9 | title | Bromomethane and hydroxide · 1 step (9: Bromomethane and methoxide · 1 step) |
| 1, 9 | brief | Push the arrows for the one step that swaps bromine for oxygen. |
| 2 | title | 2-Bromobutane and cyanide · 1 step |
| 2 | brief | Push the arrows for the one step that swaps bromine for the nitrile carbon. |
| 1, 2, 9 | step 1 `step_brief` | Step 1 · Two arrows: the new bond forms as the old one breaks. |
| 1, 2, 9 | step 1 `hint` | Start from a lone pair on the nucleophile. |
| 1, 9 | `success_line` | One step, two arrows: the C–O bond forms as the C–Br bond breaks, and bromide leaves with the pair. |
| 2 | `success_line` | One step from the back side: the carbon turns inside out, so R goes in and S comes out. Turn the model to see it. |
| 3 to 6 | title | tert-Butyl bromide in water · {n} steps (4, 6: 2-Bromo-2-methylbutane in water · {n} steps) |
| 3 to 6 | brief | The bromide leaves on its own. Then decide what water does with the cation. |
| 3 to 6 | step 1 `step_brief` | Step 1 · Send the C–Br electrons onto bromine. |
| 3 to 6 | step 1 `hint` | Nothing attacks yet. The bond breaks on its own. |
| 3 to 6 | step 1 `won_line` | Bromine left with the pair. The cation waits for you. |
| capture | step 2 `step_brief` | Step 2 · Water's lone pair attacks the empty carbon. |
| capture | step 2 `hint` | The cation has no pair to give. Look for one on water. |
| capture | step 2 `won_line` | Water is on, and its oxygen now carries the plus. |
| capture | step 3 `step_brief` | Step 3 · A second water takes H⁺ off the O⁺. |
| capture | step 3 `hint` | Two arrows: one into the H, one from the O–H bond onto the oxygen. |
| capture | `success_line` | Ionise, capture, deprotonate: three steps, with the cation waiting between them. The last proton transfer gives the alcohol. |
| e1 | step 2 `step_brief` | Step 2 · Water takes an H from a carbon next to the cation. |
| e1 | step 2 `hint` | Two arrows: water's pair into the H, and the C–H bond into the new C=C. |
| e1, entry 5 | `success_line` | Ionise, then lose a proton next door: the C=C forms where the cation was. |
| e1, entry 6 | `success_line` | Water took the H from the CH₂, so the more substituted alkene forms (Zaitsev). |
| 7, 8 | title | 2-Bromopropane and hydroxide · 1 step (8: 2-Bromo-2-methylbutane and methoxide · 1 step) |
| 7, 8 | brief | Strong base, one step. Push all three arrows at once. |
| 7, 8 | step 1 `step_brief` | Step 1 · Three arrows, all in one step. |
| 7, 8 | step 1 `hint` | The base takes an H from a carbon next to the one holding bromine. |
| 7 | `success_line` | One step, three arrows: the H, the C=C and the bromide all move together. That is E2. |
| 8 | `success_line` | The base took the H from the CH₂, so the more substituted alkene forms (Zaitsev). |

The step 2 `step_brief` names the favoured route, so on a fork step it shows only after the win;
the fork's `prompt` shows while the fork is open, as `StepFork` documents.

### 9.6 Source references

| Entries | `source_ref` |
|---|---|
| 1, 2, 9 | OpenStax Organic Chemistry, 11.2 (the SN2 reaction) |
| 3, 4 | OpenStax Organic Chemistry, 11.4 (the SN1 reaction) |
| 5, 6 | OpenStax Organic Chemistry, 11.10 (the E1 reaction) |
| 7, 8 | OpenStax Organic Chemistry, 11.7 and 11.8 (Zaitsev's rule, the E2 reaction) |

The builder confirms each section number while reading it; check 7 only checks the field exists.

### 9.7 Out of the slice

Trimmed as the review asked, each to a named later phase: two products side by side, umbrella
frames from a 3-D path, the count-first beat, the wiggle, the pull, the ripple, the full video
shortcut table, the fine show and hide timers, flat wedges and dashes, the near-miss chip,
resonance animation, repeated-round playback and chapters.

## 10. Build plan

### 10.1 Slice phases

Each phase ends green on its own tests and leaves the app working.

| Phase | Work | Done when | Estimate |
|---|---|---|---|
| 1 Shared engine | Move section A2 into `scripts/mech_engine.py`; the wheel imports it; `derive_arrows` returns every set and takes a cap of 6 | rerunning `python scripts/gen_reaction_wheel.py` leaves `aldehydesKetones.generated.ts` unchanged (`git diff --exit-code` on it) | 1 day |
| 2 Generator | `scripts/gen_mechanisms.py` with checks 1 to 9 and `--check`; symmetry classes; both shapes through `seq_gen`'s writer; `scripts/mech_u0.py` with the nine entries of section 9 | `u0.generated.ts` written; `--check` clean | 2.5 days |
| 3 Grading | `accepted` and `symmetry` on sequence steps; `gradeDrawing` takes accepted sets; `equivalence.ts` uses symmetry classes; every path in `ALL_PLAYABLE` | `playable.test.ts` and the new `sandboxMechanisms.test.ts` green | 1 day |
| 4 Route and flow | Parser change; `SandboxPage` branch; `MechanismMode`, `mechanismFlow`, `MechanismList`, `mechanismProgress`; the six `TrainerScreen` props; path switch on fork; `ProductModels` moved | the route test and `mechanismFlow.test.ts` green; all nine entries playable end to end in dev | 3 days |
| 5 Player | `SPEEDS`; `playerSpeed.ts`; `range`; `Segment.pre` and the highlight phase; keys scoped to regions; show and hide | `mechanismPlayer.test.ts` extended and green; wheel unchanged | 1.5 days |
| 6 Polarity | `polarityMarks.ts` ported from the ring-closing player; dipole arrow; `polarity.ts` and its setting row; `FIRST_CHARGES_SHOW` with both readings | ring-closing tests still green; both readings covered | 1.5 days |
| 7 Hand-off and lesson button | `PUSH_EXACT`, `PUSH_FAMILY`, the water conditions line, regenerate; node sheet button; generated node map | `sandboxReactions.test.ts`, `nodeSheetModel.test.ts`, `pathwaySheetContract.test.ts` green | 1 day |
| **Slice** | | | **about 11.5 days** |

### 10.2 Later phases

Estimates for these come after the slice, from what the slice actually cost.

| Phase | Work | Review finding |
|---|---|---|
| 8 Migrate every student-facing mechanism | Regenerate every hand-authored reaction, sequence, fork and resonance set (30 reactions, 42 sequences, the three fork files, `RESONANCE_HUNT`), unit by unit, including `seq-benzyne` and `seq-pinacol`, whose arrows were typed through `seq_gen`. Each accepted unit moves its lessons to the generated ids and deletes the hand versions; old ids stay as aliases so captures and tests resolve. Until a mechanism is migrated it keeps the arrowless presentation. This replaces the draft's "on the owner's say-so" | B6, Q16 |
| 9 Curved arrows site-wide | After Phase 8: `curvedArrowsFor` returns true everywhere; `arrowPresentation`'s "dashed" becomes a dashed drag that rests as an arrow; the arrowless record path in `TrainerCanvas` (`recordFade`) goes; `arrowStyle.test.ts`, `pilotArrowStyleWiring.test.ts` and the pilot pins updated; the `seq-hydration` brief "No arrows drawn" rewritten; the overturned ruling recorded in `INHERITED-DECISIONS.md` | M1 |
| 10 Resonance | Resonance arrows always drawn; the player morphs between forms with `RESONANCE_HOLD_MS`; which contributor sits on the canvas; attacks drawn on any contributor accepted | M4, Q17 |
| 11 Kinetic vs thermodynamic gate | Forks graded by temperature (rows 1.1, 1.2, 7.16, 9.2, 9.17 and 9.18) open only after the student has cleared `u1-12v14`, `u1-kvt` and `u1-energy-diagram`, read from the same cleared-node record the path draws from. Before that, the fork plays both routes and links to `u1-kvt` | M5, Q20 |
| 12 Polish | Count-first beat, pull, ripple, wiggle, umbrella frames, flat wedge and dash with its fallbacks, skeletal drawing on `TrainerCanvas`, step strip pictures and watched marks, chapters, two products side by side, near-miss chip, Re/Si on the 3-D model, the full video key table, fine show and hide timers | M8, M21, N7, N8 |
| 13 Content batches C1 to C8 | The draft's batches B1 to B8, renamed C1 to C8 so they do not clash with the review's blocker ids. Each adds rows and any machinery its rows need (three-membered ring ions, chapters, repeated rounds, anti stereo, the two-favoured product set, fishhooks for C8) | M15, M21, M22, M25 |
| 14 Distractor feedback | The generator applies the common wrong next state per step (Sₙ2 on a 3° halide, attack before protonation, E2 where E1 runs) and stores it for `matchDistractor`, so those misses get their own line | M17 |
| 15 Paid gate | `loadMechanisms` becomes a server fetch for whatever the owner makes paid | M16, Q14 |

| Batch | Rows | New machinery |
|---|---|---|
| C1 Alkene additions | 0.6, 0.8 to 0.12, 1.1, 1.2, 5.14 | three-membered ring ions; metal drawing policy |
| C2 Carbonyl addition, from the wheel | 7.1 to 7.24 (wheel data exists for 16) | import wheel mechanisms into the new shape |
| C3 Acyl substitution | 8.1 to 8.25 | chapters for long chains |
| C4 Enolates | 9.1 to 9.19 (six wheel mechanisms exist) | repeated rounds, Draw it or Play it |
| C5 Alcohols, ethers, epoxides | 5.1 to 5.23 | anti stereo in 3-D |
| C6 EAS and SNAr | 3.1 to 3.14 (not 3.12, 3.14), 4.1, 4.2, 11.1 to 11.5 | two-favoured product set (benzyne) |
| C7 Amines and diazonium | 10.1 to 10.12 (not 10.11 Sandmeyer) | |
| C8 Radical and single-electron | 0.7, 0.13, 1.3, 3.12, 3.14, 10.11 Sandmeyer | fishhooks; chem-core already has `fromSingleElectron` and `electrons: 1` |
| Unplaced until C1 and C6 | 0.5 (rearrangement fork) goes with C1; 1.4 (Diels-Alder) with C1 | |

The order is the owner's to set. C2 is cheapest because the wheel did the work.

### 10.3 Files

New:

| File | Phase |
|---|---|
| `scripts/mech_engine.py` | 1 |
| `scripts/gen_mechanisms.py`, `scripts/mech_u0.py` | 2 |
| `src/game/sandbox/mechanismTypes.ts`, `src/game/sandbox/mechanisms/u0.generated.ts`, `src/game/sandbox/mechanisms/index.ts`, `src/game/sandbox/mechanisms/nodeMap.generated.ts` | 2 |
| `src/game/sandbox/MechanismMode.tsx`, `mechanismFlow.ts`, `MechanismList.tsx`, `mechanismProgress.ts`, `ProductModels.tsx` | 4 |
| `src/game/settings/playerSpeed.ts` | 5 |
| `src/game/render/polarityMarks.ts`, `src/game/settings/polarity.ts`, `src/game/settings/PolaritySetting.tsx` | 6 |
| Tests: `src/game/test/sandboxMechanisms.test.ts`, `mechanismFlow.test.ts`, `sandboxMechanismRoute.test.ts`, `playerSpeed.test.ts`, `mechanismKeys.test.ts`, `mechanismStills.test.ts`, `mechanismBudget.test.ts`, `polarityMarks.test.ts` | 3 to 7 |

Modified:

| File | Change | Phase |
|---|---|---|
| `scripts/gen_reaction_wheel.py` | imports the engine | 1 |
| `src/game/demo/sequences.ts` | `TrainerSequence` steps gain `accepted?` and `symmetry?` (type only) | 3 |
| `src/game/tabs/trainer/grade.ts`, `equivalence.ts`, `engine/question.ts` | accepted sets, symmetry classes, `TrainerQuestionStep.accepted` | 3 |
| `src/game/test/playable.test.ts` | every path in `ALL_PLAYABLE` | 3 |
| `src/game/app/routes.ts` | `SandboxMode` and the parser (section 4.1) | 4 |
| `src/game/sandbox/SandboxPage.tsx` | third lazy branch and mode link | 4 |
| `src/game/sandbox/ReactionMode.tsx` | `ProductModels` moved out; Push it navigates for `kind: "mechanism"` | 4, 7 |
| `src/game/tabs/trainer/engine/TrainerScreen.tsx`, `TrainerCanvas.tsx` | the six props; hint and polarity marks | 4, 6 |
| `src/game/cards/wheel/playerModel.ts`, `MechanismPlayer.tsx`, `skeletalScene.ts` | speeds, `range`, `pre`, scoped keys, speed label | 5 |
| `src/game/beats/mcq/RingClosingPlayer.tsx` | calls `polarityMarks.ts` | 6 |
| `src/game/tabs/me/MeTab.tsx` | the polarity setting row beside the arrow style row | 6 |
| `scripts/gen_sandbox_reactions.py`, `src/game/sandbox/reactionTypes.ts`, `reactions.generated.ts` | push targets, `RxPush.kind`, water conditions, regenerated | 7 |
| `src/game/pathway-sheet/NodeSheet.tsx`, `nodeSheetModel.ts`, `mount.tsx`, `src/game/tabs/pathway/PathwayTab.tsx` | the trainer button | 7 |
| `src/game/admin/TaskBoard.tsx` | card d116 moves as phases land | each |

### 10.4 Test plan

| Test file | Pins |
|---|---|
| `sandboxMechanisms.test.ts` | every path of every entry grades its own arrows correct; any symmetry-equivalent H or water grades correct; a fixture step with two sets accepts both; check 11 (both shapes agree); every `pathwayNodes` id exists in `pathwayMap.ts`; every `productRef` resolves in `REACTION_TABLE` |
| `playable.test.ts` | every path in `ALL_PLAYABLE`, not only favoured routes |
| `mechanismFlow.test.ts` | every transition of section 5.3; the path switch after an unfavoured-then-favoured fork; give up then No keeps the hint level; status `done`, `helped`, `watched`; `FIRST_CHARGES_SHOW` as `"demo"` and as `"dipole"` |
| `sandboxMechanismRoute.test.ts` | the four URLs of section 4.1; molecule and react routes unchanged |
| `mechanismPlayer.test.ts` (extended) | the clock at every speed; `range` limits seek; `pre` 0 leaves the wheel's segment times unchanged |
| `playerSpeed.test.ts` | store round trip, default 1, garbage reads as 1 |
| `mechanismKeys.test.ts` | the key table, with canvas and player each taking only their own keys |
| `mechanismStills.test.ts` | reduced motion: stills with Back and Next, no `pre` phase |
| `polarityMarks.test.ts` | the 0.4 threshold; C-Br marked, C-H not; delta and dipole output |
| `mechanismBudget.test.ts` | `u0.generated.ts` gzipped under 80 KB (vitest with `zlib.gzipSync`; there is no CI workflow to hold it) |
| `nodeSheetModel.test.ts`, `pathwaySheetContract.test.ts` | the button shows only with `mechanismId`; sits above Start; Challenge unchanged |
| `sandboxReactions.test.ts` | the new push targets resolve to mechanism ids |
| ring-closing tests (existing) | still green after the port |

### 10.5 Acceptance criteria for the slice

1. `python scripts/gen_mechanisms.py --check` passes, and rerunning
   `python scripts/gen_reaction_wheel.py` leaves its generated file unchanged.
2. All nine entries open at `#/app/sandbox/mechanism/<id>` and can be finished by drawing, with
   curved arrows staying on the canvas.
3. On entry 3, the cation holds on screen after step 1 until the student draws step 2.
4. On entry 3, choosing E1 and drawing it correctly gives the not-favoured line; choosing capture
   then plays through three steps. On entry 5 the same choices are graded the other way, and the
   E1 path ends at the alkene with no third step.
5. On entry 6, drawing the H from either methyl is graded wrong and from the CH₂ is graded right.
   On entry 5, an H from any of the three methyls is graded right.
6. During `stepPlay` and `lookBack` the student can pause, scrub back and change speed, and
   cannot scrub past the step they are on.
7. The speed pill offers 0.25x to 2x in seven steps, and the choice survives a reload and applies
   in the wheel.
8. δ+ and δ− show on C-Br at setup; the polarity setting swaps them for dipole arrows.
9. Changing `FIRST_CHARGES_SHOW` between `"demo"` and `"dipole"` is the only edit needed to
   switch readings, and both pass their tests.
10. The `u5-williamson` node sheet shows "Push the arrows" above Start, greyed in the resting
    style; it opens entry 9; finishing it does not clear the node.
11. "Push it" on any slice pair opens the matching entry.
12. Under reduced motion every animation on the screen is a set of stills.
13. `npm test` is green apart from the known red `bootLoader.test.ts`.

### 10.6 Rollout and rollback

The slice ships in one merge after Phase 7, because Phase 7 points live pushes at the new route.
Phases 1 to 6 can merge one by one: nothing links to the new route until Phase 7. Rollback is
reverting the Phase 7 commit, which restores the old `PUSH_EXACT` targets and removes the node
button; the route and screen stay but nothing links to them.

### 10.7 Failure handling

| Failure | What happens |
|---|---|
| A template, arrow set or product check fails in the generator | the script stops naming the entry and step, and writes nothing |
| Generated files are stale | `--check` fails |
| A unit's chunk fails to load | `failed` state with Retry (section 4.1) |
| Unknown id | the list with its one-line note |
| A `productRef` stops resolving after the product table is regenerated | `sandboxMechanisms.test.ts` fails; at runtime the 3-D panel hides and the screen works without it |
| Progress record unreadable | reset to empty (section 11.1) |

## 11. Storage, security and performance

### 11.1 Device storage

| Key | Value | On a bad read |
|---|---|---|
| `blueberry.sandbox.mech.v1` | `{ v: 1, byId: { [id]: { status: "done" \| "helped" \| "watched", at: <ms> } } }` | reset to `{ v: 1, byId: {} }` |
| `blueberry.sandbox.firstCharges.v1` | `{ v: 1, at: <ms> }` | treated as not seen |
| `blueberry.playerSpeed.v1` | one of `SPEEDS`, as a string | 1 |
| `blueberry.polarity.v1` | `"delta"` or `"dipole"` | `"delta"` |

No table, no RLS, no Edge Function. Syncing progress to the account is a separate design with the
table, policy and column GRANT named, as DESIGN-FIRST requires.

### 11.2 Access

The sandbox is not gated. Sₙ1, Sₙ2, E1 and E2 are free and ship in the static `MECHANISMS_U0`.
Everything else goes through `loadMechanisms`, the one function that becomes a server fetch if the
owner makes it paid (section 8.5). No paid gate ships in this design.

### 11.3 Performance

| Budget (`CLAUDE-blueberry-game.md`) | How this meets it |
|---|---|
| Game route initial payload 400 KB gzipped | Nothing in the game's first chunk. The sandbox is already lazy (`App.tsx`); the mechanism screen is a second lazy chunk inside it |
| Mechanism data | One generated file per unit. `u0` is nine entries; budget 80 KB gzipped per unit file, held by `mechanismBudget.test.ts`. Both shapes per path roughly doubles the size, which this test measures |
| 3-D | `SandboxModel3D` is SVG with no library; the panel mounts after the canvas paints, so first interaction is not blocked. `three` and `@react-three/fiber` stay out of this route |
| Ketcher | Not used on this screen |
| chem-core 150 KB gzipped ceiling | Unchanged until fishhooks land (C8); measure then |
| 60 fps during bond formation on Pixel 6a and iPhone 12 | One rAF clock, transforms only, no layout per frame (the wheel player's approach). Measured on both before the slice merges |
| Feedback under 100 ms | Grading is a set compare against at most a few accepted sets; legality is already sub-millisecond |
| Hit target 44 pt | `hitLayout.ts` floor, unchanged |

## 12. Owner decisions

Q numbers are stable; the inventory cites them. Status "Answered" means the owner said it on 16
Dec 2026; "Default" means he chose the draft's recommended default; "Pending" waits on him.

| # | Question | Decision | Status | Sections to update |
|---|---|---|---|---|
| Q1 | Curved arrows, given the old arrowless ruling? | No rule against curved arrows anywhere. Sandbox from the slice; the rest of the site in Phase 9, after Phase 8 regenerates its mechanisms | Answered | 2, 5.2, 10.2 |
| Q2 | Units 12 and 13 in this queue? | Not in this queue. Unit 13 ring closing later, since its film exists | Default | 1.3 |
| Q3 | δ+/δ−, the dipole arrow, or both? | δ+/δ− by default; dipole arrow as a setting | Answered | 7.3 |
| Q4 | Build fishhook arrows for radical reactions? | Yes, last (batch C8). Until then those rows show the product and the line "This reaction runs through radicals. Its arrows come in a later update." | Default | 10.2 |
| Q5 | "No arrows for this step" for demercuration, Raney Ni, Clemmensen, nitro reduction? | Yes, in the wheel's wording pattern | Default | rows 0.11, 3.9, 3.11, 7.21 |
| Q6 | Hydroboration's long oxidation: push all, or one round? | Push the addition and one oxidation round; each later round offers Draw it or Play it. Adjusted from the draft's "play by themselves" to fit Q18 | Default, adjusted | 5.5 |
| Q7 | Br₂ on a diene: bromonium or allylic cation? | Allylic cation, sharing HX's resonance and its 1,2/1,4 fork. Sent to the chemist check | Default | row 1.2, 8.6 |
| Q8 | Two products in fair amounts: show both in 3-D? | Yes, side by side, "Both products form". Built in Phase 12; the slice has none | Default | 5.5 |
| Q9 | SOCl₂ with pyridine: the outline's "activation with retention" describes the activation step at oxygen; the carbon then inverts by SN2. Teach inversion? | Yes, inversion with pyridine. The outline line is read as describing activation, so it stays | Default, reworded | row 5.4 |
| Q10 | PCC and Jones: mechanism or reagent level? | Mechanism for PCC and Jones; Swern, Dess-Martin and TEMPO stay reagent-level rows, which keeps them in the trainer as Q23 requires | Default | rows 5.9 to 5.11 |
| Q11 | "Nitriles: formation": SN2 with cyanide, amide dehydration, or both? | SN2 with cyanide (reuses SN2) | Default | row 8.16 |
| Q12 | Keep 2x beside the six speeds? | Yes, seven speeds, 0.25x to 2x | Default | 6.4 |
| Q13 | Partial charges by Pauling or by Gasteiger? | Pauling, the wheel's existing table | Default | 7.3 |
| Q14 | Free trainer or Pro beyond the slice? | Sₙ1, Sₙ2, E1 and E2 are free. The rest is decided later; `loadMechanisms` is the gate's path | Answered | 8.5, 11.2 |
| Q15 | The extras not, or barely, in the outline? | Included where data exists (Baeyer-Villiger, Cannizzaro, pinacol), plus transesterification and diol cleavage. Curtius out. Thiols: see Q26 | Answered | rows 5.22, 5.23, 7.23, 7.24, 8.14, 10.13 |
| Q16 | Replace compressed sequences in lessons too? | Yes, through Phase 8: every student-facing mechanism is regenerated, since arrows will show site-wide. Lessons keep the arrowless presentation until their unit is migrated | Default, replaced by the RDKit rule | 10.2 |
| Q17 | Resonance arrows? | Always shown, very clean, smooth animation | Answered | 5.5, 10.2 (Phase 10) |
| Q18 | Pause, rewind and scrub? | Yes, while working through the steps as well as on replay | Answered | 5.3, 6.1 |
| Q19 | "The first time a problem has charges, show the arrows": a demo of the curved arrows, or the dipole arrow shown by default on that problem? | Both built; `FIRST_CHARGES_SHOW` picks one | **Pending** | 7.4 |
| Q20 | Kinetic vs thermodynamic (1,2 vs 1,4) forks? | Build-up teaching first: the forks gate on the Unit 1 lessons | Answered | 10.2 (Phase 11) |
| Q21 | Mechanisms the author is unsure of? | Flagged `unsure`, kept out of the shipped files, and sent to the owner to check with a chemist | Answered | 8.6 |
| Q22 | Which extras? | See Q15 | Answered | |
| Q23 | Which outline reactions? | Every reaction in the outline is included. Rows that said "defer" or "leave out" now say included (5.11, 8.25, 11.4 to 11.6); the outline items the inventory missed join in Phase 13 | Answered | section 3, 10.2 |
| Q24 | Lesson-path entry? | A second, slightly greyed button above Start on nodes with a matching mechanism, labelled "Push the arrows" | Answered | 4.3 |
| Q25 | On fork entries the name chip and the 3-D product show which route wins. Hide them? | Keep both shown, since the owner asked for both on screen. Revisit if testing shows students reading the answer off them | Default (review M9) | 5.1, 7.6 |
| Q26 | Thiols (row 5.23): a beat exists but no arrow data | Open. It would reuse Sₙ2 with a thiolate, at almost no cost | Open | row 5.23 |

## 13. Risks and alternatives

### 13.1 Risks

| Risk | Mitigation |
|---|---|
| A valid but chemically wrong intermediate passes every check | `review` field and the chemist check (8.6); unsure entries never ship |
| The drawing canvas (ball-and-capsule) and the player (skeletal) look different on one screen | Accepted for the slice; skeletal drawing on `TrainerCanvas` is Phase 12. If the owner finds the switch jarring in testing, it moves into the slice |
| Generated files grow past the budget with both shapes per path | `mechanismBudget.test.ts`; if it fails, the player shape is derived at load from the trainer shape through a new adapter instead of shipped |
| Symmetry classes merge atoms that are diastereotopic (E and Z eliminations) | Ranks include chirality; the first batch with E and Z adds the geometry check (9.3) |
| The wheel's output changes when the engine moves | Phase 1's acceptance is a byte-for-byte regeneration |
| Students read the fork answer off the chip and the product | Q25; measured in owner testing |

### 13.2 Alternatives considered

| Choice | Picked | Not picked, and why |
|---|---|---|
| Where mechanisms come from | Generated from step templates, arrows derived by RDKit | Hand-authored chem-core constructors: breaks the RDKit rule once arrows show |
| Player data | The generator writes both shapes | An adapter from trainer shape to player shape: possible, kept as the fallback if size forces it |
| Screen | A new host (`MechanismMode`) wrapping `TrainerScreen` with optional props | A new screen around `TrainerCanvas` alone: would re-implement CHECK, the chooser, feedback and the berry |
| Player | Extend the wheel's `MechanismPlayer` | The ring-closing player (bound to its film format) or TrainerScreen's own tween (no scrubber) |
| 3-D | `SandboxModel3D` (SVG) through `ProductModels` | A 3-D library: too heavy for the route budget |
| Grading on completion vs CHECK | CHECK | Auto-grade once the set is complete: needs the answer's arrow count on screen |

## 14. Glossary

| Term | Meaning here |
|---|---|
| Sandbox trainer | This feature: the mechanism screen in the Sandbox |
| Trainer engine | The existing arrow-pushing code in `src/game/tabs/trainer/` |
| Wheel | The reaction wheel cards for aldehydes and ketones (`src/game/cards/wheel/`), whose generator derives arrows |
| Beat | One screen of a lesson |
| Drill | A practice family in `scripts/gen_reaction_drill.py` |
| Path (data) | One route through a mechanism, start to product; a mechanism with a fork has one path per route |
| Route (fork) | One way out of a fork. URLs are "routes" only in section 4.1 |
| Hold | The pause at the end of each step in the player (`HOLD_MS`) |
| Near-miss | A reaction with the same start that goes another way (Sₙ1 vs E1), linked from the chip |
| SMARTS | A pattern language for molecules; a reaction SMARTS says which bonds change in a step |
| CIP | The R and S labels on stereocentres |
| ETKDGv3, CoordGen | RDKit's 3-D and 2-D coordinate generators |
| `PUSH_EXACT` | The table in `gen_sandbox_reactions.py` that sends a reactant pair to a trainer mechanism |
| Compressed | An authored sequence with fewer steps than the course draws (section 3.13) |

Inventory id prefixes in section 3's "In repo" column: `seq-` is a sequence in `sequences.ts`;
`res-` a resonance set in `demo/resonance.ts`; `u<n>-` a lesson beat or pathway node; a bare id
(`sn2`, `e2`, `grignard-methyl`) a one-step reaction in `demo/reactions.ts`; "wheel" a mechanism
in `aldehydesKetones.generated.ts`; "drill" a family in `gen_reaction_drill.py`; "product
only" a family whose products RDKit makes with no arrows.

## 15. Review log

Findings this revision did not take as written:

| Finding | What was done instead |
|---|---|
| B2, "graded on its own once the arrow set is complete" | Dropped from the design; CHECK stays (section 5.2) |
| M9, hide the 3-D product on forks | Kept visible by default and recorded as Q25 |
| M25, move the inventory to a sibling file | Deferred to Phase 13; the inventory stays in section 3 for this revision |
| N8, Left and Right as ±1 s | Left and Right stay step jumps, as the wheel has them; finer seeking is Phase 12 |
| The review's "8-row" substrate table | Nine rows: the ninth puts the lesson-path button on a real node |
