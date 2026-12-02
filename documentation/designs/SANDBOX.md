# Sandbox: design draft

Status: DRAFT, 9 Nov 2026. Stage 2 of `documentation/DESIGN-FIRST.md` (the design doc).
It has not been through `/egm:egm-brainstorm` or `/egm:egm-review`. Nothing here is
built, and nothing gets built until the owner has answered section 14 and the review
has run.

To review it, type `/egm:egm-review documentation/designs/SANDBOX.md` and pass this
GoldfishContext (absolute paths under `grignard/grignard-app-source/`):
`documentation/CLAUDE-blueberry-game.md`, `documentation/DATA-MODEL.md`,
`documentation/STATUS.md`, `documentation/INHERITED-DECISIONS.md`.

Source of the request, owner, verbatim:

> also make a sandbox for ir/nmr, arrow drawing, molecule making, notes, where you can
> save a drawn molecule, name it, and make your own reaction with the name, image, etc.
> that you can save and look at later, where you can hide aspects of it. or open a
> notepad to edit.

This also answers queue item 25 in `documentation/STATUS.md` ("SANDBOX tab ... Needs a
design pass and a tab-count decision ... ASK").

## 1. What it is, in a student's words

"A place where nothing is graded. I can draw a molecule and save it under my own name.
I can put molecules together into my own reaction, with the reagents and my notes, and
come back to it later. When I study it I can cover the product, the reagents, the name
or the arrows and tap to check myself. The NMR and IR tool, arrow drawing and a notepad
are all in the same place."

Terms used in this doc:

| Term | Meaning |
|---|---|
| Saved molecule | One structure the student drew, with the name they gave it |
| My reaction | A scheme the student assembled: reactants, reagents, product, name, notes |
| Note | Plain text the student wrote, standing alone or attached to a molecule or reaction |
| Study mode | A view of one reaction with some parts covered until tapped |
| Label | A name the student typed. It is their word for the thing. The app never checks it |

The sandbox gives no XP, no diamonds and no streak credit, and writes nothing to the
attempt journal. The economy does not change.

## 2. What already exists

Most of the pieces are built. The sandbox is mainly a new page, a new store and the
glue between tools that already work.

| Piece | Where | State |
|---|---|---|
| NMR and IR range chart | `src/game/tabs/spectra/SpectraTab.tsx`, `RangeChart.tsx` | Built, a header tool at `#/app/spectra` |
| Compound spectra, drag to select, "Use my image" | `src/game/tabs/spectra/SpectrumSimulator.tsx` | Built. Predicted peaks come from `scripts/gen_spectra.py` (RDKit, build time) for library compounds only. The student's own picture stays in the tab as an object URL and is never uploaded |
| Arrow drawing engine | `src/game/tabs/trainer/engine/TrainerCanvas.tsx`, `TrainerScreen.tsx`, `engine/arrow/`, `engine/drag/`, `packages/interaction`, `packages/chem-core` | Built. It draws on an authored `MechanismStep` (a `from` state and a `to` state). It has no path for a molecule the student drew |
| Molecule editor for lessons | `src/game/beats/draw/DrawEditor.tsx` | Built. Ketcher with its own chrome hidden and a two-row keypad that works at 390px. Lazy. Exposes `inchi`, `picture` and `pictureOf` through `DrawReader` |
| Molecule editor for the site | `src/components/ui/molecule-canvas.tsx` | Built. Full Ketcher toolbar. Carries the two traps: one struct service per editor, no macromolecules editor |
| Scratch paper for finger or Pencil | `src/game/beats/trace/ScratchpadCanvas.tsx`, `ink.ts` | Built. Raw ink, kept in component state only, never saved |
| Stroke to graph recogniser | `src/game/beats/trace/recognise.ts` | Built and tested, unreachable from the UI. See `documentation/SKETCH-TO-MOLECULE-SPIKE.md` |
| Saved reaction cards | `src/game/cards/types.ts`, `reactionCard.ts`, `store.ts` | Built. `Card.reaction` holds reactants, reagents, products, name and a tap-to-reveal panel. Local only (`blueberry.cards.v1`) |
| Student-written reaction card | `src/game/cards/ui/composer.ts`, `ComposeScreen.tsx` | Built. Three text sides: Setup, Conditions, Product. No drawing |
| Draw the product, save as a card | `src/components/ReactionDrawPage.tsx` (site route `#/draw/<id>`) | Built. Saves an authored reaction into the game's personal deck |
| Staff reaction composer | `src/components/ReactionComposerPage.tsx` (site route `#/new-reaction`), `src/data/taReactions.ts` | Built, staff only. One Ketcher canvas captured twice (substrate, then product). Saves through Apps Script, not Supabase |
| Staff workspace | `src/components/WorkspacePage.tsx`, `src/lib/workspace.ts` (site route `#/workspace`) | Built, staff only. Feedback inbox and a todo board. Not a student surface |
| Per-user tables with RLS | `supabase/migrations/20260819120000_user_cards_and_decks.sql`, `20261025120000_user_syllabus.sql` | Applied patterns to copy. `user_cards` and `user_decks` have no client reads or writes yet |
| Local first, then account sync | `src/game/syllabus/syllabusSync.ts`, `src/game/settings/pkaSync.ts` | Built. The pattern step 2 of storage copies |
| Tools hidden in tests | `src/game/app/ui/toolAccess.tsx` | Built. `REFERENCE_TOOLS` holds `periodic` and `spectra` |

Two findings change the plan:

1. The site routes `workspace` and `new-reaction` are staff tools. They save to Apps
   Script. The sandbox does not reuse their storage. It does reuse the composer's
   "one canvas, captured twice" approach, because two Ketcher editors on one page mean
   two Indigo engines.
2. `@rdkit/rdkit` is not installed. `package.json` has `ketcher-core`, `ketcher-react`
   and `ketcher-standalone` only. Every RDKit result in the repo today is computed by a
   Python script at build time. A molecule a student draws at 11pm has no build step,
   so the chemistry rule needs RDKit in the browser (section 8).

## 3. Where it lives

Route: `#/app/sandbox`, a full-screen page of its own, the same placement as the
glossary, the naming reference, the shop and the mistakes page. The game bar stays at
five tabs (Path, Train, Cards, Feed, Me). `src/game/app/routes.ts` says five is the
ceiling, and this design does not add a sixth or replace one.

Changes to `src/game/app/routes.ts`:

- A new member of `Route`: `{ kind: "sandbox"; rest: readonly string[] }`.
- `parseHash`: `head === "sandbox"` returns it.
- `hrefForSandbox(...rest: string[])`, built on `BASE` like every other helper. No file
  types `#/app/sandbox` by hand.
- `sandbox` is not added to `ALL_TABS` or `TOOL_TABS`.

Sub-routes:

| Hash | Screen |
|---|---|
| `#/app/sandbox` | Library: Molecules, Reactions, Notes |
| `#/app/sandbox/molecule/new`, `/molecule/<id>` | Draw or edit one molecule |
| `#/app/sandbox/reaction/new`, `/reaction/<id>` | Build or view one reaction |
| `#/app/sandbox/reaction/<id>/study` | Study mode |
| `#/app/sandbox/note/new`, `/note/<id>` | Notepad |
| `#/app/sandbox/spectra` | NMR and IR tool |
| `#/app/sandbox/arrows` | Arrow drawing |

`src/lib/useDocumentTitle.ts` gets `"app/sandbox": "Sandbox"` and a prefix row
`["app/sandbox/", "Sandbox"]` placed before `"app/"`, as the glossary does.

How a student reaches it:

- A row on Me, beside Periodic table and Reaction search: "Sandbox. Your molecules,
  reactions and notes."
- Reaction search result: "Open in sandbox" (loads that reaction into arrow drawing).
- Cards compose screen: "Draw it instead" opens a new reaction in the sandbox.
- From the site, any link uses `hrefForSandbox`, imported from `routes.ts` the way
  `src/lib/siteNav.ts` imports `GAME_HREF`. The site gains no route of its own.

Tests and challenges: the sandbox shows the spectra reference and the student's own
notes, so no lesson, challenge or test screen links to it, and it is not in the header
tools menu. If a header entry is added later, `sandbox` goes into `REFERENCE_TOOLS` in
`toolAccess.tsx` in the same change. A student can still open the route in a second
browser tab during a test. That is already true of `#/app/spectra` and
`#/app/periodic`, and this design does not try to stop it.

## 4. The four tools

### 4a. NMR and IR

Reused whole: `SpectraTab` (range chart, compound spectra, "Use my image"). The sandbox
mounts the same lazy component at `#/app/sandbox/spectra`. `#/app/spectra` keeps
working.

New:

- "Save to sandbox" on a library compound. It saves that compound as a molecule using
  the SMILES already in `spectra.generated.ts`, which RDKit wrote. The student names it.
- On a saved molecule that matches a library compound (same InChIKey), a "See its
  spectra" button opens the simulator on that compound.

Not in this design: a predicted spectrum for a molecule the student drew. The
prediction is an additive-rule estimate computed in Python by `scripts/gen_spectra.py`.
There is no browser version of it, and a wrong predicted spectrum shown to a student is
worse than none. A drawn molecule with no library match shows the range chart and says
"No predicted spectrum for this one yet." See owner decision 6.

### 4b. Arrow drawing

Reused: `TrainerCanvas`, the tapered arrow, drag smoothing, the interaction machine,
`buildStepScene`, the replay scrubber, and the student's drag-style setting
(`settings/arrowStyle.ts`).

Checkpoint one, arrows on a library reaction. The student picks a reaction from
Reaction search. The sandbox loads its authored steps into the same canvas with the
verdict sheet off: no right or wrong, no hearts, no XP. The engine still refuses a push
that breaks bookkeeping (a fifth bond on carbon), because that refusal is chemistry
from `chem-core` and costs nothing. The student can replay what they drew and save it
onto a reaction as its arrows layer. This is what STATUS item 25 asked for ("arrow
pushing mode where you search and add reactions; save intermediates and replay them as
a slideshow"), and it needs no new chemistry.

Checkpoint two, arrows on the student's own molecule. New work, and the riskiest part
of this design:

- A converter from a molfile to a `chem-core` `Species`. Lone pair counts and formal
  charges come from RDKit's valence model, never from a lookup table written by hand.
- A layout for `buildStepScene` taken from the molfile's own coordinates, so the
  molecule sits where the student drew it.
- The canvas needs a `to` state. `chem-core` deliberately has no function that computes
  a product from arrows (see `packages/chem-core/src/step.ts`), and the sandbox does
  not add one. The arrows are saved as the student's drawing and labelled "Your arrows.
  Not checked."

Checkpoint two starts with a one-day spike that answers: can `TrainerCanvas` run with
`from` equal to `to` and no win, and does the converter round-trip through RDKit on the
43 authored reactions. If either answer is no, checkpoint two is parked and the sandbox
ships with checkpoint one only.

### 4c. Molecule drawing

Reused: `DrawEditor` (lazy default export, keypad, one struct service per editor, no
macromolecules editor). It already works on a phone, which `MoleculeCanvas` does not.

New:

- The key rows are constants in the file today (`BOND_ROW`, `ATOM_ROW`: Br, O, N). The
  sandbox needs Cl, F, I, S and P as well, and the wedge and dash keys always on. That
  is a `keys` prop with the lesson rows as the default, so lessons do not change.
- `DrawReader` gains `molfile()` and `smiles()`. Ketcher already has `getMolfile` and
  `getSmiles`; `src/lib/checkAnswer.ts` and `ReactionComposerPage.tsx` call them.
- Loading a saved molecule back in uses `setMolecule(molfile)`, as the staff composer
  does. `DrawEditor` already takes a `start` prop.
- A Save sheet: a name field, the picture of what was drawn, and the derived formula
  once RDKit has it (section 8).

Optional later: the scratchpad beside the editor, as on the "Draw it" lesson screen.
`ScratchpadCanvas` is reusable as it is. Turning ink into a structure stays where
`documentation/SKETCH-TO-MOLECULE-SPIKE.md` left it, with its three owner questions
still open. It is out of scope here.

### 4d. Notes and the notepad

All new, and small. A note is a title and a plain text body in a `textarea`. No
markdown, no rich text, no HTML. It renders as text with `white-space: pre-wrap`.

The notepad opens two ways, which covers "or open a notepad to edit":

- Standing alone, from the Notes list.
- Docked beside a molecule or a reaction. Each reaction and molecule has an "Edit
  notes" button. On desktop the notepad is a side panel next to the drawing. On a phone
  it is a bottom sheet that covers the lower half.

It saves on a 600 ms debounce and on close, and the header says "Saved on this device"
or "Saved to your account", the same status line the syllabus screen shows.

## 5. The saved objects

Three kinds. Ids are `crypto.randomUUID()` made on the device, so a row has the same id
locally and on the server. A molecule is referenced from a reaction, never copied into
it, which is the rule `documentation/DATA-MODEL.md` sets for authored content ("Why
molecules are referenced, never inlined").

```ts
type SandboxId = string;

interface SavedMolecule {
  id: SandboxId;
  /** The student's name for it. Their label. Never validated. 1 to 80 characters. */
  label: string;
  /** V2000 molfile from Ketcher. The record of what was drawn, layout included. */
  molfile: string;
  /** RDKit canonical SMILES. "" until RDKit has read the molfile. */
  smiles: string;
  /** RDKit InChIKey. "" until derived. Used to match library compounds. */
  inchiKey: string;
  /** RDKit molecular formula. Absent when RDKit could not read the structure. */
  formula?: string;
  /** Cached SVG of the drawing, at most 24 KB. A cache: it can be dropped and redrawn. */
  picture?: string;
  createdAt: string;   // ISO 8601
  updatedAt: string;
  deletedAt?: string;  // tombstone, so a second device does not bring it back
}

/** A slot in a scheme: a saved molecule, or words when the student did not draw it. */
type SchemeEntry =
  | { kind: "molecule"; moleculeId: SandboxId }
  | { kind: "text"; text: string };            // "NaBH4", "heat", "H3O+ workup"

type ReactionPart = "name" | "reactants" | "reagents" | "product" | "arrows" | "notes";

interface MyReaction {
  id: SandboxId;
  /** The student's name for it. Their label. 1 to 120 characters. */
  name: string;
  reactants: SchemeEntry[];
  /** In order. Two entries read "1. ... 2. ...". */
  reagents: SchemeEntry[];
  products: SchemeEntry[];
  /** Free text: solvent, temperature, time. The student's words. */
  conditions: string;
  /** The reaction's own notes, edited in the notepad. Plain text, at most 20,000 characters. */
  notes: string;
  /** Present once the student saved arrows onto it (section 4b). */
  arrows?: SavedArrows;
  /** Which parts start covered in study mode. Remembered per reaction. */
  hidden: ReactionPart[];
  /** Set when the reaction was sent to Cards. */
  cardId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

type SavedArrows =
  /** Drawn on an authored reaction. Arrows are chem-core ElectronFlowArrow values, per step. */
  | { kind: "library"; reactionId: string; steps: { stepIndex: number; arrows: unknown[] }[] }
  /** Drawn on the student's own molecules. Checkpoint two only. Shape set by the spike. */
  | { kind: "own"; payload: unknown };

interface Note {
  id: SandboxId;
  title: string;                 // at most 120 characters
  body: string;                  // plain text, at most 20,000 characters
  attachedTo?: { kind: "molecule" | "reaction"; id: SandboxId };
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}
```

Rules that follow from the shape:

- "Image" in the owner's request is the drawn scheme. A reaction's picture is laid out
  from its molecules' cached pictures and an arrow with the reagents over it. No
  separate image is stored for a reaction. Photo upload is owner decision 5.
- A saved picture is shown with `<img src="data:image/svg+xml,...">`. It is never
  injected as HTML, so an SVG that came back from the server cannot run script.
- Deleting a molecule that a reaction uses is refused, with the list of reactions that
  use it. The student removes it from those first.
- A `moleculeId` that resolves to nothing (a row lost in sync) draws an empty slot that
  says "Structure missing" and still shows the rest of the reaction.
- Every read from storage is sanitised: unknown fields dropped, lengths clamped, unknown
  `ReactionPart` values ignored. A hand-edited blob cannot put anything odd on screen.

## 6. "Hide aspects of it": study mode

Study mode shows one reaction as a scheme with a cover over each hidden part. The
parts are the six in `ReactionPart`: name, reactants, reagents, product, arrows, notes.

- A row of toggles picks which parts are covered. The choice is saved in `hidden` on
  that reaction, so it opens the same way next time.
- Tapping a cover reveals that part. "Cover all" puts them back.
- Presets, one tap each: "Predict the product" (product covered), "Name the reagents"
  (reagents covered), "Name that reaction" (name covered), "Draw the arrows" (arrows
  covered, only when the reaction has an arrows layer).
- A cover is the size of the thing it hides, so its shape gives away nothing beyond
  "one structure goes here". Each cover is at least 44 by 44 points.
- Nothing is graded. The student checks themselves. There are no Again, Hard, Good,
  Easy buttons here. Scheduling belongs to Cards.

How a saved reaction relates to the existing cards:

- A My Reaction is the source object. A card is an optional copy of it for spaced
  review. "Send to Cards" on a reaction builds a `Card` and calls
  `decks.saveCard(card, PERSONAL_DECK_ID)` from `src/game/cards/store.ts`.
- The card id is derived as `sandbox:<reaction id>`, never minted fresh. That keeps the
  invariant in `cards/types.ts`: sending the same reaction twice updates one card and
  keeps its interval history.
- `CardSource` gains one member: `{ kind: "sandbox"; reactionId: SandboxId; at: string }`.
- The card's `reaction` field is filled from the student's own data. `reactants`,
  `reagents` and `products` are the labels joined as text. `name` is the student's
  label. `reactantFormulas` and `productFormula` are set only from RDKit-derived
  formulas on the saved molecules, and are absent otherwise, which is the rule
  `ReactionCardData` already states for composed cards.
- `front`, `back` and `why` are always populated too, with the composer's mapping
  (front is the starting side, back is the product, why carries the conditions), so
  every card surface that predates this renders the card whole.
- Open point for the builder: `ReactionCardArt` holds paths under `BASE_URL` today.
  Whether the card face can take a cached data URL for a student's drawing is checked in
  build step 6. If it cannot without touching the face, the card ships text-only and
  links back to the reaction in the sandbox.
- Editing the reaction after sending it re-sends on save. Deleting the reaction leaves
  the card in the deck, because a card with review history is the student's work.

## 7. Storage, in two steps

### Step 1: this device

One external store, the same `subscribe` plus `getSnapshot` shape as
`src/game/cards/store.ts`, read with `useSyncExternalStore`.

- New file `src/game/sandbox/store.ts`, key `blueberry.sandbox.v1`.
- localStorage here is a draft and a cache. Nothing paid depends on it.
- Caps, because the store shares a 5 MB origin quota with cards and progress: 200
  molecules, 200 reactions, 200 notes. At a cap the Save sheet says so and offers the
  list to prune. Nothing is dropped silently, because these are things the student
  made (the card store's oldest-first trim is wrong for that).
- Pictures are the heavy part. Each is capped at 24 KB and all pictures together at
  2 MB. Past the total, the oldest pictures are dropped and redrawn from the molfile
  the next time that molecule is opened in the editor. The molfile is the record.
- A failed write (storage full or blocked) shows "Could not save on this device" on
  the Save sheet and keeps the draft on screen. It never reports a save that did not
  happen.

### Step 2: the account

Copied from `src/game/syllabus/syllabusSync.ts`: local first, pull on sign-in, push on
change with a debounce, an owner key naming whose data is on the device, a stash when a
different account signs in, and a missing table or any error falling back to "saved on
this device" without throwing. The Supabase client is injected through a dynamic
import, so `supabase-js` stays out of the game's first chunk.

Merge rule: per row, the newer `updated_at` wins. A delete is a tombstone
(`deleted_at`), so a device that was offline does not bring a deleted row back.
Tombstones older than 30 days are removed by the client on its next sync.

Table sketch, one migration, `supabase/migrations/<date>_sandbox.sql`:

```sql
create table public.sandbox_molecules (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label      text not null check (length(trim(label)) between 1 and 80),
  molfile    text not null check (length(molfile) between 1 and 60000),
  smiles     text not null default '' check (length(smiles) <= 2000),
  inchi_key  text not null default '' check (length(inchi_key) <= 27),
  formula    text check (length(formula) <= 200),
  picture    text check (length(picture) <= 24576),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.sandbox_reactions (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 120),
  scheme     jsonb not null check (jsonb_typeof(scheme) = 'object' and pg_column_size(scheme) < 16384),
  conditions text not null default '' check (length(conditions) <= 2000),
  notes      text not null default '' check (length(notes) <= 20000),
  arrows     jsonb check (pg_column_size(arrows) < 65536),
  hidden     text[] not null default '{}' check (
               hidden <@ array['name','reactants','reagents','product','arrows','notes']),
  card_id    text check (length(card_id) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.sandbox_notes (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null default '' check (length(title) <= 120),
  body          text not null default '' check (length(body) <= 20000),
  attached_kind text check (attached_kind in ('molecule', 'reaction')),
  attached_id   uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
```

`scheme` holds `{ reactants, reagents, products }` as arrays of `SchemeEntry`. It is
jsonb with no foreign key to `sandbox_molecules`, for the reason `user_cards` gives for
`source_reaction_id`: the client sanitises on read, and a missing molecule draws an
empty slot. `attached_id` has no foreign key for the same reason.

## 8. Security

This feature stores user data, so `DESIGN-FIRST.md` requires these four named.

Which tables: `sandbox_molecules`, `sandbox_reactions`, `sandbox_notes`. An index on
`user_id` for each.

Which RLS policies: RLS enabled on all three. Four policies per table, written
separately as `user_cards` does (a single `for all` policy is easy to get half right):

```sql
create policy "sandbox_molecules_select_own" on public.sandbox_molecules
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "sandbox_molecules_insert_own" on public.sandbox_molecules
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sandbox_molecules_update_own" on public.sandbox_molecules
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "sandbox_molecules_delete_own" on public.sandbox_molecules
  for delete to authenticated using ((select auth.uid()) = user_id);
```

The same four for the other two tables. No `is_staff()` policy: staff do not read a
student's molecules or notes unless the owner asks for it (owner decision 8).

Which grants: `revoke all ... from anon, authenticated`, then
`grant select, insert, delete ... to authenticated`, then a column list on update that
leaves out `id`, `user_id` and `created_at`. A bare `grant update` would let a user set
`user_id` to someone else's id and hand them a row. `anon` gets nothing. There is no
entitlement column on these tables, so the entitlement-column GRANT rule has nothing to
cover here.

Which server-side check enforces money or access: as recommended (owner decision 2),
the sandbox is free and carries no money and no access, so there is none to enforce.
The one server-side limit is abuse: a `before insert` trigger on each table,
`security definer` with `set search_path = ''`, raises an error when the user already
has 500 live rows in that table. The client's cap of 200 is a courtesy; the trigger is
the limit. If the owner chooses to make any part Pro, the check is an added clause in
the insert and update policies that reads `public.entitlements` for `auth.uid()`. It is
never a client flag, and this spec must be amended to name the exact clause before that
part is built.

Other points:

- No secret is involved. The sandbox uses the publishable key the site already ships.
  Nothing new goes in a `VITE_` variable.
- No Edge Function. No model call.
- Names, notes and conditions are user text. They render as text nodes only: no
  `dangerouslySetInnerHTML`, no markdown, no auto-linking.
- The Terms page says what is stored. `src/components/ui/subscription-plans.tsx` notes
  that `user_cards` has no reads or writes and that the Terms state that plainly. Step 2
  changes what is stored for a signed-in student, so the Terms text is updated in the
  same release.
- An adversarial RLS test ships with the migration, in the style of the role-escalation
  fixture: another user cannot read, a user cannot change `user_id`, `anon` cannot
  insert, a row over a length cap is refused, the 501st insert is refused.

## 9. Chemistry rule

Anything chemical the app shows a student about a saved molecule is derived by RDKit
from the structure they drew. Nothing is recalled, by a person or a model.

- RDKit computes: canonical SMILES, InChIKey and molecular formula, from the molfile.
  Molecular weight and degrees of unsaturation may be added if RDKit computes them from
  the same molecule object. The first build step confirms which of these the browser
  build of RDKit (`@rdkit/rdkit`, MinimalLib) exposes. A property it cannot compute is
  not shown.
- The formula is shown beside the student's label and marked as computed: "C4H8O, from
  your drawing".
- A name the student types is stored as their label and shown as theirs. It is never
  validated as IUPAC, never corrected, and never replaced. If a student names
  2-butanone "acetone", the sandbox shows "acetone" with the formula C4H8O beside it,
  and the mismatch is theirs to notice.
- The app generates no systematic name. RDKit does not produce IUPAC names, and a name
  from memory is what this rule forbids. A later option: when the InChIKey matches a
  molecule in the authored data, show that entry's authored name as "Also in your
  course as ...". That needs a build-time table of InChIKey to name written by an RDKit
  script. It is not in the first build.
- If RDKit cannot read the structure (an open valence, a five-bond carbon), the molecule
  is still saved with its label and drawing. No formula is shown, and the Save sheet
  says "Could not read this structure, so no formula is shown." It is not blocked,
  because a sandbox is where half-finished drawings live.
- Lone pairs and charges for arrow drawing on a student's molecule come from RDKit's
  valence model (section 4b).
- A reaction the student builds is never checked for atom balance or plausibility, and
  the screen says so once, quietly: "Your own reaction. Not checked." That is the same
  honesty `src/data/taReactions.ts` applies to staff-drawn reactions.
- Library reactions keep their authored, RDKit-checked data, carried verbatim.
- No model call anywhere in the sandbox.

## 10. Budgets

| Budget | How the sandbox meets it |
|---|---|
| Game route initial payload, 400 KB gzip, Ketcher excluded | The sandbox page is one `React.lazy` chunk. The first chunk gains the route parse, `hrefForSandbox` and one row on Me. Measure the delta in the PR |
| Ketcher lazy only (15.5 MB Indigo WASM plus 3.1 MB) | Ketcher loads only on the draw screen, through `DrawEditor`'s existing lazy import. The library, a reaction view, study mode and the notepad never load it, because pictures are cached SVG |
| Any multi-MB import behind `React.lazy` | `@rdkit/rdkit` is a second WASM. It loads through a dynamic import in `src/game/sandbox/derive.ts`, only when a molecule is saved or converted for arrows. Its size is not measured yet; measure it in build step 3 before deciding it ships |
| CI check that the game route's graph does not reach Ketcher | Extended to assert the same for `@rdkit/rdkit` |
| `chem-core` 150 KB gzip | The molfile converter lives in `src/game/sandbox/`, outside `chem-core` |
| Token cost per interaction | Zero. No model call |
| Hit targets 44 by 44, feedback under 100 ms | Covers, keypad keys and list rows are at least 44 points. Save acknowledges the press before any WASM work starts |
| A blank rectangle is never a loading state | The draw screen shows the keypad frame and "Loading the editor" while Ketcher downloads |

## 11. Layout

Phone (390px wide):

- Library: a segmented switch (Molecules, Reactions, Notes), a list of rows with the
  cached picture, the label and the formula, and one "New" button anchored at the
  bottom of the screen.
- One tool per screen, each with a back control. No side-by-side panes.
- Draw: the board fills the width, the two-row keypad sits under it, Save is anchored
  at the bottom.
- Reaction: the scheme stacks top to bottom. Reactants, then the arrow with reagents
  beside it, then the product. Wide structures scale down to fit; the page never
  scrolls sideways.
- Study mode: the same stack with covers. The part toggles are a single row of chips
  that scrolls sideways inside its own strip.
- Notepad: full screen when it stands alone; a bottom sheet over the lower half when it
  is docked to a molecule or reaction.

Desktop (1024px and up):

- Two panes. Left, 320px: the library list with the segmented switch and a search
  field. Right: the open item.
- Reaction: the scheme runs left to right on one line, as a textbook draws it.
- The notepad docks as a right-hand panel about 360px wide beside the drawing, so the
  student can write while looking at the structure.
- Spectra: the existing tool, which already puts the molecule beside the spectrum.

Both: the game's theme tokens and `Press` buttons, no photo behind text, reduced
motion respected (a cover fades instead of flipping).

## 12. Build order

Each step ends on something the owner can open on `localhost:5173` and judge. One step
per commit. Steps 1 to 6 need no migration.

| # | Step | Show on localhost |
|---|---|---|
| 1 | Route, `hrefForSandbox`, title row, Me row, empty library page, `sandbox/store.ts` with tests (caps, sanitise, failed write) | `#/app/sandbox` opens from Me with three empty lists and a New button |
| 2 | Notes and the notepad | Write a note, close the tab, reopen: it is there. Delete it |
| 3 | Molecule drawing and saving: `DrawEditor` `keys` prop, `molfile()` and `smiles()`, Save sheet, cached picture. Add `@rdkit/rdkit` behind a dynamic import, measure it, derive SMILES, InChIKey, formula | Draw 2-butanone, name it anything, see "C4H8O, from your drawing", find it in the list, reopen and edit it |
| 4 | My reaction: pick saved molecules or type text into reactant, reagent and product slots, name it, conditions, notes through the docked notepad | Build a Grignard addition from three saved molecules and reopen it |
| 5 | Study mode: covers, toggles, presets, `hidden` remembered | Cover the product, tap to reveal, reload: the cover choice held |
| 6 | Send to Cards: `CardSource` kind `sandbox`, derived id, text faces, the data-URL question for the face | Send a reaction, find it in "My cards", send again: still one card |
| 7 | Spectra in the sandbox: mount `SpectraTab`, "Save to sandbox" on a library compound, "See its spectra" on a match | Save acetophenone from the simulator and open its spectra from the library |
| 8 | Arrows on a library reaction: verdict sheet off, replay, save as the reaction's arrows layer, "arrows" cover in study mode | Pick a reaction from search, draw the arrows, replay them, save, then hide them in study mode |
| 9 | Account sync: the migration, the RLS test, `sandboxSync.ts`, Terms text. The owner applies the migration | Sign in on a second browser profile and see the same molecule. Sign out: the device list empties |
| 10 | Spike, then (only if the spike passes) arrows on the student's own molecule | Draw arrows on a molecule you drew, labelled "Your arrows. Not checked." |

Tests that travel with the steps: the store (step 1), sanitise on read (1), the derived
card id and "same reaction twice is one card" (6), a round trip of molfile to RDKit
SMILES on the 43 authored reactions (3), the bundle graph check for RDKit and Ketcher
(3), the RLS attack test (9), and a title row test for the new route (1).

## 13. Out of scope

- A sixth tab, or replacing one of the five.
- 3D molecule views (STATUS item 25 mentions them; they need their own design).
- Turning Pencil ink into a structure (`SKETCH-TO-MOLECULE-SPIKE.md`).
- A predicted spectrum for a drawn molecule.
- Sharing a molecule or reaction with another student, or a public gallery.
- Grading anything in the sandbox, or XP for using it.
- Any AI feature: naming, explaining, or checking a student's reaction.
- Changing the staff routes `#/workspace` and `#/new-reaction`.

## 14. Decisions only the owner can make

| # | Decision | Recommended answer | Why |
|---|---|---|---|
| 1 | Where it lives | Its own page at `#/app/sandbox`, reached from a row on Me. No sixth tab, nothing replaced | The bar is at its ceiling of five. This closes the ASK on STATUS item 25 |
| 2 | Free or Pro | Free, with a server-side cap of 500 rows per kind | It stores nothing that costs money to serve and it is a reason to make an account. A Pro part can be added later as an RLS clause |
| 3 | Add RDKit to the browser (a second lazy WASM download, size to be measured in step 3) | Yes, loaded only on save | Without it the app can show no formula for a drawn molecule and still obey the chemistry rule. If the measured size is unacceptable, ship with the label and drawing only and show no derived property |
| 4 | Is the notepad text only | Text only for now. A Pencil sketch page later, as its own step | It is the smallest thing that meets "open a notepad to edit", and it syncs in a few KB |
| 5 | Can a student attach a photo (a notebook page, their own spectrum) | Not in this build | It needs a private storage bucket, size limits and a moderation answer. The spectra tool promises today that a student's picture is never uploaded, and that promise should change on purpose |
| 6 | Predicted NMR and IR for a molecule the student drew | No. Library compounds only | The estimate runs in Python at build time. A wrong predicted spectrum teaches the wrong thing |
| 7 | Arrows on the student's own molecule (build step 10) | Run the one-day spike after step 9 and decide then | It is the only part with real technical risk. Arrows on library reactions (step 8) cover most of the request |
| 8 | Can staff read a student's sandbox | No | Same answer as the syllabus table. Notes are private writing |
| 9 | What "image" means in "name, image, etc." | The drawn scheme, made from the saved molecules | Decision 5 covers uploaded pictures. If the owner meant a photo, decision 5 flips and step 9 grows a bucket |
| 10 | When account sync ships | Step 9, after the local version has been used for a week | A local-only sandbox is showable seven steps sooner, and the table shape is easier to fix before rows exist |
