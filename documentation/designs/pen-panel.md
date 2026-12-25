# Pen panel

Written 25 Dec 2026, before the code. Asked for by Andrew: "on an ipad maybe you can click a pen on the side and it opens up like the admin side panel thing almost but more like a apps row or notability panel. and one of the settings lets you to turn on the grid use an icon like from 21st.dev".

He added the same day: "I don't want it to be a separate page just make it so that you can draw directly onto the page, undo, redo, delete, etc. esp for ipads and computers where people will have more space. on a phone maybe still keep it how it was".

## What it does

A small Draw button sits on the left edge of a lesson question. It opens a slim column of keys. The student writes straight over the question or in the empty margins beside it.

| Key | Does |
|---|---|
| Close | Puts the panel away. The ink stays on that question |
| Answer | Pen off. Tap answers and scroll as usual |
| Pen | Draw with a finger, a pencil or a mouse |
| Eraser | Rubs out only what is under it. One rub is one Undo |
| Four colours | Ink, blue, red, green. Each has a light and a dark value. Picking one picks the pen |
| Undo, Redo, Clear | Clear can be undone. Ctrl or Cmd with Z works too |
| Grid | Squared paper behind the question. Remembered on the device |

## States

- **Shut.** Only the button shows. Ink already drawn stays visible. Taps and scrolling are untouched.
- **Open, Pen or Eraser.** A clear sheet lies over the question, between the top bar and the bottom bar. Every press lands on the sheet, so a stroke can never answer. Hint, Check and Continue are outside it and keep working. If the student taps an answer with the pen on, the Answer key flashes and a screen reader is told why.
- **Open, Answer.** The sheet lets presses through.
- **Pencil in use.** Once a real pen has touched the sheet, fingers and palms stop drawing and scroll instead. Before that, one finger draws and two fingers scroll.
- **Next question.** The panel stays open with the same tool, on clean paper. A question that comes back brings its ink back.

Ink is pinned to the question's column (or its picture, in a Starter step), so it scrolls with the question and survives turning the iPad. If answer rows change height (they shrink after answering), ink drawn on the rows themselves can sit slightly off.

## Where it appears

Lesson multiple choice and tap-the-atom questions (`McqBeatView`), Starter steps and warm-up guesses (`GuessOptions`).

- **iPad and computer:** any window at least 700 by 560 px. The "Tap to draw" button is gone there, so there is one way to draw.
- **Phone:** unchanged. "Tap to draw" opens the separate page and the result slides over the molecule card. Starter steps with a molecule now have it too.

## What is reused

- `whiteboard/board.ts`: strokes, eraser, undo, clear. New: a stroke may carry a colour.
- `whiteboard/inkInput.ts`: the pen sampling, moved out of `Whiteboard.tsx` so both use one copy.
- `whiteboard/drawings.ts`: the same in-memory store, one board per question. A reload starts clean, as the whiteboard does.
- `whiteboard/media.ts`: the screen size test.
- Structure of the column (grouped keys in one capsule): 21st.dev's vertical HeroUI Toolbar. Grid icon: Lucide Grid 3x3, listed on 21st.dev and already installed. No new dependency.

The panel is its own download, never fetched on a phone.

## Open choices

| Choice | Pick | Why |
|---|---|---|
| Side | Left | A right hand does not cover the keys, and the admin tab already holds the right edge |
| Grid on shut panel | Off | The grid is paper for writing. Shut means back to the plain question |
| Keep ink after a reload | No | Matches the whiteboard. Saving it needs storage and a delete rule |
| Other question types | Later | Match, sort and trace use drags of their own |
