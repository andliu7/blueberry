# Classroom pricing: seat packages for teachers

| | |
|---|---|
| State | Research and a recommendation. Nothing is built, no price exists in Stripe. Money work, so DESIGN-FIRST's full flow applies before any code |
| Written | 24 Dec 2026 |
| Reads with | `classrooms.md` (Q1, Q3, Q13, Q14), `feed-and-classrooms-brainstorm.md` section 0.5, `documentation/STRIPE.md`, `sandbox-scan.md` (scan costs) |
| Honesty note | Every competitor price below carries a source link and a confidence tag. Every Blueberry cost is labelled measured, quoted or assumed. Most are assumed, because nothing is live yet |

---

## 0. What Andrew asked for

From his 24 Dec notes (brainstorm 0.5, Q1a/Q1b/Q3/Q14):

- A teacher buys a **classroom package**, and decides how (or whether) to charge their students.
- Seats come in **blocks of 5**, with a **minimum class size**, so a few students cannot make a cheap
  "class" among themselves.
- The **price per student falls as the class grows, down to a floor**, "bc we need to make money".
- After a semester class ends, students **keep Pro for a few weeks to a month**, and can **extend at
  a discount**.
- "Make sure we have decent profit margins though. and mark how we could lose money."
- The 14-day grace period (assigned work open before a student pays) is fine.

## 1. What Blueberry charges today

Nothing. `STRIPE.md` describes three plans (Pro monthly, Pro yearly, a one-off semester pass) and
says no price is typed anywhere in the site; the cards show only what Stripe quotes, and no price
has been created. So there is no consumer price to discount from yet. The recommendation below
proposes class prices on their own terms and states what the consumer price would need to be for
them to make sense (section 5.3).

## 2. What others charge (searched 24 Dec 2026)

Tags: **[official]** read on the vendor's own page; **[3rd party]** a university or reseller page;
**[not confirmed]** I could not confirm it. No vendor page showed a date for its prices, only a 2026
copyright, so every price here could be out of date.

### 2.1 Side by side

| Product | Who pays | Price | Model | Tag |
|---|---|---|---|---|
| **Top Hat** | student | **$35 a term (4 months), $58 a year, $96 for 4 years**; one purchase covers all their Top Hat courses | per student per period; campus deals by quote (one university lists $24 / $34 / $93) | [official](https://tophat.com/pricing/); campus figure [3rd party] |
| **Macmillan Achieve** (General, Organic and Biological Chemistry, 1 term) | student | **$104.99**, "Subscribe until 05/24/2027"; with loose-leaf $154.99. "Achieve Essentials" about $39.95 to $50 | per student per course; students find the course first; "a grace period may be available" | [official](https://store.macmillanlearning.com/US/product/Achieve-for-Interactive-General-Organic-and-Biological-Chemistry-1-Term-Access/p/1319432220); Essentials [not confirmed] |
| **Pearson Mastering Chemistry** | student | retail codes **$103.79 to $178.75** by edition and length; institution "modified" codes from **$73.01**; eText alone $64.98 | per student per course; Inclusive Access deals by campus | [3rd party, VitalSource](https://www.vitalsource.com/products/modified-mastering-chemistry-with-pearson-etext-pearson-education-v9780138294052); eText [official](https://www.pearson.com/en-us/subject-catalog/p/introductory-chemistry-essentials/P200000006913/9780134555553) |
| Pearson Inclusive Access examples | student, billed by the school | Georgia: eBooks $39, MyLab/Mastering $40; Iowa (2014-18): $55 against $105.40 list | campus contract; Pearson says under 10% opt out | [Georgia, 3rd party](https://www.affordablelearninggeorgia.org/resources/inclusive-access/); [Iowa, Pearson PDF, old](https://www.pearson.com/content/dam/one-dot-com/one-dot-com/ped-blogs/wp-content/uploads/Inclusive-Access-University-Iowa.pdf); [opt-out, Pearson's own figure](https://www.pearson.com/content/dam/one-dot-com/one-dot-com/us/en/files/INSTR9230-16495-IA-Mythbusters-update-final2.pdf) |
| **Kahoot! EDU School and District** | school | **Standard $14.99 per host per month ($179.88 a year), 100 student passes; Pro $24.99 ($299 a year), 250 passes; Premium by quote.** Volume steps of **5%, 10%, 15%, 20%** | per teacher ("host"), annual; SSO, SCIM and LMS need **25 licences minimum** | [official](https://kahoot.com/schools/edu-school-and-district/); seat counts per step [not confirmed] |
| Kahoot! individual teacher | teacher | Bronze $36, Silver $108, Gold $144 (promo), Kahoot! One $228 a year; student passes last **3 months** | per teacher per year | [official](https://kahoot.com/schools/plans/) |
| **Quizlet Plus for teachers** | teacher | about **$35.99 a year** or $7.99 a month; a free year for verified teachers is suggested by a help-centre title | per teacher; group subscriptions by quote | [not confirmed]: quizlet.com and its help centre refused my fetches (403) |
| **Duolingo for Schools** | nobody | free for teachers and students | free; Premium is a separate consumer upgrade | [official, but the post is from May 2021](https://blog.duolingo.com/introducing-duolingo-for-schools-the-ultimate-partner-for-language-teachers) |
| Gradescope (for scale) | school | Basic free; Institutional by quote, one free term trial; one university reports about **$4 per student per course section** | site licence | [official pricing page](https://turnitin.gradescope.com/pricing); $4 figure [3rd party] |

### 2.2 What this tells us

1. **In college STEM, the student pays, per course, per term.** Top Hat, Achieve and Mastering all
   work this way, and the instructor uses it free (usual practice; I did **not** find a page that
   says so outright for Pearson or Macmillan). Andrew's teacher-buys model is closer to Kahoot and
   Quizlet, which sell to K-12 teachers and schools.
2. **The going rate for a college course tool is $35 to $105 a term**, with campus deals at $24 to
   $73. Blueberry is a study tool, not a textbook, so it should sit at or under Top Hat's $35.
3. **Published volume ladders are rare.** Kahoot is the one clear public example: 5% to 20% off,
   capped, with a 25-licence minimum for the enterprise features. Top Hat and Pearson negotiate
   campus by campus instead.
4. **Every grace period I found comes before payment, not after the course.** Pearson's temporary
   access is 17 days for one product's help page and 14 days elsewhere
   ([Pearson help](https://help.pearsoncmg.com/rumba/mylab_mastering_self-reg/en-en/Content/mm_temporary_access.html));
   Achieve 14 to 21 days [3rd party]; Kahoot student passes 3 months. **I found no vendor that
   publishes access after a course ends.** The nearest thing is fixed-length access (Achieve's
   "subscribe until" date, Top Hat's 4-month term). So Andrew's "keep Pro a few weeks after the
   exam" is unusual, which makes it a selling point and also an untested cost.

### 2.3 What I could not confirm

- Pearson's current official Mastering Chemistry price (only resellers and an old catalogue page).
- That Pearson and Macmillan instructors pay nothing.
- Quizlet's official price, school pricing, and what students get (pages blocked).
- How many seats each Kahoot discount step needs.
- Gradescope's official institutional price.
- Any published post-term access period.
- Whether Duolingo for Schools is still wholly free (the source is from 2021).

## 3. Blueberry's costs

### 3.1 Per payment: Stripe

Andrew's figure: **2.9% + 30 cents** per card charge. What that does to different payment sizes:

| One charge of | Fee | Fee as a share |
|---|---|---|
| $8 (one student) | $0.53 | 6.7% |
| $15 (one student) | $0.73 | 4.9% |
| $150 (a 10-seat class) | $4.65 | 3.1% |
| $800 (a 100-seat class) | $23.50 | 2.9% |

**The 30 cents is what hurts small payments.** One teacher paying once for 30 students costs about
$0.36 a student in fees; 30 students paying $12 each costs $0.65 each. Not confirmed in this
session, and to check on Stripe's own pricing page before choosing: extra fees for international
cards and currency conversion, the cost of a dispute (chargeback), and the rates for ACH or invoice
payments, which schools often prefer.

### 3.2 Per student: usage

| Cost | Per unit | Source | Per student per term (assumed) |
|---|---|---|---|
| Photo scan (vision model through `scan-molecules`) | about 2 to 5 cents a scan | `sandbox-scan.md`: "estimate, not measured"; the reader has never run | typical 12 scans: about $0.60. Heavy 60 scans: about $3.00. **Pro's scan cap is not set yet** ("a high cap"), so this has no ceiling today |
| AI chat | per token | budgets: 20,000 tokens per user per day, 25 USD per day across everyone | **Not priced here.** Chat is a flagged surface, off by default. I did not look up the model's token price, so I cannot say what one heavy student costs. Check it before chat is part of a class seat |
| Reactions, mechanisms, lessons | none | run in the browser (RDKit WASM), no model call | $0 |
| Database reads and writes | small | Supabase | inside the fixed plan below at pilot scale |

### 3.3 Fixed: hosting

- The site is static (GitHub Pages, per `STRIPE.md`'s `SITE_URL`): $0.
- Supabase: I believe the paid plan starts at about **$25 a month** plus usage, but I did not check
  the current price this session. About $100 a term. Shared by every class, so it matters only at
  very small scale.

### 3.4 The margin model

Assumptions: the ladder in section 5, one card payment per class, scans at 5 cents (the high end),
fixed hosting left out (shared). "Heavy" means every student hits 60 scans.

| Class | Price per student | Revenue | Stripe | Scans, typical | Margin, typical | Scans, heavy | Margin, heavy |
|---|---|---|---|---|---|---|---|
| 10 seats | $15 | $150 | $4.65 | $6 | **93%** | $30 | **77%** |
| 25 seats | $12 | $300 | $9.00 | $15 | **92%** | $75 | **72%** |
| 50 seats | $10 | $500 | $14.80 | $30 | **91%** | $150 | **67%** |
| 100 seats | $8 | $800 | $23.50 | $60 | **90%** | $300 | **60%** |
| 300 seats | $8 | $2,400 | $69.90 | $180 | **90%** | $900 | **60%** |

What the model says, and does not:

- **Scans are the only cost that grows with use.** At the $8 floor, a student who maxes 60 scans
  costs $3, over a third of their seat. A cap on scans per class seat is what protects the floor.
- **The grace month adds usage with no revenue.** A month of grace on a 4-month term is up to 25%
  more usage. At typical use that is about 15 cents a student; at heavy use about 75 cents.
- **Support time, refunds, tax and fraud are not in the table.** They are in section 4.
- **This is not a forecast.** No class has paid; the scan reader has never run; the per-scan cost is
  an estimate.

## 4. Every way Blueberry could lose money

| # | How | How likely | Guard |
|---|---|---|---|
| L1 | **Fake classes.** Five friends buy the minimum and get Pro cheaper than buying it alone | High if the minimum is small | Minimum 10 seats; only allowed teachers create classes (`classrooms.md` Q2: staff, tutors, a hand-kept list); the floor price is above what makes this worth it |
| L2 | **Seat sharing.** One seat, several people on one account | Medium | Seats are accounts, not codes; the server checks one membership per account; unusual device counts are flagged for a person to look at (not auto-banned) |
| L3 | **Members beyond seats.** A teacher buys 10 and 40 join | High without a check | `join_class` refuses with "full" past the paid seat count (the function already returns 'full' at 500); the teacher is offered the next block |
| L4 | **Grace-period farming.** A new "class" every term just to get the free month | Low to medium | Grace only for classes that ran at least 10 weeks with at least 10 members active; one grace per student per term |
| L5 | **Heavy scan or chat users** on a floor-priced seat | Medium | A scan cap per class seat (say 30 a month); chat off for class seats until its token cost is priced |
| L6 | **Stripe fixed fee on small charges** (students paying a few dollars each) | Certain if per-student payments are small | Prefer one payment per class; if students pay, keep the per-student price at $8 or more |
| L7 | **Refunds and disputes.** A teacher's department asks for money back mid-term; a student disputes a card charge | Medium | A written refund rule shown before payment (e.g. full refund in the first 14 days, none after); seat count can go down only in the first 14 days. Dispute cost not checked (3.1) |
| L8 | **Double paying.** A student who bought Pro alone then joins a paid class | Medium | Their own subscription pauses or is credited while the class seat covers them. The rule must be stated up front; otherwise it is a refund request and a bad review |
| L9 | **Discounted extensions eat full-price Pro.** If the extension is cheaper than Pro for the same time, every class student waits for it | High if priced wrong | The extension discount applies once, for at most one term, and only to students who were in a paid class |
| L10 | **Invoices paid late or never.** Schools pay on purchase orders, 30 to 60 days later | Medium for schools | Card or Stripe invoice with a due date; access starts on payment, or a 14-day grace that ends if the invoice is unpaid |
| L11 | **App store commission.** If a package is bought inside the iPhone app, Apple's cut applies | Certain if sold in the app | Sell class packages on the web only. Exact App Store rules not checked this session |
| L12 | **Sales tax and VAT.** Selling to schools in many states or countries | Grows with reach | Stripe Tax or a tax adviser before selling outside the US state of the business. Not researched here |
| L13 | **Support and sales time.** Every school wants a call, a quote, an invoice, a W-9, a privacy agreement | Certain at schools | Self-serve card checkout for teachers up to some size (say 100 seats); quotes only above that |
| L14 | **Privacy and legal work** (FERPA agreements, age rules) | Certain once a school requires it | `feed-and-classrooms-brainstorm.md` 0.5 covers what can be built; a lawyer before the first school contract |
| L15 | **Fixed costs before revenue.** Hosting and the time spent building class billing, before any class pays | Certain | Pilot classes free (the current plan), then charge |

## 5. Recommendation

### 5.1 Who pays

Offer two ways, because college STEM is used to the student paying and Andrew wants the teacher
option:

1. **Class pays.** The teacher, department or school pays once for a block of seats (card or
   invoice). Students join and get Pro for the class's term. This is Andrew's model.
2. **Students pay at the class price.** The teacher makes a class for free; each student who joins
   pays the class price at join, after the 14-day grace. This is how Top Hat and Achieve work and
   needs no budget from the teacher.

**Blueberry does not build a way for teachers to collect money from students.** If a teacher wants
students to pay them back, that is between the teacher and their school. Building it would make
Blueberry a payment middleman, with all the legal work that brings.

### 5.2 Seats and the ladder (proposed, per student per term)

| Seats (blocks of 5) | Price per student per term | Compare |
|---|---|---|
| 10 to 24 (the minimum is 10) | **$15** | under Top Hat's $35 |
| 25 to 49 | **$12** | |
| 50 to 99 | **$10** | |
| 100 and up | **$8 (the floor)** | above the $4 Gradescope-scale figure, because Blueberry has per-use costs |
| Above 300, or a whole department | quote | |

- A term is up to 5 months. Pro starts when the class starts, not when the student joins.
- The price for the whole class is set by the block it lands in (no mixed rates within a class).
- Adding seats mid-term: the new block is charged at the class's current rate, pro-rated by weeks
  left, rounded up to a whole block of 5.
- Option 2 students pay the class's rate for its expected size; the teacher sets the size.

### 5.3 After the term

- **Grace:** 4 weeks of Pro after the class's end date (Andrew said "a few weeks to a month").
  Only for classes that meet the L4 rule.
- **Extension:** a one-time offer at 30% off the consumer semester pass, for one term, to
  students whose seat just ended. Requires the consumer semester pass price to exist and to be
  above the class rate, or the class becomes the cheap way to get Pro (L9).
- **For the class ladder to make sense, the consumer semester pass must cost more than $15.**
  Top Hat's $35 a term suggests room. That price is Andrew's decision and is not set (section 1).

### 5.4 Enforcement (server side, per the non-negotiables)

- Seat counts, the class end date, the grace end and the extension are columns written only by the
  Stripe webhook Edge Function, never by the client, with column grants that deny the teacher and
  the student. RLS on the seats table filters rows to the class's teachers.
- A student's Pro from a class is an entitlement row like any purchase (`STRIPE.md`'s "one row per
  purchase"), with its source marked as the class, so it ends on its own date without touching the
  student's own subscription (L8).
- `join_class` checks paid seats before admitting a member (L3).

These need their own design in `classrooms.md` and `STRIPE.md` before any code. This file
proposes; it does not specify tables.

## 6. Open questions and defaults

| # | Question | Default if no answer |
|---|---|---|
| P1 | Offer both "class pays" and "students pay at the class price"? | Yes, both |
| P2 | The minimum class size | 10 seats (two blocks of 5) |
| P3 | The ladder: $15 / $12 / $10 / $8 floor per student per term | As proposed, revisited after the pilot |
| P4 | Grace after the term | 4 weeks, only for real classes (L4) |
| P5 | Extension discount | 30% off one term of the consumer semester pass |
| P6 | The consumer semester pass price | Not set; needs your call. It must sit above $15 for the ladder to make sense |
| P7 | Scan cap on a class seat | 30 a month |
| P8 | AI chat on class seats | Off until its token cost is looked up and priced |
| P9 | Refund rule for class packages | Full refund in the first 14 days of the term, none after |
| P10 | Self-serve checkout up to how many seats? | 100; quote above that |
| P11 | When does charging start? | After two pilot classes finish a term free (the current plan, `classrooms.md` Q3) |
| P12 | Should teachers at other schools pay, as you leaned in your notes? | Yes, after the pilot; the pilot stays free |

## 7. Not done, not verified

- No Blueberry cost here is measured. Scan cost is an estimate from `sandbox-scan.md`; Supabase is
  from memory; AI chat is not priced at all.
- Stripe's extra fees (international, disputes, ACH, invoices, Tax) were not checked.
- App Store rules for selling seats were not checked.
- Competitor prices may be stale; section 2.3 lists what could not be confirmed.
- No lawyer or accountant has read this.
