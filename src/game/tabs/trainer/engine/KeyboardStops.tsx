/**
 * The keyboard's layer on the trainer canvas: one focusable stop per atom, lone pair and bond (canvasStops.ts), with a
 * box round the one in focus (a box, because the hint's own mark is a ring). Arrow keys move, a letter jumps to an element, Enter or Space picks electrons up and puts them down, Escape lets go.
 *
 * Only one stop is in the Tab order at a time, so Tab goes from the drawing straight to Undo and Check. The stops take
 * no pointer events, so a mouse or a finger reaches the canvas exactly as before. A press goes to the interaction
 * machine as a command, the door it keeps for input that has no pointer.
 */

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { MechanismStep } from "@blueberry/chem-core";
import { targetKey, type InteractionEvent, type MechanismDraft } from "@blueberry/interaction";
import type { StepScene } from "../../../render/layout/stepScene";
import type { DrawTarget } from "../hitLayout";
import { canvasStops, canvasWords, jumpTo, type CanvasStop } from "./canvasStops";
import type { PolarBond, StereoBondMark } from "./question";

export const CANVAS_LABEL = "The drawing. Arrow keys move between atoms, bonds and lone pairs. A letter jumps to an element, like O for oxygen. Enter picks electrons up, and Enter again drops them. Escape lets go.";

const NEXT = new Set(["ArrowRight", "ArrowDown"]);
const BACK = new Set(["ArrowLeft", "ArrowUp"]);

export interface KeyboardStopsProps {
  readonly step: MechanismStep;
  readonly scene: StepScene;
  readonly targets: readonly DrawTarget[];
  readonly draft: MechanismDraft;
  readonly refusals: number;
  readonly polar: readonly PolarBond[] | undefined;
  readonly stereo: readonly StereoBondMark[] | undefined;
  /** The atoms the hint has a ring on, as ids with spaces between; "" for none. A string, so an unchanged hint is an unchanged prop. */
  readonly ringed: string;
  readonly dispatch: (event: InteractionEvent) => void;
  /** Speaks one line through the canvas's live region. */
  readonly say: (line: string) => void;
}

export const KeyboardStops = memo(function KeyboardStops({ step, scene, targets, draft, refusals, polar, stereo, ringed, dispatch, say }: KeyboardStopsProps) {
  const words = useMemo(() => canvasWords(step, scene, polar, stereo), [step, scene, polar, stereo]);
  const stops = useMemo(() => canvasStops(words, targets, draft.armed, new Set(ringed.split(" ").filter(Boolean))), [words, targets, draft.armed, ringed]);
  const [at, setAt] = useState<string | null>(null);
  const group = useRef<SVGGElement>(null);
  const here = Math.max(0, stops.findIndex((stop) => stop.key === at));

  // Say what a press did. Runs when the drawing changes, whoever changed it, and never on the first render.
  const before = useRef({ armed: draft.armed, arrows: draft.arrows, refusals });
  useEffect(() => {
    const was = before.current;
    before.current = { armed: draft.armed, arrows: draft.arrows, refusals };
    const last = draft.arrows[draft.arrows.length - 1];
    const n = draft.arrows.length;
    if (n > was.arrows.length && last !== undefined) say(`Arrow drawn ${words.arrow(last)}. ${n} arrow${n === 1 ? "" : "s"} drawn.`);
    else if (n < was.arrows.length) say(`Arrow removed. ${n === 0 ? "None" : n} left.`);
    else if (refusals > was.refusals) say("Those electrons cannot go there. You are still holding them.");
    else if (draft.armed !== null && draft.armed !== was.armed) say("Picked up. Move to an atom or a bond and press Enter.");
    else if (draft.armed === null && was.armed !== null) say("Let go.");
  }, [draft.armed, draft.arrows, refusals, words, say]);

  // The box goes round everything written for the atom, and only the browser knows how wide its letters came out.
  const current = stops[here];
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    if (current?.target.kind !== "atom") return setBox(null);
    const next = atomBox(group.current, current, targets);
    setBox((old) => (old !== null && old.x === next.x && old.y === next.y && old.w === next.w && old.h === next.h ? old : next));
  }, [current, targets]);

  const go = (index: number) => {
    const stop = stops[index];
    if (stop === undefined) return;
    setAt(stop.key);
    group.current?.querySelectorAll<SVGGElement>("[data-stop]")[index]?.focus();
  };
  const press = (stop: CanvasStop) => {
    setAt(stop.key);
    if (!stop.usable) return say("Nothing to pick up on an atom. Electrons start at a lone pair or a bond.");
    dispatch({ kind: "command", command: { kind: "selectTarget", target: stop.target } });
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const stop = stops[here];
    if (NEXT.has(event.key)) go((here + 1) % stops.length);
    else if (BACK.has(event.key)) go((here - 1 + stops.length) % stops.length);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(stops.length - 1);
    else if ((event.key === "Enter" || event.key === " ") && stop !== undefined) {
      // A key held down repeats, and a repeat would pick the pair up and put it straight back.
      if (!event.repeat) press(stop);
    } else if (/^[a-z]$/i.test(event.key)) {
      const next = jumpTo(stops, here, event.key.toLowerCase());
      if (next < 0) say(`Nothing here starts with ${event.key.toUpperCase()}.`);
      else go(next);
    } else if (event.key === "Escape" && draft.armed !== null) dispatch({ kind: "command", command: { kind: "clearSelection" } });
    else return;
    // The page scrolls on arrows and Space, and the lesson has its own Enter and Escape.
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <g ref={group} onKeyDown={onKeyDown} data-canvas-keys>
      {stops.map((stop, i) => (
        <g
          key={stop.key}
          data-stop={targetKey(stop.target)}
          className="push-stop"
          role="button"
          tabIndex={i === here ? 0 : -1}
          aria-label={stop.label}
          aria-disabled={stop.usable ? undefined : true}
          aria-pressed={stop.held ? true : undefined}
          onFocus={() => setAt(stop.key)}
          // Only a screen reader's own "activate" lands here: the stop takes no pointer events.
          onClick={() => press(stop)}
        >
          {/* Two strokes, card colour under ink, so the box shows on a bond, a letter or the bare canvas. */}
          {["push-stop__under", "push-stop__ring"].map((name) =>
            stop.draw.along === undefined ? (
              <Outline key={name} name={name} box={stop === current && box !== null ? box : square(stop.draw.centre, stop.target.kind === "atom" ? stop.draw.radius + 6 : 10)} />
            ) : (
              <path key={name} className={name} d={bondBox(stop.draw.along[0], stop.draw.along[1])} />
            ),
          )}
        </g>
      ))}
    </g>
  );
});

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
const square = (at: { readonly x: number; readonly y: number }, r: number): Box => ({ x: at.x - r, y: at.y - r, w: 2 * r, h: 2 * r });

function Outline({ name, box }: { readonly name: string; readonly box: Box }) {
  return <rect className={name} x={box.x} y={box.y} width={box.w} height={box.h} rx={6} />;
}

/** Air between the box and what it goes round, and half the size of a drawn lone pair, canvas units. */
const BOX_AIR = 4;
const PAIR_HALF = 7;

/**
 * Round the atom's letter, its written hydrogens and its charge. A lone pair or a partial charge that would sit under
 * the box's line is taken inside; the rest stay out, so the box does not swell over the atom next door. A bare carbon
 * has nothing written, and gets a small square on its corner.
 */
function atomBox(group: SVGGElement | null, stop: CanvasStop, targets: readonly DrawTarget[]): Box {
  const atomId = stop.target.kind === "atom" ? stop.target.atomId : "";
  const drawn = [...(group?.ownerSVGElement?.querySelectorAll<SVGGElement>("[data-atom]") ?? [])].find((g) => g.dataset.atom === atomId);
  // The balls the other trainers draw are round, and their size is known.
  if (drawn === undefined || typeof drawn.getBBox !== "function") return square(stop.draw.centre, stop.draw.radius + 6);
  const measured = (what: string): Box[] =>
    [...drawn.querySelectorAll<SVGGraphicsElement>(what)].map((el) => {
      const b = el.getBBox();
      // The browser measures text with room above and below for tails and accents. No symbol here has any.
      const slack = el instanceof SVGTextElement ? b.height * 0.17 : 0;
      return { x: b.x, y: b.y + slack, w: b.width, h: b.height - 2 * slack };
    });
  let box = measured(".push-skel__label, .push-skel__charge").reduce(union, square(stop.draw.centre, 10));
  // The pairs come in all together or not at all: a box round two of three looked like it missed one.
  const pairs = targets.filter((t) => t.target.kind === "lonePair" && t.target.atomId === atomId).map((t) => square(t.centre, PAIR_HALF));
  if (pairs.some((n) => touches(box, n))) box = pairs.reduce(union, box);
  box = measured(".push-skel__delta").filter((n) => touches(box, n)).reduce(union, box);
  return { x: box.x - BOX_AIR, y: box.y - BOX_AIR, w: box.w + 2 * BOX_AIR, h: box.h + 2 * BOX_AIR };
}

function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
/** Would `n` be under the box's line, or as good as? */
function touches(a: Box, n: Box): boolean {
  const air = BOX_AIR + 1;
  return n.x < a.x + a.w + air && n.x + n.w > a.x - air && n.y < a.y + a.h + air && n.y + n.h > a.y - air;
}

/**
 * The box round the stretch a to b, turned to lie along it: for a bond. Never wider than it is long, so on a short
 * bond it still points along the bond, and does not cover the partial charge written beside it.
 */
function bondBox(a: { readonly x: number; readonly y: number }, b: { readonly x: number; readonly y: number }): string {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const r = Math.min(11, Math.max(7, len * 0.32));
  const nx = (-(b.y - a.y) / len) * r;
  const ny = ((b.x - a.x) / len) * r;
  return `M ${a.x + nx} ${a.y + ny} L ${b.x + nx} ${b.y + ny} L ${b.x - nx} ${b.y - ny} L ${a.x - nx} ${a.y - ny} Z`;
}
