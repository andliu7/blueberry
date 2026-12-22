# Goldfish Review Report

**Target:** `documentation/designs/sandbox-reaction-trainer.md` (lines 1-806, draft of 16 Dec 2026)

**Run:** 16 Dec 2026. Eight independent reviewers: zoom-out (simplicity and scope), design critic,
codebase details in two halves (A: sections 2, 4, 5, 6; B: sections 3, 7, 8, 9), implementation
readiness, comprehension, structural, style. Each read the spec cold and checked its claims against
the repo. Findings below are deduplicated and merged; the lens column names every reviewer that
raised one.

**Owner answers applied when judging** (given after the draft was written):

- No rule against curved arrows anywhere. The arrowless ruling is gone site-wide, not only in the sandbox.
- Resonance arrows are always shown, cleanly, with smooth animation.
- Students can pause, rewind and scrub, or draw the arrows themselves.
- The first time a problem has charges (even partial ones), show the arrows.
- Kinetic vs thermodynamic control (1,2 vs 1,4) needs build-up teaching first.
- Mechanisms the author is unsure of go to the owner, who checks them with a chemist.
- δ+/δ− by default, with the dipole arrow as a setting.
- SN1, SN2, E1 and E2 are free. The rest is decided later.
- Extras are included only where data exists, plus transesterification and diol cleavage.
- Everything in the course outline is included.
- The other 12 questions take the spec's defaults.
- Every structure and arrow shown to a student is derived with RDKit.

**Later owner input, also applied:** each reaction's trainer should be reachable from the lesson
path as well. On a lesson node with a matching mechanism, a second, slightly greyed button sits
above "play lesson", like Duolingo's optional challenge buttons. The Sandbox stays as the other way in.

## Summary

| Severity | Count |
|---|---|
| Blocker | 8 |
| Major | 27 |
| Nit | 14 (grouped) |

**Is the first slice (SN2, SN1, E1, E2) ready to build?** No, but it is close. The direction is
sound and most of the machinery exists. Sections 7 and 8.1 need a focused revision; no redesign is
needed. The blockers come down to four things:

- **No data path to the player.** The generated data and the replay player use different shapes,
  and nothing connects them.
- **The reuse claims are too optimistic.** "TrainerScreen as it is" and "one adapter case" do not
  hold up against the code.
- **The slice's own content is not written down.** Substrates, step SMARTS, the fork table and the
  student copy are all missing.
- **The owner's answers are not folded in.** Several defaults in the draft now contradict them.

Blockers 1 to 8 and Majors M1 to M5 must be fixed before the slice starts.

---

## Prioritized Findings (Blockers -> Major -> Nits)

### B1. The replay player cannot play the generated data - Severity: Blocker
* **Reviewer Lens:** `zoom-out`, `codebase-details A`, `implementation-readiness`
* **Affected Scope:** Lines 66, 503-511, 672-685, 726 (sections 2, 5.3, 7.2, 8.1)
* **Discrepancy Description**: `SandboxMechanism` carries only `sequence: TrainerSequence`, which is
  chem-core `MechanismStep`s plus `LayoutHints` (`src/game/demo/sequences.ts:37-63`). The player
  ("extend MechanismPlayer and playerModel") reads the wheel's own shape instead:
  `WheelMechanism` / `WheelStep`, built from `GenState`, `GenArrow` and `ResonanceForm`
  (`src/game/cards/wheel/types.ts:147-200`), via `skeletalScene.ts:41`. Nothing converts one into
  the other, so replay has no data.
* **Rationale & Recommendation**: Choose one of two options and write it into sections 5.3 and 7.2:
  (a) the generator emits both shapes, with a `playback: WheelMechanism` field on
  `SandboxMechanism`; or (b) a named pure adapter
  (`wheelFromSequence(seq): WheelMechanism`) in a named file, with a test. Also say which renderer
  owns which state: drawing, the step animation, and replay.

### B2. TrainerScreen does not do what sections 4.2 and 7.2 assume - Severity: Blocker
* **Reviewer Lens:** `codebase-details A`, `implementation-readiness`, `design`
* **Affected Scope:** Lines 383-394, 687, 725 (sections 4.2, 7.2, 8.1)
* **Discrepancy Description**:
  - **Grading.** `gradeDrawing` runs only when the student presses CHECK
    (`TrainerScreen.tsx:378-380`). "Incomplete" is what an early CHECK returns
    (`grade.ts:98-100`), and the step advances only on CONTINUE. The spec says grading happens on
    its own once the arrow set is complete, which nothing does today. `grade.ts` also returns
    `not_requested` at the first extra arrow; it does not wait for the set to finish.
  - **States.** `screenModel.ts:48` has only `"drawing" | "won"`. There is no setup beat, hint
    ladder, give-up, `allDone`, 3-D slot, speed or polarity layer.
  - **Adapter.** `QuestionKind` is a closed union (`question.ts:24`), and `TrainerQuestion` has no
    slots for name, 3-D product, polarity, near-miss or resonance. "One adapter case, with no other
    change" is false.
  - **State machine gaps.** Section 4.2 is missing the fork-choice state, a demo state, the look-back
    view, give-up then "No", leave and resume, a chunk that fails to load, and whether finishing
    after a level-3 hint counts.
* **Rationale & Recommendation**:
  - Name the component that owns the flow (for example `src/game/sandbox/MechanismMode.tsx`) and a
    pure reducer file (for example `mechanismFlow.ts`) with typed events.
  - Decide whether to wrap TrainerScreen with new props (`onGiveUp`, `hintLevel`, `aside`, `speed`,
    `polar`) or to build a new screen around `TrainerCanvas`. Say whether CHECK stays.
  - Cheapest honest path: return the inner `TrainerSequence` through the existing
    `questionFromSequence` (no change to `question.ts`) and pass the sandbox-only fields as props.
  - Re-estimate the "2 days" screen item.

### B3. The generator merge does not work as written, and half of it breaks the RDKit rule - Severity: Blocker
* **Reviewer Lens:** `zoom-out`, `codebase-details A`, `codebase-details B`, `implementation-readiness`, `design`
* **Affected Scope:** Lines 64, 553, 621-651 (sections 2, 6.1, 7.1)
* **Discrepancy Description**:
  - **The arrows in `seq_gen.py` are typed by hand.** `scripts/u4_benzyne_seq.py:47-58` lists every
    arrow and `:61-68` hand-types the coordinates. Section 2 calls these "RDKit-generated"; only
    `gen_reaction_wheel.py` (`derive_arrows`, line 802) derives arrows.
  - **`seq_gen` counts lone pairs from a hand table.** `VALENCE_E` (`seq_gen.py:19`) covers C, O, H,
    N, Cl and Br only. S, P, B, Hg, Al, Fe, Mg, I, F, Os and Cr would raise a KeyError.
  - **The two scripts use opposite conventions.** The wheel uses all-explicit H, a `mapno` property
    and grouped templates. `seq_gen` uses SMILES atom maps with only the moving H written out.
  - **The SN1 example in 7.1 fails in the engine it reuses.** `apply_step`
    (`gen_reaction_wheel.py:750-753`) needs grouped `(A.B)>>(C.D)` templates; the example is
    ungrouped. It also keeps H implicit, so the deprotonation step has no H to land on, and the
    start state has only one water, so there is no base for step 3.
* **Rationale & Recommendation**:
  - Move the wheel's section A2 (`apply_step`, `derive_arrows`, `glide_layout`, `resonance_for`,
    `PAULING`, the `St` helpers) into a shared module that the wheel and the new per-unit files both
    import. Do not keep a second copy.
  - Take only the TypeScript writer from `seq_gen`.
  - State the convention (the wheel's), how chem-core ids are minted from `mapno`, how CoordGen
    positions become `LayoutHints`, and how each step maps to `identity`
    (`elementaryStep`, `route`, `reactionCenters`).
  - Extend `Step` with `kind`, `add`, `drop`, `ambiguous_ok` and `en_pivot`.
  - Fix the section 2 row and add `seq-benzyne` and `seq-pinacol` to the migration list (see B6).

### B4. The arrow solver's "exactly one answer" rule fails for many inventory mechanisms - Severity: Blocker
* **Reviewer Lens:** `design`, `codebase-details B`
* **Affected Scope:** Rows 0.9-0.12, 1.4, 5.16, 5.21, plus sections 4.3 and 7.2 check 3
* **Discrepancy Description**:
  - **Ambiguous steps get an arbitrary pick.** `derive_arrows` accepts 1 to 4 arrows and stops when
    two sets fit, unless the step is `ambiguous_ok` or pericyclic. In that case it silently takes
    `sols[0]`, the first in sort order.
  - **Rows affected:**
    - Bromonium, mercurinium and halohydrin: two valid sets.
    - Hydroboration: a chemically wrong set also passes.
    - mCPBA: five arrows, over the cap.
    - Diels-Alder: clockwise and anticlockwise flow both fit, and a student drawing the other
      direction gets `not_requested`.
  - **Correct answers graded wrong.** Grading is multiset equality, so these are marked wrong:
    another base that is present, an equivalent H on a different methyl (`equivalence.ts` only
    merges identical-neighbour atoms), and an attack drawn on the other resonance contributor.
  - "No new grading code" (line 415) does not hold.
* **Rationale & Recommendation**:
  - The solver returns every fitting set. The generator writes them out as accepted alternatives,
    including each base present, each symmetric H by RDKit canonical rank, each contributor, and
    both cyclic directions.
  - The grader accepts any listed set.
  - Raise the 4-arrow cap.
  - Choose the canonical set for animation by a written chemical rule, never by sort order.
  - For the slice: E1 and E2 on the t-butyl cation and 2-bromobutane hit the equivalent-H case
    directly, so this is in scope now.

### B5. The fork model cannot express the slice's own SN1/E1 fork - Severity: Blocker
* **Reviewer Lens:** `design`, `codebase-details A`, `codebase-details B`, `implementation-readiness`, `zoom-out`
* **Affected Scope:** Rows 0.2, 0.4, 0.5; sections 4.5, 6.5, 8.1 (lines 440-444, 595, 716-731)
* **Discrepancy Description**:
  - **Routes cannot continue differently.** `ForkRoute` is one `MechanismStep`, and the later steps
    are shared by every route. SN1 continues to a deprotonation; E1 ends at the alkene. After a
    correct E1 choice, TrainerScreen would play a deprotonation of an oxonium that does not exist.
  - **Entering as "E1" is graded wrong.** `SN1_FORK_WATER` (`sequences.ts:398-424`) is
    "H2O, 0 to 25 °C, no added base" with E1 not favoured. `gen_sandbox_reactions.py` meanwhile
    calls water "warm".
  - **Exactly one favoured route.** `favouredRoute` throws unless exactly one route is favoured
    (`question.ts:80-85`, pinned by a registry test).
  - **"Both hands" contradicts B6.** The slice promises SN1 "both hands" and two 3-D products, but
    the two-favoured change is scheduled for batch B6. Check 6 (one set of CIP labels) fails on a
    racemate anyway. Top and bottom face attack are the same arrows in 2-D, so a racemate is not a
    fork at all.
  - **The flow is misdescribed.** The student picks a route in `ForkChooser` before drawing
    (`TrainerScreen.tsx:154-163`); the spec says the drawing is the choice.
* **Rationale & Recommendation**:
  - Redesign the fork as a branch to a sub-sequence, with each route carrying its own steps and end
    product.
  - Give each entry its own conditions (E1: H2SO4 and heat; SN1: water, cold).
  - Model a stereorandom step as one state whose end carries a set of products, checked against the
    product table's full set of stereoisomers.
  - For the slice, either use an achiral SN1 substrate and drop "both hands", or move the
    product-set change into the slice and estimate it.
  - Write out the fork table: prompt, conditions, routes, favoured route, cause, why lines.

### B6. Hand-authored mechanisms stay on screen, now with drawn arrows, against the RDKit rule - Severity: Blocker
* **Reviewer Lens:** `design`, `zoom-out`
* **Affected Scope:** Section 7.3 (lines 693-697), Q1, Q16
* **Discrepancy Description**:
  - Section 7.3 keeps the hand-authored mechanisms for lessons and the Train tab. That is 30
    reactions (not 29), 42 sequences (not 35), the forks and `RESONANCE_HUNT`.
  - They switch over only "on the owner's say-so", with no end state.
  - With the arrowless ruling gone site-wide, those hand-made arrows will now be drawn for students.
    That breaks the owner's hard rule, which covers every arrow shown, not only the sandbox.
* **Rationale & Recommendation**:
  - Make migration of every student-facing mechanism a requirement, with its own phase and estimate.
  - Each batch, once accepted, moves the lessons to the generated ids and deletes the hand versions.
    Keep old ids as aliases so captures and tests resolve.
  - Until a mechanism is migrated, it keeps the arrowless presentation.
  - Correct the counts.

### B7. The slice's actual content is not in the doc - Severity: Blocker
* **Reviewer Lens:** `implementation-readiness`, `design`
* **Affected Scope:** Lines 633-649, 716-731 (sections 7.1, 8.1)
* **Discrepancy Description**: "Four entries, two substrates each" names no substrates. Section 7.1
  says the step SMARTS are the content, since the arrows derive from them, yet none of the slice's
  SMARTS are written.
  - **Substrates.** The product table offers eight halides. The pairing matters: hydroxide on a 2°
    halide is E2-main in `plan()`, so a 2° SN2 should use cyanide.
  - **E2 Zaitsev pinning.** On 2-bromobutane, Zaitsev and Hofmann H give two results and
    `apply_step` stops. The doc does not say how the β-carbon is pinned, or whether anti-periplanar
    geometry is checked.
  - **Student copy.** There is no field for `stepBrief`, `wonLine`, `hint`, `successLine` or the
    fork `prompt`/`why`. Check 8 assumes they exist.
* **Rationale & Recommendation**:
  - Add an 8-row table: entry id, substrate, reagent, conditions, and the product-table key
    (`product_ref`) that check 5 compares against.
  - Write the grouped templates for SN2, SN1 (three steps, with a second water), E1 and E2.
  - Add the copy fields to the `Mechanism` schema.
  - Give the `source_ref` strings.

### B8. The owner's answers are not in the doc, and several defaults now contradict them - Severity: Blocker
* **Reviewer Lens:** `comprehension`, `structural`, `zoom-out`, `design`, `implementation-readiness`
* **Affected Scope:** Status (lines 3-5), section 10 (lines 776-797), and every "Q" pointer in the
  inventory and in sections 4.4, 4.5, 5.5 and 6.3
* **Discrepancy Description**:
  - **Q1.** "The rest of the trainer keeps the old ruling" contradicts "curved arrows everywhere".
  - **Resonance.** Section 4.5 says resonance is never a step and forms sit under the canvas, which
    conflicts with "resonance arrows always shown, smooth animation".
  - **Pause and scrub.** Section 5.1 opens the player only from `allDone` or `gaveUp`, which
    conflicts with "pause, rewind, scrub" during the step flow.
  - **Repeated rounds.** Q6 and section 4.5 auto-play repeated rounds at 2x, which conflicts with
    "or draw the arrows themselves".
  - **Scope.** Rows 8.25, 11.4-11.6 and 5.11 still say "defer" or "leave out", against "everything
    in the outline".
  - **Missing rules.** The "first time charges, show arrows" rule, the kinetic vs thermodynamic
    build-up and the chemist check have no home in the doc.
* **Rationale & Recommendation**:
  - Rename section 10 "Owner decisions". Use the columns # | Question | Decision | Status | Sections
    to update, keep the Q numbers stable, and add Q17 onward for the new answers.
  - Replace the one-line status with a labelled block: state, dates, the brainstorm waiver, review
    state and board card.
  - Carry each answer into the sections it changes (M1 to M6 below).

---

### M1. The site-wide arrow change is unplanned work - Severity: Major
* **Reviewer Lens:** `codebase-details A`, `design`, `implementation-readiness`, `zoom-out`
* **Affected Scope:** Lines 74-78, 423-429, Q1
* **Discrepancy Description**: The owner's answer touches all of these:
  - `curvedArrowsFor` (`question.ts:10-16`, `:100-102`).
  - `arrowPresentation` in `settings/arrowStyle.ts:4-26, 53-56`, where "dashed" means arrowless today.
  - `TrainerScreen.tsx:184-185, 667` and `TrainerCanvas.tsx:71-76, 147, 307`, where `recordFade`
    and the forming-bond record path become dead.
  - Tests: `arrowStyle.test.ts:34-46` and `pilotArrowStyleWiring.test.ts`.
  - Copy: the `seq-hydration` brief at `sequences.ts:5316`, "No arrows drawn".
  - The pilot gauntlet pins.
* **Rationale & Recommendation**: Make this its own phase, sequenced after B6. Arrows show on
  generated data first. Define what the "dashed" drag style means now (suggestion: a dashed drag
  that rests as an arrow in the student's chosen style). Record the overturned ruling in
  `INHERITED-DECISIONS.md`.

### M2. "Show the arrows the first time a problem has charges" is undefined - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`, `zoom-out`, `implementation-readiness`
* **Affected Scope:** Sections 4.2, 6.1, 6.3, 9
* **Discrepancy Description**: The doc does not define:
  - **"First time":** per student, per device or per mechanism.
  - **Whether δ counts as a charge.** If it does, nearly every problem qualifies.
  - **What "show the arrows" means:** a demo playthrough, pre-drawn arrows (hint level 3), or the
    dipole arrow.
  - **What follows:** whether the student then redraws them.
  - **Where it is stored.**
* **Rationale & Recommendation**: Ask the owner the one ambiguity: demo arrows or dipole arrow.
  Then add a `demo(k)` state (arrows animate, scrubbable, then `drawing(k)` asks for a redraw) with a
  stored first-seen flag per charge kind, under the `blueberry.sandbox.*` key family.

### M3. Pause, rewind and scrub are missing from the step flow - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`, `codebase-details A`
* **Affected Scope:** Sections 4.2 (`stepDone`), 4.5 (repeated steps), 5.1, 5.5
* **Discrepancy Description**:
  - Step animations during drawing have no controls.
  - They are drawn by TrainerCanvas's win tween (`WIN_TWEEN_MS = 1400`, `TrainerScreen.tsx:141-145`),
    not the player clock. "Speed also scales `stepDone`" therefore needs new wiring and a second
    renderer.
* **Rationale & Recommendation**:
  - Put the player controls on `stepDone` and `demo`, limited to finished steps.
  - Render `stepDone` with the same scene and clock as replay, so there is one renderer.
  - For repeated rounds, offer "Draw it" or "Play it" per round instead of an automatic 2x.

### M4. Resonance arrows and animation are not designed - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`, `zoom-out`, `codebase-details A`
* **Affected Scope:** Lines 451-452, 505; section 6
* **Discrepancy Description**:
  - Resonance forms appear "under the canvas" with no arrows.
  - `TrainerSequence` steps have no resonance field, although `WheelStep.resonance` and
    `ResonanceForm.arrows` exist (`wheel/types.ts:156`).
  - No rule says which contributor sits on the canvas, or whether an attack drawn on the other
    contributor is accepted (row 1.1 at C4 needs two arrows on the C2 form).
* **Rationale & Recommendation**:
  - The arrow data exists, so the work is animating `ResonancePanel` cleanly.
  - Specify the morph, its timing (`RESONANCE_HOLD_MS` 2600 exists) and when it plays.
  - Add the field to the data model.
  - Accept both contributors in grading (B4).

### M5. Kinetic vs thermodynamic forks have no build-up gate - Severity: Major
* **Reviewer Lens:** `design`, `zoom-out`, `comprehension`
* **Affected Scope:** Rows 1.1, 1.2, 7.16, 9.2, 9.17/9.18; section 4.5
* **Discrepancy Description**: The forks are graded by temperature, and the sandbox can be entered
  anywhere.
* **Rationale & Recommendation**: Do not build the teaching inside the sandbox. Gate these forks on
  the existing Unit 1 lessons that teach it (`src/game/content/u1/lessonExplainers.ts`,
  `stage-cd.ts`). Until the student has finished them, the fork plays both routes or links to the
  lesson. Name the gate and its progress source in the spec.

### M6. Owner-requested lesson-path entry point is missing - Severity: Major
* **Reviewer Lens:** `structural`, `synthesizer` (new owner input, checked against the code)
* **Affected Scope:** No section exists. Entry points are scattered across line 59 ("Push it"),
  section 5.1, section 6.7 (near-miss chip), section 4.5 (chapters) and line 724 (route).
* **Discrepancy Description**: The owner wants a second, slightly greyed button above "play lesson"
  on any lesson node with a matching mechanism, like Duolingo's optional challenge buttons. The spec
  has no lesson-path entry point, and no field linking a mechanism to a pathway node
  (`SandboxMechanism` has `unit` only).
* **What the earlier path-challenge attempt offers for reuse**: The earlier attempt is the
  **Challenge card on the node sheet**:
  - `src/game/pathway-sheet/NodeSheet.tsx:303-365`: the card markup.
  - `src/game/pathway-sheet/nodeSheetModel.ts:66-72, 159-165, 230-286`: the model.
  - `src/game/pathway-sheet/mount.tsx:37, 102`: handler plumbing.
  - `src/game/tabs/pathway/PathwayTab.tsx:492`: where the node flag is set.
  - `src/game/test/pathwaySheetContract.test.ts`: the contract test.

  Reusable as is:
  - **Card styles.** The resting card style (`ns-card ns-card--rest`, a flat card with a one-line
    reason) and the enabled chip (`ns-chip ns-card--go` with `ChevronGlyph`) are already the "second,
    quieter button" look. The greyed state should reuse them, not invent a new one.
  - **The "no card at all" rule.** `offersChallenge` / `SheetNode.noChallenge` means a node with no
    run draws no card. Copy it: an optional `SheetNode.mechanismId`, a model flag
    `offersTrainer`, and no card when there is no match.
  - **Handlers.** The `onChallenge` path through `mount.tsx` is the template for an
    `onTrainer(node)` that navigates with `hrefForSandbox("mechanism", id)`.
  - **Tests.** `pathwaySheetContract.test.ts` and `nodeSheetModel.test.ts` are where the new card's
    contract gets pinned.

  Not reusable: `src/game/tabs/pathway/challengesModel.ts` is a separate "Challenges road" of
  journal goals (ten right, five lessons). It is unrelated, apart from the name clash.

  Things to know:
  - The existing Challenge card sits **below** Start, so the new button needs a new slot **above**
    the practice card.
  - "Challenge" already names the no-second-chances rerun, so the new button needs its own label
    (for example "Push the arrows").
  - `challengeable()` (`src/game/beats/template.ts:682-706`) gives no Challenge card to lessons with
    a mechanism or resonance step, because the trainer engine reports a solve and never a miss.
    Those are exactly the nodes that would get the trainer button, so the sheet will not show two
    optional cards on them. Lessons without a mechanism step and with a matching mechanism could
    still show both; decide the order.
* **Rationale & Recommendation**:
  - Add an H2 "Entry points" before the interaction model. List each way in with its route, the
    state it opens in and its back target: Sandbox list, "Push it", lesson-node button, near-miss
    chip.
  - Add `pathwayNodes: string[]` to the `Mechanism` entry, or a generated node-to-mechanism map,
    validated against `src/game/demo/pathwayMap.ts`.
  - State that the button is optional and never counts toward clearing the node. Say whether it
    respects the later paid gate.
  - Add it to the slice for the Unit 0 nodes, or name the batch that first exposes it.

### M7. Existing code covers much of what is designed as new - Severity: Major
* **Reviewer Lens:** `zoom-out`, `codebase-details A`
* **Affected Scope:** Sections 4.4, 4.6, 5.4, 6.3, 6.5; line 727
* **Discrepancy Description**:
  - **Polarity and motion beats.** δ+/δ−, pull, ripple and the unstable-pair wiggle already exist
    in `src/game/beats/mcq/ringClosing.ts:12-24, 375-382` and are drawn in `RingClosingPlayer.tsx`
    (δ at line 209).
  - **Electronegativity.** `PAULING` (`gen_reaction_wheel.py:798`) and `EN` (`:1161`) exist.
  - **Tap-only and keyboard input.** Tap-tap, the keyboard path and Escape go through
    `packages/interaction/src/commands.ts` (`selectTarget`, `clearSelection`, `undo`,
    `setElectronCount`) and `machine.ts:226-231`.
  - **Fishhooks.** chem-core already has `fromSingleElectron` and `electrons: 1`.
  - **The 3-D panel.** `ReactionMode.tsx:511-574` `ProductModels` has before/after, zoom and
    racemate chips. Its `marks` prop can ring the changed atoms.
  - **Hosting.** `PushIt` (`ReactionMode.tsx:591-659`) already hosts TrainerScreen.
  - **Reduced motion.** `MechanismTimeline` already turns into stills under reduced motion.
* **Rationale & Recommendation**: Rewrite these items as ports and re-estimate the 2-day visual
  layer. Say whether the new screen replaces or extends `PushIt`, and which of the three replays
  survives (wheel, ring closing, TrainerScreen's own scrubber).

### M8. Rendering assumptions are wrong - Severity: Major
* **Reviewer Lens:** `codebase-details A`, `implementation-readiness`
* **Affected Scope:** Lines 358-375, 503-511, 603-606
* **Discrepancy Description**:
  - **Not skeletal.** `TrainerCanvas` draws ball-and-capsule atoms, not skeletal structures
    (`TrainerCanvas.tsx:60`, `skeletalScene.ts:7-11`). Skeletal drawing on the canvas is a renderer
    change, and it is required by the draw-structures rule.
  - **Step strip.** `StepStrip` has numbered nodes with no pictures, no "watched" state and no
    chapters.
  - **Shared timing.** `PHASE` lives in `skeletalScene.ts:44-59`, shared with the wheel, so a
    highlight phase at the front is new timing code.
  - **Stereo drawing.** `gen_stereo_set.build` gives one wedge per centre. "Both a wedge and a dash,
    H on the dash" is new code; extend it where `SandboxDrawing2D.tsx:4-5` already adds the H.
* **Rationale & Recommendation**: Mark each as a change with a named file. Choose between a `pre`
  field on `Segment` and a sandbox-only scene builder, so wheel timing does not shift.

### M9. The screen gives away the answer before the student draws - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`, `style`
* **Affected Scope:** Sections 4.1, 4.2 `setup`, 6.1, 6.3
* **Discrepancy Description**:
  - During setup the target carbons turn yellow, lone pairs appear only on reacting atoms, and δ
    appears only on the bond that breaks. Hint levels 1 and 2 become redundant.
  - The final 3-D product reveals the answer to every fork.
  - The lone-pair rule is stated three different ways (lines 382, 551, 727).
* **Rationale & Recommendation**:
  - Draw lone pairs on every heteroatom and charged atom, which also fits "all pairs or none".
  - Mark polarity on the polar bonds near the reacting region.
  - Show the yellow targets only after a hint or on replay.
  - On fork mechanisms, show all candidate products unlabelled, or hide the product until the fork
    resolves. Ask the owner, since this bends "3-D product on the right".

### M10. Transition metals crash the lone-pair count - Severity: Major
* **Reviewer Lens:** `design`, `codebase-details A`
* **Affected Scope:** Rows 3.1, 3.2, 0.11, 5.13, 5.21, 5.9, 5.10
* **Discrepancy Description**:
  - FeBr3 and FeBr4⁻ give odd counts, and Hg⁺ with three bonds gives a negative count, so the
    generator stops.
  - OsO4 passes, but its d electrons would be drawn as lone pairs.
* **Rationale & Recommendation**: Set a metal policy now: AlCl3 as the drawn Lewis acid where the
  course allows it, and no lone pairs drawn on metals. Decide how the mercurinium is drawn, then
  send it to the chemist check (M11).

### M11. Hand-typed intermediates are unchecked, and there is no chemist sign-off - Severity: Major
* **Reviewer Lens:** `design`, `zoom-out`, `comprehension`
* **Affected Scope:** Sections 7.1, 7.2 check 7
* **Discrepancy Description**: The arrows are derived, but from intermediates a person typed.
  Examples: which O is protonated, bromonium vs open cation, and how the formyl cation forms. A
  valid but wrong intermediate passes every check. The owner wants unsure mechanisms checked by a
  chemist.
* **Rationale & Recommendation**:
  - Add `review: unverified | chemist_checked` (who, when) to each entry, and have the build refuse
    to ship an unverified entry to students.
  - Candidates now: 0.11, 0.12 oxidation, 1.2, 3.1 activation, 3.3, 3.7, 4.2, 5.4, 5.16, 5.21,
    5.22, 8.3, 10.7, 10.10.
  - The slice's four textbook mechanisms should not need it.

### M12. Routing and hand-off changes are bigger than "small" - Severity: Major
* **Reviewer Lens:** `codebase-details A`, `codebase-details B`, `implementation-readiness`, `zoom-out`
* **Affected Scope:** Lines 687-689, 724
* **Discrepancy Description**:
  - `SandboxMode` is `"molecule" | "react"` (`routes.ts:163-164`), and the parser maps anything else
    to molecule (`:269-271`).
  - `RxPush.kind` is `"reaction" | "sequence"`, and `findQuestion` is synchronous while the
    generated data loads lazily.
  - `useDocumentTitle.ts:82` already titles `app/sandbox/`, so a new row is optional.
* **Rationale & Recommendation**:
  - Add `"mechanism"` to `SandboxMode`, the parser and `hrefForSandbox`.
  - Say what `#/app/sandbox/mechanism` shows with no id, and with an unknown id.
  - Add a SandboxPage lazy branch and a routes test.
  - Prefer navigating from "Push it" to the new route over a new push kind.
  - List the `PUSH_EXACT`, `PUSH_FAMILY` and `PUSH_FIRST_STEP` edits and the regenerate step.

### M13. Data model shape - Severity: Major
* **Reviewer Lens:** `codebase-details B`, `codebase-details A`, `implementation-readiness`
* **Affected Scope:** Lines 645, 672-685
* **Discrepancy Description**:
  - The top-level `forks: StepFork[]` duplicates the per-step `TrainerSequence.steps[i].fork`, and
    has no step index.
  - The Python `forks={}` lacks prompt, conditions, cause and why.
  - There is no resonance field and no playback field (B1).
  - `polar` does not say which id space it uses, or whether it applies per step.
  - `RxSpecies[]` should read `readonly RxSpecies[]` from `reactionTypes.ts:15`.
* **Rationale & Recommendation**: Drop the top-level `forks`. Make `polar` per step, in chem-core
  atom ids. Add `playback`, `resonance`, `pathwayNodes` and `review` (B1, M4, M6, M11).

### M14. Storage, speed and key bindings are unspecified or clash - Severity: Major
* **Reviewer Lens:** `implementation-readiness`, `codebase-details A`, `structural`
* **Affected Scope:** Sections 4.6, 5.5, 5.6, 9
* **Discrepancy Description**:
  - Only the progress key is given, with no value type.
  - The speed has no key, and `Speed` is typed from `SPEEDS`.
  - `MechanismTimeline` puts a window-level keydown on Space and the arrow keys, where the arrows
    mean previous and next step (`MechanismPlayer.tsx:223-239`). That clashes with section 5.6 (±1 s)
    and with the canvas cursor in section 4.6.
  - The speed label special-cases only 0.5.
  - Sandbox misses would silently go to the mistake journal (`TrainerScreen.tsx:430-449`).
* **Rationale & Recommendation**:
  - Define `blueberry.sandbox.mech.v1` as `{v:1, byId:{status, at}}`, reset on a parse failure.
  - Add `SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]` with a store in `settings/playerSpeed.ts`
    following the `createArrowStyle` pattern, and say whether the wheel inherits it.
  - Scope the key listeners to the focused region, and merge the two key tables into one, with a
    context column.
  - State the mistake-journal behaviour.

### M15. Scope does not match "everything in the outline" or the Q15 answer - Severity: Major
* **Reviewer Lens:** `design`, `zoom-out`, `comprehension`, `structural`
* **Affected Scope:** Rows 5.11, 5.23, 8.25, 10.13, 11.4-11.6; section 3.13; Q10, Q15
* **Discrepancy Description**:
  - **Still deferred, but in the outline.** DCC, Kolbe-Schmitt, Reimer-Tiemann and quinones.
  - **Unclear.** Whether Swern, Dess-Martin and TEMPO become full mechanisms or stay reagent-level.
  - **Missing outline items:**
    - The Zaitsev/Hofmann E2 fork (NaOH vs bulky base) and the same choice in dehydration.
    - Diels-Alder endo/exo and regiochemistry.
    - Birch regiochemistry.
    - The intramolecular cyclic imine.
    - "No reaction" cases (tertiary amine, epoxide plus water, HCl/HF on ethers).
    - Blocking-group and protecting-group sequences.
    - The reverse Re/Si task.
  - **No "no reaction" state** in section 4.2.
  - **Q15 now means:**
    - In: Baeyer-Villiger, Cannizzaro, pinacol (data exists), transesterification, diol cleavage.
    - Out: Curtius.
    - Needs a call: thiols (beat only).
* **Rationale & Recommendation**: Add the rows and a `noReaction` outcome. Recount section 3.13.
  Re-estimate batches B3, B6 and B8; B8 is no longer conditional.

### M16. Paid gate cannot be added to public chunks later - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`
* **Affected Scope:** Sections 8.3, 9; Q14
* **Discrepancy Description**: Mechanism data ships as public `import()` chunks. A later Pro gate
  could not be enforced server-side without re-architecting, and DESIGN-FIRST requires the gating
  mechanism to be named.
* **Rationale & Recommendation**: Keep SN1, SN2, E1 and E2 static and free. Load everything else
  through one loader interface that can later become an Edge Function or a storage fetch with RLS,
  and name that path now.

### M17. Wrong-arrow feedback is generic for the commonest mistakes - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`
* **Affected Scope:** Section 4.2 `wrong`, section 11
* **Discrepancy Description**: These all come back as a bare "not requested":
  - SN2 drawn on a 3° halide.
  - Attacking before protonating.
  - E2 drawn when E1 happens.

  The spec shows no example messages and does not define Tier 1 or Tier 2.
* **Rationale & Recommendation**: The generator also derives distractors per step, by applying the
  typical wrong next-state SMARTS and storing the result for `matchDistractor`. Show two or three
  real messages in the spec. Note that `arrow_source_has_no_electrons` (`legality.ts:280`) already
  covers the reversed arrow.

### M18. This design overrides SANDBOX.md without saying so - Severity: Major
* **Reviewer Lens:** `design`, `comprehension`, `structural`
* **Affected Scope:** Line 384; SANDBOX.md section 4b (lines 151-158)
* **Discrepancy Description**: SANDBOX.md section 4b says sandbox arrows run with "no right or
  wrong". This design grades them. Line 384 also cites "section 1" for no hearts or XP; that rule is
  in section 4b.
* **Rationale & Recommendation**: State that this design supersedes section 4b checkpoint one for
  the mechanism screen, and fix the citation.

### M19. No test plan, acceptance criteria, rollout, failure handling or file list - Severity: Major
* **Reviewer Lens:** `implementation-readiness`, `structural`, `codebase-details B`
* **Affected Scope:** Sections 8.1, 8.3 (line 758); the whole document
* **Discrepancy Description**:
  - **Tests.** Tests are one estimate row. `playable.test.ts` walks only favoured routes, and the
    new data must be added to `ALL_PLAYABLE`.
  - **Size check.** The "80 KB gzipped CI check" has no pattern to follow: there are no workflows
    and no size test.
  - **Failure handling.** Nothing covers a generator failure, a chunk that fails to load, or an
    unknown id.
  - **Rollout and rollback.** The `PUSH_EXACT` cut-over has no stated order or rollback.
* **Rationale & Recommendation**:
  - Add named test files: generated-data grading, routes, player speeds, the speed store, the flow
    reducer, the keyboard path, reduced-motion stills, and a vitest gzip budget test.
  - Add checkable acceptance criteria.
  - Add a `--check` mode for the generator.
  - Add a runtime fallback.
  - Add buildable phases: generator, route and flow, player, visual layer, hand-off, site-wide
    arrows.
  - Add the full new and modified file list.

### M20. Required spec sections are missing - Severity: Major
* **Reviewer Lens:** `structural`, `design`
* **Affected Scope:** The whole document
* **Discrepancy Description**: These sections are missing:
  - Alternatives considered (generated vs hand-authored; extend TrainerScreen vs a new screen; which
    player; SVG vs a 3-D library).
  - Risks and mitigations (they sit scattered in the Flag cells).
  - Goals and success metrics (completion vs give-up, hints per step).
  - The token-cost row DESIGN-FIRST asks for (zero model calls).
  - A brainstorm waiver.
  - A review log for findings that are rejected.

  Non-goals sit at the end.
* **Rationale & Recommendation**: Add these sections. Move Non-goals up beside the goals.

### M21. Estimates leave out the real work - Severity: Major
* **Reviewer Lens:** `design`, `zoom-out`
* **Affected Scope:** Section 8
* **Discrepancy Description**: The reviewers pull in opposite directions, and both are right.
  - **Too much in the slice.** Zoom-out finds it carries polish that does not prove the machinery:
    two products, umbrella frames built from a 3-D path, the count-first beat, wiggle, pull and
    ripple, the full shortcut table, and pixel-level show/hide timers. Trimmed, it is about 6-7 days.
  - **Missing from the estimates.** The design critic finds the solver rework (B4), the fork
    redesign (B5), the migration (B6), resonance (M4) and chemist turnaround are not counted.
    Batch B2 assumes the wheel data imports cleanly.
* **Rationale & Recommendation**: Trim the slice to what proves the machinery:
  - the shared engine;
  - `mech_u0` with named substrates;
  - the playback path;
  - the flow screen with the 3-D panel;
  - speeds, scrub and step ticks;
  - δ+/δ− ported;
  - tests.

  Add the solver and fork work to it. Re-estimate the batches after the slice, not now.

### M22. Inventory accuracy - Severity: Major
* **Reviewer Lens:** `codebase-details B`, `codebase-details A`
* **Affected Scope:** Section 3, lines 59, 63, 175, 340-344, 741
* **Discrepancy Description**:
  - **The compressed list is incomplete.** Missing: `seq-roh-hbr`, `seq-sulfonation`, `seq-aldol`,
    `seq-condensation`, `seq-dieckmann`, `seq-wittig`, `seq-lialh4`, `seq-grignard-ester`,
    `seq-crossed-aldol`, plus the first-step-only `imine-attack`, `enamine-attack`,
    `epoxide-acidic`, `alkene-protonation`, `grignard-methyl` and `hydride-reduction`.
  - **The "Push it" description is incomplete.** It has 8 distinct targets (not 9 pairs), and
    `PUSH_FAMILY` and `PUSH_FIRST_STEP` are not mentioned.
  - **Wrong attributions.** Drill `alcohol-to-halide` is HBr, not SOCl2 (row 5.4). There is no
    nitro-reduction drill (row 3.9). `nbs-allylic` is a drill family, not a sandbox family.
  - **Wheel counts.** Unit 7 has 16 wheel rows, not 18. Six more wheel mechanisms sit in Unit 9 and
    should credit batch B4.
  - **Available checks not cited.** Many drill families that check 5 could use are not cited.
* **Rationale & Recommendation**: Define "compressed" as "table step count greater than repo step
  count" and list every compressed id. Fix the attributions and counts.

### M23. Reaction list and student-facing flow undescribed - Severity: Major
* **Reviewer Lens:** `comprehension`
* **Affected Scope:** Sections 1, 4.2, 8.3
* **Discrepancy Description**: "I pick a reaction" has no list design. The doc does not cover:
  - grouping;
  - how N, P and fishhook rows look;
  - locked state;
  - finished and watched marks;
  - what "Next reaction" picks;
  - how the list relates to SANDBOX.md's reaction search.
* **Rationale & Recommendation**: Add this to the new "Entry points" section (M6).

### M24. Readability for the owner - Severity: Major
* **Reviewer Lens:** `comprehension`, `style`
* **Affected Scope:** The whole document
* **Discrepancy Description**:
  - **Undefined terms:** wheel, beat (three meanings), near-miss, drill, wrong flask, Tier 1/2,
    PUSH_EXACT, SMARTS, CIP, ETKDGv3, CoordGen, both papers.
  - **Overloaded terms:** "trainer" (engine vs feature), "route" (fork branch vs URL), "hold".
  - **Unexplained ids.** The inventory's ids are explained nowhere; section 2 lists files, not ids.
  - **References a reader cannot open:** memories, the "coordinator", outline D3/D6.
  - **A paraphrase in quote marks.** Section 0 is a blockquote of a paraphrase, yet later lines
    quote it as the owner's words.
* **Rationale & Recommendation**:
  - Add a short glossary.
  - Name the feature "sandbox trainer" and the code "trainer engine".
  - Add an id-prefix legend.
  - Quote the rulings with dates.
  - Paste the owner's message word for word, or drop the quote marks.

### M25. Inventory layout and batch coverage - Severity: Major
* **Reviewer Lens:** `structural`
* **Affected Scope:** Lines 83-350, 738-748
* **Discrepancy Description**:
  - The inventory is a third of the document, and it is living data.
  - Kind codes are used but not defined: M*, M + N, M + M, M or N.
  - "In repo" labels are not defined.
  - The "Draws per step" column is mostly blank from row 3.8 onward.
  - Row 1.4 and row 0.5 are in no batch. Rows 3.12, 3.14 and 10.11 are in two batches.
  - Row ids collide with section numbers (row 5.4 vs section 5.4).
* **Rationale & Recommendation**:
  - Move sections 3.2-3.11 to an appendix or a sibling `.inventory.md`, with a Batch column.
  - Define every code.
  - Prefix row ids ("row 5.4").
  - Keep the legend, the count and the flags in the body.

### M26. Student strings that do not match behaviour - Severity: Major
* **Reviewer Lens:** `style`
* **Affected Scope:** Lines 387, 440, 446, 614
* **Discrepancy Description**:
  - "Show me the whole thing?" opens from the current step, not the start.
  - "Right mechanism, wrong flask" is wrong for forks decided by the substrate or the nucleophile.
  - "Same again, twice" is the wrong count for the ester hydride.
  - "Substitution, unimolecular" drops "nucleophilic".
* **Rationale & Recommendation**:
  - "Show me the rest?"
  - "Right arrows, but here the other route wins: {favoured}."
  - "Same halogenation, {n} more times", with n from the data.
  - "Nucleophilic substitution, unimolecular", checked to fit at 390 px.

### M27. Chapters with unlocks are over-built - Severity: Major
* **Reviewer Lens:** `zoom-out`
* **Affected Scope:** Section 4.5 "Long chains"
* **Discrepancy Description**: "Start at any chapter boundary once finished elsewhere" needs
  progress tracking across mechanisms and an unlock model.
* **Rationale & Recommendation**: Make chapters group labels on the strip (data only). Drop the
  unlock. Move repeated-step playback to batch B4.

---

### Nits (grouped)

- **N1. Count typo** (line 342). "Many of the 64" should read 73. Recount the split as 74 / 10 / 61
  or state the rule used. (`codebase-details B`, `structural`, `style`, `comprehension`)
- **N2. Wrong cross-references.**
  - "4.6" at lines 270, 278 and 291 should be section 4.5.
  - Q8 at line 190 and Q6 at line 293 do not match their questions.
  - Q15 and Q16 are not cited at their rows.

  (`structural`, `style`, `comprehension`)
- **N3. "Draws per step" errors.**
  - Row 3.1: Fe has no lone pair, and σ Fe-Br is missing.
  - Row 3.3: σ bonds are missing.
  - Row 3.6: π C≡O⁺ is missing.
  - Row 9.2: π C=O is missing.
  - Row 7.15: the step count is off.
  - The notation is mixed; pick one form for a forming π bond and always name the giver.

  (`design`, `style`)
- **N4. Sink mapping.** chem-core forms bonds via `toBondBetween`. A lone pair dropped on an atom
  maps to a between-atoms sink, and a bond source needs the end handle
  (`arrowInference.ts:108-155`). (`codebase-details A`, `design`, `implementation-readiness`)
- **N5. Touch-target rule.** The rule in section 4.3 reverses current behaviour: all lone pairs are
  targets from the first frame today, and the 44 pt floor applies on touch only.
  (`codebase-details A`, `design`)
- **N6. Q9 wording.** Q9 may misread the outline. "Activation with retention" describes the
  activation step. Reword the question rather than "correct the outline". (`design`)
- **N7. Wedge rule fallback.** "H on the dash, heteroatom on the wedge" needs a fallback for
  quaternary centres, ring centres, centres with two heteroatoms, and centres with none. (`design`)
- **N8. Player detail.**
  - Left/Right is described as "1 s (one hold)", but a hold is 800 ms.
  - The hidden top-right speed toggle has no affordance on touch.
  - Section 5.2 reads close to the opposite of the owner's "shows while playing".

  (`design`, `comprehension`, `style`)
- **N9. Check 4 description.** Check 4 calls `playable.test.ts` a legality check; it actually grades
  the authored arrows correct through the interaction store. (`codebase-details B`)
- **N10. Check 8 description.** List `text_ok`'s actual rules: em dash, " -- ", "not X but Y", and
  the length limits. (`codebase-details B`)
- **N11. Pauling table.** It is a typed constant. State that it is a physical constant, not
  recalled chemistry, and reuse the existing one. (`design`, `zoom-out`)
- **N12. Captions.** Add a check that every atom a caption names is a source or sink of that step's
  arrows, or generate the captions. (`zoom-out`)
- **N13. Smaller copy fixes.**
  - "Both form" should read "Both products form".
  - "Radical, arrows coming" should be a full sentence.
  - "Both papers" should be "light and dark themes".
  - "74/100" needs its source.
  - "28 Sep" needs a year.
  - Wrap lines 693 and 731.

  (`style`)
- **N14. Batch order.** Line 750 says the order follows the course, but the table does not. Reorder
  the table or reword the line. (`style`)

---

## First slice: what must change before it is built

Mandatory:

1. **B1** Playback data path: generator emits the player shape, or a named adapter.
2. **B2** Flow component, reducer and new TrainerScreen props named. "No other change" removed.
3. **B3** One shared derivation module (the wheel's), its conventions written, the example
   SMARTS corrected.
4. **B4** The solver returns all valid sets and grading accepts any of them. This covers the
   equivalent β-H in E1 and E2 directly.
5. **B5** Branch-to-subsequence forks. E1 has its own conditions. The "both hands" decision for SN1.
6. **B7** The 8-row substrate table, the written templates, copy fields and `source_ref`s.
7. **B8** and **M1-M3** Owner decisions recorded. The arrow-presentation change scoped. The
   first-charges demo rule settled. Scrub during the step flow.
8. **M12-M14, M19** Route parser, data model, storage and speed keys, tests, acceptance criteria,
   phases and the file list.

Can follow the slice: B6 (migrate the rest, before arrows go site-wide), M4 to M6 (resonance,
kinetic vs thermodynamic gate, lesson-node button), M15, M16, and the batch re-estimate.

One question for the owner before building: does "the first time a problem has charges, show the
arrows" mean a demo of the curved arrows, or the dipole arrow shown by default on that first
problem?

---

## Review response

Revision of 16 Dec 2026. Section numbers are the revised spec's; it was renumbered (an "Entry
points" section 4 was added, so the old 4 to 7 are now 5 to 8). The spec's own review log
(section 15) lists the findings taken differently from the recommendation.

### Blockers

| Finding | Resolution | Where |
|---|---|---|
| B1 No data path to the player | Fixed. The generator writes both shapes per path (`sequence` for drawing, `playback: WheelMechanism` for the player); a vitest check pins them to each other through `wheelSteps.ts`. Renderer ownership per state is a table | 5.2, 8.3 (check 11), 8.4 |
| B2 TrainerScreen does not do what was assumed | Fixed. `MechanismMode.tsx` owns the flow through the pure reducer `mechanismFlow.ts`; TrainerScreen gets six optional props; CHECK stays; the state table adds `loading`, `failed`, `demo`, `giveUpConfirm` with No, `lookBack`, level-3 hint status, leave and resume. Re-estimated | 5.2, 5.3, 10.1 |
| B3 Generator merge and the RDKit rule | Fixed. The wheel's A2 moves to `scripts/mech_engine.py` with no second copy; only the TS writer comes from `seq_gen.py`; conventions, id minting, layout hints and `identity` written down; `St` extended; section 2 row corrected; `seq-benzyne` and `seq-pinacol` in the migration | 2, 8.1, 8.2, 10.2 (Phase 8) |
| B4 Exactly-one-answer solver | Fixed for the slice. Solver returns every set; RDKit symmetry classes merge equivalent atoms; remaining sets ship as `accepted`; the animated set is picked by a named rule or the generator stops; cap raised to 6 | 5.4, 8.3 |
| B5 Fork model | Fixed. Forks branch to per-route paths; SN1 and E1 entries carry their own conditions and favoured route, so `favouredRoute` is unchanged; racemates are product sets, not forks; the slice uses achiral SN1 substrates; fork table written; chooser-first flow described | 5.3, 5.5, 9.1, 9.4 |
| B6 Hand-authored arrows site-wide | Deferred, as the review allows. Phase 8 migrates every student-facing mechanism with aliases and deletion; arrowless until migrated; counts corrected to 30 and 42 | 2, 10.2 |
| B7 Slice content missing | Fixed. Nine-entry table with `product_ref` (the ninth puts the lesson button on `u5-williamson`); grouped templates for SN2, SN1, E1, E2, run through the current wheel engine on 16 Dec with one arrow set per step; Zaitsev pin by template, checked to stop when unpinned; copy fields and `source_ref`s | 9.1 to 9.6 |
| B8 Owner answers | Fixed. Status block; owner answers listed; section 12 "Owner decisions" with stable Q numbers, Q17 to Q26 added, Q19 pending; each answer carried into its sections and inventory rows | header, 0, 12, section 3 rows |

### Majors

| Finding | Resolution | Where |
|---|---|---|
| M1 Site-wide arrow change | Deferred to Phase 9, after Phase 8, with every touch point listed. The sandbox draws curved arrows from the slice through a prop | 5.2, 10.2 |
| M2 First-charges rule | Defined (trigger, flag key, both readings). The owner's meaning is still pending (Q19); `FIRST_CHARGES_SHOW` switches in one line | 7.4, 12 |
| M3 Scrub during steps | Fixed. `stepPlay`, `lookBack` and `demo` use the one player with a `range`; repeated rounds become Draw it or Play it | 5.3, 5.5, 6.1 |
| M4 Resonance | Deferred to Phase 10; rule and data field (`WheelStep.resonance` in `playback`) set now | 5.5, 8.4, 10.2 |
| M5 Kinetic vs thermodynamic gate | Deferred to Phase 11; gate nodes named (`u1-12v14`, `u1-kvt`, `u1-energy-diagram`) | 10.2 |
| M6 Lesson-path button | Fixed and in the slice: "Push the arrows" above Start, Challenge card pieces reused, `mechanismId` and `offersTrainer`, `onTrainer`, generated node map, never clears the node | 4, 4.3 |
| M7 Existing code reused | Fixed. δ marks ported from the ring-closing player, `PAULING` from the wheel, `ProductModels` moved out of `ReactionMode`, input through `packages/interaction`; `PushIt` retires in Phase 8; one player survives for this screen | 5.2, 7.1, 7.3, 7.6 |
| M8 Rendering assumptions | Recorded. Ball-and-capsule canvas is a known gap (Phase 12, risk table); `Segment.pre` keeps wheel timing; wedges and strip pictures in Phase 12 | 6.3, 10.2, 13.1 |
| M9 Answer given away | Fixed for pairs, δ and targets; the fork reveal by chip and product kept and recorded as Q25 | 7.1, 7.3, 7.5, 12 |
| M10 Metals | Policy set: no pairs on metals, AlCl₃ where allowed; mercurinium drawing goes to C1 and the chemist check | 7.1 |
| M11 Chemist sign-off | Fixed. `review` field, unsure entries refused by check 8, candidate rows listed | 8.3, 8.6 |
| M12 Routing | Fixed. Parser code, URL table with no id and unknown id, SandboxPage branch, Push it navigates, `PUSH_*` edits and regenerate step | 4.1, 4.4 |
| M13 Data model | Fixed. Top-level `forks` dropped; `polar` per step in chem-core ids; `playback`, `pathwayNodes`, `review` added; resonance through `playback` | 8.4 |
| M14 Storage, speed, keys | Fixed. Four keys with value types; `SPEEDS` and `playerSpeed.ts`; wheel inherits; one key table scoped by region; sandbox misses stay out of the journal | 5.2, 5.6, 6.4, 11.1 |
| M15 Scope | Partly. Rows that said defer now say included; the missing outline items and the "no reaction" outcome join in Phase 13 | section 3 rows, 10.2 |
| M16 Paid gate | Fixed. Free four static; `loadMechanisms` named as the path that becomes a server fetch | 8.5, 11.2 |
| M17 Distractor feedback | Deferred to Phase 14; `arrow_source_has_no_electrons` noted for reversed arrows | 5.4, 10.2 |
| M18 SANDBOX.md override | Fixed. Stated in the header; citation corrected to section 4b | header |
| M19 Tests, criteria, phases, files | Fixed. Seven slice phases, file list, test plan with named files, 13 acceptance criteria, rollout and rollback, failure handling, `--check`, vitest gzip budget | 10.1, 10.3 to 10.7 |
| M20 Missing sections | Fixed. Goals, non-goals, measures with the zero-token row, brainstorm waiver, risks, alternatives, review log | 1, 13, 15, header |
| M21 Estimates | Fixed for the slice (about 11.5 days, polish trimmed out, solver and fork work in); batches re-estimated after the slice | 9.7, 10.1, 10.2 |
| M22 Inventory accuracy | Partly. Compressed list defined and completed, Push it targets and attributions fixed, wheel count 16; full recount in Phase 13 | 2, 3.13, rows 5.4 |
| M23 Reaction list | Fixed for the slice; N, fishhook and locked looks come with their batches | 4.2 |
| M24 Readability | Fixed. Glossary, id-prefix legend, request marked as a paraphrase, rulings dated, memory and coordinator references replaced | 0, 14 |
| M25 Inventory layout | Partly. Kind codes and row-id convention defined; batches renamed C1 to C8 and every row placed; the move to a sibling file is deferred | 3.1, 10.2 |
| M26 Student strings | Fixed: "Show me the rest?", "Right arrows, but here the other route wins: {favoured}.", "Both products form", "Nucleophilic substitution, unimolecular" | 5.3, 7.7, 12 (Q8) |
| M27 Chapters with unlocks | Fixed. Chapters are labels only | 5.5 |

Nits: N2, N6, N9, N10, N11 and N13 are fixed in place. N1's typo is fixed; the full recount is Phase 13. N3 (draws-per-step errors)
and N7 (wedge fallback) go with Phase 12 and the batches. N4 and N5 are folded into 5.4. N8 and
N14 are covered by 6.2 and the batch table's closing line.

**Is the slice buildable now?** Yes, with one owner answer open (Q19), which the slice builds
both ways. The remaining risks are the ball-and-capsule canvas beside a skeletal player and the
unconfirmed OpenStax section numbers in 9.6.
