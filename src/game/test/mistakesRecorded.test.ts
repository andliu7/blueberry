// @vitest-environment jsdom
/**
 * Mistakes are saved when they happen, by every lesson runner (owner, 15 Dec:
 * "I've done a few and made mistakes on purpose ... but nothing was updated").
 *
 * WHAT WAS WRONG, found by playing the dev build in a fresh profile:
 *   1. A practice run and a lesson with parts (every Unit 1 lesson) never
 *      wrote to the mistake bank at all. PracticeRunner had no call to it.
 *   2. The seven-slot lesson wrote its misses only on the reward screen, so
 *      a student who left half way found Mistakes empty.
 *   3. The bank could not replay a practice run's question even when one was
 *      saved: the lookup only searched the seven-slot lesson's own questions.
 *
 * The pure tests pin the helpers; the two mounted tests play the real runner
 * over a real (jsdom) localStorage and read the bank before any ending.
 */
import { asksForCarbons } from "../beats/mcq/carbonPick";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BeatRunner } from "../beats/BeatRunner";
import { poolHomeOf, practicePool } from "../beats/practice/pools";
import { lessonMcqBeats } from "../beats/template";
import type { PoolEntry } from "../content/u1/types";
import { checkpointNodeId, PATHWAY_UNITS } from "../demo/pathwayMap";
import { partsFor } from "../beats/parts/plan";
import { partsPool } from "../beats/parts/pool";
import { createMistakeBank, MISTAKE_KEY, mistakeBank } from "../mistakes/mistakeBank";
import { mistakeTitle, playableFor, practiceQueue } from "../mistakes/practiceModel";
import { markAlreadySaved, missedFromPoolEntry, recordNewMisses } from "../mistakes/saveLessonMistakes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/* ------------------------------------------------------------ the helpers -- */

describe("a practice run's miss can be saved and replayed", () => {
  const node = "u1-rank-cation";

  it("a multiple-choice miss from a practice node is playable on the Mistakes page", () => {
    const entry = practicePool(node).find((one) => one.item.kind === "mcq");
    expect(entry).toBeDefined();
    const bank = createMistakeBank(null);
    bank.record([missedFromPoolEntry(entry!, node)]);
    const queue = practiceQueue(bank.getSnapshot());
    expect(queue).toHaveLength(1);
    expect(queue[0]!.kind).toBe("mcq");
  });

  it("every question in a Unit 1 practice pool, missed, comes back playable", () => {
    const bank = createMistakeBank(null);
    const pool = practicePool(node);
    bank.record(pool.map((entry) => missedFromPoolEntry(entry, node)));
    const rows = bank.getSnapshot().entries;
    expect(rows.every((row) => playableFor(row) !== null)).toBe(true);
    expect(practiceQueue(bank.getSnapshot()).every((play) => mistakeTitle(play).length > 0)).toBe(true);
  });

  it("a miss in the unit exam is saved against the lesson that owns the question", () => {
    const exam = checkpointNodeId("u1");
    const entry: PoolEntry | undefined = practicePool(exam).find((one) => poolHomeOf(one.id) !== null && poolHomeOf(one.id) !== exam);
    expect(entry).toBeDefined();
    const missed = missedFromPoolEntry(entry!, exam);
    expect(missed.node).toBe(poolHomeOf(entry!.id));
    expect(playableFor({ ...missed, key: `${missed.kind}:${missed.id}`, at: "t", misses: 1, why: null, fixedAt: null })).not.toBeNull();
  });
});

describe("saving as you go never counts one miss twice in a visit", () => {
  it("a second call with the same miss adds nothing", () => {
    const bank = createMistakeBank(null);
    const recorded = new Set<string>();
    recordNewMisses([{ id: "a", kind: "mcq", node: "n" }], recorded, bank);
    recordNewMisses([{ id: "a", kind: "mcq", node: "n" }, { id: "b", kind: "mcq", node: "n" }], recorded, bank);
    expect(bank.getSnapshot().entries.map((row) => [row.id, row.misses])).toEqual([["a", 1], ["b", 1]]);
  });

  it("a resumed run does not save again what the earlier visit saved, but saves what it never did", () => {
    const bank = createMistakeBank(null);
    bank.record([{ id: "a", kind: "mcq", node: "n" }]);
    const recorded = new Set<string>();
    markAlreadySaved([{ id: "a", kind: "mcq", node: "n" }, { id: "old", kind: "mcq", node: "n" }], recorded, bank);
    recordNewMisses([{ id: "a", kind: "mcq", node: "n" }, { id: "old", kind: "mcq", node: "n" }], recorded, bank);
    expect(bank.getSnapshot().entries.map((row) => [row.id, row.misses])).toEqual([["a", 1], ["old", 1]]);
  });
});

/* ---------------------------------------------------------- the real runner -- */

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
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
  };
  window.localStorage.clear();
  mistakeBank.clear();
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
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  }
}

/** The visible buttons whose words include `text`, ignoring case. */
function buttons(text: string): HTMLButtonElement[] {
  return [...host.querySelectorAll("button")].filter((b) => (b.textContent ?? "").toLowerCase().includes(text.toLowerCase()) || (b.getAttribute("aria-label") ?? "").toLowerCase().includes(text.toLowerCase()));
}

async function press(text: string): Promise<void> {
  await settle(() => buttons(text).some((b) => !b.disabled));
  const button = buttons(text).find((b) => !b.disabled);
  expect(button, `a button reading "${text}" on: ${(host.textContent ?? "").slice(0, 300)}`).toBeDefined();
  act(() => button!.click());
}

/** The questions a node can ask: its lesson-with-parts pool, or its practice pool. */
const partsOrPool = (node: string) => (partsFor(node) !== null ? partsPool(node) : practicePool(node));

const banked = (): string => window.localStorage.getItem(MISTAKE_KEY) ?? "";

describe("the runners save a miss before the lesson ends", () => {
  /** Play `node` from its start screen and pick a wrong option on the first multiple-choice question. */
  async function missFirstQuestion(node: string): Promise<string> {
    act(() => root.render(createElement(BeatRunner, { node, onExit: () => {}, reducedMotion: true })));
    const mcqs = partsOrPool(node).flatMap((entry) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));
    const onScreen = () => mcqs.some((beat) => host.textContent?.includes(beat.prompt) === true);
    // A lesson opens on its Concept page, with the Starter as an optional warm-up (owner, 28 Dec 2026); a practice run may open straight on a question.
    const warm = () => buttons("warm up first").some((b) => !b.disabled);
    await settle(() => warm() || buttons("start").length > 0 || onScreen());
    if (warm()) await press("warm up first");
    else if (!onScreen()) await press("start");
    // A lesson with parts may open on Learn cards first: page through them to the Starter.
    for (let i = 0; i < 8 && buttons("starter").some((b) => !b.disabled) === false && buttons("next").some((b) => !b.disabled); i += 1) await press("next");
    if (buttons("starter").some((b) => !b.disabled)) await press("starter");
    // Find the question on screen in the pool, then pick a wrong option for it.
    await settle(onScreen);
    const beat = mcqs.find((one) => host.textContent?.includes(one.prompt) === true);
    expect(beat, `a multiple-choice question on screen: ${(host.textContent ?? "").slice(0, 300)}`).toBeDefined();
    const wrong = beat!.options.find((option) => option.id !== beat!.correctOptionId)!;
    // "Pick the carbons" is answered on the drawing: one carbon is never the whole set, so it is a miss.
    if (asksForCarbons(beat!)) await press("Carbon 1");
    else await press(wrong.text);
    await press("check");
    await settle(() => banked().includes(beat!.id));
    return beat!.id;
  }

  it("a Unit 1 lesson with parts saves a wrong Starter pick at once", async () => {
    const id = await missFirstQuestion("u1-rank-cation");
    expect(banked(), (host.textContent ?? "").slice(0, 600)).toContain(`mcq:${id}`);
  }, 40_000);

  it("a practice run saves a wrong answer the moment it is judged", async () => {
    // A practice node that plays the in-a-row run itself, not a lesson with parts.
    const node = PATHWAY_UNITS.flatMap((unit) => unit.nodes.map((one) => one.id)).find(
      (id) => partsFor(id) === null && practicePool(id).some((entry) => entry.item.kind === "mcq"),
    );
    expect(node).toBeDefined();
    const id = await missFirstQuestion(node!);
    expect(banked(), (host.textContent ?? "").slice(0, 600)).toContain(`mcq:${id}`);
  }, 40_000);

  it("a seven-slot lesson saves a miss while the quick questions are still open", async () => {
    const node = "u13-hemiacetal";
    const ringSize = lessonMcqBeats(node).find((beat) => beat.id === "u13-hc-ringsize");
    expect(ringSize).toBeDefined();
    act(() => root.render(createElement(BeatRunner, { node, onExit: () => {}, reducedMotion: true })));
    await press("continue");
    // The meet question cannot fail ("First tries don't count"), so any pick then Continue.
    await settle(() => buttons("Ring B").length > 0);
    await press("Ring B");
    await press("check");
    await press("continue");
    // The first graded question: a wrong number chip, then Check.
    await settle(() => host.textContent?.includes(ringSize!.prompt) === true);
    const wrong = ringSize!.options.find((option) => option.id !== ringSize!.correctOptionId)!;
    await press(wrong.text);
    await press("check");
    await settle(() => banked().includes("u13-hc-ringsize"));
    expect(banked()).toContain("mcq:u13-hc-ringsize");
  }, 40_000);
});
