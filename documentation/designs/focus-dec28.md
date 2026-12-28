# Focus page, 28 Dec 2026

Asked for by Andrew: a stopwatch, typing the time, a full screen timer, rain and fire back. App blocking is in `focus-app-blocking.md`.

## Decisions

| Piece | What it does |
|---|---|
| Stopwatch | The old "No limit" preset with a new name. Same saved id (`open`) and same 600 minute setting, so old settings and rules still load. Shows 0:00, counts up, adds hours past 60:00 |
| Typing a time | Tap the clock before a session. Takes minutes (`45`) or hours and minutes (`1:30`). Enter or leaving the box saves, Escape cancels |
| Bounds | 1 to 240 minutes when typed. Nothing needed the old floor of 5; minus still stops at 5 because it moves in fives |
| Out of range | Saved at the nearest end, and the line under the clock says so |
| `25:00` typed | An hour figure over 4 cannot be a real length, so it is read the way the clock writes it: 25 minutes |
| Full screen | The same timer drawn over the whole window: ring, Bloom, clock, keys, sound, X |
| Sound | Off, Rain, Fire, White noise, Brown noise and volume, from `lib/ambience.ts` |

## Full screen

- One screen, two places: the timer moves into a layer on the page body, so there is no second copy to keep in step.
- The button also asks the browser for its own full screen. Where that does not exist (iPhone Safari) or is refused, the layer alone covers the window.
- X, Escape, F11 out, the phone's back gesture: any way out closes both. The clock is a separate store, so nothing about it changes.
- Strict mode is the same in there: no Pause, hold to end. Closing the view is allowed, because it does not end the session.
- Tab stays inside, focus goes back to the button, and the fade is off under reduced motion.

## Sound

- Picking a sound plays it at once, so you hear what you picked.
- Start and Resume bring the chosen sound back. The engine already stops it when focus pauses or ends.
- Leaving the page with no session running stops it, because no other screen would show a way to turn it off.

## Files

- `tabs/focus/focusTime.ts`: reading and writing times, no browser needed.
- `tabs/focus/useFullView.ts`: full screen in and out. `focusTrap.ts`: Tab stays inside.
- `tabs/focus/SoundControl.tsx`, `Sheet.tsx`, `ClockFace.tsx`: the pieces FocusTab uses.
