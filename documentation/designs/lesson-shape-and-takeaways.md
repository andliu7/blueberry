# Lesson shape, takeaways and leaving

- Author: Claude, for Andrew ("the owner" and "you" are the same person)
- Date: 13 Dec 2026
- Status: draft for the owner, revised twice after six reviews (Review log at the end). Nothing
  here is built. No code changed.

## Why

Andrew, 13 Dec: "continue building the curriculum ... make the content actually interesting and
manageable and give feedback and takeaways from lessons."

A **bar** is a competitor product used as the standard to beat. Three bars, one job each:

| Bar | Job | Capture |
|---|---|---|
| Khan Academy | CONTENT: what each unit must cover | `reports/curriculum-dec13/bars/khan/coverage-checklist.md` |
| Chad's Prep | STRUCTURE: how a lesson is shaped | `reports/curriculum-dec13/bars/chad/LESSON-SHAPE.md` |
| Duolingo | INTERFACE: how it feels. Blueberry keeps its own look | `reports/curriculum-dec13/bars/duolingo/FLOW.md` |

**Paths.** `reports/...` is under `C:\Users\zeusa\Downloads\Projects\grignard\`. `designs/...`
and `unit-plans/...` are under this repo's `documentation/`. `bars/...` is short for
`reports/curriculum-dec13/bars/...`. Everything else is from the repo root or `src/game/`.

**Goals.** (1) Every lesson ends on what to keep and what this student missed. (2) A lesson has
a known worst-case length. (3) Each unit is checked against its content bar. (4) Stopping for
the day is calm and costs nothing.

**Not in this build.** A new table, RLS policy, grant, Edge Function or dependency. A synced
session log (open question 9). A new mascot, sound, streak screen or reward. `beforeunload` in
a lesson. Exam hooks (open question 5). A Chad-style reaction map. A Starter outside Unit 1.
Units 0 and 15. Any change to checkpoints, exams or Challenges. The guidebook
(`pathway-sheet/takeaways.ts`) reading the new table.

## Words used here

| Word | Meaning |
|---|---|
| Main line / side quest | A lesson every student plays (`kind: "spine"` in `src/game/demo/pathwayMap.ts`) / an optional lesson hung off it (`kind: "branch"`) |
| Checkpoint | A quiz node that closes a section of a unit (`role: "quiz"`) |
| Stage | A unit's section, closed by a checkpoint. Stage A is the lessons before the first one (`unit-plans/CURRICULUM-OVERVIEW.md`) |
| Pool | The questions a lesson owns (generated `content/u<n>/pools.ts`) |
| Meet question | A first-meeting question at level 0. It teaches, it cannot be failed, it is not scored |
| Route lesson | A unit's closing lesson, where the student builds a synthesis route |
| Mechanism player | The arrow-pushing trainer, the reaction player or the resonance player. A map link of kind `sequence`, `reaction` or `resonance` opens one |
| `clearAt` | Counted right answers that clear Practice: 2 in a simple lesson, 3 in a hard one (`beats/parts/plan.ts`). They must cover at least 2 ideas, and no missed question may still be waiting (`practice/run.ts lessonCleared`) |
| Cap | Questions asked before a try ends uncleared: 6 simple, 8 hard |
| Practice more | The `free` mode of `PracticeRunner`: a cleared lesson's whole pool, opened from that lesson's ending. No clear, no XP, no coins. It keeps the ladder (harder after two right), the why screen, the tiers and "Practise again". Built for Unit 1 only today |
| Receipt | The screen that shows the XP and coins a clear paid |
| Journal | The synced event list in `app/progress.ts`. A clear is one `node_cleared` event |
| Review memory | The per-lesson record in `practice-ladder/revisit.ts` that schedules when a lesson returns for review. Today it is written only when an in-a-row run reaches "Got it" (`skill_got_it`). A four-part clear writes none |
| Test-out | The existing exam run that lets a student skip a section (`tabs/pathway/testOuts.ts`, `TestOutRun`) |
| Exam, Challenge | Two other `PracticeRunner` modes (unit exam, one-miss challenge). This design does not touch them |
| Critic, round, blind comparison | See "How a comparison is run" in section 6 |
| Naming rule | Owner, 29 Oct 2026: naming with low exam return stays in the naming reference and flashcards, out of lessons |
| The outline | `documentation/COURSE-OUTLINE-ORGO2.md` |
| RDKit, OPSIN | The chemistry library that derives every structure, and the name parser that reads each name back |
| RLS | Row level security, the database's per-user access rule |
| Entry chunk | The JavaScript loaded before anything is tapped. Lesson content must stay out of it |

## The units

| Unit | Title | Note |
|---|---|---|
| 0 | Orgo I primers | Its own unit, outside the path map (`content/u0/story.ts`). Not in this design |
| 1 | Conjugation, Resonance and Dienes | Holds Diels-Alder, as the course does (Ch 14). Already on the four-part engine |
| 2 | Aromaticity and Benzene | Stage A is Orgo I review tools (induction, pKa, energy diagrams). Holds `u2-phenol` because Ch 15 puts phenol acidity here |
| 3 | Electrophilic Aromatic Substitution | |
| 4 | Nucleophilic Aromatic Substitution and Benzyne | |
| 5 | Alcohols, Diols, Ethers and Epoxides | |
| 6 | Spectroscopy and Structure Determination | |
| 7 | Aldehydes and Ketones | |
| 8 | Carboxylic Acids and Derivatives | |
| 9 | Enols and Enolates | |
| 10 | Amines | |
| 11 | Phenols | 2 lessons with content, 3 questions |
| 12 | Pericyclic Reactions | Pericyclic past Diels-Alder |
| 13 | Carbohydrates | |
| 14 | Amino Acids, Peptides and Proteins | 1 lesson with content |
| 15 | Lipids and Capstone | No content |

## What exists today

Numbers come from the dump `scripts/lesson_intro.dump.ts` wrote on 10 Dec
(`scripts/__pycache__/lesson_intro_sources.json`, one explanation per question). Work since
10 Dec is not in them. To rerun it: `npx vitest run --config scripts/lesson_intro.vitest.config.ts`.
That folder is gitignored, so a clean checkout has no dump: every script that needs it reruns
it first. The dump holds no question kind, no level and no scheme, and it marks every pool
question `meet: false` (only authored lesson questions can be `true`). Step 1 extends it.

**Lesson counts, reconciled.**

| What | Count | How |
|---|---|---|
| Lessons with content, Units 2 to 13 | 194 | 147 main line + 47 side quests. Checkpoints (38) and 8 empty side quests are not lessons |
| Questions in them | 1,550 | from the dump |
| Lessons with content, all units | 214 | Unit 1: 19. Units 2 to 13: 194. Unit 14: 1 |
| Intro blocks in `lessonIntroTable.md` | 208 | 214 less Unit 12's 6 lessons, which have no intro row yet. `gen_lesson_intro.py` exits 1 until they do |
| Main-line lessons, all units after Unit 1 | 148 | 147 + Unit 14's 1 (section 5) |
| Takeaway rows the exit condition needs | 214 today, 186 if every line in section 5 is ticked | one per lesson that still plays |

**Four ways a lesson plays today, not two.** Checked in `pathwayMap.ts`, `beats/template.ts`,
`beats/practice/pools.ts` and `tabs/pathway/PathwayTab.tsx` on 13 Dec:

| Engine | Which lessons | Length | Ending |
|---|---|---|---|
| **Four parts** (`beats/parts/`) | Unit 1, the 12 of its 19 lessons with a row in `content/u1/lessonParts.ts`. `BeatRunner.tsx` sends any lesson with a row here | Starter, Learn, Practice, Wrap. Practice clears at 2 or 3 and stops at 6 or 8. **It cannot host a mechanism player**: `u1-allylic` and `u1-x2` have a row and a player, and by the code the player no longer plays (step 2 confirms by play) | Wrap, or "Not cleared yet" |
| **Seven slots** (`beats/template.ts`, `BeatRunner.tsx`) | Units 2 to 13: 127 lessons whose map link is a `beat` and whose role is not `practice` | hook, recognise, connect, order, produce, recycle, reward. Length varies with the pool. Missed questions replay in the recycle slot | The reward card, then streak and celebration |
| **Mechanism player** | Units 2 to 13: 67 lessons whose map link is `sequence` (37), `reaction` (27) or `resonance` (3). The path sends them straight to the player (`hrefForPlayable`) | One mechanism | The player's own ending. **Their pool questions are not shown from the path.** Unit 1 had the same fault and fixed it with `content/u1/lessonTrainers.ts`, which makes the seven-slot lesson end on the player. Step 2 confirms this by play |
| **In-a-row run** (`beats/practice/run.ts`, `PracticeRunner.tsx`) | The 8 lessons with `role: "practice"` (`u2-nomen`, `u2-nomen-priority`, six in Unit 6) and every checkpoint | Clears at 3 right in a row. No fixed length | `LadderVerdict`, or the exam or checkpoint ending |

- **The intro is built** (`beats/LessonPreview.tsx`): one drawn scheme, "Today you'll learn",
  "How it works", "Keep in mind".
- **Endings today.** Unit 1 Wrap (one takeaway line, the receipt, the report lines, the pace
  row, Next lesson / Back to path / Practice more), then the streak screen and the celebration
  when earned. The seven-slot reward card. `LadderVerdict`, which shows only on plain
  practice runs and "Practice more" and prints "What you missed" (2 lines at most, from
  `practice-ladder/explain.ts missedIdeas`). `LessonRecap.tsx` ("Still agree?"), shown after a
  visit that began with an opening guess (Units 1 to 3).
- **Leaving is half built.** The X opens `resume/LeaveSheet.tsx` ("Your progress is saved", a
  line on what is not paid yet (`leaveRewardLine`), Keep going / Leave for now) only when the
  lesson has a saved answer count. A four-part lesson never has one: its bookmark keeps the
  part and never the Practice count (`resume/lessonSave.ts PartsSave`), so there the X leaves
  at once. No lesson file uses `beforeunload`. Two other files do: `src/lib/focusSession.ts`
  (focus mode, which can be running during a lesson) and `admin/AdminSettings.tsx`. There is no
  "Done for today", no session summary, no "Last time" card.
- **Unit standing** (`reports/orgo2-dec04/PROGRESS.md`, 10 Dec): Units 2-3 and 6-7 won their
  blind comparison against Chad in both orders. **Units 8-9 are not a clean win**: the student
  comparison won in both orders, but round 3 failed on one chemistry error and no later round
  is logged. `u8-syn-route-acid` refuses NaCN on a secondary bromide, and McMurry 20.5 allows
  it, so a student who follows the textbook is marked wrong. The recorded fix is in
  `scripts/u8_dec04.py route_step`. Units 4-5 lost round 3 on one item (below). Units 10-13
  lost round 3.
- **The Units 4-5 contradiction.** Question `u4-bz-draw-tbu` in lesson `u4-benzyne` (main line),
  written at `scripts/u4_dec04.py:89`. Its title says "Draw the one with NH2 off the old C-Br
  carbon", which is 4-tert-butylaniline. Its subtitle says "add NH2 to that neighbour", and the
  graded answer is 3-tert-butylaniline. A student who follows the title is marked wrong. The
  critic's recorded fix: "Draw the one with NH2 on the carbon that never held Br." No structure
  is wrong. It is a wording fix in the generator, then rerun `u4_pools.py`.
- **Almost no lesson says why it matters.** A word search of the dump for a real-world reason
  (drug, dye, polymer, sugar and so on) found 12 lessons of 194, most in Unit 13. The word list
  was not kept, so treat 12 as an estimate. Step 2's script repeats the search with its list
  written in the script.

## 1. Lesson shape

### One order, stated per case

A lesson with a takeaway row plays this:

| Case | Sequence |
|---|---|
| Units 2 to 13 | Open, Learn, Practice, Takeaway, Reward |
| Unit 1 | Open, Starter, Learn, Practice, Takeaway, Reward (Starter and Learn swap in a learn-first lesson, as built) |
| Practice not cleared | Open, Learn, Practice, Takeaway. No Reward. The card's main button is "Try again" |
| "Done for today" | Takeaway, Reward (if cleared), streak screen if it is the day's first clear, session card, path |

- **The progress bar keeps its four labels** (Starter, Learn, Practice, Wrap: owner decision
  15 in `beats/parts/types.ts PART_LABEL`). Open is the preview before the bar. "Wrap" covers
  Takeaway and Reward. A lesson with no Starter shows three.
- **Open is skipped** on a Challenge and on a second visit in the same sitting, as now
  (`beats/priming.ts opensOnPreview`).

| Part | What it holds | Chad's matching part | State |
|---|---|---|---|
| **Open** | Title, one drawn scheme, a "Why it matters" line (new), "Today you'll learn" (2 or 3), "How it works", "Keep in mind" | "Lesson Introduction", under a minute | Built, less the new line |
| **Learn** | The rule, then one worked example a tap at a time. In Units 2 to 13 this is the lesson's meet questions, 3 at most | General idea, then mechanism | Built in Unit 1. Meet questions exist |
| **Practice** | Mixed questions. Ends when cleared, or at the cap. A lesson with a mechanism player plays it once after Practice clears. The player is not counted toward `clearAt` | Chad shows examples and sets none | Built for Unit 1. The player step is new |
| **Takeaway** | 2 or 3 points, what you missed, one next step (section 2) | Chad has no recap | New |
| **Reward** | The receipt, the report lines, the pace row, "Back to path" and a quiet "Practice more": everything Wrap holds today except the takeaway line and "Next". Then the streak screen and the celebration when earned, as now | none | New screen, split out of Wrap |

**Where the clear is paid.** The clear is banked the moment Practice clears, as now, before the
Takeaway shows. The receipt only displays it. So no button on the Takeaway can lose a reward.
Both the main button and "Done for today" pass through the receipt (one tap) and then part ways.

**How each engine gets there.**

| Today | After, for a lesson with a takeaway row |
|---|---|
| Four parts (Unit 1) | Same engine. Wrap becomes the Takeaway card |
| Seven slots | Moves to the four-part engine with no Starter. The recycle slot goes: the run's own rule already brings a missed question back once |
| Mechanism player | The map link becomes a `beat` and `lessonTrainers.ts` names the player, as for `u4-benzyne` and `u5-pinacol`. **New code:** `PartsLesson` plays that player once after Practice clears, lazy loaded. The clear is already banked, so leaving inside the player loses nothing. (`lesson-parts.md` allowed "the Learn picture or one Practice question"; this picks the end of Practice.) See open question 14 |
| In-a-row run (8 practice lessons) | Moves to the four-part engine. Checkpoints, exams and Challenges are untouched |
| Any lesson with no row | Plays exactly as today. This is also the way back: take a unit's rows out of `ALL_PARTS` and it plays as before |

**What a lesson loses and keeps when it moves** (`PracticeRunner.tsx`: a lesson run is not a
"laddered" run):

| Today, in-a-row runs only | After, in a lesson |
|---|---|
| The why screen after every graded answer | Shown after a wrong answer. New code (open question 16) |
| The ladder, the Master and Prodigy tiers, "Practise again" | Not in the lesson. All of them stay in "Practice more" |
| "Got it" writes the review memory | A lesson clear writes the same `skill_got_it` event, so the lesson enters review. New code (open question 16). Without it the 8 practice lessons would drop out of review |
| A run resumes where it stopped | Practice starts again on return (section 3) |

What we take from Chad, with his measured numbers (`bars/chad/LESSON-SHAPE.md`, chapters 18, 19
and 21, 28 lessons):

- **Idea, then mechanism, then cases, then examples.** Learn states the rule before any scored
  question.
- **One reaction family per lesson.** A big topic is split with letters (his 19.4a and 19.4b),
  never made longer.
- **A unit ends on a route lesson and one recap.** The route lessons are `u3-synthesis`,
  `u4-synthesis`, `u5-synthesis`, `u7-synthesis`, `u8-synthesis`, `u9-retro` and `u10-retro`.
  Unit 6 closes on `u6-solve`, which is treated the same. Units 2, 12 and 13 teach no synthesis
  and have none, on purpose. The recap is section 2's unit list.
- **Link back.** "recall" or "we learned" appears 52 times across 20 of his 28 lessons. One
  Practice question comes from an earlier lesson. `pool.ts earlierQuestionFor` does this when
  the lesson before has a row, so a unit's first lesson gets one only once the unit before has
  rows.

What we do not take: his length (12 minutes is typical), his missing hook, his missing recap,
and "watch me solve it".

### Size budget: a ceiling, about 5 minutes

Practice ends when cleared, so these are worst cases. One question is taken as 25 seconds. That
is a guess, and step 5 measures it on a phone.

| Part | Limit | Simple | Hard | Route |
|---|---|---|---|---|
| Open | one screen, no scroll, at 390 by 844 CSS pixels (iPhone 14, upright) | 30 s | 30 s | 30 s |
| Learn | 4 taps at most, 45 words a card at most | 60 s | 60 s | 60 s |
| Practice | simple: clears at 2, stops at 6. Hard: clears at 3, stops at 8. Route: clears at 3, stops at 12 | 150 s | 200 s | 300 s |
| Takeaway | one screen, no scroll | 20 s | 20 s | 20 s |
| Reward | receipt plus one screen at most | 10 s | 10 s | 10 s |
| **Ceiling** | | **4.5 min** | **5.5 min** | **7 min** |

The simple and hard numbers are the ones `plan.ts` already uses (`CLEAR_AT`, `CAP`). The route
cap of 12 is new.

Rules a generator can check, per lesson. A lesson is **over budget** when it breaks any of
them. The **own pool** is the ids listed in `from:`. Until a lesson has a row, it is the
lesson's whole pool, less questions lent by another lesson.

1. **2 or 3 takeaway points.** A lesson that needs a fourth is two lessons. The first half
   keeps the id and the second takes a letter (`u2-energy`, `u2-energy-b`).
2. **Every question in the own pool belongs to one takeaway point** (the `from:` lists in
   section 2). The one question borrowed from an earlier lesson is exempt.
3. **At most 8 questions asked in one sitting**, 12 in a route lesson.
4. **At least 2 x `clearAt` own questions the student has not seen**, so a second try is fresh
   (the existing check in `scripts/u1_lesson_parts.py`).
5. **At most 12 questions in the own pool.** The owner chooses them by listing them in `from:`.
   A question left out is never asked in the lesson (`mixQueue` already drops an id with no
   idea) and stays in "Practice more". No question is deleted. If more than 12 are worth
   asking, split the lesson.

Today (10 Dec dump, whole pools): 50 lessons in Units 2 to 13 are over 8 (Unit 2: all 13.
Unit 5: 14 of 20. Units 6 and 9: 6 each. The rest: 1 to 3 each). 11 are over 12 (Unit 2: 9,
`u3-synthesis` 13, `u7-synthesis` 14). The largest is `u2-energy` at 28. Step 2 prints the
table per unit.

### What makes it interesting

Each rule has a check. The generator refuses a row that fails.

| Rule | Check |
|---|---|
| **A hook.** Open carries one "Why it matters" line: a real-world use or a puzzle | The row has `why:`, 90 characters at most, tagged `world` or `puzzle`. There is no `exam` tag until open question 5 is answered |
| **A real-world line is true.** | A `world` line needs a `src:` link and `says:`, the words copied from that page. The owner signs it (section 2) |
| **A puzzle line is one of the lesson's own questions.** The line shows on Open. The question is answered in Practice | `puzzle` names a question id that belongs to point 1. `mixQueue` already opens Practice on a point 1 question, so it puts this one first and every run meets it, however early it clears |
| **Learn comes before the first scored question.** | The lesson has a meet question or a Learn row. The dump says 15 lessons in Units 2 to 13 have none, 6 of them in Unit 6. That count is suspect: the dump cannot see a level-0 pool question, and Unit 6's worked examples are pool questions. Step 2 recounts |
| **Variety.** No question kind and no idea more than 3 in a row. The first 2 own questions cover 2 ideas | `mixQueue` in `plan.ts` does this. `lessonMix.test.ts` extends to every unit |
| **Two kinds at least.** A lesson with 6 or more questions uses 2 or more values of `PoolItem.kind` (`mcq`, `sort`, `match`, `draw`, `route`, `nmrProduct`, `keqTyped`) | Count of kinds in the own pool. Step 2 counts the lessons that fail (Unit 12 is all `mcq`). Each then needs a new question or the owner's waiver |
| **One drawing in a hard lesson that owns one** (`level: hard`, section 2) | Existing `making` flag. It counts `draw` questions only |
| **One question from an earlier lesson**, asked second, tagged. It does not count toward `clearAt` | Existing rule, when the lesson before has a row |
| **Plain words.** | `reports/gauntlet-nov19/TEXT-RULES.md`. No em dashes, no "not X but Y" |

No new mascot, sound, streak screen or reward. The owner believes the interface is almost
there. Sections 1 to 3 list the only interface changes.

## 2. Feedback and takeaways

### The takeaway card

One screen, the same for every lesson in every unit, in the lesson's own header and colours.

```text
 X  ============================== (bar full)
 What to keep
   1. <point>                          <- 2 or 3 points, 90 characters each at most
   2. <point>
   3. <point>
 [ small drawing of the lesson's scheme ]
 What you missed                       <- from THIS student's own answers
   - <reason of first missed question>
   - <reason of second missed question>      (or "No misses this run.")
 This lesson comes back for review in 2 days.   <- only when a review memory exists
 [ <one next step> ]                   <- primary
 Done for today                        <- quiet
```

- **Points** come from the table below. They are the same words every time.
- **What you missed** is live. A **miss** is one of the lesson's own questions answered wrong
  on its first try in this run, even if it was answered right when it came back. A miss on the
  borrowed earlier-lesson question is not listed. Two lines at most, each cut to 2 lines of
  text. A tap opens a sheet with that question, its answer (the structure, for a drawing) and
  its full explanation. **New code:** the run hands back only `cleared` and `missedIdea` today
  (`PracticeLessonEnd`), so it gains `missed`, the ids in first-miss order. The card pairs each
  id with its reason (`practice-ladder/explain.ts`).
- **The drawing** is the lesson's intro scheme. A lesson with none shows no drawing.
- **The review line** is `backInWords` from `practice-ladder/revisit.ts`. It shows only when
  the lesson has a review memory, which a clear writes once open question 16 is built.
- **Fit.** The no-scroll test at 390 by 844 runs on the row with the longest points, with two
  missed lines, not on a sample.
- **One next step**, picked by a pure function:

  | Cleared? | Misses in this run | Main button | Quiet second button |
  |---|---|---|---|
  | No | any | "Try again" (existing rules, no XP, opens on the missed idea) | none |
  | Yes | 2 or more | "Practise what you missed" (opens "Practice more" filtered to the missed points) | "Next: <title>" |
  | Yes | 0 or 1 | "Next: <title>" | none |

  `nextStep({ cleared, missCount, next })` in `beats/takeawayModel.ts` returns the two buttons.
  `next` is the next main-line node: a lesson, a checkpoint ("Checkpoint: <title>", which opens
  it) or nothing ("Back to path"). `nextLessonAfter` returns null before a checkpoint today, so
  the model looks the checkpoint up itself.

- **No judgement.** The card shows no grade, no percentage and no "5 of 6". The receipt (XP,
  coins) is the Reward screen after it.

### Where the words come from

A new owner-reviewable table, the same idea as `lessonIntroTable.md`:
`src/game/content/takeaway/lessonTakeawayTable.md`, one block per lesson.

```
## u5-tosylate · Tosylate / mesylate
- points: TsCl turns OH into a good leaving group | The C-O bond is not touched, so the stereocentre stays | Then SN2 inverts it
- from: u5-ts-meet, u5-ts-why | u5-ts-keep | u5-ts-sn2, u5-ts-invert, trainer
- quote: good leaving group | C-O bond is not broken | inverts
- why: world · <one line> · src: <link> · says: <words copied from that page>
- level: hard
- signed: owner, 2026-12-20
```

(The ids and words above show the format only. They are not checked chemistry.)

| Field | Grammar | Meaning |
|---|---|---|
| `points` | 2 or 3 points split by ` \| `, 90 characters each at most. No ` \| ` inside a point. (Named `points` because the intro table already has a `keep:` field, for chips) | The words on the card. Point 1 is reused alone on the session card and the unit list, so it must read alone |
| `from` | One group per point, split by ` \| `. Ids in a group split by `, `. The word `trainer` may be added to mark the mechanism player. Every id must be in the lesson's own pool, never one lent by another lesson | Which questions test each point. It is also the own pool (rule 5) and the idea map (`ideaOf`). Point 1 is the lesson's main idea (`takeaway.idea`). Each point needs one real question: a clear needs counted answers on 2 ideas |
| `quote` | One phrase per point, split by ` \| ` | A checker key, never shown. It must appear in an explanation of one of that point's `from` questions, compared after normalising case, spaces and subscript digits (the pools write both "SO3H" and "SO₃H"; start from `normalizeReason` in `beats/sayWhy.ts`). It ties the point to a source a reviewer can open. It does not prove the point is true |
| `why` | `world · line · src: link · says: words` or `puzzle · line · q: question id` | The hook on Open |
| `level` | `simple`, `hard` or `route` | The same value as `LessonParts.difficulty`, plus `route`. Left out, the generator picks hard when the lesson owns a draw or route question |
| `signed` | `owner, date` | The owner has read the block and agrees it is true. **A block with no `signed` line is a draft and does not ship** |

**Data flow.** `lessonTakeawayTable.md` and the dump's JSON go into
`scripts/gen_lesson_takeaway.py`. It writes `lessonTakeaway.generated.ts` (full rows: the card
and the Practice rule) and `takeawayPoint1.generated.ts` (lesson id to point 1 only, small).
`gen_lesson_intro.py` reads `why` from the same table and writes it into the intro data that
`LessonPreview.tsx` shows, so the takeaway generator runs first and the byte-identical check
runs both. Nothing generated is edited by hand.

```ts
interface TakeawayRow {            // lessonTakeaway.generated.ts: Record<lesson id, TakeawayRow>
  points: string[];                // 2 or 3
  from: string[][];                // question ids per point
  trainer: number | null;          // the point the mechanism player exercises
  why: { kind: "world" | "puzzle"; line: string; src?: string; q?: string } | null;
  level: "simple" | "hard" | "route";
}
// takeawayPoint1.generated.ts: Record<lesson id, string>
```

**Who reads what after the build.** The card, the session card, the return card and the unit
list read the generated rows. Unit 1's point 1 comes from `lessonParts.ts`. The guidebook keeps
`pathway-sheet/takeaways.ts`. The intro's `keep:` chips are unrelated.

**Unit 1 has one source.** `content/u1/lessonParts.ts` stays the source of Unit 1's main idea,
its `ideaOf` and its Practice rule. A Unit 1 block in the new table carries only points 2 and 3
and `why`. Point 1 is read from the parts row and keeps that row's 20-word limit. The generator
refuses a Unit 1 block that sets `level` or a `from` group for point 1. Step 3 writes these
blocks for Unit 1's 12 four-part lessons. Its other 7 lessons get full blocks like any unit.

### How the chemistry is kept honest

The table is words. No script can prove a sentence true. So the gates are stated for what they are:

| Gate | What it proves |
|---|---|
| `quote` found in a `from` explanation | The point has a source in the lesson. Not that it is true |
| A point with no question behind it is refused | An idea worth a point has a question |
| Every structure on the card is drawn by RDKit from the lesson's scheme SMILES, parsed again in the generator | The drawing is real. This is the only chemistry a machine checks |
| Every number in a point must appear, digit for digit, in the explanation of one of that point's `from` questions. A number that follows "pKa" must also equal a value in `packages/curriculum/src/pka.ts` | The number is the lesson's own |
| A point that says "always" or "never" is refused | The existing check in `scripts/u1_lesson_parts.py`, imported, not copied |
| `signed: owner, date` | **A person judged the words true.** This is the gate for word correctness, and the generator enforces it |

- **No new chemistry in a point.** A point may only say what the lesson's own questions say.
  Those answers were derived by the unit's pool script with RDKit, with names read back by OPSIN.
- **A `world` line is new text beside the chemistry.** It must be copied from its `src:` page
  (`says:`), and it ships only inside a signed block. No link or no signature, no line.
- **First drafts are machine made.** The generator can propose each point from the opening rule
  of the lesson's meet explanations. A scraped line can pass one question's answer off as a
  general rule, so a proposed block has no `signed` line until a person has reworded it as a rule
  that holds for every case in the lesson.

### How it joins the current endings

| Ending today | After |
|---|---|
| Unit 1 Wrap | Split in two: the card, then the Reward screen (section 1). Its takeaway line is point 1 |
| "Not cleared yet" (`PartsLesson`) | Replaced by the card with "Try again" as the main button. Same rules, no XP |
| Seven-slot reward card | Kept for a lesson with no row, which still plays seven slots unchanged. A lesson with a row shows the four-part Reward screen |
| `LadderVerdict` | **Kept.** It stays the ending of "Practice more" and plain practice runs, with its rung, "Practise again" and the charge sheet. Its `missedIdeas` function is reused by the card |
| Unit exam ending, checkpoint ending, Challenge ending | Kept, untouched |
| `LessonRecap` "Still agree?" | Retired for a lesson with a row. See open question 4 |
| `LessonRecap` map rebuild | Retired (decided in `designs/lesson-parts.md`) |
| Receipt, streak, celebration | Unchanged, after the card |

### The Practice rule for Units 2 to 13

`LessonParts` (`beats/parts/types.ts`) cannot hold a Unit 2 to 13 row today: it requires a
Starter, a Learn figure and key words. The change:

- `starter` and `learn` become optional. A lesson with no Starter skips it. A lesson with no
  `learn` plays its meet questions as Learn.
- An adapter in `plan.ts` builds a `LessonParts` from a takeaway row: `ideas` are the points,
  `ideaOf` comes from `from:`, `takeaway.idea` is point 1, `difficulty` is `level`, `order` is
  `learn-first`.
- `ALL_PARTS` and `pool.ts` `POOLS` gain each unit as it gets rows. Today both hold Unit 1 only.
- **Pay changes, and the owner decides how.** A seven-slot clear reports `run.totalBeats` as its
  steps today, which varies by lesson. A four-part clear reports a fixed number
  (`fixedSteps`: Starter steps + `clearAt`), so missing more never pays more. With no Starter
  that is 2 or 3. Step 2's report prints both numbers for every lesson. See open question 15.

### The unit list

Point 1 of every lesson in a unit, in path order, on one scrolling page (about 25 lines in
Units 8 and 9). It costs no new words. It opens from the unit's last lesson and from the unit
header. It is a recap list. It is not Chad's summary sheet, which is a reaction map: that
would be its own design. Build it last.

## 3. Leaving

### What a website can and cannot do

A page cannot show its own card when the tab or the browser is closed. The only tool is
`beforeunload`, which shows the browser's own blocking box with fixed wording. **We will not
use `beforeunload` in lessons.**

**What is really kept.** A clear is banked when Practice clears. The bookmark keeps which part
the student is in and whether the Starter is done. It does not keep the Practice count:
Practice starts again on return. That is on purpose (`lesson-parts.md`: nothing in
`localStorage` may claim a clear), and this design keeps it. So leaving in the middle of
Practice, by any route, costs that Practice run and nothing else.

### What a session is

| Term | Rule |
|---|---|
| Starts | When a lesson opens and there is no open session |
| Active time | `lastActiveAt`, written on every answer and every lesson ending |
| Ends | On "Done for today", or at the next read when `lastActiveAt` is on an earlier local day or 4 hours or more old. Then `endedAt` is that `lastActiveAt` |
| A finished lesson | One that reached its Takeaway card, cleared or not. Only these are listed |
| A lesson left in the middle | Not listed. Its id is kept as `open`, for the "Continue" button |
| Minutes | Not shown. Wall-clock time would count idle time |

| Event | `current` | `last` |
|---|---|---|
| First lesson opens | new log | unchanged |
| A lesson reaches its Takeaway | lesson appended | unchanged |
| "Done for today" | null | the closed log, `returnSeen: false` |
| Read, and `current` is stale (rule above) | null | the closed log, `returnSeen: false` |
| Return card shown or dismissed | unchanged | `returnSeen: true` |

### Done for today

- A quiet "Done for today" button sits on the Takeaway card and in the leave sheet.
- On the day's first clear the streak screen still shows first, as now.
- It opens the **session card**:

  ```text
  Today
    3 lessons
    Tosylate / mesylate        TsCl turns OH into a good leaving group
    Dehydration                <point 1>
    Oxidation ladder           <point 1>
  To look at again
    - <reason of a missed question, 2 at most>
  Next time: Williamson ether synthesis
  [ See you tomorrow ]
  ```

- "See you tomorrow" goes to the path. Nothing is taken away for stopping.

### Leaving in the middle

What the lesson's X does (and any in-app control that calls the same `LessonLeave` exit):

| State | Result |
|---|---|
| Nothing answered in this lesson | Leaves at once, as now, whatever was done earlier today |
| Something answered in this lesson | The leave sheet opens: **Keep going** (primary, also Escape and the backdrop) and **Leave for now** (quiet, the label it has today), with "Done for today" beside it |
| Challenge, exam, or the X on the resume screen (`resume/leaveNow.ts`) | As now. Untouched |

- The sheet's first line says what is true: "Your place is saved. Practice starts again when
  you come back." Then today's line on what is not paid yet (`leaveRewardLine`), kept. Then the
  session's finished lessons, if any, with point 1 of each.
- This needs one wiring change. The sheet reads a saved answer count today, and a four-part
  lesson has none. The lesson will report "an answer has been given" to `LessonLeave` directly.
- The browser's Back button and closing the tab are not stopped. The "Last time you learned"
  card covers the return.
- Focus mode has its own `beforeunload` (`src/lib/focusSession.ts`), which can be live while a
  lesson is open. It is focus mode's and it stays. Lessons add none.

### Last time you learned

- On a later visit the path shows one card above the current lesson: "Last time you learned",
  the last session's lessons with point 1 of each (3 at most), the missed reasons (2 at most),
  and one button: "Continue: <the lesson left open, or the next lesson>". An X dismisses it.
- It shows once per ended session, when `last` exists and `returnSeen` is false. A session
  ends by the rule above, so a tab closed at noon and reopened at five shows the card.

### What is stored: security and budgets

Local first. One new `localStorage` key per user, `bb.session.v1:<user id>`, or
`bb.session.v1:anon` when signed out:

```ts
interface SessionLog {
  day: string;                 // local date of the first lesson, "2026-12-13"
  startedAt: string;           // ISO time of the first lesson opened
  lastActiveAt: string;        // ISO time of the last answer or lesson ending
  endedAt: string | null;      // set when the session ends
  lessons: { node: string; cleared: boolean; missed: string[] }[];  // first 2 missed ids, first-miss order
  open: string | null;         // a lesson left in the middle
  returnSeen: boolean;         // the "Last time" card was shown or dismissed
}
// stored: { current: SessionLog | null; last: SessionLog | null }
```

- **Per user.** A second account on the same browser reads its own key and never sees the
  first one's lessons or misses. Signing out deletes nothing. On a shared computer a student
  who never signs in shares the `anon` key.
- **Two tabs.** Every write reads the key again first and merges by lesson id, so one tab
  cannot wipe the other's lesson.
- **Ids and times only.** The words are looked up when a card is drawn, so an edit to the table
  shows at once. An id that no longer exists is dropped.
- **No new table, no RLS policy, no grant, no Edge Function, no money or access check.** The
  journal still syncs `node_cleared` as before. Missed question ids stay in the browser.
- The log is the student's own and can be edited in dev tools. **Nothing paid and nothing
  ranked may read it.** It is display only.
- A cleared browser means no card. That is acceptable. Syncing is open question 9.
- **Loading.** `lessonTakeaway.generated.ts` loads with the lesson chunk. The session card, the
  return card and the unit list load `takeawayPoint1.generated.ts` with a dynamic `import()`
  when they are drawn. Neither file is in the entry chunk.

## 4. Khan coverage

**How this was made.** Every `[K]` and `[K-thin]` row of `bars/khan/coverage-checklist.md` is
counted, including the rows marked "feeds this unit". `[K]` means Khan has a titled video,
`[K-thin]` means Khan only touches it inside another video, `[GAP]` means Khan has nothing.
`[GAP]` rows are not counted: they are not Khan's. The unit numbers here are ours. The
checklist numbers its sections differently (its section 1 is our Unit 2, and so on).

Each row was matched to the lessons on the path, then checked by searching the 10 Dec dump for
the topic's words. It is a reading of text, not a played check. Build step 1 turns it into data
a script checks. The six "feeds this unit" rows added in this revision were matched by lesson
title only.

| Standing | Rule |
|---|---|
| Covered | Every topic the row names is a lesson's subject, or has 5 or more questions. "Covered (side)" means only a side quest does it |
| Thin | Some topic in the row has 1 to 4 questions, or part of the row is absent |
| Missing | No question |

A standing reports what is on the path. Leaving a topic out on purpose (the naming rule) is a
reason for a waiver. It is never a standing. Note that "Thin" here is about our coverage and
`[K-thin]` is about Khan's.

| Unit | Khan rows | Covered | Thin | Missing |
|---|---|---|---|---|
| 2 Aromaticity | 5 | 5 | 0 | 0 |
| 3 EAS | 13 | 13 | 0 | 0 |
| 4 NAS and benzyne | 1 | 1 (unverified) | 0 | 0 |
| 5 Alcohols, ethers, epoxides | 14 | 10 | 2 | 2 |
| 6 Spectroscopy | 11 | 8 | 3 | 0 |
| 7 Aldehydes and ketones | 11 | 10 | 1 | 0 |
| 8 Acids and derivatives | 13 | 12 | 1 | 0 |
| 9 Enols and enolates | 7 | 7 | 0 | 0 |
| 10 Amines | 4 | 3 | 0 | 1 |
| 11 Phenols | 0 | - | - | - |
| 12 Pericyclic | 5 | 3 | 1 | 1 |
| 13 Carbohydrates | 1 | 1 | 0 | 0 |
| **All** | **85** | **73 (86%)** | **8** | **4** |

The 12 rows that are thin or missing:

| Unit | Khan topic | Standing | Where it is, or why it is absent |
|---|---|---|---|
| 5 | Alcohol naming and properties | Thin | Alkoxide making is in `u5-williamson`. Naming and physical properties are absent (naming rule) |
| 5 | Oxidation of alcohols, with "Biological redox reactions" | Thin | `u5-oxidation` covers the chemistry. No lesson mentions NAD or an enzyme |
| 5 | Nitrate esters | Missing | No home in any plan |
| 5 | Ether naming, properties, crown ethers | Missing | Left out by default in the Unit 5 plan |
| 6 | IR intensity and shape, symmetric and asymmetric stretch | Thin | Broad against sharp is in `u6-ir`. The two stretches are absent |
| 6 | Chemical shift: diamagnetic anisotropy | Thin | Taught as ring current only in `u2-nmr`, a Unit 2 side quest |
| 6 | Splitting: complex splitting | Thin | n + 1 and J are in `u6-split`. Complex splitting has 2 questions |
| 7 | Properties and relative reactivity | Thin | Aldehyde against ketone reactivity has 3 questions. Properties are absent |
| 8 | Beta-lactam antibiotics | Thin | One question inside `u8-amide-hyd` |
| 10 | Amine naming | Missing | Kept to the naming reference and flashcards (naming rule) |
| 12 | Diels-Alder regiochemistry | Thin | 4 questions in `u1-da-predict`, a Unit 1 lesson. Checked against the 10 Dec dump, before the Unit 12 lessons were added: recheck in step 1 |
| 12 | Intramolecular Diels-Alder | Missing | No lesson in Unit 1 or Unit 12 |

Also true:

- **Covered (side) only:** benzylic bromination (`u3-benzylic-br`), Birch (`u3-birch`), UV-Vis
  (`u6-uv`, which also covers Unit 12's "feeds" row), thiols and sulfides (`u5-thiols`),
  thioacetals (`u7-thioacetal`), oximes and hydrazones and Tollens (`u7-derivative-tests`,
  `u7-ald-to-acid`), DCC amides (`u8-steglich`). If a side quest is hidden in section 5, its
  Khan row drops to missing. Section 5 hides none of these.
- **Unit 4's one row is unverified.** The checklist says of Khan's two NAS videos "neither was
  opened. Check before relying on this row." Step 1 opens them. Our side holds under section
  5: `u4-snar` and `u4-benzyne` stay on the main line.
- **Naming benzene derivatives stays covered** if `u2-nomen-priority` becomes optional:
  `u2-nomen` is on the main line.
- **Unit 12's 3 covered rows drop to "Covered (side)"** if Unit 12 becomes optional.
- **Khan sets no content bar for Units 10, 11 and 13.** It has two amine naming videos, no
  phenol unit and no carbohydrate unit. Their content bar is the syllabus chapter map in
  `unit-plans/CURRICULUM-OVERVIEW.md` ("Your CHEM 241 order, chapter by chapter": Ch 15 phenol
  acidity, Ch 24, Ch 25). **No fuller content bar is captured for them.** Chad's chapters 16, 22
  and 24 were captured on 10 Dec for the structure comparison only
  (`reports/orgo2-dec04/bars/units-10-13/`).
- Unit 9 goes well past Khan (Claisen, malonic, Michael, Robinson), as the syllabus requires.
- The syllabus PDF is at `C:\Users\zeusa\Downloads\Projects\grignard\unsplash images\other
  files\CHEM241 Syllabus Summer II 2026.pdf` (17 pages, readable, not in the repo). The chapter
  map above was used as its summary. The map is keyed by chapter and unit, not by lesson.

## 5. Subtract first

Nothing is added to a unit until its list here is settled. **Every line needs the owner's tick,
with name and date, before it is built. No line has a default.**

- **Optional** means the lesson becomes a side quest: `kind: "branch"` with an `after:` list
  naming the main-line lesson before it. It then leaves the test-out's sources and lights
  (`testOuts.ts onLine`), and the main-line count the map's tests pin changes with it.
- **Hide** means off the path and kept in the code. The map has no such state today, so it is
  a new field, `hidden: true`, on the node. Its readers: the path, the dump, test-outs, exam
  sources, review, the unit list and "every lesson has a row". A student who already cleared
  it keeps the clear and the pay. Its flashcards stay.
- **Split** (`u2-energy` into `u2-energy` and `u2-energy-b`): the first half keeps the id. A
  stored clear of `u2-energy` also counts for `u2-energy-b`, through the alias map below, so
  no student finds a new uncleared lesson behind them.
- **Merge A into B** means:
  1. B keeps its id. A's questions join B's pool. Question ids never change.
  2. B gets one intro block and one takeaway row. The merge is allowed only if that row fits 3
     points. So the merged row is drafted before the merge is made.
  3. B still stops at 8 asked. The rest is "Practice more".
  4. A lesson can end on one mechanism player (`LESSON_TRAINERS` holds one per lesson). When
     both sides have one, B keeps its own and A's player stays on the path as a side quest
     under A's old id. Marked "player stays" below.
  5. Otherwise A's id becomes an alias of B (below). That is 6 merges: `u3-seq-flip`,
     `u4-mechanism`, `u4-predict`, `u5-anti-diol`, `u10-azide`, `u13-mutarotation`.
  6. A side quest whose `after:` names A is repointed to B.
  7. **A merge may not cross a checkpoint** unless that checkpoint's question sources are
     rewritten in the same step. Two proposals cross one: `u4-predict` sits after `u4-quiz-b`
     and `u4-route` before it, and `u4-mechanism` is the unit's last lesson while `u4-snar`
     is its first. Step 2's report lists every merge that crosses one.

**The cheaper choice.** Making A optional instead of merging it needs no alias at all: no
stored id changes meaning. It takes the same lesson off the main line and keeps it one tap
away. A true merge is worth its alias only where the two lessons teach one idea. Open
question 1 asks for the choice line by line.

(m) is main line, (s) is side quest. The link kind is in brackets where it is not a `beat`.

| Unit | Main now | Proposal | Sum | After |
|---|---|---|---|---|
| 2 | 12 | `u2-nomen-priority` (m) optional, by the naming rule. Split `u2-energy` (m, 28 questions) in two. Offer a test-out for the Orgo I review lessons `u2-induction`, `u2-keq-pka`, `u2-energy` (open question 11) | 12 - 1 + 1 | 12 |
| 3 | 16 | Merge `u3-seq-flip` (m) into `u3-sequencing` (m). Teach nitro reduction once here; Unit 10 reviews it | 16 - 1 | 15 |
| 4 | 10 | Fix `u4-bz-draw-tbu` first. Merge `u4-mechanism` (m, sequence) into `u4-snar` (m): `u4-snar` ends on that player. Merge `u4-predict` (m) into `u4-route` (m). `u4-bz-regio` (m) optional | 10 - 2 - 1 | 7 |
| 5 | 14 | Merge `u5-anti-diol` (m, reaction) into `u5-syn-diol` (m) as one contrast lesson that ends on that player | 14 - 1 | 13 |
| 6 | 10 | Hide `u6-2d` (s). `u6-ms` (s) stays optional. Offer a test-out for Stage A (open question 11) | 10 | 10 |
| 7 | 14 | `u7-faces` (m) optional (not in the syllabus list). Hide `u7-mpv` (s) and `u7-hwe` (s) (in neither Khan nor the syllabus) | 14 - 1 | 13 |
| 8 | 19 | Merge `u8-to-acylcl` (m, sequence) into `u8-acylcl-all` (m, sequence), player stays. Merge `u8-to-anhydride` (m, sequence) into `u8-anhydride` (m, sequence), player stays. Merge `u8-gilman` (m, sequence) into `u8-organomet` (m, sequence), player stays. Merge `u8-dibal` (m, reaction) into `u8-lialh4` (m, sequence), player stays. Merge `u8-transester` (m, sequence) into `u8-hydrolysis` (m, sequence), player stays. Hide `u8-kolbe-e`, `u8-hunsdiecker`, `u8-diazomethane`, `u8-carboxylate-alk` (all s) | 19 - 5 | 14 |
| 9 | 23 | Merge `u9-halo-base` (m, reaction) into `u9-halo-acid` (m, sequence), player stays. Merge `u9-crossed-claisen` (m, sequence) into `u9-claisen` (m, sequence), player stays. Merge `u9-acetoacetic` (m, reaction) into `u9-malonic` (m, sequence), player stays. Merge `u9-cuprate` (m, sequence) into `u9-michael` (m, reaction), player stays. Hide `u9-reformatsky`, `u9-knoevenagel`, `u9-mannich` (all s) | 23 - 4 | 19 |
| 10 | 15 | Merge `u10-nitrile-red` (m, reaction) into `u10-amide-red` (m, reaction), player stays (both are also taught in Unit 8). Merge `u10-azide` (m) into `u10-gabriel` (m) | 15 - 2 | 13 |
| 11 | 2 | Hide the unit (`u11-acidity`, `u11-phenoxide`) until it has content. Phenol acidity is already `u2-phenol` | 2 - 2 | 0 |
| 12 | 4 | Make `u12-da`, `u12-electro`, `u12-cope`, `u12-claisen` optional. The outline says pericyclic past Diels-Alder is in no lecture and on no exam | 4 - 4 | 0 |
| 13 | 8 | Merge `u13-mutarotation` (m) into `u13-anomers` (m). Side quests stay optional | 8 - 1 | 7 |
| 14 | 1 | Hide `u14-orthogonal` (m) | 1 - 1 | 0 |
| 15 | 0 | Nothing to do: no content | 0 | 0 |

Main line: 148 lessons now, 123 after.

### Aliases, where a merged-away id still lives

An alias is one read-side map, `canonicalNode(oldId)`, in one new module,
`src/game/app/lessonAlias.ts`. It is built only if the owner ticks a true merge or a split.
**Nothing stored is ever rewritten**: the journal, the economy, the server's analytics rows and
the browser keep the old id. Rolling back a merge is deleting its alias row and putting the
node back.

| Where a lesson id is a key | Alias rule |
|---|---|
| Journal `node_cleared` and `tested_out` (`app/progress.ts`, `journalMerge.ts`, `packages/economy`) | A clear under either id counts as a clear of B |
| `economy.firstClears` | Checked under both ids, so B never pays a second first-clear |
| Review memory (`memoriesNow().get(node)`) | B reads its own memory, else A's |
| Bookmark `bb.lessonSave.v1:<node>` | A's bookmark is ignored. B starts fresh |
| `EXAM_SOURCES`, `EXAM_LENDS`, `CHALLENGE_EXTRAS` and side-quest lending (`practice/pools.ts`) | Question ids do not change, so lists by question still work. Lists by lesson are rewritten to B in the pool script. A check refuses an exam that draws from a hidden lesson |
| Priming rows, the intro table, the takeaway table | One block under B. The generators refuse a block under A |
| `previousOnPath`, `nextLessonAfter` | Follow the map, so they skip A |
| A typed or saved link to `#/app/lesson/<A>` | Opens B |

- **Accepted cost.** A student who cleared only A, or only B, is marked cleared on the merged
  lesson and has not seen the other half. The lesson stays replayable and review brings it back.
- **A unit with no main-line lesson** (11 hidden, 12 optional) counts as complete for unlocking
  the next unit. A hidden unit is not drawn. A test pins both.

## 6. Build order

Each step is small and has its own check. Stop and show the owner after steps 2, 3, 5 and 7.

| # | Step | Its check |
|---|---|---|
| 1 | First, extend the dump (`scripts/lesson_intro.dump.ts`: question kind, level, role, own pool against lent, scheme SMILES) and rerun it. Then Khan coverage as data: `documentation/unit-plans/KHAN-COVERAGE.md`, the 85 rows of section 4, each with its lesson ids, where they sit (main line, side quest, Unit 1) and a standing. A second list holds the syllabus rows for Units 10, 11 and 13. Open Khan's two NAS videos | `scripts/check_khan_coverage.py` exits 0: every id is on the path, and every row is covered, or is thin or missing with `waived: owner, date, reason`. This script is the gate. There is no second test in vitest |
| 2 | Budget and engine report, no content change. `scripts/check_lesson_budget.py` reruns the dump, then prints every lesson against section 1's rules, its engine, its link kind, its meet questions, and its steps paid today against the new fixed number | Two runs are byte-identical. Section 1's numbers are regenerated from it in this step. A test pins the over-budget list; it may only shrink. Play 3 mechanism-linked lessons from the path to confirm their questions are skipped, and `u1-allylic` to confirm its player is |
| 3 | Takeaway table and generator for Unit 1 and ONE pilot unit (Unit 3, which won its comparison) | Generator exits 0 and refuses a broken quote, a fourth point, a 91-character point, an unknown id, an id from another lesson's pool, an unsigned block (one test each) |
| 4 | Bounded Practice for the pilot unit: the `LessonParts` change, the adapter, the pilot's pools in `ALL_PARTS` and `POOLS`, mechanism links moved to `lessonTrainers.ts`, the player step in `PartsLesson`, the why screen on a wrong answer, the review event on a clear | `practiceRun.test.ts` lesson cases pass for a pilot lesson. Exam and Challenge cases untouched. Unit 1 plays as before, and `u1-allylic` and `u1-x2` end on their players again |
| 5 | The Takeaway card, in Unit 1 and the pilot unit. The idea filter on "Practice more" | Component test for the next-step table and the missed lines. One screen, no scroll, at 390 by 844. A timed run on a phone: a lesson is inside section 1's ceiling |
| 6 | The "Why it matters" line on Open for the pilot unit | Generator refuses a `world` line with no `src:` or no `says:`. Intro still fits one screen |
| 7 | Session log, "Done for today", the leave sheet | Pure-module tests for the log (section 3's state table, two tabs, two users). A source test: no file under `src/game/beats`, `resume` or `lesson` contains `beforeunload` |
| 8 | "Last time you learned" on the path | Shows once, after 4 hours or a new day, drops unknown ids (tests) |
| 9 | Roll out one unit per step, weakest standing first: 4-5, then 8-9 (fix `u8-syn-route-acid` first), then 10 and 13, then 2, 6, 7. For each unit: draft its rows, make the ticked subtractions from section 5, then steps 3 to 6. Stop and show the owner after each unit. Unit 3 is done as the pilot. Units 11, 12 and 14 follow the owner's tick in section 5 | Per unit: pool test green, budget report clean, every lesson has a signed row, a stored clear of a merged-away lesson still counts, intro generator exits 0, blind comparison (below) |
| 10 | Close what is left of section 4 (add content), or record the owner's waiver | Step 1's script at 100 percent |
| 11 | The unit list | Generated from the table. One test |

### How a comparison is run

A **critic** is a fresh agent session that has not seen the build. It is given captures of the
bar and of ours at 390 wide, labelled X and Y, and asked which a student would learn more from
on that bar's one job. Then the labels are swapped and it is asked again. Ours must be preferred
both times. Any chemistry error loses the round, whatever the preference. A **round** is one
build pass followed by one critic pass. The critic also replays every structure with its own
RDKit code, apart from the generator's. The labels hide which is ours from the prompt only: a
critic can tell a video from a game. That is how the Chad rounds have been run so far, and it
is kept for Chad. The Duolingo check is not blind at all (a language app against a chemistry
app), so it is a score sheet: five lines, written before step 5, one for each of the lesson
start, a right answer, a wrong answer, the end, and leaving.

## 7. Exit condition

Three gates. **Pilot done** (after step 8): lines 2, 3, 5, 6 and 7 hold for Unit 1 and Unit 3,
and line 4's Duolingo row is met. The owner then decides whether to roll out. **Unit done**
(each unit in step 9): lines 1 to 6 hold for that unit. **All done**: every line below is true.

1. **Coverage:** `check_khan_coverage.py` reports every Khan row covered, or waived by the
   owner by name and date. No row and no lost comparison is waived by an agent.
2. **Budget:** `check_lesson_budget.py` reports zero lessons over budget in Units 2 to 13.
3. **Takeaways:** every lesson still drawn on the path, main line or side quest, has a signed
   takeaway row. Checkpoints, hidden lessons and side quests with no content have none.
4. **Bars**, each on its own job:

   | Bar | Applies to | Question |
   |---|---|---|
   | Khan, content | Units 2 to 9, and 12 if it stays on the path | Condition 1 for that unit. No critic needed |
   | Syllabus chapter map, content | Units 10, 11 and 13 | Every topic in the map's rows for that unit has a lesson, by the same script |
   | Chad, structure | Every unit on the path | Blind comparison, both orders |
   | Duolingo, interface | Once for the app, on the pilot unit | The score sheet above: ours is at or above Duolingo's on every line |

5. **Chemistry:** an independent RDKit replay of every structure shown on a Takeaway card finds
   no mismatch. Every quote is found in its source. Every block is signed. One failure fails
   the unit. Words are not machine checked: the signature is the gate.
6. **Tests:** `npm test` green except `src/game/test/bootLoader.test.ts`, which is red on
   purpose (`documentation/BOOT-LOADER-BLOCKER.md`). All generators rerun byte-identical.
7. **Leaving:** no `beforeunload` in any file under `src/game/beats`, `src/game/resume` or
   `src/game/lesson`; the session card shows on "Done for today", the leave sheet on the X
   once something is answered, and the return card on return.

## 8. Files and generators touched

| File | Change |
|---|---|
| `src/game/content/takeaway/lessonTakeawayTable.md` (new) | the reviewed table |
| `scripts/gen_lesson_takeaway.py` (new) | writes `lessonTakeaway.generated.ts` and `takeawayPoint1.generated.ts`; reads the dump's JSON; imports the quote and "always" checks from `scripts/u1_lesson_parts.py` |
| `scripts/lesson_intro.dump.ts` | also writes question kind, level, role, own pool against lent, scheme SMILES |
| `scripts/check_lesson_budget.py`, `scripts/check_khan_coverage.py` (new) | reports and gates |
| `documentation/unit-plans/KHAN-COVERAGE.md` (new) | section 4 as checked data |
| `src/game/beats/TakeawayCard.tsx`, `takeawayModel.ts` (new, pure model) | the card and the next-step table |
| `src/game/beats/parts/types.ts` | `starter` and `learn` optional; `level` `route` |
| `src/game/beats/parts/plan.ts`, `pool.ts` | the adapter from a takeaway row; route cap 12; each unit's rows and pools |
| `src/game/beats/parts/PartsLesson.tsx` | Wrap and "Not cleared yet" render the card; the Reward screen; skips a missing Starter; plays the mechanism player after Practice |
| `src/game/beats/practice/PracticeRunner.tsx` | "Practice more" takes an idea filter. `PracticeLessonEnd` gains `missed`. A lesson run shows the why screen on a wrong answer and writes `skill_got_it` on a clear. `LadderVerdict` unchanged |
| `src/game/content/u1/lessonTrainers.ts`, `src/game/demo/pathwayMap.ts` | mechanism links become beats that end on the player; section 5's merges, optional marks and the new `hidden` field, with its readers |
| the unit pool scripts (`scripts/u<n>_pools.py`; Unit 2 also has `u2_tools_pools.py`, Units 4 and 8 `u4_dec04.py` and `u8_dec04.py`, Unit 5 `u5_pools_nov30.py`; Unit 11 has none) | merged pools. Generated `pools.ts` files are never edited by hand |
| `src/game/app/lessonAlias.ts` (new, only if a merge or split is ticked), and its readers (`app/progress.ts`, the economy, `practice-ladder/revisit.ts`, the lesson route) | section 5's alias table |
| `src/game/resume/sessionLog.ts` (new, pure), `SessionCard.tsx`, `ReturnCard.tsx` (new) | section 3 |
| `src/game/resume/LeaveSheet.tsx` | new first line, the session list, "Done for today"; opens on "an answer has been given" |
| `src/game/beats/BeatRunner.tsx` | `LessonRecap` not mounted for a lesson with a row |
| `scripts/gen_lesson_intro.py`, `LessonPreview.tsx` | the `why` line on Open |
| `src/game/tabs/pathway/PathwayTab.tsx` | mounts the return card (`ReturnCard.tsx`, the "Last time you learned" card) |

`validators.lock.json` is not touched. No new dependency. No route is added, so no row in
`useDocumentTitle.ts`. `beats/template.ts` needs no change: `BeatRunner.tsx` already sends any
lesson with a row to `PartsLesson`.

## 9. Tests to add

- `lessonTakeaway.test.ts`: every path lesson has a row; 2 or 3 points; each 90 characters or
  fewer; every `from` id is in that lesson; every quote is in its source; no unsigned row ships.
- `takeawayCard.test.ts`: the next-step table, every cell; missed lines come from the run's own
  `missed` ids, 2 at most; "No misses this run." when empty; no review line without a memory.
- `lessonBudget.test.ts`: the over-budget list, pinned, shrink only.
- `partsPlayer.test.ts`: a lesson with a player plays it after Practice clears, and the clear
  is banked before it. A wrong answer in a lesson shows the why screen. A clear writes one
  review event.
- `sessionLog.test.ts`: the state table in section 3; a stale log closes at its last active
  time; 2 missed ids a lesson at most; unknown ids dropped; malformed storage reads as empty;
  two users do not see each other; two tabs do not overwrite each other.
- `leaveNoUnload.test.ts`: the source pin on `beforeunload`.
- `lessonAlias.test.ts`: a clear stored under a merged-away id counts for the kept lesson and
  pays nothing twice; storage is never rewritten; an all-optional unit does not block the next.
- Extend `lessonMix.test.ts` and `practiceRun.test.ts` to one lesson per unit.

## 10. Risks

| Risk | Guard |
|---|---|
| A takeaway point states a rule that is wrong, or true for one question only | The owner's signature per block is the gate. The quote check and the critic help find it |
| A merge loses a student's stored progress | Read-side aliases, never a rewrite, and their test. Question ids never change |
| The four-part rule pays differently from today | Step 2 prints both numbers per lesson. The owner picks the rule (open question 15) before step 4 ships |
| 67 lessons change from "open the mechanism" to "questions, then the mechanism" | Pilot unit first. Open question 14 |
| A unit plays worse on the new shape | Take its rows out of `ALL_PARTS`: every lesson with no row plays as before. On the dev server `?parts=0` shows before against after |
| The session log and return card are more than was asked for | They are steps 7 and 8, last in the pilot, and nothing else depends on them (open question 17) |
| About 180 uncommitted files from other runs sit in the tree | Stage by path. Never revert. Rerun generators and compare bytes before and after |
| The 10 Dec dump is stale | Step 2 reruns it and regenerates section 1's table |
| Hiding a side quest drops a Khan row to missing | Step 1's script runs after every subtract |
| The takeaway table is about 200 blocks to sign | The pilot unit first. The owner signs one unit at a time |
| A real-world hook is wrong or dated | `src:` and `says:` required, inside a signed block |
| Units 4-5 and 10-13 still lose their comparison | They go first in step 9 |

## Alternatives considered

| Choice | Taken | Not taken, and why |
|---|---|---|
| Where the takeaway words live | A new table for every unit, which imports the checks of `scripts/u1_lesson_parts.py` | Extending the Unit 1 parts rows to every unit: each row needs a Starter and a Learn figure, new content for about 190 lessons. Reading `pathway-sheet/takeaways.ts`: one line a lesson and no question ids |
| The ending | A new card | Putting the points above `LadderVerdict`: it shows only on in-a-row runs and carries the ladder, which lessons drop |
| Practice length | Clear at 2 or 3, with a cap | Keeping seven slots and in-a-row runs: no worst-case length, so nothing to call manageable |
| Taking a lesson off the main line | The owner picks per line: optional (no alias) or merge (read-side alias) | Rewriting stored ids: it can lose progress and cannot be rolled back |
| Where the `why` line lives | The takeaway table, so one signed block holds every new word of a lesson | The intro table, which would need its own signature gate |
| The session log | Local, per user | Synced: needs a table and RLS (open question 9). None: the fallback if open question 17 is answered "cut" |
| Leaving | Our own sheet | `beforeunload`: the browser's box has fixed wording and blocks |

## Open questions for the owner

**Two kinds.** Questions marked TICK change what students can reach, what is paid, or waive a
bar. They have a recommendation and no default: nothing is built until you answer. The others
are wording and interface choices that can be undone, and the build runs on their default.

1. **TICK. Section 5, the subtract list.** Tick each line you accept, and for each merge say
   "merge" or "make optional" (the cheaper choice: no alias is built). Recommended: merge
   `u3-seq-flip`, `u10-azide` and `u13-mutarotation`; make the rest optional; not the two Unit
   4 merges that cross a checkpoint; the Unit 4 fix; no hide yet.
2. **TICK. Unit 12** optional as a whole? Recommended: yes. Its lost comparison then needs your
   named waiver too.
3. **Starter outside Unit 1.** Default: no. Units 2 to 13 play Open, Learn, Practice, Takeaway,
   Reward.
4. **"Still agree?"** (the opening guess shown back at the end, Units 1 to 3). Default: retire
   it for any lesson with a takeaway row.
5. **Exam hooks.** May an Open line say "Exam 2 in CHEM 241 asks this"? It is true only for
   your course, and the chapter map is by chapter, not by lesson. Default: no exam hooks at
   all. The `exam` tag does not exist until you say yes.
6. **Real-world hooks.** Who writes them? Default: the builder drafts one per lesson with a
   source link and the copied words, and you sign each block.
7. **TICK. Khan rows left out on purpose.** Recommended: waive alcohol, ether and amine naming
   and physical properties by your naming rule; waive nitrate esters and crown ethers; add one
   question each for biological redox and beta-lactams, which double as hooks.
8. **Intramolecular Diels-Alder and regiochemistry.** Default: add 3 questions to
   `u1-da-predict`'s "Practice more", no new lesson.
9. **Sync the session log** so a tutor or professor could see what a student missed? Default:
   no, local only. It would need a table, RLS and its own design.
10. **Where "Done for today" lives.** Default: on the Takeaway card and in the leave sheet
    only, not on the path.
11. **Test-outs for review lessons** (Unit 2 Stage A, Unit 6 Stage A). Default: yes, using the
    existing section test (10 to 15 questions, `tabs/pathway/testOuts.ts`). No new short test.
12. **TICK. Units 11 and 14.** Recommended: hide until they have content. Unit 15 is already
    empty.
13. **Time budget.** Default: the ceilings in section 1 (4.5, 5.5 and 7 minutes).
14. **TICK. Mechanism-linked lessons.** 67 lessons open a mechanism player straight from the
    path and their questions never show. Recommended: yes, make each a lesson: questions
    first, then the player once Practice clears. This needs new code, because the four-part
    engine cannot play a mechanism today. One unit at a time, starting with the pilot.
15. **TICK. What a clear pays in Units 2 to 13.** Recommended: the Unit 1 formula with Learn in
    the Starter's place (meet questions shown, 3 at most, plus `clearAt`, so 2 to 6 steps),
    after you have seen step 2's before and after numbers.
16. **What a lesson keeps from the in-a-row run.** Default: the why screen shows after a wrong
    answer; a lesson clear puts the lesson in the review queue; the ladder, the tiers and
    "Practise again" live in "Practice more" only.
17. **Section 3 as a whole.** One reviewer would cut the session card and the "Last time" card
    and ship "Done for today" as a plain button to the path. Default: keep them, built last
    (steps 7 and 8).

## Review log

13 Dec 2026, two passes, six reviewers. Pass 1 was handed two reviews (comprehension in full,
the design critic to its item 13). Pass 2 read all six from the run journal and handled the
rest. Code claims were rechecked in the repo before each change.

**Pass 1** named the Units 4-5 item, found four engines and the 67 mechanism-linked lessons,
listed every ending, fixed the untrue "progress is saved", wrote the `LessonParts` change, made
TICK questions, defined the session, the next-step table and the alias table, reordered the
build, restated the chemistry gates and recounted Khan (85 rows). It rejected saving the
Practice count (reopens the "localStorage can claim a clear" hole), dropping two-player merges
(the second player stays as a side quest) and reproducing the "12 of 194" search (list lost).

**Pass 2 changed**

- **The four-part engine cannot play a mechanism.** New code is named, the player's place is
  fixed (after Practice clears, not counted), and `u1-allylic` and `u1-x2` are flagged.
- **What moving engines drops**, with a decision each: the why screen, the ladder and tiers,
  the review memory, resume (open question 16). The card's review line had no source.
- **Units 8-9 did not win cleanly.** The round-3 chemistry error is stated and is in step 9.
- **Wrap is split**: Reward is a new screen and each Wrap element has a home. The bar keeps
  four labels. Open's two skips. "Unit quiz" became "Checkpoint", with its lookup.
- **The card's data**: `PracticeLessonEnd` gains `missed`, the borrowed question's miss is not
  listed, clamp, sheet, no-scheme fallback, fit test on the longest row.
- **The table**: `keep` renamed `points`, the generated shape, grammar, own pool only, quote
  normalising, the number rule, "always" refused, who reads which source, the two-ideas rule.
- **The dump** is gitignored, holds no kinds and cannot see a level-0 pool question, so "15
  lessons with no meet question" is suspect. Step 1 extends it. Scripts rerun it.
- **Section 5**: a data model for Optional and Hide, the split rule, 6 merges need an alias,
  "make optional" as the cheaper choice, no merge across a checkpoint (two in Unit 4 do).
- **Khan**: the NAS row is unverified, `u2-nomen` keeps the naming row, Unit 12 optional moves
  3 rows to side, thin has a status, the duplicate vitest gate is gone.
- **Leaving**: `leaveRewardLine` kept, "Leave for now", the resume screen's X, focus mode's
  `beforeunload`, the streak screen before the session card, the shared `anon` key.
- **Exit**: three gates (pilot, unit, all). Duolingo is a score sheet. Line 3 says which nodes
  need rows. Line 7 pins its folders.
- **Smaller**: header bullets, goals and non-goals, alternatives, H2s 7 to 10, bar files, real
  pool script names, Unit 1 rows in step 3, a rollback row, "unit list", rule 1 as "2 or 3",
  the per-unit pool table cut to a summary.

**Pass 2 rejected**

- Never merge (zoom-out 3): not forced. It is now the recommended choice for most lines.
- Cut section 3 (zoom-out 5): kept, last in the pilot, put to the owner (question 17).
- Drop the Khan script (zoom-out 10): kept, the exit gate needs a fixed row list.
- Drop rule 5 and the shrink-only pin (zoom-out 11): kept, `from:` trims a pool with no delete.
- Less detail (zoom-out 21): rejected, the readiness review asked for more.
- Move `why` to the intro table (zoom-out 1): rejected, see Alternatives.
- Given/When/Then journeys (structural 2): rejected, sections 2 and 3 state each case in tables.
- Number every H2 (structural 8): partly. The front sections are never cited by number.
- Add `template.ts` to the files (codebase 1): rejected, `BeatRunner.tsx` routes on the row.
- A score sheet for Chad too (design 17): rejected, X and Y rounds are the practice so far.
- One build row per unit (structural 21): one row kept, with a stop after each unit.

**Not checked**

- That the four-part engine plays no mechanism, and that the path skips the questions of
  mechanism-linked lessons: read from code, not played. Step 2 plays both.
- Whether `normalizeReason` folds subscript digits. Whether the Units 8-9 error was fixed
  after 10 Dec (`PROGRESS.md` has no later entry).
- The "feeds this unit" Khan rows were matched by title only. The over-8 and over-12 counts
  are the 10 Dec dump's.
- **Length.** The spec is about 950 lines, not 500. Reaching 500 means moving sections 4 and 5
  to their own files, which was not done unasked.
