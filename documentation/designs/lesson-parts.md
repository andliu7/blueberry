# Lesson parts

Design, 19 Nov 2026. Status: revised after team review (TA, professor, security, business), for the owner. Nothing here is built.
How a lesson runs today: the engine map from the 19 Nov gauntlet run (two engines behind one route, runs that go to 10, four wrapper screens).

## Why

Andrew, 19 Nov: "the lessons - they might be a bit repetitive right now, perhaps they can be shorter". "I don't think I like the idea of guessing with no penalty (and no progression). I want it to guide the user towards a specific takeaway. maybe there needs to be different parts of lessons. and for simple topics you only need to get it right like twice or something."

Earlier asks this design also carries: mix concepts instead of repeating one idea, give the pKa values when the explanation uses pKa, say what important words mean, use visuals.

Measured today: 9 of 20 Unit 1 lessons run 10 or more questions, `u1-da-predict` asks 14 same-idea questions in a row, and every lesson has 4 wrapper screens.

## The shape

Every lesson has the same four named parts. The student sees the part names on the progress bar.

```
 path -> node sheet -> charge
            |
   +--------v---------+   2 to 3 small steps, hints on, counts.
   | 1. STARTER       |   Step 1 is an idea from an earlier lesson
   +--------+---------+
            |
   +--------v---------+   paced cards: takeaway + picture,
   | 2. LEARN         |   one key word per tap, worked example
   +--------+---------+
            |
   +--------v---------+   mixed questions
   | 3. PRACTICE      |   simple: 2 right, on 2 ideas
   |                  |   hard:   3 right, on 2 ideas
   +---+----------+---+
       | cleared  | 8 asked (simple 6), not cleared
   +---v------+  +v-------------------+
   | 4. WRAP  |  | Not cleared yet    |  Starter stays done.
   | takeaway |  | no XP yet          |  Try again opens on
   | + next   |  +--------------------+  the missed idea
   +---+------+
       |  node_cleared written here, once
       v
     path
```

Time budget: about 3 minutes for a simple lesson and 5 for a hard one, measured on a phone before sign-off. Screens: about 8 simple, about 11 hard. Today's longest is 4 wrappers + 16 questions.

A lesson with no earlier lesson to lean on (the first lesson of a stage, or any lesson where the generator cannot prove step 1) runs **Learn first, then Starter**. That keeps the worked example ahead of the first scored question (TEXT-RULES rule 11).

### 1. Starter

- One guided question, split into 2 or 3 small steps. Each step is a real question the lesson already owns, asked exactly as written.
- Step 1 must test an idea a lesson earlier in the path already taught. The generator records which one (`priorIdea`) and refuses the Starter-first order without it.
- The last step is the question the takeaway answers. After it, the takeaway appears by name.
- Hints: up to 2 per step. Hint 1 says where to look in the picture. Hint 2 states the rule. Neither may contain the text of the right option (generator check). A wrong pick shows hint 1 and "Try again". The answer is never shown until the step is right.
- A step finished on a second or later pick is followed by its say-why step, so finishing by elimination is not enough.
- It counts. Each step fills the progress bar. A wrong pick or a used hint loses the flawless bonus for the lesson. No free guess, no Skip.
- Starter questions do not come back in Practice.

### 2. Learn

Paced cards, one tap each, each card at most 3 sentences and 45 words (rule 7). No question, no score.

1. The takeaway and its picture.
2. One card per key word, up to 3: one plain sentence and one example, bolded once (rule 3).
3. The worked example, one step per tap with its reason, at most 4 taps.
4. One button: "Practice".

The picture is the lesson's worked figure, the reaction walk (`u1-da`) or a drawing the generator makes with RDKit. No picture, no lesson: the generator refuses.

### 3. Practice

**A counted answer** is a question from this lesson, right on the first pick. Not counted: a missed question when it comes back, and the earlier-lesson question. A two-option question counts only when its say-why step is also right.

**Cleared** when all of these hold:

- counted answers reach `clearAt` (simple 2, hard 3);
- the counted answers cover at least 2 different ideas;
- no missed question is still waiting to come back;
- in a hard lesson that owns a drawing or trainer step, one counted answer is that making question.

Other rules:

- A miss does not reset the count. The missed question comes back 2 questions later with the say-why step first, and must be answered right before the lesson can clear.
- Mixed order, built by one pure function before the run starts: no idea and no question type more than 3 in a row, and the first 3 questions cover at least 2 ideas.
- From a stage's second lesson on, one of the first 4 questions tests the takeaway idea of the most recently cleared lesson. It is tagged "From an earlier lesson", gets normal feedback, and does not touch the count either way.
- Cap: 8 questions asked (6 for simple), returns and the earlier-lesson question included. Still not cleared: "Not cleared yet".
- When an explanation uses pKa, the question shows the values it needs, from `packages/curriculum/src/pka.ts`.

**Not cleared yet.** No XP and no `node_cleared`. The Starter stays done and the bookmark holds the lesson at Practice. Two buttons: "See the idea again" (Learn) and "Try again". "Try again" builds a new shuffled queue that opens on the missed idea. Flawless stays lost if it was lost.

A lesson clear is weak proof on its own. It never stands in for a stage quiz or a test-out, and nothing worth money may read it (see "What is trusted").

### 4. Wrap

- The takeaway again, word for word as in Learn, with the same picture small.
- The XP and coin receipt, with the Bloom lesson-complete moment.
- Buttons: "Next lesson" (main, starts the next lesson and shows its opening question, today's `bigIdea`), "Back to path" and "Practice more" (quiet).

### Simple or hard

Per-lesson setting `difficulty: "simple" | "hard"`. The generator sets a default and the owner can override any row:

- **Hard** if the takeaway depends on a condition (cold or warm, which end, which partner), or the student has to draw the answer.
- **Simple** otherwise: one rule, answered by picking.

## What happens to the old screens

| Old screen | Decision | Why |
|---|---|---|
| Opening guess ("Quick guess, not scored") | **Cut.** Replaced by Starter | The owner does not want a free guess. The guess question becomes the last starter step |
| Concept map (shown) | **Merge** into Starter and Learn | Its ideas, in order, are the starter steps. Its last idea is the takeaway. The chain itself is no longer a screen |
| Worked example | **Merge** into Learn | One teaching screen instead of two |
| Bridge line ("Last lesson...") | **Cut** from the lesson. The Wrap of the lesson before now says what is next | Same link, said once |
| "Still agree?" | **Cut** | There is no unscored guess left to revisit |
| Map rebuild | **Cut** from lessons | A fourth wrapper on a lesson that should be short. The `MapBuilder` component stays in the code for a later review stop |
| Runs to 10 (Pro 3, Master 5, Prodigy 10) | **Cut** from lessons. The lesson ends at the clear | "Practice more" on Wrap opens the rest of the pool as free practice: no charge, no pay, best run still saved |
| "Stop here" chip | **Cut** | Nothing to stop |
| Seven-slot lesson plan | **Merge**: those lessons take the same four parts. The trainer or reaction walk becomes the Learn picture or one Practice question | One lesson shape, one ending |
| "How was that?" pace row, streak screen, celebration page | **Keep**, now after Wrap for every lesson | They exist and only half the lessons showed them |
| Stage quizzes, `u1-check`, test-outs, Challenge | **Unchanged** | Not lessons. See owner decision 7 |

## Data each lesson needs

```ts
// src/game/content/u1/lessonParts.ts   GENERATED, never hand-edited
interface LessonParts {
  takeaway: { text: string; idea: number; sources: string[]; quotes: string[] }; // ONE rule with its condition, 20 words or fewer
  order: "starter-first" | "learn-first";                           // learn-first when step 1 has no priorIdea
  starter: { steps: { source: string; hints: [where: string, rule?: string]; priorIdea?: string }[] }; // 2 or 3 steps
  learn: {
    figure: string;                                                 // id of a generated figure
    keyWords: { term: string; means: string; example: string }[];   // 0 to 3
    worked?: { id: string; taps: number };                          // taps 4 or fewer
  };
  difficulty: "simple" | "hard";
  clearAt?: 2 | 3;                                                  // only to override: simple 2, hard 3
  ideaOf: Record<string, number>;                                   // pool entry id -> which idea it tests
  placeholder: true;                                                // draft until the owner signs it off
}
```

Where it comes from:

- A new generator, `scripts/u1_lesson_parts.py`, writes the file. Other units add the same block to their own `scripts/u<n>_pools.py`.
- The first draft of each row is lifted from `content/u1/priming.ts` (3 to 5 ordered ideas per lesson, each with a source question and an exact quote). Ideas become starter steps and `ideaOf` tags. `guess` becomes the last starter step.
- No new chemistry. A takeaway and every hint must be backed by words copied from the lesson's own questions or explanations.
- The generator refuses a row when:
  - a quote is not in its source, a starter source is not in the lesson, or the figure is missing;
  - the takeaway is over 20 words, joins two rules, uses a word that is not plain and not one of its key words, or uses "always" or "never" with no condition;
  - a hint contains the right option's text;
  - Practice has fewer than 2 x `clearAt` unseen questions, or fewer than 2 ideas. The fix is more variants from the pool generator (`u1_pools_ab.py`, `u1_pools_cd.py`), never a hand edit and never a reworded question;
  - an explanation says "pKa" and the prompt does not show values matching `pka.ts`.
- It also reports, for each stage quiz, any lesson takeaway idea the quiz has no question for. The quiz generator must close each gap.
- All student words follow `TEXT-RULES.md`.

## What is trusted

- No new table, RLS policy, grant, money or access check. No new dependency.
- This is **not** "nothing on a server". `node_cleared` syncs to `progress_events`, and the browser inserts its own rows (insert-own RLS, shape check only, `packages/economy/src/journal.ts`). So `stepsInOneSitting`, `flawless` and `cleared` are claims made by the client.
- Rule: nothing worth money (Pro, paid rewards, a public leaderboard) may read XP or a lesson clear until a server derives it.
- The bookmark is student-editable localStorage. It gains `part`, `starterDone`, `flawlessLost` and `hintsUsed`. It never carries the Practice count.
- `node_cleared` is written only by the live, in-memory Practice clear. A bookmark that says Wrap, or holds an unknown or malformed `part`, resumes at Practice (Starter if `starterDone` is not true) and banks nothing.
- `flawlessLost` and `hintsUsed` survive leave-and-resume and "Try again".
- No new analytics event in this build. Starter tries and hint use are not sent through `trackChoice`. If one is added later it is listed here first and stays behind the existing consent and Do Not Track check.

## XP and node_cleared stay honest

- `node_cleared` is written once, when Practice clears. Never at Starter, Learn or "Not cleared yet".
- `stepsInOneSitting` = starter steps + `clearAt`, fixed per lesson. Simple: 2 + 2 = 4. Hard: 3 + 3 = 6. Missing more does not pay more.
- With today's prices (`packages/economy/src/rules.ts`, not edited): flawless simple pays 24 XP (10 + 3 x 3 + 5), flawless hard 30 XP (10 + 5 x 3 + 5). Today a flawless run to 10 pays about 42.
- `flawless` = no wrong pick and no hint in Starter or Practice, across every try of the lesson.
- `cleared` (first-try count) = questions right first try, capped at `stepsInOneSitting`.
- "Practice more" writes no event. A replay of the whole lesson pays the replay rate, as today.
- Daily goal: checked. `goalLessonsPerDay` in `src/game/onboarding/flow.ts` divides by the base first-clear price (10 XP), not by the old 42. Every parts clear pays more than 10, so "about %n lessons a day" stays a ceiling. One test pins that.

## Where the code changes

| File | Change |
|---|---|
| `scripts/u1_lesson_parts.py` (new) | writes `content/u1/lessonParts.ts`, with the refusals above |
| `scripts/u1_pools_ab.py`, `u1_pools_cd.py` | add variants where Practice is under 2 x `clearAt` |
| `scripts/u<n>_pools.py` | parts for the first lesson of each unit placement can start in |
| `beats/parts/plan.ts` (new, pure) | `partsFor(node)`, `clearAtFor(node)`, `mixQueue(pool, parts, earlier, openOnIdea?)`, `isCleared(state)` |
| `beats/parts/StarterPart.tsx`, `LearnPart.tsx`, `WrapPart.tsx`, `NotClearedCard.tsx` (new) | the new screens. Starter reuses `McqRunner` with hints |
| `beats/practice/run.ts` | a lesson run takes `clearAt` and `cap` and ends on `isCleared` or the cap. Exam and Challenge rules untouched |
| `beats/practice/PracticeRunner.tsx` | drops the tier header and "Stop here". Passes the fixed step count. Keeps the `clearNode` and `noteLessonClear` call text |
| `beats/BeatRunner.tsx`, `beats/template.ts` | a node with parts plays the four parts in its `order`. A node without parts plays as today |
| lesson bookmark module | the four new fields and the resume rule |
| `LessonPreview.tsx`, `LessonRecap.tsx`, `beats/priming.ts` | not mounted for a node with parts. Removed once every unit has parts |

## Tests that must change

| Test | Change |
|---|---|
| `practiceRun.test.ts` | lesson cases become: a miss does not reset; clears only on `clearAt` counted answers over 2 ideas with no miss waiting; a returned miss, the earlier-lesson question and a two-option pick without its say-why do not count; ends at the cap. Exam and Challenge cases stay |
| `u1Priming.test.ts`, `u1PrimingPlay.test.ts` | retire the preview, guess and rebuild cases. Quote checks move to `u1LessonParts.test.ts` |
| `u1LessonParts.test.ts` (new) | every playable Unit 1 lesson has parts; quotes are in sources; 2 or 3 starter steps; step 1 has `priorIdea` or the order is learn-first; takeaway 20 words or fewer; a figure; 3 key words or fewer; worked taps 4 or fewer; Practice holds 2 x `clearAt` unseen questions; no starter question in Practice; each stage quiz has a question per takeaway idea |
| `lessonMix.test.ts` (new) | for every Unit 1 queue: no idea and no type more than 3 in a row, 2 ideas in the first 3, one tagged earlier-lesson question in the first 4, a making question in a hard lesson's first 3. "Try again" opens on the missed idea in a new order |
| `lessonTemplate.test.ts`, `u1LessonReach.test.ts`, `beatRunner.test.ts` | Unit 1 nodes plan as four parts. "keeps u1-x2 a lesson" still holds |
| `lessonBanking.test.ts`, `upsellWiring.test.ts` (read source text) | still find `clearNode` and `noteLessonClear`. Add two source-reading pins: the lesson path passes the fixed step count, not `state.answered`; "Practice more" writes no event |
| `lessonSave*.test.ts` | bookmark carries the four fields. No `part` resumes at Practice. A `part` of Wrap, an unknown value or a malformed one resumes at Practice or Starter and never calls `clearNode`. `flawlessLost` survives resume and "Try again" |
| `packages/economy/test/xp.test.ts` | one case each for a 4-step and a 6-step clear, and: the lowest parts clear pays at least the base the daily goal divides by. Rules untouched |
| new, rendered | Wrap, the "Not cleared yet" card, the Starter hint flow, the Learn cards |

## Unit 1, lesson by lesson

The takeaway drafts are **not ready**. The review found that several join two or three ideas, use words no card defines, or would teach something wrong. Each must be redrafted by the generator as one "when you see X, do Y" rule, from the course's own quoted words, then signed by the owner. The Fix column says what the redraft must solve. No chemistry is rewritten in this document.

| # | Lesson | Takeaway (old draft) | Fix before sign-off | Level |
|---|---|---|---|---|
| 1 | `u1-allylic` | A charge next to a C=C is shared by two carbons, as one blend of both contributors. | none found | simple, learn-first |
| 2 | `u1-rank-cation` | Score each cation on resonance, then on substitution. | Reads as a strict order. Must agree with the owner's 3 Nov ladder (allyl about level with secondary) | hard |
| 3 | `u1-rank-anion` | Alkyl groups hurt a carbanion, while resonance and more s character steady it. | Three ideas. "s character" undefined. Pick one rule, the rest are key words | hard |
| 4 | `u1-rank-radical` (branch) | Radicals follow the cation trend, and allylic or benzylic resonance beats substitution. | Same strict-order problem as #2 | hard |
| 5 | `u1-12v14` | Protonating an end carbon leaves an allylic cation, and bromide at C2 or C4 gives the 1,2 or 1,4 product. | Two ideas. Depends on which end, so hard | **hard** (was simple) |
| 6 | `u1-kvt` | Cold keeps the product that forms fastest, and warm, reversible conditions give the most stable one. | Split into one rule with its condition | hard |
| 7 | `u1-energy-diagram` | TS height tells you speed, and product depth tells you stability. | "TS" undefined. "Height" must be the climb from the start to the TS, not absolute height | simple |
| 8 | `u1-hx-dienes` | Make the best allylic cation first, then cold gives the 1,2 product and warm gives the more substituted alkene. | Names one product by position and one by stability, which teaches "kinetic = 1,2". Name both the same way | hard, drawing |
| 9 | `u1-x2` | X₂ adds 1,2 or 1,4 by the same allylic cation as HX. | Check "the same allylic cation as HX" against the lesson's own explanation. Drop it if the course does not say it | hard, drawing |
| 10 | `u1-nbs` (branch) | NBS holds Br₂ at a trace, so addition stalls and a radical chain swaps the allylic H for Br. | Two ideas. Needs pool variants (5 questions) | simple |
| 11 | `u1-nbs-practice` (branch) | Draw both contributors of the allylic radical, and expect two products only when its two ends differ. | none found. Needs `ideaOf` tags | hard, drawing |
| 12 | `u1-mo` | n p orbitals make n π MOs, ψk has k minus 1 nodes, and filling them shows the HOMO and LUMO. | Three ideas, four terms. One rule, 3 key words at most. If that cannot hold, split the lesson (owner decision 12) | hard |
| 13 | `u1-da` | The diene's HOMO meets the dienophile's LUMO, two new σ bonds form, and the product is a cyclohexene. | Three ideas. HOMO and LUMO must be key words. Needs pool variants | simple, reaction walk |
| 14 | `u1-dienes` | A diene reacts only if it can reach s-cis, and locked s-cis is fastest. | Needs pool variants | simple |
| 15 | `u1-dienophiles` | Withdrawing groups on the dienophile lower its LUMO and speed the reaction, and a donor slows it. | Absolute with no condition, and #19 contradicts it. State the normal case as the condition. Needs pool variants | **hard** (was simple) |
| 16 | `u1-da-predict` | Number C1 to C6, join C1-C6 and C4-C5, and put the new C=C at C2-C3. | none found | hard, drawing |
| 17 | `u1-da-stereo` | Both new bonds form on one face, so cis stays cis, and endo forms faster than exo. | Two ideas. "endo" undefined. An absolute with no condition | hard |
| 18 | `u1-da-3d` | The ring keeps the dienophile's cis or trans relationship, drawn with wedges and dashes. | none found | hard, drawing |
| 19 | `u1-ied` (branch) | none | One question cannot prove anything. Becomes a mention, like `u1-poly`. Its question moves into the `u1-dienophiles` pool | not playable |
| 20 | `u1-poly` (branch) | none | none | not playable |

Count: 5 simple, 13 hard, 2 not playable. Simple runs S2, L, P2, W. Hard runs S3, L, P3, W.

Known thin spots: `u1-energy-diagram`, `u1-mo` and `u1-nbs-practice` tag all 12 choice questions with one concept id, so they need `ideaOf` tags to mix at all. The four 5-question lessons (`u1-nbs`, `u1-da`, `u1-dienes`, `u1-dienophiles`) need variants: 6 questions for a simple lesson, 9 for a hard one.

## Team review

A = accepted, P = accepted in part, R = rejected.

**TA**

1. **A.** Scored Starter before any teaching. Step 1 must be an earlier-lesson idea, or the lesson runs Learn first. The stake stays, since the owner does not want a free guess.
2. **A.** Takeaways with two or three ideas and undefined words. All flagged in the table, and the generator now refuses them. Splitting `u1-mo` is left to the owner (decision 12).
3. **A.** Bank-nothing with a reset is the quit point. A miss no longer resets, and "Try again" opens on the missed idea.
4. **A.** Learn was overloaded. It is paced cards now.
5. **A.** Two in a row is weak proof. The clear needs 2 ideas and no missed question waiting.
6. **A.** Earlier-lesson question is tagged and does not touch the count. Hint 1 is where to look, hint 2 is the rule.

**Professor**

1. **A.** Guessers clear too often. Two ideas, say-why on two-option questions, and the earlier-lesson and returned questions do not count. Decision 9 is flipped.
2. **A.** Takeaways that teach a misconception (#2, #4, #7, #8, #9, #15, #17). Flagged row by row. None is rewritten here, because that chemistry must come from the course's words and the owner.
3. **A.** One decision rule with its condition per takeaway is now a generator refusal.
4. **A.** Step 1 tied to an earlier lesson, say-why after a second-pick finish, worked example first where nothing earlier exists.
5. **A.** The earlier-lesson question is drawn from the last cleared lesson's takeaway idea, and each stage quiz must hold one question per takeaway.
6. **A.** `u1-ied` becomes a mention, Practice needs 2 x `clearAt` unseen questions, `u1-12v14` and `u1-dienophiles` are hard.

**Security**

1. **A.** "Nothing is stored on a server" was wrong. Corrected in "What is trusted", with the nothing-worth-money rule.
2. **A.** Only the live Practice clear banks. A Wrap, unknown or malformed `part` never does. Test added.
3. **A.** `flawlessLost` and `hintsUsed` persist across resume and "Try again".
4. **P.** A lesson clear is stated as weak proof and "Try again" reshuffles. No cooldown: it punishes the struggling student more than the guesser, and the stricter clear already does the work.
5. **A.** Both source-reading pins added to `lessonBanking.test.ts`.
6. **A.** No new analytics event in this build, and any later one goes behind the existing consent check.

**Business**

1. **P.** The fail now keeps the Starter done and resumes at Practice, and a miss no longer resets. No effort payout: `node_cleared` is the only pay event, and paying for a fail can be farmed.
2. **A.** Same change as TA 6.
3. **A.** Ship gate: the first lesson of every unit placement can start in has parts before this ships.
4. **R.** Checked the code. The goal line divides by the 10 XP base, not by 42, so it does not move. A test pins it.
5. **A.** 3 minutes simple, 5 hard, worked example capped at 4 taps, measured on a phone.
6. **P.** "Next lesson" is now the main Wrap button. Share is left out: it is a fourth control on a short screen and needs a public page to link to. Queued as its own piece.

## Owner decisions assumed

Each is a guess made to finish the design. Any can be flipped without redoing the rest.

1. **"Right twice" means 2 right in total, on 2 different ideas, with every missed question answered right when it comes back.** Changed from 2 in a row after review. A miss costs the flawless bonus and has to be repaired, and it does not wipe the count.
2. **Starter stake is the flawless bonus.** No charge, coin or heart is taken.
3. **Starter does not count toward the 2 or 3.** It moves the bar and the pay.
4. **The simple or hard rule**, and the Level column. 5 simple, 13 hard.
5. **Lessons pay less than a run to 10 did** (24 or 30 XP flawless, not about 42). Raising the price per step is a separate owner change in `rules.ts`.
6. **Master and Prodigy leave lessons.** "Practice more" is free and unpaid.
7. **Stage quizzes keep their rules and look**, and gain one question per lesson takeaway.
8. **Map rebuild and "Still agree?" are gone from lessons.**
9. **The earlier-lesson question is asked but not counted.** Flipped after review.
10. **Not cleared after 8 questions (6 for simple) ends the try** with no XP. The Starter stays done.
11. **A hard lesson with a drawing must include one in the clear.**
12. **`u1-mo` stays one lesson** unless its takeaway cannot fit one rule and 3 key words. Then it splits in two.
13. **`u1-ied` becomes a mention**, not a lesson. Its one question joins `u1-dienophiles`.
14. **Every takeaway is redrafted and signed by the owner** before its `placeholder` flag comes off.
15. **Part names shown to students**: Starter, Learn, Practice, Wrap.
16. **Other units keep today's lesson** except the first lesson of each unit placement can start in.
17. **No share button on Wrap in this build.**

## Build brief

In order. Each line is done when its tests pass. Do not edit `rules.ts`, generated files or the Exam and Challenge rules.

1. **Generator.** Write `scripts/u1_lesson_parts.py` to emit `src/game/content/u1/lessonParts.ts` in the `LessonParts` shape, drafted from `content/u1/priming.ts`, with every refusal listed under "Data each lesson needs". Every row ships `placeholder: true`.
2. **Pools.** In `u1_pools_ab.py` and `u1_pools_cd.py`, add RDKit-derived variants until each lesson's Practice has 2 x `clearAt` unseen questions on 2 or more ideas, and add `ideaOf` tags. Move the `u1-ied` question into `u1-dienophiles` and make `u1-ied` a mention. Regenerate, never hand-edit.
3. **Plan (pure).** `beats/parts/plan.ts`: `partsFor`, `clearAtFor`, `mixQueue` (no idea or type more than 3 in a row, 2 ideas in the first 3, one tagged earlier-lesson question in the first 4, a making question in a hard lesson's first 3, optional open-on-idea) and `isCleared`.
4. **Clear rule.** In `beats/practice/run.ts`, a lesson run ends on `isCleared` or the cap (6 simple, 8 hard). Counted = this lesson's question, right first pick, with say-why right on a two-option question. Not counted: returned misses and the earlier-lesson question. A miss does not reset, returns 2 later, and blocks the clear until right.
5. **Screens.** Build `StarterPart` (hint 1 where to look, hint 2 the rule, say-why after a second-pick finish), `LearnPart` (paced cards, 45 words each, worked example 4 taps or fewer), `WrapPart` ("Next lesson", "Back to path", "Practice more") and `NotClearedCard` ("See the idea again", "Try again" with a reshuffled queue opening on the missed idea). 44px targets, 4.5:1 contrast, reduced motion respected, TEXT-RULES on every word.
6. **Wiring.** `BeatRunner.tsx` and `template.ts` play the four parts in the row's `order` for a node with parts, and today's lesson for a node without. Drop the tier header and "Stop here" from `PracticeRunner.tsx`.
7. **Banking.** `node_cleared` is written once, only from the live Practice clear, with `stepsInOneSitting` = starter steps + `clearAt`. "Practice more" writes no event. Keep the `clearNode` and `noteLessonClear` call text. No new analytics event.
8. **Bookmark.** Add `part`, `starterDone`, `flawlessLost`, `hintsUsed`. Never store the Practice count. Wrap, unknown or malformed `part` resumes at Practice (Starter if `starterDone` is not true) and banks nothing. `flawlessLost` survives resume and "Try again".
9. **Tests.** Make every change in "Tests that must change", then run `npx tsc -b` and the full `npm test` once (`bootLoader.test.ts` stays red on purpose).
10. **Ship gates.** Parts exist for the first lesson of every unit placement can start in. A simple lesson takes about 3 minutes and a hard one about 5 on a 390x844 phone. The owner has signed every takeaway. Nothing that grants money or access reads XP or a lesson clear.
