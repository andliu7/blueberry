/**
 * What going into a lesson costs, and when (29 Dec 2026): opening the Concept
 * page is free, starting is what is charged, a Challenge left by the X is not
 * charged again, and a warm-up is never one the Concept page just answered.
 *
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

import { progress } from "../app/progress";
import { spendChallengeEntry, spendFinalEntry } from "../charge/challengeEntry";
import { challengeCharge } from "../charge/challengeCharge";
import { enterLesson, entryPrice } from "../charge/enterLesson";
import { takeTicket, ticketFor } from "../charge/lessonTicket";
import { ANSWERED_BY_CONCEPT, GUESS_GIVEN, warmUpParts } from "../beats/warmUp";
import { guessFor } from "../beats/priming";
import { partsFor } from "../beats/parts/plan";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { GAP, popoverPlace } from "../pathway-sheet/popoverPlace";

const NODE = "u3-fc-alkyl";
const lesson = { id: NODE, kind: "reaction", title: "t", href: `#/app/lesson/${NODE}` } as const;
/** Paid entries in the journal: each one is charged by the economy, so counting them counts the charges. */
const paid = () => progress.storedJournal().filter((e) => e.kind === "node_started").length;
let went: string[] = [];
const go = (href: string) => void went.push(href);

beforeEach(() => {
  progress.reset();
  localStorage.clear();
  sessionStorage.clear();
  went = [];
});

describe("a lesson", () => {
  it("costs nothing to open, and is paid for once, when it starts", () => {
    expect(entryPrice(lesson)).toBeGreaterThan(0);
    expect(enterLesson(lesson, go)).toBe(true);
    expect(went).toEqual([lesson.href]);
    expect(paid()).toBe(0);
    const ticket = ticketFor(NODE)!;
    expect(ticket.price).toBe(entryPrice(lesson));
    expect(takeTicket("u1-kvt")).toBeNull();
    expect(takeTicket(NODE)).toEqual(ticket);
    expect(takeTicket(NODE)).toBeNull();
    progress.startNode(ticket.node, ticket.kind, ticket.entry);
    expect(paid()).toBe(1);
    // Left before it was finished: back in owes nothing.
    expect(entryPrice(lesson)).toBe(0);
    enterLesson(lesson, go);
    expect(ticketFor(NODE)).toBeNull();
  });

  it("a ticket left on one lesson does not follow the student into another", () => {
    enterLesson(lesson, go);
    enterLesson({ ...lesson, id: "u1-kvt", kind: "concept", href: "#/app/lesson/u1-kvt" }, go);
    expect(ticketFor(NODE)).toBeNull();
    expect(ticketFor("u1-kvt")).not.toBeNull();
  });
});

describe("a stage checkpoint", () => {
  const QUIZ = "u1-quiz-a";
  const quiz = { id: QUIZ, kind: "concept", final: true, title: "q", href: `#/app/lesson/${QUIZ}` } as const;

  it("costs nothing to open and leave, however often", () => {
    for (let i = 0; i < 4; i += 1) {
      expect(enterLesson(quiz, go)).toBe(true);
      expect(ticketFor(QUIZ)!.price).toBe(6);
    }
    expect(paid()).toBe(0);
  });

  it("once paid stays open until its run ends, then costs again", () => {
    enterLesson(quiz, go);
    const ticket = takeTicket(QUIZ)!;
    progress.startNode(ticket.node, ticket.kind, ticket.entry);
    expect(entryPrice(quiz)).toBe(0);
    enterLesson(quiz, go);
    expect(ticketFor(QUIZ)).toBeNull();
    // Missed: the run ended without a clear.
    spendFinalEntry(progress.storedJournal(), QUIZ, localStorage);
    expect(entryPrice(quiz)).toBe(6);
    progress.startNode(QUIZ, "concept", "final");
    expect(entryPrice(quiz)).toBe(0);
    progress.clearNode(QUIZ, "concept");
    expect(entryPrice(quiz)).toBe(6);
  });

  it("is paid for at the first answer, never on opening, and says so over the question", () => {
    const beat = readFileSync("src/game/beats/BeatRunner.tsx", "utf8");
    expect(beat).toContain("!challenge && !practicePlan && plan !== null");
    expect(beat).toContain("onFirstAnswer={() => payForStart(node)}");
    expect(readFileSync("src/game/beats/practice/PracticeRunner.tsx", "utf8")).toContain("if (judged !== null) onFirstAnswer?.();");
  });
});

describe("a Challenge", () => {
  it("left by the X is free to go back into, until a miss or a win uses it up", () => {
    progress.clearNode(NODE, "reaction");
    const charge = challengeCharge(NODE);
    const price = entryPrice(charge);
    expect(price).toBeGreaterThan(0);
    enterLesson(charge, go);
    expect(paid()).toBe(1);
    expect(entryPrice(charge)).toBe(0);
    enterLesson(charge, go);
    expect(paid()).toBe(1);
    expect(went).toHaveLength(2);
    const at = progress.storedJournal().filter((e) => e.kind === "node_started").at(-1)!.at;
    spendChallengeEntry(NODE, at, localStorage);
    expect(entryPrice(charge)).toBe(price);
  });
});

describe("the warm-up", () => {
  const nodes = PATHWAY_UNITS.flatMap((unit) => unit.nodes);

  it("leaves out what the Concept page answers", () => {
    expect(warmUpParts(partsFor("u1-allylic"))).toBeNull();
    expect(warmUpParts(partsFor("u1-hx-dienes"))!.starter.steps.map((s) => s.source)).toEqual(["u1-hx-pentadiene-site"]);
    expect(warmUpParts(null)).toBeNull();
  });

  it("names only questions and lessons that exist", () => {
    const steps = new Set(nodes.flatMap((node) => partsFor(node.id)?.starter.steps.map((s) => s.source) ?? []));
    for (const id of ANSWERED_BY_CONCEPT) expect(steps.has(id), id).toBe(true);
    for (const id of GUESS_GIVEN) expect(guessFor(id), id).not.toBeNull();
  });
});

describe("where the popover stands", () => {
  const box = { width: 366, height: 240 };
  const view = { top: 200, bottom: 765, width: 390 };
  const at = (top: number, left = 160) => ({ left, right: left + 88, top, bottom: top + 90 });

  it("under the node when there is room, over it when there is not", () => {
    expect(popoverPlace({ node: at(220), box, view, canScroll: 900 })).toMatchObject({ side: "below", top: 310 + GAP, scroll: 0 });
    expect(popoverPlace({ node: at(600), box, view, canScroll: 900 })).toMatchObject({ side: "above", top: 600 - GAP - 240, scroll: 0 });
  });

  it("scrolls only as far as it must, and never puts the node under the unit card", () => {
    const tall = { width: 366, height: 400 };
    const place = popoverPlace({ node: at(400), box: tall, view, canScroll: 900 });
    expect(place.side).toBe("below");
    expect(place.scroll).toBe(400 + 90 + GAP + 400 + 12 - 765);
    expect(popoverPlace({ node: at(400), box: { width: 366, height: 520 }, view, canScroll: 900 }).scroll).toBe(400 - 200 - 12);
    expect(popoverPlace({ node: at(400), box: tall, view, canScroll: 30 }).scroll).toBe(30);
  });

  it("stays on the screen and points at the node", () => {
    const place = popoverPlace({ node: at(220, 290), box: { width: 200, height: 100 }, view, canScroll: 0 });
    expect(place.left + 200).toBeLessThanOrEqual(390 - 12);
    expect(place.left + place.tail).toBeCloseTo(334, 0);
  });
});
