# Quick-pause pKa questions and a unit-end NMR question: design

| | |
|---|---|
| State | Draft for owner review, revised once after the Goldfish pass. Design only: no app code, no migration, no generator change |
| Written | 17 Dec 2026 (fold-fix-dec17 run, task 3) |
| Review | Zoom Out, Design Critic and Implementation Readiness ran on round 1. Section 14 maps every finding to its fix or the reason it was rejected |
| Brainstorm | Waived: the owner's two asks (section 0) fix the direction; the open choices are in section 15 |
| Bar | The owner's own exams: a pKa recall slot on 6 of 6 exams, always first, and a spectroscopy slot on 6 of 6, always last (`documentation/COURSE-OUTLINE-ORGO2.md` section 7, forms F1 and F18) |

GoldfishContext (paths under `grignard/grignard-app-source/`): `documentation/CLAUDE-blueberry-game.md`,
`documentation/DATA-MODEL.md`, `documentation/STATUS.md`, `documentation/INHERITED-DECISIONS.md`,
`documentation/PROBLEM-SOURCES.md`, `documentation/designs/classrooms.md`.

Chemistry in this document: every value, verdict and spectral feature a student sees is computed by
a generator (RDKit plus `PKA_TABLE`) or read from a cited source at build time. Where this document
names a reaction pair, it is a candidate for the generator to test, not a claim about its spectrum.

---

## 0. The requests

**(a) Quick pause.** Owner's wording: "Quick pause. In this reaction, pKa is not important because X,
but to keep you sharp, what is the pKa of this hydrogen?"

- The H is drawn red and underlined, drawn explicitly even where it is normally implicit. Usually it
  is the most acidic proton.
- "Because X" is derived per reaction (for example kinetic control, or a stronger
  nucleophile/electrophile effect). If pKa IS decisive, the card says so instead.
- At most one per lesson. Answered by typing a number.
- Grading (owner agreed to discuss): default plus or minus 0.5; also accept anything inside the
  published range where textbooks disagree (alcohols about 16 to 18, terminal alkynes 25 vs 26, amine
  N-H 35 to 38); above about 30, widen to about plus or minus 2 to 3; a close answer is marked right
  with a note naming the usual table value and that one pKa unit is a factor of 10.
- Settings: "Use my professor's values", an exact mode where answers must match the student's own
  table exactly. A classroom teacher can set the table for the class.
- Values come from a cited pKa table, stored as data with sources.

**(b) One NMR question near the end of each unit quiz** (and IR where it fits), the way the owner's
professor ended every exam with one. Example: an imine and an enamine product told apart by their
spectra.

---

## 1. Goals, non-goals, measures

### 1.1 Goals

- G1. Most lessons where a proton is plausibly in play show the pKa of one real proton in the
  reaction just studied, so F1 recall is practised throughout the course.
- G2. Every card states truthfully whether pKa decides the reaction; the reason is computed or cited.
- G3. A student whose professor uses different numbers is never marked wrong for using them.
- G4. Each unit exam whose chemistry allows it ends on one spectroscopy question whose answer is
  decided by a feature that survives the shift predictor's error.
- G5. No new runtime dependency.

### 1.2 Non-goals

- A general pKa reference. The 16 rungs of `packages/curriculum/src/pka.ts` stay the closed set of
  askable protons ("must not grow into one", its header).
- Predicting pKa from structure. The rung is matched by SMARTS (4.2).
- An on/off toggle for pauses. Skip is free (6.2), which covers "I don't want this now".
- Teacher-written pause cards.
- Coupling-constant, 13C-only or 2D-NMR questions.

### 1.3 Measures

- M1. Right-first-try rate per rung on pause cards (from `progress_events`, `beatId` `pka-pause:<node>`).
  Under 40% on a rung means the band or hint is wrong.
- M2. Share of right answers that were `close` (result kind `correct_alternative_route`, 6.3). Above
  50% on one rung means the shown value and what students are taught disagree; review that rung.
- M3. Right-first-try rate on each unit-exam finale. Under 30% flags a finale whose decisive feature
  is not readable on a phone.
- M4. Zero pause cards or finales ship without passing their generator gate (section 10 tests).

---

## 2. What already exists (reused, not rebuilt)

| Need | What exists | Where |
|---|---|---|
| Askable protons and values | `PKA_TABLE`, 16 rungs (`PkaSiteId`), each with `pka` and `source` | `packages/curriculum/src/pka.ts` |
| A student's own numbers | Presets `course_worksheet` (default) and `textbook`, per-rung overrides, `resolvePka`, `pkaValueFor`, `resolvedLadder` | `src/game/settings/pka.ts` |
| "Use my professor's values" input | Paste box reading a pasted sheet into overrides; refuses ranges, two numbers, unknown names | `src/game/settings/pkaPaste.ts`, `PkaSettings.tsx` |
| Values that follow the student | `user_pka_settings` row (own-row RLS, table grant), synced by `pkaSync.ts` | `supabase/migrations/20261023130000_user_pka_settings.sql` |
| Rung SMARTS | `rungSmarts` per rung, alias SMILES checked by RDKit | `src/game/settings/pkaAliases.json`, `scripts/check_pka_aliases.py` |
| Generator-side pKa helpers | `read_pka_table`, an ordered first-match `SITE_SMARTS`, `sites_of`, `most_acidic`, `pka_of`, a base-to-conjugate-acid map `BASES`, `keq_line`, `deprotonates_fully` | `scripts/u9_pools.py` ~1009-1075. `read_pka_table` is copied in `u5_pools.py`, `u8_pools.py`, `u9_pools.py`, `u10_pools.py` |
| Keq verdict thresholds | `classifyKeq` (10^-7, 10^7) | `src/game/energy/energyModel.ts` |
| Typed-number answer UI | The input box style and `AnswerTray` from `KeqTypedQuestion` (the component itself is a two-part Keq question and is not reused) | `src/game/energy/KeqTypedQuestion.tsx`, `src/game/beats/AnswerTray.tsx` |
| Number parsing | `parsePkaInput`, `pkaInputRejection` | `src/game/settings/pka.ts` |
| A coloured figure label | `FigureLabel.tone` (today `"number"`), drawn by `StructureFigure.tsx` | `src/game/onboarding/figures.ts`, `StructureFigure.tsx` |
| Class pKa values | Class values COPIED into the student's own `user_pka_settings` (no class preset; marker `blueberry.pka.classCopy.v1`); class quiz kind `pka` keyed at save time | `documentation/designs/classrooms.md` 7.2, 8.3 (draft, not built) |
| Product-from-spectrum question | `nmrProduct` pool kind: start, reagent, options; the product's 1H peak table plus an IR aid line (`peakRows`, `irAid`) | `src/game/tabs/spectra/NmrProductQuestion.tsx`, `spectraTypes.ts`, `content/u6/nmrProduct.ts` |
| Its generator | `REACTIONS` rows (reaction SMARTS, distractor SMARTS) and `build_questions`; already holds `alcohol-oxidation`, `fc-acylation`, `fischer`, `markovnikov-hbr` | `scripts/gen_spectra.py` ~546-627 |
| Shift predictor | Additive increments, `h_shift`, `c_shift`, `IR_RULES` | `scripts/gen_spectra.py` |
| Correlation chart | Cited range boxes (Pavia et al. 5th ed.) | `src/game/tabs/spectra/RangeChart.tsx`, `rangeChart.generated.ts` |
| Exam composition | `EXAM_SOURCES`, `examPool`, `interleave`, `withSideQuests`, `EXAM_RUNS`, `practicePool` | `src/game/beats/practice/pools.ts`, `src/game/syllabus/syllabusQuizzes.ts` |

---

## 3. Alternatives considered

| Option | Why not |
|---|---|
| A. A new lesson step for the pause | `lessonTemplate.test.ts` holds one step per slot. The pause is an interruption; it rides on the plan (6.1) |
| B. Pause as a new `PoolItem` kind | Every pool consumer (`testOutPool.ts` `candidatesOf`, `PracticeRunner`, `RevisitScreen`, `admin/slides.ts`, `recyclePoolEntriesFor`, `challengePool`) would have to learn to exclude it, and one missed filter puts a breather into a graded test-out. A separate per-node table (4.4) never reaches them |
| C. Pause as an MCQ | The owner asked for a typed number; F1 on the real exam is a blank |
| D. Import a large pKa dataset and ask any H | Every candidate is NonCommercial, all-rights-reserved or of unknown terms (section 5), and a free-form H needs a pKa predictor |
| E. A separate "professor table" store for exact mode | The overrides already are the professor's table. Exact mode is one boolean beside them (7) |
| F. Measured shifts (NMRShiftDB2, SDBS) for finales | SDBS forbids commercial use. NMRShiftDB2 licence section 4.5 binds software that relies on it (8.1) |
| G. A browser NMR predictor | Network at build or run time, unverified service terms, or NonCommercial (8.1) |
| H. Finales written by each unit script | Nine copies of spectra code, and every `u*Pools.test.ts` throws on an `nmrProduct` item in a unit pool. Finales are rows in `gen_spectra.py` `REACTIONS` instead (8.4) |

---

## 4. (a) Quick pause: how a card is made

### 4.1 Which lessons

A lesson node gets a pause card when its unit's generator finds a reaction in that lesson whose drawn
start material carries a proton matching a rung (4.2) and the verdict rules (4.3) do not refuse. Zero
or one per node.

Never in: a practice or quiz run, a unit exam, a test-out, Challenge, or Mistakes replay (none of them
read the pause table, 4.4). Not in parts lessons (every Unit 1 node today: `BeatRunner` sends a node
with a parts row to `PartsLesson` and never calls `planLesson`) until `PartsLesson` gains the same hook
(section 15 Q10).

Expected reach, by rung only (the generator decides each card):

| Unit | Rungs likely in play |
|---|---|
| 2 Aromaticity | `vinylic_or_aromatic_ch`, `phenol` (skip the phenol-acidity lesson: it is already about pKa) |
| 3 EAS | `vinylic_or_aromatic_ch` |
| 4 SNAr, benzyne | `vinylic_or_aromatic_ch`, `amine_nh` |
| 5 Alcohols, ethers, epoxides | `alcohol`, `protonated_alcohol` |
| 7 Aldehydes, ketones | `ketone_alpha_ch`, `alcohol`, `water` |
| 8 Acids, derivatives | `carboxylic_acid`, `ester_alpha_ch`, `amine_nh` |
| 9 Enolates | `ketone_alpha_ch`, `ester_alpha_ch`, `beta_dicarbonyl_alpha_ch` |
| 10 Amines | `ammonium`, `amine_nh` |
| 12 Pericyclic | `alkane_ch`, `vinylic_or_aromatic_ch` |
| 13 Carbohydrates | `alcohol` |
| 6 Spectroscopy, 0 Start here | none (no reactions) |

### 4.2 Which hydrogen

1. One ordered SMARTS list, most specific first, is the only source: `pkaAliases.json` gains
   `rungOrder: PkaSiteId[]` (u9's order: carboxylic acid, phenol, alcohol, water, beta-dicarbonyl
   alpha, ketone alpha, ester alpha, terminal alkyne, amine N-H, vinylic/aromatic, alkane, then the
   cationic rungs). u9's private `SITE_SMARTS` is deleted in favour of it.
2. Each H-bearing heavy atom takes the FIRST rung in that order that matches it (u9's `sites_of`).
3. The target is the atom whose rung has the lowest value under the default preset (u9's
   `most_acidic`). Refuse only when two different atoms tie on value with different rungs; the author
   then passes `atom=` (logged in provenance).
4. `check_pka_aliases.py` gains a check: the ordered matcher, run on every alias SMILES, returns that
   alias's own rung.

The figure: the unit script's own `figure()` draws the target H explicitly and labels it with a new
`tone: "pka-target"` on `FigureLabel`. `StructureFigure.tsx` draws that tone in the theme's error-red
ink (token `--bb-danger`, or the nearest existing danger token) with a 1.5 px underline. The words say
"the underlined H" so colour is never the only cue (WCAG 1.4.1). `figure()` today draws explicit H on
carbons only (`h_on`); the O and N case is added in the script of the phase that needs it (phase 2:
`scripts/u9_dec04.py`, the Unit 9 script that writes the current lessons; the others as their unit
joins).

### 4.3 Is pKa decisive here? Three verdicts

Inputs the generator has: the start SMILES, the atom-mapped reaction SMARTS the unit already uses for
the lesson, the target atom, and the reagent keys (structured, not the display string).

- **Does the reaction remove the target H?** Computed: run the mapped reaction with RDKit and compare
  the target atom's H count in reactant and product.
- **Can any base present remove it?** Computed for every base: `Keq = 10^(pKa_conj - pKa_target)`,
  under every shipped preset (table, `course_worksheet`, `textbook`), so the verdict holds for every
  student who has not overridden a rung.

| Verdict | Condition | Card lead (template; every number filled at render time, 4.4) |
|---|---|---|
| `decisive` | The reaction removes the target H | "Quick pause. Here pKa is the whole story: {base} takes this H. Its conjugate acid, {conj}, sits at about {pKa_conj}. What is the pKa of the underlined H?" |
| `not_decisive` | The reaction does not remove it, AND every base present gives `Keq < 10^-7` under every preset (or no base is present) | "Quick pause. pKa is not important here: the strongest base in the flask, {base}, is about 10^{gap} too weak to take this H. To keep you sharp, what is its pKa?" Acid-only variant: "...the reaction runs in acid, so nothing takes this H..." |
| `cited` | The reaction does not remove it, but some base could (`Keq >= 10^-7`) | The reaction entry must carry `cited_reason` (one clause, at most 90 characters, `lint_copy`) and `cited_ref` (an OpenStax section read to verify, or a unit-plan line the owner signed). Without both, the generator REFUSES the card |

The reagent map, `scripts/pka_reagents.json` (new), one record per reagent key:
`{ "display": "LDA", "conj_smiles": "CC(C)NC(C)C", "rung": "amine_nh" | null, "value": number | null,
"ref": "..." }`. A rung-backed record takes its value from the ladder at render time. A record with
`rung: null` (strong acids such as HBr, HCl, H2SO4, TsOH; NaH; organolithiums) carries its own `value`
and `ref` from the course's reagent reference (`source: reagent_reference` in `pka.ts` terms); these
values are used only inside the verdict check and are never askable. Each `conj_smiles` with a rung
must match that rung's SMARTS. A reagent key not in the map makes the generator refuse the card.

### 4.4 Data shape: a per-node table, not a pool item

```ts
// src/game/beats/pkaPause/types.ts (new)
export type PkaPauseVerdict = "decisive" | "not_decisive" | "cited";

export interface PkaPauseSpec {
  readonly id: string;                  // "pka-pause:<node>"
  readonly node: string;
  readonly figure: NamedFigure;         // start molecule, target H drawn, tone "pka-target"
  readonly reagents: string;            // display, as the unit prints it ("LDA, THF, -78 °C")
  readonly rung: PkaSiteId;             // the answer's rung; no value stored
  readonly verdict: PkaPauseVerdict;
  readonly base?: { readonly display: string; readonly conjLabel: string;
                    readonly conjRung: PkaSiteId | null; readonly conjValue?: number };
  readonly acidOnly?: true;             // selects the acid variant of the not_decisive lead
  readonly cited?: { readonly reason: string; readonly ref: string };
  readonly provenance: string;          // script, matched SMARTS, mapped reaction, Keq per preset
  readonly placeholder: true;           // a draft until the owner signs it, like every pool entry
}
```

Each unit script writes `src/game/content/u<N>/pkaPauses.ts` exporting `U<N>_PKA_PAUSES:
Readonly<Record<string, PkaPauseSpec>>` (keyed by node, so "one per lesson" is the data's shape).
`src/game/content/pkaPauses.ts` (new) merges them and exports `pkaPauseFor(node): PkaPauseSpec |
undefined`. Pools, runs, test-outs and Mistakes never see it.

The lead, the Keq gap, the conjugate acid's value and the hint's neighbours are rendered at answer
time from the student's settings through `pkaValueFor` (`conjValue` only when `conjRung` is null). The
lead never prints the target's own value.

---

## 5. Sources for values and bands

The shown value stays what it is today: `pkaValueFor(settings, rung)`. New is a **band** per rung,
the range inside which a non-exact answer counts.

**Bands are computed, mostly from data already in the repo**: for each rung, `lo` and `hi` are the
minimum and maximum of the `PKA_TABLE` value, the `course_worksheet` value and the `textbook` value
(for example amine N-H gives 35 to 38, the owner's range). A short cited map adds values the presets do
not carry:

```ts
// src/game/settings/pkaBands.ts (new)
export const PKA_EXTRA_CITED: Readonly<Partial<Record<PkaSiteId, readonly { value: number; ref: string }[]>>> = {
  alcohol:            [{ value: 18, ref: "<cited row, read to verify>" }],
  terminal_alkyne_ch: [{ value: 26, ref: "<cited row, read to verify>" }],
};
export function pkaBand(rung: PkaSiteId): { lo: number; hi: number };
```

The two values above are the owner's numbers from the request; phase 1 replaces each `ref` with the
source row it was checked against, or drops the value. Bands are not stored per student; a student's
override outside the band is still right in rule 3 of 6.3 (it is the shown value).

Sources checked for those extra values (and for any later one):

| Candidate | What it is | Licence, as checked 17 Dec 2026 | Use |
|---|---|---|---|
| The course worksheet (`reference images/pKa Values_Names of functional groups.pdf`) | The owner's professor's handout; the default preset | Values only are stored, as today | Already the default |
| OpenStax Organic Chemistry, Appendix B, Table B1 "Acidity Constants for Some Organic Compounds" | About 40 acids, -1.8 to about 60, traced to Serjeant and Dempsey (IUPAC 1979) | CC BY-NC-SA 4.0 (`PROBLEM-SOURCES.md`, verified 28 Sep 2026); the page also forbids ingestion into generative AI without permission | Read to verify one value; cite the row; never copy the table |
| Evans and Ripin pKa compilation (PDF, at organicchemistrydata.org and many course sites) | Wide table, water and DMSO, citing primary papers | No licence or terms found (search, 17 Dec 2026). Treat as all rights reserved | Cite the primary paper it names, not the PDF |
| Reich/Bordwell DMSO tables (organicchemistrydata.org, "Hans Reich's Collection") | DMSO pKa by functional group | Footer "© 2026 ACS Division of Organic Chemistry"; no reuse terms on the page (fetched 17 Dec 2026) | DMSO is a different scale from the course's ladder; only to justify the wide rule above 30 |
| Williams, "pKa Values in Water" (same site) | Water compilation | No terms found; not separately verified | As Evans |
| IUPAC Digitized pKa Dataset v2.4a (github.com/IUPAC/Dissociation-Constants) | 24,211 aqueous rows from Serjeant and Dempsey 1979 and Perrin 1965/1972 | **CC BY-NC 4.0**, IUPAC attribution (fetched 17 Dec 2026) | NonCommercial: read to verify only |

A single measured value is a fact; citing one read from a NonCommercial source to set a band edge is
not copying the table. This is the "read to verify, never copy" stance `PROBLEM-SOURCES.md` already
takes. It is the owner's call (Q6).

---

## 6. (a) Quick pause: where it plays and how it is graded

### 6.1 Placement

`LessonPlan` (`src/game/beats/template.ts`) gains `pause?: { readonly node: string; readonly after:
ContentSlot }`. `planLesson` sets it from `pkaPauseFor(node)` and pace only (pure, as now): absent at
pace +1; `after` is `"produce"` when the plan has a produce step, else the last step's slot.

`SlotRunner` (in `BeatRunner.tsx`) plays the card between that step and the next, and skips it when:
the journal already has `node_cleared` for the node (first clear only; replays stay quick), or the run
is Challenge. A lesson resumed from `lessonSave` shows the pause if its `after` step finishes in the
resumed session. The pause is not a step: the step count, the progress bar and
`lessonTemplate.test.ts` are unchanged.

### 6.2 The card

```
 ┌────────────────────────────────────┐
 │ QUICK PAUSE                        │
 │ [start molecule, the H in red,     │
 │  underlined]      LDA, THF, -78 °C │
 │ Here pKa is the whole story: LDA   │
 │ takes this H. ...                  │
 │ What is the pKa of the underlined  │
 │ H?            [   20   ]  [Check]  │
 │ Hint                         Skip  │
 └────────────────────────────────────┘
```

- Input styled as `KeqTypedQuestion`'s, `inputMode="decimal"`, parsed by `parsePkaInput`, refused with
  `pkaInputRejection`'s message.
- Skip: no result, no event, nothing in the economy moves, the lesson continues.
- After Check, `AnswerTray` shows the verdict line (6.3); Continue resumes the lesson. Wrong answers
  may retry; the first answer is the judged one (as `KeqTypedQuestion`).
- Economy and the flawless mark: section 15 Q3. Default proposed: a right answer pays as a lesson
  quick question does (`documentation/ECONOMY.md`); a wrong answer never breaks the lesson's flawless
  mark, because the pause is not part of the lesson's graded steps.

**Recording.** One `BeatResult` per judged answer, written to the existing `progress_events` journal
(insert-only own-row RLS and grant, unchanged; nothing new stored server side; no payout decided
outside the existing lesson path):

| Grade | `BeatResult.kind` | `cause` (`BeatShapeCauseId`, three new members) |
|---|---|---|
| right | `correct` | `pka_recalled` |
| close | `correct_alternative_route`, `routeTaken: "inside the published band {lo} to {hi}"` | `pka_recalled_in_band` |
| wrong | `invalid` | `pka_outside_band` |
| exact miss | `invalid` | `pka_not_professor_value` |

`beatId` `pka-pause:<node>`; `level`, `elapsedMs`, `at` as every beat; `hinted: true` after a hint.

### 6.3 Grading

```ts
// src/game/beats/pkaPause/grade.ts (new)
export interface PkaGrade {
  readonly right: boolean;
  readonly close: boolean;        // right, but not within 0.5 of the shown value
  readonly shown: number;
  readonly band: { lo: number; hi: number };
  readonly factor: number;        // 10^|entered - shown|, rounded for the note
  readonly direction: "too_strong" | "too_weak" | null;  // entered below shown = acid claimed too strong
}
export function gradePka(entered: number, rung: PkaSiteId, settings: PkaSettingsSnapshot,
                         exact: boolean): PkaGrade
```

1. `shown = pkaValueFor(settings, rung)`.
2. `exact`: right if `entered` and `shown`, both rounded to one decimal, are equal. Otherwise wrong.
3. `|entered - shown| <= 0.5`: right.
4. `pkaBand(rung).lo - 0.5 <= entered <= pkaBand(rung).hi + 0.5`: right, close.
5. `shown > 30` and `|entered - shown| <= wide(shown)`: right, close. `wide` is 2 when `shown` is 30
   to 45 and 3 above 45 (Q1).
6. Otherwise wrong.

Tray lines (filled at runtime): right, "Right. Your table has {label} at about {shown}."; close,
"Counts. Your table says about {shown}; books print {lo} to {hi}. One pKa unit is a factor of 10, so
{entered} vs {shown} is about {factor}x."; wrong, "Not quite. Your table has {label} at about
{shown}. {entered} makes it about {factor}x too {strong/weak} an acid."; exact miss, "Your
professor's table has {shown}. Exact mode is on, so only {shown} counts."

### 6.4 Hint ladder

Same two presses and the same cost rule as `hint.ts`: nothing in the economy moves; an answer after a
hint is not right first try.

1. First press: a fixed sentence per rung CLASS (a map in `beats/pkaPause/`, not a field per card),
   naming what the H sits on, never a value: "The underlined H is on {an O / an N / a carbon next to
   one C=O / a carbon between two C=O / an sp carbon / an sp2 carbon / an sp3 carbon}. Which row of
   your ladder is that?"
2. Second press: two rows of the student's own ladder, the nearest rungs whose resolved value is
   STRICTLY below and strictly above the target's (ties skipped; if one side has none, one row), the
   target row blank. Read-only, rendered with the `PkaSettings.tsx` ladder row.

---

## 7. (a) Settings: exact mode, and the class tie-in

### 7.1 Student

`PkaSettings.tsx` gains one toggle, "Use my professor's values exactly" (off by default), with the line
"Answers must match the values on this page exactly. Paste your professor's sheet above first." When
on with no overrides and the course preset, the line adds that the shipped values are in use.

Code:

- `PkaSettingsSnapshot` gains `exact: boolean` (default false).
- `PkaSettingsSource` gains `setExact(on: boolean)`. `load()`, `replaceAll(next)` and `reset()` carry
  `exact` (reading a stored snapshot without it gives false), so it survives reload and sync.
- `pkaSync.ts`: `Row` gains `exact_match?: boolean`; the select names `exact_match`; push and adopt map
  `exact` to and from `exact_match`.

### 7.2 Security and storage

| Item | Table | RLS | Grant | Server check |
|---|---|---|---|---|
| `exact` | `public.user_pka_settings`, new column `exact_match boolean not null default false` | Unchanged: the four own-row policies in `20261023130000_user_pka_settings.sql` | Unchanged: table-level `select, insert, update, delete` to `authenticated` covers the new column | None: a preference, not an entitlement; no money or access hangs on it |
| Pause results | `progress_events` (existing) | Unchanged | Unchanged | None new |

Migration `supabase/migrations/<ts>_user_pka_exact.sql`: one `alter table ... add column`. Order: the
migration is applied to the live project BEFORE the `pkaSync.ts` change merges, because a select of a
missing column fails and drops every student's sync to "device".

### 7.3 Classroom (when classrooms is built)

Per `classrooms.md` 7.2, class values are copied into the student's own settings. The copy carries
`exact` too, so the class choice becomes the student's own (they can turn it off, as with any copied
value). The class `pka` quiz key, computed when the teacher saves, becomes `{ rungId, value, lo, hi,
exact }`, so the `class-quiz` Edge Function's own copy of the 6.3 rule needs neither `PKA_TABLE` nor
the bands. A vitest test runs both copies over one fixture table, as `classrooms.md` already does for
its stereo helpers. Nothing here is built before classrooms is.

---

## 8. (b) Unit-end NMR question

### 8.1 Where spectra come from: sources checked

| Source | What | Licence / terms, as checked | Offline in a build script? | Verdict |
|---|---|---|---|---|
| In-house predictor, `scripts/gen_spectra.py` | Additive increments, our code | Ours | Yes | **Use, inside its validated range only** (8.2) |
| Pavia, Lampman, Kriz, Vyvyan, *Introduction to Spectroscopy* 5th ed. | The range table behind the correlation chart | Book; ranges are facts, cited | Yes, already in `rangeChart.generated.ts` | **Use** for range checks and to validate new predictor rules |
| NMRShiftDB2 data | Measured, assigned 1H/13C | nmrshiftdb2 Database License (ODbL-derived). 3.1 allows commercial use; **4.5 requires software that relies on the database, a derivative database or a produced work to be OSI-licensed** (fetched 17 Dec 2026; `PROBLEM-SOURCES.md` 28 Sep). This repo is `"private": true`, no licence | Yes (158 MB, not in repo) | **Not for new items** (8.1.1) |
| SDBS (AIST) | Measured 1H, 13C, IR, MS | No commercial use without permission; 50 spectra a day | No | No |
| NIST WebBook | IR, MS | All rights reserved (Standard Reference Data Act) | No | No |
| nmrdb.org predictor (web) | HOSE-code and NN prediction | Service terms not verified | No | No for a build step |
| NMRium | React spectrum viewer | MIT (GitHub, fetched 17 Dec 2026); no predictor stated on the repo page | n/a | Not needed |
| `nmr-processing` (npm) | Processing and prediction helpers | **CC-BY-NC-SA-4.0** (npm registry, 17 Dec 2026) | Yes | No: NonCommercial |
| `nmr-predictor` (npm) | 1H/13C predictor | MIT code; last published June 2022; README calls its 1H library an in-house beta; data provenance not verified | Downloads its database | No |

#### 8.1.1 Already shipped: Unit 6's measured shifts

`scripts/u6_nmr_reference.py` calls NMRShiftDB2 "open data, CC BY-SA"; the licence text says otherwise
(above). Unit 6 plots measured shifts read from it. This design does not fix that (no app code) and
does not widen it: finales use the predictor only. Recommended as its own STATUS item, with the
owner's choice in Q7.

### 8.2 Two gates on every finale

**Applicability gate.** The predictor is reliable only where its rules were checked. Today `h_shift`
has no C=N rule (an imine C-H falls into the vinyl branch), `c_shift` treats C=N as an alkene carbon,
nothing handles N on a vinyl carbon, and `IR_RULES` has no C=N band. So: every H and C environment in
every option must come from a rule tagged as validated against a cited Pavia range (a new `validated`
tag on each rule, with its range reference); otherwise the generator refuses the item. Unit 7's
imine/enamine pair waits for new rules (imine C-H, C=N 13C, enamine C=C-N, IR C=N), each validated
the same way, in phase 5.

**Robust-feature gate.** The student sees `NmrProductQuestion`: the product's 1H peak table and an IR
aid line. So the answer must differ from every distractor in a feature readable there that does not
depend on a predicted shift being precise:

| Feature | Computed by |
|---|---|
| `h1_signal_count` | RDKit symmetry classes of H-bearing atoms; two classes predicted within 0.1 ppm count as one |
| `integration` | H count per class |
| `multiplicity` | n + 1 from neighbouring H count |
| `range_presence` | A signal in a Pavia range no other option has a signal in, at least 0.5 ppm inside the range edge |
| `ir_band` | A band from `IR_RULES` present in one, absent in the other |

`build_questions` today asserts only that rounded 1H signatures differ (`signature()` rounds shifts to
0.1 ppm). For finales that assertion becomes: the shift-free signature (counts, integrations,
multiplicities, range buckets, IR bands) differs. The first feature that separates the answer from
every distractor is written into the item. If none does, the pair is dropped, not softened.

### 8.3 Data shape

`NmrProductQuestion` (`src/game/tabs/spectra/spectraTypes.ts`) gains
`readonly decisive?: { readonly feature: "h1_signal_count" | "integration" | "multiplicity" |
"range_presence" | "ir_band"; readonly say: string }`. `say` is one generated line ("Only one of these
has a 1H signal between {lo} and {hi} ppm."), shown after answering beside the existing explanation.
Unit 6's existing items gain it when they pass the gates.

### 8.4 Where finales live and how they play

- Rows in `gen_spectra.py` `REACTIONS`, each with a unit tag. `build_questions` writes them to
  `nmrProducts.generated.ts` as now.
- `src/game/content/examFinales.ts` (new), modelled on `content/u6/nmrProduct.ts`: wraps each finale as
  a `PoolEntry` under a non-map pool key per unit (`u<N>-exam-finale`), merged into `ALL_POOLS` in
  `practice/pools.ts`. No lesson node owns that key, so lessons, test-outs and Challenge never draw it,
  and the unit pool tests' "no nmrProduct in a unit pool" rule still holds.
- `practice/pools.ts` gains `EXAM_FINALE: Record<checkpointId, entryId>`. `practicePool` appends the
  finale AFTER `withSideQuests(...)` (whose `slice(0, own.length)` would otherwise cut it when a side
  quest is covered). A finale is allowed only for checkpoints in `EXAM_RUNS` (scored as a whole set):
  an in-a-row run can clear before the last item. Unit 7 is not in `EXAM_RUNS` today (Q5); Unit 12
  has no `EXAM_SOURCES` row and gets no finale until it has an exam.
- Rendering is `NmrProductQuestion` as it is (1H table, IR aid), not `SpectraCard`. Whether to move
  finales to drawn plots is Q11. In an exam the spectra tool stays hidden, as for every assessment.
- Unit 6 gets no finale: its exam already ends on a structure drawing from spectra (its F18).
- The exam grows by one item (Q4 asks whether it should replace one instead).

### 8.5 Which units, natural or forced

"Natural": the unit's own reactions give two plausible products that the 8.2 gates can separate. The
pairs are candidates; the generator decides, and drops any that fail.

| Unit | Verdict | Candidate pair |
|---|---|---|
| 1 Dienes | Natural | 1,2- vs 1,4-adduct of HBr and 1,3-butadiene |
| 2 Aromaticity | Natural; u2-nmr already lends to the exam | reuse an existing u2-nmr item as the finale |
| 3 EAS | Natural | ortho vs para product of one substitution (the existing `fc-acylation` row) |
| 4 SNAr, benzyne | Natural | the two benzyne addition products from a para-substituted aryl halide |
| 5 Alcohols | Natural | PCC aldehyde vs chromic-acid acid from one primary alcohol (existing `alcohol-oxidation` row) |
| 6 Spectroscopy | Has its own F18 | none |
| 7 Aldehydes, ketones | Natural, after the predictor rules (8.2) | imine vs enamine from one carbonyl (owner's example) |
| 8 Acids, derivatives | Natural | ester vs amide vs acid from one acyl chloride (cf. the existing `fischer` row) |
| 9 Enolates | Natural | kinetic vs thermodynamic methylation of 2-methylcyclohexanone |
| 10 Amines | Natural | Hofmann vs Zaitsev alkene |
| 11 Phenols | Natural when built | O- vs C-allylation |
| 12 Pericyclic | Natural for a Claisen rearrangement; no exam yet | allyl aryl ether vs rearranged product. Diels-Alder endo/exo is **forced** (needs coupling constants) |
| 13 Carbohydrates | **Forced**: anomers differ by coupling, beyond n + 1; glycoside vs hemiacetal is possible but thin | skip unless the owner wants it (Q9) |
| 14 Amino acids | **Forced** | skip |
| 15 Lipids | Borderline: saturated vs unsaturated by vinylic integration | owner's call (Q9) |

Expected: up to eight finales once the gates run (1, 2, 3, 4, 5, 8, 9, 10), Unit 7 after phase 5,
Unit 6 keeps its own.

---

## 9. Generators

### 9.1 One shared pKa module

`scripts/pka_common.py` (new): the four `read_pka_table` copies and u9's `sites_of`, `most_acidic`,
`pka_of`, `BASES`, `keq_line`, `deprotonates_fully`, moved here; reads `rungOrder` and `rungSmarts`
from `pkaAliases.json` and the reagent map from `pka_reagents.json`. u5, u8, u9 and u10 import it (a
pure move; their generated output must be byte-identical before and after, checked by rerunning).
It adds one function: given a node, a start SMILES, a mapped reaction SMARTS, reagent keys and an
optional citation, return a `PkaPauseSpec` dict without the figure, or raise with the reason. The
unit script draws the figure and writes `content/u<N>/pkaPauses.ts`.

### 9.2 Spectra

`gen_spectra.py` gains the `validated` tags, the shift-free signature, the `decisive` field and the
finale rows with unit tags. No unit script writes spectra.

---

## 10. Tests

| Test | File | Pins |
|---|---|---|
| Grading | `src/game/test/pkaPauseGrade.test.ts` (new) | Rule 3: 16.3 vs alcohol 16, right. Rule 4: 17.8 vs alcohol (band 16-18), close. Rule 5: 39.8 vs `amine_nh` on the textbook preset (shown 38, band 35-38), close (wide 2); 47 vs `alkane_ch` 50, close (wide 3). Rule 6: 19 vs alcohol, wrong, direction too weak. Exact: 15.7 vs 16, wrong; 16.0 vs 16, right. Override outside the band is right at its own value |
| Bands | `src/game/test/pkaBands.test.ts` (new) | For every rung: the table, `course_worksheet` and `textbook` values all lie in `pkaBand`; every `PKA_EXTRA_CITED` entry has a non-empty `ref`; keys are rungs |
| Pause table | `src/game/test/pkaPauses.test.ts` (new) | Keys are lesson nodes with no parts row; `rung` is a `PkaSiteId`; `cited` verdicts carry reason and ref; the rendered lead, under both presets, never contains the target's value; `pkaPauseFor` is undefined for every practice, quiz and checkpoint node |
| Plan | `src/game/test/lessonTemplate.test.ts` (extend) | `pause` only when `pkaPauseFor(node)` exists and pace is not +1; steps unchanged |
| Hint neighbours | same as Grading | Strictly below/above under both presets and with a tie-making override (alcohol target with water at 16) |
| Settings | `src/game/test/pka-settings.test.ts`, `pkaSync.test.ts` (extend) | `exact` defaults false, survives `load`, `replaceAll`, `reset` and a sync round trip; a stored snapshot without it loads |
| Ordered matcher | `scripts/check_pka_aliases.py` (extend) | Every alias SMILES gets its own rung from the ordered matcher |
| Spectra gates | `scripts/gen_spectra.py --check` (new flag) and `src/game/test/spectra.test.ts` (extend) | The generator recomputes both gates for every item; the vitest test checks every finale has `decisive`, and that each `EXAM_FINALE` id resolves to an `nmrProduct` entry |
| Exam finale | `src/game/test/examFinale.test.ts` (new) | For each `EXAM_FINALE` checkpoint: it is in `EXAM_RUNS`; `practicePool` ends on the finale with an empty syllabus and with every side quest covered |
| Existing exam tests | `u3Pools`, `u4Pools`, `u5Pools`, `u8Pools`, `u9Pools`, `u10Pools` `.test.ts` (update, for units given a finale) | Their "sorted practicePool equals EXAM_SOURCES" assertion becomes "EXAM_SOURCES plus the finale"; "ending on a route question" moves to the item before the finale |
| Card | `src/game/test/pkaPauseCard.test.tsx` (new, jsdom) | Target label has tone `pka-target` and an underline; Skip writes no result; a right answer writes `correct` with `beatId` `pka-pause:<node>`; close writes `correct_alternative_route` |

Iterate per file with `npx vitest run <path>`; full `npm test` once per phase.

---

## 11. Budgets

- No new dependency. The pause card plus `grade.ts`, `pkaBands.ts` and the merged pause table: under
  6 KB gzipped in the lesson chunk (estimate; the table is about 0.5 KB per card).
- `PkaSettings.tsx` stays lazy; the card imports `pka.ts` (already in the lesson chunk) and never
  `pkaPaste.ts`.
- Finales: one `nmrProduct` entry per unit, under 1 KB each. No model calls.

---

## 12. Phasing

1. **Grading and bands.** `pkaBands.ts` with the two extra values cited or dropped, `gradePka`, tests.
2. **Shared module.** `scripts/pka_common.py`, the pure move (byte-identical outputs), `rungOrder`,
   the reagent map, the ordered-matcher check.
3. **Pause cards, Unit 9.** `figure()` O/N explicit H and the `pka-target` tone in
   `scripts/u9_dec04.py`, `content/u9/pkaPauses.ts`, the card, `LessonPlan.pause`, the `SlotRunner`
   hook, local exact mode. Owner reviews on the phone.
4. **Pause cards, other units**, each with its test.
5. **Exact mode synced.** Apply the migration, then merge the `pkaSync.ts` change.
6. **Spectra gates.** `validated` tags, the shift-free signature, `decisive`; run Unit 6's nine items
   through them (some may drop). Add and validate the imine and enamine rules.
7. **Finales.** Unit 5 first (its row exists), then 3, 8, 9, 10, 1, 2, 4; Unit 7 when Q5 is answered.
8. **Classroom tie-in**, with the classrooms build.

Phases 1-5 and 6-7 are independent.

---

## 13. Risks

- **A wrong verdict teaches the wrong thing.** Verdicts are computed from the mapped reaction and the
  ladder under every preset; the one judgement case (`cited`) refuses without a citation; every card is
  a draft until the owner signs it.
- **The matcher picks the wrong H.** Ordered first-match plus the alias check; refusal on a true tie.
- **A student's override flips a verdict** (for example a professor's value that makes a "too weak" base
  strong enough). The verdict was checked under the shipped presets only. Accepted: the card's
  numbers are rendered from the student's table, so the arithmetic shown stays right even if the
  sentence's premise weakens; section 15 Q12 asks whether to hide the card in that case instead.
- **Predictor error flips an answer.** Applicability gate plus shift-free features.
- **NMRShiftDB2 section 4.5** is live in Unit 6 (8.1.1).

---

## 14. Review findings and how they were handled

Round 1 ran Zoom Out (ZO), Design Critic (DC) and Implementation Readiness (IR) in parallel. DC and IR
stalled and were asked to hand back early; DC said it had not read `run.ts`, `pkaSync.ts` in full or
`STATUS.md`, and IR had not checked assessment-mode tool hiding, `hintRung` or `lint_copy`. Every
finding below was checked against the code before it was accepted.

| # | Finding | Source | Decision | Where |
|---|---|---|---|---|
| R1 | Overlapping rung SMARTS: "atom matches two rungs, refuse" would refuse nearly every card | ZO1, DC1 | Accept | 4.2: ordered first-match, `rungOrder`, alias check |
| R2 | Most of the "new" pKa helper exists in u9, and `read_pka_table` is copied four times | ZO2 | Accept | 2, 9.1: `pka_common.py` as a pure move |
| R3 | Pause as a `PoolItem` leaks into test-outs, Mistakes, slides, recycle | IR1 | Accept, by a simpler route than IR's: a per-node table no pool consumer reads | 3 (B), 4.4 |
| R4 | Parts lessons (all of Unit 1) never call `planLesson`; visibility rules had no owner | IR2, DC8 | Accept | 4.1, 6.1 (`SlotRunner` hides; parts lessons wait, Q10); `after` typed `ContentSlot` |
| R5 | No mapping from grades to `BeatResult`; "close" and "skip" unmeasurable | IR3, DC8 | Accept | 6.2 table, three new cause ids; skip writes nothing (M-measures exclude skips) |
| R6 | `load`/`replaceAll`/`reset`/`pkaSync` drop new fields; column naming; deploy order | IR4, DC8 | Accept | 7.1, 7.2 |
| R7 | `pause_card` signature could not compute a verdict; figure ownership; red mark type | IR5 | Accept | 4.3 (structured reagent keys, mapped reaction), 4.2 (`FigureLabel.tone`), 9.1 |
| R8 | Numbers baked at build time contradict `pkaValueFor`; neighbours stored | ZO7, DC5, IR6 | Accept | 4.4, 6.4 |
| R9 | Hint neighbours tie with the target and give the answer away | DC6 | Accept | 6.4: strictly below/above, test |
| R10 | Verdict gaps: acids are not rungs; NaH direction was backwards; "decisive" fired on any Keq within 7 units | DC7 | Accept | 4.3: decisive = the mapped reaction removes the H; reagent map with non-rung acids and bases |
| R11 | The spec stated spectral facts from memory (Unit 9 multiplicities, imine shift) | DC7 | Accept | 8.5 lists pairs only; header note |
| R12 | Five verdicts collapse to three | ZO8 | Accept | 4.3 |
| R13 | Predictor has no C=N rules; ±0.3 ppm holds only inside validated rules; counts need a separation | DC2, IR7 | Accept | 8.2 applicability gate; Unit 7 after phase 6 |
| R14 | `NmrProductQuestion` shows a 1H table and IR aid, not `SpectraCard`; no 13C panel; `panel` field meaningless | ZO4, IR7 | Accept | 8.2 features cut to what is shown; 8.3 drops `panel` and `estimated`; 8.4; SpectraCard move is Q11 |
| R15 | Options carry no peaks, so vitest cannot recompute the feature | IR7 | Accept | 10: recompute in `gen_spectra.py --check` |
| R16 | Finales in unit scripts break the pool tests and duplicate `REACTIONS` | ZO3 | Accept | 3 (H), 8.4, 9.2 |
| R17 | "Always last" fails: `withSideQuests` slices; Unit 7 not in `EXAM_RUNS`; Unit 12 has no exam; existing exam tests break | DC3, IR8 | Accept | 8.4, 10, Q5 |
| R18 | Classroom section relied on the `class:<id>` preset and `pka_opt_in`, which classrooms R21 removed | DC4 | Accept | 7.3: copy `exact` with the values; key `{rungId, value, lo, hi, exact}` |
| R19 | Bands mostly exist in the presets; drop the band file, check script and citation-per-bound schema | ZO5 | Accept | 5: computed bands plus a two-entry cited map |
| R20 | Band test ignored the default preset; the wide-rule fixture actually hit the band rule | DC8, IR6 | Accept | 10 fixtures |
| R21 | Cut the "Quick pauses" toggle | ZO6 | Accept | 1.2, 7.1 |
| R22 | Shrink 7.3 to a sentence | ZO6 | Partly: kept one short paragraph, because the request asks for the teacher tie-in and DC4 showed the old text was wrong | 7.3 |
| R23 | Simplify `PkaGrade`; drop extra suppression branches | ZO9 | Partly: `PkaGrade` is one interface; "first clear only" kept because a replayed lesson would otherwise repeat the same card every time | 6.1, 6.3 |
| R24 | Hint wording "first press charges" contradicted `hint.ts` | DC8 | Accept | 6.4 |
| R25 | Move the NMRShiftDB2 problem out, shrink the 9-row source table to one line | ZO10 | Reject the shrink: the request asks for the sources and licences to be evaluated, so the table stays; accept moving the Unit 6 fix to its own STATUS item | 8.1, 8.1.1 |
| R26 | Drop the code-level `pause_card` parameter list | ZO10 | Accept | 9.1 states the contract only |

---

## 15. Open questions for the owner

1. **Wide tolerance above 30.** The draft accepts within 2 units when the table value is 30 to 45 and
   within 3 above 45 (for example 47 for an alkane C-H at 50 counts). Are those the numbers you want,
   or one flat figure?
2. **Does a "close" answer count as fully right?** The draft says yes (it pays and keeps "right first
   try"), with the note naming the table value and the factor of 10. Or should close be right but not
   "first try"?
3. **Economy.** Should a right pause answer pay like a lesson quick question, or pay nothing and just be
   a breather? The draft pays; a wrong or skipped one costs nothing and never breaks the lesson's
   flawless mark.
4. **Exam length.** The NMR finale makes each exam one item longer (21 instead of 20). Keep that, or
   drop one of the 20 so it stays 20? Several unit plans chose to end on a drawing or a route question;
   the finale now comes after it.
5. **Unit 7's exam.** It is played "in a row" today, which can finish before the last item, so the
   finale would rarely be reached. Move Unit 7 to "scored as a whole set" like Units 3, 5, 8, 9 and 10,
   or give Unit 7 no finale?
6. **Citing NonCommercial sources for single numbers.** The two extra band values (alcohol 18,
   terminal alkyne 26) would be checked against tables that are NonCommercial or have no stated terms
   (OpenStax, the IUPAC dataset, Evans). The draft treats one cited number as a fact, not a copy of the
   table. Are you comfortable with that, or should those two values come only from your professor's
   sheet and the textbook preset?
7. **Unit 6 already uses NMRShiftDB2 shifts**, whose licence (section 4.5) requires software built on it
   to be open source; Blueberry is not. Choose one: (i) email the NMRShiftDB2 maintainers for written
   permission, (ii) switch Unit 6 to predicted shifts inside cited ranges (the generator already has
   this path), or (iii) get a lawyer's reading. Either way the script's "CC BY-SA" comment is wrong and
   should be fixed.
8. **Should each unit exam also OPEN with a pKa question**, like page 3 of your professor's exams? The
   draft keeps pause cards out of exams.
9. **Units 13 and 15.** Skip the NMR finale there (the draft's choice), or add the thin ones (a
   glycoside's OMe signal; saturated vs unsaturated fat by vinylic H)?
10. **Unit 1 lessons** now play as parts lessons, which this design does not reach. Wait for parts
    support (a later phase), or add the pause to parts lessons in the first build?
11. **How the finale looks.** The draft uses the existing product-from-NMR card (a 1H peak table and an
    IR line). Unit 6 lessons draw real-looking plots (`SpectraCard`). Should finales use the plots
    instead? It is more work, and it adds 13C as a readable panel.
12. **A student's own values can undo a card's premise** (for example, your professor's value makes a
    "too weak" base strong enough). Keep the card and show the student's numbers (the draft), or hide
    that card for that student?
13. **Which lessons get a pause.** Every lesson where the generator finds one (the draft), or a list
    you pick per unit?
