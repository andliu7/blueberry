# Exam prep in Focus: a calm plan, a short checklist, a real celebration

| | |
|---|---|
| State | Design draft. Nothing here is built. No source was edited while writing it |
| Written | 24 Dec 2026 |
| Reads with | `reports/focus-redesign-dec17/research.md` (the one-screen Focus page), `src/game/syllabus/syllabusPlan.ts` (exams already parsed from a syllabus), `classrooms.md` (assigned work), `CLAUDE-blueberry-game.md` |
| Screenshots | `C:/Users/zeusa/Downloads/Projects/grignard/reports/refs-dec24b/exam-*.jpg` (3 files, cited in section 9) |
| Next step | Andrew answers section 10; this is mostly feel and copy, so DESIGN-FIRST says brainstorm-level review is enough until the data parts (section 6) are built |

---

## 0. The request

Andrew, 24 Dec 2026:

- "Exam tmrw. let's make a plan and kill it! You got this. keep it up!" is what Bloom says.
- "start a focus session and plan out which lessons you need to review and maybe give a selection.
  Do you want to review these?"
- Order: "start with weaknesses from before if they want to review, lessons they skipped (from the
  professor hopefully unless they are solo) and then have them choose from a checklist."
- "maybe (not sure if this is information overload or not) but maybe consider having them decide
  ahead of time which units are for each exam and a toggle for whether the final is cumulative or
  more like an exam 4 or smth depending on how many exams they have."
- "Wait idk if bloom should panic. that might make our users panic. blooms should instead reassure
  the user." and "I vote no for panic. there should 100% be some kind of a celebration animation
  though."

## 1. What exists today (read, not run)

| Piece | Where | What it gives this design |
|---|---|---|
| Focus timer, one screen, no scroll | `src/game/tabs/focus/FocusTab.tsx`, `src/lib/focusSession.ts` | Presets, strict mode, a summary line at the end. Andrew, 17 Dec: "just one single page, no scroll, no distractions" |
| Exam date (Charge) | `progress.ts` `examDateFrom` (a journal `settings` event), set on Me (`MeTab.tsx` `ExamSetting`) | One date. The economy's exam window is 14 days (`EXAM_WINDOW_DAYS`, `packages/economy/src/rules.ts:373`); the "Exam" daily goal (60 XP) appears only inside it |
| Exams from a syllabus | `syllabusPlan.ts` `SyllabusExam { date, title, unitIds }` | **Already has units per exam.** A pasted syllabus yields "Exam 2, Feb 6: Units 7, 8". The parser reads "Final", "Midterm 1", "Test 2" (`syllabusParse.ts:200`) |
| Mistakes | `src/game/mistakes/mistakeBank.ts` | One row per missed question: `node`, `misses`, `why` (mixed-up, didn't know, rushed, guessed), `fixedAt`. localStorage today |
| Revisits | `src/game/practice-ladder/` | Skills due for a short revisit, about a week after they were got right |
| Unit exam results | `beats/practice/ExamEnd.tsx` | Per-topic right and wrong after a unit exam run |
| Bloom's moods | `src/game/mascot/berryMood.ts` | `calm`, `focused`, `proud`, `cheer`, `excited`, `happy` exist. So does `stressed`, which this design never uses |
| Celebrations | `tabs/pathway/unlockCelebration.ts`, `mascot/progression/BloomLessonComplete.tsx` (`BloomUnitComplete`) | Andrew, 23 Oct, for path unlocks: "a bright glow and slight celebration (not confetti)" |
| Assigned work | `classrooms.md` `my_class_todo()` | Designed, not built. Until it exists there is no "skipped by the professor" data |

**One honest problem found while reading:** there are two exam dates that do not talk to each
other. `SyllabusSettings.tsx:421` says so to the student: "Your Charge exam date setting is not
changed." This design needs one answer to "when is my next exam". Section 6.1 proposes one.

## 2. The flow in one picture

```
Focus page (one screen, as today)
  └─ a quiet card appears only inside the exam window:
       [Bloom, calm]  "Exam tomorrow? Let's make a plan and kill it."   [Make a plan]
                                                                         [Not now]
       │
       ▼  sheet over Focus (Focus itself still never scrolls)
  1  What is on it?        Units 7, 8 (from your syllabus)       [Change]
       │
  2  "Do you want to review these?"
       Your weak spots      3 lessons   ☑ ☑ ☑          about 25 min
       Assigned, not done   1 lesson    ☑              about 8 min
       Everything else      12 lessons  ▸ (closed list, tick any)
       Fits in: [45 min ▾]                                         [Start]
       │
  3  Focus session runs with the plan as a queue
       Lesson done -> its row ticks, Bloom nods, next row offered
       │
  4  Plan finished -> celebration (section 5), then "You got this. Keep it up!"
```

Three screens of choices at most, and step 1 is usually one tap (Continue) because the units are
pre-filled.

## 3. The screens

### 3.1 The entry card

- **When it shows.** Only when the next exam is inside the 14-day window, and only on Focus. It is
  one card below Start, the size of the blocking pill, so the one-screen rule holds. Outside the
  window, nothing changes on Focus.
- **What Bloom says**, by days left (Andrew's words for tomorrow, and the same voice for the rest):

| Days left | Bloom (mood) | Line |
|---|---|---|
| 0 | `calm` | "Exam today. A short warm-up, then go get it." |
| 1 | `focused` | "Exam tomorrow? Let's make a plan and kill it." |
| 2-6 | `focused` | "Exam in 4 days. A plan now makes the week easy." |
| 7-14 | `calm` | "Exam in 10 days. Want a head start?" |

- **"Not now"** hides the card until tomorrow. No guilt copy ("Are you sure?") and no streak
  threat.

### 3.2 Step 1: what is on the exam

- **Pre-filled** from, in order: the syllabus exam's `unitIds`; else the student's own exam setup
  (section 4); else "the units you have started".
- One row of unit chips, ticked. Tap a chip to drop or add it. **Continue** is the main key.
- This step is skipped entirely when the units came from a syllabus or a setup and the student has
  not asked to change them; a small "Units 7, 8 · Change" line on step 2 replaces it.

### 3.3 Step 2: "Do you want to review these?"

This is Andrew's ordered list. Three groups, always in this order:

1. **Your weak spots.** Lessons in the chosen units with open mistakes, most misses first. A miss
   whose reason was "I did not know this yet" or "I mixed up two ideas" ranks above "I rushed or
   slipped", because the first two are gaps and the third is a slip. Revisits that are due join
   this group. Each row says why it is there: "3 questions missed" or "Revisit due". Ticked by
   default.
2. **Assigned, not done** (in a class) or **Skipped** (solo).
   - In a class: assignments in those units the student has not completed (`my_class_todo()`,
     once Classrooms Phase 1 exists). Row: "Assigned by Prof. Lee, due Feb 3".
   - Solo: lessons behind the student's furthest cleared lesson that are not cleared (passed over
     by a test-out, or opened and left). Row: "You skipped this one".
   - Ticked by default.
3. **Everything else in these units.** A closed list. Open it to tick any. Not ticked by default.

Under the groups: **Fits in: 45 min**, a pill with the Focus presets. Pre-ticking stops when the
estimate fills the time; anything beyond it in groups 1 and 2 is listed but unticked, with the line
"These did not fit in 45 min. Tick any you want." The student always decides; the defaults only
save them work.

**Time estimates.** A lesson's minutes are not stored anywhere I found. Until there is a measured
median per lesson (from the journal's start and clear times, if those are both recorded; I did not
check), the estimate is a flat 8 minutes per lesson and the UI says "about". This number is a
guess and must be replaced by a measurement before it is trusted.

**Nothing to review.** If groups 1 and 2 are empty: Bloom (`proud`) "No weak spots in Units 7 and
8. Want a mixed warm-up instead?" with the unit exam run as the one offer. No invented weaknesses.

### 3.4 Step 3: the session

- **Start** begins a normal Focus session for the chosen length, and the plan becomes a small queue
  card on the Focus screen during the session: the next lesson's name and Open. The ring and the
  clock stay the main thing, as the 17 Dec redesign wants.
- Opening a lesson from the queue uses `hrefForLesson`. Coming back to Focus, the finished row is
  ticked (read from the journal's `node_cleared`, not from a button the student presses).
- Strict mode, if on, allows the Path lessons the plan names; `IN_APP_SURFACES` already has the
  allow list.
- The plan is kept on the device until the exam date passes, so a student can do half today and
  half tomorrow.

## 4. Exam setup ahead of time (optional)

Andrew asked whether choosing units per exam, the number of exams and "is the final cumulative"
would be information overload. My answer: **it is overload at the moment of need, and fine as a
one-time setup that most students never have to touch.**

- **The syllabus already does most of it.** A student who pasted their syllabus has exams with
  units. For them this setup is a review screen, not a form.
- **For everyone else**, the setup lives in Me > Exams (beside the existing exam date), not in the
  exam-prep flow. The flow only links to it ("Not right? Change your exams").
- **The screen:** "How many exams this term?" (a stepper, 1 to 5, default from the syllabus or 3).
  Then one row per exam: a name, a date, and unit chips pre-filled by splitting the course's units
  evenly in course order. The last exam row carries one toggle:
  **Final covers: [Everything] [Just the new units]**. "Everything" is cumulative; "Just the new
  units" makes it behave like one more exam.
- **Cumulative finals in step 2.** For a cumulative final, groups 1 and 2 cover every unit, and
  group 3 is split per earlier exam and closed, so the list does not explode.

## 5. The celebration

Andrew: "there should 100% be some kind of a celebration animation". On 23 Oct, for path unlocks,
he said "slight celebration (not confetti)". These do not conflict: an unlock is a small moment; a
finished exam plan is a big one. Still, whether confetti is allowed here is his call (Q3).

**When it plays:** once, when the last ticked lesson of a plan is cleared. Not per lesson (a nod
and a tick are enough there), and never for "Not now".

**What it is (proposed):**

1. The plan's checklist rows tick down in quick sequence (about 80 ms apart), the way a
   progress tracker fills. Andrew said on 24 Dec that he likes the new progress tracker; this
   reuses its look.
2. Bloom jumps into the ring with the `cheer` mood (bounce, blush, open mouth), using
   `BloomUnitComplete` or its parts, not a new rig.
3. The ring glows and sends out one soft burst of berry-coloured sparks from its edge. This is the
   "not confetti" version. A confetti version is the Q3 alternative.
4. Then the line, held: **"You got this. Keep it up!"** with the plan's real numbers under it:
   "5 lessons, 41 minutes focused, 7 old mistakes fixed." Every number is counted from the journal
   and the mistake bank. Nothing is rounded up.

Reduced motion: no burst and no bounce. Bloom shows `proud`, the rows appear ticked, the line
shows. Sound follows the game's sound setting.

Duration under 2 seconds before the line is readable, so it is a reward, not a wait.

## 6. Data and honesty

### 6.1 One "next exam"

Proposed rule, in one pure function (`nextExam(today)` in a new `src/game/examPrep/nextExam.ts`):

1. the earliest future exam in the saved syllabus plan or the student's exam setup;
2. else the Charge exam date from the journal.

When both exist and disagree, the syllabus or setup wins and the Me screen says which date the
Charge window is using. Whether the Charge window should follow the syllabus is Q5; until
answered, Charge keeps its own date (today's behaviour, unchanged).

### 6.2 Where the plan is kept

On the device (localStorage, `blueberry.examPlan.v1`), like the mistake bank and the syllabus plan.
It is a convenience, not a record: it gates nothing and pays nothing. If it later syncs to the
account, it goes in the student's own row with RLS, as the mistake bank will.

Nothing here touches money or access, so no Edge Function is needed. The class "assigned, not
done" group reads `my_class_todo()`, which `classrooms.md` already secures (the caller's own work
only).

### 6.3 Honesty rules for this feature

Andrew's standing value is honesty and transparency. For exam prep that means:

- **Bloom reassures with true things.** "You fixed 7 old mistakes" is true and calming. "You're
  ready!" or "You'll ace it" is a prediction we cannot make, so Bloom never says it.
- **No readiness percentage.** We do not know how their professor writes exams. A made-up "82%
  ready" would be the most motivating and least honest number on the screen.
- **No panic, no false urgency.** No red countdown, no `stressed` Bloom, no "only 1 day left!"
  styling. The day count is stated plainly, in the same ink as the rest.
- **Every row says why it is there**, so the student can disagree with the plan.
- **Estimates say "about".** Until the time per lesson is measured (3.3), it is labelled as an
  estimate.

## 7. Why these choices (HCI)

| Choice | Concept | Why |
|---|---|---|
| The entry card only appears in the exam window; setup lives in Me | **Progressive disclosure** | A student who is not near an exam never sees any of it. Andrew's "information overload" worry is answered by putting each part where it is needed |
| Groups 1 and 2 pre-ticked; group 3 closed | **Choice overload** (Iyengar and Lepper's 24-versus-6 jam study; Hick's law, decision time grows with the number of options) | The night before an exam, a list of 15 equal checkboxes is a decision the student should not have to make. Two short pre-ticked groups and a closed list keep the visible choice small |
| Rows show the lesson name, a drawing, and "3 questions missed" | **Recognition over recall** (Nielsen's sixth heuristic) | The student does not have to remember which lessons went badly; the app shows them |
| Defaults the student can untick | **Defaults and autonomy** (status-quo bias; self-determination theory) | Good defaults do the work, and the untick keeps the student in charge, which matters more under stress |
| Calm Bloom, no countdown styling | **Arousal and performance** (Yerkes-Dodson: past a point, more anxiety lowers performance) | Andrew's instinct ("that might make our users panic") matches the research: the night before, lowering anxiety helps more than raising urgency |
| The checklist ticks as lessons are cleared | **Goal-gradient effect** | People speed up as a visible goal gets close; a list that ticks down shows the gap closing |
| The celebration at the end, with real numbers | **Peak-end rule** | People judge an experience by its best moment and its end. Ending a hard study night on a real win is what they will remember |

## 8. Build order

1. `nextExam()` and the entry card (no plan yet: "Make a plan" opens step 2 with the units).
2. Step 2 from local data only: mistakes, revisits, solo skips. Flat time estimate, labelled.
3. Session queue on Focus, ticks from the journal.
4. Celebration.
5. Me > Exams setup with the cumulative toggle.
6. Class "assigned, not done" group, after Classrooms Phase 1.
7. Replace the flat estimate with a measured one.

Tests (proposed names): `nextExam.test.ts` (syllabus beats Charge, past dates ignored, local
wall-clock dates as `syllabusPlan.ts` requires), `examPlan.test.ts` (group order, pre-tick stops at
the time budget, "why" text for each row, empty state), `examCelebration.test.ts` (plays once per
plan, numbers come from the journal).

## 9. References

| File | App | What it shows | Link |
|---|---|---|---|
| `exam-nibble-pick-topics.jpg` | Nibble | "What do you want to dive into first?", a short checkbox list, a cap ("up to 3"), Continue disabled until a pick | [Mobbin](https://mobbin.com/screens/aa5859b1-4dbd-45f9-a7f2-c40ce5e99e72) |
| `exam-preply-recommended-chips.jpg` | Preply | "Recommended for your goal" chips, then "Show all": a short recommended set with the full list one tap away | [Mobbin](https://mobbin.com/screens/b7fcb223-785b-4bc6-890f-ec3ae05a0270) |
| `exam-mindvalley-select-topic.jpg` | Mindvalley | the long flat list this design avoids: 15+ equal rows, one choice | [Mobbin](https://mobbin.com/screens/e42fb278-b048-4ff3-9c9b-7785d4edcdbe) |

## 10. Open questions for Andrew

| # | Question | Default if no answer |
|---|---|---|
| Q1 | Bloom's lines in 3.1: keep "kill it" for every day count, or only for tomorrow? | Only for tomorrow, as you wrote it |
| Q2 | Solo "skipped": lessons passed over by a test-out count as skipped? A test-out means they passed, so maybe not | Not counted; only lessons opened and left, or behind the frontier and never cleared |
| Q3 | The celebration: soft spark burst (your 23 Oct "not confetti") or real confetti for this one? | Soft spark burst |
| Q4 | Exam setup in Me > Exams: worth building, given the syllabus already gives units per exam? | Build it after steps 1-4, and only if pilot students without a syllabus ask |
| Q5 | Should the Charge exam window follow the syllabus's next exam? | No change until you say so |
| Q6 | A cap on how many lessons step 2 pre-ticks, beyond the time budget? | No cap other than time |

## 11. Not done, not verified

- Nothing was run. Every "exists" is from reading files.
- I did not check whether the journal records a lesson's start time, which the measured estimate
  needs.
- The 8-minute estimate is a placeholder, not data.
- The HCI citations are standard results, summarised from memory; they are not quoted from
  Andrew's CMSC 434 handbook, which I did not open this session.
