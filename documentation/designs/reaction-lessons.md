# Reaction lessons: one lesson per reaction, a search that jumps to it, and a "just play it" mode

| | |
|---|---|
| State | Design draft. Nothing here is built. No source was edited while writing it (a gauntlet is editing sandbox code at the same time) |
| Written | 24 Dec 2026 |
| Reads with | `sandbox-reaction-trainer.md` (the player and the trainer), `reaction-web.md` and `reaction-catalogue.json` (the 162-row catalogue), `CLAUDE-blueberry-game.md` (budgets, chemistry rules) |
| Screenshots | `C:/Users/zeusa/Downloads/Projects/grignard/reports/refs-dec24b/` (9 files, cited below with their Mobbin links) |
| Next step | Andrew answers section 11, then `/egm:egm-review` on this file before any code |

---

## 0. The request

Andrew, 24 Dec 2026, in his words: "I want students to be able to click on a lesson for a specific
reaction they need to know and just purely play the reaction and see the intermediates as another
button like alchemie. there should be lessons specifically for specific reactions that students can
jump around to. and they can also search for it and it can take them directly to that lesson in the
pathway."

Four asks, then:

1. **One lesson per reaction.** SN2, aldol, Michael addition and so on, each its own lesson.
2. **Jump between them.** Students move from one reaction lesson to another without walking the
   whole Path.
3. **Search.** Type a reaction (or a reagent, or a nickname like "Grignard") and land on that
   lesson, in place on the Path.
4. **Just play it.** Inside the lesson, watch the mechanism play, with a separate button that shows
   the intermediates.

## 1. The finding that shapes this design: most of it already exists

I read the code before designing. The short version is that this is mostly a wiring job, not a new
feature. Every row below was read in the file named; nothing was run.

| Piece | Where it is | What it does today |
|---|---|---|
| A Path node per named reaction | `src/game/demo/pathwayMap.ts` | 278 nodes. 27 play a `reaction` and 37 a `sequence`. Named reactions already have their own node, for example `u9-aldol`, `u9-michael`, `u9-claisen`, `u9-robinson`, `u7-grignard`, `u5-williamson`, `u8-transester` |
| The player | `src/game/cards/wheel/MechanismPlayer.tsx`, `MechanismTimeline` | Video-style: play, pause, scrub, step chips, 7 speeds remembered on the device, number-key speeds, count-first beat, partial charges |
| RDKit-generated mechanisms | `src/game/sandbox/mechanisms/u0,u7,u8,u9.generated.ts` from `scripts/gen_mechanisms.py` | 23 entries: SN2 x3, SN1 x2, E1 x2, E2 x2, hydrate, hemiacetal, acetal, cyclic acetal, ester hydrolysis, saponification, transesterification, keto-enol, Claisen, crossed Claisen, Dieckmann, Michael, Robinson, acetoacetic ester |
| The arrow-pushing screen | `src/game/sandbox/MechanismMode.tsx` at `#/app/sandbox/mechanism/<id>` | Draw the arrows step by step, then watch it play |
| A per-reaction walk | `src/game/reactionLessons/` (12 walks: `sn2`, `e2`, `williamson`, `grignard-methyl`, `cyanohydrin` and 7 more) | Six fixed moves (attract, attack, shape, distance, resonance, release, result), shown before a reaction's trainer inside `BeatRunner` |
| A node-to-mechanism link field | `pathwayNodes` on every generated mechanism (`mechanismTypes.ts:87`) | Filled for **1 of 23** (`sn2-bromomethane-methoxide` -> `u5-williamson`). A test already checks every listed node exists (`sandboxMechanisms.test.ts:385`) |
| Reaction search | `src/game/tabs/search/SearchTab.tsx` at `#/app/search/<query>`, a header tool | Searches by name, reagent and class with the curriculum package's `searchReactions`. A result links to **the Courses topic page**, not to the Path |
| A Path deep link to a unit | `PathwayTab.tsx:1840`, `hashParam("unit")` | `#/app/pathway?unit=u9` opens any unit, read-only if it is locked |
| The catalogue | `documentation/designs/reaction-catalogue.json` (generated 22 Dec) | 162 reactions with reagents, unit, intermediates in words, step patterns, and an `app.opens` list of every place in the app that shows each one |

So the design below **does not add new lessons to the Path**. It names the reaction lessons that
are already there, links the generated mechanisms to them, adds a play mode inside them, and
points search at them.

Two gaps I found that are worth saying out loud:

- **The catalogue is a little stale.** It was generated on 22 Dec and says Michael addition (row
  9.16) is not in the sandbox, but `u9.generated.ts` now holds `michael-diethyl-malonate-mvk`. The
  catalogue must be regenerated before the search index is built from it.
- **The sandbox trainer design's lesson-path button (`sandbox-reaction-trainer.md` 4.3) is not
  wired.** I searched `src/game/pathway-sheet/` and `PathwayTab.tsx` for `mechanismId`,
  `offersTrainer` and "Push the arrows" and found none. This design builds on that button rather
  than inventing another.

## 2. How reaction lessons sit on the Path

### 2.1 Options

| Option | What it means | For | Against |
|---|---|---|---|
| **A. A node per reaction inside its unit (recommended)** | The existing node (`u9-aldol`) **is** the aldol lesson. It gains a "Watch" button and a Reactions shelf lists it | Nothing new to author; progress, stars, review and classroom assignments already key on node ids; search lands where the student would have met it anyway | Unit 0 reactions (SN1, SN2, E1, E2) have no node of their own (`sandbox-reaction-trainer.md` 4.3 says so) |
| B. A separate "Reactions" shelf, outside the Path | A new list of reaction lessons with their own progress | Easy to browse | Two homes for one reaction, two progress records, and Andrew asked for "that lesson in the pathway" |
| C. Both: nodes stay, plus a shelf that is only an index | As A, and the shelf is a list of links into the Path | Gives "jump around" without a second home | One more screen to build |

**Recommendation: C, which is A with an index.** The node is the lesson; the shelf only points at
nodes. Nothing gets a second progress record.

### 2.2 What counts as a "reaction lesson"

A Path node is a reaction lesson when it is linked to at least one reaction. The link is data, not
a guess:

- a generated mechanism whose `pathwayNodes` lists the node, or
- a catalogue row whose `app.opens` names the node's `playable` id (the trainer `reaction` or
  `sequence` the node already plays).

A test fails if a node is called a reaction lesson with no link. Checkpoints (`role: "quiz"`) and
concept nodes (`u9-pka`, `u9-kvt-enolate`) are never reaction lessons.

### 2.3 Unit 0 (SN1, SN2, E1, E2)

These four have generated mechanisms but no Path node, because the Orgo I review lives in Unit 0's
story (`content/u0/story.ts`), not in `PATHWAY_UNITS`. Choices:

1. **Show them on the Reactions shelf only (recommended).** Their "lesson" is the sandbox screen
   `#/app/sandbox/mechanism/<id>`. Search lands there. They stay free (Andrew, 16 Dec: the first
   slice is free).
2. Add four Unit 0 nodes to the Path. More authoring, and it changes the Path's shape, which is
   Andrew's call.

### 2.4 Filling `pathwayNodes`

The generator already has the field (`gen_mechanisms.py:112`). The obvious matches, which I have
**not** confirmed with Andrew or Kai, and which an author must check against the lesson's own
substrate (the rule in `sandbox-reaction-trainer.md` 4.3):

| Mechanism id | Likely node | Note |
|---|---|---|
| `hydrate-formaldehyde-water` | `u7-hydration` | |
| `hemiacetal-acetaldehyde-methanol`, `acetal-acetone-methanol` | `u7-acetal` | one node, two mechanisms: the node lists both, play mode offers a picker |
| `cyclic-acetal-cyclohexanone-ethylene-glycol` | `u7-protect` | |
| `ester-hydrolysis-ethyl-acetate-acid`, `saponification-ethyl-acetate` | `u8-hydrolysis` | acid and base forms of one node |
| `transesterification-ethyl-acetate-methoxide` | `u8-transester` | |
| `enol-acetone-acid` | `u9-tautomer` | |
| `claisen-ethyl-acetate` | `u9-claisen` | |
| `crossed-claisen-ethyl-benzoate` | `u9-crossed-claisen` | |
| `dieckmann-diethyl-adipate` | `u9-dieckmann` | |
| `michael-diethyl-malonate-mvk` | `u9-michael` | |
| `robinson-cyclohexanone-mvk` | `u9-robinson` | |
| `acetoacetic-ester-1-bromobutane` | `u9-acetoacetic` | |

The old rule "a node lists at most one mechanism" (4.3) changes: a node may list several, shown as
a picker in play mode (acid or base, cyclic or open). The trainer button still opens the first.

## 3. Inside a reaction lesson: Watch, Practice, Learn

### 3.1 Three ways in, one sheet

The node sheet (`pathway-sheet/NodeSheet.tsx`) already has Start and an optional Challenge card.
A reaction lesson's sheet gains two quiet buttons above Start, in the resting-card style the
Challenge card uses:

```
 ┌──────────────────────────────────────┐
 │  Aldol addition            Unit 9    │
 │  [small skeletal drawing of the      │
 │   starting materials]                │
 │                                      │
 │  ▶ Watch it          3 steps         │   play mode (section 3.2), always open
 │  ↗ Push the arrows                   │   the sandbox trainer (4.3 of the trainer doc)
 │  ┌────────────────────────────────┐  │
 │  │          Start lesson          │  │   the existing lesson, unchanged
 │  └────────────────────────────────┘  │
 │  Challenge                           │   unchanged
 └──────────────────────────────────────┘
```

| Mode | What the student does | Counts toward clearing the node | Writes |
|---|---|---|---|
| **Watch it** (play) | Watches the mechanism; can pause, scrub, change speed, open the intermediates | No | a `watched` mark in `mechanismProgress.ts` (already exists) |
| **Push the arrows** (practice) | Draws every arrow; misses are explained | No (optional, like Challenge) | `done` in `mechanismProgress.ts`, `reaction_pushed` once Classrooms adds it (`classrooms.md` 10.3) |
| **Start lesson** | The lesson as today, with the reaction walk before the trainer where one exists | Yes | the journal, as today |

Why Watch is never graded: Andrew asked for "just purely play the reaction". A student the night
before an exam wants to see it, not be tested on it. This is **recognition before recall**: seeing
the whole mechanism first gives them something to recognise when they later have to produce it.

### 3.2 Play mode

Play mode is the existing `MechanismTimeline` in its video look (`video` prop), opened as a sheet
over the Path, the same component the sandbox's Watch button already uses. Nothing in the player
is rebuilt. What play mode adds:

- **It opens paused on the starting materials**, with the reactive atoms lit (the `pre` highlight
  phase already in the player). Andrew, 16 Dec: never auto-play. One press on Play starts it.
- **The step chips are chapters.** Each chip names the step kind (`kindWords`: "Proton transfer",
  "Attack"). The MasterClass and Lightyear references below show the same idea: named chapters on
  the track, and a list you can jump from.
- **A reaction name chip** at the top (already in the sandbox screen).
- **Next reaction / previous reaction** arrows in the sheet's header: the neighbouring reaction
  lessons on the shelf's order (section 4). This is the "jump around" ask, inside the lesson.
- **All of the mechanism animation rules hold** (memory `mechanism-animation-rules`): every lone
  pair on an atom shown, side by side; new pairs animate in; charges always coloured; the target
  carbons yellow. Play mode reuses the player that already follows them, so it cannot drift from
  them.

Which mechanism plays, in order of preference:

1. a generated sandbox mechanism linked to the node (RDKit-derived, the best data);
2. else the reaction wheel's mechanism for the same reaction (`cards/wheel/aldehydesKetones.generated.ts`,
   also generated);
3. else the trainer's own `sequence` or `reaction` for the node, played step by step;
4. else no Watch button. **The button is absent, not greyed with a promise.**

Today, by my count, choice 1 covers 13 Path nodes (section 2.4 plus Williamson). Choices 2 and 3
cover more, but I have **not** checked whether every trainer sequence plays cleanly in
`MechanismTimeline`; sequences were written for the trainer, not the player. That check is the
first build task (section 9, step 1).

### 3.3 The intermediates button

Andrew's reference is Alchemie's Mechanisms app. **I could not confirm that Alchemie has an
intermediates button.** Its App Store page (read 24 Dec) describes moving electrons, hints, videos
and step-by-step feedback, and says nothing about showing intermediates; I found no screenshot of
one. So this is designed from his description, not copied from Alchemie.

**What it is.** A second button beside Play, labelled **Intermediates**. It opens a filmstrip of
still drawings, one per stable point in the mechanism:

```
 Start  →  Intermediate 1  →  Intermediate 2  →  Product
 [draw]     [draw]             [draw]             [draw]
            enolate            alkoxide
            after step 1       after step 2
```

- **The drawings come from the mechanism's own steps**, never redrawn: the end scene of each step
  (`buildMechanismScenes`, the same call `endScene` in `MechanismMode.tsx` already makes for the
  product). So every intermediate is RDKit's, with its charges coloured and all its lone pairs.
- **The names come from data.** The catalogue's `mechanism.intermediates` field ("enolate,
  alkoxide" for aldol, row 9.5) is hand-written from an authoring plan and checked against a
  source for some rows (`steps_read_in_a_source`). Where a name is missing, the card says
  "After step 2" and nothing else. No name is typed in the component.
- **Tapping a card jumps the player** to that point (`goToStep`), and closes the strip. So the
  strip is also a chapter list, for a student who wants to rewatch just the second step.
- **A proton transfer that only moves a charge** still makes a card, because students are tested on
  "draw the intermediate after protonation". Whether to collapse those into the next card is open
  question Q4.
- On a phone the strip scrolls sideways with a snap per card; on desktop it sits under the player.
- Reduced motion: the strip appears without sliding.

Why a separate button and not always on screen: **progressive disclosure**. The first look is the
whole mechanism moving; the intermediates are the second, closer look. Showing both at once on a
390 px phone splits attention between two drawings of the same molecules.

### 3.4 Gating

- **Watch is open on any reaction lesson, including a locked one.** Locked nodes already open
  read-only from a deep link (`PathwayTab.tsx`, "THE RAIL BROWSES"). A student searching "aldol"
  the night before an exam should be able to watch it whatever their Path says. Start stays locked
  as today. This is Q2: Andrew may prefer that Watch follows the lock.
- **Paid gate.** Andrew decided 16 Dec that SN1, SN2, E1 and E2 are free and "the rest decided
  later". If Watch on later units becomes Pro, the check lives on the server (the non-negotiable),
  the button draws in the resting style with a one-line reason, and search still finds the lesson.

## 4. The Reactions shelf (jump around)

A list of every reaction lesson, grouped by unit, in course order. It is an index: each row links
into the Path. It is not a new tab (the bar is full at five, `CLAUDE-blueberry-game.md`).

**Where it lives.** As a section of the existing Reaction search tool: with an empty search box,
the tool shows the shelf under the suggestion chips. So "find a reaction" and "browse reactions"
are one place, reachable from the header on every screen.

**Each row** shows: a small skeletal drawing of the starting materials (the same `RowDrawing` the
sandbox list uses), the reaction's name, its reagent line ("NaOH, cold"), the step count, a mark
(new / watched / pushed, from `mechanismProgress.ts`), and the lesson's Path state (done, open,
locked) as a small dot. Tap: the Path opens on that unit with the node's sheet open (section 6).

**Order.** Unit order, then Path order inside the unit. A filter row of unit chips ("Unit 7",
"Unit 9") narrows it. No sorting options; one order is easier to learn.

## 5. Search

### 5.1 What exists and what changes

`SearchTab.tsx` already searches the curriculum package's reaction table by name (substring over
names and aliases), reagent (exact token) and class (word start). Its matching rules are tested and
documented in `packages/curriculum/src/reactions/search.ts`, including the near-miss pairs that
must never merge. **Those rules stay.** What changes is what a result opens, plus a lessons-first
results list.

### 5.2 The index

A generated file, `src/game/tabs/search/lessonIndex.generated.ts`, written by a script (proposed:
`scripts/gen_lesson_index.py`) from three sources, so no row is typed by hand:

| Source | Gives |
|---|---|
| `reaction-catalogue.json` (regenerated first) | names, reagents, unit, intermediates, which app surfaces open it |
| the generated sandbox mechanisms | `name`, `longName`, `reagentLabel`, `conditions`, `pathwayNodes` |
| `pathwayMap.ts` | node id, title, unit, `playable` link |

One row per reaction lesson:

```ts
export interface LessonIndexRow {
  readonly nodeId: string | null;        // null for a Unit 0 shelf-only reaction
  readonly unitId: string;
  readonly title: string;                // the node's title, "Aldol addition"
  readonly names: readonly string[];     // every name and alias, folded for matching
  readonly reagents: readonly string[];  // tokens, as the curriculum search splits them
  readonly mechanismIds: readonly string[];
  readonly catalogueIds: readonly string[]; // "9.5"
  readonly href: string;                 // the deep link, section 6
}
```

### 5.3 Synonyms

Students type nicknames. The synonym list is a small hand-kept file
(`src/game/tabs/search/lessonSynonyms.ts`), because nicknames are not chemistry and cannot be
derived. Each entry maps a word to catalogue ids, and a test fails if any id does not exist.
Starting list (my suggestion, for Andrew or Kai to correct):

| Student types | Goes to |
|---|---|
| grignard, RMgBr, organomagnesium | 7.1 and the other Grignard rows |
| SN2, sn 2, backside attack | 0.1 and the other SN2 rows |
| aldol | 9.5, 9.6, 9.7, 9.8 |
| michael, conjugate addition, 1,4-addition | 9.16 |
| robinson | 9.19 |
| claisen | 9.9, 9.10, 9.11 (and the Claisen rearrangement rows, shown with their unit so the two do not blur) |
| saponification, ester hydrolysis base | 8.13 |
| acetal, ketal | 7.11, 7.12 |
| williamson | the Williamson row |
| diels alder, DA, [4+2] | 1.4 |

Reagent search already covers "NaBH4", "LDA", "PCC" through the curriculum table and the glossary's
reagent list (`reagentSearch.ts`, formulas from RDKit). The lesson index adds nothing to how
reagents match; it only adds where a reagent result can take you.

### 5.4 The results screen

The talabat reference shows completion text as you type, with the typed part plain and the
completion bold; LinkedIn shows result rows with a thumbnail and filter chips. Taking from both:

```
 [ aldo|                         ✕ ]
  Lessons
   [draw]  Aldol addition          Unit 9 · 3 steps   ▶ Watch
   [draw]  Aldol condensation      Unit 9 · 4 steps   ▶ Watch
   [draw]  Crossed aldol           Unit 9
   [draw]  Intramolecular aldol    Unit 9
  Reactions that match "aldo" by name        (the existing results, unchanged)
   ...
```

- **Lessons first.** Each lesson row opens the lesson on the Path. Its **Watch** key opens play
  mode straight away, so a night-before student is one tap from the animation.
- **Matched-by tag.** The existing axis tags (Name, Reagent, Class) stay, coloured as today, so a
  student who typed "LDA" sees *why* "Directed aldol" came up.
- **Nothing found** keeps Bloom's existing empty state, and adds the closest lesson names by edit
  distance ("Did you mean Michael addition?"). The edit-distance suggestion only suggests; it never
  silently replaces the query, which would break the "near miss pairs never merge" rule.
- **Recent searches** (DoorDash reference): the last five, on this device only, with a clear key.

## 6. Deep links (`routes.ts`)

Two additions. Both follow the file's existing rule that **every route resolves**.

| Link | Opens | Built from |
|---|---|---|
| `#/app/pathway?unit=u9&node=u9-aldol` | the Path on Unit 9, scrolled to the node, its sheet open | `hrefForPathNode(nodeId)`, new. `unit` already exists; `node` is a new `hashParam` read beside it |
| `#/app/pathway?unit=u9&node=u9-aldol&watch=1` | the same, with play mode open over the sheet | `hrefForPathNode(nodeId, { watch: true })` |
| `#/app/sandbox/mechanism/<id>` | unchanged; the Unit 0 shelf rows use it | `hrefForSandbox("mechanism", id)` |

Proposed signature, beside `hrefForLesson` in `routes.ts`:

```ts
/** The Path, opened on a node's unit with that node's sheet open; `watch` also opens play mode. */
export function hrefForPathNode(node: string, opts?: { readonly watch?: boolean }): string;
```

Rules:

- An unknown `node` opens the unit (or the default unit) with no sheet, and no error.
- A locked node opens read-only, as `unit=` does today; its sheet shows Watch and a locked Start.
- `watch=1` on a node with no Watch content opens the sheet only.
- Back from play mode returns to the sheet; Back again closes the sheet. Each is one history entry.
- A search result uses `pushState` once (the search itself keeps `replaceState` per keystroke, as
  `SearchTab.tsx` does now), so Back returns to the search with the query intact.

`#/app/pathway` is in the first-open chunk, which `syllabusPlan.ts` notes is over its byte budget.
Reading one more `hashParam` costs almost nothing, but the play-mode sheet and the intermediates
strip must be lazy (`React.lazy`), loaded only when Watch is pressed.

## 7. What exists versus what must be generated or built

| Item | Exists | Must be made | How |
|---|---|---|---|
| Path nodes for named reactions (Units 1-15) | yes | none | |
| Unit 0 SN1/SN2/E1/E2 lessons | as sandbox screens | shelf rows only (or 4 nodes, Q1) | |
| RDKit mechanisms | 23 | the rest of the catalogue's reactions, by the trainer doc's batches | `scripts/gen_mechanisms.py`, one Python file per unit, checks per `sandbox-reaction-trainer.md` 8.3 |
| Node-to-mechanism links | 1 of 23 | the 13 in section 2.4, checked by an author | `pathway_nodes=` in the generator's unit files, then rerun |
| Player | yes | a sheet wrapper, Next/Previous reaction | reuse `MechanismTimeline` |
| Intermediates strip | no | new component, about one file | stills from `buildMechanismScenes`; names from the catalogue |
| Node sheet buttons | Challenge pattern exists | Watch and Push the arrows | `nodeSheetModel.ts` flags + `NodeSheet.tsx`, per trainer doc 4.3 |
| Lesson index | no | generated file | new script over the catalogue, mechanisms and the Path map |
| Synonyms | no | small hand-kept list | tested against catalogue ids |
| Search results | yes | Lessons group, Watch key, new link target | `SearchTab.tsx` |
| Deep link | `?unit=` | `&node=`, `&watch=1`, `hrefForPathNode` | `routes.ts`, `PathwayTab.tsx` |
| Catalogue | 22 Dec build | regenerate | `grignard/reports/gauntlet-dec21/catalogue/build_catalogue.py` |

**Chemistry provenance.** No structure, arrow, charge or intermediate on these screens is typed.
Structures and arrows are RDKit's through the generator; intermediate stills are the generator's
step ends; intermediate *names* are the catalogue's hand-written plan text, shown as text. Trainer
sequences used under choice 3 are the trainer's existing data, which predates the RDKit generator
for some reactions; those plays are labelled with the same source they have today.

## 8. Budgets

| Budget (from `CLAUDE-blueberry-game.md`) | This design |
|---|---|
| Game route initial payload, 400 KB gzipped | only the `node` param read and two sheet flags are in the first chunk. The play sheet, the strip and the lesson index load lazily |
| Interaction to visual feedback under 100 ms | Watch acknowledges on press (the house `Press` rule) before the lazy chunk arrives; a real loading state, not a blank |
| 60 fps during bond animation on Pixel 6a / iPhone 12 | the player already targets this; the strip is still images. **Not measured on those phones** |
| Hit targets 44 x 44 | every chip, card and key |
| Token cost | none; nothing here calls a model |

The lesson index's size: about 160 rows of short strings, my estimate 15-25 KB raw, a few KB
gzipped. Not measured.

## 9. Build order

1. Check which Path nodes can play through `MechanismTimeline` today (choices 1-3 in 3.2), and list
   the ones that cannot. A test, not an opinion.
2. Fill `pathwayNodes` for section 2.4 after an author check; rerun the generator.
3. Node sheet: Watch and Push the arrows (finishes trainer doc 4.3).
4. Play sheet and intermediates strip, lazy.
5. `hrefForPathNode`, `node=` and `watch=1`.
6. Regenerate the catalogue; generate the lesson index; synonyms with their test.
7. Search: Lessons group, Watch key, recent searches.
8. Reactions shelf under the empty search.

Each step ships alone and is useful alone. Steps 1-5 give "open a reaction lesson and play it";
6-8 give search and jumping.

**Tests to add** (names proposed): `lessonIndex.test.ts` (every row's node exists, every href
resolves through `parseHash`, every synonym id is a catalogue id), `nodeSheetModel.test.ts` (Watch
present exactly when content exists), `routes.test.ts` (`hrefForPathNode` round-trips, unknown node
falls back), `intermediates.test.ts` (one card per step end, names only from the catalogue).

## 10. References

Saved to `grignard/reports/refs-dec24b/`:

| File | App | What it shows | Link |
|---|---|---|---|
| `search-talabat-autocomplete.jpg` | talabat | typed text plain, completions bold, a history row first | [Mobbin](https://mobbin.com/screens/36fefcc9-cbb1-4309-8e9f-ed83e238c39a) |
| `search-linkedin-results-chips.jpg` | LinkedIn Learning | result rows with a thumbnail, a type and a length; filter chips | [Mobbin](https://mobbin.com/screens/348a0c86-74f2-455c-a7d4-0fb5f418c03f) |
| `search-doordash-recent.jpg` | DoorDash | recent searches with a remove key | [Mobbin](https://mobbin.com/screens/648bfca6-59d5-4503-9635-5ac15889e9ec) |
| `player-masterclass-chapters.jpg` | MasterClass | player on top, a chapter list with times under it | [Mobbin](https://mobbin.com/screens/4f77c901-4be4-400f-aa12-9baf55c43655) |
| `player-lightyear-chapter-marker.jpg` | Lightyear | a named chapter marker ("Q&A") on the scrub track, speed bottom left | [Mobbin](https://mobbin.com/screens/25ed226b-ecaf-4770-b84a-3e3f8f86bc71) |
| `player-headspace-simple.jpg` | Headspace | one big play key, back/forward 15, a caption line | [Mobbin](https://mobbin.com/screens/418cba49-c2c1-46ff-91cb-86242a022b5d) |

**Alchemie Mechanisms:** no screenshot saved. Mobbin does not carry it, and its App Store page
(apps.apple.com, id1157056029, read 24 Dec) describes electron moving, hints, videos and a $9.99
Full Access purchase, but nothing about an intermediates view. If Andrew has the app, a
screenshot of the screen he means would settle section 3.3.

## 11. Open questions for Andrew

| # | Question | Default if no answer |
|---|---|---|
| Q1 | Unit 0 (SN1, SN2, E1, E2): shelf rows that open the sandbox, or four new Path nodes? | Shelf rows only |
| Q2 | Can a student Watch a reaction on a locked node? | Yes; Start stays locked |
| Q3 | Should watching count for anything (a star, XP)? | No. It is reference, and counting it would invite play-without-watching |
| Q4 | A proton transfer that only shifts a charge: its own intermediate card, or folded into the next? | Its own card |
| Q5 | The node-to-mechanism matches in 2.4: who checks them, you or Kai? | Kai, as for the catalogue's `klein_tick` |
| Q6 | Which Alchemie screen did you mean by "see the intermediates"? | Section 3.3 as designed |
| Q7 | Should Watch be free for every unit, or Pro after Unit 0? | Free for now; the gate is a later Stripe decision and is server-side when made |

## 12. What I did not do or verify

- I did not run the app, the tests or the generator. Every "exists" above is from reading files.
- I did not check that trainer sequences play in `MechanismTimeline` (build step 1).
- The 13 node matches in 2.4 are my reading of titles, not an author's check.
- The synonym list is my suggestion, not checked by a chemist.
- No size or frame-rate number here was measured.
