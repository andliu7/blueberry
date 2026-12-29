# Reaction rounds, Reaction of the Day, and the collection

28 Dec 2026. The owner said yes to building all three, in his words: "for lessons for reactions they should be able to repeat or review it not just two arrow pushes and done. it needs to be repeated. maybe first time with a bit of assistance - then the next time with none, they just have to select the right bonds and the right directions." And: "build reaction of the day using mobbin references", "reaction collection is great".

## 1. The problem

One clean drawing marks a sandbox reaction done forever, and a reaction in a Path lesson ends after one pass. For an SN2 that is two arrows. One success right after being shown is short-term memory. It says little about next week.

## 2. Rounds

| Round | Help | Counts when |
|---|---|---|
| 1. With help | The atom or bond the next arrow starts on is ringed before you ask. The Hint button climbs as today | The reaction is finished |
| 2. On your own | No ring, no Hint button, no goal picture. You choose the bond and the direction | Finished with no wrong check and nothing shown |
| 3. Keep it | The same as round 2, seven days or more later | Finished clean again |

- Round 2 follows round 1 straight away: "Now draw it without help." The student may stop there. Nothing is lost, and the reaction page says "Next: on your own".
- A miss in round 2 is explained as always and the student finishes the drawing. The round is then offered again. Two misses on one step bring the Hint button back, because being stuck teaches nothing. Using it means the round does not count.
- A Path lesson's mechanism question plays round 1, then round 2, before the lesson moves on. If the student has already drawn that lesson's reaction clean, only round 2 plays. The lesson still clears if round 2 has misses: practice never blocks the Path.
- XP and coins do not change. Rounds pay nothing, so nobody farms them.

**Why:** help that fades is scaffolding, and drawing from memory is retrieval practice. The week's gap is spacing.

## 3. Reaction of the Day

- One reaction a day, the same for everyone, picked from the date. No server.
- **Easy on Monday, hardest on Sunday**, by number of arrows, the way newspaper crosswords do it.
- Drawn like round 2, but the Hint button is there from the start.
- The result is one square per step: blue for first try, yellow after a miss or any help.
- **Share** copies the date, the squares and the link. It never names the reaction, so nothing is spoiled.
- One result a day is kept. Playing again is practice and does not change it.
- Nothing is lost by skipping a day. No streak of its own, no reminder.

## 4. The collection

- One card per reaction, grouped by unit. 76 today.
- **Empty:** dashed outline and the name. **Filled:** the drawing, once round 2 is clean. **Gold:** round 3.
- A filled card says when it can turn gold: "Gold from 4 Jan".
- A card never goes back.

## 5. Where it lives

One page, `#/app/pathway/reactions`: today's reaction on top, the collection below. Three ways in: a key in the rail at the left of the Path, a row in the menu, and a link on the Sandbox's Push arrows list.

## 6. References (Mobbin)

| Screen | What we take |
|---|---|
| [LinkedIn games](https://mobbin.com/screens/a2bc6c7e-3472-4f24-b14e-89d1907cdccb) | One card with the name, the date and one button |
| [Apple News puzzle result](https://mobbin.com/screens/9d6d2b9e-e1dc-4cd6-8b0e-8c15b51e7727) | The result card with the date on it, and Share as the quieter button |
| [Fitbit badges](https://mobbin.com/screens/ba698d97-e42d-46b1-9e98-628021e131e4) | Unearned ones are outlines you can still read, with what earns them |
| [Amy Food Journal badges](https://mobbin.com/screens/c3b55fca-7d91-4941-a1da-04c1ee9e48f6) | Two-column cards with progress on each |
| [Preply](https://mobbin.com/screens/b566bc2b-8e92-4881-83e0-07914a3da5c9) | Saying plainly how many times it takes to learn something |

Left out: Apple News' leaderboard and its solve time. Speed on new material rewards guessing.

## 7. Data

On the device only, in `blueberry.sandbox.mech.v1`, beside today's `status`. New optional fields per reaction: `helpedAt`, `soloAt`, `goldAt` (ms). Old records stay valid: `done` with no `soloAt` means round 1 is behind you. The daily result is its own key, `blueberry.reactions.daily.v1`: date, reaction id, one mark per step.

Syncing to the account needs a table, so it is a later design.

## 8. Checks

- Pure rules tested: rounds, the seven days, the pick for a date, the share text never holding a reaction's name.
- Seen on a phone (390) and a computer (1280), light and dark, with reduced motion.
