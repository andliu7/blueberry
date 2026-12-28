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
| `orgo1/reuse.ts` | Which existing question ids each lesson plays |
| `orgo1/pools.generated.ts` | New questions, written by `scripts/o1_pools.py` |
| `orgo1/lessons.ts` | Joins the two: what a lesson or checkpoint plays |
| `beats/mcq/draftFigures.ts` | Where the draft hands its drawings to the live question screens; empty on the live site |
| `orgo1/Orgo1Path.tsx`, `Orgo1Sheet.tsx`, `Orgo1Run.tsx` | The path, the lesson sheet, the run |

The path draws with the Orgo II path's own pieces (`TrackSlab`, `RoadLine`, `SectionDivider`), which
only gained the word `export`. Tapping an atom can now name any element (`name` on `AtomTarget`).

## Reused

Questions are looked up by id in the live pools and played as they are. A question is left out when it
needs Orgo II: directing effects, enolate choice, dienes, or a prompt that names an Orgo II unit.
A checkpoint mixes questions from the lessons of its section, hardest first, up to eight. It writes
none of its own, so a student has seen them before.

## New

Units B, C and G only. `scripts/o1_pools.py` works out each answer with RDKit, with the app's pKa table
(`packages/curriculum/src/pka.ts`), with the app's element data, or with the substitution and
elimination table already in `scripts/u0_pools.py`. It refuses to write if its answer and the written
key disagree. Each question says where its answer came from.

## Missing

- Every "New" lesson outside B, C and G opens a sheet headed "Not written yet" with the skill and the
  common mistake from the outline.
- Unit exams. The outline asks for one per unit; the owner asked for lessons and checkpoints.
- Drawing arrows inside a lesson. Arrow lessons ask about the arrows and link to nothing yet.
- Chair builder, Newman viewer, Fischer viewer and half arrows, which the outline marks as missing.
- Guidebooks for Orgo I units.
