# Blueberry, for an organic chemistry class

The page to leave behind after the ten-minute meeting. The printable copy is `one-pager.html`. Keep the two in step.
Fill in the contact line before printing. Written 29 Dec 2026.

**What it is.** A study site for Organic Chemistry II. Students draw the electron arrows themselves. When an arrow is
wrong, Blueberry says why that arrow is wrong. It runs in a browser on a phone or a laptop.

**What you get.** A class code and a class page. "Most missed" lists the few questions and arrows your class gets wrong
most, shows the wrong answers they chose, and shows what Blueberry told them. It counts first tries, waits for five
students, and never names anyone.

## The ten-minute demo

1. **Minutes 0 to 3.** Open a reaction from your own lecture. You draw the arrows.
2. **Minutes 3 to 5.** Open 2-cyclohexenone with CH₃MgBr and get step 1 wrong: draw from the C–Mg bond to the far end of
   the C=C. Press "Check my arrows", then "What's off". Read what a student would read.
3. **Minutes 5 to 8.** Open the class page and Most missed. The same mistake is there. The answers are made up today.
4. **Minutes 8 to 10.** One request: would you start UMD's software review of Blueberry?

## What student data is kept

| What | Who can see it |
|---|---|
| Email, name and school | The student and Blueberry's staff |
| Lesson progress: what was tried, right or wrong, and when | The student and Blueberry's staff |
| Study plan from a syllabus (weeks, exam dates, topics), cards and settings | The student |
| Office hours booking: name, **email**, time, and a note (up to 1,000 characters) | The student and the tutor they booked |
| Paid tutoring booking: name, **email**, time, course, what they are stuck on, exam date, how they like to learn, any rating | The tutor they booked and Blueberry's staff. The student sees the time and their rating. |
| A student's email, if a tutor enters it as a referral | That tutor and Blueberry's staff |
| Purchases, Stripe customer number, and asking to hear when Pro opens | The student and Blueberry's staff |
| Contact page messages, with name and email. Feedback they send. | Blueberry's staff |
| Usage stats, only if they say yes: pages, clicks, device type, time zone | Blueberry's staff |
| Sign-in records: time, browser, internet address | Blueberry's owner |
| **Not on yet.** Classes: name and role. First answer to each question. Display name and photo. | The class sees who is in it. A teacher sees names and answer counts, not emails. A photo is public. |

Blueberry's owner runs the database and could open any row in it.

**AI.** "Ask Blueberry" is a chat helper. What a signed-in student types there goes to Anthropic, the company that makes
the Claude AI model, with the last few messages of that chat. Blueberry sends no name or email with it and does not save the
chat. Anthropic handles it under its own terms. A photo reader is built but not switched on; it would send the photo to
Anthropic too. AI does not grade: arrows and answers are checked by Blueberry's own rules.

**Other companies.** Data is stored with Supabase. Contact messages and a copy of feedback go to a Google Sheet. Sign-in can use Google. Payments go through Stripe, so Blueberry never
holds a card number. Google ads load only for a student who agrees to them.

**How long, and deleting.** There is no automatic end date: data is kept until the student asks for the account to be
deleted. Today they ask on the contact page and it is done by hand. A delete button is built but not switched on.
Deleting removes the account and everything in the table, with four exceptions. Feedback stays with no account attached.
Contact page messages stay in the Google Sheet, and a tutor's referral keeps the email, unless we remove them by hand.
Stripe keeps its own payment records.

This list was checked on 29 Dec 2026 against every table in the live database and every form in the app.

UMD has not reviewed Blueberry.

## What a chemist has not checked

- All 76 drawn reactions in the Sandbox follow the textbook, and software checks that atoms, charges and electrons
  balance. **No chemist has signed off on any of them.**
- The lesson questions and explanations have not been signed off by a chemist either.
- If you find a mistake, that is the most useful thing you could tell us.

## What is not ready

- Classrooms and Most missed are built but not switched on. Lessons do not send first answers to the report yet.
- Accessibility: our own check found problems. See `accessibility-report.md`.

## Price

Free for everyone this spring. For fall, **a proposal, not a set price**: free for the professor, then either $15 a
student a term, or $8 a student paid by the department for 100 or more.

Contact: ______________________
