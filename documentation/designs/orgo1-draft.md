# Orgo I draft on localhost

28 Dec 2026. The owner asked to see Orgo I as a draft on his own machine. This page says how it is
kept apart from Orgo II, what is reused, what is new, and what is missing. The course plan itself is
`documentation/COURSE-OUTLINE-ORGO1.md`.

## Who can see it

Only the dev server (`npm run dev`) opened on this machine. There is no staff switch on the live site,
because a switch can be flipped by mistake and a missing file cannot.

Three locks, each enough alone:

1. `src/game/orgo1/gate.ts` is the only file outside tests that loads the folder. Every
   `import()` in it sits on the same line as `import.meta.env.DEV`, so a production build drops the
   import and never emits the files.
2. At run time the gate also asks `previewAllowed` (dev server and a localhost address).
3. `scripts/check-paywall-preview-absent.mjs`, which already runs at the end of every build, now also
   fails the build if it finds the draft's label, ids or file names.

`src/game/test/orgo1Draft.test.ts` holds all three.

## The course switch

The course chip gains one row, "Orgo I (draft)", with the note "Draft, not checked by a chemist". It is
not `orgo_1`, which stays closed with its own row. Choosing it saves one word in this browser
(`blueberry.o1draft.open`) and shows the draft path in the Path tab. It never calls
`progress.setCourse`, so the student's course, journal and sync never hear about it. Choosing
Orgo II, or "Back to Orgo II" on the draft path, clears that word. A phone has no course chip, so the
Courses page has the same row. Cards, Feed, Focus and Me keep showing Orgo II.

## Ids and progress

- Lesson ids are the outline's own, `o1-...`. Checkpoints are `o1-<unit letter>-check-<n>`.
- New question ids start `o1q-`. No Orgo II id changes and no Orgo II list gains an entry.
- `#/app/lesson/o1-...` is caught in `App.tsx` before the Orgo II lesson code and plays in
  `Orgo1Run.tsx`. It writes one key, `blueberry.o1draft.done` (`done.ts`). It pays no coins, keeps no
  streak, saves no mistakes and adds nothing to the journal.

## Files

| File | Job |
|---|---|
| `orgo1/gate.ts` | The switch and the only door |
| `orgo1/map.generated.ts` | 12 units, their sections, 126 lessons, 30 checkpoints, read from the outline by `scripts/o1_map.py` |
| `orgo1/units/<letter>.generated.ts` | New questions, written by `scripts/o1/unit_<letter>.py` |
| `orgo1/content/<letter>.ts` | Concept pages, takeaways, reused question ids, order, the drawn reaction |
| `orgo1/mechanisms/<letter>.generated.ts` | Reactions to draw that the sandbox does not have, by `scripts/o1/mech_<letter>.py` |
| `orgo1/guides/<letter>.ts` and `.figures.ts` | A unit's guidebook, its drawings by `scripts/o1/guide_<letter>.py` |
| `orgo1/tools/` | The chair, Newman view, Fischer view and half arrows |
| `orgo1/lessons.ts` | Finds all of the above by file name: what a lesson, checkpoint or unit exam plays |
| `beats/mcq/draftFigures.ts` | Where the draft hands its drawings to the live question screens; empty on the live site |
| `orgo1/Orgo1Path.tsx`, `Orgo1Sheet.tsx`, `Orgo1Concept.tsx`, `Orgo1Run.tsx`, `Orgo1Drawing.tsx` | The path, the lesson sheet, the page before question 1, the run, the reaction drawn after it |

The path draws with the Orgo II path's own pieces (`TrackSlab`, `RoadLine`, `SectionDivider`), which
only gained the word `export`. Tapping an atom can now name any element (`name` on `AtomTarget`).

## Reused

Questions are looked up by id in the live pools and played as they are. A question is left out when it
needs Orgo II: directing effects, enolate choice, dienes, or a prompt that names an Orgo II unit.
A checkpoint mixes questions from the lessons of its section, hardest first, up to eight. It writes
none of its own, so a student has seen them before.

## New

Units B, C and G have a question for every required lesson. Units D, E, H and J have their first new lessons, which show each new
question type working. Every answer is worked out in the unit's script with RDKit, the app's pKa table
(`packages/curriculum/src/pka.ts`), the app's element data, or the substitution and elimination table in `scripts/u0_pools.py`.
The script refuses to write if its answer and the written key disagree. Each question says where its answer came from.

Since 29 Dec 2026 a lesson can have a Concept page, a takeaway and a reaction to draw, each unit has an exam, and the four missing tools
are built. How to write a unit: `orgo1-build.md`.

## Missing

- A lesson with no questions opens a sheet headed "Not written yet" with the skill and the common mistake from the outline.
- 27 lessons in B, C and G have questions but no Concept page. Their content files say `conceptOwed`.
- A guidebook for every unit but D, and D's covers only its four new lessons.
- A chemist's check of any of it.
