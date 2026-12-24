# Sketch recognition: a messy stroke becomes a clean bond

Gauntlet 21 Dec 2026, piece "sketch". No AI and no model weights: geometry, a small template
matcher, and a valence table written by RDKit.

Where you see it: Sandbox, the "Draw" mode, `#/app/sandbox/sketch`.
Code: `src/game/sandbox/sketch/`. Tests: `src/game/test/sketch*.test.ts`.
Bar: Notability's shape snap and ChemDraw's fixed lengths and angles
(`reports/gauntlet-dec21/sketch/BAR.md`).

## What the student does

They draw with a finger, a pen or a mouse on a blank card. There is no bond tool and no palette.

| They draw | It becomes |
|---|---|
| A roughly straight stroke | A bond, one bond length long, on a 30 degree step, joined to any atom its ends reach |
| A zig-zag | A chain, one bond per straight piece |
| A closed loop with corners | A ring, drawn as a regular polygon (3 to 8 sides). Drawn over an existing bond, it fuses onto that bond |
| A second stroke beside a bond | A double bond. A third makes it triple |
| A thin closed triangle | A wedge bond, narrow end at the triangle's point |
| A curved stroke | A curved arrow. Never a bond. Each end takes hold of the atom or bond it was drawn on |
| A shallow curve | A question: bond or arrow |
| A scribble back and forth over something | It is crossed out (atoms, bonds, arrows and ink under the scribble) |
| A circle inside a six ring | Alternating double bonds round the ring |
| A small O, N, S, Cl, Br, F, H, C, or I with its two bars | That element on the nearest atom, or a new atom |
| A small + or - beside an atom | A charge on that atom |
| A dot beside an atom | One lone-pair electron on that atom |
| A tap on an atom | A list: element, charge, clear dots |
| A tap on a bond | A list: single, double, triple, wedge, dash, flip |
| A tap on a grey stroke (ink) | A list: read it again, it is a bond, it is an arrow, remove |
| A drag with the Move tool | An end atom swings round its neighbour on 30 degree steps; any other atom carries its whole piece |

After every snap an "Undo" chip appears in the tray under the pad. One tap puts the raw stroke
back, point for point, as grey ink. Redo brings the clean shape back, and a tap on the ink reads
it again.

### Nothing sits on the drawing (fix round 1, 22 Dec)

The chip, the one question and the tap list all live in a tray between the pad and the tools.
Round 1 put the chip beside the stroke and the tap list over the pad; the chip took the next
stroke (a + written beside a new bond undid the bond) and the list was cut off by the pad's edge.
In the tray none of them can cover an atom or take a stroke, and nothing needs measuring or
clamping. This is the bottom-anchored pattern the lessons use.

### On a phone (fix round 2)

At 390 x 844 the pad is 287 px tall (34% of the screen height, between 220 and 300 px), not 409.
Under it, in order: the tray, one line saying what the drawing reads as with its SMILES (or the
first valence problem, in red), the six tools, then the full result card. Measured in Chrome's
phone emulation: the card runs from y 615 to 743 and the app's bottom bar starts at 764, so the
headline, the notices, the SMILES and the copy keys are all in view with nothing open. The tap
list opens from y 464 to 668; "Done" and "Remove" sit at 616 to 660 and take taps. On a shorter
screen the tray scrolls itself into view when the list opens, and stops clear of the bar.

### What snaps at once, and what waits

Any stroke longer than a letter snaps on pen up (11 to 40 ms in the browser). So do: a short
stroke between two atoms, a short slanted stroke (no letter starts with one), a closed O, an S, a
plus sign, and a three-stroke N, H, F or I that fits well.

Fix round 2: a short upright or flat stroke that is long enough to be a bond (0.6 of a bond
length, or drawn off an atom to a point that far from it) is also snapped at once, 16 to 58 ms
measured. It may still be the first stroke of N, H, F, I, Br or a plus sign, so the session holds
it as `tentative`: if a second small stroke lands beside it within the 0.7 s pause, the bond is
taken back and the strokes are read together. Two such strokes side by side come out as a double
bond again at once and are still held, so a third stroke can make them an H. The cost is a bond
that shows for a moment and goes when a large letter is written; a letter under 34 px tall never
triggers it.

What still waits 0.7 s: a straight stroke shorter than that with nothing else to go on, a C
(it may be the start of Cl), and a small arc (it may be the start of a letter; after the pause it
is an arrow or a question). The 0.7 s runs from the last pen up and is held while the pen is down,
so a slow writer's letter is never read half-written.

### The chip stays beside a question (fix round 2)

A question about the atom a stroke changed ("Give it a + charge?", "Add lone pairs?") no longer
hides the chip: both sit in the tray, and pressing the chip takes the stroke back and drops the
question. Answering "Add +" keeps the chip too, and it then takes back the bond and the charge.

### Hatch marks, scribbles, Move (fix round 2)

- Three or more short parallel strokes in a row, each lying across the row, are a dash bond
  (`hatchRow` in `session.ts`). Its narrow end is the end on an atom, else the end with the
  shorter mark. A first mark so small it reads as a dot is held and claimed by the marks that
  follow. Drawn slowly, each mark may be read on its own first (a dot, a minus sign); the session
  keeps the run of marks (`row`) and, at the third, takes those readings back and makes the dash
  bond. Three lines of a triple bond are not a row: they are longer than their row.
- A scribble is tested before everything else and sized to itself: at least three turn-backs,
  counted from straightened corners or, for a tight scribble, along its own longest direction.
  It removes a bond only when the bond's middle is inside the scribble's box, a lettered atom only
  when the ink runs over it, and a bare corner only when nothing else was crossed out.
- Move: dragging a bond (not an atom) turns it. The grabbed end and everything on its side swing
  round the other end on 30 degree steps (`turnBond` in `graph.ts`). Ring bonds do not turn.

### Finger-size letters (fix round 3, 23 Dec)

On a phone, letters come out 38 to 62 px tall, the size of a bond. A stroke up to 1.25 bond
lengths (`RULES.letterMax`) that does not run onto an atom (no end within 0.18 of a bond length
of one) and does not lie along an existing bond may be the first stroke of a big letter. It is
read as a bond and also held as `tentative`. A second stroke beside it that makes a letter box
no bigger than `letterMax` takes the bond back, and the strokes are read together. A one-stroke
N or S that fits well is read at once. A group that fits a letter loosely asks "Is this the
letter X?" ("Yes, X" / "No"); "No" reads each stroke again on its own as drawn. A stroke that
starts past the end of the bond just drawn is a new letter of its own, not that bond's second
stroke. Measured with the critic's let4 probe: 75% of finger letters right with no question
(was 41%), and 11 of 252 wrong with no question (was 105). Pen-size letters are unchanged at
about 98%. The cost: drawing bond by bond with a pen that misses atoms by up to 12 px asks a
letter question in about 4 of 200 drawings.

### Tidy (fix round 3)

The Tidy tool lays the drawing out again: bonds one length, angles near 120 degrees, rings as
regular polygons (`tidy.ts`, stress layout then a rotation-only fit snapped to 30 degree
steps). It runs in about 7 ms (worst 73 ms). It never changes what the drawing means: when the
new layout would change a wedge's hand or a double bond's side, it says so and leaves the
drawing as it is. The chip takes it back in one tap ("Back as you drew it"). Closing a ring by
hand when its sides differ by more than half tidies that ring on its own ("Ring closed and
tidied").

### Lines and arrows by place (fix round 3)

A slightly bent stroke is read by where it sits. Between the two atoms of an existing bond, bowed
at least 0.13: an arrow. Starting or ending in the middle of a bond: an arrow. Starting just off
an atom with lone pairs shown and ending on an atom or a bond: an arrow. A straight line on both
atoms of a bond that is bowed a little asks "Is this a bond or an arrow?".

### Plus, F, and minus (fix round 3)

A plus written as two strokes where one bends at a corner may be the stem and top of an F with
its bar across, so the pad asks "Is this F or a plus sign?". A short stroke so small it reads as
a dot, on the middle of a straight one, is a small plus written fast, never a lone-pair dot and a
minus.

## The pipeline (all pure functions, no DOM)

```
raw points -> classify.ts -> session.ts -> graph.ts (snap) -> chem.ts (check, SMILES, molfile)
                   |              ^
                   v              |
              glyphs.ts ($P) -----+   small strokes wait up to 0.7 s to be read together as a letter;
                                      a letter and its charge written in one go are split and read in order
```

- `types.ts`: the data shapes and `RULES`, every threshold in one place, all in units of one bond
  length (56 px on screen).
- `geom.ts`: path length, resample, Ramer-Douglas-Peucker corners, turning angles, bow.
- `classify.ts`: `classifyStroke(points, rules)` returns one of `dot`, `line`, `chain`, `ring`,
  `wedge`, `arrow`, `small` (a letter part), `lineOrArrow`, `ringOrO`. Straight versus curved is
  decided by bow (how far the stroke leaves its chord, and whether it leaves to one side) and by
  where the turning sits: a chain turns at corners, an arrow turns all the way along.
- `glyphs.ts`: the $P point-cloud recognizer (Vatavu, Anthony, Wobbrock 2012), 32 points per
  drawing, with templates built in code for O, C, N, S, F, H, Cl, Br, I and +. It ignores stroke
  order and direction, so an H drawn in any order reads the same. Returns the best match, the
  runner up, and their scores. When the runner up is within 12% of the best, `session.ts` asks
  "Is this Br or S?" and never picks. Three structure rules sit on top of the point clouds: an H
  needs a flat bar, an N needs a slanted piece, and strokes that are all straight are never O, C,
  S, Cl or Br.
- `graph.ts`: the sketch (atoms, bonds, arrows) and the snapping: `addBond`, `addChain`,
  `addRing`, `raiseOrder`, `placeGlyph`, `placeCharge`, `placeDot`, `eraseAt`, `eraseUnder`
  (scribble), `addArrow` with `arrowEndAt` and `reanchor` (arrow ends hold on to atoms and bonds),
  `dragAtom` (the Move tool), `aromaticRing` (the circle in a ring).
- `chem.ts`: `checkSketch` (every atom looked up in the valence table, drawn dots included),
  `toSmiles` (with @ and @@ from wedges, see below), `toMolfile` (with wedge and dash flags),
  `labelFor` (O shows as OH when the table says one H), `describeArrow` (one plain line per arrow).
- `session.ts`: the reducer the screen drives. Holds the sketch, the inert ink, the strokes waiting
  to be read as a letter, the history, the last snap (for the chip) and the question queue.
- `valence.generated.ts`: the RDKit table (see Chemistry below).
- `SketchPad.tsx`, `SketchMode.tsx`, `sketch.css`: the screen. Pointer events with
  `touch-action: none`; touches are ignored while a pen is in use (palm rejection).

## Questions: one at a time, only on a close call

`session.ts` keeps a queue and shows the first entry. Nothing else is asked until it is answered
or dismissed (dismiss takes the first choice's default).

| When | Question | Choices |
|---|---|---|
| A stroke bows to one side like an arc, by 8.5% to 19% of its length (7.5% from a bond and a half up): an arc sweeping about 40 to 85 degrees | Is this a bond or an arrow? | Bond, Arrow |
| Three straight strokes come apart as a plus sign and one stroke left over | Is this H or a plus sign? | the letter, Plus sign |
| Two letters fit a small drawing about equally well | Is this Br or S? | the two letters, better fit first |
| A large round loop with no corners, not inside a six ring | Is this a ring or the letter O? | Ring, Letter O |
| A short flat stroke that touches an atom | Is this a bond or a minus sign? | Bond, Minus sign |
| A charge mark that reads as + and as - nearly equally | Cation or anion here? | +, - |
| An atom has one bond too many and a + charge would fix it | This nitrogen has four bonds. Give it a + charge? | Add +, Leave it |
| The first atom with lone pairs is placed | Add lone pairs? | Show them, Not now |

"Show them" draws every lone pair the table gives, on every atom, from then on.

Bond against arrow is judged by bow and fill (`readBow` in `classify.ts`): how far the ink leaves
the line between its ends, and whether it fills that space like an arc (two thirds) or like a
corner (one half). Turning from point to point is not used for the decision on short strokes; a
pixel of wobble swamps it. A deep arc-filled bow is an arrow at once, at any size, so the
commonest mechanism arrow (lone pair to the next atom, one bond length across) is never a bond or
the second line of a double bond. Measured on the review's arcs (2,100 strokes): 60 degrees and
up, 0 silent bonds at one, one and a half and two and a half bond lengths; 50 degrees, 90 to 100%
asked; 40 degrees, 65 to 100% asked. 1 needless question in 1,200 wobbly straight strokes.

The + charge question is remembered only once it is answered or closed. One that was dropped
because the atom changed (S to I) is asked again when the atom needs it again (back to S).

## Chemistry: derived, not recalled

The rulebook forbids RDKit WASM in the client (`CHEMISTRY-CORRECTNESS.md`), so RDKit does its work
at build time, the same way the sandbox's stereo set does.

- `scripts/gen_sketch_valence.py` asks RDKit, for each element, charge (-1, 0, +1) and bond-order
  sum, whether the atom sanitizes, how many hydrogens it then carries and how many lone pairs it
  has. It writes `valence.generated.ts`. `chem.ts` only looks rows up. A missing row is "too many
  bonds".
- No expanded shells (fix round 1). RDKit also accepts sulfur with four or six bonds and iodine
  with three, and with those rows a sulfur drawn with three bonds quietly gained a hydrogen ("SH")
  when the student meant a sulfonium. The script now counts each row's outer electrons from
  RDKit's own hydrogens and lone pairs and leaves out any row over eight (two for hydrogen): 32
  rows gone, 71 kept. It cross-checks the result against `ORGO_MAX` (most bonds per element and
  charge) and stops if they disagree. Sulfur with three bonds now has no neutral row, so the
  "+ charge?" question fires. Cost: sulfoxides and sulfones cannot be drawn yet.
- Drawn dots are held to the same row: none on an atom with no lone pairs, no more than the lone
  pairs hold, and no odd electron (the pad does not draw radicals).
- A hydrogen on its own is the table's `H|0|0` row, one more hydrogen: it is shown as H2 and
  written `[HH]`.
- Wedges give the SMILES its hand. `handAt` places each neighbour where it was drawn, lifts a
  wedge's far end toward the viewer, pushes a dash's away, puts an unwritten hydrogen opposite the
  other three, and reads the turn (@ or @@). That is geometry, and RDKit checks it: 903 drawings
  built with wedges and dashes (`stereoDrawings` in `src/game/test/sketchReplay.ts`) go through
  `check_sketch_molecules.py`, which requires our SMILES and our molfile to give the same full
  InChI. Only plain textbook drawings are read: one wedge or dash, or a wedge and a dash side by
  side on a centre with four groups drawn. Anything else gets no hand, and the result line says
  the wedge was not read. 593 of the 903 carry a hand RDKit agrees with; none disagrees.
- A hand is written only where the atom's four groups differ (fix round 2). `groupClasses` gives
  every atom a number that two atoms share only when the molecule looks the same from both
  (element, charge, hydrogens, then neighbours, refined until it settles). `fourDifferentGroups`
  needs four different numbers round the atom, a drawn hydrogen and an unwritten one counting as
  the same group. Isopropanol with its C-O bond on a wedge now reads `CC(C)O`, and the result card
  says the wedge was not read. The rule can only miss a difference, never invent one: two atoms a
  symmetry swaps always share a number. Where it misses (cis and trans groups on a ring) the pad
  writes no hand and says so.
- Cis and trans are in the SMILES (fix round 2). `sidesOf` finds each double bond with a group at
  both ends (different groups where an end has two), reads which side of the bond each group was
  drawn on, and writes `/` and `\`. If any such double bond cannot be written (a group drawn in
  line with it, a ring of eight or more, a group reached through a ring digit) none are, and the
  card says the SMILES does not say cis or trans. Double bonds in rings of seven or fewer have no
  side, as in RDKit.
- Both rules are held to RDKit by `scripts/check_sketch_molecules.py` on the built wedge drawings,
  on hand-picked cases (`stereoCases`: isopropanol, isobutane, 2-butanol, the 2-butenes, a diene,
  a trisubstituted alkene) and on 4,000 random drawings (`randomDrawings`), about 2,900 of which
  the pad accepts. For each: RDKit must keep every `@` the SMILES carries, must give a side to a
  double bond wherever the SMILES has `/` or `\`, and must give the SMILES and the molfile the
  same full InChI unless the pad shows one of its two notices; with a notice, every hand that was
  written must still match the molfile atom by atom. Last run: 3,873 drawings, 978 hands and 159
  double-bond sides written, 0 disagree.
- The molfile sets the chiral flag when a wedge or dash is drawn. Without it Indigo (the reader
  inside Ketcher that the app's graders use) takes a wedge as "one hand or the other".
  `src/game/test/sketchIndigo.test.ts` runs Indigo in node on the pad's SMILES and molfile and
  requires RDKit's InChI from both.
- Naming uses the hand. `SketchMode.tsx` reads `matchSmiles().relation`: "same" names the molecule
  and links its 3-D model; "mirror" says "the mirror image of" and gives no link; "other" says the
  atoms and bonds match and the 3-D arrangement does not, or is not drawn.
- `scripts/check_sketch_molecules.py` takes the SMILES and molfile our code writes for every
  fixture drawing and checks with RDKit that both give the same InChI as a reference SMILES typed
  independently. It writes `src/game/test/sketchMolecules.generated.json`; the test then pins our
  writer's output to the strings RDKit accepted.
- In the browser, a drawing "registers" as SMILES and a molfile. The SMILES goes to the existing
  `matchSmiles`, so a drawing of a molecule in the curated set gets its name and an "Open in 3-D"
  link. InChI in the browser is not written here: it needs Indigo (the editor chunk). The molfile
  is the hand-off, and the existing draw grader turns a structure into InChI the same way
  (`beats/draw/DrawEditor.tsx`). Every fixture's InChI is computed by RDKit in the check script.

The recognizer is a head start, never a grader (the spike's rule): nothing here marks an answer
wrong. A later "draw the product" beat can take the SMILES or molfile and grade through the InChI
path that already exists.

- Arrows: `describeArrow` says where each arrow starts and where it points ("Arrow 1 runs from the
  oxygen to the carbon."). An arrow that starts on nothing, or on an atom whose table row has no
  lone pair, is told "Start an arrow on a lone pair or a bond." What the arrow does to the
  molecule is not worked out here; that is the mechanism trainer's job.

## Fix round 4 (24 Dec): what changed and why

Review: `reports/gauntlet-dec21/sketch/round4/REVIEW.md`. Probes: `reports/gauntlet-dec21/sketch/round5/scripts/`.

- **Tidy keeps the stereoisomer, not only the SMILES.** When the pad declines a wedge or a
  cis/trans side it writes no stereo in the SMILES, but the molfile keeps the drawn positions and
  RDKit reads a hand or a side from them. A re-laid drawing could show the other isomer with the
  same SMILES. `chem.ts stereoPicture` now lists, from 2-D positions alone, the hand `handAt`
  reads at every atom (three or more bonds) that a wedge or dash starts at, with neighbours taken
  in id order, and for every double bond that can have a cis and a trans form, the side each group
  sits on (relative to the first group, so a mirror image of the page reads the same). A wedge
  `handAt` cannot read gets "?" and never matches. `session.ts keptTidy` keeps a tidy only when
  the SMILES and the picture both match; if every hand came out flipped it tries the layout
  flipped left to right. Both Tidy and the ring that tidies itself when closed use it. Held to
  RDKit by `tidyst.ts` + `tidyst.py` (the review's own generator, four seeds): 8,273 tidies kept,
  0 change the molfile InChI (the review found 24 in 5,568). Cost: drawings with a wedge the pad
  cannot read are never tidied (that notice is already on screen), and 4% of the rest are refused
  with "Tidying could change what the wedges or the double bonds show".
- **A chain drawn bond by bond stays one chain.** A student starts the next bond where their own
  ink stopped, which drifts off the clean atom when their bonds are longer or shorter than 56 px.
  The session keeps the raw ends of the last few bond strokes and the atom each became
  (`InkEnd`, `inkEnds`; the start goes with the atom furthest back along the stroke, the end with
  the one furthest on). `pullToInkEnds`: a bond-shaped stroke that starts on the last stroke's
  ink end is moved whole onto that atom, so it keeps its drawn direction; one that ends on an ink
  end is bent at that end. Started within 8 px of the last ink end, that atom wins even over
  another clean atom in reach (the ink is gone once it snaps, so the hand is going by where its
  pen was). Nothing moves while a letter may be being written, a stroke beside a bond is a second
  line where it was drawn, and a moved flat or upright stroke is held like any letter's first
  stroke. The chip still gives back the raw points. `cont.ts`: 200 of 200 one chain at 0.8, 1.0,
  1.2, 1.4 and 1.6 bond lengths (review: 24, 200, 40, 0, 0). `cont3.ts` (any heading, 12 px of
  start noise, five bonds): 298/300 at 0.7 to 0.9, 300/300 above. Drawn fast (400 ms between
  bonds) it is better than before but not solved: 113, 239, 244 and 300 of 300 one chain at 0.7 to
  1.8 bond lengths (22, 121, 13 and 0 before); the letter hold still claims some flat strokes.
- **A shallow arc on a molecule is never a silent bond.** `arcOnDrawing`: a stroke that bows to
  one side and fills the space under it like an arc, even below the stroke reader's curve
  threshold, and touches the drawing, is an arrow when `arrowByPlace` says so (from a bond's
  middle, from shown lone pairs, over a bond) and a "Is this a bond or an arrow?" question
  otherwise. A second line beside a bond (shorter than it, or both ends off its line) is left a
  double bond. Over open paper nothing changes. `ctx.ts`, five seeds x 2,500 arcs: 0 silent bonds
  or double bonds (review: 13 in 500 at 50 degrees); second lines 1,500/1,500; straight bonds off
  a chain 1,500/1,500.
- **Finger letters are looked at again once the pause is over.** `trackBurst` keeps the strokes
  drawn in one go (each begun within the pause after the last, up to four, within one finger
  letter's box) and the session before the first. `lookBack` (in `flush`): when together they
  make a good letter beside a bond end that was there before them, but one by one they were read
  as a charge, two or more bonds, a bond standing apart, an arrow, or ink, the pad asks "Is this
  the letter X?". Yes goes back to before the strokes and writes the letter on that end; No leaves
  the drawing. Strokes left as ink get the question at any size, with a looser fit. Any edit,
  answer, Undo, Tidy or erase ends the group. The review's `let4` (seed 918273), finger size:
  0 wrong in silence pointing right (was 10), 2 pointing up-right (was 30); pen size 1, 0, 0 and
  2 (was 4, 0, 4, 4). A second seed: 0 and 3. The screen's pause timer now also runs for a group
  (`SketchPad.tsx`).
- **Lone pairs are shown from the start** (`EMPTY_SESSION.lonePairs = "show"`), per the owner's
  mechanism rule; "Add lone pairs?" is no longer asked. Setting `"unasked"` brings it back.
- **Names for ring and benzene basics.** `scripts/gen_sketch_names.py` writes
  `names.generated.ts`: 21 molecules (cyclohexane, benzene, toluene, phenol, the xylenes...),
  names from PubChem (`scripts/name_draw_pubchem.json`), stereo-free by RDKit, with both Kekule
  forms of each benzene ring. `names.ts plainName` matches through `matchSmilesIn`; SketchMode
  uses it when the curated set has no match.
- The wedge notice is two short lines.

## Budgets

- Pen up to clean bond under 100 ms. The work per stroke is O(points + atoms); the letter matcher
  is 32 x 32 x templates. The test times every fixture and fails over 100 ms.
- No new dependency. The Draw mode is its own lazy chunk; it does not load Ketcher.
- Nothing is stored. No network calls.

## Tests

`src/game/test/sketchFixes.test.ts` (fix round 1) has one block per gap the review found: the
valence table, dots, wedge hands against the RDKit-checked file, the held letter pause, shallow
curves, the chip and Redo, arrow ends, the Move tool, crossing out, the benzene circle, what snaps
at once, and letters from a second hand model (`secondHand` and `SECOND_HAND_LETTERS` in
`sketchReplay.ts`, the review's own strokes plus eight more hands). On that set 97 to 100% are
read with no question beside either end of a new bond and on it, and the rest are asked about.
Seven of those hands were used to add templates, so that number is not an unseen-data number;
real strokes from a person are still the missing test (QUESTIONS 2).

`src/game/test/sketchRound2.test.ts` (fix round 2) has one block per gap of the second review:
hands only on real centres, cis and trans, short bonds at once and taken back for a letter, short
arcs, the chip beside a question, hatch marks, scribbles, the + question asked again, the silent
letter misses, turning a bond. `sketchIndigo.test.ts` is the second reader. The two speed tests
time each stroke once and again only if it was over the limit, with their own 30 s limit.

`src/game/test/sketchSession.test.ts` plays every recorded drawing through the session and pins
its SMILES to the RDKit-checked file; it also covers the Undo chip, each question, taps, the
eraser and the 100 ms budget. `src/game/test/sketchRecognise.test.ts` covers geometry, the
classifier, the letter reader, snapping and the chemistry lookups. Fixtures are frozen messy
strokes in
`src/game/test/sketchStrokes.fixture.json`, written by `scripts/gen_sketch_fixtures.mjs` from a
hand model (uneven speed, wobble, jitter, hooks at pen down and pen up, missed ends, tilt). They
are modelled strokes, not a person's. Real strokes can be added: open the screen with `?record=1`,
draw, press "Copy strokes", and paste the object into the file's `recorded` list.

## Not in this piece

- Reading a photo (the "scan" piece) and words longer than one element symbol (OH is read as O).
- Sulfoxides, sulfones and other expanded shells (left out of the valence table on purpose).
- A whole-structure clean-up. Every move keeps bond lengths and 30 degree steps, so a drawing
  never gets untidy. Move turns a bond in a chain since fix round 2.
- InChI in the browser (QUESTIONS 1 and 6). The SMILES is not canonical; benzene does read
  `C1=CC=CC=C1` now (multiple bonds are walked first, so a ring closes on a single bond).
- Hands on ring atoms whose two ring arms are the same (cis and trans 1,4-dimethylcyclohexane):
  the pad writes none and says so.
- Grading. Arrows are described, not checked.
