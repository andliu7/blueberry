// @vitest-environment jsdom
/**
 * A lesson with parts, mounted for real over a jsdom localStorage
 * (beats/parts/PartsLesson.tsx, design: documentation/designs/lesson-parts.md).
 *
 *   1. The lesson opens on its first part with the four part names, and none
 *      of the old wrapper screens (free guess, tier header, Stop here). Every
 *      Learn card can be skipped, and the skip pays and marks nothing.
 *   2. The Starter counts: a wrong pick shows a hint and never the answer, and
 *      it and a pressed hint both lose the flawless bonus, in the bookmark.
 *   3. A bookmark is a claim. One that says Wrap, or holds a malformed part,
 *      opens at Practice or the Starter and banks nothing.
 *   4. Practice ends when cleared: 2 right in a simple lesson reaches Wrap and
 *      writes ONE node_cleared with the fixed step count.
 *   5. A try that reaches the cap ends on "Not cleared yet" and banks nothing.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { progress } from "../app/progress";
import PartsLesson, { type PartsLessonProps } from "../beats/parts/PartsLesson";
import { BeatRunner } from "../beats/BeatRunner";
import { DailyGoalNote } from "../beats/parts/WrapScreen";
import { asksForCarbons, carbonPick } from "../beats/mcq/carbonPick";
import { mcqVisualFor } from "../beats/mcq/mcqFigures";
import { fixedSteps, partsFor } from "../beats/parts/plan";
import { partsPool } from "../beats/parts/pool";
import { swipeOf } from "../beats/parts/useCardSwipe";
import { introFor, markPrimed } from "../beats/priming";
import { dailyGoalLine } from "../mascot/transitions/lessonBeats";
import { saveKey } from "../resume/lessonSave";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Every case mounts the whole lesson runner. In the full suite the first mount can pass 5s, so the file gets room.
vi.setConfig({ testTimeout: 30000 });

// The drawing board needs a real canvas. One key that answers right stands in for it.
vi.mock("../beats/draw/DrawBeatView", () => ({
  DrawBeatView: ({ beat, onResult, onContinue }: { beat: { id: string }; onResult: (r: unknown) => void; onContinue: () => void }) =>
    createElement("button", { onClick: () => { onResult({ kind: "correct", beatId: beat.id, level: 1, cause: "matches_requested_route", elapsedMs: 1, at: "" }); onContinue(); } }, "Drawn right"),
}));

const NODE = "u1-allylic";
const PARTS = partsFor(NODE)!;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  if (window.matchMedia === undefined) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
  Element.prototype.scrollTo = function scrollTo() {};
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
  };
  window.localStorage.clear();
  // The intro screen (4 Dec 2026) shows once per session; these tests start past it.
  // "opens on the intro first" below clears this to see it.
  window.sessionStorage.clear();
  markPrimed(NODE);
  clearsBefore = allClears().length;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function settle(until: () => boolean, tries = 80): Promise<void> {
  for (let i = 0; i < tries && !until(); i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
  }
}

const text = () => host.textContent ?? "";
const said = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const buttons = () => [...host.querySelectorAll("button")].filter((b) => !b.disabled && b.getAttribute("aria-disabled") !== "true");
const button = (label: string) => buttons().find((b) => said(b) === label || b.getAttribute("aria-label") === label);
const options = () => buttons().filter((b) => b.hasAttribute("aria-pressed") && !b.className.includes("lesson-report"));
const currentPart = () => said(host.querySelector('.parts-bar__names [aria-current="step"]') ?? host);

async function press(label: string): Promise<boolean> {
  await settle(() => button(label) !== undefined, 40);
  const el = button(label);
  if (el === undefined) return false;
  act(() => el.click());
  await settle(() => false, 2);
  return true;
}

function open(): void {
  act(() => root.render(createElement(BeatRunner, { node: NODE, onExit: () => {}, reducedMotion: true })));
}

/** The lesson with its Starter in, in the lesson's own order: what a student who switched the Starter on plays. */
function mount(props: Partial<PartsLessonProps> = {}): void {
  act(() => root.render(createElement(PartsLesson, { node: NODE, parts: PARTS, pace: 0, reducedMotion: true, onExit: () => {}, ...props })));
}

function bookmark(fields: Record<string, unknown>): void {
  window.localStorage.setItem(saveKey(NODE), JSON.stringify({ v: 1, kind: "parts", node: NODE, savedAt: new Date().toISOString(), ...fields }));
}

const saved = () => JSON.parse(window.localStorage.getItem(saveKey(NODE)) ?? "null") as Record<string, unknown> | null;
// The progress store is one object for the whole file, so each test counts the clears written since it began.
let clearsBefore = 0;
const allClears = () => progress.storedJournal().filter((event) => event.kind === "node_cleared" && event.nodeId === NODE);
const clears = () => allClears().slice(clearsBefore);

/** The question on screen, when it is one of the lesson's own multiple-choice questions. */
function onScreen() {
  for (const entry of partsPool(NODE)) {
    if (entry.item.kind !== "mcq") continue;
    const beat = entry.item.beat;
    const shown = options().filter((b) => beat.options.some((o) => said(b).includes(o.text) || b.getAttribute("aria-label") === o.text));
    if (text().includes(beat.prompt.replace(/\s+/g, " ")) && shown.length === beat.options.length) return beat;
  }
  return null;
}

/** Answer the question on screen right or wrong, then pass its feedback. False when no question is up. */
async function answer(right: boolean): Promise<boolean> {
  await settle(() => options().length > 1 && host.querySelector("button") !== null, 40);
  const beat = onScreen();
  const all = options();
  if (all.length === 0) return false;
  let target = all[0]!;
  // A "pick the carbons" question is answered on the drawing (mcq/carbonPick.ts): tap all but the last carbon of the
  // answer, and the last one below. A wrong answer is one carbon that does not belong.
  const markers = all.filter((b) => b.classList.contains("atom-marker"));
  const asked = markers.length === 0 ? undefined : partsPool(NODE).map((entry) => (entry.item.kind === "mcq" ? entry.item.beat : null)).find((b) => b !== null && asksForCarbons(b) && text().includes(b.prompt));
  const pick = asked == null ? null : carbonPick(asked, mcqVisualFor(asked.id));
  if (pick !== null) {
    const marker = (n: number) => markers.find((b) => b.getAttribute("aria-label") === `Carbon ${n}`)!;
    if (right) for (const n of pick.answer.slice(0, -1)) act(() => marker(n).click());
    target = marker(right ? pick.answer[pick.answer.length - 1]! : pick.spots.find((spot) => !pick.answer.includes(spot.carbon))!.carbon);
  } else if (beat !== null) {
    const correct = beat.options.find((o) => o.id === beat.correctOptionId)!.text;
    const isRight = (b: Element) => said(b).includes(correct) || b.getAttribute("aria-label") === correct;
    target = (right ? all.find(isRight) : all.find((b) => !isRight(b))) ?? target;
  }
  act(() => target.click());
  await press("Check");
  await settle(() => host.querySelector("[data-answer-tray]") !== null, 20);
  for (const label of ["Continue", "Try again", "Got it", "Next"]) {
    if (button(label) !== undefined) {
      await press(label);
      break;
    }
  }
  return true;
}

describe("a lesson with parts opens on the intro first (owner, 4 Dec 2026)", () => {
  it("shows today's list with no guess and no map, then CONTINUE goes to Learn with no Starter (owner, 28 Dec 2026)", async () => {
    window.sessionStorage.clear();
    open();
    expect(host.querySelector(`[data-preview="${NODE}"]`)).not.toBeNull();
    expect(text()).toContain("Today you'll learn");
    for (const item of introFor(NODE)!.learn) expect(text()).toContain(item);
    for (const gone of ["Guess first", "Still agree", "The map of this lesson"]) expect(text(), gone).not.toContain(gone);
    await press("Continue");
    await settle(() => text().includes("The takeaway"));
    expect(host.querySelector("[data-preview]")).toBeNull();
    // A part nobody is playing is not listed, and the visit pays for the steps it plays.
    expect([...host.querySelectorAll(".parts-bar__names li")].map(said)).toEqual(["Learn", "Practice", "Wrap"]);
    expect(saved()?.starterSkipped).toBe(true);
  });

  it("goes back to where it stopped, with no first page, when there is a bookmark", async () => {
    bookmark({ part: "learn", starterDone: true, flawlessLost: false, hintsUsed: 0 });
    open();
    expect(host.querySelector("[data-preview]")).toBeNull();
    await settle(() => text().includes("Learn, card 1 of"));
    expect(currentPart()).toBe("Learn");
  });
});

describe("the warm-up is a warm-up (critic, 28 Dec 2026)", () => {
  it("comes before Learn even where the lesson teaches first, counts for nothing, and leads to Learn", async () => {
    // CHANGED 29 Dec 2026: this lesson's Concept page answers both its warm-up steps, so its key is not offered there.
    // The rule under test is the same for any lesson, so the warm-up is started directly.
    mount({ warm: true, skips: { learn: false, starter: true } });
    await settle(() => text().includes("Warm-up, step 1"));
    expect(PARTS.order).toBe("learn-first");
    expect(text()).toContain(`Warm-up, step 1 of ${PARTS.starter.steps.length}`);
    expect(text()).not.toContain(PARTS.takeaway.text);
    // A wrong pick and a hint cost nothing: the visit is not paid for the warm-up, so it is not marked down either.
    await answer(false);
    await press("Hint");
    expect(saved()).toMatchObject({ part: "starter", warm: true, starterSkipped: true, flawlessLost: false, hintsUsed: 0 });
    // Left half way, it comes back to the warm-up, and Learn is still to come.
    act(() => root.unmount());
    root = createRoot(host);
    open();
    await settle(() => text().includes("Warm-up, step 1"));
    for (let i = 0; i < 12 && currentPart() === "Warm-up"; i += 1) if (!(await press("Continue"))) await answer(true);
    expect(currentPart()).toBe("Learn");
  });
});

describe("a review that can turn the lesson gold", () => {
  it("asks for every question it has, not only the number that clears it", async () => {
    mount({ review: true, skips: { learn: true, starter: true } });
    await settle(() => currentPart() === "Practice", 600);
    for (let i = 0; i < 2; i += 1) await answer(true);
    expect(clears()).toEqual([]);
    for (let i = 0; i < 12 && clears().length === 0; i += 1) if (button("Drawn right") === undefined) await answer(true); else await press("Drawn right");
    expect(clears()).toMatchObject([{ kind: "node_cleared", flawless: true }]);
  });
});

describe("a lesson with parts opens on its named parts", () => {
  it("shows Learn first for the unit's first lesson, with the takeaway and no old wrapper", async () => {
    mount();
    await settle(() => text().includes("The takeaway"));
    expect(PARTS.order).toBe("learn-first");
    expect([...host.querySelectorAll(".parts-bar__names li")].map(said)).toEqual(["Learn", "Warm-up", "Practice", "Wrap"]);
    expect(currentPart()).toBe("Learn");
    expect(text()).toContain(PARTS.takeaway.text);
    for (const gone of ["Guess first", "Stop here", "Still agree", "The map of this lesson", "for Pro", "for Master", "for Prodigy"]) {
      expect(text(), gone).not.toContain(gone);
    }
    expect(host.querySelector("[data-preview]")).toBeNull();
    expect(clears()).toEqual([]);
  });

  it("walks Learn one card per tap and hands on to the Starter by name", async () => {
    mount();
    await settle(() => text().includes("Learn, card 1 of"));
    const total = Number(/card 1 of (\d+)/.exec(text())![1]);
    expect(total).toBeLessThanOrEqual(6);
    for (let card = 1; card < total; card += 1) expect(await press("Next")).toBe(true);
    expect(text()).toContain(`card ${total} of ${total}`);
    expect(await press("Warm-up")).toBe(true);
    await settle(() => currentPart() === "Warm-up");
    expect(text()).toContain(`Warm-up, step 1 of ${PARTS.starter.steps.length}`);
    expect(saved()?.part).toBe("starter");
  });
});

describe("Learn's cards can be skipped by anyone, the first time included (owner, 28 Dec 2026)", () => {
  it("carries the skip on every card, and Back goes one card back", async () => {
    mount();
    await settle(() => text().includes("Learn, card 1 of"));
    const total = Number(/card 1 of (\d+)/.exec(text())![1]);
    expect(button("Back")).toBeUndefined();
    for (let card = 1; card <= total; card += 1) {
      expect(button("Skip to the questions"), `card ${card}`).toBeDefined();
      if (card < total) await press("Next");
    }
    await press("Back");
    expect(text()).toContain(`card ${total - 1} of ${total}`);
  });

  it("goes to the questions with the bookmark moved on, nothing cleared and no mark lost", async () => {
    const events = progress.storedJournal().length;
    mount();
    await settle(() => text().includes("Learn, card 1 of"));
    await press("Skip to the questions");
    await settle(() => currentPart() === "Warm-up");
    expect(text()).toContain("Warm-up, step 1");
    expect(saved()).toMatchObject({ part: "starter", starterDone: false, flawlessLost: false, hintsUsed: 0 });
    expect(saved()?.starterSkipped).not.toBe(true);
    expect(progress.storedJournal().length).toBe(events);
  });

  it("leads to Practice once the Starter is done, and never calls the Starter skipped", async () => {
    bookmark({ part: "learn", starterDone: true, flawlessLost: false, hintsUsed: 0 });
    mount();
    await settle(() => text().includes("Learn, card 1 of"));
    await press("Skip to the questions");
    await settle(() => currentPart() === "Practice", 600);
    // The clear pays for the Starter and Practice (plan.ts stepsPlayed), the same with Learn read or skipped.
    expect(saved()).toMatchObject({ part: "practice", starterDone: true });
    expect(saved()?.starterSkipped).not.toBe(true);
  });

  it("holds an idea back until a tap, and Next works without one", async () => {
    mount();
    await settle(() => text().includes("Learn, card 1 of"));
    await press("Next");
    const reveal = () => host.querySelector<HTMLButtonElement>(".parts-reveal");
    expect(reveal()).not.toBeNull();
    act(() => reveal()!.click());
    expect(reveal()).toBeNull();
    expect(host.querySelector(".parts-card__in")).not.toBeNull();
    // Opened stays opened on the way back.
    await press("Next");
    await press("Back");
    expect(reveal()).toBeNull();
  });
});

describe("a swipe turns a card, a scroll does not", () => {
  it("reads left as next, right as back, and anything short or steep as neither", () => {
    expect(swipeOf(-80, 10)).toBe("next");
    expect(swipeOf(80, -10)).toBe("back");
    expect(swipeOf(-30, 0)).toBeNull();
    expect(swipeOf(-80, 70)).toBeNull();
  });
});

describe("the Starter counts", () => {
  const first = partsPool(NODE).find((entry) => entry.id === PARTS.starter.steps[0]!.source)!;
  const beat = first.item.kind === "mcq" ? first.item.beat : null;

  it("a wrong pick shows where to look, not the answer, and loses the flawless bonus", async () => {
    bookmark({ part: "starter", starterDone: false, flawlessLost: false, hintsUsed: 0 });
    mount();
    await settle(() => text().includes("Warm-up, step 1"));
    expect(button("Skip")).toBeUndefined();
    const right = beat!.options.find((o) => o.id === beat!.correctOptionId)!;
    const wrong = options().find((b) => !said(b).includes(right.text) && b.getAttribute("aria-label") !== right.text)!;
    act(() => wrong.click());
    // Picking grades nothing: Check does.
    expect(host.querySelector("[data-answer-tray]")).toBeNull();
    await press("Check");
    await settle(() => host.querySelector('[data-answer-tray="wrong"]') !== null);
    const tray = said(host.querySelector('[data-answer-tray="wrong"]')!);
    expect(tray).toContain("Not yet");
    expect(tray).toContain(PARTS.starter.steps[0]!.hints[0]);
    if (right.why !== undefined && right.why.length > 0) expect(tray).not.toContain(right.why);
    expect(host.querySelector('[data-state="correct"]')).toBeNull();
    expect(saved()?.flawlessLost).toBe(true);
    expect(saved()?.starterDone).toBe(false);
    // Try again: the same question, still unanswered.
    await press("Try again");
    expect(text()).toContain("Warm-up, step 1");
    expect(clears()).toEqual([]);
  });

  it("a pressed hint is kept in the bookmark, and survives leaving and coming back", async () => {
    bookmark({ part: "starter", starterDone: false, flawlessLost: false, hintsUsed: 0 });
    mount();
    await settle(() => text().includes("Warm-up, step 1"));
    await press("Hint. Using one loses the flawless bonus");
    await settle(() => saved()?.hintsUsed === 1);
    expect(text()).toContain(PARTS.starter.steps[0]!.hints[0]);
    expect(saved()).toMatchObject({ hintsUsed: 1, flawlessLost: true });
    // Leave and resume: the marks are read back, not reset.
    act(() => root.unmount());
    root = createRoot(host);
    mount();
    await settle(() => text().includes("Warm-up, step 1"));
    await press("Hint. Using one loses the flawless bonus");
    await settle(() => saved()?.hintsUsed === 2);
    expect(saved()).toMatchObject({ hintsUsed: 2, flawlessLost: true });
  });
});

describe("a bookmark is a claim and never banks", () => {
  const cases: readonly [string, Record<string, unknown>, string][] = [
    ["says Wrap with the Starter done", { part: "wrap", starterDone: true, flawlessLost: false, hintsUsed: 0 }, "Practice"],
    ["says Wrap with the Starter not done", { part: "wrap", starterDone: false }, "Warm-up"],
    ["holds an unknown part", { part: "cleared", starterDone: true }, "Practice"],
    ["holds a malformed part", { part: { name: "wrap" }, starterDone: "yes" }, "Warm-up"],
    ["holds no part at all", { starterDone: true }, "Practice"],
  ];
  for (const [name, fields, opens] of cases) {
    it(`a bookmark that ${name} opens at ${opens}`, async () => {
      bookmark(fields);
      mount();
      // Practice loads its runner lazily, and a cold load can take seconds: wait for the part's own bar.
      await settle(() => host.querySelector('.parts-bar__names [aria-current="step"]') !== null, 600);
      await settle(() => false, 6);
      expect(currentPart()).toBe(opens);
      expect(text()).not.toContain("Lesson cleared");
      expect(clears()).toEqual([]);
    });
  }
});

describe("the end screen's streak line (owner, 16 Dec 2026)", () => {
  it("renders the line with the live numbers on a day short of the goal", () => {
    act(() => root.render(createElement(DailyGoalNote, { xpToday: 19, goalXp: 20 })));
    expect(said(host.querySelector("[data-daily-goal]")!)).toBe("19 of 20 XP today. One more lesson counts today for your streak.");
    act(() => root.render(createElement(DailyGoalNote, { xpToday: 7, goalXp: 30 })));
    expect(said(host.querySelector("[data-daily-goal]")!)).toBe("7 of 30 XP today. One more lesson counts today for your streak.");
  });

  it("renders nothing once the goal is met", () => {
    act(() => root.render(createElement(DailyGoalNote, { xpToday: 20, goalXp: 20 })));
    expect(host.querySelector("[data-daily-goal]")).toBeNull();
    expect(text()).toBe("");
  });
});

describe("Practice ends when it is cleared", () => {
  it("2 right in a simple lesson reaches Wrap and writes one clear with the fixed step count", async () => {
    bookmark({ part: "practice", starterDone: true, flawlessLost: false, hintsUsed: 0 });
    mount();
    await settle(() => currentPart() === "Practice" && options().length > 1);
    expect(text()).not.toContain("Stop here");
    let asked = 0;
    for (; asked < 8 && !text().includes("Lesson cleared"); asked += 1) {
      await answer(true);
      await settle(() => text().includes("Lesson cleared") || options().length > 1, 40);
    }
    await settle(() => text().includes("Lesson cleared"));
    expect(text()).toContain("Lesson cleared");
    // A simple lesson: 2 counted answers, and a two-option question may add its say-why step.
    expect(asked).toBeLessThanOrEqual(4);
    expect(currentPart()).toBe("Wrap");
    expect(text()).toContain(PARTS.takeaway.text);
    for (const label of ["Next lesson", "Back to path", "Practice more"]) expect(button(label), label).toBeDefined();
    // Coins are always paid. The bookmark this test starts from counted no Starter, so the time stands in for the score.
    const tiles = () => [...host.querySelectorAll(".stat-tile")].map((tile) => tile.getAttribute("data-tone"));
    expect(tiles()).toEqual(["xp", "coins", "time"]);
    expect(host.querySelector('[data-tone="coins"] .stat-tile__value')?.textContent).toMatch(/^\+[1-9]/);
    expect(text()).toContain("Perfect score");
    // The streak line is on Wrap exactly when today is still short of the goal, in the store's own numbers.
    const day = progress.getSnapshot().economy.xp;
    const goalNote = host.querySelector("[data-daily-goal]");
    expect(goalNote === null ? null : said(goalNote)).toBe(dailyGoalLine({ xpToday: day.today, goalXp: day.goalXp }));
    const banked = clears();
    expect(banked.length).toBe(1);
    expect(banked[0]).toMatchObject({ stepsInOneSitting: fixedSteps(PARTS), flawless: true });
    expect(fixedSteps(PARTS)).toBe(4);
    // The lesson is done: its bookmark is gone.
    expect(saved()).toBeNull();
    // "Practice more" is free practice: it writes no event.
    const events = progress.storedJournal().length;
    await press("Practice more");
    await settle(() => text().includes("Practice more") && options().length > 1);
    await answer(true);
    await settle(() => false, 6);
    expect(progress.storedJournal().length).toBe(events);
    expect(clears().length).toBe(1);
  }, 30000);

  it("a try that reaches the cap ends on Not cleared yet and banks nothing", async () => {
    bookmark({ part: "practice", starterDone: true, flawlessLost: false, hintsUsed: 0 });
    mount();
    await settle(() => currentPart() === "Practice" && options().length > 1);
    for (let i = 0; i < 30 && !text().includes("Not cleared yet"); i += 1) {
      await answer(false);
      await settle(() => text().includes("Not cleared yet") || options().length > 1, 40);
    }
    expect(text()).toContain("Not cleared yet");
    expect(text()).toContain("No XP yet");
    expect(button("Try again")).toBeDefined();
    expect(button("See the idea again")).toBeDefined();
    expect(clears()).toEqual([]);
    // The Starter stays done, the bookmark holds the lesson at Practice, and the lost bonus stays lost.
    expect(saved()).toMatchObject({ part: "practice", starterDone: true, flawlessLost: true });
    await press("Try again");
    await settle(() => currentPart() === "Practice" && options().length > 1);
    expect(currentPart()).toBe("Practice");
    expect(saved()).toMatchObject({ part: "practice", flawlessLost: true });
    expect(clears()).toEqual([]);
  }, 40000);
});
