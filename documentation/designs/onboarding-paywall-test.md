# Onboarding, first lesson and the localhost paywall test

Status: draft from the onboarding and payment team, 19 Nov 2026. Not built. The Goldfish review in
`../DESIGN-FIRST.md` has not been run (those skills are typed by the owner). This touches money, so
it gets the full flow before the live seam in section 7 is switched on. The test preview in
sections 4 to 6 moves no money and can be built first.

**Revised 19 Nov 2026 after the team review (section 11).** Sections 1 to 10 are the first draft.
Where they disagree with sections 11 to 13, the later sections win. The builders work from the two
build briefs (sections 12 and 13).

Owner's words this answers: "don't copy duolingo but we need cleaner blueberry animations full
screen and a full onboarding and payment set up. I can do the stripe later, just set it up and have
it only show on local host as a test so I can see."

Decisions already made and kept here:

- Invest first, then pay. Conversion happens at the first lesson.
- The funnel is hash steps on a shared frame. The back button walks it.
- Stripe is parked. Four Edge Functions exist and are not on sale (`documentation/STRIPE.md`).
- No price and no secret in the client. Access is decided on the server.
- The loader Bloom is blue with a closed-eye smile.

## 1. The whole flow on one page

| # | Where | Route | What happens | Ships to production? |
|---|---|---|---|---|
| 0 | Loader | (boot) | Blue Bloom, closed-eye smile, 0 to 100, jump and lift | yes, unchanged |
| 1 to 8 | Onboarding | `#/app/start/<step>` | Eight steps, nothing asked for but answers | yes, as today |
| 9 | Hand-off | (transition) | Bloom jumps, the ground lifts, the first lesson is underneath | yes |
| 10 | First lesson | `#/app/lesson/<node>` | The real lesson, free, no price in sight | yes |
| 11 | Lesson cleared | (in the runner) | Full-screen Bloom moment, then the streak screen | yes |
| 12 | Paywall offer | `#/app/pro/offer` | What stays free, what Pro adds | **localhost only** |
| 13 | Plans | `#/app/pro/plans` | Three plans, test prices | **localhost only** |
| 14 | Test checkout | `#/app/pro/checkout` | A stand-in for Stripe. Two buttons, no card field | **localhost only** |
| 15 | Done or cancelled | `#/app/pro/done`, `#/app/pro/cancelled` | Bloom thanks, or a calm way back | **localhost only** |

In production, step 11 is followed by the Pro sheet that exists today (`upsell/UpsellSheet.tsx`,
"coming soon" for everyone who is not staff). Nothing about that changes in this piece.

Sign-in is not a step here. Since 23 Oct a signed-out visitor is sent to `#/signin` before `#/app`
opens (`src/components/AppGate.tsx`), so every student who reaches a paywall already has an
account. On localhost sign-in is skipped, and the test preview does not need one.

## 2. Onboarding, screen by screen

The eight steps and their words exist today in `src/game/onboarding/flow.ts` and `copy.ts`. Every
line is the owner's draft behind the human gate, so the wording below is copied, not rewritten.
Lines marked NEW are additions from this team and go into `copy.ts` through `draft()` like the rest.

House rules for every screen: one question, one Bloom, big chips, one pinned button that is off
until the screen is answered. Bloom asks with eyes open (`mood="curious"`, `behaviour="idle"`), as
`Frame.tsx` already rules.

| # | Step | What it asks | Why it is here | The words (existing) | What Bloom does |
|---|---|---|---|---|---|
| 1 | `welcome` | Nothing | First meeting. One promise, one button | "Hi! I'm Bloom." / "Learn organic chemistry by doing it." / button "Get started" / quiet "I already have an account" | Full-screen welcome moment, section 8 row 1 |
| 2 | `intro` | Nothing | The screen that only bonds. It teaches nothing and asks nothing | "I will be right here the whole way." / "Nothing here is a test." | Large and centred, `happy`. Leans in once, then breathes |
| 3 | `hear` | How they found us | Analytics only. Nothing branches on it. The one skippable step | "How did you hear about us?" / chips "A friend", "Social media", "Search", "My professor or TA", "The app store", "Somewhere else" / "Skip this one if you like." | Asks from the bubble. A small nod on a pick |
| 4 | `why` | Why they are here | Sets the claimed course for the placement quiz, so no second "what are you studying" screen | "What brings you to chemistry?" / chips "Orgo II exam prep", "DAT / MCAT", "Surviving my course", "Curiosity" | Asks. On a pick the bubble swaps to the reply line below |
| 5 | `placement` | A few real questions | Finds the start point. The only place chemistry appears. Capped by the quiz machine (question cap and 180 s budget) | "A few questions, so I know where to start you." / "Start" / "Check" / "Skip this one" / then "That is your starting point." or "We will start you at the beginning." | Small, beside the question, `focused`. No verdict faces: this is not graded in front of them. One hop on the result line |
| 6 | `overview` | Nothing | Shows the course and marks where they land | "Here is your course." / "You can explore it in any order." / "You start here" | Sits on the "You start here" chip |
| 7 | `goal` | Lessons a day | A goal they chose. Nothing is preselected | "How much chemistry a day?" / "Casual", "Regular", "Serious" / "%n XP a day" / "about one lesson a day" or "about %n lessons a day" / "Mistakes never cost you anything." | Asks. A small bounce that grows with the tier picked |
| 8 | `start` | Where to begin | Trust the quiz or start from the top | "Where would you like to begin?" / "Where I tested", "Right at the start" / "You can change this later." / button "Take me in" | Asks, then runs the hand-off (section 8 row 3) |

NEW lines, one per `why` chip, shown in the bubble after the pick. Each is one sentence, under 48
characters, with no chemistry vocabulary, so they pass the checks `onboardingFlow.test.ts` already
runs on framing lines:

| Pick | Bloom replies |
|---|---|
| Orgo II exam prep | "Then we train for that exam." |
| DAT / MCAT | "Then we cover what those tests ask." |
| Surviving my course | "Then we take it one lesson at a time." |
| Curiosity | "Then we follow what interests you." |

What onboarding does not contain, on purpose: no account ask, no payment, no notification
permission, no price. `COMMITMENT_STEPS` in `flow.ts` stays empty and its test stays green. The
legacy `paywall` hash keeps mapping to `start`.

Two notes for the owner at the copy gate, not changed here:

- Step 2 says "Nothing here is a test." and step 5 is a short quiz. Worth one look.
- The draft marks stay off screen except under `?flags=drafts`, as today.

## 3. Where the first lesson sits

Straight after step 8, with no stop on the path. Today `finish()` in `Onboarding.tsx` writes the
course and goal, calls `progress.finishOnboarding()` and navigates to the path. The change is one
line: navigate to `hrefForLesson(<the node the path marks as current after resolveStart>)`. If no
current node can be resolved, fall back to the path as today.

Why: the owner's decision is that conversion happens at the first lesson, and a path screen between
"Take me in" and the lesson is one more place to wander off before any value has landed.

Order after the lesson clears:

1. Lesson cleared, full screen (section 8 row 4).
2. Streak screen, on the first clear of the day (section 8 row 6).
3. Back on the path, the Pro ask. In production that is the sheet that exists today. On localhost
   it is the paywall test in section 4.

The Pro ask never shows over a chest. `UpsellHost.tsx` already waits for the chest to close, and
the test preview goes through the same host, so it inherits that rule.

Known gap this depends on: the in-a-row lesson ending (`PracticeRunner.tsx`, lines 220 to 243) is a
plain card with no Bloom. Row 4 of section 8 is the brief for filling it.

## 4. The paywall test

Five screens on their own shared frame, each a hash step: `offer`, `plans`, `checkout`, `done`,
`cancelled`. Same composition as onboarding (Bloom asking, big choices, one pinned button) and
Blueberry's own palette from the theme tokens. No trial timeline and no countdown, because no trial
has been decided and a timer on a student is pressure this product does not use.

Every screen carries one strip pinned at the top, the same on all five:

> Test preview. Localhost only. No money moves.

### 4.1 `offer`: what stays free, what Pro adds

- Bloom, `happy`, bubble: "You finished your first lesson." (the sheet's existing headline)
- Heading: "Everything on the site today stays free." (the plans card's existing line)
- One table, free column first:

| | Free | Pro |
|---|---|---|
| Every lesson, quiz and unit test | yes | yes |
| Mechanism practice | yes | yes |
| Flashcards | yes | yes |
| Periodic table, reaction search, NMR and IR, glossary | yes | yes |
| Your streak, XP, chests and saved progress | yes | yes |
| No ads | | yes |

- Button: "See Pro plans". Quiet button: "Not now".

"No ads" is the only Pro row because it is the only thing Pro gates today (`AdSlotBody.tsx` draws
nothing for a Pro account). `UpsellSheet.tsx` already holds this rule: a line may appear only if Pro
really gates it. The table is a data array, so a row is added the day a feature is really gated.
The free rows describe what is free today. Calling them free forever is a promise only the owner
can make (question 1 in section 10).

### 4.2 `plans`: three plans, test prices

- Bloom, `curious`, bubble: "Pick what fits your semester."
- Three cards. Nothing is preselected and the button is off until one is picked.

| Plan key | Card title (from the price list) | Lines under it | Test price shown |
|---|---|---|---|
| `pro_monthly` | server label | "Renews each month. Cancel any time." | "$1 a month" + tag "Test price" |
| `pro_yearly` | server label | "Renews each year. Cancel any time." | "$2 a year" + tag "Test price" |
| `semester_pass` | server label | "Everything in Pro for 6 months, paid once. Your account stays after that." / "It ends on its own, so you never have to cancel" | "$3 once" + tag "Test price" |

- Button: "Continue to test checkout". Quiet button: "Not now".
- Small print: "No card is asked for and nothing is charged."

The test prices are $1, $2 and $3 on purpose. They are too silly to be mistaken for a decision, and
each one wears a "Test price" tag. Real prices are the owner's call and live in Stripe.

How this keeps the rule "no price typed in the client": the cards take a `PlanPrice[]` (the type in
`src/lib/billing.ts`) as a prop and format it with `formatPrice`. The component holds no number.
The three test amounts live in one fixture file inside the preview folder, in the same shape
`stripe-prices` returns, and that folder never reaches a production build (section 5).

### 4.3 `checkout`: the stand-in for Stripe

Our own plain page, clearly not Stripe's. No card field, no email field, no input of any kind. A
fake card form would teach people to type a card into a page that is not Stripe, so there is none.

- Heading: "Test checkout"
- Lines: "This page stands in for Stripe." / "No card. No charge."
- A summary row: the picked plan's label and its test price with the "Test price" tag.
- Button: "Pretend the payment worked". Second button: "Pretend I backed out".

Reaching this step with no plan picked (a reload, a typed hash) goes back to `plans`.

### 4.4 `done`: the fake success

- Full-screen Bloom thanks (section 8 row 8).
- Test note, top: "Test purchase done. Nothing was bought."
- Under it, the words a paying student would see: "Pro is on. The ads are gone."
- Button: "Back to my path".

The preview grants nothing. It writes no entitlement, sets no "pro" flag in storage and hides no
ads. Reload and the account is exactly what it was.

### 4.5 `cancelled`: the fake cancel

- Bloom, `calm`. No sad face. Backing out is a normal answer.
- Heading: "No charge was made."
- Line: "Everything on the site today stays free."
- Button: "Back to my path". Quiet button: "See plans again".

### 4.6 How the owner sees it

- Type `http://localhost:5173/#/app/pro/offer` (or any of the five steps).
- Or play it for real: finish onboarding, clear the first lesson, and the offer opens on the way
  back to the path.
- To see what production shows instead, add `?flags=` to the address. Any `flags` parameter turns
  the automatic offer off, which is the same switch capture scripts and critics already pass, so
  their screenshots keep showing the real product.
- State lives in memory only. A reload replays it.

## 5. The gate: localhost only, and how a test pins it

### 5.1 The rule

The preview renders only when both are true:

1. `import.meta.env.DEV` is true. Vite replaces it with a literal `false` in a normal production
   build, so the branch and everything it imports are deleted by the bundler. A build run with
   `--mode development` or `NODE_ENV=development` keeps it true, which is why rule 2 and the build
   pin both stay.
2. The page's hostname is `localhost`, `127.0.0.1` or `[::1]`, checked by the existing
   `isLocalHost` in `src/lib/appGate.ts`.

This is the same pair `App.tsx` line 416 already uses for the staff viewer. Either one alone is not
enough: a dev server opened from another machine on the network fails rule 2, and a production
build served from localhost (`vite preview`) fails rule 1.

Consequence to know: a phone on the same wifi does not see the preview. Check phone layout in
Chrome's device mode at 390 by 844.

### 5.2 The files

Everything for the preview lives in one folder, `src/game/paywallPreview/`:

| File | Holds |
|---|---|
| `flow.ts` | The five step ids, `normalizeStep`, next and back. Pure, like `onboarding/flow.ts` |
| `copy.ts` | Every word in section 4, including the strip text |
| `testBilling.ts` | The fixture: three `PlanPrice` rows and `fakeCheckout(plan)` |
| `PaywallPreview.tsx` | Default export. The five screens on one frame. Takes a `BillingPort` (section 7) |
| `OfferBridge.tsx` | Default export. Mounted by `UpsellHost` on localhost. Closes the waiting first-lesson offer and navigates to `#/app/pro/offer` |

The gate itself lives outside the folder, in `src/game/app/previewGate.ts`:
`previewAllowed({ dev, hostname }): boolean` and `autoOfferAllowed({ dev, hostname, search }): boolean`
(false when the address has a `flags` parameter). It is pure and holds no preview content, so it
ships, and `App.tsx` and `UpsellHost.tsx` import it statically without breaking test 3.

Edits outside the folder, each the smallest possible:

| File | Edit |
|---|---|
| `src/game/app/routes.ts` | A `{ kind: "pro"; step: string }` route, `parseHash` head `pro`, and `hrefForPro(step)` |
| `src/game/App.tsx` | `const PaywallPreview = import.meta.env.DEV ? lazy(() => import("./paywallPreview/PaywallPreview")) : null;` A `pro` route renders it only when `previewAllowed` is true, and otherwise redirects to the path. When allowed, the route is exempt from the onboarding redirect, like the galleries |
| `src/game/upsell/UpsellHost.tsx` | `const OfferBridge = import.meta.env.DEV ? lazy(() => import("../paywallPreview/OfferBridge")) : null;` Used in place of the sheet only when `autoOfferAllowed` is true and the offer is the first-lesson one |
| `src/lib/useDocumentTitle.ts` | A row for `app/pro`, title "Pro" |

The words `import.meta.env.DEV` must be written at each import site, literally, on the same
statement as the dynamic `import()`. A constant imported from the gate file would behave the same in
the browser but does not guarantee the bundler drops the chunk. `previewGate.ts` is the runtime
check on top of that, not a replacement for it.

In production, `#/app/pro/...` resolves and lands on the path. Every route still resolves, as the
route table requires.

### 5.3 The tests that pin it

`src/game/test/paywallPreviewGate.test.ts`:

1. **Truth table.** `previewAllowed` is true for dev plus each of the three local hostnames, and
   false for every other pair, including `dev: false` with `localhost`, `dev: true` with
   `192.168.1.20`, `dev: true` with the GitHub Pages host, and `dev: true` with
   `localhost.example.com`.
2. **Auto offer.** `autoOfferAllowed` is false whenever the search string carries `flags`, with or
   without a value.
3. **One way in.** Reads every `.ts` and `.tsx` under `src/` (source text, the way
   `upsellWiring.test.ts` does). Any file outside the folder that mentions `paywallPreview/` must
   be `App.tsx`, `UpsellHost.tsx` or a test, and every such line must contain both
   `import.meta.env.DEV` and `import(`. A static import of the folder fails the test.
4. **No money path.** No file in the folder contains `startCheckout`, `openBillingPortal`,
   `functions.invoke`, `getSupabase`, `stripe.com`, `<input`, `localStorage`, `trackChoice`,
   `data-track` or `analytics`. The preview runs against the real Supabase project, so a tracked
   click would count the owner's test as `started_checkout` in `analytics_funnel_weekly`.
5. **No typed price outside the fixture.** `PaywallPreview.tsx` and `copy.ts` contain no currency
   symbol followed by a digit and no `amount:`.
6. **Fake checkout stays home.** `fakeCheckout` returns a URL that starts with `#/app/pro/` for
   each of the three plan keys.
7. **The strip is on every step.** Rendering each of the five steps finds the strip text.
8. **The copy obeys the text rules.** Every string in `copy.ts` is 20 words or fewer per sentence
   and has no em dash, semicolon, emoji or banned word from TEXT-RULES rule 17.

Existing tests that must stay green: `onboardingFlow.test.ts`, `upsellRule.test.ts`,
`upsellNote.test.ts`, `upsellWiring.test.ts`, `upsellCopy.test.ts`, `src/test/proCheckoutGate.test.ts`.

**The build pin.** A script, `scripts/check-paywall-preview-absent.mjs`, reads the build output and
fails if it finds the string `bb-paywall-test-preview` (a `data-` attribute on the strip, kept out
of `copy.ts` so it survives rewording), the strip text, "Test price", "Pretend the payment worked"
or the fixture amounts in the shape the fixture writes them. It scans the folder that is really
published, and it runs at the end of `build` in `package.json`, so every build is checked and not
only `publish:site`.

### 5.4 If the gate ever failed

It still could not take money. The preview has no call to any Edge Function. And the server refuses
on its own: `stripe-checkout` returns 403 `checkout-closed` to everyone who is not staff while
`PRO_CHECKOUT_OPEN` is not exactly `true`, and refuses a live key while closed
(`supabase/functions/_shared/checkoutGate.ts`).

## 6. Security and budgets

| Question from DESIGN-FIRST | Answer for the test preview | Answer at go-live (section 7) |
|---|---|---|
| Which table | None. Nothing is stored | `entitlements`, `billing_customers` (migration `20260907120000_billing.sql`) |
| Which RLS policy | n/a | Select-own only. No write policy at all |
| Who writes | n/a | `stripe-webhook` on the service role, and nothing else |
| What enforces money or access | n/a, no money path exists | `stripe-checkout` (`checkoutGate.ts`), Stripe itself, and the webhook. The browser's Pro check only decides what to draw |
| Secrets | None. No `VITE_` variable is added | Stripe keys stay Edge Function secrets |

Budgets: zero bytes added to the production bundle (pinned by the build script). In dev the preview
is one lazy chunk, fetched on first visit to a `pro` route. No new dependency. No chemistry is
shown on any of these screens, so nothing here needs RDKit.

Motion: every animated element has a still fallback under `prefers-reduced-motion` (a 150 ms
crossfade, `REDUCED_CROSSFADE_MS`). Buttons and chips are 44 px or taller. Text is 4.5:1 or better
on its surface, measured, including the "Test price" tag and the strip.

## 7. The seam for real Stripe

The paywall screens never talk to billing directly. They take one object:

```ts
// src/game/paywallPreview/testBilling.ts today, src/lib/billing.ts types throughout
export interface BillingPort {
  readonly mode: "test-preview" | "live";
  readonly prices: readonly PlanPrice[];      // empty means "not on sale yet"
  readonly loading: boolean;
  begin(plan: PlanKey): Promise<CheckoutResult>;  // the plan KEY only, never an amount
}
```

Today the only implementation is the test one: fixture prices, and `begin` returns
`{ ok: true, url: "#/app/pro/checkout" }`.

Going live is four moves, none of which puts a price or a secret in the client:

1. **A live port.** `prices` and `loading` from `usePlanPrices()`, `begin` is `startCheckout`. Both
   exist in `src/lib/billing.ts`. The plan key goes over the wire and the server looks up the price.
2. **Move the screens out of the gated folder** (to `src/game/paywall/`) so they ship. The fixture,
   the fake checkout step, the strip and the "Test price" tag stay behind in `paywallPreview/`. With
   `mode: "live"` the screens draw none of them, and an empty `prices` draws "Pro is coming soon."
   (the existing `CHECKOUT_REFUSALS` wording) with no number.
3. **Send buyers back to the game.** `stripe-checkout` returns to `#/d/subscriptions?checkout=done`
   today. Add an optional `from: "game"` to the request body. The server maps that one allowed
   value to `#/app/pro/done?checkout=done` and `#/app/pro/cancelled?checkout=cancelled`. The client
   never sends a URL.
4. **Make `done` wait for the webhook.** A return address proves nothing. The live `done` screen
   reads `useEntitlements()` until a live row appears and only then says "Pro is on. The ads are
   gone." While waiting: "Finishing up." / "This takes a few seconds." If no row shows after 20
   seconds: "Pro can take a minute to show up." with "Back to my path". The fake `done` in the
   preview skips the wait because there is no row to wait for.

Switching Pro on for everyone stays what `STRIPE.md` says: create the products, set
`PRO_CHECKOUT_OPEN=true` with live keys. That is the owner's step, and the open copyright question
at the foot of `STRIPE.md` (course material that is not the owner's to sell) comes before it.

Until then, staff can already run the real path with a Stripe test card from the plans card on the
site, and that is separate from this preview.

## 8. Full-screen Bloom moments, for the animation builder

Blueberry's own motion language, so these do not read as anyone else's:

- **Bloom is a berry, so Bloom rolls, drops, bounces and ripens.** No arms-up poses borrowed from
  other mascots, no costumes as the punchline.
- **Squash and stretch keep volume.** Use `poseAt` in `berryBehaviour.ts`. Never scale one axis by
  hand.
- **The particle is the lone pair.** Small dots in twos, flat fill, popping outward and settling.
  It already exists as `LONE_PAIR` in `bloomMotion.ts`. No rectangle confetti, no glow.
- **One Bloom on screen.** Hide the HUD or path Bloom while a full-screen one plays.
- **One flat ground colour per moment**, from the theme tokens, filling the whole screen edge to
  edge. Flat fills, ledge shadows on buttons, no gradients behind text.
- **Order of arrival:** Bloom and the headline, then the reason line, then the reward moves to its
  counter and the counter ticks, then the button rises. The button is on screen by 1.2 s at the
  latest, and a tap anywhere before that jumps to the settled frame.
- **Reduced motion:** the settled frame crossfades in over `REDUCED_CROSSFADE_MS`. Nothing moves.
- Every duration is a named constant in `bloomMotion.ts` with the `@__PURE__` mark. Each moment
  stays a lazy chunk.

| # | Moment | Builds on | Motion brief |
|---|---|---|---|
| 1 | Onboarding welcome | `Hero` in `onboarding/Frame.tsx`, behaviour `wave` | Bloom drops in from above, lands with one squash, opens the closed-eye smile carried over from the loader, and waves once as the greeting pops from the shoulder |
| 2 | Bonding beat (`intro`) | same `Hero`, behaviour `leanIn` | Bloom leans toward the reader once, settles, then only breathes, so the line gets read |
| 3 | Hand-off into the first lesson | new, reuses the loader's jump and lift | Bloom squashes, jumps in an arc, and the ground lifts like the loader's curtain to show the lesson's first screen underneath |
| 4 | Lesson cleared | `BloomLessonComplete`, `BloomCatch`, `BloomXpFlyer`, and the bare ending in `PracticeRunner.tsx` | Bloom rolls in from the left edge, pops upright with a squash, eyes close into the smile, the XP chip rises to its counter and the coins arc into Bloom's catch |
| 5 | Unit cleared | `BloomUnitComplete`, `CelebrationPage` kind `unit` | The unit's colour rises from the bottom edge to fill the screen, Bloom rides up on it holding the unit badge, and lone-pair dots circle once and settle into the badge |
| 6 | Streak | `StreakScreen` | The day count rolls from yesterday's number to today's, Bloom bounces once on the tick, and today's mark on the week row ripens from pale to full blue |
| 7 | Chest | `ChestOpening`, behaviour `peek` | The chest slides up from the bottom edge and rocks twice, Bloom peeks over the lid, the lid pops and each reward arcs to its own counter with one tick per landing |
| 8 | Pro thanks (test preview only for now) | `PaywallPreview` step `done`, mood `cheer` | Bloom bounces twice and settles into `proud`, lone-pair dots pop outward once, and nothing flies to a counter because nothing was earned |

Not in this list because they exist and were not asked for: level up (`BloomLevelUp`), rank up,
the combo interstitial. The loader is off limits here (`documentation/BOOT-LOADER-BLOCKER.md`).
Row 1 only assumes the loader ends on the closed-eye smile.

## 9. Build order

1. `app/previewGate.ts`, `paywallPreview/flow.ts` and `paywallPreviewGate.test.ts` cases 1, 2 and 6. Pure, no UI.
2. `copy.ts`, `testBilling.ts`, `PaywallPreview.tsx`. Test cases 4, 5, 7 and 8.
3. The four outside edits in 5.2, then test case 3 and the build script.
4. The `why` reply lines and the one-line hand-off change in `Onboarding.tsx`. Update
   `onboardingFlow.test.ts` if it pins the navigation target.
5. The eight moments in section 8, one lazy chunk each, row 4 first because the first lesson ends
   on it.
6. Phone screenshots at 390 by 844 of all five paywall steps and each onboarding step, checked for
   44 px targets and contrast.

Steps 1 to 3 do not depend on step 5. The paywall works with a still Bloom.

## 10. Questions for the owner

1. **Free forever.** May the offer screen say the free rows stay free for good, or only "today"?
   The draft uses your existing line, "Everything on the site today stays free."
2. **What Pro adds.** Only "No ads" is gated today. Which other features, if any, become Pro?
   The plans card on the site also lists mechanism practice and importing notes, which are free in
   the game now.
3. **Real prices** for monthly, yearly and the semester pass. They go into Stripe, never the code.
4. **Straight into the lesson.** After "Take me in", the draft opens the first lesson directly
   instead of the path. One line to reverse.
5. **A trial.** None is drawn. Say so if you want one and the plans step gains a dated timeline.
6. **Step 2 wording**, "Nothing here is a test.", three screens before a quiz.
7. **The copyright question** in `STRIPE.md` still comes before any real charge.

## 11. Team review

A = accepted, R = rejected, P = accepted in part.

Teaching assistant

| # | Point | | Reason |
|---|---|---|---|
| T1 | Two false lines | A | "Nothing here is a test." is cut with the `intro` step. "Mistakes never cost you anything." is replaced (12.2). The lesson rule stays as lesson-parts wrote it |
| T2 | Specify "Not cleared yet", force a simple first lesson | A | The first lesson carries the conversion, so it has to be one that clears at 2 (12.3) |
| T3 | Too many screens before chemistry | A | Four steps before the first lesson in place of eight (12.1) |
| T4 | "Not covered yet" as a normal answer, result worded as a plan | A | Replaces "Skip this one". The result names where they start (12.2) |
| T5 | "Next lesson" first, offer cut to one sentence | A | The six-row table moves behind a quiet link on the offer screen |
| T6 | Goal in lessons, drop "Casual", check the `why` replies | A | Goal is asked in lessons a day after the first clear. Replies reworded to what is true |

Professor

| # | Point | | Reason |
|---|---|---|---|
| P1 | True replacements at the copy gate | A | Same as T1. Candidates are in 12.2 and still pass the owner's gate |
| P2 | Place conservatively, no marks during placement | A | A lesson is skipped only on 2 right answers on its idea. "Not covered yet" counts as not known |
| P3 | First lesson clearable, no Pro ask after a lesson that was not cleared | A | Same as T2. The ask is armed only by `node_cleared` |
| P4 | One ending order in both docs | A | Wrap, then Bloom, then streak, then the Pro ask on the path. lesson-parts already puts the celebration after Wrap, so only this doc changes |
| P5 | `why` replies promise coverage, default course | A | Replies reworded. "Curiosity" and "Surviving my course" already fall back to `orgo_2` in `resolveStart`, now stated |
| P6 | No ad slot inside a lesson on the free plan, recompute the goal line | A | Pinned by a test. The pacing line is now the thing asked, so no division is left to get wrong |

Security

| # | Point | | Reason |
|---|---|---|---|
| S1 | `gate.ts` location contradicts test 3 | A | Moved to `src/game/app/previewGate.ts` (5.2 edited) |
| S2 | DEV is not false in every build, widen the build pin | A | 5.1 and 5.3 edited. The pin runs from `build` |
| S3 | Preview clicks must not reach analytics | A | Three strings added to test 4 (5.3 edited) |
| S4 | Client gates can be undone, so do not sell locked lessons | A | The candidate rows carry a "needs a server" mark. Nothing new is gated in the client |
| S5 | Go-live: `from` as an exact enum, server-built return URL, `done` deaf to the query | A | Added to section 7's list as 12.6. Not built in this run |
| S6 | Onboarding answers are stored against the account | P | Stated in 12.5, with the two tests. Retention and deletion are the owner's to set (question 9) |

Business

| # | Point | | Reason |
|---|---|---|---|
| B1 | Merge, move and fold steps, first question inside 90 s | A | Same as T3 |
| B2 | Hold the lesson-one ask, add a candidate fixture | P | The fixture is added. The ask stays on localhost so the owner can see it, as he asked, but it is one sentence and does not block "Next lesson". Production is unchanged |
| B3 | Promises contradict the lesson design | A | Same as T1, decided once: the lines change, the lesson rule stays |
| B4 | First lesson short and clearable, no dead card | A | Same as T2 |
| B5 | Semester pass first, question the yearly plan | P | Pass listed first. Dropping yearly is the owner's call (question 8). Tying the line to the `why` pick is rejected: it adds four more lines to check for coverage promises |
| B6 | A share action, and how often the ask shows | P | Frequency rule accepted (12.4). Share is one quiet button with no reward, built last, and cut if the owner says no (question 10) |

## 12. Build brief (a): onboarding and paywall builder

Sections 4 to 7 as edited still stand for the paywall files, gate and tests. This brief lists what
changed. Every new student-facing line goes through `draft()` and must pass
`scratchpad/gauntlet/TEXT-RULES.md`.

### 12.1 Steps

Before the first lesson, four steps: `welcome`, `why`, `placement`, `start`.

- `welcome` takes the one line worth keeping from `intro`: "I will be right here the whole way."
  `INTRO_NOTE` is deleted.
- `start` shows the course strip from `overview` with "You start here" above the two choices.
- Legacy hashes: `intro` maps to `welcome`. `hear`, `overview` and `goal` map to `start`.
  `SKIPPABLE_STEPS` becomes empty. `COMMITMENT_STEPS` stays empty.
- Until a goal is picked the existing default goal applies.
- Target: first placement question on screen within 90 seconds of "Get started". Check by hand.

### 12.2 Copy changes (all behind the owner's gate)

| Where | Old | New |
|---|---|---|
| `intro` | "Nothing here is a test." | cut |
| `placement` intro, second line | none | "This only picks where you start." |
| `placement` button | "Skip this one" | "Not covered yet" |
| `placement` result, placed | "That is your starting point." | "You start at %lesson." |
| `placement` result, start | "We will start you at the beginning." | "You start with lesson one." |
| `goal` ask | "How much chemistry a day?" + XP tiers | "How many lessons a day?" with chips "1 lesson", "2 lessons", "3 lessons" |
| `goal` note | "Mistakes never cost you anything." | "You can try a lesson again any time." |
| `why` reply, Orgo II exam prep | "Then we train for that exam." | "Then we build it up one idea at a time." |
| `why` reply, DAT / MCAT | "Then we cover what those tests ask." | "Then we start with the core ideas." |
| `why` reply, Surviving my course | unchanged | "Then we take it one lesson at a time." |
| `why` reply, Curiosity | unchanged | "Then we follow what interests you." |

Before shipping the goal note, confirm in code that a retry is free under the charge rule. If it
is not, drop the note and report it. The goal tiers keep their ids. Store the XP target as lessons
times 24 (a flawless simple lesson, `packages/economy/src/rules.ts`, not edited).

Placement rules: no right or wrong marks and no verdict faces while it runs. "Not covered yet"
scores as not known. A lesson is skipped only on 2 right answers on that lesson's idea. If the pool
cannot ask an idea twice inside the cap, do not skip it.

### 12.3 First lesson and what follows

- `finish()` navigates to a lesson, not the path. The lesson is the nearest simple lesson with
  parts (clears at 2) at or below the placed point. For "Right at the start", or if none resolves,
  the first lesson of the course. "Where I tested" gets no exception.
- Cleared: Wrap (not skippable by the celebration), then the Bloom moment, then the streak screen
  on the first clear of the day, then the path. `lesson-parts.md` makes "Next lesson" the main Wrap
  button. That tap plays the Bloom moment on the way and does not add a second "Next lesson" stop:
  the moment settles by 1.2 s, any tap skips it, and its one button continues to where Wrap pointed.
- "Clears at 2" means the simple-lesson clear rule in `lesson-parts.md` (2 or 3 right on 2 ideas,
  no reset). Read the rule from there, do not restate the number in code.
- Not cleared: the lesson-parts card with "See the idea again" and "Try again", Bloom `calm`. No
  streak screen, no celebration, no Pro ask, no goal or hear ask.
- The first streak screen carries the goal chips on the same screen. Not a new stop.
- "How did you hear about us?" is one card on the path after the first clear, shown once. Closing
  it sends nothing.
- Share: one quiet "Tell a friend" button on the streak screen. `navigator.share`, with copy link
  as the fallback. No reward is promised. Build last.

### 12.4 Paywall changes

- `offer`: bubble "You finished your first lesson.", one line "Pro removes ads. Everything else
  stays free.", button "See Pro plans", quiet "Not now", quiet link "See what is free" that opens
  the table from 4.1.
- A second fixture, `candidateRows`, shown under a toggle "Show ideas for Pro (not decided)". Each
  row wears a "Not decided" tag. Rows: only the two the site's plans card already names (mechanism
  practice, importing notes), each marked "needs a server before it can be sold". Add none.
- `plans`: order is semester pass, monthly, yearly.
- Frequency: the automatic ask shows once, after the first cleared lesson. After "Not now" it does
  not show again that day. It follows a cleared lesson only, armed by `node_cleared`.
- Production keeps today's sheet. Nothing new is gated in the client.
- New test: no ad slot renders inside a lesson, hint or feedback screen for a free account. If one
  does today, report it and do not hide it quietly.

### 12.5 Privacy (state it, pin it)

Students are signed in before `#/app`, so each onboarding pick and each placement answer is stored
in `analytics_events` against their account once they have agreed to analytics
(`Onboarding.tsx`, `set()`). Rules: the consent ask comes before `why`. Find where it is asked
today. If it comes later, report it and send nothing from onboarding until it has been answered.
With no consent nothing is sent. A skip or a close sends nothing. No free-text field anywhere in the flow. Two tests: no
`trackChoice` fires before consent, and no `<input type="text">` or `<textarea` in `onboarding/`.

### 12.6 Go-live additions to section 7 (not built now)

`from` is checked on the server as an exact enum and anything else is refused. The return URL is
built from the server's own site setting, not from Origin or Referer. The live `done` screen
ignores `?checkout=done` and reads the entitlement row only. Tests: live `done` with no row does
not render "Pro is on", and the moved screens contain no "Pretend" string.

### 12.7 Order and done

1. `app/previewGate.ts`, preview `flow.ts`, gate tests 1, 2, 6.
2. Preview copy, fixtures, `PaywallPreview.tsx`, tests 4, 5, 7, 8.
3. Outside edits from 5.2, test 3, the build pin in `build`.
4. Onboarding: steps, copy, placement rules, first-lesson target. Update `onboardingFlow.test.ts`.
5. Post-clear: goal chips on streak, hear card, frequency rule, ad test, privacy tests, share.
6. Phone screenshots at 390 by 844 of every step, 44 px targets and 4.5:1 contrast checked.

Done when `npx tsc -b` is clean, the tests named in 5.3 and here are green, and the build pin
passes on a real `npm run build`.

## 13. Build brief (b): Bloom animation builder

The motion rules at the top of section 8 stand. What changed:

- **Order after a cleared lesson:** Wrap, then lesson cleared (row 4), then streak (row 6). Row 4
  mounts after `WrapPart`, not on the in-a-row card in `PracticeRunner.tsx`, which lesson-parts
  replaces. It must not cover or cut short the Wrap.
- **Row 2 is cut** with the `intro` step. Row 1 ends with the lean-in from row 2, once, then Bloom
  breathes.
- **Row 4 has one button** that continues to where the Wrap button pointed ("Next lesson" or the
  path). On screen by 1.2 s, and a tap anywhere jumps to the settled frame. No second chooser.
- **New row 9, not cleared:** no full-screen moment. Bloom small and `calm` beside the card, one
  slow breath, no sad face, no particles.
- **Row 6** leaves room for three goal chips and one quiet button under the week row on a 390 by
  844 screen. The bounce on a goal pick does not grow with the size of the goal.
- **Row 3** lands on the first lesson's first screen. The lesson is chosen by brief (a), so take
  the target as a prop.
- **Row 8** stays inside `paywallPreview/` and is not imported from anywhere else.

Build order: row 4, row 3, row 1, row 6, row 9, row 8, then rows 5 and 7. One lazy chunk each.
Every duration is a named constant in `bloomMotion.ts`. Each moment has a still frame under
`prefers-reduced-motion`. Phone screenshots of each settled frame. Do not touch the loader.

## 14. Owner questions added by the review

8. **Two plans or three.** The team suggests the semester pass and monthly only. Yearly is still
   drawn.
9. **Onboarding answers.** How long are they kept, and how does a student ask for them to be
   deleted? Nothing is written down today.
10. **"Tell a friend".** One quiet button on the streak screen, no reward. Keep or cut?
11. **The new lines in 12.2**, most of all the two that replace "Nothing here is a test." and
    "Mistakes never cost you anything."

## 15. Changes after the blind critic round (30 Nov 2026), for the owner to accept or reverse

Two blind critics picked the bar. Both named the same gap: the test labels sat on the screens a
student would see, and the three test prices contradicted each other. What changed, and where it
departs from sections 4 and 12.4:

- Every "this is a test" line now lives in the dark strip at the top ("Test preview. Localhost
  only. No money moves." plus one line per step). The "Test price" tags and "Test checkout"
  wording under the strip are gone. The two checkout buttons still say "Pretend".
- Test prices are $24 once, $6 a month and $36 a year in place of $3, $1 and $2 (4.2). They are
  still made up and still not a decision. They only agree with each other. They live in
  `testBilling.ts` and nowhere else.
- `offer` shows the Free and Pro table on the screen, not behind "See what is free" (12.4). Heading
  "Study with no ads." "No ads" is still the only Pro row.
- "Show ideas for Pro (not decided)" moved into the strip.
- Placement: Bloom sits beside the question count and no longer rises over Check. A long stem is
  shown as setup, then the ask in bold, with no word changed. A typed-answer question shows one
  Check, not two.
