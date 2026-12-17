# Plush desk FAQ (saved 15 Dec 2026, queued, not built)

Andrew pasted a "PlushDeskFaq" component and asked to queue it for the page shown when the
site can't be reached or won't load, "a bit closer to our blueberry, not including the background".
The paste itself is not kept: it carried a stranger's email address as its default, Google
Fonts requests, and ~150 KB of inline art of someone else's mascot. What is worth keeping:

- One white card, headline on the left with the mascot under it, questions on the right.
- One question open at a time. The answer opens on a `grid-template-rows: 0fr -> 1fr`
  transition (0.72s, cubic-bezier(.6,0,.2,1)); the plus turns 180deg into a minus; the answer
  text fades and rises in 0.26s after the row starts opening.
- The list reserves the height of its tallest answer, so opening one never resizes the card.
- Mascot poses: rest, looking at the list (pointer or focus over it), waving (an answer opened,
  and once on arrival). Each pose change gets a 0.46s squash (scale 1.012/.982), so it reads as
  a sprite cut, not a crossfade.
- Keyboard: Up/Down/Home/End move between questions; Enter/Space toggles. Closed answers are
  `inert`. Under reduced motion nothing moves but poses still change.

## Our version
- No fur, no sheen layer: the lavender ground, white card, #2742a5 accent, Nunito headline.
- Bloom instead of the plush, using the real vivid rig (open eyes, look toward the list, the
  round 6 wave arm when an answer opens).
- Questions are ours: "Why won't Blueberry load?", "Is my progress safe?" (it is saved on the
  device and in the account), "What can I do offline?", "How do I try again?" with a retry button.
- An offline page cannot fetch anything, so it must be self-contained: inline SVG Bloom, system
  font fallback, no network. Candidates: a service-worker offline fallback and GitHub Pages'
  404.html for bad links.
