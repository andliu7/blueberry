# Blueberry ad video: plan (17 Dec 2026, awaiting Andrew's approval)

Research: deep-research run wf_76889878-1a8 (23 claims confirmed, 2 refuted).
The full result is in the session's task output; the parts that shape this plan
are summarised here.

## What the research says

- **Format that wins for study apps:** Duolingo's and Brilliant's paid ads are
  mostly real screen recordings of a lesson (about 35% of each), around 25 to
  30 seconds, with the game layer (streak, league, chest) shown on screen and a
  "free" ending. Duolingo adds 5 to 6 second mascot clips and mascot-led TikTok
  stories that turn app mechanics into plot.
- **Hook:** TikTok's own guidance: hook, body, close. The point lands in the
  first 3 seconds (older guidance: 6). Suspense, surprise or emotion openings do
  best. These are TikTok's own figures from 2020-21, so treat them as guidance,
  not proof.
- **Specs:** 9:16 vertical, 1080x1920. Most people watch muted, so captions carry
  it. App Store previews (later, once native) are a separate cut: 15 to 30 s,
  only in-app footage, no hands or people, strong frame at 5 s.
- **Showing the UI:** smooth zoom onto what is being tapped, smoothed cursor,
  large on-screen text, key UI kept out of the platforms' button areas.
- **Rules (FTC, US):** no invented students or quotes, no "raised my grade"
  claims without real typical results, and anyone on the team shown as a user
  must be disclosed. Blueberry has no outcome data yet, so the ad makes no grade
  or exam claims.
- **Gaps:** nothing verified on Quizlet, Notion, Linear, Opal or Forest videos,
  or on Reels/Shorts specs. The plan does not depend on them.

## The ad: one 30-second 9:16 master

Mascot-led, real screen recordings, captions on every beat, music under, no
voiceover (works muted). Later cut-downs: a 15 s version and a 6 s Bloom clip.

| Time | Shot | On-screen text |
|---|---|---|
| 0-3 s | Bloom bounces in beside a calendar showing tomorrow, calm and smiling, and taps "Make a plan". (Decided 24 Dec: Bloom reassures, never panics.) | "Exam tomorrow? Let's make a plan and kill it." |
| 3-6 s | Bloom grabs the arrow; the screen snaps into the Sandbox trainer. | "Don't memorise it. Push the arrows." |
| 6-12 s | Screen recording, zoomed: tap the lone pair, draw the curved arrow, the bond breaks, the cation's orange + appears. | "Draw every step yourself." |
| 12-16 s | The SN1 / E1 fork: pick the route, the player plays the step at 1x. | "See why it goes that way." |
| 16-21 s | Quick cuts, 1.5 s each: a lesson question going green, the streak counter ticking up, a gift box opening into coins, the reaction wheel spinning. | "Lessons. Streaks. Rewards." |
| 21-25 s | Focus: the ring draining with Bloom inside, then Cards flipping. | "Study sessions that stick." |
| 25-30 s | Bloom does his happy hop on the Blueberry wordmark. | "Blueberry. Start free." + the site address |

## How it gets made

1. Record each clip from the real app with headless Chrome at 1080x1920 (the
   same setup the builders use for screenshots), with a test profile and the
   gift-box popup dismissed. Smooth zooms are added in the edit, not by hand.
2. Put the clips, captions and Bloom's moments together as an HTML video with
   HyperFrames (already set up as a skill), so nothing new is added to the
   Blueberry app itself. Remotion is the alternative if we want to render real
   Blueberry components directly into the video.
3. Music: a licensed, royalty-free track (you pick from 2 or 3 options).
4. Export MP4, 9:16, 1080x1920, plus a still frame for the thumbnail.

## Questions for Andrew

1. DECIDED 24 Dec: no panic. Bloom reassures ("You got this. Keep it up!"), and a celebration animation closes the video. Was: "exam tomorrow" panic, or the a-ha moment first (the arrow
   drawn, the mechanism finally clicking)?
2. Music only, or a voiceover too?
3. Ending: "Start free" plus the current GitHub Pages address, or wait for a
   domain?
