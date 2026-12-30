# Gifts with reasons

29 Dec 2026. Built on localhost for the owner to look at. Not reviewed by the design swarm.
Every number marked PROPOSED is for the owner to confirm.

## Goal

A student never gets a present without being told what earned it. Opening the app shows one calm
sheet that says what is true today, and nothing else.

## What was there before

| Given today | Trigger | Did the screen say why? |
|---|---|---|
| Welcome gift, 50 coins | First visit | No. It arrived with the daily gift as "You earned 2 presents!" |
| Daily gift, 5 coins | First open in a local day | Yes when alone. No when it landed with another |
| Quest gift, 5 coins | Each of three daily quests | Only "You finished a daily quest", not which one |
| Section gift, 15 coins | A section final or unit checkpoint | Yes when alone, without naming the section |
| Extras gift, 5 coins | Both study plan extras | Yes |
| Coins for a clear, a review, a card run | The work itself | Yes, on the end screen |
| 75 coins for a streak milestone | Day 7, 14, 30 and so on | Yes, on the streak screen |
| 125 to 250 coins for a mastery rank | A new rank | Only as a line on the receipt |

Nothing was given for a finished lesson beyond its coins, nothing for keeping to the schedule, and
no flashcards were ever given.

## The gifts

| Gift | Reason the student reads | Trigger | Inside | At most | Flashcards inside? |
|---|---|---|---|---|---|
| Welcome gift | A present to start you off. | First visit | 50 coins | Once, ever | No |
| Daily gift | You opened Blueberry today. | First open in a local day. Not on the welcome gift's day | 5 coins | One a local day | Small chance |
| Lesson gift | You finished "Allylic systems". | A lesson that is not a section final is cleared | 3 coins, PROPOSED | Once per lesson, ever | The first one always. After that a small chance |
| Section gift | You passed "Checkpoint 1". | A section final or unit checkpoint | 15 coins | Once per section | No |
| Quest gift | You finished a daily quest: Finish 3 lessons or quizzes. | A daily quest | 5 coins | Three a day | No |
| Schedule gift | You did everything planned for today. | Every item on today's plan is done | 10 coins, PROPOSED | One a local day | No |
| Extras gift | You did both extras on today's plan. | Both extras | 5 coins | One a local day | No |

A section final gives the section gift only, never a lesson gift as well.

## Flashcards inside a gift

The first lesson gift a student opens always holds the first flashcard set: the first five cards of
Unit 1, Section 1. After that, every daily gift and every lesson gift has the chances below. Coins
are always paid as well, so a gift with no cards is never empty.

| Tier | Chance, PROPOSED | Cards |
|---|---|---|
| Common | 5% | 3 |
| Rare | 2% | 5 |
| Legendary | 0.8% | 8 |
| Mythic | 0.2% | 12 |
| Coins only | 92% | none |

The cards come from lessons the student has already finished, and skip cards already given. They
land in a deck of their own called "Gift cards" and keep any review dates they already have.
The odds live in `CARD_GIFT_TIERS` (packages/economy/src/rules.ts). The Chances sheet is built from
that table, so the app cannot print a number the roll does not use.

Gifts are free or earned. Nothing here can be bought with coins or money.

## The welcome sheet

One sheet, on the Path or Me, once the loader is gone, the path has drawn itself and the browser is idle. It never opens over a
lesson, a guidebook, a tour or another sheet. Only true lines appear, in this order:

1. Energy is full again. Only if the last lesson left too little for another one.
2. A freeze was used while away, and for which day.
3. The streak, the most lessons left today, the time left, and what midnight does: use the free rest
   day, spend a freeze, or start the streak over.
4. Use a freeze tonight, or save it. Only when midnight would really spend one. Gone once today counts.
5. Today's planned work, with a button that starts the next piece. Only with a plan.
6. The daily (or welcome) gift.

Lines 1, 2 and 6 are news and open the sheet. Lines 3 to 5 only come along. With no news it stays shut.

The freeze choice is for one night. It goes back to "use a freeze" the next day by itself, so nobody
loses a streak to a switch they forgot.

## How it is kept honest

- `packages/economy` decides everything from the journal. New: `chest_earned` sources `lesson` and
  `plan_day`, and `settings.freezeToday`. Event kinds are unchanged, so no migration.
- Gift ids are made by the derivation (`daily-gift:<day>`, `lesson-gift:<lesson>`,
  `plan-day:<day>`), so writing the event twice earns one gift.
- A lesson gift needs a clear of that lesson in the journal. A schedule gift needs some study in the
  journal that day, so ticking boxes alone earns nothing.
- The card roll is a hash of the event's own id. The same journal always gives the same cards.
- What midnight does is found by running the real streak rules at one millisecond past midnight, not
  by a second copy of the rules.

## Edge cases

| Case | What happens |
|---|---|
| Two tabs open at once | Two events, one gift |
| Reload while the present opens | The coins are written on the tap. The cards are added again on the next open if they were not |
| Gift opened twice | Pays once |
| Student changes time zone | Each event is read in the zone it was written in. Flying west can give no second gift for the same date |
| Clock moved forward | That date's gift can be taken early, then not again when the date comes |
| Clock moved back | The "last seen" mark is in the future, so it is ignored and the sheet may show once more. No second gift |
| Daylight saving | The time left is measured to the real local midnight, so it is 23 or 25 hours on those days |
| App left open overnight | Coming back to the tab counts as opening it |
| Two devices, offline, same day | One gift after they sync. The earlier one decides the cards, so cards could differ from what one device showed |
| Guest | The same, kept on the device. Signing in keeps it |
| Plan with nothing today | No schedule line and no schedule gift |
| Student deletes a gift card | It stays deleted |

## Security

No table, policy, grant or server function changes. Coins and cards have no money value, and the
journal is still written by the client as it was before.

## Questions for the owner

1. Lesson gift 3 coins and schedule gift 10 coins: right size? A first clear pays about 15 already.
2. Total chance of cards 8%: rare enough, or too rare?
3. Should gifts ever hold bonus scans or Pro days? That has real value, so the server would have to
   grant it, with a table and a rule. Not built.
