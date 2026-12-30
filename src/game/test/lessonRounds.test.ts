// @vitest-environment jsdom
/** A lesson's reaction, drawn twice (design: reaction-rounds-and-daily.md, section 2), and the words on the reaction page. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrainerScreenProps } from "../tabs/trainer/engine/TrainerScreen";

const seen: TrainerScreenProps[] = [];
vi.mock("../tabs/trainer/engine/TrainerScreen", () => ({
  TrainerScreen: (props: TrainerScreenProps) => {
    seen.push(props);
    return createElement("p", null, props.assist ?? "plain");
  },
}));

import { TrainerBeat } from "../beats/BeatRunner";
import { cleanAlone, drawnAlone, drawnWithoutHelp, LESSON_ROUNDS_KEY, markDrawnAlone } from "../beats/lessonRounds";
import { GOLD_AFTER_MS } from "../sandbox/mechanismProgress";
import { drawLabel, roundLine, roundResult, shortDate } from "../sandbox/roundCopy";
import { Suspense } from "react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const calls = { result: vi.fn(), next: vi.fn(), exit: vi.fn() };
beforeEach(() => {
  localStorage.clear();
  seen.length = 0;
  for (const f of Object.values(calls)) f.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function open(rounds = true, graded = false) {
  const beat = { kind: "mechanism", play: { kind: "reaction", id: "sn2" } } as const;
  await act(async () => {
    root.render(
      createElement(
        Suspense,
        { fallback: null },
        createElement(TrainerBeat, { beat, node: "u0-sn2", level: 1, rounds, graded, reducedMotion: true, onResult: calls.result, onContinue: calls.next, onExit: calls.exit }),
      ),
    );
  });
}
/** Continue on the last win: the trainer calls both, in this order. */
const finish = () =>
  act(() => {
    const now = seen[seen.length - 1]!;
    now.onSolved?.();
    now.onExit();
  });
const start = () => act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Draw it on my own")!.click());

describe("a lesson's reaction", () => {
  it("plays with help, then without, and tells the lesson once", async () => {
    await open();
    expect(host.textContent).toBe("ring");
    finish();
    expect(calls.result).not.toHaveBeenCalled();
    expect(calls.exit).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Now without help.You pick the bond and the direction.");
    start();
    expect(host.textContent).toBe("none");
    act(() => seen[seen.length - 1]!.onStepTally?.(0, { misses: 3, helped: true }));
    finish();
    expect(calls.result).toHaveBeenCalledTimes(1);
    expect(calls.result.mock.calls[0]![0]).toMatchObject({ kind: "correct", beatId: "sn2" });
    expect(calls.next).toHaveBeenCalledTimes(1);
    expect(drawnAlone("sn2")).toBe(false);
  });

  it("after a clean second drawing, only that one plays next time", async () => {
    await open();
    finish();
    start();
    act(() => seen[seen.length - 1]!.onStepTally?.(0, { misses: 0, helped: false }));
    finish();
    expect(drawnAlone("sn2")).toBe(true);
    act(() => root.unmount());
    root = createRoot(host);
    await open();
    expect(host.textContent).toBe("none");
  });

  it("keeps a second drawing with a wrong arrow for the badge, and still plays both next time", async () => {
    await open();
    finish();
    start();
    act(() => seen[seen.length - 1]!.onStepTally?.(0, { misses: 2, helped: false }));
    finish();
    expect(drawnWithoutHelp()).toEqual(["sn2"]);
    expect(drawnAlone("sn2")).toBe(false);
  });

  it("in a review, a wrong arrow means the drawing was not right the first time", async () => {
    for (const [misses, kind] of [[2, "invalid"], [0, "correct"]] as const) {
      calls.result.mockClear();
      await open(true, true);
      finish();
      start();
      act(() => seen[seen.length - 1]!.onStepTally?.(0, { misses, helped: false }));
      finish();
      expect(calls.result.mock.calls[0]![0]).toMatchObject({ kind });
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("the X leaves from either drawing, and a Challenge is one plain drawing", async () => {
    await open();
    act(() => seen[seen.length - 1]!.onExit());
    expect(calls.exit).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
    root = createRoot(host);
    await open(false);
    expect(host.textContent).toBe("plain");
  });
});

describe("the lesson record", () => {
  it("needs every step clean, keeps the first date, and reads rubbish as empty", () => {
    expect(cleanAlone([])).toBe(false);
    expect(cleanAlone([{ misses: 0, helped: false }, { misses: 0, helped: true }])).toBe(false);
    markDrawnAlone("a", localStorage, 5);
    markDrawnAlone("a", localStorage, 9);
    expect(JSON.parse(localStorage.getItem(LESSON_ROUNDS_KEY)!)).toEqual({ v: 1, byId: { a: 5 } });
    localStorage.setItem(LESSON_ROUNDS_KEY, "{");
    expect(drawnAlone("a")).toBe(false);
  });
});

describe("the reaction page's words", () => {
  const T = new Date(2026, 11, 28, 12).getTime();
  const solo = { status: "done", at: T, helpedAt: T, soloAt: T } as const;
  const clean = { helped: false, misses: 0 };

  it("names the round and the date gold opens", () => {
    expect((["help", "solo", "keep", "kept"] as const).map(drawLabel)).toEqual(["Draw it with help", "Draw it on your own", "Draw it again", "Draw it again"]);
    expect(shortDate(T + GOLD_AFTER_MS)).toBe("4 Jan");
    expect(roundLine(undefined, T)).toContain("Round 1 of 3");
    expect(roundLine(solo, T)).toContain("from 4 Jan");
    expect(roundLine(solo, T + GOLD_AFTER_MS)).toContain("Round 3 of 3");
  });

  it("offers the next drawing after help or a miss, and the collection after a clean one", () => {
    const helped = { status: "done", at: T, helpedAt: T } as const;
    expect(roundResult(undefined, helped, { helped: true, misses: 0 }, true).again).toBe("Draw it on your own");
    expect(roundResult(helped, helped, { helped: false, misses: 1 }, false)).toMatchObject({ again: "Try it again", collected: false });
    expect(roundResult(helped, solo, clean, false)).toMatchObject({ again: null, collected: true });
    expect(roundResult(solo, { ...solo, goldAt: T + GOLD_AFTER_MS }, clean, false).line).toBe("Its card is gold now.");
  });
});
