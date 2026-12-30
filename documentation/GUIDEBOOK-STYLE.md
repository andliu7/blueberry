# Guidebook style

What every unit guidebook must have, and the check that holds it. The page is
`src/game/guide/UnitGuide.tsx`, the words are `src/game/guide/uNGuide.ts`, and
the drawings are `uNGuide.figures.ts`. Read them all at `#/signoff/guides` on
the dev server.

Run after any change:

    npx vitest run src/game/test/guideCoverage.test.ts
    npx vitest run src/game/test/guideU7.test.ts        (the unit you touched)
    python scripts/section_decks.py                     (rebuilds the flashcards cut from the guide)
    npx vitest run src/game/test/sectionDecks.test.ts

"Coverage" below is `guideCoverage.test.ts`, which reads `guideProblems()` in
`guideAudit.ts`. "Suite" is `guideSuite.ts`, run by each `guideUN.test.ts`.

## The parts

| Part | Rule | Check |
|---|---|---|
| Intro | Two full sentences, 45 words at most. The first says what the unit is about, the second what you learn to do | Coverage |
| Reading time | "N min read" under the intro, worked out from the guide's own words at 200 a minute (`readingTime.ts`). Never typed, never added to a lesson's time | Coverage |
| Lessons | One section for every lesson a student can play, in the order the path draws them | Coverage |
| Key idea | The first idea of each lesson. One thing to remember, 30 words at most, with the words to remember marked | Coverage |
| Other ideas | At least one more behind "More on this" | Coverage |
| Drawing | One per lesson, showing the key idea and not a side point | Coverage that it exists. Whether it shows the key idea: read it |
| Watch out | At least three common mistakes per section, each with its fix in one line | Coverage |
| Review before an exam | One section at a time: each lesson's name and key idea. Built from the key ideas, never typed again | Coverage |
| Where to practise | The section's checkpoint, or a line saying it has none, and its flashcards | Coverage |
| Not written yet | The page lists the unit's lessons nobody can play yet. A unit with none to play has no sections and says it is being written | Coverage |

## Length

A section has to be readable between two lessons, so keep a lesson to one key
idea, one drawing and about two to five more ideas. The review sheet should fit
about one phone screen a section. A section of more than six lessons will scroll:
cut the key ideas, not the lessons.

## Tone

- Talk to the student as "you". Short sentences, everyday words
- Say what happens, then why. Name a term the first time it matters
- A mistake is something people do, not something wrong with the student
- No dashes for effect, no hype, no "read this before you start" filler
- Never say "lock in"

## Where the chemistry comes from

- Every idea, mistake and caption names a question in the same unit and quotes
  it word for word (`source` and `quote`). The guide may say it in plainer
  words. It may not say more. Suite checks the quote, not the plainer words,
  so read those against the quote
- A guide and its questions never disagree. If the question is wrong, fix the
  question first, in its own script, then the guide
- Every structure is a SMILES in `scripts/guide_uN.py`, drawn by RDKit. Never
  type a structure or edit a figures file. Suite reruns the script with
  `--check`, parses every SMILES and keeps charges clear of bonds
- A compound's name is read back into a structure by the script and must match.
  Where a drawing has wedges, check R, S, cis and trans with RDKit too
- A label under a drawing is chemistry as well. It must be true of that
  structure, not of its ion or its product
- Every guide stays a draft until the owner or the chemist signs it off

## Adding a lesson or a unit

1. Write the questions first. No question means no guide section
2. Add the drawing to `scripts/guide_uN.py` and run it
3. Add the section to `uNGuide.ts`, key idea first
4. Run the four commands at the top
5. Look at it at phone and laptop width, light and dark
