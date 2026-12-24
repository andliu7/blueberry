# Sandbox scan: a picture of molecules, then react them

Status, 24 Dec 2026, after fix round 2: the screen and the no-AI reaction engine are built and tested.
Round 2's eleven chemistry errors are fixed, one test each; what else changed is under "Fix round 2" below.
The photo reader is written as files and is **not deployed**; its migration is **not applied**.
Nothing is committed. Owner's steps to turn the reader on are at the end.

Where you see it: `#/app/sandbox/scan` ("Scan" in the Sandbox header).
With molecules on the link: `#/app/sandbox/scan?m=CCC(C)Br;[C-]%23N`. With a named condition too: `?m=CCCCO&r=pcc`.

The bar is Photomath's capture-and-confirm flow
(`grignard/reports/gauntlet-dec21/scan/BAR.md`). The difference this page has to
earn: three honest results where Photomath has two, and nothing invented.

## What the owner decided (17-18 Dec), and where each decision lives

| Decision | Where |
|---|---|
| A vision model on the server reads the photo, through an Edge Function | `supabase/functions/scan-molecules/index.ts` (not deployed) |
| RDKit validates what the model returns | `reader.ts` `acceptRead`, in the browser, with RDKit's web build |
| The student confirms or fixes each molecule | `ScanMode.tsx`, the confirm step and the board sheet |
| Guests must sign in to scan | the function answers `not-signed-in`; the page says "Sign in to scan a picture" |
| Free: 3 to start, +3 a month, unused roll over, capped at 9. Pro: a high cap | `supabase/migrations/20261222120000_scan_usage.sql`, `scan_spend` |
| The quota is enforced on the server; the student can only read it | RLS select-own, no write grant, functions callable by `service_role` only |
| A scan that reads nothing is not counted | `scan_refund`, called by the function with the id of the scan it spent. At most 5 given back in 24 hours, then the reader stops for the day |
| Photos are deleted after reading | the function never stores the picture: no storage call, no table column, no log line |
| Teachers can turn scanning off during an exam | table `scan_pause` (staff write a time window), read by the function before a scan is spent; it covers every student until Classrooms adds classes |
| A computer has no camera flow and gets a file upload | the same screen; "Take a picture" shows only on a touch device |

## The flow

Three steps on one page. Each step asks one thing.

1. **Start.** "What do you want to react". Take a picture (phone or tablet), Choose an image, or Draw the molecules. If the tab already holds molecules, the third button reads "Back to your molecules".
2. **Confirm.** "Are these your molecules". The picture stays on screen: beside the molecules on a wide screen, above them on a phone, and it stays while a molecule is drawn from it (beside the board on a wide screen, in a strip pinned above the board on a phone). It zooms from 100% to 400% and scrolls. Each molecule is a skeletal drawing with Fix and Remove. Add a molecule opens the board empty. Add a reagent opens a short list (60 reagents in seven groups) for what students write but cannot sensibly draw. Nothing reacts until React these is pressed.
3. **Result.** One of three, below. If more than one reading fits, or the one reading needs something the student did not give, the page first asks "Which conditions". It never picks.

While the reader is not deployed, step 1 says so in one line, the picture never leaves the device, and the student draws each molecule from it. That path is also the permanent no-camera path, the way Photomath's keyboard is.

### Reagents, the way students write them

Everything that comes in (the reader, the link, the board, the reagent list) goes through one door, `prepare` in `react.ts`:

- A counter-ion is dropped: Na+, K+, Li+. `[Na+].[OH-]` is hydroxide.
- A metal drawn bonded to O, S, N or a cyanide carbon is read as the salt: Na-O-H is hydroxide, K-C#N is cyanide. An organolithium keeps its lithium.
- A reagent that is a condition, not a reactant, becomes a named condition: NaBH4 drawn as its anion, LiAlH4, ozone, H2, PCC.

The reagent list has two kinds of entry. One kind is a molecule (NaOH, HBr, CH3MgBr, mCPBA): it joins the molecules and is drawn. The other kind is a condition (PCC, NaBH4, heat, peroxide): it is a label, and it picks between reactions.

### An answer or a question

A reading is shown as the answer only when the student's own input settles it:

- nothing was added by the rule (water as the OH source of a hydroboration does not count), and
- the reaction's named condition was given (PCC, peroxide, NaBH3CN), or it needs none and the student gave at least two molecules with no co-reactant left out.

Otherwise the page asks "Which conditions", even with one choice, and every such list ends with "None of these", which is a "Not in our database yet" that is saved as a request. So 3-methyl-1-butene with HBr asks between plain HBr (both the shifted and the unshifted bromide, labeled) and HBr with peroxide; ammonia with acetone asks about NaBH3CN; a lone alcohol asks. Propene with Br2 is an answer: the halohydrin needs water, and the student can add water.

When a rule fits but must not run (below), the line that says why is shown above the question, or as the line under "Not in our database yet" when nothing else fits.

### The three results

| Result | When | What the student sees |
|---|---|---|
| The product | the student's input settles one reading and every check below passes | reactants, an arrow, the product drawn; the reaction's name; "With" and the reagent line; any reagent the app supplied, drawn and tagged "added"; a link named for what it opens ("Practice the arrows" for a trainer, mechanism or wheel path; "Practice this reaction" for a product drill) |
| No reaction | the conditions are one of the catalogue's derived no-reaction cases, and the molecule is in that case's class | "No reaction", the reagent line, and one sentence of why |
| Not in our database yet | everything else | one plain line of why, and "Saved to your requests on this device". "Your requests" opens the list: each request drawn, with Open and Remove |

Extra lines appear only when true: the two notes on substitution against elimination at a secondary carbon; "Wedges, dashes and cis or trans are not worked out for this reaction, so every molecule is drawn flat"; "The wedges on the product are worked out from the ones you drew"; "Textbooks disagree on this one"; "Our list gives more than one product here and does not rank them".

### Going back

Each step is an entry in the browser's history, and so is an open sheet and a picked reading. Back (the browser's or Android's) closes the sheet, or returns from a picked reading to the question, or from the result to the molecules, or from the molecules to the start. "Back to the choices" does the same from the result. Remove and Start over show "Undo" until the next change. The molecules in hand are kept for the tab's lifetime (`sessionStorage`), so leaving the page does not lose them.

## How a product is derived (no AI, nothing recalled)

`scripts/gen_scan_templates.py` writes `src/game/sandbox/scan/scanTemplates.generated.ts` from two inputs:

- `documentation/designs/reaction-catalogue.json` (and the catalogue build's ordered rule lists): 234 rule uses.
- `scripts/scan_overlay.py`, what the scan adds: 230 more uses, of which 208 are more examples for the catalogue's own rules and 22 are for 13 new rules (11 reactions the catalogue does not have).

464 uses over 184 rules, 170 reactions. Each rule is RDKit reaction SMARTS. Every use was run on its example by RDKit in Python. For a catalogue use the product must equal the catalogue's. For an overlay example the product is never typed: the script stores what RDKit gives, and drops the example if the rule gives nothing or two things. For a new rule the product is typed and RDKit must reproduce it, the way the catalogue's own rows work.

In the browser `react.ts` runs the same rules with RDKit's web build (`public/rdkit/`, loaded on demand). A product is shown only if all of these hold:

1. **Every molecule is used.** Each of the student's molecules fills a slot of the rule, or is a co-reactant the reaction lists, or is of the base class the reaction accepts (E2 takes hydroxide, methoxide or ethoxide; its bulky-base form takes tert-butoxide). A molecule left over means conditions the catalogue does not have.
2. **An empty slot is a named reagent.** A slot the student left empty is filled only with the one small reagent the rule's examples feed there. It is drawn and tagged "added", and the reading is then a question, never an answer.
3. **The same kind of molecule as a checked example.** A molecule takes a slot only if it carries exactly the functional groups of an example checked there. The groups are the catalogue's 57 plus 11 the scan adds (alkyne, nitroalkane, allene, alkyl fluoride, vinyl halide, three-membered ring, thiol, peroxide, geminal dihalide, hetero-substituted alkene, any unusual atom), so a molecule with one of those is never taken for a plain one.
4. **One place to react.** A molecule holding the reaction's starting group more often than the example does is refused.
5. **One product.** A rule is an ordered list of SMARTS; the first that gives anything wins (the order is the regiochemistry). Two different products, or loose pieces from a rule that is not a cleavage, and nothing is shown.
6. **The reaction's own limits** (`scan_overlay.py`, NEEDS and GUARDS).
   - Not offered at all: E1 on anything but a tertiary halide; E2 with a small base on a primary halide; SN2 with tert-butoxide; "Grignard addition" for an organolithium and the reverse; the cyclic-diene Diels-Alder row for an open diene.
   - Refused with a line: SN2 at a neopentyl carbon ("strongly disfavored", and the rearrangement path is named as missing, as `CHEMISTRY-CORRECTNESS.md` asks); substitution at a three-membered ring carbon; SN1, E1 or dehydration at a bridgehead; any elimination whose alkene would break Bredt's rule (RDKit's bridgehead count decides bridged against merely fused); E2 on a ring whose next ring carbon is substituted (the anti hydrogen depends on wedges the rule does not read); Friedel-Crafts with a neopentyl-type chloride (a methyl shift the rules do not model).

Shifts. HX on an alkene next to a branch gives the shifted and the unshifted halide side by side, labeled "after a hydride shift", "after a methyl shift", "no shift", for HCl, HBr and HI. Friedel-Crafts with a primary chloride that can shift a hydride shows both products the same way. Neither is ranked.

Lines. The reagent line a student reads comes from the overlay where the catalogue's line was an authoring note or named a molecule the student did not give. `{1|HX}` in a line is replaced by the reagent name of the student's own molecule in that slot (HBr, NaOCH3). A test fails if any line contains "see", "this example", a dispute number or "for nitro".

### Stereo

The rules run on molecules with wedges dropped; that decides the product. Then, for the few rules that work wedges out, the same reaction is run again with wedges kept, and its product is drawn only if it is the same molecule the flat rule gave:

- SN2 inverts (cyanide, hydroxide and alkoxide, azide, amines, iodide, PBr3, SOCl2 with pyridine, Appel). The generator writes the inverting form of each rule and stops unless (R)-2-bromobutane with cyanide gives the catalogue's own (S) product.
- Tosylate, mesylate and triflate formation keep the center (the O-S bond forms).
- Lindlar gives the cis alkene, sodium in ammonia the trans (open chains and rings of ten or more only; an alkyne in a ring of 5 to 9 atoms is refused), Br2 on an alkyne the trans dibromide.
- The Williamson ether synthesis keeps the alcohol's center (the C-O bond is not broken).

The product is laid out like the biggest molecule that went in (RDKit's maximum common substructure, then `generate_aligned_coords`), so an SN2 inversion shows as the wedge flipping on the same skeleton. If that fails the product keeps RDKit's own layout.

Everything else is drawn flat. When the product has a center or double bond left undrawn, the molecules that went in are drawn flat as well, so a wedge never sits beside a flat product, and one line says so. Anti addition of Br2, syn additions and E2 geometry are not worked out (Not built).

"No reaction" comes only from the catalogue's `no_reaction_cases` that are marked derived and whose text says "no reaction". Each needs a class (one SMARTS, written in the generator, checked against the catalogue's own molecule): a ring with one strong electron-withdrawing group for Friedel-Crafts, a tertiary alcohol for the three oxidations, a tertiary amine for imine formation. Six rules in all.

### Why the generator also reads the catalogue build's `templates.py`

The catalogue JSON stores, for each row, only the one SMARTS that fired on that row's example. A rule is an ordered list, and running one SMARTS without those before it gives a confident wrong product on another molecule. So the generator takes the full list from `grignard/reports/gauntlet-dec21/catalogue/templates.py` and stops if any SMARTS the catalogue says fired is missing from the list it names (QUESTIONS.md Q2).

### How it is held to account

`src/game/test/sandboxScanReact.test.ts`, 55 tests, on the very RDKit files the browser fetches (round 2 added "round 2's chemistry errors stay fixed", 11 tests, and "round 2's gaps", 11 tests):

- 5,682 rule-on-molecule runs made with Python RDKit, repeated in the web build: same products, every one.
- All 516 examples through the whole engine: each gives its product.
- 13 stereo checks made in Python, repeated in the web build.
- All 6 no-reaction cases, and molecules that must never get "no reaction".
- One test for each of round 1's eleven chemistry errors, by the critic's own molecules.
- Reagents as students write them (salts, drawn NaBH4, named conditions), 18 staple reactions round 1 found missing, the ring E2 refusal, the too-many line.

`src/game/test/sandboxScanFlow.test.ts`, 24 tests: the reader's replies, RDKit gating the confirm screen, salts and drawn conditions at the door, the request list, the page's promises (photo beside the board, zoom, link names, the way out, undo, back), and the server files read as text.

Outside the tests: the critic's 338 molecule sets, rerun on this build (`reports/gauntlet-dec21/scan/tools/fix1/out1.json`, `out2.json`). 142 products, 98 questions, 5 "No reaction", 93 "Not in our database yet" (133 in round 1). 61 sets that were unknown now answer or ask. 13 sets that showed a product in round 1 are now refused, all on purpose (neopentyl, cyclopropyl, bridgehead, alkyne or nitro bystanders, a primary or secondary halide in plain water).

## Fix round 2 (24 Dec)

The critic's round 2 review (`grignard/reports/gauntlet-dec21/scan/round2/REVIEW.md`, 6/10) found eleven confident wrong products. Each is fixed and has a test in "round 2's chemistry errors stay fixed":

1. A tert-butyl or secondary benzylic methyl ether with HX cleaves by SN1 at that carbon: the alkyl halide and the other alcohol, both drawn (rule `scan_ether_cleavage_sn1` under X.17). The SN2-at-methyl rules no longer run on those ethers.
2. Acid dehydration is refused on a primary alcohol, with a line that says why. No E1 title over a primary alcohol.
3. A carbocation on or next to a four-membered ring is refused (ring expansion is not modeled): acid dehydration, ROH + HX, SN1, E1, HX on an alkene and acid hydration.
4. Benzyne needs an aromatic H next to the C-X.
5. Claisen and Dieckmann take an alkoxide only, and it must match the ester's alkoxy group (a mismatch is refused with a line). The line names the base the student drew (NaOCH3 for methyl esters). A product with no H between the carbonyls is refused. Without a base drawn the page asks.
6. The malonic, acetoacetic, enolate, Stork and Williamson alkylations refuse a tertiary halide (the SN2 guard).
7. Fischer esterification refuses a tertiary alcohol (chemist to confirm, Q16).
8. NBS shows both allylic products, unranked ("Br where the H was", "double bond moved").
9. Na/NH3 to the trans alkene is refused for an alkyne in a ring of 5 to 9 atoms (cutoff for a chemist, Q16).
10. The quaternary ammonium stage is titled "Exhaustive methylation (the first stage of a Hofmann elimination)".
11. HBr, like HI, cleaves a methyl ether into both pieces. "Excess HX" is read only when the acid is drawn twice, so one HX is one equivalent.

The other gaps, in the review's order:

- Conditions the student did not give. The malonic and acetoacetic answers stop at the alkylated ester (S.15, S.16) unless H3O+ and heat are named. The Lewis acid now decides ring bromination or chlorination over the benzylic radical (toluene + Br2 asks; with FeBr3 it is ring substitution, with light it is benzylic). Heat is required, not assumed, for acid dehydration, acid ester hydrolysis, amide and nitrile hydrolysis (the NEED table).
- Questions that miss the real answer. Grignard + water is protonation (S.14); amide + NaOH offers basic hydrolysis. When every reading leaves a drawn molecule as a mere workup, or (two or more molecules drawn) every reading brings in yet another molecule, the page says "Not in our database yet" instead of asking (`idle`, `adds`).
- Drawing the base the line names. Pyridine drawn beside SOCl2, PBr3, a sulfonyl chloride or an acyl chloride stands beside the reaction. SOCl2 with no pyridine at all now asks (dispute D4).
- Coverage. New: benzylic X2 with light, anti-Markovnikov HBr on a trisubstituted alkene, aryl methyl ether and symmetric primary ether cleavage, aniline + Br2, epoxide + LiAlH4, NaBH4 on a keto ester or nitro ketone (NaBH4 only), more haloform, reductive amination, Gabriel and Wittig examples, propene + H3O+ (water supplied), Lindlar on enynes and diphenylacetylene.
- Stereo. Williamson keeps the center. Anti and syn additions, epoxide opening and the endo Diels-Alder are still flat (Not built); the X.9 title no longer says "endo".
- SN2 layout: aligned to the reactant (above).
- "Textbooks disagree" is gone. Where a catalogue dispute applies, one line says what the books differ on (DISPUTE_LINES in the overlay). D2 (SN2 against E2) is not shown as a line, because the note beside the product already says it, and only for a secondary carbon with a strong base.
- Reason lines. A group is counted once per atom it starts on, so trimethylamine is one amine and its methylation is answered. The more-than-one-site line now says the rule does not say which one reacts, or whether they all do.
- Leftover products. Saponification and acid ester hydrolysis show the alcohol too; basic amide hydrolysis shows ammonia. Pieces that form together say "These form together" instead of "more than one product, not ranked". The mirror-image dispute (D1) is shown only when the product has a stereocenter.
- The reagent list has a filter field at the top ("oxid" finds every oxidant).

Measured on the critic's own sets (`reports/gauntlet-dec21/scan/tools/fix2/`, `base*.json` before, `new*.json` after, same engine harness): `cases3` (341 sets) went from 172 products, 20 questions, 1 none, 148 unknown to 175, 22, 1, 143. Many sets moved from a confident product to a question or a refusal on purpose (the eleven errors and the conditions gap); the rest of the change is new coverage. Coverage is still the main gap.

## Data and security

| Thing | Where | Who can do what |
|---|---|---|
| Requests ("not in our database yet") | this browser, `localStorage` key `blueberry.scan.requests.v1`, newest 50, shown under "Your requests" | nobody else sees them; nothing is sent |
| The molecules in hand | this tab, `sessionStorage` key `blueberry.scan.draft.v1` | gone when the tab closes |
| `public.scan_quota` (balance, last top-up) | migration, not applied | student: select own row. No insert, update or delete grant or policy. `service_role`: select, insert, update |
| `public.scan_usage` (when, outcome, counted) | migration, not applied | same. Holds no picture and no SMILES |
| `public.scan_pause` (the exam switch: a time window) | migration, not applied | staff (`is_staff()`): select, insert, delete. Students: nothing. `service_role`: select |
| `scan_spend`, `scan_refund` | migration, not applied | `security definer`, `search_path` empty, execute revoked from `public`, `anon`, `authenticated`; granted to `service_role` only |
| The model key | `ANTHROPIC_API_KEY`, a Supabase function secret | server only; never in a `VITE_` variable |
| `VITE_SCAN_READER=on` | build-time switch | not a secret; it only tells the page the function exists |

The money check is `scan_spend`: one transaction, a row lock (`for update`), so two requests cannot both spend the last scan. It returns the id of the usage row it wrote, and `scan_refund` gives back that row and no other, once, so two requests at the same moment cannot refund each other's scan. A scan that read nothing is given back, but `scan_spend` counts the scans given back in the last 24 hours and refuses at 5 (reason `misses`; the page says scanning is paused until tomorrow), so blank pictures are not free model calls. The function reads `scan_pause` before spending; if that read fails it answers "blocked", because an exam switch that fails open is not a switch. The Edge Function reads the caller from the verified token, never from the request body. Attack file: `supabase/rls-tests/scan_usage.sql` (not run).

The model request was checked field by field against the SDK's documentation on 22 Dec 2026: model id `claude-opus-5-5`, the base64 image block, `output_config.effort` and `output_config.format` (JSON schema), the fallback beta header with `fallbacks: "default"`, and reading `stop_reason` before the content. That is a reading, not a run.

## Budgets

| Cost | Size | When it is paid |
|---|---|---|
| The scan page's own code and the rule data | about 404 KB of generated rule data before minify and gzip (147 KB in round 1; the overlay's examples and guards) | when Scan is opened (lazy chunk; not on `#/app` cold load) |
| RDKit web build | 7.5 MB file, about 2.4 MB over the wire | when the first molecule needs drawing or reacting. Plain files in `public/rdkit/`, not in the bundle, not in `package.json` |
| The drawing board (Ketcher) | about 7 MB over the wire | when a molecule is added or fixed |
| One photo read | one model call, about 2 to 5 cents (estimate, not measured) | only with the reader on, only on a counted scan |
| One reaction | no network, no model | about 0.15 s per press in Node on this machine (338 sets in 50 s); not measured on a phone |

`documentation/CHEMISTRY-CORRECTNESS.md` says not to add RDKit's WASM to the client. This page does load it, on demand and outside the bundle, because the owner's decision for this feature is that RDKit validates and reacts in the browser. The two documents disagree; QUESTIONS.md Q1 asks the owner to settle it.

## Files

Built:
- `scripts/gen_scan_templates.py` (rerun after the catalogue or the overlay changes; `--check` fails when the output is stale) and `scripts/scan_overlay.py` (guards, needs, student lines, reagents, more examples, new rules, stereo)
- `src/game/sandbox/scan/`: `ScanMode.tsx`, `scan.css`, `react.ts` (engine), `rdkit.ts` (loader), `reader.ts` (reader client and RDKit gate), `requests.ts`, `surface.ts` and `BoardSurface.tsx` (the board, behind an interface), `types.ts`, `scanTemplates.generated.ts`
- `public/rdkit/` (RDKit 2026.09.3, copied from the npm package)
- `src/game/test/`: `sandboxScanReact.test.ts`, `sandboxScanFlow.test.ts`, `sandboxScanChem.ts`, `sandboxScanCases.generated.json`
- Small additive edits (round 0, unchanged since): `src/game/app/routes.ts` ("scan" mode), `src/game/sandbox/SandboxPage.tsx` (header link and lazy mount), `src/game/beats/draw/DrawEditor.tsx` (an optional `smiles` on its reader)

Files only, not deployed and not applied:
- `supabase/functions/scan-molecules/index.ts`
- `supabase/migrations/20261222120000_scan_usage.sql`
- `supabase/rls-tests/scan_usage.sql`

## Not built

- **The reader has never run.** The function has not been called against the live model or database. Reading accuracy on real handwriting is unknown.
- **A teacher's screen for the exam switch.** The table and the server check exist; today a pause is one SQL insert by staff. The no-AI "React these" runs in the browser and cannot be switched off from a server; during an exam it would need the class's exam mode to hide the Sandbox (a Classrooms decision, Q9).
- **A scan balance on screen** before scanning ("2 scans left"). The page shows what is left after each read.
- **Requests on the server.** They are a visible list on the device; nothing reaches the owner until there is a table and a place in Admin to read them.
- **A link for every reaction.** 88 of the 170 reactions have a link that opens that very reaction. Links that opened a neighbor (the Wolff-Kishner card for a hydrazone) are no longer used. The rest show no link.
- **The sketch pad as the board.** `surface.ts` is the one line to change once the sketch piece exports a surface.
- **Stereo beyond the list above.** Anti addition of Br2 (the cis and trans 2-butene fixtures in `CHEMISTRY-CORRECTNESS.md`), mCPBA and OsO4 on a cis or trans alkene, syn H2 on a ring alkene, epoxide opening, hydride face selection (4-tert-butylcyclohexanone), the endo Diels-Alder and E2 geometry are drawn flat, both sides, with the line that says so. Most of these give a racemic pair, which needs a way to draw "and its mirror image" first.
- **Ring expansion, and a primary alcohol in hot acid.** Both are refused with a line; neither is modeled.
- **Coverage.** 143 of the critic's 341 sets still end in "Not in our database yet" (alkyne HX on internal alkynes, epoxides under acid, aryl Grignards, Grignards on keto esters, radical chlorination of alkanes, among others).
- **Rearrangements other than the two shifts above.** Secondary alcohols with HX are answered only when no shift is waiting; neopentyl systems and a secondary halide in plain water are "Not in our database yet".
- **Pinch to zoom on the picture.** Zoom is two keys and a scroll.
- **A drawn reaction (arrow and product) opened in the arrow trainer**, the other half of the 17 Dec note.
- **PDF pages.** The file input takes images.

## Owner's steps to turn the reader on

1. Review `supabase/migrations/20261222120000_scan_usage.sql`, then apply it (Supabase dashboard SQL editor, or `supabase db push`).
2. Run the statements in `supabase/rls-tests/scan_usage.sql` as a signed-in student. Each must fail or return 0. Then run its two service-role checks (a refund gives back only the scan it names; the sixth blank picture in a day is refused).
3. Check the function secret `ANTHROPIC_API_KEY` exists (the `chat` function already uses it).
4. Deploy: `supabase functions deploy scan-molecules`.
5. Scan one handwritten page from a signed-in account. This is the first real call to the model: check the reply is molecules, a row appears in `scan_usage` and the balance in `scan_quota` drops by one. To test the exam switch, as staff: `insert into public.scan_pause (ends_at) values (now() + interval '10 minutes');` and scan again as a student (expect "Your teacher has turned scanning off for now").
6. Set `VITE_SCAN_READER=on` in the build environment and deploy the site.
7. Decide the questions in `grignard/reports/gauntlet-dec21/scan/QUESTIONS.md` (Pro cap, the RDKit rule, the three no-reaction classes, and Q11 to Q15: the chemistry the overlay adds).
