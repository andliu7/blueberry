# Draw it from the name

Status: built 21 Dec 2026 (overnight gauntlet, piece name-draw). Not yet reviewed by the owner.
Bar and checks: `grignard/reports/gauntlet-dec21/nameDraw/BAR.md`.

## What it is

A new question type. The screen says "Draw 2-methylbutan-1-ol". The student draws the molecule,
presses Check, and is graded at once. It is the reverse of the "Name this molecule" card the Naming
page already makes, and it is retrieval plus generation rather than recognition.

See it at `#/app/naming/draw`. One name opens with `#/app/naming/draw/<item id>`, for example
`#/app/naming/draw/nd-2-methylbutan-1-ol`.

## Scope: only names the lessons already test

The Naming page (`src/game/naming/namingContent.ts`) teaches the endings, the roots, where the number
goes, and prefixes in alphabetical order. This question asks exactly that and nothing more.

| Part | In | Out |
|---|---|---|
| Parent | chain of 3 to 6, cyclopentane, cyclohexane, benzene | bicyclics, heterocycles, chains past 6 |
| Main group (at most one) | -ol, -amine, -one, -al, -oic acid, -ene, -yne; phenol, aniline, benzoic acid | esters, amides, anhydrides, nitriles (need more than the keypad draws well), two main groups |
| Substituents (none, one or two) | methyl, ethyl (alone), bromo | chloro, nitro, hydroxy as a prefix, branched alkyl names (isopropyl, tert-butyl) |
| Stereo | none: names carry no R/S and no E/Z | any stereo descriptor |
| Retained names | toluene, phenol, aniline, benzoic acid | xylene, cresol, anisole and other trivia |

This follows the standing rule that nomenclature must pay off on a later test.

Three tiers, asked easiest first:

1. One thing to place: `butan-2-ol`, `pentanal`, `2-methylpentane`, `1-bromobutane`.
2. A main group and a substituent, or two substituents: `2-methylbutan-1-ol`, `2-bromo-3-methylbutane`.
3. Rings and benzene: `2-methylcyclohexan-1-ol`, `4-bromophenol`, `1-bromo-4-methylbenzene`.

## How the chemistry is derived

Nothing is typed by hand. `scripts/gen_name_draw.py` holds a small spec per molecule:

```
("chain", 4, "ol", 1, ((2, "methyl"),))     chain of 4, OH on carbon 1, methyl on carbon 2
```

From that one spec the script builds the molecule atom by atom with RDKit and builds the name by the
naming rules. So the name and the structure cannot drift apart. Then three checks, and an item that
fails any one is dropped and listed in `scripts/name_draw_report.md`:

1. **Numbering.** The script lists every spec in the family, every numbering direction included, and
   groups them by the molecule they build (RDKit standard InChI). For each molecule it keeps the spec
   the rules pick: the longest chain that holds the main group (measured on the RDKit molecule), most
   substituents, lowest number for the main group, lowest numbers for the substituents, then
   alphabetical order.
2. **OPSIN, name to structure.** OPSIN reads the name and must return the same molecule.
3. **PubChem, structure to name.** PubChem's IUPAC name for the molecule must be the same text. Answers
   are cached in `scripts/name_draw_pubchem.json`, so a rerun needs no network (`--offline`). Only an
   InChIKey is sent.

The same pass writes a table of every checked molecule in the family, asked or not
(`KNOWN_STRUCTURES`), which the feedback uses.

## Grading

By standard InChI, through `src/game/sandbox/gradeInchi.ts`, the same grader as the sandbox's "Draw
the product". The key says any stereo is accepted, so a wedge or a double-bond geometry the student
happens to draw does not matter. InChI is canonical, so these all grade the same:

- the chain drawn left to right or right to left, or bent any way
- atoms added in any order
- hydrogens drawn out or left implied

Ketcher's Indigo and RDKit call the same InChI library. The answer's InChI is computed once by the
script; only the student's drawing is converted in the browser. There is no RDKit on the device.

Two proofs, both run in the suite:

- `src/game/test/nameDrawCases.generated.json`: for every item, RDKit-written redrawings (other atom
  orders, all hydrogens drawn, every stereoisomer) that must all grade right.
- `src/game/test/nameDrawIndigo.test.ts`: the answer's molfile goes through Indigo itself (the
  `indigo-ketcher` WASM that Ketcher runs) and must give the InChI the item is graded against.

## Feedback on a miss

A miss says one thing, in the order a name is built. `src/game/naming/draw/grade.ts`:

1. If the wrong drawing is itself in `KNOWN_STRUCTURES`, it is named ("That is 3-methylbutan-1-ol") and
   its spec is compared with the asked spec (`diff.ts`). The first difference is reported:

   | Differs | Example line |
   |---|---|
   | chain, ring or benzene | You drew a ring. But- is an open chain of 4 carbons. |
   | length | Your main chain has 5 carbons. But- means 4. |
   | main group | You drew a ketone. The ending -ol means an alcohol. A group on benzene is called by its own class: a phenol, an aniline, a benzoic acid. |
   | where the group sits | Your OH is on carbon 2. The name puts it on carbon 1. Number the chain from the end nearer the OH. |
   | which substituents | The name has a methyl group. Your drawing has none. |
   | where a substituent sits | Your methyl group is on carbon 3. The name puts it on carbon 2. Number the chain from the end nearer the OH. |

   Comparing two specs is comparing two records the generator already checked. No chemistry is worked
   out on the device.
2. A carbonyl drawn the other way round (double key first, then O) is an enol: an OH beside a C=C. If
   the asked name ends in -one, -al or -oic acid, the drawing has the same formula, and every oxygen in
   it holds an H (read from the InChI's H layer, `oxygensWithH`), the line is "Your oxygen is an OH, and
   the name wants a C=O. The double bond goes between carbon 2 and the oxygen." (round 3 critic).
3. Any other drawing gets the counted hint the lesson's "Draw it" already uses (`hintFor` in
   `src/game/beats/draw/grade.ts`): separate pieces, a charge, an atom count, or a ring or double bond.

The flow is the lesson's: first miss gives the line and Try again (the drawing stays on the board),
or Show me. A second miss shows the answer with its carbons numbered and reads the name part by part.
An empty board, an unreadable board, or the same drawing checked twice is never a try.

## The draw surface

`src/game/naming/draw/surface.ts` is the whole interface:

```ts
interface DrawSurfaceReader { inchi(): Promise<string | null>; clear(): void; picture?(): Promise<string | null> }
interface DrawSurfaceProps  { onReady(reader: DrawSurfaceReader): void; onEdit(): void; locked?: boolean; coveredBelow?: number }
```

`coveredBelow` is how many px at the bottom of the board a verdict tray hides; the surface keeps the
drawing in the part above it.

Every read the question makes goes through `readWithin` (5 seconds), so whatever a surface does,
Check comes back with "Could not read that drawing".

Today it exports `KetcherSurface.tsx`: Ketcher's editor with a keypad made for names. It is not the
lesson's `beats/draw/DrawEditor.tsx`, because a name question needs different keys (fix round 1, 22 Dec):

| Key | What it does |
|---|---|
| single, double, triple bond | tap empty board for a bond, tap an atom to grow one, drag to choose its direction; a tapped bond is SET to the lit key's order (Ketcher alone would step it single, double, triple) |
| five ring, six ring, benzene | place the ring; the molfiles are written by RDKit (`ringTemplates.generated.ts`) |
| O, N, Br | ADD the atom on a new bond to the atom you tap (Ketcher alone would change the tapped atom) |
| Erase, Undo, Clear | as named |

No charge, wedge or dash keys: no name has a charge or a wedge. The keys set Ketcher's tool through
its editor API, not by pressing its hidden buttons. On a touch screen the board is drawn at 1.2x so
bonded atoms are about 48px apart. The keypad is its own file (`Keypad.tsx`, no Ketcher in it): two
rows of six keys, each at least 44px square on a 360px phone.

What the surface adds for a phone (fix round 2, 22 Dec):

- **The drawing stays on the board.** After every edit, if an atom is within 24px of the board's edge
  (or past it), the drawing is moved back to the middle, and first made smaller if it no longer fits
  with a 40px margin (never below 0.5x). The arithmetic is `fit.ts`, tested on its own. The move is
  kept out of Undo. Clear and a new name put the board back at full size.
- **A finger drag draws.** Ketcher listens for the mouse only. One finger's touches are handed to it
  as mouse events (down, moves once the finger has travelled 10px, up, and a click for a tap), and the
  browser's own mouse events for the same tap are cancelled. The lift is listened for on the element
  the finger landed on, because Ketcher throws that element away when it redraws.
- **No hidden keyboard keys.** A key press over the board is stopped before Ketcher's hotkeys see it
  ("o" would swap the atom under the pointer, "+" would add a charge). Undo and redo get through.

Fix round 3 (24 Dec):

- **A finger drag joins two atoms.** A drag's moves and lift go to the element under the finger
  (`document.elementFromPoint`), not the element it started on. Ketcher picks the atom a drag ends on
  from where the event arrives, so before this a ring closed by hand looked closed and was read as an
  open chain. Checked in Chrome with real touch events: five finger drags give `C1CCCC1`.
- **A turned phone keeps its drawing.** Ketcher learns its new size from its own resize observer, which
  runs after the surface's. The refit now waits two frames and runs again at 250 ms.
- **The drawing stays clear of the verdict.** With a tray up, only the board above the tray counts, and
  the drawing is centered there.
- **A read that never answers is asked again.** Each InChI ask gets 1.5 s, up to three asks, and an
  answer that does not start with `InChI=` is thrown away. Seen in dev only (about 3 checks in 100 in
  the round 3 critic's runs, 0 of 100 in production; 0 of 70 in the builder's rerun after this change).
  Cause not pinned: most likely the dev-only double set-up of Ketcher, where once two answers from the
  chemistry worker crossed.
- Hover marks are cleared on every atom and bond, not only the tool in hand's. Ketcher's hidden
  copy-and-paste box is taken out of the Tab order. After Continue, focus goes to the new name.

One board lives as long as the page: it is wiped between names and stays mounted under the end screen.
Leaving and coming back mounts a new one, which works: the old "Check never comes back" hang was a
torn-down editor (React StrictMode builds Ketcher twice in dev) reporting in last, so reads went to a
stopped worker. The surface now always reads from the editor that is on the page.

To use the new sketch surface (`src/game/sandbox/sketch/`), add a `SketchSurface.tsx` with the same
props and change the one `import()` in `surface.ts`. The question and the page never name Ketcher.

The family is limited to what the keypad draws: C, O, N, Br, single, double and triple bonds, and the
three rings. That is why chloro and nitro are out for now.

## The screen

One instruction, the prompt, and one `h1`. The page is one screen tall: bar, prompt, board, and the
Check dock on the bottom edge. The verdict tray lies over the bottom of the screen, edge to edge, so
nothing moves or resizes when it arrives. A settled answer locks the board. The tray shows the whole
reading of the name, one line per part.

A first miss leaves the board live. The first edit after it takes the tray away, the same as pressing
Try again (`turn.ts`), so a verdict never sits over a drawing it is no longer about.

On a phone the board takes all the height between the prompt and the dock; from 48rem wide it stops
at 34rem. On a screen under 35rem tall (a phone on its side) the question is written in the bar, the
`h1` stays for screen readers only, the keypad is one row that scrolls sideways if it must, and the
board gives up its minimum height. The page is still one screen tall.

While the board downloads, the real keypad is already on screen, greyed, with "Loading the drawing
board" where the board will be, so nothing jumps when it arrives. The Naming page starts the download
when the browser is idle (`prefetchNameDrawBoard` in `surface.ts`), unless the student has Save Data
on or is on a 2g connection. Opened from Naming (its "Draw from the name" button), the question is drawable in about 2 seconds; opened
cold by its own link it is still several seconds, and stays so until the sketch surface replaces Ketcher.

The answer picture is laid out the way the board draws: an open chain is pinned as a zigzag running
right from carbon 1, bonds 30 degrees off level, and RDKit places what hangs off it. Rings and alkynes
are RDKit's own layout, straightened to the 30 degree grid.

Back goes to the page the student came from if that page is ours. If the site was opened on this page
(a shared link), Back goes to Naming instead of out of the site.

## Files

| File | Job |
|---|---|
| `scripts/gen_name_draw.py` | spec to molecule and name, the three checks, writes everything below |
| `scripts/name_draw_pubchem.json` | saved PubChem answers |
| `scripts/name_draw_report.md` | what was dropped and why |
| `src/game/naming/draw/nameDraw.generated.ts` | `NAME_DRAW_ITEMS`, `KNOWN_STRUCTURES` |
| `src/game/naming/draw/types.ts` | data shapes |
| `src/game/naming/draw/grade.ts` | verdict and the miss line |
| `src/game/naming/draw/diff.ts` | spec against spec, and the name read part by part |
| `src/game/naming/draw/session.ts` | which six names a set asks |
| `src/game/naming/draw/surface.ts`, `KetcherSurface.tsx` | the draw surface, and the early download |
| `src/game/naming/draw/Keypad.tsx` | the keys, and the greyed stand-in shown while the board loads |
| `src/game/naming/draw/fit.ts` | when to recenter or shrink a drawing |
| `src/game/naming/draw/turn.ts` | one turn's state, and what an edit does to it |
| `src/game/naming/draw/ringTemplates.generated.ts` | the three ring keys' molfiles |
| `src/game/naming/draw/NameDrawQuestion.tsx`, `NameDrawPage.tsx`, `nameDraw.css` | the screen |
| `src/game/test/nameDraw.test.ts`, `nameDrawIndigo.test.ts` | the suite |

Shared files touched, additive only: `src/game/app/routes.ts` (route kind `nameDraw`, `hrefForNameDraw`),
`src/game/App.tsx` (lazy page), `src/lib/useDocumentTitle.ts` (two title rows),
`src/game/naming/NamingPage.tsx` (one effect that starts the board's download, and a "Practice"
section at the end with the "Draw from the name" button).

## Budgets

- Ketcher stays behind `React.lazy` twice: the page is lazy, and the board inside it is lazy again.
- The generated table loads only with the page.
- No new dependency. No server call, no stored data, so no table, RLS or grant is involved.
  Results are not yet written to the journal (see Not built).

## Not built

- No link from a lesson yet. The Naming page links to it from a "Practice" section at its end (fix
  round 3); where else it sits is the owner's call (QUESTIONS.md).
- Results are not recorded (no XP, no mistakes replay, no mastery). The question reports right or wrong
  through `onResult`, so a lesson pool can take it later.
- Chloro, nitro, esters and amides wait for a keypad that can draw them.
