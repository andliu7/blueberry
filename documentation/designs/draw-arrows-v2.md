# Drawing arrows, version 2 (owner, 28 Dec 2026)

Status: building. Owner's words: "I don't like the dots. I want you to make it so that you can drag nucleophilic
sites like double bonds, lone pairs ... when you select a double bond it should become dashed and then as you drag the
closer side forms a dashed line to your mouse or finger where there would be two dots representing the lone pair."

## 1. Picking up and dragging electrons

| Student does | Screen shows |
|---|---|
| Rests the mouse on a bond or pair | It thickens or brightens. No rings, no handles at rest. |
| Presses a double bond, anywhere along it | One of its two lines turns dashed: that is the pair being moved. |
| Presses a single bond | The one line turns dashed. |
| Drags it | A dashed line runs from the end nearer the press to the finger, with two dots at the finger. |
| Presses a lone pair | Its two dots lift off; a dashed line runs from where they sat to the finger. |
| Reaches a place the pair can go | The target gets the existing halo and the dots settle on it. |
| Lets go | The textbook curved arrow stays. |
| Taps an atom with nothing picked up | A small tag says how many lone pairs it has, and those pairs pulse once. "Cl: 3 lone pairs", "C: no lone pairs". |

- The end nearer the press is the atom that makes the new bond. It is fixed at the press, because it changes the answer
  (which carbon of C=C bonds). It does not flip while dragging.
- Hit areas follow the drawing: a bond is a strip along its whole length split at the middle, a pair is its two dots, an
  atom is its letter. Finger strips are at least 44 px across. While a pair is held, a bond only counts as a landing
  near its middle, so atoms win near their letters.
- Lone pairs stay drawn (owner rule, 15 Dec). The tap answers "does it have any" for atoms with none too.

## 2. Radicals

A double tap picks up one electron: one dot at the finger, a fishhook arrow. chem-core already models it. Nothing in the
sandbox has a radical step, so this ships with the first one (allylic or benzylic bromination with NBS), not before.

## 3. "Meet the molecules" before drawing

Pop-up boxes in the path tutorial's style, on the start drawing, one per starting material:
1. The box points at a molecule and names it, with one line on what it does here.
2. One question the student confirms by tapping then pressing Check: "Which one gives electrons?" and, for a catalyst,
   "What does FeCl3 do to Cl2?".
3. "Got it" goes on; "Skip" is always there. Shown the first time for each reaction; a "Meet the molecules" button replays it.
Names, roles and the giver/taker answer come from the reaction data (which atom the first arrow leaves), never typed twice.

## 4. EAS on a ring that already has a group

New reactions: chlorination of acetophenone (Cl2, FeCl3) to the meta product, and one ortho/para director as the
contrast (anisole). Steps drawn in full: Cl2's lone pair to iron, the ring attacks, the ring loses H+.
- The C=O shakes, its pi pair goes up to O: the ring is short of electrons.
- After the attack the positive charge moves round the ring one arrow at a time, form by form.
- Compare: ortho, para and meta side by side. For acetophenone the ortho and para routes each have a form with + on the
  carbon that carries C=O; the meta route never does.
- What decides meta is that charge clash, not crowding. Crowding is the reason a donor such as OCH3 gives more para than
  ortho, so sterics are shown there, and for acetophenone only as a small extra cost of ortho.
- A wrong site plays the reason for that site.

## 5. Checks

Every reaction still solvable by drag and by two taps; both ends of each double bond pick the right atom; phone and
desktop seen; reduced motion shows the resting states.
