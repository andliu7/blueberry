# Developing Blueberry

How to run it, where things live, how to add a deck and how it deploys. Moved out of the README on 28 Dec 2026.

## Where things are

| You want | Read |
|---|---|
| Current state and the work queue | `documentation/STATUS.md`, the live index. Start there |
| The game's rulebook | `documentation/CLAUDE-blueberry-game.md`. Big; Grep the heading you need |
| How to start a new feature, table, route or Edge Function | `documentation/DESIGN-FIRST.md`. Design specs go in `documentation/designs/` |
| What each unit teaches | `documentation/unit-plans/CURRICULUM-OVERVIEW.md`, then `UNIT-2-PLAN.md` to `UNIT-10-PLAN.md` |
| The Organic Chemistry II outline | `documentation/COURSE-OUTLINE-ORGO2.md` |
| How lesson text should read | `documentation/UNIT-STYLE-GUIDE.md` |
| Why a test is red on purpose | `documentation/BOOT-LOADER-BLOCKER.md` |
| Rules for agents working in this repo | `AGENTS.md` |

Prose goes in `documentation/`. `docs/` is gitignored and holds old build
output; anything written there is lost.

## Routing

Hash routing throughout, because GitHub Pages serves files and rewrites nothing:
`/learn` would 404 on refresh, while `#/learn` never leaves `index.html`.

There are two routers. `src/App.tsx` owns the site and hands every hash under
`#/app` to the game. The game's routes are data in `src/game/app/routes.ts`,
which strips the `app` prefix on the way in and adds it on the way out. Build
game links with its `hrefFor*` helpers, never by hand: a hand-built hash misses
`#/app` and lands on the site's 404. A new route also needs a row in
`src/lib/useDocumentTitle.ts`.

Retired addresses redirect through `src/lib/redirects.ts`, checked before any
live route so a retired address can never be shadowed. An unknown deck id gets a
404 that says so, rather than a silent swap to the hub.

## Adding a deck

Two steps.

**1. Write the deck.** Copy a file in `src/data/decks/` and edit it. The fields:

```ts
import type { Deck } from "@/data/types";

export const distillationDeck: Deck = {
  id: "distillation",                          // becomes #/deck/distillation
  title: "[CHEM 242] Lab 5: Distillation",     // hub card
  short: "Distillation",                       // short label, since the title is long
  group: "lab",                                // which folder it sits in
  titleLines: ["DISTILLATION", "MASTER LIST"],
  subtitle: "40 questions for the lab LCTA. Hide the answers, ...",
  blurb: "Fractional versus simple, and reading a distillation curve.",
  footNote: "Ready for the LCTA!",             // optional parting line
  purpose: "The purpose of this experiment is ...",
  funFact: "Distillation is mostly waiting.",
  about: "What the lab is and what you will be asked.",
  motif: "reflux",                             // see Artwork below
  from: "#0f766e",
  to: "#0e7490",
  questions: [
    { q: "Why does the thermometer bulb sit level with the side arm?",
      a: "So it reads the <strong class='text-[#472ab4] dark:text-[#bbb1eb]'>vapour</strong> temperature." },
  ],
};
```

**2. Register it** in the `DECKS` array in `src/data/decks/index.ts`. It then
appears in its folder, in search and at `#/deck/distillation`, with its own saved
progress.

Progress keys are per deck. Grignard keeps the original
`grignard_lcta_progress_v1`; every other deck gets
`grignard_lcta_progress_<id>_v1`. Anyone mid-revision keeps their ratings.

### Card formats

A plain card, with inline HTML allowed in both fields:

```ts
{ q: "Why does it work?", a: "Because <strong class='text-[#472ab4] dark:text-[#bbb1eb]'>this</strong> happens." }
```

A card with maths. Wrap LaTeX in single dollar signs, and remember the string
literal eats one level of backslashes:

```ts
{ q: "What is the enthalpy?", a: "About $\\Delta H = -92\\ kJ/mol$." }
```

A multiple choice card. `correct` is a zero-based index into `options`, and `a`
is the explanation shown after an option is picked:

```ts
{
  mc: true,
  q: "Which is the rate-determining step?",
  options: ["The first", "The second", "The third"],
  correct: 1,
  a: "The second, because it has the highest activation energy.",
}
```

A **select-all-that-apply** card, which the LCTA also asks. Pass an array for
`correct` and the card switches behaviour: options toggle on and off instead of
locking in, and the answer stays hidden behind a **Check answer** button rather
than being revealed by the first click, which would otherwise give the game away
before you had finished choosing.

```ts
{
  mc: true,
  q: "Which of the following are true? Select all that apply.",
  options: ["...", "...", "...", "...", "..."],
  correct: [1, 2],
  a: "Correct answers: B and C, because ...",
}
```

### Artwork

`motif` picks an illustration from `src/data/testimonialArt.ts` (the names are
the `ArtMotif` type there). They are plain SVG paths held as strings, so the
cards render offline and with no request that can 404 out from under the
layout. Adding your own means adding an entry to `MOTIFS` and its name to
`ArtMotif`. Keep to the `0 0 240 320` viewBox and use `#fff` for strokes;
`motifMarkup()` swaps that for whatever colour the caller needs, which is how
one drawing works on a dark card and on pale paper.

The reaction motif (`attack`) went through several rounds:

1. A benzene ring, which had nothing to do with a carbonyl addition.
2. A Grignard attacking a carbonyl, with R groups.
3. R groups replaced by methyl dashes, arrows redrawn as a hemisphere into the
   oxygen, and cartoon faces added to the carbon and oxygen.
4. Faces removed, because they pulled the eye away from the reaction. The circles
   that held them went too, since they were reading as atoms that are not there.
5. Cut back to just the two reagents. Curly arrows, partial charges and lone
   pairs all competed with the title in a backdrop meant to be read at a glance.
6. Carbonyl geometry corrected to proper trigonal planar, with substituents 120
   degrees off the C=O rather than one hanging straight down, and each fragment
   given its own small rotation so the two read as drifting past one another.

## Development

```bash
npm install
npm run dev             # http://localhost:5173, and only 5173
npm run build           # build:packages, then tsc -b, then vite build to dist/
npm run preview         # serve the production build locally
npm run lint            # oxlint
npm test                # vitest run, the whole suite
npm run build:packages  # compile the engine packages to their dist/
npm run test:packages   # each workspace package's own tests
npm run hit:targets     # measurements/hit-targets.mjs
npm run contrast:audit  # measurements/contrast-audit.mjs
```

**The port is fixed.** Google sign-in only accepts origins on its authorised
list, and that list holds `http://localhost:5173`, so `vite.config.ts` sets
`strictPort` and the dev server refuses to start if the port is taken. Free the
port rather than moving. If `localhost:5173` serves the wrong project, two vite
servers are splitting IPv4 and IPv6 (one on `127.0.0.1`, one on `[::1]`, both
started clean). Check with `Get-NetTCPConnection -LocalPort 5173 -State Listen`
in PowerShell.

**Rebuild the packages after editing them.** `chem-core` and `feedback` load
from their compiled `dist/`, so after editing either, run
`npm run build:packages` or dev and tests run the old code.

**Tests.** Iterate on one file with `npx vitest run <path>`, and run the full
`npm test` once before calling something done. Some tests rerun the unit
generator scripts byte for byte, so they need Python with RDKit and py2opsin
(which runs on Java); CI pins the versions in `.github/workflows/deploy.yml`.
`src/game/test/bootLoader.test.ts` is red on purpose and CI excludes it;
`documentation/BOOT-LOADER-BLOCKER.md` says why. `packages/validators/tests/` is
in no vitest config, so `npm test` skips it.

**Environment.** Copy `.env.example` to `.env.local` (gitignored). Every
variable in it is optional and each is explained there. Anything named `VITE_*`
is compiled into the public bundle, so no secret ever goes in one. Stripe's
secret key and price ids are Edge Function secrets, set with
`npx supabase secrets set`.

## Feedback collection

"Rate Blueberry" in the game's menu and "Send feedback" in the site footer open the same panel
(`src/components/ui/feedback-widget.tsx`): stars out of five, a comment, and a box that lets us
share the words. `src/lib/feedback.ts` sends it to the `feedback` table in Supabase, where staff
read it at `#/app/admin/feedback`. Anyone may send, only staff may read.

The star columns come from `supabase/migrations/20261228120000_feedback_stars.sql`. Until that is
applied, the stars are written at the front of the comment and the admin page reads them from there.

A copy also stays in the visitor's browser under `grignard_lcta_feedback_v1`. The older Google Apps
Script web app (`apps-script/grignard.gs`, address in `VITE_APPS_SCRIPT_ENDPOINT`) still receives a
copy, along with the contact form and deck uploads. That address is public in the built site. It can
only write to the script, never read the sheet.

## Deployment

Push to `main` and `.github/workflows/deploy.yml` does the rest. It runs
`npm ci`, `npm run build`, then `npm test` (minus the boot loader test), and
publishes `dist/` to GitHub Pages from the build artifact. A failing test fails
the job and nothing deploys. It can also be rerun by hand from the Actions tab.

The built site never enters git. `docs/` used to hold a committed copy, and each
publish rewrote about 28MB of hashed filenames until the folder reached 132MB and
a push failed outright. `npm run publish:site` and `scripts/publish.mjs` still
copy `dist/` into `docs/` locally, but nothing serves that folder any more.

`VITE_*` values are compiled in at build time, so CI reads them from repository
secrets of the same names. A secret that is not set builds as empty, and the
feature behind it is switched off.

A second workflow, `keepalive.yml`, makes one request to Supabase every third
day. Free projects pause after seven quiet days, and exam traffic leaves gaps
that long.

`vite.config.ts` sets `base: './'` so the build works from a subpath.
