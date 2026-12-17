# Orbit cards hero (second paste, 15 Dec 2026, idea queued, not built)

Andrew's idea: make the home Bloom much larger and surround it with a ring of feedback that
rotates around it, turning a little faster while the page scrolls. The paste is not kept (it
embeds fonts and photos as base64 and loads its centre image from an outside CDN).

## The technique worth keeping
- A tilted ring (`rotateX(15.7deg) rotateZ(-2.8deg)`) seen from below, perspective 1980px.
- Each card is cut into thin vertical strips placed on a cylinder of radius R, so flat cards
  bend around the head: strip k sits at `rotateY(angle_k) translateZ(R*cos(step/2))`, with the
  card painted once and offset inside each strip. Max 3.4deg per strip.
- The spin wrapper turns with `rotateY(t * 360 / seconds)`; cards past the back (cos < 0)
  swap to a blank grey back so text never shows mirrored.
- Only the top half of the orbit line is drawn (`clip-path: inset(0 0 50% 0)`), so the ring
  looks like it passes behind the head.

## Our version and its cost
- Only real feedback with the person's agreement (the friend's quote once they say yes). No
  invented reviews or "50,000 users" counts. Until there are enough, the ring can carry what
  Blueberry does (cards, mechanisms, sandbox, streaks) instead of quotes.
- Cost: the paste moves ~14 cards x ~8 strips = ~110 3-D layers every frame from JS. Ours:
  6-8 cards, the whole ring on one compositor transform, back faces by `backface-visibility`
  instead of a per-frame class toggle, paused off screen and under reduced motion, and a
  flat (non-3-D) ring on phones if the frame budget fails. Measure before shipping.
- Scroll: a scroll-driven speed boost that eases back, on top of the slow constant turn.
