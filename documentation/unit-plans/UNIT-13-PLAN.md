# Unit 13 plan: Carbohydrates (13 Nov 2026)

A short lesson list, written so CHEM 241 Ch 25 (carbohydrates, periodic acid oxidation, Exam 3)
has a unit and lessons. It is not yet a full plan like Units 2 to 10: no pool items, worked
examples or mix-ups are written here. Those come after you sign off the list.

- Status (2 Dec 2026): five lessons (u13-hemiacetal, u13-mutarotation, u13-glycoside, u13-reduction,
  u13-oxidation), two section quizzes and the unit exam built as drafts in `scripts/u13_pools.py` (48 items,
  all marked draft), drawn as skeletal structures with wedges. u13-fischer, u13-anomers and u13-quiz-a are
  held: question 10 has no proposal, so the default is "not built". Their items are written in the script
  but not emitted (set `Q10` there to emit them), and they stay stubs on the map. u13-hemiacetal and
  u13-mutarotation explain "anomeric carbon" and "anomers" themselves meanwhile; "aldose" is explained where
  it first appears in u13-reduction, u13-oxidation and quiz C. u13-periodic is not built: OpenStax ch. 25
  (sections 25.1 to 25.9 read, 25.6 and the chapter problems rechecked) has no periodic acid rule for sugars,
  so it waits on a source you name. No guide for this unit yet; the plan asks for none. Side quests stay stubs.
- Section quizzes (drafts, question 4): u13-quiz-b (7 items) closes Stage B and u13-quiz-c (7) Stage C, each a
  map checkpoint that cuts its section. u13-quiz-a (Stage A) is held with u13-fischer. All level 2 MCQs on
  sugars no lesson uses, with spaced items from Stage B in quiz C (the plan names none from other units). None
  ends on a drawing, since a sugar answer needs wedges graded (question 11). Quiz C asks nothing on periodic acid.
- Built vs planned (13 Nov, `src/game/demo/pathwayMap.ts`): 11 map stubs under `u13`, none
  playable, no `src/game/content/u13` folder. 0 lessons, 0 items.
- Place on the map: branches off Unit 7, as the map note already says. Your syllabus puts Ch 25
  last on Exam 3, after amines, so nothing in Units 8 to 10 waits on it.
- Assumes: `u7:acetal` (Unit 7 Stage B), `u7:hydride` (Unit 7 Stage A), `u5:syn-diol` (Unit 5
  Stage D), and Orgo I R/S. Every assumed tag is a spine lesson.
- Sources for every claim a student sees: OpenStax Organic Chemistry ch. 25, read to check, never
  copied (it is NC-SA). Structures and stereocentres come from RDKit.

## Why the unit has waited

`COURSE-OUTLINE-ORGO2.md` section 8 defers carbohydrates for one reason: Fischer and Haworth
projections are not skeletal drawings, so the renderer and the answer input both need new
support. The plan below works around that for most lessons. Sugars can be drawn as skeletal
structures with wedges (RDKit can do that today), and the Fischer and Haworth forms appear only in
u13-fischer and u13-anomers. Those two wait on your answer to question 10.

## Lessons

Stage A: the open chain

1. **u13-fischer** (spine). Read a Fischer projection: which bonds point toward you, R or S at
   each centre, and D or L from the stereocentre furthest from C=O. Orgo I callback: R/S by
   priorities. Needs the Fischer renderer.

Stage B: the ring is Unit 7's hemiacetal

2. **u13-hemiacetal** (spine, **NEW**). Glucose's own OH adds to its own C=O, the same step as
   u7-acetal's first half, only inside one molecule. Which OH closes the ring, and so the ring
   size, is shown by counting atoms from the C=O carbon; any reason given for one size winning
   needs a cited source (overview question 13). Unit 7's plan sends "glucose
   hemiacetals" here (`UNIT-7-PLAN.md`, Chad's Prep table, row 19.4a).
3. **u13-anomers** (spine). The new stereocentre at the old C=O carbon, alpha and beta, and the
   Haworth drawing. Needs the Haworth renderer.
4. **u13-mutarotation** (spine). The ring opens back to the chain and closes again, so the two
   anomers interconvert. Orgo I callback: an equilibrium, read like u2-keq-pka. No percentages
   unless a source is cited.
5. **u13-glycoside** (spine). The full acetal: the anomeric OH swapped for OR. Why it no longer
   opens: it is an acetal now, and u7-acetal already showed acetals stay shut without acid and
   water.

Stage C: reactions on the chain

6. **u13-reduction** (spine). C=O to CH-OH gives an alditol. Callback: u7-hydride.
7. **u13-oxidation** (spine). Oxidising the chain end, and the reducing-sugar idea: a sugar that
   can open to the chain can be oxidised at that end, and a glycoside (lesson 5) cannot open. Reagent names and products need a cited source before a student
   sees them.
8. **u13-periodic** (spine, **NEW**). Periodic acid on a sugar. This lesson does not reuse the
   diol-only rule from side quest u5-diol-cleave, because an open-chain sugar also has a C=O
   carbon next to a C-OH carbon, and that rule says nothing about the bond between them. Which
   bonds break needs a cited source (OpenStax ch. 25) before any text or item is written. The
   first step is a sugar rule of its own, worded from that source: mark every bond the source
   says breaks, the C=O end included, then count the cuts and name each piece's oxidation level.
   The say-why fix comes from the same source; the u5 fix ("both carbons of the bond must carry
   OH") is not reused here, since on a sugar it gives a wrong cut count. Products are derived
   with RDKit from the cut bonds the source lists. The lesson still needs nothing from
   u5-diol-cleave.
9. **u13-check** (unit exam). Mixes Stages B and C only after each lesson is cleared alone.

Side quests (on the map now, built only on your yes): u13-tests (reducing-sugar tests),
u13-protect, u13-kiliani, u13-wohl, u13-osazone. None is on your CHEM 241 list.

## Questions

- Fischer and Haworth renderer, or skeletal with wedges only? (overview question 10)
- Promote u5-diol-cleave to the Unit 5 spine? u13-periodic does not need it either way, since
  it teaches its own sugar rule. (overview question 7)
- Stage quizzes follow overview question 4.
