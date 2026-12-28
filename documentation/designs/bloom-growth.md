# Bloom's growth: levels, hats, XP motion, achievement ideas

28 Dec 2026. Parts 2 to 4 are built. Part 5 is a list to choose from; nothing in it is built.

## 1. What other apps do

Searched 28 Dec. I opened the Duolingo, web.dev and dev.to pages. The rest was read through search
summaries of the linked page. "Not confirmed" means nothing I found settled it.

| App | What it does | Take or leave |
|---|---|---|
| Finch | The bird grows older as you finish self-care goals ([App Store](https://apps.apple.com/app/1528595748)). Coins buy clothes ([Engadget](https://www.engadget.com/apps/this-self-care-virtual-pet-is-helping-me-get-my-act-together-160027169.html)). Exact stages and whether clothes are ever lost: not confirmed | Take: growth comes only from doing the work, and dressing up is a choice |
| Habitica | A fed pet turns into a mount and both are looks only, no bonus ([wiki](https://habitica.fandom.com/wiki/FAQ)) | Take: looks never change results. Leave: feeding chores |
| Pokemon games | A pet evolves at a level, and the player can cancel it ([Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Evolution_prevention)) | Take: the level is known ahead, and the student has the last word on the look |
| Forest | Milestones and coins unlock tree species ([App Store](https://apps.apple.com/us/app/id866450515)). Leaving kills the tree ([Wikipedia](https://en.wikipedia.org/wiki/Forest_(application))) | Leave: anything that dies |
| Duolingo | Awards for milestones, plus dated personal records, on the profile "like trophies on a shelf" ([blog](https://blog.duolingo.com/achievement-badges)). No official page on XP levels found | Take: records beside awards. Leave: Night Owl |
| Brilliant | XP follows the effort in a lesson, a repeat pays none, weekly leagues reset ([help](https://brilliant.org/help/features/what-is-xp)) | Take: a repeat never counts twice. Leave: the reset |
| Strava | A trophy case in date order, newest four on the profile ([help](https://support.strava.com/en-us/articles/15402068-the-strava-trophy-case)). Local Legend rewards turning up, not speed ([Cycling Weekly](https://cyclingweekly.com/news/latest-news/strava-unveil-new-segment-feature-that-lets-you-a-top-leaderboards-without-being-fastest-457564)) | Take: dates. Leave: a crown someone can take off you |
| Apple Fitness | Awards for records, streaks and milestones. Some stay hidden until earned ([Macworld](https://www.macworld.com/article/3265107/how-to-get-all-of-the-apple-watch-activity-challenge-badges.html)) | Take: one or two surprises. Leave: monthly awards that expire |

**Motion timings that are published.** Ease-out moves 200 to 500ms, bouncy ones 800 to 1,200ms
([web.dev](https://web.dev/articles/choosing-the-right-easing)). One game write-up plays a whole
tap reward in about 400ms, with layers 60 to 150ms apart, and has the reward travel as an object
to where it is stored ([dev.to](https://dev.to/patilrb/the-reward-moment-is-the-product-43h6)).
CountUp.js counts for 2 seconds by default ([repo](https://github.com/inorganik/countUp.js)): too
long after every lesson. No app above publishes its own coin or XP timings.

## 2. The growth ladder

Levels are the economy's XP stages, unchanged: level n opens at 25 x n x (n - 1) XP, there is no
top level, and XP never goes down.

| Level | XP | Brings |
|---|---|---|
| 2 | 50 | Top hat, the one from the level up joke |
| 3 | 150 | Blossom, a blueberry flower worn upside down |
| 5 | 500 | Flask |
| 7 | 1,050 | Alchemist, with an atom where a wizard has a star |
| 10 | 2,250 | Ring crown, with benzene as the jewel |

The other levels bring no hat and the sheet says so. **Bloom's body never changes.** "Bloom did
not evolve. Bloom got a hat." is the joke, and a changing body would clash with the chemistry
states, where his shape is the lesson. Growth is what he owns.

Tap the badge or XP bar in the header, or Bloom on Me, for the sheet: level, XP inside the level,
what is next, hats, ladder. "Bloom is evolving!" now plays only at a level that gives a hat.

## 3. The hat rule

1. An earned hat is kept for good. Nothing sells, hides or takes back a hat.
2. Until the student picks, Bloom wears the newest. After that the pick stands, "no hat" included.
   A newly won hat stays on after its level up, unless the pick was "no hat".
3. A costume is a sign and a hat is decoration, so the sign wins:

| Bareheaded | Why |
|---|---|
| Referee | A graded quiz stays neutral |
| Trench coat | The loupe sits at his temple |
| Nightcap | Already a hat |
| Chemistry states (cation, radical, resonance and so on) | His shape is the lesson |
| Loading screen, logo, site pages | The brand mark stays the brand mark |

Lab coat, tweed, backpack and cape all take a hat. The pick is saved on the device
(`blueberry.bloom.hat.v1`), not in the account. Which hats are earned comes from the level.

## 4. XP and coin motion

- "+N XP" pops, waits, and flies a real curve into the bar: about 1.15s, was 1.5s.
- The bar gives a small kick and fills by transform. The words count down to the true number left.
- On a level up the bar fills to its end, then the new level starts. It used to slide backwards.
- Coins leave once the XP number has lifted off, so there is one thing to watch at a time. The
  last coin gets the finish: a pop, one ring, and the +N swells and fades.
- A level up waits for the coins, so they never fly over the dark screen.
- Reduced motion, from the device or the site's own switch, shows the final numbers at once.

## 5. Achievement ideas

All follow ACHIEVEMENTS.md: they pay nothing, never move down, name the act and not the ability,
and are announced once with no nudge. None repeats an award already in that file. Tick the ones to keep.

| Idea | Earned by | Already recorded as | Inspired by |
|---|---|---|---|
| Full Octet | 8 lessons cleared, first time only | `node_cleared` | Duolingo awards |
| Both Sides | A lesson cleared with every question right first try, after a miss there | `attempt`, `node_cleared` | Apple records |
| Clean Slate | Every open mistake in the bank fixed, 5 or more | mistake bank, on the device | Apple closing rings |
| Old Rival | A question missed 3 times, then right | `attempt` | Strava efforts |
| Side Quest Notes | Every lesson in one section cleared | `node_cleared` | Habitica quests |
| Head Start | A section tested out of | `tested_out` | Duolingo |
| Challenge Accepted | 1 / 5 / 15 challenges passed | `challenge_passed` | Duolingo |
| Whole Deck | 1 / 10 / 30 card runs finished | `cards_reviewed` | Forest sessions |
| Two Contributors | Every resonance form the course hides | `resonance_found` | Pokemon collecting |
| Welcome Back | A lesson cleared after 7 days away | `node_cleared` dates | Finch, no guilt |
| Slow Reaction | The same unit worked on across 5 different days | `node_cleared` dates | Strava Local Legend |
| Honest Yield | 10 lessons rated, whatever the rating | `lesson_rated` | Finch check-ins |
| Mechanism Shelf | 5 / 15 / 40 Sandbox mechanisms finished | Sandbox progress, on the device | Forest species |
| Best Day (record, dated) | Most lessons cleared in one day | `node_cleared` | Duolingo records |
| Longest Mechanism (record, dated) | Most steps in one sitting | `stepsInOneSitting` | Strava longest run |
| First of Each (surprise) | One reaction, quiz, review, card run and challenge | all of the above | Apple hidden awards |

"On the device" means it would not follow a student to a new phone until it is synced. Two bend a
rule and need a yes: Honest Yield counts an opinion, not correct work, and Best Day must not show
in the exam window, where nothing asks for more.

## 6. For the owner

1. **What comes after hats?** Recommended: a place for Bloom to stand on Me (windowsill, bush, lab
   bench) at the in-between levels. The other route is changing his body, which this file argues against.
2. **Should the hat follow the account?** Now it is per device. Account wide needs one small server field.
3. **"Stage" or "level"?** The header line still says "XP to the next stage" beside "Lv 4", and tests
   pin those words. Recommended: "170 XP to level 5" everywhere.
