# How to build a unit of Orgo I

29 Dec 2026. For someone writing one unit of the draft. Six people can do this at once, because each unit has
its own files. What the draft is and who can see it: `orgo1-draft.md`. What each lesson teaches:
`../COURSE-OUTLINE-ORGO1.md`.

## Your files

For Unit D. Swap the letter for yours. Files are found by name, so there is no list to edit.

| You write | It makes | What it is |
|---|---|---|
| `scripts/o1/unit_d.py` | `src/game/orgo1/units/d.generated.ts` | New questions and their pictures |
| `src/game/orgo1/content/d.ts` | | Concept pages, takeaways, reused questions, playing order, the drawn reaction |
| `scripts/o1/mech_d.py`, if the unit has a mechanism the sandbox lacks | `src/game/orgo1/mechanisms/d.generated.ts` | Reactions to draw |
| `src/game/orgo1/guides/d.ts` | | The guidebook's words |
| `scripts/o1/guide_d.py` | `src/game/orgo1/guides/d.figures.ts` | The guidebook's drawings |

Everything else is shared, so do not edit it while others are building: `kit.py`, `tools.py`, `guide.py`, `mech.py`,
`scripts/u0_pools.py`, `lessons.ts`, `src/game/orgo1/tools/` and the test. If one of them is wrong or lacks something, say so in your report.

The unit exam and the checkpoints build themselves from your lessons until you write questions for them. Write those in
the same script, with the checkpoint's id or the exam's id where a lesson id would go: `q("o1-d-check-1", ...)`,
`q("o1-d-exam", ...)`. Four or more in a checkpoint, or 12 to 15 in an exam, and it plays only its own (Units A and D do).
Without them, the exam opens once half the lessons are written and there are ten questions.

## Steps for one lesson

1. Read its line in the outline: the skill, the question types and the common mistake.
2. In `unit_d.py`, write a function for the lesson. Teach one skill per question. Clear each skill alone before two meet.
3. In `content/d.ts`, add `concept` and `takeaway`. Delete `conceptOwed` if the line is there.
4. Run the script, then the test, then play the lesson at 390 and 1280, light and dark, and look at it.
5. Add the lesson to the guidebook.

```
PYTHONUTF8=1 python scripts/o1/unit_d.py         write the questions (-v prints how each answer was found)
python scripts/o1/check.py d                     are all of this unit's generated files current
O1=d npx vitest run src/game/test/orgo1Draft.test.ts --maxWorkers=2     the rules, for this unit only
```

Without `O1=d` the test also checks units other people are halfway through, so expect their errors.
Open `http://localhost:5173/#/app/lesson/o1-chair-draw`, or pick Orgo I (draft) in the course menu.

## Worked example: `o1-chair-draw`

It is live. Read `chair_lesson()` in `scripts/o1/unit_d.py` beside its entry in `content/d.ts`.

| Order | Question | Type | Skill |
|---|---|---|---|
| Concept page | Why a chair has high and low corners | | The reason, before question 1 |
| 1 | Tap an axial bond | Chair | Axial, alone |
| 2 | Tap all three axial bonds that point up | Chair | Which way axial points |
| 3 | Where does C2's axial bond point? | Multiple choice | Why the corners take turns |
| 4 | Tap the equatorial bond on C2 | Chair | Equatorial, alone |
| 5 | Methyl is axial on C1. Tap the axial bond on C4 | Chair | Counting round the ring |
| 6 | Tap the bond on C2 that points up | Chair | Up and down, with both kinds of bond |

One of its questions, in full:

```python
chair_tap(n, "o1q-chair-axial", "Tap an axial bond.", "cyclohexane",
          lambda p: p["axial"],      # which bonds are right, asked of RDKit's 3-D model
          straight,                  # what to say about each bond, right or wrong
          "Axial bonds run straight up or straight down. Each carbon has exactly one.", src(R_MODEL))
```

The script never says which bond is the answer. It says what makes one right, and RDKit finds it.

## Compounds

Name them in your script's `NAMES`: `"mch": ("methylcyclohexane", "methylcyclohexane")` is a key, the name OPSIN reads and
the name a student reads. The structure comes from OPSIN and is saved in `scripts/o1/names/d.json`. For an ion or a product,
use `u.add_species(key, smiles, name, how)` with a SMILES that RDKit made from a named compound. Look at every picture:
OPSIN reads "bromine" as a single Br atom, and the molecule is "dibromine".

## Question types

| Want | Call | Example |
|---|---|---|
| Words to choose from | `q(...)`, the right option first; the writer moves it | `o1q-chair-next` |
| Drawn answers | `q(..., tiles={option: species key})` | `scripts/o1/unit_g.py` |
| Two molecules side by side | `versus(...)` | `scripts/o1/unit_b.py` |
| Tap the atom | `tap(...)` | `scripts/o1/unit_g.py` |
| Rank | `order(...)` | `scripts/o1/unit_b.py` |
| Match | `u.match(...)` | `scripts/u0_pools.py` line 932 |
| Draw the structure | `u.draw(...)` | `u0-ctl-draw`, `scripts/u0_pools.py` line 937 |
| Chair: tap a bond | `chair_tap(...)`; `before=0, start=1` shows the ring before a flip | `o1-ring-flip` |
| Chair: leave it in the lower form | `chair_settle(...)` | `o1-chair-stability` |
| Newman: turn it, or pick a view | `newman_turn(...)`, `newman_pick(...)` | `o1-newman-energy` |
| Fischer: tap the bonds, or fill the cross | `fischer_toward(...)`, `fischer_place(...)` | `o1-fischer-intro` |
| Half arrows | `half_arrows(...)`, from the step's atom-mapped SMILES before and after | `o1-fishhook` |
| Concept page picture | `pic`, `chair_pic`, `newman_pic`, `fischer_pic`, `half_pic` | any of the above |

`derived` is the answer your script worked out. The writer stops when it differs from the one you wrote. Never pass a
plain string you typed: compute it, or read it from a table. Each writer has a length limit for prompts and reasons and names
the line that is too long.

A claim no tool can check goes in a `R_NAME = "RULE ..."` line at the top of your script and in the question's `src(...)`.
That is the list the chemist reads. Quote a page only if you opened it. Never use OpenStax text.

## A reaction to draw

`draw: "o1-hbr-propene"` in the lesson's content plays the reaction after the questions, once with the starting place ringed and once
with no help. Look for an id in `src/game/sandbox/mechanisms/` first (`o1-sn2` uses `sn2-bromomethane-hydroxide`).
Otherwise copy `scripts/o1/mech_h.py`. Its ids start with `o1-`, and each entry names the row of
`reaction-catalogue.json` that has its product. Give each step the mistake students make. When a C=C attacks, the student
starts the arrow near the carbon that makes the new bond.

## Reused questions

`reuse` plays an Orgo II question again. Play it yourself first. Some lean on an idea this course teaches later:
`u5-ad-meet` said "backside" before Unit G and `u2e-slip-well` needed dienes, so both were dropped. Unit H comes before Unit G,
so nothing in H may say backside, inversion or SN2.

## What the test refuses

- New questions without a Concept page, or a page without two or three aims, a picture and a source. `why` is 50 words at most.
- Four plain multiple choice in a row. Change `order` in the content file, or change the question type.
- A lesson over 7 minutes.
- A prompt over 90 characters, an em dash, or "lock in".
- A question with no picture, no source, or not exactly one right answer.
- A guidebook quote that is not word for word in its question, or a stage with fewer than three mistakes.
- A generated file that no longer matches its script.

It cannot see a giveaway in the wording, a weak wrong answer, or letters on top of a bond. Those need your eyes.
