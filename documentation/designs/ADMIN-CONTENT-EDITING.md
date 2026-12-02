# Admin content editing: design draft

Status: DRAFT, 9 Nov 2026. Stage 2 of `documentation/DESIGN-FIRST.md` (the design doc).
It has not been through `/egm:egm-brainstorm` or `/egm:egm-review`. Nothing here is
built, no migration has been written under `supabase/migrations/`, and nothing gets
built until the owner has answered section 12 and the review has run.

To review it, type `/egm:egm-review documentation/designs/ADMIN-CONTENT-EDITING.md` and
pass this GoldfishContext (absolute paths under `grignard/grignard-app-source/`):
`documentation/CLAUDE-blueberry-game.md`, `documentation/DATA-MODEL.md`,
`documentation/STATUS.md`, `documentation/INHERITED-DECISIONS.md`.

It replaces `documentation/ADMIN-EDITS-PROPOSAL.md` (23 Oct), which proposed the same
table change in one page. That file stays as the record of where this started.

Source of the request, owner, 9 Nov: staff should be able to edit what is displayed
from the admin dashboard.

## 1. What it is, in a staff member's words

"I am looking at a lesson in the admin. I see a typo in a question, or an explanation
that reads badly. I click the sentence, fix it, press Save, and students see my wording
the next time they open that lesson. I can put the original back with one click. I
cannot break the chemistry by doing this, because the answer, the structures and the
order of things are not mine to change here."

Terms used in this doc:

| Term | Meaning |
|---|---|
| Shipped text | The wording in the bundle, written in `src/game/content/` and the beat files |
| Override | One row that replaces one piece of shipped text |
| Wording field | A prompt, a brief, an explanation, one option's text, or one option's why |
| Entity | The thing a wording field belongs to: an authored beat or a pool entry, by its id |
| Staff | `profiles.role` is `admin` or `owner`, which is what `public.is_staff()` tests |

## 2. What already exists

| Piece | Where | State |
|---|---|---|
| The staff lesson viewer | `src/game/admin/AdminViewer.tsx`, `slides.ts`, `PathwayDeck.tsx` | Built, read only. Every lesson, every question as a slide, answers and whys in the Admin view |
| The slide shape | `src/game/admin/slides.ts`, `Slide` and `SlideChoice` | Built. Already carries `id`, `prompt`, `brief`, `explanation`, and per choice `id`, `text`, `why`. These are exactly the wording fields |
| The override table | `public.course_overrides`, `supabase/migrations/20260815182000_course_content.sql` | Built for the site. Primary key `(kind, entity_id, field)`, `value`, `updated_at`, `updated_by`. `kind` is checked to `topic` or `reaction` |
| Its policies | same migration | `course_overrides_read_all` (select, `anon` and `authenticated`, `using (true)`), and three staff write policies, each on `public.is_staff()` |
| Its grants | same migration | `select` to `anon, authenticated`; `insert, update, delete` to `authenticated` |
| The site's reader and writer | `src/lib/useCourse.ts`, `setCourseField` | Built. One shared read per page load, upsert on save, delete on an empty value, read back after a write |
| The staff test | `public.is_staff()`, `supabase/migrations/20260815064800_grants_and_roles.sql` | Built. `security definer`, reads `profiles.role` for `auth.uid()` |
| RLS test harness | `supabase/rls-tests/office_hours.sql`, `tutoring.sql`, `analytics.sql` | Built. The shape the new test follows |

So this feature is one constraint change on a table that exists, one small reader, and
an edit control in a viewer that already draws every field.

## 3. Scope: wording only

Staff may change:

- a question's prompt
- its brief (the line under the prompt)
- its explanation
- the text of one answer option
- the why of one answer option

Staff may not change, from this screen, ever:

- which option is correct
- a SMILES, an InChI, a structure, a figure or a diagram
- the order of a sort ladder or the pairs of a match board
- a number the app checks (a pKa, a count, a shift)
- which lesson a question belongs to, or the lesson order
- prices, plans, coins, XP or anything in `packages/economy`

The reason is the chemistry rule in the rulebook: anything chemical shown to a student
is derived with RDKit at build time. An answer key edited by hand in a text box is
recalled chemistry. A change to an answer is a content change: it goes through the
generator scripts and gets a new beat id.

An override can still make a true statement false in words ("the more substituted
alkene" edited to "the less substituted alkene"). The database cannot catch that. The
mitigations are in section 7 (the edit screen keeps the answer key in view) and section
12 (the owner decides whether an edit needs a second person).

## 4. Data: extend `public.course_overrides`

One table, no new one. Proposed migration, not applied:

```sql
-- supabase/migrations/<timestamp>_lesson_text_overrides.sql

alter table public.course_overrides
  drop constraint course_overrides_kind_check;

alter table public.course_overrides
  add constraint course_overrides_kind_check
  check (kind in ('topic', 'reaction', 'beat', 'pool'));

-- Wording only. The field name is an allow-list, so a row can never name the
-- correct option, a SMILES, an InChI or an ordering.
alter table public.course_overrides
  add constraint course_overrides_lesson_field_check
  check (
    kind not in ('beat', 'pool')
    or field ~ '^(prompt|brief|explanation|option:[a-z0-9_-]+|why:[a-z0-9_-]+)$'
  );

-- A cap, so a lesson cannot be handed a novel.
alter table public.course_overrides
  add constraint course_overrides_lesson_value_len
  check (kind not in ('beat', 'pool') or char_length(value) between 1 and 600);

-- Who changed it is the caller, not whatever the client sent.
drop policy "course_overrides_insert_staff" on public.course_overrides;
create policy "course_overrides_insert_staff"
  on public.course_overrides for insert to authenticated
  with check (public.is_staff() and updated_by = (select auth.uid()));

drop policy "course_overrides_update_staff" on public.course_overrides;
create policy "course_overrides_update_staff"
  on public.course_overrides for update to authenticated
  using (public.is_staff())
  with check (public.is_staff() and updated_by = (select auth.uid()));
```

The name of the existing kind check (`course_overrides_kind_check`) is the name
Postgres gives an inline column check by default. The migration must confirm it with
`\d public.course_overrides` on a local stack before it runs, not assume it.

The tightened `updated_by` check also applies to `topic` and `reaction` rows. The site's
writer, `setCourseField` in `src/lib/useCourse.ts`, does not send `updated_by` today, so
it has to start sending `auth.uid()` in the same change or every site edit will be
refused. This is the one place this design touches the site.

Meaning of the new rows:

| kind | entity_id | field | value |
|---|---|---|---|
| `beat` | an authored beat id (`MCQ_BEATS`, `MATCH_BOARDS`, sort ladders) | `prompt`, `brief`, `explanation`, `option:<choice id>`, `why:<choice id>` | the replacement text |
| `pool` | a pool entry id (the `content/uN` pools) | same list | the replacement text |

Putting the shipped text back deletes the row, the same convention `setCourseField`
already uses. There is no empty-string row.

### Why not a new table

`public.lesson_text_overrides` with the same columns would be cleaner to read and one
more table to grant, police and test. It is worth it only if lesson edits grow columns
that topic and reaction edits never need, which means history or a review state. That
depends on two owner answers in section 12. If the owner wants either, this section
changes to a dedicated table plus an append-only `lesson_text_history`, and the rest of
the doc holds.

### Stale overrides

An override is keyed by an id and an option id. If the shipped beat is later rewritten
or removed, the row points at nothing, or worse, at a question whose meaning changed.
Two rules:

1. The reader ignores a row whose entity or option id is not in the bundle. It never
   throws.
2. Each row stores what it replaced. Add one column, `base text`, holding the shipped
   text at the moment of the edit. When the shipped text no longer equals `base`, the
   override is not applied to students and the admin lists it under "Needs a look".
   Without this, a regenerated question silently keeps an old sentence written for a
   different answer.

`base` is null for `topic` and `reaction` rows, which do not use it.

## 5. Security

DESIGN-FIRST asks every spec that stores data to name these four things.

| Question | Answer |
|---|---|
| Which table | `public.course_overrides`, extended. No new table in the base design |
| Which RLS policy | Read: `course_overrides_read_all`, unchanged, `anon` and `authenticated`. Write: `course_overrides_insert_staff`, `course_overrides_update_staff`, `course_overrides_delete_staff`, each on `public.is_staff()`, the first two now also requiring `updated_by = auth.uid()` |
| Which column GRANT | None new. Table grants stay as they are: `select` to `anon, authenticated`; `insert, update, delete` to `authenticated`. No entitlement column is involved. RLS, not the grant, is what stops a member writing |
| Which server-side check enforces money or access | None is needed, because this feature touches neither. It cannot unlock a lesson, change a plan or move a coin. The server-side checks that matter here are the three CHECK constraints in section 4, which hold whatever the client sends |

What a hostile client can and cannot do:

- A member or a signed-out visitor: read every override (it is published lesson text,
  the same as the bundle) and write nothing. RLS refuses the insert, update and delete.
- A staff account: write wording, up to 600 characters a field, into the allow-listed
  fields. It cannot write an answer key, because no allowed field name holds one.
- Anyone who edits the client to show the edit controls: sees a form whose Save is
  refused by RLS. `isStaffRole` in `src/game/admin/staff.ts` only decides what is
  drawn.

Text is rendered as text. An override is never passed to `dangerouslySetInnerHTML` and
never parsed as markdown or HTML, so staff cannot inject a link or a script, and neither
can a stolen staff session.

The RLS test, `supabase/rls-tests/course_overrides_lesson.sql`, in the shape of
`office_hours.sql`:

1. `anon` can select a `beat` row.
2. A member's insert of a `beat` row is refused.
3. A staff insert with `field = 'prompt'` succeeds.
4. A staff insert with `field = 'correctOptionId'` is refused by the field check.
5. A staff insert with `field = 'smiles'` is refused by the field check.
6. A staff insert with a 601 character value is refused.
7. A staff insert with someone else's `updated_by` is refused.
8. A staff update and a staff delete succeed; a member's are refused.

## 6. Reading overrides

Two readers, built in this order.

**Admin first.** `src/game/admin/overrides.ts` (new, in the lazy admin chunk): when the
viewer opens, one select of `kind in ('beat','pool')`, folded into a map keyed by
`kind:entity_id`. `lessonSlides` output is overlaid with it before the slide is drawn.
Supabase is already loaded for a signed-in staff member, so students pay nothing.

**Students second, as its own step.** `src/game/content/overrides.ts` (new): one select
per session, cached in memory, applied where a lesson's steps are built. Rules:

- Lazy. It is not in the `#/app` entry chunk and does not delay the first paint of the
  path.
- The lesson never waits for it. A lesson opens on shipped text; if the overrides have
  arrived by then they are applied when the steps are built, and never swapped in
  mid-question.
- A failed read is silent. Shipped text is correct text.
- It reads `kind in ('beat','pool')` only. The site's reader in `src/lib/useCourse.ts`
  selects every row and skips kinds it does not know, so it keeps working, but it
  should gain `.in('kind', ['topic','reaction'])` so the site does not download the
  game's rows.

Until the student reader ships, the admin says so on every edited field: "Saved. Not
shown to students yet." That line is removed in the same change that ships the reader.

## 7. The edit screen

All of it lives on the existing lesson detail page, `#/app/admin/<lesson id>`, in the
Admin view. No new route.

- Each wording field on a slide gets a small Edit control (flat, per the Blueberry rule
  for toolbar controls). It opens the field in place as a text area with Save and
  Cancel. One field at a time.
- The answer key stays on screen while editing: the correct option keeps its mark and
  the Answer block stays under the slide, so the editor reads the new sentence against
  the answer it has to agree with.
- An edited field shows a quiet "Edited" tag with who and when, and a "Show original"
  toggle. "Use original" deletes the override.
- A character count appears at 500 of 600.
- Save is refused with the server's reason in plain words, never a silent failure. The
  write is read back, as `setCourseField` does, so the screen shows what the table
  holds.
- The Lessons list gains one filter tab, "Edited", with a count, next to the existing
  ones, and "Needs a look" when any override's `base` no longer matches.
- Student view and the plan preview show the overridden text, since that is what a
  student would see.

Type, colour and spacing come from the admin's one scale (`src/game/admin/adminType.css`).

## 8. Chemistry rule

No chemistry is computed by this feature and none may be typed into it as fact. RDKit
computes every structure, answer key and number at build time, and this feature cannot
reach any of them: the allow-list in section 4 has no field for them. Staff edit the
sentence around the chemistry.

Wording can still state chemistry. Any override that changes a chemical claim is the
editor's responsibility, which is why section 12 asks whether a second person signs off.

## 9. Budgets

| Budget | Effect |
|---|---|
| `#/app` first open, 400 KB gzipped | Zero for the admin step: everything is in the lazy admin chunk. The student reader is a separate lazy module of well under 1 KB; measure the first-open payload before and after with `bundle_gate.py` and fail the change if it rises |
| Network | One select per admin viewer open. For students, one select per session, a few KB at most (a row is under 1 KB and there will be tens of rows, not thousands) |
| Supabase | Reads on a small public table. No Edge Function, no storage, no realtime |
| Tokens | None. No model call |

## 10. Build order

Each step is its own change, with its tests, and stops for the owner before the next.

1. The migration and `supabase/rls-tests/course_overrides_lesson.sql`, run on a local
   stack. `setCourseField` starts sending `updated_by`. Owner applies the migration.
2. `src/game/admin/overrides.ts` and the overlay in the viewer, read only: an edited
   field shows its tag. Test: a fixture row overlays the right slide field and an
   unknown id is ignored.
3. The edit control, Save, Use original, the Edited filter. Tests: the field name sent
   for each control is on the allow-list; the admin chunk still imports nothing from
   `app/progress`, billing or the chest (the pin in `adminViewer.test.ts` is widened to
   the new file, with `@/lib/supabase` allowed there and nowhere else in the viewer).
4. The student reader, lazy, with the payload measured before and after.
5. "Needs a look": the `base` comparison and its list.

## 11. Out of scope

- Editing structures, answers, orders or numbers (section 3).
- Editing the site's lesson pages. `src/lib/useCourse.ts` already does that for topics
  and reactions.
- Adding, deleting or reordering questions or lessons.
- Images and video. `lesson-media` has its own bucket and its own flow.
- Editing glossary entries, guidebooks, flashcard decks, shop items or button copy.
  Each can take the same pattern later with its own `kind`; none is designed here.
- Translations.
- Realtime co-editing. Two staff editing different fields do not collide (one row per
  field). Two editing the same field: the last save wins, and the read-back shows it.

## 12. Decisions only the owner can make

1. **Wording only?** As designed, staff cannot change which option is correct.
   Recommendation: keep it that way. Say so if you want it otherwise, because that is a
   different and much larger design.
2. **Who may edit?** Today `is_staff()` is `admin` and `owner`, which is you, Kai Walsh,
   Ryan Rathbun and V. Wedekin on the roster. Is that the list, or should a TA role
   edit too? A TA role does not exist yet.
3. **History.** Is "last edit wins, with who and when" enough, or do you want every
   past version kept so an edit can be traced and undone later? Keeping history means
   the dedicated table in section 4.
4. **Review before students see it.** Should an edit go live on Save, or wait until a
   second staff member (or you) approves it? Live on Save is simpler. Review is safer
   for chemistry wording.
5. **When do students see edits?** Build order puts the student reader at step 4, so
   for a while edits show in the admin only. Is that acceptable, or should steps 2 to 4
   ship together?
6. **The 600 character cap.** Long enough for an explanation? The longest shipped
   explanation should be measured before this is fixed.
7. **What else should be editable from the admin?** The request says "what is
   displayed". This design covers lesson questions. Glossary, guidebooks, decks, shop
   copy and button copy are each a separate, similar step. Which of them, in what
   order?
8. **The plan preview's free rule** (Unit 0 and Unit 1 free, quizzes and checkpoints
   open, everything else Pro) is still provisional in `src/game/admin/planView.ts`.
   Carried over from the 23 Oct proposal. Confirm or correct it.
