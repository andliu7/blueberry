# Blueberry accessibility self-check

**This is our own check. It is not a finished VPAT or an Accessibility Conformance Report, and no outside tester has
looked at it.** Today Blueberry does not fully meet WCAG 2.1 A and AA. The failures are listed first.

- **Checked:** 29 Dec 2026, on the development copy, in Chrome on Windows.
- **Standard:** WCAG 2.1, levels A and AA.
- **Three screens:** a lesson (Directing effects, opening card and first eight questions), the drawing screen
  (bromomethane and hydroxide in full, and by keyboard also 1,3-butadiene and HBr, cold, which has two steps), and the
  class page with its "Most missed" sheet, on sample data.
- **How:** the axe-core checker at 390 and 1280 wide in light and dark, and at 320 wide in light. Lesson questions were
  checked at 390 in light only. We also used only the keyboard, set wider text spacing, and read the code.

We ran the drawing screen and the class page again the same day, after fixing three problems listed in the first version:
Tab leaving the drawing screen, hints that only showed on screen, and a wrong arrow drawn with no words. The lesson was
not run again.

**A correction.** An earlier version of this report said Tab stays on the drawing screen. That was wrong: after a right
step, Tab went out of the replay and into the page hidden behind it. We fixed that and checked it again by keyboard at 390
and 1280 wide, in light and dark. The axe checker was not run again after that fix, or after two later ones on the
same day: letter keys on the drawing, and spoken names for the resonance cards on the replay.

Automatic checkers find only some problems. A screen with no axe failure is not proven accessible.

## What fails

| Screen | Rule | Problem |
|---|---|---|
| Lesson | 1.1.1 Non-text content (A) | The molecule drawing above a question is hidden from screen readers and has no description. Some questions cannot be answered without seeing it. |
| Class page | 1.1.1 Non-text content (A) | On a "Most missed" question, some molecule drawings still have no description. Where the drawing has a caption, the caption is read out. |
| Lesson | 2.4.3 Focus order (A) | After Continue, focus drops to the top of the page, and the next question is not read out. |
| Drawing | 1.4.3 Contrast (AA) | In light mode, the small δ+ and δ− in the key are too faint: 3.51 and 4.48 to 1. The rule is 4.5 to 1. They are on the page behind the drawing, which a student sees before starting. |
| Drawing, class page | 2.5.3 Label in name (A) | The level, coins and (on a wide screen) course buttons have spoken names that do not match their visible text, so voice control may miss them. |
| All three | 2.4.2 Page titled (A) | Every screen has the same title, "Blueberry". |
| All three | 2.4.1 Bypass blocks (A) | There is no "skip to content" link. The class page has headings, which may be enough. We count this as open. |

## What works on these screens

| Screen | Rule | What we saw |
|---|---|---|
| Drawing | 2.1.1 Keyboard (A) | Two full reactions, one of them with two steps, were drawn, checked and marked right with keys alone. An automated test shows that every step of every Sandbox reaction can be drawn from the keyboard's stops. |
| Drawing | 1.1.1, 4.1.2 (A) | Each atom, bond and lone pair has a spoken name, such as "Carbon, partly positive, bonded to bromine, hydrogen 3". Picking up and dropping an arrow is announced. When a hint puts a ring on an atom or bond, the hint line names it and its spoken name says "ringed". |
| Drawing | 2.4.7 Focus visible (AA) | A square box shows the atom or bond the keyboard is on. Hints use a blue ring, so the two look different. |
| Drawing | 2.4.3 Focus order (A) | Tab stays on the drawing screen, and on the replay that covers it after a right step: 30 presses of Tab never left it. After a wrong check, focus is on "Got it". Enter or Escape there goes back to the atom or bond the student was on. After a right check, focus is on Continue for a second or two. If no key is pressed, the replay then opens by itself and focus moves to it. "Next step" goes to the next drawing. |
| Drawing | 4.1.2 Name, role, value (A) | On the replay, the buttons that skip through the animation and the one that goes to the next step have different names. |
| Drawing | 2.5.1 Pointer gestures (A) | An arrow can be drawn with taps or keys. Dragging is optional. |
| Lesson | 2.1.1 Keyboard (A) | Eight questions were answered with Tab, Space and Enter. |
| Lesson | 4.1.3 Status messages (AA) | The right or wrong message is in a live region, and focus moves to Continue. |
| Class page | 1.1.1 Non-text content (A) | The picture of a wrong arrow says in words where that arrow goes and where the right one goes. When the mistake was leaving an arrow out, it says which one. |
| Drawing | 2.1.1 Keyboard (A) | Typing a letter jumps to the next atom, lone pair or bond of that element, so a long molecule does not have to be walked one stop at a time. |
| Drawing | 4.1.2 Name, role, value (A) | On the replay, each resonance form card is read as its number, major or minor, and the reason. |
| Class page | 1.4.1 Use of color (A) | Each bar has its own words and number. |
| All three | 1.4.10 Reflow (AA) | At 320 wide, nothing scrolls sideways. |
| All three | 1.4.12 Text spacing (AA) | With wider spacing, nothing scrolled sideways, and we saw no lost text on the screens we looked at. |
| All three | 3.1.1 Language (A) | The page is marked as English. |

## What we did not test

- **Any real screen reader.** We read the names and messages in the page. Nobody has listened with NVDA, JAWS, VoiceOver
  or TalkBack. This is the biggest gap.
- **Anyone who uses assistive technology.** No disabled student has tried these screens.
- Whether the letter keys work with each screen reader. Some keep single letters for their own shortcuts until they
  switch to typing mode.
- Safari, Firefox, a real phone, switch control, voice control and Windows high contrast.
- Browser zoom to 200% (1.4.4). We tested narrow widths, not zoom.
- Text contrast over gradients and pictures, which axe marked "needs a person to check".
- Contrast of icons, borders and drawn bonds (1.4.11).
- Turning the phone sideways. One lesson question was opened at 844 by 390: it works, but the answer panel covers about
  half the screen.
- Lesson steps after the eighth question, including matching pairs and the end screen, and other lessons.
- Whether the replay opening by itself is a problem for someone using a screen reader. It can cut off what is being read.
- Reactions with a choice of routes in the real app. Only the automated test covers those.
- Videos and captions (1.2), sign-in, payment, flashcards, the 3D model, Focus and the home page.

A rule that is not in this report was not judged. It should not be read as a pass.

## What to fix first

1. Describe the molecule in each lesson question, without giving away the answer.
2. Move focus to the next question after Continue.
3. Give each screen its own title, add a skip link, darken δ+ and δ−, and match the three button names.
4. Sit down with a screen reader user before calling any of this done.
