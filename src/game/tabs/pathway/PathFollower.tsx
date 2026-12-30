/**
 * BLOOM FOLLOWS THE STUDENT DOWN THE PATH (owner, 25 Dec 2026).
 *
 * At rest he is the button beside the current lesson (PathMascot.tsx), and
 * nothing here is drawn. Scroll until that spot is gone and stay put for four
 * seconds, and this second drawing of him takes over: he bounces in from the
 * edge he was left behind, lands beside a lesson near the middle, plays one of
 * his little acts (pathFollow.ts BEATS), then settles. Press a lesson and he hops onto the
 * top edge of its popup, and back when it closes. Scroll home and he hops home.
 *
 * NEVER TWO OF HIM. While this one is out, `data-out` is on the root, and the
 * stylesheet hides both the one beside the current lesson and the one that
 * peeks under the popup on a phone (path-follow.css). That is why this is drawn
 * before the track and the popup: the rule reaches forward to later siblings.
 *
 * WHAT RUNS WHEN. The scroll listener only writes down the time. The page is
 * measured when it has been still for 0.6 s (is his usual spot back?) and again
 * at four seconds (shall he come along?). The jump is a transform
 * handed to the browser in one go (element.animate), so no code of ours runs
 * per frame. He is placed on the page, not on the screen, so he scrolls with
 * the lessons by himself.
 *
 * DECORATION. The whole thing is hidden from screen readers, takes no presses
 * and cannot be focused.
 *
 * THE POPUP IS A MODAL DIALOG, which the browser draws above everything else on
 * the page. To stand on it he has to join that top layer, which is what the
 * `popover` attribute is for: it is put on only while he is on a popup. A
 * browser without popover simply leaves him out of it.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Berry } from "../../mascot/Berry";
import type { VividReaction } from "../../mascot/bloomVivid";
import {
  BEATS,
  BLOOM_PX,
  FOLLOW,
  SHORT_BEAT,
  beatReady,
  bounceIn,
  enterSide,
  followMove,
  hopTo,
  inView,
  landingSpot,
  perchOn,
  type Beat,
  type Box,
  type FollowFace,
  type JumpFrame,
  type Point,
} from "./pathFollow";
import "./path-follow.css";

/** Where he is: beside the current lesson (not drawn here), beside another lesson, or on the popup. */
type Place = "home" | "lesson" | "popup";

const boxOf = (el: Element | null): Box | null => {
  if (el === null) return null;
  const { left, top, right, bottom } = el.getBoundingClientRect();
  return right > left && bottom > top ? { left, top, right, bottom } : null;
};
const homeEl = () => document.querySelector(".path-row__mascot");

/** The stretch of the path the student can see: under the sticky unit card, above the phone's tab bar. */
function viewBox(root: HTMLElement): Box {
  const column = root.parentElement!.getBoundingClientRect();
  const card = boxOf(document.querySelector(".path-unitbar"));
  const tabs = boxOf(document.querySelector("nav.tabbar"));
  // On a wide screen the tab bar is a rail down the side, and takes nothing off the bottom.
  const bottom = tabs !== null && tabs.top > window.innerHeight / 2 ? tabs.top : window.innerHeight;
  return {
    left: Math.max(8, column.left),
    right: Math.min(window.innerWidth - 8, column.right),
    top: Math.max(0, card?.bottom ?? 0) + 4,
    bottom: bottom - 4,
  };
}

/** Everything on screen he must not cover: anything pressable anywhere, and every line of text on the path. */
function blockedBoxes(root: HTMLElement, view: Box): Box[] {
  const found: Box[] = [];
  const add = (el: Element) => {
    // The pressed lesson's own name is not on screen while its popup says it.
    if (root.contains(el) || el.closest(".path-row__mascot, [data-in-popup]") !== null) return;
    const box = boxOf(el);
    if (box !== null && box.bottom > view.top - 60 && box.top < view.bottom + 60) found.push(box);
  };
  document.querySelectorAll("a, button, .path-row__slab").forEach(add);
  const words = document.createTreeWalker(root.parentElement!, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const text = words.currentNode;
    if (text.nodeValue?.trim() && text.parentElement !== null) add(text.parentElement);
  }
  return found;
}

const modalOpen = () => document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], #path-unitmenu') !== null;

/** The name drawn beside a stop, or under a side quest. */
function nameOf(id: string): HTMLElement | null {
  const side = document.querySelector<HTMLElement>(`[data-side-id="${CSS.escape(id)}"] > .path-name`);
  return side ?? document.querySelector(`[data-road-id="${CSS.escape(id)}"]`)?.closest(".path-row")?.querySelector<HTMLElement>(".path-row__name") ?? null;
}

/** `popup` is the id of the stop whose popup is open, or null. */
export function PathFollower({ popup, reducedMotion }: { readonly popup: string | null; readonly reducedMotion: boolean }) {
  const popupOpen = popup !== null;
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);
  // Refs, not state: the scroll listener and the timers read these, and none of them changes what React draws.
  const placeRef = useRef<Place>("home");
  /** Where his box's corner sits, measured from his own container's corner. */
  const atRef = useRef<Point>({ x: 0, y: 0 });
  const timersRef = useRef<number[]>([]);
  const movesRef = useRef<Animation[]>([]);
  const lastBeatRef = useRef<number | null>(null);
  /** Which act is next. */
  const nextBeatRef = useRef(0);
  /** Where he was before the popup opened, so he can go back. */
  const returnRef = useRef<Place>("home");
  const stillRef = useRef(reducedMotion);
  stillRef.current = reducedMotion;

  const [out, setOut] = useState(false);
  const [face, setFace] = useState<FollowFace>("idle");
  const [lessonSide, setLessonSide] = useState<-1 | 1>(-1);
  // The reaction to play, with a counter that is bumped to play it again (see "bump a counter" in PathMascot.tsx).
  const [act, setAct] = useState<{ readonly vivid: VividReaction | undefined; readonly vividKey: number }>({ vivid: undefined, vividKey: 0 });
  const play = useCallback((vivid: VividReaction) => setAct((a) => ({ vivid, vividKey: a.vividKey + 1 })), []);

  const quiet = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  /** Turn a point on the screen into one measured from his container. */
  const toOwn = useCallback((p: Point): Point => {
    if (placeRef.current === "popup") return p;
    const base = rootRef.current!.parentElement!.getBoundingClientRect();
    return { x: p.x - base.left, y: p.y - base.top };
  }, []);

  /** Put him somewhere now, or play a jump that ends there. Points are on the screen. */
  const move = useCallback(
    (to: Point, frames: readonly JumpFrame[] | null, fadeIn: boolean) => {
      const root = rootRef.current;
      const body = bodyRef.current;
      if (root === null || body === null) return;
      for (const old of movesRef.current) old.cancel();
      movesRef.current = [];
      const end = toOwn(to);
      atRef.current = end;
      root.style.transform = `translate3d(${end.x}px, ${end.y}px, 0)`;
      if (stillRef.current || frames === null) {
        if (fadeIn) movesRef.current = [root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" })];
        return;
      }
      const base = toOwn({ x: 0, y: 0 });
      const total = frames.at(-1)!.ms;
      const at = (f: JumpFrame) => f.ms / total;
      const timing = { duration: total, easing: "linear" } as const;
      movesRef.current = [
        root.animate(
          frames.map((f) => ({ offset: at(f), transform: `translate3d(${f.x + base.x}px, ${f.y + base.y}px, 0)` })),
          timing,
        ),
        body.animate(
          frames.map((f) => ({ offset: at(f), transform: `scale(${f.sx}, ${f.sy})` })),
          timing,
        ),
      ];
      if (fadeIn) movesRef.current.push(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90 }));
    },
    [toOwn],
  );

  /** Where he is on the screen this instant, mid jump included. */
  const whereNow = useCallback((): Box | null => boxOf(rootRef.current), []);

  /** He is back at the current lesson: this drawing steps out and that one shows. */
  const goHome = useCallback(() => {
    quiet();
    placeRef.current = "home";
    setFace("idle");
    setOut(false);
  }, [quiet]);

  /** Hop to the usual spot, then hand over to the Bloom that lives there. */
  const hopHome = useCallback(
    (from: Point, home: Box) => {
      quiet();
      const to = { x: home.left, y: home.top };
      const frames = hopTo(from, to);
      setFace("idle");
      move(to, frames, false);
      timersRef.current.push(window.setTimeout(goHome, stillRef.current ? 0 : frames.at(-1)!.ms));
    },
    [goHome, move, quiet],
  );

  const playBeat = useCallback((beat: Beat, afterMs: number) => {
    for (const step of beat) {
      timersRef.current.push(
        window.setTimeout(() => {
          setFace(step.face);
          if (step.act !== undefined) play(step.act);
          const here = step.hop && !stillRef.current ? whereNow() : null;
          if (here !== null) move({ x: here.left, y: here.top }, hopTo({ x: here.left, y: here.top }, { x: here.left, y: here.top }), false);
        }, afterMs + step.atMs),
      );
    }
  }, [move, play, whereNow]);

  /**
   * The page is still: stay, go home, or come and see. `longEnough` is whether
   * it has been still for the full wait. Returns false when he wants to come
   * but it has not, so the caller asks again later.
   */
  const settled = useCallback(
    (movedDown: boolean, longEnough: boolean): boolean => {
      const root = rootRef.current;
      if (root === null || placeRef.current === "popup" || document.hidden || modalOpen()) return true;
      const view = viewBox(root);
      const home = boxOf(homeEl());
      const spot = placeRef.current === "lesson" ? whereNow() : null;
      const next = followMove(home, spot, view);
      if (next === "stay") return true;
      if (next === "follow" && !longEnough) return false;
      const middle = (view.left + view.right) / 2;
      /** Just past the edge he comes in from, a little toward the middle of the path. */
      const edge = (x: number, last: Box | null): Point => {
        const column = root.parentElement!.getBoundingClientRect();
        return {
          x: x + (middle - BLOOM_PX / 2 - x) * 0.35,
          // Never below the end of the page, or the page would grow while he waits.
          y: enterSide(last, view, movedDown) === "top" ? -BLOOM_PX : Math.min(window.innerHeight, column.bottom - BLOOM_PX),
        };
      };
      if (next === "home") {
        const to = home!;
        hopHome(inView(spot, view) ? { x: spot!.left, y: spot!.top } : edge(to.left, spot), to);
        return true;
      }
      const lessons = [...document.querySelectorAll(".path-row__slab")].map(boxOf).filter((b): b is Box => b !== null);
      const landing = landingSpot(lessons, blockedBoxes(root, view), view);
      if (landing === null) {
        // Nowhere clear to stand. If he was out he simply is not on screen, which is the honest end of it.
        return true;
      }
      quiet();
      placeRef.current = "lesson";
      setOut(true);
      setLessonSide(landing.lessonSide);
      setFace("idle");
      const frames = bounceIn(edge(landing.at.x, spot ?? home), landing.at);
      move(landing.at, frames, true);
      const now = performance.now();
      const full = landing.bubbleFits && beatReady(lastBeatRef.current, now);
      if (full) lastBeatRef.current = now;
      playBeat(full ? BEATS[nextBeatRef.current++ % BEATS.length]! : SHORT_BEAT, stillRef.current ? 0 : frames.at(-1)!.ms);
      return true;
    },
    [hopHome, move, playBeat, quiet, whereNow],
  );

  // The scroll listener: it writes down the time and the direction, and keeps one timer going.
  useEffect(() => {
    let lastAt = 0;
    let lastY = window.scrollY;
    let restY = lastY;
    let down = true;
    let timer: number | undefined;
    /** The timer now going is the long wait, not the short one. */
    let long = false;
    const check = () => {
      const still = performance.now() - lastAt;
      if (still < FOLLOW.settleMs - 1) {
        timer = window.setTimeout(check, FOLLOW.settleMs - still);
        return;
      }
      timer = undefined;
      long = false;
      if (lastY !== restY) down = lastY > restY;
      restY = lastY;
      if (settled(down, still >= FOLLOW.followMs - 1)) return;
      long = true;
      timer = window.setTimeout(check, FOLLOW.followMs - still);
    };
    const onScroll = () => {
      lastAt = performance.now();
      lastY = window.scrollY;
      // Moving again: the long wait starts over.
      if (long) {
        window.clearTimeout(timer);
        timer = undefined;
        long = false;
      }
      timer ??= window.setTimeout(check, FOLLOW.settleMs);
    };
    // Another unit's page has its own current lesson, or none: start again from rest.
    const onRoute = () => {
      if (placeRef.current !== "popup") goHome();
    };
    // Nobody is watching: finish the jump and drop the rest of the beat.
    const onHide = () => {
      if (!document.hidden) return;
      const goingHome = placeRef.current === "home";
      quiet();
      for (const run of movesRef.current) run.finish();
      if (!goingHome) setFace(placeRef.current === "popup" ? "glad" : "idle");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onRoute);
    window.addEventListener("resize", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onRoute);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [goHome, quiet, settled]);

  useEffect(() => quiet, [quiet]);

  /* The popup's title is the lesson's name, so the one beside the chip steps out and Bloom has room to stand. */
  useLayoutEffect(() => {
    const name = popup === null ? null : nameOf(popup);
    if (name === null) return undefined;
    name.dataset["inPopup"] = "";
    return () => void delete name.dataset["inPopup"];
  }, [popup]);

  /*
   * THE POPUP OPENS AND CLOSES. A layout effect, so on the very frame the Bloom
   * beside the lesson is hidden this one is already standing in his place. The
   * jump itself waits one frame, because the popup has not been opened yet when
   * this runs (NodeSheet opens it in an effect of its own) and has no size.
   */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!popupOpen || root === null || typeof root.showPopover !== "function") return undefined;
    const home = boxOf(homeEl());
    const shown = { top: 0, bottom: window.innerHeight };
    const was: Place = placeRef.current;
    const now = was === "home" ? home : whereNow();
    // Off screen, or never on this page: he drops in from above instead.
    const from: Point | null = now !== null && inView(now, shown) ? { x: now.left, y: now.top } : null;
    returnRef.current = was;
    const returnTo = atRef.current;
    quiet();
    placeRef.current = "popup";
    setOut(true);
    setFace("glad");
    // The small smiling nod as he takes off; a smile and a wave once he is up there.
    play("nod");
    root.setAttribute("popover", "manual");
    move(from ?? { x: window.innerWidth / 2, y: -BLOOM_PX * 2 }, null, false);

    const panelBox = (): Box | null => {
      const panel = document.querySelector<HTMLElement>(".ns-sheet[open] .ns-panel");
      const sheet = panel?.closest("dialog") ?? null;
      if (panel === null || sheet === null) return null;
      // The panel slides up as it opens. Its place inside the dialog does not, so that is what is read.
      const base = sheet.getBoundingClientRect();
      const left = base.left + panel.offsetLeft;
      const top = base.top + panel.offsetTop;
      return { left, top, right: left + panel.offsetWidth, bottom: top + panel.offsetHeight };
    };
    let watcher: ResizeObserver | undefined;
    const frame = window.requestAnimationFrame(() => {
      const panel = panelBox();
      // Shown after the dialog, so he is drawn in front of it.
      root.showPopover();
      if (panel === null) return;
      const start = from ?? { x: (panel.left + panel.right) / 2, y: -BLOOM_PX };
      // The lessons, names and buttons behind the sheet: he stands where he hides none of them.
      const behind = blockedBoxes(root, { left: panel.left, right: panel.right, top: 0, bottom: panel.top });
      const perch = perchOn(panel, start.x, { top: 0 }, behind);
      const frames = from === null ? bounceIn(start, perch) : hopTo(start, perch);
      move(perch, frames, from === null);
      timersRef.current.push(window.setTimeout(() => play("hello"), stillRef.current ? 0 : frames.at(-1)!.ms));
      // If the popup changes height or the window turns, he keeps his feet on its edge.
      let first = true;
      watcher = new ResizeObserver(() => {
        if (first) {
          first = false;
          return;
        }
        const next = panelBox();
        if (next !== null) move(perchOn(next, atRef.current.x, { top: 0 }, behind), null, false);
      });
      watcher.observe(document.querySelector(".ns-sheet .ns-panel")!);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      watcher?.disconnect();
      if (!root.isConnected) return;
      const on = whereNow();
      if (root.matches(":popover-open")) root.hidePopover();
      root.removeAttribute("popover");
      const start: Point = on === null ? { x: 0, y: -BLOOM_PX } : { x: on.left, y: on.top };
      placeRef.current = "lesson";
      const back = boxOf(homeEl());
      if (back !== null && inView(back, shown)) {
        hopHome(start, back);
        return;
      }
      if (returnRef.current === "lesson") {
        // Back beside the lesson he was at, wherever the page has gone since.
        const base = root.parentElement!.getBoundingClientRect();
        const to = { x: returnTo.x + base.left, y: returnTo.y + base.top };
        setFace("idle");
        move(to, hopTo(start, to), false);
        return;
      }
      // His usual spot is off screen and he had not followed yet: let him, once the popup has gone.
      goHome();
      timersRef.current.push(window.setTimeout(() => settled(true, true), 400));
    };
    // Only the popup opening and closing may run this.
  }, [popupOpen]);

  const looking = face === "curious" ? { x: lessonSide, y: 0.1 } : face === "away" || face === "whistle" || face === "dance" ? { x: -lessonSide, y: -0.6 } : undefined;

  return (
    <div ref={rootRef} className="path-follow" data-out={out ? "" : undefined} data-face={face} data-lesson={lessonSide === -1 ? "left" : "right"} data-still={reducedMotion ? "" : undefined} aria-hidden>
      {out && face === "curious" ? <span className="path-mascot__line path-follow__line">Hm...?</span> : null}
      {/* Always here, even empty: a jump is handed to this element before React has drawn the berry inside it. */}
      <span ref={bodyRef} className="path-follow__body">
        {out ? (
          <span className="path-follow__tilt">
            <Berry
              mood={face === "glad" ? "happy" : "curious"}
              lookAt={looking}
              pursed={face === "whistle" || face === "dance"}
              {...act}
              reducedMotion={reducedMotion}
              sizePx={BLOOM_PX}
            />
          </span>
        ) : null}
      </span>
      {out && !reducedMotion ? (face === "dance" ? [0, 1300] : face === "whistle" ? [0] : []).map((lateMs) => (
        <svg key={`${face}${lateMs}`} className="path-follow__note" viewBox="0 0 16 20" style={{ animationDelay: `${200 + lateMs}ms` }}>
          <path d="M6.2 15.6V3.4l7-1.8v11.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
          <ellipse cx="3.9" cy="15.9" rx="2.9" ry="2.3" fill="currentColor" transform="rotate(-18 3.9 15.9)" />
          <ellipse cx="10.9" cy="13.2" rx="2.9" ry="2.3" fill="currentColor" transform="rotate(-18 10.9 13.2)" />
        </svg>
      )) : null}
    </div>
  );
}
