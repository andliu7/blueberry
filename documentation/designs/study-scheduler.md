# Study scheduler

Written 25 Dec 2026, before the code. Asked for by Andrew ("build this out as a study scheduler"). Brief: `reports/dec25/scheduler/BRIEF.md`. The video's narration was not available; features were read from its frames.

## What it is

A study plan is a dated list of real Blueberry work that ends at one exam. It is a layer on the Schedule page's calendar, which can be shown or hidden. Course dates, office hours and booking do not change.

## Data

One localStorage key, `blueberry.studyPlan.v1`, holding one plan:

| Field | Meaning |
|---|---|
| `start`, `exam { date, title }`, `unitIds` | What the plan is for. Dates are local `YYYY-MM-DD` strings |
| `daysOff { weekdays, dates, except }` | Weekdays off, single days off, and single days kept although their weekday is off |
| `dailyLimit` | The most minutes the student wants in a day. The verdict is judged against it |
| `minutesFrom` | `rule` or `yours`: where lesson minutes came from |
| `shown`, `hideDone` | Display choices |
| `items[]` | `id, kind, title, minutes, date, doneAt, doneBy, why, note, color, ref` |

Kinds: `lesson`, `practice`, `cards`, `exam`, `own`. `ref` names the lesson, unit or deck; the link is built from it when pressed, so a stored plan never holds an old address. It would become two tables, one row per plan and one per item (`plan_id, id` as the key). No migration is written.

## Which work, in what order

For the chosen units: lessons on the main line not yet cleared, side quests only when the syllabus covers them, each section's premade flashcards, the unit's reaction practice, and its 20 question exam. Anything marked not covered on the syllabus is left out.

1. Weak spots: lessons with open mistakes, gaps before slips, most misses first.
2. Skipped: lessons behind the furthest one cleared. (Work assigned by a teacher joins here once Classrooms exists. There is no data for it today.)
3. The rest in course order. A section's cards follow its lessons; practice and the exam close the unit.

## How it is spread

Study days are every day from the start to the day before the exam, minus days off. Items keep their order. Each lands on the day that holds its midpoint in the running total of minutes, so days carry close to equal time and an item is never split. Rebalance runs the same function over unfinished items, in the order they now sit. Finished items never move.

By hand (drag, or the date in the card) an item can go on any day from today to the exam day that is not a day off. A refused move says why.

## Minutes

The game records no time spent. Every figure on screen says "about".

| Work | Minutes | Source |
|---|---|---|
| Lesson | Median of the student's own runs (start to clear, under 30 min), once there are 3 | The journal |
| Lesson, before that | 5 | `QUEST_MINUTES_PER_ACTIVITY` in `packages/economy`, the figure daily quests use |
| Flashcards | 5 | The same rule, which counts a card run as one activity |
| Practice, unit exam | Questions x 25 seconds, rounded up to 5 min | The 25 seconds is the guess in `lesson-shape-and-takeaways.md`; nobody has measured it |

## Ticking off

Lessons tick when the journal has them cleared or tested out; a weak spot when it is cleared again or its mistakes are fixed; exams on a pass; a deck when every card in it has been rated. Reaction practice leaves no record, so the student ticks it, and its card says so.

## Screens

- **No plan:** one line from Bloom and "Make a study plan".
- **Create:** exam (known ones offered), start, units, days off on one month (press a weekday name or a day), daily limit. Beside it, the timeline with Bloom's verdict, live. Too much is a fix with a button that applies it, and the number after the fix is computed, not guessed.
- **Month:** chips with a checkbox, title and minutes; a day's total; a plus on each day; days off hatched.
- **Card:** kind, minutes, why it is here, a note, the date, Complete, Go to it. Any item can be taken off the plan, with Undo. Your own items can also change title, colour and minutes.
- **Bar above the calendar:** done of total, days to the exam, Rebalance, Settings, Show or hide.
- **Rebalance:** the create dialog again without units. Items slide to their new days, with Undo.
- **Settings:** daily limit, hide finished, start over (confirms, and counts what is lost).
- **Phone:** a week strip with the day's list under it.

## Left out

Syncing to an account, more than one plan at once, reminders, clock times, repeating items, touch dragging (the date in the card does it), and teacher-assigned work.
