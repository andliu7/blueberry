// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?flags="}
/**
 * The Cards set page against Quizlet (gauntlet 1 Dec 2026, piece G):
 * the Learn ladder, rounds, the progress buckets that start a run, the term
 * sorts, answer with term or definition, and the once-a-day schedule credit.
 * The pure model is learnModel.ts; the last block renders LearnMode and
 * DeckSet and presses through them.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Card, DeckSnapshot, Rating, ReviewState } from "../cards/types";
import { EMPTY_DECKS } from "../cards/types";
import { questionCardFromDraft } from "../cards/ui/composer";
import { reactionCardFromStaged } from "../cards/reactionCard";
import { predictionChoices } from "../cards/ui/predict";
import { REACTIONS } from "../../data/reactions";
import {
  answerFor,
  bucketCards,
  bucketOf,
  creditLearn,
  isReversible,
  learnStep,
  learnTally,
  localDay,
  nextRound,
  ROUND_SIZE,
  rungsFor,
  seedProgress,
  shouldCredit,
  sortCards,
  startCard,
  startRung,
  withCredit,
  type LearnCard,
  type LearnProgress,
} from "../tabs/cards/learnModel";
import { answersMatch, STUDY_MODES, textChoices } from "../tabs/cards/studyModel";
import { LearnMode } from "../tabs/cards/LearnMode";
import { DeckSet } from "../tabs/cards/DeckSet";
import { TermSide } from "../tabs/cards/CardSides";

const AT = new Date("2026-12-01T15:00:00");
const ROOT = resolve(__dirname, "../../..");

function plain(front: string, back: string, offset = 0): Card {
  return questionCardFromDraft({ front, back, why: "" }, new Date(AT.getTime() + offset));
}

const DECK: readonly Card[] = [
  plain("Zaitsev product", "more substituted alkene", 1),
  plain("Hofmann product", "less substituted alkene", 2),
  plain("Markovnikov", "H adds to the carbon with more H", 3),
  plain("Anti addition", "groups add to opposite faces", 4),
];

function review(cardId: string, fields: Partial<ReviewState>): ReviewState {
  return { cardId, interval: 0, ease: 2.5, dueAt: AT.toISOString(), lastRating: null, ...fields };
}

function snapshotOf(cards: readonly Card[], states: readonly ReviewState[] = []): DeckSnapshot {
  return {
    ...EMPTY_DECKS,
    cards: Object.fromEntries(cards.map((card) => [card.id, card])),
    decks: { d: { id: "d", title: "Test deck", kind: "personal", cardIds: cards.map((c) => c.id) } },
    review: Object.fromEntries(states.map((s) => [s.cardId, s])),
  };
}

describe("the Learn ladder", () => {
  it("climbs Flashcard, Choose, Write, then got it", () => {
    let card: LearnCard = startCard("a", "new", true);
    expect(card.rung).toBe("flash");
    card = learnStep(card, true, true);
    expect(card.rung).toBe("pick");
    card = learnStep(card, true, true);
    expect(card.rung).toBe("write");
    expect(card.gotIt).toBe(false);
    card = learnStep(card, true, true);
    expect(card.gotIt).toBe(true);
    expect(card.rung).toBe("write");
  });

  it("steps down one rung on a miss and never below Flashcard", () => {
    const write: LearnCard = { cardId: "a", rung: "write", gotIt: false, misses: 0 };
    const down = learnStep(write, false, true);
    expect(down.rung).toBe("pick");
    expect(down.misses).toBe(1);
    const floor = learnStep(learnStep(down, false, true), false, true);
    expect(floor.rung).toBe("flash");
    expect(floor.misses).toBe(3);
  });

  it("skips Choose for a card with no options", () => {
    expect(rungsFor(false)).toEqual(["flash", "write"]);
    expect(learnStep(startCard("a", "new", false), true, false).rung).toBe("write");
    expect(learnStep({ cardId: "a", rung: "write", gotIt: false, misses: 0 }, false, false).rung).toBe("flash");
    // A stored Choose rung on a card that lost its options counts as Flashcard.
    expect(learnStep({ cardId: "a", rung: "pick", gotIt: false, misses: 0 }, true, false).rung).toBe("write");
  });

  it("starts each card from its scheduler state", () => {
    expect(startRung("new", true)).toBe("flash");
    expect(startRung("learning", true)).toBe("pick");
    expect(startRung("due", true)).toBe("pick");
    expect(startRung("due", false)).toBe("write");
    expect(startRung("young", true)).toBe("write");
    expect(startRung("mastered", true)).toBe("write");
  });

  it("seeds missing cards and keeps stored progress", () => {
    const snap = snapshotOf(DECK, [review(DECK[1]!.id, { lastRating: "good", interval: 30, dueAt: "2027-02-01T00:00:00Z" })]);
    const stored: LearnProgress = { [DECK[0]!.id]: { cardId: DECK[0]!.id, rung: "write", gotIt: false, misses: 2 } };
    const seeded = seedProgress(DECK, stored, snap, AT, () => true);
    expect(seeded[DECK[0]!.id]!.misses).toBe(2);
    expect(seeded[DECK[1]!.id]!.rung).toBe("write");
    expect(seeded[DECK[2]!.id]!.rung).toBe("flash");
  });
});

describe("rounds", () => {
  const ids = Array.from({ length: 20 }, (_, i) => `c${i}`);

  it("holds at most eight cards and leaves out the ones already got", () => {
    const progress: LearnProgress = { c0: { cardId: "c0", rung: "write", gotIt: true, misses: 0 } };
    const round = nextRound(ids, progress, 5);
    expect(ROUND_SIZE).toBe(8);
    expect(round).toHaveLength(8);
    expect(round).not.toContain("c0");
    expect(new Set(round).size).toBe(8);
  });

  it("puts cards missed before into the next round first", () => {
    const progress: LearnProgress = {
      c18: { cardId: "c18", rung: "flash", gotIt: false, misses: 1 },
      c19: { cardId: "c19", rung: "pick", gotIt: false, misses: 2 },
    };
    const round = nextRound(ids, progress, 9);
    expect(round).toContain("c18");
    expect(round).toContain("c19");
  });

  it("is empty when everything is got, and the tally says so", () => {
    const progress: LearnProgress = Object.fromEntries(ids.slice(0, 3).map((id) => [id, { cardId: id, rung: "write", gotIt: true, misses: 0 }]));
    expect(nextRound(ids.slice(0, 3), progress, 1)).toEqual([]);
    expect(learnTally(ids.slice(0, 3), progress)).toEqual({ total: 3, gotIt: 3, left: 0, percent: 100 });
    expect(learnTally(ids.slice(0, 4), progress).percent).toBe(75);
  });
});

describe("progress buckets", () => {
  it("map scheduler states to New, Learning and Known, paused cards to none", () => {
    expect(bucketOf("new")).toBe("new");
    expect(bucketOf("learning")).toBe("learning");
    expect(bucketOf("due")).toBe("learning");
    expect(bucketOf("young")).toBe("known");
    expect(bucketOf("mastered")).toBe("known");
    expect(bucketOf("suspended")).toBeNull();
  });

  it("split a deck by its review states", () => {
    const snap = snapshotOf(DECK, [
      review(DECK[1]!.id, { lastRating: "again", interval: 0, dueAt: "2026-12-01T15:10:00" }),
      review(DECK[2]!.id, { lastRating: "good", interval: 25, dueAt: "2027-01-10T00:00:00Z" }),
      review(DECK[3]!.id, { lastRating: "good", interval: 4, dueAt: "2026-12-04T00:00:00Z", suspended: true }),
    ]);
    const buckets = bucketCards(DECK, snap, AT);
    expect(buckets.new.map((c) => c.id)).toEqual([DECK[0]!.id]);
    expect(buckets.known.map((c) => c.id)).toEqual([DECK[2]!.id]);
    // The paused card sits in none of them.
    const all = [...buckets.new, ...buckets.learning, ...buckets.known].map((c) => c.id);
    expect(all).not.toContain(DECK[3]!.id);
  });
});

describe("term list sort", () => {
  it("keeps the deck order, sorts A to Z, or puts work first", () => {
    const snap = snapshotOf(DECK, [
      review(DECK[0]!.id, { lastRating: "good", interval: 30, dueAt: "2027-02-01T00:00:00Z" }),
      review(DECK[3]!.id, { lastRating: "good", interval: 3, dueAt: "2026-11-30T00:00:00Z" }),
    ]);
    expect(sortCards(DECK, "original", snap, AT)).toBe(DECK);
    expect(sortCards(DECK, "az", snap, AT).map((c) => c.front)).toEqual(["Anti addition", "Hofmann product", "Markovnikov", "Zaitsev product"]);
    const work = sortCards(DECK, "needsWork", snap, AT).map((c) => c.front);
    expect(work[0]).toBe("Anti addition"); // due
    expect(work[work.length - 1]).toBe("Zaitsev product"); // mastered
  });
});

describe("answer with term or definition", () => {
  it("turns only plain cards round", () => {
    const reaction = REACTIONS[0]!;
    const rxCard = reactionCardFromStaged(reaction, AT);
    expect(isReversible(DECK[0]!)).toBe(true);
    expect(isReversible(rxCard)).toBe(false);
    expect(answerFor("term")(DECK[0]!)).toBe("Zaitsev product");
    expect(answerFor("definition")(DECK[0]!)).toBe("more substituted alkene");
    // A reaction card asks for its product either way.
    expect(answerFor("term")(rxCard)).toBe(answerFor("definition")(rxCard));
  });

  it("deals term options and checks typed terms when turned round", () => {
    const choices = textChoices(DECK[0]!, DECK, 3, answerFor("term"))!;
    expect(choices.find((c) => c.correct)!.label).toBe("Zaitsev product");
    for (const c of choices) expect(DECK.map((d) => d.front)).toContain(c.label);
    expect(answersMatch("zaitsev  product", DECK[0]!, answerFor("term"))).toBe(true);
    expect(answersMatch("more substituted alkene", DECK[0]!, answerFor("term"))).toBe(false);
  });
});

describe("the schedule: once per card per local day", () => {
  it("rates good through the source once, then not again that day", () => {
    const rated: [string, Rating][] = [];
    const source = { rate: (id: string, r: Rating) => void rated.push([id, r]) };
    expect(creditLearn(source, DECK[0]!, AT, {})).toBe(true);
    expect(rated).toEqual([[DECK[0]!.id, "good"]]);
    const log = withCredit({}, DECK[0]!.id, AT);
    expect(creditLearn(source, DECK[0]!, AT, log)).toBe(false);
    expect(rated).toHaveLength(1);
    // The next day it may rate again.
    expect(shouldCredit(log, DECK[0]!.id, new Date("2026-12-02T09:00:00"))).toBe(true);
  });

  it("drops earlier days from the log", () => {
    const log = withCredit({ old: "2026-11-20" }, "a", AT);
    expect(log).toEqual({ a: localDay(AT) });
  });

  it("is the only schedule write in the piece's files", () => {
    for (const file of ["LearnMode.tsx", "DeckSet.tsx", "TestMode.tsx", "WriteMode.tsx", "Flashcards.tsx", "MatchMode.tsx"]) {
      const text = readFileSync(resolve(ROOT, "src/game/tabs/cards", file), "utf8");
      expect(text, file).not.toMatch(/\.rate\(/);
    }
    expect(readFileSync(resolve(ROOT, "src/game/tabs/cards/learnModel.ts"), "utf8").match(/source\.rate\(card\.id, "good"\)/g)).toHaveLength(1);
  });
});

describe("modes", () => {
  it("lists Learn first", () => {
    expect(STUDY_MODES.map((m) => m.id)).toEqual(["learn", "flashcards", "test", "match", "write"]);
  });

  it("student text in the new files has no em dash", () => {
    for (const file of ["LearnMode.tsx", "learnModel.ts", "DeckSet.tsx"]) {
      expect(readFileSync(resolve(ROOT, "src/game/tabs/cards", file), "utf8"), file).not.toContain(String.fromCharCode(0x2014));
    }
  });
});

/* ------------------------------------------------------------------ */
/* Rendered                                                             */
/* ------------------------------------------------------------------ */

describe("rendered", () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    localStorage.clear();
  });

  const mount = (element: React.ReactElement) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(element));
  };
  const q = (sel: string) => host!.querySelector<HTMLElement>(sel);
  const buttonByText = (text: string) => [...host!.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === text);

  it("Learn walks one card up the ladder to got it", () => {
    const one = [DECK[0]!];
    const got: string[] = [];
    mount(
      createElement(LearnMode, {
        deckId: "d1",
        cards: one,
        deckCards: DECK,
        snapshot: snapshotOf(DECK),
        answerWith: "definition",
        scopeLabel: "All cards",
        reducedMotion: true,
        onGotIt: (card: Card) => void got.push(card.id),
        onPractice: () => {},
      }),
    );
    expect(q(".ct-rung")!.dataset.rung).toBe("flash");
    act(() => buttonByText("Show answer")!.click());
    expect(host!.textContent).toContain("more substituted alkene");
    act(() => buttonByText("I knew it")!.click());
    // One card per round: the round ends, Keep going starts the next at Choose.
    expect(host!.textContent).toContain("Round 1: 1 of 1 right.");
    act(() => buttonByText("Keep going on 1")!.click());
    expect(q(".ct-rung")!.dataset.rung).toBe("pick");
    const right = [...host!.querySelectorAll<HTMLButtonElement>(".ct-option")].find((b) => b.textContent?.includes("more substituted alkene"))!;
    act(() => right.click());
    expect(host!.textContent).toContain("Next time you write it.");
    act(() => buttonByText("Continue")!.click());
    act(() => buttonByText("Keep going on 1")!.click());
    expect(q(".ct-rung")!.dataset.rung).toBe("write");
    const input = q("#ct-learn-input") as HTMLInputElement;
    // React tracks the value; set it the way a keystroke would.
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "More substituted alkene");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => buttonByText("Check")!.click());
    expect(host!.textContent).toContain("Got it.");
    expect(got).toEqual([DECK[0]!.id]);
    act(() => buttonByText("Continue")!.click());
    expect(host!.textContent).toContain("You got all 1 card.");
    // Progress is kept per device.
    expect(JSON.parse(localStorage.getItem("blueberry.cards.learn.v1.d1")!)[DECK[0]!.id].gotIt).toBe(true);
  });

  it("a miss in Write shows You said beside the answer and steps down", () => {
    const one = [DECK[1]!];
    localStorage.setItem("blueberry.cards.learn.v1.d2", JSON.stringify({ [DECK[1]!.id]: { cardId: DECK[1]!.id, rung: "write", gotIt: false, misses: 0 } }));
    mount(
      createElement(LearnMode, {
        deckId: "d2",
        cards: one,
        deckCards: DECK,
        snapshot: snapshotOf(DECK),
        answerWith: "definition",
        scopeLabel: "All cards",
        reducedMotion: true,
        onGotIt: () => {},
        onPractice: () => {},
      }),
    );
    const input = q("#ct-learn-input") as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "more substituted");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => buttonByText("Check")!.click());
    const said = q(".ct-lsaid")!.textContent!;
    expect(said).toContain("Correct answer");
    expect(said).toContain("less substituted alkene");
    expect(said).toContain("You said");
    expect(said).toContain("more substituted");
    expect(host!.textContent).toContain("It comes back one step easier.");
  });

  it("a reaction card's Choose rung offers RDKit drawings", () => {
    const reaction = REACTIONS.find((r) => predictionChoices(reactionCardFromStaged(r, AT), REACTIONS) !== null)!;
    const card = reactionCardFromStaged(reaction, AT);
    localStorage.setItem("blueberry.cards.learn.v1.d3", JSON.stringify({ [card.id]: { cardId: card.id, rung: "pick", gotIt: false, misses: 0 } }));
    mount(
      createElement(LearnMode, {
        deckId: "d3",
        cards: [card],
        deckCards: [card],
        snapshot: snapshotOf([card]),
        answerWith: "term",
        scopeLabel: "All cards",
        reducedMotion: true,
        onGotIt: () => {},
        onPractice: () => {},
      }),
    );
    expect(q(".ct-options--drawn")).not.toBeNull();
    expect(host!.textContent).toContain("Pick the product.");
    // A wrong pick: the question stays on Choose under the tray, names the answer, and steps the card down.
    // The options' order is predict.ts's own; the label of the right one is the reaction's product label.
    const buttons = [...host!.querySelectorAll<HTMLButtonElement>(".ct-option")];
    const dealt = predictionChoices(card, REACTIONS, undefined, undefined, "probe")!;
    expect(buttons).toHaveLength(dealt.length);
    // Try options until one turns out wrong: each try is a fresh mount at Choose.
    let sawWrong = false;
    for (let i = 0; i < buttons.length && !sawWrong; i++) {
      act(() => root?.unmount());
      localStorage.setItem("blueberry.cards.learn.v1.d3", JSON.stringify({ [card.id]: { cardId: card.id, rung: "pick", gotIt: false, misses: 0 } }));
      root = createRoot(host!);
      act(() =>
        root!.render(
          createElement(LearnMode, {
            deckId: "d3",
            cards: [card],
            deckCards: [card],
            snapshot: snapshotOf([card]),
            answerWith: "definition",
            scopeLabel: "All cards",
            reducedMotion: true,
            onGotIt: () => {},
            onPractice: () => {},
          }),
        ),
      );
      act(() => host!.querySelectorAll<HTMLButtonElement>(".ct-option")[i]!.click());
      if (q('.ct-option[data-state="wrong"]') === null) continue;
      sawWrong = true;
      expect(q(".ct-rung")!.dataset.rung).toBe("pick");
      expect(q(".ct-options--drawn")).not.toBeNull();
      expect(host!.textContent).toContain("The answer:");
      expect(JSON.parse(localStorage.getItem("blueberry.cards.learn.v1.d3")!)[card.id].rung).toBe("flash");
    }
    expect(sawWrong).toBe(true);
  });

  it("a reaction card keeps its reagents when the side carries info buttons", () => {
    for (const reaction of REACTIONS.slice(0, 12)) {
      const card = reactionCardFromStaged(reaction, AT);
      mount(createElement(TermSide, { card, size: "big" }));
      const plainText = q(".ct-arrow__over")!.textContent;
      act(() => root!.render(createElement(TermSide, { card, size: "big", onInfo: () => {} })));
      // Linked steps are laid out step by step, so compare the letters, not the spacing.
      const letters = (text: string | null | undefined) => [...new Set((text ?? "").replace(/[\s.\d]/g, ""))].sort().join("");
      expect(letters(q(".ct-arrow__over")!.textContent), reaction.id).toBe(letters(plainText));      act(() => root?.unmount());
      host?.remove();
    }
    root = null;
    host = null;
  });

  it("the set page's progress rows are doors into Learn on that subset", () => {
    const snap = snapshotOf(DECK, [review(DECK[2]!.id, { lastRating: "good", interval: 25, dueAt: "2027-01-10T00:00:00Z" })]);
    const modes: string[] = [];
    let mode = "flashcards";
    const render = () =>
      createElement(DeckSet, {
        deckId: "d",
        title: "Test deck",
        cards: DECK,
        snapshot: snap,
        exportable: true,
        mode: mode as "flashcards",
        reducedMotion: true,
        onMode: (m: string) => {
          modes.push(m);
          mode = m;
        },
        onLearn: () => {},
        onPlan: () => {},
        onRemove: () => {},
      });
    // jsdom has neither ResizeObserver nor Element.scrollIntoView.
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
      observe() {}
      disconnect() {}
    };
    Element.prototype.scrollIntoView = () => {};
    mount(render());
    // One header: Cards links back to the shelf, the deck's name is the page's h1 (25 Dec).
    const crumbs = q('nav[aria-label="Breadcrumb"]')!;
    expect(crumbs.querySelector("a")!.getAttribute("href")).toBe("#/app/cards");
    expect(crumbs.querySelector('h1[aria-current="page"]')!.textContent).toBe("Test deck");
    expect(host!.querySelectorAll("h1")).toHaveLength(1);
    expect(q('[aria-label="Deck options"]')).not.toBeNull();
    const known = q('.ct-bucket[data-bucket="known"]') as HTMLButtonElement;
    expect(known.textContent).toContain("1");
    expect((q('.ct-bucket[data-bucket="learning"]') as HTMLButtonElement).disabled).toBe(true);
    act(() => known.click());
    expect(modes).toEqual(["learn"]);
    act(() => root!.render(render()));
    expect(host!.textContent).toContain("Learning Known only");
    expect(q(".ct-qcount")!.textContent).toContain("Known");
    // The known card starts on Write.
    expect(q(".ct-rung")!.dataset.rung).toBe("write");
    // Terms sort A to Z.
    const select = q(".ct-sort__select") as HTMLSelectElement;
    act(() => {
      select.value = "az";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const first = host!.querySelector(".ct-term-row .ct-words")!.textContent;
    expect(first).toBe("Anti addition");
  });
});
