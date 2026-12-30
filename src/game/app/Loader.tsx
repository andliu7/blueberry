/**
 * The front door: the loader that stands in front of the game on the way in.
 *
 * WHERE IT IS DRAWN. index.html draws all of it: Bloom moving in the middle,
 * the 0 to 100 count and a hand-written "blueberry" wordmark, on the game's
 * own ground gradient (the same stops as --bb-ground-top/--bb-ground-bottom in
 * src/game/theme.css, in both themes), plus a small inline script that drives
 * them. It has to, because on a cold open #root is empty until the site's
 * entry bundle and the game's lazy chunk have both arrived, and a React
 * component cannot cover a wait for React. This is option 3 of
 * documentation/BOOT-LOADER-BLOCKER.md; that doc says what is still the
 * owner's call.
 *
 * THE COUNT IS FOR A COLD LOAD OF THE SITE, ANY PAGE (owner, 2026-11-09: "it
 * should count when loading the site ... everything else can use the other
 * loader"). The head script sets html[data-boot] before paint on every
 * document load, so the first frame is the loader whatever the URL. It plays
 * once per document: after the reveal the element is deleted. Every later
 * move between pages, including into #/app from the site, is covered by the
 * site's LoaderGate (Bloom hopping, no number). On #/app the game reports
 * `game` and `ready` itself; on any other page index.html's script reports
 * both once #root has text, no route chunk is pending and LoaderGate is gone.
 *
 * ONE PROGRESS SIGNAL, AND IT IS THE HERO. The count is a huge numeral
 * anchored to the bottom-right corner (31vw, 260 px at most), the way
 * andliu.dev's is, in "Boot Nunito": Nunito Black cut down to the ten digits
 * and the letters of "blueberry" (about 2 kB, scripts/subset_boot_font.py)
 * and inlined in index.html as a data URI, because real Nunito only arrives
 * with the site's CSS and the game chunk, and a count that changes typeface
 * partway through reads as a glitch. The stage words ("Getting ready", the
 * middle beat from this file, "Almost there", "Ready") are spoken, not shown:
 * they go to a polite status region and into the progressbar's
 * aria-valuetext. The word is chosen from the VISIBLE number, never from the
 * milestones, so the two can never disagree. The words do not name the
 * mascot.
 *
 * THE WORDMARK WRITES ITSELF (owner, 2026-10-17: "scale it down and draw it
 * out as if writing"). Bottom-left, about 30 to 50 px tall. Each letter is
 * Nunito Black's outline as an SVG path with pathLength 1, so its stroke is
 * drawn by animating stroke-dashoffset from 1 to 0, then its ink fills in, one
 * letter 110 ms after the next. The paths were cut from the variable Nunito in
 * node_modules at weight 900 with fontTools; the font is the same one the
 * count uses, so the two read as one family.
 *
 * HOW BLOOM MOVES (owner, 29 Dec 2026: "continuous with the rest of them esp
 * with the eyes", and he did not like the jump and the spin). One loop: a
 * jump, a look to each side, a little hop straight into a bigger jump. Each
 * jump is a crouch, a true falling-body arc, a squash and a settle, and a
 * lower hop is a quicker one, as gravity has it. The spin and the wiggle are
 * gone. .boot-hop carries the height, the mark leans and squashes about its
 * feet, and the floor shadow shrinks as Bloom rises, all on one clock. The
 * keyframes are written by reports/dec29/loading/boot_moves.py.
 *
 * THE COUNT IS REAL, the way andliu.dev's is (andliu-portfolio
 * components/site/loader.tsx): five milestones, each worth part of 100.
 *
 *   parsed    5  the HTML is parsed (the inline script is running)
 *   entry    25  the site's entry bundle ran (DOMContentLoaded)
 *   game     30  the game's chunk arrived: this file is evaluated and mounted
 *   ready    30  a route's content committed under the field (BootReady)
 *   settled  10  the site's LoaderGate has left the document, then four
 *                frames in a row under 25 ms, or 400 ms
 *
 * Inside the step being waited on, the count may go as far as one short of
 * that step's end, never to it, so it never shows a step that has not
 * happened. It gets there three ways: files arriving (a PerformanceObserver on
 * 'resource' entries, worth up to half the step, 1 - e^(-files/40)), a quick
 * gear to 60 percent of the step at 26 ms a number, then a steady gear that
 * spreads what is left over the time remaining before the 15 s mark (30 s
 * once that has fired), at 250 to 700 ms a number. So it ticks at least every
 * 0.7 s until a step is very late, rather than racing and then sitting just
 * under a milestone for seconds. A file arriving only re-plans the count when
 * it would move it forward; re-planning on every file restarted the slow gear
 * before its first tick, which was the real cause of the long freezes.
 *
 * THE BAR UNDER BLOOM (owner, 29 Dec 2026: "a blueberry/bloom colored loading
 * bar") is the same number drawn as a length. It is planned with the count and
 * stopped with it, so the two always agree.
 *
 * THE COUNT NEVER GOES BACKWARDS. The number is a strip of rows 0 to 100
 * behind a one-row window, moved by one Web Animation per plan (it runs on the
 * compositor, so it keeps moving while the game's modules block the main
 * thread). When a plan is replaced, the number it had reached is worked out
 * from wall-clock time since the plan started, which is never behind what the
 * compositor has drawn, so a new plan can only start level or ahead.
 *
 * 100 MEANS THE SCREEN IS THERE. The field only comes down once `ready` has
 * been reported (a route's content committed), the site's LoaderGate has left,
 * and #root has visible text. No timer can skip that. At 15 s the count's
 * deadline moves to 30 s and a small line under Bloom says "Slow connection.
 * Still loading." so a long wait reads as slow, not stuck. The one exception
 * is a screen that never reports ready, such as the error boundary: after 30 s
 * it is revealed if #root has visible text, because an error page is better
 * than a loader that never ends. If #root is still empty the field stays up.
 * (Round 5 revealed at 15 s whatever was there, which on a slow phone was an
 * empty #root: a count of 100 over a white screen.) When it does come down,
 * the count runs on to 100 at 5 ms a number, 160 ms at most, holds 50 ms
 * (and at least 500 ms from the start), then hands off.
 *
 * THE HANDOFF: BLOOM JUMPS, THE CURTAIN LIFTS, BLOOM LANDS (owner,
 * 2026-10-17). The count, the wordmark and the floor shadow fade (140 ms).
 * Bloom jumps up and over in one curve (560 ms) and drops, smaller, onto the
 * biggest visible mascot on the screen underneath (any `.berry-origin` 36 px
 * or wider: the path's Bloom beside the current lesson, the welcome screen's
 * greeter), then squashes once as it lands.
 *
 * ONE FLIGHT, NO STOP (17 Dec 2026, mascot round 11). The jump used to be two
 * legs through a peak keyframe: up to a point above the page, where it eased
 * to a stop and hung for 130 to 200 ms on the blank ground, then a second leg
 * down and across, which carried it over the lesson's speech bubble and its
 * label on the way (critic, round 10). Now it is a single curve, drawn as 28
 * short straight pieces. It leaves slowly (the first two fifths of the time
 * are the pick-up), then moves at a steady speed all the way and arrives
 * still moving, so the squash on landing is the first time it stops. The
 * curve ends coming straight down onto the slot from above it, and Bloom
 * shrinks early in the flight, so by the time the curtain has uncovered the
 * page it is already small and above the slot: it never crosses the bubble
 * beside it. How high the curve goes is worked out from where the slot is, so
 * it stays inside the window. The landing is one squash and back, with no
 * stretch after it.
 *
 * 90 ms into the jump the ground lifts off the top like a curtain
 * (420 ms): the ground is drawn on #boot::before, so it can move while Bloom,
 * a child of #boot, stays free. Because the page underneath has already
 * reported ready and settled, the lift uncovers a finished screen, never bare
 * gradient (that was why an earlier curtain was dropped). The landing aims
 * body onto body and copies the target's outline filter.
 *
 * THE LANDING IS TO THE PIXEL (17 Dec 2026, mascot round 10). Both bodies are
 * worked out from each berry's own box with its transform switched off for
 * that one read: the body is 46 of the box's 64 units across and its middle
 * is 34 of 64 down. It used to be read off the body circle inside each
 * drawing, and that circle was wherever the berry's idle pose had it at that
 * moment (mid-breath, mid-lean), so the flying Bloom landed 60 px wide on a
 * 56 px berry and 3 px off. Two more things hold the match: the flying berry
 * drops its idle pose and stands at rest from the moment it is carried
 * (Berry.tsx reads the carried mark on the boot layer), and the real berry
 * under the loader stands exactly at rest too, with no breath yet.
 *
 * ONE FACE THROUGHOUT (29 Dec 2026). The loader's Bloom wears the game's face
 * now, tall eyes and small smile, so nothing changes as it lands. The real
 * berry is shown underneath at once and the flying one fades over it in
 * 130 ms. The two bodies are the same size in the same place. What is left of the loader
 * fades over the same moment (200 ms). The game berry's hello wave then waits
 * a beat after the landing and its arm grows out over five frames. With no
 * mascot on the screen underneath, Bloom shrinks away while the curtain lifts.
 *
 * aria-valuenow follows the VISIBLE number (re-read every 400 ms), not the
 * milestone total, so a screen reader never hears 100 while the screen says 70.
 *
 * While the field is up, #root is inert and aria-hidden, so
 * neither Tab nor a screen reader can reach the app behind it. The only
 * timer is the 30 s rule above, and it never reveals an empty #root.
 *
 * THIS FILE does three things: reports the two milestones only the game can
 * see (`game` and `ready`) through window.__blueberryBoot, names the middle
 * beat in one honest phrase, and lays the live <Berry> over the static Bloom
 * in index.html, so Bloom starts blinking. The moves are CSS on the wrapper
 * around the mark, so the live berry's own idle motion composes with them. The
 * static copy is hidden, not deleted, so if the student leaves before the
 * reveal and comes back, Bloom is there from the first frame again.
 *
 * The static SVG in index.html is a copy of BlueberryMark's art with the
 * "curious" face (open eyes, smile, no blush). It is the one place the mascot
 * is drawn by hand outside BlueberryMark.tsx, because it must paint before any script;
 * change one and change the other, or the swap shows.
 *
 * createPortal is React's escape hatch for rendering a subtree into a DOM node
 * outside the component's own parent. It is the right tool here because the
 * target is a node React did not create.
 *
 * Reduced motion (html[data-motion="reduced"], set by index.html from the
 * footer switch or the OS): no moves, no writing, no jump and no lift. The
 * count still ticks the same way (a number changing is not vestibular motion,
 * and a still screen for six seconds reads as hung), the floor shadow breathes
 * in opacity, the wordmark is simply there, and the handoff is one 160 ms
 * fade. `?boot=hold` keeps the field up until window.__blueberryBootRelease()
 * is called, for the contrast audit. Transitions are transform and opacity
 * only. Comments in index.html ship to every visitor, so the reasoning lives
 * here, where the bundler strips it.
 */

import { useEffect, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { Berry } from "../mascot/Berry";
import { progress } from "./progress";

/* ------------------------------------------------------- the ready signal -- */

let contentReady = false;
const readyListeners = new Set<() => void>();

/**
 * The route's own content has committed.
 *
 * Called by <BootReady/>, which is rendered INSIDE each Suspense boundary. A
 * component inside a boundary does not mount until every sibling in that
 * boundary has resolved, so its first effect is the honest moment "the page
 * behind the loader is now in position", which is the only definition of ready
 * this loader will accept.
 */
function markContentReady(): void {
  if (contentReady) return;
  contentReady = true;
  for (const listener of readyListeners) listener();
}

/** Renders nothing. Reports that the boundary it sits in has resolved. */
export function BootReady(): null {
  useEffect(markContentReady, []);
  return null;
}

/* -------------------------------------------------------------- the layer -- */

/** Matches .boot-stage --mark in index.html: 128 px, 160 px from 768 wide. */
function markPx(): number {
  return window.innerWidth >= 768 ? 160 : 128;
}

/** Fired by index.html's script once the layer is down. */
const GONE_EVENT = "blueberry:boot-gone";

type BootWindow = Window & { __blueberryBoot?: (step: "game" | "ready", word?: string) => void };

/**
 * Tell index.html's counter a milestone happened, with the word to say for it.
 * Safe when the layer is down: the script ignores reports it is not waiting for.
 */
function report(step: "game" | "ready", word?: string): void {
  (window as BootWindow).__blueberryBoot?.(step, word);
}

/**
 * The word for the middle beat, which is different for the two students who
 * hear it. A returning account has a journal to read and a place in a course to
 * find; a first run has neither and is being set up.
 */
function middleWord(): string {
  const snapshot = progress.getSnapshot();
  return snapshot.journal.length > 0 || snapshot.course !== null ? "Finding your place" : "Setting up";
}

/**
 * The slot Bloom is drawn into, or null when the field is not up. Looked up on
 * mount, not when this module is evaluated, because on a warm open the field
 * goes up after the site is already running, and on a second open the module
 * has long been evaluated.
 */
function openSlot(): HTMLElement | null {
  if (!document.documentElement.hasAttribute("data-boot")) return null;
  return document.getElementById("boot-mark");
}

export function Loader({ reducedMotion }: { readonly reducedMotion: boolean }): ReactElement | null {
  // useState with an initializer runs the lookup once, on mount.
  const [slot, setSlot] = useState(openSlot);

  // Unmount only (empty deps): the game is leaving, so the next way in must
  // wait for its own content to commit again.
  useEffect(() => () => {
    contentReady = false;
  }, []);

  useEffect(() => {
    if (slot === null) return;
    // The field can come down between render and this effect (the student left #/app).
    if (!slot.isConnected || !document.documentElement.hasAttribute("data-boot")) {
      setSlot(null);
      return;
    }

    // Milestone `game`: this chunk is running and the store has been read.
    report("game", middleWord());
    // The live Berry is portalled in on this same commit, drawn over the
    // static copy at the same size, so hiding the copy shows no seam.
    const still = slot.querySelector<SVGElement>(".boot-static");
    if (still) still.style.visibility = "hidden";

    // Milestone `ready`: a route's content committed under the field.
    const onReady = () => report("ready");
    if (contentReady) onReady();
    else readyListeners.add(onReady);

    const onGone = () => setSlot(null);
    window.addEventListener(GONE_EVENT, onGone);
    return () => {
      readyListeners.delete(onReady);
      window.removeEventListener(GONE_EVENT, onGone);
      if (still) still.style.visibility = "";
    };
  }, [slot]);

  if (slot === null) return null;
  return createPortal(
    <Berry sizePx={markPx()} reducedMotion={reducedMotion} mood="curious" behaviour="idle" />,
    slot,
  );
}
