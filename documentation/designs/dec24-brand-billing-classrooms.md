# Logo, loader titles, billing, trust, goals, classrooms, Claude connections, fast motion

| | |
|---|---|
| State | Design brief. Nothing here is built. Research and screenshots only, no source edits |
| Written | 24 Dec 2026 |
| Screenshots | `C:/Users/zeusa/Downloads/Projects/grignard/reports/refs-dec24/` (27 files, named `NN-app-what.jpg`; each is cited below with its Mobbin link) |
| Reads with | `documentation/STRIPE.md`, `documentation/designs/classrooms.md`, `documentation/designs/feed-and-classrooms-brainstorm.md` |
| Not legal advice | Section 4 summarises laws so you know what to ask. It is not legal advice. Have a lawyer read the Terms and Privacy Policy before the first live charge |

**The 21st.dev links did not load.** All four `21st.dev/ref/live-screen-*` pages (Dub, Glide,
Going, Monarch) open a "Sign in to 21st" wall for a machine, so nothing on them could be read. The
Kokonut Smooth Drawer page was not tried, because its code is already in your pasted text. In their
place I found the same apps on Mobbin: Dub, Glide and Monarch are all there. Going is not, so the
Going layout is shown by three close matches (Grammarly, Bonsai, Webflow).

---

## 1. Logo hover: BLUE BERRY flips to HOME PAGE

### 1.1 How it works today

There are two logos, and only one of them flips.

- **The game's rail logo** (`src/game/app/ui/BrandMark.tsx`, CSS in `src/game/app/ui/tabs.css`,
  `.brand-mark`). Bloom sits on a pale disc, with "Blue" stacked over "Berry" beside it. Every
  letter is a cell exactly one line tall. Each cell holds two copies of its letter, face A and
  face B below it. On hover or keyboard focus, each cell slides up by one line
  (`translateY(-100%)`). That takes 500 ms on `cubic-bezier(0.76, 0, 0.24, 1)`, and each letter
  starts 18 ms after the one before it (`--i`). Face B is the same letter in the other line's
  colour, so today the "flip" is a roll that swaps the two blues. Rolling only happens on a real
  pointer (`@media (hover: hover) and (pointer: fine)`). With reduced motion the colours swap and
  nothing moves. The link reads "Blueberry website" and goes to `#/`, which is the website.
- **The website's header logo** (`src/components/ui/site-nav.tsx`). Bloom and the single word
  "Blueberry" sit in the same white card with a lip. It lifts 1 px on hover. It does not flip.

### 1.2 What changes

Face B stops being a copy of the letter. It becomes the destination, written in the same font,
weight and size (`var(--font-display)`, 900, 1.625rem, `-0.03em`):

```
 rest                         hover / focus (500 ms roll, 18 ms stagger)
 +------+  Blue               +------+  Home
 | Bloom|  Berry      --->    |  <-  |  Page
 +------+                     +------+
```

- **Top line:** `B l u e` rolls to `H o m e`. Both have four letters, so it is one cell per letter.
- **Bottom line:** `B e r r y` rolls to `P a g e` plus an empty fifth cell. Each cell keeps face A's
  width, so the lockup does not change width mid-hover. "Page" reads a little short on the right,
  which is the same thing Dat Bootcamp's "back" does.
- **The back arrow:** Bloom's disc is a cell too. Bloom rolls up out of the disc and a left arrow
  (`←`, drawn as an SVG stroke in `--brand-top`) rolls in from below. The disc goes first (`--i: -1`),
  so the eye reads the arrow, then "Home", then "Page". That is the Dat Bootcamp "logo turns into
  back" feeling, without a second element appearing.
- **Colour:** face B keeps today's two-tone swap: "Home" takes Berry's deep colour and "Page"
  takes Blue's. The roll still trades the tones, so it still looks like the logo you picked (logo C).
- **The website header** switches from the single word to the same stacked BrandMark, so both
  logos behave the same way. Until that happens, the flip lives only on the rail.

### 1.3 States and timings

| State | What shows | Timing |
|---|---|---|
| Rest | Bloom, Blue / Berry | none |
| Hover (pointer, website) | Arrow, Home / Page | 500 ms roll, `cubic-bezier(0.76,0,0.24,1)`, 18 ms per letter. The whole thing ends in about 680 ms |
| Hover out | Rolls back | Same curve and the same 500 ms, staggered in reverse order (last letter first), so it unrolls the way it rolled in |
| Keyboard focus (`:focus-visible`) | Same as hover | Same. A keyboard user gets the same preview of where the link goes |
| Press | Card sinks 4 px, lip goes to 0 | 80 ms, as today |
| Quick pass (the pointer crosses in under ~120 ms) | Optional: no roll | Add `transition-delay: 60ms` to the first cell only. That stops the logo flickering when the mouse crosses it on the way to the tabs |
| Touch (phone, iPad without a mouse) | Never flips | Already handled by the `hover: hover` query |
| Reduced motion | Faces swap instantly with no movement: Home / Page and the arrow appear in place | 0 ms, or a 120 ms opacity cross-fade (opacity is allowed under reduced motion) |

### 1.4 In the app: a tap goes to the Path, and asks first if work would be lost

- **The link target changes.** Inside the game (`#/app`), the rail logo goes to the Path, not the
  website (today: `href="#/"`, label "Blueberry website"). The website keeps the home page.
- **No hover in the app.** On a phone or touch iPad there is no flip. On a desktop inside the
  game, see open question Q1.
- **Mid-lesson.** If the student is in a lesson, the tap runs the lesson's own exit, so the logo is
  the X by another name. `LessonLeave` (`src/game/resume/LeaveSheet.tsx`) already does the right
  thing. If the bookmark holds at least one answer, it opens the "Progress saved" sheet with
  **Keep going** as the main key, and Escape or the backdrop does the same. If nothing has been
  answered, it leaves at once. The sheet also says that XP, diamonds and the streak are only paid
  once the lesson is finished. The logo has to call the same `exit` the X gets, so the two can
  never disagree.
- **Mid-deck.** It is not confirmed that a deck session saves its place the way a lesson does.
  If it does, reuse the same sheet. If it does not, the sheet must say plainly what is lost
  ("You've done 12 of 30 cards. Leaving ends this round."), with Keep going as the main key.
- **Mid-quiz (classrooms, later).** A timed class quiz must never be left by a logo tap. Hide the
  logo, or make it a no-op, while a closed-book quiz runs.

### 1.5 Accessibility

- **The accessible name describes where the link goes. It does not follow the hover.** Screen
  readers do not hover, so a name that changes on hover tells them nothing. The name changes with
  context:
  - Website: `aria-label="Blueberry, home page"`
  - App, nothing at stake: `"Blueberry, go to your path"`
  - App, mid-lesson with saved answers: `"Blueberry, leave lesson. Your answers are saved"`. The
    sheet then opens as a `<dialog>`, and focus returns to the logo when it closes (LeaveSheet
    already keeps the dialog mounted for this).
- Keep `aria-hidden` on the BrandMark art. The link's label carries the name.
- The `title` tooltip matches the label, or is dropped.
- The target stays at least 44 px tall (`--hit-min`), as today.
- Do not announce the flip. It is decoration over a link whose name already says the destination.

---

## 2. The loader as a title treatment

### 2.1 What the loader actually does

In the boot loader (`index.html`, `#boot`, `.boot-*`), Bloom runs a 5.4 s cycle of six moves:
hop, hop, flip, wiggle, big hop, double hop. Each landing squashes on the berry's own bottom edge
and the shadow shrinks and grows under it. The wordmark is drawn as if written (`boot-write`: a
stroke dash, then a fill, 110 ms apart per letter). When the page is ready, Bloom leaves in one
arc and lands on the Path's Bloom while the ground lifts like a curtain (`carry()`). Everything
animates `transform` and `opacity` only, and every move has a reduced-motion branch.

The piece you described, "the blueberry jumps in on the side", is that arc landing: Bloom comes in
from outside the frame and lands next to something.

### 2.2 Six places it could become a title

| # | Where | The beat | Notes |
|---|---|---|---|
| A | **Unit opener** ("Unit 4 · Alkenes") | The unit title writes on letter by letter (`boot-write`). Bloom hops in from the left edge in one arc, lands beside the first letter with a squash, then blinks once | The strongest fit. A unit start is rare enough to earn 1.2 s, and the title is the one thing on the screen. Tap anywhere skips |
| B | **Lesson complete** | "Lesson complete" drops in. Bloom jumps in from the side and lands on the end of the word, wiggles (move 4) and holds | Check it against the existing finish screen first: if Bloom already celebrates there, this would draw it twice |
| C | **Sign-in hero** (the glass sign-in) | The wordmark writes on, and Bloom arcs in and settles beside it as the form fades up | Only on a cold visit. Signing in a second time skips straight to the form |
| D | **Ad video end card** | Black to ground colour, wordmark write-on, Bloom arcs in and lands, then the URL and "Free to start" | Rendered as video, so it can be the full 2 s. The same CSS keyframes can be recorded to frames, so the ad and the site match exactly |
| E | **Goal reached / exam day** | "Exam day" or "Goal met" title, with Bloom doing the big hop (move 5) beside it | Ties into section 5 |
| F | **Class joined** | "You're in Orgo II" with Bloom landing beside the class name | Small and one-off. Good for the join confirmation in section 6 |

Also possible: the 404 page (Bloom hops in and looks around) and empty states.

### 2.3 Recommendation

Build one small component, `BloomTitle`, out of the loader's existing classes and keyframes. It
should use CSS only, with no new library and no WebGL. It takes a title string and a side to land
on. Ship it first as **A (unit openers)** and **D (ad end card)**:

- Unit openers are where a title earns the time.
- The ad end card is where the brand needs to be recognised.
- Both are one-off moments, so the motion never becomes something a student waits through.

Rules:

- The rail rule in `Shell.tsx` (never draw Bloom twice on one screen) applies, so the title's
  Bloom replaces any other Bloom on that screen.
- Skippable on tap.
- Under 1.2 s in the app.
- With reduced motion, the title and Bloom appear in place with a 150 ms fade.

---

## 3. Billing and plans: settings for students and for admin

### 3.1 What the references show

| File | What it shows | Take | Leave |
|---|---|---|---|
| `01-dub-choose-plan-monthly-yearly.jpg` ([Mobbin](https://mobbin.com/screens/61a776ad-d2ec-4bb7-a54f-f3bd1906d1f7)) | Three plan cards. A segmented "Monthly / Yearly (2 months free)" pill sits above them | The sliding pill, and naming the saving in the toggle itself | The three-tier grid. We have one paid tier plus a pass |
| `02-dub-settings-billing-usage.jpg` ([Mobbin](https://mobbin.com/screens/b94b53c5-6d93-4688-8110-83bad860999f)) | Settings > Billing: plan name, billing cycle dates, Upgrade and View invoices at top right, usage bars | Plan name and the cycle dates in one header line. View invoices beside the main action | Usage meters (we have no metered usage) |
| `03-dub-billing-manage-cancel-menu.jpg` ([Mobbin](https://mobbin.com/screens/2206390c-70e3-401c-bcf9-71b1338256c3)) | A "..." menu with Manage subscription and Cancel subscription | Cancel sits at the same depth as Manage, not buried | Hiding it in a menu at all. Ours should be a visible button (section 4) |
| `04-glide-choose-upgrade-plan.jpg` ([Mobbin](https://mobbin.com/screens/c3e6c4f4-a42d-4ff4-b7a9-e250d4c74202)) | An upgrade dialog: stacked rows, each with an icon, name, one-line pitch and price, a selected outline, then Cancel and "Continue to Billing" | **The phone and in-app upgrade.** Rows, not cards, so it fits 390 px. One selected outline. The main action says where it goes | "View details" links in every row |
| `05-monarch-ios-trial-timeline-plans.jpg` ([Mobbin](https://mobbin.com/screens/f4f97ca0-8e85-4609-8f21-c5c9902171d4)) | "How your free trial works": Today / In 6 days we'll email you / In 7 days you're charged, then the plan picker | **The honest trial timeline.** Copy it almost exactly | The "save 30% more" urgency button |
| `06-monarch-web-goals-trial-bar.jpg` ([Mobbin](https://mobbin.com/screens/d1f47a94-1ee5-48a3-bd7f-a3faa527acb7)) | Bottom of the sidebar: "Free trial (Plus) · 4 days left" with a green bar on a lighter panel | **The thing you liked.** Days left, always visible, calm | |
| `09-grammarly-trial-checkout-timeline.jpg` ([Mobbin](https://mobbin.com/screens/e250c0e0-7793-4c90-970d-3180a0ad5bdd)) | Order summary on the left with "Today's order $0", "How your trial works" Today / Day 5 / Day 7, and the card field on the right. Plain renewal terms under it | The closest public match to the Going layout. The legal paragraph under the button is the California-style disclosure (section 4) | |
| `10-bonsai-trial-checkout-split.jpg` ([Mobbin](https://mobbin.com/screens/fe3d42b4-9ada-42c1-8275-8f0dce118adb)) | Card form on the left. Plan choice, "Amount due today $0" and the exact charge date on the right | Naming the real date ("you will be billed on October 16") | Coupon field on day one |
| `11-webflow-payment-order-summary.jpg` ([Mobbin](https://mobbin.com/screens/cd26a0ee-ed16-4cca-a50e-e33d95487e6f)) | Full-screen modal with the payment form and an order summary, and the button reads "Pay $28.00 USD now" | The button states the amount | |
| `12-talabat-ios-upgrade-bottom-sheet.jpg` ([Mobbin](https://mobbin.com/screens/9324749e-14aa-45af-85f7-9bf13b708e8a)) | Bottom sheet over the page: "Your free trial continues on your new plan. Auto-renews at X on 21 August 2026" | The phone upsell as a sheet (your Kokonut Smooth Drawer), and the renewal line in plain words | The card-fee small print |
| `13-neuecast-ios-upgrade-sheet.jpg` ([Mobbin](https://mobbin.com/screens/38793f5f-cc2d-4917-8f63-8e1fdbb60374)) | A sheet with an honest indie pitch ("we don't have investors...") and "Only $9.99/year · Cancel anytime" under the button | The voice. Sounds like you | |

### 3.2 Where things live

Website and desktop app:

```
Settings
  Account
  Billing  >  Plans                            [ Monthly | Yearly ]   <- pill, top right
  Goals
  Connections
  ...
```

- **Settings > Billing** (the Dub page, cut down). The header shows the plan name and "Renews on
  12 Jan" or "Trial: 4 days left", with **Change plan**, **Invoices** (Stripe portal) and
  **Cancel** all visible. Below that is the Monarch trial panel (3.4). Below that, payment method
  and invoices, both handled by the Stripe customer portal (`openBillingPortal`, already built).
- **Settings > Billing > Plans** (the breadcrumb you liked). Two cards, both from
  `subscription-plans.tsx`:
  - **Pro.** The Monthly/Yearly pill switches this card between `pro_monthly` and `pro_yearly`.
    `pro_yearly` is a key the functions already accept, so the pill is the place to show it.
  - **Semester pass.** "One payment. Pro for 6 months. Does not renew." The pill does not touch
    it.
- **The pill:** two segments with a white pill that slides between them. Slide it with
  `transform: translateX()` only, 220 ms, on the house spring. The "Yearly" label carries the
  saving ("Yearly · save 2 months"), worked out from the two numbers `stripe-prices` returned. If
  either number is missing, the yearly segment is disabled with the words "Not available yet". No
  number is ever typed in the client.
- **Phone:** the Plans page becomes the Glide-style row list, with the pill at the top centre.
  The upsell inside a lesson or a locked node is a bottom sheet (the Smooth Drawer). Its spring
  animates `transform: translateY` only, and dragging down closes it.

Admin (staff only, `#/admin`): a **Billing** card on the Corbel admin, read-only:

- active Pro count, trials in progress, trials ending this week, passes ending this month
- the gate state (`PRO_CHECKOUT_OPEN` open or closed)
- the last webhook delivery time

No student list with payment status. It is not needed, and the classrooms design already rules it
out (R15).

### 3.3 The Going layout, and what Stripe-hosted card fields mean for copying it

The rule: **card numbers are only ever typed into Stripe's own fields.** Our code never sees them.
That keeps Blueberry at the lightest card-security paperwork level and keeps a stolen bundle from
ever holding a card. There are three ways to do it, from least to most of our own design:

| Option | What the student sees | Our layout around it | Work |
|---|---|---|---|
| **1. Hosted Checkout** (built today: `stripe-checkout` returns a URL) | Stripe's own page, which already puts the summary on the left and the card on the right, branded with our logo and colour | None. It is Stripe's page | Done |
| **2. Embedded Checkout** (`ui_mode: embedded_page`) | The same Stripe form inside our page | Our header and frame. Stripe draws the summary and form as one block | Small: a client secret instead of a URL |
| **3. Checkout Sessions with Elements** (`ui_mode: elements`, called `custom` in the 2025-03-31 API) | **The Going layout exactly:** our order summary and trial timeline on the right, Stripe's Payment Element (an iframe) on the left | Everything except the card box | Medium. Some Checkout options are not allowed in this mode (`custom_fields`, `branding_settings`) |

Recommendation: keep option 1 for the first live charge, because it is built, tested and gated.
Move to option 3 when the trial launches, since the timeline panel is what earns trust. Option 3
keeps the server as the only place a price or a trial length is decided: the Checkout Session is
still created by our Edge Function from a plan key. Sources: [Stripe, build a custom checkout
page](https://docs.stripe.com/checkout/custom/quickstart), [changelog adding the custom UI
mode](https://docs.stripe.com/changelog/basil/2025-03-31/add-checkout-session-custom-ui-mode),
[Session object](https://docs.stripe.com/api/checkout/sessions/object.md).

On the iPhone app (later, Capacitor): Apple's rules on selling digital content in-app (In-App
Purchase, and the US link-out ruling of 2025) decide what the app may show. That is a separate
question, parked as Q9.

### 3.4 The trial panel (Monarch's green bar)

```
+-----------------------------------------------+
|  Pro trial                       4 days left   |   lighter panel (--bb-primary at 8%)
|  [=================-----]                      |   green bar, 3/7 used
|  Ends Sat 3 Jan. Then $X/month unless you      |   $X comes from stripe-prices
|  cancel. We'll remind you 3 days and 1 day     |
|  before.                     [Cancel trial]    |
+-----------------------------------------------+
```

It shows in Settings > Billing, at the bottom of the rail (as Monarch does), and on the Me tab.
It never shows as a pop-up.

---

## 4. Trust and transparency (a standing value)

### 4.1 The honest trial, as product rules

1. **Days left are always visible** while a trial runs (3.4).
2. **Before the trial converts there are three reminders, and each one names the date, the amount
   and the way to cancel:**
   - 7 days before. Stripe can send this one itself when its customer emails are switched on.
   - 3 days before. Stripe fires the `customer.subscription.trial_will_end` webhook 3 days ahead,
     so this one hangs on it.
   - 1 day before. Stripe does not send this one. It needs our own scheduled job (a daily
     `pg_cron` run, or a scheduled Edge Function) plus an email sender.

   Sources: [Stripe trials](https://stripe.com/docs/subscriptions/trials), [subscription
   webhooks](https://docs.stripe.com/billing/subscriptions/webhooks), [trial
   compliance](https://docs.stripe.com/billing/subscriptions/trials/manage-trial-compliance).
3. **Cancelling takes one tap from Settings > Billing**, with one confirm that says what happens
   ("Pro stays on until 3 Jan, then stops. You won't be charged."). There is no "are you sure"
   chain and no offer screen in the way. If we ever show a save offer, it comes after the cancel
   is done, never instead of it.
4. **The terms sit in plain words beside the button**: what is charged today ($0), what is charged
   and on which date, that it renews, and how to cancel. Grammarly's paragraph (`09`) is the model.
5. **A receipt email** after sign-up that repeats the terms and includes a cancel link.
6. **Recommended: no card needed to start the trial.** Stripe supports trials without collecting
   a payment method. It converts fewer people, but it is the strongest honesty signal there is,
   and it removes the "forgot to cancel" complaint completely. See Q5.
7. **The semester pass never renews.** Say so on the card. It is the simplest plan to trust.

### 4.2 The laws behind those rules (summary, not legal advice)

**California Automatic Renewal Law** (Business and Professions Code 17600-17606). It applies to
anyone selling to Californians.

- Show the renewal terms clearly and conspicuously before the purchase.
- Get the buyer's affirmative consent to them.
- Send an acknowledgment that says how to cancel.
- If the sign-up happened online, let people cancel online.
- AB 2863 took effect on 1 July 2025. It brought free-to-paid trials explicitly under the law
  and requires consent to the paid terms when the trial is offered. It also adds a yearly reminder
  15 to 45 days before an annual plan renews, which matters for `pro_yearly`.
- A trial longer than 31 days needs a notice 3 to 21 days before it ends.

Sources: [CA Attorney General consumer
alert](https://oag.ca.gov/news/press-releases/attorney-general-bonta-issues-consumer-alert-california%E2%80%99s-automatic-renewal-law),
[Barnes & Thornburg on the July 2025
changes](https://btlaw.com/en/insights/alerts/2025/california-expands-automatic-renewal-law-new-requirements-now-in-effect),
[Kelley Drye](https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/california-updates-its-automatic-renewal-law.md),
[Cooley on AB 390](https://www.cooley.com/news/insight/2021/2021-10-27-california-passes-updated-automatic-renewal-law).

**FTC "click to cancel" (the Negative Option Rule).**

- The 2024 rule was **struck down in full** by the Eighth Circuit in July 2025, on procedural
  grounds.
- The FTC **restarted rulemaking** in early 2026 with an advance notice. As of the sources found
  (spring 2026), no new proposed or final rule exists. I could not confirm anything later than
  that.
- **ROSCA still applies today**, and the FTC keeps enforcing it: clear disclosure of terms, express
  informed consent before charging, and a simple way to stop recurring charges.
- Building to the vacated rule's standard anyway costs us nothing. Cancelling is as easy as
  signing up.

Sources: [Gibson Dunn](https://gibsondunn.com/ftc-restarts-negative-option-rulemaking-after-eighth-circuit-vacatur-enforcement-under-rosca-continues/),
[Covington, March 2026](https://www.cov.com/en/news-and-insights/insights/2026/03/ftc-launches-new-rulemaking-on-the-negative-option-rule),
[Jones Day, May 2026](https://www.jonesday.com/en/insights/2026/05/ftc-revives-clicktocancel-rule-new-risks-for-subscription-businesses).

**COPPA (children under 13).**

- Blueberry is a general-audience college app. COPPA reaches it once we have *actual knowledge*
  that a user is under 13, for example from a birth date or a grade level the user typed in.
- The usual pattern is a neutral age question at sign-up (not "are you over 13?"), then no
  account for under-13s unless a parent consents.
- The amended rule's compliance date was 22 April 2026, so it is in force now.

Sources: [FTC COPPA FAQ](https://ftc.gov/tips-advice/business-center/guidance/complying-coppa-frequently-asked-questions),
[Federal Register, amended rule](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule).

**FERPA (when schools are involved).** Already researched in
`feed-and-classrooms-brainstorm.md` section 1.8.

- A professor telling a class to use Blueberry does not make Blueberry a "school official".
  The students' accounts are their own.
- A school contract, for example through LTI, would. It would bring duties such as deletion on
  request and no reuse of the data.
- Never print "FERPA compliant" until there is such a contract.

Source: [studentprivacy.ed.gov, who is a school official](https://studentprivacy.ed.gov/faq/who-school-official-under-ferpa).

**GDPR (if EU users arrive).** Before marketing to the EU you need:

- a lawful basis for each use of data
- the rights to see, export, correct and delete one's data (account deletion is already built)
- data processing agreements with Supabase and Stripe
- a lawful route for moving data to the US
- consent for non-essential cookies and ads (`src/lib/ads/consent.ts` already exists)

California's CCPA applies only above revenue or data-volume thresholds Blueberry is far below.
Re-check it if that changes.

### 4.3 What the three documents should cover

The existing `#/terms` page (`src/components/TermsPage.tsx`) already lists "Still to be written".
This is the outline that fills it.

**Terms of Service**

- Who can use it: 13 and over, or under 13 with a parent.
- The account is yours. Keep the password safe.
- Plans: Free, Pro monthly, Pro yearly, Semester pass.
- How trials, renewals, reminders and cancelling work. Same words as 4.1.
- Refunds: say exactly what. Even "no refunds for partial months, but email us" is fine as long as
  it is said.
- Acceptable use: no cheating tools in live exams, no scraping, no harassment in class chat.
- Classrooms: teachers' duties, and what a teacher can and cannot see.
- Content ownership: your decks are yours. Course material belongs to its authors (see STRIPE.md's
  "thing to settle").
- Connections and API tokens: personal use only, do not share them, we can revoke them.
- Changes to the terms: we tell you ahead of time.
- Ending an account, liability, governing law, contact.

**Privacy Policy**

- What is collected:
  - account (email, name, display name)
  - progress events and answers
  - payments (handled by Stripe; we never see the card)
  - analytics
  - ads (with consent)
- Why each one is collected.
- Who processes it: Supabase, Stripe, the email sender, the ad network.
- Who can see what: a teacher sees your real name only in their own class, and classmates see
  display names.
- How long it is kept. What happens at semester end.
- Your rights: access, export, delete (one tap, already built), correct.
- Children under 13.
- Schools and FERPA.
- EU and California rights, if they apply.
- Security, including hashed API tokens (section 7).
- Changes, contact.

**"Our promises"** (one short page, linked from the paywall and the footer)

> 1. You'll always see how many trial days are left.
> 2. We'll remind you 7, 3 and 1 day before you're charged.
> 3. Cancelling is one tap, and it's never hidden.
> 4. We never see or store your card. Stripe does.
> 5. We never sell your data.
> 6. Your teacher sees your name; classmates don't.
> 7. Delete your account any time, and your data goes with it.

---

## 5. Goals

### 5.1 What is already there

The game already stores two goal-like things:

- `dailyGoal`, a tier of Casual, Regular, Serious or Exam mode (`src/game/app/progress.ts`,
  labels in `hudModel.ts`)
- `examDate`, used by the Me tab and the HUD's "exam today / tomorrow / in 9 days" copy

So goals are not new data. They are a home for what exists, plus two new types.

### 5.2 References

| File | Shows | Take |
|---|---|---|
| `06-monarch-web-goals-trial-bar.jpg` ([Mobbin](https://mobbin.com/screens/d1f47a94-1ee5-48a3-bd7f-a3faa527acb7)) | A goals list: each goal has a picture, a name, progress text ("1% of $10,000") and a thin bar; Completed and Archived chips | One row per goal. Archive instead of delete |
| `07-monarch-web-goal-settings.jpg` ([Mobbin](https://mobbin.com/screens/1ba6be09-1506-401c-8612-6e525aec4cef)) | Goal settings: name, target (optional), target date (optional), monthly plan | Target and date are both optional, so a goal can be "by a date" or just "a number" |
| `08-monarch-web-goals-contribution.jpg` ([Mobbin](https://mobbin.com/screens/dc4be01b-4ff6-4202-af53-cc5084cddda0)) | Set-up steps (Select > Targets > Contribution > Budget), with an "On track" chip on the goal | The **On track** chip: one honest word, worked out from the pace |
| `22-duolingo-ios-quests-progress.jpg` ([Mobbin](https://mobbin.com/screens/f35dbc35-4569-483e-9d66-cc3a7832b8f2)) | Monthly, weekend and daily quests, each with a fat bar and "33 / 50" | The daily layer: short goals with a reward |
| `23-pliability-ios-race-date-countdown.jpg` ([Mobbin](https://mobbin.com/screens/7bfd20ab-2add-4401-96bc-e002c0fb0ff8)) | "Race date April 17 · 5 weeks to go!" over a segmented bar | The exam countdown: the date, the time left, and segments for the weeks |

### 5.3 Five goal types

| Goal | Set by | Measured from | Shows as |
|---|---|---|---|
| **1. Daily target** (exists: the tier) | Student, at onboarding and in Settings > Goals | XP today (or minutes, see Q7) | The HUD ring. "Goal met" on the day |
| **2. Exam countdown** (exists: `examDate`) | Student. Later a class can set one for everyone | Days to the date, and which units the exam covers | A "Midterm 2 · 12 days" card on the Path with a segmented bar of weeks, and Exam mode switches on 7 days before |
| **3. Master a unit by a date** (new) | Student, from a unit's header ("Set a goal") | Unit mastery from progress events | Monarch row: "Unit 4 Alkenes · 60% · by 14 Feb", with an **On track / Behind** chip worked out from pace |
| **4. Weekly study minutes** (new) | Student | Focus timer and lesson time | A 7-segment week strip (pliability style) |
| **5. Clear my review pile** (new, cheap) | Student | Due cards in the spaced-review queue | "18 cards due" bar that empties |

Where they live:

- **Settings > Goals** is the list, Monarch style.
- **The Path** shows the one nearest goal as a card at the top, so there is only ever one.
- **The Me tab** shows all of them.
- A class goal (later) appears with "Set by Dr. Lee" and cannot be deleted by the student, only
  hidden.

Copy rule: goals report, they never nag. "Behind" is the strongest word used, with no red.

---

## 6. Classrooms on iPhone and iPad

### 6.1 References

Mobbin has no iPad screens (it covers iPhone and web only). It has no Canvas Student or Remind
screens, and no Khan or Quizlet class-tool screens: the Quizlet search returned the flashcard
editor and search only. The earlier run (`reports/gauntlet-dec21/brainstorm/screens/`) found the
same gaps. What exists:

| File | Shows | Take |
|---|---|---|
| `14-duolingo-schools-join-classroom.jpg` ([Mobbin](https://mobbin.com/screens/91bbae12-fb5b-448e-9d0f-2bcd05a4861e)) | Duolingo for Schools on iPhone: "Join a Classroom", one sentence on what the teacher will see, a 6-box code field, Submit | **The join screen.** The sentence about what the teacher sees is exactly our privacy rule. Our code is 7 characters, so 7 boxes |
| `15-classroom-web-home-join.jpg` ([Mobbin flow](https://mobbin.com/flows/c6a9dfb6-ed5a-48af-b486-66d15e372a0b)) | Google Classroom home: Due soon, then Classes, with an empty state offering Create class or Join class | Due soon comes first, above the classes |
| `16-classroom-web-join-dialog.jpg` ([Mobbin](https://mobbin.com/screens/96f5b533-76eb-4902-92a2-178aa187ad1e)) | Join dialog: "You're signed in as", Switch account, code rules | Show which account is joining |
| `17-classroom-web-to-review-counts.jpg` ([Mobbin flow](https://mobbin.com/flows/c198826a-c0d4-403e-8673-8603209845ef)) | Teacher's "To review": each assignment with Turned in / Assigned / Graded counts | **The teacher's progress view.** Three counts per row, which is what `classrooms.md` 6.2 already specifies |
| `18-coursera-ios-grades-due-dates.jpg` ([Mobbin](https://mobbin.com/screens/90125678-ffcd-4a5e-8256-3a73434ee7c7)) | Course tabs (Dashboard, Grades...), a "5 assignments due this week" banner, then rows with type, due date, score and weight | The assignment list on a phone: one banner, then plain rows |
| `19-khan-ios-unit-mastery.jpg` ([Mobbin](https://mobbin.com/screens/95727dfd-9972-4dc6-ad1d-27140eaea02d)) | Khan: unit header with mastery points, a Mastery Challenge card, skills listed under each unit | Mastery as points with a percentage, which fits goal type 3 |
| `20-circle-course-dashboard-student-progress.jpg` ([Mobbin](https://mobbin.com/screens/8d64bd7b-02f4-4d61-9e20-7d1174de8433)) | Course dashboard: Students count, average completion, a student table with a progress bar and last active | The teacher overview on iPad or desktop: two stat tiles, then the table |
| `21-classdojo-web-class-sidebar.jpg` ([Mobbin](https://mobbin.com/screens/68a26cd5-ce6c-4faa-b6a8-426b586fc197)) | A "Your classes" sidebar with the class page beside it, tabs on top | **The iPad layout:** class list on the left, class on the right |
| `27-asana-ios-my-tasks-due.jpg` ([Mobbin](https://mobbin.com/screens/d6028f74-c15c-4e8d-aa4b-6b10faa9abcc)) | "My tasks" grouped by when, with date chips (Today in green) | Due chips: Today, Fri, 12 Jan |

### 6.2 Phone (390 wide)

The routes and tabs are already set in `classrooms.md` 6.1-6.3. These sketches are how they look.

```
 Class list                 Class: Work tab              Join
+----------------------+   +----------------------+   +----------------------+
| < Classes            |   | < Orgo II  0102      |   | < Join a class       |
|                      |   | Dr. Lee              |   |                      |
| DUE SOON             |   | Work Chat People     |   | Enter the code from  |
| o SN2 lesson   Today |   | ---------------------|   | your teacher.        |
| o E2 reaction  Fri   |   | 2 due this week      |   | [K][7][Q][X][M][2][P]|
|                      |   |                      |   |                      |
| YOUR CLASSES         |   | DUE SOON             |   | Signed in as andrew_l|
| +------------------+ |   | [L] Lesson 3.2  Today|   |                      |
| | Orgo II  0102    | |   |      To do           |   |                      |
| | Dr. Lee  2 due   | |   | [R] E2 elim.    Fri  |   |                      |
| +------------------+ |   |      Done            |   |                      |
| +------------------+ |   | UNIT 3               |   |                      |
| | Chem tutoring    | |   | [P] pKa set   12 Jan |   |                      |
| +------------------+ |   |                      |   |                      |
|                      |   | YOUR TEACHER SUGGESTS|   |                      |
|                      |   | [D] Deck: leaving grp|   |                      |
| [ Join a class     ] |   |                      |   | [      Join        ] |
+----------------------+   +----------------------+   +----------------------+
   bottom-anchored button     teacher sees [Assign]      after a valid code: the
                              at the bottom instead      preview card (who sees
                                                         which name) before join
```

### 6.3 iPad (1024 or 1180 wide, landscape)

Two panes: the class list on the left, and the class on the right. In portrait the list folds
into the side menu.

```
+--------------------+-----------------------------------------------------------+
| Classes            |  Orgo II  0102 · Dr. Lee              [code K7QXM2P  v]   |
|                    |  Work   Chat   People   Grades   Settings                  |
| DUE SOON           |-----------------------------------------------------------|
|  SN2 lesson  Today |  STUDENT VIEW                   |  TEACHER VIEW (Grades)   |
|  E2 reaction Fri   |                                 |                          |
|                    |  2 due this week                |  Students 34  Avg done 61%|
| > Orgo II   0102   |  [L] Lesson 3.2      Today To do|  ------------------------|
|   Chem tutoring    |  [R] E2 elimination  Fri   Done |  Lesson 3.2  28/34  3 late|
|                    |  [P] Class pKa set   12 Jan     |  E2 elim.    30/34  1 late|
|                    |                                 |  pKa set      9/34        |
|                    |  Your teacher suggests          |                          |
|                    |  [D] Leaving groups deck        |  [ Assign ]  [ Export CSV]|
| [ + Join a class ] |                                 |                          |
+--------------------+-----------------------------------------------------------+
```

Notes:

- The teacher's grid (student by assignment) opens from a count. It is wide, so it is iPad and
  desktop only. On a phone the teacher sees counts and taps through to a list.
- No mood or "struggling" labels on named students (see the SchoolAI note in the brainstorm,
  N6).
- Section 2F: joining shows "You're in Orgo II" with Bloom landing beside it, once.

---

## 7. Connecting Claude to your own Blueberry data

### 7.1 The idea

A student opens Claude, asks "why do I keep missing E1 vs E2?", and Claude reads *their own*
Blueberry history to answer. Two pieces make that work: a way for Claude to prove it is acting for
this student, and a small server that answers a few read-only questions.

### 7.2 Two ways to sign Claude in

| | A. Personal token (paste once) | B. "Sign in with Blueberry" (OAuth) |
|---|---|---|
| Student does | Settings > Connections > Create token, then pastes it into Claude's custom connector "Request headers" | Adds the connector URL in Claude, gets sent to Blueberry's sign-in, taps Allow |
| Built on | Our own `personal_tokens` table and an Edge Function | Supabase Auth's **OAuth 2.1 server** (in beta, free during beta), which the MCP spec expects |
| Data access | The function checks the token and reads with a user-id filter | The token *is* a Supabase session for that user, so RLS applies unchanged |
| Risk | A pasted secret can leak | No secret to copy. Revoke it from the Connections page |

Sources: [MCP authorization spec](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization.md),
[Claude custom connectors (remote MCP)](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp.md),
[Supabase OAuth 2.1 server](https://supabase.com/docs/guides/auth/oauth-server),
[Supabase MCP authentication](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication).
Claude connects from Anthropic's cloud, not the student's laptop, so the server must be public
HTTPS on the default port.

**Recommendation:** start with A for yourself and a few testers, because it is smaller and works
with other assistants too. Move to B before opening it to everyone. Both share the same tools.

### 7.3 Settings > Connections (the screen)

References:

- `24-resend-api-keys-list.jpg` ([Mobbin](https://mobbin.com/screens/babeaba9-a955-4e22-b1d3-c386d5ab37f6)):
  a list with name, token prefix, permission, last used and created
- `25-gamma-api-key-shown-once.jpg` ([Mobbin](https://mobbin.com/screens/3762fc5a-915b-4783-a48b-01f01c95c49a)):
  "You will not be able to see this key again", with Copy and "Close and hide forever"
- `26-fal-api-keys-revoke.jpg` ([Mobbin](https://mobbin.com/screens/3aeb1930-6acf-4e5a-ac40-b43eb399e11f)):
  Revoke in red in a row menu

```
Settings > Connections
+------------------------------------------------------------------+
| Connect an AI assistant                                          |
| Let Claude or another assistant read your progress so it can     |
| explain what you keep missing. It can read, never change.        |
|                                         [ + Create a token ]     |
|------------------------------------------------------------------|
| Name          Token        Can read           Last used   Created |
| My Claude     bb_pat_4kQ…  Progress, mistakes 2 hours ago 20 Dec  |
|                                                    [ Revoke ]     |
+------------------------------------------------------------------+
Create: name + what it can read (checkboxes) + expiry (30 / 90 days, default 90)
Then, ONCE: the token in a box, [Copy], "You won't see this again", [I've saved it]
```

### 7.4 The MCP server's tools (read-only)

Built from `progress_events`, which is already readable by its own user only through RLS
(`20261023120000_progress_events.sql`):

| Tool | Returns |
|---|---|
| `get_my_weak_topics(limit?)` | Question types and units ranked by recent miss rate, each with its counts |
| `get_recent_mistakes(limit?, unit?)` | The last N wrong answers: the question type, what was chosen, what was right, when |
| `get_my_progress_summary()` | Units done and mastery per unit, streak, daily goal, exam date |
| `get_due_reviews()` | Cards due in the review queue |
| `get_my_goals()` | Section 5's goals with on-track status |

No write tools in version 1. No email address, no real name, no classmates, and no course text
whose rights we do not hold (STRIPE.md's copyright note).

### 7.5 Security rules

1. **No secret in a `VITE_` variable, ever.** Anything named `VITE_` ships to every visitor's
   browser. Only the Supabase URL and the publishable key belong there.
2. **The token is shown once and stored hashed.** Format `bb_pat_` plus 32 random bytes. The table
   keeps a SHA-256 hash and an 8-character prefix (to tell tokens apart in the list), never the
   token itself. A long random token does not need a slow hash. SHA-256 is enough and makes the
   lookup fast.
3. **The table:**

   ```
   personal_tokens (
     id, user_id, name, prefix, token_hash, scopes text[],
     created_at, last_used_at, expires_at, revoked_at
   )
   ```

   - RLS lets a user select only their own rows.
   - A **column grant withholds `token_hash`** from `authenticated`.
   - Creating a token goes through a `security definer` RPC that returns the plain token once.
   - Revoking sets `revoked_at`.
   - Copy STRIPE.md's GRANTS block, since a table with no grants refuses even the service role.
4. **The server enforces everything.** The `mcp` Edge Function:
   - hashes the presented token
   - finds the row, and checks that it is not revoked or expired and that its scopes cover the
     tool
   - updates `last_used_at`
   - answers with queries pinned to that `user_id`

   With OAuth (B), it simply runs as the user and RLS does the filtering.
5. **Scopes are read-only and narrow:** `read:progress`, `read:mistakes`, `read:goals`.
6. **Rate limit per token** (for example 60 calls a minute). Expire at 90 days by default.
   Revoking everything is one button.
7. **Prompt-injection hygiene:** anything the student typed (deck text, notes) is returned as
   data in a clearly labelled field, never mixed into instructions.
8. **Say it on the Connections page:** "Claude sees what these tools return while you chat.
   Anthropic's own privacy terms cover what happens there."

---

## 8. Fast animations: how the rich apps stay light

### 8.1 In plain words

- **Draw on the GPU, not by redoing the layout.** A browser makes each frame in steps: work out
  the sizes, paint the pixels, then stack the painted layers. Changing `transform` (move, scale,
  rotate) or `opacity` only touches the last step, and that step runs on a separate thread (the
  *compositor*). So the animation keeps going even while JavaScript is busy. Changing `width`,
  `top`, `margin` or `box-shadow` redoes the earlier steps every frame. In web.dev's own test,
  animating `top/left` dropped half the frames and `transform` dropped 1%.
  ([web.dev animations guide](https://web.dev/articles/animations-guide),
  [compositor-only properties](https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count))
- **Layers cost memory.** Promoting an element (`will-change: transform`) gives it its own
  layer, which is fast to move but costs memory. Do it to the few things that move, only while
  they move.
- **The frame budget.** At 60 frames a second each frame has about 16.7 ms. The browser needs
  some of that, so your code gets roughly 10 ms.
  ([web.dev animations overview](https://web.dev/articles/animations-overview))
- **Duolingo uses Rive.** Its characters are Rive files: one small runtime file holds the art,
  the animations and a *state machine*, the logic that says "when the answer is correct, play
  cheer". The app only flips inputs such as `isCorrect`, and the Rive runtime does the drawing
  itself, outside the page's layout. Duolingo's own blog describes driving mouth shapes from
  audio timings this way. Rive reports the AI video-call character's file is under 1 MB, which is
  the vendor's own figure.
  ([Duolingo blog, visemes](https://blog.duolingo.com/world-character-visemes),
  [Rive on Duolingo's Lily](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life),
  [Rive on Duolingo's creative technologists](https://rive.app/blog/creative-technologists-duolingo-s-solution-to-the-designer-to-developer-handoff))
- **Load it when it is needed.** Heavy pieces (the 3-D berry, Ketcher, the Rive runtime if we
  ever adopt it) come in their own chunk with `import()`, only on the screen that uses them.
  Blueberry already does this for the tips list and the 3-D berry.
- **Respect "reduce motion".** People who get motion-sick turn it on in their OS. The site
  already mirrors it to `html[data-motion="reduced"]`.

### 8.2 Rules for Blueberry

1. **Animate only `transform` and `opacity`.** The boot loader and `blueberry-loader.tsx`
   already do this, and a test checks the loader. Extend that test to every new keyframe. A
   colour change is allowed as an instant swap, never as an animation running every frame.
2. **CSS keyframes first, `motion` (the library) second, Rive or WebGL last**, and the last only
   behind a lazy `import()`. A CSS keyframe runs on the compositor and ships no JavaScript.
3. **`will-change` only on what moves, only while it moves.** Add it on start, remove it at the
   end. Never across a list of cards.
4. **One moving hero per screen.** One Bloom, one celebration. It is the rail rule again, and it
   keeps the layer count low.
5. **Budget: anything that runs every frame stays under 4 ms of script time on a mid phone.**
   Check it with Chrome DevTools' Performance panel at 4x CPU slowdown before shipping.
6. **Every motion has a reduced-motion branch that keeps the meaning.** The flip becomes a swap.
   A hop becomes a fade. Movement over 300 ms becomes an opacity change under 150 ms.
7. **Stop what cannot be seen.** Pause loops off-screen with `IntersectionObserver` and on hidden
   tabs with `visibilitychange`. The boot loader's 5.4 s loop must not keep running under a
   finished page.
8. **No motion blocks input.** Every title animation (section 2) can be skipped with a tap, and
   no button waits for an animation to finish before it works.

---

## Open questions for Andrew

Each has a recommended default. Reply "defaults" to take them all.

| # | Question | Default |
|---|---|---|
| Q1 | Inside the game on a desktop, the rail logo goes to the Path. Should its hover still flip, and to what? | Yes, flip to **Your / Path** (both four letters) with the back arrow, so the flip always names where the link goes. The website's header flips to Home / Page |
| Q2 | Should the website header switch from the single word "Blueberry" to the stacked Blue / Berry lockup so it can flip? | Yes. One logo everywhere |
| Q3 | Bloom on the disc rolls away to a back arrow on hover. Keep Bloom visible instead? | The arrow. It is the Dat Bootcamp feel you described |
| Q4 | Which loader titles first? | Unit openers (A) and the ad end card (D) |
| Q5 | Free trial with or without a card up front? | **Without a card.** The most honest version, and it fits "transparent and assuring" |
| Q6 | Trial length? | 7 days. Under 31 days, so California's long-trial notice does not apply, but we send 3 reminders anyway (Stripe sends the 3-day one; the 1-day one needs our own job) |
| Q7 | Daily target in XP or in minutes? | XP, as now, with minutes as an option in Settings > Goals |
| Q8 | Checkout: keep Stripe's hosted page, or build the Going layout? | Hosted for the first live charge, then the Going layout (Checkout Sessions with Elements) when the trial launches |
| Q9 | On the iPhone app, sell Pro in-app or send people to the website? | Park until the Capacitor app exists. Apple's rules decide this, and it needs its own check |
| Q10 | Claude connection: token first, or OAuth first? | Token for you and a few testers, then OAuth before it is public |
| Q11 | Which unit gets the first "master by a date" goal? | Unit 1, since it is the one finished |
| Q12 | Who writes the Terms and Privacy Policy? | Claude drafts them from 4.3 in plain words, then a lawyer reads them before the first live charge |
| Q13 | Delete `reports/refs-dec24/` once you have looked? | Keep it until the billing and classroom screens are built, then delete |

## Not done, and not claimed

- No source file was edited. No commit was made.
- The four 21st.dev pages could not be read: they need a sign-in.
- No Going, Canvas Student or Remind screens, no Khan or Quizlet class screens, and no iPad
  screens were found on Mobbin.
- Dat Bootcamp's logo was not looked at. The arrow idea follows your description.
- Whether a deck session saves its place was not checked (1.4).
- The FTC's status was confirmed only up to the spring 2026 sources. Look again before launch.
