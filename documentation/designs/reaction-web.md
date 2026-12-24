# Reaction web: design

| | |
|---|---|
| State | Third draft, 22 Dec 2026 (overnight gauntlet, piece "catalogue", after two critic reviews). Not reviewed by a Goldfish, not approved, nothing built |
| Data | `documentation/designs/reaction-catalogue.json` (same run). The counts are in section 3, written there by the build. Every product is derived by a reaction rule in RDKit, and every edge has its own example and reagent line |
| Sketches | Beside this file, all drawn from the JSON by `gen_web_sketch.py`: `reaction-web-phone.svg` (regions), `reaction-web-phone-groups.svg` (one region open, with an edge card), `reaction-web-phone-route.svg` (a route), `reaction-web-desktop.svg`. Every molecule on them is a skeletal structure drawn by RDKit |
| Research notes | `grignard/reports/gauntlet-dec21/catalogue/CATALOGUE.md` and `BAR.md` (outside the repo) |
| Depends on | `documentation/designs/sandbox-reaction-trainer.md` (the trainer an edge opens, route `#/app/sandbox/mechanism/<id>`, section 4) |
| Needs before a build | The Goldfish review in `DESIGN-FIRST.md`; the owner's answers to section 10 |

## 1. What it is, in a student's words

"I see the functional groups I know as dots on a map: alkene, alcohol, ketone, ester. Lines run between them. Each line is a reaction. I tap the line from alcohol to aldehyde and a card comes up from the bottom: PCC, the molecule before and after, and a button, Push the arrows. That opens the same trainer I use in the Sandbox. If I want to get from an alkene to a carboxylic acid I tap both dots and the map lights up the way there: hydroboration, then Jones. It also tells me the alcohol in the middle has to be a primary one, so the alkene has to be a terminal one, and that water with acid would not get me there."

The course outline already describes synthesis this way. `multistep_synthesis`: "Functional group interconversion as a graph traversal: given a start and a target, find a path", and "Multiple valid routes exist, routinely, not as an edge case". The web is that graph, drawn.

## 2. How other sources classify reactions and draw such maps

Three ways of sorting reactions are in use. No source checked carries all three at once.

| Axis | Who sorts this way | What it looks like |
|---|---|---|
| By functional group (what you start with) | Klein, McMurry (OpenStax), Master Organic Chemistry's Reaction Guide, Chad's Prep | MOC: 215 entries under 19 headings such as "Reactions of Alcohols and Thiols" and "Reactions of Esters" (index read 21 Dec 2026). The same reaction can sit under two headings |
| By mechanism (how the electrons move) | Clayden; Murov's first key; the mech-USPTO-31K dataset | Clayden's chapters are "nucleophilic substitution at the carbonyl group", "electrophilic aromatic substitution", "conjugate addition". mech-USPTO-31K groups 31,364 reactions into 63 mechanistic classes and stores each arrow as a (source, sink) pair of four kinds: lone pair to atom, lone pair to bond, bond to atom, bond to bond |
| By course topic (when you learn it) | The course outline (`COURSE-OUTLINE-ORGO2.md` section 3) | Three acts and about thirty topic ids, with measured exam weight |

How the maps themselves are drawn:

| Map | Nodes | Edges | What it gets right | What it lacks | Source |
|---|---|---|---|---|---|
| Master Organic Chemistry, Reaction Maps (27 maps, paid PDF) | Functional groups, "like cities on a map" | Reactions, "like roads" | Shows that some groups are hubs (ketones) and some are dead ends (ethers). Teaches working backward from the target | One map per group, static, no link from a road to its mechanism | https://www.masterorganicchemistry.com/?p=5039 |
| Iverson's roadmaps (UT Austin, hand drawn by the student) | Functional groups spread over a large sheet | One arrow per reaction. Reagents above the arrow. Below it: regiochemistry, stereochemistry, key steps. Reactions that make or break C-C bonds are tracked separately | The clearest drawing rules found. Layout is chosen "to minimize the number of arrows that must cross each other", with alkenes as the hub. Says outright that with no direct arrow you chain two | Paper | https://iverson.cm.utexas.edu/courses/310M/MainPagesSp06/Roadmaps.html |
| Murov, Reaction-Map of Organic Chemistry (J. Chem. Educ. 2007, 84, 1224) | Functional groups on one sheet | Numbered arrows, with three keys: by mechanism, by preparation of a group, by reaction of a group | One picture for the whole course; the number ties an arrow to its key | One static sheet. Read only through search summaries in this run | https://pubs.acs.org/doi/10.1021/ed084p1224 |
| Compound Interest, Organic Chemistry Reaction Map | Common functional groups | Arrow colour is the reaction type (an idea credited to a University of York map) | Colour as a second classification on the same picture | A-level scope, CC BY-NC-ND, so it can be looked at and not copied | https://www.compoundchem.com/2014/02/17/organic-chemistry-reaction-map/ |
| Klein, "synthetic toolbox" at each chapter end | Functional groups | Reagent-labeled arrows, grouped by what changes (group interconversion against C-C bond formation) | Splits "change the group" from "change the skeleton", which is the first decision in a synthesis problem | Print; one chapter at a time. Book not opened in this run | book |
| Blueberry's reaction wheel (`src/game/cards/wheel/`) | One group in the center (aldehyde or ketone), reactions around it | Spokes | Already built, already opens a mechanism player | One group only; no way from spoke to spoke | repo |

Screenshots of two of these were saved on 22 Dec 2026 for whoever draws the web (`grignard/reports/gauntlet-dec21/catalogue/reference/`, outside the repo; look, do not copy). Master Organic Chemistry's ketone map puts the hub in a box at the center, writes the reagent on each arrow, draws a reversible pair as two arrows side by side, and labels every neighbor with both its name and a small structure. Compound Interest's map draws each group as a round badge holding the structure with a name tag beside it, routes arrows at right angles so they never cross a badge, and keys nine arrow colours to reaction type.

What to take from them: nodes are functional groups and never single molecules (every map agrees); reagents go on the edge (Iverson); colour carries the mechanism class (Compound Interest); hubs should look like hubs (MOC); C-C bond-forming edges are marked apart (Iverson, Klein); the route is found by working backward from the target (MOC). What none of them does, and Blueberry can: open the mechanism from the edge, show only the part of the map the student has reached, and flag the edges where textbooks disagree.

## 3. The data that exists today

`reaction-catalogue.json` holds everything the web needs to be drawn. It is written by `build_catalogue.py` (in `grignard/reports/gauntlet-dec21/catalogue/`), which refuses to write if any of these fails:

- a structure does not parse, or a balanced equation does not balance
- a row's product is not what its reaction template gives when RDKit runs it on the row's reactants
- an edge's "from" group is not found by SMARTS in that edge's own reactants, or its "to" group in that edge's own product
- a node has no way out, or no way in, and no declared reason
- a route check (section 4.5) returns the wrong route, or the finder lets through an order of steps it must refuse
- a main edge carries the reagent of a later or earlier stage, or names another starting group
- a concerted syn or anti addition is left with its stereo undrawn
- a "does not react" case reacts when its rule is run

Round 1 of this design said every group was found by SMARTS. That was false for some of its edges, which borrowed the row's one example and one reagent line. Round 2 gave each edge its own, but six main edges kept a whole row's reagent line (Raney Ni on the edge that only makes the thioacetal). Each main edge now has its own line and the build checks it.

<!-- facts:start (written by build_catalogue.py; do not edit by hand) -->

Counted from `reaction-catalogue.json`, generated 2026-12-22. Every number in this design is in this block.

| Key in the JSON | What it holds |
|---|---|
| `functional_groups` | 59 nodes in 8 regions (plus intermediates): `id`, `label`, `group`, `smarts`, `is_a`, edge counts, `terminal_because` or `start_only_because`, and on ring nodes `ring` (where the next group goes, whether Friedel-Crafts runs) |
| `edges` | 205 edges: `from`, `to`, `reaction`, `edge_kind`, `reagents` (the edge's own), `example` (its own reactants and derived products), `equation_kind`, `needs`, `gives`, `regiochemistry`, `forms_cc_bond`, `class`, `app_status`, `dispute_level`, `opens` (each entry with `exact` and the target's own title), `route_cost` |
| `reactions` | 162 rows: the record behind each edge, with the rule that derives the product, computed stereo, the ordered steps, the step-by-step comparison with a source where one was made, `other_examples`, `no_reaction_cases`, pages read, app coverage and disputes |
| `disputes` | 29 places where sources disagree, each with a default; and the questions still to be put to Klein and Clayden |
| `route_checks`, `routes_refused`, `route_cost_rule` | 10 routes the build tested, 4 orders of steps it must refuse, and the weights |
| `ring_routes`, `ring_route_checks` | 42 substituted benzenes reachable from benzene in three steps, each with its order of steps; 3 tested |

- 205 edges join 156 distinct pairs of groups. 162 are a row's own example; 16 are the same reaction from a row's second starting group; 19 are another product class with its own reagent; 6 are one stage of a two-stage row; 2 are equilibria read backwards.
- Hubs, by edge ends: ketone 40, alcohol 36, aldehyde 31, alkyl halide 21, alkene 20, carboxylic acid 19, ester 16, amine 16.
- By mechanism class: substitution 82, addition 43, addition-elimination 24, reduction 15, acid-base 10, oxidation 8, elimination 6, rearrangement 6, pericyclic 5, multistep 4, redox 2.
- 46 edges form a C-C bond (`forms_cc_bond`, worked out by RDKit from the rule).
- What a tap opens today: nothing yet, 95 edges; a trainer sequence or wheel path of this reaction, 88 edges; arrows for a neighbor reaction only, 9 edges; a predict-the-product drill only, 9 edges; a sandbox mechanism of this reaction, 4 edges.
- 50 edges sit on a row whose dispute level is `arrows` or `outcome`; 29 of them open arrows somewhere in the app.
- 26 edges carry `needs` (the classes of carbon the rule reacts with). 38 edge examples list the main product only and say so in `equation_kind`.
- 11 'does not react' cases sit on rows (10 shown by a rule that refuses the substrate).
- Is-a links: alkylbenzene is a kind of arene; allylic halide is a kind of alkyl halide; aniline is a kind of arene; aryl ether is a kind of arene; aryl halide is a kind of arene; aryl ketone is a kind of ketone and arene; aryl sulfonic acid is a kind of arene; benzylic halide is a kind of alkyl halide; cyanohydrin is a kind of nitrile; 1,4-cyclohexadiene is a kind of alkene; cyclohexene (diels-alder adduct) is a kind of alkene; 1,5-dicarbonyl is a kind of ketone; conjugated diene is a kind of alkene; 1,2-diol is a kind of alcohol; halohydrin is a kind of alcohol; nitroarene is a kind of arene; phenol is a kind of arene.
- On a ring, where the next group goes: alkylbenzene: ortho and para; aniline: ortho and para, no Friedel-Crafts; aryl ether: ortho and para; aryl halide: ortho and para; aryl ketone: meta, no Friedel-Crafts; aryl sulfonic acid: meta, no Friedel-Crafts; nitroarene: meta, no Friedel-Crafts; phenol: ortho and para, no Friedel-Crafts.
- Declared ends: alpha-halo carbonyl, azo compound, thiol or sulfide, vicinal dihalide. Declared starts: conjugated diene, pyrrole or pyridine.

<!-- facts:end -->

## 4. The design

### 4.1 Three levels, one screen

A map of this size (section 3) cannot be read on a phone. So the web opens small and grows on demand (progressive disclosure; Hick's law: fewer choices on screen, faster choice).

| Level | Shows | How the student gets there |
|---|---|---|
| Regions | Eight rounded areas on a ring, so no line runs through a region: hydrocarbons, halides and organometallics, alcohols ethers and epoxides, the aromatic ring, aldehydes and ketones, acids and derivatives, alpha-carbon products, amines. Thick lines between regions, the busiest with a count. Sketch: `reaction-web-phone.svg` | Opening the web |
| Groups | The functional groups of one region as nodes, with the neighboring regions' groups it connects to as dashed "doors" at the rim, and edges between them. Sketch: `reaction-web-phone-groups.svg` | Tap a region, or pinch out |
| One group | The reaction-wheel view: one group in the center, every reaction out of it and into it around it | Tap a node |

The third level is the wheel that already exists for aldehydes and ketones, so the web is the way between wheels and not a second copy of them.

### 4.2 Nodes

- A node is a functional group drawn as a small skeletal structure with R, and its name under it. Never a formula (owner rule, "draw structures, not formulas"). The drawing comes from RDKit at build time from a hand-kept example per group.
- Node size follows degree, so ketone and alcohol read as hubs before a word is read (preattentive size).
- Nodes of one region share a tint and sit together (Gestalt similarity and proximity). Positions are fixed and computed once at build time, so the map looks the same every visit and the student can learn where things are (spatial memory; recognition over recall).
- Intermediates (carbocation, enolate) are in the data because some rows start or end there. They are hidden at the first two levels.

### 4.3 Edges

- One edge per reaction, with an arrowhead. Reversible pairs (acetal formation and hydrolysis, imine formation and hydrolysis, sulfonation) are drawn as one line with two heads and open a card with both directions, because the outline wants each direction authored on its own.
- Parallel edges between the same two groups are drawn as one line with a count chip ("5"). Tapping it lists the five. Otherwise alcohol to alkyl halide alone would be five overlapping curves.
- Colour is the mechanism class, with a dash pattern as the second cue so colour is never the only signal: substitution solid, addition long dash, elimination dotted, redox double line, rearrangement and pericyclic wavy. Five families, not eleven: reduction, oxidation and redox share one; addition and addition-elimination share one; acid-base edges are thin and grey.
- Edges that form a C-C bond carry a small "C-C" mark (Iverson and Klein both single these out). The flag is `forms_cc_bond` on every edge; RDKit works it out from the template, so nobody types it. It includes rearrangements (pinacol), where a C-C bond forms without adding carbons; the generator can leave those unmarked by checking `class`.
- An edge drawn from a parent group (alkyl halide) also serves its children (benzylic halide). At the group level the child node shows a thin "is a kind of" tie to its parent instead of a copy of every edge.
- The label on a line is the reagent as the exam writes it ("PCC", "1. LiAlH4  2. H3O+"), shown at the group level only when zoomed in enough to read.

### 4.4 Tapping an edge

A sheet rises from the bottom (the app's rule: controls are anchored at the bottom; a bottom sheet keeps the thumb's reach short, Fitts's law). `reaction-web-phone-groups.svg` shows it at 390 px. On it:

1. The reaction's name and the edge's own reagent line (`edges[].reagents`, never the row's line: a two-stage row's edge shows only its own stage).
2. The edge's own example, before and after, as skeletal structures. Where `equation_kind` says the example lists the main product only, by-products are simply not drawn.
3. One line of regiochemistry, stereochemistry or substrate where there is any: "Markovnikov" (`regiochemistry.rule`), "anti", "works on a primary alcohol only" (`needs.substrate_carbon`), and "both mirror images form" when `stereo.racemic` is true.
4. The main button. The edge's `opens` list is built by the catalogue, exact targets first, and every id in it was looked up in `src/game` by the build. Each entry carries `exact` and `shows` (the target's own title in the code):

| The best entry is | Button | Opens |
|---|---|---|
| A sandbox mechanism, `exact` | **Push the arrows** | `#/app/sandbox/mechanism/<id>` |
| A trainer sequence or a wheel path, `exact` | **Push the arrows** | `#/app/trainer?reaction=<id>`, or `#/app/cards/wheel/<group>/<id>` with the group already filled in by the build |
| Arrows for a neighbor only (`exact` false) | **Push the arrows for a related reaction**, with one line under it from `instead_shows` ("this is SN1 on the same cation") | the neighbor |
| A drill only | **Predict the product** | `#/app/cards/drill/u<unit>` |
| Nothing | greyed, "No arrows yet" | nothing; the card still shows the reaction and product |

   How many edges fall in each line is in section 3. An `exact` trainer entry also carries `covers`: whether the sequence shows every step or only some (many trainer screens are one step of a longer mechanism), so the card can say "first step only".
   Back returns to the web with the same edge selected. The trainer and the wheel are older screens than the sandbox mechanism page; when the trainer design's generator replaces them, only the `opens` list changes.
5. Rows of kind `N` (hydrogenation, Clemmensen) say why there are no arrows in one line, as the wheel does for Clemmensen. A variant edge (alkyl halide to alcohol) has an empty list on purpose: the row's trainer shows cyanide, not hydroxide, so the sheet offers "See the same steps with cyanide" and opens the row's main edge.
6. Where the row has `no_reaction_cases`, a "Does not work on" line lists them ("a tertiary alcohol: no reaction").
7. Near-miss pairs from the outline (PCC against Jones, RMgX against R2CuLi, epoxide under acid against base) show a "Compare" chip that opens the sibling edge.

Every press acknowledges itself before any work happens (rulebook, "Every control acknowledges the press"): the edge thickens and the sheet starts to move in the same frame.

### 4.5 Finding a route

Tap a start group, then a target group. The web dims everything except the cheapest routes between them, up to three, each listed in the sheet as steps with its reagent and its own example drawn. Sketch: `reaction-web-phone-route.svg`.

**Substrate rules.** A path of group names is not enough: acid hydration then Jones reads "alkene, alcohol, carboxylic acid" and does not run, because Markovnikov hydration gives a secondary or tertiary alcohol and Jones takes only a primary alcohol to the acid. So edges carry two tags, and the finder honors them:

| Tag | What it says | How the build gets it |
|---|---|---|
| `needs.substrate_carbon` | The classes of carbon the reaction accepts: methyl, primary, secondary, tertiary | The edge's rule is run on one substrate of each class; the classes on which it fires are the ones it accepts. The rule's guard is the chemistry (no SN2 at a tertiary carbon; PCC and Jones need a C-H on the carbinol carbon) |
| `gives.product_carbon` | The classes the product's carbon can be | Read off the edge's derived example and the row's other derived examples (hydroboration has a terminal alkene among them, so it can give a primary alcohol; acid hydration cannot) |
| `regiochemistry.rule` | Markovnikov or anti-Markovnikov | The rule is run on 1-hexene and the carbon that took the new group is read off the product |

The search state is the group plus the classes its carbon can still be. A substitution keeps the carbon, so the classes carry through (a tertiary alcohol gives a tertiary halide, which then cannot do SN2). An edge whose `needs` no longer overlaps is not taken. The sheet prints what the route asks of the starting material: "the alcohol must be primary".

The cost of a route is the sum of its edges' `route_cost`. Every edge costs 1, plus:

| Extra | For | Why (shown to the student on the step) |
|---|---|---|
| 1.5 | Benzyne (4.2) | needs NaNH2 and gives mixtures on a substituted ring |
| 1.0 | Pyrrole and pyridine EAS (3.8) | forcing or special conditions |
| 0.5 | Radical halogenation of an alkane (0.13), Birch (3.14) | unselective, or dissolving metal |
| 1.0 | Any edge whose row has an `outcome` dispute | the product itself is in question |
| 0.25 | Any edge whose row has an `arrows` dispute | |

A node may step to its parent at no cost (a benzylic halide can take an alkyl halide's edge).

The build runs these as tests and fails if one is wrong: alkene to carboxylic acid is hydroboration then Jones (0.12, 5.10); alcohol to nitrile goes through a primary or secondary halide (5.2, 5.3, 5.4 or 5.5, then cyanide) or through the tosylate (5.6, X.12); arene to aniline is nitration then reduction (3.3, 3.9); tosylate to nitrile is X.12; benzylic halide to nitrile is one SN2 step through the parent link; aldehyde to alkane is the two stages of 7.21. It also proves four orders of steps are refused: 0.8 then 5.10, 0.8 then 5.9, and 5.1 then either cyanide row (`routes_refused`). The weights are a first guess. The outline's measured exam weights are the better source once each edge is tagged with its topic's weight (the topic id is already on every row).

**Routes on a ring.** Aromatic synthesis is about the order of steps, and a path of group names cannot hold it: "meta-bromoaniline" is not a group. Two things carry it:

- Every ring node (nitroarene, aryl halide, aryl ketone, aniline, phenol, aryl ether, alkylbenzene, sulfonic acid) is a kind of arene, so it can take the arene's substitution edges. Each carries a `ring` tag: where the next group goes (ortho and para, or meta), whether the ring is activated, and whether Friedel-Crafts still runs. The tag is worked out by running the nitration and acylation rules on the node's own probe molecule. A ring node may use an arene edge only if that edge's rule fires on its probe, so Friedel-Crafts on a nitroarene is not offered.
- The ring planner works on molecules, not groups. `ring_routes` in the JSON lists every substituted benzene the catalogue's rules reach from benzene in three steps, each with its order of steps. The build tests three: 3-bromoaniline is nitrate, brominate, reduce, and the other order gives the para isomer; 1-bromo-3-ethylbenzene is acylate, brominate, Clemmensen; 4-bromoacetophenone is brominate, then acylate. On the web, tapping two ring nodes opens "Plan on a ring": pick the two groups and their positions, and the card shows the order from this table, with the order that fails beside it.

Limits, stated to the student in plain words on the sheet:

- It works on groups and on the class of one carbon. It does not know the rest of the skeleton, so it cannot tell that a Grignard adds carbons or that a second group elsewhere would react too. Each step's card says what the substrate must be.
- The ring planner follows an ortho/para director through its para product only (the ortho product forms beside it; see D29 in the catalogue), and it stops at rings with two substituents, because a third position is decided by two groups at once.
- It is a map for study, not an answer checker. The outline says mechanism is forbidden in a synthesis answer and that the main failure is order of operations.

### 4.6 What the student has reached

By default the web shows the groups and edges of units the student has opened, with the rest as faint outlines. A toggle shows everything. This keeps a new student's first map to the Orgo I spine (alkane, alkyl halide, alkene, alcohol) and lets it grow, which is how Iverson tells students to build theirs: add each reaction after the lecture.

### 4.7 Disputed and unchecked edges

An edge whose `dispute_level` is `outcome` or `arrows` is not hidden, but its Push the arrows button stays off until the owner or the chemist has signed the mechanism (trainer design, `review: "unsure"`). The card says "Being checked". `convention` and `research` disputes do not turn the button off. Dispute level is separate from app status, so an edge can be built and still be held back (how many are, and how many of those already open arrows somewhere in the app, is in section 3). This is where Blueberry can be more careful than the maps it is compared with: none of them marks an arrow that textbooks draw two ways.

### 4.8 Without the picture

- A list view of the same data: pick a group, see "makes" and "made from" as two lists. It is the screen-reader path and the fallback on a very small phone.
- Keyboard: arrow keys move between neighboring nodes, Enter opens, Escape closes the sheet.
- Reduced motion: no pan or zoom animation; levels switch as stills.

## 5. How it is built (proposed)

Nothing here adds a dependency. The page is plain SVG, as `SandboxModel3D.tsx` and the reaction wheel are.

| Piece | Where | Notes |
|---|---|---|
| Generator | `scripts/gen_reaction_web.py` | Reads `reaction-catalogue.json`. Draws each node's structure with RDKit. Lays the nodes out once (regions on a fixed ring, groups inside by a seeded spring layout, then hand nudges kept in a small overrides table). Writes the file below. Fails if an edge names a mechanism id that does not exist |
| Data | `src/game/sandbox/reactionWeb.generated.ts` | Nodes with x, y, size, SVG path of the structure; edges with class, label, mechanism ids, status |
| Model | `src/game/sandbox/reactionWebModel.ts` | Pure functions: `edgesBetween(a, b)`, `routes(from, to, max)`, `visibleFor(unitsOpened)`. No chemistry |
| Screen | `src/game/sandbox/ReactionWeb.tsx`, `reactionWeb.css` | The three levels and the sheet |
| Route | `#/app/sandbox/web` and `#/app/sandbox/web/<group>` | One additive line in `routes.ts`; a link beside "Push arrows" on the sandbox page |
| Tests | `reactionWebModel.test.ts` | Every edge's groups exist; every `opens` href resolves to a real trainer, wheel or mechanism id and holds no placeholder; the route checks in the JSON's `route_checks` come back the same from the TypeScript model and every entry of `routes_refused` is refused; a child node reaches its parent's edges; a nitroarene is not offered Friedel-Crafts; no node sits on another and no label leaves its node; the list view shows every edge the picture does |

The catalogue stays the single source. An edge appears on the web when its row is in the JSON; its button turns on when `gen_mechanisms.py` has written a mechanism for it.

## 6. Phases

| Phase | What ships | Depends on |
|---|---|---|
| 0 | This design reviewed and answered | Owner |
| 1 | List view only, from the JSON, with the edge sheet and the Push the arrows link for the four built families | Nothing new |
| 2 | The picture at the group level for Unit 0 (about ten nodes), fixed layout | Phase 1 |
| 3 | Regions, zoom, the whole map, "what I have reached" | Phase 2; node drawings |
| 4 | Route finding, with edge weights | Exam weights per edge; owner's call on wording |
| 5 | Classroom use: a teacher assigns a path through the web | `classrooms.md` |

## 7. What this design does not do

- It does not compute products for a molecule the student drew. That is the sandbox's reaction mode and stays there.
- It does not grade a synthesis answer.
- It does not show transition states, or reactions outside the catalogue.
- It does not call a model. Everything on the sheet is data.

## 8. Risks

| Risk | Why it matters | What limits it |
|---|---|---|
| The map is too dense to read | The edge count in section 3 | Three levels, bundled parallel edges, only reached units shown |
| A route that is legal on the map is wrong for the molecule | Group-level paths ignore skeleton and selectivity | Edges carry `needs` and `gives` and the finder honors them (section 4.5); the build proves the known wrong routes are refused. Route finding is still phase 4 and worded as a study map |
| An edge teaches a mechanism the course draws differently | The open disputes (count in section 3) | Disputed edges keep their trainer button off until signed |
| The node set is too fine | Many of the nodes are kinds of arene | Nodes can be merged in the generator's table without touching the catalogue; see question 2 |

## 9. HCI notes

- Recognition over recall (Nielsen): the student picks a reagent off a line instead of recalling a list.
- Progressive disclosure and Hick's law: eight regions first, never the whole map.
- Gestalt proximity and similarity: regions group nodes; one colour and dash per mechanism class.
- Fitts's law: nodes are at least 44 px, the sheet's main button is at the bottom edge.
- Information scent: the count on a bundled edge tells the student there is more behind the tap.
- Consistency: the third level is the existing wheel, and the edge opens the existing trainer.

## 10. Questions for the owner

1. Is the web a tab of the Sandbox (recommended: yes, beside "Push arrows"), or its own destination?
2. Should the aromatic nodes show as one "benzene ring" node that opens into its own small map (recommended), or all on the main map?
3. Route finding: wanted for the first release, or later (recommended: later, phase 4, after edge weights)?
4. Should a disputed edge be visible with its button off (recommended), or hidden until signed?
5. Is the web free, or part of Pro? The trainer design leaves the same question open for mechanisms beyond SN1, SN2, E1 and E2.
6. May an edge open the older trainer and wheel screens until the sandbox mechanism page covers them (recommended: yes; section 3 says how many edges that turns on)? And where only a neighbor reaction is built, may the button open it under the label "a related reaction" (recommended: yes, with the one line that says how it differs)?
7. Are the route weights in section 4.5 acceptable as a start, or should route finding wait for the outline's exam weights (recommended: start with these, they are in one table and tested)?
8. The ring planner follows the para product of an ortho/para director. Is that the course's convention, given that toluene gives more ortho on nitration (recommended: keep para in routes, show both in predict-the-product; D29 in the catalogue)?

## 11. Review state

- Two critic reviews (rounds 1 and 2 of the gauntlet) have been answered. Their reports are in `grignard/reports/gauntlet-dec21/catalogue/round1` and `round2`.
- No Goldfish review has been run. `DESIGN-FIRST.md` requires one before any build: `/egm:egm-review documentation/designs/reaction-web.md`. The builder that wrote this draft cannot start one.
- The sketches are generated, not designed: they show layout, content and wording, and prove the data can draw the screen. They are not the visual design.
