# Organic Chemistry I course outline, first draft (25 Dec 2026)

**Status: draft for the owner and the chemist. Nothing here is built or approved.**

## The two-minute summary

Orgo I would be 12 units, lettered A to L so they never clash with the game's Units 0 to 15.
It has 126 short lessons (8 optional) and 30 checkpoints. Each lesson teaches one skill.

| Unit | Lessons | Checkpoints | Have / part / new |
|---|---|---|---|
| A. Atoms and Bonds | 10 | 3 | 1 / 5 / 4 |
| B. Resonance and Charge | 9 | 2 | 5 / 1 / 3 |
| C. Acids and Bases | 10 | 3 | 6 / 3 / 1 |
| D. Alkanes and Rings | 9 | 2 | 1 / 2 / 6 |
| E. Stereochemistry | 10 | 2 | 4 / 1 / 5 |
| F. How Reactions Go | 9 | 2 | 3 / 5 / 1 |
| G. Substitution and Elimination | 17 | 4 | 8 / 8 / 1 |
| H. Alkene Reactions | 15 | 3 | 4 / 8 / 3 |
| I. Alkynes | 8 | 2 | 1 / 6 / 1 |
| J. Radicals | 8 | 2 | 2 / 3 / 3 |
| K. Alcohols and Synthesis | 13 | 3 | 8 / 3 / 2 |
| L. Reading Spectra | 8 | 2 | 6 / 2 / 0 |

"Have" means the app already holds questions or a lesson on that skill. "Part" means it holds some
of it: a few questions, a drawing tool or a checked product rule. "New" means nothing found.

**What we can reuse**

- Unit 0 reviews bonds, resonance, acids, nucleophiles, arrows, SN1/SN2/E1/E2 and stereochemistry.
- Orgo II Units 1, 2, 5 and 6 hold draft lessons on charge stability, pKa and Keq, energy diagrams, alcohols and spectra.
- The sandbox has nine playable mechanisms for SN2, SN1, E2 and E1.
- Checked product rules exist for almost every alkene and alkyne reaction here. Only staff can open them today.

**Build these first: B, then C, then G**

1. **B, Resonance and Charge.** All ten of Orgo II Units 1 to 10 lean on it. It needs no new tool.
2. **C, Acids and Bases.** Eight of those ten lean on it, and nine of its ten lessons have a start.
3. **G, Substitution and Elimination.** Its arrow lessons already play in the sandbox. Only the chair part of one lesson needs a new tool.

Unit 0 can stand in for Unit A while these three are tested. Unit A comes next, because a true
beginner needs it before the course opens.

**Four tools are missing:** a chair builder, a full Newman viewer, a Fischer viewer, and half arrows
for radicals. Units D, E, G and J need them in places.

**Decide first:** which Orgo I syllabus to follow (question 1) and whether 126 lessons is too many (question 2).

## 1. Where this came from

**An earlier outline exists.** The page "Orgo I Curriculum" (15 Nov 2026) has Units A to J and 94
lessons. The task board card "Orgo I outline from Units A to J" points at it. This file builds on it
and keeps its lesson ids where the skill is the same. Section 6 lists what changed.

**Your own Orgo I material.** I found two files, both in `blueberry_game/reference images/`:

- `CHEM231 Review PS_KEY.pdf`, 11 questions
- `Homework 1_Synthesis and NMR_KEY.pdf`, whose pages are headed CHEM231, Homework 5, Spring 2023

I found no CHEM231 syllabus, lecture deck or exam. I read the two files for topics and question
form only. No problem, molecule or answer from them is repeated here.

What the two files cover `[measured]`:

| Topic in the files | Unit here |
|---|---|
| Hybridisation, sigma and pi count | A |
| Lone pairs, all valid resonance forms | B |
| pKa of a marked H, Keq, which side wins | C |
| R and S, relationships across Fischer, Newman and wedge drawings | D, E |
| Cation mechanisms with shifts | F, H, K |
| Products with stereochemistry: halides, tosylates, elimination | G, K |
| Peroxide HBr, radical halogenation | J |
| Alkene to alcohol, acetylide chain building | H, I |
| SOCl2, PCC, dehydration, epoxide opening by a carbon nucleophile, making an ether | K |
| 13C and 1H NMR, splitting, structure from IR, NMR and mass spec | L |

Two things follow. Your Orgo I course tested NMR and full structure solving, so this draft makes
spectra a required unit. It also tested alcohol reactions, so they get a section.

**Evidence labels**

| Label | Meaning |
|---|---|
| `[measured]` | Counted or read in a source file |
| `[inferred]` | My reasoning from stated evidence |
| [RDKit] | I built the 3-D geometry and let RDKit label the result |
| [RDKit rule] | I ran the app's own reaction rule on this example. The rule was written by a person, so this confirms the drawing and leaves the chemistry to its source |
| OpenStax x.y | I read that section to check the claim. Its licence bars commercial reuse, so copy nothing |
| [to check] | Not confirmed. The chemist decides |

Mistakes in the lesson tables are `[inferred]` from the skill, the earlier outline and Unit 0. No
student error data was available.

## 2. Topic order in five standard courses

| Topic | OpenStax (McMurry) | Klein 3e | Wade 10e | Carey 12e, Minnesota 2025 | Clayden 2e |
|---|---|---|---|---|---|
| Structure and bonding | 1 | 1, 2 | 1 | 1 | 2, 4 |
| Acids and bases | 2 | 3 | 2 | inside 1 `[inferred]` | 8 |
| Alkanes and conformations | 3, 4 | 4 | 3 | 2, 3 | 16 |
| Stereochemistry | 5 | 5 | 5 | 4 | 14 |
| How reactions go | 6 | 6 | 4 | inside 5 | 5, 12 |
| Substitution and elimination | **11** | 7 | 6, 7 | 6, 7 | 15, 17 |
| Alkene additions | **7, 8** | 8 | 8 | 8 | 19 |
| Alkynes | 9 | 9 | 9 | 9 | no chapter title seen |
| Radicals | 6 and 10 | 10 | inside 4 `[inferred]` | 10 | **37** |
| Alcohols | **17** | 12 | 10, 11 | 5 | no chapter title seen |
| Spectra | 12, 13 | 14, 15 | 12, 13 | **14, taught after 4** | **3, 13** |

Sources, chapter titles only:
[OpenStax contents file](https://github.com/openstax/osbooks-organic-chemistry/blob/main/collections/organic-chemistry.collection.xml),
[Klein chapter list](https://lastminutelecture.com/books/organic-chemistry-3rd-edition/),
[Wade, Pearson page](https://www.pearson.com/en-au/subject-catalog/p/organic-chemistry-global-edition/P200000007254/9781292742632),
[Minnesota CHEM 2301 syllabus](https://advise.chem.umn.edu/sites/advise.chem.umn.edu/files/2025-09/chem_2301_kass_organic_chemistry_i_3_cr_fall_2025.pdf),
[Clayden, library record](https://find.library.upenn.edu/catalog/9977364438403681).

The [ACS study guide](https://uwm.edu/acs-exams/students/student-study-materials/) puts all of these
in the first term: structure, naming, isomers, acids and bases, substitution, elimination, alkene and
alkyne addition, alcohols and ethers, spectroscopy, and radicals. It puts multistep synthesis in the
second term.

**Where courses differ, and what this draft does**

| Question | How courses split | This draft |
|---|---|---|
| Substitution or alkenes first? | Klein, Wade and Carey put substitution first. OpenStax puts alkenes first | Substitution first. It is the pattern your nine mechanisms already teach. Unit H can still open before G, minus the backside-attack callback |
| When do radicals come? | Klein and Carey after alkynes. OpenStax splits them. Clayden very late | After alkynes. Peroxide HBr then follows normal HBr. It also leaves time to build half arrows |
| When do spectra come? | Minnesota teaches them fifth. Most books put them after the reactions. Clayden starts with them | Unit L floats. IR opens after A, NMR after the symmetry lesson in E |
| Are alcohols Orgo I? | Klein, Wade, Carey and ACS say yes. OpenStax waits until 17 | Yes, five required lessons. Ethers and epoxides are optional |
| Conjugation and aromatics? | Minnesota reaches both in the first term. OpenStax, Klein and Wade place them later | Left in Orgo II Units 1 and 2 |
| Carbonyls first? | Clayden does | Not followed. No US list here does it |

## 3. The units

**How to read the lesson tables.** "Start" is what exists today: have, part or new. I matched by
topic and did not audit each question. Most existing questions are still marked draft.

**Rules for every unit**

- One lesson, one skill. No question joins two skills until each has been cleared alone.
- A checkpoint closes each section and is the first place skills mix.
- Each unit ends in an exam, as Orgo II units do.
- Naming stays at two lessons in the whole course: alkane names, and E or Z. Other names go to the naming reference and flashcards.
- Molecules appear as skeletal drawings. Lone pairs show in mechanisms.
- When a question depends on pKa, the question gives the values.

**What "in the app" means in the reaction tables.** Paths start at `src/game/` unless shown in full.
"Row" is the id in `documentation/designs/reaction-catalogue.json`. "Listed, no row" means the
catalogue names it for reference and holds no entry.

| Word | Meaning |
|---|---|
| **Arrows** | A student can push the arrows today |
| **Product** | The sandbox shows the product for some examples |
| **Lesson** | An Orgo II lesson or reaction lesson covers it |
| **Rule only** | A product rule exists, and only staff can open the scanner that uses it |
| new | Nothing found |

### Unit A: Atoms and Bonds

**Afterwards a student can:** draw any small molecule with every lone pair and charge, read a skeletal drawing without missing a hydrogen, and name the shape at each atom.

**Needs first:** General chemistry only.

**Size:** 10 lessons (1 optional), 3 checkpoints, one unit exam.

**Section 1. Electrons and charge**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Bonds and lone pairs `o1-lewis` | Give each atom the right number of bonds and lone pairs | Tap the atom, draw a structure | Leaving lone pairs off N and O | part |
| Formal charge `o1-formal-charge` | Work out the charge on one atom | Tap a number, tap the atom | Counting a shared bond as two owned electrons | have |
| Polar bonds `o1-polar-bonds` | Mark the delta plus and delta minus ends of a bond | Tap the atom | Calling every C-H bond strongly polar | part |

Checkpoint: give each atom its lone pairs and charge in a new ion.

**Section 2. Shape**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Hybridisation `o1-hybridization` | Label an atom sp, sp2 or sp3 | Tap the atom, match | Counting bonds and forgetting that a double bond is one direction | part |
| Shape and angles `o1-geometry` | Give the angle around an atom | 3-D model | Reading the angle off the flat drawing | new |
| Sigma and pi `o1-pi-bonds` | Count sigma and pi bonds | Tap a number, 3-D model | Calling both bonds of a C=C pi bonds | part |

Checkpoint: name hybridisation, angle and bond type at three atoms.

**Section 3. Drawing molecules**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Skeletal structures `o1-skeletal` | Find the hidden hydrogens on a corner | Tap a number, draw a structure | Forgetting hydrogens the drawing leaves out | new |
| Functional groups `o1-functional-groups` | Pick out a functional group in a larger molecule | Tap the atom, molecule cards | Reading an ester as an ether plus a ketone | part |
| Same formula, new molecule `o1-isomers` | Tell a constitutional isomer from a redrawn copy | Molecule cards | Calling a rotated drawing a new molecule | new |
| Polarity and boiling (optional) `o1-imf` | Say which of two molecules boils higher | Rank | Breaking covalent bonds to explain boiling | new |

Checkpoint: read and draw skeletal structures with their groups named.

**One part at a time:** The first question that joins parts comes in the last checkpoint: read a skeletal drawing, then label hybridisation on it.

**Reactions:** none.

### Unit B: Resonance and Charge

**Afterwards a student can:** push arrows between resonance forms, pick the best one, and say why one charge is steadier than another.

**Needs first:** Unit A.

**Size:** 9 lessons, 2 checkpoints, one unit exam.

**Section 1. Curved arrows**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Arrow rules `o1-curved-arrows` | Start an arrow at electrons and end it where they go | Draw the arrows | Starting an arrow at the positive atom or at H | have |
| Drawing resonance `o1-resonance-rules` | Draw the next resonance form | Draw the arrows, draw a structure | Moving an atom, or breaking a single bond | have |
| Best contributor `o1-major-contributor` | Choose the form that counts most | Molecule cards | Putting the negative charge on carbon when oxygen can hold it | new |

Checkpoint: draw one resonance step and choose the better form.

**Section 2. What steadies a charge**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| The atom `o1-ario-atom` | Compare charges on different atoms | Rank | Using electronegativity down a column, where size decides | new |
| Spread by resonance `o1-ario-resonance` | Spot the charge that is shared | Molecule cards, draw the arrows | Seeing a pi bond nearby and assuming it helps from any distance | have |
| Pull through bonds `o1-ario-induction` | Judge how a nearby electronegative atom helps | Rank | Ignoring distance | have |
| The orbital `o1-ario-orbital` | Compare a lone pair in sp, sp2 and sp3 | Rank, 3-D model | Ranking sp3 as the steadiest | part |
| Cation stability `o1-cation-stability` | Rank carbocations | Rank | Putting a primary cation above an allylic one | have |
| When factors disagree `o1-ario-mixed` | Decide which factor wins | Rank, molecule cards | Treating the order atom, resonance, induction, orbital as a law | new |

Checkpoint: rank charges that differ in one way, then in two.

**One part at a time:** Factors stay apart until o1-ario-mixed. The pKa table in the app gives the exception to teach there: a terminal alkyne C-H (25) is a stronger acid than an amine N-H (35), so the orbital beats the atom.

**Reactions:** none.

### Unit C: Acids and Bases

**Afterwards a student can:** find the most acidic H, predict which side of a proton transfer wins, and pick a base that does the job.

**Needs first:** Unit B.

**Size:** 10 lessons, 3 checkpoints, one unit exam.

**Section 1. Givers and takers**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Conjugate base `o1-conj-base` | Draw what is left after H+ leaves | Draw a structure, molecule cards | Taking off H with its electrons | have |
| Proton transfer `o1-proton-arrows` | Draw both arrows of a proton transfer | Draw the arrows | Drawing the arrow from H to the base | have |
| Lewis acids `o1-lewis-acid` | Find the atom that accepts a pair | Tap the atom, draw the arrows | Thinking every acid must have an H to give | new |
| Rich meets poor `o1-nuc-elec` | Label nucleophile and electrophile | Tap the atom | Calling the negative or lone pair partner the electrophile | have |

Checkpoint: label giver and taker, then draw the arrows.

**Section 2. Reading pKa**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| The pKa ladder `o1-pka-ladder` | Put common acids in order | Rank, match | Reading a bigger pKa as a stronger acid | have |
| Acidity from the base `o1-acid-ario` | Explain acidity by the conjugate base | Molecule cards | Judging the acid and never drawing its base | part |
| Most acidic H `o1-acidic-site` | Find the most acidic H in one molecule | Tap the atom | Stopping at the first O-H or N-H | part |

Checkpoint: rank acids and find the most acidic H.

**Section 3. pKa and equilibrium**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Which side wins `o1-equilibrium-side` | Name the favoured side from two pKa values | Molecule cards | Favouring the stronger acid | have |
| Keq from pKa `o1-keq-pka` | Turn a pKa gap into a power of ten | Type the power of ten, energy diagram | Subtracting the wrong way round | have |
| Pick the base `o1-choose-base` | Choose a base strong enough for an acid | Molecule cards | Using hydroxide on a terminal alkyne | part |

Checkpoint: give the winning side, then the size of Keq.

**One part at a time:** The most acidic site question waits for the last lesson of its section, after ranking and conjugate bases are each cleared.

**pKa numbers:** use the app's own table, `packages/curriculum/src/pka.ts` (carboxylic acid 5, phenol 10, water 15.7, alcohol 16, terminal alkyne 25, amine 35, vinylic 40, alkane 50). OpenStax 9.7 prints 44 for ethylene and about 60 for methane. The order is the same. The chemist should confirm the app keeps its own numbers.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| Proton transfer | any acid and base | The weaker acid and base win (OpenStax 2.9) | none | **Lesson**, `reactionLessons/content.ts` (Proton transfer) |
| Lewis acid and base | BF3 or AlCl3 with a lone pair | One new bond (OpenStax 2.11) | none | new |

### Unit D: Alkanes and Rings

**Afterwards a student can:** read a Newman projection, draw both chairs of a ring, and choose the lower one.

**Needs first:** Unit A.

**Size:** 9 lessons, 2 checkpoints, one unit exam.

**Section 1. Chains**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Alkane names `o1-alkane-names` | Turn a short name into a drawing | Draw a structure, match | Missing the longest chain because it bends | part |
| Carbon classes `o1-carbon-class` | Label a carbon primary, secondary or tertiary | Tap the atom | Counting hydrogens in place of carbons | have |
| Reading Newman `o1-newman-read` | Match a Newman view to a skeletal drawing | 3-D model, match | Swapping the front and back carbons | part |
| Staggered or eclipsed `o1-newman-energy` | Rank the shapes of one bond | Rank, energy diagram | Putting gauche above eclipsed | new |

Checkpoint: match a Newman view to a drawing, then rank the shapes.

**Section 2. Rings and chairs**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Ring strain `o1-ring-strain` | Say which small ring is strained and why | 3-D model, rank | Drawing cyclohexane flat and calling it strained | new |
| Cis and trans on rings `o1-ring-cis-trans` | Label two ring groups cis or trans | Molecule cards, 3-D model | Judging by left and right in place of up and down | new |
| Axial and equatorial `o1-chair-draw` | Place a group axial or equatorial | Chair builder (missing) | Drawing axial bonds at a slant | new |
| Ring flip `o1-ring-flip` | Redraw a chair after a flip | Chair builder (missing) | Thinking a flip turns cis into trans | new |
| Best chair `o1-chair-stability` | Choose the lower chair | Molecule cards, energy diagram | Counting axial groups and ignoring their size | new |

Checkpoint: draw both chairs of a new ring and choose one.

**One part at a time:** Two groups on a chair appear only after one group on a chair is cleared.

**Numbers to use:** gauche butane sits 3.8 kJ/mol above anti (OpenStax 3.7). Axial methylcyclohexane sits 7.6 kJ/mol above equatorial (OpenStax 4.7).

**Reactions:** none.

### Unit E: Stereochemistry

**Afterwards a student can:** find every stereocentre, label it R or S, and say how two stereoisomers are related.

**Needs first:** Unit A. Unit D's wedge and ring drawings.

**Size:** 10 lessons (1 optional), 2 checkpoints, one unit exam.

**Section 1. Handedness**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Find stereocentres `o1-stereocentre` | Tap each carbon with four different groups | Tap the atom, 3-D model | Missing a difference that starts two atoms out | have |
| Rank four groups `o1-cip-rank` | Put the four groups in priority order | Rank | Adding up masses in place of comparing atom by atom | have |
| R or S `o1-rs` | Read the turn and give the label | 3-D model | Forgetting to reverse when the lowest group faces you | have |
| E or Z `o1-ez` | Label a double bond | Molecule cards | Labelling an alkene that has two equal groups on one carbon | have |

Checkpoint: label R, S, E and Z in new molecules.

**Section 2. Pairs of isomers**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Enantiomer or diastereomer `o1-enant-diast` | Name how two molecules are related | Molecule cards, 3-D model | Calling any two stereoisomers mirror images | new |
| Symmetry `o1-symmetry` | Find the mirror plane inside a molecule | 3-D model, tap the atom | Looking only for a left and right plane | new |
| Meso compounds `o1-meso` | Decide if a molecule with stereocentres is chiral | Molecule cards | Multiplying two by two and counting four isomers every time | part |
| Optical activity (optional) `o1-optical` | Say what a racemic mixture does to polarised light | Pick an answer | Linking R to one direction of rotation | new |
| Fischer projections `o1-fischer-intro` | Turn a Fischer cross into wedges | Fischer viewer (missing) | Reading vertical bonds as toward you | new |
| Stereo on Newman `o1-newman-stereo` | Decide if two Newman views show the same molecule | 3-D model | Treating a turned bond as a new stereoisomer | new |

Checkpoint: name the relationship between two drawings.

**One part at a time:** R and S is split into finding, ranking and labelling. The app's stereocentre walk already asks these as separate parts.

**Reactions:** none.

### Unit F: How Reactions Go

**Afterwards a student can:** read an energy diagram, say how far and how fast a step goes, and spot when a cation will shift.

**Needs first:** Units B and C.

**Size:** 9 lessons, 2 checkpoints, one unit exam.

**Section 1. Kinds of change**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Reaction types `o1-reaction-types` | Sort a reaction as addition, elimination, substitution or rearrangement | Sort | Calling an addition a substitution because a new group appears | new |
| Oxidation level `o1-oxidation-level` | Say if a carbon was oxidised, reduced or neither | Tap the atom, sort | Looking only at oxygen and missing lost hydrogens | part |
| Cation shifts `o1-rearrangement` | Draw a hydride or methyl shift | Draw the arrows | Shifting to a less stable cation, or shifting from two carbons away | part |

Checkpoint: sort new reactions and draw one cation shift.

**Section 2. How far, how fast**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Keq and free energy `o1-keq-dg` | Say which side wins from an energy drop | Energy diagram | Thinking a downhill step must be fast | have |
| Pushing equilibrium `o1-le-chatelier` | Choose a change that drives a reaction to product | Pick an answer | Adding a catalyst to raise the yield at equilibrium | part |
| Peaks and valleys `o1-energy-read` | Label transition state and intermediate | Energy diagram | Calling a transition state an intermediate | have |
| Slow step `o1-rate-step` | Find the step that sets the rate | Energy diagram | Always choosing the first step | part |
| Early or late `o1-hammond` | Say which side a transition state resembles | Energy diagram | Drawing every peak in the middle | part |
| Fast or stable `o1-kinetic-thermo` | Tell the fast product from the stable product | Energy diagram | Assuming the stable product always forms first | have |

Checkpoint: read both answers off a new diagram.

**One part at a time:** Rate and equilibrium stay in separate lessons until o1-kinetic-thermo, which is the first to compare them.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| Cation shift | none, it is a step inside other reactions | A more stable cation (OpenStax 7.11) | 0.5 | **Arrows**, `demo/acidDehydration.ts` (inside dehydration) |

### Unit G: Substitution and Elimination

**Afterwards a student can:** choose between SN2, SN1, E2 and E1, then draw the arrows and the product with its stereochemistry.

**Needs first:** Units C, D, E and F.

**Size:** 17 lessons, 4 checkpoints, one unit exam.

**Section 1. Before the attack**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Leaving groups `o1-leaving-group` | Rank leaving groups | Rank | Choosing OH as a good leaving group | part |
| Nucleophile strength `o1-nuc-strength` | Rank nucleophiles in one solvent | Rank | Reading nucleophile strength straight off basicity | part |
| Solvent `o1-solvent` | Match a solvent to SN1 or SN2 | Sort | Calling every polar solvent the same | part |
| Nucleophile or base `o1-nuc-vs-base` | Say if a reagent attacks carbon or takes H | Sort | Treating a bulky base as a good nucleophile | part |

Checkpoint: compare two reagents, two leaving groups and two solvents.

**Section 2. Substitution**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| SN2 arrows `o1-sn2` | Draw the one-step SN2 | Draw the arrows | Letting the halide leave first | have |
| Crowding `o1-sn2-crowding` | Rank carbons by SN2 rate | Rank, 3-D model | Sending SN2 to a tertiary carbon | part |
| Inversion `o1-sn2-inversion` | Draw the flipped product | Draw a structure, 3-D model | Keeping the wedge, or assuming R always becomes S | have |
| SN1 arrows `o1-sn1` | Draw ionisation, attack and loss of H+ | Draw the arrows | Skipping the last proton transfer | have |
| SN1 and stereochemistry `o1-sn1-stereo` | Draw both products from a flat cation | Draw a structure | Drawing one enantiomer, or promising exactly half and half | part |

Checkpoint: draw SN2 and SN1 products for new halides.

**Section 3. Elimination**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| E2 arrows `o1-e2` | Draw the one-step E2 | Draw the arrows | Taking the H from the carbon that holds the halogen | have |
| Main alkene `o1-zaitsev` | Choose the main alkene from a small base | Molecule cards | Choosing the end alkene by habit | have |
| Bulky bases `o1-bulky-base` | Choose the main alkene from a bulky base | Molecule cards | Applying Zaitsev to every base | part |
| Anti H `o1-e2-anti` | Find an H anti to the leaving group | Newman view, chair builder (missing) | Eliminating from a chair with an equatorial leaving group | part |
| E1 arrows `o1-e1` | Draw loss of H+ from the cation | Draw the arrows | Using a strong base for E1 | have |

Checkpoint: draw the main alkene and its arrows.

**Section 4. Choosing the path**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| SN1 or SN2 `o1-sn1-sn2` | Choose the path from the carbon and the conditions | Sort | Choosing by the reagent before looking at the carbon | have |
| Substitution or elimination `o1-subst-elim` | Choose the path from carbon, reagent, solvent and heat | Sort, decision path | Giving one answer where the source shows a mixture | have |
| Mixed predictions `o1-predict-mixed` | Draw the main product with wedges | Draw a structure | Right path, wrong stereochemistry | new |

Checkpoint: full predictions with all four paths mixed.

**One part at a time:** Each path is cleared alone. SN1 or SN2 comes before all four. Stereochemistry joins the decision only in o1-predict-mixed.

**Two rules to settle.** First, a secondary halide with hydroxide: the app says E2 leads and SN2 follows, and the catalogue marks this as disputed (D2). Second, OpenStax 11.9 says an equatorial leaving group cannot do E2. The repo's correctness file asks for graded wording and allows syn E2 in locked systems. Teach "needs both groups axial" and leave the exception out of Orgo I.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| SN2 | NaCN, NaOH or NaOCH3, polar aprotic solvent | Inversion, (R)-2-bromobutane to the (S)-nitrile (catalogue 0.1) | 0.1 | **Arrows**, `sandbox/mechanisms/u0.generated.ts` |
| SN1 | H2O or ROH, warm | Both configurations form. OpenStax 11.4 says most cases keep a small excess of inversion, so never print 50:50 | 0.2 | **Arrows**, `sandbox/mechanisms/u0.generated.ts` |
| E2, small base | NaOH, NaOCH3, NaOEt | But-2-ene leads from 2-bromobutane [RDKit rule] | 0.3 | **Arrows**, `sandbox/mechanisms/u0.generated.ts` |
| E2, bulky base | KOtBu | But-1-ene leads from 2-bromobutane [RDKit rule] | 0.3 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| E1 | H2O or ROH, heat | Comes with SN1 (OpenStax 11.12) | 0.4 | **Arrows**, `sandbox/mechanisms/u0.generated.ts` |
| Halide exchange (optional example) | NaI, acetone | Alkyl iodide [RDKit rule] | none | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |

### Unit H: Alkene Reactions

**Afterwards a student can:** predict where the new groups go, on which face, and whether the skeleton shifts.

**Needs first:** Units E and F. Unit G for backside attack.

**Size:** 15 lessons, 3 checkpoints, one unit exam.

**Section 1. Alkenes and cations**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Degrees of unsaturation `o1-unsaturation` | Count rings plus pi bonds from a formula | Tap a number | Counting a triple bond as one | have |
| Alkene stability `o1-alkene-stability` | Rank alkenes by substitution | Rank | Ranking by molecule size | new |
| Adding HX `o1-hx-markovnikov` | Draw the arrows through the better cation | Draw the arrows | Making the less stable cation | have |
| Shifts during addition `o1-hx-shift` | Predict the product after a shift | Draw a structure | Adding halide before checking for a shift | part |
| Acid and water `o1-hydration` | Draw the three steps to an alcohol | Draw the arrows | Using hydroxide in acid | part |

Checkpoint: give the product of HX, or of acid and water, with any shift.

**Section 2. Bridges and one-step additions**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Adding Br2 `o1-halogenation-anti` | Draw the anti product | Draw a structure, 3-D model | Drawing both bromines on one face | part |
| Halohydrins `o1-halohydrin` | Put OH and Br on the right carbons | Draw a structure | Putting OH on the less substituted carbon | part |
| Oxymercuration `o1-oxymercuration` | Predict the alcohol with no shift | Molecule cards | Shifting the skeleton | part |
| Hydroboration `o1-hydroboration` | Put OH on the less substituted carbon | Molecule cards, 3-D model | Using Markovnikov, or adding H and OH on opposite faces | part |
| Three ways to add water `o1-pick-hydration` | Choose the reagent for a given alcohol | Molecule cards | Choosing acid when the cation can shift | new |

Checkpoint: give carbon and face for each reagent.

**Section 3. Oxidise, reduce, cut**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Hydrogenation `o1-hydrogenation` | Add both H to one face | 3-D model, draw a structure | Reducing a benzene ring along with the alkene | part |
| Epoxides `o1-epoxidation` | Draw the epoxide with groups kept in place | Draw a structure | Changing cis to trans | have |
| Syn or anti diol `o1-diols` | Choose the reagent for each diol | Molecule cards | Swapping OsO4 with epoxide then acid | have |
| Ozonolysis `o1-ozonolysis` | Draw the pieces from a cut C=C | Draw a structure | Losing a carbon, or leaving an O off one end | part |
| Syn or anti `o1-syn-anti-mix` | Sort additions by face | Sort | Learning faces by name and losing the reason | new |

Checkpoint: match reagent, face and product.

**One part at a time:** One reagent per lesson. The first choice between reagents is o1-pick-hydration, after all three are cleared.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| HX addition | HBr, HCl, HI | Markovnikov; 3-methylbut-1-ene gives the shifted 2-bromo-2-methylbutane as the rule's product [RDKit rule]. OpenStax 7.11 reports a mixture for HCl | 0.6 | **Product**, `sandbox/reactions.generated.ts`; first arrow in `demo/reactions.ts` |
| Acid hydration | H2O, H2SO4 (cat.) | Markovnikov, can shift (OpenStax 8.4) | 0.8 | **Product**, `sandbox/reactions.generated.ts` |
| Halogenation | Br2 or Cl2, CH2Cl2 | Anti. cis-But-2-ene gives the racemic pair, trans gives meso [RDKit] | 0.9 | **Product**, `sandbox/reactions.generated.ts` |
| Halohydrin | Br2, H2O | 1-Bromopropan-2-ol from propene [RDKit rule] | 0.10 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Oxymercuration | 1. Hg(OAc)2, H2O; 2. NaBH4 | Markovnikov (OpenStax 8.4); 3-methylbut-1-ene gives 3-methylbutan-2-ol with no shift [RDKit rule] | 0.11 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Hydroboration | 1. BH3, THF; 2. H2O2, NaOH | Less substituted carbon, syn. 1-Methylcyclohexene gives trans-2-methylcyclohexanol [RDKit] | 0.12 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Hydrogenation | H2, Pd/C | Usually syn (OpenStax 8.6) | 0.14 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Epoxidation | mCPBA | Syn, cis stays cis (OpenStax 8.7) | 5.16 | **Arrows**, `demo/reactions.ts` |
| Syn diol | OsO4 (cat.), NMO | cis-But-2-ene gives the meso diol [RDKit] | 5.21 | **Lesson**, `content/u5/pools.ts` (`u5-syn-diol`) |
| Anti diol | 1. mCPBA; 2. H3O+ | cis-But-2-ene gives the racemic diol [RDKit] | 5.20 | **Arrows**, `demo/reactions.ts` (epoxide opening) |
| Ozonolysis | 1. O3; 2. (CH3)2S | 2-Methylbut-2-ene gives acetone and acetaldehyde [RDKit rule] | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts`; match card in `beats/match/boards.ts` |

### Unit I: Alkynes

**Afterwards a student can:** build a longer carbon chain from an alkyne, then turn the triple bond into the product you want.

**Needs first:** Units C, G and H.

**Size:** 8 lessons, 2 checkpoints, one unit exam.

**Section 1. Making C-C bonds**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Terminal alkyne H `o1-alkyne-acidity` | Choose a base that removes the alkyne H | Molecule cards | Using hydroxide | part |
| Acetylide alkylation `o1-acetylide` | Choose a halide that gives a new C-C bond | Draw the arrows, molecule cards | Using a secondary or tertiary halide | part |
| Making an alkyne `o1-make-alkyne` | Take a dihalide to an alkyne | Fill in the reagent | Stopping after one elimination | new |

Checkpoint: plan one new C-C bond.

**Section 2. Changing the triple bond**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Cis or trans `o1-alkyne-reduce` | Choose the reduction for each alkene | Molecule cards | Swapping Lindlar with sodium in ammonia | part |
| Adding HX twice `o1-alkyne-hx` | Draw the product of one or two HX | Draw a structure | Putting the two halogens on different carbons | part |
| Enol to ketone `o1-keto-enol` | Draw the ketone an enol becomes | Draw the arrows | Leaving the enol as the final product | have |
| Alkyne to ketone `o1-alkyne-hydration` | Predict the ketone from a terminal alkyne | Draw a structure | Drawing an aldehyde | part |
| Alkyne to aldehyde `o1-alkyne-hydroboration` | Predict the aldehyde from a terminal alkyne | Draw a structure | Drawing the methyl ketone | part |

Checkpoint: give the reagent or the product.

**One part at a time:** o1-keto-enol comes before either way of adding water, because both products need it.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| Alkyne deprotonation | NaNH2 | Acetylide | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Acetylide alkylation | 1. NaNH2; 2. methyl or primary halide | New C-C bond (OpenStax 9.8) | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts`; one route in `packages/curriculum/src/corpus/organic.ts` |
| Alkyne from a dihalide | excess NaNH2 | Two eliminations (OpenStax 9.2) | listed, no row | new |
| Lindlar reduction | H2, Lindlar catalyst | cis alkene [RDKit rule] | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Dissolving metal reduction | Na or Li, NH3 | trans alkene [RDKit rule] | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Full hydrogenation | excess H2, Pd/C | Alkane | none | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| HX addition | 1 or 2 equiv. HBr | But-1-yne gives 2-bromobut-1-ene, then 2,2-dibromobutane [RDKit rule] | none | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Hydration | HgSO4, H2SO4, H2O | But-1-yne gives butan-2-one [RDKit rule] | listed, no row | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Hydroboration | 1. R2BH; 2. H2O2, NaOH | But-1-yne gives butanal [RDKit rule] | none | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Enol to ketone | acid or base | The ketone (OpenStax 9.4) | 9.1 | **Lesson**, Unit 9 `u9-tautomer` |

### Unit J: Radicals

**Afterwards a student can:** draw one-electron arrows, follow a chain, and choose which H a bromine radical takes.

**Needs first:** Units B and F. Unit H for the peroxide lesson.

**Size:** 8 lessons (2 optional), 2 checkpoints, one unit exam.

**Section 1. One electron at a time**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Radical stability `o1-radical-stability` | Rank radicals | Rank | Ranking radicals like carbanions | have |
| Half arrows `o1-fishhook` | Draw one-electron arrows for a bond breaking | Draw the arrows (half arrows missing) | Using a full arrow for one electron | new |
| Chain steps `o1-radical-chain` | Label initiation, propagation and termination | Sort | Making the chain by joining two radicals | part |
| Bond energies (optional) `o1-bond-energy` | Say if one step is uphill or downhill | Energy diagram | Counting energy for breaking a bond as released | new |

Checkpoint: name each step of a chain.

**Section 2. Where the halogen goes**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Every possible halide `o1-halogen-products` | Count the different monohalides of an alkane | Tap a number, tap the atom | Counting equivalent H as different | new |
| Bromine is choosy `o1-bromination-select` | Choose the H that bromine takes | Tap the atom, energy diagram | Treating Cl2 and Br2 the same | part |
| HBr with peroxide `o1-radical-hbr` | Predict where Br goes with peroxide | Molecule cards | Using the peroxide rule for HCl or HI | part |
| Allylic bromination (optional) `o1-nbs` | Find the allylic H that NBS replaces | Tap the atom, draw a structure | Adding Br across the C=C | have |

Checkpoint: draw the main halide, with and without peroxide.

**One part at a time:** Chain steps are labelled first. A student draws a whole chain only when half arrows work in the trainer.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| Radical bromination | Br2, light | 2-Methylpropane gives 2-bromo-2-methylpropane [RDKit rule]. The size of bromine's preference is [to check]: OpenStax 10.2 gives numbers for chlorine only | 0.13 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Radical chlorination | Cl2, light | Mixtures (OpenStax 10.2) | none | new |
| HBr with peroxide | HBr, ROOR | 1-Bromopropane from propene [RDKit rule]. That HCl and HI do not follow is [to check] | 0.7 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Allylic bromination | NBS, light | Allylic halide (OpenStax 10.3) | 1.3 | **Lesson**, `content/u1` (`u1-nbs`) |

### Unit K: Alcohols and Synthesis

**Afterwards a student can:** turn an alcohol into something useful, then plan a route of two or more steps from known reactions.

**Needs first:** Units G and H. Unit I for routes that make C-C bonds.

**Size:** 13 lessons (3 optional), 3 checkpoints, one unit exam.

**Section 1. Alcohols**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Alcohol plus HX `o1-alcohol-hx` | Predict the halide, with a shift if there is one | Draw the arrows | Letting hydroxide leave without acid | have |
| PBr3 and SOCl2 `o1-alcohol-pbr3` | Predict the halide with the centre inverted | Draw a structure | Keeping the wedge | have |
| Tosylates `o1-tosylate` | Follow the wedge through two steps | Draw a structure | Inverting when the tosylate forms | have |
| Dehydration `o1-dehydration` | Predict the main alkene from acid and heat | Draw the arrows | Forgetting the shift | have |
| Oxidising alcohols `o1-alcohol-oxidation` | Choose the reagent that stops where you want | Molecule cards | Oxidising a tertiary alcohol, or over-oxidising to the acid | have |

Checkpoint: choose the reagent and give the stereochemistry.

**Section 2. Ethers and epoxides (optional section)**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Making an ether (optional) `o1-williamson` | Choose the alkoxide and the halide | Molecule cards | Using a tertiary halide | have |
| Epoxide, basic (optional) `o1-epoxide-base` | Open at the less substituted carbon | Draw the arrows | Opening where the cation would be best | have |
| Epoxide, acidic (optional) `o1-epoxide-acid` | Open at the more substituted carbon | Draw the arrows | Using the basic rule | have |

Checkpoint: say which carbon the nucleophile hits.

**Section 3. Building routes**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Name the reagent `o1-name-reagent` | Give the reagent for one known change | Fill in the reagent | Right change, wrong carbon | part |
| Two-step routes `o1-two-step` | Order two known steps | Fill in the reagent | Reversing the order | part |
| Move a group `o1-move-group` | Shift a group over by one carbon | Fill in the reagent | Trying to move it in one step | new |
| Working backwards `o1-retrosynthesis` | Name the bond made last | Tap the bond, pick a card | Planning forward and losing a carbon | part |
| Full synthesis `o1-multistep` | Plan three or more steps | Draw a structure, fill in the reagent | Using a reaction that another group in the molecule would spoil | new |

Checkpoint: plan a route from cleared reactions only.

**One part at a time:** One change, then two, then a full route. Every step in a route must come from a lesson the student has cleared.

**Reactions**

| Reaction | Reagents | Result | Row | In the app today |
|---|---|---|---|---|
| Alcohol plus HX, tertiary | HBr or HCl | SN1 (OpenStax 11.5) | 5.1 | **Arrows**, `demo/sequences.ts` |
| Alcohol plus HX, primary | HBr, heat | SN2 | 5.2 | **Arrows**, `demo/sequences.ts` |
| PBr3 | PBr3 | Bromide by SN2, so inverted (catalogue 5.3) | 5.3 | **Lesson**, Unit 5 `u5-roh-rx` |
| SOCl2 | SOCl2, pyridine | Chloride, inverted (catalogue 5.4) | 5.4 | **Rule only**, `sandbox/scan/scanTemplates.generated.ts` |
| Tosylate, then SN2 | 1. TsCl, pyridine; 2. nucleophile | Kept, then inverted (catalogue 5.6 and X.12) | 5.6, X.12 | **Arrows**, `demo/sequences.ts` (`seq-mesylate`) |
| Dehydration | H2SO4 or H3PO4, heat | More substituted alkene, can shift | 5.7 | **Arrows**, `demo/acidDehydration.ts` |
| PCC | PCC, CH2Cl2 | Primary to aldehyde, secondary to ketone | 5.9 | **Lesson**, Unit 5 `u5-oxidation` |
| Jones | CrO3, H2SO4, H2O | Primary to carboxylic acid | 5.10 | **Lesson**, Unit 5 `u5-oxidation` |
| Williamson (optional) | 1. NaH; 2. methyl or primary halide | Ether by SN2 | 5.12 | **Arrows**, `demo/reactions.ts` |
| Epoxide, basic (optional) | NaOCH3, then H3O+ | Less substituted carbon | 5.19 | **Arrows**, `demo/reactions.ts` |
| Epoxide, acidic (optional) | ROH or H2O, H2SO4 (cat.) | More substituted carbon | 5.18 | **Arrows**, `demo/reactions.ts` |

### Unit L: Reading Spectra

**Afterwards a student can:** work out a small structure from its formula and spectra.

**Needs first:** Unit A for IR. Unit E's symmetry lesson for NMR. o1-unsaturation for the last section.

**Size:** 8 lessons (1 optional), 2 checkpoints, one unit exam.

**Section 1. Formula and IR**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| IR regions `o1-ir-regions` | Match a band to its bond | Spectra | Reading the fingerprint region as evidence | have |
| Did it work `o1-ir-check` | Use IR to say if a reaction finished | Spectra | Trusting a new band and missing that the old one is still there | part |
| Mass spec (optional) `o1-mass-spec` | Read the molecular ion and spot Cl or Br | Spectra | Taking the tallest peak as the molecular ion | part |

Checkpoint: name the groups in a new IR.

**Section 2. NMR and structure**

| Lesson | One skill | Plays as | Mistake it catches | Start |
|---|---|---|---|---|
| Counting carbons `o1-cnmr` | Count the 13C signals | Tap a number, tap the atom | Counting every carbon in a symmetric molecule | have |
| Counting hydrogens `o1-hnmr` | Count the 1H signals and read their sizes | Spectra, tap the atom | Reading a ratio as an exact count | have |
| Splitting `o1-split` | Predict the lines in one signal | Tap a number, spectra | Counting the H on its own carbon | have |
| Chemical shift `o1-shift` | Place a signal by its neighbours | Rank, spectra | Placing by the number of H | have |
| Solve a structure `o1-solve` | Go from formula and spectra to a drawing | Spectra, draw a structure | Starting with shift and skipping the formula | have |

Checkpoint: solve one structure from its formula and spectra.

**One part at a time:** Each type of evidence is cleared alone before o1-solve combines them.

**Reuse:** Unit 6 already holds draft lessons for all eight topics (`u6-ir`, `u6-ms`, `u6-cnmr`, `u6-hnmr`, `u6-split`, `u6-shift`, `u6-solve`, and `u6-rxn-spectra` for "Did it work"). IR values for alkane, alkene, alkyne and alcohol bands are in OpenStax 12.8.

**Reactions:** none.

## 4. How Orgo I connects to Orgo II

The Orgo II unit plans tag the Orgo I ideas each unit assumes (`u0:resonance` and so on). I matched
each tag to a unit here `[measured from the plans]`. Unit 1 has no plan file, so its row comes from
its live lesson links.

| Orgo II unit | Leans on | Main ideas |
|---|---|---|
| 1 Conjugation and dienes | A, B, C, H, J | Orbitals, cation stability, adding HX, radicals |
| 2 Aromaticity | A, B, C | Hybridisation, resonance, conjugate bases |
| 3 Aromatic substitution | B, C, F, J, K | Lewis acids, cation shifts, oxidation level |
| 4 SNAr and benzyne | A, B, F, G, K | Leaving groups, slow step, elimination |
| 5 Alcohols, ethers, epoxides | A, B, C, F, G, H | Substitution or elimination, shifts, syn and anti |
| 6 Spectroscopy | A, B, E, F | Functional groups, symmetry |
| 7 Aldehydes and ketones | A, B, C, E, F, G, K | Polar bonds, R/S and E/Z, equilibrium |
| 8 Acids and derivatives | A, B, C, F, G, I, J, K | Leaving groups, conjugate bases, enol to ketone |
| 9 Enols and enolates | A, B, C, D, E, G, H, K | Conjugate bases, bulky bases, ring strain |
| 10 Amines | A, B, C, E, F, G, H, K | Nucleophile or base, elimination, routes |
| 13 Carbohydrates | E | R and S, Fischer projections |

Units 11, 12, 14 and 15 have no plan file, so I did not map them.

**The Orgo II plans ask for about twenty Orgo I refreshers that nobody has written.** Six tags
appear in the live Unit 1 files: orbitals, resonance, equilibrium, carbocation, radical and HX addition.
Orgo I lessons can supply the rest: hybridisation, functional groups, symmetry, leaving groups,
oxidation level, cation shifts, retrosynthesis and others.

**Overlap with Unit 5.** Unit K's alcohol lessons cover ground that opens Unit 5. Orgo I should ask for the
product and the reagent. Unit 5 keeps the harder comparisons, protecting groups and epoxide routes.

**What happens to Unit 0**

Unit 0 has nine chapters and one test-out. Each chapter is a short scene plus one lesson.

| Chapter | Covers | Orgo I home |
|---|---|---|
| 1 Your lab bench | How to use the cards | Start of Orgo I too |
| 2 Bonds and formal charge | Lone pairs, charge, one hybridisation match | A |
| 3 Resonance | Contributors, shared charge | B |
| 4 Acids and bases | Conjugate base, stronger acid, which side wins | C |
| 5 Nucleophiles and electrophiles | Who gives, who takes | C |
| 6 Curved arrows | The two SN2 arrows | B, G |
| 7 SN1, SN2, E1, E2 at a glance | Carbon class and the decision chart | G |
| 8 Stereochemistry basics | Stereocentres, R/S, E/Z | E |
| 9 A peek at Orgo II | One question per later unit | None |

Unit 0 has no Newman views, chairs, alkene reactions, alkynes, radicals, synthesis or spectra.

My recommendation: keep Unit 0 as it is, as the short review for students who start in Orgo II.
Add a link from each chapter to the fuller Orgo I unit. A student who starts in Orgo I plays
chapter 1, then goes to Unit A. Nobody's progress moves.

## 5. Questions for you

1. **Which Orgo I course should this follow?** Can you share a CHEM231 syllabus? *My pick: follow it if you have it. Until then, keep this order.*
2. **Are 126 lessons too many?** The earlier outline had 94. The growth comes from one skill per lesson, five alcohol lessons and full NMR. *My pick: keep them for B, C and G, time real students, then decide on merges.*
3. **Substitution before alkenes?** *My pick: yes. Three of the four US lists compared here do it.*
4. **Is NMR required in Orgo I?** *My pick: yes, by moving in the Unit 6 lessons as a shared set. A student who clears one in either course keeps it in both.*
5. **Do alcohols belong in Orgo I?** *My pick: yes for the five core lessons. Keep ethers and epoxides optional.*
6. **Which missing tool comes first?** *My pick: the chair builder, then Newman, then half arrows, then Fischer. Chairs serve Units D and G.*
7. **What happens to Unit 0?** *My pick: keep it as the Orgo II review and link it to Orgo I.*
8. **Which answer do we grade for a secondary halide with hydroxide?** *My pick: keep E2 as the main product, show SN2 as the second, and let the chemist confirm.*

## 6. What changed from the 15 Nov outline

- Radicals moved from before substitution to after alkynes. Half arrows do not work in the trainer yet.
- Alkynes and synthesis were one unit. They are now two, and alcohols join synthesis.
- Spectra became their own required unit. NMR was an optional peek.
- Every section now ends in a checkpoint. The earlier page had none.
- Overloaded lessons were split. SN2 is now arrows, crowding and inversion. Epoxides and diols are separate.
- The earlier page listed halohydrins, alkyne hydroboration and double elimination as reactions with no lesson. Each now has one.
- "Polar or radical" was folded into the half arrows lesson. "Making OH leave" became the alcohol section.

## 7. What I did and did not check

**Checked**

- Chapter titles in the five lists in section 2, plus the ACS list, on 25 Dec 2026.
- The OpenStax sections cited here, in the book's public source files.
- With RDKit 2026.03.5: bromine and diol additions to cis- and trans-but-2-ene, bromine on cyclohexene, and hydroboration of 1-methylcyclohexene, all from 3-D geometry I built.
- With RDKit and the app's own rules: the examples marked [RDKit rule]. Every one gave the product stated.
- The code: Unit 0, the nine mechanisms, the catalogue, the staff scanner and the drawing tools.

**Not checked**

- No book was opened apart from OpenStax. The Klein list comes from a third-party site.
- The size of bromine's selectivity, and why HCl and HI skip the peroxide path.
- The rules themselves for oxymercuration, KOtBu, Lindlar and sodium in ammonia rest on the catalogue or OpenStax. RDKit cannot predict a main product.
- The quality of existing questions, and how many a lesson could reuse unchanged.
- How long the course takes. Nobody has played it.
- No app was run and no test was run for this draft.

**Before any lesson is written:** each unit needs a plan file in the shape of
`documentation/UNIT-STYLE-GUIDE.md` section 8h, with its own RDKit script. Problems must be written
fresh. `documentation/PROBLEM-SOURCES.md` found no open, commercially usable bank of practice
problems for Orgo II, and rules out OpenStax text and most LibreTexts text for a paid app.
