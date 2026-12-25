# Classrooms: design

| | |
|---|---|
| State | Draft, reviewed once by isolated Goldfish reviewers and revised. Awaiting owner answers (section 14). **(24 Dec, Andrew)** his answers to retries, chat default, retention, TAs and late joiners are folded in, each marked; pricing is in `classroom-pricing.md`. These edits have not had a Goldfish pass. Nothing is built. No migration applied, no Edge Function deployed |
| Written | 17 Dec 2026 (gauntlet dec17, piece classrooms-design). Round 2 folded in the review |
| Draft SQL | `documentation/designs/classrooms.draft.sql`. A draft, NOT in `supabase/migrations/`, never applied. Split by phase (section 5.8) |
| Review | `documentation/designs/classrooms.review.md` holds the findings (R1-R30). Section 15 answers each one, plus R31-R32 from the 18 Dec gauntlet critic |
| Brainstorm | Waived: the owner's 16 Dec request (memory `classrooms-feature`) and the 17 Dec privacy rule (`20261217120000_account_settings.sql` header) fix the direction |
| Bar | Google Classroom assignment, due date, join-by-code and review flows (Mobbin, section 2); Gradescope's online assignment, release and regrade flow (product knowledge, Gradescope is not on Mobbin) |

GoldfishContext for any later review (paths under `grignard/grignard-app-source/`):
`documentation/CLAUDE-blueberry-game.md`, `documentation/DATA-MODEL.md`, `documentation/STATUS.md`,
`documentation/INHERITED-DECISIONS.md`, `documentation/designs/sandbox-reaction-trainer.md`,
`supabase/migrations/20261217120000_account_settings.sql`.

**Ready to build:** Phases 0 and 1 once the owner answers Q2 and Q16 (or accepts their defaults)
and the prerequisite migrations in section 5.8 are confirmed live. Phases 2 to 4 are designed
but get one more Goldfish pass before their SQL is copied into a migration, because they depend
on Q1, Q4 and Q6 to Q9.

---

## 0. The request

Owner, 16 Dec 2026, and the brief for this run:

1. Tutors and teachers create a class and add students with a code.
2. Class chat among students.
3. Assign reactions, pKa values and units, with due dates.
4. Teacher-made quizzes, beyond flashcards.
5. Closed-book quizzes where the teacher picks the allowed aids (for example the periodic table).
6. Mechanism and synthesis questions must be right on the first try.
7. A custom pKa table per class.
8. Recommend guides, cards and game modes.
9. Privacy (owner, 17 Dec): the teacher sees the real name only of students in their own class;
   classmates see display names and pictures, never the real name.
10. It is part of the business model: sold to professors as a subscription (memory `queue-dec-15`).

## 1. Goals, non-goals, measures

### 1.1 What it is, in a teacher's words

"I make a class, put the code on my first slide, and by Thursday 40 students are in. I assign
Unit 3 and the SN1 and E1 mechanisms due Friday. Before the midterm I write a 10 question quiz with
the periodic table allowed and nothing else, and the mechanism question counts only if they push
it right the first time. On Monday I open the grades page and see who did it, and that most people
who missed Q4 picked the same wrong answer."

(Reaction assignments cover the mechanisms the sandbox trainer has today: the nine Unit 0 SN2,
SN1, E1 and E2 entries in `src/game/sandbox/mechanisms/u0.generated.ts`. More arrive as the
sandbox trainer's generator covers more units.)

### 1.2 Goals

- G1. A class exists in under a minute and students join with one code or one link.
- G2. Assigned Blueberry content (lessons, units, reactions, quizzes) shows up on each student's
  own screens with its due date, and completion is detected without a "Turn in" step.
- G3. Answer keys a teacher writes (mcq, number, structure, pKa) never reach a student's browser
  before release, and the one-try rule is enforced by the server for every question. Mechanism and
  route questions are graded against the public reaction library, whose arrows already ship in the
  app bundle for the sandbox; for those, the server enforces the single try but the answer is
  studyable, like a textbook mechanism. The quiz runner itself never sends or imports a key.
- G4. Real names follow the privacy rule in 0.9 by construction (a function that only a teacher of
  that class can call, and only the owner can make someone a teacher), not by convention in the
  client.
- G5. Chat is safe enough to leave on: filtered on write, rate limited, reportable, and every
  message removable by the teacher. It ships only after the owner answers Q6 (age).

### 1.3 Non-goals (this design)

- No LMS integration (Canvas, Blackboard LTI, Google Classroom roster sync). Section 13, deferred.
- No direct messages between students. The class chat is the only student-to-student channel.
  The flagged Messages tab (`src/game/tabs/messages/MessagesTab.tsx`) is a separate surface and is
  not touched.
- No proctoring. "Closed book" controls what Blueberry shows; it cannot stop a second device.
  The teacher is told so in the quiz builder (section 7.4).
- No free-text or drawn-on-paper answers that a person grades. Every question type is machine
  graded. A teacher who wants essays uses their LMS.
- No teacher-authored mechanisms. Teachers pick from the reaction library, whose arrows are
  generated and checked by RDKit (`scripts/gen_mechanisms.py`, sandbox design section 8).
- No partial credit and no second tries (Q4). Every question is one response.
- No guests. A guest account (commit `69de28e`, "Continue as guest") cannot create, join or chat.
- No class billing in Phases 0 to 4. Section 12, Phase 5, and owner question Q1.

### 1.4 Measures

| Measure | Target | Read from |
|---|---|---|
| Create class to first student joined | median under 24 h | `classes.created_at`, first `class_members.joined_at` |
| Join success on first code entry | 95 percent | `class_join_attempts` (every try is logged, section 5.4) |
| Assignments with at least one completion | 80 percent within the due date | `class_gradebook` |
| Answer-key leaks | 0 | RLS test `supabase/rls-tests/classrooms_p2.sql` check 20 |
| Chat messages hidden by reports or teacher | under 1 percent | `class_messages.hidden_at` |

## 2. The bar, and how this beats it

Mobbin flows read on 17 Dec (all Google Classroom, web): "Creating an assignment", "Adding a due
date", "Scheduling an assignment", "Joining a class as a student", "Resetting a class code",
"Reviewing a student work", "Submitting a work"; and Teachable "Adding a quiz" for quiz authoring.

What the bar does well, which we keep:

| Bar | What it does | Kept as |
|---|---|---|
| Classroom, class code card | Code on the stream page; menu: copy code, copy invite link, reset code, turn off | Same four actions on the class header (section 6.2) |
| Classroom, join dialog | Shows "You're signed in as" before you join, with Switch account | Join screen shows the account AND the exact name the teacher will see (beats it, section 6.3) |
| Classroom, assignment sheet | Title, instructions, For, Assign to, Points, Due, "Close submissions after due date", Topic, Schedule | Same fields minus Points and Rubric (Blueberry content is graded by the content); Topic becomes Unit (section 7.1) |
| Classroom, To review | Per assignment: Turned in / Assigned / Graded counts | Same three counts, refreshed every 30 s, with no "Turn in" step (section 7.5) |
| Classroom, Upcoming card | Next due work on the stream | "Due soon" strip at the top of the class and on the student's Path (section 6.4) |
| Gradescope, online assignment | Time limit, one submission, release grades manually, per-question statistics, regrade requests, per-student extensions | All five (sections 7.3, 7.5, 7.6) |
| Teachable quiz block | Question, answers, tick the correct ones, "Instant answer feedback" switch | Same editor shape; feedback switch becomes "Show results: right away / when I release" |

Where it beats the bar:

1. **Work is the content, not an attachment.** Classroom attaches a PDF and waits for "Turn in".
   Here the assignment IS a Blueberry lesson, reaction or quiz, and finishing it is the turn in.
2. **Auto-graded chemistry.** Gradescope grades free-form work by hand with a rubric. Every
   question here is graded by the server: structures as InChI, mechanisms as accepted arrow sets
   generated with RDKit, so a 300 student class costs the teacher no grading time.
3. **The common wrong answer, named.** Per-question stats show the most common wrong response,
   which Classroom cannot know and Gradescope needs answer groups set up by hand to show.
4. **Privacy shown before it happens.** The join screen says "Dr. Lee will see your name as
   Andrew Liu. Classmates see andrew_l." Neither bar tells the student this.
5. **The class pKa values travel.** A student who taps "Use my class's pKa values" gets the
   professor's numbers in every lesson, card and drill, not only in the class.

## 3. What already exists (reused, not rebuilt)

Checked against the repo on 17 Dec (round 2).

| Need | Existing piece | Path |
|---|---|---|
| Who is staff | `is_staff()`, roster-driven roles | `supabase/migrations/20260815064800_grants_and_roles.sql` |
| Who is a tutor | `is_tutor()`, `current_tutor_id()`, the email-keyed `public.tutors` roster | `supabase/migrations/20261024120000_tutoring.sql` |
| Refusing guest JWTs | `coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false` | `20261007120000_office_hours.sql` line 66 |
| Display name, picture, real name | `profiles.full_name`, `display_name`, `avatar_url`; view `public_profiles(id, display_name, avatar_url)` | `20261217120000_account_settings.sql` (written, not applied) |
| Word filter | `display_name_blocked_terms`, `fold_display_name()`, and the per-word split `enforce_display_name()` already does | same file |
| Completion signals | `progress_events` journal: `node_cleared` and `tested_out` are written in production (`progress.ts`). `unit_cleared` and `quiz_passed` are NOT (only the dev beta snapshot writes `unit_cleared`), so unit completion is computed from lessons (section 5.4) | `20261023120000_progress_events.sql`, `packages/economy/src/journal.ts`, `src/game/app/progress.ts` |
| Writing a journal event | `progress.append(event)` on the progress source | `src/game/app/progress.ts` (`ProgressSource.append`) |
| Units and their lessons | `PATHWAY_UNITS`, a node's `playable` link | `src/game/demo/pathwayMap.ts` |
| Mechanism trainer | Mechanism mode, device-local progress (`markProgress(id, "done" or "watched")`), nine generated Unit 0 mechanisms with per-step symmetry classes | `src/game/sandbox/MechanismMode.tsx`, `mechanismProgress.ts`, `mechanisms/u0.generated.ts`, `u0.index.generated.ts` |
| Mechanism grading | `gradeDrawing(step, drawn, symmetry?)`, `canonicalArrowKey` | `src/game/tabs/trainer/grade.ts`, `tabs/trainer/equivalence.ts` (both import chem-core) |
| pKa values | `user_pka_settings(preset_id, overrides, sheet_values)`, `PKA_PRESETS`, `resolvePka`, sync | `20261023130000_user_pka_settings.sql`, `src/game/settings/pka.ts`, `pkaSync.ts` |
| Hiding tools in a test | `AssessmentScope`, `REFERENCE_TOOLS` (periodic, spectra), `visibleTools()`; `TOOL_TABS` (periodic, search, spectra) | `src/game/app/ui/toolAccess.tsx`, `src/game/app/routes.ts` |
| Graders | MCQ `gradeMcq`; structure `gradeDrawing(drawn, expected, stereo)` on InChI from Ketcher's Indigo; route `gradeRoute` | `src/game/beats/mcq/grade.ts`, `beats/draw/grade.ts`, `beats/route/grade.ts` |
| Pure code shared by Edge Functions and vitest | `_shared/*.ts` with no imports and no Deno globals | `supabase/functions/_shared/passLength.ts`, pinned by `src/test/semesterPass.test.ts` |
| Caller's JWT plus service role in one function | `userClient(authHeader)`, `serviceClient()`, `json`, `CORS` | `supabase/functions/_shared/billing.ts`, used by `delete-account` and `stripe-portal` |
| Group chat UI | Multi-person thread with faces and a bubbles variant | `src/components/ui/group-chat.tsx` |
| Guides, decks | `LESSON_TOPICS` (id per guide), `DECKS` and `findDeck(id)` | `src/data/lessonTopics.ts`, `src/data/decks/index.ts` |
| RLS test harness | Plain SQL, raises on failure, rolled back; seeded `md5(email)::uuid` users | `supabase/rls-tests/*.sql`, `supabase/seed.sql` |
| Game routes | `Route` union, `parseHash`, `hrefForLesson`, `hrefForSandbox`, `hrefForWheel` and friends | `src/game/app/routes.ts`; titles keyed `"app/..."` in `src/lib/useDocumentTitle.ts` |

## 4. Alternatives considered

| Option | Why not |
|---|---|
| A. Integrate with Google Classroom / Canvas instead of building classes | Needs OAuth scopes and LTI 1.3 certification per school; tutors (half the target) have no LMS; does not give in-app assignments, pKa values or chat. Kept as a later export (section 13) |
| B. Let teachers read `progress_events` of their students through an RLS policy | Exposes every event a student ever wrote (spending, chests, lessons outside the class) and every column. A `security definer` function returns only assigned items after the join date (section 5.4) |
| C. Widen `profiles` with a "teacher may select" policy, as the account settings header suggested | RLS filters rows, not columns: the teacher would also read email, institution, major and pre-health track. `class_roster()` returns the minimum. This departs from the header's wording on purpose; its intent (teacher sees full name, only for own class) is kept |
| D. Grade quizzes in the browser like lessons | The key would ship to the client, and the one-try rule would be a client promise. Fails G3 and the server-enforcement non-negotiable |
| E. Chat through an Edge Function | A `before insert` trigger does the same checks with no cold start and no extra deploy, the same pattern as `enforce_display_name()`. Realtime delivery already respects RLS |
| F. AI moderation of every chat message | Costs tokens per message against a 25 USD/day ceiling for no proven problem. Word filter + reports + teacher controls first; revisit with data (Q8) |
| G. A separate "teacher" app or site | Doubles the shell. Teacher screens are routes in the same game, gated by `class_members.role` |
| H. One generic `class_items` table for assignments, recommendations and quizzes | Different lifecycles (due dates and completion vs a pinned link vs a graded attempt). Three small tables read more plainly than one table of nullable columns |
| I. A `class_completions` table filled by an insert trigger on `progress_events` (R6) | Cheapest reads, and Realtime-publishable. But it puts a trigger on every journal write of every user, so a bug there breaks progress sync for the whole app, and it needs a backfill whenever an assignment is created. Chosen instead: one set-based gradebook query plus a partial index, timed against a seeded 500 x 60 class in Phase 1. If that test misses its 1 s budget, this option is the fallback, not a redesign |
| J. A `class:<id>` pKa preset resolved live from a cached class table (round 1) | `pkaPreset()` falls back to the course worksheet for any unknown id, so the preset would be erased on reload; it also threads class state through every pKa read. Chosen instead: copy the class values into the student's own `user_pka_settings` row (section 7.2) |
| K. Let teachers write questions and keys through PostgREST, validated by a client call first | The validator becomes a convention. Chosen instead: the `class-quiz` Edge Function is the only writer of questions and keys (section 8) |

## 5. Data model and security

The full SQL is in `classrooms.draft.sql`. Section 5.4 and the SQL agree on every signature; if they
ever differ, the SQL is the source of truth and `src/test/classroomsSqlMirror.test.ts` fails.

### 5.1 Tables

| Table | Phase | One row per | Key columns |
|---|---|---|---|
| `teacher_roster` | 0 | allowed class creator who is not staff or a tutor | `email` PK, `note`, `added_at`. No API access |
| `classes` | 0 | class | `id`, `name` (1-80), `section` (0-40), `owner_id`, `join_code` (unique, 7 chars from an unambiguous alphabet), `join_enabled`, `chat_mode` ('on','teachers_only','off'), `archived_at` |
| `class_members` | 0 | person in a class | PK (`class_id`, `user_id`), `role` ('teacher','student'), `joined_at`, `muted_until` |
| `class_role_changes` | 0 | role change | `class_id`, `user_id`, `old_role`, `new_role`, `by_user`, `at`. Written by trigger |
| `class_join_attempts` | 0 | join or preview try | `user_id`, `at`, `ok`. For the rate limit and measure 1.4 |
| `class_catalog` | 1 | assignable item | PK (`kind`, `ref_id`), `unit_id`, `title`. Generated from `PATHWAY_UNITS` and the mechanism index (section 7.1) |
| `class_assignments` | 1 | assigned item | `id`, `class_id`, `kind` ('lesson','unit','reaction'; Phase 2 adds 'quiz'), `ref_id`, `title`, `instructions` (0-2000), `available_at`, `due_at`, `close_after_due`, `created_by` |
| `class_recommendations` | 1b | pinned suggestion | `id`, `class_id`, `kind` ('guide','deck','mode','lesson','reaction'), `ref_id`, `note` (0-280), `position` |
| `class_assignment_extensions` | 2 | student exception | PK (`assignment_id`, `user_id`), `due_at`, `time_multiplier` (1.0 to 3.0) |
| `class_pka_tables` | 2 | class | PK `class_id`, `overrides` jsonb, `sheet_values` jsonb (same shape and 4 KB cap as `user_pka_settings`), `updated_at` |
| `class_quizzes` | 2 | quiz | `id`, `class_id`, `title`, `time_limit_minutes` (null or 1-240), `allowed_aids` text[], `results` ('immediate','on_release'), `closed_at`, `released_at`, `shuffle` |
| `class_quiz_questions` | 2 | question | `id`, `quiz_id`, `position`, `kind` ('mcq','number','structure','pka'; Phase 3 adds 'route','mechanism'), `prompt` jsonb (what the student sees), `points` (1-100) |
| `class_quiz_keys` | 2 | question | PK `question_id`, `key` jsonb. NO student access of any kind; written only by the Edge Function |
| `class_quiz_attempts` | 2 | student per quiz | `id`, unique (`quiz_id`, `user_id`), `started_at`, `deadline_at`, `order_seed`, `submitted_at` |
| `class_quiz_responses` | 2 | answer | PK (`attempt_id`, `question_id`): one response per question, ever. **(24 Dec, Andrew)** with per-assignment retries the PK gains `try_no` (8.3). `response` jsonb, `correct`, `points_awarded`, `override_points`, `override_note`, `regrade_request` (0-500) |
| `class_quiz_regrades` | 3 | key change | `question_id`, `by_user`, `at`, `old_key`, `new_key` |
| `class_messages` | 4 | chat message | `id` bigint identity, `class_id`, `user_id`, `body` (1-1000), `created_at`, `hidden_at`, `hidden_by`, `hidden_reason` |
| `class_message_reports` | 4 | report | PK (`message_id`, `reporter_id`), `reason` ('rude','spam','cheating','other'), `at` |

`prompt` and `key` per question kind (enforced by `_shared/classQuiz.ts`, which the Edge Function
runs on every save, plus a `jsonb_typeof` and size check in SQL):

| Kind | `prompt` (student sees) | `key` (never sent before release) | Graded by |
|---|---|---|---|
| mcq | `{ text, choices: [string], multi }` | `{ correct: [index] }` | set equality of indexes |
| number | `{ text, unit? }` | `{ value, tolerance }` | absolute difference within tolerance |
| structure | `{ text, startSmiles? }` | `{ inchi, stereo: bool }`, the InChI of the teacher's drawing | the `beats/draw/grade.ts` rule (section 8.3) |
| pka | `{ rungId, ask: 'value' or 'stronger', otherRungId? }` | `{ value, tolerance }` or `{ stronger: rungId }`, computed from the class pKa table when saved | as number / as mcq |
| route (Phase 3) | `{ text, startSmiles, targetSmiles, reagentIds: [string], steps }` | `{ accepted: [[reagentId]] }` | exact sequence match against any accepted sequence |
| mechanism (Phase 3) | `{ reactionId }` (the library's start state, loaded by id) | `{ steps: [{ accepted: [[arrowKey]] }] }`, canonical arrow keys copied from the library entry when the question is saved | set match per step on canonical keys (section 8.3) |

Chemistry provenance, stated plainly:

- Structure keys and responses are InChI strings computed in the browser by Ketcher's Indigo, the
  same path every drawn answer in Blueberry uses today (`beats/draw/grade.ts`). The picture the
  student sees is the teacher's own drawing.
- Mechanism and route keys are copied from library entries that `scripts/gen_mechanisms.py`
  generated and checked with RDKit.
- pKa questions use the existing rungs, drawn from their stored SMILES.
- A teacher's own prompt text and pKa numbers are the teacher's claim, and the student sees them
  labelled "From your teacher".

### 5.2 Helper functions (security definer, the recursion trap)

A policy on `class_members` that reads `class_members` recurses (the same trap
`current_user_role()` exists for). So every policy calls one of these, all `stable security definer
set search_path = ''`, executable by `authenticated` only (revoked from `public` and `anon`):

- `not_guest() returns boolean`: the caller's JWT is not anonymous (the office hours rule).
- `is_class_member(p_class uuid)`: caller has a row, any role.
- `is_class_teacher(p_class uuid)`: caller's row has role 'teacher'.
- `is_class_owner(p_class uuid)`: caller is `classes.owner_id`.
- `assignment_class`, `quiz_class`, `question_class`, `message_class`: look up the parent class
  without tripping the child table's own policy. Each returns null unless the caller is a member of
  that class, so they cannot be used to map an id to a class from outside (R9).

### 5.3 RLS policies

"Member" = `is_class_member(class_id)`. "Teacher" = `is_class_teacher(class_id)`. "Owner" =
`is_class_owner(class_id)`. "Staff" = `is_staff()`. No table or function grants anything to `anon`
or `public`. Writes not listed are denied.

| Table | Select | Insert | Update | Delete |
|---|---|---|---|---|
| `teacher_roster` | none (definer functions only) | none | none | none |
| `classes` | member or staff. `join_code` is column-revoked; read through `class_header()` | `create_class()` RPC only | teacher: `name`, `section`, `join_enabled`, `chat_mode`; owner only: `archived_at` (trigger `classes_guard`, which also re-checks the 20-class cap on unarchive) | none (archive instead) |
| `class_members` | member (columns `class_id`, `user_id`, `role`, `joined_at` only) | `join_class()` RPC only | teacher: `muted_until`; owner only: `role` (trigger `class_members_guard`; every role change logged to `class_role_changes`) | teacher (remove a student); self (leave). The owner cannot leave or be removed except by account deletion (section 5.7) |
| `class_role_changes` | owner; staff | trigger only | none | none |
| `class_join_attempts` | staff | definer functions | none | none |
| `class_catalog` | any signed-in non-guest | migration only | none | none |
| `class_assignments` | teacher; student only when `available_at <= now()` | teacher; `ref_id` must exist in `class_catalog` for its kind, or be a quiz of the same class (trigger `class_assignments_guard`); `created_by` is set by the trigger | teacher | teacher |
| `class_recommendations` | member | teacher; `ref_id` checked against the closed lists in 7.7 by a check constraint per kind | teacher | teacher |
| `class_assignment_extensions` | teacher; the student it names | teacher, and `user_id` must be a student of that class | teacher | teacher |
| `class_pka_tables` | member | teacher | teacher | teacher |
| `class_quizzes` | teacher; student only when an assignment with `kind='quiz'` and `ref_id = id` is available | teacher | teacher | teacher, only while no attempt exists |
| `class_quiz_questions` | teacher. Students receive prompts from the Edge Function inside their attempt | Edge Function only | Edge Function only | Edge Function only, while no attempt exists |
| `class_quiz_keys` | teacher | Edge Function only | Edge Function only (save before start; `regrade` after) | Edge Function only |
| `class_quiz_attempts` | own row; teacher | Edge Function only | Edge Function only | none |
| `class_quiz_responses` | own rows once results are visible: the quiz is closed for the whole class (`quiz_closed()`, section 7.5) and either `results='immediate'` or `released_at` is set; teacher | Edge Function only | teacher: `override_points`, `override_note`; student: `regrade_request` on own row once results are visible (trigger `class_responses_guard` keeps each side to its columns) | none |
| `class_quiz_regrades` | teacher | Edge Function only | none | none |
| `class_messages` | member, and not hidden (teacher and staff also see hidden) | non-guest member, `user_id = auth.uid()`, passes the trigger (section 9) | teacher or staff: `hidden_at`, `hidden_by`, `hidden_reason` | none |
| `class_message_reports` | teacher; staff; own reports | member, `reporter_id = auth.uid()`, not on own message | none | none |

Two things are deliberately locked once students have started: question edits and key edits
(otherwise a key change after students answered silently changes scores). A teacher who finds a
wrong key uses `override_points` per response, or the `regrade` action (section 8.1), which
re-grades every response to that question and logs it.

### 5.4 Functions that cross the privacy line, or the trust line

These are the only ways data about one person reaches another. Each is `security definer`, checks
the caller first, returns the minimum columns, and is revoked from `public` and `anon`.
Signatures match the SQL exactly.

| Function | Caller check | Returns |
|---|---|---|
| `create_class(p_name text, p_section text) returns uuid` | non-guest; `can_create_class()` (section 5.6); max 20 active classes per owner | the new class id |
| `class_join_preview(p_code text) returns table (status text, class_id uuid, class_name text, class_section text, teacher_display text, your_full_name text, your_display_name text)` | signed in, non-guest | `status` is 'ok', 'no_class' or 'rate_limited'. Never raises for a wrong code, so the failed try it logs is committed (R1). A disabled or archived class reads as 'no_class', so a code's existence is not leaked |
| `join_class(p_code text) returns table (status text, class_id uuid)` | same | `status` 'ok', 'already_member', 'no_class', 'rate_limited' or 'full' (500 members). Logs every try |
| `reset_join_code(p_class uuid) returns text` | teacher | new code |
| `class_header(p_class uuid) returns table (id, name, section, owner_id, join_code, join_enabled, chat_mode, archived_at, i_teach, i_own)` | member | `join_code` only for teachers |
| `class_roster(p_class uuid) returns table (user_id, role, full_name, display_name, avatar_url, joined_at, muted_until)` | member | `full_name` and `muted_until` are null unless the caller teaches `p_class`. THE place the privacy rule lives |
| `my_class_memberships() returns table (class_id, role, joined_at, muted_until)` | signed in | the caller's own rows |
| `transfer_class_ownership(p_class uuid, p_new_owner uuid) returns void` | owner; new owner is already a teacher of the class | moves `owner_id`, logs the change (section 5.7) |
| `class_gradebook(p_class uuid) returns table (user_id, assignment_id, status, completed_at, score, max_score)` | teacher | per student per assignment, one set-based query. `status` in 'not_started','done','late','missing','joined_late'. `score` null until Phase 2 |
| `class_work_counts(p_class uuid) returns table (assignment_id, done, late, missing, assigned)` | teacher | the Work tab's three counts, the cheap call the teacher's page polls every 30 s while visible |
| `my_class_todo() returns table (class_id, class_name, assignment_id, title, kind, ref_id, due_at, status)` | signed in | the caller's own work across classes |
| `quiz_question_stats(p_quiz uuid) returns table (question_id, answered, correct, top_wrong jsonb)` (Phase 2) | teacher | per question; `top_wrong` is the three most common wrong responses with counts, no names |

Completion, read from `progress_events` for an event that counts (both times below must be on or
after `since = greatest(assignment.available_at, member.joined_at)`):

| Assignment kind | Done when |
|---|---|
| lesson | `node_cleared` with `event->>'nodeId' = ref_id`, or `tested_out` whose `nodeIds` contains it |
| unit | every lesson that `class_catalog` lists under that unit is done by the lesson rule. Done at the time of the last of them |
| reaction | `reaction_pushed` (new journal kind, section 10.3) with `reactionId = ref_id` |
| quiz (Phase 2) | a `class_quiz_attempts` row with `submitted_at` set, or a timed attempt past `deadline_at` |

Which time counts (R5). `progress_events.at` is set by the student's device; `received_at` is set by
the server when the event syncs.

- **Counting at all**: the event's `received_at >= since` AND its `at >= since`. Work done before
  joining and synced late does not count (its `at` is early); work claimed after joining but synced
  before joining cannot exist.
- **Late or on time**: judged on `least(at, received_at)`. Offline work done before the due date
  and synced after it counts as on time, which is the honest reading of an offline app. A student
  who edits their device clock can still claim an early time; that is stated to the teacher.
- **Joined late**: a student whose `joined_at` is after the effective due date shows
  'joined_late', never 'missing'. Finishing it shows 'late'.
- **Late joiners and late work (24 Dec, Andrew).** His rules: show work assigned before a student
  joined and encourage them to do it; late work never reveals answers; the teacher sets late
  penalties; a student who switched in late can be given full credit, a student who simply did not
  do the work does not get points back. So:
  - Work assigned before a student joined shows to them under "Assigned before you joined", open
    to do, with a short nudge ("Worth doing: it is on your exam"). It is not hidden (the Duolingo
    choice) and not marked missing.
  - Doing late work never shows the key or per-question right and wrong while the work is still
    open to classmates; the quiz rules in 7.5 apply unchanged to late attempts.
  - Each assignment gains a teacher-set late rule: `late_penalty_pct` (0 to 100, default 0) and
    `late_until` (null means late work is accepted until the term ends). Proposed columns on
    `class_assignments`, Phase 2.
  - **Full credit for late joiners is the teacher's grant, per student**, from the student's row:
    "Excuse late penalty (joined late)". It is offered only when the student's `joined_at` is after
    the work's `available_at`; for anyone else the teacher uses an extension (7.6). Every grant is
    logged with who gave it. A student cannot claim it themselves.

Honesty note shown to the teacher on the grades page: "Lessons, units and reactions are reported by
each student's app, including when they were done. Quiz scores and times are recorded by
Blueberry's server."

Performance (R6). The gradebook is one set-based query over members x assignments, joined to a
pre-filtered set of completion events. Phase 1 adds a partial index
`progress_events (user_id, kind, received_at) where kind in ('node_cleared','tested_out','reaction_pushed')`.
Phase 1's done-when includes a timed test: a seeded class of 500 students x 60 assignments x 200
events each returns `class_gradebook` in under 1 s and `class_work_counts` in under 300 ms on the
local database. Missing that budget switches to Alternative I.

### 5.5 Column grants (RLS filters rows, not columns)

- `classes.join_code`: never granted to `authenticated`; read only through `class_header`, which
  returns it to teachers only. A student who can read the code could leak it after a reset.
- `class_members`: `grant select (class_id, user_id, role, joined_at)`; `muted_until` is read
  through `class_roster` (teacher) or `my_class_memberships` (self). `grant update (role,
  muted_until)`, narrowed per person by `class_members_guard`.
- `class_assignments`: `grant insert` on every column except `created_by`, which the trigger sets.
- `class_quiz_questions`, `class_quiz_keys`, `class_quiz_attempts`: select only. The service role
  writes.
- `class_quiz_responses`: `grant update (override_points, override_note, regrade_request)`;
  `correct` and `points_awarded` are written only by the service role.
- `class_messages`: `grant insert (class_id, body)`; `user_id` defaults to `auth.uid()`.

### 5.6 Who may create a class

`can_create_class()` returns true when the caller is not a guest and is staff, or `is_tutor()`,
or has a row in `teacher_roster(email, note, added_at)`, which mirrors `staff_roster` (owner adds
rows in the dashboard; no API write). Later, a paid teacher plan adds "or has an active
`entitlements` row with `plan = 'teacher'`" (Phase 5). Recommended over "anyone may create a class"
because an open create button turns class chat into an unmoderated group chat for anyone. Owner
question Q2.

`teacher_roster` is kept although `public.tutors` is also an email roster: tutors carry pay and
timezone fields and are managed in the tutoring admin, while the first paying customer is a
professor who is not a tutor. One three-column table is the cheapest way to let that person in.

### 5.7 Owner lifecycle

- **Co-teachers.** Only the owner can change anyone's `role`. A co-teacher can do everything else
  a teacher can (assign, grade, hide, mute, reset the code, turn joining off) except archive or
  transfer the class. Every role change is logged. The People tab tells the owner, before they
  confirm "Make co-teacher": "Co-teachers see every student's real name."
- **Professor and TAs (24 Dec, Andrew).** Andrew: "professors are the top ... and then they can
  have several TAs to help with grading". So a class has one **professor** (the owner) and any
  number of **TAs** under them, replacing the flat "co-teacher". `class_members.role` becomes
  ('professor','ta','student'); the owner is always the professor. What a TA can do is section
  7.8. The real-name warning still shows before "Make TA". Not in the first slice.
- **Transfer.** `transfer_class_ownership` moves ownership to an existing co-teacher. The old owner
  stays a teacher.
- **Owner account deletion.** The existing `delete-account` Edge Function gains one check before it
  deletes: if the caller owns a class that is not archived and has students, it refuses with "You
  own classes with students. Transfer or archive them first." (Q14). Archived classes, and classes
  with no students, are deleted with the account by cascade.
- **The delete guard and cascades.** `class_members_delete_guard` only refuses an owner's own
  membership delete while the owner's `auth.users` row still exists. Inside an account-deletion
  cascade that row is already gone in the deleting transaction, so cascade order no longer matters
  (R12). RLS check 9 deletes an owner's account and asserts it succeeds.

### 5.8 Prerequisites and the per-phase SQL manifest

Prerequisite migrations, each confirmed live with `supabase migration list` before Phase 0's
migration is written (STATUS.md's 25 Oct check listed them as not live):

| Needed by | Migration | Provides |
|---|---|---|
| Phase 0 | `20260815064800_grants_and_roles.sql` | `is_staff()` |
| Phase 0 | `20261024120000_tutoring.sql` | `is_tutor()` |
| Phase 0 | `20261217120000_account_settings.sql` | `display_name`, `full_name`, `public_profiles`, word filter |
| Phase 1 | `20261023120000_progress_events.sql` | the journal, and progress sync live in the app |
| Phase 2 | `20261023130000_user_pka_settings.sql` | the student pKa row the class values copy into |

Each phase is one migration file, copied from the draft's matching part and nothing else:

| Phase | Migration file | Draft parts |
|---|---|---|
| 0 | `supabase/migrations/<date>_classrooms_p0_spine.sql` | Part 0 (helpers) and Part 1 (roster, classes, members, join, roster functions, owner lifecycle) |
| 1 | `<date>_classrooms_p1_assign.sql` | Part 2 (catalog, assignments, Phase 1 gradebook without quiz rows, counts, to-do, index) |
| 1b | `<date>_classrooms_p1b_recommend.sql` | Part 3 (recommendations) |
| 2 | `<date>_classrooms_p2_quizzes.sql` | Part 4 (extensions, class pKa table, quizzes, `create or replace` of the gradebook and to-do with quiz rows, `quiz` added to the assignment kind check) |
| 3 | `<date>_classrooms_p3_chemistry.sql` | Part 5 (route and mechanism kinds, regrade log) |
| 4 | `<date>_classrooms_p4_chat.sql` | Part 6 (chat, reports, guard, hide broadcast) |

No part reads a table from a later part, so each file applies on its own.

## 6. Screens and routes

### 6.1 Routes

Added to the `Route` union in `src/game/app/routes.ts`, one new kind, full screen like the sandbox,
so the five-tab bar stays five:

```
{ kind: "classes"; view: ClassView }
type ClassView =
  | { page: "list" }                                   #/app/classes
  | { page: "join"; code: string | null }              #/app/classes/join, #/app/classes/join/K7QXM2P
  | { page: "class"; classId: string; tab: ClassTab }  #/app/classes/<id>[/work|chat|people|grades|settings]
  | { page: "assign"; classId: string; assignmentId: string | null }   #/app/classes/<id>/assign[/<aid>]
  | { page: "quiz-edit"; classId: string; quizId: string | null }      #/app/classes/<id>/quiz/new, /quiz/<qid>/edit
  | { page: "quiz"; classId: string; quizId: string }  #/app/classes/<id>/quiz/<qid>   (the runner)
type ClassTab = "work" | "chat" | "people" | "grades" | "settings"
```

`hrefForClass(view)` builds every hash; `parseHash` maps `head === "classes"`. A malformed id or tab
falls back to `{ page: "list" }`, never a 404 (routes.ts's existing rule). `src/lib/useDocumentTitle.ts`
gets `"app/classes": "Classes"` in `TITLES` and `["app/classes/", "Classes"]` in `PREFIXES`, placed
before the `"app/"` prefix. Teacher-only pages (`assign`, `quiz-edit`, `grades`, `settings`) render
the class's Work tab for a non-teacher; the database refuses the writes regardless.

No feature flag. `FlagId` names a tab surface with a "not open yet" notice, and classes are a route,
not a tab. What gates the feature is the server: nobody can create a class unless
`can_create_class()` says so, and nobody sees a class they are not in. The client mirrors that:

- The side menu (`app/ui/SideMenu.tsx`) shows a "Classes" row only when the signed-in, non-guest
  user is in a class (`my_class_memberships()` non-empty) or may create one (`can_create_class()`).
- Everyone else reaches classes only through an invite link or the "Join a class" row in Settings.

Entry points: the side menu row above; a "Due soon" strip on the Path tab when `my_class_todo()`
returns anything due in 7 days; an invite link `#/app/classes/join/<code>`.

A guest or signed-out visitor who opens an invite link sees the join page with the class name
hidden and one action, "Make a free account to join", which opens the sign-in flow. The code is
kept in session storage (the funnel's pattern) and the join page reopens after sign-in.

### 6.2 Class page (one screen, tabs on top)

Phone first (390 wide), the same layout widened at 1440.

- Header: class name, section, teacher display name. Teachers also see the code chip with a menu:
  Copy code, Copy invite link, Reset code, Turn off joining (the Classroom menu).
- Work (default): "Due soon" first, then by unit. Each row: kind icon, title, due date, and for a
  student a status chip (To do / Done / Late / Missing / Joined late); for a teacher the three
  counts Done / Assigned / Late, polled from `class_work_counts` every 30 s while the tab is visible.
  Teachers get one primary button, "Assign", bottom-anchored on phones (owner preference for
  bottom-anchored UI). Recommendations (Phase 1b) sit in a "Your teacher suggests" strip under
  Due soon.
- Chat (Phase 4): section 9.
- People: teachers see real name with display name under it, labelled "Name as the student entered
  it"; students see display names and pictures only. Teachers get Remove and Mute per row; the
  owner also gets "Make co-teacher" and "Transfer ownership".
- Grades (teacher): student by assignment grid, Export CSV (built in the browser from
  `class_gradebook` and `class_roster`, real names included, since the teacher may already see
  them).
- Settings (teacher): name, section, chat mode, class pKa values (Phase 2), archive (owner only).

### 6.3 Join

Code field (7 characters, case-insensitive, spaces ignored) and Join. After a valid code, before
anything is written, `class_join_preview` fills a confirm card:

> **Orgo II, section 0102**, taught by Dr. Lee.
> Your teacher will see your name as **Andrew Liu**. Classmates will see **andrew_l**.
> [Change my name or display name] [Join class]

If `full_name` is empty the card says "Your teacher will see your display name, andrew_l, until you
add your name in Settings." `status` maps to copy in `api.ts`: 'no_class' "No class has that code.
Codes are 7 letters and numbers; check with your teacher."; 'rate_limited' "Too many tries. Wait a
few minutes and try again."; 'full' "This class is full. Ask your teacher."

### 6.4 Student surfaces outside the class

- Path tab: the "Due soon" strip (max 3 rows). Tap opens the item at its normal route, built by the
  route helpers, never by hand: `hrefForLesson(node)` for lessons, the unit's first unfinished
  lesson for units, `hrefForSandbox("mechanism", id)` for reactions.
- Assigned lessons carry a small "Assigned by <class>" tag on the lesson intro, so the student knows
  why it is there.
- Pro-only content: a student without Pro sees an assigned Pro item with the normal paywall. The
  assignment picker marks Pro items with the line "Students without Pro will see the paywall for
  this." No per-class count of who pays is shown to anyone (R15; Q1 decides who pays).

## 7. Teacher flows

### 7.1 Assign

One sheet (`#/app/classes/<id>/assign`), the Classroom sheet adapted:

1. What: a picker with tabs Lessons / Units / Reactions (Phase 2 adds Quizzes), search across all.
   Its rows are `class_catalog`, which the client also has as the TypeScript modules it is built
   from:
   - lessons: every pathway node with a `playable` link in `PATHWAY_UNITS`
     (`src/game/demo/pathwayMap.ts`); `ref_id` is the node id (`u3-directing` form; the older
     `lesson:<topic>` ids are not in the catalog and cannot be assigned);
   - units: `PATHWAY_UNITS` ids, with `unit_id` on each lesson row giving the unit's lesson list;
   - reactions: sandbox mechanism ids from `MECHANISM_INDEX_U0` (and later units' indexes).
   `scripts/gen_class_catalog.ts` writes the catalog's `insert` rows into the Phase 1 migration;
   `src/test/classCatalog.test.ts` fails if they differ from the TypeScript sources.
2. Instructions (optional, plain text, 2000 max).
3. Opens: now or a scheduled date and time (Classroom "Schedule").
4. Due: date and time, in the teacher's time zone, shown to each student in theirs. Optional.
5. "Close after due date" (quizzes only; lessons stay playable, they just count as late).
6. Assign. Toast "Assigned to 40 students", undo for 5 s (deletes the row).

Bulk assignment of a unit's lessons one by one is not built; a teacher who wants per-lesson due
dates assigns the lessons.

### 7.2 Class pKa values (Phase 2)

Settings, "Class pKa values". Starts as a copy of the course worksheet preset; edited with the same
`PkaSettings.tsx` ladder and paste box, writing to `class_pka_tables` instead of
`user_pka_settings`.

Students see "Use Orgo II's pKa values" on the class page. Tapping it copies the class `overrides`
and `sheet_values` into the student's own pKa settings through the existing `pkaSync.ts` path, so
the student's preset id stays a real `PKA_PRESETS` id and nothing in `pka.ts` resolves a class. The
client remembers which class and `updated_at` it copied (localStorage key
`blueberry.pka.classCopy.v1`, `{ classId, updatedAt }`). When the class table's `updated_at` is
newer, the class page shows "Your teacher changed the pKa values. Update mine." Leaving the class
changes nothing: the values are the student's own now, and "Reset to course values" already exists.

"Assign pKa values" makes a quiz of `pka` questions over the rungs the teacher ticks, with keys
computed from the class table when saved, and assigns it with kind `quiz`. There is no separate
`pka_set` kind.

### 7.3 Quiz builder (Phase 2; route and mechanism in Phase 3)

`#/app/classes/<id>/quiz/new`. The Teachable block editor shape: a list of question cards, "New
question" at the end, each card has a kind picker, prompt, answer input and points. Each card saves
through the Edge Function's `save_question` action, which validates and stores prompt and key
together.

- mcq: choices with a tick per correct one; "more than one correct" switch.
- number: value and tolerance (default 0.5 for pKa-like numbers).
- structure: the teacher draws the answer in the sandbox molecule editor (lazy, Ketcher rule);
  Ketcher's Indigo makes the InChI; "stereo counts" switch.
- pka: pick rungs; ask value or "which is stronger".
- route: start and target from the reaction library; reagent bank is the library's; accepted
  sequences come from the route spec. Teacher may add distractor reagents from the same bank.
- mechanism: pick a reaction from the sandbox mechanism list; its steps' accepted arrows become the
  key as canonical arrow keys.

Quiz settings panel: Time limit (none, or minutes); Allowed aids (section 7.4); Show results
("Right away" or "When I release"); Shuffle questions. Under Show results the builder says: "Right
away shows each student their score as soon as they submit. Which questions they got right, and the
answers, wait until the quiz has closed for everyone, so nobody can pass them on." Under the due
date: "Class chat pauses while this quiz is open (section 9.1). Set a due date with Close after due,
or close the quiz yourself, to bring it back." Preview runs the quiz as a student with the
key visible in a side strip.

Every question is answered once. The builder states it once, at the top: "Each question counts on
the first answer. Mechanism and synthesis questions must be right the first time." Q4 asks whether
the owner wants retries for other kinds; until then there are none, and the schema has no try
counter to misuse.

### 7.4 Closed book: allowed aids

`allowed_aids` is a subset of: `periodic` (periodic table), `spectra` (NMR and IR), `pka_table`
(the class pKa values as a read-only sheet). Default: none.

Client, an allow-list. The quiz runner wraps itself in `<AssessmentScope allowed={aids}>`.
`toolAccess.tsx` gains an optional `allowed` set: `visibleTools(assessment, allowed)` returns only
the `TOOL_TABS` entries whose id is in `allowed`, so Reaction search, and any tool added later, is
hidden unless a teacher allowed it by name. Called without `allowed`, it behaves exactly as today.
`pka_table` is not a tool tab: the runner renders it itself as a sheet, using the existing pKa
ladder read-only with the values the Edge Function returned.

The runner is a full-screen route with no tab bar and no side menu, the lesson's shape, so the only
exits are the allowed aids and Leave. Glossary and naming are pages, not aids; reaching them would
mean leaving the quiz, so they are not offered.

Server: the Edge Function returns the pKa sheet only when `pka_table` is allowed, and never returns
hints, explanations or the library's step-by-step feedback during an attempt.

Said to the teacher in the builder, under the aids list: "Blueberry hides everything you have not
allowed. It cannot see other tabs, devices or books. For a proctored exam, run it in the room."

### 7.5 Grades and statistics

- Grid: rows students (real names, teacher only), columns assignments; cells show Done / Late /
  Missing / Joined late or the quiz score. Click a quiz cell: that student's responses, with
  Override points and a note.
- Per quiz: per-question percent correct and the top three wrong answers (`quiz_question_stats`),
  each rendered in its kind's form (a structure is drawn, an arrow set is drawn on the start state).
- Closed for everyone (gauntlet fix, 18 Dec): no answer key, and no per-question right or wrong,
  reaches any student while a classmate can still answer. `quiz_closed(quiz)` is true when the
  teacher pressed "Close quiz" (`closed_at` set), or when the assignment has a due date with
  `close_after_due` and that date and every student's extended due date have passed; in both cases
  no attempt may still be inside its own timed deadline. A quiz with no due date stays open until the
  teacher closes it. Closing is final: `start` and `answer` refuse once it is closed.
- What a student sees, and when:

  | Results setting | Quiz still open | Closed for everyone |
  |---|---|---|
  | Right away | after Submit: their total score only. No per-question right or wrong, no key | their responses, right or wrong per question, and the key for the questions they answered |
  | When I release | nothing | the same, once the teacher releases |

- Release: "Release results" sets `released_at`, and only once `quiz_closed` is true; before that the
  button reads "Close the quiz first, so nobody still taking it sees the answers" and the
  `class_quizzes_guard` trigger refuses a `released_at` set early. The `review` action returns
  responses and the key, not a select policy, and checks the same rule (section 8.1).

### 7.6 Regrades and extensions (Phase 2)

- Regrade request: once a student's results are visible (after close for right away, or after release), they may
  write one request per question (500 characters). It shows as a badge on the teacher's quiz page.
  The teacher overrides points or replies in the note.
- Extensions: per student per assignment, from the student's row in the Grades grid ("Give an
  extension" sheet, `src/game/classes/ExtensionSheet.tsx`): a new due date, and for timed quizzes a
  time multiplier (for disability accommodations; 1.5x and 2x are the common cases).

### 7.7 Recommend (Phase 1b)

Work tab, "Suggest". Each kind has one id source and one link builder:

| `kind` | `ref_id` source | Opens with |
|---|---|---|
| guide | `LESSON_TOPICS[].id` (`src/data/lessonTopics.ts`) | the site guide page for that section |
| deck | `DECKS[].id` (`src/data/decks/index.ts`, `findDeck`) | the cards tab on that deck |
| mode | closed list: `challenge`, `wheel`, `mistakes`, `sandbox-mechanism`, `focus` | `hrefForChallenge`, `hrefForWheel()`, `hrefForMistakes()`, `hrefForSandbox("mechanism")`, the Focus tool |
| lesson | `class_catalog` lesson ids | `hrefForLesson` |
| reaction | `class_catalog` reaction ids | `hrefForSandbox("mechanism", id)` |

`mode` values are a check constraint in SQL. Guide and deck ids are checked by the client picker
only; a stale id renders as "This suggestion is no longer available" rather than a broken link,
which is acceptable because a suggestion carries no grade. Optional 280-character note. Shown to
students in the "Your teacher suggests" strip. No completion tracking: a suggestion is not homework.

### 7.8 TAs and split grading (24 Dec, Andrew)

Andrew: "usually for graded assignments TAs get a certain page or part allocated to them and then
they grade that specific part for many students ... make it easier on the TAs without compromising
things like privacy and security."

**How Gradescope does it (researched 24 Dec).** Read on Boston University's Gradescope guide
([bu.edu](https://www.bu.edu/tech/services/teaching/assessment/grading-support-tools/gradescope/services-teaching-assessment-grading-support-tools-gradescope-gradescope-faculty-tutorials/grading-in-gradescope)):

- Grading is **by question, not by student**. A grader opens Grade Submissions, picks a question,
  and presses Next Ungraded to move to another student's answer to that same question. BU's guide:
  "Moving to the Next Ungraded submission avoids more than one person grading the same submission at
  the same time."
- **Rubrics are shared and live.** Changing a rubric item updates every answer that already got
  that mark, so a fix made by one TA reaches the answers another TA graded.
- The **Question Submissions Index** lists each answer's grader, score and whether it is graded;
  students never see who graded them. All instructors, TAs and readers can see regrade requests.
- Anonymous grading (names hidden from graders) needs Gradescope's Institutional licence, and then
  grading by section is turned off (from a Gradescope guide search snippet; the official guide
  pages refused my fetch with 403, so this point is **not confirmed** on Gradescope's own site).
- A UBC pilot report found two TAs sometimes graded the same answer and one overwrote the other
  (search snippet, not opened).
- Not confirmed: how Gradescope formally assigns a question to a named TA. The guides I could read
  describe graders choosing a question, not being assigned one.

**What Blueberry does.** Most Blueberry quiz kinds are graded by the server (8.3), so TAs grade
less than in Gradescope. TA grading is for overrides, regrade requests and any free-text kind added
later. The design follows Gradescope's shape:

- **Grade by question.** The teacher's quiz page gains "Grade by question": pick a question, see
  each student's answer to it one at a time, Next ungraded. Names are hidden by default in this
  view (the answer is what is graded); a "Show name" key reveals it and is logged.
- **Questions can be assigned to TAs.** The professor may assign each question to one or more TAs
  (`class_quiz_question_graders`, Phase 3: `question_id`, `user_id`). Assignment is a to-do, not a
  wall: any TA of the class can still grade any question, because a TA out sick should not block
  grades. Two TAs on one answer are kept apart by a short claim (`claimed_by`, `claimed_until`, 2
  minutes) set when the answer opens, which is the overwrite UBC saw.
- **Per-question progress** on the quiz page: graded, left, and who graded what (the Question
  Submissions Index idea). Students never see grader names.
- **What a TA can and cannot do.** Can: see the roster with real names (as co-teachers do today),
  grade and override points with a note, answer regrade requests, see the Grades grid. Cannot:
  change a question's key (regrade stays professor-only, because it changes every student's
  score), release results, change late rules, delete or archive the class, promote anyone, export
  grades. The professor can widen this later per TA; the first build ships these defaults.
- **Every override records who made it** (`override_by` beside `override_points`, Phase 2), shown
  to the professor.

**Canvas (ELMS) without hurting privacy.** The safe first step is the grades CSV (N3): the
professor downloads it and uploads it to Canvas. TAs do not need a Canvas link at all for that.
LTI 1.3, which would let Canvas open Blueberry and receive grades directly, waits until a school
asks and will install it (`feed-and-classrooms-brainstorm.md` 1.6). Nothing here sends student data
to Canvas without the professor pressing export.

Security: the grader table and the claim columns are written through the `class-quiz` Edge
Function only; RLS lets a class's professor and TAs read them; students have no select on either.
The column grant on `class_quiz_responses` gains `override_by` as server-written only.

## 8. Edge Function: `class-quiz` (Phase 2)

One function, `supabase/functions/class-quiz/index.ts`, JWT verified by Supabase (default
`verify_jwt = true`). It uses `userClient(authHeader)` and `serviceClient()` from
`_shared/billing.ts`: every action first checks the caller with their own JWT client
(`is_class_member` or `is_class_teacher`, `not_guest`), then uses the service role to read keys and
to write questions, keys, attempts and responses. It is the only writer of those four tables.

### 8.1 Actions

`POST { action, ... }`. Responses are `{ ok: true, ... }` or `{ ok: false, error, code }`.

| Action | Who | Input | Checks | Effect and output |
|---|---|---|---|---|
| `save_question` | teacher | `quizId`, `questionId?`, `position`, `kind`, `prompt`, `key`, `points` | teacher of the quiz's class; quiz not started; `validatePrompt` and `validateKey` pass | upserts the question and its key in one transaction; returns the question id |
| `delete_question` | teacher | `questionId` | teacher; quiz not started | deletes question and key |
| `start` | student | `quizId` | member; assignment available; not closed (`quiz_closed()` false, and not `close_after_due` past this student's effective due); no submitted attempt | creates the attempt if missing (`deadline_at = started_at + limit * multiplier`, capped by a closed due date); returns prompts in order (shuffled per attempt with `order_seed`), allowed aids, the pKa sheet if allowed, deadline, and which questions are already answered. Resuming returns the same order |
| `answer` | student | `attemptId`, `questionId`, `response` | own attempt; not submitted; quiz not closed; `now() <= deadline_at + 5 s`; question not yet answered | validates `response`, grades it, inserts the one response row (its PK makes a second answer fail at the database). Returns `{ saved: true }` and nothing else: never `correct`, because the quiz is open for someone by definition |
| `submit` | student | `attemptId` | own attempt | sets `submitted_at`; returns the total score only when `results = 'immediate'`, never which questions were right |
| `review` | student | `quizId` | own attempt; `quiz_closed()` true, and `results = 'immediate'` or `released_at` set | the student's responses, correctness, and the key for answered questions. While the quiz is open for anyone it returns `{ ok: false, code: 'quiz_open' }` and the runner says "Answers show once the quiz closes for everyone" |
| `close` | teacher | `quizId` | teacher of the quiz's class | sets `closed_at`, which ends the quiz for every student; any attempt still in progress is treated as submitted at that moment. Lets a quiz with no due date close, so results and chat can follow |
| `regrade` (Phase 3) | teacher | `questionId`, `key` | teacher; `validateKey` passes | replaces the key, re-grades every response to that question, writes `class_quiz_regrades` |

A timed attempt that is never submitted is treated as submitted at `deadline_at` by every reader
(gradebook, stats). No cron. There is no in-memory rate limit: one response per question is the
limit, enforced by the primary key.

### 8.2 Validation

`supabase/functions/_shared/classQuiz.ts`, no imports and no Deno globals (the `passLength.ts`
rule), so vitest pins it: `validatePrompt(kind, prompt)`, `validateKey(kind, key)`,
`validateResponse(kind, response)`, `gradeResponse(kind, key, response) -> { correct, points }`.
Because the Edge Function is the only key writer, a key that fails `validateKey` cannot be stored.
The database also holds the jsonb type and 8 KB size as a floor.

### 8.3 Grading rules

- mcq: set of chosen indexes equals the key's set.
- number and pka value: `abs(response - value) <= tolerance`.
- structure: the client computes InChI with Ketcher's Indigo from the drawing and sends it;
  `gradeResponse` applies the `beats/draw/grade.ts` rule (strip or keep the stereo layer, compare).
  The InChI is only a claim about what was drawn, and forging it requires already knowing the right
  InChI.
- route: the response's reagent id sequence equals one of `accepted`.
- mechanism: the client converts each drawn arrow to its canonical key with the existing
  `canonicalArrowKey` (`tabs/trainer/equivalence.ts`, which already folds RDKit symmetry classes),
  and sends the keys per step. The server checks each step's key set equals one of the step's
  accepted sets. Pure set comparison, so `_shared/classQuiz.ts` needs no chem-core. All steps must
  match. The student pushes the whole mechanism, then submits once: no per-step feedback.
  A forged key set, like a forged InChI, requires already knowing the answer.

**Retries per assignment (24 Dec, Andrew).** Andrew: "the professor can have more say ... whether
they get unlimited tries or not. I've seen teachers on pearson textbook homeworks who allow only 5
attempts and that's pretty good usually." So the professor sets tries **per assignment**:

- `class_quizzes.max_tries`: 1, a number from 2 to 10, or null for unlimited. Default **1 on
  quizzes**. Assigned practice (lessons, units, reactions) keeps **unlimited** tries and still
  reports "first try" as its own mark.
- Optional `try_penalty_pct` (0 to 50, default 0): points taken off per extra try, the "several
  tries, a small penalty each" model professors know from Achieve and Aktiv.
- The PK of `class_quiz_responses` changes from (`attempt_id`, `question_id`) to (`attempt_id`,
  `question_id`, `try_no`), and the `answer` action refuses a try past `max_tries`. The count is
  enforced in the Edge Function, never in the client.
- After a wrong try the student is told only "Not yet, N tries left". The key, and per-question
  right and wrong for the class, stay hidden until the quiz is closed for everyone (7.5), whatever
  `max_tries` is, so a retry never leaks the answer to a classmate.
- The score is the last try's points minus the penalties. The Grades grid shows tries used.

`_shared/classQuiz.ts` carries its own copy of the stereo-stripping helper from `beats/draw/grade.ts`
(about 20 lines). `src/test/classQuizGrade.test.ts` runs both on the same fixture set and asserts
they agree, and runs the mechanism comparison against `tabs/trainer/grade.ts` on every Unit 0
mechanism's accepted and near-miss drawings, so neither copy can drift.

### 8.4 Teacher changes to grades

- `override_points` and `override_note` are a plain column update under the teacher's grant,
  guarded by `class_responses_guard`.
- Key changes after start go only through `regrade` (8.1), which is logged.

### 8.5 Costs and limits

No model calls. Per answer: one select of the key, one insert. A 300 student class answering a
20 question quiz in the same 10 minutes is 6,000 invocations, about 10 per second, within Edge
Function and Postgres free-plan rates.

## 9. Class chat and moderation (Phase 4, after Q6)

Chat is not built until the owner answers Q6 (minimum age). Until then `chat_mode` exists and the
Chat tab is absent.

### 9.1 Behaviour

- `chat_mode`: 'on' (everyone posts), 'teachers_only' (announcement channel), 'off' (hidden).
  ~~Default 'on' for classes made by staff or tutors, owner question Q7 for others.~~
  **(24 Dec, Andrew)** "it would just be a toggle for the teacher before it starts. whether they
  want students to post. I feel like default don't allow the students to post." So every new class
  starts as **'teachers_only'**, whoever made it. The class setup screen shows one toggle, "Let
  students post in chat", off by default, before the class opens; the teacher can change it later
  from the class settings. The default is a column default in SQL, not a client choice.
- Paused during a quiz (gauntlet fix, 18 Dec): every quiz runs closed book (section 7.4), and a chat
  that stays open beside it is the easiest aid of all. From the quiz's `available_at` until
  `quiz_closed()` is true, students cannot post in that class whatever `chat_mode` says; teachers
  still can, so "Ten minutes left" still reaches everyone. The Chat tab shows "Chat is paused while
  a quiz is open" in place of the box, and the guard (9.2, check 1) enforces it on the server, so a
  paused client is not the only thing stopping a post. Reading older messages is unchanged.
- Plain text only, 1000 characters. Links are shown as text, not clickable, so a phishing link
  costs a copy and paste. No images, no files (no storage, no image moderation).
- Rendered with `src/components/ui/group-chat.tsx`, not a new chat component.
- Names: display name and picture from `public_profiles`; a teacher's message carries a "Teacher"
  tag. Teachers see real names on hover or long-press via the roster they already hold.
- Delivery: Supabase Realtime `postgres_changes` on `class_messages` filtered by `class_id`, which
  applies the select policy per subscriber. The table is added to the `supabase_realtime`
  publication. On reconnect, the client re-fetches the last 50 messages.
- Hiding reaches open screens (R24): Realtime will not send an update that makes a row fail a
  subscriber's policy, so an `after update` trigger on `class_messages` calls
  `realtime.send({ id }, 'hidden', 'class-chat:<class_id>', true)` on a private channel whose
  `realtime.messages` policy admits members of that class. Clients drop the message on that event.

### 9.2 On write: `class_messages_guard()` trigger (before insert, security definer)

In this order, each with its own error the client shows as is:

1. Member, not a guest, not muted (`muted_until` null or past), class not archived, `chat_mode =
   'on'`, or 'teachers_only' and the sender is a teacher. "Chat is off in this class." / "You are
   muted until 5:00 PM." Then, for a student, no quiz of the class is open (`class_quiz_open()`:
   assigned, `available_at` passed, `quiz_closed()` false). "Chat is paused while a quiz is open."
2. Rate limit: at most 5 messages in 10 seconds and 300 a day per user per class. "Slow down a
   little."
3. Blocked terms, word by word (R23): the body is split on whitespace and punctuation, each word is
   folded with `fold_display_name`, and a blocked term matches a whole folded word (whole-word
   terms) or a substring inside a single folded word (substring terms), never across a word gap.
   One list for names and chat, extended by the owner without a deploy. "That message has a word
   Blueberry does not allow." `supabase/rls-tests/classrooms_p4.sql` check 31 posts every name in
   `REAGENT_NAMES` and a list of chemistry phrases ("is lutidine", "flame retardant") and asserts
   none is refused.
4. Repeat: the same body as the sender's last message within 60 seconds is refused (spam).

### 9.3 After write: reports and teacher tools

- Any member can report a message once (reason: rude, spam, cheating, other). At 3 distinct reports
  an `after insert` trigger on reports sets `hidden_at` with `hidden_reason = 'reports'`; the
  teacher sees it greyed with Restore and Keep hidden.
- Teacher: Hide (any message), Mute (1 hour, 1 day, 7 days, until unmuted), Remove from class.
- Staff: a read-only "Reported messages" list in the existing admin surface, across classes, for
  escalation (abuse a teacher is part of, or a teacher who is the problem). Read by the `is_staff()`
  branches of the policies on `class_message_reports` and `class_messages`.
- Retention: messages older than 365 days are deleted by a monthly `pg_cron` job; archived classes'
  chats are deleted 90 days after archive. Q9.
- **Retention warning and a keep option (24 Dec, Andrew).** "like deleting chat messages after not
  being used. but warn the user. they can choose to save in settings." So:
  - Deletion counts from a chat's **last activity**, not a message's age: a class chat with no new
    message for 365 days (or 90 days after archive) is due for deletion.
  - **14 days before** deletion, every member sees a banner in the Chat tab and a Feed card: "This
    chat will be deleted on March 3 because it has not been used. Keep a copy in Settings."
  - **Keep:** Settings > Chats > "Keep my class chats" lets a member save a copy before deletion: a
    download of the messages they can already read (plain text or JSON), made by an Edge Function
    that applies the same RLS. Blueberry does not keep the shared chat longer for one person,
    because the other members' messages are theirs too. Whether "keep" should instead hold the
    whole chat on the server for that person is open (Q9).
  - The warning is sent once; if the chat is used again, the clock restarts and nothing is deleted.

### 9.4 Safety limits we state plainly

Word lists miss things. The design leans on the teacher being present and on reports. Q8 asks
whether to add model moderation later with a hard cost cap.

## 10. Client architecture

### 10.1 Files

| File | Phase | New / changed | What |
|---|---|---|---|
| `src/game/app/routes.ts` | 0 | changed | `classes` route kind, `ClassView`, `hrefForClass`, parser branch |
| `src/lib/useDocumentTitle.ts` | 0 | changed | `"app/classes"` title and `"app/classes/"` prefix |
| `src/game/app/ui/SideMenu.tsx` | 0 | changed | "Classes" row, shown per 6.1 |
| Settings screen that holds account rows | 0 | changed | "Join a class" row |
| `src/game/classes/api.ts` | 0 | new | typed wrappers over the RPCs, tables and the Edge Function; the only file that names a class table; maps join `status` to copy |
| `src/game/classes/ClassesPage.tsx`, `JoinPage.tsx`, `ClassPage.tsx`, `PeopleTab.tsx` | 0 | new | list + create + join entry; code entry and preview card; header and tabs (lazy); roster |
| `supabase/seed.sql` | 0 | changed | RLS fixtures: a `teacher_roster` row, classes A and B, an owner, a co-teacher, three students, one guest-claim user |
| `src/game/classes/WorkTab.tsx`, `GradesTab.tsx`, `AssignSheet.tsx`, `DueSoonStrip.tsx` | 1 | new | sections 6.2, 7.1, 6.4 |
| Path tab screen (`src/game/tabs/pathway/`) | 1 | changed | mounts `DueSoonStrip` |
| Lesson intro component | 1 | changed | "Assigned by <class>" tag |
| `src/game/sandbox/MechanismMode.tsx` | 1 | changed | writes `reaction_pushed` in `onSolved` (section 10.3) |
| `packages/economy/src/journal.ts` | 1 | changed | `reaction_pushed` member of `EconomyEvent` and its `isEconomyEvent` case; `derive.ts` ignores it. Then `npm run build:packages` |
| `scripts/gen_class_catalog.ts` | 1 | new | writes `class_catalog` rows into the Phase 1 migration |
| `src/game/classes/RecommendStrip.tsx`, `SuggestSheet.tsx` | 1b | new | section 7.7 |
| `src/game/classes/SettingsTab.tsx`, `ExtensionSheet.tsx` | 2 | new | sections 7.2, 7.6 |
| `src/game/classes/quiz/QuizBuilder.tsx`, `QuizRunner.tsx`, `questions/*.tsx` | 2, 3 | new | sections 7.3 and 8 |
| `src/game/app/ui/toolAccess.tsx` | 2 | changed | `AssessmentScope` takes `allowed`; `visibleTools(assessment, allowed?)` allow-list; default unchanged |
| `src/game/settings/pkaSync.ts` | 2 | changed | "copy class values" write (7.2) |
| `supabase/functions/class-quiz/index.ts`, `_shared/classQuiz.ts` | 2, 3 | new | section 8 |
| `supabase/functions/delete-account/index.ts` | 0 | changed | the owned-classes check (5.7) |
| `src/game/classes/ChatTab.tsx` | 4 | new | wraps `group-chat.tsx` (section 9) |

### 10.2 Budgets

- Every class route is `React.lazy` from `App.tsx`; the game route's initial payload must not grow
  (400 KB gzipped ceiling). The structure question loads the molecule editor lazily, Ketcher rule.
- Realtime is only opened on the Chat tab and closed on leave. The teacher's counts poll every 30 s
  only while the page is visible (`document.visibilityState`).
- Interaction to visual feedback under 100 ms: answer buttons acknowledge on press; the Edge
  Function round trip shows a saving state, never a frozen screen.
- No AI tokens anywhere in this feature.

### 10.3 The `reaction_pushed` event

`{ kind: "reaction_pushed", at, tz, reactionId, flawless }`, appended with `progress.append(event)`
by `MechanismMode.tsx` in its `onSolved` handler, beside the existing `markProgress(mech.id,
"done")`. "Finished" means solved: every step drawn and accepted. Watching the playback or giving
up a step marks the mechanism "watched" and writes no event. `flawless` is true when no step of this
run was given up or watched. Pays nothing (the sandbox's no-XP rule, SANDBOX.md 4b, holds):
`isEconomyEvent` learns the shape, `derive.ts` ignores it, and `src/test/economyReactionPushed.test.ts`
pins that a journal with it derives the same balances as one without. A Train-tab clear writes
`node_cleared` and does not complete a reaction assignment (Q15).

## 11. Tests

RLS tests are split by phase so each runs against its own migration on a local database only.

| Test | Pins |
|---|---|
| `supabase/rls-tests/classrooms_p0.sql` | 1 student cannot insert into `classes` or `class_members`; 2 student cannot select `join_code`; 3 student in class A sees nothing of class B; 4 a student's `class_roster` has null `full_name` for everyone; 5 teacher of A gets real names of A and nothing for B; 6 student cannot change any `role` or `muted_until`; 7 co-teacher cannot change a role or archive, owner can, and the change is logged; 8 unarchive past 20 active classes fails; 9 deleting an owner's auth user succeeds and removes their archived class; 10 a guest claim cannot create, preview or join; 11 a removed student loses every select at once; 12 the 11th failed code in an hour returns 'rate_limited' and the 10 failures are stored; 13 anon and PUBLIC cannot execute any class function |
| `supabase/rls-tests/classrooms_p1.sql` | 14 student cannot read an assignment before `available_at`; 15 assigning a `ref_id` not in `class_catalog` fails; 16 teacher of A cannot read or write B's assignments; 17 a student calling `class_gradebook` or `class_work_counts` gets an error; 18 `my_class_todo` returns only the caller's rows; 19 an event with `at` before joining, or synced before joining, does not complete an assignment; a unit completes only when every catalog lesson does |
| `supabase/rls-tests/classrooms_p2.sql` | 20 student select on `class_quiz_keys` and `class_quiz_questions` returns zero rows with no error; 21 teacher insert into keys or questions fails (Edge Function only); 22 student cannot read another student's extension; 23 extension for a non-member fails; 24 a student's own responses are invisible until results are visible; 24a with results "right away", a student who has submitted still reads none of their own responses and `review` returns `quiz_open` while a classmate's attempt is inside its deadline or the due date has not passed, and both open up once the quiz is closed; 24b setting `released_at` before close fails; 25 student cannot write `override_points`, teacher cannot write `regrade_request` |
| `supabase/rls-tests/classrooms_p4.sql` | 26 muted student insert fails; 27 guest insert fails; 28 blocked word fails; 29 hidden message invisible to students, visible to teacher; 30 three reports hide a message; 31 chemistry vocabulary passes the filter (9.2); 31a a student post fails with "Chat is paused while a quiz is open" while a quiz of the class is open, a teacher post in the same class succeeds, and student posts work again once the quiz is closed |
| `src/test/classesRoutes.test.ts` | every hash in 6.1 round-trips through `parseHash` and `hrefForClass`; garbage falls back to the list; `useDocumentTitle` gives "Classes" for `app/classes` and `app/classes/x/work` |
| `src/test/classroomsSqlMirror.test.ts` | reads the migrations as text: every `create table` has `enable row level security`; every `create function` has a matching `revoke execute ... from public, anon`; `class_quiz_keys` and `class_quiz_questions` have no insert, update or delete policy; the kind lists in SQL equal the TypeScript unions in `api.ts`; every RPC `api.ts` calls exists in a migration with the same argument names |
| `src/test/classCatalog.test.ts` | the catalog rows in the Phase 1 migration equal what `gen_class_catalog.ts` produces from `PATHWAY_UNITS` and the mechanism index |
| `supabase/rls-tests/classrooms_timing.sql`, run by hand with `psql` against the local database (it seeds, times with `clock_timestamp()`, raises over budget, rolls back) | 500 x 60 x 200 seeded class: `class_gradebook` under 1 s, `class_work_counts` under 300 ms |
| `src/test/economyReactionPushed.test.ts` | `reaction_pushed` passes `isEconomyEvent` and pays nothing |
| `src/test/classQuizGrade.test.ts` | every kind's `gradeResponse` happy path and near misses (tolerance edge, stereo on and off, accepted alternative route, symmetry-equivalent arrow, wrong order); `validatePrompt`, `validateKey`, `validateResponse` refuse wrong shapes; stereo helper agrees with `beats/draw/grade.ts`; mechanism comparison agrees with `tabs/trainer/grade.ts` on every Unit 0 mechanism |
| `src/test/toolAccess.test.ts` (new) | `visibleTools(true, new Set(["periodic"]))` returns only the periodic table, never `search`; `visibleTools(true)` and `visibleTools(false)` unchanged from today |
| Edge Function, `deno test` beside it | `answer` refuses a second answer; refuses after deadline + grace; never returns `correct` when results are on release; `save_question` refuses an invalid key and any write after start |
| Puppeteer screenshots 390x844 and 1440x900 | join preview card, Work tab as student and teacher, quiz runner with only the periodic table in the rail |

## 12. Build plan

Each phase ships alone. The client shows nothing to people who are not in a class and cannot create
one (6.1), so there is no flag to flip.

| Phase | Ships | Done when |
|---|---|---|
| 0. Spine | Part 0-1 migration, routes, list, create, join with preview, People tab, owner lifecycle, delete-account check | prerequisites live (5.8); RLS checks 1-13 pass locally; routes test green; owner joins a class from a phone with a code |
| 1. Assign | Part 2 migration: catalog, assignments (lesson, unit, reaction), gradebook (completion only), counts, to-do, Work and Grades tabs, Due soon strip, `reaction_pushed` | RLS checks 14-19; timing test under budget; a lesson assigned on desktop shows on a phone's Path; finishing it flips the teacher's Done count within 30 s with the page open |
| 1b. Recommend | Part 3: recommendations, Suggest sheet, strip | a suggested deck opens the deck from a student's phone |
| 2. Quizzes | Part 4: quiz tables, extensions, class pKa values + copy, `class-quiz` function, builder (mcq, number, structure, pka), runner with aids, release, stats, regrade requests | second Goldfish pass on Parts 4-6 done; RLS checks 20-25; grade tests; a timed quiz with only the periodic table allowed runs end to end on a phone |
| 3. Chemistry questions | Part 5: route and mechanism questions, `regrade` action | a symmetry-equivalent drawing grades right, a reversed arrow grades wrong, and a second answer is refused |
| 4. Chat | Part 6: messages, reports, guard trigger, realtime, hide broadcast, teacher tools, staff list | Q6 answered; RLS checks 26-31 |
| 5. Selling it | teacher plan on Stripe (`plan='teacher'`), optional class seats granting Pro to members | owner decisions Q1-Q3; follows `documentation/STRIPE.md` and `stripe-billing-architecture` |

The Unit 0 mechanism trainer exists, so Phase 1's reaction assignments and Phase 3's mechanism
questions are not blocked; they cover the mechanisms the generator has produced, and grow with it.

## 13. Risks

| Risk | Mitigation |
|---|---|
| Real names leak to classmates | One function returns them, checked per caller; only the owner can make a teacher; RLS checks 4, 7; no select on `profiles` is widened |
| "Real name" is whatever the student typed | Labelled "Name as the student entered it" on the roster. Identity checking is out of scope |
| Answer keys leak | Separate table, no student policy, Edge Function is the only writer and never returns a key before review; RLS check 20. Mechanism and route keys are public library data by design (G3) |
| Completion and its timing are self-reported for lessons | Stated on the grades page; `received_at` bounds the "after joining" rule; quizzes are the graded instrument |
| A student finishes a lesson before joining and expects credit | Rule in 5.4, stated on the student's status chip ("Done before it was assigned: play it again to count") |
| Gradebook too slow for big classes | Set-based query, partial index, timing test in Phase 1; Alternative I is the fallback |
| Code brute force | 7 characters from 31 symbols is about 27.5 billion codes; 10 failed tries an hour per account; codes resettable. Many accounts get round a per-account limit, but sign-up has Supabase's own rate limits and the code space is large |
| Chat abuse, including of minors | Not built until Q6; plain text, per-word filter, reports, teacher present, staff escalation, retention |
| Teacher changes a key after students answered | Keys locked once an attempt exists; regrade is explicit and logged |
| Owner deletes their account | Refused while they own active classes with students (5.7); transfer exists |
| Realtime connection count | Opened only on the Chat tab; a 500 student class with 50 on chat is far below plan limits |
| Free tier blocks assigned work | Picker marks Pro items; Q1 decides who pays |
| Prerequisite migrations not applied | Phase 0 and 1 done-when require them live (5.8) |

## 14. Open questions for the owner

| # | Question | Default if no answer |
|---|---|---|
| Q1 | Who pays: the teacher (seats that grant Pro to members), the students (each needs Pro for Pro content), or the school? | Students; picker marks Pro items |
| Q2 | Who may create a class: staff, tutors and a hand-kept teacher list, or anyone signed in? | Staff, tutors, teacher list |
| Q3 | Price and name of the teacher plan | Not built until answered (Phase 5) |
| Q4 | Retries: allow up to 3 tries on mcq, number and structure for less credit, or one answer everywhere? | ~~One answer everywhere~~ **(24 Dec, Andrew)** The professor sets tries per assignment: 1, a set number (often 5), or unlimited. Default 1 on quizzes, unlimited on practice (8.3) |
| Q5 | Can a teacher see a student's work outside the class (their whole path), with the student's permission? | No |
| Q6 | Minimum age. High-school tutoring means under-13 users are possible (COPPA) | 13+, stated at join; chat not built until answered |
| Q7 | Chat default for a new class: on, teachers-only, or off? | ~~On for staff and tutor classes~~ **(24 Dec, Andrew)** A teacher toggle set before the class starts; default 'teachers_only', students cannot post (9.1) |
| Q8 | Model moderation for chat later, with a daily cost cap? | No |
| Q9 | Chat retention: 365 days, the term, or forever? | 365 days, 90 after archive. **(24 Dec, Andrew)** counted from last use, with a 14-day warning and a keep-a-copy option in Settings (9.3). Still open: should keep hold the chat on the server instead of a download? |
| Q10 | Show the teacher a "left the quiz screen N times" count during closed-book quizzes? It is a weak signal and some will read it as surveillance | No |
| Q11 | Email shown to teachers in the roster (Classroom does), or name only? | Name only |
| Q12 | Co-teachers: should a co-teacher also have to be on the teacher list (or a tutor), or may the owner promote any member? | The owner may promote any member; it is logged and the owner is told co-teachers see real names. **(24 Dec, Andrew)** A professor at the top with several TAs; per-question grading split as Gradescope does it (5.7, 7.8) |
| Q13 | Should the per-class count of students without Pro ever be shown to teachers? It reveals billing status in small classes | No |
| Q14 | When an owner deletes their account with active classes: refuse until they transfer or archive, or archive automatically? | Refuse |
| Q15 | Should a Train-tab clear of a reaction also complete a reaction assignment? | No, only the sandbox mechanism counts |
| Q16 | Is Phase 1's assignable set right: pathway lessons, units, and the sandbox mechanisms that exist today? | Yes |
| N1 | **(24 Dec, Andrew)** Late joiners: show earlier work as "Assigned before you joined", no answers revealed, teacher-set late penalty, full credit only by the teacher's grant to a student who joined late (5.4) | Answered |

## 15. Review response

Every finding in `classrooms.review.md`, its disposition, and where the spec or SQL changed. No
check was weakened to pass review: where a finding is accepted in part, the part not taken is a
scope choice with its reason, not a looser rule.

| # | Finding (lenses) | Disposition | Change |
|---|---|---|---|
| R1 | Failed join tries rolled back by the raise (ZO9, DC1, IR1) | Accept | `class_join_preview` and `join_class` return a `status` and never raise for a wrong code, full class or rate limit, so the logged try commits. Successful previews log too. Spec 5.4, 6.3; SQL Part 1; RLS check 12 asserts the 10 rows exist |
| R2 | Unit completion never written (DC2) | Accept, option (b) | Unit done = every catalog lesson of the unit done, computed in SQL from `class_catalog`, generated from `PATHWAY_UNITS` and pinned by `classCatalog.test.ts`. No new client event, no backfill. Section 3 corrected. Spec 5.4, 7.1; SQL Part 2; RLS check 19 |
| R3 | SQL not split by phase (IR2) | Accept | Manifest in 5.8; draft re-cut into Parts 0-6, one per migration; Phase 1 gradebook has no quiz rows and Phase 2 `create or replace`s it; Phase 1 kind check is lesson, unit, reaction |
| R4 | `reaction` kind under-specified; "not built" out of date (IR3, DC5, ZO3) | Accept | Writer, trigger point, "finished", `flawless`, journal union and `isEconomyEvent` case named (10.3); ids = mechanism index via the catalog; picker cannot offer anything else; 1.1 example fixed; "not built" removed (12); Train-tab clears are Q15 |
| R5 | Client-set `at` decides late and "after joining" (DC3, IR23, ZO13) | Accept | Counting needs `at` and `received_at` both after `since`; lateness on `least(at, received_at)`; honesty note now covers timing (5.4); SQL Part 2 |
| R6 | Gradebook cost; no refresh mechanism (DC4, IR12) | Accept | One set-based query, partial index, `class_work_counts` for the 30 s poll while visible, timing test with a budget in Phase 1's done-when; completions table added as Alternative I, the named fallback (4, 5.4, 10.2, 11) |
| R7 | No Phase 1 security tests; check 1 names later tables (DC6, IR21) | Accept | RLS tests split by phase; checks 14-19 added for Phase 1 and in its done-when (11, 12) |
| R8 | Prerequisite migrations may not be live (DC7) | Accept | Prerequisite table and "confirmed live" in Phase 0 and 1 done-when (5.8, 12) |
| R9 | PUBLIC can execute functions; lookups leak class ids (DC8, IR20) | Accept | Every function revoked from `public, anon`; lookup helpers return null to non-members; mirror test checks the revokes; RLS check 13 (5.2, 5.3, 11; SQL throughout) |
| R10 | Any teacher can promote a student, who then sees names (DC9) | Accept in part | Only the owner changes roles; changes logged in `class_role_changes`; owner warned. Not taken: requiring the promoted person to be on the teacher list, because TAs are usually students and the owner, who already sees names, is the one vouching. Put to the owner as Q12. RLS check 7 |
| R11 | Co-teachers can archive; unarchive dodges cap (DC10, IR5, ZO12) | Accept | `classes_guard`: `archived_at` owner only; unarchive re-checks the 20 cap; co-teacher powers listed (5.3, 5.7); RLS checks 7, 8 |
| R12 | Owner account deletion erases the class and may fail (DC11, IR6) | Accept | Delete guard only refuses while the owner's auth row exists, so cascade order is irrelevant; `delete-account` refuses while active classes with students exist; `transfer_class_ownership` added; Q14; RLS check 9 (5.7) |
| R13 | Aids do not match `toolAccess.tsx` (DC12, IR15, ZO4) | Accept | Allow-list over `TOOL_TABS`, so `search` is hidden; glossary and naming dropped (they are pages); `pka_table` rendered by the runner itself; runner has no side menu; new `toolAccess.test.ts` (7.4, 11) |
| R14 | Mechanism keys already in the bundle; server grader needs chem-core (DC13, ZO3) | Accept | G3 narrowed plainly: teacher-written keys never leave the server; library-derived keys are public by design and the server enforces the single try. Mechanism grading moved to canonical-key set comparison, computed client-side with the existing `canonicalArrowKey` and compared server-side with no chem-core, with a parity test (1.2, 8.3) |
| R15 | Pro count has no source and discloses billing (DC14, IR10, ZO7) | Accept | Count removed; static "students without Pro will see the paywall" line; Q13 (6.4) |
| R16 | Spec and SQL signatures drift (DC16, IR4, ZO12, IR21) | Accept | 5.4 rewritten to the SQL's exact signatures; 5.1 lists `order_seed` and `class_quiz_regrades`; `pka_set` gone; regrade rule stated as "once results are visible", matching the SQL; mirror test checks RPC names and arguments |
| R17 | Guests not handled (IR7, DC22) | Accept | `not_guest()` in `can_create_class`, preview, join, chat policy and guard; invite link for a guest asks for an account and keeps the code (1.3, 6.1); RLS checks 10, 27 |
| R18 | Picker and `ref_id` have no source or server check; two lesson id formats (IR8, DC17) | Accept | `class_catalog` is the source and a trigger checks every `ref_id` against it, or that a quiz belongs to the same class; only `u3-directing`-form ids exist in the catalog (7.1, 5.3); RLS check 15 |
| R19 | Recommendation ids undefined; `learnIndex.ts` has no guides (IR9) | Accept | Table of kind, id source and link builder; guides from `LESSON_TOPICS`, decks from `DECKS`, modes a closed list with a check constraint (7.7) |
| R20 | Phase 1 file list incomplete (IR11) | Accept | 10.1 now lists files per phase, including the Path mount, lesson intro, `MechanismMode.tsx`, `journal.ts`, catalog script, `seed.sql`, extensions sheet, `delete-account` |
| R21 | `class:<id>` preset would be erased; heavier than needed (IR14, ZO5) | Accept | Replaced by copying class values into the student's own settings (Alternative J, 7.2); `pka_opt_in` removed; `pka_set` kind removed |
| R22 | Edge Function contract gaps; keys can skip validation; try scoring undefined (IR16, ZO8) | Accept | Function is the only writer of questions and keys (`save_question`, `delete_question`, `regrade` in 8.1); teacher write policies removed from SQL; one answer per question, `try` and `max_tries` removed, so scoring is unambiguous (Q4 can add retries later as a new design) |
| R23 | Chat filter cannot match words and catches chemistry (IR17) | Accept | Per-word fold and match; check 31 runs reagent names and chemistry phrases (9.2; SQL Part 6) |
| R24 | Hidden messages stay on open screens (IR18, DC21) | Accept | `realtime.send` hide event on a members-only private channel (9.1; SQL Part 6) |
| R25 | Scope: a small LMS before anyone decided who pays; Phase 1 too wide; chat (ZO1, ZO2, ZO6) | Accept in part | Taken: Phases 2-4 need a second Goldfish pass before their SQL is used; extensions moved to Phase 2 (they matter for timed quizzes); recommendations split into Phase 1b; bulk unit-to-lessons assign dropped; chat gated on Q6 and built on `group-chat.tsx`; Messages tab untouched. Not taken: cutting the design to Phases 0-1 only, because the owner's request (section 0) names quizzes, closed-book aids, pKa tables and chat, and this run's brief is the whole design; not taken: dropping the `reaction` kind and scheduling from Phase 1, because the owner asked to assign reactions, the trainer now exists, and scheduling is one column the bar has |
| R26 | Title key, flag and lesson link wrong (IR13, ZO11, DC18, IR22) | Accept | `"app/classes"` plus prefix; no `FlagId`, the server gates and the menu row follows membership; links built with `hrefForLesson` and friends (6.1, 6.4) |
| R27 | Loosely enforced columns; pgcrypto; races (DC19) | Accept | `created_by` set by trigger and not insert-granted; `create extension if not exists pgcrypto`; extension rows require a student of the class; code collision retried on `unique_violation`. The class-cap race (two creates at once can make 21) is accepted as harmless and stated in the SQL |
| R28 | Per-account limit; real name is a claim (DC20) | Accept | Both stated in Risks; roster label "Name as the student entered it" (6.2, 13) |
| R29 | Reuse missed: `_shared/billing.ts` clients, `tutors`; in-memory limit useless (ZO10, ZO14) | Accept in part | `class-quiz` uses `userClient` and `serviceClient`; in-memory limit dropped (8). Not taken: folding the teacher list into `tutors`, reason in 5.6 |
| R30 | Bookkeeping: section 15 empty; InChI is Indigo not RDKit; account settings header contradicts Alternative C; late joiners (DC15, IR19, ZO15, DC17) | Accept; one part deferred | This section; provenance corrected (5.1, 8.3); 'joined_late' status (5.4). The header comment of `20261217120000_account_settings.sql` was deferred to the account-settings work; it was rewritten on 18 Dec (R32) to point at `class_roster()` instead of a `profiles` policy |
| R31 | Gauntlet critic, 18 Dec: with results "right away", a student who answered early saw right or wrong per question and the key while classmates were still taking the quiz; chat stayed open beside a closed-book quiz | Accept | `closed_at`, `quiz_closed()`, `class_quiz_open()`; results and key only once the quiz is closed for everyone (7.5, 8.1, 5.3); release refused before close (`class_quizzes_guard`); `answer` never returns `correct`; chat paused for students while any quiz is open (9.1, 9.2); SQL Part 4 and Part 6 changed to match; RLS checks 24a and 31a added (11) |
| R32 | Account-settings migration header still prescribed a "teacher may select full_name" `profiles` policy that Alternative C rejects | Accept | Header rewritten: profiles is never widened, teachers read real names only through `class_roster()` |
