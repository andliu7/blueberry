/**
 * The React half of bloomVivid.ts for a screen that owns a berry: which vivid
 * reaction to play, a counter that replays it, and the verbs that change it.
 *
 * Spread `berry` into <Berry>. Spread `pokeHandlers` onto whatever button
 * wraps the berry (the berry itself is a picture, not a control, so the
 * button, its 44 px target and its name stay with the screen).
 *
 * THE POKE STARTS ON PRESS. The squash is only a picture, so it plays the
 * moment the finger lands (pointer down), the way a real thing squashes when
 * you touch it. Anything the tap commits (a line, a counter) stays on the
 * click, which comes on release. A click with no press before it (Enter or
 * Space on the keyboard) pokes then, so the keyboard still gets the squash.
 * Call `play(name)` for anything else. With `greet` on, the berry pops in when
 * the screen mounts and, the first time each day, waves once after it lands.
 *
 * The rules (three quick taps is dizzy, what counts as today) are pure
 * functions in bloomVivid.ts; this file is only the clock and the storage.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GREETED_STORAGE_KEY,
  POKE_START,
  VIVID,
  dayKey,
  isFirstOpenToday,
  pokeStep,
  vividForEvent,
  type PokeState,
  type VividReaction,
} from "./bloomVivid";

export interface BloomVivid {
  /** Spread into <Berry>. */
  readonly berry: { readonly vivid: VividReaction | undefined; readonly vividKey: number };
  /** Play a reaction now, even the one already showing. Pass undefined to clear a held one. */
  readonly play: (name: VividReaction | undefined) => void;
  /** One tap on the berry. Returns what it played, or null while Bloom is still dizzy. */
  readonly poke: () => VividReaction | null;
  /**
   * Spread onto the button around the berry. Pointer down plays the poke at
   * once; the click that follows does not play it a second time. A click
   * with no press before it (the keyboard) pokes.
   */
  readonly pokeHandlers: { readonly onPointerDown: () => void; readonly onClickCapture: () => void };
}

/** A click this soon after a press belongs to that press, so it does not poke again. Longer than any honest tap. */
const PRESS_CLAIMS_CLICK_MS = 1500;

/** Read the day Bloom last waved. Storage can be blocked (private windows), and then every day is a first day. */
function readGreetedDay(): string | null {
  try {
    return window.localStorage.getItem(GREETED_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeGreetedDay(day: string): void {
  try {
    window.localStorage.setItem(GREETED_STORAGE_KEY, day);
  } catch {
    // Nothing to do: the wave simply plays again next time.
  }
}

export function useBloomVivid(options: { readonly greet?: boolean } = {}): BloomVivid {
  const greet = options.greet === true;
  // On a greeting screen the very first render already asks for the pop in, so there is no frame of a berry just sitting there.
  const [state, setState] = useState<{ readonly vivid: VividReaction | undefined; readonly vividKey: number }>(() => ({
    vivid: greet ? vividForEvent("arrive") : undefined,
    vividKey: greet ? 1 : 0,
  }));
  const pokesRef = useRef<PokeState>(POKE_START);

  const play = useCallback((name: VividReaction | undefined) => {
    setState((s) => ({ vivid: name, vividKey: s.vividKey + 1 }));
  }, []);

  // The wave, once a day, a beat after the pop in has landed.
  useEffect(() => {
    if (!greet) return undefined;
    const now = Date.now();
    if (!isFirstOpenToday(readGreetedDay(), now)) return undefined;
    const id = window.setTimeout(() => {
      writeGreetedDay(dayKey(now));
      // A tap that landed during the pop in wins: do not wave over a poke.
      setState((s) => (s.vivid === "arrive" ? { vivid: vividForEvent("firstOpenToday"), vividKey: s.vividKey + 1 } : s));
    }, VIVID.arrive.durationMs + 80);
    return () => window.clearTimeout(id);
  }, [greet]);

  const poke = useCallback(() => {
    const step = pokeStep(pokesRef.current, performance.now());
    pokesRef.current = step.state;
    if (step.reaction !== null) play(step.reaction);
    return step.reaction;
  }, [play]);

  // When the last press poked, so the click that follows it can leave it be.
  const pressedAtRef = useRef(-Infinity);
  const pokeHandlers = useMemo(
    () => ({
      onPointerDown: () => {
        pressedAtRef.current = performance.now();
        poke();
      },
      onClickCapture: () => {
        const claimed = performance.now() - pressedAtRef.current < PRESS_CLAIMS_CLICK_MS;
        pressedAtRef.current = -Infinity;
        if (!claimed) poke();
      },
    }),
    [poke],
  );

  return { berry: state, play, poke, pokeHandlers };
}
