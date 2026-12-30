// @vitest-environment jsdom

/** The one check mark (owner, 29 Dec 2026): a right answer plays it, a wrong one never does, and it takes nothing from the student. */
import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AnswerCheck } from "@/components/ui/answer-check";
import { AnswerTray } from "../beats/AnswerTray";
import { MatchBoard } from "../beats/match/MatchBoard";
import { PKA_LADDER_BOARD } from "../beats/match/boards";
import { stillWhenRight } from "../beats/stillWhenRight";
import type { Card } from "../cards/types";
import { DeckMatch } from "@/components/review/StudyModes";
import type { Question } from "@/data/types";
import { MatchMode } from "../tabs/cards/MatchMode";
import { WriteMode } from "../tabs/cards/WriteMode";
import type { BerryReactionProps } from "../mascot/useBerryReactions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
});
function mount(element: ReturnType<typeof createElement>): HTMLElement {
  const box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  act(() => root!.render(element));
  return box;
}
const checks = (box: HTMLElement) => box.querySelectorAll("[data-answer-check]");
const tray = (tone: "right" | "wrong") => createElement(AnswerTray, { tone, title: "Nice", combo: 3, actionLabel: "Continue" });

describe("the check mark", () => {
  it("plays once with a right tray, hidden from screen readers, and leaves focus on Continue", () => {
    const box = mount(tray("right"));
    expect(checks(box)).toHaveLength(1);
    expect(checks(box)[0]!.getAttribute("aria-hidden")).toBe("true");
    expect(document.activeElement?.textContent).toBe("Continue");
  });

  it("never plays on a wrong tray", () => {
    expect(checks(mount(tray("wrong")))).toHaveLength(0);
  });

  it("goes away when its own animation ends, not when the tick inside it does", () => {
    const box = mount(createElement(AnswerCheck));
    const end = (selector: string) => act(() => void box.querySelector(selector)!.dispatchEvent(new Event("animationend", { bubbles: true })));
    end(".answer-check__window");
    expect(checks(box)).toHaveLength(1);
    end(".answer-check__disc");
    expect(checks(box)).toHaveLength(0);
  });
});

describe("typing an answer in Write mode", () => {
  const card = { id: "c1", front: "Drawn alcohol", back: "benzyl alcohol", why: "", tags: [], source: { kind: "own" } } as unknown as Card;
  const answer = (text: string) => {
    const box = mount(createElement(WriteMode, { cards: [card], reducedMotion: false }));
    const input = box.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void box.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    return checks(box).length;
  };
  it("plays the check when right and not when wrong", () => {
    expect(answer("benzyl alcohol")).toBe(1);
    act(() => root?.unmount());
    expect(answer("benzoic acid")).toBe(0);
  });
});

describe("a matching board", () => {
  it("holds every place while pairs leave, and answers the last press at once", () => {
    vi.useFakeTimers();
    try {
      let left = 0;
      const box = mount(createElement(MatchBoard, { beat: PKA_LADDER_BOARD, level: 1, onContinue: () => void (left += 1) }));
      const press = (text: string) => act(() => [...box.querySelectorAll<HTMLButtonElement>("ul button")].find((b) => b.textContent === text)!.click());
      const pairs = PKA_LADDER_BOARD.pairs;
      const places = box.querySelectorAll("ul > li").length;
      for (const [k, pair] of pairs.entries()) {
        press(pair.left);
        press(pair.right);
        if (k === pairs.length - 1) break;
        act(() => void vi.advanceTimersByTime(400));
        expect(checks(box)).toHaveLength(0);
        expect(box.querySelectorAll("ul > li")).toHaveLength(places);
        expect(box.querySelectorAll("ul button")).toHaveLength(places - 2 * (k + 1));
      }
      // No timer has run since the last press: the check and the result are already there.
      expect(checks(box)).toHaveLength(1);
      const goOn = [...box.querySelectorAll("button")].find((b) => b.textContent === "Continue")!;
      const tap = () => act(() => void goOn.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
      tap(); // the second half of a double tap
      expect(left).toBe(0);
      act(() => void vi.advanceTimersByTime(400));
      tap();
      expect(left).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the timed matching games", () => {
  /** Tries tiles two at a time, as a student would, and says how many checks showed before the last pair. */
  const clear = (box: HTMLElement, selector: string): number => {
    const tiles = () => [...box.querySelectorAll<HTMLButtonElement>(selector)];
    const count = tiles().length;
    expect(count).toBeGreaterThan(2);
    let early = 0;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const now = tiles();
        if (now.length === 0) return early;
        if (now[i]!.disabled || now[j]!.disabled) continue;
        early += checks(box).length;
        act(() => now[i]!.click());
        act(() => tiles()[j]!.click());
      }
    }
    expect(tiles()).toHaveLength(0);
    return early;
  };

  it("plays the check once, on the last pair, in the Cards tab", () => {
    const cards = ["one", "two", "three"].map((n) => ({ id: n, front: `Question ${n}`, back: `Answer ${n}`, why: "", tags: [], source: { kind: "own" } })) as unknown as Card[];
    const box = mount(createElement(MatchMode, { deckId: "check-test", cards }));
    expect(clear(box, ".ct-tile")).toBe(0);
    expect(checks(box)).toHaveLength(1);
  });

  it("plays the check once, on the last pair, on a review deck", () => {
    const questions: Question[] = ["one", "two", "three"].map((n) => ({ q: `Question ${n}`, a: `Answer ${n}` }));
    const box = mount(createElement(DeckMatch, { deckId: "check-test", questions }));
    expect(clear(box, ".rv-match")).toBe(0);
    expect(checks(box)).toHaveLength(1);
  });
});

describe("every screen that grades", () => {
  // Screens that mark an answer without the shared tray or trainer sheet. A new one belongs here.
  const OWN_VERDICT = [
    "game/beats/match/MatchBoard.tsx", "game/beats/synthesis/SynthesisGapBeat.tsx", "game/beats/trace/TraceBeatView.tsx",
    "game/cards/drill/DrillScreen.tsx", "game/cards/ui/Run.tsx", "game/energy/EnergyLab.tsx", "game/energy/KeqTypedQuestion.tsx",
    "game/lesson/ReactionStrip.tsx", "game/mistakes/MistakesPage.tsx", "game/reactionLessons/ReactionLessonView.tsx",
    "game/reactionLessons/StereoFigures.tsx", "game/sandbox/ReactionMode.tsx", "game/sandbox/SandboxPage.tsx",
    "game/sandbox/meet/MeetMolecules.tsx", "game/tabs/cards/LearnMode.tsx", "game/tabs/cards/MatchMode.tsx", "game/tabs/cards/TestMode.tsx",
    "game/tabs/cards/WriteMode.tsx", "components/StartPage.tsx", "components/review/StudyModes.tsx",
  ];
  it.each(OWN_VERDICT)("%s draws the check", (file) => {
    expect(readFileSync(`src/${file}`, "utf8")).toContain("<AnswerCheck");
  });
});

describe("drawing the product from a reaction sheet", () => {
  it("answers in the shared tray, so a right drawing plays the check and a wrong one glows", () => {
    const source = readFileSync("src/components/ReactionDrawPage.tsx", "utf8").replace(/\r\n/g, "\n");
    expect(source).toContain('<AnswerTray\n                tone="right"');
    expect(source).toContain('<AnswerTray\n                tone="wrong"');
  });
});

describe("Bloom beside it", () => {
  const berry: BerryReactionProps = { behaviour: "squash", behaviourKey: 4, chain: ["bounce"], sparkleKey: 2, flashKey: 1, state: "neutral", vivid: "hop", vividKey: 3 };

  it("keeps his smile and drops every motion on a right answer", () => {
    const still = stillWhenRight({ ...berry, mood: "happy" }, false);
    expect(still).toMatchObject({ mood: "happy", behaviour: "idle", chain: [], sparkleKey: 0, flashKey: 0, reducedMotion: true });
    expect(still.vivid).toBeUndefined();
  });

  it("leaves a miss alone, so he still shakes", () => {
    expect(stillWhenRight({ ...berry, mood: "sad", vivid: "flinch" }, false)).toMatchObject({ vivid: "flinch", behaviour: "squash", reducedMotion: false });
  });
});
