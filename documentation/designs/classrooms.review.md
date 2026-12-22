# Goldfish Review Report: Classrooms

**Target:** `documentation/designs/classrooms.md` and `documentation/designs/classrooms.draft.sql`
(round 1 draft of 17 Dec 2026).

**Run:** 17 Dec 2026, gauntlet dec17 round 2. Three Goldfish reviewers, each a separate
`claude -p` process with:

- the EGM persona as the system prompt (`agents/zoom_out.md`, `agents/design_critic.md`,
  `agents/implementation_readiness.md` from the `egm` plugin), matched to its standard
  (`zoom-out-standard`, `feature-spec-standard`, `implementation-readiness-standard`);
- **no CLAUDE.md of any kind and no memory**: `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` and
  `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, the CLI equivalent of `omitClaudeMd`. A probe run with the
  same flags confirmed the child saw no CLAUDE.md, AGENTS.md or memory index;
- no MCP servers (`--strict-mcp-config`) and read-only tools (`Read, Grep, Glob`);
- the GoldfishContext from `DESIGN-FIRST.md` passed in the prompt: `CLAUDE-blueberry-game.md`,
  `DATA-MODEL.md`, `STATUS.md`, `INHERITED-DECISIONS.md`, plus the live `src/` and `supabase/`.

Round 1's reviewers ran with the global CLAUDE.md loaded and their output was not kept, so they do
not count. These three are the review of record. The raw reports are in
`grignard/reports/gauntlet-dec17/classrooms-design/goldfish/` (`zoom_out.md`, `design_critic.md`,
`implementation_readiness.md`).

**Verdicts as given:** all three said "Phase 1 is not ready to build". All three found the same
Phase 0 blocker (the failed join attempt is rolled back by the exception that follows it). All
three called the core shape sound: one roster function for real names, keys in their own table,
column grants behind row policies, no model calls.

## Summary

Lens key: **ZO** zoom out, **DC** design critic, **IR** implementation readiness. Numbers are each
reviewer's own finding numbers. Findings raised by more than one reviewer are merged.

| Severity (highest any reviewer gave) | Count |
|---|---|
| Blocker | 4 (R1-R4) |
| Major | 19 |
| Nit | 7 |

| Disposition | Count |
|---|---|
| Accepted, spec and SQL changed | 25 |
| Accepted in part (the part not taken is reasoned in section 15 of the spec) | 4 |
| Deferred to the owner of another file | 1 |
| Rejected | 0 outright |

The disposition and the exact change for every finding are in section 15 of `classrooms.md`.
This file records what was found.

---

## Findings

### Blockers

**R1. The join rate limit can never trip.** ZO9, DC1, IR1.
`class_join_preview` and `join_class` insert a failed `class_join_attempts` row and then
`raise exception`. The raise rolls back the whole RPC transaction, insert included. No failed row
is ever stored, `join_rate_limited()` always sees zero, RLS check 12 cannot pass, and measure 1.4
reads an empty table. Draft SQL 276-279, 302-305.

**R2. Unit assignments can never be marked done.** DC2.
Nothing in production writes `unit_cleared` or `quiz_passed`; the only writer is the dev-only beta
snapshot (`src/game/app/progress.ts:415-416`). The pathway treats a unit as finished when every
playable lesson in it is done (`pathwayState.ts:144-150`), and that list lives only in TypeScript
(`PATHWAY_UNITS`), which SQL cannot read. Section 3 listed both events as existing signals.

**R3. The SQL is not split the way the phases are.** IR2.
Phase 0 says "migration parts 1-3" but Parts 1-2 are Phase 0 and Part 3 is Phase 1. Part 5 is
labelled Phase 1 but `attempt_score` is `language sql` and reads Phase 2 quiz tables, so the
Phase 1 migration would fail at create time. The Phase 1 `kind` check already accepts `quiz` and
`pka_set`.

**R4. The `reaction` kind and `reaction_pushed` are under-specified, and "not built" is out of
date.** IR3, DC5, ZO3.
`src/game/sandbox/MechanismMode.tsx`, `mechanismProgress.ts` and `mechanisms/u0.generated.ts` exist
(9 Unit 0 mechanisms: SN2, SN1, E1, E2). The spec names neither the writer of the event, nor what
"finished" means, nor how `flawless` is computed, nor which ids are valid. The section 1.1 example
("the four EAS mechanisms") is not reachable. The Train tab writes `node_cleared`, not
`reaction_pushed`.

### Major

**R5. Lateness and "after joining" use a time the student's device sets.** DC3, IR23, ZO13.
`progress_events.at` is client-written (`progressSync.ts:156`; migration line 42); `received_at`
is server-set. A student can backdate "done"; a wrong clock gives wrong late or missing states. The
honesty note covers whether work was done, not when.

**R6. The gradebook is one PL/pgSQL call per cell, and the 30 s refresh has no mechanism.**
DC4, IR12. 500 students x 60 assignments = 30,000 calls, about 90,000 queries, near the default
statement timeout. The teacher cannot subscribe to `progress_events` (own-row RLS). No poll
interval, visibility rule or cheap counts RPC is named. Section 4 never weighs a completions table.

**R7. Phase 1 has no security tests for its own tables.** DC6.
Scheduled assignment before `available_at`; another student's extension; teacher of A reading B;
student calling `class_gradebook`; `my_class_todo` returning only own rows; removed student losing
assignments. Also IR21: check 1 names tables that do not exist in Phase 0.

**R8. More prerequisite migrations may be missing on the live project.** DC7.
STATUS.md (25 Oct check) lists `progress_events`, `tutoring` (`is_tutor`), `user_pka_settings` and
`billing` as not live. A SQL-language function body is checked at create time, so
`can_create_class` and `class_roster` would fail the Phase 0 migration outright.

**R9. "anon gets nothing" is false for functions.** DC8, IR20.
New functions are executable by `PUBLIC` by default; `revoke ... from anon` leaves the inherited
grant. The repo pattern revokes from `public, anon` (`tutoring.sql:94-95`). `assignment_class`,
`quiz_class`, `question_class` also map any id to its class for any caller.

**R10. Any teacher can make any student a teacher, who then sees real names.** DC9.
Co-teachers can set `role = 'teacher'`; the privacy rule is bypassed by one update.

**R11. Co-teachers can archive, and unarchiving dodges the 20-class cap.** DC10, IR5, ZO12.
Q12's default ("only the owner archives") is not enforced by the grant.

**R12. Deleting the owner's account deletes the class, and may fail.** DC11, IR6.
Cascade erases every student's grades and chat, with no ownership transfer. Cascade order is not
guaranteed: if the `class_members` cascade runs before the `classes` one, the delete guard raises
and account deletion fails.

**R13. Closed-book aids do not match `toolAccess.tsx`.** DC12, IR15, ZO4.
`REFERENCE_TOOLS` is only `periodic` and `spectra`; `TOOL_TABS` also has `search`. Hiding "every
reference tool not allowed" leaves Reaction search visible. `glossary` and `naming` are routes,
not tools; `pka_table` is no surface at all. `src/test/toolAccess.test.ts` does not exist.

**R14. Mechanism keys already reach the browser.** DC13, ZO3.
Library entries with accepted arrows and symmetry classes are bundled (`mechanismQuestion.ts`
imports `MECHANISMS_U0`). G3 cannot hold for mechanism and route questions as written. The
existing symmetry-aware grader (`tabs/trainer/grade.ts`) imports chem-core, so it cannot sit in an
import-free `_shared` file; server grading needs its own pure comparison.

**R15. "Needs Pro: 31 of 40" has no source and discloses billing status.** DC14, IR10, ZO7.
No function counts it; `entitlements` is owner-and-staff only; it duplicates the `isPro` rule; in
a small class it reveals one student's status.

**R16. Spec and SQL disagree on signatures.** DC16, IR4, ZO12, IR21.
`create_class` (row vs uuid), preview columns, roster columns, `my_class_todo` columns,
`order_seed` and `class_quiz_regrades` missing from 5.1, quiz-vs-pka_set kinds, regrade allowed
under 'immediate' before release.

**R17. Guest (anonymous) accounts are not handled.** IR7, DC22.
Existing migrations refuse anonymous JWTs by claim; the draft never checks `is_anonymous`. The
invite link's behaviour for a guest is unspecified.

**R18. The assign picker and `ref_id` have no defined source or server check.** IR8, DC17.
No catalog module, id field, unit-to-lesson map, or course is named. Nothing on the server checks
`ref_id`; a teacher can assign a missing node or another class's quiz. Lesson ids come in two
formats (`u3-directing` vs older `lesson:<topic>`).

**R19. Recommendation ids are undefined; `learnIndex.ts` holds no guides.** IR9.
It holds only `REAGENT_NAMES` and `REACTION_GROUPS`. Modes and decks have no ids or href builders.

**R20. The Phase 1 file list is incomplete.** IR11.
Path tab mount, lesson-intro tag, extensions screen, flags, `supabase/seed.sql` fixtures,
`MechanismMode.tsx`, `mechanismProgress.ts`.

**R21. The class pKa preset would be erased, and the design is heavier than needed.** IR14, ZO5.
`pkaPreset()` falls back to `course_worksheet` for any unknown id, so `class:<id>` is wiped on
reload and synced back. ZO: copying the class values into the student's own row through the
existing `pkaSync.ts` path needs no new preset kind, cache or fallback rule. `pka_set` duplicates
`quiz`.

**R22. The Edge Function contract has gaps, and keys can skip the validator.** IR16, ZO8.
`validate` and `regrade` are not in the 8.1 table. Scoring for tries 2-3 is undefined
(`attempt_score` takes the max, so a third-try answer earns full credit, against Q4). Teachers can
write keys straight through PostgREST.

**R23. The chat word filter cannot match whole words and catches chemistry.** IR17.
`fold_display_name` strips spaces, so "is lutidine" folds to "islutidine", which contains a
blocked substring; the whole-word branch only fires when the whole message is the term.

**R24. Hidden chat messages stay on open screens.** IR18, DC21.
Realtime does not send an UPDATE that makes a row fail the subscriber's policy.

**R25. Scope: a small LMS built before anyone decided who pays.** ZO1, ZO2, ZO6.
Draft SQL for all phases while Q1, Q2, Q6-Q9 are open; Phase 1 carries extensions,
recommendations, bulk assign and scheduling; chat is a quarter of the design, the riskiest part,
and ignores `src/components/ui/group-chat.tsx` and the flagged Messages tab.

### Nits

**R26. Page title key and flag are wrong.** IR13, ZO11, DC18, IR22.
`TITLES` keys are `"app/..."`; a bare `classes` key never matches. `FlagId` requires a tab and a
"not open yet" notice and never gates rendering. The lesson link is `#/app/lesson/<node>`.

**R27. Loosely enforced columns.** DC19.
`created_by` insertable as anyone; `gen_random_bytes` needs pgcrypto; extensions for non-members;
races on the class cap and code uniqueness surface as raw errors.

**R28. Per-account rate limit, and the "real name" is a claim.** DC20.
Many accounts get round a per-user limit; `profiles.full_name` is student-editable.

**R29. Reuse missed in section 3.** ZO10, ZO14.
`_shared/billing.ts` already has `userClient` and `serviceClient`; `public.tutors` is an
email-keyed roster. The in-memory per-instance rate limit does nothing across instances.

**R30. Bookkeeping.** DC15, IR19, ZO15, DC17.
Section 15 empty; browser InChI comes from Ketcher's Indigo (`beats/draw/grade.ts`), not RDKit; the
unapplied `account_settings` migration header still prescribes the "teacher may select full_name"
policy that Alternative C rejects; a student who joins after a due date shows as "missing" at once.
